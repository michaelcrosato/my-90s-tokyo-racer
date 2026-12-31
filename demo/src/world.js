import * as THREE from 'three/webgpu'
import { uvOf } from './atlas.js'
import { mod, DS, LANE, EDGE, KERB, OPEN, APART, DRUMS } from './roads.js'
import { places, DRY } from './places.js'
import { garage } from './garage.js'
import { parking } from './parking.js'
import { circuit } from './circuit.js'
import { country } from './country.js'
import { street } from './street.js'

// A pile of quads with everything the light needs to know about them.
export class Geo {
  constructor() {
    this.p = []
    this.n = []
    this.u = []
    this.d = []
    this.c = []
    this.z = []
    this.i = []
  }
  // (one by one, because a million and a half of them are made at the start)
  vert(p, n, u, d, c, z) {
    this.p.push(p[0], p[1], p[2])
    this.n.push(n[0], n[1], n[2])
    this.u.push(u[0], u[1])
    this.d.push(d[0], d[1], d[2], d[3])
    this.c.push(c[0], c[1], c[2])
    return this.z.push(z) - 1
  }
  quad(a, b, c, d, uv, dat, col = [1, 1, 1], zone = 0, n = null) {
    // a b c d go round the edge
    if (!n) {
      const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
      n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
      const l = Math.hypot(...n) || 1
      n = n.map((v) => v / l)
    }
    const [u0, v0, u1, v1] = uv,
      i = this.vert(a, n, [u0, v1], dat, col, zone)
    this.vert(b, n, [u1, v1], dat, col, zone)
    this.vert(c, n, [u1, v0], dat, col, zone)
    this.vert(d, n, [u0, v0], dat, col, zone)
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  copy() {
    return Object.assign(new Geo(), Object.fromEntries(Object.entries(this).map(([k, v]) => [k, v.slice()])))
  }
  // all of it, or only some of its triangles
  build(from = 0, to = this.i.length) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2))
    g.setAttribute('dat', new THREE.Float32BufferAttribute(this.d, 4))
    g.setAttribute('col', new THREE.Float32BufferAttribute(this.c, 3))
    g.setAttribute('zone', new THREE.Float32BufferAttribute(this.z, 1))
    g.setIndex(this.i.slice(from, to))
    g.computeBoundingSphere()
    return g
  }
}

export const MERC = [0.8, 1.0, 0.88],
  SOD = [1.0, 0.63, 0.27],
  TUBE = [0.93, 1.0, 0.9]
const WEDGE = 62, // where a road has split, the two walls between are one solid wedge up to here
  BACK = 200, // the lamps' table begins this far before S = 0
  GROUND = -4
export const dice = (seed) => {
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return { rnd, rr: (a, b) => a + (b - a) * rnd(), pick: (a) => a[Math.floor(rnd() * a.length)] }
}
const has = (list, s) => (list || []).some(([a, b]) => s >= a && s < b)
// Pieces of ground without a dent, as their corners [x, z], one after the other. How far is a place from each of their edges, to one side of it?
const edges = (P, [x, z]) =>
  P.map(([a, c], i) => {
    const [b, d] = P[(i + 1) % P.length]
    return ((x - a) * (d - c) - (z - c) * (b - a)) / (Math.hypot(b - a, d - c) || 1)
  })
// is the place inside, and that far from the edge?
const inside = (P, at, far) => edges(P, at).every((v) => v > far) || edges(P, at).every((v) => v < -far)
// is there a gap that wide between two of them?
const apart = (P, Q, gap) =>
  [P, Q].some((A) => {
    const [p, q] = [P, Q].map((M) => M.map((m) => edges(A, m)))
    return A.some((_, i) => {
      const [a, b] = [p, q].map((M) => M.map((m) => m[i]))
      return Math.min(...a) > Math.max(...b) + gap || Math.min(...b) > Math.max(...a) + gap
    })
  })

// what stands along each road. Lamps are white in town and orange out by the water, as they were.
const DRESS = {
  loop: {
    orange: [[2120, 4520]],
    wallL: [
      [180, 560],
      [3000, 3060],
      [4900, 5080],
    ],
    wallR: [
      [420, 760],
      [2880, 3420],
      [5200, 5700],
    ],
    over: [742, 2960, 5080, 3480],
    led: [
      [600, 'led'],
      [2480, 'led2'],
      [3560, 'led'],
      [5920, 'led2'],
    ],
  },
  bay: {
    orange: [
      [2660, 4330],
      [5060, 9999],
    ],
    rail: [[1190, 2900]], // no wall here but a railing, so that you see the water
    led: [
      [1110, 'wind'],
      [2990, 'led2'],
      [5480, 'led'],
    ],
    over: [5560],
  },
  towers: {
    wallL: [
      [420, 760],
      [2060, 2400],
    ],
    wallR: [
      [900, 1240],
      [2500, 2860],
    ],
    led: [[1960, 'led2']],
    over: [1180, 2700],
  },
  link: {
    orange: [[0, 9999]],
    rail: [[1000, 3300]],
    led: [
      [900, 'wind'],
      [3700, 'led2'],
    ],
    over: [4200],
  },
  park: { orange: [[0, 9999]], rail: [[110, 330]] },
}

export function makeWorld(net) {
  const { loop, forks, joins } = net,
    lamps = [],
    blocks = [], // every house: its corners on the ground as [x, z], one after the other, and how high its roof is
    at = net.place,
    pos = (r, s, x, y, f = at(r, s)) => net.pos(0, x, y, f),
    // each road in pieces of about 150 m
    pieces = new Map(
      [...net.roads, net.circuit, net.garage].map((r) => [r, Array.from({ length: Math.round(r.L / 153) }, () => new Geo())]),
    ),
    geo = (r, s) => {
      const g = pieces.get(r),
        k = Math.floor((r.ring ? mod(s, r.L) : Math.min(r.L - 0.01, Math.max(0, s))) / (r.L / g.length))
      return g[k % g.length]
    },
    dress = (r) => DRESS[r.name] || {},
    // is the other carriageway beside this one?
    two = (r, s) => (r.pair ? s > r.pair[0] && s < r.pair[1] : r.ring || (r.both && s > r.tunnels[0][1] && s < r.tunnels[1][0])),
    sodium = (r, s) => has(dress(r).orange, s),
    rail = (r, s) => has(dress(r).rail, s),
    // the parking area is no road: it is built by hand (parking.js)
    lot = (r, s) => !!r.lot && s > r.lot.from - 26 && s < r.lot.to + 26,
    // out in the country a road lies on the ground, and that is built elsewhere as well (country.js)
    low = (r, s) => !!r.ground && s > r.ground[0] && s < r.ground[1],
    // how much the wall on the left stands further in than usual, because there is no left lane
    inset = (r, s) => net.walls(r, s)[0] + EDGE + KERB,
    // the stretch where the nose is still a wedge: is it on this road's left, or on its right? And how far is it to where the two begin to part?
    tip = (r, s) => {
      for (const [list, main, sign] of [
        [forks, 'from', 1],
        [joins, 'into', -1],
      ])
        for (const f of list) {
          const q = f[main] === r ? net.past(r, f.at, s) * sign : f.road === r ? (sign > 0 ? s : r.L - s) : -1
          if (q >= OPEN && q < WEDGE) return { side: f[main] === r ? 'left' : 'right', q }
        }
      return null
    },
    wedge = (r, s) => tip(r, s)?.side,
    // how far behind the foot of a parapet something may stand: on the wedge there is less room, because the other road's has to fit as well
    behind = (r, s, want) => {
      const q = tip(r, s)?.q
      return q ? Math.min(want, (APART * q * q) / 2 - Math.min(KERB, APART * q * q * 0.42) - 0.04) : want
    }

  // is that in the middle of a road that lies on the ground, or right beside it?
  const beneath = (q, x, z) => {
    for (let i = Math.max(0, Math.floor(q.ground[0] / DS)); i < Math.min(q.n, q.ground[1] / DS); i += 3)
      if (
        Math.abs(q.px[i] - x) < 24 &&
        Math.hypot(q.px[i] - x + (q.pair ? 4.6 * q.tz[i] : 0), q.pz[i] - z - (q.pair ? 4.6 * q.tx[i] : 0)) < (q.pair ? 16 : 8)
      )
        return true
    return false
  }
  // ribbons that follow a road. Where their edges are may change along the way.
  const val = (v, s) => (typeof v === 'function' ? v(s) : v)
  const strip = (r, s0, s1, x0, y0, x1, y1, mat, o = {}) => {
    const n = Math.max(1, Math.round((s1 - s0) / (o.step || 4))),
      g = o.g || geo(r, (s0 + s1) / 2)
    let prev = null
    for (let i = 0; i <= n; i++) {
      const s = s0 + (s1 - s0) * (i / n),
        k = Math.min(s1 - 1e-3, Math.max(s0 + 1e-3, s)),
        f = at(r, s),
        [xa, ya, xb, yb] = [x0, y0, x1, y1].map((v) => val(v, k)),
        dx = xb - xa,
        dy = yb - ya,
        l = Math.hypot(dx, dy) || 1,
        nn = [0, 1, 2].map((k) => (f.r[k] * -dy + f.u[k] * dx) / l),
        a = pos(r, s, xa, ya, f),
        b = pos(r, s, xb, yb, f),
        u0 = o.flat ? xa : (o.u0 ?? 0),
        u1 = o.flat ? xb : (o.u1 ?? l),
        dat = [mat, r.from + s, o.z || 0, o.w || 0],
        col = val(o.col, k) || [1, 1, 1]
      const ia = g.vert(a, nn, [u0, s], dat, col, o.zone || 0),
        ib = g.vert(b, nn, [u1, s], dat, col, o.zone || 0)
      if (prev) g.i.push(prev[0], prev[1], ib, prev[0], ib, ia)
      prev = [ia, ib]
    }
  }
  // a box standing on the road's own axes
  const box = (r, s, x0, x1, y0, y1, len, mat, o = {}) => {
    const g = o.g || geo(r, s),
      f = at(r, s),
      q = (x, y, z) => {
        const p = pos(r, s, x, y, f)
        return [p[0] + f.t[0] * z, p[1] + f.t[1] * z, p[2] + f.t[2] * z]
      },
      h = len / 2,
      dat = [mat, r.from + s, o.z || 0, o.w || 0],
      c = o.col || [1, 1, 1],
      uv = o.uv || [0, 0, 1, 1],
      zn = o.zone || 0
    g.quad(q(x0, y0, -h), q(x1, y0, -h), q(x1, y1, -h), q(x0, y1, -h), uv, dat, c, zn)
    g.quad(q(x1, y0, h), q(x0, y0, h), q(x0, y1, h), q(x1, y1, h), uv, dat, c, zn)
    g.quad(q(x0, y0, h), q(x0, y0, -h), q(x0, y1, -h), q(x0, y1, h), uv, dat, c, zn)
    g.quad(q(x1, y0, -h), q(x1, y0, h), q(x1, y1, h), q(x1, y1, -h), uv, dat, c, zn)
    g.quad(q(x0, y1, -h), q(x1, y1, -h), q(x1, y1, h), q(x0, y1, h), uv, dat, c, zn)
    g.quad(q(x0, y0, h), q(x1, y0, h), q(x1, y0, -h), q(x0, y0, -h), uv, dat, c, zn)
  }
  // a flat board facing the traffic
  const board = (r, s, x0, x1, y0, y1, mat, uv, o = {}) => {
    const f = at(r, s)
    ;(o.g || geo(r, s)).quad(
      pos(r, s, x0, y0, f),
      pos(r, s, x1, y0, f),
      pos(r, s, x1, y1, f),
      pos(r, s, x0, y1, f),
      uv,
      [mat, r.from + s, o.z || 0, o.w || 0],
      o.col || [1, 1, 1],
      o.zone || 0,
    )
  }

  // where two roads part or come together, and where the wedge between them ends
  const seams = (r) =>
    [
      [forks, 'from', 1],
      [joins, 'into', -1],
    ].flatMap(([list, main, sign]) =>
      list.flatMap((f) => [
        ...(f[main] === r ? [f.at, f.at + OPEN * sign, f.at + WEDGE * sign] : []),
        ...(f.road === r ? [OPEN, WEDGE].map((q) => (sign > 0 ? q : r.L - q)) : []),
      ]),
    )

  // ---------------------------------------------------------------- the decks
  for (const r of net.roads) {
    const g0 = pieces.get(r),
      CH = r.L / g0.length,
      marks = [
        ...r.tunnels.flat(),
        ...(dress(r).rail || []).flat(),
        ...(r.lot ? [r.lot.from - 26, r.lot.to + 26] : []),
        ...(r.ground || []),
        ...seams(r),
      ]
    for (let k = 0; k < g0.length; k++) {
      const g = g0[k],
        a = k * CH,
        b = a + CH,
        cuts = [a, ...marks.filter((t) => t > a && t < b), b].sort((x, y) => x - y)
      for (let q = 0; q + 1 < cuts.length; q++) {
        const s0 = cuts[q],
          s1 = cuts[q + 1],
          m = (s0 + s1) / 2
        const tn = r.tunnel(m)
        if (lot(r, m) || (low(r, m) && !tn)) continue
        const t = net.throat(r, m),
          nose = wedge(r, m),
          wide = (s) => net.throat(r, s).wide,
          // x as it would be on a road with both lanes, moved to where the wall really is
          L = (x) => (s) => x + net.walls(r, s)[0] + EDGE + KERB,
          R = (x) => (s) => x + net.walls(r, s)[1] - EDGE - KERB,
          // Where two roads share the asphalt, each of them has its own half. The paint follows the left line; beyond it, or
          // beyond the right one, is the striped part nobody drives on.
          col = (s) => [net.left(r, s), t?.main ? 0 : 1, t && !t.main ? 0 : 1]
        strip(
          r,
          s0,
          s1,
          t?.main ? (s) => -0.01 - wide(s) / 2 : L(-4.25),
          0,
          t && !t.main ? (s) => EDGE + 0.01 + wide(s) / 2 : R(4.25),
          0,
          0,
          {
            g,
            flat: true,
            zone: tn ? 1 : 0,
            col,
          },
        )
        if (tn) {
          strip(r, s0, s1, -4.2, 0, -4.35, 0.42, 2, { g, zone: 1 })
          strip(r, s0, s1, -4.35, 0.42, -4.75, 0.45, 2, { g, zone: 1 })
          strip(r, s0, s1, -4.75, 0.45, -4.62, 5.0, 4, { g, u0: 0.45, zone: 1 })
          strip(r, s0, s1, 4.62, 5.0, 4.75, 0.45, 4, { g, u0: 5.0, u1: 0.45, zone: 1 })
          strip(r, s0, s1, 4.75, 0.45, 4.2, 0, 2, { g, zone: 1 })
          strip(r, s0, s1, -4.62, 5.0, 4.62, 5.0, 5, { g, zone: 1 })
          continue
        }
        const open = rail(r, m),
          // a parapet on one side: X places it, k says which side. Behind it is the edge of the deck, for those who see it from elsewhere.
          parapet = (X, k) => {
            if (open) {
              strip(r, s0, s1, X(4.2 * k), 0, X(4.3 * k), 0.3, 2, { g, u0: 0 })
              strip(r, s0, s1, X(4.3 * k), 0.3, X(4.86 * k), 0.3, 2, { g, u0: 1, u1: 1.3 })
              for (const [y, h] of [
                [0.56, 0.05],
                [0.8, 0.05],
                [1.06, 0.09],
              ])
                strip(r, s0, s1, X(4.6 * k), y, X(4.6 * k), y + h, 7, { g })
              for (let s = Math.ceil(s0 / 2.5) * 2.5; s < s1; s += 2.5) {
                const x = X(4.6 * k)(s)
                board(r, s, x - 0.05, x + 0.05, 0.3, 1.1, 7, [0, 0, 1, 1], { g })
              }
            } else {
              strip(r, s0, s1, X(4.2 * k), 0, X(4.42 * k), 0.32, 2, { g, u0: 0 })
              strip(r, s0, s1, X(4.42 * k), 0.32, X(4.52 * k), 0.98, 2, { g, u0: 0.32, u1: 0.98 })
              strip(r, s0, s1, X(4.52 * k), 0.98, X(4.86 * k), 0.98, 2, { g, u0: 1, u1: 1.3 })
              strip(r, s0, s1, X(4.68 * k), 1.3, X(4.68 * k), 1.36, 7, { g })
            }
            strip(r, s0, s1, X(4.86 * k), open ? 0.3 : 0.98, X(4.86 * k), -1.7, 2, { g, u0: 1, u1: 3.6, step: 8 })
          }
        const pair = two(r, m)
        if (!t?.main && nose !== 'left') parapet(L, -1)
        if (pair) {
          strip(r, s0, s1, 4.45, 0.92, 4.2, 0, 2, { g, u0: 0.92, u1: 0 })
          strip(r, s0, s1, 4.45, 0.92, 4.75, 0.92, 2, { g, u0: 1, u1: 1.3 })
          strip(r, s0, s1, 4.75, 0.92, 5.0, 0, 2, { g, u0: 0.92, u1: 0 })
          strip(r, s0, s1, 4.95, 0, 13.45, 0, 0, { g, u0: -4.25, u1: 4.25, z: 1 })
          if (open) parapet((x) => () => x + 9.2, 1)
          else {
            strip(r, s0, s1, 13.4, 0, 13.7, 0.98, 2, { g })
            strip(r, s0, s1, 13.7, 0.98, 14.05, 0.98, 2, { g, u0: 1, u1: 1.3 })
            strip(r, s0, s1, 13.88, 1.3, 13.88, 1.36, 7, { g })
            strip(r, s0, s1, 14.05, 0.98, 14.05, -1.7, 2, { g, u0: 1, u1: 3.6, step: 8 })
          }
        } else if (!(t && !t.main) && nose !== 'right') parapet(R, 1)
        strip(
          r,
          s0,
          s1,
          t?.main ? (s) => -wide(s) / 2 : L(-4.86),
          -1.7,
          t && !t.main ? (s) => EDGE + wide(s) / 2 : pair ? 14.05 : R(4.86),
          -1.7,
          5,
          { g, step: 8 },
        )
      }
    }
  }
  // the noses: a solid wedge from where the walls part to where there is room for two of them
  for (const [list, main, sign] of [
    [forks, 'from', 1],
    [joins, 'into', -1],
  ])
    for (const f of list) {
      const A = f[main],
        B = f.road,
        g = geo(A, f.at + OPEN * sign),
        cut = (q) => {
          const sa = f.at + q * sign,
            sb = sign > 0 ? q : B.L - q,
            a = net.walls(A, sa)[0],
            b = net.walls(B, sb)[1]
          return [pos(A, sa, a, 0), pos(A, sa, a - 0.05, 0.98), pos(B, sb, b + 0.05, 0.98), pos(B, sb, b, 0), A.from + sa, sa]
        },
        quad = (a, b, c, d, S, s0, s1, u) => g.quad(a, b, c, d, [u, s1, u + 0.98, s0], [2, S, 0, 0])
      for (let q = OPEN + 0.01; q < WEDGE; q += 4) {
        const c = cut(q),
          d = cut(Math.min(WEDGE, q + 4))
        quad(c[0], c[1], d[1], d[0], c[4], c[5], d[5], 0)
        quad(c[1], c[2], d[2], d[1], c[4], c[5], d[5], 1)
        quad(c[2], c[3], d[3], d[2], c[4], c[5], d[5], 0)
      }
      const c = cut(OPEN + 0.01)
      quad(c[0], c[3], c[2], c[1], c[4], 0, 1, 0)
      if (sign < 0) continue
      // drums to break your fall, a striped board, and a lamp that never stops flashing
      for (const [q, x] of DRUMS) {
        const e = at(A, f.at + q),
          c = (i, y) => {
            const a = (i / 5) * Math.PI
            return pos(A, 0, x + Math.cos(a) * 0.27, y, e).map((v, k) => v + e.t[k] * Math.sin(a) * 0.27)
          }
        for (let i = 0; i < 10; i++)
          g.quad(c(i, 0), c(i + 1, 0), c(i + 1, 0.86), c(i, 0.86), [0, 0.86, 0.17, 0], [18, A.from + f.at + q, 1, 0])
        g.quad(c(0, 0.86), c(2.5, 0.86), c(5, 0.86), c(7.5, 0.86), [0, 0, 0.1, 0.02], [18, A.from + f.at + q, 1, 0])
      }
      const x = -0.61,
        s = f.at + OPEN - 1.2
      board(A, s, x - 0.52, x + 0.52, 0.25, 1.6, 18, [-1, 0, 1, 1.35])
      box(A, s + 0.1, x - 0.05, x + 0.05, 0, 2.3, 0.1, 7)
      for (const y of [2.05, 2.45])
        board(A, s - 0.05, x - 0.13, x + 0.13, y - 0.13, y + 0.13, 12, [0, 0, 1, 1], {
          z: 9000,
          w: y > 2.2 ? 0 : 0.5,
          col: [1, 0.55, 0.06],
        })
    }

  for (const r of net.roads) {
    // sound barriers, and the walls of the ramps, right up to the mouths of the tunnels
    for (let k = 0; k < r.L - 1; k += 16) {
      let s = k,
        e = Math.min(r.L, k + 16)
      for (const [a, b] of r.tunnels) {
        if (s < a && e > a) e = a
        if (s >= a && s < b && e > b) s = b
      }
      const m = (s + e) / 2
      if (r.tunnel(m) || low(r, m)) continue
      const i = (x) => (q) => x + inset(r, q),
        far = two(r, m) ? 13.9 : 4.68,
        W = dress(r)
      if (has(W.wallL, s) && !net.throat(r, m)) {
        strip(r, s, e, i(-4.64), 0.98, i(-4.64), 3.3, 3)
        strip(r, s, e, i(-4.64), 3.3, i(-4.15), 4.0, 3, { u0: 2.3 })
      }
      if (has(W.wallR, s)) {
        strip(r, s, e, far, 0.98, far, 3.3, 3)
        strip(r, s, e, far, 3.3, far - 0.5, 4.0, 3, { u0: 2.3 })
      }
      // Behind the parapets stand the walls of the cutting. Where two roads are one already, there is none between them.
      const d = Math.max(0, -Math.min(at(r, s).p[1], at(r, e).p[1]) + 1.4)
      if (d > 1.5) {
        const cuts = [s, ...seams(r).filter((q) => q > s && q < e), e].sort((x, y) => x - y),
          left = (x) => (q) => net.walls(r, q)[0] - behind(r, q, x),
          right = (x) => (q) => (two(r, m) ? 13.42 + x : net.walls(r, q)[1] + behind(r, q, x))
        for (let q = 0; q + 1 < cuts.length; q++) {
          const [a, b] = [cuts[q], cuts[q + 1]],
            t = net.throat(r, (a + b) / 2)
          if (!t?.main) strip(r, a, b, left(0.5), 0.98, left(0.6), d, 2, { u0: 0.98, u1: d })
          if (!t || t.main) strip(r, a, b, right(0.48), 0.98, right(0.58), d, 2, { u0: 0.98, u1: d })
        }
      }
    }
    // the columns it stands on. The big bridge has none.
    for (let s = 20; s < r.L; s += 38) {
      const y = at(r, s).p[1]
      if (y < 3 || low(r, s) || net.throat(r, s) || wedge(r, s) || (r.bridge && s > r.bridge[0] && s < r.bridge[3])) continue
      const [x0, x1] = two(r, s) ? [-4.6 + inset(r, s), 13.8] : [-4.6 + inset(r, s), 4.6],
        m = (x0 + x1) / 2,
        f = at(r, s),
        foot = [f.p[0] + f.r[0] * m, f.p[2] + f.r[2] * m]
      if (net.roads.some((q) => q.ground && q !== r && beneath(q, ...foot))) continue
      box(r, s, x0, x1, -3.3, -1.7, 2.2, 2, { uv: [0, 0, 6, 1.6] })
      box(r, s, m - 1.5, m + 1.5, GROUND - f.p[1], -3.3, 2.4, 2, { uv: [0, 0, 3, 12] })
    }
  }

  // ---------------------------------------------------------------- lamps: poles in the open, rows of tubes in the tunnels
  const lamp = (r, s, x, y, I, half, along, col, lum) => {
    const f = at(r, s),
      p = pos(r, s, x, y, f),
      h = along ? f.t : f.r,
      // (in a tunnel and in the garage they burn by day as well)
      l = {
        r,
        s,
        S: r.from + s,
        p,
        I,
        h: h.map((v) => v * half),
        col,
        deep: along && r !== net.garage ? 1 : 0,
        always: r === net.garage || r.tunnel(s),
      },
      w = r === net.garage ? 0.02 : 0.13 // a bare tube, or a housing
    lamps.push(l)
    if (!lum) return l
    if (along) box(r, s, x - w, x + w, y - w * 0.4, y + w * 0.55, half * 2, 6, { z: lum, col, zone: 1 })
    else box(r, s, x - half, x + half, y - 0.1, y + 0.08, 0.3, 6, { z: lum, col })
    return l
  }
  for (const r of net.roads) {
    for (let s = 9; s < r.L; s += 36) {
      if (r.tunnel(s) || lot(r, s) || low(r, s) || net.throat(r, s)?.main || wedge(r, s) === 'left') continue
      const c = sodium(r, s) ? SOD : MERC,
        i = inset(r, s)
      lamp(r, s, -3.05 + i, 8.7, 2500, 0.36, false, c, 15000)
      box(r, s, -4.8 + i, -4.68 + i, 0.98, 8.75, 0.12, 7)
      box(r, s, -4.75 + i, -3.3 + i, 8.7, 8.78, 0.08, 7)
    }
    for (let s = 27; s < r.L; s += 36) {
      if (r.tunnel(s) || !two(r, s)) continue
      const c = sodium(r, s) ? SOD : MERC
      lamp(r, s, 12.2, 8.7, 2500, 0.36, false, c, 15000)
      box(r, s, 13.82, 13.94, 0.98, 8.75, 0.12, 7)
      box(r, s, 12.4, 13.9, 8.7, 8.78, 0.08, 7)
    }
    r.tunnels.forEach(([a, b], i) => {
      const c = i ? SOD : TUBE
      for (let s = a + 4; s < b - 2; s += 9) {
        lamp(r, s, -3.75, 4.62, 520, 0.66, true, c, 5200)
        lamp(r, s + 0.01, 3.75, 4.62, 520, 0.66, true, c, 5200)
      }
    })
    // reflectors on the walls, orange on the median
    for (let s = 5; s < r.L; s += 10) {
      if (lot(r, s) || (low(r, s) && !r.tunnel(s))) continue
      const z = r.tunnel(s) ? 1 : 0,
        t = net.throat(r, s),
        [a, b] = net.walls(r, s)
      if (!t?.main) board(r, s, a - 0.22, a - 0.09, 0.7, 0.84, 11, [0, 0, 1, 1], { z: 34, col: [1, 1, 0.92], zone: z })
      if (!t || t.main)
        board(r, s, b + 0.07, b + 0.2, 0.7, 0.84, 11, [0, 0, 1, 1], { z: 34, col: two(r, s) ? [1, 0.52, 0.12] : [1, 1, 0.92], zone: z })
    }
  }
  // where the roads are, on squared paper, so that nothing gets built on one
  const CELL = 48,
    paper = new Map()
  for (const r of net.roads)
    for (let i = 0; i < r.n; i += 4) {
      const f = at(r, i * DS),
        pair = two(r, i * DS),
        m = pair ? 4.6 : 0,
        x = f.p[0] + f.r[0] * m,
        z = f.p[2] + f.r[2] * m,
        k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL)
      if (!paper.has(k)) paper.set(k, [])
      paper.get(k).push([x, z, pair ? 13 : 6.4, r, i * DS])
    }
  // the dots of the roads that something r metres large may touch there, one after the other, until `it` says yes to one
  const any = (x, z, r, it) => {
    const n = Math.ceil((r + 13) / CELL),
      a = Math.floor(x / CELL),
      b = Math.floor(z / CELL)
    for (let i = a - n; i <= a + n; i++)
      for (let j = b - n; j <= b + n; j++)
        for (const p of paper.get(i + ',' + j) || []) if (Math.hypot(p[0] - x, p[1] - z) < r + p[2] && it(p)) return true
    return false
  }
  const onRoad = (x, z, r, which) => any(x, z, r, (p) => which(p[3]))
  // How high up is there room above a piece of ground, until another road passes over it? (ground: its corners, one after the other. A deck
  // is 1.7 m thick, and the beams it lies on hang 1.6 m further down.) A road that lies lower than that leaves none at all.
  const under = (r, ground) => {
    const [x, z] = [0, 1].map((k) => ground.reduce((sum, p) => sum + p[k], 0) / ground.length),
      size = Math.max(...ground.map((p) => Math.hypot(p[0] - x, p[1] - z)))
    let room = Infinity
    any(x, z, size + 4 * DS, ([, , , q, s]) => {
      if (q === r || q.tunnel(s)) return false
      const f = at(q, s),
        g = at(q, Math.min(q.L, s + 4 * DS)),
        [a, b] = [-4.86 + inset(q, s), two(q, s) ? 14.05 : 4.86],
        deck = [
          [f, a],
          [f, b],
          [g, b],
          [g, a],
        ].map(([e, d]) => [e.p[0] + e.r[0] * d, e.p[2] + e.r[2] * d])
      if (!apart(ground, deck, 1.2)) room = Math.min(room, f.p[1] - 3.3, g.p[1] - 3.3)
      return false
    })
    return room
  }
  const home = garage({ net, geo, strip, box, board, lamp, pos, Geo, TUBE, SOD })
  parking({ net, geo, strip, box, board, lamp, pos, MERC, TUBE })
  const fields = circuit({ net, geo, Geo, strip, box, board, lamp, pos, MERC, SOD, TUBE }),
    kit = { net, geo, Geo, dice, strip, box, board, lamp, pos, under, blocks, MERC, SOD, TUBE },
    west = country(kit)
  street(kit)
  // What all of the city stands on: the last thing to be drawn, because most of it is hidden, in pieces of a kilometre. Where a road goes down into it there is a
  // cut, or it would lie over the ramps like a lid and hide the ceiling of the tunnels, which is hardly higher.
  const bottom = new Map(),
    LEVEL = GROUND - 0.06,
    SMALL = 300 / 16,
    BESIDE = SMALL * 1.6, // so far to both sides of a cut the ground follows the road
    floor = (a, b, c, d) => {
      const k = Math.floor((a[0] + c[0]) / 2400) + ',' + Math.floor((a[2] + c[2]) / 2400)
      if (!bottom.has(k)) bottom.set(k, Object.assign(new Geo(), { of: 'bottom' }))
      bottom.get(k).quad(a, b, c, d, [0, 0, 1, 1], [93, net.total - 100, 0, 0])
    },
    // from how far left of the road's middle to how far right of it the cut goes
    breadth = (r, s) => [-5.05 + inset(r, s), two(r, s) && !r.tunnel(s) ? 14.4 : 5.05],
    cuts = []
  for (const r of net.roads) {
    const deep = (s) => !lot(r, s) && !low(r, s) && pos(r, s, 0, 0)[1] < GROUND + 0.7
    for (let s = 0; s < r.L; s += 6) {
      if (!deep(s)) continue
      const from = s
      while (s < r.L && deep(s)) s += 6
      cuts.push({ r, from, to: Math.min(s, r.L) })
    }
  }
  const dots = cuts.flatMap(({ r, from, to }) =>
    Array.from({ length: Math.ceil((to - from) / 6) + 1 }, (_, i) => {
      const s = Math.min(to, from + 6 * i),
        [a, b] = breadth(r, s),
        [x, , z] = pos(r, s, (a + b) / 2, 0)
      return [x, z, (b - a) / 2, r]
    }),
  )
  // (by squares of 32 metres, for whoever asks about a place)
  const cut = new Map()
  for (const q of dots) {
    const r = q[2] + 1
    for (let i = Math.floor((q[0] - r) / 32); i <= Math.floor((q[0] + r) / 32); i++)
      for (let j = Math.floor((q[1] - r) / 32); j <= Math.floor((q[1] + r) / 32); j++) {
        const k = i * 4096 + j
        if (!cut.has(k)) cut.set(k, [])
        cut.get(k).push(q)
      }
  }
  const lay = (x, z, size) => {
    const near = dots.some(([a, b, half]) => Math.hypot(x + size / 2 - a, z + size / 2 - b) < half + size * 0.71 + 4)
    if (near && size > SMALL) {
      for (const [i, k] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ])
        lay(x + (i * size) / 2, z + (k * size) / 2, size / 2)
    } else if (!near) floor([x, LEVEL, z + size], [x + size, LEVEL, z + size], [x + size, LEVEL, z], [x, LEVEL, z])
  }
  for (let x = -1500; x < 2700; x += 300) for (let z = -2760; z < 1800; z += 300) if (DRY(x + 150, z + 150)) lay(x, z, 300)
  for (const { r, from, to } of cuts) {
    const long = BESIDE + 12, // (it goes on for a little beyond both ends, below the road)
      // on the ground; or, over a tunnel, just above its ceiling, which leans with the road
      flat = (s, x, over = 0) => {
        const p = pos(r, r.ring ? s : Math.min(r.L - 0.01, Math.max(0.01, s)), x, over)
        return [p[0], over ? Math.max(LEVEL, p[1]) : LEVEL, p[2]]
      },
      // (not where there is water, and not across the cut of another road: up to there it goes in smaller and smaller pieces)
      taken = ([x, , z]) =>
        !DRY(x, z) ||
        !!cut
          .get(Math.floor(x / 32) * 4096 + Math.floor(z / 32))
          ?.some(([u, v, half, o]) => o !== r && Math.hypot(x - u, z - v) < half + 1),
      piece = (s, e, a, b, over) => {
        const q = [flat(s, a, over), flat(s, b, over), flat(e, b, over), flat(e, a, over)],
          full = q.filter(taken).length,
          m = (s + e) / 2,
          n = (a + b) / 2
        if (!full) return floor(...q)
        if (full === 4 || e - s < 4) return
        for (const [u, v] of [
          [s, m],
          [m, e],
        ])
          for (const [x, y] of [
            [a, n],
            [n, b],
          ])
            piece(u, v, x, y, over)
      },
      across = (s, e, x0, x1, over) => {
        const n = Math.ceil((x1 - x0) / 10.2)
        for (let i = 0; i < n; i++) piece(s, e, x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n, over)
      }
    for (let s = from - long; s < to + long; s += 12) {
      const e = Math.min(s + 12, to + long),
        [a, b] = breadth(r, Math.min(to, Math.max(from, (s + e) / 2)))
      if (e <= from || s >= to) across(s, e, a - BESIDE, b + BESIDE)
      else {
        across(s, e, a - BESIDE, a)
        across(s, e, b, b + BESIDE)
      }
      // from above a tunnel is a low roof
      if (r.tunnel(s) && r.tunnel(e)) across(s, e, a, b, 5.2)
    }
  }
  // Where two roads run side by side, each one is lit by the other's lamps as well. And a ring begins where it ends.
  for (const l of lamps.slice()) {
    const copy = (r, s) => lamps.push({ ...l, r, s, S: r.from + s })
    for (const r of [loop, net.circuit]) {
      if (l.r === r && l.s < 160) copy(r, l.s + r.L)
      if (l.r === r && l.s > r.L - 160) copy(r, l.s - r.L)
    }
    for (const f of forks) {
      if (l.r === f.road && l.s < 230) copy(f.from, f.at + l.s)
      const q = l.r === f.from ? net.past(l.r, f.at, l.s) : 999
      if (Math.abs(q) < 190) copy(f.road, q)
    }
    for (const j of joins) {
      if (l.r === j.road && l.s > l.r.L - 230) copy(j.into, j.at + l.s - l.r.L)
      const q = l.r === j.into ? net.past(l.r, j.at, l.s) : 999
      if (Math.abs(q) < 190) copy(j.road, j.road.L + q)
    }
  }
  lamps.sort((x, y) => x.S - y.S)

  // ---------------------------------------------------------------- signs over the road
  const gantry = (r, s, list, lit = 1.2) => {
    const from = -5.0 + inset(r, s)
    box(r, s, from, from + 0.22, 0.9, 7.2, 0.22, 7)
    box(r, s, 4.5, 4.72, 0.9, 7.2, 0.22, 7)
    box(r, s, from, 4.72, 6.9, 7.08, 0.2, 7)
    for (const [n, x, w, h] of list)
      board(r, s - 0.2, x - w / 2, x + w / 2, 5.15 - (n[0] === 'm' ? 0.45 : 0), 5.15 + h - (n[0] === 'm' ? 0.45 : 0), 9, uvOf(n), {
        z: 60,
        w: lit,
      })
  }
  gantry(loop, 330, [
    ['signA', -1.9, 3.5, 1.75],
    ['signB', 1.9, 3.5, 1.75],
  ])
  gantry(loop, 3080, [
    ['signA', -1.9, 3.5, 1.75],
    ['exit', 1.9, 1.9, 1.9],
  ])
  // where the road splits you are told three times: well before, again, and at the nose. The left sign hangs over the lane that leaves.
  // They have lamps of their own, so that you can read them in time.
  const LIT = 34
  const SAY = {
    bay: ['toBay', 'toCity'],
    towers: ['toTowers', 'toCity'],
    link: ['toTowers', 'toCity'],
    park: ['toPark', 'onBay'],
    hakone: ['toHakone', 'toCity'],
    street: ['toShibuya', 'toCity'],
  }
  for (const f of forks) {
    const [l, r] = SAY[f.road.name]
    for (const [back, note] of [
      ...(f.road.apart ? [] : [[760, 'm800']]), // (that far back there is another one)
      [380, 'm400'],
      [0, null],
    ]) {
      // (on the loop it may be before the place where the counting begins)
      const s = f.from.ring ? (f.at - back + (back ? 0 : 18) + f.from.L) % f.from.L : f.at - back + (back ? 0 : 18),
        on = back ? f.from : f.road
      if (f.from.tunnel(s)) continue
      if (back)
        gantry(
          on,
          s,
          [
            [l, -1.8, 3.3, 1.65],
            [r, 1.8, 3.3, 1.65],
            [note, 0, 1.5, 0.375],
          ],
          LIT,
        )
      else {
        // over the split itself: one beam over both roads
        box(f.from, s, -8.6, -8.38, 0.9, 7.2, 0.22, 7)
        box(f.from, s, 4.5, 4.72, 0.9, 7.2, 0.22, 7)
        box(f.from, s, -8.6, 4.72, 6.9, 7.08, 0.2, 7)
        for (const [n, x] of [
          [l, -2.6],
          [r, 1.75],
        ])
          board(f.from, s - 0.2, x - 1.7, x + 1.7, 5.15, 6.85, 9, uvOf(n), { z: 60, w: LIT })
      }
    }
  }
  // and where the left lane ends, because another road comes in there
  for (const j of joins)
    for (const [r, s] of [
      [j.into, j.at - 330],
      [j.road, j.road.L - 230],
    ]) {
      const x = -5.35 + inset(r, s)
      box(r, s, x - 0.06, x + 0.06, -1, 4.6, 0.12, 7)
      board(r, s - 0.1, x - 0.95, x + 0.95, 2.9, 4.8, 9, uvOf(r === j.into ? 'merge' : 'narrow'), { z: 60, w: 7 })
    }
  for (const r of net.roads)
    for (const [s, n] of dress(r).led || []) {
      const i = inset(r, s)
      box(r, s, -1.95, 1.95, 5.25, 6.85, 0.3, 7)
      board(r, s - 0.18, -1.8, 1.8, 5.4, 6.7, 10, uvOf(n), { z: 260 })
      box(r, s, -5.0 + i, -4.8 + i, 0.9, 6.9, 0.2, 7)
      box(r, s, -5.0 + i, -1.9, 6.4, 6.55, 0.14, 7)
    }
  for (const [r, s] of [
    [loop, 1500],
    [loop, 1820],
    [loop, 4240],
    [net.roads[1], 4640],
  ])
    board(r, s, -1.5, 1.5, 4.25, 4.85, 10, uvOf('led'), { z: 200, zone: 1 })
  for (const r of net.roads) {
    // Tunnel mouths. The other carriageway has a tube of its own, and of that one sees the first eighty metres.
    r.tunnels.forEach(([a, b], i) => {
      for (const [s, way] of [
        [a, 1],
        [b, -1],
      ]) {
        const wall = (x0, x1) => board(r, s, x0, x1, 0, 5, 2, [(x0 + 9) / 5, 0, (x1 + 9) / 5, 12], {})
        board(r, s, -9, 16, 5.0, 10.4, 2, [0, 0, 5, 25], {})
        wall(-9, -4.62)
        if (!two(r, s - way * 8)) {
          wall(4.62, 16)
          continue
        }
        const end = s + way * 80,
          [s0, s1] = [Math.min(s, end), Math.max(s, end)],
          o = { zone: 1 }
        wall(4.62, 5.2)
        wall(13.9, 16)
        strip(r, s0, s1, 4.95, 0, 13.95, 0, 0, { ...o, u0: -4.25, u1: 4.75, z: 1 })
        strip(r, s0, s1, 5.2, 0, 5.2, 5.0, 4, o)
        strip(r, s0, s1, 13.9, 5.0, 13.9, 0, 4, { ...o, u0: 5.0, u1: 0 })
        strip(r, s0, s1, 5.2, 5.0, 13.9, 5.0, 5, o)
        board(r, end, 5.2, 13.9, 0, 5, 4, [0, 0, 5, 9], o)
        for (let q = s0 + 4; q < s1 - 2; q += 9)
          for (const x of [5.9, 13.1]) box(r, q, x - 0.13, x + 0.13, 4.57, 4.69, 1.32, 6, { ...o, z: 5200, col: i ? SOD : TUBE })
      }
    })
  }

  // ---------------------------------------------------------------- the city
  const spots = places({ net, geo, at, pos, strip, box, board, lamps, two, inset, onRoad: (x, z, r) => onRoad(x, z, r, () => true) }),
    taken = (x, z, r) => !DRY(x, z) || spots.keep.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + r)
  const NEON = Array.from({ length: 12 }, (_, i) => 'v' + i)

  // Four walls and a flat roof on four corners [x, z]. h: how high the roof is; dice: one number, which says what is lit; kind: 0 offices, 1 flats,
  // 2 without windows. Gives back what goes into the list of blocks.
  const raise = (g, C, h, S, dice, kind, col) => {
    for (const [i, n] of [0, 13, 29, 41].entries()) {
      const [a, b] = [C[i], C[(i + 1) % 4]]
      g.quad(
        [a[0], GROUND, a[1]],
        [b[0], GROUND, b[1]],
        [b[0], h, b[1]],
        [a[0], h, a[1]],
        [0, h - GROUND, Math.hypot(b[0] - a[0], b[1] - a[1]), 0],
        [8, S, dice + n, kind],
        col,
      )
    }
    g.quad(...C.map(([x, z]) => [x, h, z]), [0, 0, 1, 1], [8, S, dice, 2], col)
    return [C, h]
  }
  // one stretch of town. The loop's numbers come first, and in the order it always drew them: it has to stay the same town.
  const town = (r, from, to, seed, o = {}) => {
    const { rnd, rr, pick } = dice(seed),
      ring = r === loop
    const house = (s, x, w, d, h, st, sd) => {
      const f = at(r, s),
        yaw = rr(-0.1, 0.1),
        cs = Math.cos(yaw),
        sn = Math.sin(yaw),
        t = [f.t[0], 0, f.t[2]],
        tl = Math.hypot(t[0], t[2])
      t[0] /= tl
      t[2] /= tl
      const q0 = [-t[2], 0, t[0]],
        T = [t[0] * cs + q0[0] * sn, 0, t[2] * cs + q0[2] * sn],
        Rr = [-T[2], 0, T[0]]
      const cx = f.p[0] + f.r[0] * x,
        cz = f.p[2] + f.r[2] * x,
        rad = ring ? Math.hypot(w, d) / 2 : Math.max(w, d) * 0.53
      if (onRoad(cx, cz, rad, (p) => p === r)) return null
      // in the way of another road, or of the sea: it is thought up all the same, but not built
      const free = !onRoad(cx, cz, rad, (p) => p !== r) && !taken(cx, cz, rad),
        g = free ? geo(r, s) : new Geo(),
        q = (a, b, y) => [cx + Rr[0] * a + T[0] * b, y, cz + Rr[2] * a + T[2] * b],
        col = pick([
          [1, 0.95, 0.88],
          [0.8, 0.82, 0.85],
          [0.7, 0.62, 0.55],
          [0.95, 0.95, 0.95],
          [0.55, 0.57, 0.6],
        ]),
        W = w / 2,
        D = d / 2,
        C = [
          [-W, -D],
          [W, -D],
          [W, D],
          [-W, D],
        ].map(([a, b]) => [q(a, b, 0)[0], q(a, b, 0)[2]])
      const block = raise(g, C, h, r.from + s, sd, st, col)
      if (free) blocks.push(block)
      if (h > 58)
        for (const [a, b] of [
          [-W, -D],
          [W, D],
        ]) {
          const p = q(a, b, h + 1),
            e = 0.55,
            dt = [12, r.from + s, 5200, rnd()]
          g.quad(
            [p[0] - e, p[1] - e, p[2]],
            [p[0] + e, p[1] - e, p[2]],
            [p[0] + e, p[1] + e, p[2]],
            [p[0] - e, p[1] + e, p[2]],
            [0, 0, 1, 1],
            dt,
            [1, 0.1, 0.05],
          )
          g.quad(
            [p[0], p[1] - e, p[2] - e],
            [p[0], p[1] - e, p[2] + e],
            [p[0], p[1] + e, p[2] + e],
            [p[0], p[1] + e, p[2] - e],
            [0, 0, 1, 1],
            dt,
            [1, 0.1, 0.05],
          )
        }
      return { q, W, D, h, g, side: Math.sign(x) }
    }
    const c = {
      step: 17,
      near: 0.86,
      w: [9, 17],
      d: [10, 17],
      h: [1.5, 17],
      tall: [0.2, 14],
      gap: [9, 16],
      flats: 0.42,
      shops: 0.86,
      neon: 0.62,
      size: [4.5, 8.5],
      top: [7, 15],
      roof: 0.34,
      mid: [0.72, 46, 92, 16, 28, 26, 74, 0.3],
      far: [0.42, 120, 260, 24, 44, 55, 150],
      names: ring ? NEON.slice(0, 6) : NEON,
      roofs: ring ? ['h0', 'h1', 'h2', 'h3', 'h4', 'h5'] : ['h0', 'h1', 'h2', 'h3', 'h4', 'h5', 'r0', 'r1', 'r2', 'r3', 'r4', 'r5'],
      ...o,
    }
    for (let s = from; s < to; s += c.step)
      for (const side of c.sides || [-1, 1]) {
        if (r.tunnel(s - 60) && r.tunnel(s + 60)) continue
        const off = side > 0 && two(r, s) ? 9.2 : 0,
          y = at(r, s).p[1]
        if (rnd() < c.near) {
          const w = rr(...c.w),
            d = rr(...c.d),
            h = y + rr(...c.h) + (rnd() < c.tall[0] ? c.tall[1] : 0),
            H = house(s, side * (rr(...c.gap) + w / 2) + off, w, d, h, rnd() < c.flats ? 1 : rnd() < c.shops ? 0 : 2, rnd())
          if (H && rnd() < c.neon) {
            const top = Math.max(y + 3.2, Math.min(H.h - 0.5, y + rr(...c.top))),
              hh = rr(...c.size),
              ww = hh / 4,
              x = -H.side * (H.W + ww * 0.62),
              z = rr(-0.8, 0.8) * H.D,
              a = H.q(x - ww / 2, z, 0),
              b = H.q(x + ww / 2, z, 0),
              uv = uvOf(c.names[Math.floor(rnd() * c.names.length)]),
              l = rr(170, 420)
            H.g.quad([a[0], top - hh, a[2]], [b[0], top - hh, b[2]], [b[0], top, b[2]], [a[0], top, a[2]], uv, [10, r.from + s, l, 0])
          }
          if (H && H.h > y + 3 && rnd() < c.roof) {
            const n = pick(c.roofs),
              big = n === 'h4' || n === 'h5' || n[0] === 'r',
              bw = rr(6, 9.5) * (n[0] === 'r' ? 1.5 : 1),
              bh = big ? bw / 2 : bw / 4,
              a = H.q(-bw / 2, -H.D * 0.9, 0),
              b = H.q(bw / 2, -H.D * 0.9, 0),
              y0 = H.h + 0.8
            H.g.quad([a[0], y0, a[2]], [b[0], y0, b[2]], [b[0], y0 + bh, b[2]], [a[0], y0 + bh, a[2]], uvOf(n), [
              10,
              r.from + s,
              n === 'h4' || n === 'h5' ? 95 : 300,
              0,
            ])
          }
        }
        const [pm, m0, m1, mw0, mw1, mh0, mh1, mf] = c.mid,
          [pf, f0, f1, fw0, fw1, fh0, fh1] = c.far
        if (rnd() < pm)
          house(
            s + 6,
            side * rr(m0, m1) + (side > 0 && two(r, s) ? 9.2 : 0),
            rr(mw0, mw1),
            rr(mw0, mw1),
            rr(mh0, mh1),
            rnd() < mf ? 1 : 0,
            rnd(),
          )
        if (rnd() < pf)
          house(s + 3, side * rr(f0, f1) + (side > 0 && two(r, s) ? 9.2 : 0), rr(fw0, fw1), rr(fw0, fw1), rr(fh0, fh1), 0, rnd())
      }
  }
  const [, bay, towers, link] = net.roads
  town(loop, 0, loop.L, 4711)
  town(bay, 90, 1090, 90210, { neon: 0.4, roof: 0.2 })
  town(bay, 5080, bay.L, 1993, { flats: 0.6, neon: 0.45 })
  // the tall part of town: a canyon, and most of the light in it is for sale
  town(towers, 60, towers.L, 88, {
    near: 0.93,
    w: [11, 21],
    d: [12, 17],
    h: [5, 34],
    tall: [0.4, 42],
    gap: [7, 12],
    flats: 0.14,
    shops: 0.95,
    neon: 0.86,
    size: [6, 13],
    top: [8, 27],
    roof: 0.55,
    mid: [0.88, 40, 78, 20, 32, 60, 150, 0.12],
    far: [0.6, 110, 250, 26, 46, 100, 235],
  })
  // out by the water: sheds, and nobody about
  town(bay, 2980, 4270, 271, {
    near: 0.5,
    w: [18, 34],
    d: [15, 17],
    h: [-5, 3],
    tall: [0.1, 6],
    gap: [12, 30],
    flats: 0,
    shops: 0.1,
    neon: 0.04,
    roof: 0.06,
    mid: [0.1, 60, 90, 20, 30, 12, 26, 0],
    far: [0, 1, 2, 1, 1, 1, 1],
  })
  town(link, 90, 1000, 828, {
    near: 0.45,
    w: [18, 34],
    d: [15, 17],
    h: [-6, 2],
    tall: [0.1, 6],
    gap: [12, 30],
    flats: 0,
    shops: 0.1,
    neon: 0.03,
    roof: 0.05,
    mid: [0.1, 60, 90, 20, 30, 12, 26, 0],
    far: [0, 1, 2, 1, 1, 1, 1],
  })
  town(link, 3380, link.L, 56, {
    flats: 0.75,
    neon: 0.35,
    h: [-4, 14],
    mid: [0.7, 46, 92, 14, 40, 22, 58, 0.8],
    far: [0.45, 120, 260, 24, 44, 50, 140],
  })

  // ---------------------------------------------------------------- roads that cross overhead
  // They come out of one house and go into another, 75 metres away on both sides or as near to that as there is one that is high enough. Where
  // there is none, one is built. Otherwise they would end in the air, some of them right above the next road.
  const ends = []
  for (const r of net.roads)
    for (const s of dress(r).over || []) {
      const w = 5,
        f = at(r, s),
        // on the map: x to the right of the road below, e along it
        spot = (x, e) => {
          const p = pos(r, s, x, 0, f)
          return [p[0] + f.t[0] * e, p[2] + f.t[2] * e]
        },
        high = blocks.filter(([C, top]) => top > f.p[1] + 9.3 && Math.hypot(C[0][0] - f.p[0], C[0][1] - f.p[2]) < 190),
        // where it could end, the best place first: from 75 metres inwards, and then from there outwards
        places = [...Array(90).keys()].map((k) => 75 - k / 2).concat([...Array(90).keys()].map((k) => 75.5 + k / 2)),
        end = (side) => {
          const hidden = places.find((x) => [-w, 0, w].every((e) => high.some(([C]) => inside(C, spot(x * side, e), 0.5))))
          if (hidden) return hidden * side
          const free = places.find((x) => {
              const [a, b] = spot((x + 5) * side, 0)
              return !onRoad(a, b, 12, () => true) && !taken(a, b, 12)
            }),
            C = [
              [-4, -8.5],
              [14, -8.5],
              [14, 8.5],
              [-4, 8.5],
            ].map(([x, e]) => spot((free + x) * side, e))
          blocks.push(raise(geo(r, s), C, f.p[1] + 23, r.from + s, (s % 97) / 97, 0, [0.8, 0.82, 0.85]))
          return free * side
        },
        [a, b] = [end(-1), end(1)]
      box(r, s, a, b, 6.6, 8.1, w * 2, 2, { uv: [0, 0, 8, 90] })
      box(r, s - w, a, b, 8.1, 9.1, 0.25, 2, { uv: [0, 0, 1, 90] })
      box(r, s, -9.4, -7.6, -14, 6.6, 2.2, 2, { uv: [0, 0, 8, 6] })
      box(r, s, 16.2, 18, -14, 6.6, 2.2, 2, { uv: [0, 0, 8, 6] })
      for (const x of [a, b])
        ends.push(
          [-w, 0, w].map((e) => {
            const [p, q] = spot(x, e)
            return [p, f.p[1] + 9.1, q]
          }),
        )
    }

  // ---------------------------------------------------------------- for the graphics card
  const n = lamps.length,
    lampData = new Float32Array(n * 3 * 4)
  lamps.forEach((l, i) => {
    lampData.set([...l.p, l.always ? -l.I : l.I], i * 4) // less than nothing: it never goes off
    lampData.set([...l.h, l.S], (n + i) * 4)
    lampData.set([...l.col, l.deep], (2 * n + i) * 4)
  })
  const lampTex = new THREE.DataTexture(lampData, n, 3, THREE.RGBAFormat, THREE.FloatType)
  lampTex.needsUpdate = true
  // which lamp comes first, for every ten metres of road
  const nc = Math.ceil((net.total + BACK) / 10),
    cells = new Float32Array(nc * 4)
  for (let c = 0, i = 0; c < nc; c++) {
    while (i < n && lamps[i].S < c * 10 - BACK) i++
    cells[c * 4] = i
  }
  // and for whatever mirrors the lamps of a tunnel: 1 if they are white there and 2 if orange, and where the first pair hangs
  for (const r of net.roads)
    r.tunnels.forEach(([a, b], i) => {
      for (let c = Math.floor((r.from + a + BACK) / 10); c <= (r.from + b + BACK) / 10; c++)
        cells.set([i + 1, (r.from + a + 4) % 9], c * 4 + 1)
    })
  // and how far it is to the edge of the next roof: more than nothing in the open, less under it (rain, and wet roads)
  for (let c = 0; c < nc; c++) cells[c * 4 + 3] = Math.min(200, Math.max(-200, net.roof(c * 10 - BACK)))
  const cellTex = new THREE.DataTexture(cells, nc, 1, THREE.RGBAFormat, THREE.FloatType)
  cellTex.needsUpdate = true
  // (each of them knows where it belongs: from how far away one can see it depends on that)
  for (const [r, list] of pieces) for (const g of list) g.of = r.city ? 'street' : /hakone|shonan/.test(r.name) ? 'country' : 'town'
  for (const g of west.meshes) g.of = 'country'
  const all = [...pieces.values()]
      .flat()
      .concat(spots.meshes, fields, west.meshes, ...bottom.values())
      .filter((g) => g.i.length),
    // what one sees from much further away than anything in town: the mountains
    hills = west.far.filter(([g, , , less]) => (less || g.i).length)
  return {
    // the pieces, as they were built: heap.js makes of them what the graphics card wants
    chunks: all.map((g) => [g, g.of || 'town']),
    hills,
    panorama: west.panorama,
    blocks, // (these two for tools/clear.mjs)
    ends,
    lampTex,
    cellTex,
    nLamps: n,
    shutter: home.shutter,
    dying: lamps.indexOf(home.dying),
    verts: all.reduce((a, g) => a + g.z.length, 0),
  }
}
