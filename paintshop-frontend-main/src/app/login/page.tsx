"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import LoginPage, {
  AUTH_STORAGE_KEY,
  AuthSessionUser,
  PersistedAuthState,
} from "@/components/LoginPage";

/**
 * Dedicated `/login` route synced with the server boot session before entering the dashboard.
 */
export default function LoginRoute(): React.ReactElement | null {
  const router = useRouter();
  const [ready, setReady] = useState<boolean>(false);
  const bootIdRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const verifyBoot = async (): Promise<void> => {
      try {
        const res = await fetch("/api/session-boot", { cache: "no-store" });
        const data = res.ok ? await res.json() : null;
        const bootId: string | null = data?.bootId || null;
        if (cancelled) return;
        bootIdRef.current = bootId;

        if (bootId && typeof window !== "undefined") {
          const rawAuth = localStorage.getItem(AUTH_STORAGE_KEY);
          if (rawAuth) {
            try {
              const savedAuth: PersistedAuthState = JSON.parse(rawAuth);
              if (savedAuth && savedAuth.bootId === bootId && savedAuth.user?.identifier) {
                router.replace("/");
                return;
              }
            } catch {
              localStorage.removeItem(AUTH_STORAGE_KEY);
            }
          }
        }
      } catch {
        // Proceed to login screen if boot verification fails
      } finally {
        if (!cancelled) {
          setReady(true);
        }
      }
    };

    verifyBoot();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleLogin = (user: AuthSessionUser): void => {
    if (typeof window !== "undefined" && bootIdRef.current) {
      try {
        const payload: PersistedAuthState = {
          bootId: bootIdRef.current,
          user,
        };
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore storage errors
      }
    }
    router.push("/");
  };

  if (!ready) {
    return <div className="h-screen w-screen bg-white" />;
  }

  return <LoginPage onLogin={handleLogin} />;
}
