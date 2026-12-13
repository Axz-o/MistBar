import { useMemo, useState } from "react";
import { Check, Plus } from "lucide-react";
import { ProviderLogo, providerKey } from "./ModelIcon";
import { modelsFor } from "../lib/models";
import type { AccountsState } from "../lib/accounts";
import type { Preferences } from "../lib/preferences";

interface Props {
  accounts: AccountsState;
  prefs: Preferences;
  onSelect: (accountId: string, model: string) => void;
  onEffort: (effort: Preferences["effort"]) => void;
  onManage: () => void;
}

const efforts: Preferences["effort"][] = ["low", "medium", "high"];

export default function ModelPicker({ accounts, prefs, onSelect, onEffort, onManage }: Props) {
  const groups = useMemo(() => {
    const map = new Map<string, string[]>();
    accounts.accounts.forEach((a) => map.set(providerKey(a), [...(map.get(providerKey(a)) ?? []), a.id]));
    return [...map.entries()];
  }, [accounts]);
  const activeKey = providerKey(accounts.accounts.find((a) => a.id === accounts.activeId) ?? null);
  const [group, setGroup] = useState(groups.find(([k]) => k === activeKey)?.[0] ?? groups[0]?.[0]);
  const [query, setQuery] = useState("");
  const ids = groups.find(([k]) => k === group)?.[1] ?? [];
  const list = accounts.accounts.filter((a) => ids.includes(a.id));

  return (
    <div className={`absolute bottom-full right-3 z-10 mb-2 flex h-80 w-[380px] overflow-hidden rounded-2xl bg-[#1f1f22]/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_20px_50px_-10px_rgba(0,0,0,0.8)] backdrop-blur-2xl ${prefs.animations ? "animate-menu origin-bottom-right" : ""}`}>
      <div className="flex w-14 shrink-0 flex-col items-center gap-1.5 bg-black/20 py-3">
        {groups.map(([key, gids]) => (
          <button key={key} type="button" onClick={() => setGroup(key)} className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${group === key ? "bg-white/[0.1] text-zinc-100" : "text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-300"}`}>
            <ProviderLogo account={accounts.accounts.find((a) => a.id === gids[0]) ?? null} size={18} />
            <span className="absolute -bottom-0.5 -right-0.5 rounded-full bg-[#1f1f22] px-1 text-[9px] font-semibold text-zinc-300">{gids.length}</span>
          </button>
        ))}
        <button type="button" onClick={onManage} className="mt-auto flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-300">
          <Plus className="h-4 w-4" />
        </button>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="space-y-2 px-3 pt-3">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search models" spellCheck={false} className="w-full rounded-lg bg-white/[0.05] px-3 py-1.5 text-[12px] text-zinc-100 placeholder-zinc-500 outline-none" />
        </div>
        <div className="flex-1 overflow-y-auto px-1.5 py-2">
          {list.map((a) => (
            <div key={a.id} className="pb-1">
              <p className="truncate px-2 pb-1 pt-1 text-[11px] text-zinc-500">{a.label}</p>
              {modelsFor(a)
                .filter((m) => m.label.toLowerCase().includes(query.toLowerCase()) || m.id.toLowerCase().includes(query.toLowerCase()))
                .map((m) => {
                  const on = a.id === accounts.activeId && a.selectedModel === m.id;
                  return (
                    <button key={m.id} type="button" onClick={() => onSelect(a.id, m.id)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] text-zinc-200 hover:bg-white/[0.06]">
                      <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${on ? "border-zinc-100 bg-zinc-100 text-[#0A0A0B]" : "border-white/25"}`}>{on && <Check className="h-2.5 w-2.5" strokeWidth={3} />}</span>
                      <span className="truncate">{m.label}</span>
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between bg-black/15 px-3 py-2 text-[12px]">
          <span className="text-zinc-500">Effort</span>
          <div className="flex rounded-lg bg-white/[0.05] p-0.5">
            {efforts.map((e) => (
              <button key={e} type="button" onClick={() => onEffort(e)} className={`rounded-md px-2.5 py-1 capitalize ${prefs.effort === e ? "bg-white/[0.12] text-zinc-100" : "text-zinc-500 hover:text-zinc-300"}`}>{e}</button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
