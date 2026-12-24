// Films the demo outside the browser, one field at a time, to judge it in motion. See stage.mjs for what it needs.
//   node tools/film.mjs out.png 6 0 "D.sim.jump(1500)"      one settled picture
//   node tools/film.mjs out.rgb 6 3 "D.sim.jump(1140)"      three seconds, as raw 30 fps rgb24 pictures (960 x 720):
//   ffmpeg -f rawvideo -pix_fmt rgb24 -s 960x720 -framerate 30 -i out.rgb -crf 20 -pix_fmt yuv420p out.mp4
import fs from 'node:fs'
import { open, pixels, done, save } from './stage.mjs'
const [out = 'film.png', N = '6', secs = '0', setup = ''] = process.argv.slice(2),
  D = await open(+N),
  T = 1 / 60
new Function('D', setup)(D)
D.rec.fresh = true
const meter = D.sim.meter
D.sim.meter = [meter[0], 0.5, 0.5]
for (let i = 0; i < 6; i++) {
  D.advance(T)
  D.shoot(T)
}
D.sim.meter = meter // let the exposure settle first
if (out.endsWith('.png')) {
  D.show()
  await done()
  await save(out)
} else {
  const fd = fs.openSync(out, 'w'),
    n = Math.round(+secs * 60)
  for (let i = 0; i < n; i++) {
    D.advance(T)
    D.shoot(T)
    if (i % 2) {
      D.show()
      fs.writeSync(fd, await pixels())
    } else await done()
    if (i % 30 === 29) console.log(i + 1, 'of', n, 'fields')
  }
  fs.closeSync(fd)
}
process.exit(0)
