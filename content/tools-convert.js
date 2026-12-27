// Unit converter tool: conversion table, pure conversion helpers and panel.
const TOOLS_CONVERT = (() => {
  const html = `
        <div class="grid conv-grid">
          <div class="card">
            <div class="conv-head">
              <h2 class="card-title">Unit converter</h2>
              <div class="cat-pick">
                <label for="convCategory">Category</label>
                <select id="convCategory" class="input"></select>
              </div>
            </div>
            <div class="conv-panels">
              <div class="conv-side">
                <label class="conv-label" for="convFrom">From</label>
                <input class="conv-value" id="convFrom" inputmode="decimal" autocomplete="off" value="1" aria-label="Value to convert from">
                <select id="convFromUnit" class="input conv-unit" aria-label="Convert from unit"></select>
              </div>
              <button class="swap-btn" id="convSwap" type="button" title="Swap units" aria-label="Swap units"><span class="tic" data-ico="swap"></span></button>
              <div class="conv-side">
                <label class="conv-label" for="convTo">To</label>
                <input class="conv-value" id="convTo" inputmode="decimal" autocomplete="off" value="100" aria-label="Value to convert to">
                <select id="convToUnit" class="input conv-unit" aria-label="Convert to unit"></select>
              </div>
            </div>
            <div class="conv-foot">
              <div class="conv-eq" id="convEq" aria-live="polite">1 m = 100 cm</div>
              <button class="btn small" id="convCopy" type="button"><span class="tic" data-ico="copy"></span>Copy</button>
            </div>
          </div>
          <div class="card">
            <h2 class="card-title">Quick reference</h2>
            <div class="ref-list" id="convRefs"></div>
            <div class="tip-box">Australian metric units are listed first. US and imperial units with the same name are labelled, so a cup is 250 mL and a US gallon is not an imperial gallon.</div>
          </div>
        </div>`;

  const TEMP = {
    custom: true,
    toBase: (v, id) => id === 'f' ? (v - 32) * 5 / 9 : id === 'k' ? v - 273.15 : v,
    fromBase: (v, id) => id === 'f' ? v * 9 / 5 + 32 : id === 'k' ? v + 273.15 : v,
  };
  const UNITS = {
    length: {
      name: 'Length', def: ['m', 'cm'],
      units: [
        { id: 'mm', name: 'millimetre (mm)', s: 'mm', f: 0.001 }, { id: 'cm', name: 'centimetre (cm)', s: 'cm', f: 0.01 },
        { id: 'm', name: 'metre (m)', s: 'm', f: 1 }, { id: 'km', name: 'kilometre (km)', s: 'km', f: 1000 },
        { id: 'in', name: 'inch (in)', s: 'in', f: 0.0254 }, { id: 'ft', name: 'foot (ft)', s: 'ft', f: 0.3048 },
        { id: 'yd', name: 'yard (yd)', s: 'yd', f: 0.9144 }, { id: 'mi', name: 'mile (mi)', s: 'mi', f: 1609.344 },
        { id: 'nmi', name: 'nautical mile (nmi)', s: 'nmi', f: 1852 },
      ],
      refs: [[1, 'km', 'mi'], [1, 'm', 'ft'], [1, 'in', 'cm'], [1, 'mi', 'km'], [1, 'yd', 'm']],
    },
    mass: {
      name: 'Mass', def: ['kg', 'g'],
      units: [
        { id: 'mg', name: 'milligram (mg)', s: 'mg', f: 1e-6 }, { id: 'g', name: 'gram (g)', s: 'g', f: 0.001 },
        { id: 'kg', name: 'kilogram (kg)', s: 'kg', f: 1 }, { id: 't', name: 'tonne (t)', s: 't', f: 1000 },
        { id: 'oz', name: 'ounce (oz)', s: 'oz', f: 0.028349523125 }, { id: 'lb', name: 'pound (lb)', s: 'lb', f: 0.45359237 },
        { id: 'st', name: 'stone (st)', s: 'st', f: 6.35029318 },
      ],
      refs: [[1, 'kg', 'lb'], [1, 'lb', 'g'], [1, 'st', 'kg'], [1, 't', 'kg'], [1, 'oz', 'g']],
    },
    temperature: {
      name: 'Temperature', def: ['c', 'f'], ...TEMP,
      units: [
        { id: 'c', name: 'degree Celsius (°C)', s: '°C' }, { id: 'f', name: 'degree Fahrenheit (°F)', s: '°F' },
        { id: 'k', name: 'kelvin (K)', s: 'K' },
      ],
      refs: [[0, 'c', 'f'], [100, 'c', 'f'], [0, 'c', 'k'], [37, 'c', 'f'], [-40, 'c', 'f']],
    },
    speed: {
      name: 'Speed', def: ['kmh', 'ms'],
      units: [
        { id: 'ms', name: 'metre per second (m/s)', s: 'm/s', f: 1 }, { id: 'kmh', name: 'kilometre per hour (km/h)', s: 'km/h', f: 1 / 3.6 },
        { id: 'mph', name: 'mile per hour (mph)', s: 'mph', f: 0.44704 }, { id: 'kn', name: 'knot (kn)', s: 'kn', f: 0.5144444444444445 },
      ],
      refs: [[1, 'kmh', 'ms'], [1, 'ms', 'kmh'], [1, 'mph', 'kmh'], [1, 'kn', 'kmh']],
    },
    area: {
      name: 'Area', def: ['m2', 'ha'],
      units: [
        { id: 'mm2', name: 'square millimetre (mm²)', s: 'mm²', f: 1e-6 }, { id: 'cm2', name: 'square centimetre (cm²)', s: 'cm²', f: 1e-4 },
        { id: 'm2', name: 'square metre (m²)', s: 'm²', f: 1 }, { id: 'ha', name: 'hectare (ha)', s: 'ha', f: 10000 },
        { id: 'km2', name: 'square kilometre (km²)', s: 'km²', f: 1e6 }, { id: 'in2', name: 'square inch (in²)', s: 'in²', f: 0.00064516 },
        { id: 'ft2', name: 'square foot (ft²)', s: 'ft²', f: 0.09290304 }, { id: 'yd2', name: 'square yard (yd²)', s: 'yd²', f: 0.83612736 },
        { id: 'acre', name: 'acre', s: 'acre', f: 4046.8564224 }, { id: 'mi2', name: 'square mile (mi²)', s: 'mi²', f: 2589988.110336 },
      ],
      refs: [[1, 'ha', 'm2'], [1, 'm2', 'cm2'], [1, 'acre', 'ha'], [1, 'km2', 'ha'], [1, 'ft2', 'm2']],
    },
    volume: {
      name: 'Volume and capacity', def: ['l', 'ml'],
      units: [
        { id: 'ml', name: 'millilitre (mL)', s: 'mL', f: 0.001 }, { id: 'cm3', name: 'cubic centimetre (cm³)', s: 'cm³', f: 0.001 },
        { id: 'l', name: 'litre (L)', s: 'L', f: 1 }, { id: 'm3', name: 'cubic metre (m³)', s: 'm³', f: 1000 },
        { id: 'tsp', name: 'teaspoon (5 mL, metric)', s: 'tsp', f: 0.005 }, { id: 'tbsp', name: 'tablespoon (20 mL, Australian)', s: 'tbsp', f: 0.02 },
        { id: 'cup', name: 'cup (250 mL, metric)', s: 'cup', f: 0.25 }, { id: 'flozus', name: 'US fluid ounce', s: 'US fl oz', f: 0.0295735295625 },
        { id: 'pintus', name: 'US pint', s: 'US pt', f: 0.473176473 }, { id: 'galus', name: 'US gallon', s: 'US gal', f: 3.785411784 },
        { id: 'galuk', name: 'imperial gallon', s: 'imp gal', f: 4.54609 },
      ],
      refs: [[1, 'l', 'ml'], [1, 'cup', 'ml'], [1, 'm3', 'l'], [1, 'galus', 'l'], [1, 'tbsp', 'ml']],
    },
    time: {
      name: 'Time', def: ['min', 's'],
      units: [
        { id: 'ms', name: 'millisecond (ms)', s: 'ms', f: 0.001 }, { id: 's', name: 'second (s)', s: 's', f: 1 },
        { id: 'min', name: 'minute (min)', s: 'min', f: 60 }, { id: 'h', name: 'hour (h)', s: 'h', f: 3600 },
        { id: 'day', name: 'day', s: 'day', f: 86400 }, { id: 'week', name: 'week', s: 'week', f: 604800 },
        { id: 'year', name: 'year (365.25 days)', s: 'year', f: 31557600 },
      ],
      refs: [[1, 'h', 'min'], [1, 'day', 'h'], [1, 'week', 'day'], [1, 'min', 's']],
    },
    angle: {
      name: 'Angle', def: ['deg', 'rad'],
      units: [
        { id: 'deg', name: 'degree (°)', s: '°', f: 1 }, { id: 'rad', name: 'radian (rad)', s: 'rad', f: 180 / Math.PI },
        { id: 'grad', name: 'gradian (grad)', s: 'grad', f: 0.9 },
      ],
      refs: [[180, 'deg', 'rad'], [90, 'deg', 'rad'], [1, 'rad', 'deg']],
    },
    energy: {
      name: 'Energy', def: ['kj', 'j'],
      units: [
        { id: 'j', name: 'joule (J)', s: 'J', f: 1 }, { id: 'kj', name: 'kilojoule (kJ)', s: 'kJ', f: 1000 },
        { id: 'mj', name: 'megajoule (MJ)', s: 'MJ', f: 1e6 },
        { id: 'cal', name: 'calorie (cal)', s: 'cal', f: 4.184 }, { id: 'kcal', name: 'kilocalorie (kcal)', s: 'kcal', f: 4184 },
        { id: 'wh', name: 'watt-hour (Wh)', s: 'Wh', f: 3600 }, { id: 'kwh', name: 'kilowatt-hour (kWh)', s: 'kWh', f: 3.6e6 },
        { id: 'ev', name: 'electronvolt (eV)', s: 'eV', f: 1.602176634e-19 },
      ],
      refs: [[1, 'kwh', 'mj'], [1, 'kj', 'cal'], [1, 'kcal', 'kj']],
    },
    data: {
      name: 'Digital data', def: ['mb', 'gb'],
      units: [
        { id: 'bit', name: 'bit', s: 'bit', f: 0.125 }, { id: 'byte', name: 'byte', s: 'B', f: 1 },
        { id: 'kb', name: 'kilobyte (kB, 1000 B)', s: 'kB', f: 1000 }, { id: 'mb', name: 'megabyte (MB)', s: 'MB', f: 1e6 },
        { id: 'gb', name: 'gigabyte (GB)', s: 'GB', f: 1e9 }, { id: 'tb', name: 'terabyte (TB)', s: 'TB', f: 1e12 },
        { id: 'kib', name: 'kibibyte (KiB, 1024 B)', s: 'KiB', f: 1024 }, { id: 'mib', name: 'mebibyte (MiB)', s: 'MiB', f: 1048576 },
        { id: 'gib', name: 'gibibyte (GiB)', s: 'GiB', f: 1073741824 },
      ],
      refs: [[1, 'gb', 'mb'], [1, 'kb', 'byte'], [1, 'kib', 'byte'], [1, 'tb', 'gb'], [1, 'gib', 'mib']],
    },
    pressure: {
      name: 'Pressure', def: ['kpa', 'atm'],
      units: [
        { id: 'pa', name: 'pascal (Pa)', s: 'Pa', f: 1 }, { id: 'kpa', name: 'kilopascal (kPa)', s: 'kPa', f: 1000 },
        { id: 'mpa', name: 'megapascal (MPa)', s: 'MPa', f: 1e6 }, { id: 'bar', name: 'bar', s: 'bar', f: 1e5 },
        { id: 'atm', name: 'atmosphere (atm)', s: 'atm', f: 101325 }, { id: 'mmhg', name: 'millimetre of mercury (mmHg)', s: 'mmHg', f: 133.322387415 },
        { id: 'psi', name: 'pound per square inch (psi)', s: 'psi', f: 6894.757293168 },
      ],
      refs: [[1, 'atm', 'kpa'], [1, 'bar', 'kpa'], [1, 'psi', 'kpa']],
    },
    power: {
      name: 'Power', def: ['w', 'kw'],
      units: [
        { id: 'w', name: 'watt (W)', s: 'W', f: 1 }, { id: 'kw', name: 'kilowatt (kW)', s: 'kW', f: 1000 },
        { id: 'mw', name: 'megawatt (MW)', s: 'MW', f: 1e6 }, { id: 'hp', name: 'horsepower (mechanical)', s: 'hp', f: 745.6998715822702 },
      ],
      refs: [[1, 'kw', 'w'], [1, 'hp', 'kw'], [1, 'mw', 'kw']],
    },
  };
  const CATEGORY_IDS = Object.keys(UNITS);

  function unitOf(catId, unitId) { return UNITS[catId].units.find(u => u.id === unitId); }
  function convertValue(catId, fromId, toId, value) {
    const c = UNITS[catId];
    if (c.custom) return c.fromBase(c.toBase(value, fromId), toId);
    return value * unitOf(catId, fromId).f / unitOf(catId, toId).f;
  }
  function fmtUnit(v, sig = 9) {
    if (Object.is(v, -0)) v = 0;
    if (!Number.isFinite(v)) return '—';
    const a = Math.abs(v);
    if (a !== 0 && (a >= 1e12 || a < 1e-6)) return v.toExponential(5).replace(/\.?0+e/, 'e').replace('e+', 'e');
    return String(Number.parseFloat(v.toPrecision(sig)));
  }
  function sanitise(raw, fallback) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const category = CATEGORY_IDS.includes(src.category) ? src.category : 'length';
    const cat = UNITS[category];
    const ids = cat.units.map(u => u.id);
    return {
      category,
      from: ids.includes(src.from) ? src.from : cat.def[0],
      to: ids.includes(src.to) ? src.to : cat.def[1],
    };
  }

  function mount(root, api) {
    const $ = s => root.querySelector(s);
    const convCat = $('#convCategory'), convFrom = $('#convFrom'), convTo = $('#convTo'), convFromU = $('#convFromUnit'), convToU = $('#convToUnit'), convEq = $('#convEq');
    let last = 'from';

    for (const key of CATEGORY_IDS) {
      const o = document.createElement('option');
      o.value = key; o.textContent = UNITS[key].name; convCat.append(o);
    }
    function fillConvUnits(fromId, toId) {
      const cat = UNITS[api.state.convert.category];
      for (const sel of [convFromU, convToU]) {
        sel.replaceChildren();
        for (const u of cat.units) {
          const o = document.createElement('option');
          o.value = u.id; o.textContent = u.name; sel.append(o);
        }
      }
      convFromU.value = fromId || cat.def[0];
      convToU.value = toId || cat.def[1];
    }
    function updateConvEquation() {
      const cat = UNITS[api.state.convert.category];
      const sym = id => unitOf(api.state.convert.category, id)?.s || id;
      const val = convertValue(api.state.convert.category, convFromU.value, convToU.value, 1);
      convEq.classList.remove('bad');
      convEq.textContent = `1 ${sym(convFromU.value)} = ${fmtUnit(val, 6)} ${sym(convToU.value)}`;
      const refs = $('#convRefs');
      refs.replaceChildren();
      for (const [v, a, b] of cat.refs) {
        const row = el('div', 'ref-row');
        row.append(el('span', '', `${v} ${sym(a)} =`), el('strong', '', `${fmtUnit(convertValue(api.state.convert.category, a, b, v), 6)} ${sym(b)}`));
        refs.append(row);
      }
    }
    function computeConv(direction) {
      last = direction;
      const raw = (direction === 'from' ? convFrom : convTo).value.trim().replace(/,/g, '');
      const num = Number(raw);
      if (raw === '' || !Number.isFinite(num)) {
        convEq.classList.add('bad');
        convEq.textContent = 'Enter a number to convert.';
        return;
      }
      const [a, b] = direction === 'from' ? [convFromU.value, convToU.value] : [convToU.value, convFromU.value];
      const out = convertValue(api.state.convert.category, a, b, num);
      (direction === 'from' ? convTo : convFrom).value = fmtUnit(out);
      updateConvEquation();
    }
    function setConvCategory(id) {
      api.state.convert.category = id;
      fillConvUnits();
      convFrom.value = id === 'temperature' ? '0' : '1';
      convTo.value = fmtUnit(convertValue(id, convFromU.value, convToU.value, Number(convFrom.value)));
      last = 'from';
      api.state.convert.from = convFromU.value; api.state.convert.to = convToU.value;
      api.save();
      updateConvEquation();
    }
    function saveUnits() {
      api.state.convert.from = convFromU.value;
      api.state.convert.to = convToU.value;
      api.save();
    }
    // restore last category and units
    const saved = api.state.convert;
    convCat.value = saved.category;
    fillConvUnits(saved.from, saved.to);
    convFrom.value = saved.category === 'temperature' ? '0' : '1';
    convTo.value = fmtUnit(convertValue(saved.category, convFromU.value, convToU.value, Number(convFrom.value)));
    convFrom.addEventListener('input', () => computeConv('from'));
    convTo.addEventListener('input', () => computeConv('to'));
    convFromU.addEventListener('change', () => { saveUnits(); computeConv('from'); });
    convToU.addEventListener('change', () => { saveUnits(); computeConv('from'); });
    convCat.addEventListener('change', () => setConvCategory(convCat.value));
    $('#convSwap').addEventListener('click', () => {
      const a = convFromU.value; convFromU.value = convToU.value; convToU.value = a;
      saveUnits();
      computeConv(last);
    });
    $('#convCopy').addEventListener('click', () => {
      const cat = api.state.convert.category;
      api.copy(`${convFrom.value} ${unitOf(cat, convFromU.value).s} = ${convTo.value} ${unitOf(cat, convToU.value).s}`);
    });
    updateConvEquation();
    return () => {};
  }

  return { id: 'convert', html, mount, sanitise, UNITS, CATEGORY_IDS, unitOf, convertValue, fmtUnit };
})();
