// The simulation without a picture, for the tests: const { lib, net, lines, make } = await load()
// lib is everything the listed sources export, net the roads, and make() begins another night.
import { build } from 'esbuild'
import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url))
export async function load(more = '') {
  globalThis.self = globalThis
  const r = await build({
    stdin: {
      contents: `export * from './sim.js'; export * from './roads.js'; export * as sizes from './turns.js'; export { words, place, verdict } from './tape.js'; export * as THREE from 'three/webgpu'; ${more}`,
      resolveDir: root + 'src',
    },
    bundle: true,
    format: 'esm',
    platform: 'browser',
    write: false,
    logLevel: 'error',
    loader: { '.woff2': 'binary' },
  })
  fs.mkdirSync(root + '.build', { recursive: true })
  const file = root + '.build/sim.' + process.pid + '.mjs'
  fs.writeFileSync(file, r.outputFiles[0].text)
  // the lines of the card come out of the page; here they come straight from their file
  const lines = JSON.parse(fs.readFileSync(root + 'src/lines.json', 'utf8'))
  globalThis.document = { getElementById: (id) => ({ textContent: id === 'game-lines' ? JSON.stringify(lines) : '{}' }) }
  const lib = await import(pathToFileURL(file).href)
  fs.unlinkSync(file)
  const { Sim, makeRoads, THREE } = lib,
    net = makeRoads(),
    v = (value) => ({ value })
  const make = () => {
    const uniforms = {
      cnt: v(new THREE.Vector4()),
      road: v(new THREE.Vector4()),
      gauge: v(new THREE.Vector4()),
      camS: v(0),
      camTun: v(0),
      time: v(0),
      day: v(0),
      wild: v(0),
    }
    for (const k of ['sun', 'eup', 'eface', 'sig']) uniforms[k] = v(new THREE.Vector4())
    for (const k of ['cr', 'cu', 'cf']) uniforms[k] = v(new THREE.Vector3())
    return new Sim(net, new Float32Array(8 * lib.TABLE * 4), { u: uniforms })
  }
  return { lib, net, lines, make }
}

// ---------------------------------------------------------------- who drives in the tests
// how far on the stick, for so much pull to the side? (drive.js, the other way round)
export const stick = (ay) => Math.min(1, Math.abs(ay) / 9.57 / 1.72) ** (1 / 1.12)
export const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
export function drivers(net, { sizes: { HALF, WIDE } }) {
  const T = 1 / 60,
    where = (S) => `${net.road(S).name} ${Math.round(S - net.road(S).from)}`,
    clamp = (x, a, b) => Math.min(b, Math.max(a, x))

  // the car drives itself for so many minutes, among all the others: does anybody touch anybody?
  const by_itself = (S, mins, each = () => {}) => {
    const seen = new Set()
    let knocks = 0,
      slow = 0,
      rest = 0, // at the parking area it may stand, but not for ever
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
      each(S)
      S.events.length = 0
      seen.add(net.road(S.me.s).name)
      slow = S.me.v < 8 && !S.lot.near ? slow + T : 0
      rest = S.lot.near ? rest + T : 0
      if (slow > 25 || rest > 260) break
      if (i % 12) continue
      const on = S.cars.filter((c) => !c.off)
      on.forEach((a, k) => {
        for (const b of on.slice(k + 1)) {
          if (a.dir !== b.dir) continue
          const [ds, dd] = net.between(a.s, a.d, b.s, b.d, 12)
          // a hand's width of paint is nothing, a car inside another one is
          if (Math.min(HALF[a.type] + HALF[b.type] - Math.abs(ds), WIDE[a.type] + WIDE[b.type] - Math.abs(dd)) > 0.5)
            over = `${a.row} in ${b.row} at ${where(a.s)}`
        }
      })
    }
    return {
      ok: !knocks && !over && slow < 25 && rest < 260,
      more: `${[...seen].join(', ')} ${last} ${over} ${slow > 25 || rest > 260 ? 'stuck at ' + where(S.me.s) : ''}`,
    }
  }

  // an ordinary player: sees the road a fifth of a second late, looks a second ahead, and has a shaky thumb
  const a_player = (S, keys, kmh, mins = 5) => {
    const D = S.drive,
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
    for (let i = 0; i < mins * 3600; i++) {
      const m = S.me,
        u = Math.max(8, D.u),
        care = S.weather.care(m.s), // everybody can see when a road is wet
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
          // and whoever goes slowly sees where the nose is going, and lets go of the key in time
          const slow = clamp(1 - D.u / 14, 0, 1),
            miss = (a - (net.at(net.go(m.s, u / 2, leave)).k * u) / 2 - 0.42 * slow * D.r) * u
          key = Math.abs(miss) > 0.7 ? Math.sign(miss) : 0
          hold = 0.09
        }
        S.input.steer = key
      } else {
        const want = 2 * a * u - 0.25 * (turn * u - 2 * a * u),
          s = stick(want)
        shake += (-shake * 3 + (rnd() - 0.5) * 9) * T
        thumb += (Math.sign(want) * s * 0.9 + shake * 0.05 - thumb) * 14 * T
        S.input.steer = Math.abs(thumb) < 0.04 ? 0 : clamp(thumb, -1, 1)
      }
      const [g, gv] = S.gapAhead(m, lane, 110),
        need = Math.min(
          (Math.min((kmh / 3.6) * care, S.cap(m.s, 6 * care ** 3, 80, leave)) - D.u) * 0.6,
          g < 90 ? S.behind(m, g, gv, 0.8 / care ** 3, 2) : 9,
        )
      Object.assign(S.input, { keys, help: true, along: keys })
      S.input.gas = keys ? +(need > 0) : clamp((need + D.held_back) / Math.max(1, D.reach), 0, 1)
      S.input.brake = need < -1.2 ? (keys ? 1 : clamp(-need / 9, 0, 1)) : 0
      S.step(T)
      S.events.length = 0
      sum += (m.d - off - lane) ** 2
      n++
    }
    return { walls, more: `${Math.sqrt(sum / n).toFixed(2)} m from the middle of the lane${first}` }
  }
  return { by_itself, a_player, where }
}
