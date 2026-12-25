import { uvOf } from './atlas.js'
import { HALF, EDGE, FINISH, PITS, WALL, BOXES } from './track.js'
import { CLOCK, BOARD } from './panel.js'

// The circuit in the fields, as one sees it at night: a track, kerbs, grass, gravel and rails, and light only where somebody needs it. The
// bends have lamps on masts, with a generator humming at the foot of each. The long straight has none. To the right of the finishing
// straight are the pits, with a tower and a row of boxes, to the left a bank with a few steps on it. Far off there is a hill with two peaks.
// Its shape, and where everything ends, is in track.js; who is there, in laps.js.
const sm = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  },
  h = (n) => {
    const s = Math.sin(n * 127.1) * 43758.5453
    return s - Math.floor(s)
  }
const ROAD = 62, // materials, see shade.js
  CURB = 63,
  LAND = 64,
  TYRES = 65,
  TREES = 66,
  MESH = 67,
  LOW = -0.45, // how high the land around it lies
  ROOM = 6.4 // how deep a box in the pits is

export function circuit({ net, geo, Geo, strip, box, board, lamp, pos, MERC, SOD, TUBE }) {
  const r = net.circuit,
    T = r.track,
    L = r.L,
    n = Math.round(L / 24),
    v = (a) => (s) => T.val(a, s),
    rail = [v(T.rail[0]), v(T.rail[1])],
    far = (s) => T.walls(s, 99)[1], // how far the pits go back, or the rail
    // a flat board along the track, that is seen from it: from a to b, d to the right
    flank = (a, b, d, y0, y1, mat, uv, o = {}) => {
      const [p, q] = d > 0 !== !!o.back ? [b, a] : [a, b]
      ;(o.g || geo(r, (a + b) / 2)).quad(
        pos(r, p, d, y0),
        pos(r, q, o.d1 ?? d, y0),
        pos(r, q, o.d1 ?? d, y1),
        pos(r, p, d, y1),
        uv,
        [mat, r.from + (a + b) / 2, o.z || 0, o.w || 0],
        o.col || [1, 1, 1],
      )
    },
    block = (s, x0, x1, y0, y1, len, mat, o) => box(r, s, x0, x1, y0, y1, len, mat, o)

  // ---- the track, and what lies beside it
  for (let i = 0; i < n; i++) {
    const a = (i * L) / n,
      b = a + L / n,
      m = (a + b) / 2,
      g = geo(r, m)
    // where everybody drives, and how hard they brake and turn there: that is where the rubber stays
    const wear = (s) => {
      const q = T.val(T.top, s),
        slow = (T.val(T.top, s - 4) ** 2 - T.val(T.top, s + 4) ** 2) / 16
      return Math.min(1, Math.max(0, slow / 7) + (q * q * Math.abs(T.val(T.k, s))) / 14)
    }
    strip(r, a, b, -HALF, 0, HALF, 0, ROAD, { g, flat: true, step: 2.5, col: (s) => [0.5 + T.val(T.side, s) / (2 * HALF), wear(s), 0] })
    for (const [j, side] of [
      [0, -1],
      [1, 1],
    ]) {
      const curb = (s) => T.val(T.kerb[j], s) > 0.5,
        any = curb(a) || curb(m) || curb(b),
        out = (s) => side * (HALF + (any ? EDGE : 0)),
        pits = side > 0 && (T.open(a) > 0.02 || T.open(b) > 0.02),
        end = pits ? far : rail[j],
        wide = (x0, y0, x1, y1, mat, o) => (side > 0 ? strip(r, a, b, x0, y0, x1, y1, mat, o) : strip(r, a, b, x1, y1, x0, y0, mat, o))
      if (any) {
        const c = { g, step: 2.5, u0: side > 0 ? 0 : 0.4, u1: side > 0 ? 0.4 : 0 }
        wide(side * HALF, 0, side * (HALF + 0.4), 0.05, CURB, c)
        wide(side * (HALF + 0.4), 0.05, side * (HALF + EDGE), 0.035, CURB, { ...c, u0: side > 0 ? 0.4 : 1.1, u1: side > 0 ? 1.1 : 0.4 })
      }
      if (pits) {
        strip(r, a, b, out, 0, end, 0, ROAD, { g, flat: true, step: 3, z: 1, col: [0, 0, 0] })
        if (a < 60 || a > L / 2 || b > 330) strip(r, a, b, end, 0, (s) => end(s) + 5, LOW, LAND, { g, flat: true, step: 4, col: [0, 0, 0] })
        continue
      }
      const col = (s) => [T.val(T.gravel[j], s), 0, 0]
      wide(out, 0, end, 0, LAND, { g, flat: true, step: 3, col })
      wide(end, 0, (s) => end(s) + side * 3, LOW, LAND, { g, flat: true, step: 4, col: [0, 0, 0] })
      // a rail on posts
      const x = (s) => end(s) + side * 0.06
      strip(r, a, b, x, 0.4, x, 0.72, 7, { g, step: 4 })
      for (let s = Math.ceil(a / 4) * 4; s < b; s += 4) board(r, s, x(s) - 0.05, x(s) + 0.05, 0, 0.76, 7, [0, 0, 1, 1], { g })
      // where cars end up there are tyres in front of it
      if (T.val(T.gravel[j], a) > 0.55 && T.val(T.gravel[j], b) > 0.55) {
        const y = (s) => end(s) - side * 0.62
        strip(r, a, b, y, 0, y, 1.06, TYRES, { g, step: 3 })
        wide(y, 1.06, (s) => end(s), 1.06, TYRES, { g, step: 3, z: 1 })
      }
    }
  }
  // the fields all around, in squares. Each is lit by the lamps of whatever piece of the track is closest.
  const fields = [],
    X = [Math.min(...r.px) - 210, Math.max(...r.px) + 210],
    Z = [Math.min(...r.pz) - 210, Math.max(...r.pz) + 210],
    CELL = 30,
    nearest = (x, z) => {
      let best = 1e9,
        at = 0
      for (let i = 0; i < r.n; i += 5) {
        const q = (r.px[i] - x) ** 2 + (r.pz[i] - z) ** 2
        if (q < best) {
          best = q
          at = i
        }
      }
      return [(at * L) / r.n, Math.sqrt(best)]
    }
  for (let x0 = X[0]; x0 < X[1]; x0 += CELL * 8)
    for (let z0 = Z[0]; z0 < Z[1]; z0 += CELL * 8) {
      const g = new Geo()
      for (let x = x0; x < Math.min(X[1], x0 + CELL * 8 - 1); x += CELL)
        for (let z = z0; z < Math.min(Z[1], z0 + CELL * 8 - 1); z += CELL) {
          const [s] = nearest(x + CELL / 2, z + CELL / 2)
          g.quad(
            [x, LOW, z + CELL],
            [x + CELL, LOW, z + CELL],
            [x + CELL, LOW, z],
            [x, LOW, z],
            [x, z, x + CELL, z + CELL],
            [LAND, r.from + s, 2, 0],
            [0, 0, 0],
          )
        }
      fields.push(g)
    }
  // and from there to where the sky begins
  const wide = new Geo(),
    F = 3300
  for (const [a, b, c, d] of [
    [X[0] - F, X[1] + F, Z[0] - F, Z[0]],
    [X[0] - F, X[1] + F, Z[1], Z[1] + F],
    [X[0] - F, X[0], Z[0], Z[1]],
    [X[1], X[1] + F, Z[0], Z[1]],
  ])
    wide.quad([a, LOW, d], [b, LOW, d], [b, LOW, c], [a, LOW, c], [a, c, b, d], [LAND, r.from + L / 2, 3, 0], [0, 0, 0])
  fields.push(wide)

  // ---- lamps on masts in the bends: on the outside, behind the rail
  const mast = (s, side, I = 130000, high = 11.5, more = 2.4) => {
    const x = (side > 0 ? far(s) : rail[0](s)) + side * more,
      to = -side
    block(s, x - 0.09, x + 0.09, LOW, high, 0.18, 7)
    block(s, x - 0.7, x + 0.7, LOW, 0.9, 1.5, 7) // what it gets its current from
    block(s, x - 0.05, x + 0.05, high - 0.1, high + 0.9, 3.0, 7)
    lamp(r, s, x + to * 0.3, high + 0.4, I, 1.25, true, MERC, 0).deep = 0
    for (const e of [-1.1, -0.36, 0.36, 1.1])
      for (const y of [0.12, 0.62])
        flank(s + e - 0.28, s + e + 0.28, x + to * 0.12, high + y, high + y + 0.36, 13, [0, 0, 1, 1], { z: 26000, col: MERC, back: true })
  }
  const from = T.from
  for (const [s, side] of [
    [from.first + 34, -1],
    [from.first + 88, -1],
    [from.esses + 30, 1],
    [from.esses2 + 34, -1],
    [from.hairpin + 16, 1],
    [from.hairpin + 52, 1],
    [from.arch + 40, -1],
    [from.eighty + 50, 1],
    [from.hairpin2 + 26, -1],
    [from.hairpin2 + 66, -1],
    [from.last + 60, -1],
    [from.last + 140, -1],
    [from.last2 + 40, -1],
    [from.last2 + 108, -1],
  ])
    mast(s, side)

  // ---- the pits: a wall, with tyres at its beginning; the lane; and a row of boxes with a gallery on top
  const DEEP = PITS.deep,
    BOX = [BOXES.from, BOXES.to],
    WIDE = BOXES.wide,
    TOP = 6.6
  strip(r, WALL.from + WALL.nose, WALL.to, WALL.at - WALL.thick, 0, WALL.at - WALL.thick, 1.05, 2, { step: 6 })
  strip(r, WALL.from + WALL.nose, WALL.to, WALL.at + WALL.thick, 0, WALL.at + WALL.thick, 1.05, 2, { step: 6 })
  strip(r, WALL.from + WALL.nose, WALL.to, WALL.at - WALL.thick, 1.05, WALL.at + WALL.thick, 1.05, 2, { u0: 1, u1: 1.3, step: 6 })
  strip(r, 140, 236, WALL.at, 1.72, WALL.at, 1.78, 7, { step: 6 })
  for (let s = 140; s <= 236; s += 6) board(r, s, WALL.at - 0.04, WALL.at + 0.04, 1.05, 1.76, 7, [0, 0, 1, 1])
  {
    const a = WALL.from,
      b = a + WALL.nose,
      [x0, x1] = [WALL.at - WALL.wide, WALL.at + WALL.wide]
    board(r, a, x0, x1, 0, 1.06, TYRES, [0, 1.06, 2.2, 0], { w: 1 })
    strip(r, a, b, x0, 0, x0, 1.06, TYRES)
    strip(r, a, b, x1, 0, x1, 1.06, TYRES)
    strip(r, a, b, x0, 1.06, x1, 1.06, TYRES, { z: 1 })
    board(r, a - 0.05, x0 + 0.2, x1 - 0.2, 1.1, 1.75, 18, [-0.9, 0, 0.9, 0.65])
    box(r, a, WALL.at - 0.05, WALL.at + 0.05, 0, 2.3, 0.1, 7)
    board(r, a - 0.06, WALL.at - 0.14, WALL.at + 0.14, 2.05, 2.33, 12, [0, 0, 1, 1], { z: 5000, w: 0.3, col: [1, 0.55, 0.06] })
  }
  // the boxes: shutters, and some that are open, with light in them
  for (let k = 0; BOX[0] + (k + 1) * WIDE <= BOX[1]; k++) {
    const a = BOX[0] + k * WIDE,
      b = a + WIDE
    if (BOXES.open.includes(k)) {
      // a room with a bench along its back, a cupboard, a pile of tyres, and light from two tubes
      const back = DEEP + ROOM,
        m = (a + b) / 2,
        left = k % 2 ? -1 : 1
      flank(a + 0.3, b - 0.3, back, 0, 3.1, 9, uvOf(k % 2 ? 'boxA' : 'boxB'), { z: 1, w: 7 })
      board(r, a + 0.3, DEEP, back, 0, 3.1, 26, [0, 3.1, ROOM, 0], { z: 1 })
      board(r, b - 0.3, DEEP, back, 0, 3.1, 26, [0, 3.1, ROOM, 0], { z: 1 })
      strip(r, a + 0.3, b - 0.3, DEEP - 0.1, 0.012, back, 0.012, 25, { flat: true, step: 5, z: 2.4 })
      strip(r, a + 0.3, b - 0.3, DEEP, 3.1, back, 3.1, 2, { step: 5 })
      for (const d of [2.1, 5.2]) lamp(r, m + (d > 3 ? 0.3 : -0.3), DEEP + d, 3.0, 760, 0.62, true, TUBE, 5200).deep = -2
      block(m + left * 2.1, back - 1.5, back - 0.25, 0.1, 1.15, 0.7, 13, { z: 1.6, col: [0.5, 0.03, 0.02] })
      for (const e of [0, 0.66]) {
        const x = DEEP + 1.1 + e
        block(m - left * 2.2, x - 0.3, x + 0.3, 0, 0.84, 0.6, TYRES, { uv: [2.5, 0.84, 3.1, 0], w: 1 })
      }
    } else flank(a + 0.3, b - 0.3, DEEP + 0.25, 0, 2.95, 27, [0, 2.95, WIDE - 0.6, 0])
    flank(a - 0.3, a + 0.3, DEEP, 0, 3.2, 2, [0, 0, 3.2, 0.6])
    flank(a + 0.3, b - 0.3, DEEP, 2.95, 3.2, 2, [3, 0, 3.2, 5])
    if (k % 2) board(r, a, DEEP - 0.85, DEEP - 0.15, 2.5, 3.0, 9, uvOf('no' + ((k >> 1) % 8)), { z: 8, w: 1.4 })
  }
  // above them a gallery with glass, and a roof one can stand on
  flank(BOX[0], BOX[1] - 1, DEEP, 3.2, 3.62, 2, [0, 0, 0.4, 190])
  strip(r, BOX[0], BOX[1] - 1, DEEP - 1.7, 3.3, DEEP, 3.3, 2, { u0: 0, u1: 1.7, step: 8 })
  strip(r, BOX[0], BOX[1] - 1, DEEP - 1.7, 3.3, DEEP - 1.7, 3.58, 2, { step: 8 })
  strip(r, BOX[0], BOX[1] - 1, DEEP - 1.68, 4.4, DEEP - 1.68, 4.46, 7, { step: 8 })
  for (let s = BOX[0]; s < BOX[1]; s += 2.8) board(r, s, DEEP - 1.7, DEEP - 1.64, 3.58, 4.46, 7, [0, 0, 1, 1])
  flank(BOX[0], BOX[1] - 1, DEEP, 3.62, TOP, 8, [0, 3.0, 189, 0], { z: 0.37, w: 0, col: [0.8, 0.82, 0.85] })
  strip(r, BOX[0], BOX[1] - 1, DEEP - 0.5, TOP, DEEP + 9, TOP, 2, { u0: 0, u1: 3, step: 12 })
  flank(BOX[0], BOX[1] - 1, DEEP - 0.5, TOP, TOP + 0.35, 2, [0, 0, 0.35, 190])
  box(r, BOX[1] - 1, DEEP, DEEP + 9, 0, TOP, 0.3, 2, { uv: [0, 0, 6, 9] })
  box(r, BOX[0], DEEP, DEEP + 9, 0, TOP, 0.3, 2, { uv: [0, 0, 6, 9] })
  for (let s = BOX[0] + 7; s < BOX[1]; s += 16.8) lamp(r, s, DEEP - 0.9, 3.22, 760, 0.75, true, TUBE, 5200).deep = -2
  // its name, along the roof
  for (const s of [150, 246]) {
    flank(s - 11, s + 11, DEEP - 0.55, TOP + 0.55, TOP + 3.3, 10, uvOf('shiho'), { z: 95 })
    flank(s - 11, s + 11, DEEP - 0.45, TOP + 0.45, TOP + 3.4, 7, [0, 0, 1, 1])
  }
  // the tower, where somebody sees everything. It has a clock.
  {
    const s = 92,
      x = DEEP + 0.4
    block(s, x, x + 9, 0, 11.4, 11, 26, { z: 2, uv: [0, 11.4, 9, 0] })
    block(s, x - 0.7, x + 9.4, 11.4, 14.0, 12, 8, { z: 0.61, w: 0, uv: [0, 2.6, 12, 0], col: [0.8, 0.82, 0.85] })
    block(s, x - 1, x + 9.8, 14.0, 14.4, 12.8, 2, { uv: [0, 0, 0.4, 10] })
    flank(s - 1.7, s + 1.7, x - 0.08, 8.6, 9.99, 23, CLOCK, { z: 60 })
    flank(s - 1.9, s + 1.9, x - 0.05, 8.4, 10.2, 7, [0, 0, 1, 1])
    board(r, s - 5.6, x + 0.8, x + 4.6, 8.4, 9.95, 23, CLOCK, { z: 60 })
    board(r, s - 6.9, x + 6, x + 6.6, 14.4, 20, 7, [0, 0, 1, 1])
    board(r, s - 6.95, x + 6.1, x + 6.5, 19.8, 20.2, 12, [0, 0, 1, 1], { z: 4200, w: 0.5, col: [1, 0.1, 0.05] })
  }
  // lamps along the straight
  for (const s of [22, 84, 146, 208, 270, 332]) {
    const x = s > BOX[0] - 12 && s < BOX[1] ? DEEP - 0.3 : WALL.at + 0.5
    block(s, x - 0.08, x + 0.08, 0, 12.2, 0.16, 7)
    block(s, x - 1.2, x + 0.1, 12.1, 12.25, 0.14, 7)
    lamp(r, s, x - 1.3, 12.0, 15000, 0.7, false, MERC, 30000)
  }

  // ---- over the line: a beam with the name of the place and lamps that are green, because the track is open; and further down the board
  const beam = (s, y, x0, x1) => {
    block(s, x0 - 0.14, x0 + 0.14, 0, y + 1.5, 0.28, 7)
    block(s, x1 - 0.14, x1 + 0.14, 0, y + 1.5, 0.28, 7)
    for (const q of [y, y + 1.4]) block(s, x0, x1, q, q + 0.12, 0.3, 7)
    for (let x = x0; x < x1 - 1; x += 1.4) board(r, s, x, x + 0.08, y, y + 1.4, 7, [0, 0, 1, 1])
  }
  beam(FINISH, 5.6, -8.6, WALL.at)
  board(r, FINISH - 0.2, -5.4, 4.6, 5.62, 6.98, 9, uvOf('shiho'), { z: 40, w: 26 })
  for (const x of [5.4, 6.0, 6.6, 7.2])
    board(r, FINISH - 0.22, x - 0.2, x + 0.2, 6.1, 6.5, 13, [0, 0, 1, 1], { z: 900, col: [0.1, 1, 0.45] })
  beam(252, 5.4, -8.6, WALL.at)
  block(252.1, -4.4, 4.4, 5.2, 7.2, 0.3, 7)
  board(r, 251.8, -4.2, 4.2, 5.32, 7.08, 23, BOARD, { z: 95 })

  // ---- across from there a bank with steps, a fence in front of it, and two machines at the top: there is no place without them
  const bank = [40, 330],
    foot = -9.6
  strip(r, bank[0] - 14, bank[1] + 14, -23, 3.2, foot - 0.6, 0, LAND, { flat: true, step: 8, col: [0, 0, 0] })
  strip(r, bank[0] - 14, bank[1] + 14, -40, LOW, -23, 3.2, LAND, { flat: true, step: 8, col: [0, 0, 0] })
  for (let k = 0; k < 7; k++) {
    const x = -12.4 - k * 1.2,
      y = 0.62 + k * 0.42
    strip(r, 118, 250, x - 1.0, y, x, y, 2, { u0: 0.6, u1: 1.3, step: 11 })
    strip(r, 118, 250, x, y - 0.42, x, y, 2, { u0: 0.1, u1: 0.5, step: 11 })
  }
  strip(r, bank[0], bank[1], foot, 0.9, foot, 3.5, MESH, { step: 6, u0: 0, u1: 2.6 })
  for (let s = bank[0]; s <= bank[1]; s += 6) board(r, s, foot - 0.04, foot + 0.04, 0, 3.55, 7, [0, 0, 1, 1])
  for (const [i, name] of ['cola', 'coffee', 'tea'].entries()) {
    const s = 226 + i * 1.3
    block(s + 0.58, -21.4, -20.6, 3.0, 4.9, 1.16, 7)
    flank(s + 0.03, s + 1.13, -20.58, 3.08, 4.88, 10, uvOf(name), { z: 235 })
  }
  lamp(r, 228, -20.2, 4.0, 620, 1.4, true, [0.98, 0.94, 0.88], 0).deep = -2
  for (const s of [62, 108, 146, 184, 222, 270]) {
    block(s, -22.06, -21.94, 3, 9.4, 0.12, 7)
    lamp(r, s, -21.4, 9.3, 11000, 0.34, true, SOD, 15000).deep = 0
  }

  // ---- who pays for all this
  const ad = (s, side, name, w = 7, more = 1.4, y = 0.5) => {
    const d = rail[side < 0 ? 0 : 1](s) + side * more
    flank(s - w / 2, s + w / 2, d, y, y + w / 2, 9, uvOf(name), { z: 26, w: 0.25 })
    for (const e of [-w / 2 + 0.3, w / 2 - 0.3]) board(r, s + e, d + side * 0.06, d + side * 0.16, LOW, y + w / 2, 7, [0, 0, 1, 1])
  }
  ;[
    [from.first - 8, -1, 'r1'],
    [from.first + 62, -1, 'kaze'],
    [from.esses + 44, 1, 'r3'],
    [from.hairpin + 4, 1, 'r2'],
    [from.hairpin + 36, 1, 'kaze'],
    [from.arch + 58, -1, 'r0'],
    [from.eighty + 30, 1, 'r5'],
    [from.hairpin2 + 8, -1, 'r4'],
    [from.hairpin2 + 48, -1, 'kaze'],
    [from.last + 30, -1, 'r2'],
    [from.last + 96, -1, 'r1'],
    [from.last2 + 20, -1, 'r0'],
    [from.last2 + 76, -1, 'kaze'],
  ].forEach(([s, side, name]) => ad(s, side, name))
  // half a tyre, big enough to drive through
  {
    const s = from.arch - 26,
      R1 = 9.4,
      R0 = 7.4,
      g = geo(r, s),
      at = (a, R, z) => {
        const f = net.place(r, s),
          p = pos(r, s, Math.cos(a) * R, Math.sin(a) * R * 0.82, f)
        return p.map((q, k) => q + f.t[k] * z)
      },
      N = 26
    for (let i = 0; i < N; i++) {
      const a = Math.PI - (i / N) * Math.PI,
        b = Math.PI - ((i + 1) / N) * Math.PI,
        dat = (m, z = 0, w = 0) => [m, r.from + s, z, w],
        uv = uvOf('ring', 2),
        U = (q) => uv[0] + (uv[2] - uv[0]) * q
      for (const z of [-1, 1]) {
        const w = [at(a, R0, z), at(b, R0, z), at(b, R1, z), at(a, R1, z)]
        g.quad(
          ...(z < 0 ? w : [w[1], w[0], w[3], w[2]]),
          z < 0 ? [U(i / N), uv[1], U((i + 1) / N), uv[3]] : [U(0), uv[1], U(0.02), uv[3]],
          dat(9, 20, z < 0 ? 5 : 0),
        )
      }
      g.quad(at(a, R0, 1), at(b, R0, 1), at(b, R0, -1), at(a, R0, -1), [0, 0, 1, 1], dat(7))
      g.quad(at(a, R1, -1), at(b, R1, -1), at(b, R1, 1), at(a, R1, 1), [0, 0, 1, 1], dat(7))
    }
  }
  // so far to the bend: 200, 150, 100, 50
  for (const [to, side] of [
    [from.first + 6, -1],
    [from.last + 8, -1],
  ])
    for (const [i, m] of [200, 150, 100, 50].entries()) {
      const s = to - m,
        x = side * (HALF + 2.1)
      board(r, s, x - 0.42, x + 0.42, 0.45, 1.29, 9, uvOf('d' + i), { z: 60, w: 1.2 })
      block(s + 0.05, x - 0.03, x + 0.03, 0, 0.6, 0.05, 7)
    }
  // posts with reflectors along the edges, white on the left and orange on the right: all there is on the long straight
  for (let s = from.hairpin2 + 150; s < from.last; s += 25)
    for (const side of [-1, 1]) {
      const x = side * (HALF + 1.6)
      block(s + 0.06, x - 0.05, x + 0.05, 0, 0.8, 0.05, 7)
      board(r, s, x - 0.05, x + 0.05, 0.6, 0.76, 11, [0, 0, 1, 1], { z: 40, col: side < 0 ? [1, 1, 0.92] : [1, 0.52, 0.12] })
    }
  // where the marshals stand: a little roof on four legs, and a lamp
  for (const [s, side] of [
    [from.hairpin + 38, 1],
    [from.hairpin2 + 62, -1],
    [from.last + 132, -1],
    [from.first + 60, -1],
  ]) {
    const x = rail[side < 0 ? 0 : 1](s) + side * 3.6
    for (const a of [-1, 1]) for (const b of [-1, 1]) block(s + b, x + a - 0.04, x + a + 0.04, LOW, 2.5, 0.08, 7)
    block(s, x - 1.2, x + 1.2, 2.5, 2.62, 2.4, 2, { uv: [0, 0, 2.4, 0.2] })
    lamp(r, s, x, 2.4, 160, 0.3, true, TUBE, 2600).deep = -2
  }

  // ---- trees: rows of them behind the rails, thick in the north and the west, and a few by themselves
  const wood = [],
    tree = (x, z, w, high, turn, seed) => {
      const [s, off] = nearest(x, z)
      if (off < 40) return
      const g = (wood[Math.floor(seed * 97) % 6] ||= new Geo()),
        c = Math.cos(turn) * (w / 2),
        k = Math.sin(turn) * (w / 2)
      g.quad(
        [x - c, LOW, z - k],
        [x + c, LOW, z + k],
        [x + c, LOW + high, z + k],
        [x - c, LOW + high, z - k],
        [0, high, w, 0],
        [TREES, r.from + s, seed, high],
        [1, 1, 1],
      )
    }
  // a belt of cedars follows the track at a distance, on its outer side
  for (let s = 0; s < L; s += 11) {
    const f = net.place(r, s),
      out = -1
    for (const [far, high, w] of [
      [56, 13, 15],
      [70, 17, 17],
    ]) {
      const k = h(s * 0.37 + far)
      if (h(Math.floor(s / 90) * 1.7 + far) < 0.18) continue // a gap, and the fields beyond it
      if (s > from.hairpin2 + 230 && s < from.last - 40) continue // not in front of the hill
      const d = out * (far + 9 * k)
      tree(
        f.p[0] + f.r[0] * d,
        f.p[2] + f.r[2] * d,
        w,
        high * (0.75 + 0.5 * h(s * 1.3 + far)),
        Math.atan2(f.t[2], f.t[0]) + (k - 0.5),
        h(s + far * 3),
      )
    }
  }
  // and a few inside
  for (let i = 0; i < 26; i++) {
    const x = X[0] + 250 + h(i * 3.3) * (X[1] - X[0] - 500),
      z = Z[0] + 250 + h(i * 7.7) * (Z[1] - Z[0] - 500)
    tree(x, z, 7, 6 + 5 * h(i), h(i * 9.1) * 3, h(i * 5.5))
  }
  return [...fields, ...wood.filter(Boolean)]
}
