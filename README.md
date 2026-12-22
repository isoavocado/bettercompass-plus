# BetterCompass+ (Pre Alpha)

A Firefox extension that replaces the [Compass](https://www.compass.education/) school portal with a faster, more customisable interface: a timetable (week, month and term views), a home page of widgets, learning tasks with grades, news, events, staff, classes, locations, attendance and more. It is built from Compass's own web requests, made from your own browser while you are logged in.

> This project is not made by, affiliated with, or endorsed by Compass Education. It only reads and changes what *you* can already see and do in your own Compass account.

AI Disclosure: This project was built using Claude Code. All code has been reviewed, tested, and verified by a human developer. No school was exchanged to the AI, and all API fetch calls and sample responses were sanitised and redacted

## Install (from source)

1. Download or clone this repository.
2. In Firefox open `about:debugging`, click "This Firefox", choose **Load Temporary Add-on…** and pick the extension zip file.
   (Temporary add-ons last until Firefox restarts. For a permanent install, package the folder with [`web-ext build`](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/) and sign it, or use Firefox Developer Edition / Nightly with `xpinstall.signatures.required` turned off.)
3. Open your school's Compass website and log in. Use the **Custom view** button (top right) to switch between this interface and the original.

## Your Compass address

Any address ending in `.compass.education` works with no setup. If your school's Compass is on a different address, open the extension's options (**about:addons** → Compass Timetable → **Options**, or **Settings → Advanced → Add another address** in the extension itself), type the address, and allow it when Firefox asks. You can remove it again any time.

## What it can do

- **Home**: a drag-and-resize grid of widgets (welcome, clock, timetable, attendance, up next, news, tasks, countdown, weather, to-do list, notes, quick links, school holidays, term progress, what's new, and your own HTML + CSS widget).
- **Timetable**: week, month and whole-term views using your school's real term dates. A saved copy is shown when Compass can't be reached.
- **Learning tasks**: grouped by class, subject or due date; grades by subject; task details in a window; submit files or links.
- **Events and clubs**, **news**, **staff** (with photo download), **classes**, **locations**, **attendance**.
- **The Chronicle**: the school's record about you (commendations, detentions and the rest) beside the news feed.
- **Appearance**: colour palettes generated from your background image, from one colour, or fully custom (Material You, tonal spot, analogous, complementary and more), liquid glass with refraction, card borders, motion and press physics, custom CSS, and a settings backup you can move between computers. Seed saturation sets colour strength, seed lightness shifts accent lightness only, and light/dark mode owns the surfaces.

## Working on it

- **[HANDOFF.md](HANDOFF.md)** — how the code is put together, the debugging lessons, the liquid glass, and the release process. **Read this first.**
- **[BUGLIST.md](BUGLIST.md)** — every bug that has been reported, with what was actually wrong.
- **[SECURITY.md](SECURITY.md)** — how untrusted content (news, files, custom markup) is handled and where the trust boundaries are.
- **[tools/README.md](tools/README.md)** — the probe harness: it runs the real extension inside real Firefox and reports what it does.

```bash
python3 tools/firefox_probe.py --probe 00-diagnose,pages,audit
```


## Privacy

- Everything is stored in your browser (`storage.local`). Nothing is sent to any server run by this project, and there is no analytics.
- The extension talks to your Compass site (as you, using your existing login) and, for the weather widget only, to [Open-Meteo](https://open-meteo.com/) (place name and coordinates).
- Photos of other people, events and so on are fetched from Compass only when you look at them, and only what you could already open in Compass is shown. Medical details and emergency contacts that appear in some Compass responses are never read or displayed.

## Permissions

| Permission | Why |
|---|---|
| `storage` | Your settings, layout and cached timetable. |
| `scripting` | Registering the extension on an extra Compass address you add. |
| `https://*.compass.education/*` | Running on school Compass sites. |
| `https://api.open-meteo.com/*`, `https://geocoding-api.open-meteo.com/*` | The weather widget. |
| Optional: any `https://` site | Only the single address you choose to add, when you add it. |

## Quirks/Bugs
- Description of specific classes may not appear. If you go to learning tasks and back to the class it should fix the issue.

## Development

### Local dummy-data preview

Run `python3 tools/preview_server.py` and open <http://127.0.0.1:8765/>. The preview serves the same dummy Compass API as the probes and loads the current `manifest.json`, content scripts and stylesheet directly from disk. Refresh after a new checkout or release; no zip install, real Compass login or external weather request is needed. Stop it with Ctrl-C.

Preview flags:

- `--port 9000` — use another port.
- `--today 2026-12-21` — freeze the mock data dates (useful for screenshots).
- `--signed-out` — every Compass call returns 401, to show the sign-in notice.
- `--delay-ms 800` and `--fail-path tasks` — add delays or return 503 for a service, to see loading and error states.

Settings you change in the preview are kept in `localStorage` for that browser profile.

### Setup and checks

Generated files and the checks use Node.js 22 and npm (Python 3 and Firefox are only needed for the probe harness):

```bash
npm install
npm run build     # regenerate generated files
npm run check     # static checks, build freshness, typecheck, lint and tests
```

- `npm run check` runs the static checks (manifest, syntax, duplicate globals, whitespace), checks that generated files are current, runs the typecheck and lint, then the unit tests and the Playwright browser tests. GitHub Actions runs the same command on push and pull requests (`.github/workflows/checks.yml`).
- `content/bc-core.js` is generated from `src/core/index.ts` by `npm run build:core`. It holds the shared safety helpers (HTML sanitising, URLs, CSS).
- `content/timetable.css` is generated from the ordered files in `styles/` by `npm run build:css`. Edit the files in `styles/` (listed in `styles/manifest.json`), not the built stylesheet. Shared glass selector lists live in `styles/glass-surfaces.json`.
- `content/icons-data.js` is generated from `@phosphor-icons/core` by `npm run build:icons`.
- Do not edit generated files by hand. `npm run check` fails when they are out of date.
- `npm run test:unit` runs the Vitest unit tests (safety helpers, settings, icons, palettes). `npm run test:e2e` runs the Playwright Chromium tests: page smoke, screenshots (including palette edge cases and flair modes), accessibility scans, keyboard, settings, security and scroll performance. The e2e run starts its own preview server on port 8766.
- `npm run test:probes` runs the Firefox probe harness. It is not part of `npm run check`.
- Every content script shares one global scope, in the order listed in `manifest.json`. A duplicate top-level name silently replaces the earlier one. `npm run check` runs `python3 dupcheck.py` and it must print `none`.

### Other notes

- `DESIGN.md` documents every colour, size, radius and component. `HANDOFF.md` is the architecture and conventions guide.
- Subject names, Victorian school-holiday names and the default weather place ("Melbourne") are the main things you may want to change for another region.
- Request a feature/report a bug by creating an Issue.

## Licence

The liquid glass effects are based on the techniques in the Liquid Glass Framework (MIT) and ybouane/liquidglass; see `THIRD_PARTY_NOTICES.md`.
