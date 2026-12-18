import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  BarChart3,
  Bookmark,
  BookmarkCheck,
  Calendar,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { JEE_YEARS, NTA_CHAPTER_CATALOG } from "../../data/jeeData";
import {
  getSyncArchiveQuestions,
  loadAllArchiveQuestions,
} from "../../data/paperEngine";
import {
  DifficultyLevel,
  ExamType,
  JeeQuestion,
  QuestionResponse,
  SubjectFilter,
} from "../../data/jeeTypes";
import { FlipCard } from "../swiftpieces/FlipCard";
import { MagneticBackButton } from "../swiftpieces/MagneticBackButton";
import { PIECE_MOTION } from "../swiftpieces/motion";

interface PyqPracticeScreenProps {
  initialExam?: ExamType | "All";
  initialSubject?: SubjectFilter;
  initialChapter?: string;
  initialYear?: string;
  onBack: () => void;
  bookmarkedIds: string[];
  onToggleBookmark: (questionId: string) => void;
  onStartTimedDrill: (
    exam: ExamType,
    subject: SubjectFilter,
    chapter?: string,
    yearFilter?: number | "All"
  ) => void;
  onFinishReport: (
    questions: JeeQuestion[],
    responses: Record<string, QuestionResponse>,
    timeSpentSeconds: number,
    exam: ExamType,
    subject: SubjectFilter
  ) => void;
  reducedMotion?: boolean;
}

export const PyqPracticeScreen: React.FC<PyqPracticeScreenProps> = ({
  initialExam = "All",
  initialSubject = "All",
  initialChapter = "All",
  initialYear = "All",
  onBack,
  bookmarkedIds,
  onToggleBookmark,
  onStartTimedDrill,
  onFinishReport,
  reducedMotion = false,
}) => {
  const [examFilter, setExamFilter] = useState<ExamType | "All">(initialExam);
  const [subjectFilter, setSubjectFilter] =
    useState<SubjectFilter>(initialSubject);
  const [yearFilter, setYearFilter] = useState<string>(initialYear);
  useEffect(() => {
    setYearFilter(initialYear);
  }, [initialYear]);
  const [groupByYear, setGroupByYear] = useState<boolean>(false);
  const [difficultyFilter, setDifficultyFilter] = useState<
    DifficultyLevel | "All"
  >("All");
  const [chapterFilter, setChapterFilter] = useState<string>(initialChapter);

  // Track elapsed seconds for the Untimed PYQ Report
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Unified archive questions (built-in + custom verified imports + /public/papers/*.json)
  const [archiveQuestions, setArchiveQuestions] = useState<JeeQuestion[]>(() =>
    getSyncArchiveQuestions()
  );
  useEffect(() => {
    let active = true;
    loadAllArchiveQuestions().then((all) => {
      if (active) setArchiveQuestions(all);
    });
    return () => {
      active = false;
    };
  }, []);

  const safeArchiveQuestions = useMemo(
    () => (Array.isArray(archiveQuestions) ? archiveQuestions : []),
    [archiveQuestions]
  );
  const safeBookmarkedIds = Array.isArray(bookmarkedIds) ? bookmarkedIds : [];

  // Track user answers per question id
  const [selectedMap, setSelectedMap] = useState<Record<string, number[]>>({});
  const [numericMap, setNumericMap] = useState<Record<string, string>>({});
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [flippedHintMap, setFlippedHintMap] = useState<Record<string, boolean>>(
    {}
  );

  const availableChapters = useMemo(() => {
    const fromCatalog = (NTA_CHAPTER_CATALOG ?? []).filter((c) => {
      if (subjectFilter !== "All" && c.subject !== subjectFilter) return false;
      if (examFilter !== "All" && !c.exams.includes(examFilter)) return false;
      return true;
    }).map((c) => c.chapter);

    const fromQuestions = (
      subjectFilter === "All"
        ? safeArchiveQuestions
        : safeArchiveQuestions.filter((q) => q.subject === subjectFilter)
    ).map((q) => q.chapter).filter(Boolean);

    return Array.from(new Set([...fromCatalog, ...fromQuestions]));
  }, [safeArchiveQuestions, subjectFilter, examFilter]);

  const yearCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    safeArchiveQuestions.forEach((q) => {
      if (examFilter !== "All" && q.exam !== examFilter) return;
      if (subjectFilter !== "All" && q.subject !== subjectFilter) return;
      if (difficultyFilter !== "All" && q.difficulty !== difficultyFilter) return;
      if (chapterFilter !== "All" && q.chapter !== chapterFilter) return;
      counts[q.year] = (counts[q.year] ?? 0) + 1;
    });
    return counts;
  }, [
    safeArchiveQuestions,
    examFilter,
    subjectFilter,
    difficultyFilter,
    chapterFilter,
  ]);

  const filteredQuestions = useMemo(() => {
    const base = safeArchiveQuestions.filter((q) => {
      if (examFilter !== "All" && q.exam !== examFilter) return false;
      if (subjectFilter !== "All" && q.subject !== subjectFilter) return false;
      if (yearFilter !== "All" && q.year !== Number(yearFilter)) return false;
      if (difficultyFilter !== "All" && q.difficulty !== difficultyFilter)
        return false;
      if (chapterFilter !== "All" && q.chapter !== chapterFilter) return false;
      return true;
    });
    if (!groupByYear) return base;
    return [...base].sort((a, b) => b.year - a.year);
  }, [
    safeArchiveQuestions,
    examFilter,
    subjectFilter,
    yearFilter,
    difficultyFilter,
    chapterFilter,
    groupByYear,
  ]);

  const groupedByYearList = useMemo(() => {
    if (!groupByYear) return [];
    const groups: Array<{
      year: number;
      items: Array<{ question: JeeQuestion; globalIndex: number }>;
    }> = [];
    const indexByYear = new Map<number, number>();
    filteredQuestions.forEach((q, idx) => {
      let gIdx = indexByYear.get(q.year);
      if (gIdx === undefined) {
        gIdx = groups.length;
        indexByYear.set(q.year, gIdx);
        groups.push({ year: q.year, items: [] });
      }
      groups[gIdx].items.push({ question: q, globalIndex: idx });
    });
    return groups;
  }, [filteredQuestions, groupByYear]);

  const isQuestionCorrect = (q: JeeQuestion): boolean => {
    if (q.kind === "numeric") {
      const val = parseFloat((numericMap[q.id] ?? "").trim());
      const target = parseFloat(q.correctNumeric ?? "0");
      const tol = q.numericTolerance ?? 0.05;
      return Number.isFinite(val) && Math.abs(val - target) <= tol;
    }
    const sel = [...(selectedMap[q.id] ?? [])].sort().join(",");
    const ans = [...(q.correctIndices ?? [])].sort().join(",");
    return sel.length > 0 && sel === ans;
  };

  const toggleOption = (q: JeeQuestion, idx: number) => {
    if (checkedMap[q.id]) return;
    setSelectedMap((prev) => {
      const current = prev[q.id] ?? [];
      if (q.kind === "single") {
        return { ...prev, [q.id]: [idx] };
      }
      return {
        ...prev,
        [q.id]: current.includes(idx)
          ? current.filter((i) => i !== idx)
          : [...current, idx],
      };
    });
  };

  const handleFinishSession = () => {
    const builtResponses: Record<string, QuestionResponse> = {};
    filteredQuestions.forEach((q) => {
      builtResponses[q.id] = {
        selectedIndices: selectedMap[q.id] ?? [],
        numericValue: numericMap[q.id] ?? "",
        markedForReview: false,
        visited: true,
      };
    });
    onFinishReport(
      filteredQuestions,
      builtResponses,
      elapsedSeconds,
      examFilter === "All" ? "JEE Main" : examFilter,
      subjectFilter
    );
  };

  return (
    <motion.section
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={PIECE_MOTION.calm}
      className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-28"
    >
      {/* Magnetic Back & Report Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <MagneticBackButton
          label="Back to Subjects"
          onClick={onBack}
          reducedMotion={reducedMotion}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onStartTimedDrill(
                examFilter === "All" ? "JEE Main" : examFilter,
                subjectFilter,
                chapterFilter,
                yearFilter === "All" ? "All" : Number(yearFilter)
              )
            }
            className="px-3.5 py-2 rounded-xl glass-panel text-xs font-semibold hover:border-black/25 dark:hover:border-white/25 transition cursor-pointer whitespace-nowrap"
          >
            Switch to Timer Mode
          </button>

          <button
            type="button"
            onClick={handleFinishSession}
            disabled={filteredQuestions.length === 0}
            className="px-4 py-2 rounded-xl bg-[#00C4A7] text-[#141414] text-xs font-bold flex items-center gap-1.5 hover:brightness-105 transition cursor-pointer whitespace-nowrap disabled:opacity-40"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Finish & View Report</span>
          </button>
        </div>
      </div>

      {/* Header */}
      <div className="mb-6">
        <p className="text-xs font-semibold tracking-wider text-[#2E8BFF] mb-1">
          2010–2026 Archive · Untimed Study & Report
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
          Chapter & Year-Wise PYQ Practice
        </h2>
      </div>

      {/* Filter Bar */}
      <div className="glass-panel rounded-[24px] p-4 sm:p-5 mb-7 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {(["All", "JEE Main", "JEE Advanced"] as const).map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setExamFilter(ex)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                examFilter === ex
                  ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0B0C]"
                  : "bg-black/6 dark:bg-white/8 text-[#141414]/75 dark:text-[#F4F3EF]/75"
              }`}
            >
              {ex === "All" ? "All Exams" : ex}
            </button>
          ))}

          <span className="text-[#141414]/25 dark:text-white/25 mx-1">|</span>

          {(["All", "Physics", "Chemistry", "Mathematics"] as const).map(
            (subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => {
                  setSubjectFilter(subj);
                  setChapterFilter("All");
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  subjectFilter === subj
                    ? "bg-[#2E8BFF] text-white"
                    : "bg-black/6 dark:bg-white/8 text-[#141414]/75 dark:text-[#F4F3EF]/75"
                }`}
              >
                {subj === "All" ? "All Subjects" : subj}
              </button>
            )
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-black/8 dark:border-white/10">
          <label className="block">
            <span className="text-[11px] font-semibold text-[#141414]/55 dark:text-[#F4F3EF]/55 block mb-1">
              Chapter
            </span>
            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-white/75 dark:bg-[#141416] border border-black/10 dark:border-white/15 text-xs font-medium text-[#141414] dark:text-[#F4F3EF]"
            >
              <option value="All">All Chapters</option>
              {availableChapters.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold text-[#141414]/55 dark:text-[#F4F3EF]/55 block mb-1">
              Year
            </span>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-white/75 dark:bg-[#141416] border border-black/10 dark:border-white/15 text-xs font-medium text-[#141414] dark:text-[#F4F3EF]"
            >
              <option value="All">All Years (2010–2026)</option>
              {JEE_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold text-[#141414]/55 dark:text-[#F4F3EF]/55 block mb-1">
              Difficulty
            </span>
            <select
              value={difficultyFilter}
              onChange={(e) =>
                setDifficultyFilter(
                  e.target.value as DifficultyLevel | "All"
                )
              }
              className="w-full h-10 px-3 rounded-xl bg-white/75 dark:bg-[#141416] border border-black/10 dark:border-white/15 text-xs font-medium text-[#141414] dark:text-[#F4F3EF]"
            >
              <option value="All">All Difficulties</option>
              <option value="Easy">Easy</option>
              <option value="Moderate">Moderate</option>
              <option value="Hard">Hard</option>
            </select>
          </label>
        </div>

        {/* Year-Wise Quick Filter Chips + Group by Year Toggle */}
        <div className="pt-2 border-t border-black/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
            <button
              type="button"
              onClick={() => setYearFilter("All")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                yearFilter === "All"
                  ? "bg-[#2E8BFF] text-white"
                  : "bg-black/6 dark:bg-white/8 text-[#141414]/75 dark:text-[#F4F3EF]/75"
              }`}
            >
              All Years
            </button>
            {JEE_YEARS.filter((y) => (yearCounts[y] ?? 0) > 0 || yearFilter === String(y)).map(
              (y) => {
                const active = yearFilter === String(y);
                const cnt = yearCounts[y] ?? 0;
                return (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setYearFilter(String(y))}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-mono-num font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? "bg-[#2E8BFF] text-white"
                        : "bg-black/6 dark:bg-white/8 text-[#141414]/75 dark:text-[#F4F3EF]/75 hover:bg-black/10 dark:hover:bg-white/12"
                    }`}
                  >
                    {y} ({cnt})
                  </button>
                );
              }
            )}
          </div>

          <button
            type="button"
            onClick={() => setGroupByYear((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
              groupByYear
                ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0B0C] border-transparent"
                : "bg-black/5 dark:bg-white/6 border-black/10 dark:border-white/12 text-[#141414]/75 dark:text-[#F4F3EF]/75"
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{groupByYear ? "Grouped by Year" : "Group by Year"}</span>
          </button>
        </div>
      </div>

      {/* Results Count */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
        <span>
          Showing {filteredQuestions.length} verified PYQ
          {filteredQuestions.length === 1 ? "" : "s"}
          {yearFilter !== "All" ? ` · Year ${yearFilter}` : ""}
          {chapterFilter !== "All" ? ` · ${chapterFilter}` : ""}
        </span>
      </div>

      {/* Question Cards */}
      {filteredQuestions.length === 0 ? (
        <div className="glass-panel rounded-[26px] p-10 text-center">
          <p className="font-display text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
            No questions match this exact filter combination.
          </p>
          <button
            type="button"
            onClick={() => {
              setExamFilter("All");
              setSubjectFilter("All");
              setYearFilter("All");
              setDifficultyFilter("All");
              setChapterFilter("All");
            }}
            className="mt-4 px-4 py-2 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold cursor-pointer"
          >
            Reset All Filters
          </button>
        </div>
      ) : groupByYear ? (
        <div className="space-y-8">
          {groupedByYearList.map((group) => (
            <div key={group.year} className="space-y-4">
              <div className="flex items-center justify-between border-b border-black/10 dark:border-white/10 pb-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
                    {group.year}
                  </span>
                  <span className="text-xs font-semibold text-[#2E8BFF]">
                    · {group.items.length} Question
                    {group.items.length === 1 ? "" : "s"}
                  </span>
                </div>
              </div>

              <div className="space-y-5">
                {group.items.map(({ question: q, globalIndex: idx }) => {
                  const isChecked = !!checkedMap[q.id];
                  const isCorrect = isChecked && isQuestionCorrect(q);
                  const isBookmarked = safeBookmarkedIds.includes(q.id);
                  const selected = selectedMap[q.id] ?? [];
                  const hasInput =
                    q.kind === "numeric"
                      ? (numericMap[q.id] ?? "").trim().length > 0
                      : selected.length > 0;

                  return (
                    <div
                      key={q.id}
                      className="glass-panel perf-card rounded-[26px] p-6 sm:p-7 space-y-6"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65">
                          <span className="font-mono-num text-[#141414] dark:text-[#F4F3EF]">
                            Q{idx + 1}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {q.exam} {q.year} ({q.shift})
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#2E8BFF]">{q.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span>{q.chapter}</span>
                          <span aria-hidden="true">·</span>
                          <span>{q.difficulty}</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onToggleBookmark(q.id)}
                          aria-label={
                            isBookmarked
                              ? "Remove from Mistake Notebook"
                              : "Save to Mistake Notebook"
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            isBookmarked
                              ? "bg-[#FFC21A] text-[#141414]"
                              : "bg-black/6 dark:bg-white/8 text-[#141414]/70 dark:text-[#F4F3EF]/70 hover:bg-black/12 dark:hover:bg-white/14"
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
                              <span>Bookmark</span>
                            </>
                          )}
                        </button>
                      </div>

                      <p className="text-base sm:text-[17px] font-medium text-[#141414] dark:text-[#F4F3EF] leading-relaxed">
                        {q.prompt}
                      </p>

                      {q.imageUrl && (
                        <div className="rounded-2xl border border-black/10 dark:border-white/15 bg-white p-3 inline-block max-w-full">
                          <img
                            src={q.imageUrl}
                            alt={`Diagram for ${q.subject} ${q.year}`}
                            loading="lazy"
                            className="max-h-64 w-auto object-contain rounded-lg"
                          />
                        </div>
                      )}

                      {q.kind === "numeric" ? (
                        <div className="max-w-xs space-y-2">
                          <label className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 block">
                            Enter Numerical Answer
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={isChecked}
                            value={numericMap[q.id] ?? ""}
                            onChange={(e) =>
                              setNumericMap((prev) => ({
                                ...prev,
                                [q.id]: e.target.value,
                              }))
                            }
                            placeholder="e.g. 48"
                            className="w-full h-12 px-4 rounded-xl bg-white/85 dark:bg-[#141416] border border-black/15 dark:border-white/20 font-mono-num text-base font-bold text-[#141414] dark:text-[#F4F3EF]"
                          />
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {(q.options ?? []).map((opt, oIdx) => {
                            const isSelected = selected.includes(oIdx);
                            const isAns = q.correctIndices?.includes(oIdx);
                            let styleClass =
                              "bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/12 text-[#141414] dark:text-[#F4F3EF] hover:border-black/25 dark:hover:border-white/25";
                            let badgeClass =
                              "bg-black/8 dark:bg-white/12 text-[#141414] dark:text-[#F4F3EF]";

                            if (isChecked) {
                              if (isAns) {
                                styleClass =
                                  "bg-[#00C4A7]/22 border-2 border-[#00C4A7] text-[#141414] dark:text-white shadow-[0_0_20px_rgba(0,196,167,0.18)]";
                                badgeClass = "bg-[#00C4A7] text-[#0B0B0C]";
                              } else if (isSelected && !isAns) {
                                styleClass =
                                  "bg-[#FF2A1F]/22 border-2 border-[#FF2A1F] text-[#141414] dark:text-white shadow-[0_0_20px_rgba(255,42,31,0.16)]";
                                badgeClass = "bg-[#FF2A1F] text-white";
                              }
                            } else if (isSelected) {
                              styleClass =
                                "bg-[#2E8BFF]/22 border-2 border-[#2E8BFF] text-[#141414] dark:text-white shadow-[0_0_18px_rgba(46,139,255,0.16)]";
                              badgeClass = "bg-[#2E8BFF] text-white";
                            }

                            return (
                              <button
                                key={opt}
                                type="button"
                                disabled={isChecked}
                                onClick={() => toggleOption(q, oIdx)}
                                className={`p-4 rounded-2xl text-left text-sm sm:text-[15px] font-medium flex items-center gap-3.5 transition-all cursor-pointer ${styleClass}`}
                              >
                                <span
                                  className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono-num text-xs font-bold shrink-0 transition-colors ${badgeClass}`}
                                >
                                  {String.fromCharCode(65 + oIdx)}
                                </span>
                                <span className="flex-1 leading-snug">{opt}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="pt-3 border-t border-black/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex flex-wrap items-center gap-3">
                          {!isChecked ? (
                            <button
                              type="button"
                              disabled={!hasInput}
                              onClick={() =>
                                setCheckedMap((prev) => ({ ...prev, [q.id]: true }))
                              }
                              className="px-4 py-2.5 rounded-xl bg-[#141414] dark:bg-[#F4F3EF] text-white dark:text-[#0B0B0C] text-xs font-semibold disabled:opacity-35 cursor-pointer"
                            >
                              Check Answer
                            </button>
                          ) : (
                            <div className="flex flex-wrap items-center gap-3">
                              <div
                                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold ${
                                  isCorrect
                                    ? "bg-[#00C4A7]/16 border-[#00C4A7]/45 text-[#00C4A7]"
                                    : "bg-[#FF2A1F]/14 border-[#FF2A1F]/40 text-[#FF2A1F]"
                                }`}
                              >
                                {isCorrect ? (
                                  <>
                                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                                    <span>Correct (+{q.marksCorrect})</span>
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="w-4 h-4 shrink-0" />
                                    <span>Incorrect</span>
                                    <span className="mx-1 opacity-50">|</span>
                                    <span className="text-[#00C4A7] font-mono-num">
                                      Correct Answer:{" "}
                                      {q.kind === "numeric"
                                        ? q.correctNumeric
                                        : q.correctIndices
                                            ?.map((i) => String.fromCharCode(65 + i))
                                            .join(", ")}
                                    </span>
                                  </>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setCheckedMap((prev) => ({
                                    ...prev,
                                    [q.id]: false,
                                  }));
                                  setSelectedMap((prev) => ({ ...prev, [q.id]: [] }));
                                  setNumericMap((prev) => ({ ...prev, [q.id]: "" }));
                                }}
                                className="text-xs font-semibold text-[#2E8BFF] hover:underline cursor-pointer"
                              >
                                Retry
                              </button>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setFlippedHintMap((prev) => ({
                              ...prev,
                              [q.id]: !prev[q.id],
                            }))
                          }
                          className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 hover:text-[#2E8BFF] transition-colors cursor-pointer"
                        >
                          {flippedHintMap[q.id]
                            ? "Hide Formula FlipCard"
                            : "Flip for Formula Hint"}
                        </button>
                      </div>

                      {(flippedHintMap[q.id] || isChecked) && (
                        <div className="pt-2">
                          <FlipCard
                            isFlipped={!!isChecked && !flippedHintMap[q.id]}
                            onFlip={(f) =>
                              setFlippedHintMap((prev) => ({ ...prev, [q.id]: !f }))
                            }
                            showHintPill={false}
                            reducedMotion={reducedMotion}
                            className="w-full h-[140px]"
                            front={
                              <div className="w-full h-full bg-[#FFC21A]/90 text-[#141414] p-5 flex flex-col justify-center">
                                <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                                  Formula Hint · {q.formulaHintTitle}
                                </div>
                                <div className="mt-1 font-mono-num text-sm font-semibold">
                                  {q.formulaHint}
                                </div>
                              </div>
                            }
                            back={
                              <div className="w-full h-full bg-[#2E8BFF] text-white p-5 flex flex-col justify-center">
                                <div className="text-[11px] font-bold uppercase tracking-wider opacity-85">
                                  Step-by-Step Solution
                                </div>
                                <div className="mt-1 text-sm font-medium leading-relaxed">
                                  {q.solution}
                                </div>
                              </div>
                            }
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {filteredQuestions.map((q, idx) => {
            const isChecked = !!checkedMap[q.id];
            const isCorrect = isChecked && isQuestionCorrect(q);
            const isBookmarked = safeBookmarkedIds.includes(q.id);
            const selected = selectedMap[q.id] ?? [];
            const hasInput =
              q.kind === "numeric"
                ? (numericMap[q.id] ?? "").trim().length > 0
                : selected.length > 0;

            return (
              <div
                key={q.id}
                className="glass-panel perf-card rounded-[26px] p-6 sm:p-7 space-y-6"
              >
                {/* Metadata Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65">
                    <span className="font-mono-num text-[#141414] dark:text-[#F4F3EF]">
                      Q{idx + 1}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {q.exam} {q.year} ({q.shift})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#2E8BFF]">{q.subject}</span>
                    <span aria-hidden="true">·</span>
                    <span>{q.chapter}</span>
                    <span aria-hidden="true">·</span>
                    <span>{q.difficulty}</span>
                    {q.isDropped && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#00C4A7] font-bold">
                          NTA Bonus (+{q.marksCorrect})
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleBookmark(q.id)}
                    aria-label={
                      isBookmarked
                        ? "Remove from Mistake Notebook"
                        : "Save to Mistake Notebook"
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isBookmarked
                        ? "bg-[#FFC21A] text-[#141414]"
                        : "bg-black/6 dark:bg-white/8 text-[#141414]/70 dark:text-[#F4F3EF]/70 hover:bg-black/12 dark:hover:bg-white/14"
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
                        <span>Bookmark</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Question Prompt */}
                <p className="text-base sm:text-[17px] font-medium text-[#141414] dark:text-[#F4F3EF] leading-relaxed">
                  {q.prompt}
                </p>

                {q.imageUrl && (
                  <div className="rounded-2xl border border-black/10 dark:border-white/15 bg-white p-3 inline-block max-w-full">
                    <img
                      src={q.imageUrl}
                      alt={`Diagram for ${q.subject} ${q.year}`}
                      loading="lazy"
                      className="max-h-64 w-auto object-contain rounded-lg"
                    />
                  </div>
                )}

                {/* Options or Numeric Input */}
                {q.kind === "numeric" ? (
                  <div className="max-w-xs space-y-2">
                    <label className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 block">
                      Enter Numerical Answer
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={isChecked}
                      value={numericMap[q.id] ?? ""}
                      onChange={(e) =>
                        setNumericMap((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                      placeholder="e.g. 48"
                      className="w-full h-12 px-4 rounded-xl bg-white/85 dark:bg-[#141416] border border-black/15 dark:border-white/20 font-mono-num text-base font-bold text-[#141414] dark:text-[#F4F3EF]"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {(q.options ?? []).map((opt, oIdx) => {
                      const isSelected = selected.includes(oIdx);
                      const isAns = q.correctIndices?.includes(oIdx);
                      let styleClass =
                        "bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/12 text-[#141414] dark:text-[#F4F3EF] hover:border-black/25 dark:hover:border-white/25";
                      let badgeClass =
                        "bg-black/8 dark:bg-white/12 text-[#141414] dark:text-[#F4F3EF]";

                      if (isChecked) {
                        if (isAns) {
                          styleClass =
                            "bg-[#00C4A7]/22 border-2 border-[#00C4A7] text-[#141414] dark:text-white shadow-[0_0_20px_rgba(0,196,167,0.18)]";
                          badgeClass = "bg-[#00C4A7] text-[#0B0B0C]";
                        } else if (isSelected && !isAns) {
                          styleClass =
                            "bg-[#FF2A1F]/22 border-2 border-[#FF2A1F] text-[#141414] dark:text-white shadow-[0_0_20px_rgba(255,42,31,0.16)]";
                          badgeClass = "bg-[#FF2A1F] text-white";
                        }
                      } else if (isSelected) {
                        styleClass =
                          "bg-[#2E8BFF]/22 border-2 border-[#2E8BFF] text-[#141414] dark:text-white shadow-[0_0_18px_rgba(46,139,255,0.16)]";
                        badgeClass = "bg-[#2E8BFF] text-white";
                      }

                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={isChecked}
                          onClick={() => toggleOption(q, oIdx)}
                          className={`p-4 rounded-2xl text-left text-sm sm:text-[15px] font-medium flex items-center gap-3.5 transition-all cursor-pointer ${styleClass}`}
                        >
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono-num text-xs font-bold shrink-0 transition-colors ${badgeClass}`}
                          >
                            {String.fromCharCode(65 + oIdx)}
                          </span>
                          <span className="flex-1 leading-snug">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Check / Highlighted Answer Readout + FlipCard Toggle */}
                <div className="pt-3 border-t border-black/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    {!isChecked ? (
                      <button
                        type="button"
                        disabled={!hasInput}
                        onClick={() =>
                          setCheckedMap((prev) => ({ ...prev, [q.id]: true }))
                        }
                        className="px-4 py-2.5 rounded-xl bg-[#141414] dark:bg-[#F4F3EF] text-white dark:text-[#0B0B0C] text-xs font-semibold disabled:opacity-35 cursor-pointer"
                      >
                        Check Answer
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3">
                        <div
                          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold ${
                            isCorrect
                              ? "bg-[#00C4A7]/16 border-[#00C4A7]/45 text-[#00C4A7]"
                              : "bg-[#FF2A1F]/14 border-[#FF2A1F]/40 text-[#FF2A1F]"
                          }`}
                        >
                          {isCorrect ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>Correct (+{q.marksCorrect})</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-4 h-4 shrink-0" />
                              <span>Incorrect</span>
                              <span className="mx-1 opacity-50">|</span>
                              <span className="text-[#00C4A7] font-mono-num">
                                Correct Answer:{" "}
                                {q.kind === "numeric"
                                  ? q.correctNumeric
                                  : q.correctIndices
                                      ?.map((i) => String.fromCharCode(65 + i))
                                      .join(", ")}
                              </span>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setCheckedMap((prev) => ({
                              ...prev,
                              [q.id]: false,
                            }));
                            setSelectedMap((prev) => ({ ...prev, [q.id]: [] }));
                            setNumericMap((prev) => ({ ...prev, [q.id]: "" }));
                          }}
                          className="text-xs font-semibold text-[#2E8BFF] hover:underline cursor-pointer"
                        >
                          Retry
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setFlippedHintMap((prev) => ({
                        ...prev,
                        [q.id]: !prev[q.id],
                      }))
                    }
                    className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 hover:text-[#2E8BFF] transition-colors cursor-pointer"
                  >
                    {flippedHintMap[q.id]
                      ? "Hide Formula FlipCard"
                      : "Flip for Formula Hint"}
                  </button>
                </div>

                {/* FlipCard Formula Hint & Explanation */}
                {(flippedHintMap[q.id] || isChecked) && (
                  <div className="pt-2">
                    <FlipCard
                      isFlipped={!!isChecked && !flippedHintMap[q.id]}
                      onFlip={(f) =>
                        setFlippedHintMap((prev) => ({ ...prev, [q.id]: !f }))
                      }
                      showHintPill={false}
                      reducedMotion={reducedMotion}
                      className="w-full h-[140px]"
                      front={
                        <div className="w-full h-full bg-[#FFC21A]/90 text-[#141414] p-5 flex flex-col justify-center">
                          <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                            Formula Hint · {q.formulaHintTitle}
                          </div>
                          <div className="mt-1 font-mono-num text-sm font-semibold">
                            {q.formulaHint}
                          </div>
                        </div>
                      }
                      back={
                        <div className="w-full h-full bg-[#2E8BFF] text-white p-5 flex flex-col justify-center">
                          <div className="text-[11px] font-bold uppercase tracking-wider opacity-85">
                            Step-by-Step Solution
                          </div>
                          <div className="mt-1 text-sm font-medium leading-relaxed">
                            {q.solution}
                          </div>
                        </div>
                      }
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </motion.section>
  );
};
