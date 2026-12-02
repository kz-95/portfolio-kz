/* gl.js - tiny WebGL 1 helpers for the full-panel shaders and the ZEN field.
   Replaces three.js, which was only used to draw two full-screen quads. */

/* "#2b3ff2", "#fff" or "rgb(1, 2, 3)" -> [r, g, b] in 0..1 */
export function parseColor(value, fallback = [0, 0, 0]) {
  const v = (value || '').trim();
  let m = v.match(/^#([0-9a-f]{3})$/i);
  if (m) return [...m[1]].map((c) => parseInt(c + c, 16) / 255);
  m = v.match(/^#([0-9a-f]{6})$/i);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  m = v.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (m) return [m[1], m[2], m[3]].map((n) => Number(n) / 255);
  return fallback;
}

/* sRGB -> linear. The hero arch was tuned under three.js, which linearised
   colour uniforms and wrote them out unconverted; this keeps its exact look. */
export function toLinear(rgb) {
  return rgb.map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
}

/* Theme tokens from the CSS custom properties on <body>. */
export function themeColors() {
  const cs = getComputedStyle(document.body);
  const pick = (name, fb) => parseColor(cs.getPropertyValue(name), fb);
  return {
    accent: pick('--accent', [0.17, 0.25, 0.95]),
    accentLite: pick('--accent-lite', [0.49, 0.54, 1]),
    bg: pick('--paper', [0.95, 0.95, 0.93]),
    text: pick('--ink', [0.08, 0.09, 0.11]),
  };
}

export function createContext(canvas, attrs = {}) {
  const opts = { alpha: false, antialias: false, depth: false, stencil: false,
    premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'low-power', ...attrs };
  try {
    return canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
  } catch (_) {
    return null;
  }
}

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error('shader compile failed: ' + log);
  }
  return sh;
}

/* Program with cached uniform setters: prog.set('uTime', 1.0) / ('uColor', [r,g,b]). */
export function createProgram(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error('program link failed: ' + gl.getProgramInfoLog(p));
  }
  const locs = new Map();
  const loc = (name) => {
    if (!locs.has(name)) locs.set(name, gl.getUniformLocation(p, name));
    return locs.get(name);
  };
  return {
    handle: p,
    use() { gl.useProgram(p); },
    attrib: (name) => gl.getAttribLocation(p, name),
    set(name, v) {
      const l = loc(name);
      if (l === null) return;
      if (typeof v === 'number') gl.uniform1f(l, v);
      else if (v.length === 2) gl.uniform2fv(l, v);
      else if (v.length === 3) gl.uniform3fv(l, v);
      else if (v.length === 4) gl.uniform4fv(l, v);
    },
    setInt(name, v) { const l = loc(name); if (l !== null) gl.uniform1i(l, v); },
  };
}

/* Vertex shader shared by full-panel effects: vUv in 0..1. */
export const QUAD_VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

export function createQuad(gl) {
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  return {
    draw(prog) {
      const a = prog.attrib('aPos');
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disableVertexAttribArray(a);
    },
  };
}

/* Size the drawing buffer to the element at a capped pixel ratio.
   Returns true when the size changed. */
export function fitCanvas(gl, canvas, el, maxDpr) {
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const w = Math.max(1, Math.round(el.clientWidth * dpr));
  const h = Math.max(1, Math.round(el.clientHeight * dpr));
  if (canvas.width === w && canvas.height === h) return false;
  canvas.width = w;
  canvas.height = h;
  gl.viewport(0, 0, w, h);
  return true;
}

/* Flags when `el` changes size, so draw loops re-measure only then instead of
   reading layout every frame. take() returns true once per change (and first call). */
export function sizeWatcher(el) {
  let dirty = true;
  if ('ResizeObserver' in window) new ResizeObserver(() => { dirty = true; }).observe(el);
  else window.addEventListener('resize', () => { dirty = true; });
  return { take() { const d = dirty; dirty = false; return d; } };
}

/* Animation loop that only runs while `el` is on screen and the tab is visible.
   frame(timeSeconds, dtSeconds) is called once per drawn frame; fps caps the rate. */
export function visibleLoop(el, frame, { fps = 60 } = {}) {
  let raf = 0, onScreen = false, last = 0, elapsed = 0, prev = 0, stopped = false;
  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    if (now - last < 1000 / fps - 2) return;
    const dt = prev ? Math.min((now - prev) / 1000, 0.1) : 0;
    prev = now;
    last = now;
    elapsed += dt;
    frame(elapsed, dt);
  };
  const sync = () => {
    const run = !stopped && onScreen && document.visibilityState === 'visible';
    if (run && !raf) { prev = 0; raf = requestAnimationFrame(tick); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }, { threshold: 0 }).observe(el);
  document.addEventListener('visibilitychange', sync);
  return {
    setFps(n) { fps = n; },
    stop() { stopped = true; sync(); },
    get running() { return !!raf; },
  };
}
