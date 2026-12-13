import type { Account } from "./accounts";

export interface ModelOption {
  id: string;
  label: string;
}

const catalog: Record<string, ModelOption[]> = {
  codex: [
    { id: "default", label: "Default" },
    { id: "gpt-6-luna", label: "GPT-6 Luna" },
    { id: "gpt-5.6-terra", label: "GPT-5.6 Terra" },
    { id: "gpt-5.6-luna", label: "GPT-5.6 Luna" },
  ],
  claude: [
    { id: "default", label: "Default" },
    { id: "opus", label: "Claude Opus" },
    { id: "sonnet", label: "Claude Sonnet" },
    { id: "haiku", label: "Claude Haiku" },
  ],
  anthropic: [
    { id: "claude-opus-5-5", label: "Claude Opus 5.5" },
    { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5" },
    { id: "claude-haiku-5-5", label: "Claude Haiku 5.5" },
  ],
  openai: [
    { id: "gpt-6-luna", label: "GPT-6 Luna" },
    { id: "gpt-5.6-terra", label: "GPT-5.6 Terra" },
    { id: "gpt-4o-mini", label: "GPT-4o mini" },
  ],
  gemini: [
    { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  ],
  xai: [
    { id: "grok-4", label: "Grok 4" },
    { id: "grok-3-mini", label: "Grok 3 mini" },
  ],
  openrouter: [
    { id: "openai/gpt-4o-mini", label: "GPT-4o mini" },
    { id: "anthropic/claude-sonnet-4.5", label: "Claude Sonnet" },
    { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  ],
};

export function modelsFor(account: Account, discovered: string[] = account.availableModels ?? []): ModelOption[] {
  const key = account.authType === "cli" ? account.cliKind ?? "" : account.provider;
  const base = catalog[key] ?? [];
  const extra = discovered.filter((id) => !base.some((m) => m.id === id)).map((id) => ({ id, label: id }));
  const list = [...base, ...extra];
  if (account.selectedModel && !list.some((m) => m.id === account.selectedModel)) {
    list.unshift({ id: account.selectedModel, label: account.selectedModel });
  }
  return list;
}

export function modelLabel(account: Account): string {
  return modelsFor(account).find((m) => m.id === account.selectedModel)?.label ?? account.selectedModel;
}
