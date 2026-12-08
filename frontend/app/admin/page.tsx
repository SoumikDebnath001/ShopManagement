"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch, type Account } from "@/lib/auth";
import { useSession } from "@/components/useSession";

const EMPTY = { username: "", email: "", phone: "", password: "" };

export default function AdminDashboard() {
  const { me, signOut } = useSession("admin");
  const [employees, setEmployees] = useState<Account[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchEmployees = useCallback(
    () => apiFetch("admin", "/api/admin/employees").then((body) => body.employees as Account[]),
    []
  );
  const loadEmployees = async () => setEmployees(await fetchEmployees());

  useEffect(() => {
    if (!me) return;
    let cancelled = false;
    fetchEmployees()
      .then((list) => !cancelled && setEmployees(list))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [me, fetchEmployees]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const body = await apiFetch("admin", "/api/admin/employees", { method: "POST", body: JSON.stringify(form) });
      setStatus({ kind: "ok", text: body.message });
      setForm(EMPTY);
      await loadEmployees();
    } catch (err) {
      setStatus({ kind: "error", text: err instanceof Error ? err.message : "Could not create employee." });
    } finally {
      setBusy(false);
    }
  }

  const field = (name: keyof typeof EMPTY, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="field">
      <span>{label}</span>
      <input
        value={form[name]}
        onChange={(e) => setForm({ ...form, [name]: e.target.value })}
        required
        {...props}
      />
    </label>
  );

  if (!me) return <p className="m-auto text-muted">Loading…</p>;

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 p-6">
      <header className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">Admin</p>
        <button onClick={signOut} className="btn-secondary">Log out</button>
      </header>

      <section className="card">
        <h1 className="text-2xl font-semibold">Welcome, {me.user.username}! 👋</h1>
        <p className="mt-2 text-muted">
          You&apos;re signed in as the shop admin. Add your employees below — they can then sign in at{" "}
          <code className="rounded bg-black/5 px-1 dark:bg-white/10">/employee/login</code>.
        </p>
      </section>

      <section className="card">
        <h2 className="text-lg font-semibold">Add an employee</h2>
        <form onSubmit={onSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
          {field("username", "Username", { autoComplete: "off", pattern: "[a-zA-Z0-9_.\\-]{3,30}", title: "3-30 characters: letters, numbers, _ . -" })}
          {field("email", "Email address", { type: "email", autoComplete: "off" })}
          {field("phone", "Phone number", { type: "tel", autoComplete: "off", placeholder: "+91 98765 43210" })}
          {field("password", "Password", { type: "password", autoComplete: "new-password", minLength: 12, placeholder: "At least 12 characters" })}
          <div className="flex items-center gap-3 sm:col-span-2">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? "Creating…" : "Create employee"}
            </button>
            {status && (
              <p role="status" className={status.kind === "ok" ? "text-sm text-green-700 dark:text-green-400" : "alert-error"}>
                {status.text}
              </p>
            )}
          </div>
        </form>
      </section>

      <section className="card">
        <h2 className="text-lg font-semibold">Employees ({employees.length})</h2>
        {employees.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No employees yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-muted">
                <tr>
                  <th className="py-2 pr-4 font-medium">Username</th>
                  <th className="py-2 pr-4 font-medium">Email</th>
                  <th className="py-2 pr-4 font-medium">Phone</th>
                  <th className="py-2 font-medium">Added</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((e) => (
                  <tr key={e._id} className="border-t border-black/10 dark:border-white/10">
                    <td className="py-2 pr-4">{e.username}</td>
                    <td className="py-2 pr-4">{e.email}</td>
                    <td className="py-2 pr-4">{e.phone}</td>
                    <td className="py-2">{e.createdAt ? new Date(e.createdAt).toLocaleDateString() : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
