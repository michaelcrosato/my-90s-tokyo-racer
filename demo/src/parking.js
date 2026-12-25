import { uvOf } from './atlas.js'
import { HOUSE, MACHINES, SELL, PAVED, FACE } from './lot.js'

// The parking area at the foot of the bridge, on a road of its own like the garage (roads.js). To the left, behind a pavement, a rest
// house with too much light in it, a row of machines and two green telephones, and then the sea. To the right two rows of cars, and
// lorries whose drivers are asleep. Straight ahead the big wheel. Who stands about there, and what happens, is in lot.js.
//
// Everything is placed by `at`, metres past the beginning of it, and by how far it is to the right of the middle of the way.
const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function parking({ net, geo, strip, box, board, lamp, pos, MERC, TUBE }) {
  const r = net.park,
    { from: F, to: T } = r.lot,
    A = F - 26,
    B = T + 26,
    wide = (s) => sm(A, F, s) * (1 - sm(T, B, s)), // how much of its full width it has here
    left = (s) => -4.86 - 21.2 * wide(s),
    right = (s) => 4.86 + 36.5 * wide(s),
    kerb = (s) => net.walls(r, s)[0] - 0.22,
    // a flat board that faces the way from the left, or with `back` from the right
    flank = (a, b, d, y0, y1, mat, uv, o = {}) => {
      const [p, q] = o.back ? [b, a] : [a, b]
      geo(r, F + (a + b) / 2).quad(
        pos(r, F + p, d, y0),
        pos(r, F + q, d, y0),
        pos(r, F + q, d, y1),
        pos(r, F + p, d, y1),
        uv,
        [mat, r.from + F + (a + b) / 2, o.z || 0, o.w || 0],
        o.col || [1, 1, 1],
      )
    },
    block = (a, x0, x1, y0, y1, len, mat, o) => box(r, F + a, x0, x1, y0, y1, len, mat, o),
    wall = (a, b, d, y0, y1) => flank(a, b, d, y0, y1, 26, [a, y1, b, y0], { z: 1 })

  // ---- the ground, in pieces, so that what lies behind you isn't drawn
  for (let s = A; s < B - 1; s += (B - A) / 6) {
    const e = s + (B - A) / 6
    strip(r, s, e, kerb, 0, right, 0, 29, { flat: true, z: F, step: 3 })
    strip(r, s, e, left, PAVED, kerb, PAVED, 29, { flat: true, z: F, w: 1, step: 3 })
    strip(r, s, e, kerb, PAVED, kerb, 0, 2, { u0: 0, u1: 0.16, step: 3 })
    // its edges: a railing on the side of the sea, a low wall on the other, and the quay below both
    for (const [y, h] of [
      [0.62, 0.05],
      [0.98, 0.07],
    ])
      strip(r, s, e, left, PAVED + y, left, PAVED + y + h, 7, { step: 4 })
    strip(r, s, e, left, -7.2, left, PAVED, 2, { u0: 7, u1: 0, step: 6 })
    strip(r, s, e, right, 0, right, 0.95, 2, { step: 6 })
    strip(r, s, e, right, 0.95, (q) => right(q) + 0.25, 0.95, 2, { u0: 1, u1: 1.3, step: 6 })
    strip(
      r,
      s,
      e,
      (q) => right(q) + 0.25,
      0.95,
      (q) => right(q) + 0.25,
      -7.2,
      2,
      { u0: 1, u1: 8, step: 6 },
    )
  }
  for (let s = A + 2; s < B; s += 2.5) box(r, s, left(s) - 0.03, left(s) + 0.03, PAVED, PAVED + 1.05, 0.06, 7)

  // ---- the rest house
  const [h0, h1] = HOUSE,
    top = 4.6
  block((h0 + h1) / 2, FACE - 9.5, FACE - 0.05, PAVED, top, h1 - h0, 26, { z: 1, uv: [0, top, 9, 0] })
  block((h0 + h1) / 2, FACE - 9.7, FACE + 0.15, top, top + 0.35, h1 - h0 + 0.4, 2, { uv: [0, 0, 9, 0.3] })
  // the door everybody is looking for; a stand for noodles, with a curtain; and the shop, with its light on the pavement
  const see = (a, b, y0, y1, u0, u1, z) => {
    const [x0, v0, x1, v1] = uvOf('inside')
    flank(a, b, FACE + 0.04, y0, y1, 10, [x0 + (x1 - x0) * u0, v0, x0 + (x1 - x0) * u1, v1], { z })
  }
  wall(h0, h1, FACE + 0.0, PAVED, top)
  for (const [a, col] of [
    [1.6, [0.55, 0.72, 1]],
    [6.6, [1, 0.6, 0.62]],
  ]) {
    flank(h0 + a, h0 + a + 1.4, FACE + 0.1, PAVED, 2.3, 13, [0, 0, 1, 1], { z: 15, col })
    // a wall in front, so that nobody sees in
    flank(h0 + a - 0.5, h0 + a + 1.0, FACE + 0.95, PAVED, 2.05, 26, [0, 2.05, 1.5, 0], { z: 1 })
    block(h0 + a + 0.25, FACE + 0.86, FACE + 0.94, PAVED, 2.05, 1.5, 7)
  }
  flank(h0 + 3.7, h0 + 5.9, FACE + 0.1, 1.5, 2.9, 10, uvOf('toilets'), { z: 150 })
  see(h0 + 10, h0 + 21.6, 1.0, 2.75, 0.6, 1, 58)
  flank(h0 + 10.2, h0 + 21.4, FACE + 0.42, 2.12, 2.82, 9, uvOf('curtain'), { z: 6, w: 2.5 })
  block(h0 + 15.8, FACE, FACE + 0.5, 0.92, 1.02, 11.8, 7)
  flank(h0 + 10.4, h0 + 13, FACE + 0.1, 1.2, 2.0, 10, uvOf('menu'), { z: 90 })
  see(h0 + 26, h0 + 52, 0.42, 2.85, 0, 1, 62)
  for (let a = 26; a <= 52; a += 2.6) block(h0 + a, FACE, FACE + 0.07, PAVED, 2.9, 0.07, 7)
  flank(h0 + 35.4, h0 + 41.2, FACE + 0.12, 2.98, 3.5, 10, uvOf('shop'), { z: 260 })
  for (const [a, I] of [
    [16, 220],
    [30.4, 420],
    [39, 420],
    [47.6, 420],
  ])
    lamp(r, F + h0 + a, FACE + 1.5, 1.7, I, 2.6, true, [1, 0.95, 0.84], 0).deep = -1

  // ---- a roof over the pavement, as far as the last machine, and tubes under it
  const end = MACHINES[0] + MACHINES[1] * SELL.length + 1.4
  block((h0 - 2 + end) / 2, FACE - 0.1, -11.5, 3.62, 3.86, end - h0 + 2, 2, { uv: [0, 0, 3.4, 0.24] })
  for (let a = h0; a < end; a += 9.4) block(a, -11.95, -11.75, PAVED, 3.62, 0.2, 7)
  wall(h1, end, FACE + 0.02, PAVED, 3.62)
  for (let a = h0 + 5; a < end; a += 13) {
    block(a, -13.4, -13.2, 3.5, 3.58, 1.5, 7)
    lamp(r, F + a, -13.3, 3.46, 560, 0.7, true, TUBE, 5200).deep = 0
  }
  // its name, for those who come and for those who are there
  flank(h0 + 27, h0 + 35.6, FACE + 0.1, top + 0.55, top + 3.06, 10, uvOf('name'), { z: 150 })
  block(h0 + 31.3, FACE - 0.2, FACE + 0.06, top + 0.3, top + 3.1, 8.7, 7)
  board(r, F + h0 - 0.1, FACE - 9, FACE - 1, top - 2.9, top - 0.57, 10, uvOf('name'), { z: 120 })

  // ---- machines
  SELL.forEach((n, i) => {
    const a = MACHINES[0] + MACHINES[1] * i
    block(a + 0.58, FACE + 0.06, FACE + 0.78, PAVED, 2.0, 1.16, 7)
    flank(a + 0.03, a + 1.13, FACE + 0.8, PAVED + 0.06, 1.97, 10, uvOf(n), { z: n === 'smokes' ? 150 : 235 })
  })
  // and their light, which is most of the light there is
  for (const [k, col] of [
    [1.5, [1, 0.86, 0.8]],
    [4.6, [0.94, 1, 0.92]],
    [7.7, [0.98, 0.94, 0.88]],
  ])
    lamp(r, F + MACHINES[0] + MACHINES[1] * k, FACE + 1.05, 1.2, 720, 1.5, true, col, 0).deep = -1
  flank(end + 0.4, end + 3, -13.6, PAVED, 1.5, 9, uvOf('bins'), { z: 5, w: 1.6 })
  block(end + 1.7, -14.3, -13.62, PAVED, 1.5, 2.6, 7)
  for (const a of [end + 5, end + 8.6]) {
    block(a, -13.7, -13.2, PAVED + 0.38, PAVED + 0.45, 2.4, 17, { z: 3.4, w: 1, col: [0.12, 0.3, 0.62] })
    for (const e of [-0.9, 0.9]) block(a + e, -13.6, -13.3, PAVED, PAVED + 0.38, 0.08, 7)
  }
  block(MACHINES[0] + 5.4, -11.0, -10.72, PAVED, PAVED + 0.72, 0.28, 7) // where one smokes

  // ---- two telephones in boxes of glass, green ones, and the plan of the roads
  for (const a of [59, 61.6]) {
    const x0 = -12.6,
      x1 = -11.6
    for (const x of [x0, x1]) for (const e of [-0.5, 0.5]) block(a + e, x - 0.03, x + 0.03, PAVED, 2.5, 0.06, 7)
    block(a, x0 - 0.06, x1 + 0.06, 2.26, 2.56, 1.1, 7)
    for (const back of [false, true]) flank(a - 0.5, a + 0.5, back ? x0 - 0.08 : x1 + 0.08, 2.29, 2.53, 10, uvOf('phone'), { z: 130, back })
    for (const e of [-0.57, 0.57]) board(r, F + a + e, x0, x1, 2.29, 2.53, 10, uvOf('phone'), { z: 130 })
    block(a, x0 + 0.1, x0 + 0.4, 1.12, 1.62, 0.42, 17, { z: 9, w: 1, col: [0.16, 0.72, 0.38] })
    block(a, x0 + 0.05, x0 + 0.5, 0.98, 1.05, 0.8, 7)
    lamp(r, F + a, (x0 + x1) / 2, 2.2, 130, 0.25, false, TUBE, 2600)
  }
  flank(44, 48, -10.6, 0.95, 3.45, 10, uvOf('plan'), { z: 95 })
  flank(44, 48, -10.68, 0.95, 3.45, 7, [0, 0, 1, 1], { back: true })
  for (const a of [44.2, 47.8]) block(a, -10.72, -10.62, PAVED, 3.5, 0.1, 7)
  flank(16, 28.6, -9.6, 0.42, 1.3, 9, uvOf('stay'), { z: 40, w: 1.4 })
  for (const a of [16.1, 22.3, 28.5]) block(a, -9.68, -9.62, PAVED, 1.35, 0.06, 7)

  // ---- masts where the two rows of cars stand back to back
  for (const a of [12, 48, 84, 121, 158, 194]) {
    block(a, 10.58, 10.82, 0, 11.6, 0.24, 7)
    block(a, 8.6, 12.8, 11.55, 11.68, 0.14, 7)
    for (const x of [8.7, 12.7]) lamp(r, F + a, x, 11.4, 9000, 0.42, false, MERC, 30000)
  }
  // and two for the lorries
  for (const a of [40, 130]) {
    block(a, 40.2, 40.5, 0, 11.6, 0.3, 7)
    lamp(r, F + a, 38.8, 11.4, 9000, 0.42, false, MERC, 30000)
    block(a, 38.6, 40.4, 11.55, 11.68, 0.14, 7)
  }
}
