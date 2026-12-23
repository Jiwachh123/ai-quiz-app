import { NextResponse } from "next/server";
import { dbInsert, dbSelect, eq } from "@backend/lib/supabase";
import { getSessionUser } from "@backend/lib/classroom-auth";
import { isPastDue, QuizRow } from "@backend/lib/classroom-eval";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const user = await getSessionUser();
    if (!user) return fail("Please log in.", 401);
    if (user.role !== "student") return fail("Only students can submit.", 403);

    const rows = await dbSelect<QuizRow>("classroom_quizzes", `id=${eq(id)}&select=*`);
    const quiz = rows[0];
    if (!quiz) return fail("Quiz not found.", 404);
    if (isPastDue(quiz)) return fail("The deadline has passed. This quiz can no longer be attempted.", 403);

    const member = await dbSelect("classroom_members", `quiz_id=${eq(id)}&student_id=${eq(user.id)}&select=quiz_id`);
    if (!member.length) return fail("You have not joined this quiz.", 403);

    const body = await request.json();
    const total = quiz.questions.length;
    const answers: number[] = Array.isArray(body.answers) ? body.answers.slice(0, total).map((a: any) => (Number.isInteger(a) && a >= 0 && a <= 3 ? a : -1)) : [];
    while (answers.length < total) answers.push(-1);

    const correct = answers.filter((a, i) => a === quiz.questions[i].correctAnswer).length;
    const score = Math.round((correct / total) * 100);
    const timeTaken = Math.max(0, Math.min(Number(body.timeTaken) || 0, 60 * 60 * 6));

    // Set when the proctoring system submitted the test for the student (tab switch, camera covered ...)
    const note = typeof body.autoSubmitReason === "string" ? body.autoSubmitReason.trim().slice(0, 120) : "";
    const row = {
      quiz_id: id,
      student_id: user.id,
      answers,
      correct_count: correct,
      total,
      score,
      time_taken: Math.round(timeTaken),
    };
    try {
      try {
        await dbInsert("classroom_submissions", note ? { ...row, submit_note: note } : row);
      } catch (e: any) {
        if (e?.code === "23505" || !note) throw e;
        // The submit_note column has not been added in Supabase yet (schema-4-proctoring.sql): save without the note
        await dbInsert("classroom_submissions", row);
      }
    } catch (e: any) {
      if (e?.code === "23505") return fail("You have already submitted this quiz.", 409);
      throw e;
    }
    // score is intentionally NOT returned: results are released after the deadline
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return fail("Could not submit the quiz.", 500);
  }
}
