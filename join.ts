import { NextResponse } from "next/server";
import { dbSelect, dbUpsert, eq } from "@backend/lib/supabase";
import { getSessionUser } from "@backend/lib/classroom-auth";
import { isPastDue, QuizRow } from "@backend/lib/classroom-eval";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
    if (user.role !== "student") return NextResponse.json({ error: "Only students can join a quiz." }, { status: 403 });

    const { code } = await request.json();
    const clean = String(code || "").trim().toUpperCase();
    const rows = await dbSelect<QuizRow>("classroom_quizzes", `join_code=${eq(clean)}&select=id,title,due_at`);
    const quiz = rows[0];
    if (!quiz) return NextResponse.json({ error: "No quiz found with that code." }, { status: 404 });
    if (isPastDue(quiz as QuizRow)) {
      return NextResponse.json({ error: "The deadline for this quiz has already passed." }, { status: 403 });
    }

    await dbUpsert("classroom_members", { quiz_id: quiz.id, student_id: user.id }, "quiz_id,student_id");
    return NextResponse.json({ id: quiz.id, title: quiz.title });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not join the quiz." }, { status: 500 });
  }
}
