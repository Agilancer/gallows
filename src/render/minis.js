// Painted miniatures: camera-facing sprites on a round base, with squash, sway and hops.
import * as THREE from '../../lib/vendor.js';
import { V, ease, radial } from './stage.js';

export const BASE = 2.05; // inches across the base
let manifest = null; const cache = new Map(); const loader = new THREE.TextureLoader();
export async function loadManifest() { manifest ||= await (await fetch('assets/players/manifest.json')).json(); return manifest; }
export function spriteUrl(sprite, pose) { return `assets/players/${sprite}-${pose}.webp`; }
async function tex(key) {
  if (!cache.has(key)) cache.set(key, loader.loadAsync(`assets/players/${key}.webp`).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }));
  return cache.get(key);
}
export async function preloadTeam(t) { const s = new Set(t.players.map((p) => p.sprite)); s.add(`${t.club.key}/H`); await Promise.all([...s].flatMap((k) => ['fielding', 'batting', 'running'].map((p) => tex(`${k}-${p}`)))); }

const VS = `varying vec2 vUv; uniform float bend,sq,wob,time,flip,ph; uniform vec2 size,anchor;
void main(){ vUv=vec2(flip>0.?uv.x:1.-uv.x,uv.y); float ax=flip>0.?anchor.x:1.-anchor.x; vec2 p=vec2((uv.x-ax)*size.x,(uv.y-anchor.y)*size.y);
 float h=max(0.,p.y-.45)/3.2; p.x*=1.+(1.-sq)*.55*min(1.,h*3.); p.y=p.y<.45?p.y:.45+(p.y-.45)*sq; p.x+=bend*h*h*1.6+wob*sin(time*9.+h*3.+ph)*h*.5;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,0.,1.); }`;
const FS = `varying vec2 vUv; uniform sampler2D map; uniform vec3 tint; uniform float flash,grey,op,glow,vis; uniform vec3 gc;
void main(){ vec4 c=texture2D(map,vUv); if(c.a<.3) discard; float l=dot(c.rgb,vec3(.3,.59,.11)); c.rgb=mix(c.rgb,vec3(l)*.75,grey); c.rgb=c.rgb*1.06+gc*glow*(.25+l); c.rgb=mix(c.rgb,tint,flash); gl_FragColor=vec4(c.rgb,c.a*op*vis); }`;
const geo = new THREE.PlaneGeometry(1, 1, 6, 14); let shadowTex; const ringGeo = new THREE.RingGeometry(0.98, 1.2, 40);

export class Mini {
  constructor(stage, player, color) {
    this.stage = stage; this.p = player; this.pose = null; this.x = 0; this.y = 0; this.h = 0; this.roll = 0; this.scale = 1; this.face = 1; this.squash = 1; this.bend = 0; this.lean = 0;
    this.mode = 'idle'; this.ph = Math.random() * 10; this.rate = 0.8 + Math.random() * 0.5; this.excite = 0; this.down = false; this.wander = null;
    shadowTex ||= radial([[0, 'rgba(0,0,0,.75)'], [0.55, 'rgba(0,0,0,.5)'], [1, 'rgba(0,0,0,0)']]);
    this.mat = new THREE.ShaderMaterial({ uniforms: { map: { value: null }, size: { value: new THREE.Vector2(1, 1) }, anchor: { value: new THREE.Vector2(0.5, 0) }, bend: { value: 0 }, sq: { value: 1 }, wob: { value: 0 }, time: { value: 0 }, flip: { value: 1 }, ph: { value: this.ph }, tint: { value: new THREE.Color('#fff') }, flash: { value: 0 }, grey: { value: 0 }, op: { value: 1 }, glow: { value: 0 }, vis: { value: 1 }, gc: { value: new THREE.Color('#ffd77a') } }, vertexShader: VS, fragmentShader: FS, transparent: true });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.userData.mini = this;
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3.3), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); this.shadow.rotation.x = -Math.PI / 2; this.shadow.renderOrder = 2;
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.renderOrder = 3;
    stage.scene.add(this.mesh, this.shadow, this.ring);
    this.up = (raw, t) => this.update(raw, t); stage.updaters.add(this.up);
  }
  dispose() { this.stage.updaters.delete(this.up); this.stage.scene.remove(this.mesh, this.shadow, this.ring); this.mat.dispose(); this.shadow.geometry.dispose(); this.shadow.material.dispose(); this.ring.material.dispose(); this.gone = true; }
  async setPose(pose) {
    if (this.pose === pose) return; this.pose = pose; const key = `${this.p.sprite}-${pose}`, t = await tex(key); if (this.pose !== pose) return;
    const m = manifest.sprites[`${this.p.sprite}-${pose}`], k = BASE / manifest.baseW, u = this.mat.uniforms; u.map.value = t; u.size.value.set(m.w * k, m.h * k); u.anchor.value.set(m.ax / m.w, 1 - (m.ay - manifest.baseW * 0.16) / m.h); this.tall = m.h * k;
  }
  set(x, y) { this.x = x; this.y = y; return this; }
  get world() { return V(this.x, this.y, this.h); }
  head(k = 0.9) { return V(this.x, this.y, this.h + (this.tall || 3) * k * this.scale); }
  update(raw, t) {
    const cam = this.stage.camera, u = this.mat.uniforms, b = t * this.rate * 4.4 + this.ph; let y = this.h, sq = this.squash, bend = this.bend;
    this.excite = Math.max(0, this.excite - raw * 0.45);
    if (!this.down && this.mode !== 'still') {
      const e = this.excite; sq *= 1 + Math.sin(b) * 0.022; bend += Math.sin(b * 0.5) * 0.06;
      if (e > 0.02) { const q = Math.abs(Math.sin(t * 8.5 * this.rate + this.ph)); y += q * 0.85 * Math.min(1, e); sq *= 0.93 + q * 0.12; }
      if (this.mode === 'bat') { bend += Math.sin(t * 5 + this.ph) * 0.17; sq *= 1 + Math.sin(t * 10) * 0.012; }
      if (this.mode === 'ready') { const q = Math.max(0, Math.sin(b * 0.9)); y += q * 0.09; sq *= 0.985 + q * 0.03; }
    }
    if (this.wander) this.doWander(raw, t);
    u.time.value = t; u.sq.value = sq; u.bend.value = bend + this.lean; u.flip.value = this.face; u.flash.value *= 0.88; u.grey.value += ((this.down ? 0.45 : 0) - u.grey.value) * 0.1;
    const q = cam.quaternion, upY = new THREE.Vector3(0, 1, 0).applyQuaternion(q).y, dir = cam.position.clone().sub(V(this.x, this.y, y)).normalize(), push = Math.min(2.4, 0.36 * upY / Math.max(0.12, dir.y) + 0.12);
    this.mesh.position.copy(V(this.x, this.y, y)).addScaledVector(dir, push); this.mesh.quaternion.copy(q);
    if (this.roll) { this.mesh.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), this.roll)); this.mesh.position.y += Math.abs(Math.sin(this.roll)) * 0.7 * this.scale; }
    this.mesh.scale.setScalar(this.scale);
    // step aside for the camera: anyone standing between the lens and the action fades out
    const near = cam.position.distanceTo(this.mesh.position) < cam.position.distanceTo(this.stage.shot.look) * (this.stage.nearClear || 0.5); u.vis.value += ((near ? 0 : 1) - u.vis.value) * 0.14; const op = u.op.value * u.vis.value;
    const lift = Math.max(0.25, 1 - y * 0.16); this.shadow.position.set(this.x + 0.25, 0.035, -this.y - 0.12); this.shadow.scale.setScalar(this.scale * lift); this.shadow.material.opacity = lift * op;
    this.ring.position.set(this.x, 0.045, -this.y); this.ring.scale.setScalar(this.scale * (this.hot ? 1.08 + Math.sin(t * 7) * 0.07 : 1)); this.ring.material.opacity = (this.hideRing ? 0 : 0.95) * op;
    u.glow.value += ((this.hot ? 0.26 + Math.sin(t * 7) * 0.12 : 0) - u.glow.value) * 0.2;
  }
  doWander(raw, t) {
    const w = this.wander; if (w.hop) { w.k += raw / w.dur; const k = Math.min(1, w.k), hops = w.n; this.x = w.ax + (w.bx - w.ax) * k; this.y = w.ay + (w.by - w.ay) * k; const q = Math.abs(Math.sin(k * Math.PI * hops)); this.h = q * 0.5; this.lean = Math.sin(k * Math.PI * hops * 2) * 0.12; if (k >= 1) { w.hop = false; this.h = 0; this.lean = 0; w.next = t + 1 + Math.random() * 5; } return; }
    if (!w.next) w.next = t + Math.random() * 4; if (t < w.next) return;
    const a = Math.random() * 6.3, r = w.r * Math.random(), bx = w.x + Math.cos(a) * r, by = w.y + Math.sin(a) * r * 0.7; if (Math.abs(bx - this.x) > 0.2) this.face = bx > this.x ? 1 : -1;
    if (Math.random() < 0.3) { this.excite = 0.5; w.next = t + 2 + Math.random() * 4; return; }
    const d = Math.hypot(bx - this.x, by - this.y); Object.assign(w, { hop: true, k: 0, ax: this.x, ay: this.y, bx, by, n: Math.max(1, Math.round(d / 0.55)), dur: 0.2 + d * 0.42 });
  }
  /** Hop across the board like a figure walked by a player's hand. */
  async moveTo(x, y, { speed = 15, hop = 0.75, stride = 1.7, min = 0.28, onStep } = {}) {
    const ax = this.x, ay = this.y, d = Math.hypot(x - ax, y - ay); if (d < 0.04) return; this.wander = null;
    if (Math.abs(x - ax) > 0.3) this.face = x > ax ? 1 : -1; const n = Math.max(1, Math.round(d / stride)); let last = 0;
    await this.stage.tween(Math.max(min, d / speed), (k) => { this.x = ax + (x - ax) * k; this.y = ay + (y - ay) * k; const q = Math.abs(Math.sin(k * Math.PI * n)); this.h = q * hop; this.squash = 0.9 + q * 0.16; this.lean = this.face * 0.28 + Math.sin(k * Math.PI * n) * 0.08; const s = Math.floor(k * n); if (s !== last) { last = s; this.stage.dust(this.x, this.y, 3); onStep?.(); } }, (t) => (t < 0.12 ? t * t / 0.2112 : t > 0.88 ? 1 - (1 - t) ** 2 / 0.2112 : 0.0682 + (t - 0.12) * 1.1364));
    this.h = 0; this.lean = 0; this.x = x; this.y = y; await this.bounce(0.16, 0.86);
  }
  async bounce(d = 0.22, s = 0.8) { await this.stage.tween(d, (k) => { this.squash = 1 + (s - 1) * Math.sin(k * Math.PI); }, ease.lin); this.squash = 1; }
  async jump(h = 2, d = 0.5) { await this.stage.tween(d * 0.2, (k) => { this.squash = 1 - 0.22 * k; }); await this.stage.tween(d * 0.8, (k) => { this.h = Math.sin(k * Math.PI) * h; this.squash = 1.08; }, ease.lin); this.h = 0; await this.bounce(0.2, 0.78); }
  async lunge(dx, dy, r = 1, d = 0.16) { const ax = this.x, ay = this.y, l = Math.hypot(dx, dy) || 1; await this.stage.tween(d, (k) => { const q = Math.sin(k * Math.PI); this.x = ax + dx / l * r * q; this.y = ay + dy / l * r * q; this.lean = (dx >= 0 ? 1 : -1) * q * 0.7; this.h = q * 0.3; }, ease.lin); this.x = ax; this.y = ay; this.lean = 0; this.h = 0; }
  hit(c = '#fff', a = 0.5) { this.mat.uniforms.tint.value.set(c); this.mat.uniforms.flash.value = a; }
  async topple(dir = 1) { this.down = true; await this.stage.tween(0.55, (k, t) => { this.roll = -dir * 1.42 * k; this.h = Math.sin(t * Math.PI) * 1.5; }, ease.in); this.h = 0; this.stage.dust(this.x, this.y, 22); this.stage.shake(0.2); await this.stage.tween(0.2, (k) => { this.h = Math.sin(k * Math.PI) * 0.25; }, ease.lin); this.h = 0; }
  async rise() { const r = this.roll; this.down = false; await this.stage.tween(0.35, (k) => { this.roll = r * (1 - k); this.h = Math.sin(k * Math.PI) * 0.6; }); this.roll = 0; this.h = 0; }
  fade(to, d = 0.5) { const a = this.mat.uniforms.op.value; return this.stage.tween(d, (k) => { this.mat.uniforms.op.value = a + (to - a) * k; }); }
}
