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
