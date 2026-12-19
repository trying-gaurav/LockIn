import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Atom,
  Calculator,
  Calendar,
  Clock,
  FlaskConical,
  Infinity as InfinityIcon,
  Layers,
  Play,
} from "lucide-react";
import { ClassLevel, JEE_YEARS, NTA_CHAPTER_CATALOG } from "../../data/jeeData";
import {
  computeArchiveDistribution,
  getSyncArchiveQuestions,
  loadAllArchiveQuestions,
  normalizeChapterToCatalog,
} from "../../data/paperEngine";
import {
  ExamType,
  JeeQuestion,
  SubjectFilter,
  SubjectName,
  TestConfig,
} from "../../data/jeeTypes";
import { DepthCarousel, DepthCarouselItem } from "../swiftpieces/DepthCarousel";
import { MagneticBackButton } from "../swiftpieces/MagneticBackButton";
import { ScrubStepper } from "../swiftpieces/ScrubStepper";
import { PIECE_MOTION } from "../swiftpieces/motion";

interface PyqSubjectScreenProps {
  exam: ExamType;
  onBack: () => void;
  onStartTimedPyq: (config: TestConfig) => void;
  onStartUntimedPyq: (
    subject: SubjectFilter,
    chapter: string,
    year?: number | "All"
  ) => void;
  reducedMotion?: boolean;
}

const PYQ_SUBJECTS: {
  id: SubjectFilter;
  title: string;
  subtitle: string;
  accent: string;
  icon: typeof Atom;
}[] = [
  {
    id: "Physics",
    title: "Physics",
    subtitle: "Class 11 & 12 Mechanics, Electrodynamics, Optics & Modern",
    accent: "#2E8BFF",
    icon: Atom,
  },
  {
    id: "Chemistry",
    title: "Chemistry",
    subtitle: "Class 11 & 12 Physical, Inorganic & Organic NTA Units",
    accent: "#FFC21A",
    icon: FlaskConical,
  },
  {
    id: "Mathematics",
    title: "Mathematics",
    subtitle: "Class 11 & 12 Algebra, Coordinate, Calculus & Vectors",
    accent: "#00C4A7",
    icon: Calculator,
  },
  {
    id: "All",
    title: "All Subjects Combined",
    subtitle: "Complete Class 11 & 12 Physics + Chemistry + Maths bank",
    accent: "#FF005C",
    icon: Layers,
  },
];

const CHAPTER_COLORS = ["#2E8BFF", "#FFC21A", "#00C4A7", "#FF005C", "#FF2A1F"];

export const PyqSubjectScreen: React.FC<PyqSubjectScreenProps> = ({
  exam,
  onBack,
  onStartTimedPyq,
  onStartUntimedPyq,
  reducedMotion = false,
}) => {
  const [selectedSubject, setSelectedSubject] =
    useState<SubjectFilter>("Physics");
  const [classFilter, setClassFilter] = useState<"All" | ClassLevel>("All");
  const [selectedYear, setSelectedYear] = useState<number | "All">("All");
  const [selectedChapter, setSelectedChapter] = useState<string>("All");
  const [timerMode, setTimerMode] = useState<"timer" | "without-timer">(
    "timer"
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [archiveQuestions, setArchiveQuestions] = useState<JeeQuestion[]>(() =>
    getSyncArchiveQuestions()
  );
  const [archiveLoaded, setArchiveLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    loadAllArchiveQuestions().then((all) => {
      if (active) {
        setArchiveQuestions(all);
        setArchiveLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const yearFilteredQuestions = useMemo(() => {
    if (selectedYear === "All") return archiveQuestions;
    return archiveQuestions.filter((q) => q.year === selectedYear);
  }, [archiveQuestions, selectedYear]);

  const yearCountMap = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const q of archiveQuestions) {
      if (selectedSubject !== "All" && q.subject !== selectedSubject) continue;
      if (
        selectedChapter !== "All" &&
        normalizeChapterToCatalog(q.subject, q.chapter) !== selectedChapter &&
        q.chapter !== selectedChapter
      ) {
        continue;
      }
      counts[q.year] = (counts[q.year] ?? 0) + 1;
    }
    return counts;
  }, [archiveQuestions, selectedSubject, selectedChapter]);

  // Compute deduplicated 2010–2026 Main + Advanced counts across every chapter & subject (respecting selectedYear)
  const distribution = useMemo(
    () => computeArchiveDistribution(yearFilteredQuestions),
    [yearFilteredQuestions]
  );

  // Verification console output (chapter table + subject totals + unmatched warnings)
  useEffect(() => {
    if (!archiveLoaded) return;
    console.table(distribution.tableRows);
    console.info("[LockkIn(x) Question Bank Totals (2010–2026 Main + Adv)]", {
      Physics: distribution.bySubject.Physics.total,
      Chemistry: distribution.bySubject.Chemistry.total,
      Mathematics: distribution.bySubject.Mathematics.total,
      AllSubjectsCombined: distribution.combined.total,
    });
    if (distribution.unmatched.length > 0) {
      console.warn(
        "[LockkIn(x) Questions with missing or unmatched chapter]",
        distribution.unmatched
      );
    }
  }, [archiveLoaded, distribution]);

  // Build DepthCarousel chapter items with real deduplicated totals respecting Class 11 / 12 filter
  const chapterItems: DepthCarouselItem[] = useMemo(() => {
    const safeCatalog = Array.isArray(NTA_CHAPTER_CATALOG)
      ? NTA_CHAPTER_CATALOG
      : [];

    const catalogChapters = safeCatalog.filter((ch) => {
      if (selectedSubject !== "All" && ch.subject !== selectedSubject) {
        return false;
      }
      if (classFilter !== "All" && ch.classLevel !== classFilter) return false;
      return true;
    });

    const displayedCatalogTotal = catalogChapters.reduce((sum, meta) => {
      const counts =
        distribution?.byChapterKey?.[`${meta.subject}::${meta.chapter}`];
      return sum + (counts?.total ?? 0);
    }, 0);

    // Include any unmatched/uncataloged chapters when viewing Class 11 & 12 so zero questions are silently dropped
    const extraChapters: Array<{
      subject: SubjectName;
      chapter: string;
      total: number;
    }> = [];
    if (classFilter === "All") {
      const seenExtra = new Set<string>();
      for (const item of distribution?.unmatched ?? []) {
        if (selectedSubject !== "All" && item.subject !== selectedSubject) {
          continue;
        }
        const chapterLabel = (item.rawChapter || "Uncategorized").trim();
        const key = `${item.subject}::${chapterLabel}`;
        if (seenExtra.has(key)) continue;
        seenExtra.add(key);
        const total = distribution?.byChapterKey?.[key]?.total ?? 1;
        extraChapters.push({
          subject: item.subject,
          chapter: chapterLabel,
          total,
        });
      }
    }

    const extraTotal = extraChapters.reduce((sum, ex) => sum + ex.total, 0);
    const displayedTotal = displayedCatalogTotal + extraTotal;
    const totalChaptersShown = catalogChapters.length + extraChapters.length;

    const list: DepthCarouselItem[] = [
      {
        id: "All",
        eyebrow:
          classFilter === "All"
            ? `${selectedSubject === "All" ? "FULL SYLLABUS" : selectedSubject} · 11 & 12`
            : `${classFilter} · ${selectedSubject}`,
        topRightLabel: `${displayedTotal} Q${displayedTotal === 1 ? "" : "s"}`,
        title: "All Chapters",
        subtitle: `${totalChaptersShown} official NTA chapters`,
        accentColor: "#FFC21A",
      },
    ];

    catalogChapters.forEach((meta, idx) => {
      const count =
        distribution?.byChapterKey?.[`${meta.subject}::${meta.chapter}`]?.total ??
        0;

      list.push({
        id: meta.chapter,
        eyebrow: `${meta.classLevel} · ${meta.subject}`,
        topRightLabel: `${count} Q${count === 1 ? "" : "s"}`,
        title: meta.chapter,
        subtitle: `${meta.weightage} · Main & Adv`,
        accentColor: CHAPTER_COLORS[(idx + 1) % CHAPTER_COLORS.length],
      });
    });

    extraChapters.forEach((ex, idx) => {
      list.push({
        id: ex.chapter,
        eyebrow: `Archive · ${ex.subject}`,
        topRightLabel: `${ex.total} Q${ex.total === 1 ? "" : "s"}`,
        title: ex.chapter,
        subtitle: `Unmatched Chapter · Main & Adv`,
        accentColor:
          CHAPTER_COLORS[(catalogChapters.length + idx + 1) % CHAPTER_COLORS.length],
      });
    });

    return list;
  }, [distribution, selectedSubject, classFilter]);

  useEffect(() => {
    if (!chapterItems.some((item) => item.id === selectedChapter)) {
      setSelectedChapter("All");
    }
  }, [chapterItems, selectedChapter]);

  const subjectCardTotal = (id: SubjectFilter): number => {
    if (id === "All") {
      return (
        (distribution?.bySubject?.Physics?.total ?? 0) +
        (distribution?.bySubject?.Chemistry?.total ?? 0) +
        (distribution?.bySubject?.Mathematics?.total ?? 0)
      );
    }
    return distribution?.bySubject?.[id as SubjectName]?.total ?? 0;
  };

  const handleSubjectChange = (subj: SubjectFilter) => {
    setSelectedSubject(subj);
    setSelectedChapter("All");
  };

  const handleClassFilterChange = (lvl: "All" | ClassLevel) => {
    setClassFilter(lvl);
    setSelectedChapter("All");
  };

  const handleLaunch = () => {
    if (timerMode === "timer") {
      onStartTimedPyq({
        exam,
        mode: "pyq",
        year: selectedYear === "All" ? 2026 : selectedYear,
        yearFilter: selectedYear,
        shift:
          selectedChapter === "All"
            ? exam === "JEE Advanced"
              ? "Paper 1"
              : "Jan Shift 1"
            : selectedChapter,
        subject: selectedSubject,
        chapter: selectedChapter,
        timed: true,
        durationMinutes: Math.min(180, Math.max(1, durationMinutes)),
      });
    } else {
      onStartUntimedPyq(selectedSubject, selectedChapter, selectedYear);
    }
  };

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
          label="Back to PYQ Exams"
          onClick={onBack}
          reducedMotion={reducedMotion}
        />
      </div>

      <div className="mb-7">
        <p className="text-xs font-semibold tracking-wider text-[#2E8BFF] mb-1.5">
          Subject & Chapter Selection · {exam} PYQs (Class 11 & 12)
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
          Pick Subject, Chapter & Timer Mode
        </h2>
      </div>

      {/* Subject Selector Cards with Real Deduplicated Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        {PYQ_SUBJECTS.map((subj) => {
          const Icon = subj.icon;
          const active = selectedSubject === subj.id;
          const totalCount = subjectCardTotal(subj.id);
          return (
            <motion.button
              key={subj.id}
              type="button"
              onClick={() => handleSubjectChange(subj.id)}
              whileTap={reducedMotion ? undefined : { scale: 0.98 }}
              transition={PIECE_MOTION.tight}
              className={`p-5 rounded-[24px] text-left transition-all cursor-pointer border flex items-start gap-4 ${
                active
                  ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0D12] border-transparent shadow-[0_14px_32px_rgba(0,0,0,0.16)]"
                  : "glass-panel text-[#141414] dark:text-[#F4F3EF] hover:border-black/25 dark:hover:border-white/25"
              }`}
            >
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-[#141414]"
                style={{ backgroundColor: subj.accent }}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display text-lg font-bold truncate">
                    {subj.title}
                  </div>
                  <span
                    className={`shrink-0 font-mono-num text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                      active
                        ? "bg-white/15 text-white dark:bg-black/12 dark:text-[#0B0D12]"
                        : "bg-black/8 dark:bg-white/10 text-[#141414]/80 dark:text-[#F4F3EF]/85"
                    }`}
                  >
                    {totalCount} Qs
                  </span>
                </div>
                <p
                  className={`text-xs mt-1 leading-relaxed ${
                    active ? "opacity-80" : "opacity-65"
                  }`}
                >
                  {subj.subtitle}
                </p>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* SwiftPieces DepthCarousel for Full Class 11 & 12 NTA Chapter Selection + Year-Wise Filter */}
      <div className="glass-panel rounded-[28px] p-5 sm:p-6 mb-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65">
            NTA {exam} Chapter Catalog ({chapterItems.length - 1} Chapters
            {selectedYear !== "All" ? ` · ${selectedYear} PYQs` : ""})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Year-Wise Selector */}
            <label className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-xl bg-black/5 dark:bg-white/6 text-xs font-semibold text-[#141414] dark:text-[#F4F3EF]">
              <Calendar className="w-3.5 h-3.5 text-[#2E8BFF] shrink-0" />
              <select
                aria-label="Filter chapters by year"
                value={selectedYear === "All" ? "All" : String(selectedYear)}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedYear(val === "All" ? "All" : Number(val));
                }}
                className="bg-transparent text-xs font-semibold text-[#141414] dark:text-[#F4F3EF] focus:outline-none cursor-pointer"
              >
                <option value="All" className="bg-white dark:bg-[#141416]">
                  All Years (2010–2026)
                </option>
                {JEE_YEARS.map((y) => (
                  <option
                    key={y}
                    value={y}
                    className="bg-white dark:bg-[#141416]"
                  >
                    {y} ({yearCountMap[y] ?? 0} Qs)
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-black/5 dark:bg-white/6">
              {(["All", "Class 11", "Class 12"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => handleClassFilterChange(lvl)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    classFilter === lvl
                      ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0D12]"
                      : "text-[#141414]/70 dark:text-[#F4F3EF]/70 hover:opacity-100"
                  }`}
                >
                  {lvl === "All" ? "Class 11 & 12" : lvl}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Quick Year-Wise Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedYear("All")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedYear === "All"
                ? "bg-[#2E8BFF] text-white"
                : "bg-black/5 dark:bg-white/6 text-[#141414]/70 dark:text-[#F4F3EF]/70 hover:text-[#141414] dark:hover:text-[#F4F3EF]"
            }`}
          >
            All Years
          </button>
          {JEE_YEARS.map((y) => {
            const count = yearCountMap[y] ?? 0;
            const active = selectedYear === y;
            return (
              <button
                key={y}
                type="button"
                onClick={() => setSelectedYear(y)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-mono-num font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? "bg-[#2E8BFF] text-white"
                    : count > 0
                    ? "bg-black/5 dark:bg-white/6 text-[#141414]/80 dark:text-[#F4F3EF]/85 hover:bg-black/10 dark:hover:bg-white/12"
                    : "bg-black/[0.025] dark:bg-white/[0.03] text-[#141414]/40 dark:text-[#F4F3EF]/40 hover:text-[#141414]/70 dark:hover:text-[#F4F3EF]/70"
                }`}
              >
                {y}
                {count > 0 ? ` (${count})` : ""}
              </button>
            );
          })}
        </div>

        <DepthCarousel
          items={chapterItems}
          selectedId={selectedChapter}
          onSelect={setSelectedChapter}
          label={`Browse ${selectedSubject} Chapters (${classFilter === "All" ? "Class 11 & 12" : classFilter}${selectedYear !== "All" ? ` · ${selectedYear}` : ""})`}
          reducedMotion={reducedMotion}
        />
      </div>

      {/* TIMER vs WITHOUT TIMER with SwiftPieces ScrubStepper */}
      <div className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-5 mb-6">
        <div className="text-xs font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
          Choose Practice Clock for {selectedSubject} ({selectedChapter})
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTimerMode("timer")}
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
              timerMode === "timer"
                ? "bg-[#2E8BFF]/15 border-[#2E8BFF] text-[#141414] dark:text-[#F4F3EF]"
                : "bg-white/50 dark:bg-white/4 border-black/10 dark:border-white/10 opacity-75"
            }`}
          >
            <div className="flex items-center gap-2 font-display text-base font-bold">
              <Clock className="w-4 h-4 text-[#2E8BFF]" />
              <span>Timer (Timed PYQ Session)</span>
            </div>
            <p className="mt-1 text-xs opacity-70">
              Set 1–180 min with ScrubStepper, solve in CBT view, then view
              Report.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setTimerMode("without-timer")}
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
              timerMode === "without-timer"
                ? "bg-[#00C4A7]/15 border-[#00C4A7] text-[#141414] dark:text-[#F4F3EF]"
                : "bg-white/50 dark:bg-white/4 border-black/10 dark:border-white/10 opacity-75"
            }`}
          >
            <div className="flex items-center gap-2 font-display text-base font-bold">
              <InfinityIcon className="w-4 h-4 text-[#00C4A7]" />
              <span>Without Timer (Untimed Study)</span>
            </div>
            <p className="mt-1 text-xs opacity-70">
              Practice with FlipCard hints & generate your Report when finished.
            </p>
          </button>
        </div>

        {timerMode === "timer" && (
          <div className="pt-4 border-t border-black/8 dark:border-white/10">
            <div className="text-xs font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60 mb-3">
              Set PYQ Timer Duration (ScrubStepper · 1–180 min)
            </div>
            <ScrubStepper
              value={durationMinutes}
              onChange={setDurationMinutes}
              min={1}
              max={180}
              step={1}
              unit="min"
              presets={[10, 20, 30, 60, 120]}
              reducedMotion={reducedMotion}
            />
          </div>
        )}
      </div>

      {/* Launch Button */}
      <div className="glass-panel-strong rounded-[26px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
            Selected Path
          </div>
          <div className="font-display text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
            PYQ → {exam} → {selectedSubject} ({selectedChapter} ·{" "}
            {selectedYear === "All" ? "All Years" : selectedYear}) →{" "}
            {timerMode === "timer"
              ? `Timer (${durationMinutes}m)`
              : "Without Timer"}
          </div>
        </div>

        <motion.button
          type="button"
          onClick={handleLaunch}
          whileHover={reducedMotion ? undefined : { scale: 1.02 }}
          whileTap={reducedMotion ? undefined : { scale: 0.96 }}
          transition={PIECE_MOTION.tight}
          className="px-6 py-3.5 rounded-xl bg-[#2E8BFF] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(46,139,255,0.35)] hover:brightness-105 transition cursor-pointer whitespace-nowrap shrink-0"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>
            {timerMode === "timer"
              ? "Start Timed PYQ Session"
              : "Start Untimed PYQ Practice"}
          </span>
        </motion.button>
      </div>
    </motion.section>
  );
};
