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

function publicManifestResponse(papers: ManifestEntry[]): Response {
  return new Response(JSON.stringify({ papers }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}

function toManifestEntry(id: string, meta: Partial<PaperMeta>): ManifestEntry | null {
  if (!PAPER_ID_REGEX.test(id)) return null;
  const parts = id.split("/");
  const fallbackExam: "JEE Main" | "JEE Advanced" =
    parts[0] === "advanced" ? "JEE Advanced" : "JEE Main";
  const fallbackYear = Number(parts[1]);

  const exam =
    meta.exam === "JEE Main" || meta.exam === "JEE Advanced"
      ? meta.exam
      : fallbackExam;
  const year =
    typeof meta.year === "number" && Number.isFinite(meta.year)
      ? meta.year
      : fallbackYear;
  if (!Number.isFinite(year) || year < 2010 || year > 2026) return null;

  const date = typeof meta.date === "string" ? meta.date.trim() : "";
  const shift = typeof meta.shift === "string" ? meta.shift.trim() : "";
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
