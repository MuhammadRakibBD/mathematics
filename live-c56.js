/* Chapters 5–6 — Abstract Algebra and Topology: interactive versions of the figures. */
(() => {
const {C, f2, f3} = LF, F = LF.fig, sub = LF.sub;
const clock = (g, n, R = 1) => k => [R * Math.sin(2 * Math.PI * k / n), R * Math.cos(2 * Math.PI * k / n)];

/* 5.3 Subgroup test on a clock */
const SETS = [['0,4,8', 'H = {0, 4, 8}'], ['0,3,6,9', 'H = {0, 3, 6, 9}'], ['0,6', 'H = {0, 6}'], ['0,2,4,6,8,10', 'H = {0, 2, 4, 6, 8, 10}'], ['0,1,2', 'K = {0, 1, 2}'], ['0,4,8,1', 'K = {0, 1, 4, 8}'], ['4,8', 'K = {4, 8}']];
F['image116.webp'] = {
  title: 'Interactive: the one-step subgroup test in (ℤ₁₂, +)',
  note: 'Choose a subset. Play runs through every pair (a, b) and checks whether a − b lands back in the set (green arrow) or escapes (red). One failure is enough to show it is not a subgroup.',
  params: [{id: 'S', label: 'Subset', type: 'select', options: SETS, val: '0,4,8'}, {id: 'i', label: 'Pair', min: 0, max: 1, step: .001, val: 0, fmt: v => ''}],
  anim: {id: 'i', from: 0, to: 1, dur: 8000, mode: 'loop'},
  draw(g, p) {
    const n = 12, S = p.S.split(',').map(Number), inS = k => S.includes(((k % n) + n) % n), pos = clock(g, n); g.eq(0, 0, 1.3);
    g.ctx.beginPath(); g.ctx.arc(g.X(0), g.Y(0), g.sx, 0, 7); g.st('#c3cfdd', 2); g.ctx.stroke();
    const pairs = []; S.forEach(a => S.forEach(b => pairs.push([a, b]))); const fails = pairs.filter(([a, b]) => !inS(a - b));
    const [a, b] = pairs[Math.min(pairs.length - 1, Math.floor(p.i * pairs.length))], d = ((a - b) % n + n) % n, ok = inS(d);
    for (let k = 0; k < n; k++) { const [x, y] = pos(k); g.dot(x, y, inS(k) ? C.navy : '#dde4ee', 15); g.text(String(k), x, y, inS(k) ? '#fff' : C.ink, 'center'); }
    const A = pos(a), D = pos(d); g.arrow(A[0] * .82, A[1] * .82, D[0] * .82, D[1] * .82, ok ? C.green : C.red, 3);
    return `${a} − ${b} = ${a - b} ≡ ${d} ${ok ? '∈' : '∉'} set. ` + (fails.length ? `Fails (e.g. ${fails[0][0]} − ${fails[0][1]} ≡ ${((fails[0][0] - fails[0][1]) % n + n) % n}): not a subgroup.` : `All ${pairs.length} pairs pass: a subgroup of ℤ₁₂ ✔`);
  }
};

/* 5.6 Lagrange */
F['image118.webp'] = {
  title: 'Interactive: Lagrange — cosets tile the group',
  note: 'Pick n and a subgroup H = ⟨d⟩ of ℤₙ (d a divisor of n). Its cosets k + H (one colour each) have the same size and never overlap, so they split G into equal pieces: |G| = [G : H] · |H|, and |H| divides |G|.',
  params: [{id: 'n', label: 'n', min: 4, max: 24, step: 1, val: 12}, {id: 'j', label: 'Subgroup', min: 0, max: 1, step: .001, val: .3, fmt: v => ''}],
  anim: {id: 'j', from: 0, to: 1, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const n = Math.round(p.n), divs = []; for (let d = 1; d <= n; d++) if (n % d === 0) divs.push(d); const d = divs[Math.min(divs.length - 1, Math.floor(p.j * divs.length))], H = n / d;
    const pal = [C.blue, C.orange, C.green, C.purple, C.teal, C.red, '#8c6d1f', '#d35400', '#2c3e50', '#16a085', '#7f8c8d', '#c0392b'];
    const pos = clock(g, n); g.eq(0, 0, 1.3); g.ctx.beginPath(); g.ctx.arc(g.X(0), g.Y(0), g.sx, 0, 7); g.st('#e1e7ef', 2); g.ctx.stroke();
    for (let c = 0; c < d && d <= 12; c++) { const pts = []; for (let k = c; k < n; k += d) pts.push(pos(k)); if (pts.length > 2) g.path(pts, pal[c % 12], 1.5, [], null, true); else if (pts.length === 2) g.line(...pts[0], ...pts[1], pal[c % 12], 1.5); }
    for (let k = 0; k < n; k++) { const [x, y] = pos(k); g.dot(x, y, pal[(k % d) % 12], n > 16 ? 10 : 13); g.text(String(k), x, y, '#fff', 'center'); }
    return `H = ⟨${d}⟩ has |H| = ${H}; there are [G : H] = ${d} cosets, so |G| = ${d} × ${H} = ${n}. Divisors of ${n}: ${divs.join(', ')} — no other subgroup orders are possible.`;
  }
};

/* 6.1 Topology on {a, b, c} */
const SUBS = ['a', 'b', 'c', 'ab', 'ac', 'bc'];
F['image120.webp'] = {
  title: 'Interactive: build a topology on X = {a, b, c}',
  note: 'Tick which subsets are open (X and ∅ always are). The checker looks for a missing union or intersection. Try {a}, {a, b} (a topology), then {a}, {b} (missing union) or {a, b}, {b, c} (missing intersection).',
  params: SUBS.map(s => ({id: s, label: '{' + s.split('').join(', ') + '}', type: 'check', val: s === 'a' || s === 'ab'})),
  draw(g, p) {
    const open = new Set(['', 'abc', ...SUBS.filter(s => p[s])]), norm = s => [...new Set(s)].sort().join(''), un = (a, b) => norm(a + b), it = (a, b) => [...a].filter(x => b.includes(x)).join('');
    let miss = ''; for (const a of open) for (const b of open) { if (!open.has(un(a, b))) { miss = miss || `{${[...a].join(', ')}} ∪ {${[...b].join(', ')}} = {${[...un(a, b)].join(', ')}} is missing (unions)`; } if (!open.has(it(a, b))) { miss = miss || `{${[...a].join(', ')}} ∩ {${[...b].join(', ')}} = {${[...it(a, b)].join(', ') || '∅'}} is missing (intersections)`; } }
    g.eq(0, 0, 1.4); const P = {a: [-.8, -.3], b: [0, .5], c: [.8, -.3]};
    const pal = {a: C.blue, b: C.orange, c: C.green, ab: C.purple, ac: C.teal, bc: C.red};
    SUBS.filter(s => p[s]).forEach((s, i) => { const pts = [...s].map(x => P[x]), cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cy = pts.reduce((a, q) => a + q[1], 0) / pts.length, rx = s.length === 1 ? .3 : .75, ry = s.length === 1 ? .3 : .42, ang = s.length === 2 ? Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]) : 0;
      g.ctx.save(); g.ctx.translate(g.X(cx), g.Y(cy)); g.ctx.rotate(-ang); g.ctx.beginPath(); g.ctx.ellipse(0, 0, (rx + i * .04) * g.sx, (ry + i * .04) * g.sx, 0, 0, 7); g.ctx.fillStyle = pal[s] + '22'; g.ctx.fill(); g.st(pal[s], 2); g.ctx.stroke(); g.ctx.restore(); });
    g.ctx.beginPath(); g.ctx.ellipse(g.X(0), g.Y(.05), 1.35 * g.sx, .95 * g.sx, 0, 0, 7); g.st(C.ink, 1.5, [5, 4]); g.ctx.stroke();
    Object.entries(P).forEach(([k, [x, y]]) => { g.dot(x, y, C.ink, 5); g.text(k, x, y, C.ink, 'center', 'top', 0, 8); });
    return `τ = {∅, X${[...open].filter(s => s && s !== 'abc').map(s => ', {' + [...s].join(', ') + '}').join('')}} → ` + (miss ? 'not a topology: ' + miss + '.' : 'a topology ✔ (closed under unions and finite intersections).');
  }
};

/* 6.3 Base: discs fill an open set */
F['image122.webp'] = {
  title: 'Interactive: an open set is a union of discs',
  note: 'Drag x inside the open set G: the largest disc around x that still fits is shown. Play adds more and more such discs; together they fill G exactly, which is why open discs form a base. (The boundary is never reached, because G is open.)',
  params: [{id: 'k', label: 'Discs used', min: 1, max: 400, step: 1, val: 60}],
  anim: {id: 'k', from: 1, to: 400, dur: 7000, mode: 'bounce'},
  init(p) { p.px = .3; p.py = .2; },
  drag: [{at: p => [p.px, p.py], set: (p, x, y) => { p.px = +x.toFixed(2); p.py = +y.toFixed(2); }}],
  draw(g, p) {
    const inG = (x, y) => (x / 1.4) ** 2 + (y / .9) ** 2 + .25 * Math.sin(3 * x) * y < 1;
    const dist = (x, y) => { let r = 0; while (r < 2) { let ok = true; for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * Math.PI; if (!inG(x + r * Math.cos(a), y + r * Math.sin(a))) { ok = false; break; } } if (!ok) break; r += .01; } return Math.max(0, r - .01); };
    g.eq(0, 0, 1.6); const bd = []; for (let i = 0; i <= 360; i++) { const a = i / 360 * 2 * Math.PI; let r = 0; while (inG(r * Math.cos(a), r * Math.sin(a)) && r < 3) r += .005; bd.push([r * Math.cos(a), r * Math.sin(a)]); }
    g.path(bd, C.navy, 2, [6, 4], 'rgba(46,109,180,.06)', true);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const K = Math.round(p.k);
    for (let i = 0; i < K; i++) { const x = -1.5 + 3 * rnd(), y = -1 + 2 * rnd(); if (!inG(x, y)) continue; const r = dist(x, y); g.ctx.beginPath(); g.ctx.arc(g.X(x), g.Y(y), r * g.sx, 0, 7); g.ctx.fillStyle = 'rgba(26,152,80,.12)'; g.ctx.fill(); }
    const ins = inG(p.px, p.py), r = ins ? dist(p.px, p.py) : 0; if (ins) { g.ctx.beginPath(); g.ctx.arc(g.X(p.px), g.Y(p.py), r * g.sx, 0, 7); g.st(C.orange, 2.5); g.ctx.stroke(); }
    g.dot(p.px, p.py, ins ? C.orange : C.red, 5);
    return ins ? `x is in G; the disc of radius ${f3(r)} around x fits inside G. Every point has such a disc, so G = ⋃ of its discs.` : 'x is outside G — drag it back in.';
  }
};

/* 6.4 Local base */
F['image124.webp'] = {
  title: 'Interactive: a local base of shrinking balls',
  note: 'Drag x inside the open set U and raise n. The balls B(x, 1/n) shrink; eventually one fits inside U (green). That is what a local base at x does: inside every open set around x sits one of its members. Move x near the edge of U and you need a bigger n.',
  params: [{id: 'n', label: 'n', min: 1, max: 30, step: 1, val: 2}],
  anim: {id: 'n', from: 1, to: 30, dur: 6000, mode: 'bounce'},
  init(p) { p.px = .6; p.py = .1; },
  drag: [{at: p => [p.px, p.py], set: (p, x, y) => { p.px = +x.toFixed(2); p.py = +y.toFixed(2); }}],
  draw(g, p) {
    const inU = (x, y) => (x / 1.3) ** 2 + (y / .8) ** 2 < 1, n = Math.round(p.n); g.eq(0, 0, 1.5);
    g.ctx.beginPath(); g.ctx.ellipse(g.X(0), g.Y(0), 1.3 * g.sx, .8 * g.sx, 0, 0, 7); g.ctx.fillStyle = 'rgba(46,109,180,.08)'; g.ctx.fill(); g.st(C.navy, 2, [6, 4]); g.ctx.stroke(); g.text('U', -1.1, .7, C.navy);
    const fits = r => { for (let i = 0; i < 48; i++) { const a = i / 48 * 2 * Math.PI; if (!inU(p.px + r * Math.cos(a), p.py + r * Math.sin(a))) return false; } return true; };
    let first = 0; for (let k = 1; k <= 200; k++) if (fits(1 / k)) { first = k; break; }
    for (let k = 1; k <= n; k++) { const ok = fits(1 / k); g.ctx.beginPath(); g.ctx.arc(g.X(p.px), g.Y(p.py), g.sx / k, 0, 7); g.st(ok ? C.green : 'rgba(192,57,43,.5)', k === n ? 2.5 : 1); g.ctx.stroke(); }
    g.dot(p.px, p.py, C.orange, 5);
    return inU(p.px, p.py) ? `B(x, 1/${n}) ${fits(1 / n) ? 'fits inside U ✔' : 'still sticks out of U'}; the first one that fits is B(x, 1/${first}).` : 'x is outside U — drag it inside.';
  }
};

/* 6.6 Continuity at a point (open sets) */
F['image126.webp'] = {
  title: 'Interactive: continuity with open sets — H first, then G',
  note: 'An open set H around f(x) is given (orange band). Shrink the open set G = (x − δ, x + δ) (blue) until f(G) ⊆ H. For the continuous function some G always works; for the step function at 0, every G contains points mapped to 0 ∉ H.',
  params: [{id: 'f', label: 'f', type: 'select', options: [['c', 'continuous  f(t) = 1 + t/2 + sin t / 3'], ['s', 'step: 0 for t < 0, 1 for t ≥ 0']], val: 's'}, {id: 'h', label: 'Size of H, h', min: .05, max: 1, step: .01, val: .5, fmt: f2}, {id: 'd', label: 'δ', min: .01, max: 1.5, step: .01, val: .6, fmt: f2}],
  anim: {id: 'd', from: 1.5, to: .01, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    const f = p.f === 'c' ? (t => 1 + t / 2 + Math.sin(t) / 3) : (t => t < 0 ? 0 : 1), y0 = f(0); g.view(-2, 2, -.6, 2.3); g.axes();
    g.rect(g.x0, y0 - p.h, g.x1 - g.x0, 2 * p.h, 'rgba(230,126,34,.15)'); g.rect(-p.d, g.y0, 2 * p.d, g.y1 - g.y0, 'rgba(46,109,180,.12)');
    if (p.f === 'c') g.fn(f, C.navy, 2.5); else { g.line(-2, 0, -.001, 0, C.navy, 2.5); g.line(0, 1, 2, 1, C.navy, 2.5); g.dot(0, 0, C.navy, 4, true); g.dot(0, 1, C.navy, 4); }
    let lo = 1e9, hi = -1e9; for (let i = 0; i <= 400; i++) { const t = -p.d + 2 * p.d * i / 400; if (t === p.d || t === -p.d) continue; const v = f(t); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const ok = lo > y0 - p.h && hi < y0 + p.h; g.line(-1.9, lo, -1.9, hi, ok ? C.green : C.red, 6);
    return `f(G) ⊂ [${f2(lo)}, ${f2(hi)}]; H = (${f2(y0 - p.h)}, ${f2(y0 + p.h)}): f(G) ${ok ? '⊆ H ✔' : '⊄ H ✘'}` + (p.f === 's' && !ok && p.h < 1 ? ' — no δ will ever work: f is not continuous at 0.' : '');
  }
};

/* 6.12 Quotient topology: gluing [0,1] into a circle */
F['image128.webp'] = {
  title: 'Interactive: open sets on the glued circle [0, 1]/(0 ∼ 1)',
  note: 'Choose an arc on the circle (top) and see its preimage in [0, 1] (bottom). The arc is open in the quotient exactly when the preimage is open in [0, 1]. An arc around the glued point is fine; one that contains the glued point only from one side pulls back to a set containing the lonely point 1 (or 0), which is not open.',
  params: [{id: 'T', label: 'Arc type', type: 'select', options: [['around', 'open arc around the glued point'], ['one', 'arc that starts at the glued point (contains it)'], ['away', 'open arc away from the glued point']], val: 'around'}, {id: 'w', label: 'Arc size', min: .05, max: .45, step: .01, val: .15, fmt: f2}],
  anim: {id: 'w', from: .05, to: .45, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    const w = p.w, H = g.H; g.panel(-1.4, 1.4, -1.25, 1.25, g.W * .25, 0, g.W * .5, H * .62);
    g.ctx.beginPath(); g.ctx.arc(g.X(0), g.Y(0), g.sx, 0, 7); g.st('#9aa7b6', 3); g.ctx.stroke();
    const ang = s => Math.PI / 2 - 2 * Math.PI * s, arc = (a, b, col) => { const pts = []; for (let i = 0; i <= 60; i++) { const s = a + (b - a) * i / 60, t = ang(s); pts.push([Math.cos(t), Math.sin(t)]); } g.path(pts, col, 7); };
    let pre, open;
    if (p.T === 'around') { arc(-w, w, C.green); pre = [[0, w, '[', ')'], [1 - w, 1, '(', ']']]; open = true; }
    if (p.T === 'one') { arc(0, w, C.red); pre = [[0, w, '[', ')'], [1, 1, '{', '}']]; open = false; }
    if (p.T === 'away') { arc(.3, .3 + w, C.green); pre = [[.3, .3 + w, '(', ')']]; open = true; }
    g.dot(0, 1, C.orange, 6); g.text('[0] = [1]', 0, 1, C.orange, 'center', 'bottom', 0, -8);
    g.panel(-.08, 1.08, -1, 1, 0, H * .62, g.W, H * .38); g.line(0, 0, 1, 0, '#9aa7b6', 3); g.dot(0, 0, C.orange, 5); g.dot(1, 0, C.orange, 5); g.text('0', 0, 0, C.ink, 'center', 'top', 0, 8); g.text('1', 1, 0, C.ink, 'center', 'top', 0, 8);
    pre.forEach(([a, b, l, r]) => { if (a === b) g.dot(a, 0, C.red, 7); else g.line(a, 0, b, 0, open ? C.green : C.red, 7); });
    return 'q⁻¹(arc) = ' + pre.map(([a, b, l, r]) => a === b ? `{${a}}` : `${l}${f2(a)}, ${f2(b)}${r}`).join(' ∪ ') + (open ? ' — open in [0, 1], so the arc is open ✔' : ' — contains the isolated point 1, not open in [0, 1], so the arc is not open ✘');
  }
};

/* 6.13 Homeomorphism (0,1) → ℝ */
F['image130.webp'] = {
  title: 'Interactive: (0, 1) and ℝ are homeomorphic',
  note: 'Move x in (0, 1): f(x) = tan(π(x − ½)) carries it to the real line (bottom). The map is continuous with a continuous inverse, so both spaces share every topological property — but not length or boundedness, which are metric properties.',
  params: [{id: 'x', label: 'x', min: .01, max: .99, step: .001, val: .7, fmt: f3}],
  anim: {id: 'x', from: .01, to: .99, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const f = x => Math.tan(Math.PI * (x - .5)), H = g.H; g.panel(-.1, 1.1, -1, 1, 0, 0, g.W, H * .35);
    g.line(0, 0, 1, 0, C.navy, 5); g.dot(0, 0, C.navy, 5, true); g.dot(1, 0, C.navy, 5, true); g.text('(0, 1)', .5, .5, C.navy, 'center');
    for (let k = 1; k < 10; k++) g.line(k / 10, -.2, k / 10, .2, C.grey, 1); g.dot(p.x, 0, C.orange, 7);
    const xa = g.X(p.x), ya = g.Y(0);
    g.panel(-12, 12, -1, 1, 0, H * .62, g.W, H * .38); g.line(-12, 0, 12, 0, C.purple, 5); g.text('ℝ (continues forever)', 0, .55, C.purple, 'center');
    for (let k = 1; k < 10; k++) { const v = f(k / 10); if (Math.abs(v) < 12) g.line(v, -.2, v, .2, C.grey, 1); }
    const y = f(p.x), yc = Math.max(-12, Math.min(12, y)); g.dot(yc, 0, C.orange, 7);
    g.ctx.beginPath(); g.ctx.moveTo(xa, ya); g.ctx.lineTo(g.X(yc), g.Y(0)); g.st(C.orange, 1.5, [5, 4]); g.ctx.stroke();
    return `f(${f3(p.x)}) = ${y.toFixed(3)}${Math.abs(y) > 12 ? ' (off screen)' : ''}. Equally spaced ticks in (0, 1) spread out across all of ℝ: same topology, different metric.`;
  }
};
})();
