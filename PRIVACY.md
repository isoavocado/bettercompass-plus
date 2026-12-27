# Privacy policy

**Last updated:** 24 December 2026

This policy applies to the Complus browser extension for Firefox and Chrome (the "extension"). The extension is an unofficial project. It is not made by, affiliated with, or endorsed by Compass Education.

## Short version

- The extension stores your settings and cached Compass data in your own browser.
- It does not send data to the developer, and it has no analytics, ads or trackers.
- It talks to your school's Compass site as you, using your existing login.
- The weather widget sends a place name and its coordinates to Open-Meteo.

## Compass data

The extension reads what your Compass site returns for your account: your timetable, learning tasks, grades, news, the Chronicle, reports, events, attendance, staff and class lists, school documents and profile details. It shows that data in the page. This data comes from your school's Compass site and stays between your browser and that site.

When you use a Compass action from the extension, such as submitting a task, downloading a report, sending a note or loading a photo, the request goes to your Compass site with your existing login session. The extension does not store your Compass password, cookies or login tokens.

Some Compass responses include medical details or emergency contacts. The extension does not read or show those fields.

## Network requests

The extension makes requests to these places:

| Destination | When | What is sent |
| --- | --- | --- |
| Your school's Compass site (`*.compass.education`, or another address you add yourself) | When you use the extension | Your normal Compass requests, using your existing login session |
| `geocoding-api.open-meteo.com` | When the weather widget or Your brief needs the place you set | The place name or suburb you entered for the weather |
| `api.open-meteo.com` | When the weather widget or Your brief loads or refreshes | The coordinates of that place |
| The host of a picture address you paste for your background | When you add that background | A normal image download request, with no credentials or referrer |
| Any address you type in the Health check endpoint tester | Only when you press Run | The request you wrote |

Open-Meteo is a third-party weather service. Its own terms and privacy policy apply to those requests; see <https://open-meteo.com/>.

The extension does not send data to any server run by this project. It has no analytics, ads, trackers or crash reporting.

## Data stored on your device

The extension keeps the following in the browser's local extension storage (`storage.local`), on your device only:

- Settings: appearance, theme, colours, layout, notifications, Planner options, custom CSS, hidden subjects and other preferences.
- Home widget layout, arrangements, window positions and split positions.
- Subject and teacher nicknames and colours, and hidden or dismissed items.
- Your Compass user id (a number), not your login details.
- A cached copy of your timetable and term dates, used when Compass cannot be reached.
- Notification state, Planner plans, dismissed task ids, recent search terms, the weather place and coordinates, and cached links to staff photos until they expire.
- Migration flags, any extra Compass addresses you added, and optional files you upload (background image, font or sound).
- Tools state: calculator history, converter choices, formula notes, citation details, circuit inputs, graph functions and focus timer settings. Whiteboard drawings are not saved unless you export them.

This data stays in your browser. It is not synced to a project server. Uninstalling the extension or clearing the extension's site data removes it.

## Exports and backups

The extension can export a settings backup or, from Health check, a request log. Both files are saved by your browser to your device. The developer does not receive them. Backups can contain personal data such as your layout, Planner plans and tool state, so store them safely. Health check entries live in memory only, clear after one hour, and exported logs are redacted first, though they can still include names.

## Desktop notifications

If you turn on desktop notifications, the extension shows alerts for the items you selected, such as due tasks, new grades or school news. Notifications are made in your browser from Compass data. They are not sent through a push service.

## Permissions

| Permission | Why the extension asks for it |
| --- | --- |
| `storage` | Saves your settings, layout, Planner plans, notification state and cached timetable in your browser. |
| `scripting` | Registers the extension on an extra Compass address you add, and in Chrome reads the Compass user id from the page. |
| `notifications` | Shows desktop notifications when you turn them on. |
| `https://*.compass.education/*` | Runs on school Compass sites. |
| `https://api.open-meteo.com/*`, `https://geocoding-api.open-meteo.com/*` | Loads the weather widget. |
| Optional: any `https://` site | Only for the single address you choose to add, after you allow it. |

## Children's privacy

The extension is made for school students and staff. It does not send student or school data to the developer or to any third party, except for the requests to the school's Compass site and the Open-Meteo weather request described above. The data in Compass is controlled by your school and Compass Education under their own privacy policies.

## Changes

If this policy changes, the new version will be posted on this page with a new date.

## Contact

For privacy questions, open an issue at <https://github.com/isoavocado/bettercompass-plus/issues>. For security problems, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.
