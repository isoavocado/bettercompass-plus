// Reports page: your school reports (Reports.svc/GetMyReportsList) and the NAPLAN progression graph (AnalyticsV2.svc/GetLatestGraphsByUserIds).
const svcCache = new Map();
function postService(path, body, ttl = 5 * 60 * 1000, label = healthLabelFor(path)) {
  const key = path + JSON.stringify(body), hit = svcCache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.promise;
  const promise = netFetch(label, path, {
    method: 'POST', credentials: 'same-origin',
    headers: { Accept: 'application/json, text/javascript, */*; q=0.01', 'Content-Type': 'application/json; charset=utf-8', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify(body),
  }).then(async r => {
    checkAuth(r);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json(); return j.d ?? j;
  });
  svcCache.set(key, { at: Date.now(), promise });
  promise.catch(() => svcCache.delete(key));
  return promise;
}

async function getMyReports() {
  const userId = await resolveUserId();
  if (!userId) throw new Error("Couldn't determine your Compass user ID");
  return asList(await postService('/Services/Reports.svc/GetMyReportsList?sessionstate=readonly', { userId: Number(userId), page: 1, start: 0, limit: 50 }, 5 * 60 * 1000, 'Reports list'));
}
async function getAnalyticsGraphs() {
  const userId = await resolveUserId();
  if (!userId) throw new Error("Couldn't determine your Compass user ID");
  return postService('/Services/AnalyticsV2.svc/GetLatestGraphsByUserIds', { userIds: [String(userId)] }, 5 * 60 * 1000, 'NAPLAN graphs');
}

// { cycleId, schoolId, t: "2026 - Semester 1", l: "/Services/Reports/Download?...", canDownload, asyncDownload, ... }
function reportSessionId(value) {
  return typeof value === 'string' && /^[\w-]{8,64}$/.test(value.trim()) ? value.trim() : '';
}
function normaliseReports(list) {
  const rows = Array.isArray(list) ? list : [];
  return rows.filter(r => r && r.cycleId != null && String(r.cycleId).trim() !== '').map(r => ({
    id: `${r.cycleId}|${r.schoolId ?? ''}`, cycleId: r.cycleId, schoolId: String(r.schoolId ?? ''), school: String(r.schoolName ?? r.school ?? ''),
    title: String(r.t ?? r.title ?? r.name ?? `Report ${r.cycleId}`), userId: r.userIdForSchool ?? r.userId ?? '',
    open: typeof r.l === 'string' && r.l.startsWith('/Services/Reports/') ? r.l : '',
    canDownload: !!(r.canDownload ?? r.canDownloadReport),
    asyncDownload: !!(r.asyncDownload ?? r.isAsyncDownload),
    sessionId: reportSessionId(r.generationSessionId ?? r.sessionId),
  }));
}
// Build the download URL for a report. If we don't have a sessionId yet, queue a task
// via LongRunningFileRequest.svc/QueueTask to get one, then build the Download URL.
// Always builds a real /Services/Reports/Download address -- never returns r.open
// (that's the ReportViewer link, used by the separate Open button).
async function reportDownloadUrl(r) {
  if (r?.cycleId == null || String(r.cycleId) === '' || !String(r.schoolId ?? '') || !String(r.userId ?? '')) return '';
  const cycleId = String(r.cycleId), schoolId = String(r.schoolId), userId = String(r.userId);
  const build = sessionId => `/Services/Reports/Download?cycleId=${encodeURIComponent(cycleId)}&schoolId=${encodeURIComponent(schoolId)}&userId=${encodeURIComponent(userId)}&generationSessionId=${encodeURIComponent(sessionId)}`;
  const known = reportSessionId(r.sessionId);
  if (known) return build(known);
  try {
    return build(await queueReportTask({ type: 9, parameters: { cycleId, schoolId, userId } }));
  } catch (err) {
    console.error('[Complus] report queue failed', err);
    return '';
  }
}

// radar graphs: rows of [{key, value}] pairs -> { title, series, min, max, points: [{ name, value }] }
function normaliseGraphs(d) {
  const out = [];
  for (const group of asList(d)) {
    for (const g of group?.Value ?? []) {
      if (g?.type !== 'radar' || !Array.isArray(g.graphData)) continue;
      const field = g.graphSeries?.[0]?.yField?.[0] ?? '', axis = g.graphAxes?.[0] ?? {};
      const points = g.graphData.map(row => {
        const m = Object.fromEntries((Array.isArray(row) ? row : []).map(kv => [kv?.key, kv?.value]));
        return { name: String(m.measureName ?? '').trim(), value: parseFloat(m[field]) };
      }).filter(p => p.name && Number.isFinite(p.value));
      if (points.length < 3) continue;
      const max = Number(axis.maximum), min = Number(axis.minimum);
      out.push({ title: String(g.title || 'Progress'), series: field, min: Number.isFinite(min) ? min : 0, max: Number.isFinite(max) && max > min ? max : Math.max(...points.map(p => p.value)), points });
    }
  }
  return out;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}, text) => {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  if (text != null) n.textContent = text;
  return n;
};

// A radar chart as SVG: rings, one spoke per measure, the filled shape, and the value at each point.
function buildRadar(g) {
  const W = 360, H = 320, cx = W / 2, cy = H / 2 + 6, R = 100, n = g.points.length, rings = 4;
  const ang = i => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const at = (i, f) => [cx + Math.cos(ang(i)) * R * f, cy + Math.sin(ang(i)) * R * f];
  const frac = v => Math.min(1, Math.max(0, (v - g.min) / (g.max - g.min || 1)));
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'radar', role: 'img', 'aria-label': `${g.title}: ${g.points.map(p => `${p.name} ${Math.round(p.value)}`).join(', ')}` });
  for (let r = 1; r <= rings; r++) {
    svg.append(svgEl('polygon', { class: 'radar-ring', points: g.points.map((_, i) => at(i, r / rings).join(',')).join(' ') }));
  }
  g.points.forEach((p, i) => {
    const [x, y] = at(i, 1);
    svg.append(svgEl('line', { class: 'radar-spoke', x1: cx, y1: cy, x2: x, y2: y }));
    const [lx, ly] = at(i, 1.2), c = Math.cos(ang(i));
    svg.append(svgEl('text', { class: 'radar-label', x: lx, y: ly + 4, 'text-anchor': Math.abs(c) < 0.2 ? 'middle' : c > 0 ? 'start' : 'end' }, p.name));
  });
  svg.append(svgEl('polygon', { class: 'radar-shape', points: g.points.map((p, i) => at(i, frac(p.value)).join(',')).join(' ') }));
  g.points.forEach((p, i) => {
    const [x, y] = at(i, frac(p.value));
    const dot = svgEl('circle', { class: 'radar-dot', cx: x, cy: y, r: 4.5 });
    dot.append(svgEl('title', {}, `${p.name}: ${Math.round(p.value)}`));
    svg.append(dot);
  });
  return svg;
}

function buildGraphCard(g) {
  const card = el('section', 'card graph-card');
  card.append(el('h3', 'card-title', g.title));
  if (g.series) card.append(el('p', 'status', g.series));
  const row = el('div', 'graph-row');
  row.append(buildRadar(g));
  const list = el('div', 'graph-list');
  for (const p of [...g.points].sort((a, b) => b.value - a.value)) {
    const item = el('div', 'graph-item');
    const bar = el('i');
    bar.style.width = `${Math.round(((p.value - g.min) / (g.max - g.min || 1)) * 100)}%`;
    const track = el('span', 'graph-bar');
    track.append(bar);
    item.append(el('span', 'graph-name', p.name), el('strong', '', String(Math.round(p.value))), track);
    list.append(item);
  }
  list.append(el('p', 'feed-meta', `The scale runs from ${Math.round(g.min)} to ${Math.round(g.max)}.`));
  row.append(list);
  card.append(row);
  return card;
}

function renderReports(container) {
  let dead = false;
  const page = el('div', 'reports-page');
  const graphs = el('div', 'graphs'), list = el('div', 'rep-list'), status = el('p', 'status');
  status.append(loadingIndicator('Loading…'));
  page.append(graphs, list, status);
  container.append(page);

  getAnalyticsGraphs().then(d => { if (dead) return; graphs.replaceChildren(...normaliseGraphs(d).map(buildGraphCard)); }).catch(() => {});

  getMyReports().then(async (raw) => {
    if (dead) return;
    const reports = normaliseReports(raw);
    // Queue download tasks for reports that don't yet have a sessionId,
    // so the Download button works immediately.
    for (const r of reports) {
      if (r.canDownload && !r.sessionId && !r.open && r.schoolId && r.userId) {
        try {
          r.sessionId = await queueReportTask({ type: 9, parameters: { cycleId: r.cycleId, schoolId: r.schoolId, userId: r.userId } });
        } catch (err) { console.error('[Complus] report queue failed', err); }
      }
    }
    status.textContent = reports.length ? '' : 'No reports have been published for you yet.';
    const byYear = new Map();
    for (const r of reports) {
      const year = /\b(20\d\d)\b/.exec(r.title)?.[1] ?? 'Other';
      if (!byYear.has(year)) byYear.set(year, []);
      byYear.get(year).push(r);
    }
    for (const year of [...byYear.keys()].sort().reverse()) {
      const group = el('section', 'rep-group');
      group.append(el('h3', 'ev-month', year));
      const panel = el('div', 'ev-panel glass');
      for (const r of byYear.get(year)) {
        const row = el('div', 'rep-row');
        row.dataset.searchId = r.id;
        const ic = el('span', 'rep-ic');
        ic.append(iconNode('reports'));
        const main = el('span', 'ev-main');
        main.append(el('span', 'ev-name', r.title), ...(r.school ? [el('span', 'ev-meta', r.school)] : []));
        const actions = el('span', 'rep-actions');
        // The ReportViewer link (`r.open`) is defunct for async reports; offer it only
        // for synchronous downloads where it's the right destination.
        if (r.open && !r.asyncDownload) { const a = el('a', 'btn small', 'Open'); a.href = r.open; a.target = '_blank'; a.rel = 'noopener noreferrer'; actions.append(a); }
        // asyncDownload means the report must be generated first: queue a task for a
        // session id, then hit /Services/Reports/Download with it.
        if (r.canDownload || r.asyncDownload) {
          const a = el('a', 'btn small primary', 'Download');
          a.rel = 'noopener';
          a.onclick = async (ev) => {
            ev.preventDefault();
            a.disabled = true;
            a.textContent = 'Preparing…';
            try {
              const url = await reportDownloadUrl(r);
              if (url) window.open(url, '_blank', 'noopener');
              else a.textContent = 'Failed';
            } finally { a.disabled = false; a.textContent = 'Download'; }
          };
          actions.append(a);
        }
        if (!r.open && !r.canDownload && !r.asyncDownload) actions.append(el('span', 'muted', 'Not available yet'));
        row.append(ic, main, actions);
        panel.append(row);
      }
      group.append(panel);
      list.append(group);
    }
  }).catch(err => { if (!dead) status.textContent = `Could not load your reports (${err.message}).`; });
  return () => { dead = true; };
}
