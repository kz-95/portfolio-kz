/* a11y.js - keyboard support shared by the overlay triggers and the overlays.

   Pressables: an element with role="button" that is not a native control
   (work cards, the case-study stages, service rows) acts like a real button.
   Enter presses it on keydown, Space on keyup, and Space never scrolls the
   page. A press is a plain click(), so each module keeps one click path.

   window.__modal: the work, service and contact overlays are modal. open()
   makes everything outside the overlay inert, so Tab and screen readers stay
   inside it, and remembers the element that opened it. close() lifts that and
   hands focus back to the opener. Overlays can stack (the router can open one
   over another); the top one is the live one. */
(function () {
  /* ── pressables ──────────────────────────────────────────── */

  const PRESSABLE = '[role="button"]:not(button, a, input, select, textarea, summary)';
  const isSpace = (e) => e.key === ' ' || e.key === 'Spacebar';
  let spaceDown = null;   /* the pressable Space went down on */

  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const el = e.target;
    if (!(el instanceof Element) || !el.matches(PRESSABLE)) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) el.click();
    } else if (isSpace(e)) {
      e.preventDefault();
      spaceDown = el;
    }
  });

  document.addEventListener('keyup', (e) => {
    if (!isSpace(e)) return;
    const el = spaceDown;
    spaceDown = null;
    /* released where it went down, as a native button does */
    if (el && el === e.target) {
      e.preventDefault();
      el.click();
    }
  });

  /* focus moving away mid-press cancels it */
  document.addEventListener('focusout', (e) => {
    if (e.target === spaceDown) spaceDown = null;
  });

  /* ── modal overlays ──────────────────────────────────────── */

  const stack = [];     /* { el, opener }, the last one is live */
  let inerted = [];     /* only what this module made inert */

  function applyInert() {
    inerted.forEach((el) => { el.inert = false; });
    inerted = [];
    const top = stack[stack.length - 1];
    if (!top) return;
    /* every sibling of the overlay and of each of its ancestors, up to <body> */
    for (let node = top.el; node.parentElement && node !== document.body; node = node.parentElement) {
      for (const sib of node.parentElement.children) {
        if (sib === node || sib.inert || sib.matches('script, style, link, template')) continue;
        sib.inert = true;
        inerted.push(sib);
      }
    }
  }

  /* opener: the element focus goes back to on close (null for none, as when
     the router opens an overlay from the address bar) */
  function open(el, opener) {
    if (!el) return;
    if (!stack.some((m) => m.el === el)) {
      stack.push({ el, opener: opener instanceof HTMLElement ? opener : null });
    }
    applyInert();
  }

  function close(el) {
    const i = stack.findIndex((m) => m.el === el);
    if (i === -1) return;
    const [m] = stack.splice(i, 1);
    applyInert();
    /* a nested overlay hands focus back to the one under it, which is live again */
    const target = m.opener;
    if (target && target.isConnected && !target.closest('[inert]')) {
      target.focus({ preventScroll: true });
    }
  }

  /* move focus into an overlay without scrolling the page under it */
  function focusIn(el) {
    if (el && typeof el.focus === 'function') el.focus({ preventScroll: true });
  }

  /* click-outside-to-close: only when the press goes down on the backdrop AND
     comes up on it. A press that starts in the dialog (selecting text, dragging
     a range) and ends outside never closes it, and a click or a release alone
     never does. The release is hit-tested where it happens, because a touch
     press keeps reporting to the element it started on. */
  function dismissOnBackdrop(backdrop, onDismiss) {
    let pressed = null;
    backdrop.addEventListener('pointerdown', (e) => {
      pressed = e.isPrimary && e.button === 0 && e.target === backdrop ? e.pointerId : null;
    });
    window.addEventListener('pointerup', (e) => {
      if (pressed === null || e.pointerId !== pressed) return;
      pressed = null;
      if (document.elementFromPoint(e.clientX, e.clientY) === backdrop) onDismiss();
    });
    window.addEventListener('pointercancel', (e) => {
      if (e.pointerId === pressed) pressed = null;
    });
  }

  window.__modal = { open, close, focusIn, dismissOnBackdrop };
})();
