import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/useAuth";

// Shared by Login and Register: mode is "login" or "register"
export default function AuthForm({ mode }) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isLogin = mode === "login";

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await register(email, password, displayName);
      }
      navigate(location.state?.from?.pathname || "/dashboard", { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          err.response?.data?.error ||
          (err.request
            ? "Can’t reach the backend. Start the backend server and try again."
            : "Something went wrong. Check your details and try again."),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-[calc(100vh-73px)] w-full max-w-6xl items-center gap-12 px-5 py-12 md:grid-cols-[1fr_0.85fr] md:py-16">
      <section className="hidden md:block">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium text-teal">
          <ShieldCheck size={15} /> Private document scanning
        </div>
        <h1 className="max-w-xl text-5xl font-bold leading-[1.08] tracking-tight text-ink">
          {isLogin ? "Welcome back to safer sharing." : "Know what your files reveal."}
        </h1>
        <p className="mt-5 max-w-lg text-lg leading-8 text-muted">
          Scan documents for personal information and keep your scan history
          together in one private workspace.
        </p>
        <div className="mt-9 grid max-w-lg grid-cols-3 gap-3">
          {[
            ["01", "Choose a file"],
            ["02", "Review findings"],
            ["03", "Share with care"],
          ].map(([number, label]) => (
            <div key={number} className="rounded-xl border border-line bg-white p-4">
              <span className="text-xs font-semibold text-teal">{number}</span>
              <p className="mt-2 text-sm font-medium text-ink">{label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-[0_24px_70px_-35px_rgba(15,23,42,0.28)] sm:p-9">
        <div className="mb-7 md:hidden">
          <div className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-teal">
            <ShieldCheck size={15} /> Private document scanning
          </div>
          <p className="text-sm leading-6 text-muted">
            Scan documents and keep your history in one private workspace.
          </p>
        </div>
        <p className="text-sm font-semibold text-teal">{isLogin ? "YOUR WORKSPACE" : "GET STARTED"}</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight text-ink">
          {isLogin ? "Sign in" : "Create your account"}
        </h2>
        <p className="mt-2 text-sm text-muted">
          {isLogin ? "Enter your details to continue." : "It takes less than a minute to get set up."}
        </p>

        <form onSubmit={handleSubmit} className="mt-7 space-y-5">
          {!isLogin && (
            <label className="block text-sm font-medium text-ink">
              Name <span className="font-normal text-muted">(optional)</span>
              <input
                type="text"
                autoComplete="name"
                maxLength={80}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="How should we address you?"
                className="mt-2 w-full rounded-lg border border-line bg-white px-3.5 py-3 outline-none transition focus:border-teal focus:ring-4 focus:ring-teal/10"
              />
            </label>
          )}
          <label className="block text-sm font-medium text-ink">
            Email address
            <input
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="mt-2 w-full rounded-lg border border-line bg-white px-3.5 py-3 outline-none transition focus:border-teal focus:ring-4 focus:ring-teal/10"
            />
          </label>
          <label className="block text-sm font-medium text-ink">
            Password
            <span className="relative mt-2 block">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete={isLogin ? "current-password" : "new-password"}
                required
                minLength={isLogin ? undefined : 8}
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={isLogin ? "Enter your password" : "At least 8 characters"}
                className="w-full rounded-lg border border-line bg-white px-3.5 py-3 pr-12 outline-none transition focus:border-teal focus:ring-4 focus:ring-teal/10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-ink"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-risk-critical">
              {error}
            </p>
          )}
          <button
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal px-4 py-3 font-semibold text-white transition hover:bg-teal-dark disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Please wait…" : isLogin ? "Sign in" : "Create account"}
            {!loading && <ArrowRight size={17} />}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          {isLogin ? "New to Exposure Check? " : "Already have an account? "}
          <Link to={isLogin ? "/register" : "/login"} className="font-semibold text-teal hover:underline">
            {isLogin ? "Create an account" : "Sign in"}
          </Link>
        </p>
        {!isLogin && (
          <p className="mt-5 text-center text-xs leading-5 text-muted">
            Your password is stored as a secure hash. Uploaded documents are
            processed temporarily and aren’t stored.
          </p>
        )}
      </section>
    </main>
  );
}
