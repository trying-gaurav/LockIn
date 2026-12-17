import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, ChevronDown } from "lucide-react";
import { PIECE_MOTION } from "./motion";

interface LiveStatTileProps {
  label: string;
  value: number;
  suffix?: string;
  decimals?: number;
  deltaPercent?: number | null;
  series?: number[];
  tint?: string;
  sublabel?: string;
  reducedMotion?: boolean;
}

export const LiveStatTile: React.FC<LiveStatTileProps> = ({
  label,
  value,
  suffix = "",
  decimals = 0,
  deltaPercent = null,
  series = [],
  tint = "#2E8BFF",
  sublabel,
  reducedMotion = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const [displayValue, setDisplayValue] = useState(value);
  const chartBoxRef = useRef<HTMLDivElement | null>(null);

  const hasSeries = series.length > 1;
  const targetValue =
    scrubIndex !== null && series[scrubIndex] !== undefined
      ? series[scrubIndex]
      : value;

  // Smooth non-overshooting rolling number interpolation
  useEffect(() => {
    if (reducedMotion) {
      setDisplayValue(targetValue);
      return;
    }
    const startVal = displayValue;
    const diff = targetValue - startVal;
    if (Math.abs(diff) < 0.001) {
      setDisplayValue(targetValue);
      return;
    }
    const duration = scrubIndex !== null ? 240 : 650;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayValue(startVal + diff * eased);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplayValue(targetValue);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetValue, reducedMotion]);

  const formatted = useMemo(() => {
    const numStr =
      decimals > 0
        ? displayValue.toFixed(decimals)
        : Math.round(displayValue).toString();
    const parts = numStr.split(".");
    return {
      whole: parts[0],
      fraction: parts[1] ? `.${parts[1]}` : "",
    };
  }, [displayValue, decimals]);

  const sparkMetrics = useMemo(() => {
    if (!hasSeries) return null;
    const lo = Math.min(...series);
    const hi = Math.max(...series);
    const span = Math.max(1e-6, hi - lo);
    const pts = series.map((v, i) => ({
      x: (i / Math.max(1, series.length - 1)) * 100,
      y: 90 - ((v - lo) / span) * 76,
      val: v,
    }));
    const pathD = pts
      .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(" ");
    const baselineY = pts[0].y;
    return { lo, hi, pts, pathD, baselineY };
  }, [series, hasSeries]);

  // Scrub change flag from scrubbed point to latest point
  const flagDelta = useMemo(() => {
    if (scrubIndex === null || !hasSeries) return null;
    const then = series[scrubIndex];
    const latest = series[series.length - 1];
    if (then === 0) return latest === 0 ? 0 : 100;
    return ((latest - then) / Math.abs(then)) * 100;
  }, [scrubIndex, series, hasSeries]);

  const handleScrubPointer = (clientX: number) => {
    const el = chartBoxRef.current;
    if (!el || !hasSeries) return;
    const rect = el.getBoundingClientRect();
    const f = Math.min(
      Math.max((clientX - rect.left) / Math.max(rect.width, 1), 0),
      1
    );
    const idx = Math.round(f * (series.length - 1));
    setScrubIndex(Math.min(Math.max(idx, 0), series.length - 1));
  };

  const chartHeight = expanded ? 104 : 42;
  const activePoint =
    sparkMetrics &&
    (scrubIndex !== null
      ? sparkMetrics.pts[scrubIndex]
      : sparkMetrics.pts[sparkMetrics.pts.length - 1]);

  return (
    <motion.div
      layout={!reducedMotion}
      transition={PIECE_MOTION.responsive}
      className="relative glass-panel rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-colors hover:border-black/20 dark:hover:border-white/22"
    >
      {/* Floating Budding Scrub Flag on Top Edge */}
      <AnimatePresence>
        {scrubIndex !== null && flagDelta !== null && sparkMetrics && activePoint && (
          <motion.div
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 8, scale: 0.72 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 6, scale: 0.72 }
            }
            transition={PIECE_MOTION.liquidSplit}
            style={{
              left: `${Math.min(Math.max(activePoint.x, 16), 84)}%`,
              transform: "translateX(-50%)",
            }}
            className={`-top-3.5 absolute z-20 px-2.5 py-0.5 rounded-full text-[11px] font-mono-num font-bold shadow-md inline-flex items-center gap-1 whitespace-nowrap pointer-events-none ${
              flagDelta > 0
                ? "bg-[#00C4A7] text-[#0B0B0C]"
                : flagDelta < 0
                ? "bg-[#FF2A1F] text-white"
                : "glass-panel-strong text-[#141414] dark:text-[#F4F3EF]"
            }`}
          >
            {flagDelta >= 0 ? (
              <ArrowUpRight className="w-3 h-3" />
            ) : (
              <ArrowDownRight className="w-3 h-3" />
            )}
            <span>{Math.abs(flagDelta).toFixed(1)}% vs latest</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Row: Label + Delta Chip */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#141414]/60 dark:text-[#F4F3EF]/60 truncate">
          {label}
        </span>

        {deltaPercent !== null && (
          <span
            className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-mono-num font-semibold shrink-0 transition-opacity ${
              scrubIndex !== null ? "opacity-35" : "opacity-100"
            } ${
              deltaPercent >= 0
                ? "bg-[#00C4A7]/18 text-[#008C76] dark:text-[#00C4A7]"
                : "bg-[#FF2A1F]/16 text-[#D91E18] dark:text-[#FF5A52]"
            }`}
          >
            {deltaPercent >= 0 ? (
              <ArrowUpRight className="w-3 h-3" />
            ) : (
              <ArrowDownRight className="w-3 h-3" />
            )}
            <span>{Math.abs(deltaPercent).toFixed(1)}%</span>
          </span>
        )}
      </div>

      {/* Main Rolling Numeral */}
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <div className="font-mono-num text-3xl sm:text-[34px] font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF] leading-none">
          <span>{formatted.whole}</span>
          {formatted.fraction && (
            <span className="text-[#141414]/45 dark:text-[#F4F3EF]/45">
              {formatted.fraction}
            </span>
          )}
          {suffix && (
            <span className="ml-1 text-base font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
              {suffix}
            </span>
          )}
        </div>

        {hasSeries && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label={expanded ? `Collapse ${label} sparkline` : `Expand ${label} sparkline`}
            className="w-7 h-7 rounded-lg bg-black/5 dark:bg-white/8 flex items-center justify-center text-[#141414]/65 dark:text-[#F4F3EF]/65 hover:text-[#141414] dark:hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${
                expanded ? "rotate-180" : ""
              }`}
            />
          </button>
        )}
      </div>

      {sublabel && (
        <div className="mt-1 text-[11px] text-[#141414]/55 dark:text-[#F4F3EF]/55 truncate">
          {sublabel}
        </div>
      )}

      {/* Scrubbable Sparkline */}
      {sparkMetrics && (
        <div className="mt-3">
          <div
            ref={chartBoxRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleScrubPointer(e.clientX);
            }}
            onPointerMove={(e) => {
              if (e.buttons > 0 || e.pointerType === "mouse") {
                handleScrubPointer(e.clientX);
              }
            }}
            onPointerLeave={() => setScrubIndex(null)}
            onPointerUp={() => setScrubIndex(null)}
            style={{ height: chartHeight }}
            className="relative w-full cursor-crosshair touch-none transition-[height] duration-300"
          >
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="w-full h-full overflow-visible"
            >
              {expanded && (
                <line
                  x1="0"
                  y1={sparkMetrics.baselineY}
                  x2="100"
                  y2={sparkMetrics.baselineY}
                  stroke="currentColor"
                  strokeOpacity="0.22"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                  vectorEffect="non-scaling-stroke"
                />
              )}

              <motion.path
                d={sparkMetrics.pathD}
                fill="none"
                stroke={tint}
                strokeWidth={expanded ? 2.6 : 2.1}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                initial={reducedMotion ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.7, ease: "easeOut" }}
              />

              {scrubIndex !== null && activePoint && (
                <line
                  x1={activePoint.x}
                  y1="0"
                  x2={activePoint.x}
                  y2="100"
                  stroke={tint}
                  strokeOpacity="0.65"
                  strokeWidth="1.25"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>

            {/* Accent Bead */}
            {activePoint && (
              <div
                style={{
                  left: `${activePoint.x}%`,
                  top: `${activePoint.y}%`,
                  backgroundColor: scrubIndex !== null ? "#FFC21A" : tint,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-[#F3F2EE] dark:border-[#121214] shadow-sm pointer-events-none transition-transform"
              />
            )}
          </div>

          {expanded && (
            <div className="mt-2 pt-2 border-t border-black/8 dark:border-white/10 flex items-center justify-between text-[11px] font-mono-num text-[#141414]/60 dark:text-[#F4F3EF]/60">
              <span>
                LOW{" "}
                <strong className="text-[#141414] dark:text-[#F4F3EF]">
                  {sparkMetrics.lo.toFixed(decimals)}
                  {suffix}
                </strong>
              </span>
              <span>
                HIGH{" "}
                <strong className="text-[#141414] dark:text-[#F4F3EF]">
                  {sparkMetrics.hi.toFixed(decimals)}
                  {suffix}
                </strong>
              </span>
              <span>{series.length} pts</span>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
};
