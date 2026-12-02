<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://readme-typing-svg.demolab.com?font=Fraunces&weight=560&size=40&duration=2800&pause=1000&color=E8820C&center=true&vCenter=true&width=600&lines=ZEN+KUAN;KUAN+ZHE+HUANG">
    <img src="https://readme-typing-svg.demolab.com?font=Fraunces&weight=560&size=40&duration=2800&pause=1000&color=2B3FF2&center=true&vCenter=true&width=600&lines=ZEN+KUAN;KUAN+ZHE+HUANG" alt="ZEN KUAN" />
  </picture>
</p>

<p align="center">
  <strong>Creative Full Stack Developer</strong> · Puchong, Selangor, Malaysia<br/>
  <em>End-to-end builds where engineering meets art direction.</em>
</p>

<p align="center">
  <a href="https://zen.kuanzhehuang.com"><img src="https://img.shields.io/badge/Live-zen.kuanzhehuang.com-2b3ff2?style=flat-square" alt="Live Site" /></a>
  <a href="https://github.com/kz-95/beautiful-website"><img src="https://img.shields.io/badge/Source-GitHub-14161b?style=flat-square&logo=github" alt="GitHub" /></a>
  <a href="https://www.linkedin.com/in/zenkuan/"><img src="https://img.shields.io/badge/LinkedIn-zenkuan-0a66c2?style=flat-square&logo=linkedin" alt="LinkedIn" /></a>
</p>

---

A data-driven, single-page portfolio with WebGL shaders, smooth scrolling, dark mode, SPA-style routing, and a contact modal. No frameworks, no build step.

<p align="center">
  <kbd><strong>Day</strong> - cobalt &amp; cream</kbd>
  &ensp;·&ensp;
  <kbd><strong>Night</strong> - amber &amp; charcoal</kbd>
</p>

## Tech

| Layer | Tech |
|---|---|
| **Animation** | [GSAP 3.13](https://gsap.com) + ScrollTrigger + Flip, self-hosted in `vendor/` - preloader, reveals, parallax, counters |
| **Smooth Scroll** | [Lenis 1.1](https://lenis.darkroom.engineering), self-hosted in `vendor/` |
| **WebGL** | Plain WebGL 1 through `js/gl.js` (no library) - hero-arch flow-field shader and the ZEN code-glyph field |
| **Routing** | Custom path router (`/work/:id`, `/services/:id`, `/contact`) with history |
| **Data** | `data.json` - all content, driven through `render.js` |
| **Fonts** | Fraunces, Archivo, Space Mono (Google Fonts) |
| **Media** | WebP stills and H.264 MP4 clips; no GIFs |
| **Contact** | Formspree - async submission with inline status |

## Project Structure

```
.
├── index.html              # Single-page shell - sections populated at runtime
├── data.json               # All content, copy, links, and gallery data
├── kzh-resume.html         # Printable resume, served at /resume
├── vercel.json             # SPA rewrites for clean URLs
├── css/
│   └── style.css           # Full stylesheet - custom properties, animations, responsive
├── js/
│   ├── data.js             # Fetches & hydrates data.json
│   ├── selectors.js        # DOM reference cache
│   ├── render.js           # Data → DOM rendering engine
│   ├── a11y.js             # Keyboard: Enter/Space on role=button triggers, modal focus and inert page
│   ├── router.js           # Path router for /work/:id, /services/:id, /contact
│   ├── contact-modal.js    # Contact form logic & Formspree integration
│   ├── work-detail.js      # Case-study lightbox overlay
│   ├── service-detail.js   # Service description lightbox
│   ├── work-cards.js       # Selected Works card hover previews
│   ├── hover-preview.js    # Service row hover previews
│   ├── case-studies.js     # Case studies: live converter, scroll-scrubbed splashes, drag-to-fix, benchmark
│   ├── hacker-decode.js    # Glitch/decode text animation
│   ├── theme.js            # Dark/light toggle, remembered in localStorage
│   ├── gl.js               # Tiny WebGL helpers (context, programs, visible-only loop)
│   ├── zen-field.js        # About panel: ZEN drawn as code glyphs, lazy-loaded
│   ├── preview-warm.js     # Fetches hover-preview media while the page is idle
│   └── main.js             # Entry - GSAP, Lenis, hero arch shader, cursor, preloader
├── vendor/                 # Self-hosted gsap, ScrollTrigger, Flip, lenis
├── img/                    # Mockups and gallery stills (WebP); thumbs/ holds the card stills
├── vid/                    # Gallery and hover clips (MP4)
├── scripts/                # activity.mjs (+ test, config): daily commit activity for the ZEN panel
├── .github/workflows/      # activity.yml: builds activity.json daily onto the `data` branch
├── _headers                # Cache headers for Cloudflare Pages (vercel.json carries the same)
├── tools/
│   └── dev-save-server.mjs # Local dev-server for the CSS-override resizer
└── run.bat                 # Windows one-click launcher
```

## Quick Start

**Prerequisites:** Node.js ≥ 18 (for `npx serve`), or Python 3, or VS Code Live Server.

```sh
git clone https://github.com/kz-95/portfolio-kz.git
cd portfolio-kz
```

### Option A - `run.bat` (Windows)

Double-click `run.bat`. It auto-kills stale port listeners, starts a local save-server for dev tooling, and opens `http://localhost:4173`.

### Option B - `npx serve`

```sh
npx serve -l 4173 .
```

### Option C - Python

```sh
python -m http.server 4173
```

### Option D - VS Code Live Server

Install [Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer), right-click `index.html` → **Open with Live Server**.

> Opening `index.html` directly via `file://` will break WebGL and font loading due to CORS. Always use a local server.

## Build & Deploy

**No build step.** Push to `main` and let your host serve the static files.

### Vercel

`vercel.json` is pre-configured with SPA rewrites (`/resume`, `/work/:id`, `/services/:id`, `/contact`). Simply connect the repo and deploy.

```sh
vercel        # preview
vercel --prod # production
```

**Live:** [zen.kuanzhehuang.com](https://zen.kuanzhehuang.com)

### Cloudflare Pages

| Setting | Value |
|---|---|
| Framework preset | None |
| Build command | _(leave empty)_ |
| Output directory | `/` |

```sh
wrangler pages deploy . --project-name=site02
```

## Customisation

Edit `data.json` for all copy, links, gallery images, theme tokens, and socials. The rendering layer (`js/render.js`) consumes it at runtime, so no HTML patches are needed.

Key design tokens live in `css/style.css` as custom properties and in `data.json → theme` for the dual dark/light palette:

| Token | Day | Night |
|---|---|---|
| Background | `#f1f1ec` | `#16161a` |
| Text | `#14161b` | `#ededec` |
| Accent | `#2b3ff2` (cobalt) | `#e8820c` (amber) |

## Features

- **WebGL hero arch** - flow-field fragment shader, mouse-reactive + scroll-parallaxed, falls back to CSS gradient
- **ZEN field** - the about panel draws ZEN as ASCII code glyphs and loops ZEN, CODE, 3D, SYSTEMS, VFX (VFX ends in an omni explosion); the cursor pushes and heats the glyphs. One draw call, runs only while visible, 30 fps when idle, and falls back to canvas 2D when WebGL is unavailable (`?debug` shows which path ran)
- **Preview warm-up** - on desktop, hover-preview clips download one at a time while the page is idle, so a hover plays at once
- **Dual theme** - manual toggle, persisted in `localStorage`
- **Animated preloader** - percentage counter with GSAP-driven curtain reveal
- **Smooth scroll** - Lenis with directional awareness and nav choreography
- **SPA routing** - path router with push-state history, deep-linkable work & service detail overlays
- **Magnetic cursor** - context-aware labels (view, drag, open) on interactive targets
- **Scroll-triggered reveals** - GSAP ScrollTrigger with staggered text, image, and stat animations
- **Responsive** - 375 px through desktop, full-screen mobile nav with animated burger
- **Contact modal** - Formspree-powered, no redirect, inline success/error states
- **Keyboard** - every project card, case study and service row is reachable with Tab and opens with Enter or Space; an open overlay keeps focus inside, closes on Escape and hands focus back to what opened it
- **`prefers-reduced-motion`** - disables the hero shader, preloader and scroll reveals; the ZEN field draws one still frame
- **Dev tooling** - local-only CSS-override resizer with save-server (never shipped; gitignored)

## Activity data

The lines under the ZEN panel's CODE and SYSTEMS steps read `activity.json` from the `data` branch.
`.github/workflows/activity.yml` rebuilds it once a day with `scripts/activity.mjs`, and it never writes to `main`.
It runs free, because Actions minutes are unlimited on public repositories.

Only repositories listed in `scripts/activity.config.json` appear by name.
Private repositories and all work-organisation repositories only add to the day counts.

Without extra secrets the workflow counts public `kz-95` repositories only.
To include private repositories and work, add two read-only fine-grained tokens as repository secrets:

| Secret | Resource owner | Repository access | Permissions |
|---|---|---|---|
| `ACTIVITY_TOKEN_KZ` | `kz-95` | All repositories | Contents: read, Metadata: read |
| `ACTIVITY_TOKEN_PH` | `lol-perfect-home` | All repositories | Contents: read, Metadata: read |

Run the tests with `node --test scripts/activity.test.mjs`.

## Contact

- **Email:** [coffeeinveins@gmail.com](mailto:coffeeinveins@gmail.com)
- **LinkedIn:** [linkedin.com/in/zenkuan](https://www.linkedin.com/in/zenkuan/)
- **GitHub:** [github.com/kz-95](https://github.com/kz-95)
- **ArtStation:** [kze.artstation.com](https://kze.artstation.com)
- **Instagram:** [@zen.k.z](https://www.instagram.com/zen.k.z/)

---

<p align="center">
  <sub>Designed &amp; built in Puchong · © 2026 Kuan Zhe Huang</sub>
</p>
