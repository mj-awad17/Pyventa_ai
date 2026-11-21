import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { errorMessage, getNotebook, NotebookMeta, Status } from "../api";

const STEPS: { label: string; states: Status[] }[] = [
  { label: "Inspecting your data", states: ["queued", "inspecting"] },
  { label: "Planning and writing the notebook", states: ["generating"] },
  { label: "Running every cell to check the results", states: ["executing", "repairing"] },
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
        <p role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-danger">{error || meta?.error || "Generation failed."}</p>
        <p className="mt-4 text-ink-soft">Check that the file is a clean table with a header row, or simplify the instructions, then try again.</p>
        <Link to="/create" className="btn-primary mt-6">Start over</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-5 py-20">
      <h1 className="text-3xl font-bold">Building your notebook</h1>
      <p className="mt-2 text-ink-soft" aria-live="polite">{meta?.progress ?? "Connecting…"}</p>
      <ol className="panel mt-8 divide-y divide-line">
        {STEPS.map((s, i) => {
          const state = i < active ? "done" : i === active ? "active" : "todo";
          return (
            <li key={s.label} className="flex items-center gap-3 px-5 py-4">
              <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${state === "done" ? "bg-brand text-white" : state === "active" ? "bg-marker text-ink" : "bg-paper text-ink-faint"}`}>
                {state === "done" ? "✓" : i + 1}
              </span>
              <span className={state === "todo" ? "text-ink-faint" : "font-medium"}>{s.label}</span>
              {state === "active" && <span className="ml-auto h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-hidden />}
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-sm text-ink-faint">This usually takes under two minutes. You can keep this tab open.</p>
    </div>
  );
}
