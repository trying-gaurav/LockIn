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
  ans: string;
  options?: string[];
  chapter?: string;
  numericTolerance?: number;
  isDropped?: boolean;
}

export interface PaperQuestionPublic {
  n: number;
  section: string;
  type: PaperQuestionType;
  img: string;
  options?: string[];
  chapter?: string;
}

export interface PaperSubjectFileRaw {
  subject: "Physics" | "Chemistry" | "Mathematics";
  questions: PaperQuestionRaw[];
}

export interface PaperSubjectFilePublic {
  subject: "Physics" | "Chemistry" | "Mathematics";
  questions: PaperQuestionPublic[];
}

export interface R2ObjectLike {
  text(): Promise<string>;
  json<T = unknown>(): Promise<T>;
  body?: ReadableStream<Uint8Array> | null;
}

export interface R2ListedObject {
  key: string;
}

export interface R2ListResult {
  objects: R2ListedObject[];
  truncated: boolean;
  cursor?: string;
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectLike | null>;
  list?(options?: { prefix?: string; cursor?: string; limit?: number }): Promise<R2ListResult>;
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
  if (s === "phy" || s === "physics" || s.startsWith("phys")) return "Physics";
  if (s === "chem" || s === "chemistry" || s.startsWith("chem")) return "Chemistry";
  return "Mathematics";
}

function normalizeQuestionType(raw: unknown): PaperQuestionType {
  const s = String(raw ?? "").trim().toLowerCase();
  if (
    s === "num" ||
    s === "numeric" ||
    s === "numerical" ||
    s === "integer" ||
    s === "int" ||
    s === "nat" ||
    s === "sa" ||
    s === "subjective"
  ) {
    return "num";
  }
  if (
    s === "multi" ||
    s === "msq" ||
    s === "multiple" ||
    s === "multi-correct" ||
    s === "multiple_correct"
  ) {
    return "multi";
  }
  return "mcq";
}

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

function hasQuestionLikeField(obj: Record<string, unknown>): boolean {
  return (
    "img" in obj ||
    "image" in obj ||
    "imageUrl" in obj ||
    "image_url" in obj ||
    "file" in obj ||
    "filename" in obj ||
    "path" in obj ||
    "src" in obj ||
    "ans" in obj ||
    "answer" in obj ||
    "correct" in obj ||
    "correctAnswer" in obj ||
    "question" in obj
  );
}

function normalizeRawAnswer(rawAns: unknown): string {
  if (Array.isArray(rawAns)) {
    return rawAns
      .map((item) => String(item ?? "").trim())
      .filter(Boolean)
      .join(",");
  }
  if (rawAns === null || rawAns === undefined) return "";
  return String(rawAns).trim();
}

function extractSingleOptionValue(opt: unknown): string {
  if (typeof opt === "string") return opt.trim();
  if (typeof opt === "number" && Number.isFinite(opt)) return String(opt);
  if (isPlainRecord(opt)) {
    const val =
      opt.text ??
      opt.img ??
      opt.image ??
      opt.imageUrl ??
      opt.image_url ??
      opt.file ??
      opt.path ??
      opt.src ??
      opt.value ??
      opt.label ??
      "";
    if (typeof val === "string") return val.trim();
    if (typeof val === "number" && Number.isFinite(val)) return String(val);
  }
  return "";
}

function normalizeRawOptions(item: Record<string, unknown>): string[] | undefined {
  const listSource =
    item.options ??
    item.opts ??
    item.choices ??
    item.alternatives ??
    item.option_list ??
    item.optionList ??
    item.option_images ??
    item.optionImages ??
    item.opt_images ??
    item.optImages ??
    item.opt_imgs ??
    item.optionImgs ??
    item.option_texts ??
    item.optionTexts ??
    item.opt_texts ??
    item.optTexts;

  if (Array.isArray(listSource)) {
    const cleaned = listSource.map(extractSingleOptionValue);
    if (cleaned.length > 0 && cleaned.some(Boolean)) {
      return cleaned.slice(0, 6);
    }
  } else if (isPlainRecord(listSource)) {
    const keys = [
      ["A", "a", "1", "optA", "opt_a", "optionA", "option_a", "option1", "option_1"],
      ["B", "b", "2", "optB", "opt_b", "optionB", "option_b", "option2", "option_2"],
      ["C", "c", "3", "optC", "opt_c", "optionC", "option_c", "option3", "option_3"],
      ["D", "d", "4", "optD", "opt_d", "optionD", "option_d", "option4", "option_4"],
    ];
    const mapped: string[] = [];
    for (const group of keys) {
      let found = "";
      for (const k of group) {
        if (k in listSource) {
          found = extractSingleOptionValue(listSource[k]);
          if (found) break;
        }
      }
      if (found) mapped.push(found);
    }
    if (mapped.length > 0) return mapped;
  }

  // Flat keys: optionA..optionD, optA..optD, opt_a..opt_d, option_a..option_d, option_1..option_4, A..D
  const flatGroups = [
    ["optionA", "optA", "opt_a", "option_a", "option_1", "option1", "opt1", "opt_1", "A", "a"],
    ["optionB", "optB", "opt_b", "option_b", "option_2", "option2", "opt2", "opt_2", "B", "b"],
    ["optionC", "optC", "opt_c", "option_c", "option_3", "option3", "opt3", "opt_3", "C", "c"],
    ["optionD", "optD", "opt_d", "option_d", "option_4", "option4", "opt4", "opt_4", "D", "d"],
  ];
  const flat: string[] = [];
  for (const group of flatGroups) {
    let found = "";
    for (const k of group) {
      if (k in item) {
        found = extractSingleOptionValue(item[k]);
        if (found) break;
      }
    }
    if (found) flat.push(found);
  }
  if (flat.length >= 2) return flat;

  return undefined;
}

function normalizeRawQuestion(
  item: unknown,
  fallbackIndex: number,
  fallbackSection?: string
): PaperQuestionRaw | null {
  if (!isPlainRecord(item)) return null;

  const rawNum =
    item.n ??
    item.qno ??
    item.q_no ??
    item.qNo ??
    item.questionNumber ??
    item.question_number ??
    item.number ??
    item.num;
  const parsedNum = Number(rawNum);
  const n =
    Number.isFinite(parsedNum) && parsedNum > 0
      ? Math.round(parsedNum)
      : fallbackIndex + 1;

  const options = normalizeRawOptions(item);

  const ans = normalizeRawAnswer(
    item.ans ??
      item.answer ??
      item.correct ??
      item.correctAnswer ??
      item.correct_answer ??
      item.key
  );

  const rawTypeField =
    item.type ?? item.kind ?? item.questionType ?? item.question_type;
  const qType: PaperQuestionType =
    rawTypeField !== undefined && rawTypeField !== null && String(rawTypeField).trim() !== ""
      ? normalizeQuestionType(rawTypeField)
      : !options && /^-?\d+(?:\.\d+)?$/.test(ans)
      ? "num"
      : "mcq";

  const rawImg =
    item.img ??
    item.image ??
    item.imageUrl ??
    item.image_url ??
    item.imagePath ??
    item.image_path ??
    item.file ??
    item.filename ??
    item.path ??
    item.src ??
    "";
  const img = typeof rawImg === "string" ? rawImg.trim() : "";

  const rawSec = item.section ?? item.sec ?? fallbackSection;
  const section =
    typeof rawSec === "string" && rawSec.trim()
      ? rawSec.trim()
      : qType === "num"
      ? "B"
      : "A";

  const rawChapter = item.chapter ?? item.topic;
  const chapter =
    typeof rawChapter === "string" && rawChapter.trim()
      ? rawChapter.trim()
      : undefined;

  const rawTol = item.numericTolerance ?? item.tolerance;
  const numericTolerance =
    typeof rawTol === "number" && Number.isFinite(rawTol) ? rawTol : undefined;

  const isDropped = Boolean(
    item.isDropped ?? item.dropped ?? item.isBonus ?? false
  );

  const normalized: PaperQuestionRaw = { n, section, type: qType, img, ans };
  if (options && options.length > 0) normalized.options = options;
  if (chapter) normalized.chapter = chapter;
  if (numericTolerance !== undefined) normalized.numericTolerance = numericTolerance;
  if (isDropped) normalized.isDropped = true;
  return normalized;
}

export function extractRawQuestions(
  raw: unknown,
  partHint?: PaperPart
): PaperQuestionRaw[] {
  const out: PaperQuestionRaw[] = [];
  const pushList = (list: unknown[], fallbackSection?: string) => {
    for (let i = 0; i < list.length; i++) {
      const q = normalizeRawQuestion(list[i], out.length, fallbackSection);
      if (q) out.push(q);
    }
  };

  if (Array.isArray(raw)) {
    pushList(raw);
    return out;
  }

  if (!isPlainRecord(raw)) return out;

  const directKeys = [
    "questions",
    "items",
    "qs",
    "question_list",
    "questionList",
    "data",
    "paper",
    "results",
    ...(partHint && partHint !== "meta" ? [partHint] : []),
  ];

  for (const key of directKeys) {
    const val = raw[key];
    if (Array.isArray(val)) {
      pushList(val);
      if (out.length > 0) return out;
    }
  }

  // Nested container objects (e.g. { data: { questions: [...] } } or { sections: { A: [...], B: [...] } })
  for (const key of ["sections", "data", "paper"]) {
    const container = raw[key];
    if (!isPlainRecord(container)) continue;

    if (Array.isArray(container.questions)) {
      pushList(container.questions);
      if (out.length > 0) return out;
    }
    if (Array.isArray(container.items)) {
      pushList(container.items);
      if (out.length > 0) return out;
    }

    for (const [subKey, subVal] of Object.entries(container)) {
      if (Array.isArray(subVal)) {
        pushList(subVal, subKey);
      }
    }
    if (out.length > 0) return out;
  }

  // Numbered question map (e.g. { "1": {...}, "2": {...} } or { "q1": {...} })
  const numberedEntries = Object.entries(raw).filter(
    ([k, v]) => /^(q_?)?\d+$/i.test(k) && isPlainRecord(v) && hasQuestionLikeField(v)
  );
  if (numberedEntries.length > 0) {
    numberedEntries.sort((a, b) => {
      const na = Number(a[0].replace(/^q_?/i, ""));
      const nb = Number(b[0].replace(/^q_?/i, ""));
      return na - nb;
    });
    for (let i = 0; i < numberedEntries.length; i++) {
      const [k, v] = numberedEntries[i];
      const rec = v as Record<string, unknown>;
      const fallbackN = Number(k.replace(/^q_?/i, ""));
      const q = normalizeRawQuestion(
        rec.n === undefined && Number.isFinite(fallbackN)
          ? { ...rec, n: fallbackN }
          : rec,
        i
      );
      if (q) out.push(q);
    }
  }

  return out;
}

export function normalizeSubjectFileRaw(
  raw: unknown,
  partHint?: PaperPart
): PaperSubjectFileRaw {
  const rawSubject =
    isPlainRecord(raw) && typeof raw.subject === "string"
      ? raw.subject
      : isPlainRecord(raw) && typeof raw.name === "string"
      ? raw.name
      : partHint && partHint !== "meta"
      ? partHint
      : undefined;

  return {
    subject: normalizeSubjectName(rawSubject),
    questions: extractRawQuestions(raw, partHint),
  };
}

export function inspectSafeTopLevelKeys(raw: unknown): string[] {
  if (Array.isArray(raw)) return ["<array>"];
  if (!isPlainRecord(raw)) return [`<${typeof raw}>`];
  return Object.keys(raw).slice(0, 12);
}

export function stripAnswersFromSubject(
  raw: unknown,
  partHint?: PaperPart
): PaperSubjectFilePublic {
  const normalized = normalizeSubjectFileRaw(raw, partHint);
  const safeQuestions: PaperQuestionPublic[] = normalized.questions.map((q) => {
    const pub: PaperQuestionPublic = {
      n: q.n,
      section: q.section,
      type: q.type,
      img: q.img,
    };
    if (Array.isArray(q.options) && q.options.length > 0) {
      pub.options = q.options;
    }
    if (typeof q.chapter === "string" && q.chapter.trim()) {
      pub.chapter = q.chapter.trim();
    }
    return pub;
  });

  return {
    subject: normalized.subject,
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

const PASS_CACHE_TTL_MS = 60_000;
const MAX_PASS_CACHE_ENTRIES = 500;
const positivePassCache = new Map<string, number>();

async function hashPassCacheKey(uid: string, token: string): Promise<string> {
  try {
    const data = new TextEncoder().encode(`${uid}\n${token}`);
    const digest = await crypto.subtle.digest("SHA-256", data);
    const bytes = new Uint8Array(digest);
    let hex = "";
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, "0");
    }
    return hex;
  } catch {
    return `${uid}:${token.length}`;
  }
}

/**
 * Verifies active paid pass entitlement server-side via Firestore REST API using
 * the user's own Firebase ID token (zero service account / Admin SDK needed).
 * Positive results are briefly cached in isolate memory (60s) keyed by SHA-256
 * of uid + token so rapid question image switches avoid redundant REST calls.
 */
async function checkFirestoreActivePass(
  uid: string,
  firebaseIdToken: string,
  env: PaperEdgeEnv
): Promise<boolean> {
  const now = Date.now();
  const cacheKey = await hashPassCacheKey(uid, firebaseIdToken);
  const cachedExpiry = positivePassCache.get(cacheKey);
  if (cachedExpiry && cachedExpiry > now) {
    return true;
  }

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

    const active =
      typeof planTier === "string" &&
      planTier !== "free_trial" &&
      typeof planExpiry === "number" &&
      Number.isFinite(planExpiry) &&
      planExpiry > now;

    if (active) {
      if (positivePassCache.has(cacheKey)) positivePassCache.delete(cacheKey);
      positivePassCache.set(cacheKey, Math.min(now + PASS_CACHE_TTL_MS, planExpiry));
      while (positivePassCache.size > MAX_PASS_CACHE_ENTRIES) {
        const oldest = positivePassCache.keys().next().value;
        if (oldest === undefined) break;
        positivePassCache.delete(oldest);
      }
    }
    return active;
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
  subjects: PaperSubjectFileRaw[],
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
    const normalizedFile = normalizeSubjectFileRaw(subjFile);
    const subj = normalizedFile.subject;
    const bucket = subjectSummary[subj];
    const qs = normalizedFile.questions;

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
