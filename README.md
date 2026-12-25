# my-90s-tokyo-racer

A driving game in 1990s Tokyo that should look as if somebody filmed it back then. What is here so far is **Night Tape**: you turn the key in an underground garage, and then it is a night on four expressways in a car with some weight to it, some of it in the rain, filmed by whoever sits next to you. It is about the driving. There is no race, no menu, and nothing to win.

![Four roads on tape: the Inner Loop with the red tower ahead, the bridge on the Bayshore, neon in Shinjuku from the car behind, and the works along the Yokohane](docs/four-roads.jpg)

## Play it

On [52in1](https://52in1.com/#/g/night-tape), alone or with friends, or open `demo/night-tape.html` from this folder: it is one file that loads nothing from anywhere else. It needs WebGPU, so an up-to-date Chrome or Edge on a computer with a graphics card. The picture fills the window, whatever shape that has, and the game speaks ten languages.

### The dashboard is the menu

![The cockpit in the garage before the engine starts: the radio, the dials and the switches in the middle, the key with its tag, and a gloved hand on the dial for the weather](docs/dashboard.jpg)

You begin in the garage with the engine off, and what you see is what there is to set: the radio, a dial for the camera (camcorder, 16 mm film, none), one for the sound, one for how much the camera shakes, switches for steering help, vibration, filming from the car behind and the full screen, and the gear lever. The radio's right knob tunes in a language, and the two small dials beside the clock are the weather and the wipers. The driver's hand shows where you are. Turn the key, the shutter goes up, the tape is wound on, and you are on the road.

Pause, and the tape is held: the same dashboard is there. The car's book, on the left, says what every button does.

| | Keys and mouse | Controller | Touch |
|---|---|---|---|
| On the dashboard | arrows, Enter, Q and E to turn; or the mouse and its wheel | cross or stick, ✕, L1 and R1 to turn | tap; drag a dial |
| Steer, gas, brake | WASD or the arrows; Space brakes too | left stick, R2, L2 | slide one finger: sideways, up, down |
| Turn your head, as far round as the rear window | drag with the mouse | right stick | slide a second finger |
| A gear down, a gear up. From then on you do the shifting | Q, E | L1, R1 | the lever |
| Let the gearbox do it again | G | cross down | the lever |
| Pause, with the dashboard | Esc or P | Options | tap the dashboard |
| Take the tape out, and put it back | T | Create | ⏏ on the radio |
| Radio | R | cross up | the radio |
| Wipers: off, by themselves, slow, fast | X | press the right stick | the dial on the right of the clock |
| Camcorder, 16 mm film, no camera | 1, 2, 3 | □ goes round | the left dial |
| Film from the car behind, or from inside | V | △ | the third switch |
| Film the speedometer, while held | C | press the left stick | |
| Zoom; sound, full screen, frame rate | wheel; M, F, I | | |

On an Xbox controller the prompts say A, LT and so on. The car drives itself until you take over, and again when you let go of everything. To back up, stay on the brake once you have stopped. Close the page in the middle of a drive, and the tape is still in the camera the next time.

![The same instant through the three cameras: a camcorder, 16 mm film, and no camera at all](docs/three-cameras.jpg)

*One instant through the three cameras: camcorder, 16 mm film, and none. The scene is the same plain 3D each time.*

### When it rains

![Four pictures in the rain: a street of neon drawn out in the wet road, a truck in its own spray on the bridge, the works along the Yokohane, and the same rain on 16 mm film](docs/rain.jpg)

Showers come and go, and the first one of your first night begins after a minute or so. The road turns into a mirror for everything that shines, you need a good third more of it to stop, and at speed the car swims on deep puddles. Everybody else drives a little slower and leaves more room. In the tunnels it is dry, and quiet. The wipers look after themselves until you do it.

The dial on the left of the clock decides: dry, changing, or rain, at once and also while the tape is held.

### Where to go

![The four roads from above, one way each: the Inner Loop, the Bayshore over the bridge and under the harbour, Shinjuku between the towers, and the Yokohane past the works](docs/map.svg)

Where a road splits, **the left lane is the one that leaves**. Signs tell you 800 and 400 metres before, and once more over the split itself.

### What the tape is for

Nobody keeps a score while you drive. When something is worth finding again, quiet or loud, the camcorder flashes an index mark and moves on. Take the tape out and it is all on the card in the box, in a line each and in your language: room you made for a taxi, a tunnel on one breath, a slide you caught, a wall you didn't, wipers nobody had told that the rain was over. Doing something new counts for more than doing it again, and both ways of driving make a good tape. The road notices as well: people thank you or use their horn, and the other coupe that is out tonight settles down next to you, or decides it has seen enough.

### With others

[52in1](https://52in1.com) brings up to four people together, each on their own machine. Everybody drives the same night, through the same showers, with the others see-through on the road or not there at all, and the tape with the most moments is the one to watch. Or it deals one of fifteen short jobs, from ten seconds (find the red tower, slide sideways, stop at the barrels) to ten minutes.

You can try the jobs without it: add `#play=all` to the address of the page, or `#play=` and a name from `demo/src/rounds.json`.

## Work on it

Needs [Node](https://nodejs.org); 24 is what it is checked on.

```sh
cd demo
npm ci
npm run build    # src/ -> night-tape.html

# once, for the check and for the tools that use a browser
npx playwright-core install chromium-headless-shell

npm run check    # does the page start, draw with every camera and at every shape, and do what every button says?
npm test         # does the car drive like one, on a dry road and on a wet one, does a night go by without anybody hitting
                 # anything, can the jobs be done, and are all the words there?
```

Commit `night-tape.html` together with the source it was built from.

| Where | What |
|---|---|
| `demo/src/` | the source, on three.js. The folder is called `demo` because that is what it once was |
| `demo/src/lines.json`, `translations/` | every word players read, and the nine translations |
| `demo/night-tape.html` | the built page. `npm run build` writes it; never edit it |
| `demo/tools/` | take pictures, films and sound recordings of it. Each file starts with how to use it |
| `demo/NOTES.md` | how a picture is made, what mattered most, and the traps. Read it before changing the look |
| `reference/` | the stills the look was measured against. **Not in git:** they come from other people's videos and show real people, so they stay on the owner's computer |

## Where it stands

- **Speed:** on an RTX 3060 Ti it held 60 pictures a second with all 16 exposures in each, at 7 to 9 ms a picture (2026-12-24). That was with one road, the old cars and a picture of 4:3. Drawn in software, a picture of the same shape takes about as long as before the garage and the dashboard came; one that fills a 16:9 window has a third more dots, and takes a third longer.
- **On a phone:** on a Samsung Galaxy S25 it ran smoothly from 52in1, and the touch controls worked (2026-12-24).
- **Not tried yet:** the rain on a phone, where it costs a little more to draw than a dry night, 6 to 9% in software; the garage and everything after it on a computer's graphics card, a real controller (a DualSense's triggers and light bar least of all), an iPhone, and Safari or Firefox. Nobody has said how it sounds through speakers. The steering was tuned with modelled drivers, and so were the short jobs. No native speaker has read the translations.
- **Still open**, as [the notes](demo/NOTES.md#what-it-doesnt-answer) say: people, daylight, shadows.

## Whose work is inside

[three.js](https://threejs.org) (MIT), and a subset of Noto Sans JP for the signs (SIL Open Font License 1.1, [demo/src/OFL.txt](demo/src/OFL.txt)). For sessions, [52in1's client](https://52in1.com/lib/hub/session.js) is in it unchanged (MIT, [demo/src/aihub/LICENSE.txt](demo/src/aihub/LICENSE.txt)). All three notices travel inside the built page, and `lang.js` follows the example in its language guide. Everything else was made for this project.
