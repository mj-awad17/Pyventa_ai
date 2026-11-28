import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { errorMessage, getNotebook, NotebookMeta, Status } from "../api";

const STEPS: { label: string; states: Status[] }[] = [
  { label: "Inspecting uploaded datasets", states: ["queued", "inspecting"] },
  { label: "Planning and generating the notebook", states: ["generating"] },
  { label: "Executing and validating notebook cells", states: ["executing", "repairing"] },
];

export default function Processing() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const [meta, setMeta] = useState<NotebookMeta | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const m = await getNotebook(id);
        if (stop) return;
        setMeta(m);
        if (m.status === "completed") return nav(`/notebook/${id}`, { replace: true });
        if (m.status === "failed") return;
        setTimeout(tick, 1500);
      } catch (e) {
        if (!stop) setError(errorMessage(e, "This notebook is no longer available."));
      }
    };
    tick();
    return () => { stop = true; };
  }, [id, nav]);

  const active = meta ? Math.max(0, STEPS.findIndex((s) => s.states.includes(meta.status))) : 0;

  if (error || meta?.status === "failed") {
    return (
      <div className="mx-auto max-w-xl px-5 py-20">
        <h1 className="text-3xl font-bold">We couldn't finish this notebook</h1>
        <p role="alert" className="mt-4 rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-300">{error || meta?.error || "Generation failed."}</p>
        <p className="mt-4 text-ink-soft">Check that the file is a clean table with a header row, or simplify the instructions, then try again.</p>
        <Link to="/create" className="btn-primary mt-6">Start over</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-5 py-16 sm:py-20">
      <div className="panel overflow-hidden animate-fade-up">
        <div className="processing-shimmer h-1.5" />
        <div className="p-7 sm:p-8">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand/10">
            <span className="h-8 w-8 animate-[spin_3s_linear_infinite] rounded-full border-[3px] border-brand/20 border-t-brand" />
          </div>
          <h1 className="mt-5 text-center text-3xl font-bold">Pyventa.ai is analyzing your data</h1>
          <p className="mt-2 text-center text-ink-soft" aria-live="polite">{meta?.progress ?? "Connecting…"}</p>
      <ol className="mt-8 divide-y divide-line rounded-xl border border-line bg-[#0D121C]">
        {STEPS.map((s, i) => {
          const state = i < active ? "done" : i === active ? "active" : "todo";
          return (
            <li key={s.label} className="flex items-center gap-3 px-5 py-4">
              <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${state === "done" ? "bg-emerald-400/10 text-emerald-300" : state === "active" ? "bg-marker text-[#080B12]" : "bg-paper text-ink-faint"}`}>
                {state === "done" ? "✓" : i + 1}
              </span>
              <span className={state === "todo" ? "text-ink-faint" : "font-medium"}>{s.label}</span>
              {state === "active" && <span className="ml-auto h-4 w-4 animate-[spin_3s_linear_infinite] rounded-full border-2 border-brand/20 border-t-brand" aria-hidden />}
            </li>
          );
        })}
      </ol>
      <p className="mt-5 text-center text-sm text-ink-faint">This usually takes under two minutes. You can keep this tab open.</p>
        </div>
      </div>
    </div>
  );
}
