# Gallows Diamond

Fantasy baseball on a tabletop. Twelve clubs, ten fielders a side, three innings, real inches, and two brass bells for when the argument turns physical.

This is the video game version of the tabletop rules. It plays the same game you would play with miniatures, a tape measure and a handful of D6, so the tutorial teaches both.

## Play it

**https://agilancer.github.io/gallows/** in any current browser, on a computer, tablet or phone.

To run it on your own machine:

```
npm install
npm run dev
```

Then open http://localhost:5188. Opening `index.html` by double-clicking it does not work, because browsers only load games like this from a web server.

There is no build step. GitHub Pages serves `main` exactly as it is, so a merge to `main` is a release. The one bundled file is `lib/vendor.js` (three.js with its glTF loader, and cannon-es). Rebuild it with `npm run vendor` after updating either one.

## Modes

- **Learn to play.** Eight lessons with scripted dice. Each step also says what to do at a real table.
- **Player v CPU.** Pick both clubs, then coach the visitor or the home side.
- **Player v Player.** Two coaches share one screen. Secret pitches get a look-away prompt.
- **CPU v CPU.** Watch.

Matches are played in a 3D model of the home club's park, filled with its own supporters, who cheer when things happen. Options can switch to the painted boards, which are lighter on old phones. The painted board also stands in if a park fails to load. Every club has three lineups from the Teams book.

## Controls

| Input | Does |
|---|---|
| Click or tap | Choose an action, a fielder, or a spot on the field |
| Left and right arrows | Aim a swing |
| 1, 2, 3 | Pick or guess a pitch |
| Hold Space | Fast forward |
| Right-drag, scroll, double-click | Turn the table, zoom, reset the view |
| Esc | Pause and options |

By default your skills and club rules fire when they help. Options can make the game ask every time.

## What is in, and what is not

In: the full match rules, all 12 clubs and their rules, skills, gear, shifts, the pitch duel, drift, forces, tags, brawls, armor, injuries, bells, the debtor, optional steals and the shootout.

Not in yet: Legends, park fixtures and special balls, hit and run, fatigue, and league or cup play.

## Layout

| Path | Holds |
|---|---|
| `src/engine` | Headless rules engine and CPU coach. No graphics. |
| `src/data/teams.js` | Clubs, rosters, lineups, skills, gear |
| `src/render` | Table, 3D parks (`park3d.js`), painted boards, miniatures, dice, diagrams |
| `src/director.js` | Turns engine events into cameras, motion and sound |
| `src/ui` | Scoreboard, coach controls, tutorial, and the menu screens (`screens.js`) |
| `src/menus.css` | Look of the title, club select, lessons, splash, pause and end card, and the in-match skin |
| `assets` | Images, sounds, fonts, the logo, club portraits in `assets/clubs`, and the 3D parks in `assets/stadiums-3d` |
| `lib/vendor.js` | Bundled three.js and cannon-es, built from `tools/vendor.js` |
| `tools/sim.mjs` | Plays headless CPU games and checks the rules hold (`npm run sim`) |
| `tools/build_assets.py` | Rebuilds the web images from the original art zips. It does not make the 3D parks |
| `tools/build_menu_art.py` | Rebuilds the logo and the club select portraits from the player zip and the logo PNG |
| `docs/STADIUM_3D_HANDOFF.md` | How the 3D parks are built and wired in |

Sound sources and licences are in [CREDITS.md](CREDITS.md).
