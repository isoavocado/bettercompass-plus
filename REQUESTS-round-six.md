# Round six — request list (11 Dec 2026)

Saved verbatim in case auto context compaction destroys the original message.
A copy is also in the conversation handoff store at `requests/round-six.md`.

1. **Bug:** Chronicle card has no liquid glass blur. (screenshot)
2. **Feature:** Make the Chronicle have a similar layout to the normal news feed, making different entries/dates more separated.
3. **Bug:** Page title and date have awkward margins on the top bar. Suggest moving the date to the right of the page title, and moving the search bar to the right. (screenshot)
4. **Bug:** The actual learning task cards don't show the custom accent colour on the left border like on the timetable.
5. **Bug:** The learning tasks average grade by subject uses the custom subject "card" colour, not the "accent" colour.
6. **Bug:** There is extra padding on the top of pages where the title used to be — awkward empty space now.
7. **Calendar page:** hard to read against certain backgrounds (grid lines / labels not contrasted enough, too thin). Make the calendar on the calendar page fill the whole page/viewport — right now it only uses the top half, which squeezes it vertically and leaves empty space below. Implement the scale change without making the page scrollable.
8. **Term view:** if the calendar is set to term view, show the actual event/class names in the calendar rather than purely colour coded, and allow it to scroll downward like the month view.
9. **Events and reports pages:** the date/year headers are hard to read. Give them their own background, like the news feed.
10. **Events page preview cards:** show the number of students going to an event, on the right in its own little pill like the consent-given pill.
11. **Bug:** Sometimes the page still has weird wide margins on the sides; it fixes itself after switching to certain pages and back.
12. **Debugging feature:** add a demo mode option in advanced settings that replaces all the data with placeholders, so less data has to be sanitised when debugging.
13. **Class resources:** "created by" shows the user ID, not the name. The name field is `createdByUsername`, not `createdBy`.
14. **New page — "School Documentation":** left portion = file tree, right portion = selected folder contents / file preview. Fetch: `POST /Services/Wiki.svc/GetSchoolDocumentationNode?sessionstate=readonly`, body `"{}"`. Response `d`: `{ icon, id: 2, inheritedPermissions, children: [ { createdBy, createdByUsername, icon, id, name, parentNodeId, type: 1 (folder), children: [...], content (files), permissions, viewLevel } ] }`. Also add a preview on class resources and make that layout the same as this page. (layout screenshot: Compass's Documents page — left tree, right pane with breadcrumb + "Open Link")
15. **New section in Attendance — "School approvals":** `POST /Services/Attendance.svc/GetSchoolApprovals?sessionstate=readonly`, body `{"userId":12345,"activityNameFilter":null,"extStatusIds":[],"page":1,"start":0,"limit":20,"filter":"[{\"property\":\"start\",\"value\":\"2026-01-01T00:00:00\",\"type\":\">=\"},{\"property\":\"finish\",\"value\":\"2026-12-31T00:00:00\",\"type\":\"<=\"}]"}`. Response `d`: `{ total, data: [ { __type, ac, aid, attendanceMode, campusId, comment, esid, f, finish: "/Date(...)/", iid, isManagedApproval, isReadOnly, l (location), locationId, n (activity name), s, start: "/Date(...)/" } ] }`
16. **Feature:** show the student's house colour/name in the profile view.

## Release process (reminder)

bump `manifest.json` + `content/changelog.js`, update `BUGLIST.md`, `node --check content/*.js tools/probes/*.js`, `python3 dupcheck.py`, `python3 -m py_compile tools/*.py`, `git diff --check`, run `tools/firefox_probe.py --probe 00-diagnose,pages,audit`, commit + tag + push, build a **flat** zip (`git archive --format=zip -o ../releases/bettercompass-plus-vX.Y.Z.zip HEAD -- . ':!tools'` — no `--prefix`, `manifest.json` at the zip root), `gh release upload <tag> <zip> --clobber`, verify by downloading and checking sha256 + `unzip -l` + manifest version.
