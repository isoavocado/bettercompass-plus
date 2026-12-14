// content/tree.js
// ---- the file tree ----
// One implementation for every file tree in the app: the class resources in the lesson
// window and the School Documentation page. Both get the same polished tree, the same
// chevron and the same slide animation when a folder opens.
//
// The tree is built once and afterwards only shown and hidden — it is never rebuilt on
// click. Rebuilding was what made the documentation tree feel flaky: every click threw
// the DOM away, and the open/closed state and the scroll position went with it.
//
// A node is a folder (type 1, with `children`) or a file (type 4 or 5, with `content`).

// Service data may contain a shared web address. Compass sometimes prefixes it with
// "uri:" (e.g. "uri: https://forms.cloud.microsoft/link"), so strip that first.
// Only HTTP(S) links are safe to open.
function cleanLinkUrl(raw) {
  let u = String(raw ?? '');
  if (u.startsWith('uri:')) u = u.slice(4).trimStart();
  try {
    const url = new URL(u, location.origin);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch { return ''; }
}
function safeResourceUrl(raw) { return cleanLinkUrl(raw); }

const TREE_FILE_ICONS = [
  [/\.pdf$/i, 'reports'],
  [/\.(docx?|odt|rtf)$/i, 'book'],
  [/\.(xlsx?|ods|csv)$/i, 'chart'],
  [/\.(pptx?|odp)$/i, 'window'],
  [/\.(png|jpe?g|gif|webp|bmp|svg)$/i, 'image'],
  [/\.(mp3|wav|ogg|m4a)$/i, 'music'],
  [/\.(txt|md)$/i, 'notes'],
];

// Download a Compass file asset and give it its real name (the server answers with
// the generic "DownloadFile", so a plain window.open loses the extension and name).
async function downloadResource(url, filename) {
  try {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename || 'DownloadFile';
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
  } catch (err) {
    console.error('[Compass Timetable] download failed', err);
  }
}

// The icon that stands for a file: a link for a shared web address, otherwise its type.
function treeFileIcon(node) {
  const content = node?.content ?? {};
  if (content.url && !content.fileAssetId) return iconNode('link');
  const name = String(node?.name || content.filename || '');
  for (const [re, key] of TREE_FILE_ICONS) if (re.test(name)) return iconNode(key);
  return iconNode('download');
}

// The extension of a file, in upper case, for the little chip on its row.
function treeFileExt(node) {
  const name = String(node?.content?.filename || node?.name || '');
  const i = name.lastIndexOf('.');
  if (i < 0) return '';
  const ext = name.slice(i + 1);
  return ext.length <= 5 ? ext.toUpperCase() : '';
}

// Where a file's bytes come from: the signed download endpoint for a stored file,
// or the shared web address for a link.
function treeFileHref(node) {
  const c = node?.content ?? {};
  if (c.fileAssetId) return resourceFileUrl(c.fileAssetId, node.id);
  if (c.uri) return cleanLinkUrl(c.uri);
  if (c.url) return cleanLinkUrl(c.url);
  return '';
}

// Builds a file tree.
//   nodes      - the nodes to show; a folder may carry `children`
//   fileUrl    - (node) => the address a file row links to ('' for no link)
//   fileMeta   - (node) => a short note shown at the end of the row
//   onPick     - (node, kind, event) => false to stop a file link from opening
//   emptyText  - what to show when there is nothing
// Returns { tree, filter, select }.
function buildFileTree(opts = {}) {
  const { nodes = [], fileUrl = null, fileMeta = null, onPick = null, emptyText = 'Nothing here yet.' } = opts;
  const tree = el('div', 'res-tree');
  const rows = new Map();          // node id -> { node, box, mark, body, kids, parent }
  const roots = [];

  const nameOf = n => String(n?.name ?? n?.content?.filename ?? '').trim() || 'Untitled';

  const addFile = (node, parent) => {
    const row = el('div', 'res-file');
    row.dataset.id = String(node.id);
    row.role = 'button';
    row.tabIndex = 0;
    row.append(treeFileIcon(node), el('span', 'res-name', nameOf(node)));
    const ext = treeFileExt(node);
    if (ext) row.append(el('span', 'chip', ext));
    const meta = fileMeta ? (fileMeta(node) || '') : '';
    if (meta) row.append(el('span', 'res-meta', meta));
    // Shared web links open in a new tab; Compass file assets download with their real name.
    const url = fileUrl ? (fileUrl(node) || '') : '';
    const isLink = url && !url.startsWith('/Services/');
    if (url) {
      const btn = el('button', 'btn small', isLink ? 'Open link' : 'Download');
      btn.type = 'button';
      btn.title = isLink ? 'Open ' + nameOf(node) : 'Download ' + nameOf(node);
      btn.onclick = async ev => {
        ev.stopPropagation();
        if (isLink) window.open(url, '_blank', 'noopener');
        else await downloadResource(url, nameOf(node));
      };
      row.append(btn);
    }
    if (onPick && !isLink) {
      row.addEventListener('click', ev => onPick(node, 'file', ev));
      row.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onPick(node, 'file', ev); } });
    } else if (isLink) {
      row.onclick = ev => { ev.stopPropagation(); window.open(url, '_blank', 'noopener'); };
      row.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); window.open(url, '_blank', 'noopener'); } };
    }
    const rec = { node, box: row, mark: row, body: null, kids: [], parent };
    rows.set(node.id, rec);
    return rec;
  };

  const addFolder = (node, depth, parent) => {
    const kids = Array.isArray(node.children) ? node.children : [];
    const box = el('div', 'res-folder');
    box.dataset.id = String(node.id);
    const head = el('button', 'res-head');
    head.type = 'button';
    head.dataset.id = String(node.id);
    const chev = el('span', 'tg-chev');
    chev.append(iconNode('down'));
    head.append(chev, el('span', 'res-name', nameOf(node)), el('span', 'muted res-count', String(kids.length)));
    const body = el('div', 'res-body');
    const open = depth <= 1;                          // the first level starts open
    body.hidden = !open;
    head.setAttribute('aria-expanded', String(open));
    const rec = { node, box, mark: head, body, kids: [], parent };
    rows.set(node.id, rec);
    head.onclick = () => {
      const show = body.hidden;
      head.setAttribute('aria-expanded', String(show));
      slideToggle(body, show);
      onPick?.(node, 'folder', null);
    };
    for (const kid of kids) {
      const child = kid?.type === 1 ? addFolder(kid, depth + 1, rec) : addFile(kid, rec);
      rec.kids.push(child);
      body.append(child.box);
    }
    box.append(head, body);
    return rec;
  };

  for (const n of nodes) {
    if (!n) continue;
    roots.push(n.type === 1 ? addFolder(n, 1, null) : addFile(n, null));
  }
  tree.append(...(roots.length ? roots.map(r => r.box) : [el('p', 'status', emptyText)]));

  // filter(query): keep the files that match and the folders that lead to one.
  const filter = (query) => {
    const q = String(query ?? '').trim().toLowerCase();
    const keep = rec => {
      const self = !q || nameOf(rec.node).toLowerCase().includes(q)
        || String(rec.node?.content?.filename ?? '').toLowerCase().includes(q);
      const below = rec.kids.some(keep);
      const any = !q || self || below;
      rec.box.hidden = !any;
      if (rec.body) {
        const wasOpen = rec.mark.getAttribute('aria-expanded') === 'true';
        rec.body.hidden = q ? !below : !wasOpen;
      }
      return any;
    };
    for (const r of roots) keep(r);
  };

  // select(id): mark one node as the current one.
  const select = id => {
    for (const r of rows.values()) r.mark.classList.toggle('active', r.node.id === id);
  };

  return { tree, filter, select };
}
