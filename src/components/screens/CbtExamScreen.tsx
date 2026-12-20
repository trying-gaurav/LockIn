import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  Flag,
  Grid,
  Infinity as InfinityIcon,
  Lightbulb,
  Send,
  X,
} from "lucide-react";
import {
  JeeQuestion,
  PaletteStatus,
  QuestionResponse,
  SubjectName,
  TestConfig,
} from "../../data/jeeTypes";
import { FlipCard } from "../swiftpieces/FlipCard";
import { PIECE_MOTION } from "../swiftpieces/motion";
import {
  ProtectedQuestionImage,
  clearProtectedImageCache,
  isProtectedApiImageUrl,
  prefetchProtectedImages,
} from "../ProtectedQuestionImage";
import {
  GatedAuthHeadersInput,
  GatedPaperMeta,
  GatedQuestionPublic,
  isImageOptionValue,
} from "../../data/gatedPapers";

interface CbtExamScreenProps {
  config: TestConfig;
  questions: JeeQuestion[];
  bookmarkedIds: string[];
  onToggleBookmark: (questionId: string) => void;
  onSubmitTest: (
    responses: Record<string, QuestionResponse>,
    timeSpentSeconds: number
  ) => void;
  onExit: () => void;
  reducedMotion?: boolean;
  gatedMeta?: GatedPaperMeta | null;
  gatedQuestions?: GatedQuestionPublic[];
  gatedLoadingPhy?: boolean;
  gatedLoadingSubjects?: SubjectName[];
  gatedError?: string | null;
  userWatermark?: string;
  isSubmittingGated?: boolean;
  getAuthHeaders?: () => Promise<GatedAuthHeadersInput>;
}

function formatClock(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(
      2,
      "0"
    )}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getPaletteStatus(resp?: QuestionResponse): PaletteStatus {
  if (!resp || !resp.visited) return "not-visited";
  const hasAnswer =
    resp.selectedIndices.length > 0 || resp.numericValue.trim().length > 0;
  if (hasAnswer && resp.markedForReview) return "answered-marked";
  if (resp.markedForReview) return "marked";
  if (hasAnswer) return "answered";
  return "not-answered";
}

export const CbtExamScreen: React.FC<CbtExamScreenProps> = ({
  config,
  questions,
  bookmarkedIds,
  onToggleBookmark,
  onSubmitTest,
  onExit,
  reducedMotion = false,
  gatedMeta = null,
  gatedQuestions = [],
  gatedLoadingPhy = false,
  gatedLoadingSubjects = [],
  gatedError = null,
  userWatermark = "",
  isSubmittingGated = false,
  getAuthHeaders,
}) => {
  const isGatedMode = config.paperSource === "r2-gated";

  // Map gated public questions into uniform JeeQuestion view objects in memory only
  const safeQuestions = useMemo<JeeQuestion[]>(() => {
    if (isGatedMode) {
      return (Array.isArray(gatedQuestions) ? gatedQuestions : []).map((gq) => {
        const rawSec = String(gq.section || "").trim().toLowerCase();
        const fallbackLabel =
          rawSec === "phy" || rawSec === "physics"
            ? "Physics"
            : rawSec === "chem" || rawSec === "chemistry"
            ? "Chemistry"
            : rawSec === "math" || rawSec === "maths" || rawSec === "mathematics"
            ? "Mathematics"
            : `Section ${gq.section}`;
        return {
        id: gq.id,
        exam: config.exam,
        year: config.year,
        shift: config.shift,
        subject: gq.subject,
        chapter: gq.chapter || fallbackLabel,
        kind:
          gq.type === "num"
            ? "numeric"
            : gq.type === "multi"
            ? "multi"
            : "single",
        section: gq.section === "B" ? "B" : "A",
        difficulty: "Moderate",
        marksCorrect: gq.marksCorrect,
        marksWrong: gq.marksWrong,
        imageUrl: gq.img,
        prompt: "",
        options:
          gq.type === "num"
            ? undefined
            : Array.isArray(gq.options) && gq.options.length > 0
            ? gq.options
            : undefined,
        formulaHintTitle: "",
        formulaHint: "",
        solution: "",
      };
      });
    }
    return Array.isArray(questions) ? questions : [];
  }, [isGatedMode, gatedQuestions, questions, config.exam, config.year, config.shift]);

  const safeBookmarkedIds = Array.isArray(bookmarkedIds) ? bookmarkedIds : [];
  const metaQuestionCount =
    gatedMeta?.questionCount ||
    gatedMeta?.toAttempt ||
    gatedMeta?.totalPrinted ||
    0;
  const expectedPaletteCount =
    isGatedMode && config.subject === "All" && metaQuestionCount > 0
      ? Math.max(metaQuestionCount, safeQuestions.length)
      : safeQuestions.length;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, QuestionResponse>>(
    () => {
      if (safeQuestions.length === 0 || !safeQuestions[0]?.id) return {};
      return {
        [safeQuestions[0].id]: {
          selectedIndices: [],
          numericValue: "",
          markedForReview: false,
          visited: true,
        },
      };
    }
  );

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const totalAllowedSeconds = (config?.durationMinutes ?? 60) * 60;
  const remainingSeconds = Math.max(0, totalAllowedSeconds - elapsedSeconds);

  const [showPaletteMobile, setShowPaletteMobile] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showHintCard, setShowHintCard] = useState(false);
  const [sectionBLockNotice, setSectionBLockNotice] = useState<string | null>(
    null
  );
  const autoPromptedAllDoneRef = useRef(false);
  const autoPromptTimerRef = useRef<number | null>(null);

  const currentQuestion = safeQuestions[currentIndex];

  // Mark current question visited
  useEffect(() => {
    if (!currentQuestion) return;
    setShowHintCard(false);
    setResponses((prev) => {
      if (prev[currentQuestion.id]?.visited) return prev;
      return {
        ...prev,
        [currentQuestion.id]: {
          selectedIndices: prev[currentQuestion.id]?.selectedIndices ?? [],
          numericValue: prev[currentQuestion.id]?.numericValue ?? "",
          markedForReview: prev[currentQuestion.id]?.markedForReview ?? false,
          visited: true,
        },
      };
    });
  }, [currentQuestion]);

  // Countdown / Elapsed Clock
  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Auto-submit when countdown hits zero
  useEffect(() => {
    if (config.timed && remainingSeconds === 0 && elapsedSeconds > 0) {
      onSubmitTest(responses, totalAllowedSeconds);
    }
  }, [
    config.timed,
    remainingSeconds,
    elapsedSeconds,
    onSubmitTest,
    responses,
    totalAllowedSeconds,
  ]);

  const subjectsPresent = useMemo(() => {
    const set = new Set<SubjectName>();
    safeQuestions.forEach((q) => {
      if (q?.subject) set.add(q.subject);
    });
    return Array.from(set);
  }, [safeQuestions]);

  const paletteCounts = useMemo(() => {
    const counts = {
      answered: 0,
      notAnswered: 0,
      marked: 0,
      answeredMarked: 0,
      notVisited: 0,
    };
    safeQuestions.forEach((q) => {
      if (!q?.id) return;
      const status = getPaletteStatus(responses[q.id]);
      if (status === "answered") counts.answered++;
      else if (status === "not-answered") counts.notAnswered++;
      else if (status === "marked") counts.marked++;
      else if (status === "answered-marked") counts.answeredMarked++;
      else counts.notVisited++;
    });
    return counts;
  }, [safeQuestions, responses]);

  // Clear cached blob URLs when leaving the gated exam screen
  useEffect(() => {
    if (!isGatedMode) return;
    return () => {
      clearProtectedImageCache();
    };
  }, [isGatedMode]);

  // Priority authenticated prefetch of nearby questions, option images, and subject tab starts
  useEffect(() => {
    if (!isGatedMode || safeQuestions.length === 0) return;

    const collectQuestionImages = (q?: JeeQuestion): string[] => {
      if (!q) return [];
      const urls: string[] = [];
      if (q.imageUrl) urls.push(q.imageUrl);
      if (Array.isArray(q.options)) {
        for (const opt of q.options) {
          if (isImageOptionValue(opt)) urls.push(opt);
        }
      }
      return urls;
    };

    const priorityUrls: string[] = [];
    // Current question option images (if any)
    priorityUrls.push(...collectQuestionImages(safeQuestions[currentIndex]).slice(1));
    // Next 8 questions
    for (let offset = 1; offset <= 8; offset++) {
      priorityUrls.push(...collectQuestionImages(safeQuestions[currentIndex + offset]));
    }
    // Previous 2 questions
    for (let offset = 1; offset <= 2; offset++) {
      priorityUrls.push(...collectQuestionImages(safeQuestions[currentIndex - offset]));
    }
    // First 2 questions of each subject tab so tab switches feel instant
    const seenBySubject: Record<string, number> = {};
    for (const q of safeQuestions) {
      const count = seenBySubject[q.subject] ?? 0;
      if (count < 2) {
        seenBySubject[q.subject] = count + 1;
        priorityUrls.push(...collectQuestionImages(q));
      }
    }

    const gatedPriority = priorityUrls.filter(isProtectedApiImageUrl);
    if (gatedPriority.length > 0) {
      prefetchProtectedImages(gatedPriority, getAuthHeaders, true);
    }

    // Legacy/non-gated image decode warmup
    for (let offset = 1; offset <= 3; offset++) {
      const nextQ = safeQuestions[currentIndex + offset];
      if (!nextQ?.imageUrl || isProtectedApiImageUrl(nextQ.imageUrl)) continue;
      const img = new Image();
      img.src = nextQ.imageUrl;
      if (typeof img.decode === "function") {
        img.decode().catch(() => undefined);
      }
    }
  }, [isGatedMode, safeQuestions, currentIndex, getAuthHeaders]);

  // Gentle background warmup of the rest of the CURRENT paper so jumping to any palette number is instant
  useEffect(() => {
    if (!isGatedMode || safeQuestions.length === 0) return;
    const timer = window.setTimeout(() => {
      const allUrls: string[] = [];
      for (const q of safeQuestions) {
        if (q.imageUrl && isProtectedApiImageUrl(q.imageUrl)) {
          allUrls.push(q.imageUrl);
        }
        if (Array.isArray(q.options)) {
          for (const opt of q.options) {
            if (isImageOptionValue(opt) && isProtectedApiImageUrl(opt)) {
              allUrls.push(opt);
            }
          }
        }
      }
      if (allUrls.length > 0) {
        prefetchProtectedImages(allUrls, getAuthHeaders, false);
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [isGatedMode, safeQuestions, getAuthHeaders]);

  const totalAnsweredCount =
    paletteCounts.answered + paletteCounts.answeredMarked;
  const isStillLoadingSubjects =
    isGatedMode && (gatedLoadingPhy || gatedLoadingSubjects.length > 0);
  const allQuestionsAnswered =
    !isStillLoadingSubjects &&
    expectedPaletteCount > 0 &&
    totalAnsweredCount >= expectedPaletteCount;

  useEffect(() => {
    if (!allQuestionsAnswered) {
      autoPromptedAllDoneRef.current = false;
      if (autoPromptTimerRef.current !== null) {
        window.clearTimeout(autoPromptTimerRef.current);
        autoPromptTimerRef.current = null;
      }
      return;
    }

    // Only auto-prompt on mock tests; avoid interrupting mid-typing on numerical inputs
    if (
      config.mode === "mock" &&
      !autoPromptedAllDoneRef.current &&
      currentQuestion?.kind !== "numeric"
    ) {
      autoPromptedAllDoneRef.current = true;
      autoPromptTimerRef.current = window.setTimeout(() => {
        autoPromptTimerRef.current = null;
        setShowSubmitModal(true);
      }, 420);
    }
  }, [allQuestionsAnswered, config.mode, currentQuestion?.kind]);

  useEffect(() => {
    return () => {
      if (autoPromptTimerRef.current !== null) {
        window.clearTimeout(autoPromptTimerRef.current);
      }
    };
  }, []);

  // Real NTA Section B Numerical Limit (max 5 numericals per subject in 2021-2024 pattern)
  // Kept strictly above early returns so hook execution order is always identical
  const numericalLimit = config?.numericalLimitPerSubject ?? null;
  const currentSubject = currentQuestion?.subject;
  const currentQuestionId = currentQuestion?.id;

  const subjectNumericalStats = useMemo(() => {
    if (!currentSubject || !currentQuestionId) {
      return {
        totalOffered: 0,
        attemptedOtherCount: 0,
        totalAttemptedInSubj: 0,
      };
    }
    const subjNumericals = safeQuestions.filter(
      (q) => q.subject === currentSubject && q.kind === "numeric"
    );
    const attemptedOtherCount = subjNumericals.filter(
      (q) =>
        q.id !== currentQuestionId &&
        (responses[q.id]?.numericValue ?? "").trim().length > 0
    ).length;
    const totalAttemptedInSubj = subjNumericals.filter(
      (q) => (responses[q.id]?.numericValue ?? "").trim().length > 0
    ).length;
    return {
      totalOffered: subjNumericals.length,
      attemptedOtherCount,
      totalAttemptedInSubj,
    };
  }, [safeQuestions, currentSubject, currentQuestionId, responses]);

  if (isGatedMode && gatedError && safeQuestions.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="glass-panel-strong rounded-[26px] p-8 space-y-3">
          <p className="text-base font-bold text-[#141414] dark:text-[#F4F3EF]">
            {gatedError}
          </p>
          <button
            type="button"
            onClick={onExit}
            className="mt-2 px-5 py-2.5 rounded-xl bg-[#2E8BFF] text-white text-sm font-semibold cursor-pointer"
          >
            Back to Paper Setup
          </button>
        </div>
      </div>
    );
  }

  if (isGatedMode && gatedLoadingPhy) {
    const loadingLabel =
      config.subject === "All" ? "Physics" : config.subject;
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 xl:col-span-9 glass-panel-strong rounded-[26px] p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-black/8 dark:border-white/10 animate-pulse">
            <div className="h-7 w-40 rounded-lg bg-black/10 dark:bg-white/10" />
            <div className="h-6 w-28 rounded-lg bg-black/10 dark:bg-white/10" />
          </div>
          <div className="h-64 sm:h-80 w-full rounded-2xl bg-black/8 dark:bg-white/8 animate-pulse" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 animate-pulse">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-12 rounded-xl bg-black/8 dark:bg-white/10"
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
              Loading {loadingLabel} questions securely…
            </p>
            <button
              type="button"
              onClick={onExit}
              className="px-3.5 py-1.5 rounded-lg bg-black/8 dark:bg-white/10 text-xs font-semibold text-[#141414] dark:text-[#F4F3EF] hover:bg-black/12 dark:hover:bg-white/15 cursor-pointer"
            >
              Cancel & Go Back
            </button>
          </div>
        </div>
        <div className="hidden lg:block lg:col-span-4 xl:col-span-3 glass-panel-strong rounded-[26px] p-5 space-y-4 animate-pulse">
          <div className="h-5 w-32 rounded bg-black/10 dark:bg-white/10" />
          <div className="grid grid-cols-5 gap-2">
            {Array.from({
              length: Math.max(6, Math.min(25, expectedPaletteCount || 6)),
            }).map((_, i) => (
              <div
                key={i}
                className="h-10 rounded-xl bg-black/8 dark:bg-white/10"
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="glass-panel-strong rounded-[26px] p-8 space-y-3">
          <p className="text-base font-bold text-[#141414] dark:text-[#F4F3EF]">
            {gatedError || "No questions available for this paper yet."}
          </p>
          <button
            type="button"
            onClick={onExit}
            className="mt-2 px-5 py-2.5 rounded-xl bg-[#2E8BFF] text-white text-sm font-semibold cursor-pointer"
          >
            Back to Paper Setup
          </button>
        </div>
      </div>
    );
  }

  const currentResp: QuestionResponse = responses[currentQuestion.id] ?? {
    selectedIndices: [],
    numericValue: "",
    markedForReview: false,
    visited: true,
  };

  const isNumericLockedByNta =
    currentQuestion.kind === "numeric" &&
    numericalLimit !== null &&
    subjectNumericalStats.totalOffered > numericalLimit &&
    subjectNumericalStats.attemptedOtherCount >= numericalLimit;

  const updateCurrentResponse = (patch: Partial<QuestionResponse>) => {
    if (
      patch.numericValue !== undefined &&
      patch.numericValue.trim().length > 0 &&
      isNumericLockedByNta
    ) {
      setSectionBLockNotice(
        `NTA Section B Rule: Maximum ${numericalLimit} numericals allowed in ${currentQuestion.subject}. Clear another numerical first.`
      );
      return;
    }
    setSectionBLockNotice(null);
    setResponses((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        ...(prev[currentQuestion.id] ?? {
          selectedIndices: [],
          numericValue: "",
          markedForReview: false,
          visited: true,
        }),
        ...patch,
        visited: true,
      },
    }));
  };

  const toggleOption = (idx: number) => {
    if (currentQuestion.kind === "single") {
      updateCurrentResponse({ selectedIndices: [idx] });
    } else {
      const exists = currentResp.selectedIndices.includes(idx);
      updateCurrentResponse({
        selectedIndices: exists
          ? currentResp.selectedIndices.filter((i) => i !== idx)
          : [...currentResp.selectedIndices, idx],
      });
    }
  };

  const goNext = () => {
    if (currentIndex < safeQuestions.length - 1) {
      setCurrentIndex((i) => i + 1);
    }
  };

  const handleSaveAndNext = () => {
    updateCurrentResponse({ markedForReview: false });
    if (
      currentIndex === safeQuestions.length - 1 &&
      config.mode === "mock" &&
      allQuestionsAnswered
    ) {
      if (autoPromptTimerRef.current !== null) {
        window.clearTimeout(autoPromptTimerRef.current);
        autoPromptTimerRef.current = null;
      }
      autoPromptedAllDoneRef.current = true;
      setShowSubmitModal(true);
      return;
    }
    goNext();
  };

  const handleMarkAndNext = () => {
    updateCurrentResponse({ markedForReview: true });
    if (
      currentIndex === safeQuestions.length - 1 &&
      config.mode === "mock" &&
      allQuestionsAnswered
    ) {
      if (autoPromptTimerRef.current !== null) {
        window.clearTimeout(autoPromptTimerRef.current);
        autoPromptTimerRef.current = null;
      }
      autoPromptedAllDoneRef.current = true;
      setShowSubmitModal(true);
      return;
    }
    goNext();
  };

  const handleClear = () => {
    updateCurrentResponse({
      selectedIndices: [],
      numericValue: "",
      markedForReview: false,
    });
  };

  const jumpToSubject = (subj: SubjectName) => {
    const idx = safeQuestions.findIndex((q) => q.subject === subj);
    if (idx !== -1) setCurrentIndex(idx);
  };

  const isLowTime = config.timed && remainingSeconds <= 300;
  const isCriticalTime = config.timed && remainingSeconds <= 60;
  const isBookmarked = safeBookmarkedIds.includes(currentQuestion.id);

  const paletteDotClass = (status: PaletteStatus) => {
    switch (status) {
      case "answered":
        return "bg-[#00C4A7] text-[#141414] border-transparent";
      case "not-answered":
        return "bg-[#FF2A1F] text-white border-transparent";
      case "marked":
        return "bg-[#7C5CFF] text-white border-transparent";
      case "answered-marked":
        return "bg-[#7C5CFF] text-white ring-2 ring-[#00C4A7] border-transparent";
      default:
        return "bg-black/8 dark:bg-white/10 text-[#141414]/70 dark:text-[#F4F3EF]/70 border-black/10 dark:border-white/15";
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col">
      {/* CBT Top Exam Bar */}
      <div
        className="border-b border-black/10 dark:border-white/12 backdrop-blur-xl px-4 sm:px-6 py-3"
        style={{ backgroundColor: "var(--surface-header)" }}
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-display text-sm sm:text-base font-bold text-[#141414] dark:text-[#F4F3EF] truncate">
              {config.exam} · {config.year} ({config.shift})
            </div>
            <div className="text-xs text-[#141414]/60 dark:text-[#F4F3EF]/60 flex flex-wrap items-center gap-2">
              <span>
                {config.subject === "All"
                  ? "Physics · Chemistry · Mathematics"
                  : config.subject}{" "}
                · {expectedPaletteCount} Questions
              </span>
              {isGatedMode ? (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#00C4A7]/18 text-[#00C4A7]">
                  {gatedMeta?.free ? "Free Preview" : "Official Paper"}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#00C4A7]/18 text-[#00C4A7]">
                  {config.paperSource === "official-json"
                    ? "Official Shift JSON"
                    : config.paperSource === "custom-verified"
                    ? "Verified Imported JSON"
                    : "Practice Bank"}
                </span>
              )}
              {isGatedMode && gatedLoadingSubjects.length > 0 && (
                <span className="text-[11px] font-semibold text-[#2E8BFF]">
                  Loading {gatedLoadingSubjects.join(" & ")}…
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Timer / Untimed Readout */}
            <div
              className={`px-3.5 py-2 rounded-xl border font-mono-num text-xs sm:text-sm font-bold flex items-center gap-2 ${
                isCriticalTime
                  ? "bg-[#FF2A1F]/15 border-[#FF2A1F] text-[#FF2A1F]"
                  : isLowTime
                  ? "bg-[#FFC21A]/20 border-[#FFC21A] text-[#B88200] dark:text-[#FFC21A]"
                  : "glass-panel text-[#141414] dark:text-[#F4F3EF]"
              }`}
            >
              {config.timed ? (
                <>
                  <Clock className="w-4 h-4" />
                  <span>{formatClock(remainingSeconds)}</span>
                </>
              ) : (
                <>
                  <InfinityIcon className="w-4 h-4 text-[#00C4A7]" />
                  <span>Untimed · {formatClock(elapsedSeconds)}</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowPaletteMobile((v) => !v)}
              className="lg:hidden h-9 px-3 rounded-xl glass-panel text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Grid className="w-4 h-4" />
              <span>Palette</span>
            </button>

            <motion.button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              whileTap={reducedMotion ? undefined : { scale: 0.96 }}
              transition={PIECE_MOTION.tight}
              className="h-9 sm:h-10 px-4 rounded-xl bg-[#00C4A7] text-[#141414] text-xs sm:text-sm font-bold flex items-center gap-1.5 hover:brightness-105 transition cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit Test</span>
            </motion.button>
          </div>
        </div>
      </div>

      {/* Main Two-Zone CBT Workspace */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {!isGatedMode &&
          (config.paperNotice || config.keyStatus === "missing") && (
            <div className="lg:col-span-12 rounded-2xl px-4 py-2.5 bg-[#FFC21A]/15 border border-[#FFC21A]/40 text-xs font-medium text-[#141414] dark:text-[#F4F3EF] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#B88200] dark:text-[#FFC21A] mt-0.5" />
              <span>
                {config.paperNotice ||
                  "Official answer key is missing for this paper — responses are not auto-scored against an official key."}
              </span>
            </div>
          )}

        {/* Left/Main Question Panel */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-4">
          {/* Subject Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 p-1 rounded-xl glass-panel">
              {subjectsPresent.map((subj) => {
                const active = currentQuestion.subject === subj;
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => jumpToSubject(subj)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0B0C]"
                        : "text-[#141414]/65 dark:text-[#F4F3EF]/65 hover:text-[#141414] dark:hover:text-[#F4F3EF]"
                    }`}
                  >
                    {subj}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65">
              <span>{currentQuestion.chapter}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                +{currentQuestion.marksCorrect} / {currentQuestion.marksWrong}
              </span>
            </div>
          </div>

          {/* Question Card (mounts immediately without exit blocking so cached images switch at 0ms) */}
          <motion.div
            key={currentQuestion.id}
            initial={reducedMotion ? { opacity: 0.92 } : { opacity: 0.88, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
            className="glass-panel-strong rounded-[26px] p-5 sm:p-7 space-y-6"
          >
              {/* Question Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-black/8 dark:border-white/10">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-num text-sm font-bold px-3 py-1 rounded-lg bg-[#2E8BFF]/15 text-[#2E8BFF]">
                    Question {currentIndex + 1} of {expectedPaletteCount}
                  </span>
                  {currentQuestion.section && (
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-black/6 dark:bg-white/10 text-[#141414] dark:text-[#F4F3EF]">
                      Section {currentQuestion.section}
                    </span>
                  )}
                  {currentQuestion.isDropped && (
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#00C4A7]/18 text-[#00C4A7]">
                      NTA Dropped · Bonus +{currentQuestion.marksCorrect}
                    </span>
                  )}
                  <span className="text-xs font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
                    {currentQuestion.kind === "single"
                      ? "Single Choice MCQ"
                      : currentQuestion.kind === "multi"
                      ? "Multiple Correct (Select all that apply)"
                      : "Numerical Value"}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {!config.timed && !isGatedMode && (
                    <button
                      type="button"
                      onClick={() => setShowHintCard((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFC21A]/20 text-[#946800] dark:text-[#FFC21A] text-xs font-semibold cursor-pointer"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      <span>{showHintCard ? "Hide Hint" : "Formula Hint"}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onToggleBookmark(currentQuestion.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isBookmarked
                        ? "bg-[#FFC21A] text-[#141414]"
                        : "bg-black/6 dark:bg-white/10 text-[#141414]/70 dark:text-[#F4F3EF]/70"
                    }`}
                  >
                    {isBookmarked ? (
                      <>
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Question Statement (text mode) */}
              {!isGatedMode && currentQuestion.prompt && (
                <p className="text-base sm:text-lg font-medium text-[#141414] dark:text-[#F4F3EF] leading-relaxed">
                  {currentQuestion.prompt}
                </p>
              )}

              {/* Question Image (watermarked & protected in gated R2 mode) */}
              {currentQuestion.imageUrl &&
                (isGatedMode ? (
                  <ProtectedQuestionImage
                    src={currentQuestion.imageUrl}
                    alt={`Question ${currentIndex + 1} (${currentQuestion.subject})`}
                    watermarkText={userWatermark}
                    getAuthHeaders={getAuthHeaders}
                  />
                ) : (
                  <div className="rounded-2xl border border-black/10 dark:border-white/15 bg-white p-3 inline-block max-w-full">
                    <img
                      src={currentQuestion.imageUrl}
                      alt={`Figure for Question ${currentIndex + 1}`}
                      className="max-h-64 w-auto object-contain rounded-lg"
                    />
                  </div>
                ))}

              {/* Optional Untimed Formula Hint FlipCard */}
              {showHintCard && !config.timed && (
                <FlipCard
                  showHintPill={false}
                  reducedMotion={reducedMotion}
                  className="w-full h-[132px]"
                  front={
                    <div className="w-full h-full bg-[#FFC21A] text-[#141414] p-5 flex flex-col justify-center">
                      <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                        Formula Hint · {currentQuestion.formulaHintTitle}
                      </div>
                      <div className="mt-1 font-mono-num text-sm font-semibold">
                        {currentQuestion.formulaHint}
                      </div>
                    </div>
                  }
                  back={
                    <div className="w-full h-full bg-[#2E8BFF] text-white p-5 flex flex-col justify-center">
                      <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                        Quick Solution Preview
                      </div>
                      <div className="mt-1 text-sm font-medium">
                        {currentQuestion.solution}
                      </div>
                    </div>
                  }
                />
              )}

              {/* Answer Input Area */}
              {currentQuestion.kind === "numeric" ? (
                <div className="space-y-3 max-w-sm">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 block">
                      Numerical Value Response
                    </label>
                    {numericalLimit !== null &&
                      subjectNumericalStats.totalOffered > numericalLimit && (
                        <span className="font-mono-num text-[11px] font-bold text-[#FFC21A]">
                          Section B: {subjectNumericalStats.totalAttemptedInSubj}/
                          {numericalLimit} attempted
                        </span>
                      )}
                  </div>
                  {sectionBLockNotice && (
                    <div className="p-2.5 rounded-xl bg-[#FF2A1F]/14 border border-[#FF2A1F]/40 text-xs font-semibold text-[#FF2A1F]">
                      {sectionBLockNotice}
                    </div>
                  )}
                  <input
                    type="text"
                    inputMode="decimal"
                    value={currentResp.numericValue}
                    onChange={(e) =>
                      updateCurrentResponse({ numericValue: e.target.value })
                    }
                    placeholder={
                      isNumericLockedByNta
                        ? "Limit of 5 numericals reached"
                        : "Enter number..."
                    }
                    className="w-full h-12 px-4 rounded-xl bg-white/85 dark:bg-[#161618] border border-black/15 dark:border-white/20 font-mono-num text-base font-bold text-[#141414] dark:text-[#F4F3EF] focus:outline-none focus:ring-2 focus:ring-[#2E8BFF]"
                  />
                  {/* Quick Numeric Keypad */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {["7", "8", "9", "←", "4", "5", "6", "-", "1", "2", "3", "."].map(
                      (key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            const cur = currentResp.numericValue;
                            if (key === "←") {
                              updateCurrentResponse({
                                numericValue: cur.slice(0, -1),
                              });
                            } else {
                              updateCurrentResponse({
                                numericValue: cur + key,
                              });
                            }
                          }}
                          className="h-10 rounded-lg bg-black/6 dark:bg-white/10 hover:bg-black/12 dark:hover:bg-white/16 font-mono-num text-sm font-bold cursor-pointer"
                        >
                          {key}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        updateCurrentResponse({
                          numericValue: currentResp.numericValue + "0",
                        })
                      }
                      className="col-span-2 h-10 rounded-lg bg-black/6 dark:bg-white/10 hover:bg-black/12 dark:hover:bg-white/16 font-mono-num text-sm font-bold cursor-pointer"
                    >
                      0
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCurrentResponse({ numericValue: "" })}
                      className="col-span-2 h-10 rounded-lg bg-[#FF2A1F]/12 text-[#FF2A1F] text-xs font-bold cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              ) : isGatedMode ? (
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65">
                    {currentQuestion.kind === "multi"
                      ? "Select one or more options:"
                      : "Select your answer:"}
                  </div>
                  {Array.isArray(currentQuestion.options) &&
                  currentQuestion.options.length > 0 ? (
                    <div className="space-y-2.5">
                      {currentQuestion.options.map((opt, idx) => {
                        const letter = String.fromCharCode(65 + idx);
                        const selected = currentResp.selectedIndices.includes(idx);
                        const optIsImage = isImageOptionValue(opt);
                        return (
                          <motion.button
                            key={`${currentQuestion.id}-opt-${idx}`}
                            type="button"
                            onClick={() => toggleOption(idx)}
                            whileTap={reducedMotion ? undefined : { scale: 0.99 }}
                            transition={PIECE_MOTION.tight}
                            className={`w-full p-3.5 sm:p-4 rounded-2xl border text-left flex items-center gap-3.5 transition-all cursor-pointer ${
                              selected
                                ? "bg-[#2E8BFF]/15 border-[#2E8BFF] text-[#141414] dark:text-[#F4F3EF] shadow-sm"
                                : "bg-white/60 dark:bg-white/4 border-black/10 dark:border-white/12 text-[#141414] dark:text-[#F4F3EF] hover:border-black/25 dark:hover:border-white/25"
                            }`}
                          >
                            <span
                              className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono-num text-xs font-bold shrink-0 ${
                                selected
                                  ? "bg-[#2E8BFF] text-white"
                                  : "bg-black/8 dark:bg-white/12"
                              }`}
                            >
                              {letter}
                            </span>
                            {optIsImage ? (
                              <div className="flex-1 min-w-0">
                                <ProtectedQuestionImage
                                  src={opt}
                                  alt={`Option ${letter}`}
                                  maxHeightClassName="max-h-24"
                                  getAuthHeaders={getAuthHeaders}
                                  className="p-1.5"
                                />
                              </div>
                            ) : (
                              <span className="text-sm sm:text-base font-medium leading-snug">
                                {opt}
                              </span>
                            )}
                          </motion.button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {["A", "B", "C", "D"].map((letter, idx) => {
                        const selected = currentResp.selectedIndices.includes(idx);
                        return (
                          <motion.button
                            key={letter}
                            type="button"
                            onClick={() => toggleOption(idx)}
                            whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                            transition={PIECE_MOTION.tight}
                            className={`h-12 rounded-2xl border font-mono-num text-base font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                              selected
                                ? "bg-[#2E8BFF] border-[#2E8BFF] text-white shadow-[0_8px_20px_rgba(46,139,255,0.28)]"
                                : "bg-white/65 dark:bg-white/6 border-black/12 dark:border-white/15 text-[#141414] dark:text-[#F4F3EF] hover:border-[#2E8BFF]/55"
                            }`}
                          >
                            <span>{letter}</span>
                          </motion.button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(currentQuestion.options ?? []).map((opt, idx) => {
                    const selected = currentResp.selectedIndices.includes(idx);
                    return (
                      <motion.button
                        key={opt}
                        type="button"
                        onClick={() => toggleOption(idx)}
                        whileTap={reducedMotion ? undefined : { scale: 0.99 }}
                        transition={PIECE_MOTION.tight}
                        className={`w-full p-4 rounded-2xl border text-left flex items-center gap-3.5 transition-all cursor-pointer ${
                          selected
                            ? "bg-[#2E8BFF]/15 border-[#2E8BFF] text-[#141414] dark:text-[#F4F3EF] shadow-sm"
                            : "bg-white/60 dark:bg-white/4 border-black/10 dark:border-white/12 text-[#141414] dark:text-[#F4F3EF] hover:border-black/25 dark:hover:border-white/25"
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono-num text-xs font-bold shrink-0 ${
                            selected
                              ? "bg-[#2E8BFF] text-white"
                              : "bg-black/8 dark:bg-white/12"
                          }`}
                        >
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span className="text-sm sm:text-base font-medium">
                          {opt}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              )}

              {/* Bottom NTA CBT Control Bar */}
              <div className="pt-4 border-t border-black/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                    className="h-10 px-3.5 rounded-xl glass-panel text-xs font-semibold flex items-center gap-1.5 disabled:opacity-35 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Previous</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleClear}
                    className="h-10 px-3.5 rounded-xl glass-panel text-xs font-semibold flex items-center gap-1.5 text-[#FF2A1F] cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    <span>Clear Response</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleMarkAndNext}
                    className="h-10 px-4 rounded-xl bg-[#7C5CFF] text-white text-xs font-semibold flex items-center gap-1.5 hover:brightness-105 transition cursor-pointer whitespace-nowrap"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Mark for Review & Next</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveAndNext}
                    className="h-10 px-5 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold flex items-center gap-1.5 hover:brightness-105 transition cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {currentIndex === safeQuestions.length - 1
                        ? "Save"
                        : "Save & Next"}
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
          </motion.div>
        </div>

        {/* Right Question Navigator Palette */}
        <aside
          className={`lg:col-span-4 xl:col-span-3 glass-panel-strong rounded-[26px] p-5 space-y-5 ${
            showPaletteMobile ? "block" : "hidden lg:block"
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#141414] dark:text-[#F4F3EF]">
              Question Palette
            </h3>
            <button
              type="button"
              onClick={() => setShowPaletteMobile(false)}
              className="lg:hidden p-1 rounded-lg hover:bg-black/8 dark:hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* NTA Status Legend */}
          <div className="grid grid-cols-2 gap-2 text-[11px] font-medium text-[#141414]/75 dark:text-[#F4F3EF]/75">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-[#00C4A7] shrink-0" />
              <span>Answered ({paletteCounts.answered})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-[#FF2A1F] shrink-0" />
              <span>Not Answered ({paletteCounts.notAnswered})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-[#7C5CFF] shrink-0" />
              <span>Marked ({paletteCounts.marked})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-[#7C5CFF] ring-2 ring-[#00C4A7] shrink-0" />
              <span>Ans & Marked ({paletteCounts.answeredMarked})</span>
            </div>
            <div className="flex items-center gap-2 col-span-2">
              <span className="w-3 h-3 rounded bg-black/15 dark:bg-white/15 shrink-0" />
              <span>Not Visited ({paletteCounts.notVisited})</span>
            </div>
          </div>

          {/* Numbered Grid */}
          <div className="grid grid-cols-5 gap-2 pt-3 border-t border-black/8 dark:border-white/10">
            {safeQuestions.map((q, idx) => {
              const status = getPaletteStatus(responses[q.id]);
              const isCurrent = idx === currentIndex;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setCurrentIndex(idx);
                    setShowPaletteMobile(false);
                  }}
                  className={`h-10 rounded-xl font-mono-num text-xs font-bold border transition-transform cursor-pointer ${paletteDotClass(
                    status
                  )} ${
                    isCurrent
                      ? "ring-2 ring-offset-2 ring-[#2E8BFF] dark:ring-offset-black scale-105"
                      : ""
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
            {expectedPaletteCount > safeQuestions.length &&
              Array.from({
                length: expectedPaletteCount - safeQuestions.length,
              }).map((_, extraIdx) => (
                <div
                  key={`pending-${extraIdx}`}
                  aria-label="Loading question"
                  className="h-10 rounded-xl bg-black/5 dark:bg-white/6 border border-dashed border-black/15 dark:border-white/15 animate-pulse flex items-center justify-center font-mono-num text-[11px] text-[#141414]/35 dark:text-[#F4F3EF]/35"
                >
                  {safeQuestions.length + extraIdx + 1}
                </div>
              ))}
          </div>

          <button
            type="button"
            onClick={onExit}
            className="w-full py-2.5 rounded-xl border border-black/12 dark:border-white/15 text-xs font-semibold text-[#141414]/70 dark:text-[#F4F3EF]/70 hover:text-[#FF2A1F] transition-colors cursor-pointer"
          >
            Exit Without Submitting
          </button>
        </aside>
      </div>

      {/* Submit Confirmation Modal */}
      <AnimatePresence>
        {showSubmitModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={
                reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }
              }
              animate={{ opacity: 1, scale: 1 }}
              exit={
                reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }
              }
              transition={PIECE_MOTION.responsive}
              className="w-full max-w-md rounded-[26px] glass-panel-strong p-6 shadow-2xl"
            >
              <div
                className={`flex items-center gap-2.5 ${
                  allQuestionsAnswered ? "text-[#00C4A7]" : "text-[#FFC21A]"
                }`}
              >
                {allQuestionsAnswered ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
                <h3 className="font-display text-xl font-bold text-[#141414] dark:text-[#F4F3EF]">
                  {allQuestionsAnswered
                    ? `All Questions Done — Submit ${config.exam}?`
                    : `Submit ${config.exam} Test?`}
                </h3>
              </div>

              <p className="mt-2 text-sm text-[#141414]/70 dark:text-[#F4F3EF]/70">
                {allQuestionsAnswered
                  ? "Every question in this mock has been answered. Submit now to lock in your score and view your report."
                  : "Review your response summary before locking in your score."}
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs font-semibold">
                <div className="p-3 rounded-xl bg-[#00C4A7]/15 text-[#141414] dark:text-[#F4F3EF]">
                  Answered:{" "}
                  <span className="font-mono-num">
                    {paletteCounts.answered + paletteCounts.answeredMarked}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#FF2A1F]/15 text-[#141414] dark:text-[#F4F3EF]">
                  Not Answered:{" "}
                  <span className="font-mono-num">
                    {paletteCounts.notAnswered}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#7C5CFF]/15 text-[#141414] dark:text-[#F4F3EF]">
                  Marked:{" "}
                  <span className="font-mono-num">
                    {paletteCounts.marked + paletteCounts.answeredMarked}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-black/6 dark:bg-white/8 text-[#141414] dark:text-[#F4F3EF]">
                  Not Visited:{" "}
                  <span className="font-mono-num">
                    {paletteCounts.notVisited}
                  </span>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="px-4 py-2.5 rounded-xl glass-panel text-xs font-semibold cursor-pointer"
                >
                  Resume Exam
                </button>
                <button
                  type="button"
                  disabled={isSubmittingGated}
                  onClick={() => {
                    setShowSubmitModal(false);
                    onSubmitTest(responses, elapsedSeconds);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#00C4A7] text-[#141414] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {isSubmittingGated
                      ? "Grading…"
                      : "Confirm & View Report"}
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
