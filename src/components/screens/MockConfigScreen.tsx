import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  FileJson,
  Infinity as InfinityIcon,
  Layers,
  Lock,
  Play,
} from "lucide-react";
import {
  JEE_YEARS,
  buildPaperId,
  getShiftOptionsForExamYear,
} from "../../data/jeeData";
import {
  PublicManifestPaper,
  loadPublicManifest,
  matchManifestPaper,
} from "../../data/gatedPapers";
import {
  fetchPaperManifest,
  getCustomShiftPaper,
  getExamPatternSpec,
  getPaperStatusInfo,
  matchWorkerManifestEntry,
} from "../../data/paperEngine";
import {
  ExamType,
  PaperManifestEntry,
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

function buildExtraWorkerSlot(
  entry: PaperManifestEntry,
  exam: ExamType,
  year: number
): ShiftOption {
  const shiftCode = entry.shift;
  const parts = shiftCode.split("·").map((p) => p.trim());
  const datePart = parts[0] || shiftCode;
  const shiftPart = parts[1] || (exam === "JEE Advanced" ? shiftCode : "Shift");
  const isJan = /\bjan\b/i.test(datePart);
  const isApr = /\bapr\b/i.test(datePart);
  const sessionLabel =
    exam === "JEE Advanced"
      ? /2/.test(shiftCode)
        ? "Afternoon"
        : "Morning"
      : isJan
      ? "Jan Session"
      : isApr
      ? "Apr Session"
      : "R2 Shifts";

  return {
    code: shiftCode,
    paperId: buildPaperId(exam, year, entry.slug),
    dateLabel: exam === "JEE Advanced" ? `May ${year}` : `${datePart} ${year}`,
    sessionLabel,
    shiftLabel: shiftPart,
    slugOverride: entry.slug,
    available: true,
    workerEntry: entry,
  };
}

export const MockConfigScreen: React.FC<MockConfigScreenProps> = ({
  exam,
  onBack,
  onStartTest,
  onOpenImportJson,
  reducedMotion = false,
}) => {
  const [year, setYear] = useState<number>(2025);
  const [manifest, setManifest] = useState<PublicManifestPaper[]>([]);
  const [workerManifest, setWorkerManifest] = useState<PaperManifestEntry[]>([]);
  const [manifestLoaded, setManifestLoaded] = useState(false);
  const didAutoFocusRef = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.allSettled([loadPublicManifest(), fetchPaperManifest()]).then(
      ([gatedRes, workerRes]) => {
        if (!active) return;
        const gatedItems =
          gatedRes.status === "fulfilled" ? gatedRes.value : [];
        const workerItems =
          workerRes.status === "fulfilled" ? workerRes.value : [];
        setManifest(gatedItems);
        setWorkerManifest(workerItems);
        setManifestLoaded(true);

        // Focus the first live gated shift (or first indexed R2 worker shift) on initial load
        if (!didAutoFocusRef.current) {
          didAutoFocusRef.current = true;
          const firstAvail = gatedItems.find((p) => p.exam === exam && p.available);
          if (firstAvail) {
            setYear(firstAvail.year);
            const opts = getShiftOptionsForExamYear(exam, firstAvail.year);
            const matched = opts.find((o) =>
              matchManifestPaper(
                [firstAvail],
                exam,
                firstAvail.year,
                o.code,
                o.dateLabel,
                o.shiftLabel
              )
            );
            if (matched) {
              setShift(matched.code);
            }
          } else {
            const firstWorker = workerItems.find((p) => p.exam === exam);
            if (firstWorker) {
              setYear(firstWorker.year);
              const opts = getShiftOptionsForExamYear(exam, firstWorker.year);
              const matched = opts.find((o) =>
                matchWorkerManifestEntry(
                  [firstWorker],
                  exam,
                  firstWorker.year,
                  o.code,
                  o.dateLabel,
                  o.shiftLabel
                )
              );
              setShift(matched?.code ?? firstWorker.shift);
            }
          }
        }
      }
    );
    return () => {
      active = false;
    };
  }, [exam]);

  const rawShiftOptions = useMemo(
    () => getShiftOptionsForExamYear(exam, year),
    [exam, year]
  );

  const shiftOptions: ShiftOption[] = useMemo(() => {
    const normalizeShiftKey = (val: string) =>
      val.trim().toLowerCase().replace(/\b0+(\d)/g, "$1").replace(/\s+/g, " ");

    const matchedWorkerSlugs = new Set<string>();
    const coveredShiftKeys = new Set<string>();

    const mapped = rawShiftOptions.map((opt) => {
      coveredShiftKeys.add(normalizeShiftKey(opt.code));
      const matchedGated = matchManifestPaper(
        manifest,
        exam,
        year,
        opt.code,
        opt.dateLabel,
        opt.shiftLabel
      );
      const matchedWorker = matchWorkerManifestEntry(
        workerManifest,
        exam,
        year,
        opt.code,
        opt.dateLabel,
        opt.shiftLabel
      );
      if (matchedWorker) {
        matchedWorkerSlugs.add(matchedWorker.slug);
        coveredShiftKeys.add(normalizeShiftKey(matchedWorker.shift));
      }
      const hasCustomImport = Boolean(getCustomShiftPaper(exam, year, opt.code));
      const isGatedReady = Boolean(matchedGated?.available);
      const workerReady = matchedWorker
        ? getPaperStatusInfo(matchedWorker).hasStructuredQuestions &&
          !getPaperStatusInfo(matchedWorker).isKeyMissing
        : false;
      const isAvailable = Boolean(
        isGatedReady || matchedWorker || hasCustomImport
      );
      const slotKind: ShiftOption["slotKind"] = !isAvailable
        ? "coming-soon"
        : isGatedReady || hasCustomImport || workerReady
        ? "cbt"
        : "pdf-omr";

      return {
        ...opt,
        available: isAvailable,
        free: Boolean(matchedGated?.free),
        paperIdOverride: isGatedReady ? matchedGated?.id : undefined,
        workerEntry: matchedWorker ?? undefined,
        hasCustomImport,
        slotKind,
      };
    });

    // Append any extra live Worker R2 shifts for this year not already covered
    // (prevents duplicate cards like `jee-main-2026-s2-apr-02-s1` alongside `02 Apr · Shift 1`)
    // Also check `/api/manifest` so uploaded extra dates automatically flip to `Start CBT Exam`.
    const matchedGatedIds = new Set<string>(
      mapped.map((m) => m.paperIdOverride).filter((id): id is string => Boolean(id))
    );
    const extras: ShiftOption[] = [];
    for (const entry of workerManifest) {
      if (entry.exam !== exam || entry.year !== year) continue;
      const shiftKey = normalizeShiftKey(entry.shift);
      if (matchedWorkerSlugs.has(entry.slug) || coveredShiftKeys.has(shiftKey)) {
        continue;
      }
      matchedWorkerSlugs.add(entry.slug);
      coveredShiftKeys.add(shiftKey);
      const slot = buildExtraWorkerSlot(entry, exam, year);
      const matchedGated = matchManifestPaper(
        manifest,
        exam,
        year,
        slot.code,
        slot.dateLabel,
        slot.shiftLabel
      );
      const isGatedReady = Boolean(matchedGated?.available);
      if (isGatedReady && matchedGated?.id) {
        matchedGatedIds.add(matchedGated.id);
      }
      const hasCustomImport = Boolean(getCustomShiftPaper(exam, year, slot.code));
      const status = getPaperStatusInfo(entry);
      slot.free = Boolean(matchedGated?.free);
      slot.paperIdOverride = isGatedReady ? matchedGated?.id : undefined;
      slot.hasCustomImport = hasCustomImport;
      slot.slotKind =
        isGatedReady ||
        hasCustomImport ||
        (status.hasStructuredQuestions && !status.isKeyMissing)
          ? "cbt"
          : "pdf-omr";
      extras.push(slot);
    }

    // Append any live gated R2 paper in `/api/manifest` whose date isn't in static presets or Worker list
    for (const gated of manifest) {
      if (gated.exam !== exam || gated.year !== year || !gated.available) continue;
      if (matchedGatedIds.has(gated.id)) continue;
      const code =
        exam === "JEE Advanced"
          ? gated.shift
          : `${gated.date} · ${gated.shift}`;
      const shiftKey = normalizeShiftKey(code);
      if (coveredShiftKeys.has(shiftKey)) continue;
      coveredShiftKeys.add(shiftKey);
      matchedGatedIds.add(gated.id);
      const isJan = /\bjan\b/i.test(gated.date);
      const isApr = /\bapr\b/i.test(gated.date);
      extras.push({
        code,
        paperId: buildPaperId(exam, year, code),
        dateLabel:
          exam === "JEE Advanced" ? `May ${year}` : `${gated.date} ${year}`,
        sessionLabel:
          exam === "JEE Advanced"
            ? /2/.test(gated.shift)
              ? "Afternoon"
              : "Morning"
            : isJan
            ? "Jan Session"
            : isApr
            ? "Apr Session"
            : "R2 Shifts",
        shiftLabel: gated.shift,
        available: true,
        free: Boolean(gated.free),
        paperIdOverride: gated.id,
        slotKind: "cbt",
      });
    }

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

    const getSortKey = (opt: ShiftOption): [number, number, number, number] => {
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
    };

    return [...mapped, ...extras].sort((a, b) => {
      const ka = getSortKey(a);
      const kb = getSortKey(b);
      for (let i = 0; i < ka.length; i++) {
        if (ka[i] !== kb[i]) return ka[i] - kb[i];
      }
      return a.code.localeCompare(b.code);
    });
  }, [rawShiftOptions, manifest, workerManifest, exam, year]);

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

  const isSelectedGatedAvailable = Boolean(selectedShiftOption?.paperIdOverride);
  const isSelectedCustomImported = Boolean(selectedShiftOption?.hasCustomImport);
  const selectedWorkerEntry = selectedShiftOption?.workerEntry ?? null;
  const selectedWorkerStatus = useMemo(
    () => (selectedWorkerEntry ? getPaperStatusInfo(selectedWorkerEntry) : null),
    [selectedWorkerEntry]
  );
  const isSelectedAvailable = Boolean(
    isSelectedGatedAvailable || isSelectedCustomImported || selectedWorkerEntry
  );
  const isSelectedFree = Boolean(selectedShiftOption?.free);
  const isSelectedWorkerIncomplete = Boolean(
    !isSelectedGatedAvailable &&
      !isSelectedCustomImported &&
      selectedWorkerStatus &&
      (!selectedWorkerStatus.hasStructuredQuestions ||
        selectedWorkerStatus.isKeyMissing)
  );

  const patternSpec = useMemo(
    () => getExamPatternSpec(exam, year),
    [exam, year]
  );

  const handleYearChange = (newYearStr: string) => {
    const y = Number(newYearStr);
    setYear(y);
    const nextRaw = getShiftOptionsForExamYear(exam, y);
    const firstGated = nextRaw.find(
      (o) =>
        matchManifestPaper(manifest, exam, y, o.code, o.dateLabel, o.shiftLabel)
          ?.available
    );
    if (firstGated) {
      setShift(firstGated.code);
      return;
    }
    const firstWorker = nextRaw.find((o) =>
      matchWorkerManifestEntry(
        workerManifest,
        exam,
        y,
        o.code,
        o.dateLabel,
        o.shiftLabel
      )
    );
    if (firstWorker) {
      setShift(firstWorker.code);
      return;
    }
    const directWorker = workerManifest.find((p) => p.exam === exam && p.year === y);
    setShift(directWorker?.shift ?? nextRaw[0]?.code ?? "Shift 1");
  };

  const yearItems: DepthCarouselItem[] = useMemo(
    () =>
      JEE_YEARS.map((y, idx) => {
        const opts = getShiftOptionsForExamYear(exam, y);
        const gatedAvailCount = opts.filter(
          (o) =>
            matchManifestPaper(manifest, exam, y, o.code, o.dateLabel, o.shiftLabel)
              ?.available
        ).length;
        const workerCount = workerManifest.filter(
          (p) => p.exam === exam && p.year === y
        ).length;
        const liveCount = Math.max(gatedAvailCount, workerCount);
        const spec = getExamPatternSpec(exam, y);
        return {
          id: String(y),
          eyebrow: exam === "JEE Advanced" ? "IIT ADVANCED" : "NTA / JEE MAIN",
          topRightLabel:
            gatedAvailCount > 0
              ? `${gatedAvailCount} LIVE`
              : workerCount > 0
              ? `${workerCount} R2`
              : `${opts.length} ${exam === "JEE Advanced" ? "PAPERS" : "SHIFTS"}`,
          title: String(y),
          subtitle:
            gatedAvailCount > 0
              ? `${gatedAvailCount} ready · ${spec.totalAttempt} Q pattern`
              : workerCount > 0
              ? `${liveCount} R2 indexed · check status`
              : exam === "JEE Advanced"
              ? "Paper 1 & Paper 2 · Coming soon"
              : `${spec.totalAttempt} Attempt · Coming soon`,
          accentColor: CAROUSEL_COLORS[idx % CAROUSEL_COLORS.length],
        };
      }),
    [exam, manifest, workerManifest]
  );

  const handleLaunch = (forceSampleBank = false) => {
    if (!isSelectedAvailable) return;
    if (
      !forceSampleBank &&
      isSelectedGatedAvailable &&
      selectedShiftOption?.paperIdOverride
    ) {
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
      return;
    }

    const useOmrReader =
      !forceSampleBank &&
      !isSelectedCustomImported &&
      isSelectedWorkerIncomplete &&
      Boolean(selectedWorkerEntry);

    onStartTest({
      exam,
      mode: "mock",
      year,
      shift,
      subject,
      timed,
      durationMinutes: Math.min(180, Math.max(1, durationMinutes)),
      numericalLimitPerSubject: patternSpec.numericalLimitPerSubject,
      paperMode: isSelectedCustomImported
        ? "structured"
        : selectedWorkerEntry?.mode ?? null,
      keyStatus: isSelectedCustomImported
        ? "verified"
        : selectedWorkerEntry?.keyStatus ?? "missing",
      paperNotice: isSelectedCustomImported
        ? undefined
        : selectedWorkerStatus?.summaryNotice,
      omrMode: useOmrReader,
      workerSlug: selectedWorkerEntry?.slug,
      workerMetaKey: selectedWorkerEntry?.metaKey,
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
          {availableInYearCount === 1 ? "paper" : "papers"} indexed in {year})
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
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#00C4A7]" />
                  <span>Full CBT</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#FFC21A]" />
                  <span>PDF + OMR</span>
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
            <div className="rounded-2xl p-3.5 bg-black/4 dark:bg-white/5 border border-black/8 dark:border-white/10 flex flex-col gap-2 text-xs">
              <div className="font-semibold text-[#141414] dark:text-[#F4F3EF]">
                {year} Exam Pattern: {patternSpec.label}
              </div>
              <div className="font-mono-num text-[11px] text-[#141414]/70 dark:text-[#F4F3EF]/70 flex flex-wrap items-center gap-2">
                {!manifestLoaded ? (
                  <span>Checking paper availability…</span>
                ) : isSelectedGatedAvailable ? (
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#00C4A7]" />
                    <span>
                      Official R2 CBT paper ready ·{" "}
                      {isSelectedFree
                        ? "Free preview paper"
                        : "Included with active paid pass"}
                    </span>
                  </span>
                ) : isSelectedCustomImported ? (
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#00C4A7]" />
                    <span>Verified custom JSON imported locally · Ready to auto-score</span>
                  </span>
                ) : selectedWorkerEntry && selectedWorkerStatus ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-[#141414] dark:text-[#F4F3EF]">
                      {selectedWorkerStatus.hasStructuredQuestions &&
                      !selectedWorkerStatus.isKeyMissing ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#00C4A7]" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#FFC21A]" />
                      )}
                      <span>
                        {!selectedWorkerStatus.hasStructuredQuestions
                          ? selectedWorkerEntry.mode === "image_only"
                            ? "Image/Page Mode"
                            : selectedWorkerEntry.mode === "text_no_q"
                            ? "PDF/Page Mode · No Parsed Q"
                            : selectedWorkerStatus.modeLabel
                          : selectedWorkerStatus.modeLabel}
                      </span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        selectedWorkerStatus.isKeyVerified
                          ? "bg-[#00C4A7]/18 text-[#00C4A7]"
                          : selectedWorkerStatus.isKeyMissing
                          ? "bg-[#FF2A1F]/15 text-[#FF2A1F]"
                          : "bg-[#2E8BFF]/15 text-[#2E8BFF]"
                      }`}
                    >
                      {selectedWorkerStatus.isKeyMissing
                        ? "Answer Key Pending"
                        : selectedWorkerStatus.keyLabel}
                    </span>
                    <span className="opacity-70">
                      {selectedWorkerEntry.questionCount > 0
                        ? `${selectedWorkerEntry.questionCount} ${
                            selectedWorkerStatus.hasStructuredQuestions
                              ? "Q"
                              : "pages"
                          } indexed`
                        : "R2 metadata indexed"}
                    </span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 shrink-0 text-[#141414]/45 dark:text-[#F4F3EF]/45" />
                    <span>Coming soon — this shift has not been uploaded yet.</span>
                  </span>
                )}
              </div>
              {manifestLoaded &&
                !isSelectedGatedAvailable &&
                !isSelectedCustomImported &&
                selectedWorkerStatus && (
                  <p className="text-[11px] leading-relaxed text-[#141414]/65 dark:text-[#F4F3EF]/65">
                    {selectedWorkerStatus.summaryNotice}
                  </p>
                )}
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

        {/* Summary & Launch CBT / Reader+OMR Exam */}
        <div className="glass-panel-strong rounded-[26px] p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
                {isSelectedGatedAvailable || isSelectedCustomImported
                  ? "Ready to Launch · Auto-Scored CBT"
                  : isSelectedWorkerIncomplete
                  ? "Reader & OMR Logging Mode (Not Auto-Scored)"
                  : isSelectedAvailable
                  ? "Ready to Launch"
                  : "Paper Coming Soon"}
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
              onClick={() => handleLaunch(false)}
              whileHover={
                reducedMotion || !isSelectedAvailable ? undefined : { scale: 1.02 }
              }
              whileTap={
                reducedMotion || !isSelectedAvailable ? undefined : { scale: 0.96 }
              }
              transition={PIECE_MOTION.tight}
              className={`px-6 py-3.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition whitespace-nowrap shrink-0 ${
                isSelectedAvailable
                  ? isSelectedWorkerIncomplete
                    ? "bg-[#FFC21A] text-[#141414] shadow-[0_10px_28px_rgba(255,194,26,0.28)] hover:brightness-105 cursor-pointer"
                    : "bg-[#2E8BFF] text-white shadow-[0_10px_28px_rgba(46,139,255,0.35)] hover:brightness-105 cursor-pointer"
                  : "bg-black/10 dark:bg-white/10 text-[#141414]/45 dark:text-[#F4F3EF]/40 cursor-not-allowed"
              }`}
            >
              {isSelectedAvailable ? (
                isSelectedWorkerIncomplete ? (
                  <>
                    <BookOpen className="w-4 h-4" />
                    <span>Open Reader & OMR Mock</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>Start CBT Exam</span>
                  </>
                )
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Coming soon</span>
                </>
              )}
            </motion.button>
          </div>

          {isSelectedWorkerIncomplete && (
            <div className="pt-3 border-t border-black/8 dark:border-white/10 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleLaunch(true)}
                className="h-9 px-3.5 rounded-xl glass-panel text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#00C4A7]/50 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#00C4A7]" />
                <span>Use Sample Bank Instead</span>
              </button>
              {onOpenImportJson && (
                <button
                  type="button"
                  onClick={() => onOpenImportJson(exam, year, shift)}
                  className="h-9 px-3.5 rounded-xl glass-panel text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#2E8BFF]/50 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5 text-[#2E8BFF]" />
                  <span>Import Verified JSON</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
};
