import { uvOf } from './atlas.js'
import { CLOCK } from './panel.js'
import { Geo, dice, MERC, SOD } from './world.js'

// What you steer by: the bridge over the harbour, the red tower, the cranes, the big wheel, the works out by the water. Each is
// a handful of plain shapes; what makes them a place at night is where the lights are, and those are in the shader.
const SEA = -5,
  LAND = -4
// the water: x from, to, z from, to. The quays lie between them.
export const WATER = [
  [-4200, -1480, -2150, -680],
  [-4200, -2080, -4200, -2150],
  [-2080, 900, -4200, -2760],
  [-1480, -1080, -2150, -960],
  // and the open sea off the coast in the west
  [-9400, -4200, -7800, -540],
]
export const DRY = (x, z) => !WATER.some(([a, b, c, d]) => x > a && x < b && z > c && z < d)
const WHITE = [1, 0.98, 0.92],
  RED = [1, 0.1, 0.05]

export function places({ net, at, onRoad }) {
  const [, bay, towers, link] = net.roads,
    meshes = [],
    keep = [], // x, z and how far round it nothing else gets built
    nowhere = net.total - 100, // as if it stood on a stretch of road without lamps
    fresh = () => {
      const g = new Geo()
      meshes.push(g)
      return g
    },
    add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k),
    dat = (mat, o) => [mat, o.S ?? nowhere, o.z || 0, o.w || 0]

  // ---------------------------------------------------------------- shapes
  // a straight beam from p to q, w wide and h high. Its uv are metres along and across.
  const beam = (g, p, q, w, h, mat, o = {}) => {
    const d = add(q, p, -1),
      l = Math.hypot(...d),
      t = d.map((v) => v / l),
      side = Math.abs(t[1]) > 0.99 ? o.side || [1, 0, 0] : [-t[2] / Math.hypot(t[0], t[2]), 0, t[0] / Math.hypot(t[0], t[2])],
      up = [side[1] * t[2] - side[2] * t[1], side[2] * t[0] - side[0] * t[2], side[0] * t[1] - side[1] * t[0]],
      c = (e, a, b) => add(add(e, side, (a * w) / 2), up, (b * h) / 2),
      ring = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]
    ring.forEach(([a, b], i) => {
      const [c0, d0] = ring[(i + 1) % 4],
        n = add(
          side.map((v) => (v * (a + c0)) / 2),
          up,
          (b + d0) / 2,
        ),
        k = Math.hypot(...n)
      g.quad(
        c(p, a, b),
        c(p, c0, d0),
        c(q, c0, d0),
        c(q, a, b),
        [0, l + (o.v || 0), i % 2 ? h : w, o.v || 0],
        dat(mat, o),
        o.col,
        0,
        n.map((v) => v / k),
      )
    })
    if (o.caps !== false)
      for (const [e, s] of [
        [p, -1],
        [q, 1],
      ])
        g.quad(
          ...ring.map(([a, b]) => c(e, a, b)),
          [0, 0, w, h],
          dat(mat, o),
          o.col,
          0,
          t.map((v) => v * s),
        )
  }
  // a block on the ground, turned by yaw
  const block = (g, x, z, yaw, w, d, y0, y1, mat, o = {}) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      P = (a, b, y) => [x + (a * w * c) / 2 - (b * d * s) / 2, y, z + (a * w * s) / 2 + (b * d * c) / 2],
      r = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]
    r.forEach(([a, b], i) => {
      const [e, f] = r[(i + 1) % 4],
        len = i % 2 ? d : w
      g.quad(
        P(a, b, y0),
        P(e, f, y0),
        P(e, f, y1),
        P(a, b, y1),
        [0, y1 - y0, len, 0],
        [mat, o.S ?? nowhere, (o.z || 0) + (o.vary || 0) * i, o.w || 0],
        o.col,
      )
    })
    if (!o.open)
      g.quad(P(-1, -1, y1), P(1, -1, y1), P(1, 1, y1), P(-1, 1, y1), [0, 0, 0.01, 0.01], dat(o.lid || mat, o.lid ? {} : o), o.col)
  }
  // something round and upright: r0 at y0, r1 at y1
  const tube = (g, x, z, r0, y0, r1, y1, mat, o = {}) => {
    const n = o.n || 12
    let prev = null
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2,
        N = [Math.cos(a), 0, Math.sin(a)],
        u = a * Math.max(r0, r1),
        p = g.vert([x + N[0] * r0, y0, z + N[2] * r0], N, [u, 0], dat(mat, o), o.col || [1, 1, 1], 0),
        q = g.vert([x + N[0] * r1, y1, z + N[2] * r1], N, [u, y1 - y0], dat(mat, o), o.col || [1, 1, 1], 0)
      if (prev) g.i.push(prev[0], prev[1], q, prev[0], q, p)
      prev = [p, q]
    }
    if (o.lid)
      for (let i = 0, c = g.vert([x, y1, z], [0, 1, 0], [0, 0], dat(o.lid, {}), [1, 1, 1], 0); i < n; i++) {
        const v = [i, i + 1].map((k) =>
          g.vert(
            [x + Math.cos((k / n) * Math.PI * 2) * r1, y1, z + Math.sin((k / n) * Math.PI * 2) * r1],
            [0, 1, 0],
            [0, 0],
            dat(o.lid, {}),
            [1, 1, 1],
            0,
          ),
        )
        g.i.push(c, ...v)
      }
  }
  const ball = (g, x, y, z, r, mat, o = {}) => {
    const n = 14,
      m = 8,
      id = []
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2,
          b = (j / m) * Math.PI,
          N = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)]
        id.push(g.vert([x + N[0] * r, y + N[1] * r, z + N[2] * r], N, [a * r, (1 + N[1]) * r], dat(mat, o), o.col || [1, 1, 1], 0))
        if (i && j) {
          const k = id.length - 1
          g.i.push(id[k], id[k - 1], id[k - n - 2], id[k], id[k - n - 2], id[k - n - 1])
        }
      }
  }
  // a lamp you only see as a point: two small squares through each other. mat 12 blinks, 13 doesn't.
  const spark = (g, p, e, col, lum, mat = 13, phase = 0) => {
    const o = { z: lum, w: phase }
    g.quad(add(p, [-e, -e, 0]), add(p, [e, -e, 0]), add(p, [e, e, 0]), add(p, [-e, e, 0]), [0, 0, 1, 1], dat(mat, o), col)
    g.quad(add(p, [0, -e, -e]), add(p, [0, -e, e]), add(p, [0, e, e]), add(p, [0, e, -e]), [0, 0, 1, 1], dat(mat, o), col)
  }

  // ---------------------------------------------------------------- the water
  {
    const g = fresh()
    for (const [a, b, c, d] of WATER)
      g.quad([a, SEA, d], [b, SEA, d], [b, SEA, c], [a, SEA, c], [a, c, b, d], dat(15, {}), [1, 1, 1], 0, [0, 1, 0])
  }

  // ---------------------------------------------------------------- the bridge, opened this very August. It carries both carriageways.
  {
    const [a, t0, t1, b] = bay.bridge,
      mid = (t0 + t1) / 2,
      deck = (s) => at(bay, s).p[1],
      TOP = 66,
      hang = (s) =>
        s < t0
          ? deck(a) + 2 + (deck(t0) + TOP - deck(a) - 2) * ((s - a) / (t0 - a)) ** 1.12
          : s > t1
            ? deck(b) + 2 + (deck(t1) + TOP - deck(b) - 2) * ((b - s) / (b - t1)) ** 1.12
            : deck(mid) + 5 + (deck(t0) + TOP - deck(mid) - 5) * ((s - mid) / (t1 - mid)) ** 2,
      on = (s, x, y) => {
        const f = at(bay, s),
          l = Math.hypot(f.r[0], f.r[2])
        return [f.p[0] + (f.r[0] / l) * x, y, f.p[2] + (f.r[2] / l) * x]
      }
    for (const half of [
      [a, mid],
      [mid, b],
    ]) {
      const g = fresh()
      for (const x of [-7.2, 16.4]) {
        for (let s = half[0]; s < half[1]; s += 12) {
          const e = Math.min(half[1], s + 12)
          beam(g, on(s, x, hang(s)), on(e, x, hang(e)), 0.55, 0.55, 17, { z: 5, w: 1, col: WHITE, caps: false })
          if (hang(s) - deck(s) > 3 && Math.abs(s - t0) > 5 && Math.abs(s - t1) > 5) {
            const p = on(s, x, deck(s) - 1),
              q = on(s, x, hang(s))
            beam(g, p, q, 0.13, 0.13, 17, { z: 1.6, w: 1, col: WHITE, caps: false })
          }
          spark(g, on(s + 6, x, (hang(s) + hang(e)) / 2 + 0.5), 0.2, s % 24 < 12 ? [0.85, 1, 0.9] : WHITE, 14000)
        }
        // the steel along the edge of the deck
        for (let s = half[0]; s < half[1]; s += 24) {
          const e = Math.min(half[1], s + 24)
          beam(g, on(s, x, deck(s) - 3.2), on(e, x, deck(e) - 3.2), 0.9, 3.4, 17, { z: 1.1, w: 1, col: WHITE, caps: false })
        }
        // and at each end a block of concrete holds the cable. It stands beside the road, whichever way that goes.
        const s = half[0] === a ? a : b,
          { t } = at(bay, s),
          [u, , v] = on(s, x + (x < 0 ? -0.65 : 0.65), 0)
        block(g, u, v, Math.atan2(t[2], t[0]), 14, 5.4, SEA, deck(s) + 3.5, 2, { S: bay.from + s })
      }
      const t = half[0] === a ? t0 : t1,
        y = deck(t)
      for (const x of [-7.35, 16.55]) {
        beam(g, on(t, x, SEA), on(t, x, y + TOP + 2), 2.4, 3.6, 17, { z: 15, v: SEA - y, col: WHITE, side: at(bay, t).r })
        spark(g, on(t, x, y + TOP + 4), 0.6, RED, 9000, 12, x > 0 ? 0.5 : 0)
      }
      for (const h of [-6, 21, 43, TOP - 1])
        beam(g, on(t, -7.3, y + h), on(t, 16.5, y + h), 2.8, h < 0 ? 4 : 3.2, 17, { z: h < 0 ? 5 : 13, w: 1, col: WHITE })
    }
  }

  // ---------------------------------------------------------------- the red tower: 333 metres of lattice, lit from below
  {
    const g = fresh(),
      [x, z] = [-1430, 620],
      // height, half its width there, and how many panels of lattice since the last one
      form = [
        [0, 44, 0],
        [28, 32, 1],
        [60, 23, 1.5],
        [100, 15.5, 2.5],
        [140, 11, 2],
        [152, 10.2, 0.5],
        [200, 6, 4],
        [246, 3.4, 5],
        [254, 3.2, 1],
        [300, 1.3, 8],
        [333, 0.35, 8],
      ],
      yaw = 0.45,
      P = (a, b, y) => [x + a * Math.cos(yaw) - b * Math.sin(yaw), y + LAND, z + a * Math.sin(yaw) + b * Math.cos(yaw)]
    let v = 0
    for (let i = 1; i < form.length; i++) {
      const [y0, w0] = form[i - 1],
        [y1, w1, n] = form[i]
      for (const [a, b] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ]) {
        const c = (e, w, y) => P(a * w + (a ? 0 : e * w), b * w + (b ? 0 : e * w), y),
          col = [1, 1, 1],
          N = P(a, b, 0).map((q, k) => q - P(0, 0, 0)[k]),
          id = [
            [-1, w0, y0, v],
            [1, w0, y0, v],
            [1, w1, y1, v + n],
            [-1, w1, y1, v + n],
          ].map(([e, w, y, q]) => g.vert(c(e, w, y), N, [e, q], [16, nowhere, w, y], col, 0))
        g.i.push(id[0], id[1], id[2], id[0], id[2], id[3])
      }
      v += n
    }
    block(g, x, z, yaw, 26, 26, 140 + LAND, 151 + LAND, 8, { z: 0.31, w: 3 })
    block(g, x, z, yaw, 9.5, 9.5, 246 + LAND, 253 + LAND, 8, { z: 0.77, w: 3 })
    for (const y of [152, 254, 332])
      for (const k of [-1, 1]) spark(g, P(k * (y > 300 ? 0 : y > 200 ? 3.4 : 11), 0, y + 1.5), 0.7, RED, 9000, 12, y * 0.37)
    block(g, x, z, yaw, 64, 46, LAND, 16, 8, { z: 0.12, w: 0, vary: 13, lid: 5, col: [0.9, 0.85, 0.8] })
    keep.push([x, z, 66])
  }

  // ---------------------------------------------------------------- the wheel at the end of the quay, a hundred metres high, with a clock in it
  {
    const g = fresh(),
      [x, z] = [-1985, -2590],
      yaw = 0.62,
      R = 50,
      y = 60,
      [c, s] = [Math.cos(yaw), Math.sin(yaw)],
      P = (a, b, k = 0) => [x + a * c - k * s, y + b, z + a * s + k * c]
    for (const k of [-1.6, 1.6]) g.quad(P(-R, -R, k), P(R, -R, k), P(R, R, k), P(-R, R, k), [-1, -1, 1, 1], dat(24, { z: 75 }), [1, 1, 1])
    for (const k of [-9, 9])
      for (const a of [-24, 24]) beam(g, P(a, LAND - y, k * 1.4), P(0, 0, k * 0.4), 1.5, 1.5, 17, { z: 5, w: 1, col: WHITE })
    for (const k of [-4.4, 4.4])
      g.quad(
        P(-7, -3.2, k),
        P(7, -3.2, k),
        P(7, 3.2, k),
        P(-7, 3.2, k),
        k > 0 ? CLOCK : [CLOCK[2], CLOCK[1], CLOCK[0], CLOCK[3]],
        dat(23, { z: 170 }), // it shows the same time as the one on your dashboard
        [1, 1, 1],
      )
    block(g, x, z, yaw, 46, 30, LAND, 4, 8, { z: 0.6, w: 1, vary: 7 })
    keep.push([x, z, 58])
  }

  // ---------------------------------------------------------------- the quays: cranes along the water, boxes behind them
  const crane = (g, x, z, yaw, up, col) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      P = (u, v, y) => [x + u * c - v * s, y, z + u * s + v * c], // u along the quay, v out over the water
      o = { z: 8, w: 1, col },
      B = (p, q, w, h = w) => beam(g, P(...p), P(...q), w, h, 17, o)
    for (const u of [-12, 12]) {
      for (const v of [0, -22]) B([u, v, LAND], [u, v, 36], 1.5)
      B([u, 0, 17], [u, -22, 17], 1.3)
      B([u, 0, 36], [u, -22, 36], 1.5)
      B([u * 0.35, -2, 36], [0, -4, 66], 1.1)
      B([u * 0.35, -20, 36], [0, -4, 66], 0.8)
    }
    for (const v of [0, -22]) B([-12, v, 36], [12, v, 36], 1.5)
    B([0, -40, 39], [0, 2, 39], 3.2, 2.6)
    // the arm over the water: down when there is a ship to unload, and otherwise up out of the way
    const tip = up ? [0, 14, 39 + 46] : [0, 50, 39]
    B([0, 2, 39], tip, 2.8, 2.2)
    B([0, -4, 66], up ? [0, 9, 66] : [0, 27, 40], 0.35)
    B([0, -4, 66], [0, -38, 40], 0.35)
    const along = (k) => P(...[0, 2, 39].map((v, i) => v + (tip[i] - v) * k + (i === 2 ? -1.6 : 0)))
    for (let k = 0.15; k < 1; k += 0.28) spark(g, along(k), 0.3, k > 0.5 ? WHITE : SOD, 15000)
    for (const u of [-12, 12]) spark(g, P(u, 1.5, 34), 0.34, [1, 0.86, 0.62], 24000)
    spark(g, P(0, -4, 68), 0.55, RED, 8000, 12, x * 0.13)
    spark(g, add(P(...tip), [0, 2, 0]), 0.5, RED, 8000, 12, x * 0.13 + 0.5)
  }
  {
    const { rnd, rr, pick } = dice(5150),
      LIVERY = [
        [0.62, 0.09, 0.05],
        [0.75, 0.7, 0.6],
        [0.1, 0.28, 0.5],
      ]
    // looking south over the harbour, and north out to sea
    const south = fresh(),
      north = fresh()
    ;[-1900, -1745, -1575, -1330, -1180].forEach((x, i) => crane(south, x, -2166, 0, i % 3 !== 1, LIVERY[i % 3]))
    ;[-1560, -1300, -900, -640, -140, 160, 480].forEach((x, i) => crane(north, x, -2742, Math.PI, i % 3 !== 2, LIVERY[(i + 1) % 3]))
    // the boxes: six high at most, in blocks with lanes between them, under masts like at a football ground
    for (let x = -1880; x < 640; x += 64)
      for (const [z0, n] of [
        [-2196, 3],
        [-2560, 7],
      ])
        for (let k = 0; k < n; k++) {
          const z = z0 - k * 23,
            w = 12.2 * Math.floor(rr(2, 5)),
            high = 2.6 * Math.floor(rr(1, 6.9))
          if (rnd() < 0.24 || onRoad(x, z, w / 2 + 7) || keep.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + w / 2)) continue
          block(z > -2400 ? south : north, x, z, 0, w, 2.44 * Math.floor(rr(3, 7)), LAND, LAND + high, 20, {
            z: Math.floor(rnd() * 97),
            lid: 2,
          })
        }
    for (let x = -1850; x < 640; x += 150)
      for (const z of [-2230, -2640]) {
        if (onRoad(x, z, 6)) continue
        const g = z > -2400 ? south : north
        tube(g, x, z, 0.5, LAND, 0.3, 30, 7, { n: 6 })
        for (const k of [-1.6, -0.5, 0.5, 1.6]) spark(g, [x + k, 30.5, z], 0.6, pick([SOD, SOD, MERC]), 42000)
      }
    // ships at the quay, and small boats with lanterns out on the water
    const sea = fresh()
    for (const [x, z, l, yaw] of [
      [-1640, -2128, 150, 0],
      [-1090, -2796, 190, 0],
      [240, -2792, 160, 0],
    ]) {
      block(sea, x, z, yaw, l, 24, SEA, 7, 17, { z: 0.5, w: 1, col: [0.25, 0.09, 0.08] })
      block(sea, x - l * 0.36, z, yaw, 13, 21, 7, 27, 8, { z: 0.44, w: 1, vary: 5, S: nowhere })
      block(sea, x + l * 0.12, z, yaw, l * 0.6, 20, 7, 14.8, 20, { z: 31, lid: 2 })
      for (let k = -0.45; k < 0.5; k += 0.18) spark(sea, [x + k * l, 16.5, z], 0.25, WHITE, 16000)
      spark(sea, [x - l * 0.36, 33, z], 0.4, WHITE, 16000)
    }
    for (const [x, z] of [
      [-1980, -1330],
      [-2280, -1120],
      [-1420, -1480],
      [-1330, -1270],
      [-2620, -1700],
    ]) {
      block(sea, x, z, x * 0.7, 19, 4.4, SEA, SEA + 1.2, 17, { z: 0.4, w: 1, col: [0.4, 0.3, 0.2] })
      block(sea, x, z, x * 0.7, 14, 3.8, SEA + 1.2, SEA + 3, 13, { z: 26, col: [1, 0.62, 0.28], lid: 5 })
      for (let k = -7; k <= 7; k += 2)
        spark(sea, [x + k * Math.cos(x * 0.7), SEA + 3.3, z + k * Math.sin(x * 0.7)], 0.22, [1, 0.2, 0.08], 5200)
    }
  }

  // ---------------------------------------------------------------- the works: tanks, stills and chimneys, and a light on every step of every stair
  {
    const { rnd, rr, pick } = dice(3141)
    let g = null,
      last = -9e9
    const spot = (s, x) => {
      const f = at(link, s),
        l = Math.hypot(f.r[0], f.r[2])
      return [f.p[0] + (f.r[0] / l) * x, f.p[2] + (f.r[2] / l) * x, Math.atan2(f.t[2], f.t[0])]
    }
    const free = (x, z, r) => DRY(x, z) && !onRoad(x, z, r + 4) && !keep.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + r)
    for (let s = 1010; s < 3300; s += 34)
      for (const side of [-1, 1]) {
        if (s - last > 400) {
          g = fresh()
          last = s
        }
        // a nearer row and a farther one
        for (const [near, far] of [
          [20, 46],
          [70, 190],
        ]) {
          const [x, z, yaw] = spot(s + rr(-10, 10), side * rr(near, far)),
            what = rnd()
          if (what < 0.36) {
            // stills: a few columns side by side on a frame full of pipes
            const n = Math.floor(rr(2, 5.5)),
              w = 7 * n
            if (!free(x, z, w / 2 + 4)) continue
            block(g, x, z, yaw, w, 11, LAND, rr(8, 19), 19, { z: rnd(), w: 0 })
            for (let k = 0; k < n; k++) {
              const a = (k - (n - 1) / 2) * 7,
                r = rr(1.1, 2.5),
                h = rr(18, 54)
              tube(g, x + a * Math.cos(yaw), z + a * Math.sin(yaw), r, LAND, r, h, 19, { z: rnd(), w: 1, n: 10, lid: 2 })
              if (h > 40) spark(g, [x + a * Math.cos(yaw), h + 1.5, z + a * Math.sin(yaw)], 0.45, RED, 8000, 12, rnd())
            }
            keep.push([x, z, w / 2 + 3])
          } else if (what < 0.6) {
            const r = rr(8, 19)
            if (!free(x, z, r + 2)) continue
            tube(g, x, z, r, LAND, r, LAND + rr(9, 15), 19, { z: rnd(), w: 2, n: 22, lid: 2 })
            keep.push([x, z, r + 2])
          } else if (what < 0.72) {
            const r = rr(8, 12)
            if (!free(x, z, r + 2)) continue
            ball(g, x, LAND + r + 5, z, r, 17, { z: 2.4, w: 1, col: [0.72, 0.86, 0.74] })
            for (let k = 0; k < 7; k++)
              tube(g, x + Math.cos(k * 0.9) * r * 0.86, z + Math.sin(k * 0.9) * r * 0.86, 0.35, LAND, 0.35, LAND + r + 4, 7, { n: 5 })
            for (let k = 0; k < 6; k++)
              spark(g, [x + Math.cos(k * 1.05) * (r + 0.4), LAND + 3 + k * r * 0.33, z + Math.sin(k * 1.05) * (r + 0.4)], 0.2, MERC, 14000)
            keep.push([x, z, r + 2])
          } else if (what < 0.8 && near > 50) {
            const h = rr(84, 142)
            if (!free(x, z, 8)) continue
            tube(g, x, z, 4.6, LAND, 2.7, h, 21, { n: 14 })
            for (const y of [h, h * 0.62]) for (const k of [-1, 1]) spark(g, [x + k * 3.6, y - 1, z], 0.55, RED, 9000, 12, h * 0.31 + y)
            keep.push([x, z, 9])
          } else if (what < 0.9) {
            // pipes on trestles, along the road
            const l = rr(26, 60)
            if (!free(x, z, l / 2)) continue
            const c = Math.cos(yaw),
              q = Math.sin(yaw)
            for (let k = 0; k < 5; k++) {
              const o = (k - 2) * 1.1
              beam(
                g,
                [x - (c * l) / 2 - q * o, 4 + (k % 2) * 1.6, z - (q * l) / 2 + c * o],
                [x + (c * l) / 2 - q * o, 4 + (k % 2) * 1.6, z + (q * l) / 2 + c * o],
                0.55,
                0.55,
                17,
                { z: 1.1, w: 1, col: [0.8, 0.82, 0.78] },
              )
            }
            for (let k = -0.5; k <= 0.5; k += 0.25) {
              const p = [x + c * l * k, 0, z + q * l * k]
              beam(g, [p[0], LAND, p[2]], [p[0], 6.6, p[2]], 0.5, 0.5, 7)
              spark(g, [p[0], 7.4, p[2]], 0.24, pick([SOD, MERC]), 15000)
            }
            keep.push([x, z, l / 2])
          }
        }
      }
    // the flare burns all night, and you can see it from the bridge
    for (const [s, x, h] of [
      [1240, 120, 74],
      [2320, -150, 88],
    ]) {
      const [a, b] = spot(s, x),
        f = fresh()
      tube(f, a, b, 1.3, LAND, 0.8, h, 7, { n: 8 })
      for (const k of [-0.5, -0.17, 0.17, 0.5]) beam(f, [a + k * 34, LAND, b + (0.5 - Math.abs(k)) * 34], [a, h * 0.8, b], 0.18, 0.18, 7)
      const w = 5.5
      f.quad(
        [a - w, h - 0.5, b],
        [a + w, h - 0.5, b],
        [a + w, h + 17, b],
        [a - w, h + 17, b],
        [-1, 0, 1, 1],
        dat(22, { z: 5200, w: s }),
        [1, 0.42, 0.1],
      )
      f.quad(
        [a, h - 0.5, b - w],
        [a, h - 0.5, b + w],
        [a, h + 17, b + w],
        [a, h + 17, b - w],
        [-1, 0, 1, 1],
        dat(22, { z: 5200, w: s + 3 }),
        [1, 0.42, 0.1],
      )
      keep.push([a, b, 18])
    }
  }

  // ---------------------------------------------------------------- two towers in one, new and far too big, where the tall part of town begins
  {
    const g = fresh(),
      [x, z] = [1430, 330],
      yaw = -0.25,
      side = (a) => [x + a * Math.cos(yaw), z + a * Math.sin(yaw)],
      S = towers.from + 1500,
      o = { S, w: 0, vary: 11, col: [0.8, 0.8, 0.84], lid: 5 }
    block(g, x, z, yaw, 112, 46, LAND, 92, 8, { ...o, z: 0.2 })
    for (const k of [-1, 1]) {
      const [a, b] = side(k * 31)
      block(g, a, b, yaw, 40, 40, 92, 168, 8, { ...o, z: 0.36 + k * 0.1 })
      block(g, a, b, yaw + Math.PI / 4, 27, 27, 168, 238, 8, { ...o, z: 0.66 + k * 0.1 })
      for (const e of [-1, 1]) spark(g, [a + e * 14, 239.5, b], 0.6, RED, 8000, 12, e * 0.25 + k * 0.1)
    }
    keep.push([x, z, 66])
  }
  return { meshes, keep }
}
