import React, { useRef, useState } from "react";
import { motion } from "framer-motion";

interface MagneticBackButtonProps {
  label: string;
  onClick: () => void;
  reducedMotion?: boolean;
  className?: string;
}

/**
 * Calm magnetic halo pill button (`uvr01-mag` style) tuned with gentler highlight
 * and slower ~0.7x transition speed for "Back to previous page" navigation.
 */
export const MagneticBackButton: React.FC<MagneticBackButtonProps> = ({
  label,
  onClick,
  reducedMotion = false,
  className = "",
}) => {
  const wrapRef = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [glowPos, setGlowPos] = useState({ x: 50, y: 50 });

  const handlePointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (reducedMotion || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    // Calm, understated magnetic pull
    setOffset({
      x: (relX - 0.5) * 8,
      y: (relY - 0.5) * 5,
    });
    setGlowPos({
      x: Math.round(relX * 100),
      y: Math.round(relY * 100),
    });
  };

  const handlePointerLeave = () => {
    setHovered(false);
    setOffset({ x: 0, y: 0 });
    setGlowPos({ x: 50, y: 50 });
  };

  return (
    <span
      ref={wrapRef}
      onPointerEnter={() => setHovered(true)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`uvr01-mag relative inline-flex items-center justify-center p-1.5 -m-1.5 select-none ${className}`}
    >
      {/* Subtle, less-highlighted ambient halo (`h`) */}
      <span
        aria-hidden="true"
        className="h pointer-events-none absolute inset-0 rounded-full blur-md transition-opacity duration-500 ease-out"
        style={{
          opacity: hovered ? 0.36 : 0.1,
          background: `radial-gradient(circle at ${glowPos.x}% ${glowPos.y}%, rgba(46, 139, 255, 0.38), rgba(0, 196, 167, 0.16) 55%, transparent 78%)`,
        }}
      />

      {/* Inner Pill Button (`b`) with slower ~0.7x speed */}
      <motion.button
        type="button"
        onClick={onClick}
        animate={
          reducedMotion
            ? undefined
            : {
                x: offset.x,
                y: offset.y,
                scale: hovered ? 1.01 : 1,
              }
        }
        whileTap={reducedMotion ? undefined : { scale: 0.97 }}
        transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
        className="b relative z-10 inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/75 dark:bg-[#15161A]/82 backdrop-blur-xl border border-black/10 dark:border-white/14 text-xs sm:text-sm font-semibold text-[#141414]/82 dark:text-[#F4F3EF]/85 hover:text-[#141414] dark:hover:text-white hover:border-black/20 dark:hover:border-white/25 shadow-[0_6px_18px_rgba(0,0,0,0.06)] dark:shadow-[0_8px_22px_rgba(0,0,0,0.45)] cursor-pointer transition-colors duration-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E8BFF] whitespace-nowrap"
      >
        <motion.span
          className="i inline-flex items-center justify-center w-4 h-4"
          animate={
            reducedMotion ? undefined : { x: hovered ? -3 : 0 }
          }
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            strokeWidth={2.2}
            className="w-4 h-4"
          >
            <path d="M19 12H5M11 18l-6-6 6-6" />
          </svg>
        </motion.span>
        <span className="t">{label}</span>
      </motion.button>
    </span>
  );
};
