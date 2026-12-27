import { ExamType, SubjectFilter } from "../data/jeeTypes";

export const MOCK_CONFIG_STORAGE_KEY = "mock_config_last_state_v1";

export type MockConfigMode = "cbt" | "scan" | "practice";

export interface PersistedMockConfigState {
  exam: ExamType;
  year: number;
  shift: string;
  subject: SubjectFilter;
  timed: boolean;
  durationMinutes: number;
  mode?: MockConfigMode;
  paper?: string;
  cardIndex?: number;
  updatedAt: number;
}

export interface MockConfigStoreShape {
  lastExam?: ExamType;
  byExam: Partial<Record<ExamType, PersistedMockConfigState>>;
}

const VALID_SUBJECTS: ReadonlySet<SubjectFilter> = new Set([
  "All",
  "Physics",
  "Chemistry",
  "Mathematics",
]);

const VALID_EXAMS: ReadonlySet<ExamType> = new Set([
  "JEE Main",
  "JEE Advanced",
]);

const VALID_MODES: ReadonlySet<MockConfigMode> = new Set([
  "cbt",
  "scan",
  "practice",
]);

function normalizeExam(raw: string | null | undefined): ExamType | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (VALID_EXAMS.has(trimmed as ExamType)) return trimmed as ExamType;
  const lower = trimmed.toLowerCase();
  if (lower === "jee-main" || lower === "main") return "JEE Main";
  if (lower === "jee-advanced" || lower === "advanced" || lower === "adv") {
    return "JEE Advanced";
  }
  return null;
}

function normalizeSubject(raw: string | null | undefined): SubjectFilter | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (VALID_SUBJECTS.has(trimmed as SubjectFilter)) {
    return trimmed as SubjectFilter;
  }
  return null;
}

function normalizeMode(raw: string | null | undefined): MockConfigMode | undefined {
  if (!raw) return undefined;
  const lower = raw.trim().toLowerCase() as MockConfigMode;
  return VALID_MODES.has(lower) ? lower : undefined;
}

function getEffectiveSearchParams(): URLSearchParams | null {
  if (typeof window === "undefined") return null;
  const search = window.location.search;
  if (search && search.length > 1) {
    return new URLSearchParams(search);
  }
  const hash = window.location.hash || "";
  const qIdx = hash.indexOf("?");
  if (qIdx >= 0 && qIdx + 1 < hash.length) {
    return new URLSearchParams(hash.slice(qIdx + 1));
  }
  return null;
}

export function readMockConfigExamFromUrl(): ExamType | null {
  const params = getEffectiveSearchParams();
  if (!params) return null;
  return normalizeExam(params.get("exam"));
}

function parseStore(): MockConfigStoreShape {
  if (typeof window === "undefined") return { byExam: {} };
  try {
    const raw = window.sessionStorage.getItem(MOCK_CONFIG_STORAGE_KEY);
    if (!raw) return { byExam: {} };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return { byExam: {} };
    const obj = parsed as Partial<MockConfigStoreShape> & Partial<PersistedMockConfigState>;

    // Support direct single-record shape gracefully if encountered
    if (typeof obj.year === "number" && obj.exam && VALID_EXAMS.has(obj.exam)) {
      return {
        lastExam: obj.exam,
        byExam: {
          [obj.exam]: obj as PersistedMockConfigState,
        },
      };
    }

    const byExam =
      obj.byExam && typeof obj.byExam === "object" ? obj.byExam : {};
    return {
      lastExam:
        obj.lastExam && VALID_EXAMS.has(obj.lastExam) ? obj.lastExam : undefined,
      byExam,
    };
  } catch {
    return { byExam: {} };
  }
}

export function readPersistedMockConfig(
  exam?: ExamType
): PersistedMockConfigState | null {
  const store = parseStore();
  const targetExam = exam ?? store.lastExam;
  if (!targetExam) return null;
  const entry = store.byExam[targetExam];
  if (!entry || !Number.isFinite(entry.year)) return null;
  return entry;
}

export function readMockConfigFromUrl(
  fallbackExam: ExamType
): Partial<PersistedMockConfigState> | null {
  const params = getEffectiveSearchParams();
  if (!params) return null;

  const hasAny =
    params.has("year") ||
    params.has("paper") ||
    params.has("shift") ||
    params.has("mode") ||
    params.has("subject") ||
    params.has("exam");
  if (!hasAny) return null;

  const urlExam = normalizeExam(params.get("exam"));
  // Ignore URL params belonging to a different exam when switching tabs explicitly
  if (urlExam && urlExam !== fallbackExam) {
    return null;
  }

  const partial: Partial<PersistedMockConfigState> = {
    exam: urlExam ?? fallbackExam,
  };

  const yearStr = params.get("year");
  if (yearStr !== null) {
    const y = Number(yearStr);
    if (Number.isFinite(y) && y >= 2000 && y <= 2100) {
      partial.year = Math.round(y);
    }
  }

  const paper = params.get("paper") ?? params.get("shift");
  if (paper !== null && paper.trim() !== "") {
    partial.shift = paper.trim();
    partial.paper = paper.trim();
  }

  const mode = normalizeMode(params.get("mode"));
  if (mode) partial.mode = mode;

  const subject = normalizeSubject(params.get("subject"));
  if (subject) partial.subject = subject;

  const timedStr = params.get("timed");
  if (timedStr === "1" || timedStr === "true") partial.timed = true;
  if (timedStr === "0" || timedStr === "false") partial.timed = false;

  const durStr = params.get("dur") ?? params.get("duration");
  if (durStr !== null) {
    const d = Number(durStr);
    if (Number.isFinite(d) && d >= 1 && d <= 180) {
      partial.durationMinutes = Math.round(d);
    }
  }

  const cardStr = params.get("card");
  if (cardStr !== null) {
    const c = Number(cardStr);
    if (Number.isFinite(c) && c >= 0) {
      partial.cardIndex = Math.round(c);
    }
  }

  return partial;
}

export interface HydratedMockConfigResult {
  state: PersistedMockConfigState;
  source: "url" | "session" | "default";
  hasExplicitYear: boolean;
  hasExplicitShift: boolean;
}

/**
 * Deterministic hydration order: URL query params -> sessionStorage -> default (2026).
 */
export function hydrateMockConfigState(
  exam: ExamType,
  preferUrl = true
): HydratedMockConfigResult {
  const fromSession = readPersistedMockConfig(exam);
  const fromUrl = preferUrl ? readMockConfigFromUrl(exam) : null;

  const base: PersistedMockConfigState = {
    exam,
    year: 2026,
    shift: "",
    subject: "All",
    timed: true,
    durationMinutes: 180,
    updatedAt: Date.now(),
  };

  if (fromUrl) {
    const year = fromUrl.year ?? fromSession?.year ?? base.year;
    const shift =
      fromUrl.shift ??
      (fromUrl.year !== undefined && fromUrl.year !== fromSession?.year
        ? ""
        : fromSession?.shift ?? base.shift);
    return {
      state: {
        exam,
        year,
        shift,
        subject: fromUrl.subject ?? fromSession?.subject ?? base.subject,
        timed: fromUrl.timed ?? fromSession?.timed ?? base.timed,
        durationMinutes:
          fromUrl.durationMinutes ??
          fromSession?.durationMinutes ??
          base.durationMinutes,
        mode: fromUrl.mode ?? fromSession?.mode,
        paper: fromUrl.paper ?? shift,
        cardIndex: fromUrl.cardIndex ?? fromSession?.cardIndex,
        updatedAt: Date.now(),
      },
      source: "url",
      hasExplicitYear: fromUrl.year !== undefined || fromSession !== null,
      hasExplicitShift: Boolean(shift),
    };
  }

  if (fromSession) {
    return {
      state: {
        ...base,
        ...fromSession,
        exam,
      },
      source: "session",
      hasExplicitYear: Number.isFinite(fromSession.year),
      hasExplicitShift: Boolean(fromSession.shift),
    };
  }

  return {
    state: base,
    source: "default",
    hasExplicitYear: false,
    hasExplicitShift: false,
  };
}

export function writePersistedMockConfig(state: PersistedMockConfigState): void {
  if (typeof window === "undefined") return;
  try {
    const store = parseStore();
    const next: MockConfigStoreShape = {
      lastExam: state.exam,
      byExam: {
        ...store.byExam,
        [state.exam]: {
          ...state,
          paper: state.paper || state.shift,
          updatedAt: Date.now(),
        },
      },
    };
    window.sessionStorage.setItem(MOCK_CONFIG_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore sessionStorage quota/privacy errors
  }
}

export function buildMockConfigSearch(state: PersistedMockConfigState): string {
  const params = new URLSearchParams();
  params.set("exam", state.exam);
  params.set("year", String(state.year));
  if (state.paper || state.shift) {
    params.set("paper", state.paper || state.shift);
  }
  if (state.mode) {
    params.set("mode", state.mode);
  }
  if (state.subject !== "All") {
    params.set("subject", state.subject);
  }
  if (!state.timed) {
    params.set("timed", "0");
  }
  if (state.timed && state.durationMinutes !== 180) {
    params.set("dur", String(state.durationMinutes));
  }
  if (typeof state.cardIndex === "number" && state.cardIndex >= 0) {
    params.set("card", String(state.cardIndex));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function syncMockConfigUrl(state: PersistedMockConfigState): void {
  if (typeof window === "undefined") return;
  const hashBase = (window.location.hash || "").split("?")[0];
  if (hashBase !== "#mock-config") return;

  const search = buildMockConfigSearch(state);
  const nextUrl = `${window.location.pathname}${search}#mock-config`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextUrl === currentUrl) return;

  window.history.replaceState(window.history.state, "", nextUrl);
}
