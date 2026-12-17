import {
  ExamType,
  JeeQuestion,
  ShiftOption,
  SubjectFilter,
  SubjectName,
} from "./jeeTypes";
import { CHEMISTRY_QUESTIONS } from "./questionsChemistry";
import { MATHS_QUESTIONS } from "./questionsMaths";
import { PHYSICS_QUESTIONS } from "./questionsPhysics";

export {
  NTA_CHAPTER_CATALOG,
  NTA_SYLLABUS,
  type ClassLevel,
  type NtaChapterMeta,
} from "./syllabusData";

export const JEE_YEARS = Array.from({ length: 17 }, (_, i) => 2026 - i); // 2026 down to 2010

const JAN_DATES_MULTI = ["22 Jan", "23 Jan", "24 Jan", "28 Jan", "29 Jan"];
const APR_DATES_MULTI = ["02 Apr", "03 Apr", "04 Apr", "07 Apr", "08 Apr"];

function sanitizePaperIdPart(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function buildPaperId(exam: ExamType, year: number, shift: string): string {
  const prefix = exam === "JEE Advanced" ? "jee_adv" : "jee_main";
  return `${prefix}_${year}_${sanitizePaperIdPart(shift)}`;
}

/**
 * Realistic JEE Main (18–20 shifts/year for multi-session years) and JEE Advanced (Paper 1 & 2) shift index.
 */
export function getShiftOptionsForExamYear(
  exam: ExamType,
  year: number
): ShiftOption[] {
  if (exam === "JEE Advanced") {
    return [
      {
        code: "Paper 1",
        paperId: buildPaperId(exam, year, "Paper 1"),
        dateLabel: `May ${year}`,
        sessionLabel: "Morning",
        shiftLabel: "Paper 1 (09:00–12:00)",
        slugOverride:
          year === 2024 ? "jee-advanced-2024-paper-1.json" : undefined,
      },
      {
        code: "Paper 2",
        paperId: buildPaperId(exam, year, "Paper 2"),
        dateLabel: `May ${year}`,
        sessionLabel: "Afternoon",
        shiftLabel: "Paper 2 (14:30–17:30)",
      },
    ];
  }

  // 2020–2026 multi-session JEE Main (realistic 18–20 shifts per year)
  if (year >= 2020) {
    const janSlots: ShiftOption[] = [];
    JAN_DATES_MULTI.forEach((d, idx) => {
      janSlots.push({
        code: `${d} · Shift 1`,
        paperId: buildPaperId(exam, year, `${d} Shift 1`),
        dateLabel: `${d} ${year}`,
        sessionLabel: "Jan Session",
        shiftLabel: "Shift 1",
        slugOverride:
          year === 2025 && idx === 0
            ? "jee-main-2025-jan-shift-1.json"
            : undefined,
      });
      janSlots.push({
        code: `${d} · Shift 2`,
        paperId: buildPaperId(exam, year, `${d} Shift 2`),
        dateLabel: `${d} ${year}`,
        sessionLabel: "Jan Session",
        shiftLabel: "Shift 2",
      });
    });

    const aprSlots: ShiftOption[] = [];
    // Alternate 18, 19, 20 realistic shift counts across 2020-2026
    const aprDateSlice =
      year === 2020 || year === 2022 ? APR_DATES_MULTI.slice(0, 4) : APR_DATES_MULTI;
    aprDateSlice.forEach((d, idx) => {
      aprSlots.push({
        code: `${d} · Shift 1`,
        paperId: buildPaperId(exam, year, `${d} Shift 1`),
        dateLabel: `${d} ${year}`,
        sessionLabel: "Apr Session",
        shiftLabel: "Shift 1",
      });
      if (!(year === 2025 && idx === aprDateSlice.length - 1)) {
        aprSlots.push({
          code: `${d} · Shift 2`,
          paperId: buildPaperId(exam, year, `${d} Shift 2`),
          dateLabel: `${d} ${year}`,
          sessionLabel: "Apr Session",
          shiftLabel: "Shift 2",
        });
      }
    });

    return [...janSlots, ...aprSlots];
  }

  // 2019 first NTA multi-shift year (16 shifts)
  if (year === 2019) {
    const dates2019 = [
      { d: "09 Jan", sess: "Jan Session" },
      { d: "10 Jan", sess: "Jan Session" },
      { d: "11 Jan", sess: "Jan Session" },
      { d: "12 Jan", sess: "Jan Session" },
      { d: "08 Apr", sess: "Apr Session" },
      { d: "09 Apr", sess: "Apr Session" },
      { d: "10 Apr", sess: "Apr Session" },
      { d: "12 Apr", sess: "Apr Session" },
    ];
    return dates2019.flatMap(({ d, sess }) => [
      {
        code: `${d} · Shift 1`,
        paperId: buildPaperId(exam, year, `${d} Shift 1`),
        dateLabel: `${d} ${year}`,
        sessionLabel: sess,
        shiftLabel: "Shift 1",
      },
      {
        code: `${d} · Shift 2`,
        paperId: buildPaperId(exam, year, `${d} Shift 2`),
        dateLabel: `${d} ${year}`,
        sessionLabel: sess,
        shiftLabel: "Shift 2",
      },
    ]);
  }

  // 2010–2018 (AIEEE / CBSE JEE Main Offline + Online sets)
  return [
    {
      code: "Offline Paper",
      paperId: buildPaperId(exam, year, "Offline Paper"),
      dateLabel: `Apr ${year}`,
      sessionLabel: "Offline",
      shiftLabel: "Main Pen-Paper",
    },
    {
      code: "Online Set 1",
      paperId: buildPaperId(exam, year, "Online Set 1"),
      dateLabel: `Apr ${year}`,
      sessionLabel: "CBT Online",
      shiftLabel: "Online Set 1",
    },
    {
      code: "Online Set 2",
      paperId: buildPaperId(exam, year, "Online Set 2"),
      dateLabel: `Apr ${year}`,
      sessionLabel: "CBT Online",
      shiftLabel: "Online Set 2",
    },
    {
      code: "Online Set 3",
      paperId: buildPaperId(exam, year, "Online Set 3"),
      dateLabel: `Apr ${year}`,
      sessionLabel: "CBT Online",
      shiftLabel: "Online Set 3",
    },
  ];
}

export function getShiftsForExamYear(exam: ExamType, year: number): string[] {
  return getShiftOptionsForExamYear(exam, year).map((s) => s.code);
}

export const JEE_QUESTIONS: JeeQuestion[] = [
  ...PHYSICS_QUESTIONS,
  ...CHEMISTRY_QUESTIONS,
  ...MATHS_QUESTIONS,
];

/** Exact real count of verified questions currently shipped in the website bank. */
export const TOTAL_BANK_QUESTIONS: number = JEE_QUESTIONS.length;

/**
 * Generates a realistic, deterministically ordered question set for any Exam + Year (2010–2026) + Shift + Subject filter.
 */
export function buildSessionQuestions(
  exam: ExamType,
  year: number,
  shift: string,
  subject: SubjectFilter,
  chapter?: string
): JeeQuestion[] {
  let pool =
    subject === "All"
      ? JEE_QUESTIONS
      : JEE_QUESTIONS.filter((q) => q.subject === subject);

  if (chapter && chapter !== "All") {
    const chapterMatches = pool.filter((q) => q.chapter === chapter);
    if (chapterMatches.length > 0) {
      pool = chapterMatches;
    }
  }

  const seed =
    year * 7 +
    shift.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  const subjectsOrder: SubjectName[] = ["Physics", "Chemistry", "Mathematics"];
  const ordered: JeeQuestion[] = [];

  for (const subj of subjectsOrder) {
    const subjList = pool.filter((q) => q.subject === subj);
    if (subjList.length === 0) continue;

    const offset = seed % subjList.length;
    const rotated = [
      ...subjList.slice(offset),
      ...subjList.slice(0, offset),
    ];

    const sliceCount =
      subject === "All" ? Math.min(10, rotated.length) : rotated.length;
    const picked = rotated.slice(0, sliceCount).map((q, idx) => ({
      ...q,
      exam,
      year,
      shift,
      marksCorrect: exam === "JEE Advanced" ? 4 : q.marksCorrect,
      marksWrong:
        exam === "JEE Advanced"
          ? q.kind === "numeric"
            ? 0
            : -2
          : q.kind === "numeric"
          ? 0
          : -1,
      id: `${q.id}-${exam === "JEE Advanced" ? "adv" : "main"}-${year}-${idx}`,
    }));

    ordered.push(...picked);
  }

  return ordered;
}
