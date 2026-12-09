# The probe harness

A small, repeatable way to run BetterCompass+ inside real Firefox and report
what it actually does: which pages render, what the glass looks like, whether
the signed-out notice appears, and how long the frames take.

Everything here is development-only. None of it ships in the extension zip.

## What it does

1. **Builds a copy** of the extension in a temporary folder. The real files are
   never touched.
2. **Serves a mock Compass** (`tools/mock_compass.py`) on `127.0.0.1`: a plain
   page, plus JSON answers for the handful of services the interface calls
   (calendar, news, tasks, staff, locations, terms).
3. **Starts headless Firefox** with its Marionette port open.
4. **Runs the real content scripts** in the page, in the order the manifest
   lists them, with a small stand-in for the browser extension APIs
   (`browser.storage`, `browser.runtime`, `window.wrappedJSObject`).
5. **Runs the probes** in `tools/probes/` and writes a JSON report and
   screenshots to `tools/out/`.

### Why the scripts are injected rather than installed

Firefox will not inject a manifest content script into a temporary add-on,
because the host permission has to be granted by the person, and there is no
one to click the prompt. Granting it from the browser's own permission store
does not work either: Marionette's chrome context runs in a child process, and
`AddonManager` refuses to work there (`You cannot use the AddonManager in child
processes!`).

Injecting the files ourselves keeps the test faithful in the way that matters:
the same files, in the same order, sharing one global scope, so a name used
twice is a real error exactly as it would be in Firefox.

## Running it

```bash
python3 tools/firefox_probe.py                       # every probe
python3 tools/firefox_probe.py --probe glass         # just one
python3 tools/firefox_probe.py --signed-out          # act as a signed-out visitor
python3 tools/firefox_probe.py --out /tmp/probe      # somewhere else for the report
```

The run takes about half a minute (Firefox starts, the page loads, each probe
measures for a few seconds). The report lands in `tools/out/report.json`, with
a screenshot per probe beside it.

Requirements: Python 3 and Firefox. Nothing else: `tools/marionette.py` is a
small client for Firefox's built-in remote protocol, written with the standard
library only, so there is nothing to install.

## The probes

| Probe | What it checks |
|---|---|
| `00-diagnose.js` | Whether the extension mounted at all: the host element, the shadow root, the shell, the app bar. Run this first when something looks wrong. |
| `glass.js` | The liquid glass: the host attributes, the CSS variables, the computed `backdrop-filter` on a card, and the frame timing while the page scrolls, with the glass off, on, and with the refraction at 0%. It drives the real Customise drawer, so it goes through the same path a person would. |
| `session.js` | The signed-out notice: that it appears, what it says, that the sign-in link points at `/login.aspx`, that it can be dismissed, and that **Show the original Compass** switches back. Run it with `--signed-out`. |
| `chrome-*.js` | Probes whose name starts with `chrome-` run in Firefox's own context, where the browser's extension APIs live. |

## Writing a probe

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
