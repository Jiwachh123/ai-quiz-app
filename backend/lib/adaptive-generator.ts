import { GoogleGenerativeAI } from "@google/generative-ai";
import { v4 as uuidv4 } from "uuid";
import {
  Difficulty,
  ExamMode,
  QuestionVerification,
  StudyPlanDay,
} from "@frontend/types";
import dns from "dns";

if (typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}

export interface AdaptiveQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
  difficulty: Difficulty;
  topic: string;
  subtopic?: string;
  verification?: QuestionVerification;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));


// ============================================================================
// TOPIC UNDERSTANDING
// A topic like "TCS aptitude questions 2025" means "give me aptitude PROBLEMS like the ones in the TCS test",
// not "ask me facts about the TCS test". We first work out what the student wants to practise.
// ============================================================================
export interface TopicBlueprint {
  kind: "exam_practice" | "subject";
  exam: string; // e.g. "TCS NQT" (empty for a plain subject)
  year: string; // e.g. "2025" (or empty)
  sections: { name: string; subtopics: string[] }[];
  questionStyle: string;
}

const blueprintCache = new Map<string, TopicBlueprint | null>();

function cleanList(v: unknown, max: number): string[] {
  return Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, max) : [];
}

export async function understandTopic(topic: string): Promise<TopicBlueprint | null> {
  const key = topic.trim().toLowerCase();
  if (blueprintCache.has(key)) return blueprintCache.get(key) ?? null;

  const prompt = `
A student typed this as the topic for a multiple-choice practice quiz: "${topic}"

Decide what they want to PRACTISE.
- If the topic names an exam, a company test, a recruitment test or a type of question paper
  (examples: "TCS aptitude questions 2025", "GATE CSE previous year", "Infosys reasoning", "SSC CGL maths"),
  then kind = "exam_practice": they want real PRACTICE QUESTIONS of the kind that appear in that test.
  They do NOT want facts about the test (duration, marks, cut-off, eligibility, number of sections, dates).
  If it is unclear whether they want facts or practice, choose practice.
- Otherwise (a normal subject such as "Photosynthesis" or "Operating Systems") kind = "subject".

Return ONLY valid JSON:
{
  "kind": "exam_practice" or "subject",
  "exam": "short exam name, or empty",
  "year": "year if the student mentioned one, or empty",
  "sections": [
    { "name": "section or area that really appears in that test", "subtopics": ["skill area", "skill area"] }
  ],
  "questionStyle": "one or two sentences: how questions in this test look (length, numbers, typical traps)"
}

Rules:
- Subtopics are SKILLS or concepts (e.g. "Percentages", "Time and Work", "Syllogisms", "Reading comprehension"),
  never facts about the exam.
- If the student named only one section (e.g. "TCS quantitative aptitude"), list only that section.
- For a normal subject, "sections" may list its 3 to 6 main areas.
- At most 6 sections and 12 subtopics each.
`;

  let result: TopicBlueprint | null = null;
  try {
    const parsed = extractJsonObject(await callLLMJson(prompt, 0.2));
    const sections = Array.isArray(parsed.sections)
      ? parsed.sections
          .map((sec: any) => ({ name: String(sec?.name || "").trim(), subtopics: cleanList(sec?.subtopics, 12) }))
          .filter((sec: any) => sec.name && sec.subtopics.length > 0)
          .slice(0, 6)
      : [];
    result = {
      kind: parsed.kind === "exam_practice" ? "exam_practice" : "subject",
      exam: String(parsed.exam || "").trim().slice(0, 80),
      year: String(parsed.year || "").trim().slice(0, 10),
      sections,
      questionStyle: String(parsed.questionStyle || "").trim().slice(0, 400),
    };
  } catch (e) {
    console.warn("Topic understanding failed, using the general prompt:", e);
  }

  if (blueprintCache.size > 200) blueprintCache.clear();
  blueprintCache.set(key, result);
  return result;
}

// Questions ABOUT the exam itself (hours, cut-off, eligibility ...) are not practice questions.
const META_STRONG =
  /\b(cut-?\s?off|qualifying (marks|score|percentage)|passing (marks|score)|marking scheme|negative marking|eligib\w+|registration|exam pattern|test pattern|exam format|syllabus|selection process|conducted by|full form of)\b/i;
const EXAM_REF = /\b(the|this) (exam|test|paper|assessment|round)\b|\bnqt\b/i;
const META_LOGISTICS =
  /\b(how (many|long)|duration|number of|total)\b[^?]*\b(hours?|minutes?|sections?|questions?|marks|attempts?)\b/i;

function topicAsksAboutExam(topic: string): boolean {
  return /\b(pattern|syllabus|eligib\w*|cut-?\s?off|selection process|exam facts|about the exam|general knowledge|history)\b/i.test(topic);
}

export function isAboutTheExam(question: string, examName = ""): boolean {
  const text = question.slice(0, 300);
  if (META_STRONG.test(text)) return true;
  const examToken = examName.trim().split(/\s+/)[0]?.toLowerCase();
  const mentionsExam = EXAM_REF.test(text) || (!!examToken && examToken.length > 2 && text.toLowerCase().includes(examToken));
  return mentionsExam && META_LOGISTICS.test(text);
}

function blueprintSection(blueprint?: TopicBlueprint | null): string {
  if (!blueprint) return "";
  const areas = blueprint.sections.map((sec) => `- ${sec.name}: ${sec.subtopics.join("; ")}`).join("\n");
  if (blueprint.kind === "exam_practice") {
    return `
The student wants to PRACTISE for: ${blueprint.exam || "this test"}${blueprint.year ? ` (${blueprint.year} pattern)` : ""}.
Write REAL PROBLEM-SOLVING QUESTIONS of the kind that appear in the previous-year papers of this test.
The questions must be ORIGINAL (do not copy actual exam questions) but match the pattern, difficulty and style.
${areas ? `Areas to cover (spread the questions across them and vary the subtopic):\n${areas}\n` : ""}${
      blueprint.questionStyle ? `Typical style: ${blueprint.questionStyle}\n` : ""
    }`;
  }
  return areas ? `\nMain areas of this subject (vary the subtopic):\n${areas}\n` : "";
}

function getPrompt(
  topic: string,
  difficulty: Difficulty,
  count: number,
  examMode: ExamMode = "custom",
  syllabusText?: string,
  previousQuestions: string[] = [],
  blueprint?: TopicBlueprint | null,
  hint = ""
) {
  // Shortened to keep the request small, even in a 50-question quiz
  const avoidSection =
    previousQuestions.length > 0
      ? `\nAlready asked (do NOT repeat or reword these; test a different point):\n${previousQuestions
          .map((q) => `- ${q.slice(0, 100)}`)
          .join("\n")}\n`
      : "";

  const modeGuidance: Record<ExamMode, string> = {
    custom: "Standard conceptual and applied university-level multiple-choice questions.",
    syllabus: "Generate questions STRICTLY grounded in the provided syllabus / PDF excerpt below.",
  };

  const difficultyGuidance: Record<Difficulty, string> = {
    easy: "Easy (foundational definitions and direct recall).",
    medium: "Medium (application, moderate reasoning, comparing concepts).",
    hard: "Hard (multi-step analysis, subtle edge cases, numerical/trace reasoning).",
    expert: "Expert (topper-level / research-grade synthesis, tricky corner cases, deep optimization).",
  };

  const syllabusSection =
    syllabusText && syllabusText.trim().length > 0
      ? `\nReference Syllabus / PDF Material:\n---\n${syllabusText.slice(0, 3500)}\n---\n`
      : "";

  return `
Generate exactly ${count} multiple-choice quiz questions.

Topic: ${topic}
Quiz Mode: ${examMode.toUpperCase()} — ${modeGuidance[examMode]}
Difficulty: ${difficultyGuidance[difficulty]}
${blueprintSection(blueprint)}${syllabusSection}${avoidSection}${hint}
Core rules (very important):
- Test the SUBJECT ITSELF: every question is a problem to solve or a concept to apply.
- NEVER ask about the exam, test, company or course itself (duration, number of questions or sections, marking scheme,
  qualifying or cut-off marks, eligibility, registration, dates, history, selection process, "full form of ...").
  The only exception is when the topic is explicitly about those facts.
- Every question must be self-contained, with all numbers and information it needs, and have exactly one correct answer
  that can be worked out or logically justified. For calculations, re-check the arithmetic before choosing the answer.

Rules:
- Each question must have exactly 4 distinct options.
- Only ONE option must be factually correct.
- correctAnswer must be the zero-based option index (0, 1, 2, or 3).
- Include a clear, concise explanation.
- Include a specific "subtopic" tag for weak-area analytics.
- Return valid JSON only.

Required format:
{
  "questions": [
    {
      "question": "Question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": 0,
      "explanation": "Explanation",
      "subtopic": "Subtopic Name"
    }
  ]
}
`;
}

function extractJsonObject(raw: string): any {
  const cleaned = raw
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    const firstBracket = cleaned.indexOf("[");
    const lastBracket = cleaned.lastIndexOf("]");
    if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
      return JSON.parse(cleaned.slice(firstBracket, lastBracket + 1));
    }
    throw new Error("Could not parse JSON from AI response");
  }
}

function parseQuestions(
  text: string,
  topic: string,
  difficulty: Difficulty,
  count: number
): AdaptiveQuestion[] {
  const parsed = extractJsonObject(text);
  const questions = Array.isArray(parsed) ? parsed : parsed.questions;

  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error("AI returned an invalid question list.");
  }

  return questions.slice(0, count).map((q: any) => {
    const ansIdx =
      Number.isInteger(Number(q.correctAnswer)) &&
      Number(q.correctAnswer) >= 0 &&
      Number(q.correctAnswer) <= 3
        ? Number(q.correctAnswer)
        : 0;

    return {
      id: uuidv4(),
      question: String(q.question),
      options: Array.isArray(q.options)
        ? q.options.slice(0, 4).map(String)
        : ["Option A", "Option B", "Option C", "Option D"],
      correctAnswer: ansIdx,
      explanation: String(
        q.explanation || "Correct based on standard principles."
      ),
      difficulty,
      topic,
      subtopic: q.subtopic ? String(q.subtopic) : topic,
      verification: {
        isVerified: false,
        confidence: 0,
      },
    };
  });
}

export async function callLLMJson(prompt: string, temperature = 0.4): Promise<string> {
  const groqApiKey =
    process.env.GROQ_API_KEY || process.env.NEXT_PUBLIC_GROQ_API_KEY || "";
  const geminiApiKey =
    process.env.GEMINI_API_KEY || process.env.NEXT_PUBLIC_GEMINI_API_KEY || "";
  const openRouterApiKey =
    process.env.OPENROUTER_API_KEY ||
    process.env.NEXT_PUBLIC_OPENROUTER_API_KEY ||
    "";

  // 0. Best quality (optional): Claude via the Anthropic API, used first when ANTHROPIC_API_KEY is set
  const anthropicKey = process.env.ANTHROPIC_API_KEY || "";
  if (anthropicKey) {
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": anthropicKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
          max_tokens: 4096,
          temperature,
          messages: [{ role: "user", content: prompt }],
        }),
        signal: AbortSignal.timeout(40000),
      });
      if (res.ok) {
        const data = await res.json();
        const content = data.content?.find((b: any) => b.type === "text")?.text;
        if (content) return content;
      } else {
        console.warn("Anthropic returned", res.status, await res.text());
      }
    } catch (e) {
      console.warn("Anthropic call failed:", e);
    }
  }

  // 1. Primary: Groq
  if (groqApiKey) {
    const groqModels = [
      "openai/gpt-oss-20b",
      "openai/gpt-oss-120b",
    ];
    for (const gModel of groqModels) {
      try {
        const res = await fetch(
          "https://api.groq.com/openai/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${groqApiKey}`,
            },
            body: JSON.stringify({
              model: gModel,
              messages: [{ role: "user", content: prompt }],
              temperature,
              response_format: { type: "json_object" },
            }),
            signal: AbortSignal.timeout(14000),
          }
        );
        if (res.ok) {
          const data = await res.json();
          const content = data.choices?.[0]?.message?.content;
          if (content) return content;
        }
      } catch (e) {
        console.warn(`Groq (${gModel}) failed:`, e);
      }
    }
  }

  // 2. Second (Backup): Google Gemini (`gemini-3.8-flash` with retry on 503)
  if (geminiApiKey) {
    const genAI = new GoogleGenerativeAI(geminiApiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-3.8-flash" });

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        if (text) return text;
      } catch (e: any) {
        console.warn(`Gemini attempt ${attempt}/3 failed:`, e?.status || e);
        if (attempt < 3) {
          await sleep(attempt * 1500);
        }
      }
    }
  }

  // 3. Third: OpenRouter
  if (openRouterApiKey) {
    const openRouterModels = [
      "meta-llama/llama-3.3-70b-instruct",
      "meta-llama/llama-3.1-8b-instruct:free",
    ];
    for (const orModel of openRouterModels) {
      try {
        const res = await fetch(
          "https://openrouter.ai/api/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${openRouterApiKey}`,
              "HTTP-Referer": "http://localhost:3000",
              "X-Title": "Adaptive Quiz Application",
            },
            body: JSON.stringify({
              model: orModel,
              messages: [{ role: "user", content: prompt }],
              temperature,
            }),
            signal: AbortSignal.timeout(14000),
          }
        );
        if (res.ok) {
          const data = await res.json();
          const content = data.choices?.[0]?.message?.content;
          if (content) return content;
        }
      } catch (e) {
        console.warn(`OpenRouter (${orModel}) call failed:`, e);
      }
    }
  }

  throw new Error("All AI providers (Anthropic, Groq, Gemini, OpenRouter) failed.");
}

export async function generateAdaptiveQuestions(
  topic: string,
  difficulty: Difficulty,
  count: number = 1,
  examMode: ExamMode = "custom",
  syllabusText?: string,
  previousQuestions: string[] = [],
  blueprint?: TopicBlueprint | null // undefined = work it out now, null = no special handling
): Promise<AdaptiveQuestion[]> {
  const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

  // Questions made from the student's own notes/syllabus need no topic analysis
  const plan =
    blueprint !== undefined ? blueprint : syllabusText && syllabusText.trim() ? null : await understandTopic(topic);
  const allowMeta = topicAsksAboutExam(topic);

  const seen = new Set(previousQuestions.map(normalize));
  const collected: AdaptiveQuestion[] = [];
  let lastBatch: AdaptiveQuestion[] = [];
  let lastError: unknown = null;
  let hint = "";

  for (let attempt = 0; attempt < 3 && collected.length < count; attempt++) {
    const needed = count - collected.length;
    try {
      const prompt = getPrompt(topic, difficulty, needed, examMode, syllabusText, [
        ...previousQuestions,
        ...collected.map((q) => q.question),
      ], plan, hint);
      const batch = parseQuestions(await callLLMJson(prompt, 0.4), topic, difficulty, needed);
      lastBatch = batch;

      let askedAboutExam = 0;
      for (const q of batch) {
        if (!allowMeta && isAboutTheExam(q.question, plan?.exam)) {
          askedAboutExam++;
          continue; // an exam-facts question, not a practice question
        }
        const key = normalize(q.question);
        if (seen.has(key)) continue; // exact repeat
        seen.add(key);
        collected.push(q);
      }

      hint =
        askedAboutExam > 0
          ? "\nIMPORTANT: your previous answer included questions ABOUT the exam itself. Write only problem-solving practice questions.\n"
          : "";
    } catch (error) {
      // The AI sometimes replies in the wrong format, so ask again
      lastError = error;
      console.warn(`Question generation attempt ${attempt + 1} failed:`, error);
    }
  }

  if (collected.length > 0) return collected.slice(0, count);
  // A repeated question is better than stopping the quiz
  if (lastBatch.length > 0) return lastBatch.slice(0, count);
  throw lastError instanceof Error ? lastError : new Error("Question generation failed");
}

/**
 * On-demand single question verification (user-triggered only)
 */
export async function verifySingleQuestionDispute(params: {
  question: string;
  options: string[];
  currentCorrectAnswer: number;
  userSelectedAnswer?: number;
  explanation?: string;
}): Promise<{
  verifiedCorrectAnswer: number;
  changed: boolean;
  confidence: number;
  verificationExplanation: string;
}> {
  const prompt = `
You are an impartial Senior Academic Arbitrator. A student has requested verification of this question:

Question: "${params.question}"
Options:
0 (A): "${params.options[0]}"
1 (B): "${params.options[1]}"
2 (C): "${params.options[2]}"
3 (D): "${params.options[3]}"

Current Official Answer Index: ${params.currentCorrectAnswer}
Current Explanation: "${params.explanation || ""}"

Return ONLY valid JSON:
{
  "verifiedCorrectAnswer": 0,
  "confidence": 99,
  "verificationExplanation": "Detailed step-by-step verification proving which option is correct."
}
`;

  const rawText = await callLLMJson(prompt, 0.1);
  const parsed = extractJsonObject(rawText);

  const verifiedIdx =
    Number.isInteger(Number(parsed.verifiedCorrectAnswer)) &&
    Number(parsed.verifiedCorrectAnswer) >= 0 &&
    Number(parsed.verifiedCorrectAnswer) <= 3
      ? Number(parsed.verifiedCorrectAnswer)
      : params.currentCorrectAnswer;

  return {
    verifiedCorrectAnswer: verifiedIdx,
    changed: verifiedIdx !== params.currentCorrectAnswer,
    confidence: Number(parsed.confidence) || 98,
    verificationExplanation:
      String(parsed.verificationExplanation) ||
      params.explanation ||
      "Verified against authoritative academic sources.",
  };
}

/**
 * AI-Generated Personalized Post-Quiz Feedback Paragraph
 */
export async function generatePersonalizedFeedback(params: {
  topic: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  averageTimePerQuestion: number;
  weakAreas: string[];
  strongAreas: string[];
  highestDifficultyReached: Difficulty;
}): Promise<string> {
  const prompt = `
You are an encouraging, sharp academic mentor for a B.Tech CSE student.
Write a concise, personalized 3-4 sentence diagnostic feedback paragraph based on this quiz attempt:
- Topic: ${params.topic}
- Score: ${params.score}% (${params.correctCount}/${params.totalQuestions})
- Average time per question: ${params.averageTimePerQuestion} seconds
- Highest difficulty reached: ${params.highestDifficultyReached}
- Strong areas: ${params.strongAreas.join(", ") || "None clearly isolated yet"}
- Weak areas: ${params.weakAreas.join(", ") || "General conceptual depth"}

Diagnose their specific weak spots, comment briefly on their pacing/time management, and recommend the exact next 1-2 concepts they should study.
Return ONLY valid JSON:
{
  "feedback": "Your concise personalized paragraph here."
}
`;

  try {
    const raw = await callLLMJson(prompt, 0.5);
    const parsed = extractJsonObject(raw);
    if (parsed?.feedback && typeof parsed.feedback === "string") {
      return parsed.feedback.trim();
    }
  } catch (err) {
    console.warn("AI feedback fallback used:", err);
  }

  return `You scored ${params.score}% on ${params.topic} at an average pace of ${params.averageTimePerQuestion}s per question, reaching the ${params.highestDifficultyReached.toUpperCase()} tier. ${
    params.weakAreas.length > 0
      ? `Your primary weak spots are ${params.weakAreas.join(", ")}—focus your next revision session there before attempting Hard/Expert drills.`
      : `Your foundation is solid; challenge yourself with timed Hard-to-Expert quizzes to sharpen exam speed.`
  }`;
}

/**
 * AI 7-Day Personalized Study Plan Generator
 */
export async function generateSevenDayStudyPlan(params: {
  studentName: string;
  targetExam: string;
  overallAccuracy: number;
  weakTopics: string[];
  strongTopics: string[];
  recentTopics: string[];
}): Promise<{ summary: string; days: StudyPlanDay[] }> {
  const focusList =
    params.weakTopics.length > 0
      ? params.weakTopics
      : params.recentTopics.length > 0
      ? params.recentTopics
      : ["Data Structures & Algorithms", "Operating Systems", "DBMS", "Computer Networks"];

  const prompt = `
Create a personalized 7-Day Study Plan for a student named ${params.studentName}.
Target Goal / Exam: ${params.targetExam}
Current Overall Accuracy: ${params.overallAccuracy}%
Weak Topics (Highest Priority): ${focusList.join(", ")}
Strong Topics (Light Maintenance): ${params.strongTopics.join(", ") || "Building baseline"}

Rules:
- Return exactly 7 days (day 1 through day 7).
- Days 1-4 should intensely target weak topics with spaced repetition.
- Day 5-6 should mix medium/hard problem solving and timed quizzes.
- Day 7 should be a full mock test + revision review.
- Keep each day practical (45-90 minutes).
- Return ONLY valid JSON in this format:
{
  "summary": "2-sentence overview of the 7-day strategy.",
  "days": [
    {
      "day": 1,
      "title": "Short Day Title",
      "focusTopics": ["Topic 1", "Topic 2"],
      "tasks": ["Task 1", "Task 2", "Task 3"],
      "practiceQuizTopic": "Exact topic name for a practice quiz",
      "estimatedMinutes": 60
    }
  ]
}
`;

  try {
    const raw = await callLLMJson(prompt, 0.5);
    const parsed = extractJsonObject(raw);
    if (Array.isArray(parsed.days) && parsed.days.length === 7) {
      return {
        summary: String(parsed.summary || "Personalized 7-day adaptive mastery plan."),
        days: parsed.days.map((d: any, i: number) => ({
          day: Number(d.day) || i + 1,
          title: String(d.title || `Day ${i + 1} Study Focus`),
          focusTopics: Array.isArray(d.focusTopics) ? d.focusTopics.map(String) : [focusList[i % focusList.length]],
          tasks: Array.isArray(d.tasks) ? d.tasks.map(String) : ["Review notes and take a 10-question adaptive quiz."],
          practiceQuizTopic: String(d.practiceQuizTopic || focusList[i % focusList.length]),
          estimatedMinutes: Number(d.estimatedMinutes) || 60,
          completed: false,
        })),
      };
    }
  } catch (err) {
    console.warn("Study plan fallback used:", err);
  }

  // Deterministic fallback 7-day plan if APIs are temporarily busy
  const days: StudyPlanDay[] = Array.from({ length: 7 }, (_, i) => {
    const t = focusList[i % focusList.length];
    return {
      day: i + 1,
      title:
        i < 4
          ? `Deep-Dive & Mistake Repair: ${t}`
          : i < 6
          ? `Timed Problem Solving: ${t}`
          : "Full Mock Assessment & Spaced Repetition",
      focusTopics: [t],
      tasks: [
        `Review core concepts and formulas for ${t} (25 mins)`,
        `Complete overdue Smart Revision flashcards in your deck (15 mins)`,
        `Take a 10-question timed Adaptive Quiz on ${t} targeting Hard/Expert tier (20 mins)`,
      ],
      practiceQuizTopic: t,
      estimatedMinutes: 60,
      completed: false,
    };
  });

  return {
    summary: `This 7-day plan targets your highest-impact weak areas (${focusList
      .slice(0, 3)
      .join(", ")}) using spaced repetition and timed ${params.targetExam} drills.`,
    days,
  };
}
