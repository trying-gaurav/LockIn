export type ExamType = "JEE Main" | "JEE Advanced";

export type SubjectName = "Physics" | "Chemistry" | "Mathematics";

export type SubjectFilter = "All" | SubjectName;

export type QuestionKind = "single" | "multi" | "numeric";

export type DifficultyLevel = "Easy" | "Moderate" | "Hard";

export type PlanTierId =
  | "free_trial"
  | "starter_149"
  | "core_249"
  | "full_499"
  | "plan_1m_34"
  | "plan_3m_59"
  | "plan_6m_89"
  | "plan_1y_129"
  | "plan_dropper_149"
  | "plan_2y_199";

export type TargetExamPref = "JEE Main" | "JEE Advanced" | "Both";

export type MistakeType = "silly_mistake" | "concept_gap" | "time_trap";

export interface JeeQuestion {
  id: string;
  exam: ExamType;
  year: number;
  shift: string;
  subject: SubjectName;
  chapter: string;
  kind: QuestionKind;
  section?: "A" | "B";
  difficulty: DifficultyLevel;
  marksCorrect: number;
  marksWrong: number;
  partialMarksPerCorrect?: number;
  isDropped?: boolean;
  keyPending?: boolean;
  answerCropBottomPx?: number;
  officialSource?: string;
  imageUrl?: string;
  optionImages?: (string | null)[];
  prompt: string;
  options?: string[];
  correctIndices?: number[];
  correctNumeric?: string;
  numericMin?: number;
  numericMax?: number;
  numericTolerance?: number;
  formulaHintTitle: string;
  formulaHint: string;
  solution: string;
}

export interface PaperPatternSpec {
  label: string;
  totalOffered: number;
  totalAttempt: number;
  perSubjectOffered: number;
  perSubjectAttempt: number;
  numericalOfferedPerSubject: number;
  numericalLimitPerSubject: number | null;
  hasChoiceInNumerical: boolean;
  partialMarking: boolean;
}

export type PaperMode =
  | "structured"
  | "text_with_q"
  | "text_no_q"
  | "image_only"
  | (string & {});

export type PaperKeyStatus =
  | "verified"
  | "matched"
  | "missing"
  | (string & {});

export interface PaperManifestEntry {
  slug: string;
  exam: ExamType;
  year: number;
  shift: string;
  rawShift?: string;
  questionCount: number;
  mode?: PaperMode | null;
  keyStatus?: PaperKeyStatus | null;
  metaKey?: string;
  verifiedBy?: string;
  hasStructuredQuestions?: boolean;
}

export interface PaperMetaDetail {
  id: string;
  title?: string;
  exam?: string;
  year?: number | string;
  slug?: string;
  sourcePdf?: string;
  sourcePdfUrl?: string;
  mode?: PaperMode | null;
  totalPdfPages?: number;
  qMarkerPages?: number;
  matchedSessionKeys?: string[];
  sessionKeyUrls?: string[];
  keyStatus?: PaperKeyStatus | null;
  pageImageUrls?: string[];
  totalQuestions?: number;
  counts?: Partial<Record<"phy" | "chem" | "math", number>>;
  subjects?: string[];
}

export interface ShiftOption {
  code: string;
  paperId: string;
  dateLabel: string;
  sessionLabel: string;
  shiftLabel: string;
  slugOverride?: string;
  available?: boolean;
  free?: boolean;
  paperIdOverride?: string;
  workerEntry?: PaperManifestEntry;
  hasCustomImport?: boolean;
  /** Distinguishes full auto-scored CBT papers from unparsed PDF/OMR reader entries. */
  slotKind?: "cbt" | "pdf-omr" | "coming-soon" | "adv-practice" | "adv-scan";
  questionCount?: number;
  toAttempt?: number;
  advPaperKey?: string;
  advMode?: "cropped" | "full_page_scan";
  withAns?: number;
  answerKeyCount?: number;
}

export type PaletteStatus =
  | "not-visited"
  | "not-answered"
  | "answered"
  | "marked"
  | "answered-marked";

export interface QuestionResponse {
  selectedIndices: number[];
  numericValue: string;
  markedForReview: boolean;
  visited: boolean;
}

export interface TestConfig {
  exam: ExamType;
  mode: "mock" | "pyq";
  year: number;
  yearFilter?: number | "All";
  shift: string;
  subject: SubjectFilter;
  chapter?: string;
  timed: boolean;
  durationMinutes: number; // 1 to 180
  numericalLimitPerSubject?: number | null;
  paperSource?:
    | "official-json"
    | "sample-bank"
    | "custom-verified"
    | "r2-gated"
    | "r2-adv-public";
  gatedPaperId?: string;
  gatedPaperFree?: boolean;
  advPaperKey?: string;
  advMode?: "cropped" | "full_page_scan";
  advWithAns?: number;
  advAnswerKeyCount?: number;
  practiceOnly?: boolean;
  totalPrinted?: number;
  toAttempt?: number;
  markingLabel?: string;
  paperMode?: PaperMode | null;
  keyStatus?: PaperKeyStatus | null;
  paperNotice?: string;
  omrMode?: boolean;
  workerSlug?: string;
  workerMetaKey?: string;
  readerMeta?: PaperMetaDetail | null;
}

export interface TestAttemptRecord {
  id: string;
  paperId?: string;
  timestamp: number;
  exam: ExamType;
  year: number;
  shift: string;
  subject: SubjectFilter;
  timed: boolean;
  durationMinutes: number;
  timeSpentSeconds: number;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  score: number;
  bestScore?: number;
  maxScore: number;
  accuracyPercent: number;
  subjectSummary?: Record<
    SubjectName,
    { count: number; correct: number; score: number; max: number }
  >;
}

export interface DailyActivityRecord {
  date: string; // YYYY-MM-DD
  questionsSolved: number;
  minutesStudied: number;
  testsCompleted: number;
  updatedAt: number;
}

export interface MistakeNotebookEntry {
  questionId: string;
  subject: SubjectName;
  chapter: string;
  paperId: string;
  questionText: string;
  userAnswer: string;
  correctAnswer: string;
  mistakeType: MistakeType;
  notes: string;
  timesWrong: number;
  lastWrongAt: number;
  resolved: boolean;
}

export interface StudyClockSession {
  id: string;
  timestamp: number;
  minutes: number;
  label: string;
}

export interface StudentProfile {
  uid: string;
  name: string;
  email: string;
  authProvider: "email" | "google";
  targetExam: TargetExamPref;
  planTier: PlanTierId;
  planExpiry: number | null;
  trialStartedAt: number;
  createdAt: number;
  lastLoginAt: number;
  contact?: string;
  targetYear?: string;
  signedInAt?: number;
}

export interface SyllabusChapter {
  subject: SubjectName;
  chapter: string;
  weightage: string;
  keyFormulas: string[];
}
