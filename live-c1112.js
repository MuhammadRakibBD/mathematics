/* Chapters 11–12 — Fluids, Optimisation and OR: interactive versions of the figures. */
(() => {
const {C, f2, f3} = LF, F = LF.fig;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const erf = x => { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + .3275911 * x), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); return s * y; };
const Phi = z => .5 * (1 + erf(z / Math.SQRT2));
const particles = (g, n, tm, path, col) => { for (let i = 0; i < n; i++) { const q = path(i, tm); if (q) g.dot(q[0], q[1], col, 3); } };

/* 11.12 Venturi tube */
F['image166.webp'] = {
  title: 'Interactive: the Venturi tube — fast means low pressure',
  note: 'Narrow the throat. Continuity (A₁v₁ = A₂v₂) forces the fluid to speed up there, and Bernoulli (p + ½ρv² = constant) makes the pressure drop: the middle gauge column falls. The bars show pressure (coral) and kinetic energy (purple) adding to the same total. Press Play to watch the flow.',
  params: [{id: 'r', label: 'Throat / pipe width', min: .25, max: 1, step: .01, val: .5, fmt: f2}, {id: 'v', label: 'Inlet speed v₁', min: .5, max: 2, step: .05, val: 1, fmt: f2}, {id: 't', label: 'time', min: 0, max: 10, step: .01, val: 0, fmt: f2}],
  anim: {id: 't', from: 0, to: 10, dur: 10000, mode: 'loop'},
  draw(g, p) {
    const r = p.r, v1 = p.v, wid = x => 1 - (1 - r) * Math.exp(-((x) ** 2) / .6), v = x => v1 / wid(x), P0 = 3.2, pr = x => P0 - .5 * v(x) ** 2 * .35;
    g.view(-4, 4, -1.8, 4.2); const top = [], bot = []; for (let i = 0; i <= 200; i++) { const x = -4 + 8 * i / 200; top.push([x, wid(x) * .8]); bot.push([x, -wid(x) * .8]); }
    g.path([...top, ...bot.reverse()], null, 0, [], 'rgba(46,109,180,.15)', true); g.path(top, C.grey, 2.5); g.path(bot.reverse(), C.grey, 2.5);
    for (let j = -2; j <= 2; j++) { let x = -4 + ((p.t * 1.2 + j * .37) % 1) * 0; for (let k = 0; k < 14; k++) { let s = (k / 14 * 8 + p.t * v1 * .8) % 8 - 4; const q = [s, j / 2.6 * wid(s) * .8]; g.dot(q[0], q[1], C.blue, 2.5); } }
    [-3, 0, 3].forEach(x => { const h = pr(x); g.rect(x - .12, wid(x) * .8, .24, h - wid(x) * .8 + 0, 'rgba(46,109,180,.55)'); g.line(x - .15, wid(x) * .8, x - .15, 4, C.grey, 1); g.line(x + .15, wid(x) * .8, x + .15, 4, C.grey, 1); });
    [-3, 0, 3].forEach((x, i) => { const ke = .5 * v(x) ** 2 * .35, ps = pr(x), y0 = -1.75; g.rect(x - .35, y0, .7, ps * .25, 'rgba(224,110,80,.8)'); g.rect(x - .35, y0 + ps * .25, .7, ke * .25, 'rgba(123,63,160,.8)'); });
    return `v₁ = ${f2(v1)} → throat speed v₂ = ${f2(v(0))} (×${f2(1 / r)}); pressure drops by ½ρ(v₂² − v₁²) ∝ ${f3((v(0) ** 2 - v1 ** 2) / 2)}. Total p + ½ρv² is the same in every section.`;
  }
};

/* 11.12 Torricelli */
F['image167.webp'] = {
  title: 'Interactive: Torricelli — the tank drains like a falling stone',
  note: 'Bernoulli between the surface and the hole gives v = √(2gh): the jet is as fast as a stone dropped from height h. Press Play to drain the tank: as h falls, the jet slows and lands closer.',
  params: [{id: 'h0', label: 'Starting depth h₀ (m)', min: .5, max: 3, step: .05, val: 2, fmt: f2}, {id: 't', label: 'Time t (s)', min: 0, max: 60, step: .1, val: 0, fmt: v => (+v).toFixed(1)}],
  anim: {id: 't', from: 0, to: 60, dur: 9000, mode: 'loop'},
  draw(g, p) {
    const gr = 9.81, k = .02, h = Math.max(0, Math.pow(Math.sqrt(p.h0) - k * Math.sqrt(2 * gr) / 2 * p.t, 2)), v = Math.sqrt(2 * gr * h), hole = .6;
    g.view(-.5, 5, -.2, 4); g.line(-.5, 0, 5, 0, C.ink, 1.5); g.rect(0, hole, 1.4, 3.2, null, C.ink); g.rect(0, hole, 1.4, h, 'rgba(46,109,180,.35)');
    const pts = []; for (let i = 0; i <= 60; i++) { const tt = i / 60, x = 1.4 + v * tt * .35, y = hole - .5 * gr * tt * tt * .35 * 0.35; if (y < 0) break; pts.push([x, y]); } if (h > .01) g.path(pts, C.blue, 3);
    g.line(-.3, hole, -.3, hole + h, C.orange, 2); g.text('h', -.4, hole + h / 2, C.orange, 'right');
    return h > .005 ? `t = ${f2(p.t)} s: h = ${f2(h)} m, jet speed v = √(2gh) = ${f2(v)} m/s.` : `t = ${f2(p.t)} s: the tank is empty.`;
  }
};

/* 11.12 Lift / Magnus */
F['image168.webp'] = {
  title: 'Interactive: circulation, crowded streamlines and lift',
  note: 'Flow past a cylinder (a simple model of a wing section or a spinning ball). Add circulation Γ: streamlines crowd together above, the air there moves faster and, by Bernoulli, its pressure drops — the lift is ρUΓ (Kutta–Joukowski). Colour shows the speed (red = fast).',
  params: [{id: 'G', label: 'Circulation Γ', min: -6, max: 6, step: .1, val: 3, fmt: f2}],
  anim: {id: 'G', from: -6, to: 6, dur: 8000, mode: 'bounce'},
  draw(g, p) {
    const U = 1, R = 1, G = p.G, psi = (x, y) => { const r2 = x * x + y * y; return U * y * (1 - R * R / r2) + G / (2 * Math.PI) * Math.log(Math.sqrt(r2)); }, vel = (x, y) => { const e = 1e-4; return [(psi(x, y + e) - psi(x, y - e)) / (2 * e), -(psi(x + e, y) - psi(x - e, y)) / (2 * e)]; };
    g.eq(0, 0, 2.6); const n = 70, c = g.ctx; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = g.x0 + (g.x1 - g.x0) * (i + .5) / n, y = g.y0 + (g.y1 - g.y0) * (j + .5) / n; if (x * x + y * y < R * R) continue; const s = Math.hypot(...vel(x, y)), t = clamp(s / 2.5, 0, 1); c.fillStyle = `hsla(${220 - 220 * t},70%,55%,.35)`; c.fillRect(g.X(g.x0 + (g.x1 - g.x0) * i / n), g.Y(g.y0 + (g.y1 - g.y0) * (j + 1) / n), (g.x1 - g.x0) / n * g.sx + 1, (g.y1 - g.y0) / n * g.sy + 1); }
    LF.level(g, (x, y) => x * x + y * y < R * R ? NaN : psi(x, y), [...Array(21)].map((_, k) => -2.5 + k * .25), 'rgba(31,78,121,.7)');
    c.beginPath(); c.arc(g.X(0), g.Y(0), R * g.sx, 0, 7); c.fillStyle = '#d5dde8'; c.fill(); g.st(C.ink, 1.5); c.stroke();
    const top = Math.hypot(...vel(0, R + .02)), bot = Math.hypot(...vel(0, -R - .02));
    if (Math.abs(G) > .05) g.arrow(0, 0, 0, (top > bot ? 1 : -1) * clamp(Math.abs(G) / 4, .2, 1.6), C.green, 4);
    return `Speed just above: ${f2(top)}, just below: ${f2(bot)}. ${Math.abs(G) < .05 ? 'Symmetric flow: no lift.' : `Faster on the ${top > bot ? 'top' : 'bottom'} → lower pressure there → lift ${top > bot ? 'upward' : 'downward'}, L = ρUΓ ∝ ${f2(Math.abs(G))}.`}`;
  }
};

/* 11.13 Poiseuille */
F['image169.webp'] = {
  title: 'Interactive: Poiseuille flow — pressure push vs viscous drag',
  note: 'A pressure drop G drives fluid between plates a distance h apart; viscosity μ drags on it and the walls hold it still (no-slip). The balance gives the parabola u(y) = (G/2μ) y(h − y), fastest in the middle: u_max = Gh²/8μ. Press Play to see the particles flow.',
  params: [{id: 'G', label: 'Pressure gradient G', min: 0, max: 4, step: .05, val: 2, fmt: f2}, {id: 'mu', label: 'Viscosity μ', min: .2, max: 3, step: .05, val: 1, fmt: f2}, {id: 't', label: 'time', min: 0, max: 20, step: .01, val: 0, fmt: f2}],
  anim: {id: 't', from: 0, to: 20, dur: 20000, mode: 'loop'},
  draw(g, p) {
    const h = 2, u = y => p.G / (2 * p.mu) * y * (h - y), um = p.G * h * h / (8 * p.mu); g.view(-.5, 8, -.4, 2.4); g.line(-.5, 0, 8, 0, C.ink, 3); g.line(-.5, h, 8, h, C.ink, 3);
    for (let k = 0; k <= 16; k++) { const y = h * k / 16; g.arrow(.5, y, .5 + u(y) * 1.2, y, C.red, 1.5); } const pr = []; for (let k = 0; k <= 60; k++) { const y = h * k / 60; pr.push([.5 + u(y) * 1.2, y]); } g.path(pr, C.red, 1.5, [5, 4]);
    for (let k = 1; k < 12; k++) { const y = h * k / 12; for (let j = 0; j < 4; j++) { const x = 3 + ((j * 1.25 + u(y) * p.t * .4) % 5); g.dot(x, y, C.blue, 3); } }
    return `u_max = Gh²/8μ = ${f3(um)} at the centre, u = 0 at both walls; flow rate Q = Gh³/12μ = ${f3(p.G * h ** 3 / (12 * p.mu))} per unit width.`;
  }
};

/* 11.13 Convective acceleration */
F['image170.webp'] = {
  title: 'Interactive: steady flow, yet the parcel accelerates',
  note: 'The velocity field never changes in time (∂u/∂t = 0), but follow one parcel (orange) through the nozzle: it speeds up because it moves into a faster region. That is the convective acceleration (u·∇)u = u du/dx, paid for by the pressure drop.',
  params: [{id: 's', label: 'Parcel position', min: -3.8, max: 3.8, step: .01, val: -3, fmt: f2}, {id: 'r', label: 'Outlet / inlet width', min: .2, max: 1, step: .01, val: .4, fmt: f2}],
  anim: {id: 's', from: -3.8, to: 3.8, dur: 6000, mode: 'loop'},
  draw(g, p) {
    const r = p.r, wid = x => 1 - (1 - r) / (1 + Math.exp(-2.2 * x)), u = x => 1 / wid(x), x = p.s; g.view(-4, 4, -1.5, 1.5);
    const top = [], bot = []; for (let i = 0; i <= 200; i++) { const xx = -4 + 8 * i / 200; top.push([xx, wid(xx)]); bot.push([xx, -wid(xx)]); } g.path([...top, ...bot.slice().reverse()], null, 0, [], 'rgba(46,109,180,.12)', true); g.path(top, C.grey, 2.5); g.path(bot, C.grey, 2.5);
    for (let xx = -3.5; xx <= 3.6; xx += .7) for (const fr of [-.6, 0, .6]) g.arrow(xx, fr * wid(xx), xx + u(xx) * .18, fr * wid(xx), 'rgba(31,78,121,.5)', 1.3);
    g.dot(x, 0, C.orange, 8); g.arrow(x, 0, x + u(x) * .35, 0, C.orange, 3); const dudx = (u(x + 1e-3) - u(x - 1e-3)) / 2e-3;
    return `At x = ${f2(x)}: u = ${f2(u(x))}, ∂u/∂t = 0, but Du/Dt = u du/dx = ${f3(u(x) * dudx)}.`;
  }
};

/* 11.13 von Kármán vortex street */
F['image171.webp'] = {
  title: 'Interactive: Reynolds number and the vortex street',
  note: 'Wind blows past a pillar. At low Reynolds number viscosity keeps the wake smooth and attached; above roughly Re ≈ 47 vortices peel off alternately (clockwise above, anticlockwise below) and drift downstream — a von Kármán street. Play runs time.',
  params: [{id: 'Re', label: 'Reynolds number Re', min: 1, max: 300, step: 1, val: 150}, {id: 't', label: 'time', min: 0, max: 20, step: .01, val: 0, fmt: f2}],
  anim: {id: 't', from: 0, to: 20, dur: 14000, mode: 'loop'},
  draw(g, p) {
    const Re = p.Re, t = p.t; g.view(-1.5, 10, -2.2, 2.2); for (let y = -1.8; y <= 1.8; y += .6) g.arrow(-1.4, y, -.9, y, C.grey, 1.3);
    g.ctx.beginPath(); g.ctx.arc(g.X(0), g.Y(0), .5 * g.sx, 0, 7); g.ctx.fillStyle = '#d5dde8'; g.ctx.fill(); g.st(C.ink, 1.5); g.ctx.stroke();
    if (Re < 47) { const L = .3 + Re / 47 * 1.4; for (const s of [1, -1]) { g.ctx.beginPath(); g.ctx.ellipse(g.X(.5 + L / 2), g.Y(s * .28), L / 2 * g.sx, .25 * g.sx, 0, 0, 7); g.st(s > 0 ? C.blue : C.red, 2); g.ctx.stroke(); } for (let y = -1.8; y <= 1.8; y += .3) { const pts = []; for (let x = -1.5; x <= 10; x += .1) { const r2 = x * x + y * y; pts.push([x, y * (1 + .25 / Math.max(r2, .25)) * (Re < 5 ? 1 : 1)]); } g.path(pts, 'rgba(31,78,121,.35)', 1); } return `Re = ${Re}: steady, symmetric wake (two attached eddies). No shedding below Re ≈ 47.`; }
    const St = .2, f = St, sp = 1, per = 1 / f; for (let k = 0; k < 12; k++) { for (const s of [1, -1]) { const age = (t + (s > 0 ? 0 : per / 2)) % per + k * per, x = .6 + age * sp * .55; if (x > 10) continue; const y = s * (.35 + Math.min(.2, age * .03)), a = -s * age * 4, R = .28 + Math.min(.2, age * .02);
      g.ctx.beginPath(); g.ctx.arc(g.X(x), g.Y(y), R * g.sx, a, a + 4.6, s < 0); g.st(s > 0 ? C.blue : C.red, 2); g.ctx.stroke(); } }
    return `Re = ${Re}: vortices shed alternately at frequency f ≈ 0.2·U/D (Strouhal number ≈ 0.2) — inertia beats viscosity.`;
  }
};

/* 11.13 Honey vs water */
F['image172.webp'] = {
  title: 'Interactive: what decides honey vs water? The Reynolds number',
  note: 'Re = ρUL/μ compares inertia with viscosity. Choose a fluid and change the speed and size: small Re (honey) gives smooth, orderly Stokes flow; large Re (water, air) gives splashing and turbulence.',
  params: [{id: 'fl', label: 'Fluid', type: 'select', options: [['honey', 'honey (μ ≈ 10 Pa·s)'], ['oil', 'olive oil (μ ≈ 0.08)'], ['water', 'water (μ ≈ 0.001)'], ['air', 'air (μ ≈ 1.8e−5)']], val: 'honey'}, {id: 'U', label: 'Speed U (m/s)', min: -2, max: 1.5, step: .01, val: 0, fmt: v => Math.pow(10, v).toPrecision(2)}, {id: 'L', label: 'Size L (m)', min: -3, max: 0, step: .01, val: -2, fmt: v => Math.pow(10, v).toPrecision(2)}],
  anim: {id: 'U', from: -2, to: 1.5, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const [rho, mu] = {honey: [1400, 10], oil: [910, .08], water: [1000, .001], air: [1.2, 1.8e-5]}[p.fl], U = Math.pow(10, p.U), L = Math.pow(10, p.L), Re = rho * U * L / mu, lr = Math.log10(Re);
    g.view(-3, 8, -1, 4); g.ctx.fillStyle = 'rgba(26,152,80,.15)'; g.ctx.fillRect(g.X(-3), g.Y(1.4), g.X(0) - g.X(-3), g.Y(.6) - g.Y(1.4)); g.ctx.fillStyle = 'rgba(230,126,34,.15)'; g.ctx.fillRect(g.X(0), g.Y(1.4), g.X(3.3) - g.X(0), g.Y(.6) - g.Y(1.4)); g.ctx.fillStyle = 'rgba(192,57,43,.15)'; g.ctx.fillRect(g.X(3.3), g.Y(1.4), g.X(8) - g.X(3.3), g.Y(.6) - g.Y(1.4));
    for (let k = -3; k <= 8; k++) g.text('10' + (k < 0 ? '⁻' : '') + LF.sup(Math.abs(k)), k, .45, '#6b7685', 'center', 'top');
    g.text('Stokes (viscosity wins)', -1.5, 1.6, C.green, 'center', 'bottom'); g.text('laminar', 1.65, 1.6, C.orange, 'center', 'bottom'); g.text('turbulent (inertia wins)', 5.6, 1.6, C.red, 'center', 'bottom');
    g.dot(clamp(lr, -3, 8), 1, C.ink, 8);
    const jet = []; for (let i = 0; i <= 80; i++) { const y = 3.8 - 2 * i / 80, wob = lr > 3.3 ? Math.sin(i * .9) * .08 * (i / 80) * 3 : 0; jet.push([1.65 + wob, y]); } g.path(jet, lr < 0 ? '#e0a030' : C.blue, lr < 0 ? 8 : 3);
    if (lr >= 3.3) for (let k = 0; k < 8; k++) g.dot(1.65 + Math.cos(k * 1.7) * .5, 1.9 + Math.sin(k * 2.3) * .15, C.blue, 3); else if (lr < 0) for (let k = 0; k < 3; k++) { g.ctx.beginPath(); g.ctx.ellipse(g.X(1.65), g.Y(1.85 + k * .08), (.25 - k * .04) * g.sx, .06 * g.sx, 0, 0, 7); g.st('#b5761a', 3); g.ctx.stroke(); }
    return `Re = ρUL/μ = ${Re.toPrecision(3)} → ${lr < 0 ? 'viscosity dominates: smooth, coiling, reversible (Stokes flow)' : lr < 3.3 ? 'laminar: orderly layers' : 'inertia dominates: splashes, droplets, turbulence'}.`;
  }
};

/* 11.13 Navier–Stokes term balance */
F['image173.webp'] = {
  title: 'Interactive: the Navier–Stokes terms balancing over time',
  note: 'A pressure gradient is switched on in fluid at rest between two plates. Early on, almost all of −∇p goes into accelerating the fluid (ρ ∂u/∂t); as the profile builds up, the viscous term μ∇²u grows to cancel it, until the steady Poiseuille state (∂u/∂t = 0). Convective acceleration is zero here, and ∇·u = 0 throughout.',
  params: [{id: 't', label: 'Time since start (viscous units)', min: 0, max: 1, step: .002, val: .05, fmt: f3}],
  anim: {id: 't', from: 0, to: 1, dur: 8000, mode: 'loop'},
  draw(g, p) {
    const t = p.t, u = y => { let s = y * (1 - y) / 2; for (let n = 1; n < 80; n += 2) s -= 4 / (Math.PI ** 3 * n ** 3) * Math.sin(n * Math.PI * y) * Math.exp(-n * n * Math.PI * Math.PI * t); return s; };
    const W = g.W, H = g.H; g.panel(0, .2, 0, 1, 0, 0, W * .42, H); g.line(0, 0, .2, 0, C.ink, 3); g.line(0, 1, .2, 1, C.ink, 3);
    const pr = []; for (let k = 0; k <= 60; k++) { const y = k / 60; pr.push([u(y) * 1.4, y]); } g.path(pr, C.red, 2.5); g.path([...Array(61)].map((_, k) => [k / 60 * (1 - k / 60) / 2 * 1.4, k / 60]), C.grey, 1, [4, 3]); g.label('u(y)', 8, 8, C.red);
    let acc = 1; if (t > 0) { acc = 0; for (let n = 1; n < 400; n += 2) acc += 4 / (n * Math.PI) * Math.sin(n * Math.PI / 2) * Math.exp(-n * n * Math.PI * Math.PI * t); } acc = clamp(acc, 0, 1); const vis = 1 - acc;
    g.panel(0, 4, -.2, 1.25, W * .45, 0, W * .55, H); const bars = [['ρ ∂u/∂t', acc, C.purple], ['ρ(u·∇)u', 0, C.blue], ['−∇p', 1, C.orange], ['μ∇²u', -vis, C.green]];
    bars.forEach(([s, v, c], i) => { g.rect(i + .2, Math.min(0, v), .6, Math.abs(v), c); g.text(s, i + .5, -.05, C.ink, 'center', 'top'); g.text(f2(v), i + .5, Math.max(0, v) + .03, c, 'center', 'bottom'); });
    g.line(0, 0, 4, 0, '#9aa7b6', 1); g.text('=', 1.98, .5, C.ink, 'center');
    return `Centre line: ρ∂u/∂t = ${f2(acc)} = −∇p (${f2(1)}) + μ∇²u (${f2(-vis)}) [units of the pressure push]. ${acc < .02 ? 'Steady: pressure and viscosity balance exactly.' : 'Still accelerating.'}`;
  }
};

/* 11.13 Forces on a fluid parcel */
F['image174.webp'] = {
  title: 'Interactive: forces on a fluid parcel',
  note: 'A small parcel in a shear flow feels the pressure push −∇p (coral), viscous shear μ∇²u (green, from faster fluid above pulling and slower fluid below dragging) and gravity ρg (amber). Their vector sum is ρ Du/Dt (purple): the parcel accelerates in that direction.',
  params: [{id: 'P', label: 'Pressure push −∂p/∂x', min: -2, max: 2, step: .05, val: 1.2, fmt: f2}, {id: 'V', label: 'Viscous term μ∂²u/∂y²', min: -2, max: 2, step: .05, val: -.6, fmt: f2}, {id: 'Gr', label: 'Gravity ρg', min: 0, max: 2, step: .05, val: .8, fmt: f2}],
  anim: {id: 'P', from: -2, to: 2, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    g.eq(0, 0, 2.6); for (let k = -2; k <= 2; k++) g.arrow(-3.3, k * .5, -3.3 + .4 + (k + 2) * .25, k * .5, '#9aa7b6', 1.3);
    g.rect(-.5, -.5, 1, 1, 'rgba(123,63,160,.12)', C.purple);
    g.arrow(0, 0, p.P, 0, '#e0563c', 3); g.arrow(0, .15, p.V, .15, C.green, 3); g.arrow(0, 0, 0, -p.Gr, '#e0a030', 3); const net = [p.P + p.V, -p.Gr]; g.arrow(0, 0, ...net, C.purple, 4.5);
    return `ρ Du/Dt = (−∂p/∂x + μ∂²u/∂y², −ρg) = (${f2(net[0])}, ${f2(net[1])}). ${Math.abs(net[0]) < .03 ? 'Horizontal forces balance: no horizontal acceleration (steady in x).' : net[0] > 0 ? 'Net push forward: the parcel speeds up.' : 'Net push backward: the parcel slows down.'}`;
  }
};

/* 12.3 Fuzzy numbers */
F['image175.webp'] = {
  title: 'Interactive: triangular fuzzy numbers, α-cuts and fuzzy addition',
  note: 'Shape à = (a, b, c) with the sliders and move α: the α-cut (orange) is the interval where μ(x) ≥ α — it shrinks to the single point b at α = 1. The dashed number is à + (1, 2, 3); adding fuzzy numbers adds their components and widens the uncertainty.',
  params: [{id: 'a', label: 'a', min: 0, max: 5, step: .1, val: 2, fmt: f2}, {id: 'b', label: 'b', min: 0, max: 8, step: .1, val: 4, fmt: f2}, {id: 'c', label: 'c', min: 0, max: 10, step: .1, val: 7, fmt: f2}, {id: 'al', label: 'α', min: 0, max: 1, step: .01, val: .5, fmt: f2}],
  anim: {id: 'al', from: 0, to: 1, dur: 5000, mode: 'bounce'},
  draw(g, p) {
    let {a, b, c} = p; b = Math.max(a, b); c = Math.max(b, c); const al = p.al; g.view(-.5, 20, -.1, 1.2); g.axes({step: 2, stepY: .25});
    g.path([[a, 0], [b, 1], [c, 0]], C.blue, 3, [], 'rgba(46,109,180,.15)'); const s = [a + 1, b + 2, c + 3]; g.path([[s[0], 0], [s[1], 1], [s[2], 0]], C.purple, 2, [6, 4]);
    const L = a + al * (b - a), R = c - al * (c - b); g.line(-.5, al, 20, al, C.grey, 1, [3, 3]); g.line(L, al, R, al, C.orange, 5); g.line(L, 0, R, 0, C.orange, 5);
    return `Ã = (${f2(a)}, ${f2(b)}, ${f2(c)}): α-cut at α = ${f2(al)} is [${f2(L)}, ${f2(R)}]. Ã + (1, 2, 3) = (${f2(s[0])}, ${f2(s[1])}, ${f2(s[2])}). Defuzzified (centroid) Ã ≈ ${f2((a + b + c) / 3)}.`;
  }
};

/* 12.9 AHP */
const saaty = v => v >= 0 ? 1 + v : 1 / (1 - v), sfmt = v => { const x = saaty(Math.round(v)); return x >= 1 ? String(x) : '1/' + Math.round(1 / x); };
F['image177.webp'] = {
  title: 'Interactive: AHP priority weights and consistency',
  note: 'Set the pairwise judgements on Saaty’s 1–9 scale (left = the first criterion is less important, right = more). The reciprocal matrix fills itself in; the bars show the priority weights (principal eigenvector) and the consistency ratio CR — keep it below 0.10.',
  params: [{id: 'a12', label: 'C1 vs C2', min: -8, max: 8, step: 1, val: 2, fmt: sfmt}, {id: 'a13', label: 'C1 vs C3', min: -8, max: 8, step: 1, val: 4, fmt: sfmt}, {id: 'a23', label: 'C2 vs C3', min: -8, max: 8, step: 1, val: 2, fmt: sfmt}],
  draw(g, p) {
    const a12 = saaty(p.a12), a13 = saaty(p.a13), a23 = saaty(p.a23), A = [[1, a12, a13], [1 / a12, 1, a23], [1 / a13, 1 / a23, 1]];
    let w = [1, 1, 1]; for (let k = 0; k < 100; k++) { const v = A.map(r => r.reduce((s, x, j) => s + x * w[j], 0)), s = v.reduce((a, b) => a + b, 0); w = v.map(x => x / s); }
    const Aw = A.map(r => r.reduce((s, x, j) => s + x * w[j], 0)), lmax = Aw.reduce((s, x, i) => s + x / w[i], 0) / 3, CI = (lmax - 3) / 2, CR = CI / .58;
    LF.mtx(g, A.map(r => r.map(x => Math.round(x * 100) / 100)), 20, 20, C.ink, 56); const c = g.ctx; c.font = '14px Cambria, serif'; c.textAlign = 'left'; c.fillStyle = C.ink; c.fillText('pairwise comparison matrix', 20, 112);
    const bw = g.W - 60; ['C1', 'C2', 'C3'].forEach((s, i) => { c.fillStyle = [C.blue, C.orange, C.green][i]; c.fillRect(40, 140 + i * 34, bw * w[i], 24); c.fillStyle = C.ink; c.fillText(`${s}: ${f3(w[i])}`, 44 + bw * w[i], 156 + i * 34); });
    c.fillStyle = CR < .1 ? C.green : C.red; c.fillRect(40, g.H - 40, Math.min(bw, bw * CR / .3), 18); c.fillStyle = C.ink; c.fillText(`CR = ${f3(CR)} ${CR < .1 ? '< 0.10 consistent ✔' : '≥ 0.10 — revise the judgements'}`, 44, g.H - 50);
    return `Weights w = (${w.map(f3).join(', ')}), λ_max = ${f3(lmax)}, CI = ${f3(CI)}, CR = ${f3(CR)}.`;
  }
};

/* 12.9 TOPSIS */
F['image179.webp'] = {
  title: 'Interactive: TOPSIS — closest to the ideal, farthest from the worst',
  note: 'Four alternatives scored on two benefit criteria (already normalised). Change the weight on criterion 1 and drag A₂. A⁺ is the best value of each weighted criterion, A⁻ the worst. The closeness C = S⁻/(S⁺ + S⁻) ranks them.',
  params: [{id: 'w', label: 'Weight of criterion 1', min: .1, max: .9, step: .01, val: .5, fmt: f2}],
  anim: {id: 'w', from: .1, to: .9, dur: 7000, mode: 'bounce'},
  init(p) { p.x2 = .62; p.y2 = .7; },
  drag: [{at: p => [p.x2 * p.w * 2, p.y2 * (1 - p.w) * 2], set: (p, x, y) => { p.x2 = +clamp(x / (p.w * 2), .05, 1).toFixed(2); p.y2 = +clamp(y / ((1 - p.w) * 2), .05, 1).toFixed(2); }}],
  draw(g, p) {
    const raw = [[.85, .35], [p.x2, p.y2], [.4, .55], [.3, .25]], W = [p.w * 2, (1 - p.w) * 2], V = raw.map(r => [r[0] * W[0], r[1] * W[1]]);
    const Ap = [Math.max(...V.map(v => v[0])), Math.max(...V.map(v => v[1]))], Am = [Math.min(...V.map(v => v[0])), Math.min(...V.map(v => v[1]))];
    g.view(-.05, 1.9, -.05, 1.9); g.axes({step: .5, stepY: .5}); g.dot(...Ap, C.green, 8); g.text('A⁺', Ap[0], Ap[1], C.green, 'left', 'bottom', 6); g.dot(...Am, C.red, 8); g.text('A⁻', Am[0], Am[1], C.red, 'right', 'top', -6, 4);
    const Cs = V.map((v, i) => { const sp = Math.hypot(v[0] - Ap[0], v[1] - Ap[1]), sm = Math.hypot(v[0] - Am[0], v[1] - Am[1]); if (i === 1) { g.line(...v, ...Ap, C.green, 1.5, [4, 3]); g.line(...v, ...Am, C.red, 1.5, [4, 3]); } g.dot(...v, C.navy, 6); g.text('A' + LF.sub(i + 1), v[0], v[1], C.navy, 'left', 'top', 6, 4); return sm / (sp + sm); });
    const rank = Cs.map((c, i) => [c, i]).sort((a, b) => b[0] - a[0]).map(([c, i]) => `A${LF.sub(i + 1)} (${f2(c)})`);
    return `Ranking by closeness: ${rank.join(' > ')}.`;
  }
};

/* 12.10 Bullwhip effect */
F['image181.webp'] = {
  title: 'Interactive: the bullwhip effect along a supply chain',
  note: 'Customer demand is steady with small noise and one step up. Each stage (retailer → wholesaler → distributor → factory) forecasts with exponential smoothing and orders up to a target stock over a lead time. Watch the orders swing more and more wildly upstream. Faster reaction (larger α) or longer lead time makes it worse; sharing demand information calms it.',
  params: [{id: 'al', label: 'Forecast smoothing α', min: .05, max: .9, step: .01, val: .2, fmt: f2}, {id: 'L', label: 'Lead time', min: 1, max: 6, step: 1, val: 2}, {id: 'sh', label: 'Share customer demand', type: 'check', val: false}],
  draw(g, p) {
    const T = 60, al = p.al, L = Math.round(p.L); let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5;
    const dem = [...Array(T)].map((_, t) => 10 + (t >= 20 ? 3 : 0) + 2 * rnd()); const series = [dem];
    for (let s = 0; s < 4; s++) { const inD = p.sh ? dem : series[series.length - 1]; let fc = 10, prevTarget = 10 * (L + 1); const out = []; for (let t = 0; t < T; t++) { fc = al * inD[t] + (1 - al) * fc; const target = fc * (L + 1); out.push(Math.max(0, inD[t] + target - prevTarget)); prevTarget = target; } series.push(out); }
    const top = Math.min(80, Math.max(20, ...series.flat()) * 1.05); g.view(0, T, 0, top); g.axes({step: 10, stepY: top > 40 ? 10 : 5}); const cols = [C.ink, C.blue, C.green, C.orange, C.red], names = ['customer', 'retailer', 'wholesaler', 'distributor', 'factory'];
    series.forEach((s, i) => g.path(s.map((v, t) => [t, Math.min(top, v)]), cols[i], i ? 1.6 : 3));
    const sd = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
    names.forEach((n, i) => g.label(n, 8 + i * Math.min(110, (g.W - 20) / 5), 4, cols[i]));
    return 'Std of orders: ' + series.map((s, i) => `${names[i]} ${f2(sd(s))}`).join(', ') + `. Amplification factory/customer ×${f2(sd(series[4]) / sd(series[0]))}.`;
  }
};

/* 12.11 Six Sigma */
F['image183.webp'] = {
  title: 'Interactive: sigma level, drift and defects per million',
  note: 'The specification limits sit k standard deviations from the target. Let the process mean drift by δσ (the usual long-term assumption is 1.5σ). The red tails are defects. At k = 6 with a 1.5σ drift only about 3.4 per million fall outside; at k = 3 it is about 66,800.',
  params: [{id: 'k', label: 'Sigma level k', min: 1, max: 6, step: .05, val: 6, fmt: f2}, {id: 'd', label: 'Mean drift δ (σ)', min: 0, max: 2, step: .05, val: 1.5, fmt: f2}],
  anim: {id: 'k', from: 6, to: 1, dur: 7000, mode: 'bounce'},
  draw(g, p) {
    const {k, d} = p, pdf = x => Math.exp(-((x - d) ** 2) / 2) / Math.sqrt(2 * Math.PI); g.view(-7.5, 7.5, -.02, .45); g.axes({step: 1, stepY: .1});
    const area = (a, b, col) => { const pts = [[a, 0]]; for (let i = 0; i <= 200; i++) { const x = a + (b - a) * i / 200; pts.push([x, pdf(x)]); } pts.push([b, 0]); g.path(pts, null, 0, [], col, true); };
    area(-7.5, 7.5, 'rgba(46,109,180,.2)'); area(k, 7.5, 'rgba(192,57,43,.7)'); area(-7.5, -k, 'rgba(192,57,43,.7)'); g.fn(pdf, C.navy, 2.5);
    g.line(k, 0, k, .42, C.red, 2); g.line(-k, 0, -k, .42, C.red, 2); g.line(0, 0, 0, .42, C.green, 1.5, [5, 4]); g.text('USL', k, .42, C.red, 'center', 'bottom'); g.text('LSL', -k, .42, C.red, 'center', 'bottom'); g.text('target', 0, .42, C.green, 'center', 'bottom');
    const dpmo = ((1 - Phi(k - d)) + Phi(-k - d)) * 1e6;
    return `Cp = k/3 = ${f2(k / 3)}, Cpk = (k − δ)/3 = ${f2((k - d) / 3)}; defects ≈ ${dpmo < 10 ? dpmo.toFixed(1) : Math.round(dpmo).toLocaleString()} per million.`;
  }
};
})();
