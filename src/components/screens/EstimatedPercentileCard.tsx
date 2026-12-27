import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Info, TrendingUp } from "lucide-react";
import { ExamType } from "../../data/jeeTypes";
import {
  JeeSectionName,
  PercentileDataset,
  SectionScoreInput,
  evaluatePchipPoint,
  formatNtaPercentile,
  loadPercentileData,
  predictJeeMainReportPercentiles,
} from "../../lib/percentilePredictor";
import { PIECE_MOTION } from "../swiftpieces/motion";

interface EstimatedPercentileCardProps {
  exam: ExamType;
  mode: "mock" | "pyq";
  year: number;
  shift: string;
  marks: number;
  maxMarks: number;
  subjectStats?: Partial<Record<JeeSectionName, SectionScoreInput>>;
  incorrectCount?: number;
  reducedMotion?: boolean;
}

const SVG_WIDTH = 360;
const SVG_HEIGHT = 172;
const PAD = { top: 18, right: 16, bottom: 26, left: 36 };
const PLOT_W = SVG_WIDTH - PAD.left - PAD.right;
const PLOT_H = SVG_HEIGHT - PAD.top - PAD.bottom;

export const EstimatedPercentileCard: React.FC<EstimatedPercentileCardProps> = ({
  exam,
  mode,
  year,
  shift,
  marks,
  maxMarks,
  subjectStats,
  incorrectCount,
  reducedMotion = false,
}) => {
  const [dataset, setDataset] = useState<PercentileDataset | null>(null);
  const [precision, setPrecision] = useState<2 | 7>(7);

  const isEligible = exam === "JEE Main" && mode === "mock";

  useEffect(() => {
    if (!isEligible) {
      setDataset(null);
      return;
    }

    let cancelled = false;
    loadPercentileData().then((loaded) => {
      if (cancelled) return;
      setDataset(loaded);
    });

    return () => {
      cancelled = true;
    };
  }, [isEligible]);

  const report = useMemo(() => {
    if (!isEligible || !dataset || maxMarks <= 0) return null;
    return predictJeeMainReportPercentiles({
      dataset,
      year,
      shift,
      marks,
      maxMarks,
      subjectStats,
      precision,
    });
  }, [isEligible, dataset, year, shift, marks, maxMarks, subjectStats, precision]);

  const shiftEntry = report?.lookup.entry ?? null;
  const isExactShift = report?.lookup.isExactShift ?? false;
  const isScaled = report?.isTotalScaled ?? false;
  const effectiveMarks = report ? Math.round(report.effectiveTotalMarks) : marks;
  const prediction = report?.overall ?? null;

  const badgeLabel = !report
    ? ""
    : report.lookup.calibrationStatus === "shift-calibrated"
    ? "Shift-Calibrated"
    : report.lookup.calibrationStatus === "session-estimate"
    ? "Session Estimate"
    : isExactShift
    ? "Sample Data (Estimate)"
    : "Sample Estimate";

  const isCalibrated = report?.lookup.calibrationStatus === "shift-calibrated";

  const chart = useMemo(() => {
    if (!shiftEntry || !prediction) return null;
    const pts = shiftEntry.points;
    const minX = pts[0][0];
    const maxX = pts[pts.length - 1][0];
    const spanX = Math.max(1, maxX - minX);

    const toSvgX = (m: number) => {
      const clamped = Math.min(maxX, Math.max(minX, m));
      return PAD.left + ((clamped - minX) / spanX) * PLOT_W;
    };
    const toSvgY = (p: number) => {
      const clamped = Math.min(100, Math.max(0, p));
      return PAD.top + (1 - clamped / 100) * PLOT_H;
    };

    const sampleCount = 64;
    const lineCoords: Array<[number, number]> = [];
    for (let i = 0; i <= sampleCount; i++) {
      const m = minX + (spanX * i) / sampleCount;
      const p = evaluatePchipPoint(m, pts);
      lineCoords.push([toSvgX(m), toSvgY(p)]);
    }

    const curvePath = lineCoords
      .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
      .join(" ");

    const areaPath = [
      curvePath,
      `L${lineCoords[lineCoords.length - 1][0].toFixed(1)},${(PAD.top + PLOT_H).toFixed(1)}`,
      `L${lineCoords[0][0].toFixed(1)},${(PAD.top + PLOT_H).toFixed(1)}`,
      "Z",
    ].join(" ");

    const dotX = toSvgX(effectiveMarks);
    const dotY = toSvgY(evaluatePchipPoint(effectiveMarks, pts));
    const bandX1 = toSvgX(effectiveMarks - 8);
    const bandX2 = toSvgX(effectiveMarks + 8);
    const midX = Math.round((minX + maxX) / 2);

    return {
      curvePath,
      areaPath,
      dotX,
      dotY,
      bandX1,
      bandWidth: Math.max(2, bandX2 - bandX1),
      minX,
      midX,
      maxX,
      baselineY: PAD.top + PLOT_H,
    };
  }, [shiftEntry, prediction, effectiveMarks]);

  if (
    !isEligible ||
    !shiftEntry ||
    maxMarks <= 0 ||
    !prediction ||
    !chart
  ) {
    return null;
  }

  return (
    <motion.div
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={PIECE_MOTION.calm}
      className="glass-panel-strong rounded-[26px] p-5 sm:p-6 mb-10 border border-[#2E8BFF]/20 dark:border-[#2E8BFF]/25"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* Left: Numeric Percentile Summary */}
        <div className="md:col-span-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-[#2E8BFF]">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Estimated Percentile</span>
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                isCalibrated
                  ? "bg-[#00C4A7]/18 text-[#008C77] dark:text-[#00C4A7]"
                  : "bg-[#FFC21A]/18 text-[#9E7000] dark:text-[#FFC21A]"
              }`}
            >
              {badgeLabel}
            </span>
          </div>

          <div>
            <div className="flex flex-wrap items-baseline gap-2">
              <span
                className={`font-mono-num font-extrabold tracking-tight leading-none text-[#141414] dark:text-[#F4F3EF] ${
                  precision === 7 ? "text-3xl sm:text-[38px]" : "text-5xl sm:text-[54px]"
                }`}
              >
                {formatNtaPercentile(prediction.percentile, precision)}
              </span>
              <span className="font-display text-base font-bold text-[#00A88F] dark:text-[#00C4A7]">
                %ile
              </span>
              <button
                type="button"
                onClick={() => setPrecision((p) => (p === 7 ? 2 : 7))}
                className="ml-auto px-2 py-0.5 rounded-md bg-black/6 dark:bg-white/8 text-[10px] font-mono-num font-bold text-[#141414]/75 dark:text-[#F4F3EF]/75 hover:bg-black/12 dark:hover:bg-white/14 transition-colors cursor-pointer"
                title="Toggle NTA decimal precision"
              >
                {precision} dp
              </button>
            </div>
            <div className="mt-2 font-mono-num text-xs sm:text-sm font-semibold text-[#141414]/75 dark:text-[#F4F3EF]/75">
              {formatNtaPercentile(prediction.low, Math.min(precision, 2))} –{" "}
              {formatNtaPercentile(prediction.high, Math.min(precision, 2))}
              <span className="ml-2 font-sans text-xs font-medium opacity-65">
                (±8 marks range)
              </span>
            </div>
          </div>

          {/* Independent Section-Wise Percentiles */}
          {report && (
            <div className="grid grid-cols-3 gap-2 pt-1">
              {(["Physics", "Chemistry", "Mathematics"] as JeeSectionName[]).map(
                (subj) => {
                  const sec = report.sections[subj];
                  const shortName =
                    subj === "Physics"
                      ? "Phy"
                      : subj === "Chemistry"
                      ? "Chem"
                      : "Math";
                  return (
                    <div
                      key={subj}
                      className="rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/8 dark:border-white/10 px-2.5 py-2"
                    >
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#141414]/55 dark:text-[#F4F3EF]/55">
                        {shortName}
                      </div>
                      <div className="mt-0.5 font-mono-num text-xs font-bold text-[#141414] dark:text-[#F4F3EF]">
                        {sec.prediction
                          ? formatNtaPercentile(
                              sec.prediction.percentile,
                              Math.min(precision, 2)
                            )
                          : "N/A"}
                      </div>
                      <div className="font-mono-num text-[10px] text-[#141414]/55 dark:text-[#F4F3EF]/55">
                        {sec.score !== null && sec.max !== null
                          ? `${sec.score}/${sec.max}`
                          : "Blank"}
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-black/6 dark:bg-white/8 font-mono-num font-semibold text-[#141414] dark:text-[#F4F3EF]">
              {marks} / {maxMarks} marks
              {isScaled ? ` (≈ ${effectiveMarks}/300)` : ""}
            </span>
            <span className="text-[#141414]/65 dark:text-[#F4F3EF]/65 font-medium">
              {isExactShift
                ? `Based on ${shiftEntry.label}`
                : shift
                ? `Estimated from ${report?.lookup.sourceLabel ?? "baseline"} · ${year} (${shift})`
                : `Estimated from ${report?.lookup.sourceLabel ?? "baseline"} · JEE Main ${year}`}
            </span>
          </div>

          <p className="pt-1 flex items-start gap-1.5 text-[11px] leading-relaxed text-[#141414]/55 dark:text-[#F4F3EF]/55">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-75" />
            <span>
              Overall uses the total shift curve (never averaged from section %iles).
              Tie-break: Total → Math → Phy → Chem → fewer negatives
              {typeof incorrectCount === "number" ? ` (${incorrectCount} wrong)` : ""}.
              {!isCalibrated
                ? " Placeholder/estimated curve — actual NTA percentile may vary."
                : ""}
            </span>
          </p>
        </div>

        {/* Right: Animated Marks vs Percentile PCHIP Curve */}
        <div className="md:col-span-7">
          <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.035] border border-black/8 dark:border-white/10 p-3 sm:p-4">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#141414]/55 dark:text-[#F4F3EF]/55 mb-1.5 px-1">
              <span>Marks vs Percentile Curve</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#00C4A7]" />
                <span>Your Score</span>
              </span>
            </div>

            <svg
              viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
              className="w-full h-auto overflow-visible"
              role="img"
              aria-label={`Marks versus percentile curve showing ${marks} marks at approximately ${formatNtaPercentile(prediction.percentile, precision)} percentile`}
            >
              <defs>
                <linearGradient id="pctCurveFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2E8BFF" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#2E8BFF" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Horizontal Percentile Gridlines */}
              {[0, 50, 100].map((val) => {
                const y = PAD.top + (1 - val / 100) * PLOT_H;
                return (
                  <g key={val}>
                    <line
                      x1={PAD.left}
                      y1={y}
                      x2={SVG_WIDTH - PAD.right}
                      y2={y}
                      stroke="currentColor"
                      strokeOpacity={val === 0 ? 0.2 : 0.1}
                      strokeDasharray={val === 0 ? undefined : "3 4"}
                      strokeWidth={1}
                    />
                    <text
                      x={PAD.left - 7}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="currentColor"
                      fillOpacity={0.5}
                      fontSize="9.5"
                      className="font-mono-num"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* ±8 Marks Uncertainty Band */}
              <rect
                x={chart.bandX1}
                y={PAD.top}
                width={chart.bandWidth}
                height={PLOT_H}
                fill="#00C4A7"
                fillOpacity={0.14}
                rx={3}
              />

              {/* Soft Fill Area */}
              <motion.path
                d={chart.areaPath}
                fill="url(#pctCurveFill)"
                initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.45, delay: 0.12 }}
              />

              {/* Monotone Cubic Interpolation Curve */}
              <motion.path
                d={chart.curvePath}
                fill="none"
                stroke="#2E8BFF"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
              />

              {/* Score Vertical Crosshair */}
              <line
                x1={chart.dotX}
                y1={chart.dotY}
                x2={chart.dotX}
                y2={chart.baselineY}
                stroke="#00C4A7"
                strokeWidth={1.25}
                strokeDasharray="3 3"
                strokeOpacity={0.75}
              />

              {/* Glowing Marker Dot */}
              <motion.circle
                cx={chart.dotX}
                cy={chart.dotY}
                r={9}
                fill="#00C4A7"
                fillOpacity={0.22}
                initial={reducedMotion ? { scale: 1 } : { scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.35, delay: 0.55 }}
              />
              <motion.circle
                cx={chart.dotX}
                cy={chart.dotY}
                r={4.75}
                fill="#00C4A7"
                stroke="#FFFFFF"
                strokeWidth={1.8}
                initial={reducedMotion ? { scale: 1 } : { scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.3, delay: 0.55 }}
              />

              {/* X-Axis Marks Labels */}
              {[
                { x: PAD.left, label: String(chart.minX), anchor: "start" as const },
                {
                  x: PAD.left + PLOT_W / 2,
                  label: `${chart.midX} marks`,
                  anchor: "middle" as const,
                },
                {
                  x: SVG_WIDTH - PAD.right,
                  label: String(chart.maxX),
                  anchor: "end" as const,
                },
              ].map((tick) => (
                <text
                  key={tick.label}
                  x={tick.x}
                  y={SVG_HEIGHT - 6}
                  textAnchor={tick.anchor}
                  fill="currentColor"
                  fillOpacity={0.5}
                  fontSize="9.5"
                  className="font-mono-num"
                >
                  {tick.label}
                </text>
              ))}
            </svg>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
