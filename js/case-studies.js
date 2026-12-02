/* case-studies.js - the interactive parts of the two case studies.

   01 OffTripFX: a live converter (sums allowed, like the app), the launch
   splash scrubbed by scroll inside the browser mockup, and phone screens that
   change as the section passes.
   02 kz-skills: drag a filter row from wrong to right while the check's
   verdict prints below, a benchmark drawn in glyphs, and the hero clip.

   Everything waits until it is near the screen, runs on the GSAP that is
   already loaded, and has a still version under reduced motion. */
(function () {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasST = () => typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined';

  /* run fn once el comes within `margin` of the screen */
  function whenNear(el, fn, margin = '400px 0px') {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(); return; }
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); }
    }, { rootMargin: margin });
    io.observe(el);
  }

  /* ── 01 converter ─────────────────────────────────────────── */

  /* + - x * / and brackets; no eval. Returns null for anything else. */
  function calc(text) {
    const src = String(text).replace(/[×xX]/g, '*').replace(/÷/g, '/').replace(/,/g, '').replace(/\s+/g, '');
    if (!src || /[^0-9.+\-*/()]/.test(src)) return null;
    let i = 0;
    const peek = () => src[i];
    function num() {
      const m = /^\d*\.?\d+|^\d+\.?/.exec(src.slice(i));
      if (!m) throw 0;
      i += m[0].length;
      return parseFloat(m[0]);
    }
    function factor() {
      if (peek() === '-') { i++; return -factor(); }
      if (peek() === '(') { i++; const v = expr(); if (peek() !== ')') throw 0; i++; return v; }
      return num();
    }
    function term() {
      let v = factor();
      while (peek() === '*' || peek() === '/') {
        const op = src[i++]; const r = factor();
        v = op === '*' ? v * r : v / r;
      }
      return v;
    }
    function expr() {
      let v = term();
      while (peek() === '+' || peek() === '-') {
        const op = src[i++]; const r = term();
        v = op === '+' ? v + r : v - r;
      }
      return v;
    }
    try {
      const v = expr();
      return i === src.length && Number.isFinite(v) ? v : null;
    } catch (_) { return null; }
  }

  function initConverter() {
    const form = document.querySelector('.fx-try');
    if (!form || form.hidden) return;
    let cfg;
    try { cfg = JSON.parse(form.dataset.converter || '{}'); } catch (_) { return; }
    const input = form.querySelector('.fx-try__input');
    const eq = form.querySelector('.fx-try__eq');
    const out = form.querySelector('.fx-try__out');
    const codes = Object.keys(cfg.rates || {});
    const decimals = (c) => (c === 'USD' ? 2 : 0);
    const fmt = (v, c) => v.toLocaleString('en-US', { minimumFractionDigits: decimals(c), maximumFractionDigits: decimals(c) });
    out.innerHTML = codes.map((c) => `<li><span class="fx-try__sign">${cfg.signs?.[c] || ''}</span><b data-code="${c}">0</b><span class="fx-try__code mono">${c}</span></li>`).join('');
    const cells = [...out.querySelectorAll('b')];
    const shown = codes.map(() => 0);

    function update(animate) {
      const v = calc(input.value);
      const isSum = /[+\-*/×xX÷()]/.test(input.value.replace(/^-/, ''));
      eq.textContent = v !== null && isSum ? `= ${fmt(v, 'USD')}` : '';
      form.classList.toggle('is-bad', v === null && input.value.trim() !== '');
      if (v === null) return;
      codes.forEach((c, k) => {
        const target = v / cfg.rates[c];
        if (animate && !reduced && typeof gsap !== 'undefined') {
          const o = { n: shown[k] };
          gsap.to(o, { n: target, duration: 0.6, ease: 'power3.out', overwrite: true,
            onUpdate: () => { cells[k].textContent = fmt(o.n, c); }, onComplete: () => { shown[k] = target; } });
        } else {
          cells[k].textContent = fmt(target, c);
          shown[k] = target;
        }
      });
    }
    input.addEventListener('input', () => update(true));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = calc(input.value);
      if (v !== null) { input.value = String(+v.toFixed(2)); update(true); }
    });
    whenNear(form, () => update(true), '0px');
    update(false);
  }

  /* ── 01 scroll-scrubbed splash + phone screens ───────────── */

  function initFxStage() {
    const stage = document.querySelector('.case__stage');
    if (!stage) return;
    const media = stage.querySelector('.mhs-browser__media');
    const video = stage.querySelector('.mhs-browser__video');
    const phones = [...stage.querySelectorAll('.mhs-phone__img')];

    if (phones.length > 1 && hasST() && !reduced) {
      ScrollTrigger.create({
        trigger: '.case__body', start: 'top 70%', end: 'bottom 40%',
        onUpdate(self) {
          const k = Math.min(phones.length - 1, Math.floor(self.progress * phones.length));
          phones.forEach((p, i) => p.classList.toggle('is-on', i === k));
        },
      });
    }

    if (!video || !video.dataset.src || reduced || !hasST()) return;
    whenNear(stage, () => {
      video.src = video.dataset.src;
      video.preload = 'auto';
      video.load();
      let target = 0, raf = 0;
      const seek = () => {
        raf = 0;
        if (video.readyState >= 1 && Math.abs(video.currentTime - target) > 0.01) video.currentTime = target;
      };
      video.addEventListener('loadeddata', () => {
        media.classList.add('has-video');
        ScrollTrigger.refresh();
      }, { once: true });
      ScrollTrigger.create({
        trigger: stage, start: 'top 80%', end: 'bottom 35%', scrub: true,
        onUpdate(self) {
          if (!video.duration) return;
          target = self.progress * (video.duration - 0.05);
          if (!raf) raf = requestAnimationFrame(seek);
        },
      });
    }, '800px 0px');
  }

  /* ── 02 drag-to-fix ──────────────────────────────────────── */

  const VERDICT = {
    wrong: '$ node table-check.js\n✗ BOX   3 of 3 column filters are a bare text box\n        rule T1: a filter opens its values, with counts',
    right: '$ node table-check.js\n✓ PASS  filters open value panels with counts\n        no failures',
  };

  function initFixer() {
    const root = document.querySelector('.fixer');
    if (!root) return;
    const stage = root.querySelector('.fixer__stage');
    const range = root.querySelector('.fixer__range');
    const term = root.querySelector('.fixer__term');
    let state = '';
    let typer = 0;

    function type(text) {
      clearInterval(typer);
      if (reduced) { term.textContent = text; return; }
      let n = 0;
      term.textContent = '';
      typer = setInterval(() => {
        n += 3;
        term.textContent = text.slice(0, n);
        if (n >= text.length) clearInterval(typer);
      }, 16);
    }
    function set(v) {
      stage.style.setProperty('--fix', v + '%');
      const next = v >= 50 ? 'right' : 'wrong';
      root.classList.toggle('is-fixed', next === 'right');
      if (next !== state) { state = next; type(VERDICT[next]); }
    }
    range.addEventListener('input', () => set(+range.value));

    /* drag anywhere on the picture, not only the thin range */
    let dragging = false;
    const fromPointer = (e) => {
      const r = stage.getBoundingClientRect();
      const v = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
      range.value = String(Math.round(v));
      set(v);
    };
    stage.addEventListener('pointerdown', (e) => { dragging = true; stage.setPointerCapture(e.pointerId); fromPointer(e); });
    stage.addEventListener('pointermove', (e) => { if (dragging) fromPointer(e); });
    stage.addEventListener('pointerup', () => { dragging = false; });
    stage.addEventListener('pointercancel', () => { dragging = false; });

    set(+range.value);
    /* first view: the fix plays itself once, then it is the visitor's */
    whenNear(root, () => {
      if (reduced || typeof gsap === 'undefined') { range.value = '62'; set(62); return; }
      const o = { v: +range.value };
      gsap.to(o, { v: 78, duration: 1.6, delay: 0.4, ease: 'power3.inOut',
        onUpdate: () => { range.value = String(Math.round(o.v)); set(o.v); } });
    }, '-20% 0px');
  }

  /* ── 02 glyph benchmark ──────────────────────────────────── */

  function initBench() {
    const rows = document.querySelector('.bench__rows');
    if (!rows) return;
    let data = [];
    try { data = JSON.parse(rows.dataset.bench || '[]'); } catch (_) { return; }
    if (!data.length) return;
    const max = Math.max(...data.map((d) => d.without));
    const W = 28; /* glyphs for the largest bar */
    const bar = (n) => '#'.repeat(Math.max(1, Math.round((n / max) * W)));
    rows.innerHTML = data.map((d) => `
      <div class="bench__row">
        <span class="bench__model mono">${d.model}</span>
        <div class="bench__line"><span class="bench__k mono">without</span><code class="bench__bar" data-to="${bar(d.without).length}"></code><b class="bench__n" data-to="${d.without}">0</b></div>
        <div class="bench__line is-with"><span class="bench__k mono">with</span><code class="bench__bar" data-to="${bar(d.with).length}"></code><b class="bench__n" data-to="${d.with}">0</b></div>
      </div>`).join('');
    const bars = [...rows.querySelectorAll('.bench__bar')];
    const nums = [...rows.querySelectorAll('.bench__n')];
    const fill = (p) => {
      bars.forEach((b) => { b.textContent = '#'.repeat(Math.round(+b.dataset.to * p)); });
      nums.forEach((n) => { const to = +n.dataset.to; n.textContent = (to % 1 ? (to * p).toFixed(1) : Math.round(to * p)); });
    };
    if (reduced || typeof gsap === 'undefined') { fill(1); return; }
    fill(0);
    whenNear(rows, () => {
      const o = { p: 0 };
      gsap.to(o, { p: 1, duration: 1.4, ease: 'power2.out', onUpdate: () => fill(o.p) });
    }, '-15% 0px');
  }

  /* ── 02 hero clip: load near, play only on screen ────────── */

  function initCase2Video() {
    const v = document.querySelector('.case2__video video');
    if (!v || !v.dataset.src) return;
    whenNear(v, () => {
      v.src = v.dataset.src;
      if (reduced) return; /* first frame only */
      new IntersectionObserver(([e]) => { e.isIntersecting ? v.play().catch(() => {}) : v.pause(); }, { threshold: 0.2 }).observe(v);
    });
  }

  function init() {
    initConverter();
    initFxStage();
    initFixer();
    initBench();
    initCase2Video();
  }
  if (window.__domReady) init();
  else document.addEventListener('dom:ready', init, { once: true });
})();
