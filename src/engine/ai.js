// CPU coach and the shared tactical helpers the human UI uses for hints.
import { BAG, BAG_NAME, DRIFT, FENCE, dist, ray, p2d6, stepToward, throwTN, clampFair, same } from './game.js';
import { MOBILE_POSTS } from '../data/teams.js';

const pick = (w, rnd) => { const s = w.reduce((a, b) => a + b, 0); let r = rnd() * s; for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; } return w.length - 1; };

// ---- batting --------------------------------------------------------------
function endValue(g, kind, carry, angle, bat) {
  const over = carry > 30, pt = ray(angle, Math.min(carry, FENCE));
  const on = [1, 2, 3].filter((b) => g.bases[b]).length;
  const c = g.catchers(kind, carry, pt)[0]; const pc = c ? c.p : 0;
  if (over && kind === 'fly') return (1 - pc) * (1.5 + on);
  let out = 0;
  const b1 = BAG[1];
  for (const p of g.standing) {
    const d = dist(g.at(p), pt);
    if (d > p.S + 3) continue;
    const tn = throwTN(dist(pt, b1)); const pt1 = tn === 0 ? 1 : tn == null ? 0 : p2d6(tn - p.A);
    out = Math.max(out, g.scoopOdds(p) * Math.max(pt1, dist(pt, b1) <= p.S + 3 ? 1 : 0));
  }
  const flash = (bat.S / 6) ** 2; out *= 1 - flash;
  return (1 - pc) * ((1 - out) * (0.6 + on * 0.22) + (carry > 17 ? 0.2 : 0) - out * 0.15) - pc * 0.1;
}
export function scoreSwings(g, bat, pit) {
  const legal = [1, 2, 3].filter((n) => n !== g.lastPitch);
  const m0 = Math.sign(bat.B - pit.A), pr = 1 / legal.length, res = [], memo = new Map();
  const val = (k, c, a) => { const key = `${k}${c}|${a}`; if (!memo.has(key)) memo.set(key, endValue(g, k, c, a, bat)); return memo.get(key); };
  for (const swing of ['Tap', 'Drive', 'Loft']) for (let aim = -35; aim <= 35; aim += 5) {
    let v = 0;
    for (const pitch of legal) for (const right of [true, false]) {
      const w0 = (1 / legal.length) * (right ? pr : 1 - pr);
      const bonus = m0 + (right ? 2 : -1) + (swing === 'Tap' ? 1 : swing === 'Loft' ? -1 : 0);
      for (let n = 5; n <= 12; n++) {
        const w1 = w0 * (6 - Math.abs(7 - n)) / 36, c = n + bonus;
        if (c < 7) { v -= w1 * 0.06; continue; }
        const kind = g.flightKind(swing, c), pm = pitch === 1 ? 2 : pitch === 3 ? -2 : 0;
        for (let f = 1; f <= 6; f++) {
          let a = aim + DRIFT[f]; if (pitch === 2 && !right) a += a < 0 ? -5 : 5;
          if (Math.abs(a) > 45 && g.has(bat, 'Hook')) a -= Math.sign(a) * 5;
          if (Math.abs(a) > 45 && g.kit(bat, 'Needle')) a -= Math.sign(a) * 5;
          if (Math.abs(a) > 45) { v -= w1 / 6 * 0.06; continue; }
          const extra = kind === 'fly' ? (g.kit(bat, 'Kiln') ? 1 : 0) + (g.has(bat, 'Wallop') ? 1 : 0) : 0;
          const base = swing === 'Tap' ? 4 : kind === 'ground' ? 7 + bat.P + pm : kind === 'line' ? 15 + bat.P + pm : (swing === 'Loft' ? 18 : 17) + bat.P + pm + extra;
          for (const [d, w] of kind === 'fly' ? [[5, 0.28], [7, 0.44], [9, 0.28]] : [[2, 0.33], [4, 0.34], [5, 0.33]]) v += w1 / 6 * w * val(kind, base + d, a);
        }
      }
    }
    res.push({ swing, aim, v });
  }
  return res.sort((a, b) => b.v - a.v);
}

// ---- running ----------------------------------------------------------------
export function legRisk(g, r, dest) {
  // Estimate the chance this leg ends in an out.
  const h = g.ball.holder, bag = BAG[dest];
  const tag = (p) => p2d6(10 - p.G - (g.has(p, 'Clamp') ? 1 : 0) - (g.kit(p, 'Gaff') ? 1 : 0));
  const guards = g.standing.filter((p) => same(g.at(p), bag));
  const early = (g.sprintTN(r.p, true, r) / 6) * (g.sprintTN(r.p, false, r) / 6);
  let best = 0;
  const viaHolder = (p, at) => {
    const d = dist(at, bag);
    let v = d <= (p.S + 2) ? tag(p) : 0;
    for (const q of guards) if (q !== p) { const tn = throwTN(d); if (tn != null) v = Math.max(v, (tn === 0 ? 1 : p2d6(tn - g.throwMods(p).reduce((s, m) => s + m.v, 0))) * tag(q)); }
    return v;
  };
  if (h) {
    const one = viaHolder(h, g.at(h)); best = one > 0 ? 1 - (1 - one) : 0;
    for (const q of g.standing) if (q !== h) best = Math.max(best, g.throwOdds(h, q) * viaHolder(q, g.at(q)) * 0.95);
    return best * (g.holderOn(dest) ? 1 : 1 - early * 0.6);
  }
  for (const p of g.standing) if (dist(g.at(p), g.ball) <= p.S + 3) best = Math.max(best, g.scoopOdds(p) * viaHolder(p, g.ball));
  return best * (1 - early);
}

// ---- fielding -----------------------------------------------------------------
function threats(g) {
  const w = [0, 1, 1.12, 1.25, 1.8], last = g.outs >= 2;
  const tagP = (p) => p2d6(10 - p.G - (g.has(p, 'Clamp') ? 1 : 0) - (g.kit(p, 'Gaff') ? 1 : 0));
  const mv = g.moving().map((r) => ({ r, bag: r.dest, forced: r.forced, w: last ? (r.forced ? 1.5 : 1.2) : w[r.dest] }));
  const list = mv.length ? mv : g.alive().filter((r) => r.base < 4 && r.base > 0 && !r.extra).map((r) => ({ r, bag: r.base + 1, forced: false, w: w[r.base + 1] * 0.5 }));
  return list.map((t) => ({ ...t, out: (p) => (t.forced ? 1 : tagP(p)) }));
}
/** Pick the next fielding action for the current defense. */
export function planField(g, st) {
  const T = threats(g), h = g.ball.holder;
  const free = g.standing.filter((p) => p !== h);
  const guardsAt = (bag, except) => free.filter((p) => p !== except && same(g.at(p), BAG[bag]));
  let act = null;
  if (!st.ballUsed) {
    if (!h) {
      let best = { s: -1 };
      for (const p of free) {
        if (p.id === st.support) continue;
        const range = p.S + 2, d = dist(g.at(p), g.ball);
        const tele = g.hasClub(g.def, 'telescopicFingers') ? 1 : 0;
        const cands = [];
        for (const t of T) if (dist(BAG[t.bag], g.ball) <= 1 && dist(g.at(p), BAG[t.bag]) <= range) cands.push({ ...BAG[t.bag], plus: t.w * t.out(p) });
        for (const t of T) { const q = stepToward(g.ball, BAG[t.bag], 0.98); if (dist(g.at(p), q) <= range) cands.push({ ...clampFair(q), plus: 0.1 }); }
        if (d <= range) cands.push({ x: g.ball.x, y: g.ball.y, plus: 0 });
        const near = stepToward(g.at(p), g.ball, range);
        cands.push({ ...near, plus: 0 });
        for (const c of cands) {
          const dd = dist(c, g.ball), ok = dd <= 1 + 1e-6 ? g.scoopOdds(p) : dd <= 2 && tele ? g.scoopOdds(p) * 0.9 : 0;
          let follow = 0;
          for (const t of T) for (const q of guardsAt(t.bag, p)) { const tn = throwTN(dist(c, BAG[t.bag])); if (tn != null) follow = Math.max(follow, t.w * t.out(q) * (tn === 0 ? 1 : p2d6(tn - g.throwMods(p).reduce((s, m) => s + m.v, 0)))); }
          const lone = T.some((t) => same(g.at(p), BAG[t.bag]) && !same(c, BAG[t.bag]) && !guardsAt(t.bag, p).length);
          const s = ok * (1 + follow + c.plus) - (lone ? 0.25 : 0) + (ok ? 0 : 0.2 / (1 + dd)) - dist(g.at(p), c) * 0.004;
          if (s > best.s) best = { s, kind: 'fetch', id: p.id, x: c.x, y: c.y, why: ok ? 'Fetch and scoop' : 'Chase the ball' };
        }
      }
      if (best.kind) act = best;
    } else {
      const at = g.at(h), range = h.S + 2, opts = [{ s: 0.01, kind: 'carry', id: h.id, x: at.x, y: at.y, why: 'Hold' }];
      for (const t of T) {
        if (dist(at, BAG[t.bag]) <= range) opts.push({ s: t.w * t.out(h), kind: 'carry', id: h.id, ...BAG[t.bag], why: `Carry to ${BAG_NAME[t.bag]}` });
        for (const q of guardsAt(t.bag, h)) { const p = g.throwOdds(h, q); if (p) opts.push({ s: t.w * t.out(q) * p - 0.02, kind: 'throw', to: q.id, why: `Throw to ${q.post}` }); }
      }
      if (g.beat % 2 === 1) for (const q of free) for (const t of T) {
        // relay: one throw now, one action next beat
        const p1 = g.throwOdds(h, q); if (!p1) continue;
        const d2 = dist(g.at(q), BAG[t.bag]);
        let p2 = d2 <= q.S + 2 ? t.out(q) : 0;
        for (const r of guardsAt(t.bag, q)) if (r !== q) p2 = Math.max(p2, g.throwOdds(q, r) * t.out(r));
        opts.push({ s: p1 * p2 * t.w * 0.75, kind: 'throw', to: q.id, why: `Relay through ${q.post}` });
      }
      if (!T.length) return st.supportUsed ? null : null;
      act = opts.sort((a, b) => b.s - a.s)[0];
    }
  }
  if (!st.supportUsed && T.length) {
    const main = [...T].sort((a, b) => b.w - a.w);
    const busy = act?.kind === 'fetch' ? act.id : null;
    for (const t of main) {
      if (free.some((p) => p.id !== busy && same(g.at(p), BAG[t.bag])) || (h && g.on(h, t.bag))) continue;
      const c = free.filter((p) => p.id !== busy && p.id !== st.actor && p.id !== st.receiver && !T.some((q) => q !== t && same(g.at(p), BAG[q.bag])))
        .map((p) => ({ p, d: dist(g.at(p), BAG[t.bag]), m: g.moveRange(p, 'support') })).sort((a, b) => (a.d > a.m) - (b.d > b.m) || a.d - b.d)[0];
      if (c && c.d < 13) { const q = clampFair(stepToward(g.at(c.p), BAG[t.bag], c.m)); return { kind: 'support', id: c.p.id, x: q.x, y: q.y, why: `Cover ${BAG_NAME[t.bag]}` }; }
    }
  }
  return act;
}

export class CpuCoach {
  constructor(rnd = Math.random, level = 1) { this.rnd = rnd; this.level = level; this.human = false; }
  async ask(q, g) {
    const rnd = this.rnd;
    switch (q.type) {
      case 'shift': {
        const b = g.batter, out = [];
        const deep = b.P >= 4 || g.kit(b, 'Kiln') || g.has(b, 'Wallop');
        if (deep) { out.push({ post: 'CF', x: 0, y: 27 }); const s = rnd() < 0.5 ? -1 : 1; out.push({ post: s < 0 ? 'LF' : 'RF', x: s * 12.8, y: 22.8 }); }
        else { if (g.bases[1]) out.push({ post: 'RV', x: 3.4, y: 14 }); else out.push({ post: 'RV', x: 5.6, y: 11.2 }); out.push(rnd() < 0.5 ? { post: 'SS', x: -5.4, y: 11.2 } : { post: 'CF', x: 0, y: 23.2 }); }
        return out.filter((m) => MOBILE_POSTS.includes(m.post));
      }
      case 'announce': {
        const s = scoreSwings(g, q.batter, q.pitcher).slice(0, 8);
        return s[pick(s.map((o, i) => Math.exp((o.v - s[0].v) * 40) + 0.01 / (i + 1)), rnd)];
      }
      case 'pitch': {
        const w = q.legal.map((n) => (n === 2 ? 1 + Math.abs(q.aim) / 25 : n === 3 ? (q.swing === 'Loft' ? 1.7 : q.swing === 'Tap' ? 0.9 : 1.2) : (q.swing === 'Tap' ? 1.1 : 0.75)));
        return q.legal[pick(w, rnd)];
      }
      case 'guess': {
        const w = q.legal.map((n) => (n === 2 ? 1 + Math.abs(q.aim) / 30 : n === 3 ? (q.swing === 'Loft' ? 1.6 : 1.1) : 0.85));
        return q.legal[pick(w, rnd)];
      }
      case 'catch': return q.options[0].player.id;
      case 'commit': {
        const r = q.runner, risk = legRisk(g, r, q.dest);
        const cap = q.dest === 4 ? (g.outs === 2 ? 0.62 : 0.45) : g.outs === 2 ? 0.22 : q.dest === 3 ? 0.22 : 0.26;
        return risk <= cap * (0.85 + rnd() * 0.3);
      }
      case 'brawl': {
        let bi = null, bs = 0;
        q.pairs.forEach((o, i) => {
          const { win, lose } = o.odds;
          const s = q.offense ? win * (g.ball.holder === o.defender ? 0.7 : 0.35) - lose * 1.3 - 0.08 : win * 1.1 - lose * 0.45 - 0.1;
          if (s > bs) { bs = s; bi = i; }
        });
        return bi;
      }
      case 'field': return planField(g, q.st);
      case 'freeMove': {
        const t = threats(g).find((o) => !g.standing.some((p) => same(g.at(p), BAG[o.bag])));
        return t ? clampFair(stepToward(g.at(q.player), BAG[t.bag], q.range)) : null;
      }
      case 'steal': { const i = q.options.findIndex((o) => g.sprintTN(o.player, true) >= 4); return i >= 0 && rnd() < 0.5 ? i : null; }
      case 'stealDefense': return rnd() < 0.4;
      case 'confirm': return !!q.suggest;
      case 'choice': return q.suggest;
      default: return null;
    }
  }
}
