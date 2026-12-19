import React from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Clock,
  Crown,
  Flame,
  Layers,
  ShieldCheck,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import { PlanTierId } from "../../data/jeeTypes";
import { getSubscriptionCountdown } from "../../data/storageRepo";
import { JEE_PLANS, SubscriptionPlan } from "../swiftpieces/WalletStack";
import { PIECE_MOTION } from "../swiftpieces/motion";

interface PricingScreenProps {
  isSubscribed: boolean;
  subscribedPlanName: string | null;
  activePlanTier: PlanTierId;
  planExpiry: number | null;
  nowTick: number;
  trialHoursLeft: number;
  isTrialLocked: boolean;
  isAdmin?: boolean;
  onSelectPlan: (planId?: PlanTierId) => void;
  onBack: () => void;
  reducedMotion?: boolean;
}

function PlanIcon({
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

const INCLUDED_HIGHLIGHTS = [
  {
    icon: BookOpen,
    title: "2010–2026 PYQ Vault",
    desc: "JEE Main shifts & Advanced Paper 1/2 with year-wise & chapter filters.",
  },
  {
    icon: Target,
    title: "Full NTA CBT Simulator",
    desc: "Timed & untimed mock tests with real marking schemes and instant reports.",
  },
  {
    icon: Layers,
    title: "Mistake Notebook & Sync",
    desc: "Cloud-synced streaks, resolved mistakes, and preparation tracking.",
  },
  {
    icon: ShieldCheck,
    title: "One-Time Razorpay Pay",
    desc: "Zero auto-debit, zero recurring surprises, instant pass activation.",
  },
];

export const PricingScreen: React.FC<PricingScreenProps> = ({
  isSubscribed,
  subscribedPlanName,
  activePlanTier,
  planExpiry,
  nowTick,
  trialHoursLeft,
  isTrialLocked,
  isAdmin = false,
  onSelectPlan,
  onBack,
  reducedMotion = false,
}) => {
  const countdown = getSubscriptionCountdown(planExpiry, nowTick);

  return (
    <motion.section
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={PIECE_MOTION.calm}
      className="max-w-5xl mx-auto px-4 sm:px-6 pt-7 pb-24"
    >
      {/* Back Row */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 hover:text-[#141414] dark:hover:text-[#F4F3EF] transition-colors cursor-pointer mb-5"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Exams</span>
      </button>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
        <div className="max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2E8BFF] mb-1">
            Transparent Pass Pricing
          </p>
          <h1
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF] leading-[1.12]"
            style={{ textWrap: "balance" }}
          >
            Simple one-time JEE passes.
          </h1>
          <p className="mt-2 text-sm text-[#141414]/65 dark:text-[#F4F3EF]/65 leading-relaxed">
            Every pass unlocks the full JEE Main &amp; Advanced archive with
            zero ads and no auto-renewal. Compare all durations anytime — even
            if you already have an active pass.
          </p>
        </div>

        {!isAdmin && (
          <motion.button
            type="button"
            onClick={() => onSelectPlan()}
            whileHover={reducedMotion ? undefined : { y: -2 }}
            whileTap={reducedMotion ? undefined : { scale: 0.97 }}
            transition={PIECE_MOTION.tight}
            className="px-4 py-2.5 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-lg hover:brightness-105 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Open Pass Wallet Showcase</span>
          </motion.button>
        )}
      </div>

      {/* Current Membership Status Banner (shown to paid & trial users clearly) */}
      {!isAdmin && (
        <div className="mb-7 glass-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isSubscribed
                  ? "bg-[#00C4A7]/15 text-[#00A88F] dark:text-[#00C4A7]"
                  : isTrialLocked
                  ? "bg-[#B84A55]/15 text-[#9F3A44] dark:text-[#E28A93]"
                  : "bg-[#FFC21A]/18 text-[#9E7000] dark:text-[#FFC21A]"
              }`}
            >
              {isSubscribed ? (
                <Sparkles className="w-5 h-5" />
              ) : (
                <Clock className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#141414]/55 dark:text-[#F4F3EF]/55">
                {isSubscribed
                  ? "Your Active Pass"
                  : isTrialLocked
                  ? "Free Trial Ended"
                  : "Current Free Trial"}
              </div>
              <div className="mt-0.5 font-display text-base sm:text-lg font-bold text-[#141414] dark:text-[#F4F3EF] truncate">
                {isSubscribed
                  ? subscribedPlanName ?? "Pro Access"
                  : isTrialLocked
                  ? "Pick any pass below to resume practice"
                  : `${trialHoursLeft.toFixed(1)} hours remaining in 24h trial`}
              </div>
            </div>
          </div>

          {isSubscribed && countdown && !countdown.expired && (
            <div className="sm:text-right shrink-0 pl-13 sm:pl-0">
              <div className="font-mono-num text-xl font-extrabold text-[#00A88F] dark:text-[#00C4A7]">
                {countdown.shortLabel}
              </div>
              <div className="text-[11px] text-[#141414]/55 dark:text-[#F4F3EF]/55">
                Valid till {countdown.validTillLabel}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 6-Card Full Pricing Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-10">
        {JEE_PLANS.map((plan) => {
          const isCurrent = isSubscribed && activePlanTier === plan.id;
          const isPopular = plan.id === "plan_1y_129";

          return (
            <motion.div
              key={plan.id}
              whileHover={reducedMotion ? undefined : { y: -4 }}
              transition={PIECE_MOTION.responsive}
              className={`glass-panel rounded-2xl p-5 flex flex-col justify-between border transition-colors ${
                isCurrent
                  ? "border-[#00C4A7]/60 ring-1 ring-[#00C4A7]/25"
                  : isPopular
                  ? "border-[#2E8BFF]/45"
                  : "border-black/10 dark:border-white/10"
              }`}
            >
              <div>
                {/* Accent Stripe */}
                <div
                  className="h-1.5 w-12 rounded-full mb-4"
                  style={{ backgroundColor: plan.accentHex }}
                />

                {/* Title Row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      style={{
                        backgroundColor: `${plan.accentHex}22`,
                        color: plan.accentHex,
                      }}
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    >
                      <PlanIcon name={plan.iconName} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-bold text-[#141414] dark:text-[#F4F3EF] truncate">
                        {plan.name}
                      </h2>
                      <p className="text-[11px] font-medium text-[#141414]/55 dark:text-[#F4F3EF]/55 truncate">
                        {plan.tag}
                      </p>
                    </div>
                  </div>

                  {isCurrent ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#00C4A7]/15 text-[#008E79] dark:text-[#00C4A7] text-[10px] font-bold uppercase tracking-wider shrink-0">
                      <Check className="w-3 h-3" />
                      Active
                    </span>
                  ) : isPopular ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#2E8BFF]/15 text-[#2E8BFF] text-[10px] font-bold uppercase tracking-wider shrink-0">
                      Best Value
                    </span>
                  ) : null}
                </div>

                {/* Price */}
                <div className="mt-5 pb-4 border-b border-black/8 dark:border-white/10">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono-num text-3xl font-extrabold text-[#141414] dark:text-[#F4F3EF]">
                      ₹{plan.priceINR}
                    </span>
                    <span className="text-xs font-medium text-[#141414]/55 dark:text-[#F4F3EF]/55">
                      / {plan.days} days
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-medium text-[#141414]/65 dark:text-[#F4F3EF]/65">
                    {plan.perMonthNote}
                  </div>
                </div>

                {/* Perks */}
                <ul className="mt-4 space-y-2.5">
                  {plan.features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2 text-xs text-[#141414]/80 dark:text-[#F4F3EF]/80 leading-relaxed"
                    >
                      <Check className="w-4 h-4 text-[#00A88F] dark:text-[#00C4A7] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                  <li className="flex items-start gap-2 text-xs text-[#141414]/80 dark:text-[#F4F3EF]/80 leading-relaxed">
                    <Check className="w-4 h-4 text-[#00A88F] dark:text-[#00C4A7] shrink-0 mt-0.5" />
                    <span>Instant Razorpay activation · Zero ads</span>
                  </li>
                </ul>
              </div>

              {/* Action CTA */}
              {!isAdmin && (
                <button
                  type="button"
                  onClick={() => onSelectPlan(plan.id)}
                  className={`mt-5 w-full py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    isCurrent
                      ? "bg-[#00C4A7]/14 text-[#008E79] dark:text-[#00C4A7] border border-[#00C4A7]/40 hover:bg-[#00C4A7]/20"
                      : isPopular
                      ? "bg-[#2E8BFF] text-white hover:brightness-105 shadow-md"
                      : "bg-black/8 dark:bg-white/10 text-[#141414] dark:text-[#F4F3EF] hover:bg-black/14 dark:hover:bg-white/16"
                  }`}
                >
                  <span>
                    {isCurrent
                      ? "Active · Inspect Pass"
                      : isSubscribed
                      ? `Compare / Switch · ₹${plan.priceINR}`
                      : `Choose ${plan.period} · ₹${plan.priceINR}`}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Included in Every Pass */}
      <div className="glass-panel rounded-2xl p-5 sm:p-6">
        <h3 className="font-display text-base font-bold text-[#141414] dark:text-[#F4F3EF] mb-4">
          Included in every LockkIn(x) pass
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {INCLUDED_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="space-y-1.5">
                <div className="w-8 h-8 rounded-lg bg-[#2E8BFF]/12 text-[#2E8BFF] flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-[#141414] dark:text-[#F4F3EF]">
                  {item.title}
                </div>
                <p className="text-[11px] leading-relaxed text-[#141414]/60 dark:text-[#F4F3EF]/60">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Short Billing Clarification */}
      <p className="mt-5 text-center text-[11px] text-[#141414]/55 dark:text-[#F4F3EF]/55">
        Payments are processed securely via Razorpay (UPI, Cards, NetBanking).
        Day counts update precisely at 12:00 AM local midnight.
      </p>
    </motion.section>
  );
};
