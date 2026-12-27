# Handoff

Everything you need to work on Complus: what it is, how it is put
together, how to debug it, and what is still open.

**Current version: 0.58.0** (61 content scripts including `compat.js`, plus
the shared core and generated CSS).

---

## 0. Where everything is

### The absolute paths

```
/home/benb/Documents/Codes/compass-timetable-v0_35_0/            <- the parent folder
├── bettercompass-plus/                                         <- THE REPOSITORY (work here)
│   ├── HANDOFF.md          <- this file
│   ├── README.md           <- for people who install it
│   ├── DESIGN.md           <- the design tokens (OUT OF DATE, see section 11)
│   ├── manifest.json       <- the extension manifest (the version lives here)
│   ├── background.js       <- background helper (service worker in Chrome, event page in Firefox)
│   ├── popup.html/.js       <- the toolbar popup
│   ├── options.html/.js/.css  <- the options page (extra Compass address)
│   ├── icons/               <- toolbar and notification icons
│   ├── scripts/             <- build/check helpers, never shipped
│   ├── dupcheck.py         <- the duplicate-name check
│   ├── THIRD_PARTY_NOTICES.md
│   ├── LICENSE
│   ├── content/            <- every content script + the stylesheet
│   └── tools/              <- the probe harness (development only, never shipped)
│
└── releases/                       <- every release zip (not in git)
    └── bettercompass-plus-v0.56.0.zip   <- the current one
```

The release zips are built **into `../releases/`**, one level above the
repository, so they do not end up inside the next zip.

### The git remote

```bash
git remote -v          # https://github.com/isoavocado/bettercompass-plus.git
git clone https://github.com/isoavocado/bettercompass-plus.git .
```

Everything is committed and pushed, so a lost working directory is only a
`git clone` away. The release zips are on the GitHub releases page as well.

### `content/` — every script, and what it is for

| File | What it does |
|---|---|
| `api.js` | Every Compass request, with the caches. `resolveUserId()`, `getEvents()`, `getFeed()`, `getTasks()`, `fetchChronicle()`, `getUserDetails()` and the rest. |
| `arrange.js` | Drag to reorder: the Home widgets, the task groups, any list. |
| `attendance.js` | The attendance page: the day timeline, the half-day calendar, the term summary. |
| `backup.js` | Export and import the settings. |
| `changelog.js` | The "What's new" data (`CHANGELOG`) and the page that shows it. |
| `chronicle.js` | The Chronicle panel: the request's answer, and the entries as news items coloured by rating. |
| `classes.js` | The Classes page: the classes you teach, with their sizes. |
| `customise.js` | The Customise drawer (the settings live in it). |
| `custom.js` | Subject and teacher nicknames, and the colours you set for them. |
| `events.js` | The Events page and the event window. |
| `fx.js` | Motion: 3D tilt, the press physics, the cursor glow, the page entrance, the nav pill. |
| `home.js` | The Home grid: the widgets, the layout, the editing mode. |
| `icons-data.js` | The Phosphor icon paths (generated). |
| `icons.js` | `iconNode()`, the icon styles, the emoji fallbacks. |
| `lesson.js` | The lesson window: the class's lessons, the lesson plan, the class resources. |
| `main.js` | The app shell: the app bar, the navigation, the routing, the profile menu, the studio dropdowns. |
| `news.js` | The news feed: the post cards, the search, the save and read actions. |
| `notify.js` | The notifications page, the bell, the toasts. |
| `overlay.js` | The shared dialog and drawer machinery. |
| `palette.js` | The colour engine: OKLCH, the schemes, `palOn()` for readable text. |
| `palette-ui.js` | The colour picker's interface. |
| `photo.js` | The full-screen photo viewer, the downloads, the zip of all the photos. |
| `refract-gl.js` | The WebGL shader: the refraction, the blur, the panel drawing. |
| `refract.js` | The liquid glass layer: the canvas, the panels, the scroll handling. |
| `render.js` | `el()`, the event normalisation, the timetable renderer, `animateHeight()`. |
| `reports.js` | The Reports page and the NAPLAN radar charts. |
| `rooms.js` | The Locations page. |
| `session.js` | The signed-in state: `checkAuth()` and the signed-out notice. |
| `settings.js` | The settings themselves, the defaults, the validation, `applySettingsToHost()`. |
| `settings-ui.js` | The settings interface, with the tabs. |
| `sound.js` | The synthesised sounds. |
| `staff.js` | The Staff page, the photo downloads, the user lookup. |
| `tasks.js` | The Learning tasks page and the task window. |
| `terms.js` | The school terms and the week numbers. |
| `timetable-page.js` | The Calendar page: the week, month and term views. |
| `tools.js` | The Tools page: tabs, shared state (`tools` in `storage.local`), search and palette entries. |
| `tools-calc.js` | The scientific calculator panel. |
| `tools-convert.js` | The unit converter panel. |
| `tools-formulas.js` | The formula sheet and personal notes. |
| `tools-cite.js` | The citation builder panel. |
| `tools-circuits.js` | The Ohm's law and resistor calculator panels. |
| `tools-board.js` | The whiteboard: drawing, undo/redo and PNG export. |
| `tools-graph.js` | The graph plotter and point table. |
| `tools-timer.js` | The focus timer engine and panel. |
| `widgets.js` | The Home widget registry. |
| `widgets-live.js` | The live widgets: clock, weather, to-do, notes, links. |
| `widgets-school.js` | The school widgets: holidays, term progress. |
| `widgets-custom.js` | The custom HTML and CSS widget. |
| `window.js` | The floating windows: the geometry, the dragging, the grow animation, the divider. |
| `timetable.css` | The only stylesheet. |

### `tools/` — the probe harness

| File | What it does |
|---|---|
| `tools/firefox_probe.py` | The runner. `python3 tools/firefox_probe.py --help` |
| `tools/marionette.py` | The Marionette client (standard library only). |
| `tools/mock_compass.py` | The mock Compass server and its fixtures. |
| `tools/probes/00-diagnose.js` | Did the extension mount at all? |
| `tools/probes/pages.js` | The bug list, one check each. |
| `tools/probes/audit.js` | Every page and window, looking for layout errors. |
| `tools/probes/glass.js` | The liquid glass and the frame timings. |
| `tools/probes/glass-scroll.js` | Does the glass stay with the cards while scrolling? |
| `tools/probes/session.js` | The signed-out notice. |
| `tools/probes/chrome-01-extensions.js` | The browser's own extension registry. |
| `tools/README.md` | How to run and write a probe. |

### Where the harness writes

```
tools/out/report.json      <- the report: every probe's result
tools/out/<probe>.png      <- a screenshot per probe
tools/out/firefox.log      <- Firefox's own output
tools/out.log              <- the runner's output (it is run from the repository root)
```

`tools/out/` and `tools/out.log` are in `.gitignore`. **Look at the
screenshots**: several bugs were obvious in a picture and invisible in the
numbers.

### The other things that live outside the repository

| Path | What it is |
|---|---|
| `../releases/complus-vX.Y.Z.zip` | The built releases. |
| `https://github.com/isoavocado/bettercompass-plus/releases` | The same zips, with the notes. |
| `~/.clinerules` | Cline's own rules, if any. |
| `/tmp/rel/`, `/tmp/rel39/`, `/tmp/rel40/`, `/tmp/rel41/` | Scratch folders used to build the zips. Disposable. |

---

## 1. What this is

**Complus** is a Firefox and Chrome Manifest V3 extension that replaces a school's
Compass Education portal with a faster, customisable interface built from
Compass's own internal services. It runs entirely in the browser, using the
session you already have; nothing leaves the browser except Compass itself and
Open-Meteo (the weather widget).

One manifest drives both browsers: Chrome uses `background.service_worker`,
Firefox uses `background.scripts`, and `content/compat.js` (loaded first) points
`browser` at `chrome` when needed. Popup, options and background use the same
alias. Chrome content scripts cannot read `window.wrappedJSObject`, so
`resolveUserId()` asks the background to read `window.Compass` in the page's
MAIN world with `scripting.executeScript`.

It is a **content-script extension**, not a page-styled overlay:

- One host element `#cct-tt-host` is appended to `document.documentElement`.
- It carries one **open shadow root**, so the page's own CSS cannot leak in
  and the extension's CSS cannot leak out.
- `content/timetable.css` is the only stylesheet; everything is styled from it.
- The whole interface lives inside `.shell`, which is a grid:

```
:host (shadow root)
├─ <style>                  content/timetable.css
├─ .bg                      background: gradient / your image / glow shapes
│  └─ .lg-wrap > .lg-layer  the WebGL glass canvas (only when refraction is on)
├─ .shell                   grid: "appbar appbar" / "nav body"
│  ├─ header.appbar         brand · page search · notifications · Customise · profile · Show original
│  ├─ aside.nav             grouped pages, More, collapse
│  └─ .body > main.main     the scroller
│       └─ .page            max-width column, centred
│           ├─ .session-slot  the signed-out notice
│           ├─ .page-head     title, date, actions (sticky)
│           └─ .page-body     where every view renders
├─ button.fab               "Custom view" (shown when the extension is off)
└─ .nav-more                the More dropdown (outside .shell on purpose)
```

### Permissions

`storage`, `scripting`, `notifications`, and host permissions for
`https://*.compass.education/*` plus the two Open-Meteo hosts. Extra `https://`
origins are optional and requested only when the user adds one.

### The files

| Path | What it is |
|---|---|
| `content/` | 61 content scripts (including `content/compat.js`) + `timetable.css`. They share **one global scope**, in the order `manifest.json` lists them, so a name used twice is a real error. |
| `background.js` | Service worker in Chrome, event page in Firefox: weather/image fetches, extra-origin registration, stylesheet loading, page user ID in MAIN world, and desktop notifications. |
| `popup.html/.js`, `options.html/.js/.css` | Toolbar popup and options page. |
| `icons/` | Toolbar and notification icons generated by `npm run build:icons`. |
| `scripts/build_release.py` | Runtime-only release zip builder with version checks. |
| `tools/` | The probe harness (section 5). Development only; never shipped. |
| `DESIGN.md` | The design tokens. **Out of date** (it describes v0.34). |
| `dupcheck.py` | Prints the duplicate top-level names. Must print `none`. |

---

## 2. Quick start

```bash
cd /home/benb/Documents/Codes/compass-timetable-v0_35_0/bettercompass-plus

# checks (always run these before shipping)
for f in content/*.js; do node --check "$f"; done
python3 dupcheck.py                 # must print "DUPLICATE GLOBALS: none"
python3 -m json.tool manifest.json >/dev/null
git diff --check

# the real-browser probes (Firefox, ~30 s each)
python3 tools/firefox_probe.py --probe 00-diagnose,pages,audit
python3 tools/firefox_probe.py --probe glass
python3 tools/firefox_probe.py --probe session --signed-out

# build the release zip (see section 10)
python3 scripts/build_release.py --worktree --out /tmp/complus-test.zip
```

There is **no build step**. Editing `content/*.js` and reloading the extension
in `about:debugging` is the whole workflow.

### If the working directory has gone missing

Everything is pushed, so it is one command:

```bash
cd /home/benb/Documents/Codes/compass-timetable-v0_35_0
mkdir -p bettercompass-plus
cd bettercompass-plus
git clone https://github.com/isoavocado/bettercompass-plus.git .
```

The release zips in `../releases/` are not in git, so copy them back from
there (or download them from the GitHub releases page).


---

## 3. The choke points

Almost every bug in this project came from one of these being misunderstood.
Learn them and the codebase becomes easy.

| Choke point | Where | What depends on it |
|---|---|---|
| `show(id)` | `content/main.js` | **The only place a page is rendered.** Views render into `.page-body`; a view that reaches outside it breaks the page frame. |
| `applyAll()` | `content/main.js` | `settings.onChange`. Calls `applySettingsToHost(host)` and then `refractCtl.update()`. |
| `applySettingsToHost(host)` | `content/settings.js` | Turns the settings into CSS variables and attributes on the host. **Nothing else should set them.** |
| `themeColours` | `content/settings.js` | The colours the theme resolves to, kept in one place so code can work out what is actually on screen (the lesson cards need this). |
| `el(tag, cls, text)` | `content/render.js` | The element helper. Everything uses it. |
| `iconNode(key)` | `content/icons.js` | Icons by name, in the style the user picked. |
| `checkAuth(res)` | `content/session.js` | Every Compass request goes through it, so it is the one place that knows whether the session is still good. |
| `makeWindow(root, opts)` | `content/window.js` | Every floating window. Handles geometry, dragging, resizing and the grow animation. |
| `initRefraction(root, scroller)` | `content/refract.js` | The liquid glass. The most fragile part of the project (section 6). |

### The shared global scope

All the content scripts are loaded into **one** scope, so:

- A top-level `const` in one file is visible in every other file.
- Two files using the same top-level name is a **syntax error at load**, and
  the whole extension silently does nothing. `python3 dupcheck.py` catches it.
- The load order in `manifest.json` matters: `session.js` must come first (it
  defines `checkAuth`), `news.js` before `chronicle.js` (it uses `parseDate`,
  `htmlToText`, `fmtDate` and `dayHeading`), and `main.js` last.

**When you add a file, add it to `manifest.json` before `main.js`, and run
`dupcheck.py`.**

---

## 4. What the extension does

**Pages** (all in `VIEWS` in `content/main.js`): Home, Calendar, News feed,
Learning tasks, Events, Reports, Notifications, Staff, Locations, Classes,
Attendance, What's new. **Settings** is not a page: it opens the Customise
drawer.

**Three layouts** (`appearance.layout`): `classic` (left sidebar), `studio`
(the navigation folded into the app bar as dropdowns) and `dock` (the
navigation along the bottom). The same DOM serves all three; the CSS decides.

**Home** is a 12-column grid of drag-and-drop, resizable widgets: Up Next,
Timetable, News, Tasks, Countdown, Welcome, Attendance, Weather, Clock, To-Do,
Notes, Quick Links, School Holidays, Term Progress, What's New and custom
HTML/CSS. Each widget has its own style settings (font size, density, header,
background).

**Learning tasks** is a dual panel: the grades by subject on the left (sticky,
and clicking a bar filters the list on the right), the task groups on the
right. Each group is one panel with a row per task.

**News feed** is a single column of post cards. Since 0.40.0 the **Chronicle**
sits in a second column beside it, with the same design, coloured by rating.

**Liquid glass** is optional (Settings → Blur): a frosted look, and
optionally real WebGL refraction at the edges of the panels.

**Sounds** are synthesised with the Web Audio API (click, nav, window, toggle,
expand, success, error, notification), with a master switch, a volume, two
packs and an upload slot per effect.

**The signed-out notice** appears when Compass ends the session: a warm banner
with *Show the original Compass* and a link to the school's sign-in page.

---

## 5. The probe harness

This is the most valuable thing in the repository. Several of the bugs in this
project **could not be seen by reading the code**, and the harness is what
found them.

`tools/` runs the real extension inside real Firefox and reports what it does.

```bash
python3 tools/firefox_probe.py                       # every probe
python3 tools/firefox_probe.py --probe glass         # just one
python3 tools/firefox_probe.py --signed-out          # act as a signed-out visitor
python3 tools/firefox_probe.py --width 1100          # a narrow window
python3 tools/firefox_probe.py --out /tmp/probe      # somewhere else for the report
```

The report lands in `tools/out/report.json`, with a screenshot per probe beside
it. **Look at the screenshots.** Several bugs were obvious in a picture and
invisible in the numbers.

### The pieces

| File | What it does |
|---|---|
| `tools/marionette.py` | A client for Firefox's built-in remote protocol (Marionette). **Standard library only**: no pip install, nothing to set up. |
| `tools/mock_compass.py` | A stand-in for a school's Compass: a plain page, the CSS file, and JSON answers for the calendar, news, tasks, staff, locations, terms, events and the Chronicle. |
| `tools/firefox_probe.py` | The runner: copies the extension, starts the mock, starts headless Firefox, injects the content scripts, runs the probes, writes the report. |
| `tools/probes/*.js` | The probes (below). |

### The probes

| Probe | What it checks |
|---|---|
| `00-diagnose.js` | Whether the extension mounted at all: the host element, the shadow root, the shell, the app bar. **Run this first when something looks wrong.** |
| `pages.js` | The bug list, one check each: the task cards are the same width, a lesson's text follows the colour on screen, a window grows out of the card, the Chronicle is beside the feed and coloured by rating, the studio bar highlights the current group. |
| `audit.js` | Every page and every window, looking for layout errors: a class the stylesheet has never heard of, a panel wider than the page, text spilling its box, the page scrolling sideways, a window off the screen or empty. |
| `glass.js` | The liquid glass: the host attributes, the CSS variables, the computed `backdrop-filter`, and the frame times while scrolling, with the glass off, on, and with the refraction at 0%. It drives the real Customise drawer. |
| `glass-scroll.js` | Whether the glass stays with the cards while the page scrolls, and how tall the page really is. |
| `session.js` | The signed-out notice: that it appears, what it says, that the link points at `/login.aspx`, that it can be dismissed, and that **Show the original Compass** switches back. Run with `--signed-out`. |
| `chrome-*.js` | Probes whose name starts with `chrome-` run in Firefox's own context, where the browser's extension APIs live. |

### Writing a probe

A probe is a JavaScript file that ends by calling the callback Marionette
passes in:

```js
const done = arguments[arguments.length - 1];
(async () => {
  const host = document.getElementById('cct-tt-host');
  const root = host?.shadowRoot || null;
  done({ mounted: !!root, cards: root?.querySelectorAll('.card').length ?? 0 });
})();
```

The probe runs in the page, so it can reach the extension's shadow root (it is
open). Report facts, not opinions: counts, computed styles, timings.

### Why the scripts are injected rather than installed

Firefox will not inject a manifest content script into a temporary add-on,
because the host permission has to be granted by the person and there is no
one to click the prompt. Granting it from the browser's own permission store
does not work either: Marionette's chrome context runs in a **child process**,
and `AddonManager` refuses to work there (`You cannot use the AddonManager in
child processes!`).

So the harness injects the files itself, with a small stand-in for the browser
APIs (`browser.storage`, `browser.runtime`, `window.wrappedJSObject`). It
concatenates the scripts in manifest order and evaluates them as **one** file,
so they share one scope exactly as they do in Firefox and a duplicate name is
a real error.

### The mock is a trap, twice

The mock made me chase two bugs that were not there:

1. **It ignored paging.** The Learning tasks page calls `loadAll()`, which
   loops up to 60 times fetching the next page. The mock returned the same 48
   tasks every time, so the list grew to 2,880 tasks and the page to 106,000
   pixels. The mock now honours `page` and `limit`.
2. **It returned the wrong field names** for tasks (`title` instead of `name`,
   `className` instead of `groupName`), so every task grouped into one
   "Other" group and the probe could not test the layout.

**When a probe result looks impossible, check the mock before the product.**

### Things the harness cannot tell you

- Headless Firefox uses **software rendering** (SWGL), so the frame times are a
  floor, not a true reading. A real GPU pass on a laptop is still worth doing.
- It never sees a real Compass: the mock only knows the shapes in
  `tools/mock_compass.py`. The Events and Clubs tabs have never been checked
  against real data.
- It cannot check contrast or colourblindness. Take a screenshot and look.

---

## 6. Debugging: the lessons from the bugs that actually happened

### 6.1 "Nothing works at all"

Twice, the extension did nothing: no content, dead navigation. Both times a
script had a **missing closing brace**, so the functions after it never became
globals and `main.js` threw on the first page.

**The lesson:** `node --check` over every script is not optional. A syntax
error in one file kills the whole extension, silently.

### 6.2 "Everything is empty"

`icons.js` and `icons-data.js` were missing from the workspace and from the
manifest, so `iconNode()` did not exist and every render threw.

**The lesson:** after a restore or a merge, check the manifest against the
files on disk. `python3 -m json.tool manifest.json` only proves the JSON
parses; it does not prove the files exist.

### 6.3 Events inside a shadow root

Inside a shadow root the event target is **retargeted to the host**, so
`e.target.closest('.nav-item')` never finds the button. Use
`e.composedPath()` instead. And close a dropdown on `click`, not on
`pointerdown`: closing on `pointerdown` collapses the panel before the item's
click can land, which makes the buttons look dead.

### 6.4 Percentages that cannot resolve

`max-height: 100%` on an element whose parent is sized by its content is a
percentage against an indefinite height. Firefox's layout did not simply
ignore it: it inflated the Learning tasks page to **106,649 pixels**, which
in turn made the glass canvas hit its ceiling and left the cards with no glass
at all.

**The lesson:** a percentage against an auto-sized parent is a smell. If a
page is absurdly tall, measure it: the probe reports `scrollHeight` and the
height of every part of the chain.

### 6.5 Viewport rules on a page that is not the viewport

The Chronicle was pushed below the news feed by

```css
@media (max-width: 1180px) { .news-columns { grid-template-columns: minmax(0, 1fr); } }
```

The sidebar takes 232 px away from the page, so the rule matched on any
normal screen even though the page was wide enough for two columns.

**The lesson:** use a **container query** for anything that depends on the
page, not the window. The page is `container: main / inline-size`.

### 6.6 One class doing two jobs

The studio navigation's group button used `active` for both "the menu is open"
and "the page you are on is in here". The two fought each other, so the
highlight flickered or vanished.

**The lesson:** one class, one meaning. If a class has to be set from two
places with different rules, it needs two names.

### 6.7 Contrast worked out from the wrong colour

A lesson card is the theme's card colour with a wash of the subject's colour
over it, but the text colour was worked out from the subject's colour alone. A
bright subject over a dark card is still dark, so the text was black on black.

**The lesson:** when a colour depends on a mix, work the mix out first
(`mixColours` in `render.js`, using `themeColours` from `settings.js`), then
pick the text colour from the result.

### 6.8 The window grew from the wrong place

The grow animation's offset was pointing the wrong way **and** was counted
twice (the source's rectangle is already in screen pixels, and the scroll
offset was multiplied by the UI scale on top of that).

**The lesson:** write the geometry down before coding it. The window's scaled
centre is at `(geo.x + w*s/2, geo.y + h*s/2)`; to land it on the source's
centre, subtract that from the source's centre.

---

## 7. The liquid glass

The most fragile part of the project. It is worth understanding before you
touch it.

### Two layers

| | What it is | When it is on |
|---|---|---|
| **CSS glass** | `backdrop-filter: blur(var(--lg-blur)) saturate(130%)` on the panel | Whenever `data-liquid` is set |
| **WebGL glass** | One page-sized canvas that draws the refraction | When `data-refract` is set (refraction strength above 0%) and the shader has proved it can draw |

When the WebGL layer is live, the host gets `data-refract-live` and the panels
**give up their CSS glass** so the canvas can show through:

```css
:host([data-refract-live]) .main :is(.card:not(.in-widget), .glass):not([data-glass-css]) {
  background: transparent; backdrop-filter: none;
}
```

`data-glass-css` is the escape hatch: a panel that the canvas cannot draw
keeps its own CSS glass. It is set by `markCss()` in `refract.js` for:

- a panel that is **sticky** (it does not move when the canvas does, so its
  glass would slide away from it: the Learning tasks grades pane),
- a panel that is too big for the canvas,
- a panel below the canvas's ceiling.

**If a card goes see-through with no glass, check for `data-glass-css` first.**

### How the canvas works

The canvas is drawn in **document space**, once, and then moved on the
compositor while you scroll (`chrome()` writes a `translate3d`). That is why
scrolling does not re-run the shader.

Two things must stay true for that to work:

1. The canvas must be big enough to hold the whole document. It is capped at
   8,192 CSS px; below that the panels use CSS glass.
2. The canvas must be **translated by exactly the scroll offset**. `ty` is
   `min(scrollTop, canvasHeight - innerHeight)`.

### The rules to remember

- `REFRACT_SEL = '.card:not(.in-widget), .nav, .glass'` — which panels the
  canvas draws. Windows and menus keep CSS glass: they float above the page.
- The canvas lives in `.bg`, **outside** the scaled `.shell`, so the UI scale
  does not apply to it.
- `dprNow()` caps the device pixel ratio at 1: the canvas is a blurred
  backdrop, so retina is not worth 2.25× the pixels.
- The frame is only redrawn when something actually moved (`rec.last` holds the
  last rectangle). Measuring every panel on every frame is what made it
  sluggish.
- Only the areas that hold glass are cleared, not the whole canvas.
- `verified`: the shader proves once that it really drew (`gl.readPixels`),
  and only then does `data-refract-live` go on. If anything goes wrong,
  `fail()` removes the attributes and the CSS glass takes over.

### Refraction at 0%

At 0% the WebGL layer is off and the cards use plain CSS frosted glass. The
probe checks this: a card's computed `backdrop-filter` should be
`blur(20px) saturate(1.3)` over `rgba(255, 255, 255, 0.3)`, and there should
be no `.lg-layer` in the page.

---

## 8. Conventions

- **One global scope.** Top-level names must be unique. Run
  `python3 dupcheck.py`.
- **Settings** go into `SETTINGS_DEFAULT` **and** `sanitiseSettings`, with a
  migration for anything that changes shape. Never rename an existing key.
- **Motion:** `transform` and `opacity` only. Never animate `width`, `height`,
  `top`, `left` or `box-shadow`. Respect `prefers-reduced-motion` and
  `prefers-reduced-transparency`.
- **Glass:** never stack `backdrop-filter`, and keep the
  `:host([data-refract-live])` rules in step with `refract.js`.
- **Changelog entries:** the title is the bare version number. No em dashes,
  no "(like macOS)" asides.
- **Release zips** are named `complus-vX.Y.Z.zip` and carry the
  version in `manifest.json`.
- **The version lives in two places:** `manifest.json` and the top entry of
  `CHANGELOG` in `content/changelog.js`. The "Installed" badge compares them,
  so they must match.

---

## 9. The Compass services

All are same-origin POSTs with `credentials: 'same-origin'`.

| Service | Used for |
|---|---|
| `Calendar.svc/GetCalendarEventsByUser` | the timetable |
| `Feed.svc/GetFeedItems` | the news feed |
| `LearningTasks.svc/GetAllLearningTasksByUserId` | the learning tasks |
| `User.svc/GetAllStaffWithoutActiveAt` | the staff list |
| `User.svc/GetUserDetailsBlobByUserId` | a person's details (the profile menu too) |
| `Activity.svc/GetLessonsByInstanceIdQuick` | one lesson (and the class sizes) |
| `Activity.svc/GetLessonsByInstanceId` | a class's lesson list |
| `Wiki.svc/GetActivityAndSubjectResourcesNode` | the class resources |
| `ActionCentre.svc/GetEvents` / `GetPastEvents` / `GetUpcomingClubs` | events and clubs |
| `ReferenceDataCache.svc/GetAllLocations` / `GetAllTerms` | locations, terms |
| `AttendanceV2.svc/*`, `Attendance.svc/*`, `ReferenceData.svc/*` | attendance |
| `ChronicleV2.svc/GetUserChronicleFeedThin` | the Chronicle (new in 0.40.0) |

The request and response shapes for the newer ones (Chronicle, the
attendance reasons and the user details) are in the probe fixtures and the code.

---

## 10. Releasing

```bash
cd /home/benb/Documents/Codes/compass-timetable-v0_35_0/bettercompass-plus

# 1. checks
npm run check                          # static, build freshness, typecheck, lint, unit, Playwright
python3 tools/firefox_probe.py --probe 00-diagnose,pages,audit
python3 tools/firefox_probe.py --probe glass
python3 tools/firefox_probe.py --probe session --signed-out

# 2. the version: manifest.json, package.json AND the top of CHANGELOG
#    (scripts/build_release.py checks all three)

# 3. commit, tag, push
git add -A
git commit -m "vX.Y.Z: what changed"
git tag -a vX.Y.Z -m "vX.Y.Z: what changed"
git push origin main && git push origin vX.Y.Z

# 4. the lean zip, built from the tag (runtime files only)
python3 scripts/build_release.py vX.Y.Z
unzip -t ../releases/complus-vX.Y.Z.zip | tail -1
unzip -l ../releases/complus-vX.Y.Z.zip | head -30

# 5. the GitHub release
gh release create vX.Y.Z ../releases/complus-vX.Y.Z.zip \
  --title "vX.Y.Z" --notes-file /tmp/notes.md --latest

# 6. check it
gh release download vX.Y.Z --pattern '*.zip' --clobber --dir /tmp/check
sha256sum /tmp/check/*.zip
unzip -p /tmp/check/*.zip manifest.json | python3 -m json.tool | head -5
```

The release zip allow-list is root runtime files (`manifest.json`,
`endpoint.js`, `background.js`, popup/options files, `LICENSE`, `README.md`,
`THIRD_PARTY_NOTICES.md`) plus `content/**` and `icons/**`. Tests, scripts,
configs, tools, other docs and `styles/` source files are excluded. `--worktree`
builds uncommitted files for testing; pass `--out` so a test never overwrites a
published asset (the script refuses to replace an existing zip unless `--force`
is given).

The release notes follow the style of the existing ones: a short lead, then
"Also in this release:" with the highlights, then the install line.

### Signing (Firefox)

Firefox release builds must be signed for permanent installs on release
versions. The signature covers the exact zip, so every update needs a new
build and a new signature:

```bash
npx web-ext sign --channel=unlisted --source-dir=<unpacked-release-folder> \
  --artifacts-dir=../releases --api-key="$AMO_JWT_ISSUER" --api-secret="$AMO_JWT_SECRET"
```

The API keys come from <https://addons.mozilla.org/developers/addon/api/key/>.
Use a permanent add-on ID before the first upload (`complus@isoavocado.github.io`
is only a placeholder; changing the ID later makes Firefox treat the add-on as
a different one). For self-hosted automatic updates, add
`browser_specific_settings.gecko.update_url` pointing to an HTTPS update
manifest; AMO-listed and AMO-unlisted builds get update files from AMO.
Developer Edition/Nightly/ESR can set `xpinstall.signatures.required=false`
for development only.

Chrome uses a different path: unpack the zip and use `chrome://extensions` →
Developer mode → Load unpacked, or upload the same zip to the Chrome Web Store
(Google signs and hosts the store package). Chrome cannot install a zip
directly, and Google Chrome 151+ ignores `--load-extension`; use the extensions
page or a Chromium build for manual loading.

### Chrome limits

- Original Compass capture can stay empty in Chrome because content scripts run
  in an isolated world. The request log, shape checks and Run checks work.
- Chrome `storage.local` is about 10 MB, so large uploaded fonts, sounds or
  background images can hit the quota.
- Chrome can stop the background service worker, losing the in-memory desktop
  notification click target map.

### GPU measurement

The automated probe runs headless with `layers.acceleration.disabled: true`, so
`--probe glass` is a software baseline, not a GPU measurement. On a real laptop:

1. Check `about:support` → **Graphics**: `Compositing` should be `WebRender`,
   the WebGL renderer should name the GPU (not `llvmpipe` or `Software`), and
   `GPU #1` should be present.
2. Open `about:processes`; the GPU process should show CPU use while scrolling
   a page with liquid glass on, and much less when idle or with glass off.
3. In **Customise → Blur**, turn Liquid glass on with refraction, then
   scroll Home or Calendar for several seconds.
4. Record about 5 seconds in Developer Tools → **Performance** (or
   `about:profiling`), and note frame time (60 Hz target: about 16.7 ms) and long
   frames on vs off.
5. Record the GPU model, driver version, screen resolution and browser version
   with the numbers.

---

## 11. Still open

- **The glass has only been measured in software rendering.** A real GPU pass
  on a laptop is still worth doing (see section 10).
- **Live Compass verification is still needed.** Events, clubs, reports
  download, grades, class news and document previews were hardened against
  field variants and fixtures, but no signed-in school session was available.
  Follow the checklist below with a real session or a redacted Health export.
- **Per-widget customisation** exists, but the Home grid could still use the
  bento arrangement that was talked about.

### Live Compass verification checklist

1. Open Health check (Settings > Layout and pages > Sidebar), click **Run
   checks**, then look at Events, Past events, Clubs, Reports list, Report
   queue, Class news and School docs. Export the redacted log if something
   warns.
2. Open Events > Upcoming, Past and Clubs; open a row in each and check dates,
   place, about text and consent/payment chips. Note fields that are still
   blank.
3. On Reports, click Download for a report that needs generating; check the
   new tab has `cycleId`, `schoolId`, `userId` and `generationSessionId`.
4. On School docs, preview one PDF, one image and one text file; confirm each
   shows or gives the download hint instead of a broken frame.
5. With Desktop notifications enabled and quiet hours off, let a due-soon task
   or new grade arrive; check the toast, bell item and desktop notification,
   and click the desktop notification.
6. In Chrome, confirm the main pages load, Planner and settings save, popup and
   options open, and the service worker shows no errors in `chrome://extensions`.
7. Clear the Health log after exporting if you shared the browser.
