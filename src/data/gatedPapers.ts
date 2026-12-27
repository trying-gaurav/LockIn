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

export type GatedDroppedSpec =
  | Array<string | number | { subject?: string; n?: number; paperN?: number }>
  | Partial<Record<"phy" | "chem" | "math", Array<string | number>>>
  | number;

export interface GatedPaperMeta {
  id?: string;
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
  dropped?: GatedDroppedSpec;
  answerCropBottomPx?: number;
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
  isDropped?: boolean;
  answerCropBottomPx?: number;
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
    isDropped?: boolean;
    answerCropBottomPx?: number;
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

// Strictly in-memory (RAM-only, never localStorage) paper part cache & in-flight dedupe
const gatedPartCache = new Map<string, unknown>();
const gatedPartInflight = new Map<string, Promise<unknown>>();

function buildPartCacheKey(
  paperId: string,
  part: "meta" | "phy" | "chem" | "math",
  auth?: GatedAuthHeadersInput
): string {
  const scope = auth?.authToken || auth?.firebaseIdToken ? "auth" : "anon";
  return `${normalizeGatedPaperId(paperId)}::${part}::${scope}`;
}

export function getCachedPublicManifest(): PublicManifestPaper[] | null {
  return manifestCache;
}

export function getCachedGatedPaperPart<T>(
  paperId: string,
  part: "meta" | "phy" | "chem" | "math",
  auth?: GatedAuthHeadersInput
): T | null {
  const key = buildPartCacheKey(paperId, part, auth);
  if (gatedPartCache.has(key)) return gatedPartCache.get(key) as T;
  // Also allow free/anon cached hit when signed in (only meta/free parts are ever in anon cache)
  const anonKey = buildPartCacheKey(paperId, part, undefined);
  if (gatedPartCache.has(anonKey)) return gatedPartCache.get(anonKey) as T;
  return null;
}

export function prefetchGatedPaperPart(
  paperId: string,
  part: "meta" | "phy" | "chem" | "math",
  auth?: GatedAuthHeadersInput
): void {
  const cleanPaperId = normalizeGatedPaperId(paperId);
  if (!cleanPaperId) return;
  if (getCachedGatedPaperPart(cleanPaperId, part, auth) !== null) return;
  void fetchGatedPaperPart(cleanPaperId, part, auth, 15000).catch(() => {
    // Silent prefetch failure — never surface errors or block UI
  });
}

export function normalizeGatedPaperId(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/\/+$/, "");
}

function deriveClientSlugLabels(id: string): { date: string; shift: string } {
  const slug = id.split("/").pop() || "";
  const advMatch = slug.match(/^paper[-_]?(\d+)$/i);
  if (advMatch) {
    return { date: "", shift: `Paper ${advMatch[1]}` };
  }
  const shiftMatch = slug.match(/(?:^|-)s(\d+)$/i);
  const shift = shiftMatch ? `Shift ${shiftMatch[1]}` : "";
  const datePart = shiftMatch ? slug.slice(0, shiftMatch.index) : slug;
  const dateTokens = datePart
    .split("-")
    .filter(Boolean)
    .map((tok) =>
      /^[a-z]+$/i.test(tok) ? tok[0].toUpperCase() + tok.slice(1).toLowerCase() : tok
    );
  return { date: dateTokens.join(" "), shift };
}

function parseManifestArray(raw: unknown): PublicManifestPaper[] {
  let rawList: unknown[] = [];
  if (Array.isArray(raw)) {
    rawList = raw;
  } else if (raw && typeof raw === "object") {
    const data = raw as Record<string, unknown>;
    if (Array.isArray(data.papers)) rawList = data.papers;
    else if (Array.isArray(data.items)) rawList = data.items;
    else if (Array.isArray(data.entries)) rawList = data.entries;
    else {
      if (Array.isArray(data.main)) rawList.push(...data.main);
      if (Array.isArray(data.advanced)) rawList.push(...data.advanced);
    }
  }
  if (rawList.length === 0) return [];
  const validById = new Map<string, PublicManifestPaper>();
  for (const item of rawList) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const p = item as Record<string, unknown>;
    const rawId =
      typeof p.id === "string"
        ? p.id
        : typeof p.path === "string"
        ? p.path
        : typeof p.key === "string"
        ? p.key
        : "";
    const id = normalizeGatedPaperId(rawId.replace(/\/meta\.json$/i, ""));
    if (!id) continue;
    const idYearMatch = id.match(/\/(\d{4})\//);
    const idYear = idYearMatch ? Number(idYearMatch[1]) : NaN;
    const parsedYear =
      typeof p.year === "number"
        ? p.year
        : typeof p.year === "string" && p.year.trim()
        ? Number(p.year)
        : NaN;
    const year =
      Number.isInteger(parsedYear) && parsedYear >= 2010 && parsedYear <= 2030
        ? parsedYear
        : Number.isInteger(idYear) && idYear >= 2010 && idYear <= 2030
        ? idYear
        : NaN;
    if (!Number.isInteger(year)) continue;
    const fallback = deriveClientSlugLabels(id);
    const date = typeof p.date === "string" && p.date.trim() ? p.date.trim() : fallback.date;
    const shift = typeof p.shift === "string" && p.shift.trim() ? p.shift.trim() : fallback.shift;
    const rawExam = String(p.exam ?? "").trim().toLowerCase();
    const exam: ExamType =
      rawExam === "jee advanced" || rawExam === "advanced" || rawExam === "adv"
        ? "JEE Advanced"
        : rawExam === "jee main" || rawExam === "main"
        ? "JEE Main"
        : id.startsWith("advanced/")
        ? "JEE Advanced"
        : "JEE Main";
    const qCountNum =
      typeof p.questionCount === "number"
        ? p.questionCount
        : typeof p.totalPrinted === "number"
        ? p.totalPrinted
        : NaN;
    const toAttemptNum =
      typeof p.toAttempt === "number" ? p.toAttempt : NaN;
    validById.set(id, {
      id,
      exam,
      year,
      date,
      shift,
      free: Boolean(p.free),
      available: p.available === true,
      ...(Number.isFinite(qCountNum) ? { questionCount: Math.round(qCountNum) } : {}),
      ...(Number.isFinite(toAttemptNum) ? { toAttempt: Math.round(toAttemptNum) } : {}),
    });
  }
  return Array.from(validById.values());
}

export function normalizeGatedPaperMeta(
  raw: unknown,
  fallbackPaperId?: string
): GatedPaperMeta {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
  const resolvedId =
    normalizeGatedPaperId(obj.id) || normalizeGatedPaperId(fallbackPaperId);
  const rawExam = String(obj.exam ?? "").trim().toLowerCase();
  const exam: ExamType =
    rawExam === "jee advanced" || rawExam === "advanced" || rawExam === "adv"
      ? "JEE Advanced"
      : rawExam === "jee main" || rawExam === "main"
      ? "JEE Main"
      : resolvedId.startsWith("advanced/")
      ? "JEE Advanced"
      : "JEE Main";
  const idYearMatch = resolvedId.match(/\/(\d{4})\//);
  const idYear = idYearMatch ? Number(idYearMatch[1]) : NaN;
  const rawYear = Number(obj.year);
  const year =
    Number.isInteger(rawYear) && rawYear >= 2010 && rawYear <= 2030
      ? rawYear
      : Number.isInteger(idYear)
      ? idYear
      : 2025;
  const slugFallback = resolvedId
    ? deriveClientSlugLabels(resolvedId)
    : { date: "", shift: "" };
  const date =
    typeof obj.date === "string" && obj.date.trim()
      ? obj.date.trim()
      : slugFallback.date;
  const shift =
    typeof obj.shift === "string" && obj.shift.trim()
      ? obj.shift.trim()
      : slugFallback.shift;

  let sections: string[] | GatedSectionsMap = [];
  let derivedCount = 0;
  let derivedAttempt = 0;
  if (Array.isArray(obj.sections)) {
    sections = obj.sections
      .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      .map((s) => s.trim());
  } else if (obj.sections && typeof obj.sections === "object") {
    const map: GatedSectionsMap = {};
    for (const [k, v] of Object.entries(obj.sections as Record<string, unknown>)) {
      if (!v || typeof v !== "object" || Array.isArray(v)) continue;
      const kl = k.trim().toLowerCase();
      const pk: "phy" | "chem" | "math" | null =
        kl.startsWith("phys") || kl === "phy"
          ? "phy"
          : kl.startsWith("chem")
          ? "chem"
          : kl.startsWith("math")
          ? "math"
          : null;
      if (!pk) continue;
      const secMap: Record<string, GatedSectionRule> = {};
      for (const [sk, sv] of Object.entries(v as Record<string, unknown>)) {
        if (!sv || typeof sv !== "object" || Array.isArray(sv)) continue;
        const r = sv as { count?: unknown; attempt?: unknown };
        const countNum = Number(r.count);
        const attemptNum = Number(r.attempt);
        const count = Number.isFinite(countNum) && countNum >= 0 ? Math.round(countNum) : 0;
        const attempt =
          Number.isFinite(attemptNum) && attemptNum >= 0
            ? Math.round(attemptNum)
            : count;
        const secCode = sk.trim().replace(/^(?:section\s+)+/i, "").toUpperCase() || "A";
        secMap[secCode] = { count, attempt };
        derivedCount += count;
        derivedAttempt += attempt;
      }
      if (Object.keys(secMap).length > 0) {
        map[pk] = secMap;
      }
    }
    if (Object.keys(map).length > 0) {
      sections = map;
    }
  }

  const rawQCount = Number(obj.questionCount);
  const rawTotalPrinted = Number(obj.totalPrinted);
  const questionCount =
    Number.isFinite(rawQCount) && rawQCount >= 0
      ? Math.round(rawQCount)
      : derivedCount > 0
      ? derivedCount
      : Number.isFinite(rawTotalPrinted) && rawTotalPrinted >= 0
      ? Math.round(rawTotalPrinted)
      : 0;
  const rawToAttempt = Number(obj.toAttempt);
  const toAttempt =
    Number.isFinite(rawToAttempt) && rawToAttempt >= 0
      ? Math.round(rawToAttempt)
      : derivedAttempt > 0
      ? derivedAttempt
      : questionCount;

  const rawMarking =
    obj.marking && typeof obj.marking === "object" && !Array.isArray(obj.marking)
      ? (obj.marking as Record<string, unknown>)
      : {};
  const mcq =
    typeof rawMarking.mcq === "string" && rawMarking.mcq.trim()
      ? rawMarking.mcq.trim()
      : "+4/-1";
  const num =
    typeof rawMarking.num === "string" && rawMarking.num.trim()
      ? rawMarking.num.trim()
      : "+4/-1";
  const multi =
    typeof rawMarking.multi === "string" && rawMarking.multi.trim()
      ? rawMarking.multi.trim()
      : undefined;

  return {
    ...(resolvedId ? { id: resolvedId } : {}),
    exam,
    year,
    date,
    shift,
    ...(Number.isFinite(rawTotalPrinted) && rawTotalPrinted >= 0
      ? { totalPrinted: Math.round(rawTotalPrinted) }
      : {}),
    toAttempt,
    marking: { mcq, num, ...(multi ? { multi } : {}) },
    sections,
    questionCount,
    free: Boolean(obj.free),
    ...(obj.dropped !== undefined && obj.dropped !== null
      ? { dropped: obj.dropped as GatedDroppedSpec }
      : {}),
    ...(Number.isFinite(Number(obj.answerCropBottomPx)) && Number(obj.answerCropBottomPx) > 0
      ? { answerCropBottomPx: Math.min(400, Math.round(Number(obj.answerCropBottomPx))) }
      : {}),
    ...(obj.isSample === true ? { isSample: true } : {}),
    ...(typeof obj.title === "string" && obj.title.trim()
      ? { title: obj.title.trim() }
      : {}),
  };
}

function isDroppedInGatedMeta(
  meta: GatedPaperMeta | undefined | null,
  subject: SubjectName,
  n: number,
  paperN?: number
): boolean {
  const dropped = meta?.dropped;
  if (!dropped || typeof dropped === "number") return false;
  const pk = subject === "Physics" ? "phy" : subject === "Chemistry" ? "chem" : "math";
  const canonicalKey = `${pk}-${n}`;
  if (Array.isArray(dropped)) {
    for (const item of dropped) {
      if (typeof item === "number") {
        if (paperN !== undefined ? item === paperN : item === n) return true;
        continue;
      }
      if (typeof item === "string") {
        const s = item.trim().toLowerCase();
        if (s === canonicalKey || s === `${pk}:${n}` || s === `${pk}/${n}`) return true;
        if (/^\d+$/.test(s)) {
          const val = Number(s);
          if (paperN !== undefined ? val === paperN : val === n) return true;
        }
        continue;
      }
      if (item && typeof item === "object") {
        const subjMatch = !item.subject || normalizeGatedSubjectName(item.subject) === subject;
        if (!subjMatch) continue;
        if (item.n === n) return true;
        if (item.paperN !== undefined && paperN !== undefined && item.paperN === paperN) return true;
      }
    }
    return false;
  }
  if (typeof dropped === "object") {
    const list = dropped[pk];
    if (!Array.isArray(list)) return false;
    return list.some((entry) => {
      if (typeof entry === "number") return entry === n || (paperN !== undefined && entry === paperN);
      if (typeof entry === "string") {
        const s = entry.trim().toLowerCase();
        return s === String(n) || s === canonicalKey || (paperN !== undefined && s === String(paperN));
      }
      return false;
    });
  }
  return false;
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
      if (list.length > 0) {
        manifestCache = list;
      }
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
  const cleanPaperId = normalizeGatedPaperId(paperId);
  if (!cleanPaperId) return "";
  const cleaned = trimmed.replace(/^\/+/, "");
  if (STRICT_WEBP_PATH.test(cleaned) && !cleaned.includes("..")) {
    return `/api/paper/img?id=${encodeURIComponent(cleanPaperId)}&f=${encodeURIComponent(
      cleaned
    )}`;
  }
  return `/api/paper-image?id=${encodeURIComponent(cleanPaperId)}&file=${encodeURIComponent(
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

  const seenIds = new Set<string>();
  return (Array.isArray(payload.questions) ? payload.questions : []).map((q, idx) => {
    const normalizedN =
      typeof q.n === "number" && Number.isFinite(q.n) && q.n > 0
        ? Math.round(q.n)
        : idx + 1;
    const baseId = buildGatedQuestionKey(canonicalSubject, normalizedN);
    const uniqueId = seenIds.has(baseId) ? `${baseId}-dup-${idx}` : baseId;
    seenIds.add(uniqueId);
    const rule =
      q.type === "num" ? numRule : q.type === "multi" ? multiRule : mcqRule;
    const rawStemOrImg = (q.stem || q.img || "").trim();
    const rawOptList =
      Array.isArray(q.opts) && q.opts.length > 0
        ? q.opts
        : Array.isArray(q.options) && q.options.length > 0
        ? q.options
        : [];
    const hasAnyNonEmptyOpt = rawOptList.some(
      (opt) => typeof opt === "string" && opt.trim().length > 0
    );
    const resolvedOptions = hasAnyNonEmptyOpt
      ? rawOptList.map((opt) => {
          const val = typeof opt === "string" ? opt.trim() : "";
          if (!val) return "";
          return isImageOptionValue(val) ? resolveGatedImageUrl(paperId, val) : val;
        })
      : undefined;
    const resolvedStem = resolveGatedImageUrl(paperId, rawStemOrImg);
    const dropped =
      Boolean(q.isDropped) ||
      isDroppedInGatedMeta(meta, canonicalSubject, normalizedN, q.paperN);
    const cropBottom =
      typeof q.answerCropBottomPx === "number" && q.answerCropBottomPx > 0
        ? Math.min(400, Math.round(q.answerCropBottomPx))
        : typeof meta.answerCropBottomPx === "number" && meta.answerCropBottomPx > 0
        ? Math.min(400, Math.round(meta.answerCropBottomPx))
        : undefined;
    return {
      id: uniqueId,
      n: normalizedN,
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
      ...(dropped ? { isDropped: true } : {}),
      ...(cropBottom !== undefined ? { answerCropBottomPx: cropBottom } : {}),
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
  const cleanPaperId = normalizeGatedPaperId(paperId);
  const cacheKey = buildPartCacheKey(cleanPaperId, part, auth);

  if (gatedPartCache.has(cacheKey)) {
    return gatedPartCache.get(cacheKey) as T;
  }
  const existing = gatedPartInflight.get(cacheKey);
  if (existing) {
    return existing as Promise<T>;
  }

  const url = `/api/paper?id=${encodeURIComponent(cleanPaperId)}&part=${encodeURIComponent(part)}`;
  const req = (async (): Promise<T> => {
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
        if (err.code !== "pass_required") {
          console.warn(`[paper] GET ${part} failed (${res.status}):`, err.code);
        }
        throw err;
      }
      const json = await res.json();
      const value = (
        part === "meta" ? normalizeGatedPaperMeta(json, cleanPaperId) : json
      ) as T;
      gatedPartCache.set(cacheKey, value);
      return value;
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
  })().finally(() => {
    gatedPartInflight.delete(cacheKey);
  });

  gatedPartInflight.set(cacheKey, req);
  return req;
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
      id: normalizeGatedPaperId(paperId),
      responses: buildScorePayloadResponses(questions, responses),
    }),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as GatedScoredPaperPayload;
}
