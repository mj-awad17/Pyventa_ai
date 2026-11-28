import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { deleteNotebook, downloadNotebook, errorMessage, listNotebooks, NotebookMeta } from "../api";
import { useAuth } from "../auth";

const badge: Record<string, string> = {
  completed: "bg-emerald-400/10 text-emerald-300",
  failed: "bg-red-400/10 text-red-300",
};

export default function MyNotebooks() {
  const { user, loading } = useAuth();
  const [items, setItems] = useState<NotebookMeta[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) listNotebooks().then(setItems).catch((e) => setError(errorMessage(e)));
  }, [user]);

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;

  const remove = async (id: string) => {
    if (!confirm("Delete this notebook? This can't be undone.")) return;
    try { await deleteNotebook(id); setItems((l) => l?.filter((n) => n.id !== id) ?? null); } catch (e) { setError(errorMessage(e)); }
  };

  return (
    <div className="mx-auto max-w-4xl px-5 py-12">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Your notebooks</h1>
        <Link to="/create" className="btn-primary !rounded-[10px]">New notebook →</Link>
      </div>
      <p className="mt-2 text-sm text-ink-soft">Access, organize, and revisit your previous analyses · Signed in as {user.email}</p>
      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}

      {items && items.length === 0 && (
        <div className="panel mt-8 p-10 text-center">
          <p className="font-medium">No notebooks yet</p>
          <p className="mt-1 text-sm text-ink-soft">Create your first notebook and start discovering what your data has to offer.</p>
          <Link to="/create" className="btn-primary mt-5">Create notebook</Link>
        </div>
      )}

      <ul className="mt-8 space-y-3">
        {items?.map((n) => (
          <li key={n.id} className="panel flex flex-wrap items-center justify-between gap-3 px-5 py-5 transition-all duration-200 hover:-translate-y-px hover:border-[#46536A]">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-mono text-sm font-medium">{n.filename}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge[n.status] ?? "bg-blue-400/10 text-blue-300"}`}>{n.status}</span>
              </div>
              <p className="mt-1 line-clamp-1 text-sm text-ink-soft">{n.instructions}</p>
              <p className="mt-0.5 text-xs text-ink-faint">{new Date(n.created_at).toLocaleString()} · {n.datasets.map((d) => d.name).join(", ")}</p>
            </div>
            <div className="flex gap-2">
              <Link className="btn-ghost !py-1.5" to={n.status === "completed" || n.status === "failed" ? `/notebook/${n.id}` : `/notebook/${n.id}/processing`}>Open</Link>
              {n.status === "completed" && <button className="btn-ghost !py-1.5" onClick={() => downloadNotebook(n.id, n.filename).catch((e) => setError(errorMessage(e)))}>Download</button>}
              <button className="btn-ghost !py-1.5 hover:!text-danger" onClick={() => remove(n.id)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
