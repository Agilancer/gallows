import { Stage } from './render/stage.js';
import { spriteUrl, loadManifest } from './render/minis.js';
import { Director } from './director.js';
import { Hud, h, statRow, paint } from './ui/hud.js';
import { HumanCoach } from './ui/coach.js';
import { Tutor, LESSONS } from './ui/tutorial.js';
import { CpuCoach } from './engine/ai.js';
import { AbortGame, Game } from './engine/game.js';
import { CLUBS, CLUB_BY_KEY, GEAR, SKILLS, buildTeam } from './data/teams.js';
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
    this.menu();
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
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.game) { document.querySelector('.modal') ? this.closeModal() : this.pause(); } if (e.key === ' ' && !/BUTTON|INPUT/.test(document.activeElement?.tagName || '')) { e.preventDefault(); this.fast = true; this.stage.speed = 6; } });
    addEventListener('keyup', (e) => { if (e.key === ' ' && this.fast) { this.fast = false; this.stage.speed = set.speed; } });
  }
  show(...kids) { screen.hidden = false; screen.replaceChildren(...kids); screen.scrollTop = 0; }
  closeModal() { document.querySelector('.modal')?.remove(); this.stage.paused = false; this.back?.focus?.(); }
  modal(title, body) { this.closeModal(); this.back = document.activeElement; this.stage.paused = !!this.game; const x = h('button', { class: 'ghost', onclick: () => this.closeModal() }, 'Close'); document.body.append(h('div', { class: 'modal', onclick: (e) => { if (e.target.classList.contains('modal')) this.closeModal(); } }, h('section', { role: 'dialog', 'aria-label': title }, h('header', {}, h('h2', {}, title), x), body))); x.focus(); }

  // ---- menus -----------------------------------------------------------------
  quit() { if (this.game) this.game.aborted = true; this.game = null; this.tutor.cancel?.(); this.stage.makeRoom(); this.closeModal(); this.human?.forEach((c) => c.cleanup()); this.dir.tutor = null; this.tutor.box.hidden = true; this.dir.reset(); this.dir.g = null; this.hud.show(false); document.querySelector('.endcard')?.remove(); }
  menu() {
    this.quit(); document.body.className = 'title';
    const item = (t, s, fn, cls = '') => h('button', { class: `mi ${cls}`, onclick: fn }, h('b', {}, t), h('span', {}, s));
    this.show(h('div', { class: 'titlepage' }, h('div', { class: 'art' }), h('div', { class: 'plate' }, h('p', { class: 'kick' }, 'The Grand Municipal League'), h('h1', {}, 'Gallows Diamond'), h('p', { class: 'tag' }, 'Fantasy baseball, ten fielders, one very bad idea'),
      h('nav', {}, item('Learn to play', 'Eight lessons, for the screen or a real table', () => this.lessons(), 'first'), item('Player v CPU', 'You against the house', () => this.setup('cpu')), item('Player v Player', 'Two coaches, one screen', () => this.setup('pvp')), item('CPU v CPU', 'Pour a drink and watch', () => this.setup('watch'))),
      h('div', { class: 'foot' }, h('button', { class: 'ghost', onclick: () => this.rules() }, 'Quick rules'), h('button', { class: 'ghost', onclick: () => this.options() }, 'Options')), h('p', { class: 'quote' }, '“The umpire has called for a new ball. The old one has asked for a priest.”'))));
  }
  lessons() { document.body.className = 'sheet'; let done = {}; try { done = JSON.parse(store.gdLessons || '{}'); } catch { /* fresh start */ } this.show(h('div', { class: 'page' }, this.head('Learn to play', 'Each lesson uses real dice rolls on the real board. The notes marked "At the table" tell you how to do the same thing with miniatures.'), h('ol', { class: 'lessons' }, LESSONS.map((l, i) => h('li', {}, h('button', { onclick: () => this.lesson(i) }, h('i', {}, i + 1), h('b', {}, l.name), h('span', {}, done[i] ? 'Done' : `Rulebook ${l.page}`))))))); }
  head(t, s) { return h('header', { class: 'ph' }, h('button', { class: 'ghost', onclick: () => this.menu() }, 'Back'), h('div', {}, h('h1', {}, t), h('p', {}, s))); }
  async lesson(i) {
    await this.load(LESSONS[i].name); document.body.className = 'play'; this.human = null;
    const run = this.tutor.run(i); this.tutorReady = () => { screen.hidden = true; document.body.className = 'play'; };
    try { await run; } catch (e) { if (e instanceof AbortGame || e.message === 'tutorial closed') return; throw e; }
    if (!this.game) return; let d = {}; try { d = JSON.parse(store.gdLessons || '{}'); } catch { /* ignore */ } d[i] = 1; store.gdLessons = JSON.stringify(d);
    if (LESSONS[i + 1]) { this.quit(); this.lesson(i + 1); } else this.menu();
  }
  async load(t) { document.body.className = 'sheet'; this.show(h('div', { class: 'loading' }, h('div', { class: 'ball' }), h('h2', {}, t), h('p', {}, 'Setting out the miniatures'))); await new Promise((r) => setTimeout(r, 60)); }
  setup(mode) {
    this.pick.mode = mode; document.body.className = 'sheet'; const p = this.pick;
    const draw = () => {
      const col = (k, l, role) => { const c = CLUB_BY_KEY[p[k]], t = buildTeam(c.key, p[l]), u = c.lineups[p[l]]; return h('section', { class: 'team', style: paint(c.colors[0]) },
        h('div', { class: 'banner' }, h('div', { class: 'crew' }, ['E', 'B', 'X'].map((q, i) => h('img', { src: spriteUrl(`${c.key}/${q}`, ['fielding', 'batting', 'running'][i]), alt: '' }))), h('div', {}, h('small', {}, role), h('h2', {}, c.name), h('p', {}, c.race))),
        h('div', { class: 'clubs', role: 'group', 'aria-label': `${role} club` }, CLUBS.map((q) => h('button', { class: q.key === c.key ? 'on' : '', style: `--c:${q.colors[0]}`, title: q.name, 'aria-label': q.name, 'aria-pressed': q.key === c.key, onclick: () => { p[k] = q.key; audio.click(); draw(); } }, h('img', { src: spriteUrl(`${q.key}/H`, 'fielding'), alt: '', loading: 'lazy' })))),
        h('p', { class: 'rl' }, h('b', {}, c.rule.name), ` ${c.rule.text}`),
        h('div', { class: 'lu' }, ['A', 'B', 'C'].map((q) => h('button', { class: p[l] === q ? 'on' : '', 'aria-pressed': p[l] === q, onclick: () => { p[l] = q; draw(); } }, `${q}. ${c.lineups[q].name}`))), h('p', { class: 'note' }, u.note),
        h('details', {}, h('summary', {}, 'Roster and batting order'), h('ol', { class: 'ros' }, t.order.map((x) => h('li', {}, h('b', {}, x.name), h('i', {}, x.post), statRow(x), h('span', { title: SKILLS[x.skill] || c.special[x.skill] }, [x.skill, ...x.gear].join(', ')))))),
        h('p', { class: 'q' }, `“${c.quote}”`)); };
      const hc = CLUB_BY_KEY[p.h], tog = (k, t) => h('label', {}, h('input', { type: 'checkbox', checked: p[k], onchange: (e) => { p[k] = e.target.checked; } }), t);
      const scroll = screen.scrollTop; this.show(h('div', { class: 'page wide' }, this.head({ cpu: 'Player v CPU', pvp: 'Player v Player', watch: 'CPU v CPU' }[mode], mode === 'pvp' ? 'Share one screen. The pitcher gets a private moment to choose, then you take turns.' : mode === 'cpu' ? 'Choose both clubs, then choose which one you coach.' : 'Pick a matchup and enjoy the show.'),
        h('div', { class: 'match' }, col('v', 'vl', `Visitor, bats first${mode === 'cpu' && p.me === 0 ? '. Your club' : ''}`), h('div', { class: 'park' }, h('img', { src: `assets/stadiums/${hc.key}.webp`, alt: `${hc.park}, home of ${hc.name}` }), h('h3', {}, hc.park), h('p', {}, `Home of ${hc.name}`),
          mode === 'cpu' ? h('div', { class: 'me', role: 'group', 'aria-label': 'Your club' }, h('span', {}, 'You coach'), [0, 1].map((s) => h('button', { class: p.me === s ? 'on' : '', 'aria-pressed': p.me === s, onclick: () => { p.me = s; draw(); } }, s ? 'Home' : 'Visitor'))) : '',
          h('div', { class: 'tog' }, tog('steals', 'Allow steals'), tog('shootout', 'Shootout if tied')), h('button', { class: 'go big', onclick: () => this.start() }, 'Play ball')), col('h', 'hl', `Home${mode === 'cpu' && p.me === 1 ? '. Your club' : ''}`))));
      screen.scrollTop = scroll;
    }; draw();
  }
  async start() {
    const p = this.pick; await this.load(`${CLUB_BY_KEY[p.v].name} at ${CLUB_BY_KEY[p.h].name}`);
    const opt = { two: p.mode === 'pvp', autoSkills: () => set.skills === 'auto' }, hu = () => { const c = new HumanCoach(this.dir, this.hud, opt); this.human.push(c); return c; }; this.human = [];
    const coaches = p.mode === 'pvp' ? [hu(), hu()] : p.mode === 'watch' ? [new CpuCoach(), new CpuCoach()] : p.me === 0 ? [hu(), new CpuCoach()] : [new CpuCoach(), hu()];
    const g = this.game = new Game({ visitor: { club: p.v, lineup: p.vl }, home: { club: p.h, lineup: p.hl }, coaches, io: this.dir, options: { steals: p.steals, shootout: p.shootout } });
    await this.dir.setup(g, this.fields[p.h]); if (g.aborted) return; screen.hidden = true; document.body.className = 'play'; this.hud.show(true); this.tools();
    try { await g.play(); } catch (e) { if (!(e instanceof AbortGame)) throw e; }
  }
  matchEnd(w, g) {
    const t = g.teams, tie = w < 0; document.querySelector('.endcard')?.remove();
    document.body.append(h('div', { class: 'endcard', style: `--c:${tie ? '#21655c' : t[w].club.colors[0]}` }, h('small', {}, g.shootTotals ? `Shootout ${g.shootTotals[0]} to ${g.shootTotals[1]}` : 'Final'), h('h2', {}, tie ? 'A draw. Nobody is happy.' : `${t[w].club.name} win`), h('table', {}, h('tr', {}, h('th', {}, ''), g.line[0].map((_, i) => h('th', {}, i + 1)), h('th', {}, 'R'), h('th', {}, 'H'), h('th', { title: 'Casualties caused' }, 'Cas')), [0, 1].map((s) => h('tr', {}, h('th', {}, t[s].club.name), g.line[s].map((n) => h('td', {}, n)), h('td', { class: 'r' }, g.score[s]), h('td', {}, g.hits[s]), h('td', {}, g.casualties[s])))), h('p', { class: 'q' }, `“${(tie ? t[1] : t[w]).club.quote}”`), h('div', { class: 'row' }, h('button', { class: 'ghost', onclick: () => this.menu() }, 'Main menu'), h('button', { class: 'go', onclick: () => { this.quit(); this.start(); } }, 'Rematch'))));
  }
  pause() { this.modal('Paused', h('div', { class: 'pm' }, this.optionBody(), h('div', { class: 'row' }, h('button', { class: 'ghost', onclick: () => this.menu() }, 'Quit to menu'), h('button', { class: 'go', onclick: () => this.closeModal() }, 'Back to the game')))); }
  options() { this.modal('Options', this.optionBody()); }
  optionBody() {
    const sl = (k, t) => h('label', {}, t, h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: audio.vol[k], oninput: (e) => audio.setVol(k, +e.target.value) }));
    return h('div', { class: 'optl' }, sl('sfx', 'Bats, dice and fists'), sl('crowd', 'Crowd and organ'), h('label', {}, 'Skills and club rules', h('select', { onchange: (e) => { set.skills = e.target.value; store.gdSkills = set.skills; } }, [['auto', 'Use them for me when they help'], ['ask', 'Ask me every time']].map(([v, t]) => h('option', { value: v, selected: set.skills === v }, t)))),
      h('label', {}, 'Ballparks, from the next match', h('select', { onchange: (e) => { set.parks = e.target.value; store.gdParks = set.parks; } }, [['3d', '3D models'], ['painted', 'Painted boards, lighter on old phones']].map(([v, t]) => h('option', { value: v, selected: set.parks === v }, t)))), h('p', { class: 'note' }, 'Hold Space to fast forward. Right-drag to turn the table, scroll to zoom, double-click to reset the view.'));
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
