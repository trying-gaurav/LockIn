import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  Infinity as InfinityIcon,
  Lock,
  Play,
} from "lucide-react";
import {
  JEE_YEARS,
  getShiftOptionsForExamYear,
} from "../../data/jeeData";
import {
  PublicManifestPaper,
  loadPublicManifest,
  matchManifestPaper,
} from "../../data/gatedPapers";
import { getExamPatternSpec } from "../../data/paperEngine";
import {
  ExamType,
  ShiftOption,
  SubjectFilter,
  TestConfig,
} from "../../data/jeeTypes";
import { DepthCarousel, DepthCarouselItem } from "../swiftpieces/DepthCarousel";
import { MagneticBackButton } from "../swiftpieces/MagneticBackButton";
import { ScrubStepper } from "../swiftpieces/ScrubStepper";
import { ShiftSlotPicker } from "../swiftpieces/ShiftSlotPicker";
import { PIECE_MOTION } from "../swiftpieces/motion";

interface MockConfigScreenProps {
  exam: ExamType;
  onBack: () => void;
  onStartTest: (config: TestConfig) => void;
  reducedMotion?: boolean;
}

const SUBJECT_OPTIONS: { value: SubjectFilter; label: string; detail: string }[] = [
  { value: "All", label: "All Subjects", detail: "Physics + Chemistry + Maths" },
  { value: "Physics", label: "Physics", detail: "Mechanics, EM, Optics & Modern" },
  { value: "Chemistry", label: "Chemistry", detail: "Physical, Organic & Inorganic" },
  { value: "Mathematics", label: "Mathematics", detail: "Algebra, Calculus & Coordinate" },
];

const CAROUSEL_COLORS = ["#FF0000", "#2E8BFF", "#FFC21A", "#FF005C", "#00C4A7"];

export const MockConfigScreen: React.FC<MockConfigScreenProps> = ({
  exam,
  onBack,
  onStartTest,
  reducedMotion = false,
}) => {
  const [year, setYear] = useState<number>(2025);
  const [manifest, setManifest] = useState<PublicManifestPaper[]>([]);
  const [manifestLoaded, setManifestLoaded] = useState(false);
  const didAutoFocusRef = useRef(false);

  useEffect(() => {
    let active = true;
    loadPublicManifest().then((items) => {
      if (!active) return;
      setManifest(items);
      setManifestLoaded(true);

      // Focus the first available shift for this exam on initial load if present
      if (!didAutoFocusRef.current) {
        didAutoFocusRef.current = true;
        const firstAvail = items.find((p) => p.exam === exam && p.available);
        if (firstAvail) {
          setYear(firstAvail.year);
          const opts = getShiftOptionsForExamYear(exam, firstAvail.year);
          const matched = opts.find((o) =>
            matchManifestPaper([firstAvail], exam, firstAvail.year, o.code, o.dateLabel, o.shiftLabel)
          );
          if (matched) {
            setShift(matched.code);
          }
        }
      }
    });
    return () => {
      active = false;
    };
  }, [exam]);

  const rawShiftOptions = useMemo(
    () => getShiftOptionsForExamYear(exam, year),
    [exam, year]
  );

  const shiftOptions: ShiftOption[] = useMemo(() => {
    return rawShiftOptions.map((opt) => {
      const matched = matchManifestPaper(
        manifest,
        exam,
        year,
        opt.code,
        opt.dateLabel,
        opt.shiftLabel
      );
      return {
        ...opt,
        available: Boolean(matched?.available),
        free: Boolean(matched?.free),
        paperIdOverride: matched?.id,
      };
    });
  }, [rawShiftOptions, manifest, exam, year]);

  const [shift, setShift] = useState<string>(rawShiftOptions[0]?.code ?? "Shift 1");
  const [subject, setSubject] = useState<SubjectFilter>("All");
  const [timed, setTimed] = useState<boolean>(true);
  const [durationMinutes, setDurationMinutes] = useState<number>(60);

  // Keep selected shift valid when year changes
  useEffect(() => {
    if (!shiftOptions.some((o) => o.code === shift)) {
      const firstAvail = shiftOptions.find((o) => o.available);
      setShift(firstAvail?.code ?? shiftOptions[0]?.code ?? "Shift 1");
    }
  }, [shiftOptions, shift]);

  const selectedShiftOption = useMemo(
    () => shiftOptions.find((o) => o.code === shift) ?? shiftOptions[0],
    [shiftOptions, shift]
  );

  const isSelectedAvailable = Boolean(
    selectedShiftOption?.available && selectedShiftOption?.paperIdOverride
  );
  const isSelectedFree = Boolean(selectedShiftOption?.free);

  const patternSpec = useMemo(
    () => getExamPatternSpec(exam, year),
    [exam, year]
  );

  const handleYearChange = (newYearStr: string) => {
    const y = Number(newYearStr);
    setYear(y);
    const nextRaw = getShiftOptionsForExamYear(exam, y);
    const firstMatch = nextRaw.find((o) =>
      matchManifestPaper(manifest, exam, y, o.code, o.dateLabel, o.shiftLabel)?.available
    );
    setShift(firstMatch?.code ?? nextRaw[0]?.code ?? "Shift 1");
  };

  const yearItems: DepthCarouselItem[] = useMemo(
    () =>
      JEE_YEARS.map((y, idx) => {
        const opts = getShiftOptionsForExamYear(exam, y);
        const availCount = opts.filter(
          (o) =>
            matchManifestPaper(manifest, exam, y, o.code, o.dateLabel, o.shiftLabel)
              ?.available
        ).length;
        const spec = getExamPatternSpec(exam, y);
        return {
          id: String(y),
          eyebrow: exam === "JEE Advanced" ? "IIT ADVANCED" : "NTA / JEE MAIN",
          topRightLabel:
            availCount > 0
              ? `${availCount} LIVE`
              : `${opts.length} ${exam === "JEE Advanced" ? "PAPERS" : "SHIFTS"}`,
          title: String(y),
          subtitle:
            availCount > 0
              ? `${availCount} ready · ${spec.totalAttempt} Q pattern`
              : exam === "JEE Advanced"
              ? "Paper 1 & Paper 2 · Coming soon"
              : `${spec.totalAttempt} Attempt · Coming soon`,
          accentColor: CAROUSEL_COLORS[idx % CAROUSEL_COLORS.length],
        };
      }),
    [exam, manifest]
  );

  const handleLaunch = () => {
    if (!isSelectedAvailable || !selectedShiftOption?.paperIdOverride) return;
    onStartTest({
      exam,
      mode: "mock",
      year,
      shift,
      subject,
      timed,
      durationMinutes: Math.min(180, Math.max(1, durationMinutes)),
      numericalLimitPerSubject: patternSpec.numericalLimitPerSubject,
      paperSource: "r2-gated",
      gatedPaperId: selectedShiftOption.paperIdOverride,
    });
  };

  const availableInYearCount = shiftOptions.filter((o) => o.available).length;

  return (
    <motion.section
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={PIECE_MOTION.calm}
      className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 pb-24"
    >
      <div className="mb-6">
        <MagneticBackButton
          label="Back to Mock Exams"
          onClick={onBack}
          reducedMotion={reducedMotion}
        />
      </div>

      <div className="mb-7">
        <p className="text-xs font-semibold tracking-wider text-[#2E8BFF] mb-1.5">
          Year-Wise Question Paper · Date-Wise Shifts ({availableInYearCount}{" "}
          {availableInYearCount === 1 ? "paper" : "papers"} live in {year})
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
          {exam} Mock Paper Setup
        </h2>
      </div>

      <div className="space-y-6">
        {/* 1. SwiftPieces DepthCarousel Year-Wise Paper + Date-Wise ShiftSlotPicker */}
        <div className="glass-panel rounded-[28px] p-5 sm:p-6 space-y-5">
          <DepthCarousel
            items={yearItems}
            selectedId={String(year)}
            onSelect={handleYearChange}
            label="Year-Wise Question Paper (2026–2010)"
            reducedMotion={reducedMotion}
          />

          <div className="pt-4 border-t border-black/8 dark:border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
                {exam === "JEE Advanced"
                  ? `Select ${year} Paper`
                  : `Select ${year} Exam Date & Shift`}
              </div>
              <div className="flex items-center gap-2 text-[11px] font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#00C4A7]" />
                  <span>Available</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>Muted = Coming soon</span>
              </div>
            </div>

            <ShiftSlotPicker
              slots={shiftOptions}
              selectedCode={shift}
              onSelect={setShift}
              reducedMotion={reducedMotion}
            />

            {/* Official Pattern & Availability Status Strip */}
            <div className="rounded-2xl p-3.5 bg-black/4 dark:bg-white/5 border border-black/8 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold text-[#141414] dark:text-[#F4F3EF]">
                  {year} Exam Pattern: {patternSpec.label}
                </div>
                <div className="mt-0.5 font-mono-num text-[11px] text-[#141414]/60 dark:text-[#F4F3EF]/60 flex items-center gap-1.5">
                  {!manifestLoaded ? (
                    <span>Checking paper availability…</span>
                  ) : isSelectedAvailable ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#00C4A7]" />
                      <span>
                        Paper available ·{" "}
                        {isSelectedFree
                          ? "Free preview paper"
                          : "Included with active paid pass"}
                      </span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5 shrink-0 text-[#141414]/45 dark:text-[#F4F3EF]/45" />
                      <span>Coming soon — this shift has not been uploaded yet.</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Subject Filter */}
        <div className="glass-panel rounded-[26px] p-5 sm:p-6">
          <div className="text-xs font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60 mb-3">
            Select Subject Scope
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SUBJECT_OPTIONS.map((opt) => {
              const active = subject === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSubject(opt.value)}
                  className={`p-4 rounded-2xl text-left transition-all cursor-pointer border ${
                    active
                      ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#000000] border-transparent shadow-md"
                      : "bg-white/50 dark:bg-white/4 border-black/8 dark:border-white/10 text-[#141414] dark:text-[#F4F3EF] hover:border-black/25 dark:hover:border-white/25"
                  }`}
                >
                  <div className="font-display text-base font-bold">
                    {opt.label}
                  </div>
                  <div
                    className={`text-xs mt-0.5 ${
                      active ? "opacity-75" : "opacity-60"
                    }`}
                  >
                    {opt.detail}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Timer Mode & SwiftPieces ScrubStepper (1–180 minutes) */}
        <div className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
                Timer Exam Clock
              </div>
              <div className="font-display text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
                {timed
                  ? "Timed CBT Simulation"
                  : "Without Timer (Untimed Practice)"}
              </div>
            </div>

            <div className="inline-flex p-1 rounded-xl bg-black/6 dark:bg-white/8 self-start">
              <button
                type="button"
                onClick={() => setTimed(true)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  timed
                    ? "bg-white dark:bg-[#121214] text-[#141414] dark:text-[#F4F3EF] shadow-sm"
                    : "text-[#141414]/65 dark:text-[#F4F3EF]/65"
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Timed Mode</span>
              </button>
              <button
                type="button"
                onClick={() => setTimed(false)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  !timed
                    ? "bg-white dark:bg-[#121214] text-[#141414] dark:text-[#F4F3EF] shadow-sm"
                    : "text-[#141414]/65 dark:text-[#F4F3EF]/65"
                }`}
              >
                <InfinityIcon className="w-3.5 h-3.5" />
                <span>Without Timer</span>
              </button>
            </div>
          </div>

          {timed && (
            <motion.div
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={PIECE_MOTION.responsive}
              className="pt-4 border-t border-black/8 dark:border-white/10"
            >
              <div className="text-xs font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60 mb-3">
                Adjust Minutes (ScrubStepper · 1–180 min)
              </div>
              <ScrubStepper
                value={durationMinutes}
                onChange={setDurationMinutes}
                min={1}
                max={180}
                step={1}
                unit="min"
                presets={[15, 30, 60, 90, 180]}
                reducedMotion={reducedMotion}
              />
            </motion.div>
          )}
        </div>

        {/* Summary & Launch CBT Exam */}
        <div className="glass-panel-strong rounded-[26px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
              {isSelectedAvailable ? "Ready to Launch" : "Paper Coming Soon"}
            </div>
            <div className="mt-0.5 font-display text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
              {exam} · {year} ({selectedShiftOption?.dateLabel ?? shift}{" "}
              {selectedShiftOption?.shiftLabel
                ? `· ${selectedShiftOption.shiftLabel}`
                : ""}
              )
            </div>
            <div className="mt-0.5 text-xs text-[#141414]/65 dark:text-[#F4F3EF]/65 font-mono-num">
              {subject === "All" ? "Physics + Chemistry + Maths" : subject} ·{" "}
              {timed ? `${durationMinutes} min countdown` : "Untimed practice"}
            </div>
          </div>

          <motion.button
            type="button"
            disabled={!isSelectedAvailable}
            onClick={handleLaunch}
            whileHover={
              reducedMotion || !isSelectedAvailable ? undefined : { scale: 1.02 }
            }
            whileTap={
              reducedMotion || !isSelectedAvailable ? undefined : { scale: 0.96 }
            }
            transition={PIECE_MOTION.tight}
            className={`px-6 py-3.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition whitespace-nowrap shrink-0 ${
              isSelectedAvailable
                ? "bg-[#2E8BFF] text-white shadow-[0_10px_28px_rgba(46,139,255,0.35)] hover:brightness-105 cursor-pointer"
                : "bg-black/10 dark:bg-white/10 text-[#141414]/45 dark:text-[#F4F3EF]/40 cursor-not-allowed"
            }`}
          >
            {isSelectedAvailable ? (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>Start CBT Exam</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                <span>Coming soon</span>
              </>
            )}
          </motion.button>
        </div>
      </div>
    </motion.section>
  );
};
