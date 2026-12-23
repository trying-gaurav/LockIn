import React, { CSSProperties } from "react";

export interface EventTicketCardProps {
  /** Main accent color (--c1). Default: "#0071e3" */
  mainColor?: string;
  /** Secondary accent color (--c2). Default: "#8ec5ff" */
  secondaryColor?: string;
  /** Base font size in px or CSS length (--s, recommended 12px–24px). Default: "16px" */
  size?: number | string;
  /** Animation speed multiplier (--k, recommended 0.5–2). Default: 1 */
  speed?: number;
  /** Main ticket heading text. Default: "Design nights" */
  title?: string;
  /** Upper small metadata line. Default: "12 OCT · MADRID" */
  eyebrow?: string;
  /** Ticket description line. Default: "A conversation about ideas, product, and visual culture." */
  description?: string;
  /** Perforated stub primary label. Default: "20:30" */
  stubTime?: string;
  /** Perforated stub secondary label. Default: "Gate 04" */
  stubMeta?: string;
  /** Perforated stub glyph. Default: "⌁" */
  stubGlyph?: string;
  /** Optional click handler to make the ticket keyboard-interactive */
  onClick?: () => void;
  /** Optional accessible label */
  ariaLabel?: string;
  /** Optional extra classes on the outer container */
  className?: string;
}

/**
 * Event Ticket Card — translated faithfully from the AIMRAN Library reference
 * using Tailwind classes, CSS custom properties, real transparent punched notches
 * (compatible with both light & dark mode), keyboard focus, and reduced-motion support.
 */
export const EventTicketCard: React.FC<EventTicketCardProps> = ({
  mainColor = "#0071e3",
  secondaryColor = "#8ec5ff",
  size = "16px",
  speed = 1,
  title = "Design nights",
  eyebrow = "12 OCT · MADRID",
  description = "A conversation about ideas, product, and visual culture.",
  stubTime = "20:30",
  stubMeta = "Gate 04",
  stubGlyph = "⌁",
  onClick,
  ariaLabel,
  className = "",
}) => {
  const safeSize = typeof size === "number" ? `${size}px` : size;
  const safeSpeed = Math.max(0.25, Math.min(4, Number(speed) || 1));
  const transitionStyle = {
    transitionDuration: `${(0.45 / safeSpeed).toFixed(3)}s`,
    transitionTimingFunction: "cubic-bezier(.34,1.56,.64,1)",
  };

  const cssVars = {
    "--c1": mainColor,
    "--c2": secondaryColor,
    "--s": safeSize,
    "--k": String(safeSpeed),
  } as CSSProperties;

  const isInteractive = Boolean(onClick);

  const mainNotchMask: CSSProperties = {
    WebkitMaskImage:
      "radial-gradient(circle 0.65em at 100% 0, transparent 0.64em, #000 0.66em), radial-gradient(circle 0.65em at 100% 100%, transparent 0.64em, #000 0.66em)",
    WebkitMaskComposite: "source-in",
    maskImage:
      "radial-gradient(circle 0.65em at 100% 0, transparent 0.64em, #000 0.66em), radial-gradient(circle 0.65em at 100% 100%, transparent 0.64em, #000 0.66em)",
    maskComposite: "intersect",
  };

  const stubNotchMask: CSSProperties = {
    WebkitMaskImage:
      "radial-gradient(circle 0.65em at 0 0, transparent 0.64em, #000 0.66em), radial-gradient(circle 0.65em at 0 100%, transparent 0.64em, #000 0.66em)",
    WebkitMaskComposite: "source-in",
    maskImage:
      "radial-gradient(circle 0.65em at 0 0, transparent 0.64em, #000 0.66em), radial-gradient(circle 0.65em at 0 100%, transparent 0.64em, #000 0.66em)",
    maskComposite: "intersect",
  };

  return (
    <div style={cssVars} className={`inline-block max-w-full ${className}`}>
      <article
        role={isInteractive ? "button" : undefined}
        tabIndex={isInteractive ? 0 : undefined}
        aria-label={ariaLabel ?? (isInteractive ? `${title} — ${eyebrow}` : undefined)}
        onClick={onClick}
        onKeyDown={
          isInteractive
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onClick?.();
                }
              }
            : undefined
        }
        style={{
          fontSize: "var(--s)",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter",system-ui,sans-serif',
          boxShadow: "0 24px 50px -25px var(--c1)",
          ...transitionStyle,
        }}
        className={`group relative grid grid-cols-[minmax(0,1fr)_5.2em] w-[19em] max-w-full min-h-[11em] text-white transition-transform hover:-rotate-1 hover:-translate-y-1 active:-rotate-1 active:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0071e3] dark:focus-visible:outline-[#8ec5ff] motion-reduce:transition-none motion-reduce:hover:transform-none motion-reduce:active:transform-none ${
          isInteractive ? "cursor-pointer" : ""
        }`}
      >
        {/* Main ticket body with right-corner semicircular punch cutouts */}
        <div
          style={{
            background:
              "linear-gradient(145deg, color-mix(in srgb, var(--c1) 85%, #000), color-mix(in srgb, var(--c2) 60%, #000))",
            ...mainNotchMask,
          }}
          className="rounded-l-[1.5em] p-[1.35em] min-w-0"
        >
          <small className="block text-[0.62em] opacity-65 tracking-wider uppercase truncate">
            {eyebrow}
          </small>
          <h3 className="mt-[1.4em] mb-[0.4em] text-[1.35em] font-bold leading-tight">
            {title}
          </h3>
          <p className="m-0 text-[0.72em] leading-[1.45] opacity-70">
            {description}
          </p>
        </div>

        {/* Perforated stub that pulls slightly away on hover/focus/tap */}
        <aside
          aria-label={`Ticket stub: ${stubTime}, ${stubMeta}`}
          style={{
            background:
              "linear-gradient(145deg, color-mix(in srgb, var(--c1) 74%, #000), color-mix(in srgb, var(--c2) 52%, #000))",
            ...stubNotchMask,
            ...transitionStyle,
          }}
          className="relative flex flex-col items-center justify-center gap-[0.3em] rounded-r-[1.5em] border-l border-dashed border-white/45 px-2 text-center transition-transform group-hover:translate-x-[0.18em] group-active:translate-x-[0.18em] group-focus-visible:translate-x-[0.18em] motion-reduce:transition-none motion-reduce:group-hover:transform-none motion-reduce:group-active:transform-none"
        >
          <b className="text-[1.1em] font-bold leading-none">{stubTime}</b>
          <span className="text-[0.6em] opacity-65">{stubMeta}</span>
          <i className="mt-[1em] text-[1.5em] not-italic leading-none" aria-hidden="true">
            {stubGlyph}
          </i>
        </aside>
      </article>
    </div>
  );
};

export default EventTicketCard;
