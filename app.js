/* ==========================================================================
   Mathematics website
   Routing, rendering, editor, editor login, tests and progress.

   CONTENTS
    1. Constants and state
    2. Utilities (DOM helpers, toast, modal, dialogs)
    3. Injected stylesheet
    4. Sidebar toggle and editor menu
    5. Content model (editor overrides, titles, plain text)
    6. Scroll-position helpers
    7. Tests and progress
    8. Views (home, sidebar, page, toolbar, search) and routing
    9. Google search suggestions
   10. Editing core (toolbar actions, save, pictures, dialogs)
   10b. Word-like formatting, colours, tables and keyboard shortcuts
   11. Course structure (add / delete / move / restore)
   12. Equations (LaTeX -> MathML)
   13. Highlight pen
   14. Secure Cloudflare editor backend
   15. Page zoom (zooms only the page, never the header)
   16. Whiteboard (floating, draggable, corner-resizable)
   16b. Interactive figures (2D, 3D, complex, manifolds, topology)
   16c. AI maths tutor (floating chat window)
   16e. Interactive Figure Lab (floating window, for all visitors)
   16f. Font switch (original font / Times New Roman, for all visitors)
   16g. Colour themes (original blue / maroon, for all visitors)
   16h. TRANSFORMATIONS (fourth kind of interactive figure, k: 'tf')
   16k. Editing the chapter figures (LF figures)
   17. Start-up
   ========================================================================== */
{

/* ==========================================================================
   1. CONSTANTS AND STATE
   ========================================================================== */
const $ = id => document.getElementById(id);
const app = $('app'), qEl = $('q'), fileIn = $('file');

const ESC = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
const PASS = 70, PKEY = 'mathProgress';            // test pass mark (%) and localStorage key
const SB_KEY = 'mathSidebarHidden';                // sidebar visibility key
const SESSION_KEY = 'mathEditorSession';           // editor session key
const WORKER = 'https://mathematics-editor-api.rakibahmed1415.workers.dev';
const RC = 2 * Math.PI * 8;                        // circumference of the small progress ring
const TA = 'width:100%;font:inherit;padding:8px;border:1px solid #bbb;border-radius:8px;color:#111;background:#fff;margin:4px 0';

// Attributes DOMPurify must keep so MathML (equations) survives sanitizing
const MATH_ATTR = ['display', 'stretchy', 'form', 'mathvariant', 'width', 'columnalign', 'accent', 'accentunder', 'fence', 'separator', 'lspace', 'rspace', 'linethickness', 'rowspacing', 'columnspacing', 'movablelimits', 'largeop', 'symmetric', 'minsize', 'maxsize', 'scriptlevel', 'displaystyle', 'notation', 'open', 'close', 'separators', 'align', 'rowalign', 'columnlines', 'rowlines', 'frame', 'height', 'depth', 'voffset', 'data-w', 'data-tex', 'data-align', 'data-grid', 'loading', 'type', 'start'];

// Page model
let DATA = null, NUM = null, plain = null;
let baseCounts = [], baseChapterCount = 0;
let fileEdits = {}, overrides = {}, localPics = {};

// Editor state
let backend = null, db = null, assets = null, gh = null;
let canEdit = false, editing = null, srcMode = false;
let savedRange = null, selImg = null, pop = null, onPicked = null;
let activeEquationDialogClose = null;

// Highlight pen state
let hlSel = null, hlPop = null, hlT = null, hlKeep = false;

// Test progress (kept on the visitor's device)
let PROG = null;

// Search debounce timer
let qT;


/* ==========================================================================
   2. UTILITIES
   ========================================================================== */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);
const clean = s => String(s).replace(/\s+/g, ' ').trim();
const normWs = clean;
// Runs fn at most once per screen frame, with the latest arguments
const perFrame = fn => {
  let id = 0, args;
  const run = (...a) => { args = a; if (!id) id = requestAnimationFrame(() => { id = 0; fn(...args); }); };
  run.cancel = () => { cancelAnimationFrame(id); id = 0; };
  return run;
};
const exec = (c, v) => editorExec(c, v);
const sanitize = h => window.DOMPurify
  ? DOMPurify.sanitize(h, {ADD_ATTR: MATH_ATTR, FORBID_TAGS: ['style', 'script', 'iframe', 'form', 'input']})
  : null;

// Plain text of an HTML string; parsed in an inert document so pictures are not downloaded
const textOf = h => clean(new DOMParser().parseFromString(String(h), 'text/html').body.textContent);

const toast = (m, ms = 2600) => {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = m;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
};

// Opens a modal overlay (.dlg) with the given inner HTML
const modal = inner => {
  const d = document.createElement('div');
  d.className = 'dlg'; d.innerHTML = inner;
  document.body.appendChild(d);
  return d;
};

// Single-line text prompt. Resolves with the text, or null when cancelled
function ask(q, v) {
  return new Promise(res => {
    const d = modal('<div role="dialog" aria-modal="true"><h4></h4><input type="text"><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-a="n">Cancel</button><button class="btn pri" data-a="y">OK</button></div></div>');
    d.querySelector('h4').textContent = q;
    const i = d.querySelector('input'); i.value = v; i.focus();
    const done = r => { d.remove(); res(r); };
    d.addEventListener('click', e => { const a = e.target.dataset.a; if (a === 'y') done(i.value.trim()); if (a === 'n' || e.target === d) done(null); });
    i.addEventListener('keydown', e => { if (e.key === 'Enter') done(i.value.trim()); if (e.key === 'Escape') done(null); });
  });
}
// Confirmation prompt: the visitor must type YES (any letter case)
const confirmYes = async q => String(await ask(q, '') || '').toUpperCase() === 'YES';

// Dialog: add an item with a title and a position
function askAdd(heading, rows, placeholder) {
  return new Promise(res => {
    const d = modal('<div role="dialog" aria-modal="true"><h4></h4><label style="display:block;font-size:14px">Title<input type="text" class="at"></label><label style="display:block;font-size:14px">Position (a number)<input type="text" inputmode="numeric" class="ap"></label><div class="ax" style="max-height:150px;overflow:auto;font-size:13px;margin:0 0 12px;color:#445"></div><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-a="n" type="button">Cancel</button><button class="btn pri" data-a="y" type="button">Add</button></div></div>');
    d.querySelector('h4').textContent = heading;
    const t = d.querySelector('.at'), p = d.querySelector('.ap'), ex = d.querySelector('.ax');
    p.placeholder = placeholder;
    if (rows.length) {
      const lead = document.createElement('div');
      lead.style.fontWeight = 'bold';
      lead.textContent = 'Existing (the new one takes the position you type and the rest move down):';
      ex.appendChild(lead);
    }
    rows.forEach(r => { const row = document.createElement('div'); row.textContent = r; ex.appendChild(row); });
    const done = ok => { const n = parseInt(p.value, 10); d.remove(); res(ok ? {text: t.value.trim(), pos: n >= 1 ? n : null} : null); };
    d.addEventListener('click', e => { const a = e.target.dataset.a; if (a === 'y') done(true); if (a === 'n' || e.target === d) done(false); });
    d.addEventListener('keydown', e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
    t.focus();
  });
}


/* ==========================================================================
   3. INJECTED STYLESHEET
   One stylesheet: highlight pen, collapsible sidebar, editor menu, tests,
   progress rings and dashboard (index.html does not change).
   ========================================================================== */
{
  const st = document.createElement('style');
  st.textContent = `
/* highlight pen */
.doc mark.hl{background:#ffeb3b;color:inherit;padding:0 1px;border-radius:2px}
.hlpop{position:fixed;z-index:70;display:flex;gap:6px;background:#1c2633;border-radius:10px;padding:6px;box-shadow:0 6px 20px rgba(0,0,0,.35)}
.hlpop button{min-height:38px;padding:0 12px;border:0;border-radius:8px;font-size:14px;cursor:pointer;color:#fff;background:#33465e}
.hlpop button.y{background:#ffeb3b;color:#222}

/* sidebar toggle */
.sbtog{width:34px;height:34px;min-height:0;padding:0;border:1px solid #cdd6e2;border-radius:8px;background:#fff;color:#1c2633;font-size:18px;line-height:1;cursor:pointer}
.sbtog:hover{background:#eef3f9}
.side .sbtog{float:right;margin:0 0 6px 8px}
.sbtog.fl{display:none;position:fixed;top:72px;left:10px;z-index:45;box-shadow:0 2px 8px rgba(0,0,0,.2)}
.wrap.nosb{grid-template-columns:minmax(0,1fr) !important;max-width:none !important}
.wrap.nosb .side{display:none !important}
.wrap.nosb .paper{max-width:none}
.wrap.nosb .sbtog.fl{display:block}

/* editor menu */
.emw{position:relative;display:inline-flex;align-items:center;gap:10px;flex-wrap:wrap;overflow:visible !important}
.emenu{position:absolute;top:calc(100% + 6px);left:0;z-index:60;display:flex;flex-direction:column;gap:4px;min-width:240px;max-width:min(92vw,320px);padding:8px;background:#fff;color:#1c2633;border:1px solid #cdd6e2;border-radius:12px;box-shadow:0 12px 30px rgba(0,0,0,.22)}
.emenu[hidden]{display:none}
.emenu .btn{width:100%;text-align:left;justify-content:flex-start}
.msep{height:1px;background:#e3e9f1;margin:4px 0}

/* progress bars and badges */
.qpbar{height:8px;border-radius:99px;background:rgba(120,130,150,.28);overflow:hidden;margin:6px 0 2px}
.qpbar i{display:block;height:100%;background:#1f9d55;border-radius:99px;transition:width .3s}
.sbprog{margin:2px 0 10px;font-size:12px}
.qpc{margin-left:6px;font-size:11px;opacity:.75;white-space:nowrap}
.qpc.ok{color:#1f9d55;opacity:1;font-weight:700}
.cc .qpbar{margin-top:8px}

/* test card on a page */
.qzcard{display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:26px 0 6px;padding:14px 16px;border:1px solid rgba(120,130,150,.35);border-radius:12px;background:rgba(31,157,85,.07)}
.qzmeta{font-size:13px;opacity:.75;margin-top:2px}
.qzside{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.qzbest{font-weight:700;font-size:14px}

/* test dialogs */
.qz .qi{margin:12px 0;padding:10px 12px;border:1px solid rgba(120,130,150,.35);border-radius:10px}
.qz .qq{margin-bottom:6px}
.qz .qmk{font-size:12px;opacity:.7;white-space:nowrap}
.qz .opt,.qz .orow{display:flex;gap:8px;align-items:flex-start;margin:6px 0}
.qz .opt{cursor:pointer}
.qz .orow{align-items:center}
.qz input[type=radio]{width:auto !important;min-height:0 !important;margin:4px 0 0 !important;flex:none}
.qz .orow input[type=radio]{margin:0 !important}
.qz .orow .ot{flex:1;margin:0}
.qz input[type=text]{margin:4px 0}
.qz .ok{color:#16a34a}
.qz .bad{color:#dc2626}
.qz .qsum{padding:10px 12px;border-radius:10px;background:rgba(31,157,85,.1);margin:8px 0}
.qz .qpct{font-size:30px;font-weight:800;line-height:1.1}
.qz .qex,.qz .qmodel,.qz .qyour{margin-top:6px;font-size:14px;white-space:pre-wrap}
.qz .qrow{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
.qz .qh{font-weight:700;margin:16px 0 6px}
.qz .qfoot{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px}
.qz .qwarn{color:#b45309;font-size:14px;margin-top:8px}

/* progress ring on the left of every section and subsection */
.qring{display:inline-block;width:18px;height:18px;vertical-align:-4px;margin-right:7px;flex:none}
.qring svg{display:block;width:100%;height:100%}
.qring circle{fill:none;stroke-width:3}
.qring .bg{stroke:rgba(120,130,150,.35)}
.qring.none .bg{stroke-dasharray:2 3;stroke-width:2;opacity:.6}
.qring .fg{stroke:#1f9d55;stroke-linecap:round}
.qring.low .fg{stroke:#e0a100}
.qring.ok .bg{stroke:rgba(31,157,85,.25)}
.qring path{fill:none;stroke:#1f9d55;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}

/* editor menu: hidden until the mouse is over the page title, then shown on the right */
.paper{position:relative}
.edhover{position:absolute;top:0;right:0;z-index:30;opacity:0;transition:opacity .15s}
.paper:has(.ttl:hover) .edhover,.paper:has(.ttl:focus) .edhover,.edhover:focus-within,.edhover.open{opacity:1}
@media (hover:none){.edhover{opacity:1}}
.edhover .emw{display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.edhover .emenu{left:auto;right:0;top:36px;min-width:0;width:44px;padding:5px}
.edhover .emenu .btn{width:34px;height:34px;min-height:34px;padding:0;justify-content:center;text-align:center;font-size:18px}
.edhover .emenu .btn .menu-label{display:none}
.edhover [data-act=menu]{width:36px;height:36px;min-height:36px;padding:0;background:transparent!important;background-color:transparent!important;border:0!important;box-shadow:none!important;color:inherit!important;border-radius:50%;font-size:25px;font-weight:700;line-height:1}
.edhover [data-act=menu]:hover,.edhover [data-act=menu]:focus-visible{background:rgba(120,130,150,.10)!important;outline:2px solid rgba(120,130,150,.35);outline-offset:1px}

/* home hero and overall progress ring */
.hero .hero-layout{width:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:20px}
.hero .hero-copy{min-width:0;flex:1}
.overall-progress{display:flex;align-items:center;justify-content:center;flex:none;margin:0 0 0 auto;padding:0;border:0;border-radius:0;background:transparent}
.overall-ring{width:76px;height:76px;flex:none}
.overall-ring svg{width:100%;height:100%;transform:rotate(-90deg)}
.overall-ring circle{fill:none;stroke-width:9}
.overall-ring .bg{stroke:#fff}
.overall-ring .fg{stroke:#1f9d55;stroke-linecap:round;transition:stroke-dasharray .3s}
.overall-pct{font-size:23px;font-weight:800;text-anchor:middle;dominant-baseline:middle;fill:#fff;transform:rotate(90deg);transform-origin:50% 50%}
@media(max-width:560px){.hero .hero-layout{gap:10px}.overall-ring{width:58px;height:58px}.overall-pct{font-size:20px}}
/* home hero: mathematical artwork instead of the plain gradient; its colours follow the colour theme */
html body .hero{position:relative;overflow:hidden;isolation:isolate;background:var(--art-mid,#18468f)!important;background-image:none!important}
.hero .hero-art{position:absolute;left:0;top:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block}
.hero .in{position:relative;z-index:1}
@media(max-width:700px){.hero .hero-art{opacity:.5}}
.hero .hero-copy h1,.hero .hero-copy p{text-shadow:0 2px 14px rgba(0,0,0,.28)}

/* dashboard */
.dash-head{max-width:1240px;margin:0 auto 16px;padding:0 max(5vw,16px);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.dash-head h2{margin:0;font-size:clamp(20px,3vw,28px)}
.resume-btn{display:inline-flex;align-items:center;gap:9px;padding:11px 17px;border-radius:12px;background:#1f9d55;color:#fff!important;font-weight:700;text-decoration:none;box-shadow:0 5px 16px rgba(31,157,85,.2);transition:transform .15s,box-shadow .15s}
.resume-btn:hover{transform:translateY(-2px);box-shadow:0 8px 22px rgba(31,157,85,.28)}
.dash-grid{max-width:1240px;margin:0 auto;padding:0 max(5vw,16px) 36px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:18px}
.dash-card{display:flex;flex-direction:column;gap:14px;padding:18px;border:1px solid rgba(120,130,150,.25);border-radius:18px;background:var(--card-bg,#fff);box-shadow:0 5px 20px rgba(30,45,70,.06);transition:transform .18s,box-shadow .18s;text-decoration:none;color:inherit}
.dash-card:hover{transform:translateY(-3px);box-shadow:0 10px 28px rgba(30,45,70,.12)}
.dash-top{display:flex;align-items:center;gap:14px}
.dash-ring{width:68px;height:68px;flex:none}
.dash-ring svg{width:100%;height:100%;transform:rotate(-90deg)}
.dash-ring circle{fill:none;stroke-width:8}
.dash-ring .bg{stroke:rgba(120,130,150,.22)}
.dash-ring .fg{stroke:#1f9d55;stroke-linecap:round}
.dash-ring text{font-size:21px;font-weight:800;text-anchor:middle;dominant-baseline:middle;transform:rotate(90deg);transform-origin:50% 50%}
.dash-cover{width:100%;height:148px;overflow:hidden;border-radius:13px;background:rgba(120,130,150,.10)}
.dash-cover img{display:block;width:100%;height:100%;object-fit:cover}
.dash-cover-empty{background:linear-gradient(135deg,rgba(30,90,150,.13),rgba(31,157,85,.10))}
.dash-title{font-size:17px;font-weight:750;line-height:1.3}
.dash-sub{font-size:12px;opacity:.7;margin-top:4px}
.dash-sections{display:flex;flex-wrap:wrap;gap:7px}
.dash-sec{display:inline-flex;align-items:center;gap:5px;padding:6px 9px;border-radius:9px;background:rgba(120,130,150,.09);font-size:12px;text-decoration:none;color:inherit}
.dash-sec.done{background:rgba(31,157,85,.12);color:#168345}
.dash-sec .tick{font-weight:900}
.dash-link{margin-top:auto;font-size:13px;font-weight:700;text-decoration:none;color:#1f9d55}

/* equations inside the page body */
#docBody math{font-family:inherit;font-size:1em;color:inherit;line-height:inherit;vertical-align:middle}
#docBody math[display="block"]{display:block;text-align:center;margin:1em 0;overflow-x:auto;overflow-y:hidden;max-width:100%}
#docBody math mfrac,#docBody math msup,#docBody math msub,#docBody math msubsup,#docBody math mroot,#docBody math msqrt{font-size:inherit}

/* editor toolbar: one compact line that always stays fully visible */
.tools{display:flex !important;flex-wrap:wrap !important;align-items:center;gap:4px !important;padding:6px 8px !important;overflow:visible;z-index:40;font-size:var(--tfs,13px)}
.tools .tsel{flex:none;height:28px;min-height:28px;max-width:112px;padding:0 4px;border:1px solid #bbb;border-radius:7px;background:#fff;color:#111;font-size:var(--tfs,13px)}
.tools .tcol{flex:none;display:inline-flex;align-items:center;gap:1px;font-weight:700;cursor:pointer}
.tools .tcol input{width:24px;height:24px;min-height:0;padding:0;border:0;background:none;cursor:pointer}
.doc table.ut{border-collapse:collapse;margin:10px 0;max-width:100%}
.doc table.ut td,.doc table.ut th{border:1px solid rgba(120,130,150,.6);padding:5px 9px;min-width:40px}
.doc table.ut th{background:rgba(120,130,150,.15)}

/* colour buttons, palette and the mini toolbar next to selected text */
.tcs{flex:none;display:inline-flex}
.tcb{position:relative}
.tcbar{position:absolute;left:6px;right:6px;bottom:3px;height:3px;border-radius:2px;background:#c00000}
.tools .tcs .tcb{font-weight:700;padding-bottom:6px !important;border-top-right-radius:0;border-bottom-right-radius:0}
.tools .tcs .tcd{padding:3px 3px !important;min-width:0 !important;border-top-left-radius:0;border-bottom-left-radius:0;border-left:0}
.palpop{position:fixed;z-index:90;width:236px;box-sizing:border-box;padding:8px;background:#fff;color:#111;border:1px solid #cdd6e2;border-radius:10px;box-shadow:0 10px 28px rgba(0,0,0,.28)}
.palpop button{font:inherit}
.palpop .palauto,.palpop .palmore{display:block;width:100%;text-align:left;padding:5px 8px;border:1px solid #d5dce6;border-radius:6px;background:#f6f8fb;color:#111;cursor:pointer;font-size:13px}
.palpop .palauto{margin:0 0 6px}
.palpop .palmore{margin:6px 0 0}
.palgrid{display:grid;grid-template-columns:repeat(10,1fr);gap:2px}
.palsw{width:100%;aspect-ratio:1;min-height:0 !important;padding:0 !important;border:1px solid rgba(0,0,0,.22);border-radius:3px;cursor:pointer}
.palsw:hover{outline:2px solid #1f6feb;outline-offset:1px}
.palin{position:absolute;left:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none}
.fmtpop{position:fixed;z-index:70;display:flex;align-items:center;gap:3px;background:#1c2633;border-radius:10px;padding:5px;box-shadow:0 6px 20px rgba(0,0,0,.35)}
.fmtpop button{min-width:30px;height:30px;min-height:0;padding:0 7px;border:0;border-radius:7px;font-size:14px;line-height:1;cursor:pointer;color:#fff;background:#33465e}
.fmtpop button:hover{background:#4a6180}
.fmtpop .tcb{padding-bottom:5px}
.fmtpop .sp{width:1px;height:20px;background:#4a6180;margin:0 2px}
.tools .btn{flex:none;width:auto !important;height:auto;min-height:28px !important;padding:3px .55em !important;font-size:var(--tfs,13px) !important;line-height:1.15;white-space:nowrap;overflow:visible}
.tools .sep{flex:none;height:22px}

/* pictures: alignment chosen in the picture pop-up */
.doc img[data-align=left]{float:left !important;display:block;margin:4px 18px 10px 0 !important}
.doc img[data-align=right]{float:right !important;display:block;margin:4px 0 10px 18px !important}
.doc img[data-align=center]{float:none !important;display:block;margin:10px auto !important}
.doc::after{content:"";display:block;clear:both}
.editing .doc img{cursor:grab}

/* LaTeX tables and links */
#docBody math[data-grid] mtable{border-collapse:collapse}
#docBody math[data-grid] mtd{border:1px solid currentColor;padding:.25em .65em}
#docBody math [href]{color:#0b5fff;text-decoration:underline;cursor:pointer}

/* page zoom: let the text area use the whole width and re-wrap, instead of staying a narrow centred column */
.zoomed .wrap{max-width:none !important}
.zoomed .wrap > div{max-width:none !important;min-width:0}
.zoomed .paper{max-width:none !important;width:auto !important}

/* an inline equation behaves like one word: it flows with the line, follows alignment and justification,
   and moves to the next line as a whole, never splitting (w | 0) */
.doc .eqi{display:inline;white-space:nowrap;overflow-wrap:normal;word-break:keep-all;hyphens:none;cursor:default}
.doc .eqi *{overflow-wrap:normal;word-break:keep-all;hyphens:none}
#docBody math:not([display="block"]){display:inline math;white-space:nowrap;overflow-wrap:normal;word-break:keep-all;vertical-align:baseline;font-family:inherit;font-size:inherit;line-height:inherit;color:inherit}
.editing .doc math{user-select:all;-webkit-user-select:all}
`;
  document.head.appendChild(st);
}


/* ==========================================================================
   4. SIDEBAR TOGGLE AND EDITOR MENU
   ========================================================================== */

// ---------- collapsible sidebar ----------
// Visible by default on desktop; hidden by default on phones until the visitor chooses otherwise
const sbHidden = () => {
  try { const v = localStorage.getItem(SB_KEY); if (v !== null) return v === '1'; } catch (e) {}
  return window.innerWidth <= 800;
};
function toggleSidebar() {
  const w = app.querySelector('.wrap'); if (!w) return;
  const hide = !w.classList.contains('nosb');
  w.classList.toggle('nosb', hide);
  app.querySelectorAll('.sbtog').forEach(b => { b.setAttribute('aria-expanded', String(!hide)); b.title = hide ? 'Show sidebar' : 'Hide sidebar'; });
  try { localStorage.setItem(SB_KEY, hide ? '1' : '0'); } catch (e) {}
  fitTools();
}

// ---------- hidden editor menu ----------
// groups: [[ [action, label], ... ], ...]  (groups are separated by a thin line)
const menuIcons = {edit: '✎', quizedit: '▤', addsec: '＋', addsub: '⊞', moveup: '↑', movedown: '↓', delitem: '×', restore: '↶'};
const menuBox = (groups, note = '', iconOnly = false) => {
  const title = iconOnly ? 'Open editing tools' : 'Edit, add, move, delete, tests';
  const items = groups.filter(g => g.length).map(g => g.map(([a, l]) =>
    `<button class="btn" role="menuitem" data-act="${a}" type="button" title="${esc(l)}" aria-label="${esc(l)}">${iconOnly ? (menuIcons[a] || '•') + `<span class="menu-label">${l}</span>` : l}</button>`
  ).join('')).join('<div class="msep"></div>');
  return `<div class="emw"><button class="btn pri" data-act="menu" type="button" aria-haspopup="true" aria-expanded="false" title="${title}">${iconOnly ? '⋯' : '⋯ Editor menu'}</button><div class="emenu" role="menu" hidden>${items}</div>${note}</div>`;
};
function closeMenus() {
  app.querySelectorAll('.emenu').forEach(m => { m.hidden = true; });
  app.querySelectorAll('[data-act=menu]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  app.querySelectorAll('.edhover').forEach(x => x.classList.remove('open'));
}
function toggleMenu(btn) {
  const m = btn.parentElement.querySelector('.emenu'), open = m.hidden;
  closeMenus();
  if (open) { m.hidden = false; btn.setAttribute('aria-expanded', 'true'); btn.closest('.edhover')?.classList.add('open'); }
}
document.addEventListener('click', e => { if (!e.target.closest('.emw')) closeMenus(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenus(); });


/* ==========================================================================
   5. CONTENT MODEL
   Page ids never change, so links, interactive figures and old edits keep
   working. Everything the editor saves lives in edits.json under:
     <pageId>   edited page {id, html, title, at, by}
     _courses   new courses       _added  new sections     _subs  new subsections
     _deleted   ids of hidden pages (can be restored)
     _order     {courses:[ids], "c1":[section ids], "c1-s2":[subsection ids]}
     _quiz      tests {pageId: {m: [...], w: [...]}}
   ========================================================================== */

// ---------- overrides (DOMPurify is slow: each sanitized html/title is cached per override object) ----------
const sanCache = new WeakMap();
const sanOf = (o, k) => {
  let c = sanCache.get(o); if (!c) sanCache.set(o, c = {});
  if (!(k in c)) { const s = sanitize(o[k]); if (s === null) return null; c[k] = s; }
  return c[k];
};
const ov = id => overrides[id] || null;
const ovHtml = (id, base) => { const o = ov(id); if (o && typeof o.html === 'string') { const s = sanOf(o, 'html'); if (s !== null) return s; } return base; };
const ovTitle = (id, base) => { const o = ov(id); if (o && typeof o.title === 'string' && o.title.trim()) { const s = sanOf(o, 'title'); if (s !== null) return s; } return base; };

// Re-read the saved edits into the page model
const syncOverrides = () => { overrides = {...fileEdits}; plain = null; };
const loadEdits = data => { fileEdits = data || {}; syncOverrides(); applyAdded(); };

// ---------- edits.json accessors ----------
const listOf = k => Array.isArray(fileEdits[k]) ? fileEdits[k] : [];
const addedList = () => listOf('_added');
const deletedIds = () => listOf('_deleted');
const isDel = id => deletedIds().includes(id);
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
const orderMap = () => isObj(fileEdits._order) ? fileEdits._order : {};
// Versions that work on a mutable "cur" copy of edits.json (created when missing)
const listIn = (cur, k) => Array.isArray(cur[k]) ? cur[k] : (cur[k] = []);
const deletedIn = cur => Array.isArray(cur._deleted) ? cur._deleted : [];
const orderObj = cur => isObj(cur._order) ? cur._order : (cur._order = {});

// ---------- ordering and tree ----------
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
const shownCourses = () => orderedCourses().filter(c => !isDel(c.id));

// Display numbers follow the order: course 2 > section 2.3 > subsection 2.3.1
function buildNum() {
  const out = {};
  let k = 0;
  shownCourses().forEach(c => {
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

// ---------- titles (numbers always follow the current order, so they are recomputed for display) ----------
const renum = (h, no) => no ? String(h).replace(/^(\s*)\d+(?:\.\d+)*(\.?)(?=\s)/, (m, sp, d) => sp + no + d) : h;
const chTitle = c => renum(ovTitle(c.id, c.title), num(c.id));
const chShort = c => renum(ov(c.id)?.title ? esc(textOf(ovTitle(c.id, c.title))) : c.short, num(c.id));
const secTitle = s => renum(ovTitle(s.id, s.title), num(s.id));
const secShort = s => renum(ov(s.id)?.title ? ovTitle(s.id, s.title).split(':')[0] : s.short, num(s.id));
const plainTitle = x => textOf(ovTitle(x.id, x.title)).replace(/^\d+(?:\.\d+)*\.?\s*/, '');
const firstImg = (c, secs) => {
  for (const x of [null, ...secs]) {   // sanitize only as far as the first picture
    const h = x ? ovHtml(x.id, x.html) : ovHtml(c.id, c.intro);
    const m = h.match(/<img[^>]+src="([^"]+)"/); if (m) return m[1];
  }
  return null;
};

// ---------- finding items ----------
function findItem(id) {
  let m = String(id).match(/^c(\d+)-s\d+-u\d+$/);
  if (m) { const c = DATA.chapters[+m[1]]; return (c && c.subs.find(x => x.id === id)) || null; }
  m = String(id).match(/^c(\d+)-s(\d+)$/);
  if (m) { const c = DATA.chapters[+m[1]]; return (c && c.sections[+m[2] - 1]) || null; }
  m = String(id).match(/^c(\d+)$/);
  return m ? (DATA.chapters[+m[1]] || null) : null;
}
const labelOf = id => { const it = findItem(id); return it ? textOf(/^c\d+$/.test(id) ? chTitle(it) : secTitle(it)) : ''; };
const curId = () => location.hash.slice(1);

// Rebuilds new courses, sections and subsections inside DATA from edits.json
function applyAdded() {
  if (!DATA) return;
  DATA.chapters.length = Math.min(DATA.chapters.length, baseChapterCount);
  DATA.chapters.forEach((c, i) => { if (baseCounts[i] !== undefined) c.sections.length = baseCounts[i]; c.subs = []; });
  const safe = t => esc(String(t || '').slice(0, 160));
  for (const k of listOf('_courses')) {
    if (!k || k.id !== 'c' + DATA.chapters.length) continue;
    const t = safe(k.title);
    DATA.chapters.push({id: k.id, title: t, short: t, intro: '', sections: [], subs: []});
  }
  for (const a of addedList()) {
    const c = a && DATA.chapters[a.chapter];
    if (!c || a.id !== 'c' + a.chapter + '-s' + (c.sections.length + 1)) continue;
    const t = safe(a.title);
    c.sections.push({id: a.id, title: t, short: t, html: ''});
  }
  for (const u of listOf('_subs')) {
    const c = u && DATA.chapters[u.chapter];
    const par = c && c.sections.find(x => x.id === u.section);
    if (!par || u.id !== par.id + '-u' + (kidsAll(c, par).length + 1)) continue;
    const t = safe(u.title);
    c.subs.push({id: u.id, title: t, short: t, html: '', parentId: par.id, isSub: true});
  }
  DATA.chapters.forEach((c, i) => { c.sections.forEach(s => { s.ci = i; }); c.subs.forEach(u => { u.ci = i; }); });
  NUM = null;
}


/* ==========================================================================
   6. SCROLL-POSITION HELPERS
   Remember which block of the page you are working in (the caret, else the
   first block on screen) and how far it is from the top, so re-rendering
   never throws you back to the top.
   ========================================================================== */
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
// Draw the current page again without moving the view
const refresh = () => { const y = scrollY; route(); scrollTo(0, y); };


/* ==========================================================================
   7. TESTS AND PROGRESS
   Tests are written by the editor and saved in edits.json under
     _quiz: { pageId: { m: [MCQ], w: [written] } }
     MCQ      { q, o: [options], a: index of correct option, e: explanation }  1 mark
     written  { q, a: model answer, k: [key terms, "alt1|alt2" allowed] }      2 marks
   A visitor's results are kept on their own device (localStorage). Course
   completion = average of the best scores of all sections and subsections
   that have a test (a test not yet taken counts as 0).
   ========================================================================== */

// ---------- stored results ----------
const prog = () => {
  if (!PROG) {
    try { const j = JSON.parse(localStorage.getItem(PKEY) || '{}'); PROG = isObj(j) ? j : {}; } catch (e) { PROG = {}; }
  }
  return PROG;
};
const saveProg = () => { try { localStorage.setItem(PKEY, JSON.stringify(PROG || {})); } catch (e) {} };
const best = id => (prog()[id] && prog()[id].best) || 0;
function record(id, pct, isNew) {
  const p = prog(), o = p[id] || {best: 0, last: 0, n: 0};
  p[id] = {best: Math.max(o.best, pct), last: pct, n: o.n + (isNew ? 1 : 0), at: Date.now()};
  saveProg();
}

// ---------- quiz data ----------
const quizCache = new WeakMap();
function quizOf(id) {
  const all = fileEdits._quiz, x = isObj(all) ? all[id] : null;
  if (!x || typeof x !== 'object') return null;
  if (quizCache.has(x)) return quizCache.get(x);
  const m = (Array.isArray(x.m) ? x.m : []).filter(q => q && typeof q.q === 'string' && Array.isArray(q.o) && q.o.length >= 2 && Number.isInteger(q.a) && q.a >= 0 && q.a < q.o.length);
  const w = (Array.isArray(x.w) ? x.w : []).filter(q => q && typeof q.q === 'string');
  const out = m.length || w.length ? {m, w} : null;
  quizCache.set(x, out);
  return out;
}
const hasQuiz = id => !!quizOf(id);

// ---------- aggregate progress ----------
function courseProg(c, fl = flat(c)) {
  const ids = fl.map(p => p.id).filter(hasQuiz);
  if (!ids.length) return null;
  let sum = 0, passed = 0;
  ids.forEach(id => { const b = best(id); sum += b; if (b >= PASS) passed++; });
  return {pct: Math.round(sum / ids.length), passed, total: ids.length};
}
function overallProg() {
  const ids = shownCourses().flatMap(c => flat(c).map(p => p.id)).filter(hasQuiz);
  if (!ids.length) return {pct: 0, total: 0, passed: 0};
  const sum = ids.reduce((a, id) => a + best(id), 0);
  return {pct: Math.round(sum / ids.length), total: ids.length, passed: ids.filter(id => best(id) >= PASS).length};
}

// ---------- progress widgets ----------
const pbar = pct => `<div class="qpbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>`;
// Mathematical artwork behind the home heading. All colours come from the --art-* page variables (see 16g), so it changes with the theme.
let heroSvg = '';
const heroArt = () => heroSvg || (heroSvg = buildHeroArt());
function buildHeroArt() {
  const f = n => +n.toFixed(1), V = (n, d) => 'var(--art-' + n + ',' + d + ')';
  const ink = V('ink', '#d6eaff');
  // flowing ribbons: lines that glide between two crossing sine waves
  const ribbon = (y0, a1, w1, p1, a2, w2, p2, n, op) => {
    let out = '';
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1); let d = '';
      for (let x = 0; x <= 1200; x += 12) {
        const A = y0 + a1 * Math.sin(x / w1 + p1), B = y0 + 14 + a2 * Math.sin(x / w2 + p2);
        d += (x ? 'L' : 'M') + x + ' ' + f(A * (1 - t) + B * t) + ' ';
      }
      out += '<path d="' + d + '" opacity="' + op + '"/>';
    }
    return out;
  };
  // wire-frame surface: a smooth bump with a faint ripple
  const P = (u, v) => {
    const r = Math.sqrt(u * u + v * v), z = Math.exp(-r * r / 1.7) * (1 + 0.13 * Math.cos(2.6 * r));
    return [880 + (u - v) * 18, 128 + (u + v) * 8 - z * 72];
  };
  let mesh = '';
  for (let i = -16; i <= 16; i++) {
    const c = i / 5; let a = '', b = '';
    for (let j = -40; j <= 40; j++) {
      const q = j / 12.5, p1 = P(c, q), p2 = P(q, c);
      a += (j > -40 ? 'L' : 'M') + f(p1[0]) + ' ' + f(p1[1]) + ' ';
      b += (j > -40 ? 'L' : 'M') + f(p2[0]) + ' ' + f(p2[1]) + ' ';
    }
    mesh += '<path d="' + a + '"/><path d="' + b + '"/>';
  }
  const serif = "font-family=\"'Cambria Math','Times New Roman',Georgia,serif\"";
  return '<svg class="hero-art" viewBox="0 10 1200 215" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">'
    + '<defs>'
    + '<linearGradient id="haBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:' + V('top', '#0b2a5e') + '"/><stop offset=".5" style="stop-color:' + V('mid', '#18468f') + '"/><stop offset="1" style="stop-color:' + V('bot', '#2f80c8') + '"/></linearGradient>'
    + '<radialGradient id="haGlow" cx=".5" cy=".5" r=".5"><stop offset="0" style="stop-color:' + V('glow', '#6db3ff') + ';stop-opacity:.45"/><stop offset="1" style="stop-color:' + V('glow', '#6db3ff') + ';stop-opacity:0"/></radialGradient>'
    + '<radialGradient id="haBall" cx=".35" cy=".3" r=".75"><stop offset="0" style="stop-color:' + ink + ';stop-opacity:.38"/><stop offset="1" style="stop-color:' + ink + ';stop-opacity:.03"/></radialGradient>'
    + '<pattern id="haGrid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" style="stroke:' + ink + '" stroke-width=".6" opacity=".07"/></pattern>'
    + '</defs>'
    + '<rect width="1200" height="240" fill="url(#haBg)"/>'
    + '<rect width="1200" height="240" fill="url(#haGrid)"/>'
    + '<ellipse cx="880" cy="120" rx="260" ry="130" fill="url(#haGlow)"/><ellipse cx="260" cy="250" rx="380" ry="110" fill="url(#haGlow)" opacity=".55"/>'
    // ribbons
    + '<g fill="none" stroke-width=".7" style="stroke:' + ink + '">' + ribbon(172, 24, 150, 0.4, 20, 175, 3.2, 10, 0.42) + ribbon(190, 18, 120, 2.2, 26, 210, 0.3, 8, 0.28) + '</g>'
    // surface
    + '<g fill="none" stroke-width=".65" opacity=".62" style="stroke:' + ink + '">' + mesh + '</g>'
    // 2D axes (top left)
    + '<g fill="none" stroke-width="1" opacity=".38" style="stroke:' + ink + '"><path d="M44 92V12M44 92H214"/><path d="M39 20l5-9 5 9M205 87l9 5-9 5"/><circle cx="44" cy="92" r="52" stroke-dasharray="3 4" opacity=".7"/></g>'
    + '<g ' + serif + ' font-style="italic" font-size="15" opacity=".6" style="fill:' + ink + '"><text x="52" y="20">y</text><text x="206" y="108">x</text></g>'
    // unit circle and triangle (bottom left)
    + '<g fill="none" stroke-width="1" opacity=".3" style="stroke:' + ink + '"><path d="M24 226H150" stroke-dasharray="4 4"/><path d="M24 226L112 152M112 152L132 218"/><path d="M130 226A106 106 0 0 0 84 130" /><circle cx="112" cy="152" r="2.6" style="fill:' + ink + '"/><circle cx="24" cy="226" r="2.6" style="fill:' + ink + '"/></g>'
    // formulas
    + '<g ' + serif + ' style="fill:' + ink + '">'
    + '<text x="610" y="58" font-size="34" opacity=".92"><tspan font-style="italic">e</tspan><tspan dy="-13" font-size="21" font-style="italic">iπ</tspan><tspan dy="13"> + 1 = 0</tspan></text>'
    + '<text x="996" y="84" font-size="56" opacity=".9">∫</text><text x="1019" y="38" font-size="19" font-style="italic" opacity=".9">b</text><text x="1009" y="104" font-size="19" font-style="italic" opacity=".9">a</text><text x="1038" y="76" font-size="27" font-style="italic" opacity=".92">f(x) dx</text>'
    + '<text x="705" y="190" font-size="64" opacity=".9">∑</text><text x="720" y="136" font-size="22" opacity=".85">∞</text><text x="705" y="212" font-size="19" font-style="italic" opacity=".85">n=0</text><text x="772" y="187" font-size="32" font-style="italic" opacity=".92">a<tspan dy="9" font-size="19">n</tspan></text>'
    + '</g>'
    // sphere (top right)
    + '<g fill="none" stroke-width="1" opacity=".7" style="stroke:' + ink + '"><circle cx="1158" cy="52" r="30" fill="url(#haBall)"/><ellipse cx="1158" cy="52" rx="30" ry="9.5"/><ellipse cx="1158" cy="52" rx="11" ry="30"/><ellipse cx="1158" cy="40" rx="26" ry="7" opacity=".5"/><ellipse cx="1158" cy="64" rx="26" ry="7" opacity=".5"/></g>'
    // 3D axes
    + '<g transform="translate(0 -16)" fill="none" stroke-width="1.1" opacity=".75" style="stroke:' + ink + '"><path d="M962 214V168M962 214L1018 204M962 214L930 234"/><path d="M957 176l5-9 5 9M1009 199l10 5-11 3M934 226l-4 9 10-3"/></g>'
    + '<g transform="translate(0 -16)" ' + serif + ' font-style="italic" font-size="14" opacity=".8" style="fill:' + ink + '"><text x="970" y="172">z</text><text x="1022" y="207">y</text><text x="920" y="238">x</text></g>'
    // sparkles
    + '<g opacity=".6" style="fill:' + ink + '"><circle cx="560" cy="30" r="1.6"/><circle cx="1090" cy="150" r="1.3"/><circle cx="640" cy="120" r="1.2"/><circle cx="1000" cy="150" r="1.4"/><circle cx="330" cy="40" r="1.3"/></g>'
    + '</svg>';
}
function overallRing() {
  const p = overallProg(), r = 39, circ = 2 * Math.PI * r, filled = p.pct / 100 * circ;
  return `<div class="overall-progress" aria-label="Overall performance: ${p.pct} percent" title="Overall performance: ${p.pct}%"><div class="overall-ring"><svg viewBox="0 0 100 100" role="img" aria-hidden="true"><circle class="bg" cx="50" cy="50" r="${r}"/><circle class="fg" cx="50" cy="50" r="${r}" stroke-dasharray="${filled.toFixed(1)} ${circ.toFixed(1)}"/><text class="overall-pct" x="50" y="50">${p.pct}%</text></svg></div></div>`;
}
// Small ring: filled to the best score, green tick once passed, dashed when the page has no test yet
const qpc = id => {
  if (!hasQuiz(id)) return '<span class="qring none" aria-hidden="true"><svg viewBox="0 0 22 22"><circle class="bg" cx="11" cy="11" r="8"/></svg></span>';
  const has = !!prog()[id], b = best(id), ok = b >= PASS;
  const tip = has ? 'Best score: ' + b + '%' + (ok ? ' (passed)' : '') : 'Test not taken yet';
  const arc = b ? `<circle class="fg" cx="11" cy="11" r="8" stroke-dasharray="${(b / 100 * RC).toFixed(1)} ${RC.toFixed(1)}" transform="rotate(-90 11 11)"/>` : '';
  return `<span class="qring${ok ? ' ok' : ''}${has && !ok ? ' low' : ''}" role="img" title="${tip}" aria-label="${tip}"><svg viewBox="0 0 22 22"><circle class="bg" cx="11" cy="11" r="8"/>${arc}${ok ? '<path d="M7.5 11.2l2.4 2.4 4.6-5"/>' : ''}</svg></span>`;
};

// ---------- cards on the page ----------
function quizCard(id) {
  const qz = quizOf(id);
  if (!qz && !canEdit) return '';
  const b = prog()[id];
  if (!qz) return `<section class="qzcard" aria-label="Test editor"><div><b>No questions have been added to this page yet.</b><div class="qzmeta">Create a test for visitors by adding questions.</div></div><div class="qzside"><button class="btn pri" data-act="quizedit" type="button">＋ Add questions</button></div></section>`;
  const what = [qz.m.length ? qz.m.length + ' multiple-choice' : '', qz.w.length ? qz.w.length + ' written' : ''].filter(Boolean).join(' + ');
  return `<section class="qzcard" aria-label="Test"><div><b>Check your understanding</b><div class="qzmeta">${what} · pass mark ${PASS}%</div></div><div class="qzside">${b ? `<span class="qzbest">Best: ${b.best}%${b.best >= PASS ? ' ✓' : ''}</span>` : ''}<button class="btn pri" data-act="taketest" type="button">${b ? 'Retake test' : 'Take the test'}</button>${canEdit ? '<button class="btn" data-act="quizedit" type="button">Edit questions</button>' : ''}</div></section>`;
}
function courseProgBlock(c, fl) {
  const cp = courseProg(c, fl); if (!cp) return '';
  const started = fl.some(p => prog()[p.id]);
  return `<div class="qzcard"><div style="flex:1;min-width:220px"><b>Your course completion: ${cp.pct}%</b>${pbar(cp.pct)}<div class="qzmeta">${cp.passed} of ${cp.total} tests passed (pass mark ${PASS}%). Take the test at the end of each section and subsection to raise your score. Results are saved on this device.</div></div>${started ? '<button class="btn" data-act="resetprog" type="button">Reset my results</button>' : ''}</div>`;
}
async function resetProgress() {
  const m = curId().match(/^c(\d+)/), c = m && DATA.chapters[+m[1]]; if (!c) return;
  if (!await confirmYes('Erase your saved test results for this course on this device? Type YES to confirm.')) return;
  flat(c).forEach(p => { delete prog()[p.id]; });
  saveProg(); refresh(); toast('Your results for this course were reset.');
}

// ---------- rich text and marking helpers ----------
// Maths between $ signs in questions and answers is shown with the equation tool (needs temml.min.js)
function rich(s) {
  s = String(s ?? '');
  if (!window.temml || !s.includes('$')) return esc(s);
  const parts = s.split('$');
  if (parts.length % 2 === 0) return esc(s);   // unmatched $: show as typed
  return parts.map((p, i) => {
    if (i % 2 === 0) return esc(p);
    try { const h = sanitize(texToMath(p, false)); return h === null ? esc('$' + p + '$') : h; } catch (e) { return esc('$' + p + '$'); }
  }).join('');
}
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fmt = n => String(Math.round(n * 100) / 100);
const normTxt = s => ' ' + String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
// For every key term (alternatives separated by |): is it found as a whole word or phrase in the answer?
const keyHits = (text, keys) => {
  const t = normTxt(text);
  return keys.map(g => String(g).split('|').map(a => a.trim()).filter(Boolean).some(a => { const n = normTxt(a); return n.trim() && t.includes(n); }));
};

// ---------- take a test ----------
function takeTest(id) {
  const qz = quizOf(id); if (!qz) return;
  const title = labelOf(id), max = qz.m.length + 2 * qz.w.length;
  const orders = qz.m.map(q => shuffle(q.o.map((_, i) => i)));
  const keys = qz.w.map(q => (Array.isArray(q.k) ? q.k : []).filter(k => String(k).trim()));
  const pts = {m: [], w: []}, picked = [], answers = [], hits = [];
  let submitted = false, warned = false, dirty = false;
  const total = () => pts.m.reduce((a, b) => a + b, 0) + pts.w.reduce((a, b) => a + b, 0);
  const pctNow = () => Math.round(100 * total() / max);

  const formHtml =
    qz.m.map((q, i) => `<div class="qi"><div class="qq"><b>${i + 1}.</b> ${rich(q.q)} <span class="qmk">(1 mark)</span></div>${orders[i].map(oi => `<label class="opt"><input type="radio" name="m${i}" value="${oi}"><span>${rich(q.o[oi])}</span></label>`).join('')}</div>`).join('') +
    qz.w.map((q, j) => `<div class="qi"><div class="qq"><b>${qz.m.length + j + 1}.</b> ${rich(q.q)} <span class="qmk">(2 marks)</span></div><textarea data-w="${j}" rows="4" placeholder="Write your answer…" style="${TA}"></textarea></div>`).join('') +
    '<div class="qwarn" role="alert"></div>';

  const d = modal(`<div role="dialog" aria-modal="true" class="qz" style="max-width:760px;width:100%;max-height:92vh;overflow:auto"><h4></h4><div class="qbody">${formHtml}</div><div class="qfoot"><button class="btn" data-a="n" type="button">Cancel</button><button class="btn pri" data-a="sub" type="button">Submit answers</button></div></div>`);
  const box = d.querySelector('.qz');
  d.querySelector('h4').textContent = 'Test: ' + title;

  const summaryInner = () => {
    const p = pctNow();
    return `<div class="qpct">${p}%</div><div>${fmt(total())} / ${max} marks · ${p >= PASS ? 'Passed ✓' : 'Below the pass mark (' + PASS + '%): review the section and try again'}</div>${pbar(p)}`;
  };
  const resultsHtml = () => {
    const mh = qz.m.map((q, i) => `<div class="qi"><div class="qq"><b>${i + 1}.</b> ${rich(q.q)} <b class="${pts.m[i] ? 'ok' : 'bad'}">${pts.m[i] ? '✓ Correct' : '✗ Incorrect'}</b></div><div>Your answer: ${picked[i] >= 0 ? rich(q.o[picked[i]]) : '<i>no answer</i>'}</div>${pts.m[i] ? '' : `<div class="ok">Correct answer: ${rich(q.o[q.a])}</div>`}${q.e ? `<div class="qex">${rich(q.e)}</div>` : ''}</div>`).join('');
    const wh = qz.w.map((q, j) => {
      const marking = keys[j].length
        ? `<div style="margin-top:6px;font-size:14px">Key terms: ${keys[j].map((g, ki) => `<span class="${hits[j][ki] ? 'ok' : 'bad'}">${hits[j][ki] ? '✓' : '✗'} ${esc(String(g).split('|')[0].trim())}</span>`).join(' · ')}</div>`
        : '<div style="margin-top:6px;font-size:14px">Compare with the model answer and mark yourself: <button class="btn" data-sm="2" type="button">Correct</button> <button class="btn" data-sm="1" type="button">Partly</button> <button class="btn pri" data-sm="0" type="button">Not yet</button></div>';
      return `<div class="qi" data-w="${j}"><div class="qq"><b>${qz.m.length + j + 1}.</b> ${rich(q.q)} <span class="qmk got">(${fmt(pts.w[j])} / 2 marks)</span></div><div class="qyour"><b>Your answer:</b> ${answers[j].trim() ? esc(answers[j]) : '<i>blank</i>'}</div>${marking}${q.a ? `<div class="qmodel"><b>Model answer:</b> ${rich(q.a)}</div>` : ''}</div>`;
    }).join('');
    return `<div class="qsum">${summaryInner()}</div>${mh}${wh}${qz.w.length ? '<div style="font-size:12px;opacity:.7">Written answers are marked by matching key terms, so use the model answer to judge your own understanding.</div>' : ''}`;
  };

  const close = () => { d.remove(); if (dirty) refresh(); };
  const submit = () => {
    const open = qz.m.filter((_, i) => !d.querySelector(`input[name=m${i}]:checked`)).length
               + qz.w.filter((_, j) => !d.querySelector(`textarea[data-w="${j}"]`).value.trim()).length;
    if (open && !warned) {
      warned = true;
      d.querySelector('.qwarn').textContent = `You left ${open} question${open > 1 ? 's' : ''} unanswered. Press “Submit answers” again to finish anyway.`;
      return;
    }
    qz.m.forEach((q, i) => { const r = d.querySelector(`input[name=m${i}]:checked`); picked[i] = r ? +r.value : -1; pts.m[i] = picked[i] === q.a ? 1 : 0; });
    qz.w.forEach((q, j) => {
      answers[j] = d.querySelector(`textarea[data-w="${j}"]`).value;
      hits[j] = keyHits(answers[j], keys[j]);
      pts.w[j] = keys[j].length ? 2 * hits[j].filter(Boolean).length / keys[j].length : 0;
    });
    submitted = true; dirty = true;
    record(id, pctNow(), true);
    d.querySelector('h4').textContent = 'Results: ' + title;
    d.querySelector('.qbody').innerHTML = resultsHtml();
    d.querySelector('.qfoot').innerHTML = '<button class="btn" data-a="re" type="button">Retake test</button><button class="btn pri" data-a="x" type="button">Close</button>';
    box.scrollTop = 0;
  };

  d.addEventListener('click', e => {
    const sm = e.target.closest('[data-sm]');
    if (sm) {   // self-marked written question
      const item = sm.closest('[data-w]'), j = +item.dataset.w;
      pts.w[j] = +sm.dataset.sm;
      item.querySelector('.got').textContent = `(${fmt(pts.w[j])} / 2 marks)`;
      item.querySelectorAll('[data-sm]').forEach(b => b.classList.toggle('pri', b === sm));
      d.querySelector('.qsum').innerHTML = summaryInner();
      record(id, pctNow(), false); dirty = true;
      return;
    }
    const a = e.target.dataset.a;
    if (a === 'sub') submit();
    else if (a === 'n' || a === 'x') close();
    else if (a === 're') { close(); takeTest(id); }
    else if (e.target === d && submitted) close();
  });
  d.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
}

// ---------- write or change the test of a page (editors) ----------
function editTest(id) {
  if (backend !== 'github') { toast('Sign in as an editor first.'); return; }
  const cur = quizOf(id) || {m: [], w: []};
  const d = modal(`<div role="dialog" aria-modal="true" class="qz" style="max-width:780px;width:100%;max-height:92vh;overflow:auto"><h4></h4>
    <div style="font-size:13px;opacity:.8;margin:0 0 8px">Multiple-choice questions are worth 1 mark and written (comprehensive) questions 2 marks. Choose the correct option with the round button. Written answers are marked by key terms: list the important words or phrases, separated by commas, and use | for alternatives (for example <b>derivative|differentiation, limit</b>). Leave the key terms empty and the student marks their own answer against your model answer. Write maths between $ signs, for example $x^2$.</div>
    <div class="qh">Multiple-choice questions</div><div class="em"></div><button class="btn" data-a="am" type="button">＋ Add multiple-choice question</button>
    <div class="qh">Comprehensive (written) questions</div><div class="ew"></div><button class="btn" data-a="aw" type="button">＋ Add written question</button>
    <div class="qfoot">${quizOf(id) ? '<button class="btn" data-a="del" type="button">Delete test</button>' : ''}<span style="flex:1"></span><button class="btn" data-a="n" type="button">Cancel</button><button class="btn pri" data-a="y" type="button">Save test</button></div></div>`);
  d.querySelector('h4').textContent = 'Test for: ' + labelOf(id);
  const em = d.querySelector('.em'), ew = d.querySelector('.ew');
  let uid = 0;

  const renumber = () => [...d.querySelectorAll('.qi')].forEach((el, i) => { el.querySelector('.qn').textContent = 'Question ' + (i + 1); });
  const mcqCard = q => {
    const n = ++uid, el = document.createElement('div'); el.className = 'qi emq';
    el.innerHTML = `<div class="qrow"><b class="qn"></b><button class="btn" data-a="rm" type="button">Remove question</button></div><textarea class="mq" rows="2" placeholder="Question" style="${TA}"></textarea><div class="mo"></div><button class="btn" data-a="ao" type="button">＋ Option</button><input type="text" class="me" placeholder="Explanation shown after the test (optional)">`;
    el.querySelector('.mq').value = q.q || ''; el.querySelector('.me').value = q.e || '';
    const opts = el.querySelector('.mo');
    el._addOpt = (text, checked) => {
      const r = document.createElement('div'); r.className = 'orow';
      r.innerHTML = `<input type="radio" name="c${n}" title="Correct answer"><input type="text" class="ot" placeholder="Option"><button class="btn" data-a="ro" type="button" title="Remove this option">×</button>`;
      r.querySelector('.ot').value = text || ''; r.querySelector('input[type=radio]').checked = !!checked; opts.appendChild(r);
    };
    (q.o && q.o.length ? q.o : ['', '', '', '']).forEach((t, i) => el._addOpt(t, i === q.a));
    return el;
  };
  const wCard = q => {
    const el = document.createElement('div'); el.className = 'qi eww';
    el.innerHTML = `<div class="qrow"><b class="qn"></b><button class="btn" data-a="rm" type="button">Remove question</button></div><textarea class="wq" rows="2" placeholder="Question" style="${TA}"></textarea><textarea class="wm" rows="3" placeholder="Model answer (shown after the test)" style="${TA}"></textarea><input type="text" class="wk" placeholder="Key terms for marking, separated by commas (use | for alternatives)">`;
    el.querySelector('.wq').value = q.q || ''; el.querySelector('.wm').value = q.a || ''; el.querySelector('.wk').value = (q.k || []).join(', ');
    return el;
  };
  cur.m.forEach(q => em.appendChild(mcqCard(q)));
  cur.w.forEach(q => ew.appendChild(wCard(q)));
  renumber();

  // Read the form; returns {m, w} or {err}
  const collect = () => {
    const m = [], w = [];
    for (const [i, el] of [...d.querySelectorAll('.emq')].entries()) {
      const q = clean(el.querySelector('.mq').value).slice(0, 1000);
      const rows = [...el.querySelectorAll('.orow')].map(r => ({t: clean(r.querySelector('.ot').value).slice(0, 300), c: r.querySelector('input[type=radio]').checked})).filter(r => r.t);
      if (!q && !rows.length) continue;   // an empty card is ignored
      if (!q) return {err: `Multiple-choice question ${i + 1} has no question text.`};
      if (rows.length < 2) return {err: `Multiple-choice question ${i + 1} needs at least two options.`};
      const a = rows.findIndex(r => r.c);
      if (a < 0) return {err: `Multiple-choice question ${i + 1}: choose the correct option with the round button.`};
      m.push({q, o: rows.map(r => r.t), a, e: clean(el.querySelector('.me').value).slice(0, 1000)});
    }
    for (const [i, el] of [...d.querySelectorAll('.eww')].entries()) {
      const q = clean(el.querySelector('.wq').value).slice(0, 1000), a = el.querySelector('.wm').value.trim().slice(0, 3000);
      const k = el.querySelector('.wk').value.split(',').map(x => clean(x).slice(0, 80)).filter(Boolean).slice(0, 20);
      if (!q && !a && !k.length) continue;
      if (!q) return {err: `Written question ${i + 1} has no question text.`};
      w.push({q, a, k});
    }
    return {m, w};
  };

  const close = () => d.remove();
  const store = async (message, mutate, done) => {
    const btns = d.querySelectorAll('.qfoot .btn'); btns.forEach(b => { b.disabled = true; });
    try { await ghEdits(mutate, message + ' (by ' + gh.login + ')'); close(); refresh(); toast(done, 5000); }
    catch (err) { btns.forEach(b => { b.disabled = false; }); toast('Could not save the test: ' + (err.message || err), 6000); }
  };
  const quizMap = c => isObj(c._quiz) ? c._quiz : (c._quiz = {});

  d.addEventListener('click', async e => {
    const a = e.target.dataset.a, card = e.target.closest('.qi');
    if (a === 'am') { em.appendChild(mcqCard({})); renumber(); }
    else if (a === 'aw') { ew.appendChild(wCard({})); renumber(); }
    else if (a === 'rm') { card.remove(); renumber(); }
    else if (a === 'ao') { if (card.querySelectorAll('.orow').length < 6) card._addOpt('', false); else toast('Six options is the maximum.'); }
    else if (a === 'ro') { if (card.querySelectorAll('.orow').length > 2) e.target.closest('.orow').remove(); else toast('A question needs at least two options.'); }
    else if (a === 'n' || e.target === d) close();
    else if (a === 'del') {
      if (!await confirmYes('Delete the test of this page? Type YES to confirm.')) return;
      store('Delete test ' + id, c => { delete quizMap(c)[id]; }, 'Test deleted. Visitors see the change after the site refreshes (about 1–2 minutes).');
    } else if (a === 'y') {
      const r = collect();
      if (r.err) { toast(r.err, 6000); return; }
      store('Edit test ' + id, c => { const all = quizMap(c); if (r.m.length || r.w.length) all[id] = {m: r.m, w: r.w}; else delete all[id]; }, 'Test saved. Visitors see it after the site refreshes (about 1–2 minutes).');
    }
  });
  d.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
}


/* ==========================================================================
   8. VIEWS AND ROUTING
   ========================================================================== */

// ---------- home ----------
// Home-card pictures from Wikimedia Commons (course id: file name). Delete a line to show the course's own figure.
const CARD_PICS = {
  c1: 'WeierstrassFunction.svg',
  c2: 'Riemann sum convergence.png',
  c3: 'Saddle point.svg',
  c4: 'Linear subspaces with shading.svg',
  c5: "Rubik's cube.svg",
  c6: 'Klein bottle.svg',
  c7: 'Standing waves on a string.gif',
  c8: 'Color complex plot.jpg',
  c9: 'Lorenz attractor yb.svg',
  c10: 'Fourier transform time and frequency domains (small).gif',
  c11: 'Vortex-street-animation.gif'
};
const commons = f => 'https://commons.wikimedia.org/wiki/' + f;
function dashCourse(c) {
  const cover = firstImg(c, flat(c));
  const pic = CARD_PICS[c.id];
  const src = pic ? commons('Special:FilePath/' + encodeURIComponent(pic) + '?width=800') : cover;
  // if the online picture cannot load, the course's own figure is shown instead
  const coverHtml = src
    ? `<div class="dash-cover"><img src="${esc(src)}" data-own="${esc(cover || '')}" onerror="this.onerror=null;if(this.dataset.own)this.src=this.dataset.own" alt="${esc(textOf(chTitle(c)))}" loading="lazy"></div>`
    : '<div class="dash-cover dash-cover-empty" aria-hidden="true"></div>';
  return `<a class="dash-card" href="#${c.id}" aria-label="Open course: ${esc(clean(chShort(c)))}">${coverHtml}<div class="dash-title">${esc(clean(chShort(c)))}</div></a>`;
}
function resumeTarget() {
  try { const h = localStorage.getItem('mathResumePage'); if (h && /^c\d+(?:-s\d+(?:-u\d+)?)?$/.test(h)) return h; } catch (e) {}
  const c = shownCourses()[0]; return c ? c.id : 'home';
}
function home() {
  window.LiveFigures?.unmount();
  const s = DATA.site;
  const hasDeletedCourse = deletedIds().some(x => /^c\d+$/.test(x));
  const hbar = canEdit
    ? `<footer class="home-editor-footer" style="max-width:1240px;margin:8px auto 0;padding:18px max(5vw,16px) 28px;border-top:1px solid rgba(120,130,150,.22)"><div style="display:flex;justify-content:flex-end">${menuBox([[['addcourse', '＋ Add course'], ['sortcourses', 'Sort courses A–Z']], hasDeletedCourse ? [['restore', 'Restore deleted courses…']] : []])}</div></footer>`
    : '';
  app.innerHTML = `<section class="hero">${heroArt()}<div class="in hero-layout"><div class="hero-copy"><h1>${esc(s.title)}</h1><p>${esc(s.author)}</p></div>${overallRing()}</div></section><div class="dash-grid">${shownCourses().map(dashCourse).join('')}</div>${hbar}`;
}

// ---------- sidebar ----------
function side(c, activeId, fl) {
  const on = id => activeId === id ? 'on' : '';
  const lv = id => window.LiveFigures?.has(id) ? '<span class="lv" title="Has an interactive figure"> </span>' : '';
  const links = `<a href="#${c.id}" class="${on(c.id)}">Overview</a>` + fl.map(s => `<a href="#${s.id}" class="${on(s.id)}"${s.isSub ? ' style="padding-left:26px;font-size:13px"' : ''}>${qpc(s.id)}${clean(secShort(s))}${lv(s.id)}</a>`).join('');
  const others = shownCourses().filter(x => x !== c).map(x => `<a href="#${x.id}">${clean(chShort(x))}</a>`).join('');
  const cp = courseProg(c, fl);
  const cpHtml = cp ? `<div class="sbprog">${pbar(cp.pct)}<small>${cp.pct}% complete · ${cp.passed}/${cp.total} tests passed</small></div>` : '';
  return `<aside class="side"><button class="sbtog" data-act="sbtoggle" type="button" title="Hide sidebar" aria-label="Toggle sidebar" aria-expanded="true">☰</button><h3>${clean(chShort(c))}</h3>${cpHtml}${links}<details><summary>Other courses</summary>${others}</details></aside>`;
}

// ---------- course or section page ----------
function page(c, s) {
  const id = s ? s.id : c.id;
  try { if (!editing) localStorage.setItem('mathResumePage', id); } catch (e) {}
  const isEd = editing === id;
  const title = s ? secTitle(s) : chTitle(c);
  const body = s ? ovHtml(s.id, s.html) : ovHtml(c.id, c.intro);
  const fl = flat(c);
  const idx = s ? fl.indexOf(s) : -1;
  const prev = s && idx > 0 ? fl[idx - 1] : null;
  const next = s ? fl[idx + 1] : fl[0];
  const par = s && s.isSub ? c.sections.find(x => x.id === s.parentId) : null;
  const ci = DATA.chapters.indexOf(c);

  const crumb = `<nav class="crumb"><a href="#home">Home</a><span>›</span>${s ? `<a href="#${c.id}">${clean(chShort(c))}</a><span>›</span>${par ? `<a href="#${par.id}">${clean(secShort(par))}</a><span>›</span>` : ''}<span>${clean(secShort(s))}</span>` : `<span>${clean(chShort(c))}</span>`}</nav>`;

  // everything an editor can do with this page sits in one hidden menu
  const gEdit = [['edit', '✎ Edit this page'], ['quizedit', '▤ Add / edit test questions']];
  const gStruct = [];
  if ((ci >= baseChapterCount || baseCounts[ci] > 0) && !(s && s.isSub)) gStruct.push(['addsec', '＋ Add section']);
  if (s && !s.isSub) gStruct.push(['addsub', '＋ Add subsection']);
  if (s || isNumberedCourse(c)) gStruct.push(['moveup', '↑ Move up'], ['movedown', '↓ Move down']);
  const gDel = [];
  if (s) gDel.push(['delitem', s.isSub ? 'Delete this subsection' : 'Delete this section']);
  if (!s && ci >= baseChapterCount) gDel.push(['delitem', 'Delete this course']);
  if (!s && deletedIds().some(x => x.startsWith('c' + ci + '-s'))) gDel.push(['restore', 'Restore deleted…']);
  const edBtn = canEdit && !isEd
    ? `<div class="edhover">${menuBox([gEdit, gStruct, gDel], ov(id) ? '<span class="note">This page has been edited.</span>' : '', true)}</div>`
    : '';

  const tools = isEd ? toolbar(!!ov(id)) : '';
  const kids = !s ? visSections(c) : (s.isSub ? [] : kidsOf(c, s));
  const list = kids.length
    ? `<ol class="list">${kids.map(x => { const t = clean(secShort(x)); return `<li><a href="#${x.id}"><b>${esc((t.match(/^[\d.]+/) || [''])[0])}</b><span>${qpc(x.id)}${t.replace(/^[\d.]+\s*/, '')}</span></a></li>`; }).join('')}</ol>`
    : '';
  const content = isEd && srcMode
    ? `<textarea class="src" id="srcBox" spellcheck="false" aria-label="Page HTML">${esc(body)}</textarea>`
    : `<div class="doc" id="docBody"${isEd ? ' contenteditable="true"' : ''}>${body}</div>`;
  const extras = isEd ? '' : (quizCard(id) + (!s ? courseProgBlock(c, fl) : ''));
  const hide = sbHidden();

  app.innerHTML = `<div class="wrap${hide ? ' nosb' : ''}"><button class="sbtog fl" data-act="sbtoggle" type="button" title="Show sidebar" aria-label="Toggle sidebar" aria-expanded="${!hide}">☰</button>${side(c, id, fl)}<div>${crumb}${tools}<article class="paper${isEd ? ' editing' : ''}">${edBtn}
    <div class="ttl ${s ? 'h2' : 'h1'}" id="ttl"${isEd ? ' contenteditable="true"' : ''}>${title}</div>${content}${list}${extras}</article>
    <nav class="pn">${prev ? `<a href="#${prev.id}"><small>Previous</small>${clean(secShort(prev))}</a>` : ''}${next ? `<a class="r" href="#${next.id}"><small>Next</small>${clean(secShort(next))}</a>` : ''}</nav></div></div>`;

  sizeImgs(); wrapTables(); wrapMath(); fitTools(); applyZoom(); paintBars();
  liveApply();
  if (!isEd) liveButtons($('docBody'));
  if (window.LiveFigures) { if (!isEd) LiveFigures.mount($('docBody'), id); else LiveFigures.unmount(); }
  if (!isEd) liveHide($('docBody'));
  mountGraphs($('docBody'), isEd);
  if (isEd && !srcMode) initEditor($('docBody'));
}

// ---------- editor toolbar ----------
function toolbar(hasEdit) {
  const b = (act, label, t) => `<button class="btn" data-act="${act}" title="${esc(t || label)}" type="button">${label}</button>`;
  const sep = '<span class="sep"></span>';
  const sl = (name, title, opts) => `<select class="tsel" data-sel="${name}" title="${esc(title)}" aria-label="${esc(title)}">${opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>`;
  const cs = (kind, label, title) => `<span class="tcs"><button class="btn tcb" data-act="col${kind}" title="${esc(title)}" aria-label="${esc(title)}" type="button"><span>${label}</span><span class="tcbar" data-bar="${kind}"></span></button><button class="btn tcd" data-act="pal${kind}" title="Choose another colour" aria-label="Choose another colour" aria-haspopup="true" type="button">▾</button></span>`;
  const al = (act, t, mode) => {   // alignment buttons drawn as little lines
    const rs = [16, 10, 16, 10].map((w, i) => { const ww = mode === 'j' ? 16 : w, x = mode === 'c' ? (16 - ww) / 2 : mode === 'r' ? 16 - ww : 0; return `<rect x="${x}" y="${i * 4}" width="${ww}" height="2" fill="currentColor"/>`; }).join('');
    return `<button class="btn" data-act="${act}" title="${esc(t)}" aria-label="${esc(t)}" type="button"><svg width="16" height="14" viewBox="0 0 16 14" aria-hidden="true">${rs}</svg></button>`;
  };
  const sizes = [12, 14, 16, 18, 20, 24, 28, 32, 40].map(n => [String(n), String(n)]);
  const visual = srcMode ? '' :
    sl('style', 'Paragraph style', [['', 'Style'], ['p', 'Paragraph'], ['h2', 'Heading 2'], ['h3', 'Heading 3'], ['h4', 'Heading 4'], ['blockquote', 'Quote']]) +
    sl('font', 'Font', [['', 'Font'], ['Georgia, serif', 'Serif'], ['Arial, Helvetica, sans-serif', 'Sans'], ['"Courier New", monospace', 'Mono'], ['"Times New Roman", Times, serif', 'Times']]) +
    sl('size', 'Text size (px)', [['', 'Size'], ...sizes]) + sep +
    b('bold', '<b>B</b>', 'Bold (Ctrl+B)') + b('italic', '<i>I</i>', 'Italic (Ctrl+I)') + b('underline', '<u>U</u>', 'Underline (Ctrl+U)') + b('strike', '<s>S</s>', 'Strikethrough (Ctrl+Shift+X)') +
    b('sub', 'x₂', 'Subscript (Ctrl+=)') + b('sup', 'x²', 'Superscript (Ctrl+Shift++)') +
    cs('fore', '<b>A</b>', 'Text colour: select text, then click to apply the colour shown (▾ to choose another)') + cs('back', '🖍', 'Highlight: select text, then click to apply the colour shown (▾ to choose another)') +
    b('clearfmt', '⌧', 'Clear formatting (Ctrl+Space)') + sep +
    al('left', 'Align left (Ctrl+L)', 'l') + al('center', 'Centre (Ctrl+E)', 'c') + al('right', 'Align right (Ctrl+R)', 'r') + al('justify', 'Justify (Ctrl+J)', 'j') +
    b('outdent', '⇤', 'Decrease indent (Ctrl+Shift+M)') + b('indent', '⇥', 'Increase indent (Ctrl+M)') +
    sl('lh', 'Line spacing', [['', 'Line'], ['1', '1.0'], ['1.15', '1.15'], ['1.5', '1.5'], ['2', '2.0'], ['2.5', '2.5']]) +
    sl('sp', 'Space after the paragraph', [['', 'Space'], ['0', '0'], ['6', '6 px'], ['12', '12 px'], ['18', '18 px'], ['24', '24 px']]) +
    b('ul', '• List', 'Bullet list (Ctrl+Shift+8)') + b('ol', '1. List', 'Numbered list (Ctrl+Shift+7)') + sep +
    b('link', '🔗', 'Link (Ctrl+K)') +
    b('eq', '∑', 'Insert an equation, table or link (LaTeX; Ctrl+Shift+E). Double-click an equation to edit it.') +
    b('graph', '📈', 'Insert an interactive figure: 2D graph, 3D surface or manifold, complex function. Click “✎ Edit figure” on a figure to change it.') +
    b('img', '🖼', 'Insert a picture (or paste one with Ctrl+V)') + b('table', '▦', 'Insert a table') + b('hr', '―', 'Horizontal line') + sep +
    b('undo', '↶', 'Undo (Ctrl+Z)') + b('redo', '↷', 'Redo (Ctrl+Y)') + sep +
    b('mvup', '⇧', 'Move this paragraph or heading section up (Alt+Shift+↑)') + b('mvdn', '⇩', 'Move this paragraph or heading section down (Alt+Shift+↓)') + sep;
  return `<div class="tools" role="toolbar" aria-label="Editing tools">
    ${visual}
    ${b('src', srcMode ? 'Visual editor' : 'HTML', 'Edit the HTML source (formulas, tables)')}
    ${hasEdit ? b('reset', '⟲ Original', 'Restore original') : ''}
    ${b('kbd', '⌨', 'Keyboard shortcuts')}
    <span style="flex:1"></span>${b('cancel', 'Cancel')}<button class="btn pri" data-act="save" type="button" title="Save (Ctrl+S)">Save</button></div>`;
}

// ---------- page post-processing ----------
function sizeImgs() {
  app.querySelectorAll('.doc img').forEach(i => { const k = i.getAttribute('src'), u = localPics[k]; if (u) { i.dataset.gh = k; i.src = u; } });
  app.querySelectorAll('.doc img[data-w]').forEach(i => { i.style.width = (parseFloat(i.dataset.w) * 96) + 'px'; });
  app.querySelectorAll('.editing .doc img').forEach(i => { i.draggable = false; });   // pictures are moved with pointer events (see below)
}
// Keeps the editing toolbar just under the sticky header, so no row is ever hidden behind it
function fitTools() {
  const t = app.querySelector('.tools'); if (!t) return;
  let el = qEl.parentElement, top = 0;
  while (el && el !== document.body) {
    const p = getComputedStyle(el).position;
    if (p === 'fixed' || p === 'sticky') { top = el.getBoundingClientRect().bottom; break; }
    el = el.parentElement;
  }
  t.style.position = 'sticky';
  t.style.top = Math.max(0, Math.round(top)) + 'px';
  // shrink the text step by step until every button fits on the one line
  let fs = 13;
  t.style.setProperty('--tfs', fs + 'px');
  while (t.scrollWidth > t.clientWidth + 1 && fs > 8) { fs -= 0.5; t.style.setProperty('--tfs', fs + 'px'); }
}
window.addEventListener('resize', perFrame(() => fitTools()));

// Every inline equation sits in its own <span class="eqi"> (one word-like unit). While editing, each equation is
// locked (contenteditable=false), so styles, alignment and justification treat it as a single character and can
// never cut into the MathML. Double-click an equation to change it.
function lockMath(root) {
  (root || app).querySelectorAll('#docBody math, .doc math').forEach(m => {
    if (m.getAttribute('display') !== 'block' && !(m.parentElement && m.parentElement.classList.contains('eqi'))) {
      const w = document.createElement('span'); w.className = 'eqi'; m.before(w); w.appendChild(m);
    }
    if (editing) {
      m.setAttribute('contenteditable', 'false');
      const p = m.parentElement;
      if (p && p.classList.contains('eqi')) p.setAttribute('contenteditable', 'false');
    }
  });
}
function wrapMath() { lockMath(); }

function wrapTables() {
  app.querySelectorAll('.doc table').forEach(t => {
    if (!t.parentElement.classList.contains('tw')) { const w = document.createElement('div'); w.className = 'tw'; t.before(w); w.appendChild(t); }
  });
}

// ---------- search ----------
function searchView(q) {
  window.LiveFigures?.unmount();
  if (!plain) plain = shownCourses().flatMap(c => [
    {c, s: null, id: c.id, t: clean(chShort(c)), x: textOf(ovHtml(c.id, c.intro))},
    ...flat(c).map(s => ({c, s, id: s.id, t: clean(secShort(s)), x: textOf(ovHtml(s.id, s.html))}))
  ]).map(p => ({...p, hay: (p.t + ' ' + p.x).toLowerCase()}));
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = plain.filter(p => terms.every(t => p.hay.includes(t))).slice(0, 60);
  const snip = p => { const i = p.x.toLowerCase().indexOf(terms[0]); return i < 0 ? p.x.slice(0, 160) : '…' + p.x.slice(Math.max(0, i - 60), i + 120) + '…'; };
  app.innerHTML = `<div class="wrap" style="grid-template-columns:minmax(0,1fr);max-width:960px"><article class="paper"><div class="ttl h1">Search: ${esc(q)}</div>
    <p class="note">${hits.length} result${hits.length === 1 ? '' : 's'}</p>
    <ul class="list">${hits.map(p => `<li class="hit"><a href="#${p.id}" style="display:block"><b style="display:block">${p.t}${p.s ? ' — <span style="color:#667">' + clean(chShort(p.c)) + '</span>' : ''}</b><p>${esc(snip(p))}</p></a></li>`).join('')}</ul></article></div>`;
  applyZoom();
}

// ---------- router ----------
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
window.addEventListener('hashchange', () => {
  if (editing) toast('Your unsaved edits were discarded.');
  editing = null; srcMode = false; route(); scrollTo(0, 0);
});
qEl.addEventListener('input', e => {
  clearTimeout(qT);
  qT = setTimeout(() => {
    if (e.target.value.trim()) { if (location.hash !== '#search') location.hash = 'search'; else route(); }
    else if (location.hash === '#search') location.hash = 'home';   // search box cleared: leave the old results
  }, 250);
});


/* ==========================================================================
   9. GOOGLE SEARCH SUGGESTIONS
   Skipped when the search box is not in index.html, so a missing element can
   never stop the whole site from loading.
   ========================================================================== */
if ($('googleSearchBox') && $('googleQ') && $('googleResults')) {
  const box = $('googleSearchBox'), input = $('googleQ'), panel = $('googleResults');
  let timer = null, controller = null;
  const searchUrl = q => 'https://www.google.com/search?q=' + encodeURIComponent(q);
  const link = (href, icon, text, cls = '', extra = '') => `<a${cls ? ` class="${cls}"` : ''}${extra} href="${href}" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">${icon}</span><span>${text}</span></a>`;

  const render = (items, query) => {
    const rows = items.map((item, i) => link(searchUrl(item), '⌕', esc(item), '', ` role="option" data-index="${i}"`)).join('');
    panel.innerHTML = `<div class="ghead">Google suggestions</div>${rows}${link(searchUrl(query), '↗', `Search Google for “${esc(query)}”`, 'gfoot')}`;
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
        panel.innerHTML = link(searchUrl(query), '↗', `Search Google for “${esc(query)}”`);
        box.classList.add('open');
      }
    }
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const query = input.value.trim();
    if (!query) { panel.innerHTML = ''; box.classList.remove('open'); return; }
    render([], query);   // show a working Google search link immediately; autocomplete is optional
    timer = setTimeout(() => load(query), 180);
  });
  input.addEventListener('keydown', event => {
    // Enter is left to the browser, which submits the surrounding GET form.
    if (event.key === 'Escape') { box.classList.remove('open'); input.blur(); }
  });
  document.addEventListener('click', event => { if (!box.contains(event.target)) box.classList.remove('open'); });
  box.addEventListener('mouseenter', () => { if (input.value.trim() && panel.innerHTML) box.classList.add('open'); });
}


/* ==========================================================================
   10. EDITING CORE
   ========================================================================== */
const keepSel = () => {
  const s = getSelection();
  if (s.rangeCount && app.querySelector('#docBody')?.contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange();
};
const stripGraphs = h => {
  const d = document.createElement('div'); d.innerHTML = h;
  d.querySelectorAll('.igraph').forEach(g => { g.innerHTML = 'Interactive figure'; g.removeAttribute('contenteditable'); g.removeAttribute('style'); });
  // equations are locked only while editing: remove the lock before saving
  d.querySelectorAll('math[contenteditable],.eqi[contenteditable]').forEach(x => x.removeAttribute('contenteditable'));
  d.querySelectorAll('.tb-sel').forEach(x => { x.classList.remove('tb-sel'); if (!x.getAttribute('class')) x.removeAttribute('class'); });
  return d.innerHTML;
};
const currentHtml = () => srcMode ? $('srcBox').value : stripGraphs($('docBody').innerHTML);
function restore(r) {
  const d = $('docBody'); if (!d) return;
  d.focus();
  if (r) { const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
}

function startEdit() { const info = anchorInfo(); editing = curId(); srcMode = false; route(); restoreScroll(info); }
// Leaves edit mode and shows the page again at the same place (pass anchorInfo() taken before saving)
function stopEdit(info) { closePop(); editing = null; srcMode = false; route(); if (info) restoreScroll(info); }

// Keep the draft while switching between visual and HTML modes: render once with the draft as a temporary override
function overridesDraft(html, title) {
  const id = editing, keep = overrides[id];
  overrides[id] = {html, title}; route();
  if (keep) overrides[id] = keep; else delete overrides[id];
}
function srcToggle() { const h = currentHtml(), t = $('ttl').innerHTML, y = scrollY; srcMode = !srcMode; overridesDraft(h, t); scrollTo(0, y); }

// ---------- toolbar actions ----------
// Actions that only run a browser editing command
const CMD = {strike: ['strikeThrough'], sub: ['subscript'], sup: ['superscript'], left: ['justifyLeft'], center: ['justifyCenter'], right: ['justifyRight'], justify: ['justifyFull'], indent: ['indent'], outdent: ['outdent'], hr: ['insertHorizontalRule'],
  bold: ['bold'], italic: ['italic'], underline: ['underline'], undo: ['undo'], redo: ['redo'], h3: ['formatBlock', 'h3'], p: ['formatBlock', 'p'], ul: ['insertUnorderedList'], ol: ['insertOrderedList']};

// Dialog for a link: the text that is shown and the address. Resolves {text, url}, {remove:true} or null
function linkDialog(text, url, existing) {
  return new Promise(res => {
    const d = modal('<div role="dialog" aria-modal="true"><h4></h4><label style="display:block;font-size:14px">Text to show<input type="text" class="lt"></label><label style="display:block;font-size:14px">Link address<input type="text" class="lu" placeholder="https://…"></label><div class="ln" style="font-size:12px;color:#b42318;min-height:16px"></div><div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">' + (existing ? '<button class="btn" data-a="rm" type="button">Remove link</button><span style="flex:1"></span>' : '') + '<button class="btn" data-a="n" type="button">Cancel</button><button class="btn pri" data-a="y" type="button">OK</button></div></div>');
    d.querySelector('h4').textContent = existing ? 'Edit link' : 'Insert link';
    const t = d.querySelector('.lt'), u = d.querySelector('.lu'), n = d.querySelector('.ln');
    t.value = text || ''; u.value = url || 'https://';
    const done = v => { d.remove(); res(v); };
    const ok = () => {
      let a = u.value.trim();
      if (!/^(https?:\/\/|mailto:)/i.test(a) && /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(a)) a = 'https://' + a;   // www.example.com -> https://www.example.com
      if (!/^(https?:\/\/|mailto:)\S+$/i.test(a)) { n.textContent = 'The address must start with https:// (or mailto:) and contain no spaces.'; return; }
      done({text: t.value.trim() || a, url: a});
    };
    d.addEventListener('click', e => { const a = e.target.dataset.a; if (a === 'y') ok(); else if (a === 'rm') done({remove: true}); else if (a === 'n' || e.target === d) done(null); });
    d.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } if (e.key === 'Escape') done(null); });
    (text ? u : t).focus();
  });
}
async function linkAction() {
  const r = savedRange, root = $('docBody');
  let text = '', url = '', a = null;
  try { text = r ? r.toString() : ''; } catch (e) {}
  if (r && root) {   // the cursor is inside an existing link: edit it
    const n = r.startContainer, el = n.nodeType === 1 ? n : n.parentElement;
    a = el && el.closest('a');
    if (a && !root.contains(a)) a = null;
    if (a) { text = a.textContent; url = a.getAttribute('href') || ''; }
  }
  const out = await linkDialog(clean(text), url, !!a);
  if (!out) return;
  if (a) {
    if (out.remove) a.replaceWith(...Array.from(a.childNodes));
    else { a.setAttribute('href', out.url); if (out.text !== clean(a.textContent)) a.textContent = out.text; }
    return;
  }
  if (out.remove) return;
  restore(r);
  if (r && !r.collapsed && out.text === clean(text)) { exec('createLink', out.url); return; }
  const html = '<a href="' + esc(out.url) + '">' + esc(out.text) + '</a>&nbsp;';
  const sel = getSelection();
  if (root && sel.rangeCount && root.contains(sel.anchorNode)) exec('insertHTML', html);
  else if (root) root.insertAdjacentHTML('beforeend', html);
}
function imgAction() { pickImage((url, path) => insertPicture(url, path)); }
async function resetPage() {
  if (!await confirmYes('Restore the original text and pictures from the document for this page? Type YES to confirm.')) return;
  try {
    const id = editing, info = anchorInfo();
    if (backend === 'github') { await ghEdits(cur => { delete cur[id]; }, `Restore original ${id} (by ${gh.login})`); delete fileEdits[id]; }
    else await db.doc('edits/' + id).delete();
    delete overrides[id]; plain = null; toast('Original restored.'); stopEdit(info);
  } catch (err) { toast('Could not restore: ' + (err.message || err)); }
}
async function save() {
  if (!backend) { toast('Sign in as an editor to save changes.'); return; }
  const html = sanitize(fixGh(currentHtml())), title = sanitize($('ttl').innerHTML);
  if (html === null || title === null) { toast('The editor is still loading, try again in a moment.'); return; }
  const info = anchorInfo();   // where you are on the page, so the page opens at the same spot after saving
  const id = editing, btn = app.querySelector('[data-act=save]');
  btn.disabled = true; btn.textContent = 'Saving…';
  try {
    const val = {id, html, title, at: Date.now()};
    if (backend === 'github') { val.by = gh.login; await ghEdits(cur => { cur[id] = val; }, `Edit ${id} (by ${gh.login})`); fileEdits[id] = val; }
    else await db.doc('edits/' + id).set(val);
    overrides[id] = val; plain = null;
    toast(backend === 'github' ? 'Saved to GitHub. Visitors see it after the site refreshes (about 1–2 minutes).' : 'Saved. Everyone now sees the new version.', 5000);
    stopEdit(info);
  } catch (err) { btn.disabled = false; btn.textContent = 'Save'; toast('Could not save: ' + (err.message || err), 5000); }
}

// ---------- action table ----------
const ACT = {
  sbtoggle: toggleSidebar, edit: startEdit, addsec: addSection, addsub: addSubsection, addcourse: addCourse, sortcourses: sortCourses,
  moveup: () => moveItem(-1), movedown: () => moveItem(1), delitem: deleteItem,
  restore: () => restoreDialog((curId().match(/^c(\d+)/) || [0, 'courses'])[1]),
  cancel: () => stopEdit(anchorInfo()), link: linkAction, img: imgAction, eq: insertEquation, src: srcToggle, reset: resetPage, save,
  graph: insertGraph, colfore: () => applyColor('fore', LAST.fore), colback: () => applyColor('back', LAST.back), palfore: b => showPalette(b, 'fore'), palback: b => showPalette(b, 'back'), sizeup: () => bumpSize(2), sizedn: () => bumpSize(-2), clearfmt: () => clearFormat(), table: () => insertTable(), kbd: () => kbdHelp(), mvup: () => moveBlock(-1), mvdn: () => moveBlock(1), taketest: () => takeTest(curId()), quizedit: () => editTest(curId()), resetprog: resetProgress
};
app.addEventListener('mousedown', e => { if (e.target.closest('.tools button')) e.preventDefault(); });
app.addEventListener('click', e => {
  // links made with \href in an equation: browsers do not follow href on MathML, so open them here
  const lk = !editing && e.target.closest && e.target.closest('#docBody math [href]');
  if (lk) {
    const h = lk.getAttribute('href') || '';
    if (/^(https?:|mailto:)/i.test(h)) { e.preventDefault(); window.open(h, '_blank', 'noopener,noreferrer'); }
    return;
  }
  const btn = e.target.closest('[data-act]');
  const img = e.target.closest('.editing .doc img');
  if (img && !srcMode) { e.preventDefault(); imgPop(img); return; }
  if (!btn) return;
  const a = btn.dataset.act;
  if (a === 'menu') return toggleMenu(btn);
  if (btn.closest('.emenu')) closeMenus();
  if (CMD[a]) return exec(...CMD[a]);
  if (ACT[a]) return ACT[a](btn);
});

// ---------- pictures ----------
function pickImage(cb) {
  if (!assets && backend !== 'github') { toast('Picture uploads are only available to editors of this website.'); return; }
  onPicked = cb; fileIn.value = ''; fileIn.click();
}
fileIn.addEventListener('change', async () => {
  const f = fileIn.files[0]; if (!f || !onPicked) return;
  toast('Uploading picture…');
  try {
    if (backend === 'github') { const path = await ghUpload(f); const url = URL.createObjectURL(f); localPics[path] = url; onPicked(url, path); }
    else { const r = await assets.upload(f); onPicked(r.url || '/_blob/' + r.id); }
    toast('Picture added. Remember to Save.');
  } catch (err) { toast('Upload failed: ' + (err.message || err), 5000); }
  onPicked = null;
});

// ---------- paste (Ctrl+V) or drop a picture into the page ----------
function insertPicture(url, path) {
  restore(savedRange);
  const root = $('docBody'), sel = getSelection();
  const html = `<p><img src="${esc(url)}"${path ? ` data-gh="${esc(path)}"` : ''} data-w="5.5" alt=""></p>`;
  if (root && sel.rangeCount && root.contains(sel.anchorNode)) exec('insertHTML', html);
  else if (root) root.insertAdjacentHTML('beforeend', html);
  sizeImgs();
}
async function addImageFile(f) {
  if (!f || !/^image\//.test(f.type)) return;
  if (!assets && backend !== 'github') { toast('Picture uploads are only available to editors of this website.'); return; }
  const ext = ({jpeg: 'jpg', 'svg+xml': 'svg'})[f.type.split('/')[1]] || (f.type.split('/')[1] || 'png').replace(/[^a-z0-9]/g, '');
  // pasted pictures are all called "image.png", so give them a unique name
  const file = (!f.name || /^image\.\w+$/i.test(f.name)) ? new File([f], 'pasted-' + Date.now() + '.' + ext, {type: f.type}) : f;
  toast('Uploading picture…');
  try {
    if (backend === 'github') { const path = await ghUpload(file); const url = URL.createObjectURL(file); localPics[path] = url; insertPicture(url, path); }
    else { const r = await assets.upload(file); insertPicture(r.url || '/_blob/' + r.id); }
    toast('Picture added. Remember to Save.');
  } catch (err) { toast('Upload failed: ' + (err.message || err), 5000); }
}
document.addEventListener('paste', e => {
  const root = $('docBody');
  if (!editing || srcMode || !root || !root.contains(e.target) || !e.clipboardData) return;
  const f = [...e.clipboardData.files].find(x => /^image\//.test(x.type));
  if (!f || e.clipboardData.getData('text/plain').trim()) return;   // normal text paste is left alone
  e.preventDefault(); addImageFile(f);
});
document.addEventListener('dragover', e => {
  if (editing && !srcMode && e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault();
});
document.addEventListener('drop', e => {
  const root = $('docBody');
  if (!editing || srcMode || !root || !root.contains(e.target)) return;
  const f = [...(e.dataTransfer?.files || [])].find(x => /^image\//.test(x.type));
  if (!f) return;
  e.preventDefault();
  const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
  if (r) savedRange = r;
  addImageFile(f);
});
function closePop() { pop?.remove(); pop = null; selImg?.classList.remove('sel'); selImg = null; }
// Move a picture one block up or down the page (a picture inside a text paragraph first gets a paragraph of its own)
function moveImg(img, dir) {
  const root = $('docBody'); if (!root) return;
  let blk = img;
  while (blk.parentElement && blk.parentElement !== root) blk = blk.parentElement;
  if (blk !== img && (blk.textContent.trim() || blk.querySelectorAll('img').length > 1)) {
    const p = document.createElement('p');
    if (dir < 0) blk.before(p); else blk.after(p);
    p.appendChild(img);
    img.scrollIntoView({block: 'center'});
    return;
  }
  const sib = dir < 0 ? blk.previousElementSibling : blk.nextElementSibling;
  if (!sib) { toast('It is already at the ' + (dir < 0 ? 'top' : 'bottom') + ' of the page.'); return; }
  if (dir < 0) sib.before(blk); else sib.after(blk);
  img.scrollIntoView({block: 'center'});
}
let imgClip = '';
const imgHtml = img => { const c = img.cloneNode(); c.classList.remove('sel'); c.dataset.clip = 'img'; return c.outerHTML; };
async function copyImg(img) {
  imgClip = imgHtml(img);
  try { await navigator.clipboard.write([new ClipboardItem({'text/html': new Blob([imgClip], {type: 'text/html'})})]); toast('Picture copied. Click in the text and press Ctrl+V.'); }
  catch (e) { toast('Picture copied. Select another picture and press Paste.'); }
}
function removeImg(img) {
  const r = document.createRange(); r.setStartBefore(img); r.collapse(true);
  const root = $('docBody'); root.focus();
  const s = getSelection(); s.removeAllRanges(); s.addRange(r); savedRange = r.cloneRange();
  img.remove(); closePop(); commit();
}
const pasteAfter = (img, html) => { img.insertAdjacentHTML('afterend', html); const n = img.nextElementSibling; delete n.dataset.clip; sizeImgs(); commit(); return n; };

// crop, rotate and flip make a new picture file, so the original stays untouched
async function redrawImg(img, op, box) {
  const src = new Image(); src.src = img.src;
  try {
    await src.decode();
    const W = src.naturalWidth, H = src.naturalHeight, cv = document.createElement('canvas'), c = cv.getContext('2d');
    const b = op === 'crop' ? box : {x: 0, y: 0, w: 1, h: 1}, turn = op === 'rotate';
    const w = Math.max(1, Math.round(W * b.w)), h = Math.max(1, Math.round(H * b.h));
    cv.width = turn ? h : w; cv.height = turn ? w : h;
    if (turn) { c.translate(h, 0); c.rotate(Math.PI / 2); }
    if (op === 'flip') { c.translate(w, 0); c.scale(-1, 1); }
    c.drawImage(src, -Math.round(W * b.x), -Math.round(H * b.y));
    const jpg = /\.jpe?g($|\?)/i.test(img.dataset.gh || img.getAttribute('src'));
    const blob = await new Promise(res => cv.toBlob(res, jpg ? 'image/jpeg' : 'image/png', 0.92));
    const file = new File([blob], op + '-' + Date.now() + (jpg ? '.jpg' : '.png'), {type: blob.type});
    const oldW = img.offsetWidth, oldH = img.offsetHeight;
    toast('Uploading picture…');
    let url, path;
    if (backend === 'github') { path = await ghUpload(file); url = URL.createObjectURL(file); localPics[path] = url; }
    else { const r = await assets.upload(file); url = r.url || '/_blob/' + r.id; }
    img.src = url; if (path) img.dataset.gh = path; else delete img.dataset.gh;
    img.dataset.w = ((turn ? oldH : oldW * b.w) / 96).toFixed(2);
    sizeImgs(); commit(); toast('Done. Remember to Save.');
    return true;
  } catch (err) { toast('Could not edit this picture: ' + (err.message || err), 5000); return false; }
}

function imgPop(img) {
  closePop(); selImg = img; img.classList.add('sel');
  const ui = pop = document.createElement('div');
  const btns = list => list.map(([p, l]) => '<button type="button" data-p="' + p + '">' + l + '</button>').join('');
  const grp = (title, list) => '<div class="imcat"><button type="button" class="imhead" aria-expanded="false">' + title + '<span>›</span></button><div class="imsub">' + btns(list) + '</div></div>';
  ui.innerHTML = '<div class="imbox">' + ['nw', 'ne', 'sw', 'se'].map(h => '<i class="imh ' + h + '" data-h="' + h + '"></i>').join('') + '</div><div class="impanel" role="toolbar" aria-label="Picture tools">' +
    '<div class="immain">' + grp('Clipboard', [['copy', 'Copy'], ['cut', 'Cut'], ['paste', 'Paste'], ['dup', 'Duplicate']]) +
    grp('Edit', [['crop', 'Crop'], ['rotate', 'Rotate ↻'], ['flip', 'Flip ↔'], ['rep', 'Replace']]) +
    grp('Size', [['s', 'Small'], ['m', 'Medium'], ['l', 'Full'], ['orig', 'Original']]) +
    grp('Position', [['left', '⬅ Left'], ['center', 'Centre'], ['right', 'Right ➡'], ['inline', 'Inline'], ['up', '↑ Up'], ['down', '↓ Down']]) +
    grp('More', [['alt', 'Describe'], ['del', 'Delete'], ['x', 'Close']]) + '</div>' +
    '<div class="imcrop" hidden><b>Crop</b><p>Drag the box or its corners.</p>' + '<div>' + btns([['apply', 'Apply'], ['nocrop', 'Cancel']]) + '</div></div></div>';
  document.body.appendChild(ui);
  const box = ui.querySelector('.imbox'), panel = ui.querySelector('.impanel');
  panel.style.display = 'none';
  const dots = dotsButton('Picture tools'); ui.appendChild(dots);
  dots.addEventListener('click', e => {
    e.stopPropagation();
    const show = panel.style.display === 'none';
    panel.style.display = show ? '' : 'none'; dots.setAttribute('aria-expanded', String(show));
  });
  let crop = null, cropEl = null, busy = false;
  const openCat = cat => {   // shows one category at a time, beside the panel
    panel.querySelectorAll('.imcat').forEach(c => { c.classList.toggle('open', c === cat); c.firstChild.setAttribute('aria-expanded', String(c === cat)); });
    if (cat) panel.classList.toggle('flipside', panel.getBoundingClientRect().right + 150 > innerWidth);
  };
  panel.querySelectorAll('.imcat').forEach(c => {
    c.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') openCat(c); });
    c.firstChild.addEventListener('click', () => openCat(c));
  });
  panel.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') openCat(null); });

  let lastPlace = '';
  const place = () => {   // keeps the frame on the picture and the panel at its right
    if (pop !== ui) return;
    if (!img.isConnected) { closePop(); return; }
    const r = img.getBoundingClientRect();
    const key = [r.left, r.top, r.width, r.height, innerWidth, innerHeight, panel.offsetWidth, panel.offsetHeight].join();
    if (key === lastPlace) { requestAnimationFrame(place); return; }
    lastPlace = key;
    Object.assign(box.style, {left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px'});
    dotsAt(dots, r);
    panel.style.left = Math.max(8, Math.min(r.right + 20, innerWidth - panel.offsetWidth - 8)) + 'px';
    panel.style.top = Math.max(70, Math.min(r.top, innerHeight - panel.offsetHeight - 8)) + 'px';
    requestAnimationFrame(place);
  };
  place();

  // drag with the pointer: move(dx, dy) as fractions of the frame
  const drag = (e, move, done) => {
    e.preventDefault(); e.stopPropagation();
    const el = e.target, sx = e.clientX, sy = e.clientY, r = box.getBoundingClientRect();
    el.setPointerCapture(e.pointerId);
    const mv = ev => move((ev.clientX - sx) / r.width, (ev.clientY - sy) / r.height, ev.clientX - sx);
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); if (done) done(); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  box.addEventListener('pointerdown', e => {
    const h = e.target.dataset.h;
    if (crop) {
      if (!e.target.closest('.imsel')) return;
      const s = {...crop}, cl = (v, a, b) => Math.max(a, Math.min(b, v));
      drag(e, (dx, dy) => {
        if (!h) { crop.x = cl(s.x + dx, 0, 1 - s.w); crop.y = cl(s.y + dy, 0, 1 - s.h); }
        else {
          if (h.includes('w')) { crop.x = cl(s.x + dx, 0, s.x + s.w - .05); crop.w = s.x + s.w - crop.x; } else crop.w = cl(s.w + dx, .05, 1 - s.x);
          if (h.includes('n')) { crop.y = cl(s.y + dy, 0, s.y + s.h - .05); crop.h = s.y + s.h - crop.y; } else crop.h = cl(s.h + dy, .05, 1 - s.y);
        }
        drawCrop();
      });
    } else if (h) {   // resize by dragging a corner; the shape is kept
      const w0 = img.offsetWidth, k = w0 / img.getBoundingClientRect().width, max = $('docBody').clientWidth;
      drag(e, (a, b, px) => { img.dataset.w = (Math.max(40, Math.min(max, w0 + (h.includes('w') ? -px : px) * k)) / 96).toFixed(2); sizeImgs(); }, commit);
    }
  });
  const drawCrop = () => Object.assign(cropEl.style, {left: crop.x * 100 + '%', top: crop.y * 100 + '%', width: crop.w * 100 + '%', height: crop.h * 100 + '%'});
  const cropMode = on => {
    cropEl?.remove(); cropEl = null; crop = on ? {x: .1, y: .1, w: .8, h: .8} : null;
    box.classList.toggle('cropping', on);
    ui.querySelector('.immain').hidden = on; ui.querySelector('.imcrop').hidden = !on;
    if (on) { cropEl = document.createElement('div'); cropEl.className = 'imsel'; cropEl.innerHTML = box.innerHTML; box.appendChild(cropEl); drawCrop(); }
  };

  const SIZES = {s: '3', m: '4.5', l: '6.5'};
  panel.addEventListener('mousedown', e => e.preventDefault());
  panel.addEventListener('click', async e => {
    const p = e.target.closest('[data-p]')?.dataset.p; if (!p || busy) return;
    if (p === 'x') return closePop();
    if (p === 'copy') return copyImg(img);
    if (p === 'cut') { await copyImg(img); return removeImg(img); }
    if (p === 'del') return removeImg(img);
    if (p === 'paste') { if (imgClip) pasteAfter(img, imgClip); else toast('Copy or cut a picture first.'); return; }
    if (p === 'dup') return imgPop(pasteAfter(img, imgHtml(img)));
    if (p === 'crop' || p === 'nocrop') return cropMode(p === 'crop');
    if (p === 'rotate' || p === 'flip' || p === 'apply') {
      busy = true;
      const ok = await redrawImg(img, p === 'apply' ? 'crop' : p, crop && {...crop});
      busy = false;
      if (ok && crop) cropMode(false);
      return;
    }
    if (p === 'rep') pickImage((url, path) => { img.src = url; if (path) img.dataset.gh = path; else delete img.dataset.gh; });
    if (SIZES[p]) { img.dataset.w = SIZES[p]; sizeImgs(); }
    if (p === 'orig') { delete img.dataset.w; img.style.width = ''; }
    if (p === 'left' || p === 'center' || p === 'right') img.dataset.align = p;
    if (p === 'inline') delete img.dataset.align;
    if (p === 'up' || p === 'down') moveImg(img, p === 'up' ? -1 : 1);
    if (p === 'alt') { const v = await ask('Picture description (for screen readers)', img.alt || ''); if (v !== null) img.alt = v; }
    commit();
  });
}
// keyboard and paste for pictures
document.addEventListener('keydown', e => {
  if (!editing || !pop || !selImg || e.target.closest?.('input,textarea,.dlg')) return;
  const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, img = selImg;
  if (ctrl && (k === 'c' || k === 'x')) { e.preventDefault(); copyImg(img).then(() => { if (k === 'x') removeImg(img); }); }
  else if (k === 'delete' || k === 'backspace') { e.preventDefault(); removeImg(img); }
  else if (k === 'escape') closePop();
}, true);
document.addEventListener('paste', e => {
  if (!editing || !imgClip || !e.clipboardData?.getData('text/html').includes('data-clip="img"')) return;
  const root = $('docBody'), s = getSelection();
  if (!root || !s.rangeCount || !root.contains(s.anchorNode)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const t = document.createElement('template'); t.innerHTML = imgClip; delete t.content.firstChild.dataset.clip;
  const r = s.getRangeAt(0); r.deleteContents(); r.insertNode(t.content); r.collapse(false); sizeImgs(); commit();
}, true);
{
  const st = document.createElement('style');
  st.textContent = `
.imbox{position:fixed;z-index:60;border:2px solid #1f6feb;box-sizing:border-box;pointer-events:none}
.imh{position:absolute;width:14px;height:14px;background:#fff;border:2px solid #1f6feb;border-radius:3px;pointer-events:auto;touch-action:none;box-sizing:border-box}
.imh.nw{left:-8px;top:-8px;cursor:nwse-resize}.imh.ne{right:-8px;top:-8px;cursor:nesw-resize}.imh.sw{left:-8px;bottom:-8px;cursor:nesw-resize}.imh.se{right:-8px;bottom:-8px;cursor:nwse-resize}
.imbox.cropping{overflow:hidden}.imbox.cropping>.imh{display:none}
.imsel{position:absolute;border:2px dashed #fff;box-sizing:border-box;box-shadow:0 0 0 9999px rgba(0,0,0,.5);pointer-events:auto;cursor:move;touch-action:none}
.imsel .imh.nw{left:0;top:0}.imsel .imh.ne{right:0;top:0}.imsel .imh.sw{left:0;bottom:0}.imsel .imh.se{right:0;bottom:0}
.impanel{position:fixed;z-index:61;width:132px;box-sizing:border-box;padding:6px;background:#fff;color:#1c2633;border:1px solid #cdd6e2;border-radius:12px;box-shadow:0 10px 28px rgba(0,0,0,.25);font-size:13px}
.impanel b{display:block;margin:2px 0;font-size:12px}
.imcat{position:relative;margin:2px 0}
.impanel .imhead{display:flex;justify-content:space-between;width:100%;padding:4px 8px}
.imcat.open .imhead{background:#dceafe}
.imsub{display:none;position:absolute;left:100%;top:-7px;margin-left:0;width:130px;padding:6px;gap:4px;flex-direction:column;background:#fff;border:1px solid #cdd6e2;border-radius:10px;box-shadow:0 8px 22px rgba(0,0,0,.22)}
.imcat.open .imsub{display:flex}
.impanel.flipside .imsub{left:auto;right:100%}
.impanel .imcrop div{display:grid;gap:4px}
.impanel button{min-height:28px;padding:2px 4px;border:1px solid #cdd6e2;border-radius:7px;background:#f6f8fb;color:#1c2633;font-size:12px;cursor:pointer}
.impanel button:hover{background:#dceafe}
`;
  document.head.appendChild(st);
}
document.addEventListener('click', e => { if (pop && !pop.contains(e.target) && !e.target.closest('.editing .doc img')) closePop(); });
window.addEventListener('beforeunload', e => { if (editing) { e.preventDefault(); e.returnValue = ''; } });


/* ==========================================================================
   10b. WORD-LIKE FORMATTING AND KEYBOARD SHORTCUTS
   Paragraph styles, fonts, sizes, colours, alignment, indents, spacing,
   tables, and moving paragraphs or whole heading sections with the keyboard.
   ========================================================================== */
const headLevel = el => { const m = el && /^H([1-6])$/.exec(el.tagName); return m ? +m[1] : 0; };
// The top-level block of the page that contains this node
function blockOf(root, node) {
  let b = node && (node.nodeType === 1 ? node : node.parentElement);
  while (b && b.parentElement !== root) b = b.parentElement;
  return b && b.parentElement === root ? b : null;
}
// A heading together with everything under it (down to the next heading of the same or a higher level); any other block is alone
function sectionOf(blk) {
  const lv = headLevel(blk), out = [blk];
  if (!lv) return out;
  for (let n = blk.nextElementSibling; n && !(headLevel(n) && headLevel(n) <= lv); n = n.nextElementSibling) out.push(n);
  return out;
}
// The top-level blocks touched by the selection
function selectedBlocks() {
  const root = $('docBody'), sel = getSelection();
  if (!root || !sel.rangeCount) return [];
  const rg = sel.getRangeAt(0);
  if (!root.contains(rg.commonAncestorContainer)) return [];
  return [...root.children].filter(c => rg.intersectsNode(c));
}
// Commands that should write style="…" (colour, font) instead of old <font> tags
function cssExec(cmd, val) {
  document.execCommand('styleWithCSS', false, true);
  const r = exec(cmd, val);
  document.execCommand('styleWithCSS', false, false);
  return r;
}
// Exact text size in pixels (the browser only knows sizes 1-7, so size 7 is made and then replaced)
function setFontSize(px) {
  const root = $('docBody'); if (!root) return;
  document.execCommand('styleWithCSS', false, false);
  exec('fontSize', '7');
  root.querySelectorAll('font[size="7"]').forEach(f => {
    const sp = document.createElement('span');
    sp.style.fontSize = px + 'px';
    sp.append(...f.childNodes);
    sp.querySelectorAll('[style*="font-size"]').forEach(x => { x.style.fontSize = ''; });
    f.replaceWith(sp);
  });
}
function bumpSize(step) {
  const n = getSelection().anchorNode, el = n && (n.nodeType === 1 ? n : n.parentElement);
  const cur = el ? parseFloat(getComputedStyle(el).fontSize) : 16;
  setFontSize(Math.max(8, Math.min(96, Math.round(cur + step))));
}
function clearFormat() { exec('removeFormat'); }
function setCaret(el) {
  const rg = document.createRange(); rg.selectNodeContents(el); rg.collapse(true);
  const s = getSelection(); s.removeAllRanges(); s.addRange(rg); savedRange = rg.cloneRange();
}

// Apply a choice made in one of the toolbar drop-down lists
function applySelect(name, v) {
  restore(savedRange);
  if (name === 'style') exec('formatBlock', '<' + v + '>');
  else if (name === 'font') cssExec('fontName', v);
  else if (name === 'size') setFontSize(+v);
  else if (name === 'lh') leafBlocks().forEach(b => { b.style.lineHeight = v === '1' ? '' : v; });
  else if (name === 'sp') leafBlocks().forEach(b => { b.style.marginBottom = v + 'px'; });
  lockMath($('docBody'));   // keep every equation locked after a style change
}
app.addEventListener('change', e => {
  if (!editing || !e.target.closest) return;
  const s = e.target.closest('[data-sel]'), c = e.target.closest('[data-color]');
  if (s) { const v = s.value; s.selectedIndex = 0; if (v !== '') applySelect(s.dataset.sel, v); }
  else if (c) { restore(savedRange); cssExec(c.dataset.color === 'fore' ? 'foreColor' : 'hiliteColor', c.value); }
});

// ---------- colours: click A to apply the colour shown, ▾ opens a palette (like Word) ----------
const CKEY = 'mathColors';
const LAST = (() => {
  try { const j = JSON.parse(localStorage.getItem(CKEY) || '{}'); const ok = c => /^#[0-9a-f]{6}$/i.test(String(c)); return {fore: ok(j.fore) ? j.fore : '#c00000', back: ok(j.back) ? j.back : '#ffff00'}; }
  catch (e) { return {fore: '#c00000', back: '#ffff00'}; }
})();
function paintBars() { document.querySelectorAll('[data-bar]').forEach(b => { b.style.background = LAST[b.dataset.bar]; }); }
const PAL_ROWS = (() => {
  const hex = (h, s, l) => {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  };
  const rows = [['#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#cccccc', '#d9d9d9', '#efefef', '#f3f3f3', '#ffffff']];
  const hues = [0, 30, 55, 120, 175, 210, 235, 275, 310, 340];
  [[100, 50], [90, 82], [85, 68], [85, 38], [90, 24]].forEach(([s, l]) => rows.push(hues.map(h => hex(h, s, l))));
  return rows;
})();

// kind: 'fore' (text) or 'back' (highlight); colour null = automatic / no highlight
function applyColor(kind, color) {
  const root = $('docBody'); if (!root) return;
  if (!root.contains(getSelection().anchorNode)) restore(savedRange);
  if (color === null) {
    if (kind === 'back') cssExec('hiliteColor', 'transparent');
    else {   // paint a marker colour, then strip it again: the text goes back to the page colour
      cssExec('foreColor', '#010203');
      root.querySelectorAll('[style*="color"]').forEach(el => {
        if (el.style.color !== 'rgb(1, 2, 3)') return;
        el.style.color = '';
        if (el.tagName === 'SPAN' && !el.getAttribute('style')) el.replaceWith(...el.childNodes);
      });
    }
    return;
  }
  LAST[kind] = color;
  try { localStorage.setItem(CKEY, JSON.stringify(LAST)); } catch (e) {}
  paintBars();
  cssExec(kind === 'fore' ? 'foreColor' : 'hiliteColor', color);
}

let palPop = null;
function closePalette() { if (palPop) { palPop.remove(); palPop = null; } }
function showPalette(anchor, kind) {
  if (palPop && palPop._anchor === anchor) { closePalette(); return; }
  closePalette();
  const p = document.createElement('div'); p.className = 'palpop'; p._anchor = anchor;
  p.innerHTML = '<button type="button" class="palauto">' + (kind === 'fore' ? 'Automatic colour' : 'No highlight') + '</button><div class="palgrid">' +
    PAL_ROWS.map(row => row.map(c => '<button type="button" class="palsw" data-c="' + c + '" title="' + c + '" aria-label="' + c + '" style="background:' + c + '"></button>').join('')).join('') +
    '</div><button type="button" class="palmore">More colours…</button><input type="color" class="palin" value="' + LAST[kind] + '" tabindex="-1" aria-hidden="true">';
  document.body.appendChild(p);
  const r = anchor.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight;
  p.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
  p.style.top = (r.bottom + 4 + h > innerHeight - 8 ? Math.max(8, r.top - h - 4) : r.bottom + 4) + 'px';
  p.addEventListener('mousedown', e => { if (!e.target.classList.contains('palin')) e.preventDefault(); });   // keep the text selected
  p.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('palmore')) { p.querySelector('.palin').click(); return; }
    applyColor(kind, b.classList.contains('palauto') ? null : b.dataset.c);
    closePalette();
  });
  p.querySelector('.palin').addEventListener('change', e => { restore(savedRange); applyColor(kind, e.target.value); closePalette(); });
  palPop = p;
}
document.addEventListener('mousedown', e => { if (palPop && !palPop.contains(e.target) && !(e.target.closest && e.target.closest('[data-act^="pal"]'))) closePalette(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closePalette(); });

// ---------- small floating toolbar next to selected text (like Word's mini toolbar) ----------
let fmtPop = null;
function hideFmtPop() { if (fmtPop) { fmtPop.remove(); fmtPop = null; } }
function showFmtPop(rect) {
  if (!fmtPop) {
    fmtPop = document.createElement('div'); fmtPop.className = 'fmtpop';
    fmtPop.setAttribute('role', 'toolbar'); fmtPop.setAttribute('aria-label', 'Format selected text');
    const bt = (a, label, t, cls) => '<button type="button" data-act="' + a + '" title="' + t + '" aria-label="' + t + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + label + '</button>';
    fmtPop.innerHTML =
      bt('bold', '<b>B</b>', 'Bold') + bt('italic', '<i>I</i>', 'Italic') + bt('underline', '<u>U</u>', 'Underline') + bt('strike', '<s>S</s>', 'Strikethrough') + '<span class="sp"></span>' +
      bt('colfore', '<b>A</b><span class="tcbar" data-bar="fore"></span>', 'Text colour (click to apply the colour shown)', 'tcb') + bt('palfore', '▾', 'Choose a text colour') +
      bt('colback', '🖍<span class="tcbar" data-bar="back"></span>', 'Highlight colour (click to apply the colour shown)', 'tcb') + bt('palback', '▾', 'Choose a highlight colour') + '<span class="sp"></span>' +
      bt('sizedn', 'A⁻', 'Smaller text') + bt('sizeup', 'A⁺', 'Bigger text') + bt('clearfmt', '⌧', 'Clear formatting');
    fmtPop.addEventListener('mousedown', e => e.preventDefault());   // clicking must not remove the selection
    fmtPop.addEventListener('pointerdown', () => { hlKeep = true; setTimeout(() => { hlKeep = false; }, 900); });
    fmtPop.addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (CMD[a]) exec(...CMD[a]); else if (ACT[a]) ACT[a](b);
    });
    document.body.appendChild(fmtPop);
    paintBars();
  }
  const w = fmtPop.offsetWidth || 330, coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  let top = coarse ? rect.bottom + 12 : rect.top - 48;
  if (top < 8) top = rect.bottom + 12;
  fmtPop.style.top = Math.min(top, innerHeight - 56) + 'px';
  fmtPop.style.left = Math.max(8, Math.min(rect.left + rect.width / 2 - w / 2, innerWidth - w - 8)) + 'px';
}

// ---------- move a paragraph, or a heading with everything under it ----------
function moveBlock(dir) {
  const root = $('docBody'), sel = getSelection();
  if (!root || !sel.rangeCount || !root.contains(sel.anchorNode)) return;
  const blk = blockOf(root, sel.anchorNode); if (!blk) return;
  const keep = {a: sel.anchorNode, ao: sel.anchorOffset, f: sel.focusNode, fo: sel.focusOffset};
  const lv = headLevel(blk), grp = sectionOf(blk);
  let ref = null, before = true;
  if (dir < 0) {
    if (lv) {
      let p = blk.previousElementSibling;
      while (p && !(headLevel(p) && headLevel(p) <= lv)) p = p.previousElementSibling;
      if (!p || headLevel(p) < lv) { toast('This section is already the first one at its level.'); return; }
      ref = p;
    } else {
      ref = blk.previousElementSibling;
      if (!ref) { toast('Already at the top of the page.'); return; }
    }
  } else {
    const n = grp[grp.length - 1].nextElementSibling;
    if (!n) { toast('Already at the bottom of the page.'); return; }
    if (lv) {
      if (headLevel(n) !== lv) { toast('This section is already the last one at its level.'); return; }
      const ng = sectionOf(n); ref = ng[ng.length - 1]; before = false;
    } else { ref = n; before = false; }
  }
  if (before) ref.before(...grp); else ref.after(...grp);
  try { sel.setBaseAndExtent(keep.a, keep.ao, keep.f, keep.fo); } catch (err) {}
  keepSel();
  blk.scrollIntoView({block: 'nearest'});
}
// Alt+Shift+Left / Right: make a heading bigger or smaller (h2 > h3 > h4 > paragraph); on other text it changes the indent
function shiftHeading(dir) {
  const root = $('docBody'), sel = getSelection();
  const blk = root && sel.rangeCount && blockOf(root, sel.anchorNode);
  const lv = headLevel(blk);
  if (!lv) { exec(dir < 0 ? 'outdent' : 'indent'); return; }
  const nl = lv + dir;
  if (nl < 2) { toast('This is already the top heading level.'); return; }
  exec('formatBlock', nl > 4 ? '<p>' : '<h' + nl + '>');
}

// ---------- tables ----------
async function insertTable() {
  const r = savedRange;
  const v = await ask('Table size: rows × columns (for example 3x4)', '3x3');
  const m = v && v.toLowerCase().match(/^\s*(\d{1,2})\s*[x×*,]\s*(\d{1,2})\s*$/);
  if (!m) { if (v) toast('Type the size like 3x4.'); return; }
  const rows = Math.min(30, Math.max(1, +m[1])), cols = Math.min(12, Math.max(1, +m[2]));
  let h = '<table class="ut"><tbody>';
  for (let i = 0; i < rows; i++) { h += '<tr>' + (i === 0 ? '<th><br></th>' : '<td><br></td>').repeat(cols) + '</tr>'; }
  h += '</tbody></table><p><br></p>';
  restore(r);
  const root = $('docBody'), sel = getSelection();
  if (root && sel.rangeCount && root.contains(sel.anchorNode)) exec('insertHTML', h); else if (root) root.insertAdjacentHTML('beforeend', h);
}
// Tab / Shift+Tab move between cells; Tab in the last cell adds a row
function tableTab(cell, back) {
  const cells = [...cell.closest('table').querySelectorAll('td,th')], i = cells.indexOf(cell) + (back ? -1 : 1);
  if (i < 0) return;
  if (i >= cells.length) {
    const tr = cell.parentElement, nr = tr.cloneNode(false);
    [...tr.children].forEach(() => { const nc = document.createElement('td'); nc.innerHTML = '<br>'; nr.appendChild(nc); });
    tr.after(nr); setCaret(nr.firstElementChild);
  } else setCaret(cells[i]);
}

// ---------- the list of shortcuts ----------
function kbdHelp() {
  const rows = [
    ['Text', [['Ctrl+B / I / U', 'Bold, italic, underline'], ['Ctrl+Shift+X', 'Strikethrough'], ['Ctrl+=', 'Subscript'], ['Ctrl+Shift++', 'Superscript'],
      ['Ctrl+Shift+>  /  <', 'Bigger / smaller text'], ['Ctrl+Space', 'Clear formatting']]],
    ['Paragraph', [['Ctrl+L / E / R / J', 'Align left / centre / right / justify'], ['Ctrl+M  /  Ctrl+Shift+M', 'Indent / outdent'],
      ['Ctrl+Alt+1 / 2 / 3', 'Heading 2 / 3 / 4'], ['Ctrl+Alt+0', 'Normal paragraph'], ['Ctrl+Shift+8  or  L', 'Bullet list'], ['Ctrl+Shift+7', 'Numbered list'],
      ['Tab / Shift+Tab', 'Indent a list item; next / previous table cell']]],
    ['Move things', [['Alt+Shift+↑ / ↓', 'Move the paragraph, or the whole heading section, up / down'], ['Alt+Shift+← / →', 'Heading one level higher / lower (other text: outdent / indent)'],
      ['Alt+Shift+↑ / ↓ (not editing)', 'Move this page up / down among its neighbours in the course']]],
    ['Other', [['Ctrl+K', 'Link'], ['Ctrl+Shift+E', 'Equation'], ['Ctrl+S', 'Save'], ['Ctrl+Z / Y', 'Undo / redo']]]
  ];
  const d = modal('<div role="dialog" aria-modal="true" style="max-width:640px;width:96vw;max-height:90vh;overflow:auto"><h4>Keyboard shortcuts</h4><div class="kb"></div><div style="font-size:12px;opacity:.7;margin:6px 0">On a Mac, use ⌘ instead of Ctrl.</div><div style="display:flex;justify-content:flex-end"><button class="btn pri" data-a="n" type="button">Close</button></div></div>');
  const box = d.querySelector('.kb');
  rows.forEach(([title, items]) => {
    const h = document.createElement('div'); h.style.cssText = 'font-weight:700;margin:10px 0 4px'; h.textContent = title; box.appendChild(h);
    items.forEach(([k, t]) => {
      const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:10px;font-size:13px;margin:3px 0';
      const a = document.createElement('code'); a.style.cssText = 'flex:0 0 210px;white-space:nowrap'; a.textContent = k;
      const b = document.createElement('span'); b.textContent = t;
      r.append(a, b); box.appendChild(r);
    });
  });
  d.addEventListener('click', e => { if (e.target.dataset.a === 'n' || e.target === d) d.remove(); });
  d.addEventListener('keydown', e => { if (e.key === 'Escape') d.remove(); });
}

// ---------- keyboard shortcuts (like Word) ----------
document.addEventListener('keydown', e => {
  const ctrl = e.ctrlKey || e.metaKey, alt = e.altKey, sh = e.shiftKey, code = e.code, key = (e.key || '').toLowerCase();
  if (!editing) {   // reading as an editor: Alt+Shift+Up/Down moves this page among its neighbours
    if (canEdit && alt && sh && !ctrl && (code === 'ArrowUp' || code === 'ArrowDown') && !(e.target.closest && e.target.closest('input,textarea,select,[contenteditable="true"]'))) {
      e.preventDefault(); moveItem(code === 'ArrowUp' ? -1 : 1);
    }
    return;
  }
  if (ctrl && !alt && !sh && key === 's') { e.preventDefault(); save(); return; }
  const root = $('docBody'), sel = getSelection();
  if (srcMode || !root || !sel.rangeCount || !root.contains(sel.anchorNode)) return;
  const run = f => { e.preventDefault(); e.stopPropagation(); f(); };
  const el = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
  if (ctrl && !alt) {
    if (!sh) {
      const cmd = {l: 'justifyLeft', e: 'justifyCenter', r: 'justifyRight', j: 'justifyFull', m: 'indent'}[key];
      if (cmd) return run(() => exec(cmd));
      if (key === 'k') return run(linkAction);
      if (code === 'Equal') return run(() => exec('subscript'));
      if (code === 'Space') return run(clearFormat);
    } else {
      if (key === 'm') return run(() => exec('outdent'));
      if (key === 'x') return run(() => exec('strikeThrough'));
      if (key === 'l' || code === 'Digit8') return run(() => exec('insertUnorderedList'));
      if (code === 'Digit7') return run(() => exec('insertOrderedList'));
      if (code === 'Equal') return run(() => exec('superscript'));
      if (code === 'Period') return run(() => bumpSize(2));
      if (code === 'Comma') return run(() => bumpSize(-2));
    }
  }
  if (ctrl && alt && !sh) {
    const lv = {Digit1: 'h2', Digit2: 'h3', Digit3: 'h4', Digit0: 'p'}[code];
    if (lv) return run(() => exec('formatBlock', '<' + lv + '>'));
  }
  if (alt && sh && !ctrl) {
    if (code === 'ArrowUp' || code === 'ArrowDown') return run(() => moveBlock(code === 'ArrowUp' ? -1 : 1));
    if (code === 'ArrowLeft' || code === 'ArrowRight') return run(() => shiftHeading(code === 'ArrowLeft' ? -1 : 1));
  }
  if (key === 'tab' && !ctrl && !alt) {
    const li = el && el.closest('li'), cell = el && el.closest('td,th');
    if (li) return run(() => exec(sh ? 'outdent' : 'indent'));
    if (cell) return run(() => tableTab(cell, sh));
  }
}, true);


// the small ⋮ button that opens the tools of a table or a picture
function dotsButton(label) {
  const d = document.createElement('button'); d.type = 'button'; d.className = 'dots3'; d.textContent = '⋮';
  d.title = label; d.setAttribute('aria-label', label); d.setAttribute('aria-expanded', 'false');
  d.addEventListener('mousedown', e => e.preventDefault());
  return d;
}
const dotsAt = (d, r) => { d.style.left = Math.max(4, Math.min(r.right - 14, innerWidth - 32)) + 'px'; d.style.top = Math.max(70, r.top - 14) + 'px'; };

// ---------- table tools (like Word): borders, shading, size, rows, columns, merge ----------
const TB = {sel: [], bar: null, table: null, cell: null, anchor: null};
// every cell's real position, taking merged cells into account
function tbGrid(t) {
  const g = [];
  [...t.rows].forEach((tr, r) => {
    g[r] = g[r] || []; let c = 0;
    [...tr.cells].forEach(td => {
      while (g[r][c]) c++;
      for (let i = 0; i < td.rowSpan && r + i < t.rows.length; i++) { g[r + i] = g[r + i] || []; for (let j = 0; j < td.colSpan; j++) g[r + i][c + j] = td; }
      c += td.colSpan;
    });
  });
  return g;
}
const tbCols = g => Math.max(...g.map(r => r.length));
// the rectangle (rows r1..r2, columns c1..c2) covering these cells, grown until no merged cell sticks out
function tbRect(g, cells) {
  const set = new Set(cells); let b, grew = true;
  while (grew) {
    grew = false; b = {r1: 1e9, c1: 1e9, r2: -1, c2: -1};
    g.forEach((row, r) => row.forEach((td, c) => { if (set.has(td)) { b.r1 = Math.min(b.r1, r); b.r2 = Math.max(b.r2, r); b.c1 = Math.min(b.c1, c); b.c2 = Math.max(b.c2, c); } }));
    for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) { const td = g[r][c]; if (td && !set.has(td)) { set.add(td); grew = true; } }
  }
  return b;
}
const tbNewCell = like => { const n = document.createElement(like && like.tagName === 'TH' ? 'th' : 'td'); if (like && like.getAttribute('style')) { n.setAttribute('style', like.getAttribute('style')); n.style.width = n.style.height = ''; } n.innerHTML = '<br>'; return n; };
// puts a cell into row r in front of whatever starts at column c or later
function tbPlace(t, g, r, c, cell) {
  const tr = t.rows[r];
  const next = [...tr.cells].find(x => g[r].indexOf(x) >= c);
  tr.insertBefore(cell, next || null);
}
// one <col> per column, with the present widths, so that columns can be sized
function tbColgroup(t) {
  const g = tbGrid(t), n = tbCols(g);
  let cg = t.querySelector(':scope > colgroup');
  if (cg && cg.children.length === n) return [...cg.children];
  const k = t.getBoundingClientRect().width / (t.offsetWidth || 1) || 1;
  const widths = Array.from({length: n}, (_, c) => {
    for (const row of g) { const td = row[c]; if (td && td.colSpan === 1) return td.getBoundingClientRect().width / k; }
    return t.offsetWidth / n;
  });
  cg?.remove(); cg = document.createElement('colgroup');
  widths.forEach(w => { const col = document.createElement('col'); col.style.width = Math.round(w) + 'px'; cg.appendChild(col); });
  t.prepend(cg);
  return [...cg.children];
}
function tbFixWidth(t) {
  const sum = [...t.querySelectorAll(':scope > colgroup > col')].reduce((a, c) => a + (parseFloat(c.style.width) || 0), 0);
  if (sum) { t.style.tableLayout = 'fixed'; t.style.width = Math.round(sum) + 'px'; t.style.maxWidth = 'none'; }
}
function tbInsertRow(t, after) {
  const g = tbGrid(t), b = tbRect(g, tbTargets()), at = after ? b.r2 + 1 : b.r1, ref = after ? b.r2 : b.r1;
  const tr = document.createElement('tr'), seen = new Set();
  for (let c = 0; c < tbCols(g); c++) {
    const over = at > 0 && at < g.length && g[at][c] && g[at - 1][c] === g[at][c];
    if (over) { if (!seen.has(g[at][c])) { seen.add(g[at][c]); g[at][c].rowSpan++; } }
    else tr.appendChild(tbNewCell(g[ref][c] && g[ref][c].tagName === 'TD' ? g[ref][c] : null));
  }
  if (at >= t.rows.length) t.rows[t.rows.length - 1].after(tr); else t.rows[at].before(tr);
}
function tbInsertCol(t, after) {
  const g = tbGrid(t), b = tbRect(g, tbTargets()), at = after ? b.c2 + 1 : b.c1, ref = after ? b.c2 : b.c1;
  const had = t.querySelector(':scope > colgroup'), cols = had ? tbColgroup(t) : null, seen = new Set();
  g.forEach((row, r) => {
    if (at > 0 && row[at] && row[at - 1] === row[at]) { if (!seen.has(row[at])) { seen.add(row[at]); row[at].colSpan++; } return; }
    tbPlace(t, g, r, at, tbNewCell(row[ref]));
  });
  if (cols) { const col = cols[ref].cloneNode(); if (cols[at]) cols[at].before(col); else had.appendChild(col); tbFixWidth(t); }
}
function tbDeleteRows(t) {
  const g = tbGrid(t), b = tbRect(g, tbTargets()), rows = [...t.rows];
  if (b.r2 - b.r1 + 1 >= rows.length) return tbDelete(t);
  new Set(g.flat()).forEach(td => {
    const inRows = g.map((row, r) => row.includes(td) ? r : -1).filter(r => r >= 0);
    const gone = inRows.filter(r => r >= b.r1 && r <= b.r2).length;
    if (!gone || gone === inRows.length) return;
    const startsHere = inRows[0] >= b.r1, col = g[inRows[0]].indexOf(td);
    td.rowSpan = inRows.length - gone;
    if (startsHere) tbPlace(t, g, b.r2 + 1, col, td);
  });
  for (let r = b.r2; r >= b.r1; r--) rows[r].remove();
}
function tbDeleteCols(t) {
  const g = tbGrid(t), b = tbRect(g, tbTargets()), n = tbCols(g);
  if (b.c2 - b.c1 + 1 >= n) return tbDelete(t);
  const cols = t.querySelector(':scope > colgroup') ? tbColgroup(t) : null;
  new Set(g.flat()).forEach(td => {
    const row = g.find(x => x.includes(td));
    const span = row.filter(x => x === td).length, gone = row.filter((x, c) => x === td && c >= b.c1 && c <= b.c2).length;
    if (gone === span) td.remove(); else if (gone) td.colSpan = span - gone;
  });
  if (cols) { for (let c = b.c2; c >= b.c1; c--) cols[c].remove(); tbFixWidth(t); }
}
function tbDelete(t) {
  const w = t.parentElement.classList.contains('tw') ? t.parentElement : t;
  const p = document.createElement('p'); p.innerHTML = '<br>'; w.replaceWith(p); setCaret(p);
}
function tbMerge(t) {
  const g = tbGrid(t), b = tbRect(g, tbTargets()), first = g[b.r1][b.c1], cells = new Set();
  for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) if (g[r][c]) cells.add(g[r][c]);
  if (cells.size < 2) { toast('Drag across two or more cells first, then press Merge.'); return; }
  const filled = x => x.textContent.trim() || x.querySelector('img,math');
  if (!filled(first)) first.innerHTML = '';
  cells.forEach(x => { if (x === first) return; if (filled(x)) { if (first.childNodes.length) first.appendChild(document.createElement('br')); first.append(...x.childNodes); } x.remove(); });
  if (!first.childNodes.length) first.innerHTML = '<br>';
  first.colSpan = b.c2 - b.c1 + 1; first.rowSpan = b.r2 - b.r1 + 1;
  tbMark([first]);
}
function tbSplit(t) {
  const list = tbTargets().filter(x => x.colSpan > 1 || x.rowSpan > 1);
  if (!list.length) { toast('Only a merged cell can be split.'); return; }
  list.forEach(td => {
    const g = tbGrid(t), b = tbRect(g, [td]);
    td.colSpan = 1; td.rowSpan = 1;
    for (let r = b.r1; r <= b.r2; r++) for (let c = b.c2; c >= b.c1; c--) if (r !== b.r1 || c !== b.c1) tbPlace(t, tbGrid(t), r, c, tbNewCell(td));
  });
}
// ----- borders -----
const tbStyle = () => ({s: TB.bar.querySelector('[data-t=bstyle]').value, w: TB.bar.querySelector('[data-t=bwidth]').value + 'px', c: TB.bar.querySelector('[data-t=bcolor]').value});
const SIDES = {Top: [-1, 0, 'Bottom'], Bottom: [1, 0, 'Top'], Left: [0, -1, 'Right'], Right: [0, 1, 'Left']};
function tbEdge(td, side, show) {
  const v = tbStyle();
  td.style['border' + side + 'Style'] = show ? v.s : 'hidden';
  td.style['border' + side + 'Width'] = show ? v.w : '';
  td.style['border' + side + 'Color'] = show ? v.c : '';
}
// kind: all | none | outer | inner | top | bottom | left | right
function tbBorders(t, kind) {
  const g = tbGrid(t), b = tbRect(g, TB.sel.length ? TB.sel : (['all', 'none', 'outer', 'inner'].includes(kind) ? [...t.querySelectorAll('td,th')] : [TB.cell]));
  for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) {
    const td = g[r][c]; if (!td) continue;
    const outer = {Top: r === b.r1, Bottom: r === b.r2, Left: c === b.c1, Right: c === b.c2};
    for (const [side, [dr, dc, opp]] of Object.entries(SIDES)) {
      const nb = g[r + dr] && g[r + dr][c + dc];
      if (nb === td) continue;
      const o = outer[side];
      let show = null;
      if (kind === 'all') show = true; else if (kind === 'none') show = false;
      else if (kind === 'outer') { if (o) show = true; } else if (kind === 'inner') { if (!o) show = true; }
      else if (o && side.toLowerCase() === kind) show = td.style['border' + side + 'Style'] === 'hidden';
      if (show === null) continue;
      tbEdge(td, side, show); if (nb) tbEdge(nb, opp, show);
    }
  }
}
// ----- size -----
function tbSize(t, what, step) {
  if (what === 'w') {
    const g = tbGrid(t), b = tbRect(g, tbTargets()), cols = tbColgroup(t);
    for (let c = b.c1; c <= b.c2; c++) cols[c].style.width = Math.max(30, parseFloat(cols[c].style.width) + step) + 'px';
    tbFixWidth(t);
  } else {
    new Set(tbTargets().map(x => x.parentElement)).forEach(tr => { tr.style.height = Math.max(20, (parseFloat(tr.style.height) || tr.offsetHeight) + step) + 'px'; });
  }
}
function tbAction(a, val) {
  const t = TB.table, cell = TB.cell; if (!t || !t.isConnected) return;
  commit();
  const targets = tbTargets();
  if (a === 'rowa' || a === 'rowb') tbInsertRow(t, a === 'rowb');
  else if (a === 'cola' || a === 'colb') tbInsertCol(t, a === 'colb');
  else if (a === 'delrow') tbDeleteRows(t);
  else if (a === 'delcol') tbDeleteCols(t);
  else if (a === 'deltbl') tbDelete(t);
  else if (a === 'merge') tbMerge(t);
  else if (a === 'split') tbSplit(t);
  else if (a === 'border') tbBorders(t, val);
  else if (a === 'fill') targets.forEach(x => { x.style.backgroundColor = val || ''; });
  else if (a === 'fillall') t.querySelectorAll('td,th').forEach(x => { x.style.backgroundColor = val || ''; });
  else if (a === 'wider' || a === 'narrower') tbSize(t, 'w', a === 'wider' ? 15 : -15);
  else if (a === 'taller' || a === 'shorter') tbSize(t, 'h', a === 'taller' ? 8 : -8);
  else if (a === 'even') { const cols = tbColgroup(t), w = cols.reduce((s, c) => s + parseFloat(c.style.width), 0) / cols.length; cols.forEach(c => { c.style.width = Math.round(w) + 'px'; }); tbFixWidth(t); }
  else if (a === 'auto') { t.querySelector(':scope > colgroup')?.remove(); t.style.width = t.style.tableLayout = t.style.maxWidth = ''; t.querySelectorAll('tr,td,th').forEach(x => { x.style.width = x.style.height = ''; }); }
  else if (a === 'pad') t.querySelectorAll('td,th').forEach(x => { x.style.padding = val; });
  else if (a === 'valign') targets.forEach(x => { x.style.verticalAlign = val; });
  else if (a === 'talign') targets.forEach(x => { x.style.textAlign = val; });
  else if (a === 'place') { t.style.marginLeft = val === 'left' ? '0' : 'auto'; t.style.marginRight = val === 'right' ? '0' : 'auto'; }
  commit();
  if (!t.isConnected) tbClose(); else if (!cell.isConnected) { TB.cell = t.querySelector('td,th'); tbMark([]); }
}
// ----- selection of cells -----
const tbTargets = () => TB.sel.length ? TB.sel : [TB.cell];
function tbMark(cells) {
  document.querySelectorAll('.tb-sel').forEach(x => { x.classList.remove('tb-sel'); if (!x.getAttribute('class')) x.removeAttribute('class'); });
  TB.sel = cells; cells.forEach(x => x.classList.add('tb-sel'));
  if (cells.length) TB.cell = cells[0];
}
// ----- the panel -----
function tbClose() { TB.bar?.remove(); TB.dots?.remove(); TB.bar = TB.dots = null; TB.table = TB.cell = null; tbMark([]); }
function tbOpen(cell) {
  TB.cell = cell; TB.table = cell.closest('table');
  if (TB.bar) return;
  const b = (a, label, title, v) => `<button type="button" data-t="${a}"${v !== undefined ? ` data-v="${v}"` : ''} title="${title || label}">${label}</button>`;
  const row = (name, html) => `<div class="tbr"><span>${name}</span>${html}</div>`;
  const bar = TB.bar = document.createElement('div');
  bar.className = 'tbbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Table tools');
  bar.innerHTML = `<div class="tbhead"><b>Table tools</b>${b('close', '✕', 'Close')}</div><div class="tbbody">` +
    row('Insert', b('rowa', 'Row above') + b('rowb', 'Row below') + b('cola', 'Column left') + b('colb', 'Column right')) +
    row('Delete', b('delrow', 'Row') + b('delcol', 'Column') + b('deltbl', 'Table')) +
    row('Cells', b('merge', 'Merge', 'Merge the selected cells') + b('split', 'Split', 'Split a merged cell')) +
    row('Size', b('narrower', 'Column −', 'Narrower column') + b('wider', 'Column +', 'Wider column') + b('shorter', 'Row −', 'Shorter row') + b('taller', 'Row +', 'Taller row') + b('even', 'Equal columns') + b('auto', 'Auto fit')) +
    row('Spacing', b('pad', 'Tight', '', '1px 4px') + b('pad', 'Normal', '', '5px 9px') + b('pad', 'Roomy', '', '12px 16px')) +
    row('Borders', b('border', 'All', '', 'all') + b('border', 'None', 'Hide borders', 'none') + b('border', 'Outside', '', 'outer') + b('border', 'Inside', '', 'inner') + b('border', 'Top', 'Show or hide', 'top') + b('border', 'Bottom', 'Show or hide', 'bottom') + b('border', 'Left', 'Show or hide', 'left') + b('border', 'Right', 'Show or hide', 'right')) +
    row('Line', '<select data-t="bstyle" aria-label="Border style"><option value="solid">Solid</option><option value="dashed">Dashed</option><option value="dotted">Dotted</option><option value="double">Double</option></select><select data-t="bwidth" aria-label="Border width"><option>1</option><option>2</option><option>3</option><option>4</option><option>6</option></select><input type="color" data-t="bcolor" value="#555555" aria-label="Border colour">') +
    row('Cell fill', '<input type="color" data-t="fill" value="#fff2a8" aria-label="Fill colour for selected cells">' + b('fill', 'No fill', '', '')) +
    row('Table fill', '<input type="color" data-t="fillall" value="#e8f1ff" aria-label="Fill colour for the whole table">' + b('fillall', 'No fill', '', '')) +
    row('Text', b('talign', 'Left', '', 'left') + b('talign', 'Centre', '', 'center') + b('talign', 'Right', '', 'right') + b('valign', 'Top', '', 'top') + b('valign', 'Middle', '', 'middle') + b('valign', 'Bottom', '', 'bottom')) +
    row('Table', b('place', 'Left', '', 'left') + b('place', 'Centre', '', 'center') + b('place', 'Right', '', 'right')) + '</div>';
  bar.addEventListener('mousedown', e => { if (!e.target.closest('select,input')) e.preventDefault(); });
  bar.addEventListener('click', e => {
    e.stopPropagation();
    const x = e.target.closest('button[data-t]'); if (!x) return;
    if (x.dataset.t === 'close') return tbClose();
    tbAction(x.dataset.t, x.dataset.v);
  });
  bar.addEventListener('change', e => { const k = e.target.dataset.t; if (k === 'fill' || k === 'fillall') tbAction(k, e.target.value); });
  // the panel can be moved by its title, if it covers the table
  bar.querySelector('.tbhead').addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    const h = e.currentTarget, r = bar.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    h.setPointerCapture(e.pointerId);
    h.onpointermove = ev => Object.assign(bar.style, {left: Math.max(0, Math.min(innerWidth - 80, ev.clientX - dx)) + 'px', top: Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px', right: 'auto', bottom: 'auto'});
    h.onpointerup = h.onpointercancel = () => { h.onpointermove = null; };
  });
  bar.hidden = true;
  const dots = TB.dots = dotsButton('Table tools');
  dots.addEventListener('click', e => { e.stopPropagation(); bar.hidden = !bar.hidden; dots.setAttribute('aria-expanded', String(!bar.hidden)); });
  document.body.append(bar, dots);
  const follow = () => {   // keeps the ⋮ at the top right corner of the table
    if (TB.dots !== dots) return;
    if (!editing || !TB.table?.isConnected) { tbClose(); return; }
    const box = TB.table.closest('.tw') || TB.table, a = TB.table.getBoundingClientRect(), b = box.getBoundingClientRect();
    dotsAt(dots, {top: a.top, right: Math.min(a.right, b.right)});
    requestAnimationFrame(follow);
  };
  follow();
}
// which column or row border is under the mouse (within 5px)
function tbHit(e) {
  const cell = e.target.closest?.('.editing .doc td, .editing .doc th'); if (!cell || srcMode) return null;
  const r = cell.getBoundingClientRect(), t = cell.closest('table'), g = tbGrid(t);
  const r0 = g.findIndex(x => x.includes(cell)), c0 = g[r0].indexOf(cell);
  if (r.right - e.clientX < 6) return {t, cell, axis: 'col', i: c0 + cell.colSpan - 1};
  if (e.clientX - r.left < 6 && c0 > 0) return {t, cell, axis: 'col', i: c0 - 1};
  if (r.bottom - e.clientY < 6) return {t, cell, axis: 'row', i: r0 + cell.rowSpan - 1};
  if (e.clientY - r.top < 6 && r0 > 0) return {t, cell, axis: 'row', i: r0 - 1};
  return null;
}
document.addEventListener('pointermove', e => {
  const d = $('docBody'); if (!editing || !d || e.buttons) return;
  const h = tbHit(e); d.style.cursor = h ? (h.axis === 'col' ? 'col-resize' : 'row-resize') : '';
});
document.addEventListener('pointerdown', e => {
  if (!editing || srcMode || e.button !== 0) return;
  if (e.target.closest?.('.tbbar,.dots3')) return;
  const cell = e.target.closest?.('.editing .doc td, .editing .doc th');
  if (!cell) { if (!e.target.closest?.('.tools,.palpop,.fmtpop,.dlg')) tbClose(); return; }
  if (e.target.closest('img')) return;
  const hit = tbHit(e);
  if (hit) {   // drag a border to stretch or squeeze a column or row
    e.preventDefault(); commit();
    const t = hit.t, col = hit.axis === 'col' && tbColgroup(t)[hit.i], tr = !col && t.rows[hit.i];
    const k = t.getBoundingClientRect().width / (t.offsetWidth || 1) || 1;
    const start = col ? e.clientX : e.clientY, size = col ? parseFloat(col.style.width) : tr.offsetHeight;
    const mv = ev => {
      const v = Math.max(col ? 30 : 20, size + ((col ? ev.clientX : ev.clientY) - start) / k) + 'px';
      if (col) { col.style.width = v; tbFixWidth(t); } else tr.style.height = v;
    };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); commit(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    return;
  }
  const t = cell.closest('table');
  if (e.shiftKey && TB.table === t && TB.anchor?.isConnected) { e.preventDefault(); tbSelectTo(t, TB.anchor, cell); return; }
  tbMark([]); tbOpen(cell); TB.anchor = cell;
  TB.bar.hidden = true; TB.dots.setAttribute('aria-expanded', 'false');
  if (e.pointerType !== 'mouse') return;
  let multi = false;   // dragging over other cells selects a block of cells
  const mv = ev => {
    const o = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('td,th');
    if (!o || o.closest('table') !== t || (o === cell && !multi)) return;
    multi = true; getSelection().removeAllRanges(); ev.preventDefault(); tbSelectTo(t, cell, o);
  };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (multi) setCaret(cell); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}, true);
function tbSelectTo(t, a, b) {
  const g = tbGrid(t), r = tbRect(g, [a, b]), cells = new Set();
  for (let i = r.r1; i <= r.r2; i++) for (let j = r.c1; j <= r.c2; j++) if (g[i][j]) cells.add(g[i][j]);
  tbMark([...cells]); TB.cell = cells.has(b) ? b : a;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') tbClose(); });
window.addEventListener('hashchange', () => tbClose());
document.addEventListener('click', e => { if (e.target.closest?.('[data-act=save],[data-act=cancel],[data-act=src],[data-act=reset]')) tbClose(); }, true);

// ---------- drag a picture with the mouse (or a finger) to any place in the text ----------
function caretAt(x, y) {
  if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); if (!p) return null; const r = document.createRange(); r.setStart(p.offsetNode, p.offset); r.collapse(true); return r; }
  return document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
}
let picDragged = false;
document.addEventListener('dragstart', e => { if (editing && e.target.closest?.('.editing .doc img')) e.preventDefault(); }, true);
document.addEventListener('pointerdown', e => {
  const img = e.target.closest?.('.editing .doc img');
  if (!img || srcMode || e.button !== 0) return;
  e.preventDefault();
  const root = $('docBody'), sx = e.clientX, sy = e.clientY;
  let ghost = null, mark = null, range = null, x = sx, y = sy, raf = 0;
  const update = () => {
    Object.assign(ghost.style, {left: x + 12 + 'px', top: y + 12 + 'px'});
    const r = caretAt(x, y);
    range = r && root.contains(r.startContainer) ? r : null;
    if (range) {
      const n = range.startContainer, el = n.nodeType === 1 ? n : n.parentElement, locked = el.closest('.eqi,math,.igraph');
      if (locked && root.contains(locked)) { range.setStartBefore(locked); range.collapse(true); }
      let box = range.getClientRects()[0];
      if (!box) { const at = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement; const q = at.getBoundingClientRect(); box = {left: q.left, top: q.top, height: 20}; }
      Object.assign(mark.style, {display: 'block', left: box.left + 'px', top: box.top + 'px', height: (box.height || 20) + 'px'});
    } else mark.style.display = 'none';
  };
  const scroll = () => { const d = y < 130 ? -12 : y > innerHeight - 70 ? 12 : 0; if (d) { scrollBy(0, d); update(); } raf = requestAnimationFrame(scroll); };
  const mv = ev => {
    x = ev.clientX; y = ev.clientY;
    if (!ghost) {
      if (Math.hypot(x - sx, y - sy) < 6) return;
      closePop(); tbClose(); commit();
      ghost = img.cloneNode(); ghost.removeAttribute('data-align'); ghost.className = 'picghost'; ghost.style.width = Math.min(160, img.offsetWidth) + 'px';
      mark = document.createElement('div'); mark.className = 'picmark';
      document.body.append(ghost, mark); raf = requestAnimationFrame(scroll);
    }
    update();
  };
  const up = ev => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    if (!ghost) return;
    cancelAnimationFrame(raf); ghost.remove(); mark.remove();
    picDragged = true; setTimeout(() => { picDragged = false; }, 60);
    if (!range || ev.type === 'pointercancel') return;
    const old = img.parentElement;
    if (range.startContainer === old && old.childNodes.length === 1) return;
    range.insertNode(img);
    if (img.parentElement === root || img.parentElement.matches('table,tbody,tr,ul,ol')) { const p = document.createElement('p'); img.before(p); p.appendChild(img); }
    // remove the empty line the picture leaves behind
    if (old !== root && old !== img.parentElement && old.matches('p,div:not(.tw)') && !old.textContent.trim() && !old.querySelector('img,math,table,.igraph,hr,video')) old.remove();
    commit();
  };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}, true);
// letting go after a drag must not also count as a click
document.addEventListener('click', e => { if (picDragged) { e.preventDefault(); e.stopPropagation(); } }, true);
{
  const st = document.createElement('style');
  st.textContent = `
.editing .doc img{touch-action:none;-webkit-user-drag:none;user-select:none}
.picghost{position:fixed;z-index:95;opacity:.65;pointer-events:none;box-shadow:0 8px 22px rgba(0,0,0,.35)}
.picmark{position:fixed;z-index:95;width:3px;background:#1f6feb;pointer-events:none}
.doc .tw{overflow-x:auto}
.editing .doc td.tb-sel,.editing .doc th.tb-sel{box-shadow:inset 0 0 0 100vmax rgba(31,111,235,.25)}
.editing .doc table td,.editing .doc table th{outline:1px dashed rgba(120,130,150,.35);outline-offset:-1px}
.dots3{position:fixed;z-index:62;width:28px;height:28px;min-height:0;padding:0;border:1px solid #1f6feb;border-radius:50%;background:#fff;color:#1f6feb;font-size:18px;font-weight:700;line-height:1;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.tbbar[hidden]{display:none}
.tbbar{position:fixed;z-index:58;right:10px;bottom:10px;width:310px;max-width:calc(100vw - 20px);max-height:65vh;display:flex;flex-direction:column;background:#fff;color:#1c2633;border:1px solid #cdd6e2;border-radius:12px;box-shadow:0 10px 28px rgba(0,0,0,.28);font-size:12px}
.tbhead{display:flex;justify-content:space-between;align-items:center;padding:6px 10px;cursor:move;touch-action:none;border-bottom:1px solid #e3e8f0}
.tbbody{overflow:auto;padding:4px 10px 8px}
.tbr{display:flex;flex-wrap:wrap;gap:3px;align-items:center;padding:3px 0}
.tbr>span{width:100%;font-weight:700}
.tbbar button,.tbbar select{min-height:26px;padding:2px 7px;border:1px solid #cdd6e2;border-radius:6px;background:#f6f8fb;color:#1c2633;font-size:12px;cursor:pointer}
.tbbar button:hover{background:#dceafe}
.tbbar input[type=color]{width:34px;height:26px;padding:0;border:1px solid #cdd6e2;background:none;cursor:pointer}
`;
  document.head.appendChild(st);
}

/* ==========================================================================
   11. COURSE STRUCTURE: add / delete / move / restore
   Delete = hide from the website (can be restored later).
   ========================================================================== */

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
// Where an item lives: the sibling list, its order key and which siblings take part in ordering
function ctxOf(id) {
  const it = findItem(id); if (!it) return null;
  if (/^c\d+$/.test(id)) return {it, items: DATA.chapters, key: 'courses', keep: isNumberedCourse};
  const c = DATA.chapters[it.ci];
  if (it.isSub) return {it, items: kidsAll(c, c.sections.find(x => x.id === it.parentId)), key: it.parentId, keep: () => true};
  return {it, items: c.sections, key: c.id, keep: () => true};
}

function afterAdd(newId, message) {
  syncOverrides(); applyAdded();
  toast(message, 5000);
  location.hash = newId;
  setTimeout(() => { if (curId() === newId) startEdit(); }, 80);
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
  const numbered = shownCourses().filter(isNumberedCourse);
  const r = await askAdd('New course', numbered.map(x => textOf(chTitle(x))), 'Empty = alphabetical place');
  if (!r || !clean(r.text)) return;
  const text = clean(r.text).slice(0, 120);
  const pos = r.pos || numbered.filter(x => plainTitle(x).localeCompare(text, undefined, {sensitivity: 'base'}) < 0).length + 1;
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
  if (!await confirmYes('Put all courses in A–Z order? Course and section numbers will change to match. Type YES to confirm.')) return;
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
    syncOverrides(); refresh(); toast('Moved. Numbers updated.');
  } catch (err) { toast('Could not move: ' + (err.message || err), 6000); }
}

async function deleteItem() {
  const id = curId(), it = backend === 'github' && findItem(id);
  if (!it) return;
  const kind = it.isSub ? 'subsection' : /^c\d+$/.test(id) ? 'course' : 'section';
  if (!await confirmYes('Delete this ' + kind + '? It is hidden from the website and can be restored later. Type YES to confirm.')) return;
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
    syncOverrides(); refresh(); toast('Restored.');
  } catch (err) { toast('Could not restore: ' + (err.message || err), 6000); }
}

function restoreDialog(scope) {
  const rows = deletedIds()
    .filter(id => scope === 'courses' ? /^c\d+$/.test(id) : id.startsWith('c' + scope + '-s'))
    .map(id => ({id, label: labelOf(id)})).filter(r => r.label);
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


/* ==========================================================================
   12. EQUATIONS
   Type LaTeX, saved as real MathML (needs temml.min.js).
   ========================================================================== */

// MathType-style symbol and template library: [category, [[button label, LaTeX], ...]]
const EQ_GROUPS = [
  ['Basic', [
    ['+', '+'], ['−', '-'], ['×', '\\times'], ['÷', '\\div'], ['=', '='], ['≠', '\\ne'], ['±', '\\pm'], ['∓', '\\mp'],
    ['·', '\\cdot'], ['∘', '\\circ'], ['%', '\\%'], ['∞', '\\infty'], ['!', '!'], ['∝', '\\propto'],
    ['∴', '\\therefore'], ['∵', '\\because'], ['…', '\\ldots'], ['⋯', '\\cdots'], ['′', '\\prime']
  ]],
  ['Greek', [
    ['α', '\\alpha'], ['β', '\\beta'], ['γ', '\\gamma'], ['δ', '\\delta'], ['ε', '\\varepsilon'], ['ζ', '\\zeta'],
    ['η', '\\eta'], ['θ', '\\theta'], ['ι', '\\iota'], ['κ', '\\kappa'], ['λ', '\\lambda'], ['μ', '\\mu'],
    ['ν', '\\nu'], ['ξ', '\\xi'], ['ο', 'o'], ['π', '\\pi'], ['ρ', '\\rho'], ['σ', '\\sigma'],
    ['τ', '\\tau'], ['υ', '\\upsilon'], ['φ', '\\varphi'], ['χ', '\\chi'], ['ψ', '\\psi'], ['ω', '\\omega'],
    ['Γ', '\\Gamma'], ['Δ', '\\Delta'], ['Θ', '\\Theta'], ['Λ', '\\Lambda'], ['Ξ', '\\Xi'], ['Π', '\\Pi'],
    ['Σ', '\\Sigma'], ['Υ', '\\Upsilon'], ['Φ', '\\Phi'], ['Ψ', '\\Psi'], ['Ω', '\\Omega']
  ]],
  ['Relations', [
    ['<', '<'], ['>', '>'], ['≤', '\\leq'], ['≥', '\\geq'], ['≪', '\\ll'], ['≫', '\\gg'], ['≈', '\\approx'],
    ['≃', '\\simeq'], ['≅', '\\cong'], ['≡', '\\equiv'], ['∼', '\\sim'], ['≍', '\\asymp'], ['∝', '\\propto'],
    ['⊥', '\\perp'], ['∥', '\\parallel'], ['∣', '\\mid'], ['∤', '\\nmid'], ['≺', '\\prec'], ['≻', '\\succ'],
    ['≼', '\\preceq'], ['≽', '\\succeq'], ['≔', '\\coloneqq']
  ]],
  ['Sets and Logic', [
    ['∈', '\\in'], ['∉', '\\notin'], ['∋', '\\ni'], ['⊂', '\\subset'], ['⊃', '\\supset'],
    ['⊆', '\\subseteq'], ['⊇', '\\supseteq'], ['⊄', '\\not\\subset'], ['∪', '\\cup'], ['∩', '\\cap'], ['∖', '\\setminus'],
    ['∅', '\\emptyset'], ['∀', '\\forall'], ['∃', '\\exists'], ['∄', '\\nexists'],
    ['¬', '\\neg'], ['∧', '\\land'], ['∨', '\\lor'], ['⇒', '\\Rightarrow'], ['⇔', '\\Leftrightarrow'],
    ['⊕', '\\oplus'], ['⊗', '\\otimes'], ['⊙', '\\odot'], ['△', '\\triangle']
  ]],
  ['Arrows', [
    ['→', '\\rightarrow'], ['←', '\\leftarrow'], ['↔', '\\leftrightarrow'], ['↑', '\\uparrow'], ['↓', '\\downarrow'], ['↕', '\\updownarrow'],
    ['⇒', '\\Rightarrow'], ['⇐', '\\Leftarrow'], ['⇔', '\\Leftrightarrow'], ['↦', '\\mapsto'],
    ['⟶', '\\longrightarrow'], ['⟵', '\\longleftarrow'], ['⟷', '\\longleftrightarrow'],
    ['⟹', '\\Longrightarrow'], ['⟺', '\\Longleftrightarrow'],
    ['↗', '\\nearrow'], ['↘', '\\searrow'], ['↙', '\\swarrow'], ['↖', '\\nwarrow']
  ]],
  ['Fractions and Roots', [
    ['a/b', '\\frac{a}{b}'], ['dfrac', '\\dfrac{a}{b}'], ['tfrac', '\\tfrac{a}{b}'],
    ['√x', '\\sqrt{x}'], ['ⁿ√x', '\\sqrt[n]{x}'], ['Mixed', 'a+\\frac{b}{c}'],
    ['Complex fraction', '\\frac{\\frac{a}{b}}{\\frac{c}{d}}'],
    ['Partial fraction', '\\frac{A}{x-a}+\\frac{B}{x-b}'],
    ['Rational', '\\frac{P(x)}{Q(x)}'],
    ['Absolute', '\\left|x\\right|'], ['Norm', '\\left\\|x\\right\\|'],
    ['Floor', '\\lfloor x\\rfloor'], ['Ceiling', '\\lceil x\\rceil']
  ]],
  ['Scripts', [
    ['x²', 'x^{2}'], ['xⁿ', 'x^{n}'], ['x₁', 'x_{1}'], ['xᵢ', 'x_{i}'], ['xᵢ²', 'x_{i}^{2}'],
    ['x_i^n', 'x_{i}^{n}'], ['a^b_c', 'a_{c}^{b}'], ['e^x', 'e^{x}'], ['10ⁿ', '10^{n}'],
    ['a_{n+1}', 'a_{n+1}'], ['x_{ij}', 'x_{ij}'], ['x^{(n)}', 'x^{(n)}']
  ]],
  ['Brackets', [
    ['( )', '\\left(x\\right)'], ['[ ]', '\\left[x\\right]'], ['{ }', '\\left\\{x\\right\\}'],
    ['| |', '\\left|x\\right|'], ['‖ ‖', '\\left\\|x\\right\\|'],
    ['⟨ ⟩', '\\left\\langle x,y\\right\\rangle'], ['⌊ ⌋', '\\left\\lfloor x\\right\\rfloor'], ['⌈ ⌉', '\\left\\lceil x\\right\\rceil'],
    ['Big parentheses', '\\Bigl( x \\Bigr)'],
    ['Cases bracket', '\\begin{cases}a,&x>0\\\\b,&x\\leq0\\end{cases}']
  ]],
  ['Accents', [
    ['x̄', '\\overline{x}'], ['x̂', '\\hat{x}'], ['x̃', '\\tilde{x}'], ['x⃗', '\\vec{x}'],
    ['ẋ', '\\dot{x}'], ['ẍ', '\\ddot{x}'], ['x⃛', '\\dddot{x}'], ['x̆', '\\breve{x}'], ['x̌', '\\check{x}'],
    ['AB̅', '\\overline{AB}'], ['AB̂', '\\widehat{AB}'], ['AB̃', '\\widetilde{AB}'],
    ['Underbar', '\\underline{x}'], ['Overbrace', '\\overbrace{a+b}^{n}'], ['Underbrace', '\\underbrace{a+b}_{n}']
  ]],
  ['Sums and Products', [
    ['Σ', '\\sum_{i=1}^{n} a_i'], ['Σ∞', '\\sum_{n=1}^{\\infty} a_n'],
    ['Π', '\\prod_{i=1}^{n} a_i'], ['Coprod', '\\coprod_{i=1}^{n} a_i'],
    ['Union', '\\bigcup_{i=1}^{n} A_i'], ['Intersection', '\\bigcap_{i=1}^{n} A_i'],
    ['Big union', '\\bigcup_{i\\in I} A_i'], ['Big intersection', '\\bigcap_{i\\in I} A_i'],
    ['Limit sum', '\\lim_{n\\to\\infty}\\sum_{i=1}^{n}a_i']
  ]],
  ['Integrals', [
    ['∫', '\\int f(x)\\,dx'], ['Definite', '\\int_{a}^{b} f(x)\\,dx'],
    ['Double', '\\iint_D f(x,y)\\,dA'], ['Triple', '\\iiint_V f(x,y,z)\\,dV'],
    ['Contour', '\\oint_C f(z)\\,dz'], ['Closed double', '\\oiint_S f\\,dS'],
    ['∫∞', '\\int_{0}^{\\infty} f(x)\\,dx'], ['∫∫', '\\int_{a}^{b}\\int_{c}^{d}f(x,y)\\,dy\\,dx'],
    ['Average', '\\frac{1}{b-a}\\int_a^b f(x)\\,dx']
  ]],
  ['Limits and Calculus', [
    ['lim', '\\lim_{x\\to a}f(x)'], ['lim+', '\\lim_{x\\to a^{+}}f(x)'], ['lim−', '\\lim_{x\\to a^{-}}f(x)'], ['lim∞', '\\lim_{x\\to\\infty}f(x)'],
    ['dy/dx', '\\frac{dy}{dx}'], ['d/dx', '\\frac{d}{dx}f(x)'], ['d²y/dx²', '\\frac{d^{2}y}{dx^{2}}'],
    ['Partial', '\\frac{\\partial f}{\\partial x}'], ['Partial²', '\\frac{\\partial^{2}f}{\\partial x^{2}}'],
    ['Mixed partial', '\\frac{\\partial^{2}f}{\\partial x\\partial y}'],
    ['Gradient', '\\nabla f'], ['Divergence', '\\nabla\\cdot\\mathbf{F}'], ['Curl', '\\nabla\\times\\mathbf{F}'],
    ['Laplacian', '\\nabla^{2}f'], ['Jacobian', '\\frac{\\partial(u,v)}{\\partial(x,y)}'],
    ['Taylor', '\\sum_{n=0}^{\\infty}\\frac{f^{(n)}(a)}{n!}(x-a)^n']
  ]],
  ['Functions', [
    ['sin', '\\sin x'], ['cos', '\\cos x'], ['tan', '\\tan x'], ['cot', '\\cot x'], ['sec', '\\sec x'], ['csc', '\\csc x'],
    ['arcsin', '\\arcsin x'], ['arccos', '\\arccos x'], ['arctan', '\\arctan x'],
    ['sinh', '\\sinh x'], ['cosh', '\\cosh x'], ['tanh', '\\tanh x'],
    ['ln', '\\ln x'], ['log', '\\log x'], ['logₐ', '\\log_a x'], ['exp', '\\exp(x)'],
    ['max', '\\max_{x\\in A}f(x)'], ['min', '\\min_{x\\in A}f(x)'],
    ['sup', '\\sup_{x\\in A}f(x)'], ['inf', '\\inf_{x\\in A}f(x)'],
    ['argmax', '\\operatorname*{arg\\,max}_x f(x)'], ['argmin', '\\operatorname*{arg\\,min}_x f(x)']
  ]],
  ['Matrices', [
    ['2×2', '\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}'],
    ['3×3', '\\begin{pmatrix}a&b&c\\\\d&e&f\\\\g&h&i\\end{pmatrix}'],
    ['4×4', '\\begin{pmatrix}a&b&c&d\\\\e&f&g&h\\\\i&j&k&l\\\\m&n&o&p\\end{pmatrix}'],
    ['Matrix [ ]', '\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}'],
    ['Matrix | |', '\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}'],
    ['Matrix ‖ ‖', '\\begin{Vmatrix}a&b\\\\c&d\\end{Vmatrix}'],
    ['Determinant', '\\det(A)=\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}'],
    ['Identity', '\\begin{pmatrix}1&0\\\\0&1\\end{pmatrix}'],
    ['Zero matrix', '\\begin{pmatrix}0&0\\\\0&0\\end{pmatrix}'],
    ['Row matrix', '\\begin{pmatrix}a&b&c\\end{pmatrix}'],
    ['Column matrix', '\\begin{pmatrix}a\\\\b\\\\c\\end{pmatrix}'],
    ['Augmented', '\\left[\\begin{array}{cc|c}a&b&c\\\\d&e&f\\end{array}\\right]']
  ]],
  ['Systems and Arrays', [
    ['Cases', '\\begin{cases}x,&x\\geq0\\\\-x,&x<0\\end{cases}'],
    ['Two equations', '\\begin{cases}ax+by=c\\\\dx+ey=f\\end{cases}'],
    ['Three equations', '\\begin{cases}a_1x+b_1y+c_1z=d_1\\\\a_2x+b_2y+c_2z=d_2\\\\a_3x+b_3y+c_3z=d_3\\end{cases}'],
    ['Aligned', '\\begin{aligned}a&=b+c\\\\d&=e+f\\end{aligned}'],
    ['Equation array', '\\begin{array}{rcl}a&=&b+c\\\\d&=&e+f\\end{array}'],
    ['Piecewise', 'f(x)=\\begin{cases}x^2,&x<0\\\\x+1,&x\\geq0\\end{cases}'],
    ['Binomial', '\\binom{n}{k}'],
    ['Multinomial', '\\binom{n}{k_1,k_2,\\ldots,k_r}']
  ]],
  ['Probability and Statistics', [
    ['P(A)', 'P(A)'], ['P(A|B)', 'P(A\\mid B)'], ['P(A∩B)', 'P(A\\cap B)'], ['P(A∪B)', 'P(A\\cup B)'],
    ['E(X)', '\\mathbb{E}[X]'], ['Var(X)', '\\operatorname{Var}(X)'], ['Cov', '\\operatorname{Cov}(X,Y)'],
    ['μ', '\\mu'], ['σ', '\\sigma'], ['σ²', '\\sigma^{2}'], ['N(μ,σ²)', 'X\\sim N(\\mu,\\sigma^{2})'],
    ['x̄', '\\overline{x}'], ['s²', 's^{2}'], ['Correlation', '\\rho_{XY}'],
    ['Normal density', '\\frac{1}{\\sqrt{2\\pi\\sigma^2}}e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}']
  ]],
  ['Number Sets', [
    ['ℕ', '\\mathbb{N}'], ['ℤ', '\\mathbb{Z}'], ['ℚ', '\\mathbb{Q}'], ['ℝ', '\\mathbb{R}'], ['ℂ', '\\mathbb{C}'],
    ['ℙ', '\\mathbb{P}'], ['ℍ', '\\mathbb{H}'], ['ℵ₀', '\\aleph_0'], ['℘', '\\wp'], ['Mod', 'a\\equiv b\\pmod n']
  ]],
  ['Geometry', [
    ['∠', '\\angle ABC'], ['∡', '\\measuredangle ABC'], ['°', '90^{\\circ}'], ['△', '\\triangle ABC'],
    ['□', '\\square'], ['⊙', '\\odot'], ['∥', 'AB\\parallel CD'], ['⊥', 'AB\\perp CD'],
    ['Congruent', '\\triangle ABC\\cong\\triangle DEF'], ['Similar', '\\triangle ABC\\sim\\triangle DEF'],
    ['π', '\\pi'], ['Pythagoras', 'a^2+b^2=c^2']
  ]],
  ['Optimization', [
    ['argmin', '\\operatorname*{arg\\,min}_{x\\in X}f(x)'], ['argmax', '\\operatorname*{arg\\,max}_{x\\in X}f(x)'],
    ['minimize', '\\begin{aligned}\\min_x\\quad&f(x)\\\\\\text{s.t.}\\quad&g(x)\\leq0\\end{aligned}'],
    ['maximize', '\\begin{aligned}\\max_x\\quad&f(x)\\\\\\text{s.t.}\\quad&h(x)=0\\end{aligned}'],
    ['Lagrangian', 'L(x,\\lambda)=f(x)+\\lambda g(x)'], ['KKT stationarity', '\\nabla f(x)+\\lambda\\nabla g(x)=0'],
    ['Gradient', '\\nabla f(x)'], ['Hessian', '\\nabla^2 f(x)'],
    ['Constraint', 'g_i(x)\\leq0'], ['Complementarity', '\\lambda_i g_i(x)=0'],
    ['Vector', '\\mathbf{x}'], ['Transpose', 'A^{\\mathsf{T}}'], ['Inverse', 'A^{-1}'], ['Norm', '\\|x\\|_2']
  ]],
  ['Tables', [
    ['2×2 grid', '\\begin{array}{|c|c|}\\hline a&b\\\\\\hline c&d\\\\\\hline\\end{array}'],
    ['2×3 grid', '\\begin{array}{|c|c|c|}\\hline a&b&c\\\\\\hline d&e&f\\\\\\hline\\end{array}'],
    ['3×3 grid', '\\begin{array}{|c|c|c|}\\hline a&b&c\\\\\\hline d&e&f\\\\\\hline g&h&i\\\\\\hline\\end{array}'],
    ['No borders', '\\begin{array}{cc}a&b\\\\c&d\\end{array}'],
    ['Header row', '\\begin{array}{|l|c|r|}\\hline \\text{Name}&\\text{Value}&\\text{Unit}\\\\\\hline x&1&\\text{m}\\\\\\hline y&2&\\text{s}\\\\\\hline\\end{array}'],
    ['Truth table', '\\begin{array}{|c|c|c|}\\hline p&q&p\\land q\\\\\\hline T&T&T\\\\\\hline T&F&F\\\\\\hline F&T&F\\\\\\hline F&F&F\\\\\\hline\\end{array}']
  ]],
  ['Links', [
    ['Text link', '\\href{https://example.com}{\\text{Link text}}'],
    ['Formula link', '\\href{https://example.com}{x^{2}}'],
    ['Web address', '\\url{https://example.com}'],
    ['Source [1]', '\\href{https://example.com}{[1]}']
  ]]
];

// LaTeX -> sanitized-ready MathML string (keeps the LaTeX in data-tex so it can be edited again)
function texToMath(tex, display) {
  // \href and \url are allowed for web (http/https) and mail links only
  const trust = ctx => (ctx.command === '\\href' || ctx.command === '\\url') && /^(https?:|mailto:)/i.test(String(ctx.url || ''));
  const out = temml.renderToString(tex, {displayMode: !!display, throwOnError: true, trust});
  const m = new DOMParser().parseFromString(out, 'text/html').body.querySelector('math');
  if (!m) throw new Error('This formula could not be shown.');
  m.querySelectorAll('annotation, annotation-xml').forEach(a => a.remove());
  m.querySelectorAll('semantics').forEach(x => x.replaceWith(...Array.from(x.childNodes)));
  m.setAttribute('data-tex', tex);
  if (/\\hline|\\begin\{array\}\{[^}]*\|/.test(tex)) m.setAttribute('data-grid', '1');   // bordered table
  m.style.fontSize = '1em';
  m.style.fontFamily = 'inherit';
  m.style.color = 'inherit';
  if (display) m.setAttribute('display', 'block'); else m.removeAttribute('display');
  return m.outerHTML;
}

// The equation dialog. Resolves {html, display}, {remove:true} or null
function equationDialog(existing) {
  return new Promise(res => {
    if (!window.temml) {
      toast('The equation tool is not installed yet: upload temml.min.js and add it to index.html (see the instructions).', 8000);
      res(null); return;
    }
    const d = modal(
      '<div role="dialog" aria-modal="true" style="max-width:600px;width:94vw;max-height:85vh;overflow:auto;box-sizing:border-box;padding:14px;background:#fff;border-radius:12px">' +
        '<div class="eqtop" style="display:flex;align-items:center;gap:8px;margin-bottom:10px">' +
          '<button class="btn eqmove" type="button" title="Drag to move" aria-label="Move equation dialog" style="cursor:move;touch-action:none;min-width:36px;padding:5px 10px">⠿</button>' +
          '<button class="btn pri" data-a="y" type="button"></button>' +
          '<button class="btn" data-a="n" type="button" aria-label="Close equation dialog" title="Close" style="font-size:20px;line-height:1;padding:4px 11px">×</button>' +
          '<div class="eqlive" style="flex:1;min-width:40px;overflow-x:auto;white-space:nowrap;font-size:18px;padding:4px 8px;color:#111"></div>' +
          '<select class="eqm" aria-label="Equation format" style="width:auto;min-height:34px;padding:4px 8px;border:1px solid #bbb;border-radius:7px;background:#fff;color:#111">' +
            '<option value="inline">Inline</option><option value="display">Display</option>' +
          '</select>' +
          '<button class="btn rm" data-a="rm" type="button">Remove</button>' +
        '</div>' +
        '<div class="eqnote" style="font-size:12px;color:#667;margin:0 0 8px"></div>' +
        '<div class="eqpal" style="max-height:36vh;overflow-y:auto;overflow-x:hidden"></div>' +
        '<input class="eqsrc" type="text" spellcheck="false" autocomplete="off" placeholder="Type LaTeX, e.g. \\frac{a}{b} or \\sum_{n=1}^{\\infty} a_n" ' +
          'style="display:block;width:100%;box-sizing:border-box;margin-top:12px;font:15px/1.4 ui-monospace,Consolas,monospace;padding:10px;border:1px solid #bbb;border-radius:8px;color:#111;background:#fff">' +
      '</div>'
    );
    const eqBox = d.querySelector('[role="dialog"]'), moveHandle = d.querySelector('.eqmove');
    const pal = d.querySelector('.eqpal'), src = d.querySelector('.eqsrc');
    const note = d.querySelector('.eqnote'), live = d.querySelector('.eqlive'), modeSelect = d.querySelector('.eqm');

    // Centered at first, then movable with the handle
    Object.assign(eqBox.style, {position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', margin: '0', zIndex: '10001'});
    let dragging = false, dragX = 0, dragY = 0;
    moveHandle.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      dragging = true;
      const r = eqBox.getBoundingClientRect();
      eqBox.style.left = r.left + 'px'; eqBox.style.top = r.top + 'px'; eqBox.style.transform = 'none';
      dragX = e.clientX - r.left; dragY = e.clientY - r.top;
      moveHandle.style.cursor = 'grabbing';
      moveHandle.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    moveHandle.addEventListener('pointermove', e => {
      if (!dragging) return;
      const maxX = Math.max(0, innerWidth - eqBox.offsetWidth), maxY = Math.max(0, innerHeight - eqBox.offsetHeight);
      eqBox.style.left = Math.max(0, Math.min(maxX, e.clientX - dragX)) + 'px';
      eqBox.style.top = Math.max(0, Math.min(maxY, e.clientY - dragY)) + 'px';
    });
    const stopDragging = () => { dragging = false; moveHandle.style.cursor = 'move'; };
    moveHandle.addEventListener('pointerup', stopDragging);
    moveHandle.addEventListener('pointercancel', stopDragging);

    const mode = () => modeSelect.value === 'display';
    const setNote = (color, text) => { note.style.color = color; note.textContent = text; };

    // Validate and render the equation live
    const preview = () => {
      const tex = src.value.trim();
      if (!tex) { live.innerHTML = ''; setNote('#667', 'Type LaTeX to see the live equation preview.'); return null; }
      try {
        const html = texToMath(tex, mode()), s = sanitize(html);
        live.innerHTML = s === null ? '' : s;
        setNote('#16803c', 'Equation is ready to save.');
        return html;
      } catch (err) {
        live.textContent = 'Invalid equation';
        setNote('#b42318', 'Check the formula: ' + String(err.message || err).slice(0, 170));
        return null;
      }
    };
    // Insert a symbol or template at the cursor position
    const ins = t => {
      const a = src.selectionStart, b = src.selectionEnd;
      src.value = src.value.slice(0, a) + t + src.value.slice(b);
      src.focus(); src.setSelectionRange(a + t.length, a + t.length);
      preview();
    };

    // Category tabs in one row, symbols of the chosen category below.
    // "Tables" and "Links" show their own small builder only while that category is open.
    const categoryBar = document.createElement('div');
    categoryBar.style.cssText = 'display:flex;flex-wrap:nowrap;gap:5px;overflow-x:auto;padding:3px 0 6px;scrollbar-width:thin';
    const symbolPanel = document.createElement('div');
    symbolPanel.style.cssText = 'display:flex;flex-wrap:nowrap;gap:5px;overflow-x:auto;padding:3px 0 6px;scrollbar-width:thin;min-height:40px';
    const builder = document.createElement('div');
    builder.style.cssText = 'display:none;flex-wrap:wrap;gap:6px;align-items:center;padding:2px 0 6px;font-size:13px;color:#334';
    const numBox = 'width:56px;min-height:32px;padding:2px 6px;box-sizing:border-box';
    const txtBox = 'flex:1;min-width:130px;min-height:32px;padding:2px 8px;box-sizing:border-box';
    const BUILDERS = {
      Tables:
        'rows <input class="tbr" type="number" min="1" max="12" value="3" style="' + numBox + '"> ' +
        'columns <input class="tbc" type="number" min="1" max="10" value="3" style="' + numBox + '"> ' +
        '<label style="display:inline-flex;gap:4px;align-items:center"><input class="tbb" type="checkbox" checked style="width:auto;min-height:0"> borders</label> ' +
        '<button class="btn" data-t="table" type="button">Insert table</button>',
      Links:
        '<input class="lku" type="text" placeholder="https://…" style="' + txtBox + '"> ' +
        '<input class="lkt" type="text" placeholder="Text to show" style="' + txtBox + '"> ' +
        '<button class="btn" data-t="link" type="button">Insert link</button>'
    };
    const showCategory = index => {
      categoryBar.innerHTML = ''; symbolPanel.innerHTML = '';
      const name = EQ_GROUPS[index][0];
      builder.innerHTML = BUILDERS[name] || '';
      builder.style.display = BUILDERS[name] ? 'flex' : 'none';
      EQ_GROUPS.forEach(([n], i) => {
        const tab = document.createElement('button');
        tab.type = 'button'; tab.className = 'btn'; tab.textContent = n;
        tab.style.cssText = 'flex:0 0 auto;min-height:30px;padding:0 9px;font-size:12px;white-space:nowrap;' + (i === index ? 'background:#dceafe;color:#174ea6;border-color:#7ba7e8;' : '');
        tab.addEventListener('click', () => showCategory(i));
        categoryBar.appendChild(tab);
      });
      EQ_GROUPS[index][1].forEach(([label, tex]) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'btn'; b.textContent = label; b.title = tex;
        b.style.cssText = 'flex:0 0 auto;min-height:32px;padding:0 10px;font-size:15px';
        b.addEventListener('click', () => ins(tex));
        symbolPanel.appendChild(b);
      });
    };
    pal.append(categoryBar, symbolPanel, builder);
    showCategory(0);

    builder.addEventListener('click', e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      if (b.dataset.t === 'table') {
        const r = Math.min(12, Math.max(1, +builder.querySelector('.tbr').value || 1));
        const c = Math.min(10, Math.max(1, +builder.querySelector('.tbc').value || 1));
        const bd = builder.querySelector('.tbb').checked;
        const rows = [];
        for (let i = 1; i <= r; i++) rows.push(Array.from({length: c}, (_, j) => 'a_{' + i + ',' + (j + 1) + '}').join('&'));
        const spec = bd ? '|' + 'c|'.repeat(c) : 'c'.repeat(c);
        const body = bd ? rows.map(x => '\\hline ' + x).join('\\\\') + '\\\\\\hline' : rows.join('\\\\');
        src.value = '\\begin{array}{' + spec + '}' + body + '\\end{array}';
        modeSelect.value = 'display';
        src.focus(); preview();
      } else {
        const url = builder.querySelector('.lku').value.trim();
        if (!/^https?:\/\//i.test(url) || /[{}\s]/.test(url)) { setNote('#b42318', 'The link address must start with https:// and contain no spaces.'); return; }
        const label = (builder.querySelector('.lkt').value.trim() || url).replace(/\\/g, '/').replace(/[{}$&#%_]/g, ch => '\\' + ch).replace(/[\^~]/g, ' ');
        src.value = '\\href{' + url.replace(/[%#&_~]/g, ch => '\\' + ch) + '}{\\text{' + label + '}}';
        src.focus(); preview();
      }
    });

    // Preserve the existing inline/display setting, and label the main button
    modeSelect.value = existing && existing.getAttribute('display') === 'block' ? 'display' : 'inline';
    d.querySelector('[data-a="y"]').textContent = existing ? 'Update' : 'Save';
    if (!existing) d.querySelector('.rm').remove();
    else {
      src.value = existing.getAttribute('data-tex') || '';
      if (!src.value) note.textContent = 'This equation came from the original notes and cannot be opened as LaTeX. Type a new one to replace it.';
    }

    // Close dialog and return result
    let closed = false;
    const close = v => {
      if (closed) return;
      closed = true;
      if (activeEquationDialogClose === close) activeEquationDialogClose = null;
      d.remove(); res(v);
    };
    activeEquationDialogClose = close;
    const accept = () => { const html = preview(); if (html) close({html, display: mode()}); };

    // Only the actual buttons close or save the dialog; clicking outside does nothing
    d.addEventListener('click', e => {
      const button = e.target.closest('[data-a]'); if (!button) return;
      const action = button.dataset.a;
      if (action === 'y') accept();
      else if (action === 'rm') close({remove: true});
      else if (action === 'n') close(null);
    });
    modeSelect.addEventListener('change', preview);
    src.addEventListener('input', preview);
    d.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); close(null); }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); accept(); }
    });

    src.focus();
    if (src.value) preview(); else setNote('#667', 'Type LaTeX to see the live equation preview.');
  });
}

async function insertEquation() {
  const r = savedRange, y = scrollY;
  const out = await equationDialog(null);
  if (!out || !out.html) return;
  restore(r);
  const root = $('docBody'), sel = getSelection();
  const inside = root && sel.rangeCount && root.contains(sel.anchorNode);
  if (out.display) {   // a centred equation: let the browser split the paragraph for it
    insertDisplayMath(out.html, inside);
  } else {
    // an equation inside a line is put into the page directly (not with execCommand, which mangles it at the end of a paragraph)
    const t = document.createElement('template');
    t.innerHTML = '<span class="eqi">' + out.html + '</span>';
    const frag = t.content, tail = document.createTextNode('\u00a0');
    frag.appendChild(tail);
    if (inside) {
      const rg = sel.getRangeAt(0); rg.deleteContents(); rg.insertNode(frag);
      const c = document.createRange(); c.setStartAfter(tail); c.collapse(true);   // the caret goes after the equation, ready to type
      sel.removeAllRanges(); sel.addRange(c); savedRange = c.cloneRange();
    } else if (root) root.appendChild(frag);
  }
  lockMath(root);   // the new equation becomes one solid, word-like unit
  scrollTo(0, y);   // closing the dialog and refocusing the page must not move the view
}

// Ctrl + Shift + E: open or close the equation dialog
document.addEventListener('keydown', e => {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'e' && editing && !srcMode) {
    e.preventDefault(); e.stopPropagation();
    if (activeEquationDialogClose) activeEquationDialogClose(null); else insertEquation();
  }
}, true);

// Double-click an equation while editing to change or remove it
app.addEventListener('dblclick', async e => {
  const root = $('docBody');
  const m = editing && !srcMode && root && e.target.closest ? e.target.closest('math') : null;
  if (!m || !root.contains(m)) return;
  e.preventDefault();
  const y = scrollY;
  const out = await equationDialog(m);
  if (!out) return;
  if (out.remove) {
    const holder = m.parentElement && m.parentElement.classList.contains('eqi') ? m.parentElement : null;
    const p = (holder || m).parentElement;
    (holder || m).remove();
    if (p && p.tagName === 'P' && !p.textContent.trim() && !p.children.length) p.remove();
    scrollTo(0, y); return;
  }
  const tmp = document.createElement('div'); tmp.innerHTML = out.html;
  const fresh = tmp.firstElementChild;
  if (fresh) {
    m.replaceWith(fresh);
    lockMath(root);   // wrap and lock the updated equation again
    const r = document.createRange(); r.setStartAfter(fresh.parentElement && fresh.parentElement.classList.contains('eqi') ? fresh.parentElement : fresh); r.collapse(true);   // caret goes after the equation, so saving returns to this line
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); savedRange = r.cloneRange();
  }
  scrollTo(0, y);
});


/* ==========================================================================
   13. HIGHLIGHT PEN
   Select text on a page while signed in as editor: a pop-up offers
   "Highlight" and "Remove highlight". The highlight is saved into that
   page's text (as <mark class="hl">) and shows for every visitor.
   ========================================================================== */
function textNodesOf(root) {
  const out = [];
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: n => {
    const live = n.parentElement && n.parentElement.closest('.live, .igraph');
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
      if (!doneMath.has(mth) && !mth.closest('mark.hl')) { doneMath.add(mth); const m = markEl(); const u = mth.closest('.eqi') || mth; u.before(m); m.appendChild(u); }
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
const applyHl = (root, mode, sel) => mode === 'add' ? wrapRange(root, sel.start, sel.end) : unwrapRange(root, sel.start, sel.end);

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
  if (!editing) { hideFmtPop(); closePalette(); }
  else if (!srcMode && root && sel.rangeCount && !sel.isCollapsed && root.contains(sel.getRangeAt(0).commonAncestorContainer) && sel.toString().trim()) {
    hlSel = null; hideHlPop(); showFmtPop(sel.getRangeAt(0).getBoundingClientRect()); return;
  } else hideFmtPop();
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
    applyHl(root, mode, sel);
    getSelection().removeAllRanges();
    toast('Press Save to keep this change.');
    return;
  }
  const it = findItem(sel.id); if (!it) return;
  const work = document.createElement('div');
  work.innerHTML = ovHtml(sel.id, /^c\d+$/.test(sel.id) ? it.intro : it.html);
  const all = textNodesOf(work).map(n => n.nodeValue).join('');
  if (normWs(all.slice(sel.start, sel.end)) !== normWs(sel.text)) { toast('Could not highlight this selection. Select plain text, not an interactive figure.', 6000); return; }
  applyHl(work, mode, sel);
  const html = sanitize(work.innerHTML);
  if (html === null) { toast('The editor is still loading, try again in a moment.'); return; }
  try {
    await ghEdits(cur => {
      const o = isObj(cur[sel.id]) ? cur[sel.id] : {};
      cur[sel.id] = {...o, id: sel.id, html, at: Date.now(), by: gh.login};
    }, (mode === 'add' ? 'Highlight' : 'Remove highlight') + ' in ' + sel.id + ' (by ' + gh.login + ')');
    overrides[sel.id] = fileEdits[sel.id]; plain = null;
    const live = $('docBody');   // update the page on screen without reloading it
    if (live && curId() === sel.id) applyHl(live, mode, sel);
    getSelection().removeAllRanges();
  } catch (err) { toast('Could not save the highlight: ' + (err.message || err), 6000); }
}


/* ==========================================================================
   14. SECURE CLOUDFLARE EDITOR BACKEND
   ========================================================================== */
const tok = {
  get() { try { return localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY); } catch (e) { return null; } },
  set(t, keep) { try { this.clear(); (keep ? localStorage : sessionStorage).setItem(SESSION_KEY, t); } catch (e) {} },
  clear() {
    try {
      [localStorage, sessionStorage].forEach(s => { s.removeItem(SESSION_KEY); s.removeItem('ghTok'); });
    } catch (e) {}
  }
};
const b64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
// Turns temporary picture addresses back into their repository paths before saving
const fixGh = h => {
  const d = document.createElement('div'); d.innerHTML = h;
  d.querySelectorAll('img[data-gh]').forEach(i => { i.setAttribute('src', i.dataset.gh); i.removeAttribute('data-gh'); });
  d.querySelectorAll('img[draggable]').forEach(i => i.removeAttribute('draggable'));
  return d.innerHTML;
};

async function workerRequest(path, options = {}) {
  const headers = {'Content-Type': 'application/json', ...(options.headers || {})};
  if (gh?.token && path !== '/api/login') headers.Authorization = 'Bearer ' + gh.token;
  const r = await fetch(WORKER + path, {...options, headers, cache: 'no-store'});
  let data = {}; try { data = await r.json(); } catch (e) {}
  if (!r.ok) throw new Error(data.error || 'Editor service error (' + r.status + ').');
  return data;
}
const ghReadEdits = () => workerRequest('/api/edits');

// Read-modify-write of edits.json with up to 3 attempts when someone else saves at the same moment
async function ghEdits(mutate, message) {
  for (let n = 0; n < 3; n++) {
    const latest = await ghReadEdits(), data = latest.data && typeof latest.data === 'object' ? latest.data : {};
    mutate(data);
    try {
      await workerRequest('/api/edits', {method: 'PUT', body: JSON.stringify({data, sha: latest.sha || null, message})});
      fileEdits = data; NUM = null;
      return data;
    } catch (e) { if (!/retry|changed|conflict/i.test(e.message) || n === 2) throw e; }
  }
  throw new Error('Someone else saved at the same moment. Please try again.');
}
async function ghUpload(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error('Please use a picture smaller than 20 MB.');
  const filename = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+/, '').slice(-60) || 'picture';
  const content = b64(new Uint8Array(await file.arrayBuffer()));
  return (await workerRequest('/api/upload', {method: 'POST', body: JSON.stringify({filename, content})})).path;
}

// ---------- login / logout ----------
async function ghLogin(password, keep, quiet) {
  try {
    const result = await workerRequest('/api/login', {method: 'POST', body: JSON.stringify({password})});
    if (!result.token) throw new Error('The editor service did not return a session.');
    gh = {token: result.token, login: result.login || 'Editor'}; backend = 'github'; canEdit = true; tok.set(result.token, keep);
    loadEdits((await ghReadEdits()).data);
    setLoginUi(); if (!editing) route();
    if (!quiet) toast('Signed in. You can now edit and save website content.', 4500);
    return true;
  } catch (err) {
    if (!quiet) toast(err.message || String(err), 7000); else tok.clear();
    return false;
  }
}
function ghLogout() {
  gh = null; backend = null; canEdit = false; editing = null; srcMode = false;
  tok.clear(); setLoginUi(); route(); toast('Signed out.');
}
function setLoginUi() {
  const b = $('loginBtn'); b.classList.remove('hide');
  const lock = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 ' + (gh ? '7.5-2' : '8 0v4') + '"/></svg>';
  const t = gh ? 'Sign out (' + gh.login + ')' : 'Editor login';
  b.innerHTML = lock; b.title = t; b.setAttribute('aria-label', t); b.classList.toggle('on', !!gh);
  $('edBadge').classList.toggle('hide', !canEdit);
}
function loginDialog() {
  const d = modal(`<div role="dialog" aria-modal="true" aria-labelledby="lgT" class="lg"><h4 id="lgT">Editor login</h4>
    <input type="password" id="lgPassword" placeholder="Enter your editor password" autocomplete="current-password" aria-label="Editor password">
    <label><input type="checkbox" id="lgKeep"> Keep me signed in on this device</label>
    <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-a="n" type="button">Cancel</button><button class="btn pri" data-a="y" type="button">Sign in</button></div></div>`);
  const i = d.querySelector('#lgPassword'); i.focus();
  const go = async () => {
    const p = i.value; if (!p) return;
    const b = d.querySelector('[data-a=y]'); b.disabled = true; b.textContent = 'Checking…';
    if (await ghLogin(p, d.querySelector('#lgKeep').checked, false)) d.remove();
    else { b.disabled = false; b.textContent = 'Sign in'; }
  };
  d.addEventListener('click', e => { const x = e.target.dataset.a; if (x === 'y') go(); if (x === 'n' || e.target === d) d.remove(); });
  i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); if (e.key === 'Escape') d.remove(); });
}
$('loginBtn').addEventListener('click', () => { if (gh) ghLogout(); else loginDialog(); });


/* ==========================================================================
   15. PAGE ZOOM
   Ctrl + mouse wheel (or pinch, or Ctrl + / - / 0) zooms only the page text
   area. The header, search boxes, sidebar and editing toolbar keep their size.
   ========================================================================== */
const ZKEY = 'mathPageZoom';
let pageZoom = (() => { try { const z = parseFloat(localStorage.getItem(ZKEY)); if (z >= 0.5 && z <= 3) return z; } catch (e) {} return 1; })();
let zoomTimer = null, zoomBadge = null;

function applyZoom() {
  app.classList.toggle('zoomed', pageZoom !== 1);
  app.querySelectorAll('.paper').forEach(p => { p.style.zoom = pageZoom === 1 ? '' : String(pageZoom); });
}
function setZoom(z) {
  pageZoom = Math.min(3, Math.max(0.5, Math.round(z * 100) / 100));
  try { localStorage.setItem(ZKEY, String(pageZoom)); } catch (e) {}
  applyZoom();
  if (!zoomBadge) {
    zoomBadge = document.createElement('div');
    zoomBadge.style.cssText = 'position:fixed;left:50%;bottom:78px;transform:translateX(-50%);z-index:80;padding:7px 14px;border-radius:99px;background:rgba(28,38,51,.92);color:#fff;font-size:14px;pointer-events:none';
    document.body.appendChild(zoomBadge);
  }
  zoomBadge.textContent = 'Page zoom ' + Math.round(pageZoom * 100) + '%  ·  Ctrl+0 to reset';
  zoomBadge.hidden = false;
  clearTimeout(zoomTimer);
  zoomTimer = setTimeout(() => { zoomBadge.hidden = true; }, 1400);
}
window.addEventListener('wheel', e => {
  if (!e.ctrlKey || (e.target.closest && e.target.closest('.dlg'))) return;
  e.preventDefault();   // stops the browser from zooming the whole window
  setZoom(pageZoom * Math.exp(-e.deltaY * 0.0015));
}, {passive: false});
window.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || (e.target.closest && e.target.closest('.dlg'))) return;
  if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(pageZoom * 1.1); }
  else if (e.key === '-' || e.key === '_') { e.preventDefault(); setZoom(pageZoom / 1.1); }
  else if (e.key === '0') { e.preventDefault(); setZoom(1); }
});


/* ==========================================================================
   16. WHITEBOARD
   A floating drawing window (✏️ button, bottom right). It hovers over the
   page, so it is not a new page and does not fill the screen: drag it by its
   title bar and resize it from the corner grip. Works with mouse, touch and
   pen / graphics tablet (pressure sensitive). The drawing is kept while you
   move between pages.
   ========================================================================== */
const WB_KEY = 'mathWhiteboardBox';
let wb = null, wbFab = null;

{
  const st = document.createElement('style');
  st.textContent = `
.wbfab{position:fixed;right:15px;bottom:18px;z-index:74;width:50px;height:50px;min-height:0 !important;padding:0 !important;border-radius:50%;border:0;background:#204f7a;color:#fff;font-size:22px;line-height:1;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center}
.wbfab:hover{background:#2a649a}
.wbfab.on{background:#1f9d55}
.wbwin{position:fixed;z-index:75;display:flex;flex-direction:column;min-width:300px;min-height:200px;background:#fff;color:#1c2633;border:1px solid #9fb0c6;border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.35);overflow:hidden;user-select:none;-webkit-user-select:none;outline:none}
.wbwin[hidden]{display:none}
.wbbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 8px;background:#204f7a;color:#fff;cursor:move;touch-action:none}
.wbttl{font-weight:700;font-size:14px;margin-right:4px;white-space:nowrap}
.wbtools{display:flex;align-items:center;gap:4px;flex-wrap:wrap;flex:1;cursor:default}
.wbbar button{min-width:30px;width:auto !important;height:30px;min-height:0 !important;padding:0 7px !important;border:0;border-radius:7px;background:rgba(255,255,255,.16);color:#fff;font-size:15px;line-height:1;cursor:pointer}
.wbbar button:hover{background:rgba(255,255,255,.3)}
.wbbar button.on{background:#ffeb3b;color:#222}
.wbbar input{min-height:0 !important;margin:0 !important}
.wbbar input[type=color]{width:32px !important;height:30px;padding:0 !important;border:0;border-radius:7px;background:none;cursor:pointer}
.wbbar input[type=range]{width:80px !important;padding:0 !important}
.wbbody{position:relative;flex:1;min-height:0;background:#fff}
.wbbody.dark{background:#1c2633}
.wbbody.grid{background-color:#fff;background-image:linear-gradient(#d7e0ec 1px,transparent 1px),linear-gradient(90deg,#d7e0ec 1px,transparent 1px);background-size:24px 24px}
.wbbody canvas{position:absolute;left:0;top:0;width:100%;height:100%;touch-action:none;cursor:crosshair;display:block}
.wbgrip{position:absolute;right:0;bottom:0;width:22px;height:22px;cursor:nwse-resize;touch-action:none;z-index:2;background:linear-gradient(135deg,transparent 0 50%,#6f86a3 50% 58%,transparent 58% 70%,#6f86a3 70% 78%,transparent 78%)}
.wbwin.min .wbbody,.wbwin.min .wbgrip,.wbwin.min .wbtools{display:none}
.wbwin.min{min-height:0;height:auto !important}
@media (pointer:coarse){.wbgrip{width:34px;height:34px}}
`;
  document.head.appendChild(st);
}

function buildWhiteboard() {
  const TOOLS = ['pen', 'hl', 'erase', 'line', 'rect', 'oval'];
  const tb = (t, label, title) => `<button type="button" data-t="${t}" title="${title}" aria-label="${title}">${label}</button>`;
  const el = document.createElement('div');
  el.className = 'wbwin'; el.tabIndex = -1;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Whiteboard');
  el.innerHTML =
    '<div class="wbbar"><span class="wbttl">✏️ Whiteboard</span><span class="wbtools">' +
      tb('pen', '✎', 'Pen (pressure sensitive with a graphics tablet)') + tb('hl', '🖍', 'Highlighter') + tb('erase', '⌫', 'Eraser') +
      tb('line', '╱', 'Straight line') + tb('rect', '▭', 'Rectangle') + tb('oval', '◯', 'Ellipse') +
      '<input type="color" value="#111111" title="Colour" aria-label="Colour">' +
      '<input type="range" min="1" max="30" value="3" title="Thickness" aria-label="Thickness">' +
      tb('undo', '↶', 'Undo (Ctrl+Z)') + tb('redo', '↷', 'Redo (Ctrl+Y)') + tb('bg', '▦', 'Background: white / grid / dark') +
      tb('clear', '🗑', 'Clear the board') + tb('save', '⭳', 'Save as a PNG picture') +
    '</span>' + tb('min', '–', 'Minimise') + tb('close', '×', 'Close') + '</div>' +
    '<div class="wbbody"><canvas></canvas></div><div class="wbgrip" title="Drag to resize" aria-label="Resize whiteboard"></div>';
  document.body.appendChild(el);

  const bar = el.querySelector('.wbbar'), body = el.querySelector('.wbbody'), cv = el.querySelector('canvas'), grip = el.querySelector('.wbgrip');
  const colorIn = el.querySelector('input[type=color]'), sizeIn = el.querySelector('input[type=range]');
  const ctx = cv.getContext('2d');
  const S = {tool: 'pen', color: '#111111', size: 3, bg: 'white', strokes: [], redo: [], cur: null};
  el.querySelector('[data-t=pen]').classList.add('on');

  // ---------- drawing ----------
  const setStyle = s => {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = s.c; ctx.fillStyle = s.c;
    if (s.t === 'erase') ctx.globalCompositeOperation = 'destination-out';
    if (s.t === 'hl') ctx.globalAlpha = 0.35;
  };
  // one small piece of a pen / eraser stroke (width follows pen pressure)
  const seg = (s, i) => {
    const p = s.pts[i], q = s.pts[i - 1] || p;
    ctx.lineWidth = (s.t === 'erase' ? s.w * 4 : s.w * (0.35 + 1.3 * p.p));
    ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(p.x + (i === 0 ? 0.01 : 0), p.y); ctx.stroke();
  };
  const drawStroke = s => {
    ctx.save();
    if (s.t === 'clear') { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.restore(); return; }
    setStyle(s);
    const pts = s.pts, a = pts[0], b = pts[pts.length - 1];
    if (s.t === 'line' || s.t === 'rect' || s.t === 'oval') {
      ctx.lineWidth = s.w; ctx.beginPath();
      if (s.t === 'line') { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
      else if (s.t === 'rect') ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
      else ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.t === 'hl') {   // one path, so overlaps do not get darker
      ctx.lineWidth = s.w * 4; ctx.beginPath(); ctx.moveTo(a.x, a.y);
      if (pts.length === 1) ctx.lineTo(a.x + 0.01, a.y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    } else for (let i = 0; i < pts.length; i++) seg(s, i);
    ctx.restore();
  };
  const render = () => {
    const r = window.devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(r, 0, 0, r, 0, 0);
    S.strokes.forEach(drawStroke);
    if (S.cur) drawStroke(S.cur);
  };
  // keep the canvas sharp and the same size as its window; strokes are stored as vectors, so nothing is lost
  const fit = () => {
    const w = body.clientWidth, h = body.clientHeight, r = window.devicePixelRatio || 1;
    if (!w || !h) return;
    cv.width = Math.round(w * r); cv.height = Math.round(h * r);
    render();
  };
  new ResizeObserver(fit).observe(body);
  const renderSoon = perFrame(render);

  const pos = e => { const r = cv.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top, p: e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.5}; };
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault(); el.focus({preventScroll: true});
    cv.setPointerCapture(e.pointerId);
    const tool = e.pointerType === 'pen' && (e.buttons & 32) ? 'erase' : S.tool;   // the pen's eraser end
    S.cur = {t: tool, c: S.color, w: S.size, pts: [pos(e)]};
    S.redo = [];
    if (tool === 'pen' || tool === 'erase') { ctx.save(); setStyle(S.cur); seg(S.cur, 0); ctx.restore(); } else render();
  });
  cv.addEventListener('pointermove', e => {
    const s = S.cur; if (!s) return;
    if (s.t === 'line' || s.t === 'rect' || s.t === 'oval') { s.pts[1] = pos(e); renderSoon(); return; }
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    (evs.length ? evs : [e]).forEach(ev => {
      s.pts.push(pos(ev));
      if (s.t !== 'hl') { ctx.save(); setStyle(s); seg(s, s.pts.length - 1); ctx.restore(); }
    });
    if (s.t === 'hl') renderSoon();
  });
  const endStroke = () => {
    const s = S.cur; if (!s) return;
    S.cur = null;
    if ((s.t === 'line' || s.t === 'rect' || s.t === 'oval') && s.pts.length < 2) { render(); return; }
    S.strokes.push(s);
    if (s.t === 'hl' || s.t === 'line' || s.t === 'rect' || s.t === 'oval') render();
  };
  cv.addEventListener('pointerup', endStroke);
  cv.addEventListener('pointercancel', endStroke);

  // ---------- actions ----------
  const undo = () => { const s = S.strokes.pop(); if (s) { S.redo.push(s); render(); } };
  const redo = () => { const s = S.redo.pop(); if (s) { S.strokes.push(s); render(); } };
  const swapColor = (from, to) => { if (S.color.toLowerCase() === from) { S.color = to; colorIn.value = to; } };
  const cycleBg = () => {
    const order = ['white', 'grid', 'dark'], next = order[(order.indexOf(S.bg) + 1) % 3];
    if (next === 'dark') swapColor('#111111', '#ffffff'); else if (S.bg === 'dark') swapColor('#ffffff', '#111111');
    S.bg = next; body.classList.toggle('grid', next === 'grid'); body.classList.toggle('dark', next === 'dark');
  };
  const savePng = () => {
    const out = document.createElement('canvas'), r = window.devicePixelRatio || 1;
    out.width = cv.width; out.height = cv.height;
    const o = out.getContext('2d');
    o.fillStyle = S.bg === 'dark' ? '#1c2633' : '#ffffff'; o.fillRect(0, 0, out.width, out.height);
    if (S.bg === 'grid') {
      o.strokeStyle = '#d7e0ec'; o.lineWidth = 1; o.beginPath();
      for (let x = 0; x <= out.width; x += 24 * r) { o.moveTo(Math.round(x) + 0.5, 0); o.lineTo(Math.round(x) + 0.5, out.height); }
      for (let y = 0; y <= out.height; y += 24 * r) { o.moveTo(0, Math.round(y) + 0.5); o.lineTo(out.width, Math.round(y) + 0.5); }
      o.stroke();
    }
    o.drawImage(cv, 0, 0);
    out.toBlob(b => {
      if (!b) { toast('Could not save the picture.'); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'whiteboard.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    const t = b.dataset.t;
    if (TOOLS.includes(t)) { S.tool = t; el.querySelectorAll('[data-t]').forEach(x => { if (TOOLS.includes(x.dataset.t)) x.classList.toggle('on', x.dataset.t === t); }); }
    else if (t === 'undo') undo();
    else if (t === 'redo') redo();
    else if (t === 'bg') cycleBg();
    else if (t === 'clear') { if (S.strokes.length) { S.strokes.push({t: 'clear'}); S.redo = []; render(); } }
    else if (t === 'save') savePng();
    else if (t === 'min') { el.classList.toggle('min'); b.textContent = el.classList.contains('min') ? '▢' : '–'; b.title = el.classList.contains('min') ? 'Restore' : 'Minimise'; clampBox(); }
    else if (t === 'close') closeWhiteboard();
  });
  colorIn.addEventListener('input', () => { S.color = colorIn.value; });
  sizeIn.addEventListener('input', () => { S.size = +sizeIn.value; });
  el.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (k === 'y') { e.preventDefault(); redo(); }
  });

  // ---------- position and size (remembered on this device) ----------
  const saveBox = () => {
    try { localStorage.setItem(WB_KEY, JSON.stringify({l: el.offsetLeft, t: el.offsetTop, w: el.offsetWidth, h: el.classList.contains('min') ? (parseFloat(el.dataset.h) || 360) : el.offsetHeight})); } catch (e) {}
  };
  function clampBox() {
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(-(w - 90), Math.min(innerWidth - 90, el.offsetLeft)) + 'px';
    el.style.top = Math.max(0, Math.min(innerHeight - 40, el.offsetTop)) + 'px';
    if (!el.classList.contains('min')) {
      el.style.width = Math.min(w, innerWidth) + 'px';
      el.style.height = Math.min(h, innerHeight) + 'px';
    }
  }
  let box = null;
  try { box = JSON.parse(localStorage.getItem(WB_KEY) || 'null'); } catch (e) {}
  const w0 = Math.min(box && box.w > 300 ? box.w : 580, innerWidth - 16), h0 = Math.min(box && box.h > 200 ? box.h : 380, innerHeight - 16);
  el.style.width = w0 + 'px'; el.style.height = h0 + 'px'; el.dataset.h = String(h0);
  el.style.left = (box ? box.l : Math.max(8, innerWidth - w0 - 24)) + 'px';
  el.style.top = (box ? box.t : Math.max(8, innerHeight - h0 - 84)) + 'px';
  clampBox();
  window.addEventListener('resize', () => { if (!el.hidden) clampBox(); });

  // drag the window by its title bar
  bar.addEventListener('pointerdown', e => {
    if (e.target.closest('button,input')) return;
    e.preventDefault();
    const dx = e.clientX - el.offsetLeft, dy = e.clientY - el.offsetTop;
    bar.setPointerCapture(e.pointerId);
    const move = ev => {
      el.style.left = Math.max(-(el.offsetWidth - 90), Math.min(innerWidth - 90, ev.clientX - dx)) + 'px';
      el.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px';
    };
    const up = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); saveBox(); };
    bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  });
  // resize from the bottom-right corner
  grip.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    grip.setPointerCapture(e.pointerId);
    const sx = e.clientX, sy = e.clientY, w = el.offsetWidth, h = el.offsetHeight, l = el.offsetLeft, t = el.offsetTop;
    const move = ev => {
      const nw = Math.max(300, Math.min(innerWidth - l, w + ev.clientX - sx)), nh = Math.max(200, Math.min(innerHeight - t, h + ev.clientY - sy));
      el.style.width = nw + 'px'; el.style.height = nh + 'px'; el.dataset.h = String(nh);
    };
    const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); saveBox(); };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  });

  wb = {el, fit};
  fit();
}

function closeWhiteboard() { if (wb) wb.el.hidden = true; wbFab?.classList.remove('on'); }
function toggleWhiteboard() {
  if (!wb) buildWhiteboard();
  else wb.el.hidden = !wb.el.hidden;
  wbFab.classList.toggle('on', !wb.el.hidden);
  if (!wb.el.hidden) wb.fit();
}
wbFab = document.createElement('button');
wbFab.type = 'button'; wbFab.className = 'wbfab'; wbFab.textContent = '✏️';
wbFab.title = 'Whiteboard: draw with mouse, touch or a graphics tablet'; wbFab.setAttribute('aria-label', 'Open or close the whiteboard');
wbFab.addEventListener('click', toggleWhiteboard);
document.body.appendChild(wbFab);


/* ==========================================================================
   16b. INTERACTIVE FIGURES (Desmos / GeoGebra style)
   Three kinds, stored in the page as <div class="igraph" data-graph='{...}'>:
     2d  functions y=f(x), x=c, points, polar r=f(t), parametric (x(t),y(t))
     3d  surfaces z=f(x,y), parametric surfaces (X(u,v),Y(u,v),Z(u,v)),
         space curves (X(t),Y(t),Z(t)) and points: manifolds, topology, knots
     cx  complex functions f(z): domain colouring or the image of a grid
   JSON: {k, t:title, h:height, pw:width %, w:[xmin,xmax,ymin,ymax], z:[zmin,zmax],
          e:[{s:"expression", c:"#colour", r:["from","to","v from","v to"]}],
          p:{a:{v,min,max}}, wf:wireframe, ax:axes, m:"dc"|"map"}
   Expressions are read by a small safe parser (no eval).
   ========================================================================== */
{
  const st = document.createElement('style');
  st.textContent = `
.igraph{margin:16px auto;max-width:100%;border:1px solid rgba(120,130,150,.4);border-radius:12px;overflow:hidden;background:rgba(120,130,150,.04);clear:both;position:relative;user-select:none;-webkit-user-select:none}
.igraph .ig-title{padding:8px 12px;font-weight:700;font-size:15px;border-bottom:1px solid rgba(120,130,150,.25)}
.igraph .ig-stage{position:relative}
.igraph canvas{display:block;width:100%;touch-action:none;cursor:grab}
.igraph .ig-btns{position:absolute;top:8px;right:8px;display:flex;flex-direction:column;gap:4px;align-items:flex-end}
.igraph .ig-btns button{width:32px;height:32px;min-height:0 !important;padding:0 !important;border:1px solid rgba(120,130,150,.5);border-radius:8px;background:rgba(255,255,255,.92);color:#1c2633;font-size:17px;line-height:1;cursor:pointer}
.igraph .ig-btns button.on{background:#ffeb3b}
.igraph .ig-btns button.ig-edit{width:auto;padding:0 9px !important;font-size:13px;background:#1f9d55;color:#fff;border-color:#1f9d55}
.igraph .ig-btns button.ig-del{width:auto;padding:0 9px !important;font-size:13px;background:#b42318;color:#fff;border-color:#b42318}
.igraph .ig-grip{position:absolute;right:0;bottom:0;width:22px;height:22px;cursor:nwse-resize;touch-action:none;z-index:3;background:linear-gradient(135deg,transparent 0 50%,#6f86a3 50% 58%,transparent 58% 70%,#6f86a3 70% 78%,transparent 78%)}
.igraph .ig-sl{display:grid;grid-template-columns:34px 1fr 52px;gap:8px;align-items:center;padding:6px 12px;font-size:14px;border-top:1px solid rgba(120,130,150,.2)}
.igraph .ig-sl input[type=range]{width:100% !important;min-height:0 !important;margin:0 !important;padding:0 !important}
.igraph .ig-err{padding:6px 12px;font-size:12px;color:#b42318}
.igraph .ig-legend{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;padding:6px 12px;font-size:13px;border-bottom:1px solid rgba(120,130,150,.2)}
.igraph .ig-legend label{display:inline-flex;align-items:center;gap:5px;cursor:pointer;max-width:100%;overflow-wrap:anywhere}
.igraph .ig-legend input{width:auto !important;min-height:0 !important;margin:0 !important;flex:none}
.igraph .ig-legend i{width:12px;height:12px;border-radius:3px;flex:none}
.igraph .ig-legend button{width:auto !important;min-height:0 !important;padding:2px 8px !important;border:1px solid rgba(120,130,150,.5);border-radius:6px;background:#fff;color:#1c2633;font-size:12px;cursor:pointer}
.editing .igraph{outline:2px dashed rgba(31,157,85,.6);outline-offset:2px}
@media (pointer:coarse){.igraph .ig-grip{width:34px;height:34px}}
`;
  document.head.appendChild(st);
}

/*PURE-START*/
const G_OWN = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const G_COLORS = ['#c74440', '#2d70b3', '#388c46', '#6042a6', '#111111', '#fa7e19'];
const gColor = c => /^#[0-9a-f]{6}$/i.test(String(c)) ? c : '#2d70b3';
const gNum = (x, d) => (x !== undefined && x !== null && x !== '' && Number.isFinite(+x)) ? +x : d;
const gRgb = c => { const h = gColor(c); return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; };
const G_2PI = 2 * Math.PI;

// ---------- number systems the parser can work in: real numbers or complex numbers [re, im] ----------
const G_REAL = {
  num: n => n, add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b, div: (a, b) => a / b, neg: a => -a, pow: Math.pow,
  fn: {sin: Math.sin, cos: Math.cos, tan: Math.tan, sec: x => 1 / Math.cos(x), csc: x => 1 / Math.sin(x), cot: x => 1 / Math.tan(x),
    asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, ln: Math.log, log: Math.log10, exp: Math.exp, floor: Math.floor, ceil: Math.ceil,
    round: Math.round, sign: Math.sign, min: Math.min, max: Math.max, pow: Math.pow, mod: (a, b) => ((a % b) + b) % b},
  cst: {pi: Math.PI, e: Math.E},
  res: new Set(['x', 'y', 'z', 'u', 'v', 't']),   // names that are variables of the picture, not sliders
  get: n => env => env[n],
  par: n => env => env.p[n]
};
const G_CMP = {'<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b + 1e-12, '>=': (a, b) => a >= b - 1e-12, '=': (a, b) => Math.abs(a - b) < 1e-9};
const cxMul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cxDiv = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const cxExp = a => { const r = Math.exp(a[0]); return [r * Math.cos(a[1]), r * Math.sin(a[1])]; };
const cxLog = a => [Math.log(Math.hypot(a[0], a[1])), Math.atan2(a[1], a[0])];
const cxSin = a => [Math.sin(a[0]) * Math.cosh(a[1]), Math.cos(a[0]) * Math.sinh(a[1])];
const cxCos = a => [Math.cos(a[0]) * Math.cosh(a[1]), -Math.sin(a[0]) * Math.sinh(a[1])];
const cxSinh = a => [Math.sinh(a[0]) * Math.cos(a[1]), Math.cosh(a[0]) * Math.sin(a[1])];
const cxCosh = a => [Math.cosh(a[0]) * Math.cos(a[1]), Math.sinh(a[0]) * Math.sin(a[1])];
const cxPow = (a, b) => {
  if (b[1] === 0 && Number.isInteger(b[0]) && Math.abs(b[0]) <= 32) {   // whole powers by repeated multiplication
    let n = Math.abs(b[0]), r = [1, 0], base = a;
    while (n) { if (n & 1) r = cxMul(r, base); base = cxMul(base, base); n >>= 1; }
    return b[0] < 0 ? cxDiv([1, 0], r) : r;
  }
  if (a[0] === 0 && a[1] === 0) return [0, 0];
  return cxExp(cxMul(b, cxLog(a)));
};
const G_CPLX = {
  num: n => [n, 0], add: (a, b) => [a[0] + b[0], a[1] + b[1]], sub: (a, b) => [a[0] - b[0], a[1] - b[1]], mul: cxMul, div: cxDiv, neg: a => [-a[0], -a[1]], pow: cxPow,
  fn: {exp: cxExp, ln: cxLog, log: cxLog, sin: cxSin, cos: cxCos, tan: a => cxDiv(cxSin(a), cxCos(a)), sinh: cxSinh, cosh: cxCosh, tanh: a => cxDiv(cxSinh(a), cxCosh(a)),
    sqrt: a => { const r = Math.hypot(a[0], a[1]), im = Math.sqrt(Math.max(0, (r - a[0]) / 2)); return [Math.sqrt((r + a[0]) / 2), a[1] < 0 ? -im : im]; },
    asin: a => { const q = G_CPLX.fn.sqrt(G_CPLX.sub([1, 0], cxMul(a, a))), l = cxLog([q[0] - a[1], q[1] + a[0]]); return [l[1], -l[0]]; },
    acos: a => { const w = G_CPLX.fn.asin(a); return [Math.PI / 2 - w[0], -w[1]]; },
    atan: a => { const p = cxLog([1 + a[1], -a[0]]), q = cxLog([1 - a[1], a[0]]); return [-(p[1] - q[1]) / 2, (p[0] - q[0]) / 2]; },
    abs: a => [Math.hypot(a[0], a[1]), 0], conj: a => [a[0], -a[1]], re: a => [a[0], 0], im: a => [a[1], 0], arg: a => [Math.atan2(a[1], a[0]), 0]},
  cst: {pi: [Math.PI, 0], e: [Math.E, 0], i: [0, 1]},
  res: new Set(['z']),
  get: n => env => env[n],
  par: n => env => [env.p[n], 0]
};

// A small, safe expression parser (no eval). Returns {f: env => value, vars: slider letters, used: picture variables}
function gCompile(src, alg = G_REAL) {
  const s = String(src).trim().replace(/−/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/≤/g, '<=').replace(/≥/g, '>=');
  if (!s) throw new Error('empty');
  const toks = [], re = /\s*(?:(\d+\.?\d*|\.\d+)|([A-Za-z]+)|(.))/y;
  let m;
  while (re.lastIndex < s.length && (m = re.exec(s))) {
    if (m[1] !== undefined) toks.push({n: parseFloat(m[1])});
    else if (m[2]) {
      const lo = m[2].toLowerCase();
      if (G_OWN(alg.fn, lo) || G_OWN(alg.cst, lo)) toks.push({id: lo});
      else for (const ch of m[2]) toks.push({id: ch});   // "ax" means a*x
    } else if (/[-+*\/^(),{}:<>=|]/.test(m[3])) toks.push({op: m[3]});
    else throw new Error('unknown symbol “' + m[3] + '”');
  }
  let i = 0; const vars = new Set(), used = new Set();
  const isOp = c => toks[i] && toks[i].op === c;
  const expr = () => {
    let a = term();
    while (isOp('+') || isOp('-')) { const o = toks[i++].op, r = term(), l = a; a = o === '+' ? v => alg.add(l(v), r(v)) : v => alg.sub(l(v), r(v)); }
    return a;
  };
  const term = () => {
    let a = unary();
    for (;;) {
      const t = toks[i]; if (!t) break;
      if (t.op === '*' || t.op === '/') { i++; const r = unary(), l = a, mul = t.op === '*'; a = mul ? v => alg.mul(l(v), r(v)) : v => alg.div(l(v), r(v)); }
      else if (t.n !== undefined || t.id || t.op === '(') { const r = unary(), l = a; a = v => alg.mul(l(v), r(v)); }   // implicit multiplication
      else break;
    }
    return a;
  };
  const unary = () => {
    if (isOp('-')) { i++; const a = unary(); return v => alg.neg(a(v)); }
    if (isOp('+')) { i++; return unary(); }
    return power();
  };
  const power = () => {
    const l = primary();
    if (isOp('^')) { i++; const e = unary(); return v => alg.pow(l(v), e(v)); }
    return l;
  };
  const need = c => { if (!isOp(c)) throw new Error('missing ' + c); i++; };
  // a value, or a condition such as 0 <= x < 3
  const cond = () => {
    let a = expr(); const tests = [];
    while (isOp('<') || isOp('>') || isOp('=')) {
      let o = toks[i++].op; if (o !== '=' && isOp('=')) { i++; o += '='; }
      const l = a, r = expr(), cmp = G_CMP[o]; tests.push(v => cmp(l(v), r(v))); a = r;
    }
    return {a, test: tests.length ? v => tests.every(t => t(v)) : null};
  };
  // {cond: value, cond: value, otherwise}
  const piecewise = () => {
    const parts = [];
    do {
      const c = cond();
      if (!c.test) { parts.push([null, c.a]); continue; }
      let val = () => 1; if (isOp(':')) { i++; val = expr(); }
      parts.push([c.test, val]);
    } while (isOp(',') && ++i);
    need('}');
    return v => {
      for (let k = 0; k < parts.length; k++) if (!parts[k][0] || parts[k][0](v)) { const r = parts[k][1](v); v.br = k; return r; }
      v.br = -1; return NaN;
    };
  };
  const primary = () => {
    const t = toks[i++]; if (!t) throw new Error('the formula ends too early');
    if (t.n !== undefined) { const n = alg.num(t.n); return () => n; }
    if (t.op === '(') { const a = expr(); if (!isOp(')')) throw new Error('missing )'); i++; return a; }
    if (t.op === '|') { const a = expr(); need('|'); return v => alg.fn.abs(a(v)); }
    if (t.op === '{' && alg === G_REAL) return piecewise();
    if (t.id) {
      if (G_OWN(alg.fn, t.id)) {
        const f = alg.fn[t.id], args = [];
        if (isOp('(')) {
          i++;
          if (!isOp(')')) { do { args.push(expr()); } while (isOp(',') && ++i); }
          if (!isOp(')')) throw new Error('missing )'); i++;
        } else args.push(unary());
        return args.length === 1 ? (a0 => v => f(a0(v)))(args[0]) : v => f(...args.map(a => a(v)));
      }
      if (G_OWN(alg.cst, t.id)) { const k = alg.cst[t.id]; return () => k; }
      if (alg.res.has(t.id)) { used.add(t.id); return alg.get(t.id); }
      vars.add(t.id); return alg.par(t.id);
    }
    throw new Error('unexpected “' + t.op + '”');
  };
  const f = expr();
  if (i < toks.length) throw new Error('unexpected “' + (toks[i].op || toks[i].id || toks[i].n) + '”');
  return {f, vars, used};
}
function gSplitTop(s) {
  const out = []; let depth = 0, last = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(' || s[i] === '{') depth++;
    else if (s[i] === ')' || s[i] === '}') { if (--depth < 0) return [s]; }
    else if (s[i] === ',' && depth === 0) { out.push(s.slice(last, i)); last = i + 1; }
  }
  out.push(s.slice(last));
  return out;
}
const gParts = (s, n) => (s[0] === '(' && s[s.length - 1] === ')') ? (p => p.length === n ? p : null)(gSplitTop(s.slice(1, -1))) : null;

// One typed line -> {k: kind of line, cs: compiled parts}
// trailing {conditions} restrict where a line is drawn
function gPeel(s) {
  s = String(s || '').trim(); const cons = []; let m;
  while ((m = s.match(/\{([^{}:]*[<>=≤≥][^{}:]*)\}\s*$/))) { cons.unshift(m[1]); s = s.slice(0, m.index).trim(); }
  return [s, cons];
}
// the first =, <, >, <=, >= that is outside all brackets
function gRel(s) {
  for (let i = 0, d = 0; i < s.length; i++) {
    if ('({'.includes(s[i])) d++;
    else if (')}'.includes(s[i])) d--;
    else if (!d && '<>=≤≥'.includes(s[i])) {
      const two = '<>'.includes(s[i]) && s[i + 1] === '=';
      const op = two ? s[i] + '=' : s[i] === '≤' ? '<=' : s[i] === '≥' ? '>=' : s[i];
      return {op, l: s.slice(0, i).trim(), r: s.slice(i + (two ? 2 : 1)).trim()};
    }
  }
  return null;
}
const gWith = fn => s => { const [body, cons] = gPeel(s), it = fn(body); it.w = cons.map(c => gCompile('{' + c + '}')); return it; };
const gPass = (it, env) => it.w.every(c => c.f(env) === 1);
// ---------- vector calculus lines, typed as "name: a, b, …" ----------
const VC_N = {2: {field: [2], contour: [1], grad: [1], probe: [2, 4], line: [2], path: [5]}, 3: {field: [3], scalar: [1], probe: [3, 6], surf: [3], path: [7]}};
function vcItem(s, dim) {
  const m = String(s || '').trim().match(/^(field|contour|grad|probe|line|path|scalar|surf)\s*:\s*(.+)$/i);
  if (!m) return null;
  const k = m[1].toLowerCase(), parts = gSplitTop(m[2]), n = VC_N[dim][k];
  if (!n || !n.includes(parts.length)) throw new Error(k + ': wrong kind of figure or number of entries (see Help)');
  return {k, cs: parts.map(p => gCompile(p))};
}
const vcAt = (c, env, p) => { env.x = p[0]; env.y = p[1]; env.z = p[2] || 0; return c.f(env); };
const vcF = (it, env, p) => it.cs.map(c => vcAt(c, env, p));
// partial derivative of compiled formula c in direction i (central difference)
const vcD = (c, env, p, i) => { const h = 1e-5, a = p.slice(), b = p.slice(); a[i] += h; b[i] -= h; return (vcAt(c, env, a) - vcAt(c, env, b)) / (2 * h); };
const vcNum = v => Number.isFinite(v) ? String(+(Math.abs(v) < 1e-7 ? 0 : v).toFixed(4)) : 'undefined';
const vcVec = v => '(' + v.map(vcNum).join(', ') + ')';
const vcDot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const vcCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// the nearest field or scalar function above this line
const vcTarget = (items, it) => items.slice(0, items.indexOf(it)).reverse().find(x => ['field', 'contour', 'grad', 'scalar'].includes(x.k));

// trajectory dr/dt = F(r), Runge-Kutta
function vcPath(it, env, dim) {
  const start = it.cs.slice(dim, 2 * dim).map(c => c.f(env)), T = Math.min(100, Math.max(0, it.cs[2 * dim].f(env) || 0));
  const F = p => it.cs.slice(0, dim).map(c => vcAt(c, env, p)), go = (p, k, h) => p.map((x, i) => x + h * k[i]);
  const N = Math.ceil(T * 40), h = N ? T / N : 0, out = [start];
  for (let j = 0, p = start; j < N; j++) {
    const a = F(p), b = F(go(p, a, h / 2)), c = F(go(p, b, h / 2)), d = F(go(p, c, h));
    p = p.map((x, i) => x + h / 6 * (a[i] + 2 * b[i] + 2 * c[i] + d[i]));
    if (!p.every(x => Number.isFinite(x) && Math.abs(x) < 1e4)) break;
    out.push(p);
  }
  return out;
}

// text results for probe, line and surf
function vcText(items, it, env, dim) {
  const tg = vcTarget(items, it);
  if (it.k === 'probe') {
    if (!tg) return ['probe: put a field, contour, grad or scalar line above it'];
    const v = it.cs.map(c => c.f(env)), p = v.slice(0, dim), d = v.slice(dim), L = Math.hypot(...d);
    if (tg.k === 'field') {
      const J = tg.cs.map(c => p.map((_, i) => vcD(c, env, p, i)));
      const div = J.reduce((s, r, i) => s + r[i], 0);
      const curl = dim === 2 ? vcNum(J[1][0] - J[0][1]) : vcVec([J[2][1] - J[1][2], J[0][2] - J[2][0], J[1][0] - J[0][1]]);
      return ['At ' + vcVec(p) + ': F = ' + vcVec(vcF(tg, env, p)), 'div F = ' + vcNum(div) + ',  curl F = ' + curl];
    }
    const g = p.map((_, i) => vcD(tg.cs[0], env, p, i));
    const out = ['At ' + vcVec(p) + ': f = ' + vcNum(vcAt(tg.cs[0], env, p)), 'partials (∂f/∂x, …) = grad f = ' + vcVec(g)];
    if (L) out.push('directional derivative = ' + vcNum(vcDot(g, d) / L), 'total differential df = ' + vcNum(vcDot(g, d)) + ' for step ' + vcVec(d));
    return out;
  }
  if (!tg) return [it.k + ': put a field or scalar line above it to integrate'];
  if (it.k === 'line') {
    const [a, b] = it.R, N = 1000, h = (b - a) / N, pt = t => { env.t = t; return it.cs.map(c => c.f(env)); };
    let work = 0, flux = 0, ds = 0;
    for (let i = 0; i < N; i++) {
      const p = pt(a + i * h), q = pt(a + (i + 1) * h), dr = [q[0] - p[0], q[1] - p[1]], mid = pt(a + (i + 0.5) * h);
      if (tg.k === 'field') { const F = vcF(tg, env, mid); work += vcDot(F, dr); flux += F[0] * dr[1] - F[1] * dr[0]; }
      else ds += vcAt(tg.cs[0], env, mid) * Math.hypot(...dr);
    }
    return tg.k === 'field' ? ['∫ F·dr = ' + vcNum(work), 'flux ∫ F·n ds = ' + vcNum(flux) + '  (n to the right of travel)'] : ['∫ f ds = ' + vcNum(ds)];
  }
  const [u0, u1, v0, v1] = it.R, N = 80, du = (u1 - u0) / N, dv = (v1 - v0) / N;
  const pt = (u, v) => { env.u = u; env.v = v; return it.cs.map(c => c.f(env)); };
  let sum = 0, area = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const u = u0 + (i + 0.5) * du, v = v0 + (j + 0.5) * dv, h = 1e-5;
    const diff = (a, b) => a.map((x, k) => (x - b[k]) / (2 * h));
    const n = vcCross(diff(pt(u + h, v), pt(u - h, v)), diff(pt(u, v + h), pt(u, v - h))), p = pt(u, v), dA = Math.hypot(...n) * du * dv;
    area += dA;
    sum += tg.k === 'field' ? vcDot(vcF(tg, env, p), n) * du * dv : vcAt(tg.cs[0], env, p) * dA;
  }
  return [(tg.k === 'field' ? 'flux ∬ F·n dS = ' : '∬ f dS = ') + vcNum(sum), 'surface area = ' + vcNum(area)];
}
function vcWrite(c, lines, fg) {
  c.save(); c.font = '13px sans-serif'; c.fillStyle = fg;
  lines.forEach((s, i) => c.fillText(s, 8, 18 + 17 * i));
  c.restore();
}
function vcArrow(c, x, y, dx, dy) {
  const a = Math.atan2(dy, dx), ex = x + dx, ey = y + dy;
  c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey);
  [a + 2.6, a - 2.6].forEach(b => { c.moveTo(ex, ey); c.lineTo(ex + 5 * Math.cos(b), ey + 5 * Math.sin(b)); });
  c.stroke();
}

function gItem2(s) {
  const vc = vcItem(s, 2); if (vc) return vc;
  s = String(s || '').trim(); let m, p;
  const q = gRel(s);
  if (q) {
    if (q.op === '=') {
      const L = q.l.toLowerCase(), c = gCompile(q.r);
      if (/^(y|f\s*\(\s*x\s*\))$/.test(L) && !c.used.has('y')) return {k: 'f', cs: [c]};
      if (L === 'x' && !c.used.has('x') && !c.used.has('y')) return {k: 'v', cs: [c]};
      if (L === 'r') return {k: 'r', cs: [c]};
    }
    return {k: 'rel', op: q.op, cs: [gCompile(q.l), gCompile(q.r)]};
  }
  if ((p = gParts(s, 2))) { const cs = p.map(x => gCompile(x)); return {k: cs.some(c => c.used.has('t')) ? 'pt' : 'p', cs}; }
  return {k: 'f', cs: [gCompile(s)]};
}
function gItem3(s) {
  const vc = vcItem(s, 3); if (vc) return vc;
  s = String(s || '').trim(); let m, p;
  if ((m = s.match(/^z\s*=\s*(.+)$/i))) return {k: 'zs', cs: [gCompile(m[1])]};
  if ((p = gParts(s, 3))) {
    const cs = p.map(x => gCompile(x)), has = n => cs.some(c => c.used.has(n));
    return {k: has('u') || has('v') ? 'ps' : has('t') ? 'pc' : 'pp', cs};
  }
  return {k: 'zs', cs: [gCompile(s)]};
}
const gItemC = s => ({k: 'c', cs: [gCompile(String(s || '').trim().replace(/^(?:f\s*\(\s*z\s*\)|w)\s*=\s*/i, ''), G_CPLX)]});

// A range such as "2*pi" typed in a box
function gConstVal(str, def) {
  str = String(str ?? '').trim();
  if (!str) return def;
  const c = gCompile(str);
  if (c.vars.size || c.used.size) throw new Error('a range must be a plain number such as 2*pi');
  const v = c.f({x: 0, y: 0, u: 0, v: 0, t: 0, p: {}});
  if (!Number.isFinite(v)) throw new Error('bad range');
  return v;
}
const G_DEF_R = {r: [0, G_2PI], pt: [0, G_2PI], ps: [0, G_2PI, 0, G_2PI], pc: [0, G_2PI], line: [0, G_2PI], surf: [0, Math.PI, 0, G_2PI]};

function gBuild(g) {
  const k = g.k === '3d' || g.k === 'cx' ? g.k : '2d';
  const items = [], vars = new Set(), errs = [];
  (Array.isArray(g.e) ? g.e : []).forEach((e, i) => {
    if (!e || !String(e.s || '').trim()) return;
    if (k === 'cx' && items.length) return;   // one function per complex picture
    try {
      const it = k === '2d' ? gWith(gItem2)(e.s) : k === '3d' ? gWith(gItem3)(e.s) : gItemC(e.s);
      it.col = gColor(e.c);
      it.label = String(e.label ?? e.s);
      it.R = (G_DEF_R[it.k] || []).slice();
      (Array.isArray(e.r) ? e.r : []).slice(0, 4).forEach((str, j) => { if (String(str ?? '').trim() && j < 4) it.R[j] = gConstVal(str, it.R[j]); });
      if (it.R.length >= 2 && !(it.R[0] < it.R[1])) throw new Error('the first range must go from a smaller to a larger number');
      if (it.R.length >= 4 && !(it.R[2] < it.R[3])) throw new Error('the v range must go from a smaller to a larger number');
      it.cs.concat(it.w || []).forEach(c => c.vars.forEach(v => vars.add(v)));
      items.push(it);
    } catch (err) { errs.push('Line ' + (i + 1) + ': ' + err.message); }
  });
  return {k, items, vars: [...vars].sort(), errs};
}

// 3D: turn every line into small flat pieces (quads, line segments, dots) in data coordinates
function gMeshAll(built, vals, g) {
  const out = [], env = {x: 0, y: 0, z: 0, u: 0, v: 0, t: 0, p: vals};
  const notes = [];
  const pass = (it, a, b, c) => { env.x = a; env.y = b; env.z = c; return gPass(it, env); };
  const w = Array.isArray(g.w) && g.w.length === 4 && g.w.every(Number.isFinite) && g.w[0] < g.w[1] && g.w[2] < g.w[3] ? g.w : [-5, 5, -5, 5];
  const zr = Array.isArray(g.z) && g.z.length === 2 && g.z.every(Number.isFinite) && g.z[0] < g.z[1] ? g.z : [-Infinity, Infinity];
  const ok = (a, b, c) => Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c) && Math.abs(a) < 1e6 && Math.abs(b) < 1e6 && Math.abs(c) < 1e6;
  const quads = (P, rgb) => {
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < P[i].length - 1; j++) {
      const a = P[i][j], b = P[i + 1][j], c = P[i + 1][j + 1], d = P[i][j + 1];
      if (a && b && c && d) out.push({t: 'q', p: [a, b, c, d], rgb});
    }
  };
  built.items.forEach(it => {
    const rgb = gRgb(it.col), cs = it.cs, first = out.length, firstNote = notes.length;
    const seg = (a, b) => out.push({t: 'l', p: [a, b], rgb});
    if (it.k === 'field') {
      const N = 6, L = [], gap = Math.min(w[1] - w[0], w[3] - w[2]) / (N - 1);
      const z0 = Number.isFinite(zr[0]) ? zr[0] : w[0], z1 = Number.isFinite(zr[1]) ? zr[1] : w[1];
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
        const p = [w[0] + (w[1] - w[0]) * i / (N - 1), w[2] + (w[3] - w[2]) * j / (N - 1), z0 + (z1 - z0) * k / (N - 1)];
        const v = vcF(it, env, p), m = Math.hypot(...v);
        if (ok(...v) && m > 1e-9) L.push([p, v, m]);
      }
      const top = Math.max(...L.map(a => a[2]));
      L.forEach(([p, v, m]) => {
        const len = gap * (0.25 + 0.55 * Math.sqrt(m / top)), q = p.map((x, i) => x + v[i] / m * len);
        seg(p, q); out.push({t: 'd', p: q, rgb, r: 2.5});
      });
    } else if (it.k === 'path') {
      const P = vcPath(it, env, 3);
      for (let i = 1; i < P.length; i++) seg(P[i - 1], P[i]);
      out.push({t: 'd', p: P[P.length - 1], rgb});
    } else if (it.k === 'probe') {
      const p = cs.slice(0, 3).map(c => c.f(env));
      if (ok(...p)) out.push({t: 'd', p, rgb});
      notes.push(...vcText(built.items, it, env, 3));
    } else if (it.k === 'zs') {
      const N = 44, P = [];
      for (let i = 0; i <= N; i++) {
        P[i] = []; env.x = w[0] + (w[1] - w[0]) * i / N;
        for (let j = 0; j <= N; j++) {
          env.y = w[2] + (w[3] - w[2]) * j / N;
          const z = cs[0].f(env);
          P[i][j] = Number.isFinite(z) && z >= zr[0] && z <= zr[1] && pass(it, env.x, env.y, z) ? [env.x, env.y, z] : null;
        }
      }
      quads(P, rgb);
    } else if (it.k === 'ps' || it.k === 'surf') {
      if (it.k === 'surf') notes.push(...vcText(built.items, it, env, 3));
      const N1 = 56, N2 = 40, P = [];
      for (let i = 0; i <= N1; i++) {
        P[i] = []; env.u = it.R[0] + (it.R[1] - it.R[0]) * i / N1;
        for (let j = 0; j <= N2; j++) {
          env.v = it.R[2] + (it.R[3] - it.R[2]) * j / N2;
          const a = cs[0].f(env), b = cs[1].f(env), c = cs[2].f(env);
          P[i][j] = ok(a, b, c) && pass(it, a, b, c) ? [a, b, c] : null;
        }
      }
      quads(P, rgb);
    } else if (it.k === 'pc') {
      const N = 600; let prev = null;
      for (let i = 0; i <= N; i++) {
        env.t = it.R[0] + (it.R[1] - it.R[0]) * i / N;
        const a = cs[0].f(env), b = cs[1].f(env), c = cs[2].f(env), q = ok(a, b, c) && pass(it, a, b, c) ? [a, b, c] : null;
        if (q && prev) out.push({t: 'l', p: [prev, q], rgb});
        prev = q;
      }
    } else if (it.k === 'pp') {
      const a = cs[0].f(env), b = cs[1].f(env), c = cs[2].f(env);
      if (ok(a, b, c) && pass(it, a, b, c)) out.push({t: 'd', p: [a, b, c], rgb});
    }
    if (it.off) { for (let i = first; i < out.length; i++) out[i].off = true; notes.length = firstNote; }
  });
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  out.forEach(pr => (pr.t === 'd' ? [pr.p] : pr.p).forEach(p => { for (let i = 0; i < 3; i++) { if (p[i] < lo[i]) lo[i] = p[i]; if (p[i] > hi[i]) hi[i] = p[i]; } }));
  return {prims: out, lo, hi, notes};
}
/*PURE-END*/

// ---------- drawing ----------
function gSetup(cv) {
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H) return null;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  return {c, W, H};
}
const gNice = r => { const p = Math.pow(10, Math.floor(Math.log10(r))), f = r / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; };
function gGrid(c, W, H, view, fg, X, Y) {
  const gx = gNice((view.x1 - view.x0) / 8), gy = gNice((view.y1 - view.y0) / 6);
  const lab = n => String(+n.toPrecision(6));
  c.font = '12px sans-serif'; c.fillStyle = fg; c.strokeStyle = fg; c.lineWidth = 1;
  const ax = Math.min(H - 4, Math.max(14, Y(0) + 14)), ay = Math.min(W - 24, Math.max(4, X(0) + 4));
  for (let k = Math.ceil(view.x0 / gx); k * gx <= view.x1; k++) {
    const x = k * gx; c.globalAlpha = 0.13; c.beginPath(); c.moveTo(Math.round(X(x)) + .5, 0); c.lineTo(Math.round(X(x)) + .5, H); c.stroke();
    if (k) { c.globalAlpha = 0.75; c.fillText(lab(x), X(x) + 3, ax); }
  }
  for (let k = Math.ceil(view.y0 / gy); k * gy <= view.y1; k++) {
    const y = k * gy; c.globalAlpha = 0.13; c.beginPath(); c.moveTo(0, Math.round(Y(y)) + .5); c.lineTo(W, Math.round(Y(y)) + .5); c.stroke();
    if (k) { c.globalAlpha = 0.75; c.fillText(lab(y), ay, Y(y) - 3); }
  }
  c.globalAlpha = 0.7; c.lineWidth = 1.6; c.beginPath();
  if (view.y0 < 0 && view.y1 > 0) { c.moveTo(0, Y(0)); c.lineTo(W, Y(0)); }
  if (view.x0 < 0 && view.x1 > 0) { c.moveTo(X(0), 0); c.lineTo(X(0), H); }
  c.stroke(); c.globalAlpha = 1;
}

// names at the ends of the two axes
function gAxisNames(c, W, H, fg, X, Y, nx, ny) {
  const rgb = String(fg).match(/\d+/g) || [0, 0, 0], light = +rgb[0] + +rgb[1] + +rgb[2] > 380;
  const put = (t, x, y) => { c.strokeText(t, x, y); c.fillText(t, x, y); };
  c.save(); c.font = 'italic bold 16px serif'; c.fillStyle = fg; c.strokeStyle = light ? '#000' : '#fff'; c.lineWidth = 3; c.lineJoin = 'round';
  const y0 = Math.max(22, Math.min(H - 8, Y(0) - 7)), x0 = Math.max(40, Math.min(W - 60, X(0)));
  c.textAlign = 'right'; put(nx, W - (y0 < 140 ? 48 : 8), y0); put(ny, x0 - 8, 18);
  c.restore();
}

// polar grid: circles of constant r and rays of constant angle
const G_ANGLES = ['0', 'π/6', 'π/3', 'π/2', '2π/3', '5π/6', 'π', '7π/6', '4π/3', '3π/2', '5π/3', '11π/6'];
function gPolarGrid(c, W, H, view, fg, X, Y) {
  const ox = X(0), oy = Y(0), s = W / (view.x1 - view.x0), step = gNice((view.y1 - view.y0) / 8);
  const far = Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => Math.hypot(x - ox, y - oy)));
  const near = Math.hypot(Math.max(0, -ox, ox - W), Math.max(0, -oy, oy - H));
  c.save();
  c.strokeStyle = c.fillStyle = fg; c.lineWidth = 1; c.font = '12px sans-serif';
  for (let k = Math.max(1, Math.floor(near / (step * s))); k * step * s <= far; k++) {
    const R = k * step * s;
    c.globalAlpha = 0.18; c.beginPath(); c.arc(ox, oy, R, 0, G_2PI); c.stroke();
    c.globalAlpha = 0.75; c.fillText(String(+(k * step).toPrecision(6)), ox + R + 3, oy + 14);
  }
  G_ANGLES.forEach((name, i) => {
    const a = i * Math.PI / 6, dx = Math.cos(a), dy = -Math.sin(a);
    c.globalAlpha = i % 3 ? 0.18 : 0.6;
    c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + far * dx, oy + far * dy); c.stroke();
    if (ox < 0 || ox > W || oy < 0 || oy > H) return;
    // the angle is written where the ray meets the edge of the picture
    const to = (p, d, size) => d > 1e-9 ? (size - p) / d : d < -1e-9 ? -p / d : Infinity;
    const t = Math.min(to(ox, dx, W), to(oy, dy, H)) - 20;
    if (t < 20) return;
    let x = ox + t * dx, y = oy + t * dy;
    if (y < 130) x = Math.min(x, W - 66);   // clear of the zoom buttons
    c.globalAlpha = 0.95; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 13px serif';
    c.fillText(name, x, i ? y : y - 10);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.font = '12px sans-serif';
  });
  c.globalAlpha = 0.95; c.font = 'italic bold 16px serif';
  c.fillText('r', Math.max(8, Math.min(W - 60, ox + (view.y1 - view.y0) * 0.18 * s)), Math.max(18, Math.min(H - 8, oy - 7)));
  c.restore();
}

// 2D: functions, vertical lines, points, polar and parametric curves
function gDraw2(cv, built, view, vals, fg) {
  const s = gSetup(cv); if (!s) return;
  const {c, W, H} = s;
  // a graph made only of polar curves gets a polar grid, with the same scale both ways
  const polar = built.items.length > 0 && built.items.every(it => it.k === 'r');
  if (polar) {
    const k = Math.min(W / (view.x1 - view.x0), H / (view.y1 - view.y0));
    const mx = (view.x0 + view.x1) / 2, my = (view.y0 + view.y1) / 2;
    Object.assign(view, {x0: mx - W / k / 2, x1: mx + W / k / 2, y0: my - H / k / 2, y1: my + H / k / 2});
  }
  const sx = W / (view.x1 - view.x0), sy = H / (view.y1 - view.y0);
  const X = x => (x - view.x0) * sx, Y = y => H - (y - view.y0) * sy;
  (polar ? gPolarGrid : gGrid)(c, W, H, view, fg, X, Y);
  const env = {x: 0, y: 0, z: 0, u: 0, v: 0, t: 0, p: vals};
  const keep = (it, x, y) => { env.x = x; env.y = y; return Number.isFinite(x) && Number.isFinite(y) && gPass(it, env); };
  const line = (N, at) => {   // draws a curve through at(0..N), lifting the pen where it is undefined or jumps
    c.beginPath(); let pen = false, px = 0, py = 0, br;
    for (let i = 0; i <= N; i++) {
      const q = at(i); if (!q) { pen = false; continue; }
      if (q[2] !== br) { pen = false; br = q[2]; }   // never join two different pieces
      const a = X(q[0]), b = Y(q[1]);
      if (!isFinite(a) || !isFinite(b) || Math.abs(a) > 1e7 || Math.abs(b) > 1e7) { pen = false; continue; }
      if (!pen || Math.hypot(a - px, b - py) > Math.max(W, H) * 1.5) c.moveTo(a, b); else c.lineTo(a, b);
      pen = true; px = a; py = b;
    }
    c.stroke();
  };
  // y = f(x), with open and closed endpoints where a piece starts, stops or jumps
  const fun = it => {
    const at = x => {
      env.x = x; env.br = 0; const y = it.cs[0].f(env), br = env.br; env.y = y;
      const ok = Number.isFinite(y) && Math.abs(y) < 1e9 && gPass(it, env);
      return {x, y, ok, key: ok ? br : 'no'};
    };
    const n = Math.ceil(W), pts = [], ends = [];
    for (let i = 0; i <= n; i++) pts.push(at(view.x0 + (view.x1 - view.x0) * i / n));
    line(n, i => pts[i].ok ? [pts[i].x, pts[i].y, pts[i].key] : null);
    for (let i = 1; i <= n; i++) {
      let a = pts[i - 1], b = pts[i];
      if (a.key === b.key) continue;
      for (let k = 0; k < 40; k++) { const m = at((a.x + b.x) / 2); if (m.key === a.key) a = m; else b = m; }
      if (a.ok && b.ok && Math.abs(a.y - b.y) < 1e-4) continue;   // the pieces meet
      const exact = at(+((a.x + b.x) / 2).toFixed(7));
      [a, b].forEach(e => { if (e.ok) ends.push([e, exact.ok && Math.abs(exact.y - e.y) < 1e-4]); });
    }
    ends.sort((p, q) => p[1] - q[1]).forEach(([e, solid]) => {
      c.beginPath(); c.arc(X(e.x), Y(e.y), 4.5, 0, Math.PI * 2);
      c.fillStyle = solid ? it.col : '#fff'; c.fill(); c.stroke();
    });
  };
  // equations like x^2+y^2=9 and shaded inequalities like y <= 2x+1
  const region = it => {
    const step = 4, nx = Math.ceil(W / step), ny = Math.ceil(H / step), G = [];
    const xAt = px => view.x0 + px / sx, yAt = py => view.y0 + (H - py) / sy;
    const g = (x, y) => { env.x = x; env.y = y; return it.cs[0].f(env) - it.cs[1].f(env); };
    for (let i = 0; i <= nx; i++) { G[i] = []; for (let j = 0; j <= ny; j++) G[i][j] = g(xAt(i * step), yAt(j * step)); }
    if (it.op !== '=') {
      c.globalAlpha = 0.2;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x = xAt((i + .5) * step), y = yAt((j + .5) * step);
        if (G_CMP[it.op](g(x, y), 0) && keep(it, x, y)) c.fillRect(i * step, j * step, step, step);
      }
      c.globalAlpha = 1;
    }
    const strict = it.op === '<' || it.op === '>';
    c.beginPath();
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const K = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], P = [];
      K.forEach((a, k) => {
        const b = K[(k + 1) % 4], u = G[a[0]][a[1]], v = G[b[0]][b[1]];
        if (Number.isFinite(u) && Number.isFinite(v) && (u > 0) !== (v > 0)) { const t = u / (u - v); P.push([(a[0] + (b[0] - a[0]) * t) * step, (a[1] + (b[1] - a[1]) * t) * step]); }
      });
      for (let k = 0; k + 1 < P.length; k += 2) {
        const mx = (P[k][0] + P[k + 1][0]) / 2, my = (P[k][1] + P[k + 1][1]) / 2;
        if (strict && Math.floor((mx + my) / 8) % 2) continue;   // dashed: boundary not included
        if (!keep(it, xAt(mx), yAt(my))) continue;
        c.moveTo(P[k][0], P[k][1]); c.lineTo(P[k + 1][0], P[k + 1][1]);
      }
    }
    c.stroke();
  };
  const notes = [];
  const arrows = (col, F) => {
    const gap = 34, L = [];
    for (let px = gap / 2; px < W; px += gap) for (let py = gap / 2; py < H; py += gap) {
      const v = F([view.x0 + px / sx, view.y1 - py / sy]), dx = v[0] * sx, dy = -v[1] * sy, m = Math.hypot(dx, dy);
      if (Number.isFinite(m) && m > 1e-9) L.push([px, py, dx, dy, m]);
    }
    const top = Math.max(...L.map(a => a[4]));
    c.strokeStyle = col; c.lineWidth = 1.4;
    L.forEach(([px, py, dx, dy, m]) => { const k = gap * (0.3 + 0.6 * Math.sqrt(m / top)) / m; vcArrow(c, px - dx * k / 2, py - dy * k / 2, dx * k, dy * k); });
  };
  const contours = it => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i <= 30; i++) for (let j = 0; j <= 30; j++) {
      const z = vcAt(it.cs[0], env, [view.x0 + (view.x1 - view.x0) * i / 30, view.y0 + (view.y1 - view.y0) * j / 30]);
      if (Number.isFinite(z)) { lo = Math.min(lo, z); hi = Math.max(hi, z); }
    }
    if (!(hi > lo)) return;
    const d = gNice((hi - lo) / 10), levels = [];
    for (let k = Math.ceil(lo / d); k * d <= hi && levels.length < 30; k++) {
      const z = +(k * d).toPrecision(8); levels.push(z);
      c.lineWidth = 1.5; c.strokeStyle = 'hsl(' + (240 - 240 * (z - lo) / (hi - lo)) + ',70%,45%)';
      region({op: '=', cs: [it.cs[0], {f: () => z}], w: it.w});
    }
    notes.push('contour levels: ' + levels[0] + ' to ' + levels[levels.length - 1] + ', step ' + +d.toPrecision(3) + ' (blue low, red high)');
  };
  built.items.forEach(it => {
    if (it.off) return;
    c.strokeStyle = c.fillStyle = it.col; c.lineWidth = 2.4; c.lineJoin = 'round';
    try {
      if (it.k === 'field') arrows(it.col, p => vcF(it, env, p));
      else if (it.k === 'contour') contours(it);
      else if (it.k === 'grad') { contours(it); arrows(it.col, p => [vcD(it.cs[0], env, p, 0), vcD(it.cs[0], env, p, 1)]); }
      else if (it.k === 'path') {
        const P = vcPath(it, env, 2), end = P[P.length - 1];
        line(P.length - 1, i => P[i]);
        c.beginPath(); c.arc(X(end[0]), Y(end[1]), 6, 0, G_2PI); c.fill();
      } else if (it.k === 'probe') {
        const x = it.cs[0].f(env), y = it.cs[1].f(env);
        c.beginPath(); c.arc(X(x), Y(y), 5, 0, G_2PI); c.fill();
        notes.push(...vcText(built.items, it, env, 2));
      } else if (it.k === 'line') {
        line(600, i => { env.t = it.R[0] + (it.R[1] - it.R[0]) * i / 600; return it.cs.map(f => f.f(env)); });
        notes.push(...vcText(built.items, it, env, 2));
      }
      else if (it.k === 'rel') region(it);
      else if (it.k === 'f') fun(it);
      else if (it.k === 'v') {
        env.x = 0; const xv = it.cs[0].f(env), n = Math.ceil(H);
        line(n, i => { const y = view.y0 + (view.y1 - view.y0) * i / n; return keep(it, xv, y) ? [xv, y] : null; });
      } else if (it.k === 'p') {
        const a = it.cs[0].f(env), b = it.cs[1].f(env);
        if (keep(it, a, b)) { c.beginPath(); c.arc(X(a), Y(b), 5, 0, Math.PI * 2); c.fill(); }
      } else if (it.k === 'pt') {
        line(1200, i => { env.t = it.R[0] + (it.R[1] - it.R[0]) * i / 1200; const a = it.cs[0].f(env), b = it.cs[1].f(env); return keep(it, a, b) ? [a, b] : null; });
      } else if (it.k === 'r') {
        line(1200, i => { const t = it.R[0] + (it.R[1] - it.R[0]) * i / 1200; env.t = t; const r = it.cs[0].f(env); const x = r * Math.cos(t), y = r * Math.sin(t); return keep(it, x, y) ? [x, y] : null; });
      }
    } catch (e) {}
  });
  if (!polar) gAxisNames(c, W, H, fg, X, Y, 'x', 'y');
  vcWrite(c, notes, fg);
}

// 3D: a small software renderer (painter's algorithm), rotate by dragging
function gDraw3(cv, M, st, fg, opt) {
  const s = gSetup(cv); if (!s) return;
  const {c, W, H} = s;
  if (!M || !M.prims.length) { c.fillStyle = fg; c.globalAlpha = 0.6; c.font = '14px sans-serif'; c.fillText('Nothing to draw yet.', 12, 24); c.globalAlpha = 1; return; }
  const lo = M.lo, hi = M.hi, ctr = [0, 1, 2].map(i => (lo[i] + hi[i]) / 2);
  const R = Math.max(1e-9, ...[0, 1, 2].map(i => (hi[i] - lo[i]) / 2));   // one scale for all axes, so shapes keep their true form
  const ca = Math.cos(st.yaw), sa = Math.sin(st.yaw), ce = Math.cos(st.pitch), se = Math.sin(st.pitch);
  const T = p => {
    const x = (p[0] - ctr[0]) / R, y = (p[1] - ctr[1]) / R, z = (p[2] - ctr[2]) / R;
    const x1 = x * ca - y * sa, y1 = x * sa + y * ca;
    return [x1, y1 * se + z * ce, -y1 * ce + z * se];
  };
  const S = Math.min(W, H) * 0.36 * st.zoom, D = 6;
  const P2 = q => { const f = D / (D - q[2]); return [W / 2 + S * q[0] * f, H / 2 - S * q[1] * f]; };
  if (opt.ax) {
    c.lineWidth = 1.4; c.strokeStyle = fg; c.fillStyle = fg; c.font = '13px sans-serif';
    ['x', 'y', 'z'].forEach((nm, i) => {
      const a = [0, 0, 0], b = [0, 0, 0]; a[i] = Math.min(0, lo[i]); b[i] = Math.max(0, hi[i]);
      const pa = P2(T(a)), pb = P2(T(b));
      c.globalAlpha = 0.55; c.beginPath(); c.moveTo(pa[0], pa[1]); c.lineTo(pb[0], pb[1]); c.stroke();
      c.globalAlpha = 0.9; c.fillText(nm, pb[0] + 4, pb[1] - 4);
    });
    c.globalAlpha = 1;
  }
  const items = M.prims.filter(pr => !pr.off).map(pr => {
    const q = pr.t === 'd' ? [T(pr.p)] : pr.p.map(T);
    return {pr, q, z: q.reduce((a, b) => a + b[2], 0) / q.length};
  }).sort((a, b) => a.z - b.z);   // far pieces first
  const Ln = Math.hypot(-0.35, 0.55, 0.75), L = [-0.35 / Ln, 0.55 / Ln, 0.75 / Ln];
  const cl = v => Math.max(0, Math.min(255, Math.round(v)));
  c.lineJoin = 'round'; c.lineCap = 'round';
  items.forEach(({pr, q}) => {
    if (pr.t === 'q') {
      const u = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]], v = [q[3][0] - q[1][0], q[3][1] - q[1][1], q[3][2] - q[1][2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const sh = Math.abs((n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / (Math.hypot(n[0], n[1], n[2]) || 1));
      const k = 0.35 + 0.65 * sh, sp = Math.pow(sh, 12) * 70;
      const col = 'rgb(' + cl(pr.rgb[0] * k + sp) + ',' + cl(pr.rgb[1] * k + sp) + ',' + cl(pr.rgb[2] * k + sp) + ')';
      const p = q.map(P2);
      c.beginPath(); c.moveTo(p[0][0], p[0][1]); c.lineTo(p[1][0], p[1][1]); c.lineTo(p[2][0], p[2][1]); c.lineTo(p[3][0], p[3][1]); c.closePath();
      c.fillStyle = col; c.fill(); c.strokeStyle = col; c.lineWidth = 0.8; c.stroke();
      if (opt.wf) { c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 0.5; c.stroke(); }
    } else if (pr.t === 'l') {
      const a = P2(q[0]), b = P2(q[1]);
      c.strokeStyle = 'rgb(' + pr.rgb.join(',') + ')'; c.lineWidth = 3.4;
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    } else {
      const a = P2(q[0]);
      c.fillStyle = 'rgb(' + pr.rgb.join(',') + ')'; c.beginPath(); c.arc(a[0], a[1], pr.r || 5.5, 0, Math.PI * 2); c.fill();
    }
  });
}

// Complex: domain colouring (hue = argument, brightness = size: zeros dark, poles bright) or the image of a grid
function gHsl(h, s, l) {
  const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
function gDomainColour(w) {
  const re = w[0], im = w[1];
  if (!Number.isFinite(re) || !Number.isFinite(im)) return [70, 70, 70];
  const m = Math.hypot(re, im), h = (Math.atan2(im, re) / G_2PI + 1) % 1;
  let l = 0.15 + 0.7 * (m / (1 + m));
  const lm = Math.log2(m || 1e-300), fr = lm - Math.floor(lm);
  l *= 0.88 + 0.12 * fr;   // faint rings where the size doubles
  return gHsl(h * 360, 0.9, Math.min(0.95, l));
}
function gDrawC(cv, built, view, vals, mode, fg, fast, off, home) {
  const s = gSetup(cv); if (!s) return;
  const {c, W, H} = s, it = built.items[0];
  if (!it) { c.fillStyle = fg; c.globalAlpha = 0.6; c.font = '14px sans-serif'; c.fillText('Nothing to draw yet.', 12, 24); c.globalAlpha = 1; return; }
  const f = it.cs[0].f, env = {z: [0, 0], p: vals};
  const sx = W / (view.x1 - view.x0), sy = H / (view.y1 - view.y0);
  const X = x => (x - view.x0) * sx, Y = y => H - (y - view.y0) * sy;
  if (mode === 'map') {
    const dom = [Math.max(-3, home.x0), Math.min(3, home.x1), Math.max(-3, home.y0), Math.min(3, home.y1)];
    const sp = gNice(Math.min(dom[1] - dom[0], dom[3] - dom[2]) / 12), N = 240;
    gGrid(c, W, H, view, fg, X, Y);
    const trace = (pt, col) => {
      c.strokeStyle = col; c.lineWidth = 1.8; c.beginPath(); let pen = false, px = 0, py = 0;
      for (let i = 0; i <= N; i++) {
        env.z = pt(i / N);
        let w = null; try { w = f(env); } catch (e) {}
        if (!w || !Number.isFinite(w[0]) || !Number.isFinite(w[1])) { pen = false; continue; }
        const a = X(w[0]), b = Y(w[1]);
        if (Math.abs(a) > 1e7 || Math.abs(b) > 1e7) { pen = false; continue; }
        if (!pen || Math.hypot(a - px, b - py) > Math.max(W, H) * 1.5) c.moveTo(a, b); else c.lineTo(a, b);
        pen = true; px = a; py = b;
      }
      c.stroke();
    };
    for (let k = Math.ceil(dom[0] / sp); k * sp <= dom[1] + 1e-9; k++) trace(t => [k * sp, dom[2] + (dom[3] - dom[2]) * t], '#2d70b3');
    for (let k = Math.ceil(dom[2] / sp); k * sp <= dom[3] + 1e-9; k++) trace(t => [dom[0] + (dom[1] - dom[0]) * t, k * sp], '#c74440');
    gAxisNames(c, W, H, fg, X, Y, 'Re w', 'Im w');
    return;
  }
  const step = fast ? 4 : 2, w = Math.max(1, Math.ceil(W / step)), h = Math.max(1, Math.ceil(H / step));
  off.width = w; off.height = h;
  const oc = off.getContext('2d'), img = oc.createImageData(w, h), data = img.data;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    env.z = [view.x0 + (i + 0.5) * step / W * (view.x1 - view.x0), view.y1 - (j + 0.5) * step / H * (view.y1 - view.y0)];
    let v = null; try { v = f(env); } catch (e) {}
    const col = gDomainColour(v || [NaN, NaN]), o = (j * w + i) * 4;
    data[o] = col[0]; data[o + 1] = col[1]; data[o + 2] = col[2]; data[o + 3] = 255;
  }
  oc.putImageData(img, 0, 0);
  c.imageSmoothingEnabled = true; c.drawImage(off, 0, 0, W, H);
  c.strokeStyle = '#000'; c.globalAlpha = 0.45; c.lineWidth = 1; c.beginPath();
  if (view.y0 < 0 && view.y1 > 0) { c.moveTo(0, Y(0)); c.lineTo(W, Y(0)); }
  if (view.x0 < 0 && view.x1 > 0) { c.moveTo(X(0), 0); c.lineTo(X(0), H); }
  c.stroke(); c.globalAlpha = 1;
  gAxisNames(c, W, H, '#000', X, Y, 'Re z', 'Im z');
}


// ---------- put a figure on the page ----------
function mountGraph(el, edit) {
  let g = null; try { g = JSON.parse(el.getAttribute('data-graph') || ''); } catch (e) {}
  el.innerHTML = '';
  if (!isObj(g)) { el.textContent = 'This figure could not be loaded.'; return; }
  const kind = g.k === '3d' || g.k === 'cx' ? g.k : '2d';
  const w = Array.isArray(g.w) && g.w.length === 4 && g.w.every(Number.isFinite) && g.w[0] < g.w[1] && g.w[2] < g.w[3] ? g.w : (kind === '2d' ? [-10, 10, -6, 6] : [-5, 5, -5, 5]);
  const built = gBuild({k: kind, e: g.e});
  const home = {x0: w[0], x1: w[1], y0: w[2], y1: w[3]}, view = {...home};
  const vals = {}, conf = {};
  built.vars.forEach(n => {
    const p = (g.p && g.p[n]) || {};
    conf[n] = {min: gNum(p.min, -5), max: gNum(p.max, 5)};
    vals[n] = gNum(p.v, 1);
  });
  const mk = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt !== undefined) x.textContent = txt; return x; };
  const applySize = () => { cv.style.height = Math.min(1400, Math.max(160, gNum(g.h, 360))) + 'px'; const p = gNum(g.pw, 100); el.style.width = p < 99.5 ? p + '%' : ''; };
  const persist = () => el.setAttribute('data-graph', JSON.stringify(g));
  if (g.t) el.appendChild(mk('div', 'ig-title', String(g.t).slice(0, 200)));
  const stage = mk('div', 'ig-stage'), cv = mk('canvas'), btns = mk('div', 'ig-btns');
  applySize();
  const fg = getComputedStyle(el).color;
  const st = {yaw: -0.7, pitch: 0.5, zoom: 1, spin: false}, off = document.createElement('canvas');
  let M = null;
  const rebuild = () => { if (kind === '3d') M = gMeshAll(built, vals, g); };
  const draw = fast => {
    if (kind === '3d') { gDraw3(cv, M, st, fg, {wf: g.wf !== false, ax: g.ax !== false}); if (M.notes.length) vcWrite(cv.getContext('2d'), M.notes, fg); }
    else if (kind === 'cx') gDrawC(cv, built, view, vals, g.m === 'map' ? 'map' : 'dc', fg, !!fast, off, home);
    else gDraw2(cv, built, view, vals, fg);
  };
  const drawSoon = perFrame(draw);
  const zoom = f => {
    if (kind === '3d') st.zoom = Math.min(8, Math.max(0.25, st.zoom / f));
    else { const cx = (view.x0 + view.x1) / 2, cy = (view.y0 + view.y1) / 2, hx = (view.x1 - view.x0) / 2 * f, hy = (view.y1 - view.y0) / 2 * f; view.x0 = cx - hx; view.x1 = cx + hx; view.y0 = cy - hy; view.y1 = cy + hy; }
    draw();
  };
  const add = (t, title, fn, cls) => { const b = mk('button', cls || '', t); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.addEventListener('click', fn); btns.appendChild(b); return b; };
  add('＋', 'Zoom in', () => zoom(0.8));
  add('−', 'Zoom out', () => zoom(1.25));
  add('⌂', 'Reset view', () => { Object.assign(view, home); st.yaw = -0.7; st.pitch = 0.5; st.zoom = 1; draw(); });
  if (kind === '3d') {
    const spin = add('⟳', 'Turn automatically', () => {
      st.spin = !st.spin; spin.classList.toggle('on', st.spin);
      const tick = () => { if (!st.spin || !el.isConnected) { st.spin = false; spin.classList.remove('on'); return; } st.yaw += 0.012; draw(); requestAnimationFrame(tick); };
      if (st.spin) requestAnimationFrame(tick);
    });
  }
  if (edit) {
    el.contentEditable = 'false';
    add('✎ Edit figure', 'Change this figure', () => editGraphEl(el), 'ig-edit');
    let armed = false;
    const del = add('🗑 Remove', 'Remove this figure from the page', () => {
      if (armed) { el.remove(); return; }
      armed = true; del.textContent = 'Click again to remove';
      setTimeout(() => { armed = false; del.textContent = '🗑 Remove'; }, 3000);
    }, 'ig-del');
  }
  stage.append(cv, btns);
  if (edit) {   // drag the corner to change height and width
    const grip = mk('div', 'ig-grip'); grip.title = 'Drag to resize'; grip.setAttribute('aria-label', 'Resize figure');
    grip.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); grip.setPointerCapture(e.pointerId);
      const sx = e.clientX, sy = e.clientY, h0 = gNum(g.h, 360), p0 = gNum(g.pw, 100);
      const rr = cv.getBoundingClientRect(), k = rr.height ? cv.clientHeight / rr.height : 1;
      const pr = el.parentElement ? el.parentElement.getBoundingClientRect().width : 0;
      const move = ev => {
        g.h = Math.round(Math.min(1400, Math.max(160, h0 + (ev.clientY - sy) * k)));
        if (pr) g.pw = Math.round(Math.min(100, Math.max(30, p0 + (ev.clientX - sx) / pr * 100)));
        applySize();
      };
      const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); persist(); };
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    });
    stage.appendChild(grip);
  }
  el.appendChild(stage);

  let drag = null;   // drag to turn (3D) or to move the view (2D, complex)
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); drag = {x: e.clientX, y: e.clientY, v: {...view}, yaw: st.yaw, pitch: st.pitch}; cv.style.cursor = 'grabbing'; });
  cv.addEventListener('pointermove', e => {
    if (!drag) return;
    if (kind === '3d') { st.yaw = drag.yaw + (e.clientX - drag.x) * 0.01; st.pitch = Math.max(-1.55, Math.min(1.55, drag.pitch + (e.clientY - drag.y) * 0.01)); drawSoon(); return; }
    const r = cv.getBoundingClientRect(), dx = (e.clientX - drag.x) * cv.clientWidth / r.width, dy = (e.clientY - drag.y) * cv.clientHeight / r.height;
    const ux = (drag.v.x1 - drag.v.x0) / cv.clientWidth, uy = (drag.v.y1 - drag.v.y0) / cv.clientHeight;
    view.x0 = drag.v.x0 - dx * ux; view.x1 = drag.v.x1 - dx * ux; view.y0 = drag.v.y0 + dy * uy; view.y1 = drag.v.y1 + dy * uy; drawSoon(true);
  });
  const end = () => { if (drag) { drawSoon.cancel(); draw(false); } drag = null; cv.style.cursor = 'grab'; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

  const sliderRefs = {};
  const updateSoon = perFrame(() => { rebuild(); draw(true); });
  built.vars.forEach(n => {   // one slider for every letter that is not a variable of the picture
    const row = mk('div', 'ig-sl'), val = mk('span', '', String(vals[n])), r = mk('input');
    r.type = 'range'; r.min = conf[n].min; r.max = conf[n].max; r.step = (conf[n].max - conf[n].min) / 400 || 0.01; r.value = vals[n];
    r.setAttribute('aria-label', 'Value of ' + n);
    r.addEventListener('input', () => { vals[n] = +r.value; val.textContent = String(Math.round(vals[n] * 1000) / 1000); updateSoon(); });
    r.addEventListener('change', () => { updateSoon.cancel(); rebuild(); draw(false); });
    sliderRefs[n] = {range: r, value: val};
    row.addEventListener('input', e => e.stopPropagation());
    row.append(mk('b', '', n + ' ='), r, val); el.appendChild(row);
  });

  // Animate the first free parameter (a, b, k, etc.) so students can see
  // how a family of equations changes continuously.
  if (built.vars.length) {
    const n = built.vars[0], p = conf[n], ref = sliderRefs[n];
    const play = add('▶', 'Animate the first parameter', () => {
      if (st.paramTimer) {
        cancelAnimationFrame(st.paramTimer);
        st.paramTimer = 0;
        play.textContent = '▶';
        play.classList.remove('on');
        return;
      }
      play.textContent = 'Ⅱ';
      play.classList.add('on');
      let last = 0;
      const tick = now => {
        if (!el.isConnected || !st.paramTimer) {
          st.paramTimer = 0;
          play.textContent = '▶';
          play.classList.remove('on');
          return;
        }
        if (!last || now - last > 32) {
          const span = p.max - p.min || 1;
          vals[n] = p.min + ((vals[n] - p.min + span / 180) % span);
          ref.range.value = vals[n];
          ref.value.textContent = String(Math.round(vals[n] * 1000) / 1000);
          rebuild();
          draw(true);
          last = now;
        }
        st.paramTimer = requestAnimationFrame(tick);
      };
      st.paramTimer = requestAnimationFrame(tick);
    });
  }
  if (kind !== 'cx' && built.items.length) {   // show or hide each line
    const legend = mk('div', 'ig-legend'), boxes = [];
    legend.addEventListener('input', e => e.stopPropagation());   // or the editor around it redraws and re-ticks the box
    const apply = () => { boxes.forEach((b, i) => { built.items[i].off = !b.checked; }); rebuild(); draw(); };
    built.items.forEach(it => {
      const row = mk('label'), b = mk('input'), dot = mk('i');
      b.type = 'checkbox'; b.checked = true; b.addEventListener('change', apply);
      dot.style.background = it.col; boxes.push(b);
      row.append(b, dot, mk('span', '', it.label)); legend.appendChild(row);
    });
    for (const [text, on] of built.items.length > 1 ? [['Show all', true], ['Hide all', false]] : []) {
      const b = mk('button', '', text); b.type = 'button';
      b.addEventListener('click', () => { boxes.forEach(x => { x.checked = on; }); apply(); });
      legend.appendChild(b);
    }
    el.insertBefore(legend, stage);   // above the graph, where it is seen
  }
  if (built.errs.length) el.appendChild(mk('div', 'ig-err', built.errs.join(' · ')));
  rebuild();
  new ResizeObserver(() => draw(false)).observe(cv);
  requestAnimationFrame(() => draw(false));
}
const mountGraphs = (root, edit) => { if (root) root.querySelectorAll('.igraph').forEach(el => mountGraph(el, edit)); };

// ---------- examples in the dialog ----------
const G_T = ['0', '2*pi'], G_UV = ['0', '2*pi', '0', '2*pi'];
const G_PRESETS = {
  '2d': [
    ['Piecewise function', {w: [-6, 6, -4, 8], e: [{s: 'y={x<0: -x, 0<=x<2: x^2, x>=2: 6-x}'}]}],
    ['Taxi fare (step function)', {w: [-1, 8, -20, 220], e: [{s: 'y={0<x<=2: 60, x>2: 60+20*ceil(x-2)}'}]}],
    ['Progressive tax (slabs)', {w: [-5, 100, -2, 20], e: [{s: 'y={0<=x<=30: 0, 30<x<=60: 0.1*(x-30), x>60: 3+0.2*(x-60)}'}]}],
    ['Feasible region (production limits)', {w: [-2, 12, -2, 12], e: [{s: 'y<=10-x {x>=0} {y>=0} {y<=14-2x}'}, {s: '2x+y=14 {x>=0} {y>=0}', c: '#c74440'}, {s: 'x+y=10 {x>=0} {y>=0}', c: '#388c46'}]}],
    ['Projectile until it lands', {w: [-2, 45, -2, 16], e: [{s: 'y=x*tan(a)-9.8*x^2/(2*v^2*cos(a)^2) {x>=0} {y>=0}'}], p: {a: {v: 0.8, min: 0.1, max: 1.5}, v: {v: 19, min: 5, max: 20}}}],
    ['Parabola (sliders a, b)', {w: [-6, 6, -4, 8], e: [{s: 'y=a*x^2+b'}], p: {a: {v: 1, min: -3, max: 3}, b: {v: 0, min: -4, max: 4}}}],
    ['Sine wave (sliders a, b)', {w: [-10, 10, -4, 4], e: [{s: 'y=a*sin(b*x)'}], p: {a: {v: 2, min: -4, max: 4}, b: {v: 1, min: 0, max: 5}}}],
    ['Circle (parametric)', {w: [-6, 6, -4, 4], e: [{s: '(3*cos(t), 3*sin(t))', r: G_T}]}],
    ['Rose (polar, slider k)', {w: [-6, 6, -5, 5], e: [{s: 'r=4*cos(k*t)', r: G_T}], p: {k: {v: 3, min: 1, max: 8}}}],
    ['Cardioid (polar)', {w: [-6, 6, -5, 5], e: [{s: 'r=2*(1-cos(t))', r: G_T}]}],
    ['Lissajous curve', {w: [-2, 2, -2, 2], e: [{s: '(sin(a*t), sin(b*t))', r: G_T}], p: {a: {v: 3, min: 1, max: 8}, b: {v: 2, min: 1, max: 8}}}],
    ['Spiral', {w: [-14, 14, -10, 10], e: [{s: '(t*cos(t), t*sin(t))', r: ['0', '4*pi']}]}],
    ['Cycloid', {w: [-1, 14, -1, 4], e: [{s: '(t-sin(t), 1-cos(t))', r: ['0', '4*pi']}]}]
  ],
  '3d': [
    ['Saddle  z = x² − y²', {w: [-2, 2, -2, 2], z: [-4, 4], e: [{s: 'z=x^2-y^2'}]}],
    ['Ripples (slider a)', {w: [-8, 8, -8, 8], z: [-3, 3], e: [{s: 'z=3*sin(a*sqrt(x^2+y^2))/(1+0.3*(x^2+y^2))'}], p: {a: {v: 1.5, min: 0.2, max: 4}}}],
    ['Gaussian hill (slider a)', {w: [-3, 3, -3, 3], z: [-0.2, 1.2], e: [{s: 'z=exp(-a*(x^2+y^2))'}], p: {a: {v: 1, min: 0.2, max: 4}}}],
    ['Sphere', {e: [{s: '(sin(v)*cos(u), sin(v)*sin(u), cos(v))', r: ['0', '2*pi', '0', 'pi'], c: '#2d70b3'}]}],
    ['Torus', {e: [{s: '((2+cos(v))*cos(u), (2+cos(v))*sin(u), sin(v))', r: G_UV, c: '#388c46'}]}],
    ['Möbius strip (one side)', {e: [{s: '((1+v/2*cos(u/2))*cos(u), (1+v/2*cos(u/2))*sin(u), v/2*sin(u/2))', r: ['0', '2*pi', '-1', '1'], c: '#c74440'}]}],
    ['Klein bottle (figure-8 immersion)', {e: [{s: '((2+cos(u/2)*sin(v)-sin(u/2)*sin(2*v))*cos(u), (2+cos(u/2)*sin(v)-sin(u/2)*sin(2*v))*sin(u), sin(u/2)*sin(v)+cos(u/2)*sin(2*v))', r: G_UV, c: '#6042a6'}]}],
    ['Cross-cap (Whitney umbrella)', {e: [{s: '(u*v, u, v^2)', r: ['-1', '1', '-1', '1'], c: '#fa7e19'}]}],
    ['Roman surface (projective plane)', {e: [{s: '(cos(u)*cos(v)*sin(v), sin(u)*cos(v)*sin(v), cos(u)*sin(u)*cos(v)^2)', r: ['0', 'pi', '-pi/2', 'pi/2'], c: '#c74440'}]}],
    ['Trefoil knot', {e: [{s: '(sin(t)+2*sin(2*t), cos(t)-2*cos(2*t), -sin(3*t))', r: G_T, c: '#c74440'}]}],
    ['Torus knot (sliders p, q)', {e: [{s: '((2+cos(q*t/p))*cos(t), (2+cos(q*t/p))*sin(t), sin(q*t/p))', r: ['0', '12*pi'], c: '#2d70b3'}], p: {p: {v: 2, min: 1, max: 6}, q: {v: 3, min: 1, max: 7}}}],
    ['Helicoid', {e: [{s: '(v*cos(u), v*sin(u), u/2)', r: ['0', '4*pi', '-2', '2'], c: '#388c46'}]}],
    ['Catenoid', {e: [{s: '(cosh(v)*cos(u), cosh(v)*sin(u), v)', r: ['0', '2*pi', '-1.5', '1.5'], c: '#2d70b3'}]}],
    ['Hyperboloid of one sheet', {e: [{s: '(cosh(v)*cos(u), cosh(v)*sin(u), sinh(v))', r: ['0', '2*pi', '-1.2', '1.2'], c: '#6042a6'}]}],
    ['Elliptic paraboloid', {w: [-3, 3, -3, 3], z: [-1, 12], e: [{s: 'z=x^2/2+y^2'}]}],
    ['Hyperbolic paraboloid (saddle)', {w: [-3, 3, -3, 3], z: [-9, 9], e: [{s: 'z=x^2-y^2'}]}],
    ['Elliptic cone', {w: [-3, 3, -3, 3], z: [-5, 5], e: [{s: 'z=sqrt(x^2+y^2)'}]}],
    ['Double cone', {w: [-3, 3, -3, 3], z: [-5, 5], e: [{s: 'z=sqrt(x^2+y^2)'}, {s: 'z=-sqrt(x^2+y^2)', c: '#c74440'}]}],
    ['Ellipsoid (spherical coordinates)', {e: [{s: '(2*sin(v)*cos(u), 1.5*sin(v)*sin(u), 3*cos(v))', r: G_UV, c: '#2d70b3'}]}],
    ['Elliptic cylinder', {w: [-3, 3, -3, 3], z: [-3, 3], e: [{s: '(2*cos(u), sin(u), v)', r: ['0', '2*pi', '-3', '3'], c: '#388c46'}]}],
    ['Circular cylinder', {e: [{s: '(2*cos(u), 2*sin(u), v)', r: ['0', '2*pi', '-3', '3'], c: '#2d70b3'}]}],
    ['Hyperboloid of two sheets', {e: [{s: '(sinh(v)*cos(u), sinh(v)*sin(u), 2*cosh(v))', r: ['0', '2*pi', '-1.2', '1.2'], c: '#6042a6'}]}],
    ['Enneper minimal surface', {e: [{s: '(u-u^3/3+u*v^2, v-v^3/3+v*u^2, u^2-v^2)', r: ['-1.4', '1.4', '-1.4', '1.4'], c: '#fa7e19'}]}],
    ['Scherk minimal surface (patch)', {e: [{s: '(u, v, log(cos(v)/cos(u)))', r: ['-1.2', '1.2', '-1.2', '1.2'], c: '#388c46'}]}],
    ['Monkey saddle', {w: [-2, 2, -2, 2], z: [-12, 12], e: [{s: 'z=x^3-3*x*y^2'}]}],
    ['Cylindrical coordinates: spiral ramp', {e: [{s: '(v*cos(u), v*sin(u), u/2)', r: ['0', '4*pi', '0.2', '2.5'], c: '#c74440'}]}],
    ['Riemann surface of log(z) (schematic)', {e: [{s: '(v*cos(u), v*sin(u), u/2)', r: ['-2*pi', '2*pi', '0.25', '2.5'], c: '#6042a6'}]}],
    ['Two-sheeted square-root surface (schematic)', {e: [{s: '(v*cos(u), v*sin(u), u/pi)', r: ['0', '4*pi', '0.2', '2.5'], c: '#2d70b3'}]}],
    ['Pseudosphere (tractricoid patch)', {e: [{s: '(cos(u)/cosh(v), sin(u)/cosh(v), v-tanh(v))', r: ['0', '2*pi', '-2', '2'], c: '#388c46'}]}],
    ['Dini surface', {e: [{s: '(cos(u)*sin(v), sin(u)*sin(v), cos(v)+log(tan(v/2))+0.2*u)', r: ['0', '4*pi', '0.25', '2.7'], c: '#fa7e19'}]}],
    ['Spherical coordinates: sphere', {e: [{s: '(2*sin(v)*cos(u), 2*sin(v)*sin(u), 2*cos(v))', r: G_UV, c: '#2d70b3'}]}],
    ['Torus in cylindrical coordinates', {e: [{s: '((2+0.7*cos(v))*cos(u), (2+0.7*cos(v))*sin(u), 0.7*sin(v))', r: G_UV, c: '#6042a6'}]}]
  ],
  'cx': [
    ['f(z) = z²', {w: [-3, 3, -2.2, 2.2], e: [{s: 'z^2'}]}],
    ['f(z) = 1/z (a pole)', {w: [-3, 3, -2.2, 2.2], e: [{s: '1/z'}]}],
    ['f(z) = (z²−1)/(z²+1)', {w: [-3, 3, -2.2, 2.2], e: [{s: '(z^2-1)/(z^2+1)'}]}],
    ['f(z) = z³ − 1', {w: [-2, 2, -1.5, 1.5], e: [{s: 'z^3-1'}]}],
    ['f(z) = sin z', {w: [-6, 6, -3, 3], e: [{s: 'sin(z)'}]}],
    ['f(z) = tan z', {w: [-6, 6, -3, 3], e: [{s: 'tan(z)'}]}],
    ['f(z) = e^z', {w: [-6, 6, -3, 3], e: [{s: 'exp(z)'}]}],
    ['f(z) = log z (branch cut)', {w: [-3, 3, -2.2, 2.2], e: [{s: 'log(z)'}]}],
    ['f(z) = √z', {w: [-3, 3, -2.2, 2.2], e: [{s: 'sqrt(z)'}]}],
    ['Möbius map (z−1)/(z+1), sliders', {w: [-3, 3, -2.2, 2.2], e: [{s: '(z-a)/(z+a)'}], p: {a: {v: 1, min: -3, max: 3}}}],
    ['Image of a grid under z²', {w: [-9, 9, -6.5, 6.5], m: 'map', e: [{s: 'z^2'}]}]
  ]
};

// ---------- vector calculus examples ----------
G_PRESETS['2d'].push(
  ['Vector field with probe (div, curl)', {w: [-5, 5, -3, 3], e: [{s: 'field: -y, x'}, {s: 'probe: a, b', c: '#111111'}], p: {a: {v: 1, min: -5, max: 5}, b: {v: 1, min: -3, max: 3}}}],
  ['Contour plot', {w: [-5, 5, -3, 3], e: [{s: 'contour: x^2-y^2'}]}],
  ['Gradient and directional derivative', {w: [-5, 5, -3, 3], e: [{s: 'grad: x^2+y^2'}, {s: 'probe: a, 1, 1, 1', c: '#111111'}], p: {a: {v: 1, min: -4, max: 4}}}],
  ['Line integral and flux', {w: [-4, 4, -2.5, 2.5], e: [{s: 'field: -y, x'}, {s: 'line: cos(t), sin(t)', c: '#c74440', r: G_T}]}],
  ['Particle trajectory (press ▶)', {w: [-5, 5, -3, 3], e: [{s: 'field: y, -x-0.2y'}, {s: 'path: y, -x-0.2y, 3, 0, s', c: '#c74440'}], p: {s: {v: 8, min: 0, max: 30}}}]);
G_PRESETS['3d'].push(
  ['3D vector field', {w: [-2, 2, -2, 2], z: [-2, 2], e: [{s: 'field: -y, x, 0.5'}]}],
  ['Flux through a sphere', {w: [-2, 2, -2, 2], z: [-2, 2], e: [{s: 'field: x, y, z'}, {s: 'surf: sin(u)*cos(v), sin(u)*sin(v), cos(u)', c: '#388c46', r: ['0', 'pi', '0', '2*pi']}]}],
  ['Helical trajectory (press ▶)', {e: [{s: 'path: -y, x, 0.2, 2, 0, -2, s', c: '#c74440'}], p: {s: {v: 15, min: 0, max: 30}}}]);


// ---------- the figure dialog: movable, resizable, closed with × ----------
// example menu grouped by topic: [group name, pattern]; the first match wins, the rest go to "Other"
const G_GROUPS = {
  '2d': [['Vector calculus', /vector|contour|gradient|integral|trajectory/i], ['Special functions', /gamma|factorial|beta|erf|zeta|bessel|airy|lambert|sinc|legendre/i], ['Applications', /taxi|tax|feasible|projectile/i], ['Curves (parametric and polar)', /circle|lissajous|spiral|cycloid|rose|cardioid/i], ['Basic functions', /./]],
  '3d': [['Vector calculus', /vector field|flux|trajectory/i], ['Special functions', /beta|drum/i], ['Riemann surfaces', /riemann|square-root/i], ['Knots', /knot/i], ['Minimal surfaces', /catenoid|helicoid|enneper|scherk/i], ['Topological surfaces', /torus|möbius|klein|cross-cap|roman/i], ['Quadric surfaces', /sphere|ellipsoid|ellipti|hyperbol|cone|cylinder|paraboloid|saddle  /i], ['Other surfaces', /./]],
  cx: [['Special functions', /gamma|zeta|erf/i], ['Mappings', /möbius|grid/i], ['Branches and multivalued', /log|√/i], ['Elementary functions', /./]],
  tf: [['Linear and affine maps', /^(linear map|affine|matrix|singular|quadratic|kernel)/i], ['Transforms and series', /fourier|laplace|z-transform|convolution/i], ['Vector spaces', /^(vector space|basis|quotient|dual)/i], ['Norms and metrics', /^(norms|metric)/i], ['Inner products and Hilbert spaces', /^(inner|gram|function space|hilbert)/i], ['Algebra: groups and rings', /^(group|ring|homomorphism)/i]]
};
function gExampleOptions(kind, show) {
  const rules = G_GROUPS[kind] || [], out = new Map(rules.map(r => [r[0], '']));
  G_PRESETS[kind].forEach((p, i) => {
    if (show && !show(p)) return;
    const g = (rules.find(r => r[1].test(p[0])) || ['Other'])[0];
    out.set(g, (out.get(g) || '') + '<option value="' + i + '">' + esc(p[0]) + '</option>');
  });
  return [...out].filter(x => x[1]).map(([g, o]) => '<optgroup label="' + esc(g) + '">' + o + '</optgroup>').join('');
}

function graphDialog(existing) {
  return new Promise(res => {
    const g0 = isObj(existing) ? existing : null;
    let kind = g0 && ['3d', 'cx', 'tf'].includes(g0.k) ? g0.k : '2d';
    let pstate = {}, shown = null, t = null;
    const loadParams = p => { pstate = {}; Object.entries(isObj(p) ? p : {}).forEach(([n, q]) => { pstate[n] = {v: gNum(q && q.v, 1), min: gNum(q && q.min, -5), max: gNum(q && q.max, 5)}; }); shown = null; };
    const inp = 'padding:2px 6px;border:1px solid #bbb;border-radius:6px;color:#111;background:#fff;box-sizing:border-box;min-height:28px;font-size:13px';
    const sel = 'width:auto;' + inp;
    const d = modal(
      '<div class="gdlg" role="dialog" aria-modal="true" aria-label="Interactive figure" style="position:fixed;left:0;top:0;width:min(920px,98vw);min-width:300px;min-height:200px;max-height:96vh;overflow:auto;resize:both;box-sizing:border-box;padding:0 10px 10px;background:#fff;color:#111;border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.35);z-index:10001;font-size:13px">' +
        '<div class="gh" style="position:sticky;top:0;z-index:3;display:flex;align-items:center;gap:8px;padding:6px 0;margin-bottom:4px;background:#fff;border-bottom:1px solid #e3e9f1;cursor:move;touch-action:none">' +
          '<span class="gtt" style="flex:1;font-weight:700;font-size:15px"></span>' +
          '<button class="btn" data-a="n" type="button" title="Close" aria-label="Close" style="font-size:18px;line-height:1;padding:2px 10px;min-height:28px">×</button></div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:4px">' +
          '<select class="gk" aria-label="Kind of figure" style="' + sel + '"><option value="2d">2D graph</option><option value="3d">3D surface, curve, manifold</option><option value="cx">Complex function f(z)</option><option value="tf">Transformations</option></select>' +
          '<select class="gpre" aria-label="Examples" style="' + sel + ';max-width:100%"></select>' +
          '<input class="gt" type="text" placeholder="Title (optional)" style="flex:1;min-width:130px;' + inp + '"></div>' +
        '<div class="ge"></div>' +
        '<button class="btn" data-a="ae" type="button" style="min-height:26px;padding:2px 10px;font-size:12px">＋ Line</button>' +
        '<div class="gnote" style="font-size:12px;color:#b42318;min-height:14px"></div>' +
        '<div class="gprev"></div>' +
        '<div class="gp" style="margin-top:4px"></div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:5px;align-items:center;font-size:12px;margin:4px 0">View: x <input class="xa" style="width:56px;' + inp + '"> to <input class="xb" style="width:56px;' + inp + '"> y <input class="ya" style="width:56px;' + inp + '"> to <input class="yb" style="width:56px;' + inp + '">' +
          '<span class="gz">z <input class="za" style="width:56px;' + inp + '"> to <input class="zb" style="width:56px;' + inp + '"></span> height <input class="hh" style="width:56px;' + inp + '"> px' +
          '<span class="go3"><label style="margin-left:8px"><input class="gwf" type="checkbox" style="width:auto;min-height:0"> mesh</label> <label style="margin-left:6px"><input class="gax" type="checkbox" style="width:auto;min-height:0"> axes</label></span>' +
          '<span class="goc" style="margin-left:8px">Show <select class="gm" style="' + sel + '"><option value="dc">Domain colouring</option><option value="map">Image of a grid</option></select></span></div>' +
        '<details style="margin:2px 0"><summary style="cursor:pointer;font-size:12px;color:#334">Help: what can I type?</summary><div class="ghelp" style="font-size:11.5px;line-height:1.35;color:#556;margin:4px 0"></div></details>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px">' + (g0 ? '<button class="btn" data-a="rm" type="button">Remove figure</button><span style="flex:1"></span>' : '') + '<button class="btn" data-a="n" type="button">Cancel</button><button class="btn pri" data-a="y" type="button">' + (g0 ? 'Update' : 'Insert') + '</button></div>' +
      '</div>');
    const q = s => d.querySelector(s);
    const box = q('.gdlg'), head = q('.gh'), ge = q('.ge'), gp = q('.gp'), note = q('.gnote'), prev = q('.gprev'), help = q('.ghelp'), kSel = q('.gk'), pSel = q('.gpre');
    q('.gtt').textContent = g0 ? 'Edit interactive figure' : 'New interactive figure';

    const HELP = {
      tf: TF_HELP,
      '2d': '<b>Piecewise</b>: <code>y={x&lt;0: -x, x&gt;=0: x^2}</code>. Also <code>!=</code> (or ≠), <code>and</code>, <code>or</code>, <code>else</code>: <code>y={x!=2: x+1, else: 5}</code>. <b>Calculus</b>: <code>sum(x^n/n!, n, 0, 5)</code>, <code>prod(k, k, 1, x)</code>, <code>diff(sin(x))</code>, <code>diff(x^3, 2)</code>, <code>int(exp(-t^2), t, 0, x)</code>, <code>x!</code>. <b>Constraints</b> (add as many as needed): <code>y=x^2 {x&gt;=0} {y&lt;=9}</code>. <b>Regions and equations</b>: <code>y&lt;=2x+1</code>, <code>x^2+y^2=25</code>. <code>|x|</code> works. Examples: <code>y=sin(a*x)</code>, <code>x=2</code>, <code>(1,2)</code>, polar <code>r=2*(1-cos(t))</code>, parametric <code>(cos(t), sin(t))</code> (fill “from/to” for t, e.g. 0 and 2*pi). <b>Vector calculus</b>: <code>field: P, Q</code>, <code>contour: f</code>, <code>grad: f</code>, <code>probe: a, b</code> or <code>probe: a, b, dx, dy</code>, <code>line: x(t), y(t)</code>, <code>path: P, Q, x0, y0, time</code>. probe and line use the field or function above them. Every other letter becomes a slider. Functions: sin cos tan sec csc cot asin acos atan atan2 sinh cosh tanh sqrt cbrt abs ln log exp floor ceil round sign min max mod. Constants: pi, e.',
      '3d': '<code>z=f(x,y)</code> draws a surface. <code>(X(u,v), Y(u,v), Z(u,v))</code> draws a parametric surface: fill the u and v ranges (e.g. 0 to 2*pi). <code>(X(t), Y(t), Z(t))</code> draws a space curve (fill the t range). <code>(1,2,3)</code> is a point. Drag to rotate; ⟳ spins the view. The ▶ control animates the first parameter slider. <b>Vector calculus</b>: <code>field: P, Q, R</code>, <code>scalar: f</code>, <code>probe: a, b, c</code> (add dx, dy, dz for a direction), <code>surf: X, Y, Z</code> in u, v (normal = r_u × r_v), <code>path: P, Q, R, x0, y0, z0, time</code>. Examples include Cartesian, cylindrical and spherical parameterisations, classical quadric surfaces, minimal surfaces, knots and schematic Riemann surfaces.',
      'cx': 'Type f(z) with <code>z</code>, <code>i</code>, + − * / ^ and sin cos tan exp log sqrt sinh cosh tanh conj abs re im arg. Colour shows the argument (hue) and the size (brightness): zeros are dark, poles are bright. “Image of a grid” shows where the square −3…3 goes under f. Every other letter becomes a slider.'
    };
    const fixRow = r => {
      r.querySelector('.gc').style.display = kind === 'cx' ? 'none' : '';
      r.querySelector('.grg').style.display = kind === 'cx' ? 'none' : 'flex';
      r.querySelectorAll('.grg input').forEach((x, i) => { x.style.display = i < 2 || kind === '3d' ? '' : 'none'; });
      r.querySelector('.gs').placeholder = kind === '3d' ? 'z=…  or  (X, Y, Z)' : kind === 'cx' ? 'f(z)=…' : 'y=…';
    };
    const addRow = (s, c, rg) => {
      const r = document.createElement('div'); r.className = 'gr'; r.style.cssText = 'display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin:3px 0';
      r.innerHTML = '<input class="gc" type="color" style="width:36px;height:32px;padding:0;border:0;background:none;flex:none">' +
        '<input class="gs" type="text" spellcheck="false" style="flex:1;min-width:160px;font-family:ui-monospace,Consolas,monospace;' + inp + '">' +
        '<span class="grg" style="display:flex;gap:4px;align-items:center"><input title="From: x for y=…, t or u for curves and surfaces" placeholder="from" style="width:64px;' + inp + '"><input title="To: x for y=…, t or u for curves and surfaces" placeholder="to" style="width:64px;' + inp + '"><input title="v: from" placeholder="v from" style="width:64px;' + inp + '"><input title="v: to" placeholder="to" style="width:64px;' + inp + '"></span>' +
        '<button class="btn" data-a="rx" type="button" title="Remove this line" aria-label="Remove this line">×</button>';
      r.querySelector('.gc').value = gColor(c || G_COLORS[ge.children.length % G_COLORS.length]);
      r.querySelector('.gs').value = s || '';
      (Array.isArray(rg) ? rg : []).forEach((v, i) => { const x = r.querySelectorAll('.grg input')[i]; if (x) x.value = v; });
      ge.appendChild(r); fixRow(r);
    };
    const rows = () => [...ge.querySelectorAll('.gr')].map(r => {
      const rg = [...r.querySelectorAll('.grg input')].map(x => x.value.trim().slice(0, 40));
      while (rg.length && !rg[rg.length - 1]) rg.pop();
      const o = {s: r.querySelector('.gs').value.trim().slice(0, 300), c: r.querySelector('.gc').value};
      if (rg.length) o.r = rg;
      return o;
    }).filter(r => r.s).slice(0, 20);
    const setView = (w, z, h) => {
      ['xa', 'xb', 'ya', 'yb'].forEach((k, i) => { q('.' + k).value = w[i]; });
      q('.za').value = z ? z[0] : -5; q('.zb').value = z ? z[1] : 5;
      q('.hh').value = h || 360;
    };
    const applyKind = () => {
      kSel.value = kind;
      pSel.innerHTML = '<option value="">Examples…</option>' + gExampleOptions(kind);
      help.innerHTML = HELP[kind];
      q('.gz').style.display = kind === '3d' ? '' : 'none';
      q('.go3').style.display = kind === '3d' ? '' : 'none';
      q('.goc').style.display = kind === 'cx' ? '' : 'none';
      ge.querySelectorAll('.gr').forEach(fixRow);
    };
    const loadPreset = (k, i) => {
      const p = G_PRESETS[k][i][1];
      ge.innerHTML = '';
      p.e.forEach(e => addRow(e.s, e.c, e.r));
      setView(p.w || (k === '2d' ? [-10, 10, -6, 6] : [-5, 5, -5, 5]), p.z, 380);
      loadParams(p.p);
      q('.gm').value = p.m || 'dc';
      applyKind(); update();
    };

    const syncParams = built => {   // one line of settings for each slider letter
      const key = built.vars.join(',');
      if (key === shown) return; shown = key; gp.innerHTML = '';
      built.vars.forEach(n => {
        const p = pstate[n] || (pstate[n] = {...(built.defs?.[n] || {v: 1, min: -5, max: 5})});
        const r = document.createElement('div'); r.style.cssText = 'display:flex;flex-wrap:wrap;gap:5px;align-items:center;font-size:12px;margin:2px 0';
        r.innerHTML = '<b style="width:22px">' + esc(n) + '</b>value <input data-k="v" style="width:60px;' + inp + '"> min <input data-k="min" style="width:60px;' + inp + '"> max <input data-k="max" style="width:60px;' + inp + '">';
        r.querySelectorAll('input').forEach(i => { i.value = p[i.dataset.k]; i.addEventListener('input', () => { p[i.dataset.k] = gNum(i.value, p[i.dataset.k]); schedule(); }); });
        gp.appendChild(r);
      });
    };
    const read = () => {
      const num = k => parseFloat(q('.' + k).value);
      const w = ['xa', 'xb', 'ya', 'yb'].map(num), e = rows(), built = gBuild({k: kind, e});
      const p = {}; built.vars.forEach(n => { p[n] = {...(pstate[n] || built.defs?.[n] || {v: 1, min: -5, max: 5})}; });
      const data = {k: kind, t: q('.gt').value.trim().slice(0, 200), h: Math.min(1400, Math.max(160, parseFloat(q('.hh').value) || 360)), w, e, p};
      if (kind === '3d') { data.z = ['za', 'zb'].map(num); data.wf = q('.gwf').checked; data.ax = q('.gax').checked; }
      if (kind === 'cx') data.m = q('.gm').value;
      if (g0 && g0.pw) data.pw = g0.pw;
      return {built, data};
    };
    const valid = data => data.w.every(Number.isFinite) && data.w[0] < data.w[1] && data.w[2] < data.w[3] && (!data.z || (data.z.every(Number.isFinite) && data.z[0] < data.z[1]));
    const BADVIEW = 'The view needs “from” smaller than “to” (numbers) for x, y' ;
    function update() {
      const {built, data} = read(); syncParams(built);
      note.textContent = valid(data) ? built.errs.join(' · ') : BADVIEW + (kind === '3d' ? ' and z.' : '.');
      prev.innerHTML = '';
      if (!valid(data)) return;
      const el = document.createElement('div'); el.className = 'igraph'; el.style.color = '#111';
      el.setAttribute('data-graph', JSON.stringify({...data, h: Math.min(data.h, 300), pw: 100}));
      prev.appendChild(el); mountGraph(el, false);
    }
    function schedule() { clearTimeout(t); t = setTimeout(update, 150); }
    d.addEventListener('input', schedule);
    d.addEventListener('change', e => {
      if (e.target === kSel) { kind = kSel.value; loadPreset(kind, 0); }
      else if (e.target === pSel && pSel.value !== '') { loadPreset(kind, +pSel.value); pSel.value = ''; }
    });

    // start from the figure being edited, or from the first example
    if (g0) {
      q('.gt').value = g0.t || '';
      (Array.isArray(g0.e) && g0.e.length ? g0.e : [{s: ''}]).forEach(e => addRow(e.s, e.c, e.r));
      setView(Array.isArray(g0.w) && g0.w.length === 4 ? g0.w : [-10, 10, -6, 6], g0.z, gNum(g0.h, 360));
      q('.gwf').checked = g0.wf !== false; q('.gax').checked = g0.ax !== false; q('.gm').value = g0.m === 'map' ? 'map' : 'dc';
      loadParams(g0.p); applyKind(); update();
    } else {
      q('.gwf').checked = true; q('.gax').checked = true;
      loadPreset(kind, 0);
    }

    // place the window in the middle; drag it by its title bar, resize it from the lower right corner
    { const r = box.getBoundingClientRect(); box.style.left = Math.max(8, (innerWidth - r.width) / 2) + 'px'; box.style.top = Math.max(8, (innerHeight - r.height) / 2) + 'px'; }
    // grabbing the lower-right corner lifts the size caps, so the window can be pulled as large as the screen allows
    box.addEventListener('pointerdown', e => {
      const r = box.getBoundingClientRect();
      if (e.clientX > r.right - 26 && e.clientY > r.bottom - 26) {
        box.style.maxWidth = 'none'; box.style.maxHeight = 'none';
        box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
      }
    });
    let moving = false, mx = 0, my = 0;
    head.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('button')) return;
      moving = true; const r = box.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top;
      head.setPointerCapture(e.pointerId); e.preventDefault();
    });
    head.addEventListener('pointermove', e => {
      if (!moving) return;
      box.style.left = Math.max(80 - box.offsetWidth, Math.min(innerWidth - 80, e.clientX - mx)) + 'px';
      box.style.top = Math.max(0, Math.min(innerHeight - 40, e.clientY - my)) + 'px';
    });
    const stopMove = () => { moving = false; };
    head.addEventListener('pointerup', stopMove); head.addEventListener('pointercancel', stopMove);

    let closed = false;
    const close = v => { if (closed) return; closed = true; clearTimeout(t); d.remove(); res(v); };
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'), a = b && b.dataset.a; if (!a) return;
      if (a === 'ae') { addRow('', '', []); ge.lastChild.querySelector('.gs').focus(); }
      else if (a === 'rx') { b.closest('.gr').remove(); schedule(); }
      else if (a === 'rm') close({remove: true});
      else if (a === 'n') close(null);
      else if (a === 'y') {
        const {built, data} = read();
        if (!valid(data)) { note.textContent = BADVIEW + (kind === '3d' ? ' and z.' : '.'); return; }
        if (built.errs.length) { note.textContent = built.errs[0]; return; }
        if (!built.items.length) { note.textContent = 'Add at least one line.'; return; }
        close({data});
      }
    });
    d.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(null); } });
    q('.gs') && q('.gs').focus();
  });
}

async function editGraphEl(el) {
  let g = null; try { g = JSON.parse(el.getAttribute('data-graph') || ''); } catch (e) {}
  const y = scrollY, out = await graphDialog(isObj(g) ? g : null);
  if (!out) return;
  if (out.remove) el.remove();
  else { el.setAttribute('data-graph', JSON.stringify(out.data)); mountGraph(el, true); }
  scrollTo(0, y);
}
   
async function insertGraph() 
{
  const r = savedRange, y = scrollY;
  const out = await graphDialog(null);
  if (!out || !out.data) return;
  restore(r);
  const root = $('docBody'); if (!root) return;
  commit();                                   // so that Undo removes only the figure
  const fig = document.createElement('div');
  fig.className = 'igraph';
  fig.setAttribute('data-graph', JSON.stringify(out.data));
  const gap = document.createElement('p'); gap.innerHTML = '<br>';   // a line to keep typing on
  const blk = blockOf(root, getSelection().anchorNode);
  if (blk) blk.after(fig, gap); else root.append(fig, gap);
  mountGraph(fig, true);
  setCaret(gap);
  commit();
  scrollTo(0, y);
}

/* ==========================================================================
   16c. AI MATHS TUTOR
   A floating chat window (🤖 button, bottom right, next to the ✏️ whiteboard
   button). Drag it by its title bar, resize it from the corner grip.
   Two modes: "Quick answer" (basic questions) and "Explain in depth"
   (comprehensive concept explanations). Answers may contain LaTeX between
   $ signs; they are shown with the same equation tool as the notes.
   The AI itself runs in your Cloudflare Worker (POST /api/chat), so no
   secret key is ever stored in this file.
   ========================================================================== */
const CB_KEY = 'mathChatBox';
let cb = null, cbFab = null;

{
  const st = document.createElement('style');
  st.textContent = `
.cbfab{position:fixed;right:15px;bottom:78px;z-index:74;width:50px;height:50px;min-height:0 !important;padding:0 !important;border-radius:50%;border:0;background:#6042a6;color:#fff;font-size:22px;line-height:1;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center}
.cbfab:hover{background:#7456bd}
.cbfab.on{background:#1f9d55}
.cbwin{user-select:text;-webkit-user-select:text}
.cbwin .wbbar{user-select:none;-webkit-user-select:none;background:#4b3590}
.cbwin.min .cbbody{display:none}
.cbbody{flex:1;min-height:0;display:flex;flex-direction:column;background:#f6f8fb}
.cbmsgs{flex:1;min-height:0;overflow:auto;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
.cbmsg{max-width:92%;padding:8px 11px;border-radius:12px;font-size:14px;line-height:1.45;overflow-wrap:anywhere}
.cbmsg p{margin:0 0 6px}
.cbmsg p:last-child{margin-bottom:0}
.cbmsg ul,.cbmsg ol{margin:4px 0 6px 20px;padding:0}
.cbmsg code{background:rgba(120,130,150,.18);padding:0 4px;border-radius:4px;font-size:13px}
.cbmsg math{font-size:1.05em}
.cbmsg math[display="block"]{display:block;text-align:center;margin:6px 0;overflow-x:auto;overflow-y:hidden;max-width:100%}
.cbmsg.user{align-self:flex-end;background:#204f7a;color:#fff;white-space:pre-wrap}
.cbmsg.bot{align-self:flex-start;background:#fff;color:#1c2633;border:1px solid #d7e0ec}
.cbmsg.wait{opacity:.7;font-style:italic}
.cbmsg.err{background:#fdecea;border-color:#f3b8b2;color:#8a1f17}
.cbchips{display:flex;flex-wrap:wrap;gap:6px}
.cbchips button{width:auto !important;min-height:0 !important;padding:5px 10px;border:1px solid #cdd6e2;border-radius:99px;background:#fff;color:#1c2633;font-size:13px;cursor:pointer}
.cbchips button:hover{background:#eef3f9}
.cbnote{padding:3px 12px;font-size:11px;color:#667;background:#f6f8fb}
.cbform{display:flex;gap:6px;align-items:flex-end;padding:8px;border-top:1px solid #d7e0ec;background:#fff}
.cbform textarea{flex:1;min-height:0 !important;margin:0 !important;resize:none;font:inherit;font-size:14px;padding:6px 8px;border:1px solid #bbb;border-radius:8px;color:#111;background:#fff;box-sizing:border-box}
.cbform select{width:auto !important;min-height:34px;margin:0;padding:0 4px;border:1px solid #bbb;border-radius:8px;background:#fff;color:#111;font-size:13px}
.cbform .cbsend{width:auto !important;min-height:34px !important;padding:0 14px !important;border:0;border-radius:8px;background:#4b3590;color:#fff;font-size:14px;cursor:pointer}
.cbform .cbsend:disabled{opacity:.5;cursor:default}
`;
  document.head.appendChild(st);
}

// Turns an answer into safe HTML: text is escaped, **bold**, `code`, lists and $maths$ are shown nicely
function chatHtml(text) {
  const store = [];
  const stash = (tex, display, whole) => {
    if (!display && (/^\s|\s$/.test(tex) || /^[\d.,]+$/.test(tex))) return whole;   // "$5 and $6" is money, not maths
    store.push([tex.trim(), display]); return '\u0000' + (store.length - 1) + '\u0000';
  };
  let s = String(text)
    .replace(/\$\$([\s\S]+?)\$\$/g, (m, a) => stash(a, true, m))
    .replace(/\\\[([\s\S]+?)\\\]/g, (m, a) => stash(a, true, m))
    .replace(/\\\(([\s\S]+?)\\\)/g, (m, a) => stash(a, false, m))
    .replace(/\$([^$\n]+?)\$/g, (m, a) => stash(a, false, m));
  s = esc(s);
  const inline = t => t.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  const out = []; let list = null;
  const flush = () => { if (list) { out.push('<' + list.t + '>' + list.items.join('') + '</' + list.t + '>'); list = null; } };
  const item = (t, li) => { if (!list || list.t !== t) { flush(); list = {t, items: []}; } list.items.push('<li>' + inline(li) + '</li>'); };
  s.split('\n').forEach(raw => {
    const ln = raw.trimEnd(); let m;
    if ((m = ln.match(/^\s*[-*•]\s+(.*)$/))) item('ul', m[1]);
    else if ((m = ln.match(/^\s*\d+[.)]\s+(.*)$/))) item('ol', m[1]);
    else if (!ln.trim()) flush();
    else { flush(); const h = ln.match(/^#{1,4}\s+(.*)$/); out.push(h ? '<p><b>' + inline(h[1]) + '</b></p>' : '<p>' + inline(ln) + '</p>'); }
  });
  flush();
  return out.join('').replace(/\u0000(\d+)\u0000/g, (m, i) => {
    const [tex, display] = store[+i];
    try { if (window.temml) { const h = sanitize(texToMath(tex, display)); if (h !== null) return h; } } catch (e) {}
    return esc(display ? '$$' + tex + '$$' : '$' + tex + '$');   // could not be drawn: show it as typed
  });
}

// Makes a fixed-position window draggable by its bar and resizable from its corner grip; remembers where it was left
function makeFloating(el, bar, grip, key, dw, dh, off) {
  const save = () => {
    try { localStorage.setItem(key, JSON.stringify({l: el.offsetLeft, t: el.offsetTop, w: el.offsetWidth, h: el.classList.contains('min') ? (parseFloat(el.dataset.h) || dh) : el.offsetHeight})); } catch (e) {}
  };
  const clamp = () => {
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(-(w - 90), Math.min(innerWidth - 90, el.offsetLeft)) + 'px';
    el.style.top = Math.max(0, Math.min(innerHeight - 40, el.offsetTop)) + 'px';
    if (!el.classList.contains('min')) { el.style.width = Math.min(w, innerWidth) + 'px'; el.style.height = Math.min(h, innerHeight) + 'px'; }
  };
  let box = null;
  try { box = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) {}
  const w0 = Math.min(box && box.w > 300 ? box.w : dw, innerWidth - 16), h0 = Math.min(box && box.h > 200 ? box.h : dh, innerHeight - 16);
  el.style.width = w0 + 'px'; el.style.height = h0 + 'px'; el.dataset.h = String(h0);
  el.style.left = (box ? box.l : Math.max(8, innerWidth - w0 - 24 - off)) + 'px';
  el.style.top = (box ? box.t : Math.max(8, innerHeight - h0 - 84 - off / 2)) + 'px';
  clamp();
  window.addEventListener('resize', () => { if (!el.hidden) clamp(); });

  bar.addEventListener('pointerdown', e => {   // drag by the title bar
    if (e.target.closest('button,input,select')) return;
    e.preventDefault();
    const dx = e.clientX - el.offsetLeft, dy = e.clientY - el.offsetTop;
    bar.setPointerCapture(e.pointerId);
    const move = ev => {
      el.style.left = Math.max(-(el.offsetWidth - 90), Math.min(innerWidth - 90, ev.clientX - dx)) + 'px';
      el.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px';
    };
    const up = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); save(); };
    bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  });
  grip.addEventListener('pointerdown', e => {   // resize from the bottom-right corner
    e.preventDefault(); e.stopPropagation();
    grip.setPointerCapture(e.pointerId);
    const sx = e.clientX, sy = e.clientY, w = el.offsetWidth, h = el.offsetHeight, l = el.offsetLeft, t = el.offsetTop;
    const move = ev => {
      const nw = Math.max(300, Math.min(innerWidth - l, w + ev.clientX - sx)), nh = Math.max(200, Math.min(innerHeight - t, h + ev.clientY - sy));
      el.style.width = nw + 'px'; el.style.height = nh + 'px'; el.dataset.h = String(nh);
    };
    const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); save(); };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  });
  return {clamp, save};
}

function buildChat() {
  const tb = (t, label, title) => `<button type="button" data-t="${t}" title="${title}" aria-label="${title}">${label}</button>`;
  const el = document.createElement('div');
  el.className = 'wbwin cbwin'; el.tabIndex = -1;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Maths tutor');
  el.innerHTML =
    '<div class="wbbar"><span class="wbttl">✧ Ask here</span><span class="wbtools"></span>' +
      tb('clear', '🗑', 'Start a new conversation') + tb('min', '–', 'Minimise') + tb('close', '×', 'Close') + '</div>' +
    '<div class="cbbody"><div class="cbmsgs" aria-live="polite"></div>' +
      '<div class="cbform"><select class="cbmode" aria-label="Kind of answer"><option value="quick">Quick answer</option><option value="deep">Explain in depth</option></select>' +
      '<textarea rows="2" maxlength="1500" placeholder="Share your confusion…" aria-label="Your question"></textarea>' +
      '<button type="button" class="cbsend">Send</button></div></div>' +
    '<div class="wbgrip" title="Drag to resize" aria-label="Resize the tutor window"></div>';
  document.body.appendChild(el);

  const bar = el.querySelector('.wbbar'), grip = el.querySelector('.wbgrip'), msgs = el.querySelector('.cbmsgs');
  const ta = el.querySelector('textarea'), sendBtn = el.querySelector('.cbsend'), modeSel = el.querySelector('.cbmode');
  const fl = makeFloating(el, bar, grip, CB_KEY, 420, 520, 40);
  let hist = [], busy = false;

  const addMsg = (role, content, asHtml) => {
    const m = document.createElement('div'); m.className = 'cbmsg ' + role;
    if (asHtml) m.innerHTML = content; else m.textContent = content;
    msgs.appendChild(m); msgs.scrollTop = msgs.scrollHeight;
    return m;
  };
   const welcome = () => {
       addMsg('bot', 'Hi! This is Rakib. How can I help you');
       msgs.appendChild(document.createElement('div'));
   };

  async function send(text) {
    text = String(text || '').trim().slice(0, 1500);
    if (!text || busy) return;
    busy = true; sendBtn.disabled = true;
    msgs.querySelectorAll('.cbchips').forEach(c => c.remove());
    hist.push({role: 'user', content: text});
    addMsg('user', text); ta.value = '';
    const wait = addMsg('bot', 'Thinking…'); wait.classList.add('wait');
    try {
      const page = labelOf(curId());   // the page being read, so the tutor can relate its answer to it
      const r = await workerRequest('/api/chat', {method: 'POST', body: JSON.stringify({mode: modeSel.value, page, messages: hist.slice(-10)})});
      const reply = String(r.reply || '').trim() || 'Sorry, I could not think of an answer. Please try again.';
      hist.push({role: 'assistant', content: reply});
      wait.classList.remove('wait'); wait.innerHTML = chatHtml(reply);
    } catch (err) {
      hist.pop(); ta.value = text;   // the question stays in the box so it can be sent again
      wait.classList.remove('wait'); wait.classList.add('err');
      wait.textContent = 'Sorry: ' + (err.message || err);
    } finally {
      busy = false; sendBtn.disabled = false; msgs.scrollTop = msgs.scrollHeight; ta.focus();
    }
  }

  sendBtn.addEventListener('click', () => send(ta.value));
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(ta.value); } });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    const t = b.dataset.t;
    if (t === 'close') closeChat();
    else if (t === 'clear') { if (!busy) { hist = []; msgs.innerHTML = ''; welcome(); } }
    else if (t === 'min') { el.classList.toggle('min'); b.textContent = el.classList.contains('min') ? '▢' : '–'; b.title = el.classList.contains('min') ? 'Restore' : 'Minimise'; fl.clamp(); }
  });
  welcome();
  cb = {el, focus: () => ta.focus()};
}

function closeChat() { if (cb) cb.el.hidden = true; cbFab?.classList.remove('on'); }
function toggleChat() {
  if (!cb) buildChat();
  else cb.el.hidden = !cb.el.hidden;
  cbFab.classList.toggle('on', !cb.el.hidden);
  if (!cb.el.hidden) cb.focus();
}
cbFab = document.createElement('button');
cbFab.type = 'button'; cbFab.className = 'cbfab'; cbFab.textContent = 'AI';
cbFab.title = 'Maths tutor: ask a question'; cbFab.setAttribute('aria-label', 'Open or close the maths tutor');
cbFab.addEventListener('click', toggleChat);
document.body.appendChild(cbFab);

/* ==========================================================================
   16e. INTERACTIVE FIGURE LAB
   A floating window (🔬 button, bottom right, above the 🤖 tutor button) for
   ALL visitors. Anyone can play with 2D graphs, 3D surfaces / manifolds and
   complex functions: type equations, change sliders, drag to rotate or pan.
   Nothing is saved to the page, so it never changes the notes. Drag it by
   its title bar, resize it from the corner grip. It stays open (with its
   figure) while you move between pages.
   ========================================================================== */
const FL_KEY = 'mathFigLabBox';
let fl = null, flFab = null;

{
  const st = document.createElement('style');
  st.textContent = `
.flfab{position:fixed;right:15px;bottom:138px;z-index:74;width:50px;height:50px;min-height:0 !important;padding:0 !important;border-radius:50%;border:0;background:#0f766e;color:#fff;font-size:22px;line-height:1;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center}
.flfab:hover{background:#13978c}
.flfab.on{background:#1f9d55}
.flwin .wbbar{background:#0f766e}
.flwin.min .flbody{display:none}
.flbody{flex:1;min-height:0;overflow:auto;padding:8px 10px 26px;background:#fff;color:#111;font-size:13px;user-select:text;-webkit-user-select:text}
.flbody input,.flbody select{min-height:28px !important;margin:0 !important;padding:2px 6px;border:1px solid #bbb;border-radius:6px;color:#111;background:#fff;box-sizing:border-box;font-size:13px;width:auto}
.flbody input[type=color]{width:36px;height:32px;padding:0;border:0;background:none}
.flbody input[type=checkbox]{min-height:0 !important;width:auto}
.flbody .flrow{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin:3px 0}
.flbody .flbtn{width:auto !important;min-height:26px !important;padding:2px 10px !important;border:1px solid #bbb;border-radius:6px;background:#f2f5f9;color:#111;font-size:12px;cursor:pointer}
.flbody .flbtn:hover{background:#e3e9f1}
.flbody .flnote{font-size:12px;color:#b42318;min-height:14px}
.flbody .flhelp{font-size:11.5px;line-height:1.35;color:#556;margin:4px 0}
.flbody .igraph{margin:8px 0}
`;
  document.head.appendChild(st);
}

/* ---------- 2D → complex / Argand plane: single-valued and multivalued functions ---------- */
// single: f is compiled text (in z − a). multi: branch points b (relative to a) and w from the angles followed round each
const AG = {
  square: {name: 'z²', f: 'z^2', info: 'Zero of order 2 at z = a.'},
  inverse: {name: '1/z', f: '1/z', info: 'Simple pole at z = a.'},
  cubic: {name: 'z³ − 1', f: 'z^3-1', info: 'Three zeros: the cube roots of 1, shifted by a.'},
  rational: {name: '(z² − 1)/(z² + 1)', f: '(z^2-1)/(z^2+1)', info: 'Zeros at a ± 1, poles at a ± i.'},
  exp: {name: 'e^z', f: 'exp(z)', info: 'No zeros or poles; period 2πi.'},
  sin: {name: 'sin z', f: 'sin(z)', info: 'Zeros at a + nπ.'},
  essential: {name: 'e^(1/z)', f: 'exp(1/z)', info: 'Essential singularity at z = a.'},
  log: {name: 'log z', b: [[0, 0]], sheets: 'Infinitely many sheets: each turn adds 2πi.', w: (r, t) => [Math.log(r[0]), t[0]]},
  sqrt: {name: '√z', b: [[0, 0]], sheets: 'Two sheets: one turn changes the sign.', w: (r, t) => [Math.sqrt(r[0]) * Math.cos(t[0] / 2), Math.sqrt(r[0]) * Math.sin(t[0] / 2)]},
  cbrt: {name: '∛z', b: [[0, 0]], sheets: 'Three sheets: three turns restore w.', w: (r, t) => [Math.cbrt(r[0]) * Math.cos(t[0] / 3), Math.cbrt(r[0]) * Math.sin(t[0] / 3)]},
  pair: {name: '√(z² − 1)', b: [[1, 0], [-1, 0]], sheets: 'Two branch points: a loop round one changes the sign, a loop round both does not.', w: (r, t) => { const m = Math.sqrt(r[0] * r[1]), h = (t[0] + t[1]) / 2; return [m * Math.cos(h), m * Math.sin(h)]; }}
};
const agOptions = () => '<option value="">Choose a function…</option>' + [['Single-valued functions', d => !d.b], ['Multivalued functions', d => d.b]]
  .map(([g, is]) => '<optgroup label="' + g + '">' + Object.entries(AG).filter(([, d]) => is(d)).map(([k, d]) => '<option value="' + k + '">' + d.name + '</option>').join('') + '</optgroup>').join('') +
  '<option value="new">＋ New single-valued function</option>';

function agBuild(host) {
  const el = document.createElement('div');
  el.innerHTML = '<div class="flrow"><b class="agname"></b><input class="agf" type="text" aria-label="f(z)" placeholder="f(z), e.g. z^2+1/z" style="flex:1;min-width:140px"><span>a = <input class="agx" type="number" step="0.1" aria-label="Real part of a" style="width:70px"> + <input class="agy" type="number" step="0.1" aria-label="Imaginary part of a" style="width:70px"> i</span><button class="flbtn" type="button" data-z="reset">Reset</button></div>' +
    '<div class="flrow agcutrow"><label><input class="agcut" type="checkbox"> <b>Branch cut</b> (single-valued)</label><span class="agopts">Branch k = <input class="agk" type="number" step="1" value="0" style="width:60px"> <span class="agang"></span></span></div>' +
    '<div class="flrow">Loop centre c = <input class="agcx" type="number" step="0.1" aria-label="Real part of c" style="width:70px"> + <input class="agcy" type="number" step="0.1" aria-label="Imaginary part of c" style="width:70px"> i <span class="agloops"></span><label><input class="agtap" type="checkbox"> tap the plane to place c</label></div>' +
    '<div class="agcard" aria-live="polite" style="border:3px solid;border-radius:10px;padding:8px 12px;margin:8px 0"></div>' +
    '<div class="agver" style="border-radius:10px;padding:8px 12px;margin:0 0 8px"></div>' +
    '<div class="agbook" style="overflow-x:auto;margin:0 0 8px"></div>' +
    '<div style="display:flex;flex-wrap:wrap;gap:8px">' + ['z-plane (Argand)', 'w-plane (path of w)', 'Riemann surface'].map(t => '<div style="flex:1;min-width:180px"><b>' + t + '</b><canvas style="display:block;width:100%;height:220px;border:1px solid #cdd6e2;border-radius:8px;touch-action:none"></canvas></div>').join('') +
    '</div>' +
    '<details><summary style="cursor:pointer;margin-top:4px">How to use</summary><div style="margin:4px 0">Drag the black point z. Red points are branch points, blue is the loop centre c, dashed red lines are cuts. A is where the circuits start. Press “Loop round c” once for each circuit.</div></details>';
  host.appendChild(el);
  const [cz, cw, cs] = el.querySelectorAll('canvas'), input = el.querySelector('.agf'), out = el.querySelector('.agver'), card = el.querySelector('.agcard'), loops = el.querySelector('.agloops');
  const bg = document.createElement('canvas');
  let key = 'log', d = AG.log, f = null, a, z, th, trail, wind, drag = null, timer = 0, stale = true;
  const stop = () => { clearInterval(timer); timer = 0; };
  const cutBox = el.querySelector('.agcut'), kBox = el.querySelector('.agk'), tap = el.querySelector('.agtap'), cx = el.querySelector('.agcx'), cy = el.querySelector('.agcy');
  let cen = null, alpha = [180, 180];   // cen null: c stays on the first branch point
  const centre = () => cen || pts(a)[0];
  let ph = null, shownK = null, A = null, done = 0;   // A: starting point of the circuits
  const mark = () => { done = 0; A = {z: z.slice(), t: th.slice()}; };
  const COL = ['#1d5fbf', '#c2410c', '#15803d', '#7e22ce', '#be123c', '#0f766e'];
  const colour = k => COL[mod(k, COL.length)];
  // [R, phi] of the value now on screen
  const live = w => d.b && key !== 'log' ? polar(mods(z), cutOn() ? angles(z, branchK()) : th) : [Math.hypot(...w), cutOn() || ph === null ? Math.atan2(w[1], w[0]) : ph];
  const cutOn = () => !!d.b && cutBox.checked;
  const sheets = () => key === 'log' ? 0 : key === 'cbrt' ? 3 : 2;   // 0 = infinitely many
  const branchK = () => Math.trunc(+kBox.value || 0);
  const mod = (x, m) => ((x % m) + m) % m;
  // the argument of (at − p) taken in (cut − 2π, cut]
  const princ = (at, p, i) => {
    const cut = cutOn() ? alpha[i] * Math.PI / 180 : Math.PI;
    const m = mod(cut - Math.atan2(at[1] - p[1], at[0] - p[0]), G_2PI);
    return cut - (m > G_2PI - 1e-9 ? 0 : m);
  };
  const mods = at => pts(a).map(p => Math.hypot(at[0] - p[0], at[1] - p[1]));
  // angles of branch k at a point: cut angles, with k turns added to the first
  const angles = (at, k) => pts(a).map((p, i) => princ(at, p, i) + (i ? 0 : G_2PI * k));
  // w = R e^(i phi), with phi not reduced, so that branches can be told apart
  const polar = (r, t) => key === 'sqrt' ? [Math.sqrt(r[0]), t[0] / 2] : key === 'cbrt' ? [Math.cbrt(r[0]), t[0] / 3] :
    key === 'pair' ? [Math.sqrt(r[0] * r[1]), (t[0] + t[1]) / 2] : (w => [Math.hypot(...w), Math.atan2(w[1], w[0])])(d.w(r, t));
  const piStr = t => (t / Math.PI).toFixed(2).replace(/^-(?=0\.00)/, '') + 'π';
  const expStr = (R, phi) => R.toFixed(3) + ' e^(i ' + piStr(phi) + ')';
  const wStr = (r, t) => key === 'log' ? (r[0] > 0 ? Math.log(r[0]).toFixed(3) : '−∞') + ' + i ' + piStr(t[0]) + '  =  ' + expStr(...polar(r, t)) : expStr(...polar(r, t));
  const currentK = () => {
    if (cutOn()) return sheets() ? mod(branchK(), sheets()) : branchK();
    const turns = pts(a).reduce((s, p, i) => s + Math.round((th[i] - princ(z, p, i)) / G_2PI), 0);
    return sheets() ? mod(turns, sheets()) : turns;
  };
  const ax = el.querySelector('.agx'), ay = el.querySelector('.agy');
  [ax, ay].forEach(x => x.addEventListener('input', () => {
    const na = [parseFloat(ax.value), parseFloat(ay.value)];
    if (na.every(Number.isFinite)) { stop(); move(z, na); }
  }));
  const pts = na => (d.b || [[0, 0]]).map(b => [na[0] + b[0], na[1] + b[1]]);
  const value = () => {
    if (!d.b) return f.f({z: [z[0] - a[0], z[1] - a[1]], p: {}});
    return d.w(mods(z), cutOn() ? angles(z, branchK()) : th);
  };
  const turnTo = (old, v) => { const s = Math.atan2(v[1], v[0]) - old; return old + s - G_2PI * Math.round(s / G_2PI); };
  // follow angles continuously (analytic continuation)
  const move = (nz, na) => {
    const P = pts(na), near = P.map(p => Math.hypot(nz[0] - p[0], nz[1] - p[1]) < 0.05);
    if (d.b && near.some(Boolean)) return;   // z may not pass through a branch point
    th = th.map((t, i) => near[i] ? t : turnTo(t, [nz[0] - P[i][0], nz[1] - P[i][1]]));
    if (na !== a) stale = true;
    const before = cutOn() && z && trail.length ? pts(a).map((p, i) => princ(z, p, i)) : null;
    z = nz; a = na;
    if (!A) mark();
    if (before && pts(a).some((p, i) => Math.abs(princ(z, p, i) - before[i]) > Math.PI)) trail.push(null);
    const w = value();
    if (w.every(Number.isFinite)) {
      ph = ph === null ? Math.atan2(w[1], w[0]) : turnTo(ph, w);
      trail.push([w[0], w[1], d.b ? currentK() : 0]); if (trail.length > 1500) trail.shift();
    }
    draw();
  };
  const reset = () => {
    stop(); a = [0, 0]; z = d.b ? [(d.b[0][0] || 0) + (d.b.length > 1 ? 0.8 : 1.5), 0] : [1.5, 0];
    th = (d.b || [[0, 0]]).map(() => 0); trail = []; ph = null; shownK = null; cen = null; A = null; done = 0; stale = true; move(z, a);
  };
  const compile = text => {
    try { const c = gCompile(text, G_CPLX); if (c.vars.size) throw new Error('use only z, i, pi and e'); f = c; return true; }
    catch (e) { out.textContent = e.message; return false; }
  };
  const set = k => {
    key = k; d = k === 'new' ? {name: 'f(z)', f: input.value || 'z^2+1', info: 'Your own function of z − a.'} : AG[k];
    input.style.display = k === 'new' ? '' : 'none';
    if (k === 'new') input.value = d.f;
    el.querySelector('.agname').textContent = 'w = ' + d.name + ', shifted by a';
    cs.parentNode.style.display = d.b ? '' : 'none';
    el.querySelector('.agcutrow').style.display = d.b ? '' : 'none';
    el.querySelector('.agang').innerHTML = (d.b || []).map((q, i) => 'cut angle' + (d.b.length > 1 ? (q[0] > 0 ? ' at a+1' : ' at a−1') : '') + ' <input class="agal" data-i="' + i + '" type="number" step="15" value="' + alpha[i] + '" style="width:64px">°').join(' ');
    el.querySelector('.agopts').style.display = cutBox.checked ? '' : 'none';
    kBox.value = 0;
    const names = !d.b ? ['a'] : d.b.length > 1 ? ['a+1', 'a−1', 'midway'] : ['a', 'elsewhere'];
    loops.innerHTML = names.map(n => '<button class="flbtn" type="button" data-c="' + n + '">c = ' + n + '</button>').join(' ') + ' <button class="flbtn" type="button" data-z="loop">↺ Loop round c</button>';
    if (!d.b && !compile(d.f)) return;
    reset();
  };
  const path = (c, p, colour, width) => { c.strokeStyle = colour; c.lineWidth = width; c.beginPath(); p.forEach((q, i) => { if (q) c[i && p[i - 1] ? 'lineTo' : 'moveTo'](q[0], q[1]); }); c.stroke(); };
  const dot = (c, p, colour) => { c.fillStyle = colour; c.beginPath(); c.arc(p[0], p[1], 6, 0, G_2PI); c.fill(); };
  const plane = (cv, R, back) => {
    const s = gSetup(cv); if (!s) return null;
    const k = Math.min(s.W, s.H) / (2 * R), P = p => [s.W / 2 + p[0] * k, s.H / 2 - p[1] * k];
    if (back) back(s, k);
    path(s.c, [[0, s.H / 2], [s.W, s.H / 2]], '#888', 1); path(s.c, [[s.W / 2, 0], [s.W / 2, s.H]], '#888', 1);
    return {...s, k, P};
  };
  const colourMap = (s, k) => {   // domain colouring behind the z-plane
    if (stale) {
      const nx = Math.ceil(s.W / 4), ny = Math.ceil(s.H / 4); bg.width = nx; bg.height = ny;
      const bc = bg.getContext('2d'), img = bc.createImageData(nx, ny);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const at = [(i * 4 - s.W / 2) / k, (s.H / 2 - j * 4) / k];
        const col = gDomainColour(d.b ? d.w(mods(at), angles(at, branchK())) : f.f({z: [at[0] - a[0], at[1] - a[1]], p: {}}));
        img.data.set([col[0], col[1], col[2], 130], (j * nx + i) * 4);
      }
      bc.putImageData(img, 0, 0); stale = false;
    }
    s.c.drawImage(bg, 0, 0, s.W, s.H);
  };
  const branches = () => {
    const n = sheets(), cur = currentK(), r = mods(z);
    const ks = n ? Array.from({length: n}, (_, k) => k) : [-2, -1, 0, 1, 2].map(k => k + (Math.abs(cur) > 2 ? cur : 0));
    return ks.map(k => { const t = angles(z, k); return {k, cur: k === cur, r, t, w: d.w(r, t)}; });
  };
  // returns [background, text colour, html] for the verdict box
  const verdict = () => {
    if (!d.b) return ['#dcfce7', '#14532d', '<b>Single-valued.</b> No branch points.'];
    const c = centre(), P = pts(a), rho = Math.hypot(z[0] - c[0], z[1] - c[1]), dist = P.map(p => Math.hypot(p[0] - c[0], p[1] - c[1]));
    const isBP = dist.some(x => x < 0.05), head = '<b style="font-size:15px">c ' + (isBP ? 'IS' : 'is NOT') + ' a branch point</b><br>';
    if (rho < 0.05 || dist.some(x => Math.abs(x - rho) < 0.05)) return ['#f1f5f9', '#1c2633', head + 'The loop hits a branch point. Move z.'];
    const m = dist.filter(x => x < rho).length, n = sheets(), changes = n ? m % n !== 0 : m !== 0;
    const k = currentK(), to = n ? mod(k + m, n) : k + m;
    return [changes ? '#ffedd5' : '#dcfce7', changes ? '#7c2d12' : '#14532d', head + 'This loop holds ' + m + ' branch point' + (m === 1 ? '' : 's') + ': ' +
      (changes ? 'branch ' + k + ' → ' + to : 'w comes back') + (changes && !isBP ? '<br>Shrink the loop to test c itself.' : '')];
  };
  // the textbook working: w at A, then after each complete circuit round c
  const book = () => {
    if (!d.b) return '';
    if (cutOn()) return '<b>Branch cut on:</b> circuits are not allowed to cross it, so w stays on branch ' + currentK() + '.';
    const c = centre(), rho = Math.hypot(A.z[0] - c[0], A.z[1] - c[1]), inside = pts(a).map(p => Math.hypot(p[0] - c[0], p[1] - c[1]) < rho ? 1 : 0);
    const m = inside.reduce((s, x) => s + x, 0), r = mods(A.z), first = d.w(r, A.t), sh = sheets();
    const rows = Array.from({length: Math.max(sh || 2, done) + 1}, (_, n) => {
      const t = A.t.map((v, i) => v + G_2PI * n * inside[i]), w = d.w(r, t), turn = n ? ' + ' + 2 * n + 'π' : '';
      const th1 = inside[0] ? 'θ<sub>1</sub>' + turn : 'θ<sub>1</sub>';
      const form = key === 'log' ? 'ln r + i(' + th1 + ')' : key === 'sqrt' ? '√r e<sup>i(' + th1 + ')/2</sup>' : key === 'cbrt' ? '∛r e<sup>i(' + th1 + ')/3</sup>' : '√(r<sub>1</sub>r<sub>2</sub>) e<sup>i(θ<sub>1</sub>+θ<sub>2</sub>' + (n * m ? ' + ' + 2 * n * m + 'π' : '') + ')/2</sup>';
      const same = Math.hypot(w[0] - first[0], w[1] - first[1]) < 1e-6, minus = Math.hypot(w[0] + first[0], w[1] + first[1]) < 1e-6;
      const note = !n ? 'start' : same ? '= starting value' : minus ? '= −(starting value)' : 'new value';
      const bg = n === done ? '#fff3b0' : 'transparent';
      return '<div style="background:' + bg + ';border-left:5px solid ' + (same ? '#15803d' : '#c2410c') + ';padding:4px 10px;margin:4px 0;color:#1c2633">' +
        '<b>' + (n ? 'After circuit ' + n : 'At A') + (n === done ? ' ◀ you are here' : '') + '</b><br>w = ' + form + ' = ' + wStr(r, t) + ' &nbsp;<b>' + note + '</b></div>';
    });
    return '<b>z = r e<sup>iθ</sup>, with r' + (d.b.length > 1 ? '<sub>1</sub>' : '') + ' = ' + r[0].toFixed(3) + ', θ<sub>1</sub> = ' + piStr(A.t[0]) + '</b>' + rows.join('');
  };
  function draw() {
    if (!trail) return;
    const w = value(), Z = plane(cz, 3, d.b && !cutOn() ? null : colourMap);
    if (!Z) return;
    [ax, ay].forEach((x, i) => { if (x !== document.activeElement) x.value = +a[i].toFixed(3); });
    (d.b ? pts(a) : [a]).forEach(p => dot(Z.c, Z.P(p), '#c74440'));
    pts(a).forEach((p, i) => {
      const at = (r, t) => Z.P([p[0] + r * Math.cos(t), p[1] + r * Math.sin(t)]), col = i ? '#388c46' : '#6042a6';
      path(Z.c, [Z.P(p), at(1, 0)], '#666', 1);
      path(Z.c, [Z.P(p), Z.P(z)], col, 1.5);
      const n = Math.min(600, Math.ceil(Math.abs(th[i]) * 20));
      path(Z.c, Array.from({length: n + 1}, (_, k) => { const t = th[i] * k / (n || 1); return at(0.35 + 0.04 * Math.abs(t) / Math.PI, t); }), col, 2);
      const m = at(Math.hypot(z[0] - p[0], z[1] - p[1]) / 2, th[i]);
      Z.c.fillStyle = col; Z.c.font = '13px sans-serif'; Z.c.fillText('r', m[0] + 4, m[1] - 4); Z.c.fillText('θ', ...at(0.6, th[i] / 2));
    });
    if (cutOn()) {
      Z.c.setLineDash([6, 4]);
      pts(a).forEach((p, i) => { const t = alpha[i] * Math.PI / 180; path(Z.c, [Z.P(p), Z.P([p[0] + 12 * Math.cos(t), p[1] + 12 * Math.sin(t)])], '#c0141c', 2.5); });
      Z.c.setLineDash([]);
    }
    const c = centre(), C = Z.P(c);
    Z.c.setLineDash([3, 3]); Z.c.strokeStyle = '#2d70b3'; Z.c.lineWidth = 1.2; Z.c.beginPath(); Z.c.arc(C[0], C[1], Math.hypot(z[0] - c[0], z[1] - c[1]) * Z.k, 0, G_2PI); Z.c.stroke(); Z.c.setLineDash([]);
    Z.c.fillStyle = '#2d70b3'; Z.c.beginPath(); Z.c.arc(C[0], C[1], 4, 0, G_2PI); Z.c.fill(); Z.c.fillText('c', C[0] + 6, C[1] + 13);
    [cx, cy].forEach((x, i) => { if (x !== document.activeElement) x.value = +c[i].toFixed(3); });
    const k = d.b ? currentK() : 0;
    if (d.b) { const q = Z.P(A.z); Z.c.fillStyle = '#111'; Z.c.font = 'bold 14px sans-serif'; Z.c.fillText('A', q[0] + 8, q[1] - 8); }
    dot(Z.c, Z.P(z), colour(k));
    const list = d.b ? branches() : [], R = Math.min(50, Math.max(2.5, ...trail.filter(Boolean).concat(list.map(q => q.w)).map(p => Math.max(Math.abs(p[0]), Math.abs(p[1])) * 1.1))), W = plane(cw, R);
    trail.forEach((p, i) => { if (i && p && trail[i - 1]) path(W.c, [W.P(trail[i - 1]), W.P(p)], colour(p[2]), 2.5); });
    if (w.every(Number.isFinite)) dot(W.c, W.P(w), colour(k));
    W.c.fillText('±' + R.toFixed(1), 6, 14);
    if (d.b) list.forEach(q => {
      const m = W.P(q.w); W.c.strokeStyle = '#c74440'; W.c.lineWidth = 1.5; W.c.beginPath(); W.c.arc(m[0], m[1], 8, 0, G_2PI); W.c.stroke();
      W.c.fillStyle = '#c74440'; W.c.fillText(String(q.k), m[0] + 10, m[1] - 6);
    });
    const fmt = v => v.every(Number.isFinite) ? v[0].toFixed(3) + (v[1] < 0 ? ' − ' : ' + ') + Math.abs(v[1]).toFixed(3) + 'i' : 'undefined';
    const [mr, phi] = live(w), at = d.b ? pts(a)[0] : a, t = d.b ? (cutOn() ? angles(z, branchK())[0] : th[0]) : Math.atan2(z[1] - a[1], z[0] - a[0]);
    const big = 'style="font-size:20px;font-weight:700;margin:2px 0"';
    card.style.borderColor = colour(k); card.style.background = colour(k) + '18';
    card.innerHTML = (d.b ? '<span style="background:' + colour(k) + ';color:#fff;border-radius:99px;padding:2px 10px;font-weight:700">Branch ' + k + '</span>' : '') +
      '<div ' + big + '>w = <span style="color:' + colour(k) + '">' + (w.every(Number.isFinite) ? expStr(mr, phi) : 'undefined') + '</span></div>' +
      (key === 'log' && d.b ? '<div>log form: ' + Math.log(mods(z)[0]).toFixed(3) + ' + i ' + piStr(t) + '</div>' : '') +
      '<div>z − ' + (d.b && d.b.length > 1 ? '(a+1)' : 'a') + ' = ' + expStr(Math.hypot(z[0] - at[0], z[1] - at[1]), t) + '</div>';
    if (shownK !== null && shownK !== k && card.animate) card.animate([{background: colour(k), transform: 'scale(1.03)'}, {background: colour(k) + '18', transform: 'scale(1)'}], 700);
    shownK = k;
    const [bg2, fg2, html] = verdict();
    out.style.background = bg2; out.style.color = fg2; out.innerHTML = html;
    el.querySelector('.agbook').innerHTML = book();
    if (d.b) surface();
  }
  // log: helicoid; roots: height = Re w over 2 or 3 turns. √(z² − 1) is shown near the point a + 1
  function surface() {
    const S = gSetup(cs); if (!S) return;
    const isLog = key === 'log', n = key === 'cbrt' ? 3 : 2, now = cutOn() ? angles(z, branchK()) : th, t0 = isLog ? now[0] : polar(mods(z), now)[1] * n, turns = Math.floor((t0 + Math.PI) / G_2PI);
    const lo = isLog ? Math.min(-1, turns - 1) * G_2PI : 0, hi = isLog ? Math.max(1, turns + 1) * G_2PI : n * G_2PI;
    const P = (r, t) => {
      const h = isLog ? (t - (lo + hi) / 2) / (hi - lo) * 4 : (n === 3 ? Math.cbrt(r) : Math.sqrt(r)) * Math.cos(t / n), x = r * Math.cos(t), y = r * Math.sin(t), k = Math.min(S.W, S.H) / 8;
      return [S.W / 2 + (x * 0.9 - y * 0.45) * k, S.H / 2 - (h + (x * 0.2 + y * 0.4) * 0.8) * k];
    };
    const N = Math.round((hi - lo) / G_2PI * 40), all = r => Array.from({length: N + 1}, (_, i) => P(r, lo + (hi - lo) * i / N));
    for (let i = 0; i <= N; i++) { const t = lo + (hi - lo) * i / N; path(S.c, [P(0, t), P(2.6, t)], '#9bbbe0', 1); }
    [0.8, 1.7, 2.6].forEach(r => path(S.c, all(r), '#6f86a3', 1));
    const r0 = Math.hypot(z[0] - a[0] - d.b[0][0], z[1] - a[1]);
    dot(S.c, P(Math.min(2.6, r0), isLog ? t0 : ((t0 % (n * G_2PI)) + n * G_2PI) % (n * G_2PI)), '#c74440');
  }
  const loop = () => {
    if (timer) return;
    const c = centre().slice(), t0 = Math.atan2(z[1] - c[1], z[0] - c[0]), r = Math.hypot(z[0] - c[0], z[1] - c[1]);
    if (r < 0.05 || (d.b && pts(a).some(p => Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - r) < 0.05))) return;
    cen = c; if (!done) mark(); let n = 0;
    timer = setInterval(() => {
      if (!el.isConnected) return stop();
      const q = t0 + G_2PI * ++n / 180;
      move([c[0] + r * Math.cos(q), c[1] + r * Math.sin(q)], a);
      if (n === 180) { stop(); done++; draw(); }
    }, 20);
  };
  const pos = e => { const r = cz.getBoundingClientRect(), k = Math.min(r.width, r.height) / 6; return [(e.clientX - r.left - r.width / 2) / k, -(e.clientY - r.top - r.height / 2) / k]; };
  cz.addEventListener('pointerdown', e => {
    stop(); const p = pos(e);
    if (tap.checked) { cen = p; tap.checked = false; mark(); draw(); return; }
    drag = Math.hypot(p[0] - a[0], p[1] - a[1]) < 0.45 || (d.b && pts(a).some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.45)) ? {from: p, a: a.slice()} : 'z';
    cz.setPointerCapture(e.pointerId);
  });
  cz.addEventListener('pointermove', e => {
    if (!drag) return;
    const p = pos(e);
    if (drag === 'z') move(p, a); else move(z, [drag.a[0] + p[0] - drag.from[0], drag.a[1] + p[1] - drag.from[1]]);
    mark(); draw();
  });
  cz.addEventListener('pointerup', () => { drag = null; }); cz.addEventListener('pointercancel', () => { drag = null; });
  input.addEventListener('input', () => { if (compile(input.value)) { d.f = input.value; reset(); } });
  el.addEventListener('click', e => { const t = e.target.dataset.z; if (t === 'reset') reset(); else if (t === 'loop') loop();
    const n = e.target.dataset.c; if (!n) return;
    stop(); const P = pts(a);
    cen = n === 'a' ? null : n === 'a+1' ? P[0] : n === 'a−1' ? P[1] : n === 'midway' ? a.slice() : [P[0][0] + 1, P[0][1] + 0.5];
    mark(); draw();
  });
  const redo = () => { stop(); trail = []; ph = null; stale = true; move(z, a); mark(); draw(); };
  el.addEventListener('input', e => {
    const x = e.target;
    if (x === cutBox) { el.querySelector('.agopts').style.display = x.checked ? '' : 'none'; th = pts(a).map((p, i) => princ(z, p, i)); redo(); }
    else if (x === kBox) redo();
    else if (x.classList.contains('agal')) { if (Number.isFinite(parseFloat(x.value))) { alpha[+x.dataset.i] = parseFloat(x.value); redo(); } }
    else if (x === cx || x === cy) { const c = [parseFloat(cx.value), parseFloat(cy.value)]; if (c.every(Number.isFinite)) { stop(); cen = c; mark(); draw(); } }
  });
  new ResizeObserver(() => { stale = true; draw(); }).observe(el);
  set(key);
  return {el, set, stop};
}

function buildFigLab() {
  const el = document.createElement('div');
  el.className = 'wbwin flwin'; el.tabIndex = -1;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Interactive Figure Lab');
  el.innerHTML =
    '<div class="wbbar"><span class="wbttl">🔬 Interactive Figure Lab</span><span class="wbtools"></span>' +
      '<button type="button" data-t="min" title="Minimise" aria-label="Minimise">–</button>' +
      '<button type="button" data-t="close" title="Close" aria-label="Close">×</button></div>' +
    '<div class="flbody">' +
      '<div class="flrow"><select class="gk" aria-label="Kind of figure"><option value="2d">2D graph</option><option value="3d">3D surface, curve, manifold</option><option value="cx">Complex function f(z)</option><option value="tf">Transformations</option></select>' +
        '<select class="gcoord" aria-label="Coordinate system" title="Choose a coordinate system and load a working example"><option value="cart2">Cartesian (2D)</option><option value="cart3">Cartesian (3D)</option><option value="polar">Polar</option><option value="cylindrical">Cylindrical</option><option value="spherical">Spherical</option><option value="complex">Complex plane</option></select>' +
        '<select class="gpre" aria-label="Examples" style="max-width:100%"></select>' +
        '<input class="gt" type="text" placeholder="Title (optional)" style="flex:1;min-width:120px"></div>' +
      '<div class="ge"></div>' +
      '<button class="flbtn" data-a="ae" type="button">＋ Line</button>' +
      '<div class="flnote"></div>' +
      '<div class="gprev"></div>' +
      '<div class="gp"></div>' +
      '<div class="flrow" style="font-size:12px">View: x <input class="xa" style="width:56px"> to <input class="xb" style="width:56px"> y <input class="ya" style="width:56px"> to <input class="yb" style="width:56px">' +
        '<span class="gz">z <input class="za" style="width:56px"> to <input class="zb" style="width:56px"></span> height <input class="hh" style="width:56px"> px' +
        '<span class="go3"><label style="margin-left:8px"><input class="gwf" type="checkbox"> mesh</label> <label style="margin-left:6px"><input class="gax" type="checkbox"> axes</label></span>' +
        '<span class="goc" style="margin-left:8px">Show <select class="gm"><option value="dc">Domain colouring</option><option value="map">Image of a grid</option></select></span></div>' +
      '<details><summary style="cursor:pointer;font-size:12px;color:#334">Help: what can I type?</summary><div class="flhelp"></div></details>' +
    '</div>' +
    '<div class="wbgrip" title="Drag to resize" aria-label="Resize the figure lab"></div>';
  document.body.appendChild(el);

  const q = s => el.querySelector(s);
  const bar = q('.wbbar'), grip = q('.wbgrip'), ge = q('.ge'), gp = q('.gp'), note = q('.flnote'), prev = q('.gprev'), help = q('.flhelp'), kSel = q('.gk'), pSel = q('.gpre');
  const fw = makeFloating(el, bar, grip, FL_KEY, 480, 600, 80);
  let kind = '2d', pstate = {}, shown = null, t = null, ag = null;
  const isAg = () => kind === '2d' && q('.gcoord').value === 'argand';
  const showArgand = () => {   // swap the graph controls for the Argand explorer
    const on = isAg();
    [ge, q('[data-a=ae]'), note, prev, gp, q('.xa').parentNode, q('details'), q('.gt')].forEach(x => { x.style.display = on ? 'none' : ''; });
    if (on) {
      pSel.innerHTML = agOptions();
      if (!ag) ag = agBuild(q('.flbody'));
      ag.el.style.display = '';
    } else if (ag) { ag.stop(); ag.el.style.display = 'none'; }
  };

  const HELP = {
      tf: TF_HELP,
    '2d': '<b>Piecewise</b>: <code>y={x&lt;0: -x, x&gt;=0: x^2}</code>. Also <code>!=</code> (or ≠), <code>and</code>, <code>or</code>, <code>else</code>: <code>y={x!=2: x+1, else: 5}</code>. <b>Calculus</b>: <code>sum(x^n/n!, n, 0, 5)</code>, <code>prod(k, k, 1, x)</code>, <code>diff(sin(x))</code>, <code>diff(x^3, 2)</code>, <code>int(exp(-t^2), t, 0, x)</code>, <code>x!</code>. <b>Constraints</b> (add as many as needed): <code>y=x^2 {x&gt;=0} {y&lt;=9}</code>. <b>Regions and equations</b>: <code>y&lt;=2x+1</code>, <code>x^2+y^2=25</code>. <code>|x|</code> works. Examples: <code>y=sin(a*x)</code>, <code>x=2</code>, <code>(1,2)</code>, polar <code>r=2*(1-cos(t))</code>, parametric <code>(cos(t), sin(t))</code> (fill “from/to” for t, e.g. 0 and 2*pi). Every other letter becomes a slider. Drag the graph to move it; ＋ and − zoom. <b>Vector calculus</b>: <code>field: P, Q</code>, <code>contour: f</code>, <code>grad: f</code>, <code>probe: a, b</code>, <code>line: x(t), y(t)</code>, <code>path: P, Q, x0, y0, time</code>.',
    '3d': '<code>z=f(x,y)</code> draws a surface. <code>(X(u,v), Y(u,v), Z(u,v))</code> draws a parametric surface: fill the u and v ranges (e.g. 0 to 2*pi). <code>(X(t), Y(t), Z(t))</code> draws a space curve (fill the t range). Drag to rotate; ⟳ spins the view; ▶ animates the first slider. <b>Vector calculus</b>: <code>field: P, Q, R</code>, <code>scalar: f</code>, <code>probe: a, b, c</code> (add dx, dy, dz for a direction), <code>surf: X, Y, Z</code> in u, v (normal = r_u × r_v), <code>path: P, Q, R, x0, y0, z0, time</code>.',
    'cx': 'Type f(z) with <code>z</code>, <code>i</code>, + − * / ^ and sin cos tan exp log sqrt sinh cosh tanh conj abs re im arg. Hue shows the argument, brightness the size: zeros are dark, poles are bright. Every other letter becomes a slider.'
  };
  const loadParams = p => { pstate = {}; Object.entries(isObj(p) ? p : {}).forEach(([n, v]) => { pstate[n] = {v: gNum(v && v.v, 1), min: gNum(v && v.min, -5), max: gNum(v && v.max, 5)}; }); shown = null; };
  const fixRow = r => {
    r.querySelector('.gc').style.display = kind === 'cx' ? 'none' : '';
    r.querySelector('.grg').style.display = kind === 'cx' ? 'none' : 'flex';
    r.querySelectorAll('.grg input').forEach((x, i) => { x.style.display = i < 2 || kind === '3d' ? '' : 'none'; });
    r.querySelector('.gs').placeholder = kind === '3d' ? 'z=…  or  (X, Y, Z)' : kind === 'cx' ? 'f(z)=…' : 'y=…';
  };
  const addRow = (s, c, rg) => {
    const r = document.createElement('div'); r.className = 'gr flrow';
    r.innerHTML = '<input class="gc" type="color">' +
      '<input class="gs" type="text" spellcheck="false" style="flex:1;min-width:150px;font-family:ui-monospace,Consolas,monospace">' +
      '<span class="grg" style="display:flex;gap:4px;align-items:center"><input title="From: x for y=…, t or u for curves and surfaces" placeholder="from" style="width:64px"><input title="To: x for y=…, t or u for curves and surfaces" placeholder="to" style="width:64px"><input title="v: from" placeholder="v from" style="width:64px"><input title="v: to" placeholder="to" style="width:64px"></span>' +
      '<button class="flbtn" data-a="rx" type="button" title="Remove this line" aria-label="Remove this line">×</button>';
    r.querySelector('.gc').value = gColor(c || G_COLORS[ge.children.length % G_COLORS.length]);
    r.querySelector('.gs').value = s || '';
    (Array.isArray(rg) ? rg : []).forEach((v, i) => { const x = r.querySelectorAll('.grg input')[i]; if (x) x.value = v; });
    ge.appendChild(r); fixRow(r);
  };
  const rows = () => [...ge.querySelectorAll('.gr')].map(r => {
    const rg = [...r.querySelectorAll('.grg input')].map(x => x.value.trim().slice(0, 40));
    while (rg.length && !rg[rg.length - 1]) rg.pop();
    const o = {s: r.querySelector('.gs').value.trim().slice(0, 300), c: r.querySelector('.gc').value};
    if (rg.length) o.r = rg;
    return o;
  }).filter(r => r.s).slice(0, 20);
  const setView = (w, z, h) => {
    ['xa', 'xb', 'ya', 'yb'].forEach((k, i) => { q('.' + k).value = w[i]; });
    q('.za').value = z ? z[0] : -5; q('.zb').value = z ? z[1] : 5;
    q('.hh').value = h || 360;
  };
  // Coordinate-system starter templates. The underlying graph engine remains
  // the same: these are mathematical parameterisations, not separate plotters.
  const loadCoordinateTemplate = coord => {
    const templates = {
      cart2: {k:'2d', title:'Cartesian function: y = sin(x)', e:[{s:'y=sin(x)'}], w:[-10,10,-2,2]},
      cart3: {k:'3d', title:'Cartesian surface: z = x² + y²', e:[{s:'z=x^2+y^2'}], w:[-3,3,-3,3], z:[0,18]},
      polar: {k:'2d', title:'Polar curve: cardioid', e:[{s:'r=2*(1-cos(t))',r:G_T}], w:[-5,5,-5,5]},
      cylindrical: {k:'3d', title:'Cylindrical coordinates: circular cylinder', e:[{s:'(2*cos(u),2*sin(u),v)',r:['0','2*pi','-3','3']}], w:[-3,3,-3,3],z:[-3,3]},
      spherical: {k:'3d', title:'Spherical coordinates: sphere', e:[{s:'(2*sin(v)*cos(u),2*sin(v)*sin(u),2*cos(v))',r:G_UV}], w:[-2.5,2.5,-2.5,2.5],z:[-2.5,2.5]},
      complex: {k:'cx', title:'Complex function: log(z)', e:[{s:'log(z)'}], w:[-3,3,-2.2,2.2]}
    };
    if (coord === 'argand') { showArgand(); return; }
    const p = templates[coord]; if (!p) return;
    kind = p.k; kSel.value = kind; q('.gt').value = p.title;
    ge.innerHTML = ''; p.e.forEach(e => addRow(e.s,e.c,e.r));
    setView(p.w,p.z,420); loadParams({}); q('.gm').value='dc';
    applyKind(); q('.gcoord').value = coord; update();
  };
  const COORDS = {'2d': [['cart2', 'Cartesian (2D)'], ['polar', 'Polar'], ['argand', 'Complex / Argand plane']], '3d': [['cart3', 'Cartesian (3D)'], ['cylindrical', 'Cylindrical'], ['spherical', 'Spherical']], cx: [['complex', 'Complex plane']]};
  // which coordinate system an example belongs to
  const systemOf = ([name, p]) => {
    if (kind === 'cx') return 'complex';
    if (kind === '2d') return p.e.some(e => /^r\s*=/.test(e.s)) ? 'polar' : 'cart2';
    if (/cylind|spiral ramp|helicoid|riemann|square-root/i.test(name)) return 'cylindrical';
    return /spheric|^sphere$|ellipsoid|through a sphere/i.test(name) ? 'spherical' : 'cart3';
  };
  // an empty or minimal starting figure on the chosen system
  const newGraph = () => {
    const sys = COORDS[kind] ? q('.gcoord').value : '';
    const start = {polar: ['r=1', G_T], cylindrical: ['(1*cos(u), 1*sin(u), v)', ['0', '2*pi', '-2', '2']], spherical: ['(1*sin(v)*cos(u), 1*sin(v)*sin(u), 1*cos(v))', ['0', '2*pi', '0', 'pi']]}[sys] || ['', []];
    ge.innerHTML = ''; q('.gt').value = ''; addRow(start[0], '', start[1]);
    setView(kind === '2d' ? [-10, 10, -6, 6] : [-5, 5, -5, 5], null, 360);
    loadParams({}); q('.gm').value = 'dc'; update();
    ge.querySelector('.gs').focus();
  };
  const fillCoords = () => {   // only the systems that belong to this kind of figure
    const c = q('.gcoord'), list = COORDS[kind] || [], old = c.value;
    c.innerHTML = list.map(([v, l]) => '<option value="' + v + '">' + l + '</option>').join('');
    if (list.length) c.value = list.some(x => x[0] === old) ? old : list[0][0];
    c.style.display = list.length ? '' : 'none';
  };
  const applyKind = () => {
    kSel.value = kind; fillCoords();
    const sys = COORDS[kind] ? q('.gcoord').value : '';
    pSel.innerHTML = '<option value="">Examples or new graph…</option><option value="new">＋ New graph</option>' +
      gExampleOptions(kind, p => !sys || systemOf(p) === sys);
    help.innerHTML = HELP[kind];
    q('.gz').style.display = kind === '3d' ? '' : 'none';
    q('.go3').style.display = kind === '3d' ? '' : 'none';
    q('.goc').style.display = kind === 'cx' ? '' : 'none';
    ge.querySelectorAll('.gr').forEach(fixRow);
    showArgand();
  };
  const loadPreset = (k, i) => {
    const p = G_PRESETS[k][i][1];
    ge.innerHTML = ''; q('.gt').value = '';
    p.e.forEach(e => addRow(e.s, e.c, e.r));
    setView(p.w || (k === '2d' ? [-10, 10, -6, 6] : [-5, 5, -5, 5]), p.z, 360);
    loadParams(p.p);
    q('.gm').value = p.m || 'dc';
    applyKind(); update();
  };
  const syncParams = built => {   // one line of settings for each slider letter
    const key = built.vars.join(',');
    if (key === shown) return; shown = key; gp.innerHTML = '';
    built.vars.forEach(n => {
      const p = pstate[n] || (pstate[n] = {...(built.defs?.[n] || {v: 1, min: -5, max: 5})});
      const r = document.createElement('div'); r.className = 'flrow'; r.style.fontSize = '12px';
      r.innerHTML = '<b style="width:22px">' + esc(n) + '</b>value <input data-k="v" style="width:60px"> min <input data-k="min" style="width:60px"> max <input data-k="max" style="width:60px">';
      r.querySelectorAll('input').forEach(i => { i.value = p[i.dataset.k]; i.addEventListener('input', () => { p[i.dataset.k] = gNum(i.value, p[i.dataset.k]); schedule(); }); });
      gp.appendChild(r);
    });
  };
  const read = () => {
    const num = k => parseFloat(q('.' + k).value);
    const w = ['xa', 'xb', 'ya', 'yb'].map(num), e = rows(), built = gBuild({k: kind, e});
    const p = {}; built.vars.forEach(n => { p[n] = {...(pstate[n] || built.defs?.[n] || {v: 1, min: -5, max: 5})}; });
    const data = {k: kind, t: q('.gt').value.trim().slice(0, 200), h: Math.min(1400, Math.max(160, parseFloat(q('.hh').value) || 360)), w, e, p, pw: 100};
    if (kind === '3d') { data.z = ['za', 'zb'].map(num); data.wf = q('.gwf').checked; data.ax = q('.gax').checked; }
    if (kind === 'cx') data.m = q('.gm').value;
    return {built, data};
  };
  const valid = data => data.w.every(Number.isFinite) && data.w[0] < data.w[1] && data.w[2] < data.w[3] && (!data.z || (data.z.every(Number.isFinite) && data.z[0] < data.z[1]));
  function update() {
    if (isAg()) return;
    const {built, data} = read(); syncParams(built);
    note.textContent = valid(data) ? built.errs.join(' · ') : 'The view needs “from” smaller than “to” (numbers) for x, y' + (kind === '3d' ? ' and z.' : '.');
    if (!valid(data)) return;
    prev.innerHTML = '';
    const fig = document.createElement('div'); fig.className = 'igraph'; fig.style.color = '#111';
    fig.setAttribute('data-graph', JSON.stringify(data));
    prev.appendChild(fig); mountGraph(fig, false);
  }
  function schedule() { clearTimeout(t); t = setTimeout(update, 150); }

  el.addEventListener('input', schedule);
  el.addEventListener('change', e => {
    if (e.target === kSel) { kind = kSel.value; loadPreset(kind, 0); }
    else if (e.target === pSel && pSel.value !== '') { if (isAg()) ag.set(pSel.value); else if (pSel.value === 'new') newGraph(); else loadPreset(kind, +pSel.value); pSel.value = ''; }
    else if (e.target.matches('.gcoord')) loadCoordinateTemplate(e.target.value);
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-a],[data-t]'); if (!b) return;
    if (b.dataset.a === 'ae') { addRow('', '', []); ge.lastChild.querySelector('.gs').focus(); }
    else if (b.dataset.a === 'rx') { b.closest('.gr').remove(); schedule(); }
    else if (b.dataset.t === 'close') closeFigLab();
    else if (b.dataset.t === 'min') { el.classList.toggle('min'); b.textContent = el.classList.contains('min') ? '▢' : '–'; b.title = el.classList.contains('min') ? 'Restore' : 'Minimise'; fw.clamp(); }
  });
  el.addEventListener('keydown', e => { if (e.key === 'Escape') closeFigLab(); });

  q('.gwf').checked = true; q('.gax').checked = true;
  loadPreset(kind, 0);
  fl = {el, focus: () => { const s = q('.gs'); if (s) s.focus(); }};
}

function closeFigLab() { if (fl) fl.el.hidden = true; flFab?.classList.remove('on'); }
function toggleFigLab() {
  if (!fl) buildFigLab();
  else fl.el.hidden = !fl.el.hidden;
  flFab.classList.toggle('on', !fl.el.hidden);
  if (!fl.el.hidden) fl.focus();
}
flFab = document.createElement('button');
flFab.type = 'button'; flFab.className = 'flfab'; flFab.textContent = '🔬';
flFab.title = 'Interactive Figure Lab: explore 2D graphs, 3D surfaces and complex functions'; flFab.setAttribute('aria-label', 'Open or close the Interactive Figure Lab');
flFab.addEventListener('click', toggleFigLab);
document.body.appendChild(flFab);

/* ==========================================================================
   16f. FONT SWITCH
   An "Aa" button in the page heading, right beside the Google search box, for
   ALL visitors. Two choices for the whole website: the site's existing font,
   or Times New Roman. The choice is remembered on this device. Code and
   equation-entry boxes keep their monospace font. (If the search box is not
   in index.html, the button floats at the bottom right instead.)
   ========================================================================== */
const FONT_KEY = 'mathSiteFont2';
let fontFab = null;

{
  const st = document.createElement('style');
  st.textContent = `
html.ff-classic *:not(code):not(pre):not(kbd):not(samp):not(.gs):not(math):not(math *){font-family:Papyrus,"Papyrus Std",Cambria,"Segoe UI Symbol","Times New Roman",serif !important}
html.ff-times *:not(code):not(pre):not(kbd):not(samp):not(.gs){font-family:"Times New Roman",Times,"Liberation Serif",serif !important}
.fontbtn{flex:none;box-sizing:border-box;min-width:36px;height:36px;min-height:0 !important;width:auto !important;margin:0 0 0 8px;padding:0 10px !important;border:1px solid #fff;border-radius:8px;background:transparent !important;color:#fff !important;font-size:15px;font-weight:700;line-height:1;cursor:pointer;vertical-align:middle;display:inline-flex;align-items:center;justify-content:center;box-shadow:none}
.fontbtn:hover{background:transparent !important;opacity:.75}
.fontbtn.on{background:transparent !important;color:#fff !important;border-color:#fff;text-decoration:underline}
.fontbtn.float{position:fixed;right:15px;bottom:198px;z-index:74;width:50px !important;height:50px;margin:0;border-radius:50%}
.fontbtn.float.on{background:transparent !important}
`;
  document.head.appendChild(st);
}

const useTimes = () => document.documentElement.classList.contains('ff-times');
const FONTS = ['journal', 'classic', 'times'];
const FONT_NAMES = {journal: 'Journal sans', classic: 'Original (Papyrus)', times: 'Times New Roman'};
let curFont = 'journal';
function setFont(f) {
  curFont = FONTS.includes(f) ? f : 'journal';
  const root = document.documentElement.classList;
  root.toggle('ff-classic', curFont === 'classic');
  root.toggle('ff-times', curFont === 'times');
  try { localStorage.setItem(FONT_KEY, curFont); } catch (e) {}
  if (!fontFab) return;
  fontFab.classList.toggle('on', curFont !== 'journal');
  fontFab.title = 'Font: ' + FONT_NAMES[curFont] + ' (click to change)';
  fontFab.setAttribute('aria-label', fontFab.title);
}
fontFab = document.createElement('button');
fontFab.type = 'button'; fontFab.className = 'fontbtn'; fontFab.textContent = 'Aa';
fontFab.addEventListener('click', () => {
  setFont(FONTS[(FONTS.indexOf(curFont) + 1) % FONTS.length]);
  if (!editing) refresh();   // canvas text is painted pixels, so the figures must be drawn again
});
// The style sheet cannot reach text drawn on a canvas: change its font family as it is painted
{
  const proto = CanvasRenderingContext2D.prototype, font = Object.getOwnPropertyDescriptor(proto, 'font');
  for (const name of ['fillText', 'strokeText', 'measureText']) {
    const draw = proto[name];
    proto[name] = function (...args) {
      if (!useTimes()) return draw.apply(this, args);
      const was = font.get.call(this);
      font.set.call(this, was.replace(/([\d.]+(?:px|pt|rem|em|%)(?:\/\S+)?\s+).*$/, '$1"Times New Roman", Times, "Liberation Serif", serif'));
      try { return draw.apply(this, args); } finally { font.set.call(this, was); }
    };
  }
}
{
  const gbox = $('googleSearchBox');
  if (gbox && gbox.parentNode) {
    gbox.insertAdjacentElement('afterend', fontFab);   // in the heading, right beside the Google search box
    const gq = $('googleQ'), h = gq ? gq.getBoundingClientRect().height : 0;
    if (h >= 28 && h <= 60) fontFab.style.height = Math.round(h) + 'px';   // same height as the search field
  } else { fontFab.classList.add('float'); document.body.appendChild(fontFab); }
}
{ let saved = null; try { saved = localStorage.getItem(FONT_KEY); } catch (e) {} setFont(saved); }

/* ==========================================================================
   16g. COLOUR THEMES
   A small round icon in the page heading, right beside the "Aa" font button,
   for ALL visitors. Each click moves to the next theme:
     1. Original blue   (the site as it is, blue artwork header)
     2. Maroon          (every blue of the site becomes a matching maroon,
                         maroon-to-blue artwork header)
   It reads the site's own stylesheets and writes an override stylesheet, so
   it follows whatever colours index.html uses. The home-page header artwork
   takes its background colours from ART_COLORS below, so it changes with the
   theme too. The choice is remembered on this device. (If the Aa button
   floats, this one floats above it.)
   ========================================================================== */
const THEME_KEY = 'mathSiteTheme3';   // new key, so every visitor starts on the journal look
const THEMES = ['journal', 'blue', 'maroon'];
const THEME_NAMES = {journal: 'Journal', blue: 'Original blue', maroon: 'Maroon'};
// Colours of the home-page artwork for each theme (top, middle, bottom of the background, line tint, glow)
const ART_COLORS = {
  journal: {top: '#01324b', mid: '#01324b', bot: '#01324b', ink: '#d6eaff', glow: '#6db3ff'},
  blue:   {top: '#0b2a5e', mid: '#18468f', bot: '#2f80c8', ink: '#d6eaff', glow: '#6db3ff'},
  maroon: {top: '#4d0519', mid: '#6b0a27', bot: '#8f1736', ink: '#ffe3ea', glow: '#ff8fa8'}
};
let themeBtn = null, curTheme = 'journal';

{
  const st = document.createElement('style');
  st.textContent = `
.themebtn{min-width:36px !important;padding:0 8px !important}
.themebtn svg{display:block}
.themebtn.float{bottom:258px}

/* ---------- journal theme: academic-publisher look ---------- */
:root[data-theme=journal]{--navy:#01324b;--blue:#025e8d;--desk:light-dark(#fff,#0b1a24);--card:light-dark(#fff,#102431);--line:light-dark(#d5d5d5,#2b4251);--deskink:light-dark(#222,#e8eef2);--muted:light-dark(#555,#a9bac6)}
[data-theme] body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;line-height:1.6}
[data-theme] :is(h1,h2,h3,.ttl,.brand b,.dash-title){font-family:Merriweather,Georgia,"Times New Roman",serif;letter-spacing:0}
[data-theme] .top{box-shadow:none;border-bottom:4px solid #0b6e99}
[data-theme] .brand b{font-size:22px}
[data-theme] :is(.srch,.gsrch) input{border-radius:3px;border:1px solid #8a9aa5}
[data-theme] .btn{border-radius:3px}
[data-theme] .btn.pri{font-weight:700}
[data-theme] .hero{background:var(--navy);padding-top:44px;padding-bottom:44px}
[data-theme] .hero-art{display:none}
[data-theme] .hero h1{font-size:clamp(28px,4.5vw,40px);line-height:1.25}
[data-theme] .dash-card{border:1px solid var(--line);border-radius:3px;box-shadow:none;background:var(--card);transform:none}
[data-theme] .dash-card:hover{border-color:var(--blue);box-shadow:0 2px 8px rgba(0,0,0,.12);transform:none}
[data-theme] .dash-title{color:light-dark(#025e8d,#8fd0ee);text-align:left;font-size:18px;text-decoration:underline;text-underline-offset:3px;background:transparent}
[data-theme] :is(.side,.paper,.qzcard,.pn a,.list a,.live){border-radius:3px}
[data-theme] .paper{box-shadow:none;border:1px solid #d5d5d5}
[data-theme] .side a.on{background:light-dark(#eef6fa,#173447);color:inherit;border-left:4px solid var(--blue);font-weight:700}
[data-theme] .doc a,[data-theme] .crumb a{color:var(--blue);text-decoration:underline}
[data-theme] .doc{text-align:left;line-height:1.65}
[data-theme] .ttl.h1{color:#222;border-bottom:1px solid #d5d5d5;font-size:28px}
[data-theme] .foot{background:var(--navy);border-top:4px solid #0b6e99}

/* one shared left and right edge for header, banner, cards, pages and footer */
[data-theme] :is(.top .in,.hero .hero-layout,.dash-grid,.wrap:not(.nosb),.foot .in){max-width:none;margin-inline:0;padding-inline:max(20px,calc((100% - 1320px)/2))}
[data-theme] :is(.hero,.foot){padding-inline:0}
html :is(body,h1,h2,h3,.ttl,.brand b,.dash-title){font-family:"Merriweather Sans",-apple-system,"Segoe UI",Arial,sans-serif}
/* white two-row header */
[data-theme] .top{background:light-dark(#fff,#0b1a24);color:light-dark(#01324b,#e8eef2);border-bottom:1px solid var(--line)}
[data-theme] .top .in{gap:12px;padding-block:0 12px}
[data-theme] .brand{order:0;flex:1 1 0;flex-direction:row;align-items:baseline;flex-wrap:wrap;gap:4px 14px;padding-block:18px 6px}
[data-theme] .brand b{font-size:28px;font-weight:800}
[data-theme] .top :is(.fontbtn,.lgi,.edstate){order:1}
[data-theme] .top .fontbtn{color:inherit!important;border-color:currentColor}
[data-theme] .top .lgi{color:inherit}
[data-theme] .top .in::after{content:"";order:2;flex-basis:100%;border-top:2px solid #c5e0f4}
[data-theme] .top :is(.srch,.gsrch){order:3;flex:0 1 420px}
/* banner: title left, original maths artwork fading in on the right */
[data-theme] .hero-art{display:block;left:40%;width:60%;-webkit-mask-image:linear-gradient(90deg,transparent,#000 45%);mask-image:linear-gradient(90deg,transparent,#000 45%)}
[data-theme] .overall-progress{margin:0;order:2}
[data-theme] .hero .hero-copy{text-align:left}
/* cards: three equal columns, picture edge to edge */
[data-theme] .dash-grid{padding-block:44px;gap:20px}
@media(min-width:900px){[data-theme] .dash-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
[data-theme] .dash-card{padding:0;gap:0;overflow:hidden;border-radius:8px}
[data-theme] .dash-cover{height:200px;border-radius:0;background:#fff;border-bottom:1px solid var(--line)}
[data-theme] .dash-cover img{object-fit:contain}
[data-theme] .dash-title{padding:16px}
[data-theme] .side{top:150px;max-height:calc(100vh - 165px)}
[data-theme] .tools{top:142px}
[data-theme] .sbtog.fl{top:142px}
/* every theme: white header, text in the theme colour (!important beats the colour-theme overrides) */
[data-theme] .top{background:light-dark(#fff,#0b1a24)!important;color:light-dark(var(--navy),#e8eef2)!important}
[data-theme] .top .fontbtn{color:inherit!important;border-color:currentColor!important}
[data-theme] .side a.on{color:light-dark(var(--navy),#fff)!important}
/* same light look on every device, whatever its dark-mode setting */
:root[data-theme]{color-scheme:light}
/* phones: name on its own row, then links and buttons, then the search boxes */
@media(max-width:650px){
[data-theme] .brand{flex:1 1 100%;padding-block:12px 0}
[data-theme] .brand b{font-size:22px}
[data-theme] .tnav{margin-right:auto;padding-top:0}
[data-theme] .dash-grid{padding-block:24px}
}
/* course pages: one thin row */
@media(min-width:760px){
[data-theme] body:has(.wrap) .top .in{flex-wrap:nowrap;align-items:center;padding-block:10px}
[data-theme] body:has(.wrap) .top .in::after{display:none}
[data-theme] body:has(.wrap) .brand{flex:0 0 auto;flex-direction:column;align-items:flex-start;gap:0;padding:0;margin-right:auto}
[data-theme] body:has(.wrap) .brand b{font-size:21px}
[data-theme] body:has(.wrap) .brand span{font-size:12px}
[data-theme] body:has(.wrap) .top :is(.srch,.gsrch){order:1;flex:0 1 320px}
[data-theme] body:has(.wrap) .top :is(.fontbtn,.edstate){order:2}
[data-theme] body:has(.wrap) .tnav{order:3;flex-wrap:nowrap;padding:0}
[data-theme] body:has(.wrap) .side{top:84px;max-height:calc(100vh - 100px)}
[data-theme] body:has(.wrap) :is(.tools,.sbtog.fl){top:76px}
}
@media(max-width:650px){[data-theme] .top{position:static}[data-theme] .top :is(.srch,.gsrch){flex:1 1 100%}[data-theme] :is(.side,.tools){top:8px}[data-theme] .hero-art{opacity:.35}}
`;
  document.head.appendChild(st);
}

// ---------- colour maths ----------
const thRgbToHsl = (r, g, b) => {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d) {
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return {h, s, l};
};
// Reads one colour as written in CSS (#hex, rgb(), hsl(), white, black); null when it cannot be read
function thParse(tok) {
  tok = tok.trim().toLowerCase();
  if (tok === 'white') return {h: 0, s: 0, l: 1, a: 1};
  if (tok === 'black') return {h: 0, s: 0, l: 0, a: 1};
  if (tok[0] === '#') {
    let x = tok.slice(1);
    if (x.length === 3 || x.length === 4) x = [...x].map(c => c + c).join('');
    if (x.length !== 6 && x.length !== 8) return null;
    const n = [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16));
    if (n.some(Number.isNaN)) return null;
    return {...thRgbToHsl(n[0], n[1], n[2]), a: x.length === 8 ? parseInt(x.slice(6, 8), 16) / 255 : 1};
  }
  const m = tok.match(/^(rgba?|hsla?)\((.*)\)$/);
  if (!m) return null;
  const p = m[2].split(/[\s,\/]+/).filter(Boolean);
  if (p.length < 3) return null;
  const a = p[3] === undefined ? 1 : (p[3].endsWith('%') ? parseFloat(p[3]) / 100 : parseFloat(p[3]));
  if (m[1][0] === 'r') {
    const n = p.slice(0, 3).map(v => v.endsWith('%') ? parseFloat(v) * 2.55 : parseFloat(v));
    if (n.some(Number.isNaN) || Number.isNaN(a)) return null;
    return {...thRgbToHsl(n[0], n[1], n[2]), a};
  }
  const h = parseFloat(p[0]), s = parseFloat(p[1]) / 100, l = parseFloat(p[2]) / 100;
  if ([h, s, l, a].some(Number.isNaN)) return null;
  return {h: ((h % 360) + 360) % 360, s, l, a};
}
const thOut = c => 'hsla(' + c.h.toFixed(0) + ',' + (Math.min(1, Math.max(0, c.s)) * 100).toFixed(1) + '%,' + (Math.min(1, Math.max(0, c.l)) * 100).toFixed(1) + '%,' + (+c.a.toFixed(3)) + ')';

// Maroon: every blue of the site becomes a matching maroon, same lightness
function thColor(c) {
  if (c.s > 0.12 && c.h >= 195 && c.h <= 265) return {...c, h: 345, s: Math.min(1, c.s * 1.05)};
  return c;
}
const TH_COLOR = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|\b(?:white|black)\b/gi;
function thRemap(val) {
  if (!/#|rgb|hsl|white|black/i.test(val)) return val;
  const keep = []; const v = val.replace(/url\([^)]*\)/gi, m => { keep.push(m); return '\u0000' + (keep.length - 1) + '\u0000'; });
  const out = v.replace(TH_COLOR, tok => { const c = thParse(tok); return c ? thOut(thColor(c)) : tok; });
  return out.replace(/\u0000(\d+)\u0000/g, (m, i) => keep[+i]);
}

function thCss(rules) {
  let css = '';
  for (const r of rules) {
    if (r.type === 1) {
      let decl = '';
      for (let i = 0; i < r.style.length; i++) {
        const prop = r.style[i], val = r.style.getPropertyValue(prop), nv = thRemap(val);
        if (nv !== val) decl += prop + ':' + nv + ' !important;';
      }
      if (decl) css += r.selectorText + '{' + decl + '}';
    } else if (r.type === 4 || r.type === 12) {   // @media / @supports
      if (r.type === 4 && /print/i.test(r.conditionText || (r.media && r.media.mediaText) || '')) continue;
      const inner = thCss(r.cssRules);
      if (inner) css += (r.type === 4 ? '@media ' : '@supports ') + (r.conditionText || (r.media && r.media.mediaText) || '') + '{' + inner + '}';
    }
  }
  return css;
}

const TH_ICON = {
  journal: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="#01324b" stroke="#fff" stroke-width="1.5"/></svg>',
  blue: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="#4f9be8" stroke="#fff" stroke-width="1.5"/></svg>',
  maroon: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="#a31f3d" stroke="#fff" stroke-width="1.5"/></svg>'
};

function applyTheme(t, save) {
  if (!THEMES.includes(t)) t = 'journal';
  curTheme = t;
  document.documentElement.setAttribute('data-theme', t);
  // artwork colours: set on the page itself (not in a stylesheet) so the maroon recolouring below never touches them
  const art = ART_COLORS[t];
  for (const k in art) document.documentElement.style.setProperty('--art-' + k, art[k]);
  document.getElementById('themeCss')?.remove();   // so the site's own colours are read, not ours
  if (t === 'maroon') {
    let css = '';
    for (const sh of document.styleSheets) {
      let rules = null; try { rules = sh.cssRules; } catch (e) { continue; }   // other websites' stylesheets cannot be read
      if (rules) css += thCss(rules);
    }
    const s = document.createElement('style'); s.id = 'themeCss'; s.textContent = css; document.head.appendChild(s);
  }
  if (themeBtn) {
    const next = THEMES[(THEMES.indexOf(t) + 1) % THEMES.length];
    themeBtn.innerHTML = TH_ICON[t];
    themeBtn.title = 'Colour: ' + THEME_NAMES[t] + ' (click for ' + THEME_NAMES[next] + ')';
    themeBtn.setAttribute('aria-label', 'Colour theme: ' + THEME_NAMES[t] + '. Click to change to ' + THEME_NAMES[next]);
  }
  if (save) try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
  // interactive figures take their line colour from the page text: draw them again
  document.querySelectorAll('#docBody .igraph').forEach(el => { try { mountGraph(el, !!el.closest('.editing')); } catch (e) {} });
}

document.head.appendChild(Object.assign(document.createElement('link'), {rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Merriweather+Sans:wght@400;700;800&display=swap'}));
themeBtn = document.createElement('button');
themeBtn.type = 'button'; themeBtn.className = 'fontbtn themebtn';
themeBtn.addEventListener('click', () => applyTheme(THEMES[(THEMES.indexOf(curTheme) + 1) % THEMES.length], true));
if (fontFab && fontFab.parentNode && !fontFab.classList.contains('float')) fontFab.insertAdjacentElement('afterend', themeBtn);   // beside the "Aa" button
else { themeBtn.classList.add('float'); document.body.appendChild(themeBtn); }
{
  let saved = null; try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
  applyTheme(THEMES.includes(saved) ? saved : 'journal', false);   // an old saved "dark" choice simply falls back to blue
  window.addEventListener('load', () => { if (curTheme !== 'blue') applyTheme(curTheme, false); });   // again once every stylesheet has arrived
}

/* ==========================================================================
   16d. STABLE EDITING ENGINE
   Equations stay locked, single units. The browser's own block commands split
   text around locked elements, so block formatting is done here on the DOM,
   and inline formatting treats each equation as one ordinary character.
   ========================================================================== */
const BLOCKS = 'p,h1,h2,h3,h4,h5,h6,blockquote,li,div,td,th,pre,figcaption';
const NOT_INLINE = BLOCKS + ',ul,ol,table,hr,dl,figure,details,section,article,math[display="block"]';
const UNIT = '.eqi,math,.igraph';
const nativeExec = (c, v) => document.execCommand(c, false, v);
let undoStack = [], undoAt = -1, undoRoot = null, undoTimer = null, undoWatch = null;

// ---------- positions counted in characters; an equation or picture counts as one ----------
function atomsOf(root) {
  const out = [];
  const walk = n => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { if (c.length) out.push(c); }
      else if (c.nodeType === 1) { if (c.matches(UNIT + ',img')) out.push(c); else walk(c); }
    }
  };
  walk(root);
  return out;
}
const sizeOf = n => n.nodeType === 3 ? n.length : 1;
function offsetOf(root, node, off, atoms = atomsOf(root)) {
  const el = node.nodeType === 1 ? node : node.parentElement;
  let unit = el && el.closest(UNIT);
  if (unit && root.contains(unit)) {   // a point inside an equation moves to its edge
    unit = unit.parentElement.closest('.eqi') || unit;
    node = unit.parentNode; off = [...node.childNodes].indexOf(unit) + (off ? 1 : 0);
  }
  const point = document.createRange(); point.setStart(node, off);
  const r = document.createRange(); let pos = 0;
  for (const a of atoms) {
    if (a === node) return pos + off;
    r.selectNode(a);
    if (point.compareBoundaryPoints(Range.END_TO_START, r) < 0) break;
    pos += sizeOf(a);
  }
  return pos;
}
function pointAt(root, k, isEnd) {
  let pos = 0;
  for (const a of atomsOf(root)) {
    const len = sizeOf(a);
    if (isEnd ? k <= pos + len : k < pos + len) {
      if (a.nodeType === 3) return [a, Math.max(0, k - pos)];
      return [a.parentNode, [...a.parentNode.childNodes].indexOf(a) + (k > pos ? 1 : 0)];
    }
    pos += len;
  }
  return [root, root.childNodes.length];
}
function saveSel(root) {
  const s = getSelection();
  if (!s.rangeCount) return null;
  const r = s.getRangeAt(0);
  if (!root.contains(r.commonAncestorContainer)) return null;
  const atoms = atomsOf(root);
  return [offsetOf(root, r.startContainer, r.startOffset, atoms), offsetOf(root, r.endContainer, r.endOffset, atoms)];
}
function loadSel(root, p) {
  if (!p) return;
  const r = document.createRange(), collapsed = p[0] === p[1];
  const a = pointAt(root, p[0], collapsed), b = collapsed ? a : pointAt(root, p[1], true);
  r.setStart(...a); r.setEnd(...b);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  savedRange = r.cloneRange();
}

// ---------- repair the structure without changing what is shown ----------
function tidy(root) {
  root.querySelectorAll('.eqi .eqi').forEach(x => x.replaceWith(...x.childNodes));
  root.querySelectorAll('.eqi > math[display="block"]').forEach(m => m.parentElement.replaceWith(m));
  root.querySelectorAll('.eqi').forEach(x => { if (!x.querySelector('math')) x.replaceWith(...x.childNodes); });
  // loose text and equations directly in the page become one paragraph per run
  let run = [];
  const flush = () => {
    if (run.some(n => n.nodeType === 1 || n.nodeValue.trim())) {
      const p = document.createElement('p'); run[0].before(p); p.append(...run);
    }
    run = [];
  };
  [...root.childNodes].forEach(n => {
    if (n.nodeType === 3 || (n.nodeType === 1 && !n.matches(NOT_INLINE))) run.push(n); else flush();
  });
  flush();
  // a non-breaking space glued between an equation and a word stops the line from wrapping or justifying
  root.querySelectorAll('.eqi').forEach(x => {
    const a = x.nextSibling, b = x.previousSibling;
    if (a && a.nodeType === 3 && /^\u00a0\S/.test(a.nodeValue)) a.replaceData(0, 1, ' ');
    if (b && b.nodeType === 3 && /\S\u00a0$/.test(b.nodeValue)) b.replaceData(b.length - 1, 1, ' ');
  });
  lockMath(root);
}

// ---------- undo / redo (our own, because direct DOM changes are invisible to the browser's) ----------
function snapshot(root) {
  const c = root.cloneNode(true);
  c.querySelectorAll('.igraph').forEach(g => { g.innerHTML = ''; });
  c.querySelectorAll('img.sel').forEach(i => i.classList.remove('sel'));
  c.querySelectorAll('.tb-sel').forEach(x => { x.classList.remove('tb-sel'); if (!x.getAttribute('class')) x.removeAttribute('class'); });
  return c.innerHTML;
}
function commit() {
  clearTimeout(undoTimer);
  if (!undoRoot || !undoRoot.isConnected) return;
  const html = snapshot(undoRoot), sel = saveSel(undoRoot), cur = undoStack[undoAt];
  if (cur && cur.html === html) { if (sel) cur.sel = sel; return; }
  undoStack.splice(undoAt + 1);
  undoStack.push({html, sel});
  if (undoStack.length > 150) undoStack.shift();
  undoAt = undoStack.length - 1;
}
function travel(dir) {
  commit();
  const next = undoStack[undoAt + dir];
  if (!next) return;
  undoAt += dir;
  undoRoot.innerHTML = next.html;
  lockMath(undoRoot); mountGraphs(undoRoot, true);
  undoWatch.takeRecords();
  undoRoot.focus(); loadSel(undoRoot, next.sel);
}
function initEditor(root) {
  if (!root) return;
  if (undoWatch) undoWatch.disconnect();
  clearTimeout(undoTimer);
  tidy(root);
  undoRoot = root; undoStack = []; undoAt = -1; commit();
  undoWatch = new MutationObserver(() => { clearTimeout(undoTimer); undoTimer = setTimeout(commit, 350); });
  undoWatch.observe(root, {childList: true, subtree: true, characterData: true, attributes: true});
}

// ---------- block formatting: children are moved, never rebuilt ----------
function leafBlocks() {
  const root = $('docBody'), s = getSelection();
  if (!root || !s.rangeCount) return [];
  const rg = s.getRangeAt(0);
  if (!root.contains(rg.commonAncestorContainer)) return [];
  const atoms = atomsOf(root), end = offsetOf(root, rg.endContainer, rg.endOffset, atoms);
  const all = [...root.querySelectorAll(BLOCKS)].filter(b =>
    !b.matches('.igraph,.tw') && !b.closest('.eqi,math') && (b.matches('li') || !b.querySelector(BLOCKS)));
  if (rg.collapsed) {
    let n = rg.startContainer;
    while (n && n !== root && !all.includes(n)) n = n.parentNode;
    return n && n !== root ? [n] : [];
  }
  return all.filter(b => rg.intersectsNode(b) && offsetOf(root, b, 0, atoms) < end);
}
function rename(el, tag) {
  const n = document.createElement(tag);
  [...el.attributes].forEach(a => n.setAttribute(a.name, a.value));
  n.append(...el.childNodes); el.replaceWith(n);
  return n;
}
function setBlockTag(b, tag) {
  if (b.matches('li,td,th')) {   // keep the cell or list item, change what is inside it
    const inner = b.querySelector(':scope > h1,:scope > h2,:scope > h3,:scope > h4,:scope > blockquote,:scope > p');
    if (inner) { if (tag === 'p') inner.replaceWith(...inner.childNodes); else rename(inner, tag); return; }
    if (tag === 'p') return;
    const w = document.createElement(tag);
    w.append(...[...b.childNodes].filter(n => !(n.nodeType === 1 && n.matches('ul,ol'))));
    b.prepend(w); return;
  }
  const q = b.parentElement;
  if (q.matches('blockquote') && q !== undoRoot && q.children.length === 1) { q.replaceWith(b); }
  if (b.tagName !== tag.toUpperCase()) rename(b, tag);
}
// Splits a list so that "li" can be taken out without moving its neighbours
function liftItem(li) {
  const list = li.parentElement, after = list.cloneNode(false);
  while (li.nextSibling) after.appendChild(li.nextSibling);
  const outer = list.parentElement;
  if (outer.matches('li')) {   // nested: go up one level
    if (after.firstChild) li.appendChild(after);
    outer.after(li);
  } else {
    const p = document.createElement('p');
    if (li.getAttribute('style')) p.setAttribute('style', li.getAttribute('style'));
    const sub = [...li.children].filter(c => c.matches('ul,ol'));
    p.append(...[...li.childNodes].filter(n => !sub.includes(n)));
    list.after(p); p.after(...sub);
    if (after.firstChild) (sub[sub.length - 1] || p).after(after);
    li.remove();
  }
  if (!list.firstElementChild) list.remove();
}
function toggleList(tag, blocks) {
  const items = blocks.map(b => b.closest('li') || b);
  if (items.every(b => b.matches('li') && b.parentElement.matches(tag))) { items.forEach(liftItem); return; }
  let list = null;
  items.forEach(b => {
    if (b.matches('li')) { if (!b.parentElement.matches(tag)) rename(b.parentElement, tag); list = null; return; }
    const li = document.createElement('li');
    if (b.getAttribute('style')) li.setAttribute('style', b.getAttribute('style'));
    li.append(...b.childNodes);
    const cell = b.matches('td,th');
    if (!cell && list && list.nextElementSibling === b) { list.appendChild(li); b.remove(); return; }
    list = document.createElement(tag); list.appendChild(li);
    if (cell) b.appendChild(list); else b.replaceWith(list);
  });
}
function indentBlock(b, dir) {
  if (b.matches('li')) {
    if (dir < 0) { liftItem(b); return; }
    const prev = b.previousElementSibling;
    if (!prev) return;
    let sub = prev.querySelector(':scope > ul,:scope > ol');
    if (!sub) { sub = b.parentElement.cloneNode(false); prev.appendChild(sub); }
    sub.appendChild(b); return;
  }
  const em = Math.max(0, (parseFloat(b.style.marginLeft) || 0) + 2 * dir);
  b.style.marginLeft = em ? em + 'em' : '';
}
const ALIGN = {justifyLeft: 'left', justifyCenter: 'center', justifyRight: 'right', justifyFull: 'justify'};
const LISTS = {insertUnorderedList: 'ul', insertOrderedList: 'ol'};

// ---------- inline formatting: every equation is swapped for one private character, then put back ----------
function withUnits(root, run) {
  const kept = [];
  root.querySelectorAll('.eqi,math').forEach(u => {
    if (u.parentElement.closest('.eqi,math')) return;
    const mark = document.createTextNode(String.fromCharCode(0xE000 + kept.length));
    kept.push(u); u.replaceWith(mark);
  });
  try { return run(); }
  finally {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    texts.forEach(t => {
      for (let i = t.length - 1; i >= 0; i--) {
        const u = kept[t.data.charCodeAt(i) - 0xE000];
        if (!u) continue;
        const rest = t.splitText(i); rest.deleteData(0, 1); t.after(u);
      }
    });
  }
}

// Every formatting command of the toolbar, mini toolbar and keyboard comes through here
function editorExec(cmd, val) {
  const root = $('docBody');
  if (!root || !editing) return nativeExec(cmd, val);
  if (cmd === 'undo') return travel(-1);
  if (cmd === 'redo') return travel(1);
  if (!root.contains(getSelection().anchorNode)) restore(savedRange);
  if (!root.contains(getSelection().anchorNode)) return false;
  if (cmd === 'insertHTML') { const ok = nativeExec(cmd, val); lockMath(root); return ok; }
  commit();
  const block = cmd === 'formatBlock' || cmd === 'indent' || cmd === 'outdent' || ALIGN[cmd] || LISTS[cmd];
  if (!block && getSelection().isCollapsed) return nativeExec(cmd, val);   // "type in bold from here"
  if (block) tidy(root);
  const sel = saveSel(root);
  let ok = true;
  if (block) {
    const blocks = leafBlocks();
    if (cmd === 'formatBlock') { const tag = String(val).replace(/[<>]/g, ''); if (tag) blocks.forEach(b => setBlockTag(b, tag)); }
    else if (LISTS[cmd]) toggleList(LISTS[cmd], blocks);
    else if (ALIGN[cmd]) blocks.forEach(b => {
      b.querySelectorAll('[style*="text-align"]').forEach(x => { x.style.textAlign = ''; });
      b.removeAttribute('align'); b.style.textAlign = ALIGN[cmd];
    });
    else blocks.forEach(b => indentBlock(b, cmd === 'indent' ? 1 : -1));
  } else ok = withUnits(root, () => { loadSel(root, sel); return nativeExec(cmd, val); });
  lockMath(root);
  loadSel(root, sel);
  commit();
  return ok;
}

// A display equation gets its own paragraph, splitting the current one at the cursor
function insertDisplayMath(mathHtml, inside) {
  const root = $('docBody'); if (!root) return;
  commit();
  const p = document.createElement('p'); p.innerHTML = mathHtml;
  const blk = inside ? leafBlocks()[0] : null;
  if (!blk) root.appendChild(p);
  else if (blk.matches('li,td,th')) blk.appendChild(p);
  else {
    const rg = getSelection().getRangeAt(0); rg.deleteContents();
    const tail = document.createRange(); tail.setStart(rg.startContainer, rg.startOffset); tail.setEnd(blk, blk.childNodes.length);
    const rest = blk.cloneNode(false); rest.appendChild(tail.extractContents());
    blk.after(p);
    if (rest.textContent.trim() || rest.querySelector('math,img')) p.after(rest);
    if (!blk.textContent.trim() && !blk.querySelector('math,img')) blk.remove();
  }
  if (!p.nextElementSibling) p.insertAdjacentHTML('afterend', '<p><br></p>');
  lockMath(root);
  const c = document.createRange(); c.setStart(p.nextElementSibling, 0); c.collapse(true);
  const s = getSelection(); s.removeAllRanges(); s.addRange(c); savedRange = c.cloneRange();
  commit();
}

// ---------- keyboard and browser-menu formatting ----------
const inEditor = () => { const r = $('docBody'); return !!(editing && !srcMode && r && r.contains(getSelection().anchorNode)); };
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || !inEditor()) return;
  const k = e.key.toLowerCase();
  const cmd = k === 'z' ? (e.shiftKey ? 'redo' : 'undo') : e.shiftKey ? null : {y: 'redo', b: 'bold', i: 'italic', u: 'underline'}[k];
  if (cmd) { e.preventDefault(); editorExec(cmd); }
}, true);
const INPUT_CMD = {formatBold: 'bold', formatItalic: 'italic', formatUnderline: 'underline', formatStrikeThrough: 'strikeThrough', formatSuperscript: 'superscript', formatSubscript: 'subscript', formatJustifyLeft: 'justifyLeft', formatJustifyCenter: 'justifyCenter', formatJustifyRight: 'justifyRight', formatJustifyFull: 'justifyFull', formatIndent: 'indent', formatOutdent: 'outdent', insertOrderedList: 'insertOrderedList', insertUnorderedList: 'insertUnorderedList', historyUndo: 'undo', historyRedo: 'redo'};
document.addEventListener('beforeinput', e => {
  const cmd = INPUT_CMD[e.inputType];
  if (cmd && inEditor()) { e.preventDefault(); editorExec(cmd); }
});

// ---------- copy, cut and paste keep equations as equations ----------
function copySelection(e) {
  if (!inEditor() || getSelection().isCollapsed) return;
  const box = document.createElement('div'); box.appendChild(getSelection().getRangeAt(0).cloneContents());
  if (!box.querySelector('math')) return;
  box.querySelectorAll('[contenteditable]').forEach(x => x.removeAttribute('contenteditable'));
  e.clipboardData.setData('text/html', box.innerHTML);
  box.querySelectorAll('math').forEach(m => { const t = m.getAttribute('data-tex'); if (t) m.replaceWith('$' + t + '$'); });
  e.clipboardData.setData('text/plain', box.textContent);
  e.preventDefault();
  if (e.type === 'cut') { commit(); nativeExec('delete'); commit(); }
}
document.addEventListener('copy', copySelection);
document.addEventListener('cut', copySelection);
document.addEventListener('paste', e => {
  const html = e.clipboardData && e.clipboardData.getData('text/html');
  if (!html || !/<math[\s>]/i.test(html) || !inEditor()) return;
  const safe = sanitize(html); if (safe === null) return;
  e.preventDefault(); commit();
  const root = $('docBody'), rg = getSelection().getRangeAt(0); rg.deleteContents();
  const t = document.createElement('template'); t.innerHTML = safe.trim();
  const last = t.content.lastChild; if (!last) return;
  const blk = [...t.content.children].some(c => c.matches(NOT_INLINE)) ? leafBlocks()[0] : null;
  if (blk) (blk.closest('ul,ol,table') || blk).after(t.content); else rg.insertNode(t.content);
  rg.setStartAfter(last); rg.collapse(true);
  getSelection().removeAllRanges(); getSelection().addRange(rg);
  tidy(root); commit();
});


/* ==========================================================================
   16h. TRANSFORMATIONS (fourth kind of interactive figure, k: 'tf')
   ========================================================================== */
const TF_HELP = 'Type one line as <code>name: formula</code>. <code>linear: a,b,c,d</code> (matrix rows), or <code>a,b,c,d,e,f</code> to add a shift (e, f); slider s morphs from the identity. <code>series: f(t)</code> Fourier series (from/to = one period, slider N). <code>fourier: f(t)</code> (from/to = integration range). <code>laplace: f(t)</code> (t ≥ 0). <code>dft: f(t)</code> or <code>dft: x(n)</code> (64 samples). <code>z: x(n)</code> (slider r). <code>convolution: f(t); g(t)</code>. Other letters become sliders. Drag to move, ＋ and − to zoom.';
// default from/to (empty = this type has no range)
const TF_R = {linear: [], series: [-Math.PI, Math.PI], fourier: [-20, 20], laplace: [], dft: [0, 2 * Math.PI], z: [], convolution: [-20, 20]};
// built-in sliders: name, limits, start value and step
const TF_SL = {linear: ['s', {v: 1, min: 0, max: 1, step: 0.01}], series: ['N', {v: 5, min: 1, max: 50, step: 1}], z: ['r', {v: 1, min: 0.5, max: 2, step: 0.01}]};

function tfBuild(g) {
  const out = {k: 'tf', items: [], vars: [], defs: {}, errs: []};
  const e = (Array.isArray(g.e) ? g.e : []).find(x => x && String(x.s || '').trim());
  if (!e) return out;
  try {
    const m = String(e.s).match(/^\s*(linear|series|fourier|laplace|dft|z|convolution)\s*:\s*(.+)$/i);
    if (!m) throw new Error('start the line with linear:, series:, fourier:, laplace:, dft:, z: or convolution:');
    const t = m[1].toLowerCase();
    const parts = t === 'linear' ? gSplitTop(m[2].replace(/;/g, ',')) : t === 'convolution' ? m[2].split(';') : [m[2]];
    if (t === 'linear' && parts.length !== 4 && parts.length !== 6) throw new Error('a matrix needs 4 numbers (or 6 with a shift)');
    if (t === 'convolution' && parts.length !== 2) throw new Error('give two functions separated by ;');
    const cs = parts.map(p => gCompile(p));
    const vars = new Set();
    cs.forEach(c => {
      c.vars.forEach(v => vars.add(v));
      const bad = [...c.used].find(v => t === 'linear' || v !== 't');
      if (bad) throw new Error('“' + bad + '” cannot be used here' + (t === 'linear' ? ' (enter numbers or slider letters)' : ' (write the function with t' + (t === 'z' || t === 'dft' ? ' or n)' : ')')));
    });
    if (t === 'z' || t === 'dft') vars.delete('n');   // n is the sample number, not a slider
    const R = TF_R[t].slice();
    if (R.length) (Array.isArray(e.r) ? e.r : []).slice(0, 2).forEach((v, i) => { if (String(v ?? '').trim()) R[i] = gConstVal(v, R[i]); });
    if (R.length && !(R[0] < R[1])) throw new Error('“from” must be smaller than “to”');
    const own = TF_SL[t];
    if (own) {
      if (t === 'linear' && vars.has(own[0])) throw new Error('the letter s is reserved for the morph slider');
      vars.delete(own[0]);
      out.defs[own[0]] = {...own[1]};
    }
    out.vars = (own ? [own[0]] : []).concat([...vars].sort());
    out.items = [{t, cs, R, col: gColor(e.c)}];
  } catch (err) { out.errs.push(err.message); }
  return out;
}

// one auto-scaled panel: curves are [fn, colour], bars are [x, y] pairs
function tfPanel(c, W, top, H, [x0, x1], label, fg, curves, bars, col) {
  const n = Math.max(2, Math.ceil(W / 2));
  const data = curves.map(([f, k]) => [Array.from({length: n + 1}, (_, i) => { const x = x0 + (x1 - x0) * i / n; return [x, f(x)]; }), k]);
  const seen = (bars || []).filter(([x]) => x >= x0 && x <= x1);
  const good = y => Number.isFinite(y) && Math.abs(y) < 1e6;
  let lo = 0, hi = 0;
  data.map(d => d[0]).concat([seen]).forEach(a => a.forEach(([, y]) => { if (good(y)) { lo = Math.min(lo, y); hi = Math.max(hi, y); } }));
  const peak = Math.max(hi, -lo);
  if (hi - lo < 1e-9) hi = lo + 1;
  const X = x => (x - x0) / (x1 - x0) * W, Y = y => top + H - 18 - (y - lo) / (hi - lo) * (H - 42);
  c.save();
  c.beginPath(); c.rect(0, top, W, H); c.clip();
  c.strokeStyle = c.fillStyle = fg; c.lineWidth = 1; c.font = '12px sans-serif'; c.globalAlpha = 0.45;
  c.beginPath(); c.moveTo(0, Y(0)); c.lineTo(W, Y(0));
  if (x0 < 0 && x1 > 0) { c.moveTo(X(0), top + 20); c.lineTo(X(0), top + H - 14); }
  c.stroke(); c.globalAlpha = 0.85;
  c.fillText(label + '   (peak ' + +peak.toPrecision(3) + ')', 8, top + 14);
  c.fillText(String(+x0.toPrecision(3)), 4, top + H - 4);
  c.textAlign = 'right'; c.fillText(String(+x1.toPrecision(3)), W - 4, top + H - 4);
  c.globalAlpha = 1;
  c.strokeStyle = c.fillStyle = col; c.lineWidth = 2;
  seen.forEach(([x, y]) => { if (!good(y)) return; c.beginPath(); c.moveTo(X(x), Y(0)); c.lineTo(X(x), Y(y)); c.stroke(); c.beginPath(); c.arc(X(x), Y(y), 2.5, 0, G_2PI); c.fill(); });
  data.forEach(([a, k]) => {
    c.strokeStyle = k; c.beginPath(); let pen = false;
    a.forEach(([x, y]) => { if (!good(y)) { pen = false; return; } if (pen) c.lineTo(X(x), Y(y)); else c.moveTo(X(x), Y(y)); pen = true; });
    c.stroke();
  });
  c.restore();
}

function tfDraw(cv, built, view, vals, home, fg) {
  const s = gSetup(cv); if (!s) return;
  const {c, W, H} = s, it = built.items[0];
  if (!it) { c.fillStyle = fg; c.font = '14px sans-serif'; c.fillText('Nothing to draw yet.', 12, 24); return; }
  const p = {...vals}, env = {x: 0, y: 0, z: 0, u: 0, v: 0, t: 0, p};
  const at = (i, t, n) => { env.t = t; if (n !== undefined) p.n = n; return it.cs[i].f(env); };
  const fin = v => Number.isFinite(v) ? v : 0;
  const [a0, a1] = it.R, col = it.col, grey = '#888888', red = '#c74440', green = '#388c46';

  if (it.t === 'linear') {
    const q = it.cs.map((_, i) => at(i, 0)), m = vals.s ?? 1;
    const A = 1 + m * (q[0] - 1), B = m * q[1], C = m * q[2], D = 1 + m * (q[3] - 1), E = m * (q[4] || 0), F = m * (q[5] || 0);
    if (![A, B, C, D, E, F].every(Number.isFinite)) { c.fillStyle = fg; c.font = '14px sans-serif'; c.fillText('The matrix is undefined for these values.', 12, 24); return; }
    const k = W / (view.x1 - view.x0), mx = (view.x0 + view.x1) / 2, my = (view.y0 + view.y1) / 2;
    const P = (x, y) => [W / 2 + (x - mx) * k, H / 2 - (y - my) * k];
    const T = (x, y) => P(A * x + B * y + E, C * x + D * y + F);
    const seg = (a, b, k2, w, al) => { c.strokeStyle = k2; c.lineWidth = w; c.globalAlpha = al; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); c.globalAlpha = 1; };
    for (let i = -10; i <= 10; i++) {
      seg(P(i, -10), P(i, 10), fg, 1, i ? 0.12 : 0.5); seg(P(-10, i), P(10, i), fg, 1, i ? 0.12 : 0.5);
      seg(T(i, -10), T(i, 10), col, 1, 0.55); seg(T(-10, i), T(10, i), col, 1, 0.55);
    }
    c.fillStyle = col; c.globalAlpha = 0.25; c.beginPath();
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach((v, i) => c[i ? 'lineTo' : 'moveTo'](...T(...v))); c.fill(); c.globalAlpha = 1;
    seg(T(0, 0), T(1, 0), red, 4, 1); seg(T(0, 0), T(0, 1), green, 4, 1);
    const tr = A + D, det = A * D - B * C, disc = tr * tr - 4 * det;
    let eig = 'complex eigenvalues';
    if (disc >= -1e-9) {
      const root = Math.sqrt(Math.max(0, disc)), ls = [(tr + root) / 2, (tr - root) / 2];
      eig = 'eigenvalues ' + ls.map(l => +l.toFixed(3)).join(', ');
      // eigenlines (skipped for shifts and for multiples of the identity, where every line is one)
      if (!E && !F && (Math.abs(B) > 1e-9 || Math.abs(C) > 1e-9 || Math.abs(A - D) > 1e-9)) ls.forEach(l => {
        const v = Math.abs(B) > 1e-9 ? [B, l - A] : Math.abs(C) > 1e-9 ? [l - D, C] : Math.abs(l - A) < 1e-9 ? [1, 0] : [0, 1];
        const n = 20 / Math.hypot(...v);
        c.setLineDash([6, 5]); seg(P(-v[0] * n, -v[1] * n), P(v[0] * n, v[1] * n), fg, 1.5, 0.8); c.setLineDash([]);
      });
    }
    c.fillStyle = fg; c.font = '13px sans-serif'; c.fillText('det = ' + +det.toFixed(3) + ',  ' + eig, 8, H - 8);
    return;
  }

  // every panel has its own natural range; zooming and dragging move it in proportion
  const zoom = (view.x1 - view.x0) / (home.x1 - home.x0);
  const shift = (view.x0 + view.x1 - home.x0 - home.x1) / 2 / (home.x1 - home.x0);
  const rng = (lo, hi) => { const m = (lo + hi) / 2 + shift * (hi - lo), r = (hi - lo) / 2 * zoom; return [m - r, m + r]; };
  const h = H / 2, main = [view.x0, view.x1];
  const top = (range, label, curves, bars) => tfPanel(c, W, 0, h, range, label, fg, curves, bars, col);
  const bot = (range, label, curves, bars) => tfPanel(c, W, h, h, range, label, fg, curves, bars, col);
  const samples = M => { const d = (a1 - a0) / M; return {d, a: Array.from({length: M}, (_, i) => { const t = a0 + (i + 0.5) * d; return [t, fin(at(0, t))]; })}; };
  const f = t => at(0, t);

  if (it.t === 'series') {
    const N = Math.round(Math.min(50, Math.max(1, vals.N ?? 5))), P = a1 - a0, {d, a} = samples(2000), K = [];
    for (let n = 0; n <= N; n++) {
      let re = 0, im = 0; const w = G_2PI * n / P;
      a.forEach(([t, y]) => { re += y * Math.cos(w * t); im += y * Math.sin(w * t); });
      K.push([w, re * d * 2 / P, im * d * 2 / P]);
    }
    const per = t => f(a0 + ((t - a0) % P + P) % P);
    const sum = t => K.reduce((v, [w, re, im], n) => v + (n ? re * Math.cos(w * t) + im * Math.sin(w * t) : re / 2), 0);
    top(main, 'f(t) and partial sum, N = ' + N, [[per, grey], [sum, col]]);
    bot([-0.5, N + 0.5], 'Amplitude of harmonic n', [], K.map(([, re, im], n) => [n, n ? Math.hypot(re, im) : Math.abs(re / 2)]));
  } else if (it.t === 'fourier') {
    const {d, a} = samples(1600), memo = new Map();
    const F = w => {
      let v = memo.get(w);
      if (!v) {
        let re = 0, im = 0;
        a.forEach(([t, y]) => { if (y) { re += y * Math.cos(w * t); im -= y * Math.sin(w * t); } });
        memo.set(w, v = [re * d, im * d]);
      }
      return v;
    };
    top(main, 'f(t)', [[f, col]]);
    bot(rng(-15, 15), 'F(ω): |F| in colour, Re red, Im green', [[w => F(w)[0], red], [w => F(w)[1], green], [w => Math.hypot(...F(w)), col]]);
  } else if (it.t === 'laplace') {
    // integrate far enough for e^(-st) to die out; give up if f(t)e^(-st) has not
    const L = v => {
      if (v <= 0) return NaN;
      const T = 40 / v, M = 3000, d = T / M;
      for (let i = 0; i <= 20; i++) { const t = T * (0.9 + i / 200); if (!(Math.abs(f(t) * Math.exp(-v * t)) < 1e-6)) return NaN; }
      let q = 0;
      for (let i = 0; i < M; i++) { const t = (i + 0.5) * d; q += fin(f(t)) * Math.exp(-v * t); }
      return q * d;
    };
    top(rng(0, 10), 'f(t), t ≥ 0', [[t => t < 0 ? NaN : f(t), col]]);
    bot(rng(0.1, 8), 'F(s) for real s (gap: no convergence)', [[L, col]]);
  } else if (it.t === 'dft') {
    const M = 64, d = (a1 - a0) / M;
    const x = Array.from({length: M}, (_, n) => [a0 + n * d, fin(at(0, a0 + n * d, n))]);
    const X = Array.from({length: M}, (_, k) => {
      let re = 0, im = 0;
      x.forEach(([, y], n) => { re += y * Math.cos(G_2PI * k * n / M); im -= y * Math.sin(G_2PI * k * n / M); });
      return [k, Math.hypot(re, im)];
    });
    // a formula in n only makes sense at the samples, so draw no curve for it
    const usesT = it.cs[0].used.has('t');
    top(rng(a0, a1), '64 samples', usesT ? [[t => at(0, t), grey]] : [], x);
    bot(rng(-1, M), '|X[k]|', [], X);
  } else if (it.t === 'z') {
    const x = Array.from({length: 200}, (_, n) => fin(at(0, n, n))), r = Math.max(0.05, vals.r ?? 1);
    const ok = x.slice(180).every((y, i) => Math.abs(y * Math.pow(r, -(180 + i))) < 1e-3);
    const X = w => {
      if (!ok) return NaN;
      let re = 0, im = 0, k = 1;
      x.forEach((y, n) => { re += y * k * Math.cos(w * n); im -= y * k * Math.sin(w * n); k /= r; });
      return Math.hypot(re, im);
    };
    top(rng(-1, 40), 'x[n]', [], x.map((y, n) => [n, y]));
    bot([0, Math.PI], '|X(z)| on |z| = ' + +r.toFixed(2) + (ok ? '' : ' (does not converge, raise r)'), [[X, col]]);
  } else {
    const {d, a} = samples(800), g = t => at(1, t);
    const conv = t => a.reduce((q, [u, y]) => y ? q + y * fin(g(t - u)) : q, 0) * d;
    top(main, 'f (in colour) and g (red)', [[f, col], [g, red]]);
    bot(main, '(f * g)(t)', [[conv, green]]);
  }
}

function tfMount(el, edit, g) {
  el.innerHTML = '';
  const built = tfBuild(g);
  const w = Array.isArray(g.w) && g.w.length === 4 && g.w.every(Number.isFinite) && g.w[0] < g.w[1] && g.w[2] < g.w[3] ? g.w : [-6, 6, -4, 4];
  const home = {x0: w[0], x1: w[1], y0: w[2], y1: w[3]}, view = {...home}, vals = {}, sliders = [];
  const mk = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt !== undefined) x.textContent = txt; return x; };
  if (g.t) el.appendChild(mk('div', 'ig-title', String(g.t).slice(0, 200)));
  const stage = mk('div', 'ig-stage'), cv = mk('canvas'), btns = mk('div', 'ig-btns');
  const applySize = () => {
    cv.style.height = Math.min(1400, Math.max(260, gNum(g.h, 420))) + 'px';
    el.style.width = gNum(g.pw, 100) < 99.5 ? g.pw + '%' : '';
  };
  applySize();
  const fg = getComputedStyle(el).color;
  let frame = 0;   // at most one redraw per screen frame
  const draw = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; tfDraw(cv, built, view, vals, home, fg); }); };
  const add = (t, title, fn, cls) => { const b = mk('button', cls, t); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.addEventListener('click', fn); btns.appendChild(b); return b; };
  const zoom = f => { const cx = (view.x0 + view.x1) / 2, cy = (view.y0 + view.y1) / 2, hx = (view.x1 - view.x0) / 2 * f, hy = (view.y1 - view.y0) / 2 * f; Object.assign(view, {x0: cx - hx, x1: cx + hx, y0: cy - hy, y1: cy + hy}); draw(); };
  add('＋', 'Zoom in', () => zoom(0.8));
  add('−', 'Zoom out', () => zoom(1.25));
  add('⌂', 'Reset view', () => { Object.assign(view, home); draw(); });

  built.vars.forEach(n => {
    const p = (g.p && g.p[n]) || {}, own = built.defs[n];
    let min = gNum(p.min, own ? own.min : -5), max = gNum(p.max, own ? own.max : 5);
    if (own) { min = Math.max(own.min, min); max = Math.min(own.max, max); }   // s, N and r keep safe limits
    if (!(min < max)) { min = own ? own.min : -5; max = own ? own.max : 5; }
    const step = own ? own.step : (max - min) / 400;
    vals[n] = Math.min(max, Math.max(min, gNum(p.v, own ? own.v : 1)));
    const show = v => String(Math.round(v * 1000) / 1000);
    const row = mk('div', 'ig-sl'), val = mk('span', '', show(vals[n])), r = mk('input');
    Object.assign(r, {type: 'range', min, max, step}); r.value = vals[n];
    r.setAttribute('aria-label', 'Value of ' + n);
    const set = v => { vals[n] = v; r.value = v; val.textContent = show(v); draw(); };
    r.addEventListener('input', () => set(+r.value));
    row.append(mk('b', '', n + ' ='), r, val);
    sliders.push({row, set, min, max, step, get: () => vals[n]});
  });
  if (sliders.length) {
    let timer = 0;
    const stop = () => { clearInterval(timer); timer = 0; play.textContent = '▶'; play.classList.remove('on'); };
    const play = add('▶', 'Animate the first slider', () => {
      if (timer) { stop(); return; }
      const {set, get, min, max, step} = sliders[0], whole = step === 1, inc = whole ? 1 : (max - min) / 60;
      play.textContent = 'Ⅱ'; play.classList.add('on');
      if (get() >= max) set(min);
      timer = setInterval(() => {
        if (!el.isConnected) { stop(); return; }
        const v = get();
        set(v >= max - 1e-9 ? min : Math.min(max, v + inc));
      }, whole ? 300 : 60);
    });
  }
  if (edit) {
    el.contentEditable = 'false';
    add('✎ Edit figure', 'Change this figure', () => editGraphEl(el), 'ig-edit');
    let armed = false;
    const del = add('🗑 Remove', 'Remove this figure from the page', () => {
      if (armed) { el.remove(); return; }
      armed = true; del.textContent = 'Click again to remove';
      setTimeout(() => { armed = false; del.textContent = '🗑 Remove'; }, 3000);
    }, 'ig-del');
  }
  stage.append(cv, btns);
  if (edit) {   // drag the corner to change height and width
    const grip = mk('div', 'ig-grip'); grip.title = 'Drag to resize'; grip.setAttribute('aria-label', 'Resize figure');
    grip.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); grip.setPointerCapture(e.pointerId);
      const sx = e.clientX, sy = e.clientY, h0 = gNum(g.h, 420), p0 = gNum(g.pw, 100);
      const pr = el.parentElement ? el.parentElement.getBoundingClientRect().width : 0;
      const move = ev => {
        g.h = Math.round(Math.min(1400, Math.max(260, h0 + ev.clientY - sy)));
        if (pr) g.pw = Math.round(Math.min(100, Math.max(30, p0 + (ev.clientX - sx) / pr * 100)));
        applySize();
      };
      const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); el.setAttribute('data-graph', JSON.stringify(g)); };
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    });
    stage.appendChild(grip);
  }
  el.appendChild(stage);
  sliders.forEach(x => el.appendChild(x.row));
  if (built.errs.length) el.appendChild(mk('div', 'ig-err', built.errs.join(' · ')));

  let drag = null;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); drag = {x: e.clientX, y: e.clientY, v: {...view}}; });
  cv.addEventListener('pointermove', e => {
    if (!drag) return;
    const k = (drag.v.x1 - drag.v.x0) / (cv.getBoundingClientRect().width || 1);   // correct under page zoom too
    const dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
    Object.assign(view, {x0: drag.v.x0 - dx, x1: drag.v.x1 - dx, y0: drag.v.y0 + dy, y1: drag.v.y1 + dy}); draw();
  });
  const end = () => { drag = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  new ResizeObserver(draw).observe(cv);
  draw();
}

// ---------- examples ----------
G_PRESETS.tf = [
  ['Linear map: shear', 'linear: 1, 1, 0, 1'],
  ['Linear map: your matrix (sliders)', 'linear: a, b, c, d', {a: 1, b: 0, c: 0, d: 1}],
  ['Linear map: rotation by angle a', 'linear: cos(a), -sin(a), sin(a), cos(a)'],
  ['Linear map: reflection in y = x', 'linear: 0, 1, 1, 0'],
  ['Linear map: projection onto x-axis', 'linear: 1, 0, 0, 0'],
  ['Affine map (matrix and shift)', 'linear: 1, 0.5, 0, 1, 2, 1'],
  ['Fourier series: square wave', 'series: sign(sin(t))'],
  ['Fourier series: sawtooth', 'series: t'],
  ['Fourier transform: rectangular pulse', 'fourier: {|t|<=1: 1, 0}'],
  ['Fourier transform: Gaussian', 'fourier: exp(-a*t^2)'],
  ['Laplace transform: exp(-a t)', 'laplace: exp(-a*t)'],
  ['Laplace transform: sin(a t)', 'laplace: sin(a*t)'],
  ['Discrete Fourier transform', 'dft: sin(3*t)+0.5*cos(8*t)'],
  ['Z-transform: a^n', 'z: a^n', {a: 0.8}],
  ['Convolution: two pulses', 'convolution: {|t|<=1: 1, 0}; {|t|<=1: 1, 0}']
].map(([name, s, start]) => {
  const p = {};
  Object.entries(start || {}).forEach(([n, v]) => { p[n] = {v, min: -5, max: 5}; });
  const w = s.startsWith('linear') ? [-6, 6, -4, 4] : s.startsWith('series') ? [-10, 10, -4, 4] : [-5, 5, -4, 4];
  return [name, {w, p, e: [{s}]}];
});

// ---------- hook into the existing figure engine ----------
{
  const build0 = gBuild, mount0 = mountGraph;
  gBuild = g => g.k === 'tf' ? tfBuild(g) : build0(g);
  mountGraph = (el, edit) => {
    let g = null; try { g = JSON.parse(el.getAttribute('data-graph') || ''); } catch (e) {}
    return g && g.k === 'tf' ? tfMount(el, edit, g) : mount0(el, edit);
  };
}


/* ==========================================================================
   16i. SPECIAL FUNCTIONS (gamma, beta, erf, zeta, Bessel, Airy, ...)
   Adds them to the figure parser and to the Examples lists.
   ========================================================================== */
{
  let pole = 0;   // which side of a pole was last evaluated, so graphs are not joined across it
  const cAdd = (a, b) => [a[0] + b[0], a[1] + b[1]], cSub = (a, b) => [a[0] - b[0], a[1] - b[1]], cK = (a, k) => [a[0] * k, a[1] * k];
  const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];

  // ---------- gamma family (complex; real values use the same code) ----------
  const cGamma = z => {
    if (z[1] === 0 && z[0] <= 0 && Number.isInteger(z[0])) return [NaN, NaN];
    if (z[0] < 0.5) return cxDiv([Math.PI, 0], cxMul(cxSin(cK(z, Math.PI)), cGamma([1 - z[0], -z[1]])));
    const w = [z[0] - 1, z[1]];
    let s = [LG[0], 0];
    for (let i = 1; i < 9; i++) s = cAdd(s, cxDiv([LG[i], 0], [w[0] + i, w[1]]));
    const t = [w[0] + 7.5, w[1]];
    return cK(cxMul(cxExp(cSub(cxMul([w[0] + 0.5, w[1]], cxLog(t)), t)), s), Math.sqrt(2 * Math.PI));
  };
  const gamma = x => { if (x < 0) pole = Math.floor(x); return x > 171 ? Infinity : cGamma([x, 0])[0]; };
  const lgamma = x => {   // ln |gamma(x)|
    if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
    let s = LG[0];
    for (let i = 1; i < 9; i++) s += LG[i] / (x - 1 + i);
    const t = x + 6.5;
    return 0.5 * Math.log(2 * Math.PI) + (x - 0.5) * Math.log(t) - t + Math.log(s);
  };
  const gSign = x => x > 0 || Math.floor(x) % 2 === 0 ? 1 : -1;
  const isPole = x => x <= 0 && Number.isInteger(x);
  const beta = (a, b) => isPole(a) || isPole(b) ? NaN : isPole(a + b) ? 0 : gSign(a) * gSign(b) * gSign(a + b) * Math.exp(lgamma(a) + lgamma(b) - lgamma(a + b));
  const digamma = x => {
    if (isPole(x)) return NaN;
    if (x < 0) { pole = Math.floor(x); return digamma(1 - x) - Math.PI / Math.tan(Math.PI * x); }
    let r = 0;
    while (x < 8) r -= 1 / x++;
    const f = 1 / (x * x);
    return r + Math.log(x) - 0.5 / x - f * (1 / 12 - f * (1 / 120 - f * (1 / 252 - f / 240)));
  };

  // ---------- error function ----------
  const cErf = z => {
    if (Math.hypot(z[0], z[1]) > 5) return [NaN, NaN];
    const z2 = cxMul(z, z);
    let term = z, sum = z;
    for (let n = 1; n < 100; n++) { term = cK(cxMul(term, z2), -1 / n); sum = cAdd(sum, cK(term, 1 / (2 * n + 1))); }
    return cK(sum, 2 / Math.sqrt(Math.PI));
  };
  const erfc = x => {
    if (x < 2.5) return 1 - erf(x);
    let f = x;
    for (let n = 60; n > 0; n--) f = x + (n / 2) / f;
    return Math.exp(-x * x) / Math.sqrt(Math.PI) / f;
  };
  const erf = x => Math.abs(x) < 2.5 ? cErf([x, 0])[0] : Math.sign(x) * (1 - erfc(Math.abs(x)));

  // ---------- Riemann zeta (Euler-Maclaurin and the reflection formula) ----------
  const B = [1 / 6, -1 / 30, 1 / 42, -1 / 30, 5 / 66, -691 / 2730];
  const nPow = (n, s) => cxExp(cK(s, -Math.log(n)));   // n^(-s)
  const cZeta = s => {
    if (s[0] === 1 && s[1] === 0) return [NaN, NaN];
    if (s[0] === 0 && s[1] === 0) return [-0.5, 0];
    if (s[0] < 0.5) {
      const r = [1 - s[0], -s[1]];
      return cxMul(cxMul(cxMul(cxPow([2, 0], s), cxPow([Math.PI, 0], cK(r, -1))), cxMul(cxSin(cK(s, Math.PI / 2)), cGamma(r))), cZeta(r));
    }
    if (Math.abs(s[1]) > 100) return [NaN, NaN];
    const N = Math.max(12, Math.ceil(Math.abs(s[1])) + 8);
    let sum = [0, 0];
    for (let n = 1; n < N; n++) sum = cAdd(sum, nPow(n, s));
    const last = nPow(N, s);
    sum = cAdd(sum, cAdd(cK(last, 0.5), cxDiv(cK(last, N), [s[0] - 1, s[1]])));
    let rise = s, fact = 2, pw = cK(last, 1 / N);
    for (let k = 1; k <= 6; k++) {
      sum = cAdd(sum, cK(cxMul(rise, pw), B[k - 1] / fact));
      rise = cxMul(cxMul(rise, [s[0] + 2 * k - 1, s[1]]), [s[0] + 2 * k, s[1]]);
      fact *= (2 * k + 1) * (2 * k + 2);
      pw = cK(pw, 1 / (N * N));
    }
    return sum;
  };
  const zeta = x => { if (x < 1) pole = -1; return cZeta([x, 0])[0]; };

  // ---------- Bessel J and I, Airy Ai ----------
  const mean = (M, f) => { let q = (f(0) + f(Math.PI)) / 2; for (let i = 1; i < M; i++) q += f(Math.PI * i / M); return q / M; };
  const size = (n, x) => Math.min(600, Math.ceil(Math.abs(n) + Math.abs(x)) + 24);
  const besselj = (n, x) => {
    if (Number.isInteger(n)) return Math.abs(x) > 500 ? NaN : mean(size(n, x), t => Math.cos(n * t - x * Math.sin(t)));
    if (x < 0 || x > 25) return NaN;   // other orders: power series
    let term = Math.pow(x / 2, n) / cGamma([n + 1, 0])[0], sum = term;
    for (let k = 1; k < 80; k++) { term *= -(x * x / 4) / (k * (k + n)); sum += term; }
    return sum;
  };
  const besseli = (n, x) => Number.isInteger(n) && Math.abs(x) <= 500 ? mean(size(n, x), t => Math.exp(x * Math.cos(t)) * Math.cos(n * t)) : NaN;
  const airy = x => {
    if (x > 5) { const z = 2 / 3 * Math.pow(x, 1.5); return Math.exp(-z) / (2 * Math.sqrt(Math.PI) * Math.pow(x, 0.25)) * (1 - 5 / (72 * z)); }
    if (x < -7) { const z = 2 / 3 * Math.pow(-x, 1.5), a = z - Math.PI / 4; return (Math.cos(a) + 5 / (72 * z) * Math.sin(a)) / (Math.sqrt(Math.PI) * Math.pow(-x, 0.25)); }
    let f = 1, g = x, tf = 1, tg = x;
    for (let k = 1; k < 60; k++) { tf *= x * x * x / ((3 * k - 1) * 3 * k); tg *= x * x * x / (3 * k * (3 * k + 1)); f += tf; g += tg; }
    return 0.3550280538878172 * f - 0.2588194037928068 * g;
  };

  // ---------- others ----------
  const lambertw = x => {
    if (x < -1 / Math.E) return NaN;
    let w = x < 1 ? -1 + Math.sqrt(2 * (Math.E * x + 1)) : Math.log(x);
    if (x > -0.25 && x < 1) w = x / (1 + x);
    for (let i = 0; i < 30; i++) {
      const e = Math.exp(w), d = w * e - x, den = e * (w + 1) - (w + 2) * d / (2 * w + 2);
      if (!den || !Number.isFinite(den)) break;
      w -= d / den;
    }
    return w;
  };
  const legendre = (n, x) => {
    n = Math.min(100, Math.max(0, Math.round(n)));
    let a = 1, b = x;
    for (let k = 1; k < n; k++) [a, b] = [b, ((2 * k + 1) * x * b - k * a) / (k + 1)];
    return n ? b : a;
  };

  Object.assign(G_REAL.fn, {gamma, lgamma, digamma, beta, erf, erfc, zeta, besselj, besseli, airy, lambertw, legendre,
    factorial: x => gamma(x + 1), sinc: x => x ? Math.sin(x) / x : 1, heaviside: x => x < 0 ? 0 : 1});
  Object.assign(G_CPLX.fn, {gamma: cGamma, zeta: cZeta, erf: cErf,
    factorial: z => cGamma([z[0] + 1, z[1]]),
    beta: (a, b) => cxDiv(cxMul(cGamma(a), cGamma(b)), cGamma(cAdd(a, b))),
    sinc: z => z[0] || z[1] ? cxDiv(cxSin(z), z) : [1, 0]});

  // break graphs at the poles of these functions
  const compile0 = gCompile;
  gCompile = (src, alg = G_REAL) => {
    const c = compile0(src, alg);
    if (alg === G_REAL && /gamma|factorial|zeta|beta/i.test(String(src))) {
      const f = c.f;
      c.f = env => { pole = 0; const y = f(env); env.br = (env.br || 0) + 1000 * pole; return y; };
    }
    return c;
  };

  // ---------- examples ----------
  const ex = (kind, name, w, lines, p, more) => G_PRESETS[kind].push([name, {w, p, e: lines.map((s, i) => ({s, c: G_COLORS[i]})), ...more}]);
  const sl = (v, min, max) => ({v, min, max});
  ex('2d', 'Gamma function Γ(x)', [-5, 5, -6, 8], ['y=gamma(x)']);
  ex('2d', 'Reciprocal gamma 1/Γ(x)', [-5, 5, -4, 4], ['y=1/gamma(x)']);
  ex('2d', 'Factorial x! = Γ(x+1)', [-4, 5, -5, 25], ['y=factorial(x)', '(3, 6)', '(4, 24)']);
  ex('2d', 'Digamma ψ(x)', [-5, 6, -6, 6], ['y=digamma(x)']);
  ex('2d', 'Beta B(x, b), slider b', [-0.5, 5, -1, 6], ['y=beta(x,b) {x>0}'], {b: sl(2, 0.2, 5)});
  ex('2d', 'Error function erf and erfc', [-4, 4, -1.5, 2.5], ['y=erf(x)', 'y=erfc(x)']);
  ex('2d', 'Riemann zeta ζ(x)', [-10, 8, -4, 5], ['y=zeta(x)']);
  ex('2d', 'Bessel J₀, J₁, J₂', [-20, 20, -0.8, 1.2], ['y=besselj(0,x)', 'y=besselj(1,x)', 'y=besselj(2,x)']);
  ex('2d', 'Modified Bessel I₀, I₁', [-5, 5, -5, 12], ['y=besseli(0,x)', 'y=besseli(1,x)']);
  ex('2d', 'Airy function Ai(x)', [-15, 5, -0.6, 0.8], ['y=airy(x)']);
  ex('2d', 'Lambert W', [-2, 10, -2, 3], ['y=lambertw(x)']);
  ex('2d', 'sinc x', [-20, 20, -0.5, 1.3], ['y=sinc(x)']);
  ex('2d', 'Legendre polynomials P₂, P₃, P₄', [-1.3, 1.3, -1.3, 1.3], ['y=legendre(2,x)', 'y=legendre(3,x)', 'y=legendre(4,x)']);
  ex('3d', 'Beta function B(x, y)', [0.4, 3, 0.4, 3], ['z=beta(x,y)'], undefined, {z: [0, 5]});
  ex('3d', 'Drum mode J₀(r)', [-10, 10, -10, 10], ['z=3*besselj(0,sqrt(x^2+y^2))']);
  ex('cx', 'Gamma function Γ(z)', [-5, 5, -3, 3], ['gamma(z)']);
  ex('cx', 'Riemann zeta ζ(z)', [-12, 8, -18, 18], ['zeta(z)']);
  ex('cx', 'Error function erf(z)', [-3, 3, -2.2, 2.2], ['erf(z)']);
}


/* ==========================================================================
   16j. LINEAR AND ABSTRACT ALGEBRA (more line types for Transformations)
   Vector spaces, span, basis, kernel and image, norms, metrics, inner
   products, function and Hilbert spaces, groups and rings.
   ========================================================================== */
{
  const RED = '#c74440', GREEN = '#388c46', BLUE = '#2d70b3', PURPLE = '#6042a6', ORANGE = '#fa7e19', GREY = '#888888';
  const num = v => Number.isFinite(v) ? String(+v.toFixed(3)) : '–';
  const vec = v => '(' + v.map(num).join(', ') + ')';
  const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));
  const sl = (v, min, max, step) => ({v, min, max, step});
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const mod = (a, n) => ((a % n) + n) % n;

  // counts: how many numbers the line may have; own: built-in sliders; ints: {position: slider} for whole numbers
  const TYPES = {
    span:        {counts: [4, 6, 9], own: {a: sl(1, -3, 3, 0.05), b: sl(1, -3, 3, 0.05), c: sl(1, -3, 3, 0.05)}},
    basis:       {counts: [6]},
    kernel:      {counts: [4, 9]},
    linear3:     {counts: [9], own: {s: sl(1, 0, 1, 0.01)}},
    svd:         {counts: [4], own: {s: sl(1, 0, 1, 0.01)}},
    compose:     {counts: [8], own: {s: sl(1, 0, 1, 0.01)}},
    quadform:    {counts: [3]},
    quotient:    {counts: [4], own: {s: sl(0, -3, 3, 0.05)}},
    dual:        {counts: [2]},
    norm:        {counts: [0], own: {p: sl(2, 0.3, 12, 0.05)}},
    metric:      {counts: [2], name: ['euclidean', 'taxicab', 'chebyshev', 'railway', 'discrete'], own: {r: sl(2, 0.1, 6, 0.05)}},
    inner:       {counts: [4, 7]},
    gramschmidt: {counts: [4, 9], own: {k: sl(9, 1, 9, 1)}},
    funcspace:   {fn: 2, range: [-Math.PI, Math.PI], own: {a: sl(1, -3, 3, 0.05), b: sl(1, -3, 3, 0.05)}},
    funcdist:    {fn: 2, range: [0, 1]},
    hilbert:     {fn: 1, range: [-1, 1], own: {N: sl(3, 0, 20, 1)}},
    zn:          {counts: [2], ints: {0: sl(12, 1, 60, 1), 1: sl(3, 0, 60, 1)}},
    dihedral:    {counts: [1], ints: {0: sl(4, 3, 12, 1)}, own: {k: sl(1, 0, 11, 1), m: sl(0, 0, 1, 1)}},
    perm:        {counts: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], own: {j: sl(1, 1, 12, 1)}},
    cayley:      {counts: [1], name: ['add', 'units'], ints: {0: sl(6, 2, 24, 1)}},
    ring:        {counts: [1], ints: {0: sl(6, 2, 20, 1)}},
    hom:         {counts: [3], ints: {0: sl(12, 1, 36, 1), 1: sl(4, 1, 36, 1), 2: sl(1, 0, 36, 1)}}
  };
  const NAMES = Object.keys(TYPES);

  const build0 = tfBuild, draw0 = tfDraw;

  tfBuild = g => {
    const e = (Array.isArray(g.e) ? g.e : []).find(x => x && String(x.s || '').trim());
    const m = e && String(e.s).match(/^\s*([a-z0-9]+)\s*:?\s*(.*)$/i);
    const t = m && m[1].toLowerCase();
    if (!t || !Object.prototype.hasOwnProperty.call(TYPES, t)) return build0(g);
    const out = {k: 'tf', items: [], vars: [], defs: {}, errs: []}, T = TYPES[t];
    try {
      let rest = m[2].trim(), name = '';
      if (T.name) {
        const bits = gSplitTop(rest);
        name = String(bits.shift() || '').trim().toLowerCase();
        if (!T.name.includes(name)) throw new Error(t + ': begin with one of ' + T.name.join(', '));
        rest = bits.join(',');
      }
      let parts;
      if (T.fn) {
        parts = rest.split(';').filter(s => s.trim());
        if (parts.length !== T.fn) throw new Error(t + ': give ' + T.fn + ' function(s) of t' + (T.fn > 1 ? ' separated by ;' : ''));
      } else {
        parts = rest ? gSplitTop(rest.replace(/;/g, ',')).filter(s => String(s).trim()) : [];
        if (!T.counts.includes(parts.length)) throw new Error(t + ': needs ' + (T.counts.length > 4 ? T.counts[0] + ' to ' + T.counts[T.counts.length - 1] : T.counts.join(' or ')) + ' numbers, found ' + parts.length);
      }
      const cs = parts.map(p => gCompile(p)), vars = new Set(), own = T.own || {};
      cs.forEach(c => {
        c.vars.forEach(v => vars.add(v));
        const bad = [...c.used].find(v => !T.fn || v !== 't');
        if (bad) throw new Error('“' + bad + '” cannot be used here' + (T.fn ? ' (write the function with t)' : ' (enter numbers or slider letters)'));
      });
      Object.keys(own).forEach(n => { if (vars.has(n)) throw new Error('the letter ' + n + ' is reserved for a built-in slider'); });
      // the c slider of span: only exists when there is a third vector
      const ownNames = Object.keys(own).filter(n => !(t === 'span' && n === 'c' && parts.length === 4));
      ownNames.forEach(n => { out.defs[n] = {...own[n]}; });
      if (t === 'gramschmidt') { const n = parts.length === 9 ? 3 : 2; out.defs.k = sl(n, 1, n, 1); }
      Object.entries(T.ints || {}).forEach(([i, d]) => {
        const s = String(parts[i]).trim();
        if (/^[A-Za-z]+$/.test(s) && vars.has(s)) out.defs[s] = {...d};
      });
      const R = (T.range || []).slice();
      if (R.length) (Array.isArray(e.r) ? e.r : []).slice(0, 2).forEach((v, i) => { if (String(v ?? '').trim()) R[i] = gConstVal(v, R[i]); });
      if (R.length && !(R[0] < R[1])) throw new Error('“from” must be smaller than “to”');
      out.vars = ownNames.concat([...vars].sort());
      out.items = [{t, cs, R, name, col: gColor(e.c)}];
    } catch (err) { out.errs.push(err.message); }
    return out;
  };

  // ---------- small linear algebra ----------
  const dot = (u, v) => u.reduce((s, x, i) => s + x * v[i], 0);
  const rref = M => {   // rows of numbers -> {rank, pivots, null: basis of the kernel}
    const A = M.map(r => r.slice()), rows = A.length, cols = A[0].length, pivots = [];
    const tol = 1e-9 * Math.max(1, ...A.flat().map(Math.abs));
    let r = 0;
    for (let c = 0; c < cols && r < rows; c++) {
      let best = r;
      for (let i = r + 1; i < rows; i++) if (Math.abs(A[i][c]) > Math.abs(A[best][c])) best = i;
      if (Math.abs(A[best][c]) <= tol) continue;
      [A[r], A[best]] = [A[best], A[r]];
      const p = A[r][c]; A[r] = A[r].map(x => x / p);
      for (let i = 0; i < rows; i++) if (i !== r) { const f = A[i][c]; A[i] = A[i].map((x, j) => x - f * A[r][j]); }
      pivots.push(c); r++;
    }
    const ker = [];
    for (let f = 0; f < cols; f++) {
      if (pivots.includes(f)) continue;
      const v = Array(cols).fill(0); v[f] = 1;
      pivots.forEach((c, i) => { v[c] = -A[i][f]; });
      ker.push(v);
    }
    return {rank: r, pivots, null: ker};
  };
  const columns = M => M[0].map((_, j) => M.map(r => r[j]));
  const apply = (M, v) => M.map(r => dot(r, v));
  const square = q => { const n = Math.round(Math.sqrt(q.length)); return Array.from({length: n}, (_, i) => q.slice(i * n, i * n + n)); };
  const orth = vs => {   // orthonormal basis of the span
    const out = [];
    vs.forEach(v => {
      let w = v.slice();
      out.forEach(e => { const k = dot(w, e); w = w.map((x, i) => x - k * e[i]); });
      const n = Math.sqrt(dot(w, w));
      if (n > 1e-7) out.push(w.map(x => x / n));
    });
    return out;
  };

  // ---------- drawing helpers ----------
  // fits the view box into (left, 0, width, height); dragging moves by exactly the distance dragged
  const frame = (ctx, left, width, height, limit = 6) => {
    const {c, W, H, view, home, fg} = ctx;
    const zoom = (view.x1 - view.x0) / (home.x1 - home.x0), base = Math.min(width / (2 * limit), height / (2 * limit * 0.72)), k = base / zoom;
    const pk = W / (view.x1 - view.x0);
    const ox = left + width / 2 - ((view.x0 + view.x1) / 2 - (home.x0 + home.x1) / 2) * pk;
    const oy = height / 2 + ((view.y0 + view.y1) / 2 - (home.y0 + home.y1) / 2) * pk;
    const P = (x, y) => [ox + x * k, oy - y * k];
    const seg = (a, b, col, w = 2, al = 1) => { c.strokeStyle = col; c.lineWidth = w; c.globalAlpha = al; c.beginPath(); c.moveTo(...P(...a)); c.lineTo(...P(...b)); c.stroke(); c.globalAlpha = 1; };
    const poly = (pts, col, al = 0.2, edge = true) => {
      c.beginPath(); pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...P(...p))); c.closePath();
      c.fillStyle = col; c.globalAlpha = al; c.fill(); c.globalAlpha = 1;
      if (edge) { c.strokeStyle = col; c.lineWidth = 2; c.stroke(); }
    };
    const dotAt = (p, col, r = 4) => { c.fillStyle = col; c.beginPath(); c.arc(...P(...p), r, 0, G_2PI); c.fill(); };
    const text = (s, p, col = fg) => { const [x, y] = P(...p); c.fillStyle = col; c.font = 'bold 13px sans-serif'; c.fillText(s, x + 6, y - 6); };
    const arrow = (v, col, label, from = [0, 0], w = 3) => {
      const to = [from[0] + v[0], from[1] + v[1]], a = P(...from), b = P(...to), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1) { dotAt(to, col); if (label) text(label, to, col); return; }
      seg(from, to, col, w);
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, h = Math.min(11, L);
      c.fillStyle = col; c.beginPath(); c.moveTo(...b);
      c.lineTo(b[0] - h * ux + h * 0.45 * uy, b[1] - h * uy - h * 0.45 * ux);
      c.lineTo(b[0] - h * ux - h * 0.45 * uy, b[1] - h * uy + h * 0.45 * ux); c.fill();
      if (label) text(label, to, col);
    };
    const line = (p, v, col, w = 2, al = 1) => { const n = Math.hypot(...v); if (n < 1e-9) return; const u = [v[0] / n * 60, v[1] / n * 60]; seg([p[0] - u[0], p[1] - u[1]], [p[0] + u[0], p[1] + u[1]], col, w, al); };
    const grid = () => { for (let i = -12; i <= 12; i++) { seg([i, -12], [i, 12], fg, 1, i ? 0.1 : 0.45); seg([-12, i], [12, i], fg, 1, i ? 0.1 : 0.45); } };
    const clip = fn => { c.save(); c.beginPath(); c.rect(left, 0, width, height); c.clip(); fn(); c.restore(); };
    return {P, k, seg, poly, dotAt, text, arrow, line, grid, clip};
  };

  // 3D: drag turns the picture, ＋ and − zoom
  const space = (ctx, left, width, height, limit) => {
    const {c, W, view, home, fg} = ctx, hw = home.x1 - home.x0;
    const zoom = (view.x1 - view.x0) / hw;
    const yaw = -0.7 - ((view.x0 + view.x1) - (home.x0 + home.x1)) / 2 / hw * 6;
    const pitch = Math.max(-1.5, Math.min(1.5, 0.45 + ((view.y0 + view.y1) - (home.y0 + home.y1)) / 2 / hw * 6));
    const k = Math.min(width, height) / (2.6 * limit) / zoom;
    const P = ([x, y, z]) => {
      const X = x * Math.cos(yaw) - y * Math.sin(yaw), Y = x * Math.sin(yaw) + y * Math.cos(yaw);
      return [left + width / 2 + X * k, height / 2 - (z * Math.cos(pitch) + Y * Math.sin(pitch)) * k];
    };
    const seg = (a, b, col, w = 2, al = 1) => { c.strokeStyle = col; c.lineWidth = w; c.globalAlpha = al; c.beginPath(); c.moveTo(...P(a)); c.lineTo(...P(b)); c.stroke(); c.globalAlpha = 1; };
    const poly = (pts, col, al = 0.2) => { c.beginPath(); pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...P(p))); c.closePath(); c.fillStyle = col; c.globalAlpha = al; c.fill(); c.globalAlpha = 1; };
    const arrow = (v, col, label, from = [0, 0, 0], w = 3) => {
      const to = v.map((x, i) => x + from[i]), a = P(from), b = P(to), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      seg(from, to, col, w);
      c.fillStyle = col;
      if (L > 1) {
        const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, h = Math.min(11, L);
        c.beginPath(); c.moveTo(...b); c.lineTo(b[0] - h * ux + h * 0.45 * uy, b[1] - h * uy - h * 0.45 * ux); c.lineTo(b[0] - h * ux - h * 0.45 * uy, b[1] - h * uy + h * 0.45 * ux); c.fill();
      }
      if (label) { c.font = 'bold 13px sans-serif'; c.fillText(label, b[0] + 6, b[1] - 6); }
    };
    const axes = () => ['x', 'y', 'z'].forEach((n, i) => {
      const a = [0, 0, 0], b = [0, 0, 0]; a[i] = -limit; b[i] = limit; seg(a, b, fg, 1, 0.35);
      const [x, y] = P(b); c.fillStyle = fg; c.font = '12px sans-serif'; c.fillText(n, x + 3, y);
    });
    // draw a subspace with orthonormal basis B (1 line, 2 plane, 3 all of space)
    const subspace = (B, col) => {
      const R = limit * 0.85;
      if (B.length === 1) seg(B[0].map(x => -R * x), B[0].map(x => R * x), col, 4, 0.8);
      else if (B.length === 2) {
        const at = (s, t) => B[0].map((x, i) => s * x + t * B[1][i]);
        poly([at(-R, -R), at(R, -R), at(R, R), at(-R, R)], col, 0.18);
        for (let i = -4; i <= 4; i++) { const s = i * R / 4; seg(at(s, -R), at(s, R), col, 1, 0.35); seg(at(-R, s), at(R, s), col, 1, 0.35); }
      } else if (B.length === 3) {
        const q = R * 0.8;
        for (const i of [-q, q]) for (const j of [-q, q]) { seg([i, j, -q], [i, j, q], col, 1, 0.5); seg([i, -q, j], [i, q, j], col, 1, 0.5); seg([-q, i, j], [q, i, j], col, 1, 0.5); }
      }
    };
    const clip = fn => { c.save(); c.beginPath(); c.rect(left, 0, width, height); c.clip(); fn(); c.restore(); };
    return {P, seg, poly, arrow, axes, subspace, clip};
  };

  // wrapped text on a soft panel at the bottom; returns nothing
  const info = (ctx, lines) => {
    const {c, W, H, fg} = ctx;
    c.font = '13px sans-serif';
    const rows = [];
    lines.forEach(s => {
      let row = '';
      String(s).split(' ').forEach(word => {
        const next = row ? row + ' ' + word : word;
        if (row && c.measureText(next).width > W - 24) { rows.push(row); row = word; } else row = next;
      });
      rows.push(row);
    });
    const h = rows.length * 17 + 8, rgb = String(fg).match(/\d+/g) || [0, 0, 0], light = +rgb[0] + +rgb[1] + +rgb[2] > 380;
    c.fillStyle = light ? 'rgba(20,24,34,.85)' : 'rgba(255,255,255,.88)'; c.fillRect(0, H - h, W, h);
    c.fillStyle = fg; rows.forEach((r, i) => c.fillText(r, 10, H - h + 17 + i * 17));
  };
  // room kept free for that panel
  const room = ctx => ctx.H - (ctx.W < 500 ? 120 : 80);
  const caption = (ctx, s, x, y = 18) => { const {c, fg} = ctx; c.font = 'bold 13px sans-serif'; c.fillStyle = fg; c.fillText(s, x, y); };

  const table = (ctx, labels, cell, colourOf, ringOf) => {
    const {c, W, fg} = ctx, n = labels.length, size = Math.min((W - 90) / (n + 1), (room(ctx) - 12) / (n + 1), 46);
    const left = (W - size * (n + 1)) / 2, top = 8;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = Math.max(8, Math.min(15, size * 0.45)) + 'px sans-serif';
    for (let i = -1; i < n; i++) for (let j = -1; j < n; j++) {
      const x = left + (j + 1) * size, y = top + (i + 1) * size;
      if (i >= 0 && j >= 0) { const v = cell(labels[i], labels[j]); c.fillStyle = colourOf(v, labels[i], labels[j]); c.fillRect(x, y, size - 1, size - 1); c.fillStyle = '#111'; c.fillText(v, x + size / 2, y + size / 2); }
      else if (i >= 0 || j >= 0) { const v = labels[Math.max(i, j)]; const ring = ringOf && ringOf(v); if (ring) { c.fillStyle = ring; c.fillRect(x, y, size - 1, size - 1); } c.fillStyle = ring ? '#fff' : fg; c.fillText(v, x + size / 2, y + size / 2); }
    }
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  };

  const integrate = (a0, a1, f, M = 1200) => { const d = (a1 - a0) / M; let s = 0; for (let i = 0; i < M; i++) { const v = f(a0 + (i + 0.5) * d); if (Number.isFinite(v)) s += v; } return s * d; };

  // ---------- one drawing routine per type; q = the numbers typed, vals = slider values ----------
  const DRAW = {
    span(ctx, q, vals) {
      const three = q.length === 9, vs = [];
      for (let i = 0; i < q.length; i += three ? 3 : 2) vs.push(q.slice(i, i + (three ? 3 : 2)));
      const names = ['v₁', 'v₂', 'v₃'], cols = [RED, GREEN, PURPLE], co = [vals.a ?? 1, vals.b ?? 1, vals.c ?? 1];
      const sum = vs[0].map((_, i) => vs.reduce((s, v, j) => s + co[j] * v[i], 0));
      const rank = rref(vs).rank, indep = rank === vs.length;
      if (three) {
        const S = space(ctx, 0, ctx.W, room(ctx), 5);
        S.clip(() => { S.axes(); S.subspace(orth(vs), ctx.col); vs.forEach((v, i) => S.arrow(v, cols[i], names[i])); S.arrow(sum, ORANGE, 'w'); });
      } else {
        const F = frame(ctx, 0, ctx.W, room(ctx));
        F.clip(() => {
          F.grid();
          if (rank === 1) F.line([0, 0], vs.find(v => Math.hypot(...v) > 1e-9), ctx.col, 7, 0.3);
          if (rank === 2) F.poly([[-30, -30], [30, -30], [30, 30], [-30, 30]], ctx.col, 0.08, false);
          let at = [0, 0];
          vs.forEach((v, j) => { const s = [co[j] * v[0], co[j] * v[1]]; F.arrow(s, cols[j], '', at, 1.5); at = [at[0] + s[0], at[1] + s[1]]; });
          vs.forEach((v, i) => F.arrow(v, cols[i], names[i])); F.arrow(sum, ORANGE, 'w');
        });
      }
      const what = ['only the zero vector', 'a line through 0', 'a plane through 0', 'all of R³'][rank];
      info(ctx, ['w = ' + co.slice(0, vs.length).map((k, i) => num(k) + '·' + names[i]).join(' + ') + ' = ' + vec(sum),
        'Span = ' + what + ', dim = ' + rank + '.  The vectors are linearly ' + (indep ? 'independent (a basis of their span).' : 'dependent.')]);
    },
    basis(ctx, q) {
      const [a, b, c2, d, x, y] = q, det = a * d - c2 * b, F = frame(ctx, 0, ctx.W, room(ctx));
      const ok = Math.abs(det) > 1e-9, s = (x * d - c2 * y) / det, t = (a * y - x * b) / det;
      F.clip(() => {
        F.grid();
        if (ok) {
          for (let i = -10; i <= 10; i++) { F.line([i * a, i * b], [c2, d], ctx.col, 1, i ? 0.35 : 0.9); F.line([i * c2, i * d], [a, b], ctx.col, 1, i ? 0.35 : 0.9); }
          F.arrow([s * a, s * b], RED, '', [0, 0], 1.5); F.arrow([t * c2, t * d], GREEN, '', [s * a, s * b], 1.5);
        }
        F.arrow([a, b], RED, 'b₁'); F.arrow([c2, d], GREEN, 'b₂'); F.arrow([x, y], ORANGE, 'v');
      });
      info(ctx, ok ? ['Standard basis: v = ' + vec([x, y]) + '.   New basis B = {b₁, b₂}: [v]_B = ' + vec([s, t]), 'So v = ' + num(s) + '·b₁ + ' + num(t) + '·b₂. Two independent vectors in R²: dimension 2.']
        : ['b₁ and b₂ are parallel, so they are NOT a basis of R²: the coordinates of v do not exist or are not unique.']);
    },
    kernel(ctx, q) {
      const M = square(q), n = M.length, R = rref(M), ker = R.null, im = R.pivots.map(j => columns(M)[j]);
      const h = room(ctx), half = ctx.W / 2;
      if (n === 2) {
        const A = frame(ctx, 0, half, h, 4), B = frame(ctx, half, half, h, 4);
        A.clip(() => {
          A.grid();
          if (ker.length === 2) A.poly([[-30, -30], [30, -30], [30, 30], [-30, 30]], RED, 0.2, false);
          if (ker.length === 1) {
            const v = ker[0];
            for (let i = -8; i <= 8; i++) if (i) A.line([-i * v[1] / Math.hypot(...v), i * v[0] / Math.hypot(...v)], v, GREY, 1, 0.5);
            A.line([0, 0], v, RED, 4);
          }
          if (!ker.length) A.dotAt([0, 0], RED, 6);
        });
        B.clip(() => {
          B.grid();
          if (R.rank === 2) B.poly([[-30, -30], [30, -30], [30, 30], [-30, 30]], ctx.col, 0.15, false);
          if (R.rank === 1) B.line([0, 0], im[0], ctx.col, 4);
          if (!R.rank) B.dotAt([0, 0], ctx.col, 6);
          B.arrow([M[0][0], M[1][0]], PURPLE, 'Ae₁'); B.arrow([M[0][1], M[1][1]], GREEN, 'Ae₂');
        });
      } else {
        const A = space(ctx, 0, half, h, 3), B = space(ctx, half, half, h, 3);
        A.clip(() => { A.axes(); A.subspace(orth(ker), RED); });
        B.clip(() => { B.axes(); B.subspace(orth(im), ctx.col); columns(M).forEach((v, i) => B.arrow(v, [PURPLE, GREEN, ORANGE][i], 'Ae' + '₁₂₃'[i])); });
      }
      caption(ctx, 'Domain: ker A (red)', 8); caption(ctx, 'Codomain: im A', half + 8);
      ctx.c.strokeStyle = ctx.fg; ctx.c.globalAlpha = 0.3; ctx.c.beginPath(); ctx.c.moveTo(half, 0); ctx.c.lineTo(half, h); ctx.c.stroke(); ctx.c.globalAlpha = 1;
      info(ctx, ['Rank–nullity: dim ker (' + ker.length + ') + rank (' + R.rank + ') = ' + n + '.   ' + (ker.length ? 'Kernel basis: ' + ker.map(vec).join(', ') : 'Kernel = {0}, so A is one-to-one and onto.'),
        ker.length && n === 2 && ker.length === 1 ? 'Each grey line (a coset of ker A) is sent to a single point of the image.' : R.rank ? 'Image basis: ' + im.map(vec).join(', ') : 'Image = {0}.']);
    },
    linear3(ctx, q, vals) {
      const s = vals.s ?? 1, M = square(q.map((x, i) => (i % 4 ? 0 : 1) * (1 - s) + x * s));
      const S = space(ctx, 0, ctx.W, room(ctx), 4), pts = [];
      for (let i = 0; i < 8; i++) pts.push(apply(M, [i & 1, (i >> 1) & 1, (i >> 2) & 1]));
      S.clip(() => {
        S.axes();
        [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([i, j]) => S.seg(pts[i], pts[j], ctx.col, 2));
        [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]].forEach(f => S.poly(f.map(i => pts[i]), ctx.col, 0.08));
        columns(M).forEach((v, i) => S.arrow(v, [RED, GREEN, PURPLE][i], 'Ae' + '₁₂₃'[i]));
      });
      const [[a, b, c], [d, e, f], [g, h, i]] = M, det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
      info(ctx, ['det = ' + num(det) + ' (signed volume of the image of the unit cube).   rank = ' + rref(M).rank + ',  trace = ' + num(a + e + i),
        'Drag to rotate. Slider s morphs from the identity (s = 0) to A (s = 1).']);
    },
    svd(ctx, q, vals) {
      const s = vals.s ?? 1, [a, b, c, d] = q, F = frame(ctx, 0, ctx.W, room(ctx), 4);
      const p = a * a + c * c, r = a * b + c * d, t = b * b + d * d, th = 0.5 * Math.atan2(2 * r, p - t);
      const v1 = [Math.cos(th), Math.sin(th)], v2 = [-Math.sin(th), Math.cos(th)];
      const M = [1 - s + s * a, s * b, s * c, 1 - s + s * d], T = v => [M[0] * v[0] + M[1] * v[1], M[2] * v[0] + M[3] * v[1]];
      const circle = Array.from({length: 97}, (_, i) => [Math.cos(i * G_2PI / 96), Math.sin(i * G_2PI / 96)]);
      F.clip(() => {
        F.grid(); F.poly(circle, GREY, 0.08); F.poly(circle.map(T), ctx.col, 0.18);
        F.arrow(v1, GREY, 'v₁'); F.arrow(v2, GREY, 'v₂'); F.arrow(T(v1), RED, 'Av₁'); F.arrow(T(v2), GREEN, 'Av₂');
      });
      const root = Math.sqrt((p - t) * (p - t) + 4 * r * r), s1 = Math.sqrt((p + t + root) / 2), s2 = Math.sqrt(Math.max(0, (p + t - root) / 2));
      info(ctx, ['Singular values σ₁ = ' + num(s1) + ', σ₂ = ' + num(s2) + '.   Operator norm ‖A‖ = σ₁.   Condition number = ' + (s2 > 1e-9 ? num(s1 / s2) : '∞'),
        'The unit circle maps to an ellipse with half-axes σ₁ and σ₂.']);
    },
    compose(ctx, q, vals) {
      const s = vals.s ?? 1, h = room(ctx), half = ctx.W / 2;
      const A = [[q[0], q[1]], [q[2], q[3]]], B = [[q[4], q[5]], [q[6], q[7]]];
      const mul = (X, Y) => X.map(r => columns(Y).map(col => dot(r, col)));
      const shape = [[0, 0], [0.5, 0], [0.5, 0.8], [1.1, 0.8], [1.1, 1.2], [0.5, 1.2], [0.5, 1.6], [1.4, 1.6], [1.4, 2], [0, 2]];
      const AB = mul(A, B), BA = mul(B, A);
      [[AB, 0, 'AB: first B, then A', ctx.col], [BA, half, 'BA: first A, then B', ORANGE]].forEach(([M, left, label, col]) => {
        const F = frame(ctx, left, half, h, 4);
        const N = M.map((r, i) => r.map((x, j) => (i === j ? 1 - s : 0) + s * x));
        F.clip(() => { F.grid(); F.poly(shape, GREY, 0.15); F.poly(shape.map(v => apply(N, v)), col, 0.35); });
        caption(ctx, label, left + 8);
      });
      const show = M => '[' + M.map(r => r.map(num).join(' ')).join(' ; ') + ']';
      const same = AB.flat().every((x, i) => Math.abs(x - BA.flat()[i]) < 1e-9);
      info(ctx, ['AB = ' + show(AB) + ',   BA = ' + show(BA), same ? 'Here A and B commute.' : 'AB ≠ BA: matrices form a non-commutative ring.']);
    },
    quadform(ctx, q) {
      const [a, b, c2] = q, F = frame(ctx, 0, ctx.W, room(ctx), 4);
      const tr = a + c2, det = a * c2 - b * b, root = Math.sqrt(Math.max(0, tr * tr - 4 * det)), l1 = (tr + root) / 2, l2 = (tr - root) / 2;
      const th = 0.5 * Math.atan2(2 * b, a - c2), e1 = [Math.cos(th), Math.sin(th)], e2 = [-Math.sin(th), Math.cos(th)];
      F.clip(() => {
        F.grid();
        [-4, -1, 1, 4, 9].forEach(level => {
          // in polar form r² · Q(direction) = level
          let pen = false; const {c} = ctx; c.beginPath();
          for (let i = 0; i <= 720; i++) {
            const t = i * G_2PI / 720, x = Math.cos(t), y = Math.sin(t), v = a * x * x + 2 * b * x * y + c2 * y * y, r2 = level / v;
            if (!(r2 > 0) || r2 > 400) { pen = false; continue; }
            const p = F.P(Math.sqrt(r2) * x, Math.sqrt(r2) * y);
            if (pen) c.lineTo(...p); else c.moveTo(...p); pen = true;
          }
          c.strokeStyle = level > 0 ? ctx.col : RED; c.lineWidth = level === 1 ? 3.5 : 1.5; c.stroke();
        });
        F.line([0, 0], e1, PURPLE, 1.5, 0.7); F.line([0, 0], e2, GREEN, 1.5, 0.7); F.arrow(e1, PURPLE, 'e₁'); F.arrow(e2, GREEN, 'e₂');
      });
      const eps = 1e-9, kind = l2 > eps ? 'positive definite (defines an inner product)' : l1 < -eps ? 'negative definite' : l1 > eps && l2 < -eps ? 'indefinite (saddle)' : l1 <= eps && l2 >= -eps ? 'zero' : l1 > eps ? 'positive semidefinite' : 'negative semidefinite';
      info(ctx, ['Q(x, y) = ' + num(a) + 'x² + ' + num(2 * b) + 'xy + ' + num(c2) + 'y².   Eigenvalues ' + num(l1) + ', ' + num(l2) + ': ' + kind + '.',
        'Level curves Q = 1 (thick), 4, 9 and −1, −4 (red). Dashed directions are the principal axes (spectral theorem).']);
    },
    quotient(ctx, q, vals) {
      const [wx, wy, vx, vy] = q, F = frame(ctx, 0, ctx.W, room(ctx)), n = Math.hypot(wx, wy), s = vals.s ?? 0;
      if (n < 1e-9) return info(ctx, ['W needs a non-zero direction vector.']);
      const rep = [vx + s * wx, vy + s * wy];
      F.clip(() => {
        F.grid();
        for (let i = -12; i <= 12; i++) if (i) F.line([-i * wy / n, i * wx / n], [wx, wy], GREY, 1, 0.45);
        F.line([0, 0], [wx, wy], RED, 3.5); F.line([vx, vy], [wx, wy], ctx.col, 3.5);
        F.arrow([vx, vy], ctx.col, 'v'); F.arrow(rep, ORANGE, 'v + s·w'); F.text('W', [wx / n * 3, wy / n * 3], RED); F.text('v + W', [vx - wx / n * 3, vy - wy / n * 3], ctx.col);
      });
      info(ctx, ['W = span{' + vec([wx, wy]) + '}. The coset v + W is the blue line; v + s·w = ' + vec(rep) + ' is another representative of the SAME element.',
        'The quotient space R²/W is the set of all these parallel lines: dim = 2 − 1 = 1.']);
    },
    dual(ctx, q) {
      const [a, b] = q, F = frame(ctx, 0, ctx.W, room(ctx)), n2 = a * a + b * b;
      if (n2 < 1e-12) return info(ctx, ['f = 0: every vector is in the kernel.']);
      F.clip(() => {
        F.grid();
        for (let k = -20; k <= 20; k++) {
          const p = [k * a / n2, k * b / n2];
          F.line(p, [-b, a], k ? ctx.col : RED, k ? 1.2 : 3.5, k ? 0.6 : 1);
          if (k && Math.abs(k) <= 5) F.text('f = ' + k, p, ctx.col);
        }
        F.arrow([a, b], ORANGE, '∇f');
      });
      info(ctx, ['Linear functional f(x, y) = ' + num(a) + 'x + ' + num(b) + 'y, an element of the dual space (R²)*.',
        'Level lines are equally spaced; the red one is ker f (dimension 1). ‖f‖ = ' + num(Math.sqrt(n2))]);
    },
    norm(ctx, q, vals) {
      const p = vals.p ?? 2, F = frame(ctx, 0, ctx.W, room(ctx), 1.8);
      const ball = e => Array.from({length: 361}, (_, i) => {
        const t = i * G_2PI / 360, x = Math.cos(t), y = Math.sin(t), m = Math.max(Math.abs(x), Math.abs(y));
        const r = e === Infinity ? m : m * Math.pow(Math.pow(Math.abs(x) / m, e) + Math.pow(Math.abs(y) / m, e), 1 / e);
        return [x / r, y / r];
      });
      F.clip(() => {
        for (let i = -4; i <= 4; i++) { F.seg([i / 2, -3], [i / 2, 3], ctx.fg, 1, i ? 0.1 : 0.45); F.seg([-3, i / 2], [3, i / 2], ctx.fg, 1, i ? 0.1 : 0.45); }
        [[1, RED], [2, GREEN], [Infinity, PURPLE]].forEach(([e, col]) => { ctx.c.setLineDash([5, 4]); F.poly(ball(e), col, 0, true); ctx.c.setLineDash([]); });
        F.poly(ball(p), ctx.col, 0.25);
        F.text('p = 1', [0.5, 0.5], RED); F.text('p = 2', [-0.95, 0.72], GREEN); F.text('p = ∞', [-1, -1], PURPLE);
      });
      info(ctx, ['Unit ball {x : ‖x‖ₚ ≤ 1}, where ‖x‖ₚ = (|x₁|ᵖ + |x₂|ᵖ)^(1/p),  p = ' + num(p),
        p < 1 ? 'p < 1: the ball is not convex, the triangle inequality fails, so this is NOT a norm.' : Math.abs(p - 2) < 0.026 ? 'p = 2: the only p-norm coming from an inner product.' : 'A norm (convex ball), but it does not come from an inner product.']);
    },
    metric(ctx, q, vals, name) {
      const [a, b] = q, r = vals.r ?? 2, F = frame(ctx, 0, ctx.W, room(ctx));
      const circle = (cx, cy, R) => Array.from({length: 121}, (_, i) => [cx + R * Math.cos(i * G_2PI / 120), cy + R * Math.sin(i * G_2PI / 120)]);
      let rule = '';
      F.clip(() => {
        F.grid();
        if (name === 'euclidean') { F.poly(circle(a, b, r), ctx.col, 0.25); rule = 'd₂ = √((x₁−y₁)² + (x₂−y₂)²)'; }
        else if (name === 'taxicab') { F.poly([[a + r, b], [a, b + r], [a - r, b], [a, b - r]], ctx.col, 0.25); rule = 'd₁ = |x₁−y₁| + |x₂−y₂|'; }
        else if (name === 'chebyshev') { F.poly([[a + r, b + r], [a - r, b + r], [a - r, b - r], [a + r, b - r]], ctx.col, 0.25); rule = 'd∞ = max(|x₁−y₁|, |x₂−y₂|)'; }
        else if (name === 'discrete') { if (r > 1) F.poly([[-40, -40], [40, -40], [40, 40], [-40, 40]], ctx.col, 0.25, false); rule = 'd = 0 if x = y, else 1: the open ball is ' + (r > 1 ? 'the whole plane' : 'only the centre'); }
        else {
          const n = Math.hypot(a, b), u = n ? [a / n, b / n] : [1, 0];
          if (r > n) F.poly(circle(0, 0, r - n), ctx.col, 0.25);
          const lo = Math.max(0, n - r), hi = n + r;
          if (n) F.seg([u[0] * lo, u[1] * lo], [u[0] * hi, u[1] * hi], ctx.col, 4);
          F.dotAt([0, 0], RED, 5); F.text('station O', [0, 0], RED);
          rule = 'French railway: d = |x−y| on the same ray from O, otherwise |x| + |y|';
        }
        F.dotAt([a, b], ORANGE, 5); F.text('centre', [a, b], ORANGE);
      });
      info(ctx, ['Open ball B(c, r) = {x : d(x, c) < r},  c = ' + vec([a, b]) + ',  r = ' + num(r), rule]);
    },
    inner(ctx, q) {
      const [ux, uy, vx, vy] = q, G = q.length === 7 ? [q[4], q[5], q[6]] : [1, 0, 1];
      const [g1, g2, g3] = G, ip = (x, y) => g1 * x[0] * y[0] + g2 * (x[0] * y[1] + x[1] * y[0]) + g3 * x[1] * y[1];
      if (!(g1 > 0 && g1 * g3 - g2 * g2 > 0)) return info(ctx, ['The matrix G = [' + G.slice(0, 2).map(num).join(' ') + ' ; ' + num(g2) + ' ' + num(g3) + '] is not positive definite, so it is not an inner product.']);
      const u = [ux, uy], v = [vx, vy], nu = Math.sqrt(ip(u, u)), nv = Math.sqrt(ip(v, v)), k = nu ? ip(u, v) / ip(u, u) : 0, proj = [k * ux, k * uy], perp = [vx - proj[0], vy - proj[1]];
      const F = frame(ctx, 0, ctx.W, room(ctx));
      F.clip(() => {
        F.grid();
        F.poly(Array.from({length: 121}, (_, i) => { const x = [Math.cos(i * G_2PI / 120), Math.sin(i * G_2PI / 120)], n = Math.sqrt(ip(x, x)); return [x[0] / n, x[1] / n]; }), GREY, 0.12);
        F.line([0, 0], u, GREY, 1, 0.6);
        F.seg(proj, v, PURPLE, 2); F.arrow(perp, PURPLE, 'v − proj', [0, 0], 2);
        F.arrow(u, RED, 'u'); F.arrow(v, GREEN, 'v'); F.arrow(proj, ORANGE, 'proj');
      });
      const ang = nu && nv ? Math.acos(Math.max(-1, Math.min(1, ip(u, v) / nu / nv))) * 180 / Math.PI : NaN;
      info(ctx, ['⟨u, v⟩ = ' + num(ip(u, v)) + ',  ‖u‖ = ' + num(nu) + ',  ‖v‖ = ' + num(nv) + ',  angle = ' + num(ang) + '°,  proj of v on u = ' + vec(proj),
        'Cauchy–Schwarz: |⟨u, v⟩| = ' + num(Math.abs(ip(u, v))) + ' ≤ ‖u‖‖v‖ = ' + num(nu * nv) + '.  Grey shape: unit ball of this inner product.']);
    },
    gramschmidt(ctx, q, vals) {
      const n = q.length === 9 ? 3 : 2, vs = Array.from({length: n}, (_, i) => q.slice(i * n, i * n + n)), k = clampInt(vals.k ?? n, 1, n);
      const es = orth(vs.slice(0, k)), cols = [RED, GREEN, PURPLE];
      const draw = S => {
        vs.forEach((v, i) => S.arrow(v, cols[i], 'v' + '₁₂₃'[i], n === 3 ? [0, 0, 0] : [0, 0], 1.5));
        es.forEach((v, i) => S.arrow(v.map(x => x * 1), ORANGE, 'e' + '₁₂₃'[i], n === 3 ? [0, 0, 0] : [0, 0], 4));
      };
      if (n === 3) { const S = space(ctx, 0, ctx.W, room(ctx), 3); S.clip(() => { S.axes(); if (es.length < 3) S.subspace(es, ctx.col); draw(S); }); }
      else { const F = frame(ctx, 0, ctx.W, room(ctx), 4); F.clip(() => { F.grid(); draw(F); }); }
      info(ctx, ['Step ' + k + ' of ' + n + ': ' + es.map((e, i) => 'e' + '₁₂₃'[i] + ' = ' + vec(e)).join(',  '),
        es.length < k ? 'A vector depends on the earlier ones: its remainder is 0 and it is dropped.' : 'Each step removes the projections on earlier e’s, then normalises. Use the k slider or ▶.']);
    },
    funcspace(ctx, q, vals, name, it, at) {
      const [a0, a1] = it.R, f = t => at(0, t), g = t => at(1, t), a = vals.a ?? 1, b = vals.b ?? 1, h = t => a * f(t) + b * g(t);
      tfPanel(ctx.c, ctx.W, 0, room(ctx), ctx.range(a0, a1), 'f (red), g (green), h = a·f + b·g (colour)', ctx.fg, [[f, RED], [g, GREEN], [h, ctx.col]], null, ctx.col);
      const ff = integrate(a0, a1, t => f(t) * f(t)), gg = integrate(a0, a1, t => g(t) * g(t)), fg = integrate(a0, a1, t => f(t) * g(t));
      const cos = fg / Math.sqrt(ff * gg);
      info(ctx, ['Functions are vectors: h = ' + num(a) + '·f + ' + num(b) + '·g.   ⟨f, g⟩ = ∫fg = ' + num(fg) + ',  ‖f‖₂ = ' + num(Math.sqrt(ff)) + ',  ‖g‖₂ = ' + num(Math.sqrt(gg)),
        'Angle between f and g = ' + num(Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI) + '°' + (Math.abs(cos) < 1e-4 ? ' (orthogonal)' : '') + '.   ‖h‖₂ = ' + num(Math.sqrt(Math.max(0, a * a * ff + 2 * a * b * fg + b * b * gg)))]);
    },
    funcdist(ctx, q, vals, name, it, at) {
      const [a0, a1] = it.R, f = t => at(0, t), g = t => at(1, t), diff = t => Math.abs(f(t) - g(t));
      const h = room(ctx) / 2;
      tfPanel(ctx.c, ctx.W, 0, h, ctx.range(a0, a1), 'f (colour), g (red)', ctx.fg, [[f, ctx.col], [g, RED]], null, ctx.col);
      tfPanel(ctx.c, ctx.W, h, h, ctx.range(a0, a1), '|f − g|', ctx.fg, [[diff, PURPLE]], null, ctx.col);
      let sup = 0; for (let i = 0; i <= 2000; i++) { const v = diff(a0 + (a1 - a0) * i / 2000); if (v > sup) sup = v; }
      info(ctx, ['Three metrics on C[' + num(a0) + ', ' + num(a1) + ']:   d₁ = ∫|f−g| = ' + num(integrate(a0, a1, diff)) + ',   d₂ = √∫|f−g|² = ' + num(Math.sqrt(integrate(a0, a1, t => diff(t) ** 2))) + ',   d∞ = max|f−g| = ' + num(sup),
        'C[a, b] with d∞ is complete (a Banach space); with d₁ or d₂ it is not: the completion is L¹ or L².']);
    },
    hilbert(ctx, q, vals, name, it, at) {
      const [a0, a1] = it.R, N = clampInt(vals.N ?? 3, 0, 20), f = t => at(0, t);
      // orthonormal Legendre polynomials on [a0, a1]
      const basis = t => {
        const x = (2 * t - a0 - a1) / (a1 - a0), P = [1, x];
        for (let n = 1; n < N; n++) P.push(((2 * n + 1) * x * P[n] - n * P[n - 1]) / (n + 1));
        return P.slice(0, N + 1).map((v, n) => v * Math.sqrt((2 * n + 1) / (a1 - a0)));
      };
      const M = 1200, d = (a1 - a0) / M, co = Array(N + 1).fill(0);
      let total = 0;
      for (let i = 0; i < M; i++) {
        const t = a0 + (i + 0.5) * d, y = f(t);
        if (!Number.isFinite(y)) continue;
        total += y * y * d;
        basis(t).forEach((e, n) => { co[n] += y * e * d; });
      }
      const sum = t => basis(t).reduce((s, e, n) => s + co[n] * e, 0), h = room(ctx) / 2;
      tfPanel(ctx.c, ctx.W, 0, h, ctx.range(a0, a1), 'f (grey) and its projection onto degree ≤ ' + N, ctx.fg, [[f, GREY], [sum, ctx.col]], null, ctx.col);
      tfPanel(ctx.c, ctx.W, h, h, [-0.5, N + 0.5], 'coefficients |⟨f, eₙ⟩|', ctx.fg, [], co.map((v, n) => [n, Math.abs(v)]), ctx.col);
      const got = co.reduce((s, v) => s + v * v, 0);
      info(ctx, ['Hilbert space L²[' + num(a0) + ', ' + num(a1) + '], orthonormal basis eₙ (Legendre).   Bessel: Σ|cₙ|² = ' + num(got) + ' ≤ ‖f‖² = ' + num(total),
        'Error ‖f − projection‖ = ' + num(Math.sqrt(Math.max(0, total - got))) + ' → 0 as N → ∞ (Parseval).']);
    },
    zn(ctx, q) {
      const n = clampInt(q[0], 1, 60), k = mod(clampInt(q[1], -1000, 1000), n), {c, W, fg} = ctx, h = room(ctx), R = Math.max(30, Math.min(W, h) / 2 - 24), cx = W / 2, cy = h / 2;
      const P = i => [cx + R * Math.sin(i * G_2PI / n), cy - R * Math.cos(i * G_2PI / n)];
      const d = gcd(k, n) || n, order = n / d, sub = [];
      for (let i = 0; i < order; i++) sub.push(mod(i * k, n));
      const cosCol = [ctx.col, ORANGE, GREEN, PURPLE, RED, GREY];
      c.strokeStyle = ctx.col; c.lineWidth = 2; c.beginPath(); sub.forEach((x, i) => c[i ? 'lineTo' : 'moveTo'](...P(x))); c.closePath(); c.stroke();
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 12px sans-serif';
      for (let i = 0; i < n; i++) {
        const [x, y] = P(i), r = Math.max(4, Math.min(12, Math.PI * R / n));
        c.fillStyle = cosCol[(i % d) % cosCol.length]; c.beginPath(); c.arc(x, y, r, 0, G_2PI); c.fill();
        if (r > 7) { c.fillStyle = '#fff'; c.fillText(i, x, y); }
      }
      c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      info(ctx, ['Group (Z' + n + ', +):  ⟨' + k + '⟩ = {' + sub.slice().sort((a, b) => a - b).join(', ') + '}, order ' + order + (order === n ? ': ' + k + ' is a generator.' : '.'),
        'Index ' + d + ' (number of cosets, one colour each). Lagrange: ' + order + ' × ' + d + ' = ' + n]);
    },
    dihedral(ctx, q, vals) {
      const n = clampInt(q[0], 3, 12), k = mod(clampInt(vals.k ?? 1, 0, 11), n), m = clampInt(vals.m ?? 0, 0, 1), h = room(ctx), half = ctx.W / 2;
      const P = i => [1.6 * Math.cos(i * G_2PI / n + Math.PI / 2), 1.6 * Math.sin(i * G_2PI / n + Math.PI / 2)];
      // element r^k s^m: first reflect in the vertical axis (if m), then rotate by k steps
      const act = i => mod((m ? -i : i) + k, n);
      [[0, i => i, 'Start'], [half, act, 'After r^' + k + (m ? ' s' : '')]].forEach(([left, to, label]) => {
        const F = frame(ctx, left, half, h, 2.3);
        F.clip(() => {
          F.poly(Array.from({length: n}, (_, i) => P(i)), ctx.col, 0.18);
          F.line([0, 0], [0, 1], GREY, 1, 0.5);
          for (let i = 0; i < n; i++) { F.dotAt(P(to(i)), i === 0 ? RED : i === 1 ? GREEN : ctx.col, 6); F.text(String(i), P(to(i))); }
        });
        caption(ctx, label, left + 8);
      });
      const even = n % 2 === 0, order = m ? 2 : n / (gcd(k, n) || n);
      info(ctx, ['Dihedral group of the regular ' + n + '-gon, order ' + 2 * n + '.  Element ' + (m ? 'r^' + k + ' s (a reflection)' : 'r^' + k + ' (a rotation)') + ' has order ' + order + '.',
        'Relations: rⁿ = e, s² = e, s r = r⁻¹ s (not abelian).  Centre: ' + (even ? '{e, r^' + n / 2 + '}' : '{e}') + '.  k = rotation, m = reflect (0 or 1).']);
    },
    perm(ctx, q, vals) {
      const n = q.length, s = q.map(Math.round), {c, W, fg} = ctx;
      if (new Set(s).size !== n || s.some(x => x < 1 || x > n)) return info(ctx, ['List each of 1…' + n + ' exactly once, for example  perm: 2, 3, 1, 5, 4']);
      const j = clampInt(vals.j ?? 1, 1, 12), h = room(ctx), top = 30, bot = h - 24, X = i => (i + 0.5) * W / n;
      const power = i => { for (let t = 0; t < j; t++) i = s[i] - 1; return i; };
      const seen = new Set(), cycles = [], colOf = [], cols = [ctx.col, RED, GREEN, PURPLE, ORANGE, GREY];
      for (let i = 0; i < n; i++) {
        if (seen.has(i)) continue;
        const cyc = []; for (let x = i; !seen.has(x); x = s[x] - 1) { seen.add(x); cyc.push(x + 1); colOf[x] = cols[cycles.length % cols.length]; }
        cycles.push(cyc);
      }
      for (let i = 0; i < n; i++) { c.strokeStyle = colOf[i]; c.lineWidth = 2.5; c.beginPath(); c.moveTo(X(i), top); c.bezierCurveTo(X(i), (top + bot) / 2, X(power(i)), (top + bot) / 2, X(power(i)), bot); c.stroke(); }
      c.textAlign = 'center'; c.font = 'bold 14px sans-serif';
      for (let i = 0; i < n; i++) { c.fillStyle = colOf[i]; c.beginPath(); c.arc(X(i), top, 4, 0, G_2PI); c.arc(X(i), bot, 4, 0, G_2PI); c.fill(); c.fillStyle = fg; c.fillText(i + 1, X(i), top - 10); c.fillText(i + 1, X(i), bot + 19); }
      c.textAlign = 'left';
      const order = cycles.reduce((l, x) => l * x.length / gcd(l, x.length), 1), odd = (n - cycles.length) % 2;
      info(ctx, ['σ ∈ S' + n + ' = ' + (cycles.filter(x => x.length > 1).map(x => '(' + x.join(' ') + ')').join('') || 'identity') + '.   Order ' + order + ',  sign ' + (odd ? '−1 (odd)' : '+1 (even, in A' + n + ')'),
        'Arrows show σ^' + j + '. Move the j slider: σ^' + order + ' is the identity.']);
    },
    cayley(ctx, q, vals, name) {
      const n = clampInt(q[0], 2, 24), add = name === 'add';
      const els = Array.from({length: n}, (_, i) => i).filter(i => add || gcd(i, n) === 1);
      const orderOf = a => { let x = a, o = 1; while (o <= n && x !== (add ? 0 : 1)) { x = add ? mod(x + a, n) : mod(x * a, n); o++; } return o; };
      table(ctx, els, (a, b) => add ? mod(a + b, n) : mod(a * b, n), v => 'hsl(' + Math.round(v * 360 / n) + ',70%,78%)');
      const gens = els.filter(a => orderOf(a) === els.length);
      info(ctx, [(add ? 'Cayley table of (Z' + n + ', +)' : 'Cayley table of the unit group U(' + n + ')') + ', order ' + els.length + ', abelian. Each row and column uses every element once.',
        gens.length ? 'Cyclic. Generators: ' + gens.join(', ') : 'NOT cyclic: no element has order ' + els.length + '.']);
    },
    ring(ctx, q) {
      const n = clampInt(q[0], 2, 20), els = Array.from({length: n}, (_, i) => i);
      const units = els.filter(a => gcd(a, n) === 1), zd = els.filter(a => a && gcd(a, n) > 1);
      table(ctx, els, (a, b) => mod(a * b, n), (v, a, b) => v === 0 && a && b ? '#f4a6a3' : v === 1 ? '#a8dcb0' : '#e8edf4', a => units.includes(a) ? GREEN : zd.includes(a) ? RED : '');
      info(ctx, ['Ring Z' + n + ' (multiplication). Units (green): ' + units.join(', ') + '.  Zero divisors (red): ' + (zd.join(', ') || 'none'),
        zd.length ? 'Not an integral domain, so not a field (' + n + ' is composite).' : 'No zero divisors: Z' + n + ' is a FIELD (' + n + ' is prime).']);
    },
    hom(ctx, q) {
      const n = clampInt(q[0], 1, 36), m = clampInt(q[1], 1, 36), k = mod(clampInt(q[2], -1000, 1000), m), {c, W, fg} = ctx, h = room(ctx);
      const ok = mod(k * n, m) === 0, img = new Set(), ker = [];
      for (let x = 0; x < n; x++) { img.add(mod(k * x, m)); if (mod(k * x, m) === 0) ker.push(x); }
      const Y = (i, size) => 30 + (size > 1 ? i * (h - 46) / (size - 1) : 0), xa = W * 0.25, xb = W * 0.75;
      for (let x = 0; x < n; x++) { c.strokeStyle = ker.includes(x) ? RED : ctx.col; c.globalAlpha = 0.6; c.lineWidth = 1.5; c.beginPath(); c.moveTo(xa, Y(x, n)); c.lineTo(xb, Y(mod(k * x, m), m)); c.stroke(); }
      c.globalAlpha = 1; c.font = '11px sans-serif';
      for (let x = 0; x < n; x++) { c.fillStyle = ker.includes(x) ? RED : fg; c.beginPath(); c.arc(xa, Y(x, n), 3.5, 0, G_2PI); c.fill(); c.fillText(x, xa - 22, Y(x, n) + 4); }
      for (let y = 0; y < m; y++) { c.fillStyle = img.has(y) ? ctx.col : GREY; c.beginPath(); c.arc(xb, Y(y, m), img.has(y) ? 4.5 : 3, 0, G_2PI); c.fill(); c.fillText(y, xb + 10, Y(y, m) + 4); }
      caption(ctx, 'Z' + n, xa - 12, 16); caption(ctx, 'Z' + m, xb - 12, 16);
      info(ctx, ok ? ['φ(x) = ' + k + 'x mod ' + m + ' is a homomorphism.  ker φ = {' + ker.join(', ') + '} (red),  |im φ| = ' + img.size,
        'First isomorphism theorem: Z' + n + ' / ker φ ≅ im φ, so ' + n + ' / ' + ker.length + ' = ' + img.size + '.']
        : ['φ(x) = ' + k + 'x mod ' + m + ' is NOT a well-defined homomorphism Z' + n + ' → Z' + m + ': it needs ' + m + ' to divide ' + k + '·' + n + ' = ' + k * n + '.']);
    }
  };

  tfDraw = (cv, built, view, vals, home, fg) => {
    const it = built.items[0];
    if (!it || !DRAW[it.t]) return draw0(cv, built, view, vals, home, fg);
    const s = gSetup(cv); if (!s) return;
    const {c, W, H} = s;
    const env = {x: 0, y: 0, z: 0, u: 0, v: 0, t: 0, p: {...vals}};
    const at = (i, t) => { env.t = t; return it.cs[i].f(env); };
    const zoom = (view.x1 - view.x0) / (home.x1 - home.x0), shift = (view.x0 + view.x1 - home.x0 - home.x1) / 2 / (home.x1 - home.x0);
    const range = (lo, hi) => { const m = (lo + hi) / 2 + shift * (hi - lo), r = (hi - lo) / 2 * zoom; return [m - r, m + r]; };
    const ctx = {c, W, H, view, home, fg, col: it.col, range};
    const q = TYPES[it.t].fn ? [] : it.cs.map((_, i) => at(i, 0));
    if (!q.every(Number.isFinite)) { c.fillStyle = fg; c.font = '14px sans-serif'; c.fillText('A number is undefined for these slider values.', 12, 24); return; }
    DRAW[it.t](ctx, q, vals, it.name, it, at);
  };

  // ---------- examples ----------
  const ex = (name, s, sliders, r) => {
    const p = {};
    Object.entries(sliders || {}).forEach(([n, [v, min, max]]) => { p[n] = {v, min, max}; });
    const e = {s, c: '#2d70b3'}; if (r) e.r = r;
    G_PRESETS.tf.push([name, {w: [-6, 6, -4, 4], p, e: [e]}]);
  };
  ex('Vector space: span of two vectors', 'span: 2, 1, -1, 1.5', {a: [1, -3, 3], b: [1, -3, 3]});
  ex('Vector space: dependent vectors (a line)', 'span: 2, 1, -1, -0.5');
  ex('Vector space: subspace plane in R³', 'span: 2, 0, 1, 0, 2, 1');
  ex('Vector space: three vectors in R³', 'span: 2, 0, 0, 0, 2, 0, k, k, h', {k: [1, -3, 3], h: [2, -3, 3]});
  ex('Basis and coordinates (change of basis)', 'basis: 2, 1, -1, 1, p, q', {p: [3, -5, 5], q: [3, -4, 4]});
  ex('Kernel and image: rank 1 (2×2)', 'kernel: 1, 2, 0.5, 1');
  ex('Kernel and image: your matrix', 'kernel: a, b, c, d', {a: [1, -3, 3], b: [1, -3, 3], c: [1, -3, 3], d: [1, -3, 3]});
  ex('Kernel and image: rank 2 (3×3)', 'kernel: 1, 0, 1, 0, 1, 1, 1, 1, 2');
  ex('Linear map in R³ (determinant = volume)', 'linear3: 1.5, 0.5, 0, 0, 1.5, 0, 0, 0.5, 2');
  ex('Matrix composition: AB ≠ BA', 'compose: 0, -1, 1, 0, 1, 1, 0, 1');
  ex('Singular value decomposition', 'svd: 2, 1, 0, 1');
  ex('Quadratic form and principal axes', 'quadform: a, b, c', {a: [2, -3, 3], b: [1, -3, 3], c: [2, -3, 3]});
  ex('Quotient space R²/W (cosets)', 'quotient: 2, 1, -1, 2');
  ex('Dual space: linear functional', 'dual: a, b', {a: [1, -3, 3], b: [1, -3, 3]});
  ex('Norms: p-norm unit balls', 'norm:');
  ex('Metric: Euclidean ball', 'metric: euclidean, a, b', {a: [1, -4, 4], b: [1, -3, 3]});
  ex('Metric: taxicab ball', 'metric: taxicab, a, b', {a: [1, -4, 4], b: [1, -3, 3]});
  ex('Metric: Chebyshev (max) ball', 'metric: chebyshev, a, b', {a: [1, -4, 4], b: [1, -3, 3]});
  ex('Metric: French railway ball', 'metric: railway, a, b', {a: [2, -4, 4], b: [1, -3, 3]});
  ex('Metric: discrete metric', 'metric: discrete, a, b', {a: [1, -4, 4], b: [1, -3, 3]});
  ex('Inner product: angle and projection', 'inner: 3, 1, a, b', {a: [1, -4, 4], b: [2.5, -3, 3]});
  ex('Inner product: weighted ⟨x, y⟩ = xᵀGy', 'inner: 2, 0, 0, 2, 1, 0.5, 2');
  ex('Gram–Schmidt in R²', 'gramschmidt: 3, 1, 1, 2');
  ex('Gram–Schmidt in R³', 'gramschmidt: 2, 0, 0, 1, 2, 0, 1, 1, 2');
  ex('Function space: sin and cos (orthogonal)', 'funcspace: sin(t); cos(t)');
  ex('Function space: 1 and t on [0, 1]', 'funcspace: 1; t', null, ['0', '1']);
  ex('Metrics on functions: d₁, d₂, d∞', 'funcdist: t; t^2');
  ex('Hilbert space: project exp onto polynomials', 'hilbert: exp(t)');
  ex('Hilbert space: step function (Legendre)', 'hilbert: sign(t)');
  ex('Group: cyclic group Z_n and subgroups', 'zn: n, g', {n: [12, 1, 60], g: [3, 0, 60]});
  ex('Group: dihedral symmetries', 'dihedral: n', {n: [4, 3, 12]});
  ex('Group: permutations and cycles', 'perm: 2, 3, 1, 5, 4');
  ex('Group: Cayley table of Z_n', 'cayley: add, n', {n: [6, 2, 24]});
  ex('Group: units mod n, U(n)', 'cayley: units, n', {n: [8, 2, 24]});
  ex('Ring and field: Z_n multiplication', 'ring: n', {n: [6, 2, 20]});
  ex('Homomorphism, kernel and image', 'hom: n, m, g', {n: [12, 1, 36], m: [4, 1, 36], g: [1, 0, 36]});
}

/* ==========================================================================
   16k. EDITING THE CHAPTER FIGURES (the LF figures that replace pictures)
   A signed-in editor clicks a figure on the
   normal page to show a three-dot button with "Edit figure". Changes are saved with the other edits under
   "_live" and are applied on top of the figure code, which stays unchanged.
   Only text and numbers are saved: no code.
   ========================================================================== */
const liveRecs = new Map();   // picture file name -> {orig: the figure as written in its script}
const liveData = () => (isObj(overrides._live) && isObj(overrides._live.figs)) ? overrides._live.figs : {};
const liveFigs = () => (typeof LF !== 'undefined' && LF && LF.fig) ? LF.fig : null;
const liveKey = img => String(img.dataset.gh || img.getAttribute('src') || '').split(/[?#]/)[0].split('/').pop();

const liveColours = new Map();   // figure -> colours seen while it was drawn
// Runs a figure's drawing code with the saved style applied to everything it paints on the canvas
function liveStyled(key, style, run) {
  const proto = CanvasRenderingContext2D.prototype, keep = {}, seen = liveColours.get(key) || new Set(), canvases = new Set();
  liveColours.set(key, seen);
  const patch = (prop, change) => {
    const own = keep[prop] = Object.getOwnPropertyDescriptor(proto, prop);
    Object.defineProperty(proto, prop, {...own, set(v) { canvases.add(this.canvas); change.call(this, v, own); }});
  };
  const colour = function (v, own) {
    own.set.call(this, v);
    const now = own.get.call(this);   // the browser writes it as #rrggbb or rgba(r, g, b, a)
    if (typeof now !== 'string') return;   // gradients and patterns stay as they are
    const m = now.match(/[\d.]+/g);
    const hex = now[0] === '#' ? now : '#' + m.slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('');
    seen.add(hex);
    const to = style.colors?.[hex];
    if (!to) return;
    const rgb = [1, 3, 5].map(i => parseInt(to.slice(i, i + 2), 16));
    own.set.call(this, now[0] === '#' ? to : `rgba(${rgb.join(',')},${m[3]})`);
  };
  patch('fillStyle', colour); patch('strokeStyle', colour);
  patch('lineWidth', function (v, own) { own.set.call(this, v * (style.line || 1)); });
  patch('font', function (v, own) { own.set.call(this, String(v).replace(/([\d.]+)px/, (_, n) => n * (style.font || 1) + 'px')); });
  try { return run(); }
  finally {
    for (const prop in keep) Object.defineProperty(proto, prop, keep[prop]);
    for (const c of canvases) {
      if (style.bg) c.style.background = style.bg;
      const card = style.width && c.closest('.live');
      if (card) { card.style.maxWidth = style.width + '%'; card.style.marginInline = 'auto'; c.style.maxWidth = '100%'; c.style.height = 'auto'; }
    }
  }
}

function liveBuild(orig, e, key) {
  const d = {...orig};
  if (typeof e.title === 'string') d.title = e.title;
  if (typeof e.note === 'string') d.note = e.note;
  d.params = (orig.params || []).map(q => ({...q, ...((e.params || {})[q.id] || {})}));
  if (e.anim === false) delete d.anim; else if (e.anim && orig.anim) d.anim = {...orig.anim, ...e.anim};
  const pairs = (e.replace || []).filter(r => r[0]);
  const rep = t => pairs.reduce((out, [x, y]) => out.split(x).join(y), String(t));
  if (orig.draw) d.draw = function (g, p) {
    const text = g.text, label = g.label;
    if (pairs.length) {   // swap words drawn in the picture and in the result line
      g.text = (t, ...r) => text.call(g, rep(t), ...r);
      g.label = (t, ...r) => label.call(g, rep(t), ...r);
    }
    try {
      const out = liveStyled(key, e.style || {}, () => orig.draw.call(this, g, p));
      return out === undefined || !pairs.length ? out : rep(out);
    } finally { if (pairs.length) { g.text = text; g.label = label; } }
  };
  return d;
}

// Makes LF.fig[key] return the edited figure. Works whether the figure script has loaded yet or not.
function liveTrap(key) {
  const F = liveFigs();
  if (!F || liveRecs.has(key)) return;
  const rec = {orig: F[key]};
  Object.defineProperty(F, key, {configurable: true, enumerable: true,
    set: v => { rec.orig = v; },
    get: () => {
      const e = liveData()[key];
      if (!rec.orig) return rec.orig;
      if (!e) return canEdit ? liveBuild(rec.orig, {}, key) : rec.orig;   // editors: note the colours used
      return e.removed ? undefined : liveBuild(rec.orig, e, key);
    }});
  liveRecs.set(key, rec);
}
const liveApply = () => Object.keys(liveData()).forEach(liveTrap);
// Visitors: hide the picture of a figure the editor removed
const liveHide = root => root.querySelectorAll('img').forEach(i => { if (liveData()[liveKey(i)]?.removed) i.style.display = 'none'; });

// Signed-in editors: click a figure to show a three-dot button in its corner.
// Labels are drawn by CSS, so they add no page text (highlight positions stay the same).
{
  const st = document.createElement('style');
  st.textContent = '.livedots,.liveitem,.livegone{border:1px solid rgba(120,130,150,.5);border-radius:8px;background:#fff;color:#1c2633;cursor:pointer;font:600 13px system-ui,sans-serif}' +
    '.livedots{position:absolute;top:6px;right:6px;z-index:5;width:32px;height:32px;min-height:0!important;padding:0!important;font-size:20px;line-height:1}.livedots::after{content:"\\22EE"}' +
    '.livemenu{position:absolute;top:42px;right:6px;z-index:6;display:flex;flex-direction:column;gap:2px;box-shadow:0 4px 14px rgba(0,0,0,.18);border-radius:8px;background:#fff}.liveitem{padding:8px 14px;white-space:nowrap;text-align:left}.liveitem[data-m=edit]::after{content:"\\270E  Edit figure"}.liveitem[data-m=up]::after{content:"\\2191  Move up"}.liveitem[data-m=down]::after{content:"\\2193  Move down"}' +
    '.livegone{display:block;margin:10px 0 4px auto;padding:6px 12px}.livegone::after{content:"\\22EE  Removed figure (click to restore)"}';
  document.head.appendChild(st);
}
const liveButton = (cls, label, fn) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = cls; b.title = label; b.setAttribute('aria-label', label); b.onclick = fn;
  return b;
};
// The editable figure holding the clicked element: an igraph, or a .live box that matches a known figure.
// Plain pictures and text get no button.
function liveCard(target, root) {
  const graph = target.closest('.igraph');
  if (graph) return {el: graph, graph: [...$('docBody').querySelectorAll('.igraph')].indexOf(graph)};
  const F = liveFigs(), live = target.closest('.live');
  if (!F || !live) return null;
  const flatten = t => String(t).replace(/\s+/g, '');
  const known = Object.keys(F).map(k => [k, flatten(F[k]?.title || '')]).filter(x => x[1]);
  // the title may sit just outside the box, but never look in a wrapper that holds another figure
  for (let el = live; el && el !== root && el.querySelectorAll('.live').length <= 1; el = el.parentElement) {
    const text = flatten(el.textContent), hits = known.filter(x => text.includes(x[1]));
    if (hits.length) return {el, key: hits.sort((a, b) => b[1].length - a[1].length)[0][0]};
  }
  console.warn('Figure editor: no figure title matches this box.', live);
  return null;
}
const liveClear = () => document.querySelectorAll('.livedots,.livemenu').forEach(n => n.remove());
document.addEventListener('click', ev => {
  if (ev.target.closest('.livedots,.livemenu,.dlg')) return;
  const root = app, hit = canEdit && !editing && $('docBody') && root.contains(ev.target) ? liveCard(ev.target, root) : null;
  if (hit && hit.el.querySelector(':scope > .livedots')) { hit.el.querySelector(':scope > .livemenu')?.remove(); return; }
  liveClear();
  if (!hit) return;
  if (getComputedStyle(hit.el).position === 'static') hit.el.style.position = 'relative';
  const isGraph = hit.graph !== undefined;
  const corner = n => { if (isGraph) { n.style.left = '6px'; n.style.right = 'auto'; } return n; };   // graphs keep zoom buttons on the right
  hit.el.appendChild(corner(liveButton('livedots', 'Figure options', () => {
    const open = hit.el.querySelector(':scope > .livemenu');
    if (open) { open.remove(); return; }
    const menu = document.createElement('div');
    menu.className = 'livemenu';
    const find = isGraph ? liveFindGraph(hit.graph) : liveFindImg(hit.key);
    for (const [m, label, fn] of [
      ['edit', 'Edit figure', () => { if (isGraph) liveEditGraph(hit.graph); else { liveTrap(hit.key); refresh(); liveDialog(hit.key, () => refresh()); } }],
      ['up', 'Move up', () => liveMove(find, -1)],
      ['down', 'Move down', () => liveMove(find, 1)]]) {
      const item = liveButton('liveitem', label, () => { liveClear(); fn(); });
      item.dataset.m = m;
      menu.appendChild(item);
    }
    hit.el.appendChild(corner(menu));
  })));
}, true);
// A removed figure has nothing to click, so editors get a restore button in its place
function liveButtons(root) {
  if (!root || !canEdit) return;
  for (const img of [...root.querySelectorAll('img')]) {
    const key = liveKey(img);
    if (!liveData()[key]?.removed) continue;
    liveTrap(key);
    img.before(liveButton('livegone', 'Restore removed figure', () => liveDialog(key, () => refresh())));
  }
}

async function liveSave(key, edit) {
  const figs = JSON.parse(JSON.stringify(liveData()));
  const put = all => { if (edit) all[key] = edit; else delete all[key]; return {id: '_live', figs: all, at: Date.now()}; };
  let val;
  if (backend === 'github') {
    await ghEdits(cur => { val = put((cur._live && cur._live.figs) || {}); cur._live = val; }, `Edit figure ${key} (by ${gh.login})`);
    fileEdits._live = val;
  } else {
    val = put(figs);
    await db.doc('edits/_live').set(val);
  }
  overrides._live = val;
}

// Styles of the figure editor panel (added once)
function liveStyle() {
  if (document.getElementById('livecss')) return;
  const st = document.createElement('style');
  st.id = 'livecss';
  st.textContent = `
.dlg.livepanel{background:transparent;pointer-events:none}
.livepanel>.lp{pointer-events:auto;position:fixed;display:flex;flex-direction:column;width:min(400px,94vw);max-width:none;max-height:min(600px,80vh);margin:0;padding:0;overflow:hidden;box-sizing:border-box;text-align:left;background:#fff;color:#1c2633;border:1px solid #d5dae3;border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.25);font:14px system-ui,sans-serif}
.lp *{box-sizing:border-box}.lp [hidden]{display:none}
.lp-top{flex:none;border-bottom:1px solid #e3e7ee}.lp-body{overflow:auto;padding:14px}
.lp-bar{display:flex;align-items:center;gap:8px;padding:10px 12px;cursor:move;touch-action:none;user-select:none}
.lp-name{flex:1}.lp-name b{display:block;font-size:15px}.lp-name small{color:#667085}
.lp .lp-btn{padding:7px 14px;border:1px solid #c5ccd8;border-radius:8px;background:#fff;color:#1c2633;font:600 13px system-ui,sans-serif;cursor:pointer}
.lp .lp-btn.pri{background:#1f4e8c;border-color:#1f4e8c;color:#fff}.lp .lp-btn.danger{color:#a11d2d;border-color:#dba3aa}
.lp .lp-btn:disabled{opacity:.45;cursor:default}
.lp-tabs{display:flex;overflow-x:auto;padding:0 8px}
.lp .lp-btn.lp-tab{border:0;border-bottom:2px solid transparent;border-radius:0;padding:8px 9px;color:#667085}
.lp .lp-btn.lp-tab[aria-selected=true]{color:#1f4e8c;border-bottom-color:#1f4e8c}
.lp-error:not(:empty){padding:8px 12px;background:#fdecee;color:#8a1624}
.lp-field{display:block;margin:0 0 10px;font-size:12px;font-weight:600}
.lp .lp-field input,.lp .lp-field textarea{display:block;width:100%;margin:4px 0 0;padding:8px;border:1px solid #c5ccd8;border-radius:8px;background:#fff;color:#111;font:14px system-ui,sans-serif}
.lp .lp-field :disabled{opacity:.5}
.lp-grid{display:grid;grid-template-columns:1fr 1fr;column-gap:10px}.lp-grid .wide{grid-column:1/-1}
.lp-card{border:1px solid #e3e7ee;border-radius:10px;margin-bottom:8px;padding:0 10px}.lp-card summary{padding:10px 0;font-weight:600;cursor:pointer}
.lp-check{display:flex;gap:8px;align-items:center;margin-bottom:12px}
.lp-pair{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end}.lp .lp-x{margin-bottom:10px}
.lp-hint{margin:0 0 12px;color:#667085;font-size:13px}
@media(max-width:600px){.livepanel>.lp{left:0!important;top:auto!important;bottom:0;width:100%;max-height:70vh;border-radius:14px 14px 0 0}}`;
  document.head.appendChild(st);
}

// Lets the panel be moved by its header with a mouse or a finger
function liveDraggable(box, bar) {
  const place = (x, y) => {
    box.style.left = Math.max(0, Math.min(x, innerWidth - box.offsetWidth)) + 'px';
    box.style.top = Math.max(0, Math.min(y, innerHeight - box.offsetHeight)) + 'px';
  };
  place(innerWidth - box.offsetWidth - 12, 80);
  let from = null;
  bar.onpointerdown = e => { if (e.target.closest('button')) return; const r = box.getBoundingClientRect(); from = [e.clientX - r.left, e.clientY - r.top]; bar.setPointerCapture(e.pointerId); e.preventDefault(); };
  bar.onpointermove = e => { if (from) place(e.clientX - from[0], e.clientY - from[1]); };
  bar.onpointerup = bar.onpointercancel = () => { from = null; };
}

// How to find a figure in the page HTML: a picture by its file name, a graph by its position among the graphs
const liveFindImg = key => root => [...root.querySelectorAll('img')].find(i => liveKey(i) === key);
const liveFindGraph = n => root => root.querySelectorAll('.igraph')[n];

// Moves a figure one block up (-1) or down (1) in the page HTML. Returns false at the start or end.
function liveShift(root, node, dir) {
  const real = n => n && ((n.nodeType === 1 && (n.textContent.trim() || n.matches('img,.igraph,table,hr,video,math') || n.querySelector('img,.igraph,table,hr,video,math'))) || (n.nodeType === 3 && n.textContent.trim()));
  const beside = (n, d) => { do n = d < 0 ? n.previousSibling : n.nextSibling; while (n && !real(n)); return n; };
  // wrappers that hold only this figure (and its caption) move with it
  while (node.parentNode !== root && (node.parentNode.tagName === 'FIGURE' || [...node.parentNode.childNodes].filter(real).length === 1)) node = node.parentNode;
  const parent = node.parentNode, next = beside(node, dir);
  if (parent !== root && (parent.tagName === 'P' || !next)) dir < 0 ? parent.before(node) : parent.after(node);   // leave the paragraph or box
  else if (next) dir < 0 ? next.before(node) : next.after(node);
  else return false;
  if (parent !== root && ![...parent.childNodes].some(real)) parent.remove();
  return true;
}

// Changes the page itself and saves it like a page edit. change(root) returns false if there is nothing to do.
async function livePage(change, note, done, nothing) {
  if (!backend) { toast('Sign in as an editor to save changes.'); return false; }
  const id = curId(), item = findItem(id);
  if (!item) return false;
  const isCourse = /^c\d+$/.test(id);
  const title = sanitize(isCourse ? chTitle(item) : secTitle(item));
  const shown = ovHtml(id, isCourse ? item.intro : item.html);
  if (title === null || sanitize(shown) === null) { toast('The editor is still loading, try again in a moment.'); return false; }
  let val = null;
  const make = latest => {
    const tpl = document.createElement('template');
    tpl.innerHTML = latest;
    if (!change(tpl.content)) return null;
    return {id, html: sanitize(fixGh(tpl.innerHTML)), title, at: Date.now()};
  };
  if (!make(shown)) { toast(nothing); return false; }
  try {
    if (backend === 'github') {
      await ghEdits(cur => { val = make(cur[id]?.html ?? shown); if (val) { val.by = gh.login; cur[id] = val; } }, `${note} on ${id} (by ${gh.login})`);
      if (val) fileEdits[id] = val;
    } else { val = make(shown); await db.doc('edits/' + id).set(val); }
    if (!val) return false;
    overrides[id] = val; plain = null; refresh();
    toast(done, 4000);
    return true;
  } catch (err) { toast('Could not save: ' + (err.message || err), 5000); return false; }
}

async function liveMove(find, dir) {
  const ok = await livePage(root => { const n = find(root); return !!n && liveShift(root, n, dir); }, 'Move figure',
    'Figure moved. Visitors see it after the site refreshes.', dir < 0 ? 'The figure is already at the top.' : 'The figure is already at the bottom.');
  if (!ok) return;
  const el = find($('docBody'));   // keep the moved figure on screen
  (el?.tagName === 'IMG' ? el.nextElementSibling : el)?.scrollIntoView({block: 'center'});
}

// Graphs made with the graph button: edit them with the same editor, without opening "Edit this page"
async function liveEditGraph(n) {
  const el = liveFindGraph(n)($('docBody'));
  let g = null; try { g = JSON.parse(el.getAttribute('data-graph') || ''); } catch (e) {}
  const id = curId(), out = await graphDialog(isObj(g) ? g : null);
  if (!out || curId() !== id) return;
  await livePage(root => {
    const t = liveFindGraph(n)(root);
    if (!t) return false;
    if (out.remove) t.remove(); else t.setAttribute('data-graph', JSON.stringify(out.data));
    return true;
  }, out.remove ? 'Remove figure' : 'Edit figure', out.remove ? 'Figure removed.' : 'Figure saved.', 'This figure is no longer on the page.');
}

function liveDialog(key, onDone) {
  const orig = liveRecs.get(key)?.orig;
  if (!orig) { toast('This figure has not loaded yet. Reload the page and try again.', 5000); return; }
  const saved = JSON.parse(JSON.stringify(liveData()[key] || {}));
  document.querySelectorAll('.livepanel').forEach(n => { n.undo?.(); n.remove(); });
  liveStyle();
  const d = modal('<div class="lp" role="dialog" aria-label="Edit figure"></div>');
  d.classList.add('livepanel');
  const box = d.firstChild;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const btn = (text, cls, fn) => { const b = el('button', 'lp-btn ' + cls, text); b.type = 'button'; b.onclick = fn; return b; };

  // Header: title, status, Cancel and Save stay at the top while the body scrolls
  const top = el('div', 'lp-top'), bar = el('div', 'lp-bar'), name = el('div', 'lp-name'), status = el('small', '', 'No changes');
  name.append(el('b', '', 'Edit figure'), status);
  const cancel = btn('Cancel', '', () => close()), save = btn('Save', 'pri', () => submit());
  bar.append(name, cancel, save);
  const tabs = el('div', 'lp-tabs'), error = el('div', 'lp-error'), body = el('div', 'lp-body');
  tabs.setAttribute('role', 'tablist'); error.setAttribute('role', 'alert');
  top.append(bar, tabs, error); box.append(top, body);

  const tab = label => {
    const page = el('section');
    const t = btn(label, 'lp-tab', () => {
      [...body.children].forEach(p => p.hidden = p !== page);
      [...tabs.children].forEach(b => b.setAttribute('aria-selected', b === t));
      body.scrollTop = 0;
    });
    t.setAttribute('role', 'tab'); tabs.appendChild(t); body.appendChild(page);
    return page;
  };
  const field = (parent, label, value, type) => {
    const wrap = el('label', 'lp-field', label), n = el(type === 'area' ? 'textarea' : 'input');
    if (type === 'area') n.rows = 4; else n.type = type || 'text';
    if (type === 'number') n.step = 'any';
    n.value = value ?? ''; wrap.appendChild(n); parent.appendChild(wrap); return n;
  };
  const check = (parent, label, on) => {
    const wrap = el('label', 'lp-check'), n = el('input');
    n.type = 'checkbox'; n.checked = on; wrap.append(n, label); parent.appendChild(wrap); return n;
  };
  const readers = [];   // each one copies a field into the draft
  const bind = (path, k, input, was, asNumber) => readers.push(draft => {
    const obj = path(draft);
    const v = asNumber ? (input.value === '' ? was : +input.value) : input.value;
    if (v === (asNumber ? was : was ?? '')) delete obj[k]; else obj[k] = v;
  });
  const ranges = [];    // number groups to validate

  // Text
  const text = tab('Text');
  bind(x => x, 'title', field(text, 'Title', saved.title ?? orig.title), orig.title);
  bind(x => x, 'note', field(text, 'Description', saved.note ?? orig.note, 'area'), orig.note);

  // Controls: one collapsible card per slider or menu
  if (orig.params?.length) {
    const page = tab('Controls');
    orig.params.forEach((q, index) => {
      const cur = {...q, ...(saved.params || {})[q.id]};
      const card = el('details', 'lp-card'), sum = el('summary', '', cur.label || q.id), grid = el('div', 'lp-grid');
      card.open = index === 0; card.append(sum, grid); page.appendChild(card);
      const at = x => ((x.params ||= {})[q.id] ||= {});
      const label = field(grid, 'Label', cur.label); label.parentNode.classList.add('wide');
      label.oninput = () => sum.textContent = label.value || q.id;
      bind(at, 'label', label, q.label);
      if (q.type === 'select') {
        const inputs = cur.options.map((o, i) => field(grid, 'Choice ' + (i + 1), o[1]));
        readers.push(draft => {
          const opts = q.options.map((o, i) => [o[0], inputs[i].value]);
          if (opts.every((o, i) => o[1] === q.options[i][1])) delete at(draft).options; else at(draft).options = opts;
        });
      } else {
        const n = {};
        for (const [k, t] of [['min', 'Minimum'], ['max', 'Maximum'], ['step', 'Step'], ['val', 'Starting value']]) {
          n[k] = field(grid, t, cur[k], 'number'); bind(at, k, n[k], q[k], true);
        }
        ranges.push({name: () => label.value || q.id, card, page, n, q});
      }
    });
  }

  // Animation
  if (orig.anim) {
    const page = tab('Animation');
    const on = check(page, 'Show the Play button', saved.anim !== false);
    const grid = el('div', 'lp-grid'); page.appendChild(grid);
    const cur = {...orig.anim, ...(saved.anim || {})}, inputs = [];
    for (const [k, t] of [['from', 'From'], ['to', 'To'], ['dur', 'Duration (ms)']]) {
      const input = field(grid, t, cur[k], 'number'); inputs.push(input);
      bind(x => (x.anim ||= {}), k, input, orig.anim[k], true);
    }
    const sync = () => inputs.forEach(i => i.disabled = !on.checked);
    on.addEventListener('change', sync); sync();
    readers.push(draft => { if (!on.checked) draft.anim = false; });
  }

  // Style: size, thickness and every colour the figure draws with
  const look = tab('Style');
  const style = JSON.parse(JSON.stringify(saved.style || {}));
  const setStyle = (k, v, normal) => { if (v === normal) delete style[k]; else style[k] = v; };
  const slider = (label, k, min, max, step, normal) => {
    const n = field(look, label, style[k] ?? normal, 'range'), out = el('span');
    Object.assign(n, {min, max, step}); n.value = style[k] ?? normal;
    const show = () => out.textContent = ' ' + n.value + (k === 'width' ? '%' : '×');
    n.before(out); show();
    n.oninput = () => { setStyle(k, +n.value, normal); show(); };
  };
  slider('Figure width', 'width', 30, 100, 5, 100);
  slider('Line thickness', 'line', 0.5, 3, 0.25, 1);
  slider('Text size', 'font', 0.7, 2, 0.1, 1);
  const picker = (parent, label, value, pick) => {
    const n = field(parent, label, value, 'color'); n.oninput = () => pick(n.value); return n;
  };
  picker(look, 'Background', style.bg || '#ffffff', v => style.bg = v);
  look.appendChild(el('p', 'lp-hint', 'Colours used in this figure. Pick a new one to replace it.'));
  const swatches = el('div', 'lp-grid'); look.appendChild(swatches);
  const showColours = () => {
    const all = new Set([...(liveColours.get(key) || []), ...Object.keys(style.colors || {})]);
    swatches.textContent = all.size ? '' : 'No colours found yet. Move a slider on the figure, then open this tab again.';
    for (const from of all) picker(swatches, from, style.colors?.[from] || from, v => {
      const map = style.colors ||= {};
      if (v === from) delete map[from]; else map[from] = v;
      if (!Object.keys(map).length) delete style.colors;
    });
  };
  tabs.lastChild.addEventListener('click', showColours);
  look.appendChild(btn('Reset style', '', () => {
    Object.keys(style).forEach(k => delete style[k]);
    look.querySelectorAll('input[type=range]').forEach((n, i) => { n.value = [100, 1, 1][i]; n.previousSibling.textContent = ''; });
    showColours(); update(); preview();
  }));

  // Word replacements
  const words = tab('Words');
  words.appendChild(el('p', 'lp-hint', 'Change words drawn inside the picture and in the result line.'));
  const rows = el('div'), pairs = [];
  const addPair = (a = '', b = '') => {
    const r = el('div', 'lp-pair'), pair = [field(r, 'Find', a), field(r, 'Replace with', b)];
    const x = btn('×', 'lp-x', () => { pairs.splice(pairs.indexOf(pair), 1); r.remove(); update(); });
    x.setAttribute('aria-label', 'Delete replacement');
    r.appendChild(x); pairs.push(pair); rows.appendChild(r);
  };
  (saved.replace || []).forEach(r => addPair(r[0], r[1]));
  words.append(rows, btn('+ Add replacement', '', () => { addPair(); pairs.at(-1)[0].focus(); }));

  // Advanced: the actions that remove or reset
  const more = tab('Advanced');
  const gone = check(more, 'Remove this figure from the website', !!saved.removed);
  more.appendChild(el('p', 'lp-hint', 'You can restore a removed figure later. This takes effect when you save.'));
  const reset = btn('Restore original', 'danger', async () => {
    if (await confirmYes('Restore this figure to its original form? Type YES to confirm.')) commit(null);
  });
  reset.disabled = !Object.keys(saved).length;
  more.appendChild(reset);

  // Builds the edit from the form without touching the saved one
  const collect = () => {
    const e = JSON.parse(JSON.stringify(saved));
    if (e.anim === false) delete e.anim;
    if (Object.keys(style).length) e.style = JSON.parse(JSON.stringify(style)); else delete e.style;
    readers.forEach(r => r(e));
    for (const id of Object.keys(e.params || {})) if (!Object.keys(e.params[id]).length) delete e.params[id];
    for (const k of ['params', 'anim']) if (e[k] && !Object.keys(e[k]).length) delete e[k];
    e.replace = pairs.map(([a, b]) => [a.value, b.value]).filter(r => r[0]);
    if (!e.replace.length) delete e.replace;
    if (gone.checked) e.removed = true; else delete e.removed;
    return e;
  };
  const problem = () => {
    for (const r of ranges) {
      const v = k => r.n[k].value === '' ? r.q[k] : +r.n[k].value;
      const msg = v('min') >= v('max') ? 'Minimum must be less than Maximum.' : v('step') <= 0 ? 'Step must be more than 0.' : v('val') < v('min') || v('val') > v('max') ? 'Starting value must be between Minimum and Maximum.' : '';
      if (msg) return {...r, msg: r.name() + ': ' + msg};
    }
  };

  const first = JSON.stringify(collect());
  let dirty = false, busy = false, armed = false;
  function update() {
    dirty = JSON.stringify(collect()) !== first; armed = false;
    const bad = problem();
    error.textContent = bad ? bad.msg : '';
    status.textContent = dirty ? 'Unsaved changes' : 'No changes';
    cancel.textContent = 'Cancel';
    save.disabled = busy || !dirty || !!bad;
  }
  const before = overrides._live;
  let timer;
  function preview() {   // shows the unsaved changes on the page, for this editor only
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (busy || problem()) return;
      overrides._live = {...before, figs: {...(before?.figs || {}), [key]: collect()}};
      refresh();
    }, 300);
  }
  d.undo = () => { clearTimeout(timer); if (overrides._live !== before) { overrides._live = before; refresh(); } };
  function close() {   // a second press is needed to throw away changes
    if (busy) return;
    if (dirty && !armed) { armed = true; cancel.textContent = 'Discard?'; return; }
    d.undo(); d.remove();
  }
  async function commit(edit) {
    if (!backend) { toast('Sign in as an editor to save changes.'); return; }
    clearTimeout(timer);
    busy = true; save.disabled = true; save.textContent = 'Saving…';
    try { await liveSave(key, edit); d.remove(); onDone(); toast('Figure saved.', 3000); }
    catch (err) { busy = false; save.textContent = 'Save'; update(); toast('Could not save: ' + (err.message || err), 5000); }
  }
  function submit() {
    if (busy || !dirty || problem()) return;
    const e = collect();
    commit(Object.keys(e).length ? e : null);
  }

  box.addEventListener('input', update);
  box.addEventListener('change', () => { update(); preview(); });
  box.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') close();
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') { ev.preventDefault(); submit(); }
  });
  tabs.firstChild.click();
  update();
  liveDraggable(box, bar);
  text.querySelector('input').focus();
}

/* ==========================================================================
   16l. PIECEWISE EXTRAS
   !=  ≠  <>   and   or   else / otherwise   open circles at excluded points
   ========================================================================== */
{
  G_CMP['!='] = (a, b) => Math.abs(a - b) >= 1e-9;
  const KW = new Set(['and', 'or', 'else', 'otherwise']);
  const norm = s => String(s).replace(/≠|<>/g, '!=').replace(/∑/g, 'sum').replace(/∏/g, 'prod').replace(/∫/g, 'int');
  const CALC = new Set(['sum', 'prod', 'int', 'diff']);
  const recip = f => x => f(1 / x);
  Object.assign(G_REAL.fn, {asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh, asec: recip(Math.acos), acsc: recip(Math.asin),
    acot: x => Math.PI / 2 - Math.atan(x), sech: x => 1 / Math.cosh(x), csch: x => 1 / Math.sinh(x), coth: x => 1 / Math.tanh(x),
    logb: (x, b) => Math.log(x) / Math.log(b)});
  // 5-point Gauss rule on 24 equal pieces
  const GX = [-0.906179845938664, -0.538469310105683, 0, 0.538469310105683, 0.906179845938664];
  const GW = [0.236926885056189, 0.478628670499366, 0.568888888888889, 0.478628670499366, 0.236926885056189];

  const peel0 = gPeel, rel0 = gRel, complex0 = gCompile;
  gPeel = s => peel0(norm(s || ''));
  // a top-level != outside all brackets, e.g.  y != x
  gRel = s => {
    for (let i = 0, d = 0; i < s.length; i++) {
      if ('({'.includes(s[i])) d++;
      else if (')}'.includes(s[i])) d--;
      else if (!d && '<>=≤≥!'.includes(s[i]))
        return s.startsWith('!=', i) ? {op: '!=', l: s.slice(0, i).trim(), r: s.slice(i + 2).trim()} : rel0(s);
    }
    return null;
  };

  // real-number parser (same as before, plus the new words and symbols)
  function realCompile(src, alg) {
    const s = norm(src).trim().replace(/−/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/≤/g, '<=').replace(/≥/g, '>=');
    if (!s) throw new Error('empty');
    const toks = [], re = /\s*(?:(\d+\.?\d*|\.\d+)|([A-Za-z]+)|(!=|.))/y;
    let m;
    while (re.lastIndex < s.length && (m = re.exec(s))) {
      if (m[1] !== undefined) toks.push({n: parseFloat(m[1])});
      else if (m[2]) {
        const lo = m[2].toLowerCase();
        if (KW.has(lo)) toks.push({op: lo});
        else if (CALC.has(lo) || G_OWN(alg.fn, lo) || G_OWN(alg.cst, lo)) toks.push({id: lo});
        else for (const ch of m[2]) toks.push({id: ch});
      } else if (m[3] === '!=' || /[-+*\/^(),{}:<>=|!]/.test(m[3])) toks.push({op: m[3]});
      else throw new Error('unknown symbol “' + m[3] + '”');
    }
    let i = 0; const vars = new Set(), used = new Set(), holes = [];
    const isOp = c => toks[i] && toks[i].op === c;
    const need = c => { if (!isOp(c)) throw new Error('missing ' + c); i++; };
    const expr = () => {
      let a = term();
      while (isOp('+') || isOp('-')) { const o = toks[i++].op, r = term(), l = a; a = o === '+' ? v => alg.add(l(v), r(v)) : v => alg.sub(l(v), r(v)); }
      return a;
    };
    const term = () => {
      let a = unary();
      for (;;) {
        const t = toks[i]; if (!t) break;
        if (t.op === '*' || t.op === '/') { i++; const r = unary(), l = a; a = t.op === '*' ? v => alg.mul(l(v), r(v)) : v => alg.div(l(v), r(v)); }
        else if (t.n !== undefined || t.id || t.op === '(') { const r = unary(), l = a; a = v => alg.mul(l(v), r(v)); }
        else break;
      }
      return a;
    };
    const unary = () => {
      if (isOp('-')) { i++; const a = unary(); return v => alg.neg(a(v)); }
      if (isOp('+')) { i++; return unary(); }
      let l = primary();
      while (isOp('!')) { i++; const a = l; l = v => alg.fn.factorial(a(v)); }
      if (isOp('^')) { i++; const e = unary(); return v => alg.pow(l(v), e(v)); }
      return l;
    };
    // one comparison chain such as 0 <= x < 3, or a plain value
    const compare = () => {
      let a = expr(); const tests = [];
      while (['<', '>', '=', '!='].some(isOp)) {
        let o = toks[i++].op; if (o !== '=' && o !== '!=' && isOp('=')) { i++; o += '='; }
        const l = a, r = expr(), cmp = G_CMP[o]; tests.push(v => cmp(l(v), r(v))); a = r;
        if (o === '!=') holes.push([l, r]);
      }
      return {a, test: tests.length ? v => tests.every(t => t(v)) : null};
    };
    // "and" binds more tightly than "or"
    const join = (word, next, combine) => () => {
      let c = next();
      while (isOp(word)) {
        i++; const d = next(), p = c.test, q = d.test;
        if (!p || !q) throw new Error('“' + word + '” needs a condition on both sides');
        c = {a: d.a, test: combine(p, q)};
      }
      return c;
    };
    const both = join('and', compare, (p, q) => v => p(v) && q(v));
    const cond = join('or', both, (p, q) => v => p(v) || q(v));
    const piecewise = () => {
      const parts = [];
      do {
        if (isOp('else') || isOp('otherwise')) { i++; if (isOp(':')) i++; parts.push([null, expr()]); continue; }
        const c = cond();
        if (!c.test) { parts.push([null, c.a]); continue; }
        let val = () => 1; if (isOp(':')) { i++; val = expr(); }
        parts.push([c.test, val]);
      } while (isOp(',') && ++i);
      need('}');
      return v => {
        for (let k = 0; k < parts.length; k++) if (!parts[k][0] || parts[k][0](v)) { const r = parts[k][1](v); v.br = k; return r; }
        v.br = -1; return NaN;
      };
    };
    const bound = [];   // the letters belonging to a surrounding sum, product or integral
    const slot = n => bound.includes(n) ? '$' + n : n;
    // the tokens of each argument of the call that starts here
    const argsAhead = () => {
      const out = [[]];
      for (let j = i, d = 0; j < toks.length; j++) {
        const o = toks[j].op;
        if (o === '(' || o === '{') d++;
        else if (o === ')' || o === '}') { if (!d--) break; }
        else if (o === ',' && !d) { out.push([]); continue; }
        out[out.length - 1].push(toks[j]);
      }
      return out;
    };
    const letter = a => {
      const n = a && a.length === 1 && a[0].id;
      if (!n || G_OWN(alg.fn, n) || G_OWN(alg.cst, n) || CALC.has(n)) throw new Error('give a single letter, such as n or t');
      return n;
    };
    const calculus = name => {
      need('(');
      const args = argsAhead();
      if (name === 'diff') {   // diff(f), diff(f, 2), diff(f, t), diff(f, t, 2)
        const f = expr(); let n = 'x', order = 1;
        if (isOp(',')) {
          i++;
          if (toks[i] && toks[i].id) { n = letter(args[1]); i++; if (isOp(',')) { i++; order = toks[i] && toks[i].n; i++; } }
          else { order = toks[i] && toks[i].n; i++; }
        }
        need(')');
        if (![1, 2, 3, 4].includes(order)) throw new Error('diff: the order must be 1, 2, 3 or 4');
        if (!bound.includes(n)) { if (!alg.res.has(n)) throw new Error('diff: use x, y, t, u or v'); used.add(n); }
        const key = slot(n), h = [0, 1e-5, 1e-4, 1e-3, 4e-3][order];
        const d = (v, k) => {
          if (!k) return f(v);
          const x = v[key];
          v[key] = x + h; const a = d(v, k - 1);
          v[key] = x - h; const b = d(v, k - 1);
          v[key] = x;
          return (a - b) / (2 * h);
        };
        return v => d(v, order);
      }
      if (args.length !== 4) throw new Error(name + ': write ' + name + '(formula, letter, from, to)');
      const n = letter(args[1]);
      bound.push(n); const f = expr(); bound.pop();
      need(','); i++; need(',');
      const lo = expr(); need(','); const hi = expr(); need(')');
      const key = '$' + n;
      const run = body => v => {
        const a = lo(v), b = hi(v), old = v[key];
        const r = Number.isFinite(a) && Number.isFinite(b) ? body(v, a, b) : NaN;
        v[key] = old;
        return r;
      };
      if (name === 'int') return run((v, a, b) => {
        const half = (b - a) / 48; let q = 0;
        for (let p = 0; p < 24; p++) for (let k = 0; k < 5; k++) { v[key] = a + half * (2 * p + 1 + GX[k]); q += GW[k] * f(v); }
        return q * half;
      });
      return run((v, a, b) => {
        a = Math.ceil(a - 1e-9); b = Math.floor(b + 1e-9);
        if (b - a > 2000) return NaN;
        let q = name === 'sum' ? 0 : 1;
        for (let k = a; k <= b; k++) { v[key] = k; q = name === 'sum' ? q + f(v) : q * f(v); }
        return q;
      });
    };
    const primary = () => {
      const t = toks[i++]; if (!t) throw new Error('the formula ends too early');
      if (t.n !== undefined) { const n = alg.num(t.n); return () => n; }
      if (t.op === '(') { const a = expr(); need(')'); return a; }
      if (t.op === '|') { const a = expr(); need('|'); return v => alg.fn.abs(a(v)); }
      if (t.op === '{') return piecewise();
      if (t.id) {
        if (bound.includes(t.id)) { const key = '$' + t.id; return v => v[key]; }
        if (CALC.has(t.id)) return calculus(t.id);
        if (G_OWN(alg.fn, t.id)) {
          const f = alg.fn[t.id], args = [];
          if (isOp('(')) {
            i++;
            if (!isOp(')')) { do { args.push(expr()); } while (isOp(',') && ++i); }
            need(')');
          } else args.push(unary());
          return v => f(...args.map(a => a(v)));
        }
        if (G_OWN(alg.cst, t.id)) { const k = alg.cst[t.id]; return () => k; }
        if (alg.res.has(t.id)) { used.add(t.id); return alg.get(t.id); }
        vars.add(t.id); return alg.par(t.id);
      }
      throw new Error('unexpected “' + t.op + '”');
    };
    const f = expr();
    if (i < toks.length) throw new Error('unexpected “' + (toks[i].op || toks[i].id || toks[i].n) + '”');
    return {f, vars, used, holes};
  }

  // formulas without the new syntax still go to the original parser, unchanged
  gCompile = (src, alg = G_REAL) =>
    alg === G_REAL && /!|≠|<>|∑|∏|∫|\b(and|or|else|otherwise)\b|(sum|prod|int|diff)\s*\(/i.test(String(src)) ? realCompile(src, alg) : complex0(src, alg);

  // roots of g in [x0, x1], by Newton's method from many starting points
  const roots = (g, x0, x1) => {
    const out = [], h = 1e-6;
    for (let n = 0; n <= 40; n++) {
      let x = x0 + (x1 - x0) * n / 40;
      for (let k = 0; k < 50; k++) {
        const y = g(x), d = (g(x + h) - g(x - h)) / (2 * h);
        if (!y || !d || !Number.isFinite(y / d)) break;
        x -= y / d;
      }
      x = +x.toFixed(7);
      if (x >= x0 && x <= x1 && Math.abs(g(x)) < 1e-9 && !out.some(r => Math.abs(r - x) < 1e-3)) out.push(x);
    }
    return out;
  };

  // open circles for y = f(x) at the excluded points
  const draw0 = gDraw2;
  gDraw2 = (cv, built, view, vals, fg) => {
    draw0(cv, built, view, vals, fg);
    const c = cv.getContext('2d'), W = cv.clientWidth, H = cv.clientHeight;
    const X = x => (x - view.x0) * W / (view.x1 - view.x0), Y = y => H - (y - view.y0) * H / (view.y1 - view.y0);
    const env = {x: 0, y: 0, z: 0, u: 0, v: 0, t: 0, p: vals};
    built.items.forEach(it => {
      if (it.k !== 'f') return;
      const at = x => {
        env.x = x; const y = it.cs[0].f(env); env.y = y;
        return {y, ok: Number.isFinite(y) && Math.abs(y) < 1e9 && gPass(it, env)};
      };
      [it.cs[0], ...it.w].forEach(cf => (cf.holes || []).forEach(([l, r]) => {
        roots(x => { env.x = x; return l(env) - r(env); }, view.x0, view.x1).forEach(a => {
          const here = at(a), d = 1e-4;
          const mark = (y, fill) => { c.beginPath(); c.arc(X(a), Y(y), 4.5, 0, G_2PI); c.fillStyle = fill; c.strokeStyle = it.col; c.lineWidth = 2.4; c.fill(); c.stroke(); };
          let gap = false;
          [-d, d].forEach(s => {
            const p = at(a + s), q = at(a + 2 * s); if (!p.ok || !q.ok) return;
            const lim = 2 * p.y - q.y;   // the value the curve approaches
            if (!(here.ok && Math.abs(here.y - lim) < 1e-3)) { mark(lim, '#fff'); gap = true; }
          });
          if (gap && here.ok) mark(here.y, it.col);
        });
      }));
    });
  };

  const add = (name, s, w) => G_PRESETS['2d'].push([name, {w, e: [{s}]}]);
  add('Piecewise: hole at x = 1 (≠)', 'y={x!=1: x^2}', [-4, 4, -1, 8]);
  add('Piecewise: moved point', 'y={x!=2: x+1, else: 5}', [-2, 6, -1, 8]);
  add('Sum: Fourier square wave (slider N)', 'y=4/pi*sum(sin((2k-1)x)/(2k-1), k, 1, 10)', [-7, 7, -2, 2]);
  add('Sum: Taylor series of sin x', 'y=sum((-1)^n x^(2n+1)/(2n+1)!, n, 0, 4)', [-8, 8, -3, 3]);
  add('Product: sine product', 'y=x*prod(1-x^2/(n^2 pi^2), n, 1, 40)', [-7, 7, -3, 3]);
  add('Derivative of x^x', 'y=diff(x^x) {x>0}', [-1, 3, -2, 8]);
  add('Integral: sine integral Si(x)', 'y=int(sin(t)/t, t, 0, x)', [-20, 20, -2.5, 2.5]);
  add('Piecewise: or / and', 'y={x<-1 or x>1: 1, x>=-1 and x<=1: x^2}', [-4, 4, -1, 3]);
}

/* ==========================================================================
   16m. FORMULA SUGGESTIONS
   While typing in a figure's formula box: ↑ ↓ choose, Tab or Enter insert,
   Esc closes. Inside a function's brackets its structure is shown.
   Parts in [square brackets] below are selected, ready to be typed over.
   ========================================================================== */
{
  // [kinds, template, description]
  const list = [];
  const add = (kinds, desc, ...templates) => templates.forEach(t => list.push({kinds: kinds.split(' '), t, desc}));
  add('2d 3d', 'summation', 'sum([x^n/n!], n, 0, 5)');
  add('2d 3d', 'product', 'prod([1-x^2/n^2], n, 1, 10)');
  add('2d 3d', 'integral', 'int([sin(t)/t], t, 0, x)');
  add('2d 3d', 'derivative', 'diff([x^3])');
  add('2d 3d', 'second derivative', 'diff([sin(x)], 2)');
  add('2d', 'piecewise function', 'y={[x<0]: -x, else: x^2}');
  for (const f of ['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'sinh', 'cosh', 'tanh', 'exp', 'sqrt']) add('2d 3d cx', 'function', f + '([x])');
  for (const f of ['asin', 'acos', 'atan', 'asec', 'acsc', 'acot', 'asinh', 'acosh', 'atanh', 'sech', 'csch', 'coth', 'ln', 'log', 'cbrt', 'abs', 'floor', 'ceil', 'round', 'sign', 'lgamma', 'digamma', 'erfc', 'airy', 'lambertw', 'heaviside']) add('2d 3d', 'function', f + '([x])');
  for (const f of ['gamma', 'zeta', 'erf', 'sinc', 'factorial']) add('2d 3d cx', 'special function', f + '([x])');
  add('2d 3d', 'logarithm to a base', 'logb([x], 2)');
  add('2d 3d', 'beta function', 'beta([x], 2)');
  add('2d 3d', 'Bessel function', 'besselj([0], x)', 'besseli([0], x)');
  add('2d 3d', 'Legendre polynomial', 'legendre([3], x)');
  add('2d 3d', 'remainder, smaller, larger', 'mod([x], 2)', 'min([x], 1)', 'max([x], 1)');
  add('cx', 'complex function', 'log([z])', 'conj([z])', 'abs([z])', 'arg([z])', 're([z])', 'im([z])');
  add('2d', 'vector field', 'field: [-y], x');
  add('2d', 'contour plot', 'contour: [x^2-y^2]');
  add('2d', 'gradient', 'grad: [x^2+y^2]');
  add('2d', 'values at a point', 'probe: [1], 1');
  add('2d', 'line integral along a curve', 'line: [cos(t)], sin(t)');
  add('2d', 'particle path', 'path: [-y], x, 1, 0, 6');
  add('3d', 'vector field', 'field: [-y], x, 1');
  add('3d', 'scalar function', 'scalar: [x^2+y^2+z^2]');
  add('3d', 'surface integral', 'surf: [sin(u)*cos(v)], sin(u)*sin(v), cos(u)');
  add('tf', 'matrix', 'linear: [1], 1, 0, 1');
  add('tf', 'Fourier series', 'series: [sign(sin(t))]');
  add('tf', 'Fourier transform', 'fourier: [exp(-t^2)]');
  add('tf', 'Laplace transform', 'laplace: [exp(-t)]');
  add('tf', 'discrete Fourier transform', 'dft: [sin(3*t)]');
  add('tf', 'Z-transform', 'z: [0.8^n]');
  add('tf', 'convolution', 'convolution: [exp(-t^2)]; exp(-t^2)');
  add('2d', 'pathological function', 'weierstrass([x])', 'cantor([x])', 'takagi([x])', 'riemann([x])', 'thomae([x])', 'dirichlet([x])');
  const ALIAS = {derivative: 'diff', integral: 'int', summation: 'sum', product: 'prod', piecewise: 'y={', '∑': 'sum', '∫': 'int', '∏': 'prod'};
  // structure shown while the cursor is inside the brackets
  const SIG = {sum: 'sum(formula, letter, from, to)', prod: 'prod(formula, letter, from, to)', int: 'int(formula, letter, from, to)', diff: 'diff(formula, letter, order): letter and order are optional',
    logb: 'logb(number, base)', beta: 'beta(a, b)', besselj: 'besselj(order, x)', besseli: 'besseli(order, x)', legendre: 'legendre(degree, x)', mod: 'mod(number, divisor)', atan2: 'atan2(y, x)', min: 'min(a, b, …)', max: 'max(a, b, …)'};

  const st = document.createElement('style');
  st.textContent = `
.fsug{position:fixed;z-index:10050;box-sizing:border-box;min-width:240px;max-width:94vw;max-height:220px;overflow:auto;padding:4px;background:#fff;color:#111;border:1px solid #cdd6e2;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.25);font-size:13px}
.fsug div{display:flex;justify-content:space-between;gap:14px;padding:5px 8px;border-radius:5px;cursor:pointer;white-space:nowrap}
.fsug div.on{background:#dceafe}
.fsug code{font-family:ui-monospace,Consolas,monospace}
.fsug small{color:#667}
.fsug div.sig{cursor:default}`;
  document.head.appendChild(st);

  let pop = null, box = null, items = [], at = 0, from = 0;
  const close = () => { pop?.remove(); pop = box = null; items = []; };
  const place = () => {
    const r = box.getBoundingClientRect(), h = pop.offsetHeight;
    pop.style.left = Math.max(4, Math.min(r.left, innerWidth - pop.offsetWidth - 4)) + 'px';
    pop.style.top = (r.bottom + h + 4 > innerHeight ? Math.max(4, r.top - h - 2) : r.bottom + 2) + 'px';
  };
  const paint = () => [...pop.children].forEach((c, i) => c.classList.toggle('on', i === at));

  // the name of the function whose brackets the cursor is in
  const inside = text => {
    for (let i = text.length - 1, d = 0; i >= 0; i--) {
      if (text[i] === ')') d++;
      else if (text[i] === '(') {
        if (!d) return (text.slice(0, i).match(/[A-Za-z0-9∑∫∏]+$/) || [''])[0].toLowerCase();
        d--;
      }
    }
    return '';
  };

  function suggest(input) {
    const kind = input.closest('.gdlg,.flwin')?.querySelector('.gk')?.value || '2d';
    const before = input.value.slice(0, input.selectionStart);
    const word = (before.match(/[A-Za-z∑∫∏]+$/) || [''])[0];
    const key = (ALIAS[word.toLowerCase()] || word).toLowerCase();
    const start = before.length - word.length, whole = !before.slice(0, start).trim();
    close(); box = input; from = start;
    if (word.length >= 2 || /[∑∫∏]/.test(word)) items = list.filter(x => {
      if (!x.kinds.includes(kind) || !(x.t.startsWith(key) || (key.length > 2 && x.desc.toLowerCase().split(' ').some(d => d !== 'function' && d.startsWith(key))))) return false;
      return whole || !/^(y=|\w+:)/.test(x.t);   // line types only at the start
    }).slice(0, 8);
    const fn = inside(before), sig = !items.length && SIG[ALIAS[fn] || fn];
    if (!items.length && !sig) return;
    pop = document.createElement('div'); pop.className = 'fsug'; at = 0;
    pop.innerHTML = sig ? '<div class="sig"><code>' + esc(sig) + '</code></div>'
      : items.map((x, i) => '<div data-i="' + i + '"><code>' + esc(x.t.replace(/[\[\]]/g, '')) + '</code><small>' + esc(x.desc) + '</small></div>').join('');
    pop.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      const row = e.target.closest('[data-i]'); if (row) accept(+row.dataset.i);
    });
    pop.addEventListener('click', e => e.stopPropagation());
    document.body.appendChild(pop);
    if (!sig) paint();
    place();
  }

  function accept(i) {
    const input = box, end = input.selectionStart;
    let t = items[i].t;
    const head = input.value.slice(0, from);
    if (t.startsWith('y={') && head.trim()) t = t.slice(2);   // "y=" is already there
    const a = t.indexOf('['), b = t.indexOf(']') - 1;
    const text = t.replace('[', '').replace(']', '');
    input.value = head + text + input.value.slice(end);
    close();
    input.dispatchEvent(new Event('input', {bubbles: true}));   // redraw the figure
    close();
    input.focus();
    input.setSelectionRange(head.length + a, head.length + b);
  }

  const isBox = x => x && x.matches && x.matches('.gdlg .gs, .flwin .gs');
  document.addEventListener('input', e => { if (isBox(e.target)) suggest(e.target); });
  document.addEventListener('keydown', e => {
    if (!pop || e.target !== box) return;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Escape') { stop(); close(); }
    else if (!items.length) return;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { stop(); at = (at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; paint(); pop.children[at].scrollIntoView({block: 'nearest'}); }
    else if (e.key === 'Tab' || e.key === 'Enter') { stop(); accept(at); }
  }, true);
  document.addEventListener('focusout', e => { if (e.target === box) close(); });
}

/* ==========================================================================
   16n. FROM / TO BOXES ALSO LIMIT x
   For y=f(x), equations and inequalities the two boxes are the range of x.
   (For polar and parametric curves they remain the range of t.)
   ========================================================================== */
{
  const build0 = gBuild;
  const limit = e => {
    const r = e && Array.isArray(e.r) ? e.r.slice(0, 2).map(v => String(v ?? '').trim()) : [];
    if (!r.some(v => v)) return e;
    try {
      const k = gWith(gItem2)(e.s).k;
      if (k !== 'f' && k !== 'rel') return e;
      const [lo, hi] = [gConstVal(r[0], -Infinity), gConstVal(r[1], Infinity)];
      if (!(lo < hi)) return e;   // the usual message about the range is shown
      return {...e, r: [], label: e.s, s: e.s + (r[0] ? ' {x>=(' + r[0] + ')}' : '') + (r[1] ? ' {x<=(' + r[1] + ')}' : '')};
    } catch (err) { return e; }   // mistakes in the line are reported by gBuild
  };
  gBuild = g => build0(g.k === '3d' || g.k === 'cx' || g.k === 'tf' || !Array.isArray(g.e) ? g : {...g, e: g.e.map(limit)});
}

/* ==========================================================================
   16o. PATHOLOGICAL FUNCTIONS
   cantor, takagi, weierstrass, riemann, thomae, dirichlet
   ========================================================================== */
{
  // smallest denominator q <= 1000 with x = p/q (0 = treated as irrational)
  const denom = x => { for (let q = 1; q <= 1000; q++) if (Math.abs(x * q - Math.round(x * q)) < 1e-9) return q; return 0; };
  const series = (N, term) => { let s = 0; for (let n = 0; n < N; n++) s += term(n); return s; };
  Object.assign(G_REAL.fn, {
    cantor: x => {   // the devil's staircase
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let y = 0, w = 0.5;
      for (let i = 0; i < 40; i++, w /= 2) {
        x *= 3; const d = Math.floor(x); x -= d;
        if (d === 1) return y + w;
        if (d === 2) y += w;
      }
      return y;
    },
    takagi: x => series(30, n => { const t = x * 2 ** n; return Math.abs(t - Math.round(t)) / 2 ** n; }),
    weierstrass: (x, a = 0.5, b = 3) => series(22, n => a ** n * Math.cos(b ** n * Math.PI * x)),
    riemann: x => series(300, n => Math.sin((n + 1) ** 2 * x) / (n + 1) ** 2),
    thomae: x => { const q = denom(x); return q ? 1 / q : 0; },
    dirichlet: x => denom(x) ? 1 : 0
  });

  // thomae and dirichlet cannot be drawn as curves: y=thomae(x) and y=dirichlet(x) are shown as dots
  const draw0 = gDraw2;
  gDraw2 = (cv, built, view, vals, fg) => {
    const special = built.items.map(it => ({it, m: String(it.label || '').match(/^\s*(?:y\s*=\s*)?(thomae|dirichlet)\s*\(\s*x\s*\)/i), off: it.off}));
    special.forEach(s => { if (s.m) s.it.off = true; });
    draw0(cv, built, view, vals, fg);
    special.forEach(s => { s.it.off = s.off; });
    const c = cv.getContext('2d'), W = cv.clientWidth, H = cv.clientHeight;
    const X = x => (x - view.x0) * W / (view.x1 - view.x0), Y = y => H - (y - view.y0) * H / (view.y1 - view.y0);
    const env = {x: 0, y: 0, z: 0, u: 0, v: 0, t: 0, p: vals};
    special.forEach(({it, m, off}) => {
      if (!m || off) return;
      const thomae = m[1].toLowerCase() === 'thomae', width = view.x1 - view.x0;
      const top = Math.max(4, Math.min(120, Math.floor(Math.sqrt(12000 / width))));   // largest denominator shown
      const dot = (x, y) => { env.x = x; env.y = y; if (!gPass(it, env)) return; c.beginPath(); c.arc(X(x), Y(y), 2, 0, G_2PI); c.fill(); };
      c.fillStyle = it.col;
      for (let q = 1; q <= top; q++) for (let p = Math.ceil(view.x0 * q), n = 0; p <= view.x1 * q && n < 3000; p++, n++) {
        let a = Math.abs(p), b = q; while (b) [a, b] = [b, a % b];
        if (a === 1) dot(p / q, thomae ? 1 / q : 1);
      }
      for (let i = 0; i <= 300; i++) dot(view.x0 + width * (i + Math.SQRT1_2) / 301, 0);   // stand-ins for the irrationals
    });
  };

  const ex = (kind, name, w, lines, more) => G_PRESETS[kind].push(['Pathological: ' + name, {w, e: lines.map((s, i) => ({s, c: G_COLORS[i % G_COLORS.length]})), ...more}]);
  ex('2d', 'Weierstrass (continuous, nowhere differentiable)', [-2, 2, -2.2, 2.2], ['y=weierstrass(x)']);
  ex('2d', 'Riemann’s function', [-7, 7, -2, 2], ['y=riemann(x)']);
  ex('2d', 'Blancmange (Takagi) curve', [-0.2, 1.2, -0.1, 0.8], ['y=takagi(x)']);
  ex('2d', 'Cantor function (devil’s staircase)', [-0.2, 1.2, -0.1, 1.1], ['y=cantor(x)']);
  ex('2d', 'Thomae (popcorn) function', [-0.05, 1.05, -0.1, 0.6], ['y=thomae(x)']);
  ex('2d', 'Dirichlet function (schematic)', [-2, 2, -0.5, 1.5], ['y=dirichlet(x)']);
  ex('2d', 'sin(1/x)', [-1, 1, -1.5, 1.5], ['y=sin(1/x)']);
  ex('2d', 'Topologist’s sine curve', [-0.1, 1, -1.5, 1.5], ['y=sin(1/x) {x>0}', 'x=0 {-1<=y<=1}']);
  ex('2d', 'x sin(1/x) with envelope', [-0.6, 0.6, -0.5, 0.7], ['y=x*sin(1/x)', 'y=|x|', 'y=-|x|']);
  ex('2d', 'x² sin(1/x) and its discontinuous derivative', [-0.5, 0.5, -1.5, 1.5], ['y=x^2*sin(1/x)', 'y=2x*sin(1/x)-cos(1/x)']);
  ex('2d', 'Smooth but not analytic', [-2, 6, -0.2, 1.1], ['y={x>0: exp(-1/x), else: 0}']);
  ex('3d', 'no limit at (0,0): xy/(x²+y²)', [-2, 2, -2, 2], ['z=x*y/(x^2+y^2)'], {z: [-1, 1]});
  ex('3d', 'limit on every line, none at (0,0)', [-1, 1, -1, 1], ['z=x^2*y/(x^4+y^2)'], {z: [-0.6, 0.6]});
  ex('3d', 'mixed partials differ at (0,0)', [-2, 2, -2, 2], ['z=x*y*(x^2-y^2)/(x^2+y^2)'], {z: [-2, 2]});
  ['2d', '3d'].forEach(k => G_GROUPS[k].unshift(['Pathological functions', /^pathological/i]));
}

/* ---------- header links, footer and site information ---------- */
{
  const INFO = {
    about: ['About', ['Mathematics study notes, interactive figures and tests by Muhammad Rakib.']],
    privacy: ['Privacy', [
      'Test progress and display settings (colour, font, zoom, sidebar, window positions, last page) are saved in your browser. Clearing your browser data removes them.',
      'Questions you type to the AI tutor, with recent chat messages and details of the current page, are sent to this site’s server on Cloudflare to get an answer. Do not type passwords or personal details there.',
      'Text typed in the Google Search box is sent to Google, including for suggestions. The font is loaded from Google Fonts and course card pictures from Wikimedia Commons.']],
    security: ['Security', ['The site is served over HTTPS. Only the site editor needs to log in; visitors never need an account or a password.', 'To report a security problem, email rakibahmed1415@gmail.com.']],
    terms: ['Terms of use', ['The material is provided for study. It may contain mistakes, so check important results against a textbook. AI tutor answers can be wrong.', 'Please ask before copying or republishing the notes or figures.']]
  };
  INFO.credits = ['Picture credits', ['Course card pictures come from Wikimedia Commons. Open a file page for its author and licence.',
    ...Object.values(CARD_PICS).map(f => `<a href="${commons('File:' + encodeURIComponent(f))}" target="_blank" rel="noopener">${esc(f)}</a>`)]];
  const link = k => `<button type="button" class="ilink" data-info="${k}">${INFO[k][0]}</button>`;
  const gh = '<a class="ilink" href="mailto:rakibahmed1415@gmail.com">Contact: rakibahmed1415@gmail.com</a>';
  document.querySelector('.top .brand')?.insertAdjacentHTML('afterend', `<nav class="tnav" aria-label="Site information"><a class="ilink" href="#home">Home</a>${link('about')}</nav>`);
  document.querySelector('.foot .in')?.insertAdjacentHTML('afterbegin', `<div class="fcols">
    <div><h2>Explore</h2><a class="ilink" href="#home">All courses</a>${link('about')}</div>
    <div><h2>Policies</h2>${link('privacy')}${link('security')}${link('terms')}${link('credits')}</div>
    <div><h2>Help</h2>${gh}</div></div>
    <p class="fcopy">© ${new Date().getFullYear()} Muhammad Rakib. All rights reserved.</p>`);
  document.addEventListener('click', e => {
    const k = e.target.closest?.('[data-info]')?.dataset.info;
    if (!INFO[k]) return;
    const d = modal(`<div role="dialog" aria-modal="true" aria-label="${INFO[k][0]}" style="max-height:80vh;overflow:auto"><h4>${INFO[k][0]}</h4>${INFO[k][1].map(t => `<p>${t}</p>`).join('')}<button type="button" class="btn pri">Close</button></div>`);
    const close = () => { d.remove(); document.removeEventListener('keydown', key); };
    const key = ev => { if (ev.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    d.addEventListener('click', ev => { if (ev.target === d || ev.target.closest('.btn')) close(); });
    d.querySelector('.btn').focus();
  });
  const st = document.createElement('style');
  st.textContent = `
#ftTag,#ftAuthor{display:none}
.ilink{background:none;border:0;padding:4px 0;font:inherit;color:inherit;cursor:pointer;text-decoration:none;text-align:left}
.ilink:hover{text-decoration:underline}
.tnav{order:1;display:flex;flex-wrap:wrap;gap:4px 24px;align-items:center;font-weight:700;font-size:15px;padding-top:12px}
.foot .fcols{flex:1 1 100%;display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:24px;padding:14px 0 22px}
.foot .fcols div{display:flex;flex-direction:column;align-items:flex-start}
.foot h2{font-size:16px;margin:0 0 8px;color:#fff}
.foot .fcopy{flex:1 1 auto;margin:0;padding-top:16px;border-top:1px solid rgba(255,255,255,.25)}
.foot .fr{align-self:flex-end}
`;
  document.head.appendChild(st);
}

/* ==========================================================================
   17. START-UP
   ========================================================================== */
(async () => {
  // 1) notes
  try {
    DATA = await (await fetch('content.json')).json();

    // Register Linear and Abstract Algebra as a real course in the page model.
    // The interactive transformation examples are defined in section 16j below;
    // this course entry makes the subject visible on the home dashboard.
    const linearAlgebraTitle = '16. LINEAR AND ABSTRACT ALGEBRA';
    const alreadyHasLinearAlgebra = DATA.chapters.some(c =>
      /linear\s+and\s+abstract\s+algebra/i.test(String(c.title || '') + ' ' + String(c.short || ''))
    );
    if (!alreadyHasLinearAlgebra) {
      const ci = DATA.chapters.length;
      const sectionData = [
        ['Vector Spaces and Subspaces', 'A vector space is a set equipped with vector addition and scalar multiplication satisfying the vector-space axioms. Study subspaces, span, linear independence, and examples in Rⁿ and function spaces.'],
        ['Basis, Dimension, and Coordinates', 'A basis is a linearly independent spanning set. Dimension is the number of vectors in any basis of a finite-dimensional vector space. Explore coordinates and change of basis.'],
        ['Linear Transformations', 'A linear transformation T: V → W preserves addition and scalar multiplication. Study kernel, image, rank, nullity, matrix representations, composition, and the rank–nullity theorem.'],
        ['Inner Products, Norms, and Metrics', 'Study inner products, orthogonality, projections, norms, metric spaces, Gram–Schmidt orthogonalisation, and Hilbert spaces.'],
        ['Groups, Rings, and Fields', 'Study binary operations, groups, subgroups, cyclic and dihedral groups, permutations, homomorphisms, rings, integral domains, and fields.'],
        ['Advanced Linear Algebra and Applications', 'Explore eigenvalues and eigenvectors, diagonalisation, quadratic forms, singular value decomposition, and applications of linear algebra.']
      ];
      DATA.chapters.push({
        id: 'c' + ci,
        title: linearAlgebraTitle,
        short: linearAlgebraTitle,
        intro: '<p>This course introduces the fundamental structures of linear and abstract algebra, connecting rigorous mathematical definitions with geometric intuition and computational visualisation.</p><p>Use the sections below to study vector spaces, linear transformations, inner-product spaces, and algebraic structures. Interactive examples are available through the Interactive Figure Lab.</p>',
        sections: sectionData.map(([name, description], i) => ({
          id: 'c' + ci + '-s' + (i + 1),
          title: (i + 1) + '. ' + name,
          short: (i + 1) + '. ' + name,
          html: '<p>' + description + '</p>'
        })),
        subs: []
      });
    }

    // Take the baseline only after adding the course. applyAdded() uses these
    // counts to preserve the built-in course and its six sections on refresh.
    baseChapterCount = DATA.chapters.length;
    baseCounts = DATA.chapters.map(c => c.sections.length);
    DATA.chapters.forEach(c => { c.subs = []; });
    window.__secImgs = {};
    for (const c of DATA.chapters) for (const x of [{id: c.id, html: c.intro}, ...c.sections]) {
      window.__secImgs[x.id] = [...(x.html || '').matchAll(/src="media\/([^"]+)"/g)].map(m => m[1]);
    }
  } catch (err) { app.innerHTML = '<p style="padding:40px">Could not load the notes. Please reload the page.</p>'; return; }

  // 2) saved edits
  try {
    const e = await fetch('edits.json?v=' + Date.now(), {cache: 'no-store'});
    if (e.ok) { const j = await e.json(); if (isObj(j)) { fileEdits = j; overrides = {...j}; } }
  } catch (e) {}
  applyAdded();
  route();

  // 3) plain website: restore a saved editor session, then stop
  if (!window.claude?.use) {
    if (window.top !== window.self) return;
    setLoginUi();
    const t = tok.get();
    if (t) {
      gh = {token: t, login: 'Editor'};
      workerRequest('/api/edits')
        .then(({data}) => { loadEdits(data); canEdit = true; backend = 'github'; setLoginUi(); if (!editing) route(); })
        .catch(() => { tok.clear(); gh = null; setLoginUi(); });
    }
    return;
  }

  // 4) hosted inside Claude: use its user, assets and database services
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
      snap.docs.forEach(d => { const v = d.data(), id = v.id || d.id; if (id) next[id] = v; });
      overrides = {...fileEdits, ...next}; plain = null;
      if (!editing) route();
    }, () => clearTimeout(timer));
  }
  if (canEdit && !editing) route();
})();

}
