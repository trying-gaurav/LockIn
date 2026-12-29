import { EdgeEnv, jsonResponse, verifySessionTokenEdge } from "./razorpayEdge";

export const ADMIN_EMAIL = "zerotukka@gmail.com";
export const DAILY_PAPER_RATE_LIMIT = 40;

/**
 * Strict allow-list regexes preventing path traversal or arbitrary R2 key access.
 * Allowed examples: "main/2025/22-jan-s1", "advanced/2024/paper1", "main/2010/offline-paper"
 */
export const PAPER_ID_REGEX = /^(main|advanced)\/(201\d|202[0-6])\/[a-z0-9][a-z0-9-]{0,39}$/;
export const PAPER_PART_REGEX = /^(meta|phy|chem|math)$/;
export const WEBP_FILE_REGEX = /^[a-z0-9][a-z0-9/_-]{0,140}\.webp$/;

export type PaperPart = "meta" | "phy" | "chem" | "math";
export type PaperQuestionType = "mcq" | "num" | "multi";

export interface PaperSectionRule {
  count: number;
  attempt: number;
}

export type PaperSectionsMap = Partial<
  Record<"phy" | "chem" | "math", Record<string, PaperSectionRule>>
>;

export type PaperDroppedSpec =
  | Array<string | number | { subject?: string; n?: number; paperN?: number }>
  | Partial<Record<"phy" | "chem" | "math", Array<string | number>>>
  | number;

export interface PaperMeta {
  id?: string;
  exam: "JEE Main" | "JEE Advanced";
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
  sections: string[] | PaperSectionsMap;
  questionCount: number;
  free: boolean;
  dropped?: PaperDroppedSpec;
  answerCropBottomPx?: number;
  isSample?: boolean;
  title?: string;
}

export interface PaperQuestionRaw {
  n: number;
  paperN?: number;
  section: string;
  type: PaperQuestionType;
  stem?: string;
  opts?: string[];
  img: string;
  ans: string;
  options?: string[];
  chapter?: string;
  numericTolerance?: number;
  isDropped?: boolean;
  answerCropBottomPx?: number;
}

export interface PaperQuestionPublic {
  n: number;
  paperN?: number;
  section: string;
  type: PaperQuestionType;
  stem?: string;
  opts?: string[];
  img: string;
  options?: string[];
  chapter?: string;
  isDropped?: boolean;
  answerCropBottomPx?: number;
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
  delimitedPrefixes?: string[];
  truncated: boolean;
  cursor?: string;
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectLike | null>;
  list?(options?: {
    prefix?: string;
    cursor?: string;
    limit?: number;
    delimiter?: string;
  }): Promise<R2ListResult>;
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

export function normalizePaperId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/\/+$/, "");
  if (!PAPER_ID_REGEX.test(cleaned)) return null;
  return cleaned;
}

export function isValidPaperId(id: unknown): id is string {
  return normalizePaperId(id) !== null;
}

export function isValidPaperPart(part: unknown): part is PaperPart {
  return typeof part === "string" && PAPER_PART_REGEX.test(part);
}

/**
 * Strict allow-list validator for `/api/paper/img?id=...&f=...`.
 * Rejects "..", leading "/", backslashes, double slashes, and any character
 * outside `[a-z0-9/_-]` plus a `.webp` extension.
 */
export function sanitizeWebpFileParam(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;
  if (
    cleaned.startsWith("/") ||
    cleaned.includes("..") ||
    cleaned.includes("\\") ||
    cleaned.includes("//") ||
    cleaned.includes("?") ||
    cleaned.includes("#")
  ) {
    return null;
  }
  if (!WEBP_FILE_REGEX.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function buildR2Key(id: string, part: PaperPart): string {
  const cleanId = id.trim().replace(/\/+$/, "");
  return `${cleanId}/${part}.json`;
}

export function subjectToPartKey(subject: string): "phy" | "chem" | "math" {
  const canonical = normalizeSubjectName(subject);
  if (canonical === "Physics") return "phy";
  if (canonical === "Chemistry") return "chem";
  return "math";
}

export function normalizeSectionCode(raw: string | undefined): string {
  const cleaned = String(raw ?? "")
    .trim()
    .replace(/^(?:section\s+)+/i, "")
    .trim();
  return cleaned.toUpperCase() || "A";
}

export function getSectionRuleForMeta(
  meta: PaperMeta,
  subject: string,
  section: string
): PaperSectionRule | null {
  const sections = meta?.sections;
  if (!sections || Array.isArray(sections) || typeof sections !== "object") {
    return null;
  }
  const subjKey = subjectToPartKey(subject);
  const subjMap = sections[subjKey];
  if (!subjMap || typeof subjMap !== "object") return null;

  const secCode = normalizeSectionCode(section);
  const rule = subjMap[secCode] ?? subjMap[section] ?? subjMap[secCode.toLowerCase()];
  if (
    !rule ||
    typeof rule !== "object" ||
    typeof rule.count !== "number" ||
    typeof rule.attempt !== "number" ||
    !Number.isFinite(rule.count) ||
    !Number.isFinite(rule.attempt)
  ) {
    return null;
  }
  return { count: Math.max(0, Math.round(rule.count)), attempt: Math.max(0, Math.round(rule.attempt)) };
}

function deriveDateShiftFromSlug(id: string): { date: string; shift: string } {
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
    .map((tok) => (/^[a-z]+$/i.test(tok) ? tok[0].toUpperCase() + tok.slice(1).toLowerCase() : tok));
  return { date: dateTokens.join(" "), shift };
}

function normalizeMarkingString(
  rawVal: unknown,
  fallback: string
): string {
  if (typeof rawVal === "string" && rawVal.trim()) {
    return rawVal.trim();
  }
  if (isPlainRecord(rawVal)) {
    const corr = rawVal.correct ?? rawVal.pos ?? rawVal.plus;
    const wrong = rawVal.wrong ?? rawVal.neg ?? rawVal.minus;
    if (typeof corr === "number" && Number.isFinite(corr)) {
      const wNum = typeof wrong === "number" && Number.isFinite(wrong) ? wrong : 0;
      const wStr = wNum > 0 ? `-${wNum}` : String(wNum);
      return `+${corr}/${wStr}`;
    }
  }
  return fallback;
}

function normalizePaperSections(raw: unknown): string[] | PaperSectionsMap {
  if (Array.isArray(raw)) {
    return raw
      .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      .map((s) => s.trim());
  }
  if (!isPlainRecord(raw)) {
    return [];
  }
  const map: PaperSectionsMap = {};
  for (const [rawSubjKey, rawSubjVal] of Object.entries(raw)) {
    if (!isPlainRecord(rawSubjVal)) continue;
    const sLow = rawSubjKey.trim().toLowerCase();
    let partKey: "phy" | "chem" | "math" | null = null;
    if (sLow === "phy" || sLow === "physics" || sLow.startsWith("phys")) partKey = "phy";
    else if (sLow === "chem" || sLow === "chemistry" || sLow.startsWith("chem")) partKey = "chem";
    else if (sLow === "math" || sLow === "maths" || sLow === "mathematics" || sLow.startsWith("math")) partKey = "math";
    if (!partKey) continue;

    const secMap: Record<string, PaperSectionRule> = {};
    for (const [rawSecKey, rawRule] of Object.entries(rawSubjVal)) {
      if (!isPlainRecord(rawRule)) continue;
      const secCode = normalizeSectionCode(rawSecKey);
      const rawCount = Number(rawRule.count);
      const rawAttempt = Number(rawRule.attempt);
      const count = Number.isFinite(rawCount) && rawCount >= 0 ? Math.round(rawCount) : 0;
      const attempt =
        Number.isFinite(rawAttempt) && rawAttempt >= 0
          ? Math.round(rawAttempt)
          : count;
      secMap[secCode] = { count, attempt };
    }
    if (Object.keys(secMap).length > 0) {
      map[partKey] = secMap;
    }
  }
  return Object.keys(map).length > 0 ? map : [];
}

function normalizeDroppedSpec(raw: unknown): PaperDroppedSpec | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
    return Math.round(raw);
  }
  if (Array.isArray(raw)) {
    const cleaned: Array<string | number | { subject?: string; n?: number; paperN?: number }> = [];
    for (const entry of raw) {
      if (typeof entry === "number" && Number.isFinite(entry) && entry > 0) {
        cleaned.push(Math.round(entry));
      } else if (typeof entry === "string" && entry.trim()) {
        cleaned.push(entry.trim());
      } else if (isPlainRecord(entry)) {
        const subj = typeof entry.subject === "string" ? entry.subject.trim() : undefined;
        const nNum = Number(entry.n);
        const pnNum = Number(entry.paperN ?? entry.paper_n);
        const item: { subject?: string; n?: number; paperN?: number } = {};
        if (subj) item.subject = subj;
        if (Number.isFinite(nNum) && nNum > 0) item.n = Math.round(nNum);
        if (Number.isFinite(pnNum) && pnNum > 0) item.paperN = Math.round(pnNum);
        if (item.n !== undefined || item.paperN !== undefined) {
          cleaned.push(item);
        }
      }
    }
    return cleaned;
  }
  if (isPlainRecord(raw)) {
    const out: Partial<Record<"phy" | "chem" | "math", Array<string | number>>> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!Array.isArray(v)) continue;
      const pk = subjectToPartKey(k);
      const list = v
        .map((x) => {
          if (typeof x === "number" && Number.isFinite(x) && x > 0) return Math.round(x);
          if (typeof x === "string" && x.trim()) return x.trim();
          return null;
        })
        .filter((x): x is string | number => x !== null);
      out[pk] = list;
    }
    return out;
  }
  return undefined;
}

/**
 * Safely normalizes a paper's `meta.json` object against the R2 `main/` schema
 * with resilient fallbacks when optional fields are absent.
 */
export function normalizePaperMeta(
  raw: unknown,
  fallbackId?: string
): PaperMeta | null {
  if (!isPlainRecord(raw)) return null;

  const cleanFallbackId = fallbackId ? normalizePaperId(fallbackId) : null;
  const rawId = normalizePaperId(raw.id);
  const resolvedId = rawId ?? cleanFallbackId ?? undefined;

  const rawExam = String(raw.exam ?? "").trim().toLowerCase();
  const exam: "JEE Main" | "JEE Advanced" =
    rawExam === "jee advanced" || rawExam === "advanced" || rawExam === "adv"
      ? "JEE Advanced"
      : rawExam === "jee main" || rawExam === "main"
      ? "JEE Main"
      : resolvedId?.startsWith("advanced/")
      ? "JEE Advanced"
      : "JEE Main";

  const idYearMatch = resolvedId?.match(/\/(\d{4})\//);
  const idYear = idYearMatch ? Number(idYearMatch[1]) : NaN;
  const rawYear = Number(raw.year);
  const year =
    Number.isInteger(rawYear) && rawYear >= 2010 && rawYear <= 2030
      ? rawYear
      : Number.isInteger(idYear)
      ? idYear
      : 2025;

  const slugFallback = resolvedId ? deriveDateShiftFromSlug(resolvedId) : { date: "", shift: "" };
  const date = typeof raw.date === "string" && raw.date.trim() ? raw.date.trim() : slugFallback.date;
  const shift = typeof raw.shift === "string" && raw.shift.trim() ? raw.shift.trim() : slugFallback.shift;

  const sections = normalizePaperSections(raw.sections);

  let derivedCount = 0;
  let derivedAttempt = 0;
  if (!Array.isArray(sections)) {
    for (const subjMap of Object.values(sections)) {
      if (!subjMap) continue;
      for (const rule of Object.values(subjMap)) {
        derivedCount += rule.count;
        derivedAttempt += rule.attempt;
      }
    }
  }

  const rawQCount = Number(raw.questionCount);
  const rawTotalPrinted = Number(raw.totalPrinted);
  const questionCount =
    Number.isFinite(rawQCount) && rawQCount >= 0
      ? Math.round(rawQCount)
      : derivedCount > 0
      ? derivedCount
      : Number.isFinite(rawTotalPrinted) && rawTotalPrinted >= 0
      ? Math.round(rawTotalPrinted)
      : 0;

  const rawToAttempt = Number(raw.toAttempt);
  const toAttempt =
    Number.isFinite(rawToAttempt) && rawToAttempt >= 0
      ? Math.round(rawToAttempt)
      : derivedAttempt > 0
      ? derivedAttempt
      : questionCount;

  const rawMarking = isPlainRecord(raw.marking) ? raw.marking : {};
  const mcq = normalizeMarkingString(rawMarking.mcq, "+4/-1");
  const num = normalizeMarkingString(rawMarking.num, "+4/-1");
  const multi =
    rawMarking.multi !== undefined
      ? normalizeMarkingString(rawMarking.multi, mcq)
      : undefined;

  const dropped = normalizeDroppedSpec(raw.dropped);

  const meta: PaperMeta = {
    exam,
    year,
    date,
    shift,
    toAttempt,
    marking: {
      mcq,
      num,
      ...(multi ? { multi } : {}),
    },
    sections,
    questionCount,
    free: Boolean(raw.free),
  };

  if (resolvedId) meta.id = resolvedId;
  if (Number.isFinite(rawTotalPrinted) && rawTotalPrinted >= 0) {
    meta.totalPrinted = Math.round(rawTotalPrinted);
  }
  if (dropped !== undefined) meta.dropped = dropped;
  const rawCropBottom = Number(raw.answerCropBottomPx);
  if (Number.isFinite(rawCropBottom) && rawCropBottom > 0) {
    meta.answerCropBottomPx = Math.min(400, Math.round(rawCropBottom));
  }
  if (raw.isSample === true) meta.isSample = true;
  if (typeof raw.title === "string" && raw.title.trim()) meta.title = raw.title.trim();

  return meta;
}

export function isQuestionDroppedByMeta(
  meta: PaperMeta | undefined | null,
  subject: string,
  n: number,
  paperN?: number
): boolean {
  const dropped = meta?.dropped;
  if (!dropped || typeof dropped === "number") return false;
  const partKey = subjectToPartKey(subject);
  const canonicalKey = `${partKey}-${n}`.toLowerCase();

  if (Array.isArray(dropped)) {
    for (const item of dropped) {
      if (typeof item === "number") {
        if (paperN !== undefined ? item === paperN : item === n) return true;
        continue;
      }
      if (typeof item === "string") {
        const s = item.trim().toLowerCase();
        if (!s) continue;
        if (s === canonicalKey || s === `${partKey}:${n}` || s === `${partKey}/${n}`) {
          return true;
        }
        if (/^\d+$/.test(s)) {
          const numVal = Number(s);
          if (paperN !== undefined ? numVal === paperN : numVal === n) return true;
        }
        continue;
      }
      if (item && typeof item === "object") {
        const subjMatch = !item.subject || subjectToPartKey(item.subject) === partKey;
        if (!subjMatch) continue;
        if (item.n !== undefined && item.n === n) return true;
        if (item.paperN !== undefined && paperN !== undefined && item.paperN === paperN) return true;
      }
    }
    return false;
  }

  if (typeof dropped === "object") {
    const list = dropped[partKey];
    if (!Array.isArray(list)) return false;
    for (const entry of list) {
      if (typeof entry === "number" && (entry === n || (paperN !== undefined && entry === paperN))) {
        return true;
      }
      if (typeof entry === "string") {
        const s = entry.trim().toLowerCase();
        if (s === String(n) || s === canonicalKey || (paperN !== undefined && s === String(paperN))) {
          return true;
        }
      }
    }
  }
  return false;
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
    "stem" in obj ||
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

  const rawPaperN = item.paperN ?? item.paper_n;
  const parsedPaperN = Number(rawPaperN);
  const paperN =
    Number.isFinite(parsedPaperN) && parsedPaperN > 0
      ? Math.round(parsedPaperN)
      : undefined;

  const rawStem = typeof item.stem === "string" ? item.stem.trim() : "";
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
  const effectiveImg = rawStem || img;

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

  const isDropped =
    Boolean(item.isDropped ?? item.dropped ?? item.isBonus ?? false) ||
    ans.toUpperCase() === "DROPPED";

  const normalized: PaperQuestionRaw = {
    n,
    section,
    type: qType,
    img: effectiveImg,
    ans,
  };
  if (paperN !== undefined) normalized.paperN = paperN;
  if (rawStem) normalized.stem = rawStem;
  if (options && options.length > 0) {
    normalized.options = options;
    if (Array.isArray(item.opts) || rawStem) {
      normalized.opts = options;
    }
  }
  if (chapter) normalized.chapter = chapter;
  if (numericTolerance !== undefined) normalized.numericTolerance = numericTolerance;
  if (isDropped) normalized.isDropped = true;
  const rawCropBottom = Number(item.answerCropBottomPx);
  if (Number.isFinite(rawCropBottom) && rawCropBottom > 0) {
    normalized.answerCropBottomPx = Math.min(400, Math.round(rawCropBottom));
  }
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
  partHint?: PaperPart,
  meta?: PaperMeta
): PaperSubjectFilePublic {
  const normalized = normalizeSubjectFileRaw(raw, partHint);
  const safeQuestions: PaperQuestionPublic[] = normalized.questions.map((q) => {
    const pub: PaperQuestionPublic = {
      n: q.n,
      section: q.section,
      type: q.type,
      img: q.img,
    };
    if (q.paperN !== undefined) {
      pub.paperN = q.paperN;
    }
    if (q.stem) {
      pub.stem = q.stem;
    }
    if (Array.isArray(q.opts) && q.opts.length > 0) {
      pub.opts = q.opts;
    }
    if (Array.isArray(q.options) && q.options.length > 0) {
      pub.options = q.options;
    }
    if (typeof q.chapter === "string" && q.chapter.trim()) {
      pub.chapter = q.chapter.trim();
    }
    if (
      q.isDropped ||
      q.ans.trim().toUpperCase() === "DROPPED" ||
      isQuestionDroppedByMeta(meta, normalized.subject, q.n, q.paperN)
    ) {
      pub.isDropped = true;
    }
    if (typeof q.answerCropBottomPx === "number" && q.answerCropBottomPx > 0) {
      pub.answerCropBottomPx = q.answerCropBottomPx;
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
  paperN?: number;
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
  isDropped?: boolean;
  counted: boolean;
  sectionAttemptLimit?: number;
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

function extractUserAnswerText(
  q: PaperQuestionRaw,
  rawResp: IncomingAnswerItem | string | undefined
): string {
  if (typeof rawResp === "string") {
    return rawResp.trim();
  }
  if (rawResp && typeof rawResp === "object") {
    if (q.type === "num") {
      return typeof rawResp.value === "string" ? rawResp.value.trim() : "";
    }
    if (Array.isArray(rawResp.selected)) {
      return rawResp.selected
        .map((s) => String(s).trim().toUpperCase())
        .filter(Boolean)
        .sort()
        .join(",");
    }
    if (typeof rawResp.value === "string") {
      return rawResp.value.trim();
    }
  }
  return "";
}

function evaluateRawQuestionAnswer(
  q: PaperQuestionRaw,
  userAnswerText: string,
  rule: ParsedMarkingRule
): {
  status: "correct" | "incorrect" | "unattempted";
  marks: number;
  isBonus: boolean;
  isDropped: boolean;
  officialAns: string;
} {
  const officialAns = String(q.ans ?? "").trim();
  const upperAns = officialAns.toUpperCase();

  // "DROPPED" (or isDropped flag): everyone receives full marks
  if (q.isDropped || upperAns === "DROPPED") {
    return {
      status: "correct",
      marks: rule.correct,
      isBonus: true,
      isDropped: true,
      officialAns: "DROPPED",
    };
  }

  if (!userAnswerText) {
    return {
      status: "unattempted",
      marks: 0,
      isBonus: false,
      isDropped: false,
      officialAns,
    };
  }

  // "ANY": any valid finite numerical answer is accepted
  if (upperAns === "ANY") {
    const userNum = Number(userAnswerText.trim());
    if (Number.isFinite(userNum)) {
      return {
        status: "correct",
        marks: rule.correct,
        isBonus: false,
        isDropped: false,
        officialAns: "ANY",
      };
    }
    return {
      status: "incorrect",
      marks: rule.wrong,
      isBonus: false,
      isDropped: false,
      officialAns: "ANY",
    };
  }

  // Numerical: supports single value, pipe-separated alternatives ("41|42"), or range ("7.00 to 10.00")
  if (q.type === "num") {
    const userNum = Number(userAnswerText.trim());
    const tol = typeof q.numericTolerance === "number" ? q.numericTolerance : 0.01;
    const parts = officialAns.split("|").map((part) => part.trim()).filter(Boolean);
    const matched =
      Number.isFinite(userNum) &&
      parts.some((part) => {
        const rangeMatch = part.match(/^([+-]?\d+(?:\.\d+)?)\s+to\s+([+-]?\d+(?:\.\d+)?)$/i);
        if (rangeMatch) {
          const a = Number(rangeMatch[1]);
          const b = Number(rangeMatch[2]);
          if (Number.isFinite(a) && Number.isFinite(b)) {
            return userNum >= Math.min(a, b) && userNum <= Math.max(a, b);
          }
        }
        const targetNum = Number(part);
        return Number.isFinite(targetNum) && Math.abs(userNum - targetNum) <= tol;
      });
    return {
      status: matched ? "correct" : "incorrect",
      marks: matched ? rule.correct : rule.wrong,
      isBonus: false,
      isDropped: false,
      officialAns,
    };
  }

  // Multiple correct ("C,D") or multi-letter ans on mcq: exact set match required
  const isMultiTarget = q.type === "multi" || officialAns.includes(",");
  if (isMultiTarget) {
    const userNorm = normalizeMultiAnswer(userAnswerText);
    const targetNorm = normalizeMultiAnswer(officialAns);
    if (!userNorm) {
      return {
        status: "unattempted",
        marks: 0,
        isBonus: false,
        isDropped: false,
        officialAns,
      };
    }
    const matched = userNorm === targetNorm;
    return {
      status: matched ? "correct" : "incorrect",
      marks: matched ? rule.correct : rule.wrong,
      isBonus: false,
      isDropped: false,
      officialAns,
    };
  }

  // Single-choice letter ("B")
  const userOpt = userAnswerText.trim().toUpperCase();
  const matched = userOpt === upperAns;
  return {
    status: matched ? "correct" : "incorrect",
    marks: matched ? rule.correct : rule.wrong,
    isBonus: false,
    isDropped: false,
    officialAns,
  };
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

    // Group questions by normalized section while preserving section order
    const bySection = new Map<string, PaperQuestionRaw[]>();
    for (const q of normalizedFile.questions) {
      const secCode = normalizeSectionCode(q.section);
      const list = bySection.get(secCode) ?? [];
      list.push(q);
      bySection.set(secCode, list);
    }

    for (const [secCode, secQuestions] of bySection.entries()) {
      // Evaluate in ascending question-number order
      const ordered = [...secQuestions].sort((a, b) => a.n - b.n);
      const secRule = getSectionRuleForMeta(meta, subj, secCode);
      const hasOptionalLimit =
        secRule !== null && secRule.attempt > 0 && secRule.attempt < ordered.length;
      const attemptLimit = hasOptionalLimit ? secRule!.attempt : ordered.length;

      // Section max score respects attempt limit (e.g. attempt any 5 of 10 => max 20 marks, not 40)
      const secFirstRule = ordered[0]
        ? getMarkingForType(meta, ordered[0].type)
        : { correct: 4, wrong: -1 };
      const sectionMaxMarks = ordered
        .slice(0, attemptLimit)
        .reduce(
          (sum, q) => sum + getMarkingForType(meta, q.type).correct,
          0
        ) || attemptLimit * secFirstRule.correct;

      maxScore += sectionMaxMarks;
      if (bucket) {
        bucket.max += sectionMaxMarks;
        bucket.count += attemptLimit;
      }

      let attemptedCountedSoFar = 0;

      for (const q of ordered) {
        const rule = getMarkingForType(meta, q.type);
        const qKey = buildQuestionKey(subj, q.n);
        const rawResp = responses[qKey] ?? responses[String(q.n)];
        const userAnswerText = extractUserAnswerText(q, rawResp);
        const droppedByMeta = isQuestionDroppedByMeta(meta, subj, q.n, q.paperN);
        const evalRes = evaluateRawQuestionAnswer(
          droppedByMeta && !q.isDropped ? { ...q, isDropped: true } : q,
          userAnswerText,
          rule
        );

        let counted = true;
        let effectiveMarks = evalRes.marks;

        if (evalRes.isDropped) {
          // Dropped by NTA: everyone receives full marks
          counted = true;
          effectiveMarks = rule.correct;
        } else if (hasOptionalLimit) {
          if (userAnswerText) {
            if (attemptedCountedSoFar < attemptLimit) {
              counted = true;
              attemptedCountedSoFar += 1;
            } else {
              counted = false;
              effectiveMarks = 0;
            }
          } else {
            counted = false;
            effectiveMarks = 0;
          }
        }

        if (counted) {
          totalScore += effectiveMarks;
          if (bucket) {
            bucket.score += effectiveMarks;
            if (evalRes.status === "correct") bucket.correct += 1;
          }
          if (evalRes.status === "correct") correctCount += 1;
          else if (evalRes.status === "incorrect") incorrectCount += 1;
          else unattemptedCount += 1;
        } else if (!hasOptionalLimit) {
          unattemptedCount += 1;
        }

        const item: ScoredQuestionResult = {
          n: q.n,
          subject: subj,
          section: q.section,
          type: q.type,
          chapter: q.chapter,
          status: evalRes.status,
          marks: effectiveMarks,
          maxMarks: rule.correct,
          userAnswer: userAnswerText || "Unattempted",
          correctAnswer: evalRes.officialAns,
          counted,
          ...(q.paperN !== undefined ? { paperN: q.paperN } : {}),
          ...(hasOptionalLimit ? { sectionAttemptLimit: attemptLimit } : {}),
          ...(evalRes.isBonus ? { isBonus: true } : {}),
          ...(evalRes.isDropped ? { isDropped: true } : {}),
        };
        results.push(item);
      }

      // Track unattempted slots left open within optional sections
      if (hasOptionalLimit) {
        const remainingSlots = Math.max(
          0,
          attemptLimit -
            attemptedCountedSoFar -
            results.filter(
              (r) =>
                r.subject === subj &&
                normalizeSectionCode(r.section) === secCode &&
                r.isDropped
            ).length
        );
        unattemptedCount += remainingSlots;
      }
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
