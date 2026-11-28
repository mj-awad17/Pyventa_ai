import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { downloadNotebook, errorMessage, getNotebook, getNotebookContent, NotebookMeta } from "../api";
import { useAuth } from "../auth";
import NotebookRenderer from "./NotebookRenderer";

export default function PreviewNotebook() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const [meta, setMeta] = useState<NotebookMeta | null>(null);
  const [content, setContent] = useState<any>(null);
  const [error, setError] = useState("");
  const [dlError, setDlError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const m = await getNotebook(id);
        setMeta(m);
        if (m.status !== "completed") return;
        setContent(await getNotebookContent(id));
      } catch (e) {
        setError(errorMessage(e, "This notebook is no longer available."));
      }
    })();
  }, [id, user?.id]);

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20">
        <h1 className="text-3xl font-bold">Notebook not found</h1>
        <p className="mt-3 text-ink-soft">{error} Guest notebooks are only available in the browser that created them, and only for a limited time.</p>
        <Link to="/create" className="btn-primary mt-6">Create a new notebook</Link>
      </div>
    );
  }
  if (!meta) return <p className="px-5 py-20 text-center text-ink-soft">Loading…</p>;
  if (meta.status !== "completed" && meta.status !== "failed") {
    return (
      <p className="px-5 py-20 text-center">
        This notebook is still being built. <Link className="text-brand underline" to={`/notebook/${id}/processing`}>See progress</Link>
      </p>
    );
  }

  const download = async () => {
    setDlError("");
    try { await downloadNotebook(id, meta.filename); } catch (e) { setDlError(errorMessage(e, "Download failed. Try again.")); }
  };

  return (
    <div className="mx-auto max-w-5xl px-5 py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="panel px-5 py-4 animate-fade-up">
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-brand">
            {meta.status === "completed" ? "Notebook generated successfully" : "Notebook generation failed"}
          </p>
          <h1 className="font-mono text-xl font-medium sm:text-2xl">{meta.filename}</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-soft">{meta.instructions}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {meta.status === "completed" && <button className="btn-primary !rounded-[10px]" onClick={download}>Download .ipynb</button>}
          <Link to="/create" className="btn-ghost !rounded-[10px]">Create another</Link>
        </div>
      </div>
      {dlError && <p role="alert" className="mt-3 text-sm text-danger">{dlError}</p>}

      {meta.is_guest && meta.status === "completed" && (
        <aside className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/40 bg-brand/5 px-5 py-4 text-sm text-ink">
          <p>
            <b>Create a free account to save your notebook and access it anytime.</b>{" "}
            Without one, this notebook is deleted
            {meta.expires_at ? ` after ${new Date(meta.expires_at).toLocaleString()}` : " after a short time"}.
          </p>
          <Link to={`/signup?claim=${id}`} className="btn-ghost !py-2">Save to an account</Link>
        </aside>
      )}
      {!meta.is_guest && meta.status === "completed" && (
        <p className="mt-4 text-sm text-ink-soft">Saved to your account. <Link className="text-brand underline" to="/my-notebooks">See all notebooks</Link></p>
      )}

      <div className="mt-8">
        {meta.status === "failed" ? (
          <p role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-300">{meta.error || "Generation failed."}</p>
        ) : content ? (
          <NotebookRenderer notebook={content} />
        ) : (
          <p className="text-ink-soft">Loading notebook…</p>
        )}
      </div>
    </div>
  );
}
