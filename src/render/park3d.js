// The 3D home grounds: one self-contained GLB per club in assets/stadiums-3d (see docs/STADIUM_3D_HANDOFF.md).
// Each holds three nodes: Diamond (turf, chalk, bags, mound), Scenery (stands, dugouts, landmark) and Crowd
// (every home supporter in one mesh, eight vertices per seat). Units are tabletop inches, the same as V() in stage.js.
import * as THREE from '../../lib/vendor.js';
import { GLTFLoader } from '../../lib/vendor.js';

const loader = new GLTFLoader();

export async function loadPark(key, renderer) {
  const { scene } = await loader.loadAsync(`assets/stadiums-3d/${key}.glb`);
  return new Park(key, scene, renderer);
}

const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
const M = new THREE.Matrix4(), R = new THREE.Matrix4(), Q = new THREE.Matrix3(), v = new THREE.Vector3();

export class Park {
  constructor(key, root, renderer) {
    this.key = key; this.root = root; this.dim = 1; this.mats = new Set();
    const crowd = root.getObjectByName('Crowd'), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    root.traverse((o) => {
      if (!o.isMesh) return; o.receiveShadow = true; o.castShadow = o !== crowd;
      for (const m of [].concat(o.material)) { this.mats.add(m); for (const t of [m.map, m.emissiveMap]) if (t) t.anisotropy = aniso; }
    });
    // dimming always starts again from the colors the file shipped with, so repeated dims never compound
    for (const m of this.mats) m.userData.base = { color: m.color.clone(), emissive: m.emissiveIntensity };
    const seats = crowd?.userData.seats, g = crowd?.geometry;
    if (crowd?.isMesh && Array.isArray(seats) && g.attributes.position.count === seats.length * 8) {
      this.crowd = crowd; this.seats = seats; crowd.frustumCulled = false;
      const P = g.attributes.position, N = g.attributes.normal; this.p0 = new Float32Array(P.count * 3); this.n0 = N ? new Float32Array(N.count * 3) : null;
      for (let i = 0; i < P.count; i++) { this.p0.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3); if (N) this.n0.set([N.getX(i), N.getY(i), N.getZ(i)], i * 3); }
    } else if (crowd) console.warn(`park ${key}: the crowd layout is not one seat per eight vertices, so it stays still`);
  }

  /**
   * Bench and on-deck spots come from the painted boards, and a few clip this model's dugout ends or stands.
   * Step any blocked spot clear until a figure's base, about 1.6" across, stands on open ground.
   */
  clearSpot(p, side) {
    const solid = this.root.getObjectByName('Scenery'); if (!solid) return p;
    const blocked = (x, y) => [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([a, b]) => {
      ray.set(v.set(x + a, 30, -(y + b)), down); const h = ray.intersectObject(solid, true)[0]; return h && h.point.y > 0.1;
    });
    // towards the foul line first, else towards home plate, which steps out from under a dugout roof that runs along the stand
    const sx = side ? -Math.SQRT1_2 : Math.SQRT1_2, dirs = [[sx, Math.SQRT1_2], [sx, -Math.SQRT1_2]];
    for (let k = 0; k <= 12; k++) for (const [dx, dy] of dirs) { const x = p.x + dx * k * 0.25, y = p.y + dy * k * 0.25; if (!blocked(x, y)) return { x, y }; }
    console.warn(`park ${this.key}: no open ground near the bench spot at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}`); return p;
  }
  /** Spots just above the supporters' heads, for camera flashes. */
  flashSpots() { return (this.seats || []).map((s) => new THREE.Vector3(s.position[0], s.position[1] + s.size * 0.75, s.position[2])); }

  tick(camera, time, cheer, dim) {
    if (Math.abs(dim - this.dim) > 0.002) { this.dim = dim; for (const m of this.mats) { const b = m.userData.base; m.color.copy(b.color).multiplyScalar(dim); m.emissiveIntensity = b.emissive * dim; } }
    if (!this.seats) return;
    // supporters turn a little towards the lens and lean back when it is high, but a camera behind them still sees their backs
    const P = this.crowd.geometry.attributes.position, N = this.crowd.geometry.attributes.normal, c = camera.position, amp = 0.04 + 0.34 * Math.min(1, cheer);
    for (let i = 0; i < this.seats.length; i++) {
      const s = this.seats[i], [x, y, z] = s.position, yaw = s.yaw, dx = c.x - x, dz = c.z - z;
      const ang = yaw + 0.49 * Math.sin(2 * (Math.atan2(dx, dz) - yaw)), tilt = Math.min(0.3, Math.max(0, Math.atan2(c.y - y, Math.hypot(dx, dz))) * 0.32);
      const hop = amp * Math.max(0, Math.sin(time * (6.5 + (i % 7) * 0.45) + i * 2.39996));
      M.makeTranslation(x, y + hop, z).multiply(R.makeRotationY(ang)).multiply(R.makeRotationX(-tilt)).multiply(R.makeRotationY(-yaw)).multiply(R.makeTranslation(-x, -y, -z)); Q.setFromMatrix4(M);
      for (let k = i * 8; k < i * 8 + 8; k++) {
        v.fromArray(this.p0, k * 3).applyMatrix4(M); P.setXYZ(k, v.x, v.y, v.z);
        if (N) { v.fromArray(this.n0, k * 3).applyMatrix3(Q); N.setXYZ(k, v.x, v.y, v.z); }
      }
    }
    P.needsUpdate = true; if (N) N.needsUpdate = true;
  }

  dispose() {
    const geos = new Set(), mats = new Set(), texs = new Set();
    this.root.traverse((o) => { if (o.geometry) geos.add(o.geometry); for (const m of [].concat(o.material || [])) { mats.add(m); for (const val of Object.values(m)) if (val?.isTexture) texs.add(val); } });
    for (const g of geos) g.dispose(); for (const m of mats) m.dispose();
    // the crowd's color and glow share one texture; the Set releases its ImageBitmap once
    for (const t of texs) { const img = t.source?.data; t.dispose(); img?.close?.(); }
    this.root.removeFromParent(); this.root = null; this.seats = null;
  }
}
