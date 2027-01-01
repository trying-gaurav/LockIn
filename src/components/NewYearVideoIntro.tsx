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
 * Full-screen OLED New Year 2027 video opener with smooth GPU-composited
 * pre-animation (entrance glide + spark aura) and post-animation (scale-fade
 * into pure #000000 black for a seamless handoff to IntroOverlay & popup note).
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
  const [progress, setProgress] = useState(0);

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
      reducedMotion ? 180 : 620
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
        // Autoplay with sound blocked before user gesture: fall back silently to muted
        if (!video || exitingRef.current) return;
        try {
          video.muted = true;
          setIsMuted(true);
          setNeedsSoundPrompt(true);
          await video.play();
        } catch {
          // If media playback itself is blocked/unavailable, don't trap the user
          triggerExit();
        }
      }
    };

    void startPlayback();

    // Generous safety cap so a stalled network never traps the visitor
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

  const handleTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.duration || !Number.isFinite(video.duration)) return;
    setProgress(Math.min(1, Math.max(0, video.currentTime / video.duration)));
  }, []);

  const isEntering = phase === "pre";
  const isExiting = phase === "post";

  return (
    <div
      className="fixed inset-0 z-[110] bg-[#000000] flex items-center justify-center overflow-hidden select-none"
      role="presentation"
      aria-label="New Year 2027 intro"
    >
      {/* Pre/Post ambient spark aura matching the gold & cyan fireworks inside the video */}
      <motion.div
        aria-hidden="true"
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.68 }}
        animate={
          isEntering
            ? { opacity: 0, scale: reducedMotion ? 1 : 0.68 }
            : isExiting
            ? { opacity: 0, scale: reducedMotion ? 1 : 1.18 }
            : { opacity: 0.5, scale: 1 }
        }
        transition={{
          duration: reducedMotion ? 0.16 : isExiting ? 0.58 : 0.85,
          ease: isExiting ? EXIT_EASE : ENTER_EASE,
        }}
        className="pointer-events-none absolute w-[min(92vw,520px)] h-[min(92vh,820px)] rounded-full"
        style={{
          background:
            "radial-gradient(circle at 50% 44%, rgba(255,212,138,0.16) 0%, rgba(92,225,204,0.08) 40%, rgba(0,0,0,0) 74%)",
          willChange: "transform, opacity",
        }}
      />

      {/* Video stage with smooth pre-animation glide in & post-animation dissolve out */}
      <motion.div
        initial={
          reducedMotion
            ? { opacity: 0 }
            : { opacity: 0, scale: 0.92, y: 22 }
        }
        animate={
          isEntering
            ? reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.92, y: 22 }
            : isExiting
            ? reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 1.07, y: -10 }
            : { opacity: 1, scale: 1, y: 0 }
        }
        transition={{
          duration: reducedMotion ? 0.16 : isExiting ? 0.56 : 0.62,
          ease: isExiting ? EXIT_EASE : ENTER_EASE,
        }}
        className="relative w-full h-full flex items-center justify-center"
        style={{ willChange: "transform, opacity" }}
      >
        <video
          ref={videoRef}
          src={VIDEO_SRC}
          playsInline
          preload="auto"
          muted={isMuted}
          onTimeUpdate={handleTimeUpdate}
          onEnded={triggerExit}
          onError={triggerExit}
          className="w-full h-full object-contain max-w-full max-h-full pointer-events-none"
        />

        {/* Soft edge vignette so portrait video blends cleanly into pure OLED black */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 68% 82% at 50% 50%, rgba(0,0,0,0) 68%, rgba(0,0,0,0.85) 100%)",
          }}
        />
      </motion.div>

      {/* Top-right subtle controls (Sound + Skip) */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: isExiting ? 0 : 1 }}
        transition={{ duration: 0.3, ease: ENTER_EASE }}
        className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={() => void handleToggleSound()}
          aria-label={isMuted ? "Turn sound on" : "Mute sound"}
          className="min-h-[44px] px-3.5 rounded-full bg-white/10 hover:bg-white/18 border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer backdrop-blur-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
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
          className="min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-white/18 border border-white/15 text-white/90 hover:text-white text-xs font-semibold tracking-wide transition-colors cursor-pointer backdrop-blur-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          Skip
        </button>
      </motion.div>

      {/* Ultra-minimal GPU-composited progress hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 left-0 right-0 h-[2px] bg-white/10 z-20"
      >
        <div
          className="h-full w-full origin-left bg-gradient-to-r from-[#FFD48A] via-white to-[#5CE1CC] transition-transform duration-150 ease-linear"
          style={{ transform: `scaleX(${progress})`, opacity: isExiting ? 0 : 0.8 }}
        />
      </div>
    </div>
  );
};
