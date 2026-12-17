import React, { useRef, useState } from "react";
import {
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { ArrowUpRight, Lock } from "lucide-react";
import { PIECE_MOTION } from "./motion";

interface ParallaxCardProps {
  eyebrow: string;
  title: string;
  wordmark: string;
  metadata: string[];
  skyColor: string;
  sunColor: string;
  inkColor?: string;
  comingSoon?: boolean;
  onClick: () => void;
  reducedMotion?: boolean;
}

export const ParallaxCard: React.FC<ParallaxCardProps> = ({
  eyebrow,
  title,
  wordmark,
  metadata,
  skyColor,
  sunColor,
  inkColor = "#141414",
  comingSoon = false,
  onClick,
  reducedMotion = false,
}) => {
  const cardRef = useRef<HTMLButtonElement>(null);
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  // Two-layer vertical scroll parallax matching SwiftPieces ParallaxCard (artwork travels ±44px, caption ±14px)
  const { scrollYProgress } = useScroll({
    target: cardRef,
    offset: ["start end", "end start"],
  });
  const scrollArtY = useTransform(scrollYProgress, [0, 1], [44, -44]);
  const scrollCaptionY = useTransform(scrollYProgress, [0, 1], [12, -12]);

  // Subtle pointer depth on hover
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 180, damping: 24 });
  const smoothY = useSpring(mouseY, { stiffness: 180, damping: 24 });

  const sunHoverX = useTransform(smoothX, [-0.5, 0.5], [-12, 12]);
  const sunHoverY = useTransform(smoothY, [-0.5, 0.5], [-10, 10]);
  const wordHoverX = useTransform(smoothX, [-0.5, 0.5], [-7, 7]);
  const wordHoverY = useTransform(smoothY, [-0.5, 0.5], [-6, 6]);

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (reducedMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handlePointerLeave = () => {
    setHovered(false);
    setPressed(false);
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <motion.button
      ref={cardRef}
      type="button"
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={handlePointerLeave}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      whileHover={reducedMotion ? undefined : { scale: 1.015 }}
      whileTap={reducedMotion ? undefined : { scale: 0.985 }}
      transition={pressed ? PIECE_MOTION.tight : PIECE_MOTION.elastic}
      className={`group relative w-full h-[272px] sm:h-[296px] rounded-[26px] overflow-hidden text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E8BFF] shadow-[0_14px_34px_rgba(0,0,0,0.12)] dark:shadow-[0_20px_48px_rgba(0,0,0,0.68)] ${
        comingSoon ? "opacity-90 hover:opacity-100" : ""
      }`}
      style={{ backgroundColor: skyColor, contain: "layout paint" }}
    >
      {/* Oversized Artwork Canvas Layer (extra vertical margin prevents edge clipping during scroll parallax) */}
      <motion.div
        style={reducedMotion ? undefined : { y: scrollArtY }}
        className="absolute inset-x-0 -inset-y-12 overflow-hidden pointer-events-none select-none will-change-transform"
      >
        {/* Giant Sun Disc */}
        <motion.div
          style={reducedMotion ? undefined : { x: sunHoverX, y: sunHoverY }}
          className="absolute top-[36px] sm:top-[40px] right-4 sm:right-6 w-44 h-44 sm:w-52 sm:h-52 rounded-full"
          animate={
            hovered && !reducedMotion ? { scale: 1.05 } : { scale: 1 }
          }
          transition={PIECE_MOTION.calm}
        >
          <div
            className="w-full h-full rounded-full"
            style={{ backgroundColor: sunColor }}
          />
        </motion.div>

        {/* Bold Display Wordmark — clean inset from top & left so letters never clip */}
        <motion.div
          style={reducedMotion ? undefined : { x: wordHoverX, y: wordHoverY }}
          className="absolute top-[60px] sm:top-[64px] left-5 sm:left-7 font-display font-bold tracking-[-0.055em] leading-[0.88] text-[84px] sm:text-[112px] select-none"
        >
          <span style={{ color: inkColor }}>{wordmark}</span>
        </motion.div>
      </motion.div>

      {/* Frosted Liquid-Glass Caption Dock + Joined Action Bubble */}
      <motion.div
        style={reducedMotion ? undefined : { y: scrollCaptionY }}
        className="absolute inset-x-2.5 bottom-2.5 flex items-center gap-1.5 will-change-transform"
      >
        <div className="flex-1 min-w-0 rounded-[18px] px-4 py-3.5 bg-white/86 dark:bg-[#111113]/86 backdrop-blur-md border border-white/70 dark:border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.08)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
          <p className="text-[11px] font-semibold tracking-[0.08em] uppercase text-[#141414]/62 dark:text-[#F4F3EF]/62 mb-0.5">
            {eyebrow}
          </p>
          <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#141414] dark:text-[#F4F3EF] truncate">
            {title}
          </h3>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65 truncate">
            {metadata.map((item, idx) => (
              <React.Fragment key={item}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span className="truncate">{item}</span>
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Trailing Liquid Action Bubble */}
        <motion.div
          animate={
            hovered && !reducedMotion && !comingSoon
              ? { x: 2, y: -2, scale: 1.04 }
              : { x: 0, y: 0, scale: 1 }
          }
          transition={PIECE_MOTION.responsive}
          className="shrink-0 w-11 h-11 rounded-full flex items-center justify-center bg-white/88 dark:bg-[#111113]/88 backdrop-blur-md border border-white/75 dark:border-white/15 text-[#141414] dark:text-[#F4F3EF] shadow-[0_8px_24px_rgba(0,0,0,0.1)]"
          aria-hidden="true"
        >
          {comingSoon ? (
            <Lock className="w-4 h-4 opacity-70" />
          ) : (
            <ArrowUpRight className="w-5 h-5" />
          )}
        </motion.div>
      </motion.div>
    </motion.button>
  );
};
