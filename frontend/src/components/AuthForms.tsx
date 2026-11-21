import { FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { claimNotebook, errorMessage, forgetGuestToken } from "../api";
import { useAuth } from "../auth";

function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const claim = params.get("claim");
  const isSignup = mode === "signup";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signIn(mode, email.trim(), password);
      if (claim) {
        try {
          await claimNotebook(claim); // move the guest notebook into this account
          forgetGuestToken(claim);
        } catch { /* notebook may have expired; carry on */ }
        return nav(`/notebook/${claim}`, { replace: true });
      }
      nav("/my-notebooks", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const other = `${isSignup ? "/login" : "/signup"}${claim ? `?claim=${claim}` : ""}`;

  return (
    <div className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-3xl font-bold">{isSignup ? "Create your account" : "Log in"}</h1>
      <p className="mt-2 text-ink-soft">
        {claim ? "Your notebook will be saved to this account." : isSignup ? "Save notebooks and come back to them anytime." : "Welcome back."}
      </p>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <label className="block text-sm font-medium">
          Email
          <input className="field mt-1" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block text-sm font-medium">
          Password
          <input className="field mt-1" type="password" required minLength={8} autoComplete={isSignup ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
          {isSignup && <span className="mt-1 block text-xs font-normal text-ink-faint">At least 8 characters.</span>}
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-danger">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : isSignup ? "Create account" : "Log in"}</button>
      </form>
      <p className="mt-6 text-sm text-ink-soft">
        {isSignup ? "Already have an account?" : "New here?"}{" "}
        <Link className="font-medium text-brand underline" to={other}>{isSignup ? "Log in" : "Create an account"}</Link>
      </p>
    </div>
  );
}

export const Login = () => <AuthForm mode="login" />;
export const Signup = () => <AuthForm mode="signup" />;
