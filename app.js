/* Mathematics website: routing, rendering, editor and editor login. */
{
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean = s => String(s).replace(/\s+/g, ' ').trim();
let backend = null, fileEdits = {}, localPics = {};
let baseCounts = [];
let DATA = null, overrides = {}, db = null, assets = null, canEdit = false, editing = null, srcMode = false, plain = null;
const MATH_ATTR = ['display','stretchy','form','mathvariant','width','columnalign','accent','accentunder','fence','separator','lspace','rspace','linethickness','rowspacing','columnspacing','movablelimits','largeop','symmetric','minsize','maxsize','scriptlevel','displaystyle','notation','open','close','separators','align','rowalign','columnlines','rowlines','frame','height','depth','voffset','data-w','loading','type','start'];
const sanitize = h => window.DOMPurify ? DOMPurify.sanitize(h, {ADD_ATTR: MATH_ATTR, FORBID_TAGS: ['style','script','iframe','form','input']}) : null;

const toast = (m, ms = 2600) => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), ms); };

// ---------- content with editor overrides ----------
const ov = id => overrides[id] || null;
const ovHtml = (id, base) => { const o = ov(id); if (o && typeof o.html === 'string') { const s = sanitize(o.html); if (s !== null) return s; } return base; };
const ovTitle = (id, base) => { const o = ov(id); if (o && typeof o.title === 'string' && o.title.trim()) { const s = sanitize(o.title); if (s !== null) return s; } return base; };
const chTitle = c => ovTitle(c.id, c.title);
const chShort = c => ov(c.id)?.title ? ovTitle(c.id, c.title) : c.short;
const secTitle = s => ovTitle(s.id, s.title);
const secShort = s => ov(s.id)?.title ? ovTitle(s.id, s.title).split(':')[0] : s.short;
const firstImg = c => { for (const h of [ovHtml(c.id, c.intro), ...c.sections.map(s => ovHtml(s.id, s.html))]) { const m = h.match(/<img[^>]+src="([^"]+)"/); if (m) return m[1]; } return null; };
const textOf = h => { const d = document.createElement('div'); d.innerHTML = h; return clean(d.textContent); };

// ---------- views ----------
function home() {
  window.LiveFigures?.unmount();
  const s = DATA.site;
  app.innerHTML = `<section class="hero"><div class="in"><h1>${esc(s.title)}</h1><p>${esc(s.tagline)} · ${esc(s.author)}</p><p class="note" style="color:#cfe0f3;margin-top:10px">${DATA.chapters.length - 1} courses · ${DATA.chapters.reduce((n, c) => n + c.sections.length, 0)} sections · interactive figures marked ▶ live</p></div></section>
  <div class="grid">${DATA.chapters.map(c => { const im = firstImg(c); const t = clean(chShort(c));
    return `<a class="cc" href="#${c.id}"><div class="th${im ? '' : ' none'}" ${im ? `style="background-image:url('${esc(im)}')"` : ''}>${im ? '' : '∑'}</div><div class="tx"><h2>${t}</h2><p>${c.sections.length ? c.sections.length + ' sections' : 'About the author'}</p></div></a>`; }).join('')}</div>`;
}

function side(c, activeId) {
  const links = `<a href="#${c.id}" class="${activeId === c.id ? 'on' : ''}">Overview</a>` + c.sections.map(s => `<a href="#${s.id}" class="${activeId === s.id ? 'on' : ''}">${clean(secShort(s))}${window.LiveFigures?.has(s.id) ? '<span class="lv" title="Has an interactive figure"> ▶ live</span>' : ''}</a>`).join('');
  const others = DATA.chapters.filter(x => x !== c).map(x => `<a href="#${x.id}">${clean(chShort(x))}</a>`).join('');
  return `<aside class="side"><h3>${clean(chShort(c))}</h3>${links}<details><summary>Other courses</summary>${others}</details></aside>`;
}

function page(c, s) {
  const id = s ? s.id : c.id;
  const isEd = editing === id;
  const title = s ? secTitle(s) : chTitle(c);
  const body = s ? ovHtml(s.id, s.html) : ovHtml(c.id, c.intro);
  const idx = s ? c.sections.indexOf(s) : -1;
  const prev = s ? (idx > 0 ? c.sections[idx - 1] : null) : null;
  const next = s ? c.sections[idx + 1] : c.sections[0];
  const crumb = `<nav class="crumb"><a href="#home">Home</a><span>›</span>${s ? `<a href="#${c.id}">${clean(chShort(c))}</a><span>›</span><span>${clean(secShort(s))}</span>` : `<span>${clean(chShort(c))}</span>`}</nav>`;
  const ci = DATA.chapters.indexOf(c);
  const mine = addedList().filter(a => a.chapter === ci);
  const canDel = !!s && mine.length > 0 && mine[mine.length - 1].id === s.id;
  const edBtn = canEdit && !isEd ? `<div class="bar"><button class="btn pri" data-act="edit">✎ Edit this page</button>${baseCounts[ci] > 0 ? '<button class="btn" data-act="addsec" type="button">＋ Add section</button>' : ''}${canDel ? '<button class="btn" data-act="delsec" type="button">Delete this section</button>' : ''}${ov(id) ? '<span class="note">This page has been edited.</span>' : ''}</div>` : '';
  const tools = isEd ? toolbar(!!ov(id)) : '';
  const list = !s && c.sections.length ? `<ol class="list">${c.sections.map(x => `<li><a href="#${x.id}"><b>${esc((clean(x.short).match(/^[\d.]+/) || [''])[0])}</b><span>${clean(secShort(x)).replace(/^[\d.]+\s*/, '')}</span></a></li>`).join('')}</ol>` : '';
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
  if (!plain) plain = DATA.chapters.flatMap(c => [{c, s: null, id: c.id, t: clean(chShort(c)), x: textOf(ovHtml(c.id, c.intro))}, ...c.sections.map(s => ({c, s, id: s.id, t: clean(secShort(s)), x: textOf(ovHtml(s.id, s.html))}))]);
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
  let m = h.match(/^c(\d+)-s(\d+)$/), c, s;
  if (m) { c = DATA.chapters[+m[1]]; s = c && c.sections[+m[2] - 1]; if (c && s) { page(c, s); return; } }
  m = h.match(/^c(\d+)$/);
  if (m && (c = DATA.chapters[+m[1]])) { page(c, null); return; }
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
  if (a === 'delsec') return deleteSection();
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

// ---------- add / delete sections from the website ----------
const addedList = () => Array.isArray(fileEdits._added) ? fileEdits._added : [];

// Rebuilds the list of added sections inside DATA from edits.json
function applyAdded() {
  if (!DATA) return;
  DATA.chapters.forEach((c, i) => { if (baseCounts[i] !== undefined) c.sections.length = baseCounts[i]; });
  for (const a of addedList()) {
    const c = a && DATA.chapters[a.chapter];
    if (!c || a.id !== 'c' + a.chapter + '-s' + (c.sections.length + 1)) continue;
    const t = esc(String(a.title || '').slice(0, 160));
    c.sections.push({id: a.id, title: t, short: t, html: ''});
  }
}

async function addSection() {
  const ci = +(curId().match(/^c(\d+)/) || [0, -1])[1];
  const c = DATA.chapters[ci];
  if (!c || backend !== 'github') { toast('Open a course page and sign in as an editor first.'); return; }
  const text = clean((await ask('Title of the new section (for example: Cauchy Sequences)', '')) || '').slice(0, 120);
  if (!text) return;
  let newId = '';
  try {
    await ghEdits(cur => {
      const added = Array.isArray(cur._added) ? cur._added : (cur._added = []);
      const n = (baseCounts[ci] || 0) + added.filter(a => a.chapter === ci).length + 1;
      const num = ((textOf(chTitle(c)).match(/^\d+/) || [String(ci)])[0]) + '.' + n;
      const label = num + ' ' + text;
      newId = 'c' + ci + '-s' + n;
      added.push({chapter: ci, id: newId, title: label});
      cur[newId] = {id: newId, html: '<p>Write the notes for this section here.</p>', title: esc(label), at: Date.now(), by: gh.login};
    }, 'Add section ' + text.slice(0, 60) + ' (by ' + gh.login + ')');
    overrides = {...fileEdits}; applyAdded(); plain = null;
    toast('Section added. Edit it now and press Save.', 5000);
    location.hash = newId;
    setTimeout(() => { if (curId() === newId) startEdit(); }, 80);
  } catch (err) { toast('Could not add the section: ' + (err.message || err), 6000); }
}

async function deleteSection() {
  const m = curId().match(/^c(\d+)-s\d+$/);
  if (!m || backend !== 'github') return;
  const id = curId(), ci = +m[1];
  if (await ask('Delete this section for good? Type YES to confirm.', '') !== 'YES') return;
  try {
    await ghEdits(cur => {
      const added = Array.isArray(cur._added) ? cur._added : [];
      const mine = added.filter(a => a.chapter === ci);
      if (!mine.length || mine[mine.length - 1].id !== id) throw new Error('Only the newest section you added to a course can be deleted.');
      cur._added = added.filter(a => a.id !== id);
      delete cur[id];
    }, 'Delete section ' + id + ' (by ' + gh.login + ')');
    overrides = {...fileEdits}; applyAdded(); plain = null;
    toast('Section deleted.');
    location.hash = 'c' + ci;
  } catch (err) { toast('Could not delete: ' + (err.message || err), 6000); }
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
    baseCounts = DATA.chapters.map(c => c.sections.length);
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
