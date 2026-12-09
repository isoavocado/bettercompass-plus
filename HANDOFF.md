# Handoff

Where this project stands, what has been tried, and what to do next.

## What this is

**BetterCompass+** is a Firefox Manifest V3 extension that replaces a school's
Compass Education portal with a faster, customisable interface built from
Compass's own internal services. It runs entirely in the browser, using the
session you already have; nothing is sent anywhere except Compass itself and
Open-Meteo (weather).

- `content/` — 39 content scripts and one stylesheet. They share one global
  scope, in the order `manifest.json` lists them, so a name used twice is a
  real error. `python3 dupcheck.py` must print `none` before anything ships.
- `background.js` — the event page. It only does the weather lookups.
- `tools/` — the probe harness (see `tools/README.md`). Development only; it is
  not part of the release zip.
- `DESIGN.md` — the design tokens. **It is out of date**: it still describes
  the v0.34 layout with a `.content` wrapper, which no longer exists. The
  current structure is `.shell` → `.appbar` + `.body` → `.main` → `.page` →
  `.page-head` + `.page-body`.

## The shape of the code

Everything hangs off a handful of choke points, and knowing them saves a lot
of time:

| Choke point | Where | What everything depends on |
|---|---|---|
| `show(id)` | `content/main.js` | The only place a page is rendered. Views render into `.page-body`; a view that reaches outside it will break the page frame. |
| `applyAll()` | `content/main.js` | `settings.onChange`. Calls `applySettingsToHost` (theme variables and host attributes) and then `refractCtl.update()`. |
| `applySettingsToHost(host)` | `content/settings.js` | Turns the settings into CSS variables and attributes on the host. Nothing else should set them. |
| `el(tag, class, text)` | `content/render.js` | The element helper. Everything uses it. |
| `iconNode(key)` | `content/icons.js` | Icons by name, in the style the user picked. |
| `checkAuth(res)` | `content/session.js` | Every Compass request goes through it, so it is the one place that knows whether the session is still good. |

## Things that have already been fixed, and how

These were all real bugs. If one of them comes back, the notes say where to look.

- **The extension did nothing at all.** Two scripts (`reports.js`, `notify.js`)
  were missing a closing brace, so the functions after them never became
  globals and `main.js` threw on the first page. Symptom: no content, dead
  navigation. A `node --check` over every script now catches this.
- **Every page was empty.** `icons.js` and `icons-data.js` were missing from
  the workspace and from the manifest, so `iconNode()` did not exist and every
  render threw.
- **Glass cards lingered after a page change.** `refract.js` only redrew when a
  panel had moved, so the canvas kept the previous page's glass. Fixed by
  tracking whether the set of panels changed.
- **The font setting only changed the preview.** `timetable.css` had
  `font-family: system-ui` hard-coded on `:host`, and `--font` was never used.
- **Popups vanished under refraction.** `.guard` was forced transparent under
  `data-refract-live`, but the notification dropdown and the profile menu are
  not drawn by the WebGL layer, so they had nothing behind them.
- **The More menu could not be clicked.** Inside a shadow root the event target
  is retargeted to the host, so `closest()` never found the button; the
  outside-click handler closed the menu on `pointerdown`, before the item's
  click could land. Use `e.composedPath()` and close on `click`.
- **The event window's divider did nothing.** It was a separate element rather
  than the boundary between the two panes.
- **A missing closing brace in `content/refract.js`** once made every glass
  panel invisible. Keep `node --check` in the loop.

## The probe harness

`tools/` holds a harness that runs the real extension inside real Firefox and
reports what it does. It exists because several of the bugs above could not be
seen by reading the code, and because a screenshot in a real browser is worth
more than an argument.

- `tools/marionette.py` — a client for Firefox's built-in remote protocol.
  Standard library only; there is nothing to install.
- `tools/mock_compass.py` — a stand-in for a school's Compass: a plain page
  plus JSON answers for the calendar, news, tasks, staff, locations and terms.
- `tools/firefox_probe.py` — the runner: builds a copy of the extension,
  starts the mock, starts headless Firefox, injects the content scripts with a
  stand-in for the browser APIs, runs the probes, writes a report.
- `tools/probes/` — the probes. `00-diagnose.js` (did it mount?), `glass.js`
  (the liquid glass and the frame timings), `session.js` (the signed-out
  notice), `chrome-*.js` (anything that needs Firefox's own context).

```bash
python3 tools/firefox_probe.py                    # every probe
python3 tools/firefox_probe.py --probe glass      # just one
python3 tools/firefox_probe.py --signed-out       # act as a signed-out visitor
```

Full notes, including why the scripts are injected rather than installed, are
in `tools/README.md`.

### What the harness found

- With the glass off, on, and with the refraction at 0%, the frame times are
  p50 17.1 ms (60 fps) and p95 17.1–34.1 ms in headless Firefox with software
  rendering. The glass is not the cause of a stutter.
- With the refraction at 0%, a card's computed `backdrop-filter` is
  `blur(20px) saturate(1.3)` over `rgba(255, 255, 255, 0.3)`: the frosted CSS
  glass, as intended, with no WebGL canvas in the page.
- The signed-out notice appears as soon as a Compass service answers 401, and
  its **Show the original Compass** button switches back.

## Things that are still open

- **`DESIGN.md` is stale.** It describes the v0.34 layout. Rewrite it for the
  current `.page` structure, and keep it in step when the tokens change.
- **The WebGL glass follows the pointer eagerly.** It repaints when a card
  enters or leaves the pointer, but a card that is hovered while the mouse
  moves inside it still costs a repaint. A cheaper approach would track the
  scroll offset and move the cached rectangles instead of measuring them all
  again.
- **The liquid glass is only measured in software rendering.** Headless Firefox
  uses SWGL, so the frame times are a floor, not a true reading. A real GPU
  pass on a laptop is still worth doing.
- **The events and clubs tabs have never been checked against real data.**
- **Reports download** parses `generationSessionId`, but the download flow has
  not been followed through with a real session.
- **Notifications from more sources** (news, due tasks, new grades) are on the
  list but not built.

## Conventions worth keeping

- One global scope: top-level names must be unique. Run `python3 dupcheck.py`.
- New settings go into `SETTINGS_DEFAULT` **and** `sanitiseSettings`, with a
  migration for anything that changes shape. Never rename an existing key.
- Motion: `transform` and `opacity` only. Never animate `width`, `height`,
  `top`, `left` or `box-shadow`. Respect `prefers-reduced-motion` and
  `prefers-reduced-transparency`.
- Glass: do not stack `backdrop-filter`, and keep the `:host([data-refract-live])`
  rules in step with `refract.js`.
- Changelog entries: the title is the bare version number. No em dashes, no
  "(like macOS)" asides.
- Release zips are named `bettercompass-plus-VX.Y.Z.zip` and carry the version
  in `manifest.json`.

## Releasing

```bash
python3 -m json.tool manifest.json > /dev/null
for f in content/*.js; do node --check "$f"; done
python3 dupcheck.py                       # must print "none"
python3 tools/firefox_probe.py           # the real-browser checks

# zip the extension (manifest.json at the root, no .git, no tools/)
# commit, tag vX.Y.Z, push, then:
gh release create vX.Y.Z bettercompass-plus-VX.Y.Z.zip --title "vX.Y.Z" --notes-file notes.md
```

The release notes follow the style of the existing ones: a short lead, then
"Also in this release:" with the highlights, then the install line.
