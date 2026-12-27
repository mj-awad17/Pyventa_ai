import axios from "axios";

export const TOKEN_KEY = "pyventa_token";
const GUEST_KEY = "pyventa_guest_tokens";

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "/api" });

// ---- guest tokens: one secret per guest notebook, kept only in this browser ----
function guestTokens(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(GUEST_KEY) || "{}");
  } catch {
    return {};
  }
}
export function saveGuestToken(id: string, token: string) {
  localStorage.setItem(GUEST_KEY, JSON.stringify({ ...guestTokens(), [id]: token }));
}
export function forgetGuestToken(id: string) {
  const t = guestTokens();
  delete t[id];
  localStorage.setItem(GUEST_KEY, JSON.stringify(t));
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const match = /notebooks\/([a-f0-9]+)/.exec(config.url || "");
  if (match && guestTokens()[match[1]]) config.headers["X-Guest-Token"] = guestTokens()[match[1]];
  return config;
});

export function errorMessage(err: unknown, fallback = "Something went wrong. Try again."): string {
  if (axios.isAxiosError(err)) {
    const d = err.response?.data?.detail;
    if (typeof d === "string") return d;
    if (Array.isArray(d) && d[0]?.msg) return String(d[0].msg);
    if (!err.response) return "Can't reach the server. Check that the backend is running.";
  }
  return fallback;
}

// ---- types ----
export type Status = "queued" | "inspecting" | "generating" | "executing" | "repairing" | "completed" | "failed";

export interface NotebookMeta {
  id: string;
  filename: string;
  status: Status;
  progress: string;
  error: string | null;
  instructions: string;
  datasets: { name: string; size: number }[];
  created_at: string;
  is_guest: boolean;
  expires_at: string | null;
}

export interface User {
  id: number;
  email: string;
}

export interface UploadLimits {
  max_files: number;
  max_file_mb: number;
  max_upload_mb: number;
}

// ---- calls ----
export const getLimits = async () => {
  const { data } = await api.get<{ limits: UploadLimits }>("/health");
  return data.limits;
};

export async function createNotebook(files: File[], instructions: string) {
  const form = new FormData();
  files.forEach((f) => form.append("files", f));
  form.append("instructions", instructions);
  const { data } = await api.post<{ id: string; status?: Status; guest_token: string | null }>("/notebooks", form);
  if (data.guest_token) saveGuestToken(data.id, data.guest_token);
  return data;
}

export const getNotebook = async (id: string) => (await api.get<NotebookMeta>(`/notebooks/${id}`)).data;
export const getNotebookContent = async (id: string) => (await api.get(`/notebooks/${id}/content`)).data;
export const listNotebooks = async () => (await api.get<NotebookMeta[]>("/notebooks")).data;
export const claimNotebook = async (id: string) => (await api.post<NotebookMeta>(`/notebooks/${id}/claim`)).data;
export const deleteNotebook = async (id: string) => api.delete(`/notebooks/${id}`);

export async function downloadNotebook(id: string, filename: string) {
  const res = await api.get(`/notebooks/${id}/download`, { responseType: "blob" });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
