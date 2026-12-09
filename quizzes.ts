import { NextResponse } from "next/server";
import { dbInsert, dbSelect, eq } from "@backend/lib/supabase";
import { getSessionUser } from "@backend/lib/classroom-auth";
import { ensureFinalized, isPastDue, makeJoinCode, QuizRow } from "@backend/lib/classroom-eval";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return fail("Please log in.", 401);

    if (user.role === "teacher") {
      const quizzes = await dbSelect<QuizRow>(
        "classroom_quizzes",
        `teacher_id=${eq(user.id)}&select=id,title,topic,difficulty,join_code,due_at,finalized_at,created_at,questions&order=created_at.desc`
      );
      const out = [];
      for (const q of quizzes) {
        const members = await dbSelect("classroom_members", `quiz_id=${eq(q.id)}&select=student_id`);
        const subs = await dbSelect("classroom_submissions", `quiz_id=${eq(q.id)}&select=id`);
        out.push({
          id: q.id,
          title: q.title,
          topic: q.topic,
          difficulty: q.difficulty,
          joinCode: q.join_code,
          dueAt: q.due_at,
          closed: isPastDue(q),
          questionCount: q.questions.length,
          students: members.length,
          submitted: subs.length,
        });
      }
      return NextResponse.json({ quizzes: out });
    }

    // student: quizzes they joined, with their own result
    const members = await dbSelect<{ quiz_id: string }>("classroom_members", `student_id=${eq(user.id)}&select=quiz_id`);
    const out = [];
    for (const m of members) {
      const rows = await dbSelect<QuizRow>("classroom_quizzes", `id=${eq(m.quiz_id)}&select=*`);
      if (!rows[0]) continue;
      const quiz = await ensureFinalized(rows[0]);
      const subs = await dbSelect(
        "classroom_submissions",
        `quiz_id=${eq(quiz.id)}&student_id=${eq(user.id)}&select=score,correct_count,total,rank,submitted_at`
      );
      const sub = subs[0];
      const closed = isPastDue(quiz);
      out.push({
        id: quiz.id,
        title: quiz.title,
        topic: quiz.topic,
        dueAt: quiz.due_at,
        questionCount: quiz.questions.length,
        status: sub ? (closed ? "evaluated" : "submitted") : closed ? "missed" : "open",
        score: sub?.score ?? null,
        rank: closed ? sub?.rank ?? null : null,
      });
    }
    out.sort((a, b) => new Date(b.dueAt).getTime() - new Date(a.dueAt).getTime());
    return NextResponse.json({ quizzes: out });
  } catch (e) {
    console.error(e);
    return fail("Could not load quizzes.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return fail("Please log in.", 401);
    if (user.role !== "teacher") return fail("Only teachers can create classroom quizzes.", 403);

    const body = await request.json();
    const title = String(body.title || "").trim();
    const topic = String(body.topic || "").trim();
    const difficulty = ["easy", "medium", "hard"].includes(body.difficulty) ? body.difficulty : "medium";
    const due = new Date(body.dueAt);
    const questions = body.questions;

    if (title.length < 2 || title.length > 120) return fail("Enter a quiz title.");
    if (isNaN(due.getTime()) || due.getTime() <= Date.now() + 60_000) return fail("The deadline must be in the future.");
    if (
      !Array.isArray(questions) ||
      questions.length < 1 ||
      questions.length > 50 ||
      questions.some(
        (q: any) =>
          typeof q?.question !== "string" ||
          !Array.isArray(q.options) ||
          q.options.length !== 4 ||
          !Number.isInteger(q.correctAnswer) ||
          q.correctAnswer < 0 ||
          q.correctAnswer > 3
      )
    ) {
      return fail("The question list is invalid.");
    }

    const clean = questions.map((q: any, i: number) => ({
      id: String(q.id || `q${i + 1}`),
      question: q.question,
      options: q.options.map(String),
      correctAnswer: q.correctAnswer,
      explanation: String(q.explanation || ""),
      difficulty,
    }));

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const [row] = await dbInsert("classroom_quizzes", {
          teacher_id: user.id,
          title,
          topic: topic || title,
          difficulty,
          questions: clean,
          join_code: makeJoinCode(),
          due_at: due.toISOString(),
        });
        return NextResponse.json({ id: row.id, joinCode: row.join_code });
      } catch (e: any) {
        if (e?.code !== "23505") throw e; // retry only on duplicate join code
      }
    }
    return fail("Could not create a unique join code. Try again.", 500);
  } catch (e) {
    console.error(e);
    return fail("Could not save the quiz.", 500);
  }
}
