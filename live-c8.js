/* Chapter 8 — Complex Analysis: interactive versions of the figures. */
(() => {
const {C, f2, f3} = LF, F = LF.fig;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = v => +(+v).toFixed(2);
const cm = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], cd = (a, b) => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, cexp = z => [Math.exp(z[0]) * Math.cos(z[1]), Math.exp(z[0]) * Math.sin(z[1])];
const cs = z => `${f2(z[0])} ${z[1] < 0 ? '−' : '+'} ${f2(Math.abs(z[1]))}i`;
const dv = (kx, ky, lim = 2) => ({at: p => [p[kx], p[ky]], set: (p, x, y) => { p[kx] = r2(clamp(x, -lim, lim)); p[ky] = r2(clamp(y, -lim, lim)); }});

/* 8.1 Derivative from every direction */
const FN = {sq: [z => cm(z, z), 'z²'], conj: [z => [z[0], -z[1]], 'z̄'], abs2: [z => [z[0] ** 2 + z[1] ** 2, 0], '|z|²'], exp: [cexp, 'eᶻ']};
F['image149.webp'] = {
  title: 'Interactive: does the difference quotient agree from every direction?',
  note: 'Left: z₀ (drag it) and the points z₀ + Δz all around it. Right: the difference quotients [f(z₀ + Δz) − f(z₀)]/Δz, one dot per direction. Shrink |Δz|: for z² the dots collapse to one value f′(z₀); for z̄ they stay spread on a circle — no derivative; for |z|² they collapse only at z₀ = 0.',
  params: [{id: 'f', label: 'f', type: 'select', options: Object.entries(FN).map(([k, v]) => [k, v[1]]), val: 'conj'}, {id: 'h', label: '|Δz|', min: .01, max: 1, step: .01, val: .6, fmt: f2}],
  anim: {id: 'h', from: 1, to: .01, dur: 6000, mode: 'bounce'},
  init(p) { p.zx = .6; p.zy = .4; },
  drag: [dv('zx', 'zy', 1.4)],
  draw(g, p) {
    const f = FN[p.f][0], z0 = [p.zx, p.zy], h = p.h, W = g.W, H = g.H;
    g.panel(-1.6, 1.6, -1.6, 1.6, 0, 0, W / 2, H); g.line(-1.6, 0, 1.6, 0, '#c3cfdd', 1); g.line(0, -1.6, 0, 1.6, '#c3cfdd', 1);
    const Q = []; for (let k = 0; k < 16; k++) { const a = 2 * Math.PI * k / 16, dz = [h * Math.cos(a), h * Math.sin(a)], z = [z0[0] + dz[0], z0[1] + dz[1]]; g.arrow(z[0], z[1], z0[0] + dz[0] * .25, z0[1] + dz[1] * .25, 'rgba(123,63,160,.6)', 1.5); const df = f(z), f0 = f(z0); Q.push(cd([df[0] - f0[0], df[1] - f0[1]], dz)); }
    g.dot(...z0, C.ink, 6); g.label('z-plane', 8, 6, C.ink);
    let cx = 0, cy = 0; Q.forEach(q => { cx += q[0] / 16; cy += q[1] / 16; }); const spread = Math.max(...Q.map(q => Math.hypot(q[0] - cx, q[1] - cy)));
    const R = Math.max(2.5, Math.hypot(cx, cy) + 1.5); g.panel(cx - R, cx + R, cy - R, cy + R, W / 2, 0, W / 2, H); g.line(g.x0, 0, g.x1, 0, '#c3cfdd', 1); g.line(0, g.y0, 0, g.y1, '#c3cfdd', 1);
    Q.forEach((q, k) => g.dot(q[0], q[1], `hsl(${k * 22},60%,45%)`, 5)); g.label('difference quotients', W / 2 + 8, 6, C.purple);
    g.ctx.beginPath(); g.ctx.moveTo(W / 2, 0); g.ctx.lineTo(W / 2, H); g.st('#dde4ee', 1); g.ctx.stroke();
    g.panel(-1.6, 1.6, -1.6, 1.6, 0, 0, W / 2, H);
    return spread < .05 ? `All 16 directions give ≈ ${cs([cx, cy])}: f′(z₀) exists.` : `The quotients still differ by up to ${f2(spread)} between directions` + (p.f === 'conj' ? ' — for z̄ they never agree: not differentiable anywhere.' : p.f === 'abs2' ? ' — for |z|² they agree only at z₀ = 0 (differentiable there, analytic nowhere).' : '; shrink |Δz|.');
  }
};

/* 8.2 Cauchy–Riemann: local map is rotate + scale */
F['image150.webp'] = {
  title: 'Interactive: Cauchy–Riemann — the local map is a rotation and scaling',
  note: 'Drag z₀. A tiny square at z₀ is mapped by f (shown magnified). If the Cauchy–Riemann equations hold, the Jacobian is [[a, −b], [b, a]]: the square is only turned and scaled, right angles survive. Otherwise it is sheared into a parallelogram.',
  params: [{id: 'f', label: 'f', type: 'select', options: [['sq', 'z²'], ['exp', 'eᶻ'], ['conj', 'z̄'], ['mix', 'x² + i y']], val: 'sq'}],
  init(p) { p.zx = .8; p.zy = .5; },
  drag: [dv('zx', 'zy', 1.5)],
  draw(g, p) {
    const x = p.zx, y = p.zy, J = {sq: [2 * x, -2 * y, 2 * y, 2 * x], exp: [Math.exp(x) * Math.cos(y), -Math.exp(x) * Math.sin(y), Math.exp(x) * Math.sin(y), Math.exp(x) * Math.cos(y)], conj: [1, 0, 0, -1], mix: [2 * x, 0, 0, 1]}[p.f], [ux, uy, vx, vy] = J;
    const W = g.W, H = g.H; g.panel(-2, 2, -2, 2, 0, 0, W / 2, H); g.axes({ticks: false}); const s = .35;
    g.path([[x, y], [x + s, y], [x + s, y + s], [x, y + s]], C.purple, 2, [], 'rgba(123,63,160,.15)', true); g.dot(x, y, C.purple, 5); g.label('z near z₀', 8, 6, C.purple);
    const sc = .9 / Math.max(.3, Math.hypot(ux, vx), Math.hypot(uy, vy)), M = ([a, b]) => [sc * (ux * a + uy * b), sc * (vx * a + vy * b)];
    g.panel(-1.4, 1.4, -1.4, 1.4, W / 2, 0, W / 2, H); g.axes({ticks: false}); g.path([[0, 0], M([1, 0]), M([1, 1]), M([0, 1])], C.green, 2, [], 'rgba(26,152,80,.18)', true); g.label('image (magnified)', W / 2 + 8, 6, C.green);
    g.panel(-2, 2, -2, 2, 0, 0, W / 2, H);
    const cr = Math.abs(ux - vy) < 1e-9 && Math.abs(uy + vx) < 1e-9;
    return `uₓ = ${f2(ux)}, v_y = ${f2(vy)}, u_y = ${f2(uy)}, −vₓ = ${f2(-vx)} → ` + (cr ? `Cauchy–Riemann hold: f′(z₀) = ${cs([ux, vx])}, a pure rotate + scale.` : 'Cauchy–Riemann fail: the square is distorted, f is not complex-differentiable here.');
  }
};

/* 8.4 Complex numbers as matrices */
F['image151.webp'] = {
  title: 'Interactive: multiplying by z = rotating and stretching',
  note: 'Drag z (orange) and w (blue). The product zw (green) has angle arg z + arg w and length |z|·|w|: the matrix [[a, −b], [b, a]] of z rotates w by arg z and stretches it by |z|. Put z = i and you get the quarter-turn J with J² = −I.',
  params: [{id: 'n', label: 'Apply z this many times', min: 1, max: 4, step: 1, val: 1}],
  anim: {id: 'n', from: 1, to: 4, dur: 5000, mode: 'bounce'},
  init(p) { p.ax = .8; p.ay = .6; p.bx = 1.2; p.by = .3; },
  drag: [dv('ax', 'ay', 1.6), dv('bx', 'by', 1.6)],
  draw(g, p) {
    const z = [p.ax, p.ay], w = [p.bx, p.by], n = Math.round(p.n); g.eq(0, 0, 2.4); g.axes({step: 1, stepY: 1});
    g.ctx.beginPath(); g.ctx.arc(g.X(0), g.Y(0), g.sx, 0, 7); g.st('#e1e7ef', 1); g.ctx.stroke();
    let v = w; const pts = [w]; for (let k = 0; k < n; k++) { v = cm(z, v); pts.push(v); } pts.forEach((q, k) => k && g.arrow(0, 0, ...q, k === n ? C.green : 'rgba(26,152,80,.35)', k === n ? 3 : 1.5));
    g.arrow(0, 0, ...z, C.orange, 3); g.arrow(0, 0, ...w, C.blue, 3); g.text('z', z[0], z[1], C.orange, 'left', 'bottom', 4); g.text('w', w[0], w[1], C.blue, 'left', 'bottom', 4); g.text(n > 1 ? `z${LF.sup(n)}w` : 'zw', v[0], v[1], C.green, 'left', 'bottom', 4);
    return `z = ${cs(z)} ↔ [[${f2(z[0])}, ${f2(-z[1])}], [${f2(z[1])}, ${f2(z[0])}]];  ${n > 1 ? `z${LF.sup(n)}w` : 'zw'} = ${cs(v)}, |z| = ${f2(Math.hypot(...z))}, arg z = ${(Math.atan2(z[1], z[0]) * 180 / Math.PI).toFixed(0)}°.`;
  }
};

/* 8.6 Riemann surfaces */
F['image152.webp'] = {
  title: 'Interactive: walking around 0 on the Riemann surface',
  note: 'Move z once round the origin (left). The value of √z (right) only makes half a turn, so after one loop you land on −√z — the other sheet; a second loop brings you back. For log z each loop adds 2πi, so you climb forever and never return.',
  params: [{id: 'f', label: 'f', type: 'select', options: [['sqrt', '√z (two sheets)'], ['log', 'log z (infinitely many)']], val: 'sqrt'}, {id: 't', label: 'Angle travelled θ', min: 0, max: 4 * Math.PI, step: .01, val: 1.5, fmt: v => (v / Math.PI).toFixed(2) + 'π'}],
  anim: {id: 't', from: 0, to: 4 * Math.PI, dur: 9000, mode: 'loop'},
  draw(g, p) {
    const r = 1.3, t = p.t, W = g.W, H = g.H; g.panel(-1.8, 1.8, -1.8, 1.8, 0, 0, W / 2, H); g.axes({ticks: false}); g.line(0, 0, -1.8, 0, C.red, 2.5, [6, 4]); g.label('cut', 8, g.Y(0) + 4, C.red);
    const path = []; for (let i = 0; i <= 200; i++) { const s = t * i / 200, rr = r - .06 * s; path.push([rr * Math.cos(s), rr * Math.sin(s)]); } g.path(path, t < 2 * Math.PI ? C.purple : C.teal, 2);
    const z = [r * Math.cos(t), r * Math.sin(t)]; g.dot(...z, C.orange, 6); g.label('z-plane', 8, 6, C.ink);
    if (p.f === 'sqrt') { const w = [Math.sqrt(r) * Math.cos(t / 2), Math.sqrt(r) * Math.sin(t / 2)]; g.panel(-1.8, 1.8, -1.8, 1.8, W / 2, 0, W / 2, H); g.axes({ticks: false}); const pw = []; for (let i = 0; i <= 200; i++) { const s = t * i / 200; pw.push([Math.sqrt(r) * Math.cos(s / 2), Math.sqrt(r) * Math.sin(s / 2)]); } g.path(pw, C.green, 2); g.dot(Math.sqrt(r), 0, C.ink, 4, true); g.dot(...w, C.orange, 6); g.label('values of √z', W / 2 + 8, 6, C.green);
      const sheet = Math.floor(t / (2 * Math.PI)) % 2 + 1; return `θ = ${(t / Math.PI).toFixed(2)}π: √z = ${cs(w)} — sheet ${sheet}${t >= 2 * Math.PI - .02 && t < 2 * Math.PI + .1 ? ' (after one loop you are at −√z, the other branch)' : ''}.`; }
    g.panel(-2, 2, -1, 13.5, W / 2, 0, W / 2, H); g.line(0, -1, 0, 13.5, '#c3cfdd', 1); for (let k = 0; k <= 2; k++) g.line(-2, 2 * Math.PI * k, 2, 2 * Math.PI * k, '#e1e7ef', 1);
    const lw = [Math.log(r), t]; const pl = []; for (let i = 0; i <= 100; i++) pl.push([Math.log(r), t * i / 100]); g.path(pl, C.green, 3); g.dot(...lw, C.orange, 6); g.label('values of log z', W / 2 + 8, 6, C.green);
    return `log z = ${f3(lw[0])} + ${f3(lw[1])}i: each loop adds 2πi ≈ 6.283i — an endless staircase.`;
  }
};

/* 8.7 Cauchy's theorem */
F['image153.webp'] = {
  title: 'Interactive: ∮ f dz around a circle',
  note: 'Drag the circle C and change its radius. When f is analytic inside and on C the integral is 0. Enclose the singularity (red) and the answer jumps: 2πi for 1/z (the hypothesis matters), but still 0 for 1/z² (no residue).',
  params: [{id: 'f', label: 'f', type: 'select', options: [['sq', 'z² (entire)'], ['inv', '1/z'], ['inv2', '1/z²'], ['exp', 'eᶻ/(z − 0.5)']], val: 'inv'}, {id: 'R', label: 'radius', min: .1, max: 1.5, step: .01, val: .8, fmt: f2}],
  anim: {id: 'R', from: .1, to: 1.5, dur: 6000, mode: 'bounce'},
  init(p) { p.cx = .9; p.cy = .3; },
  drag: [dv('cx', 'cy', 1.6)],
  draw(g, p) {
    const f = {sq: z => cm(z, z), inv: z => cd([1, 0], z), inv2: z => cd([1, 0], cm(z, z)), exp: z => cd(cexp(z), [z[0] - .5, z[1]])}[p.f], sing = {sq: null, inv: [0, 0], inv2: [0, 0], exp: [.5, 0]}[p.f];
    g.eq(0, 0, 2.2); g.axes({step: 1, stepY: 1}); if (sing) g.dot(...sing, C.red, 6);
    let I = [0, 0]; const N = 2000; for (let k = 0; k < N; k++) { const t1 = 2 * Math.PI * k / N, t2 = 2 * Math.PI * (k + 1) / N, z1 = [p.cx + p.R * Math.cos(t1), p.cy + p.R * Math.sin(t1)], z2 = [p.cx + p.R * Math.cos(t2), p.cy + p.R * Math.sin(t2)], zm = [(z1[0] + z2[0]) / 2, (z1[1] + z2[1]) / 2], fz = f(zm), dz = [z2[0] - z1[0], z2[1] - z1[1]], pr = cm(fz, dz); I = [I[0] + pr[0], I[1] + pr[1]]; }
    const inside = sing && Math.hypot(sing[0] - p.cx, sing[1] - p.cy) < p.R; g.ctx.beginPath(); g.ctx.arc(g.X(p.cx), g.Y(p.cy), p.R * g.sx, 0, 7); g.ctx.fillStyle = inside ? 'rgba(192,57,43,.08)' : 'rgba(26,152,80,.1)'; g.ctx.fill(); g.st(inside ? C.red : C.green, 2.5); g.ctx.stroke();
    g.arrow(p.cx + p.R, p.cy - .05, p.cx + p.R, p.cy + .2, inside ? C.red : C.green, 2.5);
    return `∮_C f dz = ${cs(I)}` + (inside ? ` — the singularity is inside C (2πi ≈ 6.283i).` : ' ≈ 0: f is analytic inside and on C (Cauchy–Goursat).');
  }
};

/* 8.11 Zeros are isolated */
F['image154.webp'] = {
  title: 'Interactive: zeros of an analytic function are isolated',
  note: 'Colour shows |f| (dark = small). For f(z) = z³(z − 1)(z + 0.5i) every zero sits alone with a zero-free disc around it, however far you zoom in. For sin(1/z) the zeros 1/(kπ) pile up at 0 — possible only because 0 is not in the domain.',
  params: [{id: 'f', label: 'f', type: 'select', options: [['poly', 'z³(z − 1)(z + 0.5i)'], ['s1z', 'sin(1/z) on ℂ \\ {0}']], val: 'poly'}, {id: 'z', label: 'Zoom into 0', min: 0, max: 2.2, step: .01, val: 0, fmt: v => '×' + Math.pow(10, v).toFixed(1)}],
  anim: {id: 'z', from: 0, to: 2.2, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const w = 1.6 / Math.pow(10, p.z), poly = p.f === 'poly', f = poly ? (z => { const z3 = cm(cm(z, z), z); return cm(cm(z3, [z[0] - 1, z[1]]), [z[0], z[1] + .5]); }) : (z => { const u = cd([1, 0], z); return [Math.sin(u[0]) * Math.cosh(u[1]), Math.cos(u[0]) * Math.sinh(u[1])]; });
    g.eq(0, 0, w); const n = 90, c = g.ctx; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = g.x0 + (g.x1 - g.x0) * (i + .5) / n, y = g.y0 + (g.y1 - g.y0) * (j + .5) / n, m = Math.hypot(...f([x, y])), t = Math.max(0, Math.min(1, (Math.log10(m + 1e-12) + 3) / 4)); c.fillStyle = `hsl(215,55%,${12 + 80 * t}%)`; c.fillRect(g.X(g.x0 + (g.x1 - g.x0) * i / n), g.Y(g.y0 + (g.y1 - g.y0) * (j + 1) / n), (g.x1 - g.x0) / n * g.sx + 1, (g.y1 - g.y0) / n * g.sy + 1); }
    const zeros = poly ? [[0, 0], [1, 0], [0, -.5]] : [...Array(400)].flatMap((_, k) => k ? [[1 / (k * Math.PI), 0], [-1 / (k * Math.PI), 0]] : []);
    zeros.filter(z => Math.abs(z[0]) < w * 2 && Math.abs(z[1]) < w * 2).forEach(z => g.dot(...z, C.orange, 4));
    if (poly) { g.ctx.beginPath(); g.ctx.arc(g.X(0), g.Y(0), Math.min(.45, w * .6) * g.sx, 0, 7); g.st(C.teal, 2, [5, 4]); g.ctx.stroke(); }
    const vis = zeros.filter(z => Math.abs(z[0]) < w && Math.abs(z[1]) < w).length;
    return `Window ±${w.toFixed(3)}: ${vis} zero${vis === 1 ? '' : 's'} visible. ` + (poly ? 'The zero at 0 (order 3) keeps a zero-free disc (dashed) at every zoom: isolated.' : 'More zeros appear at every zoom — they accumulate at 0, which is allowed only because f is not analytic at 0.');
  }
};

/* 8.13 Laurent series and singularities */
F['image155.webp'] = {
  title: 'Interactive: removable, pole or essential?',
  note: 'Top: sizes of the Laurent coefficients |aₖ| (coral = principal part, k < 0). Bottom: |f(z)| as z approaches z₀ = 0 along a ray at angle φ. Removable: |f| stays bounded. Pole of order m: |f| ~ 1/rᵐ in every direction. Essential (e^(1/z)): the behaviour depends wildly on the direction — turn φ.',
  params: [{id: 'f', label: 'f', type: 'select', options: [['rem', 'sin z / z (removable)'], ['p1', '1/z (pole, order 1)'], ['p3', '1/z³ + 1/z (pole, order 3)'], ['ess', 'e^(1/z) (essential)']], val: 'ess'}, {id: 'ph', label: 'Direction φ (degrees)', min: 0, max: 360, step: 1, val: 0}],
  anim: {id: 'ph', from: 0, to: 360, dur: 9000, mode: 'loop'},
  draw(g, p) {
    const coef = {rem: k => k >= 0 && k % 2 === 0 ? 1 / LF.fact(k + 1) : 0, p1: k => k === -1 ? 1 : 0, p3: k => k === -3 || k === -1 ? 1 : 0, ess: k => k <= 0 ? 1 / LF.fact(-k) : 0}[p.f];
    const fz = {rem: z => { const s = [Math.sin(z[0]) * Math.cosh(z[1]), Math.cos(z[0]) * Math.sinh(z[1])]; return cd(s, z); }, p1: z => cd([1, 0], z), p3: z => { const a = cd([1, 0], cm(cm(z, z), z)), b = cd([1, 0], z); return [a[0] + b[0], a[1] + b[1]]; }, ess: z => cexp(cd([1, 0], z))}[p.f];
    const H = g.H, W = g.W; g.panel(-6.5, 6.5, 0, 1.15, 0, 0, W, H * .4); g.line(-6.5, 0, 6.5, 0, '#9aa7b6', 1);
    for (let k = -6; k <= 6; k++) { const v = Math.min(1, coef(k)); if (v > 0) g.line(k, 0, k, v, k < 0 ? C.red : C.blue, 6); else g.dot(k, .03, k < 0 ? C.red : C.blue, 4, true); g.text(String(k), k, 0, '#6b7685', 'center', 'top', 0, 3); }
    g.label('|aₖ|', 8, 4, C.ink);
    const ph = p.ph * Math.PI / 180, rs = []; for (let i = 0; i <= 300; i++) { const r = .03 + 1.5 * i / 300, m = Math.hypot(...fz([r * Math.cos(ph), r * Math.sin(ph)])); rs.push([r, Math.log10(m + 1e-30)]); }
    g.panel(0, 1.55, -6, 8, 0, H * .42, W, H * .58); g.line(0, 0, 1.55, 0, '#9aa7b6', 1); g.line(0, -6, 0, 8, '#9aa7b6', 1); g.path(rs.map(([r, l]) => [r, Math.max(-6, Math.min(8, l))]), C.purple, 2.5); g.label('log₁₀ |f(z)| vs |z|  (z₀ at the left edge)', 8, H * .42 + 4, C.purple);
    const near = Math.hypot(...fz([.05 * Math.cos(ph), .05 * Math.sin(ph)]));
    return `At |z| = 0.05, φ = ${p.ph}°: |f| = ${near.toExponential(2)}. ` + {rem: 'Bounded near 0: removable (define f(0) = 1).', p1: 'Blows up like 1/r in every direction: simple pole.', p3: 'Blows up like 1/r³ in every direction: pole of order 3.', ess: 'Infinitely many negative terms: near 0 e^(1/z) can be huge (φ ≈ 0), tiny (φ ≈ 180°) or swing round the unit circle (φ ≈ 90°) — essential singularity.'}[p.f];
  }
};
})();
