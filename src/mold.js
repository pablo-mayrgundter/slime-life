// Slime growth model. One grid cell = 0.025 inch. Time is in slime hours.
// Front: an event-driven shortest-arrival march (~1 cm/hour, the kit's number) steered by food, light and a finger.
// Veins: every cell remembers the cell that fed it; tubes thicken where flow between food, front and finger is high, and wither elsewhere.
export const W = 280, H = 160, N = W * H, IN = 40, CM_CELLS = IN / 2.54;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1], DL = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];
export function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
class Heap {
  constructor() { this.k = []; this.v = [] }
  get size() { return this.k.length }
  clear() { this.k.length = this.v.length = 0 }
  push(k, v) { const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v); while (i) { const p = i - 1 >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p } K[i] = k; V[i] = v }
  pop() {
    const K = this.k, V = this.v, r = V[0], k = K.pop(), v = V.pop(), n = K.length; if (!n) return r; let i = 0;
    for (; ;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c } K[i] = k; V[i] = v; return r
  }
}
export class Mold {
  constructor(height) {
    this.h = height;
    for (const n of ['A', 'C', 'E', 'D', 'L', 'S', 'len', 'ping', 'noise', 'gx', 'gy', 'gs']) this[n] = new Float32Array(N);
    this.parent = new Int32Array(N); this.st = new Uint8Array(N); this.trace = new Float32Array(N); this.kids = new Uint8Array(N);
    this.tex = new Uint8Array(N * 4); this.tex2 = new Uint8Array(N * 4); this.tmp = new Float32Array(N); this.tm2 = new Float32Array(N);
    this.params = { spread: 1, bushy: 1, thick: 1, speed: 1 };
    this.reset([[0, 0]], 1);
  }
  reset(seeds, seed = 1) {
    const r = rng(seed * 7919 + 13); this.seedNo = seed;
    const oct = [[7, .55], [19, .7], [47, .5]].map(([s, a]) => { const w = Math.ceil(W / s) + 2, h = Math.ceil(H / s) + 2; return { s, a, w, g: Float32Array.from({ length: w * h }, () => r() * 2 - 1) } });
    for (let y = 0; y < H; y++)for (let x = 0; x < W; x++) {
      let v = (r() * 2 - 1) * .8;
      for (const o of oct) { const fx = x / o.s, fy = y / o.s, i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, g = o.g, q = j * o.w + i; v += o.a * ((g[q] * (1 - a) + g[q + 1] * a) * (1 - b) + (g[q + o.w] * (1 - a) + g[q + o.w + 1] * a) * b) }
      this.noise[y * W + x] = v;
    }
    this.A.fill(Infinity); this.E.fill(0); this.D.fill(0); this.L.fill(0); this.len.fill(0); this.ping.fill(9999); this.st.fill(0); this.trace.fill(0); this.parent.fill(-1);
    this.heap = new Heap(); this.order = []; this.t = 0; this.foods = []; this.lights = []; this.lead = null; this.events = []; this.seeds = []; this.dirty = true;
    const set = new Set(seeds.map(([x, y]) => this.idx(x, y))); if (!set.size) set.add(this.idx(W / 2, H / 2));
    // join touching seed cells into trees so a painted map becomes one body
    for (const s of set) {
      if (this.st[s] === 2) continue; this.take(s, -1, 0); const q = [s]; this.seeds.push(s);
      for (let i = 0; i < q.length; i++) { const c = q[i], cx = c % W, cy = c / W | 0; for (let k = 0; k < 8; k++) { const x = cx + DX[k], y = cy + DY[k]; if (x < 0 || y < 0 || x >= W || y >= H) continue; const m = y * W + x; if (set.has(m) && this.st[m] !== 2) { this.take(m, c, 0); q.push(m) } } }
    }
    for (const c of this.order) this.relax(c);
  }
  idx(x, y) { return Math.min(H - 1, Math.max(0, y | 0)) * W + Math.min(W - 1, Math.max(0, x | 0)) }
  take(c, p, t) { this.st[c] = 2; this.A[c] = t; this.parent[c] = p; this.len[c] = p < 0 ? 0 : this.len[p] + 1; if (p < 0) this.E[c] = 1; this.order.push(c); this.trace[c] = 1; this.D[c] = 0 }
  setField() { // pull towards uncovered oats and the finger, push away from light
    const src = this.foods.filter(f => f.eaten == null).map(f => [f.x, f.y, 1, 62]); if (this.lead) src.push([this.lead[0], this.lead[1], 3, 55]);
    for (const l of this.lights) src.push([l.x, l.y, -1.3, l.r * 1.1]);
    for (let y = 0, c = 0; y < H; y++)for (let x = 0; x < W; x++, c++) {
      let gx = 0, gy = 0; for (const [sx, sy, w, s] of src) { const dx = sx - x, dy = sy - y, d = Math.sqrt(dx * dx + dy * dy) + .5, k = w * Math.exp(-d / s) / d; gx += dx * k; gy += dy * k }
      this.gx[c] = gx; this.gy[c] = gy;
    }
    this.dirty = false; this.rekey();
  }
  cost(p, c, k) {
    const P = this.params, dz = Math.abs(this.h[c] - this.h[p]) * IN, d = Math.sqrt(DL[k] * DL[k] + dz * dz * .3);
    const dot = (this.gx[c] * DX[k] + this.gy[c] * DY[k]) / DL[k];
    let m = Math.exp(Math.max(-2.2, Math.min(this.lead ? 1.7 : .75, dot * 2.3))) * Math.exp(this.noise[c] * (this.lead ? 1.25 : .75) * P.bushy);
    if (this.trace[c] && this.st[c] !== 2) m *= .45; // it avoids its own old slime trail
    const x = c % W, y = c / W | 0; for (const l of this.lights) { const a = x - l.x, b = y - l.y; if (a * a + b * b < l.r * l.r) m *= .06 }
    return [d / (CM_CELLS * .52 * P.speed * m), d / Math.max(.3, Math.min(m, 4)) / (72 * P.spread)]
  }
  relax(p, rescale) {
    if (this.E[p] <= 0 && !this.lead) return; const x0 = p % W, y0 = p / W | 0, A = this.A;
    for (let k = 0; k < 8; k++) {
      const x = x0 + DX[k], y = y0 + DY[k]; if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; const c = y * W + x; if (this.st[c] === 2) continue;
      const [dt, de] = this.cost(p, c, k), t0 = Math.max(this.A[p], rescale ? this.t : 0), t = t0 + dt;
      if (t < A[c]) { A[c] = t; this.C[c] = dt; this.parent[c] = p; this.st[c] = 1; let e = this.E[p] - de; if (this.lead && Math.hypot(c % W - this.lead[0], (c / W | 0) - this.lead[1]) < 95) e = Math.max(e, .06); this.S[c] = e; this.heap.push(t, c) }
    }
  }
  rekey() { // conditions changed: recompute the waiting front but keep progress already made
    const A = this.A, frac = new Map(); for (const c of this.heap.v) if (this.st[c] === 1) frac.set(c, Math.min(1, Math.max(0, (A[c] - this.t) / (this.C[c] || 1))));
    this.heap.clear(); for (const c of frac.keys()) { A[c] = Infinity; this.st[c] = 0 }
    for (const p of this.order) this.relax(p, true);
    if (frac.size) { const v = this.heap.v.slice(); this.heap.clear(); const seen = new Set(); for (const c of v) { if (seen.has(c)) continue; seen.add(c); const f = frac.get(c); if (f != null) A[c] = this.t + this.C[c] * f; this.heap.push(A[c], c) } }
  }
  addFood(x, y) { const f = { x, y, t: this.t, eaten: null }; this.foods.push(f); this.dirty = true; const c = this.near(x, y, 4); if (c >= 0) this.eat(f, c); return f }
  addLight(x, y, r = 26) { this.lights.push({ x, y, r }); this.dirty = true }
  setLead(x, y) { const n = x == null ? null : [x, y]; if (!n && !this.lead) return; this.lead = n; this.dirty = true }
  near(x, y, r) { let b = -1, bd = r * r + 1; for (let j = Math.max(0, y - r | 0); j <= Math.min(H - 1, y + r); j++)for (let i = Math.max(0, x - r | 0); i <= Math.min(W - 1, x + r); i++) { const c = j * W + i, d = (i - x) ** 2 + (j - y) ** 2; if (this.st[c] === 2 && d < bd) { bd = d; b = c } } return b }
  eat(f, c) {
    f.eaten = this.t; f.cell = c; this.events.push({ t: this.t, n: this.foods.filter(q => q.eaten != null).length, f }); this.dirty = true;
    const R = 78 * this.params.spread, x0 = Math.max(0, f.x - R | 0), x1 = Math.min(W - 1, f.x + R | 0);
    for (let y = Math.max(0, f.y - R | 0); y <= Math.min(H - 1, f.y + R | 0); y++)for (let x = x0; x <= x1; x++) { const q = y * W + x; if (this.st[q] === 2) this.E[q] = Math.max(this.E[q], 1 - Math.hypot(x - f.x, y - f.y) / R) }
    this.link();
  }
  link() { // extra tubes between neighbouring oats: this is where real loops come from
    this.L.fill(0); const F = this.foods.filter(f => f.eaten != null && this.st[f.cell] === 2);
    for (let i = 0; i < F.length; i++)for (let j = i + 1; j < F.length; j++) {
      const a = F[i], b = F[j], d = Math.hypot(a.x - b.x, a.y - b.y); if (d > 130) continue;
      if (F.some(c => c !== a && c !== b && Math.max(Math.hypot(a.x - c.x, a.y - c.y), Math.hypot(b.x - c.x, b.y - c.y)) < d)) continue;
      for (const c of this.path(a.cell, b.cell)) this.L[c] += 260;
    }
  }
  path(a, b) {
    const g = new Float32Array(N).fill(Infinity), p = new Int32Array(N).fill(-1), h = new Heap(); g[a] = 0; h.push(0, a); const bx = b % W, by = b / W | 0;
    while (h.size) { const c = h.pop(); if (c === b) break; const x0 = c % W, y0 = c / W | 0; for (let k = 0; k < 8; k++) { const x = x0 + DX[k], y = y0 + DY[k]; if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; const n = y * W + x; if (this.st[n] !== 2) continue; const q = g[c] + DL[k] * (1 + Math.abs(this.h[n] - this.h[c]) * 20) * Math.exp(-this.noise[n] * .6) / (.5 + this.D[n]); if (q < g[n]) { g[n] = q; p[n] = c; h.push(q + .35 * Math.hypot(x - bx, y - by), n) } } }
    const out = []; if (p[b] < 0) return out; for (let c = b; c >= 0; c = p[c]) out.push(c); return out
  }
  step(dt) {
    while (dt > 0) { const s = Math.min(dt, .5); this._step(s); dt -= s } }
  _step(dt) {
    if (this.dirty) this.setField(); const end = this.t + dt, hp = this.heap;
    while (hp.size && hp.k[0] <= end) {
      const key = hp.k[0], c = hp.pop(); if (this.st[c] !== 1 || Math.abs(this.A[c] - key) > 1e-3) continue; const p = this.parent[c]; if (p < 0 || this.st[p] !== 2) { this.st[c] = 0; this.A[c] = Infinity; continue }
      const e = this.S[c]; if (e <= 0) { this.st[c] = 0; this.A[c] = Infinity; continue }
      this.t = Math.max(this.t, key); this.take(c, p, key); this.E[c] = Math.max(this.E[c], e);
      const x = c % W, y = c / W | 0; for (const f of this.foods) if (f.eaten == null && (f.x - x) ** 2 + (f.y - y) ** 2 < 12) this.eat(f, c);
      this.relax(c);
    }
    this.t = end; this.flow(dt);
  }
  flow(dt) {
    const s = this.tmp, O = this.order, t = this.t, kids = this.kids; s.fill(0); kids.fill(0);
    for (let i = 0; i < O.length; i++) { const c = O[i]; s[c] = Math.exp((this.A[c] - t) / 8) ; const p = this.parent[c]; if (p >= 0) kids[p]++ }
    for (const f of this.foods) if (f.eaten != null && this.st[f.cell] === 2) s[f.cell] += 700;
    for (const c of this.seeds) if (this.st[c] === 2) s[c] += 260 * Math.exp(-t / 20);
    if (this.lead) { let c = -1; for (const r of [6, 20, 60]) { c = this.near(this.lead[0], this.lead[1], r); if (c >= 0) break } if (c >= 0) s[c] += 2600 }
    const root = this.tm2; // total weight of each tree, stored at root
    for (let i = O.length - 1; i >= 0; i--) { const c = O[i], p = this.parent[c]; if (p >= 0) s[p] += s[c] }
    for (let i = 0; i < O.length; i++) { const c = O[i], p = this.parent[c]; root[c] = p < 0 ? s[c] : root[p] }
    const up = 1 - Math.exp(-dt / 1.2), dn = 1 - Math.exp(-dt / 9), T = this.params.thick; let cut = 0;
    for (let i = O.length - 1; i >= 0; i--) {
      const c = O[i], q = Math.min(s[c], Math.max(0, root[c] - s[c])) + this.L[c], g = q < 3 ? 0 : Math.min(1.25, T * Math.pow(q / 2600, .4)); this.D[c] += (g - this.D[c]) * (g > this.D[c] ? up : dn);
      if (this.D[c] < .1 && t - this.A[c] > 18) { // starved threads are pulled back in
        const p = this.parent[c], deg = kids[c] + (p >= 0 ? 1 : 0); if (deg > 1 || O.length - cut < 30 || this.foods.some(f => f.cell === c)) continue;
        if (p >= 0) kids[p]--; else if (kids[c]) { const x0 = c % W, y0 = c / W | 0; for (let k = 0; k < 8; k++) { const n = (y0 + DY[k]) * W + x0 + DX[k]; if (n >= 0 && n < N && this.st[n] === 2 && this.parent[n] === c) this.parent[n] = -1 } }
        this.st[c] = 0; this.A[c] = Infinity; this.E[c] = 0; this.D[c] = 0; cut++
      }
    }
    if (cut) { this.order = O.filter(c => this.st[c] === 2) }
  }
  paint() { // bake textures: R tube, G film, B old trail, A unused | cos, sin of beat phase, signal distance
    let a = this.tmp, b = this.tm2; a.set(this.D); const T = this.tex, U = this.tex2, t = this.t;
    for (let n = 0; n < 4; n++) {
      const d1 = .23, d2 = .33; for (let y = 1; y < H - 1; y++)for (let x = 1, c = y * W + 1; x < W - 1; x++, c++) {
        let v = a[c], q = Math.max(a[c - 1], a[c + 1], a[c - W], a[c + W]) - d1; if (q > v) v = q; q = Math.max(a[c - W - 1], a[c - W + 1], a[c + W - 1], a[c + W + 1]) - d2; if (q > v) v = q; b[c] = v
      } [a, b] = [b, a]
    }
    for (let c = 0; c < N; c++) {
      const i = c * 4, on = this.st[c] === 2; T[i] = Math.min(255, Math.max(0, a[c]) * 200); T[i + 1] = on ? 55 + 200 * Math.exp((this.A[c] - t) / 9) : 0; T[i + 2] = this.trace[c] * 255; T[i + 3] = 255;
      const ph = this.len[c] * .045; U[i] = 127.5 + 127 * Math.cos(ph); U[i + 1] = 127.5 + 127 * Math.sin(ph); U[i + 2] = Math.min(255, this.ping[c] * .5); U[i + 3] = 255
    }
    this.soft(T)
  }
  soft(T) { // small blur so tubes and edges are not stair-stepped
    const b = this.sb ||= new Uint8Array(N * 4); b.set(T); const w = W * 4; for (let y = 1; y < H - 1; y++)for (let x = 1, i = (y * W + 1) * 4; x < W - 1; x++, i += 4)for (let k = 0; k < 3; k++) { const q = i + k; T[q] = (b[q] * 4 + (b[q - 4] + b[q + 4] + b[q - w] + b[q + w]) * 2 + b[q - w - 4] + b[q - w + 4] + b[q + w - 4] + b[q + w + 4]) >> 4 }
  }
  sendPing(x, y) { // signal distance through living tubes, quicker in thick ones
    const c0 = this.near(x, y, 14); this.ping.fill(9999); if (c0 < 0) return false; const g = this.ping, h = new Heap(); g[c0] = 0; h.push(0, c0);
    while (h.size) { const k = h.k[0], c = h.pop(); if (k > g[c] + 1e-3) continue; const x0 = c % W, y0 = c / W | 0; for (let q = 0; q < 8; q++) { const x = x0 + DX[q], y = y0 + DY[q]; if (x < 0 || y < 0 || x >= W || y >= H) continue; const n = y * W + x; if (this.st[n] !== 2) continue; const v = k + DL[q] * (1 + 2.5 * Math.exp(-4 * this.D[n])); if (v < g[n]) { g[n] = v; h.push(v, n) } } }
    return true
  }
  squares(tex) { // 14 x 8 half-inch squares, true where slime is
    const out = new Uint8Array(112), n = new Uint16Array(112); for (let y = 0; y < H; y++)for (let x = 0; x < W; x++) { const c = y * W + x; if (tex ? tex[c * 4] > 30 || tex[c * 4 + 1] > 90 : this.st[c] === 2 && (this.D[c] > .12 || this.A[c] > this.t - 9)) n[(y / 20 | 0) * 14 + (x / 20 | 0)]++ } for (let i = 0; i < 112; i++)out[i] = n[i] > 24 ? 1 : 0; return out
  }
}
