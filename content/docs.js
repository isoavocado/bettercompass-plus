// ---- School Documentation (item 14) ----
// Left: the school's document tree. Right: the selected folder's contents / a file preview.
// POST /Services/Wiki.svc/GetSchoolDocumentationNode?sessionstate=readonly  body "{}"
function renderSchoolDocs(container) {
  const page = el('div', 'doc-page');
  container.append(page);

  const bar = el('header', 'doc-bar');
  const title = el('h2', 'doc-title', 'School documentation');
  const search = el('input', 'doc-search');
  search.type = 'search'; search.placeholder = 'Search files and folders…';
  bar.append(title, search);
  page.append(bar);

  const body = el('div', 'doc-body');
  page.append(body);

  const treeWrap = el('div', 'doc-tree-wrap');
  const tree = el('div', 'doc-tree');
  tree.append(el('p', 'status', 'Loading documentation…'));
  treeWrap.append(tree);
  const previewWrap = el('div', 'doc-preview-wrap');
  const preview = el('div', 'doc-preview');
  preview.append(el('p', 'muted', 'Select a folder or file.'));
  previewWrap.append(preview);
  body.append(treeWrap, previewWrap);

  const breadcrumb = el('div', 'doc-breadcrumb');
  preview.append(breadcrumb);
  const previewHead = el('header', 'doc-preview-head');
  const openBtn = el('button', 'btn small', 'Open link'); openBtn.hidden = true;
  previewHead.append(openBtn);
  preview.append(previewHead);
  const previewList = el('div', 'doc-list');
  preview.append(previewList);

  // one node at a time: fetch it fresh so permissions and the latest tree are always shown
  let dead = false, seq = 0;
  let rootNode = null;           // cached root documentation node
  let expanded = new Set();      // folder IDs currently expanded in the tree
  let selectedId = null;         // the folder whose contents are shown in the preview

  const fetchNode = async id => {
    const res = checkAuth(await fetch('/Services/Wiki.svc/GetSchoolDocumentationNode?sessionstate=readonly', {
      method: 'POST', credentials: 'same-origin',
      headers: { Accept: 'application/json, text/javascript, */*; q=0.01', 'Content-Type': 'application/json; charset=utf-8', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({}),
    }));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json().then(j => j.d ?? j);
  };

  const setPreview = node => {
    breadcrumb.replaceChildren();
    previewList.replaceChildren();
    openBtn.hidden = true;
    if (!node) { previewList.append(el('p', 'muted', 'Nothing here.')); return; }
    breadcrumb.append(el('span', 'doc-crumb', 'School documentation'));
    const isFolder = node.type === 1;
    previewHead.replaceChildren(el('h3', '', node.name));
    if (isFolder) {
      const kids = node.children ?? [];
      const files = kids.filter(k => k.type !== 1);     // type 1 = folder per the request list
      const folders = kids.filter(k => k.type === 1);
      if (folders.length) {
        previewList.append(el('h4', 'doc-group', 'Folders'));
        for (const f of folders) {
          const row = el('button', 'doc-row');
          row.append(iconNode('folder'), el('span', '', f.name), el('span', 'doc-count', String((f.children ?? []).length)));
          row.title = `Open ${f.name}`;
          row.onclick = () => { selectFolder(f); };
          previewList.append(row);
        }
      }
      if (files.length) {
        previewList.append(el('h4', 'doc-group', 'Files'));
        for (const f of files) {
          const row = el('a', 'doc-row doc-file');
          row.target = '_blank'; row.rel = 'noopener noreferrer';
          row.append(iconNode('link'), el('span', '', f.name), el('span', 'doc-meta', f.content ? f.content.filename || '' : ''));
          row.href = f.content?.url ? f.content.url : (f.content?.fileAssetId ? resourceFileUrl(f.content.fileAssetId, f.id) : '#');
          if (!f.content?.url) row.setAttribute('download', f.content?.filename || f.name || '');
          previewList.append(row);
          if (f.content?.url) openBtn.hidden = false;
        }
      }
      if (!files.length && !folders.length) previewList.append(el('p', 'muted', 'This folder is empty.'));
    } else {
      // A file was selected: show who shared it and when, plus a download/open link
      const up = resourceUploader(node);
      const meta = [];
      if (up.who) meta.push(`Shared by ${up.who}`);
      if (up.when) meta.push(up.when);
      if (meta.length) previewList.append(el('p', 'muted', meta.join(' · ')));
      const row = el('a', 'doc-row doc-file');
      row.target = '_blank'; row.rel = 'noopener noreferrer';
      row.append(iconNode('link'), el('span', '', node.name));
      row.href = node.content?.url ? node.content.url : (node.content?.fileAssetId ? resourceFileUrl(node.content.fileAssetId, node.id) : '#');
      if (!node.content?.url) row.setAttribute('download', node.content?.filename || node.name || '');
      previewList.append(row);
      if (node.content?.url) openBtn.hidden = false;
    }
  };

  // Select a folder: toggle it open/closed, animate the children, show its contents in the preview
  const selectFolder = async f => {
    const wasExpanded = expanded.has(f.id);
    if (wasExpanded) expanded.delete(f.id); else expanded.add(f.id);
    buildTree(tree, rootNode);
    setPreview(f);
    // animate the clicked folder's children sliding open/closed
    const n = tree.querySelector(`[data-id="${f.id}"]`);
    if (n) {
      const ch = n.querySelector('.doc-children');
      if (ch && expanded.has(f.id)) {
        ch.hidden = true;
        ch.offsetHeight; // force reflow so slideToggle starts from 0
        slideToggle(ch, true);
      }
    }
  };

  // Select a file: show its details in the preview, and highlight it in the tree
  const selectFile = f => {
    selectedId = f.id;
    buildTree(tree, rootNode);
    setPreview(f);
  };

  const load = async id => {
    const mine = ++seq;
    if (id === 0 && !rootNode) {
      tree.replaceChildren(el('p', 'status', 'Loading documentation…'));
    }
    try {
      const node = id === 0 ? await fetchNode(0) : await fetchNode(id);
      if (dead || mine !== seq) return;
      if (id === 0) { rootNode = node; expanded.clear(); selectedId = null; }
      breadcrumb.replaceChildren(el('span', 'doc-crumb', 'School documentation'));
      buildTree(tree, rootNode);
      const target = id === 0 ? (rootNode.children?.[0] ?? null) : node;
      if (target) { selectedId = target.id; setPreview(target); }
      else previewList.replaceChildren(el('p', 'muted', 'No documentation folders.'));
    } catch (err) {
      if (dead || mine !== seq) return;
      tree.replaceChildren(el('p', 'status error', `Could not load the documentation tree (${err.message}).`));
    }
  };

  const buildTree = (wrap, node) => {
    wrap.replaceChildren();
    const kids = (node.children ?? []);
    for (const f of kids) {
      const box = el('div', 'doc-node');
      const head = el('button', 'doc-head');
      head.type = 'button';
      const isFolder = f.type === 1;
      const isExpanded = expanded.has(f.id);
      const chev = el('span', 'doc-chev');
      if (isFolder) {
        chev.append(iconNode('down'));           // same V glyph for both states
        if (isExpanded) chev.classList.add('doc-chev-open'); // rotated open via CSS
      }
      const isSelected = selectedId === f.id;
      head.append(chev, el('span', '', f.name));
      if (isSelected) head.classList.add('active');
      head.onclick = () => {
        if (isFolder) selectFolder(f);
        else selectFile(f);
      };
      box.append(head);
      box.dataset.id = f.id;                    // so selectFolder can find this node after rebuild
      wrap.append(box);
      if (isFolder && f.children) {
        const childrenWrap = el('div', 'doc-children');
        childrenWrap.style.paddingLeft = '18px';
        childrenWrap.hidden = !isExpanded;      // hidden until expanded
        buildTree(childrenWrap, f);
        box.append(childrenWrap);
      }
    }
    if (!kids.length && wrap.children.length === 0) wrap.append(el('p', 'muted', 'No sub-folders.'));
  };

  load(0);           // 0 asks Compass for the root school documentation node
  search.oninput = e => {   // client-side filter of whatever tree we have loaded
    const q = e.target.value.toLowerCase();
    for (const row of [...previewWrap.querySelectorAll('.doc-row')]) row.hidden = !row.textContent.toLowerCase().includes(q);
    for (const head of [...tree.querySelectorAll('.doc-head')]) head.hidden = !head.textContent.toLowerCase().includes(q);
  };
  return () => { dead = true; };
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