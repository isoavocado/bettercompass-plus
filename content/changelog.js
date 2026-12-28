// "What's new": the changelog as data, shown as a page (renderChangelog, sidebar entry in main.js) and as an optional
// home widget (registered at the bottom). Newest first: when you ship a version, add its entry at the top of CHANGELOG
// (and bump "version" in manifest.json, which is what the "Installed" tag compares against).
//
// Text supports **bold**, *italic* and `code`. An item is a string, or { t: 'text', sub: ['sub-point', ...] }.
// A group's heading starts with Added / Changed / Fixed, which picks its colour.

const CHANGELOG = [
  { v: '0.59.1', groups: [
    { h: 'Added', items: [
      '**Compass and OneRoster presets:** the Health check endpoint tester now has Compass service endpoints, OneRoster routes and an attendance summary example, with a filled-in address, method and body.',
      '**Loading indicators:** pages and panels show a centered spinner and message while they load, including response shape checks and the endpoint tester.',
    ]},
    { h: 'Changed', items: [
      '**Tasks filters:** the Filters button and panel now sit in the task tab row and wrap with the tabs, so they stay on screen on narrow pages.',
    ]},
    { h: 'Fixed', items: [
      '**Liquid glass readability:** glass keeps the tint hue at the theme light or dark tone, so text and muted text stay readable over any wallpaper and palette. The wallpaper shows at 16% over the theme background while glass is on, and frosted menus stay nearly opaque.',
      '**Class and event windows:** a window with one pane, such as a class subject list or an event without consent, medical or payment details, fills the whole window.',
      '**Dock, tabs and drawer:** the Dock navigation and the Settings and Tools tabs wrap instead of hiding pages or tabs. The Customise drawer only pushes the page aside on screens 1280 px wide or more.',
      '**App bar and narrow screens:** long page names wrap, the app bar adapts to the shell width, the phone search keeps its filter button, and pages no longer scroll sideways at phone widths.',
      '**Home widgets:** Welcome chips stay visible in the widget, widget headers wrap instead of cutting titles, and changing Page gap no longer changes widget heights.',
      '**Health check capture and Pretty JSON:** the Original Compass view captures page fetch and XHR replies in the extension, Pretty JSON edits stay in the tester, copy and export, and the original list scrolls inside its panel. Returning from the original view or changing a setting keeps you on Health check.',
    ]},
  ]},
  { v: '0.59.0', groups: [
    { h: 'Added', items: [
      '**Tools page:** a new Workspace page with eight study tools: scientific calculator, unit converter, formula sheet, citation builder, circuit calculators, whiteboard, graph plotter and focus timer. Tools follow the Liquid glass, theme, spacing and Motion settings; the whiteboard recolours with the theme; the focus timer keeps running across pages and reloads. Tool state stays in this browser and is included in backups.',
      '**Tools on Home and with school data:** pin the Calculator, Graph and Timer tools as Home widgets and open the full tool from the widget. Pick school data inside tools: marks for the calculator and graph, class tasks in the timer, and your classes in formula sheets. The graph plotter saves graphs, and the whiteboard pans and zooms over one endless canvas.',
      '**Home layouts:** save, rename, switch and delete up to 12 Home layouts from the edit bar. Saved layouts are included in backups. Reset returns to Default without deleting them.',
      '**Theme presets:** save, name, rename and delete up to 12 looks in the Appearance tab, then switch between them. Saved looks are included in backups.',
      '**Saved searches:** save a search from the search box, open and manage saved searches in the empty search dropdown, and get a bell notification when a saved alert search finds a new match.',
      '**Grade goals:** set a goal from 1 to 100 for each subject on the Learning tasks page. A mark shows on the grade bar and the page counts how many subjects are at their goal.',
      '**Animated GIF backgrounds:** GIF files stay animated instead of turning into a still image, in both the background and Liquid glass refraction.',
      '**Debug layers:** a new Advanced setting shows every layout box with its name and colour, so you can see which box is which.',
    ]},
    { h: 'Changed', items: [
      '**Redesigned Customise drawer:** the search box and tab strip now sit in the drawer header. Settings tabs look like sidebar buttons, with icons, a sliding accent pill and the same hover, press and reduced-motion behaviour. Cards use icons, dividers are replaced by setting boxes, and rows have live previews and colour swatch chips.',
      '**Wider Customise drawer:** the drawer opens wider so live previews and longer labels fit on screen.',
      '**Graph plotter:** the controls sit on the left and the graph on the right, with a draggable divider. You can pan, zoom, read roots, intercepts and intersections, plot a second function, and edit the point table.',
      '**Whiteboard:** pan and zoom across one endless canvas with mouse, wheel and keyboard controls, and export the current view as a PNG.',
      '**Tools tabs:** the active tool tab has a sliding accent pill like the sidebar.',
      '**Home editor:** the edit bar stays at the top while you scroll, and the Add widget menu scrolls.',
      '**Logo colour:** the top-left logo now uses the accent colour and follows theme and palette changes.',
      '**News feed cards:** the reading pane setting is removed; posts stay as cards.',
    ]},
    { h: 'Fixed', items: [
      '**Tools readability in dark themes:** calculator keys, formula sheet buttons, timer presets, history rows and formula notes keep readable text colours in dark themes and in Liquid glass rows mode.',
      '**Tools layout:** inputs and fields stay inside their cards at desktop and 390 px widths, and Home tool widgets no longer scroll sideways.',
      '**Timer after reload:** the focus timer shows its running status text again after a reload.',
      '**Tool tab entrance:** switching tool tabs no longer plays the page entrance twice.',
      '**Backgrounds and backups:** GIF backgrounds survive reloads and backup restore, and backups include tools, Home layouts, saved searches, grade goals and theme presets.',
    ]},
  ]},
  { v: '0.58.0', groups: [
    { h: 'Changed', items: [
      '**New name: Complus:** the extension is now called Complus. The app bar logo, the sidebar group, the popup, the options page and error messages use the new name. The Firefox add-on uses the permanent ID `complus@isoavocado.github.io`.',
      '**Data collection notice:** the manifest now declares `locationInfo`, because the weather widget sends the place name and coordinates to Open-Meteo.',
    ]},
    { h: 'Fixed', items: [
      '**Renamed exports and backups:** calendar `.ics` files are named `complus-calendar-….ics` with `@complus.extension` UIDs, and backups are named `complus-backup-….json`. Older backup files still import.',
      '**Old extra Compass addresses:** old `compass-timetable-*` content-script registrations are removed on startup, so extra Compass addresses are not added twice.',
      '**Custom font names in Settings:** a font name typed in "Fonts on my computer…" now stays after a reload.',
    ]},
  ]},
  { v: '0.57.0', groups: [
    { h: 'Added', items: [
      '**Now and next class in the app bar:** a small pill shows the class happening now, or the next one today, with its finish or start time and room. Click it to open the lesson. It updates every 30 seconds, on tab focus and hides when no lesson is left or on narrow screens.',
      '**Personal events and repeating events in the Calendar:** add your own events from the Calendar page and repeat them daily, on weekdays, weekly, every 2 weeks or monthly, with an optional repeat-until date. Click a personal event in the week or month view to edit or delete it. Personal events stay in this browser only, are included in backups and are never sent to Compass.',
      '**Calendar export (.ics):** the Calendar page can save a single `.ics` file for Google Calendar, Apple Calendar and other calendar apps. Choose timetable lessons and personal events, school events and clubs, task due dates, and a date range (this term, the next 4 weeks or the next 12 weeks).',
      '**Search chips:** type filters such as `due:today`, `due:overdue`, `type:task` or `class:maths` in the app-bar search or the command palette. Each filter shows as a chip above the results, and clicking a chip removes it. The empty search dropdown, the command palette and the Filters panel show short examples that fill the search when clicked, so the chips are easy to find.',
      '**Search inside Settings:** a search box at the top of the Settings tabs filters rows and options across every tab. Clicking a tab clears the search.',
      '**Copy a day\u2019s plan:** each Planner day column has a copy button that copies that day\u2019s planned tasks and due tasks as plain text.',
      '**Undo toast:** deleting a to-do, clearing completed to-dos, removing a quick link, removing a task from the Planner and deleting a personal event now show a short toast with an Undo button.',
      '**Health check endpoint tester:** type a web address and test it from the Health check page. Pick a Google example (connectivity check, DNS or home page) or type a custom address or `/Services/` path on this Compass site. Choose GET or POST, and add an optional request body for POST, so Compass services that need a POST body can be tested too. The result shows the HTTP status, time, content type and reply preview, and the test is added to the health log. Sites that do not allow other sites to read their reply show as answered with a hidden reply.',
      '**Planner improvements:** List and Planner are now a separate Page view switch above the search and filters, so it is clear when the whole page changes. The board shows 3 to 5 wider day columns (4 by default; set it in Customise → Layout and pages) and scrolls sideways without stopping at the week ends, with a clearly marked pinned Unplanned column and compact due-date cards that show only their title and “Due this day”. Choose Monday or Sunday as the week start, roll unfinished tasks planned before today onto today, drag cards with a grip on touch, pen and mouse, and move a focused card with the Left and Right arrow keys. Roll-over can be turned off, and plans still stay in this browser and in backups.',
      '**Notifications from more sources:** due-soon tasks (within 24 hours), overdue tasks, new grades and new school news now join the bell. Each source can be turned on or off, desktop notifications can be enabled in Settings > Notifications, and quiet hours suppress sound, toasts and desktop alerts while keeping items in the bell.',
      '**One build for Firefox and Chrome:** the same zip now includes a Chrome service worker, a Firefox event page fallback, a shared `browser` alias, a page-world user ID lookup for Chrome content scripts, and toolbar icons. Chrome can load the unpacked folder or install from the Chrome Web Store; Firefox can load the zip temporarily or use a signed build.',
      '**Lean release zip:** `python3 scripts/build_release.py` builds a runtime-only zip from a tag or the working tree. It leaves out tests, scripts, configs, tools and source files, and checks the manifest, package and changelog versions before writing the archive.',
      '**Health check expiry:** Health check entries now clear automatically after one hour, both for the request log and the Original Compass endpoint list. The page states this, and export and copy still redact secrets first.',
    ]},
    { h: 'Changed', items: [
      '**Blur tab:** the Liquid glass settings tab and heading are now called Blur, and Refraction strength sits in one group with the other refraction controls instead of under a separate More refraction controls section.',
      '**Health shape checks:** clubs, report rows and report queue replies now have their own checks, Run checks includes upcoming events, past events and clubs, and report rows warn about missing title, school, user or session fields.',
      '**Real Compass payload handling:** events and clubs accept alternate field names and WCF `/Date(ms)/` dates, reports accept title and user field variants, report queue replies are validated as a string or object, and school docs previews follow the reply MIME type instead of only the file extension.',
      '**Docs and install notes:** README, HANDOFF and SECURITY now cover the notifications permission, the one-hour Health check log, Firefox and Chrome install limits, the release script, signing steps and a GPU measurement guide.',
      '**Accent-coloured liquid glass:** the glass backdrop and the Automatic overlay now use a soft lightened accent in light mode and a deep darkened accent in dark mode, instead of a fixed blue/teal background and white/black overlay. Second accent and Third accent use the palette accents (or the built-in purple and pink accents when no palette is on), and Custom uses the colour you pick. A new Overlay brightness slider (−80 to +80) lightens or darkens the glass overlay colour.',
    ]},
    { h: 'Fixed', items: [
      '**Glass tint on staff, notifications and health check:** Second accent and Third accent now stay selected as the glass overlay colour instead of falling back to Automatic, so the accent tint reaches every glass surface, including staff, health check and notification rows. List rows use a stronger tint, the frosted (CSS blur) style no longer dilutes the tint with 70% page background, and the notification dropdown and profile menu keep their blur and tint.',
      '**Club windows no longer stop partway:** clubs had no sessions list, so their window could throw before showing the About card. Clubs now get an empty sessions list and the window builds safely.',
      '**Report download failures:** a queue reply without a usable session id no longer opens an empty or malformed download URL. Missing cycle, school or user fields return no link, and the report title and user fall back to alternate field names.',
      '**Demo class banner:** the demo banner route no longer returns an extra `{ d: ... }` wrapper, so demo lesson windows get the banner path as a string.',
      '**Settings apply and refresh everywhere:** changing the theme, palette, seed or automatic dark mode now redraws lesson cards, subject colours and the next-class pill at once, and settings changed in one open tab also update other open tabs (including Demo mode, cached data, the next-class pill and the glass background). The cancelled lesson choice now also applies to Up next, month and term views, hidden subjects are left out of Welcome, Up next, Your brief day progress and location class lists, and flat task lists use the chosen column count.',
      '**Time format across the app:** the Time format setting now also changes the times in Attendance school approvals, the Health check request log and last failure, the Welcome widget lesson chips and the saved-timetable offline notice, and all times update as soon as the setting changes.',
    ]},
  ]},
  { v: '0.56.0', groups: [
    { h: 'Added', items: [
      '**Search across Compass:** the app-bar search and command palette now look through pages and Compass content - learning tasks, events, reports, news, Chronicle entries, classes, staff, locations, school docs and lessons for the current fortnight. Search ignores case and accents, requires every word to match, and ranks title and name matches above metadata and details.',
      '**Search snippets, filters and recent searches:** matches in task instructions, news posts, Chronicle entries and event details show labelled highlighted snippets. A Filters panel turns titles and names, details, individual content sources, pages and command-palette actions on or off, and saves that choice in settings. Recent searches are kept in this browser only and can be cleared. Older news and Chronicle entries load on demand. Arrow keys move through results, Enter opens the active result, and results open the item, window, page or highlight where it lives.',
      '**Learning tasks Planner view:** a new List / Planner switch adds a week board with Prev week, Next week, Today and an Unplanned column. Drag tasks between days or choose a day from the card menu. The Planner uses the same search and filters as the list. Plans are saved in this browser only, are not sent to Compass, and are included in backups.',
      '**“Your brief” home widget:** a new widget gives a short summary of the day: greeting and date, school day progress, a weather note, tasks due soon or overdue, school holiday countdown and recent absence. Its gear settings choose the weather place and units and turn each section on or off, and a refresh button updates it. It uses existing Compass data and the weather request only; a failed section does not hide the other notes.',
      '**Sidebar quick actions and pinned pages:** Settings > Layout and pages > Sidebar now lets you pick up to six shortcut buttons for the top of the classic sidebar and pin up to three pages at the top. Reorder pinned pages by dragging the grip or using the arrow buttons. Quick actions hide in Studio, Dock and mobile layouts, and Studio gets its own Pinned drop-down.',
      '**Health check page:** a new diagnostics page is hidden by default and can be shown from Settings > Layout and pages > Sidebar. It keeps an in-memory log of Compass requests for the current tab (up to 300 entries, nothing written to disk), with service and status filters, text search, response shape checks, page and selector mapping, editable Pretty JSON, Copy JSON, redacted Export log, Show in page, Run checks, and an Original Compass view recorder with Copy endpoints and Copy response. Export masks secret keys, token parameters and email addresses, and the page warns that exported logs may contain personal data.',
    ]},
    { h: 'Changed', items: [
      '**Palette colour rules:** seed saturation now sets how colourful the palette is, white, black and grey seeds give neutral palettes, and seed lightness moves only the accent colours while light or dark mode owns the surfaces. A palette cache speeds up redraws. The old Appearance “Accent colour” picker is removed, and the liquid glass overlay tint can use the palette second or third accent.',
      '**Visual polish and flair:** flair now uses softer gradients, unified page titles with an accent icon tile, and gentler card washes and glows. Bold strengthens them and Off turns them off. The active sidebar pill shadow is lighter, spacing density scales list rows and panel padding more evenly, and page gaps are more consistent.',
      '**Customise drawer and live settings:** the Customise drawer is now a non-modal side panel: the page shifts left and stays usable, and clicking the backdrop does not close it. Changes to layout, news split, appearance, highlight subject, timetable settings and Demo mode now apply to the current page without a reload. Reset keeps the drawer open, turns off Demo mode and clears stale data caches.',
      '**News feed:** posts show a view count and attachment downloads through Compass, longer titles and authors wrap properly, and cards have a clearer read and collapse hint. The old News feed width presets are replaced by a Settings > Layout and pages > Page specific settings slider that sets the News feed / Chronicle split from 20% to 80%.',
      '**School docs:** added a search box that filters the tree as you type and keeps the query through re-renders, a Sort control, a clearer empty-folder state, and tree and preview spacing that matches the page gap.',
      '**Attendance and Calendar:** cancelled lessons sit in a separate cancelled sessions notice (including cancelled lessons missing from the attendance feed), and empty periods after an early finish are hidden. Day and year views use labelled Earlier and Later buttons. Highlight subject now also marks month cells and term-view entries.',
      '**Notifications, menus and keyboard:** the Notifications page gets an Unread only filter and Mark all read, and notification rows are buttons that open their report row or lesson. The Favourites, Notifications, More and profile drop-downs open with focus, move with arrow keys, close on Escape and return focus to their button. Dialogs, the photo viewer and stacked windows trap Tab focus, make the background inert and restore focus when closed; split-pane dividers resize with the arrow keys.',
      '**Icons and accessible controls:** emoji and text symbols across widgets, cards, filters and navigation are replaced with icons that follow the chosen icon style. Controls without visible labels now have accessible names, class cards and timetable lesson cards work with Enter or Space, and the brand logo is marked decorative.',
      '**Motion and liquid glass:** hover, press, ripple, glow, tilt and entrance effects now reach more cards and rows, including the Planner, search, Health check, Classes, Reports, Events, Settings, School docs and toasts. Entrance animations move and scale instead of fading when liquid glass is on, so glass panels keep their blur; “window animation: none” now also covers overlays, dialogs, Customise and the command palette. Windows, menus and overlays that are not drawn by the refraction layer keep CSS glass.',
      '**Show raw HTML:** the setting now applies to lesson plans and task descriptions as well as news posts.',
      '**Build and test setup:** source stylesheets now live in `styles/` and build into `content/timetable.css`; shared safety helpers build into `content/bc-core.js`. Added npm build, lint, typecheck and test commands, GitHub Actions checks, unit and Playwright tests, and `SECURITY.md`. The local preview supports frozen dates, signed-out mode and simulated delays or failures.',
    ]},
    { h: 'Fixed', items: [
      '**Readable palettes everywhere:** accent colours, accent-on-card, button text and muted text now meet contrast targets across schemes and light and dark themes, including white, black, grey, pale green, deep green, vivid blue and muted blue seeds. Colour clipping keeps the chosen lightness and hue.',
      '**Safer Compass content:** news, docs, widgets and lesson rich text are cleaned through an allow-list before display, hostile feed HTML is neutralised, and links, custom CSS, quick-link URLs and attachment downloads are checked before use.',
      '**Glass visibility and blur:** only panels actually drawn by the refraction layer get the live marker, so windows, menus, overlays and nested panels keep their glass. Liquid glass panels keep their blur during page entrance, and detachment clears old markers.',
      '**Notifications no longer mark everything read:** opening the Notifications page leaves rows unread until you click them or press Mark all read. Clicking a notification opens its report row or lesson with a highlight, and a single toast opens its target directly.',
      '**Docs and class news interaction:** docs search is kept when the tree reloads, Enter or Space on an Open or Download file button no longer also triggers the row action, and class news moves expansion to a header button so attachments are not nested inside a button.',
      '**Escape and floating windows:** pressing Escape in a dialog no longer disables the extension. Stacked windows keep the page inert until the last one closes. A window opened from search without a visible source card fades in instead of zooming from an unrelated box.',
      '**Compass field-name variants:** staff lists now accept names and IDs under alternate fields such as `displayName`, `firstName`, `lastName` and `importIdentifier`; locations accept `locationId`, `locationName` and `buildingName`; Demo mode school terms use the real Compass shape.',
      '**Demo mode and reset:** Demo mode takes effect at once and clears API, search, service and Chronicle caches before redrawing the page. Demo data now includes a news attachment with a view count, a recent absence and real-shaped terms. Reset also clears caches and turns Demo mode off.',
      '**Mobile app bar:** at 390 px the bar hides the brand, date and favourites, shrinks search, turns Show original into an icon-only button and wraps page headers, so controls no longer overlap. Page title icons are vertically centred again.',
      '**Accessibility checks:** automated WCAG A/AA scans report no violations across pages, settings tabs, the command palette, drop-downs, profile menu, lesson, task, event and class windows, and Studio, Dock and mobile layouts.',
    ]},
  ]},
  { v: '0.55.0', groups: [
    { h: 'Changed', items: [
      '**Redesigned animations on the sidebar:** the active highlight is now a solid pill you can drag and throw up and down the sidebar with springy motion, sidebar buttons are see-through pills, and the sidebar edge can be dragged to resize it.',
    ]},
  ]},
  { v: '0.54.5', groups: [
    { h: 'Fixed', items: [
      '**Calendar week view fills the viewport:** the week timetable now stretches to the bottom of the screen instead of stopping at the height of its shortest lessons. The "Scroll to view more lessons" hint only shows when the week really is taller than the screen.',
      '**Calendar page respects page margins and max width:** the calendar no longer forces itself edge-to-edge; it follows the Page margins and Max page width settings like every other page.',
    ]},
  ]},
  { v: '0.54.4', groups: [
    { h: 'Changed', items: [
      '**Liquid glass now uses WebGPU:** the refraction renderer runs on WebGPU when the browser supports it and falls back to WebGL automatically. The settings note shows which renderer is active.',
      '**Liquid glass follows the page while scrolling:** the glass layer is redrawn in screen pixels on scroll, so panels keep bending the background that is actually behind them.',
      '**More surfaces get liquid glass refraction:** the sidebar, app bar, task rows, docs tree rows and glass home widgets now join the cards and panels.',
    ]},
    { h: 'Fixed', items: [
      '**News feed width buttons update when clicked:** the segmented control now moves its highlight to the chosen preset instead of leaving it on the old one.',
    ]},
  ]},
  { v: '0.54.3', groups: [
    { h: 'Fixed', items: [
      '**Frosted glass now works on cards with background images:** the "soft scroll edges" setting (on by default) added a `mask-image` to `.main` that created a backdrop root, blocking `backdrop-filter` from seeing the real background. When liquid glass is on without the WebGL refraction layer (frosted/CSS-only mode), the mask is now disabled so cards can blur the actual background.',
    ]},
  ]},
  { v: '0.54.2', groups: [
    { h: 'Fixed', items: [
      '**Settings now apply on startup:** frosted glass, theme, scale and other appearance settings were loaded into memory but never applied to the host element until you opened the settings UI. The initial `loadSettings()` now calls `applySettingsToHost()` so saved settings take effect immediately.',
      '**CSS frosted glass works on all surfaces:** the `data-glass-frosted` rules now cover cards, nav, appbar, windows, menus, tasks, docs tree, notifications and dialogs — not just sidebar/appbar. The reduced-transparency fallback no longer forces solid backgrounds in frosted mode.',
      '**Overlay colour dropdown uses palette accents:** "Second accent" and "Third accent" from the colour palette are now available for the glass overlay tint, which are better suited for backgrounds than the main accent.',
    ]},
  ]},
  { v: '0.54.1', groups: [
    { h: 'Fixed', items: [
      '**Task filters follow Compass\'s API:** academic-year selection now refetches learning tasks with `academicGroupId`; leaving it unset loads the current relevant year. Choosing **All years** queries each known academic group and merges the results.',
      '**Category filtering:** checkboxes beside General, Homework, Assessment, Summative and Formative now send `visibleCategoryIds` to the learning-tasks request. Unchecked means no category restriction.',
      '**Filters popup:** choosing an option or category inside the shadow-DOM panel no longer closes it accidentally. Outside clicks close it, and the button aria state tracks open/closed.',
    ]},
    { h: 'Changed', items: [
      '**Task category pills:** category labels keep their colours and have an explicit compact style.',
    ]},
  ]},
  { v: '0.54.0', groups: [
    { h: 'Fixed', items: [
      '**App bar branding:** the logo now renders the brand text correctly instead of showing `[object HTMLSpanElement]`.',
      '**Learning tasks filters:** the popup stays inside the viewport instead of opening off the edge of the screen.',
      '**Short timetable lessons:** lessons under 45 minutes omit teacher and class-code metadata so the subject title and time remain readable.',
    ]},
    { h: 'Changed', items: [
      '**Learning tasks academic year:** the "Current year only" checkbox is now an academic-year dropdown that defaults to the relevant year. Choose "All years" to see everything, including tasks without an academic group.',
      '**Timetable changes:** lessons with a teacher or room change keep their colour tint and gain diagonal stripes so they are easier to spot. Narrow cards also scale their text and padding down further.',
    ]},
  ]},
  { v: '0.53.0', groups: [
    { h: 'Fixed', items: [
      '**Reports download actually downloads now:** async report downloads were broken — they pointed at a defunct ReportViewer link instead of generating and downloading the file. The queue task parameters are now sent the way Compass expects them (as a JSON string), so generation works and the Download button opens the real download URL for every report, including ones marked async.',
      '**Learning tasks year filter no longer hides tasks:** tasks that are due soon (or have no academic group) no longer disappear from the page. The "Current year only" filter is now opt-in, off by default. Dismissing a task hides it from the active list immediately and can be undone from the "Show dismissed tasks" checkbox.',
      '**News feed action icons render at the right size:** the Mark read / Save icons were rendering enormous because SVG was being injected as HTML. Icons are now parsed as SVG XML so they render correctly at 12px.',
      '**"Show more" only appears when there\'s more to show:** it no longer appears on short posts that fit without expanding, and clicking it animates the height like clicking the card body does.',
    ]},
    { h: 'Changed', items: [
      '**Learning tasks load in one page:** all 500 tasks are requested in a single request instead of paging through 20 at a time — fewer round trips and no tasks lost at page boundaries.',
      '**Classes page:** the school\'s class groups are shown as a plain explorable list instead of a dropdown. Clicking a class opens a window listing every class in that subject across the whole school, like the original Compass subject page.',
      '**Task type label:** moved to right after the title as a tinted pill with no border and no brackets — reads "Task Name Summative" instead of "Task Name (Summative)".',
      '**Submitted status:** the Submitted / Submitted late chip is now an icon, and the expanded task window spells out what it means — "Submitted online", "Not submitted", or "Not allowed to submit online".',
      '**Filters on the Learning tasks page:** the show-hidden / show-dismissed / current-year checkboxes and the subject and group-by dropdowns live behind a Filters button that opens a small popup panel, instead of cluttering the toolbar.',
      '**Timetable changes are easier to tell apart:** teacher changes are highlighted in amber and room changes in blue, so they don\'t get lost among cancelled lessons which stay red.',
    ]},
  ]},
  { v: '0.53.1', groups: [
    { h: 'UI fixes', items: [
      '**Timetable cards shrink on small/narrow cards:** lesson text, metadata and padding scale down instead of clipping at small card sizes.',
      '**Week view fills the viewport:** a sticky "Scroll to view more lessons" hint appears when there are more lessons below.',
      '**Chronicle column:** the news page Chronicle now shares available width instead of a fixed 330px.',
      '**App bar logo:** inline logo with the "Complus" brand text; page-title icon vertically centred.',
    ]},
  ]},
  { v: '0.52.1', groups: [
    { h: 'Fixed', items: [
      '**Learning tasks dismiss button:** dismissing an overdue task now takes effect immediately — the task loses its overdue highlight and its subject group drops back down the urgency-sorted list. Dismissed tasks are persisted and can be undone.',
      '**Future-due tasks stay visible:** task overdue/due-soon state is now computed live, so tasks due in the future no longer disappear and their subjects sort correctly by earliest due date.',
      '**Task categories:** each task is colour-coded using the school\'s task-category legend (Homework, Formative, Summative, …).',
      '**News feed width:** the feed width segmented control now applies live and the feed column is left-aligned with the page instead of floating centred in the middle.',
      '**School docs page:** follows the page max-width setting with margins again (no longer edge-to-edge), sub-folders in the tree are readable without hovering, and shared links (including "uri:"-prefixed addresses) open/download correctly.',
    ] },
  ] },
  { v: '0.52.0', groups: [
    { h: 'Added', items: [
      '**News feed width:** Settings > Appearance now has a “News feed width” segmented control (Compact 650px / Comfortable 740px / Wide 920px / Full 100%), saved and applied live via --news-feed-max-width.',
      '**Extension popup:** clicking the Complus icon opens a compact offline popup (~380 × 520) showing your whole cached weekly timetable, reusing the timetable widget layout and CSS.',
    ] },
    { h: 'Fixed', items: [
      '**Liquid glass blur is actually visible:** glass panels now use a frosted surface (~79% opaque) with backdrop-filter blur, so cards over busy backgrounds show the blur instead of looking clear.',
      '**Docs tree and learning tasks get glass:** .res-file, .res-head, .res-folder and .task now join .card/.nav/.win/.glass for both WebGL refraction and CSS frosted blur.',
      '**School docs page:** full-height split-pane (left tree + right viewer fill the viewport), centered empty folder state, header item-count pill + “Sort by” dropdown, and a Recent/Pinned quick-access section in the tree.',
      '**News feed:** sticky date dividers with backdrop blur, a subtle bottom fade-out mask on clamped cards, and a distinct “Show more”/“Show less” pill button. Card action buttons (Show source / Mark read / Save) now carry inline SVG icons; Save turns amber when saved and Mark read goes muted.',
      '**Chronicle sidebar:** plain green dots replaced with tinted pill badges (rgba(34,197,94,0.15) bg, #4ade80 text) and tighter vertical spacing.',
      '**Learning tasks:** subject groups sort by urgency (active overdue first, then upcoming by earliest due date, then the rest), due-soon reminders show a live countdown (e.g. “Due in 4h 20m”), overdue tasks can be dismissed (persisted, with Undo), and grade pills are colour-scaled (evil red <50%, amber 50-69, emerald 70-89, sky blue 90-100, glowing blue 100%).',
    ] },
  ] },
  { v: '0.51.0', groups: [
    { h: 'Fixed', items: [
      '**Liquid glass blur is actually visible:** glass panels now use a frosted surface (79% opaque) with `backdrop-filter: blur()`, so cards over busy backgrounds show the blur instead of looking clear.',
      '**Doc tree and learning tasks get glass:** `.res-file`, `.res-head`, `.res-folder` and `.task` now join `.card`/`.nav`/`.win`/`.glass` for both WebGL refraction and CSS frosted blur.',
    ] },
    { h: 'Added', items: [
      '**Glass style toggle at top:** Liquid glass settings now lead with "Glass style" (Liquid glass WebGL bending / Frosted blur CSS only). Refraction controls (strength, aberration, edge depth/distance, rim clarity, edge shine) are hidden when frosted mode is active, so they cannot be confused with CSS-only glass.',
    ] },
  ] },
  { v: '0.50.0', groups: [
    { h: 'Fixed', items: [
      '**School docs tree downloads:** clicking a file row opens it in the right panel instead of auto-downloading, and the Download button now saves the file with its real name and extension instead of the server’s generic "DownloadFile". The same fix applies to the class resources tree.',
      '**Liquid glass blur visible again:** glass panels now use a semi-transparent frosted surface so the backdrop blur is actually visible instead of the cards looking completely clear.',
    ] },
  ] },
  { v: '0.49.0', groups: [
    { h: 'Fixed', items: [
      '**Docs tree and class resources actually expand:** child rows are now appended into each folder body, so folders open to show their files instead of expanding to an empty container. The shared tree code is fixed for both School Documentation and class resources.',
      '**Refraction zero no longer goes clear:** the transparent-card CSS rule now requires both the refraction flag and the live flag, so at refraction 0 the cards keep their frosted blur instead of turning transparent.',
    ] },
    { h: 'Added', items: [
      '**Glass style toggle:** Liquid glass settings now offer "Liquid glass (WebGL bending)" or "Frosted blur (CSS only)". Frosted blur gives a substantially opaque frosted surface that stays readable even where WebGL refraction is unavailable.',
    ] },
  ] },
  { v: '0.48.0', groups: [
    { h: 'Fixed', items: [
      '**Docs tree navigation:** clicking a sub-folder in the right-hand preview now opens it in the tree on the left — the click was hitting the folder wrapper instead of the clickable folder head.',
      '**Window close animation:** closing a window after dragging or resizing it now shrinks from where it actually is, instead of snapping back to where it opened.',
      '**One event window at a time:** opening an event now closes any event window that was already open, so duplicates can no longer pile up.',
    ] },
    { h: 'Added', items: [
      '**Full-sweep probe:** a headless Firefox check that walks every page and opens every window over a checkered background, with liquid-glass refraction on and off — 36 screenshots verifying the glass renders and falls back cleanly.',
    ] },
  ] },
  { v: '0.47.0', groups: [
    { h: 'Fixed', items: [
      '**Demo mode no longer strips the interface styles:** the shell stylesheet is loaded through the extension background instead of the page fetch that demo mode intercepts. It is attached as a constructed stylesheet, so restrictive sign-in page policies cannot reduce the interface to giant icons and default buttons.',
      '**The sign-in page is debuggable again:** your saved custom-view preference is restored on the Compass login page instead of forcing the extension off. Show original and Custom view still switch between the school login and the extension.',
      '**Demo request restoration:** disabling demo mode restores the original fetch with the correct window context, including when a request notices the setting has already changed.',
      '**Signed-out notice:** demo answers no longer clear the signed-out notice while the browser is still on the real Compass sign-in page.',
    ] },
  ] },
  { v: '0.46.2', groups: [
    { h: 'Fixed', items: [
      '**Demo mode no longer breaks the extension:** toggling demo mode on and reloading now keeps the custom-view toggle working. Demo mode is enabled immediately when switched on in Settings > Advanced (no reload needed), and switched off immediately when turned off. The fetch patch is properly applied and removed so the extension always loads.',
      '**UI scale safety:** page scale (--z) is clamped to [0.5x, 3x] so a corrupted setting can never blow the interface up to an unusable size.',
      '**No extension UI on the sign-in page:** the extension no longer auto-activates on the Compass sign-in page, so its buttons no longer overlay the Compass login form. The FAB button still lets you turn the extension on manually once you have signed in.',
    ] } ,
  ] },
  { v: '0.46.1', groups: [
    { h: 'Fixed', items: [
      '**UI scale safety:** page scale (--z) is clamped to [0.5x, 3x] so a corrupted setting can never blow the interface up to an unusable size.',
      '**Demo mode fetch patch:** the settings check in the fetch interceptor is wrapped in a try/catch so it never throws if settings is not ready yet.',
    ] } ,
  ] },
  { v: '0.46.0', groups: [
    { h: 'Fixed', items: [
      '**Demo mode no longer breaks the extension:** toggling demo mode on and reloading now keeps the custom-view toggle working. Demo mode is enabled immediately when switched on in Settings > Advanced (no reload needed), and switched off immediately when turned off. The fetch patch is properly applied and removed so the extension always loads.',
    ] } ,
  ] },
  { v: '0.45.0', groups: [
    { h: 'Added', items: [
      '**Class banner:** the subject banner now shows in the top section of the class window, beside the title and date and time, instead of being hidden behind the window.',
      '**Class news:** the class news feed shows the view count on each item, and clicking an item expands it to read the full message in place, animated, with multi-line paragraphs respected.',
      '**School favourites:** a hover dropdown of the school’s star links sits in the top bar between search and notifications — it expands smoothly like the More and studio menus, and the dedicated Favourites page has been removed.',
      '**Sounds settings:** sounds now has its own settings tab.',
    ] } ,
    { h: 'Fixed', items: [
      '**News feed width:** the news feed page no longer forces its own max width, so the page margin and max width settings apply again.',
      '**Calendar week view:** fills the whole page viewport instead of leaving the bottom half empty.',
      '**Entrance animation:** plays once when you open a page instead of replaying on every re-render, which was most noticeable on the learning tasks page.',
      '**Learning tasks:** the grades side stays visible while you scroll the tasks, so the left side is no longer left empty.',
      '**Demo mode:** the class news and class banner endpoints are mocked, so demo mode no longer breaks the interface after a reload.',
      '**School documentation tree:** sub-folders listed in the right-hand preview can now be opened from the tree, and the class resources tree shares the same polished implementation.',
      '**Class news:** multi-line item text now expands fully when an item is opened, instead of staying compressed.',
    ] } ,
    { h: 'Removed', items: [
      '**Chronicle in the class window:** the Chronicle no longer appears in the class window; it stays on the news page, where it reads as a clean timeline.',
      '**Dedicated Favourites page:** links are now accessed from the top-bar favourites dropdown instead of a page of their own.',
    ] } ,
  ] },
  { v: '0.44.1', groups: [
    { h: 'Fixed', items: [
      '**The extension now loads again:** the changelog text used unescaped apostrophes inside single-quoted strings, which broke extension startup so nothing appeared and the custom-view toggle never showed. Re-installing this version restores the interface.',
    ] } ,
    { h: 'Added', items: [
      '**School documentation:** the file tree is shared with the lesson-window resources tree, so folders open and close the same way in both places. Each file carries its own download button next to its name, and PDFs, images and text files preview right on the page instead of only offering a download.',
      '**Class news:** the class window gets a news feed for that class, fed from the Compass class-activity endpoint. Items cannot be saved or marked read — they just show what the class has posted.',
      '**Class banner:** the class window carries a soft banner image behind its content.',
      '**School favourites:** a new Favourites page lists star links on the school page — library resources, forms, policies and handy tools — scraped from the school page.',
    ] } ,
    { h: 'Fixed', items: [
      '**Page margins** now apply on the home page too, not just on pages that happened to cooperate.',
      '**Chronicle redesign:** entries read as a clean timeline, with a dot on the rail in the rating colour, the date and author legible, and each entry opening where it sits — in the news column and in the lesson window alike.',
    ] } ,
  ] },
  { v: '0.43.7', groups: [
    { h: 'Fixed', items: [
      '**Demo mode works again:** the mock data was never reached, because every Compass call uses a relative path and the patch only matched absolute ones. Demo mode now answers the timetable, news, tasks, chronicle, attendance, reports, lesson details and the feed, and falls back to the real request for anything it does not mock.',
      '**Backup restore keeps everything:** importing a backup no longer drops your sound and advanced settings.',
      '**A failed start now says so:** if the extension cannot mount, a banner explains why instead of the page simply never appearing.',
      '**Signing back in clears the notice:** the signed-out banner now goes away once Compass answers normally again.',
      '**Documentation folders no longer get stuck:** a cancelled slide animation now finishes the action it was asked for, so the tree cannot stop responding.',
      '**Chronicle error colours** are cleared when the page loads successfully again.',
    ] } ,
    { h: 'Changed', items: [
      '**Page changes now animate:** the page you are leaving fades out before the next one appears, instead of vanishing.',
      '**Smoother on slower machines:** the sidebar highlight, the header and the glass panels no longer animate properties that make the browser re-lay-out the page on every frame.',
      '**Less glass stacking:** buttons, menus and form fields no longer add a second blur layer on top of the panel they sit on, which is what made the liquid glass slow.',
      '**Reduced transparency** now covers the buttons, form fields, the dialog overlay and the photo viewer as well.',
    ] } ,
  ] },
  { v: '0.43.6', groups: [
    { h: 'Fixed', items: [
      '**Settings now survive a reload:** page margins, page gaps, max page width and the highlighted subject are validated and saved correctly.',
      '**Highlight subject** now works: matching timetable lessons get a clear animated accent outline.',
      '**News page overflow:** Chronicle entries no longer make the page scroll sideways.',
      '**Signed-out detection** now covers reports, attendance and term requests as well as the other Compass pages.',
      '**Safer shared links and backups:** documentation links are limited to web addresses, and imported widget data is cleaned before it is used.',
      '**Smoother grade bars:** the fill now animates with a compositor-friendly transform instead of changing layout width.',
    ] } ,
  ] },
  { v: '0.43.5', groups: [
    { h: 'Fixed', items: [
      '**Calendar page margins:** the page-fill class is now removed when switching away from the calendar, so side margins no longer stay wide. Added a **Max page width** setting (Appearance > Pages) to control how wide page content can get on big screens.',
      '**Calendar week view** now scales to fill the whole viewport vertically.',
      '**School documentation:** reversed the up/down chevrons (closed points up ▲, open points down ▾), folders now retract with a slide animation too, file type icons show in the tree, file downloads use proper filenames, and external links open with a clear “Follow link” button. The right panel shows file details with prominent “Download” / “Follow link” buttons instead of a placeholder.',
      '**Demo mode:** the fetch patch self-removes if demo mode is turned off, and only intercepts same-origin Compass service calls — it can no longer break the extension.',
    ] } ,
  ] },
  { v: '0.43.4', groups: [
    { h: 'Fixed', items: [
      '**School documentation tree:** folders now slide open and closed with animation, the chevron uses the same V-shape glyph for both states and rotates on open, and file downloads keep their proper filenames instead of a generic name.',
    ] } ,
  ] },
  { v: '0.43.3', groups: [
    { h: 'Fixed', items: [
      '**Demo mode freeze:** demo mode can no longer break Compass — every mocked fetch falls through to the real network request on any error, so Compass\'s own calls always work.',
      '**Extension lockout:** pressing Escape with no menu or dropdown open now disables the extension, so you can always recover if the overlay covers the page.',
      '**Custom view button:** the FAB now has forced z-index and pointer-events so it is always visible and clickable, even when the extension is active.',
      '**Theme errors:** `applyAll` and `setActive` failures are caught so they can never leave Compass covered by a blank overlay.',
    ] } ,
  ] },
  { v: '0.43.2', groups: [
    { h: 'Fixed', items: [
      '**Demo mode freeze:** toggling demo mode and reloading no longer loses the setting or breaks the page — the setting saves immediately and demo mode is wrapped in error handling.',
      '**School documentation tree:** files inside folders now show up in the left tree (not just folders), and clicking a file shows who shared it and when in the right pane.',
      '**Folder chevron:** the expand/collapse arrow next to folder names now shows an actual arrow instead of the word "up".',
      '**Documentation preview:** the right pane text is no longer invisible on white backgrounds — it shows normally without needing to hover.',
    ] } ,
  ] },
  { v: '0.43.1', groups: [
    { h: 'Fixed', items: [
      '**Page title / icon / date** in the app bar: bigger title font, shifted slightly right to line up with the page below.',
      '**School documentation:** the left file tree now expands folders in place (nested sub-folders show under their parent) instead of replacing the whole tree; the right preview shows the selected folder\'s contents without going blank.',
      '**Class lesson instances:** the lesson window\'s class list now shows every lesson in the class, not just the first one.',
      '**Calendar Month view:** the day-name row (Mon–Fri) is now much shorter than the date rows below it.',
      '**Demo mode:** the checkbox now saves and survives a reload.',
      '**Calendar Week view** fills the whole viewport instead of staying centred with wide side margins.',
      '**Attendance > School approvals** dates no longer show "invalid date".',
      '**News feed:** the Chronicle panel on the right is narrower so it doesn\'t crowd the feed.',
      '**Learning tasks:** removed the duplicate left accent strip on individual task cards — the group\'s single accent strip remains.',
    ] } ,
  ] },
  { v: '0.43.0', groups: [
    { h: 'Added', items: [
      '**Demo mode** (Settings > Advanced): replace every Compass answer with placeholder data, so you can debug or take screenshots without real student data. Reload Compass after switching it.',
      '**School documentation** page: the school\'s document tree on the left, a folder\'s files and previews on the right.',
      '**Attendance > School approvals:** a table of the approvals your school has for you this year.',
      '**Student count pill** on each event preview card (right of the consent chip).',
      '**House colour and name** in the profile menu.',
      '**Class resources use the uploader\'s name** (`createdByUsername`), not their user ID.',
    ] },
    { h: 'Changed', items: [
      '**Calendar page:** the month grid fills the viewport, day names contrast against busy backgrounds, and term view lists each day\'s classes by name instead of colour pips alone.',
      '**Chronicle panel** has its own glass surface, so it reads like the news feed beside it.',
      '**Event month / year headers** sit on their own surface, like the news feed\'s date headings.',
    ] },
    { h: 'Fixed', items: [
      '**Wide side margins** that stuck around after switching pages — a view\'s inline page width is cleared when you leave it.',
      '**Learning task cards** show the custom subject colour on their left border, like timetable lessons.',
      '**The term calendar** scrolls downward and names each class on its day.',
    ] },
  ] },
  { v: '0.42.0', groups: [
    { h: 'Added', items: [
      '**Class resources say who shared them.** Each file in a lesson\'s resource list now shows who uploaded it and when, on the same line as the file.',
      '**The lesson plan\'s date is on its heading.** "Lesson plan · 11/12/2026 - 9:00 am" on one line, or "Lesson plan · No lesson plan attached", instead of the date sitting on a line of its own underneath.',
    ] },
    { h: 'Changed', items: [
      '**The classic layout puts the page title and the date in the app bar.** The page itself starts with its content, and the other layouts keep the title at the top of the page as before.',
      '**Your subject colours follow your subjects onto the Learning tasks page.** The accent colour you set for a class by right-clicking its lesson on the timetable is now the strip on its task cards and the fill of its average grade bar.',
      '**The Chronicle has a panel of its own**, like the news feed beside it, instead of floating on the page background.',
    ] },
    { h: 'Fixed', items: [
      '**No more fade at the top of the page.** The app bar covers that edge now, and the fade there only made the first cards look half-transparent under it. The bottom fade stays.',
      '**The date headers on the news feed and the lesson window\'s title bar are readable again** — they now sit on a surface of their own instead of directly on the glass.',
      '**Teacher photos that never appeared** now load: a failed lookup no longer leaves the initials there for good.',
    ] },
  ] },
  { v: '0.41.0', groups: [
    { h: 'Added', items: [
      '**The Chronicle entries open where they sit.** Clicking one now opens it in place, with the same smooth movement as a news item, instead of swapping the whole panel for a reader.',
      '**Teacher photos in the news feed and the Chronicle.** They now come from the same signed address the Staff page uses. The pictures were being put into the page before they were loaded, so they never appeared at all.',
    ] },
    { h: 'Fixed', items: [
      '**The entrance animation plays once.** The cards that arrive with the page animate in, and a card that turns up later (a list re-rendering, a widget filling in) no longer starts the whole entrance again. It was playing over and over on every page.',
      '**The Learning tasks page scrolls as one.** The grades on the left used to stick while the tasks on the right scrolled past them, which made the bottom of the grade list hard to reach. Both halves now move together.',
    ] },
    { h: 'Changed', items: [
      '**A window closes into the thing it came from.** The close is the open in reverse: the window shrinks back into the card, lesson or event you clicked, so it reads as one movement rather than two.',
    ] },
  ] },
  { v: '0.40.2', groups: [
    { h: 'Fixed', items: [
      '**The Chronicle is always on the news page.** It was only added when the news feed was set to the reading pane, so anyone whose feed was a single column (or whose old card grid was carried over) never saw it at all. The Chronicle is a section of its own now, and the news layout setting only changes how the feed itself is arranged.',
      '**The Chronicle is never far away.** On a page too narrow for two panels, a switch at the top of the page says which one you are looking at, instead of the Chronicle being pushed down below the feed.',
      '**If the Chronicle cannot be loaded, it says why** and offers to try again, rather than showing an empty panel.',
    ] },
  ] },
  { v: '0.40.1', groups: [
    { h: 'Fixed', items: [
      '**The glass stays with the cards while you scroll.** The Learning tasks grades pane is a sticky panel: it stays where it is while the glass canvas moves, so its glass slid away from it. Sticky panels keep their own frosted glass now, and the canvas never grows past a sensible size, so a very long page cannot leave the glass behind.',
      '**The Chronicle is beside the news feed again.** A leftover rule was measuring the window rather than the page, so on any normal screen the Chronicle was pushed below the feed instead of sitting to the right of it. The columns now follow the width of the page, and each panel folds its index and reader together when it is narrow.',
      '**A task cannot be listed twice.** If the same page of tasks comes back twice (a caching proxy, or a server that ignores the page number), the duplicate was added again and again until the list grew to a hundred thousand pixels. The same task is only added once now.',
    ] },
  ] },
  { v: '0.40.0', groups: [
    { h: 'Added', items: [
      '**The Chronicle** now sits in a column of its own to the right of the news feed, the same design and the same animations, so the news page reads like the Learning tasks page: two panels side by side. Each entry is coloured by its rating: green for a commendation, amber in between, red for something unwelcome, grey for anything else. The points are shown next to the title.',
      '**Your details in the profile menu**: your name, your code, your year level and your form group, and your photo, fetched from the same user details service the staff list already uses.',
    ] },
    { h: 'Fixed', items: [
      '**The learning task cards are all the same width again**. They were sized to their own contents, so a group with one task came out narrower than a group with two.',
      '**A lesson can be read on a dark background.** The text colour was worked out from the subject\'s own colour, but a lesson card is really the theme\'s card colour with a wash of the subject\'s over it: a bright subject over a dark card is still dark. The text and the accent now follow the colour that is actually on screen.',
      '**Every window grows out of the thing you clicked.** The offset was pointing the wrong way and was counted twice, so the windows appeared to come from the top left corner. They now start exactly on the card, lesson or event you clicked.',
      '**The studio navigation says where you are.** The group button was using one class for two things: "the menu is open" and "the page you are on is in here". The two fought each other, so the highlight flickered or vanished. They are separate now, and the highlight follows the page as you move.',
    ] },
  ] },
  { v: '0.39.0', groups: [
    { h: 'Added', items: [
      '**A signed-out notice**: when Compass ends your session, Complus says so instead of showing empty pages. A warm banner appears at the top with a **Show the original Compass** button and a link to your school\'s sign-in page, so you can log back in and carry on.',
    ] },
    { h: 'Fixed', items: [
      '**The session is noticed properly**: Compass signs you out by answering its services with the sign-in page (or a 401) rather than by saying so. Every request is now checked, so the notice appears as soon as the session is gone.',
    ] },
    { h: 'Changed', items: [
      '**The glass follows the mouse less eagerly**: it used to repaint the whole layer after every mouse move, even when no card had changed size. It now repaints only when a card really moves, and a tilted card gets its own layer just for as long as it is tilted.',
    ] },
  ] },
  { v: '0.38.1', groups: [
    { h: 'Fixed', items: [
      '**Studio layout**: the navigation is now folded into the top app bar, with the pages grouped into dropdowns (Workspace, School, Complus) that open like the More button.',
      '**The Class resources section** in the lesson window has a proper layout again: folders, files and their counts line up instead of running together.',
      '**Windows grow out of the thing you clicked**: opening a lesson, an event or a learning task now expands the window out of the card you clicked, like an app opening on a phone.',
      '**No more ghost cards**: switching pages no longer leaves the old page\'s glass card backgrounds behind on Locations, Staff, Notifications or Reports.',
      '**The Reports page** is laid out properly again, with the NAPLAN radar chart and the report list side by side.',
      '**"What\'s new"** in the profile menu opens the changelog even when the page is hidden from the sidebar.',
      '**The event window\'s divider** really divides: it now spans the whole window between the two panes, and it has a visible grip to drag.',
      '**The font setting** now changes the whole interface, not just the preview in Settings.',
      '**The Customise drawer** opens with a slide, the button turns as it opens, and the drawer and the command palette fade in and out.',
      '**The notification dropdown and the profile menu** are opaque again: with refraction on they used to turn completely transparent and vanish.',
      '**Text follows its background**: a lesson or a window tinted with a dark subject colour now gets light text (and dark text on a bright one), so it stays readable.',
    ] },
    { h: 'Changed', items: [
      '**The settings live in the Customise drawer** (the button in the top right). The drawer now holds the whole settings, with the tabs along the top, so there is one place for them.',
      '**The Complus logo is the way home**: it is now a button that opens the Home landing page. Home is still a normal page in the sidebar and can be hidden with the new **Home page** box in Settings → Sidebar (hidden pages stay reachable from More, the page search and the command palette).',
    ] },
  ] },
  { v: '0.38.0', groups: [
    { h: 'Added', items: [
      '**A shared Complus app frame** across Classic, Studio and Dock: a glass app bar with the brand, page search, notifications and the original/custom-view switch; grouped navigation; and a centred page with a persistent header, actions area and view body.',
      '**Page search** finds every page, including pages hidden behind More. Choose a result with the mouse or press Enter for the first match; Escape or clicking elsewhere closes the results.',
      '**A command palette** (Ctrl+K, or `/` outside a text field) jumps to any page, opens Customise, and cycles the colour theme, icon style and interface layout without leaving the page you are on.',
      '**A Customise drawer** in the app bar switches theme, icon style and layout, tunes the glass blur, and jumps to the Home layout editor, the wallpaper settings or the navigation order.',
      "**A profile menu** beside the app bar holds Customise, \"Show original Compass\" and \"What's new\", with arrow-key navigation and Escape to close.",
      '**Reorderable navigation**: Settings → Pages can now move pages up and down. Hidden pages stay reachable from More, page search and the command palette.',
    ] },
    { h: 'Changed', items: [
      '**One page structure everywhere**: `.page` owns the width, padding and container context, `.page-head` keeps the existing `.top` hook and compacts while scrolling, and each view renders into `.page-body`. Classic keeps its sidebar, Studio its top rail and Dock its bottom rail without separate page markup.',
      '**Custom CSS breaking change:** the old `.content` wrapper has been removed. Target `.page-body` for view content, `.page` for the page container, and `.page-head` / `.page-actions` for the shared header. Rules such as `.main > .widgets` should now use `.page-body > .widgets`.',
      '**News opens in a reading pane**: the default News view is now a compact index with the selected post open beside it. The old card grid is retired, and anyone who had it keeps the single-column list instead.',
    ] },
    { h: 'Fixed', items: [
      '**Notification dropdown cleanup** now leaves exactly one outside-click listener after repeated open/close cycles, and its ARIA expanded state stays in sync.',
      '**Sticky page headers** keep working with Visual flair enabled; horizontal and collapsed navigation no longer wastes space on section labels.',
      '**Escape closes page search** from the search box or a focused result, clears the query and returns focus to the input.',
      '**Icon buttons line up**: the app bar and the Customise drawer now share one 34×34px button size.',
    ] },
  ] },
  { v: '0.37.3', groups: [
    { h: 'Fixed', items: [
      "**The \"More\" menu is a dropdown again**: clicking More drops a straight vertical line of the same pill-shaped nav buttons underneath the button, like another navbar turned vertical. The panel lives outside the scaled page frame, so the nav can never clip it and it cannot land in a random corner.",
      "**The hidden pages can be clicked again**: the click-away handler looked for the button with `closest()`, but inside the shadow DOM the event target is the host element, so every click collapsed the menu instead of opening the page. It now follows the real event path, and closes on click rather than on pointer down.",
    ] },
  ] },
  { v: '0.37.2', groups: [
    { h: 'Fixed', items: [
      "**Page-title icon is visible again**: with Visual flair on, the gradient-clipped title made the icon's `currentColor` transparent (and an empty `::before` badge sat next to it). The icon now renders in its own tinted badge with a real colour.",
      "**\"More\" expands inline, straight out of the button**: the hidden pages are now ordinary nav items that unfold inside the bar/sidebar right next to the More button (sideways in the studio pill and dock bar, upwards in the classic sidebar), with a small staggered pop. The old floating panel, which could land in the top-left corner, is gone.",
      "**Liquid glass is no longer laggy**: the WebGL layer now renders at 1× device pixels (a blurred backdrop doesn't need retina) and skips the redraw entirely on frames where nothing moved, instead of repainting the whole window on every hover poke.",
      "**3D tilt works again with liquid glass on**: rotation is no longer disabled under refraction: the glass layer redraws at the card's tilted box each frame (at half tilt strength, so the rim never separates from the card).",
    ] },
  ] },
  { v: '0.37.1', groups: [
    { h: 'Fixed', items: [
      "**Dock layout** actually docks now: the grid rows are assigned explicitly, so the navigation bar sits along the bottom with the page above it (auto-placement had put the nav in the top row). The bar is full-width, hides its scrollbar, and the collapse button is hidden (it makes no sense on a bottom bar).",
      "**The \"More\" menu** no longer gets clipped by the nav's horizontal scroll: it is now a floating vertical studio bar anchored to the More button — to the right of the sidebar (classic), under the top pill (studio), or dropped down from the top of the screen (dock) — and it expands downwards to reveal the hidden pages.",
      "**Icon styles work everywhere**: the SVG icon set (Phosphor Icons, MIT) is now actually bundled in `icons-data.js` instead of a placeholder, the sidebar/brand/More icons are built with `iconNode()` so they follow the chosen style, and SVGs are sized correctly next to text.",
    ] },
  ] },
  { v: '0.37.0', groups: [
    { h: 'Fixed', items: [
      "**The extension failing to load at all** on some installs — two pages (Reports, Notifications) had a missing closing brace that hid their render functions, which stopped the whole app from mounting.",
    ] },
    { h: 'Added', items: [
      "**Event window rearranged** (B2): sessions, dress code and what to bring sit as cards at the top, the About text in the main pane, and consent / payment / medical information in a left side pane.",
      "**Resizable divider** (B3): drag the bar between the two panes in the lesson and event windows (double-click resets); the width is remembered.",
      "**Title shrinks on scroll** (B9): the page title gets smaller and the date tucks away once you scroll down a page.",
      "**Hidden pages behind a \"More\" item** (B10): pages you hide in Settings no longer vanish — they expand out of a More button in the sidebar.",
      "**Per-widget styling** (B11): each home widget's gear now also sets its font size, density, header on/off, background (glass / tint / accent / plain) and layout.",
      "**Dock layout** (B12): Settings > Pages > Interface layout > Dock puts the navigation in a bar along the bottom.",
      "**Sounds** (B13): Settings > Motion > Sounds — synthesized clicks, navigation, window, toggle, expand, success, error and notification sounds, with master switch, volume, a soft/retro pack, per-effect switches and your own sound file.",
    ] },
  ] },
  { v: '0.36.0', groups: [
    { h: 'Fixed', items: [
      "**Page-title icons** now show a real icon instead of reading the icon name as text.",
      "**Covering teacher** now shows the covering teacher's photo and code instead of the original teacher's.",
      "**Classes** now show student attendee counts pulled from each lesson's detail.",
      "**Tasks page** margins reduced and glass layers no longer separate on task and grade cards.",
      "**3D tilt** works again even when refraction is on (glass layer follows the card).",
      "**Dropdowns** get custom styling with animation instead of plain browser selects.",
    ] },
    { h: 'Added', items: [
      "**Adjustable page margins and gap** (Settings > Pages) so you can control whitespace around content.",
      "**Notifications bell** in the top corner opens a dropdown of recent notifications; toasts still appear.",
      "**Timetable page renamed to Calendar** in the sidebar.",
      "**Staff list** can now be sorted by last or first name, and grouped alphabetically by name headings.",
      "**Highlight days with a chosen subject** (Settings > Appearance > Highlight subject) on the Calendar, month and term views.",
    ] },
  ] },
  { v: '0.35.0', groups: [
    { h: 'Added', items: [
      "**Download staff photos** from the Staff page: a download button on each person once their photo has loaded, click a photo to see it larger, and a **Download photos** button on the page that saves everyone listed (the ones Compass shares photos for) as one zip file.",
      "**Use it on any Compass address.** Any address ending in `.compass.education` now works with no setup. For an address that ends differently, open the extension's options (or Settings > Advanced) and add it; Firefox asks you to allow it, and you can remove it again.",
      "A **README** with install steps, permissions and privacy notes, ready for a public repository.",
    ] },
    { h: 'Fixed', items: [
      "**Learning task groups** (and the event months, the month calendar and the settings tab rail) now get the liquid glass, including refraction, like the other panels.",
    ] },
  ] },
  { v: '0.34.0', groups: [
    { h: 'Added', items: [
      "**Download staff photos** from the Staff page: a download button on each person once their photo has loaded, click a photo to see it larger, and a **Download photos** button on the page that saves everyone listed (the ones Compass shares photos for) as one zip file.",
      "**Use it on any Compass address.** Any address ending in `.compass.education` now works with no setup. For an address that ends differently, open the extension's options (or Settings > Advanced) and add it; Firefox asks you to allow it, and you can remove it again.",
      "A **README** with install steps, permissions and privacy notes, ready for a public repository.",
    ] },
    { h: 'Fixed', items: [
      "**Learning task groups** (and the event months, the month calendar and the settings tab rail) now get the liquid glass, including refraction, like the other panels.",
    ] },
  ] },
  { v: '0.33.0', groups: [
    { h: 'Added', items: [
      "**Timetable page**: see your timetable as a **week** (the full day-by-day view), a **month** (a calendar of lessons you can click) or a whole **term** (one row per week, with a stripe for every lesson and a legend of subjects). Click any date to jump to that week. Terms come from the real Compass term dates, and a saved copy is shown if Compass can't be reached.",
      "**Events page**: upcoming events, past events and clubs from the Action Centre, grouped by month. Each shows its date, time, place and whether consent or payment is outstanding. Click one for sessions, details, dress code, what to bring, and consent and payment status. Medical details and contacts in the same response are never shown.",
      "**Grouped learning tasks**: each class (or subject, or due date) is one panel with its subject colour down the side, counts of what is overdue and to do, and a row per task, instead of a separate card for every task. Panels collapse. Choose how to group from the new drop-down.",
      "**News feed** has a heading for each day (Today, Yesterday, then the weekday or date).",
      "**Subject colours** (Settings > Colours): with a palette on, lessons, class cards and task groups can keep their own colours, match the palette's tone while keeping each subject's hue, or use the palette's colours. A colour you set yourself for a subject is never changed.",
    ] },
    { h: 'Changed', items: [
      "**Expanding things animate**: news posts, location details and task groups open and close with a smooth height change, and respect the animation speed and reduced motion settings.",
      "**Task window**: your results, submissions and the submit box are on the left, and the task's instructions have the big pane on the right.",
      "**Submitting a link** now uses the exact request Compass sends (file type 4).",
    ] },
  ] },
  { v: '0.32.0', groups: [
    { h: 'Added', items: [
      "**Colours tab** (Settings): build the whole palette from your **background image**, from **one colour**, or choose **every colour by hand** (light and dark). Twelve schemes, each with a short explanation and a light and dark preview: Material You, Tonal spot, Vibrant, Expressive, Faithful, Neutral, Monochrome, Analogous, Complementary, Split-complementary, Triadic and Tetradic. Text, quiet text, the accent and button text keep their contrast in every scheme.",
      "**Your own CSS** box (Settings > Colours), applied last across the whole interface.",
      "**Custom (HTML and CSS) widget**: write your own card. It runs in its own sandbox: scripts, frames, forms and event handlers are removed, your CSS stays inside it, and it can use the palette's colour variables.",
      "**Glass on more surfaces** (Settings > Liquid glass): timetable lessons, list rows and tabs, the blocks inside windows, and buttons and inputs can all get the glass look.",
      "**Learning tasks** now show grades by subject on one side and the task list on the other. Clicking a task opens it in a window (like lesson plans) with its results, details, submissions and a submit box.",
      "**Submit a link** for a learning task, as well as a file. Both ask you to click twice before anything is sent.",
      "**Offline timetable**: the timetable is saved as you use it. When Compass can't be reached you see the saved copy with a notice saying when it was saved, and it refreshes by itself when you are back online.",
      "**Backup and restore** (Settings > Advanced): download your settings, layout and nicknames as a file and restore them later or on another computer. Pending changes are also saved the moment you leave the page.",
    ] },
    { h: 'Fixed', items: [
      "**Staff photos** now use the address Compass supplies for each person exactly as it is. It was being URL-encoded, which broke its signed link. People with no photo on Compass keep their initials.",
    ] },
    { h: 'Changed', items: [
      "The title bar gradient, glows and bold flair follow the palette's second and third accents. Button text on the accent colour now switches between white and dark to stay readable.",
    ] },
  ] },
  { v: '0.31.0', groups: [
    { h: 'Fixed', items: [
      "**Lesson plans, news and task descriptions showed raw HTML or \"Could not load the lesson plan\".** The 0.30.0 changelog page defined a helper with the same name as the one that formats them, so it replaced it. They format again.",
      "**Home page widgets appearing in their old positions, tiny and impossible to resize.** The grid placement used variables that the cursor glow also writes to; widgets are now placed with plain inline grid settings.",
      "**Liquid glass seam**: with a lot of refraction a hard line ran in from each corner at 45 degrees. The bend direction is now blended smoothly across that line.",
      "**Task cards**: a written feedback grade no longer stretches the grade chip (it shows *Feedback*, with the full text on hover and inside the card), and cards now open and close with a height animation.",
    ] },
    { h: 'Added', items: [
      "**Real term dates from Compass** (`GetAllTerms`): the week badge on the timetable and clock widgets now reads like *Term 4 · Week 5*, or *School holidays*. Widgets that were still on the old *week of the year* default are switched over once; you can change it back in their settings.",
      "**School holidays** widget: days to the next break (or until term starts again while you are in the holidays), with an option to count school days only and a list of the breaks after it.",
      "**Term progress** widget: week of the term, how much of the term is done, school days left, and a strip of the whole school year with a red line for today.",
      "**Card borders** (Settings > Appearance): thickness, line style, colour and strength for cards, widgets, windows and menus.",
      "**Press physics** (Settings > Motion): cards squash under the pointer and spring back (subtle, jelly, stretch or wobble), with a soft ring spreading from where you press. Strength is adjustable, and it is off when your system asks for reduced motion.",
      "**Class window** redesigned into separate blocks: a header with the lesson title, date, time and status in the subject's colour, cards for teacher, room and class, and the lesson plan in its own card.",
      "**Staff photos**: click one in the class window, or on the Classes page, to view it full screen and download it. Class cards on the Classes page now show the teacher's photo when Compass shares it.",
      "**Settings** now has a tab rail (Appearance, Layout and pages, Motion, Liquid glass, Timetable, Subjects, Advanced) and shows one group at a time. Arranging the Settings panels was dropped because the tabs replace it.",
      "**Show raw HTML**: a setting for news posts, task descriptions and lesson plans, plus a *Show source* button on each news post.",
    ] },
  ] },
  { v: '0.30.0', groups: [
    { h: 'Added', items: [
      "**What's new** page in the sidebar: this changelog, newest first, with search and expand/collapse. The release you are running is tagged *Installed*. Hide the page in Settings > sidebar pages if you don't want it.",
      "**What's new widget** (+ Add widget): the latest release (or up to five) on the home page, with a button to the full changelog.",
      '`DESIGN.md` in the project root: colours, type, spacing, radii, buttons and layout, as they are in the code.',
    ] },
  ] },
  { v: '0.29.0', groups: [
    { h: 'Added', items: [
      '**Grid home page**: every widget sits in its own cells on a 12-column grid, so nothing re-wraps when you move or resize one. Drag the handle and a dashed ghost shows where it will land; the other widgets slide out of the way and close up when you remove one.',
      '**Weather** widget (Open-Meteo, no account needed): current conditions, the next 6 hours and up to 7 days, in °C or °F, for a place you choose.',
      '**Clock & date** widget (optional seconds, time zone and week number), **To-do list**, **Notes** and **Quick links** (http and https only).',
    ] },
    { h: 'Changed', items: [
      'Home widgets have a fixed height and scroll inside themselves. The *Fill width* button is gone because the grid does not wrap. Saved layouts are converted automatically.',
      'The default layout has a clock beside the greeting.',
      'Weather requests go through a small background script that only talks to the two Open-Meteo hosts, so Firefox asks you to approve the new permissions.',
      'Below about 720 px wide the home page stacks into one column and dragging is switched off.',
    ] },
  ] },
  { v: '0.28.0', groups: [
    { h: 'Added', items: [
      '**Countdown** widget: pick an event, a date and an optional time. It shows days to go, or days ago once the date has passed, with optional school days only (skips weekends) and a live hours-and-minutes line.',
      '**Week number** on the timetable widget header: week of the year, or counted from a start date such as the first day of term.',
    ] },
  ] },
  { v: '0.27.0', groups: [
    { h: 'Added', items: [
      { t: '**Refraction controls** (Settings > Liquid glass > "More refraction controls"):', sub: [
        '*Edge depth*: how far in from the edge the bending reaches (8 to 120 px).',
        '*Bend distance*: how far the background shifts at the edge (20 to 300%).',
        '*Rim clarity*: how clearly the sharp background shows through the bent rim (0 to 100%).',
        '*Edge shine*: brightness of the lit rim (0 to 100%; 20% equals the previous fixed look).',
        'They stay locked until glass is on and refraction is above 0%.',
      ] },
      '**Soft scroll edges** (Settings > Pages): content fades out where it scrolls under the page header (and off the bottom) instead of being cut by a hard line. Only the ends that have more content fade, and the glass fades with it (done in the shader, with the same 26 px).',
      { t: '**Visual flair** (Settings > Pages: Off / Subtle / Bold), on Subtle by default:', sub: [
        'gradient page titles with an icon tile',
        'an accent bar in front of card headings',
        "a soft accent glow in each card's corner",
        'a glowing sliding highlight in the navigation and a small hover/active animation on its icons',
        '*Bold* adds brighter glows, an animated accent line under the page header and a pop animation on the active nav icon',
      ] },
      '**Welcome widget**: a greeting by name ("Good afternoon, Alex", from your own user details; works without a name), the date, and chips for **Now**, **Next** (with a countdown) and **Lessons left**. It skips cancelled lessons and refreshes every 30 s. It is the first widget in the default layout; existing layouts are unchanged (add it from + Add widget).',
      '`HANDOFF.md` in the project root: architecture, conventions and testing notes for starting a fresh chat cheaply.',
    ] },
  ] },
  { v: '0.26.1', groups: [
    { h: 'Fixed', items: [
      'Liquid-glass layers separating from the cards when you over-scroll / bounce at the top or bottom. The bounce moves content on the compositor with no event, so the glass canvas could not follow. The scroll area now uses `overscroll-behavior: none`.',
    ] },
  ] },
  { v: '0.26.0', groups: [
    { h: 'Added', items: [
      '**Interface layout** (Settings > Pages): *Classic* (sidebar) or *Studio* (floating pill navigation along the top, roomier centred content, dense grid packing, rounder cards, icons-only nav on narrow windows, space kept for the "Show original" button).',
    ] },
    { h: 'Changed (fluid layout, both layouts)', items: [
      'One shared set of layout tokens for every page: `--col` (fluid column width) and `--gap` (fluid spacing) replace the per-page magic numbers (240, 340, 420, 480, 520 px).',
      'Lists and page grids use `auto-fit` so columns stretch to fill the row, and cards in a row line up. Tasks and news keep their own heights because they expand in place.',
      'Pages reflow by the width of the content area (container queries), not the window. Home widgets reflow smoothly: small ones pair up, then stack.',
      'Card padding and the content area padding follow the same fluid rhythm.',
      'Hover **grow** and **lift** are sized per card, so a card grows by about 7 px whatever its size (a tiny card is capped at 2.5%); lift goes from 4 px on small cards to 1.5 px on huge ones.',
    ] },
  ] },
  { v: '0.25.0', groups: [
    { h: 'Added', items: [
      "**User lookup by ID** on the Staff page (for accounts that can't use Compass's search bar), using `POST /Services/User.svc/GetUserDetailsBlobByUserId` as documented in github.com/heheleo/compass-education. Shows photo, name, user ID, code, year level, form group, house and email. Birthday, age, gender and internal person ID are deliberately not shown.",
      'ⓘ button on every staff row for the same details inline.',
      "Staff photos fetched through that endpoint as each person scrolls into view (three at a time). The signed link also feeds the lesson window and news. If Compass refuses (this account gets HTTP 500), it stops after four failures and the page says why.",
    ] },
    { h: 'Changed', items: [
      'Glass redrawn as **one page-sized WebGL canvas behind the interface** instead of one canvas per panel. There is nothing to copy per panel, which removes the scroll lag. Windows and menus keep frosted CSS glass without refraction because they float above page content.',
    ] },
    { h: 'Fixed', items: [
      "The background re-blur ran with the previous frame's clip still enabled, which turned the glass black.",
    ] },
  ] },
  { v: '0.24.2', groups: [
    { h: 'Changed', items: [
      'Faster glass: cached parameters, no DOM query on scroll, no frame throttle, large panels rendered at a lower resolution (about 420k pixels) and stretched, and lower resolution only while scrolling.',
      'Much softer rim light (about a third as bright); the white glow at the edges was too noticeable.',
    ] },
  ] },
  { v: '0.24.1', groups: [
    { h: 'Fixed', items: [
      `Glass never drawing ("The operation is insecure"): drawing the background image onto the scene canvas tainted it, and a tainted canvas can't be uploaded to WebGL. The image is now decoded from its stored bytes (Blob to ImageBitmap) and probed before use. "Check refraction" tests your real image too.`,
    ] },
  ] },
  { v: '0.24.0', groups: [
    { h: 'Changed / Added', items: [
      'Refraction hardened: one shared GL canvas that only grows, vertex attribute location pinned for every program, a one-time check that the shader really drew, WebGL context-loss handling, and automatic fallback to plain frosted glass with the reason recorded.',
      'CSS glass stays visible until the first panel has really been drawn (`data-refract-live`), so panels can never go transparent.',
      '**Check refraction** button (Settings > Liquid glass) reporting the WebGL version, shader/blur/draw results and any earlier problem.',
    ] },
  ] },
  { v: '0.23.0', groups: [
    { h: 'Changed', items: [
      '**3D tilt** is size-aware (big cards tilt proportionally less, with longer perspective), works on home widgets (not while customising or dragging), measures the card once per hover (no feedback jitter), and no longer scales (which softened text).',
      'Glass rim shows the sharp bent background over a frosted middle, so refraction stays visible at heavy blur; the glass scene lines up with the CSS background layer.',
      '**Learning tasks** load every page automatically, so the subject dropdown and grade averages cover everything.',
    ] },
    { h: 'Added', items: [
      '**Attendance day view** shows the subject you actually had in each period (with room, teacher, class code and cancelled flag), taken from your timetable.',
      '**Photo store**: signed photo links from lessons and news are remembered (memory + storage, expiry aware, Compass paths only) and used on the staff page and lesson window.',
    ] },
  ] },
  { v: '0.22.0', groups: [
    { h: 'Changed', items: [
      'Glass simplified to **four controls**: blur radius, colour overlay (colour + strength), refraction strength, chromatic aberration. The separate refraction toggle, intensity levels, saturation, shadow, rim, sheen, light direction, fringing and accent palette were removed.',
      'Blur now runs inside WebGL (shrink, then a separable Gaussian) instead of canvas filters, which some browsers ignore.',
      'The old Card opacity / Card frosted blur sliders became part of glass (with settings migration).',
      'Card hover applies to every card except home widgets.',
    ] },
  ] },
  { v: '0.21.0', groups: [
    { h: 'Added', items: [
      'Settings: **Pages**, **Motion & effects** and a customisable **Liquid glass** section.',
      '**Motion engine**: speed, feel (iOS, spring, bouncy, smooth, snappy, linear; the springs are real overshooting `linear()` curves), page entrance (fade/rise/scale/blur/slide), stagger, card hover (lift/grow/3D tilt), button press/fill, click ripple, sliding sidebar highlight, window open animation, smooth scrolling, floating glow shapes, parallax background, customisable cursor glow.',
      '**Real refraction** (experimental): WebGL shader with bent edges, chromatic aberration, Fresnel and specular light, based on the technique in ybouane/liquidglass (credited).',
      '**Arrange** button on Attendance, Settings, Classes, Locations and task groups: drag panels into your own order (saved per page, with Reset order).',
      '**Tasks**: filter by subject and a "Grades by subject" card (average, count, range, latest; letter grades counted but not averaged).',
      'News layout option (list or grid) and list columns (auto/1/2/3).',
      'Shared reorder engine (`arrange.js`), now also used by the home widgets.',
    ] },
    { h: 'Changed', items: [
      'Effect toggles moved out of Liquid glass so motion works with or without it (older settings migrate).',
      'News feed back to a single column by default.',
    ] },
  ] },
  { v: '0.20.0', groups: [
    { h: 'Added', items: [
      'Optional **Liquid glass** appearance based on the Liquid Glass Framework (MIT; notice shipped): translucent blurred cards, light/dark glass, intensities, accent palette, cursor glow, hover lift, button fill, page fade-in, parallax and floating glow shapes.',
    ] },
    { h: 'Fixed', items: [
      'Cursor glow read nothing because `event.target` is cleared after dispatch inside a shadow root.',
    ] },
  ] },
  { v: '0.19.0', groups: [
    { h: 'Added / Changed', items: [
      'Pages use the full width (no more 760/880 px caps); lists flow into several columns; Settings is two columns; Attendance shows the day beside the summary.',
      'Home widgets in a row share a height; new default layout; **Fill width** button (stretches each row to 12 columns).',
      'Sidebar icons and a collapsible icons-only sidebar.',
    ] },
  ] },
  { v: '0.18.0', groups: [
    { h: 'Added', items: [
      '**Attendance** page and widget: green/red day timeline by period, term summary, half-day (AM/PM) year calendar, per-class figures.',
      'News widget items expand in place to the full post.',
    ] },
    { h: 'Changed / Fixed', items: [
      'Home widget dragging rebuilt on pointer events with smooth reflow of the other widgets (FLIP) and edge auto-scroll.',
      'Scale slider applies on release (it fought itself while dragging); card opacity no longer affects the main content area.',
      'Widget resize crashed because a local variable shadowed `settings`.',
    ] },
  ] },
  { v: '0.17.0', groups: [
    { h: 'Added', items: [
      '**Settings page**: theme, accent, font size, UI scale, corner radius, spacing, background image (with blur and darkening), card transparency/blur, timetable options (fit or fixed size per hour, hours shown, 12/24-hour, cancelled lessons grey/hide/normal, colour strength, break labels, hour lines, current-time line, fields per lesson), sidebar page hiding, subject nicknames/colours/hide, diagnostics, reset.',
      '**Time-proportional timetable**: each lesson sits at its real time and height, breaks show as labelled gaps, overlaps sit side by side, and the day fits the available height.',
      'Cancelled lessons greyed out and struck through.',
    ] },
    { h: 'Fixed', items: ['Toggling the custom view wiped the theme variables.'] },
  ] },
  { v: '0.16.0', groups: [
    { h: 'Changed', items: [
      'Lesson details moved from a side drawer to a **floating window**: movable, resizable from any edge/corner, remembered position, Esc to close, lesson plan expanded by default, lesson list on the left.',
      'Lesson plans tab removed.',
      'Staff photos load only when a row scrolls into view; the lesson window falls back to the staff list for photos.',
    ] },
  ] },
  { v: '0.15.0', groups: [
    { h: 'Added', items: [
      '**Task files**: download links on submissions and a "Submit work" box (choose file, two-click confirm, upload, create submission) using Compass\'s three file endpoints.',
    ] },
  ] },
  { v: '0.14.0', groups: [{ h: 'Added', items: ['Staff photos on the Staff page.'] }] },
  { v: '0.1.0 to 0.13.0', label: 'v0.1.0 to v0.13.0', groups: [
    { h: 'Foundation (summarised)', items: [
      "Firefox MV3 content-script extension that replaces the Compass UI with a full-page layout built from Compass's internal WCF/REST services (user id from `Compass.organisationUserId`), with a toggle button and SPA re-mounting.",
      'Timetable rebuilt from `GetCalendarEventsByUser`; right-click customisation of subject nicknames/colours and teacher nicknames.',
      'News feed (read/save, reactions, tags) with paging.',
      'Home widget grid (up next, news, timetable, tasks due) with drag, resize and persisted layout.',
      'Pages for staff, learning tasks, locations, classes and lesson plans, plus the lesson drawer with previous/next and an in-app lesson plan reader.',
      'Caching for every endpoint.',
    ] },
  ] },
];

const CHANGELOG_LIMITS = [
  "**Events and clubs:** upcoming events and clubs had no data when this was written (end of the school year), so those two tabs are built from the shape of the past-events reply and the usual field names. If something looks wrong or missing, the Details block in a club's window lists what came back.",
  "**Glass on small surfaces:** the blur on lessons, rows and window blocks is clearest with refraction on. With plain frosted glass the blur inside an already frosted card is subtle, so they mainly gain the see-through tint and a lit edge.",
  "**Extra Compass addresses** use an optional Firefox permission and a content script registered for that one site. This was tested against a simulated browser only, so try it with a real address before relying on it.",
  "**Not seen in a real browser:** the home grid (0.29.0 to 0.31.0: the placement fix is untested in Firefox itself), the Colours tab, generated palettes on a real wallpaper, the new tasks layout and window, the custom widget, the press physics, the new class window, the Settings tabs, the weather request path and its permission prompt, the look of the new widgets and of this page, Studio layout proportions, the look of flair and soft edges, and scroll feel with glass on. These were checked structurally in a simulated browser and (for the shader) on software WebGL.",
  "**Staff photos and user lookup** depend on Compass sharing other people's details; this account gets HTTP 500, so photos only appear for your own teachers and news authors.",
  '**Grade averages** only cover numeric results (percent, or mark out of a maximum); letter and word grades are counted but not averaged.',
  "**Attendance status colours** are inferred from Compass's wording and flags; hover shows the real wording.",
  '**Cancelled lessons** are detected from Compass\'s running status or "cancelled" in the text (Settings > Diagnostics lists what has been seen).',
  '**Refraction** is heavier than frosted glass; set refraction to 0% to use plain frosted glass. Windows and menus never refract.',
  '**Weather** comes from Open-Meteo and is only as precise as the place you type; the forecast is cached for 10 minutes.',
  'The sandbox this was built in was reset twice, which lost earlier automated test suites; later releases were verified with smaller fresh sets.',
];

// ---------- rendering helpers ----------
const changelogUi = { q: '', open: null };           // survives re-renders (search text, which releases are expanded)

const extVersion = () => { try { return browser.runtime.getManifest().version; } catch { return ''; } };

// **bold**, *italic*, `code` -> DOM nodes (never innerHTML)
function inlineMarkup(str) {
  const out = [];
  for (const part of String(str).split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g)) {
    if (!part) continue;
    if (part.startsWith('**') && part.length > 4) out.push(el('strong', '', part.slice(2, -2)));
    else if (part.startsWith('`') && part.length > 2) out.push(el('code', '', part.slice(1, -1)));
    else if (part.startsWith('*') && part.length > 2) out.push(el('em', '', part.slice(1, -1)));
    else out.push(part);
  }
  return out;
}

const clItem = it => (typeof it === 'string' ? { t: it, sub: [] } : { t: it.t, sub: it.sub ?? [] });
const clPlain = s => String(s).replace(/[*`]/g, '').toLowerCase();
const clItemText = it => { const i = clItem(it); return clPlain([i.t, ...i.sub].join(' ')); };
const clTone = h => ({ added: 'ok', changed: 'off', fixed: 'warn' }[String(h).trim().split(/[\s/(]/)[0].toLowerCase()] ?? 'none');
const clCount = rel => rel.groups.reduce((n, g) => n + g.items.length, 0);

// groups of a release that match the search text (everything when the version itself matches)
function clFilterGroups(rel, q) {
  if (!q || clPlain(`${rel.v} ${rel.label ?? ''}`).includes(q)) return rel.groups;
  return rel.groups
    .map(g => ({ h: g.h, items: g.items.filter(it => clItemText(it).includes(q) || clPlain(g.h).includes(q)) }))
    .filter(g => g.items.length);
}

function clGroupsNode(groups, withSub = true) {
  const wrap = el('div', 'cl-groups');
  for (const g of groups) {
    const box = el('div', `cl-group tone-${clTone(g.h)}`);
    box.append(el('h4', 'group-label cl-gh', g.h));
    const ul = el('ul', 'cl-items');
    for (const raw of g.items) {
      const it = clItem(raw), li = el('li');
      li.append(...inlineMarkup(it.t));
      if (withSub && it.sub.length) {
        const sub = el('ul', 'cl-sub');
        for (const s of it.sub) { const sl = el('li'); sl.append(...inlineMarkup(s)); sub.append(sl); }
        li.append(sub);
      }
      ul.append(li);
    }
    box.append(ul);
    wrap.append(box);
  }
  return wrap;
}

function clBadges(rel, idx, installed) {
  const tags = [];
  if (idx === 0) tags.push('Latest');
  if (installed && rel.v === installed) tags.push('Installed');
  return tags.map(t => {
    const chip = el('span', 'chip', t);
    chip.style.setProperty('--chip', t === 'Installed' ? 'var(--accent)' : '#2e9e5b');
    return chip;
  });
}

// ---------- the page ----------
function renderChangelog(container) {
  const installed = extVersion();
  if (!changelogUi.open) changelogUi.open = new Set(CHANGELOG.slice(0, 2).map(r => r.v));

  const page = el('div', 'cl-page');
  const search = el('input');
  search.type = 'text'; search.placeholder = 'Search the changelog…'; search.setAttribute('aria-label', 'Search the changelog'); search.value = changelogUi.q;
  stopKeys(search);
  const expand = el('button', 'btn small', 'Expand all');
  const collapse = el('button', 'btn small', 'Collapse all');
  const bar = el('div', 'staff-bar');
  bar.append(search, expand, collapse);
  const note = el('p', 'status');
  const list = el('div', 'cl-list');
  page.append(bar, note, list);
  container.append(page);

  const draw = () => {
    const q = clPlain(changelogUi.q.trim());
    const cards = [];
    CHANGELOG.forEach((rel, idx) => {
      const groups = clFilterGroups(rel, q);
      if (!groups.length) return;
      const open = q ? true : changelogUi.open.has(rel.v);
      const card = el('article', `card cl-release${open ? ' open' : ''}`);
      const head = el('button', 'cl-head');
      head.type = 'button'; head.setAttribute('aria-expanded', String(open));
      const count = groups.reduce((n, g) => n + g.items.length, 0);
      head.append(
        el('span', 'cl-ver', rel.label ?? `v${rel.v}`),
        ...clBadges(rel, idx, installed),
        el('span', 'cl-spacer'),
        el('span', 'cl-count', `${count} change${count === 1 ? '' : 's'}`),
        (() => { const c = el('span', 'cl-chev'); c.append(iconNode(open ? 'down' : 'right')); return c; })(),
      );
      head.onclick = () => {
        if (changelogUi.open.has(rel.v)) changelogUi.open.delete(rel.v); else changelogUi.open.add(rel.v);
        draw();
      };
      card.append(head);
      if (open) card.append(clGroupsNode(groups));
      cards.push(card);
    });
    if (!q) {
      const lim = el('article', 'card cl-release open');
      lim.append(el('h3', 'card-title', 'Known limitations'));
      const ul = el('ul', 'cl-items');
      for (const s of CHANGELOG_LIMITS) { const li = el('li'); li.append(...inlineMarkup(s)); ul.append(li); }
      lim.append(ul);
      cards.push(lim);
    }
    list.replaceChildren(...cards);
    note.textContent = q
      ? (cards.length ? `${cards.length} release${cards.length === 1 ? '' : 's'} match.` : `Nothing in the changelog matches "${changelogUi.q.trim()}".`)
      : `${CHANGELOG.length} releases, newest first.${installed ? ` You are running v${installed}.` : ''}`;
  };

  search.addEventListener('input', () => { changelogUi.q = search.value; draw(); });
  expand.onclick = () => { changelogUi.open = new Set(CHANGELOG.map(r => r.v)); draw(); };
  collapse.onclick = () => { changelogUi.open = new Set(); draw(); };
  draw();
  return () => {};
}

// ---------- the optional home widget ----------
Object.assign(WIDGETS, {
  changelog: {
    label: "What's new", w: 4, minW: 3, h: 10, minH: 4,
    defaults: { releases: 1, maxItems: 8 },
    fields: [
      { key: 'releases', label: 'Releases to show', type: 'number', min: 1, max: 5 },
      { key: 'maxItems', label: 'Changes per release', type: 'number', min: 3, max: 30 },
    ],
    render(body, cfg, ctx) {
      const n = clamp(Math.round(Number(cfg.releases)) || 1, 1, 5);
      const max = clamp(Math.round(Number(cfg.maxItems)) || 8, 3, 30);
      const installed = extVersion();
      const open = el('button', 'btn small', 'Full changelog');
      open.onclick = () => ctx.show?.('changelog');
      ctx.actions.append(open);

      const box = el('div', 'cl-widget');
      CHANGELOG.slice(0, n).forEach((rel, idx) => {
        const sec = el('section', 'cl-w-rel');
        const head = el('div', 'cl-w-head');
        head.append(el('span', 'cl-ver', rel.label ?? `v${rel.v}`), ...clBadges(rel, idx, installed));
        let left = max, hidden = 0;
        const groups = [];
        for (const g of rel.groups) {
          const take = g.items.slice(0, Math.max(0, left));
          left -= take.length; hidden += g.items.length - take.length;
          if (take.length) groups.push({ h: g.h, items: take });
        }
        sec.append(head, clGroupsNode(groups, false));
        if (hidden) sec.append(el('p', 'status', `+ ${hidden} more in the full changelog`));
        box.append(sec);
      });
      body.append(box);
      return () => {};
    },
  },
});
