import { hills, SEA, TAME } from './hills.js'
import { DS } from './roads.js'

// The land as it is once the roads are in it. A road that lies on the ground is flat across, so on one side the hill has been cut away and on the
// other it has been filled up. Where that would have taken too much of the hill there is a wall, and along the sea there is one as well.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  sm = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  }
export const STEP = 4 // metres of road from one row of numbers to the next
const CELL = 64,
  HALF = 4.2 // from the middle of the road to where its verge begins

export class Land {
  constructor(net) {
    this.net = net
    this.roads = net.roads.filter((r) => r.ground && !r.city)
    this.paper = new Map() // where the roads are, on squared paper
    this.far = [] // and a few points of them, for whatever is a long way off
    for (const r of this.roads)
      for (let i = 0; i < r.n; i += 2) {
        const s = i * DS
        if (s < r.ground[0] || s > r.ground[1]) continue
        const k = Math.floor(r.px[i] / CELL) + ',' + Math.floor(r.pz[i] / CELL)
        if (!this.paper.has(k)) this.paper.set(k, [])
        this.paper.get(k).push([r, i])
        if (i % 20 === 0) this.far.push(r.px[i], r.pz[i])
      }
    this.sides = new Map(this.roads.map((r) => [r, this.look(r)]))
  }
  // What it looks like to both sides of a road, every few metres: how high the wall is that holds the hill back, how far it goes down behind
  // the one on the other side, and whether there has to be a rail.
  look(r) {
    const n = Math.ceil(r.L / STEP) + 1
    return [-1, 1].map((side, j) => {
      let wall = new Float32Array(n),
        drop = new Float32Array(n),
        rail = new Float32Array(n)
      const wide = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        const s = i * STEP,
          f = this.net.place(r, s),
          at = (d) => hills(f.p[0] + f.r[0] * d * side, f.p[2] + f.r[2] * d * side, TAME) - f.p[1],
          near = at(10),
          out = at(17)
        wide[i] = HALF + (s > r.ground[0] && s < r.ground[1] ? r.verge(s)[j] : 0)
        // inside of a hairpin there is no room for a wall
        const tight = f.k * side > 0.028 ? 0 : 1
        wall[i] = clamp((near - 3) * 0.62, 0, 4.6) * tight
        // a wall towards the sea, and nothing but a slope elsewhere
        const sea = r.name === 'shonan' && side < 0 ? 1 : 0
        drop[i] = sea * clamp((-0.6 - out) * 0.8, 2.6, 6) * (r.tunnel(s) ? 0 : 1)
        rail[i] = sea || near < -1.7 || out < -4 ? 1 : 0
        if (sea) wall[i] = 0
      }
      const smooth = (a, times) => {
        for (let t = 0; t < times; t++) a = a.map((v, i) => (a[Math.max(0, i - 1)] + 2 * v + a[Math.min(n - 1, i + 1)]) / 4)
        return a
      }
      wall = smooth(wall, 6).map((v) => (v < 0.6 ? 0 : v))
      drop = smooth(drop, 8).map((v) => (v < 0.5 ? 0 : v))
      // a rail begins before it is needed, and goes on for a bit
      const more = rail.slice()
      for (let i = 0; i < n; i++) for (let k = -3; k <= 3; k++) if (rail[clamp(i + k, 0, n - 1)]) more[i] = 1
      rail = more
      return { wide, wall, drop, rail }
    })
  }
  // any of these numbers at a place along the road
  side(r, s, side) {
    const q = this.sides.get(r)[side < 0 ? 0 : 1],
      f = clamp(s / STEP, 0, q.wide.length - 1.001),
      i = Math.floor(f),
      t = f - i,
      m = (a) => a[i] + (a[i + 1] - a[i]) * t
    return { wide: m(q.wide), wall: m(q.wall), drop: m(q.drop), rail: q.rail[i] > 0 && q.rail[i + 1] > 0 }
  }
  // Which roads are close to a place: for each piece that comes by, where along it, how far from its middle, to which side, and how high it is there.
  legs(x, z, far = 34) {
    const a = Math.floor((x - far) / CELL),
      b = Math.floor((x + far) / CELL),
      c = Math.floor((z - far) / CELL),
      d = Math.floor((z + far) / CELL),
      out = []
    for (let p = a; p <= b; p++)
      for (let q = c; q <= d; q++) {
        const list = this.paper.get(p + ',' + q)
        if (!list) continue
        for (const [r, i] of list) {
          const { px, pz } = r,
            dx = px[i] - x,
            dz = pz[i] - z,
            e = dx * dx + dz * dz
          if (e > far * far) continue
          // closer than the ones before and after it?
          const u = Math.max(0, i - 2),
            v = Math.min(r.n - 1, i + 2)
          if ((u !== i && (px[u] - x) ** 2 + (pz[u] - z) ** 2 < e) || (v !== i && (px[v] - x) ** 2 + (pz[v] - z) ** 2 <= e)) continue
          let best = null
          for (let k = Math.max(0, i - 2); k < Math.min(r.n - 1, i + 2); k++) {
            const ex = px[k + 1] - px[k],
              ez = pz[k + 1] - pz[k],
              t = clamp(((x - px[k]) * ex + (z - pz[k]) * ez) / (ex * ex + ez * ez), 0, 1),
              gx = px[k] + ex * t - x,
              gz = pz[k] + ez * t - z,
              m = Math.sqrt(gx * gx + gz * gz)
            if (!best || m < best.dist)
              best = { r, s: (k + t) * DS, dist: m, side: ex * -gz - ez * -gx > 0 ? 1 : -1, y: r.py[k] + (r.py[k + 1] - r.py[k]) * t }
          }
          out.push(best)
        }
      }
    return out
  }
  // roughly how far it is to the nearest road
  away(x, z) {
    let best = 1e12
    const { far } = this
    for (let i = 0; i < far.length; i += 2) {
      const a = far[i] - x,
        b = far[i + 1] - z,
        e = a * a + b * b
      if (e < best) best = e
    }
    return Math.sqrt(best)
  }
  // How high the ground is.
  high(x, z, legs = this.legs(x, z), away = legs.length ? 0 : this.away(x, z)) {
    const y = hills(x, z, away < 60 ? TAME : TAME + (1 - TAME) * sm(60, 420, away))
    let lo = -1e9,
      hi = 1e9
    for (const q of legs) {
      if (q.r.tunnel(q.s)) {
        // it goes over the top. From the mouth of the tunnel the hill rises at a slope, inwards and to both sides.
        const [a, b] = q.r.tunnels.find(([a, b]) => q.s >= a && q.s < b)
        if (q.dist < 11) lo = Math.max(lo, q.y + 7.4)
        hi = Math.min(hi, q.y + 7.9 + 1.15 * Math.min(q.s - a, b - q.s) + Math.max(0, q.dist - 5) * 1.25)
        continue
      }
      const e = this.side(q.r, q.s, q.side),
        out = q.dist - e.wide
      if (out <= 0) {
        lo = Math.max(lo, q.y - 0.12)
        hi = Math.min(hi, q.y - 0.12)
        continue
      }
      lo = Math.max(lo, q.y - 0.12 - e.drop - out * (e.drop > 1 ? 1.1 : 0.8))
      // (towards the sea nothing gets higher than the road, or one would not see it)
      hi = Math.min(hi, e.drop > 1 ? q.y - e.drop - 0.12 - Math.min(2, out * 0.1) : q.y - 0.12 + e.wall + out * 1.25)
    }
    return lo > hi ? (lo + hi) / 2 : clamp(y, lo, hi)
  }
}
export { SEA }
