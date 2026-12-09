"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { getCurrentUser, setCurrentUser } from "@frontend/lib/auth";

// The server decides who is logged in (secure cookie that ends when the browser closes).
// If the server says nobody is logged in, the login remembered by this browser is forgotten too,
// so opening the website again always asks you to sign in.
export default function SessionGate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/classroom/auth", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || data.configured === false) return; // server unreachable or not configured: leave things as they are
        const local = getCurrentUser();
        if (!data.user) {
          if (local) setCurrentUser(null);
        } else if (local && local.id !== data.user.id) {
          setCurrentUser({ ...local, id: data.user.id, name: data.user.name, email: data.user.email });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
      </div>
    );
  }
  return <>{children}</>;
}
