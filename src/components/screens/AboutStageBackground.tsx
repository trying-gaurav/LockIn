import React, { useEffect, useRef } from "react";

export interface PointerFieldState {
  normX: number;
  normY: number;
  targetNormX: number;
  targetNormY: number;
  px: number;
  py: number;
  prevPx: number | null;
  prevPy: number | null;
  velocity: number;
  targetVelocity: number;
  active: boolean;
}

export interface RippleEvent {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

interface AboutStageBackgroundProps {
  containerRef: React.RefObject<HTMLElement | null>;
  pointerRef: React.MutableRefObject<PointerFieldState>;
  ripplesRef: React.MutableRefObject<RippleEvent[]>;
  mode?: "wave" | "dots";
  paused?: boolean;
  grainOpacity?: number;
}

interface FieldParticle {
  bx: number;
  by: number;
  u: number;
  v: number;
  phase: number;
  size: number;
}

interface StippleGrain {
  bx: number;
  by: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  shimmerSpeed: number;
  r: number;
  isBlue: boolean;
}

interface VectorNode {
  bx: number;
  by: number;
  phase: number;
}

export const AboutStageBackground: React.FC<AboutStageBackgroundProps> = ({
  containerRef,
  pointerRef,
  ripplesRef,
  mode = "wave",
  paused = false,
  grainOpacity = 0.11,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const grainOverlayRef = useRef<HTMLDivElement | null>(null);

  const modeRef = useRef(mode);
  const pausedRef = useRef(paused);
  const grainRef = useRef(grainOpacity);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    grainRef.current = grainOpacity;
  }, [grainOpacity]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = containerRef.current;
    if (!canvas || !host) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    // Build procedural stipple grain tile
    const tile = document.createElement("canvas");
    tile.width = 136;
    tile.height = 136;
    const tCtx = tile.getContext("2d");
    if (tCtx) {
      const img = tCtx.createImageData(tile.width, tile.height);
      const data = img.data;
      for (let i = 0; i < data.length; i += 4) {
        const rnd = Math.random();
        const v = rnd > 0.48 ? 242 : 28;
        const a = rnd > 0.34 ? Math.floor(145 + Math.random() * 95) : 60;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
        data[i + 3] = a;
      }
      tCtx.putImageData(img, 0, 0);
      if (grainOverlayRef.current) {
        grainOverlayRef.current.style.backgroundImage = `url(${tile.toDataURL("image/png")})`;
      }
    }

    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles: FieldParticle[] = [];
    let stippleGrains: StippleGrain[] = [];
    let nodes: VectorNode[] = [];
    let grainPattern: CanvasPattern | null = null;

    const initField = () => {
      const rect = host.getBoundingClientRect();
      width = Math.max(320, rect.width);
      height = Math.max(480, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      grainPattern = null;

      const cols = width < 640 ? 44 : width < 1024 ? 68 : 88;
      const rows = width < 640 ? 28 : 38;
      particles = [];

      for (let r = 0; r < rows; r++) {
        const vNorm = rows > 1 ? r / (rows - 1) : 0.5;
        for (let c = 0; c < cols; c++) {
          const uNorm = cols > 1 ? c / (cols - 1) : 0.5;
          const jx = (Math.sin(r * 12.9898 + c * 78.233) * 43758.5453) % 1;
          const jy = (Math.sin(r * 39.346 + c * 11.135) * 24634.6345) % 1;

          particles.push({
            bx: (0.03 + uNorm * 0.94 + (jx - 0.5) * 0.012) * width,
            by: (0.06 + vNorm * 0.88 + (jy - 0.5) * 0.014) * height,
            u: uNorm,
            v: vNorm,
            phase: uNorm * 4.4 + vNorm * 2.8 + jx * Math.PI,
            size: 1.0 + (Math.abs(jy) % 1.05),
          });
        }
      }

      const stippleCount = width < 640 ? 180 : 340;
      stippleGrains = [];
      for (let i = 0; i < stippleCount; i++) {
        const sx = Math.random() * width;
        const sy = Math.random() * height;
        stippleGrains.push({
          bx: sx,
          by: sy,
          x: sx,
          y: sy,
          vx: 0,
          vy: 0,
          phase: Math.random() * Math.PI * 2,
          shimmerSpeed: 2.0 + Math.random() * 4.2,
          r: 0.6 + Math.random() * 0.8,
          isBlue: Math.random() < 0.16,
        });
      }

      const anchors = [
        [0.18, 0.18],
        [0.44, 0.14],
        [0.74, 0.2],
        [0.84, 0.42],
        [0.72, 0.68],
        [0.24, 0.72],
        [0.52, 0.48],
      ];
      nodes = anchors.map((pt, idx) => ({
        bx: pt[0] * width,
        by: pt[1] * height,
        phase: idx * 1.15,
      }));
    };

    initField();

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => initField())
        : null;
    if (ro) ro.observe(host);
    window.addEventListener("resize", initField);

    let raf = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const renderFrame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      if (!pausedRef.current) {
        elapsed += dt;
      }

      const pointer = pointerRef.current;
      const ripples = ripplesRef.current;
      const currentMode = modeRef.current;
      const currentGrain = grainRef.current;

      pointer.targetVelocity *= Math.pow(0.08, dt);
      pointer.velocity +=
        (pointer.targetVelocity - pointer.velocity) * Math.min(1, dt * 14);
      pointer.normX +=
        (pointer.targetNormX - pointer.normX) * Math.min(1, dt * 9);
      pointer.normY +=
        (pointer.targetNormY - pointer.normY) * Math.min(1, dt * 9);

      const dotRgb = "198, 216, 245";
      const lineRgb = "138, 170, 222";
      const accentRgb = "46, 139, 255";

      ctx.clearRect(0, 0, width, height);

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.radius += dt * 360;
        rp.alpha *= Math.pow(0.24, dt);
        if (rp.alpha < 0.015 || rp.radius > Math.max(width, height) * 0.7) {
          ripples.splice(i, 1);
        }
      }

      // Focus the y = ln(x) curve cleanly behind the hero stage (top ~520px)
      const curveBandHeight = Math.min(height * 0.56, 520);
      const curveStartX = width * 0.08;
      const curveEndX = width * 0.92;
      const curveSpanX = curveEndX - curveStartX;
      const lnMax = Math.log(7.2);
      const curveBaseY = curveBandHeight * 0.78;
      const curveHeight = curveBandHeight * 0.44;
      const waveAmp = currentMode === "wave" ? 10 : 4.2;

      const getLnPoint = (tNorm: number) => {
        const clampedT = Math.max(0, Math.min(1, tNorm));
        const xDomain = 1.0 + clampedT * 6.2;
        const yNorm = Math.log(xDomain) / lnMax;
        const px = curveStartX + clampedT * curveSpanX;

        const waveOffset =
          Math.sin(elapsed * 1.1 + clampedT * 5.0) * (waveAmp * 0.3);
        let rippleOffset = 0;
        for (let r = 0; r < ripples.length; r++) {
          const rp = ripples[r];
          const dist = Math.abs(px - rp.x);
          if (dist < 100) {
            rippleOffset +=
              Math.cos((dist / 100) * Math.PI * 0.5) * rp.alpha * 16;
          }
        }

        const py =
          curveBaseY -
          yNorm * curveHeight +
          waveOffset -
          rippleOffset +
          pointer.normY * 9;
        return { x: px, y: py };
      };

      // 1. Subtle coordinate guides
      ctx.save();
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(${lineRgb}, 0.065)`;
      const vLines = 6;
      for (let g = 1; g < vLines; g++) {
        const gx = (width / vLines) * g + pointer.normX * 12;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      ctx.restore();

      // 2. Vector links & nodes
      const projNodes = nodes.map((nd) => {
        const ox =
          Math.cos(elapsed * 0.68 + nd.phase) * (waveAmp * 0.65) +
          pointer.normX * 20;
        const oy =
          Math.sin(elapsed * 0.82 + nd.phase) * (waveAmp * 0.55) +
          pointer.normY * 16;
        return { x: nd.bx + ox, y: nd.by + oy };
      });

      ctx.save();
      ctx.lineWidth = 1;
      for (let i = 0; i < projNodes.length; i++) {
        for (let j = i + 1; j < projNodes.length; j++) {
          const a = projNodes[i];
          const b = projNodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < width * 0.34) {
            const fade = 1 - d / (width * 0.34);
            ctx.strokeStyle = `rgba(${lineRgb}, ${(fade * 0.16).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
      for (let i = 0; i < projNodes.length; i++) {
        const pn = projNodes[i];
        ctx.fillStyle = `rgba(${accentRgb}, 0.68)`;
        ctx.beginPath();
        ctx.arc(pn.x, pn.y, 2.0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(${accentRgb}, 0.25)`;
        ctx.beginPath();
        ctx.arc(pn.x, pn.y, 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // 3. Wave / Dot Matrix field particles (kept balanced for sharp foreground text contrast)
      const velBoost = Math.min(1.8, pointer.velocity * 0.35);
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const driftX =
          Math.cos(elapsed * 1.05 + p.phase) * (waveAmp * 0.48) +
          pointer.normX * (10 + p.v * 15);
        const driftY =
          Math.sin(elapsed * 1.12 + p.phase) * waveAmp +
          pointer.normY * (10 + p.u * 14);

        let px = p.bx + driftX;
        let py = p.by + driftY;
        let alpha = currentMode === "dots" ? 0.26 : 0.18;
        let radius = currentMode === "dots" ? p.size * 1.1 : p.size;
        let useAccent = false;

        if (pointer.active) {
          const dx = pointer.px - px;
          const dy = pointer.py - py;
          const dist = Math.hypot(dx, dy);
          const infRadius = 140 + velBoost * 32;
          if (dist < infRadius) {
            const s = 1 - dist / infRadius;
            px += dx * s * (0.14 + velBoost * 0.08);
            py += dy * s * (0.14 + velBoost * 0.08);
            alpha = Math.min(0.8, alpha + s * (0.45 + velBoost * 0.22));
            radius += s * (0.85 + velBoost * 0.35);
            if (s > 0.45) useAccent = true;
          }
        }

        for (let r = 0; r < ripples.length; r++) {
          const rp = ripples[r];
          const band = Math.abs(Math.hypot(px - rp.x, py - rp.y) - rp.radius);
          if (band < 26) {
            const ringStrength = (1 - band / 26) * rp.alpha;
            alpha = Math.min(0.85, alpha + ringStrength * 0.95);
            radius += ringStrength * 1.2;
            if (ringStrength > 0.15) useAccent = true;
          }
        }

        ctx.fillStyle = useAccent
          ? `rgba(${accentRgb}, ${alpha.toFixed(3)})`
          : `rgba(${dotRgb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Sensitive velocity & ripple-reactive stipple micro-grains
      const grainGain = Math.min(1.25, currentGrain * 6.5);
      if (grainGain > 0.02) {
        for (let i = 0; i < stippleGrains.length; i++) {
          const g = stippleGrains[i];
          const shimmer =
            0.5 + 0.5 * Math.sin(elapsed * g.shimmerSpeed + g.phase);

          let forceX = Math.cos(elapsed * 1.5 + g.phase) * 0.32;
          let forceY = Math.sin(elapsed * 1.3 + g.phase) * 0.32;
          let localBoost = velBoost * 0.6;

          if (pointer.active) {
            const dx = g.x - pointer.px;
            const dy = g.y - pointer.py;
            const dist = Math.hypot(dx, dy);
            const reactRadius = 150;
            if (dist < reactRadius && dist > 0.001) {
              const factor = 1 - dist / reactRadius;
              const push = factor * (1.1 + pointer.velocity * 1.6);
              forceX += (dx / dist) * push;
              forceY += (dy / dist) * push;
              localBoost += factor * (0.8 + pointer.velocity * 0.65);
            }
          }

          for (let r = 0; r < ripples.length; r++) {
            const rp = ripples[r];
            const dx = g.x - rp.x;
            const dy = g.y - rp.y;
            const dist = Math.hypot(dx, dy);
            const ringDist = Math.abs(dist - rp.radius);
            if (ringDist < 30 && dist > 0.001) {
              const wavePush = (1 - ringDist / 30) * rp.alpha * 2.8;
              forceX += (dx / dist) * wavePush;
              forceY += (dy / dist) * wavePush;
              localBoost += (1 - ringDist / 30) * rp.alpha * 1.25;
            }
          }

          forceX += (g.bx - g.x) * 0.045;
          forceY += (g.by - g.y) * 0.045;

          g.vx = (g.vx + forceX * dt * 26) * Math.pow(0.04, dt);
          g.vy = (g.vy + forceY * dt * 26) * Math.pow(0.04, dt);
          g.x += g.vx * dt * 22;
          g.y += g.vy * dt * 22;

          const grainAlpha = Math.min(
            0.78,
            grainGain * (0.11 + shimmer * 0.2 + localBoost * 0.3)
          );

          if (grainAlpha > 0.02) {
            ctx.fillStyle = g.isBlue
              ? `rgba(${accentRgb}, ${Math.min(0.85, grainAlpha * 1.1).toFixed(3)})`
              : `rgba(${dotRgb}, ${grainAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(
              g.x,
              g.y,
              g.r + Math.min(0.75, localBoost * 0.3),
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
        }
      }

      // 5. Luminous y = ln(x) curve accent + traveling node
      const steps = 68;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const pt = getLnPoint(s / steps);
        if (s === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = `rgba(${accentRgb}, 0.22)`;
      ctx.lineWidth = 8;
      ctx.stroke();

      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const pt = getLnPoint(s / steps);
        if (s === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = "rgba(46, 139, 255, 0.85)";
      ctx.lineWidth = 2.1;
      ctx.stroke();

      const tPulse = (elapsed * 0.22) % 1;
      const marker = getLnPoint(tPulse);
      const radGrad = ctx.createRadialGradient(
        marker.x,
        marker.y,
        1,
        marker.x,
        marker.y,
        24
      );
      radGrad.addColorStop(0, `rgba(${accentRgb}, 0.72)`);
      radGrad.addColorStop(1, `rgba(${accentRgb}, 0)`);
      ctx.fillStyle = radGrad;
      ctx.beginPath();
      ctx.arc(marker.x, marker.y, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#2E8BFF";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(marker.x, marker.y, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 6. Subtle film-grain pass modulated by hover velocity
      if (currentGrain > 0.002) {
        if (!grainPattern) {
          grainPattern = ctx.createPattern(tile, "repeat");
        }
        if (grainPattern) {
          ctx.save();
          const shiftX = Math.round((elapsed * 20 + pointer.normX * 14) % 136);
          const shiftY = Math.round((elapsed * 12 + pointer.normY * 14) % 136);
          ctx.translate(shiftX, shiftY);
          ctx.globalAlpha = Math.min(
            0.2,
            currentGrain * (0.72 + velBoost * 0.35)
          );
          ctx.fillStyle = grainPattern;
          ctx.fillRect(-shiftX - 136, -shiftY - 136, width + 272, height + 272);
          ctx.restore();
        }
      }

      raf = requestAnimationFrame(renderFrame);
    };

    raf = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      window.removeEventListener("resize", initField);
    };
  }, [containerRef, pointerRef, ripplesRef]);

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden bg-[#000000] pointer-events-none select-none"
    >
      {/* Pure Black Base Radial Field */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 52% 28%, rgba(46, 139, 255, 0.085) 0%, transparent 62%)",
        }}
      />

      {/* High-DPI Canvas Field (Wave/Dots, Stipple Micro-Grains, Vector Links, y = ln(x)) */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />

      {/* Subtle Procedural Grain Texture Overlay */}
      <div
        ref={grainOverlayRef}
        className="absolute inset-0 bg-repeat mix-blend-screen"
        style={{ opacity: grainOpacity }}
      />

      {/* Balanced Contrast Scrim so foreground typography & cards remain razor sharp */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.52) 48%, rgba(0,0,0,0.72) 100%)",
        }}
      />
    </div>
  );
};
