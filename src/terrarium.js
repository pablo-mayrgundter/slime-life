import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Mold, W, H, N, rng } from './mold.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export class Terrarium {
  constructor() {
    const r = this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.el = r.domElement; this.el.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none'; this.el.setAttribute('aria-label', '3D model of the crystal terrarium');
    const s = this.scene = new THREE.Scene(); const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), .04).texture; s.environmentIntensity = .34; pm.dispose();
    this.cam = new THREE.PerspectiveCamera(34, 1, .1, 80); this.cam.position.set(3.4, 4.2, 8.6);
    this.ctl = new OrbitControls(this.cam, this.el); Object.assign(this.ctl, { enableDamping: true, dampingFactor: .08, minDistance: 2.2, maxDistance: 18, maxPolarAngle: 1.52, enablePan: true }); this.ctl.target.set(0, .75, 0);
    this.sun = new THREE.DirectionalLight(0xfff6e6, 1.75); this.sun.position.set(-3.5, 8, 5); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); Object.assign(this.sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 18 }); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .03; s.add(this.sun);
    this.rim = new THREE.PointLight(0x35d6ff, 14, 14); this.rim.position.set(3.5, 3.6, -4); s.add(this.rim);
    this.u = { tM: { value: null }, tP: { value: null }, uT: { value: 0 }, uPing: { value: -1 }, uGlow: { value: 0 }, uL: { value: [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)] }, uGrid: { value: 0 } };
    this.ground = new THREE.Group(); s.add(this.ground); this.items = new THREE.Group(); s.add(this.items); this.buildGround(); this.buildBox(); this.heights = this.readHeights();
    this.mold = new Mold(this.heights); this.capsuleAt = [246, 72];
    const tx = d => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t };
    this.u.tM.value = tx(this.mold.tex); this.u.tP.value = tx(this.mold.tex2); this.buildCapsule(); this.ray = new THREE.Raycaster(); this.clock = performance.now();
  }
  wet(mat) { // the mold lives in the surface shader, so it hugs every rock
    const u = this.u; mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW;uniform sampler2D tM,tP;uniform float uT,uPing,uGlow,uGrid;uniform vec3 uL[4];float gVein,gFilm,gBeat;vec2 gUv;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
gUv=vec2(vW.x/7.+.5,vW.z/4.+.5);vec4 m=texture2D(tM,gUv),q=texture2D(tP,gUv);vec2 ph=q.rg*2.-1.;gBeat=sin(uT)*ph.x-cos(uT)*ph.y;
vec3 fn=normalize(cross(dFdx(vW),dFdy(vW)));float th=m.r*(1.+.22*gBeat)*(.5+.5*smoothstep(.1,.75,abs(fn.y)));gVein=smoothstep(.07,.2,th);gFilm=smoothstep(.12,.42,m.g)*(.12+.88*m.g);
for(int i=0;i<4;i++){if(uL[i].z>0.){float d=distance(vW.xz,uL[i].xy);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.93,.72),.6*smoothstep(uL[i].z,uL[i].z*.75,d));}}
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.95,.93),.16*smoothstep(.3,.9,m.b));
diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.9,.98,.84),vec3(1.,.87,.28),smoothstep(.3,.9,m.g)),gFilm*.85);
diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(1.,.8,.06),vec3(1.,.62,.0),smoothstep(.3,1.,m.r)),gVein);
if(uGrid>.5){vec2 g=abs(fract(vec2((vW.x+3.5)*2.,(vW.z+2.)*2.))-.5);float l=smoothstep(.47,.49,max(g.x,g.y));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),l*.5);}`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.24,max(gVein,gFilm*.6));')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{vec2 e=vec2(1./280.,1./160.);float a=texture2D(tM,gUv+vec2(e.x,0.)).r-texture2D(tM,gUv-vec2(e.x,0.)).r,b=texture2D(tM,gUv+vec2(0.,e.y)).r-texture2D(tM,gUv-vec2(0.,e.y)).r;normal=normalize(normal-mat3(viewMatrix)*vec3(a,0.,b)*1.7*smoothstep(.02,.12,m.r));}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{float live=max(gVein,gFilm*.35);float d=q.b*510.;float p=uPing<0.?0.:exp(-pow((d-uPing)/11.,2.))*step(q.b,.99)*exp(-uPing/420.);
totalEmissiveRadiance+=live*(vec3(1.,.62,.05)*(.07+uGlow*(.14+.2*max(0.,gBeat)))+vec3(.75,1.,1.)*p*2.2);}`)
    }; return mat
  }
  buildGround() {
    const r = rng(42), g = this.ground, cA = new THREE.Color('#8fe3ea'), cB = new THREE.Color('#1193c9'), cF = new THREE.Color('#0368b4');
    const lump = (x, y, z) => Math.sin(x * 2.1 + y) * Math.sin(y * 2.7 + 1.3 * z) * Math.sin(z * 2.3 - x) + .5 * Math.sin(x * 4.7 + 2 * z) * Math.sin(y * 5.3) * Math.sin(z * 4.1 + x);
    const mk = (geo, flat, lo = 0, hi = 1.6, pale = .5) => {
      geo.deleteAttribute('uv'); if (flat) { geo = geo.toNonIndexed(); } geo.computeVertexNormals(); const p = geo.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color();
      for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, (p.getY(i) - lo) / (hi - lo))); k.copy(cB).lerp(cA, pale + (1 - pale) * t); c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b } geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      const m = new THREE.Mesh(geo, this.wet(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, emissive: '#0b7fb5', emissiveIntensity: .2, flatShading: !!flat }))); m.castShadow = m.receiveShadow = true; g.add(m); return m
    };
    const rock = (x, y, z, sx, sy, sz, o = {}) => {
      let q = mergeVertices((() => { const a = new THREE.IcosahedronGeometry(1, o.det ?? 5); a.deleteAttribute('uv'); a.deleteAttribute('normal'); return a })()); const p = q.attributes.position, e = new THREE.Euler(0, o.ry || 0, o.rz || 0), v = V(), sd = o.seed || r() * 50;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + (o.rough ?? .16) * lump(v.x + sd, v.y + sd * .7, v.z); v.multiplyScalar(n); if (o.ridge) { v.multiply(V(1, 1, 1 + .0)); const st = Math.round(v.y * 5) / 5; v.y = v.y * .35 + st * .65; v.x *= 1 + .05 * Math.sin(v.y * 34) } v.multiply(V(sx, sy, sz)).applyEuler(e).add(V(x, y, z)); p.setXYZ(i, v.x, v.y, v.z) }
      return mk(q, o.flat, y - sy * .3, y + sy, o.pale)
    };
    const crystal = (x, y, z, rad, len, tx, tz, tw = 0, pale = .25) => {
      const n = 6, pts = [], ix = [], rr = [], tip = V((r() - .5) * rad * .5, len, (r() - .5) * rad * .5); for (let i = 0; i < n; i++)rr.push(.82 + r() * .36);
      for (const [yy, f] of [[-.3, .8], [len * .78, 1]]) for (let i = 0; i < n; i++) { const a = i / n * 6.283 + tw; pts.push(Math.cos(a) * rad * f * rr[i], yy + (yy > 0 ? (r() - .5) * rad * .7 : 0), Math.sin(a) * rad * f * rr[i]) } pts.push(tip.x, tip.y, tip.z);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; ix.push(i, n + i, j, j, n + i, n + j, n + i, 12, n + j) }
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(26), 2)); q.setIndex(ix); q.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tz, 0, -tx)), V(1, 1, 1)));
      return mk(q, true, y, y + len, pale)
    };
    // floor of blue gel
    const f = new THREE.PlaneGeometry(7.0, 4.0, 120, 70); f.rotateX(-Math.PI / 2); { const p = f.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); let y = .25 + .07 * lump(x * .8, 1.2, z * .9) + .03 * Math.sin(x * 5 + z * 3) * Math.sin(z * 6); y -= .12 * Math.exp(-((x - 1.55) ** 2 + (z - .35) ** 2) * 5); { const rx = 3.06, rz = 1.56, ax = Math.abs(x) - rx, az = Math.abs(z) - rz; if (ax > 0 && az > 0) { const l = Math.hypot(ax, az); if (l > .42) { p.setX(i, Math.sign(x) * (rx + ax / l * .42)); p.setZ(i, Math.sign(z) * (rz + az / l * .42)); y = 0 } } if (Math.abs(x) > 3.48 || Math.abs(z) > 1.98) y = 0 } p.setY(i, y); k.copy(cF).lerp(cB, Math.min(1, Math.max(0, (y - .08) * 3.2))); c.set([k.r, k.g, k.b], i * 3) } f.setAttribute('color', new THREE.BufferAttribute(c, 3)); f.deleteAttribute('uv'); f.computeVertexNormals(); const m = new THREE.Mesh(f, this.wet(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .2, emissive: '#045fa8', emissiveIntensity: .25 }))); m.receiveShadow = true; g.add(m) }
    // the big cluster from the photo
    [[1.0, 0, -1.0, .3, 2.55, .06, -.06], [.42, 0, -1.05, .34, 2.1, -.62, -.05], [.62, .1, -.72, .17, 1.35, -.3, .1], [.9, .1, -.62, .12, 1.0, -.1, .2], [1.2, .1, -.6, .2, 1.3, .12, .2], [1.5, .1, -.85, .2, 1.85, .42, 0], [1.6, .1, -.6, .17, 1.3, .55, .2], [1.75, .05, -.95, .15, 1.25, .78, -.1], [.75, .1, -1.25, .14, 1.9, -.2, -.1], [1.25, .05, -.35, .12, .62, .3, .55], [.1, .05, -.75, .14, .95, -.75, .25], [1.35, .05, -1.3, .16, 1.7, .25, -.15]].forEach((a, i) => crystal(...a, i));
    rock(1.0, .05, -.75, .75, .38, .5, { pale: .25 });
    rock(.15, .46, .62, .74, .74, .68, { det: 1, flat: 1, rough: .1, pale: .2, ry: .4, seed: 7 }); // big faceted boulder
    rock(-.95, .42, -.35, 1.0, .86, .72, { pale: .5, seed: 3 });
    rock(-.72, .1, .95, .34, .4, .32, { det: 2, flat: 1, rough: .08, pale: .6, ry: .7 }); rock(-.42, .08, 1.32, .25, .27, .24, { det: 2, flat: 1, rough: .08, pale: .55 });
    rock(-1.05, .02, 1.42, .78, .42, .4, { pale: .72, seed: 21, ry: .12 }); rock(1.02, .08, 1.18, .62, .4, .4, { ridge: 1, pale: .68, seed: 11, ry: -.15 });
    rock(2.0, .06, 1.0, .68, .17, .26, { pale: .6, seed: 14, ry: -.2 }); rock(2.65, .1, -.2, .62, .55, .58, { pale: .62, seed: 31 }); rock(2.6, .02, 1.45, .45, .13, .24, { pale: .45, seed: 33 }); rock(1.95, .12, .05, .16, .16, .16, { pale: .55 }); rock(1.72, .16, -.15, .12, .14, .12, { pale: .6 });
    { const t = new THREE.TorusGeometry(.21, .085, 12, 28); t.rotateX(Math.PI / 2 - .25); t.translate(1.55, .24, .35); mk(t, false, 0, .4, .5) } // little well
    // left end, outside the photo: an educated guess
    [[-2.75, 0, -1.1, .26, 1.9, -.12, -.05], [-2.4, 0, -1.15, .18, 1.35, .3, 0], [-3.0, 0, -.85, .17, 1.15, -.3, .2], [-2.55, 0, -.78, .14, .85, .1, .4], [-2.1, 0, -1.2, .12, .8, .6, .1]].forEach((a, i) => crystal(...a, i * 2));
    rock(-2.65, .08, .55, .6, .46, .5, { pale: .55, seed: 44 }); rock(-2.15, .04, 1.4, .36, .24, .28, { pale: .6, det: 2, flat: 1, rough: .08 }); rock(-3.05, .02, 1.5, .24, .2, .25, { pale: .6 }); rock(-1.95, .04, -.15, .26, .22, .24, { det: 2, flat: 1, rough: .08, pale: .45 });
  }
  buildBox() {
    const s = this.scene, rr = (w, d, r) => { const p = new THREE.Shape(), x = w / 2, y = d / 2; p.moveTo(-x + r, -y); p.lineTo(x - r, -y); p.absarc(x - r, -y + r, r, -Math.PI / 2, 0); p.lineTo(x, y - r); p.absarc(x - r, y - r, r, 0, Math.PI / 2); p.lineTo(-x + r, y); p.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); p.lineTo(-x, -y + r); p.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return p };
    const ring = (w, d, r, t, h) => { const a = rr(w, d, r); a.holes.push(new THREE.Path(rr(w - 2 * t, d - 2 * t, Math.max(.02, r - t)).getPoints(10).reverse())); const g = new THREE.ExtrudeGeometry(a, { depth: h, bevelEnabled: false, curveSegments: 10 }); g.rotateX(-Math.PI / 2); return g };
    const glass = o => new THREE.MeshPhysicalMaterial({ color: '#e9fbff', roughness: .04, metalness: 0, transparent: true, opacity: .07, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.4, ...o }), add = (g, m, y = 0) => { const q = new THREE.Mesh(g, m); q.position.y = y; s.add(q); return q };
    add(ring(7.16, 4.16, .42, .07, 2.95), glass(), -.06); const base = new THREE.ExtrudeGeometry(rr(7.16, 4.16, .42), { depth: .1, bevelEnabled: false, curveSegments: 10 }); base.rotateX(-Math.PI / 2); add(base, glass({ opacity: .35, color: '#7fd6f0' }), -.12); { const gel = new THREE.ExtrudeGeometry(rr(6.98, 3.98, .36), { depth: .05, bevelEnabled: false, curveSegments: 10 }); gel.rotateX(-Math.PI / 2); add(gel, new THREE.MeshStandardMaterial({ color: '#0277c4', roughness: .25, emissive: '#0460ac', emissiveIntensity: .35 }), -.01) }
    this.lid = new THREE.Group(); s.add(this.lid); const white = new THREE.MeshStandardMaterial({ color: '#fbfbf8', roughness: .35, transparent: true, opacity: 1 }); const band = new THREE.Mesh(ring(7.34, 4.34, .5, .1, .5), white); band.position.y = 2.6; const rimG = new THREE.Mesh(ring(7.36, 4.36, .5, .16, .22), glass({ opacity: .3 })); rimG.position.y = 3.1; const top = new THREE.ExtrudeGeometry(rr(7.1, 4.1, .42), { depth: .05, bevelEnabled: false, curveSegments: 10 }); top.rotateX(-Math.PI / 2); const tp = new THREE.Mesh(top, glass({ opacity: .07 })); tp.position.y = 3.06; this.lid.add(band, rimG, tp);
    for (const sx of [1, -1]) { const g = new THREE.CylinderGeometry(.34, .34, .16, 28); g.rotateZ(Math.PI / 2); const m = new THREE.MeshStandardMaterial({ color: '#dfe9ea', roughness: .5, transparent: true, opacity: .86 }); const a = new THREE.Mesh(g, m); a.position.set(sx * 3.42, 1.25, .1); const t = new THREE.CylinderGeometry(.15, .15, .75, 20, 1, true); t.rotateZ(Math.PI / 2); const b = new THREE.Mesh(t, glass({ opacity: .28 })); b.position.set(sx * 3.9, 1.25, .1); const c = new THREE.Mesh(new THREE.SphereGeometry(.14, 14, 10), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 1 })); c.position.set(sx * 4.2, 1.25, .1); c.scale.set(1.4, 1, 1); s.add(a, b, c) }
    const R = rng(9), n = 240, dr = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .02, transparent: true, opacity: .38, depthWrite: false, envMapIntensity: 2 }), n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(); for (let i = 0; i < n; i++) { const k = .008 + .022 * R() ** 3, y = .15 + R() ** 2 * 1.9; M.compose(V((R() - .5) * 6.4, y, 2.0), Q, V(k, k * 1.2, k * .5)); dr.setMatrixAt(i, M) } s.add(dr);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(13, 10), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;void main(){vec2 q=max(abs(v*vec2(6.5,5.))-vec2(3.3,1.9),0.);gl_FragColor=vec4(0.,.1,.16,.42*exp(-length(q)*1.5));}' })); sh.rotation.x = -Math.PI / 2; sh.position.y = -.14; s.add(sh);
  }
  readHeights() { // photograph the rocks from straight above, storing height as colour
    const t = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), c = new THREE.OrthographicCamera(-3.5, 3.5, 2, -2, .1, 20); c.position.set(0, 10, 0); c.up.set(0, 0, -1); c.lookAt(0, 0, 0);
    const old = this.scene.overrideMaterial, g = new THREE.Scene(), gr = this.ground; g.add(gr); g.overrideMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float y;void main(){vec4 w=modelMatrix*vec4(position,1.);y=w.y;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: 'varying float y;void main(){float v=clamp(y/4.,0.,.9999)*255.;gl_FragColor=vec4(floor(v)/255.,fract(v),0.,1.);}' });
    const r = this.r; r.setRenderTarget(t); r.setClearColor(0, 1); r.clear(); r.render(g, c); const b = new Uint8Array(N * 4); r.readRenderTargetPixels(t, 0, 0, W, H, b); r.setRenderTarget(null); r.setClearColor(0, 0); this.scene.add(gr); t.dispose();
    const h = new Float32Array(N); for (let y = 0; y < H; y++)for (let x = 0; x < W; x++) { const i = ((H - 1 - y) * W + x) * 4; h[y * W + x] = (b[i] + b[i + 1] / 255) / 255 * 4 } return h
  }
  at(gx, gy) { const c = this.mold.idx(gx, gy); return V(gx / 40 - 3.5, this.heights[c], gy / 40 - 2) }
  normalAt(gx, gy) { const h = this.heights, m = this.mold, e = 3; return V(h[m.idx(gx - e, gy)] - h[m.idx(gx + e, gy)], e * 2 / 40, h[m.idx(gx, gy - e)] - h[m.idx(gx, gy + e)]).normalize() }
  flake(col = '#e9cf98', s = 1) { if (!this.fg) { const g = new THREE.SphereGeometry(1, 20, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const cr = Math.exp(-((z / .16) ** 2)); p.setXYZ(i, x * .17, y * .04 - (y > 0 ? cr * .02 : 0) + .02 * Math.sin(x * 4), z * .115 * (1 + .08 * Math.sin(x * 7))) } g.computeVertexNormals(); this.fg = g } const m = new THREE.Mesh(this.fg, new THREE.MeshStandardMaterial({ color: col, roughness: .85 })); m.scale.setScalar(s); m.castShadow = true; return m }
  put(o, gx, gy, lift = .04) { o.position.copy(this.at(gx, gy)); const n = this.normalAt(gx, gy); n.lerp(V(0, 1, 0), .35).normalize(); o.position.addScaledVector(n, lift); o.quaternion.setFromUnitVectors(V(0, 1, 0), n); o.rotateY(gx * 1.7 + gy) }
  buildCapsule() { const g = this.capsule = new THREE.Group(), a = this.flake('#efe0a8', 1.25), b = this.flake('#e6d79b', 1.25), c = new THREE.Mesh(new THREE.SphereGeometry(.085, 14, 10), new THREE.MeshStandardMaterial({ color: '#f08a1c', roughness: .5 })); a.position.y = .1; a.rotation.z = .3; b.position.y = -.01; c.position.set(-.1, .04, .02); c.scale.set(1.1, .6, 1); g.add(a, b, c); this.put(g, ...this.capsuleAt, .06); this.scene.add(g) }
  syncItems() { // oats and sunbeams follow the model
    const it = this.items, m = this.mold; while (it.children.length > m.foods.length + m.lights.length) it.remove(it.children[it.children.length - 1]); it.clear();
    m.foods.forEach(f => { const o = f.mesh ||= this.flake(); this.put(o, f.x, f.y); it.add(o) }); this.u.uL.value.forEach((v, i) => { const l = m.lights[i]; v.set(l ? l.x / 40 - 3.5 : 0, l ? l.y / 40 - 2 : 0, l ? l.r / 40 : 0) });
    m.lights.forEach(l => { const q = l.mesh ||= (() => { const g = new THREE.CylinderGeometry(l.r / 40 * .5, l.r / 40, 2.8, 32, 1, true), z = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#fff0b8', transparent: true, opacity: .13, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); return z })(); q.position.set(l.x / 40 - 3.5, 1.5, l.y / 40 - 2); it.add(q) })
  }
  tint() { for (const f of this.mold.foods) if (f.mesh && f.eaten != null) { const k = Math.min(1, (this.mold.t - f.eaten) / 10); f.mesh.material.color.set('#e9cf98').lerp(new THREE.Color('#f7c61c'), k * .85) } }
  upload(tex) { const a = this.u.tM.value; if (tex) a.image.data.set(tex); else this.mold.paint(); a.needsUpdate = true; this.u.tP.value.needsUpdate = true }
  pick(ev) { const b = this.el.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2((ev.clientX - b.left) / b.width * 2 - 1, -((ev.clientY - b.top) / b.height) * 2 + 1), this.cam); const h = this.ray.intersectObjects(this.ground.children, false)[0]; if (!h) return null; const x = (h.point.x + 3.5) * 40, y = (h.point.z + 2) * 40; return x < 3 || y < 3 || x > W - 4 || y > H - 4 ? null : [x, y] }
  mount(box) { if (this.box !== box) { this.box = box; box.prepend(this.el); this.ro?.disconnect(); this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(box) } this.fit() }
  fit() { const w = this.box.clientWidth, h = this.box.clientHeight; if (!w || !h) return; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.viewName) this.view(this.viewName, true) }
  view(n, now) { // always frame the whole box, whatever the screen shape
    this.viewName = n; const a = this.cam.aspect, k = Math.max(1, 1.62 / a) ** .92, P = { front: [2.6, 4.1, 8.4], top: [0, 10.4, .02], end: [7.6, 2.6, 4.2], tiny: [2.7, .95, 3.0], hero: [3.2, 4.3, 9.0] }[n]; const tg = n === 'tiny' ? V(1.4, .5, -.4) : V(0, n === 'top' ? 0 : n === 'hero' ? 1.85 : .9, 0); this.goal = { p: V(...P).sub(tg).multiplyScalar(n === 'tiny' ? 1 : k).add(tg), t: tg }; if (now) { this.cam.position.copy(this.goal.p); this.ctl.target.copy(this.goal.t); this.goal = null; this.ctl.update() } this.ctl.maxDistance = 18 * k; this.lid.visible = n !== 'top'
  }
  frame(dt, beat = true) {
    if (this.goal) { const k = 1 - Math.exp(-dt * 5); this.cam.position.lerp(this.goal.p, k); this.ctl.target.lerp(this.goal.t, k); if (this.cam.position.distanceTo(this.goal.p) < .06) { this.cam.position.copy(this.goal.p); this.ctl.target.copy(this.goal.t); this.goal = null } }
    if (beat) this.u.uT.value += dt * 2.1; if (this.u.uPing.value >= 0) { this.u.uPing.value += dt * 95; if (this.u.uPing.value > 560) this.u.uPing.value = -1 } this.ctl.update(); this.r.render(this.scene, this.cam)
  }
  shot(w, h, name = 'top', grid = false) { // still picture, used for maps and saved predictions
    const r = this.r, c = name === 'top' ? new THREE.OrthographicCamera(-3.5, 3.5, 2, -2, .1, 30) : new THREE.PerspectiveCamera(34, w / h, .1, 60); if (name === 'top') { c.position.set(0, 12, 0); c.up.set(0, 0, -1); c.lookAt(0, 0, 0) } else { c.position.set(2.8, 4.6, 7.4); c.lookAt(0, .7, 0) }
    const v = this.lid.visible, pr = r.getPixelRatio(), sz = r.getSize(new THREE.Vector2()); this.lid.visible = false; this.u.uGrid.value = grid ? 1 : 0; r.setPixelRatio(1); r.setSize(w, h, false); r.setClearColor('#7fd3e2', 1); r.render(this.scene, c); const k = document.createElement('canvas'); k.width = w; k.height = h; k.getContext('2d').drawImage(this.el, 0, 0); this.lid.visible = v; this.u.uGrid.value = 0; r.setClearColor(0, 0); r.setPixelRatio(pr); r.setSize(sz.x, sz.y, false); return k
  }
}
