import { JeeQuestion, QuestionResponse } from "../data/jeeTypes";

export function evaluateQuestion(
  q: JeeQuestion,
  resp?: QuestionResponse
): {
  status: "correct" | "incorrect" | "unattempted";
  marks: number;
  isPartial?: boolean;
  isBonus?: boolean;
} {
  // NTA / IIT Dropped or Bonus Question: full positive marks awarded to all candidates
  if (q.isDropped) {
    return { status: "correct", marks: q.marksCorrect, isBonus: true };
  }
  if (q.keyPending) {
    return { status: "unattempted", marks: 0 };
  }

  if (!resp) return { status: "unattempted", marks: 0 };

  if (q.kind === "numeric") {
    const raw = resp.numericValue.trim();
    if (!raw) return { status: "unattempted", marks: 0 };
    const val = parseFloat(raw);
    if (!Number.isFinite(val)) {
      return { status: "incorrect", marks: q.marksWrong };
    }
    if (
      typeof q.numericMin === "number" &&
      typeof q.numericMax === "number" &&
      Number.isFinite(q.numericMin) &&
      Number.isFinite(q.numericMax)
    ) {
      const eps = 1e-6;
      if (val >= q.numericMin - eps && val <= q.numericMax + eps) {
        return { status: "correct", marks: q.marksCorrect };
      }
      return { status: "incorrect", marks: q.marksWrong };
    }
    const target = parseFloat(q.correctNumeric ?? "0");
    const tol = q.numericTolerance ?? 0.05;
    if (Math.abs(val - target) <= tol) {
      return { status: "correct", marks: q.marksCorrect };
    }
    return { status: "incorrect", marks: q.marksWrong };
  }

  if (resp.selectedIndices.length === 0) {
    return { status: "unattempted", marks: 0 };
  }

  const correctSet = new Set(q.correctIndices ?? []);
  const selectedUnique = Array.from(new Set(resp.selectedIndices));
  const selSorted = [...selectedUnique].sort().join(",");
  const ansSorted = [...correctSet].sort().join(",");

  if (selSorted === ansSorted) {
    return { status: "correct", marks: q.marksCorrect };
  }

  // JEE Advanced Multi-Correct Partial Marking: +1 per correct option if ZERO wrong options chosen
  if (q.kind === "multi" && (q.exam === "JEE Advanced" || q.partialMarksPerCorrect)) {
    const hasWrong = selectedUnique.some((idx) => !correctSet.has(idx));
    if (!hasWrong && selectedUnique.length > 0) {
      const perCorrect = q.partialMarksPerCorrect ?? 1;
      return {
        status: "correct",
        marks: Math.min(q.marksCorrect, selectedUnique.length * perCorrect),
        isPartial: true,
      };
    }
  }

  return { status: "incorrect", marks: q.marksWrong };
}
