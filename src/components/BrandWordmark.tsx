import React from "react";

interface BrandWordmarkProps {
  className?: string;
  forceWhite?: boolean;
}

/**
 * Brand wordmark: geometric sans "Lock" in crisp white, cursive calligraphic
 * "ln" in matching white, and compact "(x)" in cobalt blue (#2E8BFF).
 */
export const BrandWordmark: React.FC<BrandWordmarkProps> = ({
  className = "",
  forceWhite = false,
}) => {
  const lockInkClass = forceWhite
    ? "text-white"
    : "text-[#141414] dark:text-white";

  return (
    <span
      className={`inline-flex items-baseline select-none ${className}`}
      aria-label="LockkIn(x)"
    >
      <span
        className={`font-display font-extrabold tracking-[-0.03em] ${lockInkClass}`}
      >
        Lockk
      </span>
      <span
        className={`font-cursive-ln font-bold tracking-[0.01em] ml-[0.04em] text-[1.18em] leading-none ${lockInkClass}`}
        title="ln — Natural Logarithm"
      >
        ln
      </span>
      <span
        className="font-math-ln italic font-bold text-[#2E8BFF] text-[0.64em] leading-none ml-[0.05em] tracking-[-0.01em]"
        title="(x) — Natural Log Function"
      >
        (x)
      </span>
    </span>
  );
};
