// Menu screens: title, club select, lessons, loading and the versus splash.
import { h, statRow, paint } from './hud.js';
import { LESSONS } from './tutorial.js';
import { CLUBS, CLUB_BY_KEY, SKILLS, buildTeam } from '../data/teams.js';
import { audio } from '../audio.js';
import { store } from '../store.js';

const ART = (k) => `assets/clubs/${k}.webp`, TILE = (k) => `assets/clubs/${k}-tile.webp`;
const nick = (c) => c.name.split(' ').slice(1).join(' ') || c.name;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = () => matchMedia('(hover: none)').matches;

const SVG = {
  back: '<path d="M15 4 7 12l8 8" />',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/><circle cx="12" cy="12" r="6.5"/>',
  book: '<path d="M4 5.5C6.5 4 9.5 4 12 6c2.5-2 5.5-2 8-.5V19c-2.5-1.5-5.5-1.5-8 .5-2.5-2-5.5-2-8-.5Z"/><path d="M12 6v13.5"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  swap: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
  dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
};
export const icon = (n) => h('i', { class: 'ico', 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${SVG[n]}</svg>` });
const iconBtn = (n, label, fn, cls = '') => h('button', { class: `ib ${cls}`, 'aria-label': label, title: label, onclick: () => { audio.click(); fn(); } }, icon(n), h('span', {}, label));

export function lessonsDone() { try { return JSON.parse(store.gdLessons || '{}'); } catch { return {}; } }

/** Arrow keys move focus through a list or grid of buttons. */
function arrows(box, sel, cols = () => 1) {
  box.addEventListener('keydown', (e) => {
    const all = [...box.querySelectorAll(sel)], i = all.indexOf(document.activeElement); if (i < 0) return;
    const c = cols(), d = { ArrowDown: c, ArrowUp: -c, ArrowRight: c > 1 ? 1 : 0, ArrowLeft: c > 1 ? -1 : 0 }[e.key]; if (!d) return;
    e.preventDefault(); const n = all[(i + d + all.length) % all.length]; n.focus(); audio.click();
  });
}

/** Drifting sparks over the title art. Stops by itself when the canvas leaves the page. */
function embers(cv) {
  if (reduced()) return; const x = cv.getContext('2d'), P = []; let w = 0, hh = 0, last = 0;
  const size = () => { const r = devicePixelRatio > 1 ? 1.5 : 1; w = cv.clientWidth; hh = cv.clientHeight; cv.width = w * r; cv.height = hh * r; x.setTransform(r, 0, 0, r, 0, 0); };
  const spawn = (y) => ({ x: Math.random() * w, y: y ?? hh + 10, r: 0.6 + Math.random() * 2.2, vy: 18 + Math.random() * 46, vx: -8 + Math.random() * 16, ph: Math.random() * 6.3, life: 0, max: 5 + Math.random() * 7 });
  const tick = (t) => {
    if (!cv.isConnected) return; requestAnimationFrame(tick); const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    if (cv.clientWidth !== w || cv.clientHeight !== hh) size(); while (P.length < Math.min(90, w / 14)) P.push(spawn(Math.random() * hh));
    x.clearRect(0, 0, w, hh); x.globalCompositeOperation = 'lighter';
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.life += dt; p.y -= p.vy * dt; p.x += (p.vx + Math.sin(p.life * 1.7 + p.ph) * 14) * dt;
      if (p.life > p.max || p.y < -10) { P[i] = spawn(); continue; }
      const a = Math.min(1, p.life * 2) * (1 - p.life / p.max) * (0.55 + 0.45 * Math.sin(p.life * 9 + p.ph));
      const g = x.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4); g.addColorStop(0, `rgba(255,214,140,${a})`); g.addColorStop(0.35, `rgba(255,128,40,${a * 0.6})`); g.addColorStop(1, 'rgba(255,80,20,0)');
      x.fillStyle = g; x.beginPath(); x.arc(p.x, p.y, p.r * 4, 0, 6.29); x.fill();
    }
  };
  size(); requestAnimationFrame(tick);
}

const QUOTES = ['The umpire has called for a new ball. The old one has asked for a priest.', ...CLUBS.map((c) => c.quote)];

// ---- title ---------------------------------------------------------------------------------------------
export function titleScreen(app, attract) {
  const done = lessonsDone(), fresh = !Object.keys(done).length;
  const item = (t, s, fn, badge, cls = '') => h('button', { class: `mb ${cls}`, onclick: () => { audio.play('glove', { vol: 0.6 }); fn(); } }, h('b', {}, t), h('span', {}, s), badge ? h('em', {}, badge) : '');
  const nav = h('nav', { class: 'mm', 'aria-label': 'Main menu' },
    item('Play vs CPU', 'You against the house', () => app.setup('cpu'), '', 'hero'),
    item('Two players', 'Two coaches, one screen', () => app.setup('pvp')),
    item('CPU vs CPU', 'Pour a drink and watch', () => app.setup('watch')),
    item('Learn to play', 'Eight lessons, on screen or at a real table', () => app.lessons(), fresh ? 'Start here' : ''));
  arrows(nav, '.mb');
  let qi = Math.random() * QUOTES.length | 0; const quote = h('p', { class: 'quote' }, `“${QUOTES[qi]}”`);
  const cv = h('canvas', { class: 'embers', 'aria-hidden': 'true' });
  const press = h('button', { class: 'press' }, touch() ? 'Tap to start' : 'Press any key');
  const fs = document.fullscreenEnabled ? iconBtn('full', 'Full screen', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {})) : '';
  const root = h('div', { class: `ts ${attract ? 'attract' : 'ready'}` },
    h('div', { class: 'ts-art' }), h('div', { class: 'ts-shade' }), cv,
    h('div', { class: 'ts-col' },
      h('h1', { class: 'logo' }, h('img', { src: 'assets/logo.webp', srcset: 'assets/logo-760.webp 760w, assets/logo.webp 1400w', sizes: '(max-width: 760px) 92vw, 44vw', alt: 'Gallows Diamond', draggable: 'false' }), h('i', { class: 'shine' })),
      h('p', { class: 'kick' }, h('span', {}, 'The Grand Municipal League'), h('span', {}, 'Founders’ Season')),
      nav),
    press,
    h('footer', { class: 'ts-foot' }, h('div', { class: 'ibs' }, iconBtn('book', 'Rules', () => app.rules()), iconBtn('gear', 'Options', () => app.options()), fs), quote));
  const go = () => {
    if (!root.classList.contains('attract')) return; root.classList.replace('attract', 'ready'); removeEventListener('keydown', key, true);
    audio.init(); audio.whenReady(1500).then((ok) => { if (ok && root.isConnected) { audio.play('bat', { vol: 0.9 }); audio.play('cheer', { vol: 0.45, delay: 0.15 }); } });
    setTimeout(() => nav.querySelector('.mb')?.focus({ preventScroll: true }), 450);
  };
  const key = (e) => { if (!root.isConnected) return removeEventListener('keydown', key, true); if (['Tab', 'Shift', 'Alt', 'Control', 'Meta'].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); go(); };
  if (attract) { root.addEventListener('click', go); addEventListener('keydown', key, true); }
  const lit = () => root.classList.add('lit'), img = root.querySelector('.logo img'); (img.decode ? img.decode() : Promise.resolve()).then(lit, lit); setTimeout(lit, 2500);
  const rot = setInterval(() => { if (!quote.isConnected) return clearInterval(rot); quote.classList.add('out'); setTimeout(() => { qi = (qi + 1) % QUOTES.length; quote.textContent = `“${QUOTES[qi]}”`; quote.classList.remove('out'); }, 450); }, 9000);
  requestAnimationFrame(() => embers(cv));
  if (!attract) setTimeout(() => nav.querySelector('.mb')?.focus({ preventScroll: true }), 60);
  return root;
}

// ---- shared chrome -------------------------------------------------------------------------------------
export function topBar(app, title, sub, extra = '') {
  return h('header', { class: 'topbar' }, h('button', { class: 'back', 'data-back': '', 'aria-label': 'Back to the main menu', onclick: () => { audio.click(); app.back(); } }, icon('back'), h('span', {}, 'Back')),
    h('div', { class: 'tbt' }, h('h1', {}, title), sub ? h('p', {}, sub) : ''), h('div', { class: 'tr' }, extra, iconBtn('gear', 'Options', () => app.options(), 'sq')));
}

// ---- lessons -------------------------------------------------------------------------------------------
export function lessonsScreen(app) {
  const done = lessonsDone(), n = Object.keys(done).length;
  const list = h('ol', { class: 'lessons' }, LESSONS.map((l, i) => h('li', { style: `--i:${i}` }, h('button', { class: done[i] ? 'done' : '', onclick: () => { audio.play('glove', { vol: 0.6 }); app.lesson(i); } },
    h('i', {}, done[i] ? icon('check') : i + 1), h('b', {}, l.name), h('span', {}, done[i] ? 'Done' : `Rulebook p.${l.page}`)))));
  arrows(list, 'button', () => (matchMedia('(min-width: 900px)').matches ? 2 : 1));
  setTimeout(() => list.querySelector(`li:nth-child(${Math.min(LESSONS.length, n + 1)}) button`)?.focus({ preventScroll: true }), 60);
  return h('div', { class: 'scr lessonsp' }, h('div', { class: 'scr-bg dim' }), topBar(app, 'Learn to play', `${n} of ${LESSONS.length} done`),
    h('div', { class: 'scr-body' }, h('p', { class: 'lede' }, 'Each lesson plays real dice on the real board. Notes marked ', h('b', {}, 'At the table'), ' show how to do the same with miniatures, a tape and a fistful of D6.'), list));
}

// ---- club select ---------------------------------------------------------------------------------------
const MODE = { cpu: ['Play vs CPU', 'Pick both clubs, then choose your side'], pvp: ['Two players', 'Pick both clubs. Pitches are chosen in secret'], watch: ['CPU vs CPU', 'Pick a matchup and enjoy the show'] };

export function clubSelect(app, mode) {
  const p = app.pick, K = ['v', 'h'], LU = ['vl', 'hl'], ROLE = ['Visitor', 'Home'];
  let side = 0;
  const who = (s) => (mode === 'pvp' ? `P${s + 1}` : mode === 'watch' ? 'CPU' : p.me === s ? 'You' : 'CPU');
  const club = (s) => CLUB_BY_KEY[p[K[s]]];

  // the two club cards
  const cards = [0, 1].map((s) => {
    const img = h('img', { class: 'hero', alt: '', draggable: 'false' }), tag = h('em', { class: 'tag' }), name = h('h2', {}), race = h('p', { class: 'race' }), lu = h('p', { class: 'lu' });
    const el = h('button', { class: `card s${s}`, 'aria-label': '', onclick: () => { if (side !== s) { audio.click(); setSide(s); } } },
      h('div', { class: 'card-bg' }), h('div', { class: 'card-top' }, h('small', {}, s ? 'Home' : 'Visitor', s ? '' : h('span', {}, ' · bats first')), tag), img, h('div', { class: 'plate' }, name, race, lu));
    return { el, img, tag, name, race, lu, key: null };
  });
  const paintCard = (s) => {
    const c = club(s), k = cards[s], u = c.lineups[p[LU[s]]];
    k.el.setAttribute('style', paint(c.colors[0]) + `;--c2:${c.colors[1]};--c3:${c.colors[3] || c.colors[2]}`);
    k.tag.textContent = who(s); k.tag.className = `tag ${who(s) === 'CPU' ? 'cpu' : 'you'}`;
    k.name.textContent = c.name; k.race.textContent = c.race; k.lu.textContent = `Lineup ${p[LU[s]]} · ${u.name}`;
    k.el.setAttribute('aria-label', `${ROLE[s]}: ${c.name}, ${who(s)}. ${side === s ? 'Choosing now' : 'Choose this side'}`);
    if (k.key !== c.key) { k.key = c.key; k.img.src = ART(c.key); k.img.classList.remove('in'); void k.img.offsetWidth; k.img.classList.add('in'); }
  };

  // VS badge and side swap
  const swap = mode === 'cpu' ? h('button', { class: 'swap', 'aria-label': 'Coach the other side', title: 'Coach the other side', onclick: () => { audio.click(); p.me = 1 - p.me; paintCard(0); paintCard(1); } }, icon('swap'), h('span', {}, 'Switch')) : '';
  const vs = h('div', { class: 'vsb' }, h('b', {}, 'VS'), swap);

  // tabs, grid, detail
  const tabs = [0, 1].map((s) => h('button', { role: 'tab', class: `t${s}`, onclick: () => { audio.click(); setSide(s); } }, h('small', {}, ROLE[s]), h('span', {})));
  const rnd = h('button', { class: 'rnd', title: 'Random club', 'aria-label': 'Random club', onclick: () => { audio.play('dice', { vol: 0.6 }); pickClub(CLUBS[Math.random() * CLUBS.length | 0].key); } }, icon('dice'));
  const tiles = CLUBS.map((c) => h('button', { class: 'tile', style: paint(c.colors[0]) + `;--c2:${c.colors[1]}`, 'data-k': c.key, 'aria-label': c.name, title: c.name, onclick: () => pickClub(c.key) },
    h('img', { src: TILE(c.key), alt: '', loading: 'lazy', draggable: 'false' }), h('span', {}, nick(c)), h('i', { class: 'm0' }, 'V'), h('i', { class: 'm1' }, 'H')));
  const grid = h('div', { class: 'grid', role: 'group', 'aria-label': 'Clubs' }, tiles);
  arrows(grid, '.tile', () => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
  const detail = h('div', { class: 'detail' });

  const tog = (k, t, sub) => { const b = h('button', { class: 'sw', role: 'switch', 'aria-checked': String(!!p[k]), onclick: () => { p[k] = !p[k]; b.setAttribute('aria-checked', String(p[k])); audio.click(); } }, h('i', {}), h('span', {}, h('b', {}, t), h('small', {}, sub))); return b; };
  const rules = h('div', { class: 'mrules' }, h('h3', {}, 'Match rules'), h('div', {}, tog('steals', 'Steals', 'Runners may go on the pitch'), tog('shootout', 'Shootout', 'Settle a tie after three innings')));

  const venue = h('div', { class: 'venue' });
  const mid = h('div', { class: 'mid' }, h('div', { class: 'pickbar' }, h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Choosing for' }, tabs), rnd), grid, detail, rules);
  const playSub = h('small', {});
  const play = h('button', { class: 'playball', onclick: () => { audio.play('bat'); app.start(); } }, h('b', {}, 'Play ball'), playSub);
  const bg = h('div', { class: 'scr-bg park' });
  const root = h('div', { class: `scr cs m-${mode}` }, bg, topBar(app, MODE[mode][0], MODE[mode][1]),
    h('div', { class: 'cs-main' }, cards[0].el, vs, cards[1].el, mid), h('footer', { class: 'cs-bar' }, venue, play));

  const paintDetail = () => {
    const c = club(side), l = LU[side], u = c.lineups[p[l]];
    const lineups = h('div', { class: 'lus', role: 'radiogroup', 'aria-label': 'Lineup' }, ['A', 'B', 'C'].map((q) => h('button', { role: 'radio', 'aria-checked': String(p[l] === q), class: p[l] === q ? 'on' : '', onclick: () => { p[l] = q; audio.click(); paintDetail(); paintCard(side); } }, h('i', {}, q), h('span', {}, c.lineups[q].name))));
    detail.setAttribute('style', paint(c.colors[0]));
    detail.replaceChildren(h('div', { class: 'dh' }, h('h3', {}, h('small', {}, `${ROLE[side]} lineup`), c.name), h('button', { class: 'ros-btn', onclick: () => { audio.click(); roster(app, c, p[l]); } }, icon('list'), h('span', {}, 'Roster'))),
      lineups, h('p', { class: 'note' }, u.note), h('div', { class: 'crule' }, h('b', {}, c.rule.name), h('span', {}, c.rule.text)), h('p', { class: 'q' }, `“${c.quote}”`));
  };
  const paintAll = () => {
    const hc = club(1);
    tabs.forEach((t, s) => { t.setAttribute('aria-selected', String(side === s)); t.lastChild.textContent = nick(club(s)); });
    cards.forEach((k, s) => k.el.classList.toggle('on', side === s)); root.dataset.side = side;
    tiles.forEach((t) => { const k = t.dataset.k; t.classList.toggle('p0', p.v === k); t.classList.toggle('p1', p.h === k); t.classList.toggle('cur', p[K[side]] === k); t.setAttribute('aria-pressed', String(p[K[side]] === k)); });
    root.setAttribute('style', `--vc:${club(0).colors[0]};--hc:${hc.colors[0]}`); bg.style.backgroundImage = `url(assets/stadiums/${hc.key}.webp)`;
    venue.replaceChildren(h('small', {}, 'Tonight at'), h('b', {}, hc.park), h('span', {}, `Home of the ${hc.name}`));
    playSub.textContent = `${nick(club(0))} at ${nick(hc)}`;
    paintCard(0); paintCard(1); paintDetail();
  };
  const setSide = (s) => { side = s; paintAll(); };
  const pickClub = (k) => {
    if (p[K[side]] !== k) { p[K[side]] = k; p[LU[side]] = 'A'; audio.play('glove', { vol: 0.5 }); } else audio.click();
    paintAll();
  };
  paintAll();
  return root;
}

function roster(app, c, lineup) {
  const t = buildTeam(c.key, lineup);
  app.modal(`${c.name} · ${c.lineups[lineup].name}`, h('div', { class: 'roster', style: paint(c.colors[0]) }, h('p', { class: 'note' }, 'Batting order. Stats read Bat, Power, Speed, Glove, Arm, Fight, Hide.'),
    h('ol', { class: 'ros' }, t.order.map((x) => h('li', {}, h('img', { src: `assets/players/${x.sprite}-fielding.webp`, alt: '', loading: 'lazy' }), h('div', {}, h('b', {}, x.name), h('i', {}, x.post)), statRow(x), h('span', { class: 'sk', title: SKILLS[x.skill] || c.special[x.skill] }, [x.skill, ...x.gear].join(' · ')))))));
}

// ---- loading -------------------------------------------------------------------------------------------
export function loadingScreen(title, sub = 'Setting out the miniatures') {
  return h('div', { class: 'scr loadp' }, h('div', { class: 'scr-bg dim' }), h('div', { class: 'ld' }, h('img', { class: 'ld-logo', src: 'assets/logo-760.webp', alt: '' }), h('h2', {}, title), h('div', { class: 'ball' }), h('p', { role: 'status' }, sub)));
}

export function versusSplash(v, hm) {
  const half = (c, s) => h('div', { class: `vh s${s}`, style: paint(c.colors[0]) + `;--c2:${c.colors[1]}` }, h('img', { src: ART(c.key), alt: '' }), h('div', { class: 'vn' }, h('small', {}, s ? 'Home' : 'Visitor'), h('b', {}, c.name)));
  return h('div', { class: 'scr vsp' }, half(v, 0), half(hm, 1), h('div', { class: 'vsx' }, 'VS'),
    h('div', { class: 'vsf' }, h('small', {}, 'Tonight at'), h('b', {}, hm.park), h('div', { class: 'ball' }), h('p', { role: 'status' }, 'Setting out the miniatures')));
}
