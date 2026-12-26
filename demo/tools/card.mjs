// The card of a tape, flat, with no car round it.
//   node tools/card.mjs                 does the fullest card there can be fit, in ten languages, for a wide window and an upright one?
//   node tools/card.mjs out.png ar      draws one: its sides for a wide window, those for an upright one, and the cassette
import { build } from 'esbuild'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url)),
  read = (f) => fs.readFileSync(root + 'src/' + f, 'utf8'),
  [out, code = 'en'] = process.argv.slice(2),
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
      "export * from './card.js'; export { writable } from './pen.js'; export { tell, SIGNS } from './tape.js'; export * as L from './lang.js'",
    resolveDir: root + 'src',
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  write: false,
  logLevel: 'error',
})
fs.mkdirSync(root + '.build', { recursive: true })
const file = root + '.build/card.' + process.pid + '.mjs'
fs.writeFileSync(file, made.outputFiles[0].text)
const { card, sides, shell, writable, tell, SIGNS, L } = await import(pathToFileURL(file).href)
fs.unlinkSync(file)

// every moment there is, with the longest things that can stand in it
const { lines } = JSON.parse(words['game-lines']),
  ids = (what) =>
    Object.keys(lines)
      .filter((id) => id.startsWith(what + '.'))
      .map((id) => id.slice(what.length + 1)),
  places = ids('place'),
  mark = (id, i, at) => ({ id, kind: id.split('.')[0], at, no: i + 1, clock: 9000 + i, who: 'coupe', n: 27, kmh: 188, time: 71.24 }),
  tape = (marks, word, o = {}) => ({ km: 118.4, minutes: 86, quiet: 34, loud: 28, way: Object.keys(SIGNS), word, marks, ...o })
const g = createCanvas(...PX.wide).getContext('2d')
let bad = 0
if (!out) {
  for (const c of CODES) {
    L.speak(c)
    const all = tell(
        tape(
          ids('mark').map((id, i) => mark(id, i, places[i % places.length])),
          'both',
        ),
        88,
      ),
      longest = (list) => [...list].sort((a, b) => b.length - a.length)[0],
      full = {
        ...all,
        marks: [...all.marks]
          .sort((a, b) => b.text.length - a.text.length)
          .slice(0, 12)
          .map((m) => ({ ...m, at: longest(all.marks.map((m) => m.at)) })),
        word: longest(ids('word').map((w) => tell(tape([], w), 1).word)),
      },
      o = { lang: L.lang, dir: L.dir },
      said = []
    for (const [name, px] of Object.entries(PX)) {
      const plan = sides(g, px, full, { ...o, tall: name === 'tall' }),
        lists = plan.sides
          .flat()
          .filter(Array.isArray)
          .filter((l) => l.length)
      if (lists.length > 3 || lists.flat().length !== 12) said.push(`${name}: ${lists.flat().length} moments on ${lists.length} panels`)
      if (plan.size < 17) said.push(`${name}: too small to read, ${plan.size}`)
      said.push(`${name} ${plan.size}`)
    }
    // what can be written by hand should be: a letter the pen doesn't know turns the whole line into print
    const strange = /^(ar|bn|hi|zh)/.test(c)
      ? []
      : [
          ...new Set(
            [...all.marks.flatMap((m) => [m.text, m.at]), all.no, all.date, all.far, full.word, ...all.roads.map((r) => r.own)].join(''),
          ),
        ].filter((q) => !writable(q))
    if (strange.length) said.push('the pen does not know ' + strange.join(' '))
    const fine = !said.some((s) => /panels|small|know/.test(s))
    if (!fine) bad++
    console.log(`${fine ? '✓' : '✗'} ${c.padEnd(8)} ${said.join(', ')}`)
  }
  console.log(bad ? `✗ ${bad} of them went wrong` : '✓ the fullest card fits')
} else {
  L.speak(code)
  const night = [
      'pass.one',
      'tunnel.one',
      'bridge.one',
      'sight.wheel',
      'coffee.one',
      'patrol.one',
      'convoy',
      'spill',
      'close.paper',
      'slide.long',
      'lap',
      'taxi',
    ],
    w = tell(
      tape(
        night.map((id, i) => ({ ...mark(id, i, places[(i * 5) % places.length]), who: 'truck', n: 4, clock: 420 * i })),
        'both',
        { quiet: 13, loud: 7 },
      ),
      3,
    ),
    o = { lang: L.lang, dir: L.dir },
    big = createCanvas(3172, 2360),
    b = big.getContext('2d')
  b.fillStyle = '#444'
  b.fillRect(0, 0, 3172, 2360)
  for (const [name, px] of Object.entries(PX)) {
    const tall = name === 'tall',
      plan = sides(g, px, w, { ...o, tall })
    plan.sides.forEach((_, at) => {
      const c = createCanvas(...px)
      card(c.getContext('2d'), px, w, { ...o, tall, at, plan })
      b.drawImage(c, at * (tall ? 780 : 1580), tall ? 1130 : 10, ...(tall ? [760, 1073] : px))
    })
  }
  shell(b, [2470, 1700, 672, 442], { no: 3, name: w.roads.at(-1).own, dir: L.dir })
  fs.writeFileSync(out, big.toBuffer('image/png'))
}
process.exit(bad ? 1 : 0)
