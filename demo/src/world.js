import * as THREE from 'three/webgpu'
import { uvOf } from './atlas.js'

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
  vert(p, n, u, d, c, z) {
    this.p.push(...p)
    this.n.push(...n)
    this.u.push(...u)
    this.d.push(...d)
    this.c.push(...c)
    this.z.push(z)
    return this.z.length - 1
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

const MERC = [0.8, 1.0, 0.88],
  SOD = [1.0, 0.63, 0.27],
  TUBE = [0.93, 1.0, 0.9]
export function makeWorld(path) {
  let seed = 4711
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    rr = (a, b) => a + (b - a) * rnd(),
    pick = (a) => a[Math.floor(rnd() * a.length)]
  const { L, at, pos, inTunnel, tunnels } = path,
    CH = L / 40,
    chunks = Array.from({ length: 40 }, () => new Geo()),
    geo = (s) => chunks[Math.floor((((s % L) + L) % L) / CH) % 40],
    lamps = []
  const sodium = (s) => s > 2120 && s < 4520
  const has = (list, s) => list.some(([a, b]) => s >= a && s < b)
  const barrierL = [
      [180, 560],
      [2560, 3060],
      [4900, 5420],
    ],
    barrierR = [
      [420, 760],
      [2880, 3420],
      [5200, 5700],
    ]

  // ribbons that follow the road
  const strip = (s0, s1, x0, y0, x1, y1, mat, o = {}) => {
    const st = o.step || 4,
      n = Math.max(1, Math.round((s1 - s0) / st)),
      g = o.g
    const dx = x1 - x0,
      dy = y1 - y0,
      l = Math.hypot(dx, dy) || 1
    let prev = null
    for (let i = 0; i <= n; i++) {
      const s = s0 + (s1 - s0) * (i / n),
        f = at(s),
        nn = [0, 1, 2].map((k) => (f.r[k] * -dy + f.u[k] * dx) / l),
        a = pos(s, x0, y0, f),
        b = pos(s, x1, y1, f),
        u0 = o.u0 ?? 0,
        u1 = o.u1 ?? l,
        dat = [mat, s, o.z || 0, o.w || 0]
      const ia = g.vert(a, nn, [u0, s], dat, o.col || [1, 1, 1], o.zone || 0),
        ib = g.vert(b, nn, [u1, s], dat, o.col || [1, 1, 1], o.zone || 0)
      if (prev) g.i.push(prev[0], prev[1], ib, prev[0], ib, ia)
      prev = [ia, ib]
    }
  }
  // a box standing on the road's own axes
  const box = (s, x0, x1, y0, y1, len, mat, o = {}) => {
    const g = geo(s),
      f = at(s),
      q = (x, y, z) => {
        const p = pos(s, x, y, f)
        return [p[0] + f.t[0] * z, p[1] + f.t[1] * z, p[2] + f.t[2] * z]
      },
      h = len / 2,
      dat = [mat, s, o.z || 0, o.w || 0],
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
  const board = (s, x0, x1, y0, y1, mat, uv, o = {}) => {
    const f = at(s)
    geo(s).quad(
      pos(s, x0, y0, f),
      pos(s, x1, y0, f),
      pos(s, x1, y1, f),
      pos(s, x0, y1, f),
      uv,
      [mat, s, o.z || 0, o.w || 0],
      o.col || [1, 1, 1],
      o.zone || 0,
    )
  }

  for (let k = 0; k < 40; k++) {
    const g = chunks[k],
      a = k * CH,
      b = a + CH
    const cuts = [a, ...tunnels.flat().filter((t) => t > a && t < b), b].sort((x, y) => x - y)
    for (let q = 0; q + 1 < cuts.length; q++) {
      const s0 = cuts[q],
        s1 = cuts[q + 1],
        tn = inTunnel((s0 + s1) / 2),
        z = tn ? 1 : 0
      strip(s0, s1, -4.25, 0, 4.25, 0, 0, { g, u0: -4.25, u1: 4.25, zone: z })
      if (tn) {
        strip(s0, s1, -4.2, 0, -4.35, 0.42, 2, { g, zone: 1 })
        strip(s0, s1, -4.35, 0.42, -4.75, 0.45, 2, { g, zone: 1 })
        strip(s0, s1, -4.75, 0.45, -4.62, 5.0, 4, { g, u0: 0.45, zone: 1 })
        strip(s0, s1, 4.62, 5.0, 4.75, 0.45, 4, { g, u0: 5.0, u1: 0.45, zone: 1 })
        strip(s0, s1, 4.75, 0.45, 4.2, 0, 2, { g, zone: 1 })
        strip(s0, s1, -4.62, 5.0, 4.62, 5.0, 5, { g, zone: 1 })
        continue
      }
      strip(s0, s1, -4.2, 0, -4.42, 0.32, 2, { g, u0: 0 })
      strip(s0, s1, -4.42, 0.32, -4.52, 0.98, 2, { g, u0: 0.32, u1: 0.98 })
      strip(s0, s1, -4.52, 0.98, -4.86, 0.98, 2, { g, u0: 1, u1: 1.3 })
      strip(s0, s1, 4.45, 0.92, 4.2, 0, 2, { g, u0: 0.92, u1: 0 })
      strip(s0, s1, 4.45, 0.92, 4.75, 0.92, 2, { g, u0: 1, u1: 1.3 })
      strip(s0, s1, 4.75, 0.92, 5.0, 0, 2, { g, u0: 0.92, u1: 0 })
      strip(s0, s1, 4.95, 0, 13.45, 0, 0, { g, u0: -4.25, u1: 4.25, z: 1 })
      strip(s0, s1, 13.4, 0, 13.7, 0.98, 2, { g })
      strip(s0, s1, 13.7, 0.98, 14.05, 0.98, 2, { g, u0: 1, u1: 1.3 })
      strip(s0, s1, -4.68, 1.3, -4.68, 1.36, 7, { g })
      strip(s0, s1, 13.88, 1.3, 13.88, 1.36, 7, { g })
    }
  }
  // sound barriers, and the walls of the ramps down into the tunnels
  for (let s = 0; s < L - 1; s += 16) {
    const e = Math.min(L, s + 16),
      g = geo(s)
    if (inTunnel(s) || inTunnel(e)) continue
    if (has(barrierL, s)) {
      strip(s, e, -4.64, 0.98, -4.64, 3.3, 3, { g })
      strip(s, e, -4.64, 3.3, -4.15, 4.0, 3, { g, u0: 2.3 })
    }
    if (has(barrierR, s)) {
      strip(s, e, 13.9, 0.98, 13.9, 3.3, 3, { g })
      strip(s, e, 13.9, 3.3, 13.4, 4.0, 3, { g, u0: 2.3 })
    }
    const d = Math.max(0, -Math.min(at(s).p[1], at(e).p[1]) + 1.4)
    if (d > 1.5) {
      strip(s, e, -4.7, 0.98, -4.8, d, 2, { g, u0: 0.98, u1: d })
      strip(s, e, 13.9, 0.98, 14.0, d, 2, { g, u0: 0.98, u1: d })
    }
  }

  // lamps: poles in the open, rows of tubes in the tunnels
  const lamp = (s, x, y, I, half, along, col, lum) => {
    const f = at(s),
      p = pos(s, x, y, f),
      h = along ? f.t : f.r
    lamps.push({ s, p, I, h: h.map((v) => v * half), col, deep: along ? 1 : 0 })
    if (along) box(s, x - 0.13, x + 0.13, y - 0.05, y + 0.07, half * 2, 6, { z: lum, col, zone: 1 })
    else box(s, x - half, x + half, y - 0.1, y + 0.08, 0.3, 6, { z: lum, col })
  }
  for (let s = 9; s < L; s += 36) {
    if (inTunnel(s)) continue
    const c = sodium(s) ? SOD : MERC
    lamp(s, -3.05, 8.7, 2500, 0.36, false, c, 15000)
    box(s, -4.8, -4.68, 0.98, 8.75, 0.12, 7)
    box(s, -4.75, -3.3, 8.7, 8.78, 0.08, 7)
  }
  for (let s = 27; s < L; s += 36) {
    if (inTunnel(s)) continue
    const c = sodium(s) ? SOD : MERC
    lamp(s, 12.2, 8.7, 2500, 0.36, false, c, 15000)
    box(s, 13.82, 13.94, 0.98, 8.75, 0.12, 7)
    box(s, 12.4, 13.9, 8.7, 8.78, 0.08, 7)
  }
  for (const [a, b] of tunnels) {
    const c = a > 3000 ? SOD : TUBE
    for (let s = a + 4; s < b - 2; s += 9) {
      lamp(s, -3.75, 4.62, 520, 0.66, true, c, 5200)
      lamp(s + 0.01, 3.75, 4.62, 520, 0.66, true, c, 5200)
    }
  }
  lamps.sort((x, y) => x.s - y.s)

  // reflectors on the walls, orange on the median
  for (let s = 5; s < L; s += 10) {
    const z = inTunnel(s) ? 1 : 0
    board(s, -4.42, -4.29, 0.7, 0.84, 11, [0, 0, 1, 1], { z: 34, col: [1, 1, 0.92], zone: z })
    board(s, 4.27, 4.4, 0.7, 0.84, 11, [0, 0, 1, 1], { z: 34, col: [1, 0.52, 0.12], zone: z })
  }
  // signs over the road
  const gantry = (s, list) => {
    box(s, -5.0, -4.78, 0.9, 7.2, 0.22, 7)
    box(s, 4.5, 4.72, 0.9, 7.2, 0.22, 7)
    box(s, -5.0, 4.72, 6.9, 7.08, 0.2, 7)
    for (const [n, x, w, h] of list) board(s - 0.2, x - w / 2, x + w / 2, 5.15, 5.15 + h, 9, uvOf(n), { z: 60, w: 1.2 })
  }
  gantry(330, [
    ['signA', -1.9, 3.5, 1.75],
    ['signB', 1.9, 3.5, 1.75],
  ])
  gantry(860, [
    ['exit', -2.4, 1.9, 1.9],
    ['signA', 1.3, 3.5, 1.75],
  ])
  gantry(2660, [['signB', 0, 3.7, 1.85]])
  gantry(3300, [
    ['signA', -1.9, 3.5, 1.75],
    ['signB', 1.9, 3.5, 1.75],
  ])
  gantry(4880, [['exit', -2.4, 1.9, 1.9]])
  gantry(5560, [['signA', 0, 3.7, 1.85]])
  for (const [s, n] of [
    [600, 'led'],
    [2480, 'led2'],
    [3560, 'led'],
    [5200, 'led2'],
    [5900, 'led'],
  ]) {
    box(s, -1.95, 1.95, 5.25, 6.85, 0.3, 7)
    board(s - 0.18, -1.8, 1.8, 5.4, 6.7, 10, uvOf(n), { z: 260 })
    box(s, -5.0, -4.8, 0.9, 6.9, 0.2, 7)
    box(s, -5.0, -1.9, 6.4, 6.55, 0.14, 7)
  }
  for (const s of [1500, 1820, 4240]) {
    board(s, -1.5, 1.5, 4.25, 4.85, 10, uvOf('led'), { z: 200, zone: 1 })
  }
  // tunnel mouths
  for (const [a, b] of tunnels)
    for (const s of [a, b]) {
      board(s, -9, 16, 5.0, 10.4, 2, [0, 0, 5, 25], {})
      board(s, 4.62, 16, 0, 5.0, 2, [0, 0, 5, 12], {})
      board(s, -9, -4.62, 0, 5, 2, [0, 0, 5, 5], {})
    }
  // roads that cross overhead
  for (const s of [742, 2960, 5080, 3480]) {
    const w = 5
    box(s, -70, 80, 6.6, 8.1, w * 2, 2, { uv: [0, 0, 8, 90] })
    box(s - w, -70, 80, 8.1, 9.1, 0.25, 2, { uv: [0, 0, 1, 90] })
    box(s, -9.4, -7.6, -14, 6.6, 2.2, 2, { uv: [0, 0, 8, 6] })
    box(s, 16.2, 18, -14, 6.6, 2.2, 2, { uv: [0, 0, 8, 6] })
  }

  // the city
  const near = (x, z, r) => {
    for (let i = 0; i < path.n; i += 4) {
      const f = at(i * 2),
        cx = f.p[0] + f.r[0] * 4.6,
        cz = f.p[2] + f.r[2] * 4.6,
        d = Math.hypot(cx - x, cz - z)
      if (d < r + 13) return true
    }
    return false
  }
  const house = (s, x, w, d, h, st, sd) => {
    const f = at(s),
      yaw = rr(-0.1, 0.1),
      cs = Math.cos(yaw),
      sn = Math.sin(yaw),
      t = [f.t[0], 0, f.t[2]],
      tl = Math.hypot(t[0], t[2])
    t[0] /= tl
    t[2] /= tl
    const r = [-t[2], 0, t[0]],
      T = [t[0] * cs + r[0] * sn, 0, t[2] * cs + r[2] * sn],
      Rr = [-T[2], 0, T[0]]
    const cx = f.p[0] + f.r[0] * x,
      cz = f.p[2] + f.r[2] * x
    if (near(cx, cz, Math.hypot(w, d) / 2)) return null
    const g = geo(s),
      q = (a, b, y) => [cx + Rr[0] * a + T[0] * b, y, cz + Rr[2] * a + T[2] * b],
      y0 = -4,
      col = pick([
        [1, 0.95, 0.88],
        [0.8, 0.82, 0.85],
        [0.7, 0.62, 0.55],
        [0.95, 0.95, 0.95],
        [0.55, 0.57, 0.6],
      ]),
      W = w / 2,
      D = d / 2,
      face = (a, b, n, len) => {
        g.quad([a[0], y0, a[2]], [b[0], y0, b[2]], [b[0], h, b[2]], [a[0], h, a[2]], [0, h - y0, len, 0], [8, s, sd + n, st], col)
      }
    face(q(-W, -D, 0), q(W, -D, 0), 0, w)
    face(q(W, -D, 0), q(W, D, 0), 13, d)
    face(q(W, D, 0), q(-W, D, 0), 29, w)
    face(q(-W, D, 0), q(-W, -D, 0), 41, d)
    g.quad(q(-W, -D, h), q(W, -D, h), q(W, D, h), q(-W, D, h), [0, 0, 1, 1], [8, s, sd, 2], col)
    if (h > 58)
      for (const [a, b] of [
        [-W, -D],
        [W, D],
      ]) {
        const p = q(a, b, h + 1),
          e = 0.55,
          dt = [12, s, 5200, rnd()]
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
  for (let s = 0; s < L; s += 17)
    for (const side of [-1, 1]) {
      if (inTunnel(s - 60) && inTunnel(s + 60)) continue
      const off = side > 0 ? 9.2 : 0,
        y = at(s).p[1]
      if (rnd() < 0.86) {
        const w = rr(9, 17),
          d = rr(10, 17),
          h = y + rr(1.5, 17) + (rnd() < 0.2 ? 14 : 0),
          H = house(s, side * (rr(9, 16) + w / 2) + (side > 0 ? 9.2 : 0), w, d, h, rnd() < 0.42 ? 1 : rnd() < 0.86 ? 0 : 2, rnd())
        if (H && rnd() < 0.62) {
          const f = at(s),
            top = Math.max(y + 3.2, Math.min(H.h - 0.5, y + rr(7, 15))),
            hh = rr(4.5, 8.5),
            ww = hh / 4,
            x = -H.side * (H.W + ww * 0.62),
            z = rr(-0.8, 0.8) * H.D,
            a = H.q(x - ww / 2, z, 0),
            b = H.q(x + ww / 2, z, 0),
            uv = uvOf('v' + Math.floor(rnd() * 6)),
            l = rr(170, 420)
          H.g.quad([a[0], top - hh, a[2]], [b[0], top - hh, b[2]], [b[0], top, b[2]], [a[0], top, a[2]], uv, [10, s, l, 0])
        }
        if (H && H.h > y + 3 && rnd() < 0.34) {
          const n = pick(['h0', 'h1', 'h2', 'h3', 'h4', 'h5']),
            big = n === 'h4' || n === 'h5',
            bw = rr(6, 9.5),
            bh = big ? bw / 2 : bw / 4,
            a = H.q(-bw / 2, -H.D * 0.9, 0),
            b = H.q(bw / 2, -H.D * 0.9, 0),
            y0 = H.h + 0.8
          H.g.quad([a[0], y0, a[2]], [b[0], y0, b[2]], [b[0], y0 + bh, b[2]], [a[0], y0 + bh, a[2]], uvOf(n), [10, s, big ? 95 : 300, 0])
        }
      }
      if (rnd() < 0.72) house(s + 6, side * rr(46, 92) + off, rr(16, 28), rr(16, 28), rr(26, 74), rnd() < 0.3 ? 1 : 0, rnd())
      if (rnd() < 0.42) house(s + 3, side * rr(120, 260) + off, rr(24, 44), rr(24, 44), rr(55, 150), 0, rnd())
    }

  const lampData = new Float32Array(lamps.length * 3 * 4)
  lamps.forEach((l, i) => {
    lampData.set([...l.p, l.I], i * 4)
    lampData.set([...l.h, l.s], (lamps.length + i) * 4)
    lampData.set([...l.col, l.deep], (2 * lamps.length + i) * 4)
  })
  const lampTex = new THREE.DataTexture(lampData, lamps.length, 3, THREE.RGBAFormat, THREE.FloatType)
  lampTex.needsUpdate = true
  const nc = Math.floor(L / 10),
    cells = new Float32Array(nc * 4)
  for (let c = 0; c < nc; c++) {
    let i = lamps.findIndex((l) => l.s >= c * 10)
    cells[c * 4] = i < 0 ? 0 : i
  }
  const cellTex = new THREE.DataTexture(cells, nc, 1, THREE.RGBAFormat, THREE.FloatType)
  cellTex.needsUpdate = true
  return { chunks: chunks.map((g) => g.build()), lampTex, cellTex, nLamps: lamps.length, verts: chunks.reduce((a, g) => a + g.z.length, 0) }
}
