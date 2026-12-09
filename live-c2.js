/* Chapter 2 — Calculus: interactive versions of the figures. */
(() => {
const {C, f2, f3} = LF, F = LF.fig;
const integ = (f, a, b, n = 800) => { if (b <= a) return 0; const h = (b - a) / n; let s = f(a) + f(b); for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * h); return s * h / 3; };
const area = (g, f, a, b, fill, n = 200) => { const pts = [[a, 0]]; for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; pts.push([x, f(x)]); } pts.push([b, 0]); g.path(pts, null, 0, [], fill, true); };
const gamma = z => { if (z < .5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z)); z -= 1; const c = [.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; let x = c[0]; for (let i = 1; i < 9; i++) x += c[i] / (z + i); const t = z + 7.5; return Math.sqrt(2 * Math.PI) * Math.pow(t, z + .5) * Math.exp(-t) * x; };

/* 2.3 FTC */
F['image36.webp'] = {
  title: 'Interactive: the Fundamental Theorem of Calculus',
  note: 'Move x. Top: the area A(x) under f from a to x. Bottom: the graph of A, with its tangent at x. The tangent’s slope always equals the height f(x) — until f has a jump, where A gets a corner and A′ does not exist.',
  params: [{id: 'f', label: 'f', type: 'select', options: [['c', 'continuous'], ['j', 'jump at c = 2']], val: 'c'}, {id: 'x', label: 'x', min: .2, max: 3.8, step: .01, val: 1.5, fmt: f2}],
  anim: {id: 'x', from: .2, to: 3.8, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const f = p.f === 'c' ? (t => 1 + .5 * Math.sin(1.5 * t)) : (t => t < 2 ? .8 : 1.8), A = x => p.f === 'c' ? integ(f, 0, x) : (x < 2 ? .8 * x : 1.6 + 1.8 * (x - 2)), x = p.x, H = g.H / 2;
    g.panel(-.2, 4.2, -.2, 2.2, 0, 0, g.W, H); g.axes({ticks: false}); area(g, f, 0, x, 'rgba(46,109,180,.25)'); g.fn(f, C.navy, 2.5, [], 0, p.f === 'c' ? 4 : 1.999); if (p.f === 'j') { g.fn(f, C.navy, 2.5, [], 2, 4); } g.line(x, 0, x, f(x), C.orange, 2); g.label('f and the area A(x)', 8, 6, C.navy);
    g.panel(-.2, 4.2, -.3, 6.4, 0, H, g.W, H); g.axes({ticks: false}); g.fn(A, C.purple, 2.5, [], 0, 4);
    const dl = (A(x) - A(x - .01)) / .01, dr = (A(x + .01) - A(x)) / .01; g.line(x - .7, A(x) - .7 * dr, x + .7, A(x) + .7 * dr, C.orange, 2); g.dot(x, A(x), C.orange, 5); g.label('A(x) and its tangent', 8, H + 6, C.purple);
    return `A(${f2(x)}) = ${f3(A(x))}; slope of A here ≈ ${f3((dl + dr) / 2)}; f(x) = ${f3(f(x))}.` + (p.f === 'j' && Math.abs(x - 2) < .03 ? ' At c = 2 the slope jumps from 0.8 to 1.8: A′(2) does not exist.' : Math.abs(dl - dr) < .02 ? '  A′ = f ✔' : '');
  }
};

/* 2.4 MVT for integrals */
F['image38.webp'] = {
  title: 'Interactive: Mean Value Theorem for integrals',
  note: 'Change the curve. The dashed rectangle of height f_avg has exactly the same area as the region under f. For a continuous f the graph actually reaches that height at some c. The step function averages 1/2 but never equals it.',
  params: [{id: 'f', label: 'f', type: 'select', options: [['c', 'continuous'], ['s', 'step: 0 then 1']], val: 'c'}, {id: 'k', label: 'Shape', min: -1, max: 1, step: .01, val: .4, fmt: f2}],
  anim: {id: 'k', from: -1, to: 1, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    const k = p.k, f = p.f === 'c' ? (x => 1 + k * Math.sin(2 * x) + .3 * x) : (x => x < 1 ? 0 : 1), a = 0, b = 2, I = integ(f, a, b, 2000), avg = I / (b - a);
    g.view(-.2, 2.3, -.5, 2.6); g.axes(); area(g, f, a, b, 'rgba(46,109,180,.22)', 400);
    g.rect(a, 0, b - a, avg, null, C.orange); g.line(a, avg, b, avg, C.orange, 2, [6, 4]);
    if (p.f === 'c') { g.fn(f, C.navy, 2.5, [], a, b); const cs = []; for (let i = 0; i < 400; i++) { const x1 = a + 2 * i / 400, x2 = x1 + 2 / 400; if ((f(x1) - avg) * (f(x2) - avg) <= 0) cs.push((x1 + x2) / 2); } cs.forEach(c => g.dot(c, avg, C.green, 6)); return `∫ f = ${f3(I)}, f_avg = ${f3(avg)}; f(c) = f_avg at c = ${cs.map(f2).join(', ')}.`; }
    g.line(0, 0, .999, 0, C.navy, 3); g.line(1, 1, 2, 1, C.navy, 3); g.dot(1, 0, C.navy, 4, true); g.dot(1, 1, C.navy, 4);
    return '∫ f = 1, f_avg = 1/2, but f only takes the values 0 and 1: no c with f(c) = 1/2. Continuity is essential.';
  }
};

/* 2.6 Gamma */
F['image40.webp'] = {
  title: 'Interactive: Γ(n) as an area',
  note: 'Γ(n) = ∫₀^∞ x^(n−1) e^(−x) dx is the area under the curve. Slide n: at whole numbers the area is (n − 1)!. As n drops to 0 the curve shoots up near x = 0 like 1/x and the area becomes infinite.',
  params: [{id: 'n', label: 'n', min: .05, max: 5, step: .01, val: 3, fmt: f2}],
  anim: {id: 'n', from: .05, to: 5, dur: 8000, mode: 'bounce'},
  draw(g, p) {
    const n = p.n, f = x => Math.pow(x, n - 1) * Math.exp(-x); g.view(-.3, 10, -.1, Math.max(1.2, Math.min(5, f(Math.max(n - 1, .02)) * 1.25))); g.axes();
    area(g, x => Math.min(f(Math.max(x, 1e-4)), g.y1 * 3), 1e-4, 10, n < 1 ? 'rgba(192,57,43,.18)' : 'rgba(26,152,80,.2)', 600); g.fn(x => f(x), C.navy, 2.5, [], 1e-3, 10);
    const G = gamma(n), whole = Math.abs(n - Math.round(n)) < .005;
    return `n = ${f2(n)}: Γ(n) = ${G.toFixed(4)}` + (whole ? ` = ${Math.round(n) - 1}! ✔` : '') + (n < .3 ? ' — growing without bound as n → 0 (the integral diverges at n = 0).' : '') + (Math.abs(n - .5) < .006 ? ' = √π' : '');
  }
};

/* 2.6 Beta */
F['image42.webp'] = {
  title: 'Interactive: B(m, n) and its symmetry',
  note: 'B(m, n) = ∫₀¹ x^(m−1)(1 − x)^(n−1) dx. Swap m and n and the curve is mirrored (x ↔ 1 − x), so the area stays the same. Push m towards 0 and the curve blows up at x = 0: B(0, n) does not exist.',
  params: [{id: 'm', label: 'm', min: .1, max: 6, step: .05, val: 2, fmt: f2}, {id: 'n', label: 'n', min: .1, max: 6, step: .05, val: 3, fmt: f2}],
  anim: {id: 'm', from: .1, to: 6, dur: 8000, mode: 'bounce'},
  draw(g, p) {
    const {m, n} = p, f = x => Math.pow(x, m - 1) * Math.pow(1 - x, n - 1), h = x => Math.pow(x, n - 1) * Math.pow(1 - x, m - 1);
    let mx = 0; for (let i = 1; i < 200; i++) mx = Math.max(mx, f(i / 200)); g.view(-.05, 1.05, -.02, Math.min(4, mx * 1.3 + .05)); g.axes({step: .2});
    area(g, x => Math.min(f(x), g.y1 * 2), 1e-4, 1 - 1e-4, 'rgba(26,152,80,.2)', 400); g.fn(f, C.green, 2.5, [], 1e-3, 1 - 1e-3); g.fn(h, C.blue, 2, [6, 4], 1e-3, 1 - 1e-3);
    const B = gamma(m) * gamma(n) / gamma(m + n);
    return `B(${f2(m)}, ${f2(n)}) = Γ(m)Γ(n)/Γ(m+n) = ${B.toFixed(5)} = B(${f2(n)}, ${f2(m)}) (blue dashed, mirror image).` + (m < .3 || n < .3 ? ' A parameter near 0 makes the area blow up.' : '');
  }
};

/* 2.7 Arc length */
F['image44.webp'] = {
  title: 'Interactive: arc length from chords',
  note: 'Replace the curve y = sin x + x/2 on [0, 2π] by n straight chords. Each chord is the hypotenuse √(Δx² + Δy²). As n grows the total length approaches the integral ∫√(1 + y′²) dx.',
  params: [{id: 'n', label: 'Chords n', min: 1, max: 60, step: 1, val: 4}],
  anim: {id: 'n', from: 1, to: 60, dur: 8000, mode: 'bounce'},
  draw(g, p) {
    const n = Math.round(p.n), f = x => Math.sin(x) + x / 2, df = x => Math.cos(x) + .5, a = 0, b = 2 * Math.PI;
    g.view(-.3, 6.6, -1, 4.4); g.axes(); g.fn(f, C.navy, 2.5, [], a, b);
    let L = 0; const pts = []; for (let i = 0; i <= n; i++) pts.push([a + (b - a) * i / n, f(a + (b - a) * i / n)]);
    for (let i = 0; i < n; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[i + 1]; L += Math.hypot(x2 - x1, y2 - y1); if (n <= 8) { g.line(x1, y1, x2, y1, C.grey, 1, [3, 3]); g.line(x2, y1, x2, y2, C.grey, 1, [3, 3]); } }
    g.path(pts, C.orange, 2.5); pts.forEach(q => g.dot(q[0], q[1], C.orange, 3));
    const ex = integ(x => Math.sqrt(1 + df(x) ** 2), a, b, 2000);
    return `${n} chord${n > 1 ? 's' : ''}: total length ${L.toFixed(5)}  vs  exact ∫√(1 + y′²) dx = ${ex.toFixed(5)}  (error ${(ex - L).toExponential(2)}).`;
  }
};

/* 2.8 Hyperbolic */
F['image46.webp'] = {
  title: 'Interactive: (cosh t, sinh t) on the hyperbola',
  note: 'Move t. Like (cos t, sin t) on the circle, the point (cosh t, sinh t) runs along the hyperbola x² − y² = 1, and the shaded sector from the origin has area t/2. Switch to compare with the circle.',
  params: [{id: 'm', label: 'Curve', type: 'select', options: [['h', 'hyperbola x² − y² = 1'], ['c', 'circle x² + y² = 1']], val: 'h'}, {id: 't', label: 't', min: -2, max: 2, step: .01, val: 1, fmt: f2}],
  anim: {id: 't', from: -2, to: 2, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const t = p.t, hy = p.m === 'h', X = s => hy ? Math.cosh(s) : Math.cos(s), Y = s => hy ? Math.sinh(s) : Math.sin(s);
    g.eq(1.2, 0, 2.6); g.axes({step: 1, stepY: 1});
    const sec = [[0, 0]]; for (let i = 0; i <= 80; i++) { const s = t * i / 80; sec.push([X(s), Y(s)]); } g.path(sec, null, 0, [], 'rgba(46,109,180,.25)', true);
    const cur = []; for (let i = 0; i <= 300; i++) { const s = hy ? -2.2 + 4.4 * i / 300 : 2 * Math.PI * i / 300; cur.push([X(s), Y(s)]); } g.path(cur, C.navy, 2.5);
    if (hy) { g.line(-1, -1, 4, 4, C.grey, 1, [4, 4]); g.line(-1, 1, 4, -4, C.grey, 1, [4, 4]); }
    const x = X(t), y = Y(t); g.line(0, 0, x, y, C.orange, 2); g.line(x, 0, x, y, C.green, 2, [4, 3]); g.dot(x, y, C.orange, 6);
    return hy ? `cosh t = ${f3(x)}, sinh t = ${f3(y)}; cosh² − sinh² = ${f3(x * x - y * y)}; shaded area = t/2 = ${f3(t / 2)}.` : `cos t = ${f3(x)}, sin t = ${f3(y)}; cos² + sin² = ${f3(x * x + y * y)}; sector area = t/2 = ${f3(t / 2)}.`;
  }
};

/* 2.13 Subtangent and subnormal */
F['image54.webp'] = {
  title: 'Interactive: subtangent TM and subnormal MN',
  note: 'Drag P along the curve. The tangent meets the x-axis at T, the normal at N, and M is the foot of the ordinate. Watch TM = y/(dy/dx) (orange) and MN = y·dy/dx (green). For the parabola y² = 4x the subnormal is always 2.',
  params: [{id: 'c', label: 'Curve', type: 'select', options: [['p', 'parabola y = 2√x  (y² = 4x)'], ['e', 'y = eˣ/3'], ['s', 'y = 1.5 + sin x']], val: 'p'}, {id: 'x', label: 'x of P', min: .3, max: 4, step: .01, val: 2, fmt: f2}],
  anim: {id: 'x', from: .3, to: 4, dur: 7000, mode: 'bounce'},
  drag: [{at: p => { const f = {p: x => 2 * Math.sqrt(x), e: x => Math.exp(x) / 3, s: x => 1.5 + Math.sin(x)}[p.c]; return [p.x, f(p.x)]; }, set: (p, x) => { p.x = Math.max(.3, Math.min(4, +x.toFixed(2))); }}],
  draw(g, p) {
    const f = {p: x => 2 * Math.sqrt(x), e: x => Math.exp(x) / 3, s: x => 1.5 + Math.sin(x)}[p.c], x = p.x, y = f(x), d = (f(x + 1e-5) - f(x - 1e-5)) / 2e-5;
    const T = x - y / d, N = x + y * d; g.view(Math.min(-1, T - .5), Math.max(6, N + .5), -.8, Math.max(5, y + 1)); g.axes(); g.fn(f, C.navy, 2.5, [], p.c === 'p' ? 0 : g.x0, g.x1);
    g.line(T, 0, x, y, C.orange, 1.5); g.line(x, y, N, 0, C.green, 1.5); g.line(x, 0, x, y, C.ink, 1.5, [4, 3]);
    g.line(T, 0, x, 0, C.orange, 5); g.line(x, 0, N, 0, C.green, 5);
    [[T, 'T', C.orange], [x, 'M', C.ink], [N, 'N', C.green]].forEach(([u, s, c]) => { g.dot(u, 0, c, 4); g.text(s, u, 0, c, 'center', 'top', 0, 6); }); g.dot(x, y, C.navy, 5); g.text('P', x, y, C.navy, 'left', 'bottom', 6, -4);
    return `y = ${f3(y)}, dy/dx = ${f3(d)}  →  subtangent TM = ${f3(Math.abs(y / d))}, subnormal MN = ${f3(Math.abs(y * d))}.`;
  }
};

/* 2.15 Quadric surfaces (3D) */
F['image58.webp'] = {
  title: 'Interactive: quadric surfaces in 3D',
  note: 'Pick a surface and drag the picture to turn it. The orange curve is the horizontal slice at height z = k: move k to see how the traces (ellipses, hyperbolas, empty) identify each surface.',
  orbit: {az: .7, el: .35},
  params: [{id: 's', label: 'Surface', type: 'select', options: [['par', 'circular paraboloid z = x² + y²'], ['ell', 'ellipsoid x² + y²/2 + z² = 1'], ['cone', 'cone z² = x² + y²'], ['sad', 'hyperbolic paraboloid z = x² − y²'], ['h1', 'hyperboloid of one sheet x² + y² − z² = 1'], ['h2', 'hyperboloid of two sheets z² − x² − y² = 1']], val: 'h1'}, {id: 'k', label: 'Slice height k', min: -1.4, max: 1.4, step: .01, val: .5, fmt: f2}],
  anim: {id: 'k', from: -1.4, to: 1.4, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    g.cam(p._az ?? .7, p._el ?? .35, .42); g.axes3(1.7);
    const S = p.s, grid = (fn, U, V, nu = 16, nv = 16, col = C.blue) => { for (let i = 0; i <= nu; i++) { const pts = []; for (let j = 0; j <= 40; j++) { const q = fn(U[0] + (U[1] - U[0]) * i / nu, V[0] + (V[1] - V[0]) * j / 40); if (q) pts.push(q); } g.path3(pts, col, .8); } for (let j = 0; j <= nv; j++) { const pts = []; for (let i = 0; i <= 40; i++) { const q = fn(U[0] + (U[1] - U[0]) * i / 40, V[0] + (V[1] - V[0]) * j / nv); if (q) pts.push(q); } g.path3(pts, col, .8); } };
    const tw = 2 * Math.PI, k = p.k; let slice = null, kind = '';
    if (S === 'par') { grid((r, t) => [r * Math.cos(t), r * Math.sin(t), r * r], [0, 1.2], [0, tw]); if (k > 0) slice = Math.sqrt(k); kind = k > 0 ? 'circle' : k === 0 ? 'a point' : 'empty'; }
    if (S === 'ell') { grid((u, t) => [Math.sin(u) * Math.cos(t), Math.SQRT2 * Math.sin(u) * Math.sin(t), Math.cos(u)], [0, Math.PI], [0, tw]); if (Math.abs(k) < 1) slice = [Math.sqrt(1 - k * k), Math.SQRT2 * Math.sqrt(1 - k * k)]; kind = Math.abs(k) < 1 ? 'ellipse' : 'empty'; }
    if (S === 'cone') { grid((z, t) => [z * Math.cos(t), z * Math.sin(t), z], [-1.3, 1.3], [0, tw]); slice = Math.abs(k); kind = k ? 'circle' : 'a point (the vertex)'; }
    if (S === 'sad') { grid((x, y) => [x, y, x * x - y * y], [-1, 1], [-1, 1], 14, 14); kind = k > 0 ? 'hyperbola opening along x' : k < 0 ? 'hyperbola opening along y' : 'two crossing lines'; }
    if (S === 'h1') { grid((z, t) => [Math.cosh(z) * Math.cos(t), Math.cosh(z) * Math.sin(t), Math.sinh(z)], [-1.1, 1.1], [0, tw]); slice = Math.sqrt(1 + k * k); kind = 'circle (never empty: one connected sheet)'; }
    if (S === 'h2') { grid((r, t) => [Math.sinh(r) * Math.cos(t), Math.sinh(r) * Math.sin(t), Math.cosh(r)], [0, 1.1], [0, tw]); grid((r, t) => [Math.sinh(r) * Math.cos(t), Math.sinh(r) * Math.sin(t), -Math.cosh(r)], [0, 1.1], [0, tw]); if (Math.abs(k) >= 1) slice = Math.sqrt(k * k - 1); kind = Math.abs(k) >= 1 ? 'circle' : 'empty (the gap between the two sheets)'; }
    if (slice !== null) { const [a, b] = Array.isArray(slice) ? slice : [slice, slice], pts = []; for (let i = 0; i <= 80; i++) { const t = tw * i / 80; pts.push([a * Math.cos(t), b * Math.sin(t), k]); } g.path3(pts, C.orange, 3); }
    if (S === 'sad') { for (const sg of [1, -1]) { const pts = []; for (let i = -40; i <= 40; i++) { const u = i / 40 * 1.2; let x, y; if (k > 0) { x = sg * Math.sqrt(k) * Math.cosh(u); y = Math.sqrt(k) * Math.sinh(u); } else if (k < 0) { y = sg * Math.sqrt(-k) * Math.cosh(u); x = Math.sqrt(-k) * Math.sinh(u); } else { x = u; y = sg * u; } if (Math.abs(x) <= 1.05 && Math.abs(y) <= 1.05) pts.push([x, y, k]); } g.path3(pts, C.orange, 3); } }
    return `Slice z = ${f2(k)}: ${kind}. Drag the picture to rotate it.`;
  }
};
})();
