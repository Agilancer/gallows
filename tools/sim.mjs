// Headless rules check: validates all 36 printed lineups, then plays CPU v CPU games.
// Usage: node tools/sim.mjs [games]
import { Game, isFair } from '../src/engine/game.js';
import { CpuCoach } from '../src/engine/ai.js';
import { CLUBS, GEAR, PROFILE_COST, POSTS, buildTeam } from '../src/data/teams.js';

let bad = 0;
for (const c of CLUBS) for (const k of 'ABC') {
  const t = buildTeam(c.key, k), l = c.lineups[k];
  const [a, b] = l.cost.replace(/,/g, '').split(' + ').map(Number);
  const pay = [...l.posts].reduce((s, x) => s + PROFILE_COST[x], 0), kit = l.kit.split(',').reduce((s, x) => s + GEAR[x.trim().split(' ')[0]].cost, 0);
  const ok = l.posts.length === 12 && pay === a && kit === b && new Set(t.order).size === 10 && t.order.every(Boolean) && l.posts[0] === 'P' && l.posts[1] === 'C';
  if (!ok) { bad++; console.log('LINEUP MISMATCH', c.key, k, { pay, a, kit, b, n: l.posts.length }); }
}
console.log(bad ? `${bad} lineup errors` : 'All 36 lineups match the printed costs.');

const N = +(process.argv[2] || 200), ev = {}; let runs = 0, ties = 0, homeW = 0; const pts = {};
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const v = CLUBS[i % 12], h = CLUBS[(i * 5 + 1 + Math.floor(i / 12)) % 12];
  const g = new Game({
    visitor: { club: v.key, lineup: 'ABC'[i % 3] }, home: { club: h.key, lineup: 'ABC'[(i >> 1) % 3] },
    coaches: [new CpuCoach(), new CpuCoach()], options: { steals: i % 2 === 0, shootout: i % 4 === 0 },
    io: { async fx(n, d, G) {
      ev[n] = (ev[n] || 0) + 1;
      if (n === 'out') ev[`out:${d.how}`] = (ev[`out:${d.how}`] || 0) + 1;
      if (n === 'rule') ev[`rule:${d.name}`] = (ev[`rule:${d.name}`] || 0) + 1;
      if (n === 'dice' && ['scoop', 'throw', 'tag', 'catch', 'fight'].includes(d.kind)) { const k = `${d.kind}:${d.ok ? 'ok' : 'miss'}`; ev[k] = (ev[k] || 0) + 1; }
      if (G.outs > 3) throw new Error('outs > 3');
      if (G.bells.some((b) => b < 0)) throw new Error('bells < 0');
      if (!isFair(G.ball, 0.1)) throw new Error(`ball foul ${JSON.stringify([G.ball.x, G.ball.y])} after ${n}`);
      for (const f of G.fielders) if (!isFair(G.at(f), 0.1)) throw new Error('fielder out of park');
      if (n === 'paStart' && G.fielders.length !== 10) throw new Error('short defense');
      if (n === 'paEnd') { const on = [1, 2, 3].map((b) => G.bases[b]).filter(Boolean); if (new Set(on).size !== on.length) throw new Error('duplicate runner'); }
    } },
  });
  const w = await g.play();
  runs += g.score[0] + g.score[1]; if (w === -1) ties++; if (w === 1) homeW++;
  for (const [s, t] of g.teams.entries()) { const k = t.club.name; pts[k] ||= [0, 0]; pts[k][1]++; pts[k][0] += w === -1 ? 0.5 : w === s ? 1 : 0; }
  if (g.score[0] !== g.line[0].reduce((a, b) => a + b, 0)) throw new Error('line score mismatch');
}
console.log(`${N} games, ${(Date.now() - t0) / N | 0} ms each. Runs per club per game ${(runs / N / 2).toFixed(2)}. Ties ${ties}. Home wins ${homeW}.`);
console.log(Object.entries(pts).map(([k, [a, b]]) => `${k} ${(a / b * 100).toFixed(0)}%`).join(', '));
console.log(Object.entries(ev).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}=${(n / N).toFixed(2)}`).join('  '));
