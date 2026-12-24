import {
  PaperEdgeEnv,
  PaperMeta,
  buildR2Key,
  normalizePaperId,
  normalizePaperMeta,
  sanitizeWebpFileParam,
  verifyPaidPassAccess,
} from "../../../shared/paperGate";
import { jsonResponse } from "../../../shared/razorpayEdge";

interface PaperImgContext {
  request: Request;
  env: PaperEdgeEnv;
}

interface MetaCacheEntry {
  meta: PaperMeta;
  expiresAt: number;
}

const META_CACHE_TTL_MS = 60_000;
const MAX_CACHE_SIZE = 200;
const metaCache = new Map<string, MetaCacheEntry>();

function setBounded<K, V>(map: Map<K, V>, key: K, value: V): void {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > MAX_CACHE_SIZE) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

/**
 * Streams a `.webp` stem/option image from the private R2 bucket (`env.PAPERS`):
 *   GET /api/paper/img?id=<paper id>&f=<relative .webp path>
 *
 * Strictly validates `id` and `f` against allow-lists and enforces the exact
 * same `free` / paid pass check as `/api/paper`.
 */
export async function onRequestGet(context: PaperImgContext): Promise<Response> {
  const url = new URL(context.request.url);
  const id = normalizePaperId(url.searchParams.get("id") || "");
  const f = sanitizeWebpFileParam(url.searchParams.get("f") || "");

  if (!id || !f) {
    return jsonResponse({ error: "invalid_request" }, 400);
  }

  const bucket = context.env.PAPERS;
  if (!bucket || typeof bucket.get !== "function") {
    return jsonResponse({ error: "not_available" }, 404);
  }

  const now = Date.now();
  let meta: PaperMeta | null = null;
  const cached = metaCache.get(id);
  if (cached && cached.expiresAt > now) {
    meta = cached.meta;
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

  const key = `${id}/${f}`;
  const obj = await bucket.get(key).catch(() => null);
  if (!obj || !obj.body) {
    return jsonResponse({ error: "not_available" }, 404);
  }

  const etag = (obj as unknown as { httpEtag?: string }).httpEtag;
  const ifNoneMatch = context.request.headers.get("If-None-Match");
  const headers: Record<string, string> = {
    "Content-Type": "image/webp",
    "Cache-Control": "private, max-age=86400",
    "CDN-Cache-Control": "no-store",
    "Cloudflare-CDN-Cache-Control": "no-store",
    Vary: "Authorization, X-Firebase-Id-Token",
    "X-Content-Type-Options": "nosniff",
  };
  if (etag) {
    headers.ETag = etag;
    if (ifNoneMatch && ifNoneMatch === etag) {
      return new Response(null, { status: 304, headers });
    }
  }

  return new Response(obj.body, {
    status: 200,
    headers,
  });
}
