# my-90s-tokyo-racer

A driving game in 1990s Tokyo that should look as if somebody filmed it back then. What is here so far is **Night tape**: a night on four expressways in a car with some weight to it, filmed by whoever sits next to you. It is about the driving. There is no race, and nothing to win.

![Four roads on tape: the Inner Loop with the red tower ahead, the bridge on the Bayshore, neon in Shinjuku from the car behind, and the works along the Yokohane](docs/four-roads.jpg)

## Play the demo

On [52in1's Lab](https://52in1.com/lab#/g/night-tape), or open `demo/night-tape.html` from this folder: it is one file that loads nothing from anywhere else. It needs WebGPU, so an up-to-date Chrome or Edge on a computer with a graphics card.

It drives itself until you take the wheel, and again when you let go of everything.

| | Keys | Controller |
|---|---|---|
| Steer, gas, brake | WASD or the arrows; Space brakes too | left stick, right trigger, left trigger |
| Turn your head, as far round as the rear window | | right stick |
| A gear down, a gear up. From then on you do the shifting | Q, E | LB, RB |
| Let the gearbox do it again | G | d-pad down |
| Take the tape out, and put it back | T | Back |
| Car radio | R | d-pad up |
| Camcorder, 16 mm film, no camera | 1, 2, 3 | X goes round |
| Film from the car behind, or from inside | V | Y |
| Film the speedometer, while held | C | press the left stick |
| Zoom; sound, full screen, frame rate | scroll; M, F, I | |

With touch: left or right side to steer, two fingers to brake. To back up, stay on the brake once you have stopped.

![The same instant through the demo's three cameras: a camcorder, 16 mm film, and no camera at all](docs/three-cameras.jpg)

*One instant through the three cameras: camcorder, 16 mm film, and none. The scene is the same plain 3D each time.*

### Where to go

![The four roads from above, one way each: the Inner Loop, the Bayshore over the bridge and under the harbour, Shinjuku between the towers, and the Yokohane past the works](docs/map.svg)

Where a road splits, **the left lane is the one that leaves**. Signs tell you 800 and 400 metres before, and once more over the split itself.

### What the tape is for

Nobody keeps a score while you drive. When something is worth finding again, quiet or loud, the camcorder flashes an index mark and moves on. Take the tape out and it is all on the card in the box, in a line each: room you made for a taxi, a tunnel on one breath, a slide you caught, a wall you didn't. Doing something new counts for more than doing it again, and both ways of driving make a good tape. The road notices as well: people thank you or use their horn, and the other coupe that is out tonight settles down next to you, or decides it has seen enough.

## Work on it

Needs [Node](https://nodejs.org); 24 is what it is checked on.

```sh
cd demo
npm ci
npm run build    # src/ -> night-tape.html

# once, for the check and for the tools that use a browser
npx playwright-core install chromium-headless-shell

npm run check    # does the page start and draw, with every camera?
npm test         # does the car drive like one, and does a night go by without anybody hitting anything?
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

- **Speed:** on an RTX 3060 Ti it held 60 pictures a second with all 16 exposures in each, at 7 to 9 ms a picture (2026-12-24). That was with one road and the old cars. Drawn in software, the open stretches of the Inner Loop now take 15 to 20% longer, its tunnels no longer, and the new roads no more than the old one did.
- **Not tried yet:** any of this on a real graphics card or with a real controller (the steering was tuned with modelled drivers), a real phone, Safari, Firefox, and the sound and the radio through speakers.
- **For the game itself**, [the notes](demo/NOTES.md#what-it-doesnt-answer) list what is still open: people, daylight, shadows.

## Whose work is inside

[three.js](https://threejs.org) (MIT), and a subset of Noto Sans JP for the signs (SIL Open Font License 1.1, [demo/src/OFL.txt](demo/src/OFL.txt)). Both notices travel inside the built page. Everything else was made for this project.
