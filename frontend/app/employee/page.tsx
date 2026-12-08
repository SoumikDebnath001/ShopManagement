"use client";

import { useSession } from "@/components/useSession";

export default function EmployeeHome() {
  const { me, signOut } = useSession("employee");
  if (!me) return <p className="m-auto text-muted">Loading…</p>;

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 p-6">
      <header className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">Employee</p>
        <button onClick={signOut} className="btn-secondary">Log out</button>
      </header>
      <section className="card">
        <h1 className="text-2xl font-semibold">Welcome, {me.user.username}! 👋</h1>
        <p className="mt-2 text-muted">Good to have you at work today. More tools will appear here soon.</p>
      </section>
    </main>
  );
}
