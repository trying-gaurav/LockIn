import React, { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, X } from "lucide-react";
import { CardQuoteShine } from "../CardQuoteShine";
import { PIECE_MOTION } from "../swiftpieces/motion";

interface SorryNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReadMore: () => void;
  onClickDeveloper: () => void;
  /** Main glow color (--c1). Default: "#ec4899" */
  mainColor?: string;
  /** Secondary glow color (--c2). Default: "#f97316" */
  secondaryColor?: string;
  /** Base font size in px (--s, 12 to 24). Default: 16 */
  size?: number;
  /** Animation speed multiplier (--k, 0.5 to 2). Default: 1 */
  speed?: number;
  /** Short notice message */
  text?: string;
  reducedMotion?: boolean;
}

const DEFAULT_SORRY_TEXT =
  "Almost all mocks are active and usable now — a few still have minor issues, and I’m fixing them daily. Thanks for your patience!";

export const SorryNoticeModal: React.FC<SorryNoticeModalProps> = ({
  isOpen,
  onClose,
  onReadMore,
  onClickDeveloper,
  mainColor = "#ec4899",
  secondaryColor = "#f97316",
  size = 16,
  speed = 1,
  text = DEFAULT_SORRY_TEXT,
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

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sorry-popup-title"
        >
          {/* Adaptive backdrop for both light and dark themes */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/55 dark:bg-black/72 backdrop-blur-md"
          />

          <motion.div
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94, y: 12 }
            }
            animate={
              reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={PIECE_MOTION.responsive}
            className="relative z-10 flex justify-center w-full max-w-[360px] my-auto"
          >
            <CardQuoteShine
              mainColor={mainColor}
              secondaryColor={secondaryColor}
              size={size}
              speed={speed}
              text={text}
              textId="sorry-popup-title"
              ratingLabel="LockkIn(x) status update — 5 out of 5 stars"
              avatarInitials="GS"
              authorName="Gaurav Singh"
              authorRole="Solo Creator, LockkIn(x)"
              onAuthorClick={onClickDeveloper}
              showStars={false}
              enableTextGlow={false}
              enableLiquidDistortion={true}
              reducedMotion={reducedMotion}
              topRightSlot={
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close popup"
                  className="-mr-2 -my-2 w-11 h-11 rounded-full flex items-center justify-center text-white/70 hover:text-white cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#f97316]"
                >
                  <span className="w-8 h-8 rounded-full bg-white/[0.08] border border-white/15 flex items-center justify-center hover:bg-white/[0.16] transition-colors">
                    <X className="w-4 h-4" />
                  </span>
                </button>
              }
              footerSlot={
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onReadMore}
                    className="min-h-[44px] px-3.5 rounded-xl bg-white text-[#0b0b10] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-white/90 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f97316]"
                  >
                    <span>Read More</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] px-3.5 rounded-xl bg-white/[0.08] border border-white/15 text-xs font-semibold text-white/90 hover:bg-white/[0.16] hover:text-white transition-colors cursor-pointer whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f97316]"
                  >
                    Close
                  </button>
                </div>
              }
            />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
