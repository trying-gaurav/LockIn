import { User as FirebaseUser } from "firebase/auth";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { OperationType, db, handleFirestoreError } from "../firebase";
import { buildPaperId } from "./jeeData";
import {
  DailyActivityRecord,
  MistakeNotebookEntry,
  MistakeType,
  PlanTierId,
  StudentProfile,
  StudyClockSession,
  SubjectName,
  TargetExamPref,
  TestAttemptRecord,
} from "./jeeTypes";
import { isAdminEmail, normalizeEmail, toLocalDateKey } from "./storageRepo";

export function sanitizeFirestoreId(raw: string, fallback = "doc"): string {
  const cleaned = String(raw || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 128);
  return cleaned || fallback;
}

function toEpochMs(val: unknown, fallback = Date.now()): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (
    val &&
    typeof val === "object" &&
    "toMillis" in val &&
    typeof (val as { toMillis: () => number }).toMillis === "function"
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

function clampString(val: unknown, maxLen: number, fallback = ""): string {
  return String(val ?? fallback).trim().slice(0, maxLen);
}

/**
 * Creates or updates `users/{uid}` in Firestore on sign-in.
 */
export async function upsertUserProfileOnLogin(
  fbUser: FirebaseUser,
  overrides?: { name?: string; targetExam?: TargetExamPref }
): Promise<StudentProfile> {
  const uid = sanitizeFirestoreId(fbUser.uid);
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);

  const cleanEmail = normalizeEmail(fbUser.email);
  const providerId = fbUser.providerData?.[0]?.providerId ?? "";
  const authProvider: "google" | "email" = providerId.includes("google")
    ? "google"
    : "email";
  const admin = isAdminEmail(cleanEmail);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  const now = Date.now();
  const displayName = clampString(
    overrides?.name || fbUser.displayName || cleanEmail.split("@")[0] || "JEE Student",
    100,
    "JEE Student"
  );

  if (!existingSnap.exists()) {
    const targetExam: TargetExamPref = overrides?.targetExam ?? "Both";
    const firestorePlanTier: PlanTierId =
      admin && fbUser.emailVerified ? "full_499" : "free_trial";
    const newDoc = {
      uid,
      name: displayName,
      email: clampString(cleanEmail, 200, "student@locklnx.in"),
      authProvider,
      targetExam,
      planTier: firestorePlanTier,
      planExpiry: null as number | null,
      trialStartedAt: now,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(ref, newDoc);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }

    return {
      uid,
      name: newDoc.name,
      email: newDoc.email,
      contact: newDoc.email,
      authProvider,
      targetExam,
      planTier: admin ? "full_499" : firestorePlanTier,
      planExpiry: null,
      trialStartedAt: now,
      createdAt: now,
      lastLoginAt: now,
      signedInAt: now,
    };
  }

  const data = existingSnap.data();
  const nextName = clampString(
    overrides?.name || data.name || displayName,
    100,
    "JEE Student"
  );
  const nextTargetExam: TargetExamPref =
    overrides?.targetExam ??
    (data.targetExam === "JEE Main" ||
    data.targetExam === "JEE Advanced" ||
    data.targetExam === "Both"
      ? data.targetExam
      : "Both");

  try {
    await updateDoc(ref, {
      name: nextName,
      targetExam: nextTargetExam,
      authProvider,
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }

  const planTier = admin
    ? "full_499"
    : ((data.planTier as PlanTierId) || "free_trial");
  const planExpiry = admin
    ? null
    : typeof data.planExpiry === "number"
    ? data.planExpiry
    : null;

  return {
    uid,
    name: nextName,
    email: clampString(data.email || cleanEmail, 200),
    contact: clampString(data.email || cleanEmail, 200),
    authProvider,
    targetExam: nextTargetExam,
    planTier,
    planExpiry,
    trialStartedAt: toEpochMs(data.trialStartedAt, now),
    createdAt: toEpochMs(data.createdAt, now),
    lastLoginAt: now,
    signedInAt: now,
  };
}

export interface StudentCloudData {
  attempts: TestAttemptRecord[];
  dailyActivity: Record<string, DailyActivityRecord>;
  mistakeEntries: Record<string, MistakeNotebookEntry>;
  studySessions: StudyClockSession[];
}

/**
 * Loads bounded student subcollections (`mockAttempts`, `dailyActivity`, `mistakeNotebook`, `studySessions`)
 * after Firebase Auth readiness.
 */
export async function loadStudentCloudData(
  rawUid: string
): Promise<StudentCloudData> {
  const uid = sanitizeFirestoreId(rawUid);

  const [attemptsRes, dailyRes, mistakesRes, sessionsRes] = await Promise.all([
    (async () => {
      const p = `users/${uid}/mockAttempts`;
      try {
        const snap = await getDocs(
          query(
            collection(db, "users", uid, "mockAttempts"),
            orderBy("attemptedAt", "desc"),
            limit(60)
          )
        );
        return snap.docs.map((d) => {
          const x = d.data();
          const ts = toEpochMs(x.attemptedAt);
          return {
            id: `attempt-${d.id}-${ts}`,
            paperId: String(x.paperId || d.id),
            timestamp: ts,
            exam: x.exam === "JEE Advanced" ? "JEE Advanced" : "JEE Main",
            year: Number(x.year || 2025),
            shift: String(x.shift || "Shift 1"),
            subject: (x.subject || "All") as TestAttemptRecord["subject"],
            timed: Boolean(x.timed),
            durationMinutes: Number(x.durationMinutes || 0),
            timeSpentSeconds: Number(x.timeTakenSec || 0),
            totalQuestions: Number(x.totalQuestions || 0),
            correctCount: Number(x.correctCount || 0),
            incorrectCount: Number(x.incorrectCount || 0),
            unattemptedCount: Number(x.unattemptedCount || 0),
            score: Number(x.score || 0),
            bestScore:
              typeof x.bestScore === "number" ? x.bestScore : Number(x.score || 0),
            maxScore: Number(x.maxScore || 0),
            accuracyPercent: Number(x.accuracy || 0),
            subjectSummary: x.questionSummary as TestAttemptRecord["subjectSummary"],
          } satisfies TestAttemptRecord;
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, p);
      }
    })(),

    (async () => {
      const p = `users/${uid}/dailyActivity`;
      try {
        const snap = await getDocs(
          query(
            collection(db, "users", uid, "dailyActivity"),
            orderBy("date", "desc"),
            limit(365)
          )
        );
        const map: Record<string, DailyActivityRecord> = {};
        snap.docs.forEach((d) => {
          const x = d.data();
          const dateKey = String(x.date || d.id);
          map[dateKey] = {
            date: dateKey,
            questionsSolved: Number(x.questionsSolved || 0),
            minutesStudied: Number(x.minutesStudied || 0),
            testsCompleted: Number(x.testsCompleted || 0),
            updatedAt: toEpochMs(x.updatedAt),
          };
        });
        return map;
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, p);
      }
    })(),

    (async () => {
      const p = `users/${uid}/mistakeNotebook`;
      try {
        const snap = await getDocs(
          query(
            collection(db, "users", uid, "mistakeNotebook"),
            orderBy("lastWrongAt", "desc"),
            limit(200)
          )
        );
        const map: Record<string, MistakeNotebookEntry> = {};
        snap.docs.forEach((d) => {
          const x = d.data();
          const qid = String(x.questionId || d.id);
          map[qid] = {
            questionId: qid,
            subject: (x.subject || "Physics") as SubjectName,
            chapter: String(x.chapter || "General"),
            paperId: String(x.paperId || ""),
            questionText: String(x.questionText || ""),
            userAnswer: String(x.userAnswer || ""),
            correctAnswer: String(x.correctAnswer || ""),
            mistakeType: (x.mistakeType || "concept_gap") as MistakeType,
            notes: String(x.notes || ""),
            timesWrong: Math.max(1, Number(x.timesWrong || 1)),
            lastWrongAt: toEpochMs(x.lastWrongAt),
            resolved: Boolean(x.resolved),
          };
        });
        return map;
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, p);
      }
    })(),

    (async () => {
      const p = `users/${uid}/studySessions`;
      try {
        const snap = await getDocs(
          query(
            collection(db, "users", uid, "studySessions"),
            orderBy("createdAt", "desc"),
            limit(100)
          )
        );
        return snap.docs.map((d) => {
          const x = d.data();
          return {
            id: String(x.id || d.id),
            timestamp: toEpochMs(x.createdAt),
            minutes: Math.max(1, Number(x.minutes || 1)),
            label: String(x.label || "Focus Session"),
          } satisfies StudyClockSession;
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, p);
      }
    })(),
  ]);

  return {
    attempts: attemptsRes,
    dailyActivity: dailyRes,
    mistakeEntries: mistakesRes,
    studySessions: sessionsRes,
  };
}

/**
 * Overwrites `users/{uid}/mockAttempts/{paperId}` with the latest attempt while preserving `bestScore`.
 */
export async function saveMockAttemptOverwrite(
  rawUid: string,
  record: TestAttemptRecord
): Promise<number> {
  const uid = sanitizeFirestoreId(rawUid);
  const paperId = sanitizeFirestoreId(
    record.paperId || buildPaperId(record.exam, record.year, record.shift),
    "paper_default"
  );
  const path = `users/${uid}/mockAttempts/${paperId}`;
  const ref = doc(db, "users", uid, "mockAttempts", paperId);

  let prevBest = record.score;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const existingBest =
        typeof data.bestScore === "number"
          ? data.bestScore
          : typeof data.score === "number"
          ? data.score
          : record.score;
      prevBest = Math.max(existingBest, record.score);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  const bestScore = Math.max(prevBest, record.score);
  const summary: Record<
    string,
    { count: number; correct: number; score: number; max: number }
  > = {};
  (["Physics", "Chemistry", "Mathematics"] as SubjectName[]).forEach((subj) => {
    const s = record.subjectSummary?.[subj];
    if (s) {
      summary[subj] = {
        count: Math.max(0, Math.round(s.count)),
        correct: Math.max(0, Math.round(s.correct)),
        score: Number(s.score || 0),
        max: Number(s.max || 0),
      };
    }
  });

  const payload = {
    uid,
    paperId,
    exam: record.exam,
    year: Math.min(2026, Math.max(2010, Math.round(record.year))),
    shift: clampString(record.shift, 80, "Shift 1"),
    subject: record.subject,
    timed: Boolean(record.timed),
    durationMinutes: Math.min(360, Math.max(0, Number(record.durationMinutes || 0))),
    timeTakenSec: Math.min(86400, Math.max(0, Math.round(record.timeSpentSeconds || 0))),
    totalQuestions: Math.min(200, Math.max(0, Math.round(record.totalQuestions || 0))),
    correctCount: Math.min(200, Math.max(0, Math.round(record.correctCount || 0))),
    incorrectCount: Math.min(200, Math.max(0, Math.round(record.incorrectCount || 0))),
    unattemptedCount: Math.min(200, Math.max(0, Math.round(record.unattemptedCount || 0))),
    score: Number(record.score || 0),
    bestScore,
    maxScore: Math.max(0, Number(record.maxScore || 0)),
    accuracy: Math.min(100, Math.max(0, Number(record.accuracyPercent || 0))),
    questionSummary: summary,
    attemptedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }

  return bestScore;
}

/**
 * Updates or creates `users/{uid}/dailyActivity/{YYYY-MM-DD}` independently of mock overwrites.
 */
export async function recordDailyActivityFirestore(
  rawUid: string,
  delta: {
    questionsSolved?: number;
    minutesStudied?: number;
    testsCompleted?: number;
    timestamp?: number;
  }
): Promise<void> {
  const uid = sanitizeFirestoreId(rawUid);
  const dateKey = toLocalDateKey(delta.timestamp ?? Date.now());
  const path = `users/${uid}/dailyActivity/${dateKey}`;
  const ref = doc(db, "users", uid, "dailyActivity", dateKey);

  const qAdd = Math.max(0, Math.round(delta.questionsSolved ?? 0));
  const mAdd = Math.max(0, Math.round(delta.minutesStudied ?? 0));
  const tAdd = Math.max(0, Math.round(delta.testsCompleted ?? 0));

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!existingSnap.exists()) {
    try {
      await setDoc(ref, {
        uid,
        date: dateKey,
        questionsSolved: Math.min(5000, qAdd),
        minutesStudied: Math.min(1440, mAdd),
        testsCompleted: Math.min(200, tAdd),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
    return;
  }

  try {
    await updateDoc(ref, {
      questionsSolved: increment(qAdd),
      minutesStudied: increment(mAdd),
      testsCompleted: increment(tAdd),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Upserts wrong questions into `users/{uid}/mistakeNotebook/{questionId}` without deleting prior resolved/notes state.
 * Increments `timesWrong` and updates `lastWrongAt` if answered wrong again later.
 */
export async function upsertMistakeNotebookFirestore(
  rawUid: string,
  wrongItems: Array<{
    questionId: string;
    subject: SubjectName;
    chapter: string;
    paperId: string;
    questionText: string;
    userAnswer: string;
    correctAnswer: string;
    mistakeType?: MistakeType;
  }>
): Promise<void> {
  const uid = sanitizeFirestoreId(rawUid);

  await Promise.all(
    wrongItems.map(async (item) => {
      const questionId = sanitizeFirestoreId(item.questionId, "q_unknown");
      const path = `users/${uid}/mistakeNotebook/${questionId}`;
      const ref = doc(db, "users", uid, "mistakeNotebook", questionId);

      let snap;
      try {
        snap = await getDoc(ref);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, path);
      }

      if (!snap.exists()) {
        try {
          await setDoc(ref, {
            uid,
            questionId,
            subject: item.subject,
            chapter: clampString(item.chapter, 120, "General"),
            paperId: clampString(item.paperId, 128, "paper"),
            questionText: clampString(item.questionText, 2000, "Question"),
            userAnswer: clampString(item.userAnswer, 200, "Unattempted"),
            correctAnswer: clampString(item.correctAnswer, 200, "—"),
            mistakeType: item.mistakeType ?? "concept_gap",
            notes: "",
            timesWrong: 1,
            resolved: false,
            lastWrongAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      } else {
        try {
          await updateDoc(ref, {
            paperId: clampString(item.paperId, 128, "paper"),
            userAnswer: clampString(item.userAnswer, 200, "Unattempted"),
            correctAnswer: clampString(item.correctAnswer, 200, "—"),
            timesWrong: increment(1),
            lastWrongAt: serverTimestamp(),
            resolved: false,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    })
  );
}

export async function updateMistakeEntryFirestore(
  rawUid: string,
  rawQuestionId: string,
  patch: Partial<Pick<MistakeNotebookEntry, "mistakeType" | "notes" | "resolved">>
): Promise<void> {
  const uid = sanitizeFirestoreId(rawUid);
  const questionId = sanitizeFirestoreId(rawQuestionId, "q_unknown");
  const path = `users/${uid}/mistakeNotebook/${questionId}`;
  const ref = doc(db, "users", uid, "mistakeNotebook", questionId);

  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.mistakeType) payload.mistakeType = patch.mistakeType;
  if (patch.notes !== undefined) payload.notes = clampString(patch.notes, 2000);
  if (patch.resolved !== undefined) payload.resolved = Boolean(patch.resolved);

  try {
    await updateDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMistakeEntryFirestore(
  rawUid: string,
  rawQuestionId: string
): Promise<void> {
  const uid = sanitizeFirestoreId(rawUid);
  const questionId = sanitizeFirestoreId(rawQuestionId, "q_unknown");
  const path = `users/${uid}/mistakeNotebook/${questionId}`;
  const ref = doc(db, "users", uid, "mistakeNotebook", questionId);

  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function recordStudySessionFirestore(
  rawUid: string,
  session: StudyClockSession
): Promise<void> {
  const uid = sanitizeFirestoreId(rawUid);
  const sessionId = sanitizeFirestoreId(session.id, `clk_${Date.now()}`);
  const path = `users/${uid}/studySessions/${sessionId}`;
  const ref = doc(db, "users", uid, "studySessions", sessionId);

  try {
    await setDoc(ref, {
      uid,
      id: sessionId,
      minutes: Math.min(720, Math.max(1, Math.round(session.minutes))),
      label: clampString(session.label, 120, "Focus Session"),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function activateSubscriptionInFirestore(
  rawUid: string,
  params: {
    orderId: string;
    paymentId: string;
    planTier: PlanTierId;
    planExpiry: number;
    amountINR: number;
  }
): Promise<void> {
  const uid = sanitizeFirestoreId(rawUid);
  const orderId = sanitizeFirestoreId(params.orderId, `ord_${Date.now()}`);
  const paymentId = clampString(params.paymentId, 100, "pay_verified");

  const payPath = `users/${uid}/payments/${orderId}`;
  try {
    await setDoc(doc(db, "users", uid, "payments", orderId), {
      uid,
      orderId,
      paymentId,
      planTier: params.planTier,
      planExpiry: params.planExpiry,
      amountINR: params.amountINR,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, payPath);
  }

  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, "users", uid), {
      planTier: params.planTier,
      planExpiry: params.planExpiry,
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

/**
 * Pure streak and heatmap calculator driven solely by `dailyActivity` (survives mock overwrites).
 */
export function computeStreakAndHeatmap(
  dailyActivity: Record<string, DailyActivityRecord>
): {
  currentStreak: number;
  longestStreak: number;
  heatmapByDate: Record<string, number>;
} {
  const heatmapByDate: Record<string, number> = {};
  Object.values(dailyActivity || {}).forEach((entry) => {
    if (!entry?.date) return;
    const activeVal =
      (entry.minutesStudied || 0) +
      (entry.questionsSolved || 0) +
      (entry.testsCompleted || 0);
    if (activeVal > 0) {
      heatmapByDate[entry.date] = Math.max(1, entry.minutesStudied || 1);
    }
  });

  const sortedDates = Object.keys(heatmapByDate).sort();
  let longestStreak = 0;
  let running = 0;
  let prevMs: number | null = null;

  for (const dateKey of sortedDates) {
    const curMs = new Date(`${dateKey}T12:00:00`).getTime();
    if (prevMs !== null && Math.round((curMs - prevMs) / 86400000) === 1) {
      running++;
    } else {
      running = 1;
    }
    longestStreak = Math.max(longestStreak, running);
    prevMs = curMs;
  }

  let currentStreak = 0;
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  const todayKey = toLocalDateKey(cursor.getTime());
  if (!heatmapByDate[todayKey]) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (heatmapByDate[toLocalDateKey(cursor.getTime())]) {
    currentStreak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  return { currentStreak, longestStreak, heatmapByDate };
}
