/* eslint-disable */
// Liquid Distortion Text Canvas — renders full-bleed crisp typography into a WebGL fluid simulation

import React, { useEffect, useRef, useState } from "react";

export interface LiquidTextHoverProps {
  eyebrow: string;
  headline: string;
  paragraphs: Array<{ text: string; highlight?: string }>;
  signaturePrefix?: string;
  signatureLinkText: string;
  signatureSuffix?: string;
  onSignatureClick?: () => void;
  resolution?: number;
  cursorSize?: number;
  intensity?: number;
  backgroundColor?: string;
  gradientColors?: [string, string];
  auroraMode?: boolean;
  auroraMainColor?: string;
  auroraSecondaryColor?: string;
  speed?: number;
  reducedMotion?: boolean;
  className?: string;
}

interface TextSegment {
  text: string;
  bold: boolean;
}

interface LinkRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface NormRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function hexToRgb01(
  hex: string | undefined,
  fallback: [number, number, number]
): [number, number, number] {
  if (!hex) return fallback;
  const cleaned = hex.trim().replace(/^#/, "");
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((c) => c + c)
          .join("")
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  return [
    parseInt(full.slice(0, 2), 16) / 255,
    parseInt(full.slice(2, 4), 16) / 255,
    parseInt(full.slice(4, 6), 16) / 255,
  ];
}

function splitWithHighlight(text: string, highlight?: string): TextSegment[] {
  if (!highlight) return [{ text, bold: false }];
  const idx = text.indexOf(highlight);
  if (idx === -1) return [{ text, bold: false }];
  const parts: TextSegment[] = [];
  if (idx > 0) parts.push({ text: text.slice(0, idx), bold: false });
  parts.push({ text: highlight, bold: true });
  if (idx + highlight.length < text.length) {
    parts.push({ text: text.slice(idx + highlight.length), bold: false });
  }
  return parts;
}

function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacing: number
) {
  let cursor = x;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + letterSpacing;
  }
}

interface WrappedToken {
  text: string;
  bold: boolean;
  width: number;
  noSpaceBefore: boolean;
}

function wrapStyledParagraph(
  ctx: CanvasRenderingContext2D,
  segments: TextSegment[],
  maxWidth: number,
  normalFont: string,
  boldFont: string
): WrappedToken[][] {
  const tokens: WrappedToken[] = [];
  let pendingWhitespace = false;

  for (const seg of segments) {
    ctx.font = seg.bold ? boldFont : normalFont;
    const rawParts = seg.text.split(/(\s+)/);
    for (const part of rawParts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        pendingWhitespace = true;
        continue;
      }
      const startsWithPunct = /^[.,;:!?\u2019)]/.test(part);
      tokens.push({
        text: part,
        bold: seg.bold,
        width: ctx.measureText(part).width,
        noSpaceBefore: tokens.length === 0 || !pendingWhitespace || startsWithPunct,
      });
      pendingWhitespace = false;
    }
  }

  ctx.font = normalFont;
  const spaceW = ctx.measureText(" ").width;

  const lines: WrappedToken[][] = [];
  let current: WrappedToken[] = [];
  let currentW = 0;

  for (const tok of tokens) {
    const addSpace = current.length > 0 && !tok.noSpaceBefore ? spaceW : 0;
    const nextW = currentW + addSpace + tok.width;
    if (current.length > 0 && nextW > maxWidth && !tok.noSpaceBefore) {
      lines.push(current);
      current = [{ ...tok, noSpaceBefore: true }];
      currentW = tok.width;
    } else {
      current.push(tok);
      currentW = nextW;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

function wrapPlainText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(test).width > maxWidth) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function paintTypographyTexture(
  width: number,
  height: number,
  dpr: number,
  props: Pick<
    LiquidTextHoverProps,
    | "eyebrow"
    | "headline"
    | "paragraphs"
    | "signaturePrefix"
    | "signatureLinkText"
    | "signatureSuffix"
    | "backgroundColor"
    | "gradientColors"
    | "auroraMode"
    | "auroraMainColor"
    | "auroraSecondaryColor"
  >
): { canvas: HTMLCanvasElement; linkRect: LinkRect | null; headlineRect: NormRect } {
  const off = document.createElement("canvas");
  off.width = Math.max(2, Math.round(width * dpr));
  off.height = Math.max(2, Math.round(height * dpr));
  const ctx = off.getContext("2d");
  if (!ctx) {
    return {
      canvas: off,
      linkRect: null,
      headlineRect: { x0: 0, y0: 0, x1: 0, y1: 0 },
    };
  }

  ctx.scale(dpr, dpr);
  if (props.auroraMode) {
    ctx.fillStyle = props.backgroundColor ?? "#0b0b10";
    ctx.fillRect(0, 0, width, height);
  } else if (props.gradientColors) {
    const [fromCol, toCol] = props.gradientColors;
    const lin = ctx.createLinearGradient(0, 0, width * 0.85, height);
    lin.addColorStop(0, fromCol);
    lin.addColorStop(1, toCol);
    ctx.fillStyle = lin;
    ctx.fillRect(0, 0, width, height);

    // Subtle upper highlight sheen for crisp depth matching the Event Ticket Card
    const rad = ctx.createRadialGradient(
      width * 0.18,
      height * 0.16,
      0,
      width * 0.45,
      height * 0.45,
      Math.max(width, height) * 0.9
    );
    rad.addColorStop(0, "rgba(142, 197, 255, 0.22)");
    rad.addColorStop(0.5, "rgba(0, 113, 227, 0.06)");
    rad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, width, height);
  } else {
    const bg = props.backgroundColor ?? "#09090B";
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle tonal radial glow behind typography (zero image)
    const rad = ctx.createRadialGradient(
      width * 0.24,
      height * 0.2,
      0,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.9
    );
    rad.addColorStop(0, "rgba(255, 255, 255, 0.06)");
    rad.addColorStop(0.55, "rgba(255, 255, 255, 0.015)");
    rad.addColorStop(1, "rgba(9, 9, 11, 0)");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, width, height);
  }

  const isNarrow = width < 440;
  const padX = isNarrow ? 22 : 34;
  const padY = isNarrow ? 22 : 28;
  const fullTextW = Math.max(140, width - padX * 2);
  // Keep top headline clear of floating close (X) button
  const headlineMaxW = Math.max(140, fullTextW - (isNarrow ? 34 : 40));

  const sansFamily =
    "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  const displayFamily =
    "'Poppins', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

  const computeLayout = (scale: number) => {
    const eyebrowSize = Math.round((isNarrow ? 10.5 : 11.5) * scale);
    const headlineSize = Math.round((isNarrow ? 28 : 41) * scale);
    const bodySize = Math.round((isNarrow ? 14 : 16.5) * scale);
    const sigSize = Math.round((isNarrow ? 12.5 : 14) * scale);

    const eyebrowFont = `600 ${eyebrowSize}px ${sansFamily}`;
    const headlineFont = `700 ${headlineSize}px ${displayFamily}`;
    const bodyNormalFont = `400 ${bodySize}px ${sansFamily}`;
    const bodyBoldFont = `600 ${bodySize}px ${sansFamily}`;
    const sigFont = `500 ${sigSize}px ${sansFamily}`;
    const sigLinkFont = `600 ${sigSize}px ${sansFamily}`;

    const headlineLH = Math.round(headlineSize * 1.1);
    const bodyLH = Math.round(bodySize * 1.48);
    const gapAfterEyebrow = Math.round(12 * scale);
    const gapAfterHeadline = Math.round(16 * scale);
    const gapBetweenParas = Math.round(12 * scale);
    const gapBeforeSig = Math.round(18 * scale);

    ctx.font = headlineFont;
    const headlineLines = wrapPlainText(ctx, props.headline, headlineMaxW);

    const paraLines = props.paragraphs.map((p) =>
      wrapStyledParagraph(
        ctx,
        splitWithHighlight(p.text, p.highlight),
        fullTextW,
        bodyNormalFont,
        bodyBoldFont
      )
    );

    const totalH =
      eyebrowSize +
      gapAfterEyebrow +
      headlineLines.length * headlineLH +
      gapAfterHeadline +
      paraLines.reduce(
        (acc, lines, idx) =>
          acc + lines.length * bodyLH + (idx > 0 ? gapBetweenParas : 0),
        0
      ) +
      gapBeforeSig +
      sigSize +
      4;

    return {
      eyebrowSize,
      headlineSize,
      bodySize,
      sigSize,
      eyebrowFont,
      headlineFont,
      bodyNormalFont,
      bodyBoldFont,
      sigFont,
      sigLinkFont,
      headlineLH,
      bodyLH,
      gapAfterEyebrow,
      gapAfterHeadline,
      gapBetweenParas,
      gapBeforeSig,
      headlineLines,
      paraLines,
      totalH,
    };
  };

  // Start slightly larger so text fills the box generously without dead space
  let scale = 1.08;
  let layout = computeLayout(scale);
  const maxInnerH = height - padY * 2;
  while (layout.totalH > maxInnerH && scale > 0.72) {
    scale -= 0.03;
    layout = computeLayout(scale);
  }

  let y = Math.max(padY, Math.round((height - layout.totalH) / 2));

  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  // 1. Eyebrow
  ctx.font = layout.eyebrowFont;
  if (props.auroraMode) {
    const dotCol = props.auroraSecondaryColor ?? "#22d3ee";
    const dotR = 3.8;
    const dotX = padX + dotR;
    const dotY = y + layout.eyebrowSize * 0.52;
    ctx.save();
    ctx.shadowColor = dotCol;
    ctx.shadowBlur = 9;
    ctx.fillStyle = dotCol;
    ctx.beginPath();
    ctx.arc(dotX, dotY, dotR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
    drawSpacedText(ctx, props.eyebrow.toUpperCase(), padX + dotR * 2 + 9, y, 1.5);
  } else {
    ctx.fillStyle = "rgba(255, 255, 255, 0.52)";
    drawSpacedText(ctx, props.eyebrow.toUpperCase(), padX, y, 1.8);
  }
  y += layout.eyebrowSize + layout.gapAfterEyebrow;

  // 2. Headline (painted pure white so aurora shader can smoothly grade pixels inside headlineRect)
  const hlTop = y;
  let maxHlW = 0;
  ctx.font = layout.headlineFont;
  ctx.fillStyle = "#FFFFFF";
  for (const line of layout.headlineLines) {
    ctx.fillText(line, padX, y);
    const lw = ctx.measureText(line).width;
    if (lw > maxHlW) maxHlW = lw;
    y += layout.headlineLH;
  }
  const hlBottom = y;
  const headlineRect: NormRect = {
    x0: Math.max(0, (padX - 6) / width),
    y0: Math.max(0, (hlTop - 4) / height),
    x1: Math.min(1, (padX + maxHlW + 8) / width),
    y1: Math.min(1, (hlBottom + 2) / height),
  };
  y += layout.gapAfterHeadline;

  // 3. Body paragraphs (punctuation-safe spacing)
  ctx.font = layout.bodyNormalFont;
  const spaceW = ctx.measureText(" ").width;
  layout.paraLines.forEach((lines, pIdx) => {
    if (pIdx > 0) y += layout.gapBetweenParas;
    for (const line of lines) {
      let x = padX;
      line.forEach((tok, tIdx) => {
        if (tIdx > 0 && !tok.noSpaceBefore) {
          x += spaceW;
        }
        ctx.font = tok.bold ? layout.bodyBoldFont : layout.bodyNormalFont;
        ctx.fillStyle = tok.bold
          ? "rgba(255, 255, 255, 0.98)"
          : "rgba(244, 243, 239, 0.78)";
        ctx.fillText(tok.text, x, y);
        x += tok.width;
      });
      y += layout.bodyLH;
    }
  });

  // 4. Signature with underlined clickable "Gaurav Singh"
  y += layout.gapBeforeSig;
  let sx = padX;
  const prefix = props.signaturePrefix ?? "— ";
  const linkText = props.signatureLinkText;
  const suffix = props.signatureSuffix ?? "";

  ctx.font = layout.sigFont;
  ctx.fillStyle = "rgba(255, 255, 255, 0.54)";
  ctx.fillText(prefix, sx, y);
  sx += ctx.measureText(prefix).width;

  ctx.font = layout.sigLinkFont;
  const linkW = ctx.measureText(linkText).width;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(linkText, sx, y);

  // Crisp underline under "Gaurav Singh"
  const underlineY = Math.round(y + layout.sigSize + 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.fillRect(sx, underlineY, linkW, 1.5);

  const linkRect: LinkRect = {
    left: sx - 4,
    top: y - 4,
    width: linkW + 8,
    height: layout.sigSize + 12,
  };

  sx += linkW;
  if (suffix) {
    ctx.font = layout.sigFont;
    ctx.fillStyle = "rgba(255, 255, 255, 0.54)";
    ctx.fillText(suffix, sx, y);
  }

  return { canvas: off, linkRect, headlineRect };
}

export default function LiquidTextHover({
  eyebrow,
  headline,
  paragraphs,
  signaturePrefix = "— ",
  signatureLinkText,
  signatureSuffix = "",
  onSignatureClick,
  resolution = 9,
  cursorSize = 54,
  intensity = 30,
  backgroundColor = "#09090B",
  gradientColors,
  auroraMode = false,
  auroraMainColor = "#7c3aed",
  auroraSecondaryColor = "#22d3ee",
  speed = 1,
  reducedMotion = false,
  className = "",
}: LiquidTextHoverProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const [webglReady, setWebglReady] = useState(false);
  const [linkRect, setLinkRect] = useState<LinkRect | null>(null);

  useEffect(() => {
    setWebglReady(false);
    if (reducedMotion) return;

    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const glMaybe = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      powerPreference: "high-performance",
    });
    if (!glMaybe) return;
    const gl: WebGLRenderingContext = glMaybe;

    const floatExt = gl.getExtension("OES_texture_float");
    if (!floatExt) return;
    gl.getExtension("OES_texture_float_linear");
    gl.clearColor(0.035, 0.035, 0.043, 1);

    const cp = intensity / 100;
    const params = {
      cursorRadiusPx: cursorSize,
      cursorPower: 5 + ((cp - 0.1) * (50 - 5)) / (1 - 0.1),
      distortionPower: intensity / 100,
    };
    const overscanFactor = 1.2;
    const innerScale = 5 / 6;
    const pointer = {
      x: 0.5 * Math.max(1, container.clientWidth),
      y: 0.5 * Math.max(1, container.clientHeight),
      dx: 0,
      dy: 0,
      moved: false,
    };
    const res = { w: 2, h: 2 };
    let outputColor: ReturnType<typeof createDoubleFBO> | null = null;
    let velocity: ReturnType<typeof createDoubleFBO> | null = null;
    let divergence: ReturnType<typeof createFBO> | null = null;
    let pressure: ReturnType<typeof createDoubleFBO> | null = null;
    let textTexture: WebGLTexture | null = null;
    let texRatio = 1;
    let headlineRect: NormRect = { x0: 0, y0: 0, x1: 0, y1: 0 };
    let isHovering = false;
    let disposed = false;
    const auroraStartTime = performance.now();
    const safeSpeed = Math.max(0.25, Math.min(4, Number(speed) || 1));
    const auroraC1 = hexToRgb01(auroraMainColor, [0.486, 0.227, 0.929]); // #7c3aed
    const auroraC2 = hexToRgb01(auroraSecondaryColor, [0.133, 0.827, 0.933]); // #22d3ee
    const auroraBg = hexToRgb01(backgroundColor, [0.043, 0.043, 0.063]); // #0b0b10
    const auroraState = { u: 0.36, v: 0.62, hot: 0.82 };

    const VERT = `
precision highp float;

varying vec2 vUv;
attribute vec2 a_position;

varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
uniform vec2 u_texel;

void main () {
  vUv = .5 * (a_position + 1.);
  vL = vUv - vec2(u_texel.x, 0.);
  vR = vUv + vec2(u_texel.x, 0.);
  vT = vUv + vec2(0., u_texel.y);
  vB = vUv - vec2(0., u_texel.y);
  gl_Position = vec4(a_position, 0., 1.);
}
`;
    const FRAG_ADVECT = `
precision highp float;
precision highp sampler2D;

varying vec2 vUv;
uniform sampler2D u_velocity_texture;
uniform sampler2D u_input_texture;
uniform vec2 u_texel;
uniform vec2 u_output_textel;
uniform float u_dt;
uniform float u_dissipation;

vec4 bilerp (sampler2D sam, vec2 uv, vec2 tsize) {
  vec2 st = uv / tsize - 0.5;
  vec2 iuv = floor(st);
  vec2 fuv = fract(st);
  vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);
  vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);
  vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);
  vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);
  return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
}

void main () {
  vec2 coord = vUv - u_dt * bilerp(u_velocity_texture, vUv, u_texel).xy * u_texel;
  vec4 vel = bilerp(u_input_texture, coord, u_output_textel);
  gl_FragColor = u_dissipation * vel;
}
`;
    const FRAG_DIVERGENCE = `
precision highp float;
precision highp sampler2D;

varying highp vec2 vUv;
varying highp vec2 vL;
varying highp vec2 vR;
varying highp vec2 vT;
varying highp vec2 vB;
uniform sampler2D u_velocity_texture;

void main () {
  float L = texture2D(u_velocity_texture, vL).x;
  float R = texture2D(u_velocity_texture, vR).x;
  float T = texture2D(u_velocity_texture, vT).y;
  float B = texture2D(u_velocity_texture, vB).y;
  float div = .25 * (R - L + T - B);
  gl_FragColor = vec4(div, 0., 0., 1.);
}
`;
    const FRAG_PRESSURE = `
precision highp float;
precision highp sampler2D;

varying highp vec2 vUv;
varying highp vec2 vL;
varying highp vec2 vR;
varying highp vec2 vT;
varying highp vec2 vB;
uniform sampler2D u_pressure_texture;
uniform sampler2D u_divergence_texture;

void main () {
  float L = texture2D(u_pressure_texture, vL).x;
  float R = texture2D(u_pressure_texture, vR).x;
  float T = texture2D(u_pressure_texture, vT).x;
  float B = texture2D(u_pressure_texture, vB).x;
  float div = texture2D(u_divergence_texture, vUv).x;
  float press = (L + R + B + T - div) * .25;
  gl_FragColor = vec4(press, 0., 0., 1.);
}
`;
    const FRAG_GRAD_SUB = `
precision highp float;
precision highp sampler2D;

varying highp vec2 vUv;
varying highp vec2 vL;
varying highp vec2 vR;
varying highp vec2 vT;
varying highp vec2 vB;
uniform sampler2D u_pressure_texture;
uniform sampler2D u_velocity_texture;

void main () {
  float L = texture2D(u_pressure_texture, vL).x;
  float R = texture2D(u_pressure_texture, vR).x;
  float T = texture2D(u_pressure_texture, vT).x;
  float B = texture2D(u_pressure_texture, vB).x;
  vec2 vel = texture2D(u_velocity_texture, vUv).xy;
  vel.xy -= vec2(R - L, T - B);
  gl_FragColor = vec4(vel, 0., 1.);
}
`;
    const FRAG_POINT = `
precision highp float;
precision highp sampler2D;

varying vec2 vUv;
uniform sampler2D u_input_texture;
uniform float u_ratio;
uniform vec3 u_point_value;
uniform vec2 u_point;
uniform float u_point_size;

void main () {
  vec2 p = vUv - u_point.xy;
  p.x *= u_ratio;
  vec3 splat = .6 * pow(2., -dot(p, p) / u_point_size) * u_point_value;
  vec3 base = texture2D(u_input_texture, vUv).xyz;
  gl_FragColor = vec4(base + splat, 1.);
}
`;
    const FRAG_OUTPUT = `
precision highp float;
precision highp sampler2D;

varying vec2 vUv;
uniform float u_ratio;
uniform float u_img_ratio;
uniform float u_disturb_power;
uniform sampler2D u_output_texture;
uniform sampler2D u_velocity_texture;
uniform sampler2D u_text_texture;
uniform float u_canvas_scale;
uniform float u_inner_scale;
uniform float u_aurora_enabled;
uniform vec2 u_aurora_uv;
uniform float u_aurora_hot;
uniform vec3 u_aurora_c1;
uniform vec3 u_aurora_c2;
uniform vec3 u_aurora_bg;
uniform vec4 u_headline_rect;

vec2 get_img_uv() {
  vec2 uv = vUv - 0.5;
  uv *= u_canvas_scale;
  uv /= u_inner_scale;

  float containerAspect = u_ratio;
  float imageAspect = u_img_ratio;
  vec2 scale = vec2(1.0);
  if (containerAspect > imageAspect) {
    scale.y = imageAspect / containerAspect;
  } else {
    scale.x = containerAspect / imageAspect;
  }
  uv *= scale;
  return uv + 0.5;
}

void main () {
  float offset = texture2D(u_output_texture, vUv).r;
  vec2 vel = texture2D(u_velocity_texture, vUv).xy + .001;

  vec2 img_uv = get_img_uv();
  img_uv -= 2.0 * u_disturb_power * normalize(vel) * offset;

  vec2 uvc = clamp(img_uv, 0.0, 1.0);
  vec2 texCoord = vec2(uvc.x, 1.0 - uvc.y);
  vec3 color = texture2D(u_text_texture, texCoord).rgb;

  if (u_aurora_enabled > 0.5) {
    // Aspect-corrected radial distance from the gliding/cursor Aurora point
    vec2 diff = vUv - u_aurora_uv;
    diff.x *= u_ratio;
    float d = length(diff);

    // Diffused ambient violet/cyan glow on dark #0b0b10 surface (bends subtly with fluid offset)
    float ambientStrength = exp(-(d * d) / 0.145) * (0.28 + 0.16 * u_aurora_hot);
    vec3 glowGrad = mix(u_aurora_c1, u_aurora_c2, clamp(0.5 + (vUv.x - u_aurora_uv.x) * 2.1, 0.0, 1.0));
    float lum = dot(color, vec3(0.299, 0.587, 0.114));
    float bgLum = dot(u_aurora_bg, vec3(0.299, 0.587, 0.114));
    float textMask = smoothstep(bgLum + 0.03, bgLum + 0.42, lum);

    vec3 bgWithGlow = color + glowGrad * ambientStrength * (1.0 - textMask);

    // Detect if distorted pixel belongs to the headline block
    float inHlX = step(u_headline_rect.x, texCoord.x) * step(texCoord.x, u_headline_rect.z);
    float inHlY = step(u_headline_rect.y, texCoord.y) * step(texCoord.y, u_headline_rect.w);
    float inHeadline = inHlX * inHlY;

    // AIMRAN Aurora headline gradient: #fff -> cyan -> violet -> #ec4899
    float hlSpanX = max(0.01, u_headline_rect.z - u_headline_rect.x);
    float gx = clamp((texCoord.x - u_headline_rect.x) / hlSpanX, 0.0, 1.0);
    vec3 pink = vec3(0.925, 0.282, 0.600);
    vec3 hlGrad = mix(vec3(1.0), u_aurora_c2, smoothstep(0.04, 0.34, gx));
    hlGrad = mix(hlGrad, u_aurora_c1, smoothstep(0.34, 0.66, gx));
    hlGrad = mix(hlGrad, pink, smoothstep(0.66, 0.96, gx));

    // Crisp muted-silver base headline that lights up brightly under cursor spotlight
    float spot = 1.0 - smoothstep(0.09, 0.46, d);
    float hlBoost = max(spot * (0.85 + 0.15 * u_aurora_hot), 0.22);
    vec3 mutedHl = vec3(0.46, 0.46, 0.52);
    vec3 hlColor = mix(mutedHl, hlGrad, clamp(hlBoost, 0.0, 1.0));
    vec3 hlPixel = mix(bgWithGlow, hlColor, textMask);

    // Subtle aurora shimmer across body text and underlined signature right beneath the cursor
    vec3 bodyColor = color + glowGrad * (spot * 0.16 * textMask);
    color = mix(mix(bgWithGlow, bodyColor, textMask), hlPixel, inHeadline);
  }

  gl_FragColor = vec4(color, 1.0);
}
`;

    function createShader(source: string, type: number) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("Failed to create shader");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const info = gl.getShaderInfoLog(shader) || "Shader compile error";
        gl.deleteShader(shader);
        throw new Error(info);
      }
      return shader;
    }

    function createProgramFromSources(vsSource: string, fsSource: string) {
      const program = gl.createProgram();
      if (!program) throw new Error("Failed to create program");
      const vs = createShader(vsSource, gl.VERTEX_SHADER);
      const fs = createShader(fsSource, gl.FRAGMENT_SHADER);
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.bindAttribLocation(program, 0, "a_position");
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(program) || "Program link error";
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        gl.deleteProgram(program);
        throw new Error(info);
      }
      const uniforms: Record<string, WebGLUniformLocation | null> = {};
      const uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < uniformCount; i++) {
        const active = gl.getActiveUniform(program, i);
        if (!active) continue;
        uniforms[active.name] = gl.getUniformLocation(program, active.name);
      }
      return { program, vs, fs, uniforms };
    }

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]),
      gl.STATIC_DRAW
    );
    const ebo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint16Array([0, 1, 2, 0, 2, 3]),
      gl.STATIC_DRAW
    );
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);

    function blit(target: ReturnType<typeof createFBO> | null = null) {
      if (target == null) {
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      } else {
        gl.viewport(0, 0, target.width, target.height);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      }
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    }

    function createFBO(w: number, h: number) {
      gl.activeTexture(gl.TEXTURE0);
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, w, h, 0, gl.RGB, gl.FLOAT, null);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        texture,
        0
      );
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return {
        fbo,
        texture,
        width: w,
        height: h,
        attach(id: number) {
          gl.activeTexture(gl.TEXTURE0 + id);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          return id;
        },
        destroy() {
          if (fbo) gl.deleteFramebuffer(fbo);
          if (texture) gl.deleteTexture(texture);
        },
      };
    }

    function createDoubleFBO(w: number, h: number) {
      let fbo1 = createFBO(w, h);
      let fbo2 = createFBO(w, h);
      return {
        width: w,
        height: h,
        texelSizeX: 1 / w,
        texelSizeY: 1 / h,
        read: () => fbo1,
        write: () => fbo2,
        swap() {
          const tmp = fbo1;
          fbo1 = fbo2;
          fbo2 = tmp;
        },
        destroy() {
          fbo1.destroy();
          fbo2.destroy();
        },
      };
    }

    function destroyFBOs() {
      outputColor?.destroy();
      velocity?.destroy();
      divergence?.destroy();
      pressure?.destroy();
      outputColor = null;
      velocity = null;
      divergence = null;
      pressure = null;
    }

    let programs: Array<ReturnType<typeof createProgramFromSources>> = [];
    let splatProgram: ReturnType<typeof createProgramFromSources>;
    let divergenceProgram: ReturnType<typeof createProgramFromSources>;
    let pressureProgram: ReturnType<typeof createProgramFromSources>;
    let gradientSubtractProgram: ReturnType<typeof createProgramFromSources>;
    let advectionProgram: ReturnType<typeof createProgramFromSources>;
    let displayProgram: ReturnType<typeof createProgramFromSources>;

    try {
      splatProgram = createProgramFromSources(VERT, FRAG_POINT);
      divergenceProgram = createProgramFromSources(VERT, FRAG_DIVERGENCE);
      pressureProgram = createProgramFromSources(VERT, FRAG_PRESSURE);
      gradientSubtractProgram = createProgramFromSources(VERT, FRAG_GRAD_SUB);
      advectionProgram = createProgramFromSources(VERT, FRAG_ADVECT);
      displayProgram = createProgramFromSources(VERT, FRAG_OUTPUT);
      programs = [
        splatProgram,
        divergenceProgram,
        pressureProgram,
        gradientSubtractProgram,
        advectionProgram,
        displayProgram,
      ];
    } catch {
      if (vbo) gl.deleteBuffer(vbo);
      if (ebo) gl.deleteBuffer(ebo);
      return;
    }

    function uploadTextTexture() {
      if (!container || disposed) return;
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width < 2 || height < 2) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const {
        canvas: textCanvas,
        linkRect: computedRect,
        headlineRect: computedHlRect,
      } = paintTypographyTexture(width, height, dpr, {
        eyebrow,
        headline,
        paragraphs,
        signaturePrefix,
        signatureLinkText,
        signatureSuffix,
        backgroundColor,
        gradientColors,
        auroraMode,
        auroraMainColor,
        auroraSecondaryColor,
      });
      setLinkRect(computedRect);
      headlineRect = computedHlRect;
      texRatio = width / Math.max(1, height);
      if (!textTexture) {
        const created = gl.createTexture();
        if (!created) return;
        textTexture = created;
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textTexture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        textCanvas
      );
      setWebglReady(true);
    }

    function resizeCanvas() {
      if (!container || !canvas) return false;
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width < 2 || height < 2) return false;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(2, Math.round(width * overscanFactor * dpr));
      canvas.height = Math.max(2, Math.round(height * overscanFactor * dpr));
      const cssW = width * overscanFactor;
      const cssH = height * overscanFactor;
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      const ratio = cssW / Math.max(1, cssH);
      const baseResolution = 128 + ((resolution - 1) * (512 - 128)) / 9;
      res.w = Math.max(2, Math.round(baseResolution * ratio));
      res.h = Math.max(2, Math.round(baseResolution));
      return true;
    }

    function initFBOs() {
      destroyFBOs();
      outputColor = createDoubleFBO(res.w, res.h);
      velocity = createDoubleFBO(res.w, res.h);
      divergence = createFBO(res.w, res.h);
      pressure = createDoubleFBO(res.w, res.h);
    }

    function updatePointerPosition(eX: number, eY: number) {
      pointer.moved = true;
      // Slightly gentler distortion sensitivity so ripples stay fluid and legible
      pointer.dx = 3.8 * (eX - pointer.x);
      pointer.dy = 3.8 * (eY - pointer.y);
      pointer.x = eX;
      pointer.y = eY;
    }

    function getPointerUV() {
      const w = Math.max(1, container!.clientWidth);
      const h = Math.max(1, container!.clientHeight);
      const cssW = w * overscanFactor;
      const cssH = h * overscanFactor;
      const dx = 0.5 * (cssW - w);
      const dy = 0.5 * (cssH - h);
      return {
        u: (pointer.x + dx) / cssW,
        v: 1 - (pointer.y + dy) / cssH,
      };
    }

    function rebuildAll() {
      if (disposed) return;
      if (resizeCanvas()) {
        initFBOs();
        if (
          outputColor &&
          gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
        ) {
          uploadTextTexture();
        } else {
          destroyFBOs();
          setWebglReady(false);
        }
      }
    }

    rebuildAll();

    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready
        .then(() => {
          if (!disposed && outputColor) uploadTextTexture();
        })
        .catch(() => undefined);
    }

    const onEnter = () => {
      isHovering = true;
    };
    const onLeave = () => {
      isHovering = false;
      pointer.moved = false;
    };
    const onMove = (e: MouseEvent) => {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (!isHovering) {
        isHovering = true;
        pointer.x = e.clientX - rect.left;
        pointer.y = e.clientY - rect.top;
      }
      updatePointerPosition(e.clientX - rect.left, e.clientY - rect.top);
    };
    const onClick = (e: MouseEvent) => {
      if (!container) return;
      isHovering = true;
      const rect = container.getBoundingClientRect();
      updatePointerPosition(e.clientX - rect.left, e.clientY - rect.top);
    };
    const onTouchStart = (e: TouchEvent) => {
      isHovering = true;
      const t = e.targetTouches[0];
      if (!t || !container) return;
      const rect = container.getBoundingClientRect();
      pointer.x = t.clientX - rect.left;
      pointer.y = t.clientY - rect.top;
    };
    const onTouchMove = (e: TouchEvent) => {
      isHovering = true;
      const t = e.targetTouches[0];
      if (!t || !container) return;
      const rect = container.getBoundingClientRect();
      updatePointerPosition(t.clientX - rect.left, t.clientY - rect.top);
    };
    const onTouchEnd = () => {
      isHovering = false;
      pointer.moved = false;
    };

    let lastW = container.clientWidth;
    let lastH = container.clientHeight;
    const resizeObserver = new ResizeObserver(() => {
      const nw = container.clientWidth;
      const nh = container.clientHeight;
      if (Math.abs(nw - lastW) > 1 || Math.abs(nh - lastH) > 1) {
        lastW = nw;
        lastH = nh;
        rebuildAll();
      }
    });
    resizeObserver.observe(container);

    container.addEventListener("mouseenter", onEnter);
    container.addEventListener("mouseleave", onLeave);
    container.addEventListener("click", onClick);
    container.addEventListener("mousemove", onMove);
    container.addEventListener("touchstart", onTouchStart, { passive: true });
    container.addEventListener("touchend", onTouchEnd, { passive: true });
    container.addEventListener("touchmove", onTouchMove, { passive: true });

    function render() {
      if (disposed) return;
      if (outputColor && velocity && divergence && pressure && textTexture) {
        const dt = 1 / 60;
        const cw = Math.max(1, container!.clientWidth);
        const ch = Math.max(1, container!.clientHeight);

        if (pointer.moved) {
          pointer.moved = false;
          gl.useProgram(splatProgram.program);
          gl.uniform1i(
            splatProgram.uniforms.u_input_texture,
            velocity.read().attach(1)
          );
          gl.uniform1f(splatProgram.uniforms.u_ratio, cw / ch);
          const uv = getPointerUV();
          gl.uniform2f(splatProgram.uniforms.u_point, uv.u, uv.v);
          gl.uniform3f(
            splatProgram.uniforms.u_point_value,
            pointer.dx,
            -pointer.dy,
            0
          );
          const rr = params.cursorRadiusPx / ch;
          gl.uniform1f(splatProgram.uniforms.u_point_size, rr * rr);
          blit(velocity.write());
          velocity.swap();

          gl.uniform1i(
            splatProgram.uniforms.u_input_texture,
            outputColor.read().attach(1)
          );
          gl.uniform3f(
            splatProgram.uniforms.u_point_value,
            params.cursorPower * 0.001,
            0,
            0
          );
          blit(outputColor.write());
          outputColor.swap();
        }

        gl.useProgram(divergenceProgram.program);
        gl.uniform2f(
          divergenceProgram.uniforms.u_texel,
          velocity.texelSizeX,
          velocity.texelSizeY
        );
        gl.uniform1i(
          divergenceProgram.uniforms.u_velocity_texture,
          velocity.read().attach(1)
        );
        blit(divergence);

        gl.useProgram(pressureProgram.program);
        gl.uniform2f(
          pressureProgram.uniforms.u_texel,
          velocity.texelSizeX,
          velocity.texelSizeY
        );
        gl.uniform1i(
          pressureProgram.uniforms.u_divergence_texture,
          divergence.attach(1)
        );
        for (let i = 0; i < 16; i++) {
          gl.uniform1i(
            pressureProgram.uniforms.u_pressure_texture,
            pressure.read().attach(2)
          );
          blit(pressure.write());
          pressure.swap();
        }

        gl.useProgram(gradientSubtractProgram.program);
        gl.uniform2f(
          gradientSubtractProgram.uniforms.u_texel,
          velocity.texelSizeX,
          velocity.texelSizeY
        );
        gl.uniform1i(
          gradientSubtractProgram.uniforms.u_pressure_texture,
          pressure.read().attach(1)
        );
        gl.uniform1i(
          gradientSubtractProgram.uniforms.u_velocity_texture,
          velocity.read().attach(2)
        );
        blit(velocity.write());
        velocity.swap();

        gl.useProgram(advectionProgram.program);
        gl.uniform2f(
          advectionProgram.uniforms.u_texel,
          velocity.texelSizeX,
          velocity.texelSizeY
        );
        gl.uniform2f(
          advectionProgram.uniforms.u_output_textel,
          velocity.texelSizeX,
          velocity.texelSizeY
        );
        gl.uniform1i(
          advectionProgram.uniforms.u_velocity_texture,
          velocity.read().attach(1)
        );
        gl.uniform1i(
          advectionProgram.uniforms.u_input_texture,
          velocity.read().attach(1)
        );
        gl.uniform1f(advectionProgram.uniforms.u_dt, dt);
        gl.uniform1f(advectionProgram.uniforms.u_dissipation, 0.97);
        blit(velocity.write());
        velocity.swap();

        gl.useProgram(advectionProgram.program);
        gl.uniform2f(
          advectionProgram.uniforms.u_output_textel,
          outputColor.texelSizeX,
          outputColor.texelSizeY
        );
        gl.uniform1i(
          advectionProgram.uniforms.u_input_texture,
          outputColor.read().attach(2)
        );
        gl.uniform1f(advectionProgram.uniforms.u_dt, 8 * dt);
        gl.uniform1f(advectionProgram.uniforms.u_dissipation, 0.98);
        blit(outputColor.write());
        outputColor.swap();

        gl.useProgram(displayProgram.program);
        gl.uniform1i(
          displayProgram.uniforms.u_velocity_texture,
          velocity.read().attach(2)
        );
        gl.uniform1f(displayProgram.uniforms.u_ratio, cw / ch);
        gl.uniform1f(displayProgram.uniforms.u_img_ratio, texRatio);
        gl.uniform1f(
          displayProgram.uniforms.u_disturb_power,
          params.distortionPower
        );
        gl.uniform1i(
          displayProgram.uniforms.u_output_texture,
          outputColor.read().attach(1)
        );
        gl.uniform1f(displayProgram.uniforms.u_canvas_scale, 1);
        gl.uniform1f(displayProgram.uniforms.u_inner_scale, innerScale);
        if (auroraMode) {
          let targetU: number;
          let targetV: number;
          let targetHot: number;
          if (isHovering) {
            const puv = getPointerUV();
            targetU = puv.u;
            targetV = puv.v;
            targetHot = 1.0;
          } else {
            const cycleMs = 6000 / safeSpeed;
            const raw = ((performance.now() - auroraStartTime) % (cycleMs * 2)) / cycleMs;
            const t = raw <= 1 ? raw : 2 - raw;
            const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
            const gx =
              eased < 0.5
                ? 0.16 + (0.56 - 0.16) * (eased * 2)
                : 0.56 + (0.86 - 0.56) * ((eased - 0.5) * 2);
            const gy =
              eased < 0.5
                ? 0.30 + (0.56 - 0.30) * (eased * 2)
                : 0.56 + (0.28 - 0.56) * ((eased - 0.5) * 2);
            targetU = (gx - 0.5) / overscanFactor + 0.5;
            targetV = 1.0 - ((gy - 0.5) / overscanFactor + 0.5);
            targetHot = 0.72;
          }
          const lerpRate = isHovering ? 0.22 : 0.08;
          auroraState.u += (targetU - auroraState.u) * lerpRate;
          auroraState.v += (targetV - auroraState.v) * lerpRate;
          auroraState.hot += (targetHot - auroraState.hot) * 0.08;
        }
        gl.uniform1f(
          displayProgram.uniforms.u_aurora_enabled,
          auroraMode ? 1.0 : 0.0
        );
        gl.uniform2f(
          displayProgram.uniforms.u_aurora_uv,
          auroraState.u,
          auroraState.v
        );
        gl.uniform1f(displayProgram.uniforms.u_aurora_hot, auroraState.hot);
        gl.uniform3f(
          displayProgram.uniforms.u_aurora_c1,
          auroraC1[0],
          auroraC1[1],
          auroraC1[2]
        );
        gl.uniform3f(
          displayProgram.uniforms.u_aurora_c2,
          auroraC2[0],
          auroraC2[1],
          auroraC2[2]
        );
        gl.uniform3f(
          displayProgram.uniforms.u_aurora_bg,
          auroraBg[0],
          auroraBg[1],
          auroraBg[2]
        );
        gl.uniform4f(
          displayProgram.uniforms.u_headline_rect,
          headlineRect.x0,
          headlineRect.y0,
          headlineRect.x1,
          headlineRect.y1
        );
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, textTexture);
        gl.uniform1i(displayProgram.uniforms.u_text_texture, 0);
        blit(null);
      }

      rafRef.current = requestAnimationFrame(render);
    }

    rafRef.current = requestAnimationFrame(render);

    return () => {
      disposed = true;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      container.removeEventListener("mouseenter", onEnter);
      container.removeEventListener("mouseleave", onLeave);
      container.removeEventListener("click", onClick);
      container.removeEventListener("mousemove", onMove);
      container.removeEventListener("touchstart", onTouchStart);
      container.removeEventListener("touchend", onTouchEnd);
      container.removeEventListener("touchmove", onTouchMove);
      resizeObserver.disconnect();
      destroyFBOs();
      if (textTexture) gl.deleteTexture(textTexture);
      if (vbo) gl.deleteBuffer(vbo);
      if (ebo) gl.deleteBuffer(ebo);
      programs.forEach((p) => {
        gl.deleteShader(p.vs);
        gl.deleteShader(p.fs);
        gl.deleteProgram(p.program);
      });
    };
  }, [
    eyebrow,
    headline,
    paragraphs,
    signaturePrefix,
    signatureLinkText,
    signatureSuffix,
    resolution,
    cursorSize,
    intensity,
    backgroundColor,
    gradientColors?.[0],
    gradientColors?.[1],
    auroraMode,
    auroraMainColor,
    auroraSecondaryColor,
    speed,
    reducedMotion,
  ]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden select-none ${className}`}
      style={{
        background: gradientColors
          ? `linear-gradient(145deg, ${gradientColors[0]}, ${gradientColors[1]})`
          : backgroundColor,
      }}
    >
      {/* Crisp DOM text fallback (visible before WebGL init or on reduced motion) + accessible content */}
      <div
        className={`absolute inset-0 flex flex-col justify-center px-[22px] sm:px-[34px] py-6 sm:py-7 transition-opacity duration-200 ${
          webglReady ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
        style={
          auroraMode
            ? {
                background: `radial-gradient(circle at 36% 38%, color-mix(in srgb, ${auroraMainColor} 28%, transparent), color-mix(in srgb, ${auroraSecondaryColor} 10%, transparent) 42%, transparent 68%), ${backgroundColor}`,
              }
            : undefined
        }
      >
        <p
          className={`flex items-center gap-2 text-[10.5px] sm:text-[11.5px] font-semibold uppercase tracking-[0.17em] mb-3 ${
            auroraMode ? "text-white/78" : "text-white/52"
          }`}
        >
          {auroraMode && (
            <span
              aria-hidden="true"
              style={{
                background: auroraSecondaryColor,
                boxShadow: `0 0 8px ${auroraSecondaryColor}`,
              }}
              className="w-2 h-2 rounded-full shrink-0"
            />
          )}
          <span>{eyebrow}</span>
        </p>
        <h2
          id="sorry-popup-title"
          className="font-display text-[28px] sm:text-[41px] font-bold tracking-tight leading-[1.1] mb-4 pr-10"
          style={
            auroraMode
              ? {
                  backgroundImage: `linear-gradient(100deg, #fff 4%, ${auroraSecondaryColor} 34%, ${auroraMainColor} 66%, #ec4899 96%)`,
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  color: "transparent",
                }
              : { color: "#FFFFFF" }
          }
        >
          {headline}
        </h2>
        <div className="space-y-3 text-[14px] sm:text-[16.5px] leading-[1.48] text-[#F4F3EF]/78">
          {paragraphs.map((p, idx) => {
            const segs = splitWithHighlight(p.text, p.highlight);
            return (
              <p key={idx}>
                {segs.map((s, si) =>
                  s.bold ? (
                    <strong key={si} className="font-semibold text-white">
                      {s.text}
                    </strong>
                  ) : (
                    <React.Fragment key={si}>{s.text}</React.Fragment>
                  )
                )}
              </p>
            );
          })}
        </div>
        <p className="mt-4.5 text-[12.5px] sm:text-[14px] font-medium text-white/54">
          {signaturePrefix}
          {onSignatureClick ? (
            <button
              type="button"
              onClick={onSignatureClick}
              className="font-semibold text-white underline underline-offset-4 decoration-white/85 hover:decoration-white cursor-pointer"
            >
              {signatureLinkText}
            </button>
          ) : (
            <span className="font-semibold text-white underline underline-offset-4 decoration-white/85">
              {signatureLinkText}
            </span>
          )}
          {signatureSuffix}
        </p>
      </div>

      {/* Live WebGL Liquid-Distorted Typography */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`absolute -top-[10%] -left-[10%] w-[120%] h-[120%] block transition-opacity duration-200 ${
          webglReady ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Exact clickable hotspot overlay over the underlined "Gaurav Singh" drawn on canvas */}
      {webglReady && onSignatureClick && linkRect && (
        <button
          type="button"
          onClick={onSignatureClick}
          aria-label={`Open Developer & Creator section for ${signatureLinkText}`}
          title={`View ${signatureLinkText} — Developer & Creator`}
          style={{
            left: `${linkRect.left}px`,
            top: `${linkRect.top}px`,
            width: `${linkRect.width}px`,
            height: `${linkRect.height}px`,
          }}
          className="absolute z-20 cursor-pointer rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/70"
        />
      )}
    </div>
  );
}
