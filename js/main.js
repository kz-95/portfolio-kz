/* main.js - GSAP, Lenis, cursor, preloader, hero arch shader, ZEN field loader */
import { createContext, createProgram, createQuad, fitCanvas, sizeWatcher, themeColors, toLinear, visibleLoop, QUAD_VS } from './gl.js?v=50';

if (window.__domReady) initAll();
else document.addEventListener('dom:ready', initAll, { once: true });

function initAll() {
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  const hasGSAP = typeof gsap !== 'undefined';
  let menuOpen = false;

  if (hasGSAP && typeof ScrollTrigger !== 'undefined') gsap.registerPlugin(ScrollTrigger);
  if (hasGSAP && typeof Flip !== 'undefined') gsap.registerPlugin(Flip);

  /* Lenis smooth scroll */
  let lenis = null;
  if (!prefersReduced && typeof Lenis !== 'undefined' && hasGSAP) {
    lenis = new Lenis({
      lerp: 0.1,
      smoothWheel: true,
      syncTouch: true
    });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    window.__lenis = lenis;
  }

  function scrollToTarget(target) {
    if (lenis) { lenis.scrollTo(target, { offset: 0, duration: 1.4 }); return; }
    const behavior = prefersReduced ? 'auto' : 'smooth';
    if (typeof target === 'string') document.querySelector(target)?.scrollIntoView({ behavior });
    else window.scrollTo({ top: target, behavior });
  }

  /* split hero name into chars */
  document.querySelectorAll('.split-chars').forEach((el) => {
    const text = el.textContent;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = [...text].map((c) =>
      `<span class="char">${c === ' ' ? '&nbsp;' : c}</span>`
    ).join('');
  });

  /* preloader + hero intro */
  const preloader = document.querySelector('.preloader');

  function heroIntro() {
    if (!hasGSAP) return;
    const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
    tl.fromTo('.hero__name .char',
        { yPercent: 115, rotate: 8 },
        { yPercent: 0, rotate: 0, duration: 1.2, stagger: 0.035 })
      .fromTo('.hero-arch',
        { clipPath: 'inset(100% 0 0 0)' },
        { clipPath: 'inset(0% 0 0 0)', duration: 1.4, ease: 'power3.inOut' }, 0.15)
      .fromTo('.hero__eyebrow, .hero__tag, .hero__actions',
        { y: 28, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: 0.9, stagger: 0.12 }, 0.55)
      .fromTo('.hero__foot',
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.9 }, 1.0)
      .fromTo('.nav',
        { y: -24, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: 0.8 }, 0.8);
  }

  if (preloader && hasGSAP && !prefersReduced) {
    gsap.set('.nav, .hero__eyebrow, .hero__tag, .hero__actions, .hero__foot', { autoAlpha: 0 });
    gsap.set('.hero__name .char', { yPercent: 115 });

    const num = preloader.querySelector('.preloader__num');
    const count = { v: 0 };
    const tl = gsap.timeline();
    tl.to(count, {
        v: 100, duration: 1.25, ease: 'power2.inOut',
        onUpdate: () => (num.textContent = Math.round(count.v)),
      })
      .to('.preloader__inner', { yPercent: -40, autoAlpha: 0, duration: 0.45, ease: 'power2.in' })
      .to('.preloader__curtain', { scaleY: 1, duration: 0.5, ease: 'power3.inOut' }, '-=0.25')
      .to(preloader, { yPercent: -100, duration: 0.7, ease: 'power3.inOut' })
      .set(preloader, { display: 'none' })
      .add(heroIntro, '-=0.55');
  } else {
    if (preloader) preloader.style.display = 'none';
    if (hasGSAP && !prefersReduced) heroIntro();
  }

  /* scroll reveals */
  if (hasGSAP && typeof ScrollTrigger !== 'undefined' && !prefersReduced) {
    document.querySelectorAll('.reveal-up').forEach((el) => {
      gsap.fromTo(el,
        { y: 44, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: 1, ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 88%' } });
    });

    document.querySelectorAll('.reveal-fade').forEach((el) => {
      gsap.fromTo(el,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 1.2, ease: 'power2.out',
          scrollTrigger: { trigger: el, start: 'top 90%' } });
    });

    /* masked line titles */
    document.querySelectorAll('.line-mask').forEach((mask) => {
      /* the greeting line is driven by hacker-decode; a yPercent reveal on top
         of it leaves it translated one line down and overlapping the next line */
      if (mask.classList.contains('line-mask--static')) return;
      const inner = mask.querySelector('.line-inner');
      if (!inner) return;
      gsap.fromTo(inner,
        { yPercent: 110 },
        { yPercent: 0, duration: 1.1, ease: 'power4.out',
          scrollTrigger: { trigger: mask, start: 'top 88%' } });
    });

    /* parallax mockups */
    document.querySelectorAll('[data-parallax]').forEach((el) => {
      const amount = parseFloat(el.dataset.parallax) || 0;
      gsap.fromTo(el, { y: -amount }, {
        y: amount, ease: 'none',
        scrollTrigger: {
          trigger: el.closest('section') || el,
          start: 'top bottom', end: 'bottom top', scrub: 1.2
        },
      });
    });

    /* hero arch drifts slower */
    gsap.to('.hero-arch', {
      yPercent: 18, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
    });

    /* stat counters */
    document.querySelectorAll('[data-count]').forEach((el) => {
      const target = parseInt(el.dataset.count, 10);
      if (isNaN(target)) return;
      const suffix = el.dataset.suffix || '';
      const obj = { v: 0 };
      ScrollTrigger.create({
        trigger: el, start: 'top 90%', once: true,
        onEnter: () =>
          gsap.to(obj, {
            v: target, duration: 1.6, ease: 'power2.out',
            onUpdate: () => (el.textContent = Math.round(obj.v) + suffix),
            onComplete: () => { if (suffix) el.textContent = target + suffix; },
          }),
      });
    });

    /* footer outline name slides in */
    gsap.fromTo('.footer__big', { xPercent: 6 }, {
      xPercent: -6, ease: 'none',
      scrollTrigger: { trigger: '.footer', start: 'top bottom', end: 'bottom bottom', scrub: 1 },
    });
  }

  /* nav: invert over dark sections, hide on scroll down */
  const navEl = document.querySelector('.nav');
  const darkSections = document.querySelectorAll('.case, .contact');
  if (navEl && hasGSAP && typeof ScrollTrigger !== 'undefined' && !prefersReduced) {
    let navHidden = false;
    ScrollTrigger.create({
      onUpdate(self) {
        if (menuOpen) return;
        const shouldHide = self.direction === 1 && window.scrollY > 240;
        if (shouldHide !== navHidden) {
          navHidden = shouldHide;
          gsap.to(navEl, { yPercent: shouldHide ? -185 : 0, duration: 0.5, ease: 'power3.out', overwrite: 'auto' });
        }
      },
    });
  }
  if (navEl) {
    if (hasGSAP && typeof ScrollTrigger !== 'undefined' && !prefersReduced) {
      darkSections.forEach((sec) => {
        ScrollTrigger.create({
          trigger: sec, start: 'top 56px', end: 'bottom 56px',
          onToggle: (self) => navEl.classList.toggle('nav--inverse', self.isActive),
        });
      });
    } else {
      const checkNav = () => {
        const overDark = [...darkSections].some((sec) => {
          const r = sec.getBoundingClientRect();
          return r.top <= 56 && r.bottom >= 56;
        });
        navEl.classList.toggle('nav--inverse', overDark);
      };
      window.addEventListener('scroll', checkNav, { passive: true });
      checkNav();
    }
  }

  /* anchor scrolling */
  document.querySelectorAll('[data-scroll]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href');
      if (!href || !href.startsWith('#')) return;
      e.preventDefault();
      closeMenu();
      scrollToTarget(href);
    });
  });
  document.querySelector('[data-scroll-top]')?.addEventListener('click', () => scrollToTarget(0));

  /* mobile menu */
  const burger = document.querySelector('.nav__burger');
  const menu = document.querySelector('.menu');

  function openMenu() {
    menuOpen = true;
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', 'Close menu');
    menu.style.visibility = 'visible';
    menu.setAttribute('aria-hidden', 'false');
    lenis?.stop();
    if (hasGSAP) {
      /* FIX #6: reset menu links before animating to prevent stale states */
      gsap.set('.menu__links a', { clearProps: 'all' });
      gsap.timeline()
        .to(menu, { clipPath: 'inset(0 0 0% 0)', duration: 0.6, ease: 'power3.inOut' })
        .fromTo('.menu__links a', { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.07, duration: 0.6, ease: 'power3.out' }, '-=0.2')
        .fromTo('.menu__foot', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, '-=0.3');
    } else {
      menu.style.clipPath = 'inset(0 0 0% 0)';
    }
  }

  function closeMenu() {
    if (!menuOpen) return;
    menuOpen = false;
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Open menu');
    menu.setAttribute('aria-hidden', 'true');
    lenis?.start();
    if (hasGSAP) {
      gsap.to(menu, {
        clipPath: 'inset(0 0 100% 0)', duration: 0.5, ease: 'power3.inOut',
        onComplete: () => {
          menu.style.visibility = 'hidden';
          /* FIX #6: reset after close */
          gsap.set('.menu__links a', { clearProps: 'all' });
        },
      });
    } else {
      menu.style.clipPath = 'inset(0 0 100% 0)';
      menu.style.visibility = 'hidden';
    }
  }

  burger?.addEventListener('click', () => (menuOpen ? closeMenu() : openMenu()));

  /* custom cursor - FIX #1, #2 */
  if (!isTouch && hasGSAP && !prefersReduced) {
    const cursor = document.querySelector('.cursor');
    const dot = cursor?.querySelector('.cursor__dot');
    const ring = cursor?.querySelector('.cursor__ring');
    const label = cursor?.querySelector('.cursor__label');

    if (cursor && dot && ring) {
      gsap.set([dot, ring], { x: -100, y: -100 });

      const dotX = gsap.quickTo(dot, 'x', { duration: 0.12, ease: 'power2.out' });
      const dotY = gsap.quickTo(dot, 'y', { duration: 0.12, ease: 'power2.out' });
      const ringX = gsap.quickTo(ring, 'x', { duration: 0.45, ease: 'power3.out' });
      const ringY = gsap.quickTo(ring, 'y', { duration: 0.45, ease: 'power3.out' });

      window.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        if (!cursor.classList.contains('is-active')) {
          /* first real mouse move: jump there, then follow */
          gsap.set([dot, ring], { x: e.clientX, y: e.clientY });
          cursor.classList.add('is-active');
          document.documentElement.classList.add('has-cursor');
        }
        dotX(e.clientX); dotY(e.clientY);
        ringX(e.clientX); ringY(e.clientY);
      }, { passive: true });
      document.documentElement.addEventListener('mouseleave', () => cursor.classList.remove('is-active'));

      /* Cursor state follows whatever the pointer is over, worked out on each
         pointerover, so elements made later (overlays and their cards) and
         labels such as the theme toggle get it too. A caret over text fields
         (and the captions that focus them), VIEW or DRAG where data-cursor
         asks, LINK for links that open a new tab, CLICK for anything else. */
      const TEXT = 'input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"], textarea, [contenteditable="true"]';
      const CLICKABLE = 'a, button, label, summary, select, [role="button"], input[type="checkbox"], input[type="radio"], .work-card, .work-expanded__other-card';
      const BIG = { view: 'VIEW', drag: 'DRAG' };
      const isText = (el) => el.matches(TEXT) || (el.tagName === 'LABEL' && !!el.control && el.control.matches(TEXT));
      let current = null;
      const setState = (el) => {
        if (el === current) return;
        current = el;
        cursor.classList.remove('is-view', 'is-hover', 'is-text');
        if (label) label.textContent = '';
        if (!el) return;
        if (isText(el)) {
          cursor.classList.add('is-text');
          return;
        }
        if (BIG[el.dataset.cursor]) {
          cursor.classList.add('is-view');
          if (label) label.textContent = BIG[el.dataset.cursor];
          return;
        }
        cursor.classList.add('is-hover');
        if (label) {
          const isExternal = el.getAttribute('target') === '_blank'
            || el.getAttribute('rel') === 'noopener'
            || el.dataset.serviceTarget === '_blank';
          label.textContent = isExternal ? 'LINK' : 'CLICK';
        }
      };
      document.addEventListener('pointerover', (e) => {
        if (e.pointerType !== 'mouse') return;
        setState(e.target.closest?.(`${TEXT}, [data-cursor], ${CLICKABLE}`) || null);
      }, { passive: true });
      /* an overlay closing under a still pointer removes the hovered element */
      window.addEventListener('pointermove', () => {
        if (current && !current.isConnected) setState(null);
      }, { passive: true });
      document.documentElement.addEventListener('mouseleave', () => setState(null));
    }
  }

  /* magnetic buttons - FIX #7: verify touch guard */
  if (!isTouch && hasGSAP && !prefersReduced) {
    document.querySelectorAll('[data-magnetic], [data-magnetic-strong]').forEach((el) => {
      /* FIX #7: early return if touch (extra safety) */
      if (window.matchMedia('(pointer: coarse)').matches) return;

      const strength = el.hasAttribute('data-magnetic-strong') ? 0.35 : 0.25;
      const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });
      const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        xTo((e.clientX - r.left - r.width / 2) * strength);
        yTo((e.clientY - r.top - r.height / 2) * strength);
      });
      el.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
    });
  }

  /* KL clock */
  const clockFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  function tickClock() {
    const t = clockFmt.format(new Date());
    document.querySelectorAll('.js-clock').forEach((el) => (el.textContent = t));
  }
  tickClock();
  setInterval(tickClock, 1000);

  /* hero arch shader */
  initArch(prefersReduced, isTouch);
  /* about panel: ZEN made of code glyphs (lazy, near viewport) */
  initZenField(prefersReduced, isTouch);
}

async function initArch(prefersReduced, isTouch) {
  if (prefersReduced) return;
  const canvas = document.querySelector('.hero-arch__canvas');
  if (!canvas) return;
  const holder = canvas.parentElement;
  const gl = createContext(canvas);
  if (!gl) return;

  const ARCH_FS = /* glsl */ `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif
      varying vec2 vUv;
      uniform float uTime;
      uniform vec2 uMouse;
      uniform float uAspect;
      uniform vec3 uAccent;
      uniform vec3 uBg;
      uniform vec3 uText;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1, 0)), f.x),
          mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = r * p * 2.0 + vec2(1.7, 4.6);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv;
        vec2 p = vec2(uv.x * uAspect, uv.y);
        float t = uTime * 0.07;
        vec2 m = (uMouse - 0.5) * 0.45;

        float q = fbm(p * 1.7 + t + m);
        float r = fbm(p * 1.7 + q * 1.5 - t * 0.7);
        float v = fbm(p * 2.3 + r * 1.9 + m * 0.6);

        /* palette derived from theme: bg -> accent -> deep accent/text */
        vec3 cLo   = mix(uBg, uAccent, 0.12);
        vec3 cMid  = mix(uBg, uAccent, 0.70);
        vec3 cHi   = uAccent;
        vec3 cDeep = mix(uAccent, uText, 0.55) * 0.55;

        vec3 col = mix(cLo, cMid, smoothstep(0.08, 0.5, q));
        col = mix(col, cHi, smoothstep(0.28, 0.72, r) * 0.92);
        col = mix(col, cDeep, smoothstep(0.48, 0.95, v) * 0.80);
        col = mix(col, cDeep, smoothstep(0.72, 1.0, v * r) * 0.45);
        col = mix(col, cHi, smoothstep(0.55, 0.0, uv.y) * 0.30);

        col += (uAccent - 0.5) * 0.10 * smoothstep(0.55, 1.0, uv.y) * (0.5 + 0.5 * sin(t * 2.0));

        col += (hash(uv * vec2(1840.0, 1200.0) + uTime) - 0.5) * 0.05;

        /* iridescent rainbow blend at bottom: accent -> bg gradient */
        vec2 u = vec2((vUv.x * 2.0 - 1.0) * uAspect, vUv.y * 2.0 - 1.0);
        float a2 = 0.0, d2 = 0.0;
        for (float i = 0.0; i < 8.0; i++) {
          d2 += sin(i * u.y + a2);
          a2 += cos(i - d2 + 0.5 * uTime * 0.5 - a2 * u.x);
        }
        vec3 ic;
        ic.xy = 0.4 + 0.6 * cos(u * vec2(d2, a2));
        ic.z  = 0.5 + 0.5 * cos(a2 + d2);
        vec4 io;
        io.xyz = ic;
        io = cos(0.5 + 0.5 * cos(vec4(d2, a2, 2.5, 0.0)) * io);

        float lum = dot(io.rgb, vec3(0.299, 0.587, 0.114));
        vec3 iridescent = mix(uAccent * 0.6, uBg, lum * 1.2);
        iridescent = mix(iridescent, uBg, smoothstep(0.4, 0.8, lum) * 0.6);

        /* blend: bottom 50% = iridescent, top = original flow-field */
        float ib = smoothstep(0.0, 0.5, uv.y);
        col = mix(iridescent, col, ib);

        gl_FragColor = vec4(col, 1.0);
      }`;
  /* GPU objects; made again if the phone takes the context away and returns it */
  let prog, quad, lost = false;
  const initGL = () => {
    prog = createProgram(gl, QUAD_VS, ARCH_FS);
    quad = createQuad(gl);
  };
  try {
    initGL();
  } catch (err) {
    console.warn('[arch]', err);
    return; /* the CSS gradient under the canvas stays */
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    canvas.classList.remove('is-on');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      initGL();
      lost = false;
      canvas.classList.add('is-on');
    } catch (err) {
      console.warn('[arch]', err);
    }
  });

  const archColors = () => {
    const c = themeColors();
    return { accent: toLinear(c.accent), bg: toLinear(c.bg), text: toLinear(c.text) };
  };
  let colors = archColors();
  window.addEventListener('themechange', () => { colors = archColors(); });

  const maxDpr = isTouch ? 1.25 : 1.5;
  const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
  if (!isTouch) {
    window.addEventListener('pointermove', (e) => {
      mouse.tx = e.clientX / window.innerWidth;
      mouse.ty = 1 - e.clientY / window.innerHeight;
    }, { passive: true });
  }

  const size = sizeWatcher(holder);
  visibleLoop(holder, (t) => {
    if (lost) return;
    if (size.take()) fitCanvas(gl, canvas, holder, maxDpr);
    mouse.x += (mouse.tx - mouse.x) * 0.04;
    mouse.y += (mouse.ty - mouse.y) * 0.04;
    prog.use();
    prog.set('uTime', t);
    prog.set('uMouse', [mouse.x, mouse.y]);
    prog.set('uAspect', canvas.width / canvas.height);
    prog.set('uAccent', colors.accent);
    prog.set('uBg', colors.bg);
    prog.set('uText', colors.text);
    quad.draw(prog);
  });

  canvas.classList.add('is-on');
}

function initZenField(prefersReduced, isTouch) {
  const panel = document.querySelector('.zen-panel');
  const canvas = panel?.querySelector('.zen-field');
  if (!canvas) return;
  /* start building only when the panel is close, so the hero loads first */
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    import('./zen-field.js?v=50')
      .then((m) => m.mountZenField(panel, canvas, { prefersReduced, isTouch }))
      .catch((err) => console.warn('[zen-field]', err));
  }, { rootMargin: '600px 0px' });
  io.observe(panel);
}
