import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";

interface NewYearVideoIntroProps {
  onDone: () => void;
  reducedMotion?: boolean;
}

const VIDEO_SRC = "/assets/new_year_2027_synced.mp4";
const ENTER_EASE = [0.16, 1, 0.3, 1] as const;
const EXIT_EASE = [0.4, 0, 0.2, 1] as const;

/**
 * Pure OLED #000000 New Year 2027 60fps video opener.
 * - Uses hardware-friendly 1080x1920@60fps zero-B-frame MP4 with RGB(0,0,0) floor
 *   (no mix-blend-screen software compositing overhead).
 * - Waits until buffered (`canplay`) before starting playback so video & audio
 *   stay locked in sync from frame 0 with zero opening stutter.
 * - Sound stays permanently ON (silently unlocks on first gesture if blocked).
 * - Only Skip button shown in the top-right corner.
 */
export const NewYearVideoIntro: React.FC<NewYearVideoIntroProps> = ({
  onDone,
  reducedMotion = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);
  const exitingRef = useRef(false);
  const startedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);

  const [phase, setPhase] = useState<"pre" | "play" | "post">("pre");

  const finishImmediately = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    if (safetyTimerRef.current !== null) window.clearTimeout(safetyTimerRef.current);
    onDone();
  }, [onDone]);

  const triggerExit = useCallback(() => {
    if (exitingRef.current || completedRef.current) return;
    exitingRef.current = true;
    if (safetyTimerRef.current !== null) window.clearTimeout(safetyTimerRef.current);

    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
      } catch {
        // ignore pause errors
      }
    }

    setPhase("post");
    exitTimerRef.current = window.setTimeout(
      finishImmediately,
      reducedMotion ? 160 : 520
    );
  }, [finishImmediately, reducedMotion]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let removeUnlockListeners: (() => void) | null = null;
    let bufferFallbackTimer: number | null = null;

    const unlockSound = () => {
      if (exitingRef.current) return;
      video.muted = false;
      if (video.paused && startedRef.current) {
        void video.play().catch(() => {
          // ignore
        });
      }
      removeUnlockListeners?.();
    };

    const startPlayback = async () => {
      if (startedRef.current || exitingRef.current) return;
      startedRef.current = true;
      if (bufferFallbackTimer !== null) {
        window.clearTimeout(bufferFallbackTimer);
        bufferFallbackTimer = null;
      }

      // Reset to exact frame 0 before starting so audio & video clock match
      try {
        video.currentTime = 0;
      } catch {
        // ignore seek errors before metadata
      }

      requestAnimationFrame(() => {
        if (!exitingRef.current) setPhase("play");
      });

      try {
        video.muted = false;
        await video.play();
      } catch {
        if (exitingRef.current) return;
        const onInteract = () => unlockSound();
        window.addEventListener("pointerdown", onInteract, { once: true, passive: true });
        window.addEventListener("keydown", onInteract, { once: true });
        removeUnlockListeners = () => {
          window.removeEventListener("pointerdown", onInteract);
          window.removeEventListener("keydown", onInteract);
          removeUnlockListeners = null;
        };
        try {
          video.muted = true;
          await video.play();
        } catch {
          triggerExit();
        }
      }
    };

    const onReady = () => {
      void startPlayback();
    };

    if (video.readyState >= 3) {
      void startPlayback();
    } else {
      video.addEventListener("canplaythrough", onReady, { once: true });
      video.addEventListener("canplay", onReady, { once: true });
      // Never wait forever on a slow connection
      bufferFallbackTimer = window.setTimeout(onReady, 1200);
      try {
        video.load();
      } catch {
        // ignore
      }
    }

    safetyTimerRef.current = window.setTimeout(() => {
      triggerExit();
    }, 8500);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        triggerExit();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      video.removeEventListener("canplaythrough", onReady);
      video.removeEventListener("canplay", onReady);
      if (bufferFallbackTimer !== null) window.clearTimeout(bufferFallbackTimer);
      removeUnlockListeners?.();
      window.removeEventListener("keydown", onKeyDown);
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (safetyTimerRef.current !== null) window.clearTimeout(safetyTimerRef.current);
    };
  }, [triggerExit]);

  const isEntering = phase === "pre";
  const isExiting = phase === "post";

  return (
    <div
      className="fixed inset-0 z-[110] bg-[#000000] flex items-center justify-center overflow-hidden select-none"
      role="presentation"
      aria-label="New Year 2027 intro"
    >
      {/* Hardware-accelerated pure OLED #000000 video stage (no blend-mode overhead) */}
      <motion.div
        initial={
          reducedMotion
            ? { opacity: 0 }
            : { opacity: 0, scale: 0.95, y: 14 }
        }
        animate={
          isEntering
            ? reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.95, y: 14 }
            : isExiting
            ? reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 1.045, y: -6 }
            : { opacity: 1, scale: 1, y: 0 }
        }
        transition={{
          duration: reducedMotion ? 0.16 : isExiting ? 0.48 : 0.44,
          ease: isExiting ? EXIT_EASE : ENTER_EASE,
        }}
        className="relative w-full h-full flex items-center justify-center bg-[#000000]"
        style={{
          transform: "translateZ(0)",
          willChange: "transform, opacity",
        }}
      >
        <video
          ref={videoRef}
          src={VIDEO_SRC}
          playsInline
          preload="auto"
          onEnded={triggerExit}
          onError={triggerExit}
          className="w-full h-full object-contain max-w-full max-h-full pointer-events-none bg-[#000000]"
          style={{ transform: "translateZ(0)" }}
        />
      </motion.div>

      {/* Top-right Skip control only (sound permanently on) */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: isExiting ? 0 : 1 }}
        transition={{ duration: 0.25, ease: ENTER_EASE }}
        className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20"
        style={{ willChange: "opacity" }}
      >
        <button
          type="button"
          onClick={triggerExit}
          className="min-h-[44px] px-4 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white/90 hover:text-white text-xs font-semibold tracking-wide transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          Skip
        </button>
      </motion.div>
    </div>
  );
};
