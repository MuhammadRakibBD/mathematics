/* Chapter 4 — Linear Algebra: interactive versions of the figures. */
(() => {
const {C, f2, f3} = LF, F = LF.fig;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = v => +(+v).toFixed(2);
const dragVec = (kx, ky, lim = 3.5) => ({at: p => [p[kx], p[ky]], set: (p, x, y) => { p[kx] = r2(clamp(x, -lim, lim)); p[ky] = r2(clamp(y, -lim, lim)); }});
const mtx = (g, M, x, y, col = C.ink, w = 46, hl = null) => { const c = g.ctx; c.font = '15px Cambria, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; const R = M.length, K = M[0].length;
  M.forEach((row, i) => row.forEach((v, j) => { if (hl && hl(i, j)) { c.fillStyle = 'rgba(230,126,34,.25)'; c.beginPath(); c.arc(x + j * w + w / 2, y + i * 26 + 13, 13, 0, 7); c.fill(); } c.fillStyle = col; c.fillText(Math.abs(v) < 1e-9 ? '0' : (Math.round(v * 100) / 100).toString(), x + j * w + w / 2, y + i * 26 + 13); }));
  g.st(col, 1.5); c.beginPath(); c.moveTo(x + 6, y); c.lineTo(x, y); c.lineTo(x, y + R * 26); c.lineTo(x + 6, y + R * 26); c.moveTo(x + K * w - 6, y); c.lineTo(x + K * w, y); c.lineTo(x + K * w, y + R * 26); c.lineTo(x + K * w - 6, y + R * 26); c.stroke(); };
const rref = M0 => { const M = M0.map(r => r.slice()), R = M.length, K = M[0].length, piv = []; let r = 0; for (let c = 0; c < K && r < R; c++) { let b = r; for (let i = r; i < R; i++) if (Math.abs(M[i][c]) > Math.abs(M[b][c])) b = i; if (Math.abs(M[b][c]) < 1e-9) continue; [M[r], M[b]] = [M[b], M[r]]; const d = M[r][c]; for (let j = 0; j < K; j++) M[r][j] /= d; for (let i = 0; i < R; i++) if (i !== r) { const f = M[i][c]; for (let j = 0; j < K; j++) M[i][j] -= f * M[r][j]; } piv.push([r, c]); r++; } return {M, piv}; };
const plane3 = (g, u, v, s = 1.2, col = 'rgba(46,109,180,.5)', off = [0, 0, 0], n = 8) => { for (let i = -n; i <= n; i++) { const a = i / n * s; g.l3([0, 1, 2].map(k => off[k] + a * u[k] - s * v[k]), [0, 1, 2].map(k => off[k] + a * u[k] + s * v[k]), col, .8); g.l3([0, 1, 2].map(k => off[k] + a * v[k] - s * u[k]), [0, 1, 2].map(k => off[k] + a * v[k] + s * u[k]), col, .8); } };
LF.mtx = mtx; LF.rref = rref; LF.plane3 = plane3;

/* 4.3 Linear combination, independence */
F['image86.webp'] = {
  title: 'Interactive: linear combinations, span and independence',
  note: 'Drag the tips of v₁ and v₂ and set the weights x₁, x₂. The orange vector is x₁v₁ + x₂v₂; the slanted grid shows every combination. When v₂ lines up with v₁ the parallelogram goes flat (det = 0): the vectors are dependent and span only a line.',
  params: [{id: 'a', label: 'x₁', min: -3, max: 3, step: .05, val: 2, fmt: f2}, {id: 'b', label: 'x₂', min: -3, max: 3, step: .05, val: 1, fmt: f2}],
  anim: {id: 'a', from: -3, to: 3, dur: 7000, mode: 'bounce'},
  init(p) { p.ux = 2; p.uy = 1; p.vx = 1; p.vy = 2; },
  drag: [dragVec('ux', 'uy'), dragVec('vx', 'vy')],
  draw(g, p) {
    const u = [p.ux, p.uy], v = [p.vx, p.vy], det = u[0] * v[1] - u[1] * v[0]; g.eq(1, 1.5, 5); g.axes({step: 1, stepY: 1});
    if (Math.abs(det) > .05) for (let k = -6; k <= 6; k++) { g.line(k * u[0] - 8 * v[0], k * u[1] - 8 * v[1], k * u[0] + 8 * v[0], k * u[1] + 8 * v[1], '#d3dcea', 1); g.line(k * v[0] - 8 * u[0], k * v[1] - 8 * u[1], k * v[0] + 8 * u[0], k * v[1] + 8 * u[1], '#d3dcea', 1); }
    else g.line(-8 * u[0], -8 * u[1], 8 * u[0], 8 * u[1], C.red, 2, [6, 4]);
    g.path([[0, 0], u, [u[0] + v[0], u[1] + v[1]], v], null, 0, [], Math.abs(det) > .05 ? 'rgba(26,152,80,.18)' : 'rgba(192,57,43,.2)', true);
    const w = [p.a * u[0] + p.b * v[0], p.a * u[1] + p.b * v[1]]; g.line(0, 0, p.a * u[0], p.a * u[1], C.blue, 1.5, [4, 3]); g.line(p.a * u[0], p.a * u[1], w[0], w[1], C.purple, 1.5, [4, 3]);
    g.arrow(0, 0, ...u, C.blue, 3); g.arrow(0, 0, ...v, C.purple, 3); g.arrow(0, 0, ...w, C.orange, 3.5); g.text('v₁', u[0], u[1], C.blue, 'left', 'bottom', 6); g.text('v₂', v[0], v[1], C.purple, 'left', 'bottom', 6);
    return `${f2(p.a)}·v₁ + ${f2(p.b)}·v₂ = (${f2(w[0])}, ${f2(w[1])}). det[v₁ v₂] = ${f2(det)} → ` + (Math.abs(det) > .05 ? 'independent: they span all of ℝ².' : 'dependent: the parallelogram is flat and they span only a line.');
  }
};

/* 4.5 Rank by row reduction */
F['image88.webp'] = {
  title: 'Interactive: row reduction reveals the rank',
  note: 'Pick a matrix and step through row reduction (Play). Pivots are circled; zero rows mean dependent rows. The rank equals the number of pivots and the dimension of the column space (shown in 3D: space, plane or line).',
  orbit: {az: .7, el: .3},
  params: [{id: 'A', label: 'Matrix', type: 'select', options: [['3', 'rank 3: [[1,2,0],[0,1,1],[1,0,2]]'], ['2', 'rank 2: [[1,2,3],[2,4,7],[1,2,4]]'], ['1', 'rank 1: [[1,2,3],[2,4,6],[3,6,9]]']], val: '2'}, {id: 's', label: 'Step', min: 0, max: 3, step: 1, val: 3}],
  anim: {id: 's', from: 0, to: 3, dur: 5000, mode: 'bounce'},
  draw(g, p) {
    const A = {3: [[1, 2, 0], [0, 1, 1], [1, 0, 2]], 2: [[1, 2, 3], [2, 4, 7], [1, 2, 4]], 1: [[1, 2, 3], [2, 4, 6], [3, 6, 9]]}[p.A];
    const steps = [A.map(r => r.slice())]; let M = A.map(r => r.slice()), row = 0; for (let c = 0; c < 3 && row < 3; c++) { let b = -1; for (let i = row; i < 3; i++) if (Math.abs(M[i][c]) > 1e-9) { b = i; break; } if (b < 0) continue; [M[row], M[b]] = [M[b], M[row]]; for (let i = row + 1; i < 3; i++) { const f = M[i][c] / M[row][c]; M[i] = M[i].map((v, j) => v - f * M[row][j]); } row++; steps.push(M.map(r => r.slice())); }
    while (steps.length < 4) steps.push(steps[steps.length - 1]); const S = steps[Math.round(p.s)], piv = []; S.forEach((r, i) => { const j = r.findIndex(v => Math.abs(v) > 1e-9); if (j >= 0 && !piv.some(q => q[1] === j)) piv.push([i, j]); });
    mtx(g, S, 20, 30, C.ink, 46, (i, j) => Math.round(p.s) === 3 && piv.some(q => q[0] === i && q[1] === j));
    g.ctx.font = '14px Cambria, serif'; g.ctx.fillStyle = C.navy; g.ctx.textAlign = 'left'; g.ctx.fillText(`step ${Math.round(p.s)} of 3`, 20, 125);
    g.cam(p._az ?? .7, p._el ?? .3, .55, g.W * .2, 10); g.axes3(1.3); const rk = +p.A, cols = [0, 1, 2].map(j => A.map(r => r[j] / 6));
    if (rk === 3) [[-1, -1, -1], [1, 1, 1]].forEach(() => {}); if (rk === 3) { for (const z of [-1, 1]) g.path3([[-1, -1, z], [1, -1, z], [1, 1, z], [-1, 1, z]], 'rgba(46,109,180,.5)', 1, [], 'rgba(46,109,180,.06)', true); }
    if (rk === 2) { const nz = v => { const m = Math.hypot(...v); return v.map(x => x / m); }, u = nz(cols[0]), w0 = cols[2], d = w0.reduce((s, x, k) => s + x * u[k], 0), v = nz(w0.map((x, k) => x - d * u[k])); plane3(g, u, v, 1.1, 'rgba(46,109,180,.45)'); }
    if (rk === 1) g.l3(cols[0].map(x => -x * 4), cols[0].map(x => x * 4), C.blue, 3);
    cols.forEach((c, k) => { g.l3([0, 0, 0], c, [C.orange, C.green, C.purple][k], 2.5); });
    return `Pivots after reduction: ${piv.length}${Math.round(p.s) < 3 ? ' so far' : ''}. rank = ${rk}: the columns span ${rk === 3 ? 'all of ℝ³' : rk === 2 ? 'a plane' : 'a line'} (drag the 3D view).`;
  }
};

/* 4.8 Rings and fields: Zn table */
F['image90.webp'] = {
  title: 'Interactive: when is ℤₙ a field?',
  note: 'The multiplication table of ℤₙ. Green 1s mark inverses; red cells are zero divisors (a·b = 0 with a, b ≠ 0). ℤₙ is a field exactly when every non-zero row contains a 1 — which happens exactly when n is prime.',
  params: [{id: 'n', label: 'n', min: 2, max: 13, step: 1, val: 6}],
  anim: {id: 'n', from: 2, to: 13, dur: 9000, mode: 'bounce'},
  draw(g, p) {
    const n = Math.round(p.n), cs = Math.min((g.W - 40) / (n + 1), (g.H - 30) / (n + 1)), x0 = (g.W - cs * (n + 1)) / 2, y0 = 10, c = g.ctx; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = Math.min(16, cs * .5) + 'px Cambria, serif';
    const noInv = [], zd = new Set();
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const X = x0 + j * cs, Y = y0 + i * cs; let txt = '', bg = '#fff';
      if (i === 0 && j === 0) txt = '×'; else if (i === 0) { txt = j - 1; bg = '#e9eff6'; } else if (j === 0) { txt = i - 1; bg = '#e9eff6'; } else { const v = ((i - 1) * (j - 1)) % n; txt = v; if (v === 1) bg = 'rgba(26,152,80,.35)'; if (v === 0 && i > 1 && j > 1) { bg = 'rgba(192,57,43,.35)'; zd.add(i - 1); } }
      c.fillStyle = bg; c.fillRect(X, Y, cs - 1, cs - 1); c.fillStyle = C.ink; c.fillText(String(txt), X + cs / 2, Y + cs / 2); }
    for (let a = 1; a < n; a++) { let ok = false; for (let b = 1; b < n; b++) if ((a * b) % n === 1) ok = true; if (!ok) noInv.push(a); }
    return noInv.length ? `ℤ${LF.sub(n)} is not a field: ${noInv.join(', ')} ${noInv.length > 1 ? 'have' : 'has'} no inverse${zd.size ? `; zero divisors: ${[...zd].join(', ')}` : ''}. (${n} is not prime.)` : `ℤ${LF.sub(n)} is a field: every non-zero element has an inverse (${n} is prime).`;
  }
};

/* 4.9 Vector space axioms */
F['image92.webp'] = {
  title: 'Interactive: is this set a vector space?',
  note: 'Choose a set (shaded) and drag u and v inside it. The checks show whether u + v, αu and 0 stay in the set. The first quadrant fails for negative α; the line y = x + 1 misses 0 and is not closed under addition.',
  params: [{id: 'S', label: 'Set', type: 'select', options: [['R', 'all of ℝ²'], ['Q', 'first quadrant x, y ≥ 0'], ['L', 'line y = x + 1'], ['O', 'line y = x (through 0)']], val: 'Q'}, {id: 'al', label: 'α', min: -2, max: 2, step: .05, val: -1, fmt: f2}],
  anim: {id: 'al', from: -2, to: 2, dur: 6000, mode: 'bounce'},
  init(p) { p.ux = 1; p.uy = 2; p.vx = 2; p.vy = .5; },
  drag: [dragVec('ux', 'uy'), dragVec('vx', 'vy')],
  draw(g, p) {
    const S = p.S, inS = ([x, y]) => S === 'R' ? true : S === 'Q' ? x >= -1e-9 && y >= -1e-9 : S === 'L' ? Math.abs(y - x - 1) < .06 : Math.abs(y - x) < .06;
    if (S === 'L') { p.uy = r2(p.ux + 1); p.vy = r2(p.vx + 1); } if (S === 'O') { p.uy = p.ux; p.vy = p.vx; }
    const u = [p.ux, p.uy], v = [p.vx, p.vy], s = [u[0] + v[0], u[1] + v[1]], a = [p.al * u[0], p.al * u[1]];
    g.eq(.5, .8, 4.2); g.axes({step: 1, stepY: 1});
    if (S === 'R') g.rect(g.x0, g.y0, g.x1 - g.x0, g.y1 - g.y0, 'rgba(46,109,180,.08)'); if (S === 'Q') g.rect(0, 0, 10, 10, 'rgba(46,109,180,.12)');
    if (S === 'L') g.line(-6, -5, 6, 7, C.blue, 4); if (S === 'O') g.line(-6, -6, 6, 6, C.blue, 4);
    const ck = (q, name) => { const ok = inS(q); g.arrow(0, 0, ...q, ok ? C.green : C.red, 2.5); g.text(name, q[0], q[1], ok ? C.green : C.red, 'left', 'bottom', 5); return (ok ? '✔' : '✘') + ' ' + name; };
    g.arrow(0, 0, ...u, C.navy, 3); g.arrow(0, 0, ...v, C.navy, 3); g.text('u', u[0], u[1], C.navy, 'right', 'bottom', -4); g.text('v', v[0], v[1], C.navy, 'right', 'bottom', -4);
    const r1 = ck(s, 'u + v'), r2_ = ck(a, 'αu'); const z = inS([0, 0]); g.dot(0, 0, z ? C.green : C.red, 6);
    const ok = r1[0] === '✔' && r2_[0] === '✔' && z;
    return `${r1}   ${r2_}   ${z ? '✔' : '✘'} 0 in the set  →  ` + ({R: 'ℝ² is a vector space.', Q: 'the first quadrant is not (fails for negative α).', L: 'not a vector space (no zero vector, not closed under +).', O: 'a vector space (a subspace of ℝ²).'}[S]) + (ok || S === 'R' || S === 'O' ? '' : '');
  }
};

/* 4.10 Subspace test (3D) */
F['image94.webp'] = {
  title: 'Interactive: the subspace test in ℝ³',
  note: 'Choose a set and drag the 3D view. For a plane, slide its offset d away from 0: test (i) “contains 0” fails as soon as d ≠ 0. The union of two axes contains 0 and every multiple, but u + v leaves it.',
  orbit: {az: .6, el: .35},
  params: [{id: 'S', label: 'Set', type: 'select', options: [['P', 'plane x + y + z = d'], ['U', 'union of x-axis and y-axis'], ['L', 'line through 0']], val: 'P'}, {id: 'd', label: 'Offset d', min: -1, max: 1, step: .01, val: 0, fmt: f2}],
  anim: {id: 'd', from: -1, to: 1, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    g.cam(p._az ?? .6, p._el ?? .35, .45); g.axes3(1.5); let u, v, inS, desc;
    if (p.S === 'P') { const n = [1, 1, 1].map(x => x / Math.sqrt(3)), off = n.map(x => x * p.d / Math.sqrt(3)); plane3(g, [1, -1, 0].map(x => x / Math.SQRT2), [1, 1, -2].map(x => x / Math.sqrt(6)), 1.2, 'rgba(46,109,180,.5)', off); u = [.8 + off[0], -.3 + off[1], -.5 + off[2] + p.d * 0]; u = [.8, -.3, p.d - .5]; v = [-.2, .7, p.d - .5]; inS = q => Math.abs(q[0] + q[1] + q[2] - p.d) < 1e-6; desc = Math.abs(p.d) < .005 ? 'a subspace ✔' : 'not a subspace: 0 is not on the plane, and u + v leaves it'; }
    if (p.S === 'U') { g.l3([-1.4, 0, 0], [1.4, 0, 0], C.blue, 4); g.l3([0, -1.4, 0], [0, 1.4, 0], C.blue, 4); u = [1, 0, 0]; v = [0, 1, 0]; inS = q => (Math.abs(q[1]) < 1e-9 && Math.abs(q[2]) < 1e-9) || (Math.abs(q[0]) < 1e-9 && Math.abs(q[2]) < 1e-9); desc = 'not a subspace: u + v = (1, 1, 0) is on neither axis'; }
    if (p.S === 'L') { g.l3([-1.2, -.6, -.9], [1.2, .6, .9], C.blue, 4); u = [.8, .4, .6]; v = [-.4, -.2, -.3]; inS = q => Math.abs(q[0] / .8 - q[1] / .4) < 1e-6 && Math.abs(q[0] / .8 - q[2] / .6) < 1e-6; desc = 'a subspace ✔'; }
    const s = u.map((x, k) => x + v[k]), z = [0, 0, 0];
    g.l3(z, u, C.navy, 3); g.l3(z, v, C.navy, 3); g.l3(z, s, inS(s) ? C.green : C.red, 3); g.text3('u', u, C.navy); g.text3('v', v, C.navy); g.text3('u + v', s, inS(s) ? C.green : C.red); g.dot3(z, inS(z) ? C.green : C.red, 6);
    return `0 ${inS(z) ? '∈' : '∉'} set, u + v ${inS(s) ? '∈' : '∉'} set → ${desc}.`;
  }
};

/* 4.11 Basis and coordinates */
F['image96.webp'] = {
  title: 'Interactive: what makes a basis',
  note: 'Drag w. With a basis {b₁, b₂} every w has exactly one pair of coordinates. A single vector cannot reach points off its line. Three vectors in ℝ² are dependent, so the same w can be written in many ways (slide the free parameter t).',
  params: [{id: 'B', label: 'Set', type: 'select', options: [['b', 'basis {b₁ = (2,1), b₂ = (1,2)}'], ['one', '{b₁} only'], ['three', '{e₁, e₂, e₁ + e₂}']], val: 'b'}, {id: 't', label: 'Free parameter t', min: -3, max: 3, step: .05, val: 0, fmt: f2}],
  anim: {id: 't', from: -3, to: 3, dur: 6000, mode: 'bounce'},
  init(p) { p.wx = 4; p.wy = 5; },
  drag: [dragVec('wx', 'wy', 6)],
  draw(g, p) {
    const w = [p.wx, p.wy]; g.eq(2, 2.5, 4.5); g.axes({step: 1, stepY: 1});
    if (p.B === 'b') { const b1 = [2, 1], b2 = [1, 2], det = 3, c1 = (w[0] * 2 - w[1]) / det, c2 = (2 * w[1] - w[0]) / det; for (let k = -6; k <= 6; k++) { g.line(k * 2 - 8, k - 16, k * 2 + 8, k + 16, '#d3dcea', 1); g.line(k - 16, 2 * k - 8, k + 16, 2 * k + 8, '#d3dcea', 1); }
      g.arrow(0, 0, c1 * 2, c1, C.blue, 2.5); g.arrow(c1 * 2, c1, w[0], w[1], C.purple, 2.5); g.arrow(0, 0, ...w, C.orange, 3); return `w = (${f2(w[0])}, ${f2(w[1])}) = ${f2(c1)}·b₁ + ${f2(c2)}·b₂ — the only way. A basis: independent and spanning, dim = 2.`; }
    if (p.B === 'one') { g.line(-8, -4, 8, 4, C.blue, 2, [6, 4]); g.arrow(0, 0, 2, 1, C.blue, 3); const c = (w[0] * 2 + w[1]) / 5, onL = Math.abs(w[1] - w[0] / 2) < .08; g.arrow(0, 0, ...w, onL ? C.green : C.red, 3); g.line(c * 2, c, w[0], w[1], C.grey, 1, [3, 3]);
      return onL ? `w = ${f2(c)}·b₁ is on the line ✔` : `w is off the line spanned by b₁: no multiple of b₁ reaches it. {b₁} is independent but does not span ℝ².`; }
    const t = p.t, a = w[0] - t, b = w[1] - t; g.arrow(0, 0, a, 0, C.blue, 2.5); g.arrow(a, 0, a, b, C.purple, 2.5); g.arrow(a, b, a + t, b + t, C.green, 2.5); g.arrow(0, 0, ...w, C.orange, 3);
    return `w = ${f2(a)}·e₁ + ${f2(b)}·e₂ + ${f2(t)}·(e₁ + e₂) — a different representation for every t: the set spans but is dependent, so it is not a basis.`;
  }
};

/* 4.11 Dimension: many bases, always 2 */
F['image98.webp'] = {
  title: 'Interactive: every basis of ℝ² has two vectors',
  note: 'Drag b₁ and b₂ to make your own basis: the coordinate grid they generate still covers the whole plane, and you always need exactly two vectors. Make them parallel and the grid collapses: no longer a basis.',
  params: [{id: 'k', label: 'Grid lines', min: 2, max: 8, step: 1, val: 5}],
  init(p) { p.ax = 3; p.ay = 1; p.bx = 1; p.by = 3; },
  drag: [dragVec('ax', 'ay', 4), dragVec('bx', 'by', 4)],
  draw(g, p) {
    const a = [p.ax, p.ay], b = [p.bx, p.by], det = a[0] * b[1] - a[1] * b[0], K = Math.round(p.k); g.eq(0, 0, 5); g.axes({step: 1, stepY: 1});
    if (Math.abs(det) > .05) for (let k = -K; k <= K; k++) { g.line(k * a[0] - K * b[0], k * a[1] - K * b[1], k * a[0] + K * b[0], k * a[1] + K * b[1], 'rgba(123,63,160,.35)', 1); g.line(k * b[0] - K * a[0], k * b[1] - K * a[1], k * b[0] + K * a[0], k * b[1] + K * a[1], 'rgba(123,63,160,.35)', 1); }
    g.arrow(0, 0, ...a, C.blue, 3); g.arrow(0, 0, ...b, C.orange, 3); g.text('b₁', a[0], a[1], C.blue, 'left', 'bottom', 5); g.text('b₂', b[0], b[1], C.orange, 'left', 'bottom', 5);
    return Math.abs(det) > .05 ? `det = ${f2(det)} ≠ 0: {b₁, b₂} is a basis. Different basis, same count: dim ℝ² = 2.` : 'det = 0: the vectors are parallel and span only a line — not a basis.';
  }
};

/* 4.11 Null space */
const A0 = [[1, 2, 3], [2, 4, 6]];
F['image100.webp'] = {
  title: 'Interactive: is x in the null space of A?',
  note: 'A = [[1, 2, 3], [2, 4, 6]]. Set the components of x. N(A) is the plane x + 2y + 3z = 0 (blue). On the plane Ax = 0; off it Ax ≠ 0. Drag the view to see the plane edge-on.',
  orbit: {az: .5, el: .3},
  params: [{id: 'x', label: 'x₁', min: -2, max: 2, step: .05, val: 2, fmt: f2}, {id: 'y', label: 'x₂', min: -2, max: 2, step: .05, val: -1, fmt: f2}, {id: 'z', label: 'x₃', min: -2, max: 2, step: .05, val: 0, fmt: f2}],
  anim: {id: 'z', from: -2, to: 2, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    const s = .45, v = [p.x * s, p.y * s, p.z * s], Ax = [p.x + 2 * p.y + 3 * p.z, 2 * (p.x + 2 * p.y + 3 * p.z)], inN = Math.abs(Ax[0]) < .03;
    g.cam(p._az ?? .5, p._el ?? .3, .6); g.axes3(1.3); plane3(g, [-2, 1, 0].map(x => x / Math.sqrt(5)), [-3, -6, 5].map(x => x / Math.sqrt(70)), 1.1, 'rgba(46,109,180,.45)');
    g.l3([0, 0, 0], v, inN ? C.green : C.red, 3.5); g.dot3(v, inN ? C.green : C.red, 5); g.l3([0, 0, 0], [1, 2, 3].map(x => x * .2), C.orange, 2, [4, 3]); g.text3('row (1,2,3)', [1, 2, 3].map(x => x * .23), C.orange);
    return `Ax = (${f2(Ax[0])}, ${f2(Ax[1])}) → ` + (inN ? 'x ∈ N(A) ✔ (it lies on the plane).' : 'x ∉ N(A).');
  }
};

/* 4.11 Nullity */
F['image102.webp'] = {
  title: 'Interactive: nullity — how much A kills',
  note: 'Pick a matrix. The null space is drawn in 3D: a plane (nullity 2), a line (nullity 1) or just the origin (nullity 0). Drag to rotate.',
  orbit: {az: .6, el: .35},
  params: [{id: 'A', label: 'Matrix', type: 'select', options: [['a', '[[1,2,3],[2,4,6]] (nullity 2)'], ['b', '[[1,0,0],[0,1,0]] (nullity 1)'], ['c', 'invertible 3×3 (nullity 0)']], val: 'a'}],
  draw(g, p) {
    g.cam(p._az ?? .6, p._el ?? .35, .6); g.axes3(1.3);
    if (p.A === 'a') { const n1 = [-2, 1, 0].map(x => x / Math.sqrt(5)), n2 = [-3, 0, 1].map(x => x / Math.sqrt(10)); plane3(g, n1, [-3, -6, 5].map(x => x / Math.sqrt(70)), 1.1, 'rgba(46,109,180,.45)'); g.l3([0, 0, 0], n1.map(x => x * 1.2), C.green, 3); g.l3([0, 0, 0], n2.map(x => x * 1.2), C.purple, 3); g.text3('n₁', n1.map(x => x * 1.35), C.green); g.text3('n₂', n2.map(x => x * 1.35), C.purple); return 'N(A) = span{n₁ = (−2, 1, 0), n₂ = (−3, 0, 1)}: a plane, nullity 2.'; }
    if (p.A === 'b') { g.l3([0, 0, -1.3], [0, 0, 1.3], C.blue, 5); return 'N(A) = the z-axis: a line, nullity 1.'; }
    g.dot3([0, 0, 0], C.blue, 7); return 'N(A) = {0}: only the zero vector is killed, nullity 0.';
  }
};

/* 4.11 Column space */
F['image104.webp'] = {
  title: 'Interactive: Ax = b is solvable exactly when b ∈ C(A)',
  note: 'Drag b. For A = [[1, 2, 3], [2, 4, 6]] all columns lie on the line y = 2x, so C(A) is that line and Ax = b has a solution only for b on it. Change the last entry to break the dependence: C(A) becomes all of ℝ².',
  params: [{id: 'A', label: 'Matrix', type: 'select', options: [['1', '[[1,2,3],[2,4,6]]  (rank 1)'], ['2', '[[1,2,3],[2,4,7]]  (rank 2)']], val: '1'}],
  init(p) { p.bx = 1.5; p.by = 3; },
  drag: [dragVec('bx', 'by', 7)],
  draw(g, p) {
    const cols = p.A === '1' ? [[1, 2], [2, 4], [3, 6]] : [[1, 2], [2, 4], [3, 7]], b = [p.bx, p.by]; g.eq(2, 3, 4.5); g.axes({step: 1, stepY: 1});
    if (p.A === '1') g.line(-4, -8, 6, 12, 'rgba(46,109,180,.5)', 6); else g.rect(g.x0, g.y0, g.x1 - g.x0, g.y1 - g.y0, 'rgba(46,109,180,.1)');
    cols.forEach((c, k) => { g.arrow(0, 0, ...c, [C.blue, C.purple, C.teal][k], 2.5); g.text('c' + '₁₂₃'[k], c[0], c[1], [C.blue, C.purple, C.teal][k], 'left', 'middle', 6); });
    const ok = p.A === '2' || Math.abs(b[1] - 2 * b[0]) < .1; g.dot(...b, ok ? C.green : C.red, 7); g.text('b', b[0], b[1], ok ? C.green : C.red, 'left', 'bottom', 6);
    if (p.A === '2') { const s = (7 * b[0] - 3 * b[1]); return `C(A) = ℝ²: x = (${f2(s)}, 0, ${f2(b[1] - 2 * b[0])}) solves Ax = b for any b ✔`; }
    return ok ? `b = (${f2(b[0])}, ${f2(b[1])}) is on y = 2x: x = (${f2(b[0])}, 0, 0) solves Ax = b ✔` : `b = (${f2(b[0])}, ${f2(b[1])}) is off the line y = 2x: Ax = b has no solution ✘`;
  }
};

/* 4.11 Row space ⟂ null space */
F['image106.webp'] = {
  title: 'Interactive: the row space is perpendicular to the null space',
  note: 'The row space of A = [[1, 2, 3], [2, 4, 6]] is the orange line through (1, 2, 3); the null space is the blue plane. Spin the vector x around inside the null space: its dot product with every row stays 0. Dimensions: 1 + 2 = 3.',
  orbit: {az: .4, el: .25},
  params: [{id: 't', label: 'Angle of x in N(A)', min: 0, max: 360, step: 1, val: 30}],
  anim: {id: 't', from: 0, to: 360, dur: 8000, mode: 'loop'},
  draw(g, p) {
    const r = [1, 2, 3].map(x => x / Math.sqrt(14)), n1 = [-2, 1, 0].map(x => x / Math.sqrt(5)), n2 = [-3, -6, 5].map(x => x / Math.sqrt(70)), t = p.t * Math.PI / 180, x = n1.map((v, k) => Math.cos(t) * v + Math.sin(t) * n2[k]);
    g.cam(p._az ?? .4, p._el ?? .25, .6); g.axes3(1.2); plane3(g, n1, n2, 1, 'rgba(46,109,180,.4)'); g.l3(r.map(v => -v * 1.4), r.map(v => v * 1.4), C.orange, 4);
    g.l3([0, 0, 0], x, C.green, 3.5); g.dot3(x, C.green, 5); const d = x[0] + 2 * x[1] + 3 * x[2];
    return `r₁ · x = ${f3(d)}, r₂ · x = ${f3(2 * d)} — always 0. dim R(A) + dim N(A) = 1 + 2 = 3 = number of columns.`;
  }
};

/* 4.11 Rank */
F['image108.webp'] = {
  title: 'Interactive: three ways to count the rank',
  note: 'A = [[1, 2, 3], [2, 4, 6 + t]]. At t = 0 the rows are parallel: one pivot, a line of rows, a line of columns, rank 1. Move t away from 0 and all three counts jump to 2 together; the bar shows rank + nullity = 3.',
  params: [{id: 't', label: 't', min: -2, max: 2, step: .05, val: 0, fmt: f2}],
  anim: {id: 't', from: -2, to: 2, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    const A = [[1, 2, 3], [2, 4, 6 + p.t]], {M, piv} = rref(A), rk = piv.length;
    mtx(g, A, 20, 20, C.ink, 54); mtx(g, M, 20, 100, C.navy, 54, (i, j) => piv.some(q => q[0] === i && q[1] === j));
    const c = g.ctx; c.font = '14px Cambria, serif'; c.textAlign = 'left'; c.fillStyle = C.ink; c.fillText('A', 200, 46); c.fillText('reduced, pivots circled', 200, 126);
    const rows = [['pivots in echelon form', rk], ['dim row space (in ℝ³)', rk], ['dim column space (in ℝ²)', rk]]; rows.forEach(([s, v], i) => { c.fillText(`${s}: ${v}`, 20, 190 + i * 24); });
    const bw = Math.min(g.W - 40, 420), y = g.H - 50; c.fillStyle = 'rgba(46,109,180,.6)'; c.fillRect(20, y, bw * rk / 3, 26); c.fillStyle = 'rgba(230,126,34,.6)'; c.fillRect(20 + bw * rk / 3, y, bw * (3 - rk) / 3, 26);
    c.fillStyle = '#fff'; c.fillText(`rank ${rk}`, 28, y + 14); c.fillText(`nullity ${3 - rk}`, 28 + bw * rk / 3, y + 14);
    return `t = ${f2(p.t)}: rank = ${rk}, nullity = ${3 - rk}, rank + nullity = 3 (columns).`;
  }
};

/* 4.12 Linear transformations */
F['image110.webp'] = {
  title: 'Interactive: what a 2 × 2 matrix does to the plane',
  note: 'Set the entries a, b, c, d (Play morphs from the identity). Grid lines stay straight, parallel and evenly spaced, and the columns of the matrix are where e₁ (blue) and e₂ (orange) land. Switch to the non-linear map to see lines bend.',
  params: [{id: 'm', label: 'Map', type: 'select', options: [['lin', 'linear [[a, b], [c, d]]'], ['non', 'non-linear (x, y + x²)']], val: 'lin'}, {id: 'a', label: 'a', min: -2, max: 2, step: .05, val: 1, fmt: f2}, {id: 'b', label: 'b', min: -2, max: 2, step: .05, val: 2, fmt: f2}, {id: 'c', label: 'c', min: -2, max: 2, step: .05, val: 1, fmt: f2}, {id: 'd', label: 'd', min: -2, max: 2, step: .05, val: -1, fmt: f2}, {id: 's', label: 'Morph', min: 0, max: 1, step: .01, val: 1, fmt: f2}],
  anim: {id: 's', from: 0, to: 1, dur: 4000, mode: 'bounce'},
  draw(g, p) {
    const s = p.s, T = p.m === 'lin' ? (([x, y]) => [x + s * ((p.a - 1) * x + p.b * y), y + s * (p.c * x + (p.d - 1) * y)]) : (([x, y]) => [x, y + s * x * x]);
    g.eq(0, 0, 3.5); g.axes({step: 1, stepY: 1, grid: false});
    for (let k = -3; k <= 3; k++) { const A = [], B = []; for (let i = 0; i <= 30; i++) { const t = -3 + 6 * i / 30; A.push(T([k, t])); B.push(T([t, k])); } g.path(A, 'rgba(123,63,160,.45)', 1.2); g.path(B, 'rgba(22,160,133,.45)', 1.2); }
    g.path([[0, 0], [1, 0], [1, 1], [0, 1]].map(T), null, 0, [], 'rgba(230,126,34,.2)', true);
    const e1 = T([1, 0]), e2 = T([0, 1]); g.arrow(0, 0, ...e1, C.blue, 3); g.arrow(0, 0, ...e2, C.orange, 3);
    if (p.m === 'non') { const t2 = T([2, 0]); g.dot(...t2, C.red, 5); return `T(2e₁) = (${f2(t2[0])}, ${f2(t2[1])}) but 2T(e₁) = (${f2(2 * e1[0])}, ${f2(2 * e1[1])}): not linear.`; }
    return `Columns: T(e₁) = (${f2(e1[0])}, ${f2(e1[1])}), T(e₂) = (${f2(e2[0])}, ${f2(e2[1])}). Area of the unit square scales by |det| = ${f2(Math.abs(p.a * p.d - p.b * p.c))} (at full morph).`;
  }
};

/* 4.14 Rank–nullity */
F['image112.webp'] = {
  title: 'Interactive: rank–nullity — what survives and what is killed',
  note: 'Build x = α·(row direction) + β·n₁ + γ·n₂ in the 3-D domain (left). Only α changes Ax in ℝ² (right); β and γ move x inside the null-space plane and Ax does not move. One surviving direction + two killed = 3.',
  orbit: {az: .5, el: .3},
  params: [{id: 'al', label: 'α (row space)', min: -1.5, max: 1.5, step: .05, val: 1, fmt: f2}, {id: 'be', label: 'β (null space)', min: -1.5, max: 1.5, step: .05, val: .5, fmt: f2}, {id: 'ga', label: 'γ (null space)', min: -1.5, max: 1.5, step: .05, val: 0, fmt: f2}],
  anim: {id: 'be', from: -1.5, to: 1.5, dur: 6000, mode: 'bounce'},
  draw(g, p) {
    const r = [1, 2, 3].map(x => x / Math.sqrt(14)), n1 = [-2, 1, 0].map(x => x / Math.sqrt(5)), n2 = [-3, -6, 5].map(x => x / Math.sqrt(70)), x = [0, 1, 2].map(k => p.al * r[k] + p.be * n1[k] + p.ga * n2[k]);
    g.cam(p._az ?? .5, p._el ?? .3, .42, -g.W * .24, 0); g.axes3(1.2); plane3(g, n1, n2, 1, 'rgba(46,109,180,.35)', [0, 0, 0], 5); g.l3(r.map(v => -v * 1.5), r.map(v => v * 1.5), C.orange, 2.5);
    g.l3([0, 0, 0], x.map(v => v * .7), C.green, 3); g.dot3(x.map(v => v * .7), C.green, 5);
    const Ax = [x[0] + 2 * x[1] + 3 * x[2], 2 * (x[0] + 2 * x[1] + 3 * x[2])];
    g.panel(-7, 7, -9, 9, g.W * .55, 0, g.W * .45, g.H); g.line(-7, 0, 7, 0, '#9aa7b6', 1); g.line(0, -9, 0, 9, '#9aa7b6', 1); g.line(-4.5, -9, 4.5, 9, C.orange, 2, [6, 4]); g.arrow(0, 0, ...Ax, C.green, 3); g.label('image C(A) in ℝ²', g.W * .56, 8, C.orange);
    return `Ax = (${f2(Ax[0])}, ${f2(Ax[1])}) depends only on α = ${f2(p.al)}; β and γ are in the null space and vanish. rank 1 + nullity 2 = 3.`;
  }
};
})();
