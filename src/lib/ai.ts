import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getProviderInfo, type Account } from "./accounts";
import { loadPreferences } from "./preferences";

export interface CliInfo {
  kind: "claude" | "codex";
  installed: boolean;
  managed: boolean;
  version: string;
}

export function cliStatus(): Promise<CliInfo[]> {
  return invoke<CliInfo[]>("cli_status");
}

export function cliLogin(kind: "claude" | "codex", accountId: string): Promise<void> {
  return invoke("cli_login", { kind, accountId });
}

export function cliInstall(kind: "claude" | "codex"): Promise<string> {
  return invoke<string>("cli_install", { kind });
}

export interface CliAccountStatus {
  logged_in: boolean;
  email: string;
}

export function cliAccountStatus(kind: "claude" | "codex", accountId: string): Promise<CliAccountStatus> {
  return invoke<CliAccountStatus>("cli_account_status", { kind, accountId });
}

export function cliRemoveAccount(accountId: string): Promise<void> {
  return invoke("cli_remove_account", { accountId });
}

async function streamCli(account: Account, prompt: string, onToken: (t: string) => void, signal: AbortSignal): Promise<void> {
  const runId = crypto.randomUUID();
  const model = account.selectedModel && account.selectedModel !== "default" ? account.selectedModel : null;
  const unChunk = await listen<{ run_id: string; text: string }>("mistbar://cli-chunk", (e) => {
    if (e.payload.run_id === runId && !signal.aborted) onToken(e.payload.text);
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const unDone = listen<{ run_id: string; error: string | null }>("mistbar://cli-done", (e) => {
        if (e.payload.run_id !== runId) return;
        unDone.then((fn) => fn());
        if (e.payload.error) reject(new Error(e.payload.error));
        else resolve();
      });
      signal.addEventListener("abort", () => {
        unDone.then((fn) => fn());
        reject(new DOMException("Aborted", "AbortError"));
      });
      unDone.then(() => invoke("cli_run", { kind: account.cliKind, accountId: account.id, prompt: `${systemPrompt()}\n\n${prompt}`, model, runId, effort: loadPreferences().effort, access: loadPreferences().access }).catch(reject));
    });
  } finally {
    unChunk();
  }
}

function systemPrompt(): string {
  const access = loadPreferences().access;
  const base = "You are Mistbar, a concise desktop assistant. Answer clearly and briefly.";
  if (access === "full") return `${base} You have full access to the user's computer: you can create, edit and delete files and run commands. When asked to save or create something, do it directly and report the full path.`;
  if (access === "read") return `${base} You can read the user's files but must not modify them. Never claim to have modified files.`;
  return `${base} You have no file or web access. Never claim to have modified files or performed web actions.`;
}

function trimUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function token(account: Account): string {
  return (account.accessToken || account.apiKey || "").trim();
}

function openAiHeaders(account: Account): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  const t = token(account);
  if (t) h.Authorization = `Bearer ${t}`;
  if (account.provider === "openrouter") {
    h["HTTP-Referer"] = "https://github.com/Axz-o/MistBar";
    h["X-Title"] = "Mistbar";
  }
  return h;
}

function anthropicHeaders(account: Account): Record<string, string> {
  const h: Record<string, string> = {
    "Content-Type": "application/json",
    "anthropic-version": "2023-06-01",
    "anthropic-dangerous-direct-browser-access": "true",
  };
  if (account.authType === "oauth" && account.accessToken) h.Authorization = `Bearer ${account.accessToken}`;
  else h["x-api-key"] = token(account);
  return h;
}

export async function listModels(baseUrl: string, apiKey = "", style: "openai" | "anthropic" = "openai"): Promise<string[]> {
  const h: Record<string, string> = {};
  if (style === "anthropic") {
    h["x-api-key"] = apiKey.trim();
    h["anthropic-version"] = "2023-06-01";
    h["anthropic-dangerous-direct-browser-access"] = "true";
  } else if (apiKey.trim()) {
    h.Authorization = `Bearer ${apiKey.trim()}`;
  }
  const res = await fetch(`${trimUrl(baseUrl)}/models`, { headers: h });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return (data.data ?? data.models ?? [])
    .map((m: { id?: string; name?: string }) => (m.id ?? m.name ?? "").replace(/^models\//, ""))
    .filter(Boolean)
    .sort();
}

export function listAccountModels(account: Account): Promise<string[]> {
  return listModels(account.baseUrl, token(account), getProviderInfo(account.provider).apiStyle);
}

export interface LocalModels {
  label: string;
  baseUrl: string;
  models: string[];
}

const LOCAL_ENDPOINTS = [
  { label: "LM Studio", baseUrl: "http://localhost:1234/v1" },
  { label: "Ollama", baseUrl: "http://localhost:11434/v1" },
];

export async function detectLocalModels(): Promise<LocalModels[]> {
  const results = await Promise.allSettled(LOCAL_ENDPOINTS.map((e) => listModels(e.baseUrl)));
  return results.flatMap((r, i) =>
    r.status === "fulfilled" && r.value.length ? [{ ...LOCAL_ENDPOINTS[i], models: r.value }] : [],
  );
}

async function readSse(res: Response, onData: (payload: string) => boolean | void): Promise<void> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      if (onData(trimmed.slice(5).trim()) === true) return;
    }
  }
}

async function ensureOk(res: Response): Promise<void> {
  if (res.ok && res.body) return;
  const text = await res.text().catch(() => "");
  throw new Error(`HTTP ${res.status}${text ? `: ${text.slice(0, 300)}` : ""}`);
}

export async function streamChat(
  account: Account,
  prompt: string,
  onToken: (token: string) => void,
  signal: AbortSignal,
): Promise<void> {
  if (account.authType === "cli") return streamCli(account, prompt, onToken, signal);

  const style = getProviderInfo(account.provider).apiStyle;

  if (style === "anthropic") {
    const res = await fetch(`${trimUrl(account.baseUrl)}/messages`, {
      method: "POST",
      headers: anthropicHeaders(account),
      signal,
      body: JSON.stringify({
        model: account.selectedModel,
        max_tokens: 4096,
        stream: true,
        system: systemPrompt(),
        messages: [{ role: "user", content: prompt }],
      }),
    });
    await ensureOk(res);
    await readSse(res, (payload) => {
      try {
        const event = JSON.parse(payload);
        if (event.type === "content_block_delta" && event.delta?.text) onToken(event.delta.text);
        if (event.type === "message_stop") return true;
        if (event.type === "error") throw new Error(event.error?.message ?? "Stream error");
      } catch (e) {
        if (e instanceof SyntaxError) return;
        throw e;
      }
    });
    return;
  }

  const res = await fetch(`${trimUrl(account.baseUrl)}/chat/completions`, {
    method: "POST",
    headers: openAiHeaders(account),
    signal,
    body: JSON.stringify({
      model: account.selectedModel,
      stream: true,
      ...(["openai", "xai", "openrouter"].includes(account.provider) ? { reasoning_effort: loadPreferences().effort } : {}),
      messages: [
        { role: "system", content: systemPrompt() },
        { role: "user", content: prompt },
      ],
    }),
  });
  await ensureOk(res);
  await readSse(res, (payload) => {
    if (payload === "[DONE]") return true;
    try {
      const t = JSON.parse(payload).choices?.[0]?.delta?.content;
      if (t) onToken(t);
    } catch {
      return;
    }
  });
}
