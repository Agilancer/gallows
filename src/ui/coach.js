// Human decisions: prompt panels plus direct control of the miniatures on the board.
import { h } from './hud.js';
import { Stage, V } from '../render/stage.js';
import { label } from '../render/diagrams.js';
import { BAG, BAG_NAME, FENCE, PITCH, clampFair, dist, p2d6, same, sgn, stepToward, throwTN } from '../engine/game.js';
import { CpuCoach, legRisk, planField, scoreSwings } from '../engine/ai.js';
import { MOBILE_POSTS, POST_NAMES } from '../data/teams.js';
import { audio } from '../audio.js';

const pct = (p) => `${Math.round(p * 100)}%`;
const SWINGS = { Tap: ['+1 contact', 'Always a grounder, 4" + D6'], Drive: ['No change', 'Grounder, line or fly by contact'], Loft: ['−1 contact', '9 or more becomes a fly, +1"'] };
const PITCHES = { 1: '+2" of carry', 2: 'Fooled batters drift 5° wider', 3: '−2" of carry' };

export class HumanCoach {
  constructor(dir, hud, opt) { this.dir = dir; this.hud = hud; this.opt = opt; this.human = true; this.cpu = new CpuCoach(); this.guide = null; }
  get s() { return this.dir.s; }
  who(q, g) { const t = g.teams[q.side].club; this.color = t.colors[0]; return this.opt.two ? `${t.name}, your call` : null; }
  open(q, g, o) { this.hud.panel({ who: this.who(q, g), color: this.color, ...o }); }
  async ask(q, g) {
    this.q = q; const gd = this.guide?.(q, g); if (gd && 'auto' in gd) return gd.auto; this.gd = gd || null;
    if (q.minor && this.opt.autoSkills() && !gd) return this.cpu.ask(q, g);
    if (q.type === 'freeMove' && this.opt.autoSkills()) return this.cpu.ask(q, g);
    const old = this.s.boost; this.s.boost = 1; const f = this[q.type]; let r;
    try { r = f ? await f.call(this, q, g) : await this.cpu.ask(q, g); } finally { this.cleanup(); this.s.boost = old; }
    audio.click(); return r;
  }
  cleanup() { this.hud.panelHide(); this.unbind?.(); this.unbind = null; for (const n of ['ui', 'ui2', 'reach']) this.dir.d.clear(n); for (const m of this.dir.minis.values()) m.hot = false; document.body.style.cursor = ''; }
  /** Buttons resolve the promise with their value. Keys map to the same list. */
  pick(q, g, { title, text, options, cols }) {
    return new Promise((res) => {
      const ask = this.gd?.only, only = options.some((o) => !o.off && o.value === ask) ? ask : undefined; if (only !== undefined) options = options.map((o) => ({ ...o, star: o.value === only })); const btn = (o, i) => h('button', { class: `opt ${o.cls || ''} ${o.star ? 'star' : ''}`, disabled: o.off || (only !== undefined && o.value !== only), onclick: () => res(o.value), onmouseenter: () => o.hover?.(), onfocus: () => o.hover?.() }, h('b', {}, o.label), o.sub ? h('span', {}, o.sub) : '', o.key ? h('kbd', {}, o.key) : '', i >= 0 && o.star && only === undefined ? h('em', {}, 'Coach\'s pick') : '');
      this.open(q, g, { title, text: this.gd?.text || text, body: h('div', { class: `opts ${cols ? `c${cols}` : ''} ${cols === 3 ? 'three' : ''}` }, options.map(btn)) });
      const key = (e) => { const o = options.find((x) => x.key && x.key.toLowerCase() === e.key.toLowerCase()); if (o && !o.off && (only === undefined || o.value === only)) res(o.value); };
      addEventListener('keydown', key); const u = this.unbind; this.unbind = () => { removeEventListener('keydown', key); u?.(); };
    });
  }
  board(on) { const c = this.s.canvas, u = this.unbind; for (const k in on) c.addEventListener(k, on[k]); this.unbind = () => { for (const k in on) c.removeEventListener(k, on[k]); u?.(); }; }
  hitMini(e, list) {
    let best = null, bz = 9; for (const p of list) { const m = this.dir.minis.get(p.id); if (!m) continue; const a = this.s.project(m.world), b = this.s.project(m.head(1)), H = Math.max(e.pointerType === 'touch' ? 48 : 26, a.y - b.y), w = H * 0.36; if (e.clientX > a.x - w && e.clientX < a.x + w && e.clientY < a.y + H * 0.14 && e.clientY > b.y && a.z < bz) { bz = a.z; best = p; } } return best;
  }

  // ---- batting -------------------------------------------------------------------------
  announce(q, g) {
    const d = this.dir; this.s.blurTo = 0.15; this.s.to(Stage.aim(0, 7.8, 29, 50, 0, 0.5), 0.6);
    const lock = this.gd?.only; let aim = lock ? 0 : 0, swing = 'Drive'; d.d.fan(aim);
    return new Promise((res) => {
      const val = h('output', { class: 'aimv' }, 'Aim 0°'), rng = h('input', { type: 'range', min: -35, max: 35, step: 5, value: 0, 'aria-label': 'Aim in degrees' }), sw = h('div', { class: 'opts c3' }), go = h('button', { class: 'go', onclick: () => res({ swing, aim }) }, 'Call the shot');
      const sync = () => { rng.value = aim; val.textContent = `Aim ${sgn(aim)}°`; d.d.aimAt(aim); sw.replaceChildren(...Object.entries(SWINGS).map(([k, t]) => h('button', { class: `opt ${swing === k ? 'sel' : ''} ${lock && lock.swing === k && swing !== k ? 'star' : ''}`, 'aria-pressed': swing === k, onclick: () => { swing = k; audio.click(); sync(); } }, h('b', {}, k), h('span', {}, t[0]), h('small', {}, t[1])))); go.disabled = !!lock && (lock.swing !== swing || lock.aim !== aim); go.textContent = go.disabled ? `Set ${lock.swing} at ${sgn(lock.aim)}°` : 'Call the shot'; tip.textContent = go.disabled ? `You have ${swing} at ${sgn(aim)}°. This lesson needs ${lock.swing} at ${sgn(lock.aim)}°.` : ''; };
      // in a lesson, a click near the target snaps to it
      const near = (a) => set(lock && Math.abs(a - lock.aim) <= 9 ? lock.aim : a);
      const set = (a) => { aim = Math.max(-35, Math.min(35, Math.round(a / 5) * 5)) || 0; sync(); };
      rng.oninput = () => set(+rng.value); const tip = h('span', { class: 'note' });
      const hint = h('button', { class: 'ghost', onclick: () => { const b = scoreSwings(g, q.batter, q.pitcher)[0]; swing = b.swing; aim = b.aim; sync(); } }, 'Ask the bench');
      const m = Math.sign(q.batter.B - q.pitcher.A);
      this.open(q, g, { title: 'Call your shot', text: this.gd?.text || `Bat ${q.batter.B} against Arm ${q.pitcher.A} gives ${m ? sgn(m) : 'no change'}. Click the field or drag the slider to aim. Drift will move the ball up to 15° either way.`, body: h('div', { class: 'aimer' }, sw, h('div', { class: 'aimrow' }, h('button', { class: 'ghost', 'aria-label': 'Five degrees left', onclick: () => set(aim - 5) }, '−5°'), rng, h('button', { class: 'ghost', 'aria-label': 'Five degrees right', onclick: () => set(aim + 5) }, '+5°'), val), h('div', { class: 'row' }, lock ? tip : hint, go)) });
      const at = (e) => { const p = this.s.pickGround(e.clientX, e.clientY); if (p && p.y > 0.5) near(Math.atan2(p.x, p.y) * 180 / Math.PI); }; let drag = false;
      this.board({ pointerdown: (e) => { if (e.button === 0) { drag = true; at(e); } }, pointermove: (e) => { if (drag) at(e); }, pointerup: () => { drag = false; } });
      const key = (e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); set(aim - 5); } if (e.key === 'ArrowRight') { e.preventDefault(); set(aim + 5); } if (e.key === 'Enter' && !go.disabled && document.activeElement?.tagName !== 'BUTTON') res({ swing, aim }); }; addEventListener('keydown', key); const u = this.unbind; this.unbind = () => { removeEventListener('keydown', key); u?.(); };
      sync();
    });
  }
  async pitch(q, g) {
    if (this.opt.two) { const t = g.teams[q.side].club, o = g.teams[1 - q.side].club; await this.pick(q, g, { title: 'Secret pitch', text: `${o.name}, look away. ${t.name}, take the controls.`, options: [{ label: 'Ready', value: 1, cls: 'go' }] }); this.hud.panelHide(); this.unbind?.(); this.unbind = null; }
    return this.pick(q, g, { cols: 3, title: 'Choose the pitch', text: `${q.batter.name} calls ${q.swing} at ${sgn(q.aim)}°. A wrong guess costs the batter 1, a right one adds 2.`, options: [1, 2, 3].map((n) => ({ label: PITCH[n], sub: q.legal.includes(n) ? PITCHES[n] : 'Thrown last pitch', value: n, key: `${n}`, off: !q.legal.includes(n), cls: `pitch p${n}` })) });
  }
  guess(q, g) { return this.pick(q, g, { cols: 3, title: 'Read the pitch', text: 'The pitch is chosen. Guess it for +2 contact. A wrong guess is −1.', options: [1, 2, 3].map((n) => ({ label: PITCH[n], sub: q.legal.includes(n) ? PITCHES[n] : 'Cannot repeat', value: n, key: `${n}`, off: !q.legal.includes(n), cls: `pitch p${n}` })) }); }

  // ---- generic -----------------------------------------------------------------------------
  confirm(q, g) { return this.pick(q, g, { cols: 2, title: q.title, text: q.text, options: [{ label: q.yes || 'Use it', value: true, key: 'Y', star: q.suggest, cls: 'go' }, { label: q.no || 'Save it', value: false, key: 'N', star: !q.suggest }] }); }
  choice(q, g) { return this.pick(q, g, { title: q.title, text: q.text, options: q.options.map((o) => ({ ...o, star: o.value === q.suggest && q.key !== 'Portent' })) }); }
  steal(q, g) { return this.pick(q, g, { title: 'Send a runner?', text: 'Once per half, before the first pitch.', options: [...q.options.map((o, i) => ({ label: `Steal ${BAG_NAME[o.base + 1]}`, sub: `${o.player.name}, sprint ${pct(o.player.S / 6)}`, value: i })), { label: 'Stay put', value: null }] }); }
  stealDefense(q, g) { return this.pick(q, g, { cols: 2, title: 'They are running', text: `${q.player.name} breaks for ${BAG_NAME[q.base + 1]}.`, options: [{ label: 'Cover', sub: 'Always a tag, but adds a ball', value: true }, { label: 'Pitch', sub: 'Tag only if the sprint fails', value: false }] }); }
  catch(q, g) {
    this.s.follow = null; this.s.blurTo = 0.2; this.dir.showReach(q.options, q.pt); this.dir.d.mark(q.pt); this.s.to(this.dir.focus(q.pt.x * 0.8, q.pt.y * 0.84, 24, 44), 0.5);
    return this.pick(q, g, { title: q.over ? 'Rob the home run?' : 'Go for the catch?', text: q.over ? `It clears the wall at ${q.carry}". One defender may leap at the 30" mark. A miss is a home run.` : `One attempt at the ${q.kind === 'line' ? 'line drive' : 'fly'}. A miss leaves the ball loose at their feet.`, options: [...q.options.slice(0, 4).map((o, i) => ({ label: `${o.player.post} ${o.player.name}`, sub: `Glove needs ${o.tn}, ${pct(o.p)}`, value: o.player.id, star: i === 0, hover: () => { for (const m of this.dir.minis.values()) m.hot = m.p === o.player; } })), { label: 'Let it drop', sub: q.over ? 'Concede the homer' : 'Keep your posts', value: null }] });
  }
  commit(q, g) {
    const r = q.runner, m = this.dir.mini(r.p); m.hot = true; const risk = legRisk(g, r, q.dest), G = this.dir.d.group('ui'); this.dir.d.line(G, BAG[r.base], BAG[q.dest], '#ffe28a', 0.4, true); this.s.to(this.dir.overview(), 0.4);
    const word = risk < 0.12 ? 'Low risk' : risk < 0.35 ? 'Some risk' : 'High risk';
    return this.pick(q, g, { cols: 2, title: `${r.p.name} to ${BAG_NAME[q.dest]}?`, text: q.beat === 3 ? 'One extra leg. No force, so the defense needs a tag.' : 'This runner is not forced. Once sent, they cannot turn back.', options: [{ label: 'Run', sub: `${word}, about ${pct(risk)} to be out`, value: true, key: 'R', star: risk < (q.dest === 4 ? 0.45 : 0.22), cls: 'go' }, { label: 'Hold', sub: `Stay at ${BAG_NAME[r.base]}`, value: false, key: 'H', star: risk >= (q.dest === 4 ? 0.45 : 0.22) }] });
  }
  async brawl(q, g) {
    this.s.to(this.dir.overview(), 0.4); const best = await this.cpu.ask(q, g);
    return this.pick(q, g, { title: 'Start a brawl?', text: `Costs one bell. ${q.offense ? 'Drop the guard before you leave the bag. If your runner falls, that is an out.' : 'Drop the runner and it is an out. If your guard falls, the bag is open.'}`, options: [...q.pairs.slice(0, 5).map((o, i) => { const a = q.offense ? o.runner.p : o.defender, b = q.offense ? o.defender : o.runner.p; return { label: `${a.name} v ${b.name}`, sub: `At ${BAG_NAME[o.bag]}. Drops them ${pct(o.odds.win)}, backfires ${pct(o.odds.lose)}`, value: i, star: i === best, cls: 'fight', hover: () => { for (const m of this.dir.minis.values()) m.hot = m.p === a || m.p === b; } }; }), { label: 'Keep it civil', value: null, star: best == null, key: 'N' }] });
  }

  // ---- direct board control ---------------------------------------------------------------------
  shift(q, g) {
    this.s.blurTo = 0.15; this.s.to(Stage.aim(0, 17.6, 49, 58, 0, 0), 0.5); const moves = new Map(), d = this.dir; let sel = null; const max = () => (q.bell ? 3 : 2);
    return new Promise((res) => {
      const info = h('span', { class: 'note' }), draw = () => { const G = d.d.group('ui'); for (const post of MOBILE_POSTS) { const p = g.fielder(post); if (!p) continue; const a = g.at(p), m = d.mini(p); m.hot = !sel || sel === post; if (sel === post) d.d.circle(G, a, 2, '#8fd3ff', 0.22); const mv = moves.get(post); const t = label(post, { size: 1.25, color: mv ? '#b8f0c9' : '#fff4d8' }); t.position.copy(V(m.x, m.y, 4.6)); G.add(t); } info.textContent = sel ? `${POST_NAMES[sel]}: click a spot inside the ring.` : `${moves.size} of 2 shifted${moves.size === 2 && q.bell ? '. A third costs a bell' : ''}.`; };
      const put = (post, x, y) => { const p = g.fielder(post), a = g.at(p), t = clampFair(stepToward(a, { x, y }, 2)); if (!moves.has(post) && moves.size >= max()) return; moves.set(post, { post, ...t }); const m = d.mini(p); m.moveTo(t.x, t.y, { speed: 14 }).then(draw); audio.tap(); };
      const clear = () => { for (const post of moves.keys()) { const p = g.fielder(post), a = g.at(p); d.mini(p).moveTo(a.x, a.y, { speed: 20 }).then(draw); } moves.clear(); sel = null; draw(); };
      const pre = (list) => { clear(); for (const [p, x, y] of list) put(p, x, y); };
      this.open(q, g, { title: 'Set the defense', text: `${g.batter.name} is up, Power ${g.batter.P}. Shift up to two of the five mobile fielders by 2". Click a fielder, then a spot.`, body: h('div', {}, h('div', { class: 'row wrap' }, h('button', { class: 'ghost', onclick: () => pre([['CF', 0, 27], ['LF', -13, 22.8]]) }, 'Deep left'), h('button', { class: 'ghost', onclick: () => pre([['CF', 0, 27], ['RF', 13, 22.8]]) }, 'Deep right'), h('button', { class: 'ghost', onclick: () => pre([['SS', -3.4, 14], ['RV', 3.4, 14]]) }, 'Double-play depth'), h('button', { class: 'ghost', onclick: clear }, 'Reset')), h('div', { class: 'row' }, info, h('button', { class: 'go', onclick: () => res([...moves.values()]) }, 'Play ball'))) });
      this.board({ pointerdown: (e) => { if (e.button) return; const p = this.hitMini(e, MOBILE_POSTS.map((k) => g.fielder(k)).filter(Boolean)); if (p && p.post !== sel) { sel = p.post; draw(); audio.click(); return; } const w = this.s.pickGround(e.clientX, e.clientY); if (sel && w) { put(sel, w.x, w.y); sel = null; draw(); } } });
      const key = (e) => { if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') res([...moves.values()]); }; addEventListener('keydown', key); const u = this.unbind; this.unbind = () => { removeEventListener('keydown', key); u?.(); }; draw();
    });
  }
  freeMove(q, g) {
    const m = this.dir.mini(q.player); m.hot = true; const G = this.dir.d.group('ui'), a = g.at(q.player); this.dir.d.circle(G, a, q.range, '#8fd3ff', 0.22); this.hud.rollHide(); this.s.clearDice(); this.s.to(this.dir.focus(a.x, a.y, 19, 46), 0.5);
    return new Promise((res) => { this.open(q, g, { title: q.key, text: `${q.text} Click inside the ring.`, body: h('div', { class: 'row' }, h('button', { class: 'ghost', onclick: () => res(null) }, 'Skip')) }); this.board({ pointerdown: (e) => { const w = this.s.pickGround(e.clientX, e.clientY); if (w) res(clampFair(stepToward(a, w, q.range))); } }); });
  }
  fieldChoices(g, st, plan) {
    const out = [], hold = g.ball.holder, free = g.standing.filter((p) => p !== hold), T = g.moving(), tag = (p) => p2d6(10 - p.G - (g.has(p, 'Clamp') ? 1 : 0) - (g.kit(p, 'Gaff') ? 1 : 0));
    const eq = (a) => plan && plan.kind === a.kind && (a.kind === 'throw' ? plan.to === a.to : plan.id === a.id) && (a.kind !== 'support' || a.bag === undefined || same(a, plan));
    if (!st.ballUsed && !hold) {
      const list = free.filter((p) => p.id !== st.support).map((p) => ({ p, d: dist(g.at(p), g.ball) })).sort((a, b) => a.d - b.d), can = list.filter((o) => o.d <= o.p.S + 3), use = (can.length ? can.sort((a, b) => g.scoopOdds(b.p) - g.scoopOdds(a.p) || a.d - b.d) : list).slice(0, 3);
      if (plan?.kind === 'fetch' && !use.some((o) => o.p.id === plan.id)) { const o = list.find((x) => x.p.id === plan.id); if (o) use.unshift(o); }
      for (const { p, d } of use) { const t = plan?.kind === 'fetch' && plan.id === p.id ? plan : g.pickupSpot(p); const ok = dist(t, g.ball) <= 1.001; out.push({ a: { kind: 'fetch', id: p.id, x: t.x, y: t.y }, label: `${ok ? 'Fetch' : 'Chase'} with ${p.post}`, sub: ok ? `${p.name}, scoop ${pct(g.scoopOdds(p))}` : `${p.name}, ${d.toFixed(1)}" away` }); }
    }
    if (!st.ballUsed && hold) {
      const at = g.at(hold), onBag = [1, 2, 3, 4].find((b) => same(at, BAG[b]));
      const force = T.find((r) => r.forced && r.dest === onBag); out.push({ a: { kind: 'carry', id: hold.id, x: at.x, y: at.y }, label: force ? `Claim ${BAG_NAME[onBag]}` : 'Hold the ball', sub: force ? 'Force out when the beat ends' : `${hold.name} stays put` });
      for (const b of [4, 3, 2, 1]) if (b !== onBag && dist(at, BAG[b]) <= hold.S + 2) { const r = T.find((x) => x.dest === b); out.push({ a: { kind: 'carry', id: hold.id, ...BAG[b] }, label: `Carry to ${BAG_NAME[b]}`, sub: r ? (r.forced ? 'Force out, certain' : `Then tag, ${pct(tag(hold))}`) : 'No runner due', rank: r ? 2 : 0 }); }
      const tos = free.map((p) => ({ p, bag: [4, 3, 2, 1].find((b) => same(g.at(p), BAG[b])), o: g.throwOdds(hold, p) })).filter((x) => x.o > 0), hot = tos.filter((x) => x.bag && T.some((r) => r.dest === x.bag)), rest = tos.filter((x) => !hot.includes(x)).sort((a, b) => !!b.bag - !!a.bag || b.o - a.o);
      for (const x of [...hot, ...rest].slice(0, 5)) { const r = x.bag && T.find((q) => q.dest === x.bag); out.push({ a: { kind: 'throw', to: x.p.id }, label: `Throw to ${x.p.post}`, sub: `${x.o === 1 ? 'Automatic' : pct(x.o)}${r ? (r.forced ? ', forces the runner' : `, then tag ${pct(tag(x.p))}`) : `, ${dist(at, g.at(x.p)).toFixed(0)}"`}` }); }
    }
    if (!st.supportUsed) for (const b of [4, 3, 2, 1]) {
      const need = T.some((r) => r.dest === b) || g.alive().some((r) => r.base === b - 1); if (!need || g.standing.some((p) => same(g.at(p), BAG[b]))) continue;
      const c = free.filter((p) => p.id !== st.actor && p.id !== st.receiver).map((p) => ({ p, d: dist(g.at(p), BAG[b]) })).sort((x, y) => x.d - y.d)[0];
      if (c && c.d < 14) { const t = clampFair(stepToward(g.at(c.p), BAG[b], g.moveRange(c.p, 'support'))); out.push({ a: { kind: 'support', id: c.p.id, x: t.x, y: t.y, bag: b }, label: `Cover ${BAG_NAME[b]} with ${c.p.post}`, sub: same(t, BAG[b]) ? 'Support move, gets there' : `Support move, ${(c.d - g.moveRange(c.p, 'support')).toFixed(1)}" short`, sup: true }); }
    }
    for (const o of out) o.star = !!eq(o.a);
    return out;
  }
  field(q, g) {
    const { st } = q, plan = planField(g, st), d = this.dir; this.s.blurTo = 0.15; this.s.to(Stage.aim(0, 17.6, 49, 57, 0, 0), 0.45); this.hud.rollHide(); this.s.clearDice();
    let ch = this.fieldChoices(g, st, plan); let only = this.gd?.only; const all = ch; if (only) ch = ch.filter((o) => only.kind === o.a.kind && (only.id == null || only.id === o.a.id) && (only.to == null || only.to === o.a.to) && (only.x == null || Math.hypot(o.a.x - only.x, o.a.y - only.y) < 0.6));
    if (only && !ch.length) { ch = all; only = null; this.gd = null; }
    const T = g.moving(); let sel = null;
    return new Promise((res) => {
      const hold = g.ball.holder, base = () => { const G = d.d.group('ui'); for (const r of T) d.d.line(G, d.g.runnerXY(r), BAG[r.dest], r.forced ? '#ff8d6b' : '#ffe28a', 0.3, true); if (!hold) { const L = d.d.group('mark'); d.d.circle(L, g.ball, 1, '#ffcf4a', 0.3); } for (const p of g.standing) { const m = d.mini(p), t = label(p.post, { size: 1.05, color: p === hold ? '#ffe28a' : '#fff4d8' }); t.position.copy(V(m.x, m.y, 4.5)); G.add(t); } };
      const show = (a) => { const G = d.d.group('ui2'), p = a.kind === 'throw' ? hold : g.standing.find((x) => x.id === a.id), from = g.at(p), to = a.kind === 'throw' ? g.at(g.standing.find((x) => x.id === a.to)) : a; for (const m of d.minis.values()) m.hot = m.p === p; if (a.kind === 'throw') d.d.bands(G, from); else d.d.circle(G, from, a.kind === 'support' ? g.moveRange(p, 'support') : p.S + 2, '#8fd3ff', 0.14); d.d.line(G, from, to, a.kind === 'throw' ? '#ffe28a' : '#8fd3ff', 0.26, true); };
      const render = (extra) => {
        const btn = (o) => h('button', { class: `opt ${o.star ? 'star' : ''} ${o.sup ? 'sup' : ''}`, onclick: () => res(o.a), onmouseenter: () => show(o.a), onfocus: () => show(o.a) }, h('b', {}, o.label), h('span', {}, o.sub), o.star ? h('em', {}, 'Coach\'s pick') : '');
        this.open(q, g, { title: `Beat ${q.beat}. ${st.ballUsed ? 'One support move left' : st.supportUsed ? 'One ball action left' : 'Field the ball'}`, text: this.gd?.text || (T.length ? `${T.map((r) => `${r.p.name} ${r.forced ? 'is forced to' : 'is running to'} ${BAG_NAME[r.dest]}`).join('. ')}. Pick an action, or click a fielder then a spot.` : 'Nobody is running yet. Cover the next bag, or end the beat.'), body: h('div', {}, h('div', { class: 'opts c3' }, (extra || ch).map(btn)), h('div', { class: 'row' }, extra ? h('button', { class: 'ghost', onclick: () => { sel = null; d.d.clear('ui2'); render(); } }, 'Back') : h('span', { class: 'note' }, st.ballUsed ? 'Ball action spent.' : 'One ball action and one support move each beat.'), h('button', { class: 'go', disabled: !!only && only.kind !== 'done', onclick: () => res({ kind: 'done' }) }, 'End the beat'))) });
      };
      base(); if (plan && !only) show(plan); else if (ch[0]) show(ch[0].a); render();
      if (!only) this.board({ pointerdown: (e) => {
        if (e.button) return; const p = this.hitMini(e, g.standing);
        if (p && p !== sel) {
          sel = p; audio.click(); const x = []; if (p !== hold && hold && !st.ballUsed && g.throwOdds(hold, p)) { const o = g.throwOdds(hold, p), D = dist(g.at(hold), g.at(p)); x.push({ a: { kind: 'throw', to: p.id }, label: `Throw to ${p.post}`, sub: `${D.toFixed(1)}", ${throwTN(D) ? `needs ${throwTN(D)}, ` : ''}${pct(o)}` }); }
          const G = d.d.group('ui2'); for (const m of d.minis.values()) m.hot = m.p === p; const can = p === hold ? !st.ballUsed : !st.supportUsed || (!hold && !st.ballUsed); if (can) d.d.circle(G, g.at(p), p === hold ? p.S + 2 : g.moveRange(p, 'support'), '#8fd3ff', 0.2); render(x.length ? x : ch); return;
        }
        if (!sel) return; const w = this.s.pickGround(e.clientX, e.clientY); if (!w) return; let t = clampFair(w); for (const b of BAG) if (dist(t, b) < 0.9) t = { ...b }; const from = g.at(sel), near = !hold && !st.ballUsed && sel.id !== st.support && dist(stepToward(from, t, sel.S + 2), g.ball) <= 1.6;
        if (sel === hold) { if (!st.ballUsed) res({ kind: 'carry', id: sel.id, ...t }); } else if (near) { const q2 = dist(t, g.ball) > 1 ? stepToward(from, g.ball, sel.S + 2) : stepToward(from, t, sel.S + 2); res({ kind: 'fetch', id: sel.id, ...q2 }); } else if (!st.supportUsed && sel.id !== st.actor && sel.id !== st.receiver) res({ kind: 'support', id: sel.id, ...stepToward(from, t, g.moveRange(sel, 'support')) });
      } });
    });
  }
}
export { FENCE };
