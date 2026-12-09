"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Loader2, Trophy, XCircle, MinusCircle, Lock, AlertCircle } from "lucide-react";
import ClassroomShell, { formatDue, timeLeft } from "@frontend/components/ClassroomShell";

export default function StudentQuizPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const startRef = useRef(Date.now());

  const load = async () => {
    const r = await fetch(`/api/classroom/quizzes/${id}`);
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || "Failed");
    setData(d);
    setAnswers(new Array(d.quiz.questionCount).fill(-1));
    startRef.current = Date.now();
  };

  useEffect(() => {
    load().catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const submit = async () => {
    setSubmitting(true);
    setError("");
    try {
      const r = await fetch(`/api/classroom/quizzes/${id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, timeTaken: Math.round((Date.now() - startRef.current) / 1000) }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Submit failed");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Submit failed");
    } finally {
      setSubmitting(false);
    }
  };

  const back = (
    <Link href="/classroom/student" className="text-sm text-slate-400 hover:text-white flex items-center gap-1.5 w-fit mb-5">
      <ArrowLeft className="w-4 h-4" /> My quizzes
    </Link>
  );

  return (
    <ClassroomShell role="student">
      {() => {
        if (error && !data) return <div>{back}<p className="text-red-300">{error}</p></div>;
        if (!data) return <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />;
        const { quiz, status, submission } = data;

        // ---- Taking the quiz ----
        if (status === "open") {
          const q = quiz.questions[current];
          const answered = answers.filter((a) => a !== -1).length;
          const last = current === quiz.questions.length - 1;
          return (
            <div>
              {back}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h1 className="text-xl font-bold">{quiz.title}</h1>
                <span className="text-sm text-emerald-400 flex items-center gap-1.5"><Clock className="w-4 h-4" /> {timeLeft(quiz.dueAt)}</span>
              </div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden mb-6">
                <div className="h-full bg-indigo-500 transition-all" style={{ width: `${((current + 1) / quiz.questions.length) * 100}%` }} />
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <p className="text-xs text-slate-400 mb-2">Question {current + 1} of {quiz.questions.length} · {answered} answered</p>
                <p className="font-semibold text-lg mb-5">{q.question}</p>
                <div className="space-y-2.5">
                  {q.options.map((opt: string, i: number) => (
                    <button
                      key={i}
                      onClick={() => setAnswers((a) => a.map((v, idx) => (idx === current ? (v === i ? -1 : i) : v)))}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition ${answers[current] === i ? "border-indigo-500 bg-indigo-500/15" : "border-slate-700 hover:border-slate-500"}`}
                    >
                      <span className="font-bold mr-2 text-slate-400">{String.fromCharCode(65 + i)}.</span>{opt}
                    </button>
                  ))}
                </div>
              </div>
              {error && <p className="mt-3 text-sm text-red-300 flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> {error}</p>}
              <div className="flex justify-between mt-5">
                <button disabled={current === 0} onClick={() => setCurrent((c) => c - 1)} className="px-4 py-2 rounded-xl bg-slate-800 disabled:opacity-40 text-sm font-semibold flex items-center gap-1.5">
                  <ArrowLeft className="w-4 h-4" /> Previous
                </button>
                {last ? (
                  <button
                    disabled={submitting}
                    onClick={() => {
                      const skipped = answers.filter((a) => a === -1).length;
                      if (skipped === 0 || confirm(`You skipped ${skipped} question(s). Submit anyway? You cannot change answers after submitting.`)) submit();
                    }}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-sm font-semibold flex items-center gap-2"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Submit quiz
                  </button>
                ) : (
                  <button onClick={() => setCurrent((c) => c + 1)} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold flex items-center gap-1.5">
                    {answers[current] === -1 ? "Skip" : "Next"} <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        }

        // ---- Submitted, waiting for deadline ----
        if (status === "submitted") {
          return (
            <div>
              {back}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
                <h1 className="text-xl font-bold">Answers submitted</h1>
                <p className="text-slate-400 text-sm">Your result and rank will appear here after the deadline: <b className="text-slate-200">{formatDue(quiz.dueAt)}</b>.</p>
                <p className="text-xs text-slate-500 flex items-center justify-center gap-1.5"><Lock className="w-3.5 h-3.5" /> This quiz is saved permanently in your account.</p>
              </div>
            </div>
          );
        }

        // ---- Missed ----
        if (status === "missed") {
          return (
            <div>
              {back}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
                <XCircle className="w-12 h-12 text-red-400 mx-auto" />
                <h1 className="text-xl font-bold">Deadline passed</h1>
                <p className="text-slate-400 text-sm">You did not submit “{quiz.title}” before {formatDue(quiz.dueAt)}, so it can no longer be attempted.</p>
              </div>
            </div>
          );
        }

        // ---- Evaluated ----
        return (
          <div className="space-y-5">
            {back}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold">{quiz.title}</h1>
                <p className="text-sm text-slate-400 mt-1">{submission.correct}/{submission.total} correct · {submission.timeTaken}s</p>
              </div>
              <div className="flex gap-3">
                <div className="px-5 py-3 rounded-xl bg-slate-950 text-center"><div className="text-2xl font-bold">{submission.score}%</div><div className="text-xs text-slate-400">Score</div></div>
                <div className="px-5 py-3 rounded-xl bg-slate-950 text-center"><div className="text-2xl font-bold flex items-center gap-1 justify-center"><Trophy className="w-5 h-5 text-amber-400" />#{submission.rank}</div><div className="text-xs text-slate-400">of {submission.participants}</div></div>
              </div>
            </div>

            {quiz.questions.map((q: any, idx: number) => {
              const mine = submission.answers[idx];
              const ok = mine === q.correctAnswer;
              return (
                <div key={q.id ?? idx} className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                  <div className="flex items-start gap-2 mb-3">
                    {mine === -1 ? <MinusCircle className="w-5 h-5 text-slate-400 shrink-0" /> : ok ? <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" /> : <XCircle className="w-5 h-5 text-red-400 shrink-0" />}
                    <p className="font-semibold">Q{idx + 1}. {q.question}</p>
                  </div>
                  <div className="space-y-1.5 text-sm">
                    {q.options.map((opt: string, i: number) => (
                      <div key={i} className={`px-3 py-2 rounded-lg border ${i === q.correctAnswer ? "border-emerald-500/50 bg-emerald-500/10" : i === mine ? "border-red-500/50 bg-red-500/10" : "border-slate-800"}`}>
                        {String.fromCharCode(65 + i)}. {opt}
                        {i === q.correctAnswer && <span className="ml-2 text-xs text-emerald-400">correct</span>}
                        {i === mine && i !== q.correctAnswer && <span className="ml-2 text-xs text-red-400">your answer</span>}
                      </div>
                    ))}
                    {mine === -1 && <p className="text-xs text-slate-500">Not attempted</p>}
                  </div>
                  {q.explanation && <p className="text-xs text-slate-400 mt-3">{q.explanation}</p>}
                </div>
              );
            })}
          </div>
        );
      }}
    </ClassroomShell>
  );
}
