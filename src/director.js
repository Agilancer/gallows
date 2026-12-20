// Turns engine events into table action: minis, dice, ball flight, cameras, crowd.
import * as THREE from '../lib/vendor.js';
import { Stage, V, ease } from './render/stage.js';
import { Mini, preloadTeam, loadManifest } from './render/minis.js';
import { Diagrams, label } from './render/diagrams.js';
import { BAG, BAG_NAME, PITCH, ray, dist, sgn, same } from './engine/game.js';
import { audio } from './audio.js';

const R_OFF = [{ x: -1.75, y: 0.1 }, { x: 1.55, y: -0.35 }, { x: 1.6, y: 0.35 }, { x: -1.55, y: -0.35 }, { x: -1.9, y: 0.4 }];
const pickOne = (a) => a[Math.random() * a.length | 0];
const QUIPS = {
  strikeout: ['"That bat has now missed more than the last train."', '"He has asked to see the pitch again. The umpire has asked to see a lawyer."', '"A fine swing at where the ball had been."'],
  homer: ['"Someone in row nine has caught it. Someone in row nine is down."', '"The groundskeeper is already drafting the invoice."', '"That ball has left the parish."'],
  brawl: ['"The umpire has turned to inspect the weather."', '"Both gentlemen appear to have misplaced the ball."', '"A frank exchange of elbows."'],
  dead: ['"We pause briefly. All right, play on."', '"His locker is already to let."'],
  steal: ['"The bag has been reported missing."'], walk: ['"Four would be cruel. Two will do."'],
  out: ['"A short career at that base."', '"He will walk back the long way."'],
};

const DICE_REST = { contact: { x: 3.9, y: -0.1 }, drift: { x: 3.9, y: -0.1 }, distance: { x: 4.6, y: 1.2 } }; // distance is read from the high camera

export class Director {
  constructor(stage, hud) { this.s = stage; this.hud = hud; this.d = new Diagrams(stage); this.minis = new Map(); this.ballMode = 'loose'; this.ballAt = new THREE.Vector3(0, 0.45, -8.5); stage.updaters.add(() => this.tickBall()); }
  get speed() { return this.s.speed; }

  async setup(game, field) {
    this.reset(); this.g = game; await loadManifest();
    await Promise.all([this.s.loadStadium(game.teams[1].club.key, field), ...game.teams.map(preloadTeam)]);
    const all = [];
    game.teams.forEach((t, side) => t.players.forEach((p) => all.push(this.mini(p, side).setPose('fielding')))); await Promise.all(all);
    game.teams.forEach((t, side) => t.players.forEach((p) => this.toDugout(p, side, true)));
    this.s.cut(this.overview()); this.idle();
  }
  reset() { for (const m of this.minis.values()) m.dispose(); this.minis.clear(); this.d.clear(); this.s.clearDice(true); this.s.dimTo = 1; this.s.boost = 1; this.s.blurTo = 1; this.s.nearClear = 0.5; this.ballMode = 'loose'; this.s.trail.on = false; this.s.tweens.clear(); this.s.follow = null; this.hud.letterbox(false); }
  mini(p, side) {
    let m = this.minis.get(p.id); if (m) return m;
    side ??= this.g.sideOf(p); m = new Mini(this.s, p, this.g.teams[side].club.colors[side === 0 ? 0 : 0]); m.side = side; m.ring.material.color.set(side === 0 ? '#e8e2d0' : '#d9a03f'); this.minis.set(p.id, m); return m;
  }

  // ---- positions ---------------------------------------------------------------
  defXY(p) {
    const g = this.g, a = g.at(p); if (!a) return null;
    if (same(a, BAG[0])) return { x: p.post === 'C' ? 0 : 1.5, y: g.beat ? -1.35 : -2.5 };
    const bag = [1, 2, 3].find((b) => same(a, BAG[b])); if (!bag) return { ...a };
    const mates = g.fielders.filter((q) => g.at(q) && same(g.at(q), a)), i = mates.indexOf(p); return { x: a.x - Math.sign(R_OFF[bag].x) * (0.55 + i * 1.5), y: a.y + 0.3 + i * 0.25 };
  }
  bagXY(b) { return { x: BAG[b].x + R_OFF[b].x, y: BAG[b].y + R_OFF[b].y }; }
  slotXY(side, i) { const d = this.s.dugout[side]; return d[i % d.length]; }
  toDugout(p, side, snap) {
    const m = this.mini(p, side), t = this.g.teams[side], i = t.players.indexOf(p), a = this.slotXY(side, i), x = a.x + (i > 8 ? 1 : 0) * 0.8, y = a.y + (i > 8 ? 0.7 : 0);
    m.mode = 'idle'; m.hideRing = true; m.down = false; m.roll = 0; m.hot = false; const w = { x, y, r: 0.8 };
    if (snap) { m.set(x, y); m.scale = 0.84; m.wander = w; return Promise.resolve(); }
    m.setPose(p.sprite && Math.random() < 0.5 ? 'running' : 'fielding'); const s0 = m.scale;
    this.s.tween(0.8, (k) => { m.scale = s0 + (0.84 - s0) * k; });
    return m.moveTo(x, y, { speed: 13, hop: 0.6 }).then(() => { if (!m.gone) { m.setPose('fielding'); m.wander = w; } });
  }
  async toField(p, xy, pose = 'fielding', opt = {}) { const m = this.mini(p); m.wander = null; m.hideRing = false; m.hot = false; const s0 = m.scale; if (s0 !== 1) this.s.tween(0.5, (k) => { m.scale = s0 + (1 - s0) * k; }); m.setPose(opt.run ? 'running' : pose); await m.moveTo(xy.x, xy.y, { speed: opt.speed || 17, onStep: () => audio.tap(0.12) }); m.setPose(pose); m.mode = pose === 'batting' ? 'bat' : 'ready'; m.face = xy.x > 2 ? -1 : 1; }
  placeDefense(snap) { return Promise.all(this.g.fielders.map((p) => { const a = this.defXY(p), m = this.mini(p); if (m.down) { m.roll = 0; m.down = false; } return Math.hypot(m.x - a.x, m.y - a.y) > 0.05 ? this.toField(p, a, 'fielding', { speed: snap || 26 }) : m.setPose('fielding'); })); }
  tickBall() {
    const b = this.s.ballMesh; if (!this.g) return;
    if (this.ballMode === 'held') { const h = this.g.ball.holder, m = h && this.minis.get(h.id); if (m) { const t = this.s.time; this.ballAt.copy(V(m.x + m.face * 0.95, m.y - 0.5, m.h + 1.75 + Math.sin(t * 4) * 0.1)); b.position.lerp(this.ballAt, 0.35); b.rotation.y += 0.02; } }
    if (this.ballMode === 'loose') b.position.lerp(this.ballAt, 0.4);
  }
  hold() { this.ballMode = this.g.ball.holder ? 'held' : 'loose'; if (!this.g.ball.holder) this.ballAt.copy(V(this.g.ball.x, this.g.ball.y, 0.42)); }

  // ---- cameras --------------------------------------------------------------------
  overview() { return Stage.aim(0, 12.6, 50, 56, 0, 0); }
  duelShot() { return Stage.aim(0.3, 5.4, 20.5, 23, -9, 1.5); }
  focus(x, y, d = 17, pitch = 34, yaw = 0) { return Stage.aim(x, y, d, pitch, yaw, 1.3); }
  toOverview(d = 1) { this.s.blurTo = 0.75; return this.s.to(this.overview(), d); }
  actorShot(p, o = {}) { const m = this.mini(p); return this.focus(m.x, m.y + 0.4, o.d || 16, o.pitch || 33, o.yaw ?? -Math.sign(m.x) * 7); }
  idle() { this.s.blurTo = 0.75; }

  // ---- dice -------------------------------------------------------------------------
  async roll(q, g) {
    const cl = g.teams[q.side]?.club.colors || ['#efe3c8', '#2a1c12']; const drift = !!q.drift, m = q.player && this.minis.get(q.player.id);
    const near = ['catch', 'scoop', 'throw', 'tag', 'fight', 'save', 'armor', 'injury'].includes(q.kind);
    let c = { x: 2.2, y: 3.6 }, sc = 1.25;
    if (near && m) { c = { x: this.s.shot.look.x + (q.kind === 'throw' ? 0 : 0.2), y: -this.s.shot.look.z - 4.2 }; sc = 1.15; }
    if (this.brawl && this.s.nearClear > 0.8) { const b = this.brawl; c = { x: (b.a.x + b.b.x) / 2 + (b.a.down || b.b.down ? 0 : 0.2), y: Math.min(b.a.y, b.b.y) - 2.7 }; sc = 0.78; }
    if (q.kind === 'distance') { c = { x: 3.2, y: 4.2 }; }
    if (q.kind === 'drift') { c = { x: -3, y: 4 }; sc = 1.7; }
    // at-bat dice tumble across the field, then rest to the right of the catcher, clear of the fielders and the aim
    const rest = DICE_REST[q.kind];
    audio.play('dice', { vol: 0.9 });
    const dark = new THREE.Color(cl[0]).getHSL({}).l < 0.62, injury = q.kind === 'injury';
    this.hud.rollStart(q, g);
    await this.s.rollDice(q.dice, { drift, color: drift ? '#f1e6cd' : injury ? '#1a1412' : q.kind === 'distance' ? '#f1e6cd' : cl[0], pip: drift || q.kind === 'distance' ? '#2a1c12' : injury ? '#e2573f' : dark ? '#fbf1da' : '#1d1510', center: c, rest, scale: sc, dir: q.side === 1 ? -1 : 1, onHit: () => audio.tap(0.16) });
    this.hud.rollEnd(q, g); if (q.tn) audio.click(); await this.s.wait(q.tn || q.kind === 'contact' ? 0.95 : 0.7);
  }

  // ---- engine events -----------------------------------------------------------------
  async fx(name, q, g) {
    this.g = g; const f = this[`on_${name}`]; if (this.tutor?.before) await this.tutor.before(name, q, g); if (f) { try { await f.call(this, q, g); } catch (e) { console.error(`table event ${name}`, e); } } this.hud.update(g); if (this.tutor?.after) await this.tutor.after(name, q, g);
  }
  async on_log({ text, cls }) { this.hud.log(text, cls); }
  quip(k) { if (QUIPS[k] && Math.random() < 0.7) this.hud.log(pickOne(QUIPS[k]), 'quip'); }
  async on_matchStart(_, g) {
    this.hud.update(g); this.s.cut(Stage.aim(0, 24, 40, 22, -24, 4)); g.fielders.forEach((p, i) => this.s.wait(0.15 + i * 0.09).then(() => this.toField(p, this.defXY(p), 'fielding', { run: true, speed: 17 }))); this.hud.log('Hold Space to fast forward.'); this.hud.skip(() => { this.s.boost = 12; }); audio.play('organ', { vol: 0.8 }); this.s.cheer = 1; this.s.cameraFlashes(24);
    const c = g.teams[1].club; this.hud.callout(c.park, 'title', 2.6, `${g.teams[0].club.name} at ${c.name}`); this.s.to(Stage.aim(0, 16, 44, 40, 14, 2), 2.6); await this.s.wait(2.7); await this.toOverview(1.1);
  }
  async on_halfStart(_, g) {
    this.d.clear(); this.s.clearDice(); this.hud.update(g); const ord = ['', '1st', '2nd', '3rd'][g.inning] || `${g.inning}th`; this.hud.callout(`${g.half ? 'Bottom' : 'Top'} of the ${ord}`, 'inning', 1.7, `${g.offTeam.club.name} bat`); audio.play('clap', { vol: 0.7 });
    this.toOverview(0.8); const jobs = []; for (const p of g.offTeam.players) if (p.status === 'ok') jobs.push(this.toDugout(p, g.off)); for (const p of g.defTeam.players) if (!p.post && p.status === 'ok') jobs.push(this.toDugout(p, g.def));
    g.fielders.forEach((p, i) => jobs.push(this.s.wait(i * 0.05).then(() => this.toField(p, this.defXY(p), 'fielding', { run: true, speed: 24 })))); await Promise.race([Promise.all(jobs), this.s.wait(2.4)]); this.hud.skip(); this.s.boost = 1; this.hold();
  }
  async on_debtor({ player }) { const m = this.mini(player); await this.s.to(this.focus(0, 16, 20, 38), 0.7); await this.toField(player, this.bagXY(2), 'running', { run: true, speed: 24 }); m.mode = 'ready'; this.hud.callout('The debtor', 'small', 1.3, 'Inning three starts with a runner on second'); await this.s.wait(1.2); }
  async on_paStart({ batter }, g) {
    this.d.clear(); this.s.clearDice(); this.hud.rollHide(); this.hud.update(g); this.s.trail.on = false; const jobs = [this.placeDefense()];
    for (const b of [1, 2, 3]) if (g.bases[b]) { const m = this.mini(g.bases[b]), a = this.bagXY(b); if (Math.hypot(m.x - a.x, m.y - a.y) > 0.1) jobs.push(this.toField(g.bases[b], a, 'running')); m.setPose('running'); m.mode = 'ready'; }
    jobs.push(this.toField(batter, this.bagXY(0), 'batting', { run: true, speed: 20 })); this.hold(); this.hud.card(batter, g);
    const t = g.offTeam, next = t.order[(t.pointer + 1) % 10]; if (next && !g.bases.includes(next) && next !== batter) { const m = this.mini(next), a = this.s.onDeck[g.off]; m.setPose('batting'); m.wander = null; m.moveTo(a.x, a.y, { speed: 9 }).then(() => { if (!m.gone && g.batter !== next) { m.wander = { x: a.x, y: a.y, r: 0.3 }; m.mode = 'bat'; } }); }
    await this.toOverview(0.8); await Promise.race([Promise.all(jobs), this.s.wait(1.6)]);
  }
  async on_paEnd(_, g) {
    this.d.clear(); this.s.clearDice(); this.hud.rollHide(); this.s.dimTo = 1; this.s.trail.on = false; this.hud.beat(0); await this.s.wait(0.35);
    for (const m of this.minis.values()) { if (m.down && m.p.status === 'ok') m.rise(); m.hot = false; }
    if (g.batter && g.batter.status === 'ok' && !g.bases.includes(g.batter) && !this.mini(g.batter).hideRing) this.toDugout(g.batter, g.off);
  }
  async on_moves({ list, why }, g) {
    const one = list.length === 1 ? list[0] : null;
    if (why === 'catch' || why === 'robbery') { const p = one.player, m = this.mini(p); this.s.boost = 1; m.setPose('running'); const a = { x: one.to.x, y: one.to.y }; this.s.to(this.focus(a.x, a.y, 15, 26), 0.55); await m.moveTo(a.x, a.y - 0.25, { speed: 17, hop: 0.6, onStep: () => audio.tap(0.15) }); m.setPose('fielding'); return; }
    if (['support', 'fetch', 'carry'].includes(why) && one) {
      const c = why === 'support' ? null : this.focus((one.from.x + one.to.x) / 2, (one.from.y + one.to.y) / 2, 20, 42); if (c) this.s.to(c, 0.55); const G = this.d.group('move'); this.d.circle(G, one.from, one.player.S + 2, '#8fd3ff', 0.1); this.d.line(G, one.from, one.to, '#8fd3ff', 0.2, true); const t = label(`${dist(one.from, one.to).toFixed(1)}"`, { size: 1.1, color: '#cfeaff' }); t.position.copy(V(one.to.x, one.to.y, 4)); G.add(t);
    }
    this.hold();
    await Promise.all(list.map((o) => { const m = this.mini(o.player); m.setPose('running'); const a = o.runner ? this.bagXY(o.bag ?? (why === 'steal' ? [1, 2, 3].find((b) => same(BAG[b], o.to)) : 1)) : this.defXY(o.player) || o.to; return m.moveTo(a.x, a.y, { speed: why === 'walk' ? 8 : 14, onStep: () => audio.tap(0.14) }).then(() => { if (!o.runner) { m.setPose('fielding'); m.mode = 'ready'; } }); }));
    this.d.clear('move');
  }
  async on_hold({ player }) { await this.mini(player).bounce(0.25, 0.85); }

  // the duel
  async on_pitchSetup({ batter, pitcher }, g) { this.hud.cards(batter, pitcher, g); this.hud.rollHide(); this.s.clearDice(); this.hold(); const b = this.mini(batter); b.mode = 'bat'; b.setPose('batting'); b.face = 1; this.mini(pitcher).mode = 'ready'; this.d.clear(); this.s.blurTo = 1; await this.s.to(this.duelShot(), 0.75); }
  async on_announce({ swing, aim, adjust }) { const b = this.mini(this.g.batter); this.d.fan(aim); this.s.blurTo = 0.2; this.s.to(Stage.aim(0, 7, 27, 47, 0, 0.5), 0.6); b.hot = true; this.hud.callout(`${swing} toward ${sgn(aim)}°`, 'small', 1.1, adjust ? 'Chime bends the call' : 'The batter calls the shot'); audio.play('whoosh', { vol: 0.5 }); b.lunge(1, 0, 0.3); await this.s.wait(1.1); b.hot = false; }
  async on_reveal({ pitch, guess, right, batter, pitcher }) {
    const p = this.mini(pitcher), b = this.mini(batter); this.s.blurTo = 1; await this.s.to(this.duelShot(), 0.5); this.hud.reveal(pitch, guess, right);
    await this.s.wait(1.05 * Math.min(2, this.s.speed)); await this.s.tween(0.4, (k) => { p.bend = -0.5 * k; p.squash = 1 + 0.08 * k; }); audio.play('whoosh', { vol: 0.8, rate: pitch === 1 ? 1.2 : 0.85 });
    this.ballMode = 'anim'; const B = this.s.ballMesh, a = V(p.x, p.y - 0.4, 2.6), e = V(-0.15, 0.35, 1.45); this.s.trail.on = true; this.s.trail.color.set(pitch === 1 ? '#ff9a3d' : pitch === 2 ? '#b58bff' : '#7fd0ff');
    p.lunge(0, -1, 0.7, 0.3); p.bend = 0.5; this.s.tween(0.3, (k) => { p.bend = 0.5 * (1 - k); p.squash = 1; });
    await this.s.tween(pitch === 1 ? 0.38 : 0.55, (k) => { B.position.lerpVectors(a, e, k); if (pitch === 2) B.position.x += Math.sin(k * Math.PI) * 1.5; if (pitch === 3) B.position.y += Math.sin(k * Math.PI) * 0.9 - k * 0.35; else B.position.y += Math.sin(k * Math.PI) * 0.3; }, ease.lin);
    this.s.boost = 0.22; b.bend = -0.3; await this.s.wait(0.1); this.s.boost = 1; await this.s.wait(0.25); this.hud.revealHide();
  }
  async on_dice(q, g) {
    if (q.kind === 'contact' && q.dice) { await this.roll(q, g); const b = this.mini(q.player); b.bend = 0; this.s.trail.on = false; if (q.result === 'Contact') { audio.play('whoosh'); await b.lunge(1, 0.2, 0.6, 0.2); audio.play('bat', { vol: 1.3 }); this.s.sparks(V(-0.1, 0.4, 1.5), 34); this.s.shake(0.35); this.s.flash(0.3); } return; }
    if (['scoop', 'throw', 'tag', 'catch'].includes(q.kind)) { const m = this.mini(q.player); m.hot = true; if (!q.reroll && q.kind !== 'catch') { let sh = this.actorShot(q.player); if (q.target && q.kind === 'throw') { const a = this.mini(q.target), G = this.d.group('throw'), A = { x: m.x, y: m.y }, B = { x: a.x, y: a.y }; this.d.bands(G, A); this.d.line(G, A, B, '#ffe28a', 0.26, true); const dd = Math.hypot(A.x - B.x, A.y - B.y); sh = this.focus((A.x + B.x) / 2, (A.y + B.y) / 2, Math.max(19, dd * 1.35 + 10), 46); } this.s.to(sh, 0.5); await this.s.wait(0.3); } await this.roll(q, g); m.hot = false; return; }
    await this.roll(q, g);
  }
  async on_count({ what }, g) { const b = this.mini(g.batter); if (what === 'ball') { audio.play('glove', { vol: 0.9 }); this.hud.callout(g.balls >= 2 ? 'Ball two' : 'Ball one', 'good', 1.1, 'The dice came up 4 or less'); } else if (what === 'foul') { audio.play('bat', { vol: 0.7, rate: 1.25 }); this.hud.callout('Foul', 'bad', 1.1, g.strikes >= 2 ? 'A foul counts, even on the last strike' : 'Strike one'); const a = Math.random() < 0.5 ? -1 : 1; this.ballMode = 'anim'; const B = this.s.ballMesh, p = B.position.clone(); this.s.trail.on = true; await this.s.tween(0.7, (k) => { B.position.set(p.x + a * 17 * k, p.y + Math.sin(k * 2.3) * 9, p.z - 3 * k + 2); }, ease.lin); this.s.trail.on = false; } else { audio.play('whoosh'); b.lunge(1, 0, 0.5); audio.play('glove', { vol: 1.1, delay: 0.12 }); this.hud.callout(g.strikes >= 2 ? 'Strike two' : 'Strike one', 'bad', 1.1, 'Contact total of 5 or less'); } b.bend = 0; await this.s.wait(0.75); this.hold(); }
  async on_strikeout({ player }, g) { this.hud.callout('You\'re out', 'out', 1.3, 'Two strikes retire the batter'); audio.play('boo', { vol: 0.6 }); this.s.cheer = 0.6; this.quip('strikeout'); const m = this.mini(player); m.hit('#ff5a3c'); this.mini(g.fielder('P')).excite = 1; await m.bounce(0.4, 0.6); await this.s.wait(0.6); this.toDugout(player, g.off); }
  async on_walk() { this.quip('walk'); this.hud.callout('Walk', 'good', 1, 'Two balls. Forced runners advance'); await this.toOverview(0.7); }
  async on_angle({ steps, fair }) { this.s.blurTo = 0.15; this.s.clearDice(); this.hud.rollHide(); await this.s.to(Stage.aim(0, 7.5, 28, 52, 0, 0.5), 0.45); await this.d.swing(steps, fair); }

  // flight
  async on_flight({ kind, carry, angle, to, over }, g) {
    this.s.clearDice(); this.d.clear(); this.hud.rollHide(); this.ballMode = 'anim'; const B = this.s.ballMesh, a = V(0, 0.4, 1.5), T = this.s.trail; B.position.copy(a); T.pts = []; T.on = true; T.color.set(over && kind === 'fly' ? '#ffb13d' : '#fff2c4');
    const dir = V(Math.sin(angle * Math.PI / 180), Math.cos(angle * Math.PI / 180)), len = Math.min(carry, 30), q = angle * Math.PI / 180; audio.play('gasp', { vol: kind === 'fly' ? 0.5 : 0 });
    const end = V(to.x, to.y, 0.42), H = kind === 'fly' ? (over ? 17 : 9 + carry * 0.2) : kind === 'line' ? 2.6 : 0; this.s.blurTo = 0.7; const yaw = -angle * 0.35;
    const back = (b) => { const w = (angle + yaw) * Math.PI / 180, D = kind === 'ground' ? 15 : kind === 'line' ? 15 : 19, up = kind === 'fly' ? 4 + b.y * 0.35 : 8; const L = b.clone(); L.y *= kind === 'fly' ? 0.72 : 0.5; return { pos: new THREE.Vector3(b.x - Math.sin(w) * D, b.y * 0.4 + up + 2, b.z + Math.cos(w) * D), look: L, k: kind === 'fly' ? 4.5 : 6 }; };
    this.s.follow = () => back(B.position);
    const dur = kind === 'fly' ? 2.1 : kind === 'line' ? 0.85 : 1.15; let last = 0;
    await this.s.tween(dur, (k, t) => {
      if (kind === 'ground') { const e = 1 - (1 - t) ** 2.1; B.position.lerpVectors(a, end, e); const n = Math.abs(Math.cos(t * Math.PI * 4.5)) * (1 - t) ** 1.3 * 2.2; B.position.y = 0.42 + n; const s = Math.floor(t * 4.5 + 0.5); if (s !== last) { last = s; this.s.dust(B.position.x, -B.position.z, 8); audio.tap(0.25); } } else {
        // ease through the apex so a high fly hangs
        const e = kind === 'fly' ? t + Math.sin(t * Math.PI * 2) * 0.045 : t; B.position.lerpVectors(a, end, over && kind === 'fly' ? e * 0.93 : e); B.position.y = a.y + (end.y - a.y) * e + Math.sin((over && kind === 'fly' ? 0.82 : 1) * e * Math.PI) * H; this.s.boost = kind === 'fly' && t > 0.36 && t < 0.62 ? 0.55 : 1; }
    }, ease.lin);
    this.s.boost = 1; void dir; void len; void q;
    if (over && kind === 'fly') { this.hud.callout(`${carry}"`, 'small', 0.9, 'Over the 30" wall unless somebody robs it'); this.s.boost = 0.15; await this.s.wait(0.06); this.s.boost = 1; this.overAt = B.position.clone(); return; }
    this.s.follow = null; T.on = false; this.s.dust(to.x, to.y, 14); if (kind === 'line') audio.tap(0.5); this.ballAt.copy(end); this.ballMode = 'loose';
    this.s.blurTo = 0.3; this.d.mark(to); this.s.to(this.focus(to.x * 0.55, to.y * 0.55 + 1, 22 + carry * 0.75, 52), 0.6); const tuck = await this.d.tape(angle, dist(BAG[0], to), `${carry}" at ${sgn(angle)}°`); await this.s.wait(0.6); await tuck(); this.hud.update(g);
  }
  showReach(opts, pt) { const G = this.d.group('reach'); for (const o of opts) { const a = this.g.at(o.player); this.d.circle(G, a, o.reach, '#8fd3ff', 0.13); this.d.line(G, a, pt, '#8fd3ff', 0.18, true); const t = label(`${o.d.toFixed(1)}" of ${o.reach}"  G${o.tn}`, { size: 1.15, color: '#cfeaff' }); t.position.copy(V((a.x + pt.x) / 2 + 1.5, (a.y + pt.y) / 2, 3.6)); G.add(t); } }
  async on_catch({ player, ok, over }, g) {
    const m = this.mini(player), B = this.s.ballMesh; this.s.follow = null; this.d.clear('reach'); this.s.clearDice();
    if (over) { this.s.to(this.focus(m.x, m.y - 1, 15, 16), 0.2); if (ok) { m.jump(4.2, 0.9); const p = B.position.clone(); await this.s.tween(0.42, (k) => { B.position.lerpVectors(p, V(m.x + 0.6, m.y, 6.5), k); }, ease.lin); } else await m.jump(3.4, 0.6); }
    if (ok) { this.s.trail.on = false; this.ballMode = 'held'; audio.play('glove', { vol: 1.4 }); audio.play('cheer', { vol: 0.7 }); this.s.cheer = 0.9; m.excite = 1.2; this.s.sparks(m.head(0.6), 20, ['#fff', '#ffe28a']); this.hud.callout(over ? 'Robbed!' : 'Caught', 'good', 1.2, over ? `${player.name} takes it back off the wall` : player.name); await this.s.wait(0.9); } else { m.hit('#ff6a4a'); if (!over) { audio.play('gasp', { vol: 0.8 }); this.hud.callout('Dropped', 'bad', 0.9); this.s.dust(m.x, m.y, 12); await m.bounce(0.4, 0.7); } }
    void g;
  }
  async on_landed() { this.d.clear('reach'); this.hold(); }
  async on_homer({ player, angle, carry }, g) {
    const B = this.s.ballMesh, a = B.position.clone(), q = angle * Math.PI / 180, e = V(Math.sin(q) * 46, Math.cos(q) * 46, 13); this.ballMode = 'anim'; this.s.trail.on = true; this.s.follow = null; audio.play('homer', { vol: 1.2 }); audio.play('charge', { delay: 2.2, vol: 0.9 }); this.s.cheer = 2.2; this.s.cameraFlashes(40); this.s.blurTo = 0.2;
    this.s.to(Stage.aim(Math.sin(q) * 22, Math.cos(q) * 22 + 3, 31, 14, angle * 0.4, 7), 0.9); await this.s.tween(0.9, (k) => { B.position.lerpVectors(a, e, k); B.position.y += Math.sin(k * Math.PI) * 5; }, ease.lin); this.s.trail.on = false; B.visible = false;
    this.hud.callout('Home run', 'huge', 2.4, `${player.name}, ${carry} inches`); this.quip('homer'); const c = g.offTeam.club.colors; for (let i = 0; i < 7; i++) { const x = Math.sin(q) * 26 + (Math.random() - 0.5) * 34; this.s.firework(V(x, 31 + Math.random() * 5, 12 + Math.random() * 7), [c[0], c[1], '#ffd257', '#ffffff']); audio.tap(0.7); this.s.shake(0.12); await this.s.wait(0.26); } B.visible = true;
  }
  async on_trot({ players }, g) {
    this.toOverview(0.9); for (const m of this.minis.values()) if (m.side === g.off) m.excite = 2.5; this.ballMode = 'loose'; this.ballAt.copy(V(0, 8.5, 0.4));
    await Promise.all(players.map(async (p, i) => { const m = this.mini(p), from = p === g.batter || i === players.length - 1 ? 0 : this.nearBag(m); m.setPose('running'); m.mode = 'ready'; for (let b = from + 1; b <= 4; b++) await m.moveTo(this.bagXY(b).x, this.bagXY(b).y, { speed: 20, hop: 1 }); m.excite = 2; }));
  }
  nearBag(m) { let n = 0, d = 99; for (const b of [1, 2, 3]) { const q = Math.hypot(m.x - BAG[b].x, m.y - BAG[b].y); if (q < d) { d = q; n = b; } } return n; }
  async on_run({ player }, g) { const m = this.mini(player); this.s.cheer = 1.5; audio.play('cheer', { vol: 0.9 }); this.s.cameraFlashes(10); this.hud.callout('Run scores', 'good', 1.2, `${g.teams[0].club.name} ${g.score[0]}, ${g.teams[1].club.name} ${g.score[1]}`); this.s.sparks(m.head(0.5), 40, [g.offTeam.club.colors[0], '#ffe28a', '#fff']); for (const q of this.minis.values()) if (q.side === g.off) q.excite = 1.2; m.jump(1.6, 0.5); await this.s.wait(0.9); this.toDugout(player, g.off); }
  async on_runsErased({ n }) { this.hud.callout(`${n} run${n > 1 ? 's' : ''} erased`, 'out', 1.6, 'The third out was a force'); audio.play('boo'); await this.s.wait(1.5); }

  // live ball
  async on_beat({ beat }, g) { this.hud.rollHide(); this.s.clearDice(); this.d.clear('tape'); this.hud.beat(beat); this.hud.update(g); if (beat === 1 && g.alive().some((r) => r.base === 3)) audio.stomp(); this.s.blurTo = 0.45; this.hud.callout(`Beat ${beat}`, 'beat', 0.8, ['', 'Commit, fight, field, run', 'Flash, field, finish', 'One extra leg', 'Last beat'][beat]); await this.toOverview(0.65); this.s.blurTo = 0.45; }
  async on_commit({ runners }, g) { const G = this.d.group('legs'); for (const r of runners) { const m = this.mini(r.p); m.setPose('running'); m.mode = 'ready'; m.excite = 0.3; m.face = BAG[r.dest].x >= BAG[r.base].x ? 1 : -1; this.d.line(G, BAG[r.base], BAG[r.dest], r.forced ? '#ff8d6b' : '#ffe28a', 0.36, true); const t = label(r.forced ? 'Forced' : 'Runs', { size: 1.05, color: r.forced ? '#ffc0ab' : '#ffe9a8' }); t.position.copy(V((BAG[r.base].x + BAG[r.dest].x) / 2, (BAG[r.base].y + BAG[r.dest].y) / 2, 1.2)); G.add(t); } this.hud.update(g); await this.s.wait(0.65); }
  async on_sprints({ list, label: title, side }, g) {
    const dice = list.filter((o) => o.die); for (const o of list) this.mini(o.player).hot = true;
    if (dice.length) { const c = g.teams[side].club.colors; audio.play('dice'); const m = this.mini(list[0].player); this.hud.sprintStart(title, list); if (dice.length === 1) this.s.to(this.focus(m.x * 0.8, m.y * 0.8 + 2, 26, 46), 0.4); const L = dice.length === 1 ? { x: m.x * 0.8, y: m.y * 0.8 - 2.5 } : { x: 0, y: 5 }; await this.s.rollDice(dice.map((o) => o.die), { color: c[0], pip: new THREE.Color(c[0]).getHSL({}).l < 0.62 ? '#fbf1da' : '#1d1510', center: L, scale: dice.length === 1 ? 1.3 : 1.7, dir: side ? -1 : 1, onHit: () => audio.tap(0.16) }); }
    this.hud.sprintEnd(title, list); await this.s.wait(0.85); for (const o of list) this.mini(o.player).hot = false;
  }
  async on_flashBlocked({ runners }) { for (const r of runners) this.hud.log(`${r.p.name} cannot Flash. The ball is waiting.`); }
  async on_advance({ list, close }, g) {
    if (!list.length) return;
    this.s.clearDice(); this.hud.rollHide(); this.d.clear('legs'); if (close) { const b = BAG[list[0].dest]; this.s.to(this.focus(b.x, b.y, 14, 24, b.x > 2 ? -12 : b.x < -2 ? 12 : 4), 0.5); this.s.dimTo = 0.7; } else if (list.length > 1 || list[0].prog < 12) this.toOverview(0.5);
    await Promise.all(list.map(async (o) => { const m = this.mini(o.player), A = BAG[o.from], B = BAG[o.dest], t = o.prog >= 12 ? this.bagXY(o.dest) : { x: A.x + (B.x - A.x) * o.prog / 12, y: A.y + (B.y - A.y) * o.prog / 12 }; if (Math.hypot(m.x - t.x, m.y - t.y) < 0.1) return; m.setPose('running'); if (o.fast) this.s.dust(m.x, m.y, 14); await m.moveTo(t.x, t.y, { speed: o.fast ? 15 : 12, hop: close ? 0.35 : 0.7, onStep: () => audio.tap(0.2) }); if (o.prog >= 12) { this.s.dust(m.x, m.y, 18); } }));
    if (!close) this.s.dimTo = 1;
  }
  async on_safe({ player }, g) { const m = this.mini(player); m.mode = 'ready'; m.setPose('running'); this.s.dimTo = 1; this.hud.callout('Safe', 'good', 0.75, player.name); audio.play('clap', { vol: 0.5 }); this.s.cheer = Math.max(this.s.cheer, 0.5); m.excite = 0.7; await this.s.wait(0.45); void g; }
  async on_tag({ by, player, ok }) { const a = this.mini(by), b = this.mini(player); await a.lunge(b.x - a.x, b.y - a.y, 1, 0.2); audio.play('glove', { vol: 1.2 }); if (ok) { b.hit('#ff5a3c'); this.s.sparks(b.head(0.5), 16); } else { b.jump(1.1, 0.35); this.s.dust(b.x, b.y, 14); } await this.s.wait(0.25); }
  async on_force({ by, player, bag }) { const m = this.mini(by), b = BAG[bag]; this.s.clearDice(); this.hud.rollHide(); await this.s.to(this.focus(b.x, b.y, 15, 30), 0.4); await m.jump(0.9, 0.35); audio.tap(0.8); audio.play('glove', { vol: 0.8 }); this.s.dust(b.x, b.y, 20); this.s.shake(0.15); const G = this.d.group('bag'); this.d.circle(G, b, 1.6, '#ff8d6b', 0.35); void player; }
  async on_out({ player, how, bag }, g) { this.s.dimTo = 1; this.hud.callout('Out', 'out', 1.1, `${player.name}, ${how === 'force' ? `forced at ${BAG_NAME[bag]}` : how === 'tag' ? `tagged at ${BAG_NAME[bag]}` : how}`); audio.play(Math.random() < 0.5 ? 'boo' : 'cheer', { vol: 0.5 }); if (Math.random() < 0.35) this.quip('out'); const m = this.mini(player); if (how !== 'felled') { m.hit('#ff5a3c'); m.bounce(0.4, 0.62); } await this.s.wait(0.85); this.d.clear('bag'); if (how !== 'felled') this.toDugout(player, g.off); this.hud.update(g); }
  async on_scoop({ player, ok }, g) { const m = this.mini(player); this.s.clearDice(); this.hold(); if (ok) { audio.play('glove', { vol: 0.9 }); m.bounce(0.25, 0.78); this.hud.callout('Scooped', 'good', 0.6); } else { this.hud.callout('Bobbled', 'bad', 0.7); m.hit('#ff6a4a'); this.s.dust(m.x, m.y, 12); const b = this.ballAt.clone(); this.ballMode = 'anim'; await this.s.tween(0.4, (k) => { this.s.ballMesh.position.set(b.x, b.y + Math.sin(k * Math.PI) * 1.6, b.z); }, ease.lin); this.hold(); } await this.s.wait(0.35); void g; }
  async on_throw({ from, to, ok, pt, free }, g) {
    const a = this.mini(from), b = this.mini(to), B = this.s.ballMesh; this.s.clearDice(); this.hud.rollHide(); this.d.clear('throw'); a.face = b.x >= a.x ? 1 : -1; await this.s.tween(0.16, (k) => { a.bend = -a.face * 0.5 * k; }); audio.play('whoosh'); this.s.tween(0.2, (k) => { a.bend = a.face * 0.5 * (1 - k); });
    const s = V(a.x + a.face * 0.7, a.y, 2.5), e = ok ? V(b.x + 0.4, b.y, 1.9) : V(b.x, b.y, 2.8), d = s.distanceTo(e); this.ballMode = 'anim'; this.s.trail.on = true; this.s.trail.color.set('#dff3ff'); await this.s.tween(Math.max(0.22, d / 42), (k) => { B.position.lerpVectors(s, e, k); B.position.y += Math.sin(k * Math.PI) * d * 0.1; }, ease.lin);
    if (ok) { audio.play('glove', { vol: 1 }); this.s.trail.on = false; this.hold(); b.hit('#fff'); await b.bounce(0.2, 0.82); } else { b.jump(1.4, 0.4); audio.play('gasp', { vol: 0.7 }); this.hud.callout('Wild throw', 'bad', 0.9, 'Loose 3" beyond the receiver'); const f = V(pt.x, pt.y, 0.42); await this.s.tween(0.5, (k) => { B.position.lerpVectors(e, f, k); B.position.y += Math.abs(Math.cos(k * 6)) * (1 - k); }, ease.out); this.s.trail.on = false; this.s.dust(pt.x, pt.y, 10); this.hold(); } await this.s.wait(0.3); void free; void g;
  }
  async on_drop() { this.hold(); const p = this.ballAt; this.s.dust(p.x, -p.z, 8); audio.tap(0.4); await this.s.wait(0.2); }

  // fights
  async on_brawlStart({ init, target, bag }) {
    const a = this.mini(init), b = this.mini(target), B = BAG[bag]; this.hud.rollHide(); this.d.clear(); this.brawl = { a, b, ax: a.x, ay: a.y, bx: b.x, by: b.y }; this.hud.letterbox(true); this.s.dimTo = 0.34; this.s.blurTo = 1.5; this.s.nearClear = 0.84; this.s.cheer = 1.4; audio.play('boxbell', { vol: 0.9 }); audio.play('cheer', { vol: 0.8, delay: 0.3 }); this.quip('brawl');
    const s = a.x <= b.x ? -1 : 1; this.s.to(Stage.aim(B.x, B.y, 11.5, 15, B.x > 2 ? -14 : 12, 1.7), 0.7); this.hud.vs(init, target, this.g); a.mode = b.mode = 'ready'; await Promise.all([a.setPose('running'), b.setPose('fielding')]);
    await Promise.all([a.moveTo(B.x + s * 1.5, B.y, { hop: 0.3 }), b.moveTo(B.x - s * 1.5, B.y, { hop: 0.3 })]); a.face = -s; b.face = s; for (const m of [a, b]) m.excite = 0.4; await this.s.wait(0.8);
  }
  async on_brawlHit({ falls, result, init }) {
    const { a, b } = this.brawl; this.s.clearDice(); this.hud.rollHide(); const blow = async (x, y, heavy) => {
      const d = Math.sign(y.x - x.x) || 1, x0 = x.x, y0 = y.x, reach = Math.max(0.6, Math.abs(y.x - x.x) - 1.5);
      await this.s.tween(heavy ? 0.3 : 0.13, (k) => { x.x = x0 - d * (heavy ? 0.95 : 0.4) * k; x.lean = -d * (heavy ? 0.75 : 0.4) * k; x.squash = 1 - (heavy ? 0.16 : 0.08) * k; }, ease.out);
      const xa = x.x, la = x.lean; await this.s.tween(heavy ? 0.1 : 0.075, (k) => { x.x = xa + (x0 + d * reach - xa) * k; x.lean = la + (d * 0.95 - la) * k; x.squash = 1.06; x.h = Math.sin(k * Math.PI) * 0.25; }, ease.in);
      audio.play('punch', { vol: heavy ? 1.4 : 0.85 }); y.hit('#fff3dc', heavy ? 0.6 : 0.35); this.s.sparks(y.head(0.62), heavy ? 26 : 9); this.s.blood(y.head(0.62), heavy ? 95 : 10, new THREE.Vector3(d * 0.75, 0.25, 0)); this.s.shake(heavy ? 0.7 : 0.2);
      if (heavy) { this.s.flash(0.3); this.s.bleed(1.3); audio.play('crunch', { vol: 0.9 }); audio.play('blood', { vol: 1.2, delay: 0.05 }); this.s.boost = 0.1; y.bend = d * 0.9; await this.s.wait(0.035); this.s.boost = 1; }
      const kb = heavy ? 1.5 : 0.45; await this.s.tween(heavy ? 0.22 : 0.12, (k) => { y.x = y0 + d * kb * k; y.bend = d * (heavy ? 1.35 : 0.75) * (1 - k * 0.4); y.h = Math.sin(k * Math.PI) * (heavy ? 0.7 : 0.2); }, ease.out); if (heavy) this.s.dust(y.x, y.y, 12);
      const yb = y.bend, xb = x.x; await this.s.tween(heavy ? 0.2 : 0.12, (k) => { if (!heavy) y.x = y0 + d * kb * (1 - k); y.bend = yb * (1 - k); x.x = xb + (x0 - xb) * k; x.lean = d * 0.95 * (1 - k); x.squash = 1.06 - 0.06 * k; });
    };
    await blow(a, b); await blow(b, a); await blow(a, b); await blow(b, a);
    const lose = falls.map((p) => this.mini(p)); for (const m of lose) { const w = m === a ? b : a; await blow(w, m, true); } if (!lose.length) { await Promise.all([a.lunge(b.x - a.x, 0, 0.8, 0.3), b.lunge(a.x - b.x, 0, 0.8, 0.3)]); audio.play('punch', { vol: 0.6 }); }
    this.hud.callout(result, lose.length ? 'out' : 'small', 1.1, lose.length ? `${falls.map((p) => p.name).join(' and ')} down` : 'Nobody falls'); void init; await this.s.wait(0.3);
  }
  async on_fall({ player, by }) { const m = this.mini(player), w = this.mini(by); const dir = m.x >= w.x ? 1 : -1; audio.play('crunch', { vol: 0.5 }); await m.topple(dir); audio.play('punch', { vol: 0.7, rate: 0.7 }); this.s.decal(m.x + dir * 1.1, m.y - 0.2, 2.6); this.s.decal(m.x + dir * 2, m.y + 0.3, 1.5); this.s.blood(V(m.x + dir, m.y, 0.6), 30); w.excite = 1.1; audio.play('gasp', { vol: 0.8 }); await this.s.wait(0.35); }
  async on_injury({ player, status }) { const m = this.mini(player); this.hud.callout(status === 'dead' ? 'Dead' : status === 'ko' ? 'Knocked cold' : 'Broken', 'huge', 1.9, status === 'dead' ? 'Remove the miniature. Send flowers.' : status === 'ko' ? 'Out for the rest of the half' : 'Out for the game'); if (status === 'dead') { this.quip('dead'); this.s.bleed(2); this.s.blood(V(m.x, m.y, 1), 160); audio.play('blood', { vol: 1.3 }); } audio.play('boo', { vol: 0.8 }); await this.s.wait(1.6); m.fade(0, 0.8); m.casualty = true; }
  async on_brawlEnd() { const w = this.brawl; this.s.nearClear = 0.5; this.hud.letterbox(false); this.s.dimTo = 1; this.s.blurTo = 0.45; this.s.clearDice(); this.hud.rollHide(); if (w) { const back = (m) => { if (m.down || m.casualty) return null; const r = this.g.runners.find((q) => q.p === m.p), a = r ? this.bagXY(r.out ? 1 : r.base) : this.defXY(m.p); if (r?.out) return null; return m.moveTo(a.x, a.y).then(() => m.setPose(r ? 'running' : 'fielding')); }; await Promise.all([back(w.a), back(w.b)]); for (const m of [w.a, w.b]) if (m.down && this.g.runners.some((r) => r.p === m.p && r.out)) this.s.wait(1.4).then(() => { if (!m.casualty && !m.gone) m.rise().then(() => this.toDugout(m.p, m.side)); }); } await this.toOverview(0.7); }
  async on_stand({ player }) { await this.mini(player).rise(); }
  async on_substitute({ out, in: sub }) { const o = this.mini(out), m = this.mini(sub); o.hideRing = true; o.fade(0, 0.3); m.hideRing = false; await m.setPose('fielding'); this.hud.callout('Substitution', 'small', 1.2, `${sub.name} for ${out.name}`); await this.s.wait(0.9); }
  async on_rule({ side, name, text, flash }, g) { audio.play(flash ? 'clap' : 'bell', { vol: 0.5 }); this.hud.rule(name, text, g.teams[side].club); await this.s.wait(flash ? 0.7 : 1.25); }
  async on_bell({ side, why }, g) { audio.play('bell', { vol: 0.9 }); this.hud.rule('Brass bell', why, g.teams[side].club); this.hud.update(g); await this.s.wait(0.7); }
  async on_halfEnd({ why }, g) { this.d.clear(); this.hud.beat(0); audio.play('organ', { vol: 0.7 }); this.hud.callout('Change sides', 'inning', 1.5, why); await this.toOverview(0.8); await this.s.wait(0.9); for (const m of this.minis.values()) if (m.p.status === 'ok') { m.mat.uniforms.op.value = 1; m.casualty = false; } void g; }
  async on_shootout() { this.hud.callout('Shootout', 'huge', 2, 'Drive at 0°. Ground 1, line 2, fly 3'); await this.s.wait(2); }
  async on_matchEnd({ winner }, g) { audio.play('homer', { vol: 1 }); audio.play('organ', { vol: 0.8, delay: 4 }); this.s.cheer = 3; this.s.lift.ty = innerHeight * 0.12; await this.toOverview(0.8);
    if (winner >= 0) { // the winners mob the mound, the losers trudge off
      let i = 0; for (const [s, t] of g.teams.entries()) for (const p of t.players) { if (p.status !== 'ok') continue; const m = this.mini(p); if (m.down) m.rise(); if (s !== winner) { this.toDugout(p, s); continue; } const a = i * 2.4, r = 1.1 + Math.sqrt(i) * 1.25; i++; this.toField(p, { x: Math.cos(a) * r, y: 8.6 + Math.sin(a) * r * 0.8 }, 'running', { run: true, speed: 13 }).then(() => { m.excite = 9; }); }
      this.s.to(this.focus(0, 9, 31, 36), 1.4);
    }
    if (winner >= 0) { const c = g.teams[winner].club.colors; this.s.confetti([c[0], c[1], c[3], '#ffffff'], 420); for (const m of this.minis.values()) if (m.side === winner) m.excite = 8; } this.hud.matchEnd(winner, g); for (let i = 0; i < 6 && winner >= 0; i++) { this.s.firework(V((Math.random() - 0.5) * 40, 32, 13 + Math.random() * 6), ['#ffd257', g.teams[winner].club.colors[0], '#fff']); await this.s.wait(0.4); } }
}
export { PITCH, ray };
