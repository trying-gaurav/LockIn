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
              return (
                <motion.button
                  key={slot.code}
                  type="button"
                  onClick={() => onSelect(slot.code)}
                  whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                  transition={PIECE_MOTION.tight}
                  className={`relative rounded-xl px-3 py-2.5 text-left border transition-colors cursor-pointer touch-manipulation overflow-hidden ${
                    active
                      ? "border-[#2E8BFF] text-white"
                      : "border-black/8 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] text-[#141414] dark:text-[#F4F3EF] hover:border-[#2E8BFF]/45"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="shift-slot-pill"
                      transition={PIECE_MOTION.responsive}
                      className="absolute inset-0 bg-[#2E8BFF] rounded-xl shadow-[0_8px_20px_rgba(46,139,255,0.28)]"
                    />
                  )}
                  <div className="relative z-10 flex flex-col">
                    <span className="font-mono-num text-xs font-bold leading-tight truncate">
                      {slot.dateLabel}
                    </span>
                    <span
                      className={`text-[11px] mt-0.5 truncate ${
                        active
                          ? "text-white/90 font-semibold"
                          : "text-[#141414]/60 dark:text-[#F4F3EF]/60"
                      }`}
                    >
                      {slot.shiftLabel}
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
