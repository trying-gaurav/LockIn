import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileScan,
  Infinity as InfinityIcon,
  Lock,
  Play,
  RotateCcw,
} from "lucide-react";
import { JEE_YEARS, buildPaperId } from "../../data/jeeData";
import {
  PublicManifestPaper,
  getCachedPublicManifest,
  loadPublicManifest,
  prefetchGatedPaperPart,
} from "../../data/gatedPapers";
import {
  AdvIndexPaper,
  getAdvAnswerKeyCount,
  getCachedAdvIndex,
  hasAdvAnswerKey,
  loadAdvIndex,
} from "../../data/advR2Papers";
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
import {
  MockConfigMode,
  PersistedMockConfigState,
  hydrateMockConfigState,
  syncMockConfigUrl,
  writePersistedMockConfig,
} from "../../lib/mockConfigPersistence";

interface MockConfigScreenProps {
  exam: ExamType;
  onSelectExam?: (exam: ExamType) => void;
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
    return /2/.test(shift) ? "Paper 2" : "Paper 1";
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

function advPaperToSlot(paper: AdvIndexPaper): ShiftOption {
  const hasKey = hasAdvAnswerKey(paper);
  const keyCount = getAdvAnswerKeyCount(paper);
  const shiftLabel = `Paper ${paper.paperNumber}`;
  const slotKind =
    paper.mode === "full_page_scan"
      ? "adv-scan"
      : hasKey
      ? "cbt"
      : "adv-practice";
  return {
    code: `${paper.year} · ${shiftLabel}`,
    paperId: `adv/${paper.paper}`,
    dateLabel: `${paper.year} · ${shiftLabel}`,
    sessionLabel:
      paper.mode === "full_page_scan"
        ? hasKey
          ? "Full Page Scans · Auto-Graded OMR"
          : "Full Page Scans (Practice)"
        : hasKey
        ? paper.with_ans < paper.count
          ? "Cropped CBT · Partial Answer Key"
          : "Cropped CBT · Answer Key Ready"
        : "Cropped Questions (Key Pending)",
    shiftLabel:
      paper.mode === "full_page_scan"
        ? `${paper.count} pages`
        : `${paper.count} Qs`,
    available: true,
    free: false,
    slotKind,
    questionCount: paper.count,
    toAttempt: paper.count,
    advPaperKey: paper.paper,
    advMode: paper.mode,
    withAns: paper.with_ans,
    answerKeyCount: keyCount,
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

function buildAdvYearShiftOptions(
  advPapers: AdvIndexPaper[],
  year: number
): ShiftOption[] {
  return advPapers
    .filter((p) => p.year === year)
    .sort((a, b) => a.paperNumber - b.paperNumber)
    .map(advPaperToSlot);
}

export const MockConfigScreen: React.FC<MockConfigScreenProps> = ({
  exam,
  onSelectExam,
  onBack,
  onStartTest,
  reducedMotion = false,
}) => {
  const isAdv = exam === "JEE Advanced";

  // JEE Main (/api/manifest) — hydrate instantly from RAM cache when returning
  const [manifest, setManifest] = useState<PublicManifestPaper[]>(
    () => getCachedPublicManifest() ?? []
  );
  const [manifestLoaded, setManifestLoaded] = useState<boolean>(
    () => Boolean(getCachedPublicManifest()?.length)
  );

  // JEE Advanced (public R2 adv_index.json) — hydrate instantly from RAM cache
  const [advPapers, setAdvPapers] = useState<AdvIndexPaper[]>(
    () => getCachedAdvIndex() ?? []
  );
  const [advLoaded, setAdvLoaded] = useState<boolean>(
    () => Boolean(getCachedAdvIndex()?.length)
  );
  const [advError, setAdvError] = useState<string | null>(null);

  const initialHydrated = useMemo(
    () => hydrateMockConfigState(exam, true),
    // Run only once on mount for synchronous initial state hydration
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [year, setYear] = useState<number>(initialHydrated.state.year);
  const [shift, setShift] = useState<string>(initialHydrated.state.shift);
  const [subject, setSubject] = useState<SubjectFilter>(
    initialHydrated.state.subject
  );
  const [timed, setTimed] = useState<boolean>(initialHydrated.state.timed);
  const [durationMinutes, setDurationMinutes] = useState<number>(
    initialHydrated.state.durationMinutes
  );

  const didAutoFocusRef = useRef<boolean>(initialHydrated.hasExplicitYear);
  const hasExplicitShiftRef = useRef<boolean>(initialHydrated.hasExplicitShift);
  const mountedExamRef = useRef<ExamType>(exam);

  // When exam changes after mount (tab toggle or popstate), restore that exam's saved state
  useEffect(() => {
    if (mountedExamRef.current === exam) return;
    mountedExamRef.current = exam;
    const restored = hydrateMockConfigState(exam, true);
    didAutoFocusRef.current = restored.hasExplicitYear;
    hasExplicitShiftRef.current = restored.hasExplicitShift;
    setYear(restored.state.year);
    setShift(restored.state.shift);
    setSubject(restored.state.subject);
    setTimed(restored.state.timed);
    setDurationMinutes(restored.state.durationMinutes);
  }, [exam]);

  // Re-hydrate on browser Back/Forward (popstate) or bfcache restore (pageshow)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const rehydrateFromHistory = () => {
      const hashBase = (window.location.hash || "").split("?")[0];
      if (hashBase !== "#mock-config") return;
      const restored = hydrateMockConfigState(mountedExamRef.current, true);
      if (restored.source === "default") return;
      didAutoFocusRef.current = restored.hasExplicitYear;
      hasExplicitShiftRef.current = restored.hasExplicitShift;
      setYear(restored.state.year);
      if (restored.state.shift) setShift(restored.state.shift);
      setSubject(restored.state.subject);
      setTimed(restored.state.timed);
      setDurationMinutes(restored.state.durationMinutes);
    };
    window.addEventListener("popstate", rehydrateFromHistory);
    window.addEventListener("pageshow", rehydrateFromHistory);
    return () => {
      window.removeEventListener("popstate", rehydrateFromHistory);
      window.removeEventListener("pageshow", rehydrateFromHistory);
    };
  }, []);

  const fetchAdvPapers = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh || !getCachedAdvIndex()?.length) {
        setAdvLoaded(false);
      }
      setAdvError(null);
      try {
        const list = await loadAdvIndex(forceRefresh);
        setAdvPapers(list);
        setAdvLoaded(true);
        if (!didAutoFocusRef.current) {
          didAutoFocusRef.current = true;
          const firstWithKey =
            list.find((p) => p.mode === "cropped" && hasAdvAnswerKey(p)) ??
            list.find((p) => p.mode === "cropped") ??
            list.find((p) => hasAdvAnswerKey(p)) ??
            list[0];
          if (firstWithKey) {
            setYear(firstWithKey.year);
            setShift(advPaperToSlot(firstWithKey).code);
            hasExplicitShiftRef.current = true;
          }
        }
      } catch (err) {
        setAdvPapers([]);
        setAdvError(
          err instanceof Error
            ? err.message
            : "Could not load JEE Advanced papers."
        );
        setAdvLoaded(true);
      }
    },
    []
  );

  useEffect(() => {
    if (isAdv) {
      void fetchAdvPapers(false);
      return;
    }

    let active = true;
    if (!getCachedPublicManifest()?.length) {
      setManifestLoaded(false);
    }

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
            hasExplicitShiftRef.current = true;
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
  }, [exam, isAdv, fetchAdvPapers]);

  const examManifest = useMemo(
    () => manifest.filter((p) => p.exam === exam),
    [manifest, exam]
  );

  const isDataLoaded = isAdv ? advLoaded : manifestLoaded;
  const isDataEmpty = isAdv
    ? advLoaded && advPapers.length === 0
    : manifestLoaded && examManifest.length === 0;

  const preferredYear = useMemo<number>(() => {
    if (isAdv) {
      const firstKeyed = advPapers.find(
        (p) => p.mode === "cropped" && hasAdvAnswerKey(p)
      );
      if (firstKeyed) return firstKeyed.year;
      const firstCropped = advPapers.find((p) => p.mode === "cropped");
      if (firstCropped) return firstCropped.year;
      const firstAnyKey = advPapers.find((p) => hasAdvAnswerKey(p));
      if (firstAnyKey) return firstAnyKey.year;
      if (advPapers.length > 0) return advPapers[0].year;
      return 2026;
    }
    const firstAvail = examManifest.find((p) => p.available);
    if (firstAvail) return firstAvail.year;
    if (examManifest.length > 0) return examManifest[0].year;
    return 2026;
  }, [isAdv, advPapers, examManifest]);

  const yearsList = useMemo<number[]>(() => {
    if (isAdv) {
      const distinct = Array.from(new Set(advPapers.map((p) => p.year))).sort(
        (a, b) => b - a
      );
      return distinct.length > 0 ? distinct : JEE_YEARS;
    }
    const distinct = Array.from(new Set(examManifest.map((p) => p.year))).sort(
      (a, b) => b - a
    );
    if (distinct.length === 0) {
      return JEE_YEARS;
    }
    if (!distinct.includes(2026)) {
      return [2026, ...distinct];
    }
    return distinct;
  }, [isAdv, advPapers, examManifest]);

  useEffect(() => {
    // Do not clamp hydrated year before manifest/index data finishes loading
    if (!isDataLoaded) return;
    if (!yearsList.includes(year)) {
      setYear(yearsList.includes(preferredYear) ? preferredYear : yearsList[0]);
    }
  }, [isDataLoaded, yearsList, year, preferredYear]);

  const shiftOptions: ShiftOption[] = useMemo(
    () =>
      isAdv
        ? buildAdvYearShiftOptions(advPapers, year)
        : buildYearShiftOptions(examManifest, exam, year),
    [isAdv, advPapers, examManifest, exam, year]
  );

  useEffect(() => {
    // Do not overwrite hydrated shift/paper before manifest/index data finishes loading
    if (!isDataLoaded) return;
    if (shiftOptions.length === 0) {
      if (shift !== "") setShift("");
      return;
    }
    const matched = shiftOptions.find(
      (o) =>
        o.code === shift ||
        (shift !== "" &&
          (o.paperIdOverride === shift || o.advPaperKey === shift))
    );
    if (matched) {
      if (matched.code !== shift) setShift(matched.code);
      return;
    }
    const firstAvail = shiftOptions.find((o) => o.available);
    setShift(firstAvail?.code ?? shiftOptions[0].code);
  }, [isDataLoaded, shiftOptions, shift]);

  const selectedShiftOption = useMemo(
    () => shiftOptions.find((o) => o.code === shift) ?? shiftOptions[0] ?? null,
    [shiftOptions, shift]
  );

  const selectedAdvPaper = useMemo(
    () =>
      isAdv && selectedShiftOption?.advPaperKey
        ? advPapers.find((p) => p.paper === selectedShiftOption.advPaperKey) ??
          null
        : null,
    [isAdv, selectedShiftOption, advPapers]
  );

  const isSelectedAdvScan = Boolean(
    isAdv && selectedAdvPaper?.mode === "full_page_scan"
  );
  const selectedAdvHasKey = Boolean(
    isAdv && selectedAdvPaper && hasAdvAnswerKey(selectedAdvPaper)
  );
  const selectedAdvKeyCount =
    isAdv && selectedAdvPaper ? getAdvAnswerKeyCount(selectedAdvPaper) : 0;
  const selectedAdvTotalKeyEntries =
    isAdv && selectedAdvPaper?.question_answer_keys
      ? Object.keys(selectedAdvPaper.question_answer_keys).length
      : 0;
  const isSelectedAdvPractice = Boolean(
    isAdv && selectedAdvPaper && !selectedAdvHasKey
  );
  const isSelectedAvailable = isAdv
    ? Boolean(selectedAdvPaper)
    : Boolean(
        selectedShiftOption?.available && selectedShiftOption?.paperIdOverride
      );
  const isSelectedFree = Boolean(selectedShiftOption?.free);

  // Warm RAM cache silently when a free paper shift is selected so Start CBT opens instantly
  const triggerFreePrefetch = useCallback(() => {
    if (isAdv || !isSelectedAvailable || !isSelectedFree) return;
    const paperId = selectedShiftOption?.paperIdOverride;
    if (!paperId) return;
    prefetchGatedPaperPart(paperId, "meta");
    const firstPart: "phy" | "chem" | "math" =
      subject === "Chemistry" ? "chem" : subject === "Mathematics" ? "math" : "phy";
    prefetchGatedPaperPart(paperId, firstPart);
  }, [isAdv, isSelectedAvailable, isSelectedFree, selectedShiftOption?.paperIdOverride, subject]);

  useEffect(() => {
    if (isAdv || !isSelectedAvailable || !isSelectedFree) return;
    const timer = window.setTimeout(triggerFreePrefetch, 200);
    return () => window.clearTimeout(timer);
  }, [isAdv, isSelectedAvailable, isSelectedFree, triggerFreePrefetch]);

  const patternSpec = useMemo(
    () => getExamPatternSpec(exam, year),
    [exam, year]
  );

  const currentMode: MockConfigMode = isSelectedAdvScan
    ? "scan"
    : isSelectedAdvPractice
    ? "practice"
    : "cbt";

  const currentCardIndex = useMemo(() => {
    const idx = yearsList.indexOf(year);
    return idx >= 0 ? idx : 0;
  }, [yearsList, year]);

  // Persist selection continuously to sessionStorage + URL query params (never cleared on unmount)
  useEffect(() => {
    if (!isDataLoaded && !hasExplicitShiftRef.current && !didAutoFocusRef.current) {
      return;
    }
    const payload: PersistedMockConfigState = {
      exam,
      year,
      shift,
      paper: shift,
      mode: currentMode,
      subject,
      timed,
      durationMinutes,
      cardIndex: currentCardIndex,
      updatedAt: Date.now(),
    };
    writePersistedMockConfig(payload);
    syncMockConfigUrl(payload);
  }, [
    isDataLoaded,
    exam,
    year,
    shift,
    currentMode,
    subject,
    timed,
    durationMinutes,
    currentCardIndex,
  ]);

  const handleYearChange = (newYearStr: string) => {
    const y = Number(newYearStr);
    if (!Number.isFinite(y)) return;
    didAutoFocusRef.current = true;
    hasExplicitShiftRef.current = true;
    setYear(y);
    const nextSlots = isAdv
      ? buildAdvYearShiftOptions(advPapers, y)
      : buildYearShiftOptions(examManifest, exam, y);
    const firstAvail = nextSlots.find((o) => o.available);
    setShift(firstAvail?.code ?? nextSlots[0]?.code ?? "");
  };

  const yearItems: DepthCarouselItem[] = useMemo(
    () =>
      yearsList.map((y, idx) => {
        if (isAdv) {
          const papersForYear = advPapers.filter((p) => p.year === y);
          const hasAnyKey = papersForYear.some((p) => hasAdvAnswerKey(p));
          const hasScan = papersForYear.some(
            (p) => p.mode === "full_page_scan"
          );
          const hasCropped = papersForYear.some((p) => p.mode === "cropped");
          const modeSummary =
            hasCropped && hasScan
              ? "Cropped + Scan"
              : hasScan
              ? "Full Page Scan"
              : hasCropped
              ? "Cropped"
              : "No papers";
          return {
            id: String(y),
            eyebrow: "IIT ADVANCED · R2",
            topRightLabel: hasAnyKey
              ? "KEY READY"
              : papersForYear.length > 0
              ? "KEY PENDING"
              : "SOON",
            title: String(y),
            subtitle:
              papersForYear.length > 0
                ? `${papersForYear.length} papers · ${modeSummary}`
                : "Coming soon",
            accentColor: CAROUSEL_COLORS[idx % CAROUSEL_COLORS.length],
          };
        }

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
          eyebrow: "NTA / JEE MAIN",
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
    [isAdv, advPapers, exam, yearsList, examManifest]
  );

  const handleLaunch = () => {
    const snapshot: PersistedMockConfigState = {
      exam,
      year,
      shift:
        isAdv && selectedAdvPaper
          ? advPaperToSlot(selectedAdvPaper).code
          : selectedShiftOption?.code ?? shift,
      paper:
        isAdv && selectedAdvPaper
          ? advPaperToSlot(selectedAdvPaper).code
          : selectedShiftOption?.code ?? shift,
      mode: currentMode,
      subject: isSelectedAdvScan ? "All" : subject,
      timed: isSelectedAdvScan ? false : timed,
      durationMinutes: Math.min(180, Math.max(1, durationMinutes)),
      cardIndex: currentCardIndex,
      updatedAt: Date.now(),
    };
    writePersistedMockConfig(snapshot);
    syncMockConfigUrl(snapshot);

    if (isAdv && selectedAdvPaper) {
      const hasKey = hasAdvAnswerKey(selectedAdvPaper);
      const isScan = selectedAdvPaper.mode === "full_page_scan";
      onStartTest({
        exam: "JEE Advanced",
        mode: "mock",
        year: selectedAdvPaper.year,
        shift: `Paper ${selectedAdvPaper.paperNumber}`,
        subject: isScan ? "All" : subject,
        timed: isScan ? false : timed,
        durationMinutes: Math.min(180, Math.max(1, durationMinutes)),
        paperSource: "r2-adv-public",
        advPaperKey: selectedAdvPaper.paper,
        advMode: selectedAdvPaper.mode,
        advWithAns: selectedAdvPaper.with_ans,
        advAnswerKeyCount: getAdvAnswerKeyCount(selectedAdvPaper),
        practiceOnly: isScan || !hasKey,
        totalPrinted: selectedAdvPaper.count,
        toAttempt: selectedAdvPaper.count,
        keyStatus: hasKey ? "verified" : "missing",
        paperNotice: !hasKey
          ? "Key pending — Practice Mode enabled. Auto-grading and scoring are disabled until the official answer key is added."
          : undefined,
      });
      return;
    }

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
      gatedPaperFree: isSelectedFree,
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
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <MagneticBackButton
          label="Back to Mock Exams"
          onClick={onBack}
          reducedMotion={reducedMotion}
        />

        {onSelectExam && (
          <div className="inline-flex p-1 rounded-xl bg-black/6 dark:bg-white/8">
            {(["JEE Main", "JEE Advanced"] as ExamType[]).map((opt) => {
              const active = exam === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onSelectExam(opt)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? "bg-white dark:bg-[#121214] text-[#141414] dark:text-[#F4F3EF] shadow-sm"
                      : "text-[#141414]/65 dark:text-[#F4F3EF]/65 hover:text-[#141414] dark:hover:text-[#F4F3EF]"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="mb-7">
        <p className="text-xs font-semibold tracking-wider text-[#2E8BFF] mb-1.5">
          Year-Wise Question Paper ·{" "}
          {isAdv ? "2010–2026 Archive" : "Date-Wise Shifts"} (
          {availableInYearCount}{" "}
          {availableInYearCount === 1 ? "paper" : "papers"} available in {year})
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
          {exam} Mock Paper Setup
        </h2>
      </div>

      <div className="space-y-6">
        {/* 1. Year-Wise Paper Carousel + Shift/Paper Picker */}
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
                {isAdv
                  ? `Select ${year} Paper`
                  : `Select ${year} Exam Date & Shift`}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#00C4A7]" />
                  <span>{isAdv ? "Key Ready (CBT / Scan)" : "Full CBT (Auto-Graded)"}</span>
                </span>
                {isAdv && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#FFC21A]" />
                      <span>Key pending (Practice)</span>
                    </span>
                  </>
                )}
                {!isAdv && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Muted = Coming soon</span>
                  </>
                )}
              </div>
            </div>

            {!isDataLoaded ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-14 rounded-xl bg-black/6 dark:bg-white/8 animate-pulse"
                  />
                ))}
              </div>
            ) : isAdv && advError ? (
              <div className="rounded-2xl border border-[#FF2A1F]/35 bg-[#FF2A1F]/[0.06] p-6 text-center space-y-2.5">
                <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[#FF2A1F]">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Failed to load JEE Advanced papers</span>
                </div>
                <p className="text-xs text-[#141414]/70 dark:text-[#F4F3EF]/70">
                  {advError}
                </p>
                <button
                  type="button"
                  onClick={() => void fetchAdvPapers(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            ) : isDataEmpty || shiftOptions.length === 0 ? (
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
              <div className="font-semibold text-[#141414] dark:text-[#F4F3EF] flex flex-wrap items-center gap-2">
                <span>
                  {isAdv && selectedAdvPaper
                    ? selectedAdvPaper.mode === "full_page_scan"
                      ? `${year} Paper ${selectedAdvPaper.paperNumber}: ${selectedAdvPaper.count} scanned pages`
                      : `${year} Paper ${selectedAdvPaper.paperNumber}: ${selectedAdvPaper.count} cropped questions`
                    : selectedShiftOption?.questionCount
                    ? selectedShiftOption.toAttempt &&
                      selectedShiftOption.toAttempt <
                        selectedShiftOption.questionCount
                      ? `${year} Paper Pattern: ${selectedShiftOption.questionCount} Questions · Attempt ${selectedShiftOption.toAttempt}`
                      : `${year} Paper Pattern: ${selectedShiftOption.questionCount} Questions`
                    : `${year} Exam Pattern: ${patternSpec.label}`}
                </span>
                {isAdv && selectedAdvPaper && (
                  <>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#2E8BFF]/15 text-[#2E8BFF]">
                      {selectedAdvPaper.mode === "full_page_scan"
                        ? "full_page_scan"
                        : "cropped"}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                        selectedAdvHasKey
                          ? "bg-[#00C4A7]/18 text-[#00A88F] dark:text-[#00C4A7]"
                          : "bg-[#FFC21A]/20 text-[#9A6B00] dark:text-[#FFC21A]"
                      }`}
                    >
                      {selectedAdvHasKey
                        ? selectedAdvPaper.mode === "full_page_scan"
                          ? selectedAdvTotalKeyEntries > selectedAdvKeyCount
                            ? `Auto-grade OMR (${selectedAdvKeyCount}/${selectedAdvTotalKeyEntries} keys)`
                            : `Auto-grade OMR (${selectedAdvKeyCount} keys)`
                          : selectedAdvPaper.with_ans < selectedAdvPaper.count
                          ? `Partial key (${selectedAdvPaper.with_ans}/${selectedAdvPaper.count})`
                          : `Key ready (${selectedAdvPaper.with_ans}/${selectedAdvPaper.count})`
                        : "Key pending"}
                    </span>
                  </>
                )}
              </div>
              <div className="font-mono-num text-[11px] text-[#141414]/70 dark:text-[#F4F3EF]/70 flex flex-wrap items-center gap-2">
                {!isDataLoaded ? (
                  <span>Checking paper availability…</span>
                ) : isAdv && advError ? (
                  <span>Retry loading the index above.</span>
                ) : isAdv && selectedAdvPaper ? (
                  selectedAdvHasKey ? (
                    selectedAdvPaper.mode === "full_page_scan" ? (
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#00C4A7]" />
                        <span>
                          Scan booklet + instant OMR auto-grading ready ({selectedAdvKeyCount} official keys loaded)
                        </span>
                      </span>
                    ) : selectedAdvPaper.with_ans < selectedAdvPaper.count ? (
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#00C4A7]" />
                        <span>
                          CBT mode · Auto-grades {selectedAdvPaper.with_ans}/{selectedAdvPaper.count} keyed questions (unkeyed items skipped without penalty)
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#00C4A7]" />
                        <span>
                          Full CBT mode · Auto-grading enabled with official answer key
                        </span>
                      </span>
                    )
                  ) : selectedAdvPaper.mode === "full_page_scan" ? (
                    <span className="inline-flex items-center gap-1.5">
                      <FileScan className="w-3.5 h-3.5 shrink-0 text-[#FFC21A]" />
                      <span>
                        Practice Mode (Page-wise scan viewer) · Auto-grade disabled (Key pending)
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#FFC21A]" />
                      <span>
                        Practice Mode (Question-by-question CBT) · Auto-grade disabled (Key pending)
                      </span>
                    </span>
                  )
                ) : isDataEmpty ? (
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

        {/* 2. Subject Filter (hidden for full_page_scan booklets) */}
        {!isSelectedAdvScan && (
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
        )}

        {/* 3. Timer Mode & ScrubStepper (hidden for full_page_scan booklets) */}
        {!isSelectedAdvScan && (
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
        )}

        {/* Summary & Launch */}
        <div className="glass-panel-strong rounded-[26px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
              {!isSelectedAvailable
                ? "Coming soon"
                : isSelectedAdvScan
                ? selectedAdvHasKey
                  ? "Ready · Full Page Scan + Auto-Graded OMR"
                  : "Ready · Full Page Scan Viewer (Practice Mode · Key pending)"
                : isSelectedAdvPractice
                ? "Ready · Practice Mode CBT (Key pending)"
                : selectedAdvPaper &&
                  selectedAdvPaper.mode === "cropped" &&
                  selectedAdvPaper.with_ans < selectedAdvPaper.count
                ? `Ready · CBT (${selectedAdvPaper.with_ans}/${selectedAdvPaper.count} keys graded)`
                : "Ready to Launch · Auto-Scored CBT"}
            </div>
            <div className="mt-0.5 font-display text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
              {selectedShiftOption
                ? `${exam} · ${year} (${selectedShiftOption.dateLabel} · ${selectedShiftOption.shiftLabel})`
                : `${exam} · ${year}`}
            </div>
            <div className="mt-0.5 text-xs text-[#141414]/65 dark:text-[#F4F3EF]/65 font-mono-num">
              {isSelectedAdvScan
                ? selectedAdvHasKey
                  ? `Page-wise scan booklet · ${selectedAdvPaper?.count ?? 0} pages · ${selectedAdvKeyCount} Q keys`
                  : `Page-wise scan booklet · ${selectedAdvPaper?.count ?? 0} pages`
                : `${
                    subject === "All" ? "Physics + Chemistry + Maths" : subject
                  } · ${
                    timed ? `${durationMinutes} min countdown` : "Untimed practice"
                  }`}
            </div>
          </div>

          <motion.button
            type="button"
            disabled={!isSelectedAvailable}
            onClick={handleLaunch}
            onMouseEnter={triggerFreePrefetch}
            onFocus={triggerFreePrefetch}
            whileHover={
              reducedMotion || !isSelectedAvailable ? undefined : { scale: 1.02 }
            }
            whileTap={
              reducedMotion || !isSelectedAvailable ? undefined : { scale: 0.96 }
            }
            transition={PIECE_MOTION.tight}
            className={`px-6 py-3.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition whitespace-nowrap shrink-0 ${
              isSelectedAvailable
                ? (isSelectedAdvScan && !selectedAdvHasKey) || isSelectedAdvPractice
                  ? "bg-[#FFC21A] text-[#141414] shadow-[0_10px_28px_rgba(255,194,26,0.32)] hover:brightness-105 cursor-pointer"
                  : "bg-[#2E8BFF] text-white shadow-[0_10px_28px_rgba(46,139,255,0.35)] hover:brightness-105 cursor-pointer"
                : "bg-black/10 dark:bg-white/10 text-[#141414]/45 dark:text-[#F4F3EF]/40 cursor-not-allowed"
            }`}
          >
            {isSelectedAvailable ? (
              isSelectedAdvScan ? (
                <>
                  <FileScan className="w-4 h-4" />
                  <span>Open Scan Viewer</span>
                </>
              ) : isSelectedAdvPractice ? (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start Practice Mode</span>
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
      </div>
    </motion.section>
  );
};
