// Gallows Diamond — Teams Book data (Founders' Season, Field Trial 1.0)
// Stat strings read Bat, Power, Speed, Glove, Arm, Fight, Hide.

export const POSTS = ['P', 'C', '1B', '2B', '3B', 'SS', 'RV', 'LF', 'CF', 'RF'];
export const MOBILE_POSTS = ['SS', 'RV', 'LF', 'CF', 'RF'];
export const POST_XY = {
  P: [0, 8.5], C: [0, 0], '1B': [8.49, 8.49], '2B': [0, 16.97], '3B': [-8.49, 8.49],
  SS: [-5, 13], RV: [5, 13], LF: [-12, 21], CF: [0, 25], RF: [12, 21],
};
export const POST_NAMES = {
  P: 'Pitcher', C: 'Catcher', '1B': 'First', '2B': 'Second', '3B': 'Third', SS: 'Shortstop',
  RV: 'Rover', LF: 'Left field', CF: 'Center', RF: 'Right field',
};
export const PROFILE_NAMES = {
  H: 'Hand', P: 'Pitcher', C: 'Catcher', R: 'Runner', B: 'Big bat', M: 'Middle', E: 'Enforcer',
  X: 'Specialist', S: 'Star', L: 'Legend',
};
export const PROFILE_COST = { H: 75, P: 105, C: 90, R: 90, B: 105, M: 95, E: 95, X: 110, S: 140, L: 155 };

export const SKILLS = {
  Brace: 'Subtract 1 from the opposing total when targeted in a brawl.',
  Brick: 'Once per game when Down as a defender, stand after the current beat. Any dropped ball stays loose.',
  Clamp: '+1 on tags.',
  Cut: '+1 on throws. Pitching is unaffected.',
  Ghost: 'When felled, roll D6. On 1-3 cancel the fall and its effects.',
  Hook: 'After drift and Crook, if foul, turn the ray 5° toward center and check again.',
  Lace: '+1 on scoops. No effect on airborne catches.',
  Maul: '+1 to the total when initiating a brawl.',
  Mitt: '+1 on airborne catches. No effect on scoops.',
  Paint: 'Once per game when pitching Crook, push a misread 10° away from center instead of 5°.',
  Pin: 'Once per game when pitching Smoke, after a wrong guess cancel its +2" carry.',
  Plate: 'Add 1 to the armor break target against this player.',
  Spring: 'Add 1" to airborne reach, including lines and robberies.',
  Spur: '+1 to both start and Flash sprint thresholds, capped at 5.',
  Wallop: 'Add 1" to fly distance, even with a special bat.',
};

export const GEAR = {
  Kiln: { stall: 'Bat', cost: 25, text: 'Add 1" to fly distance.' },
  Needle: { stall: 'Bat', cost: 25, text: 'If still foul after drift and Hook, pull the ray 5° toward center.' },
  Bell: { stall: 'Bat', cost: 15, text: 'Once per game on a Tap, roll two distance dice and choose one.' },
  Claw: { stall: 'Boots', cost: 25, text: '+1 to the start sprint threshold. No bonus to Flash.' },
  Stud: { stall: 'Boots', cost: 15, text: 'Once per game subtract 1 from an enemy brawl total when you are the target.' },
  Cage: { stall: 'Glove', cost: 15, text: '+1 to your armor break target.' },
  Patch: { stall: 'Glove', cost: 10, text: 'Once per game change your own injury 3 to 2.' },
  Resin: { stall: 'Glove', cost: 20, text: '+1 on scoops.' },
  Sling: { stall: 'Glove', cost: 25, text: '+1 to throws. No bonus while pitching.' },
  Gaff: { stall: 'Glove', cost: 20, text: '+1 on tags.' },
  Wire: { stall: 'Drill', cost: 20, text: '+1 on throws.' },
  Lens: { stall: 'Drill', cost: 20, text: '+1 on airborne catches, including wall attempts.' },
};

const C = (key, name, race, park, colors, quote, rule, roster, special, lineups) =>
  ({ key, name, race, park, colors, quote, rule, roster, special, lineups });
const L = (name, cost, posts, bats, kit, note) => ({ name, cost, posts, bats, kit, note });

export const CLUBS = [
  C('bellford-lances', 'Bellford Lances', 'Humans / knights in armor', 'The Pennant Keep',
    ['#9B2824', '#ECD8B6', '#747C85', '#C49245'], 'The lance is ceremonial. The horse failed the medical.',
    { key: 'standardOfReturn', name: 'Standard of Return', text: 'Once per fielding half, turn a throw over 12" that missed by one into a success.' },
    { H: ['Page', '3333233', 'Plate'], P: ['Arbalester', '3223433', 'Pin'], C: ['Visor Guard', '3334334', 'Brick'],
      R: ['Pennant', '3243322', 'Spur'], B: ['Errant', '3423344', 'Hook'], M: ['Herald', '3334323', 'Cut'],
      E: ['Gate Knight', '2323344', 'Maul'], X: ['Grail Marshal', '4333334', 'Vow'], S: ['Dame Pica', '3434343', 'Tithe'],
      L: ['Sir Lastword', '4433344', 'Edict'] },
    { Vow: 'When a teammate within 6" is targeted in a brawl, subtract 1 from the attack. Once per play.',
      Tithe: 'Once per game after hitting a fair grounder, give another runner on first or second a free fast start this play.',
      Edict: 'Once per game after scoring, shift mobile defenders up to 3" on the next defensive shift.' },
    { A: L('The Regulars', '1,065 + 135', 'PCBHEMHHRXHH', 'CF RF 1B C 2B SS RV LF 3B P', 'Kiln 1B,Claw 1B,Resin CF,Wire SS,Cage P,Stud 3B,Bell C',
        'Pennant leads because Spur gets two chances to matter. Save the Herald\'s Wire for a return throw across the square.'),
      B: L('The Specialists', '1,110 + 90', 'PCBHHMMRRXHP', 'LF RF 1B C 2B 3B CF SS RV P', 'Needle 1B,Sling LF,Lens RF,Gaff 2B',
        'Two Pennants and two Heralds trade a Gate Knight for coverage.'),
      C: L('The Headliner', '1,075 + 125', 'PCSHEHHHRBHH', 'CF 1B RF C 2B SS RV LF 3B P', 'Kiln 1B,Claw 1B,Gaff C,Wire RV,Cage P,Lens 3B',
        'Pica bats behind a fast opener. Use Tithe to speed a runner still on first.') }),

  C('mudbank-union', 'Mudbank Union', 'Free Skins / orcs & goblins', 'The Rattletrap',
    ['#CB5E1B', '#333033', '#EBD6AD', '#83883C'], 'Nine fingers between us. Ten signatures on the payroll.',
    { key: 'clockOut', name: 'Clock Out', text: 'Once per batting half, count a natural 4 or 5 as a pass on a start sprint.' },
    { H: ['Orc Scab', '3333233', 'Maul'], P: ['Gob Bowler', '3243422', 'Paint'], C: ['Orc Foreman', '3324343', 'Clamp'],
      R: ['Gob Pilferer', '3243222', 'Ghost'], B: ['Orc Sawman', '3423244', 'Wallop'], M: ['Gob Rigger', '3344322', 'Spring'],
      E: ['Orc Bouncer', '2323344', 'Plate'], X: ['Troll Steward', '2422344', 'Scab'], S: ['Mog Two Fees', '4343333', 'Bribe'],
      L: ['The Picket', '3433444', 'Strike'] },
    { Scab: 'At the start of beat three, move one teammate within 3" of the Steward up to 2" for free. Once per half.',
      Bribe: 'Once per game when a rival announces a departure brawl against Mog, cancel it. Their bell and the fight window are spent.',
      Strike: 'Once per game at the start of a defensive half, move both corner outfielders up to 3".' },
    { A: L('The Regulars', '1,080 + 120', 'PCBHEMHHRXHR', 'SS CF 1B RF 2B C P RV LF 3B', 'Kiln 1B,Claw CF,Resin LF,Wire SS,Cage P,Stud 3B',
        'The Rigger and Pilferer start the order. Keep the Bouncer at third to deter fighting.'),
      B: L('The Specialists', '1,080 + 120', 'PCHHBMMRRXHH', 'SS RV 3B RF 1B C LF 2B CF P', 'Needle 3B,Sling CF,Lens RF,Gaff 2B,Cage P,Stud 3B',
        'Both Riggers can spring toward a line. The Sawman at third aims his Needle down the chalk.'),
      C: L('The Headliner', '1,090 + 110', 'PCBSEHRHRHHH', '2B RV 1B C SS LF CF RF 3B P', 'Kiln 2B,Claw RV,Gaff C,Wire SS,Lens 3B',
        'Mog leads with a threat the defense cannot cheaply fight.') }),

  C('kilnwick-miners', 'Kilnwick Miners', 'Dwarves', 'The Ninth Shaft',
    ['#783A20', '#CB7937', '#494342', '#D7B276'], 'Official attendance includes everybody still down the mine.',
    { key: 'closeTolerances', name: 'Close Tolerances', text: 'Once per fielding half, a tag that misses by one succeeds.' },
    { H: ['Puddler', '3323334', 'Plate'], P: ['Fuse Setter', '3223434', 'Pin'], C: ['Boilerman', '3324344', 'Brick'],
      R: ['Pit Pony', '3343233', 'Spur'], B: ['Pile Driver', '3423344', 'Wallop'], M: ['Assayer', '3324333', 'Cut'],
      E: ['Rivet Guard', '2323344', 'Clamp'], X: ['Steam Saint', '3323434', 'Valve'], S: ['Dot of Iron', '3424444', 'Anvil'],
      L: ['The Auditor', '4433434', 'Audit'] },
    { Valve: 'Once per half after catching a fly, make one free 4" handoff to a teammate in reach before commitments.',
      Anvil: 'Once per game when guarding a bag, Dot ignores a fall on a brawl total of exactly 9.',
      Audit: 'Once per game suppress one enemy purchased drill until the end of inning one.' },
    { A: L('The Regulars', '1,095 + 105', 'PCBEHMHXRHHP', 'CF LF 1B C 2B 3B SS RV RF P', 'Kiln 1B,Claw 1B,Resin CF,Wire SS,Cage P',
        'The Pony\'s fast start creates work for the Steam Saint. Relay through Wire.'),
      B: L('The Specialists', '1,080 + 120', 'PCBHMXMRRHHH', 'LF CF 1B SS C 2B 3B RV RF P', 'Needle 1B,Sling LF,Lens RF,Gaff 2B,Cage P,Stud 3B',
        'Two Ponies in the outfield compensate for slow corners.'),
      C: L('The Headliner', '1,095 + 105', 'PCBSEMHHRHHH', 'CF 2B 1B C 3B SS RV LF RF P', 'Kiln 2B,Claw 2B,Gaff C,Wire RV,Cage P',
        'Dot holds second and the Pile Driver covers first. Anvil protects the pivot of a double play.') }),

  C('orchard-choir', 'Orchard Choir', 'Elves', 'Boughsong Park',
    ['#1A513D', '#C6A054', '#F4E8D3', '#94532A'], 'First rule of the choir. Never sing into the wind.',
    { key: 'inConcert', name: 'In Concert', text: 'Once per batting half, a player with S3 or better passes a start sprint on a natural 5 or 6.' },
    { H: ['Cantor', '3333332', 'Lace'], P: ['Reed Singer', '3233422', 'Paint'], C: ['Chorister', '3334323', 'Mitt'],
      R: ['Swift', '3343322', 'Ghost'], B: ['Heartwood', '3433232', 'Hook'], M: ['First Chair', '4334322', 'Spring'],
      E: ['Oak Warden', '3323343', 'Brace'], X: ['Harpist', '4343222', 'Chime'], S: ['Silver Linnet', '4334422', 'Glissando'],
      L: ['Aunt Autumn', '4434323', 'Coda'] },
    { Chime: 'Once per batting half on a correct read by this player, change the declared aim by 5° before rolling for contact.',
      Glissando: 'Once per game as a support mover, travel up to 8" instead of S + 2". The ball must be loose.',
      Coda: 'Once per game after an airborne catch, enemy runners tagging up roll their first sprint at -1.' },
    { A: L('The Regulars', '1,080 + 120', 'PCBHHMRHRXHE', 'RF SS 1B C RV 2B CF 3B LF P', 'Kiln 1B,Claw RV,Resin LF,Wire SS,Cage P,Stud 3B',
        'The Harpist fixes a correct read while First Chair covers lines with Spring.'),
      B: L('The Specialists', '1,095 + 105', 'PCBHXMMRRRHH', '3B SS RV 1B LF C CF 2B RF P', 'Needle 1B,Sling CF,Lens RF,Gaff 2B,Cage P',
        'Three Swifts supply legs for the full order.'),
      C: L('The Headliner', '1,095 + 105', 'PCSHEMHHRBHH', 'CF 1B SS RF C 2B RV 3B LF P', 'Kiln 1B,Claw CF,Gaff C,Wire SS,Cage P',
        'Silver Linnet brings a second route to a loose ball.') }),

  C('cinder-parish', 'Cinder Parish', 'Demons', 'The Brimstone Bowl',
    ['#A02819', '#292221', '#C48039', '#E2CD9F'], 'Our pious fans observe a minute of screaming before every match.',
    { key: 'burningQuestion', name: 'Burning Question', text: 'Once per batting half when the natural pitch total is 5, reroll both dice before modifiers. Keep the new result.' },
    { H: ['Flint Imp', '3332233', 'Hook'], P: ['Smoke Clerk', '3233423', 'Pin'], C: ['Coal Eater', '3324334', 'Brace'],
      R: ['Spark', '3343322', 'Spur'], B: ['Brimstone', '3422344', 'Wallop'], M: ['Fire Reader', '3334322', 'Lace'],
      E: ['Stoker', '2333344', 'Maul'], X: ['Pit Vicar', '3433243', 'Sermon'], S: ['Bishop Blister', '4333433', 'Smite'],
      L: ['The Last Coal', '4424344', 'Ashes'] },
    { Sermon: 'Once per game after hitting a fly, subtract 3" from its carry to bring it down short of a wall guard.',
      Smite: 'Once per game on a brawl win by Blister, roll two armor break pairs and choose one.',
      Ashes: 'Once per game on this player\'s injury 6, treat it as 5 instead.' },
    { A: L('The Regulars', '1,065 + 135', 'PCBHEMHXRHHH', 'CF LF 1B C 2B SS RV RF 3B P', 'Kiln 1B,Claw 1B,Resin CF,Wire SS,Cage P,Stud 3B,Bell C',
        'Spark sets the table and the Vicar can dump a fly short. Brimstone combines Wallop and Kiln.'),
      B: L('The Specialists', '1,110 + 90', 'PCBHBMMRRXHH', 'LF CF RF 1B 3B C 2B SS RV P', 'Needle 1B,Sling LF,Lens RF,Gaff 2B',
        'Two Brimstones split the corner posts.'),
      C: L('The Headliner', '1,090 + 110', 'PCSBEHRHRHHH', 'RV 1B 2B C CF SS LF RF 3B P', 'Kiln 1B,Claw 1B,Gaff C,Wire RV,Lens 3B',
        'Blister on first can initiate when an enemy runner departs.') }),

  C('ninefold-host', 'Ninefold Host', 'Chaotic warlords', 'The Oathbreaker',
    ['#482753', '#312D38', '#B38A49', '#DCC59E'], 'The committee has voted. Yesterday will be played again.',
    { key: 'secondOmen', name: 'Second Omen', text: 'Once per batting half with one strike, after a foul angle reroll drift from the declared aim, ignoring Crook\'s push.' },
    { H: ['Tithe Raider', '3333223', 'Plate'], P: ['Fate Hurler', '3223434', 'Paint'], C: ['Helm Keeper', '3324333', 'Clamp'],
      R: ['Turncoat', '3343222', 'Ghost'], B: ['Axe Lord', '3422344', 'Hook'], M: ['Seer', '3334332', 'Cut'],
      E: ['Usurper', '2323344', 'Maul'], X: ['War Oracle', '3333323', 'Portent'], S: ['Duke Doubt', '3433443', 'Decree'],
      L: ['The Tenth', '4433434', 'Revolt'] },
    { Portent: 'Once per game before a pitch secretly write a drift face. On a match choose any drift face instead.',
      Decree: 'Once per game as a defender, exchange positions with an empty-handed teammate within 4" before a brawl.',
      Revolt: 'Once per game after a brawl targeting this player, invert a final 9 to a 5.' },
    { A: L('The Regulars', '1,095 + 105', 'PCBEBMHHRXHH', 'CF RF 1B 3B SS C RV LF 2B P', 'Kiln 1B,Claw CF,Resin LF,Wire SS,Cage P',
        'Two Axe Lords bracket the Usurper at second.'),
      B: L('The Specialists', '1,110 + 90', 'PCBHHMMRRXHP', 'LF CF 1B RF 2B C 3B SS RV P', 'Needle 1B,Sling CF,Lens RF,Gaff 2B',
        'Two Turncoats take the top of the speed chart.'),
      C: L('The Headliner', '1,110 + 90', 'PCBSEMHRRHHH', 'LF CF 2B 1B SS C RV RF 3B P', 'Kiln 2B,Claw LF,Gaff C,Wire SS',
        'Doubt at second can exchange with a nearby support player after a chase.') }),

  C('pale-procession', 'Pale Procession', 'Undead', 'Last Rites Field',
    ['#496681', '#D8C59F', '#76634E', '#393637'], 'Membership is for life. This has never inconvenienced anyone.',
    { key: 'looseStitching', name: 'Loose Stitching', text: 'Once per half when one of your players falls, roll D6 before armor. On a 6 cancel the fall.' },
    { H: ['Bonesail', '3333323', 'Lace'], P: ['Knuckler', '3233423', 'Pin'], C: ['Grave Guard', '3324334', 'Brick'],
      R: ['Ghoul', '4343222', 'Spur'], B: ['Barrow King', '3423344', 'Wallop'], M: ['Stitcher', '3334323', 'Mitt'],
      E: ['Wight', '2323344', 'Plate'], X: ['Funeral Bell', '3334433', 'Chill'], S: ['Old Tibia', '4333434', 'Rattle'],
      L: ['Mayor Morrow', '4434334', 'Burial'] },
    { Chill: 'Once per half, after this player receives a successful throw, deny one rival within 4" the next Flash roll this play.',
      Rattle: 'Once per game after missing a scoop, put the ball on this player\'s exact point.',
      Burial: 'Once per game when a friendly player would die, downgrade the result to Broken.' },
    { A: L('The Regulars', '1,095 + 105', 'PCBHEMHHRXHP', 'CF RF 1B C 2B SS RV LF 3B P', 'Kiln 1B,Claw 1B,Resin CF,Wire SS,Cage P',
        'Ghoul\'s Spur makes it the first threat. Point Chill at a runner about to Flash.'),
      B: L('The Specialists', '1,095 + 105', 'PCBHHMMRRXHR', 'LF CF 1B RF 2B C 3B SS RV P', 'Needle 1B,Sling LF,Lens RF,Gaff 2B,Cage P',
        'Two Stitchers put Mitt on either side of second.'),
      C: L('The Headliner', '1,095 + 105', 'PCSBEHMHRHHH', 'CF 1B 2B C SS RV LF RF 3B P', 'Kiln 1B,Claw 1B,Gaff C,Wire RV,Cage P',
        'Tibia\'s Rattle turns a failed reach at first into a potential on-dot scoop next beat.') }),

  C('velvet-court', 'Velvet Court', 'Vampires', 'The Scarlet Opera',
    ['#761F34', '#E2CDBB', '#92929A', '#292128'], 'The refreshment tent is invite only. So is the refreshment.',
    { key: 'littleSip', name: 'A Little Sip', text: 'Once per half as initiator, change a final brawl total of 4 or 5 to 6. No one falls.' },
    { H: ['Retainer', '3333223', 'Brace'], P: ['Sommelier', '3233422', 'Paint'], C: ['Cupbearer', '3334333', 'Mitt'],
      R: ['Batkin', '3343332', 'Spur'], B: ['Red Count', '3433343', 'Hook'], M: ['Whisper', '3334322', 'Cut'],
      E: ['Duelist', '3333243', 'Maul'], X: ['Marquise', '4343222', 'Thirst'], S: ['Sister Claret', '4334432', 'Toast'],
      L: ['Prince Vein', '4434343', 'Feast'] },
    { Thirst: 'Once per batting half, after another runner scores, give the Marquise +1 to her next sprint this play.',
      Toast: 'Once per game immediately after a teammate catches a fly, move Claret up to 3" without the ball.',
      Feast: 'Once per game as a batter after a correct read, trade 1 point of contact for +3" carry.' },
    { A: L('The Regulars', '1,080 + 120', 'PCBHEMRXRHHH', 'LF RV 1B C CF 2B 3B SS RF P', 'Kiln 1B,Claw 1B,Resin LF,Wire SS,Cage P,Stud 3B',
        'A fast Marquise and two Batkin pressure the alleys.'),
      B: L('The Specialists', '1,110 + 90', 'PCBHHMMRRXHP', 'RF LF 1B C CF 2B 3B SS RV P', 'Needle 1B,Sling CF,Lens RF,Gaff 2B',
        'Two Whispers split the throws at short and rover.'),
      C: L('The Headliner', '1,110 + 90', 'PCBSHRMHREHH', 'SS 2B 1B C CF 3B RV LF RF P', 'Kiln 2B,Claw 2B,Gaff C,Wire SS',
        'Claret makes a free move on a catch. Set a cutoff even before the first commitment.') }),

  C('inkport-razors', 'Inkport Razors', 'Dark elves', 'Razorwake Quay',
    ['#303851', '#A494AE', '#EAE3D8', '#817976'], 'The umpire has been given a fair trial. Sentencing was last Tuesday.',
    { key: 'smugglersTurn', name: 'Smuggler\'s Turn', text: 'Once per batting half, after Hook but before Needle, turn a still-foul ray 10° toward center.' },
    { H: ['Inkhand', '3333332', 'Hook'], P: ['Eel Spinner', '3233422', 'Pin'], C: ['Mask', '3334323', 'Clamp'],
      R: ['Skiff', '3343222', 'Ghost'], B: ['Harpooner', '3433232', 'Wallop'], M: ['Lookout', '4334322', 'Spring'],
      E: ['Reaver', '3333243', 'Maul'], X: ['Night Pilot', '3334323', 'Wake'], S: ['Nix No-Name', '4343323', 'Blackmail'],
      L: ['Judge Brine', '4434323', 'Warrant'] },
    { Wake: 'Once per game after this player makes a fair line hit, shift the endpoint 2" farther along the ray.',
      Blackmail: 'Once per game after a failed tag against Nix, the tagger drops the ball on that bag.',
      Warrant: 'Once per game when guarding third with the ball, add 2 to a tag roll.' },
    { A: L('The Regulars', '1,080 + 120', 'PCBEHMRHRXHH', 'RV SS 1B RF CF C 2B 3B LF P', 'Kiln 1B,Claw RV,Resin CF,Wire SS,Cage P,Stud 3B',
        'A Skiff starts ahead of Lookout and Harpooner.'),
      B: L('The Specialists', '1,095 + 105', 'PCBHHMMRRXHR', 'LF SS RV 1B CF RF C 2B 3B P', 'Needle 1B,Sling LF,Lens RF,Gaff 2B,Cage P',
        'The two Lookouts cover opposite sides with Spring.'),
      C: L('The Headliner', '1,095 + 105', 'PCSBEHHMRHHH', '1B LF 2B C CF 3B SS RV RF P', 'Kiln 1B,Claw CF,Gaff C,Wire RV,Cage P',
        'Nix leads. A failed tag can open the next leg if the ball drops.') }),

  C('saltfen-suns', 'Saltfen Suns', 'Lizard men', 'The Sunken Crown',
    ['#216E65', '#D54E23', '#202F47', '#D09338'], 'Match postponed for seven minutes while both captains warmed up on a rock.',
    { key: 'warmStones', name: 'Warm Stones', text: 'Once per fielding half, a scoop or airborne catch that missed by one succeeds.' },
    { H: ['Scale', '3333233', 'Plate'], P: ['Spitter', '3233422', 'Paint'], C: ['Shellback', '3324344', 'Brick'],
      R: ['Skink', '3343222', 'Spur'], B: ['Sailback', '3423344', 'Hook'], M: ['Gecko', '4334322', 'Spring'],
      E: ['Marsh Bull', '2323344', 'Brace'], X: ['Deweater', '3344333', 'Molt'], S: ['Old Newt', '3434433', 'Sunbath'],
      L: ['Crown of Noon', '4434343', 'Eclipse'] },
    { Molt: 'Once per half when targeted in a brawl, move this defender 1" toward home and cancel the fight. The bell is spent.',
      Sunbath: 'Once per game after a failed start, trade the club\'s unused bell for an automatic fast start.',
      Eclipse: 'Once per game while this player fields, reduce an opposing fly by 2".' },
    { A: L('The Regulars', '1,065 + 135', 'PCBHEMHXRHHH', 'LF SS 1B C CF 2B RV RF 3B P', 'Kiln 1B,Claw 1B,Resin LF,Wire SS,Cage P,Stud 3B,Bell C',
        'Deweater reaches ahead of Gecko and Sailback. Keep the Skink in center to threaten a robbery.'),
      B: L('The Specialists', '1,095 + 105', 'PCBHMMRRRXHH', 'RF 3B SS 1B RV C LF 2B CF P', 'Needle 1B,Sling CF,Lens RF,Gaff 2B,Cage P',
        'Three Skinks and a pair of Geckos buy coverage.'),
      C: L('The Headliner', '1,090 + 110', 'PCSBEHHRRHHH', 'LF CF 1B 2B SS C RV RF 3B P', 'Kiln 1B,Claw 1B,Gaff C,Wire SS,Lens 3B',
        'Newt and Sailback give you power on the first two bags.') }),

  C('crookhorn-herd', 'Crookhorn Herd', 'Beast men', 'The Hornyard',
    ['#D39C25', '#322B25', '#845134', '#E8D2AA'], 'No goats were harmed during the singing of the anthem. The same cannot be said of the choir.',
    { key: 'headOfSteam', name: 'Head of Steam', text: 'Once per half as initiator, turn a final brawl 8 into 9.' },
    { H: ['Kid', '3332223', 'Maul'], P: ['Slingshot', '3233432', 'Pin'], C: ['Bellwether', '3324333', 'Clamp'],
      R: ['Harefoot', '3343222', 'Spur'], B: ['Longhorn', '3423344', 'Wallop'], M: ['Hound', '3334322', 'Cut'],
      E: ['Ram', '2333344', 'Plate'], X: ['Black Buck', '3433243', 'Rut'], S: ['Mother Maul', '4333344', 'Cloven'],
      L: ['Old Thunder', '4433344', 'Stampede'] },
    { Rut: 'Once per half after a teammate wins a brawl, this runner automatically passes the start sprint of this beat.',
      Cloven: 'Once per game as initiator, Mother may resolve a 6-8 as a fall for both.',
      Stampede: 'Once per game when batting, after a fair grounder, add 1 to all friendly start thresholds on beat one.' },
    { A: L('The Regulars', '1,085 + 115', 'PCBHEMHHRXHE', 'CF RF 1B C 2B SS RV LF 3B P', 'Kiln 1B,Claw 1B,Resin CF,Wire SS,Cage P,Patch C',
        'Harefoot runs ahead of Black Buck. Pick the fight with the front runner so Rut can launch the Buck.'),
      B: L('The Specialists', '1,105 + 95', 'PCBHBMRRRXHH', 'RV LF RF 1B 3B C CF 2B SS P', 'Bell 1B,Sling LF,Lens RF,Gaff 2B,Cage P',
        'Two Longhorns and three Harefeet give up a second Hound for more batting pressure.'),
      C: L('The Headliner', '1,095 + 105', 'PCSBEMHHRHHH', 'CF 1B 2B C 3B SS RV LF RF P', 'Kiln 1B,Claw 1B,Gaff C,Wire RV,Cage P',
        'Mother Maul dares the guard to share a bag.') }),

  C('belfry-works', 'Belfry Works', 'Golems', 'The Brass Inning',
    ['#26364C', '#AB643E', '#688D81', '#BEA47B'], 'Our last substitution required a permit, a derrick and a clear stretch of canal.',
    { key: 'telescopicFingers', name: 'Telescopic Fingers', text: 'Once per fielding half, increase a Fetch pickup radius from 1" to 2" after movement.' },
    { H: ['Brickling', '3323334', 'Plate'], P: ['Torsion Arm', '3223434', 'Paint'], C: ['Bell Diver', '3324334', 'Brick'],
      R: ['Wheeljack', '3343233', 'Ghost'], B: ['Stone Mallet', '3423344', 'Wallop'], M: ['Surveyor', '3324333', 'Mitt'],
      E: ['Buttress', '2323344', 'Brace'], X: ['Clock Tower', '4323434', 'Clock'], S: ['Unit Thirteen', '3434344', 'Recast'],
      L: ['The Foundry', '4433434', 'Quake'] },
    { Clock: 'Once per half as the support mover on beat two, move one additional inch.',
      Recast: 'Once per game when this player\'s armor breaks, reroll both armor dice. Keep the second pair.',
      Quake: 'Once per game after making a catch, move one other empty-handed defender up to 3".' },
    { A: L('The Regulars', '1,065 + 135', 'PCBEHMXHRHHH', 'CF RV 1B C 2B 3B SS LF RF P', 'Kiln 1B,Claw CF,Resin LF,Wire SS,Cage P,Stud 3B,Bell C',
        'Wheeljack reaches before the Tower. The Surveyor handles the actual throw with Wire.'),
      B: L('The Specialists', '1,110 + 90', 'PCBHXMMRRHHP', 'LF 3B 1B C CF 2B SS RV RF P', 'Needle 1B,Sling CF,Lens RF,Gaff 2B',
        'Two Wheeljacks keep the deep half mobile.'),
      C: L('The Headliner', '1,095 + 105', 'PCBSEMHHRHHH', 'CF 2B 1B C 3B SS RV LF RF P', 'Kiln 2B,Claw CF,Gaff C,Wire SS,Cage P',
        'Thirteen and the Mallet hold second and first. Recast makes an attack into the star less attractive.') }),
];

export const CLUB_BY_KEY = Object.fromEntries(CLUBS.map((c) => [c.key, c]));

const STAT_KEYS = ['B', 'P', 'S', 'G', 'A', 'F', 'H'];
let uid = 1;

/** Build a playable team (12 players, ten starters, batting order, gear) from a printed lineup. */
export function buildTeam(clubKey, lineupKey = 'A') {
  const club = CLUB_BY_KEY[clubKey];
  const lu = club.lineups[lineupKey];
  const slots = [...POSTS, 'D1', 'D2'];
  const counts = {};
  const players = slots.map((slot, i) => {
    const code = lu.posts[i];
    const [name, stats, skill] = club.roster[code];
    counts[code] = (counts[code] || 0) + 1;
    const p = {
      id: uid++, club: clubKey, code, baseName: name, name, skill, jersey: slot,
      post: POSTS.includes(slot) ? slot : null, slot: -1, gear: [], status: 'ok',
      usedGame: {}, usedHalf: {}, sprite: `${clubKey}/${code}`, local: false,
    };
    STAT_KEYS.forEach((k, j) => { p[k] = +stats[j]; });
    return p;
  });
  // number duplicate contracts so the log can tell them apart
  const seen = {};
  for (const p of players) {
    if (counts[p.code] > 1) { seen[p.code] = (seen[p.code] || 0) + 1; p.name = `${p.baseName} ${['I', 'II', 'III', 'IV', 'V', 'VI'][seen[p.code] - 1]}`; }
  }
  const byJersey = Object.fromEntries(players.map((p) => [p.jersey, p]));
  for (const k of lu.kit.split(',')) {
    const [item, post] = k.trim().split(' ');
    if (byJersey[post] && GEAR[item]) byJersey[post].gear.push(item);
  }
  const order = lu.bats.split(' ').map((post, i) => { byJersey[post].slot = i; return byJersey[post]; });
  return {
    club, lineupKey, lineup: lu, players, order, pointer: 0,
    bench: players.filter((p) => !p.post), usedHalf: {}, usedGame: {}, localCount: 0,
  };
}

export function makeLocal(team) {
  team.localCount++;
  const p = {
    id: uid++, club: team.club.key, code: 'H', baseName: 'Local', name: `Local #${team.localCount}`, skill: null,
    jersey: `L${team.localCount}`, post: null, slot: -1, gear: [], status: 'ok', usedGame: {}, usedHalf: {},
    sprite: `${team.club.key}/H`, local: true, B: 2, P: 2, S: 2, G: 2, A: 2, F: 2, H: 2,
  };
  team.players.push(p);
  return p;
}
