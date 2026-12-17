import React, { useCallback, useEffect, useState } from "react";

interface ScrollSectionNode {
  id: string;
  label: string;
  top: number;
}

interface ScrollNavigatorProps {
  routeKey: string;
  reducedMotion?: boolean;
}

/**
 * Right-edge section jump navigator (without the mouse-btn capsule).
 */
export const ScrollNavigator: React.FC<ScrollNavigatorProps> = ({
  routeKey,
  reducedMotion = false,
}) => {
  const [sections, setSections] = useState<ScrollSectionNode[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const scanSections = useCallback(() => {
    const main = document.querySelector("main");
    if (!main) return;

    const candidates = Array.from(
      main.querySelectorAll<HTMLElement>("h1, h2, h3, [data-scroll-label]")
    ).filter((el) => el.offsetParent !== null);

    const picked: ScrollSectionNode[] = [];
    let lastTop = -999;

    candidates.forEach((el, i) => {
      const rect = el.getBoundingClientRect();
      const absTop = rect.top + window.scrollY;
      if (absTop - lastTop < 110 && picked.length > 0) return;
      const rawText =
        el.getAttribute("data-scroll-label") || el.textContent || "";
      const cleanLabel = rawText.trim().replace(/\s+/g, " ").slice(0, 26);
      if (!cleanLabel) return;
      picked.push({
        id: `sec-${i}-${cleanLabel}`,
        label: cleanLabel,
        top: Math.max(0, absTop - 88),
      });
      lastTop = absTop;
    });

    setSections(picked.slice(0, 6));
  }, []);

  useEffect(() => {
    const t1 = window.setTimeout(scanSections, 180);
    const t2 = window.setTimeout(scanSections, 600);
    window.addEventListener("resize", scanSections, { passive: true });
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("resize", scanSections);
    };
  }, [routeKey, scanSections]);

  useEffect(() => {
    let rafId = 0;
    const updateActive = () => {
      rafId = 0;
      if (sections.length === 0) return;
      const scrollY = window.scrollY;
      let current = 0;
      for (let i = 0; i < sections.length; i++) {
        if (scrollY + 180 >= sections[i].top) {
          current = i;
        }
      }
      setActiveIdx((prev) => (prev === current ? prev : current));
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateActive);
      }
    };

    updateActive();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
    };
  }, [sections]);

  if (sections.length <= 1) return null;

  const jumpTo = (top: number) => {
    window.scrollTo({
      top,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  };

  return (
    <aside
      aria-label="Page section navigator"
      className="hidden md:flex fixed right-4 top-1/2 -translate-y-1/2 z-30 flex-col items-center"
    >
      <div className="glass-panel rounded-full py-2.5 px-2 flex flex-col items-center gap-2 shadow-sm">
        {sections.map((sec, idx) => {
          const isActive = idx === activeIdx;
          return (
            <div
              key={sec.id}
              className="relative flex items-center justify-center"
            >
              {hoveredIdx === idx && (
                <div className="absolute right-8 px-2.5 py-1 rounded-lg glass-panel-strong text-[11px] font-semibold text-[#141414] dark:text-[#F4F3EF] whitespace-nowrap shadow-md pointer-events-none">
                  {sec.label}
                </div>
              )}
              <button
                type="button"
                aria-label={`Jump to ${sec.label}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => jumpTo(sec.top)}
                className={`rounded-full transition-all cursor-pointer ${
                  isActive
                    ? "w-2.5 h-5 bg-[#2E8BFF] shadow-[0_0_10px_rgba(46,139,255,0.45)]"
                    : "w-2 h-2 bg-[#141414]/25 dark:bg-white/25 hover:bg-[#141414]/55 dark:hover:bg-white/60"
                }`}
              />
            </div>
          );
        })}
      </div>
    </aside>
  );
};
