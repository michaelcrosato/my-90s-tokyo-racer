// The order sheets from the garages in town, and the two pages somebody keeps at the end of the car's book, flat, with no car round them.
//   node tools/order.mjs                    does everything fit, in ten languages, for a wide window and an upright one? And do the sums come out?
//   node tools/order.mjs out.png tune ar    draws one of them: gas, tyres, tune, body, store, or book
import { build } from 'esbuild'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url)),
  read = (f) => fs.readFileSync(root + 'src/' + f, 'utf8'),
  [out, which = 'tune', code = 'en'] = process.argv.slice(2),
  CODES = ['en', ...fs.readdirSync(root + 'src/translations').map((f) => f.slice(0, -5))],
  PX = { wide: [1536, 1088], tall: [860, 1214] } // as in papers.js
GlobalFonts.register(fs.readFileSync(root + 'src/jp.woff2'), 'JPSigns')
const words = {
  'game-lines': read('lines.json'),
  'game-translations': JSON.stringify(Object.fromEntries(CODES.slice(1).map((c) => [c, JSON.parse(read(`translations/${c}.json`))]))),
}
globalThis.self = globalThis
globalThis.document = { getElementById: (id) => ({ textContent: words[id] }), documentElement: {} }
const made = await build({
  stdin: {
    contents:
      "export * from './order.js'; export * from './parts.js'; export { Book, STAMPS } from './book.js'; export { pages, contents } from './manual.js'; export * as L from './lang.js'",
    resolveDir: root + 'src',
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  write: false,
  logLevel: 'error',
})
fs.mkdirSync(root + '.build', { recursive: true })
const file = root + '.build/order.' + process.pid + '.mjs'
fs.writeFileSync(file, made.outputFiles[0].text)
const { Order, sheet, Book, STAMPS, PARTS, JOBS, SLOTS, STOCK, SHOPS, choices, tune, measure, pages, contents, L } = await import(
  pathToFileURL(file).href
)
fs.unlinkSync(file)

const when = (mins) => new Intl.DateTimeFormat(L.lang, { hour: 'numeric', minute: '2-digit' }).format(new Date(1993, 9, 18, 2, 47 + mins)),
  longest = (list) => [...list].sort((a, b) => b.length - a.length)[0],
  draw = (g, px, o) => sheet(g, px, { t: L.t, lang: L.lang, dir: L.dir, when, tall: px[0] < px[1], ...o }),
  // a car that has been everywhere, with the longest names on it
  used = () => {
    const b = new Book(null)
    b.fit({ parts: Object.fromEntries(SLOTS.map((s) => [s, longest(choices(s).map((p) => p.id))])) })
    Object.assign(b, { km: 128431, dirt: 0.9, tank: 23 })
    STAMPS.forEach((n, i) => i % 5 && b.stamp(n, 3000 * i))
    return b
  }

if (out) {
  L.speak(code)
  const c = createCanvas(PX.wide[0] + PX.tall[0] + 20, 1214),
    g = c.getContext('2d')
  let x = 0
  for (const px of [PX.wide, PX.tall]) {
    const p = createCanvas(...px),
      h = p.getContext('2d'),
      tall = px[0] < px[1]
    if (which === 'book') {
      const sheets = contents('pad', (a) => a, L.t, tall, used()),
        at = Math.ceil(sheets.length / (tall ? 1 : 2)) - 1
      pages(h, px, { tall, sheets, at, t: L.t, lang: L.lang, dir: L.dir })
    } else {
      const q = new Order(which, new Book(null))
      q.rows.forEach((r, i) => (r.at = i % 3 === 1 ? 0 : (i + 1) % r.list.length))
      q.row = Math.min(1, q.last - 1)
      if (which === 'tune') q.rows[1].at = 2
      draw(h, px, { order: q })
    }
    g.drawImage(p, x, 0)
    x += px[0] + 20
  }
  fs.writeFileSync(out, c.toBuffer('image/png'))
  process.exit(0)
}

let bad = 0
const tell = (ok, what, more = '') => {
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${what}${more ? `  ${more}` : ''}`)
}
// ---- whatever is written on them has to stay on the paper, and stay large enough to be read
{
  const small = [],
    over = []
  for (const c of CODES) {
    L.speak(c)
    for (const [shape, px] of Object.entries(PX)) {
      const canvas = createCanvas(...px),
        g = canvas.getContext('2d'),
        fill = g.fillText.bind(g)
      let where = ''
      g.fillText = (s, x, y) => {
        const { width: w } = g.measureText(s),
          a = g.textAlign === 'center' ? x - w / 2 : (g.textAlign === 'end') !== (g.direction === 'rtl') ? x - w : x,
          m = g.getTransform(),
          size = +/([\d.]+)px/.exec(g.font)[1]
        if (!m.b && (m.e + a < -3 || m.e + a + w > px[0] + 3)) over.push(`${c} ${shape} ${where}: ${s}`)
        if (size < 17 && s.length > 1) small.push(`${c} ${shape} ${where}: ${s} (${size})`)
        fill(s, x, y)
      }
      for (const shop of Object.keys(SHOPS)) {
        const q = new Order(shop, new Book(null))
        for (let row = 0; row <= q.last; row++) {
          where = `${shop} ${row}`
          q.row = row
          // everything ordered, and each time another one of each
          q.rows.forEach((r) => (r.at = (row + 1) % r.list.length))
          const spots = draw(g, px, { order: q })
          if (spots.some((s) => s.u - s.w / 2 < -0.01 || s.u + s.w / 2 > 1.01 || s.v + s.h / 2 > 1.01))
            over.push(`${c} ${shape} ${where}: a line`)
        }
      }
      const sheets = contents('keys', (a) => a, L.t, shape === 'tall', used())
      for (let at = 0; at < Math.ceil(sheets.length / (shape === 'tall' ? 1 : 2)); at++) {
        where = 'book ' + at
        pages(g, px, { tall: shape === 'tall', sheets, at, t: L.t, lang: c, dir: L.dir })
      }
    }
  }
  tell(!over.length, 'nothing runs off the paper, in ten languages', over.slice(0, 4).join(' | '))
  tell(
    small.length < 40,
    'and hardly anything is too small to read',
    `${small.length} ${small.slice(0, process.env.ALL ? 200 : 3).join(' | ')}`,
  )
}
// ---- every part does something, and what it does is what one would expect of it
{
  const m = (set) => measure(tune({ ...STOCK, ...set })),
    now = m({}),
    one = (id) => m({ [id.split('.')[0]]: id }),
    same = PARTS.filter((p) => p.id !== STOCK[p.slot] && p.slot !== 'paint' && p.slot !== 'diff').filter((p) => {
      const a = one(p.id)
      return ['ps', 'kg', 'zero', 'quarter', 'top', 'stop', 'g'].every((k) => Math.abs(a[k] - now[k]) < 1e-3)
    })
  tell(!same.length, 'every part changes something that can be measured', same.map((p) => p.id).join(' '))
  tell(
    Math.abs(now.ps - 309) < 6 && now.zero > 5 && now.zero < 6.6 && now.top > 265 && now.top < 290,
    'the car as it left the factory',
    `${now.ps.toFixed(0)} PS, ${now.zero.toFixed(1)} s, ${now.quarter.toFixed(1)} s, ${now.top.toFixed(0)} km/h, ${now.stop.toFixed(1)} m, ${now.g.toFixed(2)} g`,
  )
  const [semi, rs, rain] = ['tyres.semi', 'tyres.rs', 'tyres.rain'].map(one)
  tell(
    semi.g > rs.g && rs.g > now.g && now.g > rain.g,
    'the stickier the tyre, the faster round a bend',
    [semi, rs, now, rain].map((x) => x.g.toFixed(2)).join(' > '),
  )
  const wet = (id) => {
    const c = tune({ ...STOCK, tyres: id })
    return c.grip * (1 - c.wet)
  }
  tell(wet('tyres.rain') > wet('tyres.touring') && wet('tyres.touring') > wet('tyres.semi'), 'and in the rain it is the other way round')
  const [six, eight, full] = ['turbo.six', 'turbo.eight', 'brain.full'].map(one)
  tell(
    eight.ps > six.ps + 60 && six.ps > now.ps + 40 && full.ps > now.ps + 20,
    'more pressure, more power',
    [now, six, eight].map((x) => x.ps.toFixed(0)).join(' < '),
  )
  tell(
    eight.zero > six.zero && eight.top > six.top,
    'but a large turbo takes its time',
    `${eight.zero.toFixed(1)} s to a hundred, and ${eight.top.toFixed(0)} km/h`,
  )
  const [gt, bare, four, short] = ['wing.gt', 'weight.bare', 'brakes.four', 'gears.short'].map(one)
  tell(
    gt.top < now.top - 3 && bare.kg < now.kg - 70 && four.stop < now.stop - 2 && short.top < now.top - 4,
    'a big wing costs speed, nothing in the back saves weight, big brakes save metres',
  )
  const all = m({
    pipe: 'pipe.titan',
    cooler: 'cooler.front',
    brain: 'brain.full',
    turbo: 'turbo.eight',
    gears: 'gears.six',
    tyres: 'tyres.semi',
    weight: 'weight.bare',
  })
  tell(
    all.ps > 520 && all.ps < 700 && all.quarter < now.quarter - 0.8,
    'and all of it together is as much as such cars had',
    `${all.ps.toFixed(0)} PS, ${all.quarter.toFixed(1)} s over 400 m`,
  )
}
// ---- the booklet
{
  const b = new Book(null),
    q = new Order('tyres', b)
  q.turn(1)
  q.move(1)
  q.turn(-1)
  tell(
    Object.keys(q.changes.parts).length === 2 && q.work.mins === 65 && !q.missing.length && q.price === 0,
    'two things ordered, an hour and five minutes, and nothing to pay',
  )
  b.fit(q.changes)
  tell(b.fitted.tyres === 'tyres.rs' && b.owned.includes('tyres.rs') && b.owned.length === 2, 'they are on the car, and they are yours')
  const again = new Book(JSON.parse(JSON.stringify(b.pack())))
  tell(JSON.stringify(again.pack()) === JSON.stringify(b.pack()), 'and still there tomorrow')
  const junk = new Book({
    fitted: { tyres: 'turbo.six', paint: 7, wing: 'wing.none' },
    owned: 'x',
    stamps: { sea: 'yes', moon: 3 },
    km: 'far',
    tank: 9e9,
    purse: NaN,
  })
  tell(
    JSON.stringify(junk.fitted) === JSON.stringify(STOCK) && !Object.keys(junk.stamps).length && junk.km === 0 && junk.tank === 70,
    'whatever else somebody has written into it is ignored',
  )
  // As soon as something has a price or has to be earned, the sheet knows.
  const p = PARTS.find((x) => x.id === 'turbo.eight')
  Object.assign(p, { price: 480000, needs: ['pass'] })
  b.purse = 500000
  const w = new Order('tune', b)
  w.row = 1
  w.turn(2)
  tell(w.missing[0]?.needs[0] === 'pass' && w.price === 480000, 'with a price and a condition on it, it can be refused')
  b.fit(w.changes)
  tell(b.fitted.turbo === 'turbo.old' && b.purse === 500000, 'and then it stays where it is, and so does the money')
  b.stamp('pass', 100)
  tell(!w.missing.length, 'over the pass once, and one may have it')
  b.fit(w.changes)
  tell(b.fitted.turbo === 'turbo.eight' && b.purse === 20000 && b.price('turbo.eight') === 0, 'it is paid for once')
  Object.assign(p, { price: null, needs: null })
  tell(
    PARTS.every((x) => x.price === null && x.needs === null) && JOBS.every((j) => j.price === null && j.needs === null),
    'today nothing costs anything, and everybody may have it',
  )
}
console.log(bad ? `\n${bad} went wrong` : '\nall of it is in order')
process.exitCode = bad ? 1 : 0
