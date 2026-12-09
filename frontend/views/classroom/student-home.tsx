"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, KeyRound, AlertCircle, ChevronRight, CheckCircle2, Clock, XCircle, Trophy } from "lucide-react";
import ClassroomShell, { formatDue, timeLeft } from "@frontend/components/ClassroomShell";

interface Item {
  id: string;
  title: string;
  topic: string;
  dueAt: string;
  questionCount: number;
  status: "open" | "submitted" | "evaluated" | "missed";
  score: number | null;
  rank: number | null;
}

const badge = {
  open: ["Open", "bg-emerald-500/15 text-emerald-300", Clock],
  submitted: ["Submitted — results after deadline", "bg-indigo-500/15 text-indigo-300", CheckCircle2],
  evaluated: ["Evaluated", "bg-amber-500/15 text-amber-300", Trophy],
  missed: ["Missed", "bg-red-500/15 text-red-300", XCircle],
} as const;

export default function StudentPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/classroom/quizzes");
    const data = await res.json();
    setItems(data.quizzes || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setJoining(true);
    try {
      const res = await fetch("/api/classroom/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not join");
      setCode("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join");
    } finally {
      setJoining(false);
    }
  };

  return (
    <ClassroomShell role="student">
      {(user) => (
        <div className="space-y-8">
          <div>
            <h1 className="text-2xl font-bold">Hi {user.name}</h1>
            <p className="text-slate-400 text-sm mt-1">Enter the code your teacher gave you. Every quiz you take is saved here permanently.</p>
          </div>

          <form onSubmit={join} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-wrap gap-3 items-start">
            <div className="flex-1 min-w-[200px]">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={6}
                placeholder="JOIN CODE"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-indigo-500 outline-none font-mono tracking-[0.3em] text-center uppercase"
                required
              />
              {error && (
                <p className="mt-2 text-sm text-red-300 flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> {error}</p>
              )}
            </div>
            <button disabled={joining} className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 font-semibold text-sm flex items-center gap-2">
              {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />} Join quiz
            </button>
          </form>

          <section>
            <h2 className="font-semibold mb-3">My quizzes</h2>
            {loading ? (
              <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />
            ) : items.length === 0 ? (
              <p className="text-slate-500 text-sm">You have not joined any quiz yet.</p>
            ) : (
              <div className="space-y-3">
                {items.map((q) => {
                  const [label, cls, Icon] = badge[q.status];
                  return (
                    <Link key={q.id} href={`/classroom/student/${q.id}`} className="block bg-slate-900 hover:bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{q.title}</div>
                          <div className="text-xs text-slate-400 mt-1">
                            {q.questionCount} questions · Due {formatDue(q.dueAt)}
                            {q.status === "open" && <span className="text-emerald-400"> · {timeLeft(q.dueAt)}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          {q.status === "evaluated" && (
                            <span className="text-sm font-bold">{q.score}% · Rank #{q.rank}</span>
                          )}
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 ${cls}`}>
                            <Icon className="w-3 h-3" /> {label}
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-500" />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </ClassroomShell>
  );
}
