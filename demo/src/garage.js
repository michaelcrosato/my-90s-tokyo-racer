import { uvOf } from './atlas.js'
import { SHUTTER } from './roads.js'

// Where the night begins: under a block of flats, a little before three. Eight bays, tubes on the ceiling of which one is dying,
// a machine that sells cold coffee to nobody, and a shutter with a ramp behind it. Built on a road of its own (roads.js), so the car,
// the camera and the lamps work here as they do everywhere else.
export const HIGH = 2.72, // the ceiling
  WIDE = 7.7, // from the middle to the walls
  DOOR = [2.35, 2.36], // half as wide as the opening, and how high it is
  TUBES = 230 // how bright the tubes are, in candela

export function garage({ net, geo, strip, box, board, lamp, pos, Geo, TUBE, SOD }) {
  const r = net.garage,
    g = geo(r, 0),
    zone = 0.35,
    at = (s) => net.place(r, s),
    high = (s) => at(s).p[1]
  // floor, ramp, street
  strip(r, 0.6, SHUTTER, -WIDE, 0, WIDE, 0, 25, { flat: true, zone, step: 2 })
  strip(r, SHUTTER, 62, -2.9, 0, 2.9, 0, 25, { flat: true, z: 1, step: 2 })
  strip(r, 62, 88, -45, 0, 45, 0, 25, { flat: true, z: 2 })
  // walls and ceiling
  strip(r, 0.6, SHUTTER, -WIDE, 0, -WIDE, HIGH, 26, { zone })
  strip(r, 0.6, SHUTTER, WIDE, 0, WIDE, HIGH, 26, { zone })
  strip(r, 0.6, SHUTTER, -WIDE, HIGH, WIDE, HIGH, 26, { zone, z: 2 })
  const wall = (s, x0, x1, y0, y1) => board(r, s, x0, x1, y0, y1, 26, [x0, y1, x1, y0], { z: 1, zone })
  wall(0.6, -WIDE, WIDE, 0, HIGH)
  wall(SHUTTER, -WIDE, -DOOR[0], 0, HIGH)
  wall(SHUTTER, DOOR[0], WIDE, 0, HIGH)
  wall(SHUTTER, -DOOR[0], DOOR[0], DOOR[1], HIGH)
  // the opening is as deep as the wall, and the box the shutter rolls into hangs above it
  for (const k of [-1, 1]) strip(r, SHUTTER, SHUTTER + 0.3, DOOR[0] * k, 0, DOOR[0] * k, DOOR[1], 26, { zone, step: 0.3 })
  box(r, SHUTTER - 0.16, -DOOR[0] - 0.2, DOOR[0] + 0.2, DOOR[1], HIGH - 0.02, 0.32, 27, { zone, uv: [0, 0, 4.7, 0.34] })
  for (const k of [-1, 1]) box(r, SHUTTER - 0.05, DOOR[0] * k - 0.07, DOOR[0] * k + 0.07, 0, DOOR[1], 0.1, 7, { zone })
  for (const s of [4.6, 9.6, 14.6, 19.4]) box(r, s, -WIDE, WIDE, HIGH - 0.32, HIGH, 0.34, 26, { zone, z: 2, uv: [0, 0, 15, 0.3] })
  for (const x of [-4.65, 4.65])
    for (const s of [9.6, 14.6]) {
      box(r, s, x - 0.3, x + 0.3, 0, HIGH - 0.3, 0.6, 26, { zone, z: 1, uv: [0, HIGH, 0.6, 0] })
      for (const y of [0.15, 0.55, 0.95]) box(r, s, x - 0.312, x + 0.312, y, y + 0.2, 0.624, 18, { zone, z: 1, uv: [0, 0.4, 0.6, 0] })
    }
  // what runs along the ceiling
  for (const [x, w, y] of [
    [-5.6, 0.09, 2.3],
    [-5.35, 0.06, 2.32],
    [5.75, 0.24, 2.18],
  ])
    box(r, SHUTTER / 2, x - w, x + w, y - w * 0.7, y + w * 0.7, SHUTTER - 1.5, 7, { zone })
  // something for the back wheels to stop at, one pair for every bay
  for (let k = -2; k <= 2; k++)
    for (const e of [-0.72, 0.72]) box(r, 3.1, k * 3.1 + e - 0.28, k * 3.1 + e + 0.28, 0, 0.11, 0.14, 2, { zone })

  // the tubes. One of them only half believes in it: main.js makes the light follow (see `dying`).
  const tubes = [
    [-2.3, 7.1],
    [2.3, 7.1],
    [-2.3, 12.1],
    [2.3, 12.1, true],
    [-2.3, 17],
    [2.3, 17],
    [-6.3, 7.1],
    [6.3, 12.1],
  ]
  let dying = null
  for (const [x, s, ill] of tubes) {
    box(r, s, x - 0.11, x + 0.11, HIGH - 0.4, HIGH - 0.33, 1.34, 7, { zone })
    const l = lamp(r, s, x, HIGH - 0.46, TUBES, 0.6, true, TUBE, ill ? 0.01 : 5200)
    if (ill) {
      dying = l
      box(r, s, x - 0.02, x + 0.02, HIGH - 0.48, HIGH - 0.44, 1.2, 28, { z: 5200, col: TUBE, zone })
    }
  }

  // ---- the way out, and what else is on the walls
  board(r, SHUTTER - 0.34, -0.78, 0.78, 2.4, 2.4 + 0.3, 9, uvOf('wayOut'), { z: 40, w: 9, zone })
  box(r, 18.2, -1.76, 1.76, 2.0, 2.22, 0.07, 9, { uv: uvOf('height'), z: 30, w: 1.2, zone })
  for (const x of [-1.6, 1.6]) box(r, 18.2, x - 0.012, x + 0.012, 2.2, HIGH, 0.024, 7, { zone })
  board(r, SHUTTER - 0.04, 4.1, 5.0, 0, 2.02, 7, [0, 0, 1, 1], { zone })
  board(r, SHUTTER - 0.1, 4.2, 4.9, 2.1, 2.45, 10, uvOf('run'), { z: 150, zone })
  board(r, SHUTTER - 0.05, -4.6, -3.7, 0.35, 1.55, 13, [0, 0, 1, 1], { z: 0.9, col: [0.75, 0.05, 0.035], zone })
  board(r, SHUTTER - 0.1, -4.23, -4.07, 1.68, 1.84, 13, [0, 0, 1, 1], { z: 460, col: [1, 0.07, 0.03], zone })
  // cold coffee
  const vx = 6.55,
    vs = SHUTTER - 0.45
  box(r, vs, vx - 0.5, vx + 0.5, 0, 1.86, 0.74, 7, { zone })
  board(r, vs - 0.375, vx - 0.47, vx + 0.47, 0.08, 1.82, 10, uvOf('coffee'), { z: 210, zone })
  // its light, which reaches further than anybody would think. It is a flat one, so it hangs in front of the glass.
  lamp(r, vs - 0.8, vx, 1.15, 34, 0.35, false, [0.72, 0.9, 1], 0)
  for (const [x, n] of [
    [-3.1, 'b11'],
    [0, 'b12'],
    [3.1, 'b13'],
  ])
    board(r, 0.62, x - 0.22, x + 0.22, 1.75, 2.19, 9, uvOf(n), { z: 4, zone })

  // ---- outside: the walls of the ramp, a street, and the backs of some houses
  const up = (s) => 5.35 - high(s)
  for (const k of [-1, 1]) {
    strip(r, SHUTTER + 0.3, 62, 2.9 * k, 0, 2.9 * k, up, 2, { step: 2 })
    strip(r, SHUTTER + 0.3, 62, 2.9 * k, up, 3.15 * k, up, 2, { u0: 1, u1: 1.3, step: 2 })
    lamp(r, 33, 2.72 * k, 2.3, 46, 0.12, false, SOD, 9000)
    lamp(r, 47, 2.72 * k, 2.3, 46, 0.12, false, SOD, 9000)
    box(r, 62.2, 2.9 * k - 0.12, 2.9 * k + 0.12, 0, 1.0, 0.24, 18, { uv: [0, 1, 0.3, 0] })
  }
  const facade = (a, b, h, seed, kind, col = [0.9, 0.88, 0.84]) => {
    const [x0, s0] = a,
      [x1, s1] = b,
      len = Math.hypot(x1 - x0, s1 - s0)
    g.quad(
      pos(r, s0, x0, -1),
      pos(r, s1, x1, -1),
      pos(r, s1, x1, h),
      pos(r, s0, x0, h),
      [0, h + 1, len, 0],
      [8, r.from + s0, seed, kind],
      col,
    )
  }
  facade([-46, 88], [-10, 88], 24, 0.31, 1)
  facade([-10, 87], [6, 87], 15, 0.72, 0)
  facade([6, 88], [44, 88], 42, 0.13, 0)
  for (const k of [-1, 1]) {
    facade([9 * k, 30], [9 * k, 58], 19 + 9 * k, 0.4 + 0.2 * k, k > 0 ? 0 : 1)
    facade([9 * k, 58], [30 * k, 58], 19 + 9 * k, 0.5 + 0.2 * k, 1)
  }
  for (const [n, x, y, h, z] of [
    ['v6', -8.2, 9.5, 6.4, 330],
    ['v8', 4.6, 12.5, 7.6, 380],
    ['v2', 9.5, 8, 5, 260],
  ])
    board(r, 86.4, x - h / 8, x + h / 8, y - h, y, 10, uvOf(n), { z })
  board(r, 86.8, -5, 3, 13.2, 17.2, 10, uvOf('r2'), { z: 190 })
  lamp(r, 70, -5.2, 6.2, 1900, 0.3, false, SOD, 15000)
  lamp(r, 78, 9, 6.2, 1900, 0.3, false, SOD, 15000)
  box(r, 70, -6.6, -6.48, 0, 6.3, 0.12, 7)

  // ---- the shutter, by itself, because it moves: slats of ten centimetres that all go up together
  const S = new Geo(),
    f = at(SHUTTER + 0.16)
  for (let i = 0; i < 25; i++) {
    const y = i * 0.1 + 0.05,
      P = (x, h, out) => pos(r, 0, x, h, f).map((v, k) => v + f.t[k] * out),
      row = [
        [y, 0.012],
        [y + 0.03, -0.004],
        [y + 0.07, -0.004],
        [y + 0.1, 0.012],
      ]
    for (let q = 0; q < 3; q++) {
      const [a, oa] = row[q],
        [b, ob] = row[q + 1]
      S.quad(P(-2.4, a, oa), P(2.4, a, oa), P(2.4, b, ob), P(-2.4, b, ob), [0, b, 4.8, a], [27, r.from + SHUTTER, 0, 0], [1, 1, 1], zone)
    }
  }
  // the bar at the bottom
  const P = (x, h, out) => pos(r, 0, x, h, f).map((v, k) => v + f.t[k] * out)
  S.quad(
    P(-2.4, 0, -0.02),
    P(2.4, 0, -0.02),
    P(2.4, 0.07, -0.02),
    P(-2.4, 0.07, -0.02),
    [0, 0.07, 4.8, 0],
    [18, r.from + SHUTTER, 1, 0],
    [1, 1, 1],
    zone,
  )
  return { shutter: S, dying }
}
