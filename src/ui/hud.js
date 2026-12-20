import { PITCH, sgn } from '../engine/game.js';
import { SKILLS, GEAR, CLUB_BY_KEY } from '../data/teams.js';
import { spriteUrl } from '../render/minis.js';

export const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat(3)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
};
/** Club colour plus a readable text colour for it, as CSS variables. */
export const paint = (c) => { const n = parseInt(c.slice(1), 16), f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); const l = 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); return `--c:${c};--t:${l > 0.2 ? '#17130c' : '#fff8e8'}`; };
const STATS = [['B', 'Bat'], ['P', 'Power'], ['S', 'Speed'], ['G', 'Glove'], ['A', 'Arm'], ['F', 'Fight'], ['H', 'Hide']];
export const statRow = (p) => h('div', { class: 'stats' }, STATS.map(([k, n]) => h('span', { title: n, class: p[k] >= 4 ? 'hi' : p[k] <= 2 ? 'lo' : '' }, h('i', {}, k), p[k])));
const pips = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const die = (v, cls = '') => h('span', { class: `die ${cls}`, 'aria-label': v }, Array.from({ length: 9 }, (_, i) => h('b', { class: pips[v].includes(i + 1) ? 'on' : '' })));

export class Hud {
  constructor(root) {
    this.root = root; root.innerHTML = '';
    this.top = h('div', { class: 'board', hidden: true }); this.logBox = h('div', { class: 'log', 'aria-live': 'polite' }); this.call = h('div', { class: 'callout' }); this.rollBox = h('div', { class: 'roll', hidden: true }); this.ruleBox = h('div', { class: 'rule', hidden: true });
    this.left = h('div', { class: 'pcard left', hidden: true }); this.right = h('div', { class: 'pcard right', hidden: true }); this.reveals = h('div', { class: 'reveal', hidden: true }); this.beatBox = h('div', { class: 'beats', hidden: true }); this.panelBox = h('div', { class: 'panel', hidden: true }); this.vsBox = h('div', { class: 'vs', hidden: true }); this.tools = h('div', { class: 'tools' });
    this.barT = h('div', { class: 'bar t' }); this.barB = h('div', { class: 'bar b' });
    root.append(this.barT, this.barB, this.top, this.beatBox, this.logBox, this.left, this.right, this.vsBox, this.rollBox, this.ruleBox, this.reveals, this.call, this.panelBox, this.tools);
  }
  show(on) { if (!on) this.skip(); for (const e of [this.top, this.logBox, this.tools]) e.hidden = !on; if (!on) { for (const e of [this.left, this.right, this.rollBox, this.ruleBox, this.reveals, this.beatBox, this.panelBox, this.vsBox]) e.hidden = true; this.logBox.innerHTML = ''; this.call.className = 'callout'; this.letterbox(false); } }
  update(g) {
    const t = g.teams, dots = (n, m, c) => h('span', { class: `dots ${c}` }, Array.from({ length: m }, (_, i) => h('i', { class: i < n ? 'on' : '' })));
    const side = (s) => h('div', { class: `side ${g.off === s ? 'batting' : ''}`, style: `--c:${t[s].club.colors[0]}` }, h('div', { class: 'club' }, h('strong', {}, t[s].club.name), h('span', {}, g.off === s ? 'At bat' : 'In the field')), h('div', { class: 'bells', title: 'Brass bells left this half' }, [0, 1].map((i) => h('i', { class: i < g.bells[s] ? 'on' : '' }))), h('div', { class: 'runs' }, g.score[s]));
    const inn = Array.from({ length: g.options.innings }, (_, i) => i);
    this.top.replaceChildren(side(0), h('div', { class: 'mid' }, h('table', { class: 'line' }, [0, 1].map((s) => h('tr', {}, inn.map((i) => h('td', { class: g.inning === i + 1 && g.half === s ? 'now' : '' }, g.line[s][i] ?? '·'))))), h('div', { class: 'sit' }, h('div', { class: 'inn' }, `${g.half ? '▼' : '▲'} ${g.inning}`), h('div', { class: 'cnt' }, h('span', {}, 'Balls', dots(g.balls, 2, 'b')), h('span', {}, 'Strikes', dots(g.strikes, 2, 's')), h('span', {}, 'Outs', dots(Math.min(3, g.outs), 3, 'o'))), h('div', { class: 'pa', title: 'A half ends after seven plate appearances' }, h('small', {}, 'PA'), `${g.pa}/7`))), side(1));
  }
  beat(n) { this.beatBox.hidden = !n; if (n) this.beatBox.replaceChildren(h('span', {}, 'Beat'), ...[1, 2, 3, 4].map((i) => h('i', { class: i === n ? 'on' : i < n ? 'past' : '' }, i))); }
  log(text, cls = '') { const e = h('p', { class: cls }, text); this.logBox.append(e); while (this.logBox.children.length > 7) this.logBox.firstChild.remove(); }
  callout(text, cls = '', dur = 1, sub = '') { clearTimeout(this._c); this.call.className = 'callout'; void this.call.offsetWidth; this.call.replaceChildren(h('div', { class: 'big' }, text), sub ? h('div', { class: 'sub' }, sub) : ''); this.call.className = `callout on ${cls}`; this._c = setTimeout(() => { this.call.classList.remove('on'); }, dur * 1000 / Math.max(1, this.speed?.() || 1)); }
  letterbox(on) { this.root.classList.toggle('cine', on); if (!on) this.vsBox.hidden = true; }
  portrait(p, pose = 'fielding') { return h('div', { class: 'port' }, h('img', { src: spriteUrl(p.sprite, pose), alt: '' })); }
  pcard(box, p, role, pose, g) {
    box.hidden = false; const c = CLUB_BY_KEY[p.club]; box.style.setProperty('--c', c.colors[0]); const skillText = SKILLS[p.skill] || c.special[p.skill] || '';
    box.replaceChildren(this.portrait(p, pose), h('div', { class: 'inf' }, h('small', {}, role), h('strong', {}, p.name), statRow(p), p.skill && !g?.options.basic ? h('div', { class: 'tags' }, h('span', { title: skillText }, p.skill), p.gear.map((x) => h('span', { class: 'gear', title: GEAR[x].text }, x))) : ''));
  }
  card(batter, g) { this.pcard(this.left, batter, `Batting ${batter.slot + 1} of 10`, 'batting', g); this.pcard(this.right, g.fielder('P'), 'On the mound', 'fielding', g); }
  cards(b, p, g) { this.pcard(this.left, b, `Batting ${b.slot + 1} of 10`, 'batting', g); this.pcard(this.right, p, 'On the mound', 'fielding', g); }
  vs(a, b, g) { const f = (p, cls) => h('div', { class: `f ${cls}`, style: paint(CLUB_BY_KEY[p.club].colors[0]) }, h('strong', {}, p.name), h('span', {}, `Fight ${p.F}, Hide ${p.H}`)); this.vsBox.hidden = false; this.vsBox.replaceChildren(f(a, 'l'), h('em', {}, 'v'), f(b, 'r')); void g; }

  // ---- dice readouts -------------------------------------------------------------
  rollStart(q) { this.rollBox.hidden = false; this.rollBox.className = 'roll rolling'; this.rollBox.replaceChildren(h('div', { class: 'lab' }, q.label || ''), h('div', { class: 'eq' }, q.dice.map(() => h('span', { class: 'die blank' }, '?')), q.tn ? h('span', { class: 'tn' }, `needs ${q.tn}`) : '')); }
  rollEnd(q) {
    const ok = q.ok; this.rollBox.className = `roll ${q.tn || q.kind === 'contact' || q.kind === 'fight' || q.kind === 'save' ? (ok ? 'ok' : 'no') : ''}`;
    const nat = q.dice.reduce((a, b) => a + b, 0);
    this.rollBox.replaceChildren(h('div', { class: 'lab' }, q.label || ''), h('div', { class: 'eq' }, q.dice.map((d, i) => die(d, q.reroll === i ? 're' : '')), (q.mods || []).map((m) => h('span', { class: 'mod' }, h('b', {}, sgn(m.v)), m.n)), q.total != null && q.kind !== 'injury' && (q.dice.length > 1 || q.mods?.length) ? h('span', { class: 'tot' }, `${q.total}${q.unit || ''}`) : '', q.tn ? h('span', { class: 'tn' }, `needs ${q.tn}`) : ''),
      h('div', { class: 'res' }, q.flight || q.result || (q.tn ? (ok ? 'Success' : q.total === q.tn - 1 ? 'Missed by one' : 'Failed') : q.kind === 'distance' ? `${q.total} inches` : nat)));
  }
  sprintStart(title, list) { this.rollBox.hidden = false; this.rollBox.className = 'roll sprint rolling'; this.rollBox.replaceChildren(h('div', { class: 'lab' }, title), ...list.map((o) => h('div', { class: 'eq' }, h('span', { class: 'nm' }, o.player.name), h('span', { class: 'die blank' }, '?'), h('span', { class: 'tn' }, `needs ${o.th} or less`)))); }
  sprintEnd(title, list) { this.rollBox.hidden = false; this.rollBox.className = 'roll sprint'; this.rollBox.replaceChildren(h('div', { class: 'lab' }, title), ...list.map((o) => h('div', { class: `eq ${o.ok ? 'ok' : 'no'}` }, h('span', { class: 'nm' }, o.player.name), o.die ? die(o.die) : h('span', { class: 'mod' }, o.free), h('span', { class: 'tn' }, o.die ? `needs ${o.th} or less` : ''), h('span', { class: 'r' }, o.ok ? (title.startsWith('Flash') ? 'Flash!' : 'Fast') : 'Steady')))); }
  skip(fn) { this.skipBtn?.remove(); this.skipBtn = null; if (fn) this.root.append(this.skipBtn = h('button', { class: 'skip', onclick: () => { this.skip(); fn(); } }, 'Skip intro')); }
  rollHide() { this.rollBox.hidden = true; }
  rule(name, text, club) { clearTimeout(this._r); this.ruleBox.hidden = false; this.ruleBox.style.cssText = paint(club.colors[0]); this.ruleBox.replaceChildren(h('strong', {}, name), h('span', {}, text)); this.ruleBox.classList.remove('in'); void this.ruleBox.offsetWidth; this.ruleBox.classList.add('in'); this._r = setTimeout(() => { this.ruleBox.hidden = true; }, 2200); }
  pitchCard(n, cls = '') { return h('div', { class: `pc p${n} ${cls}` }, h('b', {}, n), h('span', {}, PITCH[n])); }
  reveal(pitch, guess, right) { this.reveals.hidden = false; this.reveals.className = 'reveal'; const c = (t, n) => h('div', { class: 'flip' }, h('small', {}, t), h('div', { class: 'in' }, h('div', { class: 'back' }, 'G'), this.pitchCard(n, 'front'))); this.reveals.replaceChildren(c('Pitch', pitch), c('Guess', guess), h('div', { class: `verdict ${right ? 'ok' : 'no'}` }, right ? 'Read it, +2' : 'Fooled, −1')); void this.reveals.offsetWidth; this.reveals.classList.add('go'); }
  revealHide() { this.reveals.hidden = true; }

  // ---- prompt panel -----------------------------------------------------------------
  panel({ who, title, text, body, color }) { this.panelBox.hidden = false; this.panelBox.style.setProperty('--c', color || '#9b3028'); this.panelBox.replaceChildren(h('header', {}, who ? h('span', { class: 'who' }, who) : '', h('h2', {}, title)), text ? h('p', { class: 'txt' }, text) : '', body || ''); this.panelBox.classList.remove('in'); void this.panelBox.offsetWidth; this.panelBox.classList.add('in'); this.onPanel?.(this.panelBox.offsetHeight); }
  panelHide() { this.onPanel?.(0); this.panelBox.hidden = true; this.panelBox.replaceChildren(); }
  matchEnd() {}
}
