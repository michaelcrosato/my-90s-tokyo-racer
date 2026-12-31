import * as THREE from 'three/webgpu'
import { Geo } from './world.js'
import { M, range, loft, box, block, ball, tube, pipe, turned, quad } from './shapes.js'

// The middle of the dashboard: a radio, a cassette slot, three dials from the heater and a row of switches. There is no menu in
// this game, so these are its settings. What a thing does is what it would do in a car of the time, as far as that goes: the radio
// is the music, and on its other knob you tune in a language. The clock is put right with its two little buttons, and then it is that late:
// the light outside goes by it. On one side of it is a weather glass, which here says what the weather is to be, and on the other the
// wipers. At the very bottom is a dial for how quick the steering is. All of it is drawn once on one sheet, lit from behind.
//
// A place on the panel is u, metres to the right of its middle, and v, metres down from its upper edge. It leans back a little.
const O = [0, 0.868, -0.41],
  D = [0, -0.9522, 0.3055],
  N = [0, 0.3055, 0.9522]
const at = (u, v, w = 0) => [O[0] + u, O[1] + v * D[1] + w * N[1], O[2] + v * D[2] + w * N[2]]
const PX = 4096, // dots of the sheet for every metre
  SHEET = [1024, 2048]
const FACE = 60, // print that is lit from behind. dat.z: how brightly, dat.w: which light it hangs on
  uv = (x, y, w, h) => [x / SHEET[0], y / SHEET[1], (x + w) / SHEET[0], (y + h) / SHEET[1]],
  // the piece of the sheet behind a piece of the panel
  under = (u0, v0, u1, v1) => uv((u0 + 0.125) * PX, (v0 + 0.012) * PX, (u1 - u0) * PX, (v1 - v0) * PX)

// Everything you can touch. at: its middle; zoom and lean: how it is looked at; next to what it lies is worked out from the places.
// A dial has marks from -a to a degrees. The order is the order of the lights.
// where the digits of the clock are on the sheet: the big wheel by the water shows them as well (places.js)
export const CLOCK = uv((-0.033 + 0.125) * PX, (0.0145 + 0.012) * PX, 0.066 * PX, 0.027 * PX)
// and the board beside the circuit, which has nothing to do with the dashboard: it only has to change now and then as well
export const BOARD = uv(0, 1792, 1024, 214)
const KEY = [0.182, 0.806, -0.41],
  LEVER = [0, 0.55, -0.2]
// The car's papers (papers.js) stand beside each other: the middle of each, which way its cover looks, and its size when it is closed.
export const TRAY = {
  book: { p: [-0.312, 0.842, -0.419], n: [0, 0.503, 0.864], size: [0.124, 0.16, 0.012] },
  map: { p: [-0.189, 0.849, -0.404], n: [0.09, 0.46, 0.883], size: [0.1, 0.195, 0.013] },
  // (the card of the tape comes out of the slot with it, folded, lying on it)
  card: { p: at(0.03, 0.13, -0.03), n: D.map((v) => -v), size: [0.075, 0.053, 0.001] },
  // (and an order sheet comes in through the window, from whoever stands there: city.js)
  order: { p: [0.72, 1.02, -0.2], n: [-0.62, 0.42, 0.66], size: [0.3, 0.2125, 0.004] },
}
// The slot the tape is in: a place on the line it comes out along, and which way its long side, the upper edge of its label and the
// label look while it is in there.
export const SLOT = { at: (w) => at(-0.008, 0.142, w), x: [1, 0, 0], y: N.map((v) => -v), z: D.map((v) => -v) }
export const THINGS = {
  key: { p: KEY, r: 0.045, zoom: 44, lean: [0.03, -0.05, 0.02] },
  music: { u: -0.073, v: 0.082, r: 0.03, turn: 135, steps: 11 },
  lang: { u: 0.073, v: 0.082, r: 0.03, turn: 0 },
  eject: { u: 0.073, v: 0.142, r: 0.02 },
  cam: { u: -0.075, v: 0.215, r: 0.034, turn: 55, steps: 3 },
  sound: { u: 0, v: 0.215, r: 0.034, turn: 135, steps: 11 },
  shake: { u: 0.075, v: 0.215, r: 0.034, turn: 60, steps: 4 },
  help: { u: -0.0855, v: 0.284, r: 0.026 },
  buzz: { u: -0.0285, v: 0.284, r: 0.026 },
  view: { u: 0.0285, v: 0.284, r: 0.026 },
  full: { u: 0.0855, v: 0.284, r: 0.026 },
  gears: { p: [0.004, 0.66, -0.21], r: 0.06, zoom: 46, lean: [0, 0.02, 0.09] },
  book: { p: TRAY.book.p, r: 0.085, zoom: 40, lean: [-0.08, -0.02, 0.02] },
  sky: { u: -0.082, v: 0.031, r: 0.026, turn: 58, steps: 3, lean: [-0.03, -0.02, 0.05] },
  wipe: { u: 0.082, v: 0.031, r: 0.026, turn: 62, steps: 4, lean: [-0.03, -0.02, 0.05] },
  map: { p: TRAY.map.p, r: 0.085, zoom: 44, lean: [-0.05, -0.02, 0.03] },
  clock: { u: 0, v: 0.028, r: 0.036, from: [0.1, -0.17, 0.1], lean: [0, -0.02, 0.05] },
  steer: { u: -0.0655, v: 0.342, r: 0.034, turn: 60, steps: 5, zoom: 36, lean: [-0.03, 0.02, 0.09] },
}
export const NAMES = Object.keys(THINGS),
  LIGHTS = NAMES.length + 1 // one for each, and the first for everything else
for (const t of Object.values(THINGS)) {
  // where finger and thumb take it, or where one finger presses it
  t.hold = t.p ? null : t.turn === undefined ? at(t.u + 0.005, t.v + 0.007, 0.008) : at(t.u, t.v, 0.011)
  t.p ||= at(t.u, t.v)
  t.zoom ||= t.v < 0.17 ? 31 : 34
  t.lean ||= [0.02, -0.1, 0.05]
}
// and how thick it is there
for (const [wide, ...names] of [
  [0.025, 'music', 'lang', 'steer'],
  [0.0216, 'sky', 'wipe'],
  [0.037, 'cam', 'sound', 'shake'],
  [0.008, 'key'],
])
  for (const n of names) THINGS[n].wide = wide
THINGS.clock.hold = at(0.0425, 0.0275, 0.008) // on its buttons
THINGS.key.hold = [KEY[0], KEY[1], KEY[2] + 0.03]
THINGS.gears.hold = [0.004, 0.712, -0.214]
THINGS.gears.from = [0.1, 0.06, 0.13]
THINGS.key.from = [-0.055, -0.07, 0.16] // round the left side of the wheel
// one lays a finger on them, on the right and low down, where there is nothing to read
for (const n of ['book', 'map']) {
  const { p, n: out, size } = TRAY[n],
    l = Math.hypot(out[1], out[2]),
    up = [0, out[2] / l, -out[1] / l]
  THINGS[n].hold = p.map((v, i) => v + (i ? 0 : size[0] * 0.24) - up[i] * size[1] * 0.3 + out[i] * (size[2] / 2 + 0.002))
}
const light = (name) => NAMES.indexOf(name) + 1 // 0 is the light behind everything else

// ---------------------------------------------------------------- what stays where it is
export function console_(g) {
  const trim = { col: [0.017, 0.017, 0.019] },
    face = (u0, v0, u1, v1, l, w = 0.0012, k = 1, z = 1) => {
      // k makes the print darker or brighter than the rest
      const a = at(u0, v1, w),
        b = at(u1, v1, w),
        c = at(u1, v0, w),
        d = at(u0, v0, w)
      g.quad(a, b, c, d, under(u0, v0, u1, v1), [FACE, 0, z * k, l], [1, 1, 1], 1, N)
    }
  // the body, with the face of it a little proud of the dashboard
  block(g, [0, 0.684, -0.381], [0.128, 0.19, 0.03], 0.012, 54, { ...trim, lean: -0.06096 })
  // each unit sits in a frame of its own
  for (const [v0, v1] of [
    [0.052, 0.112],
    [0.12, 0.162],
    [0.172, 0.258],
    [0.264, 0.304],
    [0.312, 0.374],
  ]) {
    const e = 0.112,
      ring = (o, w) => [at(-e - o, v0 - o, w), at(e + o, v0 - o, w), at(e + o, v1 + o, w), at(-e - o, v1 + o, w), at(-e - o, v0 - o, w)]
    loft(g, [ring(0.003, 0), ring(0.002, 0.0022), ring(0.0004, 0.0022), ring(0, 0.0006)], 53, { wrap: true })
  }
  face(-0.05, 0.012, 0.05, 0.044, 0, 0.0012, 1.3) // the clock
  face(-0.112, 0.052, 0.112, 0.112, 0, 0.0007)
  face(-0.112, 0.12, 0.112, 0.162, 0, 0.0007)
  face(-0.112, 0.172, 0.112, 0.258, 0, 0.0007)
  face(-0.112, 0.312, 0.112, 0.374, 0, 0.0007)
  // what belongs to one thing hangs on a light of its own
  for (const n of ['music', 'lang', 'cam', 'sound', 'shake', 'steer']) {
    const t = THINGS[n],
      e = t.v < 0.17 ? 0.0285 : n === 'steer' ? 0.03 : 0.036
    face(t.u - e, t.v - e, t.u + (n === 'steer' ? 0.062 : e), t.v + (t.v < 0.17 ? 0.0285 : n === 'steer' ? 0.03 : 0.042), light(n), 0.0012)
  }
  // the lighter, and the lid of the ashtray, which nobody in this car opens
  turned(
    g,
    [
      [0.0125, 0],
      [0.0125, 0.003],
      [0.0108, 0.0042],
      [0.0092, 0.0036],
      [0.0088, 0.0095],
      [0.0005, 0.0102],
    ].map(([r, z]) => [r, z]),
    at(0.0265, 0.343),
    59,
    {
      n: 20,
      along: 'z',
      col: [0.02, 0.02, 0.021],
    },
  )
  quad(g, at(0.052, 0.366, 0.0022), at(0.106, 0.366, 0.0022), at(0.106, 0.321, 0.0034), at(0.052, 0.321, 0.0034), 53)

  for (const n of ['sky', 'wipe']) {
    const { u, v } = THINGS[n]
    face(u - 0.0285, v - 0.0235, u + 0.0285, v + 0.0195, light(n), 0.0012)
  }
  // the slot for the cassette
  quad(g, at(-0.062, 0.152, 0.0014), at(0.046, 0.152, 0.0014), at(0.046, 0.132, 0.0014), at(-0.062, 0.132, 0.0014), 51)
  loft(
    g,
    [
      range(1, (k) => at(-0.06 + 0.104 * k, 0.134, 0.0016)),
      range(1, (k) => at(-0.06 + 0.104 * k, 0.137, 0.0045)),
      range(1, (k) => at(-0.06 + 0.104 * k, 0.15, 0.003)),
    ],
    59,
    { col: [0.012, 0.012, 0.013] },
  )
  // the lock of the ignition, and what is written round it
  const ring = (r, z) => [r, z]
  turned(
    g,
    [ring(0.0225, -0.012), ring(0.0225, 0.002), ring(0.0205, 0.0045), ring(0.016, 0.0045), ring(0.0145, 0.001), ring(0.001, 0.001)],
    KEY,
    53,
    { along: 'z', n: 28 },
  )
  turned(g, [ring(0.0125, 0), ring(0.0125, 0.004), ring(0.0112, 0.0052), ring(0.001, 0.0052)], KEY, M.CHROME, { along: 'z', n: 24 })
  const K = (x, y) => [KEY[0] + x, KEY[1] + y, KEY[2] + 0.0052]
  g.quad(
    K(-0.036, -0.03),
    K(0.036, -0.03),
    K(0.036, 0.036),
    K(-0.036, 0.036),
    uv(0, 1424, 295, 270),
    [FACE, 0, 1, light('key')],
    [1, 1, 1],
    1,
    [0, 0, 1],
  )
  // which gate the lever is in
  const L = (x, z) => [x, 0.5615, z]
  g.quad(
    L(-0.05, -0.118),
    L(0.05, -0.118),
    L(0.05, -0.162),
    L(-0.05, -0.162),
    uv(320, 1424, 256, 112),
    [FACE, 0, 1, light('gears')],
    [1, 1, 1],
    1,
    [0, 1, 0],
  )
  // the tray the papers stand in
  box(g, -0.41, -0.131, 0.75, 0.78, -0.43, -0.355, 54, trim)
}

const CAN = [-0.255, 0.9265, -0.655],
  CHARM = [-0.222, 1.258, -0.405] // where it hangs from: the upper edge of the windscreen

// ---------------------------------------------------------------- what moves
// one heap of triangles; each part knows which corners are its own and what it turns round
export function moving() {
  const g = new Geo(),
    parts = {},
    part = (name, pivot, f) => {
      const from = g.z.length
      f()
      parts[name] = { from, to: g.z.length, pivot, w: [0, 0, 0], d: [0, 0, 0] }
    },
    // a knob on the panel: its profile, turned round N
    knob = (name, r, h, ribs) => {
      const { u, v } = THINGS[name],
        c = at(u, v),
        prof = [
          [r * 1.1, 0.0006],
          [r * 1.1, 0.003],
          [r, 0.0045],
          [r * 0.94, h * 0.9],
          [r * 0.86, h],
          [r * 0.5, h * 0.985],
          [0.0005, h * 0.98],
        ],
        n = ribs * 4
      part(name, c, () => {
        loft(
          g,
          prof.map(([q, a], i) =>
            range(n, (t, k) => {
              const b = t * Math.PI * 2,
                e = i > 1 && i < 4 ? q * (k % 4 < 2 ? 1 : 0.95) : q
              return [0, 1, 2].map((m) => c[m] + (m === 0 ? Math.cos(b) * e : 0) - D[m] * Math.sin(b) * e + N[m] * a)
            }),
          ),
          59,
          { wrap: true, col: [0.014, 0.014, 0.015] },
        )
        // the line that says where it points
        const P = (x, y, a) => at(u + x, v - y, a)
        g.quad(
          P(-0.0012, r * 0.35, h + 0.0006),
          P(0.0012, r * 0.35, h + 0.0006),
          P(0.0012, r * 0.92, h + 0.0002),
          P(-0.0012, r * 0.92, h + 0.0002),
          uv(16, 1720, 8, 8),
          [FACE, 0, 1.6, light(name)],
          [1, 1, 1],
          1,
          N,
        )
      })
    }
  knob('music', 0.0125, 0.014, 14)
  knob('lang', 0.0125, 0.014, 14)
  knob('sky', 0.0108, 0.012, 12)
  knob('wipe', 0.0108, 0.012, 12)
  for (const n of ['cam', 'sound', 'shake']) knob(n, 0.0185, 0.017, 12)
  knob('steer', 0.0155, 0.015, 12)
  // the two buttons that put the clock right
  part('clock', at(0.0425, 0.028), () => {
    for (const v of [0.0212, 0.0348]) {
      const u = 0.0425,
        E = (e, w) => [
          at(u - 0.0058 + e, v - 0.0048 + e, w),
          at(u + 0.0058 - e, v - 0.0048 + e, w),
          at(u + 0.0058 - e, v + 0.0048 - e, w),
          at(u - 0.0058 + e, v + 0.0048 - e, w),
          at(u - 0.0058 + e, v - 0.0048 + e, w),
        ]
      loft(g, [E(0, 0.0004), E(0, 0.0034), E(0.0008, 0.0042)], 59, { wrap: true, col: [0.013, 0.013, 0.014] })
      g.quad(
        ...[3, 2, 1, 0].map((i) => E(0.0008, 0.0042)[i]),
        under(u - 0.005, v - 0.004, u + 0.005, v + 0.004),
        [FACE, 0, 1.2, light('clock')],
        [1, 1, 1],
        1,
        N,
      )
    }
  })
  // switches that rock: lit symbol, dark cap
  for (const n of ['help', 'buzz', 'view', 'full']) {
    const { u, v } = THINGS[n]
    part(n, at(u, v, -0.004), () => {
      const E = (e, w) => [
        at(u - 0.0255 + e, v - 0.0165 + e, w),
        at(u + 0.0255 - e, v - 0.0165 + e, w),
        at(u + 0.0255 - e, v + 0.0165 - e, w),
        at(u - 0.0255 + e, v + 0.0165 - e, w),
        at(u - 0.0255 + e, v - 0.0165 + e, w),
      ]
      loft(g, [E(0, -0.002), E(0, 0.0045), E(0.0012, 0.006)], 59, { wrap: true, col: [0.013, 0.013, 0.014] })
      g.quad(
        ...[3, 2, 1, 0].map((i) => E(0.0012, 0.006)[i]),
        under(u - 0.0243, v - 0.0153, u + 0.0243, v + 0.0153),
        [FACE, 0, 1, light(n)],
        [1, 1, 1],
        1,
        N,
      )
    })
  }
  {
    const { u, v } = THINGS.eject
    part('eject', at(u, v), () => {
      const E = (e, w) => [
        at(u - 0.0145 + e, v - 0.0095 + e, w),
        at(u + 0.0145 - e, v - 0.0095 + e, w),
        at(u + 0.0145 - e, v + 0.0095 - e, w),
        at(u - 0.0145 + e, v + 0.0095 - e, w),
        at(u - 0.0145 + e, v - 0.0095 + e, w),
      ]
      loft(g, [E(0, 0), E(0, 0.005), E(0.001, 0.006)], 59, { wrap: true, col: [0.013, 0.013, 0.014] })
      g.quad(
        ...[3, 2, 1, 0].map((i) => E(0.001, 0.006)[i]),
        under(u - 0.0135, v - 0.0085, u + 0.0135, v + 0.0085),
        [FACE, 0, 1, light('eject')],
        [1, 1, 1],
        1,
        N,
      )
    })
  }
  // a can of coffee, for whoever has been given one (can.js). It stands on the dashboard in front of whoever films.
  part('can', CAN, () => {
    const [x, y, z] = CAN,
      ring = (r, a) => range(20, (t) => [x + Math.cos(t * 6.2832) * r, y + a, z + Math.sin(t * 6.2832) * r]),
      band = (a, b, r, mat, col) => loft(g, [ring(r, a), ring(r, b)], mat, { wrap: true, col })
    band(0.0, 0.006, 0.0235, M.CHROME)
    band(0.006, 0.03, 0.0262, 59, [0.075, 0.03, 0.012])
    band(0.03, 0.036, 0.0263, 59, [0.5, 0.36, 0.09])
    band(0.036, 0.074, 0.0262, 59, [0.42, 0.38, 0.29])
    band(0.074, 0.08, 0.0263, 59, [0.5, 0.36, 0.09])
    band(0.08, 0.096, 0.0262, 59, [0.075, 0.03, 0.012])
    loft(g, [ring(0.0262, 0.096), ring(0.0235, 0.102), ring(0.0225, 0.104), ring(0.0215, 0.1), ring(0.0005, 0.1)], M.CHROME, { wrap: true })
    // the cup on its label, steam and all
    const face = (u, v, r = 0.0266) => {
      const a = 1.15 + u / r
      return [x + Math.cos(a) * r, y + v, z + Math.sin(a) * r]
    }
    for (const [u0, u1, v0, v1] of [
      [-0.007, 0.005, 0.045, 0.054],
      [0.005, 0.0085, 0.047, 0.0525],
      [-0.0045, -0.0032, 0.057, 0.065],
      [-0.0008, 0.0005, 0.058, 0.067],
      [0.0028, 0.0041, 0.057, 0.065],
    ])
      quad(g, face(u1, v0), face(u0, v0), face(u0, v1), face(u1, v1), 59, { col: [0.075, 0.03, 0.012] })
  })
  // A charm from a shrine, for whoever has asked for one (can.js): a small bag of red brocade on a string, off to the left, where it hides nothing
  part('charm', CHARM, () => {
    const [x, y, z] = CHARM,
      gold = { col: [0.52, 0.36, 0.09] },
      low = y - 0.058
    for (const s of [-1, 1])
      tube(g, [x + s * 0.0006, y, z], [x + s * 0.0042, low + 0.006, z], 0.0008, 0.0008, 59, { n: 5, col: [0.62, 0.58, 0.46] })
    block(g, [x, low + 0.004, z], [0.0066, 0.0038, 0.0036], 0.003, 59, { e: 2, ...gold })
    block(g, [x, low - 0.0265, z], [0.0172, 0.0262, 0.0044], 0.0042, 59, { col: [0.37, 0.016, 0.02] })
    // what is woven into it: a panel, and a pattern of small squares
    quad(
      g,
      [x - 0.0052, low - 0.046, z + 0.0047],
      [x + 0.0052, low - 0.046, z + 0.0047],
      [x + 0.0052, low - 0.01, z + 0.0047],
      [x - 0.0052, low - 0.01, z + 0.0047],
      59,
      gold,
    )
    quad(
      g,
      [x - 0.0034, low - 0.043, z + 0.005],
      [x + 0.0034, low - 0.043, z + 0.005],
      [x + 0.0034, low - 0.013, z + 0.005],
      [x - 0.0034, low - 0.013, z + 0.005],
      59,
      { col: [0.6, 0.57, 0.48] },
    )
    for (let i = 0; i < 5; i++)
      for (const s of [-1, 1]) {
        const a = x + s * 0.0112,
          b = low - 0.0105 - i * 0.0082,
          e = 0.0021
        quad(g, [a, b - e, z + 0.0047], [a + e, b, z + 0.0047], [a, b + e, z + 0.0047], [a - e, b, z + 0.0047], 59, gold)
      }
  })
  // the key: a flat black head, and a tag on a ring that says which button turns it
  const [kx, ky, kz] = KEY
  part('key', KEY, () => {
    box(g, kx - 0.0011, kx + 0.0011, ky - 0.004, ky + 0.004, kz + 0.004, kz + 0.016, M.CHROME)
    block(g, [kx, ky, kz + 0.029], [0.0036, 0.0155, 0.0145], 0.0034, 59, { col: [0.012, 0.012, 0.013] })
    for (const s of [-1, 1])
      quad(
        g,
        [kx + s * 0.0038, ky - 0.004, kz + 0.022],
        [kx + s * 0.0038, ky - 0.004, kz + 0.034],
        [kx + s * 0.0038, ky + 0.004, kz + 0.034],
        [kx + s * 0.0038, ky + 0.004, kz + 0.022],
        M.CHROME,
      )
  })
  part('tag', [kx, ky - 0.006, kz + 0.041], () => {
    const c = [kx, ky - 0.0135, kz + 0.043]
    pipe(
      g,
      range(20, (t) => [c[0] + Math.sin(t * 6.2832) * 0.0085, c[1] + Math.cos(t * 6.2832) * 0.0085, c[2] + Math.sin(t * 6.2832) * 0.002]),
      0.0009,
      M.CHROME,
    )
    // it hangs at an angle, half turned to whoever films
    const T = (x, y) => [kx - 0.002 + x * 0.93, ky - 0.0215 + y * 0.95, kz + 0.044 + x * 0.3 - y * 0.32]
    g.quad(
      T(-0.021, -0.056),
      T(0.021, -0.056),
      T(0.021, 0),
      T(-0.021, 0),
      uv(912, 1424, 105, 140),
      [FACE, 0, 1, light('key')],
      [1, 1, 1],
      1,
      [-0.3, 0.3, 0.9],
    )
  })
  part('gears', LEVER, () => {
    tube(g, [0, 0.55, -0.2], [0.004, 0.69, -0.215], 0.007, 0.006, M.CHROME)
    ball(g, [0.004, 0.705, -0.216], [0.023, 0.023, 0.023], 59, { col: [0.015, 0.015, 0.016] })
  })
  return { g, parts }
}

// ---------------------------------------------------------------- the sheet
const AMBER = '#ffd9a0',
  VFD = '#7dffd0'
const cloud = (g, x, y, k) => {
  g.beginPath()
  g.arc(x - 0.42 * k, y + 0.12 * k, 0.34 * k, Math.PI * 0.5, Math.PI * 1.42)
  g.arc(x - 0.02 * k, y - 0.14 * k, 0.44 * k, Math.PI * 1.12, Math.PI * 1.86)
  g.arc(x + 0.5 * k, y + 0.14 * k, 0.32 * k, Math.PI * 1.45, Math.PI * 0.5)
  g.closePath()
}
const icons = {
  // all of them in a square from -1 to 1
  tape: (g) => {
    g.strokeRect(-0.85, -0.5, 1.15, 1)
    g.beginPath()
    g.moveTo(0.42, -0.1)
    g.lineTo(0.9, -0.42)
    g.lineTo(0.9, 0.42)
    g.lineTo(0.42, 0.1)
    g.closePath()
    g.fill()
  },
  film: (g) => {
    g.beginPath()
    g.arc(0, 0, 0.82, 0, 7)
    g.stroke()
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - 1.57
      g.beginPath()
      g.arc(Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0.17, 0, 7)
      g.fill()
    }
  },
  none: (g) => {
    g.beginPath()
    g.moveTo(-0.95, 0)
    g.quadraticCurveTo(0, -1.05, 0.95, 0)
    g.quadraticCurveTo(0, 1.05, -0.95, 0)
    g.stroke()
    g.beginPath()
    g.arc(0, 0, 0.28, 0, 7)
    g.fill()
  },
  sound: (g) => {
    g.beginPath()
    g.moveTo(-0.85, -0.28)
    g.lineTo(-0.5, -0.28)
    g.lineTo(-0.05, -0.7)
    g.lineTo(-0.05, 0.7)
    g.lineTo(-0.5, 0.28)
    g.lineTo(-0.85, 0.28)
    g.closePath()
    g.fill()
    for (const r of [0.38, 0.75]) {
      g.beginPath()
      g.arc(0.08, 0, r, -0.75, 0.75)
      g.stroke()
    }
  },
  note: (g) => {
    g.beginPath()
    g.ellipse(-0.35, 0.58, 0.33, 0.24, -0.3, 0, 7)
    g.fill()
    g.beginPath()
    g.moveTo(-0.06, 0.52)
    g.lineTo(-0.06, -0.8)
    g.quadraticCurveTo(0.1, -0.3, 0.62, -0.22)
    g.stroke()
  },
  hand: (g) => {
    // a small camera and the way it wanders
    g.strokeRect(-0.42, -0.3, 0.62, 0.6)
    g.beginPath()
    g.moveTo(0.26, -0.08)
    g.lineTo(0.5, -0.24)
    g.lineTo(0.5, 0.24)
    g.lineTo(0.26, 0.08)
    g.fill()
    for (const s of [-1, 1]) {
      g.beginPath()
      g.moveTo(s * 0.72, -0.55)
      g.quadraticCurveTo(s * 0.98, 0, s * 0.72, 0.55)
      g.stroke()
    }
  },
  help: (g) => {
    g.beginPath()
    g.arc(0, 0, 0.8, 0, 7)
    g.stroke()
    g.beginPath()
    g.arc(0, 0, 0.2, 0, 7)
    g.fill()
    for (const a of [0.1, Math.PI - 0.1, Math.PI / 2]) {
      g.beginPath()
      g.moveTo(Math.cos(a) * 0.2, Math.sin(a) * 0.2)
      g.lineTo(Math.cos(a) * 0.8, Math.sin(a) * 0.8)
      g.stroke()
    }
  },
  buzz: (g) => {
    g.beginPath()
    g.moveTo(-0.45, -0.4)
    g.lineTo(0.45, -0.4)
    g.quadraticCurveTo(0.66, -0.36, 0.72, 0.3)
    g.quadraticCurveTo(0.66, 0.66, 0.36, 0.22)
    g.lineTo(-0.36, 0.22)
    g.quadraticCurveTo(-0.66, 0.66, -0.72, 0.3)
    g.quadraticCurveTo(-0.66, -0.36, -0.45, -0.4)
    g.stroke()
    for (const s of [-1, 1])
      for (const k of [0.98, 1.24]) {
        g.beginPath()
        g.moveTo(s * k, -0.38)
        g.lineTo(s * k, 0.38)
        g.stroke()
      }
  },
  view: (g) => {
    // one car, and another behind it with the camera
    const car = (x, k) => {
      g.beginPath()
      g.moveTo(x - 0.5 * k, 0.32)
      g.lineTo(x - 0.5 * k, 0)
      g.lineTo(x - 0.28 * k, -0.04)
      g.lineTo(x - 0.14 * k, -0.34)
      g.lineTo(x + 0.2 * k, -0.34)
      g.lineTo(x + 0.36 * k, -0.02)
      g.lineTo(x + 0.5 * k, 0.05)
      g.lineTo(x + 0.5 * k, 0.32)
      g.closePath()
    }
    car(0.72, 1)
    g.fill()
    car(-0.78, 1)
    g.stroke()
  },
  full: (g) => {
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      g.beginPath()
      g.moveTo(x * 0.95, y * 0.22)
      g.lineTo(x * 0.95, y * 0.68)
      g.lineTo(x * 0.42, y * 0.68)
      g.stroke()
    }
  },
  // a moon and nothing else; a cloud in front of it; and a cloud that means it
  dry: (g) => {
    g.beginPath()
    g.arc(-0.05, 0, 0.78, -1.05, 1.05, true)
    g.quadraticCurveTo(-0.18, 0, 0.34, -0.68)
    g.fill()
    g.fillRect(0.5, -0.12, 0.2, 0.2)
  },
  change: (g) => {
    g.beginPath()
    g.arc(0.38, -0.36, 0.46, -2.7, 0.75)
    g.stroke()
    cloud(g, -0.08, 0.3, 0.92)
    g.stroke()
  },
  rain: (g) => {
    cloud(g, 0, -0.2, 0.98)
    g.fill()
    for (const x of [-0.42, 0.04, 0.5]) {
      g.beginPath()
      g.moveTo(x, 0.4)
      g.lineTo(x - 0.17, 0.92)
      g.stroke()
    }
  },
  // the windscreen, and what goes to and fro on it
  wiper: (g) => {
    g.beginPath()
    g.moveTo(-0.98, -0.12)
    g.quadraticCurveTo(0, -0.88, 0.98, -0.12)
    g.lineTo(0.56, 0.62)
    g.quadraticCurveTo(0, 0.28, -0.56, 0.62)
    g.closePath()
    g.stroke()
    g.beginPath()
    g.moveTo(0.02, 0.76)
    g.lineTo(-0.34, -0.3)
    g.stroke()
  },
  // a steering wheel with three spokes, and the way it is turned
  wheel: (g) => {
    g.beginPath()
    g.arc(0, 0, 0.62, 0, 7)
    g.stroke()
    g.beginPath()
    g.arc(0, 0, 0.17, 0, 7)
    g.fill()
    for (const a of [0.12, Math.PI - 0.12, Math.PI / 2]) {
      g.beginPath()
      g.moveTo(Math.cos(a) * 0.16, Math.sin(a) * 0.16)
      g.lineTo(Math.cos(a) * 0.6, Math.sin(a) * 0.6)
      g.stroke()
    }
    for (const s of [-1, 1]) {
      g.beginPath()
      g.arc(0, 0, 0.96, -Math.PI / 2 + s * 0.3, -Math.PI / 2 + s * 0.95, s < 0)
      g.stroke()
      const a = -Math.PI / 2 + s * 1.02
      g.beginPath()
      g.moveTo(Math.cos(a) * 0.76, Math.sin(a) * 0.76)
      g.lineTo(Math.cos(a) * 1.16, Math.sin(a) * 1.16)
      g.lineTo(Math.cos(a + s * 0.24) * 0.96, Math.sin(a + s * 0.24) * 0.96)
      g.fill()
    }
  },
  eject: (g) => {
    g.beginPath()
    g.moveTo(0, -0.62)
    g.lineTo(0.72, 0.14)
    g.lineTo(-0.72, 0.14)
    g.fill()
    g.fillRect(-0.72, 0.34, 1.44, 0.28)
  },
}
const SANS = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", "Noto Sans", sans-serif'

export class Panel {
  constructor() {
    const { g, parts } = moving()
    this.geo = g.build()
    this.parts = parts
    this.base = { p: this.geo.attributes.position.array.slice(), n: this.geo.attributes.normal.array.slice() }
    this.to = {} // where each part wants to be: a turn (axis times angle) and a push
    this.lights = new Array(LIGHTS).fill(0)
    this.want = new Array(LIGHTS).fill(0)
    const c = document.createElement('canvas')
    ;[c.width, c.height] = SHEET
    this.back = document.createElement('canvas') // what never changes
    ;[this.back.width, this.back.height] = SHEET
    this.print(this.back.getContext('2d'))
    const t = (this.sheet = new THREE.CanvasTexture(c))
    t.flipY = false
    t.colorSpace = THREE.SRGBColorSpace
    t.generateMipmaps = true
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.magFilter = THREE.LinearFilter
    this.show({})
  }

  // the print: symbols, marks, the unlit parts of the radio
  print(g) {
    g.fillStyle = '#000'
    g.fillRect(0, 0, ...SHEET)
    const X = (u) => (u + 0.125) * PX,
      Y = (v) => (v + 0.012) * PX,
      icon = (n, u, v, size, col = AMBER) => {
        g.save()
        g.translate(X(u), Y(v))
        const s = (size / 2) * PX
        g.scale(s, s)
        g.strokeStyle = g.fillStyle = col
        g.lineWidth = 0.15
        g.lineJoin = g.lineCap = 'round'
        icons[n](g)
        g.restore()
      },
      ticks = ({ u, v, turn, steps }, r0, r1, big = () => false) => {
        g.strokeStyle = AMBER
        for (let i = 0; i < steps; i++) {
          const a = ((-turn + (2 * turn * i) / (steps - 1)) * Math.PI) / 180,
            q = big(i) ? r1 + 0.0016 : r1
          g.lineWidth = big(i) ? 7 : 4
          g.beginPath()
          g.moveTo(X(u + Math.sin(a) * r0), Y(v - Math.cos(a) * r0))
          g.lineTo(X(u + Math.sin(a) * q), Y(v - Math.cos(a) * q))
          g.stroke()
        }
      },
      T = THINGS
    // the dials
    ticks(T.sound, 0.0235, 0.0275, (i) => i % 5 === 0)
    ticks(T.music, 0.0162, 0.0192, (i) => i % 5 === 0)
    for (const [i, n] of ['tape', 'film', 'none'].entries()) {
      const a = ((-55 + 55 * i) * Math.PI) / 180,
        r = i === 1 ? 0.0295 : 0.031
      icon(n, T.cam.u + Math.sin(a) * r, T.cam.v - Math.cos(a) * r, 0.0098)
    }
    // the weather glass, and the wipers with the words such a switch has
    for (const [i, n] of ['dry', 'change', 'rain'].entries()) {
      const a = ((-T.sky.turn + T.sky.turn * i) * Math.PI) / 180
      icon(n, T.sky.u + Math.sin(a) * 0.0195, T.sky.v - Math.cos(a) * 0.0183, 0.0088)
    }
    g.fillStyle = AMBER
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (const [i, s] of ['OFF', 'INT', 'LO', 'HI'].entries()) {
      const a = ((-T.wipe.turn + ((2 * T.wipe.turn) / 3) * i) * Math.PI) / 180
      g.font = `700 21px ${SANS}`
      g.fillText(s, X(T.wipe.u + Math.sin(a) * 0.0193), Y(T.wipe.v - Math.cos(a) * 0.0172))
    }
    icon('wiper', T.wipe.u, T.wipe.v + 0.0157, 0.0092)
    // the hand: marks that get bigger
    for (let i = 0; i < 4; i++) {
      const a = ((-60 + 40 * i) * Math.PI) / 180
      g.fillStyle = AMBER
      g.beginPath()
      g.arc(X(T.shake.u + Math.sin(a) * 0.0265), Y(T.shake.v - Math.cos(a) * 0.0265), 3 + i * 2.6, 0, 7)
      g.fill()
    }
    // how quick the steering is: marks that get longer
    for (let i = 0; i < 5; i++) {
      const a = ((-60 + 30 * i) * Math.PI) / 180,
        r = [0.0205, 0.0222 + i * 0.0011]
      g.strokeStyle = AMBER
      g.lineWidth = 4 + i * 1.1
      g.beginPath()
      g.moveTo(X(T.steer.u + Math.sin(a) * r[0]), Y(T.steer.v - Math.cos(a) * r[0]))
      g.lineTo(X(T.steer.u + Math.sin(a) * r[1]), Y(T.steer.v - Math.cos(a) * r[1]))
      g.stroke()
    }
    icon('wheel', T.steer.u + 0.046, T.steer.v, 0.0165)
    // hours and minutes
    g.fillStyle = AMBER
    g.font = `700 25px ${SANS}`
    g.fillText('H', X(0.0425), Y(0.0214))
    g.fillText('M', X(0.0425), Y(0.035))
    icon('sound', T.sound.u, T.sound.v + 0.0305, 0.0105)
    icon('hand', T.shake.u, T.shake.v + 0.0305, 0.0125)
    icon('note', T.music.u - 0.0195, T.music.v + 0.0165, 0.0075)
    g.fillStyle = AMBER
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `700 30px ${SANS}`
    g.fillText('A', X(T.lang.u + 0.0165), Y(T.lang.v + 0.0165))
    g.font = `700 26px JPSigns, "Noto Sans CJK JP", ${SANS}`
    g.fillText('文', X(T.lang.u + 0.0228), Y(T.lang.v + 0.0195))
    for (const n of ['help', 'buzz', 'view', 'full']) icon(n, T[n].u, T[n].v - 0.002, 0.0205)
    icon('eject', T.eject.u, T.eject.v, 0.0115)
    // buttons nobody uses
    g.strokeStyle = '#4a4238'
    g.lineWidth = 3
    g.fillStyle = '#8a7a60'
    g.font = `700 22px ${SANS}`
    for (let i = 0; i < 5; i++) {
      g.strokeRect(X(-0.0425 + i * 0.0175), Y(0.094), 0.015 * PX, 0.0085 * PX)
      g.fillText(String(i + 1), X(-0.035 + i * 0.0175), Y(0.0986))
    }
    // round the lock
    g.save()
    g.translate(147, 1424 + 147)
    g.fillStyle = AMBER
    g.font = `700 25px ${SANS}`
    for (const [s, a] of [
      ['LOCK', -58],
      ['ACC', -8],
      ['ON', 34],
      ['START', 80],
    ]) {
      g.save()
      g.rotate((a * Math.PI) / 180)
      g.fillText(s, 0, -118)
      g.fillRect(-2, -100, 4, 10)
      g.restore()
    }
    g.restore()
    // a white dot for the pointers
    g.fillStyle = '#fff'
    g.fillRect(8, 1712, 24, 24)
  }

  // The parts that change: s says what. { clock, music, tuned, name, gears, button: { draw }, on: { help: true, … } }
  show(s) {
    const key = JSON.stringify({ ...s, button: s.button?.id })
    if (key === this.key) return
    this.key = key
    const c = this.sheet.image,
      g = c.getContext('2d'),
      X = (u) => (u + 0.125) * PX,
      Y = (v) => (v + 0.012) * PX
    g.drawImage(this.back, 0, 0)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    // the clock
    g.fillStyle = '#04100c'
    g.fillRect(X(-0.034), Y(0.014), 0.068 * PX, 0.028 * PX)
    g.fillStyle = VFD
    g.font = `700 100px ${SANS}`
    g.fillText(s.clock || '2:47', X(0), Y(0.0287))
    // the radio's window: the station, or the language it is tuned to
    g.fillStyle = '#04100c'
    g.fillRect(X(-0.048), Y(0.058), 0.096 * PX, 0.0315 * PX)
    g.fillStyle = VFD
    const text = s.name || (s.music ? 'FM 80.2' : '– –')
    let px = 74
    do g.font = `700 ${(px -= 3)}px ${SANS}`
    while (px > 24 && g.measureText(text).width > 0.086 * PX)
    g.fillText(text, X(0), Y(s.name ? 0.0737 : 0.0705))
    if (!s.name)
      for (let i = 0; i < 10; i++) {
        g.globalAlpha = i < (s.music || 0) ? 1 : 0.16
        g.fillRect(X(-0.0395 + i * 0.0081), Y(0.0826), 0.006 * PX, 0.0036 * PX)
      }
    g.globalAlpha = 1
    // a lamp in each switch says whether it is on
    for (const n of ['help', 'buzz', 'view', 'full']) {
      const { u, v } = THINGS[n]
      g.fillStyle = s.on?.[n] ? '#6dff8a' : '#26301f'
      g.fillRect(X(u - 0.0075), Y(v + 0.0098), 0.015 * PX, 0.0026 * PX)
    }
    // the gates of the lever
    g.save()
    g.translate(320, 1424)
    g.font = `700 62px ${SANS}`
    for (const [t, x, on] of [
      ['AT', 68, s.gears !== 'hand'],
      ['MT', 188, s.gears === 'hand'],
    ]) {
      g.fillStyle = on ? AMBER : '#4a4030'
      g.fillText(t, x, 58)
      g.strokeStyle = on ? AMBER : '#4a4030'
      g.lineWidth = 5
      g.strokeRect(x - 54, 14, 108, 84)
    }
    g.restore()
    // the tag on the key: the button that turns it, on whatever you have in your hands
    g.save()
    g.translate(912, 1424)
    g.fillStyle = '#d8d5cb'
    g.beginPath()
    g.roundRect(3, 3, 99, 134, 12)
    g.fill()
    g.fillStyle = '#000'
    g.beginPath()
    g.arc(52, 17, 6, 0, 7)
    g.fill()
    g.translate(52.5, 80)
    s.button?.draw(g, 40)
    g.restore()
    // the board at the circuit: how long the last lap took, and the best one
    g.save()
    g.translate(0, 1792)
    g.fillStyle = '#050505'
    g.fillRect(0, 0, 1024, 214)
    for (const [i, [name, time, ink]] of [
      ['LAST', s.laps?.last, '#ffb03a'],
      ['BEST', s.laps?.best, '#5dff8e'],
    ].entries()) {
      g.fillStyle = ink
      g.textAlign = 'left'
      g.font = `700 40px ${SANS}`
      g.fillText(name, 34 + i * 512, 36)
      g.textAlign = 'center'
      g.font = `700 118px ${SANS}`
      g.fillText(time || `-'--"--`, 256 + i * 512, 132)
    }
    // it is made of lamps, in rows
    g.fillStyle = 'rgba(0,0,0,.55)'
    for (let x = 0; x < 1024; x += 8) g.fillRect(x, 0, 2, 214)
    for (let y = 0; y < 214; y += 8) g.fillRect(0, y, 1024, 2)
    g.restore()
    this.sheet.needsUpdate = true
  }

  // Puts a part somewhere: w is the axis it turns round times how far, d a push. It gets there by itself, quick or slow.
  put(name, w, d = [0, 0, 0], quick = 14) {
    this.to[name] = { w, d, quick }
  }
  dial(name, share) {
    const a = (THINGS[name].turn * (2 * share - 1) * Math.PI) / 180
    this.put(
      name,
      N.map((v) => -v * a),
    )
  }
  // the lever stands in its gate, and in third, fourth or reverse while you change gear yourself; g is null if the gearbox does it
  gear(g) {
    const w = g === null ? [0, 0, 0.12] : [g < 0 ? 0.16 : g % 2 ? -0.13 : 0.13, 0, -0.1 - (g < 3 ? -0.05 : g < 5 ? 0 : 0.06)]
    this.put('gears', w, undefined, 18)
  }
  rock(name, on) {
    this.put(name, [on ? 0.14 : -0.14, 0, 0], undefined, 22)
  }
  press(name) {
    const p = this.parts[name]
    p.d = N.map((v) => -v * 0.0035)
    this.moved = true
  }

  // moves what is on its way, and lets the lights follow
  step(dt, glow) {
    for (let i = 0; i < this.want.length; i++) {
      this.lights[i] += (this.want[i] - this.lights[i]) * Math.min(1, dt * 9)
      glow[i] = this.lights[i]
    }
    const P = this.geo.attributes.position,
      Q = this.geo.attributes.normal,
      { p, n } = this.base
    let any = false
    for (const [name, to] of Object.entries(this.to)) {
      const q = this.parts[name],
        k = 1 - Math.exp(-to.quick * dt)
      let far = 0
      for (const e of ['w', 'd'])
        for (let i = 0; i < 3; i++) {
          const go = to[e][i] - q[e][i]
          far += Math.abs(go)
          q[e][i] += go * k
        }
      if (far < 1e-5 && !q.stale) continue
      q.stale = far >= 1e-5
      any = true
      for (const A of [P, Q]) A.addUpdateRange(q.from * 3, (q.to - q.from) * 3) // (only what moves has to be sent)
      const a = Math.hypot(...q.w),
        [x, y, z] = a > 1e-6 ? q.w.map((v) => v / a) : [0, 0, 1],
        c = Math.cos(a),
        s = Math.sin(a),
        t = 1 - c,
        R = [
          t * x * x + c,
          t * x * y - s * z,
          t * x * z + s * y,
          t * x * y + s * z,
          t * y * y + c,
          t * y * z - s * x,
          t * x * z - s * y,
          t * y * z + s * x,
          t * z * z + c,
        ],
        [a0, b0, c0] = q.pivot
      for (let i = q.from * 3; i < q.to * 3; i += 3) {
        const u = p[i] - a0,
          v = p[i + 1] - b0,
          w = p[i + 2] - c0
        P.array[i] = a0 + q.d[0] + R[0] * u + R[1] * v + R[2] * w
        P.array[i + 1] = b0 + q.d[1] + R[3] * u + R[4] * v + R[5] * w
        P.array[i + 2] = c0 + q.d[2] + R[6] * u + R[7] * v + R[8] * w
        for (let m = 0; m < 3; m++) Q.array[i + m] = R[m * 3] * n[i] + R[m * 3 + 1] * n[i + 1] + R[m * 3 + 2] * n[i + 2]
      }
    }
    if (any) P.needsUpdate = Q.needsUpdate = true
  }
}
