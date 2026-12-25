/**
 * Client-side JEE Main Percentile Predictor using Fritsch-Carlson / PCHIP
 * monotone cubic Hermite interpolation over small shift anchor datasets.
 * Zero external APIs or backend calls.
 */

export type AnchorPoint = [number, number];

export interface ShiftPercentileEntry {
  label: string;
  points: AnchorPoint[];
  _isPlaceholder?: boolean;
}

export interface PercentileDataset {
  _note?: string;
  default?: ShiftPercentileEntry;
  [year: string]:
    | Record<string, ShiftPercentileEntry>
    | ShiftPercentileEntry
    | string
    | undefined;
}

export interface PercentilePrediction {
  percentile: number;
  low: number;
  high: number;
}

const UNCERTAINTY_MARKS_DELTA = 8;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundOneDecimal(value: number): number {
  return Math.round(clamp(value, 0, 100) * 10) / 10;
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

  // Endpoint one-sided shape-preserving slopes (standard PCHIP)
  const computeEndpointSlope = (
    h0: number,
    h1: number,
    m0: number,
    m1: number
  ): number => {
    let slope = ((2 * h0 + h1) * m0 - h0 * m1) / (h0 + h1);
    if (slope * m0 <= 0) {
      slope = 0;
    } else if (m0 * m1 < 0 && Math.abs(slope) > Math.abs(3 * m0)) {
      slope = 3 * m0;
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
 * Evaluates raw (unrounded) monotone cubic interpolation at `marks`.
 */
export function evaluatePchipPoint(
  marks: number,
  points: AnchorPoint[]
): number {
  const pts = normalizePoints(points);
  const n = pts.length;
  if (n === 0) return 0;
  if (n === 1) return pts[0][1];

  if (marks <= pts[0][0]) return pts[0][1];
  if (marks >= pts[n - 1][0]) return pts[n - 1][1];

  // Binary search for interval [i, i + 1]
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid][0] <= marks) lo = mid;
    else hi = mid;
  }

  const x0 = pts[lo][0];
  const x1 = pts[hi][0];
  const y0 = pts[lo][1];
  const y1 = pts[hi][1];

  if (marks === x0) return y0;
  if (marks === x1) return y1;

  const slopes = computeMonotoneSlopes(pts);
  const h = x1 - x0;
  const t = (marks - x0) / h;
  const t2 = t * t;
  const t3 = t2 * t;

  // Cubic Hermite basis polynomials
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  const interpolated = h00 * y0 + h10 * h * slopes[lo] + h01 * y1 + h11 * h * slopes[hi];
  // Strictly guarantee no floating-point overshoot beyond segment bounds
  return clamp(interpolated, Math.min(y0, y1), Math.max(y0, y1));
}

/**
 * Predicts approximate NTA percentile for given marks and anchor points.
 * Returns { percentile, low, high } rounded to 1 decimal place and clamped to [0, 100].
 * low / high correspond to (marks - 8) and (marks + 8).
 */
export function predictPercentile(
  marks: number,
  points: AnchorPoint[]
): PercentilePrediction {
  const safeMarks = Number.isFinite(marks) ? marks : 0;
  const percentile = roundOneDecimal(evaluatePchipPoint(safeMarks, points));
  const low = roundOneDecimal(
    evaluatePchipPoint(safeMarks - UNCERTAINTY_MARKS_DELTA, points)
  );
  const high = roundOneDecimal(
    evaluatePchipPoint(safeMarks + UNCERTAINTY_MARKS_DELTA, points)
  );

  return {
    percentile,
    low: Math.min(low, percentile),
    high: Math.max(high, percentile),
  };
}

/**
 * Maps app shift labels (e.g. "22 Jan · Shift 1", "02 Apr · Shift 2")
 * to keys in public/percentile-data.json (e.g. "S1-Jan22-Shift1", "S2-Apr02-Shift2").
 */
export function resolveShiftKey(shift: string): string | null {
  const trimmed = shift.trim();
  if (!trimmed) return null;

  // Already in canonical key format (e.g. S1-Jan22-Shift1)
  if (/^S[12]-[A-Za-z]{3}\d{2}-Shift[12]$/i.test(trimmed)) {
    return trimmed;
  }

  // Match "22 Jan · Shift 1", "22-Jan, Shift 1", "2025 · 22 Jan · Shift 1", etc.
  const dayFirst = trimmed.match(
    /(\d{1,2})[\s\-]+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[,\s·\-–—]*Shift\s*([12])/i
  );
  // Match "Jan 22 Shift 1", "Jan 22 · Shift 2", etc.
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

let cachedDataset: PercentileDataset | null = null;
let inflightLoad: Promise<PercentileDataset | null> | null = null;

/**
 * Lazily fetches /percentile-data.json once and caches it in memory.
 * Never bundled into the main JS chunk.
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
 * Looks up shift percentile anchor data for a given year and shift name.
 * Returns null gracefully when no data exists for that year/shift.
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

  const entry = (yearBucket as Record<string, ShiftPercentileEntry>)[key];
  if (
    !entry ||
    typeof entry !== "object" ||
    !Array.isArray(entry.points) ||
    entry.points.length < 2
  ) {
    return null;
  }

  return entry;
}

/**
 * Looks up exact shift data first, falling back to dataset.default placeholder
 * baseline when available so every JEE Main mock report shows the estimator.
 */
export function lookupShiftOrFallbackPercentileData(
  dataset: PercentileDataset | null,
  year: number,
  shift: string
): { entry: ShiftPercentileEntry; isExactShift: boolean } | null {
  const exact = lookupShiftPercentileData(dataset, year, shift);
  if (exact) {
    return { entry: exact, isExactShift: true };
  }

  const fallback = dataset?.default;
  if (
    fallback &&
    typeof fallback === "object" &&
    Array.isArray(fallback.points) &&
    fallback.points.length >= 2
  ) {
    return { entry: fallback, isExactShift: false };
  }

  return null;
}

/**
 * Lightweight self-check assertions covering anchors, midpoint, clamps, and monotonicity.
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
  check(predictPercentile(40, sample).percentile === 70.0, "Anchor 40 -> 70.0");
  check(predictPercentile(120, sample).percentile === 95.0, "Anchor 120 -> 95.0");
  check(predictPercentile(180, sample).percentile === 99.0, "Anchor 180 -> 99.0");

  // Mid value sits smoothly between neighboring anchors
  const mid = predictPercentile(70, sample);
  check(
    mid.percentile > 70.0 && mid.percentile < 92.5,
    `Mid 70 (${mid.percentile}) strictly between 70.0 and 92.5`
  );
  check(
    mid.low <= mid.percentile && mid.percentile <= mid.high,
    "Uncertainty range ordering low <= percentile <= high"
  );

  // Below-range & above-range clamping
  check(predictPercentile(-100, sample).percentile === 2.0, "Below-range clamp -> 2.0");
  check(predictPercentile(350, sample).percentile === 100.0, "Above-range clamp -> 100.0");

  // Strict non-decreasing monotonicity across entire domain
  let prev = -Infinity;
  for (let m = -35; m <= 270; m += 1) {
    const val = evaluatePchipPoint(m, sample);
    check(val >= prev - 1e-9, `Monotonicity violated at marks=${m}: ${val} < ${prev}`);
    check(val >= 0 && val <= 100, `Out of [0, 100] at marks=${m}: ${val}`);
    prev = val;
  }

  return true;
}
