// Drives for a while with no picture at all, and fails if anything happens that shouldn't: node tools/night.mjs
// The roads have to fit together. The car, driving itself, must not touch anything, and the others must not touch each other.
// Somebody with no idea how to drive must not break anything, and an ordinary player must be able to stay on the road.
import { build } from 'esbuild'
import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url))
globalThis.self = globalThis
const r = await build({
  stdin: {
    contents:
      "export * from './sim.js'; export * from './roads.js'; export { words, place, verdict } from './tape.js'; export * as THREE from 'three/webgpu'",
    resolveDir: root + 'src',
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  write: false,
  logLevel: 'error',
})
fs.mkdirSync(root + '.build', { recursive: true })
const file = root + '.build/night.' + process.pid + '.mjs'
fs.writeFileSync(file, r.outputFiles[0].text)
// the lines of the card come out of the page; here they come straight from their file
const lines = JSON.parse(fs.readFileSync(root + 'src/lines.json', 'utf8'))
globalThis.document = { getElementById: (id) => ({ textContent: id === 'game-lines' ? JSON.stringify(lines) : '{}' }) }
const { Sim, makeRoads, words, place, verdict, THREE } = await import(pathToFileURL(file).href)
fs.unlinkSync(file)

const T = 1 / 60,
  HALF = [2.2, 2.32, 3.4],
  WIDE = [0.86, 0.85, 1.08],
  net = makeRoads(),
  v = (value) => ({ value }),
  make = () => {
    const uniforms = {
      cnt: v(new THREE.Vector4()),
      road: v(new THREE.Vector4()),
      gauge: v(new THREE.Vector4()),
      camS: v(0),
      camTun: v(0),
      time: v(0),
    }
    for (const k of ['cr', 'cu', 'cf']) uniforms[k] = v(new THREE.Vector3())
    return new Sim(net, new Float32Array(8 * 64 * 4), { u: uniforms })
  },
  where = (S) => `${net.road(S).name} ${Math.round(S - net.road(S).from)}`,
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
let bad = 0
const tell = (ok, what, more = '') => {
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${what.padEnd(66)} ${more}`)
}

// ---- the roads
{
  let S = 100,
    jump = 0,
    at = ''
  const seen = new Set(),
    rnd = dice(9)
  for (let i = 0, turn = true; i < 30000; i++) {
    const to = net.go(S, 2, turn)
    if (net.road(S) === net.road(to)) {
      const a = net.pos(S, 0, 0),
        b = net.pos(to, 0, 0),
        d = Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - 2)
      if (d > jump) [jump, at] = [d, where(S)]
    }
    seen.add(net.road(to).name)
    S = to
    if (i % 400 === 0) turn = rnd() < 0.5
  }
  tell(
    jump < 0.1 && seen.size === net.roads.length,
    'every road can be reached, and none has a gap',
    `${seen.size} roads, largest step ${jump.toFixed(3)} m at ${at}`,
  )
  let least = 99,
    step = 0
  for (const road of net.roads)
    for (let s = 0; s < road.L; s += 2) {
      const [a, b] = net.walls(road, s)
      least = Math.min(least, b - a)
    }
  for (const { from, at, road } of net.forks)
    for (let s = 0; s <= 38; s += 2) {
      const A = net.place(from, at + s),
        B = net.place(road, s),
        x = -3.44
      step = Math.max(step, Math.abs(A.p[1] + A.r[1] * x - B.p[1] - B.r[1] * (x + 3.44 + (s * s) / 1200)))
    }
  tell(
    least > 4.4 && step < 0.02,
    'there is always room, and no step where a road splits',
    `${least.toFixed(1)} m between the walls, ${(step * 100).toFixed(1)} cm`,
  )
}

// ---- it drives itself
for (const view of ['inside', 'behind']) {
  const S = make(),
    mins = 9,
    seen = new Set()
  if (view === 'behind') {
    S.jump(net.roads[1].from + 200, -1.72)
    S.film('behind')
  }
  let knocks = 0,
    slow = 0,
    over = '',
    last = ''
  const bang = S.bang.bind(S)
  S.bang = (k, what) => {
    knocks++
    last = `${what} at ${where(S.me.s)}`
    bang(k, what)
  }
  for (let i = 0; i < mins * 3600; i++) {
    S.step(T)
    S.events.length = 0
    seen.add(net.road(S.me.s).name)
    slow = S.me.v < 8 ? slow + T : 0
    if (slow > 25) break
    if (i % 12) continue
    const on = S.cars.filter((c) => !c.off && c.dir > 0)
    on.forEach((a, k) => {
      for (const b of on.slice(k + 1)) {
        const [ds, dd] = net.between(a.s, a.d, b.s, b.d, 12)
        // a hand's width of paint is nothing, a car inside another one is
        if (Math.min(HALF[a.type] + HALF[b.type] - Math.abs(ds), WIDE[a.type] + WIDE[b.type] - Math.abs(dd)) > 0.5)
          over = `${a.row} in ${b.row} at ${where(a.s)}`
      }
    })
  }
  tell(
    !knocks && !over && slow < 25,
    `${mins} minutes by itself, filmed from ${view}: nobody touches anybody`,
    `${[...seen].join(', ')} ${last} ${over} ${slow > 25 ? 'stuck at ' + where(S.me.s) : ''}`,
  )
}

// ---- somebody who can't drive
for (const keys of [false, true]) {
  const S = make(),
    rnd = dice(keys ? 6 : 5)
  let out = 0,
    broken = 0,
    still = 0,
    longest = 0
  for (let i = 0; i < 5 * 3600; i++) {
    if (i % 40 === 0) {
      const steer = (rnd() * 2 - 1) * (rnd() < 0.5 ? 0.4 : 1)
      Object.assign(S.input, {
        keys,
        gas: rnd() < 0.72 ? 1 : 0,
        brake: rnd() < 0.16 ? 1 : 0,
        steer: keys ? Math.round(steer) : steer,
        shift: rnd() < 0.03 ? 1 : 0,
      })
    }
    S.step(T)
    S.events.length = 0
    const { me, drive: D } = S,
      [a, b] = net.room(me.s, 0, me.d)
    if (![me.s, me.d, me.psi, D.u, D.w, D.r, D.rpm, S.op.ay].every(Number.isFinite)) broken++
    out = Math.max(out, a - me.d, me.d - b)
    still = Math.abs(me.v) < 0.7 && S.input.gas ? still + T : Math.abs(me.v) > 2 ? 0 : still
    longest = Math.max(longest, still)
  }
  tell(
    !broken && out <= 0 && longest < 9,
    `random ${keys ? 'keys' : 'stick'} for 5 minutes: never through a wall, never stuck for long`,
    `stood still ${longest.toFixed(1)} s at most`,
  )
}

// ---- an ordinary player: sees the road a fifth of a second late, looks a second ahead, and has a shaky thumb
for (const [keys, kmh] of [
  [false, 100],
  [false, 130],
  [true, 100],
]) {
  const S = make(),
    D = S.drive,
    rnd = dice(3),
    seen = []
  S.friend.off = true
  S.friend.again = 1e9
  let thumb = 0,
    shake = 0,
    walls = 0,
    first = '',
    hold = 0,
    key = 0,
    lane = -1.72,
    leave = false,
    fork = null,
    sum = 0,
    n = 0
  const bang = S.bang.bind(S)
  S.bang = (k, what) => {
    if (what === 'wall' && !walls++) first = `, first at ${where(S.me.s)}, ${Math.round(S.me.v * 3.6)} km/h`
    bang(k, what)
  }
  for (let i = 0; i < 5 * 3600; i++) {
    const m = S.me,
      u = Math.max(8, D.u),
      next = net.ahead(m.s, 600)
    if (next?.fork !== fork) {
      fork = next?.fork ?? null
      leave = rnd() < 0.5
    }
    if (S.runs(m, leave) < 230) lane = 1.72
    else if (next && next.far < 420) lane = leave && next.here ? -1.72 : 1.72
    else if (S.gapAhead(m, lane, 120)[0] < u * 1.4 && S.gapAhead(m, -lane, 120)[0] > u * 2 && S.clear(m, -lane, 8)) lane = -lane
    const out = leave && lane < 0,
      S2 = net.go(m.s, u, out),
      [off] = S.bent(m, out),
      there = net.road(S2) === net.road(m.s) ? lane + off * 1.6 : fork && net.road(S2) === fork.road ? 1.72 : -1.72,
      f = net.at(m.s),
      p = net.pos(m.s, m.d, 0),
      q = net.pos(S2, there, 0).map((x, k) => x - p[k]),
      along = q[0] * f.t[0] + q[1] * f.t[1] + q[2] * f.t[2],
      across = q[0] * f.r[0] + q[1] * f.r[1] + q[2] * f.r[2]
    seen.push([Math.atan2(across, along) - m.psi, D.r])
    const [a, turn] = seen[Math.max(0, seen.length - 12)]
    if (keys) {
      hold -= T
      if (hold <= 0) {
        const miss = (a - (net.at(net.go(m.s, u / 2, leave)).k * u) / 2) * u
        key = Math.abs(miss) > 0.7 ? Math.sign(miss) : 0
        hold = 0.09
      }
      S.input.steer = key
    } else {
      const want = 2 * a * u - 0.25 * (turn * u - 2 * a * u),
        share = clamp(Math.abs(want) / 11, 0, 1) * 0.34
      let s = 0
      while (s < 1 && 0.22 * s + 0.78 * s ** 2.3 < share) s += 0.01
      shake += (-shake * 3 + (rnd() - 0.5) * 9) * T
      thumb += (Math.sign(want) * s * 0.9 + shake * 0.05 - thumb) * 14 * T
      S.input.steer = Math.abs(thumb) < 0.04 ? 0 : clamp(thumb, -1, 1)
    }
    const [g, gv] = S.gapAhead(m, lane, 110),
      need = Math.min((Math.min(kmh / 3.6, S.cap(m.s, 6, 80, leave)) - D.u) * 0.6, g < 90 ? S.behind(m, g, gv, 0.8, 2) : 9)
    S.input.keys = keys
    S.input.gas = keys ? +(need > 0) : clamp((need + D.held_back) / Math.max(1, D.reach), 0, 1)
    S.input.brake = need < -1.2 ? (keys ? 1 : clamp(-need / 9, 0, 1)) : 0
    S.step(T)
    S.events.length = 0
    sum += (m.d - off - lane) ** 2
    n++
  }
  tell(
    walls === 0,
    `an ordinary player with ${keys ? 'keys' : 'a stick'} at ${kmh} km/h stays off the walls`,
    `${Math.sqrt(sum / n).toFixed(2)} m from the middle of the lane${first}`,
  )
}

// ---- what is written on the tape makes sense, whatever it is
{
  const S = make(),
    kinds = [
      'pass',
      'steady',
      'bend',
      'tunnel',
      'bridge',
      'beside',
      'let',
      'shift',
      'follow',
      'sight',
      'clean',
      'close',
      'weave',
      'slide',
      'spin',
      'fast',
      'chime',
      'slam',
      'tail',
      'red',
      'nose',
      'wrong',
      'wall',
      'knock',
      'road',
      'all',
    ],
    read = []
  for (const kind of kinds)
    for (let k = 0; k < 16; k++) {
      S.tape.last = {}
      S.tape.waiting = null
      S.tape.mark(kind, (k % 5) / 4, {
        n: [1, 1, 2, 3, 4][k % 5],
        who: ['taxi', 'coupe', 'truck', 'saloon'][k % 4],
        kmh: 97,
        what: (kind === 'sight' ? ['tower', 'wheel', 'twins', 'flare', 'flare2'] : ['bay', 'towers', 'link', 'loop', 'bay'])[k % 5],
      })
      S.tape.write(S.tape.waiting)
      // it goes to the shelf and comes back
      read.push(JSON.parse(JSON.stringify(S.tape.marks.at(-1))))
    }
  const said = read.map(words),
    odd = said.filter((s) => !s || /undefined|NaN|null|[{}]|\[object|^mark\.|\b(\w+) \1\b/.test(s) || !/^[A-Z0-9].*[.]$/.test(s))
  tell(!odd.length && S.tape.card().marks.length === 12, 'every line on the card is a sentence', odd.slice(0, 3).join(' | '))
  const ids = new Set(read.map((m) => 'mark.' + m.id)),
    never = Object.keys(lines.lines).filter((k) => k.startsWith('mark.') && !ids.has(k))
  tell(!never.length, 'and every line there is gets written some night', never.join(' '))
  const at = read
    .map(place)
    .concat(
      net.roads.flatMap((r) =>
        [50, 1000, 1500, 2500, 3000, 4100, 5000].map((s) => place({ at: S.tape.where(r.from + Math.min(s, r.L - 1)) })),
      ),
    )
  tell(
    at.every((s) => s && !s.startsWith('place.')),
    'every place has a name',
  )
  const words_ = ['none', 'cost', 'both', 'wild', 'loud', 'calm', 'quiet', 'plain'].map((word) => verdict({ word }))
  tell(
    words_.every((s) => !s.startsWith('word.')) && verdict(S.tape.card()).length > 5,
    'and the card ends with a word about the night',
    verdict(S.tape.card()),
  )
  // tomorrow the tape is still in the camera
  const kept = JSON.stringify(S.tape.pack()),
    other = make()
  other.tape.unpack(JSON.parse(kept))
  const same = (o) => JSON.stringify({ ...o.tape.card(), more: 0 })
  tell(same(other) === same(S), 'a tape that was put away reads the same the next day')
  other.tape.unpack({ marks: [{ kind: 'nonsense' }, null], sum: 'x', t: NaN })
  tell(other.tape.card().marks.length === 0, 'and one that is broken is an empty one')
}
console.log(bad ? `✗ ${bad} of them went wrong` : '✓ a quiet night')
process.exit(bad ? 1 : 0)
