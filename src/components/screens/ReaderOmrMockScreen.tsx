import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  FileText,
  Flag,
  Infinity as InfinityIcon,
  KeyRound,
  Layers,
  RotateCcw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  PaperMetaDetail,
  SubjectName,
  TestConfig,
} from "../../data/jeeTypes";
import { getExamPatternSpec } from "../../data/paperEngine";
import { PIECE_MOTION } from "../swiftpieces/motion";

interface OmrEntry {
  selected: string[];
  numeric: string;
  isNumeric: boolean;
  marked: boolean;
}

interface ReaderOmrMockScreenProps {
  config: TestConfig;
  meta: PaperMetaDetail | null;
  loadingMeta?: boolean;
  onExit: () => void;
  onUseSampleBank: () => void;
  onOpenImportJson: () => void;
  reducedMotion?: boolean;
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

function isAnswered(entry?: OmrEntry): boolean {
  if (!entry) return false;
  return entry.isNumeric
    ? entry.numeric.trim().length > 0
    : entry.selected.length > 0;
}

function formatOmrValue(entry?: OmrEntry): string {
  if (!entry) return "—";
  if (entry.isNumeric) return entry.numeric.trim() || "—";
  if (entry.selected.length === 0) return "—";
  return [...entry.selected].sort().join(",");
}

export const ReaderOmrMockScreen: React.FC<ReaderOmrMockScreenProps> = ({
  config,
  meta,
  loadingMeta = false,
  onExit,
  onUseSampleBank,
  onOpenImportJson,
  reducedMotion = false,
}) => {
  const slug = config.workerSlug || meta?.id || `${config.exam}-${config.year}-${config.shift}`;
  const storageKey = `lockin_omr_log_${slug}`;
  const pattern = useMemo(
    () => getExamPatternSpec(config.exam, config.year),
    [config.exam, config.year]
  );

  const totalSlots = useMemo(() => {
    if (meta?.totalQuestions && meta.totalQuestions > 0 && meta.totalQuestions <= 180) {
      return meta.totalQuestions;
    }
    return pattern.totalAttempt || 75;
  }, [meta?.totalQuestions, pattern.totalAttempt]);

  const perSubject = useMemo(() => {
    const phy = meta?.counts?.phy ?? Math.round(totalSlots / 3);
    const chem = meta?.counts?.chem ?? Math.round(totalSlots / 3);
    const math = Math.max(0, totalSlots - phy - chem);
    return { Physics: phy, Chemistry: chem, Mathematics: math };
  }, [meta?.counts, totalSlots]);

  const subjectForNumber = (qNum: number): SubjectName => {
    if (qNum <= perSubject.Physics) return "Physics";
    if (qNum <= perSubject.Physics + perSubject.Chemistry) return "Chemistry";
    return "Mathematics";
  };

  const [entries, setEntries] = useState<Record<number, OmrEntry>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<number, OmrEntry>;
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return {};
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(entries));
    } catch {
      // Ignore quota errors
    }
  }, [storageKey, entries]);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const totalAllowedSeconds = (config.durationMinutes || 180) * 60;
  const remainingSeconds = Math.max(0, totalAllowedSeconds - elapsedSeconds);

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const [subjectFilter, setSubjectFilter] = useState<"All" | SubjectName>("All");
  const [viewerTab, setViewerTab] = useState<"paper" | "key">("paper");
  const [activeKeyIndex, setActiveKeyIndex] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [showSummary, setShowSummary] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);

  const pageImages = meta?.pageImageUrls ?? [];
  const hasPageImages = pageImages.length > 0;
  const hasSourcePdf = Boolean(meta?.sourcePdfUrl);
  const sessionKeyUrls = meta?.sessionKeyUrls ?? [];
  const hasSessionKeyPdf = sessionKeyUrls.length > 0;

  const modeRaw = (meta?.mode ?? config.paperMode ?? "").toLowerCase();
  const keyStatusRaw = (meta?.keyStatus ?? config.keyStatus ?? "missing").toLowerCase();
  const isKeyMissing = keyStatusRaw !== "verified" && keyStatusRaw !== "matched";

  const modeBadgeLabel =
    hasPageImages || modeRaw === "image_only"
      ? "Image/Page Mode"
      : modeRaw === "text_no_q"
      ? "PDF/Page Mode · No Parsed Q"
      : modeRaw === "text_with_q"
      ? "Extracted Text · Page Mode"
      : "Reader & OMR Mode";

  const keyBadgeLabel =
    keyStatusRaw === "verified"
      ? "Key Verified"
      : hasSessionKeyPdf || keyStatusRaw === "matched"
      ? "Session Key PDF"
      : "Answer Key Pending";

  // Keyboard navigation for page image reader
  useEffect(() => {
    if (!hasPageImages || viewerTab !== "paper") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === "ArrowRight") {
        setPageIndex((i) => Math.min(pageImages.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setPageIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hasPageImages, pageImages.length, viewerTab]);

  const counts = useMemo(() => {
    let answered = 0;
    let marked = 0;
    for (let i = 1; i <= totalSlots; i++) {
      const e = entries[i];
      if (isAnswered(e)) answered += 1;
      if (e?.marked) marked += 1;
    }
    return {
      answered,
      marked,
      unattempted: Math.max(0, totalSlots - answered),
    };
  }, [entries, totalSlots]);

  const visibleNumbers = useMemo(() => {
    const arr: number[] = [];
    for (let i = 1; i <= totalSlots; i++) {
      if (subjectFilter === "All" || subjectForNumber(i) === subjectFilter) {
        arr.push(i);
      }
    }
    return arr;
  }, [totalSlots, subjectFilter, perSubject.Physics, perSubject.Chemistry]);

  const updateEntry = (qNum: number, updater: (prev: OmrEntry) => OmrEntry) => {
    setEntries((prev) => {
      const base: OmrEntry = prev[qNum] ?? {
        selected: [],
        numeric: "",
        isNumeric: false,
        marked: false,
      };
      return { ...prev, [qNum]: updater(base) };
    });
  };

  const toggleOption = (qNum: number, letter: string) => {
    const allowMulti = config.exam === "JEE Advanced";
    updateEntry(qNum, (prev) => {
      if (allowMulti) {
        const exists = prev.selected.includes(letter);
        return {
          ...prev,
          isNumeric: false,
          selected: exists
            ? prev.selected.filter((x) => x !== letter)
            : [...prev.selected, letter].sort(),
        };
      }
      return {
        ...prev,
        isNumeric: false,
        selected: prev.selected[0] === letter ? [] : [letter],
      };
    });
  };

  const buildLogPayload = () => {
    const responses: Record<string, string> = {};
    for (let i = 1; i <= totalSlots; i++) {
      const val = formatOmrValue(entries[i]);
      if (val !== "—" || entries[i]?.marked) {
        responses[`Q${i} (${subjectForNumber(i).slice(0, 3)})`] =
          entries[i]?.marked ? `${val} [Marked]` : val;
      }
    }
    return {
      paper: `${config.exam} ${config.year} (${config.shift})`,
      slug,
      mode: meta?.mode ?? config.paperMode ?? "omr_reader",
      keyStatus: meta?.keyStatus ?? config.keyStatus ?? "missing",
      autoScored: false,
      timeSpentSeconds: elapsedSeconds,
      attempted: counts.answered,
      markedForReview: counts.marked,
      unattempted: counts.unattempted,
      totalSlots,
      savedAt: new Date().toISOString(),
      responses,
    };
  };

  const handleCopySummary = async () => {
    const log = buildLogPayload();
    const lines = [
      `LockkIn OMR Log — ${log.paper}`,
      `Slug: ${log.slug}`,
      `Key Status: ${keyBadgeLabel} (Not auto-scored)`,
      `Attempted: ${log.attempted}/${log.totalSlots} | Marked: ${log.markedForReview} | Time: ${formatClock(log.timeSpentSeconds)}`,
      "---",
      ...Object.entries(log.responses).map(([k, v]) => `${k}: ${v}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleDownloadLog = () => {
    const log = buildLogPayload();
    const blob = new Blob([JSON.stringify(log, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-omr-log.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleResetOmr = () => {
    setEntries({});
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage errors
    }
  };

  const isLowTime = config.timed && remainingSeconds <= 300;
  const activePdfUrl =
    viewerTab === "key" && hasSessionKeyPdf
      ? sessionKeyUrls[Math.min(activeKeyIndex, sessionKeyUrls.length - 1)]
      : meta?.sourcePdfUrl;

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col">
      {/* Top Reader + OMR Header Bar */}
      <div
        className="border-b border-black/10 dark:border-white/12 backdrop-blur-xl px-4 sm:px-6 py-3"
        style={{ backgroundColor: "var(--surface-header)" }}
      >
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 hover:text-[#141414] dark:hover:text-[#F4F3EF] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <span aria-hidden="true" className="opacity-30">|</span>
              <span className="font-display text-sm sm:text-base font-bold text-[#141414] dark:text-[#F4F3EF] truncate">
                {config.exam} · {config.year} ({config.shift})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="px-2 py-0.5 rounded bg-[#2E8BFF]/15 text-[#2E8BFF] inline-flex items-center gap-1">
                <BookOpen className="w-3 h-3" />
                <span>{modeBadgeLabel}</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded inline-flex items-center gap-1 ${
                  isKeyMissing
                    ? "bg-[#FFC21A]/20 text-[#946800] dark:text-[#FFC21A]"
                    : "bg-[#00C4A7]/18 text-[#009982] dark:text-[#00C4A7]"
                }`}
              >
                <KeyRound className="w-3 h-3" />
                <span>{keyBadgeLabel}</span>
              </span>
              {meta?.totalPdfPages ? (
                <span className="font-mono-num text-[#141414]/60 dark:text-[#F4F3EF]/60">
                  {meta.totalPdfPages} PDF pages
                </span>
              ) : null}
              <span className="font-mono-num text-[#141414]/60 dark:text-[#F4F3EF]/60">
                {counts.answered}/{totalSlots} logged
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className={`px-3 py-1.5 rounded-xl border font-mono-num text-xs sm:text-sm font-bold flex items-center gap-1.5 ${
                isLowTime
                  ? "bg-[#FF2A1F]/15 border-[#FF2A1F] text-[#FF2A1F]"
                  : "glass-panel text-[#141414] dark:text-[#F4F3EF]"
              }`}
            >
              {config.timed ? (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatClock(remainingSeconds)}</span>
                </>
              ) : (
                <>
                  <InfinityIcon className="w-3.5 h-3.5 text-[#00C4A7]" />
                  <span>{formatClock(elapsedSeconds)}</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenImportJson}
              className="h-9 px-3 rounded-xl glass-panel text-xs font-semibold flex items-center gap-1.5 hover:border-[#2E8BFF]/50 cursor-pointer whitespace-nowrap"
            >
              <FileJson className="w-3.5 h-3.5 text-[#2E8BFF]" />
              <span className="hidden sm:inline">Import JSON</span>
            </button>

            <button
              type="button"
              onClick={onUseSampleBank}
              className="h-9 px-3 rounded-xl glass-panel text-xs font-semibold flex items-center gap-1.5 hover:border-[#00C4A7]/50 cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5 text-[#00C4A7]" />
              <span className="hidden sm:inline">Sample Bank</span>
            </button>

            <motion.button
              type="button"
              onClick={() => setShowSummary(true)}
              whileTap={reducedMotion ? undefined : { scale: 0.96 }}
              transition={PIECE_MOTION.tight}
              className="h-9 px-4 rounded-xl bg-[#00C4A7] text-[#141414] text-xs font-bold flex items-center gap-1.5 hover:brightness-105 cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Save OMR Log</span>
            </motion.button>
          </div>
        </div>
      </div>

      {/* Honest Notice Strip */}
      <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-3">
        <div className="rounded-2xl px-4 py-2.5 bg-[#FFC21A]/12 border border-[#FFC21A]/35 text-xs text-[#141414] dark:text-[#F4F3EF] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#B88200] dark:text-[#FFC21A] mt-0.5" />
            <span>
              {isKeyMissing
                ? "Unparsed paper · Answer key pending. Mark your responses in the OMR sheet on the right — LockkIn saves your log without faking an auto-score."
                : hasSessionKeyPdf
                ? "Unparsed paper · Session answer key PDF is available for manual self-checking after you finish logging answers in the OMR sheet."
                : "Reader & OMR logging mode active. Responses are saved locally in your browser without faking an official auto-score."}
            </span>
          </div>
        </div>
      </div>

      {/* Main Split Workspace: Reader (Left) + OMR Sheet (Right) */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Paper Reader (Page Images or Official R2 PDF) */}
        <div className="lg:col-span-8 glass-panel-strong rounded-[24px] overflow-hidden flex flex-col min-h-[540px] lg:min-h-[72vh]">
          {/* Viewer Toolbar */}
          <div className="px-4 py-2.5 border-b border-black/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 bg-black/[0.02] dark:bg-white/[0.02]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewerTab("paper")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  viewerTab === "paper"
                    ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0B0C]"
                    : "text-[#141414]/65 dark:text-[#F4F3EF]/65 hover:text-[#141414] dark:hover:text-[#F4F3EF]"
                }`}
              >
                Question Paper
              </button>
              {hasSessionKeyPdf && (
                <button
                  type="button"
                  onClick={() => setViewerTab("key")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    viewerTab === "key"
                      ? "bg-[#00C4A7] text-[#141414]"
                      : "text-[#141414]/65 dark:text-[#F4F3EF]/65 hover:text-[#141414] dark:hover:text-[#F4F3EF]"
                  }`}
                >
                  Session Key PDF
                </button>
              )}
              {viewerTab === "key" && sessionKeyUrls.length > 1 && (
                <select
                  aria-label="Select session key PDF"
                  value={activeKeyIndex}
                  onChange={(e) => setActiveKeyIndex(Number(e.target.value))}
                  className="ml-1 h-7 px-2 rounded-lg text-[11px] font-semibold bg-white dark:bg-[#161618] border border-black/15 dark:border-white/15"
                >
                  {sessionKeyUrls.map((_, idx) => (
                    <option key={idx} value={idx}>
                      Key PDF #{idx + 1}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center gap-2">
              {hasPageImages && viewerTab === "paper" && (
                <>
                  <button
                    type="button"
                    disabled={pageIndex === 0}
                    onClick={() => setPageIndex((i) => Math.max(0, i - 1))}
                    className="h-7 w-7 rounded-lg bg-black/6 dark:bg-white/10 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-mono-num text-xs font-semibold">
                    Page {pageIndex + 1} / {pageImages.length}
                  </span>
                  <button
                    type="button"
                    disabled={pageIndex >= pageImages.length - 1}
                    onClick={() =>
                      setPageIndex((i) => Math.min(pageImages.length - 1, i + 1))
                    }
                    className="h-7 w-7 rounded-lg bg-black/6 dark:bg-white/10 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    aria-label="Next page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomPercent((z) => Math.max(75, z - 15))}
                    className="h-7 w-7 rounded-lg bg-black/6 dark:bg-white/10 flex items-center justify-center cursor-pointer"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomPercent((z) => Math.min(200, z + 15))}
                    className="h-7 w-7 rounded-lg bg-black/6 dark:bg-white/10 flex items-center justify-center cursor-pointer"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              {activePdfUrl && (
                <a
                  href={activePdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/6 dark:bg-white/10 text-[11px] font-semibold hover:bg-black/12 dark:hover:bg-white/15"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Open PDF</span>
                </a>
              )}
            </div>
          </div>

          {/* Viewer Body */}
          <div className="flex-1 bg-slate-900/4 dark:bg-black/30 flex items-stretch justify-center overflow-auto">
            {loadingMeta ? (
              <div className="flex flex-col items-center justify-center gap-3 p-10 text-sm text-[#141414]/65 dark:text-[#F4F3EF]/65">
                <div className="w-8 h-8 rounded-full border-2 border-[#2E8BFF]/30 border-t-[#2E8BFF] animate-spin" />
                <span>Loading R2 paper metadata & pages…</span>
              </div>
            ) : viewerTab === "paper" && hasPageImages ? (
              <div className="w-full p-3 sm:p-4 overflow-auto flex justify-center">
                <img
                  src={pageImages[pageIndex]}
                  alt={`${config.exam} ${config.year} ${config.shift} — Page ${pageIndex + 1}`}
                  style={{ width: `${zoomPercent}%`, maxWidth: "none" }}
                  className="rounded-xl bg-white shadow-md object-contain self-start"
                />
              </div>
            ) : activePdfUrl ? (
              <iframe
                key={activePdfUrl}
                src={`${activePdfUrl}#toolbar=1&navpanes=0`}
                title={`${config.exam} ${config.year} ${config.shift} ${
                  viewerTab === "key" ? "Answer Key PDF" : "Question Paper PDF"
                }`}
                className="w-full min-h-[520px] lg:min-h-[66vh] bg-white border-0"
              />
            ) : (
              <div className="max-w-md mx-auto flex flex-col items-center justify-center text-center gap-4 p-8">
                <BookOpen className="w-10 h-10 text-[#2E8BFF]/70" />
                <div className="space-y-1">
                  <h3 className="font-display text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
                    No Page PDF/Image Linked Yet
                  </h3>
                  <p className="text-xs leading-relaxed text-[#141414]/65 dark:text-[#F4F3EF]/65">
                    This R2 paper ({slug}) currently only contains summary metadata
                    {meta?.totalQuestions ? ` (${meta.totalQuestions} questions)` : ""}.
                    You can still log answers in the OMR sheet, switch to the Practice
                    Sample Bank, or import a verified structured JSON file.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={onUseSampleBank}
                    className="px-4 py-2 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold cursor-pointer"
                  >
                    Open Sample Bank
                  </button>
                  <button
                    type="button"
                    onClick={onOpenImportJson}
                    className="px-4 py-2 rounded-xl glass-panel text-xs font-semibold cursor-pointer"
                  >
                    Import Verified JSON
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Interactive OMR Answer Logging Sheet */}
        <aside className="lg:col-span-4 glass-panel-strong rounded-[24px] p-4 flex flex-col max-h-[78vh]">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/8 dark:border-white/10">
            <div>
              <h3 className="font-display text-sm font-bold text-[#141414] dark:text-[#F4F3EF]">
                OMR Answer Sheet
              </h3>
              <p className="font-mono-num text-[11px] text-[#141414]/60 dark:text-[#F4F3EF]/60">
                Ans {counts.answered} · Marked {counts.marked} · Left {counts.unattempted}
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetOmr}
              title="Clear all OMR entries"
              className="h-8 px-2.5 rounded-lg bg-black/5 dark:bg-white/8 hover:text-[#FF2A1F] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          {/* Subject Filter Tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 my-3 rounded-xl bg-black/5 dark:bg-white/6">
            {(["All", "Physics", "Chemistry", "Mathematics"] as const).map(
              (tab) => {
                const active = subjectFilter === tab;
                const shortLabel =
                  tab === "Mathematics"
                    ? "Math"
                    : tab === "Chemistry"
                    ? "Chem"
                    : tab === "Physics"
                    ? "Phy"
                    : "All";
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSubjectFilter(tab)}
                    className={`py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                      active
                        ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0B0C]"
                        : "text-[#141414]/65 dark:text-[#F4F3EF]/65"
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              }
            )}
          </div>

          {/* Scrollable Question OMR Rows */}
          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
            {visibleNumbers.map((qNum) => {
              const entry = entries[qNum] ?? {
                selected: [],
                numeric: "",
                isNumeric: false,
                marked: false,
              };
              const answered = isAnswered(entry);
              const subj = subjectForNumber(qNum).slice(0, 3);
              return (
                <div
                  key={qNum}
                  className={`rounded-xl px-2.5 py-2 border flex items-center justify-between gap-2 transition-colors ${
                    entry.marked
                      ? "bg-[#7C5CFF]/10 border-[#7C5CFF]/40"
                      : answered
                      ? "bg-[#00C4A7]/10 border-[#00C4A7]/35"
                      : "bg-black/[0.02] dark:bg-white/[0.03] border-black/8 dark:border-white/8"
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-[54px] shrink-0">
                    <span className="font-mono-num text-xs font-bold text-[#141414] dark:text-[#F4F3EF]">
                      {qNum}.
                    </span>
                    <span className="text-[10px] font-semibold uppercase text-[#141414]/45 dark:text-[#F4F3EF]/45">
                      {subj}
                    </span>
                  </div>

                  {entry.isNumeric ? (
                    <input
                      type="text"
                      inputMode="decimal"
                      value={entry.numeric}
                      onChange={(e) =>
                        updateEntry(qNum, (prev) => ({
                          ...prev,
                          numeric: e.target.value,
                        }))
                      }
                      placeholder="Value"
                      aria-label={`Numerical answer for question ${qNum}`}
                      className="flex-1 min-w-0 h-7 px-2 rounded-lg bg-white dark:bg-[#161618] border border-black/15 dark:border-white/20 font-mono-num text-xs font-bold focus:outline-none focus:ring-1 focus:ring-[#2E8BFF]"
                    />
                  ) : (
                    <div className="flex items-center gap-1">
                      {["A", "B", "C", "D"].map((letter) => {
                        const selected = entry.selected.includes(letter);
                        return (
                          <button
                            key={letter}
                            type="button"
                            onClick={() => toggleOption(qNum, letter)}
                            className={`w-7 h-7 rounded-lg font-mono-num text-[11px] font-bold transition-colors cursor-pointer ${
                              selected
                                ? "bg-[#2E8BFF] text-white"
                                : "bg-black/6 dark:bg-white/10 text-[#141414]/75 dark:text-[#F4F3EF]/75 hover:bg-black/12 dark:hover:bg-white/18"
                            }`}
                          >
                            {letter}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateEntry(qNum, (prev) => ({
                          ...prev,
                          isNumeric: !prev.isNumeric,
                        }))
                      }
                      title="Toggle numerical input"
                      className={`h-7 px-1.5 rounded-lg text-[10px] font-bold cursor-pointer ${
                        entry.isNumeric
                          ? "bg-[#2E8BFF]/20 text-[#2E8BFF]"
                          : "bg-black/5 dark:bg-white/8 text-[#141414]/55 dark:text-[#F4F3EF]/55"
                      }`}
                    >
                      #
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateEntry(qNum, (prev) => ({
                          ...prev,
                          marked: !prev.marked,
                        }))
                      }
                      title="Mark for review"
                      className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                        entry.marked
                          ? "bg-[#7C5CFF] text-white"
                          : "bg-black/5 dark:bg-white/8 text-[#141414]/50 dark:text-[#F4F3EF]/50"
                      }`}
                    >
                      <Flag className="w-3 h-3" />
                    </button>
                    {(answered || entry.marked) && (
                      <button
                        type="button"
                        onClick={() =>
                          setEntries((prev) => {
                            const next = { ...prev };
                            delete next[qNum];
                            return next;
                          })
                        }
                        title="Clear question"
                        className="w-6 h-7 rounded-lg flex items-center justify-center text-[#141414]/45 dark:text-[#F4F3EF]/45 hover:text-[#FF2A1F] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      </div>

      {/* Honest OMR Log Summary Modal (Zero Fake Auto-Scoring) */}
      <AnimatePresence>
        {showSummary && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={
                reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }
              }
              animate={{ opacity: 1, scale: 1 }}
              exit={
                reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }
              }
              transition={PIECE_MOTION.responsive}
              className="w-full max-w-xl rounded-[26px] glass-panel-strong p-6 shadow-2xl space-y-4 max-h-[88vh] flex flex-col"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#141414] dark:text-[#F4F3EF]">
                    OMR Log Saved — {config.exam} {config.year}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#141414]/65 dark:text-[#F4F3EF]/65">
                    Not auto-scored ({keyBadgeLabel}). Use your saved log below to
                    check answers manually or import a verified key JSON.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSummary(false)}
                  className="p-1.5 rounded-lg hover:bg-black/8 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs font-semibold">
                <div className="p-3 rounded-xl bg-[#00C4A7]/15">
                  <div className="opacity-70">Logged</div>
                  <div className="font-mono-num text-lg font-bold">
                    {counts.answered}/{totalSlots}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#7C5CFF]/15">
                  <div className="opacity-70">Marked</div>
                  <div className="font-mono-num text-lg font-bold">
                    {counts.marked}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-black/6 dark:bg-white/8">
                  <div className="opacity-70">Time</div>
                  <div className="font-mono-num text-lg font-bold">
                    {formatClock(elapsedSeconds)}
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto rounded-2xl border border-black/10 dark:border-white/10 p-3 bg-black/[0.02] dark:bg-white/[0.02]">
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 font-mono-num text-xs">
                  {Array.from({ length: totalSlots }, (_, idx) => {
                    const n = idx + 1;
                    const val = formatOmrValue(entries[n]);
                    const marked = Boolean(entries[n]?.marked);
                    return (
                      <div
                        key={n}
                        className={`px-2 py-1.5 rounded-lg flex items-center justify-between gap-1 ${
                          marked
                            ? "bg-[#7C5CFF]/20"
                            : val !== "—"
                            ? "bg-[#00C4A7]/15"
                            : "bg-black/4 dark:bg-white/4 opacity-50"
                        }`}
                      >
                        <span className="opacity-70">Q{n}</span>
                        <span className="font-bold truncate">{val}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="h-9 px-3.5 rounded-xl glass-panel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedNotice ? (
                      <Check className="w-3.5 h-3.5 text-[#00C4A7]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedNotice ? "Copied" : "Copy Log"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadLog}
                    className="h-9 px-3.5 rounded-xl glass-panel text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download JSON</span>
                  </button>
                  {hasSessionKeyPdf && (
                    <button
                      type="button"
                      onClick={() => {
                        setViewerTab("key");
                        setShowSummary(false);
                      }}
                      className="h-9 px-3.5 rounded-xl bg-[#2E8BFF]/15 text-[#2E8BFF] text-xs font-semibold cursor-pointer"
                    >
                      Open Session Key PDF
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSummary(false)}
                    className="h-9 px-4 rounded-xl glass-panel text-xs font-semibold cursor-pointer"
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    onClick={onExit}
                    className="h-9 px-4 rounded-xl bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0B0C] text-xs font-bold cursor-pointer"
                  >
                    Exit Paper
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
