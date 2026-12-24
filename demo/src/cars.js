import { Geo } from './world.js'
import { uvOf } from './atlas.js'

// Car space: x right, y up, z towards the back. Everything is measured in metres.
const loft = (g, rings, mat, o = {}) => {
  const m = rings[0].length,
    n = rings.length,
    N = rings.map((r) => r.map(() => [0, 0, 0])),
    F = []
  for (let i = 0; i + 1 < n; i++)
    for (let j = 0; j + 1 < m; j++) {
      const a = rings[i][j],
        b = rings[i][j + 1],
        c = rings[i + 1][j + 1],
        d = rings[i + 1][j]
      const e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        f = [d[0] - b[0], d[1] - b[1], d[2] - b[2]],
        k = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
      for (const [p, q] of [
        [i, j],
        [i, j + 1],
        [i + 1, j + 1],
        [i + 1, j],
      ])
        for (let t = 0; t < 3; t++) N[p][q][t] += k[t]
      F.push([i, j])
    }
  if (o.wrap)
    for (let i = 0; i < n; i++) {
      const a = N[i][0],
        b = N[i][m - 1]
      for (let t = 0; t < 3; t++) a[t] = b[t] = a[t] + b[t]
    }
  const id = rings.map((r, i) =>
    r.map((p, j) => {
      const l = Math.hypot(...N[i][j]) || 1
      return g.vert(
        p,
        N[i][j].map((v) => v / l),
        [j / (m - 1), i / (n - 1)],
        [mat, 0, o.z || 0, o.w || 0],
        o.col || [1, 1, 1],
        0,
      )
    }),
  )
  for (const [i, j] of F) g.i.push(id[i][j], id[i][j + 1], id[i + 1][j + 1], id[i][j], id[i + 1][j + 1], id[i + 1][j])
}
const box = (g, x0, x1, y0, y1, z0, z1, mat, o = {}) => {
  const d = [mat, 0, o.z || 0, o.w || 0],
    c = o.col || [1, 1, 1],
    u = o.uv || [0, 0, 1, 1]
  g.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], u, d, c)
  g.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], u, d, c)
  g.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], u, d, c)
  g.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], u, d, c)
  g.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], u, d, c)
  g.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], u, d, c)
}
const ball = (g, c, r, mat, o = {}) => {
  const n = o.n || 8,
    R = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI,
      ring = []
    for (let j = 0; j <= n * 2; j++) {
      const b = (j / (n * 2)) * Math.PI * 2
      ring.push([c[0] + r[0] * Math.sin(a) * Math.cos(b), c[1] + r[1] * Math.cos(a), c[2] + r[2] * Math.sin(a) * Math.sin(b)])
    }
    R.push(ring)
  }
  loft(g, R, mat, { ...o, wrap: true })
}
const tube = (g, a, b, ra, rb, mat, o = {}) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    l = Math.hypot(...d),
    f = d.map((v) => v / l),
    h = Math.abs(f[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  let r = [f[1] * h[2] - f[2] * h[1], f[2] * h[0] - f[0] * h[2], f[0] * h[1] - f[1] * h[0]]
  const rl = Math.hypot(...r)
  r = r.map((v) => v / rl)
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
  const R = []
  for (let i = 0; i <= 6; i++) {
    const t = i / 6,
      q = ra + (rb - ra) * t,
      ring = []
    for (let j = 0; j <= 10; j++) {
      const b2 = (j / 10) * Math.PI * 2
      ring.push([0, 1, 2].map((k) => a[k] + d[k] * t + (r[k] * Math.cos(b2) + u[k] * Math.sin(b2)) * q))
    }
    R.push(ring)
  }
  loft(g, R, mat, { ...o, wrap: true })
}
const pipe = (g, pts, r, mat) => {
  const R = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)],
      b = pts[Math.min(pts.length - 1, i + 1)],
      d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      l = Math.hypot(...d),
      f = d.map((v) => v / l),
      h = Math.abs(f[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]
    let u = [f[1] * h[2] - f[2] * h[1], f[2] * h[0] - f[0] * h[2], f[0] * h[1] - f[1] * h[0]]
    const ul = Math.hypot(...u)
    u = u.map((v) => v / ul)
    const w = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]],
      ring = []
    for (let j = 0; j <= 10; j++) {
      const q = (j / 10) * Math.PI * 2
      ring.push([0, 1, 2].map((k) => p[k] + (u[k] * Math.cos(q) + w[k] * Math.sin(q)) * r))
    }
    return ring
  })
  loft(g, R, mat, { wrap: true })
}
const wheel = (g, x, z, r = 0.31, w = 0.2) => {
  const s = Math.sign(x),
    out = x + (s * w) / 2,
    R0 = [],
    R1 = []
  for (let j = 0; j <= 16; j++) {
    const a = (j / 16) * Math.PI * 2
    R0.push([x - (s * w) / 2, r + Math.sin(a) * r, z + Math.cos(a) * r])
    R1.push([out, r + Math.sin(a) * r, z + Math.cos(a) * r])
  }
  loft(g, [R0, R1], 36, { wrap: true })
  for (let j = 0; j < 16; j++) {
    const a = (j / 16) * Math.PI * 2,
      b = ((j + 1) / 16) * Math.PI * 2,
      q = (k, t) => [out, r + Math.sin(t) * r * k, z + Math.cos(t) * r * k]
    g.quad(q(0.68, a), q(1, a), q(1, b), q(0.68, b), [0, 0, 1, 1], [36, 0, 0, 0])
    g.quad(q(0.05, a), q(0.66, a), q(0.66, b), q(0.05, b), [0, 0, 1, 1], [j % 3 ? 36 : 37, 0, 0, 0])
  }
}
const section = (w, yb, ym, ys, yt, cr, z) => {
  const h = [
    [w * 0.88, yb],
    [w * 0.975, yb + 0.09],
    [w, ym],
    [w * 0.985, ys],
    [w * 0.93, yt - 0.015],
    [w * 0.8, yt],
    [w * 0.4, yt + cr * 0.8],
    [0, yt + cr],
  ]
  return [
    ...h.map(([x, y]) => [x, y, z]),
    ...h
      .slice(0, -1)
      .reverse()
      .map(([x, y]) => [-x, y, z]),
  ]
}
const cap = (g, ring, mat) => {
  const c = ring.reduce((a, p) => [a[0] + p[0] / ring.length, a[1] + p[1] / ring.length, a[2] + p[2] / ring.length], [0, 0, 0])
  for (let i = 0; i < ring.length; i++)
    g.quad(ring[i], ring[(i + 1) % ring.length], c, c, [0, 0, 1, 1], [mat, 0, 0, 0], [1, 1, 1], 0, [0, 0, Math.sign(c[2])])
}

// a low two-door of the late 80s, my own shape: wedge nose, long doors, small tail wing
export function coupe() {
  const g = new Geo()
  const B = [
    [0.76, 0.33, 0.52, 0.76, 0.83, 0.01, 2.2],
    [0.83, 0.25, 0.54, 0.84, 0.91, 0.012, 2.12],
    [0.855, 0.2, 0.55, 0.87, 0.935, 0.016, 1.86],
    [0.865, 0.19, 0.55, 0.86, 0.925, 0.018, 1.28],
    [0.855, 0.18, 0.54, 0.84, 0.895, 0.018, 0.55],
    [0.855, 0.18, 0.53, 0.82, 0.875, 0.02, -0.55],
    [0.86, 0.18, 0.52, 0.78, 0.845, 0.03, -1.1],
    [0.86, 0.19, 0.5, 0.71, 0.775, 0.03, -1.55],
    [0.83, 0.21, 0.46, 0.61, 0.665, 0.025, -1.98],
    [0.74, 0.27, 0.43, 0.53, 0.575, 0.015, -2.16],
  ].map((a) => section(...a))
  loft(g, B, 30)
  cap(g, B[0], 30)
  cap(g, B[B.length - 1], 36)
  const H = [
    [1.6, 0.7, 0.93, 0.66, 0.945],
    [0.84, 0.775, 0.9, 0.545, 1.262],
    [0.0, 0.785, 0.885, 0.56, 1.3],
    [-0.42, 0.78, 0.88, 0.555, 1.268],
    [-1.12, 0.735, 0.855, 0.7, 0.865],
  ]
  for (let i = 0; i + 1 < H.length; i++) {
    const [z0, a0, b0, c0, d0] = H[i],
      [z1, a1, b1, c1, d1] = H[i + 1],
      top = i === 0 || i === 3 ? 31 : 30,
      side = i === 0 ? 30 : 31
    g.quad([-c0, d0, z0], [c0, d0, z0], [c1, d1, z1], [-c1, d1, z1], [0, 0, 1, 1], [top, 0, 0, 0])
    for (const s of [-1, 1]) {
      g.quad([s * a0, b0, z0], [s * a1, b1, z1], [s * c1, d1, z1], [s * c0, d0, z0], [0, 0, 1, 1], [side, 0, 0, 0])
      if (i === 1) tube(g, [s * a0 * 1.0, b0, z0], [s * c0, d0, z0], 0.03, 0.025, 30)
    }
  }
  for (const s of [-1, 1]) {
    tube(g, [s * 0.735, 0.86, -1.11], [s * 0.56, 1.27, -0.42], 0.022, 0.022, 30)
    wheel(g, s * 0.765, 1.27)
    wheel(g, s * 0.765, -1.36)
    box(g, s * 0.8, s * 0.98, 0.9, 1.02, -0.82, -0.7, 30)
  }
  // the tail: a dark panel with four lamps, plate, bumper line, wing
  g.quad([-0.7, 0.62, 2.212], [0.7, 0.62, 2.212], [0.7, 0.8, 2.206], [-0.7, 0.8, 2.206], [0, 0, 1, 1], [36, 0, 0, 0])
  const lampq = (x0, x1, m, o = {}) =>
    g.quad([x0, 0.645, 2.222], [x1, 0.645, 2.222], [x1, 0.775, 2.216], [x0, 0.775, 2.216], [0, 0, 1, 1], [m, 0, o.z || 0, 0], o.col || [1, 1, 1])
  for (const s of [-1, 1]) {
    const q = (a, b) => (s > 0 ? [a, b] : [-b, -a])
    lampq(...q(0.5, 0.68), 32)
    lampq(...q(0.27, 0.45), 32)
  }
  g.quad([-0.17, 0.43, 2.228], [0.17, 0.43, 2.228], [0.17, 0.6, 2.224], [-0.17, 0.6, 2.224], uvOf('plateA'), [35, 0, 0, 0])
  box(g, -0.72, 0.72, 0.24, 0.36, 2.06, 2.2, 36)
  tube(g, [0.46, 0.29, 2.0], [0.46, 0.29, 2.3], 0.05, 0.055, 37)
  box(g, -0.68, 0.68, 1.085, 1.115, 1.88, 2.14, 30)
  for (const s of [-1, 1]) box(g, s * 0.52 - 0.015, s * 0.52 + 0.015, 0.93, 1.09, 1.94, 2.08, 30)
  g.quad([-0.16, 0.955, 1.62], [0.16, 0.955, 1.62], [0.16, 0.985, 1.61], [-0.16, 0.985, 1.61], [0, 0, 1, 1], [33, 0, 0, 0])
  for (const s of [-1, 1]) {
    const a = s * 0.44,
      b = s * 0.7
    g.quad([a, 0.47, -2.165], [b, 0.47, -2.13], [b, 0.56, -2.1], [a, 0.56, -2.135], [0, 0, 1, 1], [34, 0, 0, 0], [1, 0.94, 0.8], 0, [0, 0, -1])
  }
  return g.build()
}

export function sedan() {
  const g = new Geo()
  const B = [
    [0.78, 0.33, 0.55, 0.82, 0.92, 0.01, 2.3],
    [0.84, 0.24, 0.56, 0.88, 0.98, 0.012, 2.2],
    [0.85, 0.2, 0.57, 0.9, 0.985, 0.015, 1.6],
    [0.855, 0.19, 0.56, 0.88, 0.95, 0.015, 0.9],
    [0.855, 0.19, 0.56, 0.87, 0.93, 0.015, -0.8],
    [0.855, 0.2, 0.55, 0.84, 0.91, 0.03, -1.25],
    [0.84, 0.22, 0.52, 0.76, 0.85, 0.03, -2.05],
    [0.78, 0.28, 0.5, 0.7, 0.77, 0.015, -2.25],
  ].map((a) => section(...a))
  loft(g, B, 30)
  cap(g, B[0], 30)
  cap(g, B[B.length - 1], 36)
  const H = [
    [1.5, 0.72, 0.965, 0.66, 0.985],
    [1.02, 0.785, 0.95, 0.585, 1.38],
    [0.1, 0.79, 0.93, 0.6, 1.42],
    [-0.45, 0.785, 0.925, 0.59, 1.39],
    [-1.2, 0.745, 0.91, 0.7, 0.92],
  ]
  for (let i = 0; i + 1 < H.length; i++) {
    const [z0, a0, b0, c0, d0] = H[i],
      [z1, a1, b1, c1, d1] = H[i + 1]
    g.quad([-c0, d0, z0], [c0, d0, z0], [c1, d1, z1], [-c1, d1, z1], [0, 0, 1, 1], [i === 0 || i === 3 ? 31 : 30, 0, 0, 0])
    for (const s of [-1, 1])
      g.quad([s * a0, b0, z0], [s * a1, b1, z1], [s * c1, d1, z1], [s * c0, d0, z0], [0, 0, 1, 1], [i === 0 ? 30 : 31, 0, 0, 0])
  }
  for (const s of [-1, 1]) {
    wheel(g, s * 0.755, 1.38, 0.3)
    wheel(g, s * 0.755, -1.42, 0.3)
    const q = (a, b) => (s > 0 ? [a, b] : [-b, -a]),
      [a, b] = q(0.42, 0.74)
    g.quad([a, 0.7, 2.315], [b, 0.7, 2.315], [b, 0.86, 2.31], [a, 0.86, 2.31], [0, 0, 1, 1], [32, 0, 0, 0])
    g.quad(
      [s * 0.42, 0.6, -2.27],
      [s * 0.74, 0.6, -2.24],
      [s * 0.74, 0.72, -2.22],
      [s * 0.42, 0.72, -2.25],
      [0, 0, 1, 1],
      [34, 0, 0, 0],
      [1, 0.94, 0.8],
      0,
      [0, 0, -1],
    )
  }
  g.quad([-0.17, 0.66, 2.318], [0.17, 0.66, 2.318], [0.17, 0.83, 2.314], [-0.17, 0.83, 2.314], uvOf('plateB'), [35, 0, 0, 0])
  box(g, -0.8, 0.8, 0.36, 0.52, 2.18, 2.36, 36)
  box(g, -0.17, 0.17, 1.42, 1.53, 0.02, 0.16, 40, { z: 0 })
  return g.build()
}

export function truck() {
  const g = new Geo(),
    W = 1.08
  box(g, -W, W, 0.95, 3.15, -1.2, 3.6, 39)
  box(g, -W * 0.96, W * 0.96, 0.62, 2.35, -3.1, -1.35, 30)
  g.quad([-0.95, 1.45, -3.12], [0.95, 1.45, -3.12], [0.93, 2.2, -3.02], [-0.93, 2.2, -3.02], [0, 0, 1, 1], [31, 0, 0, 0])
  box(g, -0.45, 0.45, 0.55, 0.95, -3.0, 3.5, 36)
  box(g, -W, W, 0.5, 0.66, 3.5, 3.66, 36)
  for (const s of [-1, 1]) {
    wheel(g, s * 0.92, 2.3, 0.42, 0.26)
    wheel(g, s * 0.92, -2.3, 0.42, 0.26)
    const q = (a, b) => (s > 0 ? [a, b] : [-b, -a]),
      [a, b] = q(0.66, 1.02)
    g.quad([a, 0.7, 3.67], [b, 0.7, 3.67], [b, 0.86, 3.67], [a, 0.86, 3.67], [0, 0, 1, 1], [32, 0, 0, 0])
    g.quad(
      [s * 0.55, 0.75, -3.12],
      [s * 0.95, 0.75, -3.12],
      [s * 0.95, 0.95, -3.12],
      [s * 0.55, 0.95, -3.12],
      [0, 0, 1, 1],
      [34, 0, 0, 0],
      [1, 0.94, 0.8],
      0,
      [0, 0, -1],
    )
    for (let k = 0; k < 4; k++) box(g, s * W - 0.02, s * W + 0.03, 1.02, 1.08, -0.9 + k * 1.4, -0.82 + k * 1.4, 38, { z: 260, col: [1, 0.5, 0.08] })
    box(g, s * 0.95 - 0.05, s * 0.95 + 0.05, 3.08, 3.14, 3.6, 3.64, 38, { z: 420, col: [1, 0.08, 0.04] })
  }
  g.quad([-0.33, 0.98, 3.62], [0.33, 0.98, 3.62], [0.33, 1.3, 3.62], [-0.33, 1.3, 3.62], uvOf('load'), [35, 0, 0, 0])
  g.quad([-0.17, 0.7, 3.67], [0.17, 0.7, 3.67], [0.17, 0.87, 3.67], [-0.17, 0.87, 3.67], uvOf('plateB'), [35, 0, 0, 0])
  g.quad([-0.02, 0.96, 3.61], [0.02, 0.96, 3.61], [0.02, 3.1, 3.61], [-0.02, 3.1, 3.61], [0, 0, 1, 1], [36, 0, 0, 0])
  return g.build()
}

// what the camera sees of the car it rides in: a right-hand-drive cabin
export const HUB = [0.37, 0.835, -0.3],
  TILT = 0.42
export function cabin() {
  const g = new Geo(),
    prof = [
      [-1.04, 0.885],
      [-0.9, 0.925],
      [-0.74, 0.94],
      [-0.6, 0.938],
      [-0.515, 0.918],
      [-0.478, 0.872],
      [-0.47, 0.78],
      [-0.5, 0.62],
      [-0.52, 0.4],
    ],
    R = []
  for (const [z, y] of prof) {
    const ring = []
    for (let i = 0; i <= 28; i++) {
      const x = -0.76 + (1.52 * i) / 28,
        k = x / 0.76
      ring.push([
        x,
        y -
          0.018 * k * k -
          (y > 0.8 ? 0.012 * Math.exp(-((x + 0.36) ** 2) * 18) : 0) -
          (z > -0.72 && y > 0.8 ? 0.055 * Math.exp(-(((x - 0.37) / 0.19) ** 4)) : 0),
        z + (z > -0.95 ? 0.05 * (1 - k * k) : -0.12 * k * k * -1),
      ])
    }
    R.push(ring)
  }
  loft(g, R, 50)
  // instrument hood and what glows under it
  const xc = HUB[0],
    arch = (z, rx, ry, y0) => {
      const r = []
      for (let i = 0; i <= 18; i++) {
        const a = Math.PI * (i / 18),
          c = Math.cos(a),
          s = Math.sin(a),
          p = 0.72
        r.push([xc + rx * Math.sign(c) * Math.abs(c) ** p, y0 + ry * s ** p, z])
      }
      return r
    }
  loft(
    g,
    [
      arch(-0.8, 0.17, 0.035, 0.915),
      arch(-0.7, 0.205, 0.105, 0.912),
      arch(-0.56, 0.22, 0.142, 0.905),
      arch(-0.455, 0.222, 0.146, 0.9),
      arch(-0.44, 0.214, 0.138, 0.9),
    ],
    58,
  )
  loft(g, [arch(-0.44, 0.214, 0.138, 0.9), arch(-0.6, 0.2, 0.122, 0.89)], 51)
  pipe(g, arch(-0.446, 0.221, 0.146, 0.9), 0.0085, 55)
  pipe(
    g,
    Array.from({ length: 30 }, (_, i) => {
      const x = -0.74 + (0.88 * i) / 29,
        k = x / 0.76
      return [x, 0.924 - 0.018 * k * k - 0.012 * Math.exp(-((x + 0.36) ** 2) * 18), -0.518 + 0.05 * (1 - k * k)]
    }),
    0.009,
    55,
  )
  const T = 0.21,
    gauge = (x, y, z, r, n, gi, lum) => {
      const cs = Math.cos(T),
        sn = Math.sin(T),
        P = (a, b) => [x + a * r, y + b * r * cs, z - b * r * sn],
        i = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ],
        [u0, v0, u1, v1] = uvOf(n, 0)
      const id = i.map(([a, b]) => g.vert(P(a, b), [0, sn, cs], [a < 0 ? u0 : u1, b < 0 ? v1 : v0], [52, 0, gi, lum], [a, b, 0], 0))
      g.i.push(id[0], id[1], id[2], id[0], id[2], id[3])
    }
  g.quad([xc - 0.175, 0.84, -0.54], [xc + 0.175, 0.84, -0.54], [xc + 0.17, 1.03, -0.58], [xc - 0.17, 1.03, -0.58], [0, 0, 1, 1], [51, 0, 0, 0])
  gauge(xc - 0.078, 0.944, -0.545, 0.07, 'tacho', 1, 7.5)
  gauge(xc + 0.078, 0.944, -0.545, 0.07, 'speed', 0, 7.5)
  // three extra gauges, as every tuned car had
  for (let i = 0; i < 3; i++) {
    const x = -0.055 + i * 0.078,
      y = 0.982,
      z = -0.665
    tube(g, [x, y + 0.004, z - 0.045], [x, y, z + 0.012], 0.03, 0.0345, 50)
    gauge(x, y, z + 0.01, 0.031, 'g' + (2 + i), 2 + i, 11)
    pipe(
      g,
      Array.from({ length: 25 }, (_, k) => {
        const q = (k / 24) * Math.PI * 2
        return [x + Math.cos(q) * 0.0335, y + Math.sin(q) * 0.0335 * Math.cos(T), z + 0.013 - Math.sin(q) * 0.0335 * Math.sin(T)]
      }),
      0.0022,
      55,
    )
  }
  // centre console: radio and clock
  g.quad([-0.11, 0.7, -0.452], [0.11, 0.7, -0.452], [0.11, 0.76, -0.44], [-0.11, 0.76, -0.44], uvOf('radio'), [57, 0, 2.6, 0])
  g.quad([-0.045, 0.8, -0.42], [0.045, 0.8, -0.42], [0.045, 0.835, -0.424], [-0.045, 0.835, -0.424], uvOf('clock'), [57, 0, 3.0, 0])
  for (const x of [-0.17, 0.16]) {
    box(g, x - 0.055, x + 0.055, 0.8, 0.86, -0.46, -0.425, 51)
  }
  // pillars, roof, doors, seats
  for (const s of [-1, 1]) {
    tube(g, [s * 0.755, 0.86, -1.03], [s * 0.6, 1.275, -0.36], 0.034, 0.036, 51)
    tube(g, [s * 0.6, 1.275, -0.36], [s * 0.6, 1.29, 0.7], 0.035, 0.035, 51)
    g.quad([s * 0.77, 0.3, -1.0], [s * 0.77, 0.3, 0.8], [s * 0.755, 0.89, 0.8], [s * 0.755, 0.89, -1.0], [0, 0, 1, 1], [51, 0, 0, 0])
    tube(g, [s * 0.755, 0.9, -1.0], [s * 0.755, 0.9, 0.8], 0.03, 0.03, 50)
    tube(g, [s * 0.75, 0.9, 0.35], [s * 0.61, 1.28, 0.38], 0.05, 0.05, 51)
  }
  g.quad([-0.61, 1.275, -0.36], [0.61, 1.275, -0.36], [0.61, 1.3, 0.9], [-0.61, 1.3, 0.9], [0, 0, 1, 1], [51, 0, 0, 0])
  tube(g, [-0.6, 1.272, -0.365], [0.6, 1.272, -0.365], 0.022, 0.022, 51)
  // the driver: a jacket, a head of hair, never a face
  ball(g, [xc + 0.02, 0.72, 0.17], [0.235, 0.27, 0.15], 54, { col: [0.02, 0.021, 0.028] })
  ball(g, [xc, 1.085, 0.135], [0.082, 0.112, 0.1], 54, { col: [0.012, 0.01, 0.009] })
  tube(g, [xc - 0.2, 0.86, 0.15], [xc - 0.225, 0.7, -0.06], 0.062, 0.05, 54, { col: [0.02, 0.021, 0.028] })
  tube(g, [xc + 0.22, 0.86, 0.15], [xc + 0.235, 0.7, -0.06], 0.062, 0.05, 54, { col: [0.02, 0.021, 0.028] })
  return g.build()
}

// the wheel and the hands on it, built round the hub so they can turn
export function steering() {
  const g = new Geo(),
    r = 0.178,
    R = []
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2,
      ring = []
    for (let j = 0; j <= 8; j++) {
      const b = (j / 8) * Math.PI * 2,
        q = r + 0.0145 * Math.cos(b)
      ring.push([Math.cos(a) * q, Math.sin(a) * q, 0.0145 * Math.sin(b)])
    }
    R.push(ring)
  }
  loft(g, R, 53, { wrap: true })
  for (const a of [0.12, Math.PI - 0.12, -Math.PI / 2]) tube(g, [0, 0, -0.03], [Math.cos(a) * r, Math.sin(a) * r, 0], 0.017, 0.012, 37)
  tube(g, [0, 0, -0.08], [0, 0, 0.012], 0.05, 0.046, 53)
  const skin = [0.3, 0.2, 0.145],
    sleeve = [0.02, 0.021, 0.028]
  for (const s of [-1, 1]) {
    const a = Math.PI / 2 - s * 1.12,
      x = Math.cos(a) * r,
      y = Math.sin(a) * r
    ball(g, [x, y, 0.012], [0.03, 0.046, 0.034], 54, { col: skin })
    for (let k = 0; k < 4; k++)
      tube(g, [x + s * 0.012, y + 0.03 - k * 0.019, 0.018], [x - s * 0.022, y + 0.032 - k * 0.019, -0.014], 0.0105, 0.0095, 54, { col: skin })
    tube(g, [x + s * 0.02, y - 0.02, 0.03], [x + s * 0.075, y - 0.155, 0.235], 0.03, 0.043, 54, { col: sleeve })
  }
  return g.build()
}
