import { Geo } from './world.js'
import { uvOf } from './atlas.js'
import { M, lerp, range, curve, loft, box, block, ball, tube, pipe, turned, settle } from './shapes.js'
import { surroundings } from './cars.js'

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
  g.quad(
    [xc - 0.175, 0.84, -0.54],
    [xc + 0.175, 0.84, -0.54],
    [xc + 0.17, 1.03, -0.58],
    [xc - 0.17, 1.03, -0.58],
    [0, 0, 1, 1],
    [51, 0, 0, 0],
  )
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
  // the dashboard was measured against film as it is, so only the rest gets its corners darkened
  const dash = g.z.length
  doors(g)
  surroundings(g, [0.115, 0.125, 0.15])
  const ahead = g.i.length
  seats(g)
  driver(g, xc)
  settle(g, { from: dash, thin: true, reach: 0.6 })
  // what is in front of the camera, and what only shows when you turn your head
  return [g.build(0, ahead), g.build(ahead)]
}

const CLOTH = 54,
  GLOSS = 59,
  FLAT = 51,
  trim = { col: [0.017, 0.017, 0.019] },
  soft = { col: [0.034, 0.035, 0.042] },
  black = { col: [0.008, 0.008, 0.009] },
  lining = { col: [0.05, 0.049, 0.046] },
  // the window sills draw in towards the back
  belt = curve([
    [-1.05, 0.765],
    [0.9, 0.762],
    [1.52, 0.67],
  ]),
  sheet = (g, a, b, c, d, mat, o, n = 8, m = 3) =>
    loft(
      g,
      range(m, (v) => range(n, (u) => [0, 1, 2].map((k) => lerp(lerp(a[k], b[k], u), lerp(d[k], c[k], u), v)))),
      mat,
      o,
    ),
  roof = (g, z0, z1) =>
    loft(
      g,
      range(6, (e) => {
        const z = lerp(z0, z1, e),
          k = (z + 0.365) / 1.235
        return range(10, (u) => [
          lerp(-0.61, 0.61, u) * (1 - 0.17 * k * k),
          1.276 + 0.026 * (1 - (2 * u - 1) ** 2) * Math.sin(0.25 + k * 2.6),
          z,
        ])
      }),
      CLOTH,
      lining,
    )

const doors = (g) => {
  // padded along the top, hollow in the middle, an armrest with its switches, a loudspeaker by your feet
  const card = curve([
    [0.24, 0.0],
    [0.4, -0.012],
    [0.5, -0.03],
    [0.56, -0.052],
    [0.6, -0.05],
    [0.63, -0.012],
    [0.72, -0.006],
    [0.84, -0.022],
    [0.9, 0.0],
  ])
  for (const s of [-1, 1]) {
    tube(g, [s * 0.755, 0.86, -1.03], [s * 0.6, 1.275, -0.36], 0.034, 0.036, FLAT)
    pipe(
      g,
      range(3, (k) => [s * 0.6, 1.275 + 0.015 * k, lerp(-0.36, 0.45, k)]),
      0.035,
      FLAT,
    )
    loft(
      g,
      range(16, (v) =>
        range(10, (u) => [s * (belt(lerp(-1.05, 0.44, u)) + card(lerp(0.24, 0.9, v))), lerp(0.24, 0.9, v), lerp(-1.05, 0.44, u)]),
      ),
      CLOTH,
      trim,
    )
    tube(g, [s * 0.755, 0.9, -1.0], [s * 0.755, 0.9, 1.0], 0.03, 0.03, 50)
    block(g, [s * 0.7, 0.602, -0.16], [0.045, 0.022, 0.27], 0.018, CLOTH, soft)
    for (const z of [-0.36, -0.31]) block(g, [s * 0.692, 0.628, z], [0.014, 0.006, 0.016], 0.004, GLOSS, { col: [0.02, 0.02, 0.02] })
    block(g, [s * 0.742, 0.745, -0.34], [0.012, 0.014, 0.05], 0.009, M.CHROME)
    sheet(g, [s * 0.746, 0.68, -0.86], [s * 0.746, 0.68, 0.34], [s * 0.742, 0.83, 0.34], [s * 0.742, 0.83, -0.86], CLOTH, soft)
    turned(
      g,
      [
        [0.085, 0.0],
        [0.082, 0.014],
        [0.066, 0.016],
        [0.05, 0.004],
        [0.001, 0.01],
      ],
      [s * 0.752, 0.4, -0.74],
      CLOTH,
      { s: -s, n: 24, ...black },
    )
    // a visor, folded up
    block(g, [s * 0.32, 1.262, -0.265], [0.19, 0.007, 0.065], 0.006, CLOTH, lining)
  }
  tube(g, [-0.6, 1.272, -0.365], [0.6, 1.272, -0.365], 0.022, 0.022, FLAT)
  roof(g, -0.365, 0.1)
  sheet(g, [-0.76, 0.24, -1.05], [0.76, 0.24, -1.05], [0.76, 0.24, 1.03], [-0.76, 0.24, 1.03], CLOTH, black)
  // the tunnel with its two levers
  block(g, [0, 0.4, -0.05], [0.085, 0.16, 0.6], 0.04, CLOTH, trim)
  tube(g, [0, 0.55, -0.2], [0.004, 0.69, -0.215], 0.007, 0.006, M.CHROME)
  ball(g, [0.004, 0.705, -0.216], [0.023, 0.023, 0.023], GLOSS, { col: [0.015, 0.015, 0.016] })
  tube(g, [0.045, 0.57, 0.22], [0.045, 0.64, 0.0], 0.013, 0.015, CLOTH, black)
}

const seats = (g) => {
  for (const s of [-1, 1]) {
    pipe(
      g,
      range(5, (k) => [s * lerp(0.6, 0.5, k ** 1.5), 1.29 - 0.02 * k * k, lerp(0.45, 0.86, k)]),
      0.035,
      FLAT,
    )
    // the pillar behind the door, the belt that hangs from it, the panel beside the back seat
    pipe(
      g,
      range(5, (k) => [s * lerp(0.752, 0.605, k ** 1.15), lerp(0.88, 1.28, k), lerp(0.45, 0.41, k)]),
      0.05,
      FLAT,
    )
    loft(
      g,
      range(6, (k) => [-1, 1].map((e) => [s * lerp(0.6, 0.66, k), lerp(1.16, 0.42, k), lerp(0.37, 0.33, k) + e * 0.023])),
      CLOTH,
      { col: [0.022, 0.022, 0.023] },
    )
    block(g, [s * 0.602, 1.165, 0.375], [0.012, 0.03, 0.036], 0.01, CLOTH, black)
    loft(
      g,
      range(6, (v) => range(8, (u) => [s * (belt(lerp(0.44, 1.5, u)) - 0.02 * Math.sin(v * 3)), lerp(0.24, 0.905, v), lerp(0.44, 1.5, u)])),
      CLOTH,
      trim,
    )
    sheet(g, [s * 0.76, 0.9, 1.0], [s * 0.67, 0.93, 1.54], [s * 0.505, 1.268, 0.86], [s * 0.6, 1.282, 0.72], CLOTH, trim, 6, 5)
    pipe(
      g,
      [
        [s * 0.67, 0.93, 1.55],
        [s * 0.6, 1.09, 1.23],
        [s * 0.505, 1.268, 0.86],
      ],
      0.02,
      FLAT,
    )
    // seats with bolsters, the way anybody who drives like this would have them
    const x = s * 0.375,
      z = 0.3
    block(g, [x, 0.745, z + 0.045], [0.2, 0.29, 0.05], 0.045, CLOTH, { ...soft, lean: 0.075 })
    for (const e of [-1, 1]) {
      block(g, [x + e * 0.215, 0.7, z + 0.005], [0.045, 0.22, 0.075], 0.04, CLOTH, { ...trim, lean: 0.06 })
      block(g, [x + e * 0.215, 0.44, z - 0.27], [0.045, 0.07, 0.24], 0.04, CLOTH, trim)
      tube(g, [x + e * 0.05, 1.01, z + 0.125], [x + e * 0.05, 1.07, z + 0.135], 0.006, 0.006, M.CHROME)
    }
    block(g, [x, 0.4, z - 0.25], [0.2, 0.07, 0.27], 0.05, CLOTH, soft)
    block(g, [x, 1.112, z + 0.14], [0.115, 0.06, 0.036], 0.032, CLOTH, { ...soft, lean: 0.012 })
    // the back seat, and behind it a loudspeaker in the shelf
    block(g, [s * 0.31, 0.71, 0.98], [0.29, 0.21, 0.06], 0.055, CLOTH, { ...soft, lean: 0.07 })
    turned(
      g,
      [
        [0.1, -0.02],
        [0.098, 0.02],
        [0.08, 0.024],
        [0.06, 0.008],
        [0.001, 0.014],
      ],
      [s * 0.44, 0.925, 1.24],
      CLOTH,
      { along: 'y', n: 24, ...black },
    )
  }
  roof(g, 0.1, 0.87)
  tube(g, [-0.51, 1.268, 0.86], [0.51, 1.268, 0.86], 0.02, 0.02, FLAT)
  block(g, [0, 0.42, 0.72], [0.6, 0.09, 0.25], 0.07, CLOTH, soft)
  sheet(g, [-0.76, 0.24, 1.03], [0.76, 0.24, 1.03], [0.76, 0.93, 1.05], [-0.76, 0.93, 1.05], CLOTH, black)
  sheet(g, [-0.7, 0.925, 1.02], [0.7, 0.925, 1.02], [0.66, 0.93, 1.56], [-0.66, 0.93, 1.56], CLOTH, trim)
  // a box of tissues, as in every car in Japan
  block(g, [-0.14, 0.968, 1.2], [0.118, 0.034, 0.056], 0.008, CLOTH, { col: [0.2, 0.13, 0.12] })
  block(g, [0, 0.965, 1.46], [0.17, 0.02, 0.022], 0.008, CLOTH, black)
  tube(g, [-0.68, 0.935, 1.56], [0.68, 0.935, 1.56], 0.018, 0.018, FLAT)
  // the wires that keep the rear screen clear
  for (let i = 1; i < 13; i++) {
    const v = i / 13,
      w = lerp(0.63, 0.47, v),
      at = (u, e) => [
        lerp(-w, w, u),
        lerp(0.945, 1.262, v) + 0.012 * Math.sin(v * 3) + e,
        lerp(1.555, 0.87, v) + 0.045 * (1 - (2 * u - 1) ** 2) + e * 2,
      ]
    loft(
      g,
      [-0.0006, 0.0006].map((e) => range(10, (u) => at(u, e))),
      CLOTH,
      { col: [0.05, 0.022, 0.012] },
    )
  }
}

// The driver: a jacket and a closed helmet, never a face.
const driver = (g, x) => {
  const cloth = { col: [0.026, 0.028, 0.038] },
    ring = (cx, cy, cz, rx, rz, n = 18, fold = 0) =>
      range(n, (k) => {
        const q = -k * Math.PI * 2,
          r = 1 + fold * Math.sin(q * 5 + cy * 31) * Math.sin(cy * 47 + q)
        return [cx + Math.cos(q) * rx * r, cy, cz + Math.sin(q) * rz * r]
      })
  loft(
    g,
    [
      [0.42, 0.175, 0.13, 0.05],
      [0.52, 0.18, 0.135, 0.09],
      [0.62, 0.185, 0.13, 0.12],
      [0.72, 0.2, 0.128, 0.145],
      [0.8, 0.215, 0.122, 0.16],
      [0.87, 0.218, 0.108, 0.168],
      [0.915, 0.19, 0.095, 0.172],
      [0.95, 0.125, 0.082, 0.168],
      [0.975, 0.075, 0.07, 0.158],
      [1.0, 0.066, 0.066, 0.15],
    ].map(([y, rx, rz, z]) => ring(x, y, z, rx, rz, 24, 0.035)),
    CLOTH,
    { wrap: true, ...cloth },
  )
  // an arm: shoulder, elbow, wrist
  const arm = (P) =>
    loft(
      g,
      range(14, (k) => {
        const f = k * (P.length - 1),
          i = Math.min(P.length - 2, Math.floor(f)),
          t = f - i,
          c = [0, 1, 2, 3].map((n) => lerp(P[i][n], P[i + 1][n], t * t * (3 - 2 * t) * 0.35 + t * 0.65)),
          d = [0, 1, 2].map((n) => P[i + 1][n] - P[i][n]),
          l = Math.hypot(...d),
          u = [d[1] / l, -d[0] / l, 0],
          m = Math.hypot(...u) || 1,
          a = u.map((e) => e / m),
          b = [(d[1] * a[2] - d[2] * a[1]) / l, (d[2] * a[0] - d[0] * a[2]) / l, (d[0] * a[1] - d[1] * a[0]) / l],
          r = c[3] * (1 + 0.05 * Math.sin(k * 40))
        return range(12, (w) => {
          const q = w * Math.PI * 2
          return [0, 1, 2].map((n) => c[n] + (a[n] * Math.cos(q) + b[n] * Math.sin(q)) * r)
        })
      }),
      CLOTH,
      { wrap: true, ...cloth },
    )
  for (const s of [-1, 1])
    arm([
      [x + s * 0.17, 0.885, 0.165, 0.066],
      [x + s * 0.245, 0.72, 0.06, 0.056],
      [x + s * 0.235, 0.665, -0.06, 0.05],
    ])
  // the helmet: a shell, a dark visor, a chin bar that stands forward
  const at = (v, u, k = 1) => {
    const a = v * Math.PI,
      b = u * Math.PI * 2, // 0 looks ahead
      chin = 0.022 * Math.max(0, Math.cos(b)) ** 2 * Math.exp(-(((v - 0.68) / 0.16) ** 2)),
      r = Math.sin(a) ** 0.86
    return [
      x + Math.sin(b) * 0.118 * r * k,
      1.092 + Math.cos(a) * (v > 0.5 ? 0.118 : 0.126) * k,
      0.128 - Math.cos(b) * (0.142 + chin) * r * k,
    ]
  }
  // from the neck up, and round to the left, so that the outside is the outside
  loft(
    g,
    range(22, (v) => range(36, (u) => at(lerp(0.86, 0.001, v), 0.5 - u))),
    GLOSS,
    { col: [0.34, 0.34, 0.33], wrap: true },
  )
  for (const [k, h, w, col] of [
    [1.012, 0.128, 0.25, [0.02, 0.02, 0.02]],
    [1.022, 0.114, 0.238, [0.004, 0.004, 0.005]],
  ])
    loft(
      g,
      range(8, (v) =>
        range(24, (u) => {
          const a = 1 - 2 * u
          return at(0.485 - (2 * v - 1) * h * Math.sqrt(1 - 0.35 * a ** 6), a * w, k)
        }),
      ),
      GLOSS,
      { col },
    )
  // one stripe over the top
  loft(
    g,
    range(16, (v) =>
      [-1, 1].map((e) => {
        const a = lerp(-0.62, 0.36, v) * Math.PI
        return [x + e * 0.022, 1.092 + Math.cos(a) * 0.1275, 0.128 - Math.sin(a) * 0.1435]
      }),
    ),
    GLOSS,
    { col: [0.3, 0.02, 0.015] },
  )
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
      tube(g, [x + s * 0.012, y + 0.03 - k * 0.019, 0.018], [x - s * 0.022, y + 0.032 - k * 0.019, -0.014], 0.0105, 0.0095, 54, {
        col: skin,
      })
    tube(g, [x + s * 0.02, y - 0.02, 0.03], [x + s * 0.075, y - 0.155, 0.235], 0.03, 0.043, 54, { col: sleeve })
  }
  return g.build()
}
