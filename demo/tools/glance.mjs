// What the camera turns to by itself: node tools/glance.mjs [part ...]
// Nothing may be filmed twice within five minutes, and those are minutes in front of the screen. There has to be something else in between, nobody may look
// away from the road while somebody drives, and what the camera turns to outside has to be there to be seen.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { load } from './sim.mjs'
const T = 1 / 60,
  parts = process.argv.slice(2)
let bad = 0
const tell = (ok, what, more = '') => {
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${what.padEnd(70)} ${more}`)
}
const min = (secs) => (secs < 1e9 ? `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}` : 'never')
const { lib, net, make } = await load(
    `export { GLANCES, AGAIN, ROAD } from './glance.js'; export { makeWorld } from './world.js'; export { sunAt, towards } from './sky.js';
    export { Night } from './night.js'; export { Attract, NAMES } from './attract.js'`,
  ),
  { GLANCES, AGAIN, ROAD } = lib

// The car drives itself, and somebody with a stopwatch sits in front of it and writes down what is in the picture: { what, from, to }
const film = (hour, name, s, mins, { stops = 0, each = () => {} } = {}) => {
  const S = make(),
    seen = []
  S.hour += hour * 3600 - S.clock
  S.stops = stops
  S.jump(net.roads.find((r) => r.name === name).from + s)
  for (let i = 0; i < mins * 3600; i++) {
    each(S, i * T)
    S.step(T)
    S.events.length = 0
    // (at a stop: one of the things there are to see. Somebody who comes to the window has no name, and may come whenever they like)
    const { look } = S.op,
      what = GLANCES[look] ? look : (look === 'place' && S.yard.gaze?.name) || null,
      last = seen.at(-1)
    if (!what) continue
    if (last?.what === what && last.to > (i - 1.5) * T) last.to = i * T
    else seen.push({ what, from: i * T, to: i * T })
  }
  return seen
}
// the shortest time from the end of one to the beginning of the next of its kind
const again = (seen) => {
  let least = Infinity,
    which = ''
  seen.forEach((a, i) => {
    const b = seen.slice(i + 1).find((q) => q.what === a.what)
    if (b && b.from - a.to < least) [least, which] = [b.from - a.to, a.what]
  })
  return [least, which]
}
const drive = (what, hour, name, s, more) => {
  const seen = film(hour, name, s, 8, more),
    [least, which] = again(seen),
    kinds = [...new Set(seen.map((q) => q.what))],
    dial = seen.filter((q) => q.what === 'speed'),
    // (between two on the road. At a stop there is more to see, and more time.)
    road = Math.min(...seen.slice(1).flatMap((q, i) => (GLANCES[q.what] && GLANCES[seen[i].what] ? [q.from - seen[i].to] : [])))
  tell(
    least >= AGAIN && dial.length > 1,
    `${what}: nothing twice within five minutes`,
    `the speedometer after ${dial.map((q) => min(q.from)).join(' and ')}, the soonest again: ${which} after ${min(least)}`,
  )
  tell(
    kinds.length > 4 && road > ROAD[0] - 1 && seen.every((q) => q.to - q.from < 10),
    `${what}: other things now and then, and the road in between`,
    `${kinds.join(', ')}, at least ${road.toFixed(1)} s of road`,
  )
}

const TESTS = {
  // For a quarter of a minute the tape is wound on, and the night goes by fourteen times as fast. To whoever watches it is a quarter of a minute.
  night() {
    let turned = ''
    drive('at night, with the tape wound on in between', 2.8, 'loop', 560, {
      each: (S, t) => {
        if (t < 60 || t > 75) return
        S.rush = 14
        for (let k = 0; k < 13; k++) S.step(T)
        S.events.length = 0
        if (GLANCES[S.op.look]) turned = S.op.look
        if (t > 75 - 1.5 * T) S.rush = 1
      },
    })
    tell(!turned, 'and nobody looks at anything while it is wound on', turned)
  },
  noon: () => drive('at noon', 12, 'bay', 900),
  pass: () => drive('over the pass', 16.3, 'hakone', 1100),
  // it pulls in at the parking area, looks about there, and drives on
  stop: () => drive('with a stop at the parking area', 20, 'park', 200, { stops: 1 }),

  mine() {
    const seen = film(12, 'bay', 900, 2, {
      each: (S) => {
        S.auto = false
        S.idle = 0
        Object.assign(S.input, { gas: 0.3, along: true, keys: true })
      },
    })
    tell(!seen.length, 'nobody looks away from the road while you drive', seen.map((q) => q.what).join(' '))
  },

  // What stands far away: from everywhere where the camera turns to it, is there anything in between?
  there() {
    const world = lib.makeWorld(net),
      CELL = 24,
      map = new Map()
    for (const g of [...world.chunks.map(([g]) => g), ...world.hills.filter(([, from]) => !from).map(([g]) => g)]) {
      const P = g.attributes.position.array,
        I = g.index.array
      for (let i = 0; i < I.length; i += 3) {
        const t = [0, 1, 2].map((k) => [0, 1, 2].map((n) => P[I[i + k] * 3 + n])),
          cells = (n) => [Math.min, Math.max].map((f) => Math.floor(f(...t.map((p) => p[n])) / CELL)),
          [x0, x1] = cells(0),
          [z0, z1] = cells(2)
        if ((x1 - x0) * (z1 - z0) > 400) continue
        for (let x = x0; x <= x1; x++)
          for (let z = z0; z <= z1; z++) {
            const k = x * 100003 + z
            map.has(k) ? map.get(k).push(t) : map.set(k, [t])
          }
      }
    }
    const minus = (a, b) => a.map((v, i) => v - b[i]),
      dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    // does anything stand between a and what lies so far off in direction d?
    const hidden = (a, d, far) => {
      const been = new Set()
      for (let s = 0; s < far; s += CELL * 0.45) {
        const k = Math.floor((a[0] + d[0] * s) / CELL) * 100003 + Math.floor((a[2] + d[2] * s) / CELL)
        if (been.has(k)) continue
        been.add(k)
        for (const [p, q, r] of map.get(k) || []) {
          const e = minus(q, p),
            f = minus(r, p),
            h = cross(d, f),
            det = dot(e, h)
          if (Math.abs(det) < 1e-9) continue
          const t = minus(a, p),
            u = dot(t, h) / det,
            w = cross(t, e),
            v = dot(d, w) / det,
            l = dot(f, w) / det
          if (u >= 0 && v >= 0 && u + v <= 1 && l > 3 && l < far) return true
        }
      }
      return false
    }
    const said = []
    let poor = 0
    for (const [name, g] of Object.entries(GLANCES))
      for (const [road, a, b, low, high] of g.from || []) {
        const r = net.roads.find((r) => r.name === road)
        let n = 0,
          clear = 0,
          clock = 0
        // (the sun: at some time when it stands as high as it says there, in the east over the harbour or in the west over the mountains)
        if (low) {
          clock = (road === 'hakone' ? 15 : 5.8) * 3600
          while (Math.abs(lib.sunAt(clock)[0] - (low + high) / 2) > 0.2) clock += 60
        }
        for (let s = a; s <= b; s += 20) {
          const f = net.at(r.from + s),
            eye = net.pos(r.from + s, -1.7, 1.12),
            d = g.p ? minus(g.p, eye) : g.way({ clock }),
            long = Math.hypot(...d),
            to = d.map((v) => v / long),
            turn = Math.atan2(dot(to, f.r), dot(to, f.t))
          n++
          if (turn > -1.1 && turn < 0.55 && !hidden(eye, to, g.p ? long - 100 : 2500)) clear++
        }
        const share = Math.round((100 * clear) / n)
        if (share < 75) poor++
        said.push(`${name} from ${road} ${a} ${share}%`)
      }
    tell(!poor && said.length > 9, 'what the camera turns to outside stands there, with nothing before it', said.join(', '))
  },
}

if (parts.length) for (const p of parts) TESTS[p]()
else {
  // side by side, each in a process of its own
  const said = await Promise.all(
    Object.keys(TESTS).map(
      (p) =>
        new Promise((done) => {
          const c = spawn(process.execPath, [fileURLToPath(import.meta.url), p])
          let out = ''
          c.stdout.on('data', (d) => (out += d))
          c.stderr.on('data', (d) => (out += d))
          c.on('close', (code) => done([out, code]))
        }),
    ),
  )
  for (const [out, code] of said) {
    process.stdout.write(out)
    if (code) bad++
  }
  console.log(bad ? `✗ ${bad} of them went wrong` : '✓ what the camera turns to')
}
process.exit(bad ? 1 : 0)
