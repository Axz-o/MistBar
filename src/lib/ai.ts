export type ProviderId = "openrouter" | "custom" | "lmstudio" | "ollama";

export interface Provider {
  id: ProviderId;
  label: string;
  baseUrl: string;
  local: boolean;
}

export const providers: Provider[] = [
  { id: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", local: false },
  { id: "custom", label: "OpenAI-compatible (Custom URL)", baseUrl: "https://api.openai.com/v1", local: false },
  { id: "lmstudio", label: "LM Studio", baseUrl: "http://localhost:1234/v1", local: true },
  { id: "ollama", label: "Ollama", baseUrl: "http://localhost:11434/v1", local: true },
];

export interface AiConfig {
  provider: ProviderId;
  baseUrl: string;
  apiKey: string;
  model: string;
}

const STORAGE_KEY = "mistbar.config";

export const defaultConfig: AiConfig = {
  provider: "openrouter",
  baseUrl: providers[0].baseUrl,
  apiKey: "",
  model: "",
};

export function getProvider(id: ProviderId): Provider {
  return providers.find((p) => p.id === id) ?? providers[0];
}

export function loadConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...defaultConfig, ...JSON.parse(raw) } : defaultConfig;
  } catch {
    return defaultConfig;
  }
}

export function saveConfig(config: AiConfig): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function isConfigured(config: AiConfig): boolean {
  if (!config.model.trim() || !config.baseUrl.trim()) return false;
  return getProvider(config.provider).local || config.apiKey.trim().length > 0;
}

function trimUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function headers(config: AiConfig): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (config.apiKey.trim()) h.Authorization = `Bearer ${config.apiKey.trim()}`;
  if (config.provider === "openrouter") {
    h["HTTP-Referer"] = "https://github.com/Axz-o/MistBar";
    h["X-Title"] = "Mistbar";
  }
  return h;
}

export async function listModels(baseUrl: string, apiKey = ""): Promise<string[]> {
  const h: Record<string, string> = {};
  if (apiKey.trim()) h.Authorization = `Bearer ${apiKey.trim()}`;
  const res = await fetch(`${trimUrl(baseUrl)}/models`, { headers: h });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return (data.data ?? []).map((m: { id: string }) => m.id).sort();
}

export interface LocalModels {
  provider: ProviderId;
  baseUrl: string;
  models: string[];
}

export async function detectLocalModels(): Promise<LocalModels[]> {
  const locals = providers.filter((p) => p.local);
  const results = await Promise.allSettled(locals.map((p) => listModels(p.baseUrl)));
  return results.flatMap((r, i) =>
    r.status === "fulfilled" && r.value.length
      ? [{ provider: locals[i].id, baseUrl: locals[i].baseUrl, models: r.value }]
      : [],
  );
}

export async function streamChat(
  config: AiConfig,
  prompt: string,
  onToken: (token: string) => void,
  signal: AbortSignal,
): Promise<void> {
  const res = await fetch(`${trimUrl(config.baseUrl)}/chat/completions`, {
    method: "POST",
    headers: headers(config),
    signal,
    body: JSON.stringify({
      model: config.model,
      stream: true,
      messages: [
        {
          role: "system",
          content:
            "You are Mistbar, a concise desktop assistant. Answer clearly and briefly. Never claim to have modified files or performed web actions.",
        },
        { role: "user", content: prompt },
      ],
    }),
  });

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}${text ? `: ${text.slice(0, 300)}` : ""}`);
  }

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
      const payload = trimmed.slice(5).trim();
      if (payload === "[DONE]") return;
      try {
        const token = JSON.parse(payload).choices?.[0]?.delta?.content;
        if (token) onToken(token);
      } catch {
        continue;
      }
    }
  }
}
