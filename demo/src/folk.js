import { Geo } from './world.js'
import { ball, block, box, loft, range, tube, curve } from './shapes.js'
import { uvOf } from './atlas.js'
import { HAS, UP } from './ways.js'

// People. Nobody on this tape has a face: the camera puts blocks over every head (camera.js), as television did with people who had not
// been asked. So a person is what one sees of somebody at night from a car: how they stand, what they wear, and what they do with
// their hands. There is one body with ten joints, and here it is made. The ways it can be held are in ways.js; who stands where, and does
// what, is up to lot.js, and the shader (shade.js) puts the parts where the joints say.
const PART = { body: 0, head: 1, armL: 2, armR: 3, handL: 4, handR: 5, legL: 6, legR: 7, shinL: 8, shinR: 9 },
  TOP = 0, // what colour it has: the jacket, the trousers, skin, hair, or its own
  LEGS = 1,
  SKIN = 2,
  HAIR = 3,
  OWN = 4,
  CLOTH = 47,
  HEAD = 48,
  LIGHT = 49
const bit = (name) => Math.log2(HAS[name]) + 1

export const person = () => {
  const g = new Geo(),
    // dat: the material, which part it moves with, which colour, and what one has to have for it to be there
    o = (part, col, more = {}) => ({ only: part, z: col, w: 0, ...more }),
    ring = (y, rx, rz, z = 0, n = 14) => range(n, (t) => [Math.cos(t * 6.2832) * rx, y, z + Math.sin(t * 6.2832) * rz])
  // hips and a jacket that is a size too big, as they all were
  loft(g, [ring(0.8, 0.12, 0.1), ring(0.87, 0.162, 0.118), ring(0.97, 0.158, 0.112)], CLOTH, { wrap: true, ...o(PART.body, LEGS) })
  loft(
    g,
    [
      [0.9, 0.166, 0.122],
      [0.925, 0.178, 0.132],
      [1.0, 0.194, 0.146],
      [1.12, 0.196, 0.144],
      [1.26, 0.204, 0.142],
      [1.37, 0.206, 0.128],
      [1.44, 0.172, 0.108],
      [1.485, 0.092, 0.084],
      [1.525, 0.074, 0.074],
    ].map(([y, a, b]) => ring(y, a, b)),
    CLOTH,
    { wrap: true, ...o(PART.body, TOP) },
  )
  // some belong to something, and wear it on their backs
  {
    const [u0, v0, u1, v1] = uvOf('crew')
    loft(
      g,
      range(3, (v) =>
        range(8, (u) => {
          const x = (u - 0.5) * 0.25,
            y = 1.17 + v * 0.16
          return [x, y, 0.1475 * Math.sqrt(Math.max(0, 1 - (x / 0.2) ** 2)) + 0.004]
        }),
      ),
      46,
      {
        ...o(PART.body, OWN, { w: bit('crew') }),
        col: [0.75, 0.73, 0.66],
        uv: (i, j) => [u0 + (u1 - u0) * (j / 8), v1 + (v0 - v1) * (i / 3)],
      },
    )
  }
  // a head is a shape with hair on it
  tube(g, [0, 1.47, 0], [0, 1.575, -0.012], 0.054, 0.05, HEAD, { n: 8, ...o(PART.head, SKIN) })
  ball(g, [0, 1.64, -0.014], [0.079, 0.112, 0.097], HEAD, { n: 7, ...o(PART.head, SKIN) })
  const cap = (r, y, z, low) =>
    loft(
      g,
      range(6, (t) => {
        const a = t * 1.95
        return range(14, (u) => {
          const b = -u * 6.2832,
            front = Math.max(0, -Math.sin(b)) // it stops higher over the forehead
          const q = Math.min(a, 1.95 - front * low)
          return [r[0] * Math.sin(q) * Math.cos(b), y + r[1] * Math.cos(q), z + r[2] * Math.sin(q) * Math.sin(b)]
        })
      }),
      HEAD,
      { wrap: true, ...o(PART.head, HAIR) },
    )
  cap([0.09, 0.118, 0.108], 1.655, 0.002, 0.95)
  // long hair, a cap
  loft(
    g,
    [
      [1.68, 0.093, 0.098, 0.012],
      [1.58, 0.097, 0.075, 0.045],
      [1.46, 0.1, 0.05, 0.075],
      [1.36, 0.075, 0.03, 0.085],
    ].map(([y, a, b, z]) => ring(y, a, b, z, 12)),
    HEAD,
    { wrap: true, ...o(PART.head, HAIR, { w: bit('long') }) },
  )
  block(g, [0, 1.735, 0.0], [0.096, 0.045, 0.108], 0.04, HEAD, { ...o(PART.head, OWN, { w: bit('cap') }), col: [0.03, 0.035, 0.05] })
  block(g, [0, 1.71, -0.13], [0.07, 0.008, 0.06], 0.007, HEAD, { ...o(PART.head, OWN, { w: bit('cap') }), col: [0.03, 0.035, 0.05] })
  for (const [s, arm, hand, leg, shin] of [
    [-1, PART.armL, PART.handL, PART.legL, PART.shinL],
    [1, PART.armR, PART.handR, PART.legR, PART.shinR],
  ]) {
    ball(g, [0.196 * s, 1.4, 0], [0.066, 0.066, 0.07], CLOTH, { n: 5, ...o(arm, TOP) })
    tube(g, [0.202 * s, 1.41, 0], [0.225 * s, 1.13, 0], 0.062, 0.052, CLOTH, { n: 8, ...o(arm, TOP) })
    ball(g, [0.225 * s, 1.13, 0], [0.052, 0.052, 0.052], CLOTH, { n: 4, ...o(hand, TOP) })
    tube(g, [0.225 * s, 1.13, 0], [0.225 * s, 0.895, 0], 0.051, 0.043, CLOTH, { n: 8, ...o(hand, TOP) })
    ball(g, [0.225 * s, 0.85, 0], [0.026, 0.055, 0.04], CLOTH, { n: 5, ...o(hand, SKIN) })
    tube(g, [0.088 * s, 0.93, 0], [0.095 * s, 0.49, 0], 0.09, 0.071, CLOTH, { n: 9, ...o(leg, LEGS) })
    ball(g, [0.095 * s, 0.49, 0], [0.071, 0.071, 0.071], CLOTH, { n: 5, ...o(shin, LEGS) })
    tube(g, [0.095 * s, 0.49, 0], [0.098 * s, 0.07, 0.012], 0.07, 0.066, CLOTH, { n: 9, ...o(shin, LEGS) })
    block(g, [0.098 * s, 0.042, -0.045], [0.044, 0.042, 0.128], 0.03, CLOTH, {
      e: 2,
      ...o(shin, OWN),
      col: s > 0 ? [0.42, 0.42, 0.4] : [0.42, 0.42, 0.4],
    })
  }
  // ---- what they have with them. In the right hand: something to smoke, a can, an umbrella, a stick that glows
  const H = [0.225, 0.83, 0]
  tube(g, [H[0], H[1] - 0.02, -0.035], [H[0], H[1] - 0.03, -0.1], 0.004, 0.004, CLOTH, {
    n: 5,
    ...o(PART.handR, OWN, { w: bit('smoke') }),
    col: [0.8, 0.8, 0.76],
  })
  ball(g, [H[0], H[1] - 0.0305, -0.104], [0.0062, 0.0062, 0.007], LIGHT, {
    n: 3,
    ...o(PART.handR, 900, { w: bit('smoke') }),
    col: [1, 0.3, 0.05],
  })
  for (const [a, b, col] of [
    [0, 0.25, [0.075, 0.03, 0.012]],
    [0.25, 0.75, [0.42, 0.38, 0.29]],
    [0.75, 1, [0.075, 0.03, 0.012]],
  ]) {
    const at = (k) => [H[0], H[1] - 0.05 + 0.055 * k, -0.095 + 0.085 * k] // the same can that ends up on your dashboard (panel.js)
    tube(g, at(a), at(b), 0.0265, 0.0265, CLOTH, { n: 10, ...o(PART.handR, OWN, { w: bit('can') }), col })
  }
  tube(g, [H[0], H[1] - 0.02, -0.02], [H[0], H[1] - 0.46, -0.02], 0.017, 0.017, LIGHT, {
    n: 8,
    ...o(PART.handR, 420, { w: bit('baton') }),
    col: [1, 0.06, 0.03],
  })
  {
    // an umbrella of clear plastic. The arm that holds it is bent by UP, so its stick is laid out for that.
    const c = Math.cos(UP),
      s = Math.sin(UP),
      P = (x, up, out) => [H[0] + x, H[1] + up * c + out * s, -0.01 - up * s + out * c],
      dome = curve([
        [0, 0.78],
        [0.25, 0.75],
        [0.42, 0.64],
        [0.52, 0.5],
      ]),
      w = bit('umbrella')
    tube(g, P(0, -0.12, 0), P(0, 0.79, 0), 0.006, 0.006, CLOTH, { n: 5, ...o(PART.handR, OWN, { w }), col: [0.5, 0.5, 0.5] })
    loft(
      g,
      [0.01, 0.18, 0.34, 0.45, 0.52].map((r) =>
        range(16, (t) => P(Math.cos(t * 6.2832) * r - 0.1, dome(r) + (r > 0.4 ? 0.02 * Math.cos(t * 50.26) : 0), Math.sin(t * 6.2832) * r)),
      ),
      LIGHT,
      { wrap: true, ...o(PART.handR, -1, { w }), col: [0.8, 0.86, 0.84] },
    )
  }
  // a video camera at the eye, with a red lamp that says it is running
  block(g, [0.06, 1.66, -0.17], [0.05, 0.055, 0.12], 0.018, CLOTH, {
    e: 2,
    ...o(PART.head, OWN, { w: bit('video') }),
    col: [0.02, 0.02, 0.022],
  })
  tube(g, [0.06, 1.66, -0.28], [0.06, 1.66, -0.34], 0.03, 0.034, CLOTH, {
    n: 9,
    ...o(PART.head, OWN, { w: bit('video') }),
    col: [0.02, 0.02, 0.022],
  })
  ball(g, [0.095, 1.705, -0.287], [0.008, 0.008, 0.008], LIGHT, { n: 3, ...o(PART.head, 520, { w: bit('video') }), col: [1, 0.05, 0.03] })
  // in the left hand, a lamp to look under a bonnet with
  tube(g, [-H[0], H[1] - 0.02, -0.01], [-H[0], H[1] - 0.17, -0.01], 0.019, 0.026, CLOTH, {
    n: 8,
    ...o(PART.handL, OWN, { w: bit('torch') }),
    col: [0.5, 0.3, 0.02],
  })
  ball(g, [-H[0], H[1] - 0.175, -0.01], [0.024, 0.012, 0.024], LIGHT, {
    n: 4,
    ...o(PART.handL, 9000, { w: bit('torch') }),
    col: [1, 0.93, 0.78],
  })
  // a clipboard with a sheet on it
  block(g, [H[0] - 0.02, H[1] - 0.02, -0.17], [0.115, 0.006, 0.16], 0.005, CLOTH, {
    ...o(PART.handR, OWN, { w: bit('board') }),
    col: [0.16, 0.1, 0.045],
  })
  block(g, [H[0] - 0.02, H[1] - 0.012, -0.165], [0.103, 0.0015, 0.145], 0.001, CLOTH, {
    ...o(PART.handR, OWN, { w: bit('board') }),
    col: [0.62, 0.61, 0.55],
  })
  return g.build()
}

// One of many. In a crowd nobody looks at a single one of them, so this body is a plain one, and it can only stand and walk (crowd.js; shade.js
// moves its legs). dat: the material, which part it moves with, which colour (0 to 3 as above, 4 its own, 5 the umbrella's), and what somebody has
// to have for it to be there: 1 an umbrella, 2 long hair, 3 a bag.
const walker = (g, fine) => {
  const o = (part, col, more = {}) => ({ only: part, z: col, w: 0, ...more }),
    ring = (y, rx, rz, z = 0, n = fine ? 7 : 5) => range(n, (t) => [Math.cos(t * 6.2832) * rx, y, z + Math.sin(t * 6.2832) * rz])
  loft(
    g,
    [
      [0.82, 0.15, 0.112],
      [1.0, 0.185, 0.138],
      [1.22, 0.2, 0.142],
      [1.38, 0.2, 0.126],
      [1.5, 0.07, 0.075],
    ]
      .filter((_, i) => fine || i !== 1)
      .map(([y, a, b]) => ring(y, a, b)),
    CLOTH,
    { wrap: true, ...o(PART.body, TOP) },
  )
  ball(g, [0, 1.63, -0.014], [0.078, 0.125, 0.095], HEAD, { n: fine ? 4 : 2, ...o(PART.head, SKIN) })
  loft(
    g,
    [
      [1.785, 0.012, 0.012, 0.005],
      [1.745, 0.072, 0.085, 0.006],
      [1.66, 0.092, 0.1, 0.022],
      [1.56, 0.082, 0.062, 0.05],
    ].map(([y, a, b, z]) => ring(y, a, b, z)),
    HEAD,
    { wrap: true, ...o(PART.head, HAIR) },
  )
  loft(
    g,
    [
      [1.68, 0.096, 0.09, 0.022],
      [1.5, 0.098, 0.058, 0.062],
      [1.36, 0.07, 0.03, 0.085],
    ]
      .filter((_, i) => fine || i !== 1)
      .map(([y, a, b, z]) => ring(y, a, b, z)),
    HEAD,
    { wrap: true, ...o(PART.head, HAIR, { w: 2 }) },
  )
  for (const [s, arm, hand, leg, shin] of [
    [-1, PART.armL, PART.handL, PART.legL, PART.shinL],
    [1, PART.armR, PART.handR, PART.legR, PART.shinR],
  ]) {
    tube(g, [0.198 * s, 1.43, 0], [0.225 * s, 1.13, 0], 0.064, 0.052, CLOTH, { n: fine ? 5 : 3, ...o(arm, TOP) })
    tube(g, [0.225 * s, 1.15, 0], [0.225 * s, 0.87, 0], 0.05, 0.042, CLOTH, { n: fine ? 5 : 3, ...o(hand, TOP) })
    if (fine) ball(g, [0.225 * s, 0.845, 0], [0.028, 0.055, 0.04], CLOTH, { n: 2, ...o(hand, SKIN) })
    tube(g, [0.086 * s, 0.94, 0], [0.095 * s, 0.48, 0], 0.09, 0.07, CLOTH, { n: fine ? 6 : 4, ...o(leg, LEGS) })
    tube(g, [0.095 * s, 0.5, 0], [0.098 * s, 0.07, 0.012], 0.07, 0.06, CLOTH, { n: fine ? 6 : 4, ...o(shin, LEGS) })
    box(g, 0.098 * s - 0.042, 0.098 * s + 0.042, 0, 0.085, -0.17, 0.075, CLOTH, { ...o(shin, OWN), col: [0.03, 0.028, 0.026] })
  }
  box(g, -0.27, -0.2, 0.52, 0.8, -0.17, 0.17, CLOTH, { ...o(PART.handL, OWN, { w: 3 }), col: [0.045, 0.032, 0.022] })
  {
    // the umbrella, over whoever holds it: it stays upright while they walk
    const w = 1
    if (fine)
      tube(g, [0.12, 1.1, -0.2], [0.05, 2.02, -0.08], 0.008, 0.008, CLOTH, { n: 3, ...o(PART.body, OWN, { w }), col: [0.4, 0.4, 0.4] })
    loft(
      g,
      [
        [0.02, 2.06],
        [0.3, 1.98],
        [0.52, 1.8],
      ].map(([r, y]) => range(fine ? 9 : 6, (t) => [0.05 + Math.cos(t * 6.2832) * r, y, -0.08 + Math.sin(t * 6.2832) * r])),
      LIGHT,
      { wrap: true, ...o(PART.body, 5, { w }) },
    )
  }
}
// Both of them in one buffer: as one sees somebody close by, and as one sees everybody else. And where each of them lies in it.
export const passer = () => {
  const g = new Geo()
  walker(g, true)
  const cut = g.i.length
  walker(g, false)
  return [
    g.build(),
    [
      [0, cut],
      [cut, g.i.length - cut],
    ],
  ]
}
