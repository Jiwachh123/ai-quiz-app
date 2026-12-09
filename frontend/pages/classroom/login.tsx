"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Brain, GraduationCap, Loader2, School, AlertCircle } from "lucide-react";

function ClassroomLogin() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [role, setRole] = useState<"teacher" | "student">("student");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const g = searchParams.get("error");
    if (g === "google_failed") setError("Google Sign-In failed. Please try again.");
    else if (g === "google_cancelled") setError("Google Sign-In was cancelled.");
    else if (g === "google_not_configured") setError("Google Sign-In is not set up (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET missing in .env.local).");
    fetch("/api/classroom/auth")
      .then((r) => r.json())
      .then((d) => {
        if (d.configured === false) {
          setError("Classroom database is not configured yet. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local.");
          return;
        }
        if (d.user) router.replace(`/classroom/${d.user.role}`);
      })
      .catch(() => {});
  }, [router, searchParams]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/classroom/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: mode, name, email, password, role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      router.replace(`/classroom/${data.user.role}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const input = "w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-indigo-500 outline-none text-sm";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-7 shadow-xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600">
            <Brain className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-lg">Classroom</h1>
            <p className="text-xs text-slate-400">Teacher-set quizzes with deadlines and rankings</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 rounded-xl mb-5">
          {(["login", "register"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`py-2 rounded-lg text-sm font-semibold transition ${mode === m ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"}`}
            >
              {m === "login" ? "Log in" : "Create account"}
            </button>
          ))}
        </div>

        <form autoComplete="off" onSubmit={submit} className="space-y-3">
          {mode === "register" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                {([
                  ["student", "I am a student", GraduationCap],
                  ["teacher", "I am a teacher", School],
                ] as const).map(([r, label, Icon]) => (
                  <button
                    type="button"
                    key={r}
                    onClick={() => setRole(r)}
                    className={`p-3 rounded-xl border text-sm font-semibold flex flex-col items-center gap-1.5 transition ${role === r ? "border-indigo-500 bg-indigo-500/10 text-white" : "border-slate-700 text-slate-400 hover:border-slate-500"}`}
                  >
                    <Icon className="w-5 h-5" />
                    {label}
                  </button>
                ))}
              </div>
              <input className={input} placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} required />
            </>
          )}
          <input className={input} type="email" autoComplete="off" readOnly onFocus={(e) => e.currentTarget.removeAttribute("readonly")} placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input className={input} type="password" autoComplete="new-password" readOnly onFocus={(e) => e.currentTarget.removeAttribute("readonly")} placeholder="Password (min 8 characters)" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
            </div>
          )}

          <button disabled={loading} className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 font-semibold text-sm flex items-center justify-center gap-2">
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === "login" ? "Log in" : "Create account"}
          </button>
        </form>

        <div className="flex items-center gap-3 my-5 text-xs text-slate-500">
          <div className="h-px flex-1 bg-slate-800" /> or <div className="h-px flex-1 bg-slate-800" />
        </div>

        {mode === "login" && (
          <div className="mb-3 text-xs text-slate-400 flex items-center justify-center gap-2">
            New here? Join as:
            {(["student", "teacher"] as const).map((r) => (
              <button
                type="button"
                key={r}
                onClick={() => setRole(r)}
                className={`px-3 py-1 rounded-full border capitalize ${role === r ? "border-indigo-500 bg-indigo-500/10 text-white" : "border-slate-700"}`}
              >
                {r}
              </button>
            ))}
          </div>
        )}
        <a
          href={`/api/auth/google?next=classroom&role=${role}`}
          className="w-full py-2.5 rounded-xl bg-[#ffffff] hover:bg-[#f1f5f9] text-[#0f172a] font-semibold text-sm flex items-center justify-center gap-2.5"
        >
          <svg className="w-4 h-4" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.5-4.2 7-10.3 7-17.6z" />
            <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 010-9.4l-7.9-6.1a24 24 0 000 21.6l7.9-6.1z" />
            <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
          </svg>
          Continue with Google {mode === "register" ? `as ${role}` : ""}
        </a>

        <p className="text-center text-xs text-slate-500 mt-5">
          <Link href="/dashboard" className="hover:text-slate-300">← Back to the main app</Link>
        </p>
      </div>
    </div>
  );
}

export default function ClassroomLoginPage() {
  return (
    <Suspense fallback={null}>
      <ClassroomLogin />
    </Suspense>
  );
}
