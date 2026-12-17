import {
  DailyActivityRecord,
  MistakeNotebookEntry,
  MistakeType,
  PlanTierId,
  StudentProfile,
  TestAttemptRecord,
} from "./jeeTypes";
import { buildPaperId } from "./jeeData";

export const ADMIN_EMAIL = "zerotukka@gmail.com";
export const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export function normalizeEmail(email?: string | null): string {
  return String(email || "").trim().toLowerCase();
}

export function isAdminEmail(email?: string | null): boolean {
  return normalizeEmail(email) === ADMIN_EMAIL;
}

export function toLocalDateKey(ts: number = Date.now()): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export interface AccessStatusResult {
  isAdmin: boolean;
  hasPaidPlan: boolean;
  inTrial: boolean;
  isLocked: boolean;
  trialHoursElapsed: number;
  trialHoursLeft: number;
  activePlanTier: PlanTierId;
  activePlanExpiry: number | null;
}

export function evaluateAccessStatus(
  user: StudentProfile | null,
  localTrialStartedAt: number,
  localPlanTier: PlanTierId | null,
  localPlanExpiry: number | null,
  now: number = Date.now()
): AccessStatusResult {
  const admin = isAdminEmail(user?.email ?? user?.contact);
  if (admin) {
    return {
      isAdmin: true,
      hasPaidPlan: true,
      inTrial: false,
      isLocked: false,
      trialHoursElapsed: 0,
      trialHoursLeft: 24,
      activePlanTier: "full_499",
      activePlanExpiry: null,
    };
  }

  const effectiveExpiry = user?.planExpiry ?? localPlanExpiry ?? null;
  const effectiveTier = user?.planTier ?? localPlanTier ?? "free_trial";
  const hasPaidPlan = Boolean(
    effectiveTier !== "free_trial" &&
      typeof effectiveExpiry === "number" &&
      effectiveExpiry > now
  );

  const trialAnchor =
    user?.trialStartedAt && user.trialStartedAt > 0
      ? user.trialStartedAt
      : Number.isFinite(localTrialStartedAt) && localTrialStartedAt > 0
      ? localTrialStartedAt
      : now;

  const elapsedMs = Math.max(0, now - trialAnchor);
  const trialHoursElapsed = elapsedMs / (1000 * 60 * 60);
  const trialHoursLeft = Math.max(0, 24 - trialHoursElapsed);
  const inTrial = !hasPaidPlan && elapsedMs < TWENTY_FOUR_HOURS_MS;
  const isLocked = !hasPaidPlan && !inTrial;

  return {
    isAdmin: false,
    hasPaidPlan,
    inTrial,
    isLocked,
    trialHoursElapsed,
    trialHoursLeft,
    activePlanTier: hasPaidPlan ? effectiveTier : "free_trial",
    activePlanExpiry: hasPaidPlan ? effectiveExpiry : null,
  };
}

/**
 * Overwrite / Keep Latest Per Paper (`paperId`) while retaining `bestScore`.
 */
export function upsertMockAttemptByPaper(
  existing: TestAttemptRecord[],
  incoming: TestAttemptRecord
): TestAttemptRecord[] {
  const safeExisting = Array.isArray(existing) ? existing : [];
  const paperId =
    incoming.paperId ||
    buildPaperId(incoming.exam, incoming.year, incoming.shift);

  const prevSamePaper = safeExisting.find(
    (a) =>
      (a.paperId || buildPaperId(a.exam, a.year, a.shift)) === paperId
  );

  const bestScore =
    prevSamePaper !== undefined
      ? Math.max(prevSamePaper.bestScore ?? prevSamePaper.score, incoming.score)
      : incoming.score;

  const updatedRecord: TestAttemptRecord = {
    ...incoming,
    paperId,
    bestScore,
  };

  const withoutOldPaper = safeExisting.filter(
    (a) => (a.paperId || buildPaperId(a.exam, a.year, a.shift)) !== paperId
  );

  return [updatedRecord, ...withoutOldPaper].slice(0, 60);
}

/**
 * Independent daily activity log (`YYYY-MM-DD`) so overwriting a mock attempt never breaks streaks.
 */
export function upsertDailyActivity(
  existing: Record<string, DailyActivityRecord>,
  delta: {
    questionsSolved?: number;
    minutesStudied?: number;
    testsCompleted?: number;
    timestamp?: number;
  }
): Record<string, DailyActivityRecord> {
  const safe = existing && typeof existing === "object" ? { ...existing } : {};
  const ts = delta.timestamp ?? Date.now();
  const dateKey = toLocalDateKey(ts);
  const current = safe[dateKey] ?? {
    date: dateKey,
    questionsSolved: 0,
    minutesStudied: 0,
    testsCompleted: 0,
    updatedAt: ts,
  };

  safe[dateKey] = {
    date: dateKey,
    questionsSolved:
      current.questionsSolved + Math.max(0, Math.round(delta.questionsSolved ?? 0)),
    minutesStudied:
      current.minutesStudied + Math.max(0, Math.round(delta.minutesStudied ?? 0)),
    testsCompleted:
      current.testsCompleted + Math.max(0, Math.round(delta.testsCompleted ?? 0)),
    updatedAt: ts,
  };
  return safe;
}

/**
 * Updates or creates persistent mistake entries without ever auto-deleting when a mock attempt is overwritten.
 */
export function upsertWrongMistakes(
  existing: Record<string, MistakeNotebookEntry>,
  wrongItems: Array<{
    questionId: string;
    subject: MistakeNotebookEntry["subject"];
    chapter: string;
    paperId: string;
    questionText: string;
    userAnswer: string;
    correctAnswer: string;
    mistakeType?: MistakeType;
  }>
): Record<string, MistakeNotebookEntry> {
  const next = existing && typeof existing === "object" ? { ...existing } : {};
  const now = Date.now();

  for (const item of wrongItems) {
    if (!item.questionId) continue;
    const prev = next[item.questionId];
    if (prev) {
      next[item.questionId] = {
        ...prev,
        paperId: item.paperId,
        userAnswer: item.userAnswer,
        correctAnswer: item.correctAnswer,
        timesWrong: prev.timesWrong + 1,
        lastWrongAt: now,
        resolved: false, // Re-open if gotten wrong again
      };
    } else {
      next[item.questionId] = {
        questionId: item.questionId,
        subject: item.subject,
        chapter: item.chapter,
        paperId: item.paperId,
        questionText: item.questionText,
        userAnswer: item.userAnswer,
        correctAnswer: item.correctAnswer,
        mistakeType: item.mistakeType ?? "concept_gap",
        notes: "",
        timesWrong: 1,
        lastWrongAt: now,
        resolved: false,
      };
    }
  }
  return next;
}
