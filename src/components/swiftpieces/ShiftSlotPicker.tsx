import React, { useMemo } from "react";
import { motion } from "framer-motion";
import { ShiftOption } from "../../data/jeeTypes";
import { PIECE_MOTION } from "./motion";

interface ShiftSlotPickerProps {
  slots: ShiftOption[];
  selectedCode: string;
  onSelect: (code: string) => void;
  reducedMotion?: boolean;
}

/**
 * Date-wise shift shortlist picker inspired by SwiftPieces TimeSlotPicker:
 * grouped session pills with spring-physics glass highlight & touch-safe hit targets.
 */
export const ShiftSlotPicker: React.FC<ShiftSlotPickerProps> = ({
  slots,
  selectedCode,
  onSelect,
  reducedMotion = false,
}) => {
  const groupedSessions = useMemo(() => {
    const groups = new Map<string, ShiftOption[]>();
    const safeSlots = Array.isArray(slots) ? slots : [];
    for (const slot of safeSlots) {
      if (!slot) continue;
      const key = slot.sessionLabel || "Exam Shifts";
      const list = groups.get(key) ?? [];
      list.push(slot);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [slots]);

  return (
    <div className="space-y-4">
      {groupedSessions.map(([sessionTitle, groupSlots]) => (
        <div key={sessionTitle} className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#141414]/55 dark:text-[#F4F3EF]/55">
              {sessionTitle}
            </span>
            <span className="font-mono-num text-[11px] text-[#2E8BFF] font-semibold">
              {groupSlots.length} {groupSlots.length === 1 ? "Shift" : "Shifts"}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {groupSlots.map((slot) => {
              const active = slot.code === selectedCode;
              const isAvailable = slot.available === true;
              const isPdfOnly = isAvailable && slot.slotKind === "pdf-omr";
              const isAdvScan = isAvailable && slot.slotKind === "adv-scan";
              const hasSlotKey =
                (slot.withAns ?? 0) > 0 || (slot.answerKeyCount ?? 0) > 0;
              const isAdvScanKeyReady = isAdvScan && hasSlotKey;
              const isAdvScanPending = isAdvScan && !hasSlotKey;
              const isAdvPractice =
                isAvailable && slot.slotKind === "adv-practice";
              const isAmberMode = isPdfOnly || isAdvScanPending || isAdvPractice;
              return (
                <motion.button
                  key={slot.code}
                  type="button"
                  onClick={() => onSelect(slot.code)}
                  whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                  transition={PIECE_MOTION.tight}
                  className={`relative rounded-xl px-3 py-2.5 text-left border transition-colors cursor-pointer touch-manipulation overflow-hidden ${
                    active
                      ? isAmberMode
                        ? "border-[#FFC21A] text-[#141414]"
                        : isAvailable
                        ? "border-[#2E8BFF] text-white"
                        : "border-black/25 dark:border-white/25 text-[#141414] dark:text-[#F4F3EF]"
                      : isAmberMode
                      ? "border-[#FFC21A]/35 bg-[#FFC21A]/[0.06] dark:bg-[#FFC21A]/[0.08] text-[#141414] dark:text-[#F4F3EF] hover:border-[#FFC21A]/65"
                      : isAvailable
                      ? "border-[#00C4A7]/35 bg-[#00C4A7]/[0.06] dark:bg-[#00C4A7]/[0.08] text-[#141414] dark:text-[#F4F3EF] hover:border-[#2E8BFF]/55"
                      : "border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.025] text-[#141414]/60 dark:text-[#F4F3EF]/55 hover:border-black/20 dark:hover:border-white/20"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="shift-slot-pill"
                      transition={PIECE_MOTION.responsive}
                      className={`absolute inset-0 rounded-xl ${
                        isAmberMode
                          ? "bg-[#FFC21A] shadow-[0_8px_20px_rgba(255,194,26,0.28)]"
                          : isAvailable
                          ? "bg-[#2E8BFF] shadow-[0_8px_20px_rgba(46,139,255,0.28)]"
                          : "bg-black/10 dark:bg-white/12"
                      }`}
                    />
                  )}
                  <div className="relative z-10 flex flex-col">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono-num text-xs font-bold leading-tight truncate flex items-center gap-1.5">
                        {isAvailable && (
                          <span
                            aria-label={
                              isAdvScanKeyReady
                                ? "Full page scan viewer (key ready)"
                                : isAdvScanPending
                                ? "Full page scan viewer (key pending)"
                                : isAdvPractice
                                ? "Cropped practice mode"
                                : isPdfOnly
                                ? "PDF and OMR mode"
                                : "Full CBT ready"
                            }
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isAmberMode
                                ? active
                                  ? "bg-[#141414]"
                                  : "bg-[#FFC21A]"
                                : active
                                ? "bg-[#00E5BE]"
                                : "bg-[#00C4A7]"
                            }`}
                          />
                        )}
                        <span className="truncate">{slot.dateLabel}</span>
                      </span>
                      {isAvailable && slot.free ? (
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${
                            active
                              ? "bg-white/20 text-white"
                              : "bg-[#00C4A7]/18 text-[#00A88F] dark:text-[#00C4A7]"
                          }`}
                        >
                          Free
                        </span>
                      ) : isAdvScan ? (
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${
                            isAdvScanKeyReady
                              ? active
                                ? "bg-white/20 text-white"
                                : "bg-[#00C4A7]/18 text-[#00A88F] dark:text-[#00C4A7]"
                              : active
                              ? "bg-black/15 text-[#141414]"
                              : "bg-[#FFC21A]/20 text-[#9A6B00] dark:text-[#FFC21A]"
                          }`}
                        >
                          Scan
                        </span>
                      ) : isAdvPractice ? (
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${
                            active
                              ? "bg-black/15 text-[#141414]"
                              : "bg-[#FFC21A]/20 text-[#9A6B00] dark:text-[#FFC21A]"
                          }`}
                        >
                          Cropped
                        </span>
                      ) : isAvailable && !isPdfOnly ? (
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${
                            active
                              ? "bg-white/20 text-white"
                              : "bg-[#00C4A7]/18 text-[#00A88F] dark:text-[#00C4A7]"
                          }`}
                        >
                          CBT
                        </span>
                      ) : isPdfOnly ? (
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${
                            active
                              ? "bg-black/15 text-[#141414]"
                              : "bg-[#FFC21A]/20 text-[#9A6B00] dark:text-[#FFC21A]"
                          }`}
                        >
                          PDF
                        </span>
                      ) : null}
                    </div>
                    <span
                      className={`text-[11px] mt-0.5 truncate ${
                        active && isAmberMode
                          ? "text-[#141414]/80 font-semibold"
                          : active && isAvailable
                          ? "text-white/90 font-semibold"
                          : isAvailable
                          ? "text-[#141414]/70 dark:text-[#F4F3EF]/70 font-medium"
                          : "text-[#141414]/45 dark:text-[#F4F3EF]/40"
                      }`}
                    >
                      {slot.shiftLabel}
                      {!isAvailable
                        ? " · Coming soon"
                        : isAdvScanKeyReady
                        ? ` · Scan + Auto-grade · ${slot.answerKeyCount ?? slot.withAns} keys`
                        : isAdvScanPending
                        ? " · Full Page Scan · Key pending"
                        : isAdvPractice
                        ? " · Key pending"
                        : slot.advMode === "cropped" && (slot.withAns ?? 0) > 0
                        ? slot.questionCount && (slot.withAns ?? 0) < slot.questionCount
                          ? ` · Partial key (${slot.withAns}/${slot.questionCount})`
                          : " · Cropped · Auto-graded"
                        : ""}
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
