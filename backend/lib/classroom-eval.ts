import { dbSelect, dbUpdate, dbUpsert, eq } from "@backend/lib/supabase";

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
//
// Many students open the results at the same moment when the deadline passes, so:
//  - requests for the same quiz share ONE ranking run (no repeated work),
//  - all ranks are saved with ONE database call (not one call per student).
const finalizing = new Map<string, Promise<QuizRow>>();

export function ensureFinalized(quiz: QuizRow): Promise<QuizRow> {
  if (quiz.finalized_at || !isPastDue(quiz)) return Promise.resolve(quiz);
  let run = finalizing.get(quiz.id);
  if (!run) {
    run = finalize(quiz).finally(() => finalizing.delete(quiz.id));
    finalizing.set(quiz.id, run);
  }
  return run;
}

async function finalize(quiz: QuizRow): Promise<QuizRow> {
  const subs = await dbSelect<any>("classroom_submissions", `quiz_id=${eq(quiz.id)}&select=*`);
  subs.sort((a, b) => b.score - a.score || a.time_taken - b.time_taken);

  let rank = 0;
  let prev: { score: number; time_taken: number } | null = null;
  const ranked = subs.map((s, i) => {
    if (!prev || prev.score !== s.score || prev.time_taken !== s.time_taken) rank = i + 1; // ties share a rank
    prev = s;
    return { ...s, rank };
  });
  for (let i = 0; i < ranked.length; i += 500) {
    await dbUpsert("classroom_submissions", ranked.slice(i, i + 500), "id");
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
