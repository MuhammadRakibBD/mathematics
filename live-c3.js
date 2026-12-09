/* Chapter 3 — Multivariable and Vector Calculus: interactive versions of the figures. */
(() => {
const {C, f2, f3} = LF, F = LF.fig;
const heat = (g, f, lo, hi, n = 70) => { const c = g.ctx; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = g.x0 + (g.x1 - g.x0) * (i + .5) / n, y = g.y0 + (g.y1 - g.y0) * (j + .5) / n, v = f(x, y); if (!isFinite(v)) continue; const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo))); c.fillStyle = `rgb(${Math.round(60 + 190 * t)},${Math.round(110 + 60 * (1 - Math.abs(2 * t - 1)))},${Math.round(230 - 190 * t)})`; c.globalAlpha = .55; c.fillRect(g.X(g.x0 + (g.x1 - g.x0) * i / n), g.Y(g.y0 + (g.y1 - g.y0) * (j + 1) / n), (g.x1 - g.x0) / n * g.sx + 1, (g.y1 - g.y0) / n * g.sy + 1); } c.globalAlpha = 1; };
const field = (g, Fv, step = .5, sc = .18, col = '#8ea3bd') => { for (let x = Math.ceil(g.x0 / step) * step; x <= g.x1; x += step) for (let y = Math.ceil(g.y0 / step) * step; y <= g.y1; y += step) { const [u, v] = Fv(x, y), m = Math.hypot(u, v); if (m < 1e-9) continue; const s = sc * Math.min(1, .35 + m / 3) / m; g.arrow(x, y, x + u * s, y + v * s, col, 1.3); } };
const level = (g, f, levels, col = '#c3cfdd') => { const n = 90, c = g.ctx; g.st(col, 1.1); for (const L of levels) { c.beginPath(); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = g.x0 + (g.x1 - g.x0) * i / n, y = g.y0 + (g.y1 - g.y0) * j / n, dx = (g.x1 - g.x0) / n, dy = (g.y1 - g.y0) / n; const v = [f(x, y) - L, f(x + dx, y) - L, f(x + dx, y + dy) - L, f(x, y + dy) - L], P = [[x, y], [x + dx, y], [x + dx, y + dy], [x, y + dy]], pts = []; for (let k = 0; k < 4; k++) { const a = v[k], b = v[(k + 1) % 4]; if (a * b < 0) { const t = a / (a - b), A = P[k], B = P[(k + 1) % 4]; pts.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]); } } if (pts.length >= 2) { c.moveTo(g.X(pts[0][0]), g.Y(pts[0][1])); c.lineTo(g.X(pts[1][0]), g.Y(pts[1][1])); } } c.stroke(); } };
LF.heat = heat; LF.field = field; LF.level = level;

/* 3.2 Limits in two variables */
F['image60.webp'] = {
  title: 'Interactive: approaching (0, 0) along different paths',
  note: 'Colour shows f(x, y). Turn the path (its slope m) and watch the point slide in towards the origin: the values along the path are shown below. If two paths give different values, the limit does not exist.',
  params: [{id: 'f', label: 'f', type: 'select', options: [['a', 'xy/(x² + y²)  — no limit'], ['b', 'x²y/(x² + y²)  — limit 0'], ['c', 'x²y/(x⁴ + y²)  — lines agree, parabolas don’t']], val: 'a'}, {id: 'path', label: 'Path', type: 'select', options: [['line', 'line y = m x'], ['par', 'parabola y = m x²']], val: 'line'}, {id: 'm', label: 'm', min: -3, max: 3, step: .05, val: 1, fmt: f2}, {id: 't', label: 'Distance to 0', min: .02, max: 1, step: .005, val: .8, fmt: f2}],
  anim: {id: 't', from: 1, to: .02, dur: 5000, mode: 'bounce'},
  draw(g, p) {
    const f = {a: (x, y) => x * y / (x * x + y * y), b: (x, y) => x * x * y / (x * x + y * y), c: (x, y) => x * x * y / (x ** 4 + y * y)}[p.f];
    g.eq(0, 0, 1.15); heat(g, f, -.5, .5); g.axes({ticks: false, grid: false});
    const P = s => p.path === 'line' ? [s, p.m * s] : [s, p.m * s * s], pts = []; for (let i = -100; i <= 100; i++) pts.push(P(i / 100 * 1.2));
    g.path(pts, C.ink, 1.5, [5, 4]); const q = P(p.t); g.dot(q[0], q[1], C.orange, 7); g.dot(0, 0, C.ink, 4, true);
    const lim = p.path === 'line' ? {a: p.m / (1 + p.m * p.m), b: 0, c: 0}[p.f] : {a: 0, b: 0, c: p.m / (1 + p.m * p.m)}[p.f];
    return `f at the orange point = ${f3(f(...q))}; along this ${p.path === 'line' ? 'line' : 'parabola'} f → ${f3(lim)}. ` + (p.f === 'b' ? 'Every path gives 0: the limit is 0.' : 'Change m: other paths give other values, so the limit does not exist.');
  }
};

/* 3.2 Differentiability: zoom on tangent plane */
F['image62.webp'] = {
  title: 'Interactive: the surface flattens into its tangent plane',
  note: 'Zoom in on the point (a, b): the blue surface and the orange tangent plane become indistinguishable. The ratio E / √(h² + k²) (error over distance) goes to 0 — that is what differentiable means. Drag to rotate.',
  orbit: {az: .8, el: .45},
  params: [{id: 'f', label: 'f', type: 'select', options: [['s', 'f = 1 − x²/2 − y²/3 (differentiable)'], ['c', 'f = √(x² + y²) cone at (0, 0) (not)']], val: 's'}, {id: 'z', label: 'Zoom', min: 0, max: 2, step: .01, val: 0, fmt: v => '×' + Math.pow(10, v).toFixed(1)}],
  anim: {id: 'z', from: 0, to: 2, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    const sm = p.f === 's', a = sm ? .5 : 0, b = sm ? .3 : 0, f = sm ? ((x, y) => 1 - x * x / 2 - y * y / 3) : ((x, y) => Math.hypot(x, y)), fx = sm ? -a : 0, fy = sm ? -2 * b / 3 : 0, f0 = f(a, b);
    const w = 1 / Math.pow(10, p.z), T = (h, k) => f0 + fx * h + fy * k; g.cam(p._az ?? .8, p._el ?? .45, .8);
    const S = (h, k, v) => [h / w, k / w, (v - f0) / w];
    for (let i = -6; i <= 6; i++) { const A = [], B = [], P1 = [], P2 = []; for (let j = -20; j <= 20; j++) { const h = i / 6 * w, k = j / 20 * w; A.push(S(h, k, f(a + h, b + k))); B.push(S(k, h, f(a + k, b + h))); P1.push(S(h, k, T(h, k))); P2.push(S(k, h, T(k, h))); } g.path3(A, C.blue, 1); g.path3(B, C.blue, 1); g.path3(P1, 'rgba(230,126,34,.7)', 1); g.path3(P2, 'rgba(230,126,34,.7)', 1); }
    const h = .7 * w, k = .5 * w, E = f(a + h, b + k) - T(h, k); g.l3(S(h, k, T(h, k)), S(h, k, f(a + h, b + k)), C.red, 3); g.dot3(S(0, 0, f0), C.ink, 4);
    return `Window ±${w.toFixed(3)}: error E = ${E.toExponential(2)}, distance = ${Math.hypot(h, k).toExponential(2)}, E/distance = ${(E / Math.hypot(h, k)).toExponential(2)} ` + (sm ? '→ 0 ✔ differentiable.' : '— stays 1: the cone never flattens, not differentiable at the tip.');
  }
};

/* 3.4 Gradient, divergence, curl */
F['image64.webp'] = {
  title: 'Interactive: gradient, divergence and curl with a probe',
  note: 'Choose a field and drag the probe. A small circle around it shows net outflow (divergence) and a paddle wheel spins with the local curl — press Play to watch it turn.',
  params: [{id: 'F', label: 'Field', type: 'select', options: [['g', '∇φ, φ = x² + 2y²'], ['s', 'source F = (x, y)'], ['k', 'sink F = (−x, −y)'], ['r', 'rotation F = (−y, x)'], ['sh', 'shear F = (y, 0)']], val: 'r'}, {id: 'px', label: 'x', min: -1.8, max: 1.8, step: .01, val: .8, fmt: f2}, {id: 'py', label: 'y', min: -1.8, max: 1.8, step: .01, val: .5, fmt: f2}, {id: 't', label: 'Time', min: 0, max: 10, step: .01, val: 0, fmt: f2}],
  anim: {id: 't', from: 0, to: 10, dur: 10000, mode: 'loop'},
  drag: [{at: p => [p.px, p.py], set: (p, x, y) => { p.px = Math.max(-1.8, Math.min(1.8, +x.toFixed(2))); p.py = Math.max(-1.8, Math.min(1.8, +y.toFixed(2))); }}],
  draw(g, p) {
    const V = {g: (x, y) => [2 * x, 4 * y], s: (x, y) => [x, y], k: (x, y) => [-x, -y], r: (x, y) => [-y, x], sh: (x, y) => [y, 0]}[p.F], div = {g: 6, s: 2, k: -2, r: 0, sh: 0}[p.F], curl = {g: 0, s: 0, k: 0, r: 2, sh: -1}[p.F];
    g.eq(0, 0, 2); if (p.F === 'g') level(g, (x, y) => x * x + 2 * y * y, [.25, .75, 1.5, 2.5, 4]); g.axes({ticks: false}); field(g, V, .4, .2);
    const x0 = p.px, y0 = p.py, r = .3; g.ctx.beginPath(); g.ctx.arc(g.X(x0), g.Y(y0), r * g.sx, 0, 7); g.ctx.fillStyle = div > 0 ? 'rgba(26,152,80,.15)' : div < 0 ? 'rgba(192,57,43,.15)' : 'rgba(0,0,0,.04)'; g.ctx.fill();
    const ang = curl / 2 * p.t; for (let k = 0; k < 4; k++) { const a = ang + k * Math.PI / 2; g.line(x0, y0, x0 + .25 * Math.cos(a), y0 + .25 * Math.sin(a), C.purple, 3); }
    g.dot(x0, y0, C.ink, 4); const [u, v] = V(x0, y0); g.arrow(x0, y0, x0 + u * .25, y0 + v * .25, C.orange, 2.5);
    return `At (${f2(x0)}, ${f2(y0)}): F = (${f2(u)}, ${f2(v)}), div F = ${div} (${div > 0 ? 'source: net outflow' : div < 0 ? 'sink: net inflow' : 'no net flow'}), curl F = ${curl} (${curl ? 'the paddle wheel turns ' + (curl > 0 ? 'anticlockwise' : 'clockwise') : 'the paddle wheel does not turn'}).`;
  }
};

/* 3.4 Laplacian: value vs neighbour average */
F['image66.webp'] = {
  title: 'Interactive: the Laplacian as “value minus average of neighbours”',
  note: 'Drag the point and change the circle radius r. The average of φ over the circle (open circle) is compared with φ at the centre: above the average gives ∇²φ < 0 (peak), below gives ∇²φ > 0 (valley), equal for harmonic functions (mean value property).',
  params: [{id: 'f', label: 'φ', type: 'select', options: [['pk', 'peak  φ = −(x² + y²)'], ['vl', 'valley  φ = x² + y²'], ['hm', 'harmonic  φ = x² − y²'], ['ex', 'φ = eˣ sin y (harmonic)']], val: 'hm'}, {id: 'r', label: 'r', min: .1, max: 1.2, step: .01, val: .6, fmt: f2}, {id: 'px', label: 'x', min: -1, max: 1, step: .01, val: .3, fmt: f2}, {id: 'py', label: 'y', min: -1, max: 1, step: .01, val: .2, fmt: f2}],
  anim: {id: 'r', from: .1, to: 1.2, dur: 5000, mode: 'bounce'},
  drag: [{at: p => [p.px, p.py], set: (p, x, y) => { p.px = Math.max(-1, Math.min(1, +x.toFixed(2))); p.py = Math.max(-1, Math.min(1, +y.toFixed(2))); }}],
  draw(g, p) {
    const f = {pk: (x, y) => -(x * x + y * y), vl: (x, y) => x * x + y * y, hm: (x, y) => x * x - y * y, ex: (x, y) => Math.exp(x) * Math.sin(y)}[p.f], L = {pk: -4, vl: 4, hm: 0, ex: 0}[p.f];
    g.eq(0, 0, 2); heat(g, f, -2, 2); level(g, f, [-1.5, -1, -.5, 0, .5, 1, 1.5], '#ffffff'); g.axes({ticks: false, grid: false});
    let s = 0; const N = 64; for (let i = 0; i < N; i++) { const a = 2 * Math.PI * i / N; s += f(p.px + p.r * Math.cos(a), p.py + p.r * Math.sin(a)); } const avg = s / N, v = f(p.px, p.py);
    g.ctx.beginPath(); g.ctx.arc(g.X(p.px), g.Y(p.py), p.r * g.sx, 0, 7); g.st(C.ink, 2, [5, 4]); g.ctx.stroke(); g.dot(p.px, p.py, C.orange, 6);
    return `φ(centre) = ${f3(v)}, circle average = ${f3(avg)}, difference ≈ (r²/4)∇²φ: avg − φ = ${f3(avg - v)} vs ${f3(p.r * p.r / 4 * L)}. ∇²φ = ${L} → ${L < 0 ? 'peak-like' : L > 0 ? 'valley-like' : 'harmonic: the value equals the average'}.`;
  }
};

/* 3.5 Directional derivative */
F['image68.webp'] = {
  title: 'Interactive: directional derivative as a shadow',
  note: 'Turn the unit direction â (Play spins it). D_â φ = ∇φ · â = |∇φ| cos θ is the shadow of the gradient on â: largest along ∇φ, zero along the level curve, most negative opposite it. Drag P to another point.',
  params: [{id: 'th', label: 'Direction of â (degrees)', min: 0, max: 360, step: 1, val: 40}, {id: 'px', label: 'x', min: -1.5, max: 1.5, step: .01, val: .8, fmt: f2}, {id: 'py', label: 'y', min: -1.2, max: 1.2, step: .01, val: .5, fmt: f2}],
  anim: {id: 'th', from: 0, to: 360, dur: 9000, mode: 'loop'},
  drag: [{at: p => [p.px, p.py], set: (p, x, y) => { p.px = Math.max(-1.5, Math.min(1.5, +x.toFixed(2))); p.py = Math.max(-1.2, Math.min(1.2, +y.toFixed(2))); }}],
  draw(g, p) {
    const phi = (x, y) => x * x + 2 * y * y, gx = 2 * p.px, gy = 4 * p.py, gm = Math.hypot(gx, gy), t = p.th * Math.PI / 180, a = [Math.cos(t), Math.sin(t)], D = gx * a[0] + gy * a[1];
    g.eq(0, 0, 2.2); level(g, phi, [.25, .5, 1, 1.5, 2.5, 4]); level(g, phi, [phi(p.px, p.py)], C.teal); g.axes({ticks: false});
    const s = .4 / Math.max(1, gm / 2); g.arrow(p.px, p.py, p.px + gx * s, p.py + gy * s, C.navy, 3);
    g.arrow(p.px, p.py, p.px + a[0] * 1.1, p.py + a[1] * 1.1, C.ink, 2); g.line(p.px, p.py, p.px + a[0] * D * s, p.py + a[1] * D * s, D >= 0 ? C.green : C.red, 6);
    g.line(p.px + gx * s, p.py + gy * s, p.px + a[0] * D * s, p.py + a[1] * D * s, C.grey, 1, [3, 3]); g.dot(p.px, p.py, C.orange, 5);
    const th = Math.acos(Math.max(-1, Math.min(1, D / (gm || 1)))) * 180 / Math.PI;
    return `|∇φ| = ${f3(gm)}, angle θ to ∇φ = ${th.toFixed(0)}°, D_â φ = |∇φ| cos θ = ${f3(D)} ${D > 1e-6 ? '(uphill)' : D < -1e-6 ? '(downhill)' : '(along the level curve)'}.`;
  }
};

/* 3.8 Total differential */
F['image70.webp'] = {
  title: 'Interactive: the total differential of f = xy',
  note: 'Grow the rectangle by dx and dy. The true change Δf adds two strips (y dx and x dy) plus a small corner dx·dy. The total differential df = y dx + x dy keeps only the strips; shrink dx and dy and the corner becomes negligible.',
  params: [{id: 'dx', label: 'dx', min: .01, max: 1.5, step: .01, val: .8, fmt: f2}, {id: 'dy', label: 'dy', min: .01, max: 1.5, step: .01, val: .6, fmt: f2}],
  anim: {id: 'dx', from: 1.5, to: .01, dur: 6000, mode: 'bounce'},
  init(p) { p.x = 3; p.y = 2; },
  draw(g, p) {
    const x = 3, y = 2, {dx, dy} = p; g.view(-.3, 5, -.3, 4, 30); g.axes({step: 1, stepY: 1});
    g.rect(0, 0, x, y, 'rgba(46,109,180,.25)', C.navy); g.rect(x, 0, dx, y, 'rgba(230,126,34,.35)', C.orange); g.rect(0, y, x, dy, 'rgba(26,152,80,.35)', C.green); g.rect(x, y, dx, dy, 'rgba(192,57,43,.5)', C.red);
    g.text('xy', x / 2, y / 2, C.navy, 'center'); g.text('y dx', x + dx / 2, y / 2, C.orange, 'center'); g.text('x dy', x / 2, y + dy / 2, C.green, 'center');
    const D = (x + dx) * (y + dy) - x * y, d = y * dx + x * dy;
    return `Δf = ${f3(D)}, df = y dx + x dy = ${f3(d)}, corner dx·dy = ${f3(dx * dy)} (${(dx * dy / D * 100).toFixed(1)}% of Δf).`;
  }
};

/* 3.11 Taylor in two variables */
F['image72.webp'] = {
  title: 'Interactive: Taylor’s theorem along a line',
  note: 'f(x, y) = eˣ cos y around (0, 0). Choose the step (h, k): the graph shows g(t) = f(th, tk) (blue) and its Taylor polynomials of order 0, 1, 2 along the line. Compare the values at t = 1.',
  params: [{id: 'h', label: 'h', min: -1.5, max: 1.5, step: .01, val: 1, fmt: f2}, {id: 'k', label: 'k', min: -1.5, max: 1.5, step: .01, val: .5, fmt: f2}, {id: 'o', label: 'Order', min: 0, max: 2, step: 1, val: 2}],
  anim: {id: 'h', from: -1.5, to: 1.5, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const {h, k} = p, o = Math.round(p.o), gt = t => Math.exp(t * h) * Math.cos(t * k), P = [t => 1, t => 1 + t * h, t => 1 + t * h + t * t * (h * h - k * k) / 2];
    g.view(-.1, 1.3, Math.min(-.5, gt(1.3) - .5), Math.max(3, gt(1.3) + .5)); g.axes({step: .2});
    g.fn(gt, C.blue, 3, [], 0, 1.3); const cols = [C.grey, C.orange, C.green]; for (let i = 0; i <= o; i++) g.fn(P[i], cols[i], 2, [6, 4], 0, 1.3);
    g.line(1, g.y0, 1, g.y1, C.ink, 1, [2, 3]); g.dot(1, gt(1), C.blue, 5); g.dot(1, P[o](1), cols[o], 5);
    return `At t = 1: f(h, k) = ${f3(gt(1))}; order-${o} Taylor value = ${f3(P[o](1))}; remainder = ${f3(gt(1) - P[o](1))}.`;
  }
};

/* 3.15 Double integral as volume */
F['image74.webp'] = {
  title: 'Interactive: columns under a surface',
  note: 'The square R = [0, 1]² is cut into n × n pieces; each carries a column of height f at its sample point. Increase n and the column volumes converge to the volume under z = f(x, y). Drag to rotate.',
  orbit: {az: .9, el: .5},
  params: [{id: 'n', label: 'n', min: 1, max: 14, step: 1, val: 4}],
  anim: {id: 'n', from: 1, to: 14, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const n = Math.round(p.n), f = (x, y) => .3 + x * x + .5 * y, ex = .3 + 1 / 3 + .25; g.cam(p._az ?? .9, p._el ?? .5, 1.15, 0, 40);
    const o = (x, y, z) => [x - .5, y - .5, z * .6 - .3]; g.axes3(0); let s = 0, d = 1 / n;
    const cols = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) cols.push([i, j]);
    cols.sort((A, B) => (A[0] + A[1]) - (B[0] + B[1])).reverse();
    for (const [i, j] of cols) { const x = (i + .5) * d, y = (j + .5) * d, z = f(x, y); s += z * d * d; const X0 = i * d, Y0 = j * d, X1 = X0 + d, Y1 = Y0 + d, hl = i === n - 1 && j === 0;
      const fill = hl ? 'rgba(230,126,34,.55)' : 'rgba(46,109,180,.35)';
      g.path3([o(X0, Y0, z), o(X1, Y0, z), o(X1, Y1, z), o(X0, Y1, z)], C.navy, .8, [], fill, true);
      g.path3([o(X0, Y0, 0), o(X1, Y0, 0), o(X1, Y0, z), o(X0, Y0, z)], C.navy, .6, [], 'rgba(46,109,180,.18)', true);
      g.path3([o(X1, Y0, 0), o(X1, Y1, 0), o(X1, Y1, z), o(X1, Y0, z)], C.navy, .6, [], 'rgba(46,109,180,.12)', true); }
    for (let i = 0; i <= 10; i++) { const A = [], B = []; for (let j = 0; j <= 20; j++) { A.push(o(i / 10, j / 20, f(i / 10, j / 20))); B.push(o(j / 20, i / 10, f(j / 20, i / 10))); } g.path3(A, 'rgba(192,57,43,.5)', 1); g.path3(B, 'rgba(192,57,43,.5)', 1); }
    return `${n} × ${n} columns: Σ f(xₖ*, yₖ*) ΔAₖ = ${s.toFixed(5)}  →  ∬ f dA = ${ex.toFixed(5)} (error ${(s - ex).toExponential(2)}).`;
  }
};

/* 3.17 Jacobian */
F['image76.webp'] = {
  title: 'Interactive: the Jacobian scales area',
  note: 'Polar: a small Δr × Δθ rectangle becomes a curved patch whose area is about r Δr Δθ — drag it outward and it grows with r. Linear map: x = u + v, y = 2u + c v. The unit square becomes a parallelogram of area |J| = |c − 2|; at c = 2 it collapses to a line.',
  params: [{id: 'm', label: 'Map', type: 'select', options: [['p', 'polar x = r cos θ, y = r sin θ'], ['l', 'linear x = u + v, y = 2u + c v']], val: 'p'}, {id: 'r', label: 'r (polar)', min: .2, max: 2, step: .01, val: 1, fmt: f2}, {id: 'c', label: 'c (linear)', min: -1, max: 4, step: .01, val: 3, fmt: f2}],
  anim: {id: 'r', from: .2, to: 2, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    if (p.m === 'p') {
      const r = p.r, dr = .25, th = .6, dt = .35; g.eq(1, 1, 1.5); g.axes({step: 1, stepY: 1});
      for (let R = .5; R <= 2.5; R += .5) { g.ctx.beginPath(); g.ctx.arc(g.X(0), g.Y(0), R * g.sx, -Math.PI / 2, 0); g.st('#dbe3ee', 1); g.ctx.stroke(); }
      const pts = []; for (let i = 0; i <= 20; i++) pts.push([r * Math.cos(th + dt * i / 20), r * Math.sin(th + dt * i / 20)]); for (let i = 20; i >= 0; i--) pts.push([(r + dr) * Math.cos(th + dt * i / 20), (r + dr) * Math.sin(th + dt * i / 20)]);
      g.path(pts, C.orange, 2, [], 'rgba(230,126,34,.3)', true);
      const exact = ((r + dr) ** 2 - r * r) / 2 * dt;
      return `Patch area = ${f3(exact)} ≈ r Δr Δθ = ${f3(r * dr * dt)} (Δr = ${dr}, Δθ = ${dt}): |J| = r, so dx dy = r dr dθ.`;
    }
    const c = p.c, J = c - 2, M = ([u, v]) => [u + v, 2 * u + c * v]; g.eq(1, 1.8, 3.2); g.axes({step: 1, stepY: 1});
    g.path([[0, 0], [1, 0], [1, 1], [0, 1]], C.grey, 1.2, [4, 3], 'rgba(150,160,175,.15)', true);
    g.path([[0, 0], [1, 0], [1, 1], [0, 1]].map(M), Math.abs(J) < .02 ? C.red : C.purple, 2.5, [], Math.abs(J) < .02 ? null : 'rgba(123,63,160,.25)', true);
    return `J = det[[1, 1], [2, ${f2(c)}]] = ${f2(J)}: the unit square becomes a ${Math.abs(J) < .02 ? 'segment of the line y = 2x (area lost, not one-to-one)' : 'parallelogram of area |J| = ' + f2(Math.abs(J))}.`;
  }
};

/* 3.18 Line integrals */
F['image78.webp'] = {
  title: 'Interactive: scalar vs vector line integrals',
  note: 'Move along the quarter circle. The scalar integral ∫ y ds (green) only adds positive lengths, so it ignores direction. The work ∫ F · dr (orange) adds the component of F = (−y, x) along the motion, so it changes sign when you reverse the direction.',
  params: [{id: 'dir', label: 'Direction', type: 'select', options: [['a', 'anticlockwise (1,0) → (0,1)'], ['c', 'clockwise (0,1) → (1,0)']], val: 'a'}, {id: 's', label: 'Progress', min: 0, max: 1, step: .005, val: 1, fmt: v => Math.round(v * 100) + '%'}],
  anim: {id: 's', from: 0, to: 1, dur: 5000, mode: 'loop'},
  draw(g, p) {
    const T = Math.PI / 2, rev = p.dir === 'c', tt = s => rev ? T * (1 - s) : T * s, pos = s => [Math.cos(tt(s)), Math.sin(tt(s))];
    g.eq(.55, .55, .85); g.axes({step: .5, stepY: .5}); field(g, (x, y) => [-y, x], .3, .14);
    const N = 200, n = Math.round(N * p.s); let S = 0, W = 0;
    for (let i = 0; i < N; i++) { const [x1, y1] = pos(i / N), [x2, y2] = pos((i + 1) / N); g.line(x1, y1, x2, y2, `rgba(26,152,80,${.25 + .7 * y1})`, 6); if (i < n) { S += (y1 + y2) / 2 * Math.hypot(x2 - x1, y2 - y1); W += -(y1 + y2) / 2 * (x2 - x1) + (x1 + x2) / 2 * (y2 - y1); } }
    const [x, y] = pos(p.s); g.dot(x, y, C.orange, 7); const a = .25; g.arrow(x, y, x - y * a, y + x * a, C.orange, 2.5);
    return `∫ y ds so far = ${f3(S)} (full: 1, either direction).  ∫ F · dr so far = ${f3(W)} (full: ${rev ? '−' : ''}π/2 = ${f3(rev ? -T : T)}).`;
  }
};

/* 3.20 Green */
F['image80.webp'] = {
  title: 'Interactive: Green’s theorem — inner edges cancel',
  note: 'Split the disk into n × n little cells and go round each anticlockwise. Every inner edge is travelled twice in opposite directions (grey) and cancels; only the outer boundary (orange) is left. Compare ∮ F · dr with ∬ (∂g/∂x − ∂f/∂y) dA.',
  params: [{id: 'F', label: 'F = (f, g)', type: 'select', options: [['r', '(−y, x)  → curl 2'], ['m', '(−y³, x³) → curl 3(x² + y²)'], ['z', '(x, y)  → curl 0']], val: 'r'}, {id: 'n', label: 'Cells n', min: 1, max: 10, step: 1, val: 4}, {id: 'o', label: 'Orientation', type: 'select', options: [['+', 'anticlockwise (positive)'], ['-', 'clockwise']], val: '+'}],
  anim: {id: 'n', from: 1, to: 10, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    const n = Math.round(p.n), Fv = {r: (x, y) => [-y, x], m: (x, y) => [-(y ** 3), x ** 3], z: (x, y) => [x, y]}[p.F], cu = {r: () => 2, m: (x, y) => 3 * (x * x + y * y), z: () => 0}[p.F];
    g.eq(0, 0, 1.25); g.axes({ticks: false}); field(g, Fv, .35, .12, '#c3cfdd');
    const d = 2 / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x0 = -1 + i * d, y0 = -1 + j * d; if (Math.hypot(x0 + d / 2, y0 + d / 2) > 1) continue; g.rect(x0, y0, d, d, 'rgba(46,109,180,.08)', '#9fb2c9'); if (n <= 6) { const c = [x0 + d / 2, y0 + d / 2], r = d * .28; g.ctx.beginPath(); g.ctx.arc(g.X(c[0]), g.Y(c[1]), r * g.sx, 0, 5.2, p.o === '-'); g.st(C.grey, 1); g.ctx.stroke(); } }
    const pts = []; for (let i = 0; i <= 120; i++) pts.push([Math.cos(2 * Math.PI * i / 120), Math.sin(2 * Math.PI * i / 120)]); g.path(pts, C.orange, 3);
    const a0 = p.o === '+' ? .3 : -.3; g.arrow(Math.cos(.9), Math.sin(.9), Math.cos(.9 + a0), Math.sin(.9 + a0), C.orange, 3);
    let L = 0; for (let i = 0; i < 2000; i++) { const t1 = 2 * Math.PI * i / 2000, t2 = 2 * Math.PI * (i + 1) / 2000, [x1, y1] = [Math.cos(t1), Math.sin(t1)], [x2, y2] = [Math.cos(t2), Math.sin(t2)], [u, v] = Fv((x1 + x2) / 2, (y1 + y2) / 2); L += u * (x2 - x1) + v * (y2 - y1); } if (p.o === '-') L = -L;
    let A = 0; const m = 200; for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const x = -1 + 2 * (i + .5) / m, y = -1 + 2 * (j + .5) / m; if (x * x + y * y <= 1) A += cu(x, y) * (4 / (m * m)); }
    return `∮ F · dr = ${f3(L)},  ∬ (∂g/∂x − ∂f/∂y) dA = ${f3(A)}` + (p.o === '-' ? ' — clockwise flips the sign, so C must be positively oriented.' : ' ✔ equal.');
  }
};

/* 3.20 Divergence theorem (flux) */
F['image82.webp'] = {
  title: 'Interactive: flux out = sources inside',
  note: 'Drag the circle and change its radius. The outward flux of F through the circle (arrows crossing it) always equals the total divergence inside — the 2-D version of Gauss’ theorem. Put the circle around or away from the source to see both sides change together.',
  params: [{id: 'F', label: 'Field', type: 'select', options: [['s', 'F = (x, y), div = 2'], ['p', 'point source at (0.5, 0)'], ['q', 'F = (x², y), div = 2x + 1'], ['r', 'rotation (−y, x), div = 0']], val: 'p'}, {id: 'R', label: 'Radius', min: .15, max: 1.2, step: .01, val: .6, fmt: f2}, {id: 'cx', label: 'Centre x', min: -1.2, max: 1.2, step: .01, val: 0, fmt: f2}, {id: 'cy', label: 'Centre y', min: -1, max: 1, step: .01, val: 0, fmt: f2}],
  anim: {id: 'cx', from: -1.2, to: 1.2, dur: 7000, mode: 'bounce'},
  drag: [{at: p => [p.cx, p.cy], set: (p, x, y) => { p.cx = Math.max(-1.2, Math.min(1.2, +x.toFixed(2))); p.cy = Math.max(-1, Math.min(1, +y.toFixed(2))); }}],
  draw(g, p) {
    const src = [.5, 0], Fv = {s: (x, y) => [x, y], p: (x, y) => { const dx = x - src[0], dy = y - src[1], r2 = dx * dx + dy * dy + 1e-9; return [dx / r2 / (2 * Math.PI), dy / r2 / (2 * Math.PI)]; }, q: (x, y) => [x * x, y], r: (x, y) => [-y, x]}[p.F];
    g.eq(0, 0, 1.6); g.axes({ticks: false}); field(g, (x, y) => { const v = Fv(x, y), m = Math.hypot(...v); return p.F === 'p' ? [v[0] / (m + 1e-9) * Math.min(m * 6, 2), v[1] / (m + 1e-9) * Math.min(m * 6, 2)] : v; }, .3, .14, '#c3cfdd');
    if (p.F === 'p') g.dot(...src, C.red, 5);
    let flux = 0; const N = 720; for (let i = 0; i < N; i++) { const t = 2 * Math.PI * (i + .5) / N, nx = Math.cos(t), ny = Math.sin(t), [u, v] = Fv(p.cx + p.R * nx, p.cy + p.R * ny); flux += (u * nx + v * ny) * p.R * 2 * Math.PI / N; }
    const inside = p.F === 'p' ? (Math.hypot(src[0] - p.cx, src[1] - p.cy) < p.R ? 1 : 0) : p.F === 's' ? 2 * Math.PI * p.R ** 2 : p.F === 'q' ? (2 * p.cx + 1) * Math.PI * p.R ** 2 : 0;
    g.ctx.beginPath(); g.ctx.arc(g.X(p.cx), g.Y(p.cy), p.R * g.sx, 0, 7); g.ctx.fillStyle = 'rgba(26,152,80,.12)'; g.ctx.fill(); g.st(C.green, 2.5); g.ctx.stroke();
    for (let i = 0; i < 16; i++) { const t = 2 * Math.PI * i / 16, x = p.cx + p.R * Math.cos(t), y = p.cy + p.R * Math.sin(t), [u, v] = Fv(x, y), fl = u * Math.cos(t) + v * Math.sin(t), s = p.F === 'p' ? .5 : .18; g.arrow(x, y, x + Math.cos(t) * fl * s, y + Math.sin(t) * fl * s, fl >= 0 ? C.orange : C.purple, 2); }
    return `Outward flux ∮ F · n ds = ${f3(flux)};  total divergence inside ∬ div F dA = ${f3(inside)} ✔`;
  }
};
})();
