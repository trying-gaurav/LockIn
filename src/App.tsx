import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signOut,
} from "firebase/auth";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { auth } from "./firebase";
import { IntroOverlay } from "./components/IntroOverlay";
import { NewYearVideoIntro } from "./components/NewYearVideoIntro";
import LiquidGrid from "./components/LiquidGrid";
import { AnalyticsReportScreen } from "./components/screens/AnalyticsReportScreen";
import { AboutScreen } from "./components/screens/AboutScreen";
import {
  AdvScanViewerScreen,
  AdvScanViewerSubmission,
} from "./components/screens/AdvScanViewerScreen";
import { AuthModal, AuthOverrides } from "./components/screens/AuthModal";
import { CbtExamScreen } from "./components/screens/CbtExamScreen";
import { ExamSelectorScreen } from "./components/screens/ExamSelectorScreen";
import { FocusClockScreen } from "./components/screens/FocusClockScreen";
import { HomeScreen } from "./components/screens/HomeScreen";
import { MockConfigScreen } from "./components/screens/MockConfigScreen";
import { ModeHubScreen } from "./components/screens/ModeHubScreen";
import { PrepTrackingScreen } from "./components/screens/PrepTrackingScreen";
import { PaperVerifierModal } from "./components/screens/PaperVerifierModal";
import { PyqPilotReviewScreen } from "./components/screens/PyqPilotReviewScreen";
import { PyqPracticeScreen } from "./components/screens/PyqPracticeScreen";
import { PyqSubjectScreen } from "./components/screens/PyqSubjectScreen";
import { ReaderOmrMockScreen } from "./components/screens/ReaderOmrMockScreen";
import { SorryNoticeModal } from "./components/screens/SorryNoticeModal";
import {
  NotebookScreen,
  SyllabusScreen,
} from "./components/screens/SyllabusAndNotebookModals";
import { evaluateQuestion } from "./lib/evaluateQuestion";

import { NavSection, TopNavBar } from "./components/screens/TopNavBar";
import { GlassActionMenu } from "./components/swiftpieces/GlassActionMenu";
import { ScrollNavigator } from "./components/swiftpieces/ScrollNavigator";
import {
  JEE_PLANS,
  SubscriptionPlan,
  VerifiedPaymentReceipt,
  WalletStackModal,
} from "./components/swiftpieces/WalletStack";
import { PIECE_MOTION } from "./components/swiftpieces/motion";
import {
  activateSubscriptionInFirestore,
  deleteMistakeEntryFirestore,
  loadStudentCloudData,
  recordDailyActivityFirestore,
  recordStudySessionFirestore,
  saveMockAttemptOverwrite,
  updateMistakeEntryFirestore,
  upsertMistakeNotebookFirestore,
  upsertUserProfileOnLogin,
} from "./data/firestoreRepo";
import { buildPaperId } from "./data/jeeData";
import {
  fetchPaperMeta,
  getExamPatternSpec,
  loadShiftPaper,
} from "./data/paperEngine";
import {
  GatedAuthHeadersInput,
  GatedPaperError,
  GatedPaperMeta,
  GatedQuestionPublic,
  GatedScoredPaperPayload,
  GatedSubjectPayload,
  fetchGatedPaperPart,
  getCachedGatedPaperPart,
  mapSubjectPayloadToQuestions,
  scoreGatedPaper,
} from "./data/gatedPapers";
import {
  AdvIndexPaper,
  buildAdvScanQuestionId,
  getAdvAnswerKeyCount,
  getSortedAdvAnswerKeys,
  hasAdvAnswerKey,
  loadAdvIndex,
  mapAdvPaperToQuestions,
  mapAdvScanAnswerKeysToQuestions,
  parseAdvAnswerKey,
} from "./data/advR2Papers";
import {
  DailyActivityRecord,
  ExamType,
  JeeQuestion,
  MistakeNotebookEntry,
  PaperMetaDetail,
  PlanTierId,
  QuestionResponse,
  StudentProfile,
  StudyClockSession,
  SubjectFilter,
  SubjectName,
  TestAttemptRecord,
  TestConfig,
} from "./data/jeeTypes";
import {
  evaluateAccessStatus,
  isAdminEmail,
  normalizeEmail,
  upsertDailyActivity,
  upsertMockAttemptByPaper,
  upsertWrongMistakes,
} from "./data/storageRepo";
import {
  buildMockConfigSearch,
  readMockConfigExamFromUrl,
  readPersistedMockConfig,
} from "./lib/mockConfigPersistence";

type ScreenView =
  | "home"
  | "tracking"
  | "clock"
  | "mode-hub"
  | "exam-select"
  | "mock-config"
  | "pyq-subject"
  | "pyq"
  | "cbt"
  | "adv-scan"
  | "reader-omr"
  | "report"
  | "syllabus"
  | "notebook"
  | "about"
  | "pyq-review";

const STATELESS_HASH_SCREENS: ReadonlySet<ScreenView> = new Set([
  "home",
  "tracking",
  "clock",
  "mode-hub",
  "exam-select",
  "mock-config",
  "pyq-subject",
  "pyq",
  "syllabus",
  "notebook",
  "about",
  "pyq-review",
]);

function parseScreenFromHash(hash: string): ScreenView {
  const clean = hash.replace(/^#/, "").split("?")[0] as ScreenView;
  return clean;
}

function getInitialScreenFromHash(): ScreenView {
  if (typeof window === "undefined") return "home";
  const raw = parseScreenFromHash(window.location.hash);
  if (raw === "cbt" || raw === "adv-scan") return "mock-config";
  return STATELESS_HASH_SCREENS.has(raw) ? raw : "home";
}

const STORAGE_KEYS = {
  theme: "vektor_jee_theme",
  eyeCare: "vektor_jee_eyecare",
  user: "vektor_jee_user",
  userRecords: "lockln_user_records_v1",
  trialStart: "trialStartDate",
  subscription: "vektor_jee_subscription",
  planTier: "lockln_plan_tier_v1",
  planExpiry: "lockln_plan_expiry_v1",
  bookmarks: "vektor_jee_bookmarks",
  attempts: "vektor_jee_attempts",
  dailyActivity: "lockln_daily_activity_v1",
  mistakeNotebook: "lockln_mistake_notebook_v1",
  studySessions: "lockln_study_sessions_v1",
};

function formatUserChoiceText(
  q: JeeQuestion,
  resp?: QuestionResponse
): string {
  if (!resp) return "Unattempted";
  if (q.kind === "numeric") return resp.numericValue.trim() || "Unattempted";
  if (!resp.selectedIndices.length) return "Unattempted";
  return [...resp.selectedIndices]
    .sort()
    .map((idx) => String.fromCharCode(65 + idx))
    .join(", ");
}

function formatCorrectChoiceText(q: JeeQuestion): string {
  if (q.kind === "numeric") return q.correctNumeric ?? "—";
  if (!q.correctIndices?.length) return "—";
  return [...q.correctIndices]
    .sort()
    .map((idx) => String.fromCharCode(65 + idx))
    .join(", ");
}

export default function App() {
  // Brand Intro Overlay once per browser session (still replayable from header)
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem("lockkin_intro_seen") !== "1";
    } catch {
      return true;
    }
  });

  // New Year 2027 video opener plays right AFTER LockkIn(x) intro and BEFORE popup note
  const [showNewYearIntro, setShowNewYearIntro] = useState<boolean>(
    () => !showIntro
  );
  const hasPlayedNewYearRef = useRef<boolean>(false);

  // Theme state (defaults to Elevated Dark Obsidian #0B0D12)
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    return saved === "light" ? "light" : "dark";
  });

  // Student Eye Care (Low-Strain) Mode
  const [eyeCare, setEyeCare] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_KEYS.eyeCare) === "true";
  });

  // Reduced motion preference
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Sync `.dark` and `.eye-care` classes on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    if (eyeCare) {
      root.classList.add("eye-care");
    } else {
      root.classList.remove("eye-care");
    }
    localStorage.setItem(STORAGE_KEYS.theme, theme);
    localStorage.setItem(STORAGE_KEYS.eyeCare, String(eyeCare));
  }, [theme, eyeCare]);

  // Student Account State + Memory-only Bearer Session Token
  const [user, setUser] = useState<StudentProfile | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.user);
      return raw ? (JSON.parse(raw) as StudentProfile) : null;
    } catch {
      return null;
    }
  });
  const [authToken, setAuthToken] = useState<string | null>(null);

  // Show the notice popup on every single refresh/page load, right after video + intro finish
  const [showSorryPopup, setShowSorryPopup] = useState<boolean>(false);
  const hasShownSorryPopupRef = useRef<boolean>(false);
  const popupDelayTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (popupDelayTimerRef.current !== null) {
        window.clearTimeout(popupDelayTimerRef.current);
      }
    };
  }, []);

  const revealSorryPopupSmoothly = useCallback((delayMs = 140) => {
    if (hasShownSorryPopupRef.current) return;
    hasShownSorryPopupRef.current = true;
    if (popupDelayTimerRef.current !== null) {
      window.clearTimeout(popupDelayTimerRef.current);
    }
    popupDelayTimerRef.current = window.setTimeout(() => {
      setShowSorryPopup(true);
    }, delayMs);
  }, []);

  const handleIntroDone = useCallback(() => {
    setShowIntro(false);
    try {
      sessionStorage.setItem("lockkin_intro_seen", "1");
    } catch {
      // ignore storage errors
    }
    if (!hasPlayedNewYearRef.current) {
      hasPlayedNewYearRef.current = true;
      setShowNewYearIntro(true);
      return;
    }
    revealSorryPopupSmoothly(120);
  }, [revealSorryPopupSmoothly]);

  const handleNewYearDone = useCallback(() => {
    hasPlayedNewYearRef.current = true;
    setShowNewYearIntro(false);
    revealSorryPopupSmoothly(140);
  }, [revealSorryPopupSmoothly]);

  const issueBackendSession = useCallback(
    async (profile: StudentProfile): Promise<string | null> => {
      try {
        const res = await fetch("/api/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            uid: profile.uid,
            email: profile.email || profile.contact,
            name: profile.name,
          }),
        });
        const ct = res.headers.get("content-type") || "";
        if (!res.ok || !ct.toLowerCase().includes("application/json")) {
          return null;
        }
        const data = (await res.json()) as { token?: string };
        if (data?.token) {
          setAuthToken(data.token);
          return data.token;
        }
        return null;
      } catch {
        return null;
      }
    },
    []
  );

  useEffect(() => {
    if (user && !authToken) {
      void issueBackendSession(user);
    }
  }, [user, authToken, issueBackendSession]);

  // 24-Hour Free Trial State
  const [trialStartDate, setTrialStartDate] = useState<number>(() => {
    const raw = localStorage.getItem(STORAGE_KEYS.trialStart);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    const now = Date.now();
    localStorage.setItem(STORAGE_KEYS.trialStart, String(now));
    return now;
  });

  // Active Subscription State
  const [subscribedPlanName, setSubscribedPlanName] = useState<string | null>(
    () => localStorage.getItem(STORAGE_KEYS.subscription)
  );
  const [planTier, setPlanTier] = useState<PlanTierId>(() => {
    const raw = localStorage.getItem(STORAGE_KEYS.planTier) as PlanTierId | null;
    return raw || "free_trial";
  });
  const [planExpiry, setPlanExpiry] = useState<number | null>(() => {
    const raw = localStorage.getItem(STORAGE_KEYS.planExpiry);
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  });

  // Bookmarked PYQs
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.bookmarks);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string")
        : [];
    } catch {
      return [];
    }
  });

  // Attempt History (overwrite latest per paperId retaining bestScore)
  const [recentAttempts, setRecentAttempts] = useState<TestAttemptRecord[]>(
    () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.attempts);
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        return Array.isArray(parsed) ? (parsed as TestAttemptRecord[]) : [];
      } catch {
        return [];
      }
    }
  );

  // Independent Daily Activity Log (survives mock overwrites)
  const [dailyActivity, setDailyActivity] = useState<
    Record<string, DailyActivityRecord>
  >(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.dailyActivity);
      const parsed = raw ? (JSON.parse(raw) as unknown) : {};
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, DailyActivityRecord>)
        : {};
    } catch {
      return {};
    }
  });

  // Persistent Mistake Notebook Entries (wrong answers auto-logged)
  const [mistakeEntries, setMistakeEntries] = useState<
    Record<string, MistakeNotebookEntry>
  >(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.mistakeNotebook);
      const parsed = raw ? (JSON.parse(raw) as unknown) : {};
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, MistakeNotebookEntry>)
        : {};
    } catch {
      return {};
    }
  });

  // Focus Clock Study Sessions
  const [studySessions, setStudySessions] = useState<StudyClockSession[]>(
    () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.studySessions);
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        return Array.isArray(parsed) ? (parsed as StudyClockSession[]) : [];
      } catch {
        return [];
      }
    }
  );

  // Flowchart Navigation & Session State (synced with browser history for trackpad swipe back/forward)
  const [screen, setScreen] = useState<ScreenView>(() => getInitialScreenFromHash());
  const [activeBranch, setActiveBranch] = useState<"mock" | "pyq">("mock");
  const [selectedExam, setSelectedExam] = useState<ExamType>(() => {
    const fromUrl = readMockConfigExamFromUrl();
    if (fromUrl) return fromUrl;
    const saved = readPersistedMockConfig();
    return saved?.exam ?? "JEE Main";
  });
  const [pyqSubject, setPyqSubject] = useState<SubjectFilter>("All");
  const [pyqChapter, setPyqChapter] = useState<string>("All");
  const [pyqYear, setPyqYear] = useState<number | "All">("All");
  const [reportReturnScreen, setReportReturnScreen] = useState<
    "mock-config" | "pyq-subject" | "pyq"
  >("mock-config");
  const [activeConfig, setActiveConfig] = useState<TestConfig | null>(null);
  const [sessionQuestions, setSessionQuestions] = useState<JeeQuestion[]>([]);
  const [sessionResponses, setSessionResponses] = useState<
    Record<string, QuestionResponse>
  >({});
  const [sessionTimeSpent, setSessionTimeSpent] = useState<number>(0);

  // Memory-only gated R2 paper state (never written to localStorage or Firestore)
  const [gatedMeta, setGatedMeta] = useState<GatedPaperMeta | null>(null);
  const [gatedQuestions, setGatedQuestions] = useState<GatedQuestionPublic[]>([]);
  const [gatedLoadingPhy, setGatedLoadingPhy] = useState(false);
  const [gatedLoadingSubjects, setGatedLoadingSubjects] = useState<SubjectName[]>([]);
  const [gatedError, setGatedError] = useState<string | null>(null);
  const [gatedScoreResult, setGatedScoreResult] =
    useState<GatedScoredPaperPayload | null>(null);
  const [isSubmittingGated, setIsSubmittingGated] = useState(false);
  const [upgradeModalInfo, setUpgradeModalInfo] = useState<{
    paperTitle: string;
  } | null>(null);
  const [readerMeta, setReaderMeta] = useState<PaperMetaDetail | null>(null);
  const [readerLoadingMeta, setReaderLoadingMeta] = useState(false);
  const [advActivePaper, setAdvActivePaper] = useState<AdvIndexPaper | null>(null);
  const [verifierTarget, setVerifierTarget] = useState<{
    exam: ExamType;
    year: number;
    shift: string;
  } | null>(null);
  const gatedLoadIdRef = useRef(0);

  const screenRef = useRef<ScreenView>(screen);
  screenRef.current = screen;
  const activeConfigRef = useRef<TestConfig | null>(activeConfig);
  activeConfigRef.current = activeConfig;
  const sessionQuestionsRef = useRef<JeeQuestion[]>(sessionQuestions);
  sessionQuestionsRef.current = sessionQuestions;
  const gatedQuestionsRef = useRef<GatedQuestionPublic[]>(gatedQuestions);
  gatedQuestionsRef.current = gatedQuestions;

  const navigateTo = useCallback(
    (
      nextScreen: ScreenView,
      overrides?: {
        branch?: "mock" | "pyq";
        exam?: ExamType;
        subject?: SubjectFilter;
        chapter?: string;
        year?: number | "All";
        replace?: boolean;
      }
    ) => {
      const nextState = {
        screen: nextScreen,
        activeBranch: overrides?.branch ?? activeBranch,
        selectedExam: overrides?.exam ?? selectedExam,
        pyqSubject: overrides?.subject ?? pyqSubject,
        pyqChapter: overrides?.chapter ?? pyqChapter,
        pyqYear: overrides?.year ?? pyqYear,
      };
      setScreen(nextScreen);
      if (typeof window !== "undefined") {
        const targetExam = overrides?.exam ?? selectedExam;
        const mockSearch =
          nextScreen === "mock-config"
            ? (() => {
                const saved = readPersistedMockConfig(targetExam);
                return saved ? buildMockConfigSearch(saved) : "";
              })()
            : "";
        const targetUrl = `${window.location.pathname}${mockSearch}#${nextScreen}`;
        if (overrides?.replace || screenRef.current === nextScreen) {
          window.history.replaceState(nextState, "", targetUrl);
        } else {
          window.history.pushState(nextState, "", targetUrl);
        }
      }
    },
    [activeBranch, selectedExam, pyqSubject, pyqChapter, pyqYear]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const initial = getInitialScreenFromHash();
    const initialSearch =
      initial === "mock-config"
        ? window.location.search ||
          (() => {
            const saved = readPersistedMockConfig(selectedExam);
            return saved ? buildMockConfigSearch(saved) : "";
          })()
        : "";
    window.history.replaceState(
      {
        screen: initial,
        activeBranch,
        selectedExam,
        pyqSubject,
        pyqChapter,
        pyqYear,
      },
      "",
      `${window.location.pathname}${initialSearch}#${initial}`
    );

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as
        | {
            screen?: ScreenView;
            activeBranch?: "mock" | "pyq";
            selectedExam?: ExamType;
            pyqSubject?: SubjectFilter;
            pyqChapter?: string;
            pyqYear?: number | "All";
          }
        | null;

      const hashScreen = parseScreenFromHash(window.location.hash);
      const requestedScreen: ScreenView =
        state?.screen &&
        (STATELESS_HASH_SCREENS.has(state.screen) ||
          state.screen === "cbt" ||
          state.screen === "adv-scan" ||
          state.screen === "report")
          ? state.screen
          : STATELESS_HASH_SCREENS.has(hashScreen)
          ? hashScreen
          : "home";

      if (state?.activeBranch) setActiveBranch(state.activeBranch);
      const urlExam =
        requestedScreen === "mock-config" ? readMockConfigExamFromUrl() : null;
      if (urlExam) {
        setSelectedExam(urlExam);
      } else if (state?.selectedExam) {
        setSelectedExam(state.selectedExam);
      }
      if (state?.pyqSubject) setPyqSubject(state.pyqSubject);
      if (state?.pyqChapter) setPyqChapter(state.pyqChapter);
      if (state?.pyqYear !== undefined) setPyqYear(state.pyqYear);

      if (
        (requestedScreen === "cbt" ||
          requestedScreen === "adv-scan" ||
          requestedScreen === "reader-omr" ||
          requestedScreen === "report") &&
        (!activeConfigRef.current ||
          (requestedScreen !== "reader-omr" &&
            requestedScreen !== "adv-scan" &&
            sessionQuestionsRef.current.length === 0 &&
            gatedQuestionsRef.current.length === 0 &&
            activeConfigRef.current.paperSource !== "r2-gated"))
      ) {
        const fallbackScreen: ScreenView =
          activeConfigRef.current?.mode === "mock"
            ? "mock-config"
            : activeConfigRef.current?.mode === "pyq"
            ? "pyq-subject"
            : "home";
        const fallbackSearch =
          fallbackScreen === "mock-config"
            ? window.location.search ||
              (() => {
                const saved = readPersistedMockConfig(
                  activeConfigRef.current?.exam ?? state?.selectedExam
                );
                return saved ? buildMockConfigSearch(saved) : "";
              })()
            : "";
        setScreen(fallbackScreen);
        window.history.replaceState(
          { ...state, screen: fallbackScreen },
          "",
          `${window.location.pathname}${fallbackSearch}#${fallbackScreen}`
        );
        return;
      }

      setScreen(requestedScreen);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
    // Intentionally run once on mount to bind browser trackpad swipe history
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Modals & Toast
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"signin" | "signup">(
    "signin"
  );
  const [showPaywallModal, setShowPaywallModal] = useState(false);
  const [paywallInitialPlanId, setPaywallInitialPlanId] = useState<PlanTierId | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const openPaywall = useCallback((planId?: PlanTierId) => {
    setPaywallInitialPlanId(planId ?? null);
    setShowPaywallModal(true);
  }, []);

  const openAuthModal = (mode: "signin" | "signup" = "signin") => {
    setAuthModalMode(mode);
    setShowAuthModal(true);
  };

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  // Trial & subscription clock tick — rolls over precisely at 12:00:00 AM local midnight and on tab focus
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    let midnightTimeoutId = 0;
    const scheduleNextMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        0,
        50
      ).getTime();
      const delay = Math.max(1000, nextMidnight - now.getTime());
      midnightTimeoutId = window.setTimeout(() => {
        setNowTick(Date.now());
        scheduleNextMidnight();
      }, delay);
    };

    scheduleNextMidnight();
    const intervalId = window.setInterval(() => setNowTick(Date.now()), 30000);
    const onVisibleOrFocus = () => {
      if (document.visibilityState === "visible") {
        setNowTick(Date.now());
      }
    };
    window.addEventListener("focus", onVisibleOrFocus);
    document.addEventListener("visibilitychange", onVisibleOrFocus);

    return () => {
      window.clearTimeout(midnightTimeoutId);
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onVisibleOrFocus);
      document.removeEventListener("visibilitychange", onVisibleOrFocus);
    };
  }, []);

  // Evaluate access status (Admin bypass for zerotukka@gmail.com + 24h trial)
  const access = useMemo(
    () =>
      evaluateAccessStatus(user, trialStartDate, planTier, planExpiry, nowTick),
    [user, trialStartDate, planTier, planExpiry, nowTick]
  );

  // Never keep paywall open if admin signs in
  useEffect(() => {
    if (access.isAdmin && showPaywallModal) {
      setShowPaywallModal(false);
    }
  }, [access.isAdmin, showPaywallModal]);

  const handleToggleTheme = () => {
    setTheme((t) => (t === "dark" ? "light" : "dark"));
  };

  const handleToggleEyeCare = () => {
    setEyeCare((prev) => {
      const next = !prev;
      showToast(
        next
          ? "Eye Care Mode enabled — balanced warm contrast"
          : "Eye Care Mode disabled"
      );
      return next;
    });
  };

  const syncingUidRef = useRef<string | null>(null);
  const syncChainRef = useRef<Promise<void>>(Promise.resolve());

  const syncFirebaseUser = useCallback(
    (
      fbUser: FirebaseUser,
      overrides?: AuthOverrides,
      announceSignIn = false
    ): Promise<void> => {
      if (!overrides && syncingUidRef.current === fbUser.uid) {
        return syncChainRef.current;
      }
      syncingUidRef.current = fbUser.uid;
      const run = async () => {
        try {
          const profile = await upsertUserProfileOnLogin(fbUser, overrides);
          setUser(profile);
          localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(profile));

          setTrialStartDate(profile.trialStartedAt);
          localStorage.setItem(
            STORAGE_KEYS.trialStart,
            String(profile.trialStartedAt)
          );
          setPlanTier(profile.planTier);
          localStorage.setItem(STORAGE_KEYS.planTier, profile.planTier);
          setPlanExpiry(profile.planExpiry);
          if (profile.planExpiry) {
            localStorage.setItem(
              STORAGE_KEYS.planExpiry,
              String(profile.planExpiry)
            );
          } else {
            localStorage.removeItem(STORAGE_KEYS.planExpiry);
          }

          const matchedPlan = JEE_PLANS.find((p) => p.id === profile.planTier);
          const resolvedPlanName =
            matchedPlan?.name ??
            (profile.planTier !== "free_trial" ? profile.planTier : null);
          setSubscribedPlanName(resolvedPlanName);
          if (resolvedPlanName) {
            localStorage.setItem(STORAGE_KEYS.subscription, resolvedPlanName);
          } else {
            localStorage.removeItem(STORAGE_KEYS.subscription);
          }

          const admin = isAdminEmail(profile.email);
          if (admin) {
            setShowPaywallModal(false);
          }

          void issueBackendSession(profile);

          const cloud = await loadStudentCloudData(profile.uid);
          setRecentAttempts(cloud.attempts);
          localStorage.setItem(
            STORAGE_KEYS.attempts,
            JSON.stringify(cloud.attempts)
          );
          setDailyActivity(cloud.dailyActivity);
          localStorage.setItem(
            STORAGE_KEYS.dailyActivity,
            JSON.stringify(cloud.dailyActivity)
          );
          setMistakeEntries(cloud.mistakeEntries);
          localStorage.setItem(
            STORAGE_KEYS.mistakeNotebook,
            JSON.stringify(cloud.mistakeEntries)
          );
          setStudySessions(cloud.studySessions);
          localStorage.setItem(
            STORAGE_KEYS.studySessions,
            JSON.stringify(cloud.studySessions)
          );

          if (announceSignIn) {
            showToast(
              admin
                ? `Signed in as ${profile.name} (Admin Access)`
                : `Synced account: ${profile.name}`
            );
          }
        } catch (err) {
          console.warn("Firestore profile/data sync warning:", err);
          const cleanEmail = normalizeEmail(fbUser.email);
          const admin = isAdminEmail(cleanEmail);
          const now = Date.now();
          const fallbackProfile: StudentProfile = {
            uid: fbUser.uid,
            name:
              overrides?.name ||
              fbUser.displayName ||
              cleanEmail.split("@")[0] ||
              "JEE Student",
            email: cleanEmail,
            contact: cleanEmail,
            authProvider: fbUser.providerData?.[0]?.providerId?.includes("google")
              ? "google"
              : "email",
            targetExam: overrides?.targetExam ?? "Both",
            planTier: admin ? "full_499" : "free_trial",
            planExpiry: null,
            trialStartedAt: trialStartDate || now,
            createdAt: now,
            lastLoginAt: now,
            signedInAt: now,
          };
          setUser(fallbackProfile);
          localStorage.setItem(
            STORAGE_KEYS.user,
            JSON.stringify(fallbackProfile)
          );
          void issueBackendSession(fallbackProfile);
          if (announceSignIn) {
            showToast(
              "Signed in — publish firestore.rules in Firebase Console (lockin-8bafe) to enable cloud sync."
            );
          }
        } finally {
          syncingUidRef.current = null;
        }
      };

      const chained = syncChainRef.current.then(run, run);
      syncChainRef.current = chained;
      return chained;
    },
    [issueBackendSession, showToast, trialStartDate]
  );

  // Subscribe to Firebase Auth state changes across reloads and sessions
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        void syncFirebaseUser(fbUser, undefined, false);
      } else {
        setAuthToken(null);
      }
    });
    return () => unsubscribe();
  }, [syncFirebaseUser]);

  const handleAuthSuccess = useCallback(
    async (overrides?: AuthOverrides) => {
      if (auth.currentUser) {
        await syncFirebaseUser(auth.currentUser, overrides, true);
      }
    },
    [syncFirebaseUser]
  );

  const handleSignOut = async () => {
    await signOut(auth).catch(() => undefined);
    setUser(null);
    setAuthToken(null);
    setSubscribedPlanName(null);
    setPlanTier("free_trial");
    setPlanExpiry(null);
    setRecentAttempts([]);
    setDailyActivity({});
    setMistakeEntries({});
    setStudySessions([]);
    localStorage.removeItem(STORAGE_KEYS.user);
    localStorage.removeItem(STORAGE_KEYS.subscription);
    localStorage.removeItem(STORAGE_KEYS.planTier);
    localStorage.removeItem(STORAGE_KEYS.planExpiry);
    localStorage.removeItem(STORAGE_KEYS.attempts);
    localStorage.removeItem(STORAGE_KEYS.dailyActivity);
    localStorage.removeItem(STORAGE_KEYS.mistakeNotebook);
    localStorage.removeItem(STORAGE_KEYS.studySessions);
    showToast("Signed out");
  };

  const handleToggleBookmark = (questionId: string) => {
    setBookmarkedIds((prev) => {
      const exists = prev.includes(questionId);
      const next = exists
        ? prev.filter((id) => id !== questionId)
        : [...prev, questionId];
      localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(next));
      return next;
    });
  };

  const handleUpdateMistake = useCallback(
    (
      questionId: string,
      patch: Partial<Pick<MistakeNotebookEntry, "mistakeType" | "notes" | "resolved">>
    ) => {
      setMistakeEntries((prev) => {
        const cur = prev[questionId];
        if (!cur) return prev;
        const next = {
          ...prev,
          [questionId]: { ...cur, ...patch },
        };
        localStorage.setItem(STORAGE_KEYS.mistakeNotebook, JSON.stringify(next));
        return next;
      });
      if (auth.currentUser) {
        void updateMistakeEntryFirestore(
          auth.currentUser.uid,
          questionId,
          patch
        ).catch((err) => console.warn("Mistake update sync error:", err));
      }
    },
    []
  );

  const handleDeleteMistake = useCallback((questionId: string) => {
    setMistakeEntries((prev) => {
      const next = { ...prev };
      delete next[questionId];
      localStorage.setItem(STORAGE_KEYS.mistakeNotebook, JSON.stringify(next));
      return next;
    });
    if (auth.currentUser) {
      void deleteMistakeEntryFirestore(auth.currentUser.uid, questionId).catch(
        (err) => console.warn("Mistake delete sync error:", err)
      );
    }
  }, []);

  const handleLogStudySession = useCallback(
    (minutes: number, label: string) => {
      const mins = Math.max(1, Math.round(minutes));
      const entry: StudyClockSession = {
        id: `clk_${Date.now()}`,
        timestamp: Date.now(),
        minutes: mins,
        label: label.trim() || "Focus Session",
      };
      setStudySessions((prev) => {
        const next = [entry, ...prev].slice(0, 120);
        localStorage.setItem(STORAGE_KEYS.studySessions, JSON.stringify(next));
        return next;
      });
      setDailyActivity((prev) => {
        const next = upsertDailyActivity(prev, { minutesStudied: mins });
        localStorage.setItem(STORAGE_KEYS.dailyActivity, JSON.stringify(next));
        return next;
      });
      if (auth.currentUser) {
        const uid = auth.currentUser.uid;
        void recordStudySessionFirestore(uid, entry).catch((err) =>
          console.warn("Study session sync error:", err)
        );
        void recordDailyActivityFirestore(uid, { minutesStudied: mins }).catch(
          (err) => console.warn("Daily activity sync error:", err)
        );
      }
      showToast(`Logged ${mins}m focus session to Prep Tracker`);
    },
    [showToast]
  );

  const handleSubscribe = async (
    plan: SubscriptionPlan,
    expiryMs: number,
    receipt?: VerifiedPaymentReceipt
  ) => {
    setSubscribedPlanName(plan.name);
    setPlanTier(plan.id);
    setPlanExpiry(expiryMs);
    localStorage.setItem(STORAGE_KEYS.subscription, plan.name);
    localStorage.setItem(STORAGE_KEYS.planTier, plan.id);
    localStorage.setItem(STORAGE_KEYS.planExpiry, String(expiryMs));

    if (user) {
      const updatedUser: StudentProfile = {
        ...user,
        planTier: plan.id,
        planExpiry: expiryMs,
      };
      setUser(updatedUser);
      localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(updatedUser));
    }

    if (auth.currentUser && receipt) {
      await activateSubscriptionInFirestore(auth.currentUser.uid, {
        orderId: receipt.orderId,
        paymentId: receipt.paymentId,
        planTier: plan.id,
        planExpiry: expiryMs,
        amountINR: receipt.amountINR,
      }).catch((err) =>
        console.warn("Subscription Firestore activation error:", err)
      );
    }

    setShowPaywallModal(false);
    showToast(`${plan.name} activated (₹${plan.priceINR})! Full access unlocked.`);
  };

  // Guard every exam selection trigger immediately if trial is expired (never blocks admin)
  const ensureExamAccess = useCallback((): boolean => {
    if (access.isAdmin || !access.isLocked) return true;
    setShowPaywallModal(true);
    return false;
  }, [access.isAdmin, access.isLocked]);

  // Flowchart Branch Handlers:
  const handleSelectJeeFromHome = () => {
    if (!ensureExamAccess()) return;
    navigateTo("mode-hub");
  };

  const handleSelectBranch = (branch: "mock" | "pyq") => {
    if (!ensureExamAccess()) return;
    setActiveBranch(branch);
    navigateTo("exam-select", { branch });
  };

  const handleSelectExam = (exam: ExamType) => {
    if (!ensureExamAccess()) return;
    setSelectedExam(exam);
    if (activeBranch === "mock") {
      navigateTo("mock-config", { exam });
    } else {
      navigateTo("pyq-subject", { exam });
    }
  };

  const firebaseAuthWaitedRef = useRef<string | null>(null);
  const authHeadersCacheRef = useRef<{
    uid: string;
    headers: GatedAuthHeadersInput;
    expiresAt: number;
  } | null>(null);
  const authHeadersInflightRef = useRef<Promise<GatedAuthHeadersInput> | null>(
    null
  );

  const getGatedAuthHeaders = useCallback(async (): Promise<GatedAuthHeadersInput> => {
    const activeUid = user?.uid || "";
    const now = Date.now();
    const cached = authHeadersCacheRef.current;
    if (
      cached &&
      cached.uid === activeUid &&
      cached.expiresAt > now &&
      (!authToken || cached.headers.authToken === authToken)
    ) {
      return cached.headers;
    }

    if (authHeadersInflightRef.current) {
      return authHeadersInflightRef.current;
    }

    const promise = (async (): Promise<GatedAuthHeadersInput> => {
      let tokenToUse = authToken;
      if (!tokenToUse && user) {
        tokenToUse = await issueBackendSession(user);
      }
      let currentUser = auth.currentUser;
      if (!currentUser && user && firebaseAuthWaitedRef.current !== user.uid) {
        firebaseAuthWaitedRef.current = user.uid;
        currentUser = await new Promise<FirebaseUser | null>((resolve) => {
          let settled = false;
          const timer = window.setTimeout(() => {
            if (!settled) {
              settled = true;
              unsub();
              resolve(auth.currentUser || null);
            }
          }, 650);
          const unsub = onAuthStateChanged(
            auth,
            (fbUser) => {
              if (!settled) {
                settled = true;
                window.clearTimeout(timer);
                unsub();
                resolve(fbUser);
              }
            },
            () => {
              if (!settled) {
                settled = true;
                window.clearTimeout(timer);
                unsub();
                resolve(null);
              }
            }
          );
        });
      }
      let firebaseIdToken: string | null = null;
      if (currentUser) {
        try {
          firebaseIdToken = await currentUser.getIdToken(false);
        } catch {
          firebaseIdToken = null;
        }
      }
      const headers: GatedAuthHeadersInput = {
        authToken: tokenToUse,
        firebaseIdToken,
      };
      if (tokenToUse || firebaseIdToken) {
        authHeadersCacheRef.current = {
          uid: activeUid,
          headers,
          expiresAt: Date.now() + 45_000,
        };
      }
      return headers;
    })().finally(() => {
      authHeadersInflightRef.current = null;
    });

    authHeadersInflightRef.current = promise;
    return promise;
  }, [authToken, user, issueBackendSession]);

  const handleStartTest = async (
    config: TestConfig,
    returnTarget?: "mock-config" | "pyq-subject" | "pyq"
  ) => {
    // Public Cloudflare R2 JEE Advanced path (2010–2026 via adv_index.json)
    if (config.paperSource === "r2-adv-public" && config.advPaperKey) {
      const runId = ++gatedLoadIdRef.current;
      let paper: AdvIndexPaper | undefined;
      try {
        const papers = await loadAdvIndex();
        if (gatedLoadIdRef.current !== runId) return;
        paper = papers.find((p) => p.paper === config.advPaperKey);
      } catch (err) {
        if (gatedLoadIdRef.current !== runId) return;
        showToast(
          err instanceof Error
            ? err.message
            : "Could not load JEE Advanced paper index."
        );
        return;
      }

      if (!paper) {
        showToast("Selected JEE Advanced paper was not found in the index.");
        return;
      }

      const hasKey = hasAdvAnswerKey(paper);
      setGatedMeta(null);
      setGatedQuestions([]);
      setGatedScoreResult(null);
      setGatedError(null);
      setSessionResponses({});
      setSessionTimeSpent(0);
      setReportReturnScreen(returnTarget ?? "mock-config");

      if (paper.mode === "full_page_scan") {
        setAdvActivePaper(paper);
        setSessionQuestions([]);
        setActiveConfig({
          ...config,
          exam: "JEE Advanced",
          year: paper.year,
          shift: `Paper ${paper.paperNumber}`,
          subject: "All",
          timed: false,
          paperSource: "r2-adv-public",
          advPaperKey: paper.paper,
          advMode: "full_page_scan",
          advWithAns: paper.with_ans,
          advAnswerKeyCount: getAdvAnswerKeyCount(paper),
          practiceOnly: true,
          totalPrinted: paper.count,
          toAttempt: paper.count,
          keyStatus: hasKey ? "verified" : "missing",
          paperNotice: !hasKey
            ? "Key pending — Practice Mode enabled. Auto-grading and scoring are disabled until the official answer key is added."
            : undefined,
        });
        navigateTo("adv-scan");
        return;
      }

      const questions = mapAdvPaperToQuestions(paper, config.subject);
      if (questions.length === 0) {
        showToast(
          `No ${
            config.subject === "All" ? "" : `${config.subject} `
          }questions found in ${paper.year} Paper ${paper.paperNumber}.`
        );
        return;
      }

      setAdvActivePaper(paper);
      setSessionQuestions(questions);
      setActiveConfig({
        ...config,
        exam: "JEE Advanced",
        year: paper.year,
        shift: `Paper ${paper.paperNumber}`,
        paperSource: "r2-adv-public",
        advPaperKey: paper.paper,
        advMode: "cropped",
        advWithAns: paper.with_ans,
        practiceOnly: !hasKey,
        totalPrinted: questions.length,
        toAttempt: questions.length,
        keyStatus: hasKey ? "verified" : "missing",
        paperNotice: !hasKey
          ? "Key pending — Practice Mode enabled. Auto-grading and scoring are disabled."
          : undefined,
      });
      navigateTo("cbt");
      return;
    }

    // Gated R2 paper path: launch CBT immediately on free/cached/pass-holder papers & fetch meta + subjects in parallel
    if (config.paperSource === "r2-gated" && config.gatedPaperId) {
      const paperId = config.gatedPaperId.trim().replace(/\/+$/, "");
      const runId = ++gatedLoadIdRef.current;
      const isFree = config.gatedPaperFree === true;
      const cachedAuth = authHeadersCacheRef.current?.expiresAt && authHeadersCacheRef.current.expiresAt > Date.now()
        ? authHeadersCacheRef.current.headers
        : undefined;
      const authHeadersPromise = isFree
        ? Promise.resolve(cachedAuth ?? ({} as GatedAuthHeadersInput))
        : getGatedAuthHeaders();

      const pattern = getExamPatternSpec(config.exam, config.year);
      const baseSubjects: Array<{ part: "phy" | "chem" | "math"; subject: SubjectName }> =
        config.subject === "Physics"
          ? [{ part: "phy", subject: "Physics" }]
          : config.subject === "Chemistry"
          ? [{ part: "chem", subject: "Chemistry" }]
          : config.subject === "Mathematics"
          ? [{ part: "math", subject: "Mathematics" }]
          : [
              { part: "phy", subject: "Physics" },
              { part: "chem", subject: "Chemistry" },
              { part: "math", subject: "Mathematics" },
            ];

      const cachedMeta = getCachedGatedPaperPart<GatedPaperMeta>(paperId, "meta", cachedAuth);
      const filterSubjectsByMeta = (metaObj: GatedPaperMeta | null) => {
        if (!metaObj?.sections || Array.isArray(metaObj.sections)) return baseSubjects;
        const filtered = baseSubjects.filter((item) => {
          const secObj = (metaObj.sections as Record<string, Record<string, { count?: number }> | undefined>)[item.part];
          if (!secObj) return true;
          const totalForPart = Object.values(secObj).reduce(
            (sum, rule) => sum + (rule?.count ?? 0),
            0
          );
          return totalForPart > 0;
        });
        return filtered.length > 0 ? filtered : baseSubjects;
      };

      // If paper is free, cached, or user is authenticated, enter CBT screen immediately with zero button stall
      const openImmediately = isFree || Boolean(cachedMeta) || Boolean(authToken);
      let resolvedSubjects = filterSubjectsByMeta(cachedMeta);

      if (openImmediately) {
        setGatedMeta(cachedMeta ?? null);
        setGatedQuestions([]);
        setGatedScoreResult(null);
        setGatedError(null);
        setGatedLoadingPhy(true);
        setGatedLoadingSubjects(resolvedSubjects.slice(1).map((t) => t.subject));
        setSessionQuestions([]);
        setSessionResponses({});
        setSessionTimeSpent(0);
        setActiveConfig({
          ...config,
          numericalLimitPerSubject:
            config.numericalLimitPerSubject !== undefined
              ? config.numericalLimitPerSubject
              : pattern.numericalLimitPerSubject,
          paperSource: "r2-gated",
          gatedPaperId: paperId,
          totalPrinted: cachedMeta?.totalPrinted ?? cachedMeta?.questionCount ?? config.totalPrinted,
          toAttempt: cachedMeta?.toAttempt || cachedMeta?.questionCount || config.toAttempt,
          markingLabel: cachedMeta?.marking?.mcq ?? "+4/-1",
        });
        setReportReturnScreen(returnTarget ?? "mock-config");
        navigateTo("cbt");
      }

      const authHeaders = await authHeadersPromise;
      if (gatedLoadIdRef.current !== runId) return;

      // Kick off meta fetch right away (instant 0ms hit if prefetched/cached)
      const metaPromise = fetchGatedPaperPart<GatedPaperMeta>(paperId, "meta", authHeaders);

      // For non-openImmediately (possible paid gate), wait for meta first before fetching subjects
      let meta: GatedPaperMeta;
      if (!openImmediately) {
        try {
          meta = await metaPromise;
        } catch (err) {
          if (err instanceof GatedPaperError && err.code === "pass_required") {
            setUpgradeModalInfo({
              paperTitle: `${config.exam} ${config.year} (${config.shift})`,
            });
            return;
          }
          showToast(
            err instanceof Error
              ? err.message
              : "This paper is not available right now."
          );
          return;
        }
        if (gatedLoadIdRef.current !== runId) return;
        resolvedSubjects = filterSubjectsByMeta(meta);
        setGatedMeta(meta);
        setGatedQuestions([]);
        setGatedScoreResult(null);
        setGatedError(null);
        setGatedLoadingPhy(true);
        setGatedLoadingSubjects(resolvedSubjects.slice(1).map((t) => t.subject));
        setSessionQuestions([]);
        setSessionResponses({});
        setSessionTimeSpent(0);
        setActiveConfig({
          ...config,
          numericalLimitPerSubject:
            config.numericalLimitPerSubject !== undefined
              ? config.numericalLimitPerSubject
              : pattern.numericalLimitPerSubject,
          paperSource: "r2-gated",
          gatedPaperId: paperId,
          totalPrinted: meta.totalPrinted ?? meta.questionCount,
          toAttempt: meta.toAttempt || meta.questionCount,
          markingLabel: meta.marking?.mcq ?? "+4/-1",
        });
        setReportReturnScreen(returnTarget ?? "mock-config");
        navigateTo("cbt");
      }

      // Start ALL subject requests in parallel right alongside meta (1 round-trip instead of 3!)
      const loadedByPart: Partial<Record<"phy" | "chem" | "math", GatedQuestionPublic[]>> = {};
      const rawPayloads: Partial<Record<"phy" | "chem" | "math", GatedSubjectPayload>> = {};
      let activeMeta: GatedPaperMeta | null = openImmediately ? cachedMeta : meta!;

      const flushOrdered = () => {
        if (!activeMeta) return;
        for (const t of resolvedSubjects) {
          if (!loadedByPart[t.part] && rawPayloads[t.part]) {
            loadedByPart[t.part] = mapSubjectPayloadToQuestions(
              activeMeta,
              rawPayloads[t.part]!,
              paperId
            );
          }
        }
        const merged: GatedQuestionPublic[] = [];
        for (const t of resolvedSubjects) {
          if (loadedByPart[t.part]) {
            merged.push(...loadedByPart[t.part]!);
          }
        }
        setGatedQuestions(merged);
      };

      const first = resolvedSubjects[0];
      const rest = resolvedSubjects.slice(1);

      const firstSubjectPromise = fetchGatedPaperPart<GatedSubjectPayload>(
        paperId,
        first.part,
        authHeaders
      );

      const restPromise =
        rest.length > 0
          ? Promise.allSettled(
              rest.map(async (item) => {
                try {
                  const payload = await fetchGatedPaperPart<GatedSubjectPayload>(
                    paperId,
                    item.part,
                    authHeaders
                  );
                  if (gatedLoadIdRef.current !== runId) return;
                  rawPayloads[item.part] = payload;
                  flushOrdered();
                } catch {
                  // Ignore secondary load errors cleanly
                } finally {
                  if (gatedLoadIdRef.current === runId) {
                    setGatedLoadingSubjects((prev) =>
                      prev.filter((s) => s !== item.subject)
                    );
                  }
                }
              })
            )
          : Promise.resolve();

      // Wait for meta (if opened immediately) & first subject in parallel
      if (openImmediately) {
        try {
          const [resolvedMeta, firstPayload] = await Promise.all([
            metaPromise,
            firstSubjectPromise,
          ]);
          if (gatedLoadIdRef.current !== runId) return;
          activeMeta = resolvedMeta;
          resolvedSubjects = filterSubjectsByMeta(resolvedMeta);
          setGatedMeta(resolvedMeta);
          setActiveConfig((prev) =>
            prev
              ? {
                  ...prev,
                  totalPrinted: resolvedMeta.totalPrinted ?? resolvedMeta.questionCount,
                  toAttempt: resolvedMeta.toAttempt || resolvedMeta.questionCount,
                  markingLabel: resolvedMeta.marking?.mcq ?? "+4/-1",
                }
              : prev
          );
          rawPayloads[first.part] = firstPayload;
          flushOrdered();
          setGatedLoadingPhy(false);
        } catch (err) {
          if (gatedLoadIdRef.current !== runId) return;
          setGatedLoadingPhy(false);
          setGatedLoadingSubjects([]);
          if (err instanceof GatedPaperError && err.code === "pass_required") {
            setUpgradeModalInfo({
              paperTitle: `${config.exam} ${config.year} (${config.shift})`,
            });
            navigateTo(returnTarget ?? "mock-config");
            return;
          }
          setGatedError(
            err instanceof Error ? err.message : "Failed to load paper questions."
          );
          return;
        }
      } else {
        try {
          const firstPayload = await firstSubjectPromise;
          if (gatedLoadIdRef.current !== runId) return;
          rawPayloads[first.part] = firstPayload;
          flushOrdered();
          setGatedLoadingPhy(false);
        } catch (err) {
          if (gatedLoadIdRef.current !== runId) return;
          setGatedLoadingPhy(false);
          setGatedLoadingSubjects([]);
          if (err instanceof GatedPaperError && err.code === "pass_required") {
            setUpgradeModalInfo({
              paperTitle: `${config.exam} ${config.year} (${config.shift})`,
            });
            navigateTo(returnTarget ?? "mock-config");
            return;
          }
          setGatedError(
            err instanceof Error ? err.message : "Failed to load paper questions."
          );
          return;
        }
      }

      await restPromise;
      return;
    }

    // Unparsed / missing-key R2 Worker paper: launch honest Reader + OMR logging mode
    if (config.omrMode && config.workerSlug) {
      const runId = ++gatedLoadIdRef.current;
      const pattern = getExamPatternSpec(config.exam, config.year);
      setGatedMeta(null);
      setGatedQuestions([]);
      setGatedScoreResult(null);
      setGatedError(null);
      setReaderMeta(null);
      setReaderLoadingMeta(true);
      setActiveConfig({
        ...config,
        numericalLimitPerSubject:
          config.numericalLimitPerSubject !== undefined
            ? config.numericalLimitPerSubject
            : pattern.numericalLimitPerSubject,
      });
      setReportReturnScreen(returnTarget ?? "mock-config");
      navigateTo("reader-omr");

      const metaKey = config.workerMetaKey || config.workerSlug;
      fetchPaperMeta(metaKey)
        .then((meta) => {
          if (gatedLoadIdRef.current !== runId) return;
          setReaderMeta(meta);
        })
        .finally(() => {
          if (gatedLoadIdRef.current === runId) {
            setReaderLoadingMeta(false);
          }
        });
      return;
    }

    if (!ensureExamAccess()) return;
    const runId = ++gatedLoadIdRef.current;
    const loaded = await loadShiftPaper(
      config.exam,
      config.year,
      config.shift,
      config.subject,
      config.chapter,
      config.yearFilter
    );
    if (gatedLoadIdRef.current !== runId) return;
    const pattern = getExamPatternSpec(config.exam, config.year);
    setGatedMeta(null);
    setGatedQuestions([]);
    setGatedScoreResult(null);
    setGatedError(null);
    setActiveConfig({
      ...config,
      numericalLimitPerSubject:
        config.numericalLimitPerSubject !== undefined
          ? config.numericalLimitPerSubject
          : pattern.numericalLimitPerSubject,
      paperSource: loaded.paperSource,
      paperMode: loaded.mode ?? config.paperMode ?? null,
      keyStatus: loaded.keyStatus ?? config.keyStatus ?? null,
      paperNotice: loaded.notice ?? config.paperNotice,
    });
    setReportReturnScreen(
      returnTarget ?? (config.mode === "mock" ? "mock-config" : "pyq-subject")
    );
    setSessionQuestions(loaded.questions);
    setSessionResponses({});
    setSessionTimeSpent(0);
    navigateTo("cbt");
  };

  const handleStartUntimedPyq = (
    subject: SubjectFilter,
    chapter: string,
    year: number | "All" = "All"
  ) => {
    if (!ensureExamAccess()) return;
    setPyqSubject(subject);
    setPyqChapter(chapter);
    setPyqYear(year);
    navigateTo("pyq", { subject, chapter, year });
  };

  const handleStartTimedDrillFromPyq = (
    exam: ExamType,
    subject: SubjectFilter,
    chapter = "All",
    yearFilter: number | "All" = "All"
  ) => {
    handleStartTest(
      {
        exam,
        mode: "pyq",
        year: yearFilter === "All" ? 2026 : yearFilter,
        yearFilter,
        shift:
          chapter !== "All"
            ? chapter
            : exam === "JEE Advanced"
            ? "Paper 1"
            : "Jan Shift 1",
        subject,
        chapter,
        timed: true,
        durationMinutes: 30,
      },
      "pyq"
    );
  };

  const logAttemptAndOpenReport = useCallback(
    (
      config: TestConfig,
      questions: JeeQuestion[],
      responses: Record<string, QuestionResponse>,
      timeSpentSeconds: number
    ) => {
      setActiveConfig(config);
      setSessionQuestions(questions);
      setSessionResponses(responses);
      setSessionTimeSpent(timeSpentSeconds);

      let correctCount = 0;
      let incorrectCount = 0;
      let unattemptedCount = 0;
      let score = 0;
      let maxScore = 0;

      const subjectSummary: Record<
        SubjectName,
        { count: number; correct: number; score: number; max: number }
      > = {
        Physics: { count: 0, correct: 0, score: 0, max: 0 },
        Chemistry: { count: 0, correct: 0, score: 0, max: 0 },
        Mathematics: { count: 0, correct: 0, score: 0, max: 0 },
      };

      const wrongItemsToLog: Array<{
        questionId: string;
        subject: SubjectName;
        chapter: string;
        paperId: string;
        questionText: string;
        userAnswer: string;
        correctAnswer: string;
      }> = [];

      const paperId = buildPaperId(config.exam, config.year, config.shift);

      questions.forEach((q) => {
        if (q.keyPending) return;
        const resp = responses[q.id];
        const res = evaluateQuestion(q, resp);
        maxScore += q.marksCorrect;
        score += res.marks;
        const subBucket = subjectSummary[q.subject];
        if (subBucket) {
          subBucket.count++;
          subBucket.max += q.marksCorrect;
          subBucket.score += res.marks;
          if (res.status === "correct") subBucket.correct++;
        }
        if (res.status === "correct") {
          correctCount++;
        } else if (res.status === "incorrect") {
          incorrectCount++;
          wrongItemsToLog.push({
            questionId: q.id,
            subject: q.subject,
            chapter: q.chapter,
            paperId,
            questionText: q.prompt,
            userAnswer: formatUserChoiceText(q, resp),
            correctAnswer: formatCorrectChoiceText(q),
          });
        } else {
          unattemptedCount++;
        }
      });

      const attempted = correctCount + incorrectCount;
      const accuracyPercent =
        attempted > 0 ? Math.round((correctCount / attempted) * 100) : 0;

      const record: TestAttemptRecord = {
        id: `attempt-${Date.now()}`,
        paperId,
        timestamp: Date.now(),
        exam: config.exam,
        year: config.year,
        shift: config.shift,
        subject: config.subject,
        timed: config.timed,
        durationMinutes: config.durationMinutes,
        timeSpentSeconds,
        totalQuestions: questions.length,
        correctCount,
        incorrectCount,
        unattemptedCount,
        score,
        maxScore,
        accuracyPercent,
        subjectSummary,
      };

      // Overwrite latest per paperId retaining bestScore
      setRecentAttempts((prev) => {
        const next = upsertMockAttemptByPaper(prev, record);
        localStorage.setItem(STORAGE_KEYS.attempts, JSON.stringify(next));
        return next;
      });

      // Persist independent dailyActivity (survives mock overwrites)
      setDailyActivity((prev) => {
        const next = upsertDailyActivity(prev, {
          questionsSolved: attempted,
          minutesStudied: Math.max(1, Math.round(timeSpentSeconds / 60)),
          testsCompleted: 1,
        });
        localStorage.setItem(STORAGE_KEYS.dailyActivity, JSON.stringify(next));
        return next;
      });

      // Auto-log wrong answers into persistent Mistake Notebook
      if (wrongItemsToLog.length > 0) {
        setMistakeEntries((prev) => {
          const next = upsertWrongMistakes(prev, wrongItemsToLog);
          localStorage.setItem(
            STORAGE_KEYS.mistakeNotebook,
            JSON.stringify(next)
          );
          return next;
        });
      }

      // Sync mock overwrite, independent daily activity, and persistent mistakes to Firestore
      if (auth.currentUser) {
        const uid = auth.currentUser.uid;
        void saveMockAttemptOverwrite(uid, record).catch((err) =>
          console.warn("Mock attempt Firestore overwrite error:", err)
        );
        void recordDailyActivityFirestore(uid, {
          questionsSolved: attempted,
          minutesStudied: Math.max(1, Math.round(timeSpentSeconds / 60)),
          testsCompleted: 1,
        }).catch((err) =>
          console.warn("Daily activity Firestore error:", err)
        );
        if (wrongItemsToLog.length > 0) {
          void upsertMistakeNotebookFirestore(uid, wrongItemsToLog).catch(
            (err) => console.warn("Mistake notebook Firestore error:", err)
          );
        }
      }

      navigateTo("report");
    },
    [navigateTo]
  );

  const handleSubmitCbt = useCallback(
    async (responses: Record<string, QuestionResponse>, timeSpentSeconds: number) => {
      if (!activeConfig) return;

      // Practice Mode (key pending): never auto-grade or record a fake score
      if (
        activeConfig.paperSource === "r2-adv-public" &&
        activeConfig.practiceOnly
      ) {
        showToast(
          "Practice session finished · Answer key pending (not auto-graded)."
        );
        navigateTo(reportReturnScreen || "mock-config");
        return;
      }

      if (activeConfig.paperSource === "r2-gated" && activeConfig.gatedPaperId) {
        setIsSubmittingGated(true);
        try {
          const authHeaders = await getGatedAuthHeaders();
          const scored = await scoreGatedPaper(
            activeConfig.gatedPaperId,
            gatedQuestions,
            responses,
            authHeaders
          );
          setSessionResponses(responses);
          setSessionTimeSpent(timeSpentSeconds);
          setGatedScoreResult(scored);

          const paperId = buildPaperId(
            activeConfig.exam,
            activeConfig.year,
            activeConfig.shift
          );
          const record: TestAttemptRecord = {
            id: `attempt-${Date.now()}`,
            paperId,
            timestamp: Date.now(),
            exam: activeConfig.exam,
            year: activeConfig.year,
            shift: activeConfig.shift,
            subject: activeConfig.subject,
            timed: activeConfig.timed,
            durationMinutes: activeConfig.durationMinutes,
            timeSpentSeconds,
            totalQuestions: scored.totalQuestions,
            correctCount: scored.correctCount,
            incorrectCount: scored.incorrectCount,
            unattemptedCount: scored.unattemptedCount,
            score: scored.totalScore,
            maxScore: scored.maxScore,
            accuracyPercent: scored.accuracyPercent,
            subjectSummary: scored.subjectSummary,
          };

          const attempted = scored.correctCount + scored.incorrectCount;
          setRecentAttempts((prev) => {
            const next = upsertMockAttemptByPaper(prev, record);
            localStorage.setItem(STORAGE_KEYS.attempts, JSON.stringify(next));
            return next;
          });
          setDailyActivity((prev) => {
            const next = upsertDailyActivity(prev, {
              questionsSolved: attempted,
              minutesStudied: Math.max(1, Math.round(timeSpentSeconds / 60)),
              testsCompleted: 1,
            });
            localStorage.setItem(STORAGE_KEYS.dailyActivity, JSON.stringify(next));
            return next;
          });

          if (auth.currentUser) {
            const uid = auth.currentUser.uid;
            void saveMockAttemptOverwrite(uid, record).catch((err) =>
              console.warn("Mock attempt Firestore overwrite error:", err)
            );
            void recordDailyActivityFirestore(uid, {
              questionsSolved: attempted,
              minutesStudied: Math.max(1, Math.round(timeSpentSeconds / 60)),
              testsCompleted: 1,
            }).catch((err) =>
              console.warn("Daily activity Firestore error:", err)
            );
          }

          navigateTo("report");
        } catch (err) {
          showToast(
            err instanceof Error
              ? err.message
              : "Could not grade test right now. Please try again."
          );
        } finally {
          setIsSubmittingGated(false);
        }
        return;
      }

      setGatedScoreResult(null);
      logAttemptAndOpenReport(
        activeConfig,
        sessionQuestions,
        responses,
        timeSpentSeconds
      );
    },
    [
      activeConfig,
      gatedQuestions,
      getGatedAuthHeaders,
      navigateTo,
      showToast,
      sessionQuestions,
      logAttemptAndOpenReport,
      reportReturnScreen,
    ]
  );

  const handleSubmitAdvScanScore = useCallback(
    async (submission: AdvScanViewerSubmission) => {
      if (!activeConfig || isSubmittingGated) return;
      const { paper, responses, elapsedSeconds } = submission;
      const entries = getSortedAdvAnswerKeys(paper);
      const questions = mapAdvScanAnswerKeysToQuestions(paper);
      const gradableCount = questions.filter((q) => !q.keyPending).length;
      if (entries.length === 0 || gradableCount === 0) {
        showToast("No official answer keys available to auto-grade this paper yet.");
        return;
      }

      const mappedResponses: Record<string, QuestionResponse> = {};
      entries.forEach((entry) => {
        const rawAns = String(responses[entry.r2_key] ?? "").trim();
        if (!rawAns) return;
        const qId = buildAdvScanQuestionId(paper.paper, entry.r2_key);
        const parsed = parseAdvAnswerKey(entry.ans);
        if (parsed.kind === "numeric") {
          mappedResponses[qId] = {
            selectedIndices: [],
            numericValue: rawAns,
            markedForReview: false,
            visited: true,
          };
        } else {
          const indices = Array.from(
            new Set(
              (rawAns.toUpperCase().match(/[A-D]/g) ?? []).map(
                (ch) => ch.charCodeAt(0) - 65
              )
            )
          ).sort((a, b) => a - b);
          if (indices.length > 0) {
            mappedResponses[qId] = {
              selectedIndices: indices,
              numericValue: "",
              markedForReview: false,
              visited: true,
            };
          }
        }
      });

      // Grade immediately from the official question_answer_keys already loaded in adv_index.json
      // (avoids 404 failures from /api/paper/score when split meta/phy/chem/math files are absent).
      setGatedScoreResult(null);
      setGatedQuestions([]);
      logAttemptAndOpenReport(
        {
          ...activeConfig,
          exam: "JEE Advanced",
          year: paper.year,
          shift: `Paper ${paper.paperNumber}`,
          subject: "All",
          paperSource: "r2-adv-public",
          advPaperKey: paper.paper,
          advMode: "full_page_scan",
          advAnswerKeyCount: gradableCount,
          practiceOnly: false,
          keyStatus: "verified",
          totalPrinted: questions.length,
          toAttempt: gradableCount,
        },
        questions,
        mappedResponses,
        elapsedSeconds
      );
    },
    [activeConfig, isSubmittingGated, logAttemptAndOpenReport, showToast]
  );

  const handleFinishUntimedPyqReport = useCallback(
    (
      questions: JeeQuestion[],
      responses: Record<string, QuestionResponse>,
      timeSpentSeconds: number,
      exam: ExamType,
      subject: SubjectFilter
    ) => {
      const untimedConfig: TestConfig = {
        exam,
        mode: "pyq",
        year: 2026,
        shift: "Untimed PYQ Set",
        subject,
        timed: false,
        durationMinutes: 0,
      };
      setReportReturnScreen("pyq");
      logAttemptAndOpenReport(
        untimedConfig,
        questions,
        responses,
        timeSpentSeconds
      );
    },
    [logAttemptAndOpenReport]
  );

  const activeNavSection: NavSection = useMemo(() => {
    if (screen === "tracking") return "tracking";
    if (screen === "clock") return "clock";
    if (screen === "notebook") return "notebook";
    if (screen === "syllabus") return "syllabus";
    if (screen === "about") return "about";
    return "home";
  }, [screen]);

  const handleTopNav = (section: NavSection) => {
    if (section === "home") navigateTo("home");
    else if (section === "tracking") navigateTo("tracking");
    else if (section === "clock") navigateTo("clock");
    else if (section === "notebook") navigateTo("notebook");
    else if (section === "syllabus") navigateTo("syllabus");
    else if (section === "about") navigateTo("about");
  };

  // True OLED Pitch Black #000000 + clean neutral dot-grid (no blue BG wash)
  const gridPalette = useMemo(() => {
    if (eyeCare) {
      return theme === "dark"
        ? {
            background: "#0A0908",
            lineColor: "rgba(232, 220, 198, 0.12)",
            glowColor: "#F2DEC0",
            intensity: 42,
          }
        : {
            background: "#EDE6D6",
            lineColor: "rgba(64, 50, 32, 0.14)",
            glowColor: "#54432D",
            intensity: 50,
          };
    }
    return theme === "dark"
      ? {
          background: "#000000",
          lineColor: "rgba(255, 255, 255, 0.11)",
          glowColor: "#E4E4E7",
          intensity: 42,
        }
      : {
          background: "#F3F2EE",
          lineColor: "rgba(20, 20, 20, 0.16)",
          glowColor: "#2E8BFF",
          intensity: 58,
        };
  }, [theme, eyeCare]);

  const totalNotebookCount =
    bookmarkedIds.length + Object.keys(mistakeEntries).length;

  return (
    <MotionConfig reducedMotion="user">
      {showIntro && (
        <IntroOverlay
          onDone={handleIntroDone}
          reducedMotion={reducedMotion}
        />
      )}

      {!showIntro && showNewYearIntro && (
        <NewYearVideoIntro
          onDone={handleNewYearDone}
          reducedMotion={reducedMotion}
        />
      )}

      <div
        style={{ color: "var(--surface-ink)" }}
        className="relative min-h-screen flex flex-col overflow-x-clip transition-colors duration-300"
      >
        {/* Interactive Canvas LiquidGrid Background (paused during intro & video for smooth 60fps) */}
        {!showIntro && !showNewYearIntro && (
          <div className="fixed inset-0 -z-10 transform-gpu pointer-events-none">
            <LiquidGrid
              mode="dots"
              background={gridPalette.background}
              lineColor={gridPalette.lineColor}
              glowColor={gridPalette.glowColor}
              cellSize={20}
              lineWidth={1.25}
              radius={58}
              intensity={gridPalette.intensity}
              sensitivity={44}
              reducedMotion={reducedMotion}
            />
          </div>
        )}

        {/* Gentle warm optical glaze when Eye Care is active */}
        {eyeCare && (
          <div
            aria-hidden="true"
            className="fixed inset-0 pointer-events-none z-[60] transition-opacity duration-300"
            style={{
              background:
                theme === "dark"
                  ? "rgba(255, 196, 118, 0.045)"
                  : "rgba(255, 204, 128, 0.08)",
            }}
          />
        )}

        {/* Hide main top bar during distraction-free CBT / Reader+OMR exam */}
        {screen !== "cbt" && screen !== "reader-omr" && (
          <TopNavBar
            theme={theme}
            onToggleTheme={handleToggleTheme}
            eyeCare={eyeCare}
            onToggleEyeCare={handleToggleEyeCare}
            activeNav={activeNavSection}
            onNavigate={handleTopNav}
            user={user}
            onOpenAuth={openAuthModal}
            onReplayIntro={() => setShowIntro(true)}
            reducedMotion={reducedMotion}
          />
        )}

        {/* Instant Screen Router (no AnimatePresence mode="wait" exit delay) */}
        <main className="flex-1">
          <div
            key={screen}
            className={reducedMotion ? undefined : "animate-view-enter"}
          >
            {screen === "home" && (
              <HomeScreen
                onSelectJee={handleSelectJeeFromHome}
                onSelectUpcomingExam={(examName) =>
                  showToast(
                    `${examName} is coming soon — JEE Main & Advanced are live!`
                  )
                }
                recentAttempts={recentAttempts}
                bookmarkCount={totalNotebookCount}
                isSubscribed={access.hasPaidPlan}
                subscribedPlanName={subscribedPlanName}
                planExpiry={access.activePlanExpiry}
                nowTick={nowTick}
                trialHoursLeft={access.trialHoursLeft}
                isTrialLocked={access.isLocked}
                isAdmin={access.isAdmin}
                onOpenPaywall={(planId) => {
                  if (!access.isAdmin) openPaywall(planId);
                }}
                onOpenTracking={() => navigateTo("tracking")}
                onOpenAbout={() => navigateTo("about")}
                reducedMotion={reducedMotion}
              />
            )}

            {screen === "tracking" && (
              <PrepTrackingScreen
                attempts={recentAttempts}
                studySessions={studySessions}
                dailyActivity={dailyActivity}
                bookmarkCount={totalNotebookCount}
                onStartExam={() => {
                  if (ensureExamAccess()) navigateTo("mode-hub");
                }}
                onOpenSyllabus={() => navigateTo("syllabus")}
                onOpenNotebook={() => navigateTo("notebook")}
                onOpenClock={() => navigateTo("clock")}
                onBack={() => navigateTo("home")}
                reducedMotion={reducedMotion}
              />
            )}

            {screen === "clock" && (
              <FocusClockScreen
                onLogStudySession={handleLogStudySession}
                onOpenTracking={() => navigateTo("tracking")}
                onBack={() => navigateTo("home")}
                reducedMotion={reducedMotion}
              />
            )}

            {screen === "mode-hub" && (
              <ModeHubScreen
                onBack={() => navigateTo("home")}
                onSelectBranch={handleSelectBranch}
                reducedMotion={reducedMotion}
              />
            )}

            {screen === "exam-select" && (
              <ExamSelectorScreen
                branch={activeBranch}
                onBack={() => navigateTo("mode-hub")}
                onSelectExam={handleSelectExam}
                reducedMotion={reducedMotion}
              />
            )}

            {screen === "mock-config" && (
              <MockConfigScreen
                exam={selectedExam}
                onSelectExam={setSelectedExam}
                onBack={() => navigateTo("exam-select")}
                onStartTest={handleStartTest}
                onOpenImportJson={(exam, year, shift) =>
                  setVerifierTarget({ exam, year, shift })
                }
                reducedMotion={reducedMotion}
              />
            )}

            {screen === "pyq-subject" && (
              <PyqSubjectScreen
                exam={selectedExam}
                onBack={() => navigateTo("exam-select")}
                onStartTimedPyq={handleStartTest}
                onStartUntimedPyq={handleStartUntimedPyq}
                reducedMotion={reducedMotion}
              />
            )}

            {screen === "pyq" && (
              <PyqPracticeScreen
                initialExam={selectedExam}
                initialSubject={pyqSubject}
                initialChapter={pyqChapter}
                initialYear={pyqYear === "All" ? "All" : String(pyqYear)}
                onBack={() => navigateTo("pyq-subject")}
                bookmarkedIds={bookmarkedIds}
                onToggleBookmark={handleToggleBookmark}
                onStartTimedDrill={handleStartTimedDrillFromPyq}
                onFinishReport={handleFinishUntimedPyqReport}
                reducedMotion={reducedMotion}
              />
            )}

            {screen === "cbt" && activeConfig && (
              <CbtExamScreen
                key={`${activeConfig.paperSource ?? "local"}:${
                  activeConfig.gatedPaperId ||
                  activeConfig.advPaperKey ||
                  `${activeConfig.exam}-${activeConfig.year}-${activeConfig.shift}`
                }:${activeConfig.subject}:${activeConfig.mode}`}
                config={activeConfig}
                questions={sessionQuestions}
                bookmarkedIds={bookmarkedIds}
                onToggleBookmark={handleToggleBookmark}
                onSubmitTest={handleSubmitCbt}
                onExit={() => {
                  gatedLoadIdRef.current += 1;
                  navigateTo(
                    reportReturnScreen ||
                      (activeConfig.mode === "mock" ? "mock-config" : "pyq-subject")
                  );
                }}
                reducedMotion={reducedMotion}
                gatedMeta={gatedMeta}
                gatedQuestions={gatedQuestions}
                gatedLoadingPhy={gatedLoadingPhy}
                gatedLoadingSubjects={gatedLoadingSubjects}
                gatedError={gatedError}
                userWatermark={
                  user
                    ? `${user.name} · ${user.uid.slice(0, 8)}`
                    : "LockkIn(x) Free Preview"
                }
                isSubmittingGated={isSubmittingGated}
                getAuthHeaders={getGatedAuthHeaders}
              />
            )}

            {screen === "adv-scan" && activeConfig && advActivePaper && (
              <AdvScanViewerScreen
                key={`adv-scan:${activeConfig.advPaperKey ?? advActivePaper.paper}`}
                config={activeConfig}
                paper={advActivePaper}
                onExit={() => {
                  gatedLoadIdRef.current += 1;
                  navigateTo(reportReturnScreen || "mock-config");
                }}
                onSubmitScore={handleSubmitAdvScanScore}
                reducedMotion={reducedMotion}
              />
            )}

            {screen === "reader-omr" && activeConfig && (
              <ReaderOmrMockScreen
                key={`reader-omr:${activeConfig.workerSlug ?? `${activeConfig.exam}-${activeConfig.year}-${activeConfig.shift}`}`}
                config={activeConfig}
                meta={readerMeta}
                loadingMeta={readerLoadingMeta}
                onExit={() => {
                  gatedLoadIdRef.current += 1;
                  navigateTo(reportReturnScreen || "mock-config");
                }}
                onUseSampleBank={() =>
                  handleStartTest(
                    {
                      ...activeConfig,
                      omrMode: false,
                    },
                    reportReturnScreen
                  )
                }
                onOpenImportJson={() =>
                  setVerifierTarget({
                    exam: activeConfig.exam,
                    year: activeConfig.year,
                    shift: activeConfig.shift,
                  })
                }
                reducedMotion={reducedMotion}
              />
            )}

            {screen === "report" && activeConfig && (
              <AnalyticsReportScreen
                config={activeConfig}
                questions={sessionQuestions}
                responses={sessionResponses}
                timeSpentSeconds={sessionTimeSpent}
                bookmarkedIds={bookmarkedIds}
                onToggleBookmark={handleToggleBookmark}
                onRetake={() => {
                  if (
                    activeConfig.timed ||
                    activeConfig.paperSource === "r2-gated" ||
                    activeConfig.paperSource === "r2-adv-public"
                  ) {
                    handleStartTest(activeConfig, reportReturnScreen);
                  } else {
                    navigateTo("pyq");
                  }
                }}
                onBackHome={() =>
                  navigateTo(
                    reportReturnScreen ||
                      (activeConfig.mode === "mock"
                        ? "mock-config"
                        : activeConfig.timed
                        ? "pyq-subject"
                        : "pyq")
                  )
                }
                reducedMotion={reducedMotion}
                gatedMeta={gatedMeta}
                gatedScoreResult={gatedScoreResult}
                gatedQuestions={gatedQuestions}
                userWatermark={
                  user
                    ? `${user.name} · ${user.uid.slice(0, 8)}`
                    : "LockkIn(x) Free Preview"
                }
                getAuthHeaders={getGatedAuthHeaders}
              />
            )}

            {screen === "syllabus" && (
              <SyllabusScreen
                onBack={() => navigateTo("home")}
                reducedMotion={reducedMotion}
              />
            )}

            {screen === "notebook" && (
              <NotebookScreen
                bookmarkedIds={bookmarkedIds}
                onRemoveBookmark={handleToggleBookmark}
                mistakeEntries={mistakeEntries}
                onUpdateMistake={handleUpdateMistake}
                onDeleteMistake={handleDeleteMistake}
                onBack={() => navigateTo("home")}
                onGoToPyq={() => {
                  if (!ensureExamAccess()) return;
                  setActiveBranch("pyq");
                  navigateTo("exam-select", { branch: "pyq" });
                }}
                reducedMotion={reducedMotion}
              />
            )}

            {screen === "about" && (
              <AboutScreen
                onBack={() => navigateTo("home")}
                onStartExams={() => {
                  if (ensureExamAccess()) navigateTo("mode-hub");
                }}
                onOpenSyllabus={() => navigateTo("syllabus")}
                onOpenNotebook={() => navigateTo("notebook")}
                reducedMotion={reducedMotion}
              />
            )}

            {screen === "pyq-review" && (
              <PyqPilotReviewScreen onBack={() => navigateTo("home")} />
            )}
          </div>
        </main>

        {/* Minimal Contact & Support Footer */}
        {screen !== "cbt" && (
          <footer
            className={`border-t py-4 px-4 sm:px-6 text-center text-xs transition-colors ${
              screen === "about"
                ? "bg-[#050308] border-white/10 text-white/60"
                : "border-black/8 dark:border-white/8 text-[#141414]/55 dark:text-[#F4F3EF]/55"
            }`}
          >
            <span>Feedback, bug reports or answer key support: </span>
            <a
              href="mailto:ZeroTukka@gmail.com?subject=LockkIn(x)%20Feedback"
              className={`font-semibold hover:underline ${
                screen === "about" ? "text-[#E2C6FF]" : "text-[#2E8BFF]"
              }`}
            >
              ZeroTukka@gmail.com
            </a>
            <span aria-hidden="true" className="mx-2 opacity-40">
              ·
            </span>
            <button
              type="button"
              onClick={() => navigateTo("about")}
              className="font-semibold hover:underline cursor-pointer"
            >
              About LockkIn(x)
            </button>
          </footer>
        )}

        {/* Page-wide Mouse Scroll & Section Jump Navigator */}
        <ScrollNavigator routeKey={screen} reducedMotion={reducedMotion} />

        {/* Floating GlassActionMenu */}
        {screen !== "cbt" && (
          <GlassActionMenu
            theme={theme}
            onToggleTheme={handleToggleTheme}
            eyeCare={eyeCare}
            onToggleEyeCare={handleToggleEyeCare}
            onOpenTracking={() => navigateTo("tracking")}
            onOpenClock={() => navigateTo("clock")}
            onOpenSyllabus={() => navigateTo("syllabus")}
            onOpenNotebook={() => navigateTo("notebook")}
            onOpenAbout={() => navigateTo("about")}
            bookmarkCount={totalNotebookCount}
            reducedMotion={reducedMotion}
          />
        )}

        {/* Account Sign In / Profile Modal */}
        <AuthModal
          isOpen={showAuthModal}
          initialMode={authModalMode}
          onClose={() => setShowAuthModal(false)}
          user={user}
          onAuthSuccess={handleAuthSuccess}
          onSignOut={handleSignOut}
          isSubscribed={access.hasPaidPlan}
          subscribedPlanName={subscribedPlanName}
          planExpiry={access.activePlanExpiry}
          nowTick={nowTick}
          trialHoursLeft={access.trialHoursLeft}
          isTrialLocked={access.isLocked}
          onOpenPaywall={() => {
            if (!access.isAdmin) openPaywall();
          }}
          reducedMotion={reducedMotion}
        />

        {/* 24-Hour Trial Lock / Indian Rupee Razorpay Subscription Modal (never shown for admin) */}
        {!access.isAdmin && (
          <WalletStackModal
            isOpen={showPaywallModal}
            onClose={() => {
              setShowPaywallModal(false);
              setPaywallInitialPlanId(null);
            }}
            onSubscribe={handleSubscribe}
            trialHoursExpired={access.trialHoursElapsed}
            user={user}
            authToken={authToken}
            currentPlanTier={access.hasPaidPlan ? access.activePlanTier : null}
            initialPlanId={paywallInitialPlanId}
            onEnsureSession={issueBackendSession}
            onRequireAuth={() => {
              showToast("Please sign in first to pay via Razorpay");
              openAuthModal("signin");
            }}
            canDismiss={true}
            reducedMotion={reducedMotion}
          />
        )}

        {/* Upgrade modal shown when a paid R2 paper returns 403 pass_required */}
        <AnimatePresence>
          {upgradeModalInfo && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md"
              role="dialog"
              aria-modal="true"
            >
              <motion.div
                initial={
                  reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }
                }
                animate={{ opacity: 1, scale: 1 }}
                exit={
                  reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }
                }
                transition={PIECE_MOTION.responsive}
                className="w-full max-w-md rounded-[26px] glass-panel-strong p-6 shadow-2xl space-y-4"
              >
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#2E8BFF]">
                    Active Pass Required
                  </p>
                  <h3 className="font-display text-xl font-bold text-[#141414] dark:text-[#F4F3EF]">
                    Unlock {upgradeModalInfo.paperTitle}
                  </h3>
                  <p className="text-sm text-[#141414]/70 dark:text-[#F4F3EF]/70 leading-relaxed">
                    Any active paid pass (starting at the 30-day plan) unlocks every
                    JEE Main & Advanced paper from 2010 to 2026.
                  </p>
                </div>
                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setUpgradeModalInfo(null)}
                    className="px-4 py-2.5 rounded-xl glass-panel text-xs font-semibold cursor-pointer"
                  >
                    Not Now
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUpgradeModalInfo(null);
                      openPaywall();
                    }}
                    className="px-5 py-2.5 rounded-xl bg-[#2E8BFF] text-white text-xs font-bold shadow-[0_8px_22px_rgba(46,139,255,0.3)] hover:brightness-105 cursor-pointer"
                  >
                    View Passes & Upgrade
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Official JSON Paper Verifier / Importer Modal */}
        {verifierTarget && (
            <PaperVerifierModal
              isOpen={Boolean(verifierTarget)}
              onClose={() => setVerifierTarget(null)}
              exam={verifierTarget.exam}
              year={verifierTarget.year}
              shift={verifierTarget.shift}
              onSaved={(count) =>
                showToast(`Saved verified JSON paper (${count} questions).`)
              }
              onLaunchVerified={() => {
                const target = verifierTarget;
                setVerifierTarget(null);
                handleStartTest(
                  {
                    exam: target.exam,
                    mode: "mock",
                    year: target.year,
                    shift: target.shift,
                    subject: activeConfig?.subject ?? "All",
                    timed: activeConfig?.timed ?? true,
                    durationMinutes: activeConfig?.durationMinutes ?? 180,
                    omrMode: false,
                  },
                  "mock-config"
                );
              }}
              reducedMotion={reducedMotion}
            />
        )}

        {/* Action Feedback Toast */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={
                reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.96 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }
              }
              transition={PIECE_MOTION.responsive}
              className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full glass-panel-strong text-xs font-semibold text-[#141414] dark:text-[#F4F3EF] shadow-lg whitespace-nowrap"
            >
              {toastMessage}
            </motion.div>
          )}
        </AnimatePresence>
        {/* Startup Sorry Notice Popup from Gaurav (Close/Cut or Read More) */}
        <SorryNoticeModal
          isOpen={
            showSorryPopup &&
            !showNewYearIntro &&
            !showIntro &&
            screen !== "cbt" &&
            screen !== "reader-omr"
          }
          onClose={() => setShowSorryPopup(false)}
          onReadMore={() => {
            setShowSorryPopup(false);
            navigateTo("about");
            window.setTimeout(() => {
              const target = document.getElementById("sorry-note");
              target?.scrollIntoView({
                behavior: reducedMotion ? "auto" : "smooth",
                block: "start",
              });
            }, 180);
          }}
          onClickDeveloper={() => {
            setShowSorryPopup(false);
            navigateTo("about");
            window.setTimeout(() => {
              const target = document.getElementById("developer-creator");
              target?.scrollIntoView({
                behavior: reducedMotion ? "auto" : "smooth",
                block: "start",
              });
            }, 180);
          }}
          reducedMotion={reducedMotion}
        />
      </div>
    </MotionConfig>
  );
}
