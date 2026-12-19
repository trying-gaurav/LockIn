import {
  PaperEdgeEnv,
  PaperMeta,
  R2ObjectLike,
  buildR2Key,
  enforceOptionalRateLimit,
  isValidPaperId,
  verifyPaidPassAccess,
} from "../../shared/paperGate";
import { jsonResponse } from "../../shared/razorpayEdge";

interface PaperImageContext {
  request: Request;
  env: PaperEdgeEnv;
}

const IMAGE_FILE_REGEX = /^[a-zA-Z0-9._-]{1,120}\.(webp|png|jpe?g|gif|avif)$/i;

function getContentTypeFromFile(fileName: string, r2Type?: string): string {
  if (r2Type && r2Type.startsWith("image/")) return r2Type;
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".avif")) return "image/avif";
  return "image/webp";
}

export async function onRequestGet(context: PaperImageContext): Promise<Response> {
  const url = new URL(context.request.url);
  const id = (url.searchParams.get("id") || "").trim();
  const rawFile = (url.searchParams.get("file") || "").trim();
  const fileName = rawFile.replace(/^\/+/, "").replace(/^images?\//i, "");

  if (!isValidPaperId(id) || !IMAGE_FILE_REGEX.test(fileName)) {
    return jsonResponse({ error: "invalid_request" }, 400);
  }

  const bucket = context.env.PAPERS;
  if (!bucket || typeof bucket.get !== "function") {
    return jsonResponse({ error: "not_available" }, 404);
  }

  const metaObj = await bucket.get(buildR2Key(id, "meta")).catch(() => null);
  if (!metaObj) {
    return jsonResponse({ error: "not_available" }, 404);
  }

  let meta: PaperMeta;
  try {
    meta = await metaObj.json<PaperMeta>();
  } catch {
    return jsonResponse({ error: "not_available" }, 404);
  }

  const isFree = Boolean(meta?.free);

  if (!isFree) {
    const access = await verifyPaidPassAccess(context.request, context.env);
    if (!access.allowed) {
      return jsonResponse({ error: "pass_required" }, 403);
    }

    const rateLimitRes = await enforceOptionalRateLimit(context.env, access.userId);
    if (rateLimitRes) return rateLimitRes;
  }

  const candidateKeys = [
    `${id}/image/${fileName}`,
    `${id}/images/${fileName}`,
  ];

  let imgObj: R2ObjectLike | null = null;
  for (const key of candidateKeys) {
    imgObj = await bucket.get(key).catch(() => null);
    if (imgObj) break;
  }

  if (!imgObj || !imgObj.body) {
    return jsonResponse({ error: "not_available" }, 404);
  }

  const r2Meta = imgObj as R2ObjectLike & {
    httpMetadata?: { contentType?: string };
  };
  const contentType = getContentTypeFromFile(
    fileName,
    r2Meta.httpMetadata?.contentType
  );

  return new Response(imgObj.body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": isFree ? "public, max-age=3600" : "private, max-age=3600",
      "CDN-Cache-Control": "no-store",
      "Cloudflare-CDN-Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      Vary: "Authorization, X-Firebase-Id-Token",
    },
  });
}

