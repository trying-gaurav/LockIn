export interface ServerPlanSpec {
  id: string;
  name: string;
  days: number;
  amountPaise: number;
}

export const PLAN_CATALOG: Record<string, ServerPlanSpec> = {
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

export interface EdgeEnv {
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_SECRET?: string;
  RAZORPAY_SECRET_KEY?: string;
  RAZORPAY_API_KEY?: string;
  RAZORPAY_API_SECRET?: string;
  RZP_KEY_ID?: string;
  RZP_KEY_SECRET?: string;
  RAZORPAY_LIVE_KEY_ID?: string;
  RAZORPAY_LIVE_KEY_SECRET?: string;
  RAZORPAY_KEY?: string;
  VITE_RAZORPAY_KEY_ID?: string;
  NEXT_PUBLIC_RAZORPAY_KEY_ID?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  RZP_WEBHOOK_SECRET?: string;
  SESSION_SECRET?: string;
  ASSETS?: { fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> };
  [key: string]: unknown;
}

export interface EdgeContext {
  request: Request;
  env: EdgeEnv;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function normalizeEnvValue(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/^["']|["']$/g, "").trim();
}

function buildNormalizedEnvMap(source: Record<string, unknown> | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!source) return map;
  for (const [k, v] of Object.entries(source)) {
    const cleanedVal = normalizeEnvValue(v);
    if (cleanedVal) {
      map.set(k.trim().toUpperCase(), cleanedVal);
    }
  }
  return map;
}

function readEnvFirst(env: EdgeEnv, keys: string[]): string {
  const procEnv =
    typeof process !== "undefined" && process.env
      ? (process.env as Record<string, unknown>)
      : undefined;

  for (const key of keys) {
    const cleaned = normalizeEnvValue(env?.[key] ?? procEnv?.[key]);
    if (cleaned) return cleaned;
  }

  const normalizedEdge = buildNormalizedEnvMap(env);
  const normalizedProc = buildNormalizedEnvMap(procEnv);

  for (const key of keys) {
    const upper = key.trim().toUpperCase();
    const val = normalizedEdge.get(upper) ?? normalizedProc.get(upper);
    if (val) return val;
  }

  return "";
}

export function resolveRazorpayCredentials(env: EdgeEnv): {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
} {
  const keyId = readEnvFirst(env, [
    "RAZORPAY_KEY_ID",
    "RAZORPAY_KEYID",
    "RZP_KEY_ID",
    "RAZORPAY_API_KEY",
    "RAZORPAY_LIVE_KEY_ID",
    "RAZORPAY_TEST_KEY_ID",
    "RAZORPAY_ID",
    "RAZORPAY_KEY",
    "VITE_RAZORPAY_KEY_ID",
    "NEXT_PUBLIC_RAZORPAY_KEY_ID",
  ]);
  const keySecret = readEnvFirst(env, [
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_KEYSECRET",
    "RAZORPAY_SECRET_KEY",
    "RAZORPAY_API_SECRET",
    "RZP_KEY_SECRET",
    "RZP_SECRET",
    "RAZORPAY_LIVE_KEY_SECRET",
    "RAZORPAY_TEST_KEY_SECRET",
    "RAZORPAY_SECRET",
    "VITE_RAZORPAY_KEY_SECRET",
  ]);
  const webhookSecret = readEnvFirst(env, [
    "RAZORPAY_WEBHOOK_SECRET",
    "RZP_WEBHOOK_SECRET",
  ]);
  return { keyId, keySecret, webhookSecret };
}

export function inspectRazorpayEnvDiagnostics(env: EdgeEnv): {
  hasKeyId: boolean;
  hasKeySecret: boolean;
  hasSessionSecret: boolean;
  customVarCount: number;
  rzpLikeKeyNames: string[];
  cfBranch: string | null;
} {
  const { keyId, keySecret } = resolveRazorpayCredentials(env);
  const keys = Object.keys(env || {});
  const customKeys = keys.filter(
    (k) => k !== "ASSETS" && !k.startsWith("CF_PAGES")
  );
  const rzpLikeKeyNames = customKeys
    .filter((k) => /RAZOR|RZP/i.test(k))
    .slice(0, 12);

  return {
    hasKeyId: Boolean(keyId),
    hasKeySecret: Boolean(keySecret),
    hasSessionSecret: Boolean(readEnvFirst(env, ["SESSION_SECRET"])),
    customVarCount: customKeys.length,
    rzpLikeKeyNames,
    cfBranch:
      typeof env?.CF_PAGES_BRANCH === "string" ? env.CF_PAGES_BRANCH : null,
  };
}

async function resolveSigningKeyMaterial(env: EdgeEnv): Promise<string> {
  const configured = String(env.SESSION_SECRET || "").trim();
  if (configured) return configured;

  const { keyId, keySecret } = resolveRazorpayCredentials(env);
  if (keySecret) {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      encoder.encode(`locklnx-edge-session:${keyId}:${keySecret}`)
    );
    return toHex(new Uint8Array(digest));
  }

  return "locklnx-ephemeral-edge-fallback-key";
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function toHex(bytes: Uint8Array): string {
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

async function hmacSha256Bytes(secret: string, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return new Uint8Array(sig);
}

export async function signSessionTokenEdge(
  payload: { uid: string; email: string; name: string },
  env: EdgeEnv
): Promise<string> {
  const secret = await resolveSigningKeyMaterial(env);
  const body = toBase64Url(
    encoder.encode(
      JSON.stringify({
        ...payload,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      })
    )
  );
  const sig = toBase64Url(await hmacSha256Bytes(secret, body));
  return `${body}.${sig}`;
}

export async function verifySessionTokenEdge(
  authHeader: string | null,
  env: EdgeEnv
): Promise<{ uid: string; email: string; name: string } | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const secret = await resolveSigningKeyMaterial(env);
  const expectedSig = toBase64Url(await hmacSha256Bytes(secret, body));
  if (!timingSafeEqualStrings(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(decoder.decode(fromBase64Url(body))) as {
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

export interface SignedOrderPayload {
  orderId: string;
  uid: string;
  email: string;
  planId: string;
  amount: number;
  exp: number;
}

export async function signOrderTokenEdge(
  payload: Omit<SignedOrderPayload, "exp">,
  env: EdgeEnv
): Promise<string> {
  const secret = await resolveSigningKeyMaterial(env);
  const body = toBase64Url(
    encoder.encode(
      JSON.stringify({
        ...payload,
        exp: Date.now() + 2 * 60 * 60 * 1000,
      })
    )
  );
  const sig = toBase64Url(await hmacSha256Bytes(secret, `order:${body}`));
  return `${body}.${sig}`;
}

export async function verifyOrderTokenEdge(
  token: string | undefined,
  env: EdgeEnv
): Promise<SignedOrderPayload | null> {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const secret = await resolveSigningKeyMaterial(env);
  const expectedSig = toBase64Url(await hmacSha256Bytes(secret, `order:${body}`));
  if (!timingSafeEqualStrings(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(decoder.decode(fromBase64Url(body))) as Partial<SignedOrderPayload>;
    if (
      !parsed.orderId ||
      !parsed.uid ||
      !parsed.planId ||
      !parsed.amount ||
      !parsed.exp ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return parsed as SignedOrderPayload;
  } catch {
    return null;
  }
}

export async function verifyRazorpaySignatureEdge(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string
): Promise<boolean> {
  const expectedHex = toHex(
    await hmacSha256Bytes(keySecret, `${orderId}|${paymentId}`)
  );
  return timingSafeEqualStrings(expectedHex, String(signature || "").trim());
}

export async function verifyWebhookSignatureEdge(
  rawBodyText: string,
  signatureHeader: string | null,
  webhookSecret: string
): Promise<boolean> {
  if (!signatureHeader || !webhookSecret) return false;
  const expectedHex = toHex(await hmacSha256Bytes(webhookSecret, rawBodyText));
  return timingSafeEqualStrings(expectedHex, signatureHeader.trim());
}

export function jsonResponse(
  data: unknown,
  status = 200
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export function encodeBasicAuth(keyId: string, keySecret: string): string {
  return btoa(`${keyId}:${keySecret}`);
}
