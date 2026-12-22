import { encryptSession } from "@backend/lib/adaptive-session";
import { generateAdaptiveQuestions, understandTopic } from "@backend/lib/adaptive-generator";
import { Difficulty, ExamMode } from "@frontend/types";
import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";


export async function POST(request: Request) {
  try {
    const body = await request.json();

    const topic = String(body.topic || "").trim();
    const difficulty = (body.difficulty || "medium") as Difficulty;
    const examMode = (body.examMode || "custom") as ExamMode;
    const syllabusText =
      typeof body.syllabusText === "string"
        ? body.syllabusText.trim().slice(0, 4000)
        : undefined;
    const totalQuestions = Number(body.count) || 10;
    // The title the student typed (e.g. "computer organization") helps the AI understand a short topic like "COA"
    // Two boxes on the setup page: subject (required) and an optional topic inside it
    const subjectName = typeof body.subject === "string" ? body.subject.trim().slice(0, 100) : "";
    const topicName = typeof body.topicName === "string" ? body.topicName.trim().slice(0, 100) : "";
    const quizTitle = typeof body.title === "string" ? body.title.trim().slice(0, 100) : "";

    if (!topic || topic.length > 200) {
      return NextResponse.json({ error: "Invalid topic" }, { status: 400 });
    }
    if (!Number.isInteger(totalQuestions) || totalQuestions < 3 || totalQuestions > 50) {
      return NextResponse.json(
        { error: "Question count must be between 3 and 50" },
        { status: 400 }
      );
    }

    if (!["easy", "medium", "hard", "expert"].includes(difficulty)) {
      return NextResponse.json({ error: "Invalid difficulty" }, { status: 400 });
    }

    // Work out once what the student wants to practise, and keep it for the whole quiz
    const blueprint = syllabusText ? null : await understandTopic(
          topic,
          quizTitle,
          subjectName ? { subject: subjectName, topic: topicName } : undefined
        );

    const questions = await generateAdaptiveQuestions(
      topic,
      difficulty,
      Math.min(3, totalQuestions),
      examMode,
      syllabusText,
      [],
      blueprint
    );

    const firstQuestion = questions[0];

    const sessionToken = encryptSession({
      sessionId: uuidv4(),
      topic,
      examMode,
      syllabusText: syllabusText ? syllabusText.slice(0, 3500) : undefined,
      blueprint,
      difficulty,
      totalQuestions,
      questions,
      answers: [],
      questionTimes: [],
      confidences: [],
      recentHistory: [],
      decisionLog: [],
      currentIndex: 0,
      correctCount: 0,
      consecutiveCorrect: 0,
      consecutiveWrong: 0,
      createdAt: Date.now(),
    });

    return NextResponse.json({
      sessionToken,
      question: {
        id: firstQuestion.id,
        question: firstQuestion.question,
        options: firstQuestion.options,
        difficulty: firstQuestion.difficulty,
        subtopic: firstQuestion.subtopic || topic,
        verification: firstQuestion.verification,
      },
    });
  } catch (error) {
    console.error("Adaptive quiz start error:", error);

    return NextResponse.json(
      { error: "Could not start adaptive quiz. Please check your API keys or try again." },
      { status: 503 }
    );
  }
}
