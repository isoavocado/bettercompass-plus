# DESIGN.md — Complus

Design tokens and patterns as they exist in the code at **v0.58.0**: the built
`content/timetable.css`, `styles/*.css`, `content/settings.js`, `content/palette.js`
and the page scripts. Every value below is read from that source. Where a setting
changes a value, the default is given and the range is noted. Sections marked
**New in this round** describe the patterns being added now, described by the
existing pattern each one follows.

> **Fonts:** the default type is the operating system UI font (`system-ui`). No
> Google Fonts and no web-font links are used. Settings > Appearance can choose
> another stack, or load one font file from this computer.

---

## 1. How the styling is built

- The interface lives in a **shadow root** attached to the host element
  (`cct-tt-host`). Tokens are CSS custom properties on `:host`, so Compass page
  CSS cannot leak in or out.
- **Sources:** `styles/*.css` (32 files), in the order given by
  `styles/manifest.json`. `scripts/build-css.mjs` concatenates them into one
  `@layer complus { … }` block in `content/timetable.css`. Never edit
  `content/timetable.css` by hand: run `npm run build:css`, and
  `npm run build:css -- --check` verifies it is current.
- **Surface tokens:** the build replaces `__GLASS_SURFACES__`, `__FX_CARDS__`,
  `__GLASS_ROWS__` and similar placeholders with the selector lists in
  `styles/glass-surfaces.json`. A class must be listed there before a rule can
  use a surface token, or the build fails.
- **Settings to host:** `applySettingsToHost(host)` in `content/settings.js`
  writes theme, colours, motion, glass, card borders, page spacing and fonts as
  attributes and CSS variables on the host.
- **Font scale:** most sizes in the stylesheet read
  `calc(Npx * var(--fs, 14) / 14)`. `--fs` is the user's Font size setting (default
  14, range 11–22). "12px" in the CSS therefore means "12 px at the default size".
- **UI scale:** `--z` = Scale setting / 100 (default 100, range 70–150). `.shell`
  is sized `100vw / var(--z)` by `100vh / var(--z)` and scaled back up with
  `transform: scale(var(--z))`.
- **Hidden wins:** `[hidden] { display: none !important; }` is the first rule in
  `tokens.css`.
- **Surface aliases:** `--surf` / `--surf2` are the page and card surfaces;
  `--bc-surface-solid` is a nearly opaque card surface; `--bc-safe-surface` and
  `--bc-safe-text` give readable text over images or glass.
- **Motion rule:** animate `transform`, `opacity` and the independent `translate`
  / `scale` / `rotate` properties only. Never animate `width`, `height`, `top`,
  `left` or `box-shadow`. Live content (whiteboard strokes, timer digits and
  ring, calculator output) never animates. Honour `prefers-reduced-motion` and
  `prefers-reduced-transparency`.

---

## 2. Colour

### 2.1 Core tokens

| Token | Role | Light | Dark |
|---|---|---|---|
| `--bg` | Page and menu background | `#ffffff` | `#14161a` |
| `--card` | Card, button and input surface | `#f5f6f8` | `#1e2127` |
| `--text` | Primary text | `#1b1f24` | `#e8eaed` |
| `--muted` | Secondary text, labels, icons | `#667085` | `#9aa3ad` |
| `--line` | Borders and dividers | `#e3e6ea` | `#2b2f36` |
| `--accent` | Brand, active, primary action | `#2951a5` | `#2951a5` |

- **Theme:** `auto` (default, follows `prefers-color-scheme`), `light` or `dark`,
  set as `data-theme` on the host. The dark token block applies through the
  media query or `[data-theme="dark"]`.
- **Text on accent:** `var(--on-accent, #fff)`. A palette sets `--on-accent` to
  `#ffffff` or `#111111` (`palOn()` picks the one that reads better).
- **Surfaces:** `--surf` mixes `--bg` at `--panel-a` % (default 100, so solid);
  `--surf2` does the same with `--card`. Liquid glass replaces both with the
  glass tint (see 2.5).
- **Main area background:** `color-mix(in srgb, var(--card) 55%, var(--bg))`.
  With a background image, or with Liquid glass on, `.main` is transparent.
- **Page line:** `--page-line: color-mix(in srgb, var(--line) 78%, transparent)`.
- **Complus aliases** (`tokens.css`): `--bc-gap`, `--bc-gap-tight`,
  `--bc-radius`, `--bc-radius-sm`, `--bc-radius-pill: 999px`, `--bc-ease`,
  `--bc-dur` (`.22s × --tk`), `--bc-dur-slow`, `--bc-surface`, `--bc-on-accent`,
  `--bc-overlay` (black 48%), `--bc-tab`, `--bc-appbar-gap`, `--bc-news-gap`.

### 2.2 Semantic colours (fixed)

| Colour | Hex | Used for |
|---|---|---|
| Danger / error / overdue | `#d64545` | `.status.error`, overdue task meta, priority chip, `--tp-danger`, `.tone-bad` |
| Current-time line | `#e5484d` | Timetable now line and dot; today ring in month and term views |
| OK / attendance | `#2e9e5b` | `.tone-ok`, holiday note |
| Off-site / info | `#3b82c4` | `.tone-off` |
| Warning | `#d9a400` | `.tone-warn`, task note |
| None | `#8a8f98` | `.tone-none` |
| Invalid field | `#d9534f` | Quick-link URL field |
| Lesson fallback | `#888` | `--accent-card` when a subject has no colour |
| Saved post | `#d97706` | `.feed-save-btn.saved` |

Tone colours are used as a tint: `color-mix(in srgb, var(--tone) 22%, var(--surf))`.
Lesson cards take a per-subject colour (`--accent-card`, `--tint`,
`--tint-pct` default 35%) and readable text `--card-fg`.

### 2.3 Palettes (Customise > Colours, default **off**)

A palette replaces the eight core colour roles (`bg`, `card`, `text`, `muted`,
`line`, `accent`, `accent2`, `accent3`) for light and dark, and sets
`--on-accent`. The light or dark half is written to the host as `--bg`, `--card`,
`--text`, `--muted`, `--line`, `--accent`, `--accent2`, `--accent3`,
`--on-accent` by `palVars()`.

- **Sources:** `off` (built-in colours); `image` (colours found in the background
  image: seed is `vivid` default, `common`, or one of up to five swatches);
  `colour` (one chosen colour, default `#2951a5`); `custom` (every colour by
  hand, light and dark).
- **Schemes** (12): Material You (default), Tonal spot, Vibrant, Expressive,
  Faithful, Neutral, Monochrome, Analogous, Complementary, Split-complementary,
  Triadic, Tetradic.
- **Shared rules** (`palTheme()` in `palette.js`):
  - Saturation sets accent strength: seed chroma is scaled by `min(1, C / 0.12)`.
  - Light and dark own the surfaces: light bg 1 / card .99 / text .21 / muted
    .51 / line .905; dark bg .175 / card .227 / text .93 / muted .735 / line .33.
  - Seed lightness moves accents only: accent lightness is light .44 ± .075 and
    dark .76 ± .1; second and third accents light .54 ± .075 and dark .74 ± .1.
  - Out-of-gamut colours lose chroma, never lightness or hue.
  - Unit tests enforce at least 7:1 for text on card and 4.5:1 for the rest.
- **Subject tints** (`palette.tints`): `subject` (default, leave colours as they
  are), `tone` (keep the subject's hue, use the palette's lightness and strength;
  greys stay), `palette` (assign the palette's accents; a colour set by hand for
  a subject always wins).
- Results are cached by seed and scheme (`palCache`, 240 entries).
- `--accent2` and `--accent3` fall back to `#af52de` and `#ff2d55` for flair,
  glows and glass overlay choices.

### 2.4 Card borders (Customise > Appearance > Card borders)

- `--bw`: width 0–6 px, default 1 (0 = none).
- `--bs`: `solid` (default), `dashed`, `dotted`, `double` (needs 3 px or more).
- `--bc`: colour. `auto` = `var(--line)`, `accent` = `var(--accent)`, or a custom
  hex, mixed with transparency by strength (0–100%, default 100).
- `--bc-glass`: set only when the border is customised, so plain glass keeps its
  own light rim.
- Cards, widgets, windows, menus, popovers, the palette and the Customise drawer
  use the three border tokens. Inputs and plain buttons keep `1px solid var(--line)`.

### 2.5 Liquid glass (optional, off by default)

Enabled with `data-liquid` on the host. Set under Customise > Blur.

| Token | Light | Dark |
|---|---|---|
| `--lg-tint` (RGB triplet) | `225, 231, 242` | `7, 13, 26` |
| `--lg-a` (overlay strength) | `.3` (30%) | `.3` |
| `--lg-blur` | `20px` | `20px` |
| `--lg-gradient` (backdrop when there is no image) | `linear-gradient(135deg, #f2f5fa, #eaeef6, #dfe5f2)` | `linear-gradient(135deg, #161c28, #171f30, #19243b)` |
| `--lg-border` | `rgba(255,255,255,.55)` | `rgba(255,255,255,.1)` |
| `--lg-shadow` | `0 8px 32px rgba(31,38,135,.18), inset 0 1px 0 rgba(255,255,255,.6)` | `0 8px 32px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.08)` |

- **Glass style** (`liquid.mode`): `refraction` (default: WebGPU with a WebGL
  fallback) or `frosted` (CSS only, no GPU layer). Refraction is 0–100% (default
  50%); 0% is plain frosted glass.
- **Other settings and defaults:** blur 0–60 px (20); overlay colour automatic
  (lightened accent in light mode, darkened accent in dark), `accent2`,
  `accent3` or a hex colour; overlay brightness −80…+80% (0); overlay strength
  0–90% (30); chromatic aberration 0–100% (30); edge depth 8–120 px (36); bend
  distance 20–300% (100); rim clarity 0–100% (90); edge shine 0–100% (20).
- **Derived colours:** the backdrop gradient mixes 6–15% accent into the page
  background (light) or 10–24% (dark). The automatic overlay is the accent mixed
  86% with white (light) or 84% with black (dark), then moved toward white or
  black by overlay brightness. A chosen overlay colour sets `--lg-tint` on the
  host, so it tints every glass surface.
- **Glass surfaces** (`GLASS_SURFACES` in `glass-surfaces.json`): cards (except
  inside widgets), sidebar, app bar, windows, menus, `.glass`, task rows, list
  rows, planner columns, settings boxes, palette, Customise drawer, add menu and
  the rest listed there. Rule: `background: rgba(var(--lg-tint), 0.42)` plus
  `backdrop-filter: blur(var(--lg-blur)) saturate(130%)`.
- **Frosted mode** uses
  `color-mix(in srgb, var(--bg) 20%, rgba(var(--lg-tint), calc(var(--lg-a) * 1.5 + .1)))`.
  Menus stay nearly opaque (`--bg` 94%) so they do not blur a surface that is
  already frosted; buttons have no `backdrop-filter` (no stacked blur).
- **Extra surfaces** (each a host attribute, all optional):
  `data-glass-lessons` (timetable lessons: blur × .6, tint × .75),
  `data-glass-rows` (list rows, tabs, option cards: blur × .5, tint × .85, hover
  × 1.2), `data-glass-inner` (blocks inside windows: × .6, × .7),
  `data-glass-controls` (buttons, inputs, selects: × .5, × 1.1; off by default).
- **Refraction layer** (`refract.js`, `refract-gl.js`, `refract-gpu.js`): a
  viewport-sized canvas in `.lg-wrap` draws the live glass; only surfaces that
  sit on a real glass panel (`data-glass-live`, except ones too big for the
  canvas marked `data-glass-css`) go transparent and drop CSS blur. Live regions
  of surfaces like an animated GIF are redrawn into the scene. `data-refract`
  marks an active refraction layer; `data-refract-live` is present only when the
  canvas runs.
- **Fallbacks:** without `backdrop-filter`, or with
  `prefers-reduced-transparency: reduce`, glass surfaces and controls fall back
  to `--bc-surface-solid` with no blur, and the overlay scrim becomes black at
  72%. `.guard` and `.text-guard` give an opaque safe surface to text and
  floating panels that sit above glass.

---

## 3. Typography

- **Family:** `var(--font, system-ui, sans-serif)` on `:host`. The Font setting
  offers System, Rounded, Humanist, Serif, Friendly, Monospace, names typed from
  this computer (`custom`), or one uploaded font file (`file`, up to 2 MB, loaded
  into the shadow root as `CCT Custom`). `--font` is written by
  `applySettingsToHost()`.
- **Base:** `font-size: calc(var(--fs) * 1px)` (default 14), `line-height: 1.4`,
  `color: var(--text)`.
- **Hierarchy at the default 14 px base:**

| Role | Size | Weight | Notes |
|---|---|---|---|
| Hero numeral (countdown, holidays, term) | 56 px | 760 | `-.03em`, tabular, accent |
| Timer digits | 50 px | 700 | tabular, `-.035em` |
| Clock | 46 px | 720 | tabular, `-.02em` |
| Weather temperature | 44 px | 720 | `-.03em` |
| Calculator result | 42 px | 650 | tabular |
| Page title (Studio, in page) | 26 px | bold | `.page-head h1` is 24 px; Classic app bar 20 px |
| Welcome greeting | 30 px | 760 | gradient text |
| Card / widget title | 14 px | — | `.02em`, 12 px bottom margin |
| Body | 14 px | 400 | inherited |
| Meta, small buttons, `.set-desc` | 12 px | 400 | muted; numbers use tabular figures |
| Group label | 11 px | — | uppercase, `.06em`, muted |
| Chip | 11 px | — | pill |

- **Icons:** Phosphor SVG paths in `icons-data.js` via `iconNode()` (`icons.js`).
  Icon styles: `regular` (default, Line), `bold`, `fill`, `duotone`, `emoji`.
  `.ico.icn > svg` is sized 1.15em inside its box.

---

## 4. Spacing, radius and elevation

### 4.1 Page rhythm

- **Spacing setting** (`density`): `compact` `--pad: .7`, `normal` (default) `1`,
  `relaxed` `1.3`. Layout padding tokens multiply by `--pad`.
- **Page padding:** `--page-pad: calc(clamp(18px, 2.4vw, 36px) * var(--pad))`.
  Studio: `calc(clamp(18px, 2vw, 30px) * var(--pad))`. Under 640 px viewport:
  `calc(16px * var(--pad))`.
- **Page margins:** `--page-margin` from the Page margins setting (0–48 px,
  default 16). `.page` uses
  `padding: var(--page-pad) var(--page-margin)` then keeps the left/right
  margin. Classic layout uses `padding-top: calc(var(--page-pad) * .45)`.
- **Page gap:** `--page-gap` from the Page gap setting (0–48 px, default 16).
  Inside `.page` it becomes `--gap`, the single spacing rhythm for grids and
  sections (fallback `clamp(10px, .7vw + 6px, 20px) * var(--pad)`).
- **Column width:** `--col: clamp(16rem, 20vw, 26rem)`; used by `staff-list`.
- **Card padding:** `calc(clamp(12px, .8vw + 7px, 20px) * var(--pad))`.
- **Density scaling (`spacing.css`):** row paddings in `.task-head`, `.tg-head`,
  `.staff-row`, `.room-head`, `.lesson-row`, `.notify-item`, `.notify-row`,
  `.ev-row`, `.chron-entry`, `.doc-row`, `.health-stat`, `.planner-card`,
  `.class-news-item`, `.res-file`, `.feed-attachment`, `.set-tab` and others
  use `calc(Npx * var(--pad))`.

### 4.2 Radius

| Token / value | Use |
|---|---|
| `--radius` = 12 px (setting 0–24) | Cards, lesson blocks, menus, windows, widgets |
| `--control-radius` = `calc(var(--radius) * .8)` | Buttons, inputs, selects, nav items, chips of controls |
| `--radius-sm` = `min(var(--radius), 10px)` | Small panels, list rows, chips, inner blocks |
| `calc(var(--radius) * .5)` | Compact inner blocks and lesson cards in the time grid |
| `999px` (`--bc-radius-pill`) | Pills: chips, search chips, nav pills, sidebar items, undo toast |
| `50%` | Dots, avatars, timer ring controls |
| Fixed 8–14 px | `.tools-page` scope only (keys 11 px, inputs 10 px, tabs 14 px) |

### 4.3 Shadows and z-index

- Cards are flat by default (border only). Shadow scale:
  - menus and add menu: `0 10px 30px rgba(0,0,0,.3)`; context `.menu` and
    `.notify-dropdown`: `0 10px 40px rgba(0,0,0,.4)`
  - windows: `0 12px 40px rgba(0,0,0,.35)`; dragged widget:
    `0 14px 40px rgba(0,0,0,.35)`
  - notification toast: `0 12px 32px rgba(0,0,0,.28)`; undo toast:
    `0 14px 40px #0005`
  - command palette: `0 24px 80px #0006`; Customise drawer:
    `-20px 0 64px #0004`
  - hover lift: `0 12px 40px rgba(31,38,135,.3)`; hover scale:
    `0 12px 40px rgba(31,38,135,.25)`
- **z-index:** sticky page head 20; dragged widget / `.dragging` 20; sticky
  Home edit bar 12; `.nav-more` 100; palette and dialog overlays start at
  `2147483000`; windows and their scrim at `2147483001` / `2147483000`;
  `.undo-toast` `2147483600`; context menu, notify dropdown and `.fab`
  `2147483647`.

---

## 5. Motion and flair

All driven by attributes and variables from `applySettingsToHost()`
(Customise > Motion).

| Setting | Default | Range / choices |
|---|---|---|
| Animation speed | 100 | 25–250; sets `--tk = 100 / speed` |
| Feel | iOS `cubic-bezier(.32,.72,0,1)` | spring, smooth, bouncy, snappy, linear (springs are sampled `linear()` ease curves) |
| Stagger between cards | 50 ms | 0–200 ms |
| Page entrance | rise | none, fade, rise, scale, blur, slide |
| Card hover | lift | none, lift, scale, tilt (tilt 8°, 2–20°) |
| Buttons | both | none, press (`scale(.94)`), fill (accent on hover), both |
| Windows and menus | pop | none, pop, slide, zoom |
| Sliding sidebar highlight | on | springiness 50, bounciness 50 (0–100) |
| Click ripple | off | |
| Press ring (`shockwave`) | on | |
| Smooth scrolling | on | |
| Parallax background | off | |
| Floating glow shapes (orbs) | off | speed 100 (25–300), opacity 28% (5–60) |
| Cursor glow | off | size 220 px (60–500), intensity 18% (3–60), colour white/accent/hex |
| Card press physics (`squish`) | jelly, 60% | off, subtle, jelly, stretch, wobble; 10–100% |

- **Durations:** page entrance `.55s × --tk` per card (list items `.6s` with the
  stagger); page exit 130 ms × `100/speed`; windows `.3s × --tk`; menus and
  dropdowns `.22–.25s × --tk`; widget reflow (FLIP) `220 ms × 100/speed`, with a
  160 ms glide when dropped; nav pill translate uses the jelly timing variables
  (`--jelly-slide`, `--jelly-back`, `--jelly-spring`, `--jelly-b`) built from
  springiness and bounciness.
- **Card hover** lifts by `--hl` (4 px for small cards down to 1.5 px for large)
  or scales by `--hs` (capped at about 7 px growth); tilt follows the cursor on
  `__FX_TILT__` cards. Home widgets, the whiteboard card, dragged and arranging
  items opt out. Hover transform lives on the transform property; press physics
  uses the independent `scale`, `translate` and `rotate` properties so the two
  never fight. Pressing a button or link inside a card does not trigger it.
- **Reduced motion:** `prefers-reduced-motion: reduce` removes all animations and
  transitions, card hover transforms, button presses and the nav pill wobble.
  `data-winanim="none"` also removes overlay, dialog, palette and toast
  animations.
- **Flair** (Customise > Layout and pages, default **subtle**; off, subtle, bold):
  - Subtle: gradient page titles (`--text` to `--accent`), a 4 px accent bar
    before titles, soft corner glows on `__FX_SURFACES__` (accent 8% / accent2
    4%), light accent washes on the app bar, sidebar, page background, buttons,
    chips, selected rows and popups, and nav icon hover motion.
  - Bold: stronger glows (16% / 10%), 5 px title bar, 34% accent app-bar border,
    an animated 2 px gradient line under the page header
    (`accent → accent2 → accent3`, 7 s loop) and a pop on the active nav icon.
  - Off: none of the above.

---

## 6. Shell and layouts

### 6.1 Structure

```
:host (shadow root)
├─ .bg                    fixed backdrop: .bg-img, .bg-orbs, .bg-dim
├─ .shell                 grid
│  ├─ .appbar.glass       brand, studio groups, title (classic), search, next class, actions
│  ├─ .nav                sliding .nav-pill, .nav-quick, .nav-pinned, .nav-group × 3, More
│  ├─ .nav-resize         sidebar width handle (Classic only)
│  └─ .body
│     └─ .main            the scroller; container "main"
│        └─ .page         max width and margins
│           ├─ .session-slot
│           ├─ header.top.page-head   (.page-heading h1 + .sub, .page-actions)
│           └─ .page-body            the page content
├─ .nav-more              fixed dropdown for hidden pages
├─ .fab                   "Custom view" toggle (original page mode)
└─ dialogs, palette, Customise drawer, windows, toasts
```

- **App bar:** `--appbar-h: 64px`. From left: brand button (logo, goes Home),
  Studio group dropdowns (Studio only), the page heading block (Classic only),
  search box, current/next class pill, then actions: favourites dropdown, bell,
  Customise, profile, Show original.
- **Search box:** `.app-search`, up to 380 px wide, with search icon, input,
  filter icon button (`.app-search-filter`), keyboard hint, filters popover and
  results dropdown.
- **Sidebar:** `--rail-w` from the Sidebar width setting (default 232 px, range
  160–420; 64 px collapsed to icons). Groups: Workspace (Home, Timetable, News,
  Tasks, Tools, Events), School (Reports, Notifications, Staff, Locations,
  Classes, School docs, Attendance), Complus (Health check, What's new,
  Settings). Quick actions (up to 6) and pinned pages (up to 3) sit above the
  groups. Hidden pages live behind More.
- **Background:** `.bg` is fixed. `.bg-img` is cover-positioned, blurred by
  `--bg-blur` (Image blur setting 0–40 px, default 0) and over-extended by twice
  the blur. `.bg-dim` is black at `--bg-dim` % (Image darkening 0–80, default
  0). Dimming is hidden when there is no image. `.bg-orbs` adds three blurred
  accent shapes when the orbs setting is on.

### 6.2 Layouts (`appearance.layout`)

| Layout | Shell | Navigation | Heading |
|---|---|---|---|
| **Classic** (default) | `232px 1fr` columns, app bar across the top | Left rail with brand, resize handle, collapse to 64 px | In the app bar (20 px h1 + date); `.page-head` holds only page buttons and is hidden when empty (`.heading-in-bar.head-empty`) |
| **Studio** | One column: app bar + body | `.nav` hidden; `.studio-groups` dropdowns (one per group) live in the app bar; `.studio-menu` panels | In `.page-head` (`.page-head h1` 26 px); `.main` transparent |
| **Dock** | App bar + body + bottom bar | `.nav` moves to the bottom row as horizontal pills (`border-radius: 999px`); no collapse; `.nav-resize` hidden | In `.page-head` |

- `data-customise-open` on the host shrinks `.shell` by the drawer width
  (`--bc-drawer-w: min(640px, max(440px, 60vw))`) at 641 px wide and up, so the page
  stays usable beside the draw.
- **Below 900 px viewport:** the sidebar becomes a horizontal strip under the
  app bar (one grid column); quick actions, resize handle and collapse toggle
  are hidden.
- **Below 640 px viewport:** the app bar stays one row: brand, date, favourites
  and keyboard hint are hidden; search shrinks; page title is 18 px; page
  actions wrap.

### 6.3 Pages

- `.main` is the scroll container: `overscroll-behavior: none`,
  `container: main / inline-size`. Pages reflow by the width of `.main`
  (`@container main (max-width: …)`), not the window.
- `.page` is a flex column, `max-width: var(--page-max)` (Max page width
  setting 0–2000 px, default 1180; 0 = none), centred, with padding
  `var(--page-pad) var(--page-margin)`. It defines `--gap` and `--col`.
- `.page.page-fill` drops the max width and padding for pages that fill the
  viewport (the Calendar page); `.page-body.fill` is a flex column for them.
- `.page-head` (also `.top` for compatibility) is sticky at the top of the
  scroller (`z-index: 20`), with a bottom border and `margin-bottom:
  var(--page-gap)`. `.page-heading` holds `h1` (24 px, `-.02em`, icon + title)
  and `.sub` (12 px muted date). `.page-actions` holds page buttons; it is hidden
  when empty.
- **Soft scroll edges** (`softEdges`, default on): `data-softedges` masks the
  bottom 26 px of `.main` while `.main.fade-bottom` is set by
  `updateEdgeFade()`. Disabled while Liquid glass is on (a mask would block
  backdrop blur).
- The page title and date live in one `.page-heading` element that is moved
  between `.appbar-title` (Classic) and `.page-head` (Studio, Dock).
- **Page rhythm:** top-level containers (`.feed-page`, `.staff-page`,
  `.tasks-main`, `.tpg`, `.notify-page`, …) use `gap: var(--page-gap)` and zero
  outer margins so the Page gap setting controls every section evenly
  (`events.css`).

---

## 7. Components

### 7.1 Cards, buttons, chips

- **`.card`** (`home.css`): background `--surf`, card blur, configurable border,
  `border-radius: var(--radius)`, padding by `--pad`. `.card-title` is 14 px with
  `.02em` tracking and 12 px bottom margin. `.wide` spans a settings grid row.
- **`.btn`** (`home.css`): 1 px `--line` border, `--card` background,
  `--control-radius`, `6px 12px` padding, `--text`. `.primary` and `.active` use
  accent fill with `--on-accent`. `.small`: `4px 10px`, 12 px. Disabled: opacity
  .55. `:host(:not([data-btn="none"])) .btn:hover` brightens slightly; press and
  fill behaviour comes from Motion > Buttons.
- **Icon buttons:** `.app-icon-btn` (34 px), `.icon-action` (tools, 30 px),
  `.todo-x` (inline, muted). `.btn.round` in tools is a 40 px circle.
- **`.chip`** (`news.css`): pill, 11 px, 2px 8px padding, 1 px border and text in
  `var(--chip, var(--muted))`; border defaults to `--line`. `.chip.priority` is
  `#d64545`. `.chips` is a wrapping flex row. Max width in cards is 11em with an
  ellipsis.
- **Pills/badges:** `.cl-ver` accent 22%, `.wk` accent 24%, `.planner-col-count`,
  `.search-chip` accent 14% with 40% border.

### 7.2 Tabs and switches

- **Plain tabs** (News All/Saved, Tasks status): a `.tabs` row of `.btn`; the
  active one uses `.active` (accent fill).
- **Tools tabs:** `.tools-page .tabs` is a rounded tray with a sliding
  `.tools-pill` (jelly spring timing like the sidebar pill, wobble on change)
  and `.tab[role=tab]` buttons; the selected tab's text is `--on-accent`.
- **Planner view switch:** `.planner-mode-tabs` (label "Page view" +
  List / Planner `.planner-view-tab` buttons; active uses accent fill).
- **Search filter chips:** `.search-chips` holds `.search-chip` buttons
  (`label ×`), accent 14% fill, 999 px radius.
- **Settings tabs:** `.set-tab` in `.set-tabs` (see 7.5).

### 7.3 Menus, popovers and dropdowns

All open with the Motion > Windows animation (`--win-in`, `.open` classes for
the ones driven by CSS transitions), use the configurable border, and close on
Escape or an outside click.

| Pattern | Where | Notes |
|---|---|---|
| `.menu` | Right-click customise menu (nickname/colour) | Fixed, 280 px, `z-index: 2147483647` |
| `.add-wrap` + `.add-menu` | Home "Add widget" | Absolute under the button, right aligned, min 160 px, max-height `min(70vh, 520px)`, scrolls |
| `.studio-menu` | Studio group dropdowns | Absolute under the group button, opens with clip/translate transition; items are `.nav-item` pills |
| `.fav-dropdown` | Favourites | Absolute right aligned, min 220 px |
| `.nav-more` | Hidden pages | Fixed in viewport pixels beside the scaled shell; drops up (`.up`) when there is no room |
| `.notify-dropdown` | Bell | 320 px, max height 400 px; rows `.notify-item` (unread accent 6% + dot) |
| `.profile-popover` | Profile menu | `min(290px, 100vw - 24px)`, right aligned |
| `.search-results` | App-bar search | Absolute under `.app-search`, max-height `min(380px, 60vh)`, scrolls |
| `.filters-panel` | Search / palette / task Filters | Floating box positioned by `attachFilterPanel()`; `.open` animates it; groups with checkboxes, "Turn all on" reset, hint line |
| `.search-chip-hint` | Empty search and palette | Dashed example filter buttons (`due:today`, `type:task`, `class:maths`) |
| `.bc-palette` | Command palette | Modal, `min(640px, 100%)`, search row, `.bc-palette-results` max 58vh, hint footer |

- Search results: `.search-result` rows (icon, title, meta, optional snippet with
  label pill and `.search-mark` highlight); group headings `.search-group`;
  `.search-recent` rows; trailing `.search-more` full-width actions (Clear
  recent searches, Load older, Load more). The palette uses the same structure
  with `.bc-palette-*` classes (`search.js` `SEARCH_LIST`).
- `.undo-toast` (`qol.css`, `showUndoToast()` in `overlay.js`): bottom-centre
  pill with message, optional Undo button and dismiss ×; 7 s default.
- `.tools-toast`: short pill inside `.tools-page`, fixed bottom-centre, 1.9 s.

### 7.4 Forms

- `.row`: column label (12 px muted) + control, 4 px gap, 10 px bottom margin.
  `.row.check`: inline checkbox row. Inputs: 1 px `--line`, `--control-radius`,
  `--bg`/`--card`, `--text`, `font: inherit`.
- `.field` (tools): label 12 px muted above `.input` (width 100%, 10 px radius).
  `.form-row.two` / `.three` grids inside `.tools-page`.
- Selects: `min-height: 32px`, `--card` background, `--radius-sm`, `--text`.
- **Settings rows:** `.set-row` grid `minmax(130px, 200px) minmax(0, 1fr) auto`
  (label, control group, preview); `.set-row.plain` has the same columns without
  the value column. `.set-ctl` holds the control and its value (grid
  `minmax(0, 1fr) auto`), `.val` is right aligned muted tabular text.
  `.set-actions` is a wrapping button row. `.set-checks` is an auto-fill grid
  (190 px min) of `.row.check` boxes. `.set-desc` is 12 px muted helper text.
  Inside the drawer each `.set-row` becomes one column and sits in its own
  bordered box (`1px` line border, `calc(var(--radius) * .6)` radius, 10/12 px
  padding, 8 px bottom margin, soft card tint). Direct checkbox rows in a card
  and checkbox rows inside `.set-checks` get the same box; `.set-checks` stacks
  them in one column with 6 px gaps. A row with a preview (`.set-row.has-prev`)
  keeps the setting on the left and puts the preview beside it on the right.
- **Settings icons, live previews and colour chips:** card titles use `.set-title`
  with an accent icon chip (`SECTION_ICONS`); row labels use `.set-label` with
  a muted icon (`settingIcon()`). Visual settings include a decorative `.set-prev`
  node in the same `.set-row` as the setting it shows, so the preview sits beside
  its control. Each follows host CSS variables/attributes: `.theme-prev`,
  `.fs-prev`, `.radius-prev`, `.density-prev`, `.border-prev`, `.flair-prev`,
  `.layout-prev`, `.cols-prev`, `.page-prev` (page width uses `--page-max-w`,
  where unlimited counts as the widest), `.split-prev`, `.motion-prev`,
  `.glass-prev`, `.bg-prev` and `.vol-prev`. Colour choices use swatch chips
  (`.colour-chips` > `.colour-chip` with `.colour-swatch`) instead of a
  drop-down; choosing Custom shows the colour picker. Palette source/tint tiles
  and the seed colour row also carry icons.
- **Contrast fix-ups:** help text uses `--muted`; inputs and controls use
  `--text`; hover states must keep text readable on the hover fill (for example
  tools tabs under glass rows use `--text`).

### 7.5 Settings interface and Customise drawer

- `renderSettings(container, ctx)` (`settings-ui.js`) builds `.settings-shell`:
  a 220 px `.set-tabs` rail (sticky, `.glass`) beside `.settings-page`, a
  responsive grid of section `.card`s (`minmax(clamp(21rem, 32vw, 34rem), 1fr)`).
  Tabs: Appearance, Colours, Layout and pages, Motion, Blur, Timetable, Sounds,
  Notifications, Subjects, Advanced. Active tab: accent 16% fill and a 3 px
  accent inset bar.
- Each section is a `.card` with `data-tab`; `.wide` spans the row. The
  Timetable tab adds a live `.set-preview-box` (420 px high; 320 px in the
  drawer) built from sample lessons.
- The settings search box (`.set-search-wrap`, `.set-search`) filters across all
  tabs: matching rows are shown, everything else gets `.set-search-hide`, and a
  heading-only match shows the whole section.
- **Customise drawer** (`customise.js`, `.bc-customise` in `layout-v037.css`):
  non-modal side panel on the right, width `min(640px, max(440px, 60vw))`, no scrim, page
  stays clickable. Header (`.bc-drawer-head`) holds the top row (title “Settings”
  and close button) and `.bc-drawer-strip`, where `renderSettings` mounts the
  `.set-tabs` rail (`ctx.railHost`): the settings search box, the tab buttons and
  the no-results note. The body scrolls only the settings cards; footer has
  "Edit Home layout" and "Done". The tab row is a horizontal scroller whose
  buttons match the sidebar: pill shape (`999px`), card-tinted fill, hover
  lighten, visible icons that lift, spin and pop like `.nav-item` icons, and a
  sliding accent `.set-pill` behind the active tab (translate/spring/wobble, same
  `data-navpill`, `--jelly-*`, flair and reduced-motion rules). With the sliding
  highlight off, the active tab gets the sidebar's accent 20% fill and accent
  text. Each `.set-row` becomes one column, and a row with a preview places it
  beside the setting on the right.
- Opening the drawer sets `data-customise-open` on the host; closing removes it.

### 7.6 Windows

- `.win` (`lessons.css`, `window.js`): fixed overlay window (`z-index:
  2147483001`), `container-type: inline-size`, column flex: `.win-bar` (grab
  cursor, opaque safe surface, title 16 px, `.sub` 12 px muted, `.win-tools`),
  `.win-body` (default grid `240px minmax(0, 1fr)`), optional `.win-split-wrap`
  + `.win-split` resizable divider (vertical; horizontal under 900 px).
- Resize grips `.win-grip` on all edges and corners; the window is dragged by
  its bar. Opening uses the window animation, or grows from the clicked element
  (`win-grow` with `--wx-from` / `--wy-from` / `--ws-from`; closing shrinks back).
  `.win.has-banner::before` shows a class banner at 10% under the content.
- **Class window** (`class-window.css`): `.win-body` list pane `.lw-list` +
  detail `.lw-detail`; `.lw-hero` is the tinted subject header (4 px subject
  spine, 10% subject tint, title 18 px / 700, readable `--card-fg`), then a
  grid `.lw-cards` of small cards (24 px `.lw-ic` tile + 13 px heading) for
  teacher, room, class and the lesson plan, plus `.lw-res` resources and
  `.lw-classnews`. Cards use `calc(var(--radius) * .8)`.
- **Task window** (`.tw-win`): side pane 270–340 px (hero, results, your
  submissions, submit work) and instructions pane (`.tw-detail`, text 15 px /
  1.6, max 70ch); one column under 700 px content width.
- **Photo viewer:** full-screen `.pv-backdrop` (black 78% and blur) with the
  photo in a `--radius` frame; Download and Close at top right; confirms the
  close animations are disabled with motion off.

### 7.7 Widgets

- `.widget` is a `.card` with `display: flex; flex-direction: column; overflow:
  hidden`. `.whead` holds `.whandle` (grip), `.wtitle` (14 px, ellipsis),
  `.wactions` (widget buttons) and `.wedit` (gear + close). `.wbody` flexes and
  scrolls; `.wsettings` is an inline settings box (max-height 70%, scrolls);
  `.wresize` is the 18 px bottom-right diagonal grip.
- Grips, gear, remove, resize and widget outlines are hidden outside edit mode
  (`.widgets:not(.editing) … { display: none }`). In edit mode widgets get a
  1 px dashed outline.
- **Per-widget style** (B11): `style.fs` 11–22 px (0 = inherit), `density`
  compact .7 / normal 1 / relaxed 1.35, header on/off (`.w-nohead`), background
  match / glass (`.w-bg-glass`, card 55% + blur) / tint (`.w-bg-tint`, accent
  14%) / accent (`.w-bg-accent`, accent fill + on-accent text) / plain
  (`.w-bg-plain`) and layout default / compact (`.w-variant-compact`) / wide
  (`.w-variant-wide`). The gear form is `buildSettingsForm()` (generated from
  the widget's `fields`) followed by `buildStyleForm()` under a "Widget style"
  separator.
- Widget types (`widgets.js`, `widgets-live.js`, `widgets-school.js`,
  `widgets-custom.js`, `brief.js`, `tools.js`): Welcome, Up next, Timetable,
  Attendance, News feed, Tasks due, Countdown, Weather, Clock & date, To-do
  list, Notes, Quick links, Custom (HTML + CSS), What's new, School holidays,
  Term progress, Your brief, Tools. Fields support text, number, date, time,
  select, checkbox, note, button and code (textarea); `showIf` hides fields
  that depend on another value.
- Tool widget: reuses a tool panel inside `.wbody .tools-page.tool-widget`
  (no nested card frame, one column, graph canvas 240 px, timer ring 190 px).

### 7.8 Toasts, status and empty states

- Notification toasts (`.toasts` bottom right, up to three) come from
  `notifyShowToast()`; they open the item on click.
- `.status` is muted with 8 px vertical margin; `.status.error` is `#d64545`.
  `.muted` is `--muted`.
- Empty states are one short sentence that says what to do next.
- External text is always inserted with `textContent`/DOM nodes, never
  `innerHTML`.

---

## 8. Page patterns

### 8.1 Home

- `.widgets` is a **12-column grid**, `gap: var(--gap)`, row unit
  `--rowh: calc(24px * var(--fs, 14) / 14)`, `grid-auto-rows: var(--rowh)`.
  Each widget stores `{ x, y, w, h }` and is placed with plain inline
  `grid-column: <x+1> / span <w>` and `grid-row: <y+1> / span <h>` (set by
  `placeNode()` in `home.js`). Do not use `--gx`/`--gy` for placement: the
  cursor glow writes to those on every card.
- Grid maths is pure (`gridCollides`, `gridCompact`, `gridFindSpot`). Dropping or
  resizing compacts widgets upward and pushes overlapping ones down; the
  dragged widget wins ties. Reflow during a move uses FLIP (`applyLayout`).
- `.home-bar`: hint on the left, buttons on the right. Outside edit mode only
  the Customise button shows. In edit mode (`.home-bar.sticky`) the bar sticks
  to the top of the scroller (`z-index: 12`, blurred `--bg` 86% surface, border
  and shadow) and shows: hint, Add widget (`.add-wrap` + `.add-menu`), Reset
  layout (two-step confirm, 3 s), Done (`.primary`). Edit mode also shows
  grips, gear, remove, resize and dashed widget outlines, and adds four rows of
  bottom padding to `.widgets.editing`.
- Dragging (`startMove`): 70 px auto-scroll near the scroller edges, a
  `.wghost` dashed accent placeholder shows the landing cell, dragged frame gets
  `.dragging` (z-index 20, lifted shadow). Resize (`startResize`): bottom-right
  corner snaps width and height to cells; double-click resets to the widget's
  default size. Both call `saveLayout()` (debounced 250 ms, flushed on hide).
- Narrow screens: when the grid is under `720 px × uiScale` wide, `.widgets`
  gets `.stacked`: one column in reading order, grips and resize hidden,
  dragging off.
- Default layout (columns × rows): Welcome 8×6 + Clock 4×6; Timetable 8×20 +
  Attendance 4×20; Up next 4×8, News feed 4×8, Tasks due 4×8.
- Layout is stored under `layout` in `storage.local`. New widget types are
  registered in the `WIDGETS` object with `label, w, minW, h, minH, defaults,
  fields, render`.

**New in this round — Home layouts.** The edit bar gets a `Layouts ▾` button
before Add widget. Its wrapper is `.layouts-wrap` (not `.add-wrap`, so existing
Add widget selectors stay unique) and its menu is `.add-menu.layout-menu`.
The menu lists Default and saved layouts with a "Current" chip on the active
one, plus inline rename (pencil), two-step delete (with Undo), and an inline
name field with Save. Clicking a layout saves the current one, switches and
rebuilds the grid with an undo toast. The built-in Default cannot be renamed or
deleted. Palette commands switch layouts ("Home layout: …") and offer
"Save Home layout as…". Stored in `layoutPresets` and `activeLayoutId` in
`storage.local`; the live working layout stays in `layout`.

### 8.2 Tools

- `.tools-page` scopes every rule: cards, buttons and inputs inside it use the
  tools variables (`--panel`, `--soft`, `--accent-ink`, `--tp-danger`) and fixed
  radii (8–14 px). Tabs are the pill tray in 7.2; panels are `.tool-panel`
  sections shown one at a time, last tab remembered in `tools.lastTab`.
- Panels use `.grid` two-column layouts (calculator 1.4fr / .78fr, converter
  1.2fr / .8fr, formulas 250 px sidebar + main, citations 1.05fr / .85fr, timer
  1.15fr / .8fr, circuits 1.1fr / .9fr) and fall to one column below 1080 px.
  Cards inside the Tools page leave their background to the product glass rules
  unless a local state needs its own.
- **Graph:** `.graph-split` is a three-column grid
  `minmax(230px, var(--graph-side, 30%)) 12px minmax(0, 1fr)` with a draggable
  `.graph-resizer` (pointer drag, ArrowLeft/Right by 24 px, Home or double-click
  resets to 30%, `role="separator"` with aria values). Below 1080 px the split
  becomes one column and the resizer is hidden. The canvas has a fixed height
  `clamp(320px, 58vh, 620px)`.
- **Formula sheets:** sticky sheets card (`.sheets-card`), `.search-field`,
  sheet buttons `.sheet-btn`, formula cards (`.formula-card`) with copy button,
  formula box (`.formula-box` + `.frac` / `.radicand` markup) and a personal
  note input per formula plus sheet notes.
- **Focus timer:** `.timer-card` with mode pills, 252 px conic `.timer-ring`
  (`--p` percent), digits, Start/Pause, reset, skip, then preset cards and the
  custom times panel. The engine lives in `tools-timer.js` outside the panel so
  the timer keeps running across pages. State lives in `tools` in
  `storage.local`; the whiteboard is not saved.
- **State check:** each tool has a `sanitise(raw, fallback)` that limits lists
  and strings; `TOOLS.DEFAULT` holds the shapes.

**New in this round — School links, pins and graph extras.**
- School data links use a `btn small` + popover menu in the existing card
  header (same pattern as `.add-menu`) or a small chip row: Calculator gets
  "From marks" (graded tasks by subject; inserts the percentage), Formula sheets
  get a "For your classes" shortcut row above the sheet list (hidden when no
  sheet matches), Focus timer gets "Choose a task" (shows the task under the
  digits with a clear ×). Tasks come from the existing Compass helpers, so Demo
  mode works the same.
- Pinning uses a small icon button in the card header of Calculator, Graph
  plotter and Focus timer. A pinned tool is a normal `tool` widget with
  `config.pinned = { kind: 'graph' | 'calc' | 'timer', id, … }` in the layout
  (so it is covered by layout saving, sanitising and backups). Pinned graphs
  and calculator results are snapshots with an "Open in …" button; the timer
  widget drives the same live timer engine and shows a compact ring. Every Tool
  widget header also gets an "Open in Tools" action button in its `ctx.actions`
  slot. Header buttons use the same `.btn.small` / `.icon-action` sizes as other
  tool controls.
- Graph extras: a `Graphs ▾` dropdown in the Function plotter header follows the
  `.add-menu` popover pattern (saved graphs with function subtitles, delete,
  "Save current graph…" with inline name). Saved graphs live in
  `tools.graph.saved`. A `Trace` toggle sits in the Function graph header beside
  Reset view; the point table heading gets a compact range/step row ("From / To",
  step select, "Use view") and rows are clickable to select a point; "Plot
  marks" in the saved graphs menu reads one subject's marks into the point
  table as points.

### 8.3 Learning tasks (List and Planner)

- Page root `.feed-page` with:
  1. `.planner-mode-tabs` ("Page view": List / Planner),
  2. `.staff-bar` with the search input and the Filters button/panel (subject,
     group by, academic year, categories, show hidden, show dismissed),
  3. `.tabs` of status chips,
  4. `.tasks-split` (List) or `.planner` (Planner).
- **List:** `.tasks-split` is two equal columns: `.tasks-side` with the
  `.grades-card` and `.tasks-main` with the task panels. One column under
  900 px content width. Each group is a `.task-group` panel: 4 px left spine in
  the subject colour, wash header `.tg-head` (chevron, title, chips, count,
  collapsible), and `.task` rows separated by 1 px lines. A task opens the task
  window. `.tasks-side` is not sticky (it scrolls with the page).
- **Grades by subject:** `subjectGrades()` averages numeric results per subject.
  Each `.grade-row` is a button (filter by that subject) containing `.grade-name`,
  `.grade-bar` (8 px track, fill scaled with `scaleX`, in the subject's accent),
  `.grade-avg` and a muted `.grade-meta` line. At the top of the card, the
  overall percentage across graded tasks; at the bottom `.grades-foot` with
  "Load all tasks" when not all tasks are loaded. `.grades-card` clips to its
  rounded corners and hides horizontal overflow.
- **Planner:** `.planner-head` (Prev week, title, Next week, Today, hint,
  live region). `.planner-cols` holds a pinned `.planner-col-unplanned` column
  and the horizontally scrolling `.planner-days` strip. Day columns are
  `.planner-col` (default 200 px; today has an accent top inset). Cards are
  `.planner-card` (grip, title, chips, day move select, remove), dragged with
  pointer or moved with Left/Right arrow keys. Days shown (3–5, default 4),
  week start and roll-over live under Customise > Layout and pages > Page
  specific settings. Plans are stored under `taskPlan`.

**New in this round — Grade goals.** Goals live inside the existing
`.grades-card`. Each `.grade-row` is wrapped in a `.grade-item` with a
`.grade-goal-row` under it. A goal puts a thin `.grade-goal-mark` line on the
row's `.grade-bar` and a `Goal n%` chip in that row; a subject without a goal
shows a quiet `+ Goal` button. Clicking the chip or button opens one inline
`.grade-goal-editor` under that subject: a number field (1–100, "%" suffix),
Save, Cancel and Remove goal. Status beside the chip uses tone classes (OK tone
when met, warning within 5 points, muted otherwise). When any numeric grade has
a goal, a `.grade-goal-summary` line under the card header reads "n of m
subjects at goal". Stored under `gradeGoals` in `storage.local` (keyed by the
same subject key the grade card uses, capped at 60).

### 8.4 News feed

- A single column `.feed` of `.feed-item` cards grouped by day under sticky
  `.day-head` headings (sticky 12 px from the top, blurred `--bg` 92% surface;
  they switch to the safe surface when over glass or an image).
- `.tabs` holds All and Saved. `.feed-item` card: header (avatar 36 px,
  author, date, view count badge `.feed-views`), title, chips (priority, tags),
  rich body (`.rich`, clamped to 11em with a fade mask and a Show more toggle),
  attachments, and the action row: reactions, views, show source, Mark read,
  Save. Unread items get a 4 px accent left border. Paging uses a Load more
  button (`PAGE = 20`).
- **News page + Chronicle:** `.news-columns` is a two-column grid
  `minmax(0, var(--news-split, 50%)) minmax(0, 1fr)`; `--news-split` comes from
  the News feed / Chronicle split setting (default 50, 20–80). `.news-pane`
  holds the feed and `.chronicle-pane` is a glass panel on the right: a timeline
  with day headings and entries on a 2 px rail, each entry tinted by rating tone
  with a small points pill. Under 760 px content width the grid collapses to
  one column and `.news-switch` (News feed / Chronicle) chooses which pane is
  shown.

### 8.5 Search and command palette

- **App bar search** (`main.js`, `search.js`): `.app-search` contains the
  search icon, input, `.app-search-filter` button, `.app-search-save` button,
  keyboard hint, its `.filters-panel.search-filters` and `.search-results`.
  - Empty query: a "Saved searches" group (when any) above a "Recent" group of
    recent searches (stored in `recentSearches`, max 8, this browser only), a
    "Manage saved searches" action, a "Clear recent searches" action and the
    filter chip hint.
  - Typed query: filter chips parse (`due:today`, `type:task`, `class:maths`,
    also `source:`, `subject:`); chips appear above the results as removable
    `.search-chip` buttons. Pages first, then Tools entries, then content
    sources (tasks, events, news, chronicle, classes, reports, staff, rooms,
    docs, lessons). Matches show `.search-mark` highlights and a labelled
    snippet when details match. Load older buttons sit below the results.
  - Keyboard: ArrowUp/Down move the active result, Enter opens it, Escape clears
    and closes.
- **Filters panel** (`buildSearchFilters`): "Search in" (titles and names;
  details), "Content" (one checkbox per source), palette-only "Commands", and
  "Pages"; a "Turn all on" reset. Choices save in `settings.search`.
- **Command palette** (Ctrl+K / Cmd+K, `openBcPalette` in `overlay.js`):
  `.bc-palette` lists pages, Actions, Preferences, Tools commands and content
  results from the same shared renderer (`renderSearchList`, `variant:
  'palette'`). Recent searches show first when the box is empty. The dialog has
  `role="dialog"`, combobox roles on the input and listbox roles on the list
  with `aria-activedescendant` on the active option.
- Search results that open an item on a page use `focusSearchHit()` with the
  `.search-hit` accent outline.

**New in this round — Saved searches.** A save icon button
(`.app-search-save`) sits inside the `.app-search` box after the filter button
(same 24 px icon-button style). It is disabled until the query has 2 or more
characters. Clicking it opens a `.search-save-box` at the top of the search
dropdown with an inline name field, a "Notify me in the bell" checkbox and a
Save button (Enter saves; Undo removes it from the toast). When the search box
is empty, a "Saved searches" group appears above "Recent": each row shows the
saved name with its query as the meta line, and runs it like a recent search.
A "Manage saved searches" action turns the group into an edit view inside the
dropdown (rename field, "Notify me" checkbox, Open, Remove with Undo). Saved
searches also appear in the command palette (empty list, and searchable by
name or query) and the "Save search “…”" action sits after the matches. A
notification for an alert search is a normal bell item that opens the search
with its query. Customise > Notifications > Sources gains a "Saved searches"
checkbox. Stored in `savedSearches` in `storage.local` (max 20).

### 8.6 Customise > Appearance, Colours and other tabs (summary)

- Appearance: theme, icon style preview, font choice and preview, font size,
  scale, corner roundness, spacing, highlight subject, card borders,
  background image (choose, remove, URL, blur, darkening).
- Colours (`palette-ui.js`, `settings-colours.css`): source choices as tiles
  (`.pal-mode`), image seed swatches (`.pal-seed`), scheme gallery
  (`.pal-schemes` of `.pal-scheme` tiles with `.pal-prev` previews), subject
  tint choices, custom colour grid with hex fields, custom CSS box.
  Selected tiles use accent border, accent 12% fill and inset accent ring;
  unselected tiles hover with a 55% accent border.
- Layout and pages: visual flair, soft edges, interface layout, raw markup,
  list columns, page margins/gap/max width, page specific settings (news split,
  Planner week start, days, roll-over), Sidebar (collapse, quick actions, pinned
  pages, hidden pages, navigation order with up/down buttons and reset).
- Motion, Blur, Timetable (with live preview), Sounds, Notifications,
  Subjects (nickname, colours, hide per subject), Advanced (diagnostics,
  demo mode, debug layers, Compass address, backup, reset).
- Debug layers (Advanced, `settings.advanced.debugLayers`, host attribute
  `data-debug-layers`): `applyDebugLayers(host)` in `settings.js` stamps every
  layout box (`div, section, header, footer, nav, main, aside, article, form,
  ul, ol, table`, skipping `.set-prev` previews) with `data-debug-name` (tag and
  class names), inline `--dbg-c` from a 12-colour palette, and `.dbg-rel` when
  its position is static. A MutationObserver on the shadow root stamps new
  boxes while the setting is on. CSS in `settings.css` draws a dashed outline,
  a 13% tint and a `::after` name badge in the box colour. Turning it off
  removes the stamps, classes and variables.

**New in this round — Theme presets.** A new first card in Appearance, titled
"Theme presets", uses a `.look-gallery` of `.look-tile` cards styled like the
`.pal-scheme` tiles in Colours (`.look-apply` button with a `.pal-prev` preview
and border/fill active state). Tiles: built-in Default first, then saved looks, then
a dashed "+ Save current look" tile. A look captures theme, palette, font
choice, font size, roundness, spacing, icon style, flair, card borders, Motion
and Blur; it leaves background image, page layout, margins, max width, page
specific settings, custom CSS, sounds, notifications, subjects and data alone.
Saving and renaming use an inline text field on the tile; Delete asks
"Remove?" on the button and a second click removes it (with an Undo toast).
The tile that matches the current look is marked active; changing a captured
setting by hand clears the mark rather than overwriting a preset. Palette gets
"Apply look: …" and "Save current look as preset". Stored in
`settings.appearance.presets` (max 12) with dedicated sanitising.

### 8.7 Other pages (brief)

- **Calendar page:** `.tpg` with `.tpg-bar` (Week / Month / Term switch,
  previous / Today / next, 18 px / 700 label with week pill, term picker, Add
  event, Export), then `.tpg-body` holding one of: the time-scaled week grid
  (`.tt`: axis column `--axis-w` 3.4em + day columns, absolute `.tt-card` lesson
  blocks sized to real time, container queries shrink short or narrow cards,
  `.tt-gap` break stripes, `.tt-now` red line), the month grid (`.tpg-month`,
  bordered cells with 1 px grid lines, 24 px date button, `.tpg-item` lesson
  bars with a 3 px subject spine) or the term grid (`.tpg-term`, 6.5em week
  label + five day cells). Week and month views fill the viewport and use
  `.page-fill`.
- **Events and clubs:** `.ev-list` with `.ev-month` headings (safe surface),
  each month a `.ev-panel` of `.ev-row` rows: 46 px `.ev-tile`, name, meta, and
  status chips.
- **Staff and Locations:** `.staff-bar` search, `.staff-list` / `.room-grid`
  auto-fill grids (`--col`, or the list columns setting), `.staff-row` /
  `.room` bordered rows with details.
- **Attendance:** `.att-page` auto-fit cards, day timeline (`.att-day` with
  axis, tone segments and blocks), half-day calendar (`.att-months`), summary
  tables. Tones from 2.2.
- **Classes and lessons:** `.classes-grid` of `.class-card`s; class windows as
  7.6; `.lesson-row` lists, `.rich.plan-content` lesson plans.
- **Reports:** `.reports-page` with list cards and `.radar` charts.
- **Notifications page:** `.notify-page` with toolbar (Check now, Unread only,
  Mark all as read, Clear all) and rows `.notify-row`.
- **What's new:** `.cl-page` single column max 980 px, collapsible
  `.cl-release` cards with `.cl-ver` badge, tone-dot groups and code chips.
- **Health check:** `.health-page` summary cards, toolbar, filterable log
  rows, original capture view and endpoint tester.
- **Signed-out notice:** `.session-banner` (warm strip above the page).

---

## 9. New in this round: summary

| Feature | Where it lives | Pattern it follows |
|---|---|---|
| Home layouts | Home edit bar `Layouts ▾`; palette commands | `.layouts-wrap` + `.add-menu.layout-menu` popover; two-step delete; undo toast; `layoutPresets` |
| Theme presets | First card in Customise > Appearance | `.look-gallery` / `.look-tile` tile gallery (same look as `.pal-scheme`) + `.pal-prev` preview; inline field; two-step delete; `appearance.presets` |
| Grade goals | Inside the Grades by subject card | Existing `.grade-row` / `.grade-bar`; tone colours; inline editor row; `gradeGoals` |
| Saved searches | App bar search box + dropdown; palette; Notifications settings source | `Search` recent group; `.search-chip` chips; `.search-chip` style chips; `savedSearches`; normal bell items |
| Tool pins and shared state | Pin buttons in Calculator, Graph, Timer card headers; `tool` Home widget | Normal widget layout saving with `config.pinned`; compact timer uses the shared timer engine; `ctx.actions` header slot |
| School data links | Calculator "From marks", Formula sheets "For your classes", Timer "Choose a task", Graph "Plot marks" | `btn small` + popover in card heads; chip row; existing Compass helpers (works in Demo mode) |
| Graph extras | Function plotter header (`Graphs ▾`), Function graph header (`Trace`), point table row | `.add-menu` popover; toggle button; `.ref-row` table; `tools.graph.saved` |

Every new piece of saved data has a sanitiser, a size cap and a place in
backups (`backup.js` `BACKUP_KEYS` / `checkBackup`), and every new setting is
found by the Customise search.

---

## 10. Where to change what

| Area | Styles (in `styles/`) | Scripts (in `content/`) |
|---|---|---|
| Design tokens, dark theme, `[hidden]` | `tokens.css` | `settings.js` (`applySettingsToHost`) |
| Shell, app bar, search box, page frame, soft edges | `shell.css`, `layouts.css` | `main.js`, `fx.js` (`updateEdgeFade`) |
| Studio / Dock layouts, flair | `layouts.css`, `layout-v037.css` | `main.js`, `settings.js` |
| Card and button basics, headings | `home.css` | — |
| Home grid, edit bar, widget frames, settings box | `widgets.css`, `layout-v037.css` (per-widget style) | `home.js` |
| Widget interiors | `widgets-more.css`, `brief.css`, `tools.css` (`.tool-widget`) | `widgets.js`, `widgets-live.js`, `widgets-school.js`, `widgets-custom.js`, `brief.js`, `tools.js` |
| Colours and palettes | `settings-colours.css`, `settings.css` | `palette.js`, `palette-ui.js` |
| Customise drawer, settings rail and rows, settings search | `layout-v037.css`, `settings.css`, `settings-colours.css`, `qol.css` | `customise.js`, `settings-ui.js`, `settings.js` |
| Menus, popovers, palettes, toasts | `menus.css`, `shell.css`, `layout-v037.css`, `layouts.css`, `notifications.css`, `qol.css`, `notifications-extra.css`, `docs-favourites.css`, `motion.css` | `overlay.js`, `main.js`, `search.js`, `notify.js` |
| Glass, refraction, glass surface lists | `glass.css`, `glass-surfaces.json` | `refract.js`, `refract-gl.js`, `refract-gpu.js`, `settings.js` |
| Motion, hover, press, nav pill, orbs, glow | `motion.css`, `layout-v037.css` | `fx.js`, `settings.js` |
| Spacing scaling by density | `spacing.css` | — |
| Search dropdown, filters, chips, recents, saved searches | `shell.css`, `qol.css`, `notifications-extra.css`, `layout-v037.css` | `search.js`, `main.js`, `overlay.js`, `notify.js` |
| Tasks list, grades, goals, task window, Planner | `lists.css`, `settings-colours.css`, `arrange.css`, `events.css`, `nav-extras.css`, `spacing.css` | `tasks.js` |
| News feed and Chronicle | `news.css`, `news-layout.css` | `news.js`, `chronicle.js` |
| Calendar week/month/term, lessons, events | `timetable-base.css`, `lessons.css`, `timetable-page.css`, `qol.css` | `timetable-page.js`, `render.js`, `events.js`, `custom-events.js`, `ics.js` |
| Floating windows, class and task windows | `lessons.css`, `class-window.css`, `layout-v037.css` (split) | `window.js`, `lesson.js`, `classes.js`, `tasks.js` |
| Tools page and tools | `tools.css` | `tools.js`, `tools-calc.js`, `tools-convert.js`, `tools-formulas.js`, `tools-cite.js`, `tools-circuits.js`, `tools-board.js`, `tools-graph.js`, `tools-timer.js` |
| Staff, Locations, Classes, Reports, Photos, Docs | `lists.css`, `docs-favourites.css`, `reports-photo.css`, `lessons.css` | `staff.js`, `rooms.js`, `classes.js`, `reports.js`, `photo.js`, `docs.js`, `tree.js` |
| Attendance, Health, What's new, demo, notices | `settings.css`, `health.css`, `widgets-more.css`, `session.css` | `attendance.js`, `health.js`, `changelog.js`, `demo.js`, `session.js` |
| Background layer and viewer | `shell.css`, `tokens.css`, `settings.css` | `settings.js` (background), `photo.js` |
| Notifications bell, dropdown, page, toasts | `notifications.css`, `notifications-extra.css` | `notify.js`, `main.js` |
| Palette entries and commands | — | `overlay.js`, `tools.js` (`paletteCommands`), `home.js` (`homePresetCommands`) |

---

## 11. Keep in step

- Read defaults from `content/settings.js` (`SETTINGS_DEFAULT`) and
  `styles/tokens.css`, not from this file alone. When a default or range
  changes, update the matching table here.
- Edit `styles/*.css` only. Run `npm run build:css` after changing styles or
  `glass-surfaces.json`; `npm run check` runs the `--check` freshness test.
- A new surface class must be added to the right list in
  `glass-surfaces.json` (glass, refraction, rows, inner, lessons, controls,
  FX cards, tilt, glow, surfaces, titles, rows) before a `__TOKEN__` can
  include it.
- A new setting goes in `SETTINGS_DEFAULT` and `sanitiseSettings`. A new
  widget type goes in `WIDGETS` and is noted in 7.7 and 8.1 if it is part of the
  default layout. A new saved key goes in `BACKUP_KEYS` and `checkBackup`.
- Keep colours as CSS variables so palettes, glass and flair keep working.
  Check new text colours against both themes (and over glass or an image use
  `--bc-safe-surface` / `--bc-safe-text`).
- Motion: transform and opacity (or translate/scale/rotate) only; respect
  reduced motion and reduced transparency; no animation on live output.
- If a page adds a new top-level container, give it `gap: var(--page-gap)` and
  zero outer margins so it follows Page gap.
