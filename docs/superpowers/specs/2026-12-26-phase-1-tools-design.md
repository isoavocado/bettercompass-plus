# Phase 1: Tools page design

**Status:** Draft for approval. No code written.
**Date:** 26 December 2026
**Base version:** Complus 0.58.0
**Target:** Next feature release (proposed 0.59.0)

## 1. Intent

Years 7-12 students need small utilities during class and homework. They often
open another tab for a calculator, unit converter, formula list, referencing
guide or study timer. This phase adds one **Tools** page inside Complus with eight
tabs:

1. Calculator
2. Unit converter
3. Formula sheets
4. Citation generator
5. Circuits (Ohm's law, power and resistors)
6. Whiteboard
7. Graph plotter
8. Focus timer

The page is for one student and later for friends and other students. It has no
accounts, no new network requests, no new permissions and no new libraries.

## 2. Goals

- Work offline inside the Complus page, with no Compass API requests.
- Be useful for Australian Years 7-12, without depending on a single state.
- Follow the existing Complus look, themes, density, glass and motion settings.
- Keep personal data small, on the device, and inside backups.
- Be quick to reach from the sidebar, global search and command palette.
- Use plain English and Australian spelling.
- Cover common subject needs beyond maths: science and subject formula sheets,
  simple circuit calculations, a quick graph plotter and a whiteboard for
  working drawings.
- Add no new dependency and no third-party notice.

## 3. Non-goals for Phase 1

- No standalone Tools page outside the Compass site. The page opens inside the
  Complus shell on a Compass page, like every other page. It still works with no
  network requests of its own and in Demo mode.
- No full graphing calculator. The Graph tab plots one function of x with an
  auto or fixed y range. No algebra solver, matrices, calculus, tables of
  values, roots, intersections or regression.
- No replacement for a school-approved exam calculator.
- No circuit diagrams, simulation or component libraries. Circuits has only an
  Ohm's law and power solver and a series/parallel resistance calculator.
- No saved whiteboards, multiple boards or cloud sync. The board is a quick
  scratch space; Download PNG saves a copy. It is not stored or backed up in v1.
- No currency conversion (it needs live rates).
- No citation lookup by URL, DOI or title. Students type or paste the details.
- No bibliography manager, Word file export or "cite this page" button.
- No editing built-in formulas and no TeX formula editor.
- No task linking in the focus timer. That belongs with the Phase 2 revision
  planner.
- No site blocking or study statistics.
- No state exam formula sheets or state-specific senior syllabus presets.

## 4. Constraints

- **One global scope:** every `content/*.js` file shares one scope. New names
  must not collide, and `python3 dupcheck.py` must print `none`.
- **CSS source:** styles go in `styles/tools.css` and
  `styles/manifest.json`. Build `content/timetable.css` with
  `npm run build:css`; never edit it by hand.
- **Safety:** insert all user text with `textContent`, never `innerHTML`.
  Built-in formula and citation markup is built with DOM nodes or trusted static
  strings. Never use `eval` or `new Function` for calculator input.
- **Permissions:** none new. `manifest.json` gains only content-script entries.
  The AMO data collection declaration does not change.
- **Privacy:** all tool data stays in `storage.local`. No analytics, no outside
  requests. Opening a link in a new tab is the only outside action, and v1 has no
  such links.
- **Backups:** personal tool data must survive export and import. Old backups
  without tool data must still import.
- **Existing pages:** Tools must be hideable, searchable, reorderable, pinnable
  and safe in Demo mode, like the other pages.
- **Browser support:** Firefox and Chrome, narrow screens, keyboard only, screen
  readers, reduced motion.

## 5. Approaches considered

### 5.1 Page shape

| Option | What the student sees | Trade-off |
|---|---|---|
| **A. One Tools page with eight tabs (chosen)** | One sidebar item. A tab strip switches tool. Last tab is remembered. | Keeps the sidebar short. Needs one internal tab state and a little more CSS. |
| B. Five new sidebar pages | Calculator, Converter, Formulas, Cite and Focus each as a page. | Clutters the sidebar for staff and for students who only use one page. Needs five route and hide entries. |
| C. Card grid on Tools page | Cards open each tool in a floating window. | Windows get in the way on small screens and make keyboard use harder. |

**Pick A.** One page, one sidebar entry, one hide switch. Tabs keep each tool
full-width, and search or the command palette can open a named tab directly.

### 5.2 Formula rendering

| Option | Trade-off |
|---|---|
| Bundle KaTeX (MIT) | Good TeX support, but adds about 1 MB with fonts, adds a third-party notice, and its distributed build is minified. That can trigger AMO source submission. |
| **Built-in DOM/CSS formulas (chosen)** | Small, fast, offline, accessible and copyable. Fractions, powers, roots, Greek letters and subscripts use a small set of CSS classes. Built-in formulas are enough for Years 7-12. |

**Pick built-in DOM/CSS.** No library. Add KaTeX later only if students ask to
write many of their own TeX formulas.

### 5.3 Citation coverage and state dependence

Schools vary within and between states. Australian schools commonly use **APA
7th edition** or a **Harvard author-date** style. State senior certificates also
use different exam formula sheets. So the design does not depend on a state:

- Citations support **APA 7** and one clearly labelled **Harvard
  (author-date)** style. The page tells students to check their school guide and
  lets them edit a copied entry. State or school presets can be added later.
- Formula sheets are **study references**, not official exam sheets. They cover
  common Australian Curriculum Years 7-10 content and common senior Maths,
  Physics and Chemistry formulas. Each sheet says it may differ from the
  student's state sheet.

No state answer is needed for Phase 1.

### 5.4 Calculator engine

| Option | Trade-off |
|---|---|
| Third-party math library | More features than needed, another dependency and review surface. |
| **Small own parser (chosen)** | About a few hundred lines. Full control of errors, rounding, angle mode and tests. Needs careful unit tests. |

**Pick the own parser.** Use a tokenizer and recursive-descent parser. Never
evaluate with `eval` or `new Function`.

## 6. Shared Tools page

### 6.1 Place in the shell

- Add view id `tools`, label **Tools**, icon key `tools`.
- Add `tools` to `NAV_VIEW_ORDER` in `content/settings.js`, after `tasks`.
  New installs show it there. Existing saved orders get it appended by the
  existing sanitiser, and students can move or hide it.
- It is hideable in Settings > Layout and pages like any other page. As with
  other pages, hiding it from the sidebar keeps it in search and the command
  palette, marked "Hidden page". The search page filter (Tools off) removes
  the Tools page and its tool entries from search.
- Works in Demo mode: it calls no Compass service, so no demo fixture is needed.
  It still shows the normal signed-out notice slot when Compass is signed out;
  the tools themselves remain usable.

### 6.2 Layout

```
Tools
[ Calculator ] [ Convert ] [ Formulas ] [ Cite ] [ Circuits ] [ Board ] [ Graph ] [ Focus ]
+-----------------------------------+-----------------------------+
|  12 × (3 + 4)                     | History                     |
|  = 84                             | 7 × 8 = 56                  |
|  [ ( ] [ ) ] [ ^ ] [ C ] [ ⌫ ]    | 2.5 + 1 = 3.5               |
|  [ 7 ] [ 8 ] [ 9 ] [ ÷ ]          | Clear                       |
|  ...                              |                             |
+-----------------------------------+-----------------------------+
```

- Use existing tokens: `.card`, `.btn`, `.btn.primary`, inputs, chips, muted
  text, `--gap`, `--radius`, `--fs`, themes and glass surfaces.
- One page head, then an accessible tab strip
  (`role="tablist"`, `role="tab"`, `role="tabpanel"`, arrow keys, Home/End).
  On narrow screens the strip scrolls sideways rather than wrapping.
- Remember the last opened tab in tool storage. Opening a specific tool from
  search or the palette switches to that tab.
- Wide layout: two columns where useful (calculator, converter, cite, formulas,
  circuits, graph). The whiteboard is full width.
  Under about 900px of content width, stack to one column. Buttons and keypad
  keep a minimum 40px touch target.
- Each tab has a short one-line hint. Empty states say what to do next.
- Page entrance uses the existing page motion. Timer digits and live results do
  not animate. Reduced motion is respected.
- Style file: `styles/tools.css`, added near the end of
  `styles/manifest.json` before `spacing.css`/`qol.css` overrides.

### 6.3 Search, palette and tools registry

Define one registry in `content/tools.js`:

```
TOOLS = [
  { id: 'calc',     label: 'Calculator',        icon: 'tools',   keywords: '...' },
  { id: 'convert',  label: 'Unit converter',    icon: 'swap',    keywords: '...' },
  { id: 'formulas', label: 'Formula sheets',    icon: 'book',    keywords: '...' },
  { id: 'cite',     label: 'Citation generator',icon: 'notes',   keywords: '...' },
  { id: 'circuits', label: 'Circuits',          icon: 'bolt',    keywords: '...' },
  { id: 'board',    label: 'Whiteboard',        icon: 'board',   keywords: '...' },
  { id: 'graph',    label: 'Graph plotter',     icon: 'graph',   keywords: '...' },
  { id: 'timer',    label: 'Focus timer',       icon: 'timer',   keywords: '...' }
]
```

- Global search adds static **Tools** entries for each tool when `tools` is not
  in `settings.search.pagesOff`. Search matches label and keywords, so
  "calculator", "pomodoro", "unit", "referencing", "formula", "ohm", "circuit",
  "whiteboard" and "graph" find the right tab. Choosing an entry opens Tools on
  that tab.
- The page entry for Tools also matches tool keywords, so typing "calculator"
  finds the page even through the Pages group.
- Command palette adds one command per tool (for example **Open calculator**)
  under a Tools group. Commands follow the existing "commands" search switch.
- Sidebar hiding follows the existing rule for every page: the page and tool
  entries stay searchable and in the palette, marked "Hidden page". Only
  `settings.search.pagesOff` (the search page filter) hides the Tools entries.
- No new search filter switch.

## 7. Calculator

### 7.1 What it does

A scientific calculator for homework and study.

**Display**
- Expression line (what was typed) and result line (live preview or final
  result). Large, tabular numbers, selectable and copyable.
- A small visible **DEG / RAD** indicator toggles the angle mode. Default is
  DEG. The choice persists.
- Error text replaces the result line. Examples: "Cannot divide by zero",
  "Not a real number", "Check the expression".

**Keys**
- Digits, decimal point, `+`, `−`, `×`, `÷`, parentheses, backspace, clear all.
- Power `^`, square `x²`, square root `√`, reciprocal `1/x`, percent `%`,
  factorial `n!`, `×10ˣ`.
- `π` and `e`.
- `sin`, `cos`, `tan`, with a **2nd** toggle for `sin⁻¹`, `cos⁻¹`, `tan⁻¹`.
- `log` (base 10) and `ln`, plus `10ˣ` (may live behind 2nd).
- `Ans` inserts the last result. A history list on the right (last 20) lets the
  student reuse an expression or result and clear the list. History persists.
- Copy result button with a short "Copied" status.

**Parser rules**
- Tokenizer and recursive-descent parser. No `eval`.
- Precedence: parentheses, functions, postfix (`!`, `%`), power (right
  associative), unary minus, then `× ÷`, then `+ −`.
- Implicit multiplication: `2π`, `3(4+5)`, `2sin(30)`, `(1+2)(3+4)`.
- `%` is postfix divide by 100 (so `200 × 10% = 20`). It does not do contextual
  "add 10%" behaviour.
- Factorial accepts integers 0 to 170 only. Larger values give "Too large".
- Trig functions use the angle mode. Inverse trig returns degrees or radians to
  match it. `tan(90°)` gives "Undefined", not a huge number.
- Domain checks: square root of a negative number, `ln`/`log` of zero or a
  negative number, `asin`/`acos` outside −1 to 1 and division by zero show clear
  errors.
- Scientific notation: number followed by `e` and an optional sign plus digits
  (for example `1.2e-3`) is one number. A lone `e` is Euler's number.
- Result format: up to 12 significant digits, rounding noise removed so
  `0.1 + 0.2` shows `0.3`, `-0` shows `0`, very large or small values use
  scientific notation. Store full precision for `Ans` and history.
- Errors never throw out of the panel or log to the console.

**Keyboard**
- When the calculator tab is active and focus is inside it, digits, `+ - * / ^`,
  parentheses, `.`, Enter/`=`, Backspace, Escape (clear) and `p` (π) work.
  Do not capture keys while focus is in another input, select or dialog.
- Every button has an accessible name. The result line uses a polite live region
  that is updated on evaluation, not on every key press. Focus rings use the
  existing accent style.

### 7.2 Not included

Graphing, symbolic algebra, fractions mode, complex numbers, matrices, unit
conversion inside the calculator, and programming.

## 8. Unit converter

### 8.1 What it does

- A **category** picker, **From** and **To** unit pickers, two value boxes and a
  **Swap** button.
- Typing in either box updates the other live. Last category and units persist.
- Show the conversion equation in one plain line (for example
  `1 km = 0.6214 mi`). A copy button copies the result.
- Allow decimals and scientific notation. Invalid input keeps the last valid
  result and shows a quiet hint, not an alert.
- Result: up to 10 significant digits, trailing zeros removed, no floating point
  noise. Use scientific notation outside a readable range.
- Precise factors live in one data table and are checked by unit tests.

### 8.2 Categories and units

| Category | Units |
|---|---|
| Length | mm, cm, m, km, inch, foot, yard, mile, nautical mile |
| Mass | mg, g, kg, tonne, ounce, pound, stone |
| Area | mm², cm², m², hectare, km², in², ft², yd², acre, mile² |
| Volume and capacity | mL, L, cm³, m³ (includes L), teaspoon 5 mL, tablespoon 20 mL, cup 250 mL, US fl oz, US pint, US gallon, imperial gallon |
| Temperature | °C, °F, K (affine formulas, not scale factors) |
| Speed | m/s, km/h, mph, knot |
| Time | ms, s, min, h, day, week, year (365.25 days, labelled) |
| Angle | degree, radian, gradian |
| Energy | J, kJ, cal, kcal, Wh, kWh, eV |
| Power | W, kW, MW, hp (mechanical, labelled) |
| Pressure | Pa, kPa, MPa, bar, atm, mmHg, psi |
| Data | bit, byte, kB, MB, GB, TB (decimal, 1000-based) and KiB, MiB, GiB (binary, 1024-based) |

- Australian metric units come first. American and imperial units are labelled
  where the same name means a different amount (tablespoon, cup, pint, gallon).
- No currency category.

## 9. Formula sheets

### 9.1 What it does

- Left side: sheet list and a search box. Right side: formula cards.
- Sheets:
  1. **Years 7-10 Mathematics** — measurement, Pythagoras, trigonometry, index
     laws, algebra, linear graphs, percentages and interest, probability,
     statistics.
  2. **Years 11-12 Mathematics** — functions, quadratics, sequences,
     differentiation, integration, exponentials and logarithms, trigonometric
     functions and identities, vectors, complex numbers, matrices, probability
     and statistics.
  3. **Years 7-10 Science** — density, speed, forces, weight, magnification,
     efficiency and period.
  4. **Biology** — actual size, surface area to volume ratio, mitotic index,
     photosynthesis, aerobic respiration and Hardy-Weinberg.
  5. **Physics** — kinematics and equations of motion, dynamics, energy and
     power, momentum, pressure, electricity, waves, thermal physics and Hooke's
     law.
  6. **Chemistry** — amount of substance, particles, concentration, gas laws,
     acids and pH, percentage composition, Hess's law, reaction rates,
     equilibrium and thermochemistry.
  7. **Electrical** — Ohm's law, power, charge, energy, cost of electricity,
     series and parallel resistors and the voltage divider.
  8. **Business & Economics** — percentage change, profit, break-even, markup,
     simple and compound interest, elasticity, GDP and real GDP per capita.
  9. **Health & PE** — heart rate and target heart rate, BMI, estimated one-rep
     max, energy from food and cardiac output.
- Each formula card shows: name, the formula, what the symbols mean (with units),
  and sometimes a one-line note or common trap.
- A label at the top of every sheet says: **"Study reference. Your school or
  state exam sheet may differ."**
- Search filters formulas by name and symbol across the current sheet, or across
  all sheets.
- Copy formula copies a plain-text version (for example `v = s / t`). Notes stay
  separate and are not copied.
- Each formula can have a personal note (plain text, max 300 characters).
  Notes persist and go in backups. Students can also keep one free-form "My
  notes" box per sheet.
- Built-in formulas are read-only. Content is written fresh from standard
  mathematical and scientific facts; do not copy a state exam sheet.
- Render with DOM helpers: `.tf-frac` (numerator over denominator), `.tf-sup`,
  `.tf-sub`, `.tf-sqrt` and italic variable names. Keep DOM order readable to
  screen readers (say the formula in a natural spoken order in the accessible
  description or the "what it means" text).

## 10. Citation generator

### 10.1 What it does

A form on the left and a live preview on the right. The student picks a source
type, picks APA 7 or Harvard (author-date), fills the fields, then copies the
reference or the in-text citation.

- Style switch: **APA 7** and **Harvard (author-date)**. Default APA 7; the
  choice persists.
- Under the style switch, a one-line note: **"Schools use different Harvard
  guides. Check your school's guide and edit the entry after pasting."**
- Preview shows the full reference entry and the in-text form.
- **Copy reference** copies rich text (HTML with italics) and plain text, so
  pasting into Word or Google Docs keeps italics. If rich copy fails, plain text
  still copies.
- **Copy in-text** copies the parenthetical form. A small note shows the
  narrative form too (for example Smith (2024) argues ...).
- **Edit** turns the reference preview into an editable plain-text box. Copy then
  copies the edited text. A **Reset** button goes back to the generated entry.
- **Save citation** is an explicit button. It is enabled only when the preview
  has a complete entry. Copy never saves a draft. Saving adds the source to the
  top of the saved list and drops the oldest item past 20. When a saved source
  is loaded into the form, **Save changes** updates that item in place instead
  of making a copy; **Clear form** starts a new unsaved source. Drafts are not
  saved automatically.
- Saved citations list the last 20 sources; each row can be copied in the
  current style, loaded back into the form, or deleted. Saved items store the
  source fields, not just the formatted text, so opening one in the other style
  regenerates it.

### 10.2 Source types and fields

| Type | Fields |
|---|---|
| Book | Authors (person or organisation), year, title, edition (optional), publisher, place (Harvard only), DOI/URL (optional) |
| Website / webpage | Author or organisation (optional), year or date (optional), page title, site name, URL, accessed date (Harvard only, defaults to today) |
| Online news article | Author, full date, article title, newspaper/site, URL |
| Journal article | Authors, year, article title, journal name, volume, issue (optional), page range (optional), DOI/URL |
| Online video | Channel/uploader, full date, video title, platform (for example YouTube), URL |
| Image | Creator (optional), year (optional), title or description, source site, URL, accessed date (Harvard only) |

- Authors: add/remove rows with family name and given name, or one organisation
  author. Keep author order as entered.
- Date fields have a Year box and, where the type uses a full date, Day and
  Month boxes. Help text gives the expected order (day, month, year). Each date
  field has a **No date** checkbox. If the checkbox is off and Year is empty,
  the preview shows an incomplete hint and no final entry. If it is on, the
  entry uses the style's no-date form (`n.d.`). A blank field never becomes
  `n.d.` on its own. For websites and images, the hint says "Tick No date if
  the page has no date".
- Required fields show a quiet inline hint when missing. Preview never shows
  fabricated data such as a guessed year or author.
- Long text fields cap at 300 characters; author names cap at 80 each. These caps
  also apply to stored history.

### 10.3 Formatting rules

The formatter lives in its own module and returns structured parts (plain text
plus italic ranges) so rich copy can build HTML safely. Unit tests cover every
source type in both styles.

**APA 7**
- Person author: `Family, I. I.`; two authors use `, & `; 3-20 authors list all
  before the final `, &`; 21 or more use the first 19, then `...`, then the last.
- Organisation: name as entered. If the author and site or publisher are the
  same, do not repeat the name.
- No date: `(n.d.).` Year only: `(2024).` Full date: `(2024, March 5).`
- Book: author. (year). *Title* (edition). Publisher. DOI/URL.
- Website: author. (date). *Page title*. Site name. URL. Omit site name when it
  equals the author. No retrieval date by default.
- Journal: author. (year). Article title. *Journal Name, volume*(issue),
  pages. DOI/URL. Do not add a period after a URL or DOI.
- News: author. (date). Article title. *Newspaper/Site*. URL.
- Video: channel. (date). *Title* [Video]. Platform. URL.
- Image: creator. (year). *Title* [Image]. Source. URL.
- DOI shown as `https://doi.org/...` when present, otherwise URL.
- In-text: `(Smith, 2024)`; two authors `(Smith & Jones, 2024)`; three or more
  `(Smith et al., 2024)`. Direct quote adds `, p. 15`. Narrative:
  `Smith (2024)`. No author: a short title in quotation marks (or italics for a
  whole work).

**Harvard (author-date)**
- Person author: `Family, I.`; two authors joined by ` and `; three or four
  authors all listed in the reference entry; five or more use the first author
  plus `et al.` in-text. Organisation names stay as entered.
- No date: `(n.d.)`.
- Book: author (year) *Title*. Edition. Place: Publisher.
- Website: author or title (year) *Page title*. Available at: URL (Accessed:
  day month year).
- Journal: author (year) 'Article title', *Journal Name*, volume(issue),
  pp. pages. DOI or Available at: URL.
- News: author (year) 'Article title', *Newspaper/Site*, full date. Available
  at: URL.
- Video: channel (year) *Title* [Online video]. Available at: URL (Accessed:
  day month year).
- Image: creator or title (year) *Title* [Image]. Available at: URL (Accessed:
  day month year).
- In-text: `(Smith, 2024)`; two authors `(Smith and Jones, 2024)`; three or four
  `(Smith, Jones and Lee, 2024)`; five or more `(Smith et al., 2024)`. Page
  numbers add `, p. 15` or `, pp. 15-20`.
- Month names are written in full (January, February, ...). En dashes are used
  for page ranges in both styles.

The exact punctuation and author limits above are the v1 rules. The UI label is
"Harvard (author-date)", not the name of a university guide, because schools
vary. When a school guide differs, the Edit box is the escape hatch.

### 10.4 Not included

Automatic lookup from a URL, DOI, ISBN or title; citation of AI output;
footnotes (Chicago); legal cases and legislation; BibTeX/RIS export; building a
whole reference list. Phase 4 document templates can later reuse the formatter.

## 11. Focus timer

### 11.1 What it does

A Pomodoro-style timer for homework and study blocks.

- Modes: **Focus**, **Short break**, **Long break**. Default lengths: 25, 5 and
  15 minutes. Long break follows every 4 completed focus sessions.
- Large timer display (mm:ss, tabular digits). Current mode label and cycle dots
  (for example 2 of 4).
- Controls: Start/Pause, Reset, Skip to next mode. Completed focus sessions today
  are counted and shown ("2 sessions today").
- Presets: **25 / 5**, **50 / 10**, **15 / 5** and **Custom**. Custom opens
  minute inputs: focus 1-120, short break 1-60, long break 1-60. Each change is
  saved.
- **Auto-start next session** is off by default.
- **Timer engine and lifetime:** the engine lives at module scope in
  `content/tools-timer.js`, outside the Tools page panel. It starts when tools
  state loads, and the panel only subscribes to it. The timer therefore keeps
  running, and can chime, after the student moves to another Complus page, or
  to another browser tab while the Compass page stays open. On init and on
  state change, schedule completion from `endsAt` with a timeout, plus a
  one-second display tick while the panel is mounted.
- When several Complus tabs are open, `browser.storage.onChanged` syncs the
  `tools` state. Only the tab that writes the completion plays the chime, so
  other tabs do not double-chime.
- When a session ends while the engine is running:
  - Play the existing `sfx('notify')` chime if sound is enabled in Complus
    settings. Do not add a separate sound setting. If the browser blocks audio
    in a hidden tab, ignore the failure.
  - Record focus completion (cycle and daily count), advance to the next mode
    and show a clear "Focus session complete" state in the panel when it is
    open. Do not use a modal alert.
  - If auto-start is off, wait for Start; if it is on, start the next mode.
- Timer correctness: store the session's `endsAt` timestamp and compute the
  remaining time from the wall clock. Do not count interval ticks. This keeps the
  timer accurate when the tab is in the background or the computer sleeps.
  Pause stores the remaining milliseconds; Resume sets a new `endsAt`.
- Persistence: timer settings and current session survive a page reload. Save on
  start, pause, reset, skip, complete and settings changes, not every second.
  On reload with a running timer:
  - If `endsAt` is in the future, continue from the real remaining time.
  - If `endsAt` passed while the Compass tab was closed or the student was on
    another site, mark the focus session complete and move to the next mode
    without a chime.
- On first load, any previous day's "sessions today" count resets. The active
  timer is kept.
- Changing the mode manually or skipping resets the current session to that
  mode's full length and pauses it.
- Reduced motion: no pulsing animation on the timer. The completion change is
  shown with text as well as colour.
- Accessible names on all controls; announce only mode changes and completion
  through a polite live region, not each second.
- This tool does not lock the page and does not link to tasks in Phase 1.

## 11A. Circuits, whiteboard and graph tabs

### 11A.1 Circuits

- Two cards: **Ohm's law and power** and **Resistors in series and parallel**.
- Ohm's law card: voltage, current, resistance and power boxes with units. The
  student enters any two values; the tool finds the other two and shows a short
  note. Zero denominators and negative results give a clear message, not an
  alert.
- Example buttons set common pairs (12 V and 4 Ω, 1.5 A and 8 Ω, 60 W and
  240 V) and a Clear button resets the boxes.
- Resistor card: a comma- or space-separated list of values in ohms. It shows
  the series total, the parallel total and a count. Invalid entries show a dash
  and a "Check values" chip.
- No circuit diagrams, simulation or component libraries.

### 11A.2 Whiteboard

- One canvas with tools: pen, highlighter, eraser and text label. Six ink
  colours and a brush size slider. Undo, redo and clear.
- Text tool: click the board to choose the spot, type the label, then press
  Enter or Place.
- Paper styles: dots, grid, lines or plain. **Download PNG** saves the current
  board with the paper background at 1600 x 1000.
- Pointer events cover mouse, touch and stylus. Drawings store an ink name and
  normalised points, so they survive window resizes and recolour when the theme
  changes.
- Paper and ink colours come from theme CSS variables. In dark theme the paper
  becomes dark slate and the main ink becomes light. **Download PNG** uses the
  colours and paper style on screen at that moment.
- The board card does not move on hover (no lift, grow or tilt) and has no press
  squish, so the drawing never moves under the pointer or stylus.
- The board is a scratch space in v1: it is not saved on reload and is not in
  backups. A hint on the board says so.

### 11A.3 Graph plotter

- One function of x, using the calculator parser in radian mode. The variable is
  x. A leading `y =` is ignored. Constants and functions match the calculator.
- Controls: expression box, example buttons (x², sin x, sin x / x, √x, 2ˣ),
  x min and x max, and a y range picker (Auto or a fixed range).
- The plot draws a grid with labelled ticks, axes at zero when visible, and the
  curve in the accent colour. Curve, grid, axes and labels come from theme CSS
  variables. It redraws on input, on theme change and on palette change.
- The graph does not animate when it redraws: typing a new expression updates
  the plot at once.
- Auto y range uses the 2nd and 98th percentiles of the plotted values, with
  padding, so one asymptote does not squash the graph. A constant function gets
  a padded range.
- A table under the plot lists five x values across the range with y = f(x) or
  "undefined".
- Empty, invalid or out-of-range input shows a quiet hint under the controls.
  No tables of values, roots, intersections, calculus or regression.

## 12. Storage, backup and privacy

### 12.1 Storage key

Add one new key, `tools`, in `storage.local`. Do not mix this state into
`settings` or `prefs`.

```
tools: {
  v: 1,
  lastTab: 'calc',
  calc: { angle: 'deg', history: [{ expr: '7 × 8', result: '56' }] },   // max 20
  convert: { category: 'length', from: 'm', to: 'cm' },
  formulas: { notes: { 'math-7-pythagoras': '...' }, sheetNotes: { 'math-7': '...' } },
  cite: { style: 'apa7', history: [ { id, type, fields, savedAt } ] },   // max 20 sources
  timer: {
    focusMin: 25, shortMin: 5, longMin: 15, autoStart: false,
    mode: 'focus', running: false, endsAt: null, remainingMs: 1500000,
    cycle: 0, sessionsDate: 'YYYY-MM-DD', sessionsToday: 0
  }
}
```

- `sanitiseToolsState(raw)` in `content/tools.js` is the only loader/validator.
  It returns safe defaults for missing or bad data, limits history to 20, notes
  to 300 characters, strings to their field caps, numbers to valid ranges and
  unit/category ids to the known tables. Unknown formula or sheet ids are
  dropped. Timer cycle is 0-4; sessionsToday is a non-negative integer.
- All writes go through the sanitiser on load. Do not save intermediate garbage.
- Clear history/notes/saved citations buttons remove only that list and write the
  new state.

### 12.2 Backup and restore

- Add `tools` to `BACKUP_KEYS` in `content/backup.js`.
- In `checkBackup`, accept `tools` only through `sanitiseToolsState` and apply a
  size cap (200,000 characters). Old backups without `tools` import normally.
- The backup format stays `app: 'complus'`, `backup: 1`. Tool data is additive.

### 12.3 Privacy and notices

- Update `PRIVACY.md` under "Data stored on your device": add calculator history,
  saved citations, formula notes and timer settings to the local-only list. The
  whiteboard is not stored.
- No change to network requests, permissions or the AMO data collection
  declaration.
- No change to `THIRD_PARTY_NOTICES.md` (no new library).
- Store data only on the device. Students can clear it with the page's Clear
  buttons, browser extension data clearing, or uninstall.

## 13. Accessibility and visual rules

- All controls reachable and usable by keyboard. Visible focus rings.
- Tabs use the ARIA tab pattern with arrow keys. Tab panels only mount the active
  tool.
- Touch targets at least 40px. Keypad buttons have clear text labels and
  `aria-label` where the label is a symbol (for example "square root").
- Colour is never the only signal for errors, active tabs or completion.
  Existing accent and `tone-*` colours are used with text.
- Respect every Complus setting that changes look or motion:
  - Theme (Auto, Light, Dark), palettes and card borders: all Tools colours come
    from CSS variables. No tool hard-codes a colour in a panel, canvas or export.
  - Font size (`--fs`), corner roundness (`--radius`, `--control-radius`), `--pad`
    spacing (Compact, Normal, Relaxed), page margin, page gap and max page width.
  - Liquid glass (frosted and refraction) on Tools cards, inputs, tabs and
    buttons, following the "also give the glass look to" options.
  - Motion & effects: page entrance (None, Fade, Rise, Scale up, Blur in, Slide
    in) when a tab opens, using the existing keyframes; Animation speed (`--tk`);
    Feel (`--ease`); Stagger between cards; Card hover (None, Lift, Grow, Tilt);
    and Buttons (Plain, squish when pressed, fill on hover, both).
  - System reduce motion switches off page entrance, card hover movement, press
    movement and all transitions. Tabs still switch and content appears at once.
  - Live output does not animate: timer digits, timer ring, calculator result,
    converter result, graph redraw and whiteboard strokes never use entrance
    motion. A toast only fades in and out, using `--tk` and `--ease`.
  - The whiteboard card opts out of hover movement and press squish. No tool adds
    its own looping decoration; page-level effects (orbs, glow, parallax, ripple)
    stay on the shared shell.
- Use a container-query layout on `.main` width, not the window width.
- Long content scrolls inside the page, like other pages. Do not nest scroll
  regions inside pages unless necessary.
- Copy buttons show a short status and fall back to plain text if the clipboard
  API is unavailable.

## 14. Implementation map

| File | Change |
|---|---|
| `content/tools.js` (new) | Tools registry, page shell, tab strip, state load/sanitise/save, backup helpers, command/search hooks, shared DOM helpers. |
| `content/tools-calc.js` (new) | Calculator tokenizer, parser, evaluator, formatter and panel. |
| `content/tools-convert.js` (new) | Unit table, conversion functions and panel. |
| `content/tools-formulas.js` (new) | Built-in formula sheets and panel. |
| `content/tools-cite.js` (new) | Citation data, field rules, APA/Harvard formatters and panel. |
| `content/tools-circuits.js` (new) | Ohm's law and power solver, series/parallel resistor calculator and panel. |
| `content/tools-board.js` (new) | Whiteboard canvas, strokes, tools, paper styles, PNG export and panel. |
| `content/tools-graph.js` (new) | Function plotter: parser reuse, sampling, auto y range, drawing and panel. |
| `content/tools-timer.js` (new) | Focus timer engine (runs outside the panel) and panel. |
| `styles/tools.css` (new) | All Tools styles. |
| `styles/manifest.json` | Add `tools.css`. |
| `manifest.json` | Add new content scripts before `main.js`. No new permissions. |
| `content/main.js` | Add `tools` to `VIEWS`; support opening Tools on a named tab. |
| `content/settings.js` | Add `tools` to `NAV_VIEW_ORDER`. |
| `content/search.js` | Add static tool entries and keyword matching, gated by the page filter. |
| `content/overlay.js` | Add tool commands to the command palette. |
| `content/backup.js` | Add `tools` to export and sanitised import. |
| `content/changelog.js` | Add the next version's What's new entry. |
| `README.md`, `HANDOFF.md`, `DESIGN.md` | Add Tools to the feature and file lists where relevant. |
| `PRIVACY.md` | Add local tool data to the stored-data list. |
| `tests/unit/tools.test.ts` (new) | Pure logic tests. |
| `tests/e2e/tools.spec.ts` (new), `tests/e2e/accessibility.spec.ts` | Page, keyboard, copy, timer, hide and backup tests. |

Version, release zip, AMO signing and changelog version bump happen after the
design is approved and the code passes checks. No release change is part of this
design step.

## 15. Testing and checks

**Unit tests** (Vitest, loading source with `new Function` as the existing unit
tests do):
- Calculator: precedence, parentheses, unary minus, implicit multiplication,
  percentages, factorial limits, DEG/RAD, trig edge cases, logs, errors,
  scientific notation input, rounding (`0.1 + 0.2 = 0.3`), `Ans`, parser safety
  (no code execution on hostile input).
- Converter: each unit round-trips to itself and to the base unit, exact known
  factors, temperature anchors (0 °C = 32 °F = 273.15 K), formatting and
  scientific notation.
- Citations: APA 7 and Harvard output for all six source types; author counts
  1, 2, 3, 4, 5, 20 and 21; organisation authors; no date; no author; edition;
  DOI and URL; in-text forms and page ranges; HTML escaping and italic ranges.
- Storage: `sanitiseToolsState` with null, wrong types, huge strings, unknown
  ids, too many history items and invalid timer numbers.
- Circuits: every two-value pair solves the other two, zero and negative
  guards, resistor list parsing (commas, spaces, bad values) and totals.
- Graph: expression validation, x variable, sample count, auto y range with an
  asymptote and a constant, nice tick steps, formatting.
- Timer: remaining time from `endsAt`, pause/resume, completion, cycle count,
  day rollover, expired timer on reload.
- Backup: old backup without `tools` imports; new backup keeps tools data;
  invalid tools data is cleaned.

**End-to-end tests**:
- Tools page opens from the sidebar, search and command palette on the right
  tab; tabs switch by click and arrow keys.
- Calculator: keyboard entry, equals, error state, history reuse.
- Converter: typing updates the other field; swap works.
- Formula sheets: search and notes persist after reload.
- Circuits, whiteboard and graph: solve Ohm's law and resistor totals; draw,
  undo, redo, clear and download PNG; plot x², change the range and see the
  error hint on bad input.
- Settings and motion: change Theme (Auto, Light, Dark), spacing, page entrance,
  speed, feel, stagger, card hover and buttons; check the Tools page follows each
  one. With reduced motion emulated, check that tab changes and hover/press
  effects do not animate. Check that the graph and whiteboard redraw with the
  new theme colours and that the whiteboard card does not move on hover.
- Citation: generated preview and copy; saved item reloads.
- Timer: start, pause, reset; switch to another Complus page and check the
  timer keeps running; use a fake clock to finish a session and check the
  completion state; reload mid-session resumes.
- Hide Tools in settings and confirm search and sidebar hide it.
- Export and import a backup with notes and saved citations.
- Narrow viewport and accessibility scan; add `tools` to the existing page list
  in `accessibility.spec.ts`.

**Checks before release:** static check, core check, CSS check after
`npm run build:css`, icon check, typecheck, lint, unit tests, focused e2e tests,
`python3 dupcheck.py` prints none, `git diff --check`.

## 16. Calls made in this design

These are my calls for v1, so the student can accept or change them:

1. One tabbed Tools page, not five sidebar pages.
2. No KaTeX; built-in DOM/CSS formulas and plain-text personal notes.
3. APA 7 and one clearly labelled Harvard (author-date) style. No state presets
   yet, so no state answer is needed.
4. No state exam formula sheets. Sheets are study references and say so.
5. No custom formula editor, only per-formula and per-sheet notes.
6. No task link in the focus timer; that waits for the Phase 2 planner.
7. Focus timer defaults to 25/5, with 50/10, 15/5 and custom presets; auto-start
   is off by default.
8. Calculator uses ± the standard scientific keys, DEG/RAD, Ans and last 20
   history items. No graphing or fractions mode.
9. Converter has 12 categories, no currency; decimal and binary data units are
   labelled differently.
10. Citation generator is manual-entry only, with rich-text copy and an editable
    fallback.
11. Circuits has an Ohm's law and power solver plus a series/parallel resistor
    calculator. No circuit diagrams or simulation.
12. Whiteboard is one scratch canvas with pen, highlighter, eraser, text, paper
    styles and PNG download. It is not saved or backed up in v1.
13. Graph plots one function of x (radians) with an x range, auto or fixed y
    range, and a five-point table. No solver or calculus features.
14. All Tools panels follow existing Complus settings and motion rules. The
    whiteboard card does not move on hover or press. The graph and the whiteboard
    use theme colours; the whiteboard PNG matches what is on screen.

## 17. Open items for the builder

- Exact wording of hints and errors, within the plain-English style.
- Exact CSS class layout for the keypad and formula fractions, following
  `DESIGN.md` and existing tokens.
- Number of formulas per sheet, as long as each sheet covers the topics listed
  in section 9.
- Local file split if one of the new modules becomes too large, as long as the
  global-name check stays clean.

No item blocks planning. Nothing from the student is needed to start after
approval, unless they want a different call in section 16.

## 18. Approval

This document is ready for review. After approval, the next step is the
implementation plan. No product code will be written before that approval.
