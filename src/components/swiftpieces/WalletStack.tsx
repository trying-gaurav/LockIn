import React, { useEffect, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import {
  AlertCircle,
  Award,
  BookOpen,
  Check,
  Crown,
  Flame,
  Layers,
  Lock,
  Sparkles,
  Target,
  X,
  Zap,
} from "lucide-react";
import { PlanTierId, StudentProfile } from "../../data/jeeTypes";
import { BrandWordmark } from "../BrandWordmark";
import { PIECE_MOTION } from "./motion";

export interface SubscriptionPlan {
  id: PlanTierId;
  name: string;
  tag: string;
  priceINR: number;
  days: number;
  period: string;
  perMonthNote: string;
  accentHex: string;
  cardBg: string;
  cardText: string;
  cardMuted: string;
  badgeBg: string;
  iconName: "zap" | "target" | "layers" | "crown" | "flame" | "award";
  passCode: string;
  features: string[];
}

export const JEE_PLANS: SubscriptionPlan[] = [
  {
    id: "plan_1m_34",
    name: "1 Month Sprint",
    tag: "30 Days",
    priceINR: 34,
    days: 30,
    period: "1 Month",
    perMonthNote: "₹34 / mo · Quick Sprint",
    accentHex: "#FFC21A",
    cardBg: "#FFC21A",
    cardText: "#141414",
    cardMuted: "rgba(20, 20, 20, 0.72)",
    badgeBg: "rgba(20, 20, 20, 0.12)",
    iconName: "zap",
    passCode: "LOCK-1M-034",
    features: [
      "All JEE Main & Advanced PYQs (2010–2026)",
      "Unlimited Timed & Untimed CBT Mock Tests",
    ],
  },
  {
    id: "plan_3m_59",
    name: "3 Months Focus",
    tag: "90 Days",
    priceINR: 59,
    days: 90,
    period: "3 Months",
    perMonthNote: "₹20 / mo · Save 42%",
    accentHex: "#2E8BFF",
    cardBg: "#2E8BFF",
    cardText: "#FFFFFF",
    cardMuted: "rgba(255, 255, 255, 0.82)",
    badgeBg: "rgba(255, 255, 255, 0.18)",
    iconName: "target",
    passCode: "LOCK-3M-059",
    features: [
      "Everything in 1 Month Sprint",
      "Persistent Mistake Notebook & Revision Vault",
    ],
  },
  {
    id: "plan_6m_89",
    name: "6 Months Target",
    tag: "180 Days",
    priceINR: 89,
    days: 180,
    period: "6 Months",
    perMonthNote: "₹15 / mo · Save 56%",
    accentHex: "#FF3B30",
    cardBg: "#E53935",
    cardText: "#FFFFFF",
    cardMuted: "rgba(255, 255, 255, 0.84)",
    badgeBg: "rgba(255, 255, 255, 0.18)",
    iconName: "layers",
    passCode: "LOCK-6M-089",
    features: [
      "Full JEE Main + Advanced Date-Wise Shifts",
      "Subject Mastery & Report-Synced Tracking",
    ],
  },
  {
    id: "plan_1y_129",
    name: "1 Year JEE Pass",
    tag: "Popular · 365 Days",
    priceINR: 129,
    days: 365,
    period: "1 Year",
    perMonthNote: "₹11 / mo · Best Value",
    accentHex: "#00C4A7",
    cardBg: "#00C4A7",
    cardText: "#0C1816",
    cardMuted: "rgba(12, 24, 22, 0.74)",
    badgeBg: "rgba(12, 24, 22, 0.12)",
    iconName: "crown",
    passCode: "LOCK-1Y-129",
    features: [
      "All 2010–2026 Main + Adv Shift Archives",
      "Cloud Synced Streaks & Mock Analytics",
    ],
  },
  {
    id: "plan_dropper_149",
    name: "Dropper 1Y Pass",
    tag: "Dropper · 365 Days",
    priceINR: 149,
    days: 365,
    period: "1 Year",
    perMonthNote: "₹12 / mo · Intensive",
    accentHex: "#6C5CE7",
    cardBg: "#5E5CE6",
    cardText: "#FFFFFF",
    cardMuted: "rgba(255, 255, 255, 0.84)",
    badgeBg: "rgba(255, 255, 255, 0.18)",
    iconName: "flame",
    passCode: "LOCK-DR-149",
    features: [
      "Multi-Correct Partial Marking Simulator",
      "Full Mistake Notebook & Syllabus Vault",
    ],
  },
  {
    id: "plan_2y_199",
    name: "2 Years Foundation",
    tag: "Class 11–12 · 730 Days",
    priceINR: 199,
    days: 730,
    period: "2 Years",
    perMonthNote: "₹8 / mo · Complete",
    accentHex: "#FF7A18",
    cardBg: "#F97316",
    cardText: "#141414",
    cardMuted: "rgba(20, 20, 20, 0.74)",
    badgeBg: "rgba(20, 20, 20, 0.12)",
    iconName: "award",
    passCode: "LOCK-2Y-199",
    features: [
      "Full 2-Year JEE Main + Advanced Access",
      "Priority Cloud Sync & Complete PYQ Vault",
    ],
  },
];

function PlanBadgeIcon({
  name,
  className = "w-4 h-4",
}: {
  name: SubscriptionPlan["iconName"];
  className?: string;
}) {
  switch (name) {
    case "zap":
      return <Zap className={className} />;
    case "target":
      return <Target className={className} />;
    case "layers":
      return <Layers className={className} />;
    case "crown":
      return <Crown className={className} />;
    case "flame":
      return <Flame className={className} />;
    case "award":
      return <Award className={className} />;
  }
}

interface RazorpayHandlerResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on: (event: string, cb: (res: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayCheckoutInstance;
  }
}

let razorpayScriptPromise: Promise<boolean> | null = null;
function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-razorpay-checkout="true"]'
    );
    if (existing) {
      existing.remove();
    }

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      if (!ok) {
        razorpayScriptPromise = null;
      }
      resolve(ok);
    };

    const timeoutId = window.setTimeout(() => finish(false), 12000);

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.razorpayCheckout = "true";
    script.onload = () => finish(Boolean(window.Razorpay));
    script.onerror = () => finish(false);
    document.body.appendChild(script);
  });
  return razorpayScriptPromise;
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  const ct = res.headers.get("content-type") || "";
  if (!ct.toLowerCase().includes("application/json")) {
    return null;
  }
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export interface VerifiedPaymentReceipt {
  orderId: string;
  paymentId: string;
  amountINR: number;
}

interface WalletStackModalProps {
  isOpen: boolean;
  onClose?: () => void;
  onSubscribe: (
    plan: SubscriptionPlan,
    planExpiry: number,
    receipt?: VerifiedPaymentReceipt
  ) => void;
  trialHoursExpired: number;
  user: StudentProfile | null;
  authToken: string | null;
  currentPlanTier?: PlanTierId | null;
  initialPlanId?: PlanTierId | null;
  onEnsureSession?: (profile: StudentProfile) => Promise<string | null>;
  onRequireAuth?: () => void;
  canDismiss?: boolean;
  reducedMotion?: boolean;
}

export const WalletStackModal: React.FC<WalletStackModalProps> = ({
  isOpen,
  onClose,
  onSubscribe,
  trialHoursExpired,
  user,
  authToken,
  currentPlanTier = null,
  initialPlanId = null,
  onEnsureSession,
  onRequireAuth,
  canDismiss = true,
  reducedMotion = false,
}) => {
  // null => Stacked Apple Wallet view; non-null => Expanded solo pass card
  const [expandedPlanId, setExpandedPlanId] = useState<PlanTierId | null>(null);
  const [hoveredPlanId, setHoveredPlanId] = useState<PlanTierId | null>(null);
  const [status, setStatus] = useState<"idle" | "creating" | "verifying" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setStatus("idle");
    setExpandedPlanId(initialPlanId ?? null);
    setHoveredPlanId(null);
    // Warm up Razorpay Checkout SDK immediately when paywall opens
    void loadRazorpayScript();
  }, [isOpen, initialPlanId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (expandedPlanId) {
          setExpandedPlanId(null);
          return;
        }
        if (canDismiss && onClose) {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, canDismiss, onClose, expandedPlanId]);

  const expandedPlan = expandedPlanId
    ? JEE_PLANS.find((p) => p.id === expandedPlanId) ?? null
    : null;

  const handleSelectAndExpand = (planId: PlanTierId) => {
    setExpandedPlanId(planId);
    setHoveredPlanId(null);
  };

  const handleCheckout = async (planToBuy: SubscriptionPlan) => {
    setErrorMsg(null);

    if (!user) {
      if (onRequireAuth) {
        onClose?.();
        onRequireAuth();
        return;
      }
      setErrorMsg("Please Sign In first to activate your LockkIn(x) pass.");
      return;
    }

    setStatus("creating");
    try {
      let activeToken = authToken;
      if (!activeToken) {
        if (onEnsureSession) {
          activeToken = await onEnsureSession(user);
        } else {
          const sessRes = await fetch("/api/auth/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              uid: user.uid,
              email: user.email || user.contact,
              name: user.name,
            }),
          });
          const sessJson = await parseJsonSafe<{ token?: string }>(sessRes);
          activeToken = sessRes.ok ? sessJson?.token || null : null;
        }
      }

      if (!activeToken) {
        setStatus("error");
        setErrorMsg(
          "Payment session could not start. Make sure Cloudflare /api routes and environment variables are deployed."
        );
        return;
      }

      const [orderRes, scriptReady] = await Promise.all([
        fetch("/api/razorpay/create-order", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${activeToken}`,
          },
          body: JSON.stringify({ planId: planToBuy.id }),
        }),
        loadRazorpayScript(),
      ]);

      const orderJson = await parseJsonSafe<{
        orderId?: string;
        orderToken?: string;
        amount?: number;
        currency?: string;
        keyId?: string;
        error?: string;
      }>(orderRes);

      if (!orderJson) {
        const ct = (orderRes.headers.get("content-type") || "").toLowerCase();
        setStatus("error");
        setErrorMsg(
          ct.includes("text/html")
            ? "Payment API returned an HTML fallback instead of JSON. Redeploy Cloudflare Pages with the /functions folder."
            : `Payment API returned HTTP ${orderRes.status} (${ct || "non-JSON"}). Please verify your Razorpay Key ID & Secret on Cloudflare.`
        );
        return;
      }

      if (!orderRes.ok || !orderJson.orderId || !orderJson.keyId) {
        setStatus("error");
        setErrorMsg(
          orderJson.error ||
            "Could not initiate Razorpay order. Ensure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are configured."
        );
        return;
      }

      if (!scriptReady || !window.Razorpay) {
        setStatus("error");
        setErrorMsg(
          "Razorpay Checkout script was blocked or failed to load. Allow checkout.razorpay.com in your browser/adblocker and retry."
        );
        return;
      }

      const rzp = new window.Razorpay({
        key: orderJson.keyId,
        amount: orderJson.amount,
        currency: orderJson.currency || "INR",
        name: "LockkIn(x)",
        description: `${planToBuy.name} (${planToBuy.period})`,
        order_id: orderJson.orderId,
        prefill: {
          name: user.name,
          email: user.email || user.contact,
        },
        theme: { color: "#2E8BFF" },
        modal: {
          ondismiss: () => {
            setStatus("idle");
          },
        },
        handler: async (response: RazorpayHandlerResponse) => {
          setStatus("verifying");
          try {
            const verifyRes = await fetch("/api/razorpay/verify-payment", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${activeToken}`,
              },
              body: JSON.stringify({
                ...response,
                orderToken: orderJson.orderToken,
              }),
            });
            const verifyJson = await parseJsonSafe<{
              verified?: boolean;
              orderId?: string;
              paymentId?: string;
              planExpiry?: number;
              amountINR?: number;
              error?: string;
            }>(verifyRes);
            if (!verifyRes.ok || !verifyJson?.verified) {
              setStatus("error");
              setErrorMsg(
                verifyJson?.error || "Payment verification failed on server."
              );
              return;
            }
            const expiry =
              verifyJson.planExpiry ??
              Date.now() + planToBuy.days * 24 * 60 * 60 * 1000;
            setStatus("idle");
            onSubscribe(planToBuy, expiry, {
              orderId: verifyJson.orderId || response.razorpay_order_id,
              paymentId: verifyJson.paymentId || response.razorpay_payment_id,
              amountINR: verifyJson.amountINR ?? planToBuy.priceINR,
            });
          } catch {
            setStatus("error");
            setErrorMsg("Network error while verifying payment.");
          }
        },
      });

      rzp.on("payment.failed", (evt) => {
        setStatus("error");
        setErrorMsg(evt?.error?.description || "Payment was declined or cancelled.");
      });

      rzp.open();
    } catch {
      setStatus("error");
      setErrorMsg("Could not open Razorpay Checkout. Check network or browser shields.");
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="wallet-stack-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={PIECE_MOTION.walletMelt}
          onClick={(e) => {
            if (e.target === e.currentTarget && canDismiss && onClose) {
              onClose();
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#000000]/82 backdrop-blur-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wallet-paywall-title"
        >
          <motion.div
            key="wallet-stack-panel"
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.95, y: 16 }
            }
            animate={
              reducedMotion
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.95, y: 14, filter: "blur(4px)" }
            }
            transition={reducedMotion ? PIECE_MOTION.still : PIECE_MOTION.walletLift}
            className="relative w-full max-w-lg rounded-[28px] glass-panel-strong p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.55)] my-auto"
          >
            {canDismiss && onClose && (
              <motion.button
                type="button"
                onClick={onClose}
                whileTap={reducedMotion ? undefined : { scale: 0.9 }}
                transition={PIECE_MOTION.tight}
                aria-label="Close subscription modal"
                className="absolute top-4 right-4 sm:top-5 sm:right-5 w-9 h-9 rounded-full bg-black/8 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer z-20"
              >
                <X className="w-4 h-4" />
              </motion.button>
            )}

            {/* Header */}
            <div className="pr-10">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#A6444E] dark:text-[#E28A93]">
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {trialHoursExpired >= 24 ? (
                    "24-Hour Free Trial Expired"
                  ) : (
                    <span className="inline-flex items-baseline gap-1">
                      <span>Upgrade</span>
                      <BrandWordmark className="text-[13px]" />
                      <span>Pass Wallet</span>
                    </span>
                  )}
                </span>
              </div>
              <h2
                id="wallet-paywall-title"
                className="mt-1 font-display text-2xl sm:text-[26px] font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]"
              >
                Pick Your JEE Pass
              </h2>
              <p className="mt-0.5 text-xs text-[#141414]/65 dark:text-[#F4F3EF]/65">
                {expandedPlan
                  ? "Inspect pass perks below or tap × to put it back in the wallet."
                  : "Hover any pass to raise it, tap to pull it out & unlock via Razorpay."}
              </p>
            </div>

            {/* SwiftPieces Wallet Stack Showcase */}
            <div className="mt-5 relative rounded-[24px] bg-[#0B0B0D] dark:bg-[#050507] border border-black/15 dark:border-white/10 p-3.5 sm:p-4 shadow-inner min-h-[372px] flex flex-col justify-center overflow-hidden">
              <LayoutGroup id="lockin-wallet-stack">
                {(() => {
                  const hoveredIdx = hoveredPlanId
                    ? JEE_PLANS.findIndex((p) => p.id === hoveredPlanId)
                    : -1;
                  const STACK_TOP_PAD = 12;
                  const STACK_STEP = 64;
                  const BACK_CARD_HEIGHT = 112;
                  const FRONT_CARD_HEIGHT = 124;
                  const stackHeight =
                    STACK_TOP_PAD +
                    (JEE_PLANS.length - 1) * STACK_STEP +
                    FRONT_CARD_HEIGHT;

                  return (
                    <div
                      style={{ height: stackHeight }}
                      className={`relative w-full ${
                        expandedPlan ? "pointer-events-none select-none" : ""
                      }`}
                    >
                      {JEE_PLANS.map((plan, idx) => {
                        const isLast = idx === JEE_PLANS.length - 1;
                        const isExpandedSlot = expandedPlanId === plan.id;
                        const isHovered = !expandedPlan && hoveredIdx === idx;
                        const isBelowHovered =
                          !expandedPlan && hoveredIdx !== -1 && idx > hoveredIdx;
                        const topOffset = STACK_TOP_PAD + idx * STACK_STEP;
                        const cardHeight = isLast
                          ? FRONT_CARD_HEIGHT
                          : BACK_CARD_HEIGHT;

                        if (isExpandedSlot) {
                          return (
                            <div
                              key={plan.id}
                              aria-hidden="true"
                              style={{
                                top: topOffset,
                                height: cardHeight,
                              }}
                              className="absolute inset-x-0 w-full pointer-events-none opacity-0"
                            />
                          );
                        }

                        const restY = expandedPlan
                          ? 14
                          : isHovered
                          ? -12
                          : isBelowHovered
                          ? 6
                          : 0;

                        return (
                          <motion.button
                            key={plan.id}
                            type="button"
                            layoutId={
                              reducedMotion ? undefined : `wallet-pass-${plan.id}`
                            }
                            onClick={() => handleSelectAndExpand(plan.id)}
                            onMouseEnter={() => setHoveredPlanId(plan.id)}
                            onMouseLeave={() =>
                              setHoveredPlanId((cur) =>
                                cur === plan.id ? null : cur
                              )
                            }
                            onFocus={() => setHoveredPlanId(plan.id)}
                            onBlur={() =>
                              setHoveredPlanId((cur) =>
                                cur === plan.id ? null : cur
                              )
                            }
                            initial={false}
                            animate={
                              reducedMotion
                                ? { opacity: expandedPlan ? 0 : 1 }
                                : {
                                    y: restY,
                                    scale: expandedPlan ? 0.94 : 1,
                                    opacity: expandedPlan ? 0 : 1,
                                  }
                            }
                            whileTap={
                              reducedMotion || expandedPlan
                                ? undefined
                                : {
                                    scale: 0.985,
                                    y: isHovered ? -8 : -4,
                                  }
                            }
                            transition={
                              expandedPlan
                                ? PIECE_MOTION.walletMelt
                                : PIECE_MOTION.walletLift
                            }
                            style={{
                              backgroundColor: plan.cardBg,
                              color: plan.cardText,
                              zIndex: idx + 1,
                              top: topOffset,
                              height: cardHeight,
                              boxShadow: isHovered
                                ? "0 -10px 26px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.28)"
                                : "0 -4px 16px rgba(0,0,0,0.32), inset 0 1px 0 rgba(255,255,255,0.22)",
                            }}
                            className="absolute inset-x-0 w-full text-left rounded-[20px] px-4 pt-3 pb-3 flex flex-col justify-start cursor-pointer select-none will-change-transform"
                          >
                            {/* Top Strip Always Visible in the Stack */}
                            <motion.div
                              layout={reducedMotion ? false : "position"}
                              className="flex items-center justify-between gap-3 h-[38px] shrink-0"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  style={{ backgroundColor: plan.badgeBg }}
                                  className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                                >
                                  <PlanBadgeIcon
                                    name={plan.iconName}
                                    className="w-4 h-4"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="font-display text-sm sm:text-[15px] font-bold leading-tight truncate flex items-center gap-1.5">
                                    <span className="truncate">{plan.name}</span>
                                    {currentPlanTier === plan.id && (
                                      <span
                                        style={{ backgroundColor: plan.badgeBg }}
                                        className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full leading-none shrink-0"
                                      >
                                        Active
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    style={{ color: plan.cardMuted }}
                                    className="text-[11px] font-medium leading-tight truncate mt-0.5"
                                  >
                                    {plan.tag} · {plan.perMonthNote}
                                  </div>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <div
                                  style={{ color: plan.cardMuted }}
                                  className="text-[9px] font-bold uppercase tracking-wider"
                                >
                                  PRICE
                                </div>
                                <div className="font-mono-num text-base sm:text-lg font-extrabold leading-none">
                                  ₹{plan.priceINR}
                                </div>
                              </div>
                            </motion.div>

                            {/* Frontmost Card Metadata Footer */}
                            {isLast && (
                              <div className="mt-4 pt-2.5 border-t border-black/10 grid grid-cols-3 gap-2 text-left">
                                <div>
                                  <div
                                    style={{ color: plan.cardMuted }}
                                    className="text-[9px] font-bold uppercase tracking-wider"
                                  >
                                    VALIDITY
                                  </div>
                                  <div className="font-mono-num text-xs font-bold">
                                    {plan.days} Days
                                  </div>
                                </div>
                                <div>
                                  <div
                                    style={{ color: plan.cardMuted }}
                                    className="text-[9px] font-bold uppercase tracking-wider"
                                  >
                                    ACCESS
                                  </div>
                                  <div className="text-xs font-bold">
                                    Main + Adv
                                  </div>
                                </div>
                                <div className="text-right">
                                  <div
                                    style={{ color: plan.cardMuted }}
                                    className="text-[9px] font-bold uppercase tracking-wider"
                                  >
                                    TAP TO VIEW
                                  </div>
                                  <div className="text-xs font-bold">
                                    Open Pass →
                                  </div>
                                </div>
                              </div>
                            )}
                          </motion.button>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* Expanded Solo Pass Card Morphing Directly Out of Stack */}
                <AnimatePresence>
                  {expandedPlan && (
                    <div
                      key={`expanded-wrap-${expandedPlan.id}`}
                      className="absolute inset-3.5 sm:inset-4 z-30 flex flex-col justify-center"
                    >
                      <div className="relative">
                        <motion.button
                          type="button"
                          onClick={() => setExpandedPlanId(null)}
                          initial={
                            reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.72, y: 6 }
                          }
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={
                            reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.72, y: 4 }
                          }
                          whileTap={reducedMotion ? undefined : { scale: 0.88 }}
                          transition={PIECE_MOTION.responsive}
                          aria-label="Put pass back into wallet stack"
                          title="Put back in stack"
                          className="absolute -top-2.5 -right-1.5 z-40 w-8 h-8 rounded-full bg-[#1C1C1F]/95 text-white border border-white/18 shadow-lg flex items-center justify-center hover:bg-[#2A2A2E] transition-colors cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </motion.button>

                        <motion.div
                          key={`expanded-${expandedPlan.id}`}
                          layoutId={
                            reducedMotion
                              ? undefined
                              : `wallet-pass-${expandedPlan.id}`
                          }
                          transition={
                            reducedMotion
                              ? PIECE_MOTION.still
                              : PIECE_MOTION.walletMorph
                          }
                          style={{
                            backgroundColor: expandedPlan.cardBg,
                            color: expandedPlan.cardText,
                            boxShadow:
                              "0 24px 50px rgba(0,0,0,0.52), inset 0 1px 0 rgba(255,255,255,0.28)",
                          }}
                          className="relative rounded-[22px] p-4 sm:p-5 overflow-hidden will-change-transform"
                        >
                          {/* Top Header */}
                          <motion.div
                            layout={reducedMotion ? false : "position"}
                            className="flex items-start justify-between gap-3 pr-5"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                style={{ backgroundColor: expandedPlan.badgeBg }}
                                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                              >
                                <PlanBadgeIcon
                                  name={expandedPlan.iconName}
                                  className="w-4 h-4"
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="font-display text-base sm:text-lg font-bold leading-tight truncate">
                                  {expandedPlan.name}
                                </div>
                                <div
                                  style={{ color: expandedPlan.cardMuted }}
                                  className="text-xs font-medium truncate"
                                >
                                  {expandedPlan.tag} · {expandedPlan.perMonthNote}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div
                                style={{ color: expandedPlan.cardMuted }}
                                className="text-[10px] font-bold uppercase tracking-wider"
                              >
                                PASS
                              </div>
                              <div className="font-mono-num text-xl sm:text-2xl font-extrabold leading-none">
                                ₹{expandedPlan.priceINR}
                              </div>
                            </div>
                          </motion.div>

                          {/* 4-Column Pass Metadata Strip */}
                          <motion.div
                            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2, delay: 0.04 }}
                            className="mt-4 grid grid-cols-4 gap-2 text-left"
                          >
                            <div>
                              <div
                                style={{ color: expandedPlan.cardMuted }}
                                className="text-[10px] font-bold uppercase tracking-wider"
                              >
                                VALIDITY
                              </div>
                              <div className="mt-0.5 font-mono-num text-xs sm:text-sm font-bold">
                                {expandedPlan.days} Days
                              </div>
                            </div>
                            <div>
                              <div
                                style={{ color: expandedPlan.cardMuted }}
                                className="text-[10px] font-bold uppercase tracking-wider"
                              >
                                PERIOD
                              </div>
                              <div className="mt-0.5 text-xs sm:text-sm font-bold">
                                {expandedPlan.period}
                              </div>
                            </div>
                            <div>
                              <div
                                style={{ color: expandedPlan.cardMuted }}
                                className="text-[10px] font-bold uppercase tracking-wider"
                              >
                                EXAMS
                              </div>
                              <div className="mt-0.5 text-xs sm:text-sm font-bold">
                                Main+Adv
                              </div>
                            </div>
                            <div>
                              <div
                                style={{ color: expandedPlan.cardMuted }}
                                className="text-[10px] font-bold uppercase tracking-wider"
                              >
                                PYQS
                              </div>
                              <div className="mt-0.5 font-mono-num text-xs sm:text-sm font-bold">
                                2010–26
                              </div>
                            </div>
                          </motion.div>

                          {/* Inner White Pass Ticket Box */}
                          <motion.div
                            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.22, delay: 0.06 }}
                            className="mt-4 rounded-2xl bg-white text-[#141414] p-4 shadow-[0_6px_18px_rgba(0,0,0,0.14)] space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2 pb-2 border-b border-black/8">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#141414]/65">
                                <BookOpen className="w-3.5 h-3.5 text-[#2E8BFF]" />
                                <span>Included in Pass</span>
                              </span>
                              <span className="font-mono-num text-[11px] font-bold text-[#141414]/50">
                                {expandedPlan.passCode}
                              </span>
                            </div>

                            <div className="space-y-2">
                              {expandedPlan.features.map((feat) => (
                                <div
                                  key={feat}
                                  className="flex items-start gap-2 text-xs sm:text-[13px] font-medium text-[#141414]"
                                >
                                  <Check className="w-4 h-4 text-[#00A88F] shrink-0 mt-0.5" />
                                  <span>{feat}</span>
                                </div>
                              ))}
                              <div className="flex items-start gap-2 text-xs sm:text-[13px] font-medium text-[#141414]">
                                <Check className="w-4 h-4 text-[#00A88F] shrink-0 mt-0.5" />
                                <span>Instant Razorpay activation · Zero ads</span>
                              </div>
                            </div>
                          </motion.div>
                        </motion.div>
                      </div>
                    </div>
                  )}
                </AnimatePresence>
              </LayoutGroup>
            </div>

            {errorMsg && (
              <div className="mt-4 rounded-xl bg-[#B84A55]/12 border border-[#B84A55]/35 px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#9F3A44] dark:text-[#E28A93]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Action CTA — price & Pay button appear only after a pass card is selected */}
            <div className="mt-4 pt-3.5 border-t border-black/8 dark:border-white/10 min-h-[56px] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {expandedPlan ? (
                <>
                  <div>
                    <div className="text-xs font-medium text-[#141414]/65 dark:text-[#F4F3EF]/65">
                      Selected Pass: {expandedPlan.name}
                    </div>
                    <div className="font-mono-num text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
                      ₹{expandedPlan.priceINR}{" "}
                      <span className="text-xs font-normal opacity-60">
                        ({expandedPlan.days} days · Razorpay)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedPlanId(null)}
                      className="px-3.5 py-3 rounded-xl bg-black/6 dark:bg-white/10 text-xs font-semibold text-[#141414] dark:text-[#F4F3EF] hover:bg-black/12 dark:hover:bg-white/16 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      All Passes
                    </button>

                    <motion.button
                      type="button"
                      onClick={() => handleCheckout(expandedPlan)}
                      disabled={status === "creating" || status === "verifying"}
                      whileHover={reducedMotion ? undefined : { y: -1, scale: 1.01 }}
                      whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                      transition={PIECE_MOTION.tight}
                      className="px-5 py-3 rounded-xl bg-[#2E8BFF] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg hover:brightness-105 transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {status === "creating" ? (
                        <>
                          <Sparkles className="w-4 h-4 animate-spin" />
                          <span>Creating Order...</span>
                        </>
                      ) : status === "verifying" ? (
                        <>
                          <Sparkles className="w-4 h-4 animate-spin" />
                          <span>Verifying...</span>
                        </>
                      ) : (
                        <>
                          <Crown className="w-4 h-4" />
                          <span>
                            {user
                              ? `Pay ₹${expandedPlan.priceINR} via Razorpay`
                              : `Sign In to Pay ₹${expandedPlan.priceINR}`}
                          </span>
                        </>
                      )}
                    </motion.button>
                  </div>
                </>
              ) : (
                <p className="w-full text-center text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60 py-1.5">
                  Select a pass card above to view perks &amp; proceed to Razorpay payment.
                </p>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
