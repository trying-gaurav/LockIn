import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Bookmark,
  BookOpen,
  Clock,
  Eye,
  Info,
  Layers,
  Moon,
  Sun,
  Timer,
  X,
} from "lucide-react";
import { PIECE_MOTION } from "./motion";

interface GlassActionMenuProps {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  eyeCare: boolean;
  onToggleEyeCare: () => void;
  onOpenTracking: () => void;
  onOpenClock: () => void;
  onOpenSyllabus: () => void;
  onOpenNotebook: () => void;
  onOpenAbout: () => void;
  onToggleTrialSim: () => void;
  bookmarkCount: number;
  isTrialLocked: boolean;
  isSubscribed: boolean;
  isAdmin?: boolean;
  reducedMotion?: boolean;
}

export const GlassActionMenu: React.FC<GlassActionMenuProps> = ({
  theme,
  onToggleTheme,
  eyeCare,
  onToggleEyeCare,
  onOpenTracking,
  onOpenClock,
  onOpenSyllabus,
  onOpenNotebook,
  onOpenAbout,
  onToggleTrialSim,
  bookmarkCount,
  isTrialLocked,
  isSubscribed,
  isAdmin = false,
  reducedMotion = false,
}) => {
  const [open, setOpen] = useState(false);

  const actions = [
    {
      id: "tracking",
      label: "Preparation Tracking",
      icon: Activity,
      onClick: () => {
        setOpen(false);
        onOpenTracking();
      },
    },
    {
      id: "clock",
      label: "Focus Clock",
      icon: Timer,
      onClick: () => {
        setOpen(false);
        onOpenClock();
      },
    },
    {
      id: "syllabus",
      label: "NTA Syllabus & Formulas",
      icon: BookOpen,
      onClick: () => {
        setOpen(false);
        onOpenSyllabus();
      },
    },
    {
      id: "notebook",
      label: `Mistake Notebook (${bookmarkCount})`,
      icon: Bookmark,
      onClick: () => {
        setOpen(false);
        onOpenNotebook();
      },
    },
    {
      id: "about",
      label: "About Lockln(x)",
      icon: Info,
      onClick: () => {
        setOpen(false);
        onOpenAbout();
      },
    },
    {
      id: "eyecare",
      label: eyeCare ? "Turn Off Eye Care" : "Eye Care Mode",
      icon: Eye,
      onClick: () => {
        onToggleEyeCare();
      },
    },
    {
      id: "theme",
      label: theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode",
      icon: theme === "dark" ? Sun : Moon,
      onClick: () => {
        onToggleTheme();
      },
    },
    ...(!isAdmin
      ? [
          {
            id: "trial",
            label: isSubscribed
              ? "Reset Demo Trial"
              : isTrialLocked
              ? "Reset 24h Free Trial"
              : "Simulate 24h Lock",
            icon: Clock,
            onClick: () => {
              setOpen(false);
              onToggleTrialSim();
            },
          },
        ]
      : []),
  ];

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.85, y: 16 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.85, y: 16 }
            }
            transition={PIECE_MOTION.liquidSplit}
            className="flex flex-col items-end gap-2"
          >
            {actions.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  initial={
                    reducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, x: 12, scale: 0.9 }
                  }
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={
                    reducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, x: 10, scale: 0.9 }
                  }
                  transition={{
                    ...PIECE_MOTION.responsive,
                    delay: reducedMotion ? 0 : idx * 0.025,
                  }}
                  whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                  className="glass-panel-strong px-4 py-2.5 rounded-full flex items-center gap-2.5 text-xs font-semibold text-[#141414] dark:text-[#F4F3EF] shadow-[0_10px_28px_rgba(0,0,0,0.16)] hover:scale-[1.02] transition-transform cursor-pointer whitespace-nowrap"
                >
                  <Icon className="w-3.5 h-3.5 text-[#2E8BFF]" />
                  <span>{item.label}</span>
                </motion.button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Trigger Pill */}
      <motion.button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Quick JEE tools menu"
        whileHover={reducedMotion ? undefined : { scale: 1.04 }}
        whileTap={reducedMotion ? undefined : { scale: 0.92 }}
        transition={PIECE_MOTION.elastic}
        className="w-13 h-13 rounded-full glass-panel-strong flex items-center justify-center text-[#141414] dark:text-[#F4F3EF] shadow-[0_14px_34px_rgba(0,0,0,0.22)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E8BFF]"
      >
        <AnimatePresence mode="wait" initial={false}>
          {open ? (
            <motion.span
              key="close"
              initial={{ rotate: -90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 90, opacity: 0 }}
              transition={PIECE_MOTION.tight}
            >
              <X className="w-5 h-5" />
            </motion.span>
          ) : (
            <motion.span
              key="menu"
              initial={{ rotate: 90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: -90, opacity: 0 }}
              transition={PIECE_MOTION.tight}
            >
              <Layers className="w-5 h-5" />
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
    </div>
  );
};
