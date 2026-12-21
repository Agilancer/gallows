import { Stage } from './render/stage.js';
import { spriteUrl, loadManifest } from './render/minis.js';
import { Director } from './director.js';
import { Hud, h } from './ui/hud.js';
import { HumanCoach } from './ui/coach.js';
import { Tutor, LESSONS } from './ui/tutorial.js';
import { titleScreen, lessonsScreen, clubSelect, loadingScreen, versusSplash, icon, lessonsDone } from './ui/screens.js';
import { CpuCoach } from './engine/ai.js';
import { AbortGame, Game } from './engine/game.js';
import { CLUB_BY_KEY, GEAR, SKILLS } from './data/teams.js';
import { audio } from './audio.js';
import { store } from './store.js';

const $ = (s) => document.querySelector(s), screen = $('#screen'), P = new URLSearchParams(location.search);
const set = { skills: store.gdSkills ?? 'auto', speed: +(store.gdSpeed || 1), parks: store.gdParks ?? '3d' };

class App {
  constructor() {
    this.hud = new Hud($('#hud')); this.stage = new Stage($('#stage')); this.stage.parkMode = () => P.get('parks') || set.parks; this.dir = new Director(this.stage, this.hud); this.hud.speed = () => this.stage.speed; this.tutor = new Tutor(this);
    this.hud.onPanel = (el) => this.stage.makeRoom(el);
    this.pick = { mode: 'cpu', v: 'bellford-lances', vl: 'A', h: 'mudbank-union', hl: 'A', me: 0, steals: false, shootout: true };
    this.hud.matchEnd = (w, g) => this.matchEnd(w, g); this.setSpeed(set.speed); this.bind();
    // iPhone only lets sound start from a finished tap, and stops it again after a call or an app switch, so every input may wake it
    for (const e of ['pointerdown', 'touchend', 'click', 'keydown']) addEventListener(e, () => audio.init(), { capture: true, passive: true });
  }
  async boot() {
    this.fields = await (await fetch('assets/stadiums/fields.json')).json(); await loadManifest(); await document.fonts.load('54px Anton', '−0°"');
    if (P.has('lesson')) return this.lesson(+P.get('lesson') - 1);
    if (P.has('mode')) { Object.assign(this.pick, { mode: P.get('mode'), v: P.get('v') || this.pick.v, h: P.get('h') || this.pick.h, vl: P.get('vl') || 'A', hl: P.get('hl') || 'A' }); if (P.has('speed')) this.setSpeed(+P.get('speed')); return this.start(); }
    this.menu(true);
  }
  setSpeed(v) { this.stage.speed = v; set.speed = v; store.gdSpeed = v; this.tools(); }
  tools() {
    const b = (t, label, fn, on) => h('button', { class: on ? 'on' : '', title: label, 'aria-label': label, onclick: fn }, t);
    this.hud.tools.replaceChildren(h('div', { class: 'grp', role: 'group', 'aria-label': 'Game speed' }, [1, 2, 4].map((n) => b(`${n}×`, `Speed ${n}`, () => this.setSpeed(n), this.stage.speed === n))), b('Rules', 'Quick rules', () => this.rules()), b('Menu', 'Pause menu', () => this.pause()));
  }
  bind() {
    const c = $('#stage'), o = this.stage.orbit; let drag = null;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => { if (e.button === 2 || e.button === 1) { drag = [e.clientX, e.clientY, o.yaw, o.pitch]; c.setPointerCapture(e.pointerId); } });
    c.addEventListener('pointermove', (e) => { if (drag) { o.yaw = Math.max(-0.7, Math.min(0.7, drag[2] - (e.clientX - drag[0]) * 0.004)); o.pitch = Math.max(-0.5, Math.min(0.5, drag[3] - (e.clientY - drag[1]) * 0.003)); } });
    c.addEventListener('pointerup', () => { drag = null; });
    c.addEventListener('wheel', (e) => { e.preventDefault(); o.zoom = Math.max(0.5, Math.min(1.4, o.zoom * (1 + Math.sign(e.deltaY) * 0.06))); }, { passive: false });
    c.addEventListener('dblclick', () => Object.assign(o, { yaw: 0, pitch: 0, zoom: 1 }));
    addEventListener('popstate', () => { if (document.querySelector('.modal')) this.closeModal(); else if (this.game) { history.pushState({ gd: 1 }, ''); this.pause(); } else if (screen.querySelector('[data-back]')) this.menu(); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (document.querySelector('.modal')) this.closeModal(); else if (this.game) this.pause(); else screen.querySelector('[data-back]')?.click(); } if (e.key === ' ' && !/BUTTON|INPUT/.test(document.activeElement?.tagName || '')) { e.preventDefault(); this.fast = true; this.stage.speed = 6; } });
    addEventListener('keyup', (e) => { if (e.key === ' ' && this.fast) { this.fast = false; this.stage.speed = set.speed; } });
  }
  show(...kids) { screen.hidden = false; screen.replaceChildren(...kids); screen.scrollTop = 0; }
  closeModal() { document.querySelector('.modal')?.remove(); this.stage.paused = false; this.refocus?.focus?.(); }
  modal(title, body, cls = '') { this.closeModal(); this.refocus = document.activeElement; this.stage.paused = !!this.game; const x = h('button', { class: 'x', 'aria-label': 'Close', onclick: () => { audio.click(); this.closeModal(); } }, icon('close'), h('span', {}, 'Close')); document.body.append(h('div', { class: `modal ${cls}`, onclick: (e) => { if (e.target.classList.contains('modal')) this.closeModal(); } }, h('section', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('header', {}, h('h2', {}, title), x), h('div', { class: 'mb-body' }, body)))); x.focus(); }
  /** A sub-screen adds a history step, so a phone's back gesture returns to the title instead of leaving the game. */
  enter(el) { if (!history.state?.gd) history.pushState({ gd: 1 }, ''); document.body.className = 'menu'; this.show(el); }
  back() { if (history.state?.gd) history.back(); else this.menu(); }

  // ---- menus -----------------------------------------------------------------
  quit() { if (this.game) this.game.aborted = true; this.game = null; this.tutor.cancel?.(); this.stage.makeRoom(); this.closeModal(); this.human?.forEach((c) => c.cleanup()); this.dir.tutor = null; this.tutor.box.hidden = true; this.dir.reset(); this.dir.g = null; this.hud.show(false); document.querySelector('.endcard')?.remove(); }
  menu(attract = false) { this.quit(); document.body.className = 'menu title'; this.show(titleScreen(this, attract)); }
  lessons() { this.enter(lessonsScreen(this)); }
  async lesson(i) {
    await this.load(LESSONS[i].name); document.body.className = 'play'; this.human = null;
    const run = this.tutor.run(i); this.tutorReady = () => { screen.hidden = true; document.body.className = 'play'; };
    try { await run; } catch (e) { if (e instanceof AbortGame || e.message === 'tutorial closed') return; throw e; }
    if (!this.game) return; const d = lessonsDone(); d[i] = 1; store.gdLessons = JSON.stringify(d);
    if (LESSONS[i + 1]) { this.quit(); this.lesson(i + 1); } else this.menu();
  }
  async load(t) { document.body.className = 'menu'; this.show(loadingScreen(t)); await new Promise((r) => setTimeout(r, 60)); }
  setup(mode) { this.pick.mode = mode; this.enter(clubSelect(this, mode)); }
  async start() {
    const p = this.pick; document.body.className = 'menu'; this.show(versusSplash(CLUB_BY_KEY[p.v], CLUB_BY_KEY[p.h])); const shown = new Promise((r) => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : 1900)); await new Promise((r) => setTimeout(r, 60));
    const opt = { two: p.mode === 'pvp', autoSkills: () => set.skills === 'auto' }, hu = () => { const c = new HumanCoach(this.dir, this.hud, opt); this.human.push(c); return c; }; this.human = [];
    const coaches = p.mode === 'pvp' ? [hu(), hu()] : p.mode === 'watch' ? [new CpuCoach(), new CpuCoach()] : p.me === 0 ? [hu(), new CpuCoach()] : [new CpuCoach(), hu()];
    const g = this.game = new Game({ visitor: { club: p.v, lineup: p.vl }, home: { club: p.h, lineup: p.hl }, coaches, io: this.dir, options: { steals: p.steals, shootout: p.shootout } });
    await this.dir.setup(g, this.fields[p.h]); await shown; if (g.aborted) return; screen.hidden = true; document.body.className = 'play'; this.hud.show(true); this.tools();
    try { await g.play(); } catch (e) { if (!(e instanceof AbortGame)) throw e; }
  }
  matchEnd(w, g) {
    const t = g.teams, tie = w < 0; document.querySelector('.endcard')?.remove();
    document.body.append(h('div', { class: 'endcard', style: `--c:${tie ? '#21655c' : t[w].club.colors[0]}` }, h('small', {}, g.shootTotals ? `Shootout ${g.shootTotals[0]} to ${g.shootTotals[1]}` : 'Final'), h('h2', {}, tie ? 'A draw. Nobody is happy.' : `${t[w].club.name} win`), h('table', {}, h('tr', {}, h('th', {}, ''), g.line[0].map((_, i) => h('th', {}, i + 1)), h('th', {}, 'R'), h('th', {}, 'H'), h('th', { title: 'Casualties caused' }, 'Cas')), [0, 1].map((s) => h('tr', {}, h('th', {}, t[s].club.name), g.line[s].map((n) => h('td', {}, n)), h('td', { class: 'r' }, g.score[s]), h('td', {}, g.hits[s]), h('td', {}, g.casualties[s])))), h('p', { class: 'q' }, `“${(tie ? t[1] : t[w]).club.quote}”`), h('div', { class: 'row' }, h('button', { class: 'ghost', onclick: () => this.menu() }, 'Main menu'), h('button', { class: 'go', onclick: () => { this.quit(); this.start(); } }, 'Rematch'))));
  }
  pause() {
    const b = (t, fn, cls = '') => h('button', { class: `pbtn ${cls}`, onclick: () => { audio.click(); fn(); } }, t);
    this.modal('Paused', h('div', { class: 'pm' }, h('div', { class: 'pbtns' }, b('Resume', () => this.closeModal(), 'go'), b('Quick rules', () => this.rules()), b('Quit to menu', () => this.menu(), 'quit')), h('h3', {}, 'Options'), this.optionBody()), 'pause');
  }
  options() { this.modal('Options', this.optionBody(), 'opts'); }
  optionBody() {
    const sl = (k, t) => h('label', {}, t, h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: audio.vol[k], oninput: (e) => audio.setVol(k, +e.target.value) }));
    return h('div', { class: 'optl' }, sl('sfx', 'Bats, dice and fists'), sl('crowd', 'Crowd and organ'), h('label', {}, 'Skills and club rules', h('select', { onchange: (e) => { set.skills = e.target.value; store.gdSkills = set.skills; } }, [['auto', 'Use them for me when they help'], ['ask', 'Ask me every time']].map(([v, t]) => h('option', { value: v, selected: set.skills === v }, t)))),
      h('label', {}, 'Ballparks, from the next match', h('select', { onchange: (e) => { set.parks = e.target.value; store.gdParks = set.parks; } }, [['3d', '3D models'], ['painted', 'Painted boards, lighter on old phones']].map(([v, t]) => h('option', { value: v, selected: set.parks === v }, t)))), h('p', { class: 'note' }, matchMedia('(hover: none)').matches ? 'Tap a choice, a fielder or a spot on the field. Turn your phone sideways for a wider view of the park.' : 'Hold Space to fast forward. Right-drag to turn the table, scroll to zoom, double-click to reset the view.'));
  }
  rules() {
    const T = (head, rows) => h('table', {}, h('tr', {}, head.map((x) => h('th', {}, x))), rows.map((r) => h('tr', {}, r.map((x) => h('td', {}, x))))), S = (t, ...b) => h('section', {}, h('h3', {}, t), ...b);
    this.modal('Quick rules', h('div', { class: 'ref' }, S('Pitch', T(['Pitch', 'Effect'], [['1 Smoke', '+2" carry, except Tap'], ['2 Crook', 'A wrong guess pushes the ray 5° away from center'], ['3 Sinker', '−2" carry, except Tap']]), h('p', {}, 'The pitcher cannot repeat the last pitch to the same batter.')),
      S('Contact, 2D6', T(['Bonus', 'Value'], [['Bat against Arm', '+1, 0 or −1'], ['Read', '+2 right, −1 wrong'], ['Swing', 'Tap +1, Drive 0, Loft −1']]), h('p', {}, 'Natural 2-4 ball. Total 5 or less strike, 6 foul, 7+ hit. Two balls walk. Two strikes are out, and a foul counts as a strike even on the last one.')),
      S('Drift', T(['1', '2', '3', '4', '5', '6'], [['−15°', '−10°', '−5°', '+5°', '+10°', '+15°']]), h('p', {}, 'Past 45° either way is a foul strike.')),
      S('Distance', T(['Hit', 'Inches'], [['Tap 7+', '4 + D6, ground'], ['Others 7-8', '7 + Power + D6, ground'], ['Drive 9-10', '15 + Power + D6, line'], ['Drive 11+', '17 + Power + 2D6, fly'], ['Loft 9+', '18 + Power + 2D6, fly']])),
      S('Catch', T(['Ball', 'Reach', 'Check'], [['Line', '2"', 'G11'], ['Fly to 30"', 'Speed + 1"', 'G10'], ['Fly past 30"', 'Speed + 1" at wall', 'G12 or homer']])),
      S('Each beat', h('ol', {}, ['Commit, beats 1 and 3. Lead runner first.', 'Fight, beats 1 and 3. One bell, one brawl per play.', 'Flash, beats 2 and 4. Fast starters roll again.', 'Field. One ball action and one support move.', 'Claim forces, then run. Tags need G10.'].map((x) => h('li', {}, x)))),
      S('Fielding', T(['Action', 'Rule'], [['Fetch', 'Move Speed + 2", scoop G10 within 1"'], ['Carry', 'Move the holder Speed + 2"'], ['Throw to 4"', 'Automatic'], ['Throw to 14"', 'A10'], ['Throw to 24"', 'A12'], ['Throw to 32"', 'A14']])),
      S('Brawl, 2D6 + Fight − rival', T(['Total', 'Result'], [['5 or less', 'Initiator falls'], ['6-8', 'Nobody falls'], ['9+', 'Rival falls']]), h('p', {}, 'Armor breaks at 7 + Hide. Injury: 1-2 winded, 3-4 out for the half, 5 broken, 6 roll again and 6 is dead.')),
      S('Skills', h('dl', {}, Object.entries({ ...SKILLS }).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))), S('Kit', h('dl', {}, Object.entries(GEAR).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v.text)])))));
  }
}
const app = new App(); window.gd = app; app.boot();
