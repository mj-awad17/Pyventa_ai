import { useRef, useState, DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import { createNotebook, errorMessage } from "../api";

const MAX_FILES = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const EXT = [".csv", ".xlsx", ".xls", ".json"];

const IDEAS = [
  "Comprehensive exploratory data analysis",
  "Clean the data and handle missing values",
  "Engineer useful features",
  "Train and compare machine learning models",
];

const fmt = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export default function CreateNotebook() {
  const nav = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  const add = (incoming: FileList | File[]) => {
    const next = [...files];
    const issues: string[] = [];
    for (const f of Array.from(incoming)) {
      const ext = "." + (f.name.split(".").pop() || "").toLowerCase();
      if (!EXT.includes(ext)) issues.push(`${f.name}: use CSV, XLSX, XLS or JSON.`);
      else if (f.size > MAX_BYTES) issues.push(`${f.name}: larger than 5 MB.`);
      else if (f.size === 0) issues.push(`${f.name}: the file is empty.`);
      else if (next.length >= MAX_FILES) issues.push(`${f.name}: only ${MAX_FILES} files per notebook.`);
      else if (!next.some((n) => n.name === f.name && n.size === f.size)) next.push(f);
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
      const { id } = await createNotebook(files, text);
      nav(`/notebook/${id}/processing`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const addIdea = (idea: string) => setText((t) => (t.trim() ? `${t.trim()}\n- ${idea}` : `- ${idea}`));

  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="text-3xl font-bold sm:text-4xl">Create a notebook</h1>
      <p className="mt-2 text-ink-soft">Add your data, then describe what you want done with it.</p>

      <section className="mt-8">
        <h2 className="text-lg font-bold">1. Your data</h2>
        <div
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
          className={`mt-3 rounded-xl border-2 border-dashed p-8 text-center transition-colors ${over ? "border-brand bg-brand-tint" : "border-line bg-white"}`}
        >
          <p className="font-medium">Drop files here</p>
          <p className="mt-1 text-sm text-ink-soft">CSV, XLSX, XLS or JSON · up to 5 files · 5 MB each</p>
          <button type="button" className="btn-ghost mt-4" onClick={() => input.current?.click()}>Choose files</button>
          <input ref={input} type="file" multiple hidden accept={EXT.join(",")} onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ""; }} />
        </div>

        {problems.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm text-danger" role="alert">
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        )}

        {files.length > 0 && (
          <ul className="panel mt-3 divide-y divide-line">
            {files.map((f) => (
              <li key={f.name + f.size} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span className="font-mono">{f.name} <span className="text-ink-faint">· {fmt(f.size)}</span></span>
                <button className="font-medium text-ink-soft hover:text-danger" onClick={() => setFiles(files.filter((x) => x !== f))} aria-label={`Remove ${f.name}`}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-bold">2. What should the notebook do?</h2>
        <textarea
          className="field mt-3 min-h-[150px]"
          value={text}
          maxLength={4000}
          onChange={(e) => setText(e.target.value)}
          placeholder="Example: Explore this sales data, find what drives revenue, and predict next month's sales with a few models."
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {IDEAS.map((idea) => (
            <button key={idea} type="button" onClick={() => addIdea(idea)} className="rounded-full border border-line bg-white px-3 py-1 text-sm text-ink-soft hover:border-brand hover:text-brand">
              + {idea}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-ink-faint">Leave it blank for a full exploratory analysis.</p>
      </section>

      {error && <p role="alert" className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-danger">{error}</p>}

      <div className="mt-8">
        <button className="btn-primary !px-6 !py-3 text-base" disabled={files.length === 0 || busy} onClick={submit}>
          {busy ? "Uploading…" : "Generate notebook"}
        </button>
      </div>
    </div>
  );
}
