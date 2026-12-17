import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";

interface IntroOverlayProps {
  onDone: () => void;
  reducedMotion?: boolean;
}

const SMOOTH_EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Ultra-smooth GPU-composited (#000000 OLED) Lockln(x) brand intro overlay.
 * Uses transform & opacity only so frames stay locked at 60/120fps.
 */
export const IntroOverlay: React.FC<IntroOverlayProps> = ({
  onDone,
  reducedMotion = false,
}) => {
  const [phase, setPhase] = useState<"ready" | "play" | "exit">(
    reducedMotion ? "play" : "ready"
  );

  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];

    const startTimeline = () => {
      if (cancelled) return;
      if (reducedMotion) {
        setPhase("play");
        timers.push(window.setTimeout(() => !cancelled && setPhase("exit"), 320));
        timers.push(window.setTimeout(() => !cancelled && onDone(), 620));
        return;
      }

      // Trigger GPU animations on the next frame for zero initial drop
      requestAnimationFrame(() => {
        if (!cancelled) setPhase("play");
      });

      // Cross-fade out smoothly once wordmark choreography settles
      timers.push(
        window.setTimeout(() => !cancelled && setPhase("exit"), 1550)
      );
      timers.push(
        window.setTimeout(() => !cancelled && onDone(), 2020)
      );
    };

    const fontPromise =
      typeof document !== "undefined" && document.fonts?.ready
        ? document.fonts.ready
        : Promise.resolve();

    let started = false;
    const triggerOnce = () => {
      if (started || cancelled) return;
      started = true;
      startTimeline();
    };

    const capTimer = window.setTimeout(triggerOnce, 240);
    timers.push(capTimer);
    Promise.resolve(fontPromise).then(() => {
      if (!cancelled) {
        window.clearTimeout(capTimer);
        triggerOnce();
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onDone();
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("keydown", onKey);
    };
  }, [onDone, reducedMotion]);

  const active = phase === "play" || phase === "exit";
  const exiting = phase === "exit";

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{
        opacity: exiting ? 0 : 1,
        scale: exiting && !reducedMotion ? 1.025 : 1,
      }}
      transition={{ duration: 0.45, ease: SMOOTH_EASE }}
      className="fixed inset-0 z-[100] bg-[#000000] flex flex-col items-center justify-center px-6 select-none overflow-hidden"
      style={{ willChange: "opacity, transform" }}
      role="presentation"
    >
      {/* Subtle GPU-composited radial aura behind wordmark */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0, scale: 0.72 }}
        animate={
          active
            ? { opacity: exiting ? 0 : 0.42, scale: 1 }
            : { opacity: 0, scale: 0.72 }
        }
        transition={{ duration: 0.9, delay: reducedMotion ? 0 : 0.25, ease: SMOOTH_EASE }}
        className="pointer-events-none absolute w-72 h-72 sm:w-96 sm:h-96 rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(30,120,255,0.22) 0%, rgba(30,120,255,0.04) 48%, rgba(0,0,0,0) 75%)",
          willChange: "transform, opacity",
        }}
      />

      <div
        className="relative inline-flex items-baseline justify-center whitespace-nowrap"
        style={{ fontSize: "clamp(2.3rem, 9vw, 4.7rem)" }}
        aria-label="Lockln(x)"
      >
        {/* "Lock" — Poppins ExtraBold White */}
        <motion.span
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, x: -20 }}
          animate={active ? { opacity: 1, x: 0 } : { opacity: 0, x: -20 }}
          transition={{
            duration: 0.62,
            delay: reducedMotion ? 0 : 0.34,
            ease: SMOOTH_EASE,
          }}
          style={{
            fontFamily: "'Poppins', 'Plus Jakarta Sans', sans-serif",
            fontWeight: 800,
            letterSpacing: "-0.03em",
            willChange: "transform, opacity",
          }}
          className="text-white"
        >
          Lock
        </motion.span>

        {/* "ln" — Handwritten Script White */}
        <motion.span
          initial={
            reducedMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.92 }
          }
          animate={
            active ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 12, scale: 0.92 }
          }
          transition={{
            duration: 0.56,
            delay: reducedMotion ? 0 : 0.18,
            ease: SMOOTH_EASE,
          }}
          style={{
            fontFamily: "'Brittany Signature', 'Allura', 'Alex Brush', cursive",
            fontWeight: 700,
            fontSize: "1.22em",
            lineHeight: 1,
            willChange: "transform, opacity",
          }}
          className="text-white ml-[0.04em]"
        >
          ln
        </motion.span>

        {/* "(x)" — Georgia Bold Italic #1E78FF */}
        <motion.span
          initial={
            reducedMotion
              ? { opacity: 1 }
              : { opacity: 0, scale: 0.72, rotate: -6 }
          }
          animate={
            active
              ? {
                  opacity: 1,
                  scale: 1,
                  rotate: 0,
                  textShadow: "0 0 22px rgba(30, 120, 255, 0.72)",
                }
              : { opacity: 0, scale: 0.72, rotate: -6 }
          }
          transition={{
            duration: 0.55,
            delay: reducedMotion ? 0 : 0.04,
            ease: SMOOTH_EASE,
          }}
          style={{
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontStyle: "italic",
            fontWeight: 700,
            fontSize: "0.64em",
            color: "#1E78FF",
            lineHeight: 1,
            willChange: "transform, opacity",
          }}
          className="ml-[0.06em]"
        >
          (x)
        </motion.span>
      </div>

      <motion.button
        type="button"
        onClick={onDone}
        initial={{ opacity: 0 }}
        animate={{ opacity: active && !exiting ? 1 : 0 }}
        transition={{ duration: 0.35, delay: reducedMotion ? 0 : 0.3 }}
        className="mt-10 px-4 py-1.5 rounded-full text-[11px] font-semibold tracking-wider uppercase text-white/45 hover:text-white/85 border border-white/10 hover:border-white/25 transition-colors cursor-pointer"
      >
        Skip
      </motion.button>
    </motion.div>
  );
};
