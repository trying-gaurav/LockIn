import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  BellOff,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { BrandWordmark } from "../BrandWordmark";
import { CompactScrubStepper } from "../swiftpieces/CompactScrubStepper";
import { MagneticBackButton } from "../swiftpieces/MagneticBackButton";
import { PIECE_MOTION } from "../swiftpieces/motion";

export type ClockStyleId =
  | "chrono-ring"
  | "flip-cards"
  | "orbital-analog"
  | "matrix-led"
  | "ln-horizon";

type ClockMode = "timer" | "pomodoro" | "stopwatch" | "wall";

interface FocusClockScreenProps {
  onLogStudySession: (minutes: number, label: string) => void;
  onOpenTracking: () => void;
  onBack: () => void;
  reducedMotion?: boolean;
}

const CLOCK_STYLES: Array<{
  id: ClockStyleId;
  name: string;
  tagline: string;
}> = [
  { id: "chrono-ring", name: "Chrono Ring", tagline: "Liquid arc & orbital bead" },
  { id: "flip-cards", name: "Flip Cards", tagline: "3D mechanical split-flap" },
  { id: "orbital-analog", name: "Orbital Dial", tagline: "Continuous sweep hands" },
  { id: "matrix-led", name: "Matrix Stipple", tagline: "5×7 dot-grid numerals" },
  { id: "ln-horizon", name: "ln(x) Wave", tagline: "Logarithmic liquid horizon" },
];

const DURATION_PRESETS = [
  { label: "15m", h: 0, m: 15, s: 0 },
  { label: "25m", h: 0, m: 25, s: 0 },
  { label: "45m", h: 0, m: 45, s: 0 },
  { label: "60m", h: 1, m: 0, s: 0 },
  { label: "90m", h: 1, m: 30, s: 0 },
  { label: "3h JEE", h: 3, m: 0, s: 0 },
];

// 5x7 dot-matrix glyphs for 0-9 and colon
const MATRIX_GLYPHS: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ":": ["00000", "00100", "00100", "00000", "00100", "00100", "00000"],
};

function playChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.58);
    });
  } catch {
    // Audio playback blocked or unavailable
  }
}

function splitSeconds(totalSec: number): {
  hh: string;
  mm: string;
  ss: string;
} {
  const safe = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return {
    hh: String(h).padStart(2, "0"),
    mm: String(m).padStart(2, "0"),
    ss: String(s).padStart(2, "0"),
  };
}

// Style 2: Split-Flap Mechanical Card Pair
const FlipUnit: React.FC<{
  value: string;
  label: string;
  reducedMotion?: boolean;
}> = ({ value, label, reducedMotion = false }) => {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative w-20 h-24 sm:w-28 sm:h-32 rounded-2xl glass-panel-strong overflow-hidden flex items-center justify-center shadow-[0_14px_30px_rgba(0,0,0,0.16)] border border-black/10 dark:border-white/12">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={value}
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { rotateX: -75, opacity: 0, y: -10 }
            }
            animate={{ rotateX: 0, opacity: 1, y: 0 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { rotateX: 75, opacity: 0, y: 10 }
            }
            transition={PIECE_MOTION.responsive}
            className="font-mono-num text-4xl sm:text-6xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF] select-none"
          >
            {value}
          </motion.span>
        </AnimatePresence>
        {/* Center mechanical hinge */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 h-[1.5px] bg-black/12 dark:bg-white/15 pointer-events-none"
        />
      </div>
      <span className="text-[10px] font-semibold uppercase tracking-widest text-[#141414]/45 dark:text-[#F4F3EF]/45">
        {label}
      </span>
    </div>
  );
};

export const FocusClockScreen: React.FC<FocusClockScreenProps> = ({
  onLogStudySession,
  onOpenTracking,
  onBack,
  reducedMotion = false,
}) => {
  const [clockStyle, setClockStyle] = useState<ClockStyleId>("chrono-ring");
  const [mode, setMode] = useState<ClockMode>("timer");

  // User-decided custom duration (H / M / S)
  const [customHours, setCustomHours] = useState(0);
  const [customMinutes, setCustomMinutes] = useState(45);
  const [customSeconds, setCustomSeconds] = useState(0);

  // Pomodoro state
  const [pomoVariant, setPomoVariant] = useState<"25-5" | "50-10">("25-5");
  const [pomoPhase, setPomoPhase] = useState<"focus" | "break">("focus");

  // Runtime clock state
  const [remainingSec, setRemainingSec] = useState(45 * 60);
  const [totalTargetSec, setTotalTargetSec] = useState(45 * 60);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [running, setRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [sessionLabel, setSessionLabel] = useState("JEE Deep Focus");
  const [nowDate, setNowDate] = useState(() => new Date());
  const [loggedFeedback, setLoggedFeedback] = useState<string | null>(null);
  const completedLockRef = useRef(false);

  const customTotalSec = useMemo(
    () =>
      Math.max(
        5,
        customHours * 3600 + customMinutes * 60 + customSeconds
      ),
    [customHours, customMinutes, customSeconds]
  );

  // Apply custom time change immediately when timer is idle & paused
  const applyDuration = useCallback(
    (h: number, m: number, s: number) => {
      const clampedH = Math.min(12, Math.max(0, h));
      const clampedM = Math.min(59, Math.max(0, m));
      const clampedS = Math.min(59, Math.max(0, s));
      const total = Math.max(5, clampedH * 3600 + clampedM * 60 + clampedS);
      setCustomHours(clampedH);
      setCustomMinutes(clampedM);
      setCustomSeconds(clampedS);
      setRunning(false);
      setRemainingSec(total);
      setTotalTargetSec(total);
      setElapsedSec(0);
      completedLockRef.current = false;
    },
    []
  );

  // Switch Clock Mode
  const handleSelectMode = (nextMode: ClockMode) => {
    setRunning(false);
    completedLockRef.current = false;
    setMode(nextMode);
    if (nextMode === "timer") {
      setRemainingSec(customTotalSec);
      setTotalTargetSec(customTotalSec);
      setElapsedSec(0);
    } else if (nextMode === "pomodoro") {
      const focusSec = pomoVariant === "25-5" ? 25 * 60 : 50 * 60;
      setPomoPhase("focus");
      setRemainingSec(focusSec);
      setTotalTargetSec(focusSec);
      setElapsedSec(0);
    } else if (nextMode === "stopwatch") {
      setElapsedSec(0);
    }
  };

  const handleSelectPomoVariant = (variant: "25-5" | "50-10") => {
    setPomoVariant(variant);
    setPomoPhase("focus");
    setRunning(false);
    completedLockRef.current = false;
    const sec = variant === "25-5" ? 25 * 60 : 50 * 60;
    setRemainingSec(sec);
    setTotalTargetSec(sec);
    setElapsedSec(0);
  };

  // Wall clock ticker (pauses when document is hidden)
  useEffect(() => {
    if (mode !== "wall") return;
    setNowDate(new Date());
    const tick = () => {
      if (!document.hidden) setNowDate(new Date());
    };
    const id = window.setInterval(tick, 250);
    const onVis = () => {
      if (!document.hidden) setNowDate(new Date());
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [mode]);

  // Countdown / Stopwatch interval
  useEffect(() => {
    if (!running || mode === "wall") return;

    const id = window.setInterval(() => {
      if (mode === "stopwatch") {
        setElapsedSec((prev) => prev + 1);
      } else {
        setElapsedSec((prev) => prev + 1);
        setRemainingSec((prev) => {
          if (prev <= 1) {
            if (!completedLockRef.current) {
              completedLockRef.current = true;
              if (soundEnabled) playChime();

              if (mode === "pomodoro") {
                if (pomoPhase === "focus") {
                  const focusMins = pomoVariant === "25-5" ? 25 : 50;
                  onLogStudySession(
                    focusMins,
                    `${sessionLabel || "Pomodoro"} (${pomoVariant})`
                  );
                  setLoggedFeedback(`+${focusMins}m logged to Prep Tracker`);
                  const breakSec = pomoVariant === "25-5" ? 5 * 60 : 10 * 60;
                  setPomoPhase("break");
                  setTotalTargetSec(breakSec);
                  completedLockRef.current = false;
                  return breakSec;
                } else {
                  const focusSec = pomoVariant === "25-5" ? 25 * 60 : 50 * 60;
                  setPomoPhase("focus");
                  setTotalTargetSec(focusSec);
                  completedLockRef.current = false;
                  return focusSec;
                }
              } else {
                // Timer completed
                setRunning(false);
                const doneMins = Math.max(1, Math.round(totalTargetSec / 60));
                onLogStudySession(doneMins, sessionLabel || "Focus Timer");
                setLoggedFeedback(`Completed · +${doneMins}m logged to Tracker`);
              }
            }
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [
    running,
    mode,
    soundEnabled,
    pomoPhase,
    pomoVariant,
    totalTargetSec,
    sessionLabel,
    onLogStudySession,
  ]);

  const handleReset = () => {
    setRunning(false);
    completedLockRef.current = false;
    setLoggedFeedback(null);
    if (mode === "timer") {
      setRemainingSec(customTotalSec);
      setTotalTargetSec(customTotalSec);
      setElapsedSec(0);
    } else if (mode === "pomodoro") {
      const sec =
        pomoPhase === "focus"
          ? pomoVariant === "25-5"
            ? 25 * 60
            : 50 * 60
          : pomoVariant === "25-5"
          ? 5 * 60
          : 10 * 60;
      setRemainingSec(sec);
      setTotalTargetSec(sec);
      setElapsedSec(0);
    } else if (mode === "stopwatch") {
      setElapsedSec(0);
    }
  };

  const handleAddFiveMin = () => {
    if (mode !== "timer" && mode !== "pomodoro") return;
    setRemainingSec((s) => s + 300);
    setTotalTargetSec((t) => t + 300);
    completedLockRef.current = false;
  };

  const handleManualLog = () => {
    const mins = Math.max(1, Math.round(elapsedSec / 60));
    onLogStudySession(mins, sessionLabel || "Focus Session");
    setLoggedFeedback(`Saved +${mins}m to Preparation Tracker`);
  };

  // Unified display values for all 5 clock visuals
  const displayState = useMemo(() => {
    if (mode === "wall") {
      const h = nowDate.getHours();
      const m = nowDate.getMinutes();
      const s = nowDate.getSeconds();
      const ms = nowDate.getMilliseconds();
      return {
        hh: String(h).padStart(2, "0"),
        mm: String(m).padStart(2, "0"),
        ss: String(s).padStart(2, "0"),
        progress: (m * 60 + s) / 3600,
        secondFrac: (s + ms / 1000) / 60,
        minuteFrac: (m + s / 60) / 60,
        hourFrac: ((h % 12) + m / 60) / 12,
        subLabel: nowDate.toLocaleDateString("en-IN", {
          weekday: "long",
          day: "numeric",
          month: "short",
        }),
      };
    }

    if (mode === "stopwatch") {
      const parts = splitSeconds(elapsedSec);
      const s = elapsedSec % 60;
      const m = Math.floor(elapsedSec / 60) % 60;
      return {
        ...parts,
        progress: (elapsedSec % 60) / 60,
        secondFrac: s / 60,
        minuteFrac: m / 60,
        hourFrac: ((elapsedSec / 3600) % 12) / 12,
        subLabel: running ? "Stopwatch running" : "Stopwatch paused",
      };
    }

    const parts = splitSeconds(remainingSec);
    const doneFrac =
      totalTargetSec > 0
        ? Math.min(1, Math.max(0, 1 - remainingSec / totalTargetSec))
        : 0;
    const remS = remainingSec % 60;
    const remM = Math.floor(remainingSec / 60) % 60;
    return {
      ...parts,
      progress: doneFrac,
      secondFrac: remS / 60,
      minuteFrac: remM / 60,
      hourFrac: ((remainingSec / 3600) % 12) / 12,
      subLabel:
        mode === "pomodoro"
          ? pomoPhase === "focus"
            ? `Pomodoro Focus (${pomoVariant})`
            : `Break Window (${pomoVariant})`
          : remainingSec === 0
          ? "Session Complete"
          : running
          ? sessionLabel || "Focus Active"
          : "Ready to Lock In",
    };
  }, [
    mode,
    nowDate,
    elapsedSec,
    remainingSec,
    totalTargetSec,
    running,
    pomoPhase,
    pomoVariant,
    sessionLabel,
  ]);

  // Matrix LED text: show HH:MM if >= 1 hour or wall clock, else MM:SS
  const matrixText = useMemo(() => {
    if (mode === "wall" || Number(displayState.hh) > 0) {
      return `${displayState.hh}:${displayState.mm}`;
    }
    return `${displayState.mm}:${displayState.ss}`;
  }, [mode, displayState.hh, displayState.mm, displayState.ss]);

  // Helper angles for Chrono Ring & Orbital Dial
  const ringRadius = 116;
  const ringCirc = 2 * Math.PI * ringRadius;
  const beadAngleRad = (displayState.progress * 360 - 90) * (Math.PI / 180);
  const beadX = 140 + ringRadius * Math.cos(beadAngleRad);
  const beadY = 140 + ringRadius * Math.sin(beadAngleRad);

  return (
    <motion.section
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={PIECE_MOTION.calm}
      className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 pb-24 space-y-6"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MagneticBackButton
          label="Back to Exams"
          onClick={onBack}
          reducedMotion={reducedMotion}
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            aria-label={soundEnabled ? "Mute focus timer chime" : "Unmute focus timer chime"}
            title={soundEnabled ? "Mute chime" : "Unmute chime"}
            className="w-9 h-9 rounded-xl glass-panel text-[#141414] dark:text-[#F4F3EF] inline-flex items-center justify-center hover:border-black/25 dark:hover:border-white/25 transition-colors cursor-pointer"
          >
            {soundEnabled ? (
              <Bell className="w-4 h-4 text-[#00C4A7]" />
            ) : (
              <BellOff className="w-4 h-4 text-[#141414]/45 dark:text-[#F4F3EF]/45" />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenTracking}
            className="px-3.5 py-2 rounded-xl glass-panel text-xs font-semibold text-[#141414] dark:text-[#F4F3EF] hover:border-black/25 dark:hover:border-white/25 cursor-pointer"
          >
            Prep Tracker →
          </button>
        </div>
      </div>

      {/* Header + Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[#2E8BFF] mb-1">
            Deep Work Timer · 5 Animated Faces
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
            Focus Clock
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 glass-panel p-1 rounded-full w-fit">
          {(
            [
              { id: "timer", label: "Custom Timer" },
              { id: "pomodoro", label: "Pomodoro" },
              { id: "stopwatch", label: "Stopwatch" },
              { id: "wall", label: "Live Clock" },
            ] as const
          ).map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectMode(m.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-[#141414] dark:bg-[#F4F3EF] text-white dark:text-[#0B0B0C]"
                    : "text-[#141414]/65 dark:text-[#F4F3EF]/65 hover:text-[#141414] dark:hover:text-[#F4F3EF]"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5 Animated Clock Style Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {CLOCK_STYLES.map((st, index) => {
          const active = clockStyle === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setClockStyle(st.id)}
              className={`rounded-2xl p-3 text-left transition-all cursor-pointer border ${
                active
                  ? "glass-panel-strong border-[#2E8BFF] shadow-[0_10px_24px_rgba(46,139,255,0.18)]"
                  : "glass-panel border-transparent hover:border-black/15 dark:hover:border-white/15"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono-num font-bold text-[#2E8BFF] mb-1">
                <span>0{index + 1}</span>
                {active && <span className="w-1.5 h-1.5 rounded-full bg-[#2E8BFF]" />}
              </div>
              <div className="font-display text-xs font-bold text-[#141414] dark:text-[#F4F3EF]">
                {st.name}
              </div>
              <div className="text-[10px] text-[#141414]/55 dark:text-[#F4F3EF]/55 truncate">
                {st.tagline}
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Clock Stage */}
      <div className="glass-panel-strong rounded-[28px] p-6 sm:p-10 flex flex-col items-center justify-center relative overflow-hidden min-h-[370px]">
        <AnimatePresence mode="wait">
          {/* STYLE 1: LIQUID CHRONO RING */}
          {clockStyle === "chrono-ring" && (
            <motion.div
              key="chrono-ring"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
              transition={PIECE_MOTION.liquidSplit}
              className="relative flex flex-col items-center"
            >
              <div className="relative w-[280px] h-[280px] flex items-center justify-center">
                {/* Ambient breathing halo when running */}
                {running && !reducedMotion && (
                  <motion.div
                    animate={{ scale: [1, 1.05, 1], opacity: [0.22, 0.42, 0.22] }}
                    transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute inset-4 rounded-full bg-[#2E8BFF]/15 blur-xl pointer-events-none"
                  />
                )}
                <svg viewBox="0 0 280 280" className="w-full h-full -rotate-90">
                  {/* 60 Precision Bezel Ticks */}
                  {Array.from({ length: 60 }).map((_, i) => {
                    const ang = (i / 60) * 2 * Math.PI;
                    const major = i % 5 === 0;
                    const r1 = major ? 127 : 130;
                    const r2 = 135;
                    return (
                      <line
                        key={i}
                        x1={140 + r1 * Math.cos(ang)}
                        y1={140 + r1 * Math.sin(ang)}
                        x2={140 + r2 * Math.cos(ang)}
                        y2={140 + r2 * Math.sin(ang)}
                        stroke="currentColor"
                        strokeOpacity={major ? 0.35 : 0.14}
                        strokeWidth={major ? 1.8 : 1}
                      />
                    );
                  })}
                  {/* Track */}
                  <circle
                    cx={140}
                    cy={140}
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity={0.1}
                    strokeWidth={8}
                  />
                  {/* Progress Arc */}
                  <motion.circle
                    cx={140}
                    cy={140}
                    r={ringRadius}
                    fill="none"
                    stroke="#2E8BFF"
                    strokeWidth={8}
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    animate={{
                      strokeDashoffset:
                        ringCirc * (1 - Math.min(1, Math.max(0, displayState.progress))),
                    }}
                    transition={PIECE_MOTION.calm}
                  />
                </svg>

                {/* Tip Orbital Bead */}
                <svg
                  viewBox="0 0 280 280"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <circle
                    cx={beadX}
                    cy={beadY}
                    r={7}
                    fill="#FFC21A"
                    stroke="#141414"
                    strokeWidth={2}
                  />
                </svg>

                {/* Center Digital Time */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <div className="text-[11px] font-semibold text-[#2E8BFF] mb-1">
                    {displayState.subLabel}
                  </div>
                  <div className="font-mono-num text-4xl sm:text-[44px] font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
                    {Number(displayState.hh) > 0 || mode === "wall"
                      ? `${displayState.hh}:${displayState.mm}:${displayState.ss}`
                      : `${displayState.mm}:${displayState.ss}`}
                  </div>
                  <div className="mt-1.5 text-[11px] font-mono-num text-[#141414]/50 dark:text-[#F4F3EF]/50">
                    {Math.round(displayState.progress * 100)}% cycle
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* STYLE 2: SPLIT-FLAP MECHANICAL */}
          {clockStyle === "flip-cards" && (
            <motion.div
              key="flip-cards"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
              transition={PIECE_MOTION.liquidSplit}
              className="flex flex-col items-center gap-5 py-4"
            >
              <div className="text-xs font-semibold text-[#2E8BFF]">
                {displayState.subLabel}
              </div>
              <div className="flex items-center gap-2 sm:gap-4">
                <FlipUnit
                  value={displayState.hh}
                  label="Hours"
                  reducedMotion={reducedMotion}
                />
                <span className="font-mono-num text-3xl sm:text-5xl font-bold text-[#2E8BFF] -mt-6">
                  :
                </span>
                <FlipUnit
                  value={displayState.mm}
                  label="Minutes"
                  reducedMotion={reducedMotion}
                />
                <span className="font-mono-num text-3xl sm:text-5xl font-bold text-[#2E8BFF] -mt-6">
                  :
                </span>
                <FlipUnit
                  value={displayState.ss}
                  label="Seconds"
                  reducedMotion={reducedMotion}
                />
              </div>
            </motion.div>
          )}

          {/* STYLE 3: ORBITAL ANALOG DIAL */}
          {clockStyle === "orbital-analog" && (
            <motion.div
              key="orbital-analog"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
              transition={PIECE_MOTION.liquidSplit}
              className="flex flex-col items-center gap-4"
            >
              <div className="relative w-[270px] h-[270px]">
                <svg viewBox="0 0 260 260" className="w-full h-full">
                  <circle
                    cx={130}
                    cy={130}
                    r={122}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity={0.14}
                    strokeWidth={2}
                  />
                  {/* Hour Numerals & Ticks */}
                  {Array.from({ length: 12 }).map((_, i) => {
                    const ang = (i / 12) * 2 * Math.PI - Math.PI / 2;
                    const tx = 130 + 100 * Math.cos(ang);
                    const ty = 130 + 100 * Math.sin(ang);
                    const x1 = 130 + 114 * Math.cos(ang);
                    const y1 = 130 + 114 * Math.sin(ang);
                    const x2 = 130 + 121 * Math.cos(ang);
                    const y2 = 130 + 121 * Math.sin(ang);
                    return (
                      <g key={i}>
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="currentColor"
                          strokeOpacity={0.5}
                          strokeWidth={2}
                        />
                        <text
                          x={tx}
                          y={ty + 3.5}
                          textAnchor="middle"
                          fontSize={10}
                          fontWeight={700}
                          fill="currentColor"
                          opacity={0.55}
                          className="font-mono-num"
                        >
                          {i === 0 ? 12 : i}
                        </text>
                      </g>
                    );
                  })}

                  {/* Progress Sub-arc */}
                  <circle
                    cx={130}
                    cy={130}
                    r={76}
                    fill="none"
                    stroke="#2E8BFF"
                    strokeOpacity={0.22}
                    strokeWidth={3}
                    strokeDasharray="3 5"
                  />

                  {/* Hour Hand */}
                  <g
                    transform={`rotate(${displayState.hourFrac * 360} 130 130)`}
                  >
                    <line
                      x1={130}
                      y1={138}
                      x2={130}
                      y2={74}
                      stroke="currentColor"
                      strokeWidth={4.5}
                      strokeLinecap="round"
                    />
                  </g>

                  {/* Minute Hand */}
                  <g
                    transform={`rotate(${displayState.minuteFrac * 360} 130 130)`}
                  >
                    <line
                      x1={130}
                      y1={142}
                      x2={130}
                      y2={48}
                      stroke="currentColor"
                      strokeWidth={3}
                      strokeLinecap="round"
                    />
                  </g>

                  {/* Cobalt Sweep Second Hand */}
                  <g
                    transform={`rotate(${displayState.secondFrac * 360} 130 130)`}
                  >
                    <line
                      x1={130}
                      y1={150}
                      x2={130}
                      y2={32}
                      stroke="#2E8BFF"
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                    <circle cx={130} cy={32} r={3.5} fill="#FFC21A" />
                  </g>

                  <circle cx={130} cy={130} r={5} fill="#2E8BFF" />
                </svg>

                <div className="absolute bottom-14 inset-x-0 flex justify-center pointer-events-none opacity-75 text-[11px]">
                  <BrandWordmark />
                </div>
              </div>
              <div className="font-mono-num text-sm font-bold text-[#141414]/75 dark:text-[#F4F3EF]/75">
                {displayState.hh}:{displayState.mm}:{displayState.ss} ·{" "}
                <span className="text-[#2E8BFF]">{displayState.subLabel}</span>
              </div>
            </motion.div>
          )}

          {/* STYLE 4: MATRIX STIPPLE LED */}
          {clockStyle === "matrix-led" && (
            <motion.div
              key="matrix-led"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              transition={PIECE_MOTION.liquidSplit}
              className="flex flex-col items-center gap-5 py-6 w-full"
            >
              <div className="text-xs font-semibold text-[#2E8BFF]">
                {displayState.subLabel}
              </div>
              <div className="flex items-center justify-center gap-3 sm:gap-5 px-2">
                {matrixText.split("").map((ch, charIdx) => {
                  const grid = MATRIX_GLYPHS[ch] ?? MATRIX_GLYPHS["0"];
                  const isColon = ch === ":";
                  return (
                    <div
                      key={`${charIdx}-${ch}`}
                      className={`grid gap-1 sm:gap-1.5 ${
                        isColon ? "grid-cols-3" : "grid-cols-5"
                      }`}
                    >
                      {grid.flatMap((row, rIdx) => {
                        const cols = isColon ? row.slice(1, 4) : row;
                        return cols.split("").map((bit, cIdx) => {
                          const lit = bit === "1";
                          return (
                            <span
                              key={`${rIdx}-${cIdx}`}
                              className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full transition-all duration-200 ${
                                lit
                                  ? isColon
                                    ? "bg-[#2E8BFF] shadow-[0_0_8px_rgba(46,139,255,0.75)]"
                                    : "bg-[#141414] dark:bg-[#F4F3EF] shadow-[0_0_6px_rgba(255,255,255,0.25)]"
                                  : "bg-black/8 dark:bg-white/8"
                              }`}
                            />
                          );
                        });
                      })}
                    </div>
                  );
                })}
              </div>
              <div className="font-mono-num text-xs text-[#141414]/55 dark:text-[#F4F3EF]/55">
                Seconds:{" "}
                <span className="font-bold text-[#141414] dark:text-[#F4F3EF]">
                  :{displayState.ss}
                </span>
              </div>
            </motion.div>
          )}

          {/* STYLE 5: LOGARITHMIC HORIZON WAVE */}
          {clockStyle === "ln-horizon" && (
            <motion.div
              key="ln-horizon"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
              transition={PIECE_MOTION.liquidSplit}
              className="w-full flex flex-col items-center justify-center py-6 relative"
            >
              {/* Animated SVG ln(x) Horizon Background */}
              <div className="w-full max-w-xl h-56 rounded-3xl overflow-hidden relative border border-black/10 dark:border-white/10 flex flex-col items-center justify-center bg-black/[0.025] dark:bg-white/[0.03]">
                <motion.svg
                  viewBox="0 0 600 220"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <defs>
                    <linearGradient id="lnWaveGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2E8BFF" stopOpacity="0.38" />
                      <stop offset="100%" stopColor="#00C4A7" stopOpacity="0.06" />
                    </linearGradient>
                  </defs>
                  {/* Dynamic Fill Horizon driven by timer progress */}
                  <motion.path
                    d={`M 0 ${200 - displayState.progress * 150} Q 150 ${
                      175 - displayState.progress * 150
                    } 300 ${195 - displayState.progress * 150} T 600 ${
                      185 - displayState.progress * 150
                    } L 600 220 L 0 220 Z`}
                    fill="url(#lnWaveGrad)"
                    animate={
                      reducedMotion
                        ? undefined
                        : {
                            d: [
                              `M 0 ${200 - displayState.progress * 150} Q 150 ${
                                172 - displayState.progress * 150
                              } 300 ${195 - displayState.progress * 150} T 600 ${
                                182 - displayState.progress * 150
                              } L 600 220 L 0 220 Z`,
                              `M 0 ${192 - displayState.progress * 150} Q 150 ${
                                212 - displayState.progress * 150
                              } 300 ${185 - displayState.progress * 150} T 600 ${
                                200 - displayState.progress * 150
                              } L 600 220 L 0 220 Z`,
                            ],
                          }
                    }
                    transition={{
                      duration: 4.5,
                      repeat: Infinity,
                      repeatType: "reverse",
                      ease: "easeInOut",
                    }}
                  />
                  {/* y = ln(x) curve stroke */}
                  <path
                    d="M 28 210 C 75 110, 190 78, 580 56"
                    fill="none"
                    stroke="#2E8BFF"
                    strokeOpacity={0.5}
                    strokeWidth={2}
                    strokeDasharray="5 5"
                  />
                </motion.svg>

                <div className="relative z-10 text-center px-4">
                  <div className="text-xs font-semibold text-[#2E8BFF] mb-1">
                    {displayState.subLabel}
                  </div>
                  <div className="font-mono-num text-5xl sm:text-7xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF]">
                    {Number(displayState.hh) > 0 || mode === "wall"
                      ? `${displayState.hh}:${displayState.mm}:${displayState.ss}`
                      : `${displayState.mm}:${displayState.ss}`}
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full glass-panel text-[11px] font-mono-num font-semibold text-[#141414]/75 dark:text-[#F4F3EF]/75">
                    <span>y = ln(x)</span>
                    <span>·</span>
                    <span>{Math.round(displayState.progress * 100)}% locked in</span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Primary Playback Controls */}
        {mode !== "wall" && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <motion.button
              type="button"
              onClick={() => setRunning((r) => !r)}
              whileTap={reducedMotion ? undefined : { scale: 0.95 }}
              transition={PIECE_MOTION.tight}
              className={`px-6 py-3 rounded-2xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                running
                  ? "bg-[#FFC21A] text-[#141414]"
                  : "bg-[#2E8BFF] text-white shadow-[0_10px_24px_rgba(46,139,255,0.3)]"
              }`}
            >
              {running ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>{elapsedSec > 0 ? "Resume" : "Start Focus"}</span>
                </>
              )}
            </motion.button>

            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-3 rounded-2xl glass-panel text-xs font-semibold text-[#141414] dark:text-[#F4F3EF] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            {(mode === "timer" || mode === "pomodoro") && (
              <button
                type="button"
                onClick={handleAddFiveMin}
                className="px-4 py-3 rounded-2xl glass-panel text-xs font-semibold text-[#141414] dark:text-[#F4F3EF] cursor-pointer"
              >
                +5 min
              </button>
            )}

            {elapsedSec >= 60 && (
              <button
                type="button"
                onClick={handleManualLog}
                className="px-4 py-3 rounded-2xl bg-[#00C4A7]/15 border border-[#00C4A7]/35 text-xs font-semibold text-[#008C76] dark:text-[#00C4A7] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Log {Math.round(elapsedSec / 60)}m</span>
              </button>
            )}
          </div>
        )}

        {loggedFeedback && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#00C4A7]/15 text-xs font-semibold text-[#009980] dark:text-[#00C4A7]"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{loggedFeedback}</span>
          </motion.div>
        )}
      </div>

      {/* User Time Decision Panel */}
      {mode === "timer" && (
        <div className="glass-panel-strong rounded-[24px] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
                Decide Your Time
              </h2>
              <p className="text-xs text-[#141414]/60 dark:text-[#F4F3EF]/60">
                Pick a study preset or dial your exact hours, minutes, and seconds.
              </p>
            </div>
            <input
              type="text"
              value={sessionLabel}
              onChange={(e) => setSessionLabel(e.target.value)}
              placeholder="Session topic (e.g. Calculus Drill)"
              className="px-3.5 py-2 rounded-xl glass-panel text-xs font-medium text-[#141414] dark:text-[#F4F3EF] placeholder:text-[#141414]/40 dark:placeholder:text-[#F4F3EF]/40 focus:outline-none focus:ring-2 focus:ring-[#2E8BFF] w-full sm:w-64"
            />
          </div>

          {/* Quick Presets */}
          <div className="flex flex-wrap gap-2">
            {DURATION_PRESETS.map((p) => {
              const isSelected =
                customHours === p.h &&
                customMinutes === p.m &&
                customSeconds === p.s;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyDuration(p.h, p.m, p.s)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-mono-num font-bold transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[#2E8BFF] text-white"
                      : "glass-panel text-[#141414] dark:text-[#F4F3EF] hover:border-black/25 dark:hover:border-white/25"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Custom H / M / S ScrubSteppers */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <CompactScrubStepper
              label="Hours"
              value={customHours}
              min={0}
              max={12}
              onChange={(h) => applyDuration(h, customMinutes, customSeconds)}
              reducedMotion={reducedMotion}
            />
            <CompactScrubStepper
              label="Minutes"
              value={customMinutes}
              min={0}
              max={59}
              onChange={(m) => applyDuration(customHours, m, customSeconds)}
              reducedMotion={reducedMotion}
            />
            <CompactScrubStepper
              label="Seconds"
              value={customSeconds}
              min={0}
              max={59}
              onChange={(s) => applyDuration(customHours, customMinutes, s)}
              reducedMotion={reducedMotion}
            />
          </div>
        </div>
      )}

      {mode === "pomodoro" && (
        <div className="glass-panel-strong rounded-[24px] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
              Pomodoro Study Cycles
            </h2>
            <p className="text-xs text-[#141414]/60 dark:text-[#F4F3EF]/60">
              Completed focus blocks automatically log into your Preparation Tracker.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(
              [
                { id: "25-5", label: "25m Focus · 5m Break" },
                { id: "50-10", label: "50m Focus · 10m Break" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectPomoVariant(opt.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  pomoVariant === opt.id
                    ? "bg-[#2E8BFF] text-white"
                    : "glass-panel text-[#141414] dark:text-[#F4F3EF]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </motion.section>
  );
};
