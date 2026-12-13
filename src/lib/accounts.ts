import { invoke } from "@tauri-apps/api/core";

export type ProviderId = "openrouter" | "gemini" | "anthropic" | "openai" | "xai" | "local";
export type AuthType = "oauth" | "apikey" | "local" | "cli";
export type CliKind = "claude" | "codex";
export type ApiStyle = "openai" | "anthropic";

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  baseUrl: string;
  apiStyle: ApiStyle;
  oauth: boolean;
  keysUrl: string;
  defaultModel: string;
}

export const providerInfo: ProviderInfo[] = [
  {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    apiStyle: "openai",
    oauth: true,
    keysUrl: "https://openrouter.ai/settings/keys",
    defaultModel: "openai/gpt-4o-mini",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    apiStyle: "openai",
    oauth: true,
    keysUrl: "https://aistudio.google.com/apikey",
    defaultModel: "gemini-2.5-flash",
  },
  {
    id: "anthropic",
    label: "Anthropic Claude",
    baseUrl: "https://api.anthropic.com/v1",
    apiStyle: "anthropic",
    oauth: false,
    keysUrl: "https://console.anthropic.com/settings/keys",
    defaultModel: "claude-sonnet-4-5",
  },
  {
    id: "openai",
    label: "OpenAI (ChatGPT)",
    baseUrl: "https://api.openai.com/v1",
    apiStyle: "openai",
    oauth: false,
    keysUrl: "https://platform.openai.com/api-keys",
    defaultModel: "gpt-4o-mini",
  },
  {
    id: "xai",
    label: "xAI (Grok)",
    baseUrl: "https://api.x.ai/v1",
    apiStyle: "openai",
    oauth: false,
    keysUrl: "https://console.x.ai",
    defaultModel: "grok-3-mini",
  },
  {
    id: "local",
    label: "Local AI",
    baseUrl: "http://localhost:1234/v1",
    apiStyle: "openai",
    oauth: false,
    keysUrl: "",
    defaultModel: "",
  },
];

export function getProviderInfo(id: ProviderId): ProviderInfo {
  return providerInfo.find((p) => p.id === id) ?? providerInfo[0];
}

export interface Account {
  id: string;
  provider: ProviderId;
  label: string;
  authType: AuthType;
  apiKey?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  clientId?: string;
  cliKind?: CliKind;
  baseUrl: string;
  selectedModel: string;
  availableModels?: string[];
}

export interface AccountsState {
  accounts: Account[];
  activeId: string | null;
}

export const MAX_ACCOUNTS = 20;
const STORAGE_KEY = "mistbar.accounts";
const LEGACY_KEY = "mistbar.config";

function newId(): string {
  return crypto.randomUUID();
}

export function loadAccounts(): AccountsState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as AccountsState;
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const old = JSON.parse(legacy);
      if (old.model) {
        const isLocal = old.provider === "lmstudio" || old.provider === "ollama";
        const account: Account = {
          id: newId(),
          provider: isLocal ? "local" : old.provider === "openrouter" ? "openrouter" : "openai",
          label: isLocal ? "Local AI" : "Migrated account",
          authType: isLocal ? "local" : "apikey",
          apiKey: old.apiKey || undefined,
          baseUrl: old.baseUrl,
          selectedModel: old.model,
        };
        return { accounts: [account], activeId: account.id };
      }
    }
  } catch {
    return { accounts: [], activeId: null };
  }
  return { accounts: [], activeId: null };
}

const SECRET_FIELDS = ["apiKey", "accessToken", "refreshToken"] as const;

export function saveAccounts(state: AccountsState): void {
  const stripped = state.accounts.map((acc) => {
    const copy = { ...acc };
    for (const field of SECRET_FIELDS) {
      const value = copy[field];
      const key = `${acc.id}.${field}`;
      if (value) invoke("secret_set", { key, value }).catch(() => {});
      else invoke("secret_delete", { key }).catch(() => {});
      delete copy[field];
    }
    return copy;
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, accounts: stripped }));
}

export async function hydrateAccounts(state: AccountsState): Promise<AccountsState> {
  const accounts = await Promise.all(
    state.accounts.map(async (acc) => {
      const copy = { ...acc };
      for (const field of SECRET_FIELDS) {
        if (copy[field]) continue;
        const value = await invoke<string | null>("secret_get", { key: `${acc.id}.${field}` }).catch(() => null);
        if (value) copy[field] = value;
      }
      return copy;
    }),
  );
  return { ...state, accounts };
}

export function activeAccount(state: AccountsState): Account | null {
  return state.accounts.find((a) => a.id === state.activeId) ?? null;
}

export function isReady(account: Account | null): boolean {
  if (!account || !account.selectedModel.trim()) return false;
  if (account.authType === "local" || account.authType === "cli") return true;
  return Boolean(account.apiKey?.trim() || account.accessToken?.trim());
}

export function createApiKeyAccount(provider: ProviderId, apiKey: string, baseUrl?: string): Account {
  const info = getProviderInfo(provider);
  return {
    id: newId(),
    provider,
    label: `${info.label} · key ${apiKey.trim().slice(-4)}`,
    authType: "apikey",
    apiKey: apiKey.trim(),
    baseUrl: baseUrl?.trim() || info.baseUrl,
    selectedModel: info.defaultModel,
  };
}

export function createCliAccount(kind: CliKind): Account {
  return {
    id: newId(),
    provider: kind === "claude" ? "anthropic" : "openai",
    label: kind === "claude" ? "Claude Code · your Claude account" : "Codex · your ChatGPT account",
    authType: "cli",
    cliKind: kind,
    baseUrl: "",
    selectedModel: "default",
  };
}

export function createLocalAccount(label: string, baseUrl: string, model: string): Account {
  return { id: newId(), provider: "local", label, authType: "local", baseUrl, selectedModel: model };
}

interface PkceResult {
  code: string;
  code_verifier: string;
  redirect_uri: string;
}

const GOOGLE_SCOPE = "https://www.googleapis.com/auth/generative-language openid email";

export async function signInOpenRouter(): Promise<Account> {
  const result = await invoke<PkceResult>("oauth_pkce", {
    authorizeUrl: "https://openrouter.ai/auth",
    redirectParam: "callback_url",
  });
  const res = await fetch("https://openrouter.ai/api/v1/auth/keys", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code: result.code,
      code_verifier: result.code_verifier,
      code_challenge_method: "S256",
    }),
  });
  if (!res.ok) throw new Error(`Key exchange failed (HTTP ${res.status})`);
  const data = await res.json();
  if (!data.key) throw new Error("No API key returned");
  const info = getProviderInfo("openrouter");
  return {
    id: newId(),
    provider: "openrouter",
    label: "OpenRouter · browser",
    authType: "oauth",
    apiKey: data.key,
    baseUrl: info.baseUrl,
    selectedModel: info.defaultModel,
  };
}

export async function signInGoogle(clientId: string): Promise<Account> {
  if (!clientId.trim()) throw new Error("Google OAuth requires your own Client ID");
  const result = await invoke<PkceResult>("oauth_pkce", {
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth?access_type=offline&prompt=consent",
    clientId: clientId.trim(),
    scope: GOOGLE_SCOPE,
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: result.code,
      code_verifier: result.code_verifier,
      redirect_uri: result.redirect_uri,
      client_id: clientId.trim(),
    }),
  });
  if (!res.ok) throw new Error(`Token exchange failed (HTTP ${res.status})`);
  const data = await res.json();
  const info = getProviderInfo("gemini");
  return {
    id: newId(),
    provider: "gemini",
    label: "Gemini · Google account",
    authType: "oauth",
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
    clientId: clientId.trim(),
    baseUrl: info.baseUrl,
    selectedModel: info.defaultModel,
  };
}

export async function refreshIfNeeded(account: Account): Promise<Account> {
  if (account.authType !== "oauth" || !account.refreshToken || !account.expiresAt) return account;
  if (Date.now() < account.expiresAt - 60000) return account;
  if (account.provider !== "gemini" || !account.clientId) return account;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: account.refreshToken,
      client_id: account.clientId,
    }),
  });
  if (!res.ok) throw new Error(`Token refresh failed (HTTP ${res.status})`);
  const data = await res.json();
  return {
    ...account,
    accessToken: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
}
