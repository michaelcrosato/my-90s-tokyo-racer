// Is the road clear? Looks up from every five metres of every lane, and along it from there to the next five, through everything there is of
// the world: node tools/clear.mjs
// Nothing may lie on a road, hang over it lower than a lorry is high, or stand across it, and whoever looks up in a tunnel must see its ceiling.
// By night nobody saw that a block of concrete stood on the bridge, or that the ground of the city lay over the ramps like a lid. And as long as
// this only looked up, it never saw the houses across the loop, a quarter of a minute after the start: all there was above the asphalt was their
// roofs, much too high to count.
import { load } from './sim.mjs'
const { lib, net, make } = await load("export { makeWorld } from './world.js'"),
  { DRUMS } = lib,
  world = lib.makeWorld(net),
  CELL = 8,
  LOW = 0.25, // (grass at the edge of a country road is a hand high)
  HIGH = 4.2,
  CEILING = 5, // the numbers of materials (shade.js): this one, and what hangs under it, lamps and lit signs
  UNDER = [6, 10],
  EYES = [0.5, 1.2, 2.2, 3.4], // so high above the road it looks along it
  LEAVES = 81, // (they may hang over the lane at the kerb, but not lower than three metres)
  NOSE = [2, 7, 18] // what the end of a wall is made of where an exit parts, and the drums and the striped board before it

// every triangle, by the squares of the map it touches. (Of the hills only the finest ones: the others are drawn where they are far away.)
const map = new Map(),
  add = (key, t) => (map.has(key) ? map.get(key).push(t) : map.set(key, [t])),
  parts = [...world.chunks.map(([g]) => g), ...world.hills.filter(([, from]) => !from).map(([g]) => g)]
for (const { p: P, d: dat, i: I, u } of parts) {
  for (let i = 0; i < I.length; i += 3) {
    const v = [I[i], I[i + 1], I[i + 2]],
      [X, Y, Z] = [0, 1, 2].map((k) => v.map((n) => P[n * 3 + k])),
      [x0, x1, z0, z1] = [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)].map((q) => Math.floor(q / CELL)),
      t = { X, Y, Z, mat: dat[I[i] * 4], kind: dat[I[i] * 4 + 3], uv: v.map((n) => [u[n * 2], u[n * 2 + 1]]) }
    if ((x1 - x0) * (z1 - z0) > 3000) add('wide', t)
    else for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) add(x * 100003 + z, t)
  }
}
// what is above or below a place, from the bottom up: how high, and of what
const over = ([x, y, z]) =>
  [...(map.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) || []), ...(map.get('wide') || [])]
    .flatMap(({ X, Y, Z, mat }) => {
      const a = X.map((v) => v - x),
        b = Z.map((v) => v - z),
        w = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
      if (!w.every((v) => v > 0) && !w.every((v) => v < 0)) return []
      return [{ high: (Y[0] * w[0] + Y[1] * w[1] + Y[2] * w[2]) / (w[0] + w[1] + w[2]) - y, mat }]
    })
    .sort((p, q) => p.high - q.high)

// What does one run into between two places? Of a tree by itself only what there is of it (shade.js): its trunk, and leaves about its middle.
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  into = (a, b) => {
    const seen = new Set(),
      way = minus(b, a)
    for (const x of [a[0], b[0]])
      for (const z of [a[2], b[2]]) for (const t of map.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) || []) seen.add(t)
    return [...seen].filter(({ X, Y, Z, mat, kind, uv }) => {
      const [A, B, C] = [0, 1, 2].map((k) => [X[k], Y[k], Z[k]]),
        e = minus(B, A),
        f = minus(C, A),
        h = cross(way, f),
        q = dot(e, h)
      if (Math.abs(q) < 1e-9) return false
      const s = minus(a, A),
        g = cross(s, e),
        k = dot(s, h) / q,
        l = dot(way, g) / q,
        far = dot(f, g) / q
      if (k < 0 || l < 0 || k + l > 1 || far < 0 || far > 1) return false
      if (mat !== LEAVES || kind > 2.5) return true
      const [m, n] = [0, 1].map((i) => uv[0][i] * (1 - k - l) + uv[1][i] * k + uv[2][i] * l),
        middle = kind > 1.5 ? 0.45 : 0.62
      return Math.hypot(m, (n - middle) / 0.45) < 0.95 || (Math.abs(m) < 0.05 && n < middle)
    })
  }

const within = (C, x, z) => {
  const w = C.map(([a, b], i) => {
    const [c, d] = C[(i + 1) % C.length]
    return (x - a) * (d - b) - (z - b) * (c - a)
  })
  return w.every((v) => v > 0) || w.every((v) => v < 0)
}

let places = 0
const wrong = [],
  bare = [],
  across = new Map()
for (const r of [...net.roads, net.circuit])
  for (let s = 5; s < r.L - 5; s += 5) {
    const S = r.from + s,
      [a, b] = net.walls(r, s),
      both = !r.tunnel(s) && (r.pair ? s > r.pair[0] + 30 && s < r.pair[1] - 30 : r.ring && r !== net.circuit),
      nose = net.forks.some((f) => f.from === r && s > f.at + 15 && s < f.at + 40)
    for (const d of [-2.9, -1.1, 1.1, 2.9, ...(both ? [7.5, 10.9] : [])]) {
      if (d < 5 && (d < a + 0.9 || d > b - 0.9)) continue
      places++
      const all = over(net.pos(S, d, 0))
      for (const { high, mat } of all) if (high > LOW && high < HIGH) wrong.push(`${r.name} ${s}, ${high.toFixed(1)} m up, material ${mat}`)
      // (at its mouth one looks past the edge)
      if (r.tunnel(s - 1) && r.tunnel(s + 1) && all.find(({ high, mat }) => high > HIGH && !UNDER.includes(mat))?.mat !== CEILING)
        bare.push(`${r.name} ${s}`)
      for (const y of EYES)
        for (const { mat } of into(net.pos(S, d, y), net.pos(S + 5, d, y)))
          if (!(nose && NOSE.includes(mat)) && !(mat === LEAVES && y > 3)) across.set(`${r.name} ${s}, material ${mat}`, true)
    }
  }
const tell = (ok, what, more) => console.log(`${ok ? '✓' : '✗'} ${what.padEnd(56)} ${more}`)
tell(
  !wrong.length,
  'nothing lies on a road or hangs over it',
  wrong.length ? `${wrong.length}: ${wrong.slice(0, 6).join(' | ')}` : `${places} places`,
)
tell(!across.size, 'and nothing stands across one', across.size ? `${across.size}: ${[...across.keys()].slice(0, 8).join(' | ')}` : '')
tell(!bare.length, 'every tunnel has its ceiling', bare.length ? `not at ${bare.slice(0, 8).join(', ')}` : '')
// and the roads that cross overhead come out of a house and go into one: ends are the corners of where each of them stops, as [x, y, z]
const open = world.ends.filter((c) => c.some(([x, y, z]) => !world.blocks.some(([C, top]) => top > y && within(C, x, z))))
tell(
  world.ends.length && !open.length,
  'no bridge ends in the air',
  open.length ? `${open.length} of ${world.ends.length} do` : `${world.ends.length} ends`,
)

// The drums before the end of a wall, where an exit parts, stand on the road: whoever drives into them feels it, and drives on on one side or the other.
const ghosts = [],
  stuck = []
let runs = 0
for (const f of net.forks)
  for (const kmh of [30, 120])
    for (const d of [-0.7, -0.3, 0.1]) {
      const S = make(),
        T = 1 / 60,
        from = f.from.from + f.at + 12,
        name = `${f.road.name} at ${kmh} km/h, d ${d}`
      S.jump(from, d)
      Object.assign(S.me, { d, psi: 0 })
      S.drive.u = kmh / 3.6
      S.friend.off = true
      S.cars.forEach((c) => c !== S.me && (c.off = true))
      let felt = false
      for (let i = 0; i < 300; i++) {
        Object.assign(S.input, { steer: 0, gas: 0.4 })
        S.step(T)
        S.events.length = 0
        felt ||= S.thud.length > 0
      }
      runs++
      if (!felt) ghosts.push(name)
      if (S.me.v < 5) stuck.push(name)
    }
// Whoever has come to stand in one of them, facing any way, is pushed out of it.
const caught = []
for (const f of net.forks.slice(0, 2))
  for (const [q, x] of DRUMS)
    for (let k = 0; k < 8; k++)
      for (const beside of [-0.6, 0.6]) {
        const S = make(),
          psi = (k * Math.PI) / 4,
          c = Math.cos(psi),
          s = Math.sin(psi)
        S.jump(f.from.from + f.at + q + s * beside, x + c * beside)
        S.friend.off = true
        S.cars.forEach((o) => o !== S.me && (o.off = true))
        Object.assign(S.me, { s: f.from.from + f.at + q + s * beside, d: x + c * beside, psi })
        S.drive.u = S.drive.w = S.drive.r = 0
        const deep = () => {
          const a = f.from.from + f.at + q - S.me.s,
            b = x - S.me.d,
            [C, D] = [Math.cos(S.me.psi), Math.sin(S.me.psi)],
            [e, g] = [a * C + b * D, b * C - a * D]
          return 0.27 - Math.hypot(e - Math.min(2.15, Math.max(-2.1, e)), g - Math.min(0.84, Math.max(-0.84, g)))
        }
        const before = deep()
        for (let i = 0; i < 60; i++) for (let j = 0; j < 4; j++) S.drums(1 / 240)
        if (before < 0.02 || deep() > 0.02)
          caught.push(`${f.road.name} ${q}, turned ${k * 45}°, ${beside}: ${before.toFixed(2)} -> ${deep().toFixed(2)}`)
      }
tell(!ghosts.length, 'the drums at an exit are solid', ghosts.length ? `not for ${ghosts.slice(0, 4).join(' | ')}` : `${runs} runs`)
tell(!stuck.length, 'and nobody gets stuck there', stuck.slice(0, 4).join(' | '))
tell(!caught.length, 'or stays in one, whichever way they face', caught.slice(0, 4).join(' | '))
process.exit(wrong.length || across.size || bare.length || open.length || ghosts.length || stuck.length || caught.length ? 1 : 0)
