import React, {
  CSSProperties,
  ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

export interface CardQuoteShineProps {
  /** Main glow color (--c1). Default: "#ec4899" */
  mainColor?: string;
  /** Secondary glow color (--c2). Default: "#f97316" */
  secondaryColor?: string;
  /** Base font size in px (--s, 12 to 24). Default: 16 */
  size?: number;
  /** Animation speed multiplier (--k, 0.5 to 2). Default: 1 */
  speed?: number;
  /** Quote / message text */
  text?: string;
  /** Optional id applied to the quote text for aria-labelledby */
  textId?: string;
  /** Optional accessible rating label */
  ratingLabel?: string;
  /** Optional initials inside the gradient avatar circle */
  avatarInitials?: string;
  /** Author display name */
  authorName?: string;
  /** Author subtitle / role */
  authorRole?: string;
  /** Optional click handler on author name */
  onAuthorClick?: () => void;
  /** Show the 5-star rating row. Default: true */
  showStars?: boolean;
  /** Enable the gradient shine sweep across the quote text. Default: true */
  enableTextGlow?: boolean;
  /** Enables Originkit-style WebGL fluid liquid distortion on the quote text */
  enableLiquidDistortion?: boolean;
  /** Fluid simulation resolution (1 to 10). Default: 8 */
  distortionResolution?: number;
  /** Cursor ripple radius in px. Default: 50 */
  distortionCursorSize?: number;
  /** Balanced distortion intensity (1 to 100). Default: 35 */
  distortionIntensity?: number;
  /** Respect reduced motion preference */
  reducedMotion?: boolean;
  /** Optional top-right control slot (e.g., modal close button) */
  topRightSlot?: ReactNode;
  /** Optional bottom actions slot (e.g., Read More / Close buttons) */
  footerSlot?: ReactNode;
  /** Start in lit state (e.g., after modal opens or reduced motion) */
  initialLit?: boolean;
  className?: string;
}

const STAR_PATH =
  "M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z";

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif';

interface LiquidQuoteTextProps {
  text: string;
  textId?: string;
  fontSizePx: number;
  resolution: number;
  cursorSize: number;
  intensity: number;
  enableTextGlow: boolean;
  reducedMotion: boolean;
  eventTargetRef: React.RefObject<HTMLElement | null>;
}

const VERT_SHADER = `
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
  vec4 value = bilerp(u_input_texture, coord, u_output_textel);
  gl_FragColor = u_dissipation * value;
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
  float p = (L + R + B + T - div) * .25;
  gl_FragColor = vec4(p, 0., 0., 1.);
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
  vec2 velocity = texture2D(u_velocity_texture, vUv).xy;
  velocity.xy -= vec2(R - L, T - B);
  gl_FragColor = vec4(velocity, 0., 1.);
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

vec2 get_frame_uv() {
  vec2 uv = vUv - 0.5;
  uv *= u_canvas_scale;
  uv /= u_inner_scale;
  return uv + 0.5;
}

float get_img_frame_alpha(vec2 uv, float img_frame_width) {
  float a = smoothstep(0., img_frame_width, uv.x) * smoothstep(1., 1. - img_frame_width, uv.x);
  a *= smoothstep(0., img_frame_width, uv.y) * smoothstep(1., 1. - img_frame_width, uv.y);
  return a;
}

vec4 sample_text_smooth(vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    return vec4(0.0);
  }
  return texture2D(u_text_texture, vec2(uv.x, 1.0 - uv.y));
}

void main () {
  float offset = texture2D(u_output_texture, vUv).r;
  vec2 velocity = texture2D(u_velocity_texture, vUv).xy;
  float mag = length(velocity);
  vec2 dir = mag > 0.0001 ? velocity / mag : vec2(0.0);

  vec2 img_uv = get_img_uv();
  img_uv -= 2.0 * u_disturb_power * dir * offset;

  vec2 frame_uv = get_frame_uv();
  frame_uv -= u_disturb_power * dir * offset;

  vec4 tex = sample_text_smooth(img_uv);
  float opacity = get_img_frame_alpha(frame_uv, .002);
  gl_FragColor = tex * opacity;
}
`;

function wrapQuoteLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${line} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      lines.push(line);
      line = words[i];
    }
  }
  lines.push(line);
  return lines;
}

const LiquidQuoteText: React.FC<LiquidQuoteTextProps> = ({
  text,
  textId,
  fontSizePx,
  resolution,
  cursorSize,
  intensity,
  enableTextGlow,
  reducedMotion,
  eventTargetRef,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [webglReady, setWebglReady] = useState(false);

  useEffect(() => {
    setWebglReady(false);
    if (reducedMotion || enableTextGlow) return;

    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    const host = eventTargetRef.current ?? wrapper;
    if (!canvas || !wrapper || !host) return;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
    });
    if (!gl) return;

    const floatExt = gl.getExtension("OES_texture_float");
    const floatLinear = gl.getExtension("OES_texture_float_linear");
    const halfFloatExt = gl.getExtension("OES_texture_half_float");
    const halfFloatLinear = gl.getExtension("OES_texture_half_float_linear");

    const useFullFloat = Boolean(floatExt);
    const texType = useFullFloat
      ? gl.FLOAT
      : halfFloatExt
      ? halfFloatExt.HALF_FLOAT_OES
      : null;
    if (!texType) return;

    const filterMode =
      (useFullFloat && floatLinear) || (!useFullFloat && halfFloatLinear)
        ? gl.LINEAR
        : gl.NEAREST;

    gl.clearColor(0, 0, 0, 0);

    const safeIntensity = Math.max(5, Math.min(100, Number(intensity) || 35));
    const safeResolution = Math.max(2, Math.min(10, Number(resolution) || 8));
    const safeCursorSize = Math.max(16, Math.min(140, Number(cursorSize) || 50));
    const cp = safeIntensity / 100;
    const params = {
      cursorRadiusPx: safeCursorSize,
      cursorPower: 6 + ((cp - 0.1) * (50 - 6)) / (1 - 0.1),
      distortionPower: cp * 0.92,
    };

    const overscanFactor = 1.24;
    const innerScale = 1 / overscanFactor;

    const pointer = {
      x: 0.5 * wrapper.clientWidth,
      y: 0.5 * wrapper.clientHeight,
      dx: 0,
      dy: 0,
      moved: false,
    };
    const res = { w: 128, h: 64 };
    let imgRatio = 1;
    let rafId: number | null = null;
    let disposed = false;

    const createdPrograms: Array<{
      program: WebGLProgram;
      vs: WebGLShader;
      fs: WebGLShader;
      uniforms: Record<string, WebGLUniformLocation | null>;
    }> = [];

    function createShader(source: string, type: number) {
      const shader = gl!.createShader(type);
      if (!shader) throw new Error("Shader allocation failed");
      gl!.shaderSource(shader, source);
      gl!.compileShader(shader);
      if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) {
        const info = gl!.getShaderInfoLog(shader) || "Shader compile error";
        gl!.deleteShader(shader);
        throw new Error(info);
      }
      return shader;
    }

    function createProgram(vsSource: string, fsSource: string) {
      const program = gl!.createProgram();
      if (!program) throw new Error("Program allocation failed");
      const vs = createShader(vsSource, gl!.VERTEX_SHADER);
      const fs = createShader(fsSource, gl!.FRAGMENT_SHADER);
      gl!.attachShader(program, vs);
      gl!.attachShader(program, fs);
      gl!.bindAttribLocation(program, 0, "a_position");
      gl!.linkProgram(program);
      if (!gl!.getProgramParameter(program, gl!.LINK_STATUS)) {
        const info = gl!.getProgramInfoLog(program) || "Program link error";
        gl!.deleteShader(vs);
        gl!.deleteShader(fs);
        gl!.deleteProgram(program);
        throw new Error(info);
      }
      const uniforms: Record<string, WebGLUniformLocation | null> = {};
      const count = gl!.getProgramParameter(program, gl!.ACTIVE_UNIFORMS);
      for (let i = 0; i < count; i++) {
        const active = gl!.getActiveUniform(program, i);
        if (!active) continue;
        uniforms[active.name] = gl!.getUniformLocation(program, active.name);
      }
      const entry = { program, vs, fs, uniforms };
      createdPrograms.push(entry);
      return entry;
    }

    // Shared quad buffers (created once, never leaked per frame)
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

    interface FboObj {
      fbo: WebGLFramebuffer;
      texture: WebGLTexture;
      width: number;
      height: number;
      attach(id: number): number;
    }
    interface DoubleFboObj {
      width: number;
      height: number;
      texelSizeX: number;
      texelSizeY: number;
      read: () => FboObj;
      write: () => FboObj;
      swap: () => void;
      dispose: () => void;
    }

    function createFBO(w: number, h: number): FboObj | null {
      const texture = gl!.createTexture();
      const fbo = gl!.createFramebuffer();
      if (!texture || !fbo) return null;

      gl!.activeTexture(gl!.TEXTURE0);
      gl!.bindTexture(gl!.TEXTURE_2D, texture);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, filterMode);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, filterMode);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, w, h, 0, gl!.RGBA, texType!, null);

      gl!.bindFramebuffer(gl!.FRAMEBUFFER, fbo);
      gl!.framebufferTexture2D(
        gl!.FRAMEBUFFER,
        gl!.COLOR_ATTACHMENT0,
        gl!.TEXTURE_2D,
        texture,
        0
      );
      if (gl!.checkFramebufferStatus(gl!.FRAMEBUFFER) !== gl!.FRAMEBUFFER_COMPLETE) {
        gl!.deleteFramebuffer(fbo);
        gl!.deleteTexture(texture);
        return null;
      }
      gl!.viewport(0, 0, w, h);
      gl!.clear(gl!.COLOR_BUFFER_BIT);
      return {
        fbo,
        texture,
        width: w,
        height: h,
        attach(id: number) {
          gl!.activeTexture(gl!.TEXTURE0 + id);
          gl!.bindTexture(gl!.TEXTURE_2D, texture);
          return id;
        },
      };
    }

    function createDoubleFBO(w: number, h: number): DoubleFboObj | null {
      let fbo1 = createFBO(w, h);
      let fbo2 = createFBO(w, h);
      if (!fbo1 || !fbo2) {
        if (fbo1) {
          gl!.deleteFramebuffer(fbo1.fbo);
          gl!.deleteTexture(fbo1.texture);
        }
        if (fbo2) {
          gl!.deleteFramebuffer(fbo2.fbo);
          gl!.deleteTexture(fbo2.texture);
        }
        return null;
      }
      return {
        width: w,
        height: h,
        texelSizeX: 1 / w,
        texelSizeY: 1 / h,
        read: () => fbo1!,
        write: () => fbo2!,
        swap() {
          const tmp = fbo1;
          fbo1 = fbo2;
          fbo2 = tmp;
        },
        dispose() {
          gl!.deleteFramebuffer(fbo1!.fbo);
          gl!.deleteTexture(fbo1!.texture);
          gl!.deleteFramebuffer(fbo2!.fbo);
          gl!.deleteTexture(fbo2!.texture);
        },
      };
    }

    function blit(target: FboObj | null = null) {
      if (target == null) {
        gl!.viewport(0, 0, gl!.drawingBufferWidth, gl!.drawingBufferHeight);
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
      } else {
        gl!.viewport(0, 0, target.width, target.height);
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, target.fbo);
      }
      gl!.drawElements(gl!.TRIANGLES, 6, gl!.UNSIGNED_SHORT, 0);
    }

    let splatProgram: ReturnType<typeof createProgram>;
    let divergenceProgram: ReturnType<typeof createProgram>;
    let pressureProgram: ReturnType<typeof createProgram>;
    let gradientSubtractProgram: ReturnType<typeof createProgram>;
    let advectionProgram: ReturnType<typeof createProgram>;
    let displayProgram: ReturnType<typeof createProgram>;

    try {
      splatProgram = createProgram(VERT_SHADER, FRAG_POINT);
      divergenceProgram = createProgram(VERT_SHADER, FRAG_DIVERGENCE);
      pressureProgram = createProgram(VERT_SHADER, FRAG_PRESSURE);
      gradientSubtractProgram = createProgram(VERT_SHADER, FRAG_GRAD_SUB);
      advectionProgram = createProgram(VERT_SHADER, FRAG_ADVECT);
      displayProgram = createProgram(VERT_SHADER, FRAG_OUTPUT);
    } catch {
      return;
    }

    let outputColor: DoubleFboObj | null = null;
    let velocity: DoubleFboObj | null = null;
    let divergence: FboObj | null = null;
    let pressure: DoubleFboObj | null = null;
    let textTexture: WebGLTexture | null = null;

    function disposeFBOs() {
      outputColor?.dispose();
      velocity?.dispose();
      pressure?.dispose();
      if (divergence) {
        gl!.deleteFramebuffer(divergence.fbo);
        gl!.deleteTexture(divergence.texture);
      }
      outputColor = null;
      velocity = null;
      pressure = null;
      divergence = null;
    }

    function buildTextTexture() {
      const w = Math.max(1, wrapper!.clientWidth);
      const h = Math.max(1, wrapper!.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

      const off = document.createElement("canvas");
      off.width = Math.max(2, Math.round(w * dpr));
      off.height = Math.max(2, Math.round(h * dpr));
      const ctx = off.getContext("2d");
      if (!ctx) return false;

      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const computedSize = fontSizePx * 1.1;
      const lineHeight = computedSize * 1.42;
      ctx.font = `550 ${computedSize}px ${FONT_STACK}`;
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.textBaseline = "top";
      ctx.textAlign = "left";

      const lines = wrapQuoteLines(ctx, text, w);
      const totalH = lines.length * lineHeight;
      const startY = Math.max(0, (h - totalH) / 2);

      lines.forEach((line, i) => {
        ctx.fillText(line, 0, startY + i * lineHeight);
      });

      imgRatio = off.width / Math.max(1, off.height);

      if (textTexture) gl!.deleteTexture(textTexture);
      textTexture = gl!.createTexture();
      if (!textTexture) return false;

      gl!.activeTexture(gl!.TEXTURE0);
      gl!.bindTexture(gl!.TEXTURE_2D, textTexture);
      gl!.pixelStorei(gl!.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
      gl!.texImage2D(
        gl!.TEXTURE_2D,
        0,
        gl!.RGBA,
        gl!.RGBA,
        gl!.UNSIGNED_BYTE,
        off
      );
      return true;
    }

    function resizeAndInit() {
      const width = Math.max(1, wrapper!.clientWidth);
      const height = Math.max(1, wrapper!.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas!.width = Math.max(2, Math.round(width * overscanFactor * dpr));
      canvas!.height = Math.max(2, Math.round(height * overscanFactor * dpr));

      const cssW = width * overscanFactor;
      const cssH = height * overscanFactor;
      const ratio = cssW / Math.max(1, cssH);
      const baseRes = 128 + ((safeResolution - 1) * (320 - 128)) / 9;
      res.w = Math.max(32, Math.round(baseRes * ratio));
      res.h = Math.max(32, Math.round(baseRes));

      disposeFBOs();
      outputColor = createDoubleFBO(res.w, res.h);
      velocity = createDoubleFBO(res.w, res.h);
      divergence = createFBO(res.w, res.h);
      pressure = createDoubleFBO(res.w, res.h);

      if (!outputColor || !velocity || !divergence || !pressure) {
        return false;
      }
      return buildTextTexture();
    }

    if (!resizeAndInit()) {
      disposeFBOs();
      return;
    }

    setWebglReady(true);

    function getPointerUV() {
      const w = Math.max(1, wrapper!.clientWidth);
      const h = Math.max(1, wrapper!.clientHeight);
      const cssW = w * overscanFactor;
      const cssH = h * overscanFactor;
      const dx = 0.5 * (cssW - w);
      const dy = 0.5 * (cssH - h);
      const u = (pointer.x + dx) / cssW;
      const v = 1 - (pointer.y + dy) / cssH;
      return { u, v };
    }

    function updatePointer(clientX: number, clientY: number, isFirst = false) {
      const rect = wrapper!.getBoundingClientRect();
      const nx = clientX - rect.left;
      const ny = clientY - rect.top;
      if (isFirst) {
        pointer.x = nx;
        pointer.y = ny;
        pointer.dx = 0;
        pointer.dy = 0;
        return;
      }
      pointer.dx = Math.max(-130, Math.min(130, 4.4 * (nx - pointer.x)));
      pointer.dy = Math.max(-130, Math.min(130, 4.4 * (ny - pointer.y)));
      pointer.x = nx;
      pointer.y = ny;
      pointer.moved = Math.hypot(pointer.dx, pointer.dy) > 0.15;
    }

    const onPointerEnter = (e: PointerEvent) =>
      updatePointer(e.clientX, e.clientY, true);
    const onPointerMove = (e: PointerEvent) =>
      updatePointer(e.clientX, e.clientY, false);
    const onPointerLeave = () => {
      pointer.moved = false;
    };

    host.addEventListener("pointerenter", onPointerEnter);
    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerleave", onPointerLeave);

    let lastW = wrapper.clientWidth;
    let lastH = wrapper.clientHeight;
    const ro = new ResizeObserver(() => {
      if (disposed || !wrapper) return;
      if (
        Math.abs(wrapper.clientWidth - lastW) > 1 ||
        Math.abs(wrapper.clientHeight - lastH) > 1
      ) {
        lastW = wrapper.clientWidth;
        lastH = wrapper.clientHeight;
        resizeAndInit();
      }
    });
    ro.observe(wrapper);

    function render() {
      if (
        disposed ||
        !outputColor ||
        !velocity ||
        !divergence ||
        !pressure ||
        !textTexture
      ) {
        return;
      }

      const dt = 1 / 60;
      const cw = Math.max(1, wrapper!.clientWidth);
      const ch = Math.max(1, wrapper!.clientHeight);

      if (pointer.moved) {
        pointer.moved = false;
        gl!.useProgram(splatProgram.program);
        gl!.uniform1i(
          splatProgram.uniforms.u_input_texture,
          velocity.read().attach(1)
        );
        gl!.uniform1f(splatProgram.uniforms.u_ratio, cw / ch);
        const uv = getPointerUV();
        gl!.uniform2f(splatProgram.uniforms.u_point, uv.u, uv.v);
        gl!.uniform3f(
          splatProgram.uniforms.u_point_value,
          pointer.dx,
          -pointer.dy,
          0
        );
        const rr = params.cursorRadiusPx / ch;
        gl!.uniform1f(splatProgram.uniforms.u_point_size, rr * rr);
        blit(velocity.write());
        velocity.swap();

        gl!.uniform1i(
          splatProgram.uniforms.u_input_texture,
          outputColor.read().attach(1)
        );
        gl!.uniform3f(
          splatProgram.uniforms.u_point_value,
          params.cursorPower * 0.00145,
          0,
          0
        );
        blit(outputColor.write());
        outputColor.swap();
      }

      gl!.useProgram(divergenceProgram.program);
      gl!.uniform2f(
        divergenceProgram.uniforms.u_texel,
        velocity.texelSizeX,
        velocity.texelSizeY
      );
      gl!.uniform1i(
        divergenceProgram.uniforms.u_velocity_texture,
        velocity.read().attach(1)
      );
      blit(divergence);

      gl!.useProgram(pressureProgram.program);
      gl!.uniform2f(
        pressureProgram.uniforms.u_texel,
        velocity.texelSizeX,
        velocity.texelSizeY
      );
      gl!.uniform1i(
        pressureProgram.uniforms.u_divergence_texture,
        divergence.attach(1)
      );
      for (let i = 0; i < 12; i++) {
        gl!.uniform1i(
          pressureProgram.uniforms.u_pressure_texture,
          pressure.read().attach(2)
        );
        blit(pressure.write());
        pressure.swap();
      }

      gl!.useProgram(gradientSubtractProgram.program);
      gl!.uniform2f(
        gradientSubtractProgram.uniforms.u_texel,
        velocity.texelSizeX,
        velocity.texelSizeY
      );
      gl!.uniform1i(
        gradientSubtractProgram.uniforms.u_pressure_texture,
        pressure.read().attach(1)
      );
      gl!.uniform1i(
        gradientSubtractProgram.uniforms.u_velocity_texture,
        velocity.read().attach(2)
      );
      blit(velocity.write());
      velocity.swap();

      gl!.useProgram(advectionProgram.program);
      gl!.uniform2f(
        advectionProgram.uniforms.u_texel,
        velocity.texelSizeX,
        velocity.texelSizeY
      );
      gl!.uniform2f(
        advectionProgram.uniforms.u_output_textel,
        velocity.texelSizeX,
        velocity.texelSizeY
      );
      gl!.uniform1i(
        advectionProgram.uniforms.u_velocity_texture,
        velocity.read().attach(1)
      );
      gl!.uniform1i(
        advectionProgram.uniforms.u_input_texture,
        velocity.read().attach(1)
      );
      gl!.uniform1f(advectionProgram.uniforms.u_dt, dt);
      gl!.uniform1f(advectionProgram.uniforms.u_dissipation, 0.955);
      blit(velocity.write());
      velocity.swap();

      gl!.useProgram(advectionProgram.program);
      gl!.uniform2f(
        advectionProgram.uniforms.u_output_textel,
        outputColor.texelSizeX,
        outputColor.texelSizeY
      );
      gl!.uniform1i(
        advectionProgram.uniforms.u_input_texture,
        outputColor.read().attach(2)
      );
      gl!.uniform1f(advectionProgram.uniforms.u_dt, 7 * dt);
      gl!.uniform1f(advectionProgram.uniforms.u_dissipation, 0.962);
      blit(outputColor.write());
      outputColor.swap();

      gl!.useProgram(displayProgram.program);
      gl!.uniform1i(
        displayProgram.uniforms.u_velocity_texture,
        velocity.read().attach(2)
      );
      gl!.uniform1f(displayProgram.uniforms.u_ratio, cw / ch);
      gl!.uniform1f(displayProgram.uniforms.u_img_ratio, imgRatio);
      gl!.uniform1f(
        displayProgram.uniforms.u_disturb_power,
        params.distortionPower
      );
      gl!.uniform1i(
        displayProgram.uniforms.u_output_texture,
        outputColor.read().attach(1)
      );
      gl!.uniform1f(displayProgram.uniforms.u_canvas_scale, 1);
      gl!.uniform1f(displayProgram.uniforms.u_inner_scale, innerScale);
      gl!.activeTexture(gl!.TEXTURE0);
      gl!.bindTexture(gl!.TEXTURE_2D, textTexture);
      gl!.uniform1i(displayProgram.uniforms.u_text_texture, 0);

      gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
      gl!.viewport(0, 0, gl!.drawingBufferWidth, gl!.drawingBufferHeight);
      gl!.clear(gl!.COLOR_BUFFER_BIT);
      blit(null);

      rafId = requestAnimationFrame(render);
    }

    rafId = requestAnimationFrame(render);

    return () => {
      disposed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro.disconnect();
      host.removeEventListener("pointerenter", onPointerEnter);
      host.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerleave", onPointerLeave);
      disposeFBOs();
      if (textTexture) gl.deleteTexture(textTexture);
      if (vbo) gl.deleteBuffer(vbo);
      if (ebo) gl.deleteBuffer(ebo);
      createdPrograms.forEach((p) => {
        gl.deleteShader(p.vs);
        gl.deleteShader(p.fs);
        gl.deleteProgram(p.program);
      });
    };
  }, [
    text,
    fontSizePx,
    resolution,
    cursorSize,
    intensity,
    enableTextGlow,
    reducedMotion,
    eventTargetRef,
  ]);

  return (
    <div ref={wrapperRef} className="relative w-full">
      <blockquote className={webglReady ? "opacity-0 select-text" : undefined}>
        <span id={textId}>{text}</span>
      </blockquote>

      {!reducedMotion && !enableTextGlow && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={`pointer-events-none absolute -top-[12%] -left-[12%] w-[124%] h-[124%] block transition-opacity duration-150 ${
            webglReady ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
};

export const CardQuoteShine: React.FC<CardQuoteShineProps> = ({
  mainColor = "#ec4899",
  secondaryColor = "#f97316",
  size = 16,
  speed = 1,
  text = "Montamos el panel en una tarde y el equipo lo usa a diario desde entonces.",
  textId,
  ratingLabel = "5 out of 5 stars",
  avatarInitials = "LM",
  authorName = "Lucía Marín",
  authorRole = "Head of Product",
  onAuthorClick,
  showStars = true,
  enableTextGlow = true,
  enableLiquidDistortion = true,
  distortionResolution = 8,
  distortionCursorSize = 50,
  distortionIntensity = 35,
  reducedMotion = false,
  topRightSlot,
  footerSlot,
  initialLit = false,
  className = "",
}) => {
  const safeSize = Math.max(12, Math.min(24, Number(size) || 16));
  const safeSpeed = Math.max(0.5, Math.min(2, Number(speed) || 1));

  const cardRef = useRef<HTMLElement | null>(null);
  const [isLit, setIsLit] = useState(initialLit || reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setIsLit(true);
    }
  }, [reducedMotion]);

  const handleCardClick = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("button, a")) return;
    setIsLit((prev) => !prev);
  }, []);

  const styleVars = {
    "--c1": mainColor,
    "--c2": secondaryColor,
    "--s": `${safeSize}px`,
    "--k": String(safeSpeed),
  } as CSSProperties;

  return (
    <figure
      ref={cardRef}
      className={`uvr07-qsh relative ${className}`}
      style={styleVars}
      data-lit={isLit ? "true" : undefined}
      data-text-glow={enableTextGlow ? "true" : "false"}
      onClick={handleCardClick}
    >
      {(showStars || topRightSlot) && (
        <div
          className={`flex items-center gap-2 min-h-[28px] ${
            showStars ? "justify-between" : "justify-end"
          }`}
        >
          {showStars && (
            <div className="st" role="img" aria-label={ratingLabel}>
              {[0, 1, 2, 3, 4].map((idx) => (
                <svg
                  key={idx}
                  style={{ "--i": String(idx) } as CSSProperties}
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d={STAR_PATH} fill="currentColor" />
                </svg>
              ))}
            </div>
          )}
          {topRightSlot}
        </div>
      )}

      {enableLiquidDistortion && !enableTextGlow && !reducedMotion ? (
        <LiquidQuoteText
          text={text}
          textId={textId}
          fontSizePx={safeSize}
          resolution={distortionResolution}
          cursorSize={distortionCursorSize}
          intensity={distortionIntensity}
          enableTextGlow={enableTextGlow}
          reducedMotion={reducedMotion}
          eventTargetRef={cardRef}
        />
      ) : (
        <blockquote>
          <span id={textId}>{text}</span>
        </blockquote>
      )}

      <figcaption>
        <span className="av" aria-hidden="true">
          {avatarInitials}
        </span>
        <span className="w">
          {onAuthorClick ? (
            <button
              type="button"
              onClick={onAuthorClick}
              className="text-left p-0 bg-transparent border-0 cursor-pointer hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f97316] rounded"
            >
              <b>{authorName}</b>
            </button>
          ) : (
            <b>{authorName}</b>
          )}
          <span>{authorRole}</span>
        </span>
      </figcaption>

      {footerSlot && (
        <div className="mt-4 pt-3 border-t border-white/10">{footerSlot}</div>
      )}
    </figure>
  );
};

export default CardQuoteShine;
