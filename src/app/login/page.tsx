"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const isDevelopment = process.env.NODE_ENV !== "production";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(body.error ?? "Unable to sign in.");
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Unable to reach the authentication service.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--noc-bg)] px-4 py-10 text-foreground">
      <section className="w-full max-w-md rounded-xl border border-[var(--noc-border)] bg-[var(--noc-panel)] p-6 shadow-2xl shadow-black/30 sm:p-8">
        <div className="mb-8 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-lg bg-[var(--noc-cyan)]/15 text-[var(--noc-cyan)]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--noc-cyan)]">Z.ROUTER</p>
            <h1 className="text-xl font-semibold text-white">Dashboard sign in</h1>
          </div>
        </div>

        <p className="mb-6 text-sm leading-6 text-[var(--muted-foreground)]">
          Authenticate to manage providers, accounts, routing profiles, logs, and gateway settings.
        </p>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <label className="block space-y-2">
            <span className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Username</span>
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              required
              className="h-11 w-full rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] px-3 text-sm text-white outline-none transition focus:border-[var(--noc-cyan)]"
            />
          </label>
          <label className="block space-y-2">
            <span className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">Password</span>
            <div className="relative">
              <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
                className="h-11 w-full rounded-md border border-[var(--noc-border)] bg-[var(--noc-panel-2)] pl-10 pr-3 text-sm text-white outline-none transition focus:border-[var(--noc-cyan)]"
              />
            </div>
          </label>

          {error && <p className="rounded-md border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-200">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="h-11 w-full rounded-md bg-[var(--noc-cyan)] px-4 text-sm font-semibold text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        {isDevelopment ? (
          <p className="mt-6 rounded-md border border-amber-300/20 bg-amber-300/10 px-3 py-2 text-xs leading-5 text-amber-100">
            Local development default: <strong>admin / 123456</strong>. Set <code>INITIAL_PASSWORD</code> and <code>AUTH_SECRET</code> before using production mode.
          </p>
        ) : (
          <p className="mt-6 text-center text-xs leading-5 text-[var(--muted-foreground)]">
            Production login requires <code>ADMIN_USERNAME</code>, <code>INITIAL_PASSWORD</code>, and <code>AUTH_SECRET</code> in the runtime environment.
          </p>
        )}
      </section>
    </main>
  );
}
