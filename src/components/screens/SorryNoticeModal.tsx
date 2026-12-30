import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, X } from "lucide-react";

interface SorryNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReadMore: () => void;
  onClickDeveloper: () => void;
  /** Short notice message */
  text?: string;
  reducedMotion?: boolean;
}

const DEFAULT_SORRY_TEXT =
  "Almost all mocks are usable, though a few still have some question issues. I’m working on fixing them daily — thank you!";

// Silky compositor-only easing curves (60-120fps, zero layout thrash)
const POCKET_ENTER_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const POCKET_EXIT_EASE: [number, number, number, number] = [0.4, 0, 0.2, 1];

export const SorryNoticeModal: React.FC<SorryNoticeModalProps> = ({
  isOpen,
  onClose,
  onReadMore,
  onClickDeveloper,
  text = DEFAULT_SORRY_TEXT,
  reducedMotion = false,
}) => {
  const [visible, setVisible] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setIsClosing(false);
      setVisible(true);
    } else {
      setVisible(false);
      setIsClosing(false);
    }
  }, [isOpen]);

  const triggerExit = useCallback(
    (action: "close" | "readMore" | "developer") => {
      if (isClosing) return;
      if (reducedMotion) {
        setVisible(false);
        if (action === "readMore") onReadMore();
        else if (action === "developer") onClickDeveloper();
        else onClose();
        return;
      }

      // Smooth 2-beat exit: card glides back inside pocket while sleeve tilts & fades out
      setIsClosing(true);
      window.setTimeout(() => {
        setVisible(false);
        setIsClosing(false);
        if (action === "readMore") onReadMore();
        else if (action === "developer") onClickDeveloper();
        else onClose();
      }, 420);
    },
    [isClosing, reducedMotion, onClose, onReadMore, onClickDeveloper]
  );

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        triggerExit("close");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, triggerExit]);

  return (
    <AnimatePresence>
      {visible && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sorry-popup-title"
        >
          {/* Crisp dark matte gallery backdrop echoing the reference showcase */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: isClosing ? 0 : 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: reducedMotion ? 0.08 : isClosing ? 0.38 : 0.26,
              ease: POCKET_EXIT_EASE,
            }}
            onClick={() => triggerExit("close")}
            className="fixed inset-0 bg-black/82 dark:bg-black/88 backdrop-blur-sm"
          />

          {/* Pure vector library pocket container — razor sharp at 2K, 4K, and Retina DPI */}
          <motion.div
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.9, y: 28, rotate: -5.5 }
            }
            animate={
              reducedMotion
                ? { opacity: isClosing ? 0 : 1 }
                : isClosing
                ? { opacity: 0, scale: 0.89, y: 34, rotate: -6.5 }
                : { opacity: 1, scale: 1, y: 0, rotate: -2.2 }
            }
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.89, y: 34, rotate: -6.5 }
            }
            transition={{
              duration: reducedMotion ? 0.1 : isClosing ? 0.36 : 0.54,
              delay: isClosing ? 0.06 : 0,
              ease: isClosing ? POCKET_EXIT_EASE : POCKET_ENTER_EASE,
            }}
            className="relative z-10 w-[min(calc(100vw-1.25rem),456px)] aspect-[400/540] my-auto select-none"
            style={{
              transformOrigin: "50% 60%",
              willChange: "transform, opacity",
            }}
          >
            {/* 1. Back yellow folder tab peeking above-right (pure vector SVG) */}
            <svg
              viewBox="0 0 400 540"
              fill="none"
              aria-hidden="true"
              shapeRendering="geometricPrecision"
              className="pointer-events-none absolute inset-0 w-full h-full drop-shadow-[0_28px_56px_rgba(0,0,0,0.62)]"
            >
              <path
                d="M 26 122 L 348 82 Q 382 78 385 112 L 389 470 Q 390 508 352 512 L 60 526 Q 22 528 20 490 Z"
                fill="#FBE74C"
                stroke="#141414"
                strokeWidth="1.35"
              />
            </svg>

            {/* 2. Rear white ruled index card (counter-tilted slightly behind primary card) */}
            <motion.div
              initial={reducedMotion ? undefined : { y: 30, opacity: 0.8 }}
              animate={
                reducedMotion
                  ? undefined
                  : isClosing
                  ? { y: 52, rotate: 0.8, opacity: 0.9 }
                  : { y: 0, rotate: 1.8, opacity: 1 }
              }
              transition={{
                duration: reducedMotion ? 0.08 : isClosing ? 0.24 : 0.62,
                delay: isClosing ? 0 : 0.06,
                ease: isClosing ? POCKET_EXIT_EASE : POCKET_ENTER_EASE,
              }}
              aria-hidden="true"
              className="pointer-events-none absolute left-[11%] top-[2%] w-[79%] h-[62%] bg-white border-[1.25px] border-[#141414] overflow-hidden"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(to bottom, transparent 0px, transparent 22px, #8EB5C6 22px, #8EB5C6 23px)",
                backgroundPosition: "0 18px",
                willChange: "transform",
              }}
            />

            {/* 3. Clip boundary so the sliding front card stays cleanly inside the pocket */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <div className="absolute left-[3.5%] top-[0%] w-[86%] h-[86%] overflow-hidden">
                {/* Primary white ruled library checkout card (slides smoothly up on open, down on cut) */}
                <motion.article
                  initial={
                    reducedMotion
                      ? undefined
                      : { y: 46, rotate: 0.6 }
                  }
                  animate={
                    reducedMotion
                      ? undefined
                      : isClosing
                      ? { y: 74, rotate: 0.4 }
                      : { y: 0, rotate: -1.2 }
                  }
                  transition={{
                    duration: reducedMotion ? 0.08 : isClosing ? 0.26 : 0.66,
                    delay: isClosing ? 0 : 0.08,
                    ease: isClosing ? POCKET_EXIT_EASE : POCKET_ENTER_EASE,
                  }}
                  className="pointer-events-auto relative left-[2%] top-[4.8%] w-[95%] h-[83%] bg-white border-[1.25px] border-[#141414] text-[#141414] shadow-[0_6px_18px_rgba(0,0,0,0.08)] overflow-hidden"
                  style={{
                    fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                    willChange: "transform",
                  }}
                >
                  {/* Crisp vector sky-blue ruled background lines */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundImage:
                        "linear-gradient(to right, transparent 0%, transparent 30%, #7AA9BE 30%, #7AA9BE calc(30% + 1px), transparent calc(30% + 1px)), repeating-linear-gradient(to bottom, transparent 0px, transparent 22px, #85B1C4 22px, #85B1C4 23px)",
                      backgroundPosition: "0 0, 0 28px",
                    }}
                  />

                  <div className="relative z-10 flex flex-col px-3 sm:px-4 pt-2.5 sm:pt-3 pb-1">
                    {/* Top wide-tracked kicker */}
                    <div className="text-[8.5px] sm:text-[10px] font-medium tracking-[0.14em] uppercase text-[#141414]/85 text-right pr-8">
                      A quick status update
                    </div>

                    {/* Two-line typewriter title */}
                    <div className="mt-1.5 sm:mt-2 text-[14.5px] sm:text-[18px] font-semibold leading-[1.18] tracking-[-0.025em] text-[#141414]">
                      <div>Almost all mocks</div>
                      <div>are active &amp; usable</div>
                    </div>

                    {/* Mixed editorial sub-line (matching SALON 1.0 MADRID) */}
                    <div className="mt-1.5 sm:mt-2 flex items-baseline gap-1.5 border-b border-[#7AA9BE] pb-1">
                      <span
                        className="text-[10.5px] sm:text-[12.5px] font-extrabold tracking-[0.04em] uppercase"
                        style={{
                          fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
                        }}
                      >
                        LOCKKIN(X)
                      </span>
                      <span className="text-[12.5px] sm:text-[15px] font-semibold tracking-tight text-[#141414]">
                        NOTICE
                      </span>
                    </div>

                    {/* Column headers matching DATE | ROOM */}
                    <div className="grid grid-cols-[30%_70%] items-center pt-1 pb-0.5 text-[8.5px] sm:text-[10px] font-semibold tracking-[0.12em] uppercase text-[#141414]/85 border-b border-[#7AA9BE]">
                      <span>By</span>
                      <span className="pl-2.5">Status Note</span>
                    </div>

                    {/* Two-column library body — enlarged, crisp & completely above diagonal pocket */}
                    <div className="grid grid-cols-[30%_70%] pt-1.5 sm:pt-2 items-start">
                      <div className="pr-1.5 text-center leading-tight">
                        <button
                          type="button"
                          onClick={() => triggerExit("developer")}
                          className="group inline-flex flex-col items-center cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#141414] rounded px-0.5"
                        >
                          <span className="text-[10.5px] sm:text-[12px] font-semibold text-[#141414] group-hover:underline">
                            Gaurav
                          </span>
                          <span
                            aria-hidden="true"
                            className="block w-[1px] h-2.5 bg-[#141414]/70 my-0.5"
                          />
                          <span className="text-[10.5px] sm:text-[12px] font-semibold text-[#141414] group-hover:underline">
                            Singh
                          </span>
                          <span className="mt-1 text-[8.5px] sm:text-[9.5px] font-bold tracking-[0.06em] uppercase text-[#141414]/85">
                            IITian
                          </span>
                          <span className="text-[8px] sm:text-[9px] text-[#141414]/70">
                            Creator
                          </span>
                        </button>
                      </div>

                      <p
                        id="sorry-popup-title"
                        className="pl-2.5 text-[11.5px] sm:text-[14.5px] font-medium leading-[1.32] tracking-[-0.015em] text-[#141414] select-text"
                      >
                        {text}
                      </p>
                    </div>
                  </div>
                </motion.article>
              </div>
            </div>

            {/* 4. Close (X) button tucked cleanly at the top-right corner of the white card */}
            <button
              type="button"
              onClick={() => triggerExit("close")}
              aria-label="Close popup"
              className="absolute top-[4%] right-[13.5%] z-30 w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center text-[#141414]/85 hover:text-[#141414] hover:bg-black/[0.08] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#141414]"
            >
              <X className="w-4 h-4" strokeWidth={2.2} />
            </button>

            {/* 5. Front diagonal yellow library pocket sleeve (razor-sharp vector SVG!) */}
            <div className="pointer-events-none absolute inset-0 z-20">
              <svg
                viewBox="0 0 400 540"
                fill="none"
                aria-hidden="true"
                shapeRendering="geometricPrecision"
                className="absolute inset-0 w-full h-full drop-shadow-[0_-5px_14px_rgba(0,0,0,0.09)]"
              >
                <path
                  d="M 16 392 L 32 392 L 336 306 L 385 306 L 389 472 Q 390 508 352 512 L 60 526 Q 22 528 20 490 L 16 392 Z"
                  fill="#FBE74C"
                  stroke="#141414"
                  strokeWidth="1.35"
                  strokeLinejoin="round"
                />
                {/* Crisp horizontal library hairline along lower pocket base */}
                <line
                  x1="44"
                  y1="499"
                  x2="362"
                  y2="484"
                  stroke="#141414"
                  strokeWidth="1.15"
                  strokeLinecap="round"
                />
              </svg>

              {/* Editorial typography sitting cleanly on the yellow front pocket */}
              <div className="absolute inset-0 flex flex-col justify-end pb-[10%] px-[8%] sm:px-[10%]">
                <div className="text-center text-[#141414] mb-2 sm:mb-3 pl-[16%] sm:pl-[20%]">
                  <div
                    className="text-[14px] sm:text-[18px] italic font-bold leading-none tracking-tight translate-x-1"
                    style={{
                      fontFamily: '"STIX Two Text", Georgia, serif',
                    }}
                  >
                    The
                  </div>
                  <div
                    className="mt-0.5 flex flex-col items-center uppercase font-extrabold leading-[0.84] tracking-[0.04em]"
                    style={{
                      fontFamily: '"Barlow Condensed", "Plus Jakarta Sans", sans-serif',
                    }}
                  >
                    <span className="text-[32px] sm:text-[44px]">QUICK</span>
                    <span className="text-[32px] sm:text-[44px]">NOTE</span>
                  </div>
                </div>

                {/* Interactive crisp pill actions nested neatly above the bottom rule */}
                <div className="pointer-events-auto flex items-center justify-center sm:justify-between gap-2">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => triggerExit("readMore")}
                      className="min-h-[44px] px-4 sm:px-5 rounded-full bg-[#141414] text-[#FBE74C] text-[11.5px] sm:text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#141414]/88 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
                    >
                      <span>Read More</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerExit("close")}
                      className="min-h-[44px] px-3.5 sm:px-4 rounded-full border-[1.35px] border-[#141414] text-[#141414] text-[11.5px] sm:text-[12.5px] font-semibold hover:bg-[#141414]/10 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
                    >
                      Close
                    </button>
                  </div>

                  <span
                    className="hidden sm:inline-block text-[16px] italic font-bold text-[#141414] whitespace-nowrap shrink-0 pr-1"
                    style={{
                      fontFamily: '"STIX Two Text", Georgia, serif',
                    }}
                  >
                    lockkin(x)
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
