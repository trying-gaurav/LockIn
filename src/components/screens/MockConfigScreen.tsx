import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  Infinity as InfinityIcon,
  Lock,
  Play,
} from "lucide-react";
import { JEE_YEARS, buildPaperId } from "../../data/jeeData";
import {
  PublicManifestPaper,
  loadPublicManifest,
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
  onOpenImportJson?: (exam: ExamType, year: number, shift: string) => void;
  reducedMotion?: boolean;
}

const SUBJECT_OPTIONS: { value: SubjectFilter; label: string; detail: string }[] = [
  { value: "All", label: "All Subjects", detail: "Physics + Chemistry + Maths" },
  { value: "Physics", label: "Physics", detail: "Mechanics, EM, Optics & Modern" },
  { value: "Chemistry", label: "Chemistry", detail: "Physical, Organic & Inorganic" },
  { value: "Mathematics", label: "Mathematics", detail: "Algebra, Calculus & Coordinate" },
];

const CAROUSEL_COLORS = ["#FF0000", "#2E8BFF", "#FFC21A", "#FF005C", "#00C4A7"];

function deriveSessionLabel(exam: ExamType, date: string, shift: string): string {
  if (exam === "JEE Advanced") {
    return /2/.test(shift) ? "Afternoon" : "Morning";
  }
  if (/\bjan\b/i.test(date)) return "Jan Session";
  if (/\bapr\b/i.test(date)) return "Apr Session";
  if (/\bmay\b/i.test(date)) return "May Session";
  return "Exam Shifts";
}

function manifestPaperToSlot(
  paper: PublicManifestPaper,
  exam: ExamType
): ShiftOption {
  const code =
    exam === "JEE Advanced"
      ? paper.shift || paper.date || paper.id
      : [paper.date, paper.shift].filter(Boolean).join(" · ") || paper.id;
  return {
    code,
    paperId: paper.id || buildPaperId(exam, paper.year, code),
    dateLabel:
      exam === "JEE Advanced"
        ? paper.date
          ? `${paper.date} ${paper.year}`
          : `May ${paper.year}`
        : paper.date
        ? `${paper.date} ${paper.year}`
        : String(paper.year),
    sessionLabel: deriveSessionLabel(exam, paper.date, paper.shift),
    shiftLabel: paper.shift || (exam === "JEE Advanced" ? "Paper" : "Main"),
    available: paper.available === true,
    free: paper.free === true,
    paperIdOverride: paper.available ? paper.id : undefined,
    slotKind: paper.available ? "cbt" : "coming-soon",
    questionCount: paper.questionCount,
    toAttempt: paper.toAttempt,
  };
}

function getSlotSortKey(opt: ShiftOption): [number, number, number, number] {
  const monthOrder: Record<string, number> = {
    jan: 1,
    feb: 2,
    mar: 3,
    apr: 4,
    may: 5,
    jun: 6,
    jul: 7,
    aug: 8,
    sep: 9,
    oct: 10,
    nov: 11,
    dec: 12,
  };
  const sessRank =
    /jan/i.test(opt.sessionLabel) || /morning/i.test(opt.sessionLabel)
      ? 1
      : /apr/i.test(opt.sessionLabel) || /afternoon/i.test(opt.sessionLabel)
      ? 2
      : 3;
  const dm = opt.dateLabel
    .toLowerCase()
    .match(/(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/);
  const mon = dm ? monthOrder[dm[2]] || 99 : 99;
  const day = dm ? Number(dm[1]) : 99;
  const sm = `${opt.shiftLabel} ${opt.code}`.match(/(?:shift|paper|set)\s*(\d+)/i);
  const shiftNum = sm ? Number(sm[1]) : 99;
  return [sessRank, mon, day, shiftNum];
}

function buildYearShiftOptions(
  examManifest: PublicManifestPaper[],
  exam: ExamType,
  year: number
): ShiftOption[] {
  const yearPapers = examManifest.filter((p) => p.year === year);
  if (yearPapers.length === 0) return [];
  const seenCodes = new Set<string>();
  const list: ShiftOption[] = [];
  for (const paper of yearPapers) {
    const slot = manifestPaperToSlot(paper, exam);
    const uniqueCode = seenCodes.has(slot.code)
      ? `${slot.code} (${paper.id})`
      : slot.code;
    seenCodes.add(uniqueCode);
    list.push(uniqueCode === slot.code ? slot : { ...slot, code: uniqueCode });
  }
  return list.sort((a, b) => {
    const ka = getSlotSortKey(a);
    const kb = getSlotSortKey(b);
    for (let i = 0; i < ka.length; i++) {
      if (ka[i] !== kb[i]) return ka[i] - kb[i];
    }
    return a.code.localeCompare(b.code);
  });
}

export const MockConfigScreen: React.FC<MockConfigScreenProps> = ({
  exam,
  onBack,
  onStartTest,
  reducedMotion = false,
}) => {
  const [manifest, setManifest] = useState<PublicManifestPaper[]>([]);
  const [manifestLoaded, setManifestLoaded] = useState(false);
  const [year, setYear] = useState<number>(2026);
  const [shift, setShift] = useState<string>("");
  const [subject, setSubject] = useState<SubjectFilter>("All");
  const [timed, setTimed] = useState<boolean>(true);
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const didAutoFocusRef = useRef(false);

  useEffect(() => {
    didAutoFocusRef.current = false;
  }, [exam]);

  useEffect(() => {
    let active = true;
    setManifestLoaded(false);

    loadPublicManifest()
      .then((papers) => {
        if (!active) return;
        const safe = Array.isArray(papers) ? papers : [];
        setManifest(safe);
        setManifestLoaded(true);

        if (!didAutoFocusRef.current) {
          didAutoFocusRef.current = true;
          const examPapers = safe.filter((p) => p.exam === exam);
          const firstAvail =
            examPapers.find((p) => p.available) ?? examPapers[0];
          if (firstAvail) {
            setYear(firstAvail.year);
            setShift(manifestPaperToSlot(firstAvail, exam).code);
          } else {
            setYear(2026);
            setShift("");
          }
        }
      })
      .catch(() => {
        if (!active) return;
        setManifest([]);
        setManifestLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [exam]);

  const examManifest = useMemo(
    () => manifest.filter((p) => p.exam === exam),
    [manifest, exam]
  );

  const isManifestEmpty = manifestLoaded && examManifest.length === 0;

  const preferredYear = useMemo<number>(() => {
    const firstAvail = examManifest.find((p) => p.available);
    if (firstAvail) return firstAvail.year;
    if (examManifest.length > 0) return examManifest[0].year;
    return 2026;
  }, [examManifest]);

  const yearsList = useMemo<number[]>(() => {
    const distinct = Array.from(new Set(examManifest.map((p) => p.year))).sort(
      (a, b) => b - a
    );
    if (distinct.length === 0) {
      // No papers reachable yet: keep all 2026–2010 years browsable as "Coming soon"
      return JEE_YEARS;
    }
    // Keep 2026 visible as a "Coming soon" card only if no 2026 papers exist, without hiding available years
    if (!distinct.includes(2026)) {
      return [2026, ...distinct];
    }
    return distinct;
  }, [examManifest]);

  // Keep selected year within available years; fall back to latest year that actually has papers
  useEffect(() => {
    if (!yearsList.includes(year)) {
      setYear(yearsList.includes(preferredYear) ? preferredYear : yearsList[0]);
    }
  }, [yearsList, year, preferredYear]);

  const shiftOptions: ShiftOption[] = useMemo(
    () => buildYearShiftOptions(examManifest, exam, year),
    [examManifest, exam, year]
  );

  // Keep selected shift valid when year or manifest changes
  useEffect(() => {
    if (shiftOptions.length === 0) {
      if (shift !== "") setShift("");
      return;
    }
    if (!shiftOptions.some((o) => o.code === shift)) {
      const firstAvail = shiftOptions.find((o) => o.available);
      setShift(firstAvail?.code ?? shiftOptions[0].code);
    }
  }, [shiftOptions, shift]);

  const selectedShiftOption = useMemo(
    () => shiftOptions.find((o) => o.code === shift) ?? shiftOptions[0] ?? null,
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
    if (!Number.isFinite(y)) return;
    setYear(y);
    const nextSlots = buildYearShiftOptions(examManifest, exam, y);
    const firstAvail = nextSlots.find((o) => o.available);
    setShift(firstAvail?.code ?? nextSlots[0]?.code ?? "");
  };

  const yearItems: DepthCarouselItem[] = useMemo(
    () =>
      yearsList.map((y, idx) => {
        const papersForYear = examManifest.filter((p) => p.year === y);
        const liveCount = papersForYear.filter((p) => p.available).length;
        const spec = getExamPatternSpec(exam, y);
        const sampleWithCounts = papersForYear.find(
          (p) => typeof p.questionCount === "number" && p.questionCount > 0
        );
        const countLabel = sampleWithCounts?.questionCount
          ? sampleWithCounts.toAttempt &&
            sampleWithCounts.toAttempt < sampleWithCounts.questionCount
            ? `${sampleWithCounts.questionCount} Q · Attempt ${sampleWithCounts.toAttempt}`
            : `${sampleWithCounts.questionCount} Q pattern`
          : `${spec.totalAttempt} Q pattern`;
        return {
          id: String(y),
          eyebrow: exam === "JEE Advanced" ? "IIT ADVANCED" : "NTA / JEE MAIN",
          topRightLabel:
            liveCount > 0
              ? `${liveCount} LIVE`
              : papersForYear.length > 0
              ? `${papersForYear.length} SOON`
              : "COMING SOON",
          title: String(y),
          subtitle:
            liveCount > 0
              ? `${liveCount} ready · ${countLabel}`
              : papersForYear.length > 0
              ? "Coming soon"
              : "Papers are being updated",
          accentColor: CAROUSEL_COLORS[idx % CAROUSEL_COLORS.length],
        };
      }),
    [exam, yearsList, examManifest]
  );

  const handleLaunch = () => {
    if (!isSelectedAvailable || !selectedShiftOption?.paperIdOverride) return;
    onStartTest({
      exam,
      mode: "mock",
      year,
      shift: selectedShiftOption.code,
      subject,
      timed,
      durationMinutes: Math.min(180, Math.max(1, durationMinutes)),
      numericalLimitPerSubject: patternSpec.numericalLimitPerSubject,
      paperSource: "r2-gated",
      gatedPaperId: selectedShiftOption.paperIdOverride,
      totalPrinted: selectedShiftOption.questionCount,
      toAttempt: selectedShiftOption.toAttempt,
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
          {availableInYearCount === 1 ? "paper" : "papers"} available in {year})
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
          {exam} Mock Paper Setup
        </h2>
      </div>

      <div className="space-y-6">
        {/* 1. Year-Wise Paper Carousel + Date-Wise Shift Picker (driven strictly from /api/manifest) */}
        <div className="glass-panel rounded-[28px] p-5 sm:p-6 space-y-5">
          <DepthCarousel
            items={yearItems}
            selectedId={String(year)}
            onSelect={handleYearChange}
            label="Year-Wise Question Paper"
            reducedMotion={reducedMotion}
          />

          <div className="pt-4 border-t border-black/8 dark:border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
                {exam === "JEE Advanced"
                  ? `Select ${year} Paper`
                  : `Select ${year} Exam Date & Shift`}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#00C4A7]" />
                  <span>Full CBT</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>Muted = Coming soon</span>
              </div>
            </div>

            {!manifestLoaded ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-14 rounded-xl bg-black/6 dark:bg-white/8 animate-pulse"
                  />
                ))}
              </div>
            ) : isManifestEmpty || shiftOptions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.03] p-6 text-center space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[#141414] dark:text-[#F4F3EF]">
                  <Lock className="w-4 h-4 opacity-60" />
                  <span>Coming soon</span>
                </div>
                <p className="text-xs text-[#141414]/65 dark:text-[#F4F3EF]/65">
                  Papers are being updated, please check back soon
                </p>
              </div>
            ) : (
              <ShiftSlotPicker
                slots={shiftOptions}
                selectedCode={shift}
                onSelect={setShift}
                reducedMotion={reducedMotion}
              />
            )}

            {/* Official Pattern & Availability Status Strip */}
            <div className="rounded-2xl p-3.5 bg-black/4 dark:bg-white/5 border border-black/8 dark:border-white/10 flex flex-col gap-2 text-xs">
              <div className="font-semibold text-[#141414] dark:text-[#F4F3EF]">
                {selectedShiftOption?.questionCount
                  ? selectedShiftOption.toAttempt &&
                    selectedShiftOption.toAttempt <
                      selectedShiftOption.questionCount
                    ? `${year} Paper Pattern: ${selectedShiftOption.questionCount} Questions · Attempt ${selectedShiftOption.toAttempt}`
                    : `${year} Paper Pattern: ${selectedShiftOption.questionCount} Questions`
                  : `${year} Exam Pattern: ${patternSpec.label}`}
              </div>
              <div className="font-mono-num text-[11px] text-[#141414]/70 dark:text-[#F4F3EF]/70 flex flex-wrap items-center gap-2">
                {!manifestLoaded ? (
                  <span>Checking paper availability…</span>
                ) : isManifestEmpty ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 shrink-0 text-[#141414]/45 dark:text-[#F4F3EF]/45" />
                    <span>Papers are being updated, please check back soon</span>
                  </span>
                ) : isSelectedAvailable ? (
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#00C4A7]" />
                    <span>
                      Official CBT paper ready ·{" "}
                      {isSelectedFree
                        ? "Free preview paper"
                        : "Included with active paid pass"}
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 shrink-0 text-[#141414]/45 dark:text-[#F4F3EF]/45" />
                    <span>Coming soon — this shift is not available yet.</span>
                  </span>
                )}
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

        {/* 3. Timer Mode & ScrubStepper (1–180 minutes) */}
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
              {isSelectedAvailable
                ? "Ready to Launch · Auto-Scored CBT"
                : "Coming soon"}
            </div>
            <div className="mt-0.5 font-display text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
              {selectedShiftOption
                ? `${exam} · ${year} (${selectedShiftOption.dateLabel} · ${selectedShiftOption.shiftLabel})`
                : `${exam} · ${year}`}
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
