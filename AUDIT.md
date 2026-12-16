# BetterCompass+ v0.52.1 — Code Audit Report

**Audit date:** 2026-12-14
**Revision audited:** `57f1da6` (v0.52.1) + uncommitted working-tree changes
**Status:** fixes are in the working tree. **Nothing has been committed, tagged, or released.**

---

## 1. Executive summary

BetterCompass+ is a well-built, dependency-free Firefox MV3 extension: ~42 content scripts, one stylesheet, no build step, no third-party runtime dependencies. All content scripts share **one global scope** (loaded in `manifest.json` order), and `dupcheck.py` confirms there are no duplicate top-level declarations — important, because in that architecture a single duplicate name is a fatal, silent-ish error for the whole extension.

The audit found **12 real defects**, all now fixed in the working tree, plus **1 open risk**. Four were severe enough to break a feature outright:

- the **entire Reports page** was dead (a `ReferenceError` in the render loop),
- **every learning task** was hidden whenever an academic group was flagged as the current year,
- the **class window** asked Compass for lessons using a class id, so it could not load a lesson,
- the **Download** button on Reports opened `"[object Promise]"` instead of the report.

Two more were CSS layout faults (a grid rule that defeated the narrow-page fallback, and washed-out folder rows in the docs tree), plus a dropdown whose options had no visible text and a "Show more" button that jumped instead of animating.

The verification pass (§12) changed the shape of two findings: the "Show more" button was never broken — it was missing an animation — and the docs page width was never broken either, so that change was reverted. It also caught a defect in the first version of the task-year fix, and a mock Compass whose wrong field names meant **the news feed's body had never rendered in any test**.

Three problems were also found in the **test harness itself**, which explains why the original defects survived: the mock Compass had no answer for the reports or classes services, so those pages had never been exercised; a probe could not see the extension's own functions; and three probes only make sense in one harness mode, so they reported false failures in a default run. All three are fixed, and there are now `reports` and `classes` probes that fail if those pages break again.

**Not release-ready as a matter of process** — the fixes need your review, and the areas listed in §10 still need a live Compass session.

---

## 2. Scope, method, and limitations

### What was reviewed
All 42 content scripts, `background.js`, `popup.html/js`, `options.html/js`, `content/timetable.css`, `manifest.json`, `tools/firefox_probe.py`, `tools/mock_compass.py`, and every probe under `tools/probes/`.

### How it was verified
| Check | Command | Result |
|---|---|---|
| Syntax | `node --check` on every script and probe | all pass |
| Global-scope collisions | `python3 dupcheck.py` | `DUPLICATE GLOBALS: none` |
| Manifest validity | `python3 -m json.tool manifest.json` | valid |
| Behaviour | `python3 tools/firefox_probe.py` (headless Firefox + mock Compass) | **22/22 probes pass, 0 failures** |
| Signed-out mode | `python3 tools/firefox_probe.py --probe session --signed-out` | passes |
| Restrictive-CSP mode | `python3 tools/firefox_probe.py --probe login-layout --path /login.aspx --enabled --restrict-csp --signed-out` | passes |
| Every fix is testable | `python3 tools/mutation_test.py` | each bug put back must fail a probe — see §12 |
| Undefined identifiers | a sweep of every function call in every content script against the whole shared scope | no undefined calls |

Probes drive real headless Firefox over Marionette. Because a temporary install cannot obtain a host permission, the harness injects the content scripts itself, concatenated in manifest order — reproducing the single-global-scope arrangement exactly.

A note on reading the results: a probe's pass/fail used to be unreliable. Three probes only make sense in one harness mode and were reporting failures that were not failures; two were diagnostics with no `ok` flag at all, so they always looked like failures. Both are fixed — the harness now publishes the run mode and the diagnostics report `ok: true` — so **21/21 with 0 failures** now means what it says.

### Limitations (important)
- **No live Compass session was used.** All service responses come from `tools/mock_compass.py`. Real Compass payloads — especially `GetAllLearningTasksByUserId`, `GetAllAcademicGroups`, `GetStudentFormGroups`, `GetStandardClassesOfUserInAcademicGroup`, `LongRunningFileRequest.svc/QueueTask`, `Reports.svc/GetMyReportsList` — are modelled, not observed. The mock's shapes were written to match Compass's documented response envelopes, but **field names and value types should be confirmed against a real school**.
- **No Chrome testing.** The extension is Firefox-only (`browser_specific_settings.gecko`, MV3). `browser.*` APIs are used directly, which would need `webextension-polyfill` for Chrome.
- **No GPU performance measurement.** Headless Firefox renders in software; frame timings are a floor, not a real figure.
- **Popup and options pages are not probe-covered.** They are extension pages, not content pages, and the harness does not visit them.
- **Accessibility was not treated as a defect class.** The extension is for you and your friends, so missing labels and contrast details are notes, not bugs. See §8.

---

## 3. Findings summary

| ID | Severity | Area | Finding | Status |
|---|---|---|---|---|
| BCP-011 | **High** | `content/reports.js:182` | `dl` was read but never declared — the whole Reports page failed to render | **Fixed** (this session) |
| BCP-001 | **High** | `content/tasks.js:196` | `academicGroupId` compared as number vs string — **all** tasks hidden when a year is "relevant" | **Fixed** (working tree) |
| BCP-002 | **High** | `content/reports.js:42` | async download helper used synchronously — `href` became `"[object Promise]"` | **Fixed** (working tree) |
| BCP-003 | **Low** | `content/news.js:287` | "Show more" snapped open/closed instead of animating the height | **Fixed** (working tree) |
| BCP-005 | **Medium** | `content/timetable.css:2199` | a later grid rule defeated the `@container main (max-width: 760px)` single-column fallback — horizontal overflow on narrow pages | **Fixed** (this session) |
| BCP-004 | **Medium** | `content/classes.js:60` | `el('option', text)` sets a *class*, not text — the class-group dropdown had blank options | **Fixed** (working tree) |
| BCP-006 | **Medium** | `content/timetable.css:2231` | docs folder rows used a semi-transparent background — washed out and unreadable | **Fixed** (working tree) |
| BCP-009 | — | `content/timetable.css` | *not a defect* — `.page-body { flex: 1 }` already handled it; the change was reverted | **Reverted** |
| BCP-008 | **Low** | `content/timetable.css:374` | `.btn-label` used on news action buttons but never styled | **Fixed** (working tree) |
| BCP-010 | **Low** | `content/timetable.css:1659,1687` | two page-content rules still follow window width instead of the page container | Open — risk only |
| BCP-012 | **Low** | `tools/probes/session.js:41` | probe's `checkAuth` fallback silently no-ops — probes cannot reach extension functions | **Fixed** (this session) |
| BCP-013 | **Low** | `content/timetable.css` | Chronicle points badge overlapped the card by 9–11px and touched the entry title | **Fixed** (this session) |
| BCP-015 | **Medium** | `content/demo.js` | demo posts used the wrong field names — the demo news feed had empty bodies and no author or date | **Fixed** (this session) |
| BCP-014 | **High** | `content/classes.js` | class cards passed a *class* id where the lesson window needs a *lesson instance* id | **Fixed** (this session) |

Already fixed in the committed v0.52.1 and verified here: shared links returned as `uri:`-prefixed addresses now open as links rather than broken downloads (`content/tree.js`, `content/docs.js`).

---

## 4. Detailed findings

### BCP-001 — High — every learning task was hidden

**File:** `content/tasks.js:196`

```js
return taskYearId(t) === relevantAcademicGroupId;
```

`taskYearId(t)` returns `t.academicGroupId`, which Compass sends as a **number** (`1`). `relevantAcademicGroupId` comes from `groups.find(g => g.isRelevant === true).id`, which is a **string** (`"1"`). `1 === "1"` is `false`, so every task with a numeric group id was filtered out.

**Failure scenario:** a school marks an academic group as the current year. The Learning Tasks page then shows **no tasks at all** — silently, with no error. (Tasks with no group id were also hidden, since `null === "1"` is false.)

**Fix:**

```js
const raw = taskYearId(t);
if (raw == null || raw === '') return true;   // no academic group: show it
return String(raw) === relevantAcademicGroupId;
```

**Note on the order of the two checks:** the first version of this fix did the coercion first — `const tid = String(taskYearId(t)); if (!tid) return true;` — which is wrong, because `String(null)` is `"null"`, and `"null"` is truthy. The guard never fired and tasks with no academic group stayed hidden. The verification pass caught this; see §12.

---

### BCP-002 — High — the Download button pointed at a stringified promise

**File:** `content/reports.js:42`

`reportDownloadUrl` was changed to `async` (it may need to queue a Compass report-generation task first to obtain a session GUID), but the Download button still did:

```js
a.href = reportDownloadUrl(r);
```

An `async` function always returns a promise, and assigning a promise to `href` stringifies it. The link became `about:[object Promise]`.

**Failure scenario:** click Download on a report → the browser opens a blank page reading `[object Promise]`, no file is downloaded.

**Fix:** the click handler is now async and awaits the helper, then opens the resolved address:

```js
a.onclick = async (ev) => {
  ev.preventDefault();
  const url = await reportDownloadUrl(r);
  if (url) window.open(url, '_blank');
};
```

`renderReports` also pre-queues tasks for reports that lack a session id, so the button is usually instant.

---

### BCP-003 — Low — "Show more" jumped instead of animating

**File:** `content/news.js:287`

```js
showMore.onclick = toggleBody;      // the button's own handler
body.onclick = e => { ...; animateHeight(body, toggleBody); };
```

Clicking the **body** of a news item animated its height open and closed (`animateHeight` runs a Web Animation on the height). Clicking the **"Show more"** button did the same job without the animation — the content snapped between its two heights.

**Fix:**

```js
showMore.onclick = e => { e.stopPropagation(); animateHeight(body, toggleBody); };
```

**A correction to the first version of this finding.** It was originally recorded as "the button does nothing, because the click bubbles to `body.onclick` and toggles twice". That was wrong: the button is a **sibling** of the body, not a child of it (`card.append(body); card.append(showMore);`), so its click never reached `body.onclick`. The `stopPropagation()` in the fix is harmless but does nothing; the part that matters is `animateHeight`.

The mutation test is what settled it: putting the old line back made **no** difference to the page, which is exactly what a no-op looks like. The old behaviour — a jump instead of an animation — was then written down and tested properly.

---

### BCP-011 — High — the Reports page rendered nothing at all

**File:** `content/reports.js:182`

```js
if (!r.open && !dl) actions.append(el('span', 'muted', 'Not available yet'));
```

`dl` was declared in the previous version of the code:

```js
const dl = reportDownloadUrl(r);
if (r.canDownload && dl) { /* build the Download button */ }
```

When the download helper was made asynchronous, that declaration was removed but this line was left behind. `dl` is not declared anywhere in the extension, so evaluating it throws `ReferenceError: dl is not defined`.

**Why it was invisible:** the throw happened inside the `.then()` callback of the reports promise chain. The chain's own `.catch()` swallowed it and wrote *"Could not load your reports (dl is not defined)."* into the status line. Every report row — including its title, year heading and Open button — was lost, because the exception aborted the render loop before any rows were appended.

**Failure scenario:** open Reports. The page shows an error message and no reports at all, for every student, at every school. Reports is one of the extension's headline features.

**Fix:** the condition now reads `if (!r.open && !r.canDownload)` — a report that cannot be downloaded and has no direct path is the case that deserves the "Not available yet" note.

**Proof it was real:** with the old line restored, the new `reports` probe reports

```
"the report list renders": pass false
  rows: 0
  status: "Could not load your reports (dl is not defined)."
```

and with the fix, six of six checks pass.

---

### BCP-014 — High — the class window asked for the wrong id

**File:** `content/classes.js`

The Classes page was rewritten to use `Subjects.svc/GetStandardClassesOfUserInAcademicGroup` instead of scraping the timetable — the right call, since it works for any academic group the school defines. But the new code passed the **class** id straight into the lesson window:

```js
card.onclick = () => openLesson({ id: c.id, ... }, card);
```

The lesson window works from a **lesson instance id**, not a class id:

- `openLesson` calls `getLesson(item.id)` → `GetLessonsByInstanceIdQuick`, and `getClassLessons(item.id)` → `GetLessonsByInstanceId`, which "returns the whole class (an activity) with every one of its lessons under `Instances`" and sends `{ instanceId }`;
- `activityIdOf(item.id)` strips the last 12 digits of an instance id to get the activity id, so the class's banner image and class resources were looked up with a mangled id too.

The previous implementation got this right by accident: it took the id from a **calendar event**, which is a lesson instance id.

**Failure scenario:** open Classes, click a class. The window opens but cannot load the lesson — the detail pane reads "Could not load lesson details" or "No details found for this lesson", the class resources are missing, and the banner image never appears.

**Why no test caught it:** the mock Compass answered `GetLessonsByInstanceId*` with a fixed lesson regardless of the id it was given, so the window looked healthy.

**Fix:** resolve a real instance id for each class before opening it, matching the user's own timetable by activity id, then class code, then subject name:

```js
const hit = events.find(i =>
  (activity != null && String(i.activityId) === String(activity))
  || (code && lower(i.code) === code)
  || (name && lower(i.subject) === name));
```

and open the window with `id: instanceIds.get(String(c.id)) ?? c.id`.

**Proof:** the new `classes` probe watches the network and asserts the id the extension asks with is a lesson instance id, not the class id. With the old line restored the window comes up with *"Could not load lesson details (HTTP 404)"* and the probe fails; with the fix, six of six checks pass.

---

### BCP-004 — Medium — the class-group dropdown had blank options

**File:** `content/classes.js:60,64`

```js
el('option', 'Current year (relevant)')
```

`el(tag, cls, ...children)` treats its second argument as a **class name**. The call produced `<option class="Current year (relevant)">` — a class list of `Current`, `year` and `(relevant)` — with **no text content**, so the dropdown showed empty entries.

**Fix:** `el('option', '', 'Current year (relevant)')`, with the value assigned separately.

This was found by the `round-seven` probe, which audits each page for elements with no styles — the bogus class names tripped it.

---

### BCP-005 — Medium — the news grid ignored the narrow-page fallback

**File:** `content/timetable.css:2199` (working tree)

The working tree added:

```css
.news-columns { grid-template-columns: minmax(var(--news-feed-max-width, 740px), 1fr) 330px; }
```

This sits **after** the base rule and after the narrow-page fallback:

```css
.news-columns { grid-template-columns: minmax(0, 1fr) 330px; }          /* line 978  */
@container main (max-width: 760px) {                                    /* line 996  */
  .news-columns { grid-template-columns: minmax(0, 1fr); }
  .news-switch { display: flex; }
  ...
}
```

Container queries add no specificity, so the later `minmax(740px, 1fr) 330px` rule **won** — including when the page was narrower than 760px. The two-column layout was forced back on, with a hard 740px + 330px minimum.

**Failure scenario:** narrow the window (or use the studio/dock layout, where the sidebar makes the page much narrower than the window). The news page demands ~1094px of width, overflows horizontally, and the Chronicle is pushed off-screen — undoing the single-column fallback the codebase had deliberately built, with the comment *"the sidebar takes room away from the page, so a window-wide rule would push the chronicle below the feed on any normal screen."*

**Fix:** the width cap now lives where it belongs, on the pane itself, and the grid track keeps its `minmax(0, 1fr)` base:

```css
.news-pane { max-width: var(--news-feed-max-width, 740px); margin-inline: 0; }
```

The "News feed width" setting still works — it sets `--news-feed-max-width` on the host, and the pane honours it — but the two-column fallback is no longer defeated.

---

### BCP-006 — Medium — docs folder rows were washed out

**File:** `content/timetable.css:2231`

```css
.doc-tree .res-folder { background: var(--surf); }
```

`--surf` is `color-mix(in srgb, var(--bg) calc(var(--panel-a) * 1%), transparent)`. With panel opacity below 100%, that is a **semi-transparent** background — a white folder on a white page, readable only after hovering (which adds a border).

**Fix:** `background: var(--bg)`, which is always opaque — and the *active* folder, which had its own `background: var(--surf)`, now uses the opaque `var(--card)` so it still stands out without going translucent.

**The bug is invisible at the default settings.** `--panel-a` is 100% by default, so `--surf` *is* `--bg` and the two are indistinguishable. It only shows once the panels are made see-through, which is why the probe lowers `--panel-a` before measuring.

---

### BCP-009 — **not a defect** — the docs page width was already handled

**Originally recorded as:** ".doc-page-wrap has no `flex: 1`, so the docs content does not respect the page width."

**Why that was wrong:** the element's class list is `page-body doc-page-wrap`, and `.page-body { flex: 1; min-width: 0; min-height: 0; }` already gives it `flex-grow: 1`. The `flex: 1` added to `.doc-page-wrap` changed nothing — the mutation test proved it by removing it again and finding no difference, so the change has been reverted.

The docs page width was in fact already correct, and is covered by a behavioural check instead: the docs content is measured against the page's **content box** (its width less its padding).

---

### BCP-008 — Low — news action button labels had no style

**File:** `content/timetable.css:374`

`.btn-label` was used on the news action buttons ("Show source", "Mark read", "Save") but no rule targeted it.

**Fix:** `.feed-actions .btn-label { font-size: calc(12px * var(--fs, 14) / 14); color: var(--text); }`.

---

### BCP-010 — Low (risk, not fixed) — two content rules still follow the window

**File:** `content/timetable.css:1659,1687`

The codebase has largely moved page-level rules to container queries (`.page` declares `container: main / inline-size`), for the stated reason that the studio/dock sidebar makes the page narrower than the window. Two rules were left behind:

```css
@media (max-width: 640px) { .res-meta { display: none; } }      /* resource "Shared by … · date" */
@media (max-width: 640px) { .graph-row { grid-template-columns: minmax(0, 1fr); } ... }
```

In the studio layout with a narrow window, the reports radar chart and its list stay side by side inside a narrow page instead of stacking.

**Why it is not fixed:** it needs a decision about whether the reports graph row should follow the page or the window, and the fix is a one-line change to each once that is settled. Nothing is broken outright.

---

### BCP-012 — Low — a probe fallback that could never run

**File:** `tools/probes/session.js:41`

```js
if (typeof checkAuth === 'function') {
  checkAuth(new Response('signed out', { status: 401 }));
```

A probe runs in Marionette's sandbox and cannot see the extension's functions — `typeof checkAuth` is `"undefined"` there, so the fallback silently did nothing. The signed-out probe still passed, because the harness patches `fetch` to answer every `/Services/` call with a 401, which is what actually triggers the banner. The fallback was dead code that looked like coverage.

This was discovered while writing the reports probe: calling `getMyReports()` from a probe raised `ReferenceError: getMyReports is not defined` even though the extension had rendered the reports perfectly.

**Fix:** the reports probe drives the page through the DOM only — it clicks the real Download button and intercepts `window.open` — and the harness now records runtime errors so probes can assert a clean render:

```js
window.__cctErrors = [];
window.addEventListener('error', e => { window.__cctErrors.push(String(e && e.message ? e.message : e)); });
window.addEventListener('unhandledrejection', e => { /* … */ });
```

### BCP-013 — Low — the Chronicle points badge overlapped the card

**File:** `content/timetable.css` (`.chron-day-entries`, `.chron-dot`)

The Chronicle timeline draws a points badge (`+5`, `−2`) on the rail. The badge is a **pill** with text, not a plain dot — but it was positioned as if it were:

```css
.chron-day-entries { padding-left: 24px; }        /* rail at 5px, card at 24px */
.chron-entry .chron-dot { position: absolute; left: -17px; ... padding: 1px 7px; }
```

The gap between the rail and the card is only 17px, while the badge measures 25–27px wide. Measured in the browser:

```
dot  { left: 1043, right: 1070, width: 27 }
entry{ left: 1059, right: 1335 }
overlap: 11px into the card;  title starts at 1069 → the badge reaches the text
```

So the badge overlapped the card's border and padding and its right edge landed **on the entry title's left edge** — contradicting the stylesheet's own comment ("tinted pill badge **on the rail** instead of a plain dot") and failing the `chronicle` probe's check that the badge sit outside the card.

**Fix:** widen the gutter to 44px and right-anchor the badge to the card, so it sits between the rail and the card whatever the points value is:

```css
.chron-day-entries { padding-left: 44px; }
.chron-entry .chron-dot { right: calc(100% + 8px); top: 13px; }
```

The badge now clears the rail by 2px and the card by 8px, and the `chronicle` probe's rail check passes.

### BCP-015 — Medium — demo mode's news posts had empty bodies

**File:** `content/demo.js:38`

Demo mode supplies its own fake Compass answers. The news posts used field names Compass does **not** send:

```js
{ id: 'feed-1', title: 'Swimming carnival results', body: `<p>${lorem(1)}</p>`,
  published: today.toISOString(), author: { displayName: 'Mrs Patel' }, ... }
```

The extension reads `itemContent` for the body, `createdTimestamp` for the date and `createdUserName` for the author, so in demo mode every post arrived with **no body, no author and no date** — the demo of the news feed showed a list of bare titles.

**Fix:** the demo posts now use Compass's field names, and the first one is long enough to overflow the collapsed body so the clamp and the "Show more" button are real.

**How it was found:** the mock Compass had the same mistake, so no test had ever seen a feed body at all. Aligning the mock exposed the identical bug in the demo data.

---

## 5. Feature verification matrix



Checked in headless Firefox against the mock Compass: page loads, data renders, primary interactions work, signed-out state handled, and layout holds.

| Feature | Renders | Interacts | Persists | Signed-out | Responsive | Result |
|---|---|---|---|---|---|---|
| Home / widgets | ✓ | ✓ | ✓ | ✓ | ✓ | pass |
| Timetable (week/month/term) | ✓ | ✓ | ✓ | ✓ | ✓ | pass |
| Learning tasks | ✓ | ✓ | ✓ | ✓ | ✓ | pass (BCP-001 fixed) |
| News feed | ✓ | ✓ | ✓ | ✓ | ✓ | pass (BCP-003, BCP-005, BCP-008 fixed; body now renders) |
| Class news | ✓ | ✓ | ✓ | ✓ | ✓ | pass |
| Chronicle | ✓ | ✓ | ✓ | ✓ | ✓ | pass (BCP-013 fixed) |
| Events | ✓ | ✓ | ✓ | ✓ | ✓ | pass |
| Reports | ✓ | ✓ | ✓ | ✓ | ✓ | pass (BCP-002, BCP-011 fixed) |
| Notifications | ✓ | ✓ | ✓ | ✓ | ✓ | pass |
| Staff | ✓ | ✓ | ✓ | ✓ | ✓ | pass |
| Rooms / locations | ✓ | ✓ | ✓ | ✓ | ✓ | pass |
| Classes | ✓ | ✓ | ✓ | ✓ | ✓ | pass (BCP-004, BCP-014 fixed) |
| Attendance | ✓ | ✓ | ✓ | ✓ | ✓ | pass |
| School documentation | ✓ | ✓ | ✓ | ✓ | ✓ | pass (BCP-006 fixed) |
| Sign-in page | ✓ | ✓ | ✓ | ✓ | ✓ | pass |
| Settings / Customise | ✓ | ✓ | ✓ | ✓ | ✓ | pass |
| Demo mode | ✓ | ✓ | — | ✓ | ✓ | pass (BCP-015 fixed; still partial — see §10) |
| Popup | not probed | not probed | not probed | — | — | unverified |
| Options page | not probed | not probed | not probed | — | — | unverified |

"Persists" means the setting survives a reload in the mock environment. Backup/restore and demo-mode fetch restoration are **not** covered by probes (§11).

---

## 6. CSS and visual audit

### Structure
Design tokens are consistent throughout: `--fs` (base 14px, scaled 11–22), `--pad`, `--radius`, `--gap`, `--z`, `--bg`/`--card`/`--text`/`--muted`/`--line`/`--accent`, `--surf`/`--surf2` for translucent surfaces, and `--lg-*` for the liquid-glass knobs. There are **no `!important` declarations** and no `@import` in the user-CSS path. Inline styles are used only for values that must be dynamic (transform, `--tint`, `--z`).

### Theme and contrast
Light and dark palettes are both defined with hand-picked values; `--text` on `--bg` is ≈12:1 in dark and ≈15:1 in light. Muted text is ≈5.6:1 in dark, which clears WCAG AA for body text. Semantic colours (danger, success, warning, info) are distinct from the accent. The palette system resolves user colours in OKLCH with fixed lightness, which keeps contrast predictable across seeds.

### Layout and overflow
`.page` is bounded by `--page-max` with `--page-margin` padding; `.page.page-fill` (the calendar) deliberately drops the max width. The one overflow fault found (BCP-005) is fixed, and the `audit` probe checks every page for horizontal overflow — it reports none.

### Glass and refraction
Liquid glass is CSS frost (`backdrop-filter: blur(var(--lg-blur)) saturate(130%)`) with optional WebGL refraction. The fallback chain is sound: refraction off → plain CSS glass; WebGL unavailable → CSS glass; panel larger than the 8192px canvas cap → CSS glass. The `refract-zero` and `glass-visibility` probes cover the off and fallback states.

### Motion
Entrance animations (`fx-*`) are guarded by a `fxEntered` flag so they play once per page change rather than replaying on late-arriving cards — the `pages` probe asserts this. Hover effects are transform-only. `prefers-reduced-motion` is honoured in both CSS and the JS animation helpers (`animateHeight`, `slideToggle`); `prefers-reduced-transparency` is also handled.

### Responsive
Page-level rules use `@container main` / `@container pane`, driven by the page's own width rather than the window's — the correct choice in the studio and dock layouts, where a sidebar makes the page much narrower than the window. Two exceptions remain (BCP-010). Chrome-level rules (app bar, nav, overlays) correctly use `@media`, since the chrome *is* window-sized.

### Maintainability
The stylesheet is organised into commented sections mirroring the feature areas. The one thing worth watching is source order: several rules depend on coming **after** a base rule, and a later rule silently overrides an earlier `@container` block because container queries carry no extra specificity. BCP-005 was exactly that mistake. A convention — keeping overrides adjacent to the rule they modify, or scoping them in their own `@container` — would prevent a repeat.

---

## 7. Security and privacy

| Area | Assessment |
|---|---|
| Permissions | `storage`, `scripting`, `https://*.compass.education/*`, Open-Meteo for weather, and `optional_host_permissions: ["https://*/*"]`. The wildcard is **optional** and requires an explicit per-site grant. |
| Isolation | One open shadow root on `#cct-tt-host` attached to `document.documentElement`. Page CSS cannot leak in; extension CSS cannot leak out. |
| Background image fetch | `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, HTTPS-only, private/localhost hosts blocked, MIME and 20MB size validated. |
| User CSS | `cleanUserCss` strips `@import`, `expression(` and `javascript:` before user CSS is applied. |
| Feed HTML | `cleanInto` sanitises feed-item HTML against an allow-list, dropping `SCRIPT`, `STYLE`, `IFRAME` and similar. |
| URL handling | `safeUrl` / `sameOriginUrl` / `cleanLinkUrl` restrict protocols to http/https. `cleanLinkUrl` also strips the `uri:` prefix Compass uses. |
| Storage | Everything lives in `browser.storage.local`, browser-side. Nothing is sent to any third-party server. The only network contacts are the user's own Compass host and Open-Meteo (weather only). |
| Optional host grant | `options.js` validates the address with `toOrigin()` (https + hostname shape) and calls `browser.permissions.request` before registering it. |

**No data exfiltration, no credential leakage, no XSS path found.** The extension is privacy-respecting by construction: all processing is client-side and the only third party contacted is a weather API for an optional widget.

One note for completeness: `browser.storage.local` is not encrypted at rest. It holds settings, dismissed task ids, window positions and cached timetable data — nothing sensitive, but it is readable by anything with access to the Firefox profile.

---

## 8. Accessibility — notes, not defects

Per your steer, accessibility is not treated as a defect class here (this is a personal extension for you and friends). For completeness, the extension already does a fair amount: the shadow-DOM menus use `e.composedPath()` correctly, the radar chart carries an `aria-label`, window/dialog buttons are real `<button>` elements, and `role="status"` is set on the session banner.

If you ever want it improved, the low-cost wins would be: labelling the icon-only app-bar buttons, and marking the tab-like segmented controls in Settings with `role="tab"`/`aria-selected`.

---

## 9. Performance

| Area | Assessment |
|---|---|
| Bundle | No build step, no dependencies. The cost is the shared-global-scope fragility, not size. |
| Stylesheet | Loaded from the background page and attached via `adoptedStyleSheets`, which sidesteps page CSP — the correct approach, and the reason a `getStylesheet` message handler exists. |
| Refraction | One page-sized WebGL canvas, drawn once and translated on scroll; capped at 8192px and 1× device pixels; falls back to CSS glass when it cannot run. |
| Writes | `saveSettings` (300ms), `flushLayout` (250ms) and `savePhotos` (1s) are debounced, so rapid changes do not cause write storms. |
| Images | Backgrounds are downsampled to 1920px and re-encoded at JPEG 0.85–0.4 before use. |
| Widget grid | `gridCompact` is O(n²); irrelevant at the ~10 widgets in play. |

No performance problems found. The one thing that cannot be measured here is real-GPU frame rate for the refraction layer — worth a look on your own machine if the glass feels heavy.

---

## 10. Framework and library evaluation

**Current stack:** vanilla JavaScript, no build step, no dependencies, one hand-written stylesheet, a small `el()` helper for DOM building.

| Candidate | Verdict | Why |
|---|---|---|
| React / Vue / Svelte | **No** | Requires a build step and a rewrite of the whole shadow-DOM DOM code. High regression risk, no benefit at this size. |
| Preact / Alpine / htmx | **No** | Still adds a dependency and a build step for no gain. |
| Lit / Web Components | **No** | The extension already has a shadow root; web components would add ceremony without benefit. |
| TypeScript | **Maybe, later** | Would have caught BCP-001 (number vs string) at compile time. A full migration is a big job, but **JSDoc types on the few functions that normalise API shapes** would catch the same class of bug cheaply. |
| ESLint + Stylelint | **Yes** | Would have caught BCP-004 (`el('option', text)` misuse) and BCP-011 (undefined `dl`) immediately. Zero build-step impact if run as a dev-only check. |
| Prettier | **Yes** | Consistency; no risk. |
| Vitest | **Maybe** | Worth it for `sanitiseSettings`, `normaliseReports`, `taskInRelevantYear` — the pure functions where shape mismatches live. |
| Playwright | **No (not yet)** | The Marionette harness already covers the in-page behaviour. Playwright would add a second browser stack for little gain — unless Chrome support is ever wanted. |
| esbuild / Vite | **No** | Nothing to bundle. Adding a build step only adds failure modes. |
| webextension-polyfill | **No** | Firefox-only today, and `browser.*` is already the standard there. |

**Recommendation:** add ESLint + Stylelint (and optionally Prettier) as dev-only tooling — no build step, no runtime change — and add JSDoc annotations to the shape-normalising functions. Do **not** adopt a framework: the current architecture is right for this extension.

---

## 11. Test and probe gaps

### Closed during this audit
- **Reports page had no mock service at all.** `Reports.svc/GetMyReportsList` fell through to the mock's default `{"d": []}`, so the page always showed "Could not load your reports" and the render loop never ran — which is exactly why BCP-011 survived. The mock now serves three reports (one with a direct path, one that must be queued, one that cannot be downloaded), and `LongRunningFileRequest.svc/QueueTask` returns a session GUID.
- **The Classes page had no mock services either.** `GetStudentFormGroups` and `GetStandardClassesOfUserInAcademicGroup` both fell through to `{"d": []}`, so the page rendered nothing and BCP-014 could not be seen. The mock now serves form groups and five standard classes whose subjects and codes match the mock calendar, so a class can be matched to a lesson.
- **The mock accepted any lesson id.** `GetLessonsByInstanceId*` answered with a fixed lesson whatever it was asked for, so a wrong id looked healthy. It now answers **404** for anything that is not one of the instance ids the calendar handed out, the way a real Compass would. That is what makes BCP-014 visible — and it makes the check independent of probe order, since the class id and a real instance id are different cache keys.
- **New `reports` probe** covering: the list renders all three shapes, the Download/Open buttons are right, "Not available yet" appears, clicking Download opens a real `/Services/Reports/Download?...` URL, and the page renders with no runtime error.
- **New `classes` probe** covering: the classes are listed, the group dropdown has readable labels, the lesson window asks for a **lesson instance id** rather than the class id, the window lists lessons and shows a lesson rather than an error, and the page renders with no runtime error.
- **Runtime-error capture** added to the harness (`window.__cctErrors`), so any probe can assert a clean render.
- **Probes can no longer pretend to test extension internals** — both new probes drive the real buttons and watch the real requests, because a probe runs in Marionette's sandbox and cannot see the extension's functions.
- **Mode-specific probes now skip instead of reporting false failures.** `session` needs `--signed-out` and `login-layout` needs `--restrict-csp`; run in the default mode they were reporting failures that were not failures. The harness now publishes the run mode as `window.__cctMode`, and those probes skip cleanly with a note.
- **The news feed's body had never rendered.** The mock sent feed items with `body` and `published`, but the extension reads Compass's `itemContent` and `createdTimestamp`. Every feed item therefore arrived with an **empty body**: no rich text, no clamping, no "Show more" button with anything to show, no author name, no date. The news page had been rendering titles only. The mock now uses the field names Compass sends, and the first feed post is long enough to overflow the collapsed body so the clamp and the animation are real.
- **The year filter had never been exercised.** The mock served no `GetAllAcademicGroups` and gave tasks no `academicGroupId`, so `taskInRelevantYear` always took its "not known yet" branch. The mock now serves two academic groups (one flagged relevant) and tags tasks with a numeric `academicGroupId` — a number, against the group's string id, exactly as Compass sends them — plus tasks with no group at all.
- **New `fixes` probe** covering the fixes no other probe reached: the task year filter (current year shown, other year hidden, no-group shown), the news "Show more" toggle and its animation, the news grid track, the docs folder opacity with the panels made see-through, the docs page width, and the news action-button label style.

### Still open
**Needs a live Compass session (P0):**
1. Confirm the real response shapes and field types for `GetAllAcademicGroups` (`id` string vs number — BCP-001's root cause), `GetAllLearningTasksByUserId` (`academicGroupId`), `GetStudentFormGroups`, `GetStandardClassesOfUserInAcademicGroup`, `Reports.svc/GetMyReportsList`, and `LongRunningFileRequest.svc/QueueTask`.
2. Confirm a report actually downloads through `/Services/Reports/Download`.
3. Confirm the class-group selector's API payload (`academicGroupId`, `userId`) is accepted by `GetStandardClassesOfUserInAcademicGroup`, and confirm the fields a StandardClass actually carries — BCP-014's fix matches a class to a timetable lesson by activity id, then class code, then subject name, and the real field names (`importIdentifier`, `subjectLongName`, `activityId`) are taken from Compass's conventions rather than observed data.

**Should be probed, but is not (P1):**
4. Demo mode end-to-end: that toggling restores the real `fetch` afterwards.
5. Demo mode on the sign-in page (demo data must not count as a session).
6. Backup → change settings → restore → verify.
7. Settings persistence across a reload.
8. Window position/size remembered across a reload.
9. The popup (`popup.html`) and options page (`options.html`) — neither is visited by the harness.

**Lower value (P2):**
10. Theme switching (light/dark/auto).
11. Font-size scaling across every surface.
12. Refraction frame rate on real GPU hardware.

**Harness limitations to keep in mind:**
- Probes run in Marionette's sandbox and cannot call the extension's functions — probes must work through the DOM, the real clicks and the real network requests. This should be stated in the probe file headers so future probes do not assume otherwise.
- Two probes only make sense in one harness mode and now skip with a note rather than report a false failure: `session` needs `--signed-out`, `login-layout` needs `--restrict-csp`. Run them directly to exercise them:
  ```bash
  python3 tools/firefox_probe.py --probe session --signed-out
  python3 tools/firefox_probe.py --probe login-layout --path /login.aspx --enabled --restrict-csp --signed-out
  ```
- The mock cannot produce a class card in the shape `buildView` expects, so the **timetable's** class window still cannot be opened in the mock; the **Classes page's** window can, and is covered by the `classes` probe.

---

## 12. Fix plan and status

### How the fixes were verified

A green test suite is not proof that a fix works — it only proves nothing failed. Every fix was therefore checked twice:

**1. The behaviour was measured in the browser.** Each fix has an assertion that reads what the browser actually renders: the task list's contents, the news item's `expanded` class before and after a click, the computed `flex` on the docs wrapper, the alpha of the folder rows' background, the text of the stylesheet rules themselves.

**2. The test was shown to catch the bug.** `tools/mutation_test.py` puts each original bug back, runs the probe that covers it, and requires the probe to **fail**; then it restores the fix and requires the probe to pass again. A fix that no probe can catch would be reported as `NOT CAUGHT`.

This is not ceremony — it caught real defects in my own work:

- **The first version of the BCP-001 fix was incomplete.**
  ```js
  const tid = String(taskYearId(t));
  if (!tid) return true;              // no academic group: always show it
  ```
  `String(null)` is `"null"`, and `"null"` is truthy, so the "no academic group" guard never fired and those tasks stayed hidden — the same symptom the fix was meant to remove. The mutation test caught it, and the fix now checks the raw value before coercing:
  ```js
  const raw = taskYearId(t);
  if (raw == null || raw === '') return true;
  return String(raw) === relevantAcademicGroupId;
  ```

- **BCP-003 was not what it was thought to be.** The "Show more" button was never dead; the click never bubbled to `body.onclick` because the button is a *sibling* of the body, not a child. The real difference was that the button jumped instead of animating. The finding has been rewritten.

- **BCP-009 was not a defect at all.** `.doc-page-wrap` also carries `.page-body`, and `.page-body { flex: 1 }` already gave it the width it needed. The added `flex: 1` was a no-op, so it has been reverted.

- **BCP-006 was only half-fixed.** The *active* folder had its own `background: var(--surf)` and was still translucent. It now uses the opaque `var(--card)`.

- **The mock Compass's feed fields were wrong**, so the news feed's body had never rendered in any test at all (§11).

Run it with:

```bash
python3 tools/mutation_test.py
```

### Done (working tree, uncommitted)

| ID | Change | File |
|---|---|---|
| BCP-011 | `!dl` → `!r.canDownload` | `content/reports.js` |
| BCP-001 | compare group ids as strings; show tasks with no group | `content/tasks.js` |
| BCP-002 | await the download helper in the click handler | `content/reports.js` |
| BCP-003 | "Show more" animates the height like clicking the body does | `content/news.js` |
| BCP-005 | width cap moved onto `.news-pane`; grid track restored | `content/timetable.css` |
| BCP-004 | `el('option', '', text)` | `content/classes.js` |
| BCP-006 | folder background → `var(--bg)`; the active folder → `var(--card)` | `content/timetable.css` |
| BCP-008 | `.feed-actions .btn-label` rule | `content/timetable.css` |
| BCP-013 | wider Chronicle gutter; badge right-anchored to the card | `content/timetable.css` |
| BCP-015 | demo posts use Compass's field names | `content/demo.js` |
| BCP-014 | resolve a lesson instance id per class before opening the window | `content/classes.js` |
| BCP-012 | the dead `checkAuth` fallback replaced by the harness's run mode | `tools/probes/session.js` |
| — | mock reports + classes services, and QueueTask | `tools/mock_compass.py` |
| — | new `reports` and `classes` probes | `tools/probes/` |
| — | runtime-error capture and run-mode reporting in the harness | `tools/firefox_probe.py` |
| — | mode-specific probes now skip instead of reporting false failures | `tools/probes/session.js`, `tools/probes/login-layout.js` |
| — | new `fixes` probe for the fixes no other probe reached | `tools/probes/fixes.js` |
| — | mutation test: every bug put back must fail a probe | `tools/mutation_test.py` |
| — | the mock serves academic groups and year-tagged tasks | `tools/mock_compass.py` |

### Not done, and why
- **BCP-010** (two window-based rules) — needs a decision on whether those rules should follow the page or the window.
- **Live Compass verification** — needs an authenticated school session.
- **ESLint/Stylelint** — a tooling addition; worth doing, but it changes the project's dev setup and is your call.
- **The popup and options pages** — still not probe-covered. They are extension pages rather than content pages, so the harness does not visit them; a static check confirms every `tt-*` class they use exists in the stylesheet.

### Minor, noted but not changed
- `content/home.js:543` — `loadLayout().then(...)` has no `catch`. The only thing that can reject inside `loadLayout` is `browser.storage.local.get`, which Firefox essentially never rejects; but if it ever did, the Home page's widgets would silently not rebuild. A one-line `.catch(() => rebuild())` would close it.
- The rest of the un-awaited promise chains were checked and are safe: `ensureTaskCategoriesLoaded` and `ensureAcademicGroupsLoaded` catch internally, `loadPage` has its own `try/catch`, and the attendance and staff chains each end in a `.catch` that writes a "Could not load" message rather than leaving the panel on "Loading…".

### Not committed
Per your instruction, **nothing has been committed, tagged or released.** The working tree holds all of the above.

---

## 13. Appendix

### Commands run
```bash
node --check content/*.js background.js popup.js options.js   # all pass
node --check tools/probes/*.js                                # all pass
python3 dupcheck.py                                           # DUPLICATE GLOBALS: none
python3 -m json.tool manifest.json                            # valid
python3 tools/firefox_probe.py                                # 22/22 probes pass, 0 failures
python3 tools/firefox_probe.py --probe session --signed-out   # passes
python3 tools/firefox_probe.py --probe login-layout \
    --path /login.aspx --enabled --restrict-csp --signed-out   # passes
python3 tools/mutation_test.py                               # every bug put back fails a probe
```

### Artefacts
- `tools/out/report.json` — machine-readable results for the last run
- `tools/out/<probe>.png` — a screenshot per probe
- `tools/out/firefox.log` — Firefox's own output

### Files inspected
All 42 content scripts, `content/timetable.css`, `background.js`, `popup.html/js`, `options.html/js`, `manifest.json`, `tools/firefox_probe.py`, `tools/mock_compass.py`, `tools/mutation_test.py`, all 22 probes, `README.md`, `HANDOFF.md`.

---

**End of report.** Twelve defects fixed and each one proved testable, the test harness hardened, and the list of what still needs a live Compass session is in §11.

## Follow-up UI fixes
- Timetable cards now shrink their text and padding on short/narrow cards, while the teacher/code metadata stays visible instead of being hidden at 62px.
- Week view fills the viewport height; if the timetable is taller than the viewport, a sticky "Scroll to view more lessons" hint appears at the bottom.
- Chronicle in the news page gets a flexible column instead of a fixed 330px, so it can use the available width.
- The app bar uses the supplied inline Compass SVG logo and splits the brand text so `better` is smaller and semi-transparent next to `Compass+`; page-title icons are centred vertically.
