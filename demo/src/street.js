import { uvOf } from './atlas.js'

// An ordinary street, as one sees it: a broad avenue between shops, the crossing everybody knows, and five places on the left that do something
// for a car or for whoever sits in it. Where they are is in roads.js (`street.city`), what goes on there in city.js.
//
// To the left of the road are its kerb, a pavement and the houses. To the right come a strip with bushes, the other side's road, and the
// same again. d is metres to the right of the middle, as everywhere.
const ROAD = 82, // materials, see shade.js
  TREE = 81,
  WALL = 8,
  SHOP = 87,
  PAINT = 88,
  SCREEN = 89,
  SIGNAL = 90,
  TRAIN = 91,
  PAVING = 92,
  PLAIN = 84,
  STEEL = 7,
  STONE = 2,
  LIT = 10,
  SIGN = 9,
  GLOW = 13
const KERB = 0.15, // how high the pavement is
  LEFT = -4.2,
  WALK = -9.3, // where the houses begin, on the left
  MID = [4.2, 5.0],
  RIGHT = 13.4,
  FAR = 18.4 // and on the right

export function street({ net, geo, Geo, dice, strip, box, board, lamp, pos, under, blocks, MERC, TUBE }) {
  const r = net.roads.find((q) => q.city),
    { cross, lights, shops, wide: WIDE } = r.city,
    [P0, P1] = r.pair,
    { rnd, rr, pick } = dice(1010),
    at = (s, d, y = 0) => pos(r, s, d, y),
    small = lights.filter((s) => s !== cross),
    // is there a street that crosses here? The small ones are narrower.
    gap = (s, more = 0) => Math.abs(s - cross) < WIDE + more || small.some((q) => Math.abs(s - q) < 4 + more),
    shop = (s, more = 0) => shops.find((q) => s > q.from - more && s < q.to + more),
    meshes = []

  // ---------------------------------------------------------------- the ground: asphalt, kerbs, pavements
  const n = Math.round(r.L / 24)
  for (let i = 0; i < n; i++) {
    let a = (i * r.L) / n,
      b = a + r.L / n
    if (b <= r.ground[0] || a >= r.ground[1]) continue
    a = Math.max(a, r.ground[0])
    b = Math.min(b, r.ground[1])
    const m = (a + b) / 2,
      g = geo(r, m),
      pair = m > P0 && m < P1
    strip(r, a, b, -4.2, 0, 4.2, 0, ROAD, { g, flat: true, step: 6, z: 1, col: [1, 0, 0] })
    if (!pair) {
      // the way down and the way out: a wall to both sides, with a fence on it
      for (const k of [-1, 1]) {
        strip(r, a, b, 4.2 * k, 0, 4.45 * k, 0.95, STONE, { g })
        strip(r, a, b, 4.45 * k, 0.95, 4.75 * k, 0.95, STONE, { g, u0: 1, u1: 1.3 })
        strip(r, a, b, 4.75 * k, 0.95, 4.75 * k, -1.2, STONE, { g, u0: 1, u1: 3 })
        strip(r, a, b, 4.6 * k, 1.2, 4.6 * k, 1.27, STEEL, { g })
      }
      continue
    }
    // the strip in the middle, and the other side
    if (!gap(m, 3)) {
      strip(r, a, b, MID[0], 0, MID[0], KERB, STONE, { g })
      strip(r, a, b, MID[0], KERB, MID[1], KERB, STONE, { g, u0: 1, u1: 1.8 })
      strip(r, a, b, MID[1], KERB, MID[1], 0, STONE, { g })
      strip(r, a, b, 4.6, KERB, 4.6, 0.95, TREE, { g, z: 0.3, w: 4, col: [0.045, 0.066, 0.022], step: 3 })
    } else strip(r, a, b, MID[0], 0, MID[1], 0, ROAD, { g, flat: true, z: 2, col: [0, 0, 0] })
    strip(r, a, b, MID[1], 0, RIGHT, 0, ROAD, { g, u0: -4.2, u1: 4.2, z: 1, step: 6, col: [1, 0, 0] })
  }
  // the pavements, in pieces between whatever cuts them
  const walk = (a, b, side) => {
    const [k, w] = side < 0 ? [LEFT, WALK - 0.3] : [RIGHT, FAR + 0.3]
    for (let s = a; s < b; s += 12) {
      const e = Math.min(b, s + 12)
      strip(r, s, e, k, 0, k, KERB, STONE, { u0: 0.4, u1: 0.55 })
      strip(r, s, e, side < 0 ? w : k, KERB, side < 0 ? k : w, KERB, PAVING, { flat: true, step: 6 })
    }
  }
  const cuts = (side) =>
    [
      ...lights.map((s) => (s === cross ? [s - WIDE - 6, s + WIDE + 6] : [s - 4, s + 4])),
      ...(side < 0 ? shops.map((q) => [q.from - 9, q.to + 9]) : []),
      [P1, P1 + 1],
    ].sort((x, y) => x[0] - y[0])
  for (const side of [-1, 1]) {
    let s = P0
    for (const [a, b] of cuts(side)) {
      if (a > s) walk(s, a, side)
      s = b
    }
  }

  // ---------------------------------------------------------------- the streets that cross, and what is painted on the ground
  // a piece of ground between two places, from s0 to s1 and d0 to d1
  const flat = (s0, s1, d0, d1, y, mat, o = {}) => {
    const g = o.g || geo(r, (s0 + s1) / 2)
    g.quad(
      at(s0, d0, y),
      at(s0, d1, y),
      at(s1, d1, y),
      at(s1, d0, y),
      o.uv || [d0, s1, d1, s0],
      [mat, r.from + (s0 + s1) / 2, o.z || 0, o.w || 0],
      o.col || [0, 0, 0],
      0,
      [0, 1, 0],
    )
  }
  for (const s of lights) {
    const w = s === cross ? WIDE : 4,
      far = s === cross ? 150 : 70
    for (const [d0, d1] of [
      [-far, LEFT],
      [RIGHT, far],
    ])
      for (let d = d0; d < d1; d += 24)
        flat(s - w, s + w, d, Math.min(d1, d + 24), -0.012, ROAD, { z: 2, uv: [s - w, d, s + w, Math.min(d1, d + 24)] })
    // its own pavements, up to where nobody looks any more
    for (const [d0, d1] of [
      [-far, WALK],
      [FAR, far],
    ])
      for (const k of [-1, 1]) flat(...(k < 0 ? [s - w - 3.4, s - w] : [s + w, s + w + 3.4]), d0, d1, KERB, PAVING)
  }
  // stripes: from (s0, d0) to (s1, d1), as wide as `wide`; they lie across the way one walks
  const zebra = (s0, d0, s1, d1, wide) => {
    const a = at(s0, d0, 0.014),
      b = at(s1, d1, 0.014),
      l = Math.hypot(b[0] - a[0], b[2] - a[2]),
      t = [(b[0] - a[0]) / l, (b[2] - a[2]) / l],
      P = (u, v) => [a[0] + t[0] * u - t[1] * v, a[1] + ((b[1] - a[1]) * u) / l, a[2] + t[1] * u + t[0] * v]
    geo(r, (s0 + s1) / 2).quad(
      P(0, -wide / 2),
      P(l, -wide / 2),
      P(l, wide / 2),
      P(0, wide / 2),
      [0, wide, l, 0],
      [PAINT, r.from + (s0 + s1) / 2, 1, 0],
      [1, 1, 1],
      0,
      [0, 1, 0],
    )
  }
  const stop = (s, d0, d1) => flat(s - 0.22, s + 0.22, d0, d1, 0.014, PAINT, { col: [1, 1, 1] })
  {
    // the big one: all four sides, and across the middle in both directions
    const e = WIDE + 3.2
    zebra(cross - e, LEFT, cross - e, RIGHT, 5)
    zebra(cross + e, LEFT, cross + e, RIGHT, 5)
    zebra(cross - WIDE, -7.4, cross + WIDE, -7.4, 4.6)
    zebra(cross - WIDE, 16.6, cross + WIDE, 16.6, 4.6)
    zebra(cross - WIDE - 0.6, -5, cross + WIDE + 0.6, 14.2, 4.4)
    zebra(cross - WIDE - 0.6, 14.2, cross + WIDE + 0.6, -5, 4.4)
    stop(cross - e - 4.2, -3.4, 3.42)
    stop(cross + e + 4.2, 5.8, 12.6)
    // its corners are cut off, so that there is room to stand
    for (const [ks, side] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const S = (v) => cross + ks * (WIDE + v),
        k = side < 0 ? LEFT : RIGHT,
        w = side < 0 ? WALK - 0.4 : FAR + 0.4,
        g = geo(r, S(3)),
        P = [
          at(S(6.2), k, KERB),
          at(S(2.2), k + side * 1.2, KERB),
          at(S(0.4), k + side * 4.2, KERB),
          at(S(0.2), w, KERB),
          at(S(6.2), w, KERB),
        ],
        U = [
          [k, S(6.2)],
          [k + side * 1.2, S(2.2)],
          [k + side * 4.2, S(0.4)],
          [w, S(0.2)],
          [w, S(6.2)],
        ],
        id = P.map((p, i) => g.vert(p, [0, 1, 0], U[i], [PAVING, r.from + S(3), 0, 0], [1, 1, 1], 0))
      for (let i = 1; i < 4; i++) g.i.push(id[0], id[i], id[i + 1])
      for (let i = 0; i < 3; i++)
        g.quad(
          [P[i][0], P[i][1] - KERB, P[i][2]],
          [P[i + 1][0], P[i + 1][1] - KERB, P[i + 1][2]],
          P[i + 1],
          P[i],
          [0.4, 0, 0.55, 3],
          [STONE, r.from + S(3), 0, 0],
        )
    }
  }
  for (const s of small) {
    zebra(s - 6.4, LEFT, s - 6.4, RIGHT, 3.6)
    zebra(s - 4, -6.8, s + 4, -6.8, 3.4)
    zebra(s - 4, 16, s + 4, 16, 3.4)
    stop(s - 10.4, -3.4, 3.42)
    stop(s + 6.6, 5.8, 12.6)
  }

  // ---------------------------------------------------------------- the houses: wall to wall, shops below, and offices, bars and flats above
  const NEON = Array.from({ length: 12 }, (_, i) => 'v' + i),
    ROOFS = ['h4', 'h5', 'r0', 'r1', 'r2', 'r3', 'r4', 'r5'],
    TINTS = [
      [1, 0.95, 0.88],
      [0.8, 0.82, 0.85],
      [0.7, 0.62, 0.55],
      [0.95, 0.95, 0.95],
      [0.55, 0.57, 0.6],
    ]
  // One house: from s0 to s1 along the street, d how far off its front is, deep how far it goes back. Where an expressway passes over it, it has
  // as many floors as fit underneath: there are shops under them all over town. If not even the ground floor fits, it is thought up all the same,
  // but not built, or every house after it would be another one.
  const house = (s0, s1, d, deep, floors, o = {}) => {
    const side = d < 0 ? -1 : 1,
      S = r.from + (s0 + s1) / 2,
      base = at((s0 + s1) / 2, d)[1] + (o.y ?? KERB),
      low = o.low ?? 4.1, // the ground floor
      back = d + side * deep,
      A = [s0, s1].map((s) => at(s, d)),
      B = [s0, s1].map((s) => at(s, back)),
      ground = [A[0], A[1], B[1], B[0]].map(([x, , z]) => [x, z]),
      room = under(r, ground),
      fit = Math.min(floors, Math.floor((room - 0.4 - base - low) / 3.5)),
      built = fit > 0 || (fit === 0 && low > 0),
      g = built ? geo(r, (s0 + s1) / 2) : new Geo(),
      top = base + low + Math.max(0, fit) * 3.5,
      up = (p, y) => [p[0], y, p[2]],
      col = o.col || pick(TINTS),
      seed = rnd(),
      kind = o.kind ?? (rnd() < 0.62 ? 0 : rnd() < 0.5 ? 1 : 2),
      len = s1 - s0,
      f = net.place(r, (s0 + s1) / 2),
      N = f.r.map((v) => -v * side)
    if (built) blocks.push([ground, top])
    // the front, above the shops, and the shops
    g.quad(
      up(A[0], base + low),
      up(A[1], base + low),
      up(A[1], top),
      up(A[0], top),
      [0, top - base - low, len, 0],
      [WALL, S, seed, kind],
      col,
      0,
      N,
    )
    if (!o.bare) {
      g.quad(
        up(A[0], base),
        up(A[1], base),
        up(A[1], base + low),
        up(A[0], base + low),
        [0, low, len, 0],
        [SHOP, S, seed, o.sells ?? 0],
        col,
        0,
        N,
      )
      // and what falls out of its windows on to the pavement, as long as it is open
      if (built)
        lamp(
          r,
          (s0 + s1) / 2,
          d - side * 0.9,
          2.3,
          34 * len ** 0.8,
          len * 0.42,
          true,
          seed > 0.55 ? [1, 0.84, 0.66] : [0.95, 1, 0.94],
          0,
        ).deep = -3
    }
    // its sides and its back, for those who come round the corner
    for (const [p, q, nn] of [
      [A[0], B[0], f.t.map((v) => -v)],
      [B[1], A[1], f.t],
      [B[0], B[1], f.r.map((v) => v * side)],
    ])
      g.quad(
        up(p, base - 1),
        up(q, base - 1),
        up(q, top),
        up(p, top),
        [0, top - base + 1, Math.hypot(p[0] - q[0], p[2] - q[2]), 0],
        [WALL, S, seed + 0.3, 2],
        col,
        0,
        nn,
      )
    g.quad(up(A[0], top), up(A[1], top), up(B[1], top), up(B[0], top), [0, 0, 1, 1], [WALL, S, seed, 2], col, 0, [0, 1, 0])
    return { top, base, low, side, S, g, mid: (s0 + s1) / 2, len, high: low + floors * 3.5, free: room === Infinity }
  }
  // what hangs on a house: signs that stand out from the wall, a board over the shop, another one on the roof
  const dress = (h, d, busy) => {
    const { side, base, low, top, mid, len, g, S } = h
    if (rnd() < busy) {
      const n = pick(NEON),
        tall = rr(4.5, Math.min(12, top - base - low - 1)),
        w = tall / 4,
        s = mid + (rnd() < 0.5 ? -1 : 1) * (len / 2 - 0.8),
        y = base + low + 0.6 + rnd() * Math.max(0, top - base - low - tall - 1.4),
        a = at(s, d - side * 0.25),
        b = at(s, d - side * (0.25 + w)),
        [p, q] = side < 0 ? [a, b] : [b, a],
        t = net.place(r, s).t,
        // (not where it would hang into the expressway)
        clear = under(
          r,
          [p, q, q, p].map((v, i) => [v[0] + (i > 1 ? t[0] * 0.3 : 0), v[2] + (i > 1 ? t[2] * 0.3 : 0)]),
        ),
        to = y + tall + 0.3 < clear ? g : new Geo()
      for (const e of [0, 0.3]) {
        const m = (v, y) => [v[0] + t[0] * e, y, v[2] + t[2] * e]
        to.quad(
          m(e ? q : p, y),
          m(e ? p : q, y),
          m(e ? p : q, y + tall),
          m(e ? q : p, y + tall),
          uvOf(n),
          [LIT, S, rr(170, 420), 0],
          [1, 1, 1],
          0,
          e ? t : t.map((v) => -v),
        )
      }
    }
    if (rnd() < busy * 0.9) {
      const w = Math.min(len * 0.86, rr(5, 9)),
        n = pick(['h0', 'h1', 'h2', 'h3']),
        a = at(mid - (w / 2) * side, d - side * 0.12),
        b = at(mid + (w / 2) * side, d - side * 0.12),
        y = base + low - 0.85
      g.quad(
        [b[0], y, b[2]],
        [a[0], y, a[2]],
        [a[0], y + w / 6, a[2]],
        [b[0], y + w / 6, b[2]],
        uvOf(n),
        [LIT, S, rr(140, 320), 0],
        [1, 1, 1],
        0,
        net.place(r, mid).r.map((v) => -v * side),
      )
    }
    if (rnd() < busy * 0.5 && h.high < 34) {
      // on the roof, looking down the street at whoever comes, if there is nothing but sky above it
      const w = rr(6, 9),
        n = pick(ROOFS),
        a = at(mid, d + side * 0.4),
        b = at(mid, d + side * (0.4 + w)),
        [p, q] = side < 0 ? [b, a] : [a, b],
        y = top + 0.9
      ;(h.free ? g : new Geo()).quad(
        [p[0], y, p[2]],
        [q[0], y, q[2]],
        [q[0], y + w / 2, q[2]],
        [p[0], y + w / 2, p[2]],
        uvOf(n),
        [LIT, S, n[0] === 'h' ? 95 : 300, 0],
        [1, 1, 1],
        0,
        net.place(r, mid).t.map((v) => -v),
      )
    }
  }
  const corner = (s) => Math.abs(s - cross) < 62
  for (const side of [-1, 1]) {
    const d = side < 0 ? WALK : FAR
    let s = P0 - 40
    while (s < P1 + 30) {
      const w = rr(9, 19),
        e = s + w,
        q = side < 0 ? shop((s + e) / 2, w / 2 + 9) : null
      // round a corner, and past a forecourt
      const block = [
        ...lights.map((l) => [l - (l === cross ? WIDE + 3.4 : 7.4), l + (l === cross ? WIDE + 3.4 : 7.4)]),
        ...(q ? [[q.from - 9, q.to + 9]] : []),
      ].find(([a, b]) => e > a && s < b)
      if (block) {
        if (block[0] - s > 6) {
          const h = house(s, block[0], d, rr(12, 17), Math.round(corner(s) ? rr(6, 9) : rr(3, 8)))
          dress(h, d, corner(s) ? 1 : 0.7)
        }
        s = block[1]
        continue
      }
      // (the corners of the big crossing are built by hand)
      if (!(e > cross + WIDE && s < cross + WIDE + 40) && !(side < 0 && e > cross - WIDE - 46 && s < cross)) {
        const inside = s > P0 && e < P1
        const h = house(s, e, d, rr(12, 17), Math.round(corner(s) ? rr(6, 10) : rr(2, 8)), inside ? {} : { bare: true, low: 0 })
        if (inside) dress(h, d, corner(s) ? 1 : 0.62)
        // and behind it a taller one
        if (rnd() < 0.55) house(s, e, d + side * rr(24, 40), rr(16, 26), Math.round(rr(9, 24)), { bare: true, low: 0, kind: 0 })
      }
      s = e + (rnd() < 0.12 ? rr(1.2, 3) : 0.02)
    }
  }

  // ---------------------------------------------------------------- the big crossing
  {
    // ahead on the left, a house that is mostly a screen; on the right one that is mostly signs
    const s0 = cross + WIDE + 3.4,
      glass = (h, a, b, d, y0, y1, z) => {
        const g = geo(r, (a + b) / 2),
          p = at(a, d),
          q = at(b, d)
        g.quad(
          [p[0], y0, p[2]],
          [q[0], y0, q[2]],
          [q[0], y1, q[2]],
          [p[0], y1, p[2]],
          [0, y1 - y0, Math.hypot(p[0] - q[0], p[2] - q[2]), 0],
          [WALL, r.from + a, z, 0],
          [0.55, 0.6, 0.66],
          0,
          net.place(r, a).t.map((v) => -v),
        )
      },
      face = (s, d0, d1, y0, y1, mat, uv, z, w = 0) => {
        // a board that looks at the crossing, that is, at whoever comes
        const p = at(s, d0),
          q = at(s, d1)
        geo(r, s).quad(
          [p[0], y0, p[2]],
          [q[0], y0, q[2]],
          [q[0], y1, q[2]],
          [p[0], y1, p[2]],
          uv,
          [mat, r.from + s, z, w],
          [1, 1, 1],
          0,
          net.place(r, s).t.map((v) => -v),
        )
      }
    const h = house(s0, s0 + 26, WALK, 26, 8, { kind: 0, col: [0.8, 0.84, 0.9], low: 5 })
    glass(h, s0 - 0.02, s0 - 0.02, WALK, h.base + 5, h.top, 0.5)
    face(s0 - 0.08, WALK - 26, WALK, h.base, h.base + 5, SHOP, [0, 5, 26, 0], 0.77, 1)
    face(s0 - 0.35, WALK - 22, WALK - 3, h.base + 9.5, h.base + 22.5, SCREEN, [0, 0, 1, 1], 1500)
    face(s0 - 0.3, WALK - 22.6, WALK - 2.4, h.base + 8.9, h.base + 23.1, STEEL, [0, 0, 1, 1], 0)
    // (such a wall gives off more light than all the street lamps round it)
    lamp(r, s0 - 4, WALK - 12, 15, 15000, 8, false, [0.72, 0.86, 1], 0).deep = -1
    face(s0 - 0.3, WALK - 25.4, WALK - 23.2, h.base + 7, h.base + 26, LIT, uvOf('v6'), 380)
    const k = house(s0, s0 + 22, FAR, 24, 10, { kind: 0, col: [0.7, 0.7, 0.74], low: 4.6 })
    face(s0 - 0.08, FAR, FAR + 24, k.base, k.base + 4.6, SHOP, [0, 4.6, 24, 0], 0.31, 1)
    face(s0 - 0.08, FAR, FAR + 24, k.base + 4.6, k.top, WALL, [0, 35, 24, 0], 0.44, 0)
    for (const [n, a, b, y, z] of [
      ['r0', 1.5, 13.5, 7, 330],
      ['r3', 1.5, 13.5, 14.5, 330],
      ['kaze', 1.5, 13.5, 22, 200],
      ['r5', 1.5, 13.5, 29.5, 330],
    ])
      face(s0 - 0.35, FAR + a, FAR + b, k.base + y, k.base + y + (b - a) / 2, LIT, uvOf(n), z)
    for (const [n, a] of [
      ['v9', 15],
      ['v2', 18.4],
      ['v11', 21.4],
    ])
      face(s0 - 0.4, FAR + a, FAR + a + 2.8, k.base + 8, k.base + 19.2, LIT, uvOf(n), 360)
    face(s0 - 0.4, FAR + 15, FAR + 23.6, k.base + 22.5, k.base + 30, SCREEN, [0, 0, 1, 1], 1100, 1)
    lamp(r, s0 - 4, FAR + 10, 15, 9000, 7, false, [1, 0.78, 0.7], 0).deep = -1
    // the round tower, a little further on
    const R = 8.6,
      s = cross + 74,
      d = WALK - 7,
      g = geo(r, s),
      c = at(s, d),
      ring = (a, rad = R) => [c[0] + Math.cos(a) * rad, c[2] + Math.sin(a) * rad],
      N = 20
    for (let i = 0; i < N; i++) {
      const [a, b] = [(i / N) * 6.2832, ((i + 1) / N) * 6.2832],
        [p, q] = [ring(a), ring(b)],
        m = (a + b) / 2
      g.quad(
        [p[0], c[1], p[1]],
        [q[0], c[1], q[1]],
        [q[0], c[1] + 36, q[1]],
        [p[0], c[1] + 36, p[1]],
        [i * 2.7, 36, (i + 1) * 2.7, 0],
        [PLAIN, r.from + s, 0.4, 3],
        [0.62, 0.63, 0.64],
        0,
        [Math.cos(m), 0, Math.sin(m)],
      )
    }
    for (const [n, a, y, tall] of [
      ['ten', 0.28, 20, 14],
      ['ten', -0.75, 20, 14],
    ]) {
      const t = Math.atan2(-net.place(r, s).t[2], -net.place(r, s).t[0]) + a,
        w = tall / 4 / R,
        [p, q] = [ring(t + w / 2, R + 0.12), ring(t - w / 2, R + 0.12)]
      g.quad(
        [p[0], c[1] + y, p[1]],
        [q[0], c[1] + y, q[1]],
        [q[0], c[1] + y + tall, q[1]],
        [p[0], c[1] + y + tall, p[1]],
        uvOf(n),
        [LIT, r.from + s, 420, 0],
        [1, 1, 1],
        0,
        [Math.cos(t), 0, Math.sin(t)],
      )
    }
    // before it, on this side: the station, and in front of the station a dog who waits
    const S0 = cross - WIDE - 46
    const st = house(S0, S0 + 30, WALK - 7, 20, 3, { kind: 0, low: 5, col: [0.9, 0.9, 0.88], sells: 1 })
    flat(S0, S0 + 42.6, WALK - 27, WALK, KERB, PAVING)
    face(S0 + 30.1, WALK - 27, WALK - 7, st.base, st.base + 5, SHOP, [0, 5, 20, 0], 0.12, 1)
    {
      const e = net.place(r, S0 + 30.2),
        p = at(S0 + 30.25, WALK - 8),
        q = at(S0 + 30.25, WALK - 18)
      geo(r, S0).quad(
        [p[0], st.base + 6, p[2]],
        [q[0], st.base + 6, q[2]],
        [q[0], st.base + 8.6, q[2]],
        [p[0], st.base + 8.6, p[2]],
        uvOf('station'),
        [LIT, r.from + S0, 220, 0],
        [1, 1, 1],
        0,
        e.t,
      )
    }
    const dog = [cross - WIDE - 7.6, -7.6],
      BRONZE = [0.055, 0.04, 0.022],
      lump = (a, b, y0, y1, w, l) =>
        box(r, dog[0] + a, dog[1] + b - w / 2, dog[1] + b + w / 2, y0 + KERB, y1 + KERB, l, PLAIN, { col: BRONZE, w: 3 })
    box(r, dog[0], dog[1] - 0.55, dog[1] + 0.55, KERB, KERB + 1.15, 1.5, STONE, { uv: [0, 0, 1.2, 1.2] })
    lump(-0.18, 0, 1.15, 1.72, 0.34, 0.42)
    lump(0.08, 0, 1.15, 1.95, 0.3, 0.3)
    lump(0.2, 0, 1.92, 2.22, 0.27, 0.34)
    lump(0.4, 0, 1.94, 2.06, 0.13, 0.2)
    for (const e of [-0.08, 0.08]) {
      lump(0.12, e * 1.1, 2.2, 2.32, 0.07, 0.07)
      lump(0.24, e, 1.15, 1.6, 0.08, 0.09)
    }
    // and round him a bench in a ring, with a tree in it
    for (const [a, b] of [
      [-5.5, -10.5],
      [-12, -11.5],
    ]) {
      const p = at(cross - WIDE + a, b)
      tree(geo(r, cross), r.from + cross - 14, p, rr(7, 8.5), rr(6, 7.5))
      box(r, cross - WIDE + a, b - 1.5, b + 1.5, KERB, KERB + 0.42, 3, STONE, { uv: [0, 0, 1, 1] })
    }
  }
  function tree(g, S, p, tall, wide) {
    const t = rnd() * 3.14,
      seed = rnd(),
      col = pick([
        [0.062, 0.085, 0.024],
        [0.085, 0.088, 0.022],
        [0.15, 0.115, 0.022],
      ])
    for (const a of [t, t + Math.PI / 2]) {
      const c = (Math.cos(a) * wide) / 2,
        s = (Math.sin(a) * wide) / 2
      g.quad(
        [p[0] - c, p[1], p[2] - s],
        [p[0] + c, p[1], p[2] + s],
        [p[0] + c, p[1] + tall, p[2] + s],
        [p[0] - c, p[1] + tall, p[2] - s],
        [-1, 1, 1, 0],
        [TREE, S, seed, 0],
        col,
        0,
        [-Math.sin(a), 0, Math.cos(a)],
      )
    }
  }

  // ---------------------------------------------------------------- the railway, on a bridge over the street
  {
    const s = cross - 92
    box(r, s, -130, 150, 5.6, 7.2, 9, STONE, { uv: [0, 0, 6, 90] })
    for (const e of [-4.4, 4.4]) box(r, s + e, -130, 150, 7.2, 8.0, 0.25, STEEL)
    for (const d of [-11.5, 19.8]) box(r, s, d - 1, d + 1, -0.6, 5.6, 7, STONE, { uv: [0, 0, 4, 5] })
    box(r, s - 4.55, -4, 4, 5.75, 6.9, 0.05, SIGN, { uv: uvOf('height2'), z: 60, w: 1.2 })
    // the trains are long boxes that are only there where one is at the moment (shade.js)
    for (const [e, w] of [
      [-2.1, 0],
      [2.1, 1],
    ])
      for (const f of [-1.42, 1.42]) {
        const a = at(s + e + f, -130, 7.35),
          b = at(s + e + f, 150, 7.35),
          g = geo(r, s)
        g.quad(
          a,
          b,
          [b[0], b[1] + 3.3, b[2]],
          [a[0], a[1] + 3.3, a[2]],
          [0, 3.3, 280, 0],
          [TRAIN, r.from + s, w, 0],
          [0.12, 0.36, 0.12],
          0,
          net.place(r, s).t.map((v) => v * Math.sign(f)),
        )
      }
  }

  // ---------------------------------------------------------------- traffic lights, lamps, trees, fences
  // Lights lie on their sides here: green on the left, red on the right. i: which crossing; way: 1 for those who come up the street, -1 for the
  // others, 0 for the street that crosses.
  const head = (g, S, p, t, right, i, who, walk) => {
    const Q = (u, v, out) => [p[0] + right[0] * u - t[0] * out, p[1] + v, p[2] + right[2] * u - t[2] * out],
      n = t.map((v) => -v)
    if (walk) {
      g.quad(
        Q(-0.2, -0.42, 0),
        Q(0.2, -0.42, 0),
        Q(0.2, 0.42, 0),
        Q(-0.2, 0.42, 0),
        [0, 1, 1, 0],
        [PLAIN, S, 0.2, 3],
        [0.03, 0.03, 0.032],
        0,
        n,
      )
      for (const [k, y] of [
        [4, 0.2],
        [3, -0.2],
      ])
        g.quad(
          Q(-0.15, y - 0.16, 0.03),
          Q(0.15, y - 0.16, 0.03),
          Q(0.15, y + 0.16, 0.03),
          Q(-0.15, y + 0.16, 0.03),
          [-1, 1, 1, -1],
          [SIGNAL, S, i * 10 + k, who],
          [1, 1, 1],
          0,
          n,
        )
      return
    }
    g.quad(
      Q(-0.66, -0.23, 0),
      Q(0.66, -0.23, 0),
      Q(0.66, 0.23, 0),
      Q(-0.66, 0.23, 0),
      [0, 1, 1, 0],
      [PLAIN, S, 0.2, 3],
      [0.3, 0.31, 0.3],
      0,
      n,
    )
    for (const k of [0, 1, 2]) {
      const u = (k - 1) * 0.4
      g.quad(
        Q(u - 0.17, -0.17, 0.03),
        Q(u + 0.17, -0.17, 0.03),
        Q(u + 0.17, 0.17, 0.03),
        Q(u - 0.17, 0.17, 0.03),
        [-1, 1, 1, -1],
        [SIGNAL, S, i * 10 + k, who],
        [1, 1, 1],
        0,
        n,
      )
    }
  }
  lights.forEach((s, i) => {
    const w = s === cross ? WIDE : 4,
      f = net.place(r, s),
      S = r.from + s,
      g = geo(r, s),
      back = f.t.map((v) => -v),
      left = f.r.map((v) => -v),
      post = (a, d, y) => box(r, a, d - 0.08, d + 0.08, KERB - 0.1, y, 0.16, STEEL)
    // for us: one on the far side, on an arm over the road, and one before the crossing for whoever stands right at the line
    for (const [a, d, arm] of [
      [s + w + 5.4, -5.2, -1.2],
      [s - w - 5.6, -5.2, -3.3],
    ]) {
      post(a, d, 6)
      box(r, a, d, arm, 5.72, 5.8, 0.08, STEEL)
      head(g, S, at(a - 0.12, arm, 5.55), f.t, f.r, i, 0)
    }
    // for them
    post(s - w - 5.2, 14.4, 6)
    box(r, s - w - 5.2, 9.6, 14.4, 5.72, 5.8, 0.08, STEEL)
    head(g, S, at(s - w - 5.1, 9.9, 5.55), back, left, i, 0)
    // for whoever comes out of the other street
    for (const [a, d, t, rr2] of [
      [s + w + 1.4, -10.4, f.r, back],
      [s - w - 1.4, 19.4, left, f.t],
    ]) {
      post(a, d, 6)
      head(g, S, at(a, d, 5.5), t, rr2, i, 1)
    }
    // and for those on foot: a man who stands and one who walks
    for (const [a, d, t, rr2, who] of [
      [s - w - 3, RIGHT + 1.4, f.r, back, 2],
      [s + w + 3, RIGHT + 1.4, f.r, back, 2],
      [s - w - 3.2, LEFT - 1.6, left, f.t, 2],
      [s + w + 3.2, LEFT - 1.6, left, f.t, 2],
      [s + w + 1.6, LEFT - 3.4, f.t, f.r, 3],
      [s - w - 1.6, RIGHT + 3.4, back, left, 3],
    ]) {
      post(a, d, 2.9)
      head(g, S, at(a, d - 0.1 * Math.sign(d), 2.75), t, rr2, i, who, true)
    }
  })
  for (let s = P0 + 8; s < P1 - 6; s += 26) {
    for (const [d, e] of [
      [LEFT - 0.7, 1],
      [RIGHT + 0.7, -1],
    ]) {
      const a = s + (e < 0 ? 13 : 0)
      if (gap(a, 7) || (e > 0 && shop(a, 10))) continue
      box(r, a, d - 0.08, d + 0.08, KERB, 8.2, 0.16, STEEL)
      box(r, a, Math.min(d, d + 1.7 * e), Math.max(d, d + 1.7 * e), 8.14, 8.22, 0.09, STEEL)
      lamp(r, a, d + 1.5 * e, 8.1, 1500, 0.34, false, MERC, 11000)
    }
  }
  for (let s = P0 + 15; s < P1 - 6; s += 13)
    for (const [d, e] of [
      [LEFT - 1.15, 1],
      [RIGHT + 1.15, -1],
    ]) {
      if (gap(s, 9) || (e > 0 && shop(s, 10)) || (corner(s) && s < cross)) continue
      const p = at(s, d, KERB)
      if (rnd() < 0.86) tree(geo(r, s), r.from + s, p, rr(6, 8.5), rr(4.4, 6.2))
      // white pipes along the kerb, so that nobody runs out between two cars
      for (const y of [0.42, 0.78])
        strip(r, s + 1.5, s + 11, d + 0.55 * e, KERB + y, d + 0.55 * e, KERB + y + 0.06, PLAIN, { col: [0.6, 0.6, 0.56], w: 3 })
      for (const q of [1.5, 6.2, 11])
        box(r, s + q, d + 0.55 * e - 0.03, d + 0.55 * e + 0.03, KERB, KERB + 0.86, 0.06, PLAIN, { col: [0.6, 0.6, 0.56], w: 3 })
    }

  // ---------------------------------------------------------------- the five forecourts
  const LOOK = {
    gas: { col: [0.86, 0.87, 0.85], band: [0.85, 0.42, 0.03] },
    tyres: { col: [0.9, 0.88, 0.8], band: [0.62, 0.05, 0.03] },
    tune: { col: [0.42, 0.43, 0.46], band: [0.09, 0.08, 0.3] },
    body: { col: [0.8, 0.82, 0.84], band: [0.03, 0.26, 0.3] },
    store: { col: [0.92, 0.92, 0.9], band: [0.05, 0.22, 0.5] },
  }
  for (const q of shops) {
    const { from, to, deep, name } = q,
      m = (from + to) / 2,
      { col, band } = LOOK[name],
      back = deep - 0.35,
      g = geo(r, m),
      S = r.from + m
    // concrete to drive on, and a kerb with a gap in it, so to speak
    flat(from - 9, to + 9, back, LEFT, 0.004, 29, { z: from - 9, uv: [LEFT - back, to + 9, 0, from - 9], w: 1 })
    // the house behind it: bays with their doors up, or a shop window
    const f = net.place(r, m),
      A = at(from - 3, back),
      B = at(to + 3, back),
      base = A[1],
      tall = name === 'store' ? 4.4 : 6.2,
      up = (p, y) => [p[0], y, p[2]]
    g.quad(
      up(A, base),
      up(B, base),
      up(B, base + tall),
      up(A, base + tall),
      [0, tall, to - from + 6, 0],
      [SHOP, S, 0.2, { gas: 2, tyres: 3, tune: 3, body: 3, store: 4 }[name]],
      col,
      0,
      f.r,
    )
    const C = at(from - 3, back - 14),
      D = at(to + 3, back - 14)
    for (const [p, w] of [
      [A, C],
      [B, D],
    ])
      g.quad(
        up(p, base),
        up(w, base),
        up(w, base + tall + 0.9),
        up(p, base + tall + 0.9),
        [0, tall, 14, 0],
        [PLAIN, S, 0.4, 3],
        col,
        0,
        p === A ? f.t.map((v) => -v) : f.t,
      )
    g.quad(
      up(A, base + tall + 0.9),
      up(B, base + tall + 0.9),
      up(D, base + tall + 0.9),
      up(C, base + tall + 0.9),
      [0, 0, 1, 1],
      [WALL, S, 0.5, 2],
      [0.7, 0.7, 0.7],
      0,
      [0, 1, 0],
    )
    // a band of colour over it all, with the name on it
    const e = 0.5,
      a2 = at(from - 3, back + e),
      b2 = at(to + 3, back + e)
    g.quad(
      up(a2, base + tall - 0.35),
      up(b2, base + tall - 0.35),
      up(b2, base + tall + 1.25),
      up(a2, base + tall + 1.25),
      [0, 0, 1, 1],
      [GLOW, S, 46, 0],
      band,
      0,
      f.r,
    )
    {
      const w = Math.min(15, to - from - 2),
        p = at(m - w / 2, back + e + 0.05),
        o = at(m + w / 2, back + e + 0.05)
      g.quad(
        up(p, base + tall - 0.35),
        up(o, base + tall - 0.35),
        up(o, base + tall + 1.25),
        up(p, base + tall + 1.25),
        uvOf('at_' + name),
        [LIT, S, 210, 0],
        [1, 1, 1],
        0,
        f.r,
      )
    }
    // a pole by the road with the same name on it, seen from far off
    {
      const s = from - 10.5,
        p = at(s, -7.2),
        o = at(s, -4.9)
      box(r, s, -6.15, -5.95, 0, 9.4, 0.2, STEEL)
      for (const [x, y, k] of [
        [p, o, -1],
        [o, p, 1],
      ]) {
        const t = f.t.map((v) => v * 0.07 * k)
        g.quad(
          [x[0] + t[0], base + 6.6, x[2] + t[2]],
          [y[0] + t[0], base + 6.6, y[2] + t[2]],
          [y[0] + t[0], base + 8.9, y[2] + t[2]],
          [x[0] + t[0], base + 8.9, x[2] + t[2]],
          uvOf('pole_' + name),
          [LIT, S, 330, 0],
          [1, 1, 1],
          0,
          f.t.map((v) => v * k),
        )
      }
    }
    // light: tubes under a roof, or along the front
    if (name === 'gas') {
      // the roof over the pumps, and the pumps
      box(r, m, -14.2, -5.4, 4.7, 5.35, to - from - 8, PLAIN, { col: [0.8, 0.8, 0.78], w: 3 })
      const x0 = at(from + 4, -5.35),
        x1 = at(to - 4, -5.35)
      g.quad(
        up(x0, base + 4.68),
        up(x1, base + 4.68),
        up(x1, base + 5.37),
        up(x0, base + 5.37),
        [0, 0, 1, 1],
        [GLOW, S, 60, 0],
        band,
        0,
        f.r,
      )
      for (const s of [from + 12, to - 12]) {
        box(r, s, -9.95, -9.7, 0, 4.7, 0.25, STEEL)
        for (const d of [-12.4, -7.2]) lamp(r, s, d, 4.6, 520, 1.1, true, TUBE, 6000)
      }
      lamp(r, m, -7.2, 4.6, 520, 1.1, true, TUBE, 6000)
      box(r, m, -10.4, -9.2, 0, 0.18, 17, STONE, { uv: [0, 0, 1, 17] })
      for (const s of [m - 6, m, m + 6]) {
        box(r, s, -10.15, -9.45, 0.18, 1.75, 0.9, PLAIN, { col: band, w: 3 })
        for (const [d, k] of [
          [-9.43, 1],
          [-10.17, -1],
        ]) {
          const p = at(s - 0.42 * k, d, 0),
            o = at(s + 0.42 * k, d, 0)
          g.quad(
            up(p, base + 0.9),
            up(o, base + 0.9),
            up(o, base + 1.7),
            up(p, base + 1.7),
            uvOf('pump'),
            [LIT, S, 120, 0],
            [1, 1, 1],
            0,
            f.r.map((v) => v * k),
          )
        }
      }
    } else {
      for (const s of [from + 6, m, to - 6]) lamp(r, s, back + 1.3, tall - 0.9, 460, 1.0, true, TUBE, 6000)
      // what stands about: tyres in stacks, drums, a van that has not moved for years
      if (name === 'tyres')
        for (let k = 0; k < 5; k++) {
          const s = from + 1.2 + k * 0.75
          strip(r, s, s + 0.62, back + 1.35, 0, back + 1.35, 1.05, 65, { step: 0.62 })
          strip(r, s, s + 0.62, back + 0.75, 1.05, back + 1.35, 1.05, 65, { step: 0.62, z: 1 })
        }
      if (name === 'tune' || name === 'body')
        for (const s of [to - 1, to - 1.9])
          box(r, s, back + 0.6, back + 1.25, 0, 0.95, 0.65, PLAIN, { col: name === 'tune' ? [0.05, 0.09, 0.22] : [0.32, 0.06, 0.03], w: 3 })
    }
    // two flags that say what one can have here today, printed on both sides
    for (const s of [from - 6, to + 6]) {
      box(r, s, -5.32, -5.28, 0, 3.2, 0.04, STEEL)
      for (const k of [-1, 1]) {
        const [p, o] = [at(s + 0.015 * k, -5.9), at(s + 0.015 * k, -5.3)],
          [a, b] = k < 0 ? [p, o] : [o, p]
        g.quad(
          up(a, base + 0.9),
          up(b, base + 0.9),
          up(b, base + 3.1),
          up(a, base + 3.1),
          uvOf('flag'),
          [SIGN, S, 30, 0.3],
          [1, 1, 1],
          0,
          f.t.map((v) => v * k),
        )
      }
    }
  }
  return { meshes }
}
