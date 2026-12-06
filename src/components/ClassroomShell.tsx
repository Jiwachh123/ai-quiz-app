"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Brain, Loader2, LogOut, GraduationCap, Home } from "lucide-react";

export interface ClassroomUser {
  id: string;
  name: string;
  email: string;
  role: "teacher" | "student";
}

export function formatDue(iso: string) {
  return new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

export function timeLeft(iso: string) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "Closed";
  const m = Math.floor(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d > 0) return `${d}d ${h}h left`;
  if (h > 0) return `${h}h ${m % 60}m left`;
  return `${m}m left`;
}

// Guards a page: only the given role may see it. Everyone else is sent to /classroom to log in.
export default function ClassroomShell({
  role,
  children,
}: {
  role: "teacher" | "student";
  children: (user: ClassroomUser) => React.ReactNode;
}) {
  const router = useRouter();
  const [user, setUser] = useState<ClassroomUser | null>(null);

  useEffect(() => {
    fetch("/api/classroom/auth")
      .then((r) => r.json())
      .then((d) => {
        if (!d.user || d.user.role !== role) router.replace("/classroom");
        else setUser(d.user);
      })
      .catch(() => router.replace("/classroom"));
  }, [role, router]);

  const logout = async () => {
    await fetch("/api/classroom/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    router.replace("/classroom");
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <nav className="bg-slate-900/80 backdrop-blur-md border-b border-slate-800 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <Link href={`/classroom/${role}`} className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-md shadow-indigo-500/20">
              <Brain className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-white">Classroom</span>
            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-indigo-300 text-[11px] font-semibold capitalize flex items-center gap-1">
              <GraduationCap className="w-3 h-3" />
              {role}
            </span>
          </Link>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-400 hidden sm:inline">{user.name}</span>
            <Link href="/dashboard" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5">
              <Home className="w-3.5 h-3.5" /> Main app
            </Link>
            <Link href="/contact" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold">Contact</Link>
            <button onClick={logout} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5">
              <LogOut className="w-3.5 h-3.5" /> Log out
            </button>
          </div>
        </div>
      </nav>
      <main className="max-w-5xl mx-auto px-4 py-8">{children(user)}</main>
    </div>
  );
}
