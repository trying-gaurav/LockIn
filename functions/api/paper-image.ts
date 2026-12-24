import {
  PaperEdgeEnv,
  PaperMeta,
  buildR2Key,
  normalizePaperId,
  normalizePaperMeta,
  verifyPaidPassAccess,
} from "../../shared/paperGate";
import { jsonResponse } from "../../shared/razorpayEdge";

interface PaperImageContext {
  request: Request;
  env: PaperEdgeEnv;
}

const IMAGE_FILE_REGEX =
  /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,120}\.(webp|png|jpe?g|gif|svg)$/i;

function sanitizeImageFileParam(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  if (
    cleaned.startsWith("/") ||
    cleaned.includes("..") ||
    cleaned.includes("\\") ||
    cleaned.includes("//")
  ) {
    return null;
  }
  if (!IMAGE_FILE_REGEX.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function detectImageContentType(file: string): string {
  const lower = file.toLowerCase();
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

interface MetaCacheEntry {
  meta: PaperMeta;
  expiresAt: number;
}

const META_CACHE_TTL_MS = 60_000;
const MAX_CACHE_SIZE = 200;
const metaCache = new Map<string, MetaCacheEntry>();
const workingFolderCache = new Map<string, string>();

function setBounded<K, V>(map: Map<K, V>, key: K, value: V): void {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > MAX_CACHE_SIZE) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

function buildCandidateImageKeys(
  paperId: string,
  file: string
): Array<{ key: string; folder: string }> {
  const seen = new Set<string>();
  const out: Array<{ key: string; folder: string }> = [];
  const push = (key: string, folder: string) => {
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ key, folder });
    }
  };

  const stripped = file.replace(/^(image|images|img)\//i, "");
  const cachedFolder = workingFolderCache.get(paperId);
  if (cachedFolder !== undefined) {
    push(`${paperId}/${cachedFolder}${stripped}`, cachedFolder);
  }

  // Exact file path as stored in JSON
  const explicitMatch = file.match(/^(image|images|img)\//i);
  const explicitFolder = explicitMatch ? `${explicitMatch[1].toLowerCase()}/` : "";
  push(`${paperId}/${file}`, explicitFolder);

  if (stripped && stripped !== file) {
    push(`${paperId}/${stripped}`, "");
  }

  for (const folder of ["image/", "images/", "img/"]) {
    push(`${paperId}/${folder}${stripped}`, folder);
  }

  return out;
}

export async function onRequestGet(context: PaperImageContext): Promise<Response> {
  const url = new URL(context.request.url);
  const id = normalizePaperId(url.searchParams.get("id") || "");
  const rawFile = url.searchParams.get("file") || "";
  const file = sanitizeImageFileParam(rawFile);

  if (!id || !file) {
    return jsonResponse({ error: "invalid_request" }, 400);
  }

  const bucket = context.env.PAPERS;
  if (!bucket || typeof bucket.get !== "function") {
    return jsonResponse({ error: "not_available" }, 404);
  }

  const now = Date.now();
  let meta: PaperMeta | null = null;
  const cachedMeta = metaCache.get(id);
  if (cachedMeta && cachedMeta.expiresAt > now) {
    meta = cachedMeta.meta;
  } else {
    const metaObj = await bucket.get(buildR2Key(id, "meta")).catch(() => null);
    if (!metaObj) {
      return jsonResponse({ error: "not_available" }, 404);
    }
    try {
      const normalized = normalizePaperMeta(await metaObj.json(), id);
      if (!normalized) {
        return jsonResponse({ error: "not_available" }, 404);
      }
      meta = normalized;
      setBounded(metaCache, id, { meta, expiresAt: now + META_CACHE_TTL_MS });
    } catch {
      return jsonResponse({ error: "not_available" }, 404);
    }
  }

  if (!meta?.free) {
    const access = await verifyPaidPassAccess(context.request, context.env);
    if (!access.allowed) {
      return jsonResponse({ error: "pass_required" }, 403);
    }
  }

  const candidates = buildCandidateImageKeys(id, file);
  let foundObj: Awaited<ReturnType<typeof bucket.get>> = null;

  for (const candidate of candidates) {
    const obj = await bucket.get(candidate.key).catch(() => null);
    if (obj) {
      foundObj = obj;
      setBounded(workingFolderCache, id, candidate.folder);
      break;
    }
  }

  if (!foundObj) {
    return jsonResponse({ error: "not_available" }, 404);
  }

  const etag = (foundObj as unknown as { httpEtag?: string }).httpEtag;
  const ifNoneMatch = context.request.headers.get("If-None-Match");
  const baseHeaders: Record<string, string> = {
    "Content-Type": detectImageContentType(file),
    "Cache-Control": "private, max-age=86400, immutable",
    "CDN-Cache-Control": "no-store",
    "Cloudflare-CDN-Cache-Control": "no-store",
    Vary: "Authorization, X-Firebase-Id-Token",
    "X-Content-Type-Options": "nosniff",
  };
  if (etag) {
    baseHeaders.ETag = etag;
    if (ifNoneMatch && ifNoneMatch === etag) {
      return new Response(null, { status: 304, headers: baseHeaders });
    }
  }

  const body = foundObj.body;
  if (!body) {
    return jsonResponse({ error: "not_available" }, 404);
  }

  return new Response(body, {
    status: 200,
    headers: baseHeaders,
  });
}
