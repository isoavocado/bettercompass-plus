# DESIGN.md — Compass Timetable

Design tokens and patterns as they exist in the code at **v0.35.0** (`content/timetable.css`, `content/settings.js`).
Nothing here is aspirational: every value below is read from the source. Where a value is user-configurable in
Settings, the default is given and the range is noted.

> **Fonts:** this project uses **no Google Fonts and no web fonts at all**. Type is the operating system's UI font
> (`system-ui`). See [Typography](#typography).

---

## 1. How the styling is built

- The whole UI lives in a **shadow root** attached to a host element (`cct-tt-host`). All tokens are CSS custom
  properties set on `:host`, so Compass's own page CSS cannot leak in or out.
- **One stylesheet** (`timetable.css`), no build step, no framework. Theme, accent, font size, UI scale, corner radius
  and spacing density are written onto the host by `applySettingsToHost()` in `settings.js`.
- **Scale model:** font sizes are written `calc(Npx * var(--fs, 14) / 14)`, where `--fs` is the user's base font size
  (default 14, range 11–22). So "12px" in the CSS means "12 px at the default size".
- **UI scale** (`--z`, default 1, range 0.7–1.5): the shell is sized `100vw / --z` and then `transform: scale(--z)`.
- `[hidden] { display: none !important; }` is the first rule, so the `hidden` attribute always wins.

---

## 2. Colour

### 2.1 Core palette (light and dark)

| Token | Role | Light | Dark |
|---|---|---|---|
| `--bg` | Page and menu background | `#ffffff` | `#14161a` |
| `--card` | Card / button / input surface | `#f5f6f8` | `#1e2127` |
| `--text` | Primary text | `#1b1f24` | `#e8eaed` |
| `--muted` | Secondary text, labels, icons | `#667085` | `#9aa3ad` |
| `--line` | Borders and dividers | `#e3e6ea` | `#2b2f36` |
| `--accent` | Brand / active / primary action | `#2951a5` | `#2951a5` (same; user-pickable, `#rrggbb` only) |

- Theme is `auto` (follows `prefers-color-scheme`), `light` or `dark`, via `data-theme` on the host.
- Text on the accent is `var(--on-accent, #fff)`. With the built-in colours `--on-accent` is not set, so it is `#fff`. When a
  palette is active (see 2.5) `--on-accent` is set to `#ffffff` or `#111111`, whichever reads better on that accent.
- Main content area background: `color-mix(in srgb, var(--card) 55%, var(--bg))`.
- Cards use `--surf` and the sidebar uses `--surf2`: `color-mix(in srgb, var(--bg|--card) calc(var(--panel-a) * 1%), transparent)`.
  `--panel-a` (default 100) is how solid they are, so a background image can show through.

### 2.2 Semantic colours (hard-coded)

| Colour | Hex | Used for |
|---|---|---|
| Danger / overdue / error text | `#d64545` | `.status.error`, overdue task meta, high-priority chip, `tone-bad` |
| Current-time line | `#e5484d` | Timetable "now" line and its 8 px dot |
| Attendance tone: OK | `#2e9e5b` | `.tone-ok` (also the "Latest" chip in What's new) |
| Attendance tone: off-site / info | `#3b82c4` | `.tone-off` |
| Attendance tone: warning | `#d9a400` | `.tone-warn` |
| Attendance tone: absent | `#d64545` | `.tone-bad` |
| Attendance tone: none | `#8a8f98` | `.tone-none` |
| Invalid input border | `#d9534f` | Quick-links URL field (`.ql-form input.bad`) |
| Lesson fallback colour | `#888` | `--accent-card` when a subject has no colour |
| Overlay black | `#000` | `.bg-dim` darkening over a background image (`--bg-dim`, 0–100%) |

Tone colours are applied as a tint: `background: color-mix(in srgb, var(--tone) 22%, var(--surf))`.
Lesson cards take a per-subject colour from the user (`--accent-card`, `--tint`, `--tint-pct` default 35%).

### 2.3 Decoration colours (flair)

| Hex | Use |
|---|---|
| `#af52de` (purple) | Gradient partner to the accent in the title bar (`linear-gradient(accent, accent 35% → #af52de)`), the Bold-flair card glow, and the animated header line |
| `#ff2d55` (pink-red) | End stop of the Bold-flair animated header line: `linear-gradient(90deg, transparent, accent, #af52de, #ff2d55, transparent)` |

### 2.5 Palettes (Settings > Colours, default **off**)

A palette replaces the six core colours and the accent, and defines two more. The light and dark halves are written to the host
as inline `--bg --card --text --muted --line --accent --accent2 --accent3 --on-accent` for the theme in use ("match system"
re-applies when the system theme changes). `--accent2` and `--accent3` feed the title bar gradient and the glows (fallbacks `#af52de` and `#ff2d55`).

Sources: **image** (colours found in the background by k-means in OKLab, with "most vivid", "most common" or one of five swatches as the seed),
**colour** (one chosen colour) or **custom** (all eight colours by hand, light and dark). Twelve schemes turn the seed into accents and a tinted neutral:
Material You, Tonal spot, Vibrant, Expressive, Faithful, Neutral, Monochrome, Analogous (+/-30 degrees), Complementary (+180), Split-complementary (+150, +210),
Triadic (+120, +240), Tetradic (+90, +180).

Lightness is fixed per role in OKLCH, so contrast holds for every seed: light theme bg .985 / card .955 / text .21 / quiet text .50 / line .89 / accent .46;
dark theme bg .165 / card .215 / text .93 / quiet text .72 / line .32 / accent .76. Measured worst cases across all schemes and nine seeds: text 15.6:1, quiet text 5.6:1,
accent 6.4:1, text on accent 6.7:1. Colours outside the screen's range lose chroma, never lightness. A "Your own CSS" box is added last.

**Subject colours** (`palette.tints`): `subject` leaves lesson and task colours as Compass or you set them; `tone` keeps each subject's hue and uses
the palette accent's lightness and strength (greys are left alone); `palette` assigns subjects the palette's three accents and a lighter/darker variant of each (six
colours, chosen by a hash of the subject name so a subject always gets the same one). A colour set by hand for a subject always wins.

### 2.4 Liquid glass (optional, `data-liquid`)

| Token | Light | Dark |
|---|---|---|
| `--lg-tint` (RGB triplet) | `255, 255, 255` | `0, 0, 0` |
| `--lg-a` (overlay strength) | `.3` (setting: 30%) | `.3` |
| `--lg-blur` | `20px` | `20px` |
| `--lg-gradient` (background when there is no image) | `linear-gradient(135deg, #ffffff, #e6f0ff)` | `linear-gradient(135deg, #0f2027, #203a43, #2c5364)` |
| `--lg-border` | `rgba(255,255,255,.55)` | `rgba(255,255,255,.1)` |
| `--lg-shadow` | `0 8px 32px rgba(31,38,135,.18), inset 0 1px 0 rgba(255,255,255,.6)` | `0 8px 32px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.08)` |

Glass surface: `backdrop-filter: blur(var(--lg-blur)) saturate(130%)`. Besides `.card` (not inside a widget), `.nav`, `.win` and `.menu`, any panel can opt in with `class="glass"` (task groups, event months, the month calendar, the settings rail); refraction applies to it too. Optional extra surfaces (each its own host attribute):
`data-glass-lessons` (timetable lessons, tint at 75% of `--lg-a`, blur at 60%), `data-glass-rows` (list rows, tabs, option cards; 55%),
`data-glass-inner` (blocks inside windows; 70%) and `data-glass-controls` (buttons and inputs; 110%, off by default). Defaults for the rest of the glass settings:
refraction 50%, chromatic aberration 30%, edge depth 36 px, bend distance 100%, rim clarity 90%, edge shine 20%.

---

## 3. Typography

### 3.1 Families

| Token | Stack | Where |
|---|---|---|
| UI font | `system-ui, sans-serif` | Everything (set on `:host`; `font: inherit` on buttons and inputs) |
| Monospace | `ui-monospace, monospace` | Diagnostics (`.set-diag`) and inline `code` in What's new |

There is **no `@font-face`, no `@import` and no Google Fonts link** anywhere. The result is San Francisco on macOS/iOS,
Segoe UI on Windows, and the system UI font on Linux. To add a web font later, load it into the shadow root's
`<style>` (a page-level `<link>` will not reach inside it) and change the one `font-family` on `:host`.

### 3.2 Base

`font-size: calc(var(--fs) * 1px)` (default 14 px), `line-height: 1.4`, `color: var(--text)`.

### 3.3 Hierarchy (sizes at the default 14 px base)

| Role | Size | Weight | Notes |
|---|---|---|---|
| Hero numeral (countdown) | 56 px | 760 | `letter-spacing: -.03em`, tabular numerals, accent colour |
| Hero numeral (clock) | 46 px | 720 | `-.02em`, tabular numerals |
| Hero numeral (weather temperature) | 44 px | 720 | `-.03em` |
| Page title `h1` (Studio layout) | 26 px | bold (UA default) | Classic layout is 20 px |
| Page title `h1` (Classic layout) | 20 px | bold (UA default) | Gradient + icon tile with flair on |
| Section heading / week title | 16 px | — | `.week-title`, `.brand` (brand is 700) |
| Card title, widget title | 14 px | — | `letter-spacing: .02em` |
| Body | 14 px | 400 | Inherited |
| Lesson title | 14 px | 600 | `.title` |
| Meta, time, helper text, `.btn.small` | 12 px | 400 | Muted colour; times use `font-variant-numeric: tabular-nums` |
| Day heading (timetable) | 12 px | — | Uppercase, `letter-spacing: .04em`, muted |
| Group label | 11 px | — | Uppercase, `letter-spacing: .06em`, muted |
| Chip | 11 px | — | Pill, `padding: 2px 8px` |

Sizes used in the stylesheet: 10, 11, 12, 13, 14, 15, 16, 18, 20, 26, 30, 40, 44, 46, 56 px. Weights used: 400, 600
(the workhorse, 16 uses), 700, 720, 760. Tracking: 0 for body; `-.01` to `-.03em` on large numerals; `+.02` to `+.07em`
on small caps-style labels.

---

## 4. Spacing

### 4.1 Fluid tokens (set on `.main`)

| Token | Value | Notes |
|---|---|---|
| `--pad` | `0.7` compact · `1` normal · `1.3` relaxed | User "Spacing" setting; multiplies the tokens below |
| `--gap` | `calc(clamp(10px, .7vw + 6px, 20px) * var(--pad))` | The one gap between cards, grid items and sections. Studio: `clamp(14px, 1.1vw + 7px, 26px)` |
| `--col` | `clamp(16rem, 20vw, 26rem)` | Preferred column width for lists |
| Main area padding | `calc(clamp(12px, 2.2vw, 30px) * var(--pad))` | Studio: `clamp(12px,1.6vw,28px)` top, `clamp(12px,3vw,56px)` sides, `clamp(24px,4vw,64px)` bottom |
| Card padding | `calc(clamp(12px, .8vw + 7px, 20px) * var(--pad))` | |

### 4.2 Fixed values that recur

- **Gaps:** 8 px (most common, 20 uses), 10, 6, 4, 14, 12, 2 px.
- **Control padding:** buttons `6px 12px`; small buttons `4px 10px`; text inputs `6px 8px`; nav items `9px 12px`;
  chips `2px 8px`; list rows `10px 12px`; lesson cards `10px 12px`.
- **Page header (`.top`):** `padding: 14px 24px`, `padding-right: 160px` (room for the toggle), bottom border 1 px `--line`.
- **Sidebar:** `padding: 16px 12px`, `gap: 4px`, 220 px wide (64 px collapsed).

---

## 5. Radii

| Value | Used for |
|---|---|
| `var(--radius)` = **12 px** (user range 0–24) | Cards, lesson blocks, menus, windows |
| `calc(var(--radius) + 6px)` | Cards in the Studio layout (18 px at default) |
| `calc(var(--radius) * .5)` | Compact inner blocks |
| **10 px** | Sidebar nav items, settings sub-panels, hour strip |
| **8 px** | Buttons, text inputs, selects (the most common fixed value) |
| 6 px / 4 px / 3 px / 2 px | Small inner elements, code spans, accent bars |
| **999 px** | Pills: chips, version badges, the "Custom view" toggle, Studio nav and its items |
| 50% | Dots and ripples |
| 16 px | Specific panels |

---

## 6. Elevation and borders

- **Border:** inputs and buttons use `1px solid var(--line)`. **Cards, widgets, windows and menus** use the user-configurable
  `var(--bw, 1px) var(--bs, solid) var(--bc, var(--line))` (Settings > Appearance > Card borders: width 0–6 px, style
  solid / dashed / dotted / double, colour theme / accent / `#rrggbb`, strength 0–100%). `--bc` is the colour mixed with
  transparent for the strength. Glass uses `--bc-glass` (only set when the border is customised) before falling back to `--lg-border`.
- **Shadows:**
  - Toggle button: `0 2px 8px rgba(0,0,0,.3)`
  - Studio nav pill: `0 6px 24px rgba(0,0,0,.12)`
  - Menus: `0 10px 40px rgba(0,0,0,.4)`
  - Dragged widget: `0 14px 40px rgba(0,0,0,.35)`
  - Hover fill / lift on buttons and cards: `0 8px 24px rgba(31,38,135,.3)` / `0 12px 40px rgba(31,38,135,.3)` (bluish)
  - Active nav pill (flair): `0 6px 18px color-mix(in srgb, var(--accent) 45%, transparent)`
- **z-index:** content 0–3, dragging 20, floating windows `2147483001`, toggle and menus `2147483647`.

---

## 7. Buttons and controls

### 7.1 `.btn` (default)

```css
border: 1px solid var(--line);
background: var(--card);
color: var(--text);
border-radius: 8px;
padding: 6px 12px;
font: inherit;
cursor: pointer;
```

| Variant | Differences |
|---|---|
| `:hover` | `filter: brightness(1.08)` |
| `.btn.primary`, `.btn.active` | `background: var(--accent); color: #fff; border-color: transparent` |
| `.btn.small` | `padding: 4px 10px; font-size: 12px` |
| `:disabled` | `opacity: .55; cursor: default` |
| Nav item | No border or fill, `padding: 9px 12px`, `radius: 10px` (Studio: 999 px, `8px 16px`); hover `color-mix(text 8%, transparent)`; active = accent fill |
| Toggle (`.fab`) | Fixed top-right 12 px, `padding: 8px 14px`, pill, accent fill, white text, weight 600 |
| Chip | Pill, 1 px border and text in `--chip` (defaults to line/muted), 11 px |
| Inline icon action | Borderless, muted, `padding: 2px 6px`, `radius: 6px`, 60% opacity rising to 100% on hover (`.todo-x`) |

**Press physics on cards** (Settings > Motion, default *Jelly* at 60%): pressing a `.card` runs a small spring simulation
(`fx.js` `initSquish`) on the independent `scale`, `translate` and `rotate` properties, so it never fights the hover transform.
Styles: subtle (stiffness 520, damping 40), jelly (240 / 11), stretch (200 / 13), wobble (190 / 7). A big card gives up
a few pixels rather than a few percent, and the lean is capped at ~9 px. Pressing a button or link inside the card does
nothing, and it is off in customise mode and under `prefers-reduced-motion`. A soft ring (`.shock`, accent at 38%) spreads
from the press point, clipped to the card's own shape.

**Motion on buttons** (user-selectable, default `both`):
`transition: transform, background, color, box-shadow calc(.3s * var(--tk)) var(--ease)`;
*press* = `scale(.94)` on `:active`; *fill* = turns accent-filled on hover. Optional click ripple (off by default).

**Sounds** (Settings > Sounds, default **off**; `sounds.js`, `sounds-ui.js`): no design tokens, but a few conventions. Sounds are
synthesised with Web Audio from the layer lists in `SND_DEFS`; a *pack* (`SND_PACKS`) maps each action (`SND_EVENTS`) to one of them, and
an action can instead use `none` or the user's own file. Listeners are delegated on the shadow root: any element with a pointer cursor
(or a native control) plays *click*, `.nav-item` / `.set-tab` play *nav*, checkboxes play *toggleOn/Off*, drop-downs / radios / colour
inputs play *select*, range inputs play *slider* (pitch follows the value), and *hover* is mouse-only and off by default. An element
can opt out with `data-snd="none"`, or play another action with `data-snd="<action>"`. Code that opens or closes something calls
`playSound('open' | 'close' | 'success' | 'error')` itself. Master volume is `(volume / 100)^1.5`, times the per-action volume.

### 7.2 Inputs

Text, number, date, time and select share: `padding: 6px 8px; border: 1px solid var(--line); border-radius: 8px;
background: var(--card) (menus) or var(--bg); color: var(--text); font: inherit`. Field labels are 12 px muted and stack
above the control (`.row`, `gap: 4px`).

---

## 8. Layout structure

### 8.1 Shell

```
:host (shadow root)
├─ .bg                     fixed, full screen: --bg, optional blurred image, dim layer, optional glow orbs
├─ .shell                  grid
│  ├─ .nav                 220 px sidebar (64 px collapsed)
│  └─ .content             flex column
│     ├─ .top              page title + date
│     └─ .main             the scroller; container "main"; holds the page
└─ .fab                    "Custom view" / "Show original" toggle, fixed top-right
```

- **Classic:** `grid-template-columns: 220px minmax(0, 1fr)`. Sidebar has right border, brand, page buttons, collapse toggle.
- **Studio:** `.nav` becomes a floating pill centred at the top (`width: fit-content`, `margin: 12px auto 0`,
  `padding: 5px`, radius 999 px, `max-width: max(320px, 100% − 340px)`), no brand or collapse button, header has no
  border, titles 26 px, content centred to **max 1840 px**, cards rounder, dense grid packing.
- **Narrow (< 900 px):** sidebar turns into a horizontal strip across the top; one column.
- Pages reflow by the width of `.main` (container queries), not the window.

### 8.2 Pages

- A page is a stack or grid of `.card`s inside `.main`. Shared grids use `repeat(auto-fit, minmax(min(100%, clamp(…)), 1fr))`
  with `gap: var(--gap)`:
  tasks `clamp(19rem, 26vw, 30rem)`, classes `clamp(14rem, 16vw, 19rem)`, settings `clamp(21rem, 32vw, 34rem)`,
  staff `var(--col)`.
- **Week timetable:** `repeat(auto-fit, minmax(170px, 1fr))`, `gap: 12px`.
- **What's new:** a single column, max 980 px, collapsible release cards.
- **Learning tasks:** `.tasks-split` is two equal columns: grades by subject (`.tasks-side`, sticky) and the task list (`.tasks-main`, one column).
  Under 900 px of content width it is one column. The list is one **panel per group** (`.task-group`: class, subject or due date): a header
  button (chevron, name, "n overdue" and "n to do" chips, count) on a wash of the subject colour, a 4 px left bar in that colour, and plain
  rows (`.task`, 1 px dividers) underneath. Collapsing a group animates its height. A task opens in a window.
- **Task window:** `.tw-win` is two panes: your side (`.tw-side`, 270-340 px: hero, Results, Your submissions, Submit work) and the instructions
  (`.tw-detail`, the rest, text 15 px / 1.6 line height, capped at 70 characters wide).
- **Timetable page:** a bar (Week / Month / Term tabs, previous / Today / next, an 18 px / 700 label with the term-week pill, a term picker) over the
  chosen view. Month = a 5- or 7-column calendar (cells 7.5 rem tall; the date is a small round button, lessons are 12 px bars with a 3 px left bar in the
  subject colour; days outside the term are shaded). Term = a grid of weeks (6.5 em label column + 5 day cells; each lesson is a 5 px stripe in its subject
  colour; today has a `#e5484d` ring) and a legend.
- **Events page:** one panel per month (`.ev-month` heading with a count), a row per event: a 46 px date tile (accent at 16%: day number 18 px, weekday 11 px),
  name, time and place, and status chips (consent given in green, consent needed / payment due in amber).
- **News feed:** a 14 px / 600 muted heading per day.
- **Settings:** `.settings-shell` = a 220 px tab rail (`.set-tabs`, sticky; Appearance, Colours, Layout and pages, Motion, Liquid glass,
  Timetable, Subjects, Advanced) beside the sections of the chosen tab. Active tab: accent at 16% fill and a 3 px accent bar.
  Under 760 px of content width the rail becomes a horizontal strip.

### 8.3 Home grid (v0.29.0+)

- `.widgets` is a **12-column grid**, `gap: var(--gap)`, row unit `--rowh = 24px × --fs/14`.
- Each widget stores `{ x, y, w, h }` (column, row, columns, rows) and is placed with plain inline
  `grid-column: <x+1> / span <w>; grid-row: <y+1> / span <h>` (set by `placeNode()` in `home.js`). Do **not** use custom
  properties named `--gx` / `--gy` for this: the cursor glow writes pixel values to those on every card.
- Widgets are cards with a header (`⠿` drag handle, title, widget actions, ⚙ and ✕ in edit mode), a scrolling body,
  and a corner resize grip. Dropping or resizing pushes overlapping widgets down and pulls the rest up.
- Below ~720 px wide the grid is one column in reading order and dragging is off.

Widgets: Welcome, Clock & date, Timetable, Attendance, Up next, News, Tasks due, Countdown, Weather, To-do, Notes, Quick links,
What's new, **Custom (HTML and CSS)**, **School holidays** and **Term progress** (the last two read real term dates from Compass).

Default home layout (columns × rows): Welcome 8×6 and Clock 4×6; Timetable 8×20 and Attendance 4×20;
Up next, News and Tasks 4×8 each.

---

## 9. Motion

| Token | Default | Notes |
|---|---|---|
| `--tk` | `1` | Duration multiplier = `100 / speed setting` |
| `--ease` (feel: iOS) | `cubic-bezier(.32, .72, 0, 1)` | Others: smooth `(.4,0,.2,1)`, snappy `(.2,.9,.3,1)`, linear, plus sampled-spring `linear()` curves for *spring* (ζ .62) and *bouncy* (ζ .38) |
| `--stagger` | `50ms` | Delay between cards entering |
| Page enter | rise, ~`.55s × --tk` | none / fade / rise / scale / blur / slide |
| Card hover | lift | none / lift / scale / tilt (tilt 8°) |
| Button transitions | `.3s × --tk` | |
| Sliding nav highlight | `.4s × --tk` | On by default |
| Window open | pop, `.3s × --tk` | |
| Widget reflow (FLIP) | `220ms × --tk` | Drop glide 160 ms |

`prefers-reduced-motion: reduce` is honoured.

---

## 10. Visual flair (Settings > Pages, default **Subtle**)

- Accent bar before card/widget titles: 4 px wide, `1.05em` tall, `linear-gradient(accent, accent 35% → #af52de)`.
- Soft corner glow on each card: `radial-gradient(120% 90% at 0% 0%, accent 13%, transparent 55%)`.
- Nav icon hover: `translateY(-2px) scale(1.18) rotate(-6deg)`.
- **Bold** adds stronger glows (24% accent, 16% `#af52de`), a 5 px glowing title bar, an animated 2 px gradient line under
  the page header (`7s` linear loop) and a pop animation on the active nav icon.

---

## 11. Content patterns

- **Card heading:** 14 px, tracking `.02em`, 12 px bottom margin.
- **List row / feed item:** 10–12 px padding, 1 px top divider in `--line`, 12 px muted meta line.
- **Class window (lesson popup):** a header block (`.lw-hero`: lesson title 18 px / 700, date and time, status chips, a 4 px
  left bar in the subject's colour, tinted 10% into the card colour), then a grid of small cards (`.lw-card`: 24 px icon tile +
  sentence-case 13 px / 600 heading) for teacher, room and class, then the lesson plan in its own card. Cards use the same
  configurable border and `calc(var(--radius) * .8)`.
- **Photo viewer:** full-screen overlay (`.pv`, black at 78% with a 6 px blur), the photo up to 92vw × 78vh in a `--radius`
  frame, name underneath, Download (primary) and Close buttons top right. Esc closes it without closing the window behind.
- **Term strip:** a 28 px bar (`.ts`) where each term is a block positioned in proportion to the calendar (past terms accent
  at 14%, other terms 30%, current term solid accent) and a 2 px `#e5484d` line marks today.
- **Lesson block:** card surface, 4 px left border in the subject colour, subject tint fading from the top, `10px 12px` padding.
- **Pills:** version badge `.cl-ver` = accent at 22% on transparent, 700 weight; week badge = accent at 24%.
- **Status text:** `.status` muted, 8 px vertical margin; `.status.error` is `#d64545`.
- **Empty states:** one muted sentence that says what to do next ("Press Customise, then ⚙ to pick one.").
- External text is always inserted with `textContent` (never `innerHTML`), including the changelog.

---

## 12. Quick reference (copy-paste)

```css
:host {
  --bg: #ffffff;  --card: #f5f6f8;  --text: #1b1f24;  --muted: #667085;  --line: #e3e6ea;
  --accent: #2951a5;
  --radius: 12px;
  font-family: system-ui, sans-serif;  font-size: 14px;  line-height: 1.4;
}
:host([data-theme="dark"]) {
  --bg: #14161a;  --card: #1e2127;  --text: #e8eaed;  --muted: #9aa3ad;  --line: #2b2f36;
}
```
