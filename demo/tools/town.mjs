// Off the expressway, with no picture: node tools/town.mjs [part ...]. The parts run side by side.
// In town everybody stops at a red light, and nobody on foot is ever inside a car, however rudely somebody drives. At each of the five places somebody
// comes with a sheet, and what is ordered is on the car afterwards. Out in the country one can pull in and wait for the morning. And the car gets
// everywhere by itself.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { load } from './sim.mjs'

const T = 1 / 60,
  L = -1.72,
  R = 1.72,
  EVENING = 18 * 3600 - 10031 // six o'clock, in seconds after the tape's first minute: then it is full
const PARTS = {
  // ---- a law-abiding driver: it drives itself down the avenue, from three different places
  lights: ({ net, make, tell, lib }) => {
    const st = net.street
    let knocks = 0,
      red = 0,
      stood = 0,
      inside = 0,
      walkers = 0,
      gone = 0
    for (const from of [760, 1180, 1560]) {
      const S = make()
      S.hour = EVENING - S.t
      S.jump(st.from + from, L)
      S.auto = true
      S.idle = 99
      const bang = S.bang.bind(S)
      S.bang = (k, what) => {
        knocks++
        bang(k, what)
      }
      let was = null
      for (let i = 0; i < 60 * 230; i++) {
        S.step(T)
        S.events.length = 0
        const at = S.me.s - st.from,
          on = net.road(S.me.s) === st
        if (on && S.me.v < 0.3) stood += T
        for (const [k, s] of st.city.lights.entries()) {
          const line = s - S.city.line(k, 1)
          if (on && was !== null && was < line && at >= line && S.city.phase(k)[0] > 1) red++
        }
        was = on ? at : null
        if (i % 6 === 0) inside += overrun(S, net, lib.sizes).length
        walkers = Math.max(walkers, S.city.crowd.all.filter((w) => !w.off).length)
        if (!on || at > 2900) {
          gone++
          break
        }
      }
    }
    tell(gone === 3 && !knocks, 'the car drives itself down the avenue and out again', `${knocks} knocks`)
    tell(!red && stood > 1, 'it stops at every red light', `${stood.toFixed(0)} s in all`)
    tell(walkers > 180 && !inside, 'and drives round everybody on foot', `${walkers} of them at once`)
  },
  // ---- and one who isn't: foot down, straight at the crossing while everybody walks
  ...Object.fromEntries(
    [0, 1].map((half) => [
      'rude' + (half + 1),
      ({ net, make, tell, lib }) => {
        const st = net.street,
          bad = []
        let held = 0
        for (let run = half; run < 16; run += 2) {
          const S = make(),
            at = 44 + (run % 8) * 2.2 // seconds into a round of the lights: at fifty they all set off
          S.t += (at - (S.t % 76) + 76) % 76
          S.hour = EVENING - S.t
          S.jump(st.from + 1430 - (run % 5) * 30, run % 4 < 2 ? L : R)
          S.auto = false
          for (let i = 0; i < 60 * 40 && S.me.s - st.from < 1640; i++) {
            Object.assign(S.input, { gas: 1, brake: 0, steer: 0, along: true, help: true })
            S.idle = 0
            S.step(T)
            S.events.length = 0
            if (S.city.held) held += T
            bad.push(...overrun(S, net, lib.sizes))
          }
        }
        tell(
          !bad.length && held > 10,
          'full throttle through the crowd: the foot on the brake is quicker',
          `${held.toFixed(0)} s on the brake ${bad.slice(0, 2).join(' | ')}`,
        )
      },
    ]),
  ),
  // ---- the five places
  shops: ({ net, make, tell, lib }) => {
    const { Book, Order, Night, tune } = lib,
      st = net.street
    for (const q of st.city.shops) {
      const S = make(),
        D = { sim: S, rec: {}, panel: { put() {} }, roll() {} },
        N = new Night(D),
        book = new Book(null),
        heard = []
      N.state = 'drive'
      S.hour = 3600 - S.t
      S.jump(st.from + (q.from + q.to) / 2 + (q.name === 'gas' ? 5 : 0), L)
      Object.assign(S.me, { d: -8, v: 0, psi: 0 })
      S.drive.roll_at(0)
      S.auto = false
      book.dress(S)
      const step = (secs, until = () => false) => {
        let t = 0
        for (; t < secs && !until(); t += T) {
          Object.assign(S.input, { steer: 0, gas: 0, brake: S.city.rest ? 0 : 0.26, shift: 0 })
          S.idle = 0
          N.step(T)
          heard.push(...S.events.splice(0))
        }
        return t
      }
      const comes = step(30, () => S.sheet),
        order = S.sheet && new Order(S.sheet, book)
      if (!order) {
        tell(false, `${q.name}: somebody comes with a sheet`, 'nobody did')
        continue
      }
      // one of everything
      for (let i = 0; i < order.last; i++) {
        order.row = i
        order.turn(1)
      }
      const from = S.t + S.hour,
        { mins, n, sounds } = order.work,
        changes = order.changes
      S.city.order({
        mins,
        n,
        sounds,
        then: () => {
          book.fit(changes)
          book.dress(S)
        },
      })
      const works = step(40, () => heard.includes('bell') && !S.city.quick && !S.city.busy),
        late = (S.t + S.hour - from) / 60,
        same = Object.entries(changes.parts).every(([slot, id]) => book.fitted[slot] === id),
        fits = JSON.stringify(S.drive.car) === JSON.stringify(tune(book.fitted))
      step(6)
      // and nobody at the wheel any more: it finds its way out by itself
      let t = 0
      for (; t < 110 && !(S.me.d > -3 && S.me.v > 5); t += T) {
        Object.assign(S.input, { steer: 0, gas: 0, brake: 0 })
        N.step(T)
        S.events.length = 0
      }
      tell(
        comes < 14 &&
          works < 14 &&
          late > mins * 0.8 &&
          late < mins * 1.3 + 4 &&
          same &&
          fits &&
          t < 100 &&
          sounds.every((s) => heard.includes(s)),
        `${q.name}: somebody comes, it is done, and off again`,
        `at the window after ${comes.toFixed(0)} s, ${late.toFixed(0)} min of work in ${works.toFixed(0)} s, back on the road after ${t.toFixed(0)} s`,
      )
    }
  },
  // ---- the two lay-bys: pull in, wait for the morning, and on
  bays: ({ net, make, tell, lib }) => {
    for (const r of net.roads.filter((q) => q.bay)) {
      const S = make(),
        D = { sim: S, rec: {}, panel: { put() {} }, roll() {} },
        N = new lib.Night(D),
        B = S.bays.find((b) => b.road === r)
      let knocks = 0
      const bang = S.bang.bind(S)
      S.bang = (k, what) => {
        knocks++
        bang(k, what)
      }
      N.state = 'drive'
      S.hour = 4 * 3600 - 10031 - S.t
      S.jump(r.from + r.bay[0] - 24, L)
      S.auto = false
      const step = (o) => {
        Object.assign(S.input, { steer: 0, gas: 0, brake: 0, along: true, help: true }, o)
        S.idle = 0
        N.step(T)
        S.events.length = 0
      }
      let t = 0
      for (; t < 60 && !B.rest; t += T) {
        const at = B.at(S.me),
          want = at > -12 ? -7.6 : L,
          far = 27 - at,
          v = Math.min(8, Math.sqrt(4 * Math.max(0, far - 0.5)))
        step({
          steer: Math.max(-1, Math.min(1, (want - S.me.d) * 0.35 - S.me.psi * 2.2)),
          gas: S.me.v < v - 0.2 ? 0.3 : 0,
          brake: S.me.v > v + 0.4 ? 0.35 : v < 0.6 ? 0.26 : 0,
        })
      }
      const stood = !!B.rest
      for (let i = 0; i < 60 * 20; i++) step({})
      const air = { ...S.air },
        marks = S.tape.marks.map((m) => m.id)
      let wound = 0
      for (; wound < 60 && S.day < 0.9; wound += T) step({ steer: 1 })
      for (let i = 0; i < 60; i++) step({})
      const calm = B.quick === 0 && !!B.rest
      for (let i = 0; i < 60 * 9; i++) step({ gas: 0.35, steer: S.me.d < -3 ? 0.25 : S.me.psi > 0.05 ? -0.2 : 0 })
      tell(
        stood &&
          !knocks &&
          calm &&
          S.day > 0.85 &&
          S.me.v > 3 &&
          marks.some((id) => id.startsWith('rest.')) &&
          (r.name === 'shonan' ? air.sea > 0.5 : air.wind > 0.5),
        `${r.name}: pulls in, hears the ${r.name === 'shonan' ? 'sea' : 'wind'}, waits for the morning and drives on`,
        `light after ${wound.toFixed(0)} s, ${marks.join(' ')}, ${knocks} knocks`,
      )
    }
  },
  // ---- over the pass and along the sea, by itself
  ...Object.fromEntries(
    [
      ['west1', 'hakone', 600, 'hakone', 5400],
      ['west2', 'hakone', 5200, 'shonan', 500],
      ['west3', 'shonan', 300, 'bay', 1500],
    ].map(([id, from, s, to, end]) => [
      id,
      ({ net, make, tell }) => {
        const road = (n) => net.roads.find((r) => r.name === n),
          S = make()
        let knocks = '',
          t = 0,
          passed = 0
        S.jump(road(from).from + s, L)
        S.auto = true
        S.idle = 99
        const bang = S.bang.bind(S)
        S.bang = (k, what) => {
          knocks += ` ${what} at ${net.road(S.me.s).name} ${(S.me.s - net.road(S.me.s).from).toFixed(0)}`
          bang(k, what)
        }
        const there = () => net.road(S.me.s) === road(to) && S.me.s - road(to).from > end
        for (; t < 900 && !there(); t += T) {
          S.step(T)
          passed += S.events.filter((e) => e === 'passR').length
          S.events.length = 0
        }
        tell(
          there() && !knocks,
          `from ${from} ${s} to ${to} ${end} by itself`,
          `${(t / 60).toFixed(1)} min, ${passed} came the other way${knocks}`,
        )
      },
    ]),
  ),
  // ---- what o'clock it is
  hours: ({ make, tell, lib }) => {
    const { Night, sunAt, DAY } = lib,
      S = make(),
      N = new Night({ sim: S, rec: {}, panel: { put() {} }, roll() {} }),
      // Tokyo on October 18: the sun comes up at 5:51 and goes down at 17:04 (its upper edge, with the air bending its light)
      cross = (a, b) => {
        for (let k = 0; k < 40; k++) {
          const m = (a + b) / 2
          if (sunAt(m * 3600)[0] > -0.83 === sunAt(b * 3600)[0] > -0.83) b = m
          else a = m
        }
        return a
      },
      up = cross(4, 8),
      down = cross(15, 19),
      noon = Math.max(...Array.from({ length: 240 }, (_, i) => sunAt(i * 360)[0])),
      say = (h) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`
    tell(
      Math.abs(up - 5.85) < 0.06 && Math.abs(down - 17.07) < 0.06 && Math.abs(noon - 44.8) < 0.8,
      'the sun keeps to the almanac',
      `up at ${say(up)}, down at ${say(down)}, ${noon.toFixed(1)}° at noon`,
    )
    N.state = 'drive'
    S.jump(S.net.loop.from + 700, L)
    const seen = [0, 6, 9, 13, 17, 21].map((h) => {
      N.clock(h * 3600)
      for (let i = 0; i < 90; i++) {
        S.idle = 99
        S.auto = true
        S.step(T)
        S.events.length = 0
      }
      return { h, off: Math.abs((((S.clock % DAY) + DAY) % DAY) - h * 3600), day: S.day, dark: S.dark, beam: S.beam }
    })
    tell(
      seen.every((q) => q.off < 4) &&
        seen[3].day > 0.95 &&
        seen[0].day < 0.05 &&
        seen[0].dark > 0.95 &&
        seen[3].dark < 0.05 &&
        seen[5].dark > 0.95,
      'whoever turns the clock gets the light that goes with it',
      seen.map((q) => `${q.h}h ${q.day.toFixed(1)}`).join(', '),
    )
    tell(seen[0].beam > 0.9 && seen[3].beam < 0.1, 'and the headlights come on when it is dark, and go off when it is not')
  },
  // ---- the wheel: quick enough to weave about at fifty, and no quicker than anybody could hold at a hundred and fifty
  feel: ({ net, make, tell }) => {
    const drive = (kmh, quick, steer, secs) => {
        const S = make(),
          out = []
        S.jump(net.roads[1].from + 1500, L)
        S.loner = true
        for (const c of S.cars) if (c !== S.me) Object.assign(c, { off: true, again: 1e9 })
        S.drive.quick = quick
        S.drive.roll_at(kmh / 3.6)
        S.me.v = kmh / 3.6
        for (let t = 0; t < secs; t += T) {
          Object.assign(S.input, {
            keys: true,
            help: true,
            along: true,
            steer: steer(t, S),
            gas: Math.max(0, Math.min(1, (kmh / 3.6 - S.drive.u) * 0.6 + 0.12 + kmh * 0.0012)),
            brake: 0,
          })
          S.idle = 0
          S.step(T)
          S.events.length = 0
          out.push([t, S.me.d, S.me.psi])
        }
        return out
      },
      over = (kmh, quick = 1) => {
        let key = 1
        const run = drive(kmh, quick, (t, S) => (t < 0.5 ? 0 : (S.me.d > -0.35 && (key = 0), key)), 5)
        return run.find(([t, d]) => t > 0.5 && d > 1.45)[0] - 0.5
      },
      times = [50, 80, 110, 140].map((v) => over(v)),
      weave = drive(50, 1, (t) => (t < 0.5 ? 0 : t < 0.775 ? 1 : Math.floor((t - 0.775) / 0.55) % 2 ? 1 : -1), 6).filter(([t]) => t > 3),
      wide = Math.max(...weave.map(([, d]) => d)) - Math.min(...weave.map(([, d]) => d))
    tell(
      times[0] < 1.15 && times[1] < 1.15 && times[2] < 1.3 && times[3] > 1.25 && times[3] < 1.65,
      'from one lane to the next with a key',
      times.map((t) => t.toFixed(2) + ' s').join(', ') + ' at 50, 80, 110 and 140',
    )
    tell(wide > 2, 'to and fro at fifty, as if to warm the tyres', `${wide.toFixed(1)} m from side to side`)
    const [calm, sharp] = [over(80, 0.6), over(80, 1.6)]
    tell(
      calm > times[1] + 0.15 && sharp <= times[1],
      'and the dial makes a difference',
      `${calm.toFixed(2)} s when calm, ${sharp.toFixed(2)} s when sharp`,
    )
  },
}
// who is inside whose car?
function overrun(S, net, { HALF, WIDE }) {
  const C = S.city,
    cross = C.C.cross,
    out = []
  if (!C.here) return out
  for (const o of [S.me, S.friend, ...S.cars, ...C.cars]) {
    if (o.off || (!o.across && !o.parked && net.road(o.s) !== net.street)) continue
    const a = C.at(o) - cross,
      d = o.dir < 0 ? (o.side ?? 9.2) + o.d : o.d,
      psi = o.dir < 0 ? Math.PI : o.psi || 0,
      [half, wide] = [HALF[o.type], WIDE[o.type]]
    for (const w of C.crowd.all) {
      if (w.off) continue
      const x = w.a + w.x - a,
        y = w.d + w.z - d
      if (Math.abs(x) > 7 || Math.abs(y) > 7) continue
      if (Math.abs(x * Math.cos(psi) + y * Math.sin(psi)) < half + 0.1 && Math.abs(-x * Math.sin(psi) + y * Math.cos(psi)) < wide + 0.1)
        out.push(`${o === S.me ? 'you' : o.across ? 'a taxi' : 'car ' + o.row} at ${S.t.toFixed(1)}`)
    }
  }
  return out
}

const some = process.argv.slice(2)
if (some.length === 1) {
  const it = await load(
      "export { Night } from './night.js'; export { Book } from './book.js'; export { Order } from './order.js'; export { tune } from './parts.js'; export { sunAt, DAY } from './sky.js'",
    ),
    lines = []
  PARTS[some[0]]({ ...it, tell: (ok, what, more = '') => lines.push(`${ok ? '✓' : '✗'} ${what.padEnd(66)} ${more}`) })
  console.log(lines.join('\n'))
  process.exit(lines.some((l) => l[0] === '✗') || !lines.length ? 1 : 0)
}
// as many at once as there are cores for it
const todo = some.length ? some : Object.keys(PARTS),
  said = {}
let bad = 0
const next = async () => {
  for (let name; (name = todo.shift());)
    await new Promise((done) => {
      const c = spawn(process.execPath, [fileURLToPath(import.meta.url), name])
      said[name] = ''
      c.stdout.on('data', (d) => (said[name] += d))
      c.stderr.on('data', (d) => (said[name] += d))
      c.on('close', (code) => {
        if (code) bad++
        done()
      })
    })
}
await Promise.all(Array.from({ length: 4 }, next))
for (const name of Object.keys(PARTS)) if (said[name]) console.log(said[name].trim())
console.log(bad ? `✗ ${bad} of them went wrong` : '✓ everybody got where they wanted to go')
process.exit(bad ? 1 : 0)
