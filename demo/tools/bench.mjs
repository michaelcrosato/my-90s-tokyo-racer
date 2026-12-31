// How fast is it here? node tools/bench.mjs [exposures] [width x height] [part of a place's name]
// Opens the built page's own code in Chrome, on the graphics card if it can be reached, and times one picture at some twenty places, by
// night and by day. Then what the driving itself costs, without a picture. Run `npm run build` first, or `npm run bench`.
import { open, page } from './browser.mjs'
import { load } from './sim.mjs'
const [N = '16', size = '1920x1080', only = ''] = process.argv.slice(2),
  [width, height] = size.split('x').map(Number),
  ROOM = 1000 / 60 // milliseconds there are for a picture

// ---- the driving. A second of it is worked out over and over, for the car and everybody else on the road.
{
  const { net, make } = await load()
  for (const [name, from, hour] of [
    ['the city, with its traffic', net.loop.from + 600],
    ['the city, in the rush hour', net.loop.from + 600, 8.5],
    ['the parking area, with its people', net.park.from + net.park.lot.from + 60],
    ['the circuit', net.circuit.from + 600],
    ['the street, with everybody on foot', net.street.from + net.street.city.cross - 60, 18],
    ['the pass', net.roads.find((r) => r.name === 'hakone').from + 5000],
  ]) {
    const S = make()
    if (hour) S.hour = hour * 3600 - 10031 - S.t
    S.jump(from)
    for (let i = 0; i < 600; i++) S.step(1 / 60)
    const t = performance.now()
    let n = 0
    while (performance.now() - t < 900) {
      for (let i = 0; i < 60; i++) S.step(1 / 60)
      S.events.length = 0
      n += 60
    }
    const ms = (performance.now() - t) / n
    console.log(
      `driving in ${name}`.padEnd(48),
      `${(ms * 1000).toFixed(0)} µs a picture, ${((100 * ms) / ROOM).toFixed(1)}% of what there is time for`,
    )
  }
}

// ---- the picture
const PLACES = {
  'Inner Loop, in town': { r: 'loop', s: 560 },
  'Inner Loop, the long tunnel': { r: 'loop', s: 1400 },
  'Shinjuku, all its signs': { r: 'towers', s: 2360 },
  'Shinjuku in the rain': { r: 'towers', s: 2360, rain: true },
  'the big bridge': { r: 'bay', s: 1700 },
  'the works': { r: 'link', s: 1900 },
  'the parking area': { r: 'park', s: 375 },
  'the circuit, along the pits': { r: 'circuit', s: 150 },
  'the circuit, the hairpin': { r: 'circuit', s: 742 },
  'the circuit in the rain': { r: 'circuit', s: 742, rain: true },
  'the circuit, the long straight': { r: 'circuit', s: 1450 },
  'Inner Loop at noon': { r: 'loop', s: 560, h: 12 },
  'Inner Loop, in the rush hour': { r: 'loop', s: 3000, h: 8.5 },
  'Shibuya, the big crossing': { r: 'street', s: 1514, h: 20 },
  'Shibuya at noon': { r: 'street', s: 1514, h: 12 },
  'the street, further down': { r: 'street', s: 1900, h: 22 },
  'the pass at night': { r: 'hakone', s: 5200 },
  'the pass at noon': { r: 'hakone', s: 5200, h: 12 },
  'the coast at noon': { r: 'shonan', s: 900, h: 12 },
}
const { browser, page: p, errors, card } = await open(page('test.html'), { width, height })
console.log(`\n${card}, ${width} x ${height}, ${N} exposures`)
await p.evaluate((n) => window.go({ N: n }), +N)
const all = []
for (const [name, at] of Object.entries(PLACES)) {
  if (!name.includes(only)) continue
  const ms = await p.evaluate(async ({ r, s, rain, h = 3 }) => {
    const D = window.D,
      { sim: S, net } = D,
      road = [...net.roads, net.circuit].find((q) => q.name === r),
      done = () => D.renderer.backend.device.queue.onSubmittedWorkDone(),
      T = 1 / 60
    S.weather.mode = rain ? 'rain' : 'dry'
    D.night.road({ S: road.from + s, clock: 0 })
    if (h !== 3) D.night.clock(h * 3600)
    S.weather.settle(0)
    const one = async () => {
      const t = performance.now()
      D.advance(T, (dt) => D.night.step(dt))
      S.events.length = 0
      D.shoot(T)
      D.show()
      await done()
      return performance.now() - t
    }
    // the first ones don't count: something may still have to be learned. Slow machines get fewer.
    let ms = 0
    for (let i = 0; i < 4 && !(i > 1 && ms > 500); i++) ms = await one()
    const n = Math.max(3, Math.min(120, Math.round(2500 / ms))),
      list = []
    for (let i = 0; i < n; i++) list.push(await one())
    list.sort((a, b) => a - b)
    return [list[n >> 1], list[Math.floor(n * 0.95)]]
  }, at)
  all.push(ms[0])
  console.log(name.padEnd(48), `${ms[0].toFixed(1).padStart(7)} ms, and 95 of 100 under ${ms[1].toFixed(1)}`)
}
const worst = Math.max(...all)
console.log(
  worst < ROOM * 0.6
    ? `\n✓ 60 pictures a second everywhere, with room to spare`
    : worst < ROOM
      ? `\n✓ 60 pictures a second everywhere, only just`
      : `\nat ${N} exposures the slowest place takes ${worst.toFixed(0)} ms. In the game it would take fewer exposures until it fits (${ROOM.toFixed(1)} ms).`,
)
for (const e of errors) console.log('! ' + e)
await browser.close()
