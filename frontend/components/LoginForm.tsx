"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { login, type Role } from "@/lib/auth";

const COPY: Record<Role, { title: string; subtitle: string; other: Role }> = {
  admin: { title: "Admin login", subtitle: "Manage your shop and your team.", other: "employee" },
  employee: { title: "Employee login", subtitle: "Sign in with the details your admin gave you.", other: "admin" },
};

export default function LoginForm({ role }: { role: Role }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const copy = COPY[role];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(role, username, password);
      router.replace(`/${role}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <form onSubmit={onSubmit} className="card w-full max-w-sm space-y-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">Shop Management</p>
          <h1 className="mt-1 text-2xl font-semibold">{copy.title}</h1>
          <p className="mt-1 text-sm text-muted">{copy.subtitle}</p>
        </div>

        <label className="field">
          <span>Username</span>
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>

        {error && <p role="alert" className="alert-error">{error}</p>}

        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>

        <p className="text-center text-sm text-muted">
          Not {role === "admin" ? "the admin" : "an employee"}?{" "}
          <Link href={`/${copy.other}/login`} className="link">
            {copy.other === "admin" ? "Admin" : "Employee"} login
          </Link>
        </p>
      </form>
    </main>
  );
}
