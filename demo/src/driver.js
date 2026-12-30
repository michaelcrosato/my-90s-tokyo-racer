import { net, cone, egg, solid } from './hands.js'
import { HUB } from './wheel.js'

// What the driver's arms belong to: a jacket and a pair of trousers with somebody in them. The head is in cabin.js, and the camera puts
// blocks over it. Made like the hands (hands.js): flesh round bones, and a skin over it, only with much larger cubes.
//
// x is counted from the middle of the driver, y and z are the car's.
const JACKET = 102,
  KNIT = 103,
  TROUSERS = 104,
  SITS = 6, // it stays where it is (limbs.js)
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  soft = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  }
export function driver(g) {
  const both = (f) => [-1, 1].flatMap(f),
    Y = [0, 1, 0.04],
    Z = [0, 0, 1]
  // ---- the jacket. Whoever sits gets folds across the belly, and some that run from the armpits to the front
  const creased =
      (thing, f = solid(thing)) =>
      (x, y, z) => {
        const a = Math.atan2(x, 0.16 - z),
          belly = soft(0.52, 0.58, y) * (1 - soft(0.68, 0.78, y)),
          chest = soft(0.68, 0.76, y) * (1 - soft(0.86, 0.93, y)),
          s = Math.sin(y * 88 + 1.3 * Math.sin(a * 2 + 0.6) + 0.8 * Math.sin(a * 5)),
          t = Math.sin(y * 52 - Math.abs(a) * 4.2 + Math.sin(a * 3 + 1))
        return f(x, y, z) - 0.0065 * belly * (Math.sqrt(s * s + 0.05) - 0.6) - 0.0045 * chest * (Math.sqrt(t * t + 0.05) - 0.6)
      },
    jacket = net(
      [
        [
          [
            [creased(egg([0, 0.79, 0.163], Y, Z, [0.2, 0.176, 0.116])), 0],
            [creased(egg([0, 0.62, 0.142], Y, Z, [0.16, 0.168, 0.124])), 0.1],
            [egg([0, 0.525, 0.112], Y, Z, [0.075, 0.172, 0.132]), 0.05],
            [cone([-0.14, 0.893, 0.17], [0.14, 0.893, 0.17], 0.06, 0.06), 0.06],
            ...both((s) => [
              [cone([0, 0.972, 0.16], [s * 0.13, 0.915, 0.17], 0.052, 0.05), 0.035],
              [cone([s * 0.17, 0.893, 0.17], [s * 0.186, 0.885, 0.166], 0.071, 0.071), 0.04],
            ]),
          ],
          0,
        ],
      ],
      [-0.3, 0.46, 0.0],
      [0.3, 1.06, 0.34],
      0.0205,
      [0.014, 0.034, 0.07],
    ),
    bunched =
      (thing, k, f = solid(thing)) =>
      (x, y, z) => {
        const hip = soft(-0.16, 0.0, z) * (1 - soft(0.06, 0.12, z)),
          knee = soft(-0.36, -0.3, z) * (1 - soft(-0.27, -0.2, z)),
          a = Math.sin(z * 105 + x * 30 * k + 1.5 * Math.sin(y * 40 + k) + 0.8 * Math.sin(x * 47))
        return f(x, y, z) - (0.0065 * hip + 0.0045 * knee) * (Math.sqrt(a * a + 0.05) - 0.6) - 0.002 * Math.sin(z * 31 + x * 25 + k)
      },
    // ---- and the trousers, with knees under the wheel and feet where the pedals are
    legs = net(
      [
        [
          [
            [cone([-0.085, 0.545, 0.1], [0.085, 0.545, 0.1], 0.086, 0.086), 0],
            // (the cloth bunches up where the legs bend: at the hip, and behind the knee)
            ...both((s) => {
              const knee = [s * 0.152, s > 0 ? 0.562 : 0.57, s > 0 ? -0.335 : -0.325],
                foot = [s * 0.15, 0.3, s > 0 ? -0.64 : -0.6]
              return [
                [bunched(cone([s * 0.09, 0.55, 0.08], knee, 0.088, 0.063), s), 0.05],
                [cone(knee, foot, 0.059, 0.05), 0.03],
                [egg([s * 0.15, 0.272, foot[2] - 0.055], [0, -0.12, -1], [0, 1, 0], [0.13, 0.046, 0.04]), 0.02],
              ]
            }),
          ],
          0,
        ],
      ],
      [-0.29, 0.2, -0.84],
      [0.29, 0.68, 0.24],
      0.0195,
      [0.014, 0.036, 0.075],
    )
  const add = ({ P, N, A, I, count }, mat, where) => {
    const from = g.z.length
    for (let i = 0; i < count; i++) {
      const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]],
        // where a sleeve is sewn on hardly any light gets into the corner, and under the arms neither
        hole = Math.abs(Math.hypot(Math.abs(p[0]) - 0.182, p[1] - 0.888, p[2] - 0.166) - 0.078),
        pit = soft(0.07, 0.12, Math.abs(p[0])) * soft(0.62, 0.8, p[1]) * (1 - soft(0.86, 0.91, p[1]))
      g.vert(
        ...[[p[0] + HUB[0], p[1], p[2]], [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], [0, 0], [mat, SITS, 0, 0], where(p)],
        A[i] * (0.5 + 0.5 * soft(0, 0.03, hole)) * (1 - 0.55 * pit),
      )
    }
    for (const v of I) g.i.push(v + from)
  }
  // where on the cloth a point is: along it and round it, as the sleeves have it (the turn of a sleeve measures 52 mm), and 1 for the front
  // with its zip. It begins again at the back, where the seat is.
  add(jacket, JACKET, ([x, y, z]) => {
    const r = Math.hypot(x, z - 0.16)
    return [3 + y, (Math.atan2(x, 0.16 - z) * Math.max(r, 0.09)) / 0.052, 1]
  })
  add(legs, TROUSERS, ([x, y, z]) => [z, y + Math.abs(x) * 0.8, x])
  // ---- a knitted collar, and the knitted hem
  const band = (rings, turns, n = 48) => {
    const from = g.z.length
    rings.forEach(([[cx, y, cz], rx, rz, lean, out, up], k) => {
      for (let j = 0; j <= n; j++) {
        const t = (j / n) * Math.PI * 2,
          c = Math.cos(t),
          s = Math.sin(t),
          l = Math.hypot(out, up) || 1
        g.vert(
          [HUB[0] + cx + c * rx, y + s * rz * lean, cz + s * rz],
          [(c * out) / l, up / l, (s * out) / l],
          [0, 0],
          [KNIT, SITS, 0, 0],
          [k * 0.006, (t * turns) / 46, 0],
          out < 0 ? 0.35 : 0.9,
        )
        if (k && j)
          g.i.push(
            from + (k - 1) * (n + 1) + j - 1,
            from + (k - 1) * (n + 1) + j,
            from + k * (n + 1) + j,
            from + (k - 1) * (n + 1) + j - 1,
            from + k * (n + 1) + j,
            from + k * (n + 1) + j - 1,
          )
      }
    })
  }
  const C = [0, 0.985, 0.156]
  band(
    [
      [[C[0], C[1] - 0.022, C[2] + 0.004], 0.079, 0.077, 0.26, 1, 0.25],
      [[C[0], C[1] - 0.006, C[2] + 0.001], 0.0765, 0.0745, 0.26, 1, 0.1],
      [[C[0], C[1] + 0.012, C[2] - 0.003], 0.0725, 0.0705, 0.26, 1, 0.3],
      [[C[0], C[1] + 0.02, C[2] - 0.004], 0.0695, 0.0675, 0.26, 0.3, 1],
      [[C[0], C[1] + 0.017, C[2] - 0.004], 0.0655, 0.0635, 0.26, -1, 0.6],
      [[C[0], C[1] - 0.01, C[2]], 0.063, 0.061, 0.26, -1, 0],
    ],
    72,
  )
  band(
    [
      [[0, 0.572, 0.128], 0.176, 0.136, -0.05, 1, 0.5],
      [[0, 0.562, 0.126], 0.18, 0.14, -0.05, 1, 0.1],
      [[0, 0.535, 0.12], 0.179, 0.14, -0.05, 1, 0],
      [[0, 0.512, 0.115], 0.177, 0.138, -0.05, 1, -0.2],
      [[0, 0.504, 0.113], 0.172, 0.133, -0.05, 0.3, -1],
      [[0, 0.51, 0.113], 0.16, 0.12, -0.05, -1, -0.4],
    ],
    130,
    64,
  )
}
