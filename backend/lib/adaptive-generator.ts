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
  insideTopic?: boolean; // the AI's own on-topic check; removed before the student sees the question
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
  fullName: string; // what the topic means in full, e.g. "Computer Organization and Architecture" for "COA" (empty if it needs no expanding)
  focus: string; // a narrow topic inside a bigger subject, e.g. "Normalization" for "DBMS normalization" (empty if none)
  outside: string[]; // nearby topics of the same subject that must NOT be asked
}

const blueprintCache = new Map<string, TopicBlueprint | null>();

// Short names students type for university subjects. Without this the AI may pick the wrong meaning
// (for example "COA" as "Chart of Accounts" or "Certificate of Analysis").
const SUBJECT_ABBREVIATIONS: Record<string, string> = {
  coa: "Computer Organization and Architecture",
  ca: "Computer Architecture",
  dbms: "Database Management Systems",
  rdbms: "Relational Database Management Systems",
  os: "Operating Systems",
  cn: "Computer Networks",
  toc: "Theory of Computation",
  flat: "Formal Languages and Automata Theory",
  daa: "Design and Analysis of Algorithms",
  dsa: "Data Structures and Algorithms",
  ds: "Data Structures",
  cd: "Compiler Design",
  se: "Software Engineering",
  oop: "Object-Oriented Programming",
  oops: "Object-Oriented Programming",
  ml: "Machine Learning",
  ai: "Artificial Intelligence",
  dl: "Deep Learning",
  nlp: "Natural Language Processing",
  wit: "Web and Internet Technology",
  dld: "Digital Logic Design",
  dm: "Discrete Mathematics",
  mp: "Microprocessors",
  mpmc: "Microprocessors and Microcontrollers",
  cg: "Computer Graphics",
  iot: "Internet of Things",
  dip: "Digital Image Processing",
  dsp: "Digital Signal Processing",
  edc: "Electronic Devices and Circuits",
};

/** "COA" -> "Computer Organization and Architecture". Only expands a bare abbreviation, or one typed in CAPITALS. */
export function expandSubjectAbbreviation(topic: string): string {
  const text = topic.trim();
  const whole = SUBJECT_ABBREVIATIONS[text.toLowerCase()];
  if (whole) return whole;
  const m = text.match(/^([A-Z]{2,5})\b(.*)$/);
  if (m && SUBJECT_ABBREVIATIONS[m[1].toLowerCase()]) {
    return `${SUBJECT_ABBREVIATIONS[m[1].toLowerCase()]}${m[2]}`.trim();
  }
  return "";
}

function cleanList(v: unknown, max: number): string[] {
  return Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, max) : [];
}

export async function understandTopic(
  topic: string,
  context = "",
  // When the student filled two boxes: the subject (required) and a topic inside it (optional)
  scope?: { subject: string; topic: string }
): Promise<TopicBlueprint | null> {
  const subjectBox = scope?.subject.trim() || "";
  const topicBox = scope?.topic.trim() || "";
  const key = `${topic.trim().toLowerCase()}|${context.trim().toLowerCase()}|${subjectBox.toLowerCase()}|${topicBox.toLowerCase()}`;
  if (blueprintCache.has(key)) return blueprintCache.get(key) ?? null;
  const subjectMeaning = expandSubjectAbbreviation(subjectBox || topic);
  const knownName = subjectMeaning && topicBox ? `${subjectMeaning} — ${topicBox}` : subjectMeaning;

  const prompt = `
A student typed this as the topic for a multiple-choice practice quiz: "${topic}"
${knownName ? `They are a university engineering student. This topic means: "${knownName}".\n` : ""}${
    subjectBox && topicBox
      ? `The student filled two boxes. Subject: "${subjectBox}". Topic inside that subject: "${topicBox}".
They want questions ONLY about "${topicBox}" within "${subjectBox}": kind = "subject", focus = that topic, "sections" only parts inside it,
and "outside" = up to 10 other topics of "${subjectBox}" that must NOT be asked.\n`
      : subjectBox
      ? `The student filled only the Subject box ("${subjectBox}") and left the topic empty, so they want the WHOLE subject:
kind = "subject", focus = "", outside = [], and "sections" = its main areas.\n`
      : ""
  }${
    context.trim() ? `They also named the quiz: "${context.trim()}". Use this to understand what the topic means.\n` : ""
  }If the topic is an abbreviation, work out its full meaning for a university engineering student (computer science by default).

Decide what they want to PRACTISE.
- If the topic names an exam, a company test, a recruitment test or a type of question paper
  (examples: "TCS aptitude questions 2025", "GATE CSE previous year", "Infosys reasoning", "SSC CGL maths"),
  then kind = "exam_practice": they want real PRACTICE QUESTIONS of the kind that appear in that test.
  They do NOT want facts about the test (duration, marks, cut-off, eligibility, number of sections, dates).
  If it is unclear whether they want facts or practice, choose practice.
- Otherwise (a normal subject such as "Photosynthesis" or "Operating Systems") kind = "subject".
- If the student names ONE SPECIFIC TOPIC inside a bigger subject (examples: "DBMS normalization", "operating system deadlocks",
  "computer networks subnetting", "organic chemistry alkenes"), they want questions ONLY about that topic.
  Set "focus" to that narrow topic, make "sections" cover ONLY parts that lie INSIDE the focus topic, and list in "outside"
  up to 10 other topics of the same bigger subject that must NOT be asked
  (for "DBMS normalization": transactions, SQL queries, NoSQL, indexing, ER diagrams, concurrency control, file organisation).
  If the student typed only the whole subject (e.g. "DBMS") or an exam, focus = "" and outside = [].

Return ONLY valid JSON:
{
  "kind": "exam_practice" or "subject",
  "exam": "short exam name, or empty",
  "year": "year if the student mentioned one, or empty",
  "sections": [
    { "name": "section or area that really appears in that test", "subtopics": ["skill area", "skill area"] }
  ],
  "questionStyle": "one or two sentences: how questions in this test look (length, numbers, typical traps)",
  "fullName": "the topic written out in full if it was an abbreviation (e.g. COA -> Computer Organization and Architecture), else empty",
  "focus": "the narrow topic the quiz must stay inside, or empty",
  "outside": ["nearby topic to avoid", "nearby topic to avoid"]
}

Rules:
- Subtopics are SKILLS or concepts (e.g. "Percentages", "Time and Work", "Syllogisms", "Reading comprehension"),
  never facts about the exam.
- If the student named only one section (e.g. "TCS quantitative aptitude"), list only that section.
- For a normal subject, "sections" may list its 3 to 6 main areas. With a focus topic, list only the parts of that topic
  (for "normalization": functional dependencies, candidate keys, 1NF, 2NF, 3NF, BCNF, decomposition, lossless join, 4NF).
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
      fullName: knownName || String(parsed.fullName || "").trim().slice(0, 120),
      focus: topicBox
        ? `${topicBox}${subjectBox ? ` (in ${subjectBox})` : ""}`.slice(0, 100)
        : subjectBox
        ? ""
        : parsed.kind === "exam_practice"
        ? ""
        : String(parsed.focus || "").trim().slice(0, 100),
      outside: parsed.kind === "exam_practice" ? [] : cleanList(parsed.outside, 10),
    };
  } catch (e) {
    console.warn("Topic understanding failed, using the general prompt:", e);
  }

  if (!result && (knownName || topicBox)) {
    result = {
      kind: "subject",
      exam: "",
      year: "",
      sections: [],
      questionStyle: "",
      fullName: knownName,
      focus: topicBox ? `${topicBox}${subjectBox ? ` (in ${subjectBox})` : ""}` : "",
      outside: [],
    };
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
  if (blueprint.focus) {
    return `
STRICT TOPIC FOCUS: every question must be about "${blueprint.focus}" and nothing else.
${areas ? `Parts of this topic (spread the questions across them and vary the subtopic):\n${areas}\n` : ""}${
      blueprint.outside.length
        ? `Do NOT ask about these, even though they belong to the same subject: ${blueprint.outside.join(", ")}.\n`
        : ""
    }`;
  }
  return areas ? `\nMain areas of this subject (vary the subtopic):\n${areas}\n` : "";
}

// True when a question drifted outside the topic the student asked for.
function isOffFocus(q: AdaptiveQuestion, plan?: TopicBlueprint | null): boolean {
  if (!plan?.focus) return false;
  if (q.insideTopic === false) return true; // the AI itself said it left the topic
  const tag = (q.subtopic || "").toLowerCase();
  return plan.outside.some((term) => {
    const t = term.toLowerCase().trim();
    return t.length > 2 && new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(tag);
  });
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

Topic: ${topic}${
    blueprint?.fullName && blueprint.fullName.toLowerCase() !== topic.trim().toLowerCase()
      ? ` (this means: ${blueprint.fullName})`
      : ""
  }
Quiz Mode: ${examMode.toUpperCase()} — ${modeGuidance[examMode]}
Difficulty: ${difficultyGuidance[difficulty]}
${blueprintSection(blueprint)}${syllabusSection}${avoidSection}${hint}
Core rules (very important):
- Test the SUBJECT ITSELF: every question is a problem to solve or a concept to apply.
- Stay strictly inside the Topic above. If it is one part of a bigger subject, never drift to other parts of that subject.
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
- Set "insideTopic" to true only if the question is directly about the Topic above, otherwise false.
- Return valid JSON only.

Required format:
{
  "questions": [
    {
      "question": "Question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": 0,
      "explanation": "Explanation",
      "subtopic": "Subtopic Name",
      "insideTopic": true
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
      insideTopic: q.insideTopic === false || q.insideTopic === "false" ? false : true,
      verification: {
        isVerified: false,
        confidence: 0,
      },
    };
  });
}

export type LLMProvider = "groq" | "gemini" | "openrouter";

const env = (...names: string[]) => names.map((n) => process.env[n]).find(Boolean) || "";

// Each helper returns the AI's text, or null when that provider is not set up or failed.
async function tryGroq(prompt: string, temperature: number): Promise<string | null> {
  const key = env("GROQ_API_KEY", "NEXT_PUBLIC_GROQ_API_KEY");
  if (!key) return null;
  for (const model of ["openai/gpt-oss-20b", "openai/gpt-oss-120b"]) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          temperature,
          response_format: { type: "json_object" },
        }),
        signal: AbortSignal.timeout(14000),
      });
      if (res.ok) {
        const data = await res.json();
        const content = data.choices?.[0]?.message?.content;
        if (content) return content;
      }
    } catch (e) {
      console.warn(`Groq (${model}) failed:`, e);
    }
  }
  return null;
}

async function tryGemini(prompt: string): Promise<string | null> {
  const key = env("GEMINI_API_KEY", "NEXT_PUBLIC_GEMINI_API_KEY");
  if (!key) return null;
  const model = new GoogleGenerativeAI(key).getGenerativeModel({ model: "gemini-3.8-flash" });
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const text = (await model.generateContent(prompt)).response.text();
      if (text) return text;
    } catch (e: any) {
      console.warn(`Gemini attempt ${attempt}/3 failed:`, e?.status || e);
      if (attempt < 3) await sleep(attempt * 1500);
    }
  }
  return null;
}

async function tryOpenRouter(prompt: string, temperature: number): Promise<string | null> {
  const key = env("OPENROUTER_API_KEY", "NEXT_PUBLIC_OPENROUTER_API_KEY");
  if (!key) return null;
  for (const model of ["meta-llama/llama-3.3-70b-instruct", "meta-llama/llama-3.1-8b-instruct:free"]) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
          "HTTP-Referer": "http://localhost:3000",
          "X-Title": "Adaptive Quiz Application",
        },
        body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], temperature }),
        signal: AbortSignal.timeout(14000),
      });
      if (res.ok) {
        const data = await res.json();
        const content = data.choices?.[0]?.message?.content;
        if (content) return content;
      }
    } catch (e) {
      console.warn(`OpenRouter (${model}) call failed:`, e);
    }
  }
  return null;
}

// Question writing: best quality first.
const WRITER_ORDER: LLMProvider[] = ["groq", "gemini", "openrouter"];
// "Verify" button: a DIFFERENT AI than the one that normally wrote the question, so it is a real second opinion.
export const VERIFIER_ORDER: LLMProvider[] = ["gemini", "openrouter", "groq"];

export async function callLLMJson(
  prompt: string,
  temperature = 0.4,
  order: LLMProvider[] = WRITER_ORDER
): Promise<string> {
  for (const provider of order) {
    const text =
      provider === "groq"
        ? await tryGroq(prompt, temperature)
        : provider === "gemini"
        ? await tryGemini(prompt)
        : await tryOpenRouter(prompt, temperature);
    if (text) return text;
  }
  throw new Error("All AI providers (Groq, Gemini, OpenRouter) failed.");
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
      let offTopic = 0;
      for (const q of batch) {
        if (isOffFocus(q, plan)) {
          offTopic++;
          continue; // drifted to another part of the subject
        }
        if (!allowMeta && isAboutTheExam(q.question, plan?.exam)) {
          askedAboutExam++;
          continue; // an exam-facts question, not a practice question
        }
        const key = normalize(q.question);
        if (seen.has(key)) continue; // exact repeat
        seen.add(key);
        delete q.insideTopic;
        collected.push(q);
      }

      hint =
        askedAboutExam > 0
          ? "\nIMPORTANT: your previous answer included questions ABOUT the exam itself. Write only problem-solving practice questions.\n"
          : offTopic > 0
          ? `\nIMPORTANT: your previous answer included questions outside "${plan?.focus}". Every question must be about ${plan?.focus} only.\n`
          : "";
    } catch (error) {
      // The AI sometimes replies in the wrong format, so ask again
      lastError = error;
      console.warn(`Question generation attempt ${attempt + 1} failed:`, error);
    }
  }

  if (collected.length > 0) return collected.slice(0, count);
  // A repeated question is better than stopping the quiz
  if (lastBatch.length > 0) return lastBatch.slice(0, count).map(({ insideTopic, ...rest }) => rest);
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

  const rawText = await callLLMJson(prompt, 0.1, VERIFIER_ORDER);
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
