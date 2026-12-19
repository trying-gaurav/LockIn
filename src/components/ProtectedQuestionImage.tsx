import React from "react";

interface ProtectedQuestionImageProps {
  src: string;
  alt: string;
  watermarkText?: string;
  className?: string;
  maxHeightClassName?: string;
}

/**
 * Renders a question image with basic client-side anti-copy guards:
 * non-selectable, non-draggable, right-click blocked, and a subtle tiled
 * user name/ID watermark overlay that stays readable without obstructing math.
 */
export const ProtectedQuestionImage: React.FC<ProtectedQuestionImageProps> = ({
  src,
  alt,
  watermarkText,
  className = "",
  maxHeightClassName = "max-h-[420px]",
}) => {
  const safeWatermark = (watermarkText || "").trim();

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className={`relative select-none overflow-hidden rounded-2xl border border-black/10 dark:border-white/15 bg-white p-2 sm:p-3 w-full ${className}`}
      style={{
        WebkitUserSelect: "none",
        userSelect: "none",
        WebkitTouchCallout: "none",
      }}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        className={`w-full ${maxHeightClassName} object-contain rounded-lg pointer-events-none select-none`}
      />

      {safeWatermark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden grid grid-cols-2 sm:grid-cols-3 content-around justify-items-center gap-4 p-4"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <span
              key={idx}
              className="font-mono-num text-[11px] sm:text-xs font-semibold tracking-wider text-slate-900/[0.09] -rotate-18 whitespace-nowrap select-none"
            >
              {safeWatermark}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
