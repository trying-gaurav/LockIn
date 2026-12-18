/* eslint-disable */
// Liquid Grid — Interactive Canvas Ripple Background (Tuned gentle hover sensitivity)

import React, { useEffect, useRef } from "react";

function parseColor(color: unknown): [number, number, number] {
  const s = String(color || "").trim();
  const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) return [+m[1], +m[2], +m[3]];
  const h = s.replace("#", "");
  const f = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(f, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function clamp(n: unknown, min: number, max: number, fallback: number) {
  const v = typeof n === "number" ? n : parseFloat(String(n));
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

const DEFAULTS = {
  mode: "dots" as "lines" | "dots",
  background: "#000000",
  lineColor: "#FFFFFF33",
  glowColor: "#FFFFFF",
  cellSize: 20,
  lineWidth: 1,
  radius: 54,
  intensity: 45,
  sensitivity: 40,
  collide: true,
  clickRipple: true,
};

const DAMPING = 0.968;
const WAVE_HEIGHT = 9;
const STEP = 8;
const MAX_CELLS = 140;
const PAD = 20;
const WAVE_C = Math.SQRT1_2;
const MUR_K = (WAVE_C - 1) / (WAVE_C + 1);
const ABSORB_MAX = 0.65;

function settingsFor(p: LiquidGridProps) {
  const weight = clamp(p?.lineWidth, 1, 10, DEFAULTS.lineWidth);
  const intensityPct = clamp(p?.intensity, 0, 100, DEFAULTS.intensity) / 100;
  const sensitivityPct =
    clamp(p?.sensitivity, 0, 100, DEFAULTS.sensitivity) / 100;
  return {
    mode: p?.mode === "dots" ? "dots" : "lines",
    background: p?.background ?? DEFAULTS.background,
    lineColor: p?.lineColor ?? DEFAULTS.lineColor,
    glowColor: p?.glowColor ?? DEFAULTS.glowColor,
    cellSize: clamp(p?.cellSize, 8, 120, DEFAULTS.cellSize),
    lineWidth: weight / 2,
    dotRadius: weight,
    radius: clamp(p?.radius, 20, 600, DEFAULTS.radius),
    intensityPct,
    // 40% fluid sensitivity at 45% intensity
    hoverStrength: sensitivityPct * (0.58 + intensityPct * 0.55),
    clickStrength: 0.5 + intensityPct * 1.25,
    collide: p?.collide ?? DEFAULTS.collide,
    click: p?.clickRipple ?? DEFAULTS.clickRipple,
  };
}

export interface LiquidGridProps {
  mode?: "lines" | "dots";
  background?: string;
  lineColor?: string;
  glowColor?: string;
  cellSize?: number;
  lineWidth?: number;
  radius?: number;
  intensity?: number;
  sensitivity?: number;
  collide?: boolean;
  clickRipple?: boolean;
  reducedMotion?: boolean;
  style?: React.CSSProperties;
}

export default function LiquidGrid(props: LiquidGridProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const repaintRef = useRef<(() => void) | null>(null);
  const propKey = JSON.stringify([
    props.mode,
    props.background,
    props.lineColor,
    props.glowColor,
    props.cellSize,
    props.lineWidth,
    props.radius,
    props.intensity,
    props.sensitivity,
    props.collide,
    props.clickRipple,
    props.reducedMotion,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rip = {
      cur: new Float32Array(0),
      prev: new Float32Array(0),
      W: 0,
      H: 0,
      rW: 0,
      rH: 0,
      gW: 0,
      gH: 0,
      live: false,
    };

    let rect = canvas.getBoundingClientRect();

    function resize() {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const W = Math.max(1, canvas.clientWidth);
      const H = Math.max(1, canvas.clientHeight);
      const pw = Math.round(W * dpr);
      const ph = Math.round(H * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rect = canvas.getBoundingClientRect();
      if (rip.W === W && rip.H === H) return;
      rip.W = W;
      rip.H = H;
      const scale = Math.min(1 / 3, MAX_CELLS / Math.max(W, H));
      rip.rW = Math.max(4, Math.floor(W * scale));
      rip.rH = Math.max(4, Math.floor(H * scale));
      rip.gW = rip.rW + PAD * 2;
      rip.gH = rip.rH + PAD * 2;
      rip.cur = new Float32Array(rip.gW * rip.gH);
      rip.prev = new Float32Array(rip.gW * rip.gH);
      rip.live = false;
    }
    resize();

    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        resize();
        drawFrame(settingsFor(propsRef.current));
      });
    });
    ro.observe(canvas);

    function addDrop(
      cx: number,
      cy: number,
      radius: number,
      strength: number,
      collide: boolean
    ) {
      const { W, rW, gW, cur } = rip;
      if (!W || !gW) return;
      const gx = (cx / W) * rW + PAD;
      const gy = (cy / rip.H) * rip.rH + PAD;
      const gr = Math.max(1, radius * (rW / W));
      const loX = collide ? PAD + 1 : 1;
      const loY = collide ? PAD + 1 : 1;
      const hiX = collide ? PAD + rW - 2 : gW - 2;
      const hiY = collide ? PAD + rip.rH - 2 : rip.gH - 2;
      for (
        let y = Math.max(loY, Math.floor(gy - gr));
        y <= Math.min(hiY, Math.ceil(gy + gr));
        y++
      ) {
        for (
          let x = Math.max(loX, Math.floor(gx - gr));
          x <= Math.min(hiX, Math.ceil(gx + gr));
          x++
        ) {
          const d = Math.sqrt((x - gx) ** 2 + (y - gy) ** 2);
          if (d < gr) cur[y * gW + x] += (1 - d / gr) ** 2 * strength;
        }
      }
      rip.live = true;
    }

    function openEdges() {
      const { gW, gH, cur, prev } = rip;
      const last = gH - 1;
      const right = gW - 1;

      for (let x = 0; x < gW; x++) {
        const t = x;
        const b = last * gW + x;
        cur[t] = prev[gW + x] + MUR_K * (cur[gW + x] - prev[t]);
        cur[b] =
          prev[(last - 1) * gW + x] +
          MUR_K * (cur[(last - 1) * gW + x] - prev[b]);
      }
      for (let y = 0; y < gH; y++) {
        const l = y * gW;
        const r = l + right;
        cur[l] = prev[l + 1] + MUR_K * (cur[l + 1] - prev[l]);
        cur[r] = prev[r - 1] + MUR_K * (cur[r - 1] - prev[r]);
      }

      for (let y = 0; y < gH; y++) {
        const dy = Math.min(y, last - y);
        for (let x = 0; x < gW; x++) {
          const d = Math.min(dy, x, right - x);
          if (d >= PAD) {
            if (right - PAD <= x) break;
            x = right - PAD;
            continue;
          }
          const t = 1 - d / PAD;
          const f = 1 - ABSORB_MAX * t * t;
          const i = y * gW + x;
          cur[i] *= f;
          prev[i] *= f;
        }
      }
    }

    let lastCollide: boolean | null = null;
    function updateRipple(collide: boolean) {
      const { gW, gH, rW, rH, cur, prev } = rip;
      if (lastCollide !== null && lastCollide !== collide) {
        cur.fill(0);
        prev.fill(0);
        lastCollide = collide;
        rip.live = false;
        return;
      }
      lastCollide = collide;
      const x0 = collide ? PAD + 1 : 1;
      const y0 = collide ? PAD + 1 : 1;
      const x1 = collide ? PAD + rW - 1 : gW - 1;
      const y1 = collide ? PAD + rH - 1 : gH - 1;
      let energy = 0;
      let n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = y * gW + x;
          const v =
            ((cur[(y - 1) * gW + x] +
              cur[(y + 1) * gW + x] +
              cur[y * gW + x - 1] +
              cur[y * gW + x + 1]) *
              0.5 -
              prev[i]) *
            DAMPING;
          prev[i] = v;
          energy += v * v;
          n++;
        }
      }
      rip.cur = prev;
      rip.prev = cur;
      if (!collide) openEdges();
      if (energy < n * 2e-6) {
        rip.live = false;
        rip.cur.fill(0);
        rip.prev.fill(0);
      }
    }

    function sample(cx: number, cy: number) {
      const { W, rW, gW, gH, cur } = rip;
      if (!rW || !W) return 0;
      const gx = (cx / W) * rW + PAD;
      const gy = (cy / rip.H) * rip.rH + PAD;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      if (ix < 0 || ix >= gW - 1 || iy < 0 || iy >= gH - 1) return 0;
      const fx = gx - ix;
      const fy = gy - iy;
      return (
        cur[iy * gW + ix] * (1 - fx) * (1 - fy) +
        cur[iy * gW + ix + 1] * fx * (1 - fy) +
        cur[(iy + 1) * gW + ix] * (1 - fx) * fy +
        cur[(iy + 1) * gW + ix + 1] * fx * fy
      );
    }

    let px = new Float32Array(0);
    let py = new Float32Array(0);
    let pk = new Float32Array(0);
    function fitScratch(n: number) {
      if (px.length >= n) return;
      px = new Float32Array(n);
      py = new Float32Array(n);
      pk = new Float32Array(n);
    }

    const BUCKETS = 4;
    const GLOW_FULL = 4.5;
    const TAU = Math.PI * 2;
    let cachedGlowKey = "";
    let cachedGlowFills: string[] = [];
    let cachedGlowWidths: number[] = [];

    function getGlowStyles(S: ReturnType<typeof settingsFor>) {
      const key = `${S.glowColor}|${S.intensityPct.toFixed(2)}|${S.lineWidth.toFixed(2)}`;
      if (key === cachedGlowKey) return;
      cachedGlowKey = key;
      const [gr, gg, gb] = parseColor(S.glowColor);
      const maxGlowAlpha = 0.14 + S.intensityPct * 0.58;
      cachedGlowFills = [];
      cachedGlowWidths = [];
      for (let i = 0; i < BUCKETS; i++) {
        const t = ((i + 1) / BUCKETS) * maxGlowAlpha;
        cachedGlowFills.push(`rgba(${gr},${gg},${gb},${t.toFixed(2)})`);
        cachedGlowWidths.push(S.lineWidth * (1 + t * 0.65));
      }
    }

    function drawFrame(S: ReturnType<typeof settingsFor>) {
      if (!ctx) return;
      const { W, H } = rip;
      if (!W || !H) return;
      ctx.clearRect(0, 0, W, H);
      if (S.background && S.background !== "rgba(0,0,0,0)") {
        ctx.fillStyle = S.background;
        ctx.fillRect(0, 0, W, H);
      }

      const rawCs = S.cellSize;
      // Keep dot/line counts bounded even when browser is zoomed far out
      const maxDots = 3200;
      const cs =
        (W / rawCs) * (H / rawCs) > maxDots
          ? Math.sqrt((W * H) / maxDots)
          : rawCs;
      const base = new Path2D();
      const glow: Path2D[] = [];
      const hasGlow = new Uint8Array(BUCKETS);
      for (let b = 0; b < BUCKETS; b++) glow.push(new Path2D());
      getGlowStyles(S);

      if (S.mode === "dots") {
        const numH = Math.ceil(H / cs);
        const offY = (H - numH * cs) / 2;
        const numV = Math.ceil(W / cs);
        const offX = (W - numV * cs) / 2;
        const rad = S.dotRadius;

        for (let iy = 0; iy <= numH; iy++) {
          const baseY = offY + iy * cs;
          for (let ix = 0; ix <= numV; ix++) {
            const cx = offX + ix * cs;
            const d = sample(cx, baseY) * WAVE_HEIGHT;
            const cy = baseY + d;
            base.moveTo(cx + rad, cy);
            base.arc(cx, cy, rad, 0, TAU);

            const k = Math.min(1, Math.abs(d) / GLOW_FULL);
            if (k < 0.08) continue;
            const bi = Math.min(BUCKETS - 1, Math.floor(k * BUCKETS));
            const lit = rad * (1 + k * 0.4);
            hasGlow[bi] = 1;
            glow[bi].moveTo(cx + lit, cy);
            glow[bi].arc(cx, cy, lit, 0, TAU);
          }
        }

        ctx.fillStyle = S.lineColor;
        ctx.fill(base);
        for (let i = 0; i < BUCKETS; i++) {
          if (!hasGlow[i]) continue;
          ctx.fillStyle = cachedGlowFills[i];
          ctx.fill(glow[i]);
        }
        return;
      }

      fitScratch(Math.floor(Math.max(W, H) / STEP) + 2);

      function emit(n: number) {
        base.moveTo(px[0], py[0]);
        for (let i = 1; i < n; i++) base.lineTo(px[i], py[i]);
        for (let i = 1; i < n; i++) {
          const k = pk[i] > pk[i - 1] ? pk[i] : pk[i - 1];
          if (k < 0.08) continue;
          const b = Math.min(BUCKETS - 1, Math.floor(k * BUCKETS));
          hasGlow[b] = 1;
          glow[b].moveTo(px[i - 1], py[i - 1]);
          glow[b].lineTo(px[i], py[i]);
        }
      }

      const numH = Math.ceil(H / cs);
      const offY = (H - numH * cs) / 2;
      for (let li = 0; li <= numH; li++) {
        const baseY = offY + li * cs;
        let n = 0;
        for (let x = 0; x <= W; x += STEP) {
          const cx = x > W ? W : x;
          const d = sample(cx, baseY) * WAVE_HEIGHT;
          px[n] = cx;
          py[n] = baseY + d;
          pk[n] = Math.min(1, Math.abs(d) / GLOW_FULL);
          n++;
        }
        emit(n);
      }

      const numV = Math.ceil(W / cs);
      const offX = (W - numV * cs) / 2;
      for (let li = 0; li <= numV; li++) {
        const baseX = offX + li * cs;
        let n = 0;
        for (let y = 0; y <= H; y += STEP) {
          const cy = y > H ? H : y;
          const d = sample(baseX, cy) * WAVE_HEIGHT;
          px[n] = baseX + d;
          py[n] = cy;
          pk[n] = Math.min(1, Math.abs(d) / GLOW_FULL);
          n++;
        }
        emit(n);
      }

      ctx.lineWidth = S.lineWidth;
      ctx.strokeStyle = S.lineColor;
      ctx.stroke(base);

      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 0; i < BUCKETS; i++) {
        if (!hasGlow[i]) continue;
        ctx.strokeStyle = cachedGlowFills[i];
        ctx.lineWidth = cachedGlowWidths[i];
        ctx.stroke(glow[i]);
      }
      ctx.lineCap = "butt";
      ctx.lineJoin = "miter";
    }

    const paint = () => {
      resize();
      drawFrame(settingsFor(propsRef.current));
    };
    repaintRef.current = paint;

    function toLocal(clientX: number, clientY: number) {
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      )
        return null;
      return { x: clientX - rect.left, y: clientY - rect.top };
    }

    let raf = 0;
    function ensureLoop() {
      if (!raf && !propsRef.current.reducedMotion && !document.hidden) {
        raf = requestAnimationFrame(loop);
      }
    }

    let queued: { x: number; y: number; prevX?: number; prevY?: number } | null =
      null;
    let lastMove = { x: -999, y: -999, t: 0 };
    function onMove(e: MouseEvent) {
      if (propsRef.current.reducedMotion || document.hidden) return;
      const now = performance.now();
      const dx = e.clientX - lastMove.x;
      const dy = e.clientY - lastMove.y;
      // 60% fluid sensitivity: 4px threshold & 12ms cadence
      if (dx * dx + dy * dy < 16 || now - lastMove.t < 12) return;
      const prevLocal =
        lastMove.x > -500 ? toLocal(lastMove.x, lastMove.y) : null;
      lastMove = { x: e.clientX, y: e.clientY, t: now };
      const curLocal = toLocal(e.clientX, e.clientY);
      if (curLocal) {
        queued = {
          x: curLocal.x,
          y: curLocal.y,
          prevX: prevLocal?.x,
          prevY: prevLocal?.y,
        };
        ensureLoop();
      }
    }
    function onClick(e: MouseEvent) {
      if (propsRef.current.reducedMotion || document.hidden) return;
      const S = settingsFor(propsRef.current);
      if (!S.click) return;
      const local = toLocal(e.clientX, e.clientY);
      if (local) {
        addDrop(local.x, local.y, S.radius * 1.25, S.clickStrength, S.collide);
        ensureLoop();
      }
    }
    function onVisibilityChange() {
      if (document.hidden && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!document.hidden && (rip.live || queued)) {
        ensureLoop();
      }
    }
    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("click", onClick, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    let lastFrameTime = 0;
    function loop(now: number) {
      raf = 0;
      if (propsRef.current.reducedMotion || document.hidden) return;
      if (now - lastFrameTime < 15.2) {
        if ((rip.live || queued) && !document.hidden) {
          raf = requestAnimationFrame(loop);
        }
        return;
      }
      lastFrameTime = now;
      const S = settingsFor(propsRef.current);
      const { W, H } = rip;
      if (W > 0 && H > 0) {
        if (queued) {
          if (
            queued.prevX !== undefined &&
            queued.prevY !== undefined &&
            Math.hypot(queued.x - queued.prevX, queued.y - queued.prevY) > 14
          ) {
            addDrop(
              (queued.x + queued.prevX) * 0.5,
              (queued.y + queued.prevY) * 0.5,
              S.radius,
              S.hoverStrength * 0.6,
              S.collide
            );
          }
          addDrop(queued.x, queued.y, S.radius, S.hoverStrength, S.collide);
          queued = null;
        }
        if (rip.live) {
          updateRipple(S.collide);
          drawFrame(S);
        }
      }
      if ((rip.live || queued) && !document.hidden) {
        raf = requestAnimationFrame(loop);
      }
    }
    drawFrame(settingsFor(propsRef.current));

    return () => {
      if (raf) cancelAnimationFrame(raf);
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      repaintRef.current = null;
      ro.disconnect();
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("click", onClick);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    repaintRef.current?.();
  }, [propKey]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        ...(props.style || {}),
      }}
    />
  );
}
