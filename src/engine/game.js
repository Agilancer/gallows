// Gallows Diamond rules engine. Headless: talks to the outside through
//   io.fx(name, data)          awaited presentation events
//   coaches[side].ask(request) awaited decisions
// Page references (R9 etc.) point at the Rulebook.
import { buildTeam, makeLocal, POSTS, MOBILE_POSTS, POST_XY } from '../data/teams.js';

export const BAG = [{ x: 0, y: 0 }, { x: 8.49, y: 8.49 }, { x: 0, y: 16.97 }, { x: -8.49, y: 8.49 }, { x: 0, y: 0 }];
export const BAG_NAME = ['home', 'first', 'second', 'third', 'home'];
export const PITCH = { 1: 'Smoke', 2: 'Crook', 3: 'Sinker' };
export const DRIFT = [0, -15, -10, -5, 5, 10, 15];
export const FENCE = 30;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const same = (a, b) => dist(a, b) < 0.03;
export const ray = (deg, r) => ({ x: Math.sin(deg * Math.PI / 180) * r, y: Math.cos(deg * Math.PI / 180) * r });
export const isFair = (p, e = 0.02) => p.y >= Math.abs(p.x) - e && Math.hypot(p.x, p.y) <= FENCE + e;
export const sgn = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
/** Chance that 2D6 meets or beats n. */
export const p2d6 = (n) => { let c = 0; for (let a = 1; a < 7; a++) for (let b = 1; b < 7; b++) if (a + b >= n) c++; return c / 36; };

export function clampFair(p) {
  let { x, y } = p;
  if (y < Math.abs(x)) { const s = Math.sign(x) || 1; const m = Math.max(0, (Math.abs(x) + y) / 2); x = s * m; y = m; }
  const r = Math.hypot(x, y);
  if (r > FENCE) { x *= FENCE / r; y *= FENCE / r; }
  return { x, y };
}
export function stepToward(a, b, max) {
  const d = dist(a, b);
  if (d <= max || d === 0) return { x: b.x, y: b.y };
  return { x: a.x + (b.x - a.x) * max / d, y: a.y + (b.y - a.y) * max / d };
}
export const throwTN = (d) => (d <= 4 + 1e-6 ? 0 : d <= 14 + 1e-6 ? 10 : d <= 24 + 1e-6 ? 12 : d <= 32 + 1e-6 ? 14 : null);

export class AbortGame extends Error {}

export class Game {
  constructor({ visitor, home, coaches, io, rng, options = {} }) {
    this.teams = [visitor, home].map((t) => (t.players ? t : buildTeam(t.club, t.lineup)));
    this.coaches = coaches;
    this.io = io;
    this.rng = rng || Math.random;
    this.options = { steals: false, shootout: false, innings: 3, ...options };
    this.queue = []; // scripted dice for the tutorial
    this.score = [0, 0];
    this.line = [[], []];
    this.hits = [0, 0];
    this.casualties = [0, 0];
    this.inning = 1; this.half = 0; this.outs = 0; this.pa = 0; this.balls = 0; this.strikes = 0;
    this.bells = [2, 2]; this.bellUsedPA = [false, false];
    this.bases = [null, null, null, null];
    this.pos = new Map();
    this.down = new Set();
    this.ball = { x: 0, y: 8.5, holder: null };
    this.runners = [];
    this.batter = null;
    this.beat = 0;
    this.log = [];
    this.aborted = false;
  }

  get off() { return this.half; }
  get def() { return 1 - this.half; }
  get offTeam() { return this.teams[this.off]; }
  get defTeam() { return this.teams[this.def]; }
  fielder(post) { return this.defTeam.players.find((p) => p.post === post); }
  get fielders() { return POSTS.map((p) => this.fielder(p)).filter(Boolean); }
  get standing() { return this.fielders.filter((p) => !this.down.has(p.id)); }
  at(p) { return this.pos.get(p.id); }
  on(p, bag) { const a = this.at(p); return !!a && same(a, BAG[bag]); }
  sideOf(p) { return this.teams[0].players.includes(p) ? 0 : 1; }

  // ---- io -------------------------------------------------------------
  async fx(name, data = {}) {
    if (this.aborted) throw new AbortGame();
    await this.io.fx(name, data, this);
    if (this.aborted) throw new AbortGame();
  }
  async ask(side, req) {
    if (this.aborted) throw new AbortGame();
    const r = await this.coaches[side].ask({ side, ...req }, this);
    if (this.aborted) throw new AbortGame();
    return r;
  }
  async say(text, cls = '') { this.log.push(text); await this.fx('log', { text, cls }); }
  /** Yes/no choice. `suggest` is what a sensible coach would do. */
  confirm(side, key, title, text, suggest, extra = {}) {
    return this.ask(side, { type: 'confirm', key, title, text, suggest, minor: true, ...extra });
  }
  d6() { return this.queue.length ? this.queue.shift() : 1 + Math.floor(this.rng() * 6); }
  d(n) { return Array.from({ length: n }, () => this.d6()); }

  useClub(side, per = 'Half') { this.teams[side][`used${per}`].club = true; }
  hasClub(side, key) { const t = this.teams[side]; return t.club.rule.key === key && !t.usedHalf.club && !this.options.basic; }
  has(p, skill) { return !this.options.basic && p.skill === skill; }
  kit(p, item) { return !this.options.basic && p.gear.includes(item); }
  canBell(side) { return this.bells[side] > 0 && !this.bellUsedPA[side]; }
  async spendBell(side, why) {
    this.bells[side]--; this.bellUsedPA[side] = true;
    await this.fx('bell', { side, why });
  }

  // ---- checks -----------------------------------------------------------
  /** 2D6 + mods vs TN with bell reroll and an optional miss-by-one club rule. */
  async check({ side, player, mods, tn, label, kind, rescue, target, noBell }) {
    mods = mods.filter((m) => m.v);
    const bonus = mods.reduce((s, m) => s + m.v, 0);
    let dice = this.d(2);
    let total = dice[0] + dice[1] + bonus;
    await this.fx('dice', { kind, side, player, dice: [...dice], mods, total, tn, ok: total >= tn, label, target });
    const canRescue = () => total === tn - 1 && rescue && this.hasClub(side, rescue);
    const tryRescue = async () => {
      if (canRescue()) {
        const rule = this.teams[side].club.rule;
        if (await this.confirm(side, rescue, rule.name, `Missed by one. ${rule.text}`, true)) {
          this.useClub(side); total = tn;
          await this.fx('rule', { side, name: rule.name, text: 'A miss by one becomes a success.' });
        }
      }
    };
    // R18: permitted rerolls first, post-roll adjustments after.
    if (total < tn && !noBell && this.canBell(side)) {
      const i = dice[0] <= dice[1] ? 0 : 1;
      const need = tn - bonus - dice[1 - i];
      const p = need > 6 ? 0 : need <= 1 ? 1 : (7 - need) / 6;
      if (p > 0 && await this.ask(side, { type: 'confirm', key: 'bell', title: 'Second wind', player,
        text: `${label} failed, ${total} against ${tn}. Spend a bell to reroll the ${dice[i]}? ${Math.round(p * 100)}% to save it.${canRescue() ? ` ${this.teams[side].club.rule.name} can save it without a bell.` : ''}`,
        yes: 'Ring the bell', no: 'Let it go', suggest: p >= 0.33 && !canRescue() })) {
        await this.spendBell(side, 'Second wind');
        dice[i] = this.d6();
        total = dice[0] + dice[1] + bonus;
        await this.fx('dice', { kind, side, player, dice: [...dice], reroll: i, mods, total, tn, ok: total >= tn, label: `${label} (reroll)`, target });
      }
    }
    if (total < tn) await tryRescue();
    return { ok: total >= tn, total, dice };
  }

  // ---- match flow (R8) ----------------------------------------------------
  async play() {
    this.resetDefense();
    await this.fx('matchStart');
    for (this.inning = 1; this.inning <= this.options.innings; this.inning++) {
      for (this.half = 0; this.half < 2; this.half++) await this.playHalf();
    }
    this.inning = this.options.innings; this.half = 1;
    if (this.score[0] === this.score[1] && this.options.shootout) await this.shootout();
    const w = this.score[0] === this.score[1] ? (this.shootWinner ?? -1) : this.score[0] > this.score[1] ? 0 : 1;
    await this.fx('matchEnd', { winner: w });
    return w;
  }

  startHalf() {
    this.outs = 0; this.pa = 0; this.balls = 0; this.strikes = 0; this.beat = 0;
    this.bases = [null, null, null, null]; this.runners = []; this.batter = null;
    this.bells = [2, 2]; this.bellUsedPA = [false, false];
    this.line[this.half][this.inning - 1] = 0;
    for (const t of this.teams) {
      t.usedHalf = {};
      for (const p of t.players) { p.usedHalf = {}; if (p.status === 'ko') p.status = 'ok'; }
      this.refreshBench(t);
    }
    this.resetDefense();
  }

  async playHalf() {
    this.startHalf();
    for (const s of [0, 1]) await this.restoreStarters(s);
    this.resetDefense();
    await this.fx('halfStart');
    if (this.inning === this.options.innings && this.options.debtor !== false) {
      const t = this.offTeam;
      const debtor = t.order[(t.pointer + 9) % 10];
      this.bases[2] = debtor;
      await this.fx('debtor', { player: debtor });
      await this.say(`${debtor.name} starts on second as the debtor.`);
    }
    while (this.outs < 3 && this.pa < 7) await this.playPA();
    const why = this.outs >= 3 ? 'Three outs.' : 'Seven appearances. The umpire has a train to catch.';
    this.bases = [null, null, null, null]; this.runners = [];
    await this.fx('halfEnd', { why });
  }

  resetDefense() {
    this.down = new Set(); this.pos = new Map(); this.runners = [];
    for (const p of this.defTeam.players) if (p.post) { const [x, y] = POST_XY[p.post]; this.pos.set(p.id, { x, y }); }
    const pit = this.fielder('P');
    this.ball = { x: 0, y: 8.5, holder: pit };
    this.batter = null; this.beat = 0;
  }

  // ---- replacements (R18) -----------------------------------------------
  refreshBench(t) { t.bench = t.players.filter((p) => !p.post && p.status === 'ok' && !p.local); }
  async restoreStarters(side) {
    // A replacement stays until changed. The coach may swap a recovered starter back between halves.
    const t = this.teams[side];
    for (const p of t.players) {
      if (p.status !== 'ok' || p.post || !POSTS.includes(p.jersey)) continue;
      const cur = t.players.find((q) => q.post === p.jersey);
      if (cur && await this.confirm(side, 'recover', `${p.name} is back on their feet`, `Return them at ${p.jersey} in place of ${cur.name}?`, true, { yes: 'Put them back', no: 'Leave it' })) { p.post = cur.post; p.slot = cur.slot; cur.post = null; cur.slot = -1; t.order[p.slot] = p; }
    }
    this.refreshBench(t);
  }
  async replaceCasualties() {
    for (const t of this.teams) {
      for (const p of [...t.players]) {
        if (p.status === 'ok' || !p.post) continue;
        const fit = t.players.filter((q) => !q.post && q.status === 'ok' && !q.local);
        const sub = fit.find((q) => q.code === p.code) || fit[0] || makeLocal(t);
        sub.post = p.post; sub.slot = p.slot; t.order[p.slot] = sub; p.post = null; p.slot = -1;
        if (t === this.defTeam) { const [x, y] = POST_XY[sub.post]; this.pos.set(sub.id, { x, y }); this.pos.delete(p.id); if (this.ball.holder === p) this.ball.holder = sub; }
        for (const b of [1, 2, 3]) if (this.bases[b] === p) this.bases[b] = sub;
        t.bench = t.players.filter((q) => !q.post && q.status === 'ok' && !q.local);
        await this.fx('substitute', { out: p, in: sub, team: t });
        await this.say(`${sub.name} takes over at ${sub.post} for ${p.name}.`);
      }
    }
  }

  // ---- plate appearance ----------------------------------------------------
  async playPA() {
    const t = this.offTeam;
    this.pa++; this.balls = 0; this.strikes = 0; this.lastPitch = null; this.playRuns = 0;
    this.bellUsedPA = [false, false]; this.omen = null;
    this.resetDefense();
    this.batter = t.order[t.pointer];
    await this.fx('paStart', { batter: this.batter });
    await this.shiftStep();
    if (this.options.steals && await this.stealStep()) { if (this.outs >= 3) return; }
    const r = await this.duel();
    if (r.kind === 'hit') await this.resolveHit(r);
    for (const id of [...this.down]) this.down.delete(id);
    await this.fx('paEnd');
    t.pointer = (t.pointer + 1) % 10;
    await this.replaceCasualties();
    if (this.options.scripted) return;
  }

  async shiftStep() {
    if (this.options.noShift) return;
    const side = this.def;
    const moves = await this.ask(side, { type: 'shift', max: 2, range: 2, bell: this.canBell(side) });
    if (!moves || !moves.length) return;
    const legal = [];
    for (const m of moves) {
      const p = this.fielder(m.post);
      if (!p || !MOBILE_POSTS.includes(m.post) || legal.some((l) => l.p === p)) continue;
      const from = this.at(p); const to = clampFair(stepToward(from, m, 2));
      if (dist(from, to) < 0.05) continue;
      if (legal.length >= 2) { if (legal.length >= 3 || !this.canBell(side)) continue; await this.spendBell(side, 'Double shift'); }
      legal.push({ p, from, to });
    }
    for (const m of legal) this.pos.set(m.p.id, m.to);
    if (legal.length) {
      await this.fx('moves', { list: legal.map((m) => ({ player: m.p, from: m.from, to: m.to })), why: 'shift' });
      await this.say(`${this.defTeam.club.name} shift ${legal.map((m) => m.p.post).join(' and ')}.`);
    }
  }

  async stealStep() {
    const team = this.offTeam;
    if (team.usedHalf.steal) return false;
    const opts = [2, 1].filter((b) => this.bases[b] && !this.bases[b + 1]).map((b) => ({ base: b, player: this.bases[b] }));
    if (!opts.length) return false;
    const pick = await this.ask(this.off, { type: 'steal', options: opts });
    if (pick == null) return false;
    const { base, player } = opts[pick] || opts[0];
    team.usedHalf.steal = true;
    const cover = await this.ask(this.def, { type: 'stealDefense', player, base });
    const guard = this.standing.find((p) => this.on(p, base + 1));
    const th = player.S; // R23: plain Speed, no sprint bonuses
    const die = this.d6(); const pass = die <= th;
    await this.fx('sprints', { list: [{ player, die, th, ok: pass }], label: 'Steal attempt', side: this.off });
    if (cover) { this.balls++; await this.say('Cover is on. The batter takes a ball.'); }
    let out = false;
    if (guard && (cover || !pass)) {
      await this.fx('moves', { list: [{ player, from: BAG[base], to: BAG[base + 1], runner: true }], why: 'steal' });
      const r = await this.check({ side: this.def, player: guard, kind: 'tag', label: `${guard.name} tag`, tn: 10, rescue: 'closeTolerances', noBell: true,
        mods: [{ n: 'Glove', v: guard.G }, { n: 'Clamp', v: this.has(guard, 'Clamp') ? 1 : 0 }, { n: 'Gaff', v: this.kit(guard, 'Gaff') ? 1 : 0 }, { n: 'Fast thief', v: pass ? -1 : 0 }] });
      out = r.ok;
    } else await this.fx('moves', { list: [{ player, from: BAG[base], to: BAG[base + 1], runner: true }], why: 'steal' });
    this.bases[base] = null;
    if (out) { this.outs++; await this.fx('out', { player, how: 'caught stealing', bag: base + 1 }); await this.say(`${player.name} is caught stealing.`); }
    else { this.bases[base + 1] = player; await this.fx('safe', { player, bag: base + 1 }); await this.say(`${player.name} steals ${BAG_NAME[base + 1]}.`); }
    return true;
  }

  // ---- the duel (R9) ------------------------------------------------------
  async duel() {
    const off = this.off, def = this.def, bat = this.batter;
    const pit = this.fielder('P');
    this.ball = { ...BAG[0], x: 0, y: 8.5, holder: pit };
    for (let guard = 0; guard < 60; guard++) {
      if (this.balls >= 2) { await this.walk(); return { kind: 'walk' }; }
      this.ball = { x: this.at(pit).x, y: this.at(pit).y, holder: pit };
      await this.fx('pitchSetup', { batter: bat, pitcher: pit });
      if (this.has(bat, 'Portent') && !bat.usedGame.Portent) {
        const f = await this.ask(off, { type: 'choice', key: 'Portent', title: 'Portent', minor: true, text: 'Secretly write a drift face. If the batter rolls it, choose any drift instead. Once per game.',
          options: [{ label: 'Not now', value: 0 }, ...[1, 2, 3, 4, 5, 6].map((v) => ({ label: `${v} (${sgn(DRIFT[v])}°)`, value: v }))], suggest: 1 + Math.floor(Math.random() * 6) });
        if (f) { bat.usedGame.Portent = true; this.omen = f; }
      }
      const legal = [1, 2, 3].filter((n) => n !== this.lastPitch);
      const call = await this.ask(off, { type: 'announce', batter: bat, pitcher: pit, legal });
      let aim = Math.max(-35, Math.min(35, Math.round(call.aim / 5) * 5)) || 0;
      const swing = ['Tap', 'Drive', 'Loft'].includes(call.swing) ? call.swing : 'Drive';
      this.call = { swing, aim };
      await this.fx('announce', { swing, aim, batter: bat });
      let pitch = await this.ask(def, { type: 'pitch', legal, swing, aim, batter: bat, pitcher: pit });
      if (!legal.includes(pitch)) pitch = legal[0];
      let paint = false;
      if (pitch === 2 && this.has(pit, 'Paint') && !pit.usedGame.Paint) {
        paint = await this.confirm(def, 'Paint', 'Paint', 'Declare Paint? A misread Crook pushes 10° instead of 5°. Once per game.', Math.abs(aim) >= 20, { secret: true });
        if (paint) pit.usedGame.Paint = true;
      }
      const guess = await this.ask(off, { type: 'guess', legal, swing, aim, batter: bat, pitcher: pit });
      const right = guess === pitch;
      this.lastPitch = pitch;
      await this.fx('reveal', { pitch, guess, right, batter: bat, pitcher: pit });
      if (right && this.has(bat, 'Chime') && !bat.usedHalf.Chime) {
        const n = await this.ask(off, { type: 'choice', key: 'Chime', title: 'Chime', minor: true, text: `Correct read. Nudge the ${sgn(aim)}° aim by 5°?`,
          options: [{ label: 'Hold', value: 0 }, { label: '5° left', value: -5 }, { label: '5° right', value: 5 }], suggest: 0 });
        if (n && Math.abs(aim + n) <= 35) { bat.usedHalf.Chime = true; aim += n; this.call.aim = aim; await this.fx('announce', { swing, aim, batter: bat, adjust: true }); }
      }
      const pow = { pitch, right, swing, aim, paint };
      const out = await this.contact(pow, bat, pit);
      if (out === 'strikeout') return { kind: 'out' };
      if (out && out.kind) return out;
    }
    return { kind: 'out' };
  }

  async contact(pow, bat, pit) {
    const { pitch, right, swing } = pow;
    const mods = [
      { n: `Bat ${bat.B} v Arm ${pit.A}`, v: Math.sign(bat.B - pit.A) },
      { n: right ? 'Read it' : 'Fooled', v: right ? 2 : -1 },
      { n: swing, v: swing === 'Tap' ? 1 : swing === 'Loft' ? -1 : 0 },
    ].filter((m) => m.v);
    const bonus = mods.reduce((s, m) => s + m.v, 0);
    const show = (dice, label) => {
      const n = dice[0] + dice[1], c = n + bonus;
      const result = n <= 4 ? 'Ball' : c <= 5 ? 'Strike' : c === 6 ? 'Foul' : 'Contact';
      return this.fx('dice', { kind: 'contact', side: this.off, player: bat, dice: [...dice], mods: n <= 4 ? [] : mods, total: n <= 4 ? n : c, result, ok: n > 4 && c >= 7, label,
        flight: result === 'Contact' ? { ground: swing === 'Loft' ? 'Grounder. A Loft needs 9 to fly' : 'Grounder', line: 'Line drive', fly: 'Fly ball' }[this.flightKind(swing, c)] : null });
    };
    let dice = this.d(2);
    await show(dice, 'Contact');
    if (dice[0] + dice[1] === 5 && this.hasClub(this.off, 'burningQuestion')) {
      if (await this.confirm(this.off, 'burningQuestion', 'Burning Question', 'A natural 5. Reroll both dice before modifiers?', 5 + bonus < 7)) {
        this.useClub(this.off);
        await this.fx('rule', { side: this.off, name: 'Burning Question', text: 'Both contact dice go again.' });
        dice = this.d(2); await show(dice, 'Contact (reroll)');
      }
    }
    const nat = dice[0] + dice[1];
    if (nat <= 4) {
      this.balls++; await this.fx('count', { what: 'ball' });
      await this.say(`Ball ${this.balls}. ${PITCH[pitch]} misses the plate.`);
      return null;
    }
    const contact = nat + bonus;
    if (contact <= 6) return this.strike(contact <= 5 ? 'strike' : 'foul', pitch);

    if (pitch === 1 && !right && swing !== 'Tap' && this.has(pit, 'Pin') && !pit.usedGame.Pin && await this.confirm(this.def, 'Pin', 'Pin', 'Cancel the +2" Smoke carry after the wrong guess? Once per game.', this.flightKind(swing, contact) !== 'ground')) {
      pit.usedGame.Pin = true; pow.pinned = true; await this.fx('rule', { side: this.def, name: 'Pin', text: 'Smoke carry cancelled.' });
    }
    // drift and ray (R10)
    const computed = await this.drift(pow, bat);
    if (Math.abs(computed.angle) > 45) return this.strike('foul', pitch, computed);
    return { kind: 'hit', contact, angle: computed.angle, ...pow };
  }

  async drift(pow, bat) {
    const { pitch, right, aim, paint } = pow;
    const steps = (face, push) => {
      const list = [{ n: 'Aim', v: aim, at: aim }];
      let a = aim + DRIFT[face];
      list.push({ n: `Drift ${face}`, v: DRIFT[face], at: a });
      if (push) { const v = (a < 0 ? -1 : 1) * push; a += v; list.push({ n: 'Crook', v, at: a }); }
      return { a, list };
    };
    const correct = async (o, final) => {
      const pull = (n, v) => { const d = -Math.sign(o.a) * v; o.a += d; o.list.push({ n, v: d, at: o.a }); };
      if (Math.abs(o.a) > 45 && this.has(bat, 'Hook')) pull('Hook', 5);
      if (Math.abs(o.a) > 45 && this.hasClub(this.off, 'smugglersTurn') && Math.abs(o.a) <= 55 + (this.kit(bat, 'Needle') ? 5 : 0)) {
        if (await this.confirm(this.off, 'smugglersTurn', "Smuggler's Turn", `The ray is foul at ${sgn(o.a)}°. Turn it 10° toward center?`, true)) {
          this.useClub(this.off); await this.fx('rule', { side: this.off, name: "Smuggler's Turn", text: 'The ray bends 10° back into play.' }); pull("Smuggler's Turn", 10);
        }
      }
      if (Math.abs(o.a) > 45 && this.kit(bat, 'Needle')) pull('Needle bat', 5);
      return o;
    };
    const push = pitch === 2 && !right ? (paint ? 10 : 5) : 0;
    let face = this.d6();
    await this.fx('dice', { kind: 'drift', side: this.off, player: bat, dice: [face], drift: true, label: 'Drift', result: `${sgn(DRIFT[face])}°`, ok: true });
    if (this.omen) {
      if (this.omen === face) {
        await this.fx('rule', { side: this.off, name: 'Portent', text: `The Oracle wrote ${face}. Choose any drift.` });
        face = await this.ask(this.off, { type: 'choice', key: 'PortentPick', title: 'Portent fulfilled', text: 'Choose any drift face.', options: [1, 2, 3, 4, 5, 6].map((v) => ({ label: `${v} (${sgn(DRIFT[v])}°)`, value: v })), suggest: aim > 0 ? 3 : 4 }) || face;
      }
      this.omen = null;
    }
    let o = await correct(steps(face, push));
    await this.fx('angle', { steps: o.list, angle: o.a, fair: Math.abs(o.a) <= 45 });
    if (Math.abs(o.a) > 45 && this.strikes === 1 && this.hasClub(this.off, 'secondOmen')) {
      if (await this.confirm(this.off, 'secondOmen', 'Second Omen', 'That foul would end the appearance. Reroll drift, ignoring Crook?', true)) {
        this.useClub(this.off); await this.fx('rule', { side: this.off, name: 'Second Omen', text: 'Yesterday will be played again.' });
        face = this.d6();
        await this.fx('dice', { kind: 'drift', side: this.off, player: bat, dice: [face], drift: true, label: 'Drift (omen)', result: `${sgn(DRIFT[face])}°`, ok: true });
        o = await correct(steps(face, 0));
        await this.fx('angle', { steps: o.list, angle: o.a, fair: Math.abs(o.a) <= 45 });
      }
    }
    return { angle: o.a };
  }

  async strike(kind, pitch, ray) {
    this.strikes++;
    await this.fx('count', { what: kind, pitch, angle: ray?.angle });
    if (this.strikes >= 2) {
      this.outs++;
      await this.fx('strikeout', { player: this.batter, kind });
      await this.say(`${this.batter.name} ${kind === 'foul' ? 'fouls out' : 'strikes out'}. ${this.outs} out.`, 'out');
      return 'strikeout';
    }
    await this.say(kind === 'foul' ? 'Foul. Strike one.' : `Strike one on the ${PITCH[pitch]}.`);
    return null;
  }

  async walk() {
    const moves = []; const push = [];
    let b = 1; while (b < 4 && this.bases[b]) { push.push(b); b++; }
    for (const from of push.reverse()) {
      const r = this.bases[from]; this.bases[from] = null;
      moves.push({ player: r, from: BAG[from], to: BAG[from + 1], runner: true, bag: from + 1 });
      if (from < 3) this.bases[from + 1] = r;
    }
    moves.push({ player: this.batter, from: BAG[0], to: BAG[1], runner: true, bag: 1 });
    this.bases[1] = this.batter;
    const b4 = this.batter; this.batter = null;
    await this.fx('walk', { player: b4 });
    await this.fx('moves', { list: moves, why: 'walk' });
    await this.say(`${b4.name} walks.`);
    for (const m of moves) if (m.bag === 4) await this.scoreRun(m.player);
  }

  async scoreRun(p) {
    this.score[this.off]++; this.playRuns++;
    this.line[this.half][this.inning - 1]++;
    await this.fx('run', { player: p });
    await this.say(`${p.name} scores.`, 'run');
    for (const r of this.runners) {
      if (r.p !== p && !r.out && !r.scored && this.has(r.p, 'Thirst') && !r.p.usedHalf.Thirst) { r.p.usedHalf.Thirst = true; r.thirst = 1; }
    }
  }
  eraseRuns() { this.score[this.off] -= this.playRuns; this.line[this.half][this.inning - 1] -= this.playRuns; const n = this.playRuns; this.playRuns = 0; return n; }

  // ---- flight (R10-11) ------------------------------------------------------
  flightKind(swing, contact) {
    if (swing === 'Tap' || contact <= 8) return 'ground';
    if (swing === 'Loft' || contact >= 11) return 'fly';
    return 'line';
  }
  async resolveHit(h) {
    const bat = this.batter, pit = this.fielder('P');
    const kind = this.flightKind(h.swing, h.contact);
    const mods = []; let nd = 1;
    if (h.swing === 'Tap') mods.push({ n: 'Tap', v: 4 });
    else {
      mods.push({ n: kind === 'ground' ? 'Ground' : kind === 'line' ? 'Line' : h.swing === 'Loft' ? 'Loft fly' : 'Fly', v: kind === 'ground' ? 7 : kind === 'line' ? 15 : h.swing === 'Loft' ? 18 : 17 });
      mods.push({ n: 'Power', v: bat.P });
      const pm = h.pitch === 1 ? (h.pinned ? 0 : 2) : h.pitch === 3 ? -2 : 0;
      if (pm) mods.push({ n: PITCH[h.pitch], v: pm });
      if (kind === 'fly') {
        nd = 2;
        if (this.kit(bat, 'Kiln')) mods.push({ n: 'Kiln bat', v: 1 });
        if (this.has(bat, 'Wallop')) mods.push({ n: 'Wallop', v: 1 });
      }
    }
    const base = mods.reduce((s, m) => s + m.v, 0);
    let dice;
    if (h.swing === 'Tap' && this.kit(bat, 'Bell') && !bat.usedGame.Bell
      && await this.confirm(this.off, 'BellBat', 'Bell bat', 'Roll two Tap distance dice and choose one? Once per game.', true)) {
      bat.usedGame.Bell = true;
      const two = this.d(2);
      await this.fx('dice', { kind: 'distance', side: this.off, player: bat, dice: two, mods, total: null, result: 'Choose one', label: 'Bell bat', ok: true });
      const v = await this.ask(this.off, { type: 'choice', key: 'BellPick', title: 'Bell bat', text: 'Keep which distance die?', options: two.map((d) => ({ label: `${d} (${4 + d}")`, value: d })), suggest: Math.min(...two) });
      dice = [two.includes(v) ? v : two[0]];
    } else {
      dice = this.d(nd);
      await this.fx('dice', { kind: 'distance', side: this.off, player: bat, dice, mods, total: Math.max(1, base + dice.reduce((a, b) => a + b, 0)), unit: '"', label: 'Distance', ok: true });
    }
    let carry = Math.max(1, base + dice.reduce((a, b) => a + b, 0));
    const end = () => ray(h.angle, Math.min(carry, FENCE));
    if (kind === 'fly' && this.has(bat, 'Sermon') && !bat.usedGame.Sermon) {
      const cur = this.catchers(kind, carry, end()), c2 = carry - 3, after = this.catchers(kind, c2, ray(h.angle, Math.min(c2, FENCE)));
      const good = cur.length && !after.length && (carry <= 30 || cur[0].p > 0.35);
      if (await this.confirm(this.off, 'Sermon', 'Sermon', `Bring the ${carry}" fly down 3" shorter? Once per game.`, !!good)) { bat.usedGame.Sermon = true; carry = c2; await this.fx('rule', { side: this.off, name: 'Sermon', text: 'The fly drops 3" short.' }); }
    }
    if (kind === 'line' && carry < 30 && this.has(bat, 'Wake') && !bat.usedGame.Wake) {
      const cur = this.catchers(kind, carry, end()), c2 = Math.min(30, carry + 2), after = this.catchers(kind, c2, ray(h.angle, c2));
      if (await this.confirm(this.off, 'Wake', 'Wake', `Push the ${carry}" line drive 2" deeper? Once per game.`, cur.length > after.length)) { bat.usedGame.Wake = true; carry = c2; await this.fx('rule', { side: this.off, name: 'Wake', text: 'The line runs 2" farther.' }); }
    }
    const pt = end();
    this.hitInfo = { kind, carry, angle: h.angle, pt };
    this.ball = { ...pt, holder: null };
    const over = carry > 30;
    await this.fx('flight', { kind, carry, angle: h.angle, to: pt, over, batter: bat });
    await this.say(`${bat.name} hits a ${kind === 'ground' ? 'grounder' : kind === 'line' ? 'line drive' : 'fly ball'}, ${carry}" at ${sgn(h.angle)}°.`);

    // one airborne attempt
    let caught = false;
    if (kind !== 'ground' && !(kind === 'line' && over)) {
      const opts = this.catchers(kind, carry, pt);
      if (opts.length) {
        const id = await this.ask(this.def, { type: 'catch', options: opts, kind, carry, pt, over, tn: opts[0].tn });
        const o = opts.find((q) => q.player.id === id);
        if (o) {
          const from = this.at(o.player);
          this.pos.set(o.player.id, { ...pt });
          await this.fx('moves', { list: [{ player: o.player, from, to: pt }], why: over ? 'robbery' : 'catch' });
          const r = await this.check({ side: this.def, player: o.player, kind: 'catch', tn: o.tn, mods: o.mods, rescue: 'warmStones', label: over ? `${o.player.name} at the wall` : `${o.player.name} catch` });
          if (r.ok) { caught = true; this.ball = { ...pt, holder: o.player }; }
          await this.fx('catch', { player: o.player, ok: r.ok, over, kind });
        }
      }
    }
    if (caught) {
      const c = this.ball.holder;
      this.outs++;
      const gone = this.batter; this.batter = null;
      await this.fx('out', { player: gone, how: over ? 'robbed at the wall' : 'caught', by: c });
      await this.say(`${c.name} ${over ? 'robs a home run' : 'makes the catch'}. ${this.outs} out.`, 'out');
      if (this.outs >= 3) return;
      await this.afterCatch(c);
      await this.live({ caught: true, kind });
      return;
    }
    this.hits[this.off]++;
    if (over && kind === 'fly') {
      await this.fx('homer', { player: bat, angle: h.angle, carry });
      await this.say(`HOME RUN. ${bat.name} clears the wall at ${carry}".`, 'run');
      const all = [3, 2, 1].filter((b) => this.bases[b]).map((b) => this.bases[b]).concat(bat);
      for (const b of [1, 2, 3]) this.bases[b] = null;
      this.batter = null;
      await this.fx('trot', { players: all });
      for (const p of all) await this.scoreRun(p);
      return;
    }
    await this.fx('landed', { kind, pt });
    await this.live({ caught: false, kind });
  }

  /** Defenders able to attempt the airborne catch, best odds first. */
  catchers(kind, carry, pt) {
    const over = carry > 30;
    if (kind === 'ground' || (kind === 'line' && over)) return [];
    const tn = kind === 'line' ? 11 : over ? 12 : 10;
    return this.standing.map((p) => {
      const reach = (kind === 'line' ? 2 : p.S + 1) + (this.has(p, 'Spring') ? 1 : 0);
      const d = dist(this.at(p), pt);
      const mods = [{ n: 'Glove', v: p.G }, { n: 'Mitt', v: this.has(p, 'Mitt') ? 1 : 0 }, { n: 'Lens', v: this.kit(p, 'Lens') ? 1 : 0 }];
      const b = mods.reduce((s, m) => s + m.v, 0);
      return { player: p, d, reach, tn, mods, p: p2d6(tn - b) };
    }).filter((o) => o.d <= o.reach + 1e-6).sort((a, b) => b.p - a.p || a.d - b.d);
  }

  async afterCatch(c) {
    const claret = this.standing.find((p) => this.has(p, 'Toast') && !p.usedGame.Toast && p !== c);
    if (claret) {
      const to = await this.ask(this.def, { type: 'freeMove', key: 'Toast', player: claret, range: 3, text: 'Toast. Move Sister Claret up to 3" for free.' });
      if (to) { claret.usedGame.Toast = true; await this.slide(claret, to, 3, 'Toast'); }
    }
    if (this.has(c, 'Valve') && !c.usedHalf.Valve) {
      const near = this.standing.filter((p) => p !== c && dist(this.at(p), this.at(c)) <= 4);
      if (near.length) {
        const id = await this.ask(this.def, { type: 'choice', key: 'Valve', title: 'Valve', minor: true, text: 'Free handoff to a teammate within 4"?', options: [{ label: 'Keep it', value: 0 }, ...near.map((p) => ({ label: p.name, value: p.id }))], suggest: near.sort((a, b) => b.A - a.A)[0].A > c.A ? near[0].id : 0 });
        const r = near.find((p) => p.id === id);
        if (r) { c.usedHalf.Valve = true; this.ball = { ...this.at(r), holder: r }; await this.fx('throw', { from: c, to: r, ok: true, free: true }); }
      }
    }
  }
  async slide(p, to, max, why) {
    const from = this.at(p); const t = clampFair(stepToward(from, to, max));
    this.pos.set(p.id, t);
    if (this.ball.holder === p) { this.ball.x = t.x; this.ball.y = t.y; }
    await this.fx('moves', { list: [{ player: p, from, to: t }], why });
  }

  // ---- live ball (R12-15) ---------------------------------------------------
  sprintTN(p, start, r) {
    let s = p.S + (this.has(p, 'Spur') ? 1 : 0) + (start && this.kit(p, 'Claw') ? 1 : 0);
    if (r?.thirst) s += 1;
    return Math.max(1, Math.min(5, s));
  }
  alive() { return this.runners.filter((r) => !r.out && !r.scored).sort((a, b) => b.base - a.base || b.from - a.from); }
  moving() { return this.alive().filter((r) => r.dest != null); }

  async live({ caught, kind }) {
    this.runners = [];
    for (const b of [3, 2, 1]) if (this.bases[b]) this.runners.push({ p: this.bases[b], from: b, base: b, dest: null, forced: false, fast: false, prog: 0, extra: false });
    if (!caught) {
      this.runners.push({ p: this.batter, from: 0, base: 0, dest: null, forced: true, fast: false, prog: 0, extra: false });
      this.batter = null;
      let b = 1;
      while (b < 4) { const r = this.runners.find((q) => q.from === b); if (!r) break; r.forced = true; b++; }
    }
    this.brawled = false; this.vowUsed = false; this.caught = caught; this.halfOver = false;
    const tithe = this.runners.find((r) => r.from === 0 && this.has(r.p, 'Tithe') && !r.p.usedGame.Tithe);
    if (tithe && kind === 'ground') {
      const o = this.runners.filter((r) => r.from === 1 || r.from === 2);
      if (o.length && await this.confirm(this.off, 'Tithe', 'Tithe', `Give ${o[0].p.name} a free fast start?`, true)) { tithe.p.usedGame.Tithe = true; o[0].free = 'Tithe'; }
    }
    if (!this.runners.length) return this.settle();
    for (this.beat = 1; this.beat <= 4; this.beat++) {
      const odd = this.beat % 2 === 1;
      if (odd) {
        if (this.beat === 3) await this.scabMove();
        if (!(await this.commit())) break;
        await this.fx('beat', { beat: this.beat });
        await this.fightWindow();
        if (this.outs >= 3) break;
      } else {
        await this.fx('beat', { beat: this.beat });
        await this.flash();
      }
      const extraPossible = this.beat === 2 && this.alive().some((r) => r.base > 0 && r.base < 4);
      if (this.moving().length || extraPossible) await this.fieldStep();
      await this.claim();
      if (this.outs >= 3) break;
      if (odd) await this.start(); else await this.finish();
      if (this.outs >= 3) break;
      for (const p of this.fielders) {
        if (this.down.has(p.id) && this.has(p, 'Brick') && !p.usedGame.Brick && p.status === 'ok') { p.usedGame.Brick = true; this.down.delete(p.id); await this.fx('stand', { player: p }); await this.fx('rule', { side: this.def, name: 'Brick', text: `${p.name} gets straight back up.` }); }
      }
    }
    this.beat = 0;
    return this.settle();
  }

  settle() {
    this.bases = [null, null, null, null];
    if (this.outs < 3) for (const r of this.alive()) if (r.base >= 1 && r.base <= 3) this.bases[r.base] = r.p;
    this.runners = [];
  }

  async commit() {
    const go = [];
    for (const r of this.alive()) {
      if (this.beat === 3 && (!r.arrived || r.extra)) continue;
      const dest = r.base + 1;
      const blocker = dest < 4 && this.alive().some((q) => q !== r && q.base === dest && q.dest == null);
      const must = this.beat === 1 && r.forced;
      if (!must) {
        if (blocker) continue;
        if (!(await this.ask(this.off, { type: 'commit', runner: r, dest, beat: this.beat, caught: this.caught }))) continue;
      }
      r.dest = dest; r.prog = 0; r.arrived = false; r.extra = this.beat === 3; go.push(r);
    }
    if (go.length) { await this.fx('commit', { runners: go, beat: this.beat }); if (this.beat === 3 || this.caught) await this.say(`${go.map((r) => `${r.p.name} goes for ${BAG_NAME[r.dest]}`).join('. ')}.`); }
    return go.length;
  }

  async scabMove() {
    const st = this.standing.find((p) => this.has(p, 'Scab') && !p.usedHalf.Scab && this.ball.holder !== p);
    if (!st) return;
    const near = this.standing.filter((p) => p !== st && this.ball.holder !== p && dist(this.at(p), this.at(st)) <= 3);
    for (const p of near) {
      if (st.usedHalf.Scab) break;
      const to = await this.ask(this.def, { type: 'freeMove', key: 'Scab', player: p, range: 2, text: `Scab. Move ${p.name} up to 2" for free.` });
      if (to) { st.usedHalf.Scab = true; await this.slide(p, to, 2, 'Scab'); }
    }
  }

  // ---- fights (R16) ---------------------------------------------------------
  fightPairs() {
    const out = [];
    for (const r of this.moving()) if (r.base >= 1 && r.base <= 3) for (const d of this.standing) if (this.on(d, r.base)) out.push({ runner: r, defender: d, bag: r.base });
    return out;
  }
  async fightWindow() {
    if (this.brawled) return;
    const duke = this.standing.find((p) => this.has(p, 'Decree') && !p.usedGame.Decree && this.ball.holder !== p);
    if (duke && this.fightPairs().length && (this.canBell(this.off) || this.canBell(this.def)) && !this.fightPairs().some((q) => q.defender === duke)) {
      const mates = this.standing.filter((p) => p !== duke && p !== this.ball.holder && dist(this.at(p), this.at(duke)) <= 4 && this.fightPairs().some((q) => q.defender === p));
      if (mates.length && await this.confirm(this.def, 'Decree', 'Decree', `Swap Duke Doubt with ${mates[0].name} before the brawl?`, true)) {
        duke.usedGame.Decree = true; const a = this.at(duke), b = this.at(mates[0]);
        this.pos.set(duke.id, b); this.pos.set(mates[0].id, a);
        await this.fx('moves', { list: [{ player: duke, from: a, to: b }, { player: mates[0], from: b, to: a }], why: 'Decree' });
      }
    }
    for (const side of [this.off, this.def]) {
      if (this.brawled || !this.canBell(side)) continue;
      const pairs = this.fightPairs(); if (!pairs.length) return;
      const i = await this.ask(side, { type: 'brawl', pairs: pairs.map((q) => ({ ...q, odds: this.fightOdds(q, side) })), offense: side === this.off });
      if (i == null || !pairs[i]) continue;
      this.brawled = true;
      await this.brawl(pairs[i], side);
    }
  }
  fightMods(init, target) {
    const mods = [{ n: 'Fight', v: init.F }, { n: 'Rival Fight', v: -target.F }];
    if (this.has(init, 'Maul')) mods.push({ n: 'Maul', v: 1 });
    if (this.has(target, 'Brace')) mods.push({ n: 'Brace', v: -1 });
    const m = [...this.standing, ...this.alive().map((r) => r.p)].find((p) => this.has(p, 'Vow') && p !== target && p.club === target.club && this.sideOf(p) === this.sideOf(target));
    if (m && !this.vowUsed && dist(this.where(m), this.where(target)) <= 6) mods.push({ n: 'Vow', v: -1, vow: true });
    return mods;
  }
  where(p) { const r = this.runners.find((q) => q.p === p); if (r) return BAG[r.base]; return this.at(p) || BAG[0]; }
  fightOdds({ runner, defender }, side) {
    const init = side === this.off ? runner.p : defender, target = side === this.off ? defender : runner.p;
    const b = this.fightMods(init, target).reduce((s, m) => s + m.v, 0);
    let win = p2d6(9 - b), lose = 1 - p2d6(6 - b);
    if (this.hasClub(side, 'headOfSteam')) win = p2d6(8 - b);
    if (this.hasClub(side, 'littleSip')) lose = 1 - p2d6(4 - b);
    return { win, lose, bonus: b };
  }

  async brawl({ runner, defender, bag }, side) {
    const offense = side === this.off;
    const init = offense ? runner.p : defender, target = offense ? defender : runner.p;
    await this.spendBell(side, 'Brawl');
    await this.fx('brawlStart', { init, target, runner, defender, bag, side });
    await this.say(`${init.name} swings at ${target.name}.`, 'brawl');
    if (this.has(target, 'Bribe') && !target.usedGame.Bribe && await this.confirm(1 - side, 'Bribe', 'Bribe', 'Pay them off and cancel the brawl? Once per game.', true)) {
      target.usedGame.Bribe = true; await this.fx('rule', { side: 1 - side, name: 'Bribe', text: 'Money changes hands. No fight.' }); await this.fx('brawlEnd', { cancelled: true }); return;
    }
    if (target === defender && this.has(target, 'Molt') && !target.usedHalf.Molt && await this.confirm(1 - side, 'Molt', 'Molt', 'Slip 1" toward home and cancel the fight?', true)) {
      target.usedHalf.Molt = true; await this.fx('rule', { side: 1 - side, name: 'Molt', text: 'Only the skin was punched.' });
      if (this.ball.holder === target) this.ball = { ...BAG[bag], holder: null };
      await this.fx('brawlEnd', { cancelled: true }); await this.slide(target, BAG[0], 1, 'Molt'); return;
    }
    const mods = this.fightMods(init, target);
    if (mods.some((m) => m.vow)) this.vowUsed = true;
    const bonus = mods.reduce((s, m) => s + m.v, 0);
    const dice = this.d(2);
    let total = dice[0] + dice[1] + bonus;
    const names = (t) => (t <= 5 ? 'Backfire' : t <= 8 ? 'Shirt pulling' : 'Clean hit');
    await this.fx('dice', { kind: 'fight', side, player: init, dice, mods, total, result: names(total), ok: total >= 9, label: `${init.name} v ${target.name}` });
    if (this.kit(target, 'Stud') && !target.usedGame.Stud && (total === 9 || total === 6)) { target.usedGame.Stud = true; total--; await this.fx('rule', { side: 1 - side, name: 'Stud cleats', text: `The blow slips. Total ${total}.` }); }
    if (this.hasClub(side, 'littleSip') && (total === 4 || total === 5)) { this.useClub(side); total = 6; await this.fx('rule', { side, name: 'A Little Sip', text: 'The total becomes 6. No one falls.' }); }
    if (this.hasClub(side, 'headOfSteam') && total === 8) { this.useClub(side); total = 9; await this.fx('rule', { side, name: 'Head of Steam', text: 'An 8 becomes a 9.' }); }
    let cloven = false;
    if (total >= 6 && total <= 8 && this.has(init, 'Cloven') && !init.usedGame.Cloven) {
      const worth = init === runner.p ? this.outs < 2 && target === this.ball.holder : true;
      if (await this.confirm(side, 'Cloven', 'Cloven', 'Turn the stalemate into a fall for both?', worth)) { init.usedGame.Cloven = true; cloven = true; await this.fx('rule', { side, name: 'Cloven', text: 'Both go down.' }); }
    }
    let anvil = false;
    if (total === 9 && target === defender && this.has(target, 'Anvil') && !target.usedGame.Anvil) { target.usedGame.Anvil = true; anvil = true; await this.fx('rule', { side: 1 - side, name: 'Anvil', text: 'Dot does not fall on a 9.' }); }
    const falls = [];
    if (total <= 5) falls.push(init); else if (total >= 9 && !anvil) falls.push(target); else if (cloven) falls.push(target, init);
    await this.fx('brawlHit', { init, target, falls, total, result: falls.length ? names(total) : 'Shirt pulling' });
    for (const f of falls) await this.fall(f, f === runner.p ? runner : null, f === init ? target : init, bag);
    if (falls.length === 1 && falls[0] === defender) {
      const buck = this.moving().find((r) => this.has(r.p, 'Rut') && !r.p.usedHalf.Rut && r.p !== runner.p);
      if (buck) { buck.p.usedHalf.Rut = true; buck.free = 'Rut'; }
    }
    await this.fx('brawlEnd', {});
  }

  async fall(p, runner, by, bag) {
    const side = this.sideOf(p);
    if (this.has(p, 'Ghost')) {
      const d = this.d6();
      await this.fx('dice', { kind: 'save', side, player: p, dice: [d], label: 'Ghost, 1-3 saves', result: d <= 3 ? 'Saved' : 'No', ok: d <= 3 });
      if (d <= 3) { await this.fx('rule', { side, name: 'Ghost', text: 'The fall is cancelled.' }); return; }
    }
    if (this.hasClub(side, 'looseStitching')) {
      this.useClub(side); const d = this.d6();
      await this.fx('dice', { kind: 'save', side, player: p, dice: [d], label: 'Loose Stitching, 6 saves', result: d === 6 ? 'Saved' : 'No', ok: d === 6 });
      if (d === 6) { await this.fx('rule', { side, name: 'Loose Stitching', text: 'The fall is cancelled.' }); return; }
    }
    await this.fx('fall', { player: p, by, runner: !!runner });
    if (runner) await this.retire(runner, 'felled', bag);
    else {
      this.down.add(p.id);
      if (this.ball.holder === p) { this.ball = { ...this.at(p), holder: null }; await this.fx('drop', { player: p }); }
    }
    // armor, then injury
    const mods = [{ n: 'Hide', v: p.H }, { n: 'Plate', v: this.has(p, 'Plate') ? 1 : 0 }, { n: 'Cage helm', v: this.kit(p, 'Cage') ? 1 : 0 }].filter((m) => m.v);
    const tn = 7 + mods.reduce((s, m) => s + m.v, 0);
    let a = this.d(2);
    const os = this.sideOf(by);
    if (this.has(by, 'Smite') && !by.usedGame.Smite) { by.usedGame.Smite = true; const b = this.d(2); if (b[0] + b[1] > a[0] + a[1]) a = b; await this.fx('rule', { side: os, name: 'Smite', text: 'Two armor rolls, keep the better.' }); }
    let broke = a[0] + a[1] >= tn;
    await this.fx('dice', { kind: 'armor', side: os, player: by, dice: a, mods: [], total: a[0] + a[1], tn, ok: broke, label: `Armor of ${p.name}`, result: broke ? 'Armor breaks' : 'Armor holds' });
    if (broke && this.has(p, 'Recast') && !p.usedGame.Recast) {
      p.usedGame.Recast = true; a = this.d(2); broke = a[0] + a[1] >= tn;
      await this.fx('rule', { side, name: 'Recast', text: 'Roll the armor dice again.' });
      await this.fx('dice', { kind: 'armor', side: os, player: by, dice: a, mods: [], total: a[0] + a[1], tn, ok: broke, label: `Armor of ${p.name}`, result: broke ? 'Armor breaks' : 'Armor holds' });
    }
    if (!broke) return;
    let i = this.d6();
    const inj = (n) => (n <= 2 ? 'Wind knocked out' : n <= 4 ? 'Knocked cold' : n === 5 ? 'Broken' : 'Last rites');
    await this.fx('dice', { kind: 'injury', side: os, player: p, dice: [i], label: 'Injury report', result: inj(i), ok: i <= 2 });
    if (i === 3 && this.kit(p, 'Patch') && !p.usedGame.Patch) { p.usedGame.Patch = true; i = 2; await this.fx('rule', { side, name: 'Patch', text: 'Knocked cold becomes a breather.' }); }
    if (i <= 2) return;
    let status = i <= 4 ? 'ko' : 'broken';
    if (i === 6) {
      const j = this.d6(); status = j === 6 ? 'dead' : 'broken';
      await this.fx('dice', { kind: 'injury', side: os, player: p, dice: [j], label: 'Last rites, 6 is fatal', result: j === 6 ? 'Dead' : 'Broken', ok: j < 6 });
    }
    p.status = status; this.casualties[os]++;
    await this.fx('injury', { player: p, status });
    await this.say(`${p.name} is ${status === 'ko' ? 'knocked cold for the half' : status === 'dead' ? 'dead. The league sends flowers' : 'broken and out of the game'}.`, 'brawl');
  }

  async retire(r, how, bag) {
    const force = r.forced;
    r.out = true; r.dest = null; this.outs++;
    for (const q of this.alive()) if (q.from > r.from) q.forced = false;
    await this.fx('out', { player: r.p, how, bag, force });
    await this.say(`${r.p.name} is out${how === 'force' ? ` on the force at ${BAG_NAME[bag]}` : how === 'tag' ? `, tagged at ${BAG_NAME[bag]}` : ', felled in the brawl'}. ${this.outs} out.`, 'out');
    if (this.outs >= 3 && force && this.playRuns) { const n = this.eraseRuns(); await this.fx('runsErased', { n }); await this.say('Third out on a force. Runs this appearance are erased.', 'out'); }
  }

  // ---- sprints --------------------------------------------------------------
  async start() {
    const list = [];
    for (const r of this.moving()) {
      const th = this.sprintTN(r.p, true, r);
      if (r.free) { list.push({ r, player: r.p, die: null, th, ok: true, free: r.free }); r.free = null; continue; }
      const die = this.d6(); list.push({ r, player: r.p, die, th, ok: die <= th });
    }
    await this.fx('sprints', { list, label: 'Start sprint', side: this.off, start: true });
    for (const o of list) {
      if (!o.ok) o.ok = await this.saveSprint(o, true);
      o.r.fast = o.ok; o.r.prog = o.ok ? 7 : 6; o.r.thirst = 0;
    }
    await this.fx('advance', { list: list.map((o) => ({ runner: o.r, player: o.player, from: o.r.base, dest: o.r.dest, prog: o.r.prog, fast: o.ok })) });
  }
  async saveSprint(o, start) {
    const p = o.player, side = this.off, rule = this.teams[side].club.rule;
    const clubSave = () => start && ((this.hasClub(side, 'clockOut') && (o.die === 4 || o.die === 5)) || (this.hasClub(side, 'inConcert') && p.S >= 3 && o.die >= 5));
    if (this.canBell(side)) {
      if (start && this.has(p, 'Sunbath') && !p.usedGame.Sunbath && await this.confirm(side, 'Sunbath', 'Sunbath', 'Trade a bell for an automatic fast start?', false)) {
        p.usedGame.Sunbath = true; await this.spendBell(side, 'Sunbath'); return true;
      }
      const val = start ? (o.r.dest === 4 ? 0.5 : 0.25) : 0.8;
      if (await this.ask(side, { type: 'confirm', key: 'bellSprint', title: 'Second wind', player: p, text: `${p.name} rolled ${o.die} against Speed ${o.th}. Spend a bell to reroll? ${Math.round(o.th / 6 * 100)}%.${clubSave() ? ` ${rule.name} can save it without a bell.` : ''}`, yes: 'Ring the bell', no: 'Let it go', suggest: !start && o.th / 6 * val > 0.3 })) {
        await this.spendBell(side, 'Second wind');
        o.die = this.d6(); const ok = o.die <= o.th;
        await this.fx('sprints', { list: [{ player: p, die: o.die, th: o.th, ok, reroll: true }], label: 'Sprint reroll', side });
        if (ok) return true;
      }
    }
    // R18: club rules adjust the final die, after any reroll
    if (clubSave() && await this.confirm(side, rule.key, rule.name, `${p.name} rolled ${o.die}. ${rule.text}`, true)) { this.useClub(side); await this.fx('rule', { side, name: rule.name, text: `${p.name} gets the fast start.` }); return true; }
    return false;
  }
  holderOn(bag) { const h = this.ball.holder; return h && !this.down.has(h.id) && this.on(h, bag) ? h : null; }
  async flash() {
    const fast = this.moving().filter((r) => r.fast);
    const list = [], blocked = [];
    for (const r of fast) {
      r.fast = false;
      if (this.holderOn(r.dest) || r.denied) { r.denied = false; blocked.push(r); continue; }
      const th = this.sprintTN(r.p, false, r), die = this.d6();
      list.push({ r, player: r.p, die, th, ok: die <= th });
    }
    if (blocked.length) await this.fx('flashBlocked', { runners: blocked });
    if (!list.length) return;
    await this.fx('sprints', { list, label: 'Flash sprint', side: this.off, flash: true });
    for (const o of list) {
      if (!o.ok) o.ok = await this.saveSprint(o, false);
      o.r.thirst = 0;
      if (o.ok) { await this.fx('rule', { side: this.off, name: 'Flash!', text: `${o.player.name} beats the throw to ${BAG_NAME[o.r.dest]}.`, flash: true }); await this.arrive(o.r); }
    }
  }
  async arrive(r) {
    const from = r.base, prog = r.prog;
    r.base = r.dest; r.dest = null; r.prog = 0; r.forced = false; r.arrived = true; r.fast = false;
    await this.fx('advance', { list: [{ runner: r, player: r.p, from, dest: r.base, prog: 12, prev: prog }] });
    if (r.base === 4) { r.scored = true; await this.scoreRun(r.p); } else await this.fx('safe', { player: r.p, bag: r.base });
  }
  async finish() {
    for (const r of this.moving()) {
      if (this.outs >= 3) return;
      const h = this.holderOn(r.dest), bag = r.dest;
      if (h) {
        await this.fx('advance', { list: [{ runner: r, player: r.p, from: r.base, dest: r.dest, prog: 12, prev: r.prog }], close: true });
        const c = await this.check({ side: this.def, player: h, kind: 'tag', tn: 10, rescue: 'closeTolerances', label: `${h.name} tag at ${BAG_NAME[bag]}`, target: r.p,
          mods: [{ n: 'Glove', v: h.G }, { n: 'Clamp', v: this.has(h, 'Clamp') ? 1 : 0 }, { n: 'Gaff', v: this.kit(h, 'Gaff') ? 1 : 0 }] });
        await this.fx('tag', { by: h, player: r.p, ok: c.ok, bag });
        if (c.ok) { await this.retire(r, 'tag', bag); continue; }
        if (this.has(r.p, 'Blackmail') && !r.p.usedGame.Blackmail) { r.p.usedGame.Blackmail = true; this.ball = { ...BAG[bag], holder: null }; await this.fx('rule', { side: this.off, name: 'Blackmail', text: 'The tagger drops the ball.' }); await this.fx('drop', { player: h }); }
      }
      await this.arrive(r);
    }
  }

  // ---- fielding (R14) ---------------------------------------------------------
  /** Best legal spot for a fetch: stay on or reach a bag within 1" of the ball, else go to the ball. */
  pickupSpot(p) {
    const a = this.at(p), R = p.S + 2, bag = BAG.filter((b) => dist(b, this.ball) <= 1 && dist(a, b) <= R).sort((x, y) => dist(a, x) - dist(a, y))[0];
    return bag ? { x: bag.x, y: bag.y } : clampFair(stepToward(a, this.ball, R));
  }
  moveRange(p, kind) {
    let m = p.S + 2;
    if (kind === 'support') {
      if (this.has(p, 'Glissando') && !p.usedGame.Glissando && !this.ball.holder) m = Math.max(m, 8);
      if (this.has(p, 'Clock') && !p.usedHalf.Clock && this.beat === 2) m += 1;
    }
    return m;
  }
  throwMods(p) { return [{ n: 'Arm', v: p.A }, { n: 'Cut', v: this.has(p, 'Cut') ? 1 : 0 }, { n: 'Wire', v: this.kit(p, 'Wire') ? 1 : 0 }, { n: 'Sling', v: this.kit(p, 'Sling') ? 1 : 0 }].filter((m) => m.v); }
  scoopMods(p) { return [{ n: 'Glove', v: p.G }, { n: 'Lace', v: this.has(p, 'Lace') ? 1 : 0 }, { n: 'Resin', v: this.kit(p, 'Resin') ? 1 : 0 }].filter((m) => m.v); }
  scoopOdds(p) { return p2d6(10 - this.scoopMods(p).reduce((s, m) => s + m.v, 0)); }
  throwOdds(p, to) { const tn = throwTN(dist(this.at(p), this.at(to))); return tn == null ? 0 : tn === 0 ? 1 : p2d6(tn - this.throwMods(p).reduce((s, m) => s + m.v, 0)); }

  async fieldStep() {
    const st = { ballUsed: false, supportUsed: false, actor: null, support: null, receiver: null };
    this.fieldState = st;
    for (let i = 0; i < 24 && !(st.ballUsed && st.supportUsed); i++) {
      const a = await this.ask(this.def, { type: 'field', beat: this.beat, st });
      if (!a || a.kind === 'done') break;
      const p = this.standing.find((q) => q.id === a.id);
      const h = this.ball.holder;
      if (a.kind === 'support') {
        if (st.supportUsed || !p || p === h || p.id === st.actor || p.id === st.receiver) continue;
        const from = this.at(p), d = dist(from, a), range = this.moveRange(p, 'support');
        if (d > p.S + 2 + 1e-6) { if (this.has(p, 'Glissando')) p.usedGame.Glissando = true; if (this.has(p, 'Clock')) p.usedHalf.Clock = true; }
        st.supportUsed = true; st.support = p.id;
        await this.slide(p, a, range, 'support');
      } else if (st.ballUsed) continue;
      else if (a.kind === 'fetch') {
        if (h || !p || p.id === st.support) continue;
        st.ballUsed = true; st.actor = p.id;
        await this.slide(p, a, p.S + 2, 'fetch');
        let rad = 1; const d = dist(this.at(p), this.ball);
        if (d > 1 + 1e-6 && d <= 2 + 1e-6 && this.hasClub(this.def, 'telescopicFingers')) { this.useClub(this.def); rad = 2; await this.fx('rule', { side: this.def, name: 'Telescopic Fingers', text: 'Pickup radius becomes 2".' }); }
        if (d > rad + 1e-6) continue;
        const r = await this.check({ side: this.def, player: p, kind: 'scoop', tn: 10, mods: this.scoopMods(p), rescue: 'warmStones', label: `${p.name} scoop` });
        if (r.ok) this.ball = { ...this.at(p), holder: p };
        else if (this.has(p, 'Rattle') && !p.usedGame.Rattle) { p.usedGame.Rattle = true; this.ball = { ...this.at(p), holder: null }; await this.fx('rule', { side: this.def, name: 'Rattle', text: 'The ball rolls to Tibia\'s feet.' }); }
        await this.fx('scoop', { player: p, ok: r.ok });
        await this.say(r.ok ? `${p.name} scoops it up.` : `${p.name} bobbles the ball.`);
      } else if (a.kind === 'carry') {
        if (!h) continue;
        st.ballUsed = true; st.actor = h.id;
        if (dist(this.at(h), a) > 0.03) await this.slide(h, a, h.S + 2, 'carry'); else await this.fx('hold', { player: h });
      } else if (a.kind === 'throw') {
        const to = this.standing.find((q) => q.id === a.to);
        if (!h || !to || to === h) continue;
        const d = dist(this.at(h), this.at(to)), tn = throwTN(d);
        if (tn == null) continue;
        st.ballUsed = true; st.actor = h.id;
        let ok = true;
        if (tn > 0) { const r = await this.check({ side: this.def, player: h, kind: 'throw', tn, mods: this.throwMods(h), rescue: d > 12 ? 'standardOfReturn' : null, label: `${h.name} to ${to.post}, ${d.toFixed(1)}"`, target: to }); ok = r.ok; }
        if (ok) {
          this.ball = { ...this.at(to), holder: to }; st.receiver = to.id;
          await this.fx('throw', { from: h, to, ok: true, d });
          if (this.has(to, 'Chill') && !to.usedHalf.Chill) {
            const v = this.moving().filter((r) => r.fast || this.beat % 2 === 1).find((r) => dist(this.runnerXY(r), this.at(to)) <= 4);
            if (v) { to.usedHalf.Chill = true; v.denied = true; await this.fx('rule', { side: this.def, name: 'Chill', text: `${v.p.name} loses the next Flash.` }); }
          }
        } else {
          const pt = this.overshoot(this.at(h), this.at(to));
          this.ball = { ...pt, holder: null };
          await this.fx('throw', { from: h, to, ok: false, pt, d });
          await this.say(`The throw sails past ${to.name}.`);
        }
      }
    }
    this.fieldState = null;
  }
  runnerXY(r) { if (r.dest == null) return BAG[r.base]; const a = BAG[r.base], b = BAG[r.dest], k = r.prog / 12; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; }
  overshoot(a, b) {
    const d = dist(a, b) || 1, ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
    let p = { x: b.x, y: b.y };
    for (let t = 0.05; t <= 3.001; t += 0.05) { const q = { x: b.x + ux * t, y: b.y + uy * t }; if (!isFair(q)) break; p = q; }
    return p;
  }

  async claim() {
    for (const r of this.moving()) {
      if (!r.forced || !this.holderOn(r.dest)) continue;
      const bag = r.dest;
      await this.fx('force', { by: this.ball.holder, player: r.p, bag });
      await this.retire(r, 'force', bag);
      return; // one holder stands on one bag
    }
  }

  // ---- shootout (R24) -----------------------------------------------------
  async shootout() {
    await this.fx('shootout', {});
    const tot = [0, 0];
    const pick = (t) => t.order.filter((p) => p.status === 'ok').sort((a, b) => b.B + b.P - a.B - a.P).slice(0, 3);
    const bats = this.teams.map(pick);
    for (let i = 0; i < 40; i++) {
      for (const s of [0, 1]) {
        this.half = s; this.resetDefense();
        const b = bats[s][i % bats[s].length], pit = this.fielder('P');
        this.batter = b; this.balls = this.strikes = 0;
        await this.fx('paStart', { batter: b, shootout: true });
        const pitch = await this.ask(1 - s, { type: 'pitch', legal: [1, 2, 3], swing: 'Drive', aim: 0, batter: b, pitcher: pit });
        const guess = await this.ask(s, { type: 'guess', legal: [1, 2, 3], swing: 'Drive', aim: 0, batter: b, pitcher: pit });
        await this.fx('reveal', { pitch, guess, right: pitch === guess, batter: b, pitcher: pit });
        const dice = this.d(2), n = dice[0] + dice[1];
        const mods = [{ n: `Bat ${b.B} v Arm ${pit.A}`, v: Math.sign(b.B - pit.A) }, { n: pitch === guess ? 'Read it' : 'Fooled', v: pitch === guess ? 2 : -1 }].filter((m) => m.v);
        const c = n + mods.reduce((q, m) => q + m.v, 0);
        const pts = n <= 4 ? 1 : c <= 6 ? 0 : c <= 8 ? 1 : c <= 10 ? 2 : 3;
        tot[s] += pts;
        await this.fx('dice', { kind: 'contact', side: s, player: b, dice, mods, total: c, result: `${pts} point${pts === 1 ? '' : 's'}`, ok: pts > 0, label: 'Shootout' });
        await this.say(`Shootout ${tot[0]}-${tot[1]}.`);
      }
      if (i >= 2 && tot[0] !== tot[1]) break;
    }
    this.shootTotals = tot; this.shootWinner = tot[0] > tot[1] ? 0 : 1; this.batter = null;
  }
}
