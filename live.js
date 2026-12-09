/* Interactive figures: sliders + Play animations for key concepts.
   Each entry: section id -> list of widgets {title, note, params, anim, draw(g,p) -> readout text}. */
(() => {
const C = {navy:'#1F4E79', blue:'#2E6DB4', orange:'#e67e22', green:'#1a9850', red:'#c0392b', purple:'#7b3fa0', teal:'#16a085', grey:'#8a96a6', ink:'#1c2633', light:'#e8eef6'};
const FONT = '14px Papyrus, Cambria, "Segoe UI Symbol", serif';
const f2 = v => (Math.abs(v) < 5e-4 ? 0 : v).toFixed(2), f3 = v => (Math.abs(v) < 5e-5 ? 0 : v).toFixed(3);
const fact = n => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };

/* ---------- tiny plotting helper ---------- */
function G(cv) {
  const g = {cv, ctx: cv.getContext('2d')};
  g.size = () => { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; g.W = r.width; g.H = r.height; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); g.ctx.setTransform(d, 0, 0, d, 0, 0); g.narrow = g.W < 520; };
  g.view = (x0, x1, y0, y1, pad = 26) => { Object.assign(g, {x0, x1, y0, y1, pad}); g.sx = (g.W - 2 * pad) / (x1 - x0); g.sy = (g.H - 2 * pad) / (y1 - y0); g.ox = pad; g.oy = pad; };
  g.eq = (cx, cy, half, pad = 20) => { const s = Math.min(g.W, g.H) - 2 * pad, k = s / (2 * half); g.sx = g.sy = k; g.x0 = cx - (g.W / 2) / k; g.x1 = cx + (g.W / 2) / k; g.y0 = cy - (g.H / 2) / k; g.y1 = cy + (g.H / 2) / k; g.ox = 0; g.oy = 0; };
  g.box = null;
  g.panel = (x0, x1, y0, y1, bx, by, bw, bh, pad = 22) => { Object.assign(g, {x0, x1, y0, y1}); g.sx = (bw - 2 * pad) / (x1 - x0); g.sy = (bh - 2 * pad) / (y1 - y0); g.ox = bx + pad; g.oy = g.H - (by + bh) + pad; };
  g.ix = px => g.x0 + (px - g.ox) / g.sx;
  g.iy = py => g.y0 + (g.H - g.oy - py) / g.sy;
  g.cam = (az, el, scale, cx = 0, cy = 0) => { g.c3 = {ca: Math.cos(az), sa: Math.sin(az), ce: Math.cos(el), se: Math.sin(el), k: scale * Math.min(g.W, g.H) / 2, cx: g.W / 2 + cx, cy: g.H / 2 + cy}; };
  g.P = (x, y, z) => { const c = g.c3, X = c.ca * x - c.sa * y, Y = c.sa * x + c.ca * y, Z = z * c.ce - Y * c.se; return [c.cx + X * c.k, c.cy - Z * c.k]; };
  g.l3 = (a, b, color = C.ink, w = 1.5, dash = []) => { const c = g.ctx, A = g.P(...a), B = g.P(...b); g.st(color, w, dash); c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.stroke(); };
  g.path3 = (pts, color, w = 1.5, dash = [], fill = null, close = false) => { const c = g.ctx; if (!pts.length) return; c.beginPath(); pts.forEach((q, i) => { const [x, y] = g.P(...q); i ? c.lineTo(x, y) : c.moveTo(x, y); }); if (close) c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (color) { g.st(color, w, dash); c.stroke(); } };
  g.dot3 = (q, color = C.ink, r = 4) => { const [x, y] = g.P(...q), c = g.ctx; c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = color; c.fill(); };
  g.text3 = (sx, q, color = C.ink, align = 'center') => { const [x, y] = g.P(...q), c = g.ctx; c.font = FONT; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(sx, x, y); };
  g.axes3 = (L = 1.3, lab = ['x', 'y', 'z']) => { [[L, 0, 0], [0, L, 0], [0, 0, L]].forEach((e, i) => { g.l3([0, 0, 0], e, '#9aa7b6', 1.2); g.text3(lab[i], e.map(v => v * 1.08), '#6b7685'); }); };
  g.X = x => g.ox + (x - g.x0) * g.sx;
  g.Y = y => g.H - g.oy - (y - g.y0) * g.sy;
  g.clear = () => { const c = g.ctx; c.clearRect(0, 0, g.W, g.H); c.fillStyle = '#fff'; c.fillRect(0, 0, g.W, g.H); };
  g.st = (color = C.ink, w = 1.5, dash = []) => { const c = g.ctx; c.strokeStyle = color; c.lineWidth = w; c.setLineDash(dash); };
  g.line = (x1, y1, x2, y2, color, w, dash) => { const c = g.ctx; g.st(color, w, dash); c.beginPath(); c.moveTo(g.X(x1), g.Y(y1)); c.lineTo(g.X(x2), g.Y(y2)); c.stroke(); };
  g.path = (pts, color, w = 2, dash = [], fill = null, close = false) => {
    const c = g.ctx; if (!pts.length) return; c.beginPath(); let pen = false;
    for (const [x, y] of pts) { if (!isFinite(y) || !isFinite(x)) { pen = false; continue; } const px = g.X(x), py = g.Y(y); if (!pen) { c.moveTo(px, py); pen = true; } else c.lineTo(px, py); }
    if (close) c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (color) { g.st(color, w, dash); c.stroke(); }
  };
  g.fn = (f, color, w = 2, dash = [], a = g.x0, b = g.x1, n = 500) => {
    const pts = []; const lim = (g.y1 - g.y0) * 4;
    for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; let y = f(x); if (!isFinite(y) || y > g.y1 + lim || y < g.y0 - lim) y = NaN; pts.push([x, y]); }
    g.ctx.save(); g.ctx.beginPath(); g.ctx.rect(0, 0, g.W, g.H); g.ctx.clip(); g.path(pts, color, w, dash); g.ctx.restore();
  };
  g.rect = (x, y, w, h, fill, stroke) => { const c = g.ctx; const X = g.X(x), Y = g.Y(y + h), W = w * g.sx, H = h * g.sy; if (fill) { c.fillStyle = fill; c.fillRect(X, Y, W, H); } if (stroke) { g.st(stroke, 1); c.strokeRect(X, Y, W, H); } };
  g.dot = (x, y, color = C.ink, r = 4, hollow = false) => { const c = g.ctx; c.beginPath(); c.arc(g.X(x), g.Y(y), r, 0, 7); if (hollow) { c.fillStyle = '#fff'; c.fill(); g.st(color, 2); c.stroke(); } else { c.fillStyle = color; c.fill(); } };
  g.text = (s, x, y, color = C.ink, align = 'left', base = 'middle', dx = 0, dy = 0) => { const c = g.ctx; c.font = FONT; c.fillStyle = color; c.textAlign = align; c.textBaseline = base; c.fillText(s, g.X(x) + dx, g.Y(y) + dy); };
  g.label = (s, px, py, color = C.ink, align = 'left') => { const c = g.ctx; c.font = FONT; c.textAlign = align; c.textBaseline = 'top'; const w = c.measureText(s).width; const x = align === 'right' ? px - w : align === 'center' ? px - w / 2 : px; c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(x - 4, py - 3, w + 8, 21); c.fillStyle = color; c.fillText(s, px, py); };
  g.arrow = (x1, y1, x2, y2, color, w = 2.5) => {
    g.line(x1, y1, x2, y2, color, w); const c = g.ctx, X1 = g.X(x1), Y1 = g.Y(y1), X2 = g.X(x2), Y2 = g.Y(y2), a = Math.atan2(Y2 - Y1, X2 - X1), L = Math.min(11, Math.hypot(X2 - X1, Y2 - Y1) * .4);
    c.beginPath(); c.moveTo(X2, Y2); c.lineTo(X2 - L * Math.cos(a - .4), Y2 - L * Math.sin(a - .4)); c.lineTo(X2 - L * Math.cos(a + .4), Y2 - L * Math.sin(a + .4)); c.closePath(); c.fillStyle = color; c.fill();
  };
  g.axes = (opt = {}) => {
    const c = g.ctx, step = opt.step || niceStep(g.x1 - g.x0, g.narrow ? 5 : 9), stepY = opt.stepY || niceStep(g.y1 - g.y0, 6);
    if (opt.grid !== false) { g.st('#edf1f6', 1); c.beginPath(); for (let x = Math.ceil(g.x0 / step) * step; x <= g.x1; x += step) { c.moveTo(g.X(x), 0); c.lineTo(g.X(x), g.H); } for (let y = Math.ceil(g.y0 / stepY) * stepY; y <= g.y1; y += stepY) { c.moveTo(0, g.Y(y)); c.lineTo(g.W, g.Y(y)); } c.stroke(); }
    const ax = Math.min(Math.max(0, g.y0), g.y1), ay = Math.min(Math.max(0, g.x0), g.x1);
    g.line(g.x0, ax, g.x1, ax, '#9aa7b6', 1.2); g.line(ay, g.y0, ay, g.y1, '#9aa7b6', 1.2);
    if (opt.ticks === false) return; c.font = '12px Cambria, serif'; c.fillStyle = '#6b7685';
    c.textAlign = 'center'; c.textBaseline = 'top';
    for (let x = Math.ceil(g.x0 / step) * step; x <= g.x1 + 1e-9; x += step) if (Math.abs(x) > 1e-9 && g.X(x) > 12 && g.X(x) < g.W - 12) c.fillText(opt.fx ? opt.fx(x) : +x.toFixed(4) + '', g.X(x), g.Y(ax) + 4);
    c.textAlign = 'right'; c.textBaseline = 'middle';
    for (let y = Math.ceil(g.y0 / stepY) * stepY; y <= g.y1 + 1e-9; y += stepY) if (Math.abs(y) > 1e-9 && g.Y(y) > 10 && g.Y(y) < g.H - 10) c.fillText(+y.toFixed(4) + '', g.X(ay) - 5, g.Y(y));
  };
  return g;
}
function niceStep(range, n) { const raw = range / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; }

/* ---------- widgets ---------- */
const W = {};

W.epsdelta = {
  title: 'Interactive: the ε–δ game',
  note: 'Shrink ε (the orange band around the limit). A δ-strip (blue) that keeps the graph inside the band must still exist. Switch to the jump function to see the game lost.',
  params: [{id: 'f', label: 'Function', type: 'select', options: [['sq', 'f(x) = x², a = 1, ℓ = 1'], ['jump', 'jump at 1, try ℓ = 1.5']], val: 'sq'},
           {id: 'eps', label: 'ε', min: .05, max: 1, step: .01, val: .6, fmt: f2}],
  anim: {id: 'eps', from: 1, to: .05, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    g.view(-.1, 2.1, -.3, 3.3); g.axes();
    const jump = p.f === 'jump', L = jump ? 1.5 : 1, f = jump ? (x => x < 1 ? 1 : 2) : (x => x * x), e = p.eps;
    let d = jump ? (e > .5 ? .6 : 0) : Math.min(1 - Math.sqrt(Math.max(0, 1 - e)), Math.sqrt(1 + e) - 1);
    g.rect(g.x0, L - e, g.x1 - g.x0, 2 * e, 'rgba(230,126,34,.16)');
    g.line(g.x0, L - e, g.x1, L - e, C.orange, 1, [5, 4]); g.line(g.x0, L + e, g.x1, L + e, C.orange, 1, [5, 4]);
    const dShow = jump && !d ? .25 : d;
    g.rect(1 - dShow, g.y0, 2 * dShow, g.y1 - g.y0, jump && !d ? 'rgba(192,57,43,.10)' : 'rgba(46,109,180,.16)');
    if (jump) { g.fn(f, C.navy, 2.5, [], 0, .999); g.fn(f, C.navy, 2.5, [], 1, 2.1); g.dot(1, 1, C.navy, 4, true); g.dot(1, 2, C.navy, 4); }
    else g.fn(f, C.navy, 2.5);
    g.fn(f, d ? C.green : C.red, 4.5, [], 1 - dShow, 1 + dShow);
    g.line(g.x0, L, g.x1, L, C.orange, 1.2); g.label('ℓ = ' + L, 8, g.Y(L) - 22, C.orange);
    g.dot(1, L, C.orange, 4, true);
    return d ? `ε = ${f2(e)}  →  δ = ${f3(d)} works: every x with 0 < |x − 1| < δ gives |f(x) − ${L}| < ε.`
             : `ε = ${f2(e)}: no δ works. Any strip around 1 contains points where f = 1 or 2, both at distance 0.5 ≥ ε from 1.5, so 1.5 is not the limit.`;
  }
};

W.mvt = {
  title: 'Interactive: the Mean Value Theorem',
  note: 'Move the right endpoint b. The secant from a to b (orange) always has a parallel tangent (green) at some point c inside (a, b).',
  params: [{id: 'b', label: 'b', min: -.6, max: 2.3, step: .01, val: 1.6, fmt: f2}],
  anim: {id: 'b', from: -.6, to: 2.3, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const f = x => x * x * x / 3 - x + 1, df = x => x * x - 1, a = -1.8, b = p.b;
    g.view(-2.2, 2.6, -1.2, 3.8); g.axes(); g.fn(f, C.navy, 2.5);
    const m = (f(b) - f(a)) / (b - a);
    g.line(a, f(a), b, f(b), C.orange, 2.5); g.dot(a, f(a), C.orange); g.dot(b, f(b), C.orange);
    g.text('a', a, f(a), C.orange, 'right', 'middle', -8); g.text('b', b, f(b), C.orange, 'left', 'middle', 8);
    const cs = []; if (1 + m >= 0) for (const s of [-1, 1]) { const c = s * Math.sqrt(1 + m); if (c > a + 1e-6 && c < b - 1e-6) cs.push(c); }
    for (const c of cs) { const y = f(c); g.line(c - 1.3, y - 1.3 * m, c + 1.3, y + 1.3 * m, C.green, 2.5); g.dot(c, y, C.green, 5); g.line(c, 0, c, y, C.green, 1, [4, 4]); g.text('c', c, 0, C.green, 'center', 'top', 0, 6); }
    return `Secant slope (f(b) − f(a))/(b − a) = ${f3(m)};  f′(c) = c² − 1 equals it at c = ${cs.map(f3).join(' and ') || '—'}.`;
  }
};

W.xn = {
  title: 'Interactive: pointwise vs uniform convergence of xⁿ',
  note: 'Increase n. At each fixed x < 1 the values fall to 0, but on [0, 1) there is always a point where xⁿ is still near 1, so the gap never closes. On [0, 0.9] the whole graph drops into the ε-band: that is uniform convergence.',
  params: [{id: 'dom', label: 'Domain', type: 'select', options: [['1', '[0, 1]  (not uniform)'], ['0.9', '[0, 0.9]  (uniform)']], val: '1'},
           {id: 'n', label: 'n', min: 1, max: 60, step: 1, val: 3}],
  anim: {id: 'n', from: 1, to: 60, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const B = +p.dom, n = Math.round(p.n), eps = .1;
    g.view(-.05, 1.1, -.12, 1.15); g.axes({step: .2, stepY: .2});
    g.rect(0, -eps, B, 2 * eps, 'rgba(26,152,80,.12)'); g.text('ε-band, ε = 0.1', .02, eps, C.green, 'left', 'bottom', 0, -2);
    for (let k = 1; k < n; k += Math.max(1, Math.floor(n / 8))) g.fn(x => Math.pow(x, k), '#c9d4e2', 1, [], 0, B);
    g.fn(x => Math.pow(x, n), C.blue, 3, [], 0, B);
    g.line(0, 0, Math.min(B, .999), 0, C.orange, 3); if (B === 1) { g.dot(1, 0, C.orange, 4, true); g.dot(1, 1, C.orange, 4); }
    g.dot(.8, Math.pow(.8, n), C.purple, 5); g.line(.8, 0, .8, Math.pow(.8, n), C.purple, 1, [4, 4]);
    const sup = B === 1 ? 1 : Math.pow(.9, n);
    const where = B === 1 ? Math.pow(eps, 1 / n) : null;
    if (where) { g.line(where, 0, where, eps, C.red, 1.5, [3, 3]); g.dot(where, eps, C.red, 4); }
    return `n = ${n}: f(0.8) = ${f3(Math.pow(.8, n))}.  sup |xⁿ − f| on the domain = ${B === 1 ? '1 (never shrinks)' : f3(sup)}` + (where ? `;  xⁿ > ε still for x > ${f3(where)}.` : (sup < eps ? '  — whole graph inside the band.' : '.'));
  }
};

const rf = x => .6 + x * x / 4, rExact = .6 * 4 + 64 / 12;
const riemann = (method) => ({
  title: 'Interactive: Riemann sums, trapezoids and Simpson’s rule',
  note: 'f(x) = 0.6 + x²/4 on [0, 4]. Change n and the rule: the approximation approaches the exact area 7.7333 as the strips get thinner. Simpson uses parabolic tops and pairs of strips.',
  params: [{id: 'm', label: 'Rule', type: 'select', options: [['L', 'Left sum'], ['R', 'Right sum'], ['M', 'Midpoint'], ['T', 'Trapezoidal'], ['S', 'Simpson']], val: method},
           {id: 'n', label: 'n', min: 1, max: 40, step: 1, val: 4}],
  anim: {id: 'n', from: 1, to: 40, dur: 8000, mode: 'bounce'},
  draw(g, p) {
    let n = Math.round(p.n); if (p.m === 'S' && n % 2) n++;
    g.view(-.3, 4.4, -.4, 5); g.axes();
    const h = 4 / n; let s = 0; const fill = 'rgba(46,109,180,.22)', edge = C.blue;
    if (p.m === 'L' || p.m === 'R' || p.m === 'M') for (let i = 0; i < n; i++) { const x = p.m === 'L' ? i * h : p.m === 'R' ? (i + 1) * h : (i + .5) * h, y = rf(x); s += y * h; g.rect(i * h, 0, h, y, fill, edge); if (n <= 20) g.dot(x, y, C.orange, 3); }
    if (p.m === 'T') for (let i = 0; i < n; i++) { const a = i * h, b = a + h; s += (rf(a) + rf(b)) / 2 * h; g.path([[a, 0], [a, rf(a)], [b, rf(b)], [b, 0]], edge, 1, [], fill, true); }
    if (p.m === 'S') for (let i = 0; i < n; i += 2) {
      const a = i * h, m = a + h, b = a + 2 * h, fa = rf(a), fm = rf(m), fb = rf(b); s += h / 3 * (fa + 4 * fm + fb);
      const q = x => fa * (x - m) * (x - b) / ((a - m) * (a - b)) + fm * (x - a) * (x - b) / ((m - a) * (m - b)) + fb * (x - a) * (x - m) / ((b - a) * (b - m));
      const pts = [[a, 0]]; for (let k = 0; k <= 20; k++) { const x = a + 2 * h * k / 20; pts.push([x, q(x)]); } pts.push([b, 0]); g.path(pts, edge, 1, [], fill, true);
    }
    g.fn(rf, C.navy, 2.5, [], 0, 4);
    return `n = ${n}: approximation = ${s.toFixed(5)}, exact = ${rExact.toFixed(5)}, error = ${(s - rExact).toExponential(2)}.`;
  }
});

W.taylor = {
  title: 'Interactive: Taylor polynomials',
  note: 'Raise the degree: each new term matches one more derivative at x₀ = 0, so the polynomial hugs the curve over a wider range. For ln(1 + x) it never escapes |x| < 1, the radius of convergence.',
  params: [{id: 'f', label: 'Function', type: 'select', options: [['exp', 'eˣ'], ['sin', 'sin x'], ['cos', 'cos x'], ['ln', 'ln(1 + x)']], val: 'exp'},
           {id: 'n', label: 'Degree n', min: 0, max: 18, step: 1, val: 3}],
  anim: {id: 'n', from: 0, to: 18, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const n = Math.round(p.n), F = {exp: [Math.exp, k => 1 / fact(k), [-4.5, 4.5, -2, 12]], sin: [Math.sin, k => k % 2 ? (((k - 1) / 2) % 2 ? -1 : 1) / fact(k) : 0, [-9, 9, -3, 3]], cos: [Math.cos, k => k % 2 ? 0 : ((k / 2) % 2 ? -1 : 1) / fact(k), [-9, 9, -3, 3]], ln: [x => Math.log(1 + x), k => k ? (k % 2 ? 1 : -1) / k : 0, [-1.6, 3, -3, 2.5]]}[p.f];
    const [f, c, v] = F; g.view(...v); g.axes();
    if (p.f === 'ln') { g.rect(-1, g.y0, 2, g.y1 - g.y0, 'rgba(26,152,80,.08)'); g.text('|x| < 1', 0, g.y1, C.green, 'center', 'top', 0, 4); }
    const P = x => { let s = 0, xp = 1; for (let k = 0; k <= n; k++) { s += c(k) * xp; xp *= x; } return s; };
    g.fn(f, C.navy, 3, [], p.f === 'ln' ? -.999 : g.x0); g.fn(P, C.orange, 2.5, [7, 4]); g.dot(0, f(0), C.purple, 5);
    const terms = []; for (let k = 0; k <= n && terms.length < 4; k++) if (c(k)) terms.push(k);
    return `Degree ${n}: P(1) = ${P(1).toFixed(6)} vs f(1) = ${f(1).toFixed(6)};  P(2) = ${P(2).toFixed(4)} vs f(2) = ${f(2).toFixed(4)}.`;
  }
};

W.polar = {
  title: 'Interactive: tracing polar curves',
  note: 'Press Play to watch the point travel as θ grows; the radius line shows r(θ). Change k (rose petals) or b/a (limaçon shape).',
  params: [{id: 'c', label: 'Curve', type: 'select', options: [['rose', 'Rose r = a cos kθ'], ['lim', 'Limaçon r = b + a cos θ'], ['arch', 'Archimedean spiral r = aθ'], ['fermat', 'Fermat spiral r = a√θ'], ['lituus', 'Lituus r = a/√θ']], val: 'rose'},
           {id: 'k', label: 'k', min: 1, max: 8, step: 1, val: 2},
           {id: 'b', label: 'b/a', min: 0, max: 2.5, step: .05, val: .5, fmt: f2},
           {id: 't', label: 'Traced', min: .01, max: 1, step: .005, val: 1, fmt: v => Math.round(v * 100) + '%'}],
  anim: {id: 't', from: .01, to: 1, dur: 6000, mode: 'loop'},
  draw(g, p) {
    const k = Math.round(p.k), cur = {
      rose: [th => Math.cos(k * th), (k % 2 ? 1 : 2) * Math.PI, 1.15], lim: [th => p.b + Math.cos(th), 2 * Math.PI, p.b + 1.15],
      arch: [th => th / (2 * Math.PI), 6 * Math.PI, 3.2], fermat: [th => Math.sqrt(th / (2 * Math.PI)), 6 * Math.PI, 1.9], lituus: [th => 1 / Math.sqrt(th), 8 * Math.PI, 2.2]}[p.c];
    const [r, T, half] = cur; g.eq(0, 0, half); g.axes({ticks: false});
    g.ctx.beginPath(); g.st('#e3e9f1', 1); for (let i = 1; i <= 4; i++) { g.ctx.moveTo(g.X(half * i / 4), g.Y(0)); g.ctx.arc(g.X(0), g.Y(0), half * i / 4 * g.sx, 0, 7); } g.ctx.stroke();
    const t0 = p.c === 'lituus' ? .15 : 0, end = t0 + (T - t0) * p.t, pts = [], ghost = [];
    for (let i = 0; i <= 1500; i++) { const th = t0 + (T - t0) * i / 1500, R = r(th), pt = [R * Math.cos(th), R * Math.sin(th)]; ghost.push(pt); if (th <= end) pts.push(pt); }
    g.path(ghost, '#d5dde8', 1.5); g.path(pts, C.purple, 3);
    const R = r(end), x = R * Math.cos(end), y = R * Math.sin(end); g.line(0, 0, x, y, C.orange, 1.5, [5, 4]); g.dot(x, y, C.orange, 6);
    return `θ = ${(end / Math.PI).toFixed(2)}π, r = ${f3(R)}` + (p.c === 'rose' ? `;  k = ${k} gives ${k % 2 ? k : 2 * k} petals.` : p.c === 'lim' ? `;  b/a = ${f2(p.b)}: ${p.b < 1 ? 'inner loop' : p.b === 1 ? 'cardioid (cusp)' : p.b < 2 ? 'dimpled' : 'convex'}.` : '.');
  }
};

W.rotation = {
  title: 'Interactive: the rotation matrix R(θ)',
  note: 'Turn θ: the columns of R(θ) are where e₁ (blue) and e₂ (orange) land, and the whole shape turns rigidly with lengths, angles and area unchanged.',
  params: [{id: 'th', label: 'θ (degrees)', min: -180, max: 180, step: 1, val: 40}],
  anim: {id: 'th', from: -180, to: 180, dur: 8000, mode: 'loop'},
  draw(g, p) {
    const t = p.th * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), R = ([x, y]) => [c * x - s * y, s * x + c * y];
    g.eq(0, 0, 2.6); g.axes({step: 1, stepY: 1});
    const F = [[.3, .2], [.3, 1.8], [1.4, 1.8], [1.4, 1.45], [.7, 1.45], [.7, 1.15], [1.2, 1.15], [1.2, .8], [.7, .8], [.7, .2]];
    g.path(F, '#b8c4d3', 1.5, [4, 3], 'rgba(184,196,211,.25)', true); g.path(F.map(R), C.purple, 2, [], 'rgba(123,63,160,.18)', true);
    g.arrow(0, 0, 1, 0, '#a9c3e3', 2); g.arrow(0, 0, 0, 1, '#f3c69b', 2);
    g.arrow(0, 0, c, s, C.blue, 3); g.arrow(0, 0, -s, c, C.orange, 3);
    g.ctx.beginPath(); g.st(C.green, 2); g.ctx.arc(g.X(0), g.Y(0), .45 * g.sx, -Math.max(t, 0), -Math.min(t, 0)); g.ctx.stroke();
    g.text('Re₁', c * 1.15, s * 1.15, C.blue, 'center'); g.text('Re₂', -s * 1.2, c * 1.2, C.orange, 'center');
    return `R(θ) = [[${f3(c)}, ${f3(-s)}], [${f3(s)}, ${f3(c)}]]   det R = 1,  RᵀR = I.`;
  }
};

W.eigen = {
  title: 'Interactive: hunting for eigenvectors',
  note: 'Spin the unit vector v (blue) and watch Av (orange). Usually Av points somewhere else; on an eigen-direction (dashed green) Av lands on the same line, scaled by λ. The rotation matrix has no real eigen-direction at all.',
  params: [{id: 'A', label: 'Matrix A', type: 'select', options: [['sym', '[[2, 1], [1, 2]]'], ['diag', '[[3, 0], [0, 1]]'], ['shear', '[[1, 1], [0, 1]] (shear)'], ['rot', '[[0, −1], [1, 0]] (rotation)']], val: 'sym'},
           {id: 'phi', label: 'Angle of v (degrees)', min: 0, max: 360, step: 1, val: 20}],
  anim: {id: 'phi', from: 0, to: 360, dur: 10000, mode: 'loop'},
  draw(g, p) {
    const M = {sym: [2, 1, 1, 2], diag: [3, 0, 0, 1], shear: [1, 1, 0, 1], rot: [0, -1, 1, 0]}[p.A], [a, b, c, d] = M;
    const T = ([x, y]) => [a * x + b * y, c * x + d * y], t = p.phi * Math.PI / 180, v = [Math.cos(t), Math.sin(t)], Av = T(v);
    g.eq(0, 0, 3.4); g.axes({step: 1, stepY: 1});
    const tr = a + d, det = a * d - b * c, disc = tr * tr - 4 * det, eig = [];
    if (disc >= -1e-12) for (const sg of [1, -1]) { const l = (tr + sg * Math.sqrt(Math.max(0, disc))) / 2; const vec = Math.abs(b) > 1e-9 ? [b, l - a] : Math.abs(c) > 1e-9 ? [l - d, c] : (sg > 0 ? [1, 0] : [0, 1]); const n = Math.hypot(...vec); eig.push([l, vec[0] / n, vec[1] / n]); }
    for (const [, x, y] of eig) g.line(-4 * x, -4 * y, 4 * x, 4 * y, C.green, 1.5, [6, 5]);
    const circ = [], ell = []; for (let i = 0; i <= 120; i++) { const s = i / 120 * 2 * Math.PI, u = [Math.cos(s), Math.sin(s)]; circ.push(u); ell.push(T(u)); }
    g.path(circ, '#c9d4e2', 1); g.path(ell, '#f3c69b', 1.5, [3, 3]);
    const cross = v[0] * Av[1] - v[1] * Av[0], on = Math.abs(cross) < .06 && Math.hypot(...Av) > 1e-6;
    g.arrow(0, 0, Av[0], Av[1], on ? C.green : C.orange, 3.5); g.arrow(0, 0, v[0], v[1], C.blue, 3);
    const lam = v[0] * Av[0] + v[1] * Av[1];
    return on ? `Eigenvector! Av = λv with λ = ${f2(lam)}.` : `v = (${f2(v[0])}, ${f2(v[1])}), Av = (${f2(Av[0])}, ${f2(Av[1])}): not on v’s line.` + (eig.length ? `  Eigenvalues: ${[...new Set(eig.map(e => f2(e[0])))].join(', ')}.` : '  No real eigenvalues (λ = ±i).');
  }
};

W.roots = {
  title: 'Interactive: n-th roots of unity',
  note: 'Change n: the roots ωᵏ = e^(2πik/n) sit at the vertices of a regular n-gon. Laid head-to-tail (orange) they close up, which is why their sum is 0.',
  params: [{id: 'n', label: 'n', min: 2, max: 16, step: 1, val: 6}],
  anim: {id: 'n', from: 2, to: 16, dur: 9000, mode: 'bounce'},
  draw(g, p) {
    const n = Math.round(p.n); g.eq(0, 0, 1.45); g.axes({step: .5, stepY: .5});
    g.ctx.beginPath(); g.st('#9aa7b6', 1.2); g.ctx.arc(g.X(0), g.Y(0), g.sx, 0, 7); g.ctx.stroke();
    const z = [...Array(n)].map((_, k) => [Math.cos(2 * Math.PI * k / n), Math.sin(2 * Math.PI * k / n)]);
    g.path(z, C.purple, 2, [], 'rgba(123,63,160,.10)', true);
    let x = 0, y = 0; const sc = .35; for (const [a, b] of z) { g.arrow(x, y, x + a * sc, y + b * sc, C.orange, 1.8); x += a * sc; y += b * sc; }
    z.forEach(([a, b], k) => { g.dot(a, b, C.navy, 5); if (n <= 12) g.text('ω' + (k ? sup(k) : '⁰'), a * 1.15, b * 1.15, C.navy, 'center'); });
    return `ω = e^(2πi/${n}) = ${f3(Math.cos(2 * Math.PI / n))} + ${f3(Math.sin(2 * Math.PI / n))}i;  1 + ω + … + ω${sup(n - 1)} = 0.`;
  }
};
const sup = k => String(k).split('').map(d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('');

W.conformal = {
  title: 'Interactive: watching a conformal map bend the grid',
  note: 'Slide t from 0 to 1 to morph the square grid z into its image f(z). Lines bend, yet every crossing stays a right angle (except where f′ = 0, at the origin for z²).',
  params: [{id: 'f', label: 'Map', type: 'select', options: [['sq', 'w = z²'], ['exp', 'w = eᶻ'], ['inv', 'w = 1/z']], val: 'sq'},
           {id: 't', label: 't', min: 0, max: 1, step: .01, val: 1, fmt: f2}],
  anim: {id: 't', from: 0, to: 1, dur: 5000, mode: 'bounce'},
  draw(g, p) {
    const F = {sq: [([x, y]) => [x * x - y * y, 2 * x * y], [0.05, 1.6, 0.05, 1.6], [.6, 1.2, 2.6]],
               exp: [([x, y]) => [Math.exp(x) * Math.cos(y), Math.exp(x) * Math.sin(y)], [-1, 1, 0, Math.PI], [0, 1.2, 2.9]],
               inv: [([x, y]) => { const r = x * x + y * y; return [x / r, -y / r]; }, [.4, 2, .4, 2], [.9, -.2, 2.3]]}[p.f];
    const [f, [x0, x1, y0, y1], [cx, cy, half]] = F, t = p.t, mix = z => { const w = f(z); return [(1 - t) * z[0] + t * w[0], (1 - t) * z[1] + t * w[1]]; };
    g.eq(cx, cy, half); g.axes({step: 1, stepY: 1});
    const N = 8, S = 60;
    for (let i = 0; i <= N; i++) { const a = x0 + (x1 - x0) * i / N, pts = []; for (let j = 0; j <= S; j++) pts.push(mix([a, y0 + (y1 - y0) * j / S])); g.path(pts, C.purple, 1.8); }
    for (let i = 0; i <= N; i++) { const b = y0 + (y1 - y0) * i / N, pts = []; for (let j = 0; j <= S; j++) pts.push(mix([x0 + (x1 - x0) * j / S, b])); g.path(pts, C.teal, 1.8); }
    const z0 = p.f === 'exp' ? [0, Math.PI / 4] : [1, 1]; const w0 = mix(z0); g.dot(w0[0], w0[1], C.orange, 6);
    return `t = ${f2(t)}: purple = images of vertical lines, teal = images of horizontal lines; orange dot follows z₀ = ${p.f === 'exp' ? 'iπ/4' : '1 + i'}.`;
  }
};

W.phase = {
  title: 'Interactive: phase portraits of x′ = Ax',
  note: 'A = [[0, 1], [−Δ, T]] has trace T and determinant Δ. Slide T through 0 with Δ > 0 to watch a stable spiral become a centre and then an unstable spiral; make Δ negative for a saddle.',
  params: [{id: 'T', label: 'Trace T', min: -3, max: 3, step: .05, val: -.6, fmt: f2}, {id: 'D', label: 'Determinant Δ', min: -2, max: 3, step: .05, val: 1.5, fmt: f2}],
  anim: {id: 'T', from: -3, to: 3, dur: 9000, mode: 'bounce'},
  draw(g, p) {
    const T = p.T, D = p.D, fld = ([x, y]) => [y, -D * x + T * y]; g.eq(0, 0, 2.3); g.axes({step: 1, stepY: 1, ticks: false});
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const x = i * .38, y = j * .38, [u, v] = fld([x, y]), m = Math.hypot(u, v) || 1; g.line(x, y, x + u / m * .15, y + v / m * .15, '#c9d4e2', 1.2); }
    const rk = (z, h) => { const a = fld(z), b = fld([z[0] + h / 2 * a[0], z[1] + h / 2 * a[1]]), c = fld([z[0] + h / 2 * b[0], z[1] + h / 2 * b[1]]), d = fld([z[0] + h * c[0], z[1] + h * c[1]]); return [z[0] + h / 6 * (a[0] + 2 * b[0] + 2 * c[0] + d[0]), z[1] + h / 6 * (a[1] + 2 * b[1] + 2 * c[1] + d[1])]; };
    const starts = []; for (let k = 0; k < 12; k++) { const a = k / 12 * 2 * Math.PI; starts.push([2 * Math.cos(a), 2 * Math.sin(a)], [.4 * Math.cos(a + .2), .4 * Math.sin(a + .2)]); }
    for (const s of starts) for (const h of [.02, -.02]) { let z = s; const pts = [z]; for (let i = 0; i < 700; i++) { z = rk(z, h); if (Math.hypot(...z) > 6) break; pts.push(z); } g.path(pts, h > 0 ? C.blue : '#bcd0ea', h > 0 ? 1.8 : 1); }
    g.dot(0, 0, C.red, 5);
    const disc = T * T - 4 * D; let type;
    if (D < -1e-9) type = 'saddle (always unstable)'; else if (Math.abs(D) < 1e-9) type = 'degenerate (a line of equilibria)';
    else if (disc < -1e-9) type = Math.abs(T) < 1e-9 ? 'centre (closed orbits, stable but not asymptotically)' : T < 0 ? 'stable spiral' : 'unstable spiral';
    else type = Math.abs(disc) < 1e-9 ? (T < 0 ? 'stable degenerate node' : 'unstable degenerate node') : T < 0 ? 'stable node' : 'unstable node';
    const ev = disc >= 0 ? `λ = ${f2((T + Math.sqrt(disc)) / 2)}, ${f2((T - Math.sqrt(disc)) / 2)}` : `λ = ${f2(T / 2)} ± ${f2(Math.sqrt(-disc) / 2)}i`;
    return `T = ${f2(T)}, Δ = ${f2(D)}, T² − 4Δ = ${f2(disc)}:  ${ev}  →  ${type}.`;
  }
};

W.fourier = {
  title: 'Interactive: building a square wave from sines',
  note: 'Add terms one by one. Sₙ(x) = (4/π) Σ sin(kx)/k over odd k ≤ n approaches the square wave, but the overshoot at each jump stays near 9% of the jump size (the Gibbs phenomenon).',
  params: [{id: 'n', label: 'Highest frequency n', min: 1, max: 61, step: 2, val: 5}],
  anim: {id: 'n', from: 1, to: 61, dur: 9000, mode: 'bounce'},
  draw(g, p) {
    const n = Math.round(p.n) | 1, sq = x => { const m = ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return m < Math.PI ? 1 : -1; };
    const S = x => { let s = 0; for (let k = 1; k <= n; k += 2) s += Math.sin(k * x) / k; return 4 / Math.PI * s; };
    g.view(-2 * Math.PI, 2 * Math.PI, -1.6, 1.6); g.axes({step: Math.PI, stepY: .5, fx: x => { const k = Math.round(x / Math.PI); return k === 1 ? 'π' : k === -1 ? '−π' : k + 'π'; }});
    g.fn(sq, C.grey, 1.6, [6, 4], g.x0, g.x1, 2000); g.fn(S, C.purple, 2.5, [], g.x0, g.x1, 1600);
    let mx = 0; for (let i = 1; i < 400; i++) mx = Math.max(mx, S(i / 400 * Math.PI)); g.line(0, mx, Math.PI, mx, C.orange, 1, [3, 3]);
    return `n = ${n} (${(n + 1) / 2} sine terms): peak of Sₙ = ${f3(mx)} (overshoot ${((mx - 1) / 2 * 100).toFixed(1)}% of the jump).`;
  }
};

W.gd = {
  title: 'Interactive: gradient descent vs Newton’s method',
  note: 'Minimise f = (x² + κy²)/2. Increase the learning rate α past 2/κ to see the iterates zig-zag and blow up; raise κ (an elongated valley) to slow gradient descent down. Newton jumps to the minimum in one step.',
  params: [{id: 'm', label: 'Method', type: 'select', options: [['gd', 'Gradient descent'], ['nt', 'Newton’s method']], val: 'gd'},
           {id: 'a', label: 'Learning rate α', min: .02, max: 1.2, step: .01, val: .15, fmt: f2},
           {id: 'k', label: 'Valley shape κ', min: 1, max: 10, step: .5, val: 5, fmt: v => (+v).toFixed(1)},
           {id: 's', label: 'Steps', min: 0, max: 40, step: 1, val: 40}],
  anim: {id: 's', from: 0, to: 40, dur: 6000, mode: 'loop'},
  draw(g, p) {
    const k = p.k, a = p.a, f = (x, y) => (x * x + k * y * y) / 2; g.eq(0, 0, 3); g.axes({step: 1, stepY: 1});
    for (const lv of [.05, .2, .5, 1, 2, 3.5, 5.5, 8]) { const pts = []; for (let i = 0; i <= 100; i++) { const t = i / 100 * 2 * Math.PI; pts.push([Math.sqrt(2 * lv) * Math.cos(t), Math.sqrt(2 * lv / k) * Math.sin(t)]); } g.path(pts, '#c9d4e2', 1.2); }
    let z = [-2.6, 1.1]; const pts = [z]; const steps = Math.round(p.s);
    for (let i = 0; i < steps; i++) { z = p.m === 'nt' ? [0, 0] : [z[0] - a * z[0], z[1] - a * k * z[1]]; pts.push(z); if (Math.hypot(...z) > 50) break; }
    g.path(pts, C.orange, 2); pts.forEach((q, i) => g.dot(q[0], q[1], i === pts.length - 1 ? C.red : C.orange, i === pts.length - 1 ? 5 : 3));
    g.dot(0, 0, C.green, 5);
    const L = Math.max(1, k);
    return p.m === 'nt' ? `Newton: x₁ = x₀ − H⁻¹∇f = (0, 0) — exact in one step for a quadratic.`
      : `After ${steps} steps f = ${f(...z).toExponential(2)}.  Stable iff α < 2/L = ${f3(2 / L)} (L = ${(+L).toFixed(1)}): ${a < 2 / L ? 'converges' : 'diverges'}.`;
  }
};

W.sir = {
  title: 'Interactive: the SIR epidemic model',
  note: 'S′ = −βSI/N, I′ = βSI/N − γI, R′ = γI. The basic reproduction number R₀ = β/γ decides everything: below 1 the infection dies out, above 1 it peaks and burns out once S falls below N/R₀.',
  params: [{id: 'b', label: 'Infection rate β', min: .05, max: 1, step: .01, val: .4, fmt: f2}, {id: 'g', label: 'Recovery rate γ', min: .02, max: .5, step: .01, val: .1, fmt: f2}],
  anim: {id: 'b', from: .05, to: 1, dur: 8000, mode: 'bounce'},
  draw(g, p) {
    const N = 1, h = .25, Tm = 160; let S = .999, I = .001, R = 0; const A = [[0, S, I, R]];
    for (let t = h; t <= Tm; t += h) { const dS = -p.b * S * I / N, dI = p.b * S * I / N - p.g * I; S += h * dS; I += h * dI; R = N - S - I; A.push([t, S, I, R]); }
    g.view(0, Tm, 0, 1.05, 30); g.axes({step: 20, stepY: .2});
    g.path(A.map(r => [r[0], r[1]]), C.blue, 2.5); g.path(A.map(r => [r[0], r[2]]), C.red, 2.5); g.path(A.map(r => [r[0], r[3]]), C.green, 2.5);
    const pk = A.reduce((m, r) => r[2] > m[2] ? r : m, A[0]); g.dot(pk[0], pk[2], C.red, 4);
    g.label('S', g.W - 40, g.Y(A[A.length - 1][1]) - 20, C.blue); g.label('R', g.W - 40, g.Y(A[A.length - 1][3]) + 2, C.green); if (pk[2] > .03) g.label('I', g.X(pk[0]) + 6, g.Y(pk[2]) - 22, C.red);
    const R0 = p.b / p.g;
    return `R₀ = β/γ = ${f2(R0)}: ` + (R0 <= 1 ? 'the infection dies out.' : `peak I = ${(pk[2] * 100).toFixed(1)}% at t ≈ ${pk[0].toFixed(0)}; finally ${(A[A.length - 1][3] * 100).toFixed(0)}% were infected.`);
  }
};

W.logistic = {
  title: 'Interactive: logistic growth',
  note: 'N(t) = K / (1 + ((K − N₀)/N₀)e^(−rt)). The S-curve rises fastest at N = K/2 and levels off at the carrying capacity K.',
  params: [{id: 'r', label: 'Growth rate r', min: .1, max: 2, step: .05, val: .8, fmt: f2}, {id: 'K', label: 'Carrying capacity K', min: 20, max: 100, step: 1, val: 80}, {id: 'N0', label: 'N₀', min: 1, max: 120, step: 1, val: 5}],
  anim: {id: 'N0', from: 1, to: 120, dur: 8000, mode: 'bounce'},
  draw(g, p) {
    const N = t => p.K / (1 + (p.K - p.N0) / p.N0 * Math.exp(-p.r * t)); g.view(0, 20, 0, 125, 30); g.axes({step: 2, stepY: 20});
    g.line(0, p.K, 20, p.K, C.green, 1.5, [6, 4]); g.line(0, p.K / 2, 20, p.K / 2, C.grey, 1, [3, 4]);
    g.label('K', 34, g.Y(p.K) - 22, C.green); g.fn(N, C.blue, 3, [], 0, 20);
    const tI = p.N0 < p.K / 2 ? Math.log((p.K - p.N0) / p.N0) / p.r : null; if (tI !== null && tI < 20) g.dot(tI, p.K / 2, C.orange, 5);
    return `Fastest growth (rK/4 = ${(p.r * p.K / 4).toFixed(1)} per unit time) ` + (tI !== null ? `at t ≈ ${tI.toFixed(2)}, when N = K/2.` : 'never occurs: N₀ ≥ K/2, so growth only slows (or the population falls to K).');
  }
};

const LF = window.LF = window.LF || {fig: {}, sec: {}, W: null, C: null, f2: null, f3: null};
LF.W = W; LF.C = C; LF.f2 = f2; LF.f3 = f3; LF.fact = fact; LF.sub = (k) => String(k).split('').map(d => '₀₁₂₃₄₅₆₇₈₉'[d]).join(''); LF.sup = (k) => String(k).split('').map(d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('');
const LIVE_OLD = {
};
Object.assign(LF.fig, {'image9.webp': W.epsdelta, 'image24.webp': W.mvt, 'image32.webp': W.xn, 'image48.webp': riemann('T'), 'image50.webp': riemann('S'),
  'image52.webp': W.taylor, 'image56.webp': W.polar, 'image84.webp': W.rotation, 'image114.webp': W.eigen, 'image156.webp': W.conformal, 'image159.webp': W.phase, 'image162.webp': W.fourier});
Object.assign(LF.sec, {'c2-s2': [riemann('M')], 'c8-s18': [W.roots], 'c11-s9': [W.gd], 'c12-s6': [W.sir, W.logistic]});

/* ---------- mounting ---------- */
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let alive = [];
function mount(def, host) {
  const box = document.createElement('figure'); box.className = 'live';
  box.innerHTML = '<figcaption><b></b><span></span></figcaption><div class="cvw"><canvas></canvas></div><div class="ctl"></div><p class="ro" aria-live="polite"></p>';
  box.querySelector('b').textContent = def.title; box.querySelector('figcaption span').textContent = def.note;
  host.appendChild(box);
  const cv = box.querySelector('canvas'), ctl = box.querySelector('.ctl'), ro = box.querySelector('.ro'), g = G(cv), p = {}, inputs = {};
  const playBtn = document.createElement('button'); playBtn.type = 'button'; playBtn.className = 'btn pri play'; playBtn.textContent = '▶ Play'; ctl.appendChild(playBtn);
  for (const q of def.params) {
    const lab = document.createElement('label'); lab.className = 'pr';
    const name = document.createElement('span'); name.textContent = q.label; lab.appendChild(name);
    let inp;
    if (q.type === 'check') { inp = document.createElement('input'); inp.type = 'checkbox'; inp.checked = !!q.val; p[q.id] = !!q.val; lab.classList.add('ck'); }
    else if (q.type === 'select') { inp = document.createElement('select'); for (const [v, t] of q.options) { const o = document.createElement('option'); o.value = v; o.textContent = t; inp.appendChild(o); } inp.value = q.val; p[q.id] = q.val; }
    else { inp = document.createElement('input'); inp.type = 'range'; inp.min = q.min; inp.max = q.max; inp.step = q.step; inp.value = q.val; p[q.id] = +q.val; const out = document.createElement('output'); lab.appendChild(out); q.out = out; }
    lab.insertBefore(inp, lab.lastChild === name ? null : lab.lastChild); inputs[q.id] = inp;
    inp.addEventListener('input', () => { stop(); p[q.id] = q.type === 'select' ? inp.value : q.type === 'check' ? inp.checked : +inp.value; draw(); });
    ctl.appendChild(lab);
  }
  if (def.init) def.init(p);
  const draw = () => { if (!g.W) return; g.clear(); let txt = ''; try { txt = def.draw(g, p) || ''; if (def.drag) for (const h of def.drag) { if (h.when && !h.when(p)) continue; const [x, y] = h.at(p); g.ctx.beginPath(); g.ctx.arc(g.X(x), g.Y(y), 9, 0, 7); g.st(h.color || C.orange, 2, [3, 2]); g.ctx.stroke(); } } catch (e) { txt = 'Could not draw: ' + e.message; } ro.textContent = txt; for (const q of def.params) if (q.out) q.out.textContent = (q.fmt || (v => +v))(p[q.id]); };
  let raf = 0, t0 = 0;
  if (def.drag || def.orbit) {
    let hold = null, last = null; cv.style.touchAction = 'none'; cv.style.cursor = def.orbit ? 'grab' : 'default';
    const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => { const [px, py] = pos(e); hold = null;
      if (def.drag) { let best = 22; for (const h of def.drag) { if (h.when && !h.when(p)) continue; const [x, y] = h.at(p), d = Math.hypot(g.X(x) - px, g.Y(y) - py); if (d < best) { best = d; hold = h; } } }
      if (!hold && def.orbit) hold = 'orbit'; if (hold) { stop(); cv.setPointerCapture(e.pointerId); last = [px, py]; e.preventDefault(); } });
    cv.addEventListener('pointermove', e => { if (!hold) return; const [px, py] = pos(e);
      if (hold === 'orbit') { p._az = (p._az ?? def.orbit.az ?? .6) - (px - last[0]) * .01; p._el = Math.max(-1.4, Math.min(1.4, (p._el ?? def.orbit.el ?? .35) + (py - last[1]) * .01)); }
      else hold.set(p, g.ix(px), g.iy(py)); last = [px, py]; draw(); });
    const up = () => { hold = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }
  const a = def.anim, A = a && def.params.find(q => q.id === a.id);
  if (!a) playBtn.remove();
  const tick = now => { if (!a) return;
    if (!t0) t0 = now; let u = ((now - t0) / a.dur);
    u = a.mode === 'bounce' ? 1 - Math.abs(1 - (u % 2)) : u % 1;
    let v = a.from + (a.to - a.from) * u; if (A.step) v = (+A.min) + Math.round((v - A.min) / A.step) * A.step;
    p[a.id] = +v.toFixed(6); if (inputs[a.id]) inputs[a.id].value = p[a.id]; draw(); raf = requestAnimationFrame(tick);
  };
  function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; playBtn.textContent = '▶ Play'; } }
  playBtn.addEventListener('click', () => { if (raf) { stop(); return; } t0 = 0; playBtn.textContent = '❚❚ Pause'; raf = requestAnimationFrame(tick); });
  const rob = new ResizeObserver(() => { g.size(); draw(); }); rob.observe(cv);
  alive.push(() => { stop(); rob.disconnect(); });
}

const after = img => { let a = img.closest('p') || img; const cap = a.nextElementSibling; if (cap && cap.tagName === 'P' && /^(Figure|Fig\.)/.test(cap.textContent.trim())) a = cap; return a; };
function place(root, id) {
  root.querySelectorAll('img').forEach(img => {
    const key = (img.getAttribute('src') || '').split('/').pop(), defs = [].concat(LF.fig[key] || []); if (!defs.length) return;
    const host = document.createElement('div'); host.className = 'live-host'; after(img).after(host); defs.forEach(d => mount(d, host));
  });
  const defs = LF.sec[id]; if (!defs) return;
  const host = document.createElement('div'); host.className = 'live-host';
  const fig = root.querySelector('p > img'); if (fig) after(fig).after(host); else root.appendChild(host);
  defs.forEach(d => mount(d, host));
}
const secHas = id => { if (LF.sec[id]) return true; const c = (window.__secImgs || {})[id]; return !!(c && c.some(k => LF.fig[k])); };

window.LiveFigures = {
  has: id => secHas(id),
  mount(root, id) { this.unmount(); if (root) place(root, id); },
  unmount() { alive.forEach(f => f()); alive = []; }
};
})();
