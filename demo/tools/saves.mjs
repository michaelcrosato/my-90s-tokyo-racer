// What is kept of the nights, by the rules of 52in1's saves.md (src/saves.js), on a storage of its own: node tools/saves.mjs
// Nothing is written before somebody plays, what can't be read stays where it is, it never gets too big, and what earlier builds have kept is still
// read. Their saves are in tools/saves/: each was written by the build of that day, with its own code. What somebody who plays sees of all this is
// tried in the page (controls.mjs, `kept` and `older`).
//   node tools/saves.mjs make 2027-01-31   drives a little in the built page and writes down what it keeps, for the tests of later builds. Do that
//                                          before FORM goes up (src/saves.js), while the page still writes the form there is.
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
const here = fileURLToPath(new URL('saves/', import.meta.url)),
  [what, name] = process.argv.slice(2)

if (what === 'make') {
  const { open } = await import('./browser.mjs'),
    { browser, page: p } = await open(new URL('../src/page.html', import.meta.url).href)
  await p.addInitScript(() => (window.BLIND = true))
  await p.goto(new URL('../night-tape.html', import.meta.url).href + '#n=2')
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 120000 })
  const made = await p.evaluate(() => {
    const { sim: S, net, night, dash, book } = D,
      // so many kilometres, and so many things worth remembering
      drive = (road, at, m, kinds) => {
        night.road({ S: net.roads.find((r) => r.name === road).from + at, clock: 1500 })
        S.auto = false
        kinds.forEach((kind, i) => {
          S.t += 60
          S.tape.t += 60
          S.tape.last = {}
          S.tape.waiting = null
          S.tape.mark(kind, 0.3 + 0.045 * i, { n: 1 + (i % 4), who: ['taxi', 'coupe', 'truck', 'saloon'][i % 4], kmh: 97, time: 78.426 })
          S.tape.write(S.tape.waiting)
          S.tape.waiting = null
        })
        S.tape.m += m
        for (let i = 0; i < 90; i++) {
          Object.assign(S, { auto: false, idle: 0 })
          Object.assign(S.input, { steer: 0, gas: 0.3, brake: 0 })
          S.step(1 / 60)
        }
      }
    drive('loop', 900, 12400, ['pass', 'tunnel', 'bend'])
    dash.hooks.renew()
    drive(
      ...['hakone', 2900, 21000],
      'pass steady bend tunnel bridge beside let shift stop coffee rain close slide fast wall lap summit sea scramble'.split(' '),
    )
    book.fit({ parts: { tyres: 'tyres.rs', paint: 'paint.white' }, jobs: ['charm'] })
    dash.turn(1, true, 'sky')
    dispatchEvent(new Event('pagehide'))
    const r = net.road(S.me.s)
    return { left: [r.name, Math.round((S.me.s - r.from) * 10) / 10], kept: { ...localStorage } }
  })
  await browser.close()
  fs.writeFileSync(`${here}${name}.json`, JSON.stringify(made, null, 2) + '\n')
  console.log(`tools/saves/${name}.json: left at ${made.left.join(' ')}, ${Object.keys(made.kept).join(', ')}`)
  process.exit()
}

const { load } = await import('./sim.mjs'),
  { lib, make } = await load(
    "export { Saves, NAMES, FORM } from './saves.js'; export { Book, STAMPS } from './book.js'; export { PARTS } from './parts.js'; export { tell } from './tape.js'",
  ),
  { Saves, NAMES, FORM, Book, STAMPS, PARTS, tell } = lib
let bad = 0
const ok = (right, what, more = '') => {
  if (!right) bad++
  console.log(`${right ? '✓' : '✗'} ${what.padEnd(78)} ${more}`)
}
// a storage that counts how often something is written, and can be full
const storage = (kept = {}) => {
  const all = new Map(Object.entries(kept)),
    box = {
      all,
      writes: 0,
      full: false,
      getItem: (k) => all.get(k) ?? null,
      setItem(k, v) {
        if (box.full) throw new Error('full')
        box.writes++
        all.set(k, String(v))
      },
      removeItem(k) {
        box.writes++
        all.delete(k)
      },
    }
  Object.defineProperty(globalThis, 'localStorage', { value: box, configurable: true, writable: true })
  return box
}
const text = (o) => JSON.stringify(o),
  names = Object.keys(NAMES),
  car = new Book({ fitted: {}, km: 12 }).pack()

// ---- the rules
{
  const { tags } = JSON.parse(fs.readFileSync(new URL('../src/hub.json', import.meta.url), 'utf8'))
  ok(tags['hub:saves'] === Object.values(NAMES).join(', '), '52in1 knows what they are called', tags['hub:saves'])
  let box = storage({ [NAMES.car]: text(car) }),
    saves = new Saves()
  ok(
    saves.read('car')?.km === 12 && !saves.write('car', { ...car, km: 0 }) && !box.writes,
    'whoever only looks in leaves everything as it was',
  )
  ok(saves.write('car', { ...car, km: 13 }, true) && box.writes === 1, 'but a dial can be turned in the garage')
  ok(!saves.write('shelf', [], true) && box.writes === 1, 'only not where there was nothing')
  ok(saves.begin() && saves.write('car', car) && box.all.get(NAMES.car) === text(car), 'whoever plays has it kept')
  box.writes = 0
  ok(saves.write('car', { ...car }) && !box.writes, 'and nothing is written twice')
  box.full = true
  ok(!saves.write('car', { ...car, km: 14 }) && box.all.get(NAMES.car) === text(car), 'a storage that is full is no accident')
  box.full = false
  ok(saves.write('car', { ...car, km: 14 }) && box.writes === 1, 'and when there is room again, it goes on')
  ok(saves.write('car', null) && !box.all.has(NAMES.car), 'what nobody would miss is not kept')

  for (const [why, kept] of [
    ['broken', 'x'],
    ['broken', '{"v":1'],
    ['broken', 'null'],
    ['broken', '{}'],
    ['broken', text({ ...car, v: null })],
    ['newer', text({ v: FORM + 1, km: 5 })],
  ]) {
    box = storage(Object.fromEntries(names.map((n) => [NAMES[n], kept])))
    saves = new Saves()
    const said = names.every((n) => saves.read(n) === null && saves.lost[n] === why),
      stays = !saves.begin() && names.every((n) => !saves.write(n, [])) && !saves.write('car', car, true) && !box.writes,
      goes = saves.begin(true) && !box.all.size && saves.write('car', car) && new Saves().read('car').km === 12
    ok(said && stays && goes, `${why} (${kept}): it stays until somebody agrees that it goes`, [said, stays, goes].join())
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('none')
    },
  })
  saves = new Saves()
  ok(saves.begin() && saves.read('car') === null && !saves.write('car', car), 'and where there is no storage at all, one can still drive')
}

// ---- how big it gets: forty tapes on the shelf with a full card each, one in the camera that has run for ten hours, and a car with every part there is
{
  const S = make()
  S.tape.fresh()
  S.t = 85000
  for (let i = 0; i < 4000; i++) {
    const [kind, o] = [
      ['scramble', {}],
      ['pass', { n: 12, who: 'saloon' }],
      ['close', { who: 'saloon' }],
      ['best', { time: 78.426 }],
      ['steady', { kmh: 195, n: 12 }],
    ][i % 5]
    S.tape.last = {}
    S.tape.waiting = null
    S.tape.t += 9.123456
    S.tape.mark(kind, ((i * 7) % 11) / 10, o)
    S.tape.write(S.tape.waiting)
  }
  Object.assign(S.tape, { m: 987654.321, top: 71.23456 })
  S.tape.roads = ['loop', 'bay', 'towers', 'link', 'park', 'hakone', 'shonan', 'street', 'circuit', 'bay']
  const book = new Book(),
    card = { v: FORM, no: 40, ...S.tape.card() },
    tape = {
      ...{ v: FORM, no: 41, tape: S.tape.pack(), road: 'street', at: 1234.5, S: 45678.9, d: -1.7 },
      ...{ clock: 85000.1, seed: 99999, can: 1, late: 12345.6 },
    }
  Object.assign(book, { owned: PARTS.map((q) => q.id), km: 123456.789, night: { sky: 'change', clock: 82800 } })
  Object.assign(book.stamps, Object.fromEntries(STAMPS.map((n) => [n, 85000])))
  // the way 52in1 sends it off: 60,000 bytes is what a page can still get rid of while it is being closed
  const kept = { [NAMES.car]: text(book.pack()), [NAMES.shelf]: text(Array(40).fill(card)), [NAMES.tape]: text(tape) },
    size = new TextEncoder().encode(text({ data: kept })).length
  ok(
    card.marks.length === 12 && card.more === 3988 && size < 60000,
    'forty tapes, and it is still small',
    `${size} bytes, ${text(card).length} a tape`,
  )
  ok(!/null|NaN/.test(text([card, tape])), 'and every number in it is one')
}

// ---- what earlier builds have kept
const forms = new Set()
for (const file of fs.readdirSync(here).sort()) {
  const { kept } = JSON.parse(fs.readFileSync(here + file, 'utf8')),
    box = storage(kept),
    saves = new Saves(),
    [was, shelf, left] = names.map((n) => saves.read(n)),
    S = make(),
    wrong = []
  if (Object.keys(saves.lost).length) wrong.push('lost ' + Object.keys(saves.lost).join())
  if (names.some((n) => n !== 'shelf' && NAMES[n] in kept)) forms.add(left?.v ?? 1)
  if (was) {
    const book = new Book(was)
    for (const k of ['fitted', 'owned', 'stamps', 'km', 'charm'])
      if (!isDeepStrictEqual(book[k], was[k])) wrong.push(`another ${k}: ${text(book[k])}`)
  }
  if (left) {
    // the same dozen moments, and the same words about them, before it goes back into the camera and after
    const best = [...left.tape.marks].sort((a, b) => b.v - a.v).slice(0, 12),
      read = (s) => text(tell(s.tape.card(), 7)),
      n = left.tape.n ?? left.tape.marks.length
    S.tape.unpack(left.tape)
    const card = S.tape.card()
    if (text(card.marks.map((m) => m.no)) !== text(best.map((m) => m.no).sort((a, b) => a - b))) wrong.push('other moments')
    if (card.more !== n - card.marks.length) wrong.push(`${card.more} more`)
    const next = make()
    next.tape.unpack(JSON.parse(text(S.tape.pack())))
    if (read(next) !== read(S) || next.tape.card().more !== card.more) wrong.push('it reads differently the next day')
    if (Math.abs(next.tape.m - left.tape.m) > 0.1 || next.tape.roads.at(-1) !== left.tape.roads.at(-1)) wrong.push('it is somewhere else')
  }
  for (const [i, c] of [...(shelf || []), ...(left ? [S.tape.card()] : [])].entries()) {
    const q = tell(c, i + 1),
      odd = [q.no, q.date, q.far, q.word, ...q.roads.map((r) => r.own), ...q.marks.flatMap((m) => [m.at, m.text, m.time])].filter(
        (s) => !s || /undefined|NaN|null|[{}]|\[object|^(mark|word|place|road)\./.test(s),
      )
    if (odd.length || !q.roads.length || !q.marks.length) wrong.push(`card ${i + 1}: ${text(odd)}`)
  }
  ok(
    !wrong.length && !box.writes,
    `${file}: everything in it is still there`,
    wrong.join(' | ') || Object.keys(kept).join(' ').replaceAll('night-tape.', ''),
  )
}
ok(
  Array.from({ length: FORM - 1 }, (_, i) => i + 1).every((v) => forms.has(v)),
  'there is a save of every form there was before this one',
  [...forms].join(' '),
)
console.log(bad ? `✗ ${bad} of them went wrong` : '✓ it is all kept')
process.exit(bad ? 1 : 0)
