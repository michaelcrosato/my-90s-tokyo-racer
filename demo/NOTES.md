# The demo: one night road, filmed by an old camcorder

A proof that a game can look like the stills in `reference/`. Open `night-tape.html` in Chrome. It drives itself until you touch the arrow keys. The buttons switch between camcorder, 16 mm film and no camera at all. Compare those: the 3D is plain (98,490 vertices for the road and city, no outside models, photos or sounds), and most of the realism comes from the simulated camera.

`npm install && npm run build` builds it from `src/`, on three.js 0.188.

## How a picture is made

1. **The person filming** (`sim.js`, `operate`): turns to the action late, never holds still, zooms, loses focus, sometimes films the speedometer. A bump or a crash shakes the camera and the tape.
2. **Exposures** (`camera.js`, `shoot`): the scene is drawn up to 16 times per field, each at its own moment while the shutter is open and through its own point of the lens. All of them go into one texture in a single pass (`THREE.ArrayCamera`) and are averaged. That gives motion blur, focus blur and antialiasing in one go. It's affordable because a field is only 720 × 240.
3. **Light** (`shade.js`): real units, lamps in candela and surfaces in cd/m². Headlights have a sharp upper edge. Paint, signs and plates throw light back to where it came from. Lacquer, glass and chrome mirror every lamp, sharply, wherever the ray they send on passes it.
4. **Lens and sensor** (`camera.js`): distortion, colour fringes, glare, streaks from a wiped windscreen, vertical smear, exposure that reacts late, noise that grows with gain, highlights that clip, colour that fades in the dark.
5. **Tape**: about 3 MHz for brightness and a sixth of that for colour, ringing edges, jittering lines, dropouts, a torn bottom line. Then two fields, a sixtieth of a second apart, are woven into one picture.
6. **Sound** (`audio.js`): all synthesised, then recorded through a small microphone with a pumping level, little bass, little treble and hiss.

16 mm film uses the same scene with a 1/48 s shutter at 24 frames, then grain, glare, gate weave and scratches.

## The cars

`cars.js` makes them, `cabin.js` the inside of your own, both with the tools in `shapes.js`. A coupe (you and your rival), a saloon and a truck, about 20,000 points each, and a plain version of each with a tenth of that for anything more than 24 m away.

- **A body** is one skin over a rounded outline. Curves say how far it stands out at each height, on the sides, at the back and at the nose, and how high its shoulder runs. Change the numbers in `RACER` and you have another car.
- **Everything on it is laid on by touch:** `touch` finds where a straight line from outside meets the skin. The gaps round the doors, lamps, plates and handles all go on that way, so they follow the shape when it changes.
- **`settle` darkens** what sees little of the sky: arches, corners, the underside. It goes into the points once, while loading.
- **Glass** lets some of the exposures straight through and shows the reflection in the others. Averaged, that is transparency, and nothing has to be sorted. It needs several exposures, so with one or two it looks like a mesh.
- **Variants:** a part with `only: 1` is there on variant 1 alone. That is how one saloon is both a taxi and somebody's private car.
- **Who gets the detailed model** is decided for every picture in `table` (`sim.js`), and goes to the shader as a list of slots.

`src/jp.woff2` holds only the characters that are used. For more: Google's `NotoSansJP[wght].ttf`, set to weight 700 with fonttools and cut down to the old characters plus the new ones.

## What mattered most

- **Measuring instead of judging by eye.** The first versions looked good to me and were about twice as bright as the stills, with about twice the noise. Comparing the same spots fixed it (brightness from 0 to 255):

  | | Tokyo still | Demo, tunnel |
  |---|---|---|
  | Road ahead | 58 | 62 |
  | Wall | 35 | 33 |
  | Ceiling | 22 | 28 |
  | Dashboard | 26 | 31 |

  In the racing stills, 72 to 73% of the picture is under 40. In the demo it's 54 to 67%, and it holds slightly more detail than they do, so it could still go darker and softer.
- Lamps that burn out and smear while everything else stays almost black.
- Something dark close to the lens, with reflections running over it.
- A person behind the camera, with habits.

## Traps

- `pow(x, 2.0)` can be NaN when x is negative, depending on the driver. Multiply instead.
- Half-float textures end at 65,504. One lamp above that turned into a black dot in the middle of its own glare. Clamp before writing.
- three.js bakes the number of cameras in an `ArrayCamera` into every shader. The demo always has 16 and switches some off with `layers`, so it can change the number of exposures without recompiling.
- Lights without shadows shine through walls. Oncoming headlights lit our side of the median and the inside of the tunnel until I masked them by hand.
- `navigator.getGamepads()` can throw inside a locked-down frame.
- Hidden buttons still catch touches.
- After `discard` a shader runs on to its end, and all the light on that pixel is worked out for nothing. `return` as well.
- three.js makes a new shader when the `count` of a mesh goes from many to one. The plain cars are therefore never fewer than two.
- Rows of points squeezed together over a wheel arch wrinkle the paint above it. They keep their height now and stop at the edge, and the sides take their normals from the formula, not from the mesh.
- What a headlight does to the flat tail of the car in front is right, and burns it out all the same. Cars get 40% of it.

## Testing without a graphics card

- Chrome needs all of these: `--enable-unsafe-webgpu --enable-features=Vulkan --use-webgpu-adapter=swiftshader --use-vulkan=swiftshader --use-angle=swiftshader`. With fewer, it finds an adapter that dies later. `tools/shot.mjs` takes pictures this way.
- **About five times faster:** Dawn, Chrome's WebGPU engine, running in Node on Mesa's software driver, with no browser (`tools/stage.mjs`, `tools/film.mjs`). A field with 8 exposures took about 2 seconds instead of 9 on two CPU cores. It's also a second driver, so it catches shaders that only work by luck on the first.
- `tools/hear.mjs` records the sound to a file, faster than real time. Check levels and a spectrogram.
- `tools/car.mjs` walks round one car.
- `npm run check` opens the built page, draws with each camera and once over the back seat, and fails on an error in the console or a picture without lamps in it.

With a card, the same tools use it: on an RTX 3060 Ti three seconds of film with 16 exposures took under 3 seconds.

## What it doesn't answer

- **People.** You see the driver's hands, and a jacket and a closed helmet when you turn your head. No faces, nobody walks or talks.
- **Anything but night.** Daylight and lit rooms will show every simple shape that darkness hides here.
- **Shadows and bounced light.** There are only soft patches under the cars and constant ambient light.
- **Design.** The lamps are sorted along one road and one shader holds every material. That suits one road. It isn't a plan for an engine.
- **Phones and speakers.** It was built without a graphics card, a phone or speakers. On an RTX 3060 Ti it has since held 60 fields a second at all 16 exposures (7 to 9 ms each) and 24 frames of film (19 ms), on 2026-12-24. The cars have been rebuilt since, and that was not measured on a card yet: in software they cost nothing extra on an open road, and 15 to 40% more with three of them close. Phones and sound still need checking. `pace` in `app.js` lowers the number of exposures when the card is too slow, but it has only been tested with simulated cards.
- **Other cars in the mirrors.** You see their lamps, not the cars.

`src/jp.woff2` is a subset of Noto Sans JP (SIL Open Font License 1.1). Everything else was written for this demo.
