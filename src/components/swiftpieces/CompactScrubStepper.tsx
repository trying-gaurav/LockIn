import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus } from "lucide-react";
import { PIECE_MOTION, rubberBand } from "./motion";

interface CompactScrubStepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
  reducedMotion?: boolean;
}

/**
 * Web translation of SwiftPieces ScrubStepper sized for H / M / S clock dials:
 * liquid bud/melt +/- buttons at bounds, press-down sink, horizontal scrub ruler,
 * rubberBand edge pull, and side-to-side knock shake at bounds.
 */
export const CompactScrubStepper: React.FC<CompactScrubStepperProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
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
  const knockTimerRef = useRef<number | null>(null);
  const latestValueRef = useRef(value);
  latestValueRef.current = value;

  const dragRef = useRef<{
    anchorX: number;
    lastX: number;
    lastT: number;
  } | null>(null);

  const triggerKnock = (dir: -1 | 1) => {
    setKnockX(dir * 5);
    if (knockTimerRef.current) window.clearTimeout(knockTimerRef.current);
    knockTimerRef.current = window.setTimeout(() => setKnockX(0), 180);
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
    return () => {
      cancelHold();
      if (knockTimerRef.current) window.clearTimeout(knockTimerRef.current);
    };
  }, []);

  const beginHold = (btn: "minus" | "plus", delta: number) => {
    setPressedBtn(btn);
    const moved = adjustValue(delta);
    if (!moved) return;

    const startTime = Date.now();
    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        const elapsed = Date.now() - startTime;
        const speedStep = elapsed > 1800 ? delta * 3 : delta;
        const ok = adjustValue(speedStep);
        if (!ok) cancelHold();
      }, 95);
    }, 360);
  };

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
    const gain = 1 + Math.min(Math.abs(vx) / 700, 2);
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

    setPullX(reducedMotion ? 0 : rubberBand(past, 7));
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
  const tickOffsets = [-28, -21, -14, -7, 0, 7, 14, 21, 28];

  return (
    <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/6 dark:border-white/8 p-3 flex flex-col items-center gap-2.5">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#141414]/60 dark:text-[#F4F3EF]/60">
        {label}
      </span>

      <div className="inline-flex items-center gap-1 h-10">
        {/* Minus fixed-width slot with liquid bud/melt */}
        <div className="relative w-8 h-8 flex items-center justify-center shrink-0">
          <AnimatePresence>
            {canMinus && (
              <motion.button
                key="minus-bud"
                type="button"
                aria-label={`Decrease ${label}`}
                onPointerDown={() => beginHold("minus", -step)}
                onPointerUp={cancelHold}
                onPointerLeave={cancelHold}
                onPointerCancel={cancelHold}
                initial={
                  reducedMotion
                    ? { opacity: 0 }
                    : { x: 14, scale: 0.7, opacity: 0, filter: "blur(3px)" }
                }
                animate={{
                  x: 0,
                  scale: pressedBtn === "minus" && !reducedMotion ? 0.91 : 1,
                  opacity: 1,
                  filter: "blur(0px)",
                }}
                exit={
                  reducedMotion
                    ? { opacity: 0 }
                    : { x: 14, scale: 0.7, opacity: 0, filter: "blur(3px)" }
                }
                transition={
                  pressedBtn === "minus"
                    ? PIECE_MOTION.tight
                    : PIECE_MOTION.liquidSplit
                }
                className="w-8 h-8 rounded-full glass-panel flex items-center justify-center text-[#141414] dark:text-[#F4F3EF] hover:border-[#DC4A4A]/65 cursor-pointer touch-manipulation"
              >
                <Minus className="w-3.5 h-3.5 stroke-[2.4]" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        {/* Center scrubbable numeral pill */}
        <motion.div
          onPointerDown={handleScrubDown}
          onPointerMove={handleScrubMove}
          onPointerUp={handleScrubUp}
          onPointerCancel={handleScrubUp}
          style={{ touchAction: "pan-y" }}
          animate={{
            x: knockX + pullX,
            scale: isScrubbing && !reducedMotion ? 1.04 : 1,
          }}
          transition={isScrubbing ? { duration: 0.04 } : PIECE_MOTION.elastic}
          title={`Drag horizontally to scrub ${label.toLowerCase()}`}
          className="relative z-10 h-10 min-w-[60px] px-3 rounded-full bg-[#DC4A4A]/14 dark:bg-[#DC4A4A]/18 border border-[#DC4A4A]/45 dark:border-[#E05252]/45 flex items-center justify-center cursor-ew-resize select-none overflow-hidden shadow-sm"
        >
          <div className="relative h-6 min-w-[2.4ch] overflow-hidden flex items-center justify-center">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={value}
                initial={
                  reducedMotion
                    ? { opacity: 0 }
                    : { y: direction * 14, opacity: 0, filter: "blur(2px)" }
                }
                animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                exit={
                  reducedMotion
                    ? { opacity: 0 }
                    : { y: direction * -14, opacity: 0, filter: "blur(2px)" }
                }
                transition={PIECE_MOTION.responsive}
                className="font-mono-num text-lg font-bold text-[#C23636] dark:text-[#F07171]"
              >
                {String(value).padStart(2, "0")}
              </motion.span>
            </AnimatePresence>
          </div>

          <motion.div
            animate={{ opacity: isScrubbing ? 1 : 0 }}
            transition={PIECE_MOTION.tight}
            className="pointer-events-none absolute inset-x-2 bottom-0.5 h-1.5 flex items-end justify-center overflow-hidden"
          >
            {tickOffsets.map((baseX, idx) => {
              const shift = ((rulerShift % 14) + 14) % 14;
              return (
                <span
                  key={baseX}
                  style={{
                    transform: `translateX(${baseX + shift - 7}px)`,
                    height: idx % 2 === 0 ? 5 : 3,
                  }}
                  className="absolute bottom-0 w-[1.5px] rounded-full bg-[#DC4A4A]/75"
                />
              );
            })}
          </motion.div>
        </motion.div>

        {/* Plus fixed-width slot with liquid bud/melt */}
        <div className="relative w-8 h-8 flex items-center justify-center shrink-0">
          <AnimatePresence>
            {canPlus && (
              <motion.button
                key="plus-bud"
                type="button"
                aria-label={`Increase ${label}`}
                onPointerDown={() => beginHold("plus", step)}
                onPointerUp={cancelHold}
                onPointerLeave={cancelHold}
                onPointerCancel={cancelHold}
                initial={
                  reducedMotion
                    ? { opacity: 0 }
                    : { x: -14, scale: 0.7, opacity: 0, filter: "blur(3px)" }
                }
                animate={{
                  x: 0,
                  scale: pressedBtn === "plus" && !reducedMotion ? 0.91 : 1,
                  opacity: 1,
                  filter: "blur(0px)",
                }}
                exit={
                  reducedMotion
                    ? { opacity: 0 }
                    : { x: -14, scale: 0.7, opacity: 0, filter: "blur(3px)" }
                }
                transition={
                  pressedBtn === "plus"
                    ? PIECE_MOTION.tight
                    : PIECE_MOTION.liquidSplit
                }
                className="w-8 h-8 rounded-full glass-panel flex items-center justify-center text-[#141414] dark:text-[#F4F3EF] hover:border-[#DC4A4A]/65 cursor-pointer touch-manipulation"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.4]" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>

      <span className="text-[10px] text-[#141414]/45 dark:text-[#F4F3EF]/45">
        Drag or hold +/−
      </span>
    </div>
  );
};
