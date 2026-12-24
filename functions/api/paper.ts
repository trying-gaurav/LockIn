import {
  PaperEdgeEnv,
  buildR2Key,
  enforceOptionalRateLimit,
  inspectSafeTopLevelKeys,
  isValidPaperPart,
  normalizePaperId,
  normalizePaperMeta,
  privateJsonResponse,
  stripAnswersFromSubject,
  verifyPaidPassAccess,
} from "../../shared/paperGate";
import { jsonResponse } from "../../shared/razorpayEdge";

interface PaperContext {
  request: Request;
  env: PaperEdgeEnv;
}

export async function onRequestGet(context: PaperContext): Promise<Response> {
  const url = new URL(context.request.url);
  const id = normalizePaperId(url.searchParams.get("id") || "");
  const part = (url.searchParams.get("part") || "").trim();

  if (!id || !isValidPaperPart(part)) {
    return jsonResponse({ error: "invalid_request" }, 400);
  }

  const bucket = context.env.PAPERS;
  if (!bucket || typeof bucket.get !== "function") {
    return jsonResponse({ error: "not_available" }, 404);
  }

  // Always check meta.json first to determine existence & free flag
  const metaObj = await bucket.get(buildR2Key(id, "meta")).catch(() => null);
  if (!metaObj) {
    return jsonResponse({ error: "not_available" }, 404);
  }

  let rawMeta: unknown;
  try {
    rawMeta = await metaObj.json();
  } catch {
    return jsonResponse({ error: "not_available" }, 404);
  }

  const meta = normalizePaperMeta(rawMeta, id);
  if (!meta) {
    return jsonResponse({ error: "not_available" }, 404);
  }

  const isFree = Boolean(meta.free);

  if (!isFree) {
    const access = await verifyPaidPassAccess(context.request, context.env);
    if (!access.allowed) {
      return jsonResponse({ error: "pass_required" }, 403);
    }

    const rateLimitRes = await enforceOptionalRateLimit(context.env, access.userId);
    if (rateLimitRes) return rateLimitRes;
  }

  if (part === "meta") {
    return privateJsonResponse(meta, 200);
  }

  const subjectObj = await bucket.get(buildR2Key(id, part)).catch(() => null);
  if (!subjectObj) {
    return jsonResponse({ error: "not_available" }, 404);
  }

  let rawSubject: unknown;
  try {
    rawSubject = await subjectObj.json();
  } catch {
    return jsonResponse({ error: "not_available" }, 404);
  }

  // Strip all answer keys before sending questions to the browser
  const sanitized = stripAnswersFromSubject(rawSubject, part, meta);
  if (sanitized.questions.length === 0) {
    return jsonResponse(
      {
        error: "empty_subject",
        topLevelKeys: inspectSafeTopLevelKeys(rawSubject),
      },
      404
    );
  }
  return privateJsonResponse(sanitized, 200);
}
