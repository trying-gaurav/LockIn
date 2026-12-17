import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  Crown,
  Lock,
  Sparkles,
  X,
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
    perMonthNote: "₹34 / month",
    accentHex: "#2E8BFF",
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
    perMonthNote: "₹20 / month · Save 42%",
    accentHex: "#00C4A7",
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
    perMonthNote: "₹15 / month · Save 56%",
    accentHex: "#FFC21A",
    features: [
      "Full JEE Main + Advanced Date-Wise Shifts",
      "Subject Mastery & Report-Synced Tracking",
    ],
  },
  {
    id: "starter_149",
    name: "Starter Pass",
    tag: "Starter · 90 Days",
    priceINR: 149,
    days: 90,
    period: "3 Months",
    perMonthNote: "₹50 / month · Rank Sprint",
    accentHex: "#2E8BFF",
    features: [
      "All 2010–2026 Main + Adv Shift Archives",
      "Cloud Synced Streaks & Mock Analytics",
    ],
  },
  {
    id: "core_249",
    name: "Core Pass",
    tag: "Popular · 180 Days",
    priceINR: 249,
    days: 180,
    period: "6 Months",
    perMonthNote: "₹42 / month · Best Balance",
    accentHex: "#FF005C",
    features: [
      "Multi-Correct Partial Marking Simulator",
      "Full Mistake Notebook & Syllabus Vault",
    ],
  },
  {
    id: "full_499",
    name: "Full Pass",
    tag: "Best Value · 365 Days",
    priceINR: 499,
    days: 365,
    period: "1 Year",
    perMonthNote: "₹42 / month · Complete Prep",
    accentHex: "#00C4A7",
    features: [
      "Full 1-Year JEE Main + Advanced Access",
      "Priority Cloud Sync & Complete PYQ Vault",
    ],
  },
];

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
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
  return razorpayScriptPromise;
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
  onRequireAuth,
  canDismiss = true,
  reducedMotion = false,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<PlanTierId>("core_249");
  const [status, setStatus] = useState<"idle" | "creating" | "verifying" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setStatus("idle");

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && canDismiss && onClose) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, canDismiss, onClose]);

  if (!isOpen) return null;

  const selectedPlan =
    JEE_PLANS.find((p) => p.id === selectedPlanId) ?? JEE_PLANS[3];

  const handleCheckout = async () => {
    setErrorMsg(null);

    if (!user || !authToken) {
      if (onRequireAuth) {
        onClose?.();
        onRequireAuth();
        return;
      }
      setErrorMsg("Please Sign In first to activate your Lockln(x) pass.");
      return;
    }

    setStatus("creating");
    try {
      const orderRes = await fetch("/api/razorpay/create-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ planId: selectedPlan.id }),
      });

      const orderJson = (await orderRes.json()) as {
        orderId?: string;
        amount?: number;
        currency?: string;
        keyId?: string;
        error?: string;
      };

      if (!orderRes.ok || !orderJson.orderId || !orderJson.keyId) {
        setStatus("error");
        setErrorMsg(
          orderJson.error ||
            "Could not initiate Razorpay order. Ensure Razorpay keys are configured on the server."
        );
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setStatus("error");
        setErrorMsg("Unable to load Razorpay Checkout SDK. Check your connection.");
        return;
      }

      const rzp = new window.Razorpay({
        key: orderJson.keyId,
        amount: orderJson.amount,
        currency: orderJson.currency || "INR",
        name: "Lockln(x)",
        description: `${selectedPlan.name} (${selectedPlan.period})`,
        order_id: orderJson.orderId,
        prefill: {
          name: user.name,
          email: user.email,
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
                Authorization: `Bearer ${authToken}`,
              },
              body: JSON.stringify(response),
            });
            const verifyJson = (await verifyRes.json()) as {
              verified?: boolean;
              orderId?: string;
              paymentId?: string;
              planExpiry?: number;
              amountINR?: number;
              error?: string;
            };
            if (!verifyRes.ok || !verifyJson.verified) {
              setStatus("error");
              setErrorMsg(
                verifyJson.error || "Payment verification failed on server."
              );
              return;
            }
            const expiry =
              verifyJson.planExpiry ??
              Date.now() + selectedPlan.days * 24 * 60 * 60 * 1000;
            setStatus("idle");
            onSubscribe(selectedPlan, expiry, {
              orderId: verifyJson.orderId || response.razorpay_order_id,
              paymentId: verifyJson.paymentId || response.razorpay_payment_id,
              amountINR: verifyJson.amountINR ?? selectedPlan.priceINR,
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
      setErrorMsg("Could not connect to payment server.");
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && canDismiss && onClose) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#000000]/85 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-paywall-title"
    >
      <motion.div
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-2xl rounded-[26px] glass-panel-strong p-5 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.5)] my-auto"
      >
        {canDismiss && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close subscription modal"
            className="absolute top-4 right-4 sm:top-5 sm:right-5 w-9 h-9 rounded-full bg-black/8 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Header */}
        <div className="pr-10">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#FF2A1F]">
            <Lock className="w-3.5 h-3.5" />
            <span>
              {trialHoursExpired >= 24 ? (
                "24-Hour Free Trial Expired"
              ) : (
                <span className="inline-flex items-baseline gap-1">
                  <span>Upgrade</span>
                  <BrandWordmark className="text-[13px]" />
                  <span>Pass</span>
                </span>
              )}
            </span>
          </div>
          <h2
            id="wallet-paywall-title"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]"
          >
            Unlock Full JEE Main & Advanced Access
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[#141414]/65 dark:text-[#F4F3EF]/65">
            Select a plan below and pay securely via Razorpay (UPI, Cards, NetBanking).
          </p>
        </div>

        {/* 6 Responsive Pricing Cards */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {JEE_PLANS.map((plan) => {
            const active = plan.id === selectedPlanId;
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => setSelectedPlanId(plan.id)}
                className={`rounded-2xl p-4 text-left transition-all cursor-pointer border flex flex-col justify-between ${
                  active
                    ? "bg-[#2E8BFF]/14 border-[#2E8BFF] shadow-[0_10px_26px_rgba(46,139,255,0.2)]"
                    : "bg-black/[0.03] dark:bg-white/[0.04] border-black/10 dark:border-white/10 hover:border-[#2E8BFF]/50"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: `${plan.accentHex}22`,
                        color: plan.accentHex,
                      }}
                    >
                      {plan.tag}
                    </span>
                    {active && <Check className="w-4 h-4 text-[#2E8BFF]" />}
                  </div>

                  <div className="mt-2 font-display text-sm font-bold text-[#141414] dark:text-[#F4F3EF]">
                    {plan.name}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="font-mono-num text-2xl font-bold text-[#141414] dark:text-[#F4F3EF]">
                      ₹{plan.priceINR}
                    </span>
                    <span className="text-[11px] text-[#141414]/55 dark:text-[#F4F3EF]/55">
                      / {plan.period}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#00C4A7] font-semibold mt-0.5">
                    {plan.perMonthNote}
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-black/8 dark:border-white/8 space-y-1">
                  {plan.features.map((feat) => (
                    <div
                      key={feat}
                      className="flex items-start gap-1.5 text-[11px] text-[#141414]/70 dark:text-[#F4F3EF]/70 leading-snug"
                    >
                      <Check className="w-3 h-3 text-[#2E8BFF] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl bg-[#FF2A1F]/12 border border-[#FF2A1F]/35 px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#FF2A1F]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Action CTA */}
        <div className="mt-5 pt-4 border-t border-black/8 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
              Selected: {selectedPlan.name} ({selectedPlan.days} days)
            </div>
            <div className="font-mono-num text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
              ₹{selectedPlan.priceINR}{" "}
              <span className="text-xs font-normal opacity-60">
                incl. GST · Server-Verified Razorpay
              </span>
            </div>
          </div>

          <motion.button
            type="button"
            onClick={handleCheckout}
            disabled={status === "creating" || status === "verifying"}
            whileTap={reducedMotion ? undefined : { scale: 0.96 }}
            transition={PIECE_MOTION.tight}
            className="px-5 py-3 rounded-xl bg-[#2E8BFF] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg hover:brightness-105 transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {status === "creating" ? (
              <>
                <Sparkles className="w-4 h-4 animate-spin" />
                <span>Creating Order...</span>
              </>
            ) : status === "verifying" ? (
              <>
                <Sparkles className="w-4 h-4 animate-spin" />
                <span>Verifying Payment...</span>
              </>
            ) : (
              <>
                <Crown className="w-4 h-4" />
                <span>
                  {user
                    ? `Pay ₹${selectedPlan.priceINR} via Razorpay`
                    : `Sign In to Pay ₹${selectedPlan.priceINR}`}
                </span>
              </>
            )}
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
};
