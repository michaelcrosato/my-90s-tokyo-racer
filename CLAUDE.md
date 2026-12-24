# Working in this repo

A street-racing game in 1990s Tokyo that should look filmed, not rendered. So far there is only `demo/`, which proves the look; the game isn't started. `README.md` says how to run and build it. `demo/NOTES.md` says how the picture is made and what went wrong on the way: read it before changing the look.

## Rules

- **`reference/` never goes into git.** Its stills come from other people's videos and show real people, and this repository is public. Git ignores the folder: don't force it, and don't put a still, a crop or a copy anywhere else in the repo. It is only on the owner's computer, so a fresh clone doesn't have it. Pictures the demo itself makes are fine.
- **No keys, accounts or private paths** either.
- **Change `demo/src/`, never `demo/night-tape.html`.** `npm run build` writes that page. Commit both together.
- **Measure the look, don't trust your eye.** Compare the same spots in a still and in the demo, in numbers (NOTES, *What mattered most*). The first versions looked right and were twice too bright.
- **Everything is made by code**: no outside models, photos or sounds. What does come from others brings its licence along (`demo/src/OFL.txt`, and the notices in the built page).
- Work on `main`, and push each finished change.

## Checks

In `demo/`: `npm run build`, then `npm run check`. It opens the page, draws with all three cameras and once over the back seat, and fails on an error in the console or a picture without lamps in it. It uses the graphics card if it can reach one, and software if not. After a change to the look, also look at a picture (`tools/shot.mjs`, or `tools/car.mjs` for one car from any side) and at a few seconds in motion (`tools/film.mjs`).

A Claude Code cloud session is ready for this from the start: `.claude/hooks/session-start.sh` installs the packages, puts Node 24 first and points `CHROME` at the browser that is already there, so there is no browser to download.

## The copy on 52in1

The demo is in the Lab at https://52in1.com/lab#/g/night-tape, as `games/night-tape.html` in the owner's private repository `52in1`, whose own `CLAUDE.md` has the rules there. It is a copy: a push here doesn't change it. To update it, when the owner asks:

1. Build and check here, and push.
2. On 52in1's newest `main`, replace `games/night-tape.html` with the new page. If it looks different now, take its three pictures again (`covers/night-tape/`, from the running demo, with nothing over the picture).
3. Its details are the `night-tape` entry in `data/overrides.json`: change what is no longer true.
4. Add the line for players to its `PATCH-NOTES.md`, run its tests and push.
5. Look at the live page before calling it done. The check `Workers Builds` also says success when a newer push overtook yours: then nothing was deployed yet, and the newer one's build brings it, about ten minutes later.
