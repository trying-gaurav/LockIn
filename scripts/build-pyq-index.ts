/**
 * Resumable Server-Side PYQ Index Builder
 * ---------------------------------------
 * Builds a shared index linking R2 mock question images to official NTA chapters.
 *
 * Security & Access Rules:
 * - Runs strictly server-side / locally via Node.js (never in the browser).
 * - Never prints API keys or R2 secrets.
 * - Keeps gated papers strictly separate under `data/private/` so gated image URLs
 *   and answers are never exposed in public bundles or committed to public/.
 * - Preserves original R2 `subject` mapping (verifies against Gemini and flags
 *   mismatches as `needs_review` instead of silently rewriting).
 * - Never overwrites entries with `status: "manual"` or entries present in
 *   `data/pyq_manual_overrides.json`.
 * - Skips all 16 `full_page_scan` papers and writes them to `data/pyq_scan_papers.json`.
 *
 * Usage:
 *   npx tsx scripts/build-pyq-index.ts --paper adv/2017_1
 *   npx tsx scripts/build-pyq-index.ts --estimate
 *   npx tsx scripts/build-pyq-index.ts --source adv --concurrency 2
 *   npx tsx scripts/build-pyq-index.ts --source gated --concurrency 2
 */

import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { NTA_CHAPTER_CATALOG } from "../src/data/syllabusData";
import type { SubjectName } from "../src/data/jeeTypes";

type CropStatus =
  | "ok"
  | "solution_text"
  | "missing_question"
  | "cropped_badly"
  | "duplicate_number"
  | "dropped_key"
  | "other";

type IndexStatus = "classified" | "needs_review" | "manual";

type QuestionType = "mcq" | "multi" | "num" | "unknown";

interface PyqIndexEntry {
  id: string;
  paperId: string;
  exam: "JEE Advanced" | "JEE Main";
  year: number;
  paperNumber: number;
  shift: string;
  page: number;
  questionNumber: number | null;
  subject: SubjectName | "Unknown";
  rawSubject: string;
  detectedSubject: SubjectName | "Unknown";
  subjectMismatch: boolean;
  chapter: string;
  classLevel: "Class 11" | "Class 12" | "Unknown";
  imagePath: string; // r2_key (always stored without leaking signed URLs)
  publicImageUrl?: string; // ONLY populated for public non-gated adv papers
  answer: string;
  type: QuestionType;
  confidence: number;
  cropStatus: CropStatus;
  cropReason: string;
  briefSummary: string;
  status: IndexStatus;
  reviewReasons: string[];
  source: "r2-adv-public" | "r2-gated";
  model: string;
  classifiedAt: string;
  itemHash: string;
}

interface PyqManualOverride {
  id: string;
  subject?: SubjectName;
  chapter?: string;
  classLevel?: "Class 11" | "Class 12";
  status?: IndexStatus;
  cropStatus?: CropStatus;
  note?: string;
  updatedAt?: string;
}

interface PyqIndexFile {
  version: number;
  generatedAt: string;
  model: string;
  paperFilter: string | null;
  summary: {
    total: number;
    classified: number;
    needsReview: number;
    manual: number;
    subjectMismatches: number;
    duplicateNumbers: number;
    cropIssues: number;
    skippedScanPapers: number;
  };
  paperHashes: Record<string, string>;
  items: PyqIndexEntry[];
}

interface AdvRawItem {
  paper?: string;
  page?: number;
  q?: number;
  img?: string;
  ans?: string;
  block?: number;
  subject?: string;
  mode?: string;
  r2_key?: string;
}

interface AdvRawPaper {
  paper: string;
  mode?: string;
  count?: number;
  with_ans?: number;
  items?: AdvRawItem[];
  question_answer_keys?: Record<string, unknown>;
}

interface ScanPaperReport {
  paperId: string;
  paper: string;
  year: number;
  paperNumber: number;
  mode: "full_page_scan";
  pageCount: number;
  answerKeyCount: number;
  status: "skipped_full_page_scan";
}

interface CliArgs {
  paper: string | null;
  source: "adv" | "gated" | "all";
  model: string;
  limit: number | null;
  concurrency: number;
  delayMs: number;
  minConfidence: number;
  dryRun: boolean;
  estimate: boolean;
  force: boolean;
}

const DEFAULT_ADV_BASE =
  "https://pub-f5504943c05b4f92b080b471be20688b.r2.dev";
const ADV_BASE = (
  process.env.CLOUDFLARE_R2_PUBLIC_ADV_BASE || DEFAULT_ADV_BASE
).replace(/\/+$/, "");
const ADV_INDEX_URL = `${ADV_BASE}/adv_index.json`;
const DEFAULT_MODEL = process.env.PYQ_CLASSIFY_MODEL || "gemini-3.5-flash-lite";

const DATA_DIR = path.resolve(process.cwd(), "data");
const PRIVATE_DATA_DIR = path.resolve(DATA_DIR, "private");
const MANUAL_OVERRIDES_PATH = path.resolve(DATA_DIR, "pyq_manual_overrides.json");
const SCAN_PAPERS_PATH = path.resolve(DATA_DIR, "pyq_scan_papers.json");
const NEEDS_REVIEW_PATH = path.resolve(DATA_DIR, "pyq_needs_review.json");
const PUBLIC_PILOT_MIRROR_PATH = path.resolve(
  process.cwd(),
  "public",
  "pyq-pilot-2017-1.json"
);

// Build exact official chapter lookup from src/data/syllabusData.ts
const CHAPTERS_BY_SUBJECT: Record<SubjectName, string[]> = {
  Physics: [],
  Chemistry: [],
  Mathematics: [],
};
const CHAPTER_META_MAP = new Map<
  string,
  { subject: SubjectName; chapter: string; classLevel: "Class 11" | "Class 12" }
>();
for (const entry of NTA_CHAPTER_CATALOG) {
  CHAPTERS_BY_SUBJECT[entry.subject].push(entry.chapter);
  CHAPTER_META_MAP.set(`${entry.subject}::${entry.chapter}`, {
    subject: entry.subject,
    chapter: entry.chapter,
    classLevel: entry.classLevel,
  });
}
const ALL_OFFICIAL_CHAPTERS = NTA_CHAPTER_CATALOG.map((c) => c.chapter);

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    paper: null,
    source: "adv",
    model: DEFAULT_MODEL,
    limit: null,
    concurrency: 2,
    delayMs: 250,
    minConfidence: 0.7,
    dryRun: false,
    estimate: false,
    force: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--paper" && argv[i + 1]) {
      args.paper = argv[++i].trim();
    } else if (token.startsWith("--paper=")) {
      args.paper = token.slice("--paper=".length).trim();
    } else if (token === "--model" && argv[i + 1]) {
      args.model = argv[++i].trim();
    } else if (token.startsWith("--model=")) {
      args.model = token.slice("--model=".length).trim();
    } else if (token === "--source" && argv[i + 1]) {
      const val = argv[++i].trim().toLowerCase();
      if (val === "adv" || val === "gated" || val === "all") args.source = val;
    } else if (token.startsWith("--source=")) {
      const val = token.slice("--source=".length).trim().toLowerCase();
      if (val === "adv" || val === "gated" || val === "all") args.source = val;
    } else if (token === "--limit" && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n > 0) args.limit = Math.floor(n);
    } else if (token === "--concurrency" && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n >= 1 && n <= 8) args.concurrency = Math.floor(n);
    } else if (token === "--delay-ms" && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n >= 0) args.delayMs = Math.floor(n);
    } else if (token === "--min-confidence" && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n >= 0 && n <= 1) args.minConfidence = n;
    } else if (token === "--dry-run") {
      args.dryRun = true;
    } else if (token === "--estimate") {
      args.estimate = true;
    } else if (token === "--force") {
      args.force = true;
    }
  }
  return args;
}

function normalizeSubjectCode(raw: string | undefined): SubjectName | "Unknown" {
  const s = (raw || "").trim().toLowerCase();
  if (s === "phy" || s === "physics") return "Physics";
  if (s === "chem" || s === "chemistry") return "Chemistry";
  if (s === "math" || s === "maths" || s === "mathematics") return "Mathematics";
  return "Unknown";
}

function parsePaperYearAndNumber(paperCode: string): {
  year: number;
  paperNumber: number;
} {
  const m = String(paperCode).trim().match(/^(\d{4})[_-](\d+)$/);
  if (m) return { year: Number(m[1]), paperNumber: Number(m[2]) };
  const ym = String(paperCode).match(/(\d{4})/);
  return { year: ym ? Number(ym[1]) : 0, paperNumber: 1 };
}

function inferTypeFromAnswer(ans: string): QuestionType {
  const clean = (ans || "").trim().toUpperCase();
  if (!clean || clean === "DROP" || clean === "BONUS") return "unknown";
  if (/^\[.*\]$/.test(clean) || /^-?\d+(?:\.\d+)?$/.test(clean)) return "num";
  if (/^[A-D](?:\s*,\s*[A-D])+$/.test(clean)) return "multi";
  if (/^[A-D]$/.test(clean)) return "mcq";
  return "unknown";
}

function sha256Short(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex").slice(0, 16);
}

function computeItemHash(item: {
  r2_key: string;
  ans: string;
  subject: string;
  q?: number;
}): string {
  return sha256Short(
    JSON.stringify({
      k: item.r2_key,
      a: item.ans,
      s: item.subject,
      q: item.q ?? null,
    })
  );
}

function computePaperHash(items: AdvRawItem[]): string {
  const sig = items
    .map((it) => `${it.r2_key || ""}|${it.ans || ""}|${it.subject || ""}|${it.q ?? ""}`)
    .sort()
    .join("\n");
  return sha256Short(sig);
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  ensureDir(path.dirname(filePath));
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, filePath);
}

function readJsonIfExists<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const e = err as Record<string, unknown>;
  const headers = e.headers as Record<string, unknown> | undefined;
  const raw = headers?.["retry-after"] ?? headers?.["Retry-After"];
  if (typeof raw === "string" || typeof raw === "number") {
    const secs = Number(raw);
    if (Number.isFinite(secs) && secs > 0) return secs * 1000;
  }
  return null;
}

function isRetryableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as Record<string, unknown>;
  const status = Number(e.status ?? e.statusCode ?? e.code);
  if ([429, 500, 502, 503, 504].includes(status)) return true;
  const msg = String(e.message ?? "").toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("rate limit") ||
    msg.includes("quota") ||
    msg.includes("temporarily unavailable") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("fetch failed")
  );
}

async function fetchImageAsBase64(url: string): Promise<{
  base64: string;
  mimeType: string;
  bytes: number;
}> {
  let attempt = 0;
  while (true) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw Object.assign(new Error(`Image HTTP ${res.status} for ${url}`), {
          status: res.status,
        });
      }
      const arr = await res.arrayBuffer();
      const buf = Buffer.from(arr);
      const ct = (res.headers.get("content-type") || "").split(";")[0].trim();
      const mimeType =
        ct === "image/jpeg" || ct === "image/webp" || ct === "image/png"
          ? ct
          : url.toLowerCase().endsWith(".jpg") || url.toLowerCase().endsWith(".jpeg")
          ? "image/jpeg"
          : url.toLowerCase().endsWith(".webp")
          ? "image/webp"
          : "image/png";
      return {
        base64: buf.toString("base64"),
        mimeType,
        bytes: buf.byteLength,
      };
    } catch (err) {
      attempt++;
      if (attempt >= 4 || !isRetryableError(err)) throw err;
      const wait = Math.min(15000, 1000 * 2 ** attempt + Math.random() * 500);
      await sleep(wait);
    }
  }
}

interface ClassificationPayload {
  detectedSubject: SubjectName | "Unknown";
  chapter: string;
  questionType: QuestionType;
  confidence: number;
  cropStatus: "ok" | "solution_text" | "missing_question" | "cropped_badly" | "other";
  cropReason: string;
  briefSummary: string;
}

const CLASSIFICATION_PROMPT = `You are indexing a single cropped JEE Advanced / JEE Main question image into an official NTA chapter catalog.

Inspect the image carefully and report:
1. detectedSubject: Which subject the actual question in the image belongs to ("Physics", "Chemistry", "Mathematics", or "Unknown"). Do NOT blindly trust metadata.
2. chapter: Choose EXACTLY ONE chapter string from the official catalog below matching detectedSubject. Never invent or paraphrase a chapter name.
3. questionType: "mcq" (single correct), "multi" (one or more correct), "num" (numerical/integer), or "unknown".
4. confidence: Your calibrated confidence from 0.0 to 1.0 that BOTH the chapter and crop quality are correct.
5. cropStatus:
   - "ok": Clean, readable, complete question (and options if MCQ/multi) with no answer/solution leak.
   - "solution_text": Contains printed solution/explanation/answer key text instead of (or overwriting) a clean question.
   - "missing_question": Blank, cut off before the question stem, missing crucial diagram/options, or unreadable.
   - "cropped_badly": Overlapping next/previous question, clipped text/options, severe tilt/truncation, or two unrelated questions merged.
   - "other": Any other quality issue making it unsafe to show to students.
6. cropReason: Short explanation if cropStatus !== "ok", otherwise empty string.
7. briefSummary: 1 short phrase (max 12 words) naming the core topic/concept shown.

Official Chapter Catalog (choose EXACTLY one string):
- Physics: ${CHAPTERS_BY_SUBJECT.Physics.join(" | ")}
- Chemistry: ${CHAPTERS_BY_SUBJECT.Chemistry.join(" | ")}
- Mathematics: ${CHAPTERS_BY_SUBJECT.Mathematics.join(" | ")}
`;

const CLASSIFICATION_SCHEMA = {
  type: "object",
  properties: {
    detectedSubject: {
      type: "string",
      enum: ["Physics", "Chemistry", "Mathematics", "Unknown"],
    },
    chapter: {
      type: "string",
      enum: ALL_OFFICIAL_CHAPTERS,
    },
    questionType: {
      type: "string",
      enum: ["mcq", "multi", "num", "unknown"],
    },
    confidence: {
      type: "number",
      description: "Calibrated confidence between 0 and 1.",
    },
    cropStatus: {
      type: "string",
      enum: ["ok", "solution_text", "missing_question", "cropped_badly", "other"],
    },
    cropReason: {
      type: "string",
    },
    briefSummary: {
      type: "string",
    },
  },
  required: [
    "detectedSubject",
    "chapter",
    "questionType",
    "confidence",
    "cropStatus",
    "cropReason",
    "briefSummary",
  ],
};

async function classifyImageWithGemini(
  ai: GoogleGenAI,
  model: string,
  base64: string,
  mimeType: string,
  metaHint: { paperId: string; rawSubject: string; q: number | null; ans: string }
): Promise<ClassificationPayload> {
  const hint = `Metadata context (verify visually, do not trust blindly): paper=${metaHint.paperId}, tagged_subject=${metaHint.rawSubject || "none"}, question_number=${metaHint.q ?? "unknown"}, official_answer_key=${metaHint.ans || "none"}.`;

  let attempt = 0;
  const maxAttempts = 5;
  while (true) {
    try {
      const apiCall = ai.interactions.create({
        model,
        system_instruction:
          "Return strictly valid JSON matching the requested schema. Never include markdown fences or extra commentary.",
        input: [
          {
            type: "image",
            mime_type: mimeType,
            data: base64,
          },
          {
            type: "text",
            text: `${CLASSIFICATION_PROMPT}\n${hint}`,
          },
        ],
        generation_config: {
          thinking_level: "minimal",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: CLASSIFICATION_SCHEMA,
        },
        store: false,
      });
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Gemini call timed out after 45s")), 45000)
      );
      const interaction = await Promise.race([apiCall, timeoutPromise]);

      const rawText = (interaction.output_text ?? "").trim();
      if (!rawText) {
        throw new Error("Empty model output_text");
      }
      const parsed = JSON.parse(rawText) as Partial<ClassificationPayload>;
      const validSubject: SubjectName | "Unknown" =
        parsed.detectedSubject === "Physics" ||
        parsed.detectedSubject === "Chemistry" ||
        parsed.detectedSubject === "Mathematics"
          ? parsed.detectedSubject
          : "Unknown";
      const validChapter =
        typeof parsed.chapter === "string" &&
        ALL_OFFICIAL_CHAPTERS.includes(parsed.chapter)
          ? parsed.chapter
          : "";
      const conf = Number(parsed.confidence);
      const validCrop: ClassificationPayload["cropStatus"] =
        parsed.cropStatus === "ok" ||
        parsed.cropStatus === "solution_text" ||
        parsed.cropStatus === "missing_question" ||
        parsed.cropStatus === "cropped_badly" ||
        parsed.cropStatus === "other"
          ? parsed.cropStatus
          : "other";
      const validType: QuestionType =
        parsed.questionType === "mcq" ||
        parsed.questionType === "multi" ||
        parsed.questionType === "num"
          ? parsed.questionType
          : "unknown";

      return {
        detectedSubject: validSubject,
        chapter: validChapter,
        questionType: validType,
        confidence: Number.isFinite(conf) ? Math.max(0, Math.min(1, conf)) : 0,
        cropStatus: validCrop,
        cropReason: typeof parsed.cropReason === "string" ? parsed.cropReason.trim() : "",
        briefSummary:
          typeof parsed.briefSummary === "string" ? parsed.briefSummary.trim() : "",
      };
    } catch (err) {
      attempt++;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = isRetryableError(err) || msg.includes("timed out");
      if (attempt >= maxAttempts || !retryable) throw err;
      const retryAfter = parseRetryAfterMs(err);
      const backoff = retryAfter ?? Math.min(30000, 1200 * 2 ** attempt + Math.random() * 800);
      console.warn(
        `  [retry ${attempt}/${maxAttempts}] ${msg.slice(0, 120)} — sleeping ${Math.round(backoff)}ms`
      );
      await sleep(backoff);
    }
  }
}

async function fetchAdvManifest(): Promise<AdvRawPaper[]> {
  const res = await fetch(ADV_INDEX_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch adv_index.json: HTTP ${res.status}`);
  }
  const data = (await res.json()) as { papers?: AdvRawPaper[] | Record<string, AdvRawPaper> } | AdvRawPaper[];
  const raw = Array.isArray(data)
    ? data
    : Array.isArray(data?.papers)
    ? data.papers
    : data?.papers && typeof data.papers === "object"
    ? Object.values(data.papers)
    : [];
  return raw.filter((p) => p && typeof p.paper === "string");
}

function summarizeIndex(items: PyqIndexEntry[], skippedScanPapers: number): PyqIndexFile["summary"] {
  let classified = 0;
  let needsReview = 0;
  let manual = 0;
  let subjectMismatches = 0;
  let duplicateNumbers = 0;
  let cropIssues = 0;
  for (const it of items) {
    if (it.status === "manual") manual++;
    else if (it.status === "classified") classified++;
    else needsReview++;
    if (it.subjectMismatch) subjectMismatches++;
    if (it.cropStatus === "duplicate_number") duplicateNumbers++;
    if (it.cropStatus !== "ok") cropIssues++;
  }
  return {
    total: items.length,
    classified,
    needsReview,
    manual,
    subjectMismatches,
    duplicateNumbers,
    cropIssues,
    skippedScanPapers,
  };
}

function printEstimate(advPapers: AdvRawPaper[], gatedTotal: number, gatedKnownQs: number, gatedUnknownCount: number): void {
  const croppedAdv = advPapers.filter((p) => p.mode !== "full_page_scan");
  const scanAdv = advPapers.filter((p) => p.mode === "full_page_scan");
  const croppedAdvQs = croppedAdv.reduce((s, p) => s + (p.items?.length ?? p.count ?? 0), 0);
  const scanAdvPages = scanAdv.reduce((s, p) => s + (p.items?.length ?? p.count ?? 0), 0);

  // Conservative estimate for 178 gated papers without questionCount in manifest:
  // ~75 Qs per JEE Main shift (195 Main), ~36-54 Qs per JEE Adv paper (20 Adv)
  const estUnknownQs = Math.round(gatedUnknownCount * 75);
  const totalGatedEstQs = gatedKnownQs + estUnknownQs;
  const totalCroppedAll = croppedAdvQs + totalGatedEstQs;

  // Token estimate per cropped question image with gemini-helium + thinking_level: "low":
  // ~300–450 prompt text tokens + ~260–520 image tokens (~800 avg input) + ~180–260 avg output tokens
  const avgInputTokens = 850;
  const avgOutputTokens = 220;
  const estInputTokensM = (totalCroppedAll * avgInputTokens) / 1_000_000;
  const estOutputTokensM = (totalCroppedAll * avgOutputTokens) / 1_000_000;

  // Typical Flash-tier pricing ballpark (~$0.10-$0.30 / 1M input, $0.40-$1.00 / 1M output — depends on final tier/model)
  const estCostLowUsd = estInputTokensM * 0.1 + estOutputTokensM * 0.4;
  const estCostHighUsd = estInputTokensM * 0.3 + estOutputTokensM * 1.2;

  const estAdvMinutes = Math.ceil(croppedAdvQs / 25); // safe ~25 RPM at concurrency 2
  const estGatedHoursLow = (totalGatedEstQs / 45 / 60).toFixed(1);
  const estGatedHoursHigh = (totalGatedEstQs / 20 / 60).toFixed(1);

  console.log("\n=== PYQ Full Indexing Estimate ===");
  console.log(`Public JEE Adv (cropped):   ${croppedAdv.length} papers | ${croppedAdvQs} items`);
  console.log(`Public JEE Adv (scan skip): ${scanAdv.length} papers | ${scanAdvPages} pages (excluded for now)`);
  console.log(`Gated papers (manifest):    ${gatedTotal} papers | ${gatedKnownQs} known Qs + ${gatedUnknownCount} papers w/o count (~${estUnknownQs.toLocaleString()} est Qs)`);
  console.log(`TOTAL est cropped Qs:       ~${totalCroppedAll.toLocaleString()} items (adv + gated)`);
  console.log(`Est Gemini tokens:          ~${estInputTokensM.toFixed(1)}M input + ~${estOutputTokensM.toFixed(1)}M output`);
  console.log(`Est API cost (ballpark):    $${estCostLowUsd.toFixed(2)} – $${estCostHighUsd.toFixed(2)} (Flash-tier pricing varies by plan)`);
  console.log(`Est runtime (rate-safe):    Adv public ~${estAdvMinutes} min | Gated ~${estGatedHoursLow}–${estGatedHoursHigh} hrs (resumable, concurrency=2)`);
  console.log("Note: Verify exact per-token pricing for your selected model in Google AI Studio Billing.\n");
}

function getOutputPathForArgs(args: CliArgs): string {
  if (args.paper) {
    const safe = args.paper.replace(/[^a-zA-Z0-9_-]+/g, "_");
    return path.resolve(DATA_DIR, `pyq_index_pilot_${safe}.json`);
  }
  if (args.source === "gated") {
    return path.resolve(PRIVATE_DATA_DIR, "pyq_index_gated.json");
  }
  return path.resolve(DATA_DIR, "pyq_index_adv.json");
}

function detectDuplicateNumbers(items: AdvRawItem[]): Set<number> {
  const counts = new Map<number, number>();
  for (const it of items) {
    if (typeof it.q === "number" && Number.isFinite(it.q)) {
      counts.set(it.q, (counts.get(it.q) ?? 0) + 1);
    }
  }
  const dups = new Set<number>();
  for (const [q, c] of counts.entries()) {
    if (c > 1) dups.add(q);
  }
  return dups;
}

async function run(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const activeModel = args.model || DEFAULT_MODEL;
  console.log(
    `[pyq-indexer] source=${args.source} paper=${args.paper ?? "ALL"} model=${activeModel} concurrency=${args.concurrency} dryRun=${args.dryRun}`
  );

  // Fetch public JEE Advanced manifest
  const advPapers = await fetchAdvManifest();
  const croppedAdv = advPapers.filter((p) => p.mode !== "full_page_scan");
  const scanAdv = advPapers.filter((p) => p.mode === "full_page_scan");

  // Always write separate list of the 16 skipped full-page scan papers
  const scanReport: ScanPaperReport[] = scanAdv
    .map((p) => {
      const meta = parsePaperYearAndNumber(p.paper);
      return {
        paperId: `adv/${p.paper}`,
        paper: p.paper,
        year: meta.year,
        paperNumber: meta.paperNumber,
        mode: "full_page_scan" as const,
        pageCount: p.items?.length ?? p.count ?? 0,
        answerKeyCount: p.question_answer_keys
          ? Object.keys(p.question_answer_keys).length
          : 0,
        status: "skipped_full_page_scan" as const,
      };
    })
    .sort((a, b) => a.year - b.year || a.paperNumber - b.paperNumber);

  writeJsonAtomic(SCAN_PAPERS_PATH, {
    generatedAt: new Date().toISOString(),
    count: scanReport.length,
    totalPages: scanReport.reduce((s, p) => s + p.pageCount, 0),
    note: "Full-page scan papers are intentionally excluded from Phase 1 classification and must not be processed until approved.",
    papers: scanReport,
  });

  if (args.estimate) {
    let gatedTotal = 215;
    let gatedKnownQs = 2678;
    let gatedUnknownCount = 178;
    try {
      const mRes = await fetch("https://lockkin.in/api/manifest");
      if (mRes.ok) {
        const m = (await mRes.json()) as { papers?: Array<{ questionCount?: number }> };
        if (Array.isArray(m.papers)) {
          gatedTotal = m.papers.length;
          const withCount = m.papers.filter((x) => Number(x.questionCount) > 0);
          gatedKnownQs = withCount.reduce((s, x) => s + Number(x.questionCount), 0);
          gatedUnknownCount = gatedTotal - withCount.length;
        }
      }
    } catch {
      // Fallback to verified counts
    }
    printEstimate(advPapers, gatedTotal, gatedKnownQs, gatedUnknownCount);
    return;
  }

  if (args.source === "gated") {
    const missing = [
      "CLOUDFLARE_R2_ACCOUNT_ID",
      "CLOUDFLARE_R2_ACCESS_KEY_ID",
      "CLOUDFLARE_R2_SECRET_ACCESS_KEY",
      "CLOUDFLARE_R2_BUCKET",
    ].filter((k) => !process.env[k]);
    if (missing.length > 0) {
      console.error(
        `[pyq-indexer] Gated R2 indexing requires local env vars: ${missing.join(", ")}. Copy .env.example to .env and fill them in locally.`
      );
      process.exit(1);
    }
    console.error(
      "[pyq-indexer] Gated R2 indexing is intentionally held until the adv/2017_1 pilot review is approved. Keep gated indexes inside data/private/ behind /api/pyq pass verification."
    );
    process.exit(1);
  }

  // Filter requested adv papers
  const targetPaperCode = args.paper
    ? args.paper.replace(/^adv\//i, "").trim()
    : null;
  const selectedPapers = targetPaperCode
    ? croppedAdv.filter((p) => p.paper === targetPaperCode)
    : croppedAdv;

  if (targetPaperCode) {
    const isScan = scanAdv.some((p) => p.paper === targetPaperCode);
    if (isScan) {
      console.error(
        `[pyq-indexer] Refusing to process full_page_scan paper adv/${targetPaperCode}. See data/pyq_scan_papers.json.`
      );
      process.exit(1);
    }
    if (selectedPapers.length === 0) {
      console.error(`[pyq-indexer] Paper adv/${targetPaperCode} not found in cropped adv_index.json.`);
      process.exit(1);
    }
  }

  const outPath = getOutputPathForArgs(args);
  const existingFile = readJsonIfExists<PyqIndexFile>(outPath);
  const existingById = new Map<string, PyqIndexEntry>();
  const paperHashes: Record<string, string> = { ...(existingFile?.paperHashes ?? {}) };
  for (const it of existingFile?.items ?? []) {
    existingById.set(it.id, it);
  }

  // Load manual overrides (NEVER overwritten!)
  const manualOverridesList =
    readJsonIfExists<PyqManualOverride[]>(MANUAL_OVERRIDES_PATH) ??
    readJsonIfExists<{ overrides?: PyqManualOverride[] }>(MANUAL_OVERRIDES_PATH)?.overrides ??
    [];
  const manualMap = new Map<string, PyqManualOverride>();
  if (Array.isArray(manualOverridesList)) {
    for (const ov of manualOverridesList) {
      if (ov && typeof ov.id === "string") manualMap.set(ov.id, ov);
    }
  }

  const hasApiKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY");
  if (!args.dryRun && !hasApiKey) {
    console.error(
      "[pyq-indexer] GEMINI_API_KEY is missing in environment. Set it in .env locally (never commit .env) or re-run with --dry-run."
    );
    process.exit(1);
  }

  const ai =
    !args.dryRun && hasApiKey
      ? new GoogleGenAI({
          apiKey: process.env.GEMINI_API_KEY,
          httpOptions: { headers: { "User-Agent": "aistudio-build" } },
        })
      : null;

  // Build work queue
  interface WorkItem {
    paperId: string;
    paperCode: string;
    year: number;
    paperNumber: number;
    raw: AdvRawItem;
    id: string;
    itemHash: string;
    isDuplicateQ: boolean;
    publicImageUrl: string;
  }

  const queue: WorkItem[] = [];
  const resultsById = new Map<string, PyqIndexEntry>(existingById);

  for (const paper of selectedPapers) {
    const items = Array.isArray(paper.items) ? paper.items : [];
    const paperId = `adv/${paper.paper}`;
    const pHash = computePaperHash(items);
    const meta = parsePaperYearAndNumber(paper.paper);
    const dupSet = detectDuplicateNumbers(items);

    const unchanged = !args.force && paperHashes[paperId] === pHash;
    let paperPending = 0;

    for (const raw of items) {
      const r2Key = (raw.r2_key || "").trim();
      if (!r2Key) continue;
      const id = `adv:${paper.paper}:${r2Key}`;
      const existing = existingById.get(id);
      const itemHash = computeItemHash({
        r2_key: r2Key,
        ans: raw.ans || "",
        subject: raw.subject || "",
        q: raw.q,
      });

      // Apply manual override if present and never overwrite it
      const manual = manualMap.get(id);
      if (existing?.status === "manual" && !manual) {
        resultsById.set(id, existing);
        continue;
      }
      if (manual) {
        const baseSubject = manual.subject ?? existing?.subject ?? normalizeSubjectCode(raw.subject);
        const chapter = manual.chapter ?? existing?.chapter ?? "";
        const chapMeta = CHAPTER_META_MAP.get(`${baseSubject}::${chapter}`);
        resultsById.set(id, {
          ...(existing ?? {
            id,
            paperId,
            exam: "JEE Advanced",
            year: meta.year,
            paperNumber: meta.paperNumber,
            shift: `Paper ${meta.paperNumber}`,
            page: Number(raw.page) || 1,
            questionNumber: typeof raw.q === "number" ? raw.q : null,
            rawSubject: (raw.subject || "").trim().toLowerCase(),
            detectedSubject: baseSubject,
            subjectMismatch: false,
            imagePath: r2Key,
            publicImageUrl: `${ADV_BASE}/${r2Key.replace(/^\/+/, "")}`,
            answer: (raw.ans || "").trim(),
            type: inferTypeFromAnswer(raw.ans || ""),
            confidence: 1,
            cropReason: manual.note || "",
            briefSummary: "",
            reviewReasons: [],
            source: "r2-adv-public",
            model: "manual-override",
            itemHash,
          }),
          subject: baseSubject,
          chapter,
          classLevel: manual.classLevel ?? chapMeta?.classLevel ?? existing?.classLevel ?? "Unknown",
          cropStatus: manual.cropStatus ?? existing?.cropStatus ?? "ok",
          status: manual.status ?? "manual",
          classifiedAt: manual.updatedAt ?? new Date().toISOString(),
        });
        continue;
      }

      if (unchanged && existing && existing.itemHash === itemHash) {
        continue;
      }
      if (!args.force && existing && existing.itemHash === itemHash && existing.classifiedAt) {
        continue;
      }

      paperPending++;
      queue.push({
        paperId,
        paperCode: paper.paper,
        year: meta.year,
        paperNumber: meta.paperNumber,
        raw,
        id,
        itemHash,
        isDuplicateQ: typeof raw.q === "number" && dupSet.has(raw.q),
        publicImageUrl: `${ADV_BASE}/${r2Key.replace(/^\/+/, "")}`,
      });
    }

    if (paperPending === 0) {
      paperHashes[paperId] = pHash;
    }
    console.log(
      `[pyq-indexer] paper=${paperId} total=${items.length} pending=${paperPending} dupQ=[${[...dupSet].join(",")}]`
    );
  }

  const workSlice = args.limit ? queue.slice(0, args.limit) : queue;
  console.log(`[pyq-indexer] queued=${workSlice.length} (total pending=${queue.length})`);

  if (args.dryRun) {
    console.log("[pyq-indexer] dry-run complete; no Gemini API calls made.");
    return;
  }

  const saveCheckpoint = () => {
    const sorted = [...resultsById.values()].sort(
      (a, b) =>
        a.year - b.year ||
        a.paperNumber - b.paperNumber ||
        a.page - b.page ||
        (a.questionNumber ?? 0) - (b.questionNumber ?? 0) ||
        a.id.localeCompare(b.id)
    );
    const out: PyqIndexFile = {
      version: 1,
      generatedAt: new Date().toISOString(),
      model: activeModel,
      paperFilter: args.paper,
      summary: summarizeIndex(sorted, scanReport.length),
      paperHashes,
      items: sorted,
    };
    writeJsonAtomic(outPath, out);

    const needsReview = sorted.filter((it) => it.status === "needs_review");
    writeJsonAtomic(NEEDS_REVIEW_PATH, {
      generatedAt: out.generatedAt,
      count: needsReview.length,
      items: needsReview,
    });

    // Mirror strictly the PUBLIC adv/2017_1 pilot preview for #pyq-review
    if (targetPaperCode === "2017_1") {
      writeJsonAtomic(PUBLIC_PILOT_MIRROR_PATH, out);
    }
  };

  let cursor = 0;
  let completed = 0;
  const startedAt = Date.now();

  const worker = async (workerId: number) => {
    while (true) {
      const idx = cursor++;
      if (idx >= workSlice.length) break;
      const w = workSlice[idx];
      const rawSubj = (w.raw.subject || "").trim().toLowerCase();
      const origSubject = normalizeSubjectCode(rawSubj);
      const ans = (w.raw.ans || "").trim();
      const qNum = typeof w.raw.q === "number" ? w.raw.q : null;
      const reviewReasons: string[] = [];

      if (w.isDuplicateQ) {
        reviewReasons.push(`Duplicate question number Q${qNum} inside ${w.paperId}`);
      }
      if (ans.toUpperCase() === "DROP") {
        reviewReasons.push("Official answer key marks this question as DROP");
      }

      let imgData: { base64: string; mimeType: string; bytes: number } | null = null;
      let fetchErr = "";
      try {
        imgData = await fetchImageAsBase64(w.publicImageUrl);
      } catch (e) {
        fetchErr = e instanceof Error ? e.message : String(e);
      }

      const itemT0 = Date.now();
      let entry: PyqIndexEntry;
      if (!imgData || imgData.bytes < 500) {
        entry = {
          id: w.id,
          paperId: w.paperId,
          exam: "JEE Advanced",
          year: w.year,
          paperNumber: w.paperNumber,
          shift: `Paper ${w.paperNumber}`,
          page: Number(w.raw.page) || 1,
          questionNumber: qNum,
          subject: origSubject,
          rawSubject: rawSubj,
          detectedSubject: "Unknown",
          subjectMismatch: false,
          chapter: "",
          classLevel: "Unknown",
          imagePath: w.raw.r2_key || "",
          publicImageUrl: w.publicImageUrl,
          answer: ans,
          type: inferTypeFromAnswer(ans),
          confidence: 0,
          cropStatus: "missing_question",
          cropReason: fetchErr || `Tiny/empty image (${imgData?.bytes ?? 0} bytes)`,
          briefSummary: "",
          status: "needs_review",
          reviewReasons: [...reviewReasons, fetchErr || "Image missing or unreadable"],
          source: "r2-adv-public",
          model: activeModel,
          classifiedAt: new Date().toISOString(),
          itemHash: w.itemHash,
        };
      } else {
        const cls = await classifyImageWithGemini(ai!, activeModel, imgData.base64, imgData.mimeType, {
          paperId: w.paperId,
          rawSubject: rawSubj,
          q: qNum,
          ans,
        });

        const subjectMismatch =
          origSubject !== "Unknown" &&
          cls.detectedSubject !== "Unknown" &&
          cls.detectedSubject !== origSubject;

        if (subjectMismatch) {
          reviewReasons.push(
            `Subject mismatch: R2 tag=${origSubject}, image looks like ${cls.detectedSubject} (original subject preserved)`
          );
        }

        // Check if chapter belongs to detected subject's official list
        const lookupSubject =
          cls.detectedSubject !== "Unknown" ? cls.detectedSubject : origSubject;
        const chapMeta =
          lookupSubject !== "Unknown"
            ? CHAPTER_META_MAP.get(`${lookupSubject}::${cls.chapter}`)
            : undefined;
        if (!cls.chapter || !chapMeta) {
          reviewReasons.push(
            `Chapter "${cls.chapter || "(empty)"}" not in official ${lookupSubject} list`
          );
        }

        let cropStatus: CropStatus = cls.cropStatus;
        if (w.isDuplicateQ && cropStatus === "ok") {
          cropStatus = "duplicate_number";
        }
        if (ans.toUpperCase() === "DROP" && cropStatus === "ok") {
          cropStatus = "dropped_key";
        }
        if (cls.cropStatus !== "ok") {
          reviewReasons.push(
            `Crop issue (${cls.cropStatus}): ${cls.cropReason || "flagged by vision check"}`
          );
        }
        if (cls.confidence < args.minConfidence) {
          reviewReasons.push(
            `Low confidence (${cls.confidence.toFixed(2)} < ${args.minConfidence.toFixed(2)})`
          );
        }

        const status: IndexStatus = reviewReasons.length > 0 ? "needs_review" : "classified";
        const ansType = inferTypeFromAnswer(ans);
        entry = {
          id: w.id,
          paperId: w.paperId,
          exam: "JEE Advanced",
          year: w.year,
          paperNumber: w.paperNumber,
          shift: `Paper ${w.paperNumber}`,
          page: Number(w.raw.page) || 1,
          questionNumber: qNum,
          // Preserve user's original R2 subject mapping (never silently rewrite!)
          subject: origSubject,
          rawSubject: rawSubj,
          detectedSubject: cls.detectedSubject,
          subjectMismatch,
          chapter: cls.chapter,
          classLevel: chapMeta?.classLevel ?? "Unknown",
          imagePath: w.raw.r2_key || "",
          publicImageUrl: w.publicImageUrl,
          answer: ans,
          type: ansType !== "unknown" ? ansType : cls.questionType,
          confidence: Number(cls.confidence.toFixed(3)),
          cropStatus,
          cropReason: cls.cropReason,
          briefSummary: cls.briefSummary,
          status,
          reviewReasons,
          source: "r2-adv-public",
          model: activeModel,
          classifiedAt: new Date().toISOString(),
          itemHash: w.itemHash,
        };
      }

      resultsById.set(entry.id, entry);
      completed++;
      const dt = ((Date.now() - itemT0) / 1000).toFixed(1);
      console.log(
        `[w${workerId} ${completed}/${workSlice.length} ${dt}s] Q${entry.questionNumber ?? "?"} (p${entry.page}) | tag=${entry.subject} det=${entry.detectedSubject} | ${entry.chapter || "NONE"} | conf=${entry.confidence.toFixed(2)} | crop=${entry.cropStatus} | ${entry.status}`
      );
      saveCheckpoint();

      if (args.delayMs > 0) await sleep(args.delayMs);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(args.concurrency, Math.max(1, workSlice.length)) }, (_, i) =>
      worker(i + 1)
    )
  );

  // Mark paper hashes for papers whose items are all present
  for (const paper of selectedPapers) {
    const paperId = `adv/${paper.paper}`;
    const items = Array.isArray(paper.items) ? paper.items : [];
    const allDone = items.every(
      (it) => !it.r2_key || resultsById.has(`adv:${paper.paper}:${it.r2_key.trim()}`)
    );
    if (allDone) paperHashes[paperId] = computePaperHash(items);
  }
  saveCheckpoint();

  const finalItems = [...resultsById.values()];
  const summary = summarizeIndex(finalItems, scanReport.length);
  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log("\n=== Run Complete ===");
  console.log(`Elapsed:           ${elapsedSec}s`);
  console.log(`Output:            ${outPath}`);
  console.log(`Total:             ${summary.total}`);
  console.log(`Classified (OK):   ${summary.classified}`);
  console.log(`Needs Review:      ${summary.needsReview}`);
  console.log(`Manual Overrides:  ${summary.manual}`);
  console.log(`Subject Mismatch:  ${summary.subjectMismatches}`);
  console.log(`Duplicate Numbers: ${summary.duplicateNumbers}`);
  console.log(`Crop Issues:       ${summary.cropIssues}`);
  console.log(`Scan Papers Skip:  ${summary.skippedScanPapers} (see ${SCAN_PAPERS_PATH})`);
}

run().catch((err) => {
  console.error("[pyq-indexer] Fatal error:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
