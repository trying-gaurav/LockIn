import { ExamType, QuestionResponse, SubjectName } from "./jeeTypes";

export interface PublicManifestPaper {
  id: string;
  exam: ExamType;
  year: number;
  date: string;
  shift: string;
  free: boolean;
  available: boolean;
  questionCount?: number;
  toAttempt?: number;
}

export interface GatedSectionRule {
  count: number;
  attempt: number;
}

export type GatedSectionsMap = Partial<
  Record<"phy" | "chem" | "math", Record<string, GatedSectionRule>>
>;

export interface GatedPaperMeta {
  exam: ExamType;
  year: number;
  date: string;
  shift: string;
  totalPrinted?: number;
  toAttempt: number;
  marking: {
    mcq: string;
    num: string;
    multi?: string;
  };
  sections: string[] | GatedSectionsMap;
  questionCount: number;
  free: boolean;
  isSample?: boolean;
  title?: string;
}

export type GatedQuestionType = "mcq" | "num" | "multi";

export interface GatedQuestionPublic {
  /** Keyed as "<prefix>-<n>" (e.g. "phy-1", "chem-3", "math-5") */
  id: string;
  n: number;
  paperN?: number;
  subject: SubjectName;
  section: string;
  type: GatedQuestionType;
  img: string;
  stem?: string;
  opts?: string[];
  options?: string[];
  chapter?: string;
  marksCorrect: number;
  marksWrong: number;
}

export interface GatedSubjectPayload {
  subject: SubjectName;
  questions: Array<{
    n: number;
    paperN?: number;
    section: string;
    type: GatedQuestionType;
    stem?: string;
    opts?: string[];
    img?: string;
    options?: string[];
    chapter?: string;
  }>;
}

export interface GatedScoredQuestionResult {
  n: number;
  paperN?: number;
  subject: SubjectName;
  section: string;
  type: GatedQuestionType;
  chapter?: string;
  status: "correct" | "incorrect" | "unattempted";
  marks: number;
  maxMarks: number;
  userAnswer: string;
  correctAnswer: string;
  isBonus?: boolean;
  isDropped?: boolean;
  counted?: boolean;
  sectionAttemptLimit?: number;
}

export interface GatedScoredPaperPayload {
  id: string;
  exam: ExamType;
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
    SubjectName,
    { count: number; correct: number; score: number; max: number }
  >;
  results: GatedScoredQuestionResult[];
}

export type GatedPaperErrorCode =
  | "pass_required"
  | "not_available"
  | "invalid_request"
  | "rate_limited"
  | "storage_unconfigured"
  | "network_error";

export class GatedPaperError extends Error {
  code: GatedPaperErrorCode;
  status: number;
  constructor(code: GatedPaperErrorCode, message: string, status: number) {
    super(message);
    this.name = "GatedPaperError";
    this.code = code;
    this.status = status;
  }
}

export interface GatedAuthHeadersInput {
  authToken?: string | null;
  firebaseIdToken?: string | null;
}

let manifestCache: PublicManifestPaper[] | null = null;
let manifestPromise: Promise<PublicManifestPaper[]> | null = null;

function parseManifestArray(raw: unknown): PublicManifestPaper[] {
  const data = raw as { papers?: unknown };
  if (!Array.isArray(data?.papers)) return [];
  const valid: PublicManifestPaper[] = [];
  for (const item of data.papers) {
    if (!item || typeof item !== "object") continue;
    const p = item as Partial<PublicManifestPaper>;
    if (
      typeof p.id === "string" &&
      (p.exam === "JEE Main" || p.exam === "JEE Advanced") &&
      typeof p.year === "number" &&
      typeof p.date === "string" &&
      typeof p.shift === "string"
    ) {
      valid.push({
        id: p.id.trim(),
        exam: p.exam,
        year: p.year,
        date: p.date.trim(),
        shift: p.shift.trim(),
        free: Boolean(p.free),
        available: p.available === true,
        ...(typeof p.questionCount === "number" ? { questionCount: p.questionCount } : {}),
        ...(typeof p.toAttempt === "number" ? { toAttempt: p.toAttempt } : {}),
      });
    }
  }
  return valid;
}

/**
 * Loads live `/api/manifest` directly from R2 (`manifest.json`).
 * Cached in memory for the session; never crashes if missing, empty, or invalid.
 * Contains ONLY metadata — zero questions or answers.
 */
export async function loadPublicManifest(
  forceRefresh = false
): Promise<PublicManifestPaper[]> {
  if (manifestCache && !forceRefresh) return manifestCache;
  if (manifestPromise && !forceRefresh) return manifestPromise;

  manifestPromise = fetch("/api/manifest", { cache: "default" })
    .then(async (res) => {
      if (!res.ok) return [];
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      if (!ct.includes("application/json")) return [];
      const list = parseManifestArray(await res.json()).sort(
        (a, b) => b.year - a.year || a.id.localeCompare(b.id)
      );
      manifestCache = list;
      return list;
    })
    .catch(() => [])
    .finally(() => {
      manifestPromise = null;
    });

  return manifestPromise;
}

function normStr(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/\b0+(\d)/g, "$1")
    .replace(/\s+/g, " ");
}

/**
 * Matches an exam/year/shift selection from ShiftSlotPicker against `/manifest.json`.
 */
export function matchManifestPaper(
  manifest: PublicManifestPaper[],
  exam: ExamType,
  year: number,
  shiftCode: string,
  dateLabel?: string,
  shiftLabel?: string
): PublicManifestPaper | null {
  const codeNorm = normStr(shiftCode);
  const dateNorm = normStr(dateLabel || "").replace(String(year), "").trim();
  const shiftNorm = normStr(shiftLabel || "");

  for (const entry of manifest) {
    if (entry.exam !== exam || entry.year !== year) continue;
    const entryDate = normStr(entry.date);
    const entryShift = normStr(entry.shift);

    // Exact JEE Advanced match ("Paper 1" / "Paper 2")
    if (exam === "JEE Advanced") {
      if (
        codeNorm === entryShift ||
        shiftNorm.startsWith(entryShift) ||
        codeNorm.includes(entryShift)
      ) {
        return entry;
      }
    }

    // Exact JEE Main date + shift match (e.g. "22 Jan · Shift 1" vs date "22 Jan", shift "Shift 1")
    const combined = `${entryDate} ${entryShift}`;
    if (
      (dateNorm === entryDate && shiftNorm === entryShift) ||
      (codeNorm.includes(entryDate) && codeNorm.includes(entryShift)) ||
      codeNorm === combined
    ) {
      return entry;
    }
  }
  return null;
}

export function normalizeGatedSubjectName(subject: string): SubjectName {
  const s = String(subject || "").trim().toLowerCase();
  if (s === "phy" || s === "physics") return "Physics";
  if (s === "chem" || s === "chemistry") return "Chemistry";
  return "Mathematics";
}

export function buildGatedQuestionKey(subject: string, n: number): string {
  const canonical = normalizeGatedSubjectName(subject);
  const prefix =
    canonical === "Physics"
      ? "phy"
      : canonical === "Chemistry"
      ? "chem"
      : "math";
  return `${prefix}-${n}`;
}

export function parseClientMarkingRule(
  rule: string | undefined,
  fallbackCorrect = 4,
  fallbackWrong = -1
): { correct: number; wrong: number } {
  if (!rule) return { correct: fallbackCorrect, wrong: fallbackWrong };
  const match = rule.trim().match(/^\+?(\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return { correct: fallbackCorrect, wrong: fallbackWrong };
  const correct = Number(match[1]);
  const wrongRaw = Number(match[2]);
  return { correct, wrong: wrongRaw > 0 ? -wrongRaw : wrongRaw };
}

const STRICT_WEBP_PATH = /^[a-z0-9][a-z0-9/_-]{0,140}\.webp$/;

export function resolveGatedImageUrl(
  paperId: string | undefined,
  rawImg: string
): string {
  const trimmed = String(rawImg || "").trim();
  if (!trimmed) return "";
  if (
    /^data:image\//i.test(trimmed) ||
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith("/api/")
  ) {
    return trimmed;
  }
  if (!paperId) return trimmed;
  const cleaned = trimmed.replace(/^\/+/, "");
  if (STRICT_WEBP_PATH.test(cleaned) && !cleaned.includes("..")) {
    return `/api/paper/img?id=${encodeURIComponent(paperId)}&f=${encodeURIComponent(
      cleaned
    )}`;
  }
  return `/api/paper-image?id=${encodeURIComponent(paperId)}&file=${encodeURIComponent(
    cleaned
  )}`;
}

export function isImageOptionValue(val: string): boolean {
  const s = val.trim();
  if (!s) return false;
  return (
    /^data:image\//i.test(s) ||
    /^https?:\/\//i.test(s) ||
    s.startsWith("/api/paper/img") ||
    s.startsWith("/api/paper-image") ||
    /\.(webp|png|jpe?g|gif|svg)$/i.test(s)
  );
}

export function mapSubjectPayloadToQuestions(
  meta: GatedPaperMeta,
  payload: GatedSubjectPayload,
  paperId?: string
): GatedQuestionPublic[] {
  const canonicalSubject = normalizeGatedSubjectName(payload.subject);
  const mcqRule = parseClientMarkingRule(meta.marking?.mcq, 4, -1);
  const numRule = parseClientMarkingRule(meta.marking?.num, 4, -1);
  const multiRule = parseClientMarkingRule(
    meta.marking?.multi ?? meta.marking?.mcq,
    4,
    -2
  );

  return (Array.isArray(payload.questions) ? payload.questions : []).map((q) => {
    const rule =
      q.type === "num" ? numRule : q.type === "multi" ? multiRule : mcqRule;
    const rawStemOrImg = (q.stem || q.img || "").trim();
    const rawOptList =
      Array.isArray(q.opts) && q.opts.length > 0
        ? q.opts
        : Array.isArray(q.options) && q.options.length > 0
        ? q.options
        : [];
    const resolvedOptions =
      rawOptList.length > 0
        ? rawOptList.map((opt) =>
            isImageOptionValue(opt) ? resolveGatedImageUrl(paperId, opt) : opt
          )
        : undefined;
    const resolvedStem = resolveGatedImageUrl(paperId, rawStemOrImg);
    return {
      id: buildGatedQuestionKey(canonicalSubject, q.n),
      n: q.n,
      ...(q.paperN !== undefined ? { paperN: q.paperN } : {}),
      subject: canonicalSubject,
      section: q.section,
      type: q.type,
      img: resolvedStem,
      ...(q.stem ? { stem: resolvedStem } : {}),
      ...(resolvedOptions ? { options: resolvedOptions, opts: resolvedOptions } : {}),
      chapter: q.chapter,
      marksCorrect: rule.correct,
      marksWrong: rule.wrong,
    };
  });
}

function buildAuthHeaders(auth?: GatedAuthHeadersInput): Record<string, string> {
  const headers: Record<string, string> = {};
  if (auth?.authToken) {
    headers.Authorization = `Bearer ${auth.authToken}`;
  }
  if (auth?.firebaseIdToken) {
    headers["X-Firebase-Id-Token"] = auth.firebaseIdToken;
  }
  return headers;
}

async function parseErrorResponse(res: Response): Promise<GatedPaperError> {
  let code = "";
  let topLevelKeys: string[] = [];
  try {
    const json = (await res.json()) as {
      error?: string;
      topLevelKeys?: unknown;
    };
    code = String(json?.error || "");
    if (Array.isArray(json?.topLevelKeys)) {
      topLevelKeys = json.topLevelKeys
        .filter((k): k is string => typeof k === "string" && k.length <= 40)
        .slice(0, 12);
    }
  } catch {
    // Non-JSON response
  }
  if (res.status === 403 || code === "pass_required") {
    return new GatedPaperError(
      "pass_required",
      "An active pass is required to open this paper.",
      403
    );
  }
  if (res.status === 404 || code === "not_available" || code === "empty_subject") {
    const keyHint =
      code === "empty_subject" && topLevelKeys.length > 0
        ? ` (keys: ${topLevelKeys.join(", ")})`
        : "";
    return new GatedPaperError(
      "not_available",
      code === "empty_subject"
        ? `No questions were found in this subject file in R2.${keyHint}`
        : "This paper is not available yet.",
      404
    );
  }
  if (res.status === 429 || code === "rate_limited") {
    return new GatedPaperError(
      "rate_limited",
      "Daily paper download limit reached. Please try again tomorrow.",
      429
    );
  }
  if (res.status === 503 || code === "storage_unconfigured") {
    return new GatedPaperError(
      "storage_unconfigured",
      "Paper storage is not configured yet.",
      503
    );
  }
  if (res.status === 400) {
    return new GatedPaperError("invalid_request", "Invalid paper request.", 400);
  }
  return new GatedPaperError(
    "network_error",
    "Unable to load paper right now. Please try again.",
    res.status || 500
  );
}

/**
 * Fetches one part (`meta`, `phy`, `chem`, or `math`) from `/api/paper`.
 * NEVER stored in `localStorage` — kept strictly in React memory for the session.
 */
export async function fetchGatedPaperPart<T>(
  paperId: string,
  part: "meta" | "phy" | "chem" | "math",
  auth?: GatedAuthHeadersInput,
  timeoutMs = 25000
): Promise<T> {
  const url = `/api/paper?id=${encodeURIComponent(paperId)}&part=${encodeURIComponent(part)}`;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: buildAuthHeaders(auth),
      credentials: "same-origin",
      cache: "default",
      signal: controller.signal,
    });
    if (!res.ok) {
      const err = await parseErrorResponse(res);
      console.warn(`[paper] GET ${part} failed (${res.status}):`, err.code);
      throw err;
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof GatedPaperError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new GatedPaperError(
        "network_error",
        "Paper loading timed out. Please check your connection and try again.",
        504
      );
    }
    throw new GatedPaperError(
      "network_error",
      "Unable to reach paper server. Please try again.",
      500
    );
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Converts UI QuestionResponse map into server-scoring payload for `POST /api/paper/score`.
 */
export function buildScorePayloadResponses(
  questions: GatedQuestionPublic[],
  responses: Record<string, QuestionResponse>
): Record<string, { selected?: string[]; value?: string }> {
  const out: Record<string, { selected?: string[]; value?: string }> = {};
  for (const q of questions) {
    const resp = responses[q.id];
    if (!resp) continue;
    if (q.type === "num") {
      const val = resp.numericValue.trim();
      if (val) out[q.id] = { value: val };
    } else if (resp.selectedIndices.length > 0) {
      const letters = Array.from(new Set(resp.selectedIndices))
        .sort((a, b) => a - b)
        .map((i) => String.fromCharCode(65 + i));
      out[q.id] = { selected: letters };
    }
  }
  return out;
}

/**
 * Submits student responses for server-authoritative grading against private R2 answer keys.
 */
export async function scoreGatedPaper(
  paperId: string,
  questions: GatedQuestionPublic[],
  responses: Record<string, QuestionResponse>,
  auth?: GatedAuthHeadersInput
): Promise<GatedScoredPaperPayload> {
  const res = await fetch("/api/paper/score", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...buildAuthHeaders(auth),
    },
    credentials: "same-origin",
    body: JSON.stringify({
      id: paperId,
      responses: buildScorePayloadResponses(questions, responses),
    }),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as GatedScoredPaperPayload;
}
