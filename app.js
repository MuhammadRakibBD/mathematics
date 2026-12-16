/* Mathematics website: routing, rendering, editor and editor login. (optimized, keeps scroll position) */
{
const $ = id => document.getElementById(id);
const app = $('app'), qEl = $('q');
const ESC = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);
const clean = s => String(s).replace(/\s+/g, ' ').trim();
const exec = (c, v) => document.execCommand(c, false, v);
let backend = null, fileEdits = {}, localPics = {};
let baseCounts = [], baseChapterCount = 0, NUM = null;
let DATA = null, overrides = {}, db = null, assets = null, canEdit = false, editing = null, srcMode = false, plain = null;
const MATH_ATTR = ['display','stretchy','form','mathvariant','width','columnalign','accent','accentunder','fence','separator','lspace','rspace','linethickness','rowspacing','columnspacing','movablelimits','largeop','symmetric','minsize','maxsize','scriptlevel','displaystyle','notation','open','close','separators','align','rowalign','columnlines','rowlines','frame','height','depth','voffset','data-w','data-tex','loading','type','start'];
const sanitize = h => window.DOMPurify ? DOMPurify.sanitize(h, {ADD_ATTR: MATH_ATTR, FORBID_TAGS: ['style','script','iframe','form','input']}) : null;

const toast = (m, ms = 2600) => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), ms); };
// Opens a modal overlay (.dlg) with the given inner HTML
const modal = inner => { const d = document.createElement('div'); d.className = 'dlg'; d.innerHTML = inner; document.body.appendChild(d); return d; };

// One injected stylesheet: highlight pen, its pop-up and the collapsible sidebar (index.html does not change)
{ const st = document.createElement('style'); st.textContent =
  '.doc mark.hl{background:#ffeb3b;color:inherit;padding:0 1px;border-radius:2px}' +
  '.hlpop{position:fixed;z-index:70;display:flex;gap:6px;background:#1c2633;border-radius:10px;padding:6px;box-shadow:0 6px 20px rgba(0,0,0,.35)}' +
  '.hlpop button{min-height:38px;padding:0 12px;border:0;border-radius:8px;font-size:14px;cursor:pointer;color:#fff;background:#33465e}' +
  '.hlpop button.y{background:#ffeb3b;color:#222}' +
  '.sbtog{width:34px;height:34px;min-height:0;padding:0;border:1px solid #cdd6e2;border-radius:8px;background:#fff;color:#1c2633;font-size:18px;line-height:1;cursor:pointer}' +
  '.sbtog:hover{background:#eef3f9}' +
  '.side .sbtog{float:right;margin:0 0 6px 8px}' +
  '.sbtog.fl{display:none;position:fixed;top:72px;left:10px;z-index:45;box-shadow:0 2px 8px rgba(0,0,0,.2)}' +
  '.wrap.nosb{grid-template-columns:minmax(0,1fr) !important;max-width:none !important}' +
  '.wrap.nosb .side{display:none !important}' +
  '.wrap.nosb .paper{max-width:none}' +
  '.wrap.nosb .sbtog.fl{display:block}';
  document.head.appendChild(st); }

// ---------- collapsible sidebar ----------
const SB_KEY = 'mathSidebarHidden';
// Visible by default on desktop; hidden by default on phones until the visitor chooses otherwise
const sbHidden = () => { try { const v = localStorage.getItem(SB_KEY); if (v !== null) return v === '1'; } catch (e) {} return window.innerWidth <= 800; };
function toggleSidebar() {
  const w = app.querySelector('.wrap'); if (!w) return;
  const hide = !w.classList.contains('nosb');
  w.classList.toggle('nosb', hide);
  app.querySelectorAll('.sbtog').forEach(b => { b.setAttribute('aria-expanded', String(!hide)); b.title = hide ? 'Show sidebar' : 'Hide sidebar'; });
  try { localStorage.setItem(SB_KEY, hide ? '1' : '0'); } catch (e) {}
}

// ---------- content with editor overrides ----------
// DOMPurify is slow, so each override's sanitized html/title is computed once (the cache is keyed by the override object)
const sanCache = new WeakMap();
const sanOf = (o, k) => {
  let c = sanCache.get(o); if (!c) sanCache.set(o, c = {});
  if (!(k in c)) { const s = sanitize(o[k]); if (s === null) return null; c[k] = s; }
  return c[k];
};
const ov = id => overrides[id] || null;
const ovHtml = (id, base) => { const o = ov(id); if (o && typeof o.html === 'string') { const s = sanOf(o, 'html'); if (s !== null) return s; } return base; };
const ovTitle = (id, base) => { const o = ov(id); if (o && typeof o.title === 'string' && o.title.trim()) { const s = sanOf(o, 'title'); if (s !== null) return s; } return base; };
// Numbers (1.2, 1.2.1 ...) always follow the current order, so they are recomputed for display
const renum = (h, no) => no ? String(h).replace(/^(\s*)\d+(?:\.\d+)*(\.?)(?=\s)/, (m, sp, d) => sp + no + d) : h;
const chTitle = c => renum(ovTitle(c.id, c.title), num(c.id));
const chShort = c => renum(ov(c.id)?.title ? ovTitle(c.id, c.title) : c.short, num(c.id));
const secTitle = s => renum(ovTitle(s.id, s.title), num(s.id));
const secShort = s => renum(ov(s.id)?.title ? ovTitle(s.id, s.title).split(':')[0] : s.short, num(s.id));
const firstImg = (c, secs) => { for (const h of [ovHtml(c.id, c.intro), ...secs.map(s => ovHtml(s.id, s.html))]) { const m = h.match(/<img[^>]+src="([^"]+)"/); if (m) return m[1]; } return null; };
// Plain text of an HTML string; parsed in an inert document so pictures are not downloaded
const textOf = h => clean(new DOMParser().parseFromString(String(h), 'text/html').body.textContent);
// Re-read the saved edits into the page model
const syncOverrides = () => { overrides = {...fileEdits}; plain = null; };
const loadEdits = data => { fileEdits = data || {}; syncOverrides(); applyAdded(); };

// ---------- scroll position (so re-rendering never throws you back to the top) ----------
// Remembers which block of the page you are working in (the caret, else the first block on screen)
// and how far from the top of the window it is, so it can be put back in the same place after a re-render.
function anchorInfo() {
  const root = $('docBody'), y = scrollY;
  if (!root) return {y};
  const sel = getSelection();
  let node = null;
  if (sel.rangeCount && root.contains(sel.anchorNode)) node = sel.anchorNode;
  else if (savedRange && root.contains(savedRange.startContainer)) node = savedRange.startContainer;
  let blk = node && (node.nodeType === 1 ? node : node.parentElement);
  while (blk && blk.parentElement !== root) blk = blk.parentElement;
  if (!blk) blk = Array.from(root.children).find(c => c.getBoundingClientRect().bottom > 0);
  if (!blk) return {y};
  return {y, idx: Array.prototype.indexOf.call(root.children, blk), top: blk.getBoundingClientRect().top};
}
function restoreScroll(info) {
  const put = () => {
    const root = $('docBody'), b = info.idx != null && root && root.children[Math.min(info.idx, root.children.length - 1)];
    if (b) scrollTo(0, scrollY + b.getBoundingClientRect().top - info.top); else scrollTo(0, info.y);
  };
  put(); requestAnimationFrame(put);   // again after the figures and equations have been laid out
}

// ---------- views ----------
function home() {
  window.LiveFigures?.unmount();
  const s = DATA.site;
  const shown = orderedCourses().filter(c => !isDel(c.id));
  const hbar = canEdit ? `<div style="max-width:1240px;margin:16px auto 0;padding:0 max(5vw,16px);display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" data-act="addcourse" type="button">＋ Add course</button><button class="btn" data-act="sortcourses" type="button">Sort courses A–Z</button>${deletedIds().some(x => /^c\d+$/.test(x)) ? '<button class="btn" data-act="restore" type="button">Restore deleted courses…</button>' : ''}</div>` : '';
  app.innerHTML = `<section class="hero"><div class="in"><h1>${esc(s.title)}</h1><p>${esc(s.tagline)} · ${esc(s.author)}</p></div></section>${hbar}
  <div class="grid">${shown.map(c => { const secs = visSections(c), n = secs.length, im = firstImg(c, secs), t = clean(chShort(c));
    return `<a class="cc" href="#${c.id}"><div class="th${im ? '' : ' none'}" ${im ? `style="background-image:url('${esc(im)}')"` : ''}>${im ? '' : '∑'}</div><div class="tx"><h2>${t}</h2><p>${n ? n + ' sections' : (c.sections.length ? 'No sections yet' : (DATA.chapters.indexOf(c) >= baseChapterCount ? 'New course' : 'About the author'))}</p></div></a>`; }).join('')}</div>`;
}

function side(c, activeId, fl) {
  const on = id => activeId === id ? 'on' : '';
  const lv = id => window.LiveFigures?.has(id) ? '<span class="lv" title="Has an interactive figure"> </span>' : '';
  const links = `<a href="#${c.id}" class="${on(c.id)}">Overview</a>` + fl.map(s => `<a href="#${s.id}" class="${on(s.id)}"${s.isSub ? ' style="padding-left:26px;font-size:13px"' : ''}>${clean(secShort(s))}${lv(s.id)}</a>`).join('');
  const others = orderedCourses().filter(x => x !== c && !isDel(x.id)).map(x => `<a href="#${x.id}">${clean(chShort(x))}</a>`).join('');
  return `<aside class="side"><button class="sbtog" data-act="sbtoggle" type="button" title="Hide sidebar" aria-label="Toggle sidebar" aria-expanded="true">☰</button><h3>${clean(chShort(c))}</h3>${links}<details><summary>Other courses</summary>${others}</details></aside>`;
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
  if (s || isNumberedCourse(c)) extra += eb('moveup', '↑ Move up') + eb('movedown', '↓ Move down');
  if (s) extra += eb('delitem', s.isSub ? 'Delete this subsection' : 'Delete this section');
  if (!s && ci >= baseChapterCount) extra += eb('delitem', 'Delete this course');
  if (!s && deletedIds().some(x => x.startsWith('c' + ci + '-s'))) extra += eb('restore', 'Restore deleted…');
  const edBtn = canEdit && !isEd ? `<div class="bar"><button class="btn pri" data-act="edit">✎ Edit this page</button>${extra}${ov(id) ? '<span class="note">This page has been edited.</span>' : ''}</div>` : '';
  const tools = isEd ? toolbar(!!ov(id)) : '';
  const kids = !s ? visSections(c) : (s.isSub ? [] : kidsOf(c, s));
  const list = kids.length ? `<ol class="list">${kids.map(x => { const t = clean(secShort(x)); return `<li><a href="#${x.id}"><b>${esc((t.match(/^[\d.]+/) || [''])[0])}</b><span>${t.replace(/^[\d.]+\s*/, '')}</span></a></li>`; }).join('')}</ol>` : '';
  const content = isEd && srcMode
    ? `<textarea class="src" id="srcBox" spellcheck="false" aria-label="Page HTML">${esc(body)}</textarea>`
    : `<div class="doc" id="docBody"${isEd ? ' contenteditable="true"' : ''}>${body}</div>`;
  const hide = sbHidden();
  app.innerHTML = `<div class="wrap${hide ? ' nosb' : ''}"><button class="sbtog fl" data-act="sbtoggle" type="button" title="Show sidebar" aria-label="Toggle sidebar" aria-expanded="${!hide}">☰</button>${side(c, id, fl)}<div>${crumb}${edBtn}${tools}<article class="paper${isEd ? ' editing' : ''}">
    <div class="ttl ${s ? 'h2' : 'h1'}" id="ttl"${isEd ? ' contenteditable="true"' : ''}>${title}</div>${content}${list}</article>
    <nav class="pn">${prev ? `<a href="#${prev.id}"><small>Previous</small>${clean(secShort(prev))}</a>` : ''}${next ? `<a class="r" href="#${next.id}"><small>Next</small>${clean(secShort(next))}</a>` : ''}</nav></div></div>`;
  sizeImgs(); wrapTables();
  if (window.LiveFigures) { if (!isEd) LiveFigures.mount($('docBody'), id); else LiveFigures.unmount(); }
}

function toolbar(hasEdit) {
  const b = (act, label, t) => `<button class="btn" data-act="${act}" title="${t || label}" type="button">${label}</button>`;
  return `<div class="tools" role="toolbar" aria-label="Editing tools">
    ${srcMode ? '' : b('bold', '<b>B</b>', 'Bold') + b('italic', '<i>I</i>', 'Italic') + b('underline', '<u>U</u>', 'Underline') + '<span class="sep"></span>' +
    b('h3', 'Subheading') + b('p', 'Paragraph') + b('ul', '• List') + b('ol', '1. List') + b('link', 'Link') + b('eq', '∑ Equation', 'Insert an equation (LaTeX). Double-click an equation to edit it.') + '<span class="sep"></span>' +
    b('img', '🖼 Insert picture', 'Insert a picture at the cursor') + b('undo', '↶', 'Undo') + b('redo', '↷', 'Redo') + '<span class="sep"></span>'}
    ${b('src', srcMode ? 'Visual editor' : 'HTML', 'Edit the HTML source (formulas, tables)')}
    ${hasEdit ? b('reset', 'Restore original') : ''}
    <span style="flex:1"></span>${b('cancel', 'Cancel')}<button class="btn pri" data-act="save" type="button">Save</button></div>`;
}

function sizeImgs() { app.querySelectorAll('.doc img').forEach(i => { const k = i.getAttribute('src'), u = localPics[k]; if (u) { i.dataset.gh = k; i.src = u; } }); app.querySelectorAll('.doc img[data-w]').forEach(i => { i.style.width = (parseFloat(i.dataset.w) * 96) + 'px'; }); }
function wrapTables() { app.querySelectorAll('.doc table').forEach(t => { if (!t.parentElement.classList.contains('tw')) { const w = document.createElement('div'); w.className = 'tw'; t.before(w); w.appendChild(t); } }); }

function searchView(q) {
  window.LiveFigures?.unmount();
  if (!plain) plain = orderedCourses().filter(c => !isDel(c.id)).flatMap(c => [{c, s: null, id: c.id, t: clean(chShort(c)), x: textOf(ovHtml(c.id, c.intro))}, ...flat(c).map(s => ({c, s, id: s.id, t: clean(secShort(s)), x: textOf(ovHtml(s.id, s.html))}))]);
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = plain.filter(p => { const hay = (p.t + ' ' + p.x).toLowerCase(); return terms.every(t => hay.includes(t)); }).slice(0, 60);
  const snip = p => { const i = p.x.toLowerCase().indexOf(terms[0]); return i < 0 ? p.x.slice(0, 160) : '…' + p.x.slice(Math.max(0, i - 60), i + 120) + '…'; };
  app.innerHTML = `<div class="wrap" style="grid-template-columns:minmax(0,1fr);max-width:960px"><article class="paper"><div class="ttl h1">Search: ${esc(q)}</div>
    <p class="note">${hits.length} result${hits.length === 1 ? '' : 's'}</p>
    <ul class="list">${hits.map(p => `<li class="hit"><a href="#${p.id}" style="display:block"><b style="display:block">${p.t}${p.s ? ' — <span style="color:#667">' + clean(chShort(p.c)) + '</span>' : ''}</b><p>${esc(snip(p))}</p></a></li>`).join('')}</ul></article></div>`;
}

function route() {
  if (!DATA) return;
  NUM = null;
  const h = location.hash.slice(1);
  const qv = qEl.value.trim();
  if (h === 'search' && qv) { searchView(qv); return; }
  let m = h.match(/^c(\d+)-s(\d+)-u(\d+)$/), c, s;
  if (m) { c = DATA.chapters[+m[1]]; s = c && c.subs.find(x => x.id === h); if (c && s && !hidden(c, s)) { page(c, s); return; } }
  m = h.match(/^c(\d+)-s(\d+)$/);
  if (m) { c = DATA.chapters[+m[1]]; s = c && c.sections[+m[2] - 1]; if (c && s && !hidden(c, s)) { page(c, s); return; } }
  m = h.match(/^c(\d+)$/);
  if (m && (c = DATA.chapters[+m[1]]) && !isDel(c.id)) { page(c, null); return; }
  home();
}
window.addEventListener('hashchange', () => { if (editing) toast('Your unsaved edits were discarded.'); editing = null; srcMode = false; route(); scrollTo(0, 0); });

let qT; qEl.addEventListener('input', e => { clearTimeout(qT); qT = setTimeout(() => { if (e.target.value.trim()) { if (location.hash !== '#search') location.hash = 'search'; else route(); } }, 250); });


// ---------- Google search suggestions ----------
{
  const box = $('googleSearchBox'), input = $('googleQ'), panel = $('googleResults');
  let timer = null, controller = null;
  const searchUrl = q => 'https://www.google.com/search?q=' + encodeURIComponent(q);
  const render = (items, query) => {
    const rows = items.map((item, i) => `<a role="option" href="${searchUrl(item)}" target="_blank" rel="noopener noreferrer" data-index="${i}"><span aria-hidden="true">⌕</span><span>${esc(item)}</span></a>`).join('');
    panel.innerHTML = `<div class="ghead">Google suggestions</div>${rows}<a class="gfoot" href="${searchUrl(query)}" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">↗</span><span>Search Google for “${esc(query)}”</span></a>`;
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
    // Enter is left to the browser, which submits the surrounding GET form.
    if (event.key === 'Escape') { box.classList.remove('open'); input.blur(); }
  });
  document.addEventListener('click', event => { if (!box.contains(event.target)) box.classList.remove('open'); });
  box.addEventListener('mouseenter', () => { if (input.value.trim() && panel.innerHTML) box.classList.add('open'); });
}

// ---------- editing ----------
let savedRange = null, selImg = null;
const curId = () => location.hash.slice(1);
const keepSel = () => { const s = getSelection(); if (s.rangeCount && app.querySelector('#docBody')?.contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange(); };

function currentHtml() { return srcMode ? $('srcBox').value : $('docBody').innerHTML; }
function startEdit() { const info = anchorInfo(); editing = curId(); srcMode = false; route(); restoreScroll(info); }
// Leaves edit mode and shows the page again at the same place (pass anchorInfo() taken before saving)
function stopEdit(info) { closePop(); editing = null; srcMode = false; route(); if (info) restoreScroll(info); }

// toolbar actions that only run a browser editing command
const CMD = {bold: ['bold'], italic: ['italic'], underline: ['underline'], undo: ['undo'], redo: ['redo'], h3: ['formatBlock', 'h3'], p: ['formatBlock', 'p'], ul: ['insertUnorderedList'], ol: ['insertOrderedList']};
async function linkAction() { const r = savedRange; const u = await ask('Link address', 'https://'); if (u && /^https:\/\//.test(u)) { restore(r); exec('createLink', u); } else if (u) toast('Use an address that starts with https://'); }
function imgAction() { pickImage((url, path) => { restore(savedRange); exec('insertHTML', `<p><img src="${esc(url)}"${path ? ` data-gh="${esc(path)}"` : ''} data-w="5.5" alt=""></p>`); sizeImgs(); }); }
function srcToggle() { const h = currentHtml(), t = $('ttl').innerHTML, y = scrollY; srcMode = !srcMode; overridesDraft(h, t); scrollTo(0, y); }
async function resetPage() {
  if (await ask('Restore the original text and pictures from the document for this page? Type YES to confirm.', '') !== 'YES') return;
  try {
    const id = editing, info = anchorInfo();
    if (backend === 'github') { await ghEdits(cur => { delete cur[id]; }, `Restore original ${id} (by ${gh.login})`); delete fileEdits[id]; }
    else await db.doc('edits/' + id).delete();
    delete overrides[id]; plain = null; toast('Original restored.'); stopEdit(info);
  } catch (err) { toast('Could not restore: ' + (err.message || err)); }
}
const ACT = {
  sbtoggle: toggleSidebar, edit: startEdit, addsec: addSection, addsub: addSubsection, addcourse: addCourse, sortcourses: sortCourses,
  moveup: () => moveItem(-1), movedown: () => moveItem(1), delitem: deleteItem,
  restore: () => restoreDialog((curId().match(/^c(\d+)/) || [0, 'courses'])[1]),
  cancel: () => stopEdit(anchorInfo()), link: linkAction, img: imgAction, eq: insertEquation, src: srcToggle, reset: resetPage, save
};

app.addEventListener('mousedown', e => { if (e.target.closest('.tools button')) e.preventDefault(); });
app.addEventListener('click', e => {
  const btn = e.target.closest('[data-act]');
  const img = e.target.closest('.editing .doc img');
  if (img && !srcMode) { e.preventDefault(); imgPop(img); return; }
  if (!btn) return;
  const a = btn.dataset.act;
  if (CMD[a]) return exec(...CMD[a]);
  if (ACT[a]) return ACT[a]();
});

// keep the draft while switching between visual and HTML modes: render once with the draft as a temporary override
function overridesDraft(html, title) { const id = editing, keep = overrides[id]; overrides[id] = {html, title}; route(); if (keep) overrides[id] = keep; else delete overrides[id]; }

function restore(r) { const d = $('docBody'); if (!d) return; d.focus(); if (r) { const s = getSelection(); s.removeAllRanges(); s.addRange(r); } }

async function save() {
  if (!backend) { toast('Sign in as an editor to save changes.'); return; }
  const html = sanitize(fixGh(currentHtml())), title = sanitize($('ttl').innerHTML);
  if (html === null) { toast('The editor is still loading, try again in a moment.'); return; }
  const info = anchorInfo();   // where you are on the page, so the page opens at the same spot after saving
  const id = editing, btn = app.querySelector('[data-act=save]'); btn.disabled = true; btn.textContent = 'Saving…';
  try {
    const val = {id, html, title, at: Date.now()};
    if (backend === 'github') { val.by = gh.login; await ghEdits(cur => { cur[id] = val; }, `Edit ${id} (by ${gh.login})`); fileEdits[id] = val; }
    else await db.doc('edits/' + id).set(val);
    overrides[id] = val; plain = null; toast(backend === 'github' ? 'Saved to GitHub. Visitors see it after the site refreshes (about 1–2 minutes).' : 'Saved. Everyone now sees the new version.', 5000); stopEdit(info); }
  catch (err) { btn.disabled = false; btn.textContent = 'Save'; toast('Could not save: ' + (err.message || err), 5000); }
}

// pictures
const fileIn = $('file');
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
  const SIZES = {s: '3', m: '4.5', l: '6.5'};
  pop.addEventListener('click', async e => {
    const p = e.target.closest('[data-p]')?.dataset.p; if (!p) return;
    if (p === 'rep') pickImage((url, path) => { img.src = url; if (path) img.dataset.gh = path; else delete img.dataset.gh; });
    if (SIZES[p]) { img.dataset.w = SIZES[p]; sizeImgs(); }
    if (p === 'alt') { const v = await ask('Picture description (for screen readers)', img.alt || ''); if (v !== null) img.alt = v; }
    if (p === 'del') { const par = img.parentElement; img.remove(); if (par && par.tagName === 'P' && !par.textContent.trim() && !par.children.length) par.remove(); }
    closePop();
  });
}
document.addEventListener('click', e => { if (pop && !pop.contains(e.target) && !e.target.closest('.editing .doc img')) closePop(); });

function ask(q, v) {
  return new Promise(res => {
    const d = modal(`<div role="dialog" aria-modal="true"><h4></h4><input type="text"><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-a="n">Cancel</button><button class="btn pri" data-a="y">OK</button></div></div>`);
    d.querySelector('h4').textContent = q; const i = d.querySelector('input'); i.value = v; i.focus();
    const done = r => { d.remove(); res(r); };
    d.addEventListener('click', e => { const a = e.target.dataset.a; if (a === 'y') done(i.value.trim()); if (a === 'n' || e.target === d) done(null); });
    i.addEventListener('keydown', e => { if (e.key === 'Enter') done(i.value.trim()); if (e.key === 'Escape') done(null); });
  });
}
window.addEventListener('beforeunload', e => { if (editing) { e.preventDefault(); e.returnValue = ''; } });

// ---------- dialog: add with position ----------
function askAdd(heading, rows, placeholder) {
  return new Promise(res => {
    const d = modal('<div role="dialog" aria-modal="true"><h4></h4><label style="display:block;font-size:14px">Title<input type="text" class="at"></label><label style="display:block;font-size:14px">Position (a number)<input type="text" inputmode="numeric" class="ap"></label><div class="ax" style="max-height:150px;overflow:auto;font-size:13px;margin:0 0 12px;color:#445"></div><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-a="n" type="button">Cancel</button><button class="btn pri" data-a="y" type="button">Add</button></div></div>');
    d.querySelector('h4').textContent = heading;
    const t = d.querySelector('.at'), p = d.querySelector('.ap'), ex = d.querySelector('.ax');
    p.placeholder = placeholder;
    if (rows.length) { const lead = document.createElement('div'); lead.style.fontWeight = 'bold'; lead.textContent = 'Existing (the new one takes the position you type and the rest move down):'; ex.appendChild(lead); }
    rows.forEach(r => { const row = document.createElement('div'); row.textContent = r; ex.appendChild(row); });
    const done = ok => { const n = parseInt(p.value, 10); d.remove(); res(ok ? {text: t.value.trim(), pos: n >= 1 ? n : null} : null); };
    d.addEventListener('click', e => { const a = e.target.dataset.a; if (a === 'y') done(true); if (a === 'n' || e.target === d) done(false); });
    d.addEventListener('keydown', e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
    t.focus();
  });
}
// ---------- end dialog ----------

// ---------- add / delete / move / restore pages from the website ----------
// Everything is saved in edits.json under these keys:
//   _courses  new courses     _added  new sections     _subs  new subsections
//   _deleted  ids of hidden pages (can be restored)
//   _order    display order: {courses:[ids], "c1":[section ids], "c1-s2":[subsection ids]}
// Page ids never change, so links, interactive figures and old edits keep working.
const listOf = k => Array.isArray(fileEdits[k]) ? fileEdits[k] : [];
const addedList = () => listOf('_added');
const deletedIds = () => listOf('_deleted');
const isDel = id => deletedIds().includes(id);
// The list stored under key k in an edits object (created when missing)
const listIn = (cur, k) => Array.isArray(cur[k]) ? cur[k] : (cur[k] = []);
const deletedIn = cur => Array.isArray(cur._deleted) ? cur._deleted : [];
const orderMap = () => (fileEdits._order && typeof fileEdits._order === 'object' && !Array.isArray(fileEdits._order)) ? fileEdits._order : {};
const orderObj = cur => (cur._order && typeof cur._order === 'object' && !Array.isArray(cur._order)) ? cur._order : (cur._order = {});
function byOrder(items, key, om) {
  const o = (om || orderMap())[key];
  if (!Array.isArray(o)) return items.slice();
  const pos = new Map(o.map((id, i) => [id, i]));
  const p = x => pos.has(x.id) ? pos.get(x.id) : Infinity;
  return items.slice().sort((a, b) => p(a) < p(b) ? -1 : p(a) > p(b) ? 1 : 0);
}
const isNumberedCourse = c => /^\s*\d/.test(String(ovTitle(c.id, c.title)));
const orderedCourses = () => byOrder(DATA.chapters, 'courses');
const visSections = c => byOrder(c.sections.filter(s => !isDel(s.id)), c.id);
const kidsAll = (c, s) => (c.subs || []).filter(u => u.parentId === s.id);
const kidsOf = (c, s) => byOrder(kidsAll(c, s).filter(u => !isDel(u.id)), s.id);
const flat = c => visSections(c).flatMap(s => [s, ...kidsOf(c, s)]);
const hidden = (c, x) => isDel(c.id) || isDel(x.id) || !!(x.isSub && isDel(x.parentId));

// Display numbers follow the order: course 2 > section 2.3 > subsection 2.3.1
function buildNum() {
  const out = {};
  let k = 0;
  orderedCourses().filter(c => !isDel(c.id)).forEach(c => {
    if (!isNumberedCourse(c)) return;
    const cn = String(++k); out[c.id] = cn;
    visSections(c).forEach((s, i) => {
      const sn = cn + '.' + (i + 1); out[s.id] = sn;
      kidsOf(c, s).forEach((u, j) => { out[u.id] = sn + '.' + (j + 1); });
    });
  });
  return out;
}
const num = id => (NUM || (NUM = buildNum()))[id];

// Rebuilds new courses, sections and subsections inside DATA from edits.json
function applyAdded() {
  if (!DATA) return;
  DATA.chapters.length = Math.min(DATA.chapters.length, baseChapterCount);
  DATA.chapters.forEach((c, i) => { if (baseCounts[i] !== undefined) c.sections.length = baseCounts[i]; c.subs = []; });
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
  DATA.chapters.forEach((c, i) => { c.sections.forEach(s => { s.ci = i; }); c.subs.forEach(u => { u.ci = i; }); });
  NUM = null;
}

function findItem(id) {
  let m = String(id).match(/^c(\d+)-s\d+-u\d+$/);
  if (m) { const c = DATA.chapters[+m[1]]; return (c && c.subs.find(x => x.id === id)) || null; }
  m = String(id).match(/^c(\d+)-s(\d+)$/);
  if (m) { const c = DATA.chapters[+m[1]]; return (c && c.sections[+m[2] - 1]) || null; }
  m = String(id).match(/^c(\d+)$/);
  return m ? (DATA.chapters[+m[1]] || null) : null;
}
const labelOf = id => { const it = findItem(id); return it ? textOf(/^c\d+$/.test(id) ? chTitle(it) : secTitle(it)) : ''; };
const plainTitle = x => textOf(ovTitle(x.id, x.title)).replace(/^\d+(?:\.\d+)*\.?\s*/, '');

// Put newId at position pos (1 = first) among the visible siblings; no pos = at the end
function insertInto(cur, items, key, keep, newId, pos) {
  const om = orderObj(cur), dl = deletedIn(cur);
  const all = byOrder(items, key, om);
  const subset = all.filter(x => !dl.includes(x.id) && keep(x));
  const ids = all.map(x => x.id);
  const at = pos >= 1 && pos <= subset.length ? ids.indexOf(subset[pos - 1].id) : -1;
  if (at < 0) ids.push(newId); else ids.splice(at, 0, newId);
  om[key] = ids;
}
// Swap an item with the previous (dir -1) or next (dir +1) visible sibling
function moveIn(cur, x, id, dir) {
  const om = orderObj(cur), dl = deletedIn(cur);
  const ordered = byOrder(x.items, x.key, om);
  const all = ordered.map(i => i.id);
  const vis = ordered.filter(i => !dl.includes(i.id) && x.keep(i)).map(i => i.id);
  const i = vis.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= vis.length) return false;
  const a = all.indexOf(vis[i]), b = all.indexOf(vis[j]);
  [all[a], all[b]] = [all[b], all[a]];
  om[x.key] = all;
  return true;
}
function ctxOf(id) {
  const it = findItem(id); if (!it) return null;
  if (/^c\d+$/.test(id)) return {it, items: DATA.chapters, key: 'courses', keep: isNumberedCourse};
  const c = DATA.chapters[it.ci];
  if (it.isSub) return {it, items: kidsAll(c, c.sections.find(x => x.id === it.parentId)), key: it.parentId, keep: () => true};
  return {it, items: c.sections, key: c.id, keep: () => true};
}

// ＋ Add section (you choose the position)
async function addSection() {
  const ci = +(curId().match(/^c(\d+)/) || [0, -1])[1];
  const c = DATA.chapters[ci];
  if (!c || backend !== 'github') { toast('Open a course page and sign in as an editor first.'); return; }
  const r = await askAdd('New section in ' + textOf(chTitle(c)), visSections(c).map(s => textOf(secTitle(s))), 'Empty = at the end');
  if (!r || !clean(r.text)) return;
  const text = clean(r.text).slice(0, 120);
  let newId = '';
  try {
    await ghEdits(cur => {
      const added = listIn(cur, '_added');
      const n = (baseCounts[ci] || 0) + added.filter(a => a.chapter === ci).length + 1;
      newId = 'c' + ci + '-s' + n;
      const label = (num(c.id) || ci) + '.' + (r.pos || n) + ' ' + text;
      added.push({chapter: ci, id: newId, title: label});
      cur[newId] = {id: newId, html: '<p>Write the notes for this section here.</p>', title: esc(label), at: Date.now(), by: gh.login};
      insertInto(cur, c.sections, c.id, () => true, newId, r.pos);
    }, 'Add section ' + text.slice(0, 60) + ' (by ' + gh.login + ')');
    afterAdd(newId, 'Section added. Edit it now and press Save.');
  } catch (err) { toast('Could not add the section: ' + (err.message || err), 6000); }
}

// ＋ Add subsection (under the section you are viewing, you choose the position)
async function addSubsection() {
  const m = curId().match(/^c(\d+)-s(\d+)$/);
  const ci = m ? +m[1] : -1, c = DATA.chapters[ci], par = c && c.sections[+m[2] - 1];
  if (!par || backend !== 'github') { toast('Open a section page and sign in as an editor first.'); return; }
  const r = await askAdd('New subsection in ' + textOf(secTitle(par)), kidsOf(c, par).map(u => textOf(secTitle(u))), 'Empty = at the end');
  if (!r || !clean(r.text)) return;
  const text = clean(r.text).slice(0, 120);
  let newId = '';
  try {
    await ghEdits(cur => {
      const subs = listIn(cur, '_subs');
      const n = subs.filter(u => u.section === par.id).length + 1;
      const label = (num(par.id) || (ci + '.' + m[2])) + '.' + (r.pos || n) + ' ' + text;
      newId = par.id + '-u' + n;
      subs.push({chapter: ci, section: par.id, id: newId, title: label});
      cur[newId] = {id: newId, html: '<p>Write the notes for this subsection here.</p>', title: esc(label), at: Date.now(), by: gh.login};
      insertInto(cur, kidsAll(c, par), par.id, () => true, newId, r.pos);
    }, 'Add subsection ' + text.slice(0, 60) + ' (by ' + gh.login + ')');
    afterAdd(newId, 'Subsection added. Edit it now and press Save.');
  } catch (err) { toast('Could not add the subsection: ' + (err.message || err), 6000); }
}

// ＋ Add course (alphabetical place unless you type a position)
async function addCourse() {
  if (backend !== 'github') { toast('Sign in as an editor first.'); return; }
  const numbered = orderedCourses().filter(x => !isDel(x.id) && isNumberedCourse(x));
  const r = await askAdd('New course', numbered.map(x => textOf(chTitle(x))), 'Empty = alphabetical place');
  if (!r || !clean(r.text)) return;
  const text = clean(r.text).slice(0, 120);
  let pos = r.pos;
  if (!pos) pos = numbered.filter(x => plainTitle(x).localeCompare(text, undefined, {sensitivity: 'base'}) < 0).length + 1;
  let newId = '';
  try {
    await ghEdits(cur => {
      const courses = listIn(cur, '_courses');
      newId = 'c' + (baseChapterCount + courses.length);
      const label = (numbered.length + 1) + '. ' + text;
      courses.push({id: newId, title: label});
      cur[newId] = {id: newId, html: '<p>Write the introduction to this course here.</p>', title: esc(label), at: Date.now(), by: gh.login};
      insertInto(cur, DATA.chapters, 'courses', isNumberedCourse, newId, pos);
    }, 'Add course ' + text.slice(0, 60) + ' (by ' + gh.login + ')');
    afterAdd(newId, 'Course added. Edit its introduction now and press Save, then use “＋ Add section”.');
  } catch (err) { toast('Could not add the course: ' + (err.message || err), 6000); }
}

// Sort all courses A–Z (unnumbered pages such as "About" keep their place)
async function sortCourses() {
  if (backend !== 'github') { toast('Sign in as an editor first.'); return; }
  if (await ask('Put all courses in A–Z order? Course and section numbers will change to match. Type YES to confirm.', '') !== 'YES') return;
  try {
    await ghEdits(cur => {
      const om = orderObj(cur);
      const all = byOrder(DATA.chapters, 'courses', om);
      const sorted = all.filter(isNumberedCourse).sort((a, b) => plainTitle(a).localeCompare(plainTitle(b), undefined, {sensitivity: 'base'}));
      let j = 0;
      om.courses = all.map(c => isNumberedCourse(c) ? sorted[j++].id : c.id);
    }, 'Sort courses A-Z (by ' + gh.login + ')');
    syncOverrides(); route(); toast('Courses are now in A–Z order.');
  } catch (err) { toast('Could not sort: ' + (err.message || err), 6000); }
}

// ↑ / ↓ move the page you are viewing among its siblings
async function moveItem(dir) {
  const id = curId(), x = backend === 'github' && ctxOf(id);
  if (!x) return;
  const probe = {_order: JSON.parse(JSON.stringify(orderMap())), _deleted: deletedIds().slice()};
  if (!moveIn(probe, x, id, dir)) { toast('It is already the ' + (dir < 0 ? 'first' : 'last') + ' one.'); return; }
  try {
    await ghEdits(cur => { moveIn(cur, x, id, dir); }, 'Move ' + id + (dir < 0 ? ' up' : ' down') + ' (by ' + gh.login + ')');
    const y = scrollY; syncOverrides(); route(); scrollTo(0, y); toast('Moved. Numbers updated.');
  } catch (err) { toast('Could not move: ' + (err.message || err), 6000); }
}

function afterAdd(newId, message) {
  syncOverrides(); applyAdded();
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
    await ghEdits(cur => { const d = listIn(cur, '_deleted'); if (!d.includes(id)) d.push(id); }, 'Delete ' + id + ' (by ' + gh.login + ')');
    plain = null;
    toast('Deleted. Use “Restore deleted…” to bring it back.', 5000);
    const sub = id.match(/^(c\d+-s\d+)-u\d+$/);
    location.hash = sub ? sub[1] : /^c\d+$/.test(id) ? 'home' : 'c' + id.match(/^c(\d+)/)[1];
  } catch (err) { toast('Could not delete: ' + (err.message || err), 6000); }
}

async function restoreItem(id) {
  try {
    await ghEdits(cur => { cur._deleted = deletedIn(cur).filter(x => x !== id); }, 'Restore ' + id + ' (by ' + gh.login + ')');
    const y = scrollY; syncOverrides(); route(); scrollTo(0, y); toast('Restored.');
  } catch (err) { toast('Could not restore: ' + (err.message || err), 6000); }
}

function restoreDialog(scope) {
  const rows = deletedIds().filter(id => scope === 'courses' ? /^c\d+$/.test(id) : id.startsWith('c' + scope + '-s')).map(id => ({id, label: labelOf(id)})).filter(r => r.label);
  if (!rows.length) { toast('Nothing to restore.'); return; }
  const d = modal('<div role="dialog" aria-modal="true"><h4>Restore deleted pages</h4><div class="rs"></div><div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="btn" data-a="n" type="button">Close</button></div></div>');
  const box = d.querySelector('.rs');
  rows.forEach(r => {
    const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;align-items:center;justify-content:space-between;margin:6px 0';
    const t = document.createElement('span'); t.textContent = r.label;
    const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.textContent = 'Restore'; b.dataset.r = r.id;
    row.append(t, b); box.appendChild(row);
  });
  d.addEventListener('click', async e => {
    const id = e.target.dataset.r;
    if (id) { e.target.disabled = true; await restoreItem(id); d.remove(); }
    else if (e.target.dataset.a === 'n' || e.target === d) d.remove();
  });
}

// ---------- equations: type LaTeX, saved as real MathML (needs temml.min.js) ----------
const EQ_GROUPS = [
  ['Greek', [['α','\\alpha'],['β','\\beta'],['γ','\\gamma'],['δ','\\delta'],['ε','\\varepsilon'],['ζ','\\zeta'],['η','\\eta'],['θ','\\theta'],['λ','\\lambda'],['μ','\\mu'],['ν','\\nu'],['ξ','\\xi'],['π','\\pi'],['ρ','\\rho'],['σ','\\sigma'],['τ','\\tau'],['φ','\\varphi'],['χ','\\chi'],['ψ','\\psi'],['ω','\\omega'],['Γ','\\Gamma'],['Δ','\\Delta'],['Θ','\\Theta'],['Λ','\\Lambda'],['Ξ','\\Xi'],['Π','\\Pi'],['Σ','\\Sigma'],['Φ','\\Phi'],['Ψ','\\Psi'],['Ω','\\Omega']]],
  ['Operators', [['±','\\pm'],['∓','\\mp'],['×','\\times'],['÷','\\div'],['·','\\cdot'],['∘','\\circ'],['∞','\\infty'],['∂','\\partial'],['∇','\\nabla'],['′','\\prime'],['…','\\ldots'],['⋯','\\cdots'],['∴','\\therefore'],['∵','\\because']]],
  ['Relations and logic', [['≤','\\le'],['≥','\\ge'],['≠','\\ne'],['≈','\\approx'],['≡','\\equiv'],['∼','\\sim'],['≅','\\cong'],['∝','\\propto'],['≪','\\ll'],['≫','\\gg'],['∈','\\in'],['∉','\\notin'],['⊂','\\subset'],['⊆','\\subseteq'],['⊃','\\supset'],['⊇','\\supseteq'],['∪','\\cup'],['∩','\\cap'],['∅','\\emptyset'],['∀','\\forall'],['∃','\\exists'],['¬','\\neg'],['∧','\\wedge'],['∨','\\vee']]],
  ['Arrows and sets', [['→','\\to'],['←','\\leftarrow'],['↔','\\leftrightarrow'],['⇒','\\Rightarrow'],['⇐','\\Leftarrow'],['⇔','\\Leftrightarrow'],['↦','\\mapsto'],['ℝ','\\mathbb{R}'],['ℕ','\\mathbb{N}'],['ℤ','\\mathbb{Z}'],['ℚ','\\mathbb{Q}'],['ℂ','\\mathbb{C}']]],
  ['Templates', [['a/b','\\frac{a}{b}'],['x²','x^{2}'],['xₙ','x_{n}'],['√x','\\sqrt{x}'],['ⁿ√x','\\sqrt[n]{x}'],['Σ','\\sum_{n=1}^{\\infty} a_n'],['Π','\\prod_{i=1}^{n} a_i'],['∫','\\int_{a}^{b} f(x)\\,dx'],['lim','\\lim_{x \\to a} f(x)'],['sup','\\sup_{x \\in A} x'],['inf','\\inf_{x \\in A} x'],['|x|','\\left| x \\right|'],['( )','\\left( x \\right)'],['x̄','\\overline{x}'],['v⃗','\\vec{v}'],['(n k)','\\binom{n}{k}'],['matrix','\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'],['cases','\\begin{cases} x & x \\ge 0 \\\\ -x & x < 0 \\end{cases}']]]
];
function texToMath(tex, display) {
  const out = temml.renderToString(tex, {displayMode: !!display, throwOnError: true});
  const m = new DOMParser().parseFromString(out, 'text/html').body.querySelector('math');
  if (!m) throw new Error('This formula could not be shown.');
  m.querySelectorAll('annotation, annotation-xml').forEach(a => a.remove());
  m.querySelectorAll('semantics').forEach(x => x.replaceWith(...Array.from(x.childNodes)));
  m.setAttribute('data-tex', tex);   // keeps the LaTeX so the equation can be edited again
  if (display) m.setAttribute('display', 'block'); else m.removeAttribute('display');
  return m.outerHTML;
}
function equationDialog(existing) {
  return new Promise(res => {
    if (!window.temml) { toast('The equation tool is not installed yet: upload temml.min.js and add it to index.html (see the instructions).', 8000); res(null); return; }
    const d = modal('<div role="dialog" aria-modal="true" style="max-width:680px;max-height:92vh;overflow:auto"><h4>Equation</h4><div class="eqnote" style="font-size:13px;color:#445;margin:0 0 6px"></div><div class="eqpal"></div>' +
      '<textarea class="eqsrc" rows="3" spellcheck="false" placeholder="Type LaTeX, for example  \\frac{a}{b}  or  \\sum_{n=1}^{\\infty} a_n" style="width:100%;margin-top:10px;font:15px/1.4 ui-monospace,Consolas,monospace;padding:8px;border:1px solid #bbb;border-radius:8px;color:#111;background:#fff"></textarea>' +
      '<div class="eqprev" style="min-height:56px;margin:8px 0;padding:8px;border:1px dashed #bbb;border-radius:8px;overflow-x:auto;background:#fafafa;font-size:18px"></div>' +
      '<div style="display:flex;gap:16px;align-items:center;margin-bottom:10px;font-size:14px;flex-wrap:wrap"><label><input type="radio" name="eqm" value="inline" style="width:auto;min-height:0;margin:0 5px 0 0"> Inline (inside a sentence)</label><label><input type="radio" name="eqm" value="display" checked style="width:auto;min-height:0;margin:0 5px 0 0"> Display (on its own line)</label></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="btn rm" data-a="rm" type="button">Remove equation</button><button class="btn" data-a="n" type="button">Cancel</button><button class="btn pri" data-a="y" type="button"></button></div></div>');
    const pal = d.querySelector('.eqpal'), src = d.querySelector('.eqsrc'), prev = d.querySelector('.eqprev'), note = d.querySelector('.eqnote');
    const mode = () => d.querySelector('input[name=eqm]:checked').value === 'display';
    const preview = () => {
      const tex = src.value.trim();
      if (!tex) { prev.style.color = '#667'; prev.textContent = 'The preview appears here.'; return null; }
      try { const html = texToMath(tex, mode()); const s = sanitize(html); prev.style.color = '#111'; prev.innerHTML = s === null ? '' : s; return html; }
      catch (err) { prev.style.color = '#b42318'; prev.textContent = 'Check the formula: ' + String(err.message || err).slice(0, 170); return null; }
    };
    const ins = t => { const a = src.selectionStart, b = src.selectionEnd; src.value = src.value.slice(0, a) + t + src.value.slice(b); src.focus(); src.selectionStart = src.selectionEnd = a + t.length; preview(); };
    EQ_GROUPS.forEach(([name, items]) => {
      const h = document.createElement('div'); h.textContent = name; h.style.cssText = 'font-size:12px;color:#667;margin:8px 0 3px;text-transform:uppercase;letter-spacing:.04em';
      const row = document.createElement('div'); row.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px';
      items.forEach(([label, tex]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.style.cssText = 'min-height:34px;padding:0 9px;font-size:15px'; b.textContent = label; b.title = tex; b.addEventListener('click', () => ins(tex)); row.appendChild(b); });
      pal.append(h, row);
    });
    d.querySelector('[data-a=y]').textContent = existing ? 'Update' : 'Insert';
    if (!existing) d.querySelector('.rm').remove();
    if (existing) {
      src.value = existing.getAttribute('data-tex') || '';
      d.querySelector('input[value=' + (existing.getAttribute('display') === 'block' ? 'display' : 'inline') + ']').checked = true;
      if (!src.value) note.textContent = 'This equation came from the original notes and cannot be opened as LaTeX. Type a new one to replace it.';
    } else note.textContent = 'Click a symbol or template, or type LaTeX. The result is saved as a real, selectable equation.';
    const close = v => { d.remove(); res(v); };
    const accept = () => { const html = preview(); if (html) close({html, display: mode()}); };
    d.addEventListener('click', e => {
      const a = e.target.dataset.a;
      if (a === 'y') accept();
      else if (a === 'rm') close({remove: true});
      else if (a === 'n' || e.target === d) close(null);
    });
    d.addEventListener('change', e => { if (e.target.name === 'eqm') preview(); });
    src.addEventListener('input', preview);
    d.addEventListener('keydown', e => { if (e.key === 'Escape') close(null); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) accept(); });
    src.focus(); preview();
  });
}
async function insertEquation() {
  const r = savedRange, y = scrollY;
  const out = await equationDialog(null);
  if (!out || !out.html) return;
  const html = out.display ? '<p>' + out.html + '</p>' : out.html + '&nbsp;';
  restore(r);
  const root = $('docBody'), sel = getSelection();
  if (root && sel.rangeCount && root.contains(sel.anchorNode)) exec('insertHTML', html);
  else if (root) root.insertAdjacentHTML('beforeend', html);
  scrollTo(0, y);   // closing the dialog and refocusing the page must not move the view
}
// Double-click an equation while editing to change or remove it
app.addEventListener('dblclick', async e => {
  const root = $('docBody');
  const m = editing && !srcMode && root && e.target.closest ? e.target.closest('math') : null;
  if (!m || !root.contains(m)) return;
  e.preventDefault();
  const y = scrollY;
  const out = await equationDialog(m);
  if (!out) return;
  if (out.remove) { const p = m.parentElement; m.remove(); if (p && p.tagName === 'P' && !p.textContent.trim() && !p.children.length) p.remove(); scrollTo(0, y); return; }
  const tmp = document.createElement('div'); tmp.innerHTML = out.html;
  const fresh = tmp.firstElementChild;
  if (fresh) {
    m.replaceWith(fresh);
    const r = document.createRange(); r.setStartAfter(fresh); r.collapse(true);   // caret goes after the equation, so saving returns to this line
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); savedRange = r.cloneRange();
  }
  scrollTo(0, y);
});

// ---------- yellow highlight pen ----------
// Select text on a page while signed in as editor: a pop-up offers "Highlight" and "Remove highlight".
// The highlight is saved into that page's text (as <mark class="hl">) and shows for every visitor.
const normWs = s => String(s).replace(/\s+/g, ' ').trim();
function textNodesOf(root) {
  const out = [];
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: n => {
    const live = n.parentElement && n.parentElement.closest('.live');
    return live && root.contains(live) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
  }});
  for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n);
  return out;
}
// How many characters of page text (interactive figures excluded) come before this point
function pointOffset(root, container, offset) {
  const r = document.createRange(); r.setStart(root, 0); r.setEnd(container, offset);
  let pos = 0;
  for (const n of textNodesOf(root)) {
    if (n === container) { pos += offset; break; }
    if (r.intersectsNode(n)) pos += n.nodeValue.length;
  }
  return pos;
}
const markEl = () => { const m = document.createElement('mark'); m.className = 'hl'; return m; };
function wrapRange(root, start, end) {
  let pos = 0; const doneMath = new Set();
  for (const n of textNodesOf(root)) {
    const len = n.nodeValue.length, a = Math.max(start, pos), b = Math.min(end, pos + len);
    const lo = a - pos, hi = b - pos; pos += len;
    if (b <= a || !/\S/.test(n.nodeValue.slice(lo, hi))) continue;
    const par = n.parentElement, mth = par && par.closest('math');
    if (mth && root.contains(mth)) {   // formulas are highlighted as a whole
      if (!doneMath.has(mth) && !mth.closest('mark.hl')) { doneMath.add(mth); const m = markEl(); mth.before(m); m.appendChild(mth); }
      continue;
    }
    const inMark = par && par.closest('mark.hl');
    if (inMark && root.contains(inMark)) continue;   // already highlighted
    let node = n;
    if (hi < len) node.splitText(hi);
    if (lo > 0) node = node.splitText(lo);
    const m = markEl(); node.parentNode.insertBefore(m, node); m.appendChild(node);
  }
}
function unwrapRange(root, start, end) {
  let pos = 0; const marks = new Set();
  for (const n of textNodesOf(root)) {
    const len = n.nodeValue.length, a = Math.max(start, pos), b = Math.min(end, pos + len); pos += len;
    if (b <= a) continue;
    const m = n.parentElement && n.parentElement.closest('mark.hl');
    if (m && root.contains(m)) marks.add(m);
  }
  marks.forEach(m => { m.replaceWith(...Array.from(m.childNodes)); });
  root.normalize();
}

let hlSel = null, hlPop = null, hlT = null, hlKeep = false;
function hideHlPop() { if (hlPop) { hlPop.remove(); hlPop = null; } }
function showHlPop(rect) {
  if (!hlPop) {
    hlPop = document.createElement('div'); hlPop.className = 'hlpop';
    hlPop.setAttribute('role', 'toolbar'); hlPop.setAttribute('aria-label', 'Highlight');
    hlPop.innerHTML = '<button type="button" class="y" data-h="add">🖍 Highlight</button><button type="button" data-h="remove">Remove highlight</button>';
    hlPop.addEventListener('mousedown', e => e.preventDefault());
    hlPop.addEventListener('pointerdown', () => { hlKeep = true; setTimeout(() => { hlKeep = false; }, 900); });
    hlPop.addEventListener('click', e => { const b = e.target.closest('[data-h]'); if (b) doHighlight(b.dataset.h); });
    document.body.appendChild(hlPop);
  }
  const w = hlPop.offsetWidth || 270, coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  let top = coarse ? rect.bottom + 12 : rect.top - 52;
  if (top < 8) top = rect.bottom + 12;
  top = Math.min(top, innerHeight - 56);
  hlPop.style.top = top + 'px';
  hlPop.style.left = Math.max(8, Math.min(rect.left + rect.width / 2 - w / 2, innerWidth - w - 8)) + 'px';
}
function checkSel() {
  if (hlKeep) return;
  const sel = getSelection(), root = $('docBody');
  if (!canEdit || backend !== 'github' || !root || !sel.rangeCount || sel.isCollapsed) { hlSel = null; hideHlPop(); return; }
  const range = sel.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer) || !range.toString().trim()) { hlSel = null; hideHlPop(); return; }
  hlSel = {id: curId(), text: range.toString(), start: pointOffset(root, range.startContainer, range.startOffset), end: pointOffset(root, range.endContainer, range.endOffset)};
  showHlPop(range.getBoundingClientRect());
}
// One selection listener: remembers the caret while editing and (debounced) shows the highlight pop-up
document.addEventListener('selectionchange', () => {
  if (editing && !srcMode) keepSel();
  clearTimeout(hlT); hlT = setTimeout(checkSel, 180);
});
window.addEventListener('scroll', () => { if (hlPop) { clearTimeout(hlT); hlT = setTimeout(checkSel, 60); } }, {passive: true});

async function doHighlight(mode) {
  const sel = hlSel;
  hideHlPop();
  if (!sel || backend !== 'github') return;
  const root = $('docBody');
  if (editing) {   // in edit mode the change is part of the page until you press Save
    if (!root || editing !== sel.id) return;
    if (mode === 'add') wrapRange(root, sel.start, sel.end); else unwrapRange(root, sel.start, sel.end);
    getSelection().removeAllRanges();
    toast('Press Save to keep this change.');
    return;
  }
  const it = findItem(sel.id); if (!it) return;
  const work = document.createElement('div');
  work.innerHTML = ovHtml(sel.id, /^c\d+$/.test(sel.id) ? it.intro : it.html);
  const all = textNodesOf(work).map(n => n.nodeValue).join('');
  if (normWs(all.slice(sel.start, sel.end)) !== normWs(sel.text)) { toast('Could not highlight this selection. Select plain text, not an interactive figure.', 6000); return; }
  if (mode === 'add') wrapRange(work, sel.start, sel.end); else unwrapRange(work, sel.start, sel.end);
  const html = sanitize(work.innerHTML);
  if (html === null) { toast('The editor is still loading, try again in a moment.'); return; }
  try {
    await ghEdits(cur => {
      const o = cur[sel.id] && typeof cur[sel.id] === 'object' ? cur[sel.id] : {};
      cur[sel.id] = {...o, id: sel.id, html, at: Date.now(), by: gh.login};
    }, (mode === 'add' ? 'Highlight' : 'Remove highlight') + ' in ' + sel.id + ' (by ' + gh.login + ')');
    overrides[sel.id] = fileEdits[sel.id]; plain = null;
    const live = $('docBody');   // update the page on screen without reloading it
    if (live && curId() === sel.id) { if (mode === 'add') wrapRange(live, sel.start, sel.end); else unwrapRange(live, sel.start, sel.end); }
    getSelection().removeAllRanges();
  } catch (err) { toast('Could not save the highlight: ' + (err.message || err), 6000); }
}

// ---------- Secure Cloudflare editor backend ----------
const WORKER = 'https://mathematics-editor-api.rakibahmed1415.workers.dev';
const SESSION_KEY = 'mathEditorSession';
let gh = null;
const tok = {
  get(){try{return localStorage.getItem(SESSION_KEY)||sessionStorage.getItem(SESSION_KEY);}catch(e){return null;}},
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
const ghReadEdits = () => workerRequest('/api/edits');
async function ghEdits(mutate,message){
  for(let n=0;n<3;n++){
    const latest=await ghReadEdits(),data=latest.data&&typeof latest.data==='object'?latest.data:{};
    mutate(data);
    try{await workerRequest('/api/edits',{method:'PUT',body:JSON.stringify({data,sha:latest.sha||null,message})});fileEdits=data;NUM=null;return data;}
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
    loadEdits((await ghReadEdits()).data);
    setLoginUi();if(!editing)route();
    if(!quiet)toast('Signed in. You can now edit and save website content.',4500);
    return true;
  }catch(err){if(!quiet)toast(err.message||String(err),7000);else tok.clear();return false;}
}
function ghLogout(){gh=null;backend=null;canEdit=false;editing=null;srcMode=false;tok.clear();setLoginUi();route();toast('Signed out.');}
function setLoginUi(){
  const b=$('loginBtn');b.classList.remove('hide');
  const lock='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 '+(gh?'7.5-2':'8 0v4')+'"/></svg>';
  b.innerHTML=lock;const t=gh?'Sign out ('+gh.login+')':'Editor login';b.title=t;b.setAttribute('aria-label',t);b.classList.toggle('on',!!gh);
  $('edBadge').classList.toggle('hide',!canEdit);
}
$('loginBtn').addEventListener('click',()=>{if(gh)ghLogout();else loginDialog();});
function loginDialog(){
  const d=modal(`<div role="dialog" aria-modal="true" aria-labelledby="lgT" class="lg"><h4 id="lgT">Editor login</h4>
    <input type="password" id="lgPassword" placeholder="Enter your editor password" autocomplete="current-password" aria-label="Editor password">
    <label><input type="checkbox" id="lgKeep"> Keep me signed in on this device</label>
    <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-a="n" type="button">Cancel</button><button class="btn pri" data-a="y" type="button">Sign in</button></div></div>`);
  const i=d.querySelector('#lgPassword');i.focus();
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
    DATA.chapters.forEach(c => { c.subs = []; });
    window.__secImgs = {}; for (const c of DATA.chapters) for (const x of [{id: c.id, html: c.intro}, ...c.sections]) window.__secImgs[x.id] = [...(x.html || '').matchAll(/src="media\/([^"]+)"/g)].map(m => m[1]);
  } catch (err) { app.innerHTML = '<p style="padding:40px">Could not load the notes. Please reload the page.</p>'; return; }
  try { const e = await fetch('edits.json?v=' + Date.now(), {cache: 'no-store'}); if (e.ok) { const j = await e.json(); if (j && typeof j === 'object' && !Array.isArray(j)) { fileEdits = j; overrides = {...j}; } } } catch (e) {}
  applyAdded();
  route();
  if (!window.claude?.use) { if (window.top !== window.self) return; setLoginUi(); const t = tok.get(); if (t) { gh={token:t,login:'Editor'}; workerRequest('/api/edits').then(({data})=>{loadEdits(data);canEdit=true;backend='github';setLoginUi();if(!editing)route();}).catch(()=>{tok.clear();gh=null;setLoginUi();}); } return; }
  try {
    const user = await claude.use('user');
    canEdit = !!(user && ((await user.isOwner()) || (await user.canEdit())));
    if (canEdit) { $('edBadge').classList.remove('hide'); assets = await claude.use('assets'); backend = 'claude'; }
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
