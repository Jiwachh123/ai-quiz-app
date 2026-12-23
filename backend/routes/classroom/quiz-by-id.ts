import { NextResponse } from "next/server";
import { dbSelect, eq } from "@backend/lib/supabase";
import { getSessionUser } from "@backend/lib/classroom-auth";
import { ensureFinalized, isPastDue, QuizRow, stripAnswers } from "@backend/lib/classroom-eval";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const user = await getSessionUser();
    if (!user) return fail("Please log in.", 401);

    const rows = await dbSelect<QuizRow>("classroom_quizzes", `id=${eq(id)}&select=*`);
    if (!rows[0]) return fail("Quiz not found.", 404);
    const quiz = await ensureFinalized(rows[0]);
    const closed = isPastDue(quiz);

    const base = {
      id: quiz.id,
      title: quiz.title,
      topic: quiz.topic,
      difficulty: quiz.difficulty,
      dueAt: quiz.due_at,
      closed,
    };

    if (user.role === "teacher") {
      if (quiz.teacher_id !== user.id) return fail("This is not your quiz.", 403);

      const members = await dbSelect<{ student_id: string }>("classroom_members", `quiz_id=${eq(id)}&select=student_id`);
      const subs = await dbSelect<any>("classroom_submissions", `quiz_id=${eq(id)}&select=*`);
      const ids = Array.from(new Set([...members.map((m) => m.student_id), ...subs.map((s) => s.student_id)]));
      const users = ids.length
        ? await dbSelect<any>("classroom_users", `id=in.(${ids.join(",")})&select=id,name,email`)
        : [];
      const byId = new Map(users.map((u) => [u.id, u]));

      const students = ids.map((sid) => {
        const sub = subs.find((s) => s.student_id === sid);
        return {
          studentId: sid,
          name: byId.get(sid)?.name ?? "Unknown",
          email: byId.get(sid)?.email ?? "",
          submitted: Boolean(sub),
          score: sub?.score ?? 0,
          correct: sub?.correct_count ?? 0,
          total: sub?.total ?? quiz.questions.length,
          timeTaken: sub?.time_taken ?? 0,
          rank: sub?.rank ?? null,
          submittedAt: sub?.submitted_at ?? null,
          note: sub?.submit_note ?? "", // why the test was auto-submitted (empty for a normal submit)
        };
      });
      // submitted students first, best score on top; then those who did not submit
      students.sort((a, b) => Number(b.submitted) - Number(a.submitted) || b.score - a.score || a.timeTaken - b.timeTaken);

      return NextResponse.json({
        role: "teacher",
        quiz: { ...base, joinCode: quiz.join_code, questions: quiz.questions },
        students,
        finalizedAt: quiz.finalized_at,
      });
    }

    // student
    const member = await dbSelect("classroom_members", `quiz_id=${eq(id)}&student_id=${eq(user.id)}&select=quiz_id`);
    if (!member.length) return fail("You have not joined this quiz.", 403);
    const subs = await dbSelect<any>("classroom_submissions", `quiz_id=${eq(id)}&student_id=${eq(user.id)}&select=*`);
    const sub = subs[0];

    if (!closed) {
      return NextResponse.json({
        role: "student",
        status: sub ? "submitted" : "open",
        quiz: { ...base, questions: sub ? [] : stripAnswers(quiz.questions), questionCount: quiz.questions.length },
        submission: sub ? { submittedAt: sub.submitted_at } : null, // score stays hidden until the deadline
      });
    }

    const all = await dbSelect<any>("classroom_submissions", `quiz_id=${eq(id)}&select=id`);
    return NextResponse.json({
      role: "student",
      status: sub ? "evaluated" : "missed",
      quiz: { ...base, questions: quiz.questions, questionCount: quiz.questions.length },
      submission: sub
        ? {
            answers: sub.answers,
            score: sub.score,
            correct: sub.correct_count,
            total: sub.total,
            timeTaken: sub.time_taken,
            rank: sub.rank,
            participants: all.length,
            submittedAt: sub.submitted_at,
          }
        : null,
    });
  } catch (e) {
    console.error(e);
    return fail("Could not load the quiz.", 500);
  }
}
