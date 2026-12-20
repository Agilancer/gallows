// Eight guided lessons. Each runs the real engine with scripted dice, and every step
// says what to do with your hands at a real table.
import { h, statRow } from './hud.js';
import { Game, BAG } from '../engine/game.js';
import { CpuCoach } from '../engine/ai.js';
import { HumanCoach } from './coach.js';
import { Stage, V } from '../render/stage.js';
import { label } from '../render/diagrams.js';
import { POSTS, POST_NAMES, POST_XY } from '../data/teams.js';
import { audio } from '../audio.js';

const flat = (g, o = {}) => { for (const t of g.teams) for (const p of t.players) { Object.assign(p, { B: 3, P: 3, S: 3, G: 3, A: p.post === 'P' ? 4 : 3, F: 3, H: 3 }, t === g.teams[1] && p.post === 'CF' ? { S: 4 } : {}, o); p.gear = []; } };

export const LESSONS = [
  { name: 'The park and the pieces', page: 'R4-6', async run(t) {
    const { s, d } = t.dir; t.lineup();
    await s.to(Stage.aim(0, 14, 50, 56), 0.8);
    await t.say('Welcome to the gallows', 'Two clubs, ten fielders each, three innings. The batting club tries to bring runners home. The fielding club tries to stop them with gloves, throws and fists.', 'Lay out a 48" by 36" mat, or print the poster on page 41 at 100%. Grab a tape measure and four six-sided dice.');
    const G = d.group('t'); d.line(G, BAG[0], BAG[1], '#ffe28a', 0.3); d.line(G, BAG[1], BAG[2], '#ffe28a', 0.3); d.line(G, BAG[2], BAG[3], '#ffe28a', 0.3); d.line(G, BAG[3], BAG[0], '#ffe28a', 0.3);
    for (const [x, y, n] of [[5.6, 3.2, '12"'], [-5.6, 3.2, '12"'], [0, 6.6, 'Mound 8.5"'], [0, 19.6, 'Second 16.97"'], [0, 29.2, 'Fence 30"']]) { const q = label(n, { size: 1.5 }); q.position.copy(V(x, y, 1)); G.add(q); }
    await t.say('Real inches', 'Each base path is 12". The mound sits 8.5" from home and the fence is 30" out. Everything you do is measured from the center of a base or a bag.', 'Home goes 3" from the near edge, dead center. Draw the foul lines at 45° each way, then swing a 30" string for the fence.');
    d.clear(); d.fan(0, 11.5); await t.say('Angles', 'Straight up the middle is 0°. Positive angles go right, toward first. Negative angles go left, toward third. Anything past 45° either way is foul. The line itself is fair.', 'Copy the spray fan from page 37 onto clear plastic. Put its pivot on home and its zero through second base.');
    d.clear(); const P = d.group('t'); for (const k of POSTS) { const q = label(k, { size: 1.5 }); q.position.copy(V(POST_XY[k][0], POST_XY[k][1] - (k === 'C' ? 2.4 : 0), 4.7)); P.add(q); }
    await t.say('Ten posts', `${POSTS.slice(0, 5).map((k) => POST_NAMES[k]).join(', ')} are fixed. ${POSTS.slice(5).map((k) => POST_NAMES[k]).join(', ')} are mobile. Before each batter the defense may shift two mobile fielders by up to 2".`, 'Mark each post with a small painted dot. Reset all ten fielders to their dots before every batter.');
    d.clear(); const m = t.dir.mini(t.g.fielder('2B')); m.hot = true; await s.to(t.dir.focus(m.x, m.y, 12, 24), 0.8);
    await t.say('Seven ratings', h('div', {}, 'Bat hits. Power adds inches. Speed moves and sprints. Glove catches, scoops and tags. Arm throws, and makes a pitcher hard to hit. Fight punches. Hide survives punches.', statRow(m.p)), 'Keep the contract cards beside the board. Ratings run from 2 to 4, so a single point matters.'); m.hot = false;
    await s.to(t.dir.focus(0, 9, 20, 40), 0.6);
    await t.say('The check', 'Almost everything uses one check. Roll two dice, add a rating, and meet or beat the target. "G10" means two dice plus Glove needs 10. Try one.', 'Say the target out loud before you roll. Sprints are different: roll one die and get your Speed or less.', 'Roll G10');
    const r = [1 + Math.random() * 6 | 0, 1 + Math.random() * 6 | 0], tot = r[0] + r[1] + 3; await t.dir.roll({ kind: 'demo', side: 0, dice: r, mods: [{ n: 'Glove', v: 3 }], total: tot, tn: 10, ok: tot >= 10, label: 'Practice check, G10' }, t.g);
    await t.say(tot >= 10 ? 'That is a success' : 'That is a miss', `${r[0]} + ${r[1]} + Glove 3 = ${tot}. With Glove 3 you need a natural 7 or better, which is 58%.`, 'Natural 12s and 2s have no special meaning unless a rule says so.');
  } },
  { name: 'Your first fair ball', page: 'R3, R9-10', side: 0, queue: [3, 5, 4, 2, 3, 4, 2, 3], setup(g) { flat(g); },
    cpu: { pitch: 1, field: (q, g) => (q.beat === 1 && !q.st.ballUsed ? { kind: 'fetch', id: g.fielder('RF').id, x: g.ball.x, y: g.ball.y } : null) },
    guide: { announce: { only: { swing: 'Drive', aim: 15 }, text: 'Pick Drive, then aim at +15°. Click the field, drag the slider or use the arrow keys.' }, guess: { only: 1, text: 'The pitcher has hidden a 1. Guess Smoke.' }, commit: { only: false, text: 'You are safe at first. You could try for second, but an out is an out. Hold.' } },
    notes: {
      'before:pitchSetup': ['You are at bat', 'Every pitch is a duel. You announce a swing and an aim. The pitcher then hides a pitch, and you hide a guess.', 'Each coach hides a die or a card showing 1, 2 or 3 under a palm. Reveal together.'],
      'after:reveal': ['You read it', 'A correct read is +2 to contact. A wrong one is -1. The pitcher may never throw the same pitch twice running to one batter.', '1 is Smoke, with 2" more carry. 2 is Crook, which bends wrong guesses. 3 is Sinker, with 2" less.'],
      'after:dice:contact': ['Contact', 'You rolled 8. Your Bat is below the pitcher\'s Arm, so -1. You read the pitch, so +2. That makes 9, a line drive. 7 or more puts the ball in play. 5 or less is a strike and 6 is a foul.', 'A natural 2 to 4 is always a ball, whatever your bonuses.'],
      'after:angle': ['Drift', 'The drift die moved your +15° by 5° to +20°. Drift runs from -15° to +15°, so aiming near a line is a gamble.', 'Lay the fan on home, turn to +20°, and run the tape out along that ray.'],
      'after:flight': ['Distance', 'A line drive carries 15", plus Power 3, plus 2" for Smoke, plus the die. You rolled 2, so 22". The right fielder is 4.5" away and a line drive can only be caught within 2".', 'Put the ball marker down before anyone moves. Never guess a close one. Measure.'],
      'before:beat': ['Live ball', 'Now the race. Play runs in up to four beats, and the tracker at the top right shows where you are. A 12" leg takes two beats. In each beat the defense gets one ball action and one support move. You are forced to run to first.', 'Follow the beat list on the reference card: commit, fight, flash, field, run.'],
      'after:scoop': ['They have it', 'Right field moved up to Speed + 2" and passed a G10 scoop. But there is no free throw. That waits for beat two.', 'Clip the ball to its holder\'s base so nobody forgets who has it.'],
      'after:sprints': ['Sprint', 'Roll one die. Speed or less is a fast start, 7" instead of 6", and earns a Flash next beat.', 'Put a fast marker beside the runner.'],
      'after:safe': ['Flash', 'A second sprint got you there before the throw. Flash happens before fielding on even beats. Only a defender already holding the ball on the bag can block it.', 'Two passes at Speed 3 come up one time in four. Enjoy it.'],
    } },
  { name: 'Balls, strikes and fouls', page: 'R9-10', side: 0, queue: [1, 2, 5, 6, 5, 1, 3], setup(g) { flat(g); g.bases[1] = g.offTeam.order[9]; },
    cpu: { pitch: (q, g) => (g.balls === 0 ? 1 : g.strikes ? 3 : 2) },
    guide: { announce: (q, g) => (g.balls === 1 && !g.strikes ? { only: { swing: 'Drive', aim: 35 }, text: 'Now push your luck. Set Drive at +35°, the widest aim allowed.' } : null), guess: (q, g) => (g.balls === 1 && !g.strikes ? { only: 3, text: 'Guess Sinker this time.' } : null) },
    notes: {
      'before:pitchSetup': ['The count', 'Two balls is a walk. Two strikes is an out, and fouls count as strikes. There is a runner on first. Call any shot you like.', 'Track the count on the scorecard from page 38.'],
      'after:count:ball': ['Ball one', 'You rolled a natural 3. Anything from 2 to 4 is a ball, about one pitch in six.', 'Return the ball marker to the mound and duel again.'],
      'after:angle': ['Foul', 'You aimed +35° and drifted to +45°, which is still fair. But you misread a Crook, which shoves the ray 5° farther out. 50° is foul, so that is a strike.', 'Apply drift first, then Crook, then skills such as Hook that pull the ray back.'],
      'after:walk': ['Two balls, a walk', 'You take first. The runner there is pushed to second because the chain is unbroken. A runner on third alone would stay put.', 'Move the lead runner first. No throws, no fights, no tags on a walk.'],
    } },
  { name: 'Catch it or chase it', page: 'R11', side: 1, intro: ['You are the defense', 'Now you pitch and field. Your pitcher hides Smoke, Crook or Sinker, and the batter tries to read it. Then your fielders chase whatever happens.', 'Swap seats, or just swap the dice. The fielding coach moves all ten fielders.'],
    pas: [[6, 5, 4, 4, 5, 4, 4], [6, 5, 4, 4, 5, 4, 4, 6]], setup(g) { flat(g); },
    cpu: { announce: { swing: 'Drive', aim: -5 } },
    guide: { pitch: (q, g) => ({ only: g.pa === 1 ? 2 : 1, text: g.pa === 1 ? 'You are in the field now. Throw the Crook.' : 'Next batter. Try the Smoke.' }), catch: (q, g) => ({ only: g.fielder('CF').id, text: q.over ? 'Send your center fielder to the wall. Reach is the same, but the target is 12.' : 'Send your center fielder. Blue rings show how far each one can reach.' }), confirm: (q) => (q.key === 'bell' ? { only: true, text: 'Missed by one. You have two brass bells each half and may spend one per batter. Ring it to reroll the lower die.' } : null) },
    cpuGuess: (g) => (g.pa === 1 ? 2 : 1),
    notes: {
      'after:flight': ['In the air', 'A fly ball. One defender may try for it if they can reach the landing spot. For a fly that is Speed + 1". For a line drive it is only 2".', 'Measure from the fielder\'s center to the ball marker. Exactly on the limit counts.'],
      'after:catch': ['Caught', 'G10 on a fly inside the fence. The batter is out, and nobody is forced to run. Runners may still tag up.', 'A miss would leave the ball loose, and the same fielder could scoop it on beat one.'],
      'after:flight#2': ['31 inches', 'That clears the 30" fence. The ball waits on the wall for one robbery attempt at G12. Miss and everyone scores.', 'Mark the spot where the ray crosses the fence, and keep the rolled distance beside it.'],
      'after:catch#2': ['The bell', 'Bells also start brawls and buy a third fielder in the shift. They come back each half, so do not die with both in your pocket.', 'Use real bells if you can stand the noise.'],
    } },
  { name: 'Forces and the double play', page: 'R12-17', side: 1, intro: ['Two outs on one ball', 'There is a runner on first. When the batter puts the ball in play, both of them must run. Hold the ball on the bag ahead of a runner who must run and they are out.', 'Put a runner model on first before you start.'],
    queue: [3, 4, 4, 6, 4, 4, 5, 4, 3], setup(g) { flat(g); for (const p of g.offTeam.players) p.P = 4; g.bases[1] = g.offTeam.order[9]; },
    cpu: { announce: { swing: 'Drive', aim: -5 }, brawl: null }, cpuGuess: () => 2,
    guide: { pitch: { only: 2, text: 'A runner is on first. Throw the Crook.' }, brawl: { auto: null }, field: (q, g) => (q.beat === 1 ? (q.st.ballUsed ? { auto: { kind: 'done' } } : { only: { kind: 'fetch', id: g.fielder('2B').id }, text: 'The ball stopped at second base. Scoop it with your second baseman, who is already on the bag.' }) : (q.st.ballUsed ? { auto: { kind: 'done' } } : { only: { kind: 'throw', to: g.fielder('1B').id }, text: 'The batter is still forced to first. It is a 12" throw, so you need A10. Throw it.' })) },
    notes: {
      'after:commit': ['Who is forced?', 'The batter must run, so the runner on first must make room. Red lines are forced. A forced runner is out if you simply hold the ball on their next bag.', 'Ask why the runner left. If somebody behind pushed them, it is a force.'],
      'after:force': ['Take the lead out first', 'Your second baseman holds the ball on second. Forces are claimed right after fielding, before anyone moves.', 'Always take the lead force first. Getting the batter first would remove the force ahead.'],
      'before:beat#2': ['Beat two', 'The batter rolled a 5, so there is no fast start and no Flash. You have one more ball action before they reach first.', 'Throws up to 4" are automatic. Up to 14" is A10, up to 24" is A12, up to 32" is A14.'],
      'after:paEnd': ['Two for one', 'That is a double play. Third outs on a force also wipe out any runs scored in the same play.', 'Write DP on the scorecard and look smug.'],
    } },
  { name: 'Tagging a runner', page: 'R15', side: 1, intro: ['Nobody is pushing', 'This time the runner starts on second, with first base empty. Runners who are not forced need a tag, and a tag needs a roll.', 'Put a runner model on second before you start.'],
    queue: [3, 4, 3, 4, 4, 4, 5, 4, 4, 4, 4, 4], setup(g) { flat(g); g.bases[2] = g.offTeam.order[9]; },
    cpu: { announce: { swing: 'Drive', aim: -15 }, brawl: null, commit: (q) => q.beat === 1 }, cpuGuess: () => 2,
    guide: { pitch: { only: 2, text: 'Runner on second, first base empty. Throw the Crook.' }, brawl: { auto: null }, field: (q, g) => (q.st.ballUsed ? { auto: { kind: 'done' } } : q.beat === 1 ? { only: { kind: 'fetch', id: g.fielder('SS').id }, text: 'Scoop it with the shortstop.' } : q.beat === 2 ? { only: { kind: 'throw', to: g.fielder('3B').id }, text: 'The runner is heading for third by choice. Get the ball there first.' } : { auto: { kind: 'done' } }) },
    notes: {
      'after:commit': ['No force here', 'First base was empty, so nobody pushed this runner. They chose to go. Touching the bag will not be enough. You need a tag.', 'Yellow lines are free choices. Once a runner commits they cannot turn back.'],
      'after:throw': ['Wait for them', 'Your third baseman has the ball on the bag. That also blocks any Flash. When the runner arrives, you roll to tag.', 'A guard standing there without the ball does nothing at all.'],
      'after:tag': ['G10 to tag', 'Two dice plus Glove, 10 or better. Miss and the runner is safe, though you keep the ball.', 'Set both models beside the bag, one each side of the dot. Neither shoves the other off.'],
    } },
  { name: 'The right to bare arms', page: 'R16', side: 0, intro: ['Brawling, briefly', 'A runner and the guard on their bag may fight before the runner leaves. It costs a brass bell. You have two each half, shown as gold lamps on the scoreboard. Fight wins brawls. Hide keeps you alive when you lose one.', 'Put your bruiser on first, next to their first baseman, and two bells on your side of the table.'],
    queue: [3, 4, 4, 2, 4, 5, 6, 5, 4, 4, 4, 3, 4, 5, 2, 3], setup(g) { flat(g); const b = g.offTeam.order[2]; b.F = 4; g.bases[1] = b; },
    cpu: { pitch: 2, brawl: null, confirm: false, field: (q, g) => (q.st.ballUsed ? null : q.beat === 1 ? { kind: 'fetch', id: g.fielder('RV').id, x: g.ball.x, y: g.ball.y } : q.beat === 2 ? { kind: 'throw', to: g.fielder('2B').id } : null) },
    guide: { announce: { only: { swing: 'Drive', aim: 5 }, text: 'You have a bruiser on first. Set Drive at +5° and put one on the ground.' }, guess: { only: 2, text: 'Guess Crook.' }, brawl: { only: 0, text: 'Your runner shares first base with their guard. You have Fight 4 against 3. Spend a bell and swing.' }, commit: { only: false, text: 'Both runners are safe. Hold here.' } },
    notes: {
      'after:commit': ['The fight window', 'After runners commit, and before anyone moves, a coach may spend a bell to start a brawl at a bag a runner is leaving. Offense chooses first. Only one brawl per play.', 'Both models must be on the same dot. No hitting people in mid-leg, and no fighting at home.'],
      'after:dice:fight': ['Two dice, your Fight, minus theirs', '5 or less and you fall over. 6 to 8 is shirt pulling. 9 or more and they go down. A fallen runner is out. A fallen guard drops the ball and is useless for the rest of the play.', 'Lay the model flat on its spot. It cannot receive, tag or move.'],
      'after:dice:armor': ['Armor', 'The puncher rolls two dice against 7 + the victim\'s Hide. You beat 10, so the shell cracked and something inside is about to as well.', 'If armor holds, the victim just stands up after the play.'],
      'after:dice:injury': ['Injury report', '1-2 winded. 3-4 knocked cold for the half. 5 broken for the game. On a 6 roll again, and another 6 is death.', 'Bring on a substitute into the same batting slot after the play.'],
      'after:throw': ['Wild', 'A failed throw rolls 3" past its target and stays loose. Your punch left first base empty too, so nobody can make the play.', 'Extend the line from thrower through receiver by 3", and stop at any foul line or wall.'],
    } },
  { name: 'Winning the match', page: 'R8, R18', async run(t) {
    const { s } = t.dir; t.lineup(); await s.to(Stage.aim(0, 14, 48, 50, -10), 0.9);
    await t.say('Six halves', 'Visitors bat first. A half ends at three outs or after seven batters, whichever comes first. Runners left on base are stranded. Your batting order keeps rolling from one inning to the next.', 'Use the scorecard on page 38. Both sides always get their full half, even with a lead.');
    const m = t.dir.mini(t.g.offTeam.order[9]); await t.dir.toField(m.p, t.dir.bagXY(2), 'running', { run: true });
    await t.say('The debtor', 'In the third inning each half starts with a free runner on second, the player just before the batter who is due. It keeps late games loud.', 'No out or appearance is charged for the debtor.');
    const c = t.g.teams[0].club; await t.say('Club rules and skills', `Every club bends one rule. ${c.name} have ${c.rule.name}. ${c.rule.text} Players carry skills and gear too. Hover any tag on a player card to read it.`, 'Flip a token when you spend a club rule. Most refresh each half.');
    await s.to(t.dir.overview(), 0.8); s.confetti(['#d9a03f', '#9b3028', '#f7f1df']); audio.play('cheer');
    await t.say('You are hired', 'Most runs after three innings wins. You now know every step on the reference card, so you can play here or on a real table.', 'For a first night, pick two A lineups, use Drive only, and leave skills out for one half. Then add the rest.', 'Finish');
  } },
];

export class Tutor {
  constructor(app) { this.app = app; this.dir = app.dir; this.hud = app.hud; this.box = h('aside', { class: 'tutor', hidden: true }); document.body.append(this.box); }
  say(title, text, table, btn = 'Continue') {
    const minus = (t) => (typeof t === 'string' ? t.replace(/(^|\s)-(\d)/g, '$1−$2') : t); text = minus(text); table = minus(table); 
    return new Promise((res, rej) => {
      const go = h('button', { class: 'go', onclick: () => done() }, btn); this.cancel = () => { this.box.hidden = true; removeEventListener('keydown', key); rej(new Error('tutorial closed')); };
      const done = () => { removeEventListener('keydown', key); this.box.hidden = true; this.app.stage.lift.tx = 0; this.app.stage.lift.ty = 0; audio.click(); res(); }; const key = (e) => { if (e.key === 'Enter' && document.activeElement !== go) done(); };
      this.box.hidden = false; this.box.replaceChildren(h('small', {}, `Lesson ${this.i + 1} of ${LESSONS.length}. ${LESSONS[this.i].name}`), h('h2', {}, title), h('div', { class: 'b' }, text), h('div', { class: 'tt' }, h('b', {}, 'At the table'), table, h('i', {}, `Rulebook ${LESSONS[this.i].page}`)), go); this.box.classList.remove('in'); void this.box.offsetWidth; this.box.classList.add('in'); const L = this.app.stage.lift; if (innerWidth > 1180) L.tx = 190; else L.ty = this.box.offsetHeight * 0.5; addEventListener('keydown', key); go.focus({ preventScroll: true });
    });
  }
  lineup() { this.dir.placeDefense(60); this.dir.hold(); this.hud.update(this.g); }
  async run(i) {
    this.i = i; const L = LESSONS[i], me = L.side ?? 0, human = new HumanCoach(this.dir, this.hud, { two: false, autoSkills: () => false }), bot = new CpuCoach(), seen = {};
    human.guide = (q, g) => { const x = L.guide?.[q.type]; return (typeof x === 'function' ? x(q, g) : x) || null; };
    const cpu = { ask: async (q, g) => { if (q.type === 'guess' && L.cpuGuess) return L.cpuGuess(g); const c = L.cpu || {}; if (q.type in c) { const v = c[q.type]; return typeof v === 'function' ? v(q, g) : v; } if (q.type === 'confirm') return false; return bot.ask(q, g); } };
    const coaches = me === 0 ? [human, cpu] : [cpu, human];
    const g = this.g = new Game({ visitor: { club: 'bellford-lances', lineup: 'A' }, home: { club: 'mudbank-union', lineup: 'A' }, coaches, io: this.dir, options: { basic: true, noShift: true, scripted: true } });
    this.app.game = g; await this.dir.setup(g, this.app.fields['mudbank-union']); g.startHalf(); this.app.tutorReady(); this.hud.show(true); this.app.tools(); this.hud.update(g);
    const note = async (key) => { const n = L.notes?.[key]; if (n && !seen[key]) { seen[key] = 1; await this.say(...n); } };
    const count = {}; const hook = async (ph, name, q) => { const k = `${ph}:${name}`; count[k] = (count[k] || 0) + 1; await note(count[k] === 1 ? k : `${k}#${count[k]}`); const sub = q?.kind || q?.what; if (sub) await note(`${k}:${sub}`); };
    this.dir.tutor = { before: (n, q) => hook('before', n, q), after: (n, q) => hook('after', n, q) };
    try {
      if (L.run) await L.run(this); else {
        L.setup(g); this.lineup(); for (const b of [1, 2, 3]) if (g.bases[b]) this.dir.toField(g.bases[b], this.dir.bagXY(b), 'running', { run: true }); await this.dir.s.wait(0.6); if (L.intro) await this.say(...L.intro);
        for (const q of L.pas || [L.queue]) { g.queue = [...q]; await g.playPA(); }
        await this.say('Lesson complete', LESSONS[i + 1] ? `Next up: ${LESSONS[i + 1].name.toLowerCase()}.` : 'That is the lot.', 'Try the same play with real dice before moving on.', 'Next lesson');
      }
    } finally { this.app.stage.lift.tx = 0; this.dir.tutor = null; this.box.hidden = true; this.cancel = null; }
  }
}
