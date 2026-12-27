import { useEffect, useRef, useState, DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import { createNotebook, errorMessage, getLimits, UploadLimits } from "../api";

const DEFAULT_LIMITS: UploadLimits = { max_files: 5, max_file_mb: 5, max_upload_mb: 25 };
const EXT = [".csv", ".xlsx", ".xls", ".json"];

const IDEAS = [
  "Comprehensive exploratory data analysis",
  "Clean the data and handle missing values",
  "Engineer useful features",
  "Train and compare machine learning models",
];
const LEVELS = [
  ["Beginner", "Step-by-step explanations and accessible code."],
  ["Intermediate", "Thorough EDA, metrics, and practical modeling."],
  ["Expert", "Technical detail and robust analytical methods."],
] as const;

const fmt = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const fileType = (name: string) => (name.split(".").pop() || "FILE").toUpperCase();

export default function CreateNotebook() {
  const nav = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState("");
  const [level, setLevel] = useState<(typeof LEVELS)[number][0]>("Intermediate");
  const [problems, setProblems] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [limits, setLimits] = useState<UploadLimits>(DEFAULT_LIMITS);

  useEffect(() => {
    let alive = true;
    getLimits()
      .then((l) => { if (alive && l) setLimits(l); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const add = (incoming: FileList | File[]) => {
    const next = [...files];
    const issues: string[] = [];
    const maxBytes = limits.max_file_mb * 1024 * 1024;
    const uploadBytes = limits.max_upload_mb * 1024 * 1024;
    let totalBytes = next.reduce((sum, f) => sum + f.size, 0);
    for (const f of Array.from(incoming)) {
      const ext = "." + (f.name.split(".").pop() || "").toLowerCase();
      if (!EXT.includes(ext)) issues.push(`${f.name}: use CSV, XLSX, XLS or JSON.`);
      else if (f.size > maxBytes) issues.push(`${f.name}: larger than ${limits.max_file_mb} MB.`);
      else if (f.size === 0) issues.push(`${f.name}: the file is empty.`);
      else if (next.length >= limits.max_files) issues.push(`${f.name}: only ${limits.max_files} files per notebook.`);
      else if (next.some((n) => n.name === f.name && n.size === f.size)) continue;
      else if (totalBytes + f.size > uploadBytes) issues.push(`All files together must stay under ${limits.max_upload_mb} MB.`);
      else {
        next.push(f);
        totalBytes += f.size;
      }
    }
    setFiles(next);
    setProblems(issues);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    add(e.dataTransfer.files);
  };

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      const request = text.trim() || "No specific task provided. Independently explore the dataset and select relevant analysis opportunities.";
      const instructions = `Expertise level: ${level}.\n\nUser request: ${request}`;
      const { id } = await createNotebook(files, instructions);
      nav(`/notebook/${id}/processing`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const addIdea = (idea: string) => setText((t) => (t.trim() ? `${t.trim()}\n- ${idea}` : `- ${idea}`));

  return (
    <div className="mx-auto max-w-4xl px-5 py-12">
      <div className="animate-fade-up">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-brand">New analysis</p>
        <h1 className="mt-2 text-4xl font-bold sm:text-5xl">Create your notebook</h1>
        <p className="mt-3 text-ink-soft">Turn your dataset into meaningful insights with AI-powered analysis.</p>
      </div>

      <section className="panel mt-8 p-5 animate-fade-up-delay sm:p-7">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand/10 font-mono text-sm font-bold text-brand">01</span>
          <div>
            <h2 className="text-lg font-bold">Upload your datasets</h2>
            <p className="text-xs text-ink-faint">Drag and drop your files here, or browse your device.</p>
          </div>
        </div>
        <div
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
          className={`mt-5 rounded-2xl border-2 border-dashed p-8 text-center transition-all duration-200 ${over ? "border-brand bg-brand/5" : "border-line bg-[#0D121C] hover:border-[#46536A]"}`}
        >
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-marker text-2xl font-semibold text-[#080B12] shadow-[0_4px_14px_rgba(255,210,31,.14)]">+</span>
          <p className="mt-4 font-bold">{over ? "Release to add your files" : "Drop files here"}</p>
          <p className="mt-1 text-sm text-ink-soft">
            CSV, XLSX, XLS, or JSON · up to {limits.max_files} files · {limits.max_file_mb}&nbsp;MB each
            {limits.max_upload_mb < limits.max_files * limits.max_file_mb ? ` · ${limits.max_upload_mb} MB total` : ""}
          </p>
          <button type="button" className="btn-ghost mt-5" onClick={() => input.current?.click()}>Choose files</button>
          <input ref={input} type="file" multiple hidden accept={EXT.join(",")} onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ""; }} />
        </div>

        {problems.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm text-danger" role="alert">
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        )}

        {files.length > 0 && (
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-[#0D121C]">
            {files.map((f) => (
              <li key={f.name + f.size} className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="min-w-0 truncate font-mono"><span className="mr-2 inline-grid h-7 min-w-7 place-items-center rounded-lg bg-brand/10 px-1 text-[10px] text-brand">{fileType(f.name)}</span>{f.name} <span className="text-ink-faint">· {fmt(f.size)}</span></span>
                <span className="ml-3 flex shrink-0 items-center gap-3"><span className="text-xs text-emerald-400">Selected</span><button className="font-medium text-ink-soft hover:text-danger" onClick={() => setFiles(files.filter((x) => x !== f))} aria-label={`Remove ${f.name}`}>Remove</button></span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel mt-5 p-5 sm:p-7">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand/10 font-mono text-sm font-bold text-brand">02</span>
          <div>
            <h2 className="text-lg font-bold">What would you like to discover?</h2>
            <p className="text-xs text-ink-faint">Describe your analysis goals, questions, or expected outcomes.</p>
          </div>
        </div>
        <textarea
          className="field mt-5 min-h-[150px] resize-y"
          value={text}
          maxLength={3800}
          onChange={(e) => setText(e.target.value)}
          placeholder="Describe what you want to understand or investigate. Leave this empty and Pyventa.ai will explore your dataset and identify relevant analysis opportunities."
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {IDEAS.map((idea) => (
            <button key={idea} type="button" onClick={() => addIdea(idea)} className="rounded-full border border-line bg-[#182233] px-3 py-1.5 text-sm text-ink-soft transition-all hover:border-[#46536A] hover:text-white">
              + {idea}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-ink-faint">Leave it empty for an autonomous analysis based on your data.</p>
      </section>

      <section className="panel mt-5 p-5 sm:p-7">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand/10 font-mono text-sm font-bold text-brand">03</span>
          <div>
            <h2 className="text-lg font-bold">Choose your analysis level</h2>
            <p className="text-xs text-ink-faint">Select the depth and explanation style for your notebook.</p>
          </div>
        </div>
        <fieldset className="mt-5 grid gap-3 sm:grid-cols-3">
          <legend className="sr-only">Analysis level</legend>
          {LEVELS.map(([name, description]) => (
            <label key={name} className={`cursor-pointer rounded-xl border p-4 transition-colors ${level === name ? "border-brand bg-brand/5" : "border-line bg-[#0D121C] hover:border-[#46536A]"}`}>
              <span className="flex items-center gap-2 font-semibold">
                <input type="radio" name="expertise-level" value={name} checked={level === name} onChange={() => setLevel(name)} className="accent-[#FFD21F]" />
                {name}
              </span>
              <span className="mt-2 block pl-6 text-xs leading-5 text-ink-soft">{description}</span>
            </label>
          ))}
        </fieldset>
      </section>

      {error && <p role="alert" className="mt-6 rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-300">{error}</p>}

      {busy && (
        <p role="status" className="mt-6 rounded-lg border border-brand/30 bg-brand/10 px-4 py-3 text-sm text-brand">
          Pyventa.ai is profiling your data and running every notebook cell. This usually takes under two minutes — keep this tab open.
        </p>
      )}

      <div className="mt-8">
        <button className="btn-primary !rounded-[10px] !px-6 !py-3 text-base" disabled={files.length === 0 || busy} onClick={submit}>
          {busy ? "Generating your notebook…" : "Generate notebook →"}
        </button>
        <p className="mt-3 text-sm text-ink-faint">Your notebook will be generated based on your dataset and analysis requirements.</p>
      </div>
    </div>
  );
}
