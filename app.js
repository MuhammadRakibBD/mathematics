/* Mathematics website: routing, rendering, editor and editor login. */
{
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean = s => String(s).replace(/\s+/g, ' ').trim();
let backend = null, fileEdits = {}, localPics = {};
let baseCounts = [], baseChapterCount = 0, baseSecs = [];
let DATA = null, overrides = {}, db = null, assets = null, canEdit = false, editing = null, srcMode = false, plain = null;
const MATH_ATTR = ['display','stretchy','form','mathvariant','width','columnalign','accent','accentunder','fence','separator','lspace','rspace','linethickness','rowspacing','columnspacing','movablelimits','largeop','symmetric','minsize','maxsize','scriptlevel','displaystyle','notation','open','close','separators','align','rowalign','columnlines','rowlines','frame','height','depth','voffset','data-w','loading','type','start'];
const sanitize = h => window.DOMPurify ? DOMPurify.sanitize(h, {ADD_ATTR: MATH_ATTR, FORBID_TAGS: ['style','script','iframe','form','input']}) : null;

const toast = (m, ms = 2600) => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), ms); };

// ---------- content with editor overrides ----------
const ov = id => overrides[id] || null;
const ovHtml = (id, base) => { const o = ov(id); if (o && typeof o.html === 'string') { const s = sanitize(o.html); if (s !== null) return s; } return base; };
const ovTitle = (id, base) => { const o = ov(id); if (o && typeof o.title === 'string' && o.title.trim()) { const s = sanitize(o.title); if (s !== null) return s; } return base; };

// Numbers (1.2, 1.3 ...) are calculated from position, so inserting a page renumbers the ones after it.
// Courses that start with a number are sorted alphabetically; others (e.g. "About the author") stay first.
const numbered = c => /^\s*\d/.test(c.title);
const sortKey = c => String((ov(c.id)?.title) || c.title).replace(/<[^>]*>/g, '').replace(/^[\s\d.]+/, '').toLowerCase();
const courseList = () => { const all = DATA.chapters.filter(c => !isDel(c.id)); return [...all.filter(c => !numbered(c)), ...all.filter(numbered).sort((a, b) => sortKey(a).localeCompare(sortKey(b)))]; };
const courseNo = c => courseList().filter(numbered).indexOf(c) + 1;
const secNo = s => {
  if (!s || !s.cid) return '';
  const c = DATA.chapters[+s.cid.slice(1)];
  if (s.isSub) { const par = c.sections.find(x => x.id === s.parentId); return secNo(par) + '.' + (kidsOf(c, par).indexOf(s) + 1); }
  return courseNo(c) + '.' + (visSections(c).indexOf(s) + 1);
};
const renumC = (h, c) => numbered(c) && /^\s*\d/.test(h) ? h.replace(/^\s*\d+/, courseNo(c)) : h;
const renumS = (h, s) => /^\s*\d/.test(h) ? h.replace(/^\s*\d+(?:\.\d+)*/, secNo(s)) : h;
const chTitle = c => renumC(ovTitle(c.id, c.title), c);
const chShort = c => renumC(ov(c.id)?.title ? ovTitle(c.id, c.title) : c.short, c);
const secTitle = s => renumS(ovTitle(s.id, s.title), s);
const secShort = s => renumS(ov(s.id)?.title ? ovTitle(s.id, s.title).split(':')[0] : s.short, s);

const firstImg = c => { for (const h of [ovHtml(c.id, c.intro), ...visSections(c).map(s => ovHtml(s.id, s.html))]) { const m = h.match(/<img[^>]+src="([^"]+)"/); if (m) return m[1]; } return null; };
const textOf = h => { const d = document.createElement('div'); d.innerHTML = h; return clean(d.textContent); };

// ---------- views ----------
function home() {
  window.LiveFigures?.unmount();
  const s = DATA.site;
  const shown = courseList();
  const hbar = canEdit ? `<div style="max-width:1240px;margin:16px auto 0;padding:0 max(5vw,16px);display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" data-act="addcourse" type="button">＋ Add course</button>${deletedIds().some(x => /^c\d+$/.test(x)) ? '<button class="btn" data-act="restore" type="button">Restore deleted courses…</button>' : ''}</div>` : '';
  app.innerHTML = `<section class="hero"><div class="in"><h1>${esc(s.title)}</h1><p>${esc(s.tagline)} · ${esc(s.author)}</p><p class="note" style="color:#cfe0f3;margin-top:10px">${shown.length - 1} courses · ${shown.reduce((n, c) => n + visSections(c).length, 0)} sections · interactive figures marked ▶ live</p></div></section>${hbar}
  <div class="grid">${shown.map(c => { const im = firstImg(c); const t = clean(chShort(c)); const n = visSections(c).length;
    return `<a class="cc" href="#${c.id}"><div class="th${im ? '' : ' none'}" ${im ? `style="background-image:url('${esc(im)}')"` : ''}>${im ? '' : '∑'}</div><div class="tx"><h2>${t}</h2><p>${n ? n + ' sections' : (c.sections.length ? 'No sections yet' : (DATA.chapters.indexOf(c) >= baseChapterCount ? 'New course' : 'About the author'))}</p></div></a>`; }).join('')}</div>`;
}

function side(c, activeId) {
  const links = `<a href="#${c.id}" class="${activeId === c.id ? 'on' : ''}">Overview</a>` + flat(c).map(s => `<a href="#${s.id}" class="${activeId === s.id ? 'on' : ''}"${s.isSub ? ' style="padding-left:26px;font-size:13px"' : ''}>${clean(secShort(s))}${window.LiveFigures?.has(s.id) ? '<span class="lv" title="Has an interactive figure"> ▶ live</span>' : ''}</a>`).join('');
  const others = courseList().filter(x => x !== c).map(x => `<a href="#${x.id}">${clean(chShort(x))}</a>`).join('');
  return `<aside class="side"><h3>${clean(chShort(c))}</h3>${links}<details><summary>Other courses</summary>${others}</details></aside>`;
}

function page(c, s) {
  const id = s ? s.id : c.id;
  const isEd = editing === id;
  const title = s ? secTitle(s) : chTitle(c);
  const body = s ? ovHtml(s.id, s.html) : ovHtml(c.id, c.intro);
  const fl = flat(c);
  const idx = s ? fl.indexOf(s) : -1;
  const prev = s ? (idx > 0 ? fl[idx - 1] : null) : null;
  const next = s ? fl[idx + 1] : fl[0];
  const par = s && s.isSub ? c.sections.find(x => x.id === s.parentId) : null;
  const crumb = `<nav class="crumb"><a href="#home">Home</a><span>›</span>${s ? `<a href="#${c.id}">${clean(chShort(c))}</a><span>›</span>${par ? `<a href="#${par.id}">${clean(secShort(par))}</a><span>›</span>` : ''}<span>${clean(secShort(s))}</span>` : `<span>${clean(chShort(c))}</span>`}</nav>`;
  const ci = DATA.chapters.indexOf(c);
  const eb = (act, label) => `<button class="btn" data-act="${act}" type="button">${label}</button>`;
  let extra = '';
  if ((ci >= baseChapterCount || baseCounts[ci] > 0) && !(s && s.isSub)) extra += eb('addsec', '＋ Add section');
  if (s && !s.isSub) extra += eb('addsub', '＋ Add subsection');
  if (s) extra += eb('delitem', s.isSub ? 'Delete this subsection' : 'Delete this section');
  if (!s && ci >= baseChapterCount) extra += eb('delitem', 'Delete this course');
  if (!s && deletedIds().some(x => x.startsWith('c' + ci + '-s'))) extra += eb('restore', 'Restore deleted…');
  const edBtn = canEdit && !isEd ? `<div class="bar"><button class="btn pri" data-act="edit">✎ Edit this page</button>${extra}${ov(id) ? '<span class="note">This page has been edited.</span>' : ''}</div>` : '';
  const tools = isEd ? toolbar(!!ov(id)) : '';
  const kids = !s ? visSections(c) : (s.isSub ? [] : kidsOf(c, s));
  const list = kids.length ? `<ol class="list">${kids.map(x => `<li><a href="#${x.id}"><b>${esc((clean(secShort(x)).match(/^[\d.]+/) || [''])[0])}</b><span>${clean(secShort(x)).replace(/^[\d.]+\s*/, '')}</span></a></li>`).join('')}</ol>` : '';
  const content = isEd && srcMode
    ? `<textarea class="src" id="srcBox" spellcheck="false" aria-label="Page HTML">${esc(body)}</textarea>`
    : `<div class="doc" id="docBody"${isEd ? ' contenteditable="true"' : ''}>${body}</div>`;
  app.innerHTML = `<div class="wrap">${side(c, id)}<div>${crumb}${edBtn}${tools}<article class="paper${isEd ? ' editing' : ''}">
    <div class="ttl ${s ? 'h2' : 'h1'}" id="ttl"${isEd ? ' contenteditable="true"' : ''}>${title}</div>${content}${list}</article>
    <nav class="pn">${prev ? `<a href="#${prev.id}"><small>Previous</small>${clean(secShort(prev))}</a>` : ''}${next ? `<a class="r" href="#${next.id}"><small>Next</small>${clean(secShort(next))}</a>` : ''}</nav></div></div>`;
  sizeImgs(); wrapTables();
  if (window.LiveFigures) { if (!isEd) LiveFigures.mount(document.getElementById('docBody'), id); else LiveFigures.unmount(); }
}

function toolbar(hasEdit) {
  const b = (act, label, t) => `<button class="btn" data-act="${act}" title="${t || label}" type="button">${label}</button>`;
  return `<div class="tools" role="toolbar" aria-label="Editing tools">
    ${srcMode ? '' : b('bold', '<b>B</b>', 'Bold') + b('italic', '<i>I</i>', 'Italic') + b('underline', '<u>U</u>', 'Underline') + '<span class="sep"></span>' +
    b('h3', 'Subheading') + b('p', 'Paragraph') + b('ul', '• List') + b('ol', '1. List') + b('link', 'Link') + '<span class="sep"></span>' +
    b('img', '🖼 Insert picture', 'Insert a picture at the cursor') + b('undo', '↶', 'Undo') + b('redo', '↷', 'Redo') + '<span class="sep"></span>'}
    ${b('src', srcMode ? 'Visual editor' : 'HTML', 'Edit the HTML source (formulas, tables)')}
    ${hasEdit ? b('reset', 'Restore original') : ''}
    <span style="flex:1"></span>${b('cancel', 'Cancel')}<button class="btn pri" data-act="save" type="button">Save</button></div>`;
}

function sizeImgs() { app.querySelectorAll('.doc img').forEach(i => { const k = i.getAttribute('src'), u = localPics[k]; if (u) { i.dataset.gh = k; i.src = u; } }); app.querySelectorAll('.doc img[data-w]').forEach(i => { i.style.width = (parseFloat(i.dataset.w) * 96) + 'px'; }); }
function wrapTables() { app.querySelectorAll('.doc table').forEach(t => { if (!t.parentElement.classList.contains('tw')) { const w = document.createElement('div'); w.className = 'tw'; t.before(w); w.appendChild(t); } }); }

function searchView(q) {
  window.LiveFigures?.unmount();
  if (!plain) plain = courseList().flatMap(c => [{c, s: null, id: c.id, t: clean(chShort(c)), x: textOf(ovHtml(c.id, c.intro))}, ...flat(c).map(s => ({c, s, id: s.id, t: clean(secShort(s)), x: textOf(ovHtml(s.id, s.html))}))]);
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = plain.filter(p => terms.every(t => (p.t + ' ' + p.x).toLowerCase().includes(t))).slice(0, 60);
  const snip = p => { const i = p.x.toLowerCase().indexOf(terms[0]); return i < 0 ? p.x.slice(0, 160) : '…' + p.x.slice(Math.max(0, i - 60), i + 120) + '…'; };
  app.innerHTML = `<div class="wrap" style="grid-template-columns:minmax(0,1fr);max-width:960px"><article class="paper"><div class="ttl h1">Search: ${esc(q)}</div>
    <p class="note">${hits.length} result${hits.length === 1 ? '' : 's'}</p>
    <ul class="list">${hits.map(p => `<li class="hit"><a href="#${p.id}" style="display:block"><b style="display:block">${p.t}${p.s ? ' — <span style="color:#667">' + clean(chShort(p.c)) + '</span>' : ''}</b><p>${esc(snip(p))}</p></a></li>`).join('')}</ul></article></div>`;
}

function route() {
  if (!DATA) return;
  const h = location.hash.slice(1);
  const qv = document.getElementById('q').value.trim();
  if (h === 'search' && qv) { searchView(qv); return; }
  let m = h.match(/^c(\d+)-s(\d+)-u(\d+)$/), c, s;
  if (m) { c = DATA.chapters[+m[1]]; s = c && c.subs.find(x => x.id === h); if (c && s && !hidden(c, s)) { page(c, s); return; } }
  m = h.match(/^c(\d+)-s(\d+)$/);
  if (m) { c = DATA.chapters[+m[1]]; s = c && c.sections.find(x => x.id === h); if (c && s && !hidden(c, s)) { page(c, s); return; } }
  m = h.match(/^c(\d+)$/);
  if (m && (c = DATA.chapters[+m[1]]) && !isDel(c.id)) { page(c, null); return; }
  home();
}
window.addEventListener('hashchange', () => { if (editing && !confirmLeave()) return; editing = null; srcMode = false; route(); scrollTo(0, 0); });
function confirmLeave() { toast('Your unsaved edits were discarded.'); return true; }

let qT; document.getElementById('q').addEventListener('input', e => { clearTimeout(qT); qT = setTimeout(() => { if (e.target.value.trim()) { if (location.hash !== '#search') location.hash = 'search'; else route(); } }, 250); });


// ---------- Google search suggestions ----------
{
  const box = document.getElementById('googleSearchBox');
  const input = document.getElementById('googleQ');
  const panel = document.getElementById('googleResults');
  let timer = null, controller = null, suggestions = [];
  const searchUrl = q => 'https://www.google.com/search?q=' + encodeURIComponent(q);
  const render = (items, query) => {
    suggestions = items;
    const rows = items.map((item, i) => `<a role="option" href="${searchUrl(item)}" target="_blank" rel="noopener noreferrer" data-index="${i}"><span aria-hidden="true">⌕</span><span>${esc(item)}</span></a>`).join('');
    panel.innerHTML = `<div class="ghead">Google suggestions</div>${rows || ''}<a class="gfoot" href="${searchUrl(query)}" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">↗</span><span>Search Google for “${esc(query)}”</span></a>`;
    box.classList.add('open');
  };
  const load = async query => {
    if (controller) controller.abort();
    controller = new AbortController();
    try {
      const url = 'https://suggestqueries.google.com/complete/search?client=firefox&q=' + encodeURIComponent(query);
      const response = await fetch(url, {signal: controller.signal, headers: {Accept: 'application/json'}});
      if (!response.ok) throw new Error('Google suggestions unavailable');
      const data = await response.json();
      if (input.value.trim() !== query) return;
      render(Array.isArray(data[1]) ? data[1].slice(0, 8) : [], query);
    } catch (error) {
      if (error.name !== 'AbortError' && input.value.trim() === query) {
        panel.innerHTML = `<a href="${searchUrl(query)}" target="_blank" rel="noopener noreferrer"><span>↗</span><span>Search Google for “${esc(query)}”</span></a>`;
        box.classList.add('open');
      }
    }
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const query = input.value.trim();
    if (!query) { panel.innerHTML = ''; box.classList.remove('open'); return; }
    // Show a working Google search link immediately; autocomplete is optional.
    render([], query);
    timer = setTimeout(() => load(query), 180);
  });
  input.addEventListener('keydown', event => {
    // Let the browser submit the surrounding GET form on Enter.
    if (event.key === 'Escape') { box.classList.remove('open'); input.blur(); }
  });
  document.addEventListener('click', event => {
    if (!box.contains(event.target)) box.classList.remove('open');
  });
  box.addEventListener('mouseenter', () => { if (input.value.trim() && panel.innerHTML) box.classList.add('open'); });
}

// ---------- editing ----------
let savedRange = null, selImg = null;
const curId = () => location.hash.slice(1);
const keepSel = () => { const s = getSelection(); if (s.rangeCount && app.querySelector('#docBody')?.contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange(); };
document.addEventListener('selectionchange', () => { if (editing && !srcMode) keepSel(); });

function currentHtml() { return srcMode ? document.getElementById('srcBox').value : document.getElementById('docBody').innerHTML; }
function startEdit() { editing = curId(); srcMode = false; route(); }
function stopEdit() { closePop(); editing = null; srcMode = false; route(); }

app.addEventListener('mousedown', e => { if (e.target.closest('.tools button')) e.preventDefault(); });
app.addEventListener('click', async e => {
  const btn = e.target.closest('[data-act]');
  const img = e.target.closest('.editing .doc img');
  if (img && !srcMode) { e.preventDefault(); imgPop(img); return; }
  if (!btn) return;
  const a = btn.dataset.act;
  const ex = (c, v) => document.execCommand(c, false, v);
  if (a === 'edit') return startEdit();
  if (a === 'addsec') return addSection();
  if (a === 'addsub') return addSubsection();
  if (a === 'addcourse') return addCourse();
  if (a === 'delitem') return deleteItem();
  if (a === 'restore') return restoreDialog((curId().match(/^c(\d+)/) || [0, 'courses'])[1]);
  if (a === 'cancel') { stopEdit(); return; }
  if (a === 'bold' || a === 'italic' || a === 'underline' || a === 'undo' || a === 'redo') return ex(a);
  if (a === 'h3') return ex('formatBlock', 'h3');
  if (a === 'p') return ex('formatBlock', 'p');
  if (a === 'ul') return ex('insertUnorderedList');
  if (a === 'ol') return ex('insertOrderedList');
  if (a === 'link') { const r = savedRange; const u = await ask('Link address', 'https://'); if (u && /^https:\/\//.test(u)) { restore(r); ex('createLink', u); } else if (u) toast('Use an address that starts with https://'); return; }
  if (a === 'img') { pickImage((url, path) => { restore(savedRange); ex('insertHTML', `<p><img src="${esc(url)}"${path ? ` data-gh="${esc(path)}"` : ''} data-w="5.5" alt=""></p>`); sizeImgs(); }); return; }
  if (a === 'src') { const h = currentHtml(), t = document.getElementById('ttl').innerHTML; srcMode = !srcMode; overridesDraft(h, t); return; }
  if (a === 'reset') { if (await ask('Restore the original text and pictures from the document for this page? Type YES to confirm.', '') === 'YES') { try { const id = editing; if (backend === 'github') { await ghEdits(cur => { delete cur[id]; }, `Restore original ${id} (by ${gh.login})`); delete fileEdits[id]; } else await db.doc('edits/' + id).delete(); delete overrides[id]; plain = null; toast('Original restored.'); stopEdit(); } catch (err) { toast('Could not restore: ' + (err.message || err)); } } return; }
  if (a === 'save') return save();
});

// keep a draft while switching between visual and HTML modes
let draft = null;
function overridesDraft(html, title) { draft = {html, title}; const id = editing; const keep = overrides[id]; overrides[id] = {html, title}; route(); if (keep) overrides[id] = keep; else delete overrides[id]; draft = null; }

function restore(r) { const d = document.getElementById('docBody'); if (!d) return; d.focus(); if (r) { const s = getSelection(); s.removeAllRanges(); s.addRange(r); } }

async function save() {
  if (!backend) { toast('Sign in as an editor to save changes.'); return; }
  const html = sanitize(fixGh(currentHtml())), title = sanitize(document.getElementById('ttl').innerHTML);
  if (html === null) { toast('The editor is still loading, try again in a moment.'); return; }
  const id = editing, btn = app.querySelector('[data-act=save]'); btn.disabled = true; btn.textContent = 'Saving…';
  try {
    const val = {id, html, title, at: Date.now()};
    if (backend === 'github') { val.by = gh.login; await ghEdits(cur => { cur[id] = val; }, `Edit ${id} (by ${gh.login})`); fileEdits[id] = val; }
    else await db.doc('edits/' + id).set(val);
    overrides[id] = val; plain = null; toast(backend === 'github' ? 'Saved to GitHub. Visitors see it after the site refreshes (about 1–2 minutes).' : 'Saved. Everyone now sees the new version.', 5000); stopEdit(); }
  catch (err) { btn.disabled = false; btn.textContent = 'Save'; toast('Could not save: ' + (err.message || err), 5000); }
}

// pictures
const fileIn = document.getElementById('file');
let onPicked = null;
function pickImage(cb) { if (!assets && backend !== 'github') { toast('Picture uploads are only available to editors of this website.'); return; } onPicked = cb; fileIn.value = ''; fileIn.click(); }
fileIn.addEventListener('change', async () => {
  const f = fileIn.files[0]; if (!f || !onPicked) return;
  toast('Uploading picture…');
  try {
    if (backend === 'github') { const path = await ghUpload(f); const url = URL.createObjectURL(f); localPics[path] = url; onPicked(url, path); }
    else { const r = await assets.upload(f); onPicked(r.url || '/_blob/' + r.id); }
    toast('Picture added. Remember to Save.'); }
  catch (err) { toast('Upload failed: ' + (err.message || err), 5000); }
  onPicked = null;
});
let pop = null;
function closePop() { pop?.remove(); pop = null; selImg?.classList.remove('sel'); selImg = null; }
function imgPop(img) {
  closePop(); selImg = img; img.classList.add('sel');
  pop = document.createElement('div'); pop.className = 'pop';
  pop.innerHTML = `<button class="btn" data-p="rep">Replace picture…</button><button class="btn" data-p="s">Small</button><button class="btn" data-p="m">Medium</button><button class="btn" data-p="l">Full width</button><button class="btn" data-p="alt">Description</button><button class="btn" data-p="del">Remove</button><button class="btn" data-p="x">Close</button>`;
  document.body.appendChild(pop);
  const r = img.getBoundingClientRect();
  pop.style.left = Math.max(8, Math.min(r.left + scrollX, innerWidth - 340)) + 'px';
  pop.style.top = (r.top + scrollY + Math.min(r.height, 60)) + 'px';
  pop.addEventListener('click', async e => {
    const p = e.target.closest('[data-p]')?.dataset.p; if (!p) return;
    if (p === 'rep') { const target = img; pickImage((url, path) => { target.src = url; if (path) target.dataset.gh = path; else delete target.dataset.gh; }); }
    if (p === 's') { img.dataset.w = '3'; sizeImgs(); }
    if (p === 'm') { img.dataset.w = '4.5'; sizeImgs(); }
    if (p === 'l') { img.dataset.w = '6.5'; sizeImgs(); }
    if (p === 'alt') { const v = await ask('Picture description (for screen readers)', img.alt || ''); if (v !== null) img.alt = v; }
    if (p === 'del') { const par = img.parentElement; img.remove(); if (par && par.tagName === 'P' && !par.textContent.trim() && !par.children.length) par.remove(); }
    closePop();
  });
}
document.addEventListener('click', e => { if (pop && !pop.contains(e.target) && !e.target.closest('.editing .doc img')) closePop(); });

function ask(q, v) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = `<div role="dialog" aria-modal="true"><h4></h4><input type="text"><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-a="n">Cancel</button><button class="btn pri" data-a="y">OK</button></div></div>`;
    d.querySelector('h4').textContent = q; const i = d.querySelector('input'); i.value = v;
    document.body.appendChild(d); i.focus();
    const done = r => { d.remove(); res(r); };
    d.addEventListener('click', e => { const a = e.target.dataset.a; if (a === 'y') done(i.value.trim()); if (a === 'n' || e.target === d) done(null); });
    i.addEventListener('keydown', e => { if (e.key === 'Enter') done(i.value.trim()); if (e.key === 'Escape') done(null); });
  });
}
window.addEventListener('beforeunload', e => { if (editing) { e.preventDefault(); e.returnValue = ''; } });

// ---------- add / delete / restore pages from the website ----------
// Everything is saved in edits.json under these keys:
//   _courses  new courses            _added  new sections
//   _subs     new subsections        _deleted  ids of hidden pages (can be restored)
//   _order    display order of sections (per course) and subsections (per section)
const listOf = k => Array.isArray(fileEdits[k]) ? fileEdits[k] : [];
const addedList = () => listOf('_added');
const deletedIds = () => listOf('_deleted');
const isDel = id => deletedIds().includes(id);
const visSections = c => c.sections.filter(s => !isDel(s.id));
const kidsOf = (c, s) => (c.subs || []).filter(u => u.parentId === s.id && !isDel(u.id));
const kidsAll = (c, s) => (c.subs || []).filter(u => u.parentId === s.id);
const flat = c => visSections(c).flatMap(s => [s, ...kidsOf(c, s)]);
const hidden = (c, x) => isDel(c.id) || isDel(x.id) || !!(x.isSub && isDel(x.parentId));

// ---------- ordering helpers ----------
const orderOf = k => { const o = fileEdits._order; return o && !Array.isArray(o) && Array.isArray(o[k]) ? o[k] : []; };
const byOrder = (arr, key) => { const o = orderOf(key); const rank = x => { const i = o.indexOf(x.id); return i < 0 ? 1e6 + arr.indexOf(x) : i; }; return arr.slice().sort((a, b) => rank(a) - rank(b)); };
const insertAt = (full, vis, pos, id) => { const l = full.filter(x => x !== id); if (pos < vis.length) { const i = l.indexOf(vis[pos]); l.splice(i < 0 ? l.length : i, 0, id); } else l.push(id); return l; };
const orderObj = cur => (cur._order && typeof cur._order === 'object' && !Array.isArray(cur._order)) ? cur._order : (cur._order = {});

function askNew(q, labels) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = `<div role="dialog" aria-modal="true"><h4></h4><input type="text"><label style="display:block;margin:10px 0 4px">Where should it go?</label><select style="width:100%;padding:8px;margin-bottom:12px"></select><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-a="n" type="button">Cancel</button><button class="btn pri" data-a="y" type="button">OK</button></div></div>`;
    d.querySelector('h4').textContent = q;
    const i = d.querySelector('input'), sel = d.querySelector('select');
    labels.forEach((l, k) => { const o = document.createElement('option'); o.value = k; o.textContent = 'Before ' + l; sel.appendChild(o); });
    const end = document.createElement('option'); end.value = labels.length; end.textContent = 'At the end'; sel.appendChild(end); sel.value = labels.length;
    document.body.appendChild(d); i.focus();
    const done = r => { d.remove(); res(r); };
    d.addEventListener('click', e => { const a = e.target.dataset.a; if (a === 'y') done({text: i.value.trim(), pos: +sel.value}); if (a === 'n' || e.target === d) done(null); });
    i.addEventListener('keydown', e => { if (e.key === 'Enter') done({text: i.value.trim(), pos: +sel.value}); if (e.key === 'Escape') done(null); });
  });
}

// Rebuilds new courses, sections and subsections inside DATA from edits.json
function applyAdded() {
  if (!DATA) return;
  DATA.chapters.length = Math.min(DATA.chapters.length, baseChapterCount);
  DATA.chapters.forEach((c, i) => { c.sections = (baseSecs[i] || []).slice(); c.subs = []; });
  for (const k of listOf('_courses')) {
    if (!k || k.id !== 'c' + DATA.chapters.length) continue;
    const t = esc(String(k.title || '').slice(0, 160));
    DATA.chapters.push({id: k.id, title: t, short: t, intro: '', sections: [], subs: []});
  }
  for (const a of addedList()) {
    const c = a && DATA.chapters[a.chapter];
    if (!c || a.id !== 'c' + a.chapter + '-s' + (c.sections.length + 1)) continue;
    const t = esc(String(a.title || '').slice(0, 160));
    c.sections.push({id: a.id, title: t, short: t, html: ''});
  }
  for (const u of listOf('_subs')) {
    const c = u && DATA.chapters[u.chapter];
    const par = c && c.sections.find(x => x.id === u.section);
    if (!par || u.id !== par.id + '-u' + (kidsAll(c, par).length + 1)) continue;
    const t = esc(String(u.title || '').slice(0, 160));
    c.subs.push({id: u.id, title: t, short: t, html: '', parentId: par.id, isSub: true});
  }
  DATA.chapters.forEach(c => {
    c.sections.forEach(s => { s.cid = c.id; });
    c.subs.forEach(u => { u.cid = c.id; });
    c.sections = byOrder(c.sections, c.id);
    c.subs = c.sections.flatMap(p => byOrder(c.subs.filter(u => u.parentId === p.id), p.id));
  });
}

function findItem(id) {
  let m = String(id).match(/^c(\d+)-s\d+-u\d+$/);
  if (m) { const c = DATA.chapters[+m[1]]; return (c && c.subs.find(x => x.id === id)) || null; }
  m = String(id).match(/^c(\d+)-s(\d+)$/);
  if (m) { const c = DATA.chapters[+m[1]]; return (c && c.sections.find(x => x.id === id)) || null; }
  m = String(id).match(/^c(\d+)$/);
  return m ? (DATA.chapters[+m[1]] || null) : null;
}
const labelOf = id => { const it = findItem(id); return it ? textOf(ovTitle(it.id, it.title)) : ''; };

// ＋ Add section (you choose where it goes; later sections are renumbered)
async function addSection() {
  const ci = +(curId().match(/^c(\d+)/) || [0, -1])[1];
  const c = DATA.chapters[ci];
  if (!c || backend !== 'github') { toast('Open a course page and sign in as an editor first.'); return; }
  const r = await askNew('Title of the new section (for example: Cauchy Sequences)', visSections(c).map(s => clean(secShort(s))));
  if (!r) return;
  const text = clean(r.text).slice(0, 120);
  if (!text) return;
  const vis = visSections(c).map(s => s.id), full = c.sections.map(s => s.id);
  let newId = '';
  try {
    await ghEdits(cur => {
      const added = Array.isArray(cur._added) ? cur._added : (cur._added = []);
      const n = (baseCounts[ci] || 0) + added.filter(a => a.chapter === ci).length + 1;
      const label = ci + '.' + n + ' ' + text;   // number is recalculated on display
      newId = 'c' + ci + '-s' + n;
      added.push({chapter: ci, id: newId, title: label});
      orderObj(cur)[c.id] = insertAt(full, vis, r.pos, newId);
      cur[newId] = {id: newId, html: '<p>Write the notes for this section here.</p>', title: esc(label), at: Date.now(), by: gh.login};
    }, 'Add section ' + text.slice(0, 60) + ' (by ' + gh.login + ')');
    afterAdd(newId, 'Section added. Later sections were renumbered. Edit it now and press Save.');
  } catch (err) { toast('Could not add the section: ' + (err.message || err), 6000); }
}

// ＋ Add subsection (under the section you are viewing; you choose where)
async function addSubsection() {
  const m = curId().match(/^c(\d+)-s(\d+)$/);
  const ci = m ? +m[1] : -1, c = DATA.chapters[ci], par = c && c.sections.find(x => x.id === curId());
  if (!par || backend !== 'github') { toast('Open a section page and sign in as an editor first.'); return; }
  const r = await askNew('Title of the new subsection', kidsOf(c, par).map(u => clean(secShort(u))));
  if (!r) return;
  const text = clean(r.text).slice(0, 120);
  if (!text) return;
  const vis = kidsOf(c, par).map(u => u.id), full = kidsAll(c, par).map(u => u.id);
  let newId = '';
  try {
    await ghEdits(cur => {
      const subs = Array.isArray(cur._subs) ? cur._subs : (cur._subs = []);
      const n = subs.filter(u => u.section === par.id).length + 1;
      const label = '0.0.' + n + ' ' + text;   // number is recalculated on display
      newId = par.id + '-u' + n;
      subs.push({chapter: ci, section: par.id, id: newId, title: label});
      orderObj(cur)[par.id] = insertAt(full, vis, r.pos, newId);
      cur[newId] = {id: newId, html: '<p>Write the notes for this subsection here.</p>', title: esc(label), at: Date.now(), by: gh.login};
    }, 'Add subsection ' + text.slice(0, 60) + ' (by ' + gh.login + ')');
    afterAdd(newId, 'Subsection added. Later ones were renumbered. Edit it now and press Save.');
  } catch (err) { toast('Could not add the subsection: ' + (err.message || err), 6000); }
}

// ＋ Add course (a new subject on the home page, placed alphabetically)
async function addCourse() {
  if (backend !== 'github') { toast('Sign in as an editor first.'); return; }
  const text = clean((await ask('Name of the new course (for example: Topology)', '')) || '').slice(0, 120);
  if (!text) return;
  let newId = '';
  try {
    await ghEdits(cur => {
      const courses = Array.isArray(cur._courses) ? cur._courses : (cur._courses = []);
      const i = baseChapterCount + courses.length;
      const label = '1. ' + text;   // number is recalculated (alphabetical order)
      newId = 'c' + i;
      courses.push({id: newId, title: label});
      cur[newId] = {id: newId, html: '<p>Write the introduction to this course here.</p>', title: esc(label), at: Date.now(), by: gh.login};
    }, 'Add course ' + text.slice(0, 60) + ' (by ' + gh.login + ')');
    afterAdd(newId, 'Course added in alphabetical order. Edit its introduction now and press Save, then use “＋ Add section”.');
  } catch (err) { toast('Could not add the course: ' + (err.message || err), 6000); }
}

function afterAdd(newId, message) {
  overrides = {...fileEdits}; applyAdded(); plain = null;
  toast(message, 5000);
  location.hash = newId;
  setTimeout(() => { if (curId() === newId) startEdit(); }, 80);
}

// Delete = hide from the website (can be restored later)
async function deleteItem() {
  const id = curId(), it = backend === 'github' && findItem(id);
  if (!it) return;
  const kind = it.isSub ? 'subsection' : /^c\d+$/.test(id) ? 'course' : 'section';
  if (await ask('Delete this ' + kind + '? It is hidden from the website and can be restored later. Type YES to confirm.', '') !== 'YES') return;
  try {
    await ghEdits(cur => {
      const d = Array.isArray(cur._deleted) ? cur._deleted : (cur._deleted = []);
      if (!d.includes(id)) d.push(id);
    }, 'Delete ' + id + ' (by ' + gh.login + ')');
    plain = null;
    toast('Deleted. Use “Restore deleted…” to bring it back.', 5000);
    const sub = id.match(/^(c\d+-s\d+)-u\d+$/);
    location.hash = sub ? sub[1] : /^c\d+$/.test(id) ? 'home' : 'c' + id.match(/^c(\d+)/)[1];
  } catch (err) { toast('Could not delete: ' + (err.message || err), 6000); }
}

async function restoreItem(id) {
  try {
    await ghEdits(cur => { cur._deleted = (Array.isArray(cur._deleted) ? cur._deleted : []).filter(x => x !== id); }, 'Restore ' + id + ' (by ' + gh.login + ')');
    overrides = {...fileEdits}; plain = null; route(); toast('Restored.');
  } catch (err) { toast('Could not restore: ' + (err.message || err), 6000); }
}

function restoreDialog(scope) {
  const rows = deletedIds().filter(id => scope === 'courses' ? /^c\d+$/.test(id) : id.startsWith('c' + scope + '-s')).map(id => ({id, label: labelOf(id)})).filter(r => r.label);
  if (!rows.length) { toast('Nothing to restore.'); return; }
  const d = document.createElement('div'); d.className = 'dlg';
  d.innerHTML = '<div role="dialog" aria-modal="true"><h4>Restore deleted pages</h4><div class="rs"></div><div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="btn" data-a="n" type="button">Close</button></div></div>';
  const box = d.querySelector('.rs');
  rows.forEach(r => {
    const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;align-items:center;justify-content:space-between;margin:6px 0';
    const t = document.createElement('span'); t.textContent = r.label;
    const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.textContent = 'Restore'; b.dataset.r = r.id;
    row.append(t, b); box.appendChild(row);
  });
  document.body.appendChild(d);
  d.addEventListener('click', async e => {
    const id = e.target.dataset.r;
    if (id) { e.target.disabled = true; await restoreItem(id); d.remove(); }
    else if (e.target.dataset.a === 'n' || e.target === d) d.remove();
  });
}

// ---------- Secure Cloudflare editor backend ----------
const GHR = {owner:'MuhammadRakibBD',repo:'mathematics',branch:'main'};
const WORKER = 'https://mathematics-editor-api.rakibahmed1415.workers.dev';
const SESSION_KEY = 'mathEditorSession';
let gh = null;
const tok = {
  get(){try{return localStorage.getItem(SESSION_KEY)||sessionStorage.getItem(SESSION_KEY);}catch(e){return null;}},
  kept(){try{return !!localStorage.getItem(SESSION_KEY);}catch(e){return false;}},
  set(t,keep){try{this.clear();(keep?localStorage:sessionStorage).setItem(SESSION_KEY,t);}catch(e){}},
  clear(){try{localStorage.removeItem(SESSION_KEY);sessionStorage.removeItem(SESSION_KEY);localStorage.removeItem('ghTok');sessionStorage.removeItem('ghTok');}catch(e){}}
};
const b64 = bytes => {let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(s);};
const fixGh = h => {const d=document.createElement('div');d.innerHTML=h;d.querySelectorAll('img[data-gh]').forEach(i=>{i.setAttribute('src',i.dataset.gh);i.removeAttribute('data-gh');});return d.innerHTML;};
async function workerRequest(path,options={}){
  const headers={'Content-Type':'application/json',...(options.headers||{})};
  if(gh?.token && path!=='/api/login') headers.Authorization='Bearer '+gh.token;
  const r=await fetch(WORKER+path,{...options,headers,cache:'no-store'});
  let data={};try{data=await r.json();}catch(e){}
  if(!r.ok)throw new Error(data.error||'Editor service error ('+r.status+').');
  return data;
}
async function ghReadEdits(){return workerRequest('/api/edits');}
async function ghEdits(mutate,message){
  for(let n=0;n<3;n++){
    const latest=await ghReadEdits(),data=latest.data&&typeof latest.data==='object'?latest.data:{};
    mutate(data);
    try{await workerRequest('/api/edits',{method:'PUT',body:JSON.stringify({data,sha:latest.sha||null,message})});fileEdits=data;return data;}
    catch(e){if(!/retry|changed|conflict/i.test(e.message)||n===2)throw e;}
  }
  throw new Error('Someone else saved at the same moment. Please try again.');
}
async function ghUpload(file){
  if(file.size>20*1024*1024)throw new Error('Please use a picture smaller than 20 MB.');
  const filename=file.name.toLowerCase().replace(/[^a-z0-9.]+/g,'-').replace(/^-+/,'').slice(-60)||'picture';
  return (await workerRequest('/api/upload',{method:'POST',body:JSON.stringify({filename,content:b64(new Uint8Array(await file.arrayBuffer()))})})).path;
}
async function ghLogin(password,keep,quiet){
  try{
    const result=await workerRequest('/api/login',{method:'POST',body:JSON.stringify({password})});
    if(!result.token)throw new Error('The editor service did not return a session.');
    gh={token:result.token,login:result.login||'Editor'};backend='github';canEdit=true;tok.set(result.token,keep);
    const {data}=await ghReadEdits();fileEdits=data||{};overrides={...fileEdits};plain=null;applyAdded();
    setLoginUi();if(!editing)route();
    if(!quiet)toast('Signed in. You can now edit and save website content.',4500);
    return true;
  }catch(err){if(!quiet)toast(err.message||String(err),7000);else tok.clear();return false;}
}
function ghLogout(){gh=null;backend=null;canEdit=false;editing=null;srcMode=false;tok.clear();setLoginUi();route();toast('Signed out.');}
function setLoginUi(){
  const b=document.getElementById('loginBtn');b.classList.remove('hide');
  const lock='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 '+(gh?'7.5-2':'8 0v4')+'"/></svg>';
  b.innerHTML=lock;const t=gh?'Sign out ('+gh.login+')':'Editor login';b.title=t;b.setAttribute('aria-label',t);b.classList.toggle('on',!!gh);
  document.getElementById('edBadge').classList.toggle('hide',!canEdit);
}
document.getElementById('loginBtn').addEventListener('click',()=>{if(gh)ghLogout();else loginDialog();});
function loginDialog(){
  const d=document.createElement('div');d.className='dlg';
  d.innerHTML=`<div role="dialog" aria-modal="true" aria-labelledby="lgT" class="lg"><h4 id="lgT">Editor login</h4>
    <input type="password" id="lgPassword" placeholder="Enter your editor password" autocomplete="current-password" aria-label="Editor password">
    <label><input type="checkbox" id="lgKeep"> Keep me signed in on this device</label>
    <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-a="n" type="button">Cancel</button><button class="btn pri" data-a="y" type="button">Sign in</button></div></div>`;
  document.body.appendChild(d);const i=d.querySelector('#lgPassword');i.focus();
  const go=async()=>{const p=i.value;if(!p)return;const b=d.querySelector('[data-a=y]');b.disabled=true;b.textContent='Checking…';if(await ghLogin(p,d.querySelector('#lgKeep').checked,false))d.remove();else{b.disabled=false;b.textContent='Sign in';}};
  d.addEventListener('click',e=>{const x=e.target.dataset.a;if(x==='y')go();if(x==='n'||e.target===d)d.remove();});
  i.addEventListener('keydown',e=>{if(e.key==='Enter')go();if(e.key==='Escape')d.remove();});
}

// ---------- load ----------
(async () => {
  try {
    const r = await fetch('content.json');
    DATA = await r.json();
    baseChapterCount = DATA.chapters.length;
    baseCounts = DATA.chapters.map(c => c.sections.length);
    baseSecs = DATA.chapters.map(c => c.sections.slice());
    DATA.chapters.forEach(c => { c.subs = []; });
    window.__secImgs = {}; for (const c of DATA.chapters) for (const x of [{id: c.id, html: c.intro}, ...c.sections]) window.__secImgs[x.id] = [...(x.html || '').matchAll(/src="media\/([^"]+)"/g)].map(m => m[1]);
  } catch (err) { app.innerHTML = '<p style="padding:40px">Could not load the notes. Please reload the page.</p>'; return; }
  try { const e = await fetch('edits.json?v=' + Date.now(), {cache: 'no-store'}); if (e.ok) { const j = await e.json(); if (j && typeof j === 'object' && !Array.isArray(j)) { fileEdits = j; overrides = {...j}; } } } catch (e) {}
  applyAdded();
  route();
  if (!window.claude?.use) { if (window.top !== window.self) return; setLoginUi(); const t = tok.get(); if (t) { gh={token:t,login:'Editor'}; workerRequest('/api/edits').then(({data})=>{fileEdits=data||{};overrides={...fileEdits};applyAdded();canEdit=true;backend='github';setLoginUi();if(!editing)route();}).catch(()=>{tok.clear();gh=null;setLoginUi();}); } return; }
  try {
    const user = await claude.use('user');
    canEdit = !!(user && ((await user.isOwner()) || (await user.canEdit())));
    if (canEdit) { document.getElementById('edBadge').classList.remove('hide'); assets = await claude.use('assets'); backend = 'claude'; }
  } catch (e) { canEdit = false; }
  db = await claude.use('db');
  if (!db) backend = null;
  if (db) {
    const timer = setTimeout(() => { if (canEdit) toast('Saved edits are slow to load; showing the original text for now.'); }, 10000);
    db.collection('edits').onSnapshot(snap => {
      clearTimeout(timer);
      const next = {};
      snap.docs.forEach(d => { const v = d.data(); const id = v.id || d.id; if (id) next[id] = v; });
      overrides = {...fileEdits, ...next}; plain = null;
      if (!editing) route();
    }, () => clearTimeout(timer));
  }
  if (canEdit && !editing) route();
})();
}
