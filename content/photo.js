// Full-screen photo viewer with a download button. Click a staff photo (lesson window, classes page) to open it.
let closePhotoViewer = null;

const PHOTO_EXT = { 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const photoBase = name => String(name || 'photo').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'photo';

function triggerDownload(blob, filename) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href; a.download = filename;
  document.documentElement.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}

async function fetchPhoto(url) {
  const res = await netFetch('Photo', url, { credentials: 'same-origin' }, { file: true, noBody: true });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.blob();
}

async function downloadPhoto(url, name) {
  const blob = await fetchPhoto(url);
  triggerDownload(blob, `${photoBase(name)}.${PHOTO_EXT[blob.type] ?? 'jpg'}`);
}

// ---- a minimal .zip writer (files stored, not compressed: photos are already compressed) ----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = bytes => { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

// files: [{ name, data: Uint8Array }] -> Blob
function makeZip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);          // 0x0800 = names are UTF-8
    lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, size, true); lh.setUint32(22, size, true); lh.setUint16(26, name.length, true);
    parts.push(lh.buffer, name, f.data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, size, true); ch.setUint32(24, size, true); ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
    central.push(ch.buffer, name);
    offset += 30 + name.length + size;
  }
  const cdSize = central.reduce((n, c) => n + (c.byteLength ?? c.length), 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}

// Downloads several photos as one .zip. people: [{ name, url }]. Four at a time; ones that fail are skipped and counted.
async function downloadPhotosZip(people, onProgress) {
  const files = [], used = new Set();
  let done = 0, failed = 0, next = 0;
  const worker = async () => {
    while (next < people.length) {
      const p = people[next++];
      try {
        const blob = await fetchPhoto(p.url);
        let name = `${photoBase(p.name)}.${PHOTO_EXT[blob.type] ?? 'jpg'}`;
        for (let n = 2; used.has(name); n++) name = `${photoBase(p.name)}-${n}.${PHOTO_EXT[blob.type] ?? 'jpg'}`;
        used.add(name);
        files.push({ name, data: new Uint8Array(await blob.arrayBuffer()) });
      } catch { failed++; }
      onProgress?.(++done, people.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, people.length) }, worker));
  if (!files.length) throw new Error('none of the photos could be downloaded');
  triggerDownload(makeZip(files), 'staff-photos.zip');
  return { saved: files.length, failed };
}

function openPhotoViewer(url, name, root) {
  closePhotoViewer?.();
  const view = el('div', 'pv');
  view.setAttribute('role', 'dialog');
  view.setAttribute('aria-modal', 'true');
  view.setAttribute('aria-label', name ? `Photo of ${name}` : 'Photo');
  const backdrop = el('div', 'pv-backdrop');
  const fig = el('figure', 'pv-fig');
  const img = document.createElement('img');
  img.className = 'pv-img'; img.alt = name ? `Photo of ${name}` : '';
  const cap = el('figcaption', 'pv-cap', name || '');
  const status = el('p', 'status pv-status');
  const save = el('button', 'btn primary', 'Download');
  const close = el('button', 'btn', 'Close');
  const bar = el('div', 'pv-bar');
  bar.append(save, close);
  fig.append(img, cap, status);
  view.append(backdrop, fig, bar);

  const scope = root?.host ? root : document;
  const previous = scope.activeElement instanceof HTMLElement ? scope.activeElement : null;
  const inerted = root?.host
    ? [...root.children].filter(n => n !== view).map(n => ({ node: n, inert: n.inert }))
    : [];
  const end = () => {
    removeEventListener('keydown', onKey, true);
    closePhotoViewer = null;
    view.remove();
    for (const { node, inert } of inerted) node.inert = inert;
    if (previous?.isConnected) previous.focus();
  };
  function onKey(e) {
    if (e.key === 'Escape') {
      e.stopImmediatePropagation();                         // closes the viewer only, not the window behind it
      e.preventDefault();
      end();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = [...view.querySelectorAll('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')]
      .filter(n => !n.hidden);
    if (!items.length) { e.preventDefault(); view.focus(); return; }
    const active = scope.activeElement;
    const first = items[0], last = items[items.length - 1];
    if (!view.contains(active)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && (active === first || active === view)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  }
  img.onerror = () => { status.textContent = 'This photo could not be loaded.'; save.disabled = true; };
  img.src = url;
  save.onclick = async () => {
    save.disabled = true; status.className = 'status pv-status'; status.textContent = 'Saving…';
    try { await downloadPhoto(url, name); status.textContent = 'Saved to your downloads.'; }
    catch (err) { status.className = 'status error pv-status'; status.textContent = `Couldn't download the photo (${err.message}).`; }
    save.disabled = false;
  };
  close.onclick = backdrop.onclick = end;
  addEventListener('keydown', onKey, true);
  closePhotoViewer = end;
  (root?.host ? root : document.body).append(view);          // inside the extension's shadow root when we have it
  for (const { node } of inerted) node.inert = true;
  view.tabIndex = -1;
  close.focus();
}

// Makes an avatar box open the viewer when it has a real photo.
function makeZoomable(box, url) {
  box.classList.add('zoomable');
  box.title = 'Click to see the photo larger';
  box.tabIndex = 0;
  box.setAttribute('role', 'button');
  const open = e => { e.stopPropagation(); openPhotoViewer(url, box.dataset.name || '', box.getRootNode()); };
  box.addEventListener('click', open);
  box.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(e); } });
}
