import React, { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { GatedAuthHeadersInput } from "../data/gatedPapers";

interface ProtectedQuestionImageProps {
  src: string;
  alt: string;
  watermarkText?: string;
  className?: string;
  maxHeightClassName?: string;
  hideAnswerBanner?: boolean;
  cropBottomPx?: number;
  forceBottomMaskPct?: number;
  getAuthHeaders?: () => Promise<GatedAuthHeadersInput>;
}

export function isProtectedApiImageUrl(src: string): boolean {
  return (
    src.startsWith("/api/paper/img") ||
    src.includes("/api/paper/img?") ||
    src.startsWith("/api/paper-image") ||
    src.includes("/api/paper-image?")
  );
}

const MAX_CACHE_ENTRIES = 140;
const MAX_PREFETCH_CONCURRENCY = 4;
const IMAGE_FETCH_TIMEOUT_MS = 20000;

const imageBlobCache = new Map<string, string>();
const missingImageUrls = new Set<string>();
const inflightImageFetches = new Map<string, Promise<string>>();
const prefetchQueue: string[] = [];
const queuedPrefetchSet = new Set<string>();
let activePrefetchCount = 0;

function markMissingUrl(src: string): void {
  if (missingImageUrls.size > MAX_CACHE_ENTRIES) {
    const oldest = missingImageUrls.values().next().value;
    if (oldest !== undefined) missingImageUrls.delete(oldest);
  }
  missingImageUrls.add(src);
}

function touchCacheEntry(src: string, blobUrl: string): void {
  if (imageBlobCache.has(src)) {
    imageBlobCache.delete(src);
  }
  imageBlobCache.set(src, blobUrl);

  while (imageBlobCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = imageBlobCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestUrl = imageBlobCache.get(oldestKey);
    imageBlobCache.delete(oldestKey);
    if (oldestUrl && oldestUrl.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(oldestUrl);
      } catch {
        // Ignore revoke errors
      }
    }
  }
}

export function getCachedProtectedImageUrl(src: string): string {
  if (!src) return "";
  if (!isProtectedApiImageUrl(src)) return src;
  const cached = imageBlobCache.get(src);
  if (!cached) return "";
  // Refresh LRU recency
  imageBlobCache.delete(src);
  imageBlobCache.set(src, cached);
  return cached;
}

export function clearProtectedImageCache(): void {
  prefetchQueue.length = 0;
  queuedPrefetchSet.clear();
  missingImageUrls.clear();
  for (const url of imageBlobCache.values()) {
    if (url && url.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors
      }
    }
  }
  imageBlobCache.clear();
}

class ImageLoadHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function fetchProtectedImageToCache(
  src: string,
  getAuthHeaders?: () => Promise<GatedAuthHeadersInput>,
  priority: "high" | "low" = "high"
): Promise<string> {
  const cached = getCachedProtectedImageUrl(src);
  if (cached) return Promise.resolve(cached);
  if (missingImageUrls.has(src)) {
    return Promise.reject(new ImageLoadHttpError(404, "Image unavailable"));
  }

  const existing = inflightImageFetches.get(src);
  if (existing) return existing;

  const task = (async (): Promise<string> => {
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => controller.abort(),
      IMAGE_FETCH_TIMEOUT_MS
    );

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

      const fetchInit: RequestInit & { priority?: "high" | "low" } = {
        method: "GET",
        headers,
        credentials: "same-origin",
        cache: "default",
        signal: controller.signal,
        priority,
      };

      const res = await fetch(src, fetchInit);
      if (!res.ok) {
        if (res.status === 403 || res.status === 401) {
          throw new ImageLoadHttpError(
            res.status,
            "Unable to load question image (auth/access denied)."
          );
        }
        if (res.status === 404) {
          markMissingUrl(src);
          throw new ImageLoadHttpError(404, "Image unavailable");
        }
        throw new ImageLoadHttpError(
          res.status,
          `Unable to load question image (error ${res.status}).`
        );
      }

      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      touchCacheEntry(src, objectUrl);

      // Warm browser decode off the critical render path
      try {
        const img = new Image();
        img.decoding = "async";
        img.src = objectUrl;
        if (typeof img.decode === "function") {
          img.decode().catch(() => undefined);
        }
      } catch {
        // Non-fatal decode warmup failure
      }

      return objectUrl;
    } finally {
      window.clearTimeout(timer);
      inflightImageFetches.delete(src);
    }
  })();

  inflightImageFetches.set(src, task);
  return task;
}

function pumpPrefetchQueue(
  getAuthHeaders?: () => Promise<GatedAuthHeadersInput>
): void {
  while (
    activePrefetchCount < MAX_PREFETCH_CONCURRENCY &&
    prefetchQueue.length > 0
  ) {
    const nextUrl = prefetchQueue.shift();
    if (!nextUrl) continue;
    queuedPrefetchSet.delete(nextUrl);

    if (getCachedProtectedImageUrl(nextUrl) || inflightImageFetches.has(nextUrl)) {
      continue;
    }

    activePrefetchCount += 1;
    void fetchProtectedImageToCache(nextUrl, getAuthHeaders, "low")
      .catch(() => undefined)
      .finally(() => {
        activePrefetchCount = Math.max(0, activePrefetchCount - 1);
        pumpPrefetchQueue(getAuthHeaders);
      });
  }
}

/**
 * Queues authenticated background prefetches for upcoming/nearby R2 images.
 * Uses bounded concurrency so active question loads always stay responsive.
 */
export function prefetchProtectedImages(
  urls: string[],
  getAuthHeaders?: () => Promise<GatedAuthHeadersInput>,
  front = false
): void {
  const ordered = front ? [...urls].reverse() : urls;
  for (const raw of ordered) {
    const url = (raw || "").trim();
    if (!url || !isProtectedApiImageUrl(url)) continue;
    if (
      missingImageUrls.has(url) ||
      getCachedProtectedImageUrl(url) ||
      inflightImageFetches.has(url)
    ) {
      continue;
    }
    if (queuedPrefetchSet.has(url)) {
      if (front) {
        const idx = prefetchQueue.indexOf(url);
        if (idx > 0) {
          prefetchQueue.splice(idx, 1);
          prefetchQueue.unshift(url);
        }
      }
      continue;
    }
    queuedPrefetchSet.add(url);
    if (front) {
      prefetchQueue.unshift(url);
    } else {
      prefetchQueue.push(url);
    }
  }
  pumpPrefetchQueue(getAuthHeaders);
}

/**
 * Renders a question image with basic client-side anti-copy guards:
 * non-selectable, non-draggable, right-click blocked, and a subtle tiled
 * user name/ID watermark overlay that stays readable without obstructing math.
 *
 * When `src` points to `/api/paper-image`, reads from the in-memory LRU blob
 * cache synchronously (0ms switch) and deduplicates authenticated fetches.
 */
/**
 * Conservatively detects a printed tinted/shaded footer strip (e.g. a colored
 * "Correct Answer:" banner) at the very bottom of a question image, separated
 * from the white question body above by a clean near-white horizontal gap.
 * Returns the bottom height percentage (0 if none detected) so clean white
 * question/diagram images are never clipped.
 */
function detectTintedBottomBannerPct(img: HTMLImageElement): number {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!w || !h || w < 120 || h < 80) return 0;

  const sampleW = Math.min(240, w);
  const scale = sampleW / w;
  const sampleH = Math.max(40, Math.round(h * scale));

  try {
    const canvas = document.createElement("canvas");
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return 0;
    ctx.drawImage(img, 0, 0, sampleW, sampleH);
    const data = ctx.getImageData(0, 0, sampleW, sampleH).data;

    const isWhitePixel = (idx: number) =>
      data[idx] >= 246 && data[idx + 1] >= 246 && data[idx + 2] >= 246;
    const isTintedBannerPixel = (idx: number) => {
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      // Exclude pure white and very dark text/lines; match soft green/blue/amber/grey banner fills
      const isDark = maxC < 110;
      if (isDark) return false;
      const isColoredFill = maxC - minC >= 12 && minC >= 130 && maxC <= 253;
      const isGrayFill = minC >= 180 && maxC <= 238 && maxC - minC < 12;
      return isColoredFill || isGrayFill;
    };

    const rowStats = (y: number) => {
      let whiteCount = 0;
      let tintedCount = 0;
      const base = y * sampleW * 4;
      for (let x = 0; x < sampleW; x++) {
        const i = base + x * 4;
        if (isWhitePixel(i)) whiteCount += 1;
        else if (isTintedBannerPixel(i)) tintedCount += 1;
      }
      return {
        whiteRatio: whiteCount / sampleW,
        tintedRatio: tintedCount / sampleW,
      };
    };

    const maxScanRows = Math.floor(sampleH * 0.18);
    const minBannerRows = Math.max(6, Math.floor(sampleH * 0.035));

    // Allow up to a few white padding rows at the very bottom edge
    let y = sampleH - 1;
    let bottomPad = 0;
    while (y >= sampleH - 8 && bottomPad < 6) {
      const s = rowStats(y);
      if (s.whiteRatio > 0.94) {
        y -= 1;
        bottomPad += 1;
      } else {
        break;
      }
    }

    let bannerTop = -1;
    let tintedRows = 0;
    for (; y >= sampleH - maxScanRows; y--) {
      const s = rowStats(y);
      if (s.tintedRatio >= 0.72) {
        tintedRows += 1;
        bannerTop = y;
      } else if (tintedRows > 0 && s.whiteRatio >= 0.9) {
        // Clean white gap found directly above the tinted footer banner
        break;
      } else if (tintedRows === 0) {
        return 0;
      }
    }

    if (bannerTop === -1 || tintedRows < minBannerRows) return 0;

    // Confirm a white gap row exists immediately above bannerTop
    const gapY = bannerTop - 1;
    if (gapY < 0 || rowStats(gapY).whiteRatio < 0.88) return 0;

    const coveredPxFromBottom = sampleH - bannerTop + 1;
    const pct = (coveredPxFromBottom / sampleH) * 100;
    if (pct <= 0 || pct > 18) return 0;
    return pct;
  } catch {
    return 0;
  }
}

export const ProtectedQuestionImage: React.FC<ProtectedQuestionImageProps> = ({
  src,
  alt,
  watermarkText,
  className = "",
  maxHeightClassName = "",
  hideAnswerBanner = false,
  cropBottomPx = 0,
  forceBottomMaskPct = 0,
  getAuthHeaders,
}) => {
  const safeWatermark = (watermarkText || "").trim();
  const needsAuthFetch = isProtectedApiImageUrl(src);

  const [resolvedSrc, setResolvedSrc] = useState<string>(() =>
    getCachedProtectedImageUrl(src)
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [autoMaskedPct, setAutoMaskedPct] = useState(0);
  const [naturalHeight, setNaturalHeight] = useState(0);

  useEffect(() => {
    setAutoMaskedPct(0);
    setNaturalHeight(0);
    const trimmed = (src || "").trim();
    if (!trimmed) {
      setResolvedSrc("");
      setErrorMessage("Image unavailable");
      return;
    }
    if (!needsAuthFetch) {
      setResolvedSrc(trimmed);
      setErrorMessage(null);
      return;
    }
    if (missingImageUrls.has(trimmed)) {
      setResolvedSrc("");
      setErrorMessage("Image unavailable");
      return;
    }

    const immediate = getCachedProtectedImageUrl(trimmed);
    if (immediate) {
      setResolvedSrc(immediate);
      setErrorMessage(null);
      return;
    }

    let cancelled = false;
    setErrorMessage(null);
    setResolvedSrc("");

    fetchProtectedImageToCache(trimmed, getAuthHeaders, "high")
      .then((blobUrl) => {
        if (!cancelled) {
          setResolvedSrc(blobUrl);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ImageLoadHttpError) {
          setErrorMessage(err.message);
        } else if (err instanceof Error && err.name === "AbortError") {
          setErrorMessage("Image timed out. Tap retry.");
        } else {
          setErrorMessage("Image unavailable");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [src, needsAuthFetch, getAuthHeaders, retryCount]);

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className={`relative select-none rounded-2xl border border-black/10 dark:border-white/15 bg-white p-2 sm:p-3 w-full ${className}`}
      style={{
        WebkitUserSelect: "none",
        userSelect: "none",
        WebkitTouchCallout: "none",
      }}
    >
      {resolvedSrc && !errorMessage ? (() => {
        const explicitCropPct =
          cropBottomPx > 0 && naturalHeight > 0
            ? Math.min(35, (cropBottomPx / naturalHeight) * 100)
            : 0;
        const manualMaskPct =
          forceBottomMaskPct > 0 ? Math.min(30, forceBottomMaskPct) : 0;
        const activeMaskPct = Math.max(
          explicitCropPct,
          manualMaskPct,
          hideAnswerBanner ? autoMaskedPct : 0
        );
        return (
          <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-lg">
            <img
              src={resolvedSrc}
              alt={alt}
              decoding="async"
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                setNaturalHeight(el.naturalHeight || 0);
                if (!hideAnswerBanner) {
                  setAutoMaskedPct(0);
                  return;
                }
                setAutoMaskedPct(detectTintedBottomBannerPct(el));
              }}
              onError={() => {
                if (src) markMissingUrl(src.trim());
                setResolvedSrc("");
                setAutoMaskedPct(0);
                setNaturalHeight(0);
                setErrorMessage("Image unavailable");
              }}
              onContextMenu={(e) => e.preventDefault()}
              onDragStart={(e) => e.preventDefault()}
              className={`block mx-auto max-w-full h-auto ${maxHeightClassName} object-contain rounded-lg pointer-events-none select-none`}
            />
            {activeMaskPct > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 bg-white border-t border-slate-200/80"
                style={{ height: `${activeMaskPct}%` }}
              />
            )}
          </div>
        );
      })() : errorMessage ? (
        <div className="w-full min-h-[5.5rem] py-5 rounded-lg bg-slate-100 text-slate-500 text-xs sm:text-sm flex flex-col items-center justify-center gap-2 px-4 text-center">
          <ImageOff className="w-5 h-5 text-slate-400" aria-hidden="true" />
          <span className="font-medium">{alt ? `${alt} unavailable` : errorMessage}</span>
          {needsAuthFetch && src?.trim() && (
            <button
              type="button"
              onClick={() => {
                const clean = src.trim();
                missingImageUrls.delete(clean);
                imageBlobCache.delete(clean);
                setRetryCount((n) => n + 1);
              }}
              className="px-3 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 cursor-pointer"
            >
              Retry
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
          className="pointer-events-none absolute inset-x-0 top-0 h-[38%] overflow-hidden rounded-t-2xl flex items-start justify-between px-4 pt-3 sm:px-6 sm:pt-4 gap-4"
        >
          <span className="font-mono-num text-[9px] sm:text-[10px] font-medium tracking-wider text-slate-900/[0.045] -rotate-12 whitespace-nowrap select-none">
            {safeWatermark}
          </span>
          <span className="hidden sm:inline font-mono-num text-[9px] sm:text-[10px] font-medium tracking-wider text-slate-900/[0.04] -rotate-12 whitespace-nowrap select-none mt-4">
            {safeWatermark}
          </span>
          <span className="font-mono-num text-[9px] sm:text-[10px] font-medium tracking-wider text-slate-900/[0.045] -rotate-12 whitespace-nowrap select-none">
            {safeWatermark}
          </span>
        </div>
      )}
    </div>
  );
};
