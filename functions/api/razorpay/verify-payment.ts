import {
  EdgeContext,
  PLAN_CATALOG,
  encodeBasicAuth,
  jsonResponse,
  resolveRazorpayCredentials,
  verifyOrderTokenEdge,
  verifyRazorpaySignatureEdge,
  verifySessionTokenEdge,
} from "../../../shared/razorpayEdge";

export async function onRequestPost(context: EdgeContext): Promise<Response> {
  const session = await verifySessionTokenEdge(
    context.request.headers.get("authorization"),
    context.env
  );
  if (!session) {
    return jsonResponse({ error: "Authentication required." }, 401);
  }

  const body = (await context.request.json().catch(() => ({}))) as {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
    orderToken?: string;
  };

  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    orderToken,
  } = body;

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return jsonResponse({ error: "Missing Razorpay payment fields." }, 400);
  }

  const { keyId, keySecret } = resolveRazorpayCredentials(context.env);
  if (!keySecret) {
    return jsonResponse(
      { error: "RAZORPAY_KEY_SECRET is not configured." },
      503
    );
  }

  // Stateless isolate-safe order ownership lookup: signed orderToken OR Razorpay Order API fallback
  let verifiedPlanId: string | null = null;
  let verifiedAmountPaise = 0;

  const tokenData = await verifyOrderTokenEdge(orderToken, context.env);
  if (
    tokenData &&
    tokenData.orderId === razorpay_order_id &&
    tokenData.uid === session.uid
  ) {
    verifiedPlanId = tokenData.planId;
    verifiedAmountPaise = tokenData.amount;
  } else if (keyId) {
    try {
      const orderLookup = await fetch(
        `https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpay_order_id)}`,
        {
          headers: {
            Authorization: `Basic ${encodeBasicAuth(keyId, keySecret)}`,
            Accept: "application/json",
            "User-Agent": "Locklnx-Checkout/1.0",
          },
        }
      );
      if (orderLookup.ok) {
        const orderInfo = (await orderLookup.json()) as {
          amount?: number;
          notes?: { uid?: string; planId?: string };
        };
        if (orderInfo.notes?.uid === session.uid && orderInfo.notes?.planId) {
          verifiedPlanId = orderInfo.notes.planId;
          verifiedAmountPaise = Number(orderInfo.amount || 0);
        }
      }
    } catch {
      // Handled by ownership check below
    }
  }

  if (!verifiedPlanId) {
    return jsonResponse({ error: "Order ownership check failed." }, 403);
  }

  const validSignature = await verifyRazorpaySignatureEdge(
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    keySecret
  );
  if (!validSignature) {
    return jsonResponse(
      { error: "Payment signature verification failed." },
      400
    );
  }

  const planSpec = PLAN_CATALOG[verifiedPlanId];
  const days = planSpec?.days ?? 30;
  const planExpiry = Date.now() + days * 24 * 60 * 60 * 1000;
  const amountPaise = planSpec?.amountPaise ?? verifiedAmountPaise;

  return jsonResponse({
    verified: true,
    orderId: razorpay_order_id,
    paymentId: razorpay_payment_id,
    planTier: verifiedPlanId,
    planExpiry,
    amountINR: Math.round(amountPaise / 100),
    alreadyActivated: false,
  });
}
