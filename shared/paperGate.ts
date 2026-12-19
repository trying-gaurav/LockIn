import { EdgeEnv, jsonResponse, verifySessionTokenEdge } from "./razorpayEdge";

export const ADMIN_EMAIL = "zerotukka@gmail.com";
export const DAILY_PAPER_RATE_LIMIT = 40;

/**
 * Strict allow-list regexes preventing path traversal or arbitrary R2 key access.
 * Allowed examples: "main/2025/22-jan-s1", "advanced/2024/paper1", "main/2010/offline-paper"
 */
export const PAPER_ID_REGEX = /^(main|advanced)\/(201\d|202[0-6])\/[a-z0-9][a-z0-9-]{0,39}$/;
export const PAPER_PART_REGEX = /^(meta|phy|chem|math)$/;

export type PaperPart = "meta" | "phy" | "chem" | "math";
export type PaperQuestionType = "mcq" | "num" | "multi";

export interface PaperMeta {
  exam: "JEE Main" | "JEE Advanced";
  year: number;
  date: string;
  shift: string;
  totalPrinted: number;
  toAttempt: number;
  marking: {
    mcq: string;
    num: string;
    multi?: string;
  };
  sections: string[];
  questionCount: number;
  free: boolean;
  isSample?: boolean;
  title?: string;
}

export interface PaperQuestionRaw {
  n: number;
  section: string;
  type: PaperQuestionType;
  img: string;
  imgs?: string[];
  ans: string | number;
  chapter?: string;
  numericTolerance?: number;
  isDropped?: boolean;
}

export interface PaperQuestionPublic {
  n: number;
  section: string;
  type: PaperQuestionType;
  img: string;
  chapter?: string;
}

export interface PaperSubjectFileRaw {
  subject?: "Physics" | "Chemistry" | "Mathematics" | string;
  questions?: PaperQuestionRaw[];
}

export type PaperSubjectFileInput = PaperSubjectFileRaw | PaperQuestionRaw[];

export interface PaperSubjectFilePublic {
  subject: "Physics" | "Chemistry" | "Mathematics";
  questions: PaperQuestionPublic[];
}

export interface R2ObjectLike {
  text(): Promise<string>;
  json<T = unknown>(): Promise<T>;
  body?: ReadableStream<Uint8Array> | null;
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectLike | null>;
}

export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface PaperEdgeEnv extends EdgeEnv {
  PAPERS?: R2BucketLike;
  PAPER_RATE_LIMIT?: KVNamespaceLike;
  RATE_LIMIT_KV?: KVNamespaceLike;
  LOCKIN_KV?: KVNamespaceLike;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_DATABASE_ID?: string;
}

export interface ParsedMarkingRule {
  correct: number;
  wrong: number;
}

export function isValidPaperId(id: unknown): id is string {
  return typeof id === "string" && PAPER_ID_REGEX.test(id);
}

export function isValidPaperPart(part: unknown): part is PaperPart {
  return typeof part === "string" && PAPER_PART_REGEX.test(part);
}

export function buildR2Key(id: string, part: PaperPart): string {
  return `${id}/${part}.json`;
}

export function parseMarkingRule(
  rule: string | undefined,
  fallbackCorrect = 4,
  fallbackWrong = -1
): ParsedMarkingRule {
  if (!rule || typeof rule !== "string") {
    return { correct: fallbackCorrect, wrong: fallbackWrong };
  }
  const match = rule.trim().match(/^\+?(\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) {
    return { correct: fallbackCorrect, wrong: fallbackWrong };
  }
  const correct = Number(match[1]);
  const wrongRaw = Number(match[2]);
  // Ensure wrong penalty is 0 or negative
  const wrong = wrongRaw > 0 ? -wrongRaw : wrongRaw;
  return { correct, wrong };
}

export function getMarkingForType(
  meta: PaperMeta,
  type: PaperQuestionType
): ParsedMarkingRule {
  if (type === "num") {
    return parseMarkingRule(meta.marking?.num, 4, -1);
  }
  if (type === "multi") {
    return parseMarkingRule(meta.marking?.multi ?? meta.marking?.mcq, 4, -2);
  }
  return parseMarkingRule(meta.marking?.mcq, 4, -1);
}

export function normalizeSubjectName(
  raw: string | undefined
): "Physics" | "Chemistry" | "Mathematics" {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "phy" || s === "physics") return "Physics";
  if (s === "chem" || s === "chemistry") return "Chemistry";
  return "Mathematics";
}

function extractSubjectAndQuestions(raw: PaperSubjectFileInput): {
  subject: "Physics" | "Chemistry" | "Mathematics";
  questions: PaperQuestionRaw[];
} {
  if (Array.isArray(raw)) {
    const firstSection = raw[0]?.section;
    return {
      subject: normalizeSubjectName(firstSection),
      questions: raw,
    };
  }

  const questions = Array.isArray(raw?.questions) ? raw.questions : [];
  const rawSubject = raw?.subject ?? questions[0]?.section;
  return {
    subject: normalizeSubjectName(rawSubject),
    questions,
  };
}

export function stripAnswersFromSubject(
  raw: PaperSubjectFileInput
): PaperSubjectFilePublic {
  const { subject, questions } = extractSubjectAndQuestions(raw);

  const safeQuestions: PaperQuestionPublic[] = questions.map((q) => {
    const pub: PaperQuestionPublic = {
      n: q.n,
      section: q.section,
      type: q.type,
      img: q.img,
    };
    if (typeof q.chapter === "string" && q.chapter.trim()) {
      pub.chapter = q.chapter.trim();
    }
    return pub;
  });

  return {
    subject,
    questions: safeQuestions,
  };
}

export function privateJsonResponse(
  data: unknown,
  status = 200,
  cacheControl = "private, max-age=3600"
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheControl,
      "CDN-Cache-Control": "no-store",
      "Cloudflare-CDN-Cache-Control": "no-store",
      Vary: "Authorization, X-Firebase-Id-Token",
    },
  });
}

function getFirestoreFieldValue(field: Record<string, unknown> | undefined): unknown {
  if (!field) return undefined;
  if (typeof field.stringValue === "string") return field.stringValue;
  if (typeof field.integerValue === "string") return Number(field.integerValue);
  if (typeof field.doubleValue === "number") return field.doubleValue;
  if (typeof field.booleanValue === "boolean") return field.booleanValue;
  if ("nullValue" in field) return null;
  return undefined;
}

/**
 * Verifies active paid pass entitlement server-side via Firestore REST API using
 * the user's own Firebase ID token (zero service account / Admin SDK needed).
 */
async function checkFirestoreActivePass(
  uid: string,
  firebaseIdToken: string,
  env: PaperEdgeEnv
): Promise<boolean> {
  const projectId =
    typeof env.FIREBASE_PROJECT_ID === "string" && env.FIREBASE_PROJECT_ID.trim()
      ? env.FIREBASE_PROJECT_ID.trim()
      : "lockin-8bafe";
  const databaseId =
    typeof env.FIREBASE_DATABASE_ID === "string" && env.FIREBASE_DATABASE_ID.trim()
      ? env.FIREBASE_DATABASE_ID.trim()
      : "(default)";

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/users/${encodeURIComponent(uid)}`;

  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${firebaseIdToken}`,
        Accept: "application/json",
      },
    });
    if (!res.ok) return false;
    const doc = (await res.json()) as {
      fields?: Record<string, Record<string, unknown>>;
    };
    const fields = doc?.fields;
    if (!fields) return false;

    const planTier = getFirestoreFieldValue(fields.planTier);
    const planExpiry = getFirestoreFieldValue(fields.planExpiry);

    return (
      typeof planTier === "string" &&
      planTier !== "free_trial" &&
      typeof planExpiry === "number" &&
      Number.isFinite(planExpiry) &&
      planExpiry > Date.now()
    );
  } catch {
    return false;
  }
}

export interface PaperAuthResult {
  allowed: boolean;
  userId: string;
  email: string;
  isAdmin: boolean;
}

/**
 * Reuses the app's existing session token (`verifySessionTokenEdge`) and Firestore
 * entitlement schema (`planTier !== "free_trial"` && `planExpiry > Date.now()`).
 * Free papers (`meta.free === true`) bypass entitlement gating before this check.
 */
export async function verifyPaidPassAccess(
  request: Request,
  env: PaperEdgeEnv
): Promise<PaperAuthResult> {
  const authHeader = request.headers.get("Authorization");
  const session = await verifySessionTokenEdge(authHeader, env);
  if (!session) {
    return { allowed: false, userId: "anon", email: "", isAdmin: false };
  }

  const normalizedEmail = session.email.trim().toLowerCase();
  if (normalizedEmail === ADMIN_EMAIL) {
    return { allowed: true, userId: session.uid, email: normalizedEmail, isAdmin: true };
  }

  // Optional session-embedded entitlement support if ever present in future
  const sessionAny = session as unknown as {
    planTier?: string;
    planExpiry?: number;
  };
  if (
    typeof sessionAny.planTier === "string" &&
    sessionAny.planTier !== "free_trial" &&
    typeof sessionAny.planExpiry === "number" &&
    sessionAny.planExpiry > Date.now()
  ) {
    return { allowed: true, userId: session.uid, email: normalizedEmail, isAdmin: false };
  }

  const firebaseIdToken = request.headers.get("X-Firebase-Id-Token")?.trim() || "";
  if (!firebaseIdToken) {
    return { allowed: false, userId: session.uid, email: normalizedEmail, isAdmin: false };
  }

  const hasPass = await checkFirestoreActivePass(session.uid, firebaseIdToken, env);
  return {
    allowed: hasPass,
    userId: session.uid,
    email: normalizedEmail,
    isAdmin: false,
  };
}

/**
 * Optional daily download guard using Cloudflare KV if bound.
 * If no KV binding exists, skips rate limiting cleanly.
 */
export async function enforceOptionalRateLimit(
  env: PaperEdgeEnv,
  userKey: string,
  limit = DAILY_PAPER_RATE_LIMIT
): Promise<Response | null> {
  const kv = env.PAPER_RATE_LIMIT ?? env.RATE_LIMIT_KV ?? env.LOCKIN_KV;
  if (!kv || typeof kv.get !== "function" || typeof kv.put !== "function") {
    return null;
  }

  try {
    const today = new Date().toISOString().slice(0, 10);
    const kvKey = `paper_dl:${userKey}:${today}`;
    const rawCount = await kv.get(kvKey);
    const current = rawCount ? Number(rawCount) : 0;
    const safeCurrent = Number.isFinite(current) && current >= 0 ? current : 0;
    if (safeCurrent >= limit) {
      return jsonResponse({ error: "rate_limited", limit }, 429);
    }
    await kv.put(kvKey, String(safeCurrent + 1), { expirationTtl: 60 * 60 * 26 });
    return null;
  } catch {
    return null;
  }
}

export interface IncomingAnswerItem {
  selected?: string[];
  value?: string;
}

export interface ScoredQuestionResult {
  n: number;
  subject: "Physics" | "Chemistry" | "Mathematics";
  section: string;
  type: PaperQuestionType;
  chapter?: string;
  status: "correct" | "incorrect" | "unattempted";
  marks: number;
  maxMarks: number;
  userAnswer: string;
  correctAnswer: string;
  isBonus?: boolean;
}

export interface ScoredPaperPayload {
  id: string;
  exam: "JEE Main" | "JEE Advanced";
  year: number;
  date: string;
  shift: string;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  totalScore: number;
  maxScore: number;
  accuracyPercent: number;
  subjectSummary: Record<
    "Physics" | "Chemistry" | "Mathematics",
    { count: number; correct: number; score: number; max: number }
  >;
  results: ScoredQuestionResult[];
}

function normalizeMultiAnswer(val: string): string {
  return Array.from(
    new Set(
      val
        .split(/[,\s]+/)
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-D]$/.test(s))
    )
  )
    .sort()
    .join(",");
}

export function buildQuestionKey(subject: string, n: number): string {
  const canonical = normalizeSubjectName(subject);
  const prefix =
    canonical === "Physics"
      ? "phy"
      : canonical === "Chemistry"
      ? "chem"
      : "math";
  return `${prefix}-${n}`;
}

export function scorePaperResponses(
  id: string,
  meta: PaperMeta,
  subjects: PaperSubjectFileInput[],
  responses: Record<string, IncomingAnswerItem | string | undefined>
): ScoredPaperPayload {
  let correctCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;
  let totalScore = 0;
  let maxScore = 0;

  const subjectSummary: ScoredPaperPayload["subjectSummary"] = {
    Physics: { count: 0, correct: 0, score: 0, max: 0 },
    Chemistry: { count: 0, correct: 0, score: 0, max: 0 },
    Mathematics: { count: 0, correct: 0, score: 0, max: 0 },
  };

  const results: ScoredQuestionResult[] = [];

  for (const subjFile of subjects) {
    const { subject: subj, questions: qs } = extractSubjectAndQuestions(subjFile);
    const bucket = subjectSummary[subj];

    for (const q of qs) {
      const rule = getMarkingForType(meta, q.type);
      const qKey = buildQuestionKey(subj, q.n);
      // Accept keyed by "phy-1" or bare question number "1"
      const rawResp = responses[qKey] ?? responses[String(q.n)];

      let userAnswerText = "";
      if (typeof rawResp === "string") {
        userAnswerText = rawResp.trim();
      } else if (rawResp && typeof rawResp === "object") {
        if (q.type === "num") {
          userAnswerText = typeof rawResp.value === "string" ? rawResp.value.trim() : "";
        } else if (Array.isArray(rawResp.selected)) {
          userAnswerText = rawResp.selected
            .map((s) => String(s).trim().toUpperCase())
            .filter(Boolean)
            .sort()
            .join(",");
        } else if (typeof rawResp.value === "string") {
          userAnswerText = rawResp.value.trim();
        }
      }

      const officialAns = String(q.ans ?? "").trim();
      let status: "correct" | "incorrect" | "unattempted" = "unattempted";
      let marks = 0;
      let isBonus = false;

      if (q.isDropped) {
        status = "correct";
        marks = rule.correct;
        isBonus = true;
      } else if (!userAnswerText) {
        status = "unattempted";
        marks = 0;
      } else if (q.type === "num") {
        const userNum = Number(userAnswerText);
        const targetNum = Number(officialAns);
        const tol = typeof q.numericTolerance === "number" ? q.numericTolerance : 0.05;
        if (Number.isFinite(userNum) && Number.isFinite(targetNum) && Math.abs(userNum - targetNum) <= tol) {
          status = "correct";
          marks = rule.correct;
        } else {
          status = "incorrect";
          marks = rule.wrong;
        }
      } else if (q.type === "multi") {
        const userNorm = normalizeMultiAnswer(userAnswerText);
        const targetNorm = normalizeMultiAnswer(officialAns);
        if (!userNorm) {
          status = "unattempted";
          marks = 0;
        } else if (userNorm === targetNorm) {
          status = "correct";
          marks = rule.correct;
        } else {
          status = "incorrect";
          marks = rule.wrong;
        }
      } else {
        const userOpt = userAnswerText.toUpperCase();
        const targetOpt = officialAns.toUpperCase();
        if (userOpt === targetOpt) {
          status = "correct";
          marks = rule.correct;
        } else {
          status = "incorrect";
          marks = rule.wrong;
        }
      }

      maxScore += rule.correct;
      totalScore += marks;
      if (bucket) {
        bucket.count += 1;
        bucket.max += rule.correct;
        bucket.score += marks;
        if (status === "correct") bucket.correct += 1;
      }

      if (status === "correct") correctCount += 1;
      else if (status === "incorrect") incorrectCount += 1;
      else unattemptedCount += 1;

      results.push({
        n: q.n,
        subject: subj,
        section: q.section,
        type: q.type,
        chapter: q.chapter,
        status,
        marks,
        maxMarks: rule.correct,
        userAnswer: userAnswerText || "Unattempted",
        correctAnswer: officialAns,
        ...(isBonus ? { isBonus: true } : {}),
      });
    }
  }

  const attempted = correctCount + incorrectCount;
  const accuracyPercent =
    attempted > 0 ? Math.round((correctCount / attempted) * 100) : 0;

  return {
    id,
    exam: meta.exam,
    year: meta.year,
    date: meta.date,
    shift: meta.shift,
    totalQuestions: results.length,
    correctCount,
    incorrectCount,
    unattemptedCount,
    totalScore,
    maxScore,
    accuracyPercent,
    subjectSummary,
    results,
  };
}
