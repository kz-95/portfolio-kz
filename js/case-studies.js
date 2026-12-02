/* case-studies.js - the interactive parts of the two case studies.

   01 OffTripFX: a live converter (sums allowed, like the app), the launch
   splash scrubbed by scroll inside the browser mockup, and phone screens that
   change as the section passes.
   02 kz-skills: a splash scrubbed by scroll (install, name, rules, check),
   drag a filter row from wrong to right while the check's verdict prints
   below, and a benchmark drawn in glyphs.

   Everything waits until it is near the screen, runs on the GSAP that is
   already loaded, and has a still version under reduced motion. */
(function () {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* this script's cache-busting query, reused for the stylesheets it loads */
  const VER = (document.currentScript && new URL(document.currentScript.src).search) || '';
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
    const bases = form.querySelector('.fx-try__bases');
    const baseLabel = form.querySelector('.fx-try__base');
    const rates = cfg.rates || {};                       /* MYR per one unit of each */
    const codes = (cfg.codes || Object.keys(rates)).filter((c) => rates[c] > 0);
    if (!codes.length) return;
    let base = codes.includes(cfg.base) ? cfg.base : codes[0];
    const decimals = (c) => (cfg.decimals && c in cfg.decimals ? cfg.decimals[c] : 2);
    const fmt = (v, c) => v.toLocaleString('en-US', { minimumFractionDigits: decimals(c), maximumFractionDigits: decimals(c) });
    let cells = [], shown = {};

    bases.innerHTML = codes.map((c) => `<button type="button" data-code="${c}">${c}</button>`).join('');
    const chips = [...bases.querySelectorAll('button')];

    /* the four that are not the base, each counting up from where it was */
    function layout() {
      const targets = codes.filter((c) => c !== base);
      out.innerHTML = targets.map((c) => `<li><span class="fx-try__sign">${cfg.signs?.[c] || ''}</span><b data-code="${c}">${fmt(shown[c] || 0, c)}</b><span class="fx-try__code mono">${c}</span></li>`).join('');
      cells = [...out.querySelectorAll('b')];
      chips.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.code === base)));
      if (baseLabel) baseLabel.textContent = base;
    }

    function update(animate) {
      const v = calc(input.value);
      const isSum = /[+\-*/×xX÷()]/.test(input.value.replace(/^-/, ''));
      eq.textContent = v !== null && isSum ? `= ${fmt(v, base)}` : '';
      form.classList.toggle('is-bad', v === null && input.value.trim() !== '');
      if (v === null) return;
      const inMyr = v * rates[base];
      cells.forEach((cell) => {
        const c = cell.dataset.code;
        const target = inMyr / rates[c];
        if (animate && !reduced && typeof gsap !== 'undefined') {
          const o = { n: shown[c] || 0 };
          gsap.to(o, { n: target, duration: 0.6, ease: 'power3.out', overwrite: true,
            onUpdate: () => { cell.textContent = fmt(o.n, c); shown[c] = o.n; } });
        } else {
          cell.textContent = fmt(target, c);
          shown[c] = target;
        }
      });
    }

    bases.addEventListener('click', (e) => {
      const chip = e.target.closest('button[data-code]');
      if (!chip || chip.dataset.code === base) return;
      base = chip.dataset.code;
      layout();
      update(true);
    });
    input.addEventListener('input', () => update(true));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = calc(input.value);
      if (v !== null) { input.value = String(+v.toFixed(2)); update(true); }
    });
    layout();
    /* the numbers count up the first time the card is seen */
    if (reduced || typeof gsap === 'undefined') update(false);
    else whenNear(form, () => update(true), '0px');
  }

  /* ── 01 scroll-scrubbed splash + phone screens ───────────── */

  function initFxStage() {
    const stage = document.querySelector('.case__stage');
    if (!stage) return;
    const media = stage.querySelector('.mhs-browser__media');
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

    /* the app's own launch splash over its screen, played by scroll; under
       reduced motion (or without the player) the screen alone shows */
    let sky = null;
    try { sky = media && JSON.parse(media.dataset.splashSky || 'null'); } catch (_) { sky = null; }
    if (!sky || reduced || !hasST() || !window.FxSplash) return;
    whenNear(stage, () => {
      window.FxSplash.mount(media, { sky, css: 'css/fx-splash.css' + VER }).then((splash) => {
        let target = 0, shown = -1, raf = 0;
        const paint = () => {
          raf = 0;
          if (Math.abs(target - shown) > 0.5) { splash.set(target); shown = target; }
        };
        /* a short hold on the launch screen and on the app at either end */
        const play = (p) => {
          target = Math.max(0, Math.min(1, (p - 0.04) / 0.9)) * splash.duration;
          if (!raf) raf = requestAnimationFrame(paint);
        };
        const scrub = (vars) => {
          const proxy = { p: 0 };
          const tween = gsap.to(proxy, { p: 1, ease: 'none', duration: 1, paused: true, onUpdate: () => play(proxy.p) });
          const st = ScrollTrigger.create({ ...vars, animation: tween, scrub: 0.5 });
          tween.progress(st.progress);
          play(st.progress);
        };
        /* desktop: the stage is sticky, so the splash plays across the copy
           beside it; narrow: the stage sits below the copy and plays as it passes */
        const mm = gsap.matchMedia();
        /* (it starts with the logo already on screen, so the unzip is seen) */
        mm.add('(min-width: 1025px)', () => { scrub({ trigger: '.case__body', start: 'top 40%', end: 'bottom 92%' }); });
        mm.add('(max-width: 1024px)', () => { scrub({ trigger: stage, start: 'top 70%', end: 'bottom 30%' }); });
      }).catch(() => { /* the app's screen stays */ });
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

    /* hidden copies of both verdicts share the typed text's grid cell, so the
       terminal is always as tall as the longest one and never shifts the page */
    term.innerHTML = Object.values(VERDICT).map(() => '<span class="fixer__ghost" aria-hidden="true"></span>').join('')
      + '<span class="fixer__live"></span>';
    [...term.querySelectorAll('.fixer__ghost')].forEach((g, i) => { g.textContent = Object.values(VERDICT)[i]; });
    const live = term.querySelector('.fixer__live');

    function type(text) {
      clearInterval(typer);
      if (reduced) { live.textContent = text; return; }
      let n = 0;
      live.textContent = '';
      typer = setInterval(() => {
        n += 3;
        live.textContent = text.slice(0, n);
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
    const drag = (on) => { dragging = on; root.classList.toggle('is-dragging', on); };
    stage.addEventListener('pointerdown', (e) => { drag(true); stage.setPointerCapture(e.pointerId); fromPointer(e); });
    stage.addEventListener('pointermove', (e) => { if (dragging) fromPointer(e); });
    stage.addEventListener('pointerup', () => drag(false));
    stage.addEventListener('pointercancel', () => drag(false));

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

  /* ── 02 splash: install, name, rules, check ─────────────── */

  /* The splash is one paused timeline scrubbed by scroll, like the OffTripFX
     launch splash in 01. Text, glyph noise and pass states are all derived
     from the timeline's time, so scrubbing back and forth always lands on
     the same frame. */
  const NOISE = '.:+=*#/\\<>{}[]()01;';
  const SCAN_AT = 7.8;   /* the check line starts its sweep */
  const SCAN_FOR = 1.9;  /* and crosses the screen in this long */

  /* 0..1 from three integers; stable for the same inputs */
  function hash(a, b, c) {
    let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(c + 1, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function initSplash() {
    const root = document.querySelector('.ks-splash');
    if (!root) return;
    const screen = root.querySelector('.ks-splash__screen');
    const noise = root.querySelector('.ks-splash__noise');
    const typed = root.querySelector('.ks-splash__typed');
    const head = root.querySelector('.ks-splash__head');
    const out = root.querySelector('.ks-splash__out');
    const mark = root.querySelector('.ks-splash__mark');
    const panel = root.querySelector('.ks-splash__panel');
    const logo = root.querySelector('.ks-splash__logo');
    const serif = root.querySelector('.ks-splash__serif');
    const words = [...root.querySelectorAll('.ks-splash__word > *')];
    const rules = [...root.querySelectorAll('.ks-rule')];
    const foot = root.querySelector('.ks-splash__foot');
    const scan = root.querySelector('.ks-splash__scan');
    const cmd = typed.dataset.text || '';
    const done = foot.dataset.done || '';

    /* glyph field: noise text sized to the screen, cleared outward from the
       centre where the name appears and kept off the terminal text */
    const field = { appear: 0, heat: 0, clear: 0 };
    const lift = { k: 1 };  /* 1: the name sits at the screen's centre */
    let cols = 0, rows = 0, step = 0, drawn = '', lifted = 0;
    let keepOut = [];
    let passAt = rules.map(() => SCAN_AT);

    function measure() {
      noise.textContent = '';
      drawn = '';
      const probe = document.createElement('span');
      probe.textContent = '0'.repeat(20);
      noise.appendChild(probe);
      const pr = probe.getBoundingClientRect();
      noise.textContent = '';
      const sr = screen.getBoundingClientRect();
      if (!sr.width || !pr.width) return;
      const cw = pr.width / 20, lh = pr.height;
      cols = Math.ceil(sr.width / cw) + 1;
      rows = Math.ceil(sr.height / lh) + 1;
      /* the text boxes at their longest, in glyph cells, plus a cell of air */
      typed.textContent = cmd;
      foot.textContent = '✓ ' + done;
      keepOut = [...head.querySelectorAll('p'), foot].map((el) => {
        const rg = document.createRange();
        rg.selectNodeContents(el);
        const r = rg.getBoundingClientRect();
        return [Math.floor((r.left - sr.left) / cw) - 1, Math.floor((r.top - sr.top) / lh),
          Math.ceil((r.right - sr.left) / cw) + 1, Math.ceil((r.bottom - sr.top) / lh)];
      });
      /* forget what was shown, so the next sync writes it back */
      typedN = -1; footKey = null;
      /* each rule passes when the line reaches its centre */
      passAt = rules.map((li) => {
        const r = li.getBoundingClientRect();
        return SCAN_AT + SCAN_FOR * ((r.left + r.width / 2 - sr.left) / sr.width);
      });
      /* how far the name's resting place sits above the screen's centre */
      lifted = screen.clientHeight / 2 - (mark.offsetTop + mark.offsetHeight / 2);
    }

    function draw() {
      const { appear, heat, clear } = field;
      let txt = '';
      if (appear > 0 && cols) {
        const rx = cols / 2, ry = rows / 2;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const dx = (c - rx) / rx, dy = (r - ry) / ry;
            const d = Math.sqrt(dx * dx + dy * dy) / Math.SQRT2 + (hash(r, c, 2) - 0.5) * 0.12;
            if (hash(r, c, 1) > appear || d < clear
              || keepOut.some((k) => c >= k[0] && c < k[2] && r >= k[1] && r < k[3])) { txt += ' '; continue; }
            const flick = hash(r, c, step + 7) < heat;
            txt += NOISE[Math.floor(hash(r, c, flick ? step + 3 : 0) * NOISE.length)];
          }
          txt += '\n';
        }
      }
      if (txt !== drawn) { noise.textContent = txt; drawn = txt; }
    }

    let typedN = -1, footKey = '', liftKey = '';
    function sync(t) {
      const n = Math.round(Math.min(1, t / 1.5) * cmd.length);
      if (n !== typedN) { typed.textContent = cmd.slice(0, n); typedN = n; }
      root.classList.toggle('is-typing', t < 1.75);
      step = Math.floor(t * 14);
      draw();
      const lk = lift.k.toFixed(4) + '|' + lifted;
      if (lk !== liftKey) {
        liftKey = lk;
        mark.style.transform = lift.k ? `translateY(${(lifted * lift.k).toFixed(2)}px)` : '';
      }
      let passed = 0;
      rules.forEach((li, i) => {
        const ok = t >= passAt[i];
        li.classList.toggle('is-pass', ok);
        if (ok) passed++;
      });
      /* the foot reports what the check is doing */
      let text = '', state = '';
      if (passed === rules.length && rules.length) { text = '✓ ' + done; state = 'done'; }
      else if (t >= SCAN_AT) { text = '> ' + rules[passed].dataset.check; state = 'run'; }
      else if (t >= 7.3) { text = `✗ ${rules.length} failing`; state = 'fail'; }
      const key = state + text;
      if (key !== footKey) { foot.textContent = text; foot.dataset.state = state; footKey = key; }
    }

    const live = hasST() && !reduced;
    if (!live) {
      /* the finished frame, as the CSS lays it out */
      Object.assign(field, { appear: 1, heat: 0, clear: 0.62 });
      lift.k = 0;
      head.style.opacity = '0.42';
      const still = () => { measure(); sync(99); };
      still();
      if (document.fonts) document.fonts.ready.then(still);
      return;
    }

    /* start states are set once; the timeline only tweens forward from them,
       so a scroll refresh at any point lands on the same frame */
    gsap.set(noise, { autoAlpha: 0 });
    gsap.set(out, { autoAlpha: 0, y: 6 });
    gsap.set(serif, { autoAlpha: 1 });
    gsap.set(words, { yPercent: 118 });
    gsap.set(panel, { autoAlpha: 0, clipPath: 'inset(48% 30% 48% 30% round 2.2cqw)' });
    gsap.set(logo, { clipPath: 'inset(0% 100% 0% 0%)' });
    gsap.set(rules, { autoAlpha: 0, yPercent: 35 });
    gsap.set(scan, { xPercent: -100, autoAlpha: 0 });

    const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' }, onUpdate: () => sync(tl.time()) });
    /* boot: the command types, code glyphs fill the screen and heat up */
    tl.to(field, { appear: 1, duration: 2.0 }, 0)
      .to(noise, { autoAlpha: 1, duration: 1.2 }, 0)
      .to(out, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power2.out' }, 1.65)
      .to(field, { heat: 0.55, duration: 1.4, ease: 'power1.in' }, 2.0)
      /* the glyphs clear from the centre and the name rises in the site's type */
      .to(field, { clear: 0.62, duration: 1.4, ease: 'power2.out' }, 3.0)
      .to(words, { yPercent: 0, duration: 0.9, stagger: 0.18, ease: 'power3.out' }, 3.3)
      .to(head, { autoAlpha: 0.42, duration: 0.6 }, 3.6)
      /* morph: a line opens into the blue panel, the serif leaves, the wordmark wipes in */
      .to(panel, { autoAlpha: 1, duration: 0.15 }, 4.5)
      .to(panel, { clipPath: 'inset(48% 0% 48% 0% round 2.2cqw)', duration: 0.4, ease: 'power3.out' }, 4.5)
      .to(panel, { clipPath: 'inset(0% 0% 0% 0% round 2.2cqw)', duration: 0.5, ease: 'power3.inOut' }, 4.85)
      .to(words, { yPercent: -118, duration: 0.45, stagger: 0.06, ease: 'power2.in' }, 4.75)
      .to(logo, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.7, ease: 'power2.inOut' }, 5.05)
      .to(field, { heat: 0.04, duration: 1.0 }, 4.6)
      .to(noise, { autoAlpha: 0.55, duration: 1.0 }, 4.6)
      /* it settles into place and the rule sets deal in, failing */
      .to(lift, { k: 0, duration: 0.9, ease: 'power3.inOut' }, 5.7)
      .to(rules, { autoAlpha: 1, yPercent: 0, duration: 0.7, stagger: 0.14, ease: 'power3.out' }, 6.4)
      /* the check sweeps across and passes each one */
      .to(scan, { autoAlpha: 1, duration: 0.2 }, SCAN_AT)
      .to(scan, { xPercent: 0, duration: SCAN_FOR }, SCAN_AT)
      .to(scan, { autoAlpha: 0, duration: 0.3 }, SCAN_AT + SCAN_FOR - 0.15)
      .to({}, { duration: 1.0 }, SCAN_AT + SCAN_FOR);

    measure();
    sync(0);
    ScrollTrigger.create({
      trigger: root, start: 'top 85%', end: 'bottom 45%',
      animation: tl, scrub: 0.6,
      onRefresh: () => { measure(); sync(tl.time()); },
    });
    if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh());
  }

  function init() {
    initConverter();
    initFxStage();
    initFixer();
    initBench();
    initSplash();
  }
  if (window.__domReady) init();
  else document.addEventListener('dom:ready', init, { once: true });
})();
