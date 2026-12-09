/* Chapter 7 — Functional Analysis: interactive versions of the figures. */
(() => {
const {C, f2, f3} = LF, F = LF.fig;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = v => +(+v).toFixed(2);
const dv = (kx, ky, lim = 2.5) => ({at: p => [p[kx], p[ky]], set: (p, x, y) => { p[kx] = r2(clamp(x, -lim, lim)); p[ky] = r2(clamp(y, -lim, lim)); }});
const pn = (v, p) => p >= 20 ? Math.max(...v.map(Math.abs)) : Math.pow(v.reduce((s, x) => s + Math.pow(Math.abs(x), p), 0), 1 / p);
const ball = (g, p, r = 1, c = [0, 0], col = C.blue, fill = 'rgba(46,109,180,.12)', dash = []) => { const pts = []; for (let i = 0; i <= 360; i++) { const t = i / 360 * 2 * Math.PI, u = [Math.cos(t), Math.sin(t)], m = pn(u, p); pts.push([c[0] + r * u[0] / m, c[1] + r * u[1] / m]); } g.path(pts, col, 2, dash, fill, true); };
const pfmt = v => v >= 20 ? '∞' : (+v).toFixed(2);

/* 7.1 Metric axioms */
F['image132.webp'] = {
  title: 'Interactive: testing the metric axioms on ℝ',
  note: 'Pick a candidate distance and move three points x, z, y. The checks below test non-negativity, d = 0 only for equal points, symmetry, and the triangle inequality d(x, y) ≤ d(x, z) + d(z, y). The bars compare the direct distance with the detour.',
  params: [{id: 'd', label: 'd(x, y)', type: 'select', options: [['abs', '|x − y| (a metric)'], ['sq', '(x − y)²'], ['diff', 'x − y'], ['x2', '|x² − y²|'], ['sqrt', '√|x − y| (a metric)']], val: 'sq'}, {id: 'x', label: 'x', min: -2, max: 2, step: .05, val: 0, fmt: f2}, {id: 'z', label: 'z', min: -2, max: 2, step: .05, val: 1, fmt: f2}, {id: 'y', label: 'y', min: -2, max: 2, step: .05, val: 2, fmt: f2}],
  anim: {id: 'z', from: -2, to: 2, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    const d = {abs: (a, b) => Math.abs(a - b), sq: (a, b) => (a - b) ** 2, diff: (a, b) => a - b, x2: (a, b) => Math.abs(a * a - b * b), sqrt: (a, b) => Math.sqrt(Math.abs(a - b))}[p.d], {x, y, z} = p;
    g.view(-2.4, 2.4, -2, 2.2); g.line(-2.4, 1.5, 2.4, 1.5, C.ink, 1.5); [[x, 'x', C.blue], [z, 'z', C.orange], [y, 'y', C.purple]].forEach(([v, s, c]) => { g.dot(v, 1.5, c, 6); g.text(s, v, 1.5, c, 'center', 'bottom', 0, -8); });
    const dxy = d(x, y), det = d(x, z) + d(z, y), sc = 3.6 / Math.max(1, dxy, det);
    g.rect(-2.2, .4, Math.max(0, dxy) * sc, .35, 'rgba(46,109,180,.6)'); g.text('d(x, y) = ' + f2(dxy), -2.2, .95, C.blue);
    g.rect(-2.2, -.5, Math.max(0, d(x, z)) * sc, .35, 'rgba(230,126,34,.6)'); g.rect(-2.2 + Math.max(0, d(x, z)) * sc, -.5, Math.max(0, d(z, y)) * sc, .35, 'rgba(123,63,160,.6)'); g.text('d(x, z) + d(z, y) = ' + f2(det), -2.2, .05, C.orange);
    const nonneg = [d(x, y), d(y, x)].every(v => v >= 0), sym = Math.abs(d(x, y) - d(y, x)) < 1e-9, tri = dxy <= det + 1e-9;
    const ident = p.d === 'x2' ? '✘ (d(1, −1) = 0 with 1 ≠ −1)' : '✔'; const ok = s => s ? '✔' : '✘';
    return `d ≥ 0 ${ok(nonneg)}   d = 0 ⇔ equal ${ident}   symmetric ${ok(sym)}   triangle ${ok(tri)}` + (tri ? '' : ` (here ${f2(dxy)} > ${f2(det)})`);
  }
};

/* 7.2 Balls in different metrics */
F['image134.webp'] = {
  title: 'Interactive: the shape of a ball depends on the metric',
  note: 'Slide p to morph the unit ball of the p-metric: p = 1 gives the taxicab diamond, p = 2 the round disc, p → ∞ the max-metric square. Drag the test point to see whether it is inside, on the boundary (in the closed ball only) or outside.',
  params: [{id: 'p', label: 'p', min: 1, max: 20, step: .05, val: 2, fmt: pfmt}, {id: 'r', label: 'radius r', min: .3, max: 1.5, step: .01, val: 1, fmt: f2}],
  anim: {id: 'p', from: 1, to: 20, dur: 8000, mode: 'bounce'},
  init(p) { p.qx = .7; p.qy = .5; },
  drag: [dv('qx', 'qy', 2)],
  draw(g, p) {
    g.eq(0, 0, 1.7); g.axes({step: .5, stepY: .5}); ball(g, p.p, p.r); [1, 2, 20].forEach(q => ball(g, q, p.r, [0, 0], 'rgba(150,160,175,.5)', null, [3, 3]));
    const d = pn([p.qx, p.qy], p.p), on = Math.abs(d - p.r) < .02; g.dot(0, 0, C.ink, 4); g.dot(p.qx, p.qy, on ? C.orange : d < p.r ? C.green : C.red, 6);
    return `d_p(0, q) = ${f3(d)} with p = ${pfmt(p.p)}: q is ${on ? 'on the sphere — in the closed ball B̄, not in the open ball B' : d < p.r ? 'inside the open ball B(0, r)' : 'outside the ball'}.`;
  }
};

/* 7.3 Cauchy sequence √2 */
F['image136.webp'] = {
  title: 'Interactive: a Cauchy sequence with a missing limit',
  note: 'The decimal approximations 1, 1.4, 1.41, … of √2. Choose ε: after some index N every term stays inside a strip of width ε — the sequence is Cauchy. In ℝ the strip closes on √2; in ℚ that point is missing, so the sequence has no limit there.',
  params: [{id: 'f', label: 'Space', type: 'select', options: [['R', 'ℝ'], ['Q', 'ℚ']], val: 'R'}, {id: 'e', label: 'ε = 10^−k, k', min: 0, max: 6, step: 1, val: 2}],
  anim: {id: 'e', from: 0, to: 6, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const k = Math.round(p.e), eps = Math.pow(10, -k), xs = []; for (let n = 0; n < 12; n++) xs.push(Math.floor(Math.SQRT2 * 10 ** n) / 10 ** n);
    g.view(-.5, 12, 0.95, 1.5, 28); g.axes({step: 1, stepY: .1}); const N = k;
    g.rect(N - .3, Math.SQRT2 - eps, 12.3 - N, eps, 'rgba(230,126,34,.2)'); g.line(N - .3, g.y0, N - .3, g.y1, C.orange, 1, [4, 3]); g.text('N = ' + N, N - .2, g.y1 - .02, C.orange, 'left', 'top');
    xs.forEach((v, n) => g.dot(n, v, n >= N ? C.navy : C.grey, 5));
    if (p.f === 'R') { g.line(-.5, Math.SQRT2, 12, Math.SQRT2, C.green, 1.5, [6, 4]); g.label('√2', g.W - 44, g.Y(Math.SQRT2) - 22, C.green); }
    else { g.line(-.5, Math.SQRT2, 12, Math.SQRT2, C.red, 1, [2, 6]); g.label('√2 ∉ ℚ', g.W - 80, g.Y(Math.SQRT2) - 22, C.red); }
    return `ε = ${eps}: every pair of terms from index N = ${N} on differs by < ε ✔ (Cauchy). ` + (p.f === 'R' ? 'In ℝ the limit √2 exists — ℝ is complete.' : 'In ℚ the limit is missing — ℚ is not complete.');
  }
};

/* 7.5 Cauchy–Schwarz */
F['image137.webp'] = {
  title: 'Interactive: Cauchy–Schwarz as a shadow',
  note: 'Drag the tips of x and y. The orange shadow of x on the line through y has length ‖x‖|cos θ|, which can never exceed ‖x‖. So |⟨x, y⟩| ≤ ‖x‖‖y‖, with equality only when x lines up with y.',
  init(p) { p.xx = 1.2; p.xy = 1.4; p.yx = 2; p.yy = .4; },
  params: [{id: 'z', label: 'Zoom', min: 1.5, max: 3, step: .1, val: 2.2, fmt: f2}],
  drag: [dv('xx', 'xy'), dv('yx', 'yy')],
  draw(g, p) {
    const x = [p.xx, p.xy], y = [p.yx, p.yy], ip = x[0] * y[0] + x[1] * y[1], nx = Math.hypot(...x), ny = Math.hypot(...y), u = y.map(v => v / ny), s = ip / ny;
    g.eq(.6, .6, p.z); g.axes({step: 1, stepY: 1}); g.line(-5 * u[0], -5 * u[1], 5 * u[0], 5 * u[1], '#c3cfdd', 1.5, [5, 4]);
    g.line(0, 0, s * u[0], s * u[1], C.orange, 7); g.line(x[0], x[1], s * u[0], s * u[1], C.grey, 1, [3, 3]);
    g.arrow(0, 0, ...x, C.purple, 3); g.arrow(0, 0, ...y, C.teal, 3); g.text('x', x[0], x[1], C.purple, 'left', 'bottom', 5); g.text('y', y[0], y[1], C.teal, 'left', 'bottom', 5);
    const eq = Math.abs(Math.abs(ip) - nx * ny) < .01;
    return `|⟨x, y⟩| = ${f3(Math.abs(ip))} ≤ ‖x‖‖y‖ = ${f3(nx * ny)}; shadow ${f3(Math.abs(s))} ≤ ‖x‖ = ${f3(nx)}.` + (eq ? ' Equality: x and y are parallel.' : '');
  }
};

/* 7.6 Young's inequality */
F['image138.webp'] = {
  title: 'Interactive: Young’s inequality ab ≤ aᵖ/p + b^q/q',
  note: 'The curve t = s^(p−1). The teal area (under the curve up to a) is aᵖ/p; the purple area (left of the curve up to b) is b^q/q. Together they always cover the a × b rectangle. Move a, b, p: equality happens only when the corner (a, b) sits on the curve.',
  params: [{id: 'a', label: 'a', min: .1, max: 2, step: .01, val: 1.4, fmt: f2}, {id: 'b', label: 'b', min: .1, max: 2, step: .01, val: .8, fmt: f2}, {id: 'p', label: 'p', min: 1.2, max: 4, step: .05, val: 2.5, fmt: f2}],
  anim: {id: 'b', from: .1, to: 2, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    const {a, b} = p, P = p.p, q = P / (P - 1), cur = s => Math.pow(s, P - 1); g.view(-.1, 2.3, -.1, 2.3); g.axes({step: .5, stepY: .5});
    const A = [[0, 0]]; for (let i = 0; i <= 100; i++) { const s = a * i / 100; A.push([s, cur(s)]); } A.push([a, 0]); g.path(A, null, 0, [], 'rgba(22,160,133,.35)', true);
    const B = [[0, 0]]; for (let i = 0; i <= 100; i++) { const t = b * i / 100; B.push([Math.pow(t, q - 1), t]); } B.push([0, b]); g.path(B, null, 0, [], 'rgba(123,63,160,.3)', true);
    g.rect(0, 0, a, b, null, C.ink); g.ctx.setLineDash([]); g.fn(cur, C.navy, 2.5, [], 0, 2.3); g.dot(a, b, C.orange, 6);
    const L = a * b, R = Math.pow(a, P) / P + Math.pow(b, q) / q;
    return `p = ${f2(P)}, q = ${f2(q)}: ab = ${f3(L)} ≤ aᵖ/p + b^q/q = ${f3(R)}` + (Math.abs(L - R) < .005 ? ' — equality: (a, b) is on the curve.' : ` (gap ${f3(R - L)}).`);
  }
};

/* 7.7 Norm axioms */
F['image139.webp'] = {
  title: 'Interactive: the four norm axioms',
  note: 'Drag x and y and set α. For the chosen p-norm the checks confirm ‖x‖ ≥ 0, ‖x‖ = 0 only at 0, ‖αx‖ = |α|‖x‖ and the triangle inequality. Choose p < 1 and the triangle inequality breaks: that “norm” is not a norm.',
  params: [{id: 'p', label: 'p', min: .5, max: 20, step: .05, val: 2, fmt: pfmt}, {id: 'al', label: 'α', min: -2, max: 2, step: .05, val: 1.5, fmt: f2}],
  anim: {id: 'p', from: .5, to: 4, dur: 7000, mode: 'bounce'},
  init(p) { p.xx = 1.5; p.xy = 0; p.yx = 0; p.yy = 1.2; },
  drag: [dv('xx', 'xy'), dv('yx', 'yy')],
  draw(g, p) {
    const x = [p.xx, p.xy], y = [p.yx, p.yy], s = [x[0] + y[0], x[1] + y[1]], ax = x.map(v => v * p.al); g.eq(.8, .6, 2.6); g.axes({step: 1, stepY: 1});
    ball(g, p.p, 1, [0, 0], 'rgba(150,160,175,.7)', 'rgba(46,109,180,.06)');
    g.arrow(0, 0, ...ax, 'rgba(26,152,80,.6)', 6); g.arrow(0, 0, ...x, C.purple, 3); g.arrow(...x, ...s, C.teal, 3); g.arrow(0, 0, ...s, C.orange, 3);
    g.text('x', x[0], x[1], C.purple, 'left', 'top', 4, 4); g.text('x + y', s[0], s[1], C.orange, 'left', 'bottom', 5); g.text('αx', ax[0], ax[1], C.green, 'left', 'top', 4, 4);
    const N = v => pn(v, p.p), tri = N(s) <= N(x) + N(y) + 1e-9;
    return `p = ${pfmt(p.p)}: ‖x‖ = ${f3(N(x))} ≥ 0 ✔, ‖αx‖ = ${f3(N(ax))} = |α|‖x‖ = ${f3(Math.abs(p.al) * N(x))} ✔, ‖x + y‖ = ${f3(N(s))} ${tri ? '≤' : '>'} ‖x‖ + ‖y‖ = ${f3(N(x) + N(y))} ${tri ? '✔' : '✘ (not a norm for p < 1)'}`;
  }
};

/* 7.8 Banach: sup norm vs integral norm */
F['image140.webp'] = {
  title: 'Interactive: is C[a, b] complete? It depends on the norm',
  note: 'Steeper and steeper continuous ramps fₙ. In the integral norm ‖f‖₁ the shaded area between fₙ and f₂ₙ shrinks to 0 (Cauchy), yet the ramps approach a step with a jump — the limit leaves C[a, b]. In the sup norm the gap stays 1/4, so they are not Cauchy at all.',
  params: [{id: 'n', label: 'n', min: 1, max: 60, step: 1, val: 4}],
  anim: {id: 'n', from: 1, to: 60, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const n = Math.round(p.n), f = (k, t) => clamp(.5 + k * (t - .5), 0, 1); g.view(-.05, 1.05, -.2, 1.2); g.axes({step: .25, stepY: .25});
    const A = [], B = []; for (let i = 0; i <= 300; i++) { const t = i / 300; A.push([t, f(n, t)]); B.push([t, f(2 * n, t)]); } g.path([...A, ...B.reverse()], null, 0, [], 'rgba(230,126,34,.3)', true);
    g.line(0, 0, .5, 0, C.red, 2, [6, 4]); g.line(.5, 1, 1, 1, C.red, 2, [6, 4]); g.fn(t => f(n, t), C.blue, 2.5, [], 0, 1); g.fn(t => f(2 * n, t), C.teal, 2, [], 0, 1);
    const L1 = 1 / (8 * n); let s = 0; for (let i = 0; i <= 2000; i++) { const t = i / 2000; s = Math.max(s, Math.abs(f(n, t) - f(2 * n, t))); }
    return `‖fₙ − f₂ₙ‖₁ = ${f3(L1)} → 0 (Cauchy in ‖·‖₁, but the limit is a step: not in C[a, b]). ‖fₙ − f₂ₙ‖∞ = ${f3(s)} — not Cauchy in the sup norm.`;
  }
};

/* 7.9 Riesz lemma */
F['image141.webp'] = {
  title: 'Interactive: Riesz’s lemma — escaping the strip around Y',
  note: 'Y is a line (subspace). The amber strip holds the points within distance θ of Y. Turn x around the unit sphere: some unit vector always escapes the strip, i.e. dist(x, Y) ≥ θ. Change the norm: for the round Euclidean norm θ = 1 is reachable (take x ⊥ Y).',
  params: [{id: 'p', label: 'Norm p', min: 1, max: 20, step: .05, val: 2, fmt: pfmt}, {id: 'th', label: 'θ', min: .1, max: 1, step: .01, val: .8, fmt: f2}, {id: 'a', label: 'Angle of x', min: 0, max: 360, step: 1, val: 60}],
  anim: {id: 'a', from: 0, to: 360, dur: 9000, mode: 'loop'},
  draw(g, p) {
    const Y = [Math.cos(.35), Math.sin(.35)], n = [-Y[1], Y[0]], P = p.p, t = p.a * Math.PI / 180, u = [Math.cos(t), Math.sin(t)], x = u.map(v => v / pn(u, P));
    const dist = v => { let best = 1e9; for (let i = -300; i <= 300; i++) { const s = i / 100; best = Math.min(best, pn([v[0] - s * Y[0], v[1] - s * Y[1]], P)); } return best; };
    g.eq(0, 0, 1.6); g.axes({ticks: false});
    const st = []; for (let i = 0; i <= 2; i++) {} const W = 4; const band = []; for (let i = -1; i <= 1; i += 2) {}
    const pts = []; for (let i = 0; i <= 200; i++) { const a2 = i / 200 * 2 * Math.PI, d = [Math.cos(a2), Math.sin(a2)]; }
    const strip = []; const th = p.th, w = th / pn(n, P); for (const s of [-1, 1]) {} g.path([[-W * Y[0] - w * n[0] * 1, -W * Y[1] - w * n[1]], [W * Y[0] - w * n[0], W * Y[1] - w * n[1]], [W * Y[0] + w * n[0], W * Y[1] + w * n[1]], [-W * Y[0] + w * n[0], -W * Y[1] + w * n[1]]], null, 0, [], 'rgba(230,126,34,.2)', true);
    g.line(-W * Y[0], -W * Y[1], W * Y[0], W * Y[1], C.teal, 3); ball(g, P, 1, [0, 0], C.blue, null);
    const d = dist(x); g.arrow(0, 0, ...x, d >= th - 1e-3 ? C.green : C.red, 3); g.dot(...x, d >= th - 1e-3 ? C.green : C.red, 6);
    let best = 0; for (let i = 0; i < 180; i++) { const tt = i / 180 * Math.PI, uu = [Math.cos(tt), Math.sin(tt)]; best = Math.max(best, dist(uu.map(v => v / pn(uu, P)))); }
    return `‖x‖ = 1, dist(x, Y) = ${f3(d)} ${d >= th - 1e-3 ? '≥' : '<'} θ = ${f2(th)}. Best possible over the unit sphere: ${f3(best)} (≥ θ for every θ < 1).`;
  }
};

/* 7.10 Lp norms, ess sup */
F['image142.webp'] = {
  title: 'Interactive: ‖f‖ₚ as an area and the essential supremum',
  note: 'The shaded area under |f|ᵖ gives ‖f‖ₚᵖ. The single spike at t = 0.7 sits on a set of measure zero, so it adds no area and is ignored by the essential supremum. As p grows, ‖f‖ₚ climbs towards ess sup |f| = 1, not towards the spike’s height 2.',
  params: [{id: 'p', label: 'p', min: 1, max: 40, step: .1, val: 2, fmt: f2}],
  anim: {id: 'p', from: 1, to: 40, dur: 8000, mode: 'bounce'},
  draw(g, p) {
    const P = p.p, f = t => .3 + .7 * Math.sin(Math.PI * t) ** 2, fp = t => Math.pow(f(t), P); g.view(-.05, 1.05, -.1, 2.3); g.axes({step: .25, stepY: .5});
    const A = [[0, 0]]; for (let i = 0; i <= 300; i++) A.push([i / 300, fp(i / 300)]); A.push([1, 0]); g.path(A, null, 0, [], 'rgba(46,109,180,.3)', true);
    g.fn(f, C.navy, 2.5, [], 0, 1); g.fn(fp, C.blue, 1.5, [4, 3], 0, 1); g.line(.7, f(.7), .7, 2, C.red, 1, [2, 2]); g.dot(.7, 2, C.red, 5); g.dot(.7, f(.7), C.navy, 4, true);
    let s = 0; for (let i = 0; i < 2000; i++) s += fp((i + .5) / 2000) / 2000; const nrm = Math.pow(s, 1 / P);
    return `p = ${f2(P)}: ‖f‖ₚ = ${f3(nrm)} → ess sup |f| = 1.000 as p → ∞; the spike (value 2 at one point) changes nothing, while sup |f| = 2.`;
  }
};

/* 7.11 Operator norm */
F['image143.webp'] = {
  title: 'Interactive: the operator norm is the largest stretch',
  note: 'T maps the unit circle (left in spirit, grey here) to an ellipse. Turn the unit vector x: ‖Tx‖ is the stretch in that direction. The operator norm ‖T‖ is the radius of the smallest circle about 0 holding the whole image (dashed); it touches the ellipse at the most-stretched Tx.',
  params: [{id: 'a', label: 'a', min: -2, max: 2, step: .05, val: 1.5, fmt: f2}, {id: 'b', label: 'b', min: -2, max: 2, step: .05, val: .6, fmt: f2}, {id: 'c', label: 'c', min: -2, max: 2, step: .05, val: .2, fmt: f2}, {id: 'd', label: 'd', min: -2, max: 2, step: .05, val: .7, fmt: f2}, {id: 't', label: 'Angle of x', min: 0, max: 360, step: 1, val: 30}],
  anim: {id: 't', from: 0, to: 360, dur: 9000, mode: 'loop'},
  draw(g, p) {
    const T = ([x, y]) => [p.a * x + p.b * y, p.c * x + p.d * y]; let mx = 0; const E = []; for (let i = 0; i <= 360; i++) { const t = i / 360 * 2 * Math.PI, v = T([Math.cos(t), Math.sin(t)]); E.push(v); mx = Math.max(mx, Math.hypot(...v)); }
    g.eq(0, 0, Math.max(1.3, mx * 1.15)); g.axes({ticks: false}); ball(g, 2, 1, [0, 0], C.grey, 'rgba(150,160,175,.1)'); g.path(E, C.purple, 2.5, [], 'rgba(123,63,160,.12)', true); ball(g, 2, mx, [0, 0], C.orange, null, [6, 4]);
    const t = p.t * Math.PI / 180, x = [Math.cos(t), Math.sin(t)], Tx = T(x); g.arrow(0, 0, ...x, C.blue, 2.5); g.arrow(0, 0, ...Tx, C.purple, 3);
    return `‖Tx‖ = ${f3(Math.hypot(...Tx))} for this unit x; ‖T‖ = max ‖Tx‖ = ${f3(mx)} (radius of the dashed circle), so ‖Tx‖ ≤ ‖T‖‖x‖ for every x.`;
  }
};

/* 7.12 Parallelogram law */
F['image144.webp'] = {
  title: 'Interactive: which norms come from an inner product?',
  note: 'Drag x and y. The parallelogram law ‖x + y‖² + ‖x − y‖² = 2‖x‖² + 2‖y‖² is compared for the p-norm. It holds for every x, y only at p = 2 (round ball); for p = 1 or ∞ (corners) it fails, so those norms have no inner product.',
  params: [{id: 'p', label: 'p', min: 1, max: 20, step: .05, val: 1, fmt: pfmt}],
  anim: {id: 'p', from: 1, to: 6, dur: 7000, mode: 'bounce'},
  init(p) { p.xx = 1; p.xy = 0; p.yx = 0; p.yy = 1; },
  drag: [dv('xx', 'xy'), dv('yx', 'yy')],
  draw(g, p) {
    const x = [p.xx, p.xy], y = [p.yx, p.yy], s = [x[0] + y[0], x[1] + y[1]], d = [x[0] - y[0], x[1] - y[1]], N = v => pn(v, p.p);
    g.eq(.5, .5, 2.1); g.axes({step: 1, stepY: 1}); ball(g, p.p, 1, [0, 0], 'rgba(150,160,175,.8)', 'rgba(46,109,180,.07)');
    g.path([[0, 0], x, s, y], C.ink, 1, [4, 3], 'rgba(46,109,180,.08)', true); g.arrow(0, 0, ...x, C.purple, 3); g.arrow(0, 0, ...y, C.teal, 3); g.line(0, 0, ...s, C.orange, 2.5); g.line(...y, ...x, C.green, 2.5);
    const L = N(s) ** 2 + N(d) ** 2, R = 2 * N(x) ** 2 + 2 * N(y) ** 2, eq = Math.abs(L - R) < 1e-3;
    return `p = ${pfmt(p.p)}: ‖x+y‖² + ‖x−y‖² = ${f3(L)} ${eq ? '=' : '≠'} 2‖x‖² + 2‖y‖² = ${f3(R)} ${eq ? '✔' : '✘'}` + (Math.abs(p.p - 2) < .03 ? ' (inner-product norm).' : '');
  }
};

/* 7.13 Projection and Parseval */
F['image145.webp'] = {
  title: 'Interactive: closest point and Parseval’s identity',
  note: 'Projection: drag x and slide y along the subspace M — the distance is smallest exactly at Px, where the error x − Px is perpendicular to M. Parseval: the squared Fourier coefficients of a square wave stack up to its full energy ‖x‖² = 1 as more terms are added.',
  params: [{id: 'm', label: 'Show', type: 'select', options: [['proj', 'projection onto M'], ['pars', 'Parseval (energy bars)']], val: 'proj'}, {id: 's', label: 'y on M / terms', min: -2, max: 2, step: .01, val: .5, fmt: f2}],
  anim: {id: 's', from: -2, to: 2, dur: 7000, mode: 'bounce'},
  init(p) { p.xx = 1.2; p.xy = 1.6; },
  drag: [{...dv('xx', 'xy'), when: p => p.m === 'proj'}],
  draw(g, p) {
    if (p.m === 'proj') {
      const u = [Math.cos(.3), Math.sin(.3)], x = [p.xx, p.xy], c = x[0] * u[0] + x[1] * u[1], P = u.map(v => v * c), y = u.map(v => v * p.s * 1.5);
      g.eq(.6, .6, 2.2); g.axes({step: 1, stepY: 1}); g.line(-4 * u[0], -4 * u[1], 4 * u[0], 4 * u[1], C.teal, 3); g.text('M', 2.4 * u[0], 2.4 * u[1], C.teal, 'left', 'top', 0, 6);
      g.line(...x, ...P, C.green, 2.5); g.line(...x, ...y, C.red, 1.5, [4, 3]); g.arrow(0, 0, ...x, C.purple, 3); g.dot(...P, C.green, 6); g.dot(...y, C.red, 5);
      return `‖x − Px‖ = ${f3(Math.hypot(x[0] - P[0], x[1] - P[1]))} ≤ ‖x − y‖ = ${f3(Math.hypot(x[0] - y[0], x[1] - y[1]))}; ⟨x − Px, u⟩ = ${f3((x[0] - P[0]) * u[0] + (x[1] - P[1]) * u[1])} (orthogonal).`;
    }
    const N = Math.max(1, Math.round((p.s + 2) / 4 * 30)), c = k => k % 2 ? 8 / (Math.PI * Math.PI * k * k) : 0; g.view(-.5, 31, 0, 1.08, 30); g.axes({step: 5, stepY: .2});
    let acc = 0; for (let k = 1; k <= N; k++) { const v = c(k); if (!v) continue; g.rect(k - .4, acc, .8, v, k === 1 ? 'rgba(46,109,180,.7)' : 'rgba(230,126,34,.7)'); acc += v; }
    g.line(-.5, 1, 31, 1, C.green, 1.5, [6, 4]); g.label('‖x‖² = 1', 34, g.Y(1) - 24, C.green);
    return `Sum of |⟨x, eₖ⟩|² for k ≤ ${N}: ${acc.toFixed(5)} → ‖x‖² = 1 (Pythagoras in infinitely many orthogonal directions).`;
  }
};

/* 7.14 Gram–Schmidt and Pythagoras */
F['image146.webp'] = {
  title: 'Interactive: Gram–Schmidt step by step',
  note: 'Drag v₁ and v₂. Step 1 normalises v₁ to e₁. Step 2 subtracts the shadow of v₂ on e₁ (orange). Step 3 normalises what is left to e₂. The result is an orthonormal pair — and x + y obeys Pythagoras whenever x ⊥ y.',
  params: [{id: 's', label: 'Step', min: 0, max: 3, step: 1, val: 3}],
  anim: {id: 's', from: 0, to: 3, dur: 5000, mode: 'bounce'},
  init(p) { p.ax = 2; p.ay = .5; p.bx = 1; p.by = 1.8; },
  drag: [dv('ax', 'ay'), dv('bx', 'by')],
  draw(g, p) {
    const v1 = [p.ax, p.ay], v2 = [p.bx, p.by], s = Math.round(p.s), n1 = Math.hypot(...v1), e1 = v1.map(v => v / n1), c = v2[0] * e1[0] + v2[1] * e1[1], w = [v2[0] - c * e1[0], v2[1] - c * e1[1]], nw = Math.hypot(...w), e2 = w.map(v => v / nw);
    g.eq(.8, .8, 2.2); g.axes({step: 1, stepY: 1}); g.arrow(0, 0, ...v1, 'rgba(46,109,180,.5)', 2.5); g.arrow(0, 0, ...v2, 'rgba(123,63,160,.5)', 2.5); g.text('v₁', v1[0], v1[1], C.blue, 'left', 'bottom', 4); g.text('v₂', v2[0], v2[1], C.purple, 'left', 'bottom', 4);
    if (s >= 1) { g.arrow(0, 0, ...e1, C.blue, 4); g.text('e₁', e1[0], e1[1], C.blue, 'left', 'top', 4, 4); }
    if (s >= 2) { g.line(0, 0, c * e1[0], c * e1[1], C.orange, 5); g.line(...v2, c * e1[0], c * e1[1], C.orange, 1.5, [4, 3]); g.arrow(0, 0, ...w, C.green, 2.5); }
    if (s >= 3) { g.arrow(0, 0, ...e2, C.green, 4); g.text('e₂', e2[0], e2[1], C.green, 'right', 'bottom', -4); }
    return ['Start with independent v₁, v₂.', `e₁ = v₁/‖v₁‖ (‖v₁‖ = ${f3(n1)}).`, `w = v₂ − ⟨v₂, e₁⟩e₁ with ⟨v₂, e₁⟩ = ${f3(c)}; ⟨w, e₁⟩ = ${f3(w[0] * e1[0] + w[1] * e1[1])}.`, `e₂ = w/‖w‖. ⟨e₁, e₂⟩ = ${f3(e1[0] * e2[0] + e1[1] * e2[1])}, ‖e₁‖ = ‖e₂‖ = 1: orthonormal ✔`][s];
  }
};

/* 7.15 Adjoint */
F['image147.webp'] = {
  title: 'Interactive: the adjoint T* and special operators',
  note: 'Set the matrix T and drag x and y. The adjoint is defined by ⟨Tx, y⟩ = ⟨x, T*y⟩; for real matrices T* is the transpose. The two inner products always agree. The classification below tells whether T is self-adjoint, unitary, normal or a projection.',
  params: [{id: 'pre', label: 'Preset', type: 'select', options: [['g', 'general [[1, 2], [0.5, 1]]'], ['s', 'self-adjoint [[2, 1], [1, 1]]'], ['u', 'unitary (rotation 30°)'], ['p', 'projection onto x-axis']], val: 'g'}],
  init(p) { p.xx = 1.2; p.xy = .4; p.yx = .3; p.yy = 1.1; },
  drag: [dv('xx', 'xy', 2), dv('yx', 'yy', 2)],
  draw(g, p) {
    const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6), M = {g: [1, 2, .5, 1], s: [2, 1, 1, 1], u: [c, -s, s, c], p: [1, 0, 0, 0]}[p.pre], [a, b, cc, d] = M;
    const T = v => [a * v[0] + b * v[1], cc * v[0] + d * v[1]], Ts = v => [a * v[0] + cc * v[1], b * v[0] + d * v[1]], x = [p.xx, p.xy], y = [p.yx, p.yy], Tx = T(x), Tsy = Ts(y);
    g.eq(.8, .8, 3); g.axes({step: 1, stepY: 1});
    g.arrow(0, 0, ...x, C.purple, 2.5); g.arrow(0, 0, ...Tx, 'rgba(123,63,160,.55)', 4); g.arrow(0, 0, ...y, C.teal, 2.5); g.arrow(0, 0, ...Tsy, 'rgba(22,160,133,.55)', 4);
    [[x, 'x', C.purple], [Tx, 'Tx', C.purple], [y, 'y', C.teal], [Tsy, 'T*y', C.teal]].forEach(([v, s2, col]) => g.text(s2, v[0], v[1], col, 'left', 'bottom', 4));
    const ip1 = Tx[0] * y[0] + Tx[1] * y[1], ip2 = x[0] * Tsy[0] + x[1] * Tsy[1], sa = Math.abs(b - cc) < 1e-9, TT = [a * a + cc * cc, a * b + cc * d, a * b + cc * d, b * b + d * d], un = Math.abs(TT[0] - 1) < 1e-9 && Math.abs(TT[1]) < 1e-9 && Math.abs(TT[3] - 1) < 1e-9;
    const TTs = [a * a + b * b, a * cc + b * d, a * cc + b * d, cc * cc + d * d], nor = TT.every((v, i) => Math.abs(v - TTs[i]) < 1e-9), proj = sa && Math.abs(a * a + b * cc - a) < 1e-9 && Math.abs(d * d + b * cc - d) < 1e-9;
    const tags = [sa && 'self-adjoint', un && 'unitary', nor && 'normal', proj && 'projection'].filter(Boolean);
    return `⟨Tx, y⟩ = ${f3(ip1)} = ⟨x, T*y⟩ = ${f3(ip2)} ✔.  T is ${tags.length ? tags.join(', ') : 'none of: self-adjoint, unitary, normal, projection'}.`;
  }
};

/* 7.16 Spectral theorem */
F['image148.webp'] = {
  title: 'Interactive: a self-adjoint operator is a stretch along orthogonal axes',
  note: 'Set the symmetric matrix [[a, b], [b, d]]. The unit circle becomes an ellipse whose axes are the eigenvectors (dashed, always perpendicular), stretched by the real eigenvalues λ₁, λ₂. Turn x: on an axis it is only stretched; elsewhere it is stretched and turned. The eigenvalues are marked on the real line below.',
  params: [{id: 'a', label: 'a', min: -2, max: 2, step: .05, val: 1.6, fmt: f2}, {id: 'b', label: 'b', min: -1.5, max: 1.5, step: .05, val: .6, fmt: f2}, {id: 'd', label: 'd', min: -2, max: 2, step: .05, val: .6, fmt: f2}, {id: 't', label: 'Angle of x', min: 0, max: 360, step: 1, val: 70}],
  anim: {id: 't', from: 0, to: 360, dur: 9000, mode: 'loop'},
  draw(g, p) {
    const {a, b, d} = p, tr = a + d, disc = Math.sqrt((a - d) ** 2 + 4 * b * b), l1 = (tr + disc) / 2, l2 = (tr - disc) / 2, th = .5 * Math.atan2(2 * b, a - d), e1 = [Math.cos(th), Math.sin(th)], e2 = [-e1[1], e1[0]];
    const T = v => [a * v[0] + b * v[1], b * v[0] + d * v[1]], H = g.H; g.panel(-2.6, 2.6, -2.2, 2.2, 0, 0, g.W, H * .78); g.ctx.save();
    g.line(-2.6, 0, 2.6, 0, '#e1e7ef', 1); g.line(0, -2.2, 0, 2.2, '#e1e7ef', 1);
    const circ = [], ell = []; for (let i = 0; i <= 200; i++) { const t = i / 200 * 2 * Math.PI, u = [Math.cos(t), Math.sin(t)]; circ.push(u); ell.push(T(u)); } g.path(circ, C.grey, 1.2); g.path(ell, C.purple, 2.5, [], 'rgba(123,63,160,.1)', true);
    g.line(-3 * e1[0], -3 * e1[1], 3 * e1[0], 3 * e1[1], C.green, 1.2, [6, 4]); g.line(-3 * e2[0], -3 * e2[1], 3 * e2[0], 3 * e2[1], C.green, 1.2, [6, 4]);
    const t = p.t * Math.PI / 180, x = [Math.cos(t), Math.sin(t)], Tx = T(x); g.arrow(0, 0, ...x, C.blue, 2.5); g.arrow(0, 0, ...Tx, C.red, 3);
    g.panel(-2.6, 2.6, -1, 1, 0, H * .78, g.W, H * .22); g.line(-2.6, 0, 2.6, 0, C.ink, 1.5); const nr = Math.max(Math.abs(l1), Math.abs(l2)); g.line(-nr, 0, nr, 0, 'rgba(46,109,180,.4)', 6); [l1, l2].forEach(l => g.dot(l, 0, C.green, 6)); g.dot(0, 0, C.ink, 4, true);
    const cross = x[0] * Tx[1] - x[1] * Tx[0];
    return `λ₁ = ${f3(l1)}, λ₂ = ${f3(l2)} (real, in [−‖T‖, ‖T‖] = [${f2(-nr)}, ${f2(nr)}]); eigenvectors ⟂. x is ${Math.abs(cross) < .05 ? 'on an eigen-axis: only stretched' : 'stretched and turned'}.`;
  }
};
})();
