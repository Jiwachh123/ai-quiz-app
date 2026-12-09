import { NextResponse } from "next/server";
import { generateAdaptiveQuestions, understandTopic } from "@backend/lib/adaptive-generator";
import { Difficulty } from "@frontend/types";

// Used by teachers to build a whole quiz at once.
// It shares the same question logic as the adaptive quiz (topic understanding, no "questions about the exam").
export async function POST(request: Request) {
  try {
    const body = await request.json();

    const topic = typeof body.topic === "string" ? body.topic.trim() : "";
    const count = Number(body.count);
    const difficulty = body.difficulty as Difficulty;
    const sourceText = typeof body.sourceText === "string" ? body.sourceText.trim().slice(0, 8000) : "";

    if (
      !topic ||
      topic.length > 200 ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 50 ||
      !["easy", "medium", "hard"].includes(difficulty)
    ) {
      return NextResponse.json({ error: "Invalid quiz details" }, { status: 400 });
    }

    // If the teacher pasted notes, questions come from those notes; otherwise work out what to practise
    const blueprint = sourceText ? null : await understandTopic(topic);

    const all: { id: string; question: string; options: string[]; correctAnswer: number; explanation: string; difficulty: Difficulty; topic: string }[] = [];
    const batchSize = 5;
    let rounds = 0;

    while (all.length < count && rounds < Math.ceil(count / batchSize) + 4) {
      rounds++;
      const currentCount = Math.min(batchSize, count - all.length);
      const questions = await generateAdaptiveQuestions(
        topic,
        difficulty,
        currentCount,
        sourceText ? "syllabus" : "custom",
        sourceText || undefined,
        all.map((q) => q.question),
        blueprint
      );
      for (const q of questions) {
        all.push({
          id: q.id,
          question: q.question,
          options: q.options,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          difficulty,
          topic,
        });
      }
    }

    if (all.length < count) throw new Error("Could not generate enough questions");
    return NextResponse.json({ questions: all.slice(0, count) });
  } catch (error) {
    console.error("Quiz generation failed:", error);
    return NextResponse.json({ error: "Quiz generation failed. Please try again." }, { status: 503 });
  }
}
