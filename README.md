# my-90s-tokyo-racer

A street-racing game in 1990s Tokyo that should look as if somebody filmed it back then. The game isn't started yet. What is here is **Night tape**, the demo that shows the look works.

![The same instant through the demo's three cameras: a camcorder, 16 mm film, and no camera at all](docs/three-cameras.jpg)

*One instant through the demo's three cameras: camcorder, 16 mm film, and none. The scene is the same plain 3D each time.*

## Play the demo

On [52in1's Lab](https://52in1.com/lab#/g/night-tape), or open `demo/night-tape.html` from this folder: it is one file that loads nothing from anywhere else. It needs WebGPU, so an up-to-date Chrome or Edge on a computer with a graphics card.

It drives itself until you take the wheel.

| | |
|---|---|
| WASD or the arrows, Space | drive; Space brakes |
| 1, 2, 3 | camcorder, 16 mm film, no camera |
| V | film from the car behind, or from inside |
| C, held | film the speedometer |
| Scroll | zoom |
| M, F, I | sound, full screen, frame rate |

A controller works too, and so does touch: left or right side to steer, two fingers to brake.

## Work on it

Needs [Node](https://nodejs.org); 24 is what it is checked on.

```sh
cd demo
npm ci
npm run build                                          # src/ -> night-tape.html
npx playwright-core install chromium-headless-shell    # once, for the check and for the tools that use a browser
npm run check                                          # does the page start and draw, with every camera?
```

GitHub does the same after every push, and fails if `night-tape.html` isn't what `src/` builds. Commit both together.

| | |
|---|---|
| `demo/src/` | the demo's source, on three.js |
| `demo/night-tape.html` | the built page. `npm run build` writes it; never edit it |
| `demo/tools/` | take pictures, films and sound recordings of the demo. Each file starts with how to use it |
| `demo/NOTES.md` | how a picture is made, what mattered most, and the traps. Read it before changing the look |
| `reference/` | the stills the look was measured against. **Not in git:** they come from other people's videos and show real people, so they stay on the owner's computer |

## Where it stands

- **Speed:** on an RTX 3060 Ti it holds 60 pictures a second with all 16 exposures in each (2026-12-24).
- **Not tried yet:** a real phone, Safari, Firefox, and the sound through speakers.
- **Known fault:** filmed from the car behind, the picture sometimes goes black for a few seconds, because the rival can drive through that car ([NOTES.md](demo/NOTES.md#what-it-doesnt-answer)).
- **For the game itself**, that same section of the notes lists what the demo leaves open: people, daylight, shadows, and a design that holds more than one road.

## Whose work is inside

[three.js](https://threejs.org) (MIT), and a subset of Noto Sans JP for the signs (SIL Open Font License 1.1, [demo/src/OFL.txt](demo/src/OFL.txt)). Both notices travel inside the built page. Everything else was made for this project.
