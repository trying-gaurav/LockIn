import {
  EdgeContext,
  inspectRazorpayEnvDiagnostics,
  jsonResponse,
} from "../../../shared/razorpayEdge";

export async function onRequestGet(context: EdgeContext): Promise<Response> {
  const diag = inspectRazorpayEnvDiagnostics(context.env);
  return jsonResponse({
    ok: true,
    version: "locklnx-edge-v3",
    ready: diag.hasKeyId && diag.hasKeySecret,
    hasKeyId: diag.hasKeyId,
    hasKeySecret: diag.hasKeySecret,
    customVarCount: diag.customVarCount,
    rzpLikeKeyNames: diag.rzpLikeKeyNames,
    cfBranch: diag.cfBranch,
  });
}
