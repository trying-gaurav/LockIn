import {
  PAPER_ID_REGEX,
  PaperEdgeEnv,
  PaperMeta,
} from "../../shared/paperGate";

interface ManifestContext {
  request: Request;
  env: PaperEdgeEnv;
}

interface ManifestEntry {
  id: string;
  exam: "JEE Main" | "JEE Advanced";
  year: number;
  date: string;
  shift: string;
  free: boolean;
  available: boolean;
}

const MONTH_LABEL_MAP: Record<string, string> = {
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

function publicManifestResponse(papers: ManifestEntry[]): Response {
  return new Response(JSON.stringify({ papers }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=60",
    },
  });
}

function inferDateShiftFromIdOrTitle(
  id: string,
  exam: "JEE Main" | "JEE Advanced",
  year: number,
  title?: string
): { date: string; shift: string } {
  const slugPart = (id.split("/")[2] || "").toLowerCase();
  const titleText = String(title || "").toLowerCase();

  if (exam === "JEE Advanced") {
    const pMatch = `${slugPart} ${titleText}`.match(/\b(?:paper[-_\s]?|p)([12])\b/);
    return {
      date: `May ${year}`,
      shift: pMatch ? `Paper ${pMatch[1]}` : "Paper 1",
    };
  }

  // Matches "02-apr-s1" or "apr-02-s1" or "s2-apr-02-s1"
  const dayFirst = slugPart.match(
    /(\d{1,2})[-_](jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[-_]?s([12])\b/
  );
  if (dayFirst) {
    return {
      date: `${dayFirst[1].padStart(2, "0")} ${MONTH_LABEL_MAP[dayFirst[2]]}`,
      shift: `Shift ${dayFirst[3]}`,
    };
  }

  const monFirst = `${slugPart} ${titleText}`.match(
    /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[-_ ]?(\d{1,2})(?:[-_ ]*(?:shift[-_ ]*|s)([12]))?\b/
  );
  if (monFirst) {
    return {
      date: `${monFirst[2].padStart(2, "0")} ${MONTH_LABEL_MAP[monFirst[1]]}`,
      shift: `Shift ${monFirst[3] || "1"}`,
    };
  }

  const dayMonTitle = titleText.match(
    /(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:\s*(?:shift[-_ ]*|s)([12]))?/
  );
  if (dayMonTitle) {
    return {
      date: `${dayMonTitle[1].padStart(2, "0")} ${MONTH_LABEL_MAP[dayMonTitle[2]]}`,
      shift: `Shift ${dayMonTitle[3] || "1"}`,
    };
  }

  return { date: slugPart || `${year}`, shift: "Shift 1" };
}

function toManifestEntry(id: string, meta: Partial<PaperMeta> & { title?: string }): ManifestEntry | null {
  if (!PAPER_ID_REGEX.test(id)) return null;
  const parts = id.split("/");
  const fallbackExam: "JEE Main" | "JEE Advanced" =
    parts[0] === "advanced" ? "JEE Advanced" : "JEE Main";
  const fallbackYear = Number(parts[1]);

  const rawExam = String(meta.exam || "").trim().toLowerCase();
  const exam: "JEE Main" | "JEE Advanced" =
    rawExam === "jee advanced" || rawExam === "advanced" || rawExam === "adv"
      ? "JEE Advanced"
      : rawExam === "jee main" || rawExam === "main"
      ? "JEE Main"
      : fallbackExam;

  const year =
    typeof meta.year === "number" && Number.isFinite(meta.year)
      ? meta.year
      : fallbackYear;
  if (!Number.isFinite(year) || year < 2010 || year > 2026) return null;

  const inferred = inferDateShiftFromIdOrTitle(id, exam, year, meta.title);
  const date =
    typeof meta.date === "string" && meta.date.trim()
      ? meta.date.trim()
      : inferred.date;
  const shift =
    typeof meta.shift === "string" && meta.shift.trim()
      ? meta.shift.trim()
      : inferred.shift;
  if (!shift && !date) return null;

  return {
    id,
    exam,
    year,
    date,
    shift,
    free: Boolean(meta.free),
    available: true,
  };
}

function parseManifestEntries(raw: unknown): ManifestEntry[] {
  const list =
    raw && typeof raw === "object" && Array.isArray((raw as { papers?: unknown }).papers)
      ? ((raw as { papers: unknown[] }).papers)
      : [];
  const out: ManifestEntry[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const p = item as Partial<ManifestEntry>;
    if (typeof p.id !== "string") continue;
    const entry = toManifestEntry(p.id.trim(), p);
    if (entry && p.available !== false) {
      out.push(entry);
    }
  }
  return out;
}

/**
 * Returns metadata-only availability manifest for all papers uploaded in R2.
 * Zero questions or answers are ever returned.
 *
 * Fast path: if `manifest.json` exists in R2 bucket root, serves it in 1 read.
 * Auto-discovery fallback: lists `main/` and `advanced/` keys ending in `/meta.json`
 * so uploading any 2010–2026 shift to R2 unlocks it automatically without redeploying.
 */
export async function onRequestGet(context: ManifestContext): Promise<Response> {
  const bucket = context.env.PAPERS;
  if (!bucket || typeof bucket.get !== "function") {
    return publicManifestResponse([]);
  }

  const byId = new Map<string, ManifestEntry>();

  // Load prebuilt manifest.json at R2 root if present
  const rootManifest = await bucket.get("manifest.json").catch(() => null);
  if (rootManifest) {
    try {
      const parsed = await rootManifest.json();
      for (const entry of parseManifestEntries(parsed)) {
        byId.set(entry.id, entry);
      }
    } catch {
      // Ignore malformed manifest.json and rely on auto-discovery
    }
  }

  if (typeof bucket.list === "function") {
    const metaKeys: string[] = [];
    for (const prefix of ["main/", "advanced/"]) {
      let cursor: string | undefined;
      for (let page = 0; page < 10; page++) {
        const listed = await bucket
          .list({ prefix, cursor, limit: 1000 })
          .catch(() => null);
        if (!listed || !Array.isArray(listed.objects)) break;
        for (const obj of listed.objects) {
          if (typeof obj?.key === "string" && obj.key.endsWith("/meta.json")) {
            const paperId = obj.key.slice(0, -"/meta.json".length);
            if (PAPER_ID_REGEX.test(paperId) && !byId.has(paperId)) {
              metaKeys.push(obj.key);
            }
          }
        }
        if (!listed.truncated || !listed.cursor) break;
        cursor = listed.cursor;
      }
    }

    // Cap concurrent R2 reads so edge latency stays low
    const batchSize = 20;
    for (let i = 0; i < metaKeys.length; i += batchSize) {
      const batch = metaKeys.slice(i, i + batchSize);
      const loaded = await Promise.all(
        batch.map(async (key) => {
          const paperId = key.slice(0, -"/meta.json".length);
          const obj = await bucket.get(key).catch(() => null);
          if (!obj) return null;
          try {
            const meta = await obj.json<Partial<PaperMeta>>();
            return toManifestEntry(paperId, meta);
          } catch {
            return null;
          }
        })
      );
      for (const entry of loaded) {
        if (entry) byId.set(entry.id, entry);
      }
    }
  }

  const results = Array.from(byId.values()).sort(
    (a, b) => b.year - a.year || a.id.localeCompare(b.id)
  );
  return publicManifestResponse(results);
}
