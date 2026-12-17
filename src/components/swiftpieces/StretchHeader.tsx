import React, { useRef, useState } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { PIECE_MOTION } from "./motion";

export interface StretchStat {
  label: string;
  value: string;
}

interface StretchHeaderProps {
  eyebrow: string;
  title: string;
  primaryColor?: string;
  accentDiscColor?: string;
  stats?: StretchStat[];
  reducedMotion?: boolean;
}

/**
 * React + Framer Motion translation of SwiftPieces `StretchHeader`
 * using the app's own color tokens (#2E8BFF / #FFC21A / #00C4A7).
 */
export const StretchHeader: React.FC<StretchHeaderProps> = ({
  eyebrow,
  title,
  primaryColor = "#2E8BFF",
  accentDiscColor = "#FFC21A",
  stats = [],
  reducedMotion = false,
}) => {
  const headerRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);

  const { scrollYProgress } = useScroll({
    target: headerRef,
    offset: ["start start", "end start"],
  });

  // Stretch & fade hero artwork as user scrolls down (matching SwiftPieces StretchHeader)
  const artY = useTransform(scrollYProgress, [0, 1], [0, -34]);
  const artScale = useTransform(scrollYProgress, [0, 1], [1, 1.07]);
  const titleOpacity = useTransform(scrollYProgress, [0, 0.72], [1, 0.18]);
  const discX = useTransform(scrollYProgress, [0, 1], [0, 18]);

  return (
    <div ref={headerRef} className="space-y-4">
      {/* Main Stretchy Hero Banner */}
      <motion.div
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        whileHover={reducedMotion ? undefined : { scale: 1.008 }}
        transition={PIECE_MOTION.calm}
        className="relative w-full h-[220px] sm:h-[264px] rounded-[28px] overflow-hidden shadow-[0_18px_42px_rgba(0,0,0,0.16)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.72)] select-none"
        style={{ backgroundColor: primaryColor }}
      >
        {/* Geometric Artwork Layer (stretches & shifts with scroll) */}
        <motion.div
          style={reducedMotion ? undefined : { y: artY, scale: artScale }}
          className="absolute inset-0 pointer-events-none"
        >
          {/* Large Accent Sun Disc (SwiftPieces geometric motif) */}
          <motion.div
            style={
              reducedMotion
                ? { backgroundColor: accentDiscColor }
                : { x: discX, backgroundColor: accentDiscColor }
            }
            animate={
              hovered && !reducedMotion
                ? { scale: 1.06, x: -6, y: 4 }
                : { scale: 1, x: 0, y: 0 }
            }
            transition={PIECE_MOTION.calm}
            className="absolute -top-6 right-4 sm:right-8 w-44 h-44 sm:w-56 sm:h-56 rounded-full"
          />

          {/* Subtle secondary dark ring accent */}
          <div className="absolute -bottom-16 -left-10 w-48 h-48 rounded-full bg-black/10" />
        </motion.div>

        {/* Bottom Scrim Gradient into Surface */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black/68 via-black/22 to-transparent pointer-events-none"
        />

        {/* Eyebrow + Hero Title */}
        <motion.div
          style={reducedMotion ? undefined : { opacity: titleOpacity }}
          className="relative z-10 h-full flex flex-col justify-end p-6 sm:p-8"
        >
          <p className="text-[11px] sm:text-xs font-bold tracking-[0.12em] uppercase text-white/85 mb-1.5">
            {eyebrow}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.06]">
            {title}
          </h1>
        </motion.div>
      </motion.div>

      {/* Stat Tiles Row matching SwiftPieces StretchHeader reference */}
      {stats.length > 0 && (
        <div
          className={`grid gap-3 sm:gap-4 ${
            stats.length === 1
              ? "grid-cols-1"
              : stats.length === 2
              ? "grid-cols-1 sm:grid-cols-2"
              : "grid-cols-3"
          }`}
        >
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="glass-panel rounded-[20px] px-4 py-3.5 sm:py-4 text-center sm:text-left"
            >
              <div className="font-mono-num text-base sm:text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
                {stat.value}
              </div>
              <div className="mt-0.5 text-[11px] sm:text-xs font-medium text-[#141414]/60 dark:text-[#F4F3EF]/60">
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
