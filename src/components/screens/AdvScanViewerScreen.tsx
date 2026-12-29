import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileScan,
  ImageOff,
  KeyRound,
  ListChecks,
  Loader2,
  RotateCcw,
  Send,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  AdvIndexPaper,
  AdvSortedAnswerKeyEntry,
  buildAdvImageUrl,
  getAdvAnswerKeyCount,
  getSortedAdvAnswerKeys,
  getSortedAdvScanItems,
  hasAdvAnswerKey,
  parseAdvAnswerKey,
} from "../../data/advR2Papers";
import { TestConfig } from "../../data/jeeTypes";
import { MagneticBackButton } from "../swiftpieces/MagneticBackButton";

export interface AdvScanViewerSubmission {
  paper: AdvIndexPaper;
  responses: Record<string, string>;
  elapsedSeconds: number;
}

interface AdvScanViewerScreenProps {
  config: TestConfig;
  paper: AdvIndexPaper;
  onExit: () => void;
  onSubmitScore?: (submission: AdvScanViewerSubmission) => void | Promise<void>;
  reducedMotion?: boolean;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(
      2,
      "0"
    )}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const AdvScanViewerScreen: React.FC<AdvScanViewerScreenProps> = ({
  config,
  paper,
  onExit,
  onSubmitScore,
  reducedMotion = false,
}) => {
  const pages = useMemo(() => getSortedAdvScanItems(paper), [paper]);
  const hasKey = hasAdvAnswerKey(paper);
  const answerKeyCount = getAdvAnswerKeyCount(paper);
  const answerKeys = useMemo(() => getSortedAdvAnswerKeys(paper), [paper]);
  const groupedAnswerKeys = useMemo(() => {
    const groups: Record<string, AdvSortedAnswerKeyEntry[]> = {};
    for (const entry of answerKeys) {
      const list = groups[entry.subject] ?? [];
      list.push(entry);
      groups[entry.subject] = list;
    }
    return ["Physics", "Chemistry", "Mathematics"]
      .filter((subj) => (groups[subj]?.length ?? 0) > 0)
      .map((subj) => [subj, groups[subj]] as const);
  }, [answerKeys]);
  const [showAnswerKeys, setShowAnswerKeys] = useState(false);
  const [showOmrPanel, setShowOmrPanel] = useState(false);
  const [omrResponses, setOmrResponses] = useState<Record<string, string>>({});
  const [isSubmittingScore, setIsSubmittingScore] = useState(false);
  const submittingRef = useRef(false);
  const [pageIdx, setPageIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [imgState, setImgState] = useState<{
    url: string;
    status: "loading" | "loaded" | "error";
  }>({ url: "", status: "loading" });
  const [retryToken, setRetryToken] = useState(0);
  const [omrResponses, setOmrResponses] = useState<Record<string, string>>({});
  const [showOmrPad, setShowOmrPad] = useState(false);
  const [isSubmittingScore, setIsSubmittingScore] = useState(false);

  const answeredCount = useMemo(
    () =>
      answerKeys.filter(
        (entry) => (omrResponses[entry.r2_key] ?? "").trim().length > 0
      ).length,
    [answerKeys, omrResponses]
  );

  const handleResponseChange = (r2Key: string, value: string) => {
    setOmrResponses((prev) => {
      const cleaned = value.trimStart();
      if (!cleaned) {
        const next = { ...prev };
        delete next[r2Key];
        return next;
      }
      return { ...prev, [r2Key]: cleaned };
    });
  };

  const handleSubmitScore = async () => {
    if (!onSubmitScore || isSubmittingScore) return;
    setIsSubmittingScore(true);
    try {
      await onSubmitScore({
        paper,
        responses: omrResponses,
        elapsedSeconds,
      });
    } finally {
      setIsSubmittingScore(false);
    }
  };
  const stripRef = useRef<HTMLDivElement | null>(null);

  const clampedIdx = Math.min(Math.max(0, pageIdx), Math.max(0, pages.length - 1));
  const currentItem = pages[clampedIdx] ?? null;
  const currentUrl = currentItem ? buildAdvImageUrl(currentItem.r2_key) : "";
  const displayUrl =
    currentUrl && retryToken > 0
      ? `${currentUrl}${currentUrl.includes("?") ? "&" : "?"}retry=${retryToken}`
      : currentUrl;
  const imgStatus: "loading" | "loaded" | "error" =
    imgState.url === displayUrl ? imgState.status : "loading";

  const answeredOmrCount = useMemo(
    () =>
      answerKeys.reduce(
        (acc, entry) =>
          (omrResponses[entry.r2_key] ?? "").trim().length > 0 ? acc + 1 : acc,
        0
      ),
    [answerKeys, omrResponses]
  );

  const toggleOmrLetter = (key: string, letter: string, multi: boolean) => {
    setOmrResponses((prev) => {
      const raw = (prev[key] ?? "").trim().toUpperCase();
      if (!multi) {
        return { ...prev, [key]: raw === letter ? "" : letter };
      }
      const existing = new Set(raw.match(/[A-D]/g) ?? []);
      if (existing.has(letter)) {
        existing.delete(letter);
      } else {
        existing.add(letter);
      }
      const next = Array.from(existing).sort().join(",");
      return { ...prev, [key]: next };
    });
  };

  const setOmrText = (key: string, value: string) => {
    setOmrResponses((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmitScore = async () => {
    if (!onSubmitScore || submittingRef.current || isSubmittingScore) return;
    submittingRef.current = true;
    setIsSubmittingScore(true);
    try {
      await onSubmitScore({
        paper,
        responses: omrResponses,
        elapsedSeconds,
      });
    } finally {
      submittingRef.current = false;
      setIsSubmittingScore(false);
    }
  };

  useEffect(() => {
    setPageIdx(0);
    setZoom(1);
    setElapsedSeconds(0);
    setShowAnswerKeys(false);
    setShowOmrPanel(false);
    setOmrResponses({});
    setIsSubmittingScore(false);
    submittingRef.current = false;
  }, [paper.paper]);

  useEffect(() => {
    setImgState({ url: displayUrl, status: "loading" });
    if (import.meta.env.DEV && currentItem) {
      console.debug("[AdvScan] Active page switched:", {
        paperId: paper.paper,
        pageIdx: clampedIdx,
        pageNumber: currentItem.page,
        assetUrl: displayUrl,
      });
    }
  }, [displayUrl, paper.paper, clampedIdx, currentItem]);

  useEffect(() => {
    const id = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Prefetch next 2 scan pages cleanly via plain Image objects (no CORS errors)
  useEffect(() => {
    const nextItems = pages.slice(clampedIdx + 1, clampedIdx + 3);
    for (const it of nextItems) {
      const img = new Image();
      img.decoding = "async";
      img.src = buildAdvImageUrl(it.r2_key);
    }
  }, [pages, clampedIdx]);

  // Keep active page pill scrolled into view
  useEffect(() => {
    const el = stripRef.current?.querySelector<HTMLElement>(
      `[data-scan-page="${clampedIdx}"]`
    );
    el?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [clampedIdx, reducedMotion]);

  // Keyboard arrow navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        setPageIdx((i) => Math.min(pages.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setPageIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "+" || e.key === "=") {
        setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))));
      } else if (e.key === "-") {
        setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))));
      } else if (e.key === "0") {
        setZoom(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pages.length]);

  if (!currentItem) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="glass-panel-strong rounded-[26px] p-8 space-y-3">
          <p className="text-base font-bold text-[#141414] dark:text-[#F4F3EF]">
            No scanned pages found for {config.exam} {config.year} ({config.shift}).
          </p>
          <button
            type="button"
            onClick={onExit}
            className="px-5 py-2.5 rounded-xl bg-[#2E8BFF] text-white text-sm font-semibold cursor-pointer"
          >
            Back to Paper Setup
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col">
      {/* Top Bar */}
      <div
        className="border-b border-black/10 dark:border-white/12 backdrop-blur-xl px-4 sm:px-6 py-3"
        style={{ backgroundColor: "var(--surface-header)" }}
      >
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <MagneticBackButton
              label="Back"
              onClick={onExit}
              reducedMotion={reducedMotion}
            />
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-base font-bold text-[#141414] dark:text-[#F4F3EF] truncate">
                {config.exam} · {config.year} ({config.shift})
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#2E8BFF]/15 text-[#2E8BFF]">
                  <FileScan className="w-3 h-3" />
                  Full Page Scan
                </span>
                {hasKey ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#00C4A7]/18 text-[#00A88F] dark:text-[#00C4A7]">
                    <KeyRound className="w-3 h-3" />
                    Key ready · {answerKeyCount} keys
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-md bg-[#FFC21A]/20 text-[#9A6B00] dark:text-[#FFC21A]">
                    Key pending · Practice Mode
                  </span>
                )}
                <span className="text-[#141414]/60 dark:text-[#F4F3EF]/60 font-mono-num">
                  Page {clampedIdx + 1} / {pages.length}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="px-3 py-1.5 rounded-xl glass-panel font-mono-num text-xs font-bold flex items-center gap-1.5 text-[#141414] dark:text-[#F4F3EF]">
              <Clock className="w-3.5 h-3.5 text-[#00C4A7]" />
              <span>{formatClock(elapsedSeconds)}</span>
            </div>

            <div className="inline-flex items-center rounded-xl glass-panel p-0.5">
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))
                }
                aria-label="Zoom out"
                title="Zoom out (-)"
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/6 dark:hover:bg-white/10 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Reset zoom (0)"
                className="px-2 h-8 font-mono-num text-xs font-bold hover:bg-black/6 dark:hover:bg-white/10 rounded-lg cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))
                }
                aria-label="Zoom in"
                title="Zoom in (+)"
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/6 dark:hover:bg-white/10 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Scan Viewer */}
      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 space-y-4">
        {/* Answer key / Practice notice */}
        {hasKey ? (
          <div className="rounded-2xl px-4 py-2.5 bg-[#00C4A7]/12 border border-[#00C4A7]/30 text-xs font-medium text-[#141414] dark:text-[#F4F3EF] flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>{answerKeyCount} official answer keys</strong> loaded —{" "}
              {onSubmitScore
                ? "open OMR to mark answers and click Submit & Score for instant auto-grading."
                : "keep them hidden while solving, or expand to check your answers."}
            </span>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="font-mono-num text-[11px] opacity-70 hidden sm:inline">
                Use ← / → keys to flip pages
              </span>
              {answerKeys.length > 0 && onSubmitScore && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowOmrPanel((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      showOmrPanel
                        ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#141414] border-transparent"
                        : "bg-white/70 dark:bg-white/8 text-[#141414] dark:text-[#F4F3EF] border-black/15 dark:border-white/15 hover:border-[#2E8BFF]/60"
                    }`}
                  >
                    <ListChecks className="w-3.5 h-3.5" />
                    <span className="font-mono-num">
                      OMR ({answeredOmrCount}/{answerKeys.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingScore}
                    onClick={() => void handleSubmitScore()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2E8BFF] text-white text-[11px] font-bold hover:brightness-105 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSubmittingScore ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Scoring…</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit &amp; Score</span>
                      </>
                    )}
                  </button>
                </>
              )}
              {answerKeys.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAnswerKeys((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00C4A7] text-[#141414] text-[11px] font-bold hover:brightness-105 cursor-pointer"
                >
                  {showAnswerKeys ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Hide Answer Key</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Show Answer Key</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl px-4 py-2.5 bg-[#FFC21A]/15 border border-[#FFC21A]/35 text-xs font-medium text-[#141414] dark:text-[#F4F3EF] flex flex-wrap items-center justify-between gap-2">
            <span>
              This paper is a scanned question booklet with{" "}
              <strong>no answer key yet</strong>. Auto-grading and scoring are disabled
              — solve at your own pace.
            </span>
            <span className="font-mono-num text-[11px] opacity-70">
              Use ← / → keys to flip pages
            </span>
          </div>
        )}

        {/* Collapsible OMR Response Entry Grid */}
        {hasKey && onSubmitScore && showOmrPanel && groupedAnswerKeys.length > 0 && (
          <div className="glass-panel-strong rounded-[22px] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#2E8BFF] flex items-center gap-1.5">
                <ListChecks className="w-3.5 h-3.5" />
                <span className="font-mono-num">
                  OMR Response Sheet · {answeredOmrCount} / {answerKeys.length} answered
                </span>
              </div>
              <div className="flex items-center gap-3">
                {answeredOmrCount > 0 && (
                  <button
                    type="button"
                    disabled={isSubmittingScore}
                    onClick={() => setOmrResponses({})}
                    className="text-[11px] font-semibold text-[#FF2A1F] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowOmrPanel(false)}
                  className="text-[11px] font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60 hover:underline cursor-pointer"
                >
                  Collapse
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {groupedAnswerKeys.map(([subjectName, entries]) => (
                <div key={subjectName} className="space-y-2">
                  <div className="text-[11px] font-bold text-[#141414]/75 dark:text-[#F4F3EF]/75">
                    {subjectName} ({entries.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {entries.map((entry) => {
                      const parsed = parseAdvAnswerKey(entry.ans);
                      const isNumeric = parsed.kind === "numeric";
                      const isMulti = parsed.kind === "multi";
                      const currentVal = omrResponses[entry.r2_key] ?? "";
                      const selectedSet = new Set(
                        currentVal.toUpperCase().match(/[A-D]/g) ?? []
                      );
                      const hasValue = currentVal.trim().length > 0;
                      return (
                        <div
                          key={entry.r2_key}
                          className={`rounded-xl px-2.5 py-2 border flex items-center justify-between gap-2 transition ${
                            hasValue
                              ? "border-[#2E8BFF]/40 bg-[#2E8BFF]/[0.06]"
                              : "border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03]"
                          }`}
                        >
                          <div className="flex items-center gap-1.5 shrink-0 min-w-[4.2rem]">
                            <span className="font-mono-num text-xs font-bold text-[#141414] dark:text-[#F4F3EF]">
                              Q{entry.q}
                            </span>
                            <span className="text-[9px] font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-black/6 dark:bg-white/10 text-[#141414]/55 dark:text-[#F4F3EF]/55">
                              {isNumeric ? "Num" : isMulti ? "Multi" : "MCQ"}
                            </span>
                          </div>

                          {isNumeric ? (
                            <div className="flex items-center gap-1 flex-1 justify-end min-w-0">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={currentVal}
                                disabled={isSubmittingScore}
                                onChange={(e) =>
                                  setOmrText(entry.r2_key, e.target.value)
                                }
                                placeholder="e.g. 4 or 3.9"
                                aria-label={`${subjectName} Q${entry.q} numeric answer`}
                                className="w-full max-w-[7.5rem] h-7 px-2 rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#121214] font-mono-num text-xs text-[#141414] dark:text-[#F4F3EF] focus:outline-none focus:border-[#2E8BFF]"
                              />
                              {hasValue && (
                                <button
                                  type="button"
                                  disabled={isSubmittingScore}
                                  onClick={() => setOmrText(entry.r2_key, "")}
                                  aria-label={`Clear ${subjectName} Q${entry.q}`}
                                  className="w-6 h-6 rounded-md flex items-center justify-center text-[#141414]/50 dark:text-[#F4F3EF]/50 hover:bg-black/8 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 shrink-0">
                              {(["A", "B", "C", "D"] as const).map((letter) => {
                                const active = selectedSet.has(letter);
                                return (
                                  <button
                                    key={letter}
                                    type="button"
                                    disabled={isSubmittingScore}
                                    aria-pressed={active}
                                    aria-label={`${subjectName} Q${entry.q} option ${letter}`}
                                    onClick={() =>
                                      toggleOmrLetter(entry.r2_key, letter, isMulti)
                                    }
                                    className={`w-7 h-7 rounded-lg font-mono-num text-xs font-bold border transition cursor-pointer ${
                                      active
                                        ? "bg-[#2E8BFF] text-white border-[#2E8BFF] shadow-xs"
                                        : "bg-white/70 dark:bg-white/6 text-[#141414]/75 dark:text-[#F4F3EF]/75 border-black/12 dark:border-white/12 hover:border-[#2E8BFF]/55"
                                    }`}
                                  >
                                    {letter}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Collapsible Answer Key Reference */}
        {hasKey && showAnswerKeys && groupedAnswerKeys.length > 0 && (
          <div className="glass-panel-strong rounded-[22px] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#00A88F] dark:text-[#00C4A7] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                <span>
                  Answer Key · {answerKeyCount} / {answerKeys.length} entries filled
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowAnswerKeys(false)}
                className="text-[11px] font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60 hover:underline cursor-pointer"
              >
                Collapse
              </button>
            </div>
            <div className="space-y-3">
              {groupedAnswerKeys.map(([subjectName, entries]) => (
                <div key={subjectName} className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#141414]/75 dark:text-[#F4F3EF]/75">
                    {subjectName} ({entries.length})
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 gap-1.5">
                    {entries.map((entry) => (
                      <div
                        key={entry.r2_key}
                        className="rounded-lg px-2 py-1.5 border border-black/8 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] flex items-center justify-between gap-1 font-mono-num text-[11px]"
                      >
                        <span className="text-[#141414]/55 dark:text-[#F4F3EF]/55 font-semibold">
                          Q{entry.q}
                        </span>
                        <span
                          className={`font-bold truncate ${
                            entry.ans
                              ? "text-[#00A88F] dark:text-[#00C4A7]"
                              : "text-[#9A6B00] dark:text-[#FFC21A]"
                          }`}
                        >
                          {entry.ans || "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Page Jump Strip */}
        <div
          ref={stripRef}
          aria-label="Scanned page strip"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
        >
          {pages.map((p, idx) => {
            const active = idx === clampedIdx;
            return (
              <button
                key={p.r2_key}
                type="button"
                data-scan-page={idx}
                onClick={() => setPageIdx(idx)}
                className={`h-8 min-w-[2.2rem] px-2 rounded-lg font-mono-num text-xs font-bold border shrink-0 transition cursor-pointer ${
                  active
                    ? "bg-[#2E8BFF] text-white border-[#2E8BFF] shadow-sm scale-105"
                    : "bg-black/5 dark:bg-white/8 text-[#141414]/75 dark:text-[#F4F3EF]/75 border-black/10 dark:border-white/12 hover:border-[#2E8BFF]/50"
                }`}
              >
                {p.page || idx + 1}
              </button>
            );
          })}
        </div>

        {/* Page Image Card */}
        <div className="glass-panel-strong rounded-[26px] p-3 sm:p-5">
          <div className="overflow-auto rounded-2xl bg-white border border-black/8 min-h-[360px] flex items-start justify-center p-2 sm:p-4">
            {imgStatus === "error" ? (
              <div className="py-20 text-center space-y-3 text-[#141414]">
                <ImageOff className="w-8 h-8 mx-auto opacity-45" />
                <div className="text-sm font-bold">
                  Could not load page {currentItem.page || clampedIdx + 1}
                </div>
                <button
                  type="button"
                  onClick={() => setRetryToken((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retry
                </button>
              </div>
            ) : (
              <div className="relative w-full flex justify-center">
                {imgStatus === "loading" && (
                  <div className="absolute inset-0 min-h-[320px] rounded-xl bg-black/6 animate-pulse" />
                )}
                <img
                  key={`${paper.paper}:${clampedIdx}:${displayUrl}`}
                  src={displayUrl}
                  alt={`${config.exam} ${config.year} ${config.shift} page ${
                    currentItem.page || clampedIdx + 1
                  }`}
                  loading="eager"
                  decoding="async"
                  onLoad={() => setImgState({ url: displayUrl, status: "loaded" })}
                  onError={() => setImgState({ url: displayUrl, status: "error" })}
                  style={{
                    width: `${Math.round(zoom * 100)}%`,
                    maxWidth: zoom <= 1 ? "920px" : "none",
                  }}
                  className={`h-auto rounded-lg select-none transition-opacity duration-150 ${
                    imgStatus === "loaded" ? "opacity-100" : "opacity-0"
                  }`}
                />
              </div>
            )}
          </div>

          {/* Footer Controls */}
          <div className="mt-4 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={clampedIdx === 0}
              onClick={() => setPageIdx((i) => Math.max(0, i - 1))}
              className="h-10 px-4 rounded-xl glass-panel text-xs font-semibold flex items-center gap-1.5 disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous Page</span>
            </button>

            <div className="font-mono-num text-xs font-bold text-[#141414]/65 dark:text-[#F4F3EF]/65">
              Page {currentItem.page || clampedIdx + 1} of {pages.length}
            </div>

            <button
              type="button"
              disabled={clampedIdx >= pages.length - 1}
              onClick={() =>
                setPageIdx((i) => Math.min(pages.length - 1, i + 1))
              }
              className="h-10 px-4 rounded-xl bg-[#2E8BFF] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-35 cursor-pointer"
            >
              <span>Next Page</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
