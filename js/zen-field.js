/* zen-field.js - the about panel: "ZEN" drawn as ASCII code glyphs.

   Every glyph is one particle on a character lattice. Every few seconds the
   field dissolves and re-forms through ZEN -> </> (code) -> cube (3D) ->
   spark (VFX), the path from art to code. The cursor pushes glyphs aside and
   heats them like a game burn effect.

   Cost: one draw call of a few thousand points, motion computed in the
   vertex shader, no simulation passes. The panel background is CSS, the
   canvas is transparent. It only runs while visible, drops to 30 fps when
   idle, and draws one still frame under reduced motion. */

import { createContext, createProgram, fitCanvas, sizeWatcher, themeColors, visibleLoop } from './gl.js?v=70';

const RAMP = '.:-=+*#%@';          /* edge -> core density */
const CODE = '01<>/{};=[]';        /* glyphs inside solid areas and in the dust */
const ATLAS_CHARS = [...new Set((RAMP + CODE).split(''))];
const ATLAS_COLS = 8;
const ATLAS_ROWS = Math.ceil(ATLAS_CHARS.length / ATLAS_COLS);
const ATLAS_CELL = 48;
const HOLD = 5.2;                   /* seconds a shape rests */
const MORPH = 1.7;                  /* seconds a dissolve takes */

/* The five-step loop: the path from art to code, plus the work in between */
const MAX_STEPS = 5;
function baseSteps(vfxMeta) {
  return [
    { id: 'ZEN', label: 'ZEN', meta: '' },
    { id: 'CODE', label: 'CODE', meta: '' },
    { id: '3D', label: '3D', meta: '' },
    { id: 'SYSTEMS', label: 'SYSTEMS', meta: 'Business systems · private' },
    { id: 'VFX', label: 'VFX', meta: vfxMeta || '' },
  ];
}

/* Days between two "YYYY-MM-DD" strings, as plain words */
function ago(day, today) {
  const d = Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(day + 'T00:00:00Z')) / 86400e3);
  if (!(d >= 0)) return '';
  return d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

/* Recent work from scripts/activity.mjs (published daily to the data branch)
   fills in the lines under CODE (latest project) and SYSTEMS (work, never
   named). Returns null to keep the base loop. */
async function loadActivitySteps(url, vfxMeta) {
  if (!url) return null;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-cache' });
    clearTimeout(timer);
    if (!res.ok) return null;
    const a = await res.json();
    const valid = a && a.version === 1 && Array.isArray(a.counts) && a.counts.length >= 7 && a.counts.length <= 400
      && a.counts.every((n) => Number.isFinite(n) && n >= 0) && a.totals && Array.isArray(a.recent);
    if (!valid || !a.totals.commits) return null;
    /* "today" in Malaysia time, matching how the days were bucketed */
    const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    const clean = (t, n) => String(t || '').slice(0, n);
    const steps = baseSteps(vfxMeta);
    const r = a.recent[0];
    if (r) steps[1].meta = `${clean(r.name, 32)} · ${ago(r.last, today)}`;
    if (a.work && a.work.commits) steps[3].meta = `${clean(a.work.name, 32)} · private · ${ago(a.work.last, today)}`;
    return steps;
  } catch (_) {
    return null;
  }
}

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

/* How far a shape's back sits from its front: the side wall is swept between
   them, and only the front follows the tilt, so the wall stretches like the
   side of a solid. The cube is already drawn in depth, so it has none. */
const WALL_STEPS = 6;
function EXTRUDE(spec, W, H) {
  if ((typeof spec === 'string' ? spec : spec.id) === '3D') return null;
  const u = Math.min(W, H * 0.8);
  return { ox: u * 0.04, oy: u * 0.032 };
}

/* SYSTEMS: a gear in the middle and three nodes orbiting round it, joined by
   arrows. The ring orbits on and on, its speed surging and easing; the gear
   turns the other way. */
function SYS(W, H) {
  const u = Math.min(W * 0.9, H * 0.64);
  return {
    cx: W / 2, cy: H * 0.48,
    gR: u * 0.25, gr: u * 0.19, hole: u * 0.095, teeth: 8,
    oR: u * 0.42, node: u * 0.095, arc: u * 0.04,
    nodes: 3,
    spin: [-0.38, 0.62],                 /* rad/s: the gear, the ring */
    surge: [0.12, 0.18],                 /* how far each runs ahead and falls back (rad) */
    period: 2.6,                         /* seconds per surge */
  };
}

/* Which part a SYSTEMS point is on, 1 the gear or 2 the ring, judged from
   the centre of its own layer (depth d, 0 front to 1 back); 0 otherwise */
function sysPart(spec, x, y, W, H, d) {
  if ((typeof spec === 'string' ? spec : spec.id) !== 'SYSTEMS') return 0;
  const L = SYS(W, H), E = EXTRUDE(spec, W, H);
  const r = Math.hypot(x - L.cx - E.ox * d, y - L.cy - E.oy * d);
  if (r <= L.gR * 1.06) return 1;
  if (Math.abs(r - L.oR) <= L.node * 1.35) return 2;
  return 0;
}

/* Draw one shape into a W x H canvas (white on transparent), shifted by
   (sx, sy) for the copies that make its side wall. */
function drawShape(ctx, spec, W, H, sx = 0, sy = 0) {
  const name = typeof spec === 'string' ? spec : spec.id;
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.translate(sx, sy);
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
  } else if (name === 'TEXT') {
    /* a project's short mark, e.g. FX or QB */
    const text = spec.text || 'ZK';
    let size = H * 0.42;
    ctx.font = `700 ${size}px "Space Mono", ui-monospace, monospace`;
    size *= Math.min(1, (W * 0.8) / ctx.measureText(text).width);
    ctx.font = `700 ${size}px "Space Mono", ui-monospace, monospace`;
    ctx.fillText(text, cx, H * 0.47 + size * 0.34);
  } else if (name === 'SYSTEMS') {
    /* a gear with three nodes orbiting round it, joined by arrows a tone
       lower; the nodes are shaded like spheres, brightest in the middle, so
       they look the same from any point of their orbit. The shader turns the
       gear and the ring (see SYS and spin()). */
    const L = SYS(W, H);
    const X = L.cx, Y = L.cy;
    /* the gear */
    ctx.beginPath();
    const step = (Math.PI * 2) / L.teeth;
    for (let i = 0; i < L.teeth; i++) {
      const a0 = i * step;
      [[a0 - step * 0.5, L.gr], [a0 - step * 0.22, L.gr], [a0 - step * 0.14, L.gR], [a0 + step * 0.14, L.gR], [a0 + step * 0.22, L.gr]].forEach(([ang, rad], k) => {
        const x = X + Math.cos(ang) * rad, y = Y + Math.sin(ang) * rad;
        i === 0 && k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      });
    }
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(X, Y, L.hole, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    /* the arrows, clockwise from node to node */
    ctx.globalAlpha = 0.62;
    ctx.lineWidth = L.arc;
    ctx.lineCap = 'butt';
    const gap = (L.node * 1.9) / L.oR;
    const seg = (Math.PI * 2) / L.nodes;
    for (let i = 0; i < L.nodes; i++) {
      const from = -Math.PI / 2 + i * seg + gap;
      const to = -Math.PI / 2 + (i + 1) * seg - gap;
      const head = (L.arc * 3.2) / L.oR;
      ctx.beginPath();
      ctx.arc(X, Y, L.oR, from, to - head * 0.6);
      ctx.stroke();
      const back = to - head;
      const bx = X + Math.cos(back) * L.oR, by = Y + Math.sin(back) * L.oR;
      const nx = Math.cos(back), ny = Math.sin(back), w = L.arc * 1.9;
      ctx.beginPath();
      ctx.moveTo(X + Math.cos(to) * L.oR, Y + Math.sin(to) * L.oR);
      ctx.lineTo(bx + nx * w, by + ny * w);
      ctx.lineTo(bx - nx * w, by - ny * w);
      ctx.closePath();
      ctx.fill();
    }
    /* the nodes */
    ctx.globalAlpha = 1;
    for (let i = 0; i < L.nodes; i++) {
      const ang = -Math.PI / 2 + i * seg;
      const nx = X + Math.cos(ang) * L.oR, ny = Y + Math.sin(ang) * L.oR;
      const g = ctx.createRadialGradient(nx, ny, 0, nx, ny, L.node);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.92)');
      g.addColorStop(1, 'rgba(255,255,255,0.5)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(nx, ny, L.node, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
  }
  ctx.restore();
}

/* Sample a shape onto the glyph lattice: cells with enough coverage become targets. */
function sampleShape(spec, cols, rows, rand) {
  const S = 6;                       /* supersampling per cell */
  const W = cols * S, H = rows * S;
  /* how much of each cell the shape covers, drawn shifted by (sx, sy) */
  const cover = (sx, sy) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    drawShape(ctx, spec, W, H, sx, sy);
    const data = ctx.getImageData(0, 0, W, H).data;
    const cov = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        let sum = 0;
        for (let y = 0; y < S; y++) {
          const row = (r * S + y) * W;
          for (let x = 0; x < S; x++) sum += data[(row + q * S + x) * 4 + 3];
        }
        cov[r * cols + q] = sum / (S * S * 255);
      }
    }
    return cov;
  };
  const front = cover(0, 0);
  const E = EXTRUDE(spec, W, H);
  const copies = [];
  if (E) for (let k = 1; k <= WALL_STEPS; k++) copies.push(cover((E.ox * k) / WALL_STEPS, (E.oy * k) / WALL_STEPS));
  const out = [];
  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++) {
      const i = r * cols + q;
      const cov = front[i];
      let ch, a, d = 0;
      if (cov >= 0.2) {
        /* the front face: dense glyphs, as on the cube's lit face */
        if (cov > 0.82 && rand() < 0.55) ch = CODE[Math.floor(rand() * CODE.length)];
        else ch = RAMP[Math.min(RAMP.length - 1, Math.floor(cov * RAMP.length))];
        a = 0.6 + 0.4 * cov;
      } else {
        /* the side wall: the nearest copy that covers this cell gives its depth;
           mid-density glyphs, as on the cube's shaded faces */
        const k = copies.findIndex((c) => c[i] >= 0.25);
        if (k < 0) continue;
        d = (k + 1) / WALL_STEPS;
        ch = RAMP[3 + Math.floor(rand() * 3)];
        a = 0.7 - 0.14 * d;
      }
      out.push({ x: (q + 0.5) / cols, y: (r + 0.5) / rows, g: ATLAS_CHARS.indexOf(ch), a, d, part: sysPart(spec, (q + 0.5) * S, (r + 0.5) * S, W, H, d) });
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
attribute vec4 aS4G; /* xy: shape 4 target, z: shape 4 glyph + alpha, w: SYSTEMS part x2 + shape 4 depth */
attribute vec4 aGA;  /* shapes 0-3: glyph index + alpha (integer + fraction) */
attribute vec4 aR;
attribute vec4 aDZ;  /* shapes 0-3: depth, 0 the front face to 1 the back of the wall */
uniform float uFrom;
uniform float uTo;
uniform float uMorph;
uniform float uTime;
uniform vec2 uRes;
uniform float uPt;
uniform float uRadius;
uniform vec2 uM0;
uniform vec2 uM1;
uniform vec2 uM2;
uniform float uMStr;
uniform vec2 uTilt;    /* pointer offset from the panel (or the phone's tilt), -1..1 */
uniform vec2 uVel;     /* the cursor's speed, panel units per second */
uniform float uSys;    /* which shape slot is SYSTEMS, -1 if none */
uniform vec2 uSpinC;   /* its centre (panel units) */
uniform vec2 uSpinOff; /* where its thickness copy's centre sits off that */
uniform vec2 uSpinW;   /* turn speeds, rad/s: x the gear, y the ring */
uniform vec2 uSpinA;   /* how far each surges ahead and falls back, radians */
uniform float uSpinP;  /* seconds per surge */
uniform float uBlast;  /* omni explosion progress 0..1, 0 when idle */
uniform vec2 uBlastC;  /* explosion centre, panel coords (y down) */
varying mediump float vGlyph;
varying mediump float vHeat;
varying mediump float vAlpha;

float wt(float i, float k) { return 1.0 - step(0.5, abs(i - k)); }
vec2 pick(float i) {
  return aS01.xy * wt(i, 0.0) + aS01.zw * wt(i, 1.0) + aS23.xy * wt(i, 2.0) + aS23.zw * wt(i, 3.0) + aS4G.xy * wt(i, 4.0);
}
float pickGA(float i) {
  return aGA.x * wt(i, 0.0) + aGA.y * wt(i, 1.0) + aGA.z * wt(i, 2.0) + aGA.w * wt(i, 3.0) + aS4G.z * wt(i, 4.0);
}

/* xy: how far the cursor pushes this glyph, z: how much it heats it */
vec3 push(vec2 px, vec2 m, float w) {
  vec2 d = px - m * uRes;
  float dist = length(d);
  float f = (1.0 - smoothstep(0.0, uRadius, dist)) * w * uMStr;
  return vec3(d / max(dist, 1.0) * f * uRadius * 0.5, f);
}

float sysPart() { return floor(aS4G.w * 0.5 + 0.001); }
float pickD(float i) {
  float d4 = aS4G.w - 2.0 * sysPart();
  return aDZ.x * wt(i, 0.0) + aDZ.y * wt(i, 1.0) + aDZ.z * wt(i, 2.0) + aDZ.w * wt(i, 3.0) + d4 * wt(i, 4.0);
}

/* turn a SYSTEMS point round its layer's centre: the gear (part 1) one way,
   the ring (part 2) the other, each surging ahead and easing back */
vec2 spin(vec2 p, float part, float depth) {
  float ring = step(1.5, part);
  vec2 c = uSpinC + uSpinOff * depth;
  float surge = sin(6.28318 * uTime / uSpinP);
  float ang = mix(uSpinW.x * uTime - uSpinA.x * surge, uSpinW.y * uTime + uSpinA.y * surge, ring);
  vec2 d = (p - c) * uRes;
  float cs = cos(ang), sn = sin(ang);
  d = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
  return c + d / uRes;
}

void main() {
  vec2 a = pick(uFrom);
  vec2 b = pick(uTo);
  float part = sysPart();
  if (part > 0.5) {
    if (abs(uFrom - uSys) < 0.5) a = spin(a, part, pickD(uFrom));
    if (abs(uTo - uSys) < 0.5) b = spin(b, part, pickD(uTo));
  }
  /* the dissolve sweeps left to right with some jitter */
  float delay = clamp(a.x * 0.6 + aR.y * 0.4, 0.0, 1.0) * 0.45;
  float t = clamp((uMorph - delay) / 0.55, 0.0, 1.0);
  float e = t * t * (3.0 - 2.0 * t);
  float burst = sin(3.14159 * t);
  float ang = aR.z * 6.28318;
  vec2 p = mix(a, b, e) + vec2(cos(ang), sin(ang)) * burst * (0.05 + 0.12 * aR.w);
  p += vec2(sin(uTime * 0.9 + aR.x * 6.28), cos(uTime * 0.7 + aR.x * 4.7)) * 0.0016;

  vec2 px = p * uRes;
  /* the shape's front tilts as one card toward the pointer (or with the
     phone's tilt), in perspective about the panel's centre, while its back
     stays put: the side wall between them stretches like the side of a solid. */
  float gaFrom = pickGA(uFrom);
  float gaTo = pickGA(uTo);
  float depth = mix(pickD(uFrom), pickD(uTo), e);
  float tiltK = smoothstep(0.2, 0.4, mix(fract(gaFrom), fract(gaTo), e)) * (1.0 - depth);
  /* (the dim background glyphs drift the other way, below) */
  vec2 q = px - 0.5 * uRes;
  float ay = uTilt.x * 0.38;                     /* turn about the vertical axis (~22 deg) */
  float ax = -uTilt.y * 0.32;                    /* and about the horizontal one (~18 deg) */
  float x1 = q.x * cos(ay), z1 = -q.x * sin(ay);
  float y2 = q.y * cos(ax) - z1 * sin(ax), z2 = q.y * sin(ax) + z1 * cos(ax);
  float fl = uRes.y * 1.6;                       /* focal length */
  float shapeK = smoothstep(0.2, 0.4, mix(fract(gaFrom), fract(gaTo), e));
  px = mix(px, 0.5 * uRes + vec2(x1, y2) * (fl / (fl - z2)) + uTilt * uRes.y * 0.04, tiltK);
  /* the background glyphs drift a little the other way: parallax depth */
  px -= uTilt * uRes.y * 0.03 * (1.0 - shapeK);
  /* wake: glyphs near the cursor are swept along with its motion */
  float wake = (1.0 - smoothstep(0.0, uRadius * 1.6, length(px - uM0 * uRes))) * uMStr;
  px += uVel * uRes * wake * (0.035 + 0.03 * aR.y);
  vec3 k0 = push(px, uM0, 1.0);
  vec3 k1 = push(px, uM1, 0.6);
  vec3 k2 = push(px, uM2, 0.35);
  px += k0.xy + k1.xy + k2.xy;
  float heat = burst * 0.9 + k0.z + k1.z + k2.z;

  /* omni explosion: a short inward charge, a fast burst out in every
     direction with a slower fall back, and a hot shockwave ring */
  if (uBlast > 0.0) {
    vec2 d = px - uBlastC * uRes;
    float dist = max(length(d), 1.0);
    vec2 dir = d / dist;
    float charge = smoothstep(0.0, 0.12, uBlast) * (1.0 - smoothstep(0.12, 0.2, uBlast));
    float b = clamp((uBlast - 0.14) / 0.86, 0.0, 1.0);
    float travel = b > 0.0 ? sin(3.14159 * pow(b, 0.55)) : 0.0;
    /* most glyphs ride the expanding shell; the rest are slower inner debris */
    float shell = step(0.3, aR.w);
    float reach = mix(0.03 + 0.3 * aR.w, 0.3 + 0.07 * aR.y, shell) * uRes.y;
    px += dir * (travel * reach - charge * 0.035 * uRes.y);
    px += vec2(-dir.y, dir.x) * travel * reach * (aR.z - 0.5) * 0.12;
    float ring = 1.0 - smoothstep(0.0, 0.05 * uRes.y, abs(dist - b * 0.8 * uRes.y));
    heat += travel * 1.15 + ring * (1.0 - b) * 1.1 + charge * 0.7;
  }

  gl_Position = vec4(px / uRes * 2.0 - 1.0, 0.0, 1.0);
  gl_Position.y = -gl_Position.y;
  vGlyph = floor(t < 0.5 ? gaFrom : gaTo);
  vAlpha = mix(fract(gaFrom), fract(gaTo), e);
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
  const stepEls = [...panel.querySelectorAll('.zen-steps li')];
  const metaEl = panel.querySelector('.zen-meta');
  const vfxMeta = window.__data?.about?.zenVfx || '';
  let loopSteps = baseSteps(vfxMeta);
  const setStep = (i) => {
    stepEls.forEach((li, k) => li.classList.toggle('is-on', k === i));
    if (!metaEl) return;
    const text = loopSteps[i]?.meta || '';
    metaEl.textContent = text;
    metaEl.classList.toggle('is-on', !!text);
  };
  const useSteps = (list) => {
    loopSteps = list;
    stepEls.forEach((li, k) => { if (list[k]) li.textContent = list[k].label; });
  };
  useSteps(loopSteps);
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

  const activityUrl = window.__data?.about?.activity || '';
  return Promise.all([waitFonts(), prefersReduced ? null : loadActivitySteps(activityUrl, vfxMeta)]).then(([, activity]) => {
    if (activity) useSteps(activity);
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
    const STRIDE = 24; /* floats per particle: 6 x vec4 */
    let count = 0, cellCss = 9, data = null, lost = false;
    /* the SYSTEMS shape's slot, its centre, thickness offset and turn speeds */
    let sys = -1, sysU = { c: [0.5, 0.5], off: [0, 0], w: [0, 0], a: [0, 0], p: 1 };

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
      attribs = ['aS01', 'aS23', 'aS4G', 'aGA', 'aR', 'aDZ'].map((n) => prog.attrib(n));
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
      const list = loopSteps.slice(0, MAX_STEPS);
      while (list.length < MAX_STEPS) list.push(list[list.length - 1]);
      const shapes = list.map((st) => sampleShape(st, cols, rows, rand));
      sys = list.findIndex((st) => (typeof st === 'string' ? st : st.id) === 'SYSTEMS');
      const L = SYS(cols, rows), E = EXTRUDE('SYSTEMS', cols, rows);
      sysU = { c: [L.cx / cols, L.cy / rows], off: [E.ox / cols, E.oy / rows], w: L.spin, a: L.surge, p: L.period };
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
      /* glyph index and alpha share one float: integer part + fraction */
      const pack = (p) => p.g + Math.min(0.99, Math.max(0.01, p.a));
      for (let i = 0; i < count; i++) {
        const t = shapes.map((s) => s[i] || dust());
        const o = i * STRIDE;
        arr.set([t[0].x, t[0].y, t[1].x, t[1].y, t[2].x, t[2].y, t[3].x, t[3].y], o);
        /* w: the SYSTEMS part (x2) plus shape 4's depth */
        arr.set([t[4].x, t[4].y, pack(t[4]), ((sys >= 0 && t[sys].part) || 0) * 2 + (t[4].d || 0)], o + 8);
        arr.set([pack(t[0]), pack(t[1]), pack(t[2]), pack(t[3])], o + 12);
        arr.set([rand(), rand(), rand(), rand()], o + 16);
        arr.set([t[0].d || 0, t[1].d || 0, t[2].d || 0, t[3].d || 0], o + 20);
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
    let cur = 0, next = 0, phaseT = 0, morphing = false, pendingSkip = false, blast = 0;
    /* two explosions while the VFX spark holds: 0.6 s and 3.0 s in, 1.6 s each */
    const BLASTS = [0.6, 3.0], BLAST_LEN = 1.6;
    const blastAt = (t) => {
      for (const s0 of BLASTS) if (t >= s0 && t < s0 + BLAST_LEN) return (t - s0) / BLAST_LEN;
      return 0;
    };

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
    /* parallax target: the mouse anywhere on the page, or the phone's tilt */
    const tilt = [0, 0], tiltTo = [0, 0], vel = [0, 0], prevT = [0.5, -1];
    const clamp1 = (v) => Math.max(-1, Math.min(1, v));
    if (debug) window.__zenTilt = { tilt, tiltTo };   /* for checking the tilt by hand */
    if (!prefersReduced) {
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const r = panel.getBoundingClientRect();
        tiltTo[0] = clamp1((e.clientX - (r.left + r.width / 2)) / (innerWidth * 0.5));
        tiltTo[1] = clamp1((e.clientY - (r.top + r.height / 2)) / (innerHeight * 0.5));
      }, { passive: true });
      if (isTouch && 'DeviceOrientationEvent' in window) {
        /* tilt is measured from where the phone has been held lately: that
           resting angle follows within a few seconds, so any way of
           holding it works and only movement tilts the shape (as parallax
           wallpapers do); in landscape the axes turn with the screen */
        const rest = { x: 0, y: 0, t: 0 };
        const onTilt = (e) => {
          if (e.gamma == null || e.beta == null) return;
          const turn = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
          let x = e.gamma, y = e.beta;
          if (turn === 90) { x = e.beta; y = -e.gamma; }
          else if (turn === -90 || turn === 270) { x = -e.beta; y = e.gamma; }
          else if (turn === 180) { x = -e.gamma; y = -e.beta; }
          const t = performance.now();
          if (!rest.t) { rest.x = x; rest.y = y; rest.t = t; }
          const k = Math.min(1, (t - rest.t) / 4000);
          rest.t = t;
          rest.x += (x - rest.x) * k;
          rest.y += (y - rest.y) * k;
          tiltTo[0] = clamp1((x - rest.x) / 10);
          tiltTo[1] = clamp1((y - rest.y) / 10);
        };
        const listen = () => window.addEventListener('deviceorientation', onTilt, { passive: true });
        if (typeof DeviceOrientationEvent.requestPermission === 'function') {
          /* iOS asks once, and only from a tap */
          panel.addEventListener('pointerup', () => {
            DeviceOrientationEvent.requestPermission().then((s) => { if (s === 'granted') listen(); }).catch(() => {});
          }, { once: true });
        } else listen();
      }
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
      prog.set('uFrom', cur);
      prog.set('uTo', next);
      prog.set('uMorph', morphing ? Math.min(1, phaseT / MORPH) : 0);
      prog.set('uTime', t);
      prog.set('uRes', [canvas.width, canvas.height]);
      prog.set('uPt', cellCss * 1.45 * dpr);
      prog.set('uRadius', 84 * dpr);
      prog.set('uM0', trail[0]);
      prog.set('uM1', trail[1]);
      prog.set('uM2', trail[2]);
      prog.set('uMStr', strength);
      prog.set('uTilt', tilt);
      prog.set('uVel', vel);
      prog.set('uSys', sys);
      prog.set('uSpinC', sysU.c);
      prog.set('uSpinOff', sysU.off);
      prog.set('uSpinW', sysU.w);
      prog.set('uSpinA', sysU.a);
      prog.set('uSpinP', sysU.p);
      prog.set('uBlast', blast);
      prog.set('uBlastC', [0.5, 0.5]);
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
        next = (cur + 1) % loopSteps.length;
        setStep(next);
      } else if (morphing && phaseT > MORPH) {
        morphing = false; phaseT = 0; cur = next;
      }
      blast = !morphing && loopSteps[cur]?.id === 'VFX' ? blastAt(phaseT) : 0;
      const active = t - lastMove < 1.2;
      strength += ((active ? 1 : 0) - strength) * Math.min(1, dt * (active ? 8 : 2.5));
      /* the lean eases toward its target; the cursor's speed is smoothed and capped */
      const ease = Math.min(1, dt * 4);
      tilt[0] += (tiltTo[0] - tilt[0]) * ease;
      tilt[1] += (tiltTo[1] - tilt[1]) * ease;
      const step = Math.max(dt, 1 / 120);
      const vx = prevT[1] < 0 ? 0 : (target[0] - prevT[0]) / step;
      const vy = prevT[1] < 0 ? 0 : (target[1] - prevT[1]) / step;
      prevT[0] = target[0]; prevT[1] = target[1];
      const ve = Math.min(1, dt * 10);
      vel[0] += (Math.max(-3, Math.min(3, vx)) - vel[0]) * ve;
      vel[1] += (Math.max(-3, Math.min(3, vy)) - vel[1]) * ve;
      const leaning = Math.abs(tiltTo[0] - tilt[0]) + Math.abs(tiltTo[1] - tilt[1]) > 0.002;
      const k = [0.35, 0.18, 0.1];
      trail.forEach((p, i) => {
        const src = i === 0 ? target : trail[i - 1];
        p[0] += (src[0] - p[0]) * k[i];
        p[1] += (src[1] - p[1]) * k[i];
      });
      const turning = loopSteps[cur]?.id === 'SYSTEMS' || loopSteps[next]?.id === 'SYSTEMS';
      loop.setFps(morphing || blast > 0 || strength > 0.02 || leaning || turning ? 60 : 30);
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
