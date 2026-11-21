import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { api, TOKEN_KEY, User } from "./api";

interface AuthState {
  user: User | null;
  loading: boolean;
  signIn: (path: "login" | "signup", email: string, password: string) => Promise<void>;
  signOut: () => void;
}

const Ctx = createContext<AuthState>(null as unknown as AuthState);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) {
      setLoading(false);
      return;
    }
    api
      .get<User>("/auth/me")
      .then((r) => setUser(r.data))
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setLoading(false));
  }, []);

  const signIn: AuthState["signIn"] = async (path, email, password) => {
    const { data } = await api.post<{ token: string; user: User }>(`/auth/${path}`, { email, password });
    localStorage.setItem(TOKEN_KEY, data.token);
    setUser(data.user);
  };

  const signOut = () => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  };

  return <Ctx.Provider value={{ user, loading, signIn, signOut }}>{children}</Ctx.Provider>;
}
