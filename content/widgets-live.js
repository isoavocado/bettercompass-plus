// Extra home widgets: weather, clock & date, to-do list, notes, quick links.
// They register themselves into WIDGETS (widgets.js). Weather data comes from Open-Meteo (no account or key needed),
// fetched by background.js because the Compass page itself may not talk to other sites.

// the page has its own keyboard shortcuts: keep typing inside our fields
const stopKeys = node => { for (const t of ['keydown', 'keyup', 'keypress']) node.addEventListener(t, e => e.stopPropagation()); return node; };

async function extFetchJson(url) {
  const t0 = performance.now();
  const label = /geocoding-api\.open-meteo\.com/.test(url) ? 'Weather place lookup' : 'Weather forecast';
  let r;
  try {
    r = await browser.runtime.sendMessage({ type: 'fetchJson', url });
  } catch (err) {
    if (typeof healthRecordExternal === 'function') healthRecordExternal(label, url, { ok: false, status: 0, error: String(err?.message || err), ms: Math.round(performance.now() - t0) });
    throw err;
  }
  if (typeof healthRecordExternal === 'function') {
    healthRecordExternal(label, url, {
      ok: !!r?.ok, status: r?.ok ? 200 : 0, data: r?.data ?? null, error: r?.error || '',
      ms: Math.round(performance.now() - t0),
    });
  }
  if (!r?.ok) throw new Error(r?.error || 'no response from the extension');
  return r.data;
}

// ---------- weather ----------
// WMO weather codes -> [description, day icon, optional night icon]
const WX_CODES = {
  0: ['Clear', '☀️', '🌙'], 1: ['Mostly clear', '🌤️', '🌙'], 2: ['Partly cloudy', '⛅', '☁️'], 3: ['Overcast', '☁️'],
  45: ['Fog', '🌫️'], 48: ['Freezing fog', '🌫️'],
  51: ['Light drizzle', '🌦️'], 53: ['Drizzle', '🌦️'], 55: ['Heavy drizzle', '🌧️'], 56: ['Freezing drizzle', '🌧️'], 57: ['Freezing drizzle', '🌧️'],
  61: ['Light rain', '🌦️'], 63: ['Rain', '🌧️'], 65: ['Heavy rain', '🌧️'], 66: ['Freezing rain', '🌧️'], 67: ['Freezing rain', '🌧️'],
  71: ['Light snow', '🌨️'], 73: ['Snow', '🌨️'], 75: ['Heavy snow', '❄️'], 77: ['Snow grains', '🌨️'],
  80: ['Light showers', '🌦️'], 81: ['Showers', '🌧️'], 82: ['Heavy showers', '⛈️'], 85: ['Snow showers', '🌨️'], 86: ['Snow showers', '🌨️'],
  95: ['Thunderstorm', '⛈️'], 96: ['Thunderstorm, hail', '⛈️'], 99: ['Thunderstorm, hail', '⛈️'],
};
const wxInfo = (code, day = true) => {
  const e = WX_CODES[code] ?? ['Unknown', '🌡️'];
  return { text: e[0], icon: (!day && e[2]) || e[1] };
};

const wxGeoMem = new Map();                 // place -> { lat, lon, name }
const wxDataMem = new Map();                // "lat,lon,units" -> { t, data }
const WX_TTL = 10 * 60 * 1000;

async function wxLocate(place) {
  const key = place.trim().toLowerCase();
  if (wxGeoMem.has(key)) return wxGeoMem.get(key);
  const stored = (await browser.storage.local.get('wxGeo')).wxGeo ?? {};
  if (stored[key]) { wxGeoMem.set(key, stored[key]); return stored[key]; }
  const data = await extFetchJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place.trim())}&count=1&language=en&format=json`);
  const hit = data?.results?.[0];
  if (!hit) throw new Error(`couldn't find a place called "${place.trim()}"`);
  const loc = { lat: hit.latitude, lon: hit.longitude, name: [hit.name, hit.admin1].filter(Boolean).join(', ') };
  wxGeoMem.set(key, loc);
  const keep = Object.fromEntries(Object.entries(stored).slice(-19));      // small cache; places don't move
  browser.storage.local.set({ wxGeo: { ...keep, [key]: loc } });
  return loc;
}

async function wxForecast(loc, imperial, force) {
  const key = `${loc.lat},${loc.lon},${imperial ? 'f' : 'c'}`;
  const hit = wxDataMem.get(key);
  if (!force && hit && Date.now() - hit.t < WX_TTL) return hit.data;
  const q = new URLSearchParams({
    latitude: loc.lat, longitude: loc.lon, timezone: 'auto', forecast_days: '7',
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day',
    hourly: 'temperature_2m,precipitation_probability,weather_code,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    temperature_unit: imperial ? 'fahrenheit' : 'celsius',
    wind_speed_unit: imperial ? 'mph' : 'kmh',
  });
  const data = await extFetchJson(`https://api.open-meteo.com/v1/forecast?${q}`);
  if (!data?.current) throw new Error('unexpected reply from the weather service');
  wxDataMem.set(key, { t: Date.now(), data });
  return data;
}

function wxView(data, loc, cfg) {
  const deg = v => `${Math.round(v)}°`;
  const cur = data.current, now = wxInfo(cur.weather_code, !!cur.is_day);
  const root = el('div', 'wx');

  const top = el('div', 'wx-now');
  top.append(el('div', 'wx-icon', now.icon));
  const temp = el('div', 'wx-temp', deg(cur.temperature_2m));
  const desc = el('div', 'wx-desc');
  desc.append(el('div', 'wx-text', now.text), el('div', 'wx-sub', `Feels like ${deg(cur.apparent_temperature)}`));
  top.append(temp, desc);
  root.append(top);

  const d = data.daily;
  const bits = [`H ${deg(d.temperature_2m_max[0])} · L ${deg(d.temperature_2m_min[0])}`];
  if (d.precipitation_probability_max?.[0] != null) bits.push(`💧 ${d.precipitation_probability_max[0]}%`);
  bits.push(`💨 ${Math.round(cur.wind_speed_10m)} ${data.current_units?.wind_speed_10m ?? ''}`.trim());
  bits.push(`${cur.relative_humidity_2m}% humidity`);
  root.append(el('div', 'wx-meta', bits.join('  ·  ')));

  // next few hours
  const h = data.hourly, from = h.time.findIndex(t => t >= cur.time.slice(0, 13) + ':00');
  if (from >= 0) {
    const strip = el('div', 'wx-hours');
    for (let i = from; i < Math.min(from + 6, h.time.length); i++) {
      const cell = el('div', 'wx-hour');
      cell.append(
        el('div', 'wx-h-t', i === from ? 'Now' : hourLabel(Number(h.time[i].slice(11, 13)))),
        el('div', 'wx-h-i', wxInfo(h.weather_code[i], !!h.is_day[i]).icon),
        el('div', 'wx-h-d', deg(h.temperature_2m[i])),
        el('div', 'wx-h-r', h.precipitation_probability[i] != null ? `${h.precipitation_probability[i]}%` : ''),
      );
      strip.append(cell);
    }
    root.append(strip);
  }

  // coming days
  const days = clamp(Math.round(Number(cfg.days)) || 0, 0, 7);
  if (days) {
    const list = el('div', 'wx-days');
    for (let i = 0; i < Math.min(days, d.time.length); i++) {
      const row = el('div', 'wx-day');
      const name = i === 0 ? 'Today' : parseLocalDate(d.time[i]).toLocaleDateString(undefined, { weekday: 'short' });
      row.append(
        el('span', 'wx-d-n', name),
        el('span', 'wx-d-i', wxInfo(d.weather_code[i]).icon),
        el('span', 'wx-d-r', d.precipitation_probability_max?.[i] != null ? `💧 ${d.precipitation_probability_max[i]}%` : ''),
        el('span', 'wx-d-lo', deg(d.temperature_2m_min[i])),
        el('span', 'wx-d-hi', deg(d.temperature_2m_max[i])),
      );
      list.append(row);
    }
    root.append(list);
  }

  const credit = el('div', 'wx-credit', `${loc.name} · Weather data by `);
  const a = el('a', '', 'Open-Meteo.com');
  a.href = 'https://open-meteo.com/'; a.target = '_blank'; a.rel = 'noopener noreferrer';
  credit.append(a);
  root.append(credit);
  return root;
}

// ---------- links ----------
function normaliseUrl(raw) { return BC.normaliseUrl(raw); }   // shared typed URL checks; never javascript: or data:

Object.assign(WIDGETS, {
  weather: {
    label: 'Weather', w: 4, minW: 3, h: 11, minH: 6,
    defaults: { place: 'Melbourne', units: 'c', days: 5 },
    fields: [
      { key: 'place', label: 'Place', type: 'text', placeholder: 'Suburb or city' },
      { key: 'units', label: 'Units', type: 'select', options: [['c', '°C · km/h'], ['f', '°F · mph']] },
      { key: 'days', label: 'Forecast days', type: 'number', min: 0, max: 7 },
    ],
    render(body, cfg, ctx) {
      let gone = false, timer = 0, seq = 0;
      const box = el('div', 'wx-box');
      body.append(box);
      const refresh = el('button', 'btn small');
      refresh.append(iconNode('refresh'));
      refresh.setAttribute('aria-label', 'Refresh weather');
      refresh.title = 'Refresh now';
      ctx.actions.append(refresh);

      const load = async force => {
        const mine = ++seq;
        if (!String(cfg.place ?? '').trim()) { box.replaceChildren(el('p', 'status', 'Choose a place with the gear.')); return; }
        if (!box.firstChild) box.append(el('p', 'status', 'Loading weather…'));
        try {
          const loc = await wxLocate(cfg.place);
          const data = await wxForecast(loc, cfg.units === 'f', force);
          if (gone || mine !== seq) return;
          box.replaceChildren(wxView(data, loc, cfg));
        } catch (err) {
          if (gone || mine !== seq) return;
          box.replaceChildren(el('p', 'status', `Couldn't load the weather: ${err.message}`));
        }
      };
      refresh.onclick = () => load(true);
      load(false);
      timer = setInterval(() => load(false), 5 * 60 * 1000);       // served from the 10-minute cache most of the time
      return () => { gone = true; clearInterval(timer); };
    },
  },

  clock: {
    label: 'Clock & date', w: 4, minW: 2, h: 6, minH: 3,
    defaults: { seconds: false, zone: '', weekNumber: 'term', weekOne: '' },
    fields: [
      { key: 'seconds', label: 'Show seconds', type: 'checkbox' },
      { key: 'zone', label: 'Time zone (optional)', type: 'text', placeholder: 'e.g. Asia/Tokyo' },
      { key: 'weekNumber', label: 'Week number', type: 'select',
        options: [['off', 'Hidden'], ['term', 'Week of the school term'], ['year', 'Week of the year'], ['custom', 'Counted from a start date']] },
      { key: 'weekOne', label: 'Week 1 starts (e.g. term start)', type: 'date', showIf: c => c.weekNumber === 'custom' },
    ],
    render(body, cfg) {
      let zone = String(cfg.zone ?? '').trim() || undefined;
      try { new Intl.DateTimeFormat(undefined, { timeZone: zone }); } catch { zone = undefined; }   // ignore a mistyped zone
      const box = el('div', 'clk');
      const time = el('div', 'clk-time'), date = el('div', 'clk-date'), wk = el('div', 'clk-wk');
      box.append(time, date, wk);
      body.append(box);
      const draw = () => {
        const now = new Date();
        time.textContent = now.toLocaleTimeString([], {
          hour: 'numeric', minute: '2-digit', ...(cfg.seconds ? { second: '2-digit' } : {}), ...hour12Opt(), timeZone: zone,
        });
        date.textContent = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: zone });
        const text = weekBadgeText(cfg, now, now);
        wk.textContent = text; wk.hidden = !text;
      };
      draw();
      if (cfg.weekNumber === 'term') loadTerms().then(draw).catch(() => {});
      const timer = setInterval(draw, 1000);
      return () => clearInterval(timer);
    },
  },

  todo: {
    label: 'To-do list', w: 4, minW: 3, h: 9, minH: 4,
    defaults: { items: [], hideDone: false },
    fields: [{ key: 'hideDone', label: 'Hide completed tasks', type: 'checkbox' }],
    render(body, cfg, ctx) {
      if (!Array.isArray(cfg.items)) cfg.items = [];
      const add = el('input', 'todo-add');
      add.type = 'text'; add.placeholder = 'Add a task and press Enter…'; add.maxLength = 140;
      add.setAttribute('aria-label', 'Add a to-do');
      add.setAttribute('aria-label', 'New to-do item'); add.autocomplete = 'off';
      const list = el('div', 'todo-list');
      const foot = el('div', 'todo-foot');
      body.append(add, list, foot);
      body.classList.add('todo-body');

      const draw = () => {
        const items = cfg.items.filter(i => i && typeof i === 'object');
        const open = items.filter(i => !i.done), done = items.filter(i => i.done);
        const rows = [...open, ...(cfg.hideDone ? [] : done)].map(item => {
          const row = el('label', `todo-row${item.done ? ' done' : ''}`);
          const box = el('input'); box.type = 'checkbox'; box.checked = !!item.done;
          box.onchange = () => { item.done = box.checked; ctx.save(); draw(); };
          const del = el('button', 'todo-x');
          del.append(iconNode('close'));
          del.type = 'button'; del.title = 'Delete';
          del.onclick = e => {
            e.preventDefault();
            const at = cfg.items.indexOf(item);
            if (at < 0) return;
            cfg.items.splice(at, 1);
            ctx.save(); draw();
            showUndoToast?.(`Deleted “${item.t}”.`, () => {
              const list = Array.isArray(cfg.items) ? cfg.items : (cfg.items = []);
              list.splice(Math.min(at, list.length), 0, item);
              ctx.save(); draw();
            });
          };
          row.append(box, el('span', 'todo-t', item.t), del);
          box.setAttribute('aria-label', `Mark “${item.t}” as ${item.done ? 'not done' : 'done'}`);
          return row;
        });
        list.replaceChildren(...(rows.length ? rows : [el('p', 'status', cfg.items.length ? 'All done. 🎉' : 'Nothing to do yet.')]));
        foot.replaceChildren(el('span', 'status', `${open.length} to do`));
        if (done.length) {
          const clear = el('button', 'btn small', 'Clear completed');
          clear.onclick = () => {
            const removed = cfg.items.filter(i => i && typeof i === 'object' && i.done);
            cfg.items = cfg.items.filter(i => i && typeof i === 'object' && !i.done);
            ctx.save(); draw();
            showUndoToast?.(`Cleared ${removed.length} completed item${removed.length === 1 ? '' : 's'}.`, () => {
              if (!Array.isArray(cfg.items)) cfg.items = [];
              for (const it of removed) if (!cfg.items.includes(it)) cfg.items.push(it);
              ctx.save(); draw();
            });
          };
          foot.append(clear);
        }
      };
      add.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key !== 'Enter') return;
        const t = add.value.trim();
        if (!t || cfg.items.length >= 200) return;
        cfg.items.push({ id: uid(), t, done: false });
        add.value = '';
        ctx.save(); draw();
      });
      stopKeys(add);
      draw();
      return () => {};
    },
  },

  notes: {
    label: 'Notes', w: 4, minW: 2, h: 8, minH: 3,
    defaults: { text: '' },
    fields: [],
    render(body, cfg, ctx) {
      const ta = el('textarea', 'notes-ta');
      ta.value = String(cfg.text ?? '');
      ta.placeholder = 'Type anything…';
      ta.setAttribute('aria-label', 'Notes text');
      ta.maxLength = 20000;
      ta.spellcheck = true;
      stopKeys(ta);
      ta.addEventListener('input', () => { cfg.text = ta.value; ctx.save(); });
      body.append(ta);
      return () => {};
    },
  },

  links: {
    label: 'Quick links', w: 4, minW: 2, h: 8, minH: 4,
    defaults: { links: [] },
    fields: [],
    render(body, cfg, ctx) {
      if (!Array.isArray(cfg.links)) cfg.links = [];
      const list = el('div', 'ql-list');
      const form = el('div', 'ql-form');
      const name = el('input'), url = el('input'), addBtn = el('button', 'btn small', 'Add');
      name.type = 'text'; name.placeholder = 'Name…'; name.maxLength = 40;
      name.setAttribute('aria-label', 'Link name');
      name.setAttribute('aria-label', 'Link name');
      url.type = 'url'; url.placeholder = 'Link, e.g. classroom.google.com'; url.inputMode = 'url';
      url.setAttribute('aria-label', 'Link address'); url.autocomplete = 'off';
      addBtn.type = 'button';
      form.append(name, url, addBtn);
      body.append(list, form);

      const draw = () => {
        const rows = cfg.links.filter(l => l && typeof l === 'object').map(l => {
          const row = el('div', 'ql-row');
          const a = el('a', 'ql', l.label);
          a.href = normaliseUrl(l.url) || '#'; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = l.url;
          const del = el('button', 'todo-x');
          del.append(iconNode('close'));
          del.type = 'button'; del.title = 'Remove link';
          del.onclick = () => {
            const at = cfg.links.indexOf(l);
            if (at < 0) return;
            cfg.links.splice(at, 1);
            ctx.save(); draw();
            showUndoToast?.(`Removed “${l.label}”.`, () => {
              const list = Array.isArray(cfg.links) ? cfg.links : (cfg.links = []);
              list.splice(Math.min(at, list.length), 0, l);
              ctx.save(); draw();
            });
          };
          row.append(a, del);
          return row;
        });
        list.replaceChildren(...(rows.length ? rows : [el('p', 'status', 'Add the sites you use most.')]));
      };
      const add = () => {
        const href = normaliseUrl(url.value);
        if (!href || cfg.links.length >= 40) { url.classList.add('bad'); return; }
        url.classList.remove('bad');
        cfg.links.push({ id: uid(), label: name.value.trim() || new URL(href).hostname.replace(/^www\./, ''), url: href });
        name.value = url.value = '';
        ctx.save(); draw();
      };
      addBtn.onclick = add;
      for (const input of [name, url]) {
        stopKeys(input);
        input.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
      }
      draw();
      return () => {};
    },
  },
});
