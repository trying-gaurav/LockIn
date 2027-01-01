import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";

interface NewYearVideoIntroProps {
  onDone: () => void;
  reducedMotion?: boolean;
}

const MOBILE_VIDEO_SRC = "/assets/new_year_2027_mobile.mp4";
const DESKTOP_VIDEO_SRC = "/assets/new_year_2027_desktop.mp4";
const ENTER_EASE = [0.16, 1, 0.3, 1] as const;
const EXIT_EASE = [0.4, 0, 0.2, 1] as const;

/**
 * Pure OLED #000000 New Year 2027 60fps video opener with full firework +
 * synced digital wooden text audio.
 * - Automatically serves lightweight 540x960@60fps (~800 KB) on mobile and
 *   crisp 720x1280@60fps (~1.2 MB) on desktop (zero B-frames, faststart).
 * - Starts only after buffered (`canplay`) so audio & video never drift.
 * - Sound stays permanently ON (silently unlocks on first tap/click/key if
 *   a browser blocks unmuted autoplay before interaction).
 * - Only the Skip button is shown in the top-right corner.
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

  const videoSrc = useMemo(() => {
    if (typeof window === "undefined") return DESKTOP_VIDEO_SRC;
    return window.innerWidth < 768 ? MOBILE_VIDEO_SRC : DESKTOP_VIDEO_SRC;
  }, []);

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
      reducedMotion ? 160 : 480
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
      video.volume = 1;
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

      requestAnimationFrame(() => {
        if (!exitingRef.current) setPhase("play");
      });

      try {
        video.muted = false;
        video.volume = 1;
        await video.play();
      } catch {
        if (exitingRef.current) return;
        const onInteract = () => unlockSound();
        window.addEventListener("pointerdown", onInteract, { once: true, passive: true });
        window.addEventListener("touchstart", onInteract, { once: true, passive: true });
        window.addEventListener("click", onInteract, { once: true });
        window.addEventListener("keydown", onInteract, { once: true });
        removeUnlockListeners = () => {
          window.removeEventListener("pointerdown", onInteract);
          window.removeEventListener("touchstart", onInteract);
          window.removeEventListener("click", onInteract);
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
      bufferFallbackTimer = window.setTimeout(onReady, 1400);
    }

    safetyTimerRef.current = window.setTimeout(() => {
      triggerExit();
    }, 8000);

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
      {/* Pure OLED #000000 hardware-plane video stage (transform & opacity only) */}
      <motion.div
        initial={
          reducedMotion
            ? { opacity: 0 }
            : { opacity: 0, scale: 0.96, y: 12 }
        }
        animate={
          isEntering
            ? reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.96, y: 12 }
            : isExiting
            ? reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 1.04, y: -6 }
            : { opacity: 1, scale: 1, y: 0 }
        }
        transition={{
          duration: reducedMotion ? 0.16 : isExiting ? 0.44 : 0.4,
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
          src={videoSrc}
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
