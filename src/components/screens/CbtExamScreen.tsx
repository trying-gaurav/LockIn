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
  Delete,
  Eraser,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Grid,
  Infinity as InfinityIcon,
  Lightbulb,
  ListChecks,
  Maximize2,
  Minimize2,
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

function normalizeSectionCode(raw?: string): string {
  const cleaned = String(raw ?? "")
    .trim()
    .replace(/^(?:section\s+)+/i, "")
    .trim();
  return cleaned;
}

function formatSectionLabel(raw?: string): string {
  const code = normalizeSectionCode(raw);
  if (!code) return "";
  return `Section ${code}`;
}

function getGatedSectionRule(
  meta: GatedPaperMeta | null,
  subject: SubjectName | undefined,
  sectionCode: string
): { count: number; attempt: number } | null {
  if (!meta || !subject || !meta.sections || Array.isArray(meta.sections)) {
    return null;
  }
  const partKey =
    subject === "Physics" ? "phy" : subject === "Chemistry" ? "chem" : "math";
  const subjSecs = meta.sections[partKey];
  if (!subjSecs || typeof subjSecs !== "object") return null;
  const target = normalizeSectionCode(sectionCode).toUpperCase();
  const matchedKey = Object.keys(subjSecs).find(
    (k) => normalizeSectionCode(k).toUpperCase() === target
  );
  if (!matchedKey) return null;
  const rule = subjSecs[matchedKey];
  if (
    !rule ||
    typeof rule.count !== "number" ||
    typeof rule.attempt !== "number" ||
    !Number.isFinite(rule.count) ||
    !Number.isFinite(rule.attempt)
  ) {
    return null;
  }
  return { count: rule.count, attempt: rule.attempt };
}

function sanitizeNumericInput(raw: string): string {
  const trimmed = raw.replace(/[^\d.-]/g, "");
  if (!trimmed) return "";
  const isNegative = trimmed.startsWith("-");
  const withoutSigns = trimmed.replace(/-/g, "");
  const dotIdx = withoutSigns.indexOf(".");
  let cleaned = withoutSigns;
  if (dotIdx !== -1) {
    cleaned =
      withoutSigns.slice(0, dotIdx + 1) +
      withoutSigns.slice(dotIdx + 1).replace(/\./g, "");
  }
  return (isNegative ? "-" : "") + cleaned;
}

const LEAKED_ANSWER_LINE_RE =
  /^\s*(?:correct\s+answer|official\s+answer|answer(?:\s*key)?|ans\.?|solution|explanation)\s*[:\-–=].*$/i;

function sanitizeActiveQuestionText(raw?: string): string {
  if (!raw) return "";
  return raw
    .split(/\r?\n/)
    .filter((line) => !LEAKED_ANSWER_LINE_RE.test(line))
    .join("\n")
    .trim();
}

const SOLUTION_IMAGE_PATH_RE =
  /(?:^|[/_-])(solutions?|sol|answer[-_]?keys?|ans[-_]?keys?|answers?)(?:[/_.-]|$)/i;

function isSolutionImagePath(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = raw.includes("?") ? raw.slice(raw.indexOf("?")) : raw;
    const params = new URLSearchParams(u);
    const f = params.get("f") || params.get("file") || "";
    if (f && SOLUTION_IMAGE_PATH_RE.test(f)) return true;
  } catch {
    // Fallback to raw path check below
  }
  return SOLUTION_IMAGE_PATH_RE.test(raw);
}

interface PaletteEntry {
  question: JeeQuestion;
  globalIndex: number;
  localNumber: number;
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
  const isAdvPublicMode = config.paperSource === "r2-adv-public";
  const isPracticeOnly = Boolean(config.practiceOnly);

  const activePaperId = useMemo(() => {
    if (isGatedMode && config.gatedPaperId) return config.gatedPaperId;
    if (isAdvPublicMode && config.advPaperKey) return `adv:${config.advPaperKey}`;
    return `${config.paperSource || "local"}:${config.exam}:${config.year}:${config.shift}:${config.subject}`;
  }, [
    isGatedMode,
    isAdvPublicMode,
    config.gatedPaperId,
    config.advPaperKey,
    config.paperSource,
    config.exam,
    config.year,
    config.shift,
    config.subject,
  ]);

  const makeResponseKey = (q: JeeQuestion): string =>
    `${activePaperId}:${normalizeSectionCode(q.section) || "A"}:${q.id}`;

  // Map gated public questions into uniform JeeQuestion view objects in memory only
  const safeQuestions = useMemo<JeeQuestion[]>(() => {
    if (isGatedMode) {
      return (Array.isArray(gatedQuestions) ? gatedQuestions : []).map((gq) => {
        const rawSec = String(gq.section || "").trim().toLowerCase();
        const secCode = normalizeSectionCode(gq.section).toUpperCase();
        const fallbackLabel =
          rawSec === "phy" || rawSec === "physics"
            ? "Physics"
            : rawSec === "chem" || rawSec === "chemistry"
            ? "Chemistry"
            : rawSec === "math" || rawSec === "maths" || rawSec === "mathematics"
            ? "Mathematics"
            : formatSectionLabel(gq.section) || gq.subject;
        const rawOpts =
          Array.isArray(gq.opts) && gq.opts.length > 0
            ? gq.opts
            : Array.isArray(gq.options) && gq.options.length > 0
            ? gq.options
            : undefined;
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
        section: secCode === "B" ? "B" : "A",
        difficulty: "Moderate",
        marksCorrect: gq.marksCorrect,
        marksWrong: gq.marksWrong,
        ...(gq.isDropped ? { isDropped: true } : {}),
        ...(typeof (gq.answerCropBottomPx ?? gatedMeta?.answerCropBottomPx) === "number"
          ? { answerCropBottomPx: gq.answerCropBottomPx ?? gatedMeta?.answerCropBottomPx }
          : {}),
        imageUrl: gq.stem || gq.img,
        prompt: "",
        options: gq.type === "num" ? undefined : rawOpts,
        formulaHintTitle: "",
        formulaHint: "",
        solution: "",
      };
      });
    }
    return Array.isArray(questions) ? questions : [];
  }, [isGatedMode, gatedQuestions, gatedMeta?.answerCropBottomPx, questions, config.exam, config.year, config.shift]);

  const safeBookmarkedIds = Array.isArray(bookmarkedIds) ? bookmarkedIds : [];
  const metaQuestionCount =
    gatedMeta?.questionCount ||
    gatedMeta?.totalPrinted ||
    config.totalPrinted ||
    gatedMeta?.toAttempt ||
    0;
  const metaToAttempt =
    gatedMeta?.toAttempt ||
    config.toAttempt ||
    metaQuestionCount;
  const expectedPaletteCount =
    isGatedMode && config.subject === "All" && metaQuestionCount > 0
      ? Math.max(metaQuestionCount, safeQuestions.length)
      : safeQuestions.length;

  const [currentIndex, setCurrentIndex] = useState(0);
  const safeCurrentIndex =
    safeQuestions.length === 0
      ? 0
      : Math.min(Math.max(0, currentIndex), safeQuestions.length - 1);

  const [responses, setResponses] = useState<Record<string, QuestionResponse>>(
    () => {
      if (safeQuestions.length === 0 || !safeQuestions[0]?.id) return {};
      const initKey = makeResponseKey(safeQuestions[0]);
      return {
        [initKey]: {
          selectedIndices: [],
          numericValue: "",
          markedForReview: false,
          visited: true,
        },
      };
    }
  );

  // Read isolated response keyed by `${paperId}:${section}:${questionId}`
  const getRespForQuestion = (
    map: Record<string, QuestionResponse>,
    q?: JeeQuestion
  ): QuestionResponse | undefined => {
    if (!q?.id) return undefined;
    const composite = makeResponseKey(q);
    return map[composite];
  };

  // Export responses keyed by canonical `q.id` for grading/report compatibility
  const exportResponsesByQId = (
    map: Record<string, QuestionResponse>
  ): Record<string, QuestionResponse> => {
    const out: Record<string, QuestionResponse> = {};
    for (const q of safeQuestions) {
      if (!q?.id) continue;
      const resp = map[makeResponseKey(q)];
      if (resp) out[q.id] = resp;
    }
    return out;
  };

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [questionSecondsMap, setQuestionSecondsMap] = useState<
    Record<string, number>
  >({});
  const activeStripRef = useRef<HTMLDivElement | null>(null);
  const totalAllowedSeconds = (config?.durationMinutes ?? 180) * 60;
  const remainingSeconds = Math.max(0, totalAllowedSeconds - elapsedSeconds);

  const [showPaletteMobile, setShowPaletteMobile] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showHintCard, setShowHintCard] = useState(false);
  const [maskImageFooter, setMaskImageFooter] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sectionBLockNotice, setSectionBLockNotice] = useState<string | null>(
    null
  );
  const autoPromptedAllDoneRef = useRef(false);
  const autoPromptTimerRef = useRef<number | null>(null);
  const hasAutoSubmittedRef = useRef(false);
  const responsesRef = useRef(responses);
  responsesRef.current = responses;
  const exportResponsesRef = useRef(exportResponsesByQId);
  exportResponsesRef.current = exportResponsesByQId;

  // Keep currentIndex clamped whenever paper/question list changes
  useEffect(() => {
    if (safeCurrentIndex !== currentIndex) {
      setCurrentIndex(safeCurrentIndex);
    }
  }, [safeCurrentIndex, currentIndex]);

  const currentQuestion = safeQuestions[safeCurrentIndex];
  const currentRespKey = currentQuestion ? makeResponseKey(currentQuestion) : "";
  const currentSectionCode = currentQuestion
    ? normalizeSectionCode(currentQuestion.section) || "A"
    : "A";
  const questionCompositeKey = currentQuestion
    ? `${activePaperId}:${config.mode}:${currentSectionCode}:${currentQuestion.id}:${safeCurrentIndex}`
    : `${activePaperId}:${config.mode}:empty:${safeCurrentIndex}`;

  // Dev-only consistency assertion & switch diagnostic log
  useEffect(() => {
    if (!import.meta.env.DEV || !currentQuestion) return;
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const q of safeQuestions) {
      if (seen.has(q.id)) dupes.push(q.id);
      seen.add(q.id);
    }
    if (dupes.length > 0) {
      console.warn(
        "[CBT] Duplicate question IDs detected in active paper:",
        activePaperId,
        dupes
      );
    }
    console.debug("[CBT] Active question switched:", {
      activePaperId,
      activeSection: currentSectionCode,
      questionIndex: safeCurrentIndex,
      questionId: currentQuestion.id,
      assetUrl: currentQuestion.imageUrl || "(text-only)",
    });
  }, [activePaperId, currentSectionCode, safeCurrentIndex, currentQuestion, safeQuestions]);

  // Mark current question visited
  useEffect(() => {
    if (!currentQuestion || !currentRespKey) return;
    setShowHintCard(false);
    setResponses((prev) => {
      if (prev[currentRespKey]?.visited) return prev;
      return {
        ...prev,
        [currentRespKey]: {
          selectedIndices: prev[currentRespKey]?.selectedIndices ?? [],
          numericValue: prev[currentRespKey]?.numericValue ?? "",
          markedForReview: prev[currentRespKey]?.markedForReview ?? false,
          visited: true,
        },
      };
    });
  }, [currentQuestion, currentRespKey]);

  // Countdown / Elapsed Clock + per-question timer
  const activeQKeyRef = useRef<string | undefined>(undefined);
  activeQKeyRef.current = currentRespKey || undefined;
  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      const qKey = activeQKeyRef.current;
      if (qKey) {
        setQuestionSecondsMap((prev) => ({
          ...prev,
          [qKey]: (prev[qKey] ?? 0) + 1,
        }));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Auto-scroll active chip into view in top horizontal question strip
  useEffect(() => {
    const strip = activeStripRef.current;
    if (!strip || !currentQuestion?.id) return;
    const safeId =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(currentQuestion.id)
        : currentQuestion.id.replace(/["\\]/g, "\\$&");
    const btn = strip.querySelector<HTMLButtonElement>(
      `[data-strip-qid="${safeId}"]`
    );
    if (btn && typeof btn.scrollIntoView === "function") {
      btn.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest", inline: "center" });
    }
  }, [currentQuestion?.id, reducedMotion]);

  // Sync fullscreen state with browser changes (e.g. Esc key)
  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    syncFullscreen();
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreen);
    };
  }, []);

  // Auto-submit once when countdown hits zero
  useEffect(() => {
    if (
      config.timed &&
      remainingSeconds === 0 &&
      elapsedSeconds > 0 &&
      !hasAutoSubmittedRef.current
    ) {
      hasAutoSubmittedRef.current = true;
      setShowPaletteMobile(false);
      setShowSubmitModal(false);
      onSubmitTest(exportResponsesRef.current(responsesRef.current), totalAllowedSeconds);
    }
  }, [config.timed, remainingSeconds, elapsedSeconds, onSubmitTest, totalAllowedSeconds]);

  // Keyboard shortcuts: N next, P previous, M mark for review, 1-4 / A-D select option
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showSubmitModal) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "n") {
        e.preventDefault();
        setCurrentIndex((i) => Math.min(safeQuestions.length - 1, i + 1));
      } else if (key === "p") {
        e.preventDefault();
        setCurrentIndex((i) => Math.max(0, i - 1));
      } else if (key === "m") {
        const activeQ = safeQuestions[safeCurrentIndex];
        if (!activeQ) return;
        const rKey = makeResponseKey(activeQ);
        e.preventDefault();
        setResponses((prev) => {
          const existing = prev[rKey] ?? {
            selectedIndices: [],
            numericValue: "",
            markedForReview: false,
            visited: true,
          };
          return {
            ...prev,
            [rKey]: {
              ...existing,
              markedForReview: !existing.markedForReview,
              visited: true,
            },
          };
        });
      } else if (
        key === "1" ||
        key === "2" ||
        key === "3" ||
        key === "4" ||
        key === "a" ||
        key === "b" ||
        key === "c" ||
        key === "d"
      ) {
        const activeQ = safeQuestions[safeCurrentIndex];
        if (!activeQ || activeQ.kind === "numeric") return;
        const rKey = makeResponseKey(activeQ);
        const optIdx =
          key >= "1" && key <= "4"
            ? Number(key) - 1
            : key.charCodeAt(0) - 97;
        const maxOpts =
          Array.isArray(activeQ.options) && activeQ.options.length > 0
            ? activeQ.options.length
            : 4;
        if (optIdx < 0 || optIdx >= maxOpts) return;
        e.preventDefault();
        setResponses((prev) => {
          const existing = prev[rKey] ?? {
            selectedIndices: [],
            numericValue: "",
            markedForReview: false,
            visited: true,
          };
          const nextSelected =
            activeQ.kind === "single"
              ? [optIdx]
              : existing.selectedIndices.includes(optIdx)
              ? existing.selectedIndices.filter((i) => i !== optIdx)
              : [...existing.selectedIndices, optIdx];
          return {
            ...prev,
            [rKey]: {
              ...existing,
              selectedIndices: nextSelected,
              visited: true,
            },
          };
        });
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSubmitModal, safeQuestions, safeCurrentIndex, activePaperId]);

  const subjectsPresent = useMemo(() => {
    const set = new Set<SubjectName>();
    safeQuestions.forEach((q) => {
      if (q?.subject) set.add(q.subject);
    });
    return Array.from(set);
  }, [safeQuestions]);

  const activeSubject = currentQuestion?.subject ?? subjectsPresent[0];

  const { sectionAEntries, sectionBEntries, activeSubjectEntries, currentLocalNumber } =
    useMemo(() => {
      if (!activeSubject) {
        return {
          sectionAEntries: [] as PaletteEntry[],
          sectionBEntries: [] as PaletteEntry[],
          activeSubjectEntries: [] as PaletteEntry[],
          currentLocalNumber: currentIndex + 1,
        };
      }
      const rawA: { question: JeeQuestion; globalIndex: number }[] = [];
      const rawB: { question: JeeQuestion; globalIndex: number }[] = [];
      safeQuestions.forEach((q, idx) => {
        if (!q || q.subject !== activeSubject) return;
        const normalizedSec = normalizeSectionCode(q.section).toUpperCase();
        if (q.kind === "numeric" || normalizedSec === "B") {
          rawB.push({ question: q, globalIndex: idx });
        } else {
          rawA.push({ question: q, globalIndex: idx });
        }
      });
      const secA: PaletteEntry[] = rawA.map((item, i) => ({
        ...item,
        localNumber: i + 1,
      }));
      const secB: PaletteEntry[] = rawB.map((item, i) => ({
        ...item,
        localNumber: secA.length + i + 1,
      }));
      const combined = [...secA, ...secB];
      const currentEntry = combined.find((e) => e.globalIndex === currentIndex);
      return {
        sectionAEntries: secA,
        sectionBEntries: secB,
        activeSubjectEntries: combined,
        currentLocalNumber: currentEntry?.localNumber ?? 1,
      };
    }, [safeQuestions, activeSubject, currentIndex]);

  const computeCounts = (list: JeeQuestion[]) => {
    const counts = {
      answered: 0,
      notAnswered: 0,
      marked: 0,
      answeredMarked: 0,
      notVisited: 0,
    };
    list.forEach((q) => {
      if (!q?.id) return;
      const status = getPaletteStatus(getRespForQuestion(responses, q));
      if (status === "answered") counts.answered++;
      else if (status === "not-answered") counts.notAnswered++;
      else if (status === "marked") counts.marked++;
      else if (status === "answered-marked") counts.answeredMarked++;
      else counts.notVisited++;
    });
    return counts;
  };

  const overallCounts = useMemo(
    () => computeCounts(safeQuestions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [safeQuestions, responses, activePaperId]
  );

  const subjectPaletteCounts = useMemo(
    () => computeCounts(activeSubjectEntries.map((e) => e.question)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeSubjectEntries, responses, activePaperId]
  );

  const subjectSummaryList = useMemo(() => {
    return subjectsPresent.map((subj) => {
      const qs = safeQuestions.filter((q) => q.subject === subj);
      const answered = qs.filter((q) => {
        const s = getPaletteStatus(getRespForQuestion(responses, q));
        return s === "answered" || s === "answered-marked";
      }).length;
      return { subject: subj, answered, total: qs.length };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectsPresent, safeQuestions, responses, activePaperId]);

  // Clear cached blob URLs when leaving the gated exam screen
  useEffect(() => {
    if (!isGatedMode) return;
    return () => {
      clearProtectedImageCache();
    };
  }, [isGatedMode]);

  // Lazy-load current question and prefetch ONLY the next 2 questions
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

    const nextTwoUrls: string[] = [];
    for (let offset = 1; offset <= 2; offset++) {
      nextTwoUrls.push(...collectQuestionImages(safeQuestions[currentIndex + offset]));
    }

    const gatedNextTwo = nextTwoUrls.filter(isProtectedApiImageUrl);
    if (gatedNextTwo.length > 0) {
      prefetchProtectedImages(gatedNextTwo, getAuthHeaders, true);
    }
  }, [isGatedMode, safeQuestions, currentIndex, getAuthHeaders]);

  const totalAnsweredCount =
    overallCounts.answered + overallCounts.answeredMarked;
  const isStillLoadingSubjects =
    isGatedMode && (gatedLoadingPhy || gatedLoadingSubjects.length > 0);
  const targetAttemptCount =
    isGatedMode &&
    config.subject === "All" &&
    metaToAttempt > 0 &&
    metaToAttempt < expectedPaletteCount
      ? metaToAttempt
      : expectedPaletteCount;
  const allQuestionsAnswered =
    !isStillLoadingSubjects &&
    targetAttemptCount > 0 &&
    totalAnsweredCount >= targetAttemptCount;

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
        (getRespForQuestion(responses, q)?.numericValue ?? "").trim().length > 0
    ).length;
    const totalAttemptedInSubj = subjNumericals.filter(
      (q) => (getRespForQuestion(responses, q)?.numericValue ?? "").trim().length > 0
    ).length;
    return {
      totalOffered: subjNumericals.length,
      attemptedOtherCount,
      totalAttemptedInSubj,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeQuestions, currentSubject, currentQuestionId, responses, activePaperId]);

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

  const currentResp: QuestionResponse = responses[currentRespKey] ?? {
    selectedIndices: [],
    numericValue: "",
    markedForReview: false,
    visited: true,
  };

  const currentSectionARule = getGatedSectionRule(gatedMeta, activeSubject, "A");
  const currentSectionBRule = getGatedSectionRule(gatedMeta, activeSubject, "B");
  const hasGatedSectionMeta = Boolean(
    isGatedMode &&
      gatedMeta?.sections &&
      !Array.isArray(gatedMeta.sections)
  );
  const currentQuestionSectionRule = getGatedSectionRule(
    gatedMeta,
    currentQuestion.subject,
    currentQuestion.section || "A"
  );
  const effectiveNumericalLimit = hasGatedSectionMeta
    ? currentSectionBRule && currentSectionBRule.attempt < currentSectionBRule.count
      ? currentSectionBRule.attempt
      : null
    : numericalLimit;

  // For gated papers with optional sections, server scores the first <attempt> attempted
  // in question-number order — never hard-block typing so students can revise freely.
  const isNumericLockedByNta =
    !hasGatedSectionMeta &&
    currentQuestion.kind === "numeric" &&
    effectiveNumericalLimit !== null &&
    subjectNumericalStats.totalOffered > effectiveNumericalLimit &&
    subjectNumericalStats.attemptedOtherCount >= effectiveNumericalLimit;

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
      [currentRespKey]: {
        ...(prev[currentRespKey] ?? {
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

  const toggleFullscreen = () => {
    if (typeof document === "undefined") return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => undefined);
    } else {
      document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  };

  // Timer warning thresholds: amber under 10 min, red under 5 min
  const isWarningTime =
    config.timed && remainingSeconds <= 600 && remainingSeconds > 300;
  const isCriticalTime = config.timed && remainingSeconds <= 300;
  const isBookmarked = safeBookmarkedIds.includes(currentQuestion.id);
  const currentSubjectLabel = activeSubject || currentQuestion.subject;
  const subjectAnsweredTotal =
    subjectPaletteCounts.answered + subjectPaletteCounts.answeredMarked;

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

  const renderPaletteContent = (isDrawer: boolean) => (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-bold text-[#141414] dark:text-[#F4F3EF] truncate">
            Question Map · {currentSubjectLabel}
          </h3>
          <p className="text-[11px] font-medium text-[#141414]/55 dark:text-[#F4F3EF]/55">
            {subjectAnsweredTotal} of {activeSubjectEntries.length} answered in{" "}
            {currentSubjectLabel}
          </p>
        </div>
        {isDrawer && (
          <button
            type="button"
            onClick={() => setShowPaletteMobile(false)}
            aria-label="Close question palette"
            className="p-1.5 rounded-lg bg-black/6 dark:bg-white/10 hover:bg-black/12 dark:hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Subject Breakdown Switcher inside Question Map */}
      {subjectSummaryList.length > 1 && (
        <div className="grid grid-cols-3 gap-1.5">
          {subjectSummaryList.map((item) => {
            const active = item.subject === currentSubjectLabel;
            const shortName =
              item.subject === "Mathematics" ? "Maths" : item.subject;
            return (
              <button
                key={item.subject}
                type="button"
                onClick={() => jumpToSubject(item.subject)}
                className={`px-2 py-1.5 rounded-xl text-[10px] font-bold border transition-colors cursor-pointer text-center ${
                  active
                    ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0B0C] border-transparent"
                    : "bg-black/4 dark:bg-white/5 border-black/8 dark:border-white/10 text-[#141414]/75 dark:text-[#F4F3EF]/75 hover:border-black/20 dark:hover:border-white/25"
                }`}
              >
                <div className="truncate">{shortName}</div>
                <div className="font-mono-num opacity-75">
                  {item.answered}/{item.total}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* NTA Status Legend (per-subject counts) */}
      <div className="grid grid-cols-2 gap-2 text-[11px] font-medium text-[#141414]/75 dark:text-[#F4F3EF]/75">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-[#00C4A7] shrink-0" />
          <span>Answered ({subjectPaletteCounts.answered})</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-[#FF2A1F] shrink-0" />
          <span>Not Answered ({subjectPaletteCounts.notAnswered})</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-[#7C5CFF] shrink-0" />
          <span>Marked ({subjectPaletteCounts.marked})</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-[#7C5CFF] ring-2 ring-[#00C4A7] shrink-0" />
          <span>Ans & Marked ({subjectPaletteCounts.answeredMarked})</span>
        </div>
        <div className="flex items-center gap-2 col-span-2">
          <span className="w-3 h-3 rounded bg-black/15 dark:bg-white/15 shrink-0" />
          <span>Not Visited ({subjectPaletteCounts.notVisited})</span>
        </div>
      </div>

      {/* Grouped Section A & Section B Grid */}
      <div className="space-y-4 pt-3 border-t border-black/8 dark:border-white/10">
        {sectionAEntries.length > 0 && (
          <div className="space-y-2">
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#141414]/60 dark:text-[#F4F3EF]/60">
                <span>Section A (MCQ)</span>
                <span className="font-mono-num">
                  {isStillLoadingSubjects
                    ? currentSectionARule?.count ?? sectionAEntries.length
                    : sectionAEntries.length}{" "}
                  Qs
                </span>
              </div>
              {currentSectionARule &&
                currentSectionARule.attempt < currentSectionARule.count && (
                  <p className="text-[11px] font-semibold text-[#FFC21A]">
                    Attempt any {currentSectionARule.attempt} of{" "}
                    {currentSectionARule.count}
                  </p>
                )}
            </div>
            <div className="grid grid-cols-5 gap-2">
              {sectionAEntries.map((entry) => {
                const status = getPaletteStatus(getRespForQuestion(responses, entry.question));
                const isCurrent = entry.globalIndex === safeCurrentIndex;
                return (
                  <button
                    key={`${activePaperId}:A:${entry.question.id}:${entry.globalIndex}`}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(entry.globalIndex);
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
                    {entry.localNumber}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {sectionBEntries.length > 0 && (
          <div className="space-y-2">
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#141414]/60 dark:text-[#F4F3EF]/60">
                <span>
                  {sectionBEntries.every((e) => e.question.kind === "numeric")
                    ? "Section B (Numerical)"
                    : sectionBEntries.every((e) => e.question.kind !== "numeric")
                    ? "Section B (MCQ)"
                    : "Section B"}
                </span>
                <span className="font-mono-num">
                  {isStillLoadingSubjects
                    ? currentSectionBRule?.count ?? sectionBEntries.length
                    : sectionBEntries.length}{" "}
                  Qs
                </span>
              </div>
              {currentSectionBRule &&
                currentSectionBRule.attempt < currentSectionBRule.count && (
                  <p className="text-[11px] font-semibold text-[#FFC21A]">
                    Attempt any {currentSectionBRule.attempt} of{" "}
                    {currentSectionBRule.count}
                  </p>
                )}
            </div>
            <div className="grid grid-cols-5 gap-2">
              {sectionBEntries.map((entry) => {
                const status = getPaletteStatus(getRespForQuestion(responses, entry.question));
                const isCurrent = entry.globalIndex === safeCurrentIndex;
                return (
                  <button
                    key={`${activePaperId}:B:${entry.question.id}:${entry.globalIndex}`}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(entry.globalIndex);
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
                    {entry.localNumber}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isGatedMode && gatedLoadingSubjects.includes(currentSubjectLabel) && (
          <div className="text-[11px] font-semibold text-[#2E8BFF] animate-pulse">
            Loading remaining {currentSubjectLabel} questions…
          </div>
        )}
      </div>

      {/* Keyboard shortcut legend on desktop */}
      {!isDrawer && (
        <div className="hidden lg:flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[10px] font-semibold text-[#141414]/45 dark:text-[#F4F3EF]/45 pt-1">
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-black/8 dark:bg-white/10 font-mono-num">
              1–4 / A–D
            </kbd>{" "}
            Select
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-black/8 dark:bg-white/10 font-mono-num">
              N
            </kbd>{" "}
            Next
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-black/8 dark:bg-white/10 font-mono-num">
              P
            </kbd>{" "}
            Prev
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-black/8 dark:bg-white/10 font-mono-num">
              M
            </kbd>{" "}
            Mark
          </span>
        </div>
      )}

      <button
        type="button"
        onClick={onExit}
        className="w-full py-2.5 rounded-xl border border-black/12 dark:border-white/15 text-xs font-semibold text-[#141414]/70 dark:text-[#F4F3EF]/70 hover:text-[#FF2A1F] transition-colors cursor-pointer"
      >
        Exit Without Submitting
      </button>
    </>
  );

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
                ·{" "}
                {isGatedMode &&
                config.subject === "All" &&
                metaToAttempt > 0 &&
                metaToAttempt < expectedPaletteCount
                  ? `${expectedPaletteCount} Questions · Attempt ${metaToAttempt}`
                  : `${expectedPaletteCount} Questions`}
              </span>
              {isGatedMode ? (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#00C4A7]/18 text-[#00C4A7]">
                  {gatedMeta?.free ? "Free Preview" : "Official Paper"}
                </span>
              ) : isAdvPublicMode ? (
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                    isPracticeOnly
                      ? "bg-[#FFC21A]/20 text-[#9A6B00] dark:text-[#FFC21A]"
                      : "bg-[#00C4A7]/18 text-[#00A88F] dark:text-[#00C4A7]"
                  }`}
                >
                  {isPracticeOnly
                    ? "Key pending · Practice Mode"
                    : "Cropped · Auto-Graded"}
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
              className={`px-3 sm:px-3.5 py-2 rounded-xl border font-mono-num text-xs sm:text-sm font-bold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                isCriticalTime
                  ? "bg-[#FF2A1F]/18 border-[#FF2A1F] text-[#FF2A1F] animate-pulse"
                  : isWarningTime
                  ? "bg-[#FFC21A]/20 border-[#FFC21A] text-[#B88200] dark:text-[#FFC21A]"
                  : "glass-panel text-[#141414] dark:text-[#F4F3EF]"
              }`}
            >
              {config.timed ? (
                <>
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>{formatClock(remainingSeconds)}</span>
                </>
              ) : (
                <>
                  <InfinityIcon className="w-4 h-4 text-[#00C4A7] shrink-0" />
                  <span>Untimed · {formatClock(elapsedSeconds)}</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
              aria-label={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
              className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl glass-panel flex items-center justify-center text-[#141414]/80 dark:text-[#F4F3EF]/80 hover:text-[#2E8BFF] transition-colors cursor-pointer shrink-0"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            <motion.button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              whileTap={reducedMotion ? undefined : { scale: 0.96 }}
              transition={PIECE_MOTION.tight}
              className={`h-9 sm:h-10 px-3.5 sm:px-4 rounded-xl text-[#141414] text-xs sm:text-sm font-bold flex items-center gap-1.5 hover:brightness-105 transition cursor-pointer whitespace-nowrap ${
                isPracticeOnly ? "bg-[#FFC21A]" : "bg-[#00C4A7]"
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isPracticeOnly ? "Finish Practice" : "Submit Test"}</span>
            </motion.button>
          </div>
        </div>
      </div>

      {/* Main Two-Zone CBT Workspace */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 pb-28 lg:pb-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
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
            </div>
          </div>

          {/* Top Horizontal Question Strip (synced with active subject Section A & B palette) */}
          {activeSubjectEntries.length >= 1 && (
            <div
              ref={activeStripRef}
              aria-label={`${currentSubjectLabel} question strip`}
              className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
            >
              {activeSubjectEntries.map((entry) => {
                const status = getPaletteStatus(getRespForQuestion(responses, entry.question));
                const isCurrent = entry.globalIndex === safeCurrentIndex;
                const statusLabel = isCurrent
                  ? "Current"
                  : status === "answered"
                  ? "Answered"
                  : status === "answered-marked"
                  ? "Answered & Marked"
                  : status === "marked"
                  ? "Marked"
                  : status === "not-answered"
                  ? "Visited (Not Answered)"
                  : "Not Visited";
                return (
                  <button
                    key={`${activePaperId}:strip:${entry.question.id}:${entry.globalIndex}`}
                    type="button"
                    data-strip-qid={entry.question.id}
                    onClick={() => setCurrentIndex(entry.globalIndex)}
                    title={`Q${entry.localNumber} · ${statusLabel}`}
                    aria-label={`Jump to question ${entry.localNumber} (${statusLabel})`}
                    aria-current={isCurrent ? "true" : undefined}
                    className={`h-8 min-w-[2.1rem] px-2 rounded-lg font-mono-num text-xs font-bold border shrink-0 transition-transform cursor-pointer ${paletteDotClass(
                      status
                    )} ${
                      isCurrent
                        ? "ring-2 ring-offset-1 ring-[#2E8BFF] dark:ring-offset-black scale-105"
                        : "opacity-85 hover:opacity-100"
                    }`}
                  >
                    {entry.localNumber}
                  </button>
                );
              })}
            </div>
          )}

          {/* Question Card (strict composite key guarantees React never reuses stale DOM/image state) */}
          <motion.div
            key={questionCompositeKey}
            initial={reducedMotion ? { opacity: 0.92 } : { opacity: 0.88, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
            className="glass-panel-strong rounded-[26px] p-5 sm:p-7 space-y-6"
          >
              {/* Question Header (clean ExamGOAL-style layout matching reference) */}
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-black/8 dark:border-white/10">
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    aria-label={`Question ${currentLocalNumber} of ${activeSubjectEntries.length}`}
                    className="w-10 h-10 rounded-xl bg-[#2E8BFF] text-white font-mono-num text-sm font-bold flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(46,139,255,0.28)]"
                  >
                    {currentLocalNumber}
                  </span>

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.08] text-[#141414]/80 dark:text-[#F4F3EF]/85">
                        <FileText className="w-3 h-3 opacity-65 shrink-0" />
                        <span className="truncate">
                          {config.exam} {config.year} · {config.shift}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.08] text-[#141414]/80 dark:text-[#F4F3EF]/85">
                        <ListChecks className="w-3 h-3 opacity-65 shrink-0" />
                        <span>
                          {currentQuestion.kind === "single"
                            ? "MCQ Single Answer"
                            : currentQuestion.kind === "multi"
                            ? "Multiple Correct"
                            : "Numerical Value"}
                        </span>
                      </span>
                      {currentQuestion.section && (
                        <span className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.08] text-[#141414]/70 dark:text-[#F4F3EF]/75">
                          {formatSectionLabel(currentQuestion.section)}
                        </span>
                      )}
                      {currentQuestionSectionRule &&
                        currentQuestionSectionRule.attempt <
                          currentQuestionSectionRule.count && (
                          <span className="text-[11px] font-bold px-2 py-1 rounded-lg bg-[#FFC21A]/18 text-[#9A6B00] dark:text-[#FFC21A]">
                            Attempt any {currentQuestionSectionRule.attempt} of{" "}
                            {currentQuestionSectionRule.count}
                          </span>
                        )}
                      {currentQuestion.isDropped && (
                        <span className="text-[11px] font-bold px-2 py-1 rounded-lg bg-[#00C4A7]/18 text-[#00C4A7]">
                          Dropped by NTA · Bonus +{currentQuestion.marksCorrect}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num font-bold">
                      <span
                        title="Time spent on this question"
                        className="inline-flex items-center gap-1 text-[#141414]/65 dark:text-[#F4F3EF]/70 font-medium"
                      >
                        <Clock className="w-3.5 h-3.5 text-[#2E8BFF]" />
                        <span>
                          {formatClock(questionSecondsMap[currentRespKey] ?? 0)}
                        </span>
                      </span>
                      <span title="Marking scheme" className="inline-flex items-center gap-1">
                        <span className="text-[#00A88F] dark:text-[#00C4A7]">
                          +{currentQuestion.marksCorrect}
                        </span>
                        <span className="opacity-35">/</span>
                        <span className="text-[#FF2A1F]">
                          {currentQuestion.marksWrong}
                        </span>
                      </span>
                      <span className="text-[11px] font-sans font-medium text-[#141414]/45 dark:text-[#F4F3EF]/45">
                        {currentLocalNumber} of {activeSubjectEntries.length}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {currentQuestion.imageUrl &&
                    !isSolutionImagePath(currentQuestion.imageUrl) && (
                      <button
                        type="button"
                        onClick={() => setMaskImageFooter((v) => !v)}
                        title={
                          maskImageFooter
                            ? "Footer masked (click to reveal)"
                            : "Mask bottom footer line during active test"
                        }
                        aria-label={
                          maskImageFooter
                            ? "Show bottom of question image"
                            : "Mask bottom of question image"
                        }
                        aria-pressed={maskImageFooter}
                        className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                          maskImageFooter
                            ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0B0C]"
                            : "text-[#141414]/60 dark:text-[#F4F3EF]/65 hover:bg-black/6 dark:hover:bg-white/10"
                        }`}
                      >
                        {maskImageFooter ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    )}

                  {!config.timed && !isGatedMode && currentQuestion.formulaHint && (
                    <button
                      type="button"
                      onClick={() => setShowHintCard((v) => !v)}
                      title={showHintCard ? "Hide Hint" : "Formula Hint"}
                      aria-label={showHintCard ? "Hide Hint" : "Formula Hint"}
                      className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                        showHintCard
                          ? "bg-[#FFC21A] text-[#141414]"
                          : "text-[#946800] dark:text-[#FFC21A] hover:bg-[#FFC21A]/15"
                      }`}
                    >
                      <Lightbulb className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onToggleBookmark(currentQuestion.id)}
                    title={isBookmarked ? "Saved to bookmarks" : "Save question"}
                    aria-label={isBookmarked ? "Remove bookmark" : "Bookmark question"}
                    className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                      isBookmarked
                        ? "bg-[#FFC21A]/20 text-[#946800] dark:text-[#FFC21A]"
                        : "text-[#141414]/60 dark:text-[#F4F3EF]/65 hover:bg-black/6 dark:hover:bg-white/10"
                    }`}
                  >
                    {isBookmarked ? (
                      <BookmarkCheck className="w-4 h-4" />
                    ) : (
                      <Bookmark className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentResponse({
                        markedForReview: !currentResp.markedForReview,
                      })
                    }
                    title={
                      currentResp.markedForReview
                        ? "Unmark for review"
                        : "Mark for review"
                    }
                    aria-label={
                      currentResp.markedForReview
                        ? "Unmark for review"
                        : "Mark for review"
                    }
                    aria-pressed={currentResp.markedForReview}
                    className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                      currentResp.markedForReview
                        ? "bg-[#7C5CFF]/18 text-[#7C5CFF]"
                        : "text-[#141414]/60 dark:text-[#F4F3EF]/65 hover:bg-black/6 dark:hover:bg-white/10"
                    }`}
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Question Statement (text mode, stripped of any leaked answer lines during active test) */}
              {!isGatedMode &&
                sanitizeActiveQuestionText(currentQuestion.prompt) && (
                  <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-white/[0.03] px-5 py-4 sm:px-6 sm:py-5">
                    <p className="text-base sm:text-[17px] font-medium text-[#141414] dark:text-[#F4F3EF] leading-relaxed whitespace-pre-line">
                      {sanitizeActiveQuestionText(currentQuestion.prompt)}
                    </p>
                  </div>
                )}

              {/* Question Image (watermarked, capped height against full-page scans, solution paths blocked, full image restored in review) */}
              {currentQuestion.imageUrl &&
                (isSolutionImagePath(currentQuestion.imageUrl) ? (
                  <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/15 bg-black/[0.02] dark:bg-white/[0.03] px-5 py-6 text-center text-xs sm:text-sm font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
                    Question image unavailable (solution/answer sheet hidden during active test).
                  </div>
                ) : isGatedMode ? (
                  <ProtectedQuestionImage
                    key={`${questionCompositeKey}:stem:${currentQuestion.imageUrl}`}
                    src={currentQuestion.imageUrl}
                    alt={`Question ${currentLocalNumber} (${currentQuestion.subject})`}
                    watermarkText={userWatermark}
                    maxHeightClassName="max-h-[420px] sm:max-h-[480px]"
                    hideAnswerBanner={true}
                    cropBottomPx={
                      currentQuestion.answerCropBottomPx ??
                      gatedMeta?.answerCropBottomPx ??
                      0
                    }
                    forceBottomMaskPct={maskImageFooter ? 12 : 0}
                    getAuthHeaders={getAuthHeaders}
                  />
                ) : (
                  <ProtectedQuestionImage
                    key={`${questionCompositeKey}:stem:${currentQuestion.imageUrl}`}
                    src={currentQuestion.imageUrl}
                    alt={`Figure for Question ${currentLocalNumber} (${currentQuestion.subject})`}
                    maxHeightClassName="max-h-[420px] sm:max-h-[480px]"
                    hideAnswerBanner={!isAdvPublicMode}
                    cropBottomPx={currentQuestion.answerCropBottomPx ?? 0}
                    forceBottomMaskPct={maskImageFooter ? 12 : 0}
                  />
                ))}

              {/* Optional Untimed Formula Hint (no solution/answer shown until submission or review mode) */}
              {showHintCard &&
                !config.timed &&
                !isGatedMode &&
                currentQuestion.formulaHint && (
                  <div className="w-full rounded-2xl bg-[#FFC21A] text-[#141414] p-4 sm:p-5">
                    <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                      Formula Hint
                      {currentQuestion.formulaHintTitle
                        ? ` · ${currentQuestion.formulaHintTitle}`
                        : ""}
                    </div>
                    <div className="mt-1 font-mono-num text-sm font-semibold">
                      {sanitizeActiveQuestionText(currentQuestion.formulaHint)}
                    </div>
                  </div>
                )}

              {/* Answer Input Area */}
              {currentQuestion.kind === "numeric" ? (
                <div key={`${questionCompositeKey}:numeric`} className="space-y-3 max-w-sm">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`num-input-${currentQuestion.id}`}
                      className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 block"
                    >
                      Numerical Value Response
                    </label>
                    {currentQuestionSectionRule &&
                      currentQuestionSectionRule.attempt <
                        currentQuestionSectionRule.count && (
                        <span className="font-mono-num text-[11px] font-bold text-[#FFC21A]">
                          Attempt any {currentQuestionSectionRule.attempt} of{" "}
                          {currentQuestionSectionRule.count}
                        </span>
                      )}
                    {!hasGatedSectionMeta &&
                      effectiveNumericalLimit !== null &&
                      subjectNumericalStats.totalOffered >
                        effectiveNumericalLimit && (
                        <span className="font-mono-num text-[11px] font-bold text-[#FFC21A]">
                          Section B: {subjectNumericalStats.totalAttemptedInSubj}/
                          {effectiveNumericalLimit} attempted
                        </span>
                      )}
                  </div>
                  {hasGatedSectionMeta &&
                    currentQuestionSectionRule &&
                    currentQuestionSectionRule.attempt <
                      currentQuestionSectionRule.count &&
                    subjectNumericalStats.totalAttemptedInSubj >
                      currentQuestionSectionRule.attempt && (
                      <div className="p-2.5 rounded-xl bg-[#FFC21A]/15 border border-[#FFC21A]/40 text-xs font-medium text-[#9A6B00] dark:text-[#FFC21A]">
                        You have entered{" "}
                        {subjectNumericalStats.totalAttemptedInSubj} answers in
                        this section. The first{" "}
                        {currentQuestionSectionRule.attempt} attempted in
                        question order will be counted.
                      </div>
                    )}
                  {sectionBLockNotice && (
                    <div className="p-2.5 rounded-xl bg-[#FF2A1F]/14 border border-[#FF2A1F]/40 text-xs font-semibold text-[#FF2A1F]">
                      {sectionBLockNotice}
                    </div>
                  )}
                  <input
                    id={`num-input-${currentQuestion.id}`}
                    type="text"
                    inputMode="decimal"
                    readOnly={isNumericLockedByNta}
                    value={currentResp.numericValue}
                    onChange={(e) =>
                      updateCurrentResponse({
                        numericValue: sanitizeNumericInput(e.target.value),
                      })
                    }
                    placeholder={
                      isNumericLockedByNta
                        ? `Limit of ${numericalLimit} numericals reached`
                        : "Enter number (e.g. -2.5)"
                    }
                    className="w-full h-12 px-4 rounded-xl bg-white/85 dark:bg-[#161618] border border-black/15 dark:border-white/20 font-mono-num text-lg font-bold tracking-wide text-[#141414] dark:text-[#F4F3EF] focus:outline-none focus:ring-2 focus:ring-[#2E8BFF] read-only:opacity-60"
                  />
                  {/* NTA-Style On-Screen Numeric Keypad */}
                  <div className="rounded-2xl p-2.5 bg-black/4 dark:bg-white/4 border border-black/8 dark:border-white/10 grid grid-cols-4 gap-2">
                    {["7", "8", "9", "BACK", "4", "5", "6", "-", "1", "2", "3", "."].map(
                      (key) => {
                        const handleKey = () => {
                          const cur = currentResp.numericValue;
                          if (key === "BACK") {
                            updateCurrentResponse({
                              numericValue: cur.slice(0, -1),
                            });
                          } else if (key === "-") {
                            const toggled = cur.startsWith("-")
                              ? cur.slice(1)
                              : `-${cur}`;
                            updateCurrentResponse({
                              numericValue: sanitizeNumericInput(toggled),
                            });
                          } else if (key === ".") {
                            if (cur.includes(".")) return;
                            updateCurrentResponse({
                              numericValue: cur === "" || cur === "-" ? `${cur}0.` : `${cur}.`,
                            });
                          } else {
                            updateCurrentResponse({
                              numericValue: sanitizeNumericInput(cur + key),
                            });
                          }
                        };
                        return (
                          <button
                            key={key}
                            type="button"
                            disabled={isNumericLockedByNta && key !== "BACK"}
                            onClick={handleKey}
                            aria-label={
                              key === "BACK"
                                ? "Backspace"
                                : key === "-"
                                ? "Minus sign"
                                : key === "."
                                ? "Decimal point"
                                : `Digit ${key}`
                            }
                            className={`h-11 rounded-xl font-mono-num text-sm font-bold flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              key === "BACK"
                                ? "bg-[#FFC21A]/18 text-[#946800] dark:text-[#FFC21A] hover:bg-[#FFC21A]/28"
                                : key === "-" || key === "."
                                ? "bg-black/8 dark:bg-white/14 hover:bg-black/14 dark:hover:bg-white/20 text-[#141414] dark:text-[#F4F3EF]"
                                : "bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/18 text-[#141414] dark:text-[#F4F3EF] border border-black/8 dark:border-white/10"
                            }`}
                          >
                            {key === "BACK" ? <Delete className="w-4 h-4" /> : key}
                          </button>
                        );
                      }
                    )}
                    <button
                      type="button"
                      disabled={isNumericLockedByNta}
                      onClick={() =>
                        updateCurrentResponse({
                          numericValue: sanitizeNumericInput(
                            currentResp.numericValue + "0"
                          ),
                        })
                      }
                      className="col-span-2 h-11 rounded-xl bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/18 border border-black/8 dark:border-white/10 font-mono-num text-sm font-bold text-[#141414] dark:text-[#F4F3EF] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      0
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCurrentResponse({ numericValue: "" })}
                      className="col-span-2 h-11 rounded-xl bg-[#FF2A1F]/14 hover:bg-[#FF2A1F]/22 text-[#FF2A1F] text-xs font-bold cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              ) : (() => {
                const rawOptions = Array.isArray(currentQuestion.options)
                  ? currentQuestion.options
                  : [];
                const hasRealOptions = rawOptions.some(
                  (opt) => typeof opt === "string" && opt.trim().length > 0
                );
                const anyOptionIsImage =
                  hasRealOptions && rawOptions.some(isImageOptionValue);

                if (!hasRealOptions) {
                  // Options are inside the cropped image (or empty): render selectable 2x2 A/B/C/D buttons
                  return (
                    <div key={`${questionCompositeKey}:options-blank`} className="space-y-2.5">
                      <div className="text-xs font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
                        {currentQuestion.kind === "multi"
                          ? "Select one or more answers:"
                          : "Select your answer:"}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {["A", "B", "C", "D"].map((letter, idx) => {
                          const selected = currentResp.selectedIndices.includes(idx);
                          return (
                            <motion.button
                              key={`${questionCompositeKey}-opt-btn-${letter}`}
                              type="button"
                              onClick={() => toggleOption(idx)}
                              aria-pressed={selected}
                              aria-label={`Select Option ${letter}`}
                              whileTap={reducedMotion ? undefined : { scale: 0.985 }}
                              transition={PIECE_MOTION.tight}
                              className={`w-full min-h-[58px] px-4 py-3.5 rounded-2xl text-left flex items-center gap-3.5 transition-all cursor-pointer ${
                                selected
                                  ? "bg-[#2E8BFF]/[0.08] dark:bg-[#2E8BFF]/15 border-2 border-[#2E8BFF] text-[#141414] dark:text-[#F4F3EF] shadow-[0_4px_16px_rgba(46,139,255,0.14)]"
                                  : "bg-white dark:bg-white/[0.04] border border-black/10 dark:border-white/12 text-[#141414] dark:text-[#F4F3EF] hover:border-[#2E8BFF]/50"
                              }`}
                            >
                              <span
                                className={`w-9 h-9 rounded-full flex items-center justify-center font-mono-num text-sm font-bold shrink-0 transition-colors ${
                                  selected
                                    ? "bg-[#2E8BFF] text-white"
                                    : "bg-black/[0.06] dark:bg-white/10 text-[#141414] dark:text-[#F4F3EF]"
                                }`}
                              >
                                {letter}
                              </span>
                              <span className="text-[15px] font-medium">
                                Option {letter}
                              </span>
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={`${questionCompositeKey}:options`} className="space-y-2.5">
                    <div className="text-xs font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
                      {currentQuestion.kind === "multi"
                        ? "Select one or more options:"
                        : "Select your answer:"}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {rawOptions.map((opt, idx) => {
                        const letter = String.fromCharCode(65 + idx);
                        const selected = currentResp.selectedIndices.includes(idx);
                        const optIsImage =
                          isImageOptionValue(opt) ||
                          (anyOptionIsImage && !opt.trim());
                        const cleanText = optIsImage
                          ? ""
                          : sanitizeActiveQuestionText(opt);
                        return (
                          <motion.button
                            key={`${questionCompositeKey}-opt-${idx}`}
                            type="button"
                            onClick={() => toggleOption(idx)}
                            aria-pressed={selected}
                            whileTap={reducedMotion ? undefined : { scale: 0.985 }}
                            transition={PIECE_MOTION.tight}
                            className={`w-full min-h-[58px] px-4 py-3.5 rounded-2xl text-left flex ${
                              optIsImage ? "items-start" : "items-center"
                            } gap-3.5 transition-all cursor-pointer ${
                              selected
                                ? "bg-[#2E8BFF]/[0.08] dark:bg-[#2E8BFF]/15 border-2 border-[#2E8BFF] text-[#141414] dark:text-[#F4F3EF] shadow-[0_4px_16px_rgba(46,139,255,0.14)]"
                                : "bg-white dark:bg-white/[0.04] border border-black/10 dark:border-white/12 text-[#141414] dark:text-[#F4F3EF] hover:border-[#2E8BFF]/50"
                            }`}
                          >
                            <span
                              className={`w-9 h-9 rounded-full flex items-center justify-center font-mono-num text-sm font-bold shrink-0 transition-colors ${
                                selected
                                  ? "bg-[#2E8BFF] text-white"
                                  : "bg-black/[0.06] dark:bg-white/10 text-[#141414] dark:text-[#F4F3EF]"
                              }`}
                            >
                              {letter}
                            </span>
                            {optIsImage ? (
                              <div className="flex-1 min-w-0">
                                <ProtectedQuestionImage
                                  key={`${questionCompositeKey}:opt-img:${idx}:${opt}`}
                                  src={opt}
                                  alt={`Option ${letter}`}
                                  getAuthHeaders={isGatedMode ? getAuthHeaders : undefined}
                                  className="p-2 rounded-xl"
                                />
                              </div>
                            ) : (
                              <span className="text-[15px] font-medium leading-snug">
                                {cleanText || `Option ${letter}`}
                              </span>
                            )}
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Desktop Bottom NTA CBT Control Bar */}
              <div className="hidden lg:flex pt-4 border-t border-black/8 dark:border-white/10 flex-wrap items-center justify-between gap-2.5">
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

              {/* Mobile inline Clear button (kept inside card, above sticky bar) */}
              <div className="flex lg:hidden justify-end pt-2 border-t border-black/8 dark:border-white/10">
                <button
                  type="button"
                  onClick={handleClear}
                  className="h-9 px-3 rounded-xl glass-panel text-xs font-semibold flex items-center gap-1.5 text-[#FF2A1F] cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Clear Response</span>
                </button>
              </div>
          </motion.div>
        </div>

        {/* Desktop Right Question Navigator Palette */}
        <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 glass-panel-strong rounded-[26px] p-5 space-y-5 lg:sticky lg:top-20">
          {renderPaletteContent(false)}
        </aside>
      </div>

      {/* Mobile Floating Palette Toggle Button */}
      <button
        type="button"
        onClick={() => setShowPaletteMobile(true)}
        aria-label="Open question palette"
        className="lg:hidden fixed right-4 bottom-20 z-30 h-11 px-4 rounded-full bg-[#141414] dark:bg-[#1E1F24] text-white border border-white/18 shadow-xl flex items-center gap-2 text-xs font-bold cursor-pointer"
      >
        <Grid className="w-4 h-4 text-[#2E8BFF]" />
        <span className="font-mono-num">
          {subjectAnsweredTotal}/{activeSubjectEntries.length}
        </span>
      </button>

      {/* Mobile Sticky Bottom Action Bar (Previous, Mark, Save & Next) */}
      <div
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-black/10 dark:border-white/12 px-3 py-2.5 backdrop-blur-xl"
        style={{ backgroundColor: "var(--surface-header)" }}
      >
        <div className="max-w-lg mx-auto grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className="h-11 px-2.5 rounded-xl glass-panel text-xs font-semibold flex items-center justify-center gap-1 disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span>Previous</span>
          </button>

          <button
            type="button"
            onClick={handleMarkAndNext}
            className="h-11 px-2.5 rounded-xl bg-[#7C5CFF] text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5 shrink-0" />
            <span>Mark</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAndNext}
            className="h-11 px-2.5 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <span className="truncate">
              {currentIndex === safeQuestions.length - 1 ? "Save" : "Save & Next"}
            </span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>

      {/* Mobile Question Palette Bottom Drawer */}
      <AnimatePresence>
        {showPaletteMobile && (
          <div className="lg:hidden fixed inset-0 z-50 flex items-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowPaletteMobile(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={reducedMotion ? { opacity: 0 } : { y: "100%" }}
              animate={reducedMotion ? { opacity: 1 } : { y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { y: "100%" }}
              transition={PIECE_MOTION.responsive}
              className="relative w-full max-h-[80vh] overflow-y-auto glass-panel-strong rounded-t-[26px] border-t border-black/10 dark:border-white/15 p-5 pb-7 space-y-4 shadow-2xl"
              role="dialog"
              aria-modal="true"
              aria-label={`${currentSubjectLabel} question palette`}
            >
              <div className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20 mx-auto -mt-1 mb-1" />
              {renderPaletteContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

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
                  {isPracticeOnly
                    ? `Finish ${config.exam} Practice?`
                    : allQuestionsAnswered
                    ? `All Questions Done — Submit ${config.exam}?`
                    : `Submit ${config.exam} Test?`}
                </h3>
              </div>

              <p className="mt-2 text-sm text-[#141414]/70 dark:text-[#F4F3EF]/70">
                {isPracticeOnly
                  ? "Answer key is pending for this paper. Auto-grading and scoring are disabled — finish to return to the paper selector."
                  : allQuestionsAnswered
                  ? "Every question in this mock has been answered. Submit now to lock in your score and view your report."
                  : "Review your response summary before locking in your score."}
              </p>

              <div className="mt-4 flex items-center justify-between text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65">
                <span>Overall Summary (All Subjects)</span>
                <span className="font-mono-num">
                  {totalAnsweredCount} / {safeQuestions.length} Total
                </span>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2.5 text-xs font-semibold">
                <div className="p-3 rounded-xl bg-[#00C4A7]/15 text-[#141414] dark:text-[#F4F3EF]">
                  Answered:{" "}
                  <span className="font-mono-num">
                    {overallCounts.answered + overallCounts.answeredMarked}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#FF2A1F]/15 text-[#141414] dark:text-[#F4F3EF]">
                  Not Answered:{" "}
                  <span className="font-mono-num">
                    {overallCounts.notAnswered}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#7C5CFF]/15 text-[#141414] dark:text-[#F4F3EF]">
                  Marked:{" "}
                  <span className="font-mono-num">
                    {overallCounts.marked + overallCounts.answeredMarked}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-black/6 dark:bg-white/8 text-[#141414] dark:text-[#F4F3EF]">
                  Not Visited:{" "}
                  <span className="font-mono-num">
                    {overallCounts.notVisited}
                  </span>
                </div>
              </div>

              {subjectSummaryList.length > 1 && (
                <div className="mt-3 pt-3 border-t border-black/8 dark:border-white/10 flex flex-wrap gap-2 text-[11px] font-medium text-[#141414]/70 dark:text-[#F4F3EF]/70">
                  {subjectSummaryList.map((item) => (
                    <span
                      key={item.subject}
                      className="px-2.5 py-1 rounded-lg bg-black/5 dark:bg-white/8"
                    >
                      {item.subject}:{" "}
                      <span className="font-mono-num font-bold text-[#141414] dark:text-[#F4F3EF]">
                        {item.answered}/{item.total}
                      </span>
                    </span>
                  ))}
                </div>
              )}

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
                    onSubmitTest(exportResponsesByQId(responses), elapsedSeconds);
                  }}
                  className={`px-5 py-2.5 rounded-xl text-[#141414] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                    isPracticeOnly ? "bg-[#FFC21A]" : "bg-[#00C4A7]"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {isSubmittingGated
                      ? "Grading…"
                      : isPracticeOnly
                      ? "Finish & Exit"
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
