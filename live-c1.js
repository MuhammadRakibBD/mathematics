/* Chapter 1 — Real Analysis: interactive versions of the figures. */
(() => {
const {C, f2, f3} = LF, F = LF.fig;
const root = (f, a, b, n = 400) => { const out = []; let px = a, py = f(a); for (let i = 1; i <= n; i++) { const x = a + (b - a) * i / n, y = f(x); if (isFinite(py) && isFinite(y) && py * y <= 0 && Math.abs(py - y) < 1) { let l = px, r = x; for (let k = 0; k < 40; k++) { const m = (l + r) / 2; (f(l) * f(m) <= 0) ? r = m : l = m; } out.push((l + r) / 2); } px = x; py = y; } return out; };

/* 1.1 Equivalence relation */
F['image1.webp'] = {
  title: 'Interactive: is it an equivalence relation?',
  note: 'Pick a relation on {0, 1, …, 8}. Lines join related elements. An equivalence relation sorts the set into separate colour classes; drag the modulus or switch to |x − y| ≤ 1 to see transitivity fail and the groups overlap.',
  params: [{id: 'r', label: 'Relation', type: 'select', options: [['mod', 'a ≡ b (mod m)'], ['near', '|x − y| ≤ 1'], ['le', 'x ≤ y']], val: 'mod'}, {id: 'm', label: 'm', min: 1, max: 6, step: 1, val: 3}],
  anim: {id: 'm', from: 1, to: 6, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const m = Math.round(p.m), N = 9, rel = {mod: (a, b) => (a - b) % m === 0, near: (a, b) => Math.abs(a - b) <= 1, le: (a, b) => a <= b}[p.r];
    g.eq(0, 0, 1.25); const pt = k => [Math.cos(Math.PI / 2 - k * 2 * Math.PI / N), Math.sin(Math.PI / 2 - k * 2 * Math.PI / N)];
    const pal = [C.green, C.blue, C.orange, C.purple, C.teal, C.red];
    for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) if (rel(a, b)) g.line(...pt(a), ...pt(b), p.r === 'mod' ? pal[a % m] : C.grey, p.r === 'mod' ? 2 : 1.5);
    let refl = true, sym = true, tr = true, bad = '';
    for (let a = 0; a < N; a++) { if (!rel(a, a)) refl = false; for (let b = 0; b < N; b++) { if (rel(a, b) && !rel(b, a)) { if (sym) bad = bad || `${a} ~ ${b} but ${b} ≁ ${a}`; sym = false; } for (let c = 0; c < N; c++) if (rel(a, b) && rel(b, c) && !rel(a, c) && tr) { tr = false; bad = bad || `${a} ~ ${b} and ${b} ~ ${c}, but ${a} ≁ ${c}`; } } }
    for (let k = 0; k < N; k++) { const [x, y] = pt(k); g.dot(x, y, p.r === 'mod' ? pal[k % m] : C.navy, 13); g.text(String(k), x, y, '#fff', 'center'); }
    const ok = refl && sym && tr, yes = v => v ? '✔' : '✘';
    return `Reflexive ${yes(refl)}  Symmetric ${yes(sym)}  Transitive ${yes(tr)}  →  ` + (ok ? `equivalence relation with ${Math.min(m, N)} class${Math.min(m, N) > 1 ? 'es' : ''}: [0]${m > 1 ? ' … [' + (Math.min(m, N) - 1) + ']' : ''}.` : `not an equivalence relation (${bad || 'fails a property'}).`);
  }
};

/* 1.2 Completeness */
F['image3.webp'] = {
  title: 'Interactive: zooming in on sup S, S = {q ∈ ℚ : q² < 2}',
  note: 'Each step zooms 10× and shows a smaller upper bound (orange). In ℝ the bounds close in on √2, a real number, so sup S exists. Switch to ℚ: the same spot is a hole, so no upper bound is the least one.',
  params: [{id: 'f', label: 'Number system', type: 'select', options: [['R', 'ℝ (complete)'], ['Q', 'ℚ (has gaps)']], val: 'R'}, {id: 'k', label: 'Zoom level', min: 0, max: 7, step: 1, val: 1}],
  anim: {id: 'k', from: 0, to: 7, dur: 8000, mode: 'bounce'},
  draw(g, p) {
    const k = Math.round(p.k), s2 = Math.SQRT2, w = 1.6 / Math.pow(10, k), u = Math.ceil(s2 * Math.pow(10, k + 1)) / Math.pow(10, k + 1), l = Math.floor(s2 * Math.pow(10, k + 1)) / Math.pow(10, k + 1);
    g.view(s2 - w, s2 + w, -1, 1.4, 30); const y0 = 0;
    g.line(g.x0, y0, g.x1, y0, C.ink, 2);
    g.ctx.save(); g.ctx.fillStyle = 'rgba(46,109,180,.18)'; g.ctx.fillRect(g.X(g.x0), g.Y(.18), g.X(s2) - g.X(g.x0), g.Y(-.18) - g.Y(.18)); g.ctx.restore();
    g.label('S (q² < 2)', g.X(g.x0) + 8, g.Y(.55), C.blue);
    const ticks = 10; for (let i = 0; i <= ticks; i++) { const x = g.x0 + (g.x1 - g.x0) * i / ticks; g.line(x, -.06, x, .06, '#9aa7b6', 1); }
    g.text(l.toFixed(k + 1), l, -.3, C.blue, 'right', 'top', -4); g.dot(l, 0, C.blue, 5);
    g.text(u.toFixed(k + 1), u, -.3, C.orange, 'left', 'top', 4); g.dot(u, 0, C.orange, 6); g.text('upper bound', u, .35, C.orange, 'center');
    if (p.f === 'R') { g.dot(s2, 0, C.green, 7); g.text('√2 = sup S', s2, .75, C.green, 'center'); }
    else { g.dot(s2, 0, C.red, 7, true); g.text('hole: √2 ∉ ℚ', s2, .75, C.red, 'center'); }
    return p.f === 'R' ? `Zoom ×10^${k}: upper bound ${u.toFixed(k + 1)}, and every bound is ≥ √2 = ${s2.toFixed(k + 2)}…, which itself is a real number: the least upper bound.` : `Zoom ×10^${k}: ${u.toFixed(k + 1)} is an upper bound, but ${(u - Math.pow(10, -k - 2) * 5).toFixed(k + 3)} is a smaller one. In ℚ this never stops, so there is no least upper bound.`;
  }
};

/* 1.3 Neighbourhood */
F['image5.webp'] = {
  title: 'Interactive: is N a neighbourhood of p?',
  note: 'Drag p along the line and shrink ε. N is a neighbourhood of p when some interval (p − ε, p + ε) fits inside N. At an end point of [0, 3] that never happens, however small ε gets.',
  params: [{id: 'S', label: 'Set N', type: 'select', options: [['c', '[0, 3]'], ['o', '(0, 3)']], val: 'c'}, {id: 'e', label: 'ε', min: .02, max: 1.5, step: .01, val: .6, fmt: f2}, {id: 'x', label: 'p', min: -.5, max: 3.5, step: .01, val: 1.5, fmt: f2}],
  anim: {id: 'e', from: 1.5, to: .02, dur: 6000, mode: 'bounce'},
  drag: [{at: p => [p.x, 0], set: (p, x) => { p.x = Math.max(-.5, Math.min(3.5, +x.toFixed(2))); }}],
  draw(g, p) {
    g.view(-1, 4, -1, 1.2, 26); g.axes({grid: false, stepY: 10, step: 1});
    const cl = p.S === 'c', inN = cl ? (p.x >= 0 && p.x <= 3) : (p.x > 0 && p.x < 3);
    g.line(0, 0, 3, 0, C.navy, 7); g.dot(0, 0, C.navy, 6, !cl); g.dot(3, 0, C.navy, 6, !cl); g.text('N', 1.5, .3, C.navy, 'center');
    const fits = p.x - p.e >= 0 - (cl ? 0 : 0) && p.x + p.e <= 3 && (cl ? true : true) && inN && p.x - p.e >= 0 && p.x + p.e <= 3;
    const col = fits ? C.green : C.red;
    g.rect(p.x - p.e, -.32, 2 * p.e, .64, fits ? 'rgba(26,152,80,.18)' : 'rgba(192,57,43,.15)');
    g.line(p.x - p.e, -.32, p.x - p.e, .32, col, 2); g.line(p.x + p.e, -.32, p.x + p.e, .32, col, 2);
    g.dot(p.x, 0, C.orange, 6); g.text('p', p.x, -.55, C.orange, 'center');
    const best = inN ? Math.min(p.x - 0, 3 - p.x) : 0;
    return !inN ? `p = ${f2(p.x)} is not in N, so N cannot be a neighbourhood of p.` : fits ? `(p − ε, p + ε) = (${f2(p.x - p.e)}, ${f2(p.x + p.e)}) ⊂ N ✔  — N is a neighbourhood of p (any ε ≤ ${f2(best)} works).` : best > 0 ? `This ε is too big, but ε = ${f2(best)} works, so N is still a neighbourhood of p.` : `p is an end point: every ε-interval pokes outside N, so N is not a neighbourhood of p.`;
  }
};

/* 1.5 Open cover */
F['image7.webp'] = {
  title: 'Interactive: looking for a finite subcover',
  note: 'Take the first N sets of the cover. For [0, 1] the extra set U₀ around 0 means a few sets already cover everything. For (0, 1) the sets Uₙ = (1/n, 1) always leave a gap (0, 1/N] uncovered: no finite subcover, so (0, 1) is not compact.',
  params: [{id: 'S', label: 'Set', type: 'select', options: [['c', 'S = [0, 1] with U₀ = (−0.1, 0.1)'], ['o', 'S = (0, 1)']], val: 'o'}, {id: 'N', label: 'Sets used N', min: 1, max: 40, step: 1, val: 5}],
  anim: {id: 'N', from: 1, to: 40, dur: 8000, mode: 'bounce'},
  draw(g, p) {
    const N = Math.round(p.N), cl = p.S === 'c'; g.view(-.2, 1.2, -1.3, 1, 26);
    g.line(0, 0, 1, 0, C.navy, 6); g.dot(0, 0, C.navy, 5, !cl); g.dot(1, 0, C.navy, 5, !cl);
    const rows = Math.min(N, 12);
    for (let i = 0; i < rows; i++) { const n = Math.max(1, Math.round(1 + (N - 1) * i / Math.max(1, rows - 1))), y = -.15 - i * .085; g.line(1 / n, y, cl ? 1.1 : 1, y, C.blue, 3); }
    if (cl) g.line(-.1, .15, .1, .15, C.green, 4);
    const gap = 1 / N, covered = cl ? (gap < .1) : false;
    if (!covered) { g.rect(0, -.08, gap, .16, 'rgba(192,57,43,.35)'); g.text('uncovered (0, 1/' + N + ']', gap / 2, .32, C.red, 'center'); }
    else g.text('U₀ ∪ U' + LF.sup(N) + ' covers [0, 1]', .5, .35, C.green, 'center');
    return cl ? (covered ? `With N = ${N}, U₀ and U${LF.sup(N)} = (1/${N}, 1.1) already cover [0, 1]: a finite subcover exists. ✔` : `N = ${N}: 1/${N} = ${f3(gap)} is not yet inside U₀ = (−0.1, 0.1); take N ≥ 11.`) : `N = ${N}: the points in (0, ${f3(gap)}] are not covered. Any finite N leaves a gap, so no finite subcover exists.`;
  }
};

/* 1.9 Uniform continuity: sliding ε–δ box */
const boxSlide = (title, note, fns) => ({
  title, note, scope: {fns},
  params: [{id: 'f', label: 'Function', type: 'select', options: fns.map((f, i) => [String(i), f.n]), val: '0'}, {id: 'e', label: 'ε', min: .05, max: .8, step: .01, val: .3, fmt: f2}, {id: 'x', label: 'Box position x₀', min: 0, max: 1, step: .001, val: .9, fmt: v => (+v).toFixed(2)}],
  anim: {id: 'x', from: 1, to: 0, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const F0 = fns[+p.f], [a, b] = F0.dom, x0 = a + (b - a) * (.02 + .96 * p.x), y0 = F0.f(x0), d = F0.delta(p.e);
    g.view(F0.v[0], F0.v[1], F0.v[2], F0.v[3]); g.axes(); g.fn(F0.f, C.navy, 2.5, [], a + 1e-4, b - 1e-4, 1600);
    let bad = false; for (let i = 0; i <= 200; i++) { const x = x0 - d + 2 * d * i / 200; if (x <= a || x >= b) continue; if (Math.abs(F0.f(x) - y0) >= p.e) { bad = true; break; } }
    g.rect(x0 - d, y0 - p.e, 2 * d, 2 * p.e, bad ? 'rgba(192,57,43,.18)' : 'rgba(26,152,80,.16)', bad ? C.red : C.green); g.dot(x0, y0, C.orange, 5);
    return `Fixed δ = ${f3(d)} chosen for ε = ${f2(p.e)}. At x₀ = ${f2(x0)} the graph ${bad ? 'escapes through the top or bottom of the box ✘' : 'stays inside the box ✔'}. ${F0.ok ? 'One δ works everywhere: uniformly continuous.' : 'Slide towards the trouble spot: the box always gets pierced, so no single δ works.'}`;
  }
});
F['image11.webp'] = boxSlide('Interactive: one δ for the whole graph?', 'A box of fixed width 2δ (chosen for your ε) slides along the graph. For sin x it never gets pierced; for 1/x on (0, 1) it fails near 0, because the graph becomes arbitrarily steep.',
  [{n: 'sin x on ℝ (uniform)', f: Math.sin, dom: [-6, 6], v: [-6.3, 6.3, -1.8, 1.8], delta: e => e, ok: true},
   {n: '1/x on (0, 1) (not uniform)', f: x => 1 / x, dom: [0, 1], v: [-.05, 1.05, -.5, 12], delta: e => e / (1 + e) * .25, ok: false}]);
F['image13.webp'] = boxSlide('Interactive: reading uniform continuity off a graph', 'Try each function: when the steepness or the wiggle stays controlled one box slides everywhere (✔); near a missing end point or at infinity a steep or wild graph pierces any fixed box (✘).',
  [{n: '√x on [0, 1]  ✔', f: Math.sqrt, dom: [0, 1], v: [-.05, 1.05, -.2, 1.2], delta: e => e * e, ok: true},
   {n: 'x sin(1/x) on (0, 1)  ✔', f: x => x * Math.sin(1 / x), dom: [0, 1], v: [-.05, 1.05, -1, 1], delta: e => e * e / 4, ok: true},
   {n: 'sin(1/x) on (0, 1)  ✘', f: x => Math.sin(1 / x), dom: [0, 1], v: [-.05, 1.05, -1.4, 1.4], delta: e => .02, ok: false},
   {n: 'x² on [0, 6]  (bounded part ✔)', f: x => x * x, dom: [0, 6], v: [-.2, 6.2, -2, 38], delta: e => e / 12, ok: true},
   {n: 'sin(x²) on [0, 6]  ✘ (faster and faster wiggles)', f: x => Math.sin(x * x), dom: [0, 6], v: [-.2, 6.2, -1.6, 1.6], delta: e => e / 3, ok: false}]);

/* 1.10 Lipschitz cone */
F['image15.webp'] = {
  title: 'Interactive: the Lipschitz cone',
  note: 'Drag the point along the graph. A function is L-Lipschitz when, from every point, the rest of the graph stays inside the shaded double cone of slopes between −L and L. Lower L until the graph leaves the cone (red).',
  params: [{id: 'f', label: 'Function', type: 'select', options: [['sin', 'sin x  (L = 1)'], ['abs', '|x|  (L = 1)'], ['mix', '0.5x + sin x  (L = 1.5)'], ['sqrt', '√|x|  (no L works near 0)']], val: 'sin'}, {id: 'L', label: 'L', min: .2, max: 3, step: .05, val: 1.2, fmt: f2}, {id: 'x', label: 'x₀', min: -3, max: 3, step: .01, val: .5, fmt: f2}],
  anim: {id: 'x', from: -3, to: 3, dur: 7000, mode: 'bounce'},
  drag: [{at: p => [p.x, ({sin: Math.sin, abs: Math.abs, mix: x => .5 * x + Math.sin(x), sqrt: x => Math.sqrt(Math.abs(x))})[p.f](p.x)], set: (p, x) => { p.x = Math.max(-3, Math.min(3, +x.toFixed(2))); }}],
  draw(g, p) {
    const f = {sin: Math.sin, abs: Math.abs, mix: x => .5 * x + Math.sin(x), sqrt: x => Math.sqrt(Math.abs(x))}[p.f], x0 = p.x, y0 = f(x0), L = p.L;
    g.view(-3.5, 3.5, -2.5, 2.5); g.axes();
    g.path([[x0 - 6, y0 - 6 * L], [x0, y0], [x0 - 6, y0 + 6 * L]], null, 0, [], 'rgba(46,109,180,.12)', true);
    g.path([[x0 + 6, y0 - 6 * L], [x0, y0], [x0 + 6, y0 + 6 * L]], null, 0, [], 'rgba(46,109,180,.12)', true);
    g.line(x0 - 6, y0 - 6 * L, x0 + 6, y0 + 6 * L, C.blue, 1.2, [5, 4]); g.line(x0 - 6, y0 + 6 * L, x0 + 6, y0 - 6 * L, C.blue, 1.2, [5, 4]);
    g.fn(f, C.navy, 2.5); let worst = 0;
    const out = []; for (let i = 0; i <= 600; i++) { const x = -3.5 + 7 * i / 600, s = Math.abs(f(x) - y0) / Math.max(1e-9, Math.abs(x - x0)); worst = Math.max(worst, Math.abs(x - x0) > 1e-3 ? s : 0); out.push([x, s > L + 1e-9 ? f(x) : NaN]); }
    g.path(out, C.red, 4); g.dot(x0, y0, C.orange, 5);
    return worst <= L + 1e-6 ? `Steepest chord from this point has slope ${f2(worst)} ≤ L = ${f2(L)}: the graph stays inside the cone ✔` : `Some chords have slope up to ${f2(worst)} > L = ${f2(L)} (the red part leaves the cone) ✘` + (p.f === 'sqrt' ? ' — near 0, √|x| is steeper than any L.' : '');
  }
};

/* 1.11 IVT */
F['image16.webp'] = {
  title: 'Interactive: Intermediate Value Theorem',
  note: 'Move the level k between f(a) and f(b). A continuous graph must cross it somewhere (green c). With a jump the graph can leap over k.',
  params: [{id: 'f', label: 'Function', type: 'select', options: [['c', 'continuous'], ['j', 'with a jump at x = 2']], val: 'c'}, {id: 'k', label: 'Level k', min: -1.5, max: 2.5, step: .01, val: .8, fmt: f2}],
  anim: {id: 'k', from: -1.5, to: 2.5, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const cont = x => -1 + .55 * x + .6 * Math.sin(1.7 * x), jump = x => x < 2 ? -1 + .3 * x : 1.6 + .25 * (x - 2), f = p.f === 'c' ? cont : jump, a = 0, b = 4;
    g.view(-.3, 4.4, -2, 3); g.axes();
    if (p.f === 'c') g.fn(f, C.navy, 2.5, [], a, b); else { g.fn(f, C.navy, 2.5, [], a, 1.999); g.fn(f, C.navy, 2.5, [], 2, b); g.dot(2, jump(1.9999), C.navy, 4, true); g.dot(2, 1.6, C.navy, 4); }
    g.dot(a, f(a), C.ink, 4); g.dot(b, f(b), C.ink, 4); g.text('f(a)', a, f(a), C.ink, 'right', 'middle', -6); g.text('f(b)', b, f(b), C.ink, 'left', 'middle', 6);
    g.line(g.x0, p.k, g.x1, p.k, C.orange, 1.8, [6, 4]); g.label('y = k', 8, g.Y(p.k) - 22, C.orange);
    const cs = root(x => f(x) - p.k, a, b, 800).filter(x => p.f === 'c' || Math.abs(x - 2) > 1e-3);
    cs.forEach(c => { g.dot(c, p.k, C.green, 6); g.line(c, 0, c, p.k, C.green, 1, [3, 3]); });
    const between = (p.k - f(a)) * (p.k - f(b)) <= 0;
    return `k = ${f2(p.k)} ${between ? 'lies between f(a) and f(b)' : 'is outside [f(a), f(b)]'}: ` + (cs.length ? `f(c) = k at c = ${cs.map(f2).join(', ')}.` : between ? 'the graph jumps over k — no c exists, so continuity is essential.' : 'the theorem promises nothing here.');
  }
};

/* 1.11 EVT */
F['image18.webp'] = {
  title: 'Interactive: Extreme Value Theorem',
  note: 'On a closed interval a continuous function reaches its highest and lowest values (green dots). Make the interval open and watch the maximum or minimum slip away into a missing end point.',
  params: [{id: 'f', label: 'Function', type: 'select', options: [['w', 'wavy curve'], ['x', 'f(x) = x']], val: 'x'}, {id: 'I', label: 'Interval', type: 'select', options: [['c', 'closed [a, b]'], ['o', 'open (a, b)']], val: 'c'}, {id: 'b', label: 'b', min: 1.5, max: 4, step: .01, val: 3, fmt: f2}],
  anim: {id: 'b', from: 1.5, to: 4, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    const f = p.f === 'x' ? (x => x) : (x => 1.2 + Math.sin(1.4 * x) + .2 * x), a = .5, b = p.b, cl = p.I === 'c';
    g.view(-.2, 4.3, -.6, 4.4); g.axes(); g.fn(f, C.navy, 2.5, [], a, b);
    g.dot(a, f(a), C.navy, 5, !cl); g.dot(b, f(b), C.navy, 5, !cl);
    let mx = -1e9, mn = 1e9, xM = a, xm = a; for (let i = 0; i <= 2000; i++) { const x = a + (b - a) * i / 2000, y = f(x); if (y > mx) { mx = y; xM = x; } if (y < mn) { mn = y; xm = x; } }
    const endM = Math.abs(xM - a) < 1e-9 || Math.abs(xM - b) < 1e-9, endm = Math.abs(xm - a) < 1e-9 || Math.abs(xm - b) < 1e-9;
    const Mok = cl || !endM, mok = cl || !endm;
    g.line(g.x0, mx, g.x1, mx, Mok ? C.green : C.red, 1, [4, 4]); g.line(g.x0, mn, g.x1, mn, mok ? C.green : C.red, 1, [4, 4]);
    if (Mok) g.dot(xM, mx, C.green, 6); if (mok) g.dot(xm, mn, C.green, 6);
    return `${Mok ? `Maximum M = ${f2(mx)} attained at x = ${f2(xM)}` : `sup = ${f2(mx)} is approached but never reached (end point missing)`}; ${mok ? `minimum m = ${f2(mn)} attained at x = ${f2(xm)}` : `inf = ${f2(mn)} is not attained`}.`;
  }
};

/* 1.13 Fermat */
F['image20.webp'] = {
  title: 'Interactive: Fermat’s theorem — slopes from the left and right',
  note: 'Drag x₀ and shrink h. The two secant slopes (from the left, blue, and from the right, orange) approach the derivative. At a smooth peak both tend to 0. At the corner of |x| they tend to −1 and +1: no derivative, even though 0 is a minimum. For x³ the slope is 0 at 0 but there is no extremum.',
  params: [{id: 'f', label: 'Function', type: 'select', options: [['s', 'smooth hill'], ['a', '|x|'], ['c', 'x³']], val: 's'}, {id: 'x', label: 'x₀', min: -1.5, max: 1.5, step: .01, val: 0, fmt: f2}, {id: 'h', label: 'h', min: .01, max: 1, step: .01, val: .6, fmt: f2}],
  anim: {id: 'h', from: 1, to: .01, dur: 5000, mode: 'bounce'},
  drag: [{at: p => [p.x, ({s: x => 1.5 - x * x, a: Math.abs, c: x => x * x * x})[p.f](p.x)], set: (p, x) => { p.x = Math.max(-1.5, Math.min(1.5, +x.toFixed(2))); }}],
  draw(g, p) {
    const f = {s: x => 1.5 - x * x, a: Math.abs, c: x => x * x * x}[p.f], x0 = p.x, h = p.h, y0 = f(x0);
    g.view(-2, 2, -2, 2.2); g.axes(); g.fn(f, C.navy, 2.5);
    const sl = (y0 - f(x0 - h)) / h, sr = (f(x0 + h) - y0) / h;
    g.line(x0 - 2, y0 - 2 * sl, x0 + .3, y0 + .3 * sl, C.blue, 2); g.line(x0 - .3, y0 - .3 * sr, x0 + 2, y0 + 2 * sr, C.orange, 2);
    g.dot(x0 - h, f(x0 - h), C.blue, 4); g.dot(x0 + h, f(x0 + h), C.orange, 4); g.dot(x0, y0, C.ink, 5);
    return `Left slope = ${f3(sl)}, right slope = ${f3(sr)}. ` + (Math.abs(sl - sr) < .05 ? `They agree → f′(x₀) ≈ ${f2((sl + sr) / 2)}.` : `They disagree as h → 0${p.f === 'a' && Math.abs(x0) < .02 ? ' (−1 vs +1): f′(0) does not exist.' : '; shrink h.'}`);
  }
};

/* 1.13 Rolle */
F['image22.webp'] = {
  title: 'Interactive: Rolle’s theorem',
  note: 'Change the shape: whenever f(a) = f(b) and f is smooth, there is a point c in between with a horizontal tangent (green). The corner of |x| on [−1, 1] has slopes ±1 only, so no such c.',
  params: [{id: 'f', label: 'Function', type: 'select', options: [['s', 'smooth with f(a) = f(b)'], ['a', '|x| on [−1, 1]']], val: 's'}, {id: 's', label: 'Shape', min: -1, max: 1, step: .01, val: .4, fmt: f2}],
  anim: {id: 's', from: -1, to: 1, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    const s = p.s, sm = x => (1 - x * x) * (1 + s * x) * .9 + .3, df = x => (sm(x + 1e-5) - sm(x - 1e-5)) / 2e-5, f = p.f === 's' ? sm : Math.abs;
    g.view(-1.4, 1.4, -.6, 2); g.axes(); g.fn(f, C.navy, 2.5, [], -1, 1);
    g.dot(-1, f(-1), C.ink, 4); g.dot(1, f(1), C.ink, 4); g.line(-1, f(-1), 1, f(1), C.grey, 1, [4, 4]);
    if (p.f === 's') { const cs = root(df, -.999, .999, 400); cs.forEach(c => { g.line(c - .5, sm(c), c + .5, sm(c), C.green, 2.5); g.dot(c, sm(c), C.green, 6); }); return `f(−1) = f(1) = ${f2(sm(1))}; f′(c) = 0 at c = ${cs.map(f3).join(', ')}.`; }
    g.line(-1, 1, 0, 0, C.red, 3); g.line(0, 0, 1, 1, C.red, 3); return 'f(−1) = f(1) = 1, but f′ = −1 on (−1, 0) and +1 on (0, 1), and f′(0) does not exist: no c, because differentiability fails.';
  }
};

/* 1.14 Darboux */
F['image26.webp'] = {
  title: 'Interactive: Darboux — derivatives never jump',
  note: 'Pick any slope k between f′(a) and f′(b): for f = x² on [−1, 2] there is always a point c with tangent slope k. The sign function jumps from −1 to 1, so it cannot be anyone’s derivative.',
  params: [{id: 'f', label: 'Case', type: 'select', options: [['sq', 'f(x) = x², f′(x) = 2x'], ['sg', 'g = sign(x) (a jump)']], val: 'sq'}, {id: 'k', label: 'Slope k', min: -2, max: 4, step: .01, val: 1, fmt: f2}],
  anim: {id: 'k', from: -2, to: 4, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    if (p.f === 'sq') {
      g.view(-1.4, 2.4, -1, 4.6); g.axes(); g.fn(x => x * x, C.navy, 2.5, [], -1, 2); const c = p.k / 2;
      g.line(c - 1.2, c * c - 1.2 * p.k, c + 1.2, c * c + 1.2 * p.k, C.green, 2.5); g.dot(c, c * c, C.green, 6);
      return `f′(−1) = −2, f′(2) = 4. Slope k = ${f2(p.k)} is attained at c = k/2 = ${f2(c)}.`;
    }
    g.view(-2, 2, -1.8, 1.8); g.axes(); g.line(-2, -1, -.001, -1, C.navy, 3); g.line(.001, 1, 2, 1, C.navy, 3); g.dot(0, -1, C.navy, 4, true); g.dot(0, 1, C.navy, 4, true); g.dot(0, 0, C.navy, 4);
    g.line(-2, p.k, 2, p.k, C.orange, 1.5, [6, 4]); const hit = p.k === -1 || p.k === 1 || Math.abs(p.k) < .005;
    return hit ? `k = ${f2(p.k)} is a value of sign(x).` : Math.abs(p.k) < 1 ? `k = ${f2(p.k)} lies between −1 and 1 but sign(x) never takes it: a derivative would have to (Darboux), so sign(x) is no derivative.` : `k = ${f2(p.k)} is outside the range [−1, 1].`;
  }
};

/* 1.15 C¹ */
F['image28.webp'] = {
  title: 'Interactive: differentiable but not C¹',
  note: 'Zoom in towards 0. Top: f; bottom: its derivative f′. For x² the derivative 2x settles down smoothly. For x² sin(1/x) the graph of f flattens to 0, yet f′ keeps swinging between about −1 and 1, so f′ is not continuous at 0.',
  params: [{id: 'f', label: 'Function', type: 'select', options: [['sin', 'x² sin(1/x)'], ['sq', 'x²']], val: 'sin'}, {id: 'z', label: 'Zoom', min: 0, max: 3, step: .01, val: 0, fmt: v => '×' + Math.pow(10, v).toFixed(0)}],
  anim: {id: 'z', from: 0, to: 3, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const w = .5 / Math.pow(10, p.z), sin = p.f === 'sin', f = sin ? (x => x === 0 ? 0 : x * x * Math.sin(1 / x)) : (x => x * x), df = sin ? (x => x === 0 ? 0 : 2 * x * Math.sin(1 / x) - Math.cos(1 / x)) : (x => 2 * x);
    const H = g.H / 2; g.panel(-w, w, -w * w * 1.2, w * w * 1.2, 0, 0, g.W, H); g.line(-w, 0, w, 0, '#9aa7b6', 1); g.line(0, g.y0, 0, g.y1, '#9aa7b6', 1); g.fn(f, C.navy, 2, [], -w, w, 3000); g.label('f', 8, 6, C.navy);
    g.panel(-w, w, -1.4, 1.4, 0, H, g.W, H); g.line(-w, 0, w, 0, '#9aa7b6', 1); g.line(0, g.y0, 0, g.y1, '#9aa7b6', 1); g.fn(df, C.orange, 1.6, [], -w, w, 3000); g.dot(0, 0, C.orange, 4); g.label("f′", 8, H + 6, C.orange);
    return `Window |x| < ${w.toExponential(1)}: ` + (sin ? 'f′(0) = 0, yet f′ still fills [−1, 1] in this window — no limit at 0, so f ∉ C¹.' : 'f′ = 2x → 0 smoothly: f ∈ C¹.');
  }
};

/* 1.15 Analytic */
F['image30.webp'] = {
  title: 'Interactive: smooth vs analytic',
  note: 'Raise the Taylor degree. For sin x the Taylor polynomials converge to the function. For e^(−1/x²) every derivative at 0 is 0, so every Taylor polynomial is the zero line (orange), which only touches f at 0.',
  params: [{id: 'f', label: 'Function', type: 'select', options: [['sin', 'sin x  (analytic)'], ['flat', 'e^(−1/x²)  (smooth, not analytic)']], val: 'sin'}, {id: 'n', label: 'Degree', min: 1, max: 21, step: 2, val: 5}],
  anim: {id: 'n', from: 1, to: 21, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const n = Math.round(p.n);
    if (p.f === 'sin') { g.view(-10, 10, -2.5, 2.5); g.axes(); const T = x => { let s = 0, t = x; for (let k = 1; k <= n; k += 2) { s += t; t *= -x * x / ((k + 1) * (k + 2)); } return s; }; g.fn(Math.sin, C.navy, 3); g.fn(T, C.orange, 2.2, [7, 4]); let r = 0; for (let x = 0; x < 10; x += .01) { if (Math.abs(T(x) - Math.sin(x)) < .05) r = x; else break; } return `T${LF.sup(n)} matches sin x to within 0.05 on |x| < ${f2(r)}; the range keeps growing with the degree.`; }
    g.view(-3, 3, -.2, 1.1); g.axes(); const f = x => x === 0 ? 0 : Math.exp(-1 / (x * x)); g.rect(-3, 0, 6, 1.05, 'rgba(192,57,43,.05)'); g.fn(f, C.navy, 3); g.line(-3, 0, 3, 0, C.orange, 3, [7, 4]); g.dot(0, 0, C.green, 5);
    return `All derivatives of e^(−1/x²) at 0 are 0, so T${LF.sup(n)} = 0 for every degree. f(1) = ${f3(f(1))} ≠ 0 = T(1): the series misses f everywhere except x = 0.`;
  }
};

/* 1.16 Uniform convergence tube */
F['image34.webp'] = {
  title: 'Interactive: the ε-tube test for uniform convergence',
  note: 'Raise n. Uniform convergence means the whole graph of fₙ eventually fits inside the ε-tube around the limit f. For sin x + sin(nx)/n it does; for xⁿ the graph always climbs out near x = 1 (red).',
  params: [{id: 'f', label: 'Sequence', type: 'select', options: [['s', 'fₙ = sin x + sin(nx)/n'], ['p', 'fₙ = xⁿ on [0, 1]']], val: 's'}, {id: 'n', label: 'n', min: 1, max: 60, step: 1, val: 4}, {id: 'e', label: 'ε', min: .05, max: .5, step: .01, val: .15, fmt: f2}],
  anim: {id: 'n', from: 1, to: 60, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const n = Math.round(p.n), e = p.e, s = p.f === 's';
    const lim = s ? Math.sin : (x => x < 1 ? 0 : 1), fn = s ? (x => Math.sin(x) + Math.sin(n * x) / n) : (x => Math.pow(x, n)), [a, b] = s ? [0, 2 * Math.PI] : [0, 1];
    g.view(a - .05 * (b - a), b + .05 * (b - a), s ? -1.6 : -.3, s ? 1.6 : 1.2); g.axes();
    const up = [], dn = []; for (let i = 0; i <= 300; i++) { const x = a + (b - a) * i / 300; up.push([x, lim(x) + e]); dn.push([x, lim(x) - e]); }
    g.path([...up, ...dn.reverse()], null, 0, [], 'rgba(26,152,80,.15)', true);
    g.fn(lim, C.green, 1.5, [5, 4], a, s ? b : .999); g.fn(fn, C.blue, 2.5, [], a, b, 1500);
    const out = []; let sup = 0; for (let i = 0; i <= 1500; i++) { const x = a + (b - a) * i / 1500 * (s ? 1 : .9999), d = Math.abs(fn(x) - lim(x)); sup = Math.max(sup, d); out.push([x, d > e ? fn(x) : NaN]); }
    g.path(out, C.red, 4);
    return `n = ${n}: sup |fₙ − f| = ${f3(s ? 1 / n : sup)} ${(s ? 1 / n : sup) < e ? `< ε — the whole graph is inside the tube ✔` : `≥ ε — part of the graph is outside ✘`}${s ? '' : ' (for xⁿ the sup is 1 for every n: not uniform).'}`;
  }
};

  /* ================= FIGURE EDITOR =================
     Press Ctrl+Shift+E on your page (or add ?edit=1 to the address) to edit.
     Visitors never see the editor; they only see what is saved in SAVED below. */
  const SAVED = /*EDITS*/null/*END*/;

  const FLAG = 'fig-editor-on';
  let flag = false; try { flag = localStorage.getItem(FLAG) === '1'; } catch (err) {}
  const editing = flag || /[?&#]edit(=1)?(?![\w=])/.test(location.href);
  /* Ctrl+Shift+E (Cmd+Shift+E on Mac) also switches the editor on and off. */
  addEventListener('keydown', ev => {
    if (!(ev.ctrlKey || ev.metaKey) || !ev.shiftKey || ev.code !== 'KeyE') return;
    ev.preventDefault();
    try { flag ? localStorage.removeItem(FLAG) : localStorage.setItem(FLAG, '1'); location.reload(); } catch (err) { alert('Add ?edit=1 to the page address instead.'); }
  });
  console.log('Figure editor loaded. Edit mode: ' + (editing ? 'on' : 'off'));
  const STORE = 'fig-edits-ch1:' + location.pathname;
  const BAKED = JSON.stringify(SAVED);
  const scriptURL = document.currentScript && document.currentScript.src;
  let E = JSON.parse(BAKED) || {figs: {}, added: []};
  if (editing) try { const s = JSON.parse(localStorage.getItem(STORE)); if (s && s.baked === BAKED) E = s.edits; } catch (err) {}

  const originals = {};   // untouched copies of every figure in this file
  const KEYS = ['image1', 'image3', 'image5', 'image7', 'image11', 'image13', 'image15', 'image16', 'image18', 'image20', 'image22', 'image26', 'image28', 'image30', 'image34'].map(k => k + '.webp');
  const copyDef = d => ({...d, params: d.params.map(p => ({...p, options: p.options && p.options.map(o => [...o])})), anim: d.anim && {...d.anim}});
  KEYS.forEach(k => { originals[k] = copyDef(F[k]); });

  function plotDef(a) {
    return {
      title: 'New figure', note: 'Move the sliders.',
      params: [{id: 'a', label: 'a', min: -3, max: 3, step: .1, val: 1}, {id: 'b', label: 'b', min: .1, max: 6, step: .1, val: 2}],
      anim: {id: 'b', from: .1, to: 6, dur: 6000, mode: 'bounce'},
      draw(g, p) {
        g.view(-6.3, 6.3, -3.5, 3.5); g.axes();
        const names = Object.getOwnPropertyNames(Math);
        try {
          const f = new Function(...names, 'a', 'b', 'x', 'return (' + (a.formula || 'a*sin(b*x)').replace(/\^/g, '**') + ');').bind(null, ...names.map(n => Math[n]), p.a, p.b);
          g.fn(f, C.navy, 2.5);
          return `y = ${a.formula || 'a*sin(b*x)'}   (a = ${p.a}, b = ${p.b})`;
        } catch (err) { return 'Formula error: ' + err.message; }
      }
    };
  }
  const compile = (code, def) => {
    const scope = def.scope || {};
    return new Function('LF', 'C', 'f2', 'f3', 'root', ...Object.keys(scope), `return ({${code}}).draw;`)(LF, C, f2, f3, root, ...Object.values(scope));
  };

  function build(base, e) {
    const d = copyDef(base);
    if (e.title !== undefined) d.title = e.title;
    if (e.note !== undefined) d.note = e.note;
    d.params.forEach(q => Object.assign(q, (e.params || {})[q.id]));
    if (e.anim === false) delete d.anim; else if (e.anim) d.anim = {...d.anim, ...e.anim};
    let draw = base.draw;
    if (e.code) try { draw = compile(e.code, base); } catch (err) { console.error('Figure code error:', err); }
    const pairs = (e.replace || []).filter(r => r[0]);
    const rep = s => pairs.reduce((t, [a, b]) => t.split(a).join(b), String(s));
    d.draw = function (g, p) {
      const text = g.text, label = g.label;
      g.text = (s, ...r) => text.call(g, rep(s), ...r);
      g.label = (s, ...r) => label.call(g, rep(s), ...r);
      try { const out = draw.call(this, g, p); return out === undefined ? out : rep(out); }
      finally { g.text = text; g.label = label; }
    };
    return d;
  }

  const imgs = key => [...document.querySelectorAll('img')].filter(i => (i.getAttribute('src') || '').split(/[?#]/)[0].split('/').pop() === key);

  /* Apply saved edits to the figure definitions, before the page draws them. */
  KEYS.forEach(k => {
    const e = E.figs[k]; if (!e) return;
    if (e.removed) { delete F[k]; imgs(k).forEach(i => { i.style.display = 'none'; }); }
    else F[k] = build(originals[k], e);
  });
  E.added.forEach(a => {
    const base = a.from === 'plot' ? plotDef(a) : originals[a.from];
    F[a.key] = build(base, E.figs[a.key] || {});
    const anchor = imgs(a.after).pop();
    if (anchor && !imgs(a.key).length) {
      const img = anchor.cloneNode();
      img.removeAttribute('id'); img.removeAttribute('srcset'); img.style.display = '';
      img.setAttribute('src', anchor.getAttribute('src').replace(a.after, a.key));
      img.alt = F[a.key].title;
      anchor.after(img);
    }
  });

  if (!editing) return;

  /* ---------- Editor panel ---------- */
  function panel() {
    const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
    const box = el('div');
    box.style.cssText = 'position:fixed;top:0;right:0;bottom:0;width:min(390px,100%);overflow:auto;background:#fff;color:#222;border-left:2px solid #1f3a5f;padding:12px;z-index:99999;font:13px/1.5 system-ui,sans-serif;box-shadow:-4px 0 14px #0002';
    const toggle = el('button', {textContent: '✎ Edit figures', onclick: () => { box.hidden = !box.hidden; }});
    toggle.style.cssText = 'position:fixed;bottom:14px;right:14px;z-index:100000;padding:8px 14px;background:#ffd666;color:#222;border:0;border-radius:20px;cursor:pointer';
    const save = () => { try { localStorage.setItem(STORE, JSON.stringify({baked: BAKED, edits: E})); return true; } catch (err) { alert('This browser cannot store the edits. Use "Download updated JS" before reloading.'); return false; } };
    const btn = (t, fn) => { const b = el('button', {textContent: t, onclick: fn}); b.style.cssText = 'margin:3px 4px 3px 0;padding:3px 9px;cursor:pointer'; return b; };
    const input = (value, on, type = 'text') => {
      const n = el(type === 'area' ? 'textarea' : 'input');
      if (type !== 'area') n.type = type;
      n.value = value ?? ''; n.style.cssText = type === 'number' ? 'width:70px' : 'width:100%;box-sizing:border-box';
      n.oninput = () => { if (type === 'number' && n.value === '') return; on(type === 'number' ? +n.value : n.value); save(); };
      return n;
    };
    const row = (label, node) => el('label', {}, el('div', {textContent: label}), node);
    const all = () => [...KEYS, ...E.added.map(a => a.key)];
    let key = all()[0];
    const picker = el('select'), body = el('div');
    picker.style.width = '100%';

    function list() {
      picker.replaceChildren(...all().map(k => el('option', {value: k, textContent: (E.figs[k]?.removed ? '(removed) ' : '') + k + ' : ' + (E.figs[k]?.title ?? (originals[k] || F[k] || originals[E.added.find(a => a.key === k).from] || {title: 'New figure'}).title)})));
      picker.value = key;
    }
    function show() {
      list(); body.replaceChildren();
      const added = E.added.find(a => a.key === key);
      const base = added ? (added.from === 'plot' ? plotDef(added) : originals[added.from]) : originals[key];
      const e = E.figs[key] ??= {};
      body.append(row('Title', input(e.title ?? base.title, v => { e.title = v; })), row('Description', input(e.note ?? base.note, v => { e.note = v; }, 'area')));
      if (added?.from === 'plot') body.append(row('Formula (use x, a, b)', input(added.formula || 'a*sin(b*x)', v => { added.formula = v; })));

      body.append(el('h4', {textContent: 'Sliders and menus'}));
      base.params.forEach(q => {
        const cur = () => ({...q, ...(e.params || {})[q.id]});
        const set = (k, v) => { ((e.params ??= {})[q.id] ??= {})[k] = v; };
        const f = el('fieldset', {}, el('legend', {textContent: q.id}), row('Label', input(cur().label, v => set('label', v))));
        if (q.type === 'select') {
          cur().options.forEach((o, i) => f.append(row('Choice ' + (i + 1), input(o[1], v => { const opts = cur().options.map(x => [...x]); opts[i][1] = v; set('options', opts); }))));
        } else {
          ['min', 'max', 'step', 'val'].forEach(k => f.append(el('label', {}, (k === 'val' ? 'default' : k) + ' ', input(cur()[k], v => set(k, v), 'number'), ' ')));
        }
        body.append(f);
      });

      if (base.anim) {
        const a = {...base.anim, ...e.anim};
        const on = el('input', {type: 'checkbox', checked: e.anim !== false, onchange: () => { if (on.checked) delete e.anim; else e.anim = false; save(); show(); }});
        body.append(el('h4', {textContent: 'Animation'}), el('label', {}, on, ' enabled'));
        if (e.anim !== false) ['from', 'to', 'dur'].forEach(k => body.append(el('label', {}, ' ' + (k === 'dur' ? 'duration (ms)' : k) + ' ', input(a[k], v => { (e.anim ||= {})[k] = v; }, 'number'))));
      }

      body.append(el('h4', {textContent: 'Words in the drawing and result line'}));
      (e.replace ||= []).forEach((r, i) => body.append(el('div', {}, row('Find', input(r[0], v => { r[0] = v; })), row('Replace with', input(r[1], v => { r[1] = v; })), btn('Delete', () => { e.replace.splice(i, 1); save(); show(); }))));
      body.append(btn('+ Add replacement', () => { e.replace.push(['', '']); save(); show(); }));

      const code = input(e.code || base.draw.toString(), () => {}, 'area');
      code.oninput = null; code.rows = 14; code.style.fontFamily = 'monospace';
      body.append(el('h4', {textContent: 'Drawing code (colours, shapes, maths, messages)'}), code,
        btn('Keep this code', () => { try { compile(code.value, base); e.code = code.value; save(); alert('Code kept. Press "Apply and reload".'); } catch (err) { alert('Code error: ' + err.message); } }),
        btn('Original code', () => { delete e.code; save(); show(); }));
    }
    const add = from => {
      let n = 1; while (all().includes(`new${n}.webp`)) n++;
      const k = `new${n}.webp`, cur = E.added.find(a => a.key === key);
      const after = E.figs[key]?.removed ? KEYS.find(x => !E.figs[x]?.removed) : key;
      E.added.push({key: k, from: from === 'copy' ? (cur ? cur.from : key) : 'plot', formula: from === 'copy' ? cur?.formula : undefined, after});
      if (from === 'copy') E.figs[k] = JSON.parse(JSON.stringify({...E.figs[key], removed: false}));
      key = k; save(); show();
    };
    const remove = () => {
      const i = E.added.findIndex(a => a.key === key);
      if (i < 0) { (E.figs[key] ??= {}).removed = !E.figs[key].removed; }
      else {
        const gone = E.added.splice(i, 1)[0];
        E.added.forEach(a => { if (a.after === gone.key) a.after = gone.after; });
        delete E.figs[key]; key = KEYS[0];
      }
      save(); show();
    };
    async function download() {
      const json = JSON.stringify(E).replace(/</g, '\\u003c');
      try {
        const res = await fetch(scriptURL, {cache: 'no-store'}); if (!res.ok) throw new Error(res.status);
        const src = (await res.text()).replace(/\/\*EDITS\*\/[\s\S]*?\/\*END\*\//, () => '/*EDITS*/' + json + '/*END*/');
        const a = el('a', {href: URL.createObjectURL(new Blob([src], {type: 'text/javascript'})), download: scriptURL.split(/[?#]/)[0].split('/').pop()});
        document.body.append(a); a.click(); a.remove();
      } catch (err) {
        prompt('Could not read this script file. Copy this text and put it between /*EDITS*/ and /*END*/ in the JS file:', json);
      }
    }
    picker.onchange = () => { key = picker.value; show(); };
    box.append(el('b', {textContent: 'Figure editor'}), picker,
      btn('Remove / restore', remove), btn('Duplicate', () => add('copy')), btn('+ New formula figure', () => add('plot')), el('br'),
      btn('Apply and reload', () => { if (save()) location.reload(); }), btn('Download updated JS', download),
      btn('Discard my edits', () => { if (confirm('Discard all edits not yet saved in the JS file?')) { try { localStorage.removeItem(STORE); } catch (err) {} location.reload(); } }),
      body);
    box.hidden = true;
    document.body.append(box, toggle);
    show();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', panel); else panel();
})();
