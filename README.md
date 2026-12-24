# my-90s-tokyo-racer

A street-racing game in 1990s Tokyo that should look as if somebody filmed it back then. The game isn't started yet. What is here is **Night tape**, the demo that shows the look works.

![The same instant through the demo's three cameras: a camcorder, 16 mm film, and no camera at all](docs/three-cameras.jpg)

*One instant through the demo's three cameras: camcorder, 16 mm film, and none. The scene is the same plain 3D each time.*

## Play the demo

On [52in1's Lab](https://52in1.com/lab#/g/night-tape), or open `demo/night-tape.html` from this folder: it is one file that loads nothing from anywhere else. It needs WebGPU, so an up-to-date Chrome or Edge on a computer with a graphics card.

It drives itself until you take the wheel.

| Key | What it does |
|---|---|
| WASD or the arrows, Space | drive; Space brakes |
| 1, 2, 3 | camcorder, 16 mm film, no camera |
| V | film from the car behind, or from inside |
| C, held | film the speedometer |
| Scroll | zoom |
| M, F, I | sound, full screen, frame rate |

A controller works too, and its right stick turns your head, as far round as the rear window. So does touch: left or right side to steer, two fingers to brake.

## Work on it

Needs [Node](https://nodejs.org); 24 is what it is checked on.

```sh
cd demo
npm ci
npm run build    # src/ -> night-tape.html

# once, for the check and for the tools that use a browser
npx playwright-core install chromium-headless-shell

npm run check    # does the page start and draw, with every camera?
```

Commit `night-tape.html` together with the source it was built from.

| Where | What |
|---|---|
| `demo/src/` | the demo's source, on three.js |
| `demo/night-tape.html` | the built page. `npm run build` writes it; never edit it |
| `demo/tools/` | take pictures, films and sound recordings of the demo. Each file starts with how to use it |
| `demo/NOTES.md` | how a picture is made, what mattered most, and the traps. Read it before changing the look |
| `reference/` | the stills the look was measured against. **Not in git:** they come from other people's videos and show real people, so they stay on the owner's computer |

## Where it stands

- **Speed:** on an RTX 3060 Ti it held 60 pictures a second with all 16 exposures in each (2026-12-24). That was before the cars were rebuilt. Drawn in software, the new ones cost nothing extra on an open road, and 15 to 40% more with three of them right in front of you.
- **Not tried yet:** the new cars on a real graphics card, the right stick of a real controller, a real phone, Safari, Firefox, and the sound through speakers.
- **For the game itself**, that same section of the notes lists what the demo leaves open: people, daylight, shadows, and a design that holds more than one road.

## Whose work is inside

[three.js](https://threejs.org) (MIT), and a subset of Noto Sans JP for the signs (SIL Open Font License 1.1, [demo/src/OFL.txt](demo/src/OFL.txt)). Both notices travel inside the built page. Everything else was made for this project.
