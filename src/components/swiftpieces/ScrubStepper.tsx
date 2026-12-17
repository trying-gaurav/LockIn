import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus } from "lucide-react";
import { PIECE_MOTION, rubberBand } from "./motion";

interface ScrubStepperProps {
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  presets?: number[];
  reducedMotion?: boolean;
}

export const ScrubStepper: React.FC<ScrubStepperProps> = ({
  value,
  onChange,
  min = 1,
  max = 180,
  step = 1,
  unit = "min",
  presets = [15, 30, 60, 120, 180],
  reducedMotion = false,
}) => {
  const [direction, setDirection] = useState<1 | -1>(1);
  const [knockX, setKnockX] = useState(0);
  const [pullX, setPullX] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [rulerShift, setRulerShift] = useState(0);
  const [pressedBtn, setPressedBtn] = useState<"minus" | "plus" | null>(null);

  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);
  const latestValueRef = useRef(value);
  latestValueRef.current = value;

  const dragRef = useRef<{
    anchorX: number;
    lastX: number;
    lastT: number;
  } | null>(null);

  const triggerKnock = (dir: -1 | 1) => {
    setKnockX(dir * 5);
    window.setTimeout(() => setKnockX(0), 180);
  };

  const adjustValue = (delta: number): boolean => {
    const cur = latestValueRef.current;
    const next = Math.min(max, Math.max(min, cur + delta));
    if (next === cur) {
      triggerKnock(delta < 0 ? -1 : 1);
      return false;
    }
    setDirection(delta > 0 ? 1 : -1);
    onChange(next);
    return true;
  };

  const cancelHold = () => {
    setPressedBtn(null);
    if (holdTimeoutRef.current) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => cancelHold();
  }, []);

  const beginHold = (btn: "minus" | "plus", delta: number) => {
    setPressedBtn(btn);
    const moved = adjustValue(delta);
    if (!moved) return;

    const startTime = Date.now();
    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        const elapsed = Date.now() - startTime;
        const speedStep = elapsed > 2200 ? delta * 5 : elapsed > 1100 ? delta * 2 : delta;
        const ok = adjustValue(speedStep);
        if (!ok) cancelHold();
      }, 85);
    }, 380);
  };

  // SwiftPieces ScrubStepper horizontal scrub gesture with ruler ticks & rubberBand bounds
  const handleScrubDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      anchorX: e.clientX,
      lastX: e.clientX,
      lastT: performance.now(),
    };
    setIsScrubbing(true);
  };

  const handleScrubMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const now = performance.now();
    const dt = Math.max(8, now - dragRef.current.lastT);
    const vx = ((e.clientX - dragRef.current.lastX) / dt) * 1000;
    const gain = 1 + Math.min(Math.abs(vx) / 700, 2.5);
    const pointsPerStep = 14;

    const dxFromAnchor = e.clientX - dragRef.current.anchorX;
    const steps = Math.trunc((dxFromAnchor * gain) / pointsPerStep);

    let current = latestValueRef.current;
    if (steps !== 0) {
      const next = Math.min(max, Math.max(min, current + steps * step));
      const moved = next - current;
      if (moved !== 0) {
        setDirection(moved > 0 ? 1 : -1);
        onChange(next);
        current = next;
        dragRef.current.anchorX += (moved / step) * (pointsPerStep / gain);
      }
    }

    const rest = e.clientX - dragRef.current.anchorX;
    const past =
      (rest > 0 && current >= max) || (rest < 0 && current <= min)
        ? Math.max(-pointsPerStep, Math.min(pointsPerStep, rest))
        : 0;

    setPullX(reducedMotion ? 0 : rubberBand(past, 8));
    if (past === 0) {
      setRulerShift((prev) => prev + (e.clientX - dragRef.current!.lastX) * gain);
    }

    dragRef.current.lastX = e.clientX;
    dragRef.current.lastT = now;
  };

  const handleScrubUp = () => {
    dragRef.current = null;
    setIsScrubbing(false);
    setPullX(0);
  };

  const canMinus = value > min;
  const canPlus = value < max;

  // 7 tick marks rendered along the bottom of the numeral pill during scrub
  const tickOffsets = [-42, -35, -28, -21, -14, -7, 0, 7, 14, 21, 28, 35, 42];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* SwiftPieces Liquid-Joined Trio (gap: 4px = PieceLiquid.joined) */}
        <div className="inline-flex items-center gap-1 h-[52px]">
          {/* Minus Slot — preserves fixed width while button buds/melts into the pill at min */}
          <div className="relative w-[52px] h-[52px] flex items-center justify-center">
            <AnimatePresence>
              {canMinus && (
                <motion.button
                  key="minus-bud"
                  type="button"
                  aria-label={`Decrease minutes by ${step}`}
                  onPointerDown={() => beginHold("minus", -step)}
                  onPointerUp={cancelHold}
                  onPointerLeave={cancelHold}
                  onPointerCancel={cancelHold}
                  initial={
                    reducedMotion
                      ? { opacity: 0 }
                      : { x: 26, scale: 0.72, opacity: 0 }
                  }
                  animate={{
                    x: 0,
                    scale: pressedBtn === "minus" && !reducedMotion ? 0.9 : 1,
                    opacity: 1,
                  }}
                  exit={
                    reducedMotion
                      ? { opacity: 0 }
                      : { x: 26, scale: 0.72, opacity: 0 }
                  }
                  transition={
                    pressedBtn === "minus"
                      ? PIECE_MOTION.tight
                      : PIECE_MOTION.liquidSplit
                  }
                  className="w-[52px] h-[52px] rounded-full bg-[#FF2A1F] text-[#141414] flex items-center justify-center shadow-[0_8px_20px_rgba(255,42,31,0.3)] border border-white/35 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E8BFF]"
                >
                  <Minus className="w-4 h-4 stroke-[2.6]" />
                </motion.button>
              )}
            </AnimatePresence>
          </div>

          {/* Center Numeral Pill (zIndex 10 so buds slip underneath when melting) */}
          <motion.div
            onPointerDown={handleScrubDown}
            onPointerMove={handleScrubMove}
            onPointerUp={handleScrubUp}
            onPointerCancel={handleScrubUp}
            animate={{
              x: knockX + pullX,
              scale: isScrubbing && !reducedMotion ? 1.04 : 1,
            }}
            transition={
              isScrubbing ? { duration: 0.04 } : PIECE_MOTION.elastic
            }
            title="Drag horizontally to scrub minutes"
            className="relative z-10 h-[52px] min-w-[104px] px-5 rounded-full glass-panel-strong flex items-center justify-center gap-1.5 cursor-ew-resize select-none overflow-hidden shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
          >
            <div className="relative h-7 min-w-[3ch] overflow-hidden flex items-center justify-center">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={value}
                  initial={
                    reducedMotion
                      ? { opacity: 0 }
                      : { y: direction * 18, opacity: 0, filter: "blur(2px)" }
                  }
                  animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                  exit={
                    reducedMotion
                      ? { opacity: 0 }
                      : { y: direction * -18, opacity: 0, filter: "blur(2px)" }
                  }
                  transition={PIECE_MOTION.responsive}
                  className="font-mono-num text-[22px] font-bold text-[#141414] dark:text-[#F4F3EF]"
                >
                  {value}
                </motion.span>
              </AnimatePresence>
            </div>
            <span className="text-xs font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
              {unit}
            </span>

            {/* Bottom Ruler Ticks (revealed while scrubbing) */}
            <motion.div
              animate={{ opacity: isScrubbing ? 1 : 0 }}
              transition={PIECE_MOTION.tight}
              className="pointer-events-none absolute inset-x-3 bottom-1 h-2 flex items-end justify-center overflow-hidden"
              style={{
                maskImage:
                  "linear-gradient(to right, transparent, black 20%, black 80%, transparent)",
              }}
            >
              {tickOffsets.map((baseX, idx) => {
                const shift = ((rulerShift % 14) + 14) % 14;
                const tall = idx % 2 === 0;
                return (
                  <span
                    key={baseX}
                    style={{
                      transform: `translateX(${baseX + shift - 7}px)`,
                      height: tall ? 7 : 4,
                    }}
                    className="absolute bottom-0 w-[1.5px] rounded-full bg-[#141414]/40 dark:bg-[#F4F3EF]/40"
                  />
                );
              })}
            </motion.div>
          </motion.div>

          {/* Plus Slot — preserves fixed width while button buds/melts into the pill at max */}
          <div className="relative w-[52px] h-[52px] flex items-center justify-center">
            <AnimatePresence>
              {canPlus && (
                <motion.button
                  key="plus-bud"
                  type="button"
                  aria-label={`Increase minutes by ${step}`}
                  onPointerDown={() => beginHold("plus", step)}
                  onPointerUp={cancelHold}
                  onPointerLeave={cancelHold}
                  onPointerCancel={cancelHold}
                  initial={
                    reducedMotion
                      ? { opacity: 0 }
                      : { x: -26, scale: 0.72, opacity: 0 }
                  }
                  animate={{
                    x: 0,
                    scale: pressedBtn === "plus" && !reducedMotion ? 0.9 : 1,
                    opacity: 1,
                  }}
                  exit={
                    reducedMotion
                      ? { opacity: 0 }
                      : { x: -26, scale: 0.72, opacity: 0 }
                  }
                  transition={
                    pressedBtn === "plus"
                      ? PIECE_MOTION.tight
                      : PIECE_MOTION.liquidSplit
                  }
                  className="w-[52px] h-[52px] rounded-full bg-[#FF2A1F] text-[#141414] flex items-center justify-center shadow-[0_8px_20px_rgba(255,42,31,0.3)] border border-white/35 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E8BFF]"
                >
                  <Plus className="w-4 h-4 stroke-[2.6]" />
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="text-left sm:text-right">
          <div className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65">
            {min}–{max} Minutes
          </div>
          <div className="text-[11px] text-[#141414]/45 dark:text-[#F4F3EF]/45">
            Hold +/− or drag pill horizontally
          </div>
        </div>
      </div>

      {/* Quick Minute Presets */}
      <div className="flex flex-wrap items-center gap-2">
        {presets.map((preset) => {
          const active = value === preset;
          return (
            <motion.button
              key={preset}
              type="button"
              onClick={() => {
                setDirection(preset >= value ? 1 : -1);
                onChange(preset);
              }}
              whileTap={reducedMotion ? undefined : { scale: 0.95 }}
              transition={PIECE_MOTION.tight}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? "bg-[#141414] text-white dark:bg-[#F4F3EF] dark:text-[#0B0B0C]"
                  : "bg-[#141414]/6 dark:bg-white/8 text-[#141414]/75 dark:text-[#F4F3EF]/75 hover:bg-[#141414]/12 dark:hover:bg-white/14"
              }`}
            >
              {preset}m
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};
