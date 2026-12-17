import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PIECE_MOTION } from "./motion";

export interface RingSlice {
  id: string;
  label: string;
  value: number;
  color: string;
  sublabel?: string;
}

interface RingBreakdownProps {
  slices: RingSlice[];
  centerTitle?: string;
  unitLabel?: string;
  reducedMotion?: boolean;
}

export const RingBreakdown: React.FC<RingBreakdownProps> = ({
  slices,
  centerTitle = "Total",
  unitLabel = "Qs",
  reducedMotion = false,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const total = useMemo(
    () => slices.reduce((acc, s) => acc + Math.max(0, s.value), 0),
    [slices]
  );

  const selectedSlice = useMemo(
    () => slices.find((s) => s.id === selectedId) ?? null,
    [slices, selectedId]
  );

  const displayValue = selectedSlice ? selectedSlice.value : total;
  const displayLabel = selectedSlice ? selectedSlice.label : centerTitle;
  const displayPercent =
    total > 0 && selectedSlice
      ? Math.round((selectedSlice.value / total) * 100)
      : total > 0
      ? 100
      : 0;

  // SVG Ring Geometry
  const size = 240;
  const strokeWidth = 28;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const computedArcs = useMemo(() => {
    if (total === 0) return [];
    let cumulative = 0;
    const gap = slices.filter((s) => s.value > 0).length > 1 ? 6 : 0;

    return slices
      .filter((s) => s.value > 0)
      .map((s) => {
        const fraction = s.value / total;
        const arcLen = Math.max(0, fraction * circumference - gap);
        const startOffset = -(cumulative * circumference) - gap / 2;
        cumulative += fraction;
        return {
          ...s,
          fraction,
          arcLen,
          startOffset,
        };
      });
  }, [slices, total, circumference]);

  return (
    <div className="flex flex-col items-center gap-6 w-full">
      <div className="relative flex items-center justify-center w-[240px] h-[240px]">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90 overflow-visible"
          role="img"
          aria-label="Test result breakdown ring chart"
        >
          {/* Base Track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-black/6 dark:text-white/8"
          />

          {/* Interactive Colored Slices */}
          {computedArcs.map((arc) => {
            const isSelected = selectedId === arc.id;
            const isDimmed = selectedId !== null && !isSelected;

            return (
              <motion.circle
                key={arc.id}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeLinecap="round"
                strokeDasharray={`${arc.arcLen} ${circumference}`}
                strokeDashoffset={arc.startOffset}
                initial={
                  reducedMotion
                    ? { opacity: 1 }
                    : { strokeDasharray: `0 ${circumference}`, opacity: 0.7 }
                }
                animate={{
                  strokeDasharray: `${arc.arcLen} ${circumference}`,
                  strokeWidth: isSelected ? strokeWidth + 6 : strokeWidth,
                  opacity: isDimmed ? 0.35 : 1,
                }}
                transition={PIECE_MOTION.calm}
                onClick={() =>
                  setSelectedId((prev) => (prev === arc.id ? null : arc.id))
                }
                className="cursor-pointer"
                style={{
                  filter: isSelected
                    ? `drop-shadow(0 6px 14px ${arc.color}55)`
                    : "none",
                }}
              />
            );
          })}
        </svg>

        {/* Central Liquid-Glass Readout Pill & Budding Percentage Badge */}
        <button
          type="button"
          onClick={() => setSelectedId(null)}
          className="absolute inset-0 m-auto w-[144px] h-[144px] rounded-full glass-panel-strong flex flex-col items-center justify-center text-center shadow-[0_8px_24px_rgba(0,0,0,0.08)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E8BFF]"
        >
          <span className="text-[11px] font-semibold tracking-wide text-[#141414]/60 dark:text-[#F4F3EF]/60 px-2 truncate max-w-full">
            {displayLabel}
          </span>
          <div className="mt-0.5 flex items-baseline gap-1">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={`${displayLabel}-${displayValue}`}
                initial={
                  reducedMotion ? { opacity: 0 } : { y: 8, opacity: 0 }
                }
                animate={{ y: 0, opacity: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { y: -8, opacity: 0 }}
                transition={PIECE_MOTION.responsive}
                className="font-mono-num text-3xl font-bold text-[#141414] dark:text-[#F4F3EF]"
              >
                {displayValue}
              </motion.span>
            </AnimatePresence>
            <span className="text-xs font-medium text-[#141414]/55 dark:text-[#F4F3EF]/55">
              {unitLabel}
            </span>
          </div>

          {/* Budding Percentage Pill */}
          <motion.div
            layout={!reducedMotion}
            transition={PIECE_MOTION.elastic}
            className="mt-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono-num font-bold text-white shadow-sm"
            style={{
              backgroundColor: selectedSlice?.color ?? "#2E8BFF",
            }}
          >
            {displayPercent}%
          </motion.div>
        </button>
      </div>

      {/* Interactive Legend Chips */}
      <div className="flex flex-wrap items-center justify-center gap-2 w-full">
        {slices.map((slice) => {
          const active = selectedId === slice.id;
          const pct =
            total > 0 ? Math.round((slice.value / total) * 100) : 0;
          return (
            <motion.button
              key={slice.id}
              type="button"
              onClick={() =>
                setSelectedId((prev) => (prev === slice.id ? null : slice.id))
              }
              whileTap={reducedMotion ? undefined : { scale: 0.96 }}
              transition={PIECE_MOTION.tight}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border whitespace-nowrap ${
                active
                  ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0B0C] border-transparent shadow-md"
                  : "glass-panel text-[#141414] dark:text-[#F4F3EF] hover:border-black/25 dark:hover:border-white/25"
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: slice.color }}
              />
              <span>{slice.label}</span>
              <span className="font-mono-num opacity-75">
                {slice.value} ({pct}%)
              </span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};
