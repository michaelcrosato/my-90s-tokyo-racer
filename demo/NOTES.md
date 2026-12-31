# Night Tape: a drive through Tokyo in 1993, filmed by an old camcorder

A proof that a game can look like the stills in `reference/`, that it can feel like a car, and that it needs no menu. Open `night-tape.html` in Chrome, and turn the key. The left dial of the dashboard switches between camcorder, 16 mm film and no camera at all. Compare those: the 3D is plain (no outside models or photos), and most of the realism comes from the simulated camera.

`npm install && npm run build` builds it from `src/`, on three.js 0.188.

## How a picture is made

1. **The person filming** (`sim.js`, `operate`): turns to the action late, never holds still, zooms, loses focus, and now and then films something else than the road ([more](#what-the-camera-turns-to)). A bump or a crash shakes the camera and the tape.
2. **Exposures** (`camera.js`, `shoot`): the scene is drawn up to 16 times per field, each at its own moment while the shutter is open and through its own point of the lens. All of them go into one texture in a single pass (`THREE.ArrayCamera`) and are averaged. That gives motion blur, focus blur and antialiasing in one go. It's affordable because a field is only 720 × 240, or 960 × 240 in a 16:9 window. How many there are, and how wide, depends on how much time there is ([What a picture costs](#what-a-picture-costs)).
3. **Light** (`shade.js`): real units, lamps in candela and surfaces in cd/m². Headlights have a sharp upper edge. Paint, signs and plates throw light back to where it came from. Lacquer, glass and chrome mirror every lamp, sharply, wherever the ray they send on passes it. By day the sky and the sun are added, in the same units (*What time it is*, below).
4. **Lens and sensor** (`camera.js`): distortion, colour fringes, glare, streaks from a wiped windscreen, vertical smear, exposure that reacts late, a white balance that reacts later still, noise that grows with gain, highlights that clip, colour that fades in the dark.
5. **Tape**: about 3 MHz for brightness and a sixth of that for colour, ringing edges, jittering lines, dropouts, a torn bottom line. Then two fields, a sixtieth of a second apart, are woven into one picture.
6. **Sound** (`audio.js`, `studio.js`): your engine is computed, stroke by stroke, and so are tyres, wind and what walls make of them. Everything is as loud as it would be and comes through the body of the car, and then it is recorded: by a camcorder with its small microphone, its level control and its tape, on the optical track of a 16 mm film, or by nothing but ears, which only even it out a little. The car radio (`radio.js`) has one tune, played by code, and goes through the same microphone. More under [The sound](#the-sound).

16 mm film uses the same scene with a 1/48 s shutter at 24 frames, then grain, glare, gate weave and scratches.

**The window is the picture,** whatever its shape (`shape`, `view`, `dots` in `camera.js`). Every size in the camera follows from the aspect:

- At 4:3 it is what was measured against the stills, dot for dot. A wider window keeps the 480 lines and sees more to both sides; past 1.9:1 it also takes a little off above and below. An upright one gets more lines, so that the narrow side isn't starved, and looks down a little, because there is more dashboard than roof worth seeing.
- The lens bends the corner of the picture as much as it did at 4:3, glare keeps its size on the lens, and the light meter looks at the same part of the night. So the exposure is the same at every shape.
- The white balance (`fnMeter`) goes most of the way towards the colour of the light it sees, in about three seconds, and takes the lamps of the expressway at night for white, so there it changes nothing. By day it takes away the blue of the sky, at the works the orange of the sodium lamps, and a sky after sunset is bluer than it can follow.
- The date is part of the recording, and jitters with it. What the video deck says (`osd.js`, `Deck`: PLAY, PAUSE, what a dial is set to) is laid over the finished picture and stays sharp. Both use one set of blocky letters; what those can't write goes to the device's own font, a line at a time.

### What the camera turns to

While the car drives itself, after 30 to 50 seconds of road the camera turns to something else for four or five (`glance.js`): at the dials, the driver's hands, the key, the clock and the radio, out of the side window, at the other coupe or whoever is beside you, at the bridge, the big wheel, the flares, the red tower, at the sun when it is low and the mountain in the west.

- **Nothing is filmed twice within five minutes** (`AGAIN`; the owner, 2026-12-31). Before that it was the speedometer nearly twice a minute. It goes for stops and red lights as well, where one looks about for a while (`about`: `lot.js`, `laps.js`, `bays.js`, `city.js`), and for the scenes that play when nobody is there: the needle is in the tunnel only if nobody has seen it for five minutes, unless somebody asks for that scene. Whoever comes to the window may do so whenever they like.
- They are minutes in front of the screen (`op.watch`). While the tape is wound on, the night's go by fourteen times as fast.
- What isn't always there, like the tower between the houses, comes first and as soon as the 30 seconds are over (`rare`), or one would mostly be past it.
- What doesn't shine by itself is only filmed by day, and out of the side window after dark only in town: over the harbour the picture was black. The driver's hands are seen from where no dial gets into the picture, or it would be the speedometer again.
- From where one really sees the tower or the sun is in the list (`from`). `tools/glance.mjs` looks through everything that stands in between, and drives for half an hour with a stopwatch. The two towers of the town hall are behind other houses nearly everywhere, so they aren't in it.
- Nobody looks away while you drive, nor in one of the short jobs: in one of those the camera could have won by itself, by looking at the tower.

## What a picture costs

The owner wants it to run as well as it can on a phone or tablet of 2020, an iPad of the 8th generation at the oldest (2026-12-31). There was none to try it on, so everything here was counted, or timed in software. Safari has WebGPU since version 26, and that iPad gets it. Its chip can do all the page needs.

Such a chip is different from a graphics card in three ways, and each of them says what to save:

- **Every call is a message.** In Safari, whatever a page asks of the graphics card goes to another process, one call at a time. A picture with six exposures took 700 to 2,500 of them, and now it takes 560 to 1,000.
- **It works tile by tile.** All triangles of a picture are sorted into tiles first and carried to the memory and back, with everything the shader wants to know about their corners. So triangles cost more than on a PC, and so does every texture that is drawn on.
- **It finds out what is hidden before it paints anything,** but only for what can't have holes in it. One `discard` anywhere in a shader, and it has to paint first.

| six exposures | calls | triangles an exposure | and for the shadows | sent |
|---|---|---|---|---|
| the loop at night | 1,558 → 608 | 191k → 134k | none | 119 → 69 KB |
| the loop in the rush hour | 2,103 → 630 | 266k → 148k | 142k → 34k | 147 → 73 KB |
| Shibuya, the crossing in the evening | 1,842 → 793 | 478k → 252k | none | 144 → 90 KB |
| Shibuya at noon | 2,112 → 996 | 565k → 299k | 401k → 125k | 154 → 94 KB |
| the pass at noon | 1,888 → 634 | 268k → 160k | 100k → 43k | 127 → 73 KB |
| the coast at noon | 2,518 → 809 | 434k → 207k | 202k → 52k | 137 → 74 KB |

`node tools/cost.mjs` counts that at twelve places, in half a minute, without drawing anything, and has limits. In software a picture with six whole exposures takes 5 to 30% less time than before, and as a tablet gets it, half. What was done:

- **The world is one heap** (`heap.js`): one buffer with all corners, 40 bytes each instead of 64, and one list of triangles, first everything solid and then everything with holes, which has a shader of its own. A picture binds it once and then only says from where to where. Pieces that lie side by side are one stretch.
- **All numbers the shaders share are one block** (`board.js`), sent once a picture. three.js sent each of them by itself, for every thing in the picture.
- **What the camera does to a picture is one list** (`lab.js`). three.js makes a scene of each of those twenty steps; it still does so once, and `lab.js` looks over its shoulder.
- **Far away there are fewer triangles.** The ground has squares of 12 metres from 450 metres on and of 24 from a kilometre on, posts and kerbs end at 600, and a car, a person and the driver's arms have a thinner version (`thin.js`). None of them has a corner of its own: it is another list of the same corners. Passers-by have a simpler model, and only those in view are drawn. In the 24 pictures I compared there is nothing one could see of it.
- **Lamps that can't matter are passed over first,** before the shader works anything out about them: behind the surface, too far away and not in line with a reflection, or shining the other way. That was a quarter of the time.

### How much of it there is time for

`pace.js` watches how long pictures take, goes down within a second or two when they come late and up slowly when there is room. Where it has settled is kept on the device (`night-tape.pace`), and next time it begins there. `node tools/pace.mjs` tries it on machines that don't exist: a tablet of 2020, one that saves its battery, one whose browser says too late that a picture is finished, an old laptop, a new phone. In the page, `#info` at the end of the address, or the key for it, says what it has come to.

Exposures don't have to be as wide as the picture, because a tape doesn't show more than 290 lines across. How far a picture is from one with 64 exposures (the root of the mean square, in thousandths of what a tape can show; by day on the loop and at the coast, and at night on the loop):

| exposures × share of the width | work | by day | at night |
|---|---|---|---|
| 2 × ½ | 1 | 31 | 94 |
| 4 × ½ | 2 | 17 | 67 |
| 4 × 1 | 4 | 15 | 56 |
| **8 × ½** | **4** | **12** | **57** |
| 6 × 1 | 6 | 13 | 48 |
| 8 × 1 | 8 | 10 | 45 |
| 16 × 1 | 16 | 6 | 29 |

So half the width comes first and more exposures second, and the full width comes back last. On the five lowest levels the window has 1.7 million dots at the most, the shadows a quarter of theirs, and cars and people take their thinner version closer by. With no camera in between, where there is nothing to hide behind, the one exposure gets smaller both ways instead.

A card that is three pictures behind gets no fourth one. Where a browser lets them pile up, whoever drives would see everything late.

### The start

The first picture in the garage came after 8.2 seconds in this container and comes after 5.3 now. The land was worked out three times, for up close, far away and the panorama. Whether a tree may stand somewhere was asked of a list of all places where none may. The detailed models of six kinds of car are built once the picture is there, one after the other while the car stands in the garage. Even whoever turns the key at once is on the road five seconds after the last of them. Whoever begins on the road, as with others, gets them all before the first picture. And the graphics card learns only the shaders it needs in the garage, and the others one by one while the car stands there (`teach` in `main.js`). The world that comes out is the same, number for number.

## The beginning, and the dashboard

There is no menu, by the owner's wish: what you see is what you get. `night.js` is the course of a night (`garage`, `start`, `wind`, `drive`, `held`), `dash.js` what the things on the dashboard do, `panel.js` how they look and move, `input.js` how you reach them.

- **The garage** (`garage.js`) is a road of its own, 140 m long and far from the city, so the car, the camera and the lamps work there as everywhere. One tube is dying: the shader flickers the tube and `flicker` in `main.js` the light it gives, by the same dice.
- **Winding on** is the simulation, up to 14 steps to a field, with the shutter open all the while. The smear is real motion blur.
- **`THINGS`** in `panel.js` lists everything one can touch: where it is, how it is looked at, where the hand takes it. The way from one to the next is worked out from the places. A new switch needs an entry there, its symbol, and a line in `dash.js`.
- **The hand** (*The driver's hands*, below) comes from the driver's side and from below, because from above it hid what it pointed at. Switches it presses with one finger. Dials and the key it takes on edge, with the thumb up: with the back of the hand up, which was the first try, every dial disappeared behind it.
- **The clock and the knob for the steering** are such things. The clock goes round by the hour, and in smaller steps where the sun comes up or goes down (`TIMES` in `dash.js`). The knob sits below the ventilation, next to the lighter, and has five positions from calm to sharp (`TURN`), each of them a number for `quick` in `drive.js`.
- **All print on the panel** is one sheet, lit from behind; every thing on it has its own light. The sheet is drawn again only when something on it changes.
- While the tape is held, the world stands still, only the camera moves (`Sim.still`), and there is nothing to hear but the radio and what your hand does. In a session it can't be held, so the car drives itself instead.
- **Everything says which button does it,** in the words of the deck (`words` in `dash.js`): L1 and R1 stand on either side of what a dial is set to, ✕ before what one presses. There used to be arrows round the value, and they meant left and right, which take the hand away from it.
- What does nothing stays dark (`dead` in `dash.js`). On 52in1 that is two things: the page stands in a frame there, whose hub picks the language and has a full screen of its own.
- Where a system asks for less movement, there is a cut instead of the winding on, and the camera shakes less until somebody turns that dial.

### The map and the booklet

They used to be a web page over the picture. The owner found it out of place, and could not see how to choose a place on it with a controller: it opened with "Close" selected, only left and right on the cross went from sign to sign, and nothing said so. Now both are papers in the car (`papers.js`), and what they show is printed on them when they are opened (`chart.js`, `manual.js`).

- **They are held up in front of the camera,** where the light of the roof lamp falls on them. The sheet lies parallel to the picture, and its size, the lens and how far the camera looks past it are worked out from the shape of the window (`gaze`): in a wide one it is on one side and the words of the deck on the other, in a narrow one the words are above it. An upright window gets a print of its own, with larger signs. In Arabic all of it is the other way round.
- **On the map the finger is the pointer.** It comes from below, and from the side for the signs at the lower edge. Stick, cross, keys and the mouse move it from sign to sign; `places` and `move` find the way as they do on the dashboard, and `tools/controls.mjs` checks that every place can be reached from every other. A small lamp is held at the sign it is on. With the roof lamp at full power that lamp didn't show, so the roof lamp goes down to less than half.
- **The hand throws its shadow on the paper.** There are no shadows anywhere else. Here there is one hand and one sheet, so the shader can ask for every dot of the paper whether finger, hand or arm (`bones` in `arms.js`) are between it and the lamp. Without it the hand floated. While somebody reads, the hand lies on the driver's leg.
- **The last two pages of the booklet belong to this car** (`booklet.js`): what is fitted, how far it has come, and the stamps. They are the only ones that change.
- **The print is one canvas** of 1536 dots a side, for whichever of the two is open, and both covers. It is drawn when somebody takes one, which takes 15 to 50 ms, and the night stands still at that moment anyway. On the road nothing of it costs anything.
- **The map is drawn from the roads as they are,** with streets, railways and names round them that only exist on it. The red pencil goes round what was driven tonight (`tape.roads`).
- Choosing a place taps on it, and winds the tape on (`travel` in `app.js`). From the garage it goes by way of the key and the shutter: the hand goes back to the key first (`off`), or the camera would look at the place where the map was while it turns.
- **L2 takes the map at once,** and N does. From the key it is three pushes away otherwise. The deck says so while the tape is held, and in the garage as soon as it has stopped saying PLAY.
- **While a paper is open the camcorder's date is off,** because it stood on the last two rows of the book, and on the sign of the pass on the map. So is the bar of a tape that is held still, which lay across the last one.

### The tape and its card

What the tape remembers was the last web page in the game: a card on black, with two buttons and a row of earlier ones below it. Now the tape is a thing. It slides out of the slot under the radio, the driver's left hand holds it out to whoever films (`cassette.js`), and next to it is its card (`card.js`), a third kind of paper in `papers.js`.

- **One way through all of it:** the sides of a card, the earlier tapes before tonight's, and a new one after it. ✕ puts in whatever is in the hand, so a new night is a new tape and not a button. Back goes to the front of a card first, and then to the tape before, as on any player.
- **The night goes on when the tape is in,** not when somebody presses the button (`shut` in `dash.js`): the hand pushes it into the slot, there is a clunk, and on that comes the cut, back to the road or to the garage of the next night. It is less than half a second, and whoever presses again gets it at once (`hurry`).
- **The handwriting is ours** (`pen.js`). A page can only ask for a font that may or may not be there, and on a phone "cursive" is what one writes on wedding invitations. So every letter is a few strokes with points, a smooth line through them, and a hand that is never quite the same twice; but the same card looks the same every time. It writes Latin and Cyrillic, six of the ten languages. The others are set in the device's own font, in the same ink. Strokes have to be thick: through a camcorder, and more so on film, thin ones are gone.
- **It has to fit in ten languages.** Twelve moments go on three panels, at the largest size at which they do (`sides`). An upright window gets one panel at a time.
- **It is a small thing, and small things are held close.** The card is 15 cm wide and 24 cm from the lens, the cassette with its true 9.5 cm behind it. With the card as large as the map, the cassette looked like a toy. So close, a sway of one centimetre moves it by half a hand, so camera and card sway together (`sway`); and the lens closes, or the tape would be a blur.
- **A pause used to freeze whatever shook the car at that moment.** Held just as the wheels went over a joint, the camera trembled for as long as the pause lasted, and in a bend whoever films kept leaning outwards. Nobody had noticed on the map; on the card every line was double. Both die away now (`night.js`).
- **Two surfaces less than a millimetre apart flicker.** The car is somewhere in a world of kilometres, and a coordinate there is only good to a quarter of a millimetre. The label lay 0.2 mm above the plastic, and came and went. Now there is nothing under it.
- On film the paper is exposed a little darker than on tape. Film has little contrast in what is bright, and the writing went under in it.

## The driver's hands

The first ones were a ball with sausages on it, in three poses, glued to the rim, with an open pipe for a sleeve. At night on tape that was a smudge. The owner said they look bad, and with more light than that they did. Now there is somebody at the wheel, and it has to hold up without a camera in between.

- **A hand is a field** (`hands.js`): bones are cones with round ends, the balls of the hand are eggs, and where two of them meet they melt into each other. That gives webs between the fingers for nothing. A skin is laid over it once, while loading, with a net of cubes 3.3 mm wide, and once more with larger ones for whoever only sees the hands from the road (`show` in `arms.js`); the jacket and the legs are drawn if somebody looks that way. The jacket and the trousers (`driver.js`) are made in the same way with larger cubes. The right hand is the left one in a mirror.
- **Nothing of it is moved in memory.** 21 angles say how a hand is closed, a few vectors how the arm lies, and that is a table of 40 places (`arms.js` writes it, 0.01 ms a picture). The graphics card bends the skin (`limb` in `limbs.js`), and turns the wheel while it is at it. Every joint turns a point by a share of its angle, one joint after the other. Mixing the results of whole turns instead, as one usually does, makes a bent finger thin where it bends.
- **What it holds has been worked out,** not posed: `tools/holds.mjs` lays the palm on the rim, closes every finger joint by joint until its skin touches, lets it settle with all of its bones, and then the thumb. The results are numbers in `holds.js`. After a change to the hand or to the rim, run it again. The way it lies on the rim depends on where it is: on a wheel that leans back the forearms come up steeply, and with the fingers straight across the rim the wrist had to bend sideways by 40 degrees. Now it is 21 at most.
- **Hand over hand** (`gecam/hands.js`, after the owner's other project): the hands go round with the rim. When it has carried one too far, that one opens, slides back and closes, while the other holds. A rim that runs faster than hands can follow runs through open palms, because there are spokes on it. With a gearbox by hand the left one goes to the lever, and the lever only moves once there is a hand on it (`panel.gear`). For that the wheel turns as far as the front wheels do, 9.3 times as much. It used to stop at 92 degrees.
- **A hand that lets go of a bar opens its fingers, and not its thumb.** The thumb lies along the rim, and when it relaxed with the rest it went right through it. Low on the wheel, where the hand holds the rim like a fork, there is only one way out: back along the fingers. On its way anywhere the hand keeps off the rim (`past`), and at anything it holds it gives way until its wrist is comfortable (`give`).
- **The glove is drawn in the space of the open hand,** so it goes along wherever the hand goes: openings with a hem, a strap with a stud, seams with every stitch, holes, wrinkles. All of that is one height, and the light finds the slopes by itself (`lifted`). Its grain is noise in three dimensions: a flat picture of a grain was drawn out into streaks on the sides of the fingers.
- **The sleeve is cloth by formula** (`cloth` in `limbs.js`): gathered at the cuff, in rolls above it, folds that run out from the crook of the elbow and get deeper the more it bends, others like a screw when the hand turns. It hangs over its cuff, and the skin of the wrist goes on into it, so there is no edge to look into from anywhere.
- **Out of every lamp's light a shape is flat,** and in a cabin by day that would be all of it. What the sky gives comes in through the windscreen, so it asks which way a surface looks (`sees`).
- `tools/hands.mjs` checks it in numbers, with the same skin: how far every finger is from the rim, that nothing goes through it or through a spoke, how far the wrists bend, that no elbow is in the door, the seat or the tunnel between them, and that nothing ever jumps, in two and a half minutes of driving nobody would survive.

## Words

Every word players read is in `lines.json`, and in `translations/` nine times more. `npm run build` puts them into the page as two blocks, in the way of 52in1's [language guide](https://52in1.com/lib/hub/languages.md), and `t()` in `lang.js` picks a line. `tools/words.mjs` checks blanks, plural forms and lines nobody uses. Open the page with `?lang=en-XA`, `zh-XC` or `ar-XB` to find text that is not in the list, or doesn't fit.

A change to an English line means the nine others too. Whole sentences only: a mark on the tape used to be put together from pieces ("Past", "a taxi", "on the bridge"), and no other language would have it. Now `{who}` stands at the start of a line by itself, and the place in a column of its own.

## The roads

`roads.js` lays them, `world.js` builds what stands along them, `places.js` the landmarks, `tools/map.mjs` draws them from above.

- **A place is one number, `S`.** Every road has a stretch of it to itself, with 400 empty metres before the next, so `S` says which road and how far along. `at(S)` gives the point, the direction and the bend there; `go(S, metres, turn)` moves along and takes a turning if you say so; `between` says how far one car is ahead of another, also across a split.
- **A road leaves from the left lane and comes back as the left lane.** For the first 38 m both are one surface, drawing apart as the square of the distance; then there is a nose. After that the left lane opens again over 85 m, and before a road joins it closes the same way. `left` says how much of it there is, `walls` where the walls stand, and everything along the road (paint, parapet, lamp posts, signs) follows those two.
- **Lamps go into the shader sorted by `S`,** and a table says where to start for every ten metres. Where two roads run side by side, each has copies of the other's lamps, and the loop has copies of its beginning at its end. That is why the shader needs to know nothing about splits.
- **Out in the country and in town the roads have more to them,** all of it in `roads.js`: `narrow` says from where to where there is one lane each way, `ground` where a road lies on the ground, `verge` how much soft ground there is beside it, `ease` how fast others go, `apart` that nobody ends up there who hasn't chosen to, `gate` where the toll is, `bay` where one can pull in, `city` everything about the street. Where one road simply goes on as another there is no split (`seams`): the pass becomes the coast.
- **The old loop is still the same town:** its houses are drawn with the same dice in the same order. What would stand on a new road is thought up and then not built.
- **What is drawn is drawn once for every exposure.** When the country and the street had come, 264 things were drawn on the loop where there had been 54, and nobody could see any of the new ones. So every piece of the world knows where it belongs (`of`), and `order` in `main.js` how far away that can be seen: from an expressway not much of a street, from the city at night no mountains, and by day all of them as one panorama.
- **Landmarks have their own light.** They are far from any lamp in the table, so their materials (15 to 24 in `shade.js`) work out what their own lamps do to them. The far shore and its reflections in the water come from one function, so every light has its own streak.

## How your car drives

`drive.js`: 1,360 kilos on four tyres. Each tyre has only so much grip and shares it between turning, braking and pulling. Weight moves on to the outer and the front wheels and takes grip along. The engine has a turbo that wakes up late, the clutch slips when you pull away, the wheels lock and are let go again. `tools/handling.mjs` tests it against what magazines measured on rear-driven coupes of the time: 0 to 100 in 5.9 s, 100 to 0 in 42 m, 0.94 g.

- **You say how hard you want to be pulled to the side, and the wheels turn as far as that takes** (`hands`). So far on the stick is so much of what the tyres can do, at 50 km/h as at 170, on a dry road and on a wet one. That comes from the owner's other racing game, Grand Torque, whose driving felt good and familiar. Side by side, on the same sheet of asphalt, its car had more help and less physics than this one (120 steps a second against 480, no body on springs, no rubber that takes its time), and what felt good about it was that a stick held half way always did the same, and that the car settled when it was let go of. Ours used to swing back by 72% at 126 km/h then, and with the stick at 70% it spun. At that speed two degrees of lock is all the tyres can use, and it got up to nine. Now it swings back by 11%, answers a little sooner than the other one, and costs the processor 5 microseconds a picture where that costs 8. Neither is anything.
- **Help is a good driver's hands and foot,** and everybody has it unless they switch it off: the wheels turn against a tail that comes round, before it has; the foot eases off once the rear wheels have nothing to spare, so that all the gas in second brings the tail out by 7 to 13 degrees and no further; and in a bend the rear brakes are held back. The numbers are in `FEEL`.
- **Without help** it is the car alone. More can be asked of the front tyres than they have, all the gas in a bend makes it spin, and a slide can be held on the stick. Let go of the wheel, and it turns to where the car is going, as on every car.
- **On the expressway keys and thumbs go along with the lane** (`along`), because a key can only say more or nothing: the car follows the bend and holds the line you put it on, and a key moves it off. It is still the same tyres, so too fast is too fast.
- **A key on the expressway used to feel dull,** most of all when going slowly: from one lane to the next took 1.45 s at 50 km/h and 1.8 s at 140, and one could not weave. A key now gets to all it can say in a seventh of a second there, and what is limited instead is how fast one can cross the road and how far askew one can get (`dart`, `cross` in `FEEL`). That made 1.02 s at 50 and at 80, 1.17 s at 110 and 1.47 s at 140, and at 50 one can weave 2 to 3 metres to and fro, as if to warm the tyres. Then the modelled player lost jobs at 180 km/h that it used to win, because all of a key is too much there: from 24 m/s on a key asks for less, at 40 m/s for half (`calm`). The stick is as it was on the circuit, only quicker to answer. All of it times `quick`, which is what the knob on the dashboard sets.
- **Which car it is** is one object (`CAR`, or what `tune` in `parts.js` makes of it), and `refit` hands it to a car that is already rolling.
- **Everybody else** (`sim.js`) keeps to the left, signals, stays about a second behind whoever is in front, and picks a way at every split. In a lane that ends they slow down until there is a gap.
- **Slow and crooked,** say with the nose against a wall, the car is swung round for you when you press the gas.

## Rain

`weather.js` is the weather, the windscreen and its wipers; `wet.js` what water does to a picture; `rain.js` what falls and what the tyres throw up.

- **Every night has a weather of its own.** It is worked out from one number, `seed`, which is kept with the tape, and from the camcorder's clock: in every 330 seconds one shower begins, or none. Whoever has the same number drives through the same showers, so in a session nothing has to be sent. Somebody's first night begins dry and gets its first drops after a minute or so (`soon`). The jobs are always dry, because they were measured that way.
- **How wet a place is** follows from the weather and from `roof` in `roads.js`, the metres to the edge of the nearest roof. The tyres feel it, the drivers go by it, and the shader finds the same number in its table of lamps, so the road shines exactly as far as it is slippery.
- **A wet road is a mirror full of little slopes.** Seen from as low as a car they throw light up and down much more than to the sides, so every light becomes a column. Lamps and tail-lights are worked out one by one where the road is lit, sharply for the water and once more, wider, for the stones that stick out of it. Everything else is taken from the picture itself, after its exposures are averaged: the camera is so close to the road that what stands above the horizon is, turned over, what the road shows. The scene's fourth channel says where that may happen: 0 is the cabin, 1 the world, and what is above 1 is wet.
- **The water on the glass is not simulated.** The glass knows how much has come down in all, and for 64 pieces of the wipers' way how much that was when they last went by. Each cell of three grids works out for itself when its last drop fell, and shows it if that was after the last stroke there. So nothing has to be kept from one picture to the next.
- **Slow and fast are for tonight** (the owner, 2026-12-31). The dashboard is kept as it was left, and with a controller a press on the right stick is enough to leave the wipers on fast. The next night then began with them sweeping a dry windscreen in the garage, before anybody had turned the key. Now every night begins with them on automatic (`dry` in `dash.js`), where they rest until it rains on the glass; off stays off. Switched on by hand they go in the garage as well.
- **A drop is much too close to be sharp.** It takes light away from where it would have gone and puts light from somewhere else in its place, as a soft disc as wide as the lens makes it. With no camera it is sharp, and turns the street upside down.
- **Wet tyres** answer almost as dry ones do at an easy pace, get to their best sooner and are past it sooner. `tools/rain.mjs` holds them to 58 m from 100 km/h (42 m dry) and 0.65 g (0.91 dry). On standing water at 180 they begin to swim.
- **What it costs,** drawn in software: 6 to 9% more on tape, 11 to 15% on film, 20 to 25% with no camera. A dry night costs what it did, and is the same picture to the dot, but for the wipers that now lie at the foot of the glass.
- **Its sound** is two recordings, rain on a car and a downpour all around it, louder the faster you go, the hiss of the wheel arches, and four strokes of real wipers, played as slowly as ours go. The wipers get louder with the rain, or the level control would swallow them. Now and then there is thunder, far away.

## The parking area

At the foot of the big bridge, on a road of its own (`park` in `roads.js`), because in October 1993 people with cars like this one met at Daikoku. `lot.js` is who is there and what happens, `parking.js` the place, `ways.js` how people stand and walk, `folk.js` the body they all share.

- **It is a road that is wide in the middle.** `lot` says from where to where, how far the kerb stands off, and which bays of the first row are free. Traffic knows nothing of it (`quiet`): only you, the other coupe and those who leave with you use it. Left to itself your car turns off there six times out of ten (`STOPS`).
- **You stay in the car.** Stand still for 1.3 seconds, and the engine goes off (`rests`). Gas or brake starts it again. While it is off nothing moves the car, and whoever films looks about (`look`), unless you turn your head yourself.
- **Things happen by how long you have stood there** (`step`): a coffee after 3.4 seconds, the other coupe after 6, a car that comes in after 33, a ship after 40, and after 100 the patrol car, with which it all ends (`closes`). Forty-five seconds after you have left the area, and once the convoy is gone, it is the next evening.
- **Cars that move there follow a line of points,** four to a metre: out of a bay in a quarter circle, and in by the same one backwards. Before they pull out they look whether anybody comes, in the aisle they stop for whatever is on their next seven metres, and after five seconds they use the horn. Past the exit they are drivers like everybody else, with a place in the convoy; from the second fork on they leave it one after the other.
- **Nobody at the wheel,** and it still gets home. When the others have left, a car whose driver has let go sets off by itself. From the lane it knows the way; from anywhere else `turns.js` finds one first: metres straight on, to the left and to the right, ahead and back, the most promising first, until it stands in the lane and has touched nothing. That takes a millisecond or two. It turns round the middle of its rear axle, as a car does. In the first version it turned round its own middle, and then nobody got away from a kerb, because the tail swung out too far.
- **The other coupe** looks for a free bay with nobody standing in front of it, and if there is none left, it goes to the kerb ahead of you.
- **People are one body with ten joints,** held by about twenty numbers that are worked out all the time (`WAYS`), eased from one way of standing to the next, and put together in the vertex shader (`folk` in `shade.js`). There are never more than sixteen. In the rain, everybody who isn't under the roof has an umbrella.
- **Blocks over every head.** A head writes a number into the scene's fourth channel (4 far off, 5 close, 6 in your own car), and after the exposures have been averaged a pass in `camera.js` makes one colour of every cell that has some of it. So a head behind a car stays behind it, and nobody has to be followed. Large heads get 40 cells to the height of the picture, small ones 80, and what is smaller than a third of a cell gets none: it has no face to hide.
- **Its light** was half as strong at first as the lamps of such places were (1 kW of mercury, about 9,000 candela), and everything drowned on tape. Windows and vending machines shine to all sides (`deep: -1`), or people in front of them would be black.
- **The can** (`can.js`) leans in a bend, slides at 4.4 m/s² and is gone at 6.6.
- **Its voices** are made on the way there: six throats that open 104 to 224 times a second, with three resonances each that wander from vowel to vowel, and one more through a horn on a roof. Nobody says anything, and one hears what they mean. The doors, a starter and the can that falls are recordings, and whoever can't leave the pedal alone has an engine that is computed.

## The circuit

An hour north of the city, because every tuning shop around Tokyo had a place like it, where a car showed what it was worth. `track.js` is its shape and what a driver has to know about it, `circuit.js` what it looks like, `laps.js` who is there and what happens. It is modelled on Tsukuba: two straights and a knot of bends between them, two kilometres, about as wide, with a hill with two peaks beside it. The name, the bends and the advertisements are made up.

- **It is a ring like the loop, twelve kilometres away,** so that nothing of the city is in sight and nothing of it is drawn there. No road leads to it: on the map in the book you pick it, and the tape is wound on for 55 minutes of the night.
- **The shape is a list of nine bends** (`CORNERS`): how far it is to each, how tight it is, how far round it goes. Two straights and the last angle are left open, and worked out so that the end meets the beginning.
- **The line** is the one that bends least between the edges, found by letting a stiff rod settle between them. How fast one can go there follows from it: the grip in the bends, the brakes before them, the engine after them. That is the one table everybody drives by. `pace` says how much of it a driver uses.
- **Every wheel stands on something of its own** (`under`): road, kerb, the pits, grass or gravel, each with so much grip and so much that holds back. Grass has half the grip of the road, gravel piles up in front of a wheel at speed. The hands of a good driver know how much there is and ask for no more. One can always drive out of it again.
- **There is no going along with the lane here.** Keys and thumbs steer all of it themselves, and it can be done: the modelled player gets round in 1'34 with keys and in 1'21 with a stick, without a wheel on the grass.
- **The others pass only on a straight, and only if there is enough left of one to finish it** (`plan`). In between they stay behind. Side by side nobody comes closer than 2.45 metres from middle to middle, the slower one eases off until the other is by, and whoever isn't past when the bend comes drops back. The first version passed wherever there was room at the moment, and moved over faster the closer it got, which made everything worse. With these rules they drove round for more than four hours without touching once.
- **The other coupe** goes as fast as you do. It is quick to see how good you are, and slow to forget it, because behind somebody everybody is slow. When it wants to be behind you it lets you by on a straight; the first version did so in the twisty part, and everybody stood in a queue.
- **No race.** The clock at the line starts by itself, the board further down says how long the last lap took and the best one, and the tape remembers a first lap, a better one, and three in a row without the grass.
- **Light only where somebody needs it.** The masts in the bends have 130,000 candela each, as four big floodlights have. At a third of that everything between them drowned on tape. The long straight has none. Because these lamps reach so much further, the shader begins 120 metres behind a place when it looks for lamps there, not 30.
- **The small tubes in the pits** (`deep: -2`) shine to all sides, but end after 23 metres. Before that every dot along the boxes asked 34 lamps, and a picture there cost as much as in the long tunnel. Now it takes 595 to 630 ms in software, where the loop takes 650 and the tunnel 870; everywhere else on the circuit it is 290 to 440.
- **Out there** (`land` in `shade.js`) the sky, the haze, what falls down from it and what paint mirrors are the country's: a sixth of the city's light, clearer air, and no windows.
- **The wall between the track and the pits** is an island: `walls` says from where to where one can go on the side one is on. Its beginning is two metres of tyres, or a car could have straddled it, and it stops a car head-on (`block`).
- `tools/laps.mjs` is its test: round by itself, among the others and in the rain; with a stick and with keys; straight on into the gravel; in and out of the pits; the two jobs; and somebody who stops in the middle of the straight.

## What time it is

The clock used to run from a quarter to three until half past five and stopped there, because more light would have shown every simple shape that darkness hides. Now it can be turned, and it goes round.

- **The sun** stands where it stood over Tokyo on October 18, 1993 (`sunAt` in `sky.js`): up at 5:50, 44.7 degrees high at noon, down at 17:02. The almanac says 5:51 and 17:04.
- **The sky is worked out from it,** on the processor: air, haze and ozone scatter sunlight, twice, and what comes out is luminance in cd/m². That takes a few milliseconds, happens only when the sun has moved by a twentieth to a third of a degree, and ends as a picture of 32 by 40 dots of one half of the sky, because the other half is the same in a mirror. The colours of a dusk come from there, nobody mixed them. From the same numbers follows what the sky gives to something that lies flat, stands, or looks down. Below -14 degrees there is nothing of it, and a night costs what it did.
- **Shadows** (`sun.js`): whatever stands in the sun is drawn twice more from there, once within a few dozen metres and once for the hundred beyond, and only how far away it is gets written down. The second one is only drawn anew every twelfth picture, or after 18 metres. What is in the car asks from just outside of it, or the roof would keep the sun off everything; three metres outside was too far, because under a low bridge that is above the bridge, and the dashboard came out in stripes.
- **By day everything is written down in a larger measure.** The picture is kept in half floats, which end at 65,504, and a white wall at noon has half of that already. The measure goes along with the light (`eaway.w`), and the light meter knows about it.
- **The lamps** go on when the sun is about a degree below the horizon, later under a clear sky than under clouds (`lamps`). Drivers switch theirs on one after the other (`lit_up`), and yours come on by themselves. `awake` says how much of the city is up: windows, signs, people.
- **Eyes** (no camera) get used to the light as eyes do, a part of the picture at a time, and to a sheet of paper as well.
- **Turning the clock** winds the tape on, or back, whichever is the shorter way (`clock_to` and `sweep` in `night.js`): in 0.7 seconds the sun goes to where it will be, and shadows, sky and lamps go along. The weather keeps its own time (`late`), or it would flicker. The next night begins at the hour it was left at. Standing somewhere with the stick to the right does it as well: `lapse` in `night.js` runs fourteen steps to a field, as when the tape is wound on, and lets the clock run on seven minutes a second besides.

## Out of town

`hills.js` is the land before anybody has built a road there, `land.js` the land with the roads in it, `country.js` what one sees of it, `roadside.js` what people have put up, `bays.js` the two places where one can stop.

- **The pass found its own way.** `tools/route.mjs` lets a road climb the mountain as a surveyor with a level would: along the slope at a steady grade, and round in a hairpin when it has got too far to one side. The result is `src/pass.json`. Ten kilometres, twelve hairpins, 298 metres at the top.
- **The road decides about the ground,** not the other way round. A road is flat across, so the hill is cut away on one side and filled up on the other; where that would take too much of it there is a wall, and by the sea one as well (`land.js`). Close to the road the ground is made of strips that follow it, so its edge fits to the centimetre. Further away it is a net of squares that get larger with the distance, with a hem hanging down where two sizes meet.
- **Trees are flat pictures,** drawn by a formula in the shader (material 81), in rows that follow the road, one behind the other. On the way down the first rows have gaps, or one would see nothing of the view.
- **What comes towards you is as solid as you are.** On a narrow road there is one lane each way, 1.72 metres from the middle, and a lorry leaves a metre of air. The first oncoming cars after a jump once had no lane of their own yet, and the game began with a crash.
- **It is dark out there.** `wild` says how far out of town a place is, and with it go the haze, the light that falls from the sky, and the stars, which one doesn't see from the city.
- **The city doesn't end all at once.** Its towers used to stand in the rice, which nobody could see by night. Now there is a suburb at both ends (the last loop in `roadside.js`), dealt after everything else, so that all the older houses are still where they were.
- **The lay-bys** are a `Stop` like the parking area: stand still, and the engine goes off, the window comes down, and one hears the wind or the sea. The night can be wound on. Nobody sends you away; only after four minutes without a touch the car drives on.

## The street

`street.js` is the avenue and what stands along it, `city.js` what goes on there, `crowd.js` everybody on foot. It is a road like the others with a second half: the other side's lanes are 9.2 metres to the right.

- **The lights** run in rounds of 76 seconds (`CYCLE`), and at the big crossing 26 of them belong to everybody on foot at once. Whoever drives 45 gets through all four on green. Other cars brake for a red light by a law of their own (`red` in `sim.js`): with the usual one, made for cars in front, they crept over the line.
- **The crowd is 330 people at most,** 200 of whom cross. The others stroll along the pavements within 150 metres of the camera, and whoever drops out behind comes in again in front. How many there are goes by the hour (`BUSY`). Where they are is one table (`mobTex`), written once a picture, and one plain body with two legs that walk is drawn for each (`passer` in `folk.js`). All of it together takes 0.19 ms a picture on this machine.
- **Nobody is ever inside a car.** That took three rules: whoever stands at the kerb doesn't step out in front of a car that is coming, whoever is on the road walks round one that stands there, and your own foot is on the brake as long as somebody is in the way (`minds`). `tools/town.mjs` drives through them with the pedal to the floor, sixteen times, and looks at every single one of them ten times a second. It has found one after the other: a lorry that stood crooked, people dealt their places while the light was red, a queue 250 metres away from the camera that the crowd knew nothing about.
- **Somebody comes to your window** when you stand still at one of the five places (`serves`). They bring a sheet, which is a fourth kind of paper in `papers.js`: `order.js` knows what stands on it, `sheet` prints it. While you hold it the world goes on; only your hands are busy (`easy` in `night.js`). The line one is on has a yellow band, and the hand lies on the driver's leg: with a finger beside the line, as on the map, it covered half of the numbers. When it is handed back, the tape is wound on for as long as the work takes.

## A car made of parts

The owner asked for a foundation: something to work towards, with inspired riffs instead of real brands, and the performance the originals had. There is no economy yet.

- **`parts.js` is the catalogue:** 13 places on the car, 38 parts and nine colours, from 15 makers that don't exist. `does` says what a part changes, as a share of what was there before or as something added to it: grip on a dry and on a wet road, how soon a tyre is at its best, body roll, brakes, breathing, boost and how late it comes, ratios, how much the rear wheels are tied to each other, weight, drag, lift. `tune` makes the car of it that `drive.js` drives, `voice` what the engine sounds like. A new part is one line there and one sentence in `lines.json`.
- **Nothing is looked up.** `measure` puts the finished car on the rollers and on the road, as a magazine would: power, weight, 0 to 100, 400 metres, 100 to 0, top speed, grip. That takes a few milliseconds and is remembered. So the sheet can't promise what the car doesn't do. `tools/order.mjs` checks that every part changes something that can be measured.
- **`book.js` is what goes on from one tape to the next:** what is fitted and owned, kilometres, the tank, the dirt, and twelve stamps. It is one of the three things that are kept (*What is kept*).
- **To give things a price:** put yen into `price` in `parts.js`, and a number into `purse` in `book.js`. **To make somebody work for them:** put stamps into `needs`, for example `needs: ['pass', 'rain']`. The sheets then say by themselves what is missing, the box stays shut, and nothing else has to be changed: `may` and `pay` are the only two places that know. What earns money is the one thing left to decide. `roll` and `moment` already hear of every kilometre and of everything worth remembering.
- **Comparisons are fair.** With others, for the short jobs and in the scenes that play by themselves, everybody drives the car as it left the factory (`stock` in `dress`).

## When nobody is there

`attract.js`: eighteen scenes, in the way my-game-matrix asks for it (`attr-10s-v3`). In the garage, ten seconds without a touch start it. Every scene sets the night, the dice, the cars and the dashboard itself, so it is the same one every time, whatever others there are, and is **one take**: the tool that films it for trailers can't use a cut. In between, the tape is wound on.

- Your own tape, weather and dashboard are put away while it plays (`kept`), and `stop` puts them back. `Hands.stir` is the first to hear of every touch, and the touch that ends it does nothing else.
- **The slide** was practised by the computer, on an empty road that is nothing but a curve and a wet surface, where 10,000 tries take half a minute. With the car as it drives now every one of the runs found a way to hold it for four seconds, at 17 to 29 degrees; with the one before it took 5,000 tries in the real night to find a single one.
- `tools/attract.mjs` plays them all with no picture, looks for cuts, knocks and leftovers, and plays the first one twice.

## The tape

`tape.js` watches how you drive and marks what is worth remembering. There are fifty-five kinds of moment, quiet ones, loud ones and what they cost, each with what it is worth, how good this one was, and how soon it can come again. The tenth of a kind is worth a sixth of the first, so variety makes a good tape. Only the best thing within a second and a half gets a mark, and hardly more than three a minute flash.

- Nothing of it is on the screen but `INDEX 07`, which camcorders really did. The rest is on the card (`tell` in `tape.js` says what stands there, *The tape and its card* above how).
- `temper`, from -1 to 1, is how you have been driving lately. The other coupe, the hand that holds the camera and nothing else go by it. Keep it that quiet.
- A mark keeps what happened, not a sentence: the sentence is made when somebody reads the card, in their language.
- The tape stays in the camera when the page is closed (`pack`, `unpack`), and the next night begins where the last one stopped.

## What is kept

Three values in the browser's storage: the car (`night-tape.car`), the tapes on the shelf (`night-tape.shelf`) and the one in the camera (`night-tape.tape`). Their names are in `hub:saves` (`hub.json`), and so 52in1 has them on every device its player signs in on. The game calls nothing for that and knows nothing of it. It only has to stick to the rules of [AI Hub Saves v1](https://52in1.com/lib/hub/saves.md). `saves.js` is where it does; what goes into the three is in `app.js` (`keep`), and so is what comes out of them (`back`).

- **Nothing is written before somebody plays.** The car used to be written down every ten seconds, in the garage as well. If saves travel, that is how one loses them: a phone that was only opened for a look, without a connection, had something of its own then, 52in1 asked which of the two to go on with, and the newer one was the empty one. For the same reason a car is only kept once it has gone 200 metres or has got something.
- **At every step, at once.** Each moment on the tape, each stamp and each part is stored in the same turn; where the car is, every ten seconds and when the page goes. If nothing is new, nothing is written.
- **The device's own things stay with it:** how the dashboard is set is kept under another name (`night-tape.set`). Two dials on it go along, the weather and the hour a night begins at, and stand in the car's booklet (`night`). Otherwise it could rain on the phone, at the very place that was dry on the computer.
- **A place is the name of a road and how far along it.** The simulation counts metres along all the roads there are (`S`), and that number changes with every new road: the circuit used to lie where the pass begins now, and a tape left in the pits opened in the mountains. `spot` still finds it. The old number is written down as well, for a page from before this.
- **First on to the shelf, then out of the camera.** Those are two values, and a page can be gone in between. A tape has a number, and one whose number is on the shelf already isn't in the camera any more.
- **It stays small.** Of a tape only its best dozen moments are kept, because nothing else can ever get on to the card, and how many there were. Forty full tapes, one in the camera and a car with everything on it come to 52 KB. Up to 60 KB a page can still send off while it is being closed.
- **What can't be read stays where it is,** be it broken or from a newer build. The game opens with nothing instead, and when somebody turns the key, the deck asks whether that part may go (`ask` in `dash.js`).

**If something in there changes,** first let the build there is write a save of its own (`node tools/saves.mjs make 2027-01-31`), then raise `FORM`, and go on reading every older form. Add to it rather than rename: for some minutes after a release somebody's phone still has the page from before, and that one reads and writes the same save. `tools/saves/` has one of every form there was, each written by the build of that day, and the tests open them all: `tools/saves.mjs` the values themselves, `controls.mjs older` in the page. `controls.mjs kept` and `lost` do what the guide says to test. With 52in1 itself round it, it was tried on the small stage that lies in its repository (`scripts/lib/saves-stage.mjs`).

## With others

`together.js` follows 52in1's [session protocol](https://52in1.com/lib/hub/README.md), with the hub's own client in `src/aihub/`, which must stay exactly as it came. `rounds.json` and `rounds.js` are the fifteen short jobs: what they ask, how everybody stands at the start, and how far you have got.

- `build.mjs` writes the page once more with its eyes shut (`.build/night-tape.blind.html`), because the hub's tests are about rules and four copies drawn in software are hopeless. All of them passed on 2026-12-25 with one to four players.
- A ghost is where its car is by now, going by its last speed. When word comes that this was a little wrong, it drifts there. At 30 messages a second and 150 ms of delay it never stood still and never jumped.
- See-through is a share of the exposures again, as with glass.
- The jobs were tuned with the modelled player of `tools/night.mjs`, also when it wakes up two seconds late. `tools/rounds.mjs` keeps them honest: three of them could once be won asleep, because a bend carries you to the wall and the wall takes you where you should go, or because the steering help did all of it. Real people have not tried them.
- Cars 2 to 8 and 15 to 17 go your way, the others come towards you. One of the three you had to pass was once one of the others.

## The cars

`cars.js` makes them, `cabin.js` the inside of your own, both with the tools in `shapes.js`. A coupe (yours, and the friend's), a saloon and a truck, about 20,000 points each, and a plain version of each with a tenth of that for anything more than 24 m away. `vans.js` adds what is on the road by day: a van, an estate, a small truck and a bus.

- **A body** is one skin over a rounded outline. Curves say how far it stands out at each height, on the sides, at the back and at the nose, and how high its shoulder runs. Change the numbers in `RACER` and you have another car.
- **Everything on it is laid on by touch:** `touch` finds where a straight line from outside meets the skin. The gaps round the doors, lamps, plates and handles all go on that way, so they follow the shape when it changes.
- **`settle` darkens** what sees little of the sky: arches, corners, the underside. It goes into the points once, while loading.
- **Glass** lets some of the exposures straight through and shows the reflection in the others. Averaged, that is transparency, and nothing has to be sorted. It needs several exposures, so with one or two it looks like a mesh.
- **Variants:** a part with `only: 1` is there on variant 1 alone. That is how one saloon is both a taxi and somebody's private car, and how your coupe gets another wing.
- **Who gets the detailed model** is decided for every picture in `table` (`sim.js`), and goes to the shader as a list of slots. How many of each there can be stands in `BODIES` (`others.js`); a kind nobody drives at the moment isn't drawn at all.
- **Beyond 120 metres a car is a dozen dots wide,** and there it is a box, a smaller one of glass on top of it and four lamps (`tiny.js`): 120 triangles instead of 2,500. Whoever is behind the camera isn't drawn either. With 60 cars on the road, and each of them drawn once for every exposure, that matters: before, a picture in the rush hour cost 12 to 18% more.
- **`type` and `body` are two things.** `type` is how big something is to everybody else (`HALF` and `WIDE` in `turns.js`), `body` what it looks like. In those years everything up to 4.7 by 1.7 metres was cheap to own in Japan, so a van, an estate and a small truck are all exactly as big as a saloon, and to the traffic they are one. Only the bus is a size of its own.
- **A bus is lit inside,** and at night that is all one sees of it. Its tubes are no lamps of the scene: each thing in there simply gives back its colour times what they would throw on it.

## Who else is on the road

`others.js` says who, how many and where, `sim.js` what they do. Until the last day of 2026 there were 24 cars at every hour, as many at one in the afternoon as at three at night.

- **At night it is as it was.** `FULL` says how full the roads are by the hour, and from two until half past five it says 0. The short jobs, the scenes and a night with others all take place in that time, and none of them changed. In the rush 17 more are on your side and 22 on the other.
- **Who comes is dealt when they come** (`deal`): taxis and buses in town, lorries and coaches on the expressway, small trucks in the hills, boards on the roof by the sea. On the pass nobody new is in front of you, because nobody can pass anybody there.
- **More cars are not enough.** At first they joined 400 to 800 metres ahead, like the others, and one never saw them: they go about as fast as you do. Now whoever is slower than you joins closer, as soon as a bend hides it, and whoever is faster comes from behind and overtakes (`join`). Then there are seven or eight within 300 metres in front of you instead of three.
- **What went wrong with so many of them** had all been there before, only seldom: whoever moved over counted as being in the new lane only once they were halfway across (`gapAhead`); somebody was put on the road right behind somebody slow (`place`); where the left lane ends nobody let anybody in (`lets_in`: one from the left, one from the right); and on the other carriageway everybody drove through whoever was slower, because no one had ever looked.
- **How early somebody changes lanes depends on their number,** and the new ones have numbers from 128 up. All of them were in the right lane a kilometre ahead of every turn-off. A number that says who somebody is shouldn't be a distance as well.
- **It has to stay cheap:** every driver asks about every other one a few times for every picture. `between` now answers at once for two on the same road, and for two whose roads never meet.

`src/jp.woff2` holds only the characters that are used. For more: Google's `NotoSansJP[wght].ttf`, set to weight 700 with fonttools and cut down to the old characters plus the new ones.

## The sound

Until 2026-12-30 every sound was a loop or a burst of noise, made with the nodes every browser has. The owner liked the sound of his my-gecam better, so the heart of it runs in here now (`src/gecam`, Apache License 2.0; every file says at its top what is different).

- **It runs on a thread of its own.** `studio.js` writes gecam's three functions into a text and loads that as an audio worklet, from a `data:` address, or from a `blob:` one where the first is forbidden. With every picture the desk in `studio.js` says who is where and how loud. Where a page may do neither, or the studio breaks down, or it needs nearly all the time there is for twelve seconds, `plain.js` takes over: the old chain of nodes.
- **Loudness is real,** in pascal, because a level control can only do what it does if it gets what it would get. At 90 km/h there are 70 dB in the car, with the foot down 80 to 87, a switch on the dashboard makes 55 and a wreck 100. On the tape all of that is about equally loud. After a crash the rest is gone for a second or two, and in the quiet garage one hears the tubes hum.
- **Your engine** is a straight six with two turbos: every cylinder that fires sends a pulse down its own pipe. It follows `sim.rpm` and `sim.gas`, and lets go while a gear is changed. You hear it from two places, the exhaust behind you and the engine in front, and sheet metal and felt take 7 to 9 dB of it and most of its treble. What is fitted to the car can change its voice: `sim.voice = { open, mute, spl, valve, lag }` stands in for numbers of the spec (`gecam/engines.js`).
- **Walls answer.** One that is close, a lorry beside you and a roof throw your own noise back at you. A tunnel goes on for 1.7 seconds, the garage for one, the open road not at all.
- **The others** are heard as they are out there: how far away, on which side, and with a note that drops by a seventh of its height as they go by. A shut car takes 11 dB off them. The five loudest are played from a few turns of their engines, made on the way out of the garage; what those turn at follows from how fast they drive. Only the car that is filmed from behind is computed in full.
- **The joints of the expressway** come from the picture and not from a clock: at `joint` the front wheels are on it, and the back wheels when the car has come 2.6 m further.
- **Recordings** are for what nobody can compute: a crash, glass, metal along a wall, tyres, gravel, rain, waves, insects, a city. `src/sounds/sounds.json` says who made each of them and under which licence, `node tools/sounds.mjs path/to/my-gecam` cuts them out again, and the build puts the names into the page. How hard something was hit (`sim.struck`) decides which of them are heard.
- **What there is to hear out there** stands in `sim.air = { sea, crickets, cicadas, birds, town, crowd, wind }`, each from 0 to 1, as it is outside (`listen` in `sim.js`: how far the sea is, how light it is, how high up one is). The car lets in what a car lets in, and the window goes down where there is something to hear and you are in no hurry. Crickets are louder than in life, or an engine would drown them.
- **Small things are still made here,** out of noise and oscillators: paper, the motor that carries a tape, a ship, the people. They go into the same microphone, on two ways: `near` is in the car, `far` is out there. What you do yourself (`hand`) is turned up on the road, or you would not hear it.
- **All of it was measured, because I can't listen.** At the same speed and load, the page and gecam's own files differ by 0.2 to 0.4 dB in the average third of an octave. Through four gears the note stays within 0.4% of the rev counter. It takes 14 to 19% of one core of a 2.1 GHz server that has other things to do as well, more than a third of that for the tape.

## What came from my-gecam

The owner's engine for games that look filmed (Apache License 2.0, `src/gecam/LICENSE.txt`). It was looked through on 2026-12-30 for whatever would make this one better.

| Taken | Where it is now |
|---|---|
| The sound: engines computed stroke by stroke, distance and echo, the microphones and recorders | `src/gecam/`, almost unchanged; `studio.js` is the desk in front of it |
| 32 recordings from its library | `src/sounds/`, with who made them |
| Where the sun is, and how air, haze and ozone scatter its light | `sky.js`, worked out on the processor for a small map; there a graphics card does it for every dot |
| How a driver's hands feed a wheel round and go to the lever | `src/gecam/hands.js` and `arms.js` |
| That a part is a set of shares of what the car had before | `parts.js`, on this car's own physics |
| A white balance that follows the light, late and only most of the way | `fnMeter` in `camera.js`, inside the light meter that was there already |

Left there, because it would have meant another renderer, or because this one does it already: the traced light, the people made of soft points and their 1202 movements (behind them are pictures from a generator, and here everything is made by code), the car physics (this car drives the way its owner wants it to), and the lens, the tape and the film, which the two have in common anyway.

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
- For a browser a controller is not a touch, so with nothing else the sound stays off. Everything scheduled until then would be heard at once when it starts, so it isn't scheduled (`asked` in `app.js`).
- Hidden buttons still catch touches.
- After `discard` a shader runs on to its end, and all the light on that pixel is worked out for nothing. `return` as well.
- three.js makes a new shader when the `count` of a mesh goes from many to one. The plain cars are therefore never fewer than two.
- Rows of points squeezed together over a wheel arch wrinkle the paint above it. They keep their height now and stop at the edge, and the sides take their normals from the formula, not from the mesh.
- A thousand notes in one `OfflineAudioContext` took 38 seconds, because it walks through all of them all the time. Two bars at a time took 4.
- A speed that follows the car in front lags behind it, and in the end somebody gets hit. Drivers here look at the distance and at how fast it shrinks (`behind`).
- Two cars that both wait for the other wait for ever. Whoever can't change lanes in time takes the other road instead.
- A key pressed for a lane change is down for most of a second. Full lock has to take longer than that, or everybody swings from wall to wall.
- What a headlight does to the flat tail of the car in front is right, and burns it out all the same. Cars get 40% of it.
- The other coupe used to go as fast as you do, 24 m ahead. A careful driver slowed down for it, so it slowed down as well, and in the end both crawled. Whoever leads now keeps its own pace.
- A canvas nobody has asked for its context can't be copied to the graphics card.
- Mesa's software driver never came back from a loop with a `continue` in it, if there was no way out of the shader before the loop. The world's solid half has no `discard` any more, and the first try seemed to hang. The tools for that driver set `MESA`, and then there is one that nobody takes (`WHOLE` in `shade.js`).
- The list of which car is drawn where stood in the eighth column of everybody's rows in the table. So two people at the parking area had the number of a car for the red in their trousers, which glowed. Nobody had noticed. When I began to sort the people by how far away they are, that column went along, and a truck at the end of the pits was gone. The list has rows of its own now.
- The detailed cars were first built whenever one of them came close, also for somebody who hadn't begun in the garage. In a night with four players everybody sent 26 messages a second instead of 30, because each game stood still for a moment six times. Nothing here had noticed, but the hub's own test did (`scripts/hub-check.mjs` in 52in1). `tools/cost.mjs` looks for that now.
- The first thinner cars had one tail-light too many, because the black bar between two of them is four centimetres wide. What shines, and what is next to it, isn't thinned (`KINDS.lit`). Both were found by laying the same 24 moments of the old and the new version over each other and enlarging the spots that differ most. On average they differed by a fifth of one step in 255, and I had nearly left it at that.
- A number that is the same at all four corners of a wall comes across it a little different for every dot. As the seed for dice that is another house each time: some windows sparkled, and had done so from the first day. The shader rounds it now, and `heap.js` rounds it the same way.
- three.js r188 sends each number that has changed in a shared block by itself, so ninety numbers are ninety messages. One array is one message.
- Mesa's software driver drew the whole dashboard black when a texture's level of detail was `log2(x) - 0.4`. With `log2(0.76 * x)`, which is the same, it didn't.
- three.js keeps `cameraPosition` in a group of its own. A vertex shader that reads it next to a table in a texture doesn't build ("not in the binding visibility"), so `rain.js` hands the place of the camera in itself.
- In WGSL a parameter called `tan` hides the function `tan`.
- Slopes from one pixel to the next (`dpdx`) need a place in the car, not one in the world. Kilometres away from where the roads begin, a number has steps of half a millimetre, and that is as high as a seam. They may also only be asked for where every pixel goes the same way, so before the switch that tells the materials apart (`SLOPES`).
- A reflection looked up in sixteen steps shows them, as contour lines, as soon as something as thin as a neon tube is reflected. Every pixel begins somewhere else now, and what is looked up has been blurred sideways as well.
- A wet tyre that is simply weaker everywhere makes a car that runs wide at walking pace. The modelled player found that, not I.
- In an `OfflineAudioContext` a message to a worklet is not in step with the sound, which is rendered much faster than it plays. `hear` waits for an answer from over there after every picture (`meet`).
- A lorry 75 m away was as loud as one right beside you: walls and hall got all of its engine, however far off it was, and sent it back. What is farther away than a place reaches gives it less and less now.
- With gecam's level control a switch in the quiet garage was as loud on the tape as the tape can be, because it turned everything up that is above 46 dB. It begins at 55 now.
- The valve of the turbo never opened. It waited for the throttle to drop from one sixteenth sample to the next, and the studio had smoothed that away before.
- Once the radio had been switched on, `speaker` was a part of it and no longer the function of that name, and the patrol car's loudspeaker would have ended every picture in an error.
- A speed is less than nothing when you back up, and a fractional power of that is not a number. The sound took one, and every picture ended in an error. Only the hub's test noticed, because none here had ever backed up with the sound on. Now one does.
- `src/aihub/session.js` may not be reformatted: the hub compares it byte for byte.
- In WGSL `a || b && c` doesn't build without parentheses.
- Two methods of the same name, one in a class and one in what it extends: `City` once had a `halt` that asked how far the red light is, and `Stop` one that counts seconds.
- A number that says which material something is belongs in one list. Two people had taken 87 to 93 at the same time, and the sleeves were made of shop windows.
- A flag of two sheets back to back flickered, and one could read it from one side only. Now they are 1.5 centimetres apart, and each is printed the right way round.
- Where one road goes on as another, the distance from the middle has to go on as well. The car took the end of the pass for the way off to the left, and scraped along the wall of the coast for two seconds. Nothing but the test that drives over there by itself noticed.
- With the order sheet in the hand the picture had the bar of a tape that is held, although the world went on. `wake` in `dash.js` had its own opinion about that.
- A shop's bell never rang: while the tape is wound on, all sounds but the tape's are thrown away, and the bell rings as it stops.
- Now and then six touches in `tools/controls.mjs` went wrong at once, and it looked like a machine that was too busy. It was where the finger aimed: at the upper edge of a button, while the camera still zoomed out the last degree. Under load five of 17 taps went beside it, and everything after the first one was wrong as well. `spot` gives the middle of what one sees of a thing now, as a person would aim, and `found` waits for the camera first.
- `from` is a reserved word in WGSL, and so is `target`.
- The world's shader had the sheet of signs in the place of the dashboard's sheet, because it never needed that one. The clock in the big wheel, which shows the dashboard's, showed a piece of a road sign until it got the right one.
- The convoy crawled as the other coupe once had: everybody ahead waited for you, and you were behind them. Whoever leads keeps at least 75 km/h.
- A visit that goes to plan had been tested from the start. Then 120 drivers without any sense drove about the parking area for more than half a minute each and then let go of everything (`tools/turns.mjs` has four of them), and about every fourth never got home: with the nose to the kerb, across the aisle, or in the entrance, where not even the patrol car that ends the evening could get past. All of them do now.
- Two cars slid sideways at a standstill, because a lane change was a matter of time and not of metres. Nothing goes sideways now without rolling (`slide` and `pilot` in `sim.js`).
- The sheet of signs grew when the parking area came, and one place in the shader still had numbers for the old size: the 60 painted on the road was a piece of a number plate for a day, and nobody saw it. What needs a picture from the sheet asks `uvOf` where it is.
- The last two metres of a ring stood still, and then everything jumped ahead by as much, on the loop as well, once a lap. The test of a scene on the circuit noticed (`tools/attract.mjs` looks for cuts).
- The lens of the camcorder shows the middle of the picture a fifth larger than its edge. What is to fill the picture has to be measured with `ray` in `camera.js`, which knows that, and not with `view`: the map ran out of the picture on two sides.
- The first build with daylight got a ground under the city, one sheet at street level. It lay over every ramp like a lid, and in the tunnels it hung half a metre below the ceiling and hid the lamps on it. It went out like that, because in the pictures of the ramps it looked like a bit of grass at the edge of the road, and nobody looked up. Now the ground is cut open wherever a road goes below it (`bottom` in `world.js`), and `tools/clear.mjs` looks up from every five metres of every lane. At once it found something older as well: one of the blocks of concrete that hold the cables of the bridge stood in the left lane, and one drove through it. By night it had been a shadow.
- Then the owner drove through a house, a quarter of a minute after the start. `tools/clear.mjs` had passed, because it only looked up, and a house across the road has nothing over the asphalt but its roof, far above a lorry. The houses belonged to the avenue through Shibuya, which passes under the loop there: every other street in town had asked whether a road was in the way of its houses (`onRoad` in `world.js`), and this one never did. By night they were black walls with a few lit windows, and a purple sign in the left lane. The test looks along every lane now as well, at four heights, and at once found rows of cedars across the pass in six places (only their ends and their middle had been tried, and on the outside of a hairpin a row gets so long that a road fits in between) and two walls of a cutting that ran on between the lanes where the avenue and the Bayshore are one road already. Where an expressway passes over the avenue, its houses have as many floors as fit underneath (`under` in `world.js`).
- The roads that cross overhead were 150 metres long, whatever stood there, so nine of their sixteen ends hung in the air, one of them above the middle of the avenue. Each goes into a house now, and where there is none, one is built.
- The yellow drums where an exit parts were air as well. Each of them takes a seventh of your speed now, and you slide off to one side of it (`drums` in `sim.js`): whoever stopped dead there would be stuck. To which side is worked out from the car and has to be turned back into the road's directions: the first version pushed a car that had spun round further into the drum.
- The stripe on the taxis had been gone since 2026-12-24, because its white came from a place on the sheet of signs that had moved when the sheet grew. It took a van with the same stripe to notice. `uvOf('white')`, like everything else.
- Two of the eight cars out of the side street in Shibuya were taxis with the light bar of a patrol car: `kind: 1 + (i % 3)`, and 3 is the patrol car.
- What draws (`parking.js`, `circuit.js`, `folk.js`) and what decides (`lot.js`, `laps.js`, `ways.js`) are kept apart, because the tests load the simulation without fonts or pictures.

## Testing without a graphics card

- Chrome needs all of these: `--enable-unsafe-webgpu --enable-features=Vulkan --use-webgpu-adapter=swiftshader --use-vulkan=swiftshader --use-angle=swiftshader`. With fewer, it finds an adapter that dies later. `tools/shot.mjs` takes pictures this way.
- **About five times faster:** Dawn, Chrome's WebGPU engine, running in Node on Mesa's software driver, with no browser (`tools/stage.mjs`, `tools/film.mjs`). A field with 8 exposures took about 2 seconds instead of 9 on two CPU cores. It's also a second driver, so it catches shaders that only work by luck on the first.
- `tools/hear.mjs` records the sound to a file, faster than real time. Check levels and a spectrogram. With `{ bare: true }` there is no recorder: 1 is then 20 pascal at the microphone, or 120 dB. `{ plain: true }` is a browser without the studio. `film.mjs` writes down what happened next to its film, and with that `hear.mjs` records the sound to go with it.
- `tools/car.mjs` walks round one car, any of the seven and every kind of it.
- `npm run check` opens the built page, draws with each camera, over the back seat, in the rain, in the garage, with the road map open, with the tape taken out, at the parking area, in the pits, at the big crossing in the evening, with an order sheet, just after sunrise, on the pass at noon and upright, and fails on an error in the console or a picture without lamps in it. At the same time `tools/controls.mjs` tries every control with a stand-in controller, keys, a mouse and fingers, and reads the words in three test languages. It does that in nine parts, in a browser each, as many side by side as the machine has cores for: on one that is too busy a tap takes so long that it is none.
- `npm test` needs no picture: the words (`tools/words.mjs`), the fullest card of a tape there can be, in ten languages (`tools/card.mjs`, which also draws one flat, to look at), the road test of `tools/handling.mjs`, the weather, the wipers and the same again on a wet road (`tools/rain.mjs`), the short jobs (`tools/rounds.mjs`), what the camera turns to by itself (`tools/glance.mjs`), a visit to the parking area (`tools/parking.mjs`), how to get out of there (`tools/turns.mjs`), the driver's hands (`tools/hands.mjs`), the order sheets and the parts (`tools/order.mjs`), what is kept and what every earlier build has kept (`tools/saves.mjs`), whether anything lies on a road, hangs over it or stands across it, whether the tunnels have their ceilings, and whether a bridge ends in the air (`tools/clear.mjs`), who is on the road at which hour, and whether anybody touches anybody then, on either side (`tools/hours.mjs`), everything off the expressway (`tools/town.mjs`: red lights, people on foot, the five places, the lay-bys, the way over the pass, the hours, and how quickly the car follows a key), an hour at the circuit (`tools/laps.mjs`), the scenes that play by themselves (`tools/attract.mjs`), and `tools/night.mjs`, which drives half an hour in fast forward, by itself, with random hands, and with a modelled player who sees the road a fifth of a second late and has a shaky thumb.

`npm run bench` times one picture at eighteen places and what the driving costs, on whatever machine it is started on. In this container the driving takes 0.2 to 0.4 ms a picture, a hundredth or two of the time there is.

With a card, the same tools use it: on an RTX 3060 Ti three seconds of film with 16 exposures took under 3 seconds.

## What it doesn't answer

- **Faces, and what people say.** Nobody has one, and nobody says a word one could understand. That is a decision, not a gap (CLAUDE.md). Up close the people outside are still plain shapes; on tape, at night and under blocks it is enough. The driver isn't one any more.
- **Broad daylight.** It is there now, and it holds up better than expected, but the city was built for the night: walls without windows, houses without doors, nothing in the rooms. No still was measured against it, because there is none by day in `reference/`.
- **Bounced light.** The sun throws shadows. What it lights does not light anything else, except for a share that is guessed.
- **What anything costs, and what earns money.** That is the owner's to decide (*A car made of parts*).
- **More than one avenue.** The street is one road with one famous crossing. The streets that cross it are scenery, and nobody can turn into them.
- **Phones and speakers.** It was built without a graphics card, a phone or speakers. On an RTX 3060 Ti it has since held 60 fields a second at all 16 exposures (7 to 9 ms each) and 24 frames of film (19 ms), on 2026-12-24. On a Samsung Galaxy S25 the finished game ran smoothly the same day, and the touch controls worked; how many exposures it settled on nobody has noted. The rain ran smoothly on it too, the day after, and by then the owner and a friend had played it on two different computers, with a controller as well. The parking area ran smoothly on the phone that same day. In software, standing there takes about as long as an open stretch of the loop, and less than a tunnel. The morning and the scenes were only measured in software. Speakers still need checking. `pace.js` finds out how many exposures there is time for, but it has only been tried on machines that don't exist. On an iPad, or in Safari at all, nobody has seen the game yet.
- **Other cars in the mirrors.** You see their lamps, not the cars.

`src/jp.woff2` is a subset of Noto Sans JP (SIL Open Font License 1.1), and `src/gecam/` and `src/sounds/` come from my-gecam (above). Everything else was written for this demo.
