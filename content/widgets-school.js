// Widgets driven by the real term dates from Compass (terms.js): a school holiday countdown and a term progress card.

const shDate = d => d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const shShort = d => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// The school year as a strip: each term is a block, the holidays are the gaps, and a red line marks today.
// Position is proportional to the calendar, so a long break really looks long.
function termStrip(list, now) {
  const today = startOfDay(now), here = termAt(list, today);
  const year = (here ?? list.find(t => t.start > today) ?? list[list.length - 1]).year;
  const terms = list.filter(t => t.year === year);
  const first = terms[0].start, last = terms[terms.length - 1].finish, span = last - first + 864e5;
  const strip = el('div', 'ts');
  strip.setAttribute('role', 'img');
  strip.setAttribute('aria-label', terms.map(t => `${t.name}: ${shShort(t.start)} to ${shShort(t.finish)}`).join('. '));
  for (const t of terms) {
    const seg = el('div', `ts-seg${t === here ? ' now' : t.finish < today ? ' past' : ''}`, `T${t.num || '?'}`);
    seg.style.left = `${((t.start - first) / span) * 100}%`;
    seg.style.width = `${((t.finish - t.start + 864e5) / span) * 100}%`;
    seg.title = `${t.name}: ${shShort(t.start)} to ${shShort(t.finish)}`;
    strip.append(seg);
  }
  if (today >= first && today.getTime() < first.getTime() + span) {
    const mark = el('div', 'ts-today');
    mark.style.left = `${((today - first) / span) * 100}%`;
    mark.title = `Today, ${shShort(today)}`;
    strip.append(mark);
  }
  return strip;
}

// Loads the term dates, redraws when they arrive and once a minute (so it rolls over at midnight), and shows a retry on failure.
function termWidget(body, draw) {
  const box = el('div', 'tw');
  body.append(box);
  let list = null, gone = false;
  const paint = () => {
    if (gone || !list) return;
    box.replaceChildren(...draw(list, new Date()));
  };
  const load = force => {
    if (!list) box.replaceChildren(el('p', 'status', 'Loading term dates…'));
    loadTerms(force).then(l => { list = l; paint(); }).catch(err => {
      if (gone || list) return;
      const retry = el('button', 'btn small', 'Try again');
      retry.onclick = () => load(true);
      box.replaceChildren(el('p', 'status error', `Couldn't load the term dates from Compass (${err.message}).`), retry);
    });
  };
  load(false);
  const timer = setInterval(paint, 60000);
  return () => { gone = true; clearInterval(timer); };
}

Object.assign(WIDGETS, {
  holidays: {
    label: 'School holidays', w: 4, minW: 3, h: 9, minH: 5,
    defaults: { schoolDays: false, list: 3 },
    fields: [
      { key: 'schoolDays', label: 'Count school days only (Mon to Fri)', type: 'checkbox' },
      { key: 'list', label: 'Later breaks to list', type: 'number', min: 0, max: 4 },
    ],
    render(body, cfg) {
      return termWidget(body, (list, now) => {
        const today = startOfDay(now), brk = nextBreak(list, now);
        if (!brk) return [el('p', 'status', 'No more term dates are published yet.')];
        const out = [];
        const main = el('div', 'sh-main');
        if (today >= brk.start) {                                      // in the holidays now
          if (!brk.next) {
            main.append(el('div', 'sh-num sh-word', 'Holidays'), el('div', 'sh-name', brk.name),
              el('div', 'sh-sub', 'The dates for next term have not been published yet.'));
          } else {
            const days = dayDiff(today, brk.next.start);
            main.append(el('div', `sh-num${days ? '' : ' sh-word'}`, days ? String(days) : 'Today'),
              el('div', 'sh-unit', days ? `${days === 1 ? 'day' : 'days'} until ${brk.next.name}` : `${brk.next.name} starts`),
              el('div', 'sh-name', brk.name),
              el('div', 'sh-sub', `${brk.next.name} starts on ${shDate(brk.next.start)}.`));
          }
        } else {                                                        // in term: count down to the first holiday day
          const days = cfg.schoolDays ? weekdaysBetween(today, brk.start) : dayDiff(today, brk.start);
          main.append(el('div', 'sh-num', String(days)),
            el('div', 'sh-unit', `${cfg.schoolDays ? (days === 1 ? 'school day' : 'school days') : (days === 1 ? 'day' : 'days')} to go`),
            el('div', 'sh-name', `until the ${brk.name.toLowerCase()}`),
            el('div', 'sh-sub', `The last day of ${brk.after.name} is ${shDate(brk.after.finish)}.`));
        }
        out.push(main);
        const later = termBreaks(list).filter(b => b.start > brk.start).slice(0, clamp(Math.round(Number(cfg.list)) || 0, 0, 4));
        if (later.length) {
          const rows = el('div', 'sh-list');
          for (const b of later) {
            const days = cfg.schoolDays ? weekdaysBetween(today, b.start) : dayDiff(today, b.start);
            const row = el('div', 'sh-row');
            const when = b.end ? `${shShort(b.start)} to ${shShort(b.end)}` : `from ${shShort(b.start)}`;
            row.append(el('span', 'sh-r-name', b.name), el('span', 'sh-r-when', when),
              el('span', 'sh-r-in', `in ${plural(days, cfg.schoolDays ? 'school day' : 'day')}`));
            rows.append(row);
          }
          out.push(rows);
        }
        return out;
      });
    },
  },

  termprogress: {
    label: 'Term progress', w: 4, minW: 3, h: 8, minH: 4,
    defaults: { strip: true },
    fields: [{ key: 'strip', label: 'Show the school year strip', type: 'checkbox' }],
    render(body, cfg) {
      return termWidget(body, (list, now) => {
        const today = startOfDay(now), here = termAt(list, today), out = [];
        const head = el('div', 'tp-head');
        if (here) {
          const total = termWeeksTotal(here), wk = termWeek(list, today).week;
          head.append(el('div', 'tp-num', `Week ${wk}`), el('div', 'tp-of', `of ${total} in ${here.name}`));
          out.push(head);
          const lenDays = dayDiff(here.start, here.finish) + 1, done = dayDiff(here.start, today) + 1;
          const pct = Math.round(Math.min(1, Math.max(0, done / lenDays)) * 100);
          const bar = el('div', 'tp-bar');
          bar.setAttribute('role', 'progressbar');
          bar.setAttribute('aria-valuenow', String(pct)); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
          const fill = el('i');
          fill.style.width = `${pct}%`;
          bar.append(fill);
          const left = weekdaysBetween(today, addDays(here.finish, 1));
          out.push(bar, el('p', 'tp-meta', `${pct}% of the term is done, with ${plural(left, 'school day')} left. It ends on ${shDate(here.finish)}.`));
        } else {
          const brk = nextBreak(list, now);
          head.append(el('div', 'tp-num', 'Holidays'));
          if (brk?.next) head.append(el('div', 'tp-of', `${brk.next.name} starts in ${plural(dayDiff(today, brk.next.start), 'day')}`));
          out.push(head);
          if (brk?.next) out.push(el('p', 'tp-meta', `The first day back is ${shDate(brk.next.start)}.`));
        }
        if (cfg.strip !== false) out.push(termStrip(list, now));
        return out;
      });
    },
  },
});
