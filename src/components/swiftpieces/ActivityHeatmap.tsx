import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Flame } from "lucide-react";
import { PIECE_MOTION } from "./motion";

export interface HeatmapDayItem {
  dateKey: string; // YYYY-MM-DD
  dateLabel: string;
  value: number;
  level: 0 | 1 | 2 | 3 | 4;
  isToday: boolean;
  isFuture: boolean;
  monthLabel?: string;
}

interface ActivityHeatmapProps {
  dailyMinutes: Record<string, number>; // YYYY-MM-DD -> minutes or score count
  weeks?: number;
  unitSuffix?: string;
  accentHex?: string;
  reducedMotion?: boolean;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const ActivityHeatmap: React.FC<ActivityHeatmapProps> = ({
  dailyMinutes,
  weeks = 20,
  unitSuffix = "min",
  accentHex = "#2E8BFF",
  reducedMotion = false,
}) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const model = useMemo(() => {
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const todayKey = toLocalDateKey(today);

    // End column is current week (Sunday = 0 ... Saturday = 6)
    const todayWeekday = today.getDay();
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - todayWeekday - (weeks - 1) * 7);

    const gridCols: HeatmapDayItem[][] = [];
    const nonZeroValues: number[] = [];

    for (let w = 0; w < weeks; w++) {
      for (let d = 0; d < 7; d++) {
        const cur = new Date(startDate);
        cur.setDate(startDate.getDate() + w * 7 + d);
        const key = toLocalDateKey(cur);
        const isFuture = cur.getTime() > today.getTime() && key !== todayKey;
        const val = !isFuture ? Math.max(0, dailyMinutes[key] ?? 0) : 0;
        if (val > 0) nonZeroValues.push(val);
      }
    }

    const sorted = [...nonZeroValues].sort((a, b) => a - b);
    const maxVal = sorted[sorted.length - 1] ?? 0;
    const q1 = sorted[Math.floor((sorted.length - 1) * 0.25)] ?? 0;
    const q2 = sorted[Math.floor((sorted.length - 1) * 0.5)] ?? 0;
    const q3 = sorted[Math.floor((sorted.length - 1) * 0.75)] ?? 0;

    const getLevel = (v: number): 0 | 1 | 2 | 3 | 4 => {
      if (v <= 0 || maxVal <= 0) return 0;
      if (v >= maxVal) return 4;
      if (v <= q1) return 1;
      if (v <= q2) return 2;
      return v <= q3 ? 3 : 4;
    };

    let activeDays = 0;
    let longestStreak = 0;
    let runningStreak = 0;

    for (let w = 0; w < weeks; w++) {
      const col: HeatmapDayItem[] = [];
      for (let d = 0; d < 7; d++) {
        const cur = new Date(startDate);
        cur.setDate(startDate.getDate() + w * 7 + d);
        const key = toLocalDateKey(cur);
        const isToday = key === todayKey;
        const isFuture = cur.getTime() > today.getTime() && !isToday;
        const val = !isFuture ? Math.max(0, dailyMinutes[key] ?? 0) : 0;
        const level = getLevel(val);

        if (!isFuture) {
          if (val > 0) {
            activeDays++;
            runningStreak++;
            longestStreak = Math.max(longestStreak, runningStreak);
          } else {
            runningStreak = 0;
          }
        }

        const dateLabel = isToday
          ? "Today"
          : cur.toLocaleDateString("en-IN", {
              weekday: "short",
              month: "short",
              day: "numeric",
            });

        const monthLabel =
          cur.getDate() === 1 || (w === 0 && d === 0)
            ? cur.toLocaleDateString("en-IN", { month: "short" })
            : undefined;

        col.push({
          dateKey: key,
          dateLabel,
          value: val,
          level,
          isToday,
          isFuture,
          monthLabel,
        });
      }
      gridCols.push(col);
    }

    // Current streak walking backward from today (or yesterday if today is 0 so streak stays alive)
    let cursor = new Date(today);
    if ((dailyMinutes[todayKey] ?? 0) <= 0) {
      cursor.setDate(cursor.getDate() - 1);
    }
    let currentStreak = 0;
    while (currentStreak < 3650) {
      const k = toLocalDateKey(cursor);
      if ((dailyMinutes[k] ?? 0) > 0) {
        currentStreak++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    longestStreak = Math.max(longestStreak, currentStreak);

    return {
      gridCols,
      activeDays,
      currentStreak,
      longestStreak,
    };
  }, [dailyMinutes, weeks]);

  const activeKey = hoveredKey ?? selectedKey;
  const activeDay = useMemo(() => {
    if (!activeKey) return null;
    for (const col of model.gridCols) {
      const found = col.find((c) => c.dateKey === activeKey);
      if (found) return found;
    }
    return null;
  }, [activeKey, model.gridCols]);

  const getCellStyle = (level: 0 | 1 | 2 | 3 | 4): React.CSSProperties => {
    if (level === 0) return {};
    const opacityMap = { 1: 0.28, 2: 0.5, 3: 0.74, 4: 1 } as const;
    return {
      backgroundColor: accentHex,
      opacity: opacityMap[level],
    };
  };

  return (
    <div className="glass-panel-strong rounded-[24px] p-5 sm:p-6">
      {/* Streak Summary Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full glass-panel text-xs font-semibold text-[#141414]/70 dark:text-[#F4F3EF]/70 mb-2">
            <Flame
              className="w-3.5 h-3.5"
              style={{
                color: model.currentStreak > 0 ? "#FF2A1F" : undefined,
                fill: model.currentStreak > 0 ? "#FF2A1F" : "none",
              }}
            />
            <span>Current streak</span>
          </div>
          {model.activeDays > 0 || model.currentStreak > 0 ? (
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono-num text-4xl font-bold text-[#141414] dark:text-[#F4F3EF] leading-none">
                {model.currentStreak}
              </span>
              <span className="text-sm font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
                {model.currentStreak === 1 ? "day" : "days"}
              </span>
            </div>
          ) : (
            <div className="font-display text-xl font-bold text-[#141414]/55 dark:text-[#F4F3EF]/55">
              No activity yet
            </div>
          )}
        </div>

        <div className="flex items-center gap-5">
          <div>
            <div className="font-mono-num text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
              {model.longestStreak} {model.longestStreak === 1 ? "day" : "days"}
            </div>
            <div className="text-[11px] font-medium text-[#141414]/55 dark:text-[#F4F3EF]/55">
              Longest streak
            </div>
          </div>
          <div className="h-8 w-px bg-black/10 dark:bg-white/12" />
          <div>
            <div className="font-mono-num text-lg font-bold text-[#141414] dark:text-[#F4F3EF]">
              {model.activeDays} {model.activeDays === 1 ? "day" : "days"}
            </div>
            <div className="text-[11px] font-medium text-[#141414]/55 dark:text-[#F4F3EF]/55">
              Active ({weeks}w)
            </div>
          </div>
        </div>
      </div>

      {/* Selected / Hovered Callout Bar */}
      <div className="min-h-[34px] mb-3 flex items-center justify-between gap-3">
        {activeDay ? (
          <motion.div
            key={activeDay.dateKey}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={PIECE_MOTION.tight}
            className="glass-panel px-3 py-1.5 rounded-full inline-flex items-center gap-2 text-xs font-medium text-[#141414] dark:text-[#F4F3EF]"
          >
            <span
              className="w-2.5 h-2.5 rounded-[3px] bg-black/12 dark:bg-white/12 shrink-0"
              style={getCellStyle(activeDay.level)}
            />
            <span className="font-semibold">{activeDay.dateLabel}</span>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <span className="font-mono-num font-bold">
              {activeDay.value > 0
                ? `${Math.round(activeDay.value)} ${unitSuffix}`
                : "No activity"}
            </span>
          </motion.div>
        ) : (
          <span className="text-[11px] text-[#141414]/50 dark:text-[#F4F3EF]/50">
            Hover or tap any day square to inspect daily practice time
          </span>
        )}
      </div>

      {/* 20-Week Grid */}
      <div className="overflow-x-auto no-scrollbar pb-1">
        <div className="inline-flex items-start gap-2 min-w-full">
          {/* Weekday Labels */}
          <div className="flex flex-col justify-between pt-5 h-[132px] text-[10px] font-semibold text-[#141414]/45 dark:text-[#F4F3EF]/45 select-none shrink-0 pr-1">
            <span>Mon</span>
            <span>Wed</span>
            <span>Fri</span>
          </div>

          {/* Columns */}
          <div className="grid grid-flow-col auto-cols-fr gap-1.5 flex-1">
            {model.gridCols.map((col, wIdx) => {
              const headerMonth = col.find((d) => d.monthLabel)?.monthLabel;
              return (
                <div key={wIdx} className="flex flex-col gap-1.5">
                  <div className="h-4 text-[10px] font-semibold text-[#141414]/45 dark:text-[#F4F3EF]/45 leading-none truncate">
                    {headerMonth ?? ""}
                  </div>
                  {col.map((cell) => {
                    if (cell.isFuture) {
                      return (
                        <div
                          key={cell.dateKey}
                          className="w-full aspect-square min-w-[12px] max-w-[20px]"
                        />
                      );
                    }
                    const isPicked = activeKey === cell.dateKey;
                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        onMouseEnter={() => setHoveredKey(cell.dateKey)}
                        onMouseLeave={() => setHoveredKey(null)}
                        onClick={() =>
                          setSelectedKey((prev) =>
                            prev === cell.dateKey ? null : cell.dateKey
                          )
                        }
                        aria-label={`${cell.dateLabel}: ${
                          cell.value > 0
                            ? `${Math.round(cell.value)} ${unitSuffix}`
                            : "No activity"
                        }`}
                        style={getCellStyle(cell.level)}
                        className={`w-full aspect-square min-w-[12px] max-w-[20px] rounded-[4px] transition-transform duration-150 cursor-pointer ${
                          cell.level === 0
                            ? "bg-black/8 dark:bg-white/10"
                            : ""
                        } ${
                          cell.isToday
                            ? "ring-1.5 ring-[#141414] dark:ring-[#F4F3EF] ring-offset-1 ring-offset-transparent"
                            : ""
                        } ${isPicked ? "scale-125 z-10 shadow-md" : ""}`}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="mt-3 flex justify-end">
        <div className="glass-panel px-3 py-1 rounded-full inline-flex items-center gap-2 text-[10px] font-semibold text-[#141414]/60 dark:text-[#F4F3EF]/60">
          <span>Less</span>
          <div className="flex items-center gap-1">
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                style={getCellStyle(lvl)}
                className={`w-2.5 h-2.5 rounded-[2.5px] ${
                  lvl === 0 ? "bg-black/8 dark:bg-white/10" : ""
                }`}
              />
            ))}
          </div>
          <span>More</span>
        </div>
      </div>
    </div>
  );
};
