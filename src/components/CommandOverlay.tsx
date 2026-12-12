import { useCallback, useEffect, useRef, useState } from "react";
import { CornerDownLeft, Search, Settings } from "lucide-react";
import { presets, type Preset } from "../skills/presets";
import { hideWindow, onWindowShown } from "../lib/window";

export default function CommandOverlay() {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const focusInput = useCallback(() => {
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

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
        hideWindow();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const applyPreset = (preset: Preset) => {
    setQuery(preset.prompt);
    focusInput();
  };

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
  };

  return (
    <div className="flex h-full w-full items-center justify-center p-3">
      <div className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0A0A0B]/85 shadow-2xl shadow-black/50 backdrop-blur-xl">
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
        </div>

        <div className="flex items-center justify-between border-t border-white/10 px-5 py-2.5 text-[11px] text-zinc-500">
          <div className="flex items-center gap-2">
            <span>Esc to close</span>
            <span className="text-zinc-700">·</span>
            <span>Enter to run</span>
          </div>
          <button
            type="button"
            title="Settings"
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-zinc-500 transition-colors hover:bg-white/5 hover:text-zinc-300"
          >
            <Settings className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Settings</span>
          </button>
        </div>
      </div>
    </div>
  );
}
