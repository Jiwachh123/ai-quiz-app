"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, PlusCircle, Copy, Check, Users, CalendarClock, ChevronRight, AlertCircle } from "lucide-react";
import ClassroomShell, { formatDue, timeLeft } from "@frontend/components/ClassroomShell";

interface QuizSummary {
  id: string;
  title: string;
  topic: string;
  difficulty: string;
  joinCode: string;
  dueAt: string;
  closed: boolean;
  questionCount: number;
  students: number;
  submitted: number;
}

function defaultDue() {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export default function TeacherPage() {
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState("medium");
  const [dueAt, setDueAt] = useState(defaultDue());
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/classroom/quizzes");
    const data = await res.json();
    setQuizzes(data.quizzes || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setCreating(true);
    try {
      const gen = await fetch("/api/generate-quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topic.trim() || title.trim(), count, difficulty, sourceText: notes }),
      });
      const genData = await gen.json();
      if (!gen.ok) throw new Error(genData.error || "Quiz generation failed");

      const save = await fetch("/api/classroom/quizzes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          topic: topic.trim() || title.trim(),
          difficulty,
          questions: genData.questions,
          dueAt: new Date(dueAt).toISOString(),
        }),
      });
      const saveData = await save.json();
      if (!save.ok) throw new Error(saveData.error || "Could not save the quiz");

      setTitle("");
      setTopic("");
      setNotes("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setCreating(false);
    }
  };

  const copy = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopied(code);
    setTimeout(() => setCopied(""), 1500);
  };

  const input = "w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-indigo-500 outline-none text-sm";

  return (
    <ClassroomShell role="teacher">
      {(user) => (
        <div className="space-y-8">
          <div>
            <h1 className="text-2xl font-bold">Welcome, {user.name}</h1>
            <p className="text-slate-400 text-sm mt-1">Create a quiz, share the join code, and get a ranked report when the deadline ends.</p>
          </div>

          <form onSubmit={create} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <h2 className="font-semibold flex items-center gap-2"><PlusCircle className="w-5 h-5 text-indigo-400" /> Create a new quiz</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <input className={input} placeholder="Quiz title (e.g. Unit 2 Test)" value={title} onChange={(e) => setTitle(e.target.value)} required />
              <input className={input} placeholder="Topic (e.g. Operating Systems)" value={topic} onChange={(e) => setTopic(e.target.value)} />
            </div>
            <textarea className={`${input} min-h-[90px]`} placeholder="Optional: paste notes / syllabus text — questions will be based only on this" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={8000} />
            <div className="grid sm:grid-cols-3 gap-3">
              <label className="text-xs text-slate-400 space-y-1">Questions
                <select className={input} value={count} onChange={(e) => setCount(Number(e.target.value))}>
                  {[5, 10, 15, 20, 30, 40, 50].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="text-xs text-slate-400 space-y-1">Difficulty
                <select className={input} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                  <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
                </select>
              </label>
              <label className="text-xs text-slate-400 space-y-1">Deadline (students can attempt until then)
                <input type="datetime-local" className={input} value={dueAt} onChange={(e) => setDueAt(e.target.value)} required />
              </label>
            </div>
            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
              </div>
            )}
            <button disabled={creating} className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 font-semibold text-sm flex items-center gap-2">
              {creating && <Loader2 className="w-4 h-4 animate-spin" />}
              {creating ? "Generating questions… this can take up to a minute" : "Generate & publish quiz"}
            </button>
          </form>

          <section>
            <h2 className="font-semibold mb-3">Your quizzes</h2>
            {loading ? (
              <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />
            ) : quizzes.length === 0 ? (
              <p className="text-slate-500 text-sm">No quizzes yet. Create your first one above.</p>
            ) : (
              <div className="space-y-3">
                {quizzes.map((q) => (
                  <div key={q.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center gap-4 justify-between">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{q.title}</div>
                      <div className="text-xs text-slate-400 mt-1 flex flex-wrap gap-x-4 gap-y-1">
                        <span className="flex items-center gap-1"><CalendarClock className="w-3.5 h-3.5" /> {formatDue(q.dueAt)} · <span className={q.closed ? "text-amber-400" : "text-emerald-400"}>{timeLeft(q.dueAt)}</span></span>
                        <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" /> {q.submitted}/{q.students} submitted</span>
                        <span>{q.questionCount} questions · {q.difficulty}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => copy(q.joinCode)} title="Copy join code" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono font-bold tracking-widest flex items-center gap-1.5">
                        {q.joinCode} {copied === q.joinCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <Link href={`/classroom/teacher/${q.id}`} className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold flex items-center gap-1">
                        Open <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </ClassroomShell>
  );
}
