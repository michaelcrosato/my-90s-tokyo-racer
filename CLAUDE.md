# Working in this repo

A driving game in 1990s Tokyo that should look filmed, not rendered. The game is Night Tape, and it lives in `demo/`, which is what it once was: a garage with a dashboard that is the menu, four expressways at night, a car with weight, and a tape that remembers the drive. `README.md` says how to run and build it. `demo/NOTES.md` says how the picture is made and what went wrong on the way: read it before changing the look.

## Rules

- **`reference/` never goes into git.** Its stills come from other people's videos and show real people, and this repository is public. Git ignores the folder: don't force it, and don't put a still, a crop or a copy anywhere else in the repo. It is only on the owner's computer, so a fresh clone doesn't have it. Pictures the demo itself makes are fine.
- **No keys, accounts or private paths** either.
- **Change `demo/src/`, never `demo/night-tape.html`.** `npm run build` writes that page. Commit both together.
- **Measure the look, don't trust your eye.** Compare the same spots in a still and in the demo, in numbers (NOTES, *What mattered most*). The first versions looked right and were twice too bright.
- **It is about driving, not racing.** The owner wants cruising: no race, no opponent to beat, no score, points or messages on the screen while driving, apart from the camcorder's own `INDEX`. What the tape remembers is only read once it is taken out. Music stays off until somebody switches the radio on.
- **No menu.** It starts and stays in the cockpit, and what you see is what there is to use: a setting is a thing on the dashboard (`THINGS` in `demo/src/panel.js`), a prompt is what the video deck writes. No HTML buttons over the picture; only the tape's card and the car's book are pages.
- **The picture fills the window at every shape,** and every control works with a controller, with keys and a mouse, and by touch.
- **Every word players read goes into `demo/src/lines.json`**, as a whole sentence, and into all nine files in `demo/src/translations/`.
- **With others only what 52in1's session protocol calls parallel, ghost and challenges:** no split screen, no versus, no shared world.
- **Everything is made by code**: no outside models, photos or sounds. What does come from others brings its licence along (`demo/src/OFL.txt`, `demo/src/aihub/`, and the notices in the built page).
- Work on `main`, and push each finished change.

## Checks

In `demo/`: `npm run build`, then `npm run check` (about a minute) and `npm test` (half of that). The check opens the page, draws with all three cameras, over the back seat, in the rain, in the garage and upright, tries every control, and fails on an error in the console or a picture without lamps in it. It uses the graphics card if it can reach one, and software if not. The tests need no picture: the words in ten languages, a road test of the car against figures of the time, a night in fast forward in which nobody may hit anything, the same on a wet road, and the short jobs, which nobody may win asleep. After a change to `together.js` or `rounds.js`, or to 52in1's session client (`demo/src/aihub/session.js` is a copy of its `lib/hub/session.js`), also run the hub's own test (`scripts/hub-check.mjs` in 52in1) on `.build/night-tape.blind.html`. After a change to the roads, also run `node tools/map.mjs`. After a change to the look, also look at a picture (`tools/shot.mjs`, or `tools/car.mjs` for one car from any side) and at a few seconds in motion (`tools/film.mjs`).

A Claude Code cloud session is ready for this from the start: `.claude/hooks/session-start.sh` installs the packages, puts Node 24 first and points `CHROME` at the browser that is already there, so there is no browser to download.

## The copy on 52in1

The game is on the wall at https://52in1.com/#/g/night-tape, as `games/night-tape.html` in the owner's private repository `52in1`, whose own `CLAUDE.md` has the rules there. It came out of the Lab on 2026-12-24. It is a copy: a push here doesn't change it. Every finished version goes to `main` here and then there; the owner has said yes to that once and for all ("Always", 2026-12-24):

1. Build and check here, and push.
2. On 52in1's newest `main`, replace `games/night-tape.html` with the new page. If it looks different now, take its three pictures again (`covers/night-tape/`, 640 × 480, from the running game): first the opening view, the only one on its card, then two from the road.
3. Its details are in the page's own head: `demo/src/hub.json` and `demo/src/rounds.json` here, written the way 52in1's `lib/hub/catalogue.md` says. `node lib/hub/catalogue-check.mjs` there reads them. The entry in its `data/overrides.json` wins over them, so it holds nothing but the day of the change. `hub:model` and `hub:effort`, which say what AI wrote the game, are the owner's word (2026-12-24): change them only on the owner's word.
4. Add the line for players to its `PATCH-NOTES.md`, run its tests and push.
5. Look at the live page before calling it done. The check `Workers Builds` also says success when a newer push overtook yours: then nothing was deployed yet, and the newer one's build brings it, about ten minutes later.
