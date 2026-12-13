import { useCallback, useEffect, useRef, useState } from "react";
import { Brain, Eye, MessageSquare, ArrowUp, Check, ChevronDown, Plus, Settings, Sparkles } from "lucide-react";
import { presets, type Preset } from "../skills/presets";
import { hideWindow, onBackdrop, onWindowShown } from "../lib/window";
import { streamChat } from "../lib/ai";
import { modelLabel, modelsFor } from "../lib/models";
import {
  activeAccount,
  isReady,
  loadAccounts,
  refreshIfNeeded,
  saveAccounts,
  type AccountsState,
} from "../lib/accounts";
import { applyBackdrop, loadPreferences, savePreferences, type Preferences } from "../lib/preferences";
import SettingsModal from "./SettingsModal";
import ResponseCard from "./ResponseCard";
import PlanCard from "./PlanCard";
import { buildPlan, detectFolder, type OrganizePlan } from "../skills/organize";
import ModelIcon, { ProviderLogo } from "./ModelIcon";

const BASE_HEIGHT = 440;
const EXPANDED_HEIGHT = 620;

interface Turn {
  prompt: string;
  response: string;
  error: string;
  plan?: OrganizePlan;
}

function withHistory(turns: Turn[], prompt: string): string {
  const history = turns
    .filter((t) => t.response)
    .slice(-6)
    .map((t) => `User: ${t.prompt}\nAssistant: ${t.response}`)
    .join("\n\n");
  return history ? `Previous conversation:\n${history}\n\nUser: ${prompt}` : prompt;
}

export default function CommandOverlay() {
  const [query, setQuery] = useState("");
  const [accounts, setAccounts] = useState<AccountsState>(loadAccounts);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [prefs, setPrefs] = useState<Preferences>(loadPreferences);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [openKey, setOpenKey] = useState(0);
  const [nameDraft, setNameDraft] = useState("");
  const [shot, setShot] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const account = activeAccount(accounts);
  const connected = isReady(account);
  const hasRun = turns.length > 0;
  const onboarding = !prefs.userName.trim();
  const initial = prefs.userName.trim().charAt(0).toUpperCase();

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
    setTurns([]);
    setStreaming(false);
    focusInput();
  }, [focusInput]);

  useEffect(() => {
    applyBackdrop(prefs.screenBlur).catch(() => {});
  }, [prefs.screenBlur]);

  const updatePrefs = (next: Preferences) => {
    savePreferences(next);
    setPrefs(next);
    if (!next.draggable) setOffset({ x: 0, y: 0 });
  };

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [turns]);

  useEffect(() => {
    focusInput();
    window.addEventListener("focus", focusInput);
    const unlisten = onWindowShown(() => {
      setOpenKey((k) => k + 1);
      focusInput();
    });
    const unBackdrop = onBackdrop(setShot);
    return () => {
      window.removeEventListener("focus", focusInput);
      unlisten.then((fn) => fn());
      unBackdrop.then((fn) => fn());
    };
  }, [focusInput]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (pickerOpen) setPickerOpen(false);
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
  }, [newPrompt, pickerOpen]);

  const applyPreset = (preset: Preset) => {
    setQuery(preset.prompt);
    focusInput();
  };

  const patchLast = (patch: Partial<Turn> | ((t: Turn) => Partial<Turn>)) =>
    setTurns((list) => {
      const last = list[list.length - 1];
      if (!last) return list;
      const next = typeof patch === "function" ? patch(last) : patch;
      return [...list.slice(0, -1), { ...last, ...next }];
    });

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
    const fullPrompt = withHistory(turns, prompt);
    setQuery("");
    setTurns((list) => [...list, { prompt, response: "", error: "" }]);
    setStreaming(true);
    try {
      const fresh = await refreshIfNeeded(account);
      if (fresh !== account) {
        updateAccounts({ ...accounts, accounts: accounts.accounts.map((a) => (a.id === fresh.id ? fresh : a)) });
      }
      const folder = detectFolder(prompt);
      if (folder) {
        const plan = await buildPlan(fresh, folder, prompt, controller.signal);
        patchLast({ plan });
        return;
      }
      await streamChat(fresh, fullPrompt, (token) => patchLast((t) => ({ response: t.response + token })), controller.signal);
    } catch (e) {
      if ((e as Error).name !== "AbortError") patchLast({ error: (e as Error).message });
    } finally {
      if (abortRef.current === controller) setStreaming(false);
      focusInput();
    }
  };

  const selectModel = (accountId: string, model: string) => {
    updateAccounts({
      activeId: accountId,
      accounts: accounts.accounts.map((a) => (a.id === accountId ? { ...a, selectedModel: model } : a)),
    });
    setPickerOpen(false);
    focusInput();
  };

  const startDrag = (event: React.PointerEvent) => {
    if (!prefs.draggable || (event.target as HTMLElement).closest("input,button")) return;
    const startX = event.clientX - offset.x;
    const startY = event.clientY - offset.y;
    const move = (e: PointerEvent) => setOffset({ x: e.clientX - startX, y: e.clientY - startY });
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div
      key={openKey}
      onMouseDown={(e) => e.target === e.currentTarget && hideWindow()}
      className={`flex h-full w-full items-center justify-center relative ${prefs.animations ? "animate-fade" : "no-motion"}`}
    >
      {prefs.screenBlur && shot && (
        <img src={shot} alt="" draggable={false} className={`pointer-events-none absolute -inset-[80px] h-[calc(100%+160px)] w-[calc(100%+160px)] max-w-none object-cover ${prefs.animations ? "animate-fade" : ""}`} style={{ filter: "blur(28px) brightness(0.55) saturate(1.2)" }} />
      )}
      {prefs.screenBlur && <div className="pointer-events-none absolute inset-0 bg-black/25" />}
      <div
        onPointerDown={startDrag}
        style={{
          width: 680,
          height: hasRun || settingsOpen ? EXPANDED_HEIGHT : BASE_HEIGHT,
          transform: `translate(${offset.x}px, ${offset.y}px)`,
          transition: prefs.animations ? "height 220ms cubic-bezier(0.2,0.9,0.3,1)" : undefined,
        }}
        className={`relative flex flex-col overflow-hidden rounded-[28px] bg-[#1a1a1c]/90 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_30px_80px_-20px_rgba(0,0,0,0.75)] ${prefs.animations ? "animate-pop" : ""} ${prefs.draggable ? "cursor-default" : ""}`}
      >
        {onboarding && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#111113] px-10 text-center">
            <Sparkles className="h-7 w-7 text-zinc-300" strokeWidth={1.5} />
            <div>
              <p className="text-[18px] font-medium text-zinc-100">Welcome to Mistbar</p>
              <p className="mt-1 text-[13px] text-zinc-500">What should we call you?</p>
            </div>
            <form
              className="flex w-full max-w-xs gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (nameDraft.trim()) updatePrefs({ ...prefs, userName: nameDraft.trim() });
              }}
            >
              <input autoFocus value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder="Your name" spellCheck={false} className="flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[13px] text-zinc-100 outline-none focus:border-white/20" />
              <button type="submit" disabled={!nameDraft.trim()} className="rounded-xl bg-zinc-100 px-4 text-[13px] font-medium text-[#0A0A0B] disabled:opacity-30">Continue</button>
            </form>
          </div>
        )}
        <form onSubmit={onSubmit} className="flex items-center gap-3 px-5 pb-3 pt-4">
          <Sparkles className="h-[18px] w-[18px] shrink-0 text-zinc-400" strokeWidth={1.75} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={hasRun ? "Ask a follow-up" : prefs.userName ? `Hi ${prefs.userName}, ask anything` : "Ask Mistbar anything"}
            spellCheck={false}
            autoFocus
            className="w-full bg-transparent text-[17px] text-zinc-50 placeholder-zinc-500 outline-none"
          />
          <button
            type="submit"
            disabled={!query.trim() || streaming}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-[#0A0A0B] transition-opacity disabled:opacity-20"
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2.25} />
          </button>
        </form>

        
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4">
          {hasRun ? (
            <div className="space-y-5">
              {turns.map((turn, index) => (
                <div key={index} className="space-y-2.5">
                  <div className={`flex items-start justify-end gap-2 ${prefs.animations ? "animate-rise" : ""}`}>
                    <p className="max-w-[80%] select-text rounded-2xl bg-white/[0.08] px-4 py-2 text-[15px] text-zinc-100">
                      {turn.prompt}
                    </p>
                    <span className="mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-zinc-200 text-[11px] font-semibold text-[#0A0A0B]">{initial}</span>
                  </div>
                  <div className={`flex items-start gap-3 ${prefs.animations ? "animate-rise" : ""}`}>
                    <ModelIcon account={account} />
                    <div className="min-w-0 flex-1 pt-[1px]">
                  {turn.plan ? <PlanCard plan={turn.plan} /> : <ResponseCard
                    text={turn.response}
                    streaming={streaming && index === turns.length - 1}
                    error={turn.error}
                  />}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-0.5">
              {presets.map((preset) => {
                const Icon = preset.icon;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.06]"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-zinc-500" strokeWidth={1.75} />
                    <span className="text-[14px] text-zinc-300">{preset.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="relative flex items-center justify-between px-4 py-2.5 text-[12px] text-zinc-500">
          <div className="flex items-center gap-1">
            {hasRun ? (
              <button type="button" onClick={newPrompt} className="flex items-center gap-1 rounded-md px-2 py-1 hover:bg-white/5 hover:text-zinc-300">
                <Plus className="h-3 w-3" />
                New chat
                <span className="text-zinc-600">Ctrl N</span>
              </button>
            ) : (
              <span className="px-2">Esc to close</span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              title={prefs.access === "read" ? "AI can read your files (never changes them)" : "AI can only chat"}
              onClick={() => updatePrefs({ ...prefs, access: prefs.access === "read" ? "chat" : "read" })}
              className="flex h-7 items-center gap-1.5 rounded-md px-2 leading-none hover:bg-white/5 hover:text-zinc-300"
            >
              {prefs.access === "read" ? <Eye className="h-3.5 w-3.5" /> : <MessageSquare className="h-3.5 w-3.5" />}
              {prefs.access === "read" ? "Read files" : "Chat only"}
            </button>
            <button
              type="button"
              title="Thinking level"
              onClick={() => updatePrefs({ ...prefs, effort: prefs.effort === "low" ? "medium" : prefs.effort === "medium" ? "high" : "low" })}
              className="flex h-7 items-center gap-1.5 rounded-md px-2 leading-none hover:bg-white/5 hover:text-zinc-300"
            >
              <Brain className="h-3.5 w-3.5" />
              {prefs.effort[0].toUpperCase() + prefs.effort.slice(1)}
            </button>
            <button
              type="button"
              onClick={() => (accounts.accounts.length ? setPickerOpen((v) => !v) : setSettingsOpen(true))}
              className="flex h-7 max-w-[220px] items-center gap-1.5 rounded-md px-2 leading-none hover:bg-white/5 hover:text-zinc-300"
            >
              {connected && account ? <ProviderLogo account={account} size={13} className="text-zinc-200" /> : <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-600" />}
              <span className="truncate">{connected && account ? modelLabel(account) : "Connect a model"}</span>
              <ChevronDown className="h-3 w-3 shrink-0" />
            </button>
            <button
              type="button"
              title="Settings (Ctrl+,)"
              onClick={() => setSettingsOpen(true)}
              className="rounded-md p-1.5 hover:bg-white/5 hover:text-zinc-300"
            >
              <Settings className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>

          {pickerOpen && (
            <div className={`absolute inset-x-0 bottom-full z-10 max-h-72 overflow-y-auto bg-[#1a1a1c] px-3 pb-1 pt-2 shadow-[0_-12px_24px_-12px_rgba(0,0,0,0.6)] ${prefs.animations ? "animate-drawer" : ""}`} >
              {accounts.accounts.map((a) => (
                <div key={a.id} className="pb-1">
                  <p className="flex items-center gap-1.5 truncate px-2.5 pb-1 pt-1 text-[11px] text-zinc-500"><ProviderLogo account={a} size={11} />{a.label}</p>
                  {modelsFor(a).map((m) => {
                    const active = a.id === accounts.activeId && a.selectedModel === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => selectModel(a.id, m.id)}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12px] text-zinc-200 hover:bg-white/[0.08]"
                      >
                        <span className="flex min-w-0 items-center gap-2"><ProviderLogo account={a} size={13} className="text-zinc-400" /><span className="truncate">{m.label}</span></span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0 text-zinc-300" />}
                      </button>
                    );
                  })}
                </div>
              ))}
              <div className="my-1 h-px bg-white/[0.06]" />
              <button
                type="button"
                onClick={() => {
                  setPickerOpen(false);
                  setSettingsOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
              >
                <Settings className="h-3.5 w-3.5" />
                Manage accounts
              </button>
            </div>
          )}
        </div>

      </div>
      {settingsOpen && (
        <div style={{ height: EXPANDED_HEIGHT, transform: `translate(${offset.x}px, ${offset.y}px)` }} className="ml-3 flex">
      <SettingsModal
          state={accounts}
          prefs={prefs}
          onPrefsChange={updatePrefs}
          onChange={setAccounts}
          onClose={() => {
            setSettingsOpen(false);
            focusInput();
          }}
        />
        </div>
      )}
    </div>
  );
}
