import { getProviderInfo, type Account } from "./accounts";

const SYSTEM_PROMPT =
  "You are Mistbar, a concise desktop assistant. Answer clearly and briefly. Never claim to have modified files or performed web actions.";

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
        system: SYSTEM_PROMPT,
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
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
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
