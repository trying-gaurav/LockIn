import React from "react";
import { motion } from "framer-motion";
import { Eye, Moon, Sun, User, UserPlus } from "lucide-react";
import { StudentProfile } from "../../data/jeeTypes";
import { BrandWordmark } from "../BrandWordmark";
import { PIECE_MOTION } from "../swiftpieces/motion";

export type NavSection =
  | "home"
  | "tracking"
  | "clock"
  | "notebook"
  | "syllabus"
  | "pricing"
  | "about";

interface TopNavBarProps {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  eyeCare: boolean;
  onToggleEyeCare: () => void;
  activeNav: NavSection;
  onNavigate: (section: NavSection) => void;
  user: StudentProfile | null;
  onOpenAuth: (mode?: "signin" | "signup") => void;
  onReplayIntro?: () => void;
  reducedMotion?: boolean;
}

export const TopNavBar: React.FC<TopNavBarProps> = ({
  theme,
  onToggleTheme,
  eyeCare,
  onToggleEyeCare,
  activeNav,
  onNavigate,
  user,
  onOpenAuth,
  onReplayIntro,
  reducedMotion = false,
}) => {
  const navItems: { id: NavSection; label: string }[] = [
    { id: "home", label: "Exams" },
    { id: "tracking", label: "Tracking" },
    { id: "clock", label: "Clock" },
    { id: "notebook", label: "Notebook" },
    { id: "syllabus", label: "Syllabus" },
    { id: "pricing", label: "Pricing" },
    { id: "about", label: "About" },
  ];

  return (
    <header
      style={{ backgroundColor: "var(--surface-header)" }}
      className="sticky top-0 z-30 w-full border-b border-black/8 dark:border-white/10 backdrop-blur-md transition-colors duration-300"
    >
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-8">
        {/* Zone 1: Single-line Brand Wordmark (Click to replay intro animation) */}
        <motion.button
          type="button"
          onClick={() => {
            if (onReplayIntro) {
              onReplayIntro();
            } else {
              onNavigate("home");
            }
          }}
          aria-label="LockkIn(x) — replay intro animation"
          whileTap={reducedMotion ? undefined : { scale: 0.95 }}
          transition={PIECE_MOTION.tight}
          className="text-xl sm:text-[22px] text-[#141414] dark:text-[#F4F3EF] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E8BFF] rounded-md"
        >
          <BrandWordmark />
        </motion.button>

        {/* Zone 2: Desktop Single-Line Nav Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-medium"
        >
          {navItems.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? "text-[#141414] dark:text-[#F4F3EF] font-semibold"
                    : "text-[#141414]/60 dark:text-[#F4F3EF]/60 hover:text-[#141414] dark:hover:text-[#F4F3EF]"
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="nav-underline"
                    transition={PIECE_MOTION.responsive}
                    className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#2E8BFF]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Eye Care + Theme Toggle + Primary Account Action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <motion.button
            type="button"
            onClick={onToggleEyeCare}
            aria-pressed={eyeCare}
            aria-label={
              eyeCare ? "Disable Eye Care study mode" : "Enable Eye Care study mode"
            }
            whileTap={reducedMotion ? undefined : { scale: 0.92 }}
            transition={PIECE_MOTION.tight}
            className={`h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
              eyeCare
                ? "bg-[#00C4A7]/18 border-[#00C4A7]/45 text-[#141414] dark:text-[#E5DEC9]"
                : "glass-panel text-[#141414] dark:text-[#F4F3EF] hover:border-black/25 dark:hover:border-white/25 border-transparent"
            }`}
          >
            <Eye
              className={`w-3.5 h-3.5 ${
                eyeCare ? "text-[#00C4A7]" : "text-[#FFC21A]"
              }`}
            />
            <span className="hidden sm:inline">
              {eyeCare ? "Eye Care On" : "Eye Care"}
            </span>
          </motion.button>

          <motion.button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            whileTap={reducedMotion ? undefined : { scale: 0.92 }}
            transition={PIECE_MOTION.tight}
            className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl glass-panel flex items-center gap-2 text-xs font-semibold text-[#141414] dark:text-[#F4F3EF] hover:border-black/25 dark:hover:border-white/25 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {theme === "dark" ? (
              <>
                <Sun className="w-3.5 h-3.5 text-[#FFC21A]" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-[#2E8BFF]" />
                <span className="hidden sm:inline">Dark Mode</span>
              </>
            )}
          </motion.button>

          {user ? (
            <motion.button
              type="button"
              onClick={() => onOpenAuth("signin")}
              whileTap={reducedMotion ? undefined : { scale: 0.95 }}
              transition={PIECE_MOTION.tight}
              className="h-9 sm:h-10 px-3 sm:px-4 rounded-xl bg-[#141414] dark:bg-[#F4F3EF] text-white dark:text-[#0B0D12] text-xs font-semibold flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              <User className="w-3.5 h-3.5" />
              <span className="max-w-[90px] sm:max-w-[110px] truncate">
                {user.name}
              </span>
            </motion.button>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <motion.button
                type="button"
                onClick={() => onOpenAuth("signin")}
                whileTap={reducedMotion ? undefined : { scale: 0.95 }}
                transition={PIECE_MOTION.tight}
                className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl glass-panel text-xs font-semibold text-[#141414] dark:text-[#F4F3EF] flex items-center gap-1.5 hover:border-black/25 dark:hover:border-white/25 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </motion.button>
              <motion.button
                type="button"
                onClick={() => onOpenAuth("signup")}
                whileTap={reducedMotion ? undefined : { scale: 0.95 }}
                transition={PIECE_MOTION.tight}
                className="h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-xl bg-[#141414] dark:bg-[#F4F3EF] text-white dark:text-[#0B0D12] text-xs font-semibold flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Create Account</span>
                <span className="sm:hidden">Join</span>
              </motion.button>
            </div>
          )}
        </div>
      </div>

      {/* Compact Mobile & Small-Tablet Horizontal Tab Strip */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden flex items-center gap-1.5 px-3 pb-2.5 overflow-x-auto no-scrollbar"
      >
        {navItems.map((item) => {
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? "bg-[#2E8BFF] text-white"
                  : "bg-black/5 dark:bg-white/6 text-[#141414]/70 dark:text-[#F4F3EF]/70"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
