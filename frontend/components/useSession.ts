"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { apiFetch, logout, type Account, type Role } from "@/lib/auth";

// Loads the logged-in account for a role, or sends the visitor to that role's login page.
export function useSession(role: Role) {
  const router = useRouter();
  const [me, setMe] = useState<{ message: string; user: Account } | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch(role, `/api/${role}/auth/me`)
      .then((body) => !cancelled && setMe(body))
      .catch(() => !cancelled && router.replace(`/${role}/login`));
    return () => {
      cancelled = true;
    };
  }, [role, router]);

  const signOut = useCallback(async () => {
    await logout(role);
    router.replace(`/${role}/login`);
  }, [role, router]);

  return { me, signOut };
}
