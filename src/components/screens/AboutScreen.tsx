import React, { useRef } from "react";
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
import NightSceneBacklit from "../NightSceneBacklit";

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
  const sectionRef = useRef<HTMLElement | null>(null);

  return (
    <section
      ref={sectionRef}
      className="relative w-full min-h-[calc(100vh-4rem)] bg-[#050308] text-white"
    >
      {/* Full-About Sticky Moonlit Petals Backdrop (stays crisp from Hero through Gaurav Singh section) */}
      <div
        aria-hidden="true"
        className="sticky top-16 h-[calc(100vh-4rem)] -mb-[calc(100vh-4rem)] w-full pointer-events-none select-none overflow-hidden z-0"
      >
        <NightSceneBacklit
          background="#050308"
          blossomColor="#CFA0FF"
          speed={100}
          petals={140}
          wind={30}
          scale={105}
          direction="right"
          glow={54}
          hover={55}
          reducedMotion={reducedMotion}
          pointerTargetRef={sectionRef}
        />

        {/* Balanced obsidian scrims so text stays razor-sharp across every section while glowing blossoms shine through */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(5,3,8,0.82) 0%, rgba(5,3,8,0.62) 48%, rgba(5,3,8,0.28) 80%, rgba(5,3,8,0.22) 100%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(5,3,8,0.45) 0%, rgba(5,3,8,0.12) 25%, rgba(5,3,8,0.18) 78%, rgba(5,3,8,0.58) 100%)",
          }}
        />
      </div>

      {/* All About Sections Floating Over the Live Moonlit Petals Scene */}
      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 pt-10 pb-16 sm:pt-14 sm:pb-24 space-y-12 sm:space-y-16">
        {/* Hero Header */}
        <div className="pb-6 sm:pb-10">
          <div className="mb-8">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 text-xs font-semibold text-white/75 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#CFA0FF] rounded"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Exams</span>
            </button>
          </div>

          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-[#E2C6FF] mb-3.5 drop-shadow-[0_1px_10px_rgba(0,0,0,0.8)]">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[#CFA0FF] shadow-[0_0_8px_#CFA0FF]"
              />
              <span>JEE Main &amp; Advanced · 2010–2026 Archive</span>
            </p>

            <h1
              className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.12] drop-shadow-[0_2px_20px_rgba(0,0,0,0.75)]"
              style={{ textWrap: "balance" }}
            >
              Built to eliminate guesswork. Focus clearly, practice with intent.
            </h1>

            <p className="mt-5 text-sm sm:text-base text-[#F4EEF9]/90 leading-relaxed max-w-xl drop-shadow-[0_1px_12px_rgba(0,0,0,0.8)]">
              A calm, focused JEE Main (AIEEE) and JEE Advanced computer-based
              testing archive spanning 2010–2026. Built around the philosophy of
              Zero Tukka — every shift mock, chapter drill, marking scheme, and
              solution is structured for real exam speed, accuracy, and
              discipline.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-white/80 font-mono-num drop-shadow-[0_1px_10px_rgba(0,0,0,0.8)]">
              <span>2010–2026 JEE Archive</span>
              <span aria-hidden="true" className="text-white/35">
                ·
              </span>
              <span>51 NTA Class 11 &amp; 12 Chapters</span>
              <span aria-hidden="true" className="text-white/35">
                ·
              </span>
              <span>NTA +4 / −1 &amp; Partial Marking</span>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStartExams}
                className="h-11 px-5 rounded-xl bg-white text-[#0B0810] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:bg-[#F3E8FF] transition cursor-pointer whitespace-nowrap shrink-0 shadow-[0_10px_28px_rgba(0,0,0,0.45),0_0_24px_rgba(207,160,255,0.22)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CFA0FF]"
              >
                <span>Start Practicing</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onOpenSyllabus}
                className="h-11 px-5 rounded-xl bg-white/[0.08] backdrop-blur-md border border-white/22 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-white/[0.15] hover:border-white/38 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CFA0FF]"
              >
                <span>Explore NTA Syllabus</span>
              </button>
            </div>
          </div>
        </div>

        {/* How Students Use This Website */}
        <div className="space-y-6">
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-[#E2C6FF] mb-1.5 drop-shadow-[0_1px_8px_rgba(0,0,0,0.85)]">
              How It Works &amp; Student Uses
            </p>
            <h2
              className="font-display text-2xl sm:text-3xl font-bold text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.8)]"
              style={{ textWrap: "balance" }}
            >
              Everything a JEE aspirant needs in one workspace
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PLATFORM_USES.map((item) => (
              <div
                key={item.index}
                className="rounded-2xl bg-[#0B0812]/72 backdrop-blur-md border border-white/12 p-6 flex flex-col justify-between shadow-[0_16px_40px_rgba(0,0,0,0.42)] hover:border-[#CFA0FF]/30 transition-colors"
              >
                <div>
                  <div className="font-mono-num text-xs font-semibold text-[#D8B4FE] mb-2">
                    {item.index}
                  </div>
                  <h3 className="font-display text-lg font-bold text-white mb-2">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#F4EEF9]/82 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Core Platform Capabilities */}
        <div className="rounded-2xl bg-[#0B0812]/72 backdrop-blur-md border border-white/12 p-6 sm:p-8 shadow-[0_16px_40px_rgba(0,0,0,0.42)]">
          <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wider uppercase text-[#5EEAD4] mb-1">
                Built for Real Exam Conditions
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                Platform Architecture &amp; Tools
              </h2>
            </div>

            <button
              type="button"
              onClick={onOpenNotebook}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E2C6FF] hover:text-white hover:underline cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#CFA0FF] rounded"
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
                  className="rounded-xl bg-[#07050B]/65 border border-white/10 p-4 flex items-start gap-3.5"
                >
                  <div className="w-9 h-9 rounded-lg bg-[#CFA0FF]/12 border border-[#CFA0FF]/25 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-[#E2C6FF]" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">
                      {cap.label}
                    </div>
                    <p className="mt-1 text-xs text-[#F4EEF9]/76 leading-relaxed">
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
          className="scroll-mt-24 rounded-2xl bg-[#161009]/76 backdrop-blur-md border border-[#FFC21A]/35 p-6 sm:p-8 space-y-5 shadow-[0_18px_44px_rgba(0,0,0,0.45)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FFD45E]">
              <Heart className="w-4 h-4 fill-current" />
              <span>An Honest Note &amp; Sorry from Me</span>
            </div>
            <span className="text-xs font-semibold text-white/65">
              Solo Creator · Built by Learning Step by Step
            </span>
          </div>

          <div className="space-y-3.5 text-sm sm:text-[15px] leading-relaxed text-[#F7F1E7]/90 max-w-3xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
              I&apos;m truly sorry for the issues right now.
            </h2>

            <p>
              Hi, I&apos;m <strong className="text-white">Gaurav</strong> — I
              run and build LockkIn(x) completely solo. There is no big team
              behind this website. I learned coding, design, and how to put
              every part of this platform together step by step on my own.
            </p>

            <p>
              My only honest goal is that{" "}
              <strong className="text-white">
                every single rupee you spend here feels worth it
              </strong>
              , and that your JEE practice experience stays fast, clean, and
              genuinely helpful.
            </p>

            <p>
              Right now, I know some{" "}
              <strong className="text-white">mock tests and PYQ shifts</strong>{" "}
              are still facing issues — missing parsed papers, formatting
              glitches, or shifts showing PDF mode instead of full CBT. I&apos;m
              really sorry for the inconvenience. I&apos;m actively working
              every day to fix everything properly, one paper at a time.
            </p>

            <p>
              I just ask for a little time and your patience while I make this
              right. If you spot any bug, missing question, or answer key error,
              please send a quick message — your feedback helps me help every
              student better.
            </p>
          </div>

          <div className="pt-3 border-t border-[#FFC21A]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs sm:text-sm font-semibold text-white">
              Thank you for believing in me &amp; staying patient.
              <span className="block text-xs font-normal text-white/70 mt-0.5">
                — Gaurav Singh · Solo Creator, LockkIn(x)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href="mailto:ZeroTukka@gmail.com?subject=LockkIn(x)%20Bug%20Report%20%2F%20Help"
                className="h-10 px-4 rounded-xl bg-[#FFC21A] text-[#141414] hover:brightness-105 text-xs font-bold inline-flex items-center gap-2 transition whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFD45E]"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Report an Issue</span>
              </a>
              <a
                href="https://x.com/Gaurav1012viper"
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-4 rounded-xl bg-white/[0.08] border border-white/18 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/[0.16] hover:border-white/35 transition whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFD45E]"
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
          className="scroll-mt-24 rounded-2xl bg-[#0B0812]/74 backdrop-blur-md border border-white/14 p-6 sm:p-8 shadow-[0_18px_44px_rgba(0,0,0,0.48)]"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3 max-w-xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-[#E2C6FF]">
                <Code2 className="w-4 h-4" />
                <span>Developer &amp; Creator</span>
              </div>

              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Gaurav Singh
                </h2>
                <p className="mt-1.5 text-sm text-[#F4EEF9]/85 leading-relaxed">
                  Designed and built by Gaurav Singh (IIT Jammu BTech Student)
                  to give JEE Main and JEE Advanced aspirants an honest, fast,
                  distraction-free CBT workspace with zero clutter.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-white/80 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-[#5EEAD4]" />
                  <span className="font-semibold text-white">
                    IIT Jammu BTech Student
                  </span>
                </span>
                <span aria-hidden="true" className="text-white/30">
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
                className="h-11 px-5 rounded-xl bg-white text-[#0B0810] hover:bg-[#F3E8FF] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CFA0FF]"
              >
                <span>X / Twitter · @Gaurav1012viper</span>
                <ArrowUpRight className="w-4 h-4" />
              </a>

              <a
                href="mailto:ZeroTukka@gmail.com?subject=LockkIn(x)%20Feedback"
                className="h-11 px-5 rounded-xl bg-white/[0.08] border border-white/20 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-white/[0.15] hover:border-white/36 transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CFA0FF]"
              >
                <Mail className="w-4 h-4 text-[#E2C6FF]" />
                <span>ZeroTukka@gmail.com</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
