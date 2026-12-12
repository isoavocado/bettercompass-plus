# Bug list (from the user)

Kept here so the list is not lost. Items are worked through in order; the status column is updated as each one lands.

| # | Area | Problem | Status |
|---|------|---------|--------|
| 1 | Studio layout | In studio mode the navigation bar should be folded into the top app bar, with related pages grouped into dropdowns (like the "More" button expands). | Fixed |
| 2 | Lesson window | The "Class resources" section layout is broken. | Fixed |
| 3 | Windows | Opening an event / lesson / learning task should animate the window expanding out of the thing you clicked (like an app opening on a phone), not popping in from nowhere. | Fixed (origin maths corrected in 0.40.0) |
| 4 | Ghost cards | Locations, Staff and Notifications show a stray card that lines up with no content; the same ghost layout appears on the Reports page. It shows up when switching to those pages. | Fixed |
| 5 | Customise drawer | Move the settings into the new settings button in the top right — that drawer has the nicer UI. | Fixed |
| 6 | Reports page | The Reports page layout is broken. | Fixed |
| 7 | Profile menu | Clicking the profile picture → "What's new" opens Home instead of the What's new page. | Fixed |
| 8 | Event window | The event **window** (not the page) is broken: the split divider does nothing useful and only appears to move a dim box up and down. | Fixed |
| 9 | Page switching | Card backgrounds stick around after switching pages. | Fixed |
| 10 | Fonts | Changing the font only changes the little preview in Settings, not the whole interface. | Fixed |
| 11 | Customise drawer | The new settings button in the top right has no animations, and the settings pane on the right has none either. | Fixed |
| 12 | Popups | The notification dropdown and the profile popover in the top right are broken and completely transparent. | Fixed |
| 13 | Accessibility | Text colour should react to its background: black text on a bright background, light text on a dark one. | Fixed |

## Round two (the list below was sent on the 9th of December)

| # | Area | Problem | Status |
|---|------|---------|--------|
| 14 | Learning tasks | The task cards are all different widths. They should all expand to the same width. | Fixed |
| 15 | Calendar | The class text colour and the accent colours are black on a dark background, so a lesson cannot be read. | Fixed |
| 16 | Windows | Every window with the expanding animation expands from a point in the top left or top middle instead of out of the thing that was clicked. This affects tasks, classes and events. | Fixed |
| 17 | News feed | Add a second column to the right of the news feed, the same design, holding the **Chronicle**. The page becomes a dual panel like Learning tasks. | Fixed |
| 18 | Studio layout | The highlight that shows the current page in the studio navigation is broken: sometimes it updates, sometimes it highlights the dropdown, sometimes nothing is highlighted. | Fixed |

## Also asked for, and worth doing

| # | Area | Problem | Status |
|---|------|---------|--------|
| 19 | Profile | The user details service also knows the year level, form group, campus and house. The profile menu can show them. | Fixed |

## Round three (the patch list)

| # | Area | Problem | Status |
|---|------|---------|--------|
| 20 | Liquid glass | The glass layer lags behind or detaches from the cards while scrolling. On Learning tasks it always detached, leaving the content see-through with no glass. | Fixed |
| 21 | News feed | The Chronicle could not be seen to the right of the news feed: it was not rendered, or it was pushed to the bottom. | Fixed |

## Round four (the changes list)

| # | Area | Problem | Status |
|---|------|---------|--------|
| 22 | Chronicle | The entries should open where they sit, like a news item, instead of swapping the whole panel for a reader. | Done |
| 23 | News feed, Chronicle | Show the teacher's photo, using the same address the Staff page uses. | Fixed |
| 24 | Every page | The card entrance animation sometimes played more than once. | Fixed |
| 25 | Learning tasks | The grades and the tasks should scroll together. | Done |
| 26 | Windows | Closing a window should shrink it back into the thing it was opened from. | Done |

## Round five (the changes list)

| # | Area | Problem | Status |
|---|------|---------|--------|
| 27 | Learning tasks | The colour set for a subject by right-clicking a lesson on the timetable (its "Accent colour") should follow the subject onto the task cards and the average grade bars. | Done |
| 28 | Chronicle | The list had no background of its own, so it read as floating text. | Done |
| 29 | Staff | Teacher photos sometimes never appeared. | Fixed |
| 30 | Classic layout | The page title and the date should sit in the top app bar. | Done |
| 31 | Every page | The soft fade at the top of the page looked upside down now the app bar covers that edge. | Removed |
| 32 | News feed, lesson window | The date headers and the lesson window's title were hard to read. | Fixed |
| 33 | Lesson window | The "LP: dd/mm/yyyy - hh:mm" line should sit on the "Lesson plan" heading line, not below it. | Done |
| 34 | Lesson window, class resources | Each shared file should say who uploaded it and when, on the same line as the file. | Done |

### What was wrong with the subject colour on the tasks (27)

`subjectColourFor(name)` looked the custom colours up under the exact subject
name, and only after matching the timetable's list of subjects. On the tasks
page the name comes from the tasks service and can be spelled a little
differently, so the custom entry was never found. The lookup now matches by a
normalised name (`customSubjectColours`), and `subjectAccentFor` picks the
subject's **accent** colour — the one the right-click menu calls "Accent
colour" — falling back to its card colour. The task group's strip and each
grade bar use it.

### What was wrong with the staff photos (29)

```js
lookupDetails(userId).then(u => { ... });
```

There was no `catch`. When the details request failed (Compass does not share
every account's details, and the call can simply fail), the `then` never ran
and the avatar kept its initials for good — which is why it only happened to
some people. The failure now falls back to the signed link the staff list
already gave, and otherwise to the plain address.

### What was wrong with the top fade (31)

```css
.main.fade-top { --ft: 26px; }
/* mask: linear-gradient(to bottom, transparent 0, #000 var(--ft), ...) */
```

The mask made the content transparent at the very top and solid 26px down, so
the first cards under the app bar looked half-faded — "clear to opaque, up to
down". The app bar now sits over that edge, so the top fade is gone entirely
(`updateEdgeFade` only toggles the bottom one, and the glass layer's mask
follows it). The bottom fade stays.


### What was wrong with the photos (23)

The feed built its picture like this:

```js
const img = document.createElement('img');
img.loading = 'lazy'; img.src = url;
img.onload = () => box.replaceChildren(img);       // the picture is only added once it has loaded
```

The picture was never put into the page before it was asked to load, and a
**lazy** picture that is not in the document does not load at all. The Staff
page does it the other way round: the picture goes into the box first and the
initials stay until it arrives. The feed now does the same, and asks the staff
list for the signed address (`staffPhotoFor`), which is the one Compass hands
out with the staff directory.

### What was wrong with the entrance animation (24)

The entrance was a rule on the shape of the page:

```css
.main.fx-enter :is(.widgets, .tasks-list, ...) > * { animation: ...; }
```

The class stayed on for 1.8 seconds, so **every card that appeared during that
time started the whole entrance again**: a list re-rendering, a widget filling
in, a task being marked done. The cards are now marked one by one when the
entrance starts (`.fx-in`, `.fx-in-s`), and a list is only marked once, so
only the first batch of cards to arrive takes part.

### What was wrong with the tasks scrolling (25)

`.tasks-side` was `position: sticky`, so the grades stayed put while the tasks
scrolled past them, and only near the bottom did the two move together. It is
a normal part of the page now.


### What was actually wrong with the glass (20)

The glass canvas is drawn once in document space and then moved on the
compositor while you scroll. Two things broke that:

1. **The Learning tasks grades pane is `position: sticky`.** It stays where it
   is while the canvas moves, so the glass for it slid away. Sticky panels now
   keep their own CSS frosted glass (they are marked `data-glass-css`).
2. **The canvas had no sensible ceiling.** A page taller than the limit would
   need a texture of a hundred thousand pixels. The canvas is now capped, and
   the panels below the cap keep their CSS glass.

A third problem showed up while testing: `max-height: 100%` on the task body
was a percentage that could not resolve (the group is sized by its content).
It stretched the whole Learning tasks page to 106,000 pixels. That rule is
gone, together with the fade that made the last task in every group fade out.

### What was actually wrong with the Chronicle (21)

Two separate things, and the first one is why it was invisible rather than
merely in the wrong place:

1. **It was only added when the news feed was set to the reading pane.**

   ```js
   if (split) { ... renderChronicle(columns); }
   ```

   `split` is `settings.appearance.newsLayout === 'split'`. The v0.38
   migration moved anyone who had the old `grid` setting to `list`, so those
   accounts never got the Chronicle at all. The Chronicle is a section of its
   own now: the news layout setting only decides how the **feed** is arranged.

2. **A leftover rule measured the window rather than the page.**

   ```css
   @media (max-width: 1180px) { .news-columns { grid-template-columns: minmax(0, 1fr); } }
   ```

   The sidebar takes room away from the page, so the rule matched on any
   normal screen and pushed the Chronicle below the feed. The columns now
   follow the width of the page with a container query, and when the page is
   too narrow for two panels a switch at the top says which one is showing,
   so the Chronicle is never far away.


## Round six (the request list, sent 11 Dec 2026)

| # | Area | Problem | Status |
|---|------|---------|--------|
| 1 | Chronicle | Card has no liquid glass blur. | Done |
| 2 | Chronicle | Entries/dates need more separation, like the news feed. | Done |
| 3 | App bar | Page title and date awkward on the top bar. | Done (v0.42.0) |
| 4 | Tasks | Task cards don't show the custom accent colour on the left border. | Done |
| 5 | Tasks | Average grade uses the subject card colour, not the accent colour. | Done |
| 6 | Pages | Extra padding on top where the title used to be. | Done (v0.42.0) |
| 7 | Calendar page | Hard to read against backgrounds; only uses the top half. Fill the viewport without scrolling. | Done |
| 8 | Calendar / term | Term view shows colour pips only — show event/class names and let it scroll downward. | Done |
| 9 | Events / reports | Date/year headers hard to read. | Done |
| 10 | Events page | Preview cards don't show the number of students going. | Done |
| 11 | Every page | Intermittent wide side margins that fix themselves after switching pages. | Done |
| 12 | Settings | Demo mode option in advanced settings that replaces all data with placeholders. | Done |
| 13 | Class resources | "Created by" shows the user ID, not the name (`createdByUsername`). | Done |
| 14 | New page | "School Documentation": file tree left, preview right (POST `/Services/Wiki.svc/GetSchoolDocumentationNode`). | Done |
| 15 | Attendance | "School approvals" section (POST `/Services/Attendance.svc/GetSchoolApprovals`). | Done |
| 16 | Profile | Show the student's house colour/name. | Done |

## Full code audit (12 December 2026)

| Area | Problem | Status |
|---|---|---|
| Settings | Page margins, page gaps, max page width and highlighted subject were not sanitised, so the values could be discarded on reload or restore. | Fixed (v0.43.6) |
| Settings | The Highlight subject field read the label wrapper instead of the input, so the setting had no effect. | Fixed (v0.43.6) |
| News | Long Chronicle titles made the page scroll horizontally. | Fixed (v0.43.6) |
| Session | Reports, attendance and terms did not consistently pass through the signed-out response check. | Fixed (v0.43.6) |
| Documentation | A URL returned by Compass was inserted into a link without restricting its protocol. | Fixed (v0.43.6) |
| Backup / widgets | Stored and imported widget configuration was trusted without checking nested shapes or URLs. | Fixed (v0.43.6) |
| Motion | The grade bar animated its width, causing layout work instead of a compositor-only transform. | Fixed (v0.43.6) |

## New Compass services captured (for reference)

These were copied out of the browser's network log so they can be used later.

### Chronicle

```js
await fetch('/Services/ChronicleV2.svc/GetUserChronicleFeedThin', {
  method: 'POST',
  credentials: 'include',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    targetUserId: 11810,
    startDate: '2026-01-01T00:00:00.000Z',
    endDate: '2026-12-31T12:59:59.000Z',
    filterCategoryIds: [-1],
    asParent: false,
    start: 0,
    pageSize: 5,
    sortOrder: 0,
  }),
});
```

The answer is `{ d: { total, data: [...] } }`. Each `data` entry is a group:
`{ parentEntryId, chronicleEntries: [ { id, name, categoryName, rating, points,
createdTimestamp, occurredTimestamp, userNameCreated, templateName, inputFields:
[ { name: 'Overview', value }, { name: 'Details', value } ] } ] }`.

**Ratings** map to colours. `1` is green. The other numbers are not known for
certain, so the scale is: 1 green, 2 amber, 3 red, anything else grey. Each
entry also carries `points`, which is shown next to the rating.

### Attendance reasons

`/Services/Attendance.svc/GetNotesForStaffApprovingStudents` with
`{ page: 1, start: 0, limit: 25 }` returns the counted absence reasons
(`n` is the name, `c` the code, `d` the description, `shortCode` the short code).

`/Services/Subjects.svc/GetExtendedStatusOptionsFor` with
`{ activityType: 2, page: 1, start: 0, limit: 25 }` returns the non-absence
reasons (Present, Detention, Meeting, Wellbeing, Excursion, Camp, TAFE, ...).

Both have the same shape: `{ n, c, d, shortCode, shortName, ordinal,
periodCalc_*, uiStatus }`.

### User details

`/Services/User.svc/GetUserDetailsBlobByUserId` with `{ targetUserId }`
already used by the extension. It also returns `userYearLevel`,
`userYearLevelId`, `userFormGroup`, `userCampus`, `userHouse`, `userVSN` and
`userReportPrefFirstLast`.

## After the list

Every page and every window gets checked for layout errors, and the whole project is audited for bugs.

## Notes

- "Ghost cards" were reported to appear mainly when switching **to** Locations, Staff or Notifications (and a couple of other pages) from another page.
- Item 8 is about the event **window**, not the events page.
- Item 17's Chronicle panel uses the same markup and classes as a news item, so
  it looks and behaves like the feed: same animations, same expandable body,
  same day headings.
