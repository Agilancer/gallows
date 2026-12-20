// 3D rules diagrams laid over the board: the spray fan, tape measure, reach rings, throw bands.
import * as THREE from '../../lib/vendor.js';
import { V, ease } from './stage.js';

const texts = new Map();
const deg = (a) => `${a > 0 ? '+' : a < 0 ? '−' : ''}${Math.abs(a)}°`;
export function label(text, { color = '#fff4d8', bg = 'rgba(20,32,35,.88)', size = 1.5, edge = '#c49245' } = {}) {
  const key = text + color + bg + edge; let t = texts.get(key);
  if (!t) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = '54px Anton, Impact, sans-serif'; const w = Math.ceil(g.measureText(text).width) + 40; c.width = w; c.height = 84; g.font = '54px Anton, Impact, sans-serif';
    if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(3, 3, w - 6, 78, 16); g.fill(); g.strokeStyle = edge; g.lineWidth = 4; g.stroke(); } g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, 44);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; t = { tx, r: w / 84 }; texts.set(key, t);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t.tx, transparent: true, depthTest: false, depthWrite: false })); s.scale.set(size * t.r, size, 1); s.renderOrder = 30; return s;
}
const flat = (geo, color, opacity, order = 4) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = order; return m; };

export class Diagrams {
  constructor(stage) { this.s = stage; this.sets = {}; }
  group(name) { this.clear(name); const g = new THREE.Group(); this.sets[name] = g; this.s.scene.add(g); return g; }
  clear(name) { for (const n of name ? [name] : Object.keys(this.sets)) { const g = this.sets[n]; if (!g) continue; this.s.scene.remove(g); g.traverse((o) => { if (o.geometry && !o.isSprite) o.geometry.dispose(); o.material?.dispose?.(); }); delete this.sets[n]; } }

  /** The clear plastic spray fan from R37, standing on home plate. */
  fan(aim, r = 11.5) {
    const g = this.group('fan'), y = 0.35;
    const glass = new THREE.Mesh(new THREE.ExtrudeGeometry(sector(1.6, r, -45, 45), { depth: 0.14, bevelEnabled: false, curveSegments: 48 }), new THREE.MeshBasicMaterial({ color: '#ffe9b8', transparent: true, opacity: 0.07, depthWrite: false })); glass.rotation.x = -Math.PI / 2; glass.position.y = y - 0.14; glass.renderOrder = 4; g.add(glass);
    const brass = new THREE.MeshStandardMaterial({ color: '#d9a544', metalness: 0.85, roughness: 0.28, emissive: '#553400', emissiveIntensity: 0.5 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.15, 10, 60, Math.PI / 2), brass); rim.rotation.set(-Math.PI / 2, 0, Math.PI / 4); rim.position.y = y; g.add(rim);
    for (let a = -45; a <= 45; a += 5) {
      const big = a % 15 === 0, len = big ? 1.3 : 0.7, q = a * Math.PI / 180, m = new THREE.Mesh(new THREE.BoxGeometry(big ? 0.12 : 0.07, 0.1, len), brass); m.position.copy(V(Math.sin(q) * (r - len / 2), Math.cos(q) * (r - len / 2), y)); m.rotation.y = -q; g.add(m);
      if (big) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.1, 10), brass), knob = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), brass); post.position.copy(V(Math.sin(q) * r, Math.cos(q) * r, y + 0.55)); knob.position.copy(V(Math.sin(q) * r, Math.cos(q) * r, y + 1.15)); post.castShadow = knob.castShadow = true; g.add(post, knob);
        const t = label(deg(a), { size: 0.8, color: Math.abs(a) === 45 ? '#ff9c86' : '#fff4d8' }); t.position.copy(V(Math.sin(q) * (r + 1.1), Math.cos(q) * (r + 1.1), y + 1.75)); t.userData.tick = a; g.add(t); }
    }
    for (const a of [-45, 45]) { const q = a * Math.PI / 180, m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, r), new THREE.MeshBasicMaterial({ color: '#e2573f' })); m.position.copy(V(Math.sin(q) * r / 2, Math.cos(q) * r / 2, y)); m.rotation.y = -q; g.add(m); }
    // drift wedge: all six outcomes from the called aim
    this.wedge = flat(new THREE.ShapeGeometry(sector(1.6, r, -15, 15), 32), '#ffd257', 0.24, 5); this.wedge.position.y = y + 0.05; g.add(this.wedge);
    const ar = this.arrow = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: '#e9a81f', emissive: '#a85f00', emissiveIntensity: 0.55, metalness: 0.2, roughness: 0.45 });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, r + 1), mat); shaft.position.z = -(r + 1) / 2; const tip = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.7, 4), mat); tip.rotation.set(-Math.PI / 2, Math.PI / 4, 0, 'XYZ'); tip.position.z = -(r + 1.7); ar.add(shaft, tip); ar.position.y = y + 0.25; ar.traverse((o) => { o.castShadow = true; }); g.add(ar);
    this.r = r; this.aimAt(aim); return g;
  }
  aimAt(a) { if (!this.arrow) return; this.ang = a; this.arrow.rotation.y = -a * Math.PI / 180; this.wedge.rotation.z = -a * Math.PI / 180; if (this.aimTag) this.sets.fan?.remove(this.aimTag); this.aimTag = label(`Aim ${deg(a)}`, { size: 1.15, color: '#ffe28a' }); const q = a * Math.PI / 180; this.aimTag.position.copy(V(Math.sin(q) * (this.r + 2.3), Math.cos(q) * (this.r + 2.3), 1.2)); this.sets.fan?.add(this.aimTag); for (const t of this.sets.fan?.children || []) if (t.userData.tick !== undefined) t.visible = Math.abs(t.userData.tick - a) > 9; }
  async swing(steps, fair) {
    if (!this.sets.fan) this.fan(steps[0].v); const g = this.sets.fan; this.wedge.visible = false; if (this.aimTag) this.aimTag.visible = false; let cur = steps[0].at;
    for (let i = 1; i < steps.length; i++) {
      const s = steps[i], a = cur, q = s.at * Math.PI / 180, lo = Math.min(a, s.at), hi = Math.max(a, s.at), w = flat(new THREE.ShapeGeometry(sector(3 + i * 1.6, 4.3 + i * 1.6, lo, hi), 16), s.v < 0 ? '#e2573f' : '#55b874', 0.85, 6); w.position.y = 0.5 + i * 0.03; g.add(w);
      const t = label(`${s.n} ${deg(s.v)}`, { size: 1.15, color: s.v < 0 ? '#ffb3a3' : '#b8f0c9' }); t.position.copy(V(Math.sin(q) * (3.6 + i * 1.6) + Math.sign(s.v) * 2.6, Math.cos(q) * (3.6 + i * 1.6), 1.5)); g.add(t);
      await this.s.tween(0.5, (k) => { this.arrow.rotation.y = -(a + (s.at - a) * k) * Math.PI / 180; }, ease.back); cur = s.at; await this.s.wait(0.28);
    }
    const q = Math.max(-58, Math.min(58, cur)) * Math.PI / 180, t = label(`${deg(cur)} ${fair ? 'FAIR' : 'FOUL'}`, { size: 1.6, color: fair ? '#d4ffd9' : '#ffd0c4', edge: fair ? '#55b874' : '#e2573f' }); t.position.copy(V(Math.sin(q) * (this.r + 3.4), Math.cos(q) * (this.r + 3.4), 1.8)); g.add(t); await this.s.wait(0.6);
  }
  /** Yellow tape measure pulled from home along the ray. */
  async tape(angle, len, text) {
    const g = this.group('tape'), q = angle * Math.PI / 180, c = document.createElement('canvas'); c.width = 1024; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#e9b92f'; x.fillRect(0, 0, 1024, 64); x.fillStyle = '#1d1408';
    for (let i = 0; i < 24; i++) { const h = i % 4 === 0 ? 40 : i % 2 ? 16 : 26; x.fillRect(i * 1024 / 24, 0, i % 4 === 0 ? 5 : 3, h); } const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = THREE.RepeatWrapping; tx.repeat.set(len / 6, 1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.75), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 })); m.renderOrder = 4; const piv = new THREE.Group(); m.rotation.x = -Math.PI / 2; m.position.set(len / 2, 0.09, 0); const sc = new THREE.Group(); sc.add(m); piv.add(sc); piv.rotation.y = Math.PI / 2 - q; g.add(piv);
    const tag = label(text, { size: 1.7, color: '#ffe28a' }); g.add(tag);
    await this.s.tween(0.45, (k) => { sc.scale.x = Math.max(0.001, k); tag.position.copy(V(Math.sin(q) * len * k + 1.6, Math.cos(q) * len * k, 1.6)); }, ease.out);
    // once read, the tag slides back down the tape so it never hides the fielder under the ball
    return () => { const s0 = tag.scale.clone(), a = tag.position.clone(), b = V(Math.sin(q) * len * 0.5 + 1.2, Math.cos(q) * len * 0.5, 0.9); return this.s.tween(0.3, (k) => { tag.scale.copy(s0).multiplyScalar(1 - 0.45 * k); tag.position.lerpVectors(a, b, k); }); };
  }
  mark(pt, color = '#ffcf4a') { const g = this.group('mark'); const r = flat(new THREE.RingGeometry(0.75, 1, 40), color, 0.95, 5); r.position.copy(V(pt.x, pt.y, 0.08)); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6, 6, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false })); b.position.copy(V(pt.x, pt.y, 3)); g.add(r, b); return g; }
  circle(g, pt, r, color, op = 0.18) { const f = flat(new THREE.CircleGeometry(r, 56), color, op, 4), e = flat(new THREE.RingGeometry(Math.max(0.01, r - 0.11), r, 64), color, 0.95, 4); f.position.copy(V(pt.x, pt.y, 0.06)); e.position.copy(V(pt.x, pt.y, 0.07)); g.add(f, e); }
  line(g, a, b, color, w = 0.22, dashed = false) { const d = Math.hypot(b.x - a.x, b.y - a.y); if (d < 0.1) return; const n = dashed ? Math.max(1, Math.round(d / 1.1)) : 1; for (let i = 0; i < n; i++) { const L = d / n * (dashed ? 0.6 : 1), t = (i + 0.5) / n, m = flat(new THREE.PlaneGeometry(L, w), color, 0.95, 5); m.position.copy(V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 0.1)); m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x); g.add(m); } }
  /** R14 throw bands centred on the holder. */
  bands(g, pt) { for (const [r, c, n] of [[4, '#6fd08c', 'Auto'], [14, '#ffe28a', 'A10'], [24, '#ffae5c', 'A12'], [32, '#f0705a', 'A14']]) { const e = flat(new THREE.RingGeometry(r - 0.09, r, 90), c, 0.6, 4); e.position.copy(V(pt.x, pt.y, 0.06)); g.add(e); const s = pt.y > 12 ? -1 : 1, t = label(n, { size: 0.95, color: c }); t.position.copy(V(pt.x, pt.y + s * r * 0.985, 0.6)); if (pt.y + s * r < 31 && pt.y + s * r > -3) g.add(t); } }
}
function sector(r0, r1, a0, a1) { const s = new THREE.Shape(), A = (a) => Math.PI / 2 - a * Math.PI / 180; if (a1 - a0 < 0.01) a1 = a0 + 0.01; s.absarc(0, 0, r1, A(a1), A(a0), false); s.absarc(0, 0, r0, A(a0), A(a1), true); s.closePath(); return s; }
