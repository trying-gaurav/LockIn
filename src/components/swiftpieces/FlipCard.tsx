import React, { useState } from "react";
import { motion } from "framer-motion";
import { RotateCw } from "lucide-react";
import { PIECE_MOTION } from "./motion";

interface FlipCardProps {
  front: React.ReactNode;
  back: React.ReactNode;
  isFlipped?: boolean;
  onFlip?: (flipped: boolean) => void;
  showHintPill?: boolean;
  hintColor?: string;
  className?: string;
  reducedMotion?: boolean;
}

export const FlipCard: React.FC<FlipCardProps> = ({
  front,
  back,
  isFlipped: controlledFlipped,
  onFlip,
  showHintPill = true,
  hintColor = "#FF2A1F",
  className = "",
  reducedMotion = false,
}) => {
  const [internalFlipped, setInternalFlipped] = useState(false);
  const flipped = controlledFlipped ?? internalFlipped;

  const toggleFlip = () => {
    const next = !flipped;
    if (controlledFlipped === undefined) {
      setInternalFlipped(next);
    }
    onFlip?.(next);
  };

  return (
    <div
      className={`relative select-none ${className}`}
      style={{ perspective: 1200 }}
    >
      {/* SwiftPieces PieceBud Top Indicator Pill */}
      {showHintPill && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center w-[54px] h-[26px] rounded-full bg-white/80 dark:bg-black/75 backdrop-blur-md border border-black/10 dark:border-white/15 shadow-sm">
          <div className="relative flex items-center justify-between w-7">
            <span className="w-1.5 h-1.5 rounded-full bg-[#141414]/25 dark:bg-white/25" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#141414]/25 dark:bg-white/25" />
            <motion.span
              animate={{ x: flipped ? 18 : 0 }}
              transition={reducedMotion ? PIECE_MOTION.still : PIECE_MOTION.responsive}
              className="absolute left-0 w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: hintColor }}
            />
          </div>
        </div>
      )}

      <motion.div
        role="button"
        tabIndex={0}
        aria-pressed={flipped}
        onClick={toggleFlip}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggleFlip();
          }
        }}
        whileHover={reducedMotion ? undefined : { scale: 1.01 }}
        whileTap={reducedMotion ? undefined : { scale: 0.985 }}
        animate={{ rotateY: reducedMotion ? 0 : flipped ? 180 : 0 }}
        transition={
          reducedMotion
            ? PIECE_MOTION.still
            : { type: "spring", duration: 0.65, bounce: 0.28 }
        }
        style={{ transformStyle: "preserve-3d" }}
        className="relative w-full h-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E8BFF] rounded-[26px]"
      >
        {/* Front Face */}
        <div
          style={{
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
          }}
          className={`w-full h-full rounded-[26px] overflow-hidden transition-opacity duration-200 ${
            reducedMotion && flipped ? "opacity-0 pointer-events-none" : "opacity-100"
          }`}
        >
          {front}
          <div className="pointer-events-none absolute bottom-3.5 right-3.5 flex items-center gap-1 text-[11px] font-semibold opacity-60">
            <RotateCw className="w-3 h-3" />
            <span>Tap to flip</span>
          </div>
        </div>

        {/* Back Face */}
        <div
          style={{
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
            transform: reducedMotion ? "none" : "rotateY(180deg)",
          }}
          className={`absolute inset-0 w-full h-full rounded-[26px] overflow-hidden transition-opacity duration-200 ${
            reducedMotion && !flipped ? "opacity-0 pointer-events-none" : "opacity-100"
          }`}
        >
          {back}
          <div className="pointer-events-none absolute bottom-3.5 right-3.5 flex items-center gap-1 text-[11px] font-semibold opacity-60">
            <RotateCw className="w-3 h-3" />
            <span>Tap to flip</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
