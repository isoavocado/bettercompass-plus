// Citation generator: source rules, APA 7 and Harvard (author-date) formatters, saved sources and panel.
// The formatter returns structured parts (plain text plus italic ranges) so rich copy can build HTML safely.
const TOOLS_CITE = (() => {
  const html = `
        <div class="grid cite-grid">
          <form class="card" id="citeForm" autocomplete="off">
            <h2 class="card-title">Citation generator</h2>
            <div class="form-row two">
              <div class="field">
                <label for="citeType">Source type</label>
                <select id="citeType">
                  <option value="book">Book</option>
                  <option value="website">Website or webpage</option>
                  <option value="news">Online news article</option>
                  <option value="journal">Journal article</option>
                  <option value="video">Online video</option>
                  <option value="image">Image</option>
                </select>
              </div>
              <div class="field">
                <span class="field-label">Style</span>
                <div class="seg wide" role="group" aria-label="Citation style">
                  <button class="seg-btn active" type="button" data-style="apa7">APA 7</button>
                  <button class="seg-btn" type="button" data-style="harvard">Harvard</button>
                </div>
              </div>
            </div>
            <p class="hint cite-hint">Schools use different Harvard guides. Check your school's guide and edit the entry after pasting.</p>
            <div class="form-row">
              <div class="field">
                <label for="citeAuthors" id="citeAuthorsLabel">Author(s)</label>
                <textarea id="citeAuthors" rows="2" spellcheck="false" maxlength="1200"></textarea>
                <span class="hint" id="citeAuthorsHint">One author per line: Family, Given Names. A line without a comma is an organisation.</span>
              </div>
            </div>
            <div class="form-row two">
              <div class="field">
                <label for="citeYear">Year</label>
                <input class="input" id="citeYear" inputmode="numeric" placeholder="2023" maxlength="4">
              </div>
              <div class="field">
                <span class="field-label">No date</span>
                <label class="check"><input type="checkbox" id="citeNoDate"> Page or work has no date</label>
              </div>
            </div>
            <div class="form-row">
              <div class="field">
                <label for="citeTitle">Title</label>
                <input class="input" id="citeTitle" placeholder="Title of the work" maxlength="300">
              </div>
            </div>
            <div class="form-row two">
              <div class="field">
                <label for="citeContainer" id="citeContainerLabel">Publisher</label>
                <input class="input" id="citeContainer" maxlength="300">
              </div>
              <div class="field" data-for="website news video">
                <span class="field-label">Date (optional)</span>
                <div class="date-pair">
                  <input class="input" id="citeDay" inputmode="numeric" placeholder="Day" aria-label="Day" maxlength="2">
                  <input class="input" id="citeMonth" placeholder="Month" aria-label="Month" maxlength="12">
                </div>
              </div>
            </div>
            <div class="form-row two" data-for="book">
              <div class="field">
                <label for="citeEdition">Edition (optional)</label>
                <input class="input" id="citeEdition" placeholder="2nd" maxlength="40">
              </div>
              <div class="field">
                <label for="citePlace">Place of publication (Harvard only)</label>
                <input class="input" id="citePlace" placeholder="Melbourne" maxlength="300">
              </div>
            </div>
            <div class="form-row three" data-for="journal">
              <div class="field">
                <label for="citeVolume">Volume</label>
                <input class="input" id="citeVolume" inputmode="numeric" maxlength="20">
              </div>
              <div class="field">
                <label for="citeIssue">Issue (optional)</label>
                <input class="input" id="citeIssue" inputmode="numeric" maxlength="20">
              </div>
              <div class="field">
                <label for="citePages">Pages (optional)</label>
                <input class="input" id="citePages" placeholder="245–260" maxlength="40">
              </div>
            </div>
            <div class="form-row two">
              <div class="field">
                <label for="citeUrl" id="citeUrlLabel">URL or DOI (optional)</label>
                <input class="input" id="citeUrl" placeholder="https://…" maxlength="300">
              </div>
              <div class="field" data-for="website image video">
                <label for="citeAccessed">Accessed date (Harvard only)</label>
                <input class="input" id="citeAccessed" maxlength="60">
              </div>
            </div>
            <div class="form-actions">
              <button class="btn" id="citeClear" type="button">Clear form</button>
              <button class="btn primary" id="citeSave" type="button"><span class="tic" data-ico="save"></span>Save citation</button>
            </div>
          </form>
          <div class="col">
            <div class="card">
              <div class="card-head">
                <h2 class="card-title">Preview</h2>
                <span class="chip" id="citeStyleChip">APA 7</span>
              </div>
              <div id="citePreview"></div>
              <div class="intext" id="citeInText" hidden></div>
              <div class="preview-actions">
                <button class="btn primary" id="citeCopyRef" type="button"><span class="tic" data-ico="copy"></span>Copy reference</button>
                <button class="btn" id="citeCopyInText" type="button">Copy in-text</button>
                <button class="btn" id="citeEdit" type="button"><span class="tic" data-ico="edit"></span>Edit</button>
              </div>
              <p class="hint" id="citeHint">Italics are kept when you paste into Word or Google Docs.</p>
            </div>
            <div class="card">
              <div class="card-head">
                <h2 class="card-title">Saved citations</h2>
                <span class="chip" id="citeSavedCount">0</span>
              </div>
              <div class="saved-list" id="citeSaved"></div>
            </div>
          </div>
        </div>`;

  const CITE_TYPES = {
    book: { label: 'Book', authorsLabel: 'Author(s)', authorsHint: 'One author per line: Family, Given Names. A line without a comma is an organisation.', containerLabel: 'Publisher', urlLabel: 'URL or DOI (optional)', placeholderUrl: 'https://…', needAuthor: true, needUrl: false, needContainer: false },
    website: { label: 'Website or webpage', authorsLabel: 'Author or organisation (optional)', authorsHint: 'One author per line. Leave empty if the page has no author.', containerLabel: 'Site name', urlLabel: 'URL', placeholderUrl: 'https://…', needAuthor: false, needUrl: true, needContainer: false },
    news: { label: 'Online news article', authorsLabel: 'Author(s)', authorsHint: 'One author per line: Family, Given Names. A line without a comma is an organisation.', containerLabel: 'Newspaper or site', urlLabel: 'URL', placeholderUrl: 'https://…', needAuthor: true, needUrl: true, needContainer: false },
    journal: { label: 'Journal article', authorsLabel: 'Author(s)', authorsHint: 'One author per line: Family, Given Names. A line without a comma is an organisation.', containerLabel: 'Journal name', urlLabel: 'DOI or URL (optional)', placeholderUrl: '10.1000/abcd', needAuthor: true, needUrl: false, needContainer: true },
    video: { label: 'Online video', authorsLabel: 'Channel or uploader', authorsHint: 'One author per line. A line without a comma is an organisation.', containerLabel: 'Platform', urlLabel: 'URL', placeholderUrl: 'https://…', needAuthor: true, needUrl: true, needContainer: false },
    image: { label: 'Image', authorsLabel: 'Creator (optional)', authorsHint: 'One author per line. Leave empty if you cannot find a creator.', containerLabel: 'Source site', urlLabel: 'URL', placeholderUrl: 'https://…', needAuthor: false, needUrl: true, needContainer: false },
  };
  const CITE_FIELDS = ['authors', 'year', 'noDate', 'title', 'container', 'day', 'month', 'edition', 'place', 'volume', 'issue', 'pages', 'url', 'accessed'];
  const CITE_STRING_FIELDS = CITE_FIELDS.filter(k => k !== 'noDate');
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const todayLong = () => new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
  const escHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function monthName(raw) {
    const v = String(raw || '').trim();
    if (!v) return '';
    if (/^\d{1,2}$/.test(v)) {
      const n = Number(v);
      return n >= 1 && n <= 12 ? MONTHS[n - 1] : '';
    }
    const low = v.toLowerCase();
    const found = MONTHS.find(m => m.toLowerCase() === low || m.toLowerCase().slice(0, 3) === low);
    return found || v.charAt(0).toUpperCase() + v.slice(1);
  }
  function fullDay(f) {
    const month = monthName(f.month);
    const day = String(f.day || '').trim().replace(/[^0-9]/g, '');
    return [month, day].filter(Boolean).join(' ');
  }
  function parseCiteAuthors(raw) {
    return String(raw || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(line => {
      const comma = line.indexOf(',');
      if (comma < 0) return { org: line };
      const family = line.slice(0, comma).trim();
      const given = line.slice(comma + 1).trim();
      return { family, given, initials: initialsOf(given) };
    }).filter(a => a.org || a.family);
  }
  function initialsOf(given) {
    return String(given || '').split(/\s+/).filter(Boolean).map(w => w.split('-').map(p => p ? p[0].toUpperCase() + '.' : '').join('-')).join(' ');
  }
  function apaAuthorList(list) {
    const one = a => a.org ? a.org : (a.initials ? `${a.family}, ${a.initials}` : a.family);
    const names = list.map(one);
    if (names.length === 1) return names[0];
    if (names.length === 2) return `${names[0]}, & ${names[1]}`;
    if (names.length <= 20) return `${names.slice(0, -1).join(', ')}, & ${names[names.length - 1]}`;
    return `${names.slice(0, 19).join(', ')}, … ${names[names.length - 1]}`;
  }
  function harvardAuthorList(list) {
    const one = a => a.org ? a.org : (a.initials ? `${a.family}, ${a.initials}` : a.family);
    const names = list.map(one);
    if (names.length === 1) return names[0];
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  }
  const surname = a => a.org ? a.org : a.family;
  const apaLead = names => names ? (names.endsWith('.') ? names + ' ' : names + '. ') : '';
  function cleanCiteUrl(url) {
    const u = String(url || '').trim();
    if (!u) return '';
    if (/^10\./.test(u)) return 'https://doi.org/' + u;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u) && /^www\./i.test(u)) return 'https://' + u;
    return u;
  }
  function normalizeEdition(raw, style) {
    const base = String(raw || '').trim().replace(/\s*(ed\.?|edn\.?|edition)$/i, '').trim();
    if (!base) return '';
    return `${base} ${style === 'apa7' ? 'ed.' : 'edn.'}`;
  }
  function shortTitle(title) {
    return String(title || '').trim().split(/\s+/).slice(0, 4).join(' ') || 'Untitled';
  }
  function buildCitation(type, style, f) {
    const cfg = CITE_TYPES[type];
    if (!cfg) return { ok: false, message: 'Choose a source type.' };
    const authors = parseCiteAuthors(f.authors);
    if (!f.title) return { ok: false, message: 'Add a title.' };
    if (!f.noDate && !f.year) return { ok: false, message: 'Add a year, or tick No date.' };
    if (!f.noDate && !/^\d{4}$/.test(f.year)) return { ok: false, message: 'Use a four-digit year, or tick No date.' };
    if (cfg.needAuthor && !authors.length) return { ok: false, message: 'Add an author or organisation.' };
    if (cfg.needContainer && !f.container) return { ok: false, message: type === 'journal' ? 'Add the journal name.' : 'Add the source name.' };
    if (cfg.needUrl && !f.url) return { ok: false, message: 'Add the URL.' };
    const year = f.noDate ? 'n.d.' : f.year;
    const url = cleanCiteUrl(f.url);
    const accessed = f.accessed || todayLong();
    const md = fullDay(f);
    const fullDate = md && !f.noDate ? `${f.year}, ${md}` : year;
    const parts = [];
    const T = text => ({ text });
    const I = text => ({ text, italic: true });
    let inText = '';
    let narrative = '';
    const surnames = authors.map(surname);

    if (style === 'apa7') {
      const names = authors.length ? apaAuthorList(authors) : '';
      if (type === 'book') {
        const ed = normalizeEdition(f.edition, 'apa7');
        parts.push(T(`${apaLead(names)}(${year}). `), I(f.title), T(`${ed ? ` (${ed})` : ''}. `));
        if (f.container) parts.push(T(`${f.container}.`));
        if (url) parts.push(T(`${f.container ? ' ' : ''}${url}`));
      } else if (type === 'website') {
        if (names) parts.push(T(`${apaLead(names)}(${fullDate}). `), I(f.title), T('. '));
        else parts.push(I(f.title), T(`. (${fullDate}). `));
        if (f.container && f.container.toLowerCase() !== names.toLowerCase()) parts.push(T(`${f.container}. `));
        parts.push(T(url));
      } else if (type === 'news') {
        parts.push(T(`${apaLead(names)}(${fullDate}). `), T(`${f.title}. `));
        if (f.container) parts.push(I(f.container), T('. '));
        parts.push(T(url));
      } else if (type === 'journal') {
        parts.push(T(`${apaLead(names)}(${year}). `), T(`${f.title}. `));
        let journal = f.container;
        if (f.volume) journal += `, ${f.volume}`;
        parts.push(I(journal));
        if (f.issue) parts.push(T(`(${f.issue})`));
        if (f.pages) parts.push(T(`, ${f.pages}. `));
        else parts.push(T('. '));
        if (url) parts.push(T(url));
      } else if (type === 'video') {
        parts.push(T(`${apaLead(names)}(${fullDate}). `), I(f.title), T(' [Video]. '));
        if (f.container) parts.push(T(`${f.container}. `));
        parts.push(T(url));
      } else if (type === 'image') {
        if (names) parts.push(T(`${apaLead(names)}(${year}). `), I(f.title), T(' [Image]. '));
        else parts.push(I(f.title), T(` [Image]. (${year}). `));
        if (f.container) parts.push(T(`${f.container}. `));
        parts.push(T(url));
      }
      if (surnames.length === 0) {
        const st = `“${shortTitle(f.title)}”`;
        inText = `(${st}, ${year})`; narrative = `${st} (${year})`;
      } else if (surnames.length === 1) {
        inText = `(${surnames[0]}, ${year})`; narrative = `${surnames[0]} (${year})`;
      } else if (surnames.length === 2) {
        inText = `(${surnames[0]} & ${surnames[1]}, ${year})`; narrative = `${surnames[0]} and ${surnames[1]} (${year})`;
      } else {
        inText = `(${surnames[0]} et al., ${year})`; narrative = `${surnames[0]} et al. (${year})`;
      }
    } else {
      const names = authors.length ? harvardAuthorList(authors) : '';
      if (type === 'book') {
        const ed = normalizeEdition(f.edition, 'harvard');
        parts.push(T(`${names} (${year}) `), I(f.title), T('. '));
        if (ed) parts.push(T(`${ed} `));
        const pub = [f.place, f.container].filter(Boolean).join(': ');
        if (pub) parts.push(T(`${pub}.`));
        if (url) parts.push(T(`${pub ? ' ' : ''}${url}.`));
      } else if (type === 'website') {
        if (names) parts.push(T(`${names} (${year}) `), I(f.title), T('. '));
        else parts.push(I(f.title), T(` (${year}) `));
        parts.push(T(`Available at: ${url} (Accessed: ${accessed}).`));
      } else if (type === 'news') {
        parts.push(T(`${names} (${year}) '${f.title}', `));
        if (f.container) parts.push(I(f.container), T(md ? `, ${md}. ` : '. '));
        else if (md) parts.push(T(`${md}. `));
        parts.push(T(`Available at: ${url}.`));
      } else if (type === 'journal') {
        let journal = f.container;
        if (f.volume) journal += `, ${f.volume}`;
        if (f.issue) journal += `(${f.issue})`;
        parts.push(T(`${names} (${year}) '${f.title}', `), I(journal), T(f.pages ? `, pp. ${f.pages}.` : '.'));
        if (url) parts.push(T(/^10\./.test(f.url) ? ` doi: ${f.url}.` : ` Available at: ${url}.`));
      } else if (type === 'video') {
        parts.push(T(`${names} (${year}) `), I(f.title), T(` [Online video]. Available at: ${url} (Accessed: ${accessed}).`));
      } else if (type === 'image') {
        if (names) parts.push(T(`${names} (${year}) `), I(f.title), T(` [Image]. Available at: ${url} (Accessed: ${accessed}).`));
        else parts.push(I(f.title), T(` (${year}) [Image]. Available at: ${url} (Accessed: ${accessed}).`));
      }
      if (surnames.length === 0) {
        const st = `‘${shortTitle(f.title)}’`;
        inText = `(${st}, ${year})`; narrative = `${st} (${year})`;
      } else if (surnames.length === 1) {
        inText = `(${surnames[0]}, ${year})`; narrative = `${surnames[0]} (${year})`;
      } else if (surnames.length === 2) {
        inText = `(${surnames[0]} and ${surnames[1]}, ${year})`; narrative = `${surnames[0]} and ${surnames[1]} (${year})`;
      } else if (surnames.length <= 4) {
        const list = surnames.slice(0, -1).join(', ') + ' and ' + surnames[surnames.length - 1];
        inText = `(${list}, ${year})`; narrative = `${list} (${year})`;
      } else {
        inText = `(${surnames[0]} et al., ${year})`; narrative = `${surnames[0]} et al. (${year})`;
      }
    }
    const plain = parts.map(p => p.text).join('').replace(/\s+/g, ' ').trim();
    const html = parts.map(p => p.italic ? `<em>${escHtml(p.text)}</em>` : escHtml(p.text)).join('');
    return { ok: true, parts, plain, html, inText, narrative };
  }

  function sanitiseFields(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const out = {};
    for (const k of CITE_STRING_FIELDS) {
      const v = typeof src[k] === 'string' ? src[k].trim() : '';
      if (k === 'authors') {
        out.authors = v.split(/\r?\n/).map(s => s.trim().slice(0, 80)).filter(Boolean).slice(0, 20).join('\n');
      } else if (k === 'title' || k === 'container' || k === 'place') out[k] = v.slice(0, 300);
      else out[k] = v.slice(0, 60);
    }
    out.noDate = src.noDate === true;
    return out;
  }
  function sanitise(raw, fallback) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const style = src.style === 'harvard' || src.style === 'apa7' ? src.style : 'apa7';
    const history = (Array.isArray(src.history) ? src.history : []).filter(item => {
      if (!item || typeof item !== 'object') return false;
      if (!Object.prototype.hasOwnProperty.call(CITE_TYPES, item.type)) return false;
      const f = item.fields && typeof item.fields === 'object' ? item.fields : {};
      return typeof f.title === 'string' && f.title.trim() !== '' && (f.noDate === true || (typeof f.year === 'string' && f.year.trim() !== ''));
    }).slice(0, 20).map((item, i) => {
      const fields = sanitiseFields(item.fields);
      return {
        id: typeof item.id === 'string' && item.id.trim() ? item.id.slice(0, 40) : `saved-${i}`,
        type: item.type, fields,
        savedAt: Number.isFinite(Number(item.savedAt)) ? Number(item.savedAt) : 0,
      };
    });
    return { style, history };
  }

  function mount(root, api) {
    const $ = s => root.querySelector(s);
    const $$ = s => [...root.querySelectorAll(s)];
    const citeState = { type: 'book', style: api.state.cite.style === 'harvard' ? 'harvard' : 'apa7', editing: false, editedText: '', loadedId: null, current: null };
    let idSeq = 0;
    const citeEl = id => $('#cite' + id[0].toUpperCase() + id.slice(1));
    const saved = () => api.state.cite.history;

    function readCiteFields() {
      const f = {};
      for (const k of CITE_FIELDS) {
        if (k === 'noDate') f[k] = $('#citeNoDate').checked;
        else f[k] = (citeEl(k).value || '').trim();
      }
      return f;
    }
    function writeCiteFields(f) {
      const src = { ...f };
      if (!src.accessed) src.accessed = todayLong();
      for (const k of CITE_FIELDS) {
        if (k === 'noDate') $('#citeNoDate').checked = !!src[k];
        else citeEl(k).value = src[k] || '';
      }
    }
    function updateCiteTypeUI() {
      const cfg = CITE_TYPES[citeState.type];
      $('#citeAuthorsLabel').textContent = cfg.authorsLabel;
      $('#citeAuthorsHint').textContent = cfg.authorsHint;
      $('#citeContainerLabel').textContent = cfg.containerLabel;
      $('#citeUrlLabel').textContent = cfg.urlLabel;
      citeEl('url').placeholder = cfg.placeholderUrl;
      for (const node of $$('#citeForm [data-for]')) node.hidden = !node.dataset.for.split(' ').includes(citeState.type);
      for (const b of $$('#citeForm .seg-btn[data-style]')) {
        const on = b.dataset.style === citeState.style;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      }
      $('#citeStyleChip').textContent = citeState.style === 'apa7' ? 'APA 7' : 'Harvard';
    }
    function renderCitation() {
      updateCiteTypeUI();
      const f = readCiteFields();
      const res = buildCitation(citeState.type, citeState.style, f);
      citeState.current = res;
      const preview = $('#citePreview');
      const inText = $('#citeInText');
      const copyRef = $('#citeCopyRef'), copyInText = $('#citeCopyInText'), editBtn = $('#citeEdit'), saveBtn = $('#citeSave');
      preview.replaceChildren();
      if (!res.ok) {
        citeState.editing = false;
        preview.className = 'cite-incomplete';
        preview.insertAdjacentHTML('beforeend', api.iconHtml('info'));
        preview.append(el('span', '', res.message));
        inText.hidden = true;
        copyRef.disabled = true; copyInText.disabled = true; editBtn.disabled = true; saveBtn.disabled = true;
        editBtn.lastChild.textContent = 'Edit';
        $('#citeHint').textContent = 'Complete the missing details to copy or save this citation.';
        saveBtn.lastChild.textContent = citeState.loadedId ? 'Save changes' : 'Save citation';
        return;
      }
      preview.className = '';
      copyRef.disabled = false; copyInText.disabled = false; editBtn.disabled = false; saveBtn.disabled = false;
      saveBtn.lastChild.textContent = citeState.loadedId ? 'Save changes' : 'Save citation';
      if (citeState.editing) {
        const ta = document.createElement('textarea');
        ta.className = 'edit-box'; ta.id = 'citeEditBox'; ta.value = citeState.editedText;
        ta.setAttribute('aria-label', 'Edit citation text');
        ta.addEventListener('input', () => { citeState.editedText = ta.value; });
        preview.append(ta);
        editBtn.lastChild.textContent = 'Reset';
        editBtn.firstElementChild?.replaceWith(iconNode('reset'));
        $('#citeHint').textContent = 'Copying uses your edited text (plain text, italics removed). Reset returns to the generated entry.';
      } else {
        const div = el('div', 'cite-ref');
        for (const p of res.parts) {
          if (p.italic) div.append(el('em', '', p.text));
          else div.append(document.createTextNode(p.text));
        }
        preview.append(div);
        editBtn.lastChild.textContent = 'Edit';
        editBtn.firstElementChild?.replaceWith(iconNode('edit'));
        $('#citeHint').textContent = 'Italics are kept when you paste into Word or Google Docs.';
      }
      inText.hidden = false;
      inText.replaceChildren();
      const row1 = el('div'); row1.append(el('span', '', 'In-text'), el('strong', '', res.inText));
      const row2 = el('div'); row2.append(el('span', '', 'Narrative'), el('strong', '', res.narrative));
      inText.append(row1, row2);
    }
    function renderSaved() {
      const wrap = $('#citeSaved');
      wrap.replaceChildren();
      const items = saved();
      $('#citeSavedCount').textContent = String(items.length);
      if (!items.length) {
        wrap.append(el('p', 'muted empty-note', 'Saved citations appear here.'));
        return;
      }
      for (const item of items) {
        const row = el('div', 'saved-row');
        const main = el('div', 'saved-main');
        main.append(el('span', 'saved-title', item.fields.title || 'Untitled'));
        const firstAuthor = parseCiteAuthors(item.fields.authors)[0];
        main.append(el('span', 'saved-meta', `${CITE_TYPES[item.type].label} · ${firstAuthor ? surname(firstAuthor) : 'No author'} · ${item.fields.noDate ? 'n.d.' : (item.fields.year || 'No year')}`));
        const actions = el('div', 'saved-actions');
        const copyBtn = el('button', 'icon-action');
        copyBtn.type = 'button'; copyBtn.title = 'Copy reference';
        copyBtn.setAttribute('aria-label', `Copy saved citation: ${item.fields.title}`);
        copyBtn.insertAdjacentHTML('beforeend', api.iconHtml('copy'));
        copyBtn.addEventListener('click', () => {
          const r = buildCitation(item.type, citeState.style, item.fields);
          if (!r.ok) { api.toast(r.message); return; }
          api.copy(r.plain, r.html);
        });
        const loadBtn = el('button', 'btn small ghost', 'Load');
        loadBtn.type = 'button';
        loadBtn.addEventListener('click', () => {
          citeState.type = item.type; citeState.loadedId = item.id; citeState.editing = false;
          $('#citeType').value = item.type; writeCiteFields(item.fields); renderCitation();
          api.toast('Loaded into the form');
        });
        const delBtn = el('button', 'icon-action danger');
        delBtn.type = 'button'; delBtn.title = 'Delete saved citation';
        delBtn.setAttribute('aria-label', `Delete saved citation: ${item.fields.title}`);
        delBtn.insertAdjacentHTML('beforeend', api.iconHtml('trash'));
        delBtn.addEventListener('click', () => {
          const list = api.state.cite.history;
          const i = list.findIndex(x => x.id === item.id);
          if (i >= 0) list.splice(i, 1);
          if (citeState.loadedId === item.id) { citeState.loadedId = null; renderCitation(); }
          api.save();
          renderSaved(); api.toast('Saved citation deleted');
        });
        actions.append(copyBtn, loadBtn, delBtn);
        row.append(main, actions);
        wrap.append(row);
      }
    }
    function citeInputChanged() {
      if (citeState.editing) { citeState.editing = false; citeState.editedText = ''; }
      renderCitation();
    }
    function startNew() {
      citeState.loadedId = null; citeState.editing = false; citeState.editedText = '';
      writeCiteFields({ authors: '', year: '', noDate: false, title: '', container: '', day: '', month: '', edition: '', place: '', volume: '', issue: '', pages: '', url: '', accessed: todayLong() });
      renderCitation();
    }
    let saveTimer = 0;
    $('#citeForm').addEventListener('submit', e => e.preventDefault());
    $('#citeForm').addEventListener('input', e => {
      if (e.target.id === 'citeEditBox') return;
      citeInputChanged();
    });
    $('#citeType').addEventListener('change', e => { citeState.type = e.target.value; citeInputChanged(); });
    for (const b of $$('#citeForm .seg-btn[data-style]')) b.addEventListener('click', () => {
      citeState.style = b.dataset.style; api.state.cite.style = citeState.style; api.save(); citeInputChanged();
    });
    $('#citeClear').addEventListener('click', () => { startNew(); citeEl('authors').focus(); });
    $('#citeCopyRef').addEventListener('click', () => {
      const r = citeState.current;
      if (!r || !r.ok) { api.toast(r ? r.message : 'Complete the missing details first.'); return; }
      if (citeState.editing) api.copy(citeState.editedText || r.plain);
      else api.copy(r.plain, r.html);
    });
    $('#citeCopyInText').addEventListener('click', () => {
      const r = citeState.current;
      if (!r || !r.ok) { api.toast(r ? r.message : 'Complete the missing details first.'); return; }
      api.copy(r.inText);
    });
    $('#citeEdit').addEventListener('click', () => {
      const r = citeState.current;
      if (!r || !r.ok) return;
      if (citeState.editing) { citeState.editing = false; citeState.editedText = ''; }
      else { citeState.editing = true; citeState.editedText = r.plain; }
      renderCitation();
      if (citeState.editing) $('#citeEditBox')?.focus();
    });
    $('#citeSave').addEventListener('click', () => {
      const r = citeState.current;
      if (!r || !r.ok) { api.toast(r ? r.message : 'Complete the missing details first.'); return; }
      const fields = sanitiseFields(readCiteFields());
      const list = api.state.cite.history;
      if (citeState.loadedId) {
        const item = list.find(x => x.id === citeState.loadedId);
        if (item) { item.type = citeState.type; item.fields = fields; item.savedAt = Date.now(); api.toast('Changes saved'); }
        else { citeState.loadedId = `c${Date.now().toString(36)}${++idSeq}`; list.unshift({ id: citeState.loadedId, type: citeState.type, fields, savedAt: Date.now() }); api.toast('Citation saved'); }
      } else {
        const item = { id: `c${Date.now().toString(36)}${++idSeq}`, type: citeState.type, fields, savedAt: Date.now() };
        list.unshift(item);
        citeState.loadedId = item.id;
        if (list.length > 20) list.length = 20;
        api.toast('Citation saved');
      }
      api.save();
      renderCitation();
      renderSaved();
    });
    $('#citeType').value = citeState.type;
    startNew();
    renderSaved();
    return () => { clearTimeout(saveTimer); };
  }

  return { id: 'cite', html, mount, sanitise, CITE_TYPES, CITE_FIELDS, buildCitation, sanitiseFields };
})();
