// Events page: excursions, performances and clubs from Compass's Action Centre. Upcoming events, past events and clubs,
// each grouped by month, and a window with the details. Only what you need to plan is shown: when and where, what to bring,
// dress code, and whether consent and payment are done. Medical details and contacts in the same response are never shown.
const eventsUi = { tab: 'upcoming', q: '', shown: 40 };                  // survives re-renders
let closeEventWindow = null;

const EV_TABS = [['upcoming', 'Upcoming', 'GetEvents'], ['past', 'Past', 'GetPastEvents'], ['clubs', 'Clubs', 'GetUpcomingClubs']];
const evNum = v => { const n = parseFloat(String(v ?? '')); return Number.isFinite(n) ? n : 0; };         // costs arrive like "0.0000JS:0"
const evMoney = n => n.toLocaleString(undefined, { style: 'currency', currency: 'AUD' });
const evDate = d => d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const evMonth = d => d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const evRange = e => {
  if (isNaN(e.finish) || e.finish - e.start < 60000) return `${evDate(e.start)}, ${hm(e.start)}`;
  return dayKey(e.start) === dayKey(e.finish)
    ? `${evDate(e.start)}, ${hm(e.start)} to ${hm(e.finish)}`
    : `${evDate(e.start)}, ${hm(e.start)} to ${evDate(e.finish)}, ${hm(e.finish)}`;
};

// Compass dates can arrive as ISO strings or as old WCF /Date(ms)/ strings.
const evParseDate = value => value instanceof Date ? value : (parseDate(value) ?? new Date(NaN));
function normaliseEvents(list) {
  const out = [];
  for (const e of Array.isArray(list) ? list : []) {
    const start = evParseDate(e?.start ?? e?.startDate ?? e?.eventStart);
    const finish = evParseDate(e?.finish ?? e?.end ?? e?.finishDate ?? e?.endDate);
    if (isNaN(start)) continue;
    const sessions = (Array.isArray(e.sessions) ? e.sessions : []).map(s => ({
      start: evParseDate(s?.start ?? s?.startDate), finish: evParseDate(s?.finish ?? s?.end ?? s?.finishDate),
      place: s?.locationComments || s?.location?.locationName || s?.location?.name || s?.place || s?.locationName || s?.campusName || '',
    })).filter(s => !isNaN(s.start));
    const payDue = evParseDate(e.consentPaymentDue);
    const consentAt = evParseDate(e.consentDt ?? e.consentDate);
    const going = e.confirmedAttendeesCount ?? e.goingCount ?? e.going;
    out.push({
      id: e.id ?? e.instanceId ?? `${e.name ?? e.title}|${start.getTime()}`, name: String(e.name ?? e.title ?? e.subjectLongName ?? 'Event'), start, finish, sessions,
      place: sessions.find(s => s.place)?.place || e.locationComments || e.place || e.locationName || (typeof e.location === 'string' ? e.location : e.location?.locationName ?? e.location?.name ?? ''),
      about: e.additionalDetails || e.description || e.about || '', dress: e.dressCode || e.dress || '', bring: e.whatToBring || e.bring || '',
      cost: evNum(e.cost), paid: evNum(e.amountPaid ?? e.paid), payDue: isNaN(payDue) ? null : payDue,
      requiresConsent: !!e.requiresConsent, canConsent: e.canProvideEventConsent !== undefined ? e.canProvideEventConsent !== false : e.canConsent !== false, consentAt: isNaN(consentAt) ? null : consentAt,
      requiresPayment: !!e.requiresPayment, going: going != null && Number.isFinite(Number(going)) ? Number(going) : null, optIn: !!(e.isOptIn ?? e.optIn),
      // Medical notes held for the event. Kept off screen until the two-click gate in the event window is passed. Emergency contacts are never read.
      medical: (Array.isArray(e.studentMedicalInfo) ? e.studentMedicalInfo : []).map(m => ({ title: String(m?.title ?? ''), description: String(m?.description ?? '') })).filter(m => m.title || m.description),
      medDetails: Object.entries(e.medicalDetails && typeof e.medicalDetails === 'object' ? e.medicalDetails : {})
        .filter(([, v]) => typeof v === 'string' && v.trim() && !/^no$/i.test(v.trim())).map(([k, v]) => [k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase()), v]),
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

// Clubs came back empty when this was written, so the fields are guessed from the usual names and the window lists the rest.
function normaliseClubs(list) {
  return (Array.isArray(list) ? list : []).map(c => {
    const start = evParseDate(c?.start ?? c?.startDate ?? c?.nextSession ?? c?.date);
    return {
      id: c?.id ?? c?.clubId ?? c?.instanceId ?? c?.name, name: String(c?.name ?? c?.title ?? c?.clubName ?? 'Club'), start, finish: evParseDate(c?.finish ?? c?.endDate ?? c?.end),
      place: c?.locationName ?? c?.location?.locationName ?? c?.location?.name ?? c?.place ?? c?.locationComments ?? '', about: c?.description ?? c?.additionalDetails ?? c?.about ?? '', sessions: [], raw: c, club: true,
    };
  }).sort((a, b) => (isNaN(a.start) ? 1 : isNaN(b.start) ? -1 : a.start - b.start));
}

// consent and payment, as small status chips
function evChips(e) {
  const row = el('div', 'chips');
  const add = (text, colour) => { const c = el('span', 'chip', text); if (colour) c.style.setProperty('--chip', colour); row.append(c); };
  if (e.club) return row;
  if (e.requiresConsent) e.consentAt ? add('Consent given', '#2e9e5b') : e.canConsent ? add('Consent needed', '#d9a400') : 0;
  if (e.requiresPayment && e.cost > e.paid) add(`Payment due${e.payDue ? ` ${shortDate(e.payDue)}` : ''}`, '#d9a400');
  else if (e.cost > 0) add(evMoney(e.cost), '');
  if (e.optIn) add('Opt in');
  // how many students are going, as its own pill on the right of the preview card
  if (e.going != null) add(`${e.going} going`, 'var(--accent)');
  return row;
}

function buildEventRow(e) {
  const row = el('button', 'ev-row');
  if (e.id != null) row.dataset.eventId = String(e.id);
  row.type = 'button';
  const tile = el('span', 'ev-tile');
  tile.append(el('b', '', isNaN(e.start) ? '–' : String(e.start.getDate())), el('span', '', isNaN(e.start) ? '' : e.start.toLocaleDateString(undefined, { weekday: 'short' })));
  const main = el('span', 'ev-main');
  main.append(el('span', 'ev-name', e.name));
  const when = isNaN(e.start) ? '' : (e.finish - e.start < 60000 || isNaN(e.finish) ? hm(e.start) : `${hm(e.start)} to ${hm(e.finish)}`);
  const where = [when, e.place].filter(Boolean).join(', ');
  if (where) main.append(el('span', 'ev-meta', where));
  row.append(tile, main);
  const chips = evChips(e);
  if (chips.childNodes.length) row.append(chips);
  row.onclick = () => openEventWindow(e, row);
  return row;
}

// the window: what, when and where, and what to do about it
// Medical information is hidden until you ask twice: the first click starts a short wait, the second (within a few seconds of
// the button coming back) shows it, and it hides itself again after half a minute.
function buildMedicalGate(e, { wait = 3, window: armedFor = 6, autohide = 30 } = {}) {
  const box = el('div', 'gate');
  const note = el('p', 'status', 'Hidden so nobody sees it over your shoulder. It takes two clicks, a few seconds apart.');
  const btn = el('button', 'btn', 'Show medical information');
  const out = el('div', 'gate-body');
  out.hidden = true;
  box.append(note, btn, out);
  let stage = 0, timer = 0;
  const stop = () => { clearInterval(timer); clearTimeout(timer); };
  const reset = () => {
    stop(); stage = 0; out.replaceChildren(); out.hidden = true;
    btn.disabled = false; btn.textContent = 'Show medical information'; btn.classList.remove('primary');
    note.textContent = 'Hidden so nobody sees it over your shoulder. It takes two clicks, a few seconds apart.';
  };
  const reveal = () => {
    stage = 3; stop();
    for (const m of e.medical) { const r = el('div', 'task-result'); r.append(el('span', 'muted', m.title || 'Note'), el('strong', '', m.description)); out.append(r); }
    for (const [k, v] of e.medDetails) { const r = el('div', 'task-result'); r.append(el('span', 'muted', k), el('strong', '', v)); out.append(r); }
    if (!out.childNodes.length) out.append(el('p', 'status', 'Nothing is recorded.'));
    out.hidden = false;
    btn.textContent = 'Hide now'; btn.classList.remove('primary');
    let left = autohide;
    note.textContent = `Hiding again in ${left} s.`;
    timer = setInterval(() => { if (!box.isConnected) { stop(); return; } note.textContent = `Hiding again in ${--left} s.`; if (left <= 0) reset(); }, 1000);
  };
  btn.onclick = () => {
    if (stage === 0) {
      stage = 1; btn.disabled = true;
      let left = wait;
      btn.textContent = `Wait ${left}…`;
      note.textContent = 'Checking you meant it.';
      timer = setInterval(() => {
        if (!box.isConnected) { stop(); return; }
        if (--left > 0) { btn.textContent = `Wait ${left}…`; return; }
        stop(); stage = 2; btn.disabled = false; btn.textContent = 'Click again to show'; btn.classList.add('primary');
        note.textContent = `Ready. This choice expires in ${armedFor} s.`;
        timer = setTimeout(reset, armedFor * 1000);
      }, 1000);
    } else if (stage === 2) reveal();
    else if (stage === 3) reset();
  };
  return box;
}

function openEventWindow(e, fromEl) {
  closeEventWindow?.();
  const w = makeWindow(fromEl.getRootNode(), { name: 'event', width: 720, from: fromEl, onClose: () => { closeEventWindow = null; } });
  closeEventWindow = w.close;
  w.setTitle(e.name, isNaN(e.start) ? '' : evDate(e.start));
  sfx('window');

  // B2: two panes with a draggable divider (B3) — the short stuff (sessions, dress, what to bring) up top of the
  // main pane, the About text in the main pane, and consent / payment / medical over in the left pane.
  // The panes go straight into the window body (like the lesson and task windows) so the divider spans the
  // whole window; wrapping them in a .lw-cols put them in the body's first grid column only.
  const side = el('div', 'lw-side');
  const main = el('div', 'lw-main');

  // ---- left pane: the administrative bits ----
  if (!e.club && (e.requiresConsent || e.requiresPayment || e.cost > 0 || e.going != null)) {
    const lines = el('div', 'ev-status');
    const add = (k, v) => { const r = el('div', 'task-result'); r.append(el('span', 'muted', k), el('strong', '', v)); lines.append(r); };
    if (e.requiresConsent) add('Consent', e.consentAt ? `Given on ${fmtDate(e.consentAt)}` : e.canConsent ? 'Not given yet' : 'Not needed from you');
    if (e.requiresPayment || e.cost > 0) add('Cost', evMoney(e.cost));
    if (e.requiresPayment) add('Paid', evMoney(e.paid));
    if (e.requiresPayment && e.payDue && e.cost > e.paid) add('Pay by', evDate(e.payDue));
    if (e.going != null) add('Students going', String(e.going));
    side.append(lwCard('done', 'Consent and payment', lines));
  }
  if (!e.club && (e.medical.length || e.medDetails.length)) side.append(lwCard('medical', 'Medical information', buildMedicalGate(e)));
  if (e.club && e.raw) {                                     // clubs: list whatever else came back (plain values only)
    const lines = el('div', 'ev-status');
    for (const [k, v] of Object.entries(e.raw)) {
      if (v == null || v === '' || typeof v === 'object' || /(^|_)id$|guid|token|medical|contact|email|phone/i.test(k) || /^(name|title|description|additionalDetails)$/i.test(k)) continue;
      const r = el('div', 'task-result');
      r.append(el('span', 'muted', k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase())), el('strong', '', String(v).slice(0, 200)));
      lines.append(r);
      if (lines.childNodes.length >= 12) break;
    }
    if (lines.childNodes.length) side.append(lwCard('info', 'Details', lines));
  }
  // No left-pane details for this event: the main pane fills the whole window instead of leaving an empty side pane.
  if (side.childNodes.length) {
    w.body.append(side, main);
    makeSplit(w.body, side, main, 'event', { min: 200, max: 420, def: 250 });
  } else {
    w.body.append(main);
  }

  // ---- main pane: hero, then the at-a-glance cards, then the About text ----
  const hero = el('section', 'lw-hero');
  hero.append(el('div', 'lw-title', e.name));
  if (!isNaN(e.start)) hero.append(el('div', 'lw-when', ''));
  if (!isNaN(e.start)) hero.lastChild.append(el('span', 'lw-date', evRange(e)));
  if (e.place) hero.append(el('div', 'feed-meta', e.place));
  const chips = evChips(e);
  if (chips.childNodes.length) hero.append(chips);
  main.append(hero);

  const top = el('div', 'lw-top');
  if (Array.isArray(e.sessions) && e.sessions.length > 1) {
    const list = el('div', 'task-subs');
    for (const s of e.sessions) {
      const r = el('div', 'sub-row');
      r.append(el('strong', '', `${s.start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, ${hm(s.start)}${isNaN(s.finish) ? '' : ` to ${hm(s.finish)}`}`));
      if (s.place) r.append(el('span', 'feed-meta', s.place));
      list.append(r);
    }
    top.append(lwCard('clock', 'Sessions', list));
  }
  if (e.dress) top.append(lwCard('tag', 'Dress code', el('p', 'ev-text', e.dress)));
  if (htmlToText(e.bring)) top.append(lwCard('notes', 'What to bring', richText(e.bring)));
  if (top.childNodes.length) main.append(top);

  if (htmlToText(e.about)) main.append(lwCard('notes', 'About this event', richText(e.about)));
  return w;
}

function renderEvents(container) {
  let dead = false, seq = 0, items = [];
  const page = el('div', 'feed-page');
  const tabs = el('div', 'tabs');
  const tabBtns = EV_TABS.map(([id, label]) => {
    const b = el('button', `btn${eventsUi.tab === id ? ' active' : ''}`, label);
    b.onclick = () => { eventsUi.tab = id; eventsUi.shown = 40; for (const x of tabBtns) x.classList.toggle('active', x === b); load(); };
    return b;
  });
  tabs.append(...tabBtns);
  const search = el('input');
  search.type = 'text'; search.placeholder = 'Search events…'; search.setAttribute('aria-label', 'Search events'); search.value = eventsUi.q;
  for (const k of ['keydown', 'keyup', 'keypress']) search.addEventListener(k, e => e.stopPropagation());
  const bar = el('div', 'staff-bar');
  bar.append(search);
  const list = el('div', 'ev-list');
  const status = el('p', 'status');
  const more = el('button', 'btn', 'Show more');
  more.hidden = true;
  page.append(bar, tabs, list, status, more);
  container.append(page);

  function draw() {
    const tokens = normKey(eventsUi.q).split(/\s+/).filter(Boolean);
    let shown = items.filter(e => tokens.every(t => normKey(`${e.name} ${e.place}`).includes(t)));
    if (eventsUi.tab === 'past') shown = [...shown].reverse();                      // newest first
    const slice = shown.slice(0, eventsUi.shown);
    const nodes = [];
    let panel = null, month = '';
    for (const e of slice) {
      const m = isNaN(e.start) ? 'No date' : evMonth(e.start);
      if (m !== month) {                                                             // one panel per month, so related events sit together
        month = m;
        const n = shown.filter(x => (isNaN(x.start) ? 'No date' : evMonth(x.start)) === m).length;
        const head = el('h3', 'ev-month');
        head.append(m, el('span', 'muted', ` ${n} event${n === 1 ? '' : 's'}`));
        panel = el('div', 'ev-panel glass');
        nodes.push(head, panel);
      }
      panel.append(buildEventRow(e));
    }
    list.replaceChildren(...nodes);
    more.hidden = shown.length <= eventsUi.shown;
    status.textContent = shown.length ? '' : items.length ? 'No events match your search.'
      : { upcoming: 'No upcoming events. When the school adds one, it appears here.', past: 'No past events.', clubs: 'No upcoming clubs.' }[eventsUi.tab];
  }
  async function load() {
    const mine = ++seq;
    const [, , method] = EV_TABS.find(t => t[0] === eventsUi.tab);
    list.replaceChildren();
    more.hidden = true;
    status.replaceChildren(loadingIndicator('Loading…'));
    try {
      const raw = await getActionCentre(method);
      if (dead || mine !== seq) return;
      if (eventsUi.tab === 'clubs') items = normaliseClubs(raw);
      else {
        items = normaliseEvents(raw);
        if (eventsUi.tab === 'upcoming') items = items.filter(e => (isNaN(e.finish) ? e.start : e.finish) >= startOfDay(new Date()));
      }
      draw();
    } catch (err) {
      if (dead || mine !== seq) return;
      console.error('[Complus]', err);
      status.textContent = `Could not load events (${err.message}).`;
    }
  }
  search.oninput = () => { eventsUi.q = search.value; eventsUi.shown = 40; draw(); };
  more.onclick = () => { eventsUi.shown += 40; draw(); };
  load();
  return () => { dead = true; };
}
