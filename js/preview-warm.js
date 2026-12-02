/* preview-warm.js - fetch hover-preview media ahead of time, while the page is
   idle, so a hover plays at once instead of showing a grey frame while the
   next clip downloads.

   Order: the first item of every preview after the page settles; a whole
   preview list once its card or row comes near the screen; and a hovered
   list jumps to the front. One file at a time, low priority, paused while the
   tab is hidden, capped at BUDGET. Desktop with hover only (phones have no
   hover previews), and skipped on data saver or a slow connection. */
(function () {
  function init() {
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const conn = navigator.connection || {};
    if (!canHover || conn.saveData || /(^|-)(2g|3g)$/.test(conn.effectiveType || '')) return;

    const BUDGET = 40 * 1024 * 1024;
    const done = new Set();
    const queue = [];
    const keep = []; /* decoded images stay referenced so the memory cache holds them */
    let used = 0;
    let busy = false;

    const hosts = [...document.querySelectorAll('[data-preview], [data-svc-preview]')];
    const itemsOf = (el) => {
      let list = [];
      try { list = JSON.parse(el.dataset.preview || el.dataset.svcPreview || '[]'); } catch (_) { list = []; }
      return list.filter((i) => (i.t === 'image' || i.t === 'video') && i.s).map((i) => ({ t: i.t, s: i.s }));
    };

    function enqueue(items, front) {
      const fresh = items.filter((i) => !done.has(i.s) && !queue.some((q) => q.s === i.s));
      if (front) {
        for (let k = fresh.length - 1; k >= 0; k--) {
          const at = queue.findIndex((q) => q.s === fresh[k].s);
          if (at >= 0) queue.splice(at, 1);
          queue.unshift(fresh[k]);
        }
      } else {
        queue.push(...fresh);
      }
      pump();
    }

    async function warm(item) {
      done.add(item.s);
      if (item.t === 'image') {
        const img = new Image();
        img.decoding = 'async';
        img.src = item.s;
        keep.push(img);
        await img.decode().catch(() => {});
        return;
      }
      /* read the whole clip so it lands in the HTTP cache, without holding it */
      const res = await fetch(item.s, { priority: 'low', credentials: 'same-origin' });
      if (!res.ok || !res.body) return;
      const reader = res.body.getReader();
      for (;;) {
        const { done: end, value } = await reader.read();
        if (end) break;
        used += value.byteLength;
        if (used > BUDGET) { reader.cancel().catch(() => {}); break; }
      }
    }

    const whenIdle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 200));
    function pump() {
      if (busy || !queue.length || used > BUDGET || document.hidden) return;
      busy = true;
      whenIdle(async () => {
        const item = queue.shift();
        try { if (item) await warm(item); } catch (_) { /* a failed warm only costs the head start */ }
        busy = false;
        pump();
      });
    }
    document.addEventListener('visibilitychange', pump);

    /* a hover moves that list to the front, so the clip after the first is ready */
    hosts.forEach((h) => h.addEventListener('pointerenter', () => enqueue(itemsOf(h), true)));

    function start() {
      enqueue(hosts.map((h) => itemsOf(h)[0]).filter(Boolean));
      if (!('IntersectionObserver' in window)) return;
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          io.unobserve(e.target);
          enqueue(itemsOf(e.target));
        });
      }, { rootMargin: '600px 0px' });
      hosts.forEach((h) => io.observe(h));
    }
    /* wait for the page itself to finish loading, then give it a moment */
    if (document.readyState === 'complete') setTimeout(start, 1500);
    else window.addEventListener('load', () => setTimeout(start, 1500), { once: true });
  }

  if (window.__domReady) init();
  else document.addEventListener('dom:ready', init, { once: true });
})();
