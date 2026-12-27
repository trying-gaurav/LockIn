import {
  JeeQuestion,
  QuestionKind,
  QuestionResponse,
  SubjectFilter,
  SubjectName,
} from "./jeeTypes";

export const ADV_BASE = "https://pub-f5504943c05b4f92b080b471be20688b.r2.dev";
export const ADV_INDEX_URL = `${ADV_BASE}/adv_index.json`;

export type AdvPaperMode = "cropped" | "full_page_scan";

export interface AdvIndexItem {
  paper: string;
  page: number;
  q?: number;
  img: string;
  ans: string;
  block?: number;
  subject?: string;
  mode: AdvPaperMode;
  r2_key: string;
}

export interface AdvQuestionAnswerKey {
  subject?: string;
  q?: number;
  ans: string;
  r2_key?: string;
}

export interface AdvIndexPaper {
  paper: string; // e.g. "2026_1"
  year: number;
  paperNumber: number; // 1 or 2
  mode: AdvPaperMode;
  count: number;
  with_ans: number;
  items: AdvIndexItem[];
  question_answer_keys?: Record<string, AdvQuestionAnswerKey>;
  answerKeyCount?: number;
}

export function buildAdvImageUrl(r2Key: string): string {
  const cleanKey = String(r2Key ?? "").trim().replace(/^\/+/, "");
  return `${ADV_BASE}/${cleanKey}`;
}

export function getAdvAnswerKeyCount(
  paper: Pick<AdvIndexPaper, "with_ans" | "answerKeyCount">
): number {
  const withAns =
    Number.isFinite(paper.with_ans) && paper.with_ans > 0 ? paper.with_ans : 0;
  if (withAns > 0) return withAns;
  return paper.answerKeyCount !== undefined &&
    Number.isFinite(paper.answerKeyCount) &&
    paper.answerKeyCount > 0
    ? paper.answerKeyCount
    : 0;
}

export function hasAdvAnswerKey(
  paper: Pick<AdvIndexPaper, "with_ans" | "answerKeyCount">
): boolean {
  return getAdvAnswerKeyCount(paper) > 0;
}

function parsePaperMeta(paperId: string): { year: number; paperNumber: number } {
  const match = String(paperId).trim().match(/^(\d{4})[_-](\d+)$/);
  if (match) {
    return { year: Number(match[1]), paperNumber: Number(match[2]) };
  }
  const yearMatch = String(paperId).match(/(\d{4})/);
  return {
    year: yearMatch ? Number(yearMatch[1]) : 0,
    paperNumber: 1,
  };
}

function normalizeAdvMode(raw: unknown): AdvPaperMode {
  return String(raw ?? "").trim().toLowerCase() === "full_page_scan"
    ? "full_page_scan"
    : "cropped";
}

function normalizeAdvIndexItem(
  raw: unknown,
  fallbackPaper: string,
  fallbackMode: AdvPaperMode
): AdvIndexItem | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const r2Key = typeof obj.r2_key === "string" ? obj.r2_key.trim() : "";
  if (!r2Key) return null;
  const pageNum = Number(obj.page);
  const qNum = obj.q !== undefined && obj.q !== null ? Number(obj.q) : undefined;
  const blockNum =
    obj.block !== undefined && obj.block !== null ? Number(obj.block) : undefined;
  return {
    paper:
      typeof obj.paper === "string" && obj.paper.trim()
        ? obj.paper.trim()
        : fallbackPaper,
    page: Number.isFinite(pageNum) && pageNum > 0 ? pageNum : 1,
    ...(qNum !== undefined && Number.isFinite(qNum) ? { q: qNum } : {}),
    img: typeof obj.img === "string" ? obj.img.trim() : "",
    ans: typeof obj.ans === "string" ? obj.ans.trim() : "",
    ...(blockNum !== undefined && Number.isFinite(blockNum)
      ? { block: blockNum }
      : {}),
    ...(typeof obj.subject === "string" && obj.subject.trim()
      ? { subject: obj.subject.trim().toLowerCase() }
      : {}),
    mode:
      obj.mode !== undefined ? normalizeAdvMode(obj.mode) : fallbackMode,
    r2_key: r2Key,
  };
}

function parseQuestionKeyMeta(key: string): { subject?: string; q?: number } {
  const colonMatch = key.match(/^(phy|chem|math|physics|chemistry|maths|mathematics)[:/_-]q?(\d+)$/i);
  if (colonMatch) {
    return { subject: colonMatch[1].toLowerCase(), q: Number(colonMatch[2]) };
  }
  const pathMatch = key.match(/\/(phy|chem|math)\/q(\d+)(?:\.[a-z0-9]+)?$/i);
  if (pathMatch) {
    return { subject: pathMatch[1].toLowerCase(), q: Number(pathMatch[2]) };
  }
  return {};
}

function normalizeQuestionAnswerKeys(raw: unknown): {
  map?: Record<string, AdvQuestionAnswerKey>;
  count: number;
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { count: 0 };
  }
  const src = raw as Record<string, unknown>;
  const map: Record<string, AdvQuestionAnswerKey> = {};
  let count = 0;

  for (const [key, value] of Object.entries(src)) {
    const cleanKey = key.trim();
    if (!cleanKey) continue;
    const keyMeta = parseQuestionKeyMeta(cleanKey);
    if (typeof value === "string") {
      const ans = value.trim();
      map[cleanKey] = {
        ...(keyMeta.subject ? { subject: keyMeta.subject } : {}),
        ...(keyMeta.q !== undefined && Number.isFinite(keyMeta.q)
          ? { q: keyMeta.q }
          : {}),
        ans,
        r2_key: cleanKey,
      };
      if (ans) count++;
      continue;
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const obj = value as Record<string, unknown>;
    const ans = typeof obj.ans === "string" ? obj.ans.trim() : "";
    const subject =
      typeof obj.subject === "string" && obj.subject.trim()
        ? obj.subject.trim().toLowerCase()
        : keyMeta.subject;
    const qNum =
      obj.q !== undefined && obj.q !== null && Number.isFinite(Number(obj.q))
        ? Number(obj.q)
        : keyMeta.q;
    map[cleanKey] = {
      ...(subject ? { subject } : {}),
      ...(qNum !== undefined && Number.isFinite(qNum) ? { q: qNum } : {}),
      ans,
      r2_key: cleanKey,
    };
    if (ans) count++;
  }

  return Object.keys(map).length > 0 ? { map, count } : { count: 0 };
}

function normalizeAdvIndexPayload(raw: unknown): AdvIndexPaper[] {
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { papers?: unknown }).papers)
    ? ((raw as { papers: unknown[] }).papers as unknown[])
    : [];

  const papers: AdvIndexPaper[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const paperId = typeof obj.paper === "string" ? obj.paper.trim() : "";
    if (!paperId) continue;
    const { year, paperNumber } = parsePaperMeta(paperId);
    if (!year) continue;
    const mode = normalizeAdvMode(obj.mode);
    const rawItems = Array.isArray(obj.items) ? obj.items : [];
    const items = rawItems
      .map((it) => normalizeAdvIndexItem(it, paperId, mode))
      .filter((it): it is AdvIndexItem => it !== null);
    const count =
      typeof obj.count === "number" && Number.isFinite(obj.count) && obj.count >= 0
        ? obj.count
        : items.length;
    const withAns =
      typeof obj.with_ans === "number" &&
      Number.isFinite(obj.with_ans) &&
      obj.with_ans >= 0
        ? obj.with_ans
        : items.filter((it) => it.ans.trim().length > 0).length;
    const normalizedKeys = normalizeQuestionAnswerKeys(obj.question_answer_keys);

    papers.push({
      paper: paperId,
      year,
      paperNumber,
      mode,
      count,
      with_ans: withAns,
      items,
      ...(normalizedKeys.map ? { question_answer_keys: normalizedKeys.map } : {}),
      ...(normalizedKeys.count > 0 ? { answerKeyCount: normalizedKeys.count } : {}),
    });
  }

  return papers.sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    return a.paperNumber - b.paperNumber;
  });
}

let cachedAdvPapers: AdvIndexPaper[] | null = null;
let inflightAdvPromise: Promise<AdvIndexPaper[]> | null = null;

export function getCachedAdvIndex(): AdvIndexPaper[] | null {
  return cachedAdvPapers;
}

export async function loadAdvIndex(forceRefresh = false): Promise<AdvIndexPaper[]> {
  if (!forceRefresh && cachedAdvPapers && cachedAdvPapers.length > 0) {
    return cachedAdvPapers;
  }
  if (!forceRefresh && inflightAdvPromise) {
    return inflightAdvPromise;
  }

  const req = (async () => {
    const res = await fetch(ADV_INDEX_URL, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: forceRefresh ? "reload" : "default",
    });
    if (!res.ok) {
      throw new Error(`Failed to load JEE Advanced index (HTTP ${res.status})`);
    }
    const json: unknown = await res.json();
    const parsed = normalizeAdvIndexPayload(json);
    if (parsed.length === 0) {
      throw new Error("JEE Advanced index returned no papers.");
    }
    cachedAdvPapers = parsed;
    return parsed;
  })().finally(() => {
    inflightAdvPromise = null;
  });

  inflightAdvPromise = req;
  return req;
}

function mapSubjectCodeToName(
  code?: string,
  block?: number,
  pathHint?: string
): SubjectName {
  const c = String(code ?? "").trim().toLowerCase();
  if (c === "phy" || c === "physics") return "Physics";
  if (c === "chem" || c === "chemistry") return "Chemistry";
  if (c === "math" || c === "maths" || c === "mathematics") return "Mathematics";

  if (pathHint) {
    const p = pathHint.toLowerCase();
    if (/(?:^|[/_-])(chem|chemistry)(?:[/_.-]|$)/.test(p)) return "Chemistry";
    if (/(?:^|[/_-])(math|maths|mathematics)(?:[/_.-]|$)/.test(p)) return "Mathematics";
    if (/(?:^|[/_-])(phy|physics)(?:[/_.-]|$)/.test(p)) return "Physics";
  }

  if (block === 1) return "Chemistry";
  if (block === 2) return "Mathematics";
  return "Physics";
}

/**
 * In the official JEE Advanced 2022–2026 booklets, sections are ordered
 * Mathematics (block 0) -> Physics (block 1) -> Chemistry (block 2).
 * Currently adv_index.json tags block 0/1/2 sequentially as phy/chem/math.
 * Only remap when that exact sequential mismatch signature is detected so
 * that if adv_index.json is later corrected upstream, we do not double-rotate.
 */
function hasMpcBlockSwap(paper: AdvIndexPaper): boolean {
  if (paper.mode !== "cropped" || paper.year < 2022) return false;
  const blockLabels = new Map<number, Set<string>>();
  for (const item of paper.items) {
    if (typeof item.block !== "number") continue;
    const label = String(item.subject ?? "").trim().toLowerCase();
    if (!label) continue;
    const set = blockLabels.get(item.block) ?? new Set<string>();
    set.add(label);
    blockLabels.set(item.block, set);
  }
  const hasSingleLabel = (b: number, expected: string) => {
    const set = blockLabels.get(b);
    return Boolean(set && set.size === 1 && set.has(expected));
  };
  return (
    hasSingleLabel(0, "phy") &&
    hasSingleLabel(1, "chem") &&
    hasSingleLabel(2, "math")
  );
}

export function resolveAdvItemSubject(
  paper: AdvIndexPaper,
  item: AdvIndexItem,
  mpcSwap = hasMpcBlockSwap(paper)
): SubjectName {
  if (mpcSwap && typeof item.block === "number") {
    if (item.block === 0) return "Mathematics";
    if (item.block === 1) return "Physics";
    if (item.block === 2) return "Chemistry";
  }
  return mapSubjectCodeToName(item.subject, item.block, item.r2_key || item.img);
}

function subjectRank(subject: SubjectName): number {
  if (subject === "Physics") return 0;
  if (subject === "Chemistry") return 1;
  return 2;
}

export interface ParsedAdvAnswer {
  kind: QuestionKind;
  correctIndices?: number[];
  correctNumeric?: string;
  numericMin?: number;
  numericMax?: number;
  numericTolerance?: number;
  isDropped?: boolean;
}

export function parseAdvAnswerKey(rawAns: string): ParsedAdvAnswer {
  const trimmed = String(rawAns ?? "").trim();
  if (!trimmed) {
    return { kind: "single" };
  }

  if (/^(?:drop|dropped|bonus)$/i.test(trimmed)) {
    return { kind: "single", isDropped: true };
  }

  // Bracketed numeric or range answer, e.g. "[2520]", "[0.32 to 0.34]", "[3.9 TO 4.1]"
  const bracketMatch = trimmed.match(/^\[(.+)\]$/);
  if (bracketMatch) {
    const inner = bracketMatch[1].trim();
    const rangeMatch = inner.match(
      /^(-?\d+(?:\.\d+)?)\s+(?:to|–|-)\s+(-?\d+(?:\.\d+)?)$/i
    );
    if (rangeMatch) {
      const a = Number(rangeMatch[1]);
      const b = Number(rangeMatch[2]);
      if (Number.isFinite(a) && Number.isFinite(b)) {
        const min = Math.min(a, b);
        const max = Math.max(a, b);
        const mid = (min + max) / 2;
        return {
          kind: "numeric",
          correctNumeric: `${min} to ${max}`,
          numericMin: min,
          numericMax: max,
          numericTolerance: Math.max(0, (max - min) / 2),
          // Keep display accurate
          ...(Number.isFinite(mid) ? {} : {}),
        };
      }
    }
    const singleNum = Number(inner);
    if (Number.isFinite(singleNum)) {
      return {
        kind: "numeric",
        correctNumeric: inner,
        numericMin: singleNum,
        numericMax: singleNum,
        numericTolerance: 0.01,
      };
    }
    return {
      kind: "numeric",
      correctNumeric: inner,
      numericTolerance: 0.01,
    };
  }

  // Bare numeric string (without brackets), e.g. "4" or "2.5"
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    const singleNum = Number(trimmed);
    return {
      kind: "numeric",
      correctNumeric: trimmed,
      numericMin: singleNum,
      numericMax: singleNum,
      numericTolerance: 0.01,
    };
  }

  // Single- or multi-correct letters, e.g. "A", "A,B", "A, C, D", "BD"
  const upper = trimmed.toUpperCase();
  const letters = upper.match(/[A-D]/g);
  if (letters && letters.length > 0 && upper.replace(/[A-D,\s]/g, "") === "") {
    const uniqueIndices = Array.from(
      new Set(letters.map((ch) => ch.charCodeAt(0) - 65))
    ).sort((a, b) => a - b);
    return {
      kind: uniqueIndices.length > 1 ? "multi" : "single",
      correctIndices: uniqueIndices,
    };
  }

  return { kind: "single" };
}

export function mapAdvPaperToQuestions(
  paper: AdvIndexPaper,
  subjectFilter: SubjectFilter = "All"
): JeeQuestion[] {
  const hasKey = hasAdvAnswerKey(paper);
  const shiftLabel = `Paper ${paper.paperNumber}`;
  const mpcSwap = hasMpcBlockSwap(paper);

  const sortedItems = [...paper.items].sort((a, b) => {
    const sa = subjectRank(resolveAdvItemSubject(paper, a, mpcSwap));
    const sb = subjectRank(resolveAdvItemSubject(paper, b, mpcSwap));
    if (sa !== sb) return sa - sb;
    const qa = a.q ?? a.page;
    const qb = b.q ?? b.page;
    if (qa !== qb) return qa - qb;
    if (a.page !== b.page) return a.page - b.page;
    return a.r2_key.localeCompare(b.r2_key);
  });

  const mapped: JeeQuestion[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < sortedItems.length; i++) {
    const item = sortedItems[i];
    const subject = resolveAdvItemSubject(paper, item, mpcSwap);
    if (subjectFilter !== "All" && subject !== subjectFilter) continue;

    const qNum = item.q ?? i + 1;
    const shortSubj =
      subject === "Physics" ? "phy" : subject === "Chemistry" ? "chem" : "math";
    const baseId = `adv-${paper.paper}-${shortSubj}-q${qNum}`;
    const id = seenIds.has(baseId) ? `${baseId}-${i}` : baseId;
    seenIds.add(id);

    const parsed = hasKey ? parseAdvAnswerKey(item.ans) : { kind: "single" as QuestionKind };
    const isKeyPending =
      !parsed.isDropped &&
      !parsed.correctIndices?.length &&
      parsed.correctNumeric === undefined;
    const isNumeric = parsed.kind === "numeric";
    const section: "A" | "B" = isNumeric ? "B" : "A";
    const marksCorrect = parsed.kind === "multi" ? 4 : isNumeric ? 4 : 3;
    const marksWrong = isNumeric ? 0 : parsed.kind === "multi" ? -2 : -1;

    mapped.push({
      id,
      exam: "JEE Advanced",
      year: paper.year,
      shift: shiftLabel,
      subject,
      chapter: subject,
      kind: parsed.kind,
      section,
      difficulty: "Hard",
      marksCorrect,
      marksWrong,
      ...(parsed.kind === "multi" ? { partialMarksPerCorrect: 1 } : {}),
      ...(parsed.isDropped ? { isDropped: true } : {}),
      ...(isKeyPending ? { keyPending: true } : {}),
      officialSource: `JEE Advanced ${paper.year} ${shiftLabel}`,
      imageUrl: buildAdvImageUrl(item.r2_key),
      prompt: "",
      // No option text in adv_index.json — leave undefined so CBT renders crisp A/B/C/D cards
      options: undefined,
      ...(hasKey && parsed.correctIndices ? { correctIndices: parsed.correctIndices } : {}),
      ...(hasKey && parsed.correctNumeric !== undefined
        ? { correctNumeric: parsed.correctNumeric }
        : {}),
      ...(hasKey && parsed.numericMin !== undefined
        ? { numericMin: parsed.numericMin }
        : {}),
      ...(hasKey && parsed.numericMax !== undefined
        ? { numericMax: parsed.numericMax }
        : {}),
      ...(hasKey && parsed.numericTolerance !== undefined
        ? { numericTolerance: parsed.numericTolerance }
        : {}),
      formulaHintTitle: "",
      formulaHint: "",
      solution:
        hasKey && item.ans && !isKeyPending
          ? `Official answer key: ${item.ans}`
          : "Official answer key is pending for this question.",
    });
  }

  return mapped;
}

export function evaluateAdvQuestionResponse(
  q: JeeQuestion,
  resp?: QuestionResponse
): {
  status: "correct" | "incorrect" | "unattempted";
  marks: number;
  isPartial?: boolean;
  isBonus?: boolean;
} {
  if (q.isDropped) {
    return { status: "correct", marks: q.marksCorrect, isBonus: true };
  }
  if (!resp) return { status: "unattempted", marks: 0 };

  if (q.kind === "numeric") {
    const raw = resp.numericValue.trim();
    if (!raw) return { status: "unattempted", marks: 0 };
    const val = Number(raw);
    if (!Number.isFinite(val)) return { status: "incorrect", marks: q.marksWrong };

    if (
      typeof q.numericMin === "number" &&
      typeof q.numericMax === "number" &&
      Number.isFinite(q.numericMin) &&
      Number.isFinite(q.numericMax)
    ) {
      const eps = 1e-6;
      const hit = val >= q.numericMin - eps && val <= q.numericMax + eps;
      return hit
        ? { status: "correct", marks: q.marksCorrect }
        : { status: "incorrect", marks: q.marksWrong };
    }

    const target = Number(q.correctNumeric ?? "NaN");
    const tol = q.numericTolerance ?? 0.01;
    if (Number.isFinite(target) && Math.abs(val - target) <= tol) {
      return { status: "correct", marks: q.marksCorrect };
    }
    return { status: "incorrect", marks: q.marksWrong };
  }

  if (resp.selectedIndices.length === 0) {
    return { status: "unattempted", marks: 0 };
  }

  const correctSet = new Set(q.correctIndices ?? []);
  const selectedUnique = Array.from(new Set(resp.selectedIndices));
  const selSorted = [...selectedUnique].sort().join(",");
  const ansSorted = [...correctSet].sort().join(",");

  if (selSorted === ansSorted) {
    return { status: "correct", marks: q.marksCorrect };
  }

  if (q.kind === "multi") {
    const hasWrong = selectedUnique.some((idx) => !correctSet.has(idx));
    if (!hasWrong && selectedUnique.length > 0) {
      const perCorrect = q.partialMarksPerCorrect ?? 1;
      return {
        status: "correct",
        marks: Math.min(q.marksCorrect, selectedUnique.length * perCorrect),
        isPartial: true,
      };
    }
  }

  return { status: "incorrect", marks: q.marksWrong };
}

export function getSortedAdvScanItems(paper: AdvIndexPaper): AdvIndexItem[] {
  return [...paper.items].sort((a, b) => {
    if (a.page !== b.page) return a.page - b.page;
    return a.r2_key.localeCompare(b.r2_key);
  });
}

export interface AdvSortedAnswerKeyEntry {
  r2_key: string;
  subject: SubjectName;
  q: number;
  ans: string;
}

export function getSortedAdvAnswerKeys(
  paper: AdvIndexPaper
): AdvSortedAnswerKeyEntry[] {
  const dict = paper.question_answer_keys;
  if (!dict) return [];
  return Object.entries(dict)
    .map(([r2Key, entry], idx) => {
      const resolvedKey = entry.r2_key || r2Key;
      const subject = mapSubjectCodeToName(entry.subject, undefined, resolvedKey);
      const q =
        typeof entry.q === "number" && Number.isFinite(entry.q) && entry.q > 0
          ? entry.q
          : idx + 1;
      return {
        r2_key: resolvedKey,
        subject,
        q,
        ans: String(entry.ans ?? "").trim(),
      };
    })
    .sort((a, b) => {
      const sa = subjectRank(a.subject);
      const sb = subjectRank(b.subject);
      if (sa !== sb) return sa - sb;
      if (a.q !== b.q) return a.q - b.q;
      return a.r2_key.localeCompare(b.r2_key);
    });
}

export function buildAdvScanQuestionId(paperId: string, r2Key: string): string {
  return `adv-scan-${paperId}-${r2Key}`;
}

export function mapAdvScanAnswerKeysToQuestions(
  paper: AdvIndexPaper
): JeeQuestion[] {
  const entries = getSortedAdvAnswerKeys(paper);
  const shiftLabel = `Paper ${paper.paperNumber}`;
  const seenIds = new Set<string>();

  return entries.map((entry, idx) => {
    const parsed = parseAdvAnswerKey(entry.ans);
    const isKeyPending =
      !parsed.isDropped &&
      !parsed.correctIndices?.length &&
      parsed.correctNumeric === undefined;
    const isNumeric = parsed.kind === "numeric";
    const section: "A" | "B" = isNumeric ? "B" : "A";
    const marksCorrect = parsed.kind === "multi" ? 4 : isNumeric ? 4 : 3;
    const marksWrong = isNumeric ? 0 : parsed.kind === "multi" ? -2 : -1;
    const baseId = buildAdvScanQuestionId(paper.paper, entry.r2_key);
    const id = seenIds.has(baseId) ? `${baseId}-idx-${idx}` : baseId;
    seenIds.add(id);

    return {
      id,
      exam: "JEE Advanced",
      year: paper.year,
      shift: shiftLabel,
      subject: entry.subject,
      chapter: entry.subject,
      kind: parsed.kind,
      section,
      difficulty: "Hard",
      marksCorrect,
      marksWrong,
      ...(parsed.kind === "multi" ? { partialMarksPerCorrect: 1 } : {}),
      ...(parsed.isDropped ? { isDropped: true } : {}),
      ...(isKeyPending ? { keyPending: true } : {}),
      officialSource: `JEE Advanced ${paper.year} ${shiftLabel} · Full Page Scan`,
      prompt: `Q${entry.q} (${entry.subject} — refer to the ${paper.year} ${shiftLabel} scanned booklet)`,
      options: undefined,
      ...(parsed.correctIndices ? { correctIndices: parsed.correctIndices } : {}),
      ...(parsed.correctNumeric !== undefined
        ? { correctNumeric: parsed.correctNumeric }
        : {}),
      ...(parsed.numericMin !== undefined ? { numericMin: parsed.numericMin } : {}),
      ...(parsed.numericMax !== undefined ? { numericMax: parsed.numericMax } : {}),
      ...(parsed.numericTolerance !== undefined
        ? { numericTolerance: parsed.numericTolerance }
        : {}),
      formulaHintTitle: "",
      formulaHint: "",
      solution:
        entry.ans && !isKeyPending
          ? `Official answer key: ${entry.ans}`
          : "Official answer key is pending for this question.",
    };
  });
}


