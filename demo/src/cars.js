import { Geo } from './world.js'
import { uvOf } from './atlas.js'
import {
  M,
  lerp,
  range,
  curve,
  loft,
  quad,
  box,
  block,
  ball,
  tube,
  pipe,
  turned,
  touch,
  line,
  patch,
  sweep,
  borrow,
  settle,
} from './shapes.js'

// The cars from outside. Every shape is my own: the kind of car that was about in Tokyo around 1990, none of them a real model.
// `fine` false gives the version for further away: the same outline with a tenth of the points.

// ---------------------------------------------------------------- a body
// Seen from above, a body is a rounded outline. t runs along the right half of it: 0 is the middle of the tail, 1 to 2 the
// rear corner, 2 to 3 the side, 3 to 4 the front corner, 5 the middle of the nose. Below zero is the same on the left.
const outline = (o) => (t) => {
  const a = Math.abs(t),
    [cx, cz] = o.tailCorner,
    [fx, fz] = o.noseCorner,
    mid = (o.tail + o.nose) / 2,
    q = ((a % 1) * Math.PI) / 2
  let x, z
  if (a <= 1) [x, z] = [a * (o.w - cx), o.tail]
  else if (a < 2) [x, z] = [o.w - cx + cx * Math.sin(q), o.tail - cz + cz * Math.cos(q)]
  else if (a <= 3) [x, z] = [o.w, lerp(o.tail - cz, o.nose + fz, a - 2)]
  else if (a < 4) [x, z] = [o.w - fx + fx * Math.cos(q), o.nose + fz - fz * Math.sin(q)]
  else [x, z] = [(5 - a) * (o.w - fx), o.nose]
  // nothing on a car is quite straight: the ends bow out in the middle and the sides draw in towards them
  const back = Math.max(0, (z - mid) / (o.tail - mid)),
    front = Math.max(0, (z - mid) / (o.nose - mid)),
    k = (x / o.w) ** 2
  z += o.bow[1] * k * front ** 4 - o.bow[0] * k * back ** 4
  x *= 1 - (o.taper?.[0] || 0) * back ** 3 - (o.taper?.[1] || 0) * front ** 3
  return [t < 0 ? -x : x, z]
}
export const outward = (f, t) => {
  const e = 0.01,
    a = f(Math.max(-5, t - e)),
    b = f(Math.min(5, t + e)),
    l = Math.hypot(b[0] - a[0], b[1] - a[1])
  return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
}
// `side`, `back` and `front` say how far the skin stands out from the outline at each height, 0 being the sill and 1 the shoulder.
// `edge` is how high the shoulder runs, `foot` how high the glass begins, `head` where the roof does.
export const body = (g, o, fine) => {
  const plan = outline(o),
    foot = outline(o.foot),
    head = outline(o.head),
    { hub, arch } = o,
    skin = (t, y) => {
      const [x, z] = plan(t),
        [nx, nz] = outward(plan, t),
        q = (y - o.sill) / (o.edge(z) - o.sill)
      let out = nx * nx * o.side(q) + nz * nz * (nz > 0 ? o.back(q) : o.front(q))
      for (const a of o.axles) out += o.flare * nx * nx * Math.exp(-(((Math.hypot(z - a, Math.max(0, y - hub)) - arch) / 0.09) ** 2))
      return [x + nx * out, y, z + nz * out]
    },
    // the lower edge: over the wheels it follows the arch, and the ends of a car clear the road by more than its middle does
    foothold = (z) => {
      const k = Math.max(0, (z - o.axles[0] - arch) / (o.tail - o.axles[0] - arch), (o.axles[1] - arch - z) / (o.axles[1] - arch - o.nose))
      return o.sill + o.clear * Math.min(1, k)
    },
    low = (z) => {
      for (const a of o.axles) if (Math.abs(z - a) < arch) return Math.max(o.sill, hub + Math.sqrt(arch * arch - (z - a) ** 2))
      return foothold(z)
    }
  // where to put points: closer together round the arches and the corners
  const zs = o.tail - o.tailCorner[1],
    ze = o.nose + o.noseCorner[1],
    cuts = [2, 3, ...range(fine ? 26 : 6, (k) => 2 + k)]
  for (const a of o.axles) {
    for (const k of range(fine ? 16 : 6, (k) => k)) cuts.push(2 + (zs - (a + arch * 0.999 * Math.cos(k * Math.PI))) / (zs - ze))
    for (const s of [-1, 1]) cuts.push(2 + (zs - (a + s * arch * 1.004)) / (zs - ze))
  }
  const half = [
    ...range(fine ? 9 : 2, (k) => k),
    ...range(fine ? 7 : 2, (k) => 1 + k).slice(1, -1),
    ...cuts.sort((a, b) => a - b).filter((v, i, l) => !i || v - l[i - 1] > 1e-5),
    ...range(fine ? 9 : 3, (k) => 3 + k).slice(1),
    ...range(fine ? 6 : 2, (k) => 4 + k).slice(1),
  ]
  const T = [
      ...half
        .slice(1)
        .reverse()
        .map((t) => -t),
      ...half,
    ],
    // where the glass begins, all round on both sides, to look up which place of it is the closest
    sill = [1, -1].map((s) => Array.from({ length: 501 }, (_, k) => foot((k / 100) * s))),
    near = T.map((t) => {
      const [x, z] = skin(t, o.edge(plan(t)[1])).filter((_, i) => i !== 1)
      let best = 0,
        d = 1e9
      for (let k = 0; k <= 500; k++) {
        const p = sill[t < 0 ? 1 : 0][k],
          e = Math.hypot(p[0] - x, p[1] - z)
        if (e < d) {
          d = e
          best = k / 100
        }
      }
      return t < 0 ? -best : best
    }),
    rows = (fine ? o.rows : o.rows.filter((_, i, l) => i % 3 === 0 || i === l.length - 1)).map((f) =>
      T.map((t) => {
        const z = plan(t)[1]
        return skin(t, Math.max(low(z), lerp(foothold(z), o.edge(z), f))) // rows keep their height, and stop at the edge of an arch
      }),
    ),
    top = range(fine ? 9 : 3, (w) =>
      T.map((t, j) => {
        const a = rows.at(-1)[j],
          [bx, bz] = foot(near[j]),
          nz = outward(plan, t)[1],
          rise = nz * nz * (nz > 0 ? o.rise[0] : o.rise[1])
        return [lerp(a[0], bx, w), lerp(a[1], o.footY(bz), w) + rise * 4 * w * (1 - w), lerp(a[2], bz, w)]
      }),
    ).slice(1)
  // the arches stretch the mesh, so the sides take their normals from the shape itself
  const normal = (i, j) => {
    if (i > rows.length - 3) return null
    const t = T[j],
      y = rows[i][j][1],
      e = 0.004,
      a = skin(Math.max(-5, t - e), y),
      b = skin(Math.min(5, t + e), y),
      c = skin(t, y - e),
      d = skin(t, y + e),
      u = [b[0] - a[0], 0, b[2] - a[2]],
      v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]],
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      l = Math.hypot(...n)
    return n.map((k) => k / l)
  }
  loft(g, [...rows, ...top], M.PAINT, { wrap: true, normal })
  // what you see past the edge of an arch, and up inside it
  for (const a of o.axles)
    for (const s of [-1, 1]) {
      const at = T.filter((t) => t * s > 0 && Math.abs(plan(t)[1] - a) <= arch).map((t) => skin(t, low(plan(t)[1]))),
        R = [at.map(([x, y, z]) => [x - s * 0.028, y, z]), at],
        n = fine ? 16 : 6
      loft(g, s > 0 ? R : R.map((r) => r.slice()), M.BLACK)
      const W = range(n, (k) => {
        const q = (k * 1.16 - 0.08) * Math.PI
        return [hub + Math.sin(q) * (arch + 0.012), a + Math.cos(q) * (arch + 0.012)]
      })
      loft(
        g,
        [0.45, o.w - 0.035].map((x) => W.map(([y, z]) => [s * x, y, z])),
        M.WELL,
      )
      loft(g, [W.map(([y, z]) => [s * 0.45, y, z]), W.map(() => [s * 0.45, hub, a])], M.WELL)
    }
  // the floor, and the shelf under the windows: with the lights out you never see deeper into a car than its window sills
  loft(
    g,
    [0, 0.05, 1].map((w) =>
      T.map((t) => skin(t, o.sill)).map(([x, y, z]) => [
        x * (1 - w),
        y + 0.004,
        lerp(z, Math.max(o.nose + 0.6, Math.min(o.tail - 0.6, z)), w),
      ]),
    ),
    M.WELL,
  )

  // the glass and what holds it: v goes from the sill of the windows to the roof
  const wall = (t0, v) => {
      const t = t0 > 5 ? t0 - 10 : t0,
        a = foot(t),
        b = head(t),
        n = outward(foot, t),
        out = lerp(o.bulge[0], o.bulge[1], n[1] * n[1]) * 4 * v * (1 - v)
      return [lerp(a[0], b[0], v) + n[0] * out, lerp(o.footY(a[1]), o.headY(b[1]), v), lerp(a[1], b[1], v) + n[1] * out]
    },
    sheet = (a, b, c, d, mat, nt, nv, q = {}) =>
      loft(
        g,
        range(nv, (v) => range(nt, (t) => wall(lerp(a, b, t), lerp(c, d, v)))),
        mat,
        q,
      ),
    pane = (a, b, q = {}) => {
      const n = fine ? q.n || 6 : 2,
        e = q.trim || 0.012,
        v0 = 0.045,
        v1 = 0.955,
        o = { only: q.only }
      sheet(a + e, b - e, v0, v1, M.GLASS, n, fine ? 6 : 2, { ...o, z: q.clear ?? 0.53, w: q.kind || 0 })
      if (!fine) return sheet(a, b, 0, v0, M.BLACK, n, 1, o)
      sheet(a, a + e, 0, 1, M.BLACK, 1, 5, o)
      sheet(b - e, b, 0, 1, M.BLACK, 1, 5, o)
      sheet(a + e, b - e, 0, v0, M.BLACK, n, 1, o)
      sheet(a + e, b - e, v1, 1, M.BLACK, n, 1, o)
    }
  for (const w of o.windows) {
    // the screens reach over the middle: past 5 the outline goes on down the left side
    if (w.t[0] < 0 || w.t[1] > 5) pane(...w.t, w)
    else for (const s of [1, -1]) pane(...(s > 0 ? w.t : [-w.t[1], -w.t[0]]), w)
  }
  for (const [a, b, m = M.PAINT, only] of o.pillars)
    for (const s of [1, -1]) sheet(...(s > 0 ? [a, b] : [-b, -a]), 0, 1, m, fine ? 5 : 2, fine ? 5 : 2, { only })
  const rim = [...range(fine ? 60 : 16, (k) => -5 + 10 * k)],
    roofAt = (w) =>
      rim.map((t) => {
        const [x, y, z] = wall(t, 1),
          c = Math.min(o.head.tail - 0.3, Math.max(o.head.nose + 0.3, z)),
          u = 1 - w
        return [x * u, y + o.crown * (1 - u ** 2.6), lerp(z, c, w)]
      })
  loft(
    g,
    range(fine ? 7 : 2, (w) => roofAt(w)),
    M.PAINT,
    { wrap: true },
  )
  if (fine)
    loft(
      g,
      range(3, (w) =>
        rim.map((t) => wall(t, 0.02)).map(([x, y, z]) => [x * (1 - w), y - 0.012, lerp(z, Math.min(1.1, Math.max(-0.7, z)), w)]),
      ),
      M.CLOTH,
      { wrap: true, col: [0.012, 0.012, 0.013] },
    )
  return { plan, skin, wall, on: touch(g) }
}

// ---------------------------------------------------------------- wheels
export const wheel = (g, x, z, r, w, kind, fine) => {
  const s = Math.sign(x),
    c = [x, r, z],
    at = { s, z, w: r },
    k = r / 0.315,
    tyre = [
      [0.68, -w],
      [0.86, -w - 0.008],
      [0.965, -w + 0.006],
      [1, -w + 0.032],
      [1, -0.034],
      [0.965, -0.008],
      [0.9, 0.004],
      [0.8, 0.002],
      [0.7, -0.012],
    ].map(([a, b]) => [a * r, b])
  if (!fine) {
    turned(g, [tyre[0], tyre[3], tyre[4], tyre[6], tyre[8]], c, M.TYRE, { ...at, n: 14 })
    turned(
      g,
      [
        [0.69 * r, -0.02],
        [0.001, -0.03],
      ],
      c,
      M.RIM,
      { ...at, n: 14 },
    )
    return
  }
  turned(g, tyre, c, M.TYRE, { ...at, n: 40 })
  const R = 0.69 * r
  if (kind === 'steel') {
    // a pressed cover with a ring of slots, as every taxi wore
    const f = (a) => -0.012 - 0.03 * (1 - ((a - 0.45) / 0.55) ** 2)
    turned(
      g,
      [1, 0.97, 0.9, 0.78, 0.6, 0.42, 0.3, 0.22, 0.12, 0.001].map((a) => [R * a, a > 0.95 ? -0.006 : f(a) + (a < 0.25 ? 0.018 : 0)]),
      c,
      M.RIM,
      at,
    )
    for (let i = 0; i < 12; i++) {
      const q = (i / 12) * Math.PI * 2,
        p = (a, b) => [x + s * (f(a / R) + 0.0015), r + Math.sin(q + b / a) * a, z + Math.cos(q + b / a) * a]
      quad(g, p(R * 0.66, -0.011), p(R * 0.66, 0.011), p(R * 0.86, 0.015), p(R * 0.86, -0.015), M.DISC, {
        z,
        w: r,
        col: [0, 0, 0],
        face: [s, 0, 0],
      })
    }
    return
  }
  // the dish: lip, barrel, and the dark behind it
  turned(
    g,
    [
      [1.02, -0.012],
      [1, -0.002],
      [0.965, -0.004],
      [0.94, -0.02],
      [0.925, -0.06],
      [0.915, -0.13],
    ].map(([a, b]) => [R * a, b]),
    c,
    M.RIM,
    { ...at, n: 40 },
  )
  turned(
    g,
    [
      [R * 0.93, -0.13],
      [0.001, -0.13],
    ],
    c,
    M.WELL,
    { s, n: 24 },
  )
  turned(
    g,
    [
      [R * 0.7, -0.088],
      [R * 0.69, -0.08],
      [R * 0.34, -0.08],
      [R * 0.33, -0.086],
    ],
    c,
    M.DISC,
    { ...at, n: 32, col: [1, 1, 1] },
  )
  block(g, [x - s * 0.078, r + 0.03 * k, z - Math.sign(z) * R * 0.58], [0.024, 0.062 * k, 0.03 * k], 0.012, M.BLACK)
  const holes = kind === 'truck' ? 6 : 5
  if (kind === 'truck') {
    turned(
      g,
      [
        [R * 0.96, -0.05],
        [R * 0.8, -0.028],
        [R * 0.6, -0.026],
        [R * 0.5, -0.04],
        [R * 0.36, -0.04],
        [R * 0.34, 0.03],
        [R * 0.2, 0.045],
        [0.001, 0.045],
      ],
      c,
      M.RIM,
      at,
    )
    for (let i = 0; i < 6; i++) {
      const q = (i / 6) * Math.PI * 2,
        m = [x - s * 0.024, r + Math.sin(q) * R * 0.7, z + Math.cos(q) * R * 0.7]
      loft(
        g,
        [range(10, (t) => [m[0], m[1] + Math.sin(-s * t * 6.2832) * 0.034, m[2] + Math.cos(-s * t * 6.2832) * 0.034]), range(10, () => m)],
        M.DISC,
        { z, w: r, col: [0, 0, 0] },
      )
    }
  } else {
    // five spokes, each split in two, hollowed towards the hub
    for (let i = 0; i < holes; i++)
      for (const e of [-1, 1]) {
        const q0 = (i / holes) * Math.PI * 2,
          rows = range(5, (t) => {
            const a = lerp(0.17, 0.97, t) * R,
              q = q0 + e * lerp(0.13, 0.17, t),
              h = lerp(0.085, 0.052, t) * R,
              face = lerp(-0.034, -0.012, t ** 0.7),
              p = (b, d) => [x + s * d, r + Math.sin(q) * a + Math.cos(q) * b, z + Math.cos(q) * a - Math.sin(q) * b]
            return [p(-h, face - 0.03), p(-h * 0.8, face - 0.002), p(0, face), p(h * 0.8, face - 0.002), p(h, face - 0.03)]
          })
        loft(g, rows, M.RIM, { z, w: r })
      }
    turned(
      g,
      [
        [R * 0.3, -0.055],
        [R * 0.29, -0.034],
        [R * 0.24, -0.03],
        [R * 0.13, -0.034],
        [R * 0.12, -0.022],
        [R * 0.09, -0.017],
        [0.001, -0.017],
      ],
      c,
      M.RIM,
      { ...at, n: 20 },
    )
  }
  for (let i = 0; i < holes; i++) {
    const q = ((i + 0.5) / holes) * Math.PI * 2,
      a = R * (kind === 'truck' ? 0.43 : 0.2),
      p = [x - s * 0.034, r + Math.sin(q) * a, z + Math.cos(q) * a]
    tube(g, p, [p[0] + s * 0.014, p[1], p[2]], 0.0085 * k, 0.008 * k, M.DISC, { n: 6, z, w: r, col: [0.3, 0.3, 0.3] })
  }
}

// ---------------------------------------------------------------- what you see through the glass: seats, heads, a steering wheel
export const inside = (g, o) => {
  const dark = { col: [0.014, 0.014, 0.016] },
    seat = (x, z, y, c) => {
      block(g, [x, y - 0.2, z + 0.1], [0.235, 0.24, 0.05], 0.045, M.CLOTH, { lean: 0.05, col: c })
      block(g, [x, y + 0.115, z + 0.165], [0.13, 0.07, 0.042], 0.036, M.CLOTH, { lean: 0.012, col: o.cover || c })
      for (const e of [-0.05, 0.05]) tube(g, [x + e, y + 0.01, z + 0.15], [x + e, y + 0.07, z + 0.16], 0.006, 0.006, M.CLOTH, dark)
    },
    head = (x, z, y, q = {}) => {
      if (o.helmet) ball(g, [x, y - 0.005, z], [0.118, 0.128, 0.14], M.CLOTH, { col: o.helmet, n: 9, ...q })
      else ball(g, [x, y, z], [0.079, 0.108, 0.096], M.CLOTH, { col: [0.013, 0.011, 0.01], n: 7, ...q })
      block(g, [x, y - 0.17, z + 0.03], [0.21, 0.075, 0.1], 0.07, M.CLOTH, { col: [0.03, 0.032, 0.042], ...q })
    }
  for (const x of [-o.seat, o.seat]) seat(x, o.row, o.y, [0.02, 0.02, 0.023])
  head(o.seat, o.row, o.y + 0.13)
  if (o.passenger) head(-o.seat, o.row, o.y + 0.13, { only: o.passenger })
  block(g, [0, o.y - 0.16, o.rear], [0.58, 0.14, 0.05], 0.04, M.CLOTH, { lean: 0.05, col: o.cover || [0.018, 0.018, 0.02] })
  block(g, [0, o.dash[0], o.dash[1]], [0.62, 0.028, 0.11], 0.024, M.CLOTH, dark)
  pipe(
    g,
    range(16, (k) => {
      const q = Math.PI * (k * 1.2 - 0.1)
      return [o.seat + Math.cos(q) * 0.178, o.dash[0] - 0.045 + Math.sin(q) * 0.178 * 0.9, o.dash[1] + 0.2 + Math.sin(q) * 0.07]
    }),
    0.013,
    M.CLOTH,
    dark,
  )
  block(g, [0, o.mirror[0], o.mirror[1]], [0.105, 0.03, 0.012], 0.011, M.CLOTH, dark)
}
// a wing in one piece: up from the deck, over, and down again. y is the deck, h how high it stands, w half its width.
const wing = (g, z, y, h, w, chord, col, only = 0) => {
  const sec = [
      [-0.5, 0],
      [-0.42, 0.055],
      [-0.2, 0.09],
      [0.1, 0.085],
      [0.5, 0.03],
      [0.5, 0.012],
      [0.1, 0.002],
      [-0.3, -0.03],
      [-0.5, 0],
    ],
    // q runs from one foot to the other; the corners are rounded, and the feet are deeper than the blade
    path = (q) => {
      const a = q * Math.PI,
        c = Math.cos(a),
        s = Math.sin(a)
      return [-Math.sign(c) * Math.abs(c) ** 0.42 * w, y + s ** 0.42 * h]
    }
  loft(
    g,
    range(38, (q) => {
      const [x, yy] = path(q),
        a = path(Math.max(0, q - 0.01)),
        b = path(Math.min(1, q + 0.01)),
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l],
        up = Math.max(0, n[1]),
        c = chord * lerp(1.18, 1, up)
      return sec.map(([p, r]) => [
        x + n[0] * r * c,
        yy + n[1] * r * c + p * 0.14 * c * up,
        z + p * c - 0.05 * (1 - (x / w) ** 2) - 0.02 * (1 - up),
      ])
    }),
    M.PAINT,
    { wrap: true, col, only },
  )
}
const mirrors = (g, x, y, z, h = [0.092, 0.058, 0.05], col) => {
  for (const s of [-1, 1]) {
    block(g, [s * x, y, z], h, Math.min(...h) * 0.72, M.PAINT, { col })
    quad(
      g,
      [s * x - h[0] * 0.82, y - h[1] * 0.78, z + h[2] + 0.002],
      [s * x + h[0] * 0.82, y - h[1] * 0.78, z + h[2] + 0.002],
      [s * x + h[0] * 0.82, y + h[1] * 0.78, z + h[2] + 0.002],
      [s * x - h[0] * 0.82, y + h[1] * 0.78, z + h[2] + 0.002],
      M.CHROME,
      { w: 1, face: [-s * 0.45, 0.07, 0.89] }, // turned to the people inside
    )
    block(g, [s * (x - h[0] - 0.02), y - 0.035, z - 0.005], [0.05, 0.016, 0.026], 0.012, M.BLACK)
  }
}
// both sides at once: f(side of the skin, 1 or -1)
export const both = (on, f) => {
  for (const s of [1, -1]) f(on.side(s), s)
}

// ---------------------------------------------------------------- the racers: a low two-door of the late 80s
// Wedge nose, long doors, wide arches, a dark panel with four lamps, a small wing. The same body for you and for the friend.
const RACER = {
  w: 0.868,
  tail: 2.2,
  nose: -2.2,
  tailCorner: [0.17, 0.15],
  noseCorner: [0.4, 0.36],
  bow: [0.06, 0.13],
  taper: [0.035, 0.05],
  sill: 0.175,
  clear: 0.02,
  hub: 0.315,
  arch: 0.352,
  axles: [1.27, -1.35],
  flare: 0.02,
  rows: [0, 0.035, 0.08, 0.15, 0.25, 0.36, 0.46, 0.52, 0.545, 0.565, 0.585, 0.605, 0.71, 0.82, 0.842, 0.862, 0.9, 0.935, 0.962, 0.985, 1],
  edge: curve([
    [-2.25, 0.545],
    [-2.05, 0.605],
    [-1.6, 0.735],
    [-1.1, 0.845],
    [-0.5, 0.875],
    [0.4, 0.892],
    [1.2, 0.918],
    [2.2, 0.925],
  ]),
  side: curve([
    [0, -0.085],
    [0.035, -0.05],
    [0.08, -0.026],
    [0.16, -0.012],
    [0.36, -0.002],
    [0.55, 0],
    [0.68, -0.003],
    [0.735, -0.013],
    [0.86, -0.034],
    [0.935, -0.053],
    [0.97, -0.072],
    [1, -0.108],
  ]),
  back: curve([
    [0, -0.15],
    [0.035, -0.07],
    [0.08, -0.03],
    [0.16, -0.008],
    [0.36, 0],
    [0.5, 0.002],
    [0.545, -0.008],
    [0.565, -0.022],
    [0.585, -0.042],
    [0.605, -0.056],
    [0.82, -0.07],
    [0.842, -0.056],
    [0.862, -0.04],
    [0.92, -0.036],
    [0.962, -0.044],
    [1, -0.085],
  ]),
  front: curve([
    [0, -0.16],
    [0.12, -0.06],
    [0.3, -0.012],
    [0.5, 0],
    [0.62, -0.012],
    [0.8, -0.05],
    [0.93, -0.11],
    [1, -0.18],
  ]),
  rise: [0.012, 0.05],
  foot: { w: 0.748, tail: 1.6, nose: -1.16, tailCorner: [0.16, 0.14], noseCorner: [0.24, 0.2], bow: [0.05, 0.12] },
  footY: curve([
    [-1.2, 0.872],
    [-0.8, 0.885],
    [0.4, 0.9],
    [1.6, 0.945],
  ]),
  head: { w: 0.575, tail: 0.84, nose: -0.42, tailCorner: [0.13, 0.1], noseCorner: [0.17, 0.12], bow: [0.045, 0.09] },
  headY: curve([
    [-0.45, 1.232],
    [0.1, 1.252],
    [0.85, 1.222],
  ]),
  crown: 0.046,
  bulge: [0.012, 0.03],
  windows: [
    { t: [-1.3, 1.3], n: 14, kind: 1, clear: 0.53 },
    { t: [2.1, 2.3], n: 3, clear: 0.53 },
    { t: [2.355, 2.985], n: 9 },
    { t: [3.42, 6.58], n: 14, trim: 0.02, clear: 0.53 },
  ],
  pillars: [
    [1.3, 2.1],
    [2.3, 2.355, M.BLACK],
    [2.985, 3.42],
  ],
}
let bare = null // the skin of a racer is wanted twice, and it is the slowest part to make
const racer = () => (bare ||= ((g) => ({ g, on: body(g, RACER, true).on }))(new Geo()))
export function coupe(fine) {
  const g = fine ? racer().g.copy() : new Geo(),
    on = fine ? racer().on : body(g, RACER, false).on
  for (const s of [-1, 1]) {
    wheel(g, s * 0.852, 1.27, 0.315, 0.235, 'alloy', fine)
    wheel(g, s * 0.838, -1.35, 0.315, 0.215, 'alloy', fine)
  }
  if (!fine) {
    const plain = { nu: 2, nv: 1, lift: 0.012 }
    patch(g, on.back, 0, 0.707, 0.74, 0.078, { nu: 6, nv: 1, lift: 0.006, mat: M.BLACK })
    for (const s of [-1, 1]) {
      for (const x of [0.612, 0.352]) patch(g, on.back, s * x, 0.707, 0.117, 0.062, { ...plain, mat: M.LENS, w: 1.89 })
      patch(g, on.nose, s * 0.55, 0.475, 0.15, 0.034, { ...plain, turn: -1, mat: M.HEAD, face: [0, 0, -1], col: [1, 0.94, 0.8] })
    }
    patch(g, on.back, 0, 0.462, 0.165, 0.0825, { ...plain, mat: M.PLATE, uv: uvOf('plateA'), w: 0.462 })
    box(g, -0.7, 0.7, 1.02, 1.045, 1.92, 2.09, M.PAINT)
    for (const s of [-1, 1]) box(g, s * 0.7, s * 0.72, 0.9, 1.045, 1.9, 2.1, M.PAINT)
    return settle(g, { cell: 0.09, reach: 0.6 }).build()
  }

  // the gaps between the panels
  both(on, (f, s) => {
    line(g, f, [
      [-0.86, 0.86],
      [-0.8, 0.62],
      [-0.775, 0.4],
      [-0.74, 0.285],
      [-0.66, 0.25],
      [0.55, 0.25],
      [0.65, 0.285],
      [0.7, 0.4],
      [0.7, 0.66],
      [0.64, 0.885],
    ])
    line(g, f, [
      [2.06, 0.592],
      [1.6, 0.592],
      [1.56, 0.56],
    ])
    line(g, f, [
      [-1.72, 0.44],
      [-2.02, 0.455],
    ])
    patch(g, f, 0.5, 0.775, 0.085, 0.017, { turn: -s, round: 0.5, lift: 0.001, mat: M.WELL })
    patch(g, f, 0.5, 0.779, 0.07, 0.0085, { turn: -s, round: 0.4, lift: 0.006, rim: 0.006, nv: 2, mat: M.BLACK })
    patch(g, f, -1.8, 0.565, 0.05, 0.014, { turn: -s, round: 0.4, lift: 0.004, rim: 0.004, mat: M.LENS, z: 1, w: 3.5 })
    line(
      g,
      f,
      [
        [0.86, 0.222],
        [-0.94, 0.222],
      ],
      { width: 0.075, mat: M.BLACK, lift: 0.004, high: 0.006, step: 0.12 },
    )
  })
  line(
    g,
    on.side(1),
    [
      [1.3, 0.735],
      [1.44, 0.735],
      [1.44, 0.86],
      [1.3, 0.86],
      [1.3, 0.735],
    ],
    { step: 0.05 },
  )
  for (const s of [-1, 1]) {
    line(
      g,
      on.top,
      [
        [s * 0.665, 1.7],
        [s * 0.68, 1.9],
        [s * 0.68, 2.1],
      ],
      { step: 0.05 },
    )
    line(
      g,
      on.top,
      [
        [s * 0.71, -1.05],
        [s * 0.7, -1.5],
        [s * 0.62, -1.95],
      ],
      { step: 0.05 },
    )
  }
  line(
    g,
    on.top,
    range(12, (k) => [lerp(-0.665, 0.665, k), 1.7 - 0.02 * (2 * k - 1) ** 2]),
  )
  line(
    g,
    on.top,
    range(12, (k) => [lerp(-0.62, 0.62, k), -1.95 - 0.09 * (1 - (2 * k - 1) ** 2)]),
  )
  line(g, on.back, [
    [-0.68, 0.905],
    [-0.68, 0.806],
    [0.68, 0.806],
    [0.68, 0.905],
  ])
  line(
    g,
    on.back,
    [
      [-0.84, 0.594],
      [0.84, 0.594],
    ],
    { width: 0.007 },
  )

  // the tail: a dark panel, four lamps, a plate in its hollow, a deep bumper with a black apron and one big pipe
  patch(g, on.back, 0, 0.707, 0.755, 0.078, { nu: 24, round: 0.06, lift: 0.002, mat: M.BLACK, w: 1 })
  for (const s of [-1, 1]) {
    patch(g, on.back, s * 0.612, 0.707, 0.117, 0.062, { nu: 10, nv: 6, round: 0.28, lift: 0.014, rim: 0.013, mat: M.LENS, w: 1.89 })
    patch(g, on.back, s * 0.352, 0.707, 0.117, 0.062, { nu: 10, nv: 6, round: 0.28, lift: 0.014, rim: 0.013, mat: M.LENS, w: 1.89 })
    patch(g, on.back, s * 0.67, 0.395, 0.055, 0.019, { round: 0.3, lift: 0.004, rim: 0.004, mat: M.LENS, z: 3, w: 2.9 })
    patch(g, on.back, s * 0.075, 0.572, 0.024, 0.008, { nu: 2, nv: 1, lift: 0.012, rim: 0.012 })
    patch(g, on.back, s * 0.52, 0.868, 0.05, 0.009, { nu: 4, nv: 1, lift: 0.003, rim: 0.003, mat: M.CHROME })
  }
  patch(g, on.back, 0, 0.462, 0.2, 0.102, { round: 0.12, lift: 0.002, mat: M.WELL })
  patch(g, on.back, 0, 0.462, 0.165, 0.0825, { round: 0.05, lift: 0.01, rim: 0.008, mat: M.PLATE, uv: uvOf('plateA'), w: 0.462 })
  patch(g, on.back, 0, 0.707, 0.013, 0.013, { round: 1, lift: 0.006, rim: 0.005, mat: M.CHROME, nu: 5, nv: 5 })
  patch(g, on.back, 0, 0.252, 0.6, 0.05, { nu: 18, round: 0.12, lift: 0.003, mat: M.BLACK })
  turned(
    g,
    [
      [0.05, -0.3],
      [0.053, 0],
      [0.0545, 0.012],
      [0.05, 0.016],
      [0.046, 0.01],
      [0.044, -0.2],
    ],
    [0.47, 0.243, 2.2],
    M.CHROME,
    { along: 'z', n: 24 },
  )
  turned(
    g,
    [
      [0.045, -0.12],
      [0.001, -0.12],
    ],
    [0.47, 0.243, 2.2],
    M.WELL,
    { along: 'z', n: 16 },
  )
  // the one it came with, and two that somebody in town puts on instead of it (parts.js): a bigger one of the same kind, and one that looks as if
  // it had been taken off a racing car, on two stands
  wing(g, 2.0, 0.905, 0.135, 0.72, 0.185, undefined, -1)
  wing(g, 2.03, 0.905, 0.215, 0.745, 0.235, undefined, 5)
  {
    const o = { only: 6, e: fine ? 2 : 1, col: [0.03, 0.03, 0.034] }
    block(g, [0, 1.225, 2.11], [0.8, 0.011, 0.15], 0.008, M.PAINT, { ...o, lean: 0.012 })
    block(g, [0, 1.249, 2.255], [0.8, 0.013, 0.004], 0.003, M.PAINT, o)
    for (const s of [-1, 1]) {
      block(g, [s * 0.805, 1.205, 2.105], [0.006, 0.075, 0.175], 0.005, M.PAINT, o)
      block(g, [s * 0.4, 1.06, 2.06], [0.007, 0.165, 0.055], 0.006, M.BLACK, o)
    }
  }
  block(g, [0, 0.965, 1.5], [0.17, 0.017, 0.02], 0.008, M.STOP)

  // the nose
  for (const s of [-1, 1]) {
    patch(g, on.nose, s * 0.55, 0.475, 0.15, 0.034, {
      turn: -1,
      nu: 8,
      round: 0.15,
      lift: 0.004,
      rim: 0.004,
      mat: M.HEAD,
      face: [0, 0, -1],
      col: [1, 0.94, 0.8],
    })
    patch(g, on.nose, s * 0.52, 0.325, 0.1, 0.024, { turn: -1, round: 0.3, lift: 0.004, rim: 0.004, mat: M.LENS, z: 1, w: 4 })
  }
  patch(g, on.nose, 0, 0.475, 0.36, 0.03, { turn: -1, nu: 12, lift: 0.002, mat: M.BLACK, w: 1 })
  patch(g, on.nose, 0, 0.27, 0.4, 0.05, { turn: -1, nu: 12, round: 0.2, lift: 0.002, mat: M.WELL })
  patch(g, on.nose, 0, 0.375, 0.165, 0.0825 * 0.8, { turn: -1, lift: 0.012, rim: 0.012, mat: M.PLATE, uv: uvOf('plateA') })
  patch(g, on.top, 0, -1.215, 0.6, 0.04, { turn: -1, nu: 14, lift: 0.002, mat: M.BLACK })
  for (const x of [-0.12, 0.42]) tube(g, [x, 0.875, -1.2], [x - 0.42, 0.9, -1.1], 0.008, 0.005, M.BLACK, { n: 6 })

  mirrors(g, 0.93, 0.945, -0.74)
  inside(g, {
    seat: 0.36,
    row: 0.16,
    y: 0.955,
    rear: 1.02,
    dash: [0.905, -0.68],
    mirror: [1.175, -0.36],
    passenger: 1,
    helmet: [0.3, 0.3, 0.29],
  })
  return settle(g).build()
}

// ---------------------------------------------------------------- the saloons: upright, square, and most of what is on the road
// variant 1 is a taxi: a lantern on the roof, mirrors out on the wings, a stripe, somebody in the back. 2 is anybody's car.
export function sedan(fine) {
  const g = new Geo(),
    o = {
      w: 0.85,
      tail: 2.32,
      nose: -2.3,
      tailCorner: [0.1, 0.09],
      noseCorner: [0.16, 0.14],
      bow: [0.035, 0.06],
      taper: [0.025, 0.035],
      sill: 0.2,
      clear: 0.07,
      hub: 0.305,
      arch: 0.338,
      axles: [1.36, -1.36],
      flare: 0.009,
      rows: [0, 0.04, 0.1, 0.2, 0.34, 0.48, 0.6, 0.655, 0.69, 0.72, 0.8, 0.88, 0.94, 0.975, 1],
      edge: curve([
        [-2.35, 0.79],
        [-2.0, 0.835],
        [-1.15, 0.905],
        [-0.8, 0.925],
        [0.9, 0.94],
        [1.5, 0.965],
        [2.35, 0.965],
      ]),
      side: curve([
        [0, -0.055],
        [0.04, -0.028],
        [0.1, -0.01],
        [0.3, 0],
        [0.6, 0],
        [0.68, -0.004],
        [0.71, -0.012],
        [0.88, -0.022],
        [0.94, -0.032],
        [0.975, -0.046],
        [1, -0.072],
      ]),
      back: curve([
        [0, -0.1],
        [0.06, -0.05],
        [0.2, -0.022],
        [0.5, -0.016],
        [0.93, -0.024],
        [0.97, -0.034],
        [1, -0.062],
      ]),
      front: curve([
        [0, -0.09],
        [0.1, -0.035],
        [0.25, -0.012],
        [0.6, 0],
        [0.9, -0.022],
        [0.96, -0.05],
        [1, -0.085],
      ]),
      rise: [0.008, 0.03],
      foot: { w: 0.765, tail: 1.47, nose: -1.15, tailCorner: [0.12, 0.1], noseCorner: [0.2, 0.15], bow: [0.04, 0.1] },
      footY: curve([
        [-1.2, 0.915],
        [-0.8, 0.93],
        [0.9, 0.95],
        [1.5, 0.975],
      ]),
      head: { w: 0.615, tail: 1.0, nose: -0.45, tailCorner: [0.1, 0.08], noseCorner: [0.13, 0.09], bow: [0.035, 0.075] },
      headY: curve([
        [-0.5, 1.382],
        [0.2, 1.41],
        [1.0, 1.378],
      ]),
      crown: 0.04,
      bulge: [0.01, 0.022],
      windows: [
        { t: [-1.36, 1.36], n: 12, kind: 1, clear: 0.53 },
        { t: [2.17, 2.255], n: 2 },
        { t: [2.265, 2.565], n: 5 },
        { t: [2.6, 2.985], n: 6 },
        { t: [3.4, 6.6], n: 12, trim: 0.02, clear: 0.53 },
      ],
      pillars: [
        [1.36, 2.17],
        [2.255, 2.265, M.BLACK],
        [2.565, 2.6, M.BLACK],
        [2.985, 3.4],
      ],
    },
    { on, plan } = body(g, o, fine)
  for (const s of [-1, 1]) for (const z of o.axles) wheel(g, s * 0.822, z, 0.305, 0.18, 'steel', fine)

  // bumpers that go round the corners, chrome with a strip of rubber
  const round = (a, b, n) =>
    range(fine ? n : 6, (k) => {
      const t0 = lerp(a, b, k),
        t = t0 > 5 ? t0 - 10 : t0,
        [x, z] = plan(t),
        [nx, nz] = outward(plan, t)
      return { p: [x, 0, z], n: [nx, 0, nz] }
    })
  for (const [path, y] of [
    [round(-2.16, 2.16, 34), 0.4],
    [round(2.86, 7.14, 34), 0.37],
  ]) {
    sweep(
      g,
      path,
      [
        [-0.01, y],
        [0.05, y + 0.004],
        [0.072, y + 0.03],
        [0.074, y + 0.13],
        [0.052, y + 0.158],
        [-0.01, y + 0.162],
      ],
      M.CHROME,
    )
    sweep(
      g,
      path,
      [
        [0.07, y + 0.05],
        [0.084, y + 0.056],
        [0.084, y + 0.104],
        [0.07, y + 0.11],
      ],
      M.BLACK,
    )
  }

  // lamps: amber, red and clear side by side, as on every Japanese saloon of the time
  const e = fine ? 1 : 0,
    lens = (x, w, z) => ({ nu: fine ? 5 : 1, nv: fine ? 4 : 1, round: 0.05, lift: 0.012, rim: 0.011 * e, mat: M.LENS, z, w: w / 0.068 })
  if (fine) patch(g, on.back, 0, 0.772, 0.752, 0.085, { nu: 30, lift: 0.004, mat: M.BLACK, w: 1 })
  for (const s of [-1, 1]) {
    patch(g, on.back, s * 0.7, 0.772, 0.057, 0.068, lens(0, 0.057, 1))
    patch(g, on.back, s * 0.545, 0.772, 0.094, 0.068, lens(0, 0.094, 0))
    patch(g, on.back, s * 0.4, 0.772, 0.047, 0.068, lens(0, 0.047, 2))
    patch(g, on.nose, s * 0.565, 0.665, 0.15, 0.062, {
      turn: -1,
      nu: fine ? 6 : 1,
      nv: fine ? 3 : 1,
      round: 0.06,
      lift: 0.006,
      rim: 0.006 * e,
      mat: M.HEAD,
      face: [0, 0, -1],
      col: [1, 0.94, 0.8],
    })
    patch(g, on.nose, s * 0.745, 0.665, 0.028, 0.06, { turn: -1, nu: fine ? 3 : 1, nv: 2, lift: 0.006, mat: M.LENS, z: 1, w: 0.5 })
  }
  patch(g, on.back, 0, 0.772, 0.165, 0.0825, {
    nu: fine ? 6 : 1,
    nv: fine ? 4 : 1,
    lift: 0.016,
    rim: 0.013 * e,
    mat: M.PLATE,
    uv: uvOf('p0', 0.5),
    w: 0.772,
  })
  patch(g, on.nose, 0, 0.665, 0.4, 0.056, { turn: -1, nu: fine ? 10 : 2, nv: fine ? 4 : 1, lift: 0.004, mat: M.BLACK, w: 1 })
  // a lantern and a stripe tell the taxis apart from a long way off
  block(g, [0, 1.497, -0.08], [0.15, 0.052, 0.07], 0.03, M.LANTERN, { only: 1, e: fine ? 3 : 1 })
  // and a red lamp that turns, the patrol car
  block(g, [0, 1.478, -0.1], [0.56, 0.022, 0.1], 0.015, M.BLACK, { only: 3, e: fine ? 2 : 1 })
  for (const x of [-0.36, 0.36])
    block(g, [x, 1.545, -0.1], [0.19, 0.05, 0.09], 0.035, M.MARK, {
      only: 3,
      e: fine ? 3 : 1,
      col: [1, 0.03, 0.02],
      z: 520,
      w: x > 0 ? 1 : 4.1,
    })
  block(g, [0, 1.53, -0.1], [0.16, 0.036, 0.08], 0.02, M.CHROME, { only: 3, e: fine ? 2 : 1 })
  both(on, (f, s) => {
    patch(g, f, 0.03, 0.735, 2.15, 0.05, {
      turn: -s,
      nu: fine ? 70 : 8,
      nv: fine ? 4 : 1,
      lift: fine ? 0.0035 : 0.01,
      mat: M.PRINT,
      uv: uvOf('white', 4),
      col: [0.55, 0.53, 0.48],
      only: 1,
    })
    line(
      g,
      f,
      [
        [1.0, 0.5],
        [-1.0, 0.5],
      ],
      { width: 0.034, mat: M.BLACK, high: 0.009, step: fine ? 0.12 : 0.6 },
    )
  })
  if (!fine) return settle(g, { cell: 0.09, reach: 0.6 }).build()

  both(on, (f, s) => {
    line(g, f, [
      [0.98, 0.93],
      [0.985, 0.72],
      [0.93, 0.6],
      [0.88, 0.44],
      [0.8, 0.26],
      [0.05, 0.25],
      [0.04, 0.94],
    ])
    line(g, f, [
      [-0.96, 0.92],
      [-0.95, 0.6],
      [-0.92, 0.28],
      [-0.86, 0.25],
      [0.05, 0.25],
    ])
    line(
      g,
      f,
      [
        [2.24, 0.385],
        [1.75, 0.385],
      ],
      { width: 0.004 },
    )
    for (const z of [0.22, -0.72 + 0.88])
      patch(g, f, z + (z > 0.2 ? 0.62 : 0), 0.795, 0.075, 0.015, { turn: -s, round: 0.5, lift: 0.012, rim: 0.012, nv: 2, mat: M.CHROME })
    patch(g, f, -1.86, 0.6, 0.045, 0.016, { turn: -s, round: 0.4, lift: 0.004, rim: 0.004, mat: M.LENS, z: 1, w: 2.8 })
    for (const z of o.axles) {
      const x = s * 0.79,
        zz = z + 0.35
      quad(g, [x - 0.1, 0.1, zz], [x + 0.055, 0.1, zz], [x + 0.055, 0.32, zz], [x - 0.1, 0.32, zz], M.BLACK)
    }
  })
  line(
    g,
    on.side(-1),
    range(20, (k) => [
      1.45 + 0.075 * Math.sign(Math.cos(k * 6.2832)) * Math.abs(Math.cos(k * 6.2832)) ** 0.5,
      0.815 + 0.06 * Math.sign(Math.sin(k * 6.2832)) * Math.abs(Math.sin(k * 6.2832)) ** 0.5,
    ]),
  )
  for (const s of [-1, 1]) {
    line(g, on.top, [
      [s * 0.7, 1.56],
      [s * 0.715, 2.0],
      [s * 0.7, 2.24],
    ])
    line(g, on.top, [
      [s * 0.72, -1.1],
      [s * 0.7, -2.18],
    ])
  }
  line(g, on.top, [
    [-0.7, 1.56],
    [0.7, 1.56],
  ])
  line(g, on.top, [
    [-0.7, -2.18],
    [0.7, -2.18],
  ])
  for (const s of [-1, 1])
    line(g, on.back, [
      [s * 0.7, 0.945],
      [s * 0.7, 0.862],
    ])
  line(g, on.back, [
    [-0.76, 0.672],
    [0.76, 0.672],
  ])
  line(
    g,
    on.back,
    [
      [-0.72, 0.876],
      [0.72, 0.876],
    ],
    { width: 0.018, mat: M.CHROME, high: 0.004, step: 0.1 },
  )
  for (const s of [-1, 1]) {
    patch(g, on.back, s * 0.56, 0.913, 0.062, 0.01, { nu: 4, nv: 1, lift: 0.003, rim: 0.003, mat: M.CHROME })
    patch(g, on.back, s * 0.08, 0.868, 0.026, 0.009, { nu: 2, nv: 1, lift: 0.018, rim: 0.018 })
  }
  for (const y of [0.63, 0.655, 0.68, 0.705])
    line(
      g,
      on.nose,
      [
        [-0.39, y],
        [0.39, y],
      ],
      { width: 0.007, mat: M.CHROME, high: 0.008, lift: 0.002, step: 0.1 },
    )
  patch(g, on.nose, 0, 0.51, 0.165, 0.066, { turn: -1, lift: 0.08, rim: 0.07, mat: M.PLATE, uv: uvOf('p0', 0.5) })
  patch(g, on.top, 0, -1.2, 0.62, 0.035, { turn: -1, nu: 12, lift: 0.002, mat: M.BLACK })
  for (const x of [-0.14, 0.4]) tube(g, [x, 0.925, -1.2], [x - 0.42, 0.955, -1.08], 0.008, 0.005, M.BLACK, { n: 6 })
  turned(
    g,
    [
      [0.022, -0.2],
      [0.024, 0],
      [0.019, 0],
      [0.018, -0.1],
    ],
    [-0.48, 0.225, 2.3],
    M.CHROME,
    { along: 'z', n: 12 },
  )
  for (const s of [-1, 1]) {
    // a taxi's mirrors stand on the wings; everybody else's are on the doors
    tube(g, [s * 0.72, 0.86, -1.42], [s * 0.76, 0.985, -1.4], 0.012, 0.01, M.CHROME, { n: 6, only: 1 })
    block(g, [s * 0.765, 1.03, -1.395], [0.082, 0.052, 0.035], 0.026, M.CHROME, { only: 1 })
    for (const only of [2, 3]) {
      block(g, [s * 0.92, 1.005, -0.78], [0.088, 0.055, 0.045], 0.032, M.PAINT, { only })
      block(g, [s * 0.83, 0.96, -0.79], [0.05, 0.016, 0.025], 0.012, M.BLACK, { only })
      quad(
        g,
        [s * 0.92 - 0.07, 0.963, -0.733],
        [s * 0.92 + 0.07, 0.963, -0.733],
        [s * 0.92 + 0.07, 1.047, -0.733],
        [s * 0.92 - 0.07, 1.047, -0.733],
        M.CHROME,
        { w: 1, only },
      )
    }
    quad(
      g,
      [s * 0.765 - 0.066, 0.99, -1.357],
      [s * 0.765 + 0.066, 0.99, -1.357],
      [s * 0.765 + 0.066, 1.07, -1.357],
      [s * 0.765 - 0.066, 1.07, -1.357],
      M.CHROME,
      { w: 1, only: 1 },
    )
  }
  quad(g, [-0.115, 1.45, -0.004], [0.115, 1.45, -0.004], [0.115, 1.545, -0.004], [-0.115, 1.545, -0.004], M.PRINT, {
    uv: uvOf('taxi'),
    col: [0.03, 0.02, 0.02],
    only: 1,
  })
  inside(g, { seat: 0.36, row: 0.12, y: 1.02, rear: 0.94, dash: [0.955, -0.68], mirror: [1.3, -0.4], cover: [0.3, 0.29, 0.26] })
  // whoever called the taxi
  ball(g, [-0.33, 1.175, 0.82], [0.078, 0.105, 0.094], M.CLOTH, { col: [0.013, 0.011, 0.01], n: 7, only: 1 })
  block(g, [-0.33, 1.0, 0.84], [0.2, 0.08, 0.09], 0.065, M.CLOTH, { col: [0.05, 0.045, 0.04], only: 1 })
  return settle(g).build()
}

// ---------------------------------------------------------------- the trucks that work through the night
// variant 2 belongs to a driver who is proud of it: rows of coloured lamps
export function truck(fine) {
  const g = new Geo(),
    W = 1.08,
    flat = (x0, x1, y0, y1, z, mat, q = {}) => quad(g, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], mat, q),
    wall = (s, z0, z1, y0, y1, x, mat, q = {}) =>
      quad(
        g,
        [s * x, y0, s > 0 ? z1 : z0],
        [s * x, y0, s > 0 ? z0 : z1],
        [s * x, y1, s > 0 ? z0 : z1],
        [s * x, y1, s > 0 ? z1 : z0],
        mat,
        q,
      ),
    lamp = (x, y, z, col, lum, q = {}) =>
      box(g, x - 0.03, x + 0.03, y - 0.022, y + 0.022, z - 0.014, z + 0.014, M.MARK, { z: lum, col, ...q })
  // the body
  if (fine) block(g, [0, 2.06, 1.23], [W, 1.08, 2.39], 0.03, M.BOX)
  else box(g, -W, W, 0.98, 3.14, -1.16, 3.62, M.BOX)
  flat(-0.33, 0.33, 1.05, 1.37, 3.625, M.PRINT, { uv: uvOf('load') })
  for (const s of [-1, 1]) wall(s, 0.0, 2.7, 1.95, 2.62, W + 0.003, M.PRINT, { uv: uvOf('firm'), col: [0.03, 0.05, 0.22] })
  // chassis, rear bar with its lamps, plate
  for (const s of [-1, 1]) box(g, s * 0.36, s * 0.46, 0.62, 0.98, -1.3, 3.5, M.BLACK)
  box(g, -1.0, 1.0, 0.52, 0.64, 3.5, 3.6, M.BLACK)
  box(g, -1.03, 1.03, 0.68, 0.94, 3.42, 3.54, M.BLACK)
  for (const s of [-1, 1]) {
    for (const [x, kind] of [
      [0.92, 1],
      [0.775, 0],
      [0.63, 2],
    ])
      flat(s * x - 0.062, s * x + 0.062, 0.745, 0.875, 3.552, M.LENS, { z: kind, w: 0.95 })
    flat(s * 0.92 - 0.045, s * 0.92 + 0.045, 0.555, 0.605, 3.604, M.LENS, { z: 3, w: 1.8 })
    lamp(s * 0.95, 3.1, 3.63, [1, 0.08, 0.04], 420)
    for (let k = 0; k < 4; k++) lamp(s * (W + 0.004), 1.05, -0.9 + k * 1.4, [1, 0.5, 0.08], 260)
    for (let k = 0; k < 7; k++)
      lamp(
        s * (W + 0.004),
        3.07,
        -1.0 + k * 0.75,
        [
          [0.1, 1, 0.45],
          [1, 0.75, 0.2],
          [0.25, 0.5, 1],
        ][k % 3],
        300,
        { only: 2 },
      )
    wheel(g, s * 0.95, 2.3, 0.42, 0.25, 'truck', fine)
    wheel(g, s * 0.93, -2.3, 0.42, 0.25, 'truck', fine)
  }
  for (let k = 0; k < 5; k++) lamp(-0.6 + k * 0.3, 3.1, 3.63, [1, 0.6, 0.1], 260, { only: 2 })
  flat(-0.165, 0.165, 0.735, 0.9, 3.56, M.PLATE, { uv: uvOf('p3', 0.5), w: 0.815 })
  // the cab
  const cab = new Geo()
  block(cab, [0, 1.41, -2.24], [1.0, 0.87, 0.88], 0.13, M.PAINT, { e: fine ? 4 : 2, lean: 0.035 })
  const at = touch(cab)
  g.i.push(...cab.i.map((k) => k + g.z.length))
  for (const k of ['p', 'n', 'u', 'd', 'c', 'z']) for (const v of cab[k]) g[k].push(v)
  patch(g, at.nose, 0, 1.76, 0.92, 0.37, { turn: -1, nu: fine ? 12 : 2, nv: fine ? 5 : 1, round: 0.1, lift: 0.003, mat: M.BLACK })
  patch(g, at.nose, 0, 1.76, 0.87, 0.33, { turn: -1, nu: fine ? 12 : 2, nv: fine ? 5 : 1, round: 0.12, lift: 0.006, mat: M.GLASS })
  for (const s of [-1, 1]) {
    patch(g, at.side(s), -2.36, 1.77, 0.52, 0.31, {
      turn: -s,
      nu: fine ? 6 : 1,
      nv: fine ? 4 : 1,
      round: 0.1,
      lift: 0.003,
      skew: 0.1,
      mat: M.BLACK,
    })
    patch(g, at.side(s), -2.36, 1.77, 0.475, 0.27, {
      turn: -s,
      nu: fine ? 6 : 1,
      nv: fine ? 4 : 1,
      round: 0.12,
      lift: 0.006,
      skew: 0.1,
      mat: M.GLASS,
    })
    flat2(g, s, 0.62)
    flat(s * 0.42, s * 0.86, 0.6, 0.76, -3.228, M.HEAD, { col: [1, 0.94, 0.8], face: [0, 0, -1] })
    box(g, s * 0.89, s * 1.0, 0.6, 0.76, -3.23, -3.12, M.LENS, { z: 1, w: 0.7 })
  }
  block(g, [0, 0.68, -3.06], [1.03, 0.18, 0.16], 0.04, M.PAINT, { e: fine ? 3 : 1 })
  if (!fine) return settle(g, { cell: 0.12, reach: 0.9 }).build()

  // rear doors: a gap, rods to lock them, hinges, rubber where they meet the ramp
  flat(-0.009, 0.009, 1.03, 3.1, 3.624, M.WELL)
  for (const [y0, y1] of [
    [1.0, 1.03],
    [3.06, 3.075],
  ])
    flat(-1.05, 1.05, y0, y1, 3.624, M.WELL)
  for (const x of [-0.62, -0.13, 0.13, 0.62]) {
    tube(g, [x, 1.03, 3.648], [x, 3.08, 3.648], 0.014, 0.014, M.CHROME, { n: 8 })
    for (const y of [1.08, 1.5, 2.1, 2.7, 3.03]) block(g, [x, y, 3.64], [0.034, 0.026, 0.022], 0.008, M.CHROME)
  }
  for (const s of [-1, 1]) {
    block(g, [s * 0.375, 1.52, 3.665], [0.21, 0.013, 0.01], 0.006, M.CHROME)
    for (const y of [1.2, 1.8, 2.4, 2.95]) block(g, [s * 1.03, y, 3.632], [0.055, 0.035, 0.018], 0.01, M.CHROME)
    block(g, [s * 0.9, 1.0, 3.64], [0.1, 0.05, 0.05], 0.02, M.BLACK)
    // rails along the edges of the body, and guards between the wheels
    box(g, s * (W - 0.01), s * (W + 0.012), 0.97, 1.03, -1.17, 3.62, M.CHROME)
    box(g, s * (W - 0.03), s * (W + 0.008), 3.1, 3.148, -1.17, 3.62, M.CHROME)
    for (const y of [0.56, 0.76]) tube(g, [s * 1.0, y, -1.05], [s * 1.0, y, 1.62], 0.022, 0.022, M.CHROME, { n: 8 })
    for (const z of [-0.8, 0.3, 1.4]) box(g, s * 0.95, s * 0.99, 0.52, 0.98, z - 0.03, z + 0.03, M.BLACK)
    // mudguards, flaps, and the second tyre of each pair
    loft(
      g,
      [0.7, 1.06].map((x) =>
        range(12, (k) => [s * x, 0.42 + Math.sin(Math.PI * (k * 1.05 - 0.02)) * 0.52, 2.3 - Math.cos(Math.PI * (k * 1.05 - 0.02)) * 0.52]),
      ),
      M.BLACK,
    )
    quad(g, [s * 0.7, 0.13, 2.86], [s * 1.06, 0.13, 2.86], [s * 1.06, 0.62, 2.82], [s * 0.7, 0.62, 2.82], M.BLACK)
    turned(
      g,
      [
        [0.28, -0.25],
        [0.41, -0.24],
        [0.42, -0.2],
        [0.42, -0.04],
        [0.4, -0.01],
        [0.28, 0],
      ],
      [s * 0.67, 0.42, 2.3],
      M.TYRE,
      { s, z: 2.3, w: 0.42, n: 28 },
    )
    // the door of the cab, its handle, a name on it, steps, mirrors on long arms
    line(g, at.side(s), [
      [-2.92, 2.12],
      [-2.96, 1.4],
      [-2.86, 0.98],
    ])
    line(g, at.side(s), [
      [-2.86, 0.98],
      [-1.78, 0.98],
      [-1.72, 2.12],
      [-2.92, 2.12],
    ])
    patch(g, at.side(s), -1.9, 1.4, 0.07, 0.018, { turn: -s, round: 0.4, lift: 0.014, rim: 0.014, nv: 2 })
    patch(g, at.side(s), -2.32, 1.24, 0.34, 0.085, { turn: -s, lift: 0.003, mat: M.PRINT, uv: uvOf('door'), col: [0.06, 0.09, 0.3] })
    tube(g, [s * 0.98, 2.0, -3.02], [s * 1.2, 1.95, -3.12], 0.013, 0.013, M.BLACK, { n: 6 })
    tube(g, [s * 0.98, 1.5, -3.05], [s * 1.2, 1.55, -3.12], 0.013, 0.013, M.BLACK, { n: 6 })
    block(g, [s * 1.2, 1.75, -3.1], [0.1, 0.19, 0.035], 0.03, M.BLACK)
    quad(
      g,
      [s * 1.2 - 0.08, 1.585, -3.062],
      [s * 1.2 + 0.08, 1.585, -3.062],
      [s * 1.2 + 0.08, 1.915, -3.062],
      [s * 1.2 - 0.08, 1.915, -3.062],
      M.CHROME,
      { w: 1 },
    )
  }
  block(g, [-0.76, 0.68, -0.35], [0.24, 0.19, 0.38], 0.09, M.CHROME)
  block(g, [0.76, 0.68, -0.55], [0.22, 0.17, 0.22], 0.03, M.BLACK)
  patch(g, at.nose, 0, 1.13, 0.8, 0.12, { turn: -1, nu: 12, round: 0.1, lift: 0.004, mat: M.BLACK, w: 1 })
  for (const y of [1.06, 1.11, 1.16, 1.21])
    line(
      g,
      at.nose,
      [
        [-0.76, y],
        [0.76, y],
      ],
      { width: 0.012, mat: M.CHROME, lift: 0.006, high: 0.012, step: 0.2 },
    )
  for (const x of [-0.45, 0.25]) tube(g, [x, 1.47, -3.13], [x + 0.36, 1.62, -3.13], 0.01, 0.007, M.BLACK, { n: 6 })
  // the hood on the roof that sends the wind over the load
  loft(
    g,
    range(5, (k) =>
      [
        [-0.86, 2.2, lerp(-2.7, -1.36, k)],
        ...range(8, (q) => [
          lerp(-0.86, 0.86, q) * (1 - 0.06 * (1 - k)),
          2.26 + 0.72 * k ** 0.75 - 0.06 * (2 * q - 1) ** 4,
          lerp(-2.75, -1.36, k),
        ]),
        [0.86, 2.2, lerp(-2.7, -1.36, k)],
      ].reverse(),
    ),
    M.PAINT,
  )
  return settle(g, { cell: 0.07, reach: 1.1 }).build()
}
// the arch over a front wheel, cut into the side of the cab
const flat2 = (g, s, r) => {
  const R = range(12, (k) => {
    const q = k * Math.PI
    return [s * 1.008, Math.max(0.52, 0.42 + Math.sin(q) * r * 0.86), -2.3 + Math.cos(q) * r * 0.86]
  })
  loft(g, [R.map(([x, , z]) => [x, 0.52, z]), R], M.WELL)
}

// what somebody in a racer sees of it from the inside: the bonnet, the boot, the wing, the mirrors on the doors
export const surroundings = (g, col) => {
  borrow(g, racer().g, (x, y, z) => (z < -0.98 && y > 0.5) || (z > 1.5 && y > 0.7), { mat: M.PAINT, col })
  wing(g, 2.0, 0.905, 0.135, 0.72, 0.185, col)
  mirrors(g, 0.93, 0.945, -0.74, undefined, col)
}
