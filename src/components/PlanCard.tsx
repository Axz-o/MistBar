import { useState } from "react";
import { ArrowRight, Check, Loader2, Undo2 } from "lucide-react";
import { applyPlan, undoPlan, type FileMove, type OrganizePlan } from "../skills/organize";

type Stage = "review" | "applying" | "done" | "undone" | "cancelled";

export default function PlanCard({ plan }: { plan: OrganizePlan }) {
  const [selected, setSelected] = useState<Set<number>>(() => new Set(plan.moves.map((_, i) => i)));
  const [stage, setStage] = useState<Stage>("review");
  const [applied, setApplied] = useState<FileMove[]>([]);
  const [error, setError] = useState("");

  if (!plan.moves.length) return <p className="text-[14px] text-zinc-400">Nothing to move in {plan.root}.</p>;

  const toggle = (i: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  const apply = async () => {
    setStage("applying");
    setError("");
    try {
      const done = await applyPlan(plan.folder, plan.moves.filter((_, i) => selected.has(i)));
      setApplied(done);
      setStage("done");
    } catch (e) {
      setError(String(e));
      setStage("review");
    }
  };

  const undo = async () => {
    try {
      await undoPlan(plan.folder, applied);
      setStage("undone");
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <div className="space-y-3 text-[14px]">
      <p className="text-zinc-300">
        Plan for <span className="text-zinc-100">{plan.root}</span> · {plan.moves.length} files
      </p>
      <div className="max-h-64 space-y-0.5 overflow-y-auto rounded-xl bg-white/[0.03] p-1.5">
        {plan.moves.map((m, i) => (
          <button
            key={i}
            type="button"
            disabled={stage !== "review"}
            onClick={() => toggle(i)}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-white/[0.05] disabled:hover:bg-transparent"
          >
            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${selected.has(i) ? "bg-zinc-100 text-[#0A0A0B]" : "bg-white/10"}`}>
              {selected.has(i) && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
            <span className="min-w-0 flex-1 truncate text-zinc-300">{m.from}</span>
            <ArrowRight className="h-3 w-3 shrink-0 text-zinc-600" />
            <span className="min-w-0 flex-1 truncate text-zinc-100">{m.to}</span>
          </button>
        ))}
      </div>
      {error && <p className="text-[13px] text-zinc-400">{error}</p>}
      {stage === "review" && (
        <div className="flex gap-2">
          <button type="button" disabled={!selected.size} onClick={apply} className="rounded-xl bg-zinc-100 px-4 py-1.5 text-[13px] font-medium text-[#0A0A0B] disabled:opacity-30">
            Apply {selected.size} moves
          </button>
          <button type="button" onClick={() => setStage("cancelled")} className="rounded-xl px-4 py-1.5 text-[13px] text-zinc-400 hover:bg-white/5 hover:text-zinc-200">
            Cancel
          </button>
        </div>
      )}
      {stage === "applying" && <Loader2 className="h-4 w-4 animate-spin text-zinc-400" />}
      {stage === "done" && (
        <div className="flex items-center gap-3 text-zinc-400">
          <span>Moved {applied.length} files.</span>
          <button type="button" onClick={undo} className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] hover:bg-white/5 hover:text-zinc-200">
            <Undo2 className="h-3.5 w-3.5" />
            Undo
          </button>
        </div>
      )}
      {stage === "undone" && <p className="text-zinc-400">Moves undone.</p>}
      {stage === "cancelled" && <p className="text-zinc-500">Cancelled. No files were changed.</p>}
    </div>
  );
}
