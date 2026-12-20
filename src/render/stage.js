// The 3D table: renderer, camera rig, tween clock, stadium projection, dice, ball, particles.
// World units are rulebook inches. Field (x, y) maps to three.js (x, 0, -y).
import * as THREE from '../../lib/vendor.js';
import { RoomEnvironment, RoundedBoxGeometry, CANNON } from '../../lib/vendor.js';
import { loadPark } from './park3d.js';

export const V = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
export const ease = {
  lin: (t) => t, io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), out: (t) => 1 - (1 - t) ** 3, in: (t) => t * t * t,
  back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
};
const F = 1550, W = 1536, H = 1024;
const SHORT = matchMedia('(max-height: 520px) and (orientation: landscape)'); // a phone held sideways, same query as style.css

function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
  return x;
}
/** Recover the photo's camera from the four bags so the painting can be projected onto real geometry. */
function calibrate(f) {
  const g = [[0, 0], [8.49, 8.49], [0, 16.97], [-8.49, 8.49]], im = [f.home, f.first, f.second, f.third], A = [], b = [];
  g.forEach(([X, Y], i) => {
    const u = im[i][0] - W / 2, v = H / 2 - im[i][1];
    A.push([X, Y, 1, 0, 0, 0, -u * X, -u * Y]); b.push(u); A.push([0, 0, 0, X, Y, 1, -v * X, -v * Y]); b.push(v);
  });
  const h = solve(A, b);
  const a1 = new THREE.Vector3(h[0] / F, h[3] / F, h[6]), a2 = new THREE.Vector3(h[1] / F, h[4] / F, h[7]);
  const lam = (a1.length() + a2.length()) / 2;
  const a3 = new THREE.Vector3().crossVectors(a1, a2).multiplyScalar(1 / lam); if (a3.y < 0) a3.negate();
  const M = new THREE.Matrix3().set(h[0], h[1], a3.x * F, h[3], h[4], a3.y * F, h[6], h[7], a3.z); // field x, y, up
  const t = new THREE.Vector3(h[2], h[5], 1);
  const Hi = new THREE.Matrix3().set(h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1).invert();
  const unproject = (px, py) => { const p = new THREE.Vector3(px - W / 2, H / 2 - py, 1).applyMatrix3(Hi); return { x: p.x / p.z, y: p.y / p.z }; };
  const C = t.clone().negate().applyMatrix3(M.clone().invert());
  return { M, t, unproject, camera: { x: C.x, y: C.y, h: C.z } };
}

const canvasTex = (w, h, draw, srgb = true) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};
export const radial = (stops) => canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(([o, c]) => r.addColorStop(o, c)); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });

const STAD_V = `varying vec3 vP; varying vec3 vW; varying float vUp; uniform mat3 M; uniform vec3 T; attribute float up;
void main(){ vW=position; vUp=up; vec3 f=vec3(position.x,-position.z,position.y); vP=M*f+T; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const STAD_F = `varying vec3 vP; varying vec3 vW; varying float vUp; uniform sampler2D map; uniform float time,cheer,dim; uniform vec3 tint;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 uv=vec2(vP.x/vP.z/${W}.+.5, vP.y/vP.z/${H}.+.5);
  if(vUp>.02){ float n=ns(uv*vec2(64.,42.)); float a=(.0004+.0021*cheer)*smoothstep(.02,.1,vUp);
    uv.y+=a*sin(time*(6.+5.*cheer)+n*9.); uv.x+=a*.3*sin(time*4.+n*7.); }
  if(uv.x<.002||uv.x>.998||uv.y<.002||uv.y>.998) discard;
  vec4 c=texture2D(map,uv); if(c.a<.45) discard;
  if(vUp<=.02){ float d=ns(vW.xz*9.)*.5+ns(vW.xz*23.)*.35+ns(vW.xz*51.)*.25; c.rgb*=.80+.36*d; }
  c.rgb=mix(c.rgb,c.rgb*tint,.5)*dim; gl_FragColor=vec4(c.rgb,1.);
}`;

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#0d0907');
    this.camera = new THREE.PerspectiveCamera(36.5, 1, 0.5, 400);
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.45;
    const key = this.key = new THREE.DirectionalLight('#ffe2b8', 2.6); key.position.set(-28, 46, 18); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -32, right: 32, top: 40, bottom: -18, far: 130 }); key.shadow.radius = 5; key.shadow.bias = -0.0006;
    this.scene.add(key, key.target, new THREE.HemisphereLight('#bcd0ff', '#3a2414', 0.55)); key.target.position.set(0, 0, -14);
    this.time = 0; this.speed = 1; this.boost = 1; this.tweens = new Set(); this.updaters = new Set(); this.cheer = 0; this.dim = 1; this.dimTo = 1;
    this.shot = { pos: V(0, -30, 34), look: V(0, 13), fov: 36.5 }; this.from = null; this.shakeAmt = 0; this.orbit = { yaw: 0, pitch: 0, zoom: 1 }; this.follow = null;
    this.diceRoot = new THREE.Group(); this.scene.add(this.diceRoot); this.buildTable(); this.buildPost(); this.buildParticles(); this.buildBall();
    this.lift = { x: 0, y: 0, tx: 0, ty: 0 }; addEventListener('resize', () => { this.resize(); if (this.room) this.makeRoom(...this.room); }); this.resize();
    this.last = performance.now();
    const loop = () => { this.tick(); if (document.hidden) setTimeout(loop, 33); else requestAnimationFrame(loop); };
    document.addEventListener('visibilitychange', () => { this.last = performance.now(); });
    loop();
  }

  // ---- clock -----------------------------------------------------------
  tween(dur, fn, e = ease.io) { return new Promise((res) => { const t = { t: 0, dur: Math.max(0.001, dur), fn, e, res }; fn(0); this.tweens.add(t); }); }
  wait(s) { return this.tween(s, () => {}); }
  tick() {
    const now = performance.now(), raw = Math.min(0.06, (now - this.last) / 1000); this.last = now;
    if (this.paused) { this.render(); return; }
    const dt = raw * this.speed * this.boost; this.time += raw; this.dt = raw;
    for (const t of [...this.tweens]) { t.t += dt; const k = Math.min(1, t.t / t.dur); t.fn(t.e(k), k); if (k >= 1) { this.tweens.delete(t); t.res(); } }
    for (const u of this.updaters) u(raw, this.time, dt);
    this.cheer = Math.max(0.08, this.cheer - raw * 0.28); this.dim += (this.dimTo - this.dim) * Math.min(1, raw * 5);
    if (this.stad) { const u = this.stad.material.uniforms; u.time.value = this.time; u.cheer.value = Math.min(1, this.cheer); u.dim.value = this.dim; }
    this.updateParticles(raw); this.updateCamera(raw); this.park?.tick(this.camera, this.time, this.cheer, this.dim); this.render();
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false); this.camera.aspect = w / h;
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.rt?.setSize(s.x, s.y); if (this.post) this.post.uniforms.res.value.copy(s);
  }

  // ---- post: tilt-shift, vignette, grade ------------------------------------
  buildPost() {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.post = new THREE.ShaderMaterial({
      uniforms: { t: { value: this.rt.texture }, res: { value: new THREE.Vector2(1, 1) }, blur: { value: 1 }, focus: { value: 0.46 }, flash: { value: 0 }, red: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec2 res; uniform float blur,focus,flash,red;
      void main(){ float d=smoothstep(.2,.62,abs(v.y-focus))*blur; vec3 c=texture2D(t,v).rgb; float w=1.; float r=d*res.y*.0085;
        if(r>.4){ for(int i=1;i<22;i++){ float a=float(i)*2.39996, q=sqrt(float(i)/21.)*r; c+=texture2D(t,v+vec2(cos(a),sin(a))*q/res).rgb; w+=1.; } c/=w; }
        c=min(c,vec3(1.6)); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.1); c=c*(1.03+.06*c); vec2 p=v-.5; c*=1.-dot(p,p)*.75; c+=flash; c=mix(c,vec3(.35,.0,.0)*l*1.6,red*dot(p,p)*2.2);
        c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); gl_FragColor=vec4(c,1.); }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera(); this.blurTo = 1;
  }
  render() {
    const u = this.post.uniforms; u.blur.value += (this.blurTo - u.blur.value) * 0.08; u.flash.value *= 0.86; u.red.value *= 0.965;
    this.renderer.setRenderTarget(this.rt); this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null); this.renderer.render(this.qs, this.qc);
  }
  flash(a = 0.5) { this.post.uniforms.flash.value = a; }
  bleed(a = 1) { this.post.uniforms.red.value = a; }

  // ---- table and stadium -----------------------------------------------------
  buildTable() {
    const wood = canvasTex(1024, 1024, (g, w, h) => {
      for (let i = 0; i < 8; i++) {
        const l = 13 + Math.random() * 7; g.fillStyle = `hsl(24 45% ${l}%)`; g.fillRect(i * 128, 0, 128, h);
        for (let k = 0; k < 70; k++) { g.strokeStyle = `hsla(${18 + Math.random() * 12} 50% ${6 + Math.random() * 22}% / .28)`; g.lineWidth = 0.5 + Math.random() * 1.8; const x = i * 128 + Math.random() * 128, a = Math.random() * 8; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= h; y += 64) g.lineTo(x + Math.sin(y / 170 + k) * a, y); g.stroke(); }
        g.fillStyle = '#080402'; g.fillRect(i * 128, 0, 3, h);
      }
    });
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(4, 4);
    const table = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.55, envMapIntensity: 0.5 }));
    table.rotation.x = -Math.PI / 2; table.position.set(0, -1.6, -14); table.receiveShadow = true; this.scene.add(table);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(104, 92), new THREE.MeshBasicMaterial({ map: radial([[0, 'rgba(0,0,0,.95)'], [0.6, 'rgba(0,0,0,.8)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.set(0, -1.58, -15); this.scene.add(sh);
    this.catcher = new THREE.Mesh(new THREE.PlaneGeometry(64, 62), new THREE.ShadowMaterial({ opacity: 0.5 }));
    this.catcher.rotation.x = -Math.PI / 2; this.catcher.position.set(0, 0.02, -14); this.catcher.receiveShadow = true; this.scene.add(this.catcher);
    // hobby bench dressing: paint pots and a rulebook beside the board
    const pot = (x, y, c) => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.4, 20), new THREE.MeshStandardMaterial({ color: c, roughness: 0.25 })); const l = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.35, 1, 16), new THREE.MeshStandardMaterial({ color: '#15110e', roughness: 0.5 })); b.position.y = 1.2; l.position.y = 2.9; g.add(b, l); g.position.set(x, -1.6, -y); g.traverse((o) => { o.castShadow = true; }); this.scene.add(g); };
    pot(-37, 33, '#9b2824'); pot(-40.5, 30, '#c49245'); pot(-37.5, 28.5, '#216e65'); pot(38, 34, '#482753'); pot(41, 31, '#cb5e1b');
    const line = new THREE.Mesh(new THREE.RingGeometry(29.93, 30.07, 96, 1, Math.PI / 4, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff6dc', transparent: true, opacity: 0.4, depthWrite: false }));
    line.rotation.x = -Math.PI / 2; line.position.y = 0.03; this.scene.add(line);
  }

  /**
   * Set out the home club's park. The 3D model is the default; the painted board is the lighter option and the fallback
   * when a model is missing or fails to load. Whichever loads last for the newest game replaces the old park in one step.
   */
  async loadStadium(key, field) {
    const job = this.stadJob = (this.stadJob || 0) + 1, cal = calibrate(field), want3d = (this.parkMode?.() ?? '3d') === '3d';
    let park = null, tex = null;
    if (want3d) {
      if (this.park?.key === key) park = this.park;
      else try { park = await loadPark(key, this.renderer); } catch (e) { console.warn(`The 3D park for ${key} did not load, so the painted board stands in.`, e); }
    }
    if (!park) { tex = await new THREE.TextureLoader().loadAsync(`assets/stadiums/${key}.webp`); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.premultiplyAlpha = false; }
    if (job !== this.stadJob) { if (park && park !== this.park) park.dispose(); tex?.dispose(); return; } // a newer game asked for a park meanwhile
    this.cal = cal; this.setAnchors(cal); this.clearDecals();
    if (park) this.show3d(park); else this.showPainted(tex, cal);
  }
  /** Bench, on-deck and flash spots come from the four bags, so both kinds of park share them. */
  setAnchors(cal) {
    const q = (u, v) => cal.unproject(u, v);
    this.dugout = [[[262, 742], [318, 786], [384, 826], [452, 860], [526, 884], [300, 742], [362, 776], [428, 812], [500, 842]].map(([u, v]) => q(u, v))];
    this.dugout.push(this.dugout[0].map((p) => ({ x: -p.x, y: p.y })));
    this.onDeck = [q(508, 792), q(1022, 792)];
    this.crowdSpots = [[110, 470], [80, 650], [140, 760], [260, 850], [380, 890], [180, 290], [260, 260], [1420, 470], [1450, 650], [1390, 760], [1270, 850], [1150, 890], [1350, 290], [1270, 260]].map(([u, v]) => { const p = q(u, v); return V(p.x * 0.97, p.y * 0.97, 1.5 + Math.random() * 2); });
    this.flashBox = 5;
  }
  show3d(park) {
    this.dropPainted(); if (this.park && this.park !== park) this.park.dispose();
    this.park = park; this.scene.add(park.root); this.catcher.visible = false; // the model takes its own shadows; a second receiver would darken the turf
    this.dugout = this.dugout.map((d, side) => d.map((p) => park.clearSpot(p, side))); this.onDeck = this.onDeck.map((p, side) => park.clearSpot(p, side));
    const spots = park.flashSpots(); if (spots.length) { this.crowdSpots = spots; this.flashBox = 0.8; }
  }
  showPainted(tex, cal) {
    this.park?.dispose(); this.park = null; this.dropPainted(); this.catcher.visible = true;
    // Boundary between flat ground and raised scenery, traced once in photo pixels. All twelve parks share it.
    const half = [[765, 938, 88], [640, 936, 88], [505, 926, 80], [430, 890, 62], [330, 838, 58], [235, 770, 55], [176, 690, 52], [150, 600, 50], [112, 500, 48], [84, 412, 42], [150, 378, 36], [230, 338, 35], [312, 300, 35], [430, 270, 35], [600, 252, 35], [765, 248, 35]];
    const pts = [...half, ...half.slice(1, -1).reverse().map(([x, y, l]) => [1530 - x, y, l])].map(([x, y, l]) => ({ ...cal.unproject(x, y), l }));
    const n = pts.length, cx = 0, cy = 14, rows = 8, pos = [], up = [], idx = [];
    pos.push(cx, 0, -cy); up.push(0);
    for (const p of pts) { pos.push(p.x, 0, -p.y); up.push(0); }
    for (let i = 0; i < n; i++) idx.push(0, 1 + i, 1 + (i + 1) % n);
    const nor = pts.map((p, i) => { const a = pts[(i + n - 2) % n], b = pts[(i + 2) % n]; let nx = b.y - a.y, ny = -(b.x - a.x); const l = Math.hypot(nx, ny); nx /= l; ny /= l; if (nx * (p.x - cx) + ny * (p.y - cy) < 0) { nx = -nx; ny = -ny; } return [nx, ny]; });
    const s0 = pos.length / 3;
    for (let r = 0; r <= rows; r++) for (let i = 0; i <= n; i++) {
      const p = pts[i % n], [nx, ny] = nor[i % n], L = 26 * (r / rows) ** 1.3, a = p.l * Math.PI / 180;
      pos.push(p.x + nx * L * Math.sin(a), L * Math.cos(a), -(p.y + ny * L * Math.sin(a))); up.push(p.l > 70 ? 0.021 * Math.min(1, r) : Math.max(0.021, L / 26));
    }
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) { const a = s0 + r * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('up', new THREE.Float32BufferAttribute(up, 1)); geo.setIndex(idx);
    this.stad = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { M: { value: cal.M }, T: { value: cal.t }, map: { value: tex }, time: { value: 0 }, cheer: { value: 0 }, dim: { value: 1 }, tint: { value: new THREE.Color('#fff4e2') } }, vertexShader: STAD_V, fragmentShader: STAD_F, side: THREE.DoubleSide }));
    this.stad.frustumCulled = false; this.scene.add(this.stad);
    const c1 = cal.unproject(30, 962), c2 = cal.unproject(1506, 962), sh = new THREE.Shape([new THREE.Vector2(c1.x, c1.y), new THREE.Vector2(c2.x, c2.y), new THREE.Vector2(c2.x + 1, 36), new THREE.Vector2(12, 44), new THREE.Vector2(-12, 44), new THREE.Vector2(c1.x - 1, 36)]);
    this.plinth = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.5, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: '#171210', roughness: 0.6 }));
    this.plinth.rotation.x = -Math.PI / 2; this.plinth.position.y = -1.6; this.scene.add(this.plinth);
  }
  dropPainted() {
    if (!this.stad) return; this.scene.remove(this.stad, this.plinth); this.stad.geometry.dispose(); this.stad.material.uniforms.map.value.dispose(); this.stad.material.dispose(); this.plinth.geometry.dispose(); this.plinth.material.dispose(); this.stad = this.plinth = null;
  }

  // ---- camera ---------------------------------------------------------------
  /** Aim at (x,y) from `dist` inches away with pitch and yaw in degrees. */
  static aim(x, y, d, pitch, yaw = 0, h = 1, fov = 36.5) {
    const p = pitch * Math.PI / 180, w = yaw * Math.PI / 180;
    return { look: V(x, y, h), pos: V(x + Math.sin(w) * Math.cos(p) * d, y - Math.cos(w) * Math.cos(p) * d, h + Math.sin(p) * d), fov };
  }
  cut(shot) { this.shot = shot; this.from = null; this.follow = null; }
  to(shot, dur = 1.1) {
    this.follow = null; const a = { pos: this.shot.pos.clone(), look: this.shot.look.clone(), fov: this.shot.fov }; const id = this.camId = (this.camId || 0) + 1;
    return this.tween(dur, (k) => { if (id !== this.camId) return; this.shot = { pos: a.pos.clone().lerp(shot.pos, k), look: a.look.clone().lerp(shot.look, k), fov: a.fov + (shot.fov - a.fov) * k }; });
  }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
  updateCamera(dt) {
    if (this.follow) { const f = this.follow(); if (f) { const k = 1 - Math.exp(-dt * (f.k || 5) * this.speed); this.shot.pos.lerp(f.pos, k); this.shot.look.lerp(f.look, k); this.shot.fov += ((f.fov || 36.5) - this.shot.fov) * k; } }
    const c = this.camera, o = this.orbit, off = this.shot.pos.clone().sub(this.shot.look), s = new THREE.Spherical().setFromVector3(off), t = this.time;
    s.theta += o.yaw + Math.sin(t * 0.21) * 0.006; s.phi = Math.max(0.12, Math.min(1.45, s.phi + o.pitch + Math.sin(t * 0.27) * 0.003)); s.radius *= o.zoom;
    const narrow = Math.max(1, 1.42 / c.aspect); s.radius *= narrow;
    // slide the picture clear of open panels, and pull back a little so nothing is lost off the top
    const L = this.lift, lk = 1 - Math.exp(-dt * 7); L.x += (L.tx - L.x) * lk; L.y += (L.ty - L.y) * lk; s.radius *= 1 + Math.abs(L.y) / innerHeight * 0.9 + Math.abs(L.x) / innerWidth * 0.7;
    if (Math.abs(L.x) + Math.abs(L.y) > 0.5) c.setViewOffset(innerWidth, innerHeight, L.x, L.y, innerWidth, innerHeight); else if (c.view?.enabled) c.clearViewOffset();
    c.position.copy(this.shot.look).add(off.setFromSpherical(s)); this.shakeAmt *= Math.exp(-dt * 6);
    if (this.shakeAmt > 0.003) c.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(this.shakeAmt * 2));
    c.lookAt(this.shot.look); if (c.fov !== this.shot.fov) c.fov = this.shot.fov; c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  /** Slide the picture clear of an open panel: sideways when it sits on the right, up when it sits below. Call with nothing to center again. */
  makeRoom(el, right = false) {
    this.room = el ? [el, right] : null; const L = this.lift, side = el && (SHORT.matches || (right && innerWidth > 1180));
    L.tx = side ? el.offsetWidth / 2 : 0; L.ty = el && !side ? el.offsetHeight * (!right && innerWidth < 760 ? 0.4 : 0.5) : 0;
  }
  project(v) { const p = v.clone().project(this.camera); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, z: p.z }; }
  pickGround(cx, cy) {
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2), this.camera);
    const p = r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); return p ? { x: p.x, y: -p.z } : null;
  }

  // ---- ball ---------------------------------------------------------------------
  buildBall() {
    const tex = canvasTex(256, 128, (g) => { g.fillStyle = '#f7efdc'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#c32a1e'; g.lineWidth = 5; for (const o of [0, 128]) { g.beginPath(); for (let x = 0; x <= 128; x += 4) { const y = 64 + Math.cos(x / 128 * Math.PI * 2) * 34; x ? g.lineTo(x + o, y) : g.moveTo(x + o, y); } g.stroke(); } });
    const b = this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: '#fff1cf', emissiveIntensity: 0.22 }));
    b.castShadow = true; b.position.set(0, 0.5, -8.5); this.scene.add(b);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial([[0, 'rgba(255,240,180,.75)'], [0.35, 'rgba(255,210,100,.25)'], [1, 'rgba(255,190,60,0)']]), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending })); this.halo.renderOrder = 1; b.add(this.halo);
    const n = 46; this.trail = { n, pts: [], on: false, color: new THREE.Color('#fff2c4') };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('a', new THREE.BufferAttribute(new Float32Array(n * 2), 1));
    const ix = []; for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); g.setIndex(ix);
    this.trailMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { c: { value: this.trail.color } }, vertexShader: 'attribute float a; varying float v; void main(){ v=a; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float v; uniform vec3 c; void main(){ gl_FragColor=vec4(c,v*v*.8); }', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.trailMesh.frustumCulled = false; this.scene.add(this.trailMesh);
    this.updaters.add(() => {
      const T = this.trail, p = b.position; if (T.on) T.pts.unshift(p.clone()); else T.pts.pop(); if (T.pts.length > n) T.pts.length = n;
      const P = g.attributes.position, A = g.attributes.a, side = new THREE.Vector3(), d = new THREE.Vector3(), view = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        const q = T.pts[Math.min(i, T.pts.length - 1)] || p, r = T.pts[Math.min(i + 1, T.pts.length - 1)] || p;
        d.subVectors(q, r); view.subVectors(this.camera.position, q); side.crossVectors(d, view); if (side.lengthSq() < 1e-8) side.set(0, 0, 0); else side.normalize().multiplyScalar(0.34 * (1 - i / n));
        P.setXYZ(i * 2, q.x + side.x, q.y + side.y, q.z + side.z); P.setXYZ(i * 2 + 1, q.x - side.x, q.y - side.y, q.z - side.z); const a = i < T.pts.length ? 1 - i / n : 0; A.setX(i * 2, a); A.setX(i * 2 + 1, a);
      }
      P.needsUpdate = A.needsUpdate = true;
      this.halo.scale.setScalar(Math.min(2.8, 1 + this.camera.position.distanceTo(p) * 0.04));
      if (T.on) { b.rotation.x += 0.35; b.rotation.y += 0.21; }
    });
  }

  // ---- particles --------------------------------------------------------------
  buildParticles() {
    const n = this.pn = 2600, g = this.pg = new THREE.BufferGeometry(); this.parts = [];
    for (const [k, s] of [['position', 3], ['vel', 3], ['col', 3], ['sz', 1], ['al', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
    const mk = (blend) => new THREE.ShaderMaterial({
      uniforms: { h: { value: 900 } }, vertexShader: `attribute vec3 col,vel; attribute float sz,al; varying vec4 c; varying vec3 st; varying float pa; uniform float h;
      void main(){ pa=sz; c=vec4(col,al); vec4 m=modelViewMatrix*vec4(position,1.); vec3 w=mat3(modelViewMatrix)*vel; float l=length(w.xy), k=1.+min(2.6,l*.16); st=vec3(l>.01?w.xy/l:vec2(1.,0.),k); gl_Position=projectionMatrix*m; gl_PointSize=abs(sz)*k*h/-m.z; }`,
      fragmentShader: `varying vec4 c; varying vec3 st; varying float pa; void main(){
        if(pa<0.){ vec2 b=(gl_PointCoord-.5)*2.; float w=fract(pa*37.)*6.3+st.x*2., cs=cos(w), sn=sin(w); b=mat2(cs,-sn,sn,cs)*b; if(abs(b.x)>.75||abs(b.y)>.42||c.a<.01) discard; gl_FragColor=vec4(c.rgb*(.8+.3*abs(st.y)),c.a); return; }
        vec2 p=vec2(gl_PointCoord.x-.5,.5-gl_PointCoord.y)*2., q=vec2(dot(p,st.xy),dot(p,vec2(-st.y,st.x))*st.z*(1.+.35*(st.z-1.)*dot(p,-st.xy))); float d=length(q); if(d>1.||c.a<.01) discard;
        float hi=smoothstep(.55,0.,length(q-vec2(.1,.3)))*step(1.15,st.z); gl_FragColor=vec4(c.rgb*(1.1-.45*d)+hi*.22,c.a*smoothstep(1.,.7,d)); }`, transparent: true, depthWrite: false, blending: blend,
    });
    this.pm = new THREE.Points(g, mk(THREE.NormalBlending)); this.pm.frustumCulled = false; this.pm.renderOrder = 20; this.scene.add(this.pm);
    this.decals = []; this.splat = [0, 1, 2, 3].map(() => canvasTex(128, 128, (c) => {
      c.fillStyle = '#7d0707'; for (let i = 0; i < 26; i++) { const a = Math.random() * 7, r = Math.random() ** 1.6 * 56, s = (1 - r / 64) * 15 * Math.random() + 1.5; c.beginPath(); c.ellipse(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, s * (1 + r / 60), s, a, 0, 7); c.fill(); }
    }));
  }
  emit(n, o) {
    for (let i = 0; i < n && this.parts.length < this.pn; i++) {
      const a = Math.random() * 6.283, s = o.speed * (0.35 + Math.random() * 0.65), up = o.up ?? 1, v = new THREE.Vector3(Math.cos(a) * s * (o.spread ?? 1), (Math.random() * 0.8 + 0.2) * s * up, Math.sin(a) * s * (o.spread ?? 1));
      if (o.dir) v.addScaledVector(o.dir, s); if (o.sphere) v.randomDirection().multiplyScalar(s);
      this.parts.push({ p: o.at.clone().add(new THREE.Vector3((Math.random() - 0.5) * (o.box || 0), (Math.random() - 0.5) * (o.boxY ?? (o.box || 0) * 0.5), (Math.random() - 0.5) * (o.box || 0))), v, g: o.g ?? 26, life: o.life * (0.6 + Math.random() * 0.7), t: 0, s: o.size * (0.5 + Math.random()) * (o.flutter ? -1 : 1), c: new THREE.Color(Array.isArray(o.color) ? o.color[Math.random() * o.color.length | 0] : o.color), drag: o.drag || 0, blood: o.blood, a: o.alpha ?? 1, flut: o.flutter });
    }
  }
  updateParticles(dt) {
    const A = this.pg.attributes, d = dt * Math.min(1.5, this.speed); this.pm.material.uniforms.h.value = this.renderer.domElement.height / (2 * Math.tan(this.camera.fov * Math.PI / 360));
    this.parts = this.parts.filter((q) => {
      q.t += d; if (q.t > q.life) return false; q.v.y -= q.g * d; if (q.drag) q.v.multiplyScalar(Math.exp(-q.drag * d)); if (q.flut) q.p.x += Math.sin(q.t * 9 + q.life * 50) * 0.04;
      q.p.addScaledVector(q.v, d); if (q.p.y < 0.06 && q.g > 0) { if (q.blood && Math.random() < 0.05 && Math.hypot(q.p.x, q.p.z) < 30 && Math.abs(q.p.x) < 7 - q.p.z) this.decal(q.p.x, -q.p.z, 0.4 + Math.random() * 0.7); q.p.y = 0.06; q.v.multiplyScalar(0.15); if (q.blood) return false; } return true;
    });
    for (let i = 0; i < this.pn; i++) { const q = this.parts[i]; if (!q) { if (i >= (this.lastN || 0)) break; A.al.setX(i, 0); A.sz.setX(i, 0); continue; } A.position.setXYZ(i, q.p.x, q.p.y, q.p.z); A.vel.setXYZ(i, q.v.x, q.v.y, q.v.z); A.col.setXYZ(i, q.c.r, q.c.g, q.c.b); A.sz.setX(i, q.s); A.al.setX(i, q.a * Math.min(1, (1 - q.t / q.life) * 2.5)); }
    this.lastN = this.parts.length; for (const k in A) A[k].needsUpdate = true;
  }
  decal(x, y, s) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.splat[Math.random() * 4 | 0], transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.set(-Math.PI / 2, 0, Math.random() * 6.3); m.position.set(x, 0.025 + this.decals.length * 0.0004, -y); m.scale.setScalar(s); m.renderOrder = 1; this.scene.add(m); this.decals.push(m);
    if (this.decals.length > 70) { const o = this.decals.shift(); this.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
  }
  clearDecals() { for (const d of this.decals || []) { this.scene.remove(d); d.geometry.dispose(); d.material.dispose(); } this.decals = []; }
  dust(x, y, n = 10) { this.emit(n, { at: V(x, y, 0.2), speed: 3, up: 0.7, g: 1.5, drag: 3, life: 0.8, size: 0.75, color: ['#a9744f', '#8f5b3c', '#c39a74'], alpha: 0.5 }); }
  blood(at, n = 60, dir) { const c = ['#8e0808', '#6a0303', '#b0120d']; this.emit(n * 1.5, { at, speed: 11, up: 0.9, g: 30, life: 1.1, size: 0.15, color: c, blood: true, dir }); this.emit(n / 6, { at, speed: 8, up: 1, g: 32, life: 1.2, size: 0.3, color: c, blood: true, dir }); this.emit(n / 12, { at, speed: 3, g: 4, drag: 3, life: 0.4, size: 1.3, color: '#8e0808', alpha: 0.28, dir }); }
  sparks(at, n = 30, color = ['#fff3b0', '#ffc94d', '#ff8d2b']) { this.emit(n, { at, speed: 13, g: 18, life: 0.5, size: 0.22, color, sphere: true }); }
  firework(at, colors) { this.emit(95, { at, speed: 17, g: 7, drag: 1.4, life: 1.5, size: 0.5, color: colors, sphere: true }); }
  confetti(colors, n = 260) { this.emit(n, { at: V(0, 12, 26), box: 46, boxY: 10, speed: 2, g: 5, drag: 1.2, life: 4.5, size: 0.42, color: colors, flutter: true }); }
  cameraFlashes(n = 14) { for (let i = 0; i < n; i++) setTimeout(() => { const s = this.crowdSpots?.[Math.random() * this.crowdSpots.length | 0]; if (s) this.emit(1, { at: s, box: this.flashBox, boxY: 1, speed: 0.01, g: 0, life: 0.16, size: 2.2, color: '#ffffff' }); }, Math.random() * 1500); }

  // ---- dice ------------------------------------------------------------------------
  dieGeo() { return this._dg ||= new RoundedBoxGeometry(1, 1, 1, 4, 0.13); }
  dieMats(color, pip, drift) {
    const key = color + pip + drift; this._dm ||= {}; if (this._dm[key]) return this._dm[key];
    const spots = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
    const face = (v) => canvasTex(256, 256, (g) => {
      const c = new THREE.Color(color), gr = g.createRadialGradient(90, 80, 20, 128, 128, 190); gr.addColorStop(0, `#${c.clone().lerp(new THREE.Color('#fff'), 0.16).getHexString()}`); gr.addColorStop(1, `#${c.clone().multiplyScalar(0.62).getHexString()}`); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},.05)`; g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); }
      if (drift) {
        const n = [0, 3, 2, 1, 1, 2, 3][v], right = v > 3; g.strokeStyle = right ? '#1d7a46' : '#b3261d'; g.lineWidth = 22; g.lineCap = g.lineJoin = 'round';
        for (let i = 0; i < n; i++) { const x = 128 + (i - (n - 1) / 2) * 48, s = right ? 1 : -1; g.beginPath(); g.moveTo(x - 17 * s, 62); g.lineTo(x + 17 * s, 108); g.lineTo(x - 17 * s, 154); g.stroke(); }
        g.fillStyle = '#231a12'; g.font = '900 54px Georgia'; g.textAlign = 'center'; g.fillText(`${right ? '+' : '−'}${[0, 15, 10, 5, 5, 10, 15][v]}°`, 134, 224);
      } else if (v === 1 && !drift) { g.fillStyle = pip; g.font = '900 150px Georgia'; g.textAlign = 'center'; g.beginPath(); g.arc(128, 128, 40, 0, 7); g.fill(); g.fillStyle = color; g.font = '900 58px Georgia'; g.fillText('G', 128, 149); }
      else { g.fillStyle = pip; for (const [x, y] of spots[v]) { g.beginPath(); g.arc(128 + x * 62, 128 + y * 62, 23, 0, 7); g.fill(); } }
    });
    // BoxGeometry groups: +x -x +y -y +z -z carry values 3 4 1 6 2 5
    return this._dm[key] = [3, 4, 1, 6, 2, 5].map((v) => new THREE.MeshStandardMaterial({ map: face(v), roughness: 0.28, metalness: 0.02, envMapIntensity: 0.9 }));
  }
  /** Simulate a throw, then re-face each die so physics lands on the engine's numbers. */
  simDice(n) {
    const w = new CANNON.World({ gravity: new CANNON.Vec3(0, -42, 0) }); w.defaultContactMaterial.friction = 0.28; w.defaultContactMaterial.restitution = 0.42;
    const gnd = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() }); gnd.quaternion.setFromEuler(-Math.PI / 2, 0, 0); w.addBody(gnd);
    const bodies = Array.from({ length: n }, (_, i) => { const b = new CANNON.Body({ mass: 1, shape: new CANNON.Box(new CANNON.Vec3(0.5, 0.5, 0.5)), linearDamping: 0.12, angularDamping: 0.12 }); b.position.set(-6.5 - (i % 2) * 0.6, 2.4 + i * 0.5, (i - (n - 1) / 2) * 1.5); b.quaternion.setFromEuler(Math.random() * 6, Math.random() * 6, Math.random() * 6); b.velocity.set(9 + Math.random() * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 2.4); b.angularVelocity.set((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 20, -14 - Math.random() * 14); w.addBody(b); return b; });
    const fr = [], hits = []; let still = 0;
    for (let s = 0; s < 190 && still < 8; s++) { const vy = bodies.map((b) => b.velocity.y); w.step(1 / 60); fr.push(bodies.map((b) => [b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w])); bodies.forEach((b, i) => { if (b.velocity.y - vy[i] > 3) hits.push(s); }); still = bodies.every((b) => b.velocity.length() < 0.12 && b.angularVelocity.length() < 0.15) ? still + 1 : 0; }
    const axes = [[1, 0, 0, 3], [-1, 0, 0, 4], [0, 1, 0, 1], [0, -1, 0, 6], [0, 0, 1, 2], [0, 0, -1, 5]], ups = []; let ok = true;
    bodies.forEach((b, i) => { const q = new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); let m = -2, u; for (const a of axes) { const y = new THREE.Vector3(a[0], a[1], a[2]).applyQuaternion(q).y; if (y > m) { m = y; u = a; } } if (m < 0.985 || b.position.y > 0.62) ok = false; ups[i] = u; for (let j = 0; j < i; j++) if (b.position.distanceTo(bodies[j].position) < 1.25) ok = false; });
    const ex = bodies.map((b) => b.position.x), ez = bodies.map((b) => b.position.z), spread = Math.max(Math.max(...ex) - Math.min(...ex), Math.max(...ez) - Math.min(...ez)); return { fr, ups, ok, spread, hits: [...new Set(hits)] };
  }
  async rollDice(dice, { color = '#efe3c8', pip = '#2a1c12', drift = false, onHit, center, rest, scale = 1.5, dir = 1, ordered = true } = {}) {
    this.clearDice(); let s; for (let i = 0; i < 24; i++) { const q = this.simDice(dice.length); if (!s || (q.ok && !s.ok) || (q.ok === s.ok && q.spread < s.spread)) s = q; if (s.ok && s.spread < 1.1 + dice.length * 0.55) break; }
    const g = this.diceGroup = new THREE.Group(), axes = { 3: [1, 0, 0], 4: [-1, 0, 0], 1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1] };
    const last = s.fr[s.fr.length - 1], mx = last.reduce((a, p) => a + p[0], 0) / dice.length, mz = last.reduce((a, p) => a + p[2], 0) / dice.length;
    const fwd = new THREE.Vector3().subVectors(this.shot.look, this.shot.pos); const yaw = Math.atan2(-fwd.x, -fwd.z); g.rotation.y = yaw;
    const off = new THREE.Vector3(mx * scale * dir, 0, mz * scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); g.position.set(center.x - off.x, 0.02, -center.y - off.z); g.scale.setScalar(scale);
    const mats = this.dieMats(color, pip, drift);
    const ds = dice.map((v, i) => { const o = new THREE.Group(), m = new THREE.Mesh(this.dieGeo(), mats); m.castShadow = true; m.receiveShadow = true; m.quaternion.setFromUnitVectors(new THREE.Vector3(...axes[v]), new THREE.Vector3(s.ups[i][0], s.ups[i][1], s.ups[i][2])); o.add(m); g.add(o); return o; });
    this.diceRoot.add(g); let hi = 0; const N = s.fr.length;
    const put = (f) => s.fr[f].forEach((p, i) => { ds[i].position.set(p[0] * dir, p[1], p[2]); const q = new THREE.Quaternion(p[3], p[4], p[5], p[6]); if (dir < 0) { q.y *= -1; q.z *= -1; } ds[i].quaternion.copy(q); });
    if (dir < 0) ds.forEach((o, i) => { const u = s.ups[i], m = o.children[0]; m.quaternion.setFromUnitVectors(new THREE.Vector3(...axes[dice[i]]), new THREE.Vector3(-u[0], u[1], u[2])); });
    await this.tween(N / 60 / 1.15, (k) => { const f = Math.min(N - 1, Math.floor(k * N)); put(f); while (hi < s.hits.length && s.hits[hi] <= f) { onHit?.(hi); const p = new THREE.Vector3(s.fr[f][0][0] * dir, 0, s.fr[f][0][2]).applyMatrix4(g.matrixWorld); if (hi < 4) this.dust(p.x, -p.z, 4); hi++; } }, ease.lin);
    // pick the dice up, line them up and tilt every result to the lens, at the rest spot if there is one
    const spot = rest ? V(rest.x, rest.y, 0.02 + 1.15 * scale) : null, eye = this.camera.position.clone().sub(spot || g.position).normalize(), nrm = new THREE.Vector3(0, 1, 0).multiplyScalar(0.42).addScaledVector(eye, 0.78).normalize(), right = new THREE.Vector3(0, 1, 0).cross(eye).normalize();
    const T = new THREE.Vector3(0, 1, 0).addScaledVector(nrm, -nrm.y).normalize(), B = new THREE.Matrix4().makeBasis(nrm, T, new THREE.Vector3().crossVectors(nrm, T)), gi = g.quaternion.clone().invert();
    const rowC = new THREE.Vector3(0, 0, 0); ds.forEach((o) => rowC.add(o.position)); rowC.multiplyScalar(1 / ds.length); rowC.y = 1.15; if (spot) g.worldToLocal(rowC.copy(spot));
    const r3 = right.clone().applyQuaternion(gi), slots = ordered ? ds : [...ds].sort((a, b) => a.position.dot(r3) - b.position.dot(r3));
    const plan = ds.map((o, i) => {
      const m = o.children[0], n = new THREE.Vector3(...axes[dice[i]]).applyQuaternion(m.quaternion), t = this.faceUpVec(dice[i]).applyQuaternion(m.quaternion), A = new THREE.Matrix4().makeBasis(n, t, new THREE.Vector3().crossVectors(n, t));
      const q1 = new THREE.Quaternion().setFromRotationMatrix(B.clone().multiply(A.transpose())).premultiply(gi), k = slots.indexOf(o) - (ds.length - 1) / 2; return { o, q0: o.quaternion.clone(), q1, p0: o.position.clone(), p1: rowC.clone().addScaledVector(r3, k * 1.22) };
    });
    await this.tween(0.1, () => {}); await this.tween(spot ? 0.42 : 0.26, (k) => { for (const a of plan) { a.o.quaternion.slerpQuaternions(a.q0, a.q1, k); a.o.position.lerpVectors(a.p0, a.p1, k); if (spot) a.o.position.y += Math.sin(k * Math.PI) * 0.9; } }, ease.out);
    return ds;
  }
  /** Direction of the painted top edge for a given face value on a box face. */
  faceUpVec(v) { return { 3: new THREE.Vector3(0, 1, 0), 4: new THREE.Vector3(0, 1, 0), 1: new THREE.Vector3(0, 0, -1), 6: new THREE.Vector3(0, 0, 1), 2: new THREE.Vector3(0, 1, 0), 5: new THREE.Vector3(0, 1, 0) }[v]; }
  /** Sweep the dice off the table. Pass true when the game is ending: its animations are about to be cancelled, so a fade would never finish. */
  clearDice(now) {
    const g = this.diceGroup; this.diceGroup = null; if (now) { this.diceRoot.clear(); return; }
    if (g) { const s = g.scale.x; this.tween(0.18, (k) => g.scale.setScalar(Math.max(0.001, s * (1 - k)))).then(() => this.diceRoot.remove(g)); }
  }
}
