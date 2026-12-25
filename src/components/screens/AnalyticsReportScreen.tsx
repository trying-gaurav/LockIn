import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  MinusCircle,
  RotateCcw,
  XCircle,
} from "lucide-react";
import {
  JeeQuestion,
  QuestionResponse,
  SubjectName,
  TestConfig,
} from "../../data/jeeTypes";
import { FlipCard } from "../swiftpieces/FlipCard";
import { MagneticBackButton } from "../swiftpieces/MagneticBackButton";
import { RingBreakdown, RingSlice } from "../swiftpieces/RingBreakdown";
import { PIECE_MOTION } from "../swiftpieces/motion";
import { EstimatedPercentileCard } from "./EstimatedPercentileCard";
import { ProtectedQuestionImage } from "../ProtectedQuestionImage";
import {
  GatedAuthHeadersInput,
  GatedPaperMeta,
  GatedQuestionPublic,
  GatedScoredPaperPayload,
  buildGatedQuestionKey,
  isImageOptionValue,
} from "../../data/gatedPapers";

interface AnalyticsReportScreenProps {
  config: TestConfig;
  questions: JeeQuestion[];
  responses: Record<string, QuestionResponse>;
  timeSpentSeconds: number;
  bookmarkedIds: string[];
  onToggleBookmark: (questionId: string) => void;
  onRetake: () => void;
  onBackHome: () => void;
  reducedMotion?: boolean;
  gatedMeta?: GatedPaperMeta | null;
  gatedScoreResult?: GatedScoredPaperPayload | null;
  gatedQuestions?: GatedQuestionPublic[];
  userWatermark?: string;
  getAuthHeaders?: () => Promise<GatedAuthHeadersInput>;
}

export function evaluateQuestion(
  q: JeeQuestion,
  resp?: QuestionResponse
): {
  status: "correct" | "incorrect" | "unattempted";
  marks: number;
  isPartial?: boolean;
  isBonus?: boolean;
} {
  // NTA / IIT Dropped or Bonus Question: full positive marks awarded to all candidates
  if (q.isDropped) {
    return { status: "correct", marks: q.marksCorrect, isBonus: true };
  }
  if (q.keyPending) {
    return { status: "unattempted", marks: 0 };
  }

  if (!resp) return { status: "unattempted", marks: 0 };

  if (q.kind === "numeric") {
    const raw = resp.numericValue.trim();
    if (!raw) return { status: "unattempted", marks: 0 };
    const val = parseFloat(raw);
    if (!Number.isFinite(val)) {
      return { status: "incorrect", marks: q.marksWrong };
    }
    if (
      typeof q.numericMin === "number" &&
      typeof q.numericMax === "number" &&
      Number.isFinite(q.numericMin) &&
      Number.isFinite(q.numericMax)
    ) {
      const eps = 1e-6;
      if (val >= q.numericMin - eps && val <= q.numericMax + eps) {
        return { status: "correct", marks: q.marksCorrect };
      }
      return { status: "incorrect", marks: q.marksWrong };
    }
    const target = parseFloat(q.correctNumeric ?? "0");
    const tol = q.numericTolerance ?? 0.05;
    if (Math.abs(val - target) <= tol) {
      return { status: "correct", marks: q.marksCorrect };
    }
    return { status: "incorrect", marks: q.marksWrong };
  }

  if (resp.selectedIndices.length === 0) {
    return { status: "unattempted", marks: 0 };
  }

  const correctSet = new Set(q.correctIndices ?? []);
  const selectedUnique = Array.from(new Set(resp.selectedIndices));
  const selSorted = [...selectedUnique].sort().join(",");
  const ansSorted = [...correctSet].sort().join(",");

  if (selSorted === ansSorted) {
    return { status: "correct", marks: q.marksCorrect };
  }

  // JEE Advanced Multi-Correct Partial Marking: +1 per correct option if ZERO wrong options chosen
  if (q.kind === "multi" && (q.exam === "JEE Advanced" || q.partialMarksPerCorrect)) {
    const hasWrong = selectedUnique.some((idx) => !correctSet.has(idx));
    if (!hasWrong && selectedUnique.length > 0) {
      const perCorrect = q.partialMarksPerCorrect ?? 1;
      return {
        status: "correct",
        marks: Math.min(q.marksCorrect, selectedUnique.length * perCorrect),
        isPartial: true,
      };
    }
  }

  return { status: "incorrect", marks: q.marksWrong };
}

function formatDuration(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}m ${rem}s`;
}

function normalizeSectionCode(raw?: string): string {
  const cleaned = String(raw || "")
    .trim()
    .replace(/^(?:section\s*)+/i, "")
    .trim();
  return cleaned || "A";
}

function formatSectionLabel(raw?: string): string {
  return `Section ${normalizeSectionCode(raw)}`;
}

export const AnalyticsReportScreen: React.FC<AnalyticsReportScreenProps> = ({
  config,
  questions,
  responses,
  timeSpentSeconds,
  bookmarkedIds,
  onToggleBookmark,
  onRetake,
  onBackHome,
  reducedMotion = false,
  gatedMeta = null,
  gatedScoreResult = null,
  gatedQuestions = [],
  userWatermark = "",
  getAuthHeaders,
}) => {
  const [chartMode, setChartMode] = useState<"accuracy" | "subject">(
    "accuracy"
  );
  const [reviewFilter, setReviewFilter] = useState<
    "all" | "correct" | "incorrect" | "unattempted"
  >("all");

  const safeQuestions = useMemo(
    () => (Array.isArray(questions) ? questions : []),
    [questions]
  );
  const safeResponses = responses ?? {};
  const safeBookmarkedIds = Array.isArray(bookmarkedIds) ? bookmarkedIds : [];
  const isGatedReport = Boolean(gatedScoreResult);

  const stats = useMemo(() => {
    if (gatedScoreResult) {
      const gatedByKey = new Map<string, GatedQuestionPublic>();
      (Array.isArray(gatedQuestions) ? gatedQuestions : []).forEach((gq) => {
        gatedByKey.set(gq.id, gq);
      });

      const evaluated = gatedScoreResult.results.map((r) => {
        const id = buildGatedQuestionKey(r.subject, r.n);
        const gq = gatedByKey.get(id);
        const rawOpts =
          Array.isArray(gq?.opts) && gq.opts.length > 0
            ? gq.opts
            : Array.isArray(gq?.options) && gq.options.length > 0
            ? gq.options
            : undefined;
        const q: JeeQuestion = {
          id,
          exam: gatedScoreResult.exam,
          year: gatedScoreResult.year,
          shift: gatedScoreResult.shift,
          subject: r.subject,
          chapter: r.chapter || formatSectionLabel(r.section),
          kind:
            r.type === "num"
              ? "numeric"
              : r.type === "multi"
              ? "multi"
              : "single",
          section: normalizeSectionCode(r.section).toUpperCase() === "B" ? "B" : "A",
          difficulty: "Moderate",
          marksCorrect: r.maxMarks,
          marksWrong: r.status === "incorrect" ? r.marks : -1,
          isDropped: Boolean(r.isDropped),
          imageUrl: gq?.stem || gq?.img,
          options: rawOpts,
          prompt: "",
          formulaHintTitle: "",
          formulaHint: "",
          solution: "",
        };
        return {
          question: q,
          questionNumber: r.n,
          response: safeResponses[id],
          status: r.status,
          marks: r.marks,
          isPartial: false,
          isBonus: Boolean(r.isBonus),
          isDropped: Boolean(r.isDropped),
          counted: r.counted,
          sectionAttemptLimit: r.sectionAttemptLimit,
          serverUserAnswer: r.userAnswer,
          serverCorrectAnswer: r.correctAnswer,
        };
      });

      return {
        correct: gatedScoreResult.correctCount,
        incorrect: gatedScoreResult.incorrectCount,
        unattempted: gatedScoreResult.unattemptedCount,
        totalScore: gatedScoreResult.totalScore,
        maxScore: gatedScoreResult.maxScore,
        accuracyPercent: gatedScoreResult.accuracyPercent,
        subjectStats: gatedScoreResult.subjectSummary,
        evaluated,
      };
    }

    let correct = 0;
    let incorrect = 0;
    let unattempted = 0;
    let totalScore = 0;
    let maxScore = 0;

    const subjectStats: Record<
      SubjectName,
      { count: number; correct: number; score: number; max: number }
    > = {
      Physics: { count: 0, correct: 0, score: 0, max: 0 },
      Chemistry: { count: 0, correct: 0, score: 0, max: 0 },
      Mathematics: { count: 0, correct: 0, score: 0, max: 0 },
    };

    const evaluated = safeQuestions.map((q, origIdx) => {
      const resp = safeResponses[q.id];
      const res = evaluateQuestion(q, resp);
      if (!q.keyPending) {
        maxScore += q.marksCorrect;
        totalScore += res.marks;
        if (res.status === "correct") correct++;
        else if (res.status === "incorrect") incorrect++;
        else unattempted++;
      }

      const bucket = subjectStats[q.subject];
      if (bucket && !q.keyPending) {
        bucket.count++;
        bucket.max += q.marksCorrect;
        bucket.score += res.marks;
        if (res.status === "correct") bucket.correct++;
      }

      return {
        question: q,
        questionNumber: origIdx + 1,
        response: resp,
        ...res,
        isDropped: Boolean(q.isDropped),
        counted: true as boolean | undefined,
        sectionAttemptLimit: undefined as number | undefined,
        serverUserAnswer: undefined as string | undefined,
        serverCorrectAnswer: undefined as string | undefined,
      };
    });

    const attempted = correct + incorrect;
    const accuracyPercent =
      attempted > 0 ? Math.round((correct / attempted) * 100) : 0;

    return {
      correct,
      incorrect,
      unattempted,
      totalScore,
      maxScore,
      accuracyPercent,
      subjectStats,
      evaluated,
    };
  }, [gatedScoreResult, gatedQuestions, safeQuestions, safeResponses]);

  const accuracySlices: RingSlice[] = [
    {
      id: "correct",
      label: "Correct",
      value: stats.correct,
      color: "#00C4A7",
    },
    {
      id: "incorrect",
      label: "Incorrect",
      value: stats.incorrect,
      color: "#FF2A1F",
    },
    {
      id: "unattempted",
      label: "Unattempted",
      value: stats.unattempted,
      color: "#8E8E93",
    },
  ];

  const subjectSlices: RingSlice[] = (
    [
      {
        id: "Physics",
        label: "Physics",
        value: Math.max(0, stats.subjectStats.Physics.correct),
        color: "#2E8BFF",
      },
      {
        id: "Chemistry",
        label: "Chemistry",
        value: Math.max(0, stats.subjectStats.Chemistry.correct),
        color: "#FFC21A",
      },
      {
        id: "Mathematics",
        label: "Mathematics",
        value: Math.max(0, stats.subjectStats.Mathematics.correct),
        color: "#00C4A7",
      },
    ] as RingSlice[]
  ).filter((s) => stats.subjectStats[s.id as SubjectName].count > 0);

  const filteredReview = stats.evaluated.filter((item) =>
    reviewFilter === "all" ? true : item.status === reviewFilter
  );

  return (
    <motion.section
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={PIECE_MOTION.calm}
      className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-28"
    >
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <MagneticBackButton
          label={config.mode === "mock" ? "Back to Mock Papers" : "Back to PYQ Practice"}
          onClick={onBackHome}
          reducedMotion={reducedMotion}
        />

        <button
          type="button"
          onClick={onRetake}
          className="px-4 py-2 rounded-xl glass-panel text-xs font-semibold flex items-center gap-1.5 hover:border-black/25 dark:hover:border-white/25 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Retake Paper</span>
        </button>
      </div>

      {/* Report Title */}
      <div className="mb-8">
        <p className="text-xs font-semibold tracking-wider text-[#00C4A7] mb-1">
          CBT Performance Report · {config.exam} {config.year} ({config.shift})
          {gatedMeta &&
          gatedMeta.toAttempt > 0 &&
          gatedMeta.questionCount > gatedMeta.toAttempt
            ? ` · ${gatedMeta.questionCount} Q (Attempt ${gatedMeta.toAttempt})`
            : ""}
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
          Score & Accuracy Breakdown
        </h2>
      </div>

      {/* Main Analytics Split: RingBreakdown + KPI / Subject Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-10 items-stretch">
        {/* Left: SwiftPieces RingBreakdown */}
        <div className="lg:col-span-5 glass-panel-strong rounded-[26px] p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <span className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65">
              Tap slice or chip to inspect
            </span>
            <div className="inline-flex p-1 rounded-xl bg-black/6 dark:bg-white/8">
              <button
                type="button"
                onClick={() => setChartMode("accuracy")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  chartMode === "accuracy"
                    ? "bg-white dark:bg-[#1E1E22] shadow-sm"
                    : "opacity-65"
                }`}
              >
                Responses
              </button>
              <button
                type="button"
                onClick={() => setChartMode("subject")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  chartMode === "subject"
                    ? "bg-white dark:bg-[#1E1E22] shadow-sm"
                    : "opacity-65"
                }`}
              >
                Subjects
              </button>
            </div>
          </div>

          <RingBreakdown
            slices={chartMode === "accuracy" ? accuracySlices : subjectSlices}
            centerTitle={chartMode === "accuracy" ? "Questions" : "Correct"}
            unitLabel="Qs"
            reducedMotion={reducedMotion}
          />
        </div>

        {/* Right: Metrics + Subject Breakdown */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* 4 KPI Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
                Total Score
              </div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#141414] dark:text-[#F4F3EF]">
                {stats.totalScore}
                <span className="text-sm font-medium opacity-55">
                  /{stats.maxScore}
                </span>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
                Accuracy
              </div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#00C4A7]">
                {stats.accuracyPercent}%
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
                Time Spent
              </div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#141414] dark:text-[#F4F3EF]">
                {formatDuration(timeSpentSeconds)}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
                Mode
              </div>
              <div className="mt-1 font-mono-num text-lg font-bold text-[#141414] dark:text-[#F4F3EF] truncate">
                {config.timed ? `${config.durationMinutes}m Timed` : "Untimed"}
              </div>
            </div>
          </div>

          {/* Subject-wise Score Table */}
          <div className="glass-panel-strong rounded-[26px] p-5 sm:p-6 flex-1">
            <h3 className="font-display text-base font-bold text-[#141414] dark:text-[#F4F3EF] mb-4">
              Subject-Wise Performance
            </h3>

            <div className="space-y-4">
              {(["Physics", "Chemistry", "Mathematics"] as SubjectName[]).map(
                (subj) => {
                  const s = stats.subjectStats[subj];
                  if (s.count === 0) return null;
                  const pct =
                    s.max > 0
                      ? Math.max(0, Math.round((s.score / s.max) * 100))
                      : 0;
                  const color =
                    subj === "Physics"
                      ? "#2E8BFF"
                      : subj === "Chemistry"
                      ? "#FFC21A"
                      : "#00C4A7";

                  return (
                    <div key={subj} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>{subj}</span>
                        <span className="font-mono-num">
                          {s.score}/{s.max} marks · {s.correct}/{s.count}{" "}
                          correct
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={PIECE_MOTION.calm}
                          className="h-full rounded-full"
                          style={{ backgroundColor: color }}
                        />
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Estimated Percentile Predictor (JEE Main real-shift mocks only) */}
      <EstimatedPercentileCard
        exam={config.exam}
        mode={config.mode}
        year={config.year}
        shift={config.shift}
        marks={stats.totalScore}
        maxMarks={stats.maxScore}
        reducedMotion={reducedMotion}
      />

      {/* Question-by-Question Review */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-xl font-bold text-[#141414] dark:text-[#F4F3EF]">
            Question-by-Question Solutions
          </h3>

          <div className="flex items-center gap-1.5 p-1 rounded-xl glass-panel">
            {(
              [
                { id: "all", label: `All (${stats.evaluated.length})` },
                { id: "correct", label: `Correct (${stats.correct})` },
                { id: "incorrect", label: `Incorrect (${stats.incorrect})` },
                {
                  id: "unattempted",
                  label: `Unattempted (${stats.unattempted})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReviewFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  reviewFilter === tab.id
                    ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0B0C]"
                    : "text-[#141414]/65 dark:text-[#F4F3EF]/65"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredReview.map(
          (
            {
              question: q,
              questionNumber,
              response,
              status,
              marks,
              isPartial,
              isBonus,
              isDropped,
              counted,
              sectionAttemptLimit,
              serverUserAnswer,
              serverCorrectAnswer,
            },
          ) => {
          const isBookmarked = safeBookmarkedIds.includes(q.id);
          const parseOptionLetters = (rawVal: string | undefined): Set<string> => {
            const set = new Set<string>();
            if (!rawVal || rawVal === "Unattempted") return set;
            const upper = rawVal.trim().toUpperCase();
            if (upper === "DROPPED" || upper === "ANY") return set;
            for (const token of upper.split(/[,\s]+/).filter(Boolean)) {
              if (/^[A-D]$/.test(token)) set.add(token);
            }
            return set;
          };
          const formatAnswerWithOption = (rawVal: string | undefined): string => {
            if (!rawVal || rawVal === "Unattempted") return "—";
            const trimmed = rawVal.trim();
            const upper = trimmed.toUpperCase();
            if (upper === "DROPPED") return "Dropped by NTA";
            if (upper === "ANY") return "Any numerical value";
            if (q.kind === "numeric" || trimmed.includes("|")) {
              return trimmed
                .split("|")
                .map((p) => p.trim())
                .filter(Boolean)
                .join(" or ");
            }
            if (!Array.isArray(q.options) || q.options.length === 0) {
              return trimmed;
            }
            const parts = trimmed.split(/[,\s]+/).filter(Boolean);
            return parts
              .map((token) => {
                const optIdx = token.toUpperCase().charCodeAt(0) - 65;
                if (token.length === 1 && optIdx >= 0 && optIdx < q.options!.length) {
                  const text = q.options![optIdx];
                  if (text && !isImageOptionValue(text)) {
                    return `${token.toUpperCase()} · ${text}`;
                  }
                }
                return token.toUpperCase();
              })
              .join(", ");
          };
          const rawUserVal =
            serverUserAnswer !== undefined && serverUserAnswer.trim() !== ""
              ? serverUserAnswer.trim()
              : q.kind === "numeric"
              ? response?.numericValue.trim() || ""
              : response?.selectedIndices.length
              ? response.selectedIndices
                  .map((i) => String.fromCharCode(65 + i))
                  .join(", ")
              : "";
          const wasAttempted =
            Boolean(rawUserVal) && rawUserVal !== "Unattempted";
          const displayUserAnswer = wasAttempted
            ? formatAnswerWithOption(rawUserVal)
            : "—";
          const rawCorrectAnswer =
            isDropped ||
            q.isDropped ||
            String(serverCorrectAnswer ?? "").trim().toUpperCase() === "DROPPED"
              ? "DROPPED"
              : isBonus
              ? "Bonus (All Correct)"
              : serverCorrectAnswer !== undefined &&
                String(serverCorrectAnswer).trim() !== ""
              ? String(serverCorrectAnswer).trim()
              : q.kind === "numeric"
              ? q.correctNumeric !== undefined &&
                String(q.correctNumeric).trim() !== ""
                ? String(q.correctNumeric).trim()
                : ""
              : Array.isArray(q.correctIndices) && q.correctIndices.length > 0
              ? q.correctIndices
                  .map((i) => String.fromCharCode(65 + i))
                  .join(", ")
              : "";
          const displayCorrectAnswer =
            rawCorrectAnswer === "DROPPED"
              ? "Dropped by NTA"
              : rawCorrectAnswer === "Bonus (All Correct)"
              ? rawCorrectAnswer
              : rawCorrectAnswer
              ? formatAnswerWithOption(rawCorrectAnswer)
              : "—";
          const correctLetterSet =
            q.kind !== "numeric"
              ? parseOptionLetters(rawCorrectAnswer)
              : new Set<string>();
          const userLetterSet =
            q.kind !== "numeric" && wasAttempted
              ? parseOptionLetters(rawUserVal)
              : new Set<string>();
          const isDroppedFinal =
            isDropped || q.isDropped || rawCorrectAnswer === "DROPPED";
          const isExtraNotCounted =
            sectionAttemptLimit !== undefined &&
            counted === false &&
            wasAttempted &&
            !isDroppedFinal;

          return (
            <div
              key={q.id}
              className="glass-panel perf-card rounded-[26px] p-6 sm:p-7 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  {isExtraNotCounted ? (
                    <span className="inline-flex items-center gap-1 text-[#9A6B00] dark:text-[#FFC21A]">
                      <MinusCircle className="w-4 h-4" />
                      <span>Extra · Not Counted (0)</span>
                    </span>
                  ) : status === "correct" ? (
                    <span className="inline-flex items-center gap-1 text-[#00C4A7]">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {isDroppedFinal
                          ? `Dropped by NTA (+${marks})`
                          : isBonus
                          ? `Bonus (+${marks})`
                          : isPartial
                          ? `Partial (+${marks})`
                          : `Correct (+${marks})`}
                      </span>
                    </span>
                  ) : status === "incorrect" ? (
                    <span className="inline-flex items-center gap-1 text-[#FF2A1F]">
                      <XCircle className="w-4 h-4" />
                      <span>Incorrect ({marks})</span>
                    </span>
                  ) : q.keyPending ? (
                    <span className="inline-flex items-center gap-1 text-[#9A6B00] dark:text-[#FFC21A]">
                      <MinusCircle className="w-4 h-4" />
                      <span>Key pending · Not graded</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#8E8E93]">
                      <MinusCircle className="w-4 h-4" />
                      <span>Unattempted (0)</span>
                    </span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="text-[#141414]/65 dark:text-[#F4F3EF]/65">
                    Q{questionNumber} · {q.subject} · {q.section ? formatSectionLabel(q.section) : q.chapter}
                  </span>
                  {sectionAttemptLimit !== undefined &&
                    (counted === true ? (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#00C4A7]/15 text-[#00A88F] dark:text-[#00C4A7]">
                        Counted
                      </span>
                    ) : wasAttempted && !isDroppedFinal ? (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#FFC21A]/18 text-[#9A6B00] dark:text-[#FFC21A]">
                        Not Counted
                      </span>
                    ) : null)}
                </div>

                <button
                  type="button"
                  onClick={() => onToggleBookmark(q.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    isBookmarked
                      ? "bg-[#FFC21A] text-[#141414]"
                      : "bg-black/6 dark:bg-white/10 text-[#141414]/70 dark:text-[#F4F3EF]/70"
                  }`}
                >
                  {isBookmarked ? (
                    <>
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      <span>In Notebook</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>Save to Notebook</span>
                    </>
                  )}
                </button>
              </div>

              {!isGatedReport && q.prompt && (
                <p className="text-sm sm:text-base font-medium text-[#141414] dark:text-[#F4F3EF] leading-relaxed">
                  {q.prompt}
                </p>
              )}

              {q.imageUrl &&
                (isGatedReport ? (
                  <ProtectedQuestionImage
                    src={q.imageUrl}
                    alt={`Question ${questionNumber} (${q.subject})`}
                    watermarkText={userWatermark}
                    getAuthHeaders={getAuthHeaders}
                  />
                ) : (
                  <div className="rounded-2xl border border-black/10 dark:border-white/15 bg-white p-3 w-full">
                    <img
                      src={q.imageUrl}
                      alt={`Diagram for ${q.subject} Q${questionNumber}`}
                      loading="lazy"
                      className="block mx-auto max-w-full h-auto object-contain rounded-lg"
                    />
                  </div>
                ))}

              {/* Option Review Cards (marks correct option and student's choice) */}
              {q.kind !== "numeric" &&
                Array.isArray(q.options) &&
                q.options.length > 0 && (
                  <div
                    className={
                      q.options.some(isImageOptionValue)
                        ? "grid grid-cols-1 sm:grid-cols-2 gap-3"
                        : "space-y-2"
                    }
                  >
                    {q.options.map((opt, idx) => {
                      const letter = String.fromCharCode(65 + idx);
                      const isCorrectOpt = correctLetterSet.has(letter);
                      const isUserOpt = userLetterSet.has(letter);
                      const anyOptionIsImage = q.options!.some(isImageOptionValue);
                      const optIsImage =
                        isImageOptionValue(opt) ||
                        (anyOptionIsImage && !opt.trim());
                      const cardClass = isCorrectOpt
                        ? "bg-[#00C4A7]/12 border-[#00C4A7] shadow-[0_0_18px_rgba(0,196,167,0.12)]"
                        : isUserOpt
                        ? "bg-[#FF2A1F]/12 border-[#FF2A1F]"
                        : "bg-black/[0.025] dark:bg-white/[0.03] border-black/10 dark:border-white/12";
                      const badgeClass = isCorrectOpt
                        ? "bg-[#00C4A7] text-[#141414]"
                        : isUserOpt
                        ? "bg-[#FF2A1F] text-white"
                        : "bg-black/8 dark:bg-white/12 text-[#141414] dark:text-[#F4F3EF]";
                      return (
                        <div
                          key={`${q.id}-rev-opt-${idx}`}
                          className={`rounded-2xl border-2 p-3 flex flex-col gap-2 ${cardClass}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono-num text-xs font-bold shrink-0 ${badgeClass}`}
                            >
                              {letter}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isCorrectOpt && (
                                <span className="px-2 py-0.5 rounded-md bg-[#00C4A7]/20 text-[#00A88F] dark:text-[#00C4A7] text-[10px] font-bold uppercase tracking-wider">
                                  Correct
                                </span>
                              )}
                              {isUserOpt && (
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                                    isCorrectOpt
                                      ? "bg-[#00C4A7]/20 text-[#00A88F] dark:text-[#00C4A7]"
                                      : "bg-[#FF2A1F]/20 text-[#FF2A1F]"
                                  }`}
                                >
                                  Your Choice
                                </span>
                              )}
                            </div>
                          </div>
                          {optIsImage ? (
                            isGatedReport ? (
                              <ProtectedQuestionImage
                                src={opt}
                                alt={`Option ${letter}`}
                                getAuthHeaders={getAuthHeaders}
                                className="p-1.5 rounded-xl"
                              />
                            ) : (
                              <div className="rounded-xl bg-white p-2 border border-black/10">
                                <img
                                  src={opt}
                                  alt={`Option ${letter}`}
                                  loading="lazy"
                                  className="block mx-auto max-w-full h-auto object-contain rounded-lg"
                                />
                              </div>
                            )
                          ) : (
                            <span className="text-sm font-medium text-[#141414] dark:text-[#F4F3EF]">
                              {opt}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

              {/* Highlighted & Generously Spaced Answer Comparison */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-1">
                <div
                  className={`rounded-2xl px-4 py-3.5 border-2 flex items-center justify-between gap-3 ${
                    status === "correct"
                      ? "bg-[#00C4A7]/14 border-[#00C4A7]/50"
                      : status === "incorrect"
                      ? "bg-[#FF2A1F]/14 border-[#FF2A1F]/45"
                      : "bg-black/5 dark:bg-white/6 border-black/10 dark:border-white/15"
                  }`}
                >
                  <span className="text-xs font-bold uppercase tracking-wider text-[#141414]/70 dark:text-[#F4F3EF]/75">
                    Your Answer
                  </span>
                  <span
                    className={`font-mono-num text-base sm:text-lg font-extrabold ${
                      status === "correct"
                        ? "text-[#00C4A7]"
                        : status === "incorrect"
                        ? "text-[#FF2A1F]"
                        : "text-[#141414]/60 dark:text-[#F4F3EF]/60"
                    }`}
                  >
                    {displayUserAnswer}
                  </span>
                </div>

                <div className="rounded-2xl px-4 py-3.5 border-2 border-[#00C4A7]/55 bg-[#00C4A7]/16 flex items-center justify-between gap-3 shadow-[0_0_22px_rgba(0,196,167,0.12)]">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#00C4A7]">
                    Correct Answer
                  </span>
                  <span className="font-mono-num text-base sm:text-lg font-extrabold text-[#00C4A7]">
                    {displayCorrectAnswer || "—"}
                  </span>
                </div>
              </div>

              {!isGatedReport && q.solution && (
                <FlipCard
                  showHintPill={false}
                  reducedMotion={reducedMotion}
                  className="w-full h-[142px]"
                  front={
                    <div className="w-full h-full bg-[#2E8BFF] text-white p-5 flex flex-col justify-center">
                      <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                        Step-by-Step Solution (Tap to flip for Formula)
                      </div>
                      <div className="mt-1 text-sm font-medium leading-relaxed">
                        {q.solution}
                      </div>
                    </div>
                  }
                  back={
                    <div className="w-full h-full bg-[#FFC21A] text-[#141414] p-5 flex flex-col justify-center">
                      <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                        Formula Card · {q.formulaHintTitle}
                      </div>
                      <div className="mt-1 font-mono-num text-sm font-semibold">
                        {q.formulaHint}
                      </div>
                    </div>
                  }
                />
              )}
            </div>
          );
        })}
      </div>
    </motion.section>
  );
};
