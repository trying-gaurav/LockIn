import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PIECE_MOTION } from "./motion";

export interface DepthCarouselItem {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  topRightLabel?: string;
  accentColor: string;
}

interface DepthCarouselProps {
  items: DepthCarouselItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  label?: string;
  reducedMotion?: boolean;
}

const DOT_STRIDE = 15;
const PILL_WIDTH = 18;
const TRACK_PAD_X = 13;

export const DepthCarousel: React.FC<DepthCarouselProps> = ({
  items,
  selectedId,
  onSelect,
  label = "Swipe or scrub to select",
  reducedMotion = false,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const pillTrackRef = useRef<HTMLDivElement>(null);
  const [leaningIdx, setLeaningIdx] = useState<number | null>(null);
  const [scrubbing, setScrubbing] = useState(false);

  // Refs to coordinate swipe-scroll detection vs programmatic smooth scrollTo
  const scrollFromUserRef = useRef(false);
  const isProgrammaticScrollRef = useRef(false);
  const unlockTimerRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  const safeItems = Array.isArray(items) ? items : [];

  const selectedIndex =
    safeItems.length === 0
      ? 0
      : Math.max(
          0,
          safeItems.findIndex((item) => item.id === selectedId)
        );

  const hasSnappedRef = useRef(false);
  const prevItemCountRef = useRef<number>(0);

  // Center the selected card when changed via click, arrows, or dot scrub (not during user swipe)
  useEffect(() => {
    if (scrollFromUserRef.current) {
      scrollFromUserRef.current = false;
      return;
    }

    const container = trackRef.current;
    if (!container) return;
    const cardEl = container.children[selectedIndex] as HTMLElement | undefined;
    if (!cardEl) return;

    const targetLeft = Math.max(
      0,
      cardEl.offsetLeft - container.clientWidth / 2 + cardEl.clientWidth / 2
    );

    const shouldSnapInstant =
      reducedMotion ||
      !hasSnappedRef.current ||
      prevItemCountRef.current !== safeItems.length;
    prevItemCountRef.current = safeItems.length;

    if (Math.abs(container.scrollLeft - targetLeft) < 2) {
      hasSnappedRef.current = true;
      return;
    }

    isProgrammaticScrollRef.current = true;
    if (unlockTimerRef.current !== null) {
      window.clearTimeout(unlockTimerRef.current);
    }

    if (shouldSnapInstant) {
      // Bypass CSS scroll-smooth class on initial mount/hydration restore
      const prevBehavior = container.style.scrollBehavior;
      container.style.scrollBehavior = "auto";
      container.scrollLeft = targetLeft;
      container.style.scrollBehavior = prevBehavior;
      hasSnappedRef.current = true;
    } else {
      container.scrollTo({
        left: targetLeft,
        behavior: "smooth",
      });
    }

    unlockTimerRef.current = window.setTimeout(
      () => {
        isProgrammaticScrollRef.current = false;
        unlockTimerRef.current = null;
      },
      shouldSnapInstant ? 60 : 450
    );
  }, [selectedIndex, selectedId, safeItems.length, reducedMotion]);

  useEffect(() => {
    return () => {
      if (unlockTimerRef.current !== null) {
        window.clearTimeout(unlockTimerRef.current);
      }
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  // Update active index live as the user swipes/scrolls horizontally through cards
  const handleTrackScroll = () => {
    if (isProgrammaticScrollRef.current || scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      if (isProgrammaticScrollRef.current) return;
      const container = trackRef.current;
      if (!container || safeItems.length === 0) return;

      const viewportCenter = container.scrollLeft + container.clientWidth / 2;
      let closestIdx = selectedIndex;
      let minDistance = Infinity;

      for (let i = 0; i < safeItems.length; i++) {
        const el = container.children[i] as HTMLElement | undefined;
        if (!el) continue;
        const cardCenter = el.offsetLeft + el.clientWidth / 2;
        const dist = Math.abs(cardCenter - viewportCenter);
        if (dist < minDistance) {
          minDistance = dist;
          closestIdx = i;
        }
      }

      if (closestIdx !== selectedIndex && safeItems[closestIdx]) {
        scrollFromUserRef.current = true;
        onSelect(safeItems[closestIdx].id);
      }
    });
  };

  const stepBy = (delta: -1 | 1) => {
    const nextIdx = Math.min(
      safeItems.length - 1,
      Math.max(0, selectedIndex + delta)
    );
    if (safeItems[nextIdx]) onSelect(safeItems[nextIdx].id);
  };

  // Scrubbing on the bottom liquid indicator track (SwiftPieces DepthCarousel)
  const updateFromScrub = (clientX: number) => {
    const el = pillTrackRef.current;
    if (!el || safeItems.length === 0) return;
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left - TRACK_PAD_X;
    const pos = Math.round(relX / DOT_STRIDE);
    const clamped = Math.min(safeItems.length - 1, Math.max(0, pos));
    if (safeItems[clamped] && safeItems[clamped].id !== selectedId) {
      onSelect(safeItems[clamped].id);
    }
  };

  const dotCount = safeItems.length;
  const trackInnerWidth = Math.max(0, dotCount - 1) * DOT_STRIDE + PILL_WIDTH;

  return (
    <div className="relative w-full space-y-5">
      {/* Top Label + Stepper Arrows */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[#141414]/65 dark:text-[#F4F3EF]/65">
          {label}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous item"
            disabled={selectedIndex <= 0}
            onClick={() => stepBy(-1)}
            className="w-8 h-8 rounded-full glass-panel flex items-center justify-center disabled:opacity-35 hover:bg-black/8 dark:hover:bg-white/12 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Next item"
            disabled={selectedIndex >= safeItems.length - 1}
            onClick={() => stepBy(1)}
            className="w-8 h-8 rounded-full glass-panel flex items-center justify-center disabled:opacity-35 hover:bg-black/8 dark:hover:bg-white/12 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Centered Depth-Receding Card Track with live swipe sync */}
      <div
        ref={trackRef}
        onScroll={handleTrackScroll}
        className="flex items-center gap-4 overflow-x-auto py-3 px-16 sm:px-36 snap-x snap-mandatory scroll-smooth no-scrollbar"
      >
        {safeItems.map((item, idx) => {
          const distance = Math.abs(idx - selectedIndex);
          const signedPhase = Math.max(-1, Math.min(1, idx - selectedIndex));
          const depth = reducedMotion ? 0 : Math.min(1, distance);
          const isSelected = idx === selectedIndex;
          const isLeaning = !isSelected && leaningIdx === idx;

          // SwiftPieces DepthCarousel recede = 0.1, dim = 0.3
          const scale = isLeaning
            ? 1 - 0.1 * depth + 0.03
            : 1 - 0.1 * depth;
          const opacity = 1 - 0.3 * depth;

          return (
            <motion.button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              onPointerDown={() => {
                if (!isSelected) setLeaningIdx(idx);
              }}
              onPointerUp={() => setLeaningIdx(null)}
              onPointerLeave={() => setLeaningIdx(null)}
              animate={{
                scale,
                opacity,
              }}
              transition={PIECE_MOTION.responsive}
              style={{
                backgroundColor: item.accentColor,
                zIndex: isSelected ? 20 : 10 - Math.min(9, distance),
                boxShadow: isSelected
                  ? "0 18px 40px rgba(0, 0, 0, 0.24)"
                  : "0 10px 22px rgba(0, 0, 0, 0.12)",
              }}
              className={`snap-center shrink-0 relative w-[228px] sm:w-[244px] h-[252px] rounded-[30px] p-5 text-left overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white select-none ${
                isSelected ? "ring-2 ring-black/15 dark:ring-white/30" : ""
              }`}
            >
              {/* Inner Parallax Dark Disc (tucked neatly at top-right without blocking chapter titles) */}
              <motion.div
                animate={{
                  x: reducedMotion ? 0 : signedPhase * 28,
                }}
                transition={PIECE_MOTION.calm}
                className="pointer-events-none absolute right-[-44px] top-9 w-24 h-24 rounded-full bg-[#141414]/90"
              />

              {/* Card Content */}
              <motion.div
                animate={{
                  x: reducedMotion ? 0 : signedPhase * 8,
                }}
                transition={PIECE_MOTION.calm}
                className="relative z-10 h-full flex flex-col justify-between text-[#141414]"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold tracking-[0.08em] uppercase">
                  <span className="truncate">{item.eyebrow}</span>
                  {item.topRightLabel && (
                    <span className="shrink-0 font-mono-num px-2 py-0.5 rounded-full bg-[#141414]/12">
                      {item.topRightLabel}
                    </span>
                  )}
                </div>

                <div className="pt-6 pr-3">
                  <div
                    className={`font-display font-bold tracking-[-0.03em] leading-[1.12] line-clamp-3 ${
                      item.title.length > 16
                        ? "text-xl sm:text-[23px]"
                        : item.title.length > 8
                        ? "text-2xl sm:text-[28px]"
                        : "text-3xl sm:text-[36px]"
                    }`}
                  >
                    {item.title}
                  </div>
                  <div className="mt-1.5 text-xs font-semibold opacity-75 truncate">
                    {item.subtitle}
                  </div>
                </div>
              </motion.div>
            </motion.button>
          );
        })}
      </div>

      {/* Bottom Joined Liquid Indicator: Aligned Counter Pill + Scrubbable Track Pill */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {/* Counter Pill: "02 / 19" */}
        <div className="h-11 px-4 rounded-full glass-panel-strong inline-flex items-center justify-center gap-1.5 shrink-0 shadow-sm">
          <div className="relative h-[22px] w-[2.1ch] overflow-hidden inline-flex items-center justify-center">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={selectedIndex}
                initial={
                  reducedMotion ? { opacity: 0 } : { y: 12, opacity: 0 }
                }
                animate={{ y: 0, opacity: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { y: -12, opacity: 0 }}
                transition={PIECE_MOTION.responsive}
                className="font-mono-num text-[19px] leading-none font-bold text-[#141414] dark:text-[#F4F3EF]"
              >
                {String(selectedIndex + 1).padStart(2, "0")}
              </motion.span>
            </AnimatePresence>
          </div>
          <span className="font-mono-num text-xs leading-none font-semibold text-[#141414]/45 dark:text-[#F4F3EF]/45 translate-y-[1px]">
            / {String(safeItems.length).padStart(2, "0")}
          </span>
        </div>

        {/* Scrubbable Dot Track Pill (or Smooth Slider when > 22 items) */}
        {safeItems.length <= 22 ? (
          <div
            ref={pillTrackRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setScrubbing(true);
              updateFromScrub(e.clientX);
            }}
            onPointerMove={(e) => {
              if (scrubbing) updateFromScrub(e.clientX);
            }}
            onPointerUp={() => setScrubbing(false)}
            onPointerCancel={() => setScrubbing(false)}
            title="Drag or click dots to jump"
            style={{ paddingLeft: TRACK_PAD_X, paddingRight: TRACK_PAD_X }}
            className="h-11 rounded-full glass-panel-strong inline-flex items-center cursor-ew-resize select-none shadow-sm shrink-0 overflow-x-auto max-w-full"
          >
            <div
              className="relative flex items-center"
              style={{ width: trackInnerWidth, height: 10 }}
            >
              {/* Resting dots */}
              {safeItems.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={`Select ${item.title}`}
                  onClick={() => onSelect(item.id)}
                  style={{
                    left: i * DOT_STRIDE + (PILL_WIDTH - 5) / 2,
                  }}
                  className="absolute top-1/2 -translate-y-1/2 w-[5px] h-[5px] rounded-full bg-[#141414]/25 dark:bg-white/25 cursor-pointer"
                />
              ))}

              {/* Active Liquid Pill */}
              <motion.div
                animate={{
                  x: selectedIndex * DOT_STRIDE,
                  scaleY: scrubbing && !reducedMotion ? 1.25 : 1,
                }}
                transition={PIECE_MOTION.responsive}
                style={{ width: PILL_WIDTH }}
                className="h-2 rounded-full bg-[#141414] dark:bg-[#F4F3EF] pointer-events-none"
              />
            </div>
          </div>
        ) : (
          <div className="h-11 px-4 rounded-full glass-panel-strong inline-flex items-center shadow-sm">
            <input
              type="range"
              aria-label="Scrub chapters"
              min={0}
              max={Math.max(0, safeItems.length - 1)}
              value={selectedIndex}
              onChange={(e) => {
                const idx = Number(e.target.value);
                if (safeItems[idx]) onSelect(safeItems[idx].id);
              }}
              className="w-40 sm:w-56 accent-[#2E8BFF] cursor-ew-resize"
            />
          </div>
        )}
      </div>
    </div>
  );
};
