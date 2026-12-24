const docsUi = { q: '' };     // survives re-renders; set by global search too

// ---- School Documentation (item 14) ----
// Left: the school's document tree. Right: the selected folder's contents / a file preview.
// POST /Services/Wiki.svc/GetSchoolDocumentationNode?sessionstate=readonly  body "{}"
//
// The tree is the shared one (see tree.js) — the same tree the class resources use in the
// lesson window, so it behaves and animates the same way in both places.

// A file that can be shown in the browser as it is: a PDF, an image or plain text.
function docPreviewKind(node) {
  const name = String(node?.content?.filename || node?.name || '').toLowerCase();
  if (/\.pdf$/.test(name)) return 'pdf';
  if (/\.(png|jpe?g|gif|webp|bmp|svg)$/.test(name)) return 'image';
  if (/\.(txt|md|csv|json|xml|log)$/.test(name)) return 'text';
  return '';
}
function docPreviewKindFromType(type) {
  const t = String(type || '').toLowerCase().split(';')[0].trim();
  if (t === 'application/pdf') return 'pdf';
  if (t.startsWith('image/') && !t.includes('svg')) return 'image';
  if (t === 'image/svg+xml' || t.startsWith('text/') || /application\/(json|xml|csv)/.test(t)) return 'text';
  return '';
}

// Centered empty state shown when a folder has no children.
function emptyDocsState() {
  const box = el('div', 'doc-empty');
  const emptyIcon = el('div', 'doc-empty-icon');
  emptyIcon.append(iconNode('folder'));
  box.append(
    emptyIcon,
    el('h3', 'doc-empty-title', 'This folder is empty'),
    el('p', 'doc-empty-sub', 'Documents, forms, and PDFs added to this folder will appear here.')
  );
  return box;
}

function renderSchoolDocs(container) {
  container.classList.add('doc-page-wrap');
  // Keep the page's own margins/max-width instead of the full-bleed page-fill class,
  // so the docs page respects the page width setting.
  container.parentElement?.classList.remove('page-fill');
  const page = el('div', 'doc-page');
  container.append(page);

  const bar = el('header', 'doc-bar');
  const title = el('h2', 'doc-title', 'School documentation');
  const search = el('input', 'doc-search');
  search.type = 'search'; search.placeholder = 'Search files and folders…';
  search.setAttribute('aria-label', 'Search school documentation');
  search.value = docsUi.q;
  bar.append(title, search);
  page.append(bar);

  const body = el('div', 'doc-body');
  page.append(body);

  const treeWrap = el('div', 'doc-tree-wrap');
  const treeHost = el('div', 'doc-tree');
  treeHost.append(el('p', 'status', 'Loading documentation…'));
  treeWrap.append(treeHost);
  const previewWrap = el('div', 'doc-preview-wrap');
  const preview = el('div', 'doc-preview');
  previewWrap.append(preview);
  body.append(treeWrap, previewWrap);

  const breadcrumb = el('div', 'doc-breadcrumb');
  const previewHead = el('header', 'doc-preview-head');
  const previewMeta = el('div', 'doc-preview-meta');
  const previewStage = el('div', 'doc-stage');
  const previewList = el('div', 'doc-list');
  preview.append(breadcrumb, previewHead, previewMeta, previewStage, previewList);

  // one node at a time: fetch it fresh so permissions and the latest tree are always shown
  let dead = false, seq = 0;
  let rootNode = null;           // cached root documentation node
  let selectedId = null;         // the node whose details are shown on the right
  let treeCtl = null;            // the shared tree

  const fetchNode = async () => {
    const res = checkAuth(await netFetch('School docs', '/Services/Wiki.svc/GetSchoolDocumentationNode?sessionstate=readonly', {
      method: 'POST', credentials: 'same-origin',
      headers: { Accept: 'application/json, text/javascript, */*; q=0.01', 'Content-Type': 'application/json; charset=utf-8', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({}),
    }));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json().then(j => j.d ?? j);
  };

  // The preview of a file that can be shown as it is: a PDF, an image or text.
  const showFilePreview = async (node, kind) => {
    if (!kind) { previewStage.replaceChildren(); return; }
    previewStage.replaceChildren(el('p', 'status', 'Loading preview…'));
    const c = node.content ?? {};
    if (!c.fileAssetId) { previewStage.replaceChildren(el('p', 'muted', 'This file is a link, so there is nothing to preview here.')); return; }
    try {
      if (kind === 'text') {
        const { blob, type } = await fetchResourceFile(c.fileAssetId, node.id);
        if (dead) return;
        const actual = docPreviewKindFromType(type);
        if (actual && actual !== 'text') { previewStage.replaceChildren(el('p', 'muted', 'This file is not plain text, so it cannot be shown here. Use Download instead.')); return; }
        const text = await blob.text();
        const pre = el('pre', 'doc-text', text.slice(0, 200000));
        previewStage.replaceChildren(pre);
        return;
      }
      const { url, type } = await getResourceFileUrl(c.fileAssetId, node.id);
      if (dead) return;
      const actual = docPreviewKindFromType(type) || kind;       // trust the reply's MIME type when it is specific
      if (actual === 'pdf') {
        const frame = el('iframe', 'doc-frame');
        frame.src = url;
        frame.title = node.name || 'Preview';
        previewStage.replaceChildren(frame);
      } else if (actual === 'image') {
        const img = el('img', 'doc-image');
        img.src = url;
        img.alt = node.name || '';
        previewStage.replaceChildren(img);
      } else if (actual === 'text') {
        const text = await (await fetch(url)).text();
        if (dead) return;
        previewStage.replaceChildren(el('pre', 'doc-text', text.slice(0, 200000)));
      } else {
        previewStage.replaceChildren(el('p', 'muted', `This file type${type ? ` (${type})` : ''} cannot be shown here. Use Download instead.`));
      }
    } catch (err) {
      if (dead) return;
      previewStage.replaceChildren(el('p', 'status error', `Could not preview this file (${err.message}).`));
    }
  };

  // A row for one file: the name, and its own download button next to it, so it is clear
  // which button belongs to which file.
  const fileRow = (f, opts = {}) => {
    const row = el('div', 'doc-row doc-file');
    const link = !!(f.content?.url && !f.content?.fileAssetId);
    row.append(treeFileIcon(f), el('span', 'doc-name', f.name || f.content?.filename || 'File'));
    const ext = treeFileExt(f);
    if (ext) row.append(el('span', 'chip', ext));
    const up = resourceUploader(f);
    const meta = [up.who ? `Shared by ${up.who}` : '', up.when].filter(Boolean).join(' · ');
    if (meta) row.append(el('span', 'doc-meta', meta));
    if (link) {
      const btn = el('button', 'btn small', 'Open link');
      btn.onclick = e => { e.preventDefault(); const href = cleanLinkUrl(f.content.url ?? f.content.uri); if (href) window.open(href, '_blank', 'noopener'); };
      row.append(btn);
    } else {
      const btn = el('button', 'btn small primary', 'Download');
      btn.onclick = async e => { e.preventDefault(); const href = treeFileHref(f); if (href) await downloadResource(href, f.name || f.content?.filename || 'DownloadFile'); };
      row.append(btn);
    }
    if (opts.onPick) row.onclick = opts.onPick;
    return row;
  };

  const setPreview = node => {
    breadcrumb.replaceChildren();
    previewMeta.replaceChildren();
    previewList.replaceChildren();
    previewStage.replaceChildren();
    if (!node) {
      previewHead.replaceChildren(el('h3', '', 'Select a folder or file.'));
      return;
    }
    breadcrumb.append(el('span', 'doc-crumb', 'School documentation'));
    const isFolder = node.type === 1;
    const title = el('h3', '', node.name || 'Untitled');
    const count = el('span', 'doc-count-pill');
    const sort = el('select', 'doc-sort');
    sort.setAttribute('aria-label', 'Sort files');
    for (const v of [['name', 'Name'], ['date', 'Date'], ['type', 'Type']]) {
      const o = el('option', '', v[1]); o.value = v[0]; sort.append(o);
    }
    sort.value = 'name';
    const right = el('div', 'doc-head-right');
    right.append(count, sort);
    previewHead.replaceChildren(title, right);
    if (isFolder) {
      const kids = node.children ?? [];
      const files = kids.filter(k => k.type !== 1);     // type 1 = folder per the request list
      const folders = kids.filter(k => k.type === 1);
      count.textContent = `${kids.length} item${kids.length !== 1 ? 's' : ''}`;
      if (folders.length) {
        previewList.append(el('h4', 'doc-group', 'Folders'));
        for (const f of folders) {
          const row = el('button', 'doc-row');
          row.append(iconNode('folder'), el('span', '', f.name), el('span', 'doc-count', String((f.children ?? []).length)));
          row.title = `Open ${f.name}`;
          row.onclick = () => {
            treeCtl?.select(f.id);
            // Match the folder's clickable head, not the res-folder wrapper (which has no handler).
            const head = tree.querySelector(`.res-head[data-id="${f.id}"]`);
            if (head) {
              const body = head.parentElement?.querySelector('.res-body');
              if (body?.hidden) head.click();          // expand it in the tree, then it selects itself
            }
          };
          previewList.append(row);
        }
      }
      if (files.length) {
        previewList.append(el('h4', 'doc-group', 'Files'));
        for (const f of files) previewList.append(fileRow(f, { onPick: () => selectFile(f) }));
      }
      if (!files.length && !folders.length) previewList.append(emptyDocsState());
    } else {
      // A file was selected: show who shared it and when, plus a preview where the browser can show it
      const up = resourceUploader(node);
      const meta = [];
      if (up.who) meta.push(`Shared by ${up.who}`);
      if (up.when) meta.push(up.when);
      if (meta.length) previewMeta.append(el('p', 'muted', meta.join(' · ')));
      previewList.append(fileRow(node));
      showFilePreview(node, docPreviewKind(node));
    }
  };

  // Select a folder: show its contents on the right (the tree opens it on its own).
  const selectFolder = f => {
    selectedId = f.id;
    treeCtl?.select(f.id);
    setPreview(f);
  };

  // Select a file: show its details on the right, and highlight it in the tree.
  const selectFile = f => {
    selectedId = f.id;
    treeCtl?.select(f.id);
    setPreview(f);
  };

  const tree = el('div', 'doc-tree');
  treeHost.replaceChildren(tree);

  const load = async () => {
    const mine = ++seq;
    try {
      const node = await fetchNode();
      if (dead || mine !== seq) return;
      rootNode = node;
      const kids = rootNode?.children ?? [];
      treeCtl = buildFileTree({
        nodes: kids,
        fileUrl: treeFileHref,
        fileMeta: node => {
          const up = resourceUploader(node);
          const who = up.who ? `Shared by ${up.who}` : '';
          return [who, up.when].filter(Boolean).join(' · ');
        },
        onPick: (node, kind, ev) => {
          if (kind === 'folder') { selectFolder(node); return true; }
          selectFile(node);
          return false;                          // the right panel shows it instead of opening
        },
        emptyText: 'No documentation folders.',
      });
      tree.replaceChildren(treeCtl.tree);
      if (docsUi.q.trim()) treeCtl.filter(docsUi.q);
      // Recent / Pinned quick-access section at the bottom of the left panel,
      // so the tree column stays balanced when a folder has few items.
      const pinned = el('div', 'doc-pinned-section');
      pinned.append(el('h4', 'doc-pinned-title', 'Recent / Pinned'));
      const rootFiles = (kids ?? []).filter(k => k.type !== 1).slice(0, 6);
      if (rootFiles.length) {
        for (const f of rootFiles) pinned.append(fileRow(f, { onPick: () => selectFile(f) }));
      } else {
        pinned.append(el('p', 'muted doc-pinned-empty', 'No pinned documents.'));
      }
      treeWrap.append(pinned);
      const first = kids.find(k => k?.type === 1) ?? kids[0] ?? null;
      if (first) { selectedId = first.id; treeCtl.select(first.id); setPreview(first); }
      else previewList.replaceChildren(el('p', 'muted', 'No documentation folders.'));
    } catch (err) {
      if (dead || mine !== seq) return;
      treeHost.replaceChildren(el('p', 'status error', `Could not load the documentation tree (${err.message}).`));
    }
  };

  load();
  search.oninput = e => { docsUi.q = e.target.value; treeCtl?.filter(docsUi.q); };   // filter the tree as you type
  return () => { dead = true; releaseResourceFiles(); };
}

// placeholder data so demo mode can answer this service too (item 12)
const DOC_DEMO = {
  id: 1, name: 'School documents', type: 0,
  children: [
    { id: 11, name: 'Policies', type: 1,
      children: [
        { id: 111, name: 'Attendance policy.pdf', type: 4, content: { fileAssetId: 'asset-pol1', filename: 'Attendance policy.pdf' }, createdByUsername: 'Mrs Patel', createdTimestamp: new Date().toISOString() },
        { id: 112, name: 'Behaviour code.docx', type: 4, content: { fileAssetId: 'asset-pol2', filename: 'Behaviour code.docx' }, createdByUsername: 'Mr Nguyen', createdTimestamp: new Date(Date.now() - 864e5).toISOString() },
      ],
    },
    { id: 12, name: 'Curriculum', type: 1,
      children: [
        { id: 121, name: 'Year 8 overview.pdf', type: 4, content: { url: 'https://example.com/curriculum.pdf' }, createdByUsername: 'Head of Learning', createdTimestamp: new Date(Date.now() - 1728e5).toISOString() },
      ],
    },
  ],
};
