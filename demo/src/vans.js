import { Geo } from './world.js'
import { uvOf } from './atlas.js'
import { M, lerp, range, curve, loft, quad, box, block, ball, tube, patch, line, sweep, touch, settle } from './shapes.js'
import { body, wheel, inside, both, outward } from './cars.js'

// What else is on the road, and most of it by day: the van that brings somebody to work, the estate, the small truck, the bus. In those years
// everything up to 4.7 by 1.7 metres was cheap to own, so a van, an estate and a small truck are exactly as big as a saloon, and to the others on
// the road (sim.js) they are one. Only the bus is a size of its own.
// `kind` says which of the variants somebody is; the parts of the others are drawn far below the road (`part` in shade.js).

// a bumper that goes round the corners, from one place on the outline to another
const bumper = (g, plan, [a, b], n, sec, mat, o = {}) =>
  sweep(
    g,
    range(n, (k) => {
      const t0 = lerp(a, b, k),
        t = t0 > 5 ? t0 - 10 : t0,
        [x, z] = plan(t),
        [nx, nz] = outward(plan, t)
      return { p: [x, 0, z], n: [nx, 0, nz] }
    }),
    sec,
    mat,
    o,
  )
const BACK = [-2.16, 2.16],
  FRONT = [2.86, 7.14],
  bar = (y, h) => [
    [-0.01, y],
    [0.045, y + 0.004],
    [0.062, y + 0.03],
    [0.062, y + h - 0.03],
    [0.045, y + h - 0.004],
    [-0.01, y + h],
  ]
// a lamp behind ribbed plastic. z: 0 red, 1 amber, 2 clear, 3 only a reflector
const lens = (g, on, x, y, w, h, z, fine, o = {}) =>
  patch(g, on, x, y, w, h, {
    nu: fine ? 5 : 1,
    nv: fine ? 4 : 1,
    round: 0.05,
    lift: 0.01,
    rim: fine ? 0.009 : 0,
    mat: M.LENS,
    z,
    w: w / h,
    ...o,
  })
const eye = (g, on, x, y, w, h, fine, o = {}) =>
  patch(g, on, x, y, w, h, {
    turn: -1,
    nu: fine ? 6 : 1,
    nv: fine ? 3 : 1,
    round: 0.08,
    lift: 0.006,
    rim: fine ? 0.006 : 0,
    mat: M.HEAD,
    face: [0, 0, -1],
    col: [1, 0.94, 0.8],
    ...o,
  })
const plate = (g, on, x, y, fine, o = {}) =>
  patch(g, on, x, y, 0.165, 0.0825, {
    nu: fine ? 6 : 1,
    nv: fine ? 4 : 1,
    lift: 0.012,
    rim: fine ? 0.01 : 0,
    mat: M.PLATE,
    uv: uvOf('p0', 0.5),
    ...o,
  })

// ---------------------------------------------------------------- the van: one box, the engine under the front seats
// 1 belongs to an electrician: no windows behind the doors, a name on its side, a ladder on the roof. 2 takes a family out of town.
export function van(fine) {
  const g = new Geo(),
    o = {
      w: 0.843,
      tail: 2.3,
      nose: -2.3,
      tailCorner: [0.08, 0.075],
      noseCorner: [0.22, 0.17],
      bow: [0.02, 0.075],
      taper: [0.012, 0.05],
      sill: 0.24,
      clear: 0.07,
      hub: 0.32,
      arch: 0.36,
      axles: [1.26, -1.24],
      flare: 0.008,
      rows: [0, 0.03, 0.08, 0.16, 0.28, 0.4, 0.5, 0.58, 0.66, 0.72, 0.8, 0.88, 0.94, 0.975, 1],
      edge: curve([
        [-2.35, 0.985],
        [-2.0, 1.02],
        [-1.2, 1.05],
        [2.35, 1.07],
      ]),
      side: curve([
        [0, -0.045],
        [0.03, -0.022],
        [0.08, -0.008],
        [0.2, 0],
        [0.6, 0],
        [0.66, -0.006],
        [0.72, -0.008],
        [0.9, -0.012],
        [0.975, -0.018],
        [1, -0.026],
      ]),
      back: curve([
        [0, -0.05],
        [0.05, -0.02],
        [0.2, -0.008],
        [0.95, -0.012],
        [1, -0.018],
      ]),
      front: curve([
        [0, -0.09],
        [0.08, -0.03],
        [0.2, -0.004],
        [0.5, 0],
        [0.75, -0.02],
        [0.92, -0.056],
        [1, -0.09],
      ]),
      rise: [0.001, 0.012],
      foot: { w: 0.812, tail: 2.274, nose: -2.12, tailCorner: [0.08, 0.075], noseCorner: [0.2, 0.16], bow: [0.02, 0.075] },
      footY: curve([
        [-2.2, 1.012],
        [-1.6, 1.05],
        [2.3, 1.078],
      ]),
      head: { w: 0.725, tail: 2.175, nose: -1.42, tailCorner: [0.09, 0.08], noseCorner: [0.17, 0.12], bow: [0.02, 0.07] },
      headY: curve([
        [-1.5, 1.8],
        [-0.8, 1.865],
        [0.6, 1.885],
        [2.2, 1.862],
      ]),
      crown: 0.055,
      bulge: [0.012, 0.024],
      windows: [
        { t: [-1.3, 1.3], n: 10, kind: 1, clear: 0.5 },
        { t: [2.03, 2.272], n: 3, clear: 0.4, only: 2 },
        { t: [2.3, 2.588], n: 4, clear: 0.42, only: 2 },
        { t: [2.625, 2.93], n: 5 },
        { t: [3.36, 6.64], n: 14, trim: 0.02, clear: 0.53 },
      ],
      pillars: [
        [1.3, 2.03],
        [2.03, 2.272, M.PAINT, 1],
        [2.272, 2.3],
        [2.3, 2.588, M.PAINT, 1],
        [2.588, 2.625],
        [2.93, 3.36],
      ],
    },
    { on, plan } = body(g, o, fine),
    round = fine ? 30 : 6
  for (const s of [-1, 1]) for (const z of o.axles) wheel(g, s * 0.822, z, 0.32, 0.18, 'steel', fine)
  for (const [ends, y] of [
    [BACK, 0.34],
    [FRONT, 0.33],
  ]) {
    bumper(g, plan, ends, round, bar(y, 0.17), M.BLACK, { only: 1 })
    bumper(g, plan, ends, round, bar(y, 0.17), M.CHROME, { only: 2 })
  }

  // the tail: lamps one above the other at the corners, the plate in the door
  for (const s of [-1, 1]) {
    lens(g, on.back, s * 0.715, 0.95, 0.05, 0.062, 1, fine)
    lens(g, on.back, s * 0.715, 0.81, 0.05, 0.07, 0, fine)
    lens(g, on.back, s * 0.715, 0.69, 0.05, 0.04, 2, fine)
    // the nose: two big square lamps in a dark strip
    eye(g, on.nose, s * 0.545, 0.735, 0.125, 0.074, fine)
    lens(g, on.nose, s * 0.715, 0.735, 0.03, 0.066, 1, fine, { turn: -1, nu: fine ? 3 : 1 })
  }
  plate(g, on.back, 0, 0.72, fine, { w: 0.72 })
  patch(g, on.nose, 0, 0.735, 0.76, 0.088, { turn: -1, nu: fine ? 24 : 6, nv: fine ? 4 : 1, lift: 0.003, mat: M.BLACK, w: 1 })
  both(on, (f, s) => {
    patch(g, f, 0.33, 0.77, 0.46, 0.115, {
      turn: -s,
      nu: fine ? 8 : 1,
      nv: fine ? 2 : 1,
      lift: 0.004,
      mat: M.PRINT,
      uv: uvOf('works'),
      col: [0.02, 0.07, 0.25],
      only: 1,
    })
    // the family's is of two colours, between the wheels and beyond them
    for (const [z, w] of [
      [0.01, 0.84],
      [1.89, 0.22],
      [-1.86, 0.2],
    ])
      patch(g, f, z, 0.6, w, 0.1, {
        turn: -s,
        nu: fine ? 16 : 2,
        nv: fine ? 3 : 1,
        lift: fine ? 0.0035 : 0.01,
        mat: M.PRINT,
        uv: uvOf('white', 4),
        col: [0.2, 0.21, 0.23],
        only: 2,
      })
  })
  // the ladder, on two bars across the roof
  for (const z of [-0.7, 1.5]) {
    tube(g, [-0.7, 2.005, z], [0.7, 2.005, z], 0.014, 0.014, M.BLACK, { n: fine ? 8 : 3, only: 1 })
    for (const s of [-1, 1]) tube(g, [s * 0.7, 1.86, z], [s * 0.7, 2.01, z], 0.012, 0.012, M.BLACK, { n: fine ? 6 : 3, only: 1 })
  }
  for (const x of [-0.42, 0.0]) box(g, x - 0.014, x + 0.014, 2.02, 2.085, -1.35, 2.15, M.CHROME, { only: 1 })
  for (let z = -1.2; z < 2.1; z += fine ? 0.3 : 0.9) box(g, -0.41, -0.01, 2.04, 2.066, z - 0.014, z + 0.014, M.CHROME, { only: 1 })
  if (!fine) return settle(g, { cell: 0.09, reach: 0.6 }).build()

  both(on, (f, s) => {
    // the front door, and behind it the one that slides, on its rail
    line(g, f, [
      [-0.36, 1.045],
      [-0.36, 0.3],
      [-0.42, 0.262],
      [-0.86, 0.262],
    ])
    line(g, f, [
      [-1.62, 0.6],
      [-1.68, 0.8],
      [-1.7, 1.03],
    ])
    line(g, f, [
      [-0.28, 1.045],
      [-0.28, 0.262],
      [0.86, 0.262],
      [0.93, 0.3],
      [0.93, 1.05],
    ])
    line(
      g,
      f,
      [
        [0.97, 0.965],
        [2.12, 0.965],
      ],
      { width: 0.02, mat: M.WELL },
    )
    for (const z of [-0.5, -0.16]) patch(g, f, z, 0.94, 0.07, 0.016, { turn: -s, round: 0.5, lift: 0.013, rim: 0.013, nv: 2, mat: M.BLACK })
    patch(g, f, -1.86, 0.88, 0.05, 0.018, { turn: -s, round: 0.4, lift: 0.004, rim: 0.004, mat: M.LENS, z: 1, w: 2.8 })
    for (const z of o.axles) {
      const x = s * 0.79,
        zz = z + 0.38
      quad(g, [x - 0.1, 0.11, zz], [x + 0.05, 0.11, zz], [x + 0.05, 0.32, zz], [x - 0.1, 0.32, zz], M.BLACK)
    }
  })
  // the gap round the big door at the back, its handle, a wiper
  for (const s of [-1, 1])
    line(g, on.back, [
      [s * 0.65, 1.06],
      [s * 0.65, 0.545],
    ])
  line(g, on.back, [
    [-0.65, 0.545],
    [0.65, 0.545],
  ])
  patch(g, on.back, 0, 0.93, 0.16, 0.022, { nu: 6, nv: 2, round: 0.3, lift: 0.012, rim: 0.012, mat: M.BLACK })
  tube(g, [0.3, 1.09, 2.285], [-0.12, 1.2, 2.285], 0.008, 0.005, M.BLACK, { n: 6 })
  for (const y of [0.7, 0.735, 0.77])
    line(
      g,
      on.nose,
      [
        [-0.38, y],
        [0.38, y],
      ],
      { width: 0.008, mat: M.CHROME, high: 0.008, lift: 0.004, step: 0.1 },
    )
  plate(g, on.nose, 0, 0.53, fine, { turn: -1, lift: 0.07, rim: 0.06, w: 0 })
  for (const x of [-0.5, 0.12]) tube(g, [x, 1.04, -2.17], [x + 0.46, 1.1, -2.11], 0.009, 0.006, M.BLACK, { n: 6 })
  for (const s of [-1, 1]) {
    tube(g, [s * 0.8, 1.12, -1.78], [s * 0.95, 1.2, -1.86], 0.012, 0.012, M.BLACK, { n: 6 })
    block(g, [s * 0.975, 1.25, -1.865], [0.075, 0.115, 0.03], 0.026, M.BLACK)
    quad(
      g,
      [s * 0.975 - 0.06, 1.15, -1.832],
      [s * 0.975 + 0.06, 1.15, -1.832],
      [s * 0.975 + 0.06, 1.35, -1.832],
      [s * 0.975 - 0.06, 1.35, -1.832],
      M.CHROME,
      { w: 1, face: [-s * 0.4, 0.05, 0.91] },
    )
  }
  inside(g, { seat: 0.38, row: -0.98, y: 1.2, rear: 0.35, dash: [1.06, -1.72], mirror: [1.68, -1.42], passenger: 1 })
  for (const x of [-0.4, 0.38]) {
    block(g, [x, 1.22, 1.45], [0.36, 0.2, 0.05], 0.045, M.CLOTH, { lean: 0.05, col: [0.05, 0.05, 0.06], only: 2 })
    ball(g, [x, 1.4, 0.32], [0.078, 0.105, 0.094], M.CLOTH, { col: [0.013, 0.011, 0.01], n: 7, only: 2 })
  }
  return settle(g, { cell: 0.085 }).build()
}

// ---------------------------------------------------------------- the estate
// 1 is white and belongs to a firm: the plainest car there is, and every other one in the morning. 2 is a family's, with rails on the roof, and 3
// one that is on its way to the sea.
export function estate(fine) {
  const g = new Geo(),
    o = {
      w: 0.835,
      tail: 2.2,
      nose: -2.18,
      tailCorner: [0.11, 0.1],
      noseCorner: [0.18, 0.15],
      bow: [0.03, 0.07],
      taper: [0.02, 0.04],
      sill: 0.2,
      clear: 0.07,
      hub: 0.3,
      arch: 0.334,
      axles: [1.24, -1.32],
      flare: 0.009,
      rows: [0, 0.04, 0.1, 0.2, 0.34, 0.48, 0.6, 0.655, 0.69, 0.72, 0.8, 0.88, 0.94, 0.975, 1],
      edge: curve([
        [-2.25, 0.74],
        [-1.9, 0.795],
        [-1.1, 0.875],
        [-0.7, 0.9],
        [2.25, 0.935],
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
        [0.94, -0.03],
        [0.975, -0.042],
        [1, -0.062],
      ]),
      back: curve([
        [0, -0.09],
        [0.06, -0.045],
        [0.2, -0.018],
        [0.6, -0.012],
        [0.95, -0.02],
        [1, -0.03],
      ]),
      front: curve([
        [0, -0.09],
        [0.1, -0.035],
        [0.25, -0.012],
        [0.6, 0],
        [0.88, -0.025],
        [0.96, -0.055],
        [1, -0.09],
      ]),
      rise: [0.001, 0.03],
      foot: { w: 0.757, tail: 2.12, nose: -1.1, tailCorner: [0.11, 0.1], noseCorner: [0.2, 0.15], bow: [0.03, 0.1] },
      footY: curve([
        [-1.15, 0.885],
        [-0.75, 0.905],
        [2.15, 0.943],
      ]),
      head: { w: 0.617, tail: 1.86, nose: -0.4, tailCorner: [0.1, 0.08], noseCorner: [0.13, 0.09], bow: [0.03, 0.07] },
      headY: curve([
        [-0.45, 1.365],
        [0.3, 1.405],
        [1.9, 1.375],
      ]),
      crown: 0.04,
      bulge: [0.01, 0.022],
      windows: [
        { t: [-1.3, 1.3], n: 10, kind: 1, clear: 0.53 },
        { t: [2.04, 2.29], n: 4 },
        { t: [2.32, 2.605], n: 4 },
        { t: [2.63, 2.985], n: 6 },
        { t: [3.4, 6.6], n: 12, trim: 0.02, clear: 0.53 },
      ],
      pillars: [
        [1.3, 2.04],
        [2.29, 2.32],
        [2.605, 2.63, M.BLACK],
        [2.985, 3.4],
      ],
    },
    { on, plan } = body(g, o, fine),
    round = fine ? 30 : 6
  for (const s of [-1, 1]) for (const z of o.axles) wheel(g, s * 0.808, z, 0.3, 0.175, 'steel', fine)
  for (const [ends, y] of [
    [BACK, 0.36],
    [FRONT, 0.33],
  ]) {
    bumper(g, plan, ends, round, bar(y, 0.17), M.BLACK, { only: 1 })
    for (const only of [2, 3]) bumper(g, plan, ends, round, bar(y, 0.17), M.PAINT, { only })
  }
  for (const s of [-1, 1]) {
    lens(g, on.back, s * 0.69, 0.85, 0.052, 0.045, 1, fine)
    lens(g, on.back, s * 0.69, 0.74, 0.052, 0.062, 0, fine)
    lens(g, on.back, s * 0.69, 0.645, 0.052, 0.03, 2, fine)
    eye(g, on.nose, s * 0.545, 0.62, 0.14, 0.055, fine)
    lens(g, on.nose, s * 0.72, 0.62, 0.028, 0.053, 1, fine, { turn: -1, nu: fine ? 3 : 1 })
  }
  plate(g, on.back, 0, 0.71, fine, { w: 0.71 })
  patch(g, on.nose, 0, 0.62, 0.385, 0.048, { turn: -1, nu: fine ? 10 : 2, nv: fine ? 4 : 1, lift: 0.004, mat: M.BLACK, w: 1 })
  // rails along the roof, and on the way to the sea two boards on top of them
  for (const s of [-1, 1])
    for (const only of [2, 3]) {
      tube(g, [s * 0.56, 1.455, -0.15], [s * 0.56, 1.455, 1.65], 0.013, 0.013, M.BLACK, { n: fine ? 8 : 3, only })
      if (fine) for (const z of [-0.15, 0.75, 1.65]) block(g, [s * 0.56, 1.42, z], [0.014, 0.04, 0.05], 0.01, M.BLACK, { only, e: 2 })
    }
  for (const z of [0.05, 1.35]) tube(g, [-0.58, 1.475, z], [0.58, 1.475, z], 0.014, 0.014, M.BLACK, { n: fine ? 8 : 3, only: 3 })
  for (const [x, long, col] of [
    [-0.27, 1.28, [0.75, 0.72, 0.6]],
    [0.29, 1.12, [0.7, 0.2, 0.06]],
  ]) {
    const n = fine ? 20 : 6,
      m = fine ? 8 : 4
    loft(
      g,
      range(n, (k) => {
        const a = (1 - k) * Math.PI,
          z = 0.68 - Math.cos(a) * long * -1,
          w = 0.26 * Math.sin(a) ** 0.62 + 1e-3
        return range(m * 2, (q) => {
          const b = q * Math.PI * 2
          return [x + Math.cos(b) * w, 1.52 + Math.sin(b) * 0.028 * Math.sin(a) ** 0.4 + 0.1 * (Math.cos(a) * 0.5 - 0.1) ** 2, z]
        })
      }),
      M.PRINT,
      { wrap: true, uv: () => uvOf('white', 8).slice(0, 2), col, only: 3 },
    )
  }
  if (!fine) return settle(g, { cell: 0.09, reach: 0.6 }).build()

  both(on, (f, s) => {
    line(g, f, [
      [0.93, 0.92],
      [0.93, 0.72],
      [0.88, 0.6],
      [0.82, 0.44],
      [0.72, 0.26],
      [0.12, 0.25],
      [0.11, 0.92],
    ])
    line(g, f, [
      [-0.92, 0.88],
      [-0.92, 0.6],
      [-0.89, 0.28],
      [-0.84, 0.25],
      [0.12, 0.25],
    ])
    for (const z of [0.78, 0.02])
      patch(g, f, z, 0.785, 0.072, 0.015, { turn: -s, round: 0.5, lift: 0.012, rim: 0.012, nv: 2, mat: M.BLACK })
    patch(g, f, -1.8, 0.58, 0.045, 0.016, { turn: -s, round: 0.4, lift: 0.004, rim: 0.004, mat: M.LENS, z: 1, w: 2.8 })
    line(
      g,
      f,
      [
        [0.88, 0.48],
        [-0.94, 0.48],
      ],
      { width: 0.034, mat: M.BLACK, high: 0.009, step: 0.12 },
    )
    for (const z of o.axles) {
      const x = s * 0.775,
        zz = z + 0.35
      quad(g, [x - 0.1, 0.1, zz], [x + 0.055, 0.1, zz], [x + 0.055, 0.31, zz], [x - 0.1, 0.31, zz], M.BLACK)
    }
  })
  for (const s of [-1, 1]) {
    line(g, on.back, [
      [s * 0.62, 0.925],
      [s * 0.62, 0.565],
    ])
    line(g, on.top, [
      [s * 0.7, -1.05],
      [s * 0.69, -2.06],
    ])
    block(g, [s * 0.905, 0.985, -0.76], [0.085, 0.053, 0.042], 0.03, M.BLACK, { only: 1 })
    for (const only of [2, 3]) block(g, [s * 0.905, 0.985, -0.76], [0.085, 0.053, 0.042], 0.03, M.PAINT, { only })
    block(g, [s * 0.815, 0.94, -0.77], [0.05, 0.016, 0.025], 0.012, M.BLACK)
    quad(
      g,
      [s * 0.905 - 0.066, 0.944, -0.716],
      [s * 0.905 + 0.066, 0.944, -0.716],
      [s * 0.905 + 0.066, 1.026, -0.716],
      [s * 0.905 - 0.066, 1.026, -0.716],
      M.CHROME,
      { w: 1, face: [-s * 0.4, 0.05, 0.91] },
    )
  }
  line(g, on.back, [
    [-0.62, 0.565],
    [0.62, 0.565],
  ])
  line(g, on.top, [
    [-0.69, -2.06],
    [0.69, -2.06],
  ])
  patch(g, on.back, 0, 0.825, 0.2, 0.014, { nu: 6, nv: 1, lift: 0.01, rim: 0.01, mat: M.BLACK })
  tube(g, [0.28, 0.96, 2.125], [-0.1, 1.05, 2.08], 0.008, 0.005, M.BLACK, { n: 6 })
  for (const y of [0.595, 0.62, 0.645])
    line(
      g,
      on.nose,
      [
        [-0.375, y],
        [0.375, y],
      ],
      { width: 0.007, mat: M.CHROME, high: 0.008, lift: 0.002, step: 0.1 },
    )
  plate(g, on.nose, 0, 0.47, fine, { turn: -1, lift: 0.075, rim: 0.065, w: 0 })
  patch(g, on.top, 0, -1.15, 0.6, 0.035, { turn: -1, nu: 12, lift: 0.002, mat: M.BLACK })
  for (const x of [-0.14, 0.4]) tube(g, [x, 0.9, -1.15], [x - 0.42, 0.93, -1.03], 0.008, 0.005, M.BLACK, { n: 6 })
  inside(g, { seat: 0.35, row: 0.14, y: 1.01, rear: 0.92, dash: [0.93, -0.64], mirror: [1.29, -0.36], passenger: 3 })
  // what a firm's car has in the back
  for (const [x, y, z, a, b, c] of [
    [-0.28, 1.0, 1.55, 0.24, 0.17, 0.3],
    [0.3, 0.94, 1.5, 0.2, 0.12, 0.34],
    [0.24, 1.12, 1.62, 0.16, 0.08, 0.2],
  ])
    block(g, [x, y, z], [a, b, c], 0.01, M.CLOTH, { col: [0.2, 0.14, 0.08], only: 1, e: 1 })
  return settle(g, { cell: 0.085 }).build()
}

// ---------------------------------------------------------------- the small truck: a cab over the wheels, and a bed with boards that fold down
// 1 has a tarpaulin over its load, 2 brings a bar its bottles, 3 is a small box that is full of parcels
export function light(fine) {
  const g = new Geo(),
    W = 0.845,
    BED = 0.8, // how high the bed is
    BACK = 2.3,
    BEGIN = -0.98, // where it begins, behind the cab
    flat = (x0, x1, y0, y1, z, mat, q = {}) => quad(g, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], mat, q),
    // a flat piece on the right or on the left side
    wall = (s, z0, z1, y0, y1, x, mat, q = {}) =>
      quad(
        g,
        [s * x, y0, s > 0 ? z1 : z0],
        [s * x, y0, s > 0 ? z0 : z1],
        [s * x, y1, s > 0 ? z0 : z1],
        [s * x, y1, s > 0 ? z1 : z0],
        mat,
        q,
      )
  // the frame, the wheels, a bar at the back with the lamps on it
  for (const s of [-1, 1]) {
    box(g, s * 0.3, s * 0.38, 0.5, 0.74, -1.9, 2.24, M.BLACK)
    wheel(g, s * 0.79, 1.24, 0.34, 0.2, 'steel', fine)
    wheel(g, s * 0.77, -1.5, 0.34, 0.2, 'steel', fine)
    for (const [x, kind] of [
      [0.72, 1],
      [0.61, 0],
      [0.5, 2],
    ])
      flat(s * x - 0.05, s * x + 0.05, 0.585, 0.685, 2.302, M.LENS, { z: kind, w: 0.95 })
  }
  box(g, -0.8, 0.8, 0.56, 0.71, 2.22, 2.296, M.BLACK)
  flat(-0.165, 0.165, 0.545, 0.71, 2.306, M.PLATE, { uv: uvOf('p0', 0.5), w: 0.63 })
  // the bed
  box(g, -W, W, BED - 0.07, BED, BEGIN, BACK, M.BLACK)
  const boards = [1, 2]
  for (const only of boards) {
    for (const s of [-1, 1]) {
      box(g, s * (W - 0.035), s * W, BED - 0.03, BED + 0.34, BEGIN, BACK, M.PAINT, { only })
      if (fine)
        for (let z = BEGIN + 0.35; z < BACK; z += 0.55)
          box(g, s * W, s * (W + 0.012), BED - 0.02, BED + 0.33, z - 0.03, z + 0.03, M.PAINT, { only })
    }
    box(g, -W, W, BED - 0.03, BED + 0.34, BACK - 0.035, BACK, M.PAINT, { only })
    // a frame behind the cab keeps the load out of it
    for (const y of [1.2, 1.55, 1.88]) box(g, -0.78, 0.78, y - 0.02, y + 0.02, BEGIN - 0.03, BEGIN + 0.01, M.BLACK, { only })
    for (const x of [-0.78, -0.26, 0.26, 0.78]) box(g, x - 0.018, x + 0.018, BED, 1.9, BEGIN - 0.03, BEGIN + 0.01, M.BLACK, { only })
  }
  // the tarpaulin: hung over what it hides, and tied down
  {
    const n = fine ? 14 : 5,
      m = fine ? 16 : 6,
      lump = (x, z) => 0.62 + 0.13 * Math.sin(z * 2.1 + 1.2) + 0.08 * Math.sin(x * 4.4 + z * 3.3) + 0.03 * Math.sin(z * 9.3 - x * 5)
    loft(
      g,
      range(m, (k) => {
        const z = lerp(BEGIN + 0.08, BACK - 0.06, k),
          end = Math.min(1, 5.2 * Math.min(k, 1 - k) + 0.04) ** 0.6
        return range(n, (q) => {
          const a = (q * 2 - 1) * 1.2,
            x = Math.max(-1, Math.min(1, a)) * 0.79,
            top = BED + 0.24 + (lump(x, z) - 0.12) * end
          return [x + Math.sign(a) * 0.02 * Math.sin(z * 13), lerp(top, BED + 0.2, Math.max(0, Math.abs(a) - 1) / 0.2), z]
        })
      }).reverse(),
      M.CLOTH,
      { col: [0.03, 0.12, 0.2], only: 1 },
    )
  }
  // crates full of bottles, four high
  for (let i = 0; i < 6; i++)
    for (let k = 0; k < 4; k++)
      for (let h = 0; h < (fine ? 4 : 1); h++) {
        const x = -0.585 + k * 0.39,
          z = BEGIN + 0.33 + i * 0.5,
          tall = i > 3 && k > 1 ? 2 : 4,
          col = (i * 3 + k * 5) % 7 < 4 ? [0.62, 0.36, 0.02] : [0.45, 0.035, 0.02]
        if (fine && h >= tall) continue
        const y = BED + h * 0.3,
          high = fine ? 0.28 : 0.3 * tall - 0.02
        box(g, x - 0.18, x + 0.18, y, y + high, z - 0.23, z + 0.23, M.CLOTH, { col, only: 2 })
        if (fine)
          for (const s of [-1, 1])
            box(g, x + s * 0.182 - 0.002, x + s * 0.182 + 0.002, y + 0.17, y + 0.23, z - 0.08, z + 0.08, M.WELL, { only: 2 })
      }
  // the box
  block(g, [0, 1.6, (BEGIN + BACK) / 2], [0.86, 0.79, (BACK - BEGIN) / 2], 0.03, M.BOX, { only: 3, e: fine ? 3 : 1 })
  flat(-0.006, 0.006, 0.86, 2.34, BACK + 0.003, M.WELL, { only: 3 })
  for (const s of [-1, 1]) {
    wall(s, -0.2, 1.6, 1.62, 2.07, 0.864, M.PRINT, { uv: uvOf('firm'), col: [0.03, 0.05, 0.22], only: 3 })
    wall(s, -0.55, 0.35, BED + 0.08, BED + 0.27, W + 0.004, M.PRINT, { uv: uvOf('wine'), col: [0.25, 0.02, 0.02], only: 2 })
    if (fine)
      for (const x of [0.12, 0.6])
        tube(g, [s * x, 0.88, BACK + 0.02], [s * x, 2.32, BACK + 0.02], 0.011, 0.011, M.CHROME, { n: 6, only: 3 })
  }
  // the cab
  const cab = new Geo()
  block(cab, [0, 1.22, -1.66], [0.82, 0.76, 0.64], 0.11, M.PAINT, { e: fine ? 4 : 2, lean: 0.045 })
  const at = touch(cab)
  g.i.push(...cab.i.map((k) => k + g.z.length))
  for (const k of ['p', 'n', 'u', 'd', 'c', 'z']) for (const v of cab[k]) g[k].push(v)
  for (const [w, h, mat, lift] of [
    [0.74, 0.31, M.BLACK, 0.003],
    [0.7, 0.275, M.GLASS, 0.006],
  ])
    patch(g, at.nose, 0, 1.56, w, h, { turn: -1, nu: fine ? 12 : 2, nv: fine ? 5 : 1, round: 0.12, lift, mat })
  for (const s of [-1, 1]) {
    for (const [w, h, mat, lift] of [
      [0.4, 0.28, M.BLACK, 0.003],
      [0.365, 0.245, M.GLASS, 0.006],
    ])
      patch(g, at.side(s), -1.68, 1.57, w, h, { turn: -s, nu: fine ? 6 : 1, nv: fine ? 4 : 1, round: 0.1, lift, skew: 0.12, mat })
    eye(g, at.nose, s * 0.55, 0.78, 0.125, 0.07, fine)
    lens(g, at.nose, s * 0.72, 0.78, 0.03, 0.066, 1, fine, { turn: -1, nu: fine ? 3 : 1 })
    // over the front wheel
    const R = range(fine ? 12 : 5, (k) => {
      const q = k * Math.PI
      return [s * 0.826, Math.max(0.46, 0.34 + Math.sin(q) * 0.43), -1.5 + Math.cos(q) * 0.43]
    })
    loft(g, s > 0 ? [R.map(([x, , z]) => [x, 0.46, z]), R] : [R, R.map(([x, , z]) => [x, 0.46, z])], M.WELL)
  }
  patch(g, at.nose, 0, 0.78, 0.4, 0.07, { turn: -1, nu: fine ? 10 : 2, nv: fine ? 3 : 1, lift: 0.004, mat: M.BLACK, w: 1 })
  block(g, [0, 0.52, -2.27], [0.82, 0.095, 0.07], 0.03, M.BLACK, { e: fine ? 3 : 1 })
  if (!fine) return settle(g, { cell: 0.09, reach: 0.7 }).build()

  for (const s of [-1, 1]) {
    line(g, at.side(s), [
      [-2.12, 1.88],
      [-2.16, 1.24],
      [-2.05, 0.86],
    ])
    line(g, at.side(s), [
      [-1.24, 0.86],
      [-1.2, 1.88],
    ])
    patch(g, at.side(s), -1.34, 1.18, 0.065, 0.016, { turn: -s, round: 0.4, lift: 0.013, rim: 0.013, nv: 2, mat: M.BLACK })
    tube(g, [s * 0.8, 1.72, -2.18], [s * 0.98, 1.68, -2.26], 0.011, 0.011, M.BLACK, { n: 6 })
    tube(g, [s * 0.8, 1.34, -2.2], [s * 0.98, 1.38, -2.26], 0.011, 0.011, M.BLACK, { n: 6 })
    block(g, [s * 0.985, 1.53, -2.25], [0.075, 0.13, 0.03], 0.026, M.BLACK)
    quad(
      g,
      [s * 0.985 - 0.06, 1.42, -2.217],
      [s * 0.985 + 0.06, 1.42, -2.217],
      [s * 0.985 + 0.06, 1.64, -2.217],
      [s * 0.985 - 0.06, 1.64, -2.217],
      M.CHROME,
      { w: 1, face: [-s * 0.4, 0.05, 0.91] },
    )
    quad(g, [s * 0.62, 0.13, 1.66], [s * 0.9, 0.13, 1.66], [s * 0.9, 0.52, 1.64], [s * 0.62, 0.52, 1.64], M.BLACK)
  }
  for (const y of [0.75, 0.78, 0.81])
    line(
      g,
      at.nose,
      [
        [-0.38, y],
        [0.38, y],
      ],
      { width: 0.009, mat: M.CHROME, lift: 0.006, high: 0.01, step: 0.2 },
    )
  quad(g, [0.165, 0.45, -2.35], [-0.165, 0.45, -2.35], [-0.165, 0.6, -2.35], [0.165, 0.6, -2.35], M.PLATE, { uv: uvOf('p0', 0.5) })
  for (const x of [-0.36, 0.2]) tube(g, [x, 1.29, -2.31], [x + 0.32, 1.4, -2.3], 0.009, 0.006, M.BLACK, { n: 6 })
  block(g, [-0.62, 0.56, -0.3], [0.17, 0.14, 0.32], 0.03, M.BLACK)
  block(g, [0.62, 0.56, -0.2], [0.16, 0.15, 0.2], 0.03, M.BLACK)
  return settle(g, { cell: 0.085, reach: 0.9 }).build()
}

// ---------------------------------------------------------------- the bus
// 1 goes through town to the station, 2 out to the mountains. After dark one looks into it from far away: it is the only car with its lights on.
export function bus(fine) {
  const g = new Geo(),
    W = 1.2,
    TAIL = 5.2,
    NOSE = -5.2,
    SILL = 1.22, // from here on it is glass
    TOP = 2.3,
    R = 0.2, // the corners
    // Once round it, from the middle of the nose down the left side: [x, z, what is there]. A window is what lies between two posts.
    left = [
      [-4.98, -4.1, 'door'],
      [-4.0, -3.05, 'pane'],
      [-2.95, -1.7, 'pane'],
      [-1.6, -0.35, 'door'],
      [-0.25, 1.0, 'pane'],
      [1.1, 2.35, 'pane'],
      [2.45, 3.7, 'pane'],
      [3.8, 4.95, 'pane'],
    ],
    right = left.map(([a, b, k], i) => [a, b, i ? 'pane' : k === 'door' ? 'pane' : k]),
    path = [],
    go = (x, z, what) => path.push({ x, z, what }),
    corner = (s, z, up) => {
      const n = fine ? 5 : 2
      for (let k = 1; k < n; k++) {
        const q = ((up ? 1 - k / n : k / n) * Math.PI) / 2
        go(s * (W - R + R * Math.sin(q)), z + (z < 0 ? R - R * Math.cos(q) : -R + R * Math.cos(q)), 'post')
      }
    },
    split = (a, b, what) => {
      go(...a, what)
      const n = fine ? 3 : 1
      for (let k = 1; k < n; k++) go(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), what)
    }
  split([0, NOSE], [-0.98, NOSE], 'front')
  go(-0.98, NOSE, 'post')
  go(-(W - R), NOSE, 'post')
  corner(-1, NOSE, false)
  for (const [a, b, what] of left) {
    go(-W, a, what)
    go(-W, b, 'post')
  }
  corner(-1, TAIL, true)
  go(-(W - R), TAIL, 'post')
  split([-0.92, TAIL], [0.92, TAIL], 'back')
  go(0.92, TAIL, 'post')
  go(W - R, TAIL, 'post')
  corner(1, TAIL, false)
  for (const [a, b, what] of right.slice().reverse()) {
    go(W, b, what)
    go(W, a, 'post')
  }
  corner(1, NOSE, true)
  go(W - R, NOSE, 'post')
  split([0.98, NOSE], [0, NOSE], 'front')
  go(0, NOSE, 'front')
  // and up: how high, and how far in from the side
  const up = [
      [0.36, 0.03],
      [0.42, 0],
      [0.56, 0],
      [0.98, 0],
      [SILL, 0],
      [1.5, 0.004],
      [TOP, 0.03],
      [2.62, 0.05],
      [2.8, 0.1],
      [2.92, 0.2],
      [2.99, 0.36],
      [3.03, 0.62],
      [3.05, 1.0],
    ],
    glass = ([y0, , y1], what) =>
      what === 'door'
        ? y0 >= 0.56 && y1 <= TOP
        : what === 'front'
          ? y0 >= 0.98 && y1 <= TOP
          : what === 'back'
            ? y0 >= 1.5 && y1 <= TOP
            : what === 'pane' && y0 >= SILL && y1 <= TOP,
    rings = up.map(([y, d]) =>
      path.map(({ x, z }) => {
        return [x * (1 - d / W), y, z * (1 - d / TAIL)]
      }),
    )
  loft(g, rings, (i, j) => (glass([up[i][0], 0, up[i + 1][0]], path[j].what) ? M.GLASS : M.PAINT), { wrap: true, z: 0.5 })
  quad(g, [-0.2, 3.05, 4.2], [0.2, 3.05, 4.2], [0.2, 3.05, -4.2], [-0.2, 3.05, -4.2], M.PAINT)
  // frames of rubber round the glass
  const flat = (x0, x1, y0, y1, z, mat, q = {}) => quad(g, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], mat, q),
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
    ahead = (x0, x1, y0, y1, z, mat, q = {}) => quad(g, [x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], mat, q)
  for (const [s, list] of [
    [-1, left],
    [1, right],
  ])
    for (const [a, b, what] of list) {
      const y0 = what === 'door' ? 0.56 : SILL
      wall(s, a, b, y0 - 0.03, y0 + 0.02, W + 0.004, M.BLACK)
      wall(s, a, b, TOP - 0.02, TOP + 0.03, W - 0.026, M.BLACK)
      if (what === 'door') wall(s, (a + b) / 2 - 0.025, (a + b) / 2 + 0.025, y0, TOP, W + 0.003, M.BLACK)
      else if (fine) wall(s, a, b, 1.86, 1.89, W - 0.006, M.BLACK)
    }

  // two stripes along it: straight ones in town, and on the way to the mountains they climb
  const strip = { uv: uvOf('white', 4) }
  for (const s of [-1, 1]) {
    for (const [y0, y1, col] of [
      [0.94, 1.08, [0.42, 0.03, 0.025]],
      [0.84, 0.89, [0.42, 0.03, 0.025]],
    ]) {
      wall(s, NOSE + R, s < 0 ? -4.98 : TAIL - R, y0, y1, W + 0.005, M.PRINT, { ...strip, col, only: 1 })
      if (s < 0)
        for (const [a, b] of [
          [-4.1, -1.6],
          [-0.35, TAIL - R],
        ])
          wall(s, a, b, y0, y1, W + 0.005, M.PRINT, { ...strip, col, only: 1 })
    }
    for (const [k, col] of [
      [0, [0.02, 0.1, 0.32]],
      [0.17, [0.03, 0.3, 0.34]],
    ])
      quad(
        g,
        ...[
          [s * (W + 0.005), 0.5 + k, s > 0 ? 4.9 : -0.3],
          [s * (W + 0.005), 0.5 + k, s > 0 ? -0.3 : 4.9],
          [s * (W + 0.005), 0.64 + k, s > 0 ? -0.3 : 4.9],
          [s * (W + 0.005), 0.64 + k, s > 0 ? 4.9 : -0.3],
        ],
        M.PRINT,
        { ...strip, col, only: 2 },
      )
  }
  ahead(-0.98, 0.98, 0.84, 0.94, NOSE - 0.004, M.PRINT, { ...strip, col: [0.42, 0.03, 0.025], only: 1 })
  // where it goes, over the windscreen, beside the door and at the back
  for (const [n, only] of [
    ['route', 1],
    ['resort', 2],
  ]) {
    const lit = { uv: uvOf(n), only, z: 90 }
    quad(g, [0.66, 2.33, NOSE + 0.022], [-0.66, 2.33, NOSE + 0.022], [-0.66, 2.66, NOSE + 0.045], [0.66, 2.66, NOSE + 0.045], M.BLACK, {
      only,
    })
    quad(g, [0.6, 2.36, NOSE + 0.016], [-0.6, 2.36, NOSE + 0.016], [-0.6, 2.63, NOSE + 0.036], [0.6, 2.63, NOSE + 0.036], M.LANTERN, lit)
    quad(
      g,
      [-0.42, 2.36, TAIL - 0.018],
      [0.42, 2.36, TAIL - 0.018],
      [0.42, 2.58, TAIL - 0.034],
      [-0.42, 2.58, TAIL - 0.034],
      M.LANTERN,
      lit,
    )
    wall(-1, -3.95, -3.1, 1.92, 2.16, W + 0.001, M.LANTERN, lit)
  }

  // What is inside: a floor, a ceiling with its tubes, seats, and people on their way home. The tubes light all of it, so each thing gives back what
  // they throw on it: its colour, times this.
  const in_ = (col) => ({ z: 32, col }),
    // (from far away a box will do)
    lump = ([x, y, z], [a, b, c], r, o) =>
      fine ? block(g, [x, y, z], [a, b, c], r, M.MARK, o) : box(g, x - a, x + a, y - b, y + b, z - c, z + c, M.MARK, o)
  quad(g, [-1.1, 0.74, 5.0], [1.1, 0.74, 5.0], [1.1, 0.74, -5.0], [-1.1, 0.74, -5.0], M.MARK, in_([0.06, 0.06, 0.065]))
  quad(g, [1.08, 2.6, 5.0], [-1.08, 2.6, 5.0], [-1.08, 2.6, -4.6], [1.08, 2.6, -4.6], M.MARK, in_([0.5, 0.48, 0.42]))
  for (const s of [-1, 1]) {
    // (the inner sides of the walls, below the windows and above them)
    for (const [y0, y1] of [
      [0.74, SILL - 0.02],
      [TOP + 0.02, 2.6],
    ])
      wall(-s, -4.9, 5.0, y0, y1, -1.12, M.MARK, in_([0.42, 0.4, 0.33]))
    for (let z = -3.7; z < 4.6; z += 1.45)
      box(g, s * 0.5 - 0.03, s * 0.5 + 0.03, 2.55, 2.59, z - 0.55, z + 0.55, M.MARK, { z: 2600, col: [0.92, 1, 0.94] })
  }
  ahead(-1.0, 1.0, 0.74, 1.46, 5.0, M.MARK, in_([0.42, 0.4, 0.33]))
  const body_ = (x, y, z, col, cap) => {
    ball(g, [x, y, z], [0.085, 0.115, 0.1], M.MARK, { ...in_([0.02, 0.017, 0.015]), n: fine ? 7 : 3 })
    lump([x, y - 0.22, z + 0.02], [0.2, 0.12, 0.1], 0.08, in_(col))
    if (cap) lump([x, y + 0.1, z - 0.03], [0.11, 0.035, 0.13], 0.03, in_(cap))
  }
  let n = 0
  for (let z = -2.6; z < 4.7; z += 0.86)
    for (const s of [-1, 1]) {
      n++
      if (s < 0 && z > -1.75 && z < -0.3) continue // (there is the door)
      lump([s * 0.74, 1.12, z], [0.36, 0.36, 0.05], 0.05, { ...in_([0.045, 0.08, 0.15]), lean: 0.06 })
      for (const x of [0.55, 0.92])
        if ((n * 7 + Math.round(x * 10) * 3) % 5 < 3)
          body_(
            s * x,
            1.56,
            z - 0.16,
            [
              [0.05, 0.052, 0.06],
              [0.3, 0.29, 0.26],
              [0.2, 0.07, 0.06],
            ][n % 3],
          )
    }
  // two who stand, and whoever drives it, in a cap
  body_(-0.3, 1.94, 0.35, [0.06, 0.065, 0.08])
  body_(0.32, 1.88, 1.5, [0.3, 0.26, 0.2])
  body_(0.6, 1.72, -4.1, [0.04, 0.05, 0.1], [0.03, 0.035, 0.07])
  if (fine)
    for (const [x, z] of [
      [-0.34, -4.3],
      [-0.34, -0.3],
      [-0.34, -1.7],
      [0.34, 0.6],
      [0.34, 2.6],
    ])
      tube(g, [x, 0.74, z], [x, 2.58, z], 0.016, 0.016, M.CHROME, { n: 6 })

  // lamps, plates, bumpers, wheels
  for (const s of [-1, 1]) {
    const y = 0.78
    ahead(...(s > 0 ? [0.5, 0.92] : [-0.92, -0.5]), y - 0.09, y + 0.09, NOSE - 0.006, M.BLACK)
    ahead(...(s > 0 ? [0.53, 0.77] : [-0.77, -0.53]), y - 0.075, y + 0.075, NOSE - 0.01, M.HEAD, { col: [1, 0.94, 0.8], face: [0, 0, -1] })
    ahead(...(s > 0 ? [0.8, 0.9] : [-0.9, -0.8]), y - 0.075, y + 0.075, NOSE - 0.01, M.LENS, { z: 1, w: 0.7 })
    for (const [h, kind] of [
      [1.16, 1],
      [1.0, 0],
      [0.84, 2],
    ])
      flat(s * 0.9 - 0.07, s * 0.9 + 0.07, h - 0.07, h + 0.07, TAIL + 0.008, M.LENS, { z: kind, w: 1 })
    for (const z of [2.45, -2.85]) {
      wheel(g, s * 1.14, z, 0.47, 0.26, 'truck', fine)
      const A = range(fine ? 14 : 6, (k) => {
        const q = k * Math.PI
        return [s * (W + 0.006), Math.max(0.37, 0.46 + Math.sin(q) * 0.56), z + Math.cos(q) * 0.56]
      })
      loft(g, s > 0 ? [A.map(([x, , c]) => [x, 0.37, c]), A] : [A, A.map(([x, , c]) => [x, 0.37, c])], M.WELL)
    }
    box(g, s * 0.62, s * 0.7, 3.0, 3.04, NOSE + 0.42, NOSE + 0.5, M.MARK, { z: 380, col: [1, 0.55, 0.1] })
    box(g, s * 0.82, s * 0.9, 2.9, 2.94, TAIL - 0.3, TAIL - 0.22, M.MARK, { z: 380, col: [1, 0.08, 0.04] })
  }
  block(g, [0, 0.47, NOSE - 0.03], [1.17, 0.12, 0.06], 0.04, M.BLACK, { e: fine ? 3 : 1 })
  block(g, [0, 0.47, TAIL + 0.02], [1.17, 0.12, 0.06], 0.04, M.BLACK, { e: fine ? 3 : 1 })
  flat(-0.22, 0.22, 0.72, 0.94, TAIL + 0.01, M.PLATE, { uv: uvOf('p3', 0.5), w: 0.83 })
  ahead(-0.22, 0.22, 0.6, 0.82, NOSE - 0.012, M.PLATE, { uv: uvOf('p3', 0.5) })
  // the grille of the engine at the back, wipers, mirrors on their arms
  for (let k = 0; k < (fine ? 7 : 3); k++)
    flat(-0.62, 0.62, 1.04 + k * (fine ? 0.045 : 0.1), 1.066 + k * (fine ? 0.045 : 0.1), TAIL + 0.005, M.WELL)
  for (const s of [-1, 1]) {
    const x = s * 1.42
    tube(g, [s * 1.05, 2.42, NOSE + 0.12], [x, 2.3, NOSE - 0.24], 0.018, 0.018, M.BLACK, { n: fine ? 6 : 3 })
    block(g, [x, 2.06, NOSE - 0.24], [0.1, 0.2, 0.04], 0.035, M.BLACK, { e: fine ? 3 : 1 })
    quad(
      g,
      [x - 0.08, 1.89, NOSE - 0.196],
      [x + 0.08, 1.89, NOSE - 0.196],
      [x + 0.08, 2.23, NOSE - 0.196],
      [x - 0.08, 2.23, NOSE - 0.196],
      M.CHROME,
      {
        w: 1,
        face: [-s * 0.3, 0.02, 0.95],
      },
    )
  }
  if (fine) for (const x of [-0.7, 0.1]) tube(g, [x, 1.02, NOSE - 0.02], [x + 0.55, 1.2, NOSE - 0.02], 0.012, 0.008, M.BLACK, { n: 6 })
  return settle(g, { cell: 0.12, reach: 1.1 }).build()
}
