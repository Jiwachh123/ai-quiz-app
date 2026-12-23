"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Download, FileText, KeyRound, Loader2, Trophy, Clock, Copy, Check } from "lucide-react";
import ClassroomShell, { formatDue, timeLeft } from "@frontend/components/ClassroomShell";
import { downloadQuizPaperPdf, downloadClassReportPdf } from "@frontend/lib/pdf-report";

interface StudentRow {
  studentId: string;
  name: string;
  email: string;
  submitted: boolean;
  score: number;
  correct: number;
  total: number;
  timeTaken: number;
  rank: number | null;
  note?: string;
}

export default function TeacherQuizPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`/api/classroom/quizzes/${id}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed");
        setData(d);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  return (
    <ClassroomShell role="teacher">
      {() => {
        if (error) return <p className="text-red-300">{error}</p>;
        if (!data) return <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />;

        const quiz = data.quiz;
        const students: StudentRow[] = data.students;
        const submitted = students.filter((s) => s.submitted);
        const avg = submitted.length ? Math.round(submitted.reduce((t, s) => t + s.score, 0) / submitted.length) : 0;

        return (
          <div className="space-y-6">
            <Link href="/classroom/teacher" className="text-sm text-slate-400 hover:text-white flex items-center gap-1.5 w-fit">
              <ArrowLeft className="w-4 h-4" /> All quizzes
            </Link>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold">{quiz.title}</h1>
                  <p className="text-sm text-slate-400 mt-1">
                    {quiz.topic} · {quiz.questions.length} questions · {quiz.difficulty}
                  </p>
                  <p className="text-sm mt-1 flex items-center gap-1.5 text-slate-300">
                    <Clock className="w-4 h-4" /> Deadline {formatDue(quiz.dueAt)} ·{" "}
                    <span className={quiz.closed ? "text-amber-400" : "text-emerald-400"}>{timeLeft(quiz.dueAt)}</span>
                  </p>
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(quiz.joinCode);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="self-start px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 font-mono font-bold tracking-[0.3em] flex items-center gap-2"
                  title="Share this join code with your students"
                >
                  {quiz.joinCode} {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button onClick={() => downloadQuizPaperPdf(quiz, false)} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold flex items-center gap-2">
                  <FileText className="w-4 h-4" /> Question paper PDF
                </button>
                <button onClick={() => downloadQuizPaperPdf(quiz, true)} className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold flex items-center gap-2">
                  <KeyRound className="w-4 h-4" /> Answer key PDF
                </button>
                <button
                  onClick={() => downloadClassReportPdf(quiz, students, quiz.questions.length)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold flex items-center gap-2"
                >
                  <Download className="w-4 h-4" /> {quiz.closed ? "Class report PDF" : "Report so far (PDF)"}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                ["Joined", students.length],
                ["Submitted", submitted.length],
                ["Average", `${avg}%`],
              ].map(([label, value]) => (
                <div key={label as string} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-center">
                  <div className="text-2xl font-bold">{value}</div>
                  <div className="text-xs text-slate-400 mt-1">{label}</div>
                </div>
              ))}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-800 font-semibold flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" /> {quiz.closed ? "Final ranking" : "Live results (final ranks are set after the deadline)"}
              </div>
              {students.length === 0 ? (
                <p className="p-5 text-sm text-slate-500">No student has joined yet. Share the code above.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-xs text-slate-400 text-left">
                      <tr>
                        <th className="px-5 py-2">Rank</th><th className="px-3 py-2">Student</th><th className="px-3 py-2">Score</th><th className="px-3 py-2">Correct</th><th className="px-3 py-2">Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {students.map((s, i) => (
                        <tr key={s.studentId} className="border-t border-slate-800">
                          <td className="px-5 py-2.5 font-bold">{s.submitted ? (quiz.closed ? `#${s.rank}` : `#${i + 1}`) : "—"}</td>
                          <td className="px-3 py-2.5">{s.name}<div className="text-xs text-slate-500">{s.email}</div>{s.note && <div className="text-xs text-amber-400 mt-0.5">Auto-submitted: {s.note}</div>}</td>
                          {s.submitted ? (
                            <>
                              <td className="px-3 py-2.5 font-semibold">{s.score}%</td>
                              <td className="px-3 py-2.5">{s.correct}/{s.total}</td>
                              <td className="px-3 py-2.5">{s.timeTaken}s</td>
                            </>
                          ) : (
                            <td colSpan={3} className="px-3 py-2.5 text-slate-500">{quiz.closed ? "Did not submit" : "Not submitted yet"}</td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        );
      }}
    </ClassroomShell>
  );
}
