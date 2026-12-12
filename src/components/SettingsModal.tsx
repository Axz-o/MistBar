import { useEffect, useState } from "react";
import { Check, Eye, EyeOff, Loader2, LogIn, RefreshCw, Search, X } from "lucide-react";
import { connectOpenRouter } from "../lib/auth";
import {
  detectLocalModels,
  getProvider,
  listModels,
  providers,
  saveConfig,
  type AiConfig,
  type ProviderId,
} from "../lib/ai";

interface SettingsModalProps {
  config: AiConfig;
  onClose: () => void;
  onSave: (config: AiConfig) => void;
}

export default function SettingsModal({ config, onClose, onSave }: SettingsModalProps) {
  const [draft, setDraft] = useState<AiConfig>(config);
  const [showKey, setShowKey] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  const provider = getProvider(draft.provider);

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

  const selectProvider = (id: ProviderId) => {
    const next = getProvider(id);
    setDraft((d) => ({ ...d, provider: id, baseUrl: next.baseUrl, model: "" }));
    setModels([]);
    setStatus("");
  };

  const detectLocal = async () => {
    setBusy(true);
    setStatus("");
    try {
      const found = await detectLocalModels();
      if (!found.length) {
        setStatus("No local models found on ports 1234 or 11434.");
        setModels([]);
        return;
      }
      const preferred = found.find((f) => f.provider === draft.provider) ?? found[0];
      setDraft((d) => ({
        ...d,
        provider: preferred.provider,
        baseUrl: preferred.baseUrl,
        model: preferred.models.includes(d.model) ? d.model : preferred.models[0],
      }));
      setModels(preferred.models);
      setStatus(
        found.map((f) => `${getProvider(f.provider).label}: ${f.models.length}`).join(" · "),
      );
    } finally {
      setBusy(false);
    }
  };

  const fetchRemote = async () => {
    setBusy(true);
    setStatus("");
    try {
      const list = await listModels(draft.baseUrl, draft.apiKey);
      setModels(list);
      setStatus(`${list.length} models available`);
      if (list.length && !list.includes(draft.model)) setDraft((d) => ({ ...d, model: list[0] }));
    } catch (error) {
      setStatus(`Could not load models (${(error as Error).message})`);
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    saveConfig(draft);
    onSave(draft);
  };

  const inputClass =
    "w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[13px] text-zinc-100 placeholder-zinc-600 outline-none focus:border-white/20";

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-black/40 p-4">
      <div className="flex max-h-full w-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0B]/95 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <span className="text-[13px] font-medium text-zinc-200">Settings</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-500 hover:bg-white/5 hover:text-zinc-300"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setStatus("Waiting for OpenRouter login in your browser...");
              try {
                const key = await connectOpenRouter();
                setDraft((d) => ({
                  ...d,
                  provider: "openrouter",
                  baseUrl: getProvider("openrouter").baseUrl,
                  apiKey: key,
                  model: d.model || "openai/gpt-4o-mini",
                }));
                setStatus("Connected with OpenRouter. Pick a model and save.");
              } catch (error) {
                setStatus(`OpenRouter login failed (${(error as Error).message})`);
              } finally {
                setBusy(false);
              }
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2.5 text-[13px] text-zinc-100 hover:border-white/25 hover:bg-white/[0.1] disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" strokeWidth={1.75} />}
            Connect with OpenRouter
          </button>

          <div>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">Provider</p>
            <div className="grid grid-cols-2 gap-2">
              {providers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => selectProvider(p.id)}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-[12px] transition-colors ${
                    draft.provider === p.id
                      ? "border-white/25 bg-white/[0.08] text-zinc-100"
                      : "border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/20"
                  }`}
                >
                  <span className="truncate">{p.label}</span>
                  {draft.provider === p.id && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">Base URL</p>
            <input
              value={draft.baseUrl}
              onChange={(e) => setDraft((d) => ({ ...d, baseUrl: e.target.value }))}
              spellCheck={false}
              className={inputClass}
            />
          </div>

          <div>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              API key{provider.local ? " (optional)" : ""}
            </p>
            <div className="relative">
              <input
                type={showKey ? "text" : "password"}
                value={draft.apiKey}
                onChange={(e) => setDraft((d) => ({ ...d, apiKey: e.target.value }))}
                placeholder={provider.local ? "Not required for local models" : "sk-..."}
                spellCheck={false}
                autoComplete="off"
                className={`${inputClass} pr-9`}
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-zinc-300"
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Model</p>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={detectLocal}
                  disabled={busy}
                  className="flex items-center gap-1.5 rounded-md border border-white/10 px-2 py-1 text-[11px] text-zinc-400 hover:border-white/20 hover:text-zinc-200 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />}
                  Detect local models
                </button>
                <button
                  type="button"
                  onClick={fetchRemote}
                  disabled={busy}
                  title="Load models from Base URL"
                  className="rounded-md border border-white/10 px-2 py-1 text-zinc-400 hover:border-white/20 hover:text-zinc-200 disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              </div>
            </div>
            {models.length > 0 ? (
              <select
                value={draft.model}
                onChange={(e) => setDraft((d) => ({ ...d, model: e.target.value }))}
                className={`${inputClass} appearance-none`}
              >
                {models.map((m) => (
                  <option key={m} value={m} className="bg-[#0A0A0B]">
                    {m}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={draft.model}
                onChange={(e) => setDraft((d) => ({ ...d, model: e.target.value }))}
                placeholder="e.g. openai/gpt-4o-mini or llama3.2"
                spellCheck={false}
                className={inputClass}
              />
            )}
            {status && <p className="mt-2 text-[11px] text-zinc-500">{status}</p>}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-white/10 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-[12px] text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            className="rounded-lg bg-zinc-100 px-3 py-1.5 text-[12px] font-medium text-[#0A0A0B] hover:bg-white"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
