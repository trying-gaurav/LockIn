import React from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Clock,
  Code2,
  GraduationCap,
  Heart,
  Layers,
  Mail,
  Target,
} from "lucide-react";
import { BrandWordmark } from "../BrandWordmark";

interface AboutScreenProps {
  onBack: () => void;
  onStartExams: () => void;
  onOpenSyllabus: () => void;
  onOpenNotebook: () => void;
  reducedMotion?: boolean;
}

const PLATFORM_USES = [
  {
    index: "01.",
    title: "Exact 2010–2026 NTA & IIT CBT Engine",
    description:
      "Simulate real JEE Main shifts and JEE Advanced Paper 1 & Paper 2 conditions — including 2010–2019 (90 Qs), 2020 & 2025–2026 (75 compulsory Qs), and 2021–2024 Section B 5-numerical attempt locks.",
  },
  {
    index: "02.",
    title: "Class 11 & 12 Chapter-Wise PYQ Drills",
    description:
      "Practice distributed past-year questions across all 51 official NTA Class 11 and Class 12 chapters in Physics, Chemistry, and Mathematics with timed and untimed study modes.",
  },
  {
    index: "03.",
    title: "Date-Wise Shift Papers & JSON Importer",
    description:
      "Pick any exam date and shift cleanly with realistic 18–20 shift sessions per year, or import verified official NTA/IIT shift JSONs directly into your chapter and mock engine.",
  },
  {
    index: "04.",
    title: "Mistake Notebook, Formulas & Eye Care",
    description:
      "Auto-collect wrong answers into your persistent Mistake Notebook, track revised Class 11 & 12 chapters with key formulas, and switch on low-strain Eye Care mode for night sessions.",
  },
];

const CORE_CAPABILITIES = [
  {
    label: "JEE Advanced Scoring",
    detail:
      "Single-correct, multiple-correct partial marking, numerical & matrix match",
    icon: Target,
  },
  {
    label: "Formula & Revision Vault",
    detail:
      "51 NTA chapters organized by Class 11 & Class 12 with high-yield formulas",
    icon: BookOpen,
  },
  {
    label: "Year-Wise & Chapter PYQ Filters",
    detail:
      "Filter 2010–2026 questions by exam year, chapter weightage, and timed 3-hour NTA shifts",
    icon: Clock,
  },
  {
    label: "Instant Report Diagnostics",
    detail:
      "Accuracy, net score, time spent per test, and line-by-line solution review",
    icon: Layers,
  },
];

export const AboutScreen: React.FC<AboutScreenProps> = ({
  onBack,
  onStartExams,
  onOpenSyllabus,
  onOpenNotebook,
  reducedMotion = false,
}) => {
  return (
    <section
      style={{ backgroundColor: "var(--surface-ground)", color: "var(--surface-ink)" }}
      className="relative w-full min-h-[calc(100vh-4rem)] bg-[#F3F2EE] dark:bg-[#000000] text-[#141414] dark:text-[#F4F3EF] transition-colors duration-300"
    >
      {/* Hero Header with Dedicated LockIn Kinetic Mesh Animation (About Section Only) */}
      <div className="relative overflow-hidden border-b border-black/10 dark:border-white/10 bg-[#F3F2EE] dark:bg-[#000000]">
        {/* Looping Screen Recording Backdrop */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none select-none overflow-hidden"
        >
          <video
            autoPlay={!reducedMotion}
            loop
            muted
            playsInline
            preload="auto"
            className="w-full h-full object-cover object-center lg:object-[75%_50%] opacity-20 dark:opacity-65 sm:opacity-25 sm:dark:opacity-75 transition-opacity"
          >
            <source src="/assets/about-lockin-bg.mp4" type="video/mp4" />
            <source
              src="/assets/aistudio/Screen_Recording_2026-12-16_at_5.37.14_PM_7a6587a0.mov"
              type="video/quicktime"
            />
          </video>

          {/* Light Mode Warm Paper Scrims for Sharp Typography Legibility */}
          <div
            className="absolute inset-0 dark:hidden"
            style={{
              background:
                "linear-gradient(90deg, rgba(243,242,238,0.97) 0%, rgba(243,242,238,0.88) 46%, rgba(243,242,238,0.58) 78%, rgba(243,242,238,0.86) 100%)",
            }}
          />
          <div
            className="absolute inset-0 dark:hidden"
            style={{
              background:
                "linear-gradient(180deg, rgba(243,242,238,0.9) 0%, rgba(243,242,238,0.18) 24%, rgba(243,242,238,0.22) 78%, rgba(243,242,238,1) 100%)",
            }}
          />

          {/* Balanced Dark Mode Scrims */}
          <div
            className="absolute inset-0 hidden dark:block"
            style={{
              background:
                "linear-gradient(90deg, rgba(0,0,0,0.96) 0%, rgba(0,0,0,0.82) 44%, rgba(0,0,0,0.38) 76%, rgba(0,0,0,0.72) 100%)",
            }}
          />
          <div
            className="absolute inset-0 hidden dark:block"
            style={{
              background:
                "linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.08) 22%, rgba(0,0,0,0.12) 78%, rgba(0,0,0,1) 100%)",
            }}
          />
        </div>

        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 pt-8 pb-12 sm:pt-12 sm:pb-16">
          <div className="mb-8">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#141414]/75 hover:text-[#141414] dark:text-[#F4F3EF]/85 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Exams</span>
            </button>
          </div>

          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#2E8BFF] mb-3">
              About LockkIn(x) · JEE Main &amp; Advanced CBT Platform
            </p>

            <h1
              className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#141414] dark:text-white leading-[1.12]"
              style={{ textWrap: "balance" }}
            >
              Built to eliminate guesswork.{" "}
              <span className="inline-flex items-baseline">
                Welcome to <BrandWordmark className="ml-2" />
              </span>
            </h1>

            <p className="mt-5 text-sm sm:text-base text-[#141414]/80 dark:text-[#F4F3EF]/85 leading-relaxed max-w-xl">
              LockkIn(x) is a focused JEE Main (AIEEE) and JEE Advanced
              computer-based testing archive spanning 2010–2026. Designed around
              the philosophy of Zero Tukka, every shift mock, chapter drill,
              marking scheme, and solution is structured to help serious
              aspirants build real exam speed, accuracy, and analytical
              discipline.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[#141414]/70 dark:text-[#F4F3EF]/75 font-mono-num">
              <span>2010–2026 JEE Archive</span>
              <span aria-hidden="true" className="text-black/25 dark:text-white/25">
                ·
              </span>
              <span>51 NTA Class 11 &amp; 12 Chapters</span>
              <span aria-hidden="true" className="text-black/25 dark:text-white/25">
                ·
              </span>
              <span>NTA +4 / −1 &amp; Partial Marking</span>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStartExams}
                className="h-11 px-5 rounded-xl bg-[#2E8BFF] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-110 transition cursor-pointer whitespace-nowrap shrink-0 shadow-[0_8px_22px_rgba(46,139,255,0.28)]"
              >
                <span>Start Practicing</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onOpenSyllabus}
                className="h-11 px-5 rounded-xl bg-white/90 dark:bg-[#0A0A0A]/90 border border-black/14 dark:border-white/16 text-[#141414] dark:text-[#F4F3EF] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:border-black/30 dark:hover:border-white/35 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Explore NTA Syllabus</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-10 bg-transparent">
        {/* How Students Use This Website */}
        <div>
          <div className="mb-6">
            <p className="text-xs font-semibold text-[#2E8BFF] mb-1">
              How It Works &amp; Student Uses
            </p>
            <h2
              className="font-display text-2xl sm:text-3xl font-bold text-[#141414] dark:text-white"
              style={{ textWrap: "balance" }}
            >
              Everything a JEE aspirant needs in one workspace
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PLATFORM_USES.map((item) => (
              <div
                key={item.index}
                className="rounded-2xl bg-white/85 dark:bg-[#080808] border border-black/10 dark:border-white/10 p-6 flex flex-col justify-between shadow-[0_8px_24px_rgba(20,20,20,0.04)] dark:shadow-none"
              >
                <div>
                  <div className="font-mono-num text-xs font-semibold text-[#2E8BFF] mb-2">
                    {item.index}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#141414] dark:text-white mb-2">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#141414]/75 dark:text-[#F4F3EF]/80 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Core Platform Capabilities */}
        <div className="rounded-2xl bg-white/85 dark:bg-[#080808] border border-black/10 dark:border-white/10 p-6 sm:p-8 shadow-[0_8px_24px_rgba(20,20,20,0.04)] dark:shadow-none">
          <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#008F7A] dark:text-[#00C4A7] mb-1">
                Built for Real Exam Conditions
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#141414] dark:text-white">
                Platform Architecture &amp; Tools
              </h2>
            </div>

            <button
              type="button"
              onClick={onOpenNotebook}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E8BFF] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Open Mistake Notebook</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {CORE_CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.label}
                  className="rounded-xl bg-[#F7F6F2] dark:bg-[#000000] border border-black/10 dark:border-white/10 p-4 flex items-start gap-3.5"
                >
                  <div className="w-9 h-9 rounded-lg bg-white dark:bg-[#111113] border border-black/10 dark:border-white/12 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-[#2E8BFF]" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#141414] dark:text-white">
                      {cap.label}
                    </div>
                    <p className="mt-1 text-xs text-[#141414]/72 dark:text-[#F4F3EF]/75 leading-relaxed">
                      {cap.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Personal Apology & Solo Creator Note — Gaurav Singh */}
        <div
          id="sorry-note"
          className="scroll-mt-24 rounded-2xl bg-[#FFC21A]/[0.09] dark:bg-[#FFC21A]/[0.07] border border-[#FFC21A]/40 p-6 sm:p-8 space-y-5 shadow-[0_8px_24px_rgba(20,20,20,0.04)] dark:shadow-none"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8A6100] dark:text-[#FFC21A]">
              <Heart className="w-4 h-4 fill-current" />
              <span>An Honest Note &amp; Sorry from Me</span>
            </div>
            <span className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65">
              Solo Creator · Built by Learning Step by Step
            </span>
          </div>

          <div className="space-y-3.5 text-sm sm:text-[15px] leading-relaxed text-[#141414]/88 dark:text-[#F4F3EF]/88 max-w-3xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#141414] dark:text-white leading-tight">
              I&apos;m truly sorry for the issues right now.
            </h2>

            <p>
              Hi, I&apos;m <strong>Gaurav</strong> — I run and build LockkIn(x)
              completely solo. There is no big team behind this website. I
              learned coding, design, and how to put every part of this platform
              together step by step on my own.
            </p>

            <p>
              My only honest goal is that{" "}
              <strong>every single rupee you spend here feels worth it</strong>,
              and that your JEE practice experience stays fast, clean, and
              genuinely helpful.
            </p>

            <p>
              Right now, I know some <strong>mock tests and PYQ shifts</strong>{" "}
              are still facing issues — missing parsed papers, formatting glitches,
              or shifts showing PDF mode instead of full CBT. I&apos;m really
              sorry for the inconvenience. I&apos;m actively working every day
              to fix everything properly, one paper at a time.
            </p>

            <p>
              I just ask for a little time and your patience while I make this
              right. If you spot any bug, missing question, or answer key error,
              please send a quick message — your feedback helps me help every
              student better.
            </p>
          </div>

          <div className="pt-2 border-t border-[#FFC21A]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs sm:text-sm font-semibold text-[#141414] dark:text-white">
              Thank you for believing in me &amp; staying patient.
              <span className="block text-xs font-normal text-[#141414]/68 dark:text-[#F4F3EF]/68 mt-0.5">
                — Gaurav Singh · Solo Creator, LockkIn(x)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href="mailto:ZeroTukka@gmail.com?subject=LockkIn(x)%20Bug%20Report%20%2F%20Help"
                className="h-10 px-4 rounded-xl bg-[#141414] text-white hover:bg-[#262626] dark:bg-[#FFC21A] dark:text-[#141414] dark:hover:brightness-105 text-xs font-bold inline-flex items-center gap-2 transition whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Report an Issue</span>
              </a>
              <a
                href="https://x.com/Gaurav1012viper"
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-4 rounded-xl bg-white/80 dark:bg-black/40 border border-black/14 dark:border-white/16 text-[#141414] dark:text-[#F4F3EF] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-black/30 dark:hover:border-white/35 transition whitespace-nowrap"
              >
                <span>Message on X</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>

        {/* Developer Credit Section — Gaurav Singh · IIT Jammu BTech Student */}
        <div
          id="developer-creator"
          className="scroll-mt-24 rounded-2xl bg-white/85 dark:bg-[#080808] border border-black/10 dark:border-white/12 p-6 sm:p-8 shadow-[0_8px_24px_rgba(20,20,20,0.04)] dark:shadow-none"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3 max-w-xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#2E8BFF]">
                <Code2 className="w-4 h-4" />
                <span>Developer &amp; Creator</span>
              </div>

              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#141414] dark:text-white">
                  Gaurav Singh
                </h2>
                <p className="mt-1.5 text-sm text-[#141414]/78 dark:text-[#F4F3EF]/82 leading-relaxed">
                  Designed and built by Gaurav Singh (IIT Jammu BTech Student)
                  to give JEE Main and JEE Advanced aspirants an honest, fast,
                  distraction-free CBT workspace with zero clutter.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-[#141414]/78 dark:text-[#F4F3EF]/80 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-[#008F7A] dark:text-[#00C4A7]" />
                  <span className="font-semibold text-[#141414] dark:text-white">
                    IIT Jammu BTech Student
                  </span>
                </span>
                <span aria-hidden="true" className="text-black/25 dark:text-white/25">
                  ·
                </span>
                <span>ZeroTukka Initiative</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col gap-3 shrink-0">
              <a
                href="https://x.com/Gaurav1012viper"
                target="_blank"
                rel="noopener noreferrer"
                className="h-11 px-5 rounded-xl bg-[#141414] text-white hover:bg-[#262626] dark:bg-[#F4F3EF] dark:text-[#000000] dark:hover:bg-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <span>X / Twitter · @Gaurav1012viper</span>
                <ArrowUpRight className="w-4 h-4" />
              </a>

              <a
                href="mailto:ZeroTukka@gmail.com?subject=LockkIn(x)%20Feedback"
                className="h-11 px-5 rounded-xl bg-[#F7F6F2] dark:bg-[#000000] border border-black/14 dark:border-white/16 text-[#141414] dark:text-[#F4F3EF] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:border-black/32 dark:hover:border-white/38 transition-colors whitespace-nowrap shrink-0"
              >
                <Mail className="w-4 h-4 text-[#2E8BFF]" />
                <span>ZeroTukka@gmail.com</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
