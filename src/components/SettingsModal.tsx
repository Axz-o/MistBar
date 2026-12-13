import { useEffect, useState } from "react";
import { ArrowLeft, Check, Cpu, ExternalLink, Loader2, LogIn, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  MAX_ACCOUNTS,
  createApiKeyAccount,
  createLocalAccount,
  getProviderInfo,
  providerInfo,
  saveAccounts,
  signInGoogle,
  signInOpenRouter,
  type Account,
  type AccountsState,
  type ProviderId,
} from "../lib/accounts";
import { cliAccountStatus, cliInstall, cliLogin, cliRemoveAccount, cliStatus, detectLocalModels, listAccountModels, type CliInfo, type LocalModels } from "../lib/ai";
import { createCliAccount } from "../lib/accounts";
import type { Preferences } from "../lib/preferences";

interface SettingsModalProps {
  state: AccountsState;
  prefs: Preferences;
  onPrefsChange: (prefs: Preferences) => void;
  onChange: (state: AccountsState) => void;
  onClose: () => void;
}

type View = "list" | "pick" | "add";
type Tab = "browser" | "apikey";

const inputClass =
  "w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[13px] text-zinc-100 placeholder-zinc-600 outline-none focus:border-white/20";
const labelClass = "mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500";

type SettingsTab = "providers" | "appearance" | "profile";

export default function SettingsModal({ state, prefs, onPrefsChange, onChange, onClose }: SettingsModalProps) {
  const [view, setView] = useState<View>(state.accounts.length ? "list" : "pick");
  const [provider, setProvider] = useState<ProviderId>("openrouter");
  const [tab, setTab] = useState<Tab>("browser");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [clientId, setClientId] = useState("");
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("providers");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [local, setLocal] = useState<LocalModels[]>([]);
  const [models, setModels] = useState<Record<string, string[]>>({});
  const [clis, setClis] = useState<CliInfo[]>([]);

  useEffect(() => {
    cliStatus().then(setClis).catch(() => setClis([]));
  }, []);

  const cliKind = provider === "anthropic" ? "claude" : provider === "openai" ? "codex" : null;
  const cli = clis.find((c) => c.kind === cliKind);

  const info = getProviderInfo(provider);
  const full = state.accounts.length >= MAX_ACCOUNTS;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  const commit = (next: AccountsState) => {
    saveAccounts(next);
    onChange(next);
  };

  const addAccount = (account: Account) => {
    if (full) {
      setStatus(`Limit of ${MAX_ACCOUNTS} accounts reached.`);
      return;
    }
    commit({ accounts: [...state.accounts, account], activeId: account.id });
    setApiKey("");
    setBaseUrl("");
    setStatus("");
    setView("list");
  };

  const updateAccount = (id: string, patch: Partial<Account>) =>
    commit({ ...state, accounts: state.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) });

  const removeAccount = (id: string) => {
    const target = state.accounts.find((a) => a.id === id);
    if (target?.authType === "cli") cliRemoveAccount(id).catch(() => {});
    const accounts = state.accounts.filter((a) => a.id !== id);
    commit({ accounts, activeId: state.activeId === id ? (accounts[0]?.id ?? null) : state.activeId });
  };

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setStatus("");
    try {
      await task();
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const pickProvider = (id: ProviderId) => {
    setProvider(id);
    setTab(getProviderInfo(id).oauth || id === "local" || id === "anthropic" || id === "openai" ? "browser" : "apikey");
    setStatus("");
    setLocal([]);
    setView("add");
  };

  const browserSignIn = () =>
    run(async () => {
      if (provider === "openrouter") {
        setStatus("Waiting for sign-in in your browser...");
        addAccount(await signInOpenRouter());
      } else if (provider === "gemini") {
        setStatus("Waiting for Google sign-in in your browser...");
        addAccount(await signInGoogle(clientId));
      } else {
        await openUrl(info.keysUrl);
        setTab("apikey");
        setStatus("Create a key in the opened page, then paste it here.");
      }
    });

  const connectKey = () =>
    run(async () => {
      if (!apiKey.trim()) throw new Error("Paste an API key first.");
      addAccount(createApiKeyAccount(provider, apiKey, baseUrl));
    });

  const scanLocal = () =>
    run(async () => {
      const found = await detectLocalModels();
      setLocal(found);
      if (!found.length) setStatus("No local models found on ports 1234 or 11434.");
    });

  const loadModels = (account: Account) =>
    run(async () => {
      if (account.authType === "cli" && account.cliKind) {
        const s = await cliAccountStatus(account.cliKind, account.id);
        const name = account.cliKind === "claude" ? "Claude" : "ChatGPT";
        updateAccount(account.id, { label: s.logged_in ? `${name} · ${s.email || "signed in"}` : `${name} · not signed in` });
        setStatus(s.logged_in ? "Signed in" : "Not signed in yet. Use Sign in again or finish in the terminal.");
        return;
      }
      const list = await listAccountModels(account);
      setModels((m) => ({ ...m, [account.id]: list }));
      updateAccount(account.id, { availableModels: list });
      setStatus(`${list.length} models available`);
    });

  const header = (title: string, back?: View) => (
    <div className="flex items-center gap-2 px-5 pt-3">
      {back && (
        <button type="button" onClick={() => setView(back)} className="rounded-md p-1 text-zinc-500 hover:bg-white/5 hover:text-zinc-300">
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
        </button>
      )}
      <span className="text-[13px] font-medium text-zinc-200">{title}</span>
    </div>
  );

  return (
    <div className={`flex w-[400px] shrink-0 flex-col overflow-hidden rounded-[28px] bg-[#1a1a1c]/90 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_30px_80px_-20px_rgba(0,0,0,0.75)] ${prefs.animations ? "animate-slide" : ""}`}>
      <div className="flex items-center gap-1 px-3 py-2.5">
        {([["providers", "Providers"], ["appearance", "Appearance"], ["profile", "Profile"]] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setSettingsTab(id)} className={`rounded-lg px-3 py-1.5 text-[12px] transition-colors ${settingsTab === id ? "bg-white/[0.1] text-zinc-100" : "text-zinc-500 hover:text-zinc-300"}`}>
            {label}
          </button>
        ))}
        <button type="button" onClick={onClose} className="ml-auto rounded-md p-1 text-zinc-500 hover:bg-white/5 hover:text-zinc-300">
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>
      {settingsTab === "appearance" && <div className="flex-1 overflow-y-auto px-5 py-4">
              <div>
                <span className="text-[13px] font-medium text-zinc-200">Appearance</span>
                <div className="mt-2 divide-y divide-white/[0.06] rounded-xl bg-white/[0.03]">
                  {([
                    ["screenBlur", "Blur the whole screen", "Dim and blur everything behind Mistbar"],
                    ["draggable", "Movable panel", "Drag the panel anywhere on screen"],
                    ["animations", "Animations", "Smooth open, resize and message transitions"],
                  ] as const).map(([key, title, hint]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onPrefsChange({ ...prefs, [key]: !prefs[key] })}
                      className="flex w-full items-center justify-between px-3 py-2.5 text-left"
                    >
                      <span>
                        <span className="block text-[12px] text-zinc-200">{title}</span>
                        <span className="block text-[11px] text-zinc-500">{hint}</span>
                      </span>
                      <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${prefs[key] ? "bg-zinc-100" : "bg-white/15"}`}>
                        <span className={`absolute top-0.5 h-4 w-4 rounded-full transition-all ${prefs[key] ? "left-[18px] bg-[#0A0A0B]" : "left-0.5 bg-zinc-400"}`} />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
      </div>}
      {settingsTab === "profile" && (
        <div className="flex-1 space-y-2 px-5 py-4">
          <p className={labelClass}>Your name</p>
          <input value={prefs.userName} onChange={(e) => onPrefsChange({ ...prefs, userName: e.target.value })} placeholder="Name" spellCheck={false} className={inputClass} />
        </div>
      )}
      <div className={`min-h-0 flex-1 flex-col ${settingsTab === "providers" ? "flex" : "hidden"}`}>
        {view === "list" && (
          <>
            
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-baseline gap-2">
                  <span className="text-[13px] font-medium text-zinc-200">Accounts</span>
                  <span className="text-[11px] text-zinc-500">
                    {state.accounts.length} of {MAX_ACCOUNTS}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={full}
                  onClick={() => setView("pick")}
                  className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[12px] text-zinc-100 hover:border-white/25 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add account
                </button>
              </div>
              <div className="space-y-2">
                {state.accounts.map((account) => {
                  const active = account.id === state.activeId;
                  const list = models[account.id];
                  return (
                    <div
                      key={account.id}
                      className={`rounded-xl px-3 py-2.5 transition-colors ${active ? "bg-white/[0.07]" : "bg-white/[0.03] hover:bg-white/[0.05]"}`}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => commit({ ...state, activeId: account.id })}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${active ? "bg-emerald-400" : "bg-zinc-600"}`} />
                          <span className="truncate text-[12px] text-zinc-200">{account.label}</span>
                          <span className="shrink-0 rounded border border-white/10 px-1 text-[10px] uppercase text-zinc-500">
                            {account.authType}
                          </span>
                        </button>
                        <button
                          type="button"
                          title="Load models"
                          onClick={() => loadModels(account)}
                          className="rounded-md p-1 text-zinc-500 hover:bg-white/5 hover:text-zinc-300"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Remove account"
                          onClick={() => removeAccount(account.id)}
                          className="rounded-md p-1 text-zinc-500 hover:bg-white/5 hover:text-zinc-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-2">
                        {list?.length ? (
                          <select
                            value={account.selectedModel}
                            onChange={(e) => updateAccount(account.id, { selectedModel: e.target.value })}
                            className={`${inputClass} py-1.5 text-[12px]`}
                          >
                            {!list.includes(account.selectedModel) && <option value={account.selectedModel}>{account.selectedModel}</option>}
                            {list.map((m) => (
                              <option key={m} value={m} className="bg-[#0A0A0B]">
                                {m}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            value={account.selectedModel}
                            onChange={(e) => updateAccount(account.id, { selectedModel: e.target.value })}
                            placeholder="Model id"
                            spellCheck={false}
                            className={`${inputClass} py-1.5 text-[12px]`}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {busy && <Loader2 className="mt-3 h-4 w-4 animate-spin text-zinc-500" />}
              {status && <p className="mt-3 text-[11px] text-zinc-500">{status}</p>}
            </div>
          </>
        )}

        {view === "pick" && (
          <>
            {header("Add account", state.accounts.length ? "list" : undefined)}
            <div className="grid flex-1 grid-cols-2 gap-2 overflow-y-auto px-5 py-4">
              {providerInfo.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => pickProvider(p.id)}
                  className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-3 text-left text-[12px] text-zinc-300 hover:border-white/20 hover:bg-white/[0.05]"
                >
                  {p.id === "local" ? <Cpu className="h-4 w-4 text-zinc-500" /> : <LogIn className="h-4 w-4 text-zinc-500" />}
                  {p.label}
                </button>
              ))}
            </div>
          </>
        )}

        {view === "add" && (
          <>
            {header(info.label, "pick")}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {provider === "local" ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={scanLocal}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2.5 text-[13px] text-zinc-100 hover:border-white/25 disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cpu className="h-4 w-4" strokeWidth={1.75} />}
                    Detect local models
                  </button>
                  {local.map((group) => (
                    <div key={group.baseUrl}>
                      <p className={labelClass}>{group.label}</p>
                      <div className="space-y-1">
                        {group.models.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => addAccount(createLocalAccount(`${group.label} · ${m}`, group.baseUrl, m))}
                            className="flex w-full items-center justify-between rounded-lg border border-white/10 px-3 py-2 text-left text-[12px] text-zinc-300 hover:border-white/20"
                          >
                            <span className="truncate">{m}</span>
                            <Plus className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <>
                  <div className="flex rounded-lg border border-white/10 p-0.5">
                    {(["browser", "apikey"] as Tab[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTab(t)}
                        className={`flex-1 rounded-md py-1.5 text-[12px] ${tab === t ? "bg-white/[0.08] text-zinc-100" : "text-zinc-500 hover:text-zinc-300"}`}
                      >
                        {t === "browser" ? "Browser Sign-in" : "API Key"}
                      </button>
                    ))}
                  </div>

                  {tab === "browser" && cliKind ? (
                    <div className="space-y-3">
                      <p className="text-[11px] leading-relaxed text-zinc-500">
                        Uses the official {cliKind === "claude" ? "Claude Code" : "Codex"} CLI installed on this computer. You sign in with your{" "}
                        {cliKind === "claude" ? "Claude" : "ChatGPT"} account inside that tool; Mistbar never sees your password or tokens. Runs without file or shell tools.
                      </p>
                      <div className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-[12px]">
                        <span className={`h-1.5 w-1.5 rounded-full ${cli?.installed ? "bg-emerald-400" : "bg-zinc-600"}`} />
                        <span className="text-zinc-300">
                          {cli?.installed ? `${cliKind} ${cli.version}` : `${cliKind} not found in PATH`}
                        </span>
                      </div>
                      {cli?.installed ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              const account = createCliAccount(cliKind);
                              setStatus("Waiting for sign-in in your browser...");
                              await cliLogin(cliKind, account.id);
                              const s = await cliAccountStatus(cliKind, account.id);
                              if (!s.logged_in) {
                                cliRemoveAccount(account.id).catch(() => {});
                                throw new Error("Sign-in was not completed.");
                              }
                              const name = cliKind === "claude" ? "Claude" : "ChatGPT";
                              addAccount({ ...account, label: `${name} · ${s.email || "signed in"}` });
                            })
                          }
                          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-2.5 text-[12px] font-medium text-[#0A0A0B] hover:bg-white disabled:opacity-50"
                        >
                          <LogIn className="h-3.5 w-3.5" />
                          Add account & sign in
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              setStatus(`Downloading ${cliKind === "claude" ? "Claude Code" : "Codex"}...`);
                              const version = await cliInstall(cliKind);
                              setClis(await cliStatus());
                              setStatus(`Downloaded ${version}`);
                            })
                          }
                          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2.5 text-[13px] text-zinc-100 hover:border-white/25 disabled:opacity-50"
                        >
                          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" strokeWidth={1.75} />}
                          Download {cliKind === "claude" ? "Claude Code" : "Codex"}
                        </button>
                      )}
                    </div>
                  ) : tab === "browser" ? (
                    <div className="space-y-3">
                      {provider === "gemini" && (
                        <div>
                          <p className={labelClass}>Google OAuth Client ID</p>
                          <input
                            value={clientId}
                            onChange={(e) => setClientId(e.target.value)}
                            placeholder="xxxx.apps.googleusercontent.com"
                            spellCheck={false}
                            className={inputClass}
                          />
                        </div>
                      )}
                      {!info.oauth && (
                        <p className="text-[11px] leading-relaxed text-zinc-500">
                          {info.label} has no public sign-in for third-party apps. This opens the key page in your browser; paste the key in the API Key tab.
                        </p>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={browserSignIn}
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2.5 text-[13px] text-zinc-100 hover:border-white/25 disabled:opacity-50"
                      >
                        {busy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : info.oauth ? (
                          <LogIn className="h-4 w-4" strokeWidth={1.75} />
                        ) : (
                          <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
                        )}
                        {info.oauth ? "Sign in in browser" : "Open key page"}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <p className={labelClass}>API key</p>
                        <input
                          type="password"
                          value={apiKey}
                          onChange={(e) => setApiKey(e.target.value)}
                          placeholder="Paste your key"
                          spellCheck={false}
                          autoComplete="off"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <p className={labelClass}>Base URL (optional)</p>
                        <input
                          value={baseUrl}
                          onChange={(e) => setBaseUrl(e.target.value)}
                          placeholder={info.baseUrl}
                          spellCheck={false}
                          className={inputClass}
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => openUrl(info.keysUrl)}
                          className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-[12px] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Get key
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={connectKey}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-2 text-[12px] font-medium text-[#0A0A0B] hover:bg-white disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Connect
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
              {status && <p className="text-[11px] text-zinc-500">{status}</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
