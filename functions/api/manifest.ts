import {
  PaperEdgeEnv,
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

function manifestResponse(papers: ManifestEntry[]): Response {
  return new Response(JSON.stringify({ papers }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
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

function sanitizeManifestEntry(item: unknown): ManifestEntry | null {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const p = item as Record<string, unknown>;

  const id = normalizePaperId(p.id);
  if (!id) return null;

  const rawExam = String(p.exam || "").trim().toLowerCase();
  const exam: "JEE Main" | "JEE Advanced" =
    rawExam === "jee advanced" || rawExam === "advanced" || rawExam === "adv"
      ? "JEE Advanced"
      : rawExam === "jee main" || rawExam === "main"
      ? "JEE Main"
      : id.startsWith("advanced/")
      ? "JEE Advanced"
      : "JEE Main";

  const idYearMatch = id.match(/\/(\d{4})\//);
  const idYear = idYearMatch ? Number(idYearMatch[1]) : NaN;
  const rawYear = typeof p.year === "number" && Number.isFinite(p.year) ? p.year : NaN;
  const year =
    Number.isInteger(rawYear) && rawYear >= 2010 && rawYear <= 2026
      ? rawYear
      : Number.isInteger(idYear) && idYear >= 2010 && idYear <= 2026
      ? idYear
      : NaN;
  if (!Number.isInteger(year)) return null;

  const fallback = deriveSlugLabels(id);
  const date = typeof p.date === "string" && p.date.trim() ? p.date.trim() : fallback.date;
  const shift = typeof p.shift === "string" && p.shift.trim() ? p.shift.trim() : fallback.shift;
  if (!date && !shift) return null;

  // Strictly allow-list metadata fields only — never expose questions or answers
  const entry: ManifestEntry = {
    id,
    exam,
    year,
    date,
    shift,
    free: Boolean(p.free),
    available: p.available === true,
  };

  if (typeof p.questionCount === "number" && Number.isFinite(p.questionCount) && p.questionCount >= 0) {
    entry.questionCount = Math.round(p.questionCount);
  }
  if (typeof p.toAttempt === "number" && Number.isFinite(p.toAttempt) && p.toAttempt >= 0) {
    entry.toAttempt = Math.round(p.toAttempt);
  }

  return entry;
}

/**
 * Returns `manifest.json` directly from the private R2 bucket (`env.PAPERS`).
 * Public metadata only — no login required, cached for 5 minutes.
 * Never crashes if missing, empty, or invalid JSON (returns `{ papers: [] }`).
 */
export async function onRequestGet(context: ManifestContext): Promise<Response> {
  const bucket = context.env.PAPERS;
  if (!bucket || typeof bucket.get !== "function") {
    return manifestResponse([]);
  }

  const obj = await bucket.get("manifest.json").catch(() => null);
  if (!obj) {
    return manifestResponse([]);
  }

  let parsed: unknown;
  try {
    const rawText = await obj.text();
    if (!rawText || !rawText.trim()) {
      return manifestResponse([]);
    }
    parsed = JSON.parse(rawText);
  } catch {
    return manifestResponse([]);
  }

  const list =
    parsed &&
    typeof parsed === "object" &&
    !Array.isArray(parsed) &&
    Array.isArray((parsed as { papers?: unknown }).papers)
      ? (parsed as { papers: unknown[] }).papers
      : [];

  const deduped = new Map<string, ManifestEntry>();
  for (const item of list) {
    const entry = sanitizeManifestEntry(item);
    if (entry) {
      deduped.set(entry.id, entry);
    }
  }

  const papers = Array.from(deduped.values()).sort(
    (a, b) => b.year - a.year || a.id.localeCompare(b.id)
  );

  return manifestResponse(papers);
}
