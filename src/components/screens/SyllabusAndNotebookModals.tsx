import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Atom,
  BookmarkX,
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Search,
} from "lucide-react";
import {
  ClassLevel,
  NTA_CHAPTER_CATALOG,
  NtaChapterMeta,
} from "../../data/jeeData";
import { getSyncArchiveQuestions } from "../../data/paperEngine";
import {
  ExamType,
  MistakeNotebookEntry,
  MistakeType,
  SubjectFilter,
  SubjectName,
} from "../../data/jeeTypes";
import { FlipCard } from "../swiftpieces/FlipCard";
import { MagneticBackButton } from "../swiftpieces/MagneticBackButton";
import { PIECE_MOTION } from "../swiftpieces/motion";

interface SyllabusScreenProps {
  onBack: () => void;
  reducedMotion?: boolean;
}

const REVISED_STORAGE_KEY = "lockln_revised_chapters_v1";

const SUBJECT_META: Record<
  SubjectName,
  {
    color: string;
    bgTint: string;
    icon: typeof Atom;
    tagline: string;
  }
> = {
  Physics: {
    color: "#2E8BFF",
    bgTint: "rgba(46, 139, 255, 0.14)",
    icon: Atom,
    tagline: "Mechanics, Thermal, Electrodynamics, Optics & Modern Physics",
  },
  Chemistry: {
    color: "#FFC21A",
    bgTint: "rgba(255, 194, 26, 0.16)",
    icon: FlaskConical,
    tagline: "Physical, Inorganic & Organic Chemistry NCERT + JEE",
  },
  Mathematics: {
    color: "#00C4A7",
    bgTint: "rgba(0, 196, 167, 0.15)",
    icon: Calculator,
    tagline: "Algebra, Coordinate Geometry, Calculus, Vectors & Probability",
  },
};

export const SyllabusScreen: React.FC<SyllabusScreenProps> = ({
  onBack,
  reducedMotion = false,
}) => {
  const [subject, setSubject] = useState<SubjectFilter>("All");
  const [classLevel, setClassLevel] = useState<"All" | ClassLevel>("All");
  const [examFilter, setExamFilter] = useState<"All" | ExamType>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandAll, setExpandAll] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [revisedMap, setRevisedMap] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(REVISED_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const getChapterKey = (item: NtaChapterMeta) =>
    `${item.subject}::${item.chapter}`;

  const toggleRevised = (item: NtaChapterMeta) => {
    const key = getChapterKey(item);
    setRevisedMap((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem(REVISED_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const toggleChapterExpand = (key: string) => {
    setExpandedKeys((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? expandAll),
    }));
  };

  const handleToggleAllFormulas = () => {
    const next = !expandAll;
    setExpandAll(next);
    setExpandedKeys({});
  };

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return NTA_CHAPTER_CATALOG.filter((item) => {
      if (subject !== "All" && item.subject !== subject) return false;
      if (classLevel !== "All" && item.classLevel !== classLevel) return false;
      if (examFilter !== "All" && !item.exams.includes(examFilter)) return false;
      if (q) {
        const hay = [
          item.chapter,
          item.subject,
          item.classLevel,
          ...item.keyFormulas,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [subject, classLevel, examFilter, searchQuery]);

  const revisedCount = useMemo(
    () =>
      NTA_CHAPTER_CATALOG.filter((item) => revisedMap[getChapterKey(item)])
        .length,
    [revisedMap]
  );

  const totalProgressPct = Math.round(
    (revisedCount / NTA_CHAPTER_CATALOG.length) * 100
  );

  const visibleSubjects: SubjectName[] = (
    ["Physics", "Chemistry", "Mathematics"] as SubjectName[]
  ).filter((s) => filteredChapters.some((ch) => ch.subject === s));

  return (
    <motion.section
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={PIECE_MOTION.calm}
      className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 pb-28 space-y-6"
    >
      <div>
        <MagneticBackButton
          label="Back to Exams"
          onClick={onBack}
          reducedMotion={reducedMotion}
        />
      </div>

      {/* Header + Student Revision Progress Card */}
      <div className="glass-panel-strong rounded-[26px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#2E8BFF] mb-1">
              Official NTA Syllabus Tracker · Class 11 & 12
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
              Syllabus & Formula Guide
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#141414]/65 dark:text-[#F4F3EF]/65">
              Organized by Subject and Class so you can track chapters and
              revise key formulas quickly.
            </p>
          </div>

          {/* Revision Progress Summary */}
          <div className="rounded-2xl bg-black/5 dark:bg-white/6 px-4 py-3 min-w-[210px] space-y-1.5 shrink-0">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#141414]/70 dark:text-[#F4F3EF]/70">
                Chapters Revised
              </span>
              <span className="font-mono-num font-bold text-[#00C4A7]">
                {revisedCount} / {NTA_CHAPTER_CATALOG.length} ({totalProgressPct}
                %)
              </span>
            </div>
            <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#00C4A7] transition-all duration-300"
                style={{ width: `${totalProgressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Search + Filters */}
        <div className="space-y-3 pt-4 border-t border-black/8 dark:border-white/10">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#141414]/45 dark:text-[#F4F3EF]/45 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chapter or formula (e.g. Kinematics, Gauss, Aldol, Bayes)..."
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-white/80 dark:bg-[#141416] border border-black/10 dark:border-white/15 text-xs sm:text-sm text-[#141414] dark:text-[#F4F3EF] placeholder:text-[#141414]/40 dark:placeholder:text-[#F4F3EF]/40 focus:outline-none focus:ring-2 focus:ring-[#2E8BFF]"
              />
            </div>

            <button
              type="button"
              onClick={handleToggleAllFormulas}
              className="h-10 px-4 rounded-xl bg-black/6 dark:bg-white/10 hover:bg-black/12 dark:hover:bg-white/16 text-xs font-semibold text-[#141414] dark:text-[#F4F3EF] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              {expandAll ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Collapse Formulas</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Expand All Formulas</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Subject Pills */}
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-black/5 dark:bg-white/6">
              {(["All", "Physics", "Chemistry", "Mathematics"] as const).map(
                (s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSubject(s)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      subject === s
                        ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0B0C]"
                        : "text-[#141414]/70 dark:text-[#F4F3EF]/70 hover:opacity-100"
                    }`}
                  >
                    {s}
                  </button>
                )
              )}
            </div>

            {/* Class Level Pills */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-black/5 dark:bg-white/6">
              {(["All", "Class 11", "Class 12"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setClassLevel(lvl)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    classLevel === lvl
                      ? "bg-[#2E8BFF] text-white"
                      : "text-[#141414]/70 dark:text-[#F4F3EF]/70 hover:opacity-100"
                  }`}
                >
                  {lvl === "All" ? "Class 11 & 12" : lvl}
                </button>
              ))}
            </div>

            {/* Exam Applicability Pills */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-black/5 dark:bg-white/6">
              {(["All", "JEE Main", "JEE Advanced"] as const).map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setExamFilter(ex)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    examFilter === ex
                      ? "bg-[#00C4A7] text-[#141414]"
                      : "text-[#141414]/70 dark:text-[#F4F3EF]/70 hover:opacity-100"
                  }`}
                >
                  {ex === "All" ? "Main & Adv" : ex}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Empty Search Fallback */}
      {filteredChapters.length === 0 ? (
        <div className="glass-panel rounded-[26px] p-10 text-center space-y-3">
          <p className="font-display text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
            No chapters match your search or filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSubject("All");
              setClassLevel("All");
              setExamFilter("All");
              setSearchQuery("");
            }}
            className="px-4 py-2 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        /* Organized Subject -> Class 11 / Class 12 Sections */
        <div className="space-y-8">
          {visibleSubjects.map((subj) => {
            const meta = SUBJECT_META[subj];
            const Icon = meta.icon;
            const subjChapters = filteredChapters.filter(
              (ch) => ch.subject === subj
            );
            const subjRevised = subjChapters.filter(
              (ch) => revisedMap[getChapterKey(ch)]
            ).length;

            const classGroups: ClassLevel[] = (
              ["Class 11", "Class 12"] as ClassLevel[]
            ).filter((lvl) => subjChapters.some((ch) => ch.classLevel === lvl));

            return (
              <div
                key={subj}
                className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-6"
              >
                {/* Subject Banner Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-black/8 dark:border-white/10">
                  <div className="flex items-center gap-3.5">
                    <div
                      className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-[#141414]"
                      style={{ backgroundColor: meta.color }}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-2xl font-bold text-[#141414] dark:text-[#F4F3EF]">
                          {subj}
                        </h3>
                        <span
                          className="font-mono-num text-[11px] font-bold px-2.5 py-0.5 rounded-full text-[#141414] dark:text-[#F4F3EF]"
                          style={{ backgroundColor: meta.bgTint }}
                        >
                          {subjChapters.length} Chapters
                        </span>
                      </div>
                      <p className="text-xs text-[#141414]/60 dark:text-[#F4F3EF]/60 mt-0.5">
                        {meta.tagline}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs font-mono-num font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 self-start sm:self-center">
                    Revised: {subjRevised}/{subjChapters.length}
                  </div>
                </div>

                {/* Class 11 & Class 12 Clean Sub-Groups */}
                <div className="space-y-6">
                  {classGroups.map((lvl) => {
                    const groupItems = subjChapters.filter(
                      (ch) => ch.classLevel === lvl
                    );

                    return (
                      <div key={lvl} className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: meta.color }}
                            />
                            <h4 className="text-xs font-bold uppercase tracking-wider text-[#141414]/75 dark:text-[#F4F3EF]/75">
                              {lvl} Syllabus ({groupItems.length} Chapters)
                            </h4>
                          </div>
                          <span className="text-[11px] text-[#141414]/50 dark:text-[#F4F3EF]/50">
                            Tap any chapter to view formulas
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {groupItems.map((item, idx) => {
                            const key = getChapterKey(item);
                            const isRevised = !!revisedMap[key];
                            const isExpanded = expandedKeys[key] ?? expandAll;
                            const isMainOnly = item.exams.length === 1;

                            return (
                              <div
                                key={key}
                                className={`rounded-2xl border transition-colors ${
                                  isRevised
                                    ? "bg-[#00C4A7]/8 border-[#00C4A7]/35"
                                    : "bg-white/55 dark:bg-white/4 border-black/8 dark:border-white/10"
                                }`}
                              >
                                <div className="p-4 flex items-start gap-3">
                                  {/* Revision Checkbox */}
                                  <button
                                    type="button"
                                    onClick={() => toggleRevised(item)}
                                    aria-label={`Mark ${item.chapter} as revised`}
                                    className={`mt-0.5 w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                      isRevised
                                        ? "bg-[#00C4A7] border-[#00C4A7] text-[#0B0B0C]"
                                        : "border-black/20 dark:border-white/25 hover:border-[#2E8BFF]"
                                    }`}
                                  >
                                    {isRevised && (
                                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                                    )}
                                  </button>

                                  {/* Clickable Chapter Info + Expand Trigger */}
                                  <button
                                    type="button"
                                    onClick={() => toggleChapterExpand(key)}
                                    className="flex-1 text-left min-w-0 cursor-pointer"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="font-display text-sm sm:text-base font-bold text-[#141414] dark:text-[#F4F3EF] leading-snug">
                                        <span className="font-mono-num text-xs opacity-45 mr-1.5">
                                          {String(idx + 1).padStart(2, "0")}.
                                        </span>
                                        {item.chapter}
                                      </div>
                                      <span className="mt-0.5 text-[#141414]/45 dark:text-[#F4F3EF]/45 shrink-0">
                                        {isExpanded ? (
                                          <ChevronUp className="w-4 h-4" />
                                        ) : (
                                          <ChevronDown className="w-4 h-4" />
                                        )}
                                      </span>
                                    </div>

                                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                                      <span className="font-mono-num px-2 py-0.5 rounded-md bg-black/6 dark:bg-white/8 text-[#141414]/75 dark:text-[#F4F3EF]/75">
                                        {item.weightage}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded-md ${
                                          isMainOnly
                                            ? "bg-[#FFC21A]/20 text-[#9A6E00] dark:text-[#FFC21A]"
                                            : "bg-[#2E8BFF]/15 text-[#2E8BFF]"
                                        }`}
                                      >
                                        {isMainOnly
                                          ? "JEE Main Only"
                                          : "Main & Advanced"}
                                      </span>
                                    </div>
                                  </button>
                                </div>

                                {/* Expandable Key Formulas Drawer */}
                                <AnimatePresence initial={false}>
                                  {isExpanded && (
                                    <motion.div
                                      initial={
                                        reducedMotion
                                          ? { opacity: 0 }
                                          : { height: 0, opacity: 0 }
                                      }
                                      animate={
                                        reducedMotion
                                          ? { opacity: 1 }
                                          : { height: "auto", opacity: 1 }
                                      }
                                      exit={
                                        reducedMotion
                                          ? { opacity: 0 }
                                          : { height: 0, opacity: 0 }
                                      }
                                      transition={PIECE_MOTION.responsive}
                                      className="overflow-hidden"
                                    >
                                      <div className="px-4 pb-4 pt-2 border-t border-black/6 dark:border-white/8 space-y-1.5">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#141414]/50 dark:text-[#F4F3EF]/50">
                                          Key Formulas to Remember
                                        </div>
                                        {item.keyFormulas.map((formula, fIdx) => (
                                          <div
                                            key={formula}
                                            className="font-mono-num text-xs bg-black/5 dark:bg-black/35 px-3 py-2 rounded-xl text-[#141414]/85 dark:text-[#F4F3EF]/90 leading-relaxed"
                                          >
                                            <span className="opacity-45 mr-1.5">
                                              {fIdx + 1}.
                                            </span>
                                            {formula}
                                          </div>
                                        ))}
                                      </div>
                                    </motion.div>
                                  )}
                                </AnimatePresence>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.section>
  );
};

interface NotebookScreenProps {
  bookmarkedIds: string[];
  onRemoveBookmark: (id: string) => void;
  mistakeEntries?: Record<string, MistakeNotebookEntry>;
  onUpdateMistake?: (
    questionId: string,
    patch: Partial<Pick<MistakeNotebookEntry, "mistakeType" | "notes" | "resolved">>
  ) => void;
  onDeleteMistake?: (questionId: string) => void;
  onBack: () => void;
  onGoToPyq: () => void;
  reducedMotion?: boolean;
}

const MISTAKE_TAGS: Array<{
  id: MistakeType;
  label: string;
  color: string;
  activeTextClass: string;
}> = [
  {
    id: "silly_mistake",
    label: "Silly Mistake",
    color: "#FFC21A",
    activeTextClass: "text-[#141414]",
  },
  {
    id: "concept_gap",
    label: "Concept Gap",
    color: "#A6444E",
    activeTextClass: "text-white",
  },
  {
    id: "time_trap",
    label: "Time Trap",
    color: "#2E8BFF",
    activeTextClass: "text-white",
  },
];

export const NotebookScreen: React.FC<NotebookScreenProps> = ({
  bookmarkedIds,
  onRemoveBookmark,
  mistakeEntries = {},
  onUpdateMistake,
  onDeleteMistake,
  onBack,
  onGoToPyq,
  reducedMotion = false,
}) => {
  const [tab, setTab] = useState<"mistakes" | "bookmarks">("mistakes");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "resolved">("active");

  const allArchiveQuestions = useMemo(() => getSyncArchiveQuestions(), []);
  const savedQuestions = useMemo(
    () =>
      allArchiveQuestions.filter((q) =>
        bookmarkedIds.some((bid) => bid === q.id || bid.startsWith(`${q.id}-`))
      ),
    [allArchiveQuestions, bookmarkedIds]
  );

  const mistakeList = useMemo(() => {
    const items = Object.values(mistakeEntries).sort(
      (a, b) => b.lastWrongAt - a.lastWrongAt
    );
    if (statusFilter === "active") return items.filter((m) => !m.resolved);
    if (statusFilter === "resolved") return items.filter((m) => m.resolved);
    return items;
  }, [mistakeEntries, statusFilter]);

  const totalMistakes = Object.keys(mistakeEntries).length;

  return (
    <motion.section
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={PIECE_MOTION.calm}
      className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 pb-28"
    >
      <div className="mb-7">
        <MagneticBackButton
          label="Back to Exams"
          onClick={onBack}
          reducedMotion={reducedMotion}
        />
      </div>

      <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[#B68200] dark:text-[#FFC21A] mb-1.5">
            Persistent Error Log &amp; Revision Vault
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
            Mistake Notebook ({totalMistakes + savedQuestions.length})
          </h2>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-black/6 dark:bg-white/8 self-start">
          <button
            type="button"
            onClick={() => setTab("mistakes")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === "mistakes"
                ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#000000]"
                : "text-[#141414]/65 dark:text-[#F4F3EF]/65"
            }`}
          >
            Wrong Log ({totalMistakes})
          </button>
          <button
            type="button"
            onClick={() => setTab("bookmarks")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === "bookmarks"
                ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#000000]"
                : "text-[#141414]/65 dark:text-[#F4F3EF]/65"
            }`}
          >
            Bookmarked PYQs ({savedQuestions.length})
          </button>
        </div>
      </div>

      {tab === "mistakes" ? (
        <div className="space-y-6">
          {totalMistakes > 0 && (
            <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-xl bg-black/5 dark:bg-white/6 w-fit">
              {(["active", "all", "resolved"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                    statusFilter === st
                      ? "bg-[#2E8BFF] text-white"
                      : "text-[#141414]/65 dark:text-[#F4F3EF]/65"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          )}

          {mistakeList.length === 0 ? (
            <div className="glass-panel rounded-[26px] p-10 text-center space-y-4">
              <BookOpen className="w-10 h-10 mx-auto text-[#2E8BFF]" />
              <h3 className="font-display text-xl font-bold">
                {totalMistakes === 0
                  ? "No wrong answers logged yet"
                  : "No entries in this filter"}
              </h3>
              <p className="text-sm text-[#141414]/65 dark:text-[#F4F3EF]/65 max-w-md mx-auto">
                Wrong answers from your Mock &amp; PYQ tests are saved here
                automatically and survive paper retakes until you resolve them.
              </p>
              <button
                type="button"
                onClick={onGoToPyq}
                className="px-5 py-2.5 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold cursor-pointer"
              >
                Practice Exams
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {mistakeList.map((m) => (
                <div
                  key={m.questionId}
                  className={`glass-panel perf-card rounded-[24px] p-6 sm:p-7 space-y-5 border ${
                    m.resolved
                      ? "border-[#00C4A7]/35 opacity-85"
                      : "border-black/8 dark:border-white/10"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#141414]/75 dark:text-[#F4F3EF]/75">
                      <span className="text-[#2E8BFF]">{m.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span>{m.chapter}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num px-2 py-0.5 rounded-md bg-[#B84A55]/10 dark:bg-[#D97B84]/12 text-[#9F3A44] dark:text-[#E28A93]">
                        Wrong {m.timesWrong}×
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {onUpdateMistake && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateMistake(m.questionId, {
                              resolved: !m.resolved,
                            })
                          }
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            m.resolved
                              ? "bg-[#00C4A7]/18 text-[#008F7A] dark:text-[#00C4A7]"
                              : "bg-black/8 dark:bg-white/10 text-[#141414] dark:text-[#F4F3EF]"
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{m.resolved ? "Resolved" : "Mark Resolved"}</span>
                        </button>
                      )}
                      {onDeleteMistake && (
                        <button
                          type="button"
                          onClick={() => onDeleteMistake(m.questionId)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#B84A55]/10 dark:bg-[#D97B84]/14 border border-[#B84A55]/22 dark:border-[#D97B84]/24 text-[#9F3A44] dark:text-[#E28A93] hover:bg-[#B84A55]/16 dark:hover:bg-[#D97B84]/22 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm sm:text-base font-medium text-[#141414] dark:text-[#F4F3EF] leading-relaxed">
                    {m.questionText}
                  </p>

                  <div className="flex flex-wrap items-center gap-3.5 pt-1 text-xs font-mono-num">
                    <span className="px-3 py-1.5 rounded-lg bg-[#B84A55]/10 dark:bg-[#D97B84]/14 border border-[#B84A55]/20 dark:border-[#D97B84]/24 text-[#9F3A44] dark:text-[#E28A93] font-semibold">
                      Your Answer: {m.userAnswer || "—"}
                    </span>
                    <span className="px-3 py-1.5 rounded-lg bg-[#00C4A7]/14 border border-[#00C4A7]/24 text-[#008F7A] dark:text-[#00C4A7] font-semibold">
                      Correct: {m.correctAnswer || "—"}
                    </span>
                  </div>

                  {onUpdateMistake && (
                    <div className="space-y-3.5 pt-4 border-t border-black/8 dark:border-white/8">
                      <div className="flex flex-wrap items-center gap-2">
                        {MISTAKE_TAGS.map((tag) => {
                          const active = m.mistakeType === tag.id;
                          return (
                            <button
                              key={tag.id}
                              type="button"
                              onClick={() =>
                                onUpdateMistake(m.questionId, {
                                  mistakeType: tag.id,
                                })
                              }
                              className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                                active
                                  ? `border-transparent ${tag.activeTextClass}`
                                  : "border-black/10 dark:border-white/12 text-[#141414]/65 dark:text-[#F4F3EF]/65 hover:border-black/25 dark:hover:border-white/25"
                              }`}
                              style={
                                active ? { backgroundColor: tag.color } : undefined
                              }
                            >
                              {tag.label}
                            </button>
                          );
                        })}
                      </div>

                      <input
                        type="text"
                        value={m.notes}
                        onChange={(e) =>
                          onUpdateMistake(m.questionId, {
                            notes: e.target.value,
                          })
                        }
                        placeholder="Add takeaway note (e.g., forgot sign convention or missed boundary condition)..."
                        className="w-full h-10 px-3.5 rounded-xl bg-white/75 dark:bg-[#0A0A0A] border border-black/10 dark:border-white/12 text-xs text-[#141414] dark:text-[#F4F3EF] placeholder:text-[#141414]/40 dark:placeholder:text-[#F4F3EF]/40 focus:outline-none focus:ring-2 focus:ring-[#2E8BFF]"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : savedQuestions.length === 0 ? (
        <div className="glass-panel rounded-[26px] p-10 text-center space-y-4">
          <BookOpen className="w-10 h-10 mx-auto text-[#2E8BFF]" />
          <h3 className="font-display text-xl font-bold">
            No bookmarked PYQs yet
          </h3>
          <p className="text-sm text-[#141414]/65 dark:text-[#F4F3EF]/65 max-w-md mx-auto">
            Bookmark tricky PYQs during practice or post-test review to build a
            focused revision deck.
          </p>
          <button
            type="button"
            onClick={onGoToPyq}
            className="px-5 py-2.5 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold cursor-pointer"
          >
            Go to Exams
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {savedQuestions.map((q) => (
            <div
              key={q.id}
              className="glass-panel perf-card rounded-[26px] p-6 sm:p-7 space-y-5"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65">
                  <span className="text-[#2E8BFF]">{q.subject}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{q.chapter}</span>
                  <span aria-hidden="true"> · </span>
                  <span>
                    {q.exam} {q.year}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const matching = bookmarkedIds.filter(
                      (bid) => bid === q.id || bid.startsWith(`${q.id}-`)
                    );
                    matching.forEach((m) => onRemoveBookmark(m));
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#B84A55]/10 dark:bg-[#D97B84]/14 border border-[#B84A55]/22 dark:border-[#D97B84]/24 text-[#9F3A44] dark:text-[#E28A93] hover:bg-[#B84A55]/16 dark:hover:bg-[#D97B84]/22 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <BookmarkX className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              </div>

              <p className="text-base font-medium text-[#141414] dark:text-[#F4F3EF] leading-relaxed">
                {q.prompt}
              </p>

              <FlipCard
                showHintPill={false}
                reducedMotion={reducedMotion}
                className="w-full h-[136px]"
                front={
                  <div className="w-full h-full bg-[#FFC21A] text-[#141414] p-5 flex flex-col justify-center">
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
                    <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                      Answer:{" "}
                      {q.kind === "numeric"
                        ? q.correctNumeric
                        : q.correctIndices
                            ?.map((i) => String.fromCharCode(65 + i))
                            .join(", ")}
                    </div>
                    <div className="mt-1 text-sm font-medium">{q.solution}</div>
                  </div>
                }
              />
            </div>
          ))}
        </div>
      )}
    </motion.section>
  );
};
