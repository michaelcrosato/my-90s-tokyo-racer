// npm run check: does the built page start, draw a night with lamps in it, and keep the console clean? With every camera, once with
// the head turned, because the back of the cabin is only drawn then, once in the rain, once in the garage, once with the road map open,
// once with the tape in somebody's hand and its card next to it, once at the parking area among people, once in the pits of the circuit,
// once in the evening at the big crossing, once with an order sheet from the tyre shop, once just after sunrise, once on the pass at noon, and
// once in a window that stands upright.
// It draws one still picture of each, so it also passes without a graphics card, only slower.
// At the same time controls.mjs tries every button. node tools/check.mjs pictures leaves that out.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { open } from './browser.mjs'
const controls = process.argv.includes('pictures')
  ? null
  : new Promise((done) => {
      const c = spawn(process.execPath, [fileURLToPath(new URL('controls.mjs', import.meta.url))])
      let said = ''
      c.stdout.on('data', (d) => (said += d))
      c.stderr.on('data', (d) => (said += d))
      c.on('close', (code) => done({ code, said }))
    })
// #hold stops the page after its first picture, n is the number of exposures
const { browser, page: p, errors, card } = await open(new URL('../night-tape.html', import.meta.url).href + '#hold&n=2'),
  wrong = []
const settled = () => document.body.dataset.ready === '1' || !document.querySelector('#msg').hidden
await p.waitForFunction(settled, null, { timeout: 120000 }).catch(() => wrong.push('the page never got ready'))
const said = await p.evaluate(() => document.querySelector('#msg').innerText)
if (said) wrong.push('the page says: ' + said.replace(/\s+/g, ' '))
if (!wrong.length)
  for (const view of [
    'tape',
    'film',
    'none',
    'back',
    'rain',
    'garage',
    'map',
    'card',
    'parking',
    'pits',
    'crossing',
    'sheet',
    'morning',
    'pass',
    'upright',
  ]) {
    if (view === 'upright') {
      await p.setViewportSize({ width: 390, height: 844 })
      await p
        .waitForFunction(() => D.rec.aspect < 1, null, { timeout: 5000 })
        .catch(() => wrong.push('the picture does not follow the window'))
    }
    const { turned, fills, wet, met, day, paper, held, crowd, sheet } = await p.evaluate(async (view) => {
      const D = window.D,
        device = view === 'film' || view === 'none' ? view : 'tape'
      if (view === 'back') {
        D.sim.head = [1, 0]
        for (let i = 0; i < 40; i++) D.sim.step(1 / 60)
      }
      if (view === 'rain') {
        const { weather } = D.sim
        D.sim.head = [0, 0]
        weather.mode = 'rain'
        D.night.road({ S: D.net.roads[2].from + 2392, d: 1.2 })
        for (let i = 0; i < 50; i++) D.sim.step(1 / 60)
      }
      if (view === 'garage') {
        D.sim.weather.mode = 'dry'
        D.night.park()
      }
      if (view === 'map' || view === 'card') {
        const { tape } = D.sim
        D.dash.clear()
        if (view === 'card')
          tape.unpack({
            ...tape.pack(),
            ...{ t: 900, m: 21000, roads: ['loop', 'bay', 'park'] },
            marks: ['tunnel.one', 'slide.one', 'coffee.one', 'dawn'].map((id, i) => ({
              ...{ id, kind: id.split('.')[0], at: 'park', v: 1, no: i + 1 },
              ...{ t: 300 * i, clock: 300 * i },
            })),
          })
        D.dash.take(view)
        for (let i = 0; i < 90; i++) {
          D.night.step(1 / 60)
          D.dash.step(1 / 60)
          D.papers.step(1 / 60)
        }
      }
      if (view === 'parking') {
        D.dash.clear()
        D.night.road({ S: D.net.park.from + D.net.park.lot.from + 106, d: -5.6 })
        for (let i = 0; i < 40; i++) D.sim.step(1 / 60)
      }
      if (view === 'pits') {
        D.night.road({ S: D.net.circuit.from + 172, clock: 3300 })
        Object.assign(D.sim.me, { d: 12.2, psi: 0 })
        D.sim.drive.roll_at(3)
        D.sim.auto = false
        for (let i = 0; i < 40; i++) D.sim.step(1 / 60)
      }
      if (view === 'crossing') {
        const { street } = D.net
        D.night.road({ S: street.from + street.city.cross - 52, d: -1.7, clock: 18 * 3600 - 10031 })
        for (let i = 0; i < 40; i++) D.sim.step(1 / 60)
      }
      if (view === 'sheet') {
        const { street } = D.net,
          shop = street.city.shops.find((q) => q.name === 'tyres')
        D.night.road({ S: street.from + (shop.from + shop.to) / 2, d: -8 })
        Object.assign(D.sim.me, { d: -8, v: 0, psi: 0 })
        D.sim.drive.roll_at(0)
        D.sim.auto = false
        for (let i = 0; i < 1200 && !(D.dash.sheet === 'order' && D.papers.p === 1); i++) {
          D.sim.idle = 0
          D.night.step(1 / 60)
          D.dash.step(1 / 60)
          D.papers.step(1 / 60)
        }
      }
      if (view === 'morning') {
        D.dash.clear()
        D.night.road({ S: D.net.roads[1].from + 1700, d: -1.7, clock: 13200 })
        for (let i = 0; i < 20; i++) D.sim.step(1 / 60)
      }
      if (view === 'pass') {
        D.night.road({ S: D.net.roads.find((r) => r.name === 'hakone').from + 5200, d: -1.7, clock: 12 * 3600 - 10031 })
        for (let i = 0; i < 20; i++) D.sim.step(1 / 60)
      }
      if (view === 'upright') D.night.road()
      D.rec.use(device)
      D.rec.fresh = true
      D.rec.say([])
      // a few fields, so that the exposure settles and both halves of the picture are there. Without a camera one is enough.
      for (let i = 0; i < ({ tape: 4, garage: 3, none: 1 }[view] ?? 2); i++) {
        D.advance(1 / 60, (dt) => {
          D.night.step(dt)
          if (view === 'map' || view === 'card' || view === 'sheet') D.dash.step(dt)
        })
        D.shoot(1 / 60)
      }
      D.show()
      await D.renderer.backend.device.queue.onSubmittedWorkDone()
      const c = document.querySelector('#c').getBoundingClientRect()
      return {
        turned: D.sim.op.turn,
        met: D.sim.yard.here && D.sim.yard.folk.filter((f) => f.level).length, // people close enough to get blocks over their faces
        day: D.sim.day,
        crowd: D.sim.city.here && D.sim.city.crowd.all.filter((w) => !w.off).length,
        sheet: D.dash.sheet,
        paper: D.papers.p,
        held: D.papers.tape.q,
        wet: D.sim.weather.wet > 0.8 && D.sim.weather.glass.load > 0.01 && D.rain.fall.visible,
        fills: c.width === innerWidth && c.height === innerHeight && Math.abs(D.rec.aspect - innerWidth / innerHeight) < 0.01,
      }
    }, view)
    if (view === 'back' && !(turned > 2)) wrong.push('the head does not turn')
    if (view === 'map' && paper !== 1) wrong.push('the map does not unfold')
    if (view === 'card' && !(paper === 1 && held === 1)) wrong.push('the tape does not come out')
    if (view === 'rain' && !wet) wrong.push('it does not rain')
    if (view === 'parking' && !(met > 1)) wrong.push('there is nobody at the parking area')
    if (view === 'pits' && !(met > 1)) wrong.push('there is nobody in the pits')
    if (view === 'crossing' && !(crowd > 120)) wrong.push('nobody walks over the big crossing')
    if (view === 'sheet' && !(sheet === 'order' && paper === 1)) wrong.push('nobody comes with an order sheet')
    if ((view === 'morning' || view === 'pass') && !(day > 0.9)) wrong.push(view + ': it does not get light')
    if (!fills) wrong.push(view + ': the picture does not fill the window')
    const im = await loadImage(await p.screenshot({ timeout: 120000 })),
      g = createCanvas(im.width, im.height).getContext('2d')
    g.drawImage(im, 0, 0)
    const d = g.getImageData(0, 0, im.width, im.height * 0.72).data // above the date, which is bright whatever happens
    let lit = 0,
      dark = 0
    for (let i = 0; i < d.length; i += 4) {
      const y = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]
      if (y > 150) lit++
      if (y < 60) dark++
    }
    const share = (n) => +((n * 400) / d.length).toFixed(2)
    console.log(view.padEnd(8), '|', share(lit) + '% lit,', share(dark) + '% dark')
    if (share(lit) < (view === 'garage' ? 0.01 : 0.1)) wrong.push(view + ': no lamps in the picture')
    if (share(lit) > 85) wrong.push(view + ': burnt out')
    const light = view === 'morning' || view === 'pass'
    if (light ? share(dark) > 55 : !['map', 'card', 'sheet', 'crossing'].includes(view) && share(dark) < 40)
      wrong.push(view + (light ? ': still night' : ': not a night picture'))
  }
for (const e of errors) wrong.push('console: ' + e)
await browser.close()
const tried = await controls
if (tried) {
  console.log(tried.said.trim())
  if (tried.code) wrong.push('the controls')
}
console.log(
  wrong.length
    ? wrong.map((w) => '✗ ' + w).join('\n')
    : `✓ night-tape.html starts, draws with every camera and does what it is told (${card})`,
)
process.exit(wrong.length ? 1 : 0)
