// Is the road clear? Looks up from every five metres of every lane, through everything there is of the world: node tools/clear.mjs
// Nothing may lie on a road or hang over it lower than a lorry is high, and whoever looks up in a tunnel must see its ceiling. By night
// nobody saw that a block of concrete stood on the bridge, or that the ground of the city lay over the ramps like a lid.
import { load } from './sim.mjs'
const { lib, net } = await load("export { makeWorld } from './world.js'"),
  world = lib.makeWorld(net),
  CELL = 8,
  LOW = 0.25, // (grass at the edge of a country road is a hand high)
  HIGH = 4.2,
  CEILING = 5, // the numbers of materials (shade.js): this one, and what hangs under it, lamps and lit signs
  UNDER = [6, 10]

// every triangle, by the squares of the map it touches. (Of the hills only the finest ones: the others are drawn where they are far away.)
const map = new Map(),
  add = (key, t) => (map.has(key) ? map.get(key).push(t) : map.set(key, [t])),
  parts = [...world.chunks.map(([g]) => g), ...world.hills.filter(([, from]) => !from).map(([g]) => g)]
for (const g of parts) {
  const P = g.attributes.position.array,
    dat = g.attributes.dat.array,
    I = g.index.array
  for (let i = 0; i < I.length; i += 3) {
    const v = [I[i], I[i + 1], I[i + 2]],
      [X, Y, Z] = [0, 1, 2].map((k) => v.map((n) => P[n * 3 + k])),
      [x0, x1, z0, z1] = [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)].map((q) => Math.floor(q / CELL)),
      t = { X, Y, Z, mat: dat[I[i] * 4] }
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

let places = 0
const wrong = [],
  bare = []
for (const r of [...net.roads, net.circuit])
  for (let s = 5; s < r.L - 5; s += 5) {
    const S = r.from + s,
      [a, b] = net.walls(r, s),
      both = !r.tunnel(s) && (r.pair ? s > r.pair[0] + 30 && s < r.pair[1] - 30 : r.ring && r !== net.circuit)
    for (const d of [-2.9, -1.1, 1.1, 2.9, ...(both ? [7.5, 10.9] : [])]) {
      if (d < 5 && (d < a + 0.9 || d > b - 0.9)) continue
      places++
      const all = over(net.pos(S, d, 0))
      for (const { high, mat } of all) if (high > LOW && high < HIGH) wrong.push(`${r.name} ${s}, ${high.toFixed(1)} m up, material ${mat}`)
      // (at its mouth one looks past the edge)
      if (r.tunnel(s - 1) && r.tunnel(s + 1) && all.find(({ high, mat }) => high > HIGH && !UNDER.includes(mat))?.mat !== CEILING)
        bare.push(`${r.name} ${s}`)
    }
  }
const tell = (ok, what, more) => console.log(`${ok ? '✓' : '✗'} ${what.padEnd(56)} ${more}`)
tell(
  !wrong.length,
  'nothing lies on a road or hangs over it',
  wrong.length ? `${wrong.length}: ${wrong.slice(0, 6).join(' | ')}` : `${places} places`,
)
tell(!bare.length, 'every tunnel has its ceiling', bare.length ? `not at ${bare.slice(0, 8).join(', ')}` : '')
process.exit(wrong.length || bare.length ? 1 : 0)
