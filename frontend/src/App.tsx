import { Link, NavLink } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth";
import AppRoutes from "./routes/Router";

function Header() {
  const { user, signOut } = useAuth();
  const link = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium ${isActive ? "text-brand" : "text-ink-soft hover:text-ink"}`;
  return (
    <header className="border-b border-line bg-paper/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
        <Link to="/" className="flex items-center gap-2 font-display text-xl font-bold">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-brand text-sm text-marker">P</span>
          Pyventa.ai
        </Link>
        <nav className="flex items-center gap-5">
          <NavLink to="/create" className={link}>New notebook</NavLink>
          {user ? (
            <>
              <NavLink to="/my-notebooks" className={link}>My notebooks</NavLink>
              <button onClick={signOut} className="text-sm font-medium text-ink-soft hover:text-ink">Log out</button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={link}>Log in</NavLink>
              <Link to="/signup" className="btn-primary !px-4 !py-2">Sign up</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <div className="flex min-h-screen flex-col">
        <Header />
        <main className="flex-1">
          <AppRoutes />
        </main>
        <footer className="border-t border-line py-6 text-center text-sm text-ink-faint">
          Pyventa.ai — notebooks written and run for you.
        </footer>
      </div>
    </AuthProvider>
  );
}
