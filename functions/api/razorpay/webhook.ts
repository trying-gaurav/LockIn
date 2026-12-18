import {
  EdgeContext,
  jsonResponse,
  resolveRazorpayCredentials,
  verifyWebhookSignatureEdge,
} from "../../../shared/razorpayEdge";

export async function onRequestPost(context: EdgeContext): Promise<Response> {
  const { webhookSecret } = resolveRazorpayCredentials(context.env);
  const sig = context.request.headers.get("x-razorpay-signature");
  const rawBodyText = await context.request.text();

  if (
    !webhookSecret ||
    !(await verifyWebhookSignatureEdge(rawBodyText, sig, webhookSecret))
  ) {
    return jsonResponse({ error: "Invalid webhook signature" }, 400);
  }

  try {
    JSON.parse(rawBodyText);
    return jsonResponse({ received: true });
  } catch {
    return jsonResponse({ error: "Malformed webhook payload" }, 400);
  }
}
