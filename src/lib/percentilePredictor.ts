/**
 * Client-side JEE Main Percentile Predictor using Fritsch-Carlson / PCHIP
 * monotone cubic Hermite interpolation over shift/session anchor datasets.
 * Supports independent section-wise curves (Physics, Chemistry, Mathematics),
 * shift/session-aware normalization, strict [0, 100] clamping, NTA-style
 * rounding (up to 7 decimal places), and official tie-breaking rules.
 * Zero external APIs or backend calls.
 */

export type AnchorPoint = [number, number];

export type JeeSectionName = "Physics" | "Chemistry" | "Mathematics";

export interface ShiftPercentileEntry {
  label: string;
  points: AnchorPoint[];
  session?: "S1" | "S2";
  /**
   * Optional difficulty normalization multiplier (>1 for tougher shifts, <1 for easier shifts).
   * Applied only when projecting from a non-exact baseline/session curve.
   */
  difficultyFactor?: number;
  /** Optional independent section-wise marks-to-percentile anchor curves (out of 100 each). */
  sections?: Partial<Record<JeeSectionName, AnchorPoint[]>>;
  totalCandidates?: number;
  _isPlaceholder?: boolean;
}

export interface YearPercentileBucket {
  default?: ShiftPercentileEntry;
  S1?: ShiftPercentileEntry;
  S2?: ShiftPercentileEntry;
  [shiftKey: string]: ShiftPercentileEntry | undefined;
}

export interface PercentileDataset {
  _note?: string;
  default?: ShiftPercentileEntry;
  [year: string]:
    | Record<string, ShiftPercentileEntry>
    | YearPercentileBucket
    | ShiftPercentileEntry
    | string
    | undefined;
}

export type CalibrationStatus =
  | "shift-calibrated"
  | "session-estimate"
  | "sample-estimate";

export interface ShiftPercentileLookupResult {
  entry: ShiftPercentileEntry;
  isExactShift: boolean;
  calibrationStatus: CalibrationStatus;
  sourceLabel: string;
  isPlaceholder: boolean;
  session: "S1" | "S2" | null;
}

export interface PercentilePrediction {
  percentile: number;
  low: number;
  high: number;
  rawPercentile: number;
  precision: number;
}

export interface SectionScoreInput {
  score?: number | null;
  max?: number | null;
  count?: number | null;
}

export interface SectionPercentileResult {
  subject: JeeSectionName;
  score: number | null;
  max: number | null;
  normalizedScore100: number | null;
  prediction: PercentilePrediction | null;
  isSectionCalibrated: boolean;
}

export interface JeeMainReportPercentiles {
  overall: PercentilePrediction;
  effectiveTotalMarks: number;
  maxTotalMarks: number;
  isTotalScaled: boolean;
  sections: Record<JeeSectionName, SectionPercentileResult>;
  lookup: ShiftPercentileLookupResult;
  tieBreakOrder: readonly string[];
}

export interface TieBreakCandidate {
  total: number;
  math: number;
  physics: number;
  chemistry: number;
  negatives: number;
}

export const NTA_DEFAULT_PRECISION = 7;
export const NTA_TIE_BREAK_ORDER = [
  "Total",
  "Mathematics",
  "Physics",
  "Chemistry",
  "Fewer Negatives",
] as const;

const UNCERTAINTY_MARKS_DELTA = 8;
const SECTION_NAMES: readonly JeeSectionName[] = [
  "Physics",
  "Chemistry",
  "Mathematics",
];

function safeFiniteNumber(value: unknown, fallback = 0): number {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function roundNtaPercentile(
  value: number,
  precision = NTA_DEFAULT_PRECISION
): number {
  const dp = Math.round(clamp(safeFiniteNumber(precision, NTA_DEFAULT_PRECISION), 0, 7));
  const factor = Math.pow(10, dp);
  const clamped = clamp(safeFiniteNumber(value, 0), 0, 100);
  const rounded = Math.round((clamped + Number.EPSILON) * factor) / factor;
  // Normalize -0 to 0 and re-clamp after rounding
  const clean = clamp(rounded, 0, 100);
  return clean === 0 ? 0 : clean;
}

export function formatNtaPercentile(
  value: number | null | undefined,
  precision = NTA_DEFAULT_PRECISION
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "N/A";
  }
  const dp = Math.round(clamp(safeFiniteNumber(precision, NTA_DEFAULT_PRECISION), 0, 7));
  return roundNtaPercentile(value, dp).toFixed(dp);
}

/**
 * Normalizes anchor points: keeps finite pairs, sorts by marks ascending,
 * collapses duplicate x values (keeping the max y to stay non-decreasing),
 * and enforces non-decreasing percentile values within [0, 100].
 */
function normalizePoints(points: AnchorPoint[]): AnchorPoint[] {
  const valid = points
    .filter(
      (p): p is AnchorPoint =>
        Array.isArray(p) &&
        p.length >= 2 &&
        Number.isFinite(p[0]) &&
        Number.isFinite(p[1])
    )
    .map(([x, y]): AnchorPoint => [x, clamp(y, 0, 100)])
    .sort((a, b) => a[0] - b[0]);

  const deduped: AnchorPoint[] = [];
  for (const [x, y] of valid) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev[0] === x) {
      prev[1] = Math.max(prev[1], y);
    } else {
      const monotonicY = prev ? Math.max(prev[1], y) : y;
      deduped.push([x, monotonicY]);
    }
  }
  return deduped;
}

/**
 * Computes PCHIP (Fritsch-Carlson) monotone cubic tangents at each anchor node.
 */
function computeMonotoneSlopes(pts: AnchorPoint[]): number[] {
  const n = pts.length;
  if (n < 2) return [0];

  const h: number[] = new Array(n - 1);
  const delta: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    h[i] = pts[i + 1][0] - pts[i][0];
    delta[i] = (pts[i + 1][1] - pts[i][1]) / h[i];
  }

  const d: number[] = new Array(n).fill(0);

  if (n === 2) {
    d[0] = delta[0];
    d[1] = delta[0];
    return d;
  }

  // Interior points: weighted harmonic mean (Fritsch-Butland / PCHIP formula)
  for (let i = 1; i < n - 1; i++) {
    if (delta[i - 1] === 0 || delta[i] === 0 || delta[i - 1] * delta[i] < 0) {
      d[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      d[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    }
  }

  const computeEndpointSlope = (
    h0: number,
    h1: number,
    m0: number,
    m1: number
  ): number => {
    let slope = ((2 * h0 + h1) * m0 - h0 * m1) / (h0 + h1);
    if (slope * m0 <= 0) {
      slope = 0;
    } else if (Math.abs(slope) > Math.abs(3 * m0)) {
      slope = 3 * m0;
    }
    return slope;
  };

  d[0] = computeEndpointSlope(h[0], h[1], delta[0], delta[1]);
  d[n - 1] = computeEndpointSlope(
    h[n - 2],
    h[n - 3],
    delta[n - 2],
    delta[n - 3]
  );

  // Fritsch-Carlson overshoot guard across every interval
  for (let i = 0; i < n - 1; i++) {
    if (delta[i] === 0) {
      d[i] = 0;
      d[i + 1] = 0;
    } else {
      const alpha = d[i] / delta[i];
      const beta = d[i + 1] / delta[i];
      const radiusSq = alpha * alpha + beta * beta;
      if (radiusSq > 9) {
        const tau = 3 / Math.sqrt(radiusSq);
        d[i] = tau * alpha * delta[i];
        d[i + 1] = tau * beta * delta[i];
      }
    }
  }

  return d;
}

/**
 * Evaluates raw (unrounded) monotone cubic interpolation at `marks`, strictly clamped to [0, 100].
 */
export function evaluatePchipPoint(
  marks: number,
  points: AnchorPoint[]
): number {
  const safeMarks = safeFiniteNumber(marks, 0);
  const pts = normalizePoints(points);
  const n = pts.length;
  if (n === 0) return 0;
  if (n === 1) return clamp(pts[0][1], 0, 100);

  if (safeMarks <= pts[0][0]) return clamp(pts[0][1], 0, 100);
  if (safeMarks >= pts[n - 1][0]) return clamp(pts[n - 1][1], 0, 100);

  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid][0] <= safeMarks) lo = mid;
    else hi = mid;
  }

  const x0 = pts[lo][0];
  const x1 = pts[hi][0];
  const y0 = pts[lo][1];
  const y1 = pts[hi][1];

  if (safeMarks === x0) return clamp(y0, 0, 100);
  if (safeMarks === x1) return clamp(y1, 0, 100);

  const slopes = computeMonotoneSlopes(pts);
  const h = x1 - x0;
  const t = (safeMarks - x0) / h;
  const t2 = t * t;
  const t3 = t2 * t;

  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  const interpolated =
    h00 * y0 + h10 * h * slopes[lo] + h01 * y1 + h11 * h * slopes[hi];
  return clamp(interpolated, Math.min(y0, y1), Math.max(y0, y1));
}

/**
 * Predicts NTA percentile for given marks and anchor points.
 * Clamped strictly to [0, 100] with configurable NTA precision (default: 7 decimals).
 */
export function predictPercentile(
  marks: number,
  points: AnchorPoint[],
  options?: {
    precision?: number;
    uncertaintyDelta?: number;
  }
): PercentilePrediction {
  const precision = options?.precision ?? NTA_DEFAULT_PRECISION;
  const delta = Math.max(
    0,
    safeFiniteNumber(options?.uncertaintyDelta, UNCERTAINTY_MARKS_DELTA)
  );
  const safeMarks = safeFiniteNumber(marks, 0);
  const rawPercentile = evaluatePchipPoint(safeMarks, points);
  const percentile = roundNtaPercentile(rawPercentile, precision);
  const low = roundNtaPercentile(
    evaluatePchipPoint(safeMarks - delta, points),
    precision
  );
  const high = roundNtaPercentile(
    evaluatePchipPoint(safeMarks + delta, points),
    precision
  );

  return {
    percentile,
    low: Math.min(low, percentile),
    high: Math.max(high, percentile),
    rawPercentile,
    precision,
  };
}

/**
 * Infers session ("S1" or "S2") from shift/date string when available.
 */
export function resolveSessionFromShift(shift: string): "S1" | "S2" | null {
  const trimmed = shift.trim();
  if (!trimmed) return null;
  if (/^S1\b|session\s*1|\b(jan|feb)\b/i.test(trimmed)) return "S1";
  if (/^S2\b|session\s*2|\b(apr|may)\b/i.test(trimmed)) return "S2";
  return null;
}

/**
 * Maps app shift labels (e.g. "22 Jan · Shift 1", "02 Apr · Shift 2")
 * to keys in public/percentile-data.json (e.g. "S1-Jan22-Shift1", "S2-Apr02-Shift2").
 */
export function resolveShiftKey(shift: string): string | null {
  const trimmed = shift.trim();
  if (!trimmed) return null;

  if (/^S[12]-[A-Za-z]{3}\d{2}-Shift[12]$/i.test(trimmed)) {
    return trimmed;
  }

  const dayFirst = trimmed.match(
    /(\d{1,2})[\s\-]+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[,\s·\-–—]*Shift\s*([12])/i
  );
  const monthFirst = dayFirst
    ? null
    : trimmed.match(
        /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[\s\-]+(\d{1,2})[,\s·\-–—]*Shift\s*([12])/i
      );

  const match = dayFirst || monthFirst;
  if (!match) return null;

  const day = (dayFirst ? match[1] : match[2]).padStart(2, "0");
  const monthRaw = dayFirst ? match[2] : match[1];
  const month =
    monthRaw.charAt(0).toUpperCase() + monthRaw.slice(1).toLowerCase();
  const shiftNum = match[3];
  const session = month === "Apr" || month === "May" ? "S2" : "S1";

  return `${session}-${month}${day}-Shift${shiftNum}`;
}

function isValidEntry(entry: unknown): entry is ShiftPercentileEntry {
  return Boolean(
    entry &&
      typeof entry === "object" &&
      !Array.isArray(entry) &&
      Array.isArray((entry as ShiftPercentileEntry).points) &&
      (entry as ShiftPercentileEntry).points.length >= 2
  );
}

let cachedDataset: PercentileDataset | null = null;
let inflightLoad: Promise<PercentileDataset | null> | null = null;

/**
 * Lazily fetches /percentile-data.json once and caches it in memory.
 */
export async function loadPercentileData(): Promise<PercentileDataset | null> {
  if (cachedDataset) return cachedDataset;
  if (inflightLoad) return inflightLoad;

  inflightLoad = fetch("/percentile-data.json")
    .then(async (res) => {
      if (!res.ok) return null;
      const text = await res.text();
      if (!text || text.trimStart().startsWith("<")) return null;
      const json = JSON.parse(text) as PercentileDataset;
      if (!json || typeof json !== "object") return null;
      cachedDataset = json;
      return json;
    })
    .catch(() => null)
    .finally(() => {
      inflightLoad = null;
    });

  return inflightLoad;
}

/**
 * Looks up exact shift percentile anchor data for a given year and shift name.
 */
export function lookupShiftPercentileData(
  dataset: PercentileDataset | null,
  year: number,
  shift: string
): ShiftPercentileEntry | null {
  if (!dataset || String(year) === "default") return null;
  const yearBucket = dataset[String(year)];
  if (
    !yearBucket ||
    typeof yearBucket !== "object" ||
    Array.isArray(yearBucket) ||
    "points" in yearBucket
  ) {
    return null;
  }

  const key = resolveShiftKey(shift);
  if (!key) return null;

  const entry = (yearBucket as Record<string, unknown>)[key];
  return isValidEntry(entry) ? entry : null;
}

/**
 * Priority-based shift/session lookup:
 * 1) Exact shift match -> "shift-calibrated" (unless _isPlaceholder is true)
 * 2) Same year + session (S1 / S2) or year.default -> "session-estimate"
 * 3) Global dataset.default -> "sample-estimate"
 */
export function lookupShiftPercentileInfo(
  dataset: PercentileDataset | null,
  year: number,
  shift: string
): ShiftPercentileLookupResult | null {
  const session = resolveSessionFromShift(shift);
  const exact = lookupShiftPercentileData(dataset, year, shift);
  if (exact) {
    const isPlaceholder = Boolean(exact._isPlaceholder);
    return {
      entry: exact,
      isExactShift: true,
      calibrationStatus: isPlaceholder ? "sample-estimate" : "shift-calibrated",
      sourceLabel: exact.label || `${year} · ${shift}`,
      isPlaceholder,
      session: exact.session ?? session,
    };
  }

  if (dataset && String(year) !== "default") {
    const yearBucket = dataset[String(year)];
    if (
      yearBucket &&
      typeof yearBucket === "object" &&
      !Array.isArray(yearBucket) &&
      !("points" in yearBucket)
    ) {
      const bucket = yearBucket as Record<string, unknown>;
      if (session && isValidEntry(bucket[session])) {
        const sessEntry = bucket[session] as ShiftPercentileEntry;
        const isPlaceholder = Boolean(sessEntry._isPlaceholder);
        return {
          entry: sessEntry,
          isExactShift: false,
          calibrationStatus: isPlaceholder ? "sample-estimate" : "session-estimate",
          sourceLabel: sessEntry.label || `${year} Session ${session.slice(1)}`,
          isPlaceholder,
          session,
        };
      }
      if (isValidEntry(bucket.default)) {
        const yearDefault = bucket.default as ShiftPercentileEntry;
        const isPlaceholder = Boolean(yearDefault._isPlaceholder);
        return {
          entry: yearDefault,
          isExactShift: false,
          calibrationStatus: isPlaceholder ? "sample-estimate" : "session-estimate",
          sourceLabel: yearDefault.label || `${year} baseline`,
          isPlaceholder,
          session: yearDefault.session ?? session,
        };
      }
    }
  }

  const fallback = dataset?.default;
  if (isValidEntry(fallback)) {
    return {
      entry: fallback,
      isExactShift: false,
      calibrationStatus: "sample-estimate",
      sourceLabel: fallback.label || "Placeholder Baseline (JEE Main)",
      isPlaceholder: Boolean(fallback._isPlaceholder ?? true),
      session,
    };
  }

  return null;
}

/**
 * Backward-compatible wrapper returning `{ entry, isExactShift }`.
 */
export function lookupShiftOrFallbackPercentileData(
  dataset: PercentileDataset | null,
  year: number,
  shift: string
): { entry: ShiftPercentileEntry; isExactShift: boolean } | null {
  const info = lookupShiftPercentileInfo(dataset, year, shift);
  if (!info) return null;
  return { entry: info.entry, isExactShift: info.isExactShift };
}

/**
 * Derives a fallback 100-mark section curve from a 300-mark total curve by scaling x / 3.
 * Used only when a dataset entry does not supply dedicated subject curves.
 */
function deriveSectionCurveFromTotal(totalPoints: AnchorPoint[]): AnchorPoint[] {
  return normalizePoints(
    totalPoints.map(([marks, pct]): AnchorPoint => [marks / 3, pct])
  );
}

/**
 * Official JEE Main tie-breaker comparator:
 * Total -> Mathematics -> Physics -> Chemistry -> Fewer Negatives.
 * Returns 1 if `a` ranks ahead of `b`, -1 if `b` ranks ahead of `a`, 0 if tied.
 */
export function compareNtaTieBreak(
  a: TieBreakCandidate,
  b: TieBreakCandidate
): 1 | -1 | 0 {
  const keys: Array<"total" | "math" | "physics" | "chemistry"> = [
    "total",
    "math",
    "physics",
    "chemistry",
  ];
  for (const key of keys) {
    const va = safeFiniteNumber(a[key], -Infinity);
    const vb = safeFiniteNumber(b[key], -Infinity);
    if (Math.abs(va - vb) > 1e-9) {
      return va > vb ? 1 : -1;
    }
  }
  // Fewer negatives ranks higher
  const na = safeFiniteNumber(a.negatives, Infinity);
  const nb = safeFiniteNumber(b.negatives, Infinity);
  if (Math.abs(na - nb) > 1e-9) {
    return na < nb ? 1 : -1;
  }
  return 0;
}

/**
 * Computes independent section-wise percentiles (Physics, Chemistry, Mathematics)
 * and shift-normalized Overall percentile (never averaging section percentiles).
 */
export function predictJeeMainReportPercentiles(input: {
  dataset: PercentileDataset | null;
  year: number;
  shift: string;
  marks?: number | null;
  maxMarks?: number | null;
  subjectStats?: Partial<Record<JeeSectionName, SectionScoreInput>> | null;
  precision?: number;
}): JeeMainReportPercentiles | null {
  const lookup = lookupShiftPercentileInfo(input.dataset, input.year, input.shift);
  if (!lookup) return null;

  const precision = input.precision ?? NTA_DEFAULT_PRECISION;
  const entry = lookup.entry;
  const diffFactor =
    !lookup.isExactShift &&
    typeof entry.difficultyFactor === "number" &&
    Number.isFinite(entry.difficultyFactor) &&
    entry.difficultyFactor > 0
      ? entry.difficultyFactor
      : 1;

  // Compute each section independently; missing/blank/0-question sections return null
  const sections = {} as Record<JeeSectionName, SectionPercentileResult>;
  let fallbackSum = 0;
  let fallbackMax = 0;
  let hasAnySectionScore = false;

  for (const subject of SECTION_NAMES) {
    const raw = input.subjectStats?.[subject];
    const hasCount =
      raw?.count === undefined || raw?.count === null ? true : raw.count > 0;
    const rawMax = raw?.max;
    const rawScore = raw?.score;
    const isValidMax =
      typeof rawMax === "number" && Number.isFinite(rawMax) && rawMax > 0;
    const isValidScore =
      typeof rawScore === "number" && Number.isFinite(rawScore);

    if (!raw || !hasCount || !isValidMax || !isValidScore) {
      sections[subject] = {
        subject,
        score: null,
        max: isValidMax ? rawMax : null,
        normalizedScore100: null,
        prediction: null,
        isSectionCalibrated: false,
      };
      continue;
    }

    hasAnySectionScore = true;
    fallbackSum += rawScore;
    fallbackMax += rawMax;

    const scaledTo100 =
      rawMax === 100 ? rawScore : (rawScore / rawMax) * 100;
    const normalizedScore100 = scaledTo100 * diffFactor;

    const dedicatedCurve = entry.sections?.[subject];
    const isSectionCalibrated =
      Array.isArray(dedicatedCurve) && dedicatedCurve.length >= 2;
    const curve = isSectionCalibrated
      ? dedicatedCurve!
      : deriveSectionCurveFromTotal(entry.points);

    const prediction = predictPercentile(normalizedScore100, curve, {
      precision,
      uncertaintyDelta: UNCERTAINTY_MARKS_DELTA / 3,
    });

    sections[subject] = {
      subject,
      score: rawScore,
      max: rawMax,
      normalizedScore100: Math.round(normalizedScore100 * 10) / 10,
      prediction,
      isSectionCalibrated,
    };
  }

  // Overall percentile uses the TOTAL shift curve (never averages section percentiles)
  const rawTotalMax =
    typeof input.maxMarks === "number" &&
    Number.isFinite(input.maxMarks) &&
    input.maxMarks > 0
      ? input.maxMarks
      : fallbackMax;

  const rawTotalMarks =
    typeof input.marks === "number" && Number.isFinite(input.marks)
      ? input.marks
      : hasAnySectionScore
      ? fallbackSum
      : 0;

  const isTotalScaled = rawTotalMax > 0 && rawTotalMax !== 300;
  const effectiveTotalMarks =
    rawTotalMax > 0
      ? (isTotalScaled ? (rawTotalMarks / rawTotalMax) * 300 : rawTotalMarks) *
        diffFactor
      : 0;

  const overall = predictPercentile(effectiveTotalMarks, entry.points, {
    precision,
    uncertaintyDelta: UNCERTAINTY_MARKS_DELTA,
  });

  return {
    overall,
    effectiveTotalMarks: Math.round(effectiveTotalMarks * 10) / 10,
    maxTotalMarks: rawTotalMax,
    isTotalScaled,
    sections,
    lookup,
    tieBreakOrder: NTA_TIE_BREAK_ORDER,
  };
}

/**
 * Lightweight self-check assertions covering anchors, clamping, edge cases,
 * 7-decimal rounding, independent sections, non-averaged total, and tie-breakers.
 */
export function assertPercentilePredictor(): boolean {
  const sample: AnchorPoint[] = [
    [-25, 2.0],
    [40, 70.0],
    [100, 92.5],
    [120, 95.0],
    [180, 99.0],
    [250, 99.95],
  ];

  const check = (cond: boolean, msg: string) => {
    console.assert(cond, `[percentilePredictor] ${msg}`);
    if (!cond) throw new Error(`[percentilePredictor] Assertion failed: ${msg}`);
  };

  // Exact anchor values
  check(predictPercentile(40, sample, { precision: 1 }).percentile === 70.0, "Anchor 40 -> 70.0");
  check(predictPercentile(120, sample, { precision: 1 }).percentile === 95.0, "Anchor 120 -> 95.0");
  check(predictPercentile(180, sample, { precision: 1 }).percentile === 99.0, "Anchor 180 -> 99.0");

  // Mid value sits smoothly between neighboring anchors
  const mid = predictPercentile(70, sample, { precision: 7 });
  check(
    mid.percentile > 70.0 && mid.percentile < 92.5,
    `Mid 70 (${mid.percentile}) strictly between 70.0 and 92.5`
  );
  check(
    mid.low <= mid.percentile && mid.percentile <= mid.high,
    "Uncertainty range ordering low <= percentile <= high"
  );
  check(
    formatNtaPercentile(mid.percentile, 7).split(".")[1]?.length === 7,
    "7-decimal NTA formatting"
  );

  // Below-range, above-range, 0, negative, NaN, Infinity safety
  check(predictPercentile(-100, sample, { precision: 1 }).percentile === 2.0, "Below-range clamp -> 2.0");
  check(predictPercentile(350, sample, { precision: 2 }).percentile === 99.95, "Above-range clamp -> max anchor 99.95");
  check(predictPercentile(350, sample, { precision: 1 }).percentile === 100.0, "Above-range 1-dp round -> 100.0");
  check(Number.isFinite(predictPercentile(NaN, sample).percentile), "NaN safe");
  check(Number.isFinite(predictPercentile(Infinity, sample).percentile), "Infinity safe");
  check(Number.isFinite(predictPercentile(-Infinity, sample).percentile), "-Infinity safe");
  check(Number.isFinite(predictPercentile(0, sample).percentile), "Zero marks safe");
  check(Number.isFinite(predictPercentile(-20, sample).percentile), "Negative marks safe");

  // Strict non-decreasing monotonicity across entire domain
  let prev = -Infinity;
  for (let m = -35; m <= 270; m += 1) {
    const val = evaluatePchipPoint(m, sample);
    check(val >= prev - 1e-9, `Monotonicity violated at marks=${m}: ${val} < ${prev}`);
    check(val >= 0 && val <= 100, `Out of [0, 100] at marks=${m}: ${val}`);
    prev = val;
  }

  // Independent sections + non-averaged overall + missing section handling
  const testDataset: PercentileDataset = {
    "2025": {
      "S1-Jan22-Shift1": {
        label: "Test Official Shift",
        _isPlaceholder: false,
        points: [
          [-25, 0],
          [0, 10],
          [100, 92],
          [200, 99.4],
          [300, 100],
        ],
        sections: {
          Physics: [
            [0, 10],
            [50, 88],
            [100, 100],
          ],
          Chemistry: [
            [0, 8],
            [50, 80],
            [100, 100],
          ],
          Mathematics: [
            [0, 20],
            [50, 98],
            [100, 100],
          ],
        },
      },
    },
  };

  const report = predictJeeMainReportPercentiles({
    dataset: testDataset,
    year: 2025,
    shift: "22 Jan · Shift 1",
    marks: 150,
    maxMarks: 300,
    subjectStats: {
      Physics: { score: 50, max: 100, count: 25 },
      Chemistry: { score: 50, max: 100, count: 25 },
      Mathematics: { score: 50, max: 100, count: 25 },
    },
  });
  check(report !== null, "Report computed");
  check(
    report!.lookup.calibrationStatus === "shift-calibrated",
    "Official shift marked shift-calibrated"
  );
  check(
    report!.sections.Physics.isSectionCalibrated &&
      report!.sections.Mathematics.prediction!.percentile === 98 &&
      report!.sections.Chemistry.prediction!.percentile === 80,
    "Independent section curves evaluated separately"
  );
  const naiveAvg =
    (report!.sections.Physics.prediction!.percentile +
      report!.sections.Chemistry.prediction!.percentile +
      report!.sections.Mathematics.prediction!.percentile) /
    3;
  check(
    Math.abs(report!.overall.percentile - naiveAvg) > 1,
    "Overall percentile uses total curve instead of averaging section percentiles"
  );

  // Missing section returns null cleanly
  const missingSec = predictJeeMainReportPercentiles({
    dataset: testDataset,
    year: 2025,
    shift: "22 Jan · Shift 1",
    marks: 100,
    maxMarks: 200,
    subjectStats: {
      Physics: { score: 50, max: 100, count: 25 },
      Chemistry: { score: 50, max: 100, count: 25 },
    },
  });
  check(missingSec!.sections.Mathematics.prediction === null, "Missing section -> null");

  // All 5 official NTA tie-breaker levels
  check(
    compareNtaTieBreak(
      { total: 201, math: 50, physics: 50, chemistry: 50, negatives: 5 },
      { total: 200, math: 90, physics: 90, chemistry: 90, negatives: 0 }
    ) === 1,
    "Tie-break 1: Total"
  );
  check(
    compareNtaTieBreak(
      { total: 200, math: 71, physics: 60, chemistry: 69, negatives: 5 },
      { total: 200, math: 70, physics: 70, chemistry: 60, negatives: 0 }
    ) === 1,
    "Tie-break 2: Math"
  );
  check(
    compareNtaTieBreak(
      { total: 200, math: 70, physics: 66, chemistry: 64, negatives: 5 },
      { total: 200, math: 70, physics: 65, chemistry: 65, negatives: 0 }
    ) === 1,
    "Tie-break 3: Physics"
  );
  check(
    compareNtaTieBreak(
      { total: 200, math: 70, physics: 65, chemistry: 65, negatives: 5 },
      { total: 200, math: 70, physics: 65, chemistry: 64, negatives: 0 }
    ) === 1,
    "Tie-break 4: Chemistry"
  );
  check(
    compareNtaTieBreak(
      { total: 200, math: 70, physics: 65, chemistry: 65, negatives: 2 },
      { total: 200, math: 70, physics: 65, chemistry: 65, negatives: 4 }
    ) === 1,
    "Tie-break 5: Fewer negatives"
  );
  check(
    compareNtaTieBreak(
      { total: 200, math: 70, physics: 65, chemistry: 65, negatives: 2 },
      { total: 200, math: 70, physics: 65, chemistry: 65, negatives: 2 }
    ) === 0,
    "Exact tie -> 0"
  );

  return true;
}
