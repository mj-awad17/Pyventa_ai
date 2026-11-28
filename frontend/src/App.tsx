import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth";
import AppRoutes from "./routes/Router";

function Header() {
  const { user, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const link = ({ isActive }: { isActive: boolean }) =>
    `relative px-1 py-2 text-sm font-medium transition-colors ${isActive ? "text-brand" : "text-ink-soft hover:text-white"}`;
  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-[#080B12]/95 backdrop-blur-xl">
      <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between px-5">
        <Link to="/" onClick={closeMenu} className="flex shrink-0 items-center gap-2.5 font-display text-xl font-bold">
          <img src="/pyventa-logo.png" alt="" className="h-10 w-11 rounded-lg object-contain" aria-hidden="true" />
          <span>Pyventa<span className="text-brand">.ai</span></span>
        </Link>
        <div className="hidden items-center gap-5 lg:flex">
          <NavLink to="/create" className={link}>New notebook</NavLink>
          {user ? (
            <>
              <NavLink to="/my-notebooks" className={link}>My notebooks</NavLink>
              <button onClick={signOut} className="text-sm font-medium text-ink-soft hover:text-white">Log out</button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={link}>Log in</NavLink>
              <Link to="/signup" className="btn-primary !rounded-[10px] !px-4 !py-2">Sign up</Link>
            </>
          )}
        </div>
        <button
          type="button"
          className="grid h-10 w-10 place-items-center rounded-lg border border-line text-ink hover:border-[#46536A] lg:hidden"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="text-xl leading-none">{menuOpen ? "×" : "☰"}</span>
        </button>
      </div>
      {menuOpen && (
        <nav className="border-t border-line bg-[#0D121C] px-5 py-4 lg:hidden" aria-label="Mobile navigation">
          <div className="mx-auto flex max-w-6xl flex-col gap-1">
            <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-line pt-3">
              <Link to="/create" onClick={closeMenu} className="btn-primary !rounded-[10px] !px-4 !py-2">New notebook</Link>
              {user ? (
                <>
                  <Link to="/my-notebooks" onClick={closeMenu} className="btn-ghost !rounded-[10px] !px-4 !py-2">My notebooks</Link>
                  <button onClick={() => { signOut(); closeMenu(); }} className="px-2 py-2 text-sm text-ink-soft">Log out</button>
                </>
              ) : (
                <>
                  <Link to="/login" onClick={closeMenu} className="px-2 py-2 text-sm text-ink-soft">Log in</Link>
                  <Link to="/signup" onClick={closeMenu} className="px-2 py-2 text-sm text-ink-soft">Sign up</Link>
                </>
              )}
            </div>
          </div>
        </nav>
      )}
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
        <footer className="border-t border-line bg-[#080B12] py-4 text-sm text-ink-soft">
          <div className="mx-auto grid max-w-6xl place-items-center gap-8 sm:grid-cols-1">
            <div>
              {/* <p className="font-display text-lg font-bold text-white">Pyventa<span className="text-brand">.ai</span></p>
              <p className="mt-2 text-ink-soft">Your data. Your question.</p> */}
              <p className="mt-5 text-center text-xs text-ink-faint">© 2026 Pyventa.ai. All rights reserved.</p>
            </div>
            {/* <div className="sm:text-right">
              <p className="mb-3 font-semibold text-white">Product</p>
              <div className="flex flex-wrap gap-x-5 gap-y-2 sm:justify-end">
                <Link to="/create" className="hover:text-brand">Create notebook</Link>
                <Link to="/#features" className="hover:text-brand">Features</Link>
                <Link to="/#how" className="hover:text-brand">How it works</Link>
              </div>
            </div> */}
          </div>
        </footer>
      </div>
    </AuthProvider>
  );
}
