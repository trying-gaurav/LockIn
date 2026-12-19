import {
  PaperEdgeEnv,
  PaperMeta,
  buildR2Key,
  isValidPaperId,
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

function buildCandidateImageKeys(paperId: string, file: string): string[] {
  const keys = new Set<string>();
  keys.add(`${paperId}/${file}`);

  const stripped = file.replace(/^(image|images|img)\//i, "");
  if (stripped && stripped !== file) {
    keys.add(`${paperId}/${stripped}`);
  }

  for (const folder of ["image", "images", "img"]) {
    keys.add(`${paperId}/${folder}/${stripped}`);
  }

  return Array.from(keys);
}

export async function onRequestGet(context: PaperImageContext): Promise<Response> {
  const url = new URL(context.request.url);
  const id = (url.searchParams.get("id") || "").trim();
  const rawFile = url.searchParams.get("file") || "";
  const file = sanitizeImageFileParam(rawFile);

  if (!isValidPaperId(id) || !file) {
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

  if (!meta?.free) {
    const access = await verifyPaidPassAccess(context.request, context.env);
    if (!access.allowed) {
      return jsonResponse({ error: "pass_required" }, 403);
    }
  }

  const candidates = buildCandidateImageKeys(id, file);
  let foundObj: Awaited<ReturnType<typeof bucket.get>> = null;

  for (const key of candidates) {
    const obj = await bucket.get(key).catch(() => null);
    if (obj) {
      foundObj = obj;
      break;
    }
  }

  if (!foundObj) {
    return jsonResponse({ error: "not_available" }, 404);
  }

  const body = foundObj.body;
  if (!body) {
    return jsonResponse({ error: "not_available" }, 404);
  }

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": detectImageContentType(file),
      "Cache-Control": "private, max-age=3600",
      "CDN-Cache-Control": "no-store",
      "Cloudflare-CDN-Cache-Control": "no-store",
      Vary: "Authorization, X-Firebase-Id-Token",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
