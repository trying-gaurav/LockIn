import React, { useEffect, useState } from "react";
import { GatedAuthHeadersInput } from "../data/gatedPapers";

interface ProtectedQuestionImageProps {
  src: string;
  alt: string;
  watermarkText?: string;
  className?: string;
  maxHeightClassName?: string;
  getAuthHeaders?: () => Promise<GatedAuthHeadersInput>;
}

function isProtectedApiImageUrl(src: string): boolean {
  return src.startsWith("/api/paper-image") || src.includes("/api/paper-image?");
}

/**
 * Renders a question image with basic client-side anti-copy guards:
 * non-selectable, non-draggable, right-click blocked, and a subtle tiled
 * user name/ID watermark overlay that stays readable without obstructing math.
 *
 * When `src` points to `/api/paper-image`, fetches the image bytes using the
 * app's authenticated HMAC session token + Firebase ID token from React state.
 */
export const ProtectedQuestionImage: React.FC<ProtectedQuestionImageProps> = ({
  src,
  alt,
  watermarkText,
  className = "",
  maxHeightClassName = "max-h-[420px]",
  getAuthHeaders,
}) => {
  const safeWatermark = (watermarkText || "").trim();
  const needsAuthFetch = isProtectedApiImageUrl(src);

  const [resolvedSrc, setResolvedSrc] = useState<string>(
    needsAuthFetch ? "" : src
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!needsAuthFetch) {
      setResolvedSrc(src);
      setErrorMessage(null);
      return;
    }

    let cancelled = false;
    let objectUrl = "";
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20000);

    const loadImage = async () => {
      setErrorMessage(null);
      setResolvedSrc("");

      try {
        const headers: Record<string, string> = {};
        if (getAuthHeaders) {
          const auth = await getAuthHeaders();
          if (auth.authToken) {
            headers.Authorization = `Bearer ${auth.authToken}`;
          }
          if (auth.firebaseIdToken) {
            headers["X-Firebase-Id-Token"] = auth.firebaseIdToken;
          }
        }

        const res = await fetch(src, {
          method: "GET",
          headers,
          credentials: "same-origin",
          cache: "default",
          signal: controller.signal,
        });

        if (!res.ok) {
          if (cancelled) return;
          if (res.status === 403 || res.status === 401) {
            setErrorMessage(
              "Unable to load question image (auth/access denied)."
            );
          } else if (res.status === 404) {
            setErrorMessage(
              "Question image file was not found in R2 storage."
            );
          } else {
            setErrorMessage(
              `Unable to load question image (error ${res.status}).`
            );
          }
          return;
        }

        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          objectUrl = "";
          return;
        }
        setResolvedSrc(objectUrl);
      } catch (err) {
        if (!cancelled) {
          if (err instanceof Error && err.name === "AbortError") {
            setErrorMessage("Question image timed out. Please retry.");
          } else {
            setErrorMessage("Unable to load question image (network error).");
          }
        }
      } finally {
        window.clearTimeout(timer);
      }
    };

    void loadImage();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [src, needsAuthFetch, getAuthHeaders, retryCount]);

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
      ) : errorMessage ? (
        <div className="w-full h-44 rounded-lg bg-slate-100 text-slate-600 text-sm flex flex-col items-center justify-center gap-2.5 px-4 text-center">
          <span>{errorMessage}</span>
          {needsAuthFetch && (
            <button
              type="button"
              onClick={() => setRetryCount((n) => n + 1)}
              className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              Retry Image
            </button>
          )}
        </div>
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
