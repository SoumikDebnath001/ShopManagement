"use client";

// Browser-side auth helper. Requests go to /api/* on this same origin and Next.js
// forwards them to the backend (see next.config.ts), so the httpOnly refresh
// cookie works without any CORS setup.
//
// The access token lives only in memory (never localStorage). After a page reload
// it is gone, and we get a new one from POST /api/<role>/auth/refresh using the
// refresh cookie.

export type Role = "admin" | "employee";

export type Account = {
  _id: string;
  username: string;
  email?: string;
  phone?: string;
  createdAt?: string;
};

export class ApiError extends Error {
  constructor(public status: number, public code: string | undefined, message: string) {
    super(message);
  }
}

const accessTokens: Partial<Record<Role, string>> = {};
// One refresh at a time per role. Refresh tokens rotate, so two parallel refreshes
// with the same cookie would look like token theft and end the session.
const refreshing: Partial<Record<Role, Promise<string | null>>> = {};

async function parse(res: Response) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.code, body.message || "Something went wrong.");
  return body;
}

export async function login(role: Role, username: string, password: string) {
  const res = await fetch(`/api/${role}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const body = await parse(res);
  accessTokens[role] = body.accessToken;
  return body as { message: string; user: Account };
}

export function refresh(role: Role): Promise<string | null> {
  refreshing[role] ??= fetch(`/api/${role}/auth/refresh`, { method: "POST" })
    .then(async (res) => {
      if (!res.ok) return null;
      const body = await res.json();
      accessTokens[role] = body.accessToken;
      return body.accessToken as string;
    })
    .catch(() => null)
    .finally(() => {
      delete refreshing[role];
    });
  return refreshing[role];
}

// fetch() with the Bearer token. Gets a token first if we have none, and retries
// once with a fresh token if the current one expired.
export async function apiFetch(role: Role, path: string, init: RequestInit = {}) {
  const send = (token: string) =>
    fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", ...init.headers, Authorization: `Bearer ${token}` },
    });

  let token = accessTokens[role] ?? (await refresh(role));
  if (!token) throw new ApiError(401, "NOT_LOGGED_IN", "Please log in.");

  let res = await send(token);
  if (res.status === 401) {
    token = await refresh(role);
    if (!token) throw new ApiError(401, "NOT_LOGGED_IN", "Please log in.");
    res = await send(token);
  }
  return parse(res);
}

export async function logout(role: Role) {
  await fetch(`/api/${role}/auth/logout`, { method: "POST" }).catch(() => {});
  delete accessTokens[role];
}
