import {
  IncomingAnswerItem,
  PaperEdgeEnv,
  PaperSubjectFileRaw,
  buildR2Key,
  normalizePaperId,
  normalizePaperMeta,
  normalizeSubjectFileRaw,
  scorePaperResponses,
  verifyPaidPassAccess,
} from "../../../shared/paperGate";
import { jsonResponse } from "../../../shared/razorpayEdge";

interface PaperContext {
  request: Request;
  env: PaperEdgeEnv;
}

const SUBJECT_PARTS = ["phy", "chem", "math"] as const;

export async function onRequestPost(context: PaperContext): Promise<Response> {
  let body: {
    id?: string;
    responses?: Record<string, IncomingAnswerItem | string>;
  };

  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const id = normalizePaperId(body?.id);
  if (!id) {
    return jsonResponse({ error: "invalid_request" }, 400);
  }

  const responses =
    body?.responses && typeof body.responses === "object" && !Array.isArray(body.responses)
      ? body.responses
      : {};

  const bucket = context.env.PAPERS;
  if (!bucket || typeof bucket.get !== "function") {
    return jsonResponse({ error: "not_available" }, 404);
  }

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

  if (!meta?.free) {
    const access = await verifyPaidPassAccess(context.request, context.env);
    if (!access.allowed) {
      return jsonResponse({ error: "pass_required" }, 403);
    }
  }

  const loadedSubjects: PaperSubjectFileRaw[] = [];
  for (const part of SUBJECT_PARTS) {
    const obj = await bucket.get(buildR2Key(id, part)).catch(() => null);
    if (!obj) continue;
    try {
      const parsed = await obj.json();
      const normalized = normalizeSubjectFileRaw(parsed, part);
      if (normalized.questions.length > 0) {
        loadedSubjects.push(normalized);
      }
    } catch {
      // Skip malformed subject file
    }
  }

  if (loadedSubjects.length === 0) {
    return jsonResponse({ error: "not_available" }, 404);
  }

  const scored = scorePaperResponses(id, meta, loadedSubjects, responses);
  return jsonResponse(scored, 200);
}
