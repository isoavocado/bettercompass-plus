# Complus (Pre Alpha)

A Firefox and Chrome extension that replaces the [Compass](https://www.compass.education/) school portal with a faster, more customisable interface: a timetable (week, month and term views), a home page of widgets, learning tasks with grades and a Planner, news, events, staff, classes, locations, attendance and more. It is built from Compass's own web requests, made from your own browser while you are logged in.

> This project is not made by, affiliated with, or endorsed by Compass Education. It only reads and changes what *you* can already see and do in your own Compass account.

AI Disclosure: This project was built using AI. All code has been reviewed, tested, and verified by a human developer. No school was exchanged to the AI, and all API fetch calls and sample responses were sanitised and redacted

## Install

Download the release zip (`complus-vX.Y.Z.zip`). It contains only runtime files: the manifest, background script, popup and options pages, `content/`, `icons/`, `README.md`, `LICENSE` and `THIRD_PARTY_NOTICES.md`. Tests, scripts, configs, tools and source styles are not in the zip.

### Firefox

- **Temporary:** open `about:debugging`, click **This Firefox**, choose **Load Temporary Add-on…** and pick the zip file (or `manifest.json` inside an unpacked folder). Temporary add-ons last until Firefox restarts.
- **Permanent:** Firefox requires a signed add-on for permanent installs on release versions. Sign the zip with AMO unlisted signing (see [Signing and permanent install](#signing-and-permanent-install)) and install the signed `.xpi` from `about:addons` or by opening the file. Every update needs a new signature, because the signature covers that exact zip and version.
- **Without signing (development only):** Firefox Developer Edition, Nightly or ESR with `xpinstall.signatures.required` set to `false` can load unsigned builds. This is not recommended for normal use.

### Chrome and Chromium

1. Unzip the release zip into a folder.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose that folder.
3. Open your school's Compass site and log in. Click **Custom view** if the original page is shown first.

Chrome cannot install a zip directly with Load unpacked. Chrome keeps an unpacked extension loaded across restarts while Developer mode stays on, and usually shows a startup warning about developer-mode extensions. For normal distribution, upload the same zip to the Chrome Web Store; Google reviews and signs the store package, so you upload a new zip for each update rather than signing it yourself. Google Chrome 151 and newer ignore `--load-extension` command-line flags, so use `chrome://extensions` or a Chromium build for manual loading.

Chrome limits compared with Firefox:

- **Original Compass capture in Health check:** Chrome content scripts run in an isolated world, so the Original Compass endpoint recorder can stay empty. The extension's own request log, shape checks and Run checks work normally.
- **Storage quota:** Chrome `storage.local` is about 10 MB. Large uploaded fonts, sound files or background images may hit that limit.
- **Desktop notification click:** Chrome service workers can stop between events, so the tab-focus map for clicked desktop notifications is in memory only. The notification still opens or stays in the system tray, but clicking it may not focus the original tab.

## Your Compass address

Any address ending in `.compass.education` works with no setup. If your school's Compass is on a different address, open the extension's options (**about:addons** → Complus → **Options** in Firefox, **chrome://extensions** → Details → Extension options in Chrome, or **Settings → Advanced → Add another address** in the extension itself), type the address, and allow it when the browser asks. You can remove it again any time.

## What it can do

- **Home**: a drag-and-resize grid of widgets: Welcome, Up next, Your brief, Timetable, Attendance, News, Tasks, Countdown, Weather, Clock, To-do list, Notes, Quick links, School holidays, Term progress, What's new, and your own HTML + CSS widget. Widgets can be resized and have their own settings, including font size, density, header and background. **Your brief** gives a short summary of the day: greeting and date, school day progress, a weather note, tasks due soon or overdue, a holiday countdown and recent absences. In the Home edit bar, **Layouts** saves the current widget arrangement as a named layout, switches between layouts, renames them and deletes them with a two-step confirm and Undo; Reset layout returns to the built-in Default without deleting saved layouts. Saved layouts stay in this browser and are included in backups.
- **Timetable and Calendar**: week, month and whole-term views using your school's real term dates. A saved copy is shown when Compass can't be reached, with the time it was saved. Lessons with a teacher or room change keep their colour and gain stripes. Cancelled lessons can be greyed out, hidden or shown normally. A chosen subject can be highlighted. The app bar shows the class on now and the next class; click it to open the lesson. Add your own events and repeat them daily, on weekdays, weekly, every 2 weeks or monthly; click them in the calendar to edit or delete them. Export timetable lessons, personal events, school events and clubs, or task due dates as an `.ics` file for other calendar apps.
- **Learning tasks**: grouped by class, subject or due date; filters for subject, academic year, category, hidden and dismissed tasks; grade bars by subject with colour-scaled grades; task details, attachments, submit files or links. Task cards show category pills, due countdowns and change highlights; dismissed tasks can be shown again from the Filters panel. The **Planner** view shows 3 to 5 day columns (4 by default; choose the number in Customise → Layout and pages) with a pinned Unplanned column, Monday or Sunday week start, roll-over of unfinished tasks, drag with a grip on touch, pen and mouse, Left/Right arrow keys to move a focused card, and a copy button for each day's plan. Plans stay in this browser and are included in backups. Each subject in the **Grades by subject** card can have a **goal** (1–100%): the goal shows as a chip, a marker on the grade bar and a summary of how many subjects are at goal, and is saved with your local data and backups.
- **News feed**: a single column of dated post cards. Posts show author, date, view count, attachments and reactions. Click to read or collapse with Show more/Show less, switch between formatted HTML and source, mark posts read or unread, save posts, filter by Saved, and load older posts. The News feed / Chronicle split is adjustable in Settings.
- **The Chronicle**: the school's record about you (commendations, detentions and the rest) beside the news feed. Entries show their date, author, category and rating colour, and expand in place.
- **Reports**: your school reports grouped by year, with Open and Download buttons. Reports that Compass generates on demand are queued automatically, and NAPLAN progression radar charts are shown above the list.
- **Events and clubs**: Upcoming, Past and Clubs tabs with a search box, event rows, and an event window with the about text, dress code, place, time, consent and payment status.
- **Staff**: a searchable staff directory with details windows, a full-screen photo viewer, and photo downloads (single photos or all as a zip).
- **Classes**: the school's class groups as a list. Click a class to open a window with every class in that subject. Lesson windows show the class banner, class news feed and class resources.
- **Locations**: rooms and the classes in each room for the current fortnight. Hidden subjects are left out.
- **Attendance**: a day timeline with green and red periods, a half-day calendar, term and year summaries, and a school approvals table. Cancelled sessions sit in a separate notice, and empty periods after an early finish are hidden.
- **School docs**: a searchable, sortable folder tree with Recent / Pinned shortcuts, previews for PDFs, images and text files, downloads with real filenames, and shared links.
- **Notifications**: the bell, a dropdown, toasts and the Notifications page cover new reports, lesson changes, due-soon tasks (within 24 hours), overdue tasks, new grades and new school news. Click a notification to open its item. Each source can be toggled, desktop notifications can be turned on, and quiet hours stop sound, toasts and desktop alerts while keeping items in the bell. The page has Unread only and Mark all as read. Saved searches with **Notify me** ticked add a bell item when a new match appears.
- **Tools**: a Workspace page with eight study tools: scientific calculator, unit converter, formula sheet, citation builder, circuit calculators, whiteboard, graph plotter and focus timer. Tools follow the Liquid glass, theme, spacing and Motion settings; the whiteboard recolours with the theme; the focus timer keeps running across pages and reloads. Tool state stays in this browser and is included in backups. Tools link to your school data: the calculator takes marks from graded tasks, formula sheets show shortcuts for your timetable classes, the timer picks a learning task, and the graph plotter plots subject marks. Calculator, graph plotter and focus timer results can be pinned to Home, and a Tools widget can live on Home. The graph plotter saves and reopens graphs, traces values and edits point-table rows.
- **Search and command palette**: find pages and Compass content from the app bar or with Ctrl+K (Cmd+K on a Mac). Search covers learning tasks, events, reports, news, Chronicle entries, classes, staff, locations, school docs and lessons for the current fortnight. Matches show highlighted snippets. Filter by titles and names, details, content source, pages and commands. Use filter chips such as `due:today`, `due:overdue`, `type:task` and `class:maths`. Recent searches stay in this browser, and older news and Chronicle entries load on demand. The save button in the search box saves the current query by name; saved searches appear above Recent, can be renamed, removed with Undo and set to notify in the bell, and are listed in the command palette. Saved searches are included in backups.
- **Navigation**: Classic sidebar, Studio top bar or Dock bottom bar; sidebar quick actions and pinned pages; a Favourites dropdown of school star links; Notifications, More and profile menus; page search; Show original to return to Compass; and the Custom view button to come back. The Complus logo opens Home. The **What's new** page shows this changelog with search and the installed release tag, and can also be added as a home widget.
- **Customise and Settings**: a side panel that keeps the page usable, with a search box that filters options across every tab. Tabs cover Appearance, Colours, Layout and pages, Motion, Blur, Timetable, Sounds, Notifications, Subjects and Advanced. Set layout, page margins, gap, max width, list columns and density; corner roundness and borders; colours, fonts, icon style and light, dark or automatic theme; news split; Planner week start, days shown and roll-over; quick actions and pinned pages; sidebar order and hidden pages; timetable fields, time format (match system, 12-hour or 24-hour) and cancelled lesson style; subject nicknames, colours and hide; custom CSS; motion, press physics, visual flair and sounds; and raw markup for news, task descriptions and lesson plans. Changes apply without a reload and sync between open tabs. **Demo mode** replaces every Compass answer with placeholder data. Appearance starts with **Theme presets** that save the current look (theme, palette, font, roundness, spacing, icon style, flair, borders, Motion and Blur) as named tiles you can apply, rename and delete with Undo; your background image, layout, sounds and data stay as they are. **Backup** exports and imports settings (including theme presets), widget layouts and saved Home layouts, Planner plans, grade goals, saved searches, personal events, Tools state and custom subjects.
- **Appearance**: colour palettes generated from your background image, from one colour, or built-in colours (Material You, tonal spot, analogous, complementary and more). Seed saturation sets colour strength, seed lightness shifts accent lightness only, and light or dark mode owns the surfaces. **Liquid glass** uses WebGPU with a WebGL fallback or frosted CSS blur, with refraction controls, an accent-coloured overlay, Second and Third accent choices, a custom overlay colour and overlay brightness.
- **Health check** (hidden by default, shown from Settings > Layout and pages > Sidebar): an in-memory request log (up to 300 entries, cleared after one hour), service and status filters, text search, response shape checks, page and selector mapping, Pretty JSON, Copy JSON, redacted Export log, Show in page, Run checks, an Original Compass capture view, and an endpoint tester for GET and POST requests to Compass paths, custom addresses and Google examples.
- **Sounds**: synthesized clicks, navigation, window, toggle, expand, success, error and notification sounds, with a master switch, volume, sound packs and upload slots.
- **Undo**: removing a to-do, clearing completed to-dos, removing a quick link, removing a Planner task, deleting a personal event, switching or deleting a saved Home layout, deleting a theme preset, removing a saved search or saving one shows a short toast with an Undo button.
- **Toolbar popup**: click the extension icon for a compact offline weekly timetable built from the saved timetable cache, with previous and next week buttons and day tabs.

## Working on it

- **[HANDOFF.md](HANDOFF.md)** — how the code is put together, the debugging lessons, the liquid glass, and the release process. **Read this first.**
- **[SECURITY.md](SECURITY.md)** — how untrusted content (news, files, custom markup) is handled, where the trust boundaries are, and how to report a security problem.
- **[PRIVACY.md](PRIVACY.md)** — the privacy policy: what the extension stores, what it sends, and to where.
- **[tools/README.md](tools/README.md)** — the probe harness: it runs the real extension inside real Firefox and reports what it does.

```bash
python3 tools/firefox_probe.py --probe 00-diagnose,pages,audit
```


## Privacy

See [PRIVACY.md](PRIVACY.md) for the full privacy policy.

- Everything is stored in your browser (`storage.local`). Nothing is sent to any server run by this project, and there is no analytics.
- The extension talks to your Compass site (as you, using your existing login) and, for the weather widget only, to [Open-Meteo](https://open-meteo.com/) (place name and coordinates).
- Photos of other people, events and so on are fetched from Compass only when you look at them, and only what you could already open in Compass is shown. Medical details and emergency contacts that appear in some Compass responses are never read or displayed.

## Permissions

| Permission | Why |
|---|---|
| `storage` | Your settings, layouts and saved layouts, saved searches, grade goals, Planner plans, notifications state and cached timetable. |
| `scripting` | Registering the extension on an extra Compass address you add, and (in Chrome) reading the Compass user ID from the page world. |
| `notifications` | Desktop notifications for due-soon or overdue tasks, new grades and school news when Desktop notifications is turned on. |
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
- **One build for both browsers:** `manifest.json` contains both `background.service_worker` (used by Chrome) and `background.scripts` (used by Firefox), and `content/compat.js` first aliases `chrome` to `browser` when needed. Popup, options and background use the same alias.

### Release zip

```bash
python3 scripts/build_release.py v0.59.0
# or build the current working tree for a test:
python3 scripts/build_release.py --worktree --out /tmp/complus-test.zip
```

The script uses an allow-list (root runtime files, `README.md`, `LICENSE` and `THIRD_PARTY_NOTICES.md`, plus `content/` and `icons/`), excludes tests, scripts, configs, tools, other docs and source styles, and checks that the ref tag, `manifest.json`, `package.json` and the top `CHANGELOG` entry agree. The default output is `../releases/complus-vX.Y.Z.zip`; it refuses to replace an existing zip unless you pass `--force`.

### Signing and permanent install

Firefox requires a new signature for every version. The signature covers the exact zip contents, so edit, bump the version, build the zip again, then sign that new zip. A typical unlisted AMO signing run is:

```bash
npx web-ext sign --channel=unlisted --source-dir=<unpacked-release-folder> \
  --artifacts-dir=../releases --api-key="$AMO_JWT_ISSUER" --api-secret="$AMO_JWT_SECRET"
```

You get a signed `.xpi` back; install that file in Firefox. Create the API keys at <https://addons.mozilla.org/developers/addon/api/key/> and keep them out of git. For self-hosted automatic updates, add a `browser_specific_settings.gecko.update_url` pointing to an HTTPS update manifest; for AMO-listed or AMO-unlisted distribution, AMO provides the update files. Chrome does not work this way: unpacked builds need no signing, and a Chrome Web Store listing handles signing and updates when you upload each new zip. The add-on ID is `complus@isoavocado.github.io`. Keep it the same for every release, because changing the ID later makes Firefox treat it as a different add-on.

### Checking GPU use and measuring liquid glass

The automated Firefox probe runs headless with `layers.acceleration.disabled: true`, so its `--probe glass` result is a software-rendering baseline, not a GPU measurement. To measure the real GPU on your laptop:

1. In Firefox open `about:support` and check the **Graphics** section: `Compositing` should say `WebRender`, the WebGL renderer should name your GPU rather than `llvmpipe` or `Software`, and `GPU #1` should be present. On Linux, make sure your browser is using the hardware driver and not a software fallback.
2. Open `about:processes` and keep it in another window. The **GPU** process should show non-zero CPU while you scroll a page with liquid glass on, and much less with liquid glass off or when the page is static.
3. In Complus open **Customise → Blur**, turn **Liquid glass** on with refraction, then open Home or the Calendar and scroll for several seconds.
4. Measure frame timing: open Developer Tools → **Performance** (or `about:profiling`), record about 5 seconds of scrolling, and look at the frame rate and long frames. A smooth 60 Hz display should stay near 16.7 ms per frame; record the average/maximum and any drops. Compare liquid glass on vs off to see the cost.
5. Note the GPU model, driver version, screen resolution and browser version with the numbers. If `Compositing` is still software, fix the browser/driver setup before judging the effect.

The background capture and liquid-glass code paths are the same in Firefox and Chrome; Chromium's software-rendering Playwright tests cover layout and scroll timing but not a real GPU.

### Other notes

- `DESIGN.md` documents every colour, size, radius and component. `HANDOFF.md` is the architecture and conventions guide.
- Subject names, Victorian school-holiday names and the default weather place ("Melbourne") are the main things you may want to change for another region.
- Request a feature/report a bug by creating an Issue.

## Licence

The liquid glass effects are based on the techniques in the Liquid Glass Framework (MIT) and ybouane/liquidglass; see `THIRD_PARTY_NOTICES.md`.
