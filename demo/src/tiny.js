import { Geo } from './world.js'
import { M, quad, box, range } from './shapes.js'

// The cars from more than a hundred metres away, where they are a dozen dots wide: a box, a smaller one of glass on top of it, and the lamps, which are
// all one sees of them at night. A hundredth of the points of the detailed ones.
//
// w: half the width, tail and nose, waist: how high the body is, roof. cabin: where its glass begins and ends at the waist, and at the roof.
// red: the tail lamps [x, y, half the width, half the height], white: the headlamps. up: how high the nose is.
const SHAPES = {
  coupe: {
    w: 0.86,
    tail: 2.18,
    nose: -2.16,
    waist: 0.88,
    up: 0.62,
    roof: 1.25,
    cabin: [1.55, -1.15, 0.84, -0.42, 0.6],
    red: [0.48, 0.707, 0.24, 0.06],
    white: [0.55, 0.475, 0.15, 0.034],
  },
  sedan: {
    w: 0.85,
    tail: 2.32,
    nose: -2.28,
    waist: 0.95,
    up: 0.8,
    roof: 1.42,
    cabin: [1.45, -1.12, 1.0, -0.45, 0.62],
    red: [0.58, 0.772, 0.16, 0.066],
    white: [0.565, 0.665, 0.15, 0.062],
  },
  estate: {
    w: 0.835,
    tail: 2.2,
    nose: -2.16,
    waist: 0.93,
    up: 0.76,
    roof: 1.42,
    cabin: [2.12, -1.08, 1.86, -0.4, 0.62],
    red: [0.69, 0.76, 0.052, 0.1],
    white: [0.545, 0.62, 0.14, 0.055],
  },
  van: {
    w: 0.843,
    tail: 2.3,
    nose: -2.28,
    waist: 1.06,
    up: 1.0,
    roof: 1.92,
    cabin: [2.26, -2.08, 2.17, -1.42, 0.73],
    red: [0.715, 0.82, 0.05, 0.11],
    white: [0.545, 0.735, 0.125, 0.074],
  },
}
const lamps = (g, z, back, [x, y, w, h], o) => {
  for (const s of [-1, 1]) {
    const [a, b] = back ? [s * x - w, s * x + w] : [s * x + w, s * x - w]
    quad(g, [a, y - h, z], [b, y - h, z], [b, y + h, z], [a, y + h, z], back ? M.LENS : M.HEAD, o)
  }
}
const tail = { z: 0, w: 1.4 },
  head = { col: [1, 0.94, 0.8], face: [0, 0, -1] }
// how much of the sky a point sees: not much of it under the car
const settled = (g) => {
  for (let i = 0; i < g.z.length; i++) g.z[i] = Math.min(1, Math.max(0.12, (g.p[i * 3 + 1] - 0.08) / 0.6))
  return g.build()
}
const wheels = (g, x, list, r) => {
  for (const z of list) for (const s of [-1, 1]) box(g, s * (x - 0.16), s * (x + 0.012), 0.01, r * 1.7, z - r * 0.86, z + r * 0.86, M.BLACK)
}
const small = (name) => () => {
  const g = new Geo(),
    { w, tail: b, nose: f, waist, up, roof, cabin, red, white } = SHAPES[name],
    [z0, z1, z2, z3, top] = cabin,
    // the outline of the body from the side, from the bumper at the back over the top to the one in front, and the roof on its own
    side = (P, x, mat, o) => {
      for (let i = 0; i + 1 < P.length; i++) {
        const [[za, ya], [zb, yb]] = [P[i], P[i + 1]]
        quad(g, [-x, ya, za], [x, ya, za], [x, yb, zb], [-x, yb, zb], mat, o)
      }
    }
  side(
    [
      [b, 0.24],
      [b, waist],
      [z0, waist + 0.01],
      [z1, waist - 0.03],
      [f, up],
      [f, 0.24],
    ],
    w * 0.985,
    M.PAINT,
  )
  for (const s of [-1, 1]) {
    const at = (z, y) => [s * w, y, z],
      wall = (a, b, c, d) => quad(g, ...(s > 0 ? [a, b, c, d] : [b, a, d, c]), M.PAINT)
    wall(at(b, 0.24), at(f, 0.24), at(f, up), at(z1, waist - 0.03))
    wall(at(b, 0.24), at(z1, waist - 0.03), at(z0, waist), at(b, waist))
    // its glass
    const q = [
      [s * w * 0.93, waist, z0],
      [s * w * 0.93, waist - 0.02, z1],
      [s * top, roof - 0.03, z3],
      [s * top, roof - 0.03, z2],
    ]
    quad(g, ...(s > 0 ? q : [q[1], q[0], q[3], q[2]]), M.BLACK, { w: 1 })
  }
  quad(g, [-w * 0.9, waist, z0], [w * 0.9, waist, z0], [top, roof - 0.03, z2], [-top, roof - 0.03, z2], M.BLACK, { w: 1 })
  quad(g, [w * 0.9, waist - 0.03, z1], [-w * 0.9, waist - 0.03, z1], [-top, roof - 0.03, z3], [top, roof - 0.03, z3], M.BLACK, { w: 1 })
  quad(
    g,
    [-top - 0.02, roof, z2 + 0.03],
    [top + 0.02, roof, z2 + 0.03],
    [top + 0.02, roof, z3 - 0.03],
    [-top - 0.02, roof, z3 - 0.03],
    M.PAINT,
  )
  // a stripe of dark where the bumpers are, the plate, what a taxi has on its roof, and a van that belongs to a firm has no windows
  box(g, -w, w, 0.24, 0.42, b, b + 0.04, M.BLACK)
  box(g, -w, w, 0.24, 0.42, f - 0.04, f, M.BLACK)
  if (name === 'sedan') box(g, -0.15, 0.15, 1.44, 1.54, -0.15, -0.01, M.LANTERN, { only: 1 })
  if (name === 'van')
    for (const s of [-1, 1]) {
      const P = [
        [s * (w * 0.93 + 0.012), waist, z0],
        [s * (w * 0.93 + 0.012), waist, -0.45],
        [s * (top + 0.012), roof - 0.03, -0.45],
        [s * (top + 0.012), roof - 0.03, z2],
      ]
      quad(g, ...(s > 0 ? P : [P[1], P[0], P[3], P[2]]), M.PAINT, { only: 1 })
    }
  lamps(g, b + 0.045, true, red, tail)
  lamps(g, f - 0.045, false, white, head)
  wheels(g, w, [1.3, -1.33], 0.31)
  return settled(g)
}
// the big ones are boxes anyway
const truck = () => {
  const g = new Geo()
  box(g, -1.08, 1.08, 0.98, 3.14, -1.16, 3.62, M.BOX)
  box(g, -1.0, 1.0, 0.52, 2.28, -3.12, -1.36, M.PAINT)
  quad(g, [0.88, 1.42, -3.13], [-0.88, 1.42, -3.13], [-0.88, 2.1, -3.13], [0.88, 2.1, -3.13], M.BLACK, { w: 1 })
  for (const s of [-1, 1]) {
    const z = s > 0 ? [-1.85, -2.85] : [-2.85, -1.85]
    quad(g, [s * 1.01, 1.46, z[0]], [s * 1.01, 1.46, z[1]], [s * 1.01, 2.08, z[1]], [s * 1.01, 2.08, z[0]], M.BLACK, { w: 1 })
    for (const y of [3.1, 1.05])
      box(g, s * 0.95 - 0.03, s * 0.95 + 0.03, y - 0.022, y + 0.022, 3.62, 3.65, M.MARK, { z: y > 2 ? 420 : 0, col: [1, 0.08, 0.04] })
  }
  box(g, -0.46, 0.46, 0.6, 0.98, -1.3, 3.5, M.BLACK)
  lamps(g, 3.56, true, [0.8, 0.81, 0.13, 0.065], tail)
  lamps(g, -3.23, false, [0.64, 0.68, 0.22, 0.08], head)
  wheels(g, 1.05, [2.3, -2.3], 0.42)
  return settled(g)
}
const light = () => {
  const g = new Geo()
  box(g, -0.845, 0.845, 0.62, 0.8, -0.98, 2.3, M.BLACK)
  for (const only of [1, 2]) box(g, -0.845, 0.845, 0.77, 1.14, -0.98, 2.3, M.PAINT, { only })
  box(g, -0.72, 0.72, 1.14, 1.5, -0.85, 2.1, M.CLOTH, { only: 1, col: [0.03, 0.12, 0.2] })
  box(g, -0.76, 0.76, 1.14, 1.99, -0.88, 1.1, M.CLOTH, { only: 2, col: [0.5, 0.2, 0.02] })
  box(g, -0.86, 0.86, 0.81, 2.39, -0.98, 2.3, M.BOX, { only: 3 })
  box(g, -0.82, 0.82, 0.46, 1.98, -2.3, -1.02, M.PAINT)
  quad(g, [0.72, 1.28, -2.31], [-0.72, 1.28, -2.31], [-0.72, 1.85, -2.31], [0.72, 1.85, -2.31], M.BLACK, { w: 1 })
  for (const s of [-1, 1]) {
    const z = s > 0 ? [-1.3, -2.08] : [-2.08, -1.3]
    quad(g, [s * 0.83, 1.32, z[0]], [s * 0.83, 1.32, z[1]], [s * 0.83, 1.83, z[1]], [s * 0.83, 1.83, z[0]], M.BLACK, { w: 1 })
  }
  lamps(g, 2.31, true, [0.6, 0.635, 0.11, 0.05], tail)
  lamps(g, -2.33, false, [0.55, 0.78, 0.125, 0.07], head)
  wheels(g, 0.8, [1.24, -1.5], 0.34)
  return settled(g)
}
const bus = () => {
  const g = new Geo(),
    glow = { z: 9, col: [0.5, 0.48, 0.42] }
  box(g, -1.2, 1.2, 0.36, 1.22, -5.2, 5.2, M.PAINT)
  box(g, -1.17, 1.17, 2.3, 3.03, -5.15, 5.15, M.PAINT)
  // (the light inside of it, the posts between its windows, the engine under the one at the back, and where it goes)
  box(g, -1.14, 1.14, 1.22, 2.3, -5.1, 5.1, M.MARK, glow)
  for (const s of [-1, 1])
    for (const z of range(8, (k) => -5.05 + 10.1 * k)) box(g, s * 1.1, s * 1.175, 1.22, 2.3, z - 0.06, z + 0.06, M.PAINT)
  box(g, -1.17, 1.17, 1.22, 1.5, 5.0, 5.15, M.PAINT)
  box(g, -0.42, 0.42, 2.36, 2.58, 5.15, 5.17, M.LANTERN)
  box(g, -0.6, 0.6, 2.36, 2.63, -5.17, -5.15, M.LANTERN)
  for (const s of [-1, 1]) box(g, s * 1.2, s * 1.206, 0.84, 1.08, -5.1, 5.1, M.CLOTH, { only: 1, col: [0.42, 0.03, 0.025] })
  lamps(g, 5.21, true, [0.9, 1.0, 0.07, 0.16], tail)
  lamps(g, -5.21, false, [0.65, 0.78, 0.12, 0.075], head)
  wheels(g, 1.18, [2.45, -2.85], 0.47)
  return settled(g)
}
export const TINY = { coupe: small('coupe'), sedan: small('sedan'), estate: small('estate'), van: small('van'), truck, light, bus }
