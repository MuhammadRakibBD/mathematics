/* Chapters 9–10 — ODEs, Fourier and Laplace: interactive versions of the figures. */
(() => {
const {C, f2, f3} = LF, F = LF.fig;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* 9.2 Picard–Lindelöf existence interval */
F['image157.webp'] = {
  title: 'Interactive: how far does Picard–Lindelöf guarantee a solution?',
  note: 'The rectangle R has half-width a and half-height b around (x₀, y₀); on R the slope is at most M. The solution is trapped in the cone of slopes ±M (amber), so it is guaranteed on |x − x₀| ≤ h = min(a, b/M). Change a, b, M and watch which edge the cone leaves through. The curve shows the actual solution of y′ = M·sin(x + y)·0.9.',
  params: [{id: 'a', label: 'a', min: .3, max: 3, step: .05, val: 2, fmt: f2}, {id: 'b', label: 'b', min: .3, max: 2, step: .05, val: 1, fmt: f2}, {id: 'M', label: 'M', min: .2, max: 3, step: .05, val: 1.2, fmt: f2}],
  anim: {id: 'M', from: .2, to: 3, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const {a, b, M} = p, h = Math.min(a, b / M); g.view(-3.4, 3.4, -2.3, 2.3); g.axes();
    g.rect(-a, -b, 2 * a, 2 * b, 'rgba(46,109,180,.08)', C.navy);
    g.path([[0, 0], [3.4, 3.4 * M], [3.4, -3.4 * M]], null, 0, [], 'rgba(230,126,34,.18)', true); g.path([[0, 0], [-3.4, -3.4 * M], [-3.4, 3.4 * M]], null, 0, [], 'rgba(230,126,34,.18)', true);
    g.line(-3.4, -3.4 * M, 3.4, 3.4 * M, C.orange, 1.2); g.line(-3.4, 3.4 * M, 3.4, -3.4 * M, C.orange, 1.2);
    const f = (x, y) => .9 * M * Math.sin(x + y + .4), sol = dir => { let x = 0, y = 0; const pts = [[0, 0]], hs = .005 * dir; for (let i = 0; i < 800; i++) { const k1 = f(x, y), k2 = f(x + hs / 2, y + hs / 2 * k1), k3 = f(x + hs / 2, y + hs / 2 * k2), k4 = f(x + hs, y + hs * k3); y += hs / 6 * (k1 + 2 * k2 + 2 * k3 + k4); x += hs; pts.push([x, y]); if (Math.abs(x) > 3.4) break; } return pts; };
    const S = [...sol(-1).reverse(), ...sol(1)]; g.path(S, 'rgba(22,160,133,.5)', 1.5, [3, 3]); g.path(S.filter(q => Math.abs(q[0]) <= h), C.teal, 3);
    g.rect(-h, g.y0, 2 * h, .12, 'rgba(26,152,80,.7)'); g.dot(0, 0, C.red, 5);
    return `b/M = ${f2(b / M)} ${b / M < a ? '<' : '≥'} a = ${f2(a)} → h = ${f2(h)}: the cone leaves R through the ${b / M < a ? 'top and bottom' : 'sides'}. A unique solution is guaranteed on |x − x₀| ≤ ${f2(h)}.`;
  }
};

/* 9.7 Orthogonal trajectories */
F['image158.webp'] = {
  title: 'Interactive: parabolas and their orthogonal ellipses',
  note: 'Pick one parabola y = c x² (purple) and one ellipse x² + 2y² = k (teal). Wherever they meet, the slopes multiply to −1: a right angle. The light curves show both whole families.',
  params: [{id: 'c', label: 'c', min: -2, max: 2, step: .05, val: .5, fmt: f2}, {id: 'k', label: 'k', min: .3, max: 6, step: .05, val: 3, fmt: f2}],
  anim: {id: 'c', from: -2, to: 2, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const {c, k} = p; g.eq(0, 0, 2.4); g.axes({step: 1, stepY: 1});
    for (const cc of [-2, -1, -.5, -.25, .25, .5, 1, 2]) g.fn(x => cc * x * x, 'rgba(123,63,160,.2)', 1);
    for (const kk of [.5, 1, 2, 3, 4.5, 6]) { const pts = []; for (let i = 0; i <= 120; i++) { const t = i / 120 * 2 * Math.PI; pts.push([Math.sqrt(kk) * Math.cos(t), Math.sqrt(kk / 2) * Math.sin(t)]); } g.path(pts, 'rgba(22,160,133,.2)', 1); }
    g.fn(x => c * x * x, C.purple, 2.5); const E = []; for (let i = 0; i <= 200; i++) { const t = i / 200 * 2 * Math.PI; E.push([Math.sqrt(k) * Math.cos(t), Math.sqrt(k / 2) * Math.sin(t)]); } g.path(E, C.teal, 2.5);
    if (Math.abs(c) < .01) { g.dot(Math.sqrt(k), 0, C.red, 6); return 'c = 0: the parabola is the x-axis, meeting the ellipse at (±√k, 0) where the ellipse is vertical — still a right angle.'; }
    const u = (-1 + Math.sqrt(1 + 8 * c * c * k)) / (4 * c * c), x = Math.sqrt(u), y = c * u, m1 = 2 * c * x, m2 = -x / (2 * y);
    g.dot(x, y, C.red, 6); g.dot(-x, y, C.red, 6); g.line(x - .5, y - .5 * m1, x + .5, y + .5 * m1, C.red, 1.5); g.line(x - .5 / Math.hypot(1, m2), y - .5 * m2 / Math.hypot(1, m2), x + .5 / Math.hypot(1, m2), y + .5 * m2 / Math.hypot(1, m2), C.red, 1.5);
    return `They meet at (${f2(x)}, ${f2(y)}): parabola slope ${f3(m1)}, ellipse slope ${f3(m2)}, product = ${f3(m1 * m2)} → perpendicular ✔`;
  }
};

/* 9.19 Boundary value problem */
F['image160.webp'] = {
  title: 'Interactive: a boundary value problem may have one, none or infinitely many solutions',
  note: 'y″ + y = 0 with y(0) = 0 leaves the family y = c sin x (move c). The target is y(L) = B. If sin L ≠ 0 exactly one c hits it. If L = π (or a multiple), every curve passes through 0 at L: infinitely many solutions when B = 0, none otherwise.',
  params: [{id: 'L', label: 'L', min: 1, max: 6.5, step: .01, val: 2, fmt: v => (+v).toFixed(2) + (Math.abs(v - Math.PI) < .02 ? ' (π)' : '')}, {id: 'B', label: 'B', min: -1.5, max: 1.5, step: .05, val: 1, fmt: f2}, {id: 'c', label: 'c', min: -2, max: 2, step: .01, val: .5, fmt: f2}],
  anim: {id: 'c', from: -2, to: 2, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    const {L, B, c} = p, piL = Math.abs(Math.sin(L)) < .02; g.view(-.3, 7, -2.3, 2.3); g.axes();
    for (const cc of [-2, -1.5, -1, -.5, .5, 1, 1.5, 2]) g.fn(x => cc * Math.sin(x), 'rgba(123,63,160,.15)', 1, [], 0, 7);
    g.fn(x => c * Math.sin(x), C.purple, 2.5, [], 0, 7); g.dot(0, 0, C.red, 6); g.line(L, -2.3, L, 2.3, C.grey, 1, [4, 4]); g.dot(L, B, C.green, 7);
    const hit = Math.abs(c * Math.sin(L) - B) < .03; if (!piL) { const cs = B / Math.sin(L); g.fn(x => cs * Math.sin(x), C.green, 1.5, [6, 4], 0, L); }
    return piL ? (Math.abs(B) < .03 ? `L ≈ π and B = 0: every c works — infinitely many solutions.` : `L ≈ π but B ≠ 0: every candidate gives y(L) = 0 ≠ B — no solution.`) : `Unique solution: c = B/sin L = ${f3(B / Math.sin(L))}. Your c gives y(L) = ${f3(c * Math.sin(L))}${hit ? ' ✔ on target' : ''}.`;
  }
};

/* 9.20 Laplace transform loop */
F['image161.webp'] = {
  title: 'Interactive: solving y″ + 3y′ + 2y = 0 with the Laplace transform',
  note: 'Choose the initial values y(0) and y′(0). The transform turns the IVP into algebra: Y(s) = (s·y₀ + v₀ + 3y₀)/((s + 1)(s + 2)) = A/(s + 1) + B/(s + 2), so y(t) = A e^(−t) + B e^(−2t). The dots are a direct numerical solution — they land on the curve.',
  params: [{id: 'y0', label: 'y(0)', min: -2, max: 2, step: .05, val: 1, fmt: f2}, {id: 'v0', label: 'y′(0)', min: -4, max: 4, step: .05, val: 0, fmt: f2}],
  anim: {id: 'v0', from: -4, to: 4, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const {y0, v0} = p, A = 2 * y0 + v0, B = -y0 - v0, y = t => A * Math.exp(-t) + B * Math.exp(-2 * t);
    g.view(-.2, 6, -2.2, 2.2); g.axes(); g.fn(y, C.purple, 3, [], 0, 6);
    let Y = y0, V = v0, t = 0; const h = .01; for (let i = 0; i <= 600; i++) { if (i % 30 === 0) g.dot(t, Y, C.orange, 4); const a = -3 * V - 2 * Y; Y += h * V + .5 * h * h * a; const a2 = -3 * (V + h * a) - 2 * Y; V += h * (a + a2) / 2; t += h; }
    const sg = v => (v < 0 ? '− ' : '+ ') + f2(Math.abs(v));
    return `Y(s) = (${f2(y0)}s ${sg(v0 + 3 * y0)}) / ((s + 1)(s + 2)) = ${f2(A)}/(s + 1) ${sg(B)}/(s + 2)  →  y(t) = ${f2(A)}e^(−t) ${sg(B)}e^(−2t).`;
  }
};

/* 10.2 Fourier transform of a pulse */
F['image163.webp'] = {
  title: 'Interactive: narrow pulse, wide spectrum',
  note: 'Change the pulse width a. Its Fourier transform F(ω) = 2 sin(ωa/2)/ω has height a and first zeros at ω = ±2π/a: squeezing the pulse in time spreads it out in frequency (and vice versa).',
  params: [{id: 'a', label: 'Pulse width a', min: .2, max: 4, step: .01, val: 1.5, fmt: f2}],
  anim: {id: 'a', from: 4, to: .2, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const a = p.a, W = g.W, H = g.H; g.panel(-3, 3, -.3, 1.4, 0, 0, W * .4, H); g.axes({step: 1, stepY: .5}); g.path([[-3, 0], [-a / 2, 0], [-a / 2, 1], [a / 2, 1], [a / 2, 0], [3, 0]], C.blue, 2.5); g.label('f(t)', 8, 6, C.blue);
    const Fw = w => Math.abs(w) < 1e-6 ? a : 2 * Math.sin(w * a / 2) / w; g.panel(-30, 30, -1.2, 4.3, W * .4, 0, W * .6, H); g.axes({step: 10, stepY: 1}); g.fn(Fw, C.purple, 2.5, [], -30, 30, 1500); g.label('F(ω)', W * .4 + 8, 6, C.purple);
    const z = 2 * Math.PI / a; g.dot(z, 0, C.orange, 5); g.dot(-z, 0, C.orange, 5);
    return `a = ${f2(a)}: F(0) = ${f2(a)}, main lobe between ω = ±2π/a = ±${f2(z)}. Width × width ≈ ${f2(a * 2 * z)} stays constant (uncertainty principle).`;
  }
};

/* 10.3 Laplace integrand */
F['image164.webp'] = {
  title: 'Interactive: when does the Laplace integral converge?',
  note: 'The integrand is the signal e^(at) times the kernel e^(−st). If s > a the product decays and the shaded area is F(s) = 1/(s − a). Push s below a and the product grows: the integral diverges.',
  params: [{id: 'a', label: 'Growth a of f(t) = e^(at)', min: -1, max: 1, step: .01, val: .2, fmt: f2}, {id: 's', label: 's', min: -.5, max: 2, step: .01, val: .5, fmt: f2}],
  anim: {id: 's', from: 2, to: -.5, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const {a, s} = p, f = t => Math.exp(a * t), k = t => Math.exp(-s * t), pr = t => f(t) * k(t); g.view(-.3, 12, -.2, 3.2); g.axes({step: 2, stepY: 1});
    const A = [[0, 0]]; for (let i = 0; i <= 300; i++) { const t = 12 * i / 300; A.push([t, Math.min(pr(t), 3.2)]); } A.push([12, 0]); g.path(A, null, 0, [], s > a ? 'rgba(26,152,80,.25)' : 'rgba(192,57,43,.2)', true);
    g.fn(f, C.purple, 2, [5, 4], 0, 12); g.fn(k, C.orange, 2, [5, 4], 0, 12); g.fn(pr, s > a ? C.green : C.red, 3, [], 0, 12);
    return s > a ? `s = ${f2(s)} > a = ${f2(a)}: area = F(s) = 1/(s − a) = ${f3(1 / (s - a))}.` : `s = ${f2(s)} ≤ a = ${f2(a)}: the integrand does not decay, the area is infinite — s must exceed a.`;
  }
};

/* 10.3 Pole location → behaviour */
F['image165.webp'] = {
  title: 'Interactive: where the pole sits decides how y(t) behaves',
  note: 'Drag the pole s = σ + iω in the s-plane (left; its mirror image is added). The term e^(st) gives the response on the right: left half-plane decays (stable), right half-plane grows, on the axis it neither grows nor decays; larger |ω| oscillates faster.',
  params: [{id: 'z', label: 'Time window', min: 5, max: 20, step: 1, val: 10}],
  init(p) { p.sg = -.3; p.om = 3; },
  drag: [{at: p => [p.sg, p.om], set: (p, x, y) => { p.sg = +clamp(x, -1.5, 1).toFixed(2); p.om = +clamp(y, 0, 6).toFixed(2); }}],
  draw(g, p) {
    const W = g.W, H = g.H, {sg, om} = p;
    g.panel(-1.6, 1.1, -6.5, 6.5, 0, 0, W * .36, H); g.rect(-1.6, -6.5, 1.6, 13, 'rgba(26,152,80,.1)'); g.rect(0, -6.5, 1.1, 13, 'rgba(192,57,43,.08)'); g.line(-1.6, 0, 1.1, 0, '#9aa7b6', 1); g.line(0, -6.5, 0, 6.5, '#9aa7b6', 1);
    g.text('×', sg, om, C.navy, 'center'); g.text('×', sg, -om, 'rgba(31,78,121,.5)', 'center'); g.label('s-plane', 8, 6, C.ink);
    const T = p.z, y = t => Math.exp(sg * t) * Math.cos(om * t), lim = Math.max(1.2, Math.min(8, Math.exp(sg * T)));
    g.panel(0, T, -lim, lim, W * .36, 0, W * .64, H); g.axes({step: T / 5, stepY: lim / 2}); g.fn(t => Math.exp(sg * t), 'rgba(230,126,34,.6)', 1.5, [5, 4], 0, T); g.fn(t => -Math.exp(sg * t), 'rgba(230,126,34,.6)', 1.5, [5, 4], 0, T); g.fn(y, C.purple, 2.5, [], 0, T, 1200);
    g.panel(-1.6, 1.1, -6.5, 6.5, 0, 0, W * .36, H);
    return `Pole at ${f2(sg)} ± ${f2(om)}i → y(t) = e^(${f2(sg)}t)cos(${f2(om)}t): ${Math.abs(sg) < .03 ? 'steady oscillation (on the axis)' : sg < 0 ? 'decays — stable' : 'grows — unstable'}${om < .05 ? ', no oscillation (real pole)' : `, period ${f2(2 * Math.PI / om)}`}.`;
  }
};
})();
