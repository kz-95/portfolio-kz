/* fx-splash.js - the OffTripFX launch splash, played by scroll.

   The markup, timings and firework are the app's own (kz-OfflineCurrencyExchange,
   index.html, "Launch splash"); css/fx-splash.css has its styles. It is laid out
   on a 1200 x 900 design canvas, scaled to fit the browser mockup, so it renders
   sharp at any size. Every CSS animation in it is paused and given its time from
   the page's scroll, so it plays forwards and backwards with the page.

   It follows the site's theme (body.dark): the app's day or night sky and
   colours, swapped live when the theme changes.

   window.FxSplash.mount(host, { sky: { light, dark }, css }) -> Promise<{ set(ms), duration }> */
(function () {
  const W = 1200, H = 900;          /* the design canvas */
  const LEAD = 520;                 /* the logo glides to the centre first; the rest waits for it */
  const IRIS_AT = 3990;             /* the circle starts: finished parts are taken away */
  const END = 4250;                 /* the splash is gone (sp-out) */
  const DURATION = LEAD + END + 40;

  const MARKUP = `  <div class="sp-sky" aria-hidden="true">
  <div class="sp-bg"></div>
  <div class="sp-layer">
  <svg class="sp-stars"></svg><div class="sp-shoot"></div>
  <img class="sp-art sp-baked" alt="" decoding="async">
  <svg class="sp-deco" viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path class="sp-route" d="M-20 520C80 470 60 360 150 330S300 250 380 110"/>
    <circle class="sp-ring" cx="62" cy="150" r="14"/><circle class="sp-ring" cx="300" cy="470" r="20"/><circle class="sp-ring" cx="290" cy="190" r="9"/>
  </svg>
  <div class="sp-vig"></div>
  </div>
  </div>
  <div class="sp-zip sp-zipa" aria-hidden="true"></div><div class="sp-zip sp-zipb" aria-hidden="true"></div>
  <div class="sp-pts" aria-hidden="true"></div>
  <svg class="sp-waves" aria-hidden="true"><circle class="sp-ripple" r="14.1"/><circle class="sp-ripple" r="14.1"/><circle class="sp-ripple" r="14.1"/></svg>
  <div class="sp-shadow" aria-hidden="true"></div>
  <div class="sp-zoom"><div class="sp-breathe">
  <svg viewBox="0 0 512 512" aria-hidden="true">
    <defs><linearGradient id="sp-g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="512" y2="512"><stop offset="0" stop-color="#14b8a6"/><stop offset="1" stop-color="#0f5f59"/></linearGradient>
    <linearGradient id="sp-ga" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="512" y2="512"><stop class="sp-a1" offset="0"/><stop class="sp-a2" offset="1"/></linearGradient>
    <clipPath id="sp-tc"><circle class="sp-tcc" cx="256" cy="256" r="400"/></clipPath></defs>
    <rect width="512" height="512" rx="112" fill="url(#sp-g)"/>
    <rect class="sp-tint" width="512" height="512" rx="112" fill="url(#sp-ga)" clip-path="url(#sp-tc)"/>
    <circle class="sp-coin" cx="225.0" cy="259.4" r="82" fill="#fff"/>
    
    <g class="sp-fx" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"><path d="M336 150V106H366M336 127H361"/><path d="M380 106L410 150M410 106L380 150"/></g>
    <g class="sp-fx sp-fxw" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"><path d="M336 150V106H366M336 127H361"/><path d="M380 106L410 150M410 106L380 150"/></g>
  </svg>
  <svg class="sp-larcs" viewBox="0 0 512 512" aria-hidden="true"><g><g fill="none" stroke="#fff" stroke-width="24" stroke-linecap="round"><path d="M115.5 317.6A124 124 0 0 1 225.0 135.4"/><path d="M334.5 201.2A124 124 0 0 1 225.0 383.4"/></g>
    <g fill="#fff" stroke="#fff" stroke-width="12" stroke-linejoin="round"><path d="M259.0 135.4L225.0 109.4L225.0 161.4Z"/><path d="M191.0 383.4L225.0 409.4L225.0 357.4Z"/></g></g></svg>
  <svg class="sp-lplane" viewBox="0 0 512 512" aria-hidden="true"><defs><linearGradient id="sp-g2" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="512" y2="512"><stop offset="0" stop-color="#14b8a6"/><stop offset="1" stop-color="#0f5f59"/></linearGradient></defs><g><path transform="translate(225.0 261.4) rotate(45) scale(0.84)" fill="url(#sp-g2)" stroke="url(#sp-g2)" stroke-width="8" stroke-linejoin="round" d="M0 -62C7 -62 10 -54 10 -46L10 -16L54 8L54 21L10 9L10 34L25 46L25 56L0 50L-25 56L-25 46L-10 34L-10 9L-54 21L-54 8L-10 -16L-10 -46C-10 -54 -7 -62 0 -62Z"/></g></svg>
  </div>
  </div>
  <p class="sp-word"><span class="sp-wm"><span class="sp-off"><i style="--i:0">O</i><i style="--i:1">f</i><i style="--i:2">f</i></span><span class="sp-trip"><i style="--i:3">T</i><i style="--i:4">r</i><i style="--i:5">i</i><i style="--i:6">p</i></span><span class="sp-fxb"><span class="sp-fxt">FX</span></span></span></p>
  <p class="sp-tag">Trip money &middot; even offline</p>`;

  /* the firework's icons: the app's category, payment and people icons, and its tab icons */
  const ICONS = ["<path d=\"M5 3v5a2 2 0 0 0 4 0V3M7 3v18M17 21V3c-2.2 1.3-3.5 4-3.5 8h3.5\"/>", "<rect x=\"5\" y=\"3\" width=\"14\" height=\"15\" rx=\"2\"/><path d=\"M5 11h14M8 18v3M16 18v3M8.5 14.5h.01M15.5 14.5h.01\"/>", "<path d=\"M3 18V6M3 13h18v5M21 13a3 3 0 0 0-3-3h-8v3\"/><circle cx=\"6.5\" cy=\"10\" r=\"1.5\"/>", "<path d=\"M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2\"/>", "<path d=\"M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v2M14 11v2M14 15v2\"/>", "<circle cx=\"5\" cy=\"12\" r=\"1.5\"/><circle cx=\"12\" cy=\"12\" r=\"1.5\"/><circle cx=\"19\" cy=\"12\" r=\"1.5\"/>", "<path d=\"M3 12V4h8l10 10-8 8z\"/><circle cx=\"7.5\" cy=\"8.5\" r=\"1.5\"/>", "<path d=\"M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z\"/>", "<rect x=\"5\" y=\"3\" width=\"14\" height=\"14\" rx=\"3\"/><path d=\"M5 10h14M8 21l2-4M16 21l-2-4M8.5 13.5h.01M15.5 13.5h.01\"/>", "<path d=\"M5 17H3v-5l2-5h14l2 5v5h-2M5 12h14M9.5 17h5\"/><circle cx=\"7.5\" cy=\"17\" r=\"2\"/><circle cx=\"16.5\" cy=\"17\" r=\"2\"/>", "<path d=\"M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 9h2a2 2 0 0 1 0 4h-2M8 2v3M12 2v3\"/>", "<path d=\"M6 3h12l-1 6a5 5 0 0 1-10 0zM12 14v7M8 21h8\"/>", "<rect x=\"3\" y=\"8\" width=\"18\" height=\"4\"/><path d=\"M5 12v9h14v-9M12 8v13M12 8S10.5 3.5 8 4.5 9 8 12 8zM12 8s1.5-4.5 4-3.5S15 8 12 8z\"/>", "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"4\"/><path d=\"M12 8v8M8 12h8\"/>", "<rect x=\"7\" y=\"2\" width=\"10\" height=\"20\" rx=\"2\"/><path d=\"M11 18h2\"/>", "<path d=\"M4 7h4l2-3h4l2 3h4v12H4z\"/><circle cx=\"12\" cy=\"13\" r=\"3.5\"/>", "<path d=\"M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a3 3 0 0 1-6 0z\"/>", "<path d=\"M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5\"/>", "<path d=\"M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8l3 3v6a1.5 1.5 0 0 0 3 0V8l-3-3\"/>", "<rect x=\"2\" y=\"6\" width=\"20\" height=\"12\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"2.5\"/><path d=\"M6 12h.01M18 12h.01\"/>", "<path d=\"M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5zM4 19.5A1.5 1.5 0 0 0 5.5 21H20v-3\"/>", "<rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"2\"/><path d=\"M2 10h20M6 15h4\"/>", "<path d=\"M4 7a2 2 0 0 1 2-2h12v4\"/><path d=\"M4 7v11a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2z\"/><path d=\"M16 14.5h.01\"/>", "<path d=\"M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 21h18\"/>", "<ellipse cx=\"12\" cy=\"6\" rx=\"7\" ry=\"3\"/><path d=\"M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6\"/>", "<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\"/><path d=\"M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3\"/>", "<path d=\"M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7\"/>", "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18\"/>", "<rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"2\"/><rect x=\"5\" y=\"9\" width=\"5\" height=\"4\" rx=\"1\"/><path d=\"M14 15h4\"/>", "<path d=\"M8.5 8.5a5 5 0 0 1 0 7M12 6a8.5 8.5 0 0 1 0 12M15.5 3.5a12 12 0 0 1 0 17\"/><path d=\"M5 12h.01\"/>", "<rect x=\"3\" y=\"4\" width=\"18\" height=\"8\" rx=\"1\"/><path d=\"M7 12v8h10v-8M10 16h4\"/>", "<rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"2\"/><path d=\"m7 15 10-6M13 9h4v4\"/>", "<path d=\"M5 11a7 6 0 0 1 12-2h2v3l-1.5 1.5V16h-3v2h-2v-2h-3v2H7v-2.5A6 6 0 0 1 5 11z\"/><path d=\"M15 11h.01M3 10c0 1 .5 2 2 2\"/>", "<rect x=\"3\" y=\"6\" width=\"18\" height=\"12\" rx=\"2\"/><path d=\"m3 8 9 6 9-6\"/>", "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 9v1M7 20v1M17 20v1\"/>", "<path d=\"m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z\"/>", "<rect x=\"3\" y=\"8\" width=\"18\" height=\"4\"/><path d=\"M5 12v8h14v-8M12 8v12M12 8c-2-4-6-3-5 0M12 8c2-4 6-3 5 0\"/>", "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M10 7v10M13 7v10M9 8h4.5a2 2 0 0 1 0 4H9M9 12h5a2 2 0 0 1 0 4H9\"/>", "<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21a8 8 0 0 1 16 0\"/>", "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M8 14s1.5 2 4 2 4-2 4-2M9 9.5h.01M15 9.5h.01\"/>", "<path d=\"M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z\"/>", "<path d=\"M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z\"/>", "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4\"/>", "<path d=\"M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z\"/>", "<path d=\"M13 2 4 14h7l-1 8 9-12h-7z\"/>", "<path d=\"M5 19c0-8 6-14 15-14 0 9-6 15-14 15M5 19l7-7\"/>", "<circle cx=\"12\" cy=\"5.5\" r=\"2.75\"/><path d=\"M9 10.5h6M10.2 10.5c0 3.2-1.4 5.5-2.7 7h9c-1.3-1.5-2.7-3.8-2.7-7M6.5 21h11v-1.7a1.8 1.8 0 0 0-1.8-1.8H8.3a1.8 1.8 0 0 0-1.8 1.8z\"/>", "<path d=\"M9 18V5l12-2v13\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><circle cx=\"18\" cy=\"16\" r=\"3\"/>", "<path d=\"M4 3l4.5 4.5h7L20 3v10a8 8 0 0 1-16 0z\"/><path d=\"M9 12h.01M15 12h.01M10.5 16l1.5 1 1.5-1\"/>", "<path d=\"M6.5 10a5.5 5.5 0 0 1 11 0v3.5a5.5 5.5 0 0 1-11 0z\"/><path d=\"M7.5 6.5C4.5 5.5 2.5 7.5 3 11.5c.3 2 1.6 3 3.5 2.5M16.5 6.5c3-1 5 1 4.5 5-.3 2-1.6 3-3.5 2.5M9.8 11h.01M14.2 11h.01M11 14h2l-1 1.2zM12 15.2v1.3M10.5 17c.8.6 2.2.6 3 0\"/>", "<path d=\"M2.5 12c3.5-5.5 10.5-6 14.5 0-4 6-11 5.5-14.5 0z\"/><path d=\"M17 12l4.5-4v8z\"/><path d=\"M7.5 11h.01\"/>", "<path d=\"M7 4 3 8l4 4\"></path><path d=\"M3 8h14\"></path><path d=\"m17 20 4-4-4-4\"></path><path d=\"M21 16H7\"></path>", "<path d=\"M3 7h18v13H3z\"></path><path d=\"M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"></path><path d=\"M3 13h18\"></path>", "<path d=\"M12 20h9\"></path><path d=\"M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z\"></path>"];

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* stars and a few bright glints, as the app draws them for its night sky */
  function stars(root, rand) {
    const g = root.querySelector('.sp-stars');
    if (!g) return;
    g.setAttribute('viewBox', `0 0 ${W} ${H}`);
    let h = '';
    for (let i = 0; i < 110; i++) {
      const y = Math.pow(rand(), 1.6) * H * 0.8;
      h += `<circle cx="${(rand() * W).toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.35 + rand() * rand() * 1.1).toFixed(2)}" opacity="${(0.35 + rand() * 0.65).toFixed(2)}" style="--t:${(2200 + rand() * 2600).toFixed(0)}ms;--d:-${(rand() * 2000).toFixed(0)}ms"/>`;
    }
    g.innerHTML = h;
    const gl = document.createElement('div');
    gl.className = 'sp-glints';
    let gh = '';
    for (let j = 0; j < 7; j++) {
      gh += `<i class="sp-gl" style="left:${(rand() * 100).toFixed(1)}%;top:${(Math.pow(rand(), 1.4) * 60).toFixed(1)}%;--z:${(8 + rand() * 6).toFixed(1)}px;--d:-${(rand() * 1600).toFixed(0)}ms"></i>`;
    }
    gl.innerHTML = gh;
    g.after(gl);
  }

  /* the closing circle: a hole in the splash's outline, sized to reach the canvas corners */
  function iris() {
    if (document.getElementById('fxs-iris')) return;
    const R = Math.ceil(Math.hypot(W, H) * 0.55), N = 72;
    const ring = (r) => {
      const pts = ['0 0', '100% 0', '100% 100%', '0 100%', '0 50%'];
      for (let k = 0; k <= N; k++) {
        const a = Math.PI - (k / N) * 2 * Math.PI;
        pts.push(`calc(50% + ${(Math.cos(a) * r).toFixed(1)}px) calc(50% + ${(Math.sin(a) * r).toFixed(1)}px)`);
      }
      pts.push('0 50%');
      return `polygon(${pts.join(', ')})`;
    };
    const st = document.createElement('style');
    st.id = 'fxs-iris';
    st.textContent = `@keyframes sp-iris { 0%, 75% { clip-path: ${ring(0)}; animation-timing-function: cubic-bezier(.3, .4, .6, 1); } 100% { clip-path: ${ring(R)}; } }`;
    document.head.append(st);
  }

  /* the app's "burst" firework, built up front with its times on the splash clock */
  function burst(root, rand) {
    const STAR = '<path d="M12 1.5l2.5 8 8 2.5-8 2.5-2.5 8-2.5-8-8-2.5 8-2.5z"/>';
    const C = ['var(--accent)', 'var(--id-sky)', 'var(--id-pink)', 'var(--id-violet)', 'var(--id-blue)', 'var(--accent)'];
    const E = ['cubic-bezier(.02, .95, .1, 1)', 'cubic-bezier(.04, .9, .16, 1)', 'cubic-bezier(.1, .75, .25, 1)', 'cubic-bezier(.2, .6, .3, 1)'];
    const host = root.querySelector('.sp-pts');
    const n = 22;
    let html = '';
    host.className = 'sp-pts fw-0';
    for (let i = 0; i < n; i++) {
      const star = i % 4 === 3;
      const a = (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.5;
      const dist = 70 + rand() * 140, d = 2440 + rand() * 120, t = 500 + rand() * 900;
      const e = E[Math.floor(rand() * E.length)], r = (rand() < 0.5 ? -1 : 1) * (900 + rand() * 900);
      const spin = !star && rand() < 0.35;
      const z = star ? 9 + rand() * 7 : 17 + rand() * 11;
      const es = 0.35 + 0.45 * (Math.min(t, 1400) - 500) / 900;
      let die = d + t * (0.55 + rand() * 0.5) + rand() * 300;
      die = Math.min(die, 3450 - 420 - rand() * 120);
      html += `<div class="sp-pt${star ? ' sp-star' : ''}${spin ? ' sp-spin' : ''}" style="--dx:${(Math.cos(a) * dist).toFixed(1)}px;--dy:${(Math.sin(a) * dist * 1.1).toFixed(1)}px;--r:${r.toFixed(0)}deg;--z:${z.toFixed(1)}px;--t:${t.toFixed(0)}ms;--d:${d.toFixed(0)}ms;--die:${die.toFixed(0)}ms;--es:${es.toFixed(2)};--e:${e};--c:${C[i % C.length]}"><svg viewBox="0 0 24 24">${star ? STAR : ICONS[Math.floor(rand() * ICONS.length)]}</svg></div>`;
    }
    host.innerHTML = html;
  }

  function loadCss(href) {
    const have = document.querySelector(`link[data-fxs]`);
    if (have) return have.dataset.ready ? Promise.resolve() : new Promise((ok) => have.addEventListener('load', ok, { once: true }));
    return new Promise((ok, fail) => {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = href;
      l.dataset.fxs = '';
      l.onload = () => { l.dataset.ready = '1'; ok(); };
      l.onerror = fail;
      document.head.append(l);
    });
  }

  /* parts the app takes away when their last animation ends; here they hide
     from that moment on the splash clock, so scrolling back brings them back */
  const GONE = { 'sp-away': '.sp-lplane', 'sp-fade': '.sp-larcs', 'sp-zipa': '.sp-zip', 'sp-zipb': '.sp-zip', 'sp-blink': '.sp-pt', 'sp-implode': '.sp-pt', 'sp-zip': '.sp-pt' };

  async function mount(host, { sky, css }) {
    await loadCss(css);
    iris();
    const stage = document.createElement('div');
    stage.className = 'fxs-stage';
    stage.setAttribute('aria-hidden', 'true');
    const root = document.createElement('div');
    root.className = 'fxs';
    root.innerHTML = MARKUP;
    const rand = rng(20261202);
    stars(root, rand);
    burst(root, rand);
    const dark = () => document.body.classList.contains('dark');
    const img = root.querySelector('.sp-baked');
    img.src = dark() ? sky.dark : sky.light;
    try { await img.decode(); } catch (_) { /* the gradient sky shows instead */ }
    stage.append(root);
    host.append(stage);

    const fit = () => stage.style.setProperty('--k', String(host.clientWidth / W));
    fit();
    if ('ResizeObserver' in window) new ResizeObserver(fit).observe(host);

    /* every animation, paused; collected again after a theme change, since parts
       that only one theme shows (the shooting star, the white FX) come and go */
    let anims = [];
    const collect = () => {
      anims = root.getAnimations({ subtree: true }).map((a) => {
        a.pause();
        const el = a.effect && a.effect.target;
        const name = a.animationName;
        const goneSel = GONE[name];
        const gone = goneSel && el ? el.closest(goneSel) : null;
        const end = gone ? a.effect.getComputedTiming().endTime : Infinity;
        return { a, glide: name === 'sp-breath', gone, end };
      });
    };
    collect();

    let last = 0;
    function set(ms) {
      last = ms;
      const own = ms - LEAD;
      root.classList.toggle('sp-iris', own >= IRIS_AT);
      for (const x of anims) {
        x.a.currentTime = x.glide ? ms : own;
        if (x.gone) x.gone.style.visibility = own >= x.end ? 'hidden' : '';
      }
    }
    window.addEventListener('themechange', () => {
      img.src = dark() ? sky.dark : sky.light;
      requestAnimationFrame(() => { collect(); set(last); });
    });
    set(0);
    return { set, duration: DURATION, root };
  }

  window.FxSplash = { mount, duration: DURATION };
})();
