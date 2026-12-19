import React, { useEffect, useState } from "react";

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
  const isProxiedApiImage = src.startsWith("/api/paper-image");
  const [resolvedSrc, setResolvedSrc] = useState<string>(
    isProxiedApiImage ? "" : src
  );

  useEffect(() => {
    if (!isProxiedApiImage) {
      setResolvedSrc(src);
      return;
    }

    let cancelled = false;
    let objectUrl = "";

    const loadAuthenticatedImage = async () => {
      try {
        const res = await fetch(src, {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!res.ok) {
          if (!cancelled) setResolvedSrc("");
          return;
        }
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) {
          setResolvedSrc(objectUrl);
        } else {
          URL.revokeObjectURL(objectUrl);
        }
      } catch {
        if (!cancelled) setResolvedSrc("");
      }
    };

    setResolvedSrc("");
    loadAuthenticatedImage();

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [src, isProxiedApiImage]);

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
      {resolvedSrc ? (
        <img
          src={resolvedSrc}
          alt={alt}
          draggable={false}
          onContextMenu={(e) => e.preventDefault()}
          onDragStart={(e) => e.preventDefault()}
          className={`w-full ${maxHeightClassName} object-contain rounded-lg pointer-events-none select-none`}
        />
      ) : (
        <div
          className={`w-full ${maxHeightClassName} h-44 rounded-lg bg-slate-100 animate-pulse`}
        />
      )}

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
