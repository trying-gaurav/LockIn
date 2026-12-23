import React, { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, X } from "lucide-react";
import LiquidTextHover from "../LiquidTextHover";
import { PIECE_MOTION } from "../swiftpieces/motion";

interface SorryNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReadMore: () => void;
  onClickDeveloper: () => void;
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
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sorry-popup-title"
        >
          {/* Deep frosted backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/74 backdrop-blur-lg"
          />

          {/* Pure Typography Liquid-Distortion Card (zero images) */}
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
            className="relative w-full max-w-[610px] rounded-[28px] overflow-hidden border border-white/14 bg-[#09090B] text-[#F4F3EF] shadow-[0_32px_90px_rgba(0,0,0,0.78)] flex flex-col"
          >
            {/* Floating Close (X) button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close popup"
              className="absolute top-3.5 right-3.5 z-30 w-9 h-9 rounded-full bg-white/[0.07] border border-white/15 text-white/75 hover:text-white hover:bg-white/[0.14] hover:border-white/30 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Interactive Liquid-Distorted Text Surface */}
            <div className="relative w-full h-[358px] sm:h-[388px] overflow-hidden">
              <LiquidTextHover
                eyebrow="A Note from Gaurav"
                headline="I’m truly sorry for the bumpy start."
                paragraphs={SORRY_PARAGRAPHS}
                signaturePrefix="— "
                signatureLinkText="Gaurav Singh"
                signatureSuffix=" · Solo Creator, LockkIn(x)"
                onSignatureClick={onClickDeveloper}
                resolution={9}
                cursorSize={62}
                intensity={46}
                backgroundColor="#09090B"
                reducedMotion={reducedMotion}
              />
            </div>

            {/* Clean Real DOM Action Footer */}
            <div className="relative z-10 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 px-[22px] sm:px-[34px] py-4 border-t border-white/10 bg-[#09090B]">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 rounded-xl bg-white/[0.06] border border-white/14 text-xs font-semibold text-white/78 hover:text-white hover:bg-white/[0.11] hover:border-white/25 transition-colors cursor-pointer"
              >
                Close
              </button>

              <button
                type="button"
                onClick={onReadMore}
                className="h-10 px-5 rounded-xl bg-[#F4F3EF] text-[#09090B] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-white transition-colors cursor-pointer shadow-[0_8px_24px_rgba(255,255,255,0.12)]"
              >
                <span>Read More</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
