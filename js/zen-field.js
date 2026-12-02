/* zen-field.js - the about panel: "ZEN" drawn as ASCII code glyphs.

   Every glyph is one particle on a character lattice. Every few seconds the
   field dissolves and re-forms through ZEN -> </> (code) -> cube (3D) ->
   spark (VFX), the path from art to code. The cursor pushes glyphs aside and
   heats them like a game burn effect.

   Cost: one draw call of a few thousand points, motion computed in the
   vertex shader, no simulation passes. The panel background is CSS, the
   canvas is transparent. It only runs while visible, drops to 30 fps when
   idle, and draws one still frame under reduced motion. */

import { createContext, createProgram, fitCanvas, sizeWatcher, themeColors, visibleLoop } from './gl.js?v=27';

const RAMP = '.:-=+*#%@';          /* edge -> core density */
const CODE = '01<>/{};=[]';        /* glyphs inside solid areas and in the dust */
const ATLAS_CHARS = [...new Set((RAMP + CODE).split(''))];
const ATLAS_COLS = 8;
const ATLAS_ROWS = Math.ceil(ATLAS_CHARS.length / ATLAS_COLS);
const ATLAS_CELL = 48;
const SHAPES = ['ZEN', 'CODE', '3D', 'VFX'];
const HOLD = 5.2;                   /* seconds a shape rests */
const MORPH = 1.7;                  /* seconds a dissolve takes */

/* small seeded PRNG so the layout is the same on every visit */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function waitFonts() {
  if (!document.fonts?.load) return Promise.resolve();
  const loads = Promise.all([
    document.fonts.load('700 40px "Space Mono"'),
    document.fonts.load('640 120px "Fraunces"'),
  ]).catch(() => {});
  return Promise.race([loads, new Promise((r) => setTimeout(r, 1500))]);
}

function buildAtlas() {
  const c = document.createElement('canvas');
  c.width = ATLAS_COLS * ATLAS_CELL;
  c.height = ATLAS_ROWS * ATLAS_CELL;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(ATLAS_CELL * 0.74)}px "Space Mono", ui-monospace, monospace`;
  ATLAS_CHARS.forEach((ch, i) => {
    const x = (i % ATLAS_COLS + 0.5) * ATLAS_CELL;
    const y = (Math.floor(i / ATLAS_COLS) + 0.52) * ATLAS_CELL;
    ctx.fillText(ch, x, y);
  });
  return c;
}

/* Draw one shape into a W x H canvas (white on transparent). */
function drawShape(ctx, name, W, H) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const cx = W / 2;

  if (name === 'ZEN') {
    let size = H * 0.5;
    ctx.font = `640 ${size}px "Fraunces", Georgia, serif`;
    size *= Math.min(1, (W * 0.84) / ctx.measureText('ZEN').width);
    ctx.font = `640 ${size}px "Fraunces", Georgia, serif`;
    /* Fraunces hairlines are thinner than a glyph cell; a stroke keeps the
       Z and E crossbars on the lattice */
    ctx.lineWidth = size * 0.07;
    ctx.lineJoin = 'round';
    const base = H * 0.46 + size * 0.34;
    ctx.fillText('ZEN', cx, base);
    ctx.strokeText('ZEN', cx, base);
  } else if (name === 'CODE') {
    let size = W * 0.5;
    ctx.font = `700 ${size}px "Space Mono", ui-monospace, monospace`;
    const w = ctx.measureText('</>').width;
    size *= Math.min(1, (W * 0.88) / w);
    ctx.font = `700 ${size}px "Space Mono", ui-monospace, monospace`;
    ctx.fillText('</>', cx, H * 0.5 + size * 0.34);
  } else if (name === '3D') {
    /* isometric cube: face brightness becomes glyph density, so it reads as shaded */
    const s = Math.min(W * 0.34, H * 0.26);
    const cy = H * 0.5;
    const dx = s * Math.cos(Math.PI / 6), dy = s * 0.5;
    const top = [[cx, cy - s], [cx + dx, cy - s + dy], [cx, cy], [cx - dx, cy - s + dy]];
    const left = [[cx - dx, cy - s + dy], [cx, cy], [cx, cy + s], [cx - dx, cy + dy]];
    const right = [[cx, cy], [cx + dx, cy - s + dy], [cx + dx, cy + dy], [cx, cy + s]];
    const face = (pts, a) => {
      ctx.globalAlpha = a;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
    };
    face(top, 1);
    face(left, 0.62);
    face(right, 0.36);
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(2, s * 0.05);
    ctx.lineJoin = 'round';
    [top, left, right].forEach((pts) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.stroke();
    });
  } else if (name === 'VFX') {
    /* four-point spark with a glow falloff, plus two small sparkles */
    const star = (x, y, r, inner) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const rr = i % 2 ? r * inner : r;
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };
    const r = Math.min(W * 0.42, H * 0.3);
    const cy = H * 0.5;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.05);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0.3)');
    ctx.fillStyle = g;
    star(cx, cy, r, 0.2);
    ctx.fillStyle = '#fff';
    star(cx + r * 0.78, cy - r * 0.78, r * 0.2, 0.28);
    star(cx - r * 0.72, cy + r * 0.86, r * 0.14, 0.3);
  }
}

/* Sample a shape onto the glyph lattice: cells with enough coverage become targets. */
function sampleShape(name, cols, rows, rand) {
  const S = 6;                       /* supersampling per cell */
  const c = document.createElement('canvas');
  c.width = cols * S;
  c.height = rows * S;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  drawShape(ctx, name, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  const out = [];
  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++) {
      let sum = 0;
      for (let y = 0; y < S; y++) {
        const row = (r * S + y) * c.width;
        for (let x = 0; x < S; x++) sum += data[(row + q * S + x) * 4 + 3];
      }
      const cov = sum / (S * S * 255);
      if (cov < 0.2) continue;
      let ch;
      if (cov > 0.82 && rand() < 0.55) ch = CODE[Math.floor(rand() * CODE.length)];
      else ch = RAMP[Math.min(RAMP.length - 1, Math.floor(cov * RAMP.length))];
      out.push({ x: (q + 0.5) / cols, y: (r + 0.5) / rows, g: ATLAS_CHARS.indexOf(ch), a: 0.6 + 0.4 * cov });
    }
  }
  /* shuffle so glyphs fly to unrelated places during a dissolve */
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* Kept conservative for mobile GPUs: explicit precision, varyings declared with
   the same precision in both stages, and no inout parameters. */
const VS = /* glsl */ `
precision highp float;
attribute vec4 aS01;
attribute vec4 aS23;
attribute vec4 aG;
attribute vec4 aA;
attribute vec4 aR;
uniform vec4 uFrom;
uniform vec4 uTo;
uniform float uMorph;
uniform float uTime;
uniform vec2 uRes;
uniform float uPt;
uniform float uRadius;
uniform vec2 uM0;
uniform vec2 uM1;
uniform vec2 uM2;
uniform float uMStr;
varying mediump float vGlyph;
varying mediump float vHeat;
varying mediump float vAlpha;

vec2 pick(vec4 w) { return aS01.xy * w.x + aS01.zw * w.y + aS23.xy * w.z + aS23.zw * w.w; }

/* xy: how far the cursor pushes this glyph, z: how much it heats it */
vec3 push(vec2 px, vec2 m, float w) {
  vec2 d = px - m * uRes;
  float dist = length(d);
  float f = (1.0 - smoothstep(0.0, uRadius, dist)) * w * uMStr;
  return vec3(d / max(dist, 1.0) * f * uRadius * 0.5, f);
}

void main() {
  vec2 a = pick(uFrom);
  vec2 b = pick(uTo);
  /* the dissolve sweeps left to right with some jitter */
  float delay = clamp(a.x * 0.6 + aR.y * 0.4, 0.0, 1.0) * 0.45;
  float t = clamp((uMorph - delay) / 0.55, 0.0, 1.0);
  float e = t * t * (3.0 - 2.0 * t);
  float burst = sin(3.14159 * t);
  float ang = aR.z * 6.28318;
  vec2 p = mix(a, b, e) + vec2(cos(ang), sin(ang)) * burst * (0.05 + 0.12 * aR.w);
  p += vec2(sin(uTime * 0.9 + aR.x * 6.28), cos(uTime * 0.7 + aR.x * 4.7)) * 0.0016;

  vec2 px = p * uRes;
  vec3 k0 = push(px, uM0, 1.0);
  vec3 k1 = push(px, uM1, 0.6);
  vec3 k2 = push(px, uM2, 0.35);
  px += k0.xy + k1.xy + k2.xy;
  float heat = burst * 0.9 + k0.z + k1.z + k2.z;

  gl_Position = vec4(px / uRes * 2.0 - 1.0, 0.0, 1.0);
  gl_Position.y = -gl_Position.y;
  vGlyph = t < 0.5 ? dot(aG, uFrom) : dot(aG, uTo);
  vAlpha = mix(dot(aA, uFrom), dot(aA, uTo), e);
  vHeat = heat;
  gl_PointSize = uPt * (0.92 + 0.2 * aR.w) * (1.0 + 0.4 * clamp(heat, 0.0, 1.0));
}`;

const FS = /* glsl */ `
precision mediump float;
uniform sampler2D uAtlas;
uniform vec2 uGrid;
uniform vec3 uBase;
uniform vec3 uHot;
uniform vec3 uCore;
varying mediump float vGlyph;
varying mediump float vHeat;
varying mediump float vAlpha;
void main() {
  float gi = floor(vGlyph + 0.5);
  vec2 cell = vec2(mod(gi, uGrid.x), floor(gi / uGrid.x));
  float g = texture2D(uAtlas, (cell + gl_PointCoord) / uGrid).a;
  if (g < 0.03) discard;
  vec3 col = mix(uBase, uHot, smoothstep(0.05, 0.55, vHeat));
  col = mix(col, uCore, smoothstep(0.75, 1.3, vHeat));
  float a = g * clamp(vAlpha + vHeat * 0.5, 0.0, 1.0);
  gl_FragColor = vec4(col * a, a);
}`;

export function mountZenField(panel, canvas, { prefersReduced, isTouch }) {
  const lowEnd = navigator.connection?.saveData || (navigator.hardwareConcurrency || 8) <= 4;
  const maxParticles = lowEnd ? 1800 : isTouch ? 3200 : 6000;
  const steps = [...panel.querySelectorAll('.zen-steps li')];
  const setStep = (i) => steps.forEach((li, k) => li.classList.toggle('is-on', k === i));
  const debug = /[?&]debug\b/.test(location.search);

  /* Record how the panel is drawn. With ?debug in the address, the reason also
     shows under the panel, so a phone without devtools can report it. */
  const report = (mode, detail = '') => {
    panel.dataset.zen = detail ? `${mode}:${detail}` : mode;
    if (!debug) return;
    let el = panel.parentElement.querySelector('.zen-debug');
    if (!el) {
      el = document.createElement('p');
      el.className = 'zen-debug mono';
      panel.after(el);
    }
    el.textContent = `zen: ${panel.dataset.zen}`.slice(0, 240);
  };

  /* Any failure lands here. A canvas that already has a WebGL context cannot
     give out a 2D one, so the fallback always draws on a fresh canvas. */
  let fellBack = false;
  const fallback = (reason, err) => {
    if (fellBack) return;
    fellBack = true;
    if (err) console.warn('[zen-field]', reason, err);
    const fresh = document.createElement('canvas');
    fresh.className = canvas.className;
    canvas.replaceWith(fresh);
    setStep(0);
    report('fallback', reason + (err ? ` (${String(err.message || err).replace(/\s+/g, ' ').trim()})` : ''));
    drawFallback(panel, fresh);
    if (prefersReduced || !('ResizeObserver' in window)) return;
    let w = panel.clientWidth;
    new ResizeObserver(() => {
      if (panel.clientWidth === w) return;
      w = panel.clientWidth;
      drawFallback(panel, fresh);
    }).observe(panel);
  };

  return waitFonts().then(() => {
    const gl = createContext(canvas, { alpha: true });
    if (!gl) return fallback('no-webgl');
    try {
      startWebGL(gl);
    } catch (err) {
      fallback('setup-failed', err);
    }
  });

  function startWebGL(gl) {
    let prog, tex, buf, attribs;
    const STRIDE = 20; /* floats per particle: 5 x vec4 */
    let count = 0, cellCss = 9, data = null, lost = false;

    /* GPU objects; rebuilt from the same data after a lost context returns */
    function initGL() {
      prog = createProgram(gl, VS, FS);
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buildAtlas());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      buf = gl.createBuffer();
      attribs = ['aS01', 'aS23', 'aG', 'aA', 'aR'].map((n) => prog.attrib(n));
      if (data) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      }
    }
    initGL();

    function build() {
      const w = panel.clientWidth, h = panel.clientHeight;
      if (!w || !h) return;
      cellCss = Math.max(7, Math.min(11, Math.round(w / 46)));
      const cols = Math.round(w / cellCss), rows = Math.round(h / cellCss);
      const rand = rng(9157);
      const shapes = SHAPES.map((n) => sampleShape(n, cols, rows, rand));
      const real = Math.max(...shapes.map((s) => s.length));
      /* nothing sampled means canvas readback is blocked or blanked */
      if (!real) throw new Error('blank-sampling');
      count = Math.min(maxParticles, Math.round(real * 1.3));
      const arr = new Float32Array(count * STRIDE);
      const dust = () => ({
        x: (Math.floor(rand() * cols) + 0.5) / cols,
        y: (Math.floor(rand() * rows) + 0.5) / rows,
        g: ATLAS_CHARS.indexOf(CODE[Math.floor(rand() * CODE.length)]),
        a: 0.06 + rand() * 0.1,
      });
      for (let i = 0; i < count; i++) {
        const t = shapes.map((s) => s[i] || dust());
        const o = i * STRIDE;
        arr.set([t[0].x, t[0].y, t[1].x, t[1].y, t[2].x, t[2].y, t[3].x, t[3].y], o);
        arr.set([t[0].g, t[1].g, t[2].g, t[3].g], o + 8);
        arr.set([t[0].a, t[1].a, t[2].a, t[3].a], o + 12);
        arr.set([rand(), rand(), rand(), rand()], o + 16);
      }
      data = arr;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    }

    function bindAttribs() {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      attribs.forEach((loc, k) => {
        if (loc < 0) return;
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, STRIDE * 4, k * 16);
      });
    }

    let colors = themeColors();
    window.addEventListener('themechange', () => { colors = themeColors(); if (prefersReduced) safeDraw(0); });

    /* morph state: hold on `cur`, then dissolve to the next shape */
    let cur = 0, next = 0, phaseT = 0, morphing = false, pendingSkip = false;
    const oneHot = (i) => [0, 1, 2, 3].map((k) => (k === i ? 1 : 0));

    /* cursor trail in panel coords (0..1, y down) */
    const trail = [[0.5, -1], [0.5, -1], [0.5, -1]];
    const target = [0.5, -1];
    let strength = 0, lastMove = -10, now = 0;
    const toPanel = (e) => {
      const r = panel.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    };
    const onMove = (e) => {
      const [x, y] = toPanel(e);
      target[0] = x; target[1] = y;
      if (trail[0][1] < 0) trail.forEach((p) => { p[0] = x; p[1] = y; });
      lastMove = now;
    };
    if (!prefersReduced) {
      panel.addEventListener('pointermove', onMove, { passive: true });
      panel.addEventListener('pointerdown', (e) => { onMove(e); lastMove = now + 0.4; }, { passive: true });
      panel.addEventListener('click', () => { if (!morphing) pendingSkip = true; });
    }

    const size = sizeWatcher(panel);
    function draw(t) {
      /* re-measure only when the panel's box changes; rebuild the lattice only
         when the drawing buffer size actually changed */
      if (size.take() && (fitCanvas(gl, canvas, panel, 2) || !count)) build();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!count) return;
      const dpr = canvas.width / Math.max(1, panel.clientWidth);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      prog.use();
      bindAttribs();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      prog.setInt('uAtlas', 0);
      prog.set('uGrid', [ATLAS_COLS, ATLAS_ROWS]);
      prog.set('uFrom', oneHot(cur));
      prog.set('uTo', oneHot(next));
      prog.set('uMorph', morphing ? Math.min(1, phaseT / MORPH) : 0);
      prog.set('uTime', t);
      prog.set('uRes', [canvas.width, canvas.height]);
      prog.set('uPt', cellCss * 1.45 * dpr);
      prog.set('uRadius', 64 * dpr);
      prog.set('uM0', trail[0]);
      prog.set('uM1', trail[1]);
      prog.set('uM2', trail[2]);
      prog.set('uMStr', strength);
      prog.set('uBase', glyphBase(colors));
      prog.set('uHot', colors.accentLite);
      prog.set('uCore', colors.accentLite.map((c) => c + (1 - c) * 0.75));
      gl.drawArrays(gl.POINTS, 0, count);
    }

    /* a draw that fails (blocked readback, driver error) hands over to the fallback */
    let loop = null;
    function safeDraw(t) {
      if (fellBack || lost) return;
      try {
        draw(t);
      } catch (err) {
        loop?.stop();
        fallback(err.message === 'blank-sampling' ? 'blank-sampling' : 'draw-failed', err.message === 'blank-sampling' ? null : err);
      }
    }

    /* phones can take the GPU back (memory pressure, tab in the background);
       ask for the context back and rebuild from the data already made */
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; report('webgl', 'context-lost'); });
    canvas.addEventListener('webglcontextrestored', () => {
      try {
        initGL();
        lost = false;
        report('webgl');
        if (prefersReduced) safeDraw(0);
      } catch (err) {
        loop?.stop();
        fallback('restore-failed', err);
      }
    });

    /* the still frame (reduced motion) redraws itself when the panel resizes */
    if (prefersReduced && 'ResizeObserver' in window) new ResizeObserver(() => requestAnimationFrame(() => safeDraw(0))).observe(panel);

    setStep(0);
    report('webgl');
    if (prefersReduced) {
      safeDraw(0);
      if (!fellBack) panel.classList.add('is-live');
      return;
    }

    loop = visibleLoop(panel, (t, dt) => {
      now = t;
      phaseT += dt;
      if (!morphing && (phaseT > HOLD || pendingSkip)) {
        morphing = true; pendingSkip = false; phaseT = 0;
        next = (cur + 1) % SHAPES.length;
        setStep(next);
      } else if (morphing && phaseT > MORPH) {
        morphing = false; phaseT = 0; cur = next;
      }
      const active = t - lastMove < 1.2;
      strength += ((active ? 1 : 0) - strength) * Math.min(1, dt * (active ? 8 : 2.5));
      const k = [0.35, 0.18, 0.1];
      trail.forEach((p, i) => {
        const src = i === 0 ? target : trail[i - 1];
        p[0] += (src[0] - p[0]) * k[i];
        p[1] += (src[1] - p[1]) * k[i];
      });
      loop.setFps(morphing || strength > 0.02 ? 60 : 30);
      safeDraw(t);
    });
    panel.classList.add('is-live');
  }
}

/* The panel is dark in both themes, so glyphs take whichever token is lighter. */
function glyphBase(c) {
  const lum = (v) => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  return lum(c.bg) > lum(c.text) ? c.bg : c.text;
}

/* No WebGL: draw ZEN once with canvas 2D. Glyphs on the lattice when canvas
   readback works; otherwise the word itself over a field of dust glyphs, which
   needs no readback at all. */
function drawFallback(panel, canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = panel.clientWidth, h = panel.clientHeight;
  if (!w || !h) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const cell = Math.max(7, Math.min(11, Math.round(w / 46)));
  const cols = Math.round(w / cell), rows = Math.round(h / cell);
  const rand = rng(9157);
  let pts = [];
  try { pts = sampleShape('ZEN', cols, rows, rand); } catch (_) { pts = []; }
  const rgb = `rgb(${glyphBase(themeColors()).map((v) => Math.round(v * 255)).join(',')})`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = rgb;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${cell * 1.05}px "Space Mono", ui-monospace, monospace`;
  /* dust */
  for (let i = 0; i < Math.round(cols * rows * 0.12); i++) {
    ctx.globalAlpha = 0.06 + rand() * 0.1;
    ctx.fillText(CODE[Math.floor(rand() * CODE.length)], (Math.floor(rand() * cols) + 0.5) * cell, (Math.floor(rand() * rows) + 0.5) * cell);
  }
  if (pts.length) {
    pts.forEach((p) => {
      ctx.globalAlpha = p.a;
      ctx.fillText(ATLAS_CHARS[p.g], p.x * w, p.y * h);
    });
  } else {
    ctx.globalAlpha = 0.92;
    let size = h * 0.5;
    ctx.font = `640 ${size}px "Fraunces", Georgia, serif`;
    size *= Math.min(1, (w * 0.84) / ctx.measureText('ZEN').width);
    ctx.font = `640 ${size}px "Fraunces", Georgia, serif`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('ZEN', w / 2, h * 0.46 + size * 0.34);
  }
  ctx.globalAlpha = 1;
  panel.classList.add('is-live');
}
