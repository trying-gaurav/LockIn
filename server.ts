import "dotenv/config";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import express from "express";
import { createServer as createViteServer } from "vite";

interface ServerPlanSpec {
  id: string;
  name: string;
  days: number;
  amountPaise: number;
}

const PLAN_CATALOG: Record<string, ServerPlanSpec> = {
  starter_149: { id: "starter_149", name: "Starter Pass", days: 90, amountPaise: 14900 },
  core_249: { id: "core_249", name: "Core Pass", days: 180, amountPaise: 24900 },
  full_499: { id: "full_499", name: "Full Pass", days: 365, amountPaise: 49900 },
  plan_1m_34: { id: "plan_1m_34", name: "1 Month Pass", days: 30, amountPaise: 3400 },
  plan_3m_59: { id: "plan_3m_59", name: "3 Months Pass", days: 90, amountPaise: 5900 },
  plan_6m_89: { id: "plan_6m_89", name: "6 Months Pass", days: 180, amountPaise: 8900 },
  plan_1y_129: { id: "plan_1y_129", name: "1 Year Pass", days: 365, amountPaise: 12900 },
  plan_dropper_149: { id: "plan_dropper_149", name: "Dropper 1Y Pass", days: 365, amountPaise: 14900 },
  plan_2y_199: { id: "plan_2y_199", name: "2 Years Pass", days: 730, amountPaise: 19900 },
};

interface OrderRecord {
  orderId: string;
  uid: string;
  email: string;
  planId: string;
  amount: number;
  currency: "INR";
  status: "created" | "paid" | "failed";
  paymentId?: string;
  planExpiry?: number;
  createdAt: number;
  verifiedAt?: number;
}

// In-memory order and activation stores (idempotent across verify & webhook)
const orderStore = new Map<string, OrderRecord>();
const userPlanStore = new Map<string, { planTier: string; planExpiry: number }>();

const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");

function signSessionToken(payload: { uid: string; email: string; name: string }): string {
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 24 * 60 * 60 * 1000 })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

function verifySessionToken(
  authHeader: string | undefined
): { uid: string; email: string; name: string } | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(body)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      uid?: string;
      email?: string;
      name?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.email || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return {
      uid: parsed.uid,
      email: parsed.email,
      name: parsed.name || "Aspirant",
    };
  } catch {
    return null;
  }
}

export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string
): boolean {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(signature || ""), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  webhookSecret: string
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function activatePlanIdempotently(order: OrderRecord, paymentId: string): {
  planTier: string;
  planExpiry: number;
  alreadyActivated: boolean;
} {
  if (order.status === "paid" && order.planExpiry) {
    return {
      planTier: order.planId,
      planExpiry: order.planExpiry,
      alreadyActivated: true,
    };
  }
  const spec = PLAN_CATALOG[order.planId];
  const durationMs = (spec?.days ?? 30) * 24 * 60 * 60 * 1000;
  const existingUserPlan = userPlanStore.get(order.uid);
  const baseStart =
    existingUserPlan && existingUserPlan.planExpiry > Date.now()
      ? existingUserPlan.planExpiry
      : Date.now();
  const planExpiry = baseStart + durationMs;

  order.status = "paid";
  order.paymentId = paymentId;
  order.planExpiry = planExpiry;
  order.verifiedAt = Date.now();
  orderStore.set(order.orderId, order);
  userPlanStore.set(order.uid, { planTier: order.planId, planExpiry });

  return {
    planTier: order.planId,
    planExpiry,
    alreadyActivated: false,
  };
}

async function startServer() {
  const app = express();
  app.set("trust proxy", true);

  // Webhook route MUST receive raw request bytes before express.json() parses body
  app.post(
    "/api/razorpay/webhook",
    express.raw({ type: "application/json" }),
    (req, res) => {
      const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || "";
      const sig = req.header("x-razorpay-signature");
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(JSON.stringify(req.body || ""));

      if (!webhookSecret || !verifyWebhookSignature(rawBody, sig, webhookSecret)) {
        return res.status(400).json({ error: "Invalid webhook signature" });
      }

      try {
        const event = JSON.parse(rawBody.toString("utf8")) as {
          event?: string;
          payload?: {
            payment?: {
              entity?: { id?: string; order_id?: string; status?: string };
            };
            order?: { entity?: { id?: string } };
          };
        };

        const eventName = event.event || "";
        const payEntity = event.payload?.payment?.entity;
        const ordEntity = event.payload?.order?.entity;
        const orderId = payEntity?.order_id || ordEntity?.id;
        const paymentId = payEntity?.id || "webhook_payment";

        if (orderId) {
          const order = orderStore.get(orderId);
          if (order) {
            if (eventName === "payment.captured" || eventName === "order.paid") {
              activatePlanIdempotently(order, paymentId);
            } else if (eventName === "payment.failed" && order.status === "created") {
              order.status = "failed";
              orderStore.set(orderId, order);
            }
          }
        }
        return res.json({ received: true });
      } catch {
        return res.status(400).json({ error: "Malformed webhook payload" });
      }
    }
  );

  app.use(express.json());

  // Issue in-memory signed session Bearer token for authenticated API calls
  app.post("/api/auth/session", (req, res) => {
    const { uid, email, name } = (req.body || {}) as {
      uid?: string;
      email?: string;
      name?: string;
    };
    if (
      typeof uid !== "string" ||
      !uid.trim() ||
      typeof email !== "string" ||
      !email.includes("@")
    ) {
      return res.status(400).json({ error: "Valid uid and email are required." });
    }
    const token = signSessionToken({
      uid: uid.trim(),
      email: email.trim().toLowerCase(),
      name: typeof name === "string" && name.trim() ? name.trim() : "Aspirant",
    });
    return res.json({ token });
  });

  // Server-side plan truth: creates Razorpay order without trusting client amounts
  app.post("/api/razorpay/create-order", async (req, res) => {
    const session = verifySessionToken(req.header("authorization"));
    if (!session) {
      return res.status(401).json({ error: "Sign in required to create payment order." });
    }

    const { planId } = (req.body || {}) as { planId?: string };
    const plan = planId ? PLAN_CATALOG[planId] : undefined;
    if (!plan) {
      return res.status(400).json({ error: "Unknown planId requested." });
    }

    const readNodeEnv = (keys: string[]) => {
      for (const k of keys) {
        const val = process.env[k];
        if (typeof val === "string") {
          const trimmed = val.trim().replace(/^["']|["']$/g, "").trim();
          if (trimmed) return trimmed;
        }
      }
      return "";
    };
    const keyId = readNodeEnv([
      "RAZORPAY_KEY_ID",
      "VITE_RAZORPAY_KEY_ID",
      "NEXT_PUBLIC_RAZORPAY_KEY_ID",
      "RAZORPAY_API_KEY",
      "RZP_KEY_ID",
      "RAZORPAY_LIVE_KEY_ID",
      "RAZORPAY_KEY",
    ]);
    const keySecret = readNodeEnv([
      "RAZORPAY_KEY_SECRET",
      "RAZORPAY_SECRET_KEY",
      "RAZORPAY_API_SECRET",
      "RZP_KEY_SECRET",
      "RAZORPAY_LIVE_KEY_SECRET",
      "RAZORPAY_SECRET",
    ]);
    if (!keyId || !keySecret) {
      return res.status(503).json({
        error:
          "Razorpay API keys (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server yet.",
      });
    }

    try {
      const authBasic = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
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
        return res.status(502).json({
          error: `Razorpay order creation failed: ${msg.slice(0, 140)}`,
        });
      }

      const rzpOrder = (await rzpRes.json()) as {
        id: string;
        amount: number;
        currency: string;
      };

      const record: OrderRecord = {
        orderId: rzpOrder.id,
        uid: session.uid,
        email: session.email,
        planId: plan.id,
        amount: plan.amountPaise,
        currency: "INR",
        status: "created",
        createdAt: Date.now(),
      };
      orderStore.set(rzpOrder.id, record);

      const orderTokenBody = Buffer.from(
        JSON.stringify({
          orderId: rzpOrder.id,
          uid: session.uid,
          planId: plan.id,
          amount: plan.amountPaise,
          exp: Date.now() + 2 * 60 * 60 * 1000,
        })
      ).toString("base64url");
      const orderTokenSig = crypto
        .createHmac("sha256", SESSION_SECRET)
        .update(`order:${orderTokenBody}`)
        .digest("base64url");

      return res.json({
        orderId: rzpOrder.id,
        orderToken: `${orderTokenBody}.${orderTokenSig}`,
        amount: plan.amountPaise,
        currency: "INR",
        keyId,
        planName: plan.name,
      });
    } catch {
      return res.status(500).json({ error: "Unable to contact Razorpay Orders API." });
    }
  });

  // Recompute HMAC-SHA256 & activate student plan idempotently
  app.post("/api/razorpay/verify-payment", async (req, res) => {
    const session = verifySessionToken(req.header("authorization"));
    if (!session) {
      return res.status(401).json({ error: "Authentication required." });
    }

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      orderToken,
    } = (req.body || {}) as {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
      orderToken?: string;
    };

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: "Missing Razorpay payment fields." });
    }

    const readNodeEnv = (keys: string[]) => {
      for (const k of keys) {
        const val = process.env[k];
        if (typeof val === "string") {
          const trimmed = val.trim().replace(/^["']|["']$/g, "").trim();
          if (trimmed) return trimmed;
        }
      }
      return "";
    };
    const keyId = readNodeEnv([
      "RAZORPAY_KEY_ID",
      "VITE_RAZORPAY_KEY_ID",
      "NEXT_PUBLIC_RAZORPAY_KEY_ID",
      "RAZORPAY_API_KEY",
      "RZP_KEY_ID",
      "RAZORPAY_LIVE_KEY_ID",
      "RAZORPAY_KEY",
    ]);
    const keySecret = readNodeEnv([
      "RAZORPAY_KEY_SECRET",
      "RAZORPAY_SECRET_KEY",
      "RAZORPAY_API_SECRET",
      "RZP_KEY_SECRET",
      "RAZORPAY_LIVE_KEY_SECRET",
      "RAZORPAY_SECRET",
    ]);
    if (!keySecret) {
      return res.status(503).json({ error: "RAZORPAY_KEY_SECRET is not configured." });
    }

    let order = orderStore.get(razorpay_order_id);
    if (!order && typeof orderToken === "string" && orderToken.includes(".")) {
      const [body, sig] = orderToken.split(".");
      const expected = crypto
        .createHmac("sha256", SESSION_SECRET)
        .update(`order:${body}`)
        .digest("base64url");
      const a = Buffer.from(sig);
      const b = Buffer.from(expected);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        try {
          const parsed = JSON.parse(
            Buffer.from(body, "base64url").toString("utf8")
          ) as {
            orderId?: string;
            uid?: string;
            planId?: string;
            amount?: number;
            exp?: number;
          };
          if (
            parsed.orderId === razorpay_order_id &&
            parsed.uid === session.uid &&
            parsed.planId &&
            parsed.exp &&
            parsed.exp >= Date.now()
          ) {
            order = {
              orderId: parsed.orderId,
              uid: parsed.uid,
              email: session.email,
              planId: parsed.planId,
              amount: Number(parsed.amount || 0),
              currency: "INR",
              status: "created",
              createdAt: Date.now(),
            };
          }
        } catch {
          // Ignore malformed token
        }
      }
    }

    if (!order && keyId) {
      try {
        const authBasic = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
        const lookup = await fetch(
          `https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpay_order_id)}`,
          { headers: { Authorization: `Basic ${authBasic}` } }
        );
        if (lookup.ok) {
          const info = (await lookup.json()) as {
            amount?: number;
            notes?: { uid?: string; planId?: string };
          };
          if (info.notes?.uid === session.uid && info.notes?.planId) {
            order = {
              orderId: razorpay_order_id,
              uid: session.uid,
              email: session.email,
              planId: info.notes.planId,
              amount: Number(info.amount || 0),
              currency: "INR",
              status: "created",
              createdAt: Date.now(),
            };
          }
        }
      } catch {
        // Handled below
      }
    }

    if (!order || order.uid !== session.uid) {
      return res.status(403).json({ error: "Order ownership check failed." });
    }

    const valid = verifyRazorpaySignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      keySecret
    );
    if (!valid) {
      return res.status(400).json({ error: "Payment signature verification failed." });
    }

    const result = activatePlanIdempotently(order, razorpay_payment_id);
    return res.json({
      verified: true,
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      planTier: result.planTier,
      planExpiry: result.planExpiry,
      amountINR: Math.round(order.amount / 100),
      alreadyActivated: result.alreadyActivated,
    });
  });

  // Dynamic index of /public/papers/*.json so large 2010–2026 JSON banks stay lazy-loaded
  app.get("/api/papers/index", async (_req, res) => {
    try {
      const papersDir = path.resolve(process.cwd(), "public", "papers");
      const entries = await fs.readdir(papersDir, { withFileTypes: true });
      const slugs = entries
        .filter(
          (entry) =>
            entry.isFile() &&
            entry.name.endsWith(".json") &&
            entry.name !== "manifest.json"
        )
        .map((entry) => entry.name)
        .sort();
      return res.json({ slugs });
    } catch {
      return res.json({ slugs: [] });
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, "0.0.0.0", () => {
    console.log(`LockkIn(x) server listening on http://localhost:${port}`);
  });
}

startServer();
