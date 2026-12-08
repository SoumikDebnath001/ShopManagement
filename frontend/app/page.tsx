import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="card w-full max-w-md space-y-6 text-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">Shop Management</p>
          <h1 className="mt-1 text-3xl font-semibold">Welcome 👋</h1>
          <p className="mt-2 text-muted">Choose how you want to sign in.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href="/admin/login" className="btn-primary">Admin login</Link>
          <Link href="/employee/login" className="btn-secondary">Employee login</Link>
        </div>
      </div>
    </main>
  );
}
