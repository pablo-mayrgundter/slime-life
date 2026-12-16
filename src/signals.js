// Pablo's petri dish as a living circuit: coupled oscillators on the vein graph traced from his photo.
// One real second = 30 slime seconds. Resting beat about 100 s, a few millivolts, as measured in Physarum papers.
import dish from './dish.json';
const X30 = 30, BEAT = 100;
export class Signals {
  constructor(canvas, scope, onStat) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.sc = scope; this.sg = scope.getContext('2d'); this.onStat = onStat;
    const n = this.n = dish.nodes.length; this.P = dish.nodes; this.E = dish.edges.map(([a, b]) => ({ a, b, l: Math.hypot(this.P[a][0] - this.P[b][0], this.P[a][1] - this.P[b][1]), cut: 0 }));
    this.adj = Array.from({ length: n }, () => []); this.E.forEach((e, i) => { this.adj[e.a].push(i); this.adj[e.b].push(i) });
    this.th = Float32Array.from({ length: n }, (_, i) => this.P[i][0] * .004 + this.P[i][1] * .003); this.w = new Float32Array(n).fill(1); this.V = new Float32Array(n); this.d = new Float32Array(n);
    this.oats = dish.oats.map(o => o[2]); this.zones = []; this.pulses = []; this.trace = []; this.tool = 'tap'; this.t = 0; this.img = new Image(); this.img.src = 'dish.jpg'; this.img.onload = () => this.draw();
    this.probe = [this.oats[0] ?? 0, this.oats.at(-1) ?? 10]; const sp = (x, y) => this.hit(x, y, 1e9); this.probe = [sp(190, 308), sp(602, 630)]; this.zero = []; this.beat = BEAT; this.msg = '';
    for (let i = 0; i < 500; i++)this.sim(.033);
    let drag = -1, moved = false; const pos = e => { const b = canvas.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 900, (e.clientY - b.top) / b.height * 900] };
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); const [x, y] = pos(e); drag = this.probe.findIndex(i => Math.hypot(this.P[i][0] - x, this.P[i][1] - y) < 44); moved = false; if (drag < 0) this.use(x, y, true) });
    canvas.addEventListener('pointermove', e => { if (!e.buttons) return; const [x, y] = pos(e); if (drag >= 0) { const h = this.hit(x, y, 1e9); if (h !== this.probe[drag]) { moved = true; this.probe[drag] = h; this.trace.length = 0; this.zero = [] } } else if (this.tool === 'cut') this.use(x, y) });
    const up = e => { if (drag >= 0 && !moved) this.use(...pos(e), true); else if (drag >= 0) { this.emit('Probe ' + 'AB'[drag] + ' moved') } drag = -1 }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  }
  emit(m) { this.msg = m; this.onStat?.(this) }
  hit(x, y, r) { let b = -1, d = r * r; for (let i = 0; i < this.n; i++) { const q = (this.P[i][0] - x) ** 2 + (this.P[i][1] - y) ** 2; if (q < d) { d = q; b = i } } return b }
  use(x, y, first) {
    if (this.tool === 'cut') { let k = 0; for (const e of this.E) { const mx = (this.P[e.a][0] + this.P[e.b][0]) / 2, my = (this.P[e.a][1] + this.P[e.b][1]) / 2; if (Math.hypot(mx - x, my - y) < 15) { if (!e.cut) k++; e.cut = this.t + 24 } } if (k) { this.flash = [x, y, this.t]; this.emit('Snip! The slime will fuse itself back together in a moment.') } return }
    const i = this.hit(x, y, 40); if (i < 0) { if (first) this.emit('Touch right on a yellow vein.'); return }
    if (this.tool === 'tap') this.pulse(i); else { this.zones.push({ x: this.P[i][0], y: this.P[i][1], k: this.tool, until: this.t + 30 }); if (this.zones.length > 4) this.zones.shift(); this.emit(this.tool === 'oat' ? 'Oat added. Food makes the beat speed up nearby.' : 'Light on. Slime dislikes it, so the beat slows nearby.') }
  }
  dist(i) { const d = new Float32Array(this.n).fill(1e9), q = [[0, i]]; d[i] = 0; while (q.length) { let m = 0; for (let k = 1; k < q.length; k++)if (q[k][0] < q[m][0]) m = k; const [a, c] = q[m]; q[m] = q[q.length - 1]; q.pop(); if (a > d[c] + 1e-2) continue; for (const ei of this.adj[c]) { const e = this.E[ei]; if (e.cut) continue; const o = e.a === c ? e.b : e.a, v = a + e.l; if (v < d[o]) { d[o] = v; q.push([v, o]) } } } return d }
  pulse(i) { const d = this.dist(i), sp = 190; this.pulses.push({ d, t: this.t, i, sp }); if (this.pulses.length > 5) this.pulses.shift(); const [a, b] = this.probe.map(p => d[p]); const s = v => v > 1e8 ? 'never (path is cut!)' : v < 8 ? 'instantly' : 'after ' + Math.round(v / sp * X30) + ' s'; this.emit(`Signal sent. Reaches A ${s(a)}, B ${s(b)}.`) }
  step(dt) { dt = Math.min(dt, .1); while (dt > 0) { this.sim(Math.min(dt, .02)); dt -= .02 } }
  sim(dt) {
    this.t += dt; const { th, w, d, V, t } = this, base = 2 * Math.PI / (BEAT / X30), K = 26; this.zones = this.zones.filter(z => z.until > t); let healed = 0; d.fill(0);
    for (const e of this.E) { if (e.cut) { if (t > e.cut) { e.cut = 0; healed++ } else continue } const s = Math.sin(th[e.b] - th[e.a]) * K; d[e.a] += s; d[e.b] -= s } if (healed && !this.E.some(e => e.cut)) this.emit('Healed! The veins have joined up again.');
    for (let i = 0; i < this.n; i++) {
      let f = 1 + .03 * Math.sin(i * 12.9), amp = 1; for (const z of this.zones) { const q = Math.exp(-((this.P[i][0] - z.x) ** 2 + (this.P[i][1] - z.y) ** 2) / 16000); f *= z.k === 'oat' ? 1 + .9 * q : 1 - .6 * q; if (z.k === 'light') amp *= 1 - .5 * q } th[i] += dt * (base * f + d[i] / Math.max(1, this.adj[i].length));
      let v = Math.sin(th[i]) * 4.5 * amp; for (const p of this.pulses) { const x = p.d[i] - (t - p.t) * p.sp; if (x < 60 && x > -160) v += 11 * Math.exp(-p.d[i] / 1500) * Math.exp(-((x / 26) ** 2)) - 3 * Math.exp(-(((x + 60) / 34) ** 2)) } V[i] = v
    }
    this.pulses = this.pulses.filter(p => t - p.t < 12); const a = V[this.probe[0]], b = V[this.probe[1]], s = Math.sin(th[this.probe[0]]); if (this.ps < 0 && s >= 0) { this.zero.push(t); if (this.zero.length > 3) this.zero.shift(); if (this.zero.length > 1) this.beat = (this.zero.at(-1) - this.zero[0]) / (this.zero.length - 1) * X30 } this.ps = s;
    if (!this.lt || t - this.lt > .03) { this.lt = t; this.trace.push([a, b]); if (this.trace.length > 340) this.trace.shift() }
  }
  size() { for (const c of [this.cv, this.sc]) { const k = Math.min(devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (w && (c.width !== w || c.height !== h)) { c.width = w; c.height = h } } }
  draw() {
    this.size(); const g = this.g, k = this.cv.width / 900; if (!k) return; g.setTransform(k, 0, 0, k, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#04222c'; g.fillRect(0, 0, 900, 900);
    if (this.img.complete && this.img.naturalWidth) { g.globalAlpha = .85; g.drawImage(this.img, 0, 0, 900, 900); g.globalAlpha = 1 } g.fillStyle = 'rgba(3,34,46,.5)'; g.fillRect(0, 0, 900, 900);
    g.lineCap = 'round'; const B = Array.from({ length: 12 }, () => []); for (const e of this.E) { if (e.cut) continue; const v = (this.V[e.a] + this.V[e.b]) / 2; B[Math.max(0, Math.min(11, Math.round((v + 5) / 1.25)))].push(e) }
    const C = ['#0f5f86', '#137199', '#2a7f92', '#5d8f74', '#8f9c50', '#c0a930', '#e6b81a', '#ffc916', '#ffdc3c', '#ffe97a', '#fff6c2', '#ffffff'];
    g.globalCompositeOperation = 'lighter'; B.forEach((b, i) => { if (!b.length || i < 5) return; g.strokeStyle = C[i]; g.globalAlpha = .1 + i * .022; g.lineWidth = 8 + i * 1.3; g.beginPath(); for (const e of b) { g.moveTo(this.P[e.a][0], this.P[e.a][1]); g.lineTo(this.P[e.b][0], this.P[e.b][1]) } g.stroke() }); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    B.forEach((b, i) => { if (!b.length) return; g.strokeStyle = C[i]; g.lineWidth = 3 + i * .28; g.beginPath(); for (const e of b) { g.moveTo(this.P[e.a][0], this.P[e.a][1]); g.lineTo(this.P[e.b][0], this.P[e.b][1]) } g.stroke() });
    for (const z of this.zones) { const a = Math.min(1, z.until - this.t); g.globalAlpha = a; if (z.k === 'light') { const r = g.createRadialGradient(z.x, z.y, 5, z.x, z.y, 120); r.addColorStop(0, 'rgba(255,250,220,.75)'); r.addColorStop(1, 'rgba(255,250,220,0)'); g.fillStyle = r; g.beginPath(); g.arc(z.x, z.y, 120, 0, 7); g.fill() } else { g.save(); g.translate(z.x, z.y); g.rotate(.6); g.fillStyle = '#edd49b'; g.strokeStyle = '#8c6a2c'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(0, 0, 27, 18, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-18, 0); g.lineTo(18, 0); g.stroke(); g.restore() } g.globalAlpha = 1 }
    this.probe.forEach((i, n) => { const [x, y] = this.P[i], c = ['#ff7a1a', '#37e0ff'][n], s = n ? 1 : -1; g.strokeStyle = c; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 13, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x + s * 10, y - 10); g.lineTo(x + s * 34, y - 36); g.stroke(); g.fillStyle = c; g.beginPath(); g.arc(x + s * 48, y - 51, 25, 0, 7); g.fill(); g.fillStyle = '#03222e'; g.font = '800 30px Figtree,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AB'[n], x + s * 48, y - 49) });
    if (this.flash && this.t - this.flash[2] < .5) { g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(this.flash[0], this.flash[1], 16 + 60 * (this.t - this.flash[2]), 0, 7); g.stroke() }
    this.scope()
  }
  scope() { const s = this.sg, w = this.sc.width, h = this.sc.height; if (!w) return; s.fillStyle = '#021b25'; s.fillRect(0, 0, w, h); s.strokeStyle = 'rgba(120,220,240,.16)'; s.lineWidth = 1; s.beginPath(); for (let i = 1; i < 10; i++) { s.moveTo(w * i / 10, 0); s.lineTo(w * i / 10, h) } for (let i = 1; i < 6; i++) { s.moveTo(0, h * i / 6); s.lineTo(w, h * i / 6) } s.stroke(); const k = h / 100;[0, 1].forEach(n => { s.strokeStyle = ['#ff7a1a', '#37e0ff'][n]; s.lineWidth = Math.max(2, 1.8 * k); s.lineJoin = 'round'; s.beginPath(); this.trace.forEach((p, i) => { const x = w - (this.trace.length - i) / 340 * w, y = h * (n ? .7 : .3) - p[n] * h / 44; i ? s.lineTo(x, y) : s.moveTo(x, y) }); s.stroke() }) }
  sound(on) { if (on) { const A = this.ac ||= new (window.AudioContext || window.webkitAudioContext)(); A.resume(); this.os = A.createOscillator(); this.gn = A.createGain(); this.os.type = 'triangle'; this.gn.gain.value = .07; this.os.connect(this.gn).connect(A.destination); this.os.start() } else { this.os?.stop(); this.os = null } }
  tone() { if (this.os) this.os.frequency.setTargetAtTime(260 * 2 ** (this.V[this.probe[0]] / 9), this.ac.currentTime, .03) }
}
