import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Volume2, VolumeX } from "lucide-react";

interface NewYearVideoIntroProps {
  onDone: () => void;
  reducedMotion?: boolean;
}

const VIDEO_SRC = "/assets/new_year_2027_synced.mp4";
const ENTER_EASE = [0.16, 1, 0.3, 1] as const;
const EXIT_EASE = [0.4, 0, 0.2, 1] as const;

/**
 * Pure OLED #000000 New Year 2027 60fps video opener with GPU-composited
 * pre/post animations and synced digital wooden text audio.
 * Animates only transform & opacity with zero per-frame React re-renders.
 */
export const NewYearVideoIntro: React.FC<NewYearVideoIntroProps> = ({
  onDone,
  reducedMotion = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);
  const exitingRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);

  const [phase, setPhase] = useState<"pre" | "play" | "post">("pre");
  const [isMuted, setIsMuted] = useState(false);
  const [needsSoundPrompt, setNeedsSoundPrompt] = useState(false);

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
      reducedMotion ? 160 : 540
    );
  }, [finishImmediately, reducedMotion]);

  // Pre-animation entrance + resilient autoplay (unmuted first, muted fallback)
  useEffect(() => {
    const enterRaf = requestAnimationFrame(() => {
      if (!exitingRef.current) setPhase("play");
    });

    const video = videoRef.current;
    const startPlayback = async () => {
      if (!video || exitingRef.current) return;
      try {
        video.muted = false;
        await video.play();
        setIsMuted(false);
        setNeedsSoundPrompt(false);
      } catch {
        // Autoplay with sound blocked before user gesture: fall back cleanly to muted
        if (!video || exitingRef.current) return;
        try {
          video.muted = true;
          setIsMuted(true);
          setNeedsSoundPrompt(true);
          await video.play();
        } catch {
          triggerExit();
        }
      }
    };

    void startPlayback();

    safetyTimerRef.current = window.setTimeout(() => {
      triggerExit();
    }, 9000);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        triggerExit();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      cancelAnimationFrame(enterRaf);
      window.removeEventListener("keydown", onKeyDown);
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (safetyTimerRef.current !== null) window.clearTimeout(safetyTimerRef.current);
    };
  }, [triggerExit]);

  const handleToggleSound = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !isMuted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    setNeedsSoundPrompt(false);
    if (!nextMuted && video.paused) {
      try {
        await video.play();
      } catch {
        // ignore play errors
      }
    }
  }, [isMuted]);

  const isEntering = phase === "pre";
  const isExiting = phase === "post";

  return (
    <div
      className="fixed inset-0 z-[110] bg-[#000000] flex items-center justify-center overflow-hidden select-none"
      role="presentation"
      aria-label="New Year 2027 intro"
    >
      {/* Pure OLED black video stage — transform & opacity only for locked 60fps */}
      <motion.div
        initial={
          reducedMotion
            ? { opacity: 0 }
            : { opacity: 0, scale: 0.94, y: 18 }
        }
        animate={
          isEntering
            ? reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.94, y: 18 }
            : isExiting
            ? reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 1.055, y: -8 }
            : { opacity: 1, scale: 1, y: 0 }
        }
        transition={{
          duration: reducedMotion ? 0.16 : isExiting ? 0.52 : 0.58,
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
          muted={isMuted}
          onEnded={triggerExit}
          onError={triggerExit}
          className="w-full h-full object-contain max-w-full max-h-full pointer-events-none bg-[#000000] mix-blend-screen"
          style={{ transform: "translateZ(0)" }}
        />
      </motion.div>

      {/* Top-right minimal controls (Sound + Skip) */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: isExiting ? 0 : 1 }}
        transition={{ duration: 0.25, ease: ENTER_EASE }}
        className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20 flex items-center gap-2"
        style={{ willChange: "opacity" }}
      >
        <button
          type="button"
          onClick={() => void handleToggleSound()}
          aria-label={isMuted ? "Turn sound on" : "Mute sound"}
          className="min-h-[44px] px-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          {isMuted ? (
            <>
              <VolumeX className="w-4 h-4 shrink-0" />
              {needsSoundPrompt && <span className="whitespace-nowrap">Sound</span>}
            </>
          ) : (
            <Volume2 className="w-4 h-4 shrink-0" />
          )}
        </button>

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
