/* render.js - populates DOM from window.__data */
document.addEventListener('data:ready', (e) => renderAll(e.detail));

/* data.js starts its fetch before this file is parsed. Script parsing yields
   between <script> tags, so a cached data.json can resolve - and fire
   'data:ready' - before the listener above exists, leaving the page blank.
   If the data already landed, render it now. */
if (window.__data) renderAll(window.__data);

let rendered = false;
function renderAll(d) {
  if (!d || rendered) return;
  rendered = true;

  setTheme(d.theme);
  setMeta(d.meta);
  renderNav(d.nav, d.global);
  renderHero(d.hero, d.global);
  renderBand(d.bandText);
  renderCaseStudy(d.caseStudy);
  renderCaseStudy2(d.caseStudy2);
  renderWorks(d.works, S.works);
  renderWorks(d.tooling, S.tooling);
  renderAbout(d.about);
  renderServices(d.services);
  renderContact(d.contact, d.global);
  renderFooter(d.footer, d.global);
  renderSectionThemes(d.sections);
  renderHiddenContainers();
  startClock(d.global.timezoneIANA);

  /* The interaction modules (work-detail, work-cards, service-detail, ...) are
     parsed after this file and subscribe to 'dom:ready'. If we render during
     parsing, those listeners do not exist yet - so hold the event until the
     document is parsed and every module has subscribed. */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', fireDomReady, { once: true });
  } else {
    fireDomReady();
  }
}

function fireDomReady() {
  /* main.js is a module and can finish loading after this fires (its imports
     are fetched after parsing ends), so it checks this flag as well */
  window.__domReady = true;
  document.dispatchEvent(new CustomEvent('dom:ready'));
}

/* theme CSS custom properties (day + night driven by data.json) */
const THEME_VARS = {
  paper: '--paper', stone: '--stone', ink: '--ink', inkSoft: '--ink-soft',
  accent: '--accent', accentDeep: '--accent-deep', accentLite: '--accent-lite',
  muted: '--muted', line: '--line', linePaper: '--line-paper', geoColor: '--geo-color',
  onAccent: '--on-accent',
};

function setTheme(t) {
  if (!t) return;
  /* back-compat: a flat object (no day/night) is treated as the day palette */
  const day = t.day || t;
  const night = t.night || null;

  const root = document.documentElement.style;
  for (const [key, cssVar] of Object.entries(THEME_VARS)) {
    if (day[key]) root.setProperty(cssVar, day[key]);
  }

  if (night) {
    const decls = Object.entries(THEME_VARS)
      .filter(([key]) => night[key])
      .map(([key, cssVar]) => `${cssVar}:${night[key]}`)
      .join(';');
    let el = document.getElementById('theme-night');
    if (!el) {
      el = document.createElement('style');
      el.id = 'theme-night';
      document.head.appendChild(el);
    }
    el.textContent = `body.dark{${decls}}`;
  }
}

/* meta tags */
function setMeta(m) {
  if (!m) return;
  document.title = m.title || document.title;
  const setMetaTag = (name, content, isProperty) => {
    if (!content) return;
    const attr = isProperty ? 'property' : 'name';
    let el = document.querySelector(`meta[${attr}="${name}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, name);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };
  setMetaTag('description', m.description);
  setMetaTag('og:title', m.ogTitle, true);
  setMetaTag('og:description', m.ogDescription, true);
}

/* nav */
function renderNav(nav, g) {
  if (!nav) return;
  const logo = qs(S.navLogo);
  if (logo) logo.innerHTML = `${esc(nav.logo)}<sup>\u00a9</sup>`;
  const links = qs(S.navLinks);
  if (links && nav.links) {
    links.innerHTML = nav.links.map(l =>
      `<a href="${esc(l.href)}" data-scroll>${esc(l.label)}</a>`
    ).join('');
  }
  const cta = qs(S.navCta);
  if (cta && nav.cta) {
    cta.setAttribute('href', nav.cta.href);
    cta.innerHTML = `${esc(nav.cta.label)} <span class="btn-pill__arrow">\u2192</span>`;
    cta.setAttribute('data-contact-cta', '');
  }
}

/* hero */
function renderHero(h, g) {
  if (!h) return;
  const eyebrow = qs(S.heroEyebrow);
  if (eyebrow) eyebrow.textContent = h.eyebrow;
  const name = qs(S.heroName);
  if (name) {
    const indent = h.nameLine2 ? ' hero__line--indent' : '';
    name.innerHTML = `
      <span class="hero__line"><span class="split-chars">${esc(h.nameLine1)}</span></span>
      <span class="hero__line${indent}"><span class="split-chars">${esc(h.nameLine2 || '')}</span><span class="hero__star" aria-hidden="true">\u25c6</span></span>`;
  }
  const tag = qs(S.heroTag);
  if (tag) tag.innerHTML = `<em>${esc(h.tag)}</em>`;
  const actions = qs(S.heroActions);
  if (actions) {
    actions.innerHTML = '';
    if (h.ctaPrimary) {
      const a = document.createElement('a');
      a.className = 'btn-pill btn-pill--solid';
      a.href = h.ctaPrimary.href;
      a.setAttribute('data-magnetic', '');
      a.setAttribute('data-contact-cta', '');
      a.innerHTML = `${esc(h.ctaPrimary.label)} <span class="btn-pill__arrow">\u2192</span>`;
      actions.appendChild(a);
    }
    if (h.ctaSecondary) {
      const a = document.createElement('a');
      a.className = 'btn-pill btn-pill--ghost';
      a.href = h.ctaSecondary.href;
      a.setAttribute('data-scroll', '');
      a.setAttribute('data-magnetic', '');
      a.innerHTML = `${esc(h.ctaSecondary.label)} <span class="btn-pill__arrow">\u2193</span>`;
      actions.appendChild(a);
    }
  }
  const avail = qs(S.heroAvail);
  if (avail && g) {
    if (g.availability) {
      avail.innerHTML = `<span class="pulse-dot" aria-hidden="true"></span><span class="mono">${esc(g.availability)}</span>`;
    } else {
      avail.innerHTML = '';
    }
  }
  const scroll = qs(S.heroScroll);
  if (scroll) {
    scroll.innerHTML = `${esc(h.scrollText || 'SCROLL')}<span class="hero__scroll-line"></span>`;
  }
  const geo = qs(S.heroGeo);
  if (geo && g) {
    geo.innerHTML = `${esc(g.location)}\u2002\u00b7\u2002<span class="js-clock">--:--:--</span> ${esc(g.timezone)}`;
  }
}

/* band marquee */
function renderBand(text) {
  const track = qs(S.bandTrack);
  if (track && text) {
    track.innerHTML = `<span>${esc(text)}&nbsp;</span><span>${esc(text)}&nbsp;</span>`;
  }
}

/* case study */
function renderCaseStudy(cs) {
  if (!cs) return;
  /* separate label render is separate .sec-label in the head */
  /* we find the case section's specific elements */
  const caseEl = qs(S.caseSection);
  if (!caseEl) return;

  /* section label */
  const label = caseEl.querySelector(S.secLabel);
  if (label) label.textContent = cs.sectionLabel;

  /* title */
  const title = caseEl.querySelector(S.caseTitle);
  if (title) {
    title.innerHTML = `
      <span class="line-mask"><span class="line-inner">${esc(cs.titleLine1)}</span></span>
      <span class="line-mask"><span class="line-inner"><em>${esc(cs.titleLine2)}</em></span></span>`;
  }

  /* subtitle */
  const sub = caseEl.querySelector(S.caseSub);
  if (sub) sub.textContent = cs.subtitle;

  /* copy text */
  const copy = caseEl.querySelector(S.caseCopy);
  if (copy && cs.description) {
    const descP = copy.querySelector('p');
    if (descP) descP.innerHTML = cs.description;
  }

  /* points */
  const points = caseEl.querySelector(S.casePoints);
  if (points && cs.points) {
    points.innerHTML = cs.points.map((p) =>
      `<li class="reveal-up"><span class="mono">\u25b8</span> ${esc(p)}</li>`
    ).join('');
  }

  /* meta */
  const meta = caseEl.querySelector(S.caseMeta);
  if (meta && cs.meta) {
    const keys = ['ROLE','SCOPE','PLATFORM','YEAR'];
    const vals = [cs.meta.role, cs.meta.scope, cs.meta.platform, cs.meta.year];
    meta.innerHTML = keys.map((k, i) =>
      `<div><dt class="mono">${k}</dt><dd>${esc(vals[i] || '')}</dd></div>`
    ).join('');
  }

  /* cta */
  const cta = caseEl.querySelector('.btn-pill--paper');
  if (cta && cs.cta) {
    cta.href = cs.cta.url;
    cta.innerHTML = `${esc(cs.cta.label)} <span class="btn-pill__arrow">\u2197</span>`;
  }

  /* stats */
  const stats = caseEl.querySelector(S.caseStats);
  if (stats && cs.stats) {
    stats.innerHTML = cs.stats.map(s => {
      if (typeof s.value === 'string') {
        return `<div class="stat reveal-up"><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`;
      }
      const suffix = s.suffix ? ` data-suffix="${esc(s.suffix)}"` : '';
      return `<div class="stat reveal-up"><b data-count="${s.value}"${suffix}>0</b><span>${esc(s.label)}</span></div>`;
    }).join('');
  }

  /* the stage opens this case study's overlay */
  const stage = caseEl.querySelector(S.caseStage);
  if (stage) {
    stage.dataset.workId = cs.id || '';
    stage.setAttribute('aria-label', openLabel(caseName(cs)));
  }

  /* browser mockup: a still, and a video that case-studies.js scrubs with scroll */
  const url = caseEl.querySelector('.mhs-browser__url');
  if (url) url.textContent = cs.mockupUrl || '';
  const browserImg = caseEl.querySelector('.mhs-browser__img');
  if (browserImg && cs.mockupBrowser) {
    browserImg.src = cs.mockupBrowser;
    browserImg.alt = `${cs.titleLine1 || ''}${cs.titleLine2 || ''} screenshot`;
  }
  const browserVid = caseEl.querySelector('.mhs-browser__video');
  if (browserVid && cs.mockupVideo) browserVid.dataset.src = cs.mockupVideo;

  /* phone mockup: a stack of screens that change as the section scrolls */
  const stack = caseEl.querySelector('.mhs-phone__stack');
  const phones = cs.mockupPhones || (cs.mockupPhone ? [cs.mockupPhone] : []);
  if (stack) {
    stack.innerHTML = phones.map((src, i) =>
      `<img class="mhs-phone__img${i === 0 ? ' is-on' : ''}" src="${esc(src)}" alt="" loading="lazy" decoding="async">`
    ).join('');
  }

  /* live converter */
  const form = caseEl.querySelector('.fx-try');
  if (form && cs.converter) {
    form.dataset.converter = JSON.stringify(cs.converter);
    const base = form.querySelector('.fx-try__base');
    if (base) base.textContent = cs.converter.base;
    const input = form.querySelector('.fx-try__input');
    if (input && cs.converter.amount) input.value = cs.converter.amount;
    form.hidden = false;
  }
}

/* second case study (kz-skills): copy, drag-to-fix demo, glyph benchmark */
function renderCaseStudy2(cs) {
  const el = document.querySelector('.case2');
  if (!el) return;
  if (!cs) { el.remove(); return; }
  el.hidden = false;
  const label = el.querySelector(S.secLabel);
  if (label) label.textContent = cs.sectionLabel || '';
  const title = el.querySelector('.case2__title');
  if (title) {
    title.innerHTML = `
      <span class="line-mask"><span class="line-inner">${esc(cs.titleLine1 || '')}</span></span>
      <span class="line-mask"><span class="line-inner"><em>${esc(cs.titleLine2 || '')}</em></span></span>`;
  }
  const sub = el.querySelector('.case2__sub');
  if (sub) sub.textContent = cs.subtitle || '';
  const problem = el.querySelector('.case2__problem');
  if (problem) problem.textContent = cs.problem || '';
  const points = el.querySelector('.case2__points');
  if (points) points.innerHTML = (cs.points || []).map((p) => `<li class="reveal-up"><span class="mono">\u25b8</span> ${esc(p)}</li>`).join('');
  const links = el.querySelector('.case2__links');
  if (links) {
    links.innerHTML = (cs.links || []).map((l, i) =>
      `<a class="btn-pill${i === 0 ? ' btn-pill--solid' : ''}" href="${esc(l.url)}" target="_blank" rel="noopener" data-magnetic>${esc(l.label)} <span class="btn-pill__arrow">\u2197</span></a>`
    ).join('');
  }
  const note = el.querySelector('.bench__note');
  if (note) note.textContent = cs.benchNote || '';
  const rows = el.querySelector('.bench__rows');
  if (rows) rows.dataset.bench = JSON.stringify(cs.bench || []);
  renderSplash(el.querySelector('.ks-splash'), cs.splash, caseName(cs));
}

/* kz-skills splash: the text and rule sets; case-studies.js animates it.
   It opens the case study's overlay, so it is named as a button and the
   story it plays stays available as its description. */
function renderSplash(el, sp, name) {
  if (!el) return;
  if (!sp) { el.remove(); return; }
  el.setAttribute('aria-label', openLabel(name));
  const desc = el.querySelector('.ks-splash__desc');
  if (desc && sp.label) {
    desc.textContent = sp.label;
    el.setAttribute('aria-describedby', desc.id);
  }
  el.querySelector('.mhs-browser__url').textContent = sp.url || '';
  if (sp.wordmark) el.querySelector('.ks-splash__logo').src = sp.wordmark;
  el.querySelector('.ks-splash__typed').dataset.text = sp.cmd || '';
  el.querySelector('.ks-splash__out').textContent = sp.out || '';
  el.querySelector('.ks-splash__foot').dataset.done = sp.done || '';
  el.querySelector('.ks-splash__rules').innerHTML = (sp.rules || []).map((r) => `
    <li class="ks-rule" data-check="${esc(r.check)}">
      <span class="ks-rule__name"><span class="ks-rule__id">${esc(r.id)}</span> ${esc(r.name)}</span>
      <span class="ks-rule__st"><b class="ks-rule__fail">\u2717 ${esc(r.flag)}</b><b class="ks-rule__pass">\u2713 pass</b></span>
    </li>`).join('');
}

/* selected works */
/* work card grid: Selected Works and AI Tooling share the same card markup */
function renderWorks(ws, sectionSel) {
  const section = qs(sectionSel);
  if (!section) return;
  if (!ws || !ws.items || !ws.items.length) {
    section.remove();
    return;
  }
  const label = section.querySelector(S.secLabel);
  if (label && ws.sectionLabel) label.textContent = ws.sectionLabel;
  const items = ws.items;
  const grid = section.querySelector(S.worksGrid);
  if (!grid) return;
  grid.innerHTML = items.map((w, i) => {
    const maskId = `wc-mask-${esc(w.id)}`;
    const initials = esc(w.thumbInitials);
    /* the card is the button that opens the project; its year and tags
       stay available as the button's description */
    const metaId = `wc-meta-${esc(w.id)}`;
    const tagsId = `wc-tags-${esc(w.id)}`;
    /* three stacked layers: preview gallery (bottom), shade (middle),
       glass initials (top). The <i> is masked to the glyphs by the SVG mask,
       so the frosted material lands on the letters themselves. */
    return `
    <div class="work-card reveal-up" data-work-id="${esc(w.id)}" data-cursor="view"
         role="button" tabindex="0" aria-label="${escAttr(openLabel(w.title))}" aria-describedby="${metaId} ${tagsId}">
      <div class="work-card__thumb ${esc(w.thumbStyle)}${w.thumb ? ' has-still' : ''}"${previewAttr(w, 'data-preview')}>
        ${w.thumb ? `<img class="work-card__still" src="${esc(w.thumb)}" alt="" loading="lazy" decoding="async">` : ''}
        <div class="work-card__preview" aria-hidden="true"></div>
        <div class="work-card__shade" aria-hidden="true"></div>
        <span class="work-card__initials">
          <svg class="wc-svg" viewBox="0 0 200 160" aria-hidden="true" focusable="false">
            <defs>
              <mask id="${maskId}" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="160">
                <text class="wc-mask-text" x="100" y="80">${initials}</text>
              </mask>
            </defs>
            <text class="wc-outline" x="100" y="80">${initials}</text>
          </svg>
          <i class="work-card__glass" style="-webkit-mask:url(#${maskId});mask:url(#${maskId})"></i>
        </span>
      </div>
      <div class="work-card__row"><h3>${esc(w.title)}</h3><span class="mono" id="${metaId}">${esc(w.year)}</span></div>
      <p class="work-card__tags mono" id="${tagsId}">${esc(w.tags)}</p>
    </div>`;
  }).join('');
}

/* about */
function renderAbout(a) {
  if (!a) return;
  const about = qs(S.about);
  if (!about) return;

  const label = about.querySelector(S.secLabel);
  if (label) label.textContent = a.sectionLabel;

  const title = about.querySelector(S.aboutTitle);
  if (title && a.titleLines) {
    title.innerHTML = a.titleLines.map((line, i) =>
      /* line 0 is the greeting, animated by hacker-decode. Keep the yPercent
         reveal off it so the two systems don't fight and leave it translated
         one line-height down (overlapping the next line). */
      `<span class="line-mask${i === 0 ? ' line-mask--static' : ''}"><span class="line-inner">${esc(line)}</span></span>`
    ).join('\n');
  }

  const bio = about.querySelector(`${S.aboutCopy} > p`);
  if (bio) bio.innerHTML = a.bio;

  const caption = about.querySelector('.about__caption');
  if (caption) caption.textContent = a.portraitCaption;

  /* "Now building" line under the ZEN panel */
  const now = about.querySelector('.about__now');
  if (now && a.now) {
    now.innerHTML = `<span class="about__now-dot" aria-hidden="true"></span>${esc(a.now)}`;
    now.hidden = false;
  }

  const resume = about.querySelector('.about__resume');
  if (resume) {
    if (a.resume) {
      resume.href = a.resume;
      resume.textContent = a.resumeLabel || 'View résumé';
      resume.hidden = false;
    } else {
      resume.remove();
    }
  }

  const stats = about.querySelector(S.aboutStats);
  if (stats && a.stats) {
    stats.innerHTML = a.stats.map(s => {
      if (s.value === '\u221e') {
        return `<div class="stat reveal-up"><b>\u221e</b><span>${esc(s.label)}</span></div>`;
      }
      return `<div class="stat reveal-up"><b data-count="${s.value}">0</b><span>${esc(s.label)}</span></div>`;
    }).join('');
  }
}

/* services */
/* Serialise a row's media for hover preview playback.
   Service detail rows preview their gallery; external rows preview hoverMedia.
   Work cards read the same payload from data-preview. */
function previewAttr(row, attr) {
  const media = (row.gallery && row.gallery.length ? row.gallery : row.hoverMedia) || [];
  const items = media.map(m => {
    const isStr = typeof m === 'string';
    if (isStr) return { t: 'image', s: m };
    const o = { t: m.type || 'image', s: m.src || '' };
    if (m.id) o.id = m.id;          /* youtube */
    if (m.full) o.full = true;      /* play right through, no cap */
    if (m.hold) o.hold = m.hold;    /* explicit dwell (a gif knows its own length; we don't) */
    return o;
  }).filter(m => m.s || m.id);

  if (!items.length) return '';
  /* single-quoted attribute, so only apostrophes need escaping */
  const json = JSON.stringify(items).replace(/'/g, '&#39;');
  return ` ${attr || 'data-svc-preview'}='${json}'`;
}

function renderServices(s) {
  if (!s) return;
  const svc = qs(S.services);
  if (!svc) return;

  const label = svc.querySelector(S.secLabel);
  if (label) label.textContent = s.sectionLabel;

  const list = qs(S.servicesList);
  if (list && s.rows) {
    list.innerHTML = s.rows.map(row => {
      const body = `
          <span class="svc-row__idx mono">${esc(row.idx)}</span>
          <h3>${esc(row.title)}</h3>
          <p class="svc-row__tags mono"${row.behavior === 'detail' ? ` id="svc-tags-${escAttr(row.idx)}"` : ''}>${esc(row.tags)}</p>
          <span class="svc-row__arrow" aria-hidden="true">\u2192</span>`;
      const common = `class="svc-row" data-cursor="plus"${previewAttr(row)}`;
      /* the <li> keeps the list a list; the row inside is the control:
         a button for a row that opens its overlay, a link for one that leaves */
      let rowHTML;
      if (row.behavior === 'detail') {
        rowHTML = `<div ${common} data-service-id="${escAttr(row.idx)}" role="button" tabindex="0"
          aria-label="${escAttr(openLabel(row.title))}" aria-describedby="svc-tags-${escAttr(row.idx)}">${body}</div>`;
      } else if (row.behavior === 'external' && row.url) {
        const target = row.targetBlank ? ' target="_blank" rel="noopener"' : '';
        rowHTML = `<a ${common} href="${escAttr(row.url)}"${target}>${body}</a>`;
      } else {
        rowHTML = `<div ${common}>${body}</div>`;
      }
      return `<li class="services__item">${rowHTML}</li>`;
    }).join('');
  }
}

/* contact */
function renderContact(c, g) {
  if (!c) return;
  const contact = qs(S.contact);
  if (!contact) return;

  const label = contact.querySelector(S.secLabel);
  if (label) label.textContent = c.sectionLabel;

  const kicker = qs(S.contactKicker);
  if (kicker) kicker.innerHTML = `<em>${esc(c.kicker)}</em>`;

  const cta = qs(S.contactCta);
  if (cta) {
    cta.setAttribute('data-contact-cta', '');
    cta.innerHTML = `<span class="line-mask"><span class="line-inner">${esc(c.cta)}&nbsp;<span class="contact__arrow">\u2197</span></span></span>`;
  }

  /* meta */
  const meta = qs(S.contactMeta);
  if (meta) {
    const availability = c.availability || g.availability;
    meta.innerHTML = `
      <div><p class="mono">EMAIL</p><a href="mailto:${esc(c.email || g.email)}">${esc(c.email || g.email)}</a></div>
      ${availability ? `<div><p class="mono">AVAILABILITY</p><p><span class="pulse-dot" aria-hidden="true"></span> ${esc(availability)}</p></div>` : ''}
      <div><p class="mono">SOCIALS</p>
        <div class="contact__socials">${(c.socials || []).map(s =>
          `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`
        ).join('')}</div>
      </div>`;
  }
}

/* footer */
function renderFooter(f, g) {
  if (!f) return;
  const big = qs(S.footerBig);
  if (big) big.innerHTML = esc(f.outline).replace(/ /g, '&nbsp;') + '&nbsp;\u25c6';

  const bar = qs(S.footerBar);
  if (bar) {
    bar.innerHTML = `
      <p>${esc(f.copyright)}</p>
      <p class="footer__made">${esc(f.madeIn)} \u00b7 <span class="js-clock">--:--:--</span> ${esc(g.timezone)}</p>
      <button class="footer__top" data-scroll-top>Back to top \u2191</button>`;
  }
}

/* section nav-theme attributes */
function renderSectionThemes(sections) {
  if (!sections) return;
  Object.entries(sections).forEach(([key, cfg]) => {
    if (!cfg.id) return;
    const el = document.getElementById(cfg.id);
    if (el && cfg.navTheme) {
      el.setAttribute('data-nav-theme', cfg.navTheme);
    }
  });
}

/* hidden containers for work/service expansions */
function renderHiddenContainers() {
  const main = document.querySelector('main') || document.body;
  /* each overlay is a modal dialog named by the title its module renders */
  const dialog = (el, titleId) => {
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', titleId);
  };
  if (!document.querySelector('.work-expanded')) {
    const el = document.createElement('div');
    el.className = 'work-expanded';
    el.setAttribute('aria-hidden', 'true');
    dialog(el, 'work-expanded-title');
    el.innerHTML = '<div class="work-expanded__inner"></div>';
    main.appendChild(el);
  }
  if (!document.querySelector('.service-expanded')) {
    const el = document.createElement('div');
    el.className = 'service-expanded';
    el.setAttribute('aria-hidden', 'true');
    dialog(el, 'service-expanded-title');
    el.innerHTML = '<div class="service-expanded__inner"></div>';
    main.appendChild(el);
  }
  if (!document.querySelector('.contact-modal')) {
    const el = document.createElement('div');
    el.className = 'contact-modal';
    el.setAttribute('aria-hidden', 'true');
    dialog(el, 'contact-modal-title');
    const waMsg = "Hi Zen! I came across your portfolio website https://zen.kuanzhehuang.com/ and I'm interested in hiring you.";
    const waHref = `https://wa.me/60182862739?text=${encodeURIComponent(waMsg)}`;
    el.innerHTML = `
      <div class="contact-modal__backdrop"></div>
      <div class="contact-modal__panel">
        <button class="contact-modal__close" aria-label="Close">&times;</button>
        <h2 class="contact-modal__title" id="contact-modal-title">Let's talk</h2>
        <form class="contact-modal__form" novalidate>
          <div class="contact-modal__field">
            <label class="mono" for="cm-name">Name <span class="required">*</span></label>
            <input type="text" id="cm-name" name="name" placeholder="Your name" required autocomplete="name">
            <span class="contact-modal__error" data-for="name"></span>
          </div>
          <div class="contact-modal__field">
            <label class="mono" for="cm-email">Email <span class="required">*</span> <span class="contact-modal__alt">or <a href="${waHref}" target="_blank" rel="noopener">WhatsApp</a></span></label>
            <input type="email" id="cm-email" name="email" placeholder="you@example.com" required autocomplete="email">
            <span class="contact-modal__error" data-for="email"></span>
          </div>
          <input type="hidden" id="cm-subject" name="_subject">
          <input type="hidden" id="cm-body" name="message">
          <input type="text" name="_honey" style="display:none" tabindex="-1" autocomplete="off">
          <p class="contact-modal__consent">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
            <span>By clicking the button below, I agree to send Zen a message about hiring.</span>
          </p>
          <button type="submit" class="contact-modal__submit btn-pill btn-pill--solid">
            <span class="contact-modal__submit-text">Send message</span>
            <span class="contact-modal__spinner" hidden></span>
          </button>
        </form>
        <p class="contact-modal__success" hidden>Message sent</p>
        <p class="contact-modal__server-error" hidden>Failed to send. Check your connection and try again.</p>
      </div>`;
    main.appendChild(el);
  }
}

/* KL clock */
function startClock(tz) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz || 'Asia/Kuala_Lumpur',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  });
  function tick() {
    const t = fmt.format(new Date());
    document.querySelectorAll('.js-clock').forEach(el => el.textContent = t);
  }
  tick();
  setInterval(tick, 1000);
}

/* helpers */
function qs(sel) { return document.querySelector(sel); }
function esc(str) { if (!str) return ''; const d = document.createElement('div'); d.textContent = str; return d.innerHTML; }
/* esc() leaves quotes alone, so a value inside a quoted attribute needs this */
function escAttr(str) { return esc(str).replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }

/* accessible names for the elements that open an overlay */
function openLabel(name) { return name ? `Open ${name} details` : 'Open details'; }
function caseName(cs) {
  return (cs.work && cs.work.title) || `${cs.titleLine1 || ''}${cs.titleLine2 || ''}`.trim();
}
