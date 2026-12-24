import {
  PaperEdgeEnv,
  R2BucketLike,
  normalizePaperId,
} from "../../shared/paperGate";

interface ManifestContext {
  request: Request;
  env: PaperEdgeEnv;
}

export interface ManifestEntry {
  id: string;
  exam: "JEE Main" | "JEE Advanced";
  year: number;
  date: string;
  shift: string;
  free: boolean;
  available: boolean;
  questionCount?: number;
  toAttempt?: number;
}

const VALID_YEAR_MIN = 2010;
const VALID_YEAR_MAX = 2026;
const YEAR_PREFIX_REGEX = /^(main|advanced)\/(201\d|202[0-6])\/$/;
const META_KEY_REGEX = /^(main|advanced)\/(201\d|202[0-6])\/[a-z0-9][a-z0-9-]{0,39}\/meta\.json$/;

function manifestResponse(papers: ManifestEntry[]): Response {
  return new Response(JSON.stringify({ papers }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": papers.length > 0 ? "public, max-age=300" : "public, max-age=30",
    },
  });
}

function deriveSlugLabels(id: string): { date: string; shift: string } {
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

function extractRawPaperList(parsed: unknown): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  if (!parsed || typeof parsed !== "object") return [];
  const obj = parsed as Record<string, unknown>;
  if (Array.isArray(obj.papers)) return obj.papers;
  if (Array.isArray(obj.items)) return obj.items;
  if (Array.isArray(obj.entries)) return obj.entries;
  const merged: unknown[] = [];
  if (Array.isArray(obj.main)) merged.push(...obj.main);
  if (Array.isArray(obj.advanced)) merged.push(...obj.advanced);
  return merged;
}

function normalizeCandidateId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/\/meta\.json$/i, "").replace(/\/+$/, "");
  return normalizePaperId(cleaned);
}

function parseFiniteInt(val: unknown): number | null {
  const n = typeof val === "number" ? val : typeof val === "string" && val.trim() ? Number(val) : NaN;
  return Number.isFinite(n) ? Math.round(n) : null;
}

function sanitizeManifestEntry(
  item: unknown,
  defaultExamHint?: "JEE Main" | "JEE Advanced",
  defaultAvailable = false
): ManifestEntry | null {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const p = item as Record<string, unknown>;

  const id =
    normalizeCandidateId(p.id) ||
    normalizeCandidateId(p.path) ||
    normalizeCandidateId(p.key);
  if (!id) return null;

  const rawExam = String(p.exam || "").trim().toLowerCase();
  const exam: "JEE Main" | "JEE Advanced" =
    rawExam === "jee advanced" || rawExam === "advanced" || rawExam === "adv"
      ? "JEE Advanced"
      : rawExam === "jee main" || rawExam === "main"
      ? "JEE Main"
      : id.startsWith("advanced/")
      ? "JEE Advanced"
      : id.startsWith("main/")
      ? "JEE Main"
      : defaultExamHint ?? "JEE Main";

  const idYearMatch = id.match(/\/(\d{4})\//);
  const idYear = idYearMatch ? Number(idYearMatch[1]) : NaN;
  const rawYear = parseFiniteInt(p.year);
  const year =
    rawYear !== null && rawYear >= VALID_YEAR_MIN && rawYear <= VALID_YEAR_MAX
      ? rawYear
      : Number.isInteger(idYear) && idYear >= VALID_YEAR_MIN && idYear <= VALID_YEAR_MAX
      ? idYear
      : NaN;
  if (!Number.isInteger(year)) return null;

  const fallback = deriveSlugLabels(id);
  const date = typeof p.date === "string" && p.date.trim() ? p.date.trim() : fallback.date;
  const shift = typeof p.shift === "string" && p.shift.trim() ? p.shift.trim() : fallback.shift;
  if (!date && !shift) return null;

  const available =
    typeof p.available === "boolean" ? p.available : defaultAvailable;

  // Strictly allow-list metadata fields only — never expose questions or answers
  const entry: ManifestEntry = {
    id,
    exam,
    year,
    date,
    shift,
    free: Boolean(p.free),
    available,
  };

  const qCount = parseFiniteInt(p.questionCount ?? p.totalPrinted);
  if (qCount !== null && qCount >= 0) {
    entry.questionCount = qCount;
  }
  const toAttempt = parseFiniteInt(p.toAttempt);
  if (toAttempt !== null && toAttempt >= 0) {
    entry.toAttempt = toAttempt;
  }

  return entry;
}

function buildEntryFromDiscoveredId(
  id: string,
  metaRaw: unknown
): ManifestEntry | null {
  const metaObj =
    metaRaw && typeof metaRaw === "object" && !Array.isArray(metaRaw)
      ? (metaRaw as Record<string, unknown>)
      : {};
  return sanitizeManifestEntry({ ...metaObj, id }, undefined, true);
}

async function readJsonKey(bucket: R2BucketLike, key: string): Promise<unknown | null> {
  const obj = await bucket.get(key).catch(() => null);
  if (!obj) return null;
  try {
    const rawText = await obj.text();
    if (!rawText || !rawText.trim()) return null;
    return JSON.parse(rawText);
  } catch {
    return null;
  }
}

async function discoverPaperIdsFromPrefix(
  bucket: R2BucketLike,
  examPrefix: "main/" | "advanced/",
  maxListCalls: number
): Promise<string[]> {
  if (typeof bucket.list !== "function" || maxListCalls <= 0) return [];
  const discovered = new Set<string>();
  let callsUsed = 0;

  // First try delimiter-based listing: 1 call lists all year folders (main/2010/, ..., main/2026/)
  let cursor: string | undefined;
  const yearPrefixes: string[] = [];
  let supportsDelimiter = false;

  for (let page = 0; page < 4 && callsUsed < maxListCalls; page++) {
    callsUsed += 1;
    const res = await bucket
      .list({ prefix: examPrefix, delimiter: "/", limit: 200, cursor })
      .catch(() => null);
    if (!res) break;

    if (Array.isArray(res.delimitedPrefixes) && res.delimitedPrefixes.length > 0) {
      supportsDelimiter = true;
      for (const p of res.delimitedPrefixes) {
        if (YEAR_PREFIX_REGEX.test(p)) {
          yearPrefixes.push(p);
        }
      }
    }

    for (const obj of res.objects || []) {
      const m = obj.key.match(META_KEY_REGEX);
      if (m) {
        const id = normalizeCandidateId(obj.key);
        if (id) discovered.add(id);
      }
    }

    if (!res.truncated || !res.cursor) break;
    cursor = res.cursor;
  }

  if (supportsDelimiter) {
    // List newest years first so recent & 2010-2026 folders are both covered quickly
    const uniqueYears = Array.from(new Set(yearPrefixes)).sort((a, b) =>
      b.localeCompare(a)
    );
    for (const yearPrefix of uniqueYears) {
      if (callsUsed >= maxListCalls) break;
      let yCursor: string | undefined;
      for (let page = 0; page < 4 && callsUsed < maxListCalls; page++) {
        callsUsed += 1;
        const res = await bucket
          .list({ prefix: yearPrefix, delimiter: "/", limit: 200, cursor: yCursor })
          .catch(() => null);
        if (!res) break;

        for (const p of res.delimitedPrefixes || []) {
          const id = normalizeCandidateId(p);
          if (id) discovered.add(id);
        }
        for (const obj of res.objects || []) {
          const m = obj.key.match(META_KEY_REGEX);
          if (m) {
            const id = normalizeCandidateId(obj.key);
            if (id) discovered.add(id);
          }
        }

        if (!res.truncated || !res.cursor) break;
        yCursor = res.cursor;
      }
    }
    return Array.from(discovered);
  }

  // Fallback for buckets/mocks that ignore `delimiter`
  let flatCursor: string | undefined;
  for (let page = 0; page < 6 && callsUsed < maxListCalls; page++) {
    callsUsed += 1;
    const res = await bucket
      .list({ prefix: examPrefix, limit: 1000, cursor: flatCursor })
      .catch(() => null);
    if (!res) break;
    for (const obj of res.objects || []) {
      const m = obj.key.match(META_KEY_REGEX);
      if (m) {
        const id = normalizeCandidateId(obj.key);
        if (id) discovered.add(id);
      }
    }
    if (!res.truncated || !res.cursor) break;
    flatCursor = res.cursor;
  }

  return Array.from(discovered);
}

/**
 * Returns merged public paper metadata from the private R2 bucket (`env.PAPERS`):
 * 1. Reads root `manifest.json` (plus optional `main/manifest.json` / `main/index.json`).
 * 2. Discovers any additional `main/<year>/<slug>` or `advanced/<year>/<slug>` folders via R2 `list()`.
 * Public metadata only — no login required, never exposes questions or answers.
 * Never crashes if missing, empty, or invalid JSON (returns `{ papers: [] }`).
 */
export async function onRequestGet(context: ManifestContext): Promise<Response> {
  const bucket = context.env.PAPERS;
  if (!bucket || typeof bucket.get !== "function") {
    return manifestResponse([]);
  }

  const deduped = new Map<string, ManifestEntry>();

  // 1. Read primary root manifest.json and optional exam-level index files
  const manifestSources: Array<{
    key: string;
    examHint?: "JEE Main" | "JEE Advanced";
  }> = [
    { key: "manifest.json" },
    { key: "main/manifest.json", examHint: "JEE Main" },
    { key: "main/index.json", examHint: "JEE Main" },
    { key: "advanced/manifest.json", examHint: "JEE Advanced" },
    { key: "advanced/index.json", examHint: "JEE Advanced" },
  ];

  for (const src of manifestSources) {
    // Only check fallback exam-level index files if root manifest is absent or to merge missing entries
    const parsed = await readJsonKey(bucket, src.key);
    if (!parsed) continue;
    const list = extractRawPaperList(parsed);
    for (const item of list) {
      const entry = sanitizeManifestEntry(item, src.examHint, false);
      if (entry && !deduped.has(entry.id)) {
        deduped.set(entry.id, entry);
      }
    }
  }

  // 2. Discover any uploaded R2 folders (e.g. main/2010/25-apr-s1) missing from manifest.json
  if (typeof bucket.list === "function") {
    const [mainIds, advIds] = await Promise.all([
      discoverPaperIdsFromPrefix(bucket, "main/", 24),
      discoverPaperIdsFromPrefix(bucket, "advanced/", 12),
    ]);
    const missingIds = [...mainIds, ...advIds].filter((id) => !deduped.has(id));

    // Batch meta.json reads within safe subrequest limits
    const maxMetaReads = 30;
    const toVerify = missingIds.slice(0, maxMetaReads);
    for (let i = 0; i < toVerify.length; i += 6) {
      const batch = toVerify.slice(i, i + 6);
      const metas = await Promise.all(
        batch.map(async (id) => ({
          id,
          meta: await readJsonKey(bucket, `${id}/meta.json`),
        }))
      );
      for (const { id, meta } of metas) {
        if (!meta) continue;
        const entry = buildEntryFromDiscoveredId(id, meta);
        if (entry) {
          deduped.set(entry.id, entry);
        }
      }
    }

    // Include any overflow discovered folder IDs safely via slug labels
    for (const id of missingIds.slice(maxMetaReads)) {
      const entry = sanitizeManifestEntry({ id }, undefined, true);
      if (entry) {
        deduped.set(entry.id, entry);
      }
    }
  }

  const papers = Array.from(deduped.values()).sort(
    (a, b) => b.year - a.year || a.id.localeCompare(b.id)
  );

  return manifestResponse(papers);
}
