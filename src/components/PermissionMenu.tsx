import { Check, Eye, MessageSquare, ShieldAlert } from "lucide-react";
import type { Preferences } from "../lib/preferences";

const options: { id: Preferences["access"]; title: string; hint: string; icon: typeof Eye }[] = [
  { id: "chat", title: "Chat only", hint: "No access to files or commands.", icon: MessageSquare },
  { id: "read", title: "Read files", hint: "Can read your files. Changes go through an approval card.", icon: Eye },
  { id: "full", title: "Full access", hint: "Can change files and run commands without asking.", icon: ShieldAlert },
];

export const accessLabel = (a: Preferences["access"]) => options.find((o) => o.id === a)?.title ?? "Chat only";
export const AccessIcon = ({ access }: { access: Preferences["access"] }) => {
  const Icon = options.find((o) => o.id === access)?.icon ?? MessageSquare;
  return <Icon className="h-3.5 w-3.5" />;
};

export default function PermissionMenu({ prefs, onChange }: { prefs: Preferences; onChange: (a: Preferences["access"]) => void }) {
  return (
    <div className={`absolute bottom-full right-3 z-10 mb-2 w-[340px] rounded-2xl bg-[#1f1f22]/95 p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_20px_50px_-10px_rgba(0,0,0,0.8)] backdrop-blur-2xl ${prefs.animations ? "animate-menu origin-bottom-right" : ""}`}>
      <p className="px-2.5 pb-1 pt-1.5 text-[11px] text-zinc-500">AI permissions</p>
      {options.map((o) => (
        <button key={o.id} type="button" onClick={() => onChange(o.id)} className={`flex w-full items-start gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-white/[0.06] ${prefs.access === o.id ? "bg-white/[0.05]" : ""}`}>
          <o.icon className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] text-zinc-100">{o.title}</span>
            <span className="block text-[12px] text-zinc-500">{o.hint}</span>
          </span>
          {prefs.access === o.id && <Check className="mt-0.5 h-4 w-4 shrink-0 text-zinc-300" />}
        </button>
      ))}
    </div>
  );
}
