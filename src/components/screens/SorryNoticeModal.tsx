import React, { CSSProperties, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, X } from "lucide-react";
import { PIECE_MOTION } from "../swiftpieces/motion";
import LiquidTextHover from "../LiquidTextHover";

interface SorryNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReadMore: () => void;
  onClickDeveloper: () => void;
  /** Main aurora glow color (--c1). Default: "#7c3aed" */
  mainColor?: string;
  /** Secondary aurora glow color (--c2). Default: "#22d3ee" */
  secondaryColor?: string;
  /** Animation speed multiplier (--k). Default: 1 */
  speed?: number;
  reducedMotion?: boolean;
}

const SORRY_PARAGRAPHS = [
  {
    text: "I’m building LockkIn(x) completely solo — learning coding and design step by step to give you a fast, honest JEE workspace.",
  },
  {
    text: "A few mocks and PYQs still have issues right now. I’m fixing them every day so every rupee you spend feels genuinely worth it. Thank you for your patience and support.",
    highlight: "every rupee you spend feels genuinely worth it",
  },
];

export const SorryNoticeModal: React.FC<SorryNoticeModalProps> = ({
  isOpen,
  onClose,
  onReadMore,
  onClickDeveloper,
  mainColor = "#7c3aed",
  secondaryColor = "#22d3ee",
  speed = 1,
  reducedMotion = false,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const safeSpeed = Math.max(0.25, Math.min(4, Number(speed) || 1));

  const ticketTiming: CSSProperties = {
    transitionDuration: `${(0.45 / safeSpeed).toFixed(3)}s`,
    transitionTimingFunction: "cubic-bezier(.34,1.56,.64,1)",
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sorry-popup-title"
        >
          {/* Frosted backdrop visible right through the ticket's semicircular cutout notches */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/72 backdrop-blur-lg"
          />

          {/* Black-Themed Event Ticket Popup with Cursor-Following Aurora Headline */}
          <motion.div
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.95, y: 14 }
            }
            animate={
              reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 10 }
            }
            transition={PIECE_MOTION.responsive}
            style={
              {
                "--c1": mainColor,
                "--c2": secondaryColor,
                "--k": String(safeSpeed),
              } as CSSProperties
            }
            className="relative w-full max-w-[760px] my-auto"
          >
            <article
              style={{
                fontFamily:
                  '-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter",system-ui,sans-serif',
                filter:
                  "drop-shadow(0 28px 50px rgba(0, 0, 0, 0.72)) drop-shadow(0 0 36px rgba(124, 58, 237, 0.22))",
                ...ticketTiming,
              }}
              className="group relative grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_172px] w-full text-white transition-transform md:hover:-rotate-[0.6deg] md:hover:-translate-y-1 motion-reduce:transition-none motion-reduce:md:hover:transform-none"
            >
              {/* Floating Close (X) button — >= 44px touch target */}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close popup"
                className="absolute top-1.5 right-1.5 md:top-2 md:right-2 z-30 w-11 h-11 rounded-full flex items-center justify-center text-white/75 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#22d3ee] cursor-pointer"
              >
                <span className="w-8 h-8 rounded-full bg-white/[0.08] backdrop-blur-md border border-white/15 flex items-center justify-center hover:bg-white/[0.16] transition-colors">
                  <X className="w-4 h-4" />
                </span>
              </button>

              {/* Main Black Ticket Body with WebGL Liquid Distortion + Aurora Cursor Glow */}
              <div className="relative overflow-hidden rounded-t-[24px] md:rounded-l-[24px] md:rounded-tr-none h-[368px] sm:h-[386px] md:h-[404px] bg-[#0b0b10] [mask-image:radial-gradient(circle_11px_at_0_100%,transparent_10.5px,#000_11.5px),radial-gradient(circle_11px_at_100%_100%,transparent_10.5px,#000_11.5px)] [mask-composite:intersect] [-webkit-mask-image:radial-gradient(circle_11px_at_0_100%,transparent_10.5px,#000_11.5px),radial-gradient(circle_11px_at_100%_100%,transparent_10.5px,#000_11.5px)] [-webkit-mask-composite:source-in] md:[mask-image:radial-gradient(circle_12px_at_100%_0,transparent_11.5px,#000_12.5px),radial-gradient(circle_12px_at_100%_100%,transparent_11.5px,#000_12.5px)] md:[-webkit-mask-image:radial-gradient(circle_12px_at_100%_0,transparent_11.5px,#000_12.5px),radial-gradient(circle_12px_at_100%_100%,transparent_11.5px,#000_12.5px)]">
                {/* Hairline inner glass rim */}
                <div
                  aria-hidden="true"
                  style={{ boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.11)" }}
                  className="pointer-events-none absolute inset-0 z-10 rounded-[inherit]"
                />

                <LiquidTextHover
                  eyebrow="A note from Gaurav"
                  headline="I’m truly sorry for the bumpy start."
                  paragraphs={SORRY_PARAGRAPHS}
                  signaturePrefix="— "
                  signatureLinkText="Gaurav Singh"
                  signatureSuffix=" · Solo Creator, LockkIn(x)"
                  onSignatureClick={onClickDeveloper}
                  resolution={9}
                  cursorSize={54}
                  intensity={30}
                  backgroundColor="#0b0b10"
                  auroraMode={true}
                  auroraMainColor={mainColor}
                  auroraSecondaryColor={secondaryColor}
                  speed={safeSpeed}
                  reducedMotion={reducedMotion}
                />
              </div>

              {/* Matching Black Perforated Stub — pulls slightly away on hover/focus */}
              <aside
                style={ticketTiming}
                aria-label="Popup actions"
                className="relative flex flex-col sm:flex-row md:flex-col items-center justify-between md:justify-center gap-3 md:gap-4 rounded-b-[24px] md:rounded-r-[24px] md:rounded-bl-none border-t md:border-t-0 md:border-l border-dashed border-white/25 bg-[#0e0e15] px-4 py-4 md:px-4 md:py-7 text-center transition-transform md:group-hover:translate-x-[5px] md:group-focus-within:translate-x-[5px] motion-reduce:transition-none motion-reduce:md:group-hover:transform-none [mask-image:radial-gradient(circle_11px_at_0_0,transparent_10.5px,#000_11.5px),radial-gradient(circle_11px_at_100%_0,transparent_10.5px,#000_11.5px)] [mask-composite:intersect] [-webkit-mask-image:radial-gradient(circle_11px_at_0_0,transparent_10.5px,#000_11.5px),radial-gradient(circle_11px_at_100%_0,transparent_10.5px,#000_11.5px)] [-webkit-mask-composite:source-in] md:[mask-image:radial-gradient(circle_12px_at_0_0,transparent_11.5px,#000_12.5px),radial-gradient(circle_12px_at_0_100%,transparent_11.5px,#000_12.5px)] md:[-webkit-mask-image:radial-gradient(circle_12px_at_0_0,transparent_11.5px,#000_12.5px),radial-gradient(circle_12px_at_0_100%,transparent_11.5px,#000_12.5px)]"
              >
                {/* Hairline inner glass rim */}
                <div
                  aria-hidden="true"
                  style={{ boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.09)" }}
                  className="pointer-events-none absolute inset-0 rounded-[inherit]"
                />

                {/* Ticket Stub Meta */}
                <div className="flex flex-row sm:flex-col items-baseline sm:items-start md:items-center gap-2 sm:gap-0.5 md:gap-1 min-w-0">
                  <b className="text-[18px] md:text-[22px] font-bold leading-none tracking-tight text-white">
                    2026
                  </b>
                  <span className="text-[10.5px] uppercase tracking-[0.14em] text-white/55 whitespace-nowrap">
                    Solo Build
                  </span>
                  <i
                    aria-hidden="true"
                    className="hidden md:block mt-3 text-[28px] not-italic leading-none text-white/80"
                  >
                    ⌁
                  </i>
                </div>

                {/* Action Buttons — >= 44px touch targets */}
                <div className="grid grid-cols-2 sm:flex sm:flex-row md:flex-col items-center gap-2 w-full sm:w-auto md:w-full md:mt-4 shrink-0">
                  <button
                    type="button"
                    onClick={onReadMore}
                    className="h-11 px-4 md:w-full rounded-xl bg-white text-[#0b0b10] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-white/90 transition-colors cursor-pointer whitespace-nowrap shadow-[0_8px_22px_rgba(0,0,0,0.35)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22d3ee]"
                  >
                    <span>Read More</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    className="h-11 px-3.5 md:w-full rounded-xl bg-white/[0.07] border border-white/15 text-xs font-semibold text-white/85 hover:bg-white/[0.14] hover:text-white transition-colors cursor-pointer whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22d3ee]"
                  >
                    Close
                  </button>
                </div>
              </aside>
            </article>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
