import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronUp, CornerDownLeft, Plus, Search, Settings } from "lucide-react";
import { presets, type Preset } from "../skills/presets";
import { hideWindow, onWindowShown, resizeWindow } from "../lib/window";
import { streamChat } from "../lib/ai";
import {
  activeAccount,
  isReady,
  loadAccounts,
  refreshIfNeeded,
  saveAccounts,
  type AccountsState,
} from "../lib/accounts";
import SettingsModal from "./SettingsModal";
import ResponseCard from "./ResponseCard";

const BASE_HEIGHT = 440;
const EXPANDED_HEIGHT = 620;

export default function CommandOverlay() {
  const [query, setQuery] = useState("");
  const [accounts, setAccounts] = useState<AccountsState>(loadAccounts);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [response, setResponse] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const [hasRun, setHasRun] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const account = activeAccount(accounts);
  const connected = isReady(account);

  const updateAccounts = useCallback((next: AccountsState) => {
    saveAccounts(next);
    setAccounts(next);
  }, []);

  const focusInput = useCallback(() => {
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  const newPrompt = useCallback(() => {
    abortRef.current?.abort();
    setQuery("");
    setResponse("");
    setError("");
    setStreaming(false);
    setHasRun(false);
    focusInput();
  }, [focusInput]);

  useEffect(() => {
    resizeWindow(hasRun || settingsOpen ? EXPANDED_HEIGHT : BASE_HEIGHT).catch(() => {});
  }, [hasRun, settingsOpen]);

  useEffect(() => {
    focusInput();
    window.addEventListener("focus", focusInput);
    const unlisten = onWindowShown(focusInput);
    return () => {
      window.removeEventListener("focus", focusInput);
      unlisten.then((fn) => fn());
    };
  }, [focusInput]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (switcherOpen) setSwitcherOpen(false);
        else hideWindow();
      } else if (event.ctrlKey && event.key === ",") {
        event.preventDefault();
        setSettingsOpen(true);
      } else if (event.ctrlKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        newPrompt();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [newPrompt, switcherOpen]);

  const applyPreset = (preset: Preset) => {
    setQuery(preset.prompt);
    focusInput();
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const prompt = query.trim();
    if (!prompt || streaming) return;
    if (!connected || !account) {
      setSettingsOpen(true);
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setHasRun(true);
    setResponse("");
    setError("");
    setStreaming(true);
    try {
      const fresh = await refreshIfNeeded(account);
      if (fresh !== account) {
        updateAccounts({ ...accounts, accounts: accounts.accounts.map((a) => (a.id === fresh.id ? fresh : a)) });
      }
      await streamChat(fresh, prompt, (token) => setResponse((r) => r + token), controller.signal);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      if (abortRef.current === controller) setStreaming(false);
    }
  };

  return (
    <div className="flex h-full w-full items-center justify-center p-3">
      <div className="relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0A0A0B]/92 shadow-2xl shadow-black/50 backdrop-blur-xl">
        <form onSubmit={onSubmit} className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <Search className="h-5 w-5 shrink-0 text-zinc-500" strokeWidth={1.75} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="What should Mistbar do?"
            spellCheck={false}
            autoFocus
            className="w-full bg-transparent text-[15px] text-zinc-100 placeholder-zinc-500 outline-none"
          />
          <CornerDownLeft className="h-4 w-4 shrink-0 text-zinc-600" strokeWidth={1.75} />
        </form>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {hasRun ? (
            <ResponseCard text={response} streaming={streaming} error={error} />
          ) : (
            <>
              <p className="mb-3 px-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500">Quick actions</p>
              <div className="grid grid-cols-2 gap-2">
                {presets.map((preset) => {
                  const Icon = preset.icon;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left transition-colors hover:border-white/20 hover:bg-white/[0.07]"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-zinc-400 group-hover:text-zinc-200" strokeWidth={1.75} />
                      <span className="text-[13px] text-zinc-300 group-hover:text-zinc-100">{preset.title}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="relative flex items-center justify-between border-t border-white/10 px-5 py-2.5 text-[11px] text-zinc-500">
          <div className="flex items-center gap-2">
            <span>Esc to close</span>
            <span className="text-zinc-700">·</span>
            <span>Enter to run</span>
            {hasRun && (
              <>
                <span className="text-zinc-700">·</span>
                <button type="button" onClick={newPrompt} className="flex items-center gap-1 hover:text-zinc-300">
                  <Plus className="h-3 w-3" />
                  New prompt (Ctrl+N)
                </button>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              title="Switch account"
              onClick={() => (accounts.accounts.length ? setSwitcherOpen((v) => !v) : setSettingsOpen(true))}
              className="flex max-w-[200px] items-center gap-1.5 rounded-md px-2 py-1 hover:bg-white/5 hover:text-zinc-300"
            >
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${connected ? "bg-emerald-400" : "bg-zinc-600"}`} />
              <span className="truncate">{connected && account ? account.selectedModel : "Not connected"}</span>
              {accounts.accounts.length > 0 && <ChevronUp className="h-3 w-3 shrink-0" />}
            </button>
            <button
              type="button"
              title="Settings (Ctrl+,)"
              onClick={() => setSettingsOpen(true)}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-zinc-500 transition-colors hover:bg-white/5 hover:text-zinc-300"
            >
              <Settings className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Settings</span>
            </button>
          </div>

          {switcherOpen && (
            <div className="absolute bottom-full right-4 z-10 mb-2 max-h-64 w-72 overflow-y-auto rounded-xl border border-white/10 bg-[#0A0A0B]/95 p-1 shadow-2xl backdrop-blur-xl">
              {accounts.accounts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    updateAccounts({ ...accounts, activeId: a.id });
                    setSwitcherOpen(false);
                    focusInput();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-white/5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] text-zinc-200">{a.label}</p>
                    <p className="truncate text-[11px] text-zinc-500">{a.selectedModel || "No model selected"}</p>
                  </div>
                  {a.id === accounts.activeId && <Check className="h-3.5 w-3.5 shrink-0 text-zinc-300" />}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setSwitcherOpen(false);
                  setSettingsOpen(true);
                }}
                className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-white/10 px-3 py-2 text-left text-[12px] text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
              >
                <Settings className="h-3.5 w-3.5" />
                Manage accounts
              </button>
            </div>
          )}
        </div>

        {settingsOpen && (
          <SettingsModal
            state={accounts}
            onChange={setAccounts}
            onClose={() => {
              setSettingsOpen(false);
              focusInput();
            }}
          />
        )}
      </div>
    </div>
  );
}
