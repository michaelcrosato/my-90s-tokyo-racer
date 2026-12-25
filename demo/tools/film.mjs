// Films the demo outside the browser, one field at a time, to judge it in motion. See stage.mjs for what it needs.
//   node tools/film.mjs out.png 6 0 "D.sim.jump(1500)"      one settled picture
//   node tools/film.mjs out.rgb 6 3 "D.sim.jump(1140)"      three seconds, as raw 30 fps rgb24 pictures:
//   ffmpeg -f rawvideo -pix_fmt rgb24 -s 960x720 -framerate 30 -i out.rgb -crf 20 -pix_fmt yuv420p out.mp4
// W=1280 H=720 in front of it films another shape. `at` does something later on. The whole beginning, from the garage to the road:
//   node tools/film.mjs out.rgb 6 15 "D.night.park(); at(1, () => D.night.key())"
// What happened is written down next to the film (out.rgb.json), so that hear.mjs can record the sound to go with it.
import fs from 'node:fs'
import { open, pixels, done, save } from './stage.mjs'
const [out = 'film.png', N = '6', secs = '0', setup = ''] = process.argv.slice(2),
  D = await open(+N),
  T = 1 / 60,
  later = []
let gone = [T, 0]
const go = () => D.advance(T, (dt) => (gone = D.night.step(dt)))
new Function('D', 'at', setup)(D, (t, f) => later.push([t, f]))
later.sort((a, b) => a[0] - b[0])
D.rec.fresh = true
const meter = D.sim.meter
D.sim.meter = [meter[0], 0.5, 0.5]
for (let i = 0; i < 6; i++) {
  go()
  D.shoot(...gone)
}
D.sim.meter = meter // let the exposure settle first
if (out.endsWith('.png')) {
  D.show()
  await done()
  await save(out)
} else {
  const fd = fs.openSync(out, 'w'),
    n = Math.round(+secs * 60),
    events = []
  D.sim.events.length = 0
  for (let i = 0; i < n; i++) {
    while (later.length && later[0][0] <= i / 60) later.shift()[1]()
    go()
    for (const e of D.sim.events) events.push([+(i / 60).toFixed(3), e])
    D.sim.events.length = 0
    D.shoot(...gone)
    if (i % 2) {
      D.show()
      fs.writeSync(fd, await pixels())
    } else await done()
    if (i % 30 === 29) console.log(i + 1, 'of', n, 'fields')
  }
  fs.closeSync(fd)
  fs.writeFileSync(out + '.json', JSON.stringify(events))
}
process.exit(0)
