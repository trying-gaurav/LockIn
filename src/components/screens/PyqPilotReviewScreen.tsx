import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileWarning,
  Maximize2,
  X,
} from "lucide-react";
import { NTA_CHAPTER_CATALOG } from "../../data/syllabusData";
import type { SubjectName } from "../../data/jeeTypes";

type CropStatus =
  | "ok"
  | "solution_text"
  | "missing_question"
  | "cropped_badly"
  | "duplicate_number"
  | "dropped_key"
  | "other";

type IndexStatus = "classified" | "needs_review" | "manual";

interface PilotEntry {
  id: string;
  paperId: string;
  exam: string;
  year: number;
  paperNumber: number;
  shift: string;
  page: number;
  questionNumber: number | null;
  subject: SubjectName | "Unknown";
  rawSubject: string;
  detectedSubject: SubjectName | "Unknown";
  subjectMismatch: boolean;
  chapter: string;
  classLevel: string;
  imagePath: string;
  publicImageUrl?: string;
  answer: string;
  type: string;
  confidence: number;
  cropStatus: CropStatus;
  cropReason: string;
  briefSummary: string;
  status: IndexStatus;
  reviewReasons: string[];
  source: string;
  model: string;
  classifiedAt: string;
}

interface PilotIndexFile {
  version: number;
  generatedAt: string;
  model: string;
  paperFilter: string | null;
  summary: {
    total: number;
    classified: number;
    needsReview: number;
    manual: number;
    subjectMismatches: number;
    duplicateNumbers: number;
    cropIssues: number;
    skippedScanPapers: number;
  };
  items: PilotEntry[];
}

interface ScanPaperInfo {
  paperId: string;
  paper: string;
  year: number;
  paperNumber: number;
  pageCount: number;
  answerKeyCount: number;
  status: string;
}

interface ScanPapersFile {
  generatedAt: string;
  count: number;
  totalPages: number;
  note: string;
  papers: ScanPaperInfo[];
}

interface ManualOverride {
  id: string;
  subject?: SubjectName;
  chapter?: string;
  classLevel?: "Class 11" | "Class 12";
  status: IndexStatus;
  updatedAt: string;
}

type FilterTab = "pilot20" | "all" | "classified" | "needs_review" | "mismatch" | "crop" | "scans";

const OVERRIDES_STORAGE_KEY = "lockkin_pyq_pilot_overrides_v1";

const SUBJECT_CHAPTERS: Record<SubjectName, string[]> = {
  Physics: NTA_CHAPTER_CATALOG.filter((c) => c.subject === "Physics").map((c) => c.chapter),
  Chemistry: NTA_CHAPTER_CATALOG.filter((c) => c.subject === "Chemistry").map((c) => c.chapter),
  Mathematics: NTA_CHAPTER_CATALOG.filter((c) => c.subject === "Mathematics").map((c) => c.chapter),
};

function findClassLevel(subject: SubjectName, chapter: string): "Class 11" | "Class 12" | undefined {
  return NTA_CHAPTER_CATALOG.find((c) => c.subject === subject && c.chapter === chapter)?.classLevel;
}

function getConfidenceColor(conf: number): string {
  if (conf >= 0.85) return "text-emerald-600 dark:text-emerald-400";
  if (conf >= 0.7) return "text-amber-600 dark:text-amber-400";
  return "text-rose-600 dark:text-rose-400";
}

function getConfidenceBarColor(conf: number): string {
  if (conf >= 0.85) return "bg-emerald-500";
  if (conf >= 0.7) return "bg-amber-500";
  return "bg-rose-500";
}

export function PyqPilotReviewScreen({ onBack }: { onBack: () => void }) {
  const [pilot, setPilot] = useState<PilotIndexFile | null>(null);
  const [scans, setScans] = useState<ScanPapersFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<FilterTab>("pilot20");
  const [zoomItem, setZoomItem] = useState<PilotEntry | null>(null);
  const [overrides, setOverrides] = useState<Record<string, ManualOverride>>(() => {
    try {
      const raw = localStorage.getItem(OVERRIDES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, ManualOverride>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetch("/pyq-pilot-2017-1.json").then((r) => {
        if (!r.ok) throw new Error(`Failed to load pilot index (${r.status})`);
        return r.json() as Promise<PilotIndexFile>;
      }),
      fetch("/pyq-scan-papers.json")
        .then((r) => (r.ok ? (r.json() as Promise<ScanPapersFile>) : null))
        .catch(() => null),
    ])
      .then(([pData, sData]) => {
        if (cancelled) return;
        setPilot(pData);
        setScans(sData);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load pilot data");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
    } catch {
      // ignore storage quota errors
    }
  }, [overrides]);

  const applyOverride = (
    id: string,
    patch: Partial<Pick<ManualOverride, "subject" | "chapter" | "status">>
  ) => {
    const base = pilot?.items.find((x) => x.id === id);
    if (!base) return;
    setOverrides((prev) => {
      const existing = prev[id];
      const nextSubject = (patch.subject ??
        existing?.subject ??
        (base.subject === "Unknown" ? "Physics" : base.subject)) as SubjectName;
      const validChapters = SUBJECT_CHAPTERS[nextSubject];
      const requestedChapter = patch.chapter ?? existing?.chapter ?? base.chapter;
      const nextChapter = validChapters.includes(requestedChapter)
        ? requestedChapter
        : validChapters[0];
      return {
        ...prev,
        [id]: {
          id,
          subject: nextSubject,
          chapter: nextChapter,
          classLevel: findClassLevel(nextSubject, nextChapter),
          status: patch.status ?? "manual",
          updatedAt: new Date().toISOString(),
        },
      };
    });
  };

  const resetOverride = (id: string) => {
    setOverrides((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };

  const exportOverrides = () => {
    const list = Object.values(overrides);
    const blob = new Blob([JSON.stringify(list, null, 2) + "\n"], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pyq_manual_overrides.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const mergedItems = useMemo(() => {
    if (!pilot) return [];
    return pilot.items.map((it) => {
      const ov = overrides[it.id];
      if (!ov) return it;
      return {
        ...it,
        subject: ov.subject ?? it.subject,
        chapter: ov.chapter ?? it.chapter,
        classLevel: ov.classLevel ?? it.classLevel,
        status: ov.status,
      };
    });
  }, [pilot, overrides]);

  // 20-question pilot review slice: all clean classified items + diverse flagged samples to reach 20
  const pilot20Items = useMemo(() => {
    const clean = mergedItems.filter((x) => x.status === "classified" || x.status === "manual");
    const flagged = mergedItems.filter((x) => x.status === "needs_review");
    const picked: PilotEntry[] = [...clean];
    const seenIds = new Set(picked.map((x) => x.id));
    const pushIf = (pred: (it: PilotEntry) => boolean) => {
      for (const item of flagged) {
        if (picked.length >= 20) break;
        if (!seenIds.has(item.id) && pred(item)) {
          picked.push(item);
          seenIds.add(item.id);
        }
      }
    };
    pushIf((x) => x.cropStatus === "duplicate_number");
    pushIf((x) => x.cropStatus === "missing_question");
    pushIf((x) => x.cropStatus === "dropped_key");
    pushIf((x) => x.subjectMismatch && x.cropStatus === "ok");
    pushIf((x) => x.cropStatus === "solution_text");
    pushIf(() => true);
    return picked.slice(0, 20);
  }, [mergedItems]);

  const displayedItems = useMemo(() => {
    switch (tab) {
      case "pilot20":
        return pilot20Items;
      case "classified":
        return mergedItems.filter((x) => x.status === "classified" || x.status === "manual");
      case "needs_review":
        return mergedItems.filter((x) => x.status === "needs_review");
      case "mismatch":
        return mergedItems.filter((x) => x.subjectMismatch);
      case "crop":
        return mergedItems.filter((x) => x.cropStatus !== "ok");
      case "all":
      default:
        return mergedItems;
    }
  }, [tab, pilot20Items, mergedItems]);

  const overrideCount = Object.keys(overrides).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/5 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              PYQ Pilot Review — <span className="text-[#2E8BFF]">adv/2017_1</span>
            </h1>
            <p className="text-xs text-[#141414]/65 dark:text-[#F4F3EF]/65 mt-0.5">
              Public JEE Advanced pilot only. No other papers processed yet; gated papers stay strictly private.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={exportOverrides}
          disabled={overrideCount === 0}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold bg-[#2E8BFF] text-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#1e78eb] cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Export Overrides ({overrideCount})
        </button>
      </div>

      {loading && (
        <div className="rounded-xl border border-black/10 dark:border-white/10 p-10 text-center text-sm opacity-70">
          Loading adv/2017_1 pilot index…
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {pilot && !loading && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
            <div className="rounded-xl border border-black/10 dark:border-white/10 bg-white/75 dark:bg-white/5 p-3">
              <div className="text-[11px] uppercase tracking-wider opacity-60">Total</div>
              <div className="text-2xl font-bold mt-0.5">{pilot.summary.total}</div>
            </div>
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3">
              <div className="text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Classified OK
              </div>
              <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                {pilot.summary.classified}
              </div>
            </div>
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3">
              <div className="text-[11px] uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Needs Review
              </div>
              <div className="text-2xl font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                {pilot.summary.needsReview}
              </div>
            </div>
            <div className="rounded-xl border border-purple-500/25 bg-purple-500/10 p-3">
              <div className="text-[11px] uppercase tracking-wider text-purple-700 dark:text-purple-300">
                Subject Mismatch
              </div>
              <div className="text-2xl font-bold text-purple-700 dark:text-purple-300 mt-0.5">
                {pilot.summary.subjectMismatches}
              </div>
            </div>
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3">
              <div className="text-[11px] uppercase tracking-wider text-rose-700 dark:text-rose-300">
                Crop / Key Issues
              </div>
              <div className="text-2xl font-bold text-rose-700 dark:text-rose-300 mt-0.5">
                {pilot.summary.cropIssues}
              </div>
            </div>
            <div className="rounded-xl border border-black/10 dark:border-white/10 bg-white/75 dark:bg-white/5 p-3">
              <div className="text-[11px] uppercase tracking-wider opacity-60">Skipped Scans</div>
              <div className="text-2xl font-bold mt-0.5">{scans?.count ?? pilot.summary.skippedScanPapers}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mb-5 border-b border-black/10 dark:border-white/10 pb-3">
            {(
              [
                ["pilot20", "20-Question Pilot Sample"],
                ["classified", `Clean OK (${pilot.summary.classified})`],
                ["needs_review", `Needs Review (${pilot.summary.needsReview})`],
                ["mismatch", `Subject Mismatch (${pilot.summary.subjectMismatches})`],
                ["crop", `Crop / Key Issues (${pilot.summary.cropIssues})`],
                ["all", `All (${pilot.summary.total})`],
                ["scans", `16 Skipped Scans`],
              ] as Array<[FilterTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  tab === key
                    ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#141414]"
                    : "bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "scans" ? (
            <div className="rounded-xl border border-black/10 dark:border-white/10 bg-white/75 dark:bg-white/5 overflow-hidden">
              <div className="p-4 border-b border-black/10 dark:border-white/10 text-xs opacity-75">
                {scans?.note ?? "Full-page scan papers are excluded from Phase 1 classification."} (
                {scans?.count ?? 16} papers · {scans?.totalPages ?? 475} pages)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-black/5 dark:bg-white/5 uppercase tracking-wider text-[11px] opacity-70">
                    <tr>
                      <th className="py-2.5 px-4">Paper ID</th>
                      <th className="py-2.5 px-4">Year</th>
                      <th className="py-2.5 px-4">Paper</th>
                      <th className="py-2.5 px-4">Pages</th>
                      <th className="py-2.5 px-4">Answer Keys</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5 dark:divide-white/5">
                    {(scans?.papers ?? []).map((p) => (
                      <tr key={p.paperId}>
                        <td className="py-2.5 px-4 font-mono font-semibold">{p.paperId}</td>
                        <td className="py-2.5 px-4">{p.year}</td>
                        <td className="py-2.5 px-4">Paper {p.paperNumber}</td>
                        <td className="py-2.5 px-4">{p.pageCount}</td>
                        <td className="py-2.5 px-4">{p.answerKeyCount}</td>
                        <td className="py-2.5 px-4 opacity-70">Skipped (scan)</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {displayedItems.map((item) => {
                const isManual = Boolean(overrides[item.id]);
                const editSubject = (
                  item.subject === "Unknown" ? "Physics" : item.subject
                ) as SubjectName;
                const chapterOptions = SUBJECT_CHAPTERS[editSubject];

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-4 bg-white/85 dark:bg-[#14161D] flex flex-col gap-3 ${
                      item.status === "needs_review"
                        ? "border-amber-500/35"
                        : item.status === "manual"
                        ? "border-[#2E8BFF]/40"
                        : "border-black/10 dark:border-white/10"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm">
                            Q{item.questionNumber ?? "?"} · p{item.page}
                          </span>
                          <span className="text-[11px] font-mono opacity-60">{item.type}</span>
                          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10">
                            Key: {item.answer || "—"}
                          </span>
                        </div>
                        <div className="text-[11px] opacity-60 mt-0.5">{item.briefSummary}</div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                          item.status === "classified"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : item.status === "manual"
                            ? "bg-[#2E8BFF]/15 text-[#2E8BFF]"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {item.status === "classified" ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {item.status === "classified"
                          ? "OK"
                          : item.status === "manual"
                          ? "Manual"
                          : "Needs review"}
                      </span>
                    </div>

                    {item.publicImageUrl && (
                      <button
                        type="button"
                        onClick={() => setZoomItem(item)}
                        className="group relative w-full rounded-lg overflow-hidden border border-black/10 dark:border-white/10 bg-white cursor-zoom-in"
                      >
                        <img
                          src={item.publicImageUrl}
                          alt={`adv/2017_1 Q${item.questionNumber ?? ""}`}
                          loading="lazy"
                          className="w-full max-h-56 object-contain mx-auto bg-white"
                        />
                        <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 px-2 py-1 rounded bg-black/70 text-white text-[10px] opacity-0 group-hover:opacity-100 transition">
                          <Maximize2 className="w-3 h-3" /> Zoom
                        </span>
                      </button>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded bg-black/5 dark:bg-white/10 font-medium">
                        Tag: {item.subject} ({item.rawSubject || "—"})
                      </span>
                      {item.subjectMismatch && (
                        <span className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-700 dark:text-purple-300 font-semibold">
                          Looks like: {item.detectedSubject}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-black/5 dark:bg-white/10">
                        Crop: <strong>{item.cropStatus}</strong>
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="opacity-70">Confidence</span>
                        <span className={`font-bold tabular-nums ${getConfidenceColor(item.confidence)}`}>
                          {(item.confidence * 100).toFixed(0)}% ({item.confidence.toFixed(2)})
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${getConfidenceBarColor(item.confidence)}`}
                          style={{ width: `${Math.max(4, Math.min(100, item.confidence * 100))}%` }}
                        />
                      </div>
                    </div>

                    {item.reviewReasons.length > 0 && (
                      <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 p-2.5 text-[11px] text-amber-800 dark:text-amber-200 space-y-1">
                        {item.reviewReasons.map((r, i) => (
                          <div key={i} className="flex items-start gap-1.5">
                            <FileWarning className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{r}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="pt-2 border-t border-black/10 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider opacity-60">Subject</span>
                        <select
                          value={editSubject}
                          onChange={(e) =>
                            applyOverride(item.id, { subject: e.target.value as SubjectName })
                          }
                          className="rounded-md border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0D12] px-2 py-1.5 text-xs"
                        >
                          <option value="Physics">Physics</option>
                          <option value="Chemistry">Chemistry</option>
                          <option value="Mathematics">Mathematics</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] uppercase tracking-wider opacity-60">
                          Chapter ({item.classLevel})
                        </span>
                        <select
                          value={item.chapter}
                          onChange={(e) => applyOverride(item.id, { chapter: e.target.value })}
                          className="rounded-md border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0D12] px-2 py-1.5 text-xs"
                        >
                          {!chapterOptions.includes(item.chapter) && item.chapter && (
                            <option value={item.chapter}>{item.chapter} (flagged)</option>
                          )}
                          {chapterOptions.map((ch) => (
                            <option key={ch} value={ch}>
                              {ch}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="sm:col-span-2 flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1.5">
                          {(["classified", "needs_review", "manual"] as IndexStatus[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => applyOverride(item.id, { status: st })}
                              className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                                item.status === st
                                  ? "border-[#2E8BFF] bg-[#2E8BFF]/15 text-[#2E8BFF]"
                                  : "border-black/10 dark:border-white/10 opacity-70 hover:opacity-100"
                              }`}
                            >
                              {st === "classified"
                                ? "Approve"
                                : st === "needs_review"
                                ? "Hide"
                                : "Manual"}
                            </button>
                          ))}
                        </div>
                        {isManual && (
                          <button
                            type="button"
                            onClick={() => resetOverride(item.id)}
                            className="text-[11px] underline opacity-70 hover:opacity-100 cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-[11px] opacity-60 mt-6">
            Model: <code>{pilot.model}</code> · Generated: {new Date(pilot.generatedAt).toLocaleString()} · Save exported overrides as{" "}
            <code>data/pyq_manual_overrides.json</code> so future indexer runs never overwrite your corrections.
          </p>
        </>
      )}

      {zoomItem && zoomItem.publicImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setZoomItem(null)}
        >
          <div
            className="relative max-w-4xl w-full max-h-[90vh] bg-white rounded-xl overflow-auto p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-black/10 text-[#141414]">
              <div className="text-sm font-bold">
                adv/2017_1 · Q{zoomItem.questionNumber ?? "?"} (p{zoomItem.page}) · Tag: {zoomItem.subject} · Chapter: {zoomItem.chapter} · Conf: {zoomItem.confidence.toFixed(2)}
              </div>
              <button
                type="button"
                onClick={() => setZoomItem(null)}
                className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
                aria-label="Close zoom"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={zoomItem.publicImageUrl}
              alt={`adv/2017_1 Q${zoomItem.questionNumber ?? ""}`}
              className="w-full h-auto object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
