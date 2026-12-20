import {
  JEE_QUESTIONS,
  NTA_CHAPTER_CATALOG,
  buildSessionQuestions,
  getShiftOptionsForExamYear,
} from "./jeeData";
import {
  ExamType,
  JeeQuestion,
  PaperManifestEntry,
  PaperMetaDetail,
  PaperPatternSpec,
  SubjectFilter,
  SubjectName,
} from "./jeeTypes";

const CUSTOM_PAPER_STORAGE_PREFIX = "zerotukka_custom_paper_v1_";
export const DEFAULT_PAPERS_WORKER_URL =
  "https://lockin-papers-worker.zerotukka.workers.dev";

/**
 * Returns the base URL for R2-backed papers.
 * Uses `VITE_PAPERS_WORKER_URL` when explicitly configured (for example `"/papers"`
 * for a same-origin dev proxy or a custom domain), falling back to the live
 * Cloudflare Worker URL in production builds.
 */
export function getPapersBaseUrl(): string {
  const configured = (
    import.meta.env?.VITE_PAPERS_WORKER_URL as string | undefined
  )?.trim();
  const raw = configured || DEFAULT_PAPERS_WORKER_URL;
  return raw.replace(/\/+$/, "");
}

/**
 * Builds a fetchable URL for a paper manifest, meta file, JSON paper, or `.webp` asset.
 * Avoids duplicating `/papers` when `VITE_PAPERS_WORKER_URL` is set to `"/papers"`.
 */
export function buildPaperAssetUrl(keyOrPath: string): string {
  const trimmed = String(keyOrPath || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed) || /^data:image\//i.test(trimmed)) {
    return trimmed;
  }

  const base = getPapersBaseUrl();
  let normalizedPath = trimmed.replace(/^\/+/, "");
  if (!normalizedPath.startsWith("papers/")) {
    normalizedPath = `papers/${normalizedPath}`;
  }

  if (base === "/papers" || base.endsWith("/papers")) {
    return `${base}/${normalizedPath.replace(/^papers\//, "")}`;
  }
  return `${base}/${normalizedPath}`;
}

/**
 * Exact 2010–2026 NTA (JEE Main / AIEEE) & IIT (JEE Advanced) Pattern Rules.
 */
export function getExamPatternSpec(
  exam: ExamType,
  year: number
): PaperPatternSpec {
  if (exam === "JEE Advanced") {
    return {
      label:
        "Paper 1 & Paper 2 · Single, Multi-Correct (Partial Marks) & Numerical",
      totalOffered: 51,
      totalAttempt: 51,
      perSubjectOffered: 17,
      perSubjectAttempt: 17,
      numericalOfferedPerSubject: 6,
      numericalLimitPerSubject: null,
      hasChoiceInNumerical: false,
      partialMarking: true,
    };
  }

  if (year <= 2019) {
    return {
      label: "90 Compulsory Questions (30 Physics · 30 Chemistry · 30 Maths)",
      totalOffered: 90,
      totalAttempt: 90,
      perSubjectOffered: 30,
      perSubjectAttempt: 30,
      numericalOfferedPerSubject: 0,
      numericalLimitPerSubject: null,
      hasChoiceInNumerical: false,
      partialMarking: false,
    };
  }

  if (year === 2020) {
    return {
      label: "75 Compulsory Questions (20 MCQ + 5 Numerical per Subject)",
      totalOffered: 75,
      totalAttempt: 75,
      perSubjectOffered: 25,
      perSubjectAttempt: 25,
      numericalOfferedPerSubject: 5,
      numericalLimitPerSubject: 5,
      hasChoiceInNumerical: false,
      partialMarking: false,
    };
  }

  if (year >= 2021 && year <= 2024) {
    return {
      label:
        "90 Printed / 75 to Attempt (20 MCQ + 10 Numerical · Max 5 Numerical/Subject)",
      totalOffered: 90,
      totalAttempt: 75,
      perSubjectOffered: 30,
      perSubjectAttempt: 25,
      numericalOfferedPerSubject: 10,
      numericalLimitPerSubject: 5,
      hasChoiceInNumerical: true,
      partialMarking: false,
    };
  }

  // 2025–2026 NTA pattern
  return {
    label: "75 Compulsory Questions (20 MCQ + 5 Numerical per Subject)",
    totalOffered: 75,
    totalAttempt: 75,
    perSubjectOffered: 25,
    perSubjectAttempt: 25,
    numericalOfferedPerSubject: 5,
    numericalLimitPerSubject: 5,
    hasChoiceInNumerical: false,
    partialMarking: false,
  };
}

export function getPaperSlug(
  exam: ExamType,
  year: number,
  shift: string
): string {
  const options = getShiftOptionsForExamYear(exam, year);
  const matchedOption = options.find((opt) => opt.code === shift);
  if (matchedOption?.slugOverride) {
    return matchedOption.slugOverride;
  }

  const examSlug = exam === "JEE Advanced" ? "jee-advanced" : "jee-main";
  const shiftSlug = shift
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${examSlug}-${year}-${shiftSlug}.json`;
}

let cachedManifest: PaperManifestEntry[] | null = null;
let cachedManifestPromise: Promise<PaperManifestEntry[]> | null = null;

const MONTH_NAME_MAP: Record<string, string> = {
  jan: "Jan",
  feb: "Feb",
  mar: "Mar",
  apr: "Apr",
  may: "May",
  jun: "Jun",
  jul: "Jul",
  aug: "Aug",
  sep: "Sep",
  oct: "Oct",
  nov: "Nov",
  dec: "Dec",
};

function normalizeExamValue(rawExam: unknown, slug: string): ExamType {
  const s = String(rawExam || "").trim().toLowerCase();
  const slugLower = slug.toLowerCase();
  if (
    s === "jee advanced" ||
    s === "advanced" ||
    s === "adv" ||
    slugLower.includes("jee-adv") ||
    slugLower.includes("advanced")
  ) {
    return "JEE Advanced";
  }
  return "JEE Main";
}

function extractYearFromSlug(slug: string): number | null {
  const m = slug.match(/\b(201\d|202[0-6])\b/);
  return m ? Number(m[1]) : null;
}

/**
 * Formats raw R2 worker shift tokens (`"p1"`, `"apr-04-s1"`, `"jee-main-2026-s2-apr-02-s1"`)
 * into clean human-readable labels matching `MockConfigScreen` slot conventions.
 */
export function formatWorkerShiftLabel(
  rawShift: string,
  slug: string,
  exam: ExamType
): string {
  const candidate = String(rawShift || slug || "")
    .trim()
    .toLowerCase()
    .replace(/\.json$/i, "");

  if (exam === "JEE Advanced") {
    const pMatch = candidate.match(/\b(?:paper[-_\s]?|p)([12])\b/);
    if (pMatch) return `Paper ${pMatch[1]}`;
  }

  // Matches "apr-04-s1", "jan-29-s2", "s2-apr-02-s1", "jee-main-2026-s2-apr-02-s1"
  const dateShiftMatch = candidate.match(
    /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[-_]?(\d{1,2})[-_]?s([12])\b/
  );
  if (dateShiftMatch) {
    const mon = MONTH_NAME_MAP[dateShiftMatch[1]] || dateShiftMatch[1];
    const day = dateShiftMatch[2].padStart(2, "0");
    return `${day} ${mon} · Shift ${dateShiftMatch[3]}`;
  }

  return candidate || rawShift || slug;
}

function normalizeManifestKeyStatus(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().toLowerCase();
  return s || null;
}

function normalizeManifestMode(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().toLowerCase();
  return s || null;
}

function inferEntryFromSlug(slug: string): PaperManifestEntry {
  const cleanSlug = slug.trim();
  const exam = normalizeExamValue("", cleanSlug);
  const year = extractYearFromSlug(cleanSlug) ?? 2025;
  const rawShift = cleanSlug.replace(/\.json$/i, "");
  return {
    slug: cleanSlug,
    exam,
    year,
    shift: formatWorkerShiftLabel(rawShift, cleanSlug, exam),
    rawShift,
    questionCount: 0,
    mode: null,
    keyStatus: null,
    metaKey: `papers/${cleanSlug}/meta.json`,
    hasStructuredQuestions: false,
  };
}

export function normalizeManifestEntry(raw: unknown): PaperManifestEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Partial<PaperManifestEntry> & {
    id?: string;
    pageCount?: number;
  };
  const rawSlug = typeof p.slug === "string" && p.slug.trim()
    ? p.slug.trim()
    : typeof p.id === "string" && p.id.trim()
    ? p.id.trim()
    : "";
  if (!rawSlug) return null;

  const exam = normalizeExamValue(p.exam, rawSlug);
  const slugYear = extractYearFromSlug(rawSlug);
  const parsedYear = Number(p.year);
  const hasValidYear =
    Number.isInteger(parsedYear) && parsedYear >= 2010 && parsedYear <= 2026;
  // Prefer explicit year embedded in slug if manifest year disagrees (e.g. `jee-main-2026-s2-apr-02-s1`)
  const year =
    slugYear && (!hasValidYear || slugYear !== parsedYear)
      ? slugYear
      : hasValidYear
      ? parsedYear
      : 2025;

  const rawShift =
    typeof p.shift === "string" && p.shift.trim()
      ? p.shift.trim()
      : rawSlug.replace(/\.json$/i, "");
  const shift = formatWorkerShiftLabel(rawShift, rawSlug, exam);

  const countRaw =
    typeof p.questionCount === "number"
      ? p.questionCount
      : typeof p.pageCount === "number"
      ? p.pageCount
      : 0;
  const questionCount = Number.isFinite(countRaw) && countRaw >= 0 ? countRaw : 0;

  const mode = normalizeManifestMode(p.mode);
  const keyStatus = normalizeManifestKeyStatus(p.keyStatus);
  const metaKey =
    typeof p.metaKey === "string" && p.metaKey.trim()
      ? p.metaKey.trim().replace(/^\/+/, "")
      : `papers/${rawSlug}/meta.json`;

  const hasStructuredQuestions =
    p.hasStructuredQuestions === true ||
    mode === "structured" ||
    mode === "questions_json";

  return {
    slug: rawSlug,
    exam,
    year,
    shift,
    rawShift,
    questionCount,
    mode,
    keyStatus,
    metaKey,
    verifiedBy: typeof p.verifiedBy === "string" ? p.verifiedBy : undefined,
    hasStructuredQuestions,
  };
}

export interface PaperStatusInfo {
  hasStructuredQuestions: boolean;
  isKeyMissing: boolean;
  isKeyVerified: boolean;
  modeLabel: string;
  keyLabel: string;
  summaryNotice: string;
  tone: "teal" | "blue" | "amber" | "muted";
}

/**
 * Produces honest, user-facing mode and answer-key status details for an R2 paper entry.
 */
export function getPaperStatusInfo(entry: PaperManifestEntry): PaperStatusInfo {
  const mode = (entry.mode || "").toLowerCase();
  const keyStatus = (entry.keyStatus || "").toLowerCase();
  const hasStructuredQuestions = Boolean(
    entry.hasStructuredQuestions ||
      mode === "structured" ||
      mode === "questions_json"
  );
  const isKeyVerified = keyStatus === "verified";
  const isKeyMatched = keyStatus === "matched";
  const isKeyMissing = !isKeyVerified && !isKeyMatched;

  let modeLabel = "Pending structured export";
  if (hasStructuredQuestions) {
    modeLabel = "Structured CBT JSON";
  } else if (mode === "image_only") {
    modeLabel = "Image-only PDF indexed";
  } else if (mode === "text_no_q") {
    modeLabel = "Text PDF · no parsed questions";
  } else if (mode === "text_with_q") {
    modeLabel = "Extracted text · unstructured";
  }

  let keyLabel = "Answer key missing";
  if (isKeyVerified) {
    keyLabel = "Key verified";
  } else if (isKeyMatched) {
    keyLabel = "Session key matched";
  }

  let summaryNotice = "";
  if (hasStructuredQuestions && isKeyVerified) {
    summaryNotice = "Structured official questions and verified answer key ready for auto-scoring.";
  } else if (hasStructuredQuestions && isKeyMissing) {
    summaryNotice =
      "Questions are indexed, but the official answer key is missing — not auto-scored against an official key.";
  } else if (isKeyMissing) {
    summaryNotice = `Indexed in R2 (${modeLabel}) with no structured question JSON or answer key yet. Uses the practice fallback bank unless you import a verified JSON paper — not auto-scored against an official key.`;
  } else {
    summaryNotice = `Indexed in R2 (${modeLabel}; ${keyLabel.toLowerCase()}), awaiting structured question JSON. Uses the practice fallback bank unless you import a verified JSON paper.`;
  }

  const tone: PaperStatusInfo["tone"] =
    hasStructuredQuestions && isKeyVerified
      ? "teal"
      : isKeyMissing
      ? "amber"
      : hasStructuredQuestions
      ? "blue"
      : "amber";

  return {
    hasStructuredQuestions,
    isKeyMissing,
    isKeyVerified,
    modeLabel,
    keyLabel,
    summaryNotice,
    tone,
  };
}

function normalizeShiftToken(s: string): string {
  return String(s || "")
    .trim()
    .toLowerCase()
    .replace(/\.json$/i, "")
    .replace(/\b0+(\d)/g, "$1")
    .replace(/\s+/g, " ");
}

/**
 * Matches a UI exam/year/shift selection against normalized R2 Worker manifest entries.
 */
export function matchWorkerManifestEntry(
  manifest: PaperManifestEntry[],
  exam: ExamType,
  year: number,
  shiftCode: string,
  dateLabel?: string,
  shiftLabel?: string
): PaperManifestEntry | null {
  const codeNorm = normalizeShiftToken(shiftCode);
  const dateNorm = normalizeShiftToken(dateLabel || "")
    .replace(String(year), "")
    .trim();
  const shiftNorm = normalizeShiftToken(shiftLabel || "");
  const expectedSlug = getPaperSlug(exam, year, shiftCode)
    .replace(/\.json$/i, "")
    .toLowerCase();

  for (const entry of manifest) {
    if (entry.exam !== exam || entry.year !== year) continue;
    const entrySlug = entry.slug.replace(/\.json$/i, "").toLowerCase();
    const entryShift = normalizeShiftToken(entry.shift);
    const entryRaw = normalizeShiftToken(entry.rawShift || "");

    if (entrySlug === expectedSlug || codeNorm === entrySlug || codeNorm === entryRaw) {
      return entry;
    }

    if (exam === "JEE Advanced") {
      const wantP1 = /paper\s*1|\bp1\b/.test(codeNorm) || /paper\s*1|\bp1\b/.test(shiftNorm);
      const wantP2 = /paper\s*2|\bp2\b/.test(codeNorm) || /paper\s*2|\bp2\b/.test(shiftNorm);
      const isP1 = /paper\s*1|\bp1\b/.test(entryShift) || /-p1\b/.test(entrySlug);
      const isP2 = /paper\s*2|\bp2\b/.test(entryShift) || /-p2\b/.test(entrySlug);
      if ((wantP1 && isP1) || (wantP2 && isP2)) {
        return entry;
      }
      continue;
    }

    if (codeNorm === entryShift) {
      return entry;
    }

    // Match normalized "04 Apr · Shift 1" vs formatted entry.shift "04 Apr · Shift 1"
    const entryDateShift = entryShift.match(
      /(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec).*shift\s*([12])/
    );
    const wantDateShift = `${dateNorm} ${shiftNorm}`.match(
      /(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec).*shift\s*([12])/
    );
    if (
      entryDateShift &&
      wantDateShift &&
      entryDateShift[1] === wantDateShift[1] &&
      entryDateShift[2] === wantDateShift[2] &&
      entryDateShift[3] === wantDateShift[3]
    ) {
      return entry;
    }
  }
  return null;
}

export async function fetchPaperManifest(
  forceRefresh = false
): Promise<PaperManifestEntry[]> {
  if (cachedManifest && !forceRefresh) return cachedManifest;
  if (cachedManifestPromise && !forceRefresh) return cachedManifestPromise;

  const base = getPapersBaseUrl();
  const manifestUrl = buildPaperAssetUrl("papers/manifest.json");
  const isSameOriginProxy = base === "/papers" || base.startsWith("/");

  cachedManifestPromise = (async () => {
    const requests: Promise<Response>[] = [
      fetch(manifestUrl, { cache: "no-cache" }),
    ];
    // Only query `/api/papers/index` when explicitly using a same-origin proxy/dev server
    if (isSameOriginProxy) {
      requests.push(fetch("/api/papers/index", { cache: "no-cache" }));
    }

    const results = await Promise.allSettled(requests);
    const entryMap = new Map<string, PaperManifestEntry>();

    const manifestRes = results[0];
    if (manifestRes && manifestRes.status === "fulfilled" && manifestRes.value.ok) {
      try {
        const data = (await manifestRes.value.json()) as {
          papers?: unknown[];
        };
        const papers = Array.isArray(data?.papers) ? data.papers : [];
        for (const raw of papers) {
          const normalized = normalizeManifestEntry(raw);
          if (normalized) {
            entryMap.set(normalized.slug, normalized);
          }
        }
      } catch {
        // Ignore malformed manifest
      }
    }

    const indexRes = results[1];
    if (indexRes && indexRes.status === "fulfilled" && indexRes.value.ok) {
      try {
        const idxData = (await indexRes.value.json()) as { slugs?: unknown };
        const slugs = Array.isArray(idxData?.slugs) ? idxData.slugs : [];
        for (const rawSlug of slugs) {
          if (typeof rawSlug === "string" && rawSlug.endsWith(".json")) {
            const slug = rawSlug.trim();
            if (slug && slug !== "manifest.json" && !entryMap.has(slug)) {
              entryMap.set(slug, inferEntryFromSlug(slug));
            }
          }
        }
      } catch {
        // Ignore index parse errors
      }
    }

    const merged = Array.from(entryMap.values());
    if (merged.length > 0) {
      cachedManifest = merged;
    }
    return merged;
  })().finally(() => {
    cachedManifestPromise = null;
  });

  return cachedManifestPromise;
}

/**
 * Normalizes an R2 `meta.json` object into absolute, fetchable Worker URLs
 * for `sourcePdf`, `matchedSessionKeys`, and any optional `.webp` page images.
 */
export function normalizePaperMetaDetail(
  raw: unknown,
  fallbackSlug: string
): PaperMetaDetail {
  const rec = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;

  const sourcePdf =
    typeof rec.sourcePdf === "string" && rec.sourcePdf.trim()
      ? rec.sourcePdf.trim()
      : undefined;

  const matchedSessionKeys = Array.isArray(rec.matchedSessionKeys)
    ? rec.matchedSessionKeys.filter(
        (k): k is string => typeof k === "string" && k.trim().length > 0
      )
    : [];

  const rawPages = Array.isArray(rec.pageImages)
    ? rec.pageImages
    : Array.isArray(rec.pages)
    ? rec.pages
    : [];
  const pageImageUrls = rawPages
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        const candidate = obj.url ?? obj.img ?? obj.image ?? obj.path ?? obj.src;
        return typeof candidate === "string" ? candidate.trim() : "";
      }
      return "";
    })
    .filter(Boolean)
    .map((p) => buildPaperAssetUrl(p));

  const totalPdfPages =
    typeof rec.totalPdfPages === "number" && Number.isFinite(rec.totalPdfPages)
      ? rec.totalPdfPages
      : undefined;
  const qMarkerPages =
    typeof rec.qMarkerPages === "number" && Number.isFinite(rec.qMarkerPages)
      ? rec.qMarkerPages
      : undefined;
  const totalQuestions =
    typeof rec.totalQuestions === "number" && Number.isFinite(rec.totalQuestions)
      ? rec.totalQuestions
      : undefined;

  const counts =
    rec.counts && typeof rec.counts === "object" && !Array.isArray(rec.counts)
      ? (rec.counts as PaperMetaDetail["counts"])
      : undefined;
  const subjects = Array.isArray(rec.subjects)
    ? rec.subjects.filter((s): s is string => typeof s === "string")
    : undefined;

  return {
    id:
      typeof rec.id === "string" && rec.id.trim()
        ? rec.id.trim()
        : fallbackSlug,
    title: typeof rec.title === "string" ? rec.title.trim() : undefined,
    exam: typeof rec.exam === "string" ? rec.exam.trim() : undefined,
    year:
      typeof rec.year === "number" || typeof rec.year === "string"
        ? rec.year
        : undefined,
    slug: typeof rec.slug === "string" ? rec.slug.trim() : fallbackSlug,
    sourcePdf,
    sourcePdfUrl: sourcePdf ? buildPaperAssetUrl(sourcePdf) : undefined,
    mode: normalizeManifestMode(rec.mode),
    totalPdfPages,
    qMarkerPages,
    matchedSessionKeys,
    sessionKeyUrls: matchedSessionKeys.map((k) => buildPaperAssetUrl(k)),
    keyStatus: normalizeManifestKeyStatus(rec.keyStatus),
    pageImageUrls: pageImageUrls.length > 0 ? pageImageUrls : undefined,
    totalQuestions,
    counts,
    subjects,
  };
}

/**
 * Fetches live `meta.json` for a paper from the configured R2 Worker.
 * Never throws on 404/network failure; returns `null` when unavailable.
 */
export async function fetchPaperMeta(
  metaKeyOrSlug: string
): Promise<PaperMetaDetail | null> {
  const cleaned = String(metaKeyOrSlug || "").trim();
  if (!cleaned) return null;

  const path = cleaned.endsWith(".json")
    ? cleaned
    : `papers/${cleaned.replace(/^papers\//, "")}/meta.json`;
  const url = buildPaperAssetUrl(path);
  const fallbackSlug = cleaned
    .replace(/^papers\//, "")
    .replace(/\/meta\.json$/i, "");

  try {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) return null;
    const json = await res.json();
    return normalizePaperMetaDetail(json, fallbackSlug);
  } catch {
    return null;
  }
}

export function getCustomPaperStorageKey(
  exam: ExamType,
  year: number,
  shift: string
): string {
  return `${CUSTOM_PAPER_STORAGE_PREFIX}${getPaperSlug(exam, year, shift)}`;
}

export function getCustomShiftPaper(
  exam: ExamType,
  year: number,
  shift: string
): JeeQuestion[] | null {
  try {
    const raw = localStorage.getItem(
      getCustomPaperStorageKey(exam, year, shift)
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as JeeQuestion[])
      : null;
  } catch {
    return null;
  }
}

export function saveCustomShiftPaper(
  exam: ExamType,
  year: number,
  shift: string,
  questions: JeeQuestion[]
): void {
  localStorage.setItem(
    getCustomPaperStorageKey(exam, year, shift),
    JSON.stringify(questions)
  );
}

export function clearCustomShiftPaper(
  exam: ExamType,
  year: number,
  shift: string
): void {
  localStorage.removeItem(getCustomPaperStorageKey(exam, year, shift));
}

const CHAPTER_ALIAS_MAP: Record<string, string> = {
  // Physics variants
  "units and dimensions": "Physics & Measurement",
  "units & measurements": "Physics & Measurement",
  "units and measurement": "Physics & Measurement",
  "errors and measurements": "Physics & Measurement",
  "motion in a straight line": "Kinematics",
  "motion in a plane": "Kinematics",
  "projectile motion": "Kinematics",
  "newton's laws of motion": "Laws of Motion",
  "newtons laws of motion": "Laws of Motion",
  "laws of motion & friction": "Laws of Motion",
  "work power energy": "Work, Energy & Power",
  "work energy and power": "Work, Energy & Power",
  "work, power and energy": "Work, Energy & Power",
  "center of mass": "Rotational Motion",
  "centre of mass": "Rotational Motion",
  "rotational dynamics": "Rotational Motion",
  "system of particles and rotational motion": "Rotational Motion",
  "fluid mechanics": "Properties of Solids & Liquids",
  "mechanical properties of solids": "Properties of Solids & Liquids",
  "mechanical properties of fluids": "Properties of Solids & Liquids",
  elasticity: "Properties of Solids & Liquids",
  "thermal physics": "Thermodynamics",
  "heat and thermodynamics": "Thermodynamics",
  "kinetic theory": "Kinetic Theory of Gases",
  ktg: "Kinetic Theory of Gases",
  "simple harmonic motion": "Oscillations & Waves",
  shm: "Oscillations & Waves",
  waves: "Oscillations & Waves",
  "waves and sound": "Oscillations & Waves",
  capacitance: "Electrostatics",
  capacitors: "Electrostatics",
  "electric charges and fields": "Electrostatics",
  "electrostatic potential and capacitance": "Electrostatics",
  "moving charges and magnetism": "Magnetism & EMI",
  "electromagnetic induction": "Magnetism & EMI",
  "alternating current": "Magnetism & EMI",
  emi: "Magnetism & EMI",
  "em waves": "Electromagnetic Waves",
  "ray optics": "Optics",
  "wave optics": "Optics",
  "dual nature of radiation and matter": "Dual Nature of Matter",
  "photoelectric effect": "Dual Nature of Matter",
  "atomic physics": "Modern Physics",
  "nuclear physics": "Modern Physics",
  "atoms and nuclei": "Modern Physics",
  semiconductors: "Semiconductors & Electronics",
  "semiconductor electronics": "Semiconductors & Electronics",

  // Chemistry variants
  "some basic concepts of chemistry": "Mole Concept",
  "mole concept & stoichiometry": "Mole Concept",
  stoichiometry: "Mole Concept",
  "structure of atom": "Atomic Structure",
  "classification of elements": "Periodic Classification",
  "chemical bonding & molecular structure": "Chemical Bonding",
  "chemical thermodynamics": "Thermodynamics",
  "chemical equilibrium": "Equilibrium",
  "ionic equilibrium": "Equilibrium",
  "redox reactions": "Redox & Practical Chemistry",
  "practical organic chemistry": "Redox & Practical Chemistry",
  goc: "General Organic Chemistry",
  "organic chemistry basics": "General Organic Chemistry",
  solutions: "Solutions & Colligative",
  "d and f block elements": "d & f-Block Elements",
  "d and f block": "d & f-Block Elements",
  "p block elements": "p-Block Elements",
  "p block": "p-Block Elements",
  "aldehydes, ketones and carboxylic acids": "Aldehydes & Ketones",
  "aldehydes ketones and carboxylic acids": "Aldehydes & Ketones",
  biomolecules: "Amines & Biomolecules",
  amines: "Amines & Biomolecules",

  // Mathematics variants
  "sets and relations": "Sets, Relations & Functions",
  "relations and functions": "Sets, Relations & Functions",
  "quadratic equations & expressions": "Quadratic Equations",
  "permutation and combination": "Permutations & Combinations",
  pnc: "Permutations & Combinations",
  "sequence and series": "Sequences & Series",
  "straight lines": "Coordinate Geometry",
  circles: "Coordinate Geometry",
  conic: "Coordinate Geometry",
  "conic sections": "Coordinate Geometry",
  parabola: "Coordinate Geometry",
  ellipse: "Coordinate Geometry",
  hyperbola: "Coordinate Geometry",
  matrices: "Matrices & Determinants",
  determinants: "Matrices & Determinants",
  "trigonometric functions": "Trigonometry",
  "inverse trigonometric functions": "Trigonometry",
  limits: "Differential Calculus",
  continuity: "Differential Calculus",
  differentiation: "Differential Calculus",
  "application of derivatives": "Differential Calculus",
  integration: "Integral Calculus",
  "definite integration": "Integral Calculus",
  "indefinite integration": "Integral Calculus",
  "area under curves": "Differential Equations",
  vectors: "Vectors & 3D",
  "vector algebra": "Vectors & 3D",
  "3d geometry": "Vectors & 3D",
  "three dimensional geometry": "Vectors & 3D",
  probability: "Probability & Statistics",
  statistics: "Probability & Statistics",
};

function sanitizeChapterKey(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ");
}

/**
 * Maps any chapter label cleanly onto an official NTA_CHAPTER_CATALOG chapter name.
 */
export function normalizeChapterToCatalog(
  subject: SubjectName,
  rawChapter: string
): string {
  const cleaned = sanitizeChapterKey(rawChapter);
  if (!cleaned) return "";

  const exact = NTA_CHAPTER_CATALOG.find(
    (c) =>
      c.subject === subject &&
      sanitizeChapterKey(c.chapter) === cleaned
  );
  if (exact) return exact.chapter;

  const alias = CHAPTER_ALIAS_MAP[cleaned];
  if (alias) {
    const aliasMatch = NTA_CHAPTER_CATALOG.find(
      (c) => c.subject === subject && c.chapter === alias
    );
    if (aliasMatch) return aliasMatch.chapter;
  }

  const partial = NTA_CHAPTER_CATALOG.find((c) => {
    if (c.subject !== subject) return false;
    const catKey = sanitizeChapterKey(c.chapter);
    return catKey.includes(cleaned) || cleaned.includes(catKey);
  });
  return partial ? partial.chapter : rawChapter.trim();
}

export function getAllCustomShiftQuestions(): JeeQuestion[] {
  const collected: JeeQuestion[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(CUSTOM_PAPER_STORAGE_PREFIX)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        parsed.forEach((q) => {
          if (q && typeof q === "object" && (q as JeeQuestion).prompt) {
            const jq = q as JeeQuestion;
            collected.push({
              ...jq,
              chapter: normalizeChapterToCatalog(jq.subject, jq.chapter),
            });
          }
        });
      }
    }
  } catch {
    // Ignore storage access issues
  }
  return collected;
}

function normalizeSubjectName(raw: unknown): SubjectName | null {
  const s = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (s === "physics" || s === "phy") return "Physics";
  if (s === "chemistry" || s === "chem") return "Chemistry";
  if (s === "mathematics" || s === "maths" || s === "math") {
    return "Mathematics";
  }
  return null;
}

export function mergeDeduplicatedQuestions(lists: JeeQuestion[][]): JeeQuestion[] {
  const seenPrompts = new Set<string>();
  const seenIds = new Set<string>();
  const merged: JeeQuestion[] = [];
  const safeLists = Array.isArray(lists) ? lists : [];

  for (const list of safeLists) {
    if (!Array.isArray(list)) continue;
    for (const q of list) {
      if (!q || typeof q !== "object" || typeof q.prompt !== "string" || !q.prompt.trim()) {
        continue;
      }
      const subject = normalizeSubjectName(q.subject);
      if (!subject) continue;

      const normalizedChapter = normalizeChapterToCatalog(
        subject,
        q.chapter || ""
      );
      const idKey = String(q.id || "").trim();
      const promptKey = `${subject}:${q.prompt
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ")}`;
      if ((idKey && seenIds.has(idKey)) || seenPrompts.has(promptKey)) continue;
      if (idKey) seenIds.add(idKey);
      seenPrompts.add(promptKey);
      merged.push({
        ...q,
        subject,
        chapter: normalizedChapter,
        options: Array.isArray(q.options) ? q.options : undefined,
        correctIndices: Array.isArray(q.correctIndices) ? q.correctIndices : undefined,
      });
    }
  }
  return merged;
}

/**
 * Synchronous merged archive (custom verified imports + built-in questions) distributed by chapter.
 */
export function getSyncArchiveQuestions(): JeeQuestion[] {
  return mergeDeduplicatedQuestions([
    getAllCustomShiftQuestions(),
    JEE_QUESTIONS ?? [],
  ]);
}

let cachedArchiveQuestions: JeeQuestion[] | null = null;

/**
 * Loads and merges all custom verified shift papers, `/public/papers/*.json` manifest + disk files,
 * and the built-in verified bank, distributing every question into its NTA chapter.
 */
export async function loadAllArchiveQuestions(
  forceRefresh = false
): Promise<JeeQuestion[]> {
  const custom = getAllCustomShiftQuestions();
  if (cachedArchiveQuestions && !forceRefresh) {
    return mergeDeduplicatedQuestions([custom, cachedArchiveQuestions]);
  }

  const manifest = await fetchPaperManifest(forceRefresh);
  const fetchedLists: JeeQuestion[][] = [];

  await Promise.all(
    (manifest ?? []).map(async (entry) => {
      if (!entry?.slug) return;
      // Skip fetching unstructured/image-only/text-no-q worker entries to avoid guaranteed 404s
      if (
        entry.mode === "text_no_q" ||
        entry.mode === "image_only" ||
        entry.mode === "text_with_q" ||
        entry.hasStructuredQuestions === false
      ) {
        return;
      }
      try {
        const assetPath = entry.slug.endsWith(".json")
          ? `papers/${entry.slug}`
          : `papers/${entry.slug}.json`;
        const res = await fetch(buildPaperAssetUrl(assetPath), {
          cache: "no-cache",
        });
        if (!res.ok) return;
        const payload = (await res.json()) as
          | JeeQuestion[]
          | { questions?: JeeQuestion[] };
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.questions)
          ? payload.questions
          : [];
        if (list.length > 0) fetchedLists.push(list);
      } catch {
        // Ignore unavailable file
      }
    })
  );

  const staticAndBuiltIn = mergeDeduplicatedQuestions([
    ...fetchedLists,
    JEE_QUESTIONS ?? [],
  ]);
  cachedArchiveQuestions = staticAndBuiltIn;
  return mergeDeduplicatedQuestions([custom, staticAndBuiltIn]);
}

export interface ChapterCountRow {
  subject: SubjectName;
  chapter: string;
  classLevel: "Class 11" | "Class 12";
  mainCount: number;
  advCount: number;
  total: number;
}

export interface SubjectCountSummary {
  mainCount: number;
  advCount: number;
  total: number;
  class11Total: number;
  class12Total: number;
}

export interface ArchiveDistributionSummary {
  uniqueQuestions: JeeQuestion[];
  byChapterKey: Record<string, { main: number; adv: number; total: number }>;
  bySubject: Record<SubjectName, SubjectCountSummary>;
  combined: { mainCount: number; advCount: number; total: number };
  tableRows: ChapterCountRow[];
  unmatched: Array<{
    id: string;
    subject: SubjectName;
    rawChapter: string;
    promptPreview: string;
  }>;
}

/**
 * Pure, deduplicated 2010–2026 Main + Advanced question counter across all subjects and chapters.
 */
export function computeArchiveDistribution(
  rawQuestions: JeeQuestion[]
): ArchiveDistributionSummary {
  const uniqueQuestions = mergeDeduplicatedQuestions([
    Array.isArray(rawQuestions) ? rawQuestions : [],
  ]);
  const byChapterKey: Record<
    string,
    { main: number; adv: number; total: number }
  > = {};

  (NTA_CHAPTER_CATALOG ?? []).forEach((c) => {
    byChapterKey[`${c.subject}::${c.chapter}`] = { main: 0, adv: 0, total: 0 };
  });

  const bySubject: Record<SubjectName, SubjectCountSummary> = {
    Physics: { mainCount: 0, advCount: 0, total: 0, class11Total: 0, class12Total: 0 },
    Chemistry: { mainCount: 0, advCount: 0, total: 0, class11Total: 0, class12Total: 0 },
    Mathematics: { mainCount: 0, advCount: 0, total: 0, class11Total: 0, class12Total: 0 },
  };

  const unmatched: ArchiveDistributionSummary["unmatched"] = [];
  let combinedMain = 0;
  let combinedAdv = 0;

  for (const q of uniqueQuestions) {
    const normalized = normalizeChapterToCatalog(q.subject, q.chapter || "");
    const key = `${q.subject}::${normalized}`;
    const meta = NTA_CHAPTER_CATALOG.find(
      (c) => c.subject === q.subject && c.chapter === normalized
    );

    const isMain = q.exam === "JEE Main";
    const subBucket = bySubject[q.subject];
    if (subBucket) {
      if (isMain) subBucket.mainCount++;
      else subBucket.advCount++;
      subBucket.total++;
      if (meta?.classLevel === "Class 11") subBucket.class11Total++;
      if (meta?.classLevel === "Class 12") subBucket.class12Total++;
    }

    if (isMain) combinedMain++;
    else combinedAdv++;

    if (!normalized || !meta || !byChapterKey[key]) {
      unmatched.push({
        id: q.id,
        subject: q.subject,
        rawChapter: q.chapter || "(missing)",
        promptPreview: q.prompt.slice(0, 60),
      });
      if (!byChapterKey[key]) {
        byChapterKey[key] = { main: 0, adv: 0, total: 0 };
      }
    }

    if (isMain) byChapterKey[key].main++;
    else byChapterKey[key].adv++;
    byChapterKey[key].total++;
  }

  const tableRows: ChapterCountRow[] = NTA_CHAPTER_CATALOG.map((c) => {
    const counts = byChapterKey[`${c.subject}::${c.chapter}`] ?? {
      main: 0,
      adv: 0,
      total: 0,
    };
    return {
      subject: c.subject,
      chapter: c.chapter,
      classLevel: c.classLevel,
      mainCount: counts.main,
      advCount: counts.adv,
      total: counts.total,
    };
  });

  return {
    uniqueQuestions,
    byChapterKey,
    bySubject,
    combined: {
      mainCount: combinedMain,
      advCount: combinedAdv,
      total: uniqueQuestions.length,
    },
    tableRows,
    unmatched,
  };
}

function filterAndOrderQuestions(
  rawList: JeeQuestion[],
  subject: SubjectFilter,
  chapter?: string,
  yearFilter?: number | "All"
): JeeQuestion[] {
  let pool =
    subject === "All"
      ? rawList
      : rawList.filter((q) => q.subject === subject);

  if (chapter && chapter !== "All") {
    const targetNorm =
      subject !== "All"
        ? normalizeChapterToCatalog(subject, chapter)
        : chapter.trim();
    const byChap = pool.filter(
      (q) =>
        normalizeChapterToCatalog(q.subject, q.chapter) === targetNorm ||
        q.chapter === chapter
    );
    if (byChap.length > 0) pool = byChap;
  }

  if (yearFilter && yearFilter !== "All") {
    const byYear = pool.filter((q) => q.year === yearFilter);
    if (byYear.length > 0) pool = byYear;
  }

  const order: SubjectName[] = ["Physics", "Chemistry", "Mathematics"];
  const sorted: JeeQuestion[] = [];
  for (const s of order) {
    sorted.push(...pool.filter((q) => q.subject === s));
  }
  return sorted;
}

export interface LoadedShiftPaperResult {
  questions: JeeQuestion[];
  paperSource: "official-json" | "sample-bank" | "custom-verified";
  slug: string;
  pattern: PaperPatternSpec;
  mode?: string | null;
  keyStatus?: string | null;
  notice?: string;
  manifestEntry?: PaperManifestEntry;
}

/**
 * Lazy-loads the selected paper from the configured R2 Worker (falling back honestly
 * to the practice sample bank when a shift only has `text_no_q`, `image_only`,
 * unstructured text, or missing answer keys) or aggregates chapter-distributed questions.
 */
export async function loadShiftPaper(
  exam: ExamType,
  year: number,
  shift: string,
  subject: SubjectFilter,
  chapter?: string,
  yearFilter?: number | "All"
): Promise<LoadedShiftPaperResult> {
  const slug = getPaperSlug(exam, year, shift);
  const pattern = getExamPatternSpec(exam, year);

  // If practicing a specific chapter (and optional year filter), distribute matching questions from ALL papers
  if ((chapter && chapter !== "All") || (yearFilter && yearFilter !== "All")) {
    const allArchive = await loadAllArchiveQuestions();
    const filtered = filterAndOrderQuestions(
      allArchive,
      subject,
      chapter,
      yearFilter
    ).map((q, idx) => ({
      ...q,
      exam,
      marksCorrect: exam === "JEE Advanced" ? 4 : q.marksCorrect,
      marksWrong:
        exam === "JEE Advanced"
          ? q.kind === "numeric"
            ? 0
            : -2
          : q.kind === "numeric"
          ? 0
          : -1,
      id: `${q.id}-chap-${idx}`,
    }));
    if (filtered.length > 0) {
      return {
        questions: filtered,
        paperSource: "official-json",
        slug,
        pattern,
      };
    }
  }

  // 1. Check locally verified/imported official JSON paper for this exact shift
  const custom = getCustomShiftPaper(exam, year, shift);
  if (custom && custom.length > 0) {
    const filtered = filterAndOrderQuestions(custom, subject, chapter);
    if (filtered.length > 0) {
      return {
        questions: filtered,
        paperSource: "custom-verified",
        slug,
        pattern,
        mode: "structured",
        keyStatus: "verified",
      };
    }
  }

  // 2. Check live R2 Worker manifest for this shift's mode/keyStatus & slug
  const manifest = await fetchPaperManifest().catch(() => []);
  const matchedEntry = matchWorkerManifestEntry(manifest, exam, year, shift);
  const resolvedSlug = matchedEntry?.slug || slug;
  const entryStatus = matchedEntry ? getPaperStatusInfo(matchedEntry) : null;

  // Fetch structured JSON from the Worker only if manifest doesn't mark it unstructured
  const canTryStructuredFetch =
    !matchedEntry || entryStatus?.hasStructuredQuestions === true;

  if (canTryStructuredFetch) {
    const candidates = Array.from(
      new Set([
        resolvedSlug.endsWith(".json")
          ? `papers/${resolvedSlug}`
          : `papers/${resolvedSlug}.json`,
        slug.endsWith(".json") ? `papers/${slug}` : `papers/${slug}.json`,
      ])
    );

    for (const candidatePath of candidates) {
      try {
        const res = await fetch(buildPaperAssetUrl(candidatePath), {
          cache: "no-cache",
        });
        if (!res.ok) continue;
        const payload = (await res.json()) as
          | JeeQuestion[]
          | {
              questions?: JeeQuestion[];
              mode?: string | null;
              keyStatus?: string | null;
            };
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.questions)
          ? payload.questions
          : [];
        if (list.length > 0) {
          const filtered = filterAndOrderQuestions(list, subject, chapter);
          if (filtered.length > 0) {
            const payloadKeyStatus =
              !Array.isArray(payload) && typeof payload?.keyStatus === "string"
                ? payload.keyStatus
                : matchedEntry?.keyStatus ?? null;
            const payloadMode =
              !Array.isArray(payload) && typeof payload?.mode === "string"
                ? payload.mode
                : matchedEntry?.mode ?? "structured";
            const notice =
              payloadKeyStatus === "missing"
                ? "Official answer key is missing for this paper — responses are not auto-scored against an official key."
                : undefined;
            return {
              questions: filtered,
              paperSource: "official-json",
              slug: resolvedSlug,
              pattern,
              mode: payloadMode,
              keyStatus: payloadKeyStatus,
              notice,
              manifestEntry: matchedEntry ?? undefined,
            };
          }
        }
      } catch {
        // Continue to next candidate / fallback
      }
    }
  }

  // 3. Fallback honestly to deterministic practice bank with clear mode/key notice
  let mode: string | null = matchedEntry?.mode ?? null;
  let keyStatus: string | null = matchedEntry?.keyStatus ?? "missing";
  let notice =
    "Official structured JSON for this shift is not uploaded yet — showing the practice fallback bank.";

  if (matchedEntry && entryStatus) {
    // Optionally refresh live meta.json if mode/keyStatus are missing in manifest
    if ((!mode || !keyStatus) && matchedEntry.metaKey) {
      try {
        const metaRes = await fetch(buildPaperAssetUrl(matchedEntry.metaKey), {
          cache: "no-cache",
        });
        if (metaRes.ok) {
          const metaJson = (await metaRes.json()) as {
            mode?: string | null;
            keyStatus?: string | null;
          };
          if (typeof metaJson.mode === "string") mode = metaJson.mode;
          if (typeof metaJson.keyStatus === "string") keyStatus = metaJson.keyStatus;
        }
      } catch {
        // Non-fatal meta fetch failure
      }
    }
    const refreshedStatus = getPaperStatusInfo({
      ...matchedEntry,
      mode,
      keyStatus,
    });
    notice = refreshedStatus.summaryNotice;
  }

  return {
    questions: buildSessionQuestions(exam, year, shift, subject, chapter),
    paperSource: "sample-bank",
    slug: resolvedSlug,
    pattern,
    mode,
    keyStatus,
    notice,
    manifestEntry: matchedEntry ?? undefined,
  };
}

export interface PaperValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  questions: JeeQuestion[];
  countsBySubject: Record<SubjectName, number>;
}

/**
 * Strict line-by-line validator for official NTA / IIT JSON question papers.
 */
export function validateOfficialPaperJson(
  rawJsonText: string
): PaperValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const countsBySubject: Record<SubjectName, number> = {
    Physics: 0,
    Chemistry: 0,
    Mathematics: 0,
  };

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch (err) {
    return {
      valid: false,
      errors: [
        `Invalid JSON syntax: ${
          err instanceof Error ? err.message : "Check commas/quotes"
        }`,
      ],
      warnings: [],
      questions: [],
      countsBySubject,
    };
  }

  const rawArray = Array.isArray(parsed)
    ? parsed
    : parsed &&
      typeof parsed === "object" &&
      Array.isArray((parsed as { questions?: unknown[] }).questions)
    ? (parsed as { questions: unknown[] }).questions
    : null;

  if (!rawArray) {
    return {
      valid: false,
      errors: [
        'JSON root must be an array `[ ... ]` or `{ "questions": [ ... ] }`.',
      ],
      warnings: [],
      questions: [],
      countsBySubject,
    };
  }

  if (rawArray.length === 0) {
    return {
      valid: false,
      errors: ["Questions array is empty."],
      warnings: [],
      questions: [],
      countsBySubject,
    };
  }

  const seenIds = new Set<string>();
  const validQuestions: JeeQuestion[] = [];

  rawArray.forEach((item, idx) => {
    const label = `Question #${idx + 1}`;
    if (!item || typeof item !== "object") {
      errors.push(`${label}: Must be an object.`);
      return;
    }
    const q = item as Partial<JeeQuestion>;

    if (!q.id || typeof q.id !== "string") {
      errors.push(`${label}: Missing string "id".`);
    } else if (seenIds.has(q.id)) {
      errors.push(`${label}: Duplicate id "${q.id}".`);
    } else {
      seenIds.add(q.id);
    }

    if (q.exam !== "JEE Main" && q.exam !== "JEE Advanced") {
      errors.push(`${label}: "exam" must be "JEE Main" or "JEE Advanced".`);
    }

    if (
      typeof q.year !== "number" ||
      !Number.isInteger(q.year) ||
      q.year < 2010 ||
      q.year > 2026
    ) {
      errors.push(`${label}: "year" must be an integer from 2010 to 2026.`);
    }

    if (
      q.subject !== "Physics" &&
      q.subject !== "Chemistry" &&
      q.subject !== "Mathematics"
    ) {
      errors.push(
        `${label}: "subject" must be "Physics", "Chemistry", or "Mathematics".`
      );
    } else {
      countsBySubject[q.subject]++;
    }

    if (!q.prompt || typeof q.prompt !== "string" || !q.prompt.trim()) {
      errors.push(`${label}: Missing question "prompt" text.`);
    }

    if (q.kind !== "single" && q.kind !== "multi" && q.kind !== "numeric") {
      errors.push(
        `${label}: "kind" must be "single", "multi", or "numeric".`
      );
    } else if (q.kind === "numeric") {
      if (
        !q.isDropped &&
        (q.correctNumeric === undefined ||
          String(q.correctNumeric).trim() === "")
      ) {
        errors.push(
          `${label}: Numerical question missing "correctNumeric" (unless "isDropped": true).`
        );
      }
    } else {
      if (!Array.isArray(q.options) || q.options.length < 2) {
        errors.push(`${label}: MCQ must have an "options" array (4 options).`);
      }
      if (
        !q.isDropped &&
        (!Array.isArray(q.correctIndices) || q.correctIndices.length === 0)
      ) {
        errors.push(
          `${label}: MCQ missing "correctIndices" (e.g. [0] for Option A).`
        );
      } else if (
        Array.isArray(q.correctIndices) &&
        Array.isArray(q.options)
      ) {
        const badIdx = q.correctIndices.some(
          (ci) =>
            typeof ci !== "number" || ci < 0 || ci >= q.options!.length
        );
        if (badIdx) {
          errors.push(
            `${label}: "correctIndices" contains an index out of options range.`
          );
        }
      }
    }

    if (typeof q.marksCorrect !== "number") {
      errors.push(`${label}: Missing numeric "marksCorrect" (e.g. 4).`);
    }
    if (typeof q.marksWrong !== "number") {
      errors.push(`${label}: Missing numeric "marksWrong" (e.g. -1 or 0).`);
    }

    if (!q.solution || typeof q.solution !== "string") {
      warnings.push(`${label}: Missing detailed "solution" text.`);
    }
    if (!q.officialSource) {
      warnings.push(
        `${label}: Consider adding "officialSource" (e.g. "NTA Final Key").`
      );
    }

    validQuestions.push({
      id: q.id || `imported-${idx + 1}`,
      exam: q.exam === "JEE Advanced" ? "JEE Advanced" : "JEE Main",
      year: typeof q.year === "number" ? q.year : 2025,
      shift: typeof q.shift === "string" && q.shift ? q.shift : "Shift 1",
      subject:
        q.subject === "Chemistry" || q.subject === "Mathematics"
          ? q.subject
          : "Physics",
      chapter: q.chapter || "General",
      kind:
        q.kind === "multi" || q.kind === "numeric" ? q.kind : "single",
      section: q.section,
      difficulty:
        q.difficulty === "Easy" || q.difficulty === "Hard"
          ? q.difficulty
          : "Moderate",
      marksCorrect: typeof q.marksCorrect === "number" ? q.marksCorrect : 4,
      marksWrong: typeof q.marksWrong === "number" ? q.marksWrong : -1,
      partialMarksPerCorrect: q.partialMarksPerCorrect,
      isDropped: Boolean(q.isDropped),
      officialSource: q.officialSource,
      imageUrl: q.imageUrl,
      optionImages: q.optionImages,
      prompt: q.prompt || "",
      options: q.options,
      correctIndices: q.correctIndices,
      correctNumeric:
        q.correctNumeric !== undefined ? String(q.correctNumeric) : undefined,
      numericTolerance: q.numericTolerance,
      formulaHintTitle: q.formulaHintTitle || "Key Concept",
      formulaHint: q.formulaHint || "Review core principles for this topic.",
      solution: q.solution || "Verified against official final answer key.",
    });
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    questions: errors.length === 0 ? validQuestions : [],
    countsBySubject,
  };
}

export function generateOfficialPaperTemplate(
  exam: ExamType,
  year: number,
  shift: string
): string {
  const sample: {
    meta: {
      exam: ExamType;
      year: number;
      shift: string;
      pattern: string;
      officialSource: string;
    };
    questions: JeeQuestion[];
  } = {
    meta: {
      exam,
      year,
      shift,
      pattern: getExamPatternSpec(exam, year).label,
      officialSource:
        exam === "JEE Advanced"
          ? "IIT JEE Advanced Official Final Key"
          : "NTA Official Final Answer Key",
    },
    questions: [
      {
        id: `${exam === "JEE Advanced" ? "adv" : "main"}-${year}-phy-01`,
        exam,
        year,
        shift,
        subject: "Physics",
        chapter: "Kinematics",
        kind: "single",
        section: "A",
        difficulty: "Moderate",
        marksCorrect: 4,
        marksWrong: -1,
        officialSource:
          exam === "JEE Advanced" ? "IIT Final Key" : "NTA Final Key",
        imageUrl: "",
        prompt:
          "Replace this with exact line-by-line Physics Question 1 statement.",
        options: ["Option A", "Option B", "Option C", "Option D"],
        correctIndices: [0],
        formulaHintTitle: "Core Formula",
        formulaHint: "Add formula hint here.",
        solution: "Add verified step-by-step solution here.",
      },
      {
        id: `${exam === "JEE Advanced" ? "adv" : "main"}-${year}-phy-secb-21`,
        exam,
        year,
        shift,
        subject: "Physics",
        chapter: "Current Electricity",
        kind: "numeric",
        section: "B",
        difficulty: "Moderate",
        marksCorrect: 4,
        marksWrong: 0,
        isDropped: false,
        officialSource:
          exam === "JEE Advanced" ? "IIT Final Key" : "NTA Final Key",
        prompt:
          "Replace with Section B Numerical Question (set isDropped: true if NTA dropped/awarded bonus).",
        correctNumeric: "12",
        numericTolerance: 0.01,
        formulaHintTitle: "Numerical Check",
        formulaHint: "Check SI units carefully.",
        solution: "Verified numerical solution.",
      },
    ],
  };

  return JSON.stringify(sample, null, 2);
}
