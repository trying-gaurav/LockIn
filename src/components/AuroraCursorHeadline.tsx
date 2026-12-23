import React, { CSSProperties, useEffect, useRef, useState } from "react";

export interface AuroraCursorHeadlineProps {
  /** Main aurora accent color (--c1). Default: "#7c3aed" */
  mainColor?: string;
  /** Secondary aurora accent color (--c2). Default: "#22d3ee" */
  secondaryColor?: string;
  /** Base font size in px or CSS length (--s, recommended 12px–24px). Default: "16px" */
  size?: number | string;
  /** Animation speed multiplier (--k, recommended 0.5–2). Default: 1 */
  speed?: number;
  /** Headline text. Default: "Lanza antes. Mide todo." */
  text?: string;
  /** Top badge label. Default: "New" */
  badgeLabel?: string;
  /** Optional subtitle below the headline */
  subtitle?: string;
  /** Optional extra classes on the outer container */
  className?: string;
}

/**
 * Aurora Headline That Follows the Cursor — translated faithfully from the
 * AIMRAN Library reference into clean React + Tailwind with idle aurora drift,
 * smooth pointer & touch tracking, light/dark compatibility, accessibility,
 * and full prefers-reduced-motion support.
 */
export const AuroraCursorHeadline: React.FC<AuroraCursorHeadlineProps> = ({
  mainColor = "#7c3aed",
  secondaryColor = "#22d3ee",
  size = "16px",
  speed = 1,
  text = "Lanza antes. Mide todo.",
  badgeLabel = "New",
  subtitle = "Real-time analytics for your whole team.",
  className = "",
}) => {
  const cardRef = useRef<HTMLElement>(null);
  const headlineRef = useRef<HTMLHeadingElement>(null);
  const glowRef = useRef<HTMLElement>(null);
  const revealRef = useRef<HTMLSpanElement>(null);
  const isHotRef = useRef(false);
  const [isHot, setIsHot] = useState(false);

  const safeSize = typeof size === "number" ? `${size}px` : size;
  const safeSpeed = Math.max(0.25, Math.min(4, Number(speed) || 1));

  useEffect(() => {
    const card = cardRef.current;
    const headline = headlineRef.current;
    const glow = glowRef.current;
    const reveal = revealRef.current;
    if (!card || !headline || !glow || !reveal) return;

    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const reduce = Boolean(mq?.matches);

    const setAuroraPos = (
      cx: string,
      cy: string,
      hx: string,
      hy: string
    ) => {
      glow.style.left = cx;
      glow.style.top = cy;
      const maskVal = `radial-gradient(2.6em circle at ${hx} ${hy}, #000 20%, transparent 80%)`;
      reveal.style.webkitMaskImage = maskVal;
      reveal.style.maskImage = maskVal;
    };

    // Set calm resting position (matches final resting look for reduced motion)
    setAuroraPos("25%", "45%", "32%", "48%");

    let rafId: number | null = null;
    const startTime = performance.now();
    const cycleMs = 6000 / safeSpeed;

    const animateIdle = (now: number) => {
      if (!isHotRef.current && !reduce) {
        // Alternate 0 -> 1 -> 0 smoothly matching reference keyframes
        const raw = ((now - startTime) % (cycleMs * 2)) / cycleMs;
        const t = raw <= 1 ? raw : 2 - raw;
        const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
        const x =
          eased < 0.5
            ? 14 + (58 - 14) * (eased * 2)
            : 58 + (88 - 58) * ((eased - 0.5) * 2);
        const y =
          eased < 0.5
            ? 38 + (66 - 38) * (eased * 2)
            : 66 + (36 - 66) * ((eased - 0.5) * 2);
        setAuroraPos(`${x.toFixed(2)}%`, `${y.toFixed(2)}%`, `${x.toFixed(2)}%`, `${y.toFixed(2)}%`);
      }
      if (!reduce) {
        rafId = requestAnimationFrame(animateIdle);
      }
    };

    if (!reduce) {
      rafId = requestAnimationFrame(animateIdle);
    }

    const handlePointerMove = (e: PointerEvent) => {
      const r = card.getBoundingClientRect();
      const h = headline.getBoundingClientRect();
      if (!r.width || !h.width) return;
      isHotRef.current = true;
      setIsHot(true);
      setAuroraPos(
        `${e.clientX - r.left}px`,
        `${e.clientY - r.top}px`,
        `${e.clientX - h.left}px`,
        `${e.clientY - h.top}px`
      );
    };

    const handlePointerLeave = () => {
      isHotRef.current = false;
      setIsHot(false);
      if (reduce) {
        setAuroraPos("25%", "45%", "32%", "48%");
      }
    };

    card.addEventListener("pointermove", handlePointerMove);
    card.addEventListener("pointerdown", handlePointerMove);
    card.addEventListener("pointerleave", handlePointerLeave);
    card.addEventListener("pointercancel", handlePointerLeave);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      card.removeEventListener("pointermove", handlePointerMove);
      card.removeEventListener("pointerdown", handlePointerMove);
      card.removeEventListener("pointerleave", handlePointerLeave);
      card.removeEventListener("pointercancel", handlePointerLeave);
    };
  }, [safeSpeed]);

  const cssVars = {
    "--c1": mainColor,
    "--c2": secondaryColor,
    "--s": safeSize,
    "--k": String(safeSpeed),
  } as CSSProperties;

  return (
    <section
      ref={cardRef}
      style={{
        ...cssVars,
        fontSize: "var(--s)",
        fontFamily:
          '-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter",system-ui,sans-serif',
        boxShadow:
          "0 1.8em 3.2em -1.8em rgba(0,0,0,0.7), 0 0 4.5em -2em var(--c1)",
      }}
      className={`relative isolate grid justify-items-center gap-[1em] w-full max-w-[22em] rounded-[1.4em] overflow-hidden bg-[#0b0b10] text-white text-center px-[1.5em] pt-[2em] pb-[2.1em] [WebkitTapHighlightColor:transparent] ${className}`}
    >
      {/* Hairline inner glass rim */}
      <div
        aria-hidden="true"
        style={{ boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.11)" }}
        className="pointer-events-none absolute inset-0 z-10 rounded-[inherit]"
      />

      {/* Ambient blurred aurora glow orb */}
      <i
        ref={glowRef}
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(circle, color-mix(in srgb, var(--c1) 62%, transparent), color-mix(in srgb, var(--c2) 16%, transparent) 48%, transparent 68%)",
          transitionDuration: `${(0.4 / safeSpeed).toFixed(3)}s`,
        }}
        className={`pointer-events-none absolute -z-10 w-[15em] h-[15em] -ml-[7.5em] -mt-[7.5em] rounded-full blur-[1.1em] transition-opacity ease-[cubic-bezier(.25,.1,.25,1)] motion-reduce:transition-none ${
          isHot ? "opacity-100" : "opacity-80"
        }`}
      />

      {badgeLabel && (
        <span
          style={{ boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.13)" }}
          className="inline-flex items-center gap-[0.5em] rounded-full bg-white/[0.07] backdrop-blur-[8px] py-[0.38em] pl-[0.7em] pr-[0.85em] text-[0.72em] font-semibold text-white/85"
        >
          <i
            aria-hidden="true"
            style={{
              background: "var(--c2)",
              boxShadow: "0 0 0.6em var(--c2)",
            }}
            className="w-[0.5em] h-[0.5em] rounded-full shrink-0"
          />
          {badgeLabel}
        </span>
      )}

      <h3
        ref={headlineRef}
        className="relative m-0 text-[2.7em] font-[680] leading-[1.02] tracking-[-0.045em] cursor-default"
        style={{ textWrap: "balance" }}
      >
        <span className="text-white/[0.34]">{text}</span>
        <span
          ref={revealRef}
          aria-hidden="true"
          style={{
            backgroundImage:
              "linear-gradient(100deg, #fff 4%, var(--c2) 34%, var(--c1) 66%, #ec4899 96%)",
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
          }}
          className="pointer-events-none absolute inset-0 text-transparent"
        >
          {text}
        </span>
      </h3>

      {subtitle && (
        <p className="m-0 max-w-[19em] text-[0.86em] leading-[1.45] text-white/[0.58]">
          {subtitle}
        </p>
      )}
    </section>
  );
};

export default AuroraCursorHeadline;
