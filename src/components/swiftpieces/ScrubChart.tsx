import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, BarChart3, TrendingUp } from "lucide-react";
import { PIECE_MOTION } from "./motion";

export interface ScrubPoint {
  dateLabel: string;
  fullLabel: string;
  value: number;
}

export interface ScrubSeries {
  id: string;
  label: string;
  points: ScrubPoint[];
}

interface ScrubChartProps {
  seriesList: ScrubSeries[];
  suffix?: string;
  decimals?: number;
  lineColor?: string;
  reducedMotion?: boolean;
}

/**
 * Catmull-Rom smooth spline path builder in normalized 0..100 SVG coordinates.
 */
function buildSmoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  if (pts.length === 2) {
    return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)} L ${pts[1].x.toFixed(
      2
    )} ${pts[1].y.toFixed(2)}`;
  }

  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(
      2
    )} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export const ScrubChart: React.FC<ScrubChartProps> = ({
  seriesList,
  suffix = "%",
  decimals = 0,
  lineColor = "#2E8BFF",
  reducedMotion = false,
}) => {
  const [rangeIndex, setRangeIndex] = useState(0);
  const [chartMode, setChartMode] = useState<"line" | "bars">("line");
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const [anchorIndex, setAnchorIndex] = useState<number | null>(null);
  const plotRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);

  const safeRangeIdx = Math.min(rangeIndex, Math.max(0, seriesList.length - 1));
  const activeSeries = seriesList[safeRangeIdx] ?? {
    id: "empty",
    label: "All",
    points: [],
  };
  const points = activeSeries.points;

  useEffect(() => {
    setScrubIndex(null);
    setAnchorIndex(null);
  }, [safeRangeIdx]);

  const metrics = useMemo(() => {
    if (points.length === 0) return null;
    const vals = points.map((p) => p.value);
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const span = Math.max(1e-3, maxVal - minVal);
    const padSpan = maxVal === minVal ? 10 : span;

    const coords = points.map((p, idx) => {
      const x =
        points.length === 1
          ? 50
          : 4 + (idx / Math.max(1, points.length - 1)) * 92;
      const norm =
        maxVal === minVal ? 0.5 : (p.value - minVal) / padSpan;
      const y = 84 - norm * 68;
      return { ...p, x, y, idx };
    });

    const minPt = coords.reduce((a, b) => (b.value < a.value ? b : a), coords[0]);
    const maxPt = coords.reduce((a, b) => (b.value > a.value ? b : a), coords[0]);
    const pathD = buildSmoothPath(coords);

    return {
      minVal,
      maxVal,
      coords,
      minPt,
      maxPt,
      pathD,
      baselineY: coords[0].y,
    };
  }, [points]);

  const spanPair = useMemo(() => {
    if (anchorIndex === null || scrubIndex === null) return null;
    return [
      Math.min(anchorIndex, scrubIndex),
      Math.max(anchorIndex, scrubIndex),
    ] as const;
  }, [anchorIndex, scrubIndex]);

  const readout = useMemo(() => {
    if (points.length === 0) {
      return {
        meta: activeSeries.label,
        valueText: "—",
        delta: null as number | null,
        deltaPct: null as number | null,
      };
    }

    const formatNum = (n: number, signed = false) => {
      const prefix = signed ? (n < 0 ? "−" : "+") : "";
      const absStr =
        decimals > 0 ? Math.abs(n).toFixed(decimals) : Math.round(Math.abs(n)).toString();
      return `${prefix}${absStr}${suffix}`;
    };

    if (spanPair) {
      const fromPt = points[spanPair[0]];
      const toPt = points[spanPair[1]];
      const delta = toPt.value - fromPt.value;
      const pct = fromPt.value === 0 ? 0 : (delta / Math.abs(fromPt.value)) * 100;
      return {
        meta: `${fromPt.fullLabel} – ${toPt.fullLabel}`,
        valueText: formatNum(delta, true),
        delta,
        deltaPct: pct,
      };
    }

    const activePt =
      scrubIndex !== null ? points[scrubIndex] : points[points.length - 1];
    const firstPt = points[0];
    const delta = activePt.value - firstPt.value;
    const pct = firstPt.value === 0 ? 0 : (delta / Math.abs(firstPt.value)) * 100;

    return {
      meta:
        scrubIndex !== null
          ? activePt.fullLabel
          : `Latest · ${activeSeries.label}`,
      valueText: formatNum(activePt.value),
      delta: points.length > 1 ? delta : null,
      deltaPct: points.length > 1 ? pct : null,
    };
  }, [points, spanPair, scrubIndex, activeSeries.label, decimals, suffix]);

  const resolveIndexAtClientX = (clientX: number) => {
    const el = plotRef.current;
    if (!el || points.length === 0) return 0;
    const rect = el.getBoundingClientRect();
    const f = Math.min(
      Math.max((clientX - rect.left) / Math.max(rect.width, 1), 0),
      1
    );
    return Math.round(f * (points.length - 1));
  };

  const clearTimers = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (points.length === 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const idx = resolveIndexAtClientX(e.clientX);
    setScrubIndex(idx);
    if (e.shiftKey) {
      setAnchorIndex(idx);
      return;
    }
    clearTimers();
    holdTimerRef.current = window.setTimeout(() => {
      setAnchorIndex(idx);
    }, 320);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (points.length === 0) return;
    if (e.buttons === 0 && e.pointerType !== "mouse") return;
    const idx = resolveIndexAtClientX(e.clientX);
    if (idx !== scrubIndex && anchorIndex === null) {
      clearTimers();
    }
    setScrubIndex(idx);
  };

  const handlePointerEnd = () => {
    clearTimers();
    setScrubIndex(null);
    setAnchorIndex(null);
  };

  const activeCoord =
    metrics &&
    (scrubIndex !== null
      ? metrics.coords[scrubIndex]
      : metrics.coords[metrics.coords.length - 1]);

  return (
    <div className="glass-panel-strong rounded-[24px] p-5 sm:p-6 flex flex-col justify-between gap-4">
      {/* Header Row: Readout + Mode Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#141414]/55 dark:text-[#F4F3EF]/55">
            {readout.meta}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <span className="font-mono-num text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
              {readout.valueText}
            </span>

            {readout.delta !== null && readout.deltaPct !== null && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-mono-num font-semibold ${
                  readout.delta > 0
                    ? "bg-[#00C4A7]/18 text-[#008C76] dark:text-[#00C4A7]"
                    : readout.delta < 0
                    ? "bg-[#FF2A1F]/16 text-[#D91E18] dark:text-[#FF5A52]"
                    : "bg-black/6 dark:bg-white/10 text-[#141414]/70 dark:text-[#F4F3EF]/70"
                }`}
              >
                {readout.delta >= 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                )}
                {!spanPair && (
                  <span>
                    {readout.delta < 0 ? "−" : "+"}
                    {Math.abs(readout.delta).toFixed(decimals)}
                    {suffix}
                  </span>
                )}
                <span>({Math.abs(readout.deltaPct).toFixed(1)}%)</span>
              </span>
            )}
          </div>
        </div>

        {/* Line / Bars Toggle */}
        <div className="inline-flex p-1 rounded-xl bg-black/6 dark:bg-white/8">
          <button
            type="button"
            onClick={() => setChartMode("line")}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              chartMode === "line"
                ? "bg-white dark:bg-[#1E1E22] text-[#141414] dark:text-white shadow-sm"
                : "text-[#141414]/65 dark:text-[#F4F3EF]/65"
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Line</span>
          </button>
          <button
            type="button"
            onClick={() => setChartMode("bars")}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              chartMode === "bars"
                ? "bg-white dark:bg-[#1E1E22] text-[#141414] dark:text-white shadow-sm"
                : "text-[#141414]/65 dark:text-[#F4F3EF]/65"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Bars</span>
          </button>
        </div>
      </div>

      {/* Main Plot Area */}
      <div
        ref={plotRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerEnd}
        onPointerUp={handlePointerEnd}
        className="relative h-52 w-full cursor-crosshair touch-none select-none"
      >
        {!metrics ? (
          <div className="h-full flex items-center justify-center text-xs font-medium text-[#141414]/50 dark:text-[#F4F3EF]/50">
            Complete a mock or PYQ test to chart score progression
          </div>
        ) : (
          <>
            {/* Scrub Floating Date + Comparison Flag */}
            {scrubIndex !== null && activeCoord && (
              <div
                style={{
                  left: `${Math.min(Math.max(activeCoord.x, 14), 86)}%`,
                  transform: "translateX(-50%)",
                }}
                className="absolute -top-1 z-20 inline-flex items-center gap-1.5 pointer-events-none"
              >
                <span className="glass-panel-strong px-2.5 py-0.5 rounded-full text-[11px] font-mono-num font-semibold text-[#141414] dark:text-[#F4F3EF] shadow-sm whitespace-nowrap">
                  {activeCoord.fullLabel}
                </span>
                {spanPair && readout.deltaPct !== null && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono-num font-bold shadow-sm whitespace-nowrap ${
                      (readout.delta ?? 0) >= 0
                        ? "bg-[#00C4A7] text-[#0B0B0C]"
                        : "bg-[#FF2A1F] text-white"
                    }`}
                  >
                    {(readout.delta ?? 0) >= 0 ? "↗" : "↘"}{" "}
                    {Math.abs(readout.deltaPct).toFixed(1)}%
                  </span>
                )}
              </div>
            )}

            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="w-full h-full overflow-visible"
            >
              {/* Baseline dashed mark */}
              <line
                x1="4"
                y1={metrics.baselineY}
                x2="96"
                y2={metrics.baselineY}
                stroke="currentColor"
                strokeOpacity="0.18"
                strokeWidth="1"
                strokeDasharray="2 4"
                vectorEffect="non-scaling-stroke"
              />

              {/* Highlighted Span Band */}
              {spanPair && (
                <rect
                  x={metrics.coords[spanPair[0]].x}
                  y="4"
                  width={Math.max(
                    0.5,
                    metrics.coords[spanPair[1]].x - metrics.coords[spanPair[0]].x
                  )}
                  height="86"
                  fill={lineColor}
                  fillOpacity="0.11"
                  rx="1.5"
                />
              )}

              {chartMode === "line" ? (
                <>
                  <motion.path
                    key={`${activeSeries.id}-${points.length}`}
                    d={metrics.pathD}
                    fill="none"
                    stroke={lineColor}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    initial={reducedMotion ? false : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.65, ease: "easeOut" }}
                  />
                </>
              ) : (
                metrics.coords.map((c) => {
                  const barW = Math.max(
                    1.6,
                    Math.min(6, 68 / Math.max(points.length, 1))
                  );
                  const isHighlighted = spanPair
                    ? c.idx >= spanPair[0] && c.idx <= spanPair[1]
                    : scrubIndex !== null
                    ? c.idx === scrubIndex
                    : c.idx === points.length - 1;
                  return (
                    <rect
                      key={c.idx}
                      x={c.x - barW / 2}
                      y={c.y}
                      width={barW}
                      height={Math.max(4, 88 - c.y)}
                      rx="1.2"
                      fill={isHighlighted ? "#FFC21A" : lineColor}
                      fillOpacity={
                        scrubIndex === null && !spanPair
                          ? 0.9
                          : isHighlighted
                          ? 1
                          : 0.32
                      }
                    />
                  );
                })
              )}

              {/* Scrub Vertical Rule */}
              {scrubIndex !== null && activeCoord && (
                <line
                  x1={activeCoord.x}
                  y1="8"
                  x2={activeCoord.x}
                  y2="90"
                  stroke={lineColor}
                  strokeWidth="1.4"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>

            {/* Min / Max annotations when resting in Line Mode */}
            {chartMode === "line" && scrubIndex === null && points.length > 2 && (
              <>
                <span
                  style={{
                    left: `${Math.min(Math.max(metrics.maxPt.x, 10), 88)}%`,
                    top: `${Math.max(metrics.maxPt.y - 12, 2)}%`,
                  }}
                  className="absolute -translate-x-1/2 font-mono-num text-[10px] font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 pointer-events-none"
                >
                  {metrics.maxPt.value.toFixed(decimals)}
                  {suffix}
                </span>
                {metrics.minPt.idx !== metrics.maxPt.idx && (
                  <span
                    style={{
                      left: `${Math.min(Math.max(metrics.minPt.x, 10), 88)}%`,
                      top: `${Math.min(metrics.minPt.y + 6, 86)}%`,
                    }}
                    className="absolute -translate-x-1/2 font-mono-num text-[10px] font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 pointer-events-none"
                  >
                    {metrics.minPt.value.toFixed(decimals)}
                    {suffix}
                  </span>
                )}
              </>
            )}

            {/* Latest / Scrubbing Bead */}
            {chartMode === "line" && activeCoord && (
              <div
                style={{
                  left: `${activeCoord.x}%`,
                  top: `${activeCoord.y}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#FFC21A] border-[2.5px] border-[#F3F2EE] dark:border-[#121214] shadow-sm pointer-events-none"
              />
            )}

            {/* X-axis Edge Labels */}
            <div className="mt-1 flex items-center justify-between text-[10px] font-mono-num uppercase tracking-wider text-[#141414]/45 dark:text-[#F4F3EF]/45">
              <span>{points[0]?.dateLabel}</span>
              {points.length > 2 && (
                <span>{points[Math.floor(points.length / 2)]?.dateLabel}</span>
              )}
              <span>{points[points.length - 1]?.dateLabel}</span>
            </div>
          </>
        )}
      </div>

      {/* Liquid Range Picker Segments */}
      {seriesList.length > 1 && (
        <div className="flex items-center gap-1.5 pt-2">
          {seriesList.map((s, idx) => {
            const on = idx === safeRangeIdx;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setRangeIndex(idx)}
                className={`relative flex-1 py-2 px-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap truncate ${
                  on
                    ? "bg-[#FFC21A] text-[#141414] shadow-sm flex-[1.28]"
                    : "glass-panel text-[#141414]/65 dark:text-[#F4F3EF]/65 hover:text-[#141414] dark:hover:text-white"
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
