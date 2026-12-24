# Data safety and security review

BetterCompass+ runs inside the Compass page and shows data that comes back from Compass services. This file records what the extension trusts, what it sanitises, what it keeps in local storage, and what happens when a session ends or the extension is switched off. It is a review note, not a claim that the extension or the Compass page itself is immune to every attack.

## Reporting a security problem

Do not report security problems in a public issue. Use GitHub's private vulnerability reporting for this repository: <https://github.com/isoavocado/bettercompass-plus/security/advisories/new>. Include the extension version, your browser, what happens and the steps to repeat it.

- Test only against your own Compass account and data, or in Demo mode. Do not test against other people's accounts or against school systems without permission.
- Only the latest release is supported.
- In scope: the code in this repository (extension scripts, background, popup, options and build scripts). Compass's own website and services are out of scope; report those to your school or to Compass Education.

## What is untrusted

- All service responses: news posts, task descriptions, lesson plans, titles, author names, attachment names and links, report metadata, document tree data, staff names and photo paths.
- URLs and HTML fragments supplied in profile, school favourite, link-widget and backup data.
- The Compass page's own DOM and scripts are not part of the extension. The extension does not try to protect a Compass page from its own scripts or from the school's CSP.

## Rendering and HTML sanitising

- Service data is put into the page with DOM APIs (`textContent`, `createElement`, `setAttribute`). Generated HTML strings in `content/` are static templates or icons; they do not interpolate service data.
- Rich HTML (news, task instructions, lesson plans) goes through `BC.sanitizeRichFragment` in `src/core/index.ts` (built to `content/bc-core.js`).
  - It parses with an inert `DOMParser` document, then rebuilds an allow-list of tags. `script`, `style`, `iframe`, `object`, `embed`, `form`, inputs/buttons/selects/textareas, `svg`, `math`, media, templates, `base`, `link`, `meta` and unknown elements are dropped rather than copied. Unknown tags are unwrapped so their text survives without their attributes.
  - Event-handler and `style` attributes are never copied. No attributes are copied generically.
  - Links are rebuilt with `safeUrl`: only `http:`, `https:` and `mailto:`. They get `target="_blank"`, `rel="noopener noreferrer"` and `referrerpolicy="no-referrer"`. A bad link keeps its text but has no `href`.
  - Images are kept only when `images: true` and the source is same-origin via `sameOriginUrl`. They get `loading="lazy"`, `decoding="async"`, `referrerpolicy="no-referrer"` and an `alt` attribute. External, `data:`, control-character and malformed sources are dropped.
  - Table `colspan`/`rowspan` are kept only between 2 and 20. Recursion stops at depth 64. Input over 2,000,000 characters returns an empty fragment.
- The optional "Show raw HTML" mode uses `textContent` inside a `<pre>` element, so markup is displayed as text and never parsed as HTML.
- `htmlToText` uses an inert `DOMParser` and only returns normalised text. `room`, news preview and search text never inject markup.
- School docs previews first fetch the file as a blob, then choose PDF, image or plain-text display from the reply MIME type (falling back to the filename extension only when the reply type is generic). Plain text is written with `textContent` inside a `<pre>` element, PDF and image previews use a blob URL created from the fetched file, and a reply that is not previewable shows a download hint instead of being rendered.

## URL and navigation policy

- `cleanLinkUrl` strips a leading `uri:` and accepts only HTTP(S), resolved against the current origin. `normaliseUrl` adds `https://` when no scheme is present and rejects `javascript:`, `data:`, `file:` and malformed values. `safeUrl` rejects ASCII control characters before parsing.
- All extension-opened new tabs use `rel="noopener"` or the `noopener` window feature. `window.open(..., '_blank', 'noopener')` is used in reports, docs and tree links.
- News links and documents open in a new tab with `noopener noreferrer`; same-origin attachments and photos are checked against `location.origin` (or the safe `/download/secure/cdn/` prefix for signed staff photos).
- School-favourite links pass through `safeResourceUrl`; custom link-widget URLs use `normaliseUrl`; task submission links require `http(s)://`.
- Report "Open" links are limited to `/Services/Reports/...` and report downloads are built from encoded cycle, school, user and session fields; the session id must match `^[\w-]{8,64}$` both when read from the report row and when returned by `QueueTask` (as a string or a `generationSessionId`/`sessionId`/`id` object field). A download URL is not built when cycle, school or user is missing or the queued session id is invalid.
- Task submission links are treated as links only when they start with `http://` or `https://`.
- Report generation/open actions are never passed directly from a service field to `window.open`.

## Extension background and network access

- `background.js` runs as a service worker in Chrome and as an event page in Firefox from one manifest (`background.service_worker` plus `background.scripts`). `content/compat.js` and the background, popup and options pages alias `browser` to `chrome` where needed.
- `background.js` answers the content script only when the sender is a tab on a built-in `*.compass.education` page or an extra origin the user added and granted. Extension pages (popup, options) are accepted only for the origin-registration messages.
- `getPageUserId` is available only to an allowed sender. It runs a fixed function in the sender tab's `MAIN` world through `scripting.executeScript`, reads only `window.Compass.organisationUserId` or `window.Compass.userId`, accepts a positive integer, and returns it; no page data is copied and no arbitrary code is evaluated. This is the Chrome fallback because Chrome content scripts run in an isolated world and cannot read `window.Compass` directly.
- `showNotification` is available only to an allowed sender. It accepts a title and body as text, trims and caps them (120 and 300 characters), limits the id to safe characters and 180 characters, uses the packaged `icons/icon-128.png` icon, and calls the browser notifications API. Notification click handling only focuses the originating tab and window; it never evaluates content. The notification id to tab/window map is in memory only, and `notificationTabs` is cleared when the notification closes or is clicked.
- The `notifications` permission is required for desktop alerts. It does not grant access to Compass data or to pages on other sites.
- `fetchJson` is limited to HTTPS on `api.open-meteo.com` and `geocoding-api.open-meteo.com`, with credentials omitted and no-store caching.
- `fetchImage` is limited to HTTPS images (`png`, `jpeg`, `webp`, `gif`, `avif`), blocks localhost/private/link-local hostnames before the request and after redirects, sends no credentials/referrer, and caps size at 20 MB.
- Extra Compass origins are accepted only as HTTPS origins with a dotted hostname that is not an IP address, requested by the options page, and checked again before registering the content script. Removing an origin unregisters the script and removes the host permission.
- The stylesheet is fetched by the background on request, after the same sender check, and applied as a constructed stylesheet.

## Custom CSS, font and sound data

- Custom CSS is capped at 20,000 characters in settings and cleaned by `BC.cleanUserCss` (`@import` and `javascript:` removed, and `expression(` replaced with `(`; case-insensitive) before it is written into a `<style>` in the extension's shadow root. It is user-supplied styling, not a script boundary; it does not run in the page's light DOM.
- Uploaded fonts and sound files stay in `browser.storage.local` (`fontFile`, `soundFile`). Font family names from custom CSS settings are reduced to letters, words and spaces before building the stack.
- Custom CSS and custom user strings are never evaluated with `eval`, `new Function`, `setTimeout(string)` or inline event attributes.

## Local data inventory

| Key | Contents | Notes |
| --- | --- | --- |
| `prefs` | enabled flag and last view | disabling tears down the in-page shell |
| `settings` | appearance, timetable, nav, sound, notifications, Planner, advanced | validated by `sanitiseSettings` on load/save; includes source toggles, desktop notifications, quiet hours and Planner week start/roll-over |
| `layout`, `arrange`, `windowGeo`, `splitGeo` | Home widget layout, arrangements, window and split positions | layout passes `sanitiseLayout` |
| `custom`, `teacherIds` | subject/teacher nicknames and colours | no contact details |
| `userId` | last known Compass user id | no password or token |
| `eventStore` | cached timetable ranges (newest 24) | used when Compass is unreachable; carries `staleAt` when stale |
| `termsCache` | cached term names and dates | small, no personal data |
| `notifications`, `taskPlan`, `dismissedTaskIds`, `photoUrls`, `recentSearches`, `wxGeo` | notification titles/state, task planner, dismissed ids, signed photo URLs until expiry, recent search terms, weather lookup name/coordinates | local convenience data |
| `migrations`, `customOrigins`, `bgImage`, `fontFile`, `soundFile` | migration flags, added origins, optional background image, optional uploaded font/sound | `bgImage` must be an image data URL |

No Compass credentials, cookies, authentication tokens or passwords are written to storage by the extension. Requests use the page's same-origin session. Backup export includes `settings`, `layout`, `custom`, `arrange`, `windowGeo`, `prefs`, `migrations` and `taskPlan`, plus `bgImage` only when the user ticks that option; caches and signed photo URLs are not exported. Health check entries are never written to storage: they live in memory only, clear automatically after one hour, and exported logs are opt-in and redacted first (though they can still contain personal data such as names).

## Sign-out, disabling and backup restore

- `session.js` treats HTTP 401/403, redirects to a login path, and HTML responses from `/Services/` as signed out. `sessionState` switches to signed out and the shell shows a banner with "Show the original Compass" and a link to `/login.aspx`. Normal answers switch the state back; demo data on a login page is not treated as a real session.
- `setActive(false)` (Show original, popup toggle, Escape with nothing open, or `prefs.enabled = false`) removes the extension shell and stops timers/listeners. Compass's own page remains.
- Backup restore checks the file marker and version-independent shape, validates settings with `sanitiseSettings`, layout with `sanitiseLayout`, limits object sections to 600,000 characters, and only accepts an allowed background image data URL.
- The preview server binds to `127.0.0.1`, serves only the current manifest, content scripts/styles and mock Compass responses, and is for local development only.

## Tests and checks

- `tests/unit/rich-text.test.ts` covers hostile HTML, event handlers, `javascript:` links, external/data images, same-origin images, bounded table spans, deep nesting, oversized input, URL protocols and custom CSS cleaning.
- `tests/unit/settings.test.ts` covers clamping, enums, migration, storage load/save/reset and custom CSS application.
- `tests/e2e/security.spec.ts` injects hostile feed HTML into the real preview app and checks the rendered result, script execution and link/image attributes.
- `tests/e2e/realdata.spec.ts` stubs variant Compass payloads (alternate event/club/report fields, WCF dates, object or invalid report queue replies and MIME-mismatched docs files) and checks the rendered results without errors.
- `tests/e2e/health.spec.ts` checks one-hour pruning, redaction in exports and copy text, and the new shape checks for clubs, reports and report queues.
- `tests/e2e/notifications.spec.ts` checks due-soon/overdue tasks, grade and news sources, source toggles, quiet hours and desktop notification messaging; `tests/e2e/planner.spec.ts` checks saving, reload/backup, week start, roll-over, keyboard and touch/mouse drag.
- `tests/e2e/accessibility.spec.ts` runs axe WCAG A/AA scans across all main pages, the Customise drawer and the command palette with no serious or critical violations.
- `npm run check` runs static checks, generated-file freshness checks, TypeScript, ESLint, Stylelint, unit tests and Playwright tests.

## Known limits

- The shadow root is a DOM isolation boundary, not a security sandbox. A malicious script already running in the Compass page shares the same JS environment and could interact with page-visible elements.
- The extension relies on the browser's extension APIs and the school's Compass service for authentication and authorisation. Data the user is allowed to see in Compass is still visible to that user in the extension.
- Chrome content scripts run in an isolated world, so the Health check Original Compass capture can be empty there. Chrome's `storage.local` quota is about 10 MB, smaller than Firefox's, so large uploaded font, sound or background data can hit the limit. Chrome can stop the background service worker between events, losing the in-memory desktop notification click target map.
- Mock data and the preview shim are development fixtures, not a production security boundary.
