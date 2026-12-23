"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Loader2, Trophy, XCircle, MinusCircle, Lock, AlertCircle, Camera, Mic, ShieldAlert } from "lucide-react";
import ClassroomShell, { formatDue, timeLeft } from "@frontend/components/ClassroomShell";
import { requestProctorMedia, startProctoring, seededOrder } from "@frontend/lib/proctor";

// The test itself. It is a separate component because it uses the camera, microphone and page-leave detection.
function TakeQuiz({
  quizId,
  userId,
  quiz,
  onDone,
}: {
  quizId: string;
  userId: string;
  quiz: any;
  onDone: (autoReason: string) => void;
}) {
  const total = quiz.questions.length;
  // Every student gets a different question order and a different option order (same for them after a refresh)
  const order = useMemo(() => seededOrder(total, `${quizId}:${userId}:q`), [quizId, userId, total]);
  const optionOrders = useMemo(
    () => quiz.questions.map((q: any, i: number) => seededOrder(q.options.length, `${quizId}:${userId}:o${i}`)),
    [quiz, quizId, userId]
  );

  const [phase, setPhase] = useState<"ready" | "running" | "ending">("ready");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<number[]>(() => new Array(total).fill(-1)); // by ORIGINAL question and option index
  const [confirming, setConfirming] = useState(false);
  const [endReason, setEndReason] = useState("");

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const startRef = useRef(Date.now());
  const sentRef = useRef(false);
  const stopRef = useRef<(() => void) | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewRef = useRef<HTMLVideoElement>(null);

  // Sends the answers. keepalive lets it finish even while the browser is leaving the page or switching apps.
  const send = async (autoReason: string) => {
    const r = await fetch(`/api/classroom/quizzes/${quizId}/submit`, {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        answers: answersRef.current,
        timeTaken: Math.round((Date.now() - startRef.current) / 1000),
        autoSubmitReason: autoReason || undefined,
      }),
    });
    if (!r.ok && r.status !== 409) {
      const d = await r.json().catch(() => ({}));
      throw new Error(d.error || "Submit failed");
    }
  };

  const finish = async (autoReason: string) => {
    if (sentRef.current) return;
    sentRef.current = true;
    stopRef.current?.();
    stopRef.current = null;
    setPhase("ending");
    setEndReason(autoReason);
    try {
      await send(autoReason);
      onDone(autoReason);
    } catch (e) {
      sentRef.current = false; // let the student try the button again (e.g. network dropped)
      setError(e instanceof Error ? e.message : "Submit failed");
    }
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  const begin = async () => {
    setStarting(true);
    setError("");
    try {
      // Ask for full screen first, while the click still counts (not available on iPhones, then it is skipped)
      const el = document.documentElement as any;
      const fsPromise: Promise<unknown> = el.requestFullscreen ? el.requestFullscreen().catch(() => {}) : Promise.resolve();
      let stream: MediaStream;
      try {
        stream = await requestProctorMedia();
      } catch (e) {
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
        throw e;
      }
      await fsPromise;
      streamRef.current = stream;
      startRef.current = Date.now();
      stopRef.current = startProctoring({
        stream,
        fullscreen: !!document.fullscreenElement,
        onViolation: (reason) => finishRef.current(reason),
      });
      setPhase("running");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the test.");
    } finally {
      setStarting(false);
    }
  };

  // little camera preview so the student can see the camera is on
  useEffect(() => {
    if (phase === "running" && previewRef.current && streamRef.current) {
      previewRef.current.srcObject = streamRef.current;
      previewRef.current.play().catch(() => {});
    }
  }, [phase]);

  // leaving this page inside the app (e.g. the browser's back button) also ends the test
  useEffect(() => {
    return () => {
      if (stopRef.current && !sentRef.current) {
        sentRef.current = true;
        stopRef.current();
        stopRef.current = null;
        send("Left the test page").catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- before the test starts ----------
  if (phase === "ready") {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 max-w-xl">
        <h1 className="text-xl font-bold">{quiz.title}</h1>
        <p className="text-sm text-slate-400">{total} questions · {quiz.topic}</p>
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 text-sm text-amber-100 space-y-2">
          <p className="font-semibold flex items-center gap-2"><ShieldAlert className="w-4 h-4" /> This is a proctored test</p>
          <ul className="list-disc pl-5 space-y-1 text-amber-100/90">
            <li>Your camera and microphone must stay on. They are checked live on your device; nothing is recorded or uploaded.</li>
            <li>Switching tab or app, leaving full screen, or closing the page submits your test immediately.</li>
            <li>Covering the camera, another person in view, or continuous talking also submits it immediately.</li>
            <li>You cannot copy, paste or right-click. You get one attempt, so start only when you are ready.</li>
          </ul>
        </div>
        {error && <p className="text-sm text-red-300 flex items-start gap-1.5"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {error}</p>}
        <button
          onClick={begin}
          disabled={starting}
          className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 font-semibold text-sm flex items-center justify-center gap-2"
        >
          {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Camera className="w-4 h-4" /><Mic className="w-4 h-4" /></>}
          Allow camera and microphone, then start
        </button>
      </div>
    );
  }

  if (phase === "ending") {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-3 max-w-xl">
        {error ? (
          <>
            <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
            <p className="text-sm text-red-300">{error}</p>
            <button onClick={() => finish(endReason)} className="px-5 py-2 rounded-xl bg-indigo-600 text-sm font-semibold">Try submitting again</button>
          </>
        ) : (
          <>
            <Loader2 className="w-8 h-8 text-indigo-400 animate-spin mx-auto" />
            <p className="text-sm text-slate-300">{endReason ? `Test ended: ${endReason}. Submitting your answers...` : "Submitting your answers..."}</p>
          </>
        )}
      </div>
    );
  }

  // ---------- the test ----------
  const qi = order[current]; // original question index
  const q = quiz.questions[qi];
  const perm: number[] = optionOrders[qi];
  const answered = answers.filter((a) => a !== -1).length;
  const last = current === total - 1;

  return (
    <div>
      <video ref={previewRef} muted playsInline autoPlay className="fixed bottom-3 left-3 w-24 h-20 rounded-lg border border-emerald-500/60 bg-black object-cover z-40" />
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h1 className="text-xl font-bold">{quiz.title}</h1>
        <span className="text-sm text-emerald-400 flex items-center gap-1.5"><Clock className="w-4 h-4" /> {timeLeft(quiz.dueAt)}</span>
      </div>
      <div className="h-2 bg-slate-800 rounded-full overflow-hidden mb-6">
        <div className="h-full bg-indigo-500 transition-all" style={{ width: `${((current + 1) / total) * 100}%` }} />
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 select-none">
        <p className="text-xs text-slate-400 mb-2">Question {current + 1} of {total} · {answered} answered</p>
        <p className="font-semibold text-lg mb-5">{q.question}</p>
        <div className="space-y-2.5">
          {perm.map((origIdx: number, shown: number) => (
            <button
              key={origIdx}
              onClick={() => setAnswers((a) => a.map((v, idx) => (idx === qi ? (v === origIdx ? -1 : origIdx) : v)))}
              className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition ${answers[qi] === origIdx ? "border-indigo-500 bg-indigo-500/15" : "border-slate-700 hover:border-slate-500"}`}
            >
              <span className="font-bold mr-2 text-slate-400">{String.fromCharCode(65 + shown)}.</span>{q.options[origIdx]}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-red-300 flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> {error}</p>}
      <div className="flex justify-between items-center mt-5 gap-3">
        <button disabled={current === 0} onClick={() => { setConfirming(false); setCurrent((c) => c - 1); }} className="px-4 py-2 rounded-xl bg-slate-800 disabled:opacity-40 text-sm font-semibold flex items-center gap-1.5">
          <ArrowLeft className="w-4 h-4" /> Previous
        </button>
        {last ? (
          confirming ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-amber-300">{total - answered} skipped. Submit anyway?</span>
              <button onClick={() => finish("")} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold">Yes, submit</button>
              <button onClick={() => setConfirming(false)} className="px-3 py-2 rounded-xl bg-slate-800 text-sm font-semibold">Review</button>
            </div>
          ) : (
            <button
              onClick={() => (answered === total ? finish("") : setConfirming(true))}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold"
            >
              Submit quiz
            </button>
          )
        ) : (
          <button onClick={() => setCurrent((c) => c + 1)} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold flex items-center gap-1.5">
            {answers[qi] === -1 ? "Skip" : "Next"} <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}

export default function StudentQuizPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [autoNote, setAutoNote] = useState("");

  const load = async () => {
    const r = await fetch(`/api/classroom/quizzes/${id}`);
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || "Failed");
    setData(d);
  };

  useEffect(() => {
    load().catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const back = (
    <Link href="/classroom/student" className="text-sm text-slate-400 hover:text-white flex items-center gap-1.5 w-fit mb-5">
      <ArrowLeft className="w-4 h-4" /> My quizzes
    </Link>
  );

  return (
    <ClassroomShell role="student">
      {(user) => {
        if (error && !data) return <div>{back}<p className="text-red-300">{error}</p></div>;
        if (!data) return <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />;
        const { quiz, status, submission } = data;

        // ---- Taking the quiz (proctored) ----
        if (status === "open") {
          return (
            <div>
              <TakeQuiz
                quizId={id}
                userId={user.id}
                quiz={quiz}
                onDone={(reason) => {
                  setAutoNote(reason);
                  load().catch((e) => setError(e.message));
                }}
              />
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
                {autoNote && <p className="text-sm text-amber-300">Your test was submitted automatically: {autoNote}.</p>}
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
