import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Bookmark,
  BookOpen,
  Clock,
  Eye,
  Play,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  DailyActivityRecord,
  ExamType,
  StudyClockSession,
  SubjectName,
  TestAttemptRecord,
} from "../../data/jeeTypes";
import { NTA_CHAPTER_CATALOG } from "../../data/syllabusData";
import { ActivityHeatmap } from "../swiftpieces/ActivityHeatmap";
import { LiveStatTile } from "../swiftpieces/LiveStatTile";
import { MagneticBackButton } from "../swiftpieces/MagneticBackButton";
import { RangeSlider } from "../swiftpieces/RangeSlider";
import { ScrubChart, ScrubSeries } from "../swiftpieces/ScrubChart";
import { PIECE_MOTION } from "../swiftpieces/motion";

const REVISED_STORAGE_KEY = "lockln_revised_chapters_v1";

interface PrepTrackingScreenProps {
  attempts: TestAttemptRecord[];
  studySessions: StudyClockSession[];
  dailyActivity?: Record<string, DailyActivityRecord>;
  bookmarkCount: number;
  onStartExam: () => void;
  onOpenSyllabus: () => void;
  onOpenNotebook: () => void;
  onOpenClock: () => void;
  onBack: () => void;
  reducedMotion?: boolean;
}

function toLocalDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDateShort(ts: number): string {
  return new Date(ts).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function formatDateFull(ts: number): string {
  return new Date(ts).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function buildSamplePreviewData(): {
  attempts: TestAttemptRecord[];
  sessions: StudyClockSession[];
} {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const specs: Array<{
    daysAgo: number;
    exam: ExamType;
    year: number;
    shift: string;
    scorePct: number;
    acc: number;
    mins: number;
    totalQ: number;
    physAcc: number;
    chemAcc: number;
    mathAcc: number;
  }> = [
    {
      daysAgo: 42,
      exam: "JEE Main",
      year: 2024,
      shift: "Jan 27 Shift 1",
      scorePct: 54,
      acc: 68,
      mins: 162,
      totalQ: 75,
      physAcc: 71,
      chemAcc: 75,
      mathAcc: 58,
    },
    {
      daysAgo: 34,
      exam: "JEE Main",
      year: 2024,
      shift: "Apr 05 Shift 2",
      scorePct: 61,
      acc: 74,
      mins: 168,
      totalQ: 75,
      physAcc: 76,
      chemAcc: 80,
      mathAcc: 64,
    },
    {
      daysAgo: 26,
      exam: "JEE Advanced",
      year: 2024,
      shift: "Paper 1",
      scorePct: 48,
      acc: 71,
      mins: 175,
      totalQ: 51,
      physAcc: 74,
      chemAcc: 72,
      mathAcc: 66,
    },
    {
      daysAgo: 19,
      exam: "JEE Main",
      year: 2025,
      shift: "Jan 22 Shift 1",
      scorePct: 67,
      acc: 79,
      mins: 158,
      totalQ: 75,
      physAcc: 82,
      chemAcc: 83,
      mathAcc: 71,
    },
    {
      daysAgo: 12,
      exam: "JEE Main",
      year: 2025,
      shift: "Jan 24 Shift 2",
      scorePct: 73,
      acc: 83,
      mins: 165,
      totalQ: 75,
      physAcc: 85,
      chemAcc: 86,
      mathAcc: 76,
    },
    {
      daysAgo: 6,
      exam: "JEE Advanced",
      year: 2025,
      shift: "Paper 2",
      scorePct: 57,
      acc: 78,
      mins: 176,
      totalQ: 54,
      physAcc: 80,
      chemAcc: 79,
      mathAcc: 74,
    },
    {
      daysAgo: 2,
      exam: "JEE Main",
      year: 2026,
      shift: "Jan Shift 1",
      scorePct: 78,
      acc: 87,
      mins: 155,
      totalQ: 75,
      physAcc: 88,
      chemAcc: 90,
      mathAcc: 82,
    },
  ];

  const sampleAttempts: TestAttemptRecord[] = specs
    .map((s, idx) => {
      const maxScore = s.totalQ * 4;
      const score = Math.round((s.scorePct / 100) * maxScore);
      const perSubQ = Math.round(s.totalQ / 3);
      const correctCount = Math.round((s.scorePct / 100) * s.totalQ);
      const incorrectCount = Math.max(
        1,
        Math.round(correctCount * ((100 - s.acc) / Math.max(1, s.acc)))
      );
      const unattemptedCount = Math.max(
        0,
        s.totalQ - correctCount - incorrectCount
      );

      return {
        id: `sample-${idx}`,
        timestamp: now - s.daysAgo * dayMs,
        exam: s.exam,
        year: s.year,
        shift: s.shift,
        subject: "All" as const,
        timed: true,
        durationMinutes: 180,
        timeSpentSeconds: s.mins * 60,
        totalQuestions: s.totalQ,
        correctCount,
        incorrectCount,
        unattemptedCount,
        score,
        maxScore,
        accuracyPercent: s.acc,
        subjectSummary: {
          Physics: {
            count: perSubQ,
            correct: Math.round((s.physAcc / 100) * perSubQ),
            score: Math.round((s.physAcc / 100) * perSubQ * 4),
            max: perSubQ * 4,
          },
          Chemistry: {
            count: perSubQ,
            correct: Math.round((s.chemAcc / 100) * perSubQ),
            score: Math.round((s.chemAcc / 100) * perSubQ * 4),
            max: perSubQ * 4,
          },
          Mathematics: {
            count: perSubQ,
            correct: Math.round((s.mathAcc / 100) * perSubQ),
            score: Math.round((s.mathAcc / 100) * perSubQ * 4),
            max: perSubQ * 4,
          },
        },
      };
    })
    .reverse(); // newest first like real localStorage

  const sampleSessions: StudyClockSession[] = [
    { id: "ss-0", timestamp: now - 0 * dayMs, minutes: 95, label: "Rotational Mechanics Drill" },
    { id: "ss-1", timestamp: now - 1 * dayMs, minutes: 75, label: "Organic Mechanisms" },
    { id: "ss-2", timestamp: now - 3 * dayMs, minutes: 110, label: "Definite Integration" },
    { id: "ss-3", timestamp: now - 4 * dayMs, minutes: 60, label: "Electrostatics PYQs" },
    { id: "ss-4", timestamp: now - 5 * dayMs, minutes: 85, label: "Coordination Compounds" },
    { id: "ss-5", timestamp: now - 8 * dayMs, minutes: 90, label: "Vectors & 3D" },
    { id: "ss-6", timestamp: now - 10 * dayMs, minutes: 50, label: "Formula Revision" },
    { id: "ss-7", timestamp: now - 14 * dayMs, minutes: 120, label: "Full Paper Review" },
    { id: "ss-8", timestamp: now - 17 * dayMs, minutes: 65, label: "Thermodynamics" },
    { id: "ss-9", timestamp: now - 21 * dayMs, minutes: 80, label: "Modern Physics" },
  ];

  return { attempts: sampleAttempts, sessions: sampleSessions };
}

export const PrepTrackingScreen: React.FC<PrepTrackingScreenProps> = ({
  attempts,
  studySessions,
  dailyActivity = {},
  bookmarkCount,
  onStartExam,
  onOpenSyllabus,
  onOpenNotebook,
  onOpenClock,
  onBack,
  reducedMotion = false,
}) => {
  const [useSamplePreview, setUseSamplePreview] = useState(false);
  const [examFilter, setExamFilter] = useState<"All" | ExamType>("All");
  const [scoreRange, setScoreRange] = useState<[number, number]>([0, 100]);

  const sampleBundle = useMemo(() => buildSamplePreviewData(), []);

  const safeAttempts = Array.isArray(attempts) ? attempts : [];
  const safeSessions = Array.isArray(studySessions) ? studySessions : [];

  const isPreviewingSample = safeAttempts.length === 0 && useSamplePreview;
  const activeAttempts = isPreviewingSample ? sampleBundle.attempts : safeAttempts;
  const activeSessions = isPreviewingSample
    ? sampleBundle.sessions
    : safeSessions;

  // Read revised syllabus chapters saved by SyllabusScreen
  const revisedMap = useMemo<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(REVISED_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : {};
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, boolean>)
        : {};
    } catch {
      return {};
    }
  }, []);

  const syllabusStats = useMemo(() => {
    const subjects: SubjectName[] = ["Physics", "Chemistry", "Mathematics"];
    const bySub: Record<SubjectName, { revised: number; total: number }> = {
      Physics: { revised: 0, total: 0 },
      Chemistry: { revised: 0, total: 0 },
      Mathematics: { revised: 0, total: 0 },
    };
    let totalRevised = 0;

    NTA_CHAPTER_CATALOG.forEach((ch) => {
      bySub[ch.subject].total++;
      const key = `${ch.subject}::${ch.chapter}`;
      const legacyKey = `${ch.subject}::${ch.classLevel}::${ch.chapter}`;
      if (revisedMap[key] || revisedMap[legacyKey]) {
        bySub[ch.subject].revised++;
        totalRevised++;
      }
    });

    const total = NTA_CHAPTER_CATALOG.length;
    const pct = total > 0 ? Math.round((totalRevised / total) * 100) : 0;
    return { subjects, bySub, totalRevised, total, pct };
  }, [revisedMap]);

  // Chronological order (oldest -> newest) for charts & sparklines
  const chronoAttempts = useMemo(
    () => [...activeAttempts].sort((a, b) => a.timestamp - b.timestamp),
    [activeAttempts]
  );

  // Core KPI metrics derived strictly from Report records & Focus Clock sessions
  const kpi = useMemo(() => {
    const scorePcts = chronoAttempts.map((a) =>
      a.maxScore > 0 ? Math.max(0, Math.round((a.score / a.maxScore) * 100)) : 0
    );
    const accuracies = chronoAttempts.map((a) => a.accuracyPercent);

    const avgAccuracy =
      accuracies.length > 0
        ? Math.round(
            accuracies.reduce((acc, v) => acc + v, 0) / accuracies.length
          )
        : 0;
    const prevAccuracy =
      accuracies.length > 1 ? accuracies[accuracies.length - 2] : null;
    const latestAccuracy =
      accuracies.length > 0 ? accuracies[accuracies.length - 1] : 0;
    const accDelta =
      prevAccuracy !== null && prevAccuracy > 0
        ? ((latestAccuracy - prevAccuracy) / prevAccuracy) * 100
        : null;

    const latestScorePct =
      scorePcts.length > 0 ? scorePcts[scorePcts.length - 1] : 0;
    const prevScorePct =
      scorePcts.length > 1 ? scorePcts[scorePcts.length - 2] : null;
    const scoreDelta =
      prevScorePct !== null && prevScorePct > 0
        ? ((latestScorePct - prevScorePct) / prevScorePct) * 100
        : null;

    const cbtMinutesSeries = chronoAttempts.map((a) =>
      Math.max(1, Math.round(a.timeSpentSeconds / 60))
    );
    const activityTotals = !isPreviewingSample
      ? Object.values(dailyActivity).reduce(
          (acc, d) => ({
            mins: acc.mins + (d.minutesStudied || 0),
            qs: acc.qs + (d.questionsSolved || 0),
          }),
          { mins: 0, qs: 0 }
        )
      : { mins: 0, qs: 0 };

    const totalCbtMinutes = activeAttempts.reduce(
      (sum, a) => sum + Math.round(a.timeSpentSeconds / 60),
      0
    );
    const totalClockMinutes = activeSessions.reduce(
      (sum, s) => sum + Math.round(s.minutes),
      0
    );
    const totalStudyMinutes = Math.max(
      totalCbtMinutes + totalClockMinutes,
      activityTotals.mins
    );

    const attemptsSolved = activeAttempts.reduce(
      (sum, a) => sum + a.correctCount + a.incorrectCount,
      0
    );
    const totalSolvedQs = Math.max(attemptsSolved, activityTotals.qs);
    const solvedSeries = chronoAttempts.map(
      (a) => a.correctCount + a.incorrectCount
    );

    return {
      scorePcts,
      accuracies,
      avgAccuracy,
      accDelta,
      latestScorePct,
      scoreDelta,
      totalStudyMinutes,
      totalCbtMinutes,
      totalClockMinutes,
      cbtMinutesSeries,
      totalSolvedQs,
      solvedSeries,
    };
  }, [chronoAttempts, activeAttempts, activeSessions, dailyActivity, isPreviewingSample]);

  // ScrubChart multi-series from Report attempts
  const chartSeriesList = useMemo<ScrubSeries[]>(() => {
    const toScorePct = (a: TestAttemptRecord) =>
      a.maxScore > 0 ? Math.max(0, Math.round((a.score / a.maxScore) * 100)) : 0;

    const allScorePoints = chronoAttempts.map((a) => ({
      dateLabel: formatDateShort(a.timestamp),
      fullLabel: `${formatDateFull(a.timestamp)} · ${a.exam} ${a.year}`,
      value: toScorePct(a),
    }));

    const accuracyPoints = chronoAttempts.map((a) => ({
      dateLabel: formatDateShort(a.timestamp),
      fullLabel: `${formatDateFull(a.timestamp)} · ${a.shift}`,
      value: a.accuracyPercent,
    }));

    const mainPoints = chronoAttempts
      .filter((a) => a.exam === "JEE Main")
      .map((a) => ({
        dateLabel: formatDateShort(a.timestamp),
        fullLabel: `${formatDateFull(a.timestamp)} · ${a.shift}`,
        value: toScorePct(a),
      }));

    const advPoints = chronoAttempts
      .filter((a) => a.exam === "JEE Advanced")
      .map((a) => ({
        dateLabel: formatDateShort(a.timestamp),
        fullLabel: `${formatDateFull(a.timestamp)} · ${a.shift}`,
        value: toScorePct(a),
      }));

    return [
      { id: "score", label: "Score %", points: allScorePoints },
      { id: "accuracy", label: "Accuracy %", points: accuracyPoints },
      { id: "main", label: "JEE Main", points: mainPoints },
      { id: "adv", label: "JEE Adv", points: advPoints },
    ];
  }, [chronoAttempts]);

  // Subject mastery computed from stored subjectSummary in report attempts (or overall subject filter)
  const subjectMastery = useMemo(() => {
    const subjects: SubjectName[] = ["Physics", "Chemistry", "Mathematics"];
    const accum: Record<
      SubjectName,
      { score: number; max: number; correct: number; count: number }
    > = {
      Physics: { score: 0, max: 0, correct: 0, count: 0 },
      Chemistry: { score: 0, max: 0, correct: 0, count: 0 },
      Mathematics: { score: 0, max: 0, correct: 0, count: 0 },
    };

    activeAttempts.forEach((a) => {
      if (a.subjectSummary) {
        subjects.forEach((sub) => {
          const s = a.subjectSummary?.[sub];
          if (s && s.count > 0) {
            accum[sub].score += s.score;
            accum[sub].max += s.max;
            accum[sub].correct += s.correct;
            accum[sub].count += s.count;
          }
        });
      } else if (a.subject !== "All") {
        accum[a.subject].score += a.score;
        accum[a.subject].max += a.maxScore;
        accum[a.subject].correct += a.correctCount;
        accum[a.subject].count += a.totalQuestions;
      }
    });

    const accentBySub: Record<SubjectName, string> = {
      Physics: "#2E8BFF",
      Chemistry: "#00C4A7",
      Mathematics: "#FFC21A",
    };

    return subjects.map((sub) => {
      const data = accum[sub];
      const pct =
        data.max > 0 ? Math.max(0, Math.round((data.score / data.max) * 100)) : null;
      const accPct =
        data.count > 0 ? Math.round((data.correct / data.count) * 100) : null;
      const syl = syllabusStats.bySub[sub];
      return {
        subject: sub,
        pct,
        accPct,
        questionCount: data.count,
        revisedCount: syl.revised,
        totalChapters: syl.total,
        color: accentBySub[sub],
      };
    });
  }, [activeAttempts, syllabusStats]);

  // Daily study minutes map for ActivityHeatmap (survives mock overwrites via dailyActivity)
  const dailyMinutes = useMemo(() => {
    const map: Record<string, number> = {};
    activeAttempts.forEach((a) => {
      const k = toLocalDateKey(a.timestamp);
      map[k] = (map[k] ?? 0) + Math.max(1, Math.round(a.timeSpentSeconds / 60));
    });
    activeSessions.forEach((s) => {
      const k = toLocalDateKey(s.timestamp);
      map[k] = (map[k] ?? 0) + Math.max(1, Math.round(s.minutes));
    });
    if (!isPreviewingSample) {
      Object.values(dailyActivity).forEach((entry) => {
        if (entry?.date) {
          map[entry.date] = Math.max(map[entry.date] ?? 0, entry.minutesStudied ?? 0);
        }
      });
    }
    return map;
  }, [activeAttempts, activeSessions, dailyActivity, isPreviewingSample]);

  // RangeSlider & exam filtered report history
  const filteredAttempts = useMemo(() => {
    return activeAttempts.filter((a) => {
      if (examFilter !== "All" && a.exam !== examFilter) return false;
      const pct =
        a.maxScore > 0 ? Math.max(0, Math.round((a.score / a.maxScore) * 100)) : 0;
      return pct >= scoreRange[0] && pct <= scoreRange[1];
    });
  }, [activeAttempts, examFilter, scoreRange]);

  return (
    <motion.section
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={PIECE_MOTION.calm}
      className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-24 space-y-6"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MagneticBackButton
          label="Back to Exams"
          onClick={onBack}
          reducedMotion={reducedMotion}
        />

        <div className="flex flex-wrap items-center gap-2">
          {attempts.length === 0 && (
            <button
              type="button"
              onClick={() => setUseSamplePreview((v) => !v)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                useSamplePreview
                  ? "bg-[#FFC21A] text-[#141414]"
                  : "glass-panel text-[#141414] dark:text-[#F4F3EF]"
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>
                {useSamplePreview ? "Exit Sample Preview" : "Preview Sample Data"}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenClock}
            className="px-3.5 py-2 rounded-xl glass-panel text-xs font-semibold text-[#141414] dark:text-[#F4F3EF] inline-flex items-center gap-1.5 hover:border-black/25 dark:hover:border-white/25 cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-[#2E8BFF]" />
            <span>Open Focus Clock</span>
          </button>
          <button
            type="button"
            onClick={onStartExam}
            className="px-4 py-2 rounded-xl bg-[#141414] dark:bg-[#F4F3EF] text-white dark:text-[#0B0B0C] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Start New Test</span>
          </button>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-xs font-semibold tracking-wider text-[#2E8BFF]">
              Report-Synced Analytics · LockkIn(x)
            </span>
            {isPreviewingSample && (
              <span className="px-2 py-0.5 rounded-full bg-[#FFC21A]/20 text-[#9A6E00] dark:text-[#FFC21A] text-[10px] font-bold">
                Sample Preview Mode
              </span>
            )}
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
            Preparation Tracking
          </h1>
          <p className="mt-1 text-sm text-[#141414]/65 dark:text-[#F4F3EF]/65 max-w-2xl">
            Live progress computed directly from your CBT & PYQ test reports,
            syllabus chapter revisions, and Focus Clock study sessions.
          </p>
        </div>
      </div>

      {/* Empty Real-Data Banner when no tests completed yet */}
      {attempts.length === 0 && !useSamplePreview && (
        <div className="glass-panel-strong rounded-[24px] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5 border border-[#2E8BFF]/25">
          <div className="space-y-1.5 max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E8BFF]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>No test reports logged yet</span>
            </div>
            <h2 className="font-display text-xl font-bold text-[#141414] dark:text-[#F4F3EF]">
              Complete any Mock or PYQ test to populate your live report tracker.
            </h2>
            <p className="text-xs text-[#141414]/65 dark:text-[#F4F3EF]/65 leading-relaxed">
              Every test submission in the Report screen automatically updates
              your score trend curve, subject accuracy, and streak heatmap here.
              You can also preview the interactive charts with sample data.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setUseSamplePreview(true)}
              className="px-4 py-2.5 rounded-xl glass-panel text-xs font-semibold text-[#141414] dark:text-[#F4F3EF] cursor-pointer"
            >
              Preview Interactive Charts
            </button>
            <button
              type="button"
              onClick={onStartExam}
              className="px-4 py-2.5 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold cursor-pointer"
            >
              Take First Test
            </button>
          </div>
        </div>
      )}

      {/* 1. LiveStat KPI Bento Row (Tap any card to expand sparkline & scrub) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <LiveStatTile
          label="Latest Score"
          value={kpi.latestScorePct}
          suffix="%"
          deltaPercent={kpi.scoreDelta}
          series={kpi.scorePcts}
          tint="#2E8BFF"
          sublabel={
            activeAttempts[0]
              ? `${activeAttempts[0].score}/${activeAttempts[0].maxScore} marks`
              : "From latest report"
          }
          reducedMotion={reducedMotion}
        />
        <LiveStatTile
          label="Avg Accuracy"
          value={kpi.avgAccuracy}
          suffix="%"
          deltaPercent={kpi.accDelta}
          series={kpi.accuracies}
          tint="#00C4A7"
          sublabel={`${activeAttempts.length} test${
            activeAttempts.length === 1 ? "" : "s"
          } recorded`}
          reducedMotion={reducedMotion}
        />
        <LiveStatTile
          label="Study Time"
          value={kpi.totalStudyMinutes}
          suffix="m"
          series={kpi.cbtMinutesSeries}
          tint="#FFC21A"
          sublabel={`${kpi.totalCbtMinutes}m tests + ${kpi.totalClockMinutes}m clock`}
          reducedMotion={reducedMotion}
        />
        <LiveStatTile
          label="Questions Solved"
          value={kpi.totalSolvedQs}
          series={kpi.solvedSeries}
          tint="#2E8BFF"
          sublabel={`${syllabusStats.totalRevised}/${syllabusStats.total} chapters revised`}
          reducedMotion={reducedMotion}
        />
      </div>

      {/* 2. ScrubChart Score & Accuracy Trajectory */}
      <ScrubChart
        seriesList={chartSeriesList}
        suffix="%"
        lineColor="#2E8BFF"
        reducedMotion={reducedMotion}
      />

      {/* 3. Activity Heatmap + Subject Mastery Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7">
          <ActivityHeatmap
            dailyMinutes={dailyMinutes}
            weeks={18}
            unitSuffix="min"
            accentHex="#2E8BFF"
            reducedMotion={reducedMotion}
          />
        </div>

        <div className="lg:col-span-5 space-y-4">
          {/* Subject Mastery Card */}
          <div className="glass-panel-strong rounded-[24px] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
                  Subject Mastery
                </h2>
                <p className="text-xs text-[#141414]/55 dark:text-[#F4F3EF]/55">
                  Score % from tests + Class 11 & 12 revision
                </p>
              </div>
              <TrendingUp className="w-4 h-4 text-[#2E8BFF]" />
            </div>

            <div className="space-y-3.5">
              {subjectMastery.map((sub) => (
                <div
                  key={sub.subject}
                  className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-display font-bold text-[#141414] dark:text-[#F4F3EF]">
                      {sub.subject}
                    </span>
                    <span className="font-mono-num font-bold text-[#141414] dark:text-[#F4F3EF]">
                      {sub.pct !== null ? `${sub.pct}% score` : "No attempts"}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, sub.pct ?? 0)}%` }}
                      transition={PIECE_MOTION.calm}
                      style={{ backgroundColor: sub.color }}
                      className="h-full rounded-full"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#141414]/55 dark:text-[#F4F3EF]/55">
                    <span className="font-mono-num">
                      {sub.accPct !== null
                        ? `${sub.accPct}% accuracy (${sub.questionCount} Qs)`
                        : "Attempt a paper to measure"}
                    </span>
                    <span className="font-mono-num">
                      {sub.revisedCount}/{sub.totalChapters} ch revised
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Syllabus & Notebook Quick Links */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onOpenSyllabus}
              className="glass-panel rounded-2xl p-4 text-left hover:border-black/25 dark:hover:border-white/25 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#00C4A7]">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Syllabus</span>
              </div>
              <div className="mt-1.5 font-mono-num text-2xl font-bold text-[#141414] dark:text-[#F4F3EF]">
                {syllabusStats.pct}%
              </div>
              <div className="text-[11px] text-[#141414]/55 dark:text-[#F4F3EF]/55">
                {syllabusStats.totalRevised}/{syllabusStats.total} revised
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenNotebook}
              className="glass-panel rounded-2xl p-4 text-left hover:border-black/25 dark:hover:border-white/25 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FFC21A]">
                <Bookmark className="w-3.5 h-3.5" />
                <span>Notebook</span>
              </div>
              <div className="mt-1.5 font-mono-num text-2xl font-bold text-[#141414] dark:text-[#F4F3EF]">
                {bookmarkCount}
              </div>
              <div className="text-[11px] text-[#141414]/55 dark:text-[#F4F3EF]/55">
                Saved mistakes
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* 4. Report History & Dual-Thumb RangeSlider Filter */}
      <div className="glass-panel-strong rounded-[24px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#2E8BFF] mb-1">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filter Report History</span>
            </div>
            <h2 className="font-display text-xl font-bold text-[#141414] dark:text-[#F4F3EF]">
              Completed Tests ({filteredAttempts.length})
            </h2>
          </div>

          <div className="flex items-center gap-1.5 glass-panel p-1 rounded-full">
            {(["All", "JEE Main", "JEE Advanced"] as const).map((ex) => {
              const active = examFilter === ex;
              return (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setExamFilter(ex)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-[#141414] dark:bg-[#F4F3EF] text-white dark:text-[#0B0B0C]"
                      : "text-[#141414]/65 dark:text-[#F4F3EF]/65 hover:text-[#141414] dark:hover:text-[#F4F3EF]"
                  }`}
                >
                  {ex}
                </button>
              );
            })}
          </div>
        </div>

        {/* Liquid RangeSlider */}
        <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] px-4 py-4">
          <RangeSlider
            label="Score Percentage Band"
            value={scoreRange}
            min={0}
            max={100}
            step={5}
            minimumDistance={5}
            format={(v) => `${v}%`}
            onChange={setScoreRange}
            accentColor="#2E8BFF"
            reducedMotion={reducedMotion}
          />
        </div>

        {/* Filtered List */}
        {filteredAttempts.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#141414]/55 dark:text-[#F4F3EF]/55">
            No test attempts match this filter range ({scoreRange[0]}% –{" "}
            {scoreRange[1]}%).
          </div>
        ) : (
          <div className="divide-y divide-black/8 dark:divide-white/8">
            {filteredAttempts.map((a) => {
              const pct =
                a.maxScore > 0
                  ? Math.max(0, Math.round((a.score / a.maxScore) * 100))
                  : 0;
              const mins = Math.max(1, Math.round(a.timeSpentSeconds / 60));
              return (
                <div
                  key={a.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#2E8BFF]">
                        {a.exam} {a.year}
                      </span>
                      <span className="text-[11px] text-[#141414]/45 dark:text-[#F4F3EF]/45">
                        · {a.shift}
                      </span>
                      <span className="text-[11px] text-[#141414]/45 dark:text-[#F4F3EF]/45">
                        · {formatDateFull(a.timestamp)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#141414]/65 dark:text-[#F4F3EF]/65">
                      Subject: {a.subject} · Correct{" "}
                      <span className="font-mono-num font-semibold text-[#00C4A7]">
                        {a.correctCount}
                      </span>{" "}
                      · Wrong{" "}
                      <span className="font-mono-num font-semibold text-[#FF2A1F]">
                        {a.incorrectCount}
                      </span>{" "}
                      · {mins}m spent
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <div className="font-mono-num text-base font-bold text-[#141414] dark:text-[#F4F3EF]">
                        {a.score}/{a.maxScore}
                      </div>
                      <div className="text-[11px] font-mono-num text-[#141414]/55 dark:text-[#F4F3EF]/55">
                        {a.accuracyPercent}% accuracy
                        {a.bestScore !== undefined && a.bestScore > a.score
                          ? ` · Best ${a.bestScore}`
                          : ""}
                      </div>
                    </div>
                    <div
                      className={`px-2.5 py-1 rounded-full text-xs font-mono-num font-bold ${
                        pct >= 70
                          ? "bg-[#00C4A7]/15 text-[#009980] dark:text-[#00C4A7]"
                          : pct >= 45
                          ? "bg-[#FFC21A]/20 text-[#9A6E00] dark:text-[#FFC21A]"
                          : "bg-[#FF2A1F]/15 text-[#FF2A1F]"
                      }`}
                    >
                      {pct}%
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </motion.section>
  );
};
