import { dbSelect, dbUpdate, eq } from "@backend/lib/supabase";

export interface QuizRow {
  id: string;
  teacher_id: string;
  title: string;
  topic: string;
  difficulty: string;
  questions: any[];
  join_code: string;
  due_at: string;
  finalized_at: string | null;
  created_at: string;
}

export const isPastDue = (quiz: Pick<QuizRow, "due_at">) => Date.now() >= new Date(quiz.due_at).getTime();

// Called whenever someone views a quiz whose deadline has passed.
// First call after the deadline ranks every submission and locks the results.
export async function ensureFinalized(quiz: QuizRow): Promise<QuizRow> {
  if (quiz.finalized_at || !isPastDue(quiz)) return quiz;

  const subs = await dbSelect<{ id: string; score: number; time_taken: number }>(
    "classroom_submissions",
    `quiz_id=${eq(quiz.id)}&select=id,score,time_taken`
  );
  subs.sort((a, b) => b.score - a.score || a.time_taken - b.time_taken);

  let rank = 0;
  let prev: { score: number; time_taken: number } | null = null;
  for (let i = 0; i < subs.length; i++) {
    const s = subs[i];
    if (!prev || prev.score !== s.score || prev.time_taken !== s.time_taken) rank = i + 1; // ties share a rank
    prev = s;
    await dbUpdate("classroom_submissions", `id=${eq(s.id)}`, { rank });
  }

  const now = new Date().toISOString();
  await dbUpdate("classroom_quizzes", `id=${eq(quiz.id)}&finalized_at=is.null`, { finalized_at: now });
  return { ...quiz, finalized_at: now };
}

export function stripAnswers(questions: any[]) {
  return questions.map((q) => ({ id: q.id, question: q.question, options: q.options, difficulty: q.difficulty }));
}

export function makeJoinCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}
