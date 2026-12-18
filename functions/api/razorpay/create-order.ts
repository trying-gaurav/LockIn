import {
  EdgeContext,
  PLAN_CATALOG,
  encodeBasicAuth,
  inspectRazorpayEnvDiagnostics,
  jsonResponse,
  resolveRazorpayCredentials,
  signOrderTokenEdge,
  verifySessionTokenEdge,
} from "../../../shared/razorpayEdge";

export async function onRequestPost(context: EdgeContext): Promise<Response> {
  const session = await verifySessionTokenEdge(
    context.request.headers.get("authorization"),
    context.env
  );
  if (!session) {
    return jsonResponse(
      { error: "Sign in required to create payment order." },
      401
    );
  }

  const body = (await context.request.json().catch(() => ({}))) as {
    planId?: string;
  };
  const plan = body.planId ? PLAN_CATALOG[body.planId] : undefined;
  if (!plan) {
    return jsonResponse({ error: "Unknown planId requested." }, 400);
  }

  const { keyId, keySecret } = resolveRazorpayCredentials(context.env);
  if (!keyId || !keySecret) {
    const diag = inspectRazorpayEnvDiagnostics(context.env);
    const missing = [
      !keyId ? "RAZORPAY_KEY_ID" : null,
      !keySecret ? "RAZORPAY_KEY_SECRET" : null,
    ]
      .filter(Boolean)
      .join(" & ");

    const envHint =
      diag.rzpLikeKeyNames.length > 0
        ? `Detected Razorpay variable names: ${diag.rzpLikeKeyNames.join(", ")}.`
        : `Cloudflare runtime received ${diag.customVarCount} custom variables.`;

    return jsonResponse(
      {
        error: `Missing ${missing} in Cloudflare Production runtime. ${envHint} Set both under Cloudflare Pages -> Settings -> Variables and Secrets (Production) and Retry deployment.`,
      },
      503
    );
  }

  try {
    const authBasic = encodeBasicAuth(keyId, keySecret);
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authBasic}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: plan.amountPaise,
        currency: "INR",
        receipt: `lockln_${session.uid.slice(0, 12)}_${Date.now()}`,
        notes: {
          uid: session.uid,
          planId: plan.id,
          email: session.email,
        },
      }),
    });

    if (!rzpRes.ok) {
      const msg = await rzpRes.text();
      return jsonResponse(
        { error: `Razorpay order creation failed: ${msg.slice(0, 160)}` },
        502
      );
    }

    const rzpOrder = (await rzpRes.json()) as {
      id: string;
      amount: number;
      currency: string;
    };

    const orderToken = await signOrderTokenEdge(
      {
        orderId: rzpOrder.id,
        uid: session.uid,
        email: session.email,
        planId: plan.id,
        amount: plan.amountPaise,
      },
      context.env
    );

    return jsonResponse({
      orderId: rzpOrder.id,
      orderToken,
      amount: plan.amountPaise,
      currency: "INR",
      keyId,
      planName: plan.name,
    });
  } catch {
    return jsonResponse(
      { error: "Unable to contact Razorpay Orders API from edge." },
      500
    );
  }
}
