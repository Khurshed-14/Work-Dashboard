import { useState, useRef } from "react";

const CREDENTIALS = { username: "khurshed", password: "ngn2026" };

interface Props {
  onLogin: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

export default function LoginPage({ onLogin, theme, onToggleTheme }: Props) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLoading) return;
    const valid =
      username.trim().toLowerCase() === CREDENTIALS.username &&
      password === CREDENTIALS.password;
    if (valid) {
      setError("");
      setIsLoading(true);
      setTimeout(() => onLogin(), 800);
    } else {
      setError("Incorrect username or password.");
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-full bg-slate-50 dark:bg-zinc-950 flex transition-colors relative">
      {/* Top-right theme toggle button */}
      <div className="absolute top-4 right-4 z-20">
        <button
          onClick={onToggleTheme}
          aria-label="Toggle theme"
          className="p-2 rounded-xl text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-200 dark:border-white/10 transition-colors shadow-xs"
        >
          {theme === "dark" ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="5" />
              <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>
      </div>

      {/* Left panel — branding & metrics */}
      <div
        className="hidden lg:flex lg:w-[480px] xl:w-[560px] flex-col justify-between p-12 flex-shrink-0 relative overflow-hidden"
        style={{
          background:
            "linear-gradient(150deg, #18181b 0%, #431407 60%, #1c0a00 100%)",
        }}
      >
        {/* Subtle grid */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
        {/* Glow orb */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] h-[480px] rounded-full bg-orange-600/10 blur-[100px] pointer-events-none" />

        {/* Logo */}
        <div className="relative flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-orange-600 flex items-center justify-center shadow-lg shadow-orange-950/40">
            <svg width="18" height="18" viewBox="0 0 12 12" fill="none">
              <rect x="1" y="1" width="4" height="4" rx="0.8" fill="white" opacity="0.95" />
              <rect x="7" y="1" width="4" height="4" rx="0.8" fill="white" opacity="0.65" />
              <rect x="1" y="7" width="4" height="4" rx="0.8" fill="white" opacity="0.65" />
              <rect x="7" y="7" width="4" height="4" rx="0.8" fill="white" opacity="0.35" />
            </svg>
          </div>
          <div>
            <div className="text-white font-bold text-base tracking-tight leading-none">NGN Board</div>
            <div className="text-zinc-400 text-xs mt-0.5">SPD Tracker</div>
          </div>
        </div>

        {/* Central copy */}
        <div className="relative">
          <h1 className="text-4xl font-bold text-white leading-tight tracking-tight mb-4">
            Track every<br />project milestone.
          </h1>
          <p className="text-zinc-400 text-base leading-relaxed max-w-sm">
            From concept note to go-live — one place to manage BRD approvals,
            commercial decisions, KSL releases, and deployment stages across your portfolio.
          </p>

          {/* Updated metrics row */}
          <div className="mt-10 grid grid-cols-3 gap-6">
            {[
              { label: "Stages tracked", value: "9" },
              { label: "Milestone fields", value: "9" },
              { label: "Views", value: "5" },
            ].map(({ label, value }) => (
              <div key={label}>
                <div className="text-2xl font-bold text-white tabular-nums">{value}</div>
                <div className="text-xs text-zinc-400 mt-0.5">{label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="relative text-xs text-zinc-500">
          Internal use only · NGN SPD Operations
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex items-center justify-center px-6 py-12 bg-white dark:bg-zinc-950">
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="flex items-center gap-2.5 mb-10 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-orange-600 flex items-center justify-center shadow-sm shadow-orange-600/30">
              <svg width="14" height="14" viewBox="0 0 12 12" fill="none">
                <rect x="1" y="1" width="4" height="4" rx="0.8" fill="white" opacity="0.95" />
                <rect x="7" y="1" width="4" height="4" rx="0.8" fill="white" opacity="0.65" />
                <rect x="1" y="7" width="4" height="4" rx="0.8" fill="white" opacity="0.65" />
                <rect x="7" y="7" width="4" height="4" rx="0.8" fill="white" opacity="0.35" />
              </svg>
            </div>
            <span className="text-slate-900 dark:text-white font-bold text-sm tracking-tight">NGN Board</span>
          </div>

          <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight mb-1">
            Sign in
          </h2>
          <p className="text-slate-500 dark:text-zinc-500 text-sm mb-8">
            Enter your credentials to access the dashboard.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-400 uppercase tracking-wider mb-2">
                Username
              </label>
              <input
                autoComplete="username"
                autoFocus
                value={username}
                onChange={(e) => { setUsername(e.target.value); setError(""); }}
                onKeyDown={(e) => e.key === "Enter" && passwordRef.current?.focus()}
                placeholder="Enter your username"
                disabled={isLoading}
                className={`w-full bg-slate-50 dark:bg-zinc-900 border rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none transition-colors ${
                  error ? "border-red-500/60 focus:border-red-500" : "border-slate-200 dark:border-white/10 focus:border-orange-500"
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-400 uppercase tracking-wider mb-2">
                Password
              </label>
              <div className="relative">
                <input
                  ref={passwordRef}
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError(""); }}
                  placeholder="Enter your password"
                  disabled={isLoading}
                  className={`w-full bg-slate-50 dark:bg-zinc-900 border rounded-xl px-4 py-3 pr-12 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-600 focus:outline-none transition-colors ${
                    error ? "border-red-500/60 focus:border-red-500" : "border-slate-200 dark:border-white/10 focus:border-orange-500"
                  }`}
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-300 transition-colors"
                >
                  {showPass ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-sm text-red-500 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/40 rounded-xl px-4 py-3">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="flex-shrink-0">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading || !username || !password}
              className="w-full py-3 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all font-semibold text-sm text-white shadow-md shadow-orange-600/30 active:scale-[0.98] mt-2"
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M21 12a9 9 0 1 1-6.219-8.56" strokeLinecap="round" />
                  </svg>
                  Signing in…
                </span>
              ) : (
                "Sign in"
              )}
            </button>
          </form>

          <p className="mt-8 text-center text-xs text-slate-400 dark:text-zinc-700">
            Credentials:{" "}
            <span className="font-mono text-slate-500 dark:text-zinc-600">
              {CREDENTIALS.username} / {CREDENTIALS.password}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}