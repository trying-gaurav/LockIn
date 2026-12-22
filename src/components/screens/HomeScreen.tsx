import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, Clock, Lock, Sparkles } from "lucide-react";
import { PlanTierId, TestAttemptRecord } from "../../data/jeeTypes";
import { getSubscriptionCountdown } from "../../data/storageRepo";
import { ParallaxCard } from "../swiftpieces/ParallaxCard";
import { PIECE_MOTION } from "../swiftpieces/motion";

interface HomeScreenProps {
  onSelectJee: () => void;
  onSelectUpcomingExam: (examName: string) => void;
  recentAttempts: TestAttemptRecord[];
  bookmarkCount: number;
  isSubscribed: boolean;
  subscribedPlanName: string | null;
  planExpiry?: number | null;
  nowTick?: number;
  trialHoursLeft: number;
  isTrialLocked: boolean;
  isAdmin?: boolean;
  onOpenPaywall: (planId?: PlanTierId) => void;
  onOpenTracking: () => void;
  onOpenAbout?: () => void;
  reducedMotion?: boolean;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onSelectJee,
  onSelectUpcomingExam,
  recentAttempts,
  bookmarkCount,
  isSubscribed,
  subscribedPlanName,
  planExpiry = null,
  nowTick,
  trialHoursLeft,
  isTrialLocked,
  isAdmin = false,
  onOpenPaywall,
  onOpenTracking,
  onOpenAbout,
  reducedMotion = false,
}) => {
  const latestAttempt = recentAttempts[0] ?? null;
  const countdown = getSubscriptionCountdown(planExpiry, nowTick ?? Date.now());

  return (
    <motion.section
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={PIECE_MOTION.calm}
      className="max-w-[580px] mx-auto px-4 sm:px-6 pt-7 pb-24"
    >
      {/* Compact Header + Trial Strip (hidden completely for admin zerotukka@gmail.com) */}
      <div className="mb-6 space-y-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[#2E8BFF] mb-1">
            National Entrance Archive · CBT Practice
          </p>
          <h1
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF] leading-[1.12]"
            style={{ textWrap: "balance" }}
          >
            Select your exam to begin.
          </h1>
          <p className="mt-1.5 text-sm text-[#141414]/65 dark:text-[#F4F3EF]/65 leading-relaxed">
            Pick your target exam type below — practice full CBT mocks,
            year-wise papers, and chapter PYQs. Scroll through the cards.
          </p>
        </div>

        {/* Trial / Plan Bar — strictly hidden for Admin */}
        {!isAdmin && (
          <div className="glass-panel rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
                {isSubscribed
                  ? "Active Pass"
                  : isTrialLocked
                  ? "24-Hour Free Trial Expired"
                  : "24-Hour Free Trial"}
              </div>
              <div className="mt-0.5 font-display text-sm sm:text-base font-bold text-[#141414] dark:text-[#F4F3EF] flex items-center gap-1.5 truncate">
                {isSubscribed ? (
                  <>
                    <Sparkles className="w-4 h-4 text-[#00C4A7] shrink-0" />
                    <span className="truncate">
                      {subscribedPlanName ?? "Pro Access"}
                    </span>
                  </>
                ) : isTrialLocked ? (
                  <>
                    <Lock className="w-4 h-4 text-[#FF2A1F] shrink-0" />
                    <span className="truncate">Locked · Upgrade to Resume</span>
                  </>
                ) : (
                  <>
                    <Clock className="w-4 h-4 text-[#FFC21A] shrink-0" />
                    <span className="font-mono-num">
                      {trialHoursLeft.toFixed(1)}h remaining
                    </span>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenPaywall()}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0 ${
                isSubscribed
                  ? "bg-black/8 dark:bg-white/10 text-[#141414] dark:text-[#F4F3EF]"
                  : "bg-[#141414] dark:bg-[#F4F3EF] text-white dark:text-[#0B0D12]"
              }`}
            >
              {isSubscribed ? "View Pricing" : "Plans from ₹34"}
            </button>
          </div>
        )}
      </div>

      {/* Vertical Scrollable Feed of SwiftPieces ParallaxCards */}
      <div className="space-y-4 mb-8">
        <ParallaxCard
          eyebrow="Exam 01 · Live Now"
          title="JEE (Main & Advanced)"
          wordmark="JEE"
          metadata={["2010–2026 PYQs", "Mock & Subject Mode", "+4 / −1"]}
          skyColor="#2E8BFF"
          sunColor="#FF0000"
          inkColor="#141414"
          onClick={onSelectJee}
          reducedMotion={reducedMotion}
        />

        <ParallaxCard
          eyebrow="Exam 02 · Coming Up"
          title="NEET UG"
          wordmark="NEET"
          metadata={["Coming Soon", "Physics · Chem · Biology"]}
          skyColor="#00C4A7"
          sunColor="#FFC21A"
          inkColor="#141414"
          comingSoon={true}
          onClick={() => onSelectUpcomingExam("NEET UG")}
          reducedMotion={reducedMotion}
        />

        <ParallaxCard
          eyebrow="Exam 03 · Coming Up"
          title="BITSAT"
          wordmark="BITS"
          metadata={["Coming Soon", "Speed CBT & Bonus Qs"]}
          skyColor="#FF005C"
          sunColor="#2E8BFF"
          inkColor="#141414"
          comingSoon={true}
          onClick={() => onSelectUpcomingExam("BITSAT")}
          reducedMotion={reducedMotion}
        />

        <ParallaxCard
          eyebrow="Exam 04 · Coming Up"
          title="GATE & Olympiads"
          wordmark="GATE"
          metadata={["Coming Soon", "Core CS, EE & ME Archives"]}
          skyColor="#FF0000"
          sunColor="#FF8A1F"
          inkColor="#141414"
          comingSoon={true}
          onClick={() => onSelectUpcomingExam("GATE")}
          reducedMotion={reducedMotion}
        />
      </div>

      {/* Compact Stats & Pass Status Strip */}
      <div
        className={`grid grid-cols-1 gap-3.5 ${
          isAdmin ? "sm:grid-cols-2" : "sm:grid-cols-3"
        }`}
      >
        <button
          type="button"
          onClick={onOpenTracking}
          className="glass-panel rounded-2xl p-4 text-left hover:border-black/25 dark:hover:border-white/25 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
            Tests Done
          </div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-[#141414] dark:text-[#F4F3EF]">
            {recentAttempts.length}
          </div>
          <div className="mt-1 text-[11px] text-[#2E8BFF] font-medium truncate">
            {latestAttempt
              ? `Last: ${latestAttempt.exam} ${latestAttempt.year}`
              : "Open Prep Tracker →"}
          </div>
        </button>

        <div className="glass-panel rounded-2xl p-4">
          <div className="text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
            Notebook
          </div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-[#141414] dark:text-[#F4F3EF]">
            {bookmarkCount}
          </div>
          <div className="mt-1 text-[11px] text-[#141414]/55 dark:text-[#F4F3EF]/55">
            Mistakes &amp; PYQs
          </div>
        </div>

        {!isAdmin && (
          <div className="glass-panel rounded-2xl p-4 flex flex-col justify-between">
            <div>
              <div className="text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
                {isSubscribed ? "Pass Status" : "Free Trial"}
              </div>
              {isSubscribed ? (
                <div className="mt-1 font-mono-num text-lg font-bold text-[#00A88F] dark:text-[#00C4A7]">
                  {countdown ? countdown.cardValue : "Active"}
                </div>
              ) : (
                <div className="mt-1 font-mono-num text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
                  {isTrialLocked
                    ? "Ended"
                    : `${trialHoursLeft.toFixed(1)}h left`}
                </div>
              )}
            </div>

            {isSubscribed ? (
              <div className="mt-1 text-[11px] text-[#141414]/55 dark:text-[#F4F3EF]/55 truncate">
                {countdown
                  ? `Valid till ${countdown.validTillLabel}`
                  : subscribedPlanName ?? "Full JEE Access"}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onOpenPaywall()}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#2E8BFF] hover:underline cursor-pointer w-fit"
              >
                <span>View Plans</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Sincere Solo Creator Note & Sorry Section */}
      <div className="mt-5 rounded-2xl border border-[#FFC21A]/35 bg-[#FFC21A]/[0.08] dark:bg-[#FFC21A]/[0.07] p-4 sm:p-5 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-[#8A6100] dark:text-[#FFC21A]">
          <span className="w-2 h-2 rounded-full bg-[#FFC21A] shrink-0" aria-hidden="true" />
          <span>A quick sorry from Gaurav</span>
        </div>
        <p className="text-xs sm:text-[13px] leading-relaxed text-[#141414]/82 dark:text-[#F4F3EF]/85">
          I&apos;m a solo creator who learned everything step by step to design
          and build LockkIn(x) for you. Some mocks &amp; PYQs still have issues
          right now — I&apos;m truly sorry and fixing them one by one so every
          single rupee you spend feels worth it. Thank you for your patience and
          support.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
          <span className="font-semibold text-[#141414]/70 dark:text-[#F4F3EF]/70">
            — Gaurav Singh
          </span>
          {onOpenAbout && (
            <button
              type="button"
              onClick={onOpenAbout}
              className="inline-flex items-center gap-1 font-semibold text-[#8A6100] dark:text-[#FFC21A] hover:underline cursor-pointer"
            >
              <span>Read full note</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </motion.section>
  );
};
