import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { PIECE_MOTION } from "./motion";

interface RangeSliderProps {
  value: [number, number];
  min: number;
  max: number;
  step?: number;
  minimumDistance?: number;
  format?: (val: number) => string;
  label?: string;
  onChange: (next: [number, number]) => void;
  accentColor?: string;
  reducedMotion?: boolean;
}

export const RangeSlider: React.FC<RangeSliderProps> = ({
  value,
  min,
  max,
  step = 1,
  minimumDistance = 0,
  format = (v) => String(Math.round(v)),
  label,
  onChange,
  accentColor = "#2E8BFF",
  reducedMotion = false,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeThumb, setActiveThumb] = useState<"lower" | "upper" | null>(null);
  const [trackWidth, setTrackWidth] = useState(0);

  const safeSpan = Math.max(1e-6, max - min);
  const clampedMinDist = Math.min(Math.max(0, minimumDistance), safeSpan);

  const lower = Math.min(Math.max(value[0], min), max);
  const upper = Math.min(Math.max(value[1], lower), max);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => setTrackWidth(el.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const snapValue = useCallback(
    (raw: number) => {
      const clamped = Math.min(Math.max(raw, min), max);
      if (step <= 0) return clamped;
      const snapped = min + Math.round((clamped - min) / step) * step;
      return Math.min(Math.max(Number(snapped.toFixed(4)), min), max);
    },
    [min, max, step]
  );

  const fracLower = (lower - min) / safeSpan;
  const fracUpper = (upper - min) / safeSpan;

  // Determine whether the floating readout chips should merge into one liquid range chip
  const lowerPx = fracLower * Math.max(trackWidth, 1);
  const upperPx = fracUpper * Math.max(trackWidth, 1);
  const chipsMerged = trackWidth > 0 && upperPx - lowerPx < 74;
  const midFrac = (fracLower + fracUpper) / 2;

  const updateFromClientX = useCallback(
    (clientX: number, thumb: "lower" | "upper") => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const frac = Math.min(
        Math.max((clientX - rect.left) / Math.max(rect.width, 1), 0),
        1
      );
      const targetVal = snapValue(min + frac * safeSpan);
      if (thumb === "lower") {
        const nextLower = Math.min(targetVal, upper - clampedMinDist);
        onChange([Math.max(min, nextLower), upper]);
      } else {
        const nextUpper = Math.max(targetVal, lower + clampedMinDist);
        onChange([lower, Math.min(max, nextUpper)]);
      }
    },
    [min, max, safeSpan, lower, upper, clampedMinDist, snapValue, onChange]
  );

  useEffect(() => {
    if (!activeThumb) return;
    const onMove = (e: PointerEvent) => updateFromClientX(e.clientX, activeThumb);
    const onUp = () => setActiveThumb(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [activeThumb, updateFromClientX]);

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const clickFrac = Math.min(
      Math.max((e.clientX - rect.left) / Math.max(rect.width, 1), 0),
      1
    );
    const distToLower = Math.abs(clickFrac - fracLower);
    const distToUpper = Math.abs(clickFrac - fracUpper);
    const chosen: "lower" | "upper" =
      distToLower <= distToUpper ? "lower" : "upper";
    setActiveThumb(chosen);
    updateFromClientX(e.clientX, chosen);
  };

  const lowerText = format(lower);
  const upperText = format(upper);
  const chipStyle = useMemo(
    () => ({
      borderColor: activeThumb ? accentColor : undefined,
    }),
    [activeThumb, accentColor]
  );

  return (
    <div className="w-full select-none">
      {label && (
        <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#141414]/65 dark:text-[#F4F3EF]/65">
          <span>{label}</span>
          <span className="font-mono-num text-[#141414] dark:text-[#F4F3EF] font-semibold">
            {lowerText} – {upperText}
          </span>
        </div>
      )}

      {/* Floating Glass Readout Chips above Thumbs */}
      <div className="relative h-8 mb-1.5">
        {chipsMerged ? (
          <motion.div
            layout
            transition={reducedMotion ? { duration: 0.1 } : PIECE_MOTION.tight}
            style={{
              left: `${Math.min(Math.max(midFrac * 100, 12), 88)}%`,
              transform: "translateX(-50%)",
              ...(activeThumb
                ? { backgroundColor: accentColor, color: "#FFFFFF" }
                : {}),
            }}
            className={`absolute top-0 px-2.5 py-1 rounded-full text-[11px] font-mono-num font-semibold whitespace-nowrap shadow-sm transition-colors ${
              activeThumb
                ? "text-white"
                : "glass-panel-strong text-[#141414] dark:text-[#F4F3EF]"
            }`}
          >
            {lowerText} – {upperText}
          </motion.div>
        ) : (
          <>
            <motion.div
              transition={reducedMotion ? { duration: 0.1 } : PIECE_MOTION.tight}
              style={{
                left: `${Math.min(Math.max(fracLower * 100, 6), 90)}%`,
                transform: "translateX(-50%)",
                ...(activeThumb === "lower"
                  ? { backgroundColor: accentColor, color: "#FFFFFF" }
                  : {}),
              }}
              className={`absolute top-0 px-2.5 py-1 rounded-full text-[11px] font-mono-num font-semibold whitespace-nowrap shadow-sm transition-colors ${
                activeThumb === "lower"
                  ? "text-white"
                  : "glass-panel-strong text-[#141414] dark:text-[#F4F3EF]"
              }`}
            >
              {lowerText}
            </motion.div>
            <motion.div
              transition={reducedMotion ? { duration: 0.1 } : PIECE_MOTION.tight}
              style={{
                left: `${Math.min(Math.max(fracUpper * 100, 10), 94)}%`,
                transform: "translateX(-50%)",
                ...(activeThumb === "upper"
                  ? { backgroundColor: accentColor, color: "#FFFFFF" }
                  : {}),
              }}
              className={`absolute top-0 px-2.5 py-1 rounded-full text-[11px] font-mono-num font-semibold whitespace-nowrap shadow-sm transition-colors ${
                activeThumb === "upper"
                  ? "text-white"
                  : "glass-panel-strong text-[#141414] dark:text-[#F4F3EF]"
              }`}
            >
              {upperText}
            </motion.div>
          </>
        )}
      </div>

      {/* Track + Active Span + Dual Glass Thumbs */}
      <div
        ref={trackRef}
        onPointerDown={handleTrackPointerDown}
        className="relative h-10 flex items-center cursor-pointer touch-none"
      >
        <div className="w-full h-2 rounded-full bg-black/10 dark:bg-white/12 overflow-hidden relative">
          <div
            className="absolute top-0 bottom-0 rounded-full transition-[left,right] duration-75"
            style={{
              left: `${fracLower * 100}%`,
              right: `${(1 - fracUpper) * 100}%`,
              backgroundColor: accentColor,
            }}
          />
        </div>

        {/* Lower Thumb */}
        <button
          type="button"
          role="slider"
          aria-label="Minimum value"
          aria-valuemin={min}
          aria-valuemax={upper - clampedMinDist}
          aria-valuenow={lower}
          onPointerDown={(e) => {
            e.stopPropagation();
            setActiveThumb("lower");
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
              e.preventDefault();
              onChange([Math.max(min, snapValue(lower - step)), upper]);
            } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
              e.preventDefault();
              onChange([
                Math.min(upper - clampedMinDist, snapValue(lower + step)),
                upper,
              ]);
            }
          }}
          style={{
            left: `${fracLower * 100}%`,
            ...chipStyle,
          }}
          className={`absolute -translate-x-1/2 w-6 h-6 rounded-full glass-panel-strong border-2 shadow-md flex items-center justify-center cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E8BFF] transition-transform ${
            activeThumb === "lower" ? "scale-115 z-20" : "z-10"
          }`}
        />

        {/* Upper Thumb */}
        <button
          type="button"
          role="slider"
          aria-label="Maximum value"
          aria-valuemin={lower + clampedMinDist}
          aria-valuemax={max}
          aria-valuenow={upper}
          onPointerDown={(e) => {
            e.stopPropagation();
            setActiveThumb("upper");
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
              e.preventDefault();
              onChange([
                lower,
                Math.max(lower + clampedMinDist, snapValue(upper - step)),
              ]);
            } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
              e.preventDefault();
              onChange([lower, Math.min(max, snapValue(upper + step))]);
            }
          }}
          style={{
            left: `${fracUpper * 100}%`,
            ...chipStyle,
          }}
          className={`absolute -translate-x-1/2 w-6 h-6 rounded-full glass-panel-strong border-2 shadow-md flex items-center justify-center cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E8BFF] transition-transform ${
            activeThumb === "upper" ? "scale-115 z-20" : "z-10"
          }`}
        />
      </div>
    </div>
  );
};
