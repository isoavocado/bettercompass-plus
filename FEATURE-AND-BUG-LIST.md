# Feature and bug list — round seven

Kept in the repo so the list survives context compaction. Sent by the user overnight
(12 December 2026); the user is away, so work through it in order and verify each piece
visually. **Respect the AI provider's 40 requests-per-minute limit** — do not fan out
more than a handful of concurrent agent/browser calls, or the 429 rate limit bites.

The school is `your-school.compass.education`. The user ID used in the samples is 12345;
the class activity ID in the samples is 10001.

---

## 1. School Docs page (feature + bugs)

### 1a. The file tree UI is flaky, especially the left tree — use the class resources tree instead
The School Documentation page has its own file-tree DOM, and it is the flaky one. The
**class resources** file tree (the one in the lesson window, built by `buildResourcesCard`
in `content/lesson.js`) is already polished and animated. Replace the School Docs tree's
markup and behaviour with that one, so both places share one tree implementation.

- Look at `content/docs.js` (its `buildTree` / `selectFolder` / `selectFile`) and
  `content/lesson.js` (`buildResourcesCard`) and pick the lesson-window tree as the base.
- Share the tree code rather than copying it, so a fix lands in both places at once.
- The tree must keep working for the docs tree's own data shape (see 1b).

### 1b. Download buttons are grouped separately from the files they belong to
When a folder is selected, the right panel lists the folder's contents, but the download
buttons are pulled out into their own group, so there is no way to tell which button
downloads which file. Each file in the list must carry its own download button next to
its name.

### 1c. Add a preview for files that can be previewed natively
PDFs and other natively previewable types (images, plain text) should preview in the right
panel instead of only offering a download. Use the same signed-file fetch the lesson-plan
reader already uses (`getPlanHtml` in `content/api.js` →
`/Services/FileAssets.svc/DownloadFile?id=…&nodeId=…`) and render by content type:
- PDF → embed in an `<iframe>`/`<object>` (blob URL).
- Images → show in an `<img>`.
- Text → show as preformatted text.
- Anything else → keep the download button only.

Note the existing sanitiser rules: `safeResourceUrl` in `content/docs.js` limits links to
http/https, and `content/news.js`'s `cleanInto` strips scripts from fetched HTML. A blob
URL built from a fetched document must not be injected as HTML.

---

## 2. Class-specific news feed (new endpoint)

`POST /Services/Feed.svc/GetFeedItemsByActivityId`

```js
await fetch('/Services/Feed.svc/GetFeedItemsByActivityId', {
  method: 'POST',
  credentials: 'include',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ count: 5, activityId: '10001' }),
});
```

Returns `{ d: [ …feed items… ] }`. Each item has the same shape as a normal feed item:
`feedItemId`, `newsFeedItemId`, `itemContent` (HTML), `title`, `createdTimestamp`,
`start`, `userIdCreator`, `userPhotoPath`, `overrideCreatorName`, `tags`, `isRead`,
`isSaved`, `isPriority`, `canComment`, `canReact`, `commentCount`, `comments`,
`reactionCount`, `viewCount`, `attachments`, `poll`, `chronicleEntryId`,
`feedItemIdParent`, `feedItems`, `sourceSchoolId`.

**Rules the user gave:**
- Class news items **cannot be saved or marked read** — so no save button and no read
  toggle for these; the usual read/save affordances must be hidden or disabled.
- Everything else (reactions, comments, tags, author photo, dates) behaves as in the
  regular feed.

**Where it goes:** the class window (`content/lesson.js`) — a news panel for that class.
Wire it through `content/api.js` next to the existing `feedPost`/`fetchFeed` helpers, with
its own cache. The activity ID is the one already used for the class
(`activityIdOf(instanceId)` in `content/api.js` derives it from the instance ID).

---

## 3. Class/subject banner image (new endpoint)

`POST /Services/Activity.svc/GetHeaderImageUrlByActivityId`

```js
await fetch('/Services/Activity.svc/GetHeaderImageUrlByActivityId', {
  method: 'POST',
  credentials: 'include',
  headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
  body: JSON.stringify({ activityId: '10001' }),
});
```

Returns `{ d: "assetPath/Pix/ActivityHeader/Health.svg" }` — a **path**, not a URL. The
full URL is:

```
https://<host>/Assets12.9.44.10/Pix/ActivityHeader/Health.svg
```

(For the example above the host is `your-school.compass.education`. The `Assets12.9.44.10`
segment looks like a fixed build folder, but treat it as a constant and confirm against a
second activity.)

**Display:** on the class window, as a low-opacity background image behind the window's
content — transparent enough not to get in the way, strong enough to be noticed.

---

## 4. School favourites (new data source — DOM scrape)

The school has a favourites (star) menu of links: library resources, forms, policies and
other handy places. It is not exposed as a JSON service; it has to be read from the page.

**How it is extracted:**
1. Fetch `/` with `credentials: 'include'` and parse the HTML with `DOMParser`
   (or read the live DOM).
2. Find the favourites icon inside `#mnuContainer`
   (`[aria-label*="Favourite" i]`, `[title*="Favourite" i]`, `.fa-star`, `[class*="star"]`).
3. Take its parent container (`li`, `div`, `nav`) and map every `a[href]` inside it to
   `{ title, url }`.
4. Drop entries with an empty title, and entries whose URL starts with `javascript:`
   (that one is the dropdown toggle itself).

**Data handling rules the user gave — these matter:**
- Treat the URL as an **opaque string**. Do **not** strip query parameters, OAuth
  `returnUrl` state, or SharePoint sharing tokens: they are required for SSO and for
  document access.
- Expect a mix of external public sites, SSO-authenticated learning tools, SharePoint
  documents and Microsoft Forms.

**Parsed shape (a real example):**
```json
[
  { "title": "Beyond Blue",        "url": "https://beyondblue.org.au" },
  { "title": "Box of Books",       "url": "https://boxofbooks.io" },
  { "title": "Careers",            "url": "https://example-school.edu.au" },
  { "title": "ClickView",          "url": "https://clickviewapp.com..." },
  { "title": "College Uniform Policy", "url": "https://sharepoint.com..." },
  { "title": "Headspace",          "url": "https://headspace.org.au" },
  { "title": "Kids Helpline",      "url": "https://kidshelpline.com.au" },
  { "title": "Library",            "url": "https://concordinfiniti.com" },
  { "title": "Lifeline",           "url": "https://lifeline.org.au" },
  { "title": "Campus A Semester 2 SAC Calendar", "url": "https://sharepoint.com..." },
  { "title": "OnGuard",            "url": "https://onguardv3.com.au" },
  { "title": "PAT testing",        "url": "https://acer.edu.au" },
  { "title": "Pulse",              "url": "https://educatorimpact.com" },
  { "title": "Campus B Semester 2 SAC Calendar", "url": "https://sharepoint.com..." },
  { "title": "VCE - SAC Reschedule Form", "url": "https://office.com" }
]
```

**Where it goes:** a links/favourites page of its own, in the navigation (alongside
Locations / Staff / Documents). The same URL-sanitiser rules as the rest of the extension
apply to the *display* (http/https only, no `javascript:`), but the stored URL stays intact.

---

## 5. Page left/right content borders, limits and margins do not work on some pages

The page margin / gap / max-width settings (Settings > Pages: `pageMargin`, `pageGap`,
`pageMaxWidth`) do not apply on some pages — **the home page** is the one named. Check
every page for this: the settings write CSS custom properties onto `.page`, but a page
that sets its own `--page-max` inline (the news feed does, via `pageEl.style.setProperty`)
or that opts into `page-fill` (the calendar) overrides them.

Audit each page for:
- an inline `--page-max` that fights the setting,
- `.page-fill` / `fill` classes that drop the margins,
- a page that builds its own container instead of using `.page`.

Expected behaviour: the margin, gap and max-width settings apply on **every** page,
including home.

---

## 6. Chronicle layout is awkward and an eyesore

The Chronicle (the school's record about you — commendations, detentions, merits) is
poorly laid out and positioned, and it looks bad. This is in the news page's second
column (added as item 17 of the previous round) and as a panel in the lesson window.

Redesign it: the entries should read as a clean timeline/list, with the rating colour
clear, the date and author legible, and the layout consistent with the rest of the app.
It currently uses the same markup and classes as a news item, which is why it inherits the
news item's layout problems.

---

## 7. General verification the user asked for

> "As usual, probe and visually test and inspect each page, window, and feature."

- Probe every page and every window (home, timetable, news, chronicle, tasks, events,
  reports, notifications, staff, rooms, classes, docs, attendance, settings, the command
  palette, the Customise drawer, and each floating window).
- Screenshot and **look** at each one; do not just check that the code runs.
- Check the new endpoints against a live Compass session where possible.

---

## Reference: endpoints already known (for the new work)

| Endpoint | Body | Answer |
|---|---|---|
| `POST /Services/Feed.svc/GetFeedItemsByActivityId` | `{ count, activityId }` | `{ d: [feed items] }` |
| `POST /Services/Activity.svc/GetHeaderImageUrlByActivityId` | `{ activityId }` | `{ d: "assetPath/Pix/ActivityHeader/Health.svg" }` |
| `GET /` (favourites scrape) | — | HTML with the star menu in `#mnuContainer` |
| `GET /Services/FileAssets.svc/DownloadFile?id=…&nodeId=…` | — | the file's bytes (used for previews) |

Existing service notes for the Chronicle, attendance reasons and user details are in
`BUGLIST.md`.
