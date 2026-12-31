import { uvOf } from './atlas.js'
import { bumps, shore, SEA } from './hills.js'

// What people have built out in the country: a toll gate where the road gets narrow and one where it stops being so, poles with wires, houses
// with tiled roofs, a shrine, mirrors and arrows in the hairpins, a tea house on the pass, and down by the sea blocks of concrete against the
// waves, a lighthouse and a village. At night there is next to no light there, so every lamp says that somebody is, or was, about.
const HOUSE = 84,
  SURF = 83,
  STEEL = 7,
  STONE = 2,
  STRIPES = 18,
  SIGN = 9,
  LIT = 10,
  GLOW = 13,
  BLINK = 12
const WHITE = [0.62, 0.6, 0.55],
  RED = [0.42, 0.045, 0.025],
  DARK = [0.028, 0.026, 0.024]

export function roadside({ net, geo, Geo, dice, strip, box, board, lamp, pos, MERC, TUBE, SOD, west }) {
  const { land, hakone, shonan, meshes, keep, tree } = west,
    { rnd, rr, pick } = dice(1993),
    wide = (r, s, side) => land.side(r, s, side).wide,
    // a place beside a road: `off` metres from its edge. The height is that of the ground there.
    beside = (r, s, side, off) => {
      const f = net.place(r, s),
        d = (wide(r, s, side) + off) * side,
        x = f.p[0] + f.r[0] * d,
        z = f.p[2] + f.r[2] * d
      return { x, z, y: land.high(x, z), d, f }
    }
  // a block standing on the ground, w wide (along `yaw`), l deep
  const block = (g, S, x, z, yaw, w, l, y0, y1, mat, o = {}) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      P = (a, b, y) => [x + (a * w * c) / 2 - (b * l * s) / 2, y, z + (a * w * s) / 2 + (b * l * c) / 2],
      ring = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]
    ring.forEach(([a, b], i) => {
      const [e, f] = ring[(i + 1) % 4],
        long = i % 2 ? l : w,
        n = [((a + e) / 2) * c - ((b + f) / 2) * s, 0, ((a + e) / 2) * s + ((b + f) / 2) * c]
      g.quad(
        P(a, b, y0),
        P(e, f, y0),
        P(e, f, y1),
        P(a, b, y1),
        o.uv?.[i] || [0, y1 - y0, long, 0],
        [mat, S, (o.z || 0) + i * 0.13, o.w || 0],
        o.col || [1, 1, 1],
        0,
        n,
      )
    })
    g.quad(
      P(-1, -1, y1),
      P(1, -1, y1),
      P(1, 1, y1),
      P(-1, 1, y1),
      [0, 0, w, l],
      [o.lid ?? mat, S, o.z || 0, o.lidw ?? 3],
      o.top || o.col || [1, 1, 1],
      0,
      [0, 1, 0],
    )
  }
  // a house: walls, and a roof of tiles that hangs over on all sides. floors: 1 or 2
  const house = (g, S, x, z, yaw, w, l, floors, o = {}) => {
    const y = o.y ?? Math.min(...[-1, 1].flatMap((a) => [-1, 1].map((b) => land.high(x + a * w * 0.4, z + b * l * 0.4)))) - 0.3,
      top = y + 0.5 + floors * 2.75,
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      seed = rnd(),
      wall =
        o.col ||
        pick([
          [0.4, 0.37, 0.31],
          [0.46, 0.44, 0.39],
          [0.3, 0.25, 0.19],
          [0.36, 0.35, 0.32],
        ]),
      tiles =
        o.roof ||
        pick([
          [0.062, 0.066, 0.072],
          [0.075, 0.074, 0.072],
          [0.05, 0.062, 0.078],
          [0.13, 0.055, 0.035],
        ]),
      P = (a, b, h) => [x + a * c - b * s, h, z + a * s + b * c],
      W = w / 2 + 0.75,
      D = l / 2 + 0.75,
      rise = l * 0.24
    block(g, S, x, z, yaw, w, l, y, top, HOUSE, { col: wall, z: seed, w: o.shed ? 2 : 0 })
    // two slopes, and under each end of the ridge a triangle of wall
    for (const k of [-1, 1]) {
      const n = [-s * k * 0.42, 0.9, c * k * 0.42]
      g.quad(
        P(-W, D * k, top - 0.18),
        P(W, D * k, top - 0.18),
        P(W, 0, top + rise),
        P(-W, 0, top + rise),
        [0, D * 1.1, W * 2, 0],
        [HOUSE, S, seed, o.shed ? 2 : 1],
        o.shed ? [0.2, 0.19, 0.17] : tiles,
        0,
        n,
      )
      g.quad(
        P(-W, D * k, top - 0.36),
        P(W, D * k, top - 0.36),
        P(W, D * k, top - 0.16),
        P(-W, D * k, top - 0.16),
        [0, 0.2, W * 2, 0],
        [HOUSE, S, seed, 3],
        [0.05, 0.04, 0.032],
        0,
        [-s * k, 0, c * k],
      )
      const e = (w / 2) * k
      g.quad(P(e, -l / 2, top), P(e, l / 2, top), P(e, 0, top + rise), P(e, 0, top + rise), [0, 1, l, 0], [HOUSE, S, seed, 3], wall, 0, [
        c * k,
        0,
        s * k,
      ])
    }
    g.quad(
      P(-W, -0.17, top + rise + 0.08),
      P(W, -0.17, top + rise + 0.08),
      P(W, 0.17, top + rise + 0.08),
      P(-W, 0.17, top + rise + 0.08),
      [0, 0, W * 2, 0.3],
      [HOUSE, S, seed, 1],
      tiles.map((v) => v * 0.8),
      0,
      [0, 1, 0],
    )
    keep.push([x, z, Math.hypot(w, l) / 2 + 1])
    return { y, top, P, seed }
  }
  // a wire that hangs from one place to another
  const wire = (g, S, a, b, sag) => {
    let was = a
    const w = 0.022
    for (let i = 1; i <= 5; i++) {
      const t = i / 5,
        q = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t - (k === 1 ? sag * 4 * t * (1 - t) : 0))
      g.quad(
        [was[0], was[1] - w, was[2]],
        [q[0], q[1] - w, q[2]],
        [q[0], q[1] + w, q[2]],
        [was[0], was[1] + w, was[2]],
        [0, 0, 1, 1],
        [HOUSE, S, 0.3, 3],
        DARK,
        0,
        [0, 1, 0],
      )
      was = q
    }
  }
  // poles along a road, and what hangs between them. light(i): is there a lamp on this one?
  const poles = (r, from, to, side, light) => {
    let was = null
    for (let s = from, i = 0; s < to; s += 33, i++) {
      const q = beside(r, s, side, 0.75),
        S = r.from + s,
        g = geo(r, s),
        yaw = Math.atan2(q.f.r[2], q.f.r[0]),
        tall = q.f.p[1] + 9.2,
        at = (d, y) => [q.x + q.f.r[0] * d, y, q.z + q.f.r[2] * d]
      block(g, S, q.x, q.z, yaw, 0.26, 0.26, q.y - 0.4, tall, HOUSE, { col: [0.3, 0.29, 0.27], w: 3 })
      for (const [y, l] of [
        [tall - 0.35, 1.9],
        [tall - 1.15, 1.5],
      ])
        block(g, S, q.x, q.z, yaw, l, 0.09, y, y + 0.09, HOUSE, { col: [0.2, 0.19, 0.18], w: 3 })
      if (i % 3 === 1)
        block(g, S, ...[at(-side * 0.34, 0)].flatMap(([x, , z]) => [x, z]), yaw, 0.42, 0.42, tall - 2.6, tall - 1.7, HOUSE, {
          col: [0.24, 0.25, 0.25],
          w: 3,
        })
      const ends = [
        ...[-0.85, -0.3, 0.85].map((d) => at(d, tall - 0.2)),
        ...[-0.6, 0.6].map((d) => at(d, tall - 1.0)),
        at(-side * 0.16, tall - 2.9), // the telephone
        at(-side * 0.16, tall - 3.2),
      ]
      if (was) ends.forEach((e, k) => wire(g, S, was[k], e, k < 5 ? 0.42 : 0.62))
      was = ends
      if (light?.(i)) {
        const x = q.d - side * 1.5
        box(r, s, Math.min(q.d, x), Math.max(q.d, x), 5.3, 5.36, 0.06, STEEL)
        lamp(r, s, x, 5.2, 210, 0.3, false, TUBE, 4200)
      }
    }
  }

  // ---------------------------------------------------------------- the toll gates
  const toll = (r, s, into) => {
    const g = geo(r, s),
      S = r.from + s
    // a roof over both lanes, and the lamps under it
    box(r, s, -7.6, 7.6, 5.0, 5.75, 9.5, STONE, { g, uv: [0, 0, 6, 15] })
    for (const x of [-6.9, 6.9]) for (const e of [-3.8, 3.8]) box(r, s + e, x - 0.17, x + 0.17, -0.3, 5.0, 0.34, STEEL, { g })
    for (const x of [-3.2, 3.2]) for (const e of [-2.6, 2.6]) lamp(r, s + e, x, 4.9, 420, 0.62, true, TUBE, 5200)
    const face = s - 4.8 * into
    board(r, face, -3.4, 3.4, 5.02, 5.72, LIT, uvOf('toll'), { g, z: 130 })
    // an island in the middle, with somebody's box on it: a chair, a heater, a radio
    box(r, s, -0.5, 0.5, 0, 0.2, 13, STONE, { g, uv: [0, 0, 1, 13] })
    box(r, s - 6.6, -0.5, 0.5, 0.2, 0.95, 0.3, STRIPES, { g, uv: [0, 1, 0.5, 0] })
    box(r, s + 6.6, -0.5, 0.5, 0.2, 0.95, 0.3, STRIPES, { g, uv: [0, 1, 0.5, 0] })
    box(r, s, -0.48, 0.48, 0.2, 1.05, 2.3, HOUSE, { g, col: [0.4, 0.42, 0.4], w: 3 })
    box(r, s, -0.46, 0.46, 1.05, 2.0, 2.2, GLOW, { g, z: 34, col: [0.86, 1, 0.92] })
    box(r, s, -0.56, 0.56, 2.0, 2.5, 2.5, HOUSE, { g, col: [0.36, 0.36, 0.34], w: 3 })
    for (const x of [-1.9, 1.9])
      board(r, face, x - 0.24, x + 0.24, 4.42, 4.9, GLOW, [0, 0, 1, 1], { g, z: 900, col: x * into < 0 ? [0.1, 1, 0.45] : [1, 0.08, 0.04] })
    const q = beside(r, s - 7, -1, 7.5)
    house(g, S, q.x, q.z, Math.atan2(q.f.t[2], q.f.t[0]), 9, 5.5, 1, { col: [0.44, 0.44, 0.41] })
  }
  toll(hakone, hakone.gate, 1)
  toll(shonan, shonan.gate, 1)

  // ---------------------------------------------------------------- the plain, the village in it, and the one by the sea
  poles(hakone, 1010, 2480, -1, (i) => i % 7 === 3 || (i > 17 && i < 30 && i % 2 === 0))
  poles(hakone, 9150, 10010, 1, (i) => i % 8 === 2)
  poles(shonan, 2230, 4440, 1, (i) => (i > 21 && i < 48 ? i % 2 === 0 : i % 6 === 0))
  const homes = (r, from, to, sides, near, chance, o = {}) => {
    for (let s = from; s < to; s += rr(13, 21))
      for (const side of sides) {
        if (rnd() > chance) continue
        const w = rr(8, 13),
          l = rr(6.5, 9),
          floors = rnd() < 0.55 ? 2 : 1,
          q = beside(r, s, side, rr(...near) + l / 2),
          yaw = Math.atan2(q.f.t[2], q.f.t[0]) + rr(-0.06, 0.06)
        if (q.y > q.f.p[1] + 5 || q.y < (o.low ?? SEA + 2) || q.y < q.f.p[1] - 6) continue
        if (!west.standing(q.x, q.z, Math.hypot(w, l) / 2)) continue
        house(geo(r, s), r.from + s, q.x, q.z, yaw, w, l, floors, { shed: rnd() < 0.12, ...o })
        if (rnd() < 0.4) {
          const p = beside(r, s + w * 0.7, side, 1.6)
          if (west.standing(p.x, p.z, 1))
            tree(geo(r, s), r.from + s, p.x, p.z, rr(2.5, 5), rr(2, 4), rnd() < 0.5 ? 1 : 0, [0.045, 0.062, 0.022])
        }
      }
  }
  homes(hakone, 1560, 2010, [-1, 1], [2.2, 5], 0.82)
  homes(hakone, 1640, 1980, [-1, 1], [18, 30], 0.5)
  homes(shonan, 2980, 3860, [1], [1.8, 4], 0.85)
  homes(shonan, 3020, 3800, [1], [16, 27], 0.55)
  homes(shonan, 160, 700, [1], [3, 9], 0.3)
  // farms, standing about in the fields with a few trees against the wind
  for (let k = 0; k < 46; k++) {
    const x = rr(-3000, -1760),
      z = rr(-330, 1300),
      a = land.away(x, z)
    if (a < 45 || a > 620 || land.high(x, z) > 12 || !west.standing(x, z, 12)) continue
    const g = new Geo(),
      S = hakone.from + 1800,
      yaw = 0.21 + Math.round(rnd()) * (Math.PI / 2)
    meshes.push(g)
    house(g, S, x, z, yaw, rr(11, 16), rr(7, 9.5), rnd() < 0.4 ? 2 : 1)
    if (rnd() < 0.6) house(g, S, x + Math.cos(yaw + 0.8) * 15, z + Math.sin(yaw + 0.8) * 15, yaw + Math.PI / 2, 8, 5.5, 1, { shed: true })
    for (let i = 0; i < 5; i++) {
      const b = rr(-2.6, -0.6)
      tree(g, S, x + Math.cos(b) * rr(12, 17), z + Math.sin(b) * rr(12, 17), rr(7, 12), rr(4, 7), 0, [0.038, 0.056, 0.02])
    }
  }
  // what is left of the rice: straw, stood up in bundles to dry
  for (let k = 0; k < 900; k++) {
    const s = rr(1100, 2350),
      q = beside(hakone, s, rnd() < 0.5 ? -1 : 1, rr(6, 90))
    if (bumps(q.x, q.z, 60, 51) < 0.55 || q.y > 9 || !west.standing(q.x, q.z, 1)) continue
    tree(geo(hakone, s), hakone.from + s, q.x, q.z, rr(0.9, 1.4), rr(0.9, 1.3), 2, [0.25, 0.185, 0.075])
  }
  // machines that sell drinks to nobody: one sees them from half a mile away
  const machines = (r, s, side, names, off = 1.1) => {
    names.forEach((n, i) => {
      const q = beside(r, s + i * 1.25, side, off),
        x = q.d
      box(r, s + i * 1.25, x - 0.4, x + 0.4, -0.2, 1.86, 1.1, STEEL)
      const f = q.f,
        a = pos(r, 0, x - 0.415 * side, 0.1, f),
        t = f.t.map((v) => v * 0.5 * side)
      geo(r, s).quad(
        a.map((v, k) => v - t[k]),
        a.map((v, k) => v + t[k]),
        a.map((v, k) => v + t[k] + (k === 1 ? 1.7 : 0)),
        a.map((v, k) => v - t[k] + (k === 1 ? 1.7 : 0)),
        uvOf(n),
        [LIT, r.from + s, 230, 0],
        [1, 1, 1],
        0,
        f.r.map((v) => -v * side),
      )
    })
    lamp(r, s + 0.8, side * (wide(r, s, side) + off - 0.7), 1.2, 60, 0.5, false, [0.8, 0.95, 1], 0)
  }
  machines(hakone, 1772, -1, ['cola', 'tea', 'black'])
  machines(shonan, 3330, 1, ['cola', 'black', 'soup'])
  machines(hakone, 9420, 1, ['tea'])
  machines(shonan, shonan.bay[0] + 5, -1, ['coffee', 'cola', 'tea'], -0.9) // (with their backs to the sea)

  // ---------------------------------------------------------------- at the foot of the mountain: a shrine, that is the way in to the woods
  {
    const s = 2462,
      side = -1,
      q = beside(hakone, s, side, 5),
      g = geo(hakone, s),
      S = hakone.from + s,
      yaw = Math.atan2(q.f.t[2], q.f.t[0]),
      at = (a, b) => [q.x + Math.cos(yaw) * a + q.f.r[0] * side * b, q.z + Math.sin(yaw) * a + q.f.r[2] * side * b]
    for (const a of [-1.9, 1.9]) block(g, S, ...at(a, 0), yaw, 0.34, 0.34, q.y - 0.4, q.y + 4.4, HOUSE, { col: RED, w: 3 })
    block(g, S, ...at(0, 0), yaw, 5.9, 0.42, q.y + 4.35, q.y + 4.75, HOUSE, { col: RED, w: 3 })
    block(g, S, ...at(0, 0), yaw, 6.3, 0.5, q.y + 4.75, q.y + 4.92, HOUSE, { col: DARK, w: 3 })
    block(g, S, ...at(0, 0), yaw, 4.5, 0.22, q.y + 3.45, q.y + 3.75, HOUSE, { col: RED, w: 3 })
    for (const a of [-3.3, 3.3]) {
      block(g, S, ...at(a, 0.6), yaw, 0.5, 0.5, q.y - 0.3, q.y + 1.25, STONE)
      block(g, S, ...at(a, 0.6), yaw, 0.46, 0.46, q.y + 1.25, q.y + 1.65, GLOW, { z: 26, col: [1, 0.7, 0.34] })
      block(g, S, ...at(a, 0.6), yaw, 0.8, 0.8, q.y + 1.65, q.y + 1.85, STONE)
    }
    for (let i = 0; i < 7; i++) {
      const [x, z] = at(0, 2 + i * 0.7)
      block(g, S, x, z, yaw, 2.6, 0.72, q.y - 0.6, q.y + 0.16 * (i + 1), STONE)
    }
    const [x, z] = at(0, 10.5)
    house(g, S, x, z, yaw, 6, 4.6, 1, { y: q.y + 0.9, col: [0.3, 0.2, 0.13], roof: [0.05, 0.075, 0.062] })
    keep.push([q.x, q.z, 4.5])
  }

  // ---------------------------------------------------------------- the hairpins: arrows on their outer side, a mirror, a lamp
  const bends = []
  for (let s = 2500; s < 9400; s += 4) {
    const k = Math.abs(net.place(hakone, s).k)
    if (k > 0.04 && k >= Math.abs(net.place(hakone, s - 4).k) && k > Math.abs(net.place(hakone, s + 4).k) && s - (bends.at(-1) ?? 0) > 60)
      bends.push(s)
  }
  bends.forEach((s, i) => {
    const right = net.place(hakone, s).k > 0,
      side = right ? -1 : 1, // the outer one
      S = hakone.from + s
    for (let a = -21; a <= 21; a += 6) {
      // each arrow stands square to whoever comes up to it
      const q = beside(hakone, s + a, side, 0.5),
        g = geo(hakone, s + a),
        to = net.place(hakone, s + a - 13),
        dx = to.p[0] - q.x,
        dz = to.p[2] - q.z,
        l = Math.hypot(dx, dz),
        t = [-dz / l, dx / l],
        y = q.f.p[1] + 0.95,
        P = (u, v) => [q.x + t[0] * u, y + v, q.z + t[1] * u]
      g.quad(P(-0.36, 0), P(0.36, 0), P(0.36, 0.72), P(-0.36, 0.72), uvOf(right ? 'chevR' : 'chevL'), [SIGN, S, 46, 0.25], [1, 1, 1], 0, [
        dx / l,
        0,
        dz / l,
      ])
      block(g, S, q.x - (dx / l) * 0.05, q.z - (dz / l) * 0.05, 0, 0.07, 0.07, y - 1.4, y + 0.7, HOUSE, { col: [0.3, 0.3, 0.29], w: 3 })
    }
    {
      const q = beside(hakone, s + 3, side, 0.9),
        g = geo(hakone, s),
        y = q.f.p[1]
      block(g, S, q.x, q.z, 0, 0.09, 0.09, y - 1, y + 2.9, HOUSE, { col: [0.55, 0.17, 0.02], w: 3 })
      // round, orange at the rim, and in it a bit of sky
      const to = net.place(hakone, s - 16),
        d = [to.p[0] - q.x, 0, to.p[2] - q.z],
        l = Math.hypot(d[0], d[2]),
        n = [d[0] / l, -0.12, d[2] / l],
        t = [-n[2], 0, n[0]],
        disc = (r, out, mat, col, z) => {
          const c = [q.x + n[0] * out, y + 2.55, q.z + n[2] * out]
          for (let k = 0; k < 8; k++) {
            const p = [k, k + 1].map((m) => {
              const a = (m / 8) * Math.PI * 2
              return [0, 1, 2].map((e) => c[e] + (t[e] * Math.cos(a) + (e === 1 ? Math.sin(a) : 0)) * r)
            })
            g.quad(c, p[0], p[1], c, [0, 0, 1, 1], [mat, S, z, 3], col, 0, n)
          }
        }
      disc(0.46, 0.08, HOUSE, [0.55, 0.17, 0.02], 0)
      disc(0.4, 0.11, GLOW, [0.75, 0.82, 0.95], 0.25)
    }
    // a lamp for each, and some of them still work
    if (i % 4 !== 2) {
      const q = beside(hakone, s - 8, side, 1.1)
      box(hakone, s - 8, q.d - 0.07, q.d + 0.07, -1.5, 6.4, 0.14, STEEL)
      box(hakone, s - 8, Math.min(q.d, q.d - side * 1.6), Math.max(q.d, q.d - side * 1.6), 6.32, 6.4, 0.08, STEEL)
      lamp(hakone, s - 8, q.d - side * 1.5, 6.25, 900, 0.3, false, SOD, 9000)
    }
    // and well before it a yellow sign
    const w = beside(hakone, s - 74, -1, 0.6)
    box(hakone, s - 74, w.d - 0.05, w.d + 0.05, -1, 2.3, 0.1, STEEL)
    board(hakone, s - 74.1, w.d - 0.5, w.d + 0.5, 1.5, 2.5, SIGN, uvOf(right ? 'hairR' : 'hairL'), { z: 50, w: 0.4 })
  })

  // ---------------------------------------------------------------- the pass: a place to stand, a tea house, and a sign that says how high one is
  {
    let top = 5400
    for (let s = 5300; s < 6100; s += 10) if (net.place(hakone, s).p[1] > net.place(hakone, top).p[1]) top = s
    // where the ground beside the road is flat enough
    let best = null
    for (let s = top - 330; s < top + 260; s += 10)
      for (const side of [-1, 1]) {
        const a = [3, 7, 12].map((o) => Math.abs(beside(hakone, s, side, o).y - net.place(hakone, s).p[1])),
          q = Math.max(...a) + 12 * Math.abs(net.place(hakone, s).k)
        if (!best || q < best.q) best = { q, s, side }
      }
    const { s, side } = best,
      g = geo(hakone, s),
      S = hakone.from + s,
      h = beside(hakone, s, side, 8.5),
      yaw = Math.atan2(h.f.t[2], h.f.t[0])
    house(g, S, h.x, h.z, yaw, 14, 7, 1, { col: [0.27, 0.18, 0.115], roof: [0.12, 0.1, 0.062], y: h.f.p[1] - 0.35 })
    // paper lanterns under its roof
    for (const a of [-4.5, 0, 4.5]) {
      const c = [h.x + Math.cos(yaw) * a - h.f.r[0] * side * 4.3, h.z + Math.sin(yaw) * a - h.f.r[2] * side * 4.3]
      block(g, S, ...c, yaw, 0.34, 0.34, h.f.p[1] + 1.9, h.f.p[1] + 2.45, GLOW, { z: 85, col: [1, 0.33, 0.12] })
    }
    lamp(hakone, s, side * (wide(hakone, s, side) + 3.6), 2.2, 46, 2.6, true, [1, 0.6, 0.28], 0)
    machines(hakone, s + 11, side, ['cola', 'tea', 'soup'])
    const w = beside(hakone, s - 14, side, 1.2)
    for (const a of [-1.15, 1.15])
      box(hakone, s - 14, w.d + a - 0.07, w.d + a + 0.07, -0.6, 2.5, 0.14, HOUSE, { col: [0.12, 0.075, 0.045], w: 3 })
    board(hakone, s - 14.1, w.d - 1.3, w.d + 1.3, 1.15, 2.45, SIGN, uvOf('pass'), { z: 40, w: 0.6 })
    hakone.pass = s
  }

  // ---------------------------------------------------------------- by the sea
  // Blocks of concrete with four legs, thrown on a heap: that is what holds the waves off, along half of the coast of Japan.
  const four = (g, S, x, y, z, big) => {
    const a = rnd() * 6.28,
      b = rr(0.7, 1.9),
      R = [
        [Math.cos(a), Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b)],
        [-Math.sin(a), Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b)],
        [0, -Math.sin(b), Math.cos(b)],
      ],
      turn = (v) => [0, 1, 2].map((i) => R[0][i] * v[0] + R[1][i] * v[1] + R[2][i] * v[2])
    for (const leg of [
      [0, 0, 1],
      [0.943, 0, -0.333],
      [-0.471, 0.816, -0.333],
      [-0.471, -0.816, -0.333],
    ]) {
      const t = turn(leg),
        u0 = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0],
        u = [t[1] * u0[2] - t[2] * u0[1], t[2] * u0[0] - t[0] * u0[2], t[0] * u0[1] - t[1] * u0[0]],
        l = Math.hypot(...u),
        U = u.map((v) => v / l),
        V = [t[1] * U[2] - t[2] * U[1], t[2] * U[0] - t[0] * U[2], t[0] * U[1] - t[1] * U[0]],
        P = (k, r, d) => {
          const c = Math.cos((k / 5) * 6.2832) * r,
            s = Math.sin((k / 5) * 6.2832) * r
          return [0, 1, 2].map((i) => [x, y, z][i] + (t[i] * d + U[i] * c + V[i] * s) * big)
        }
      for (let k = 0; k < 5; k++) {
        const n = [0, 1, 2].map((i) => U[i] * Math.cos(((k + 0.5) / 5) * 6.2832) + V[i] * Math.sin(((k + 0.5) / 5) * 6.2832))
        g.quad(
          P(k, 0.42, 0),
          P(k + 1, 0.42, 0),
          P(k + 1, 0.27, 1.05),
          P(k, 0.27, 1.05),
          [k, 1, k + 1, 2],
          [STONE, S, 0, 0],
          [1, 1, 1],
          0,
          n,
        )
      }
      g.quad(P(0, 0.27, 1.05), P(1, 0.27, 1.05), P(2.5, 0.27, 1.05), P(4, 0.27, 1.05), [0, 1, 1, 2], [STONE, S, 0, 0], [1, 1, 1], 0, t)
    }
  }
  for (let s = 120; s < shonan.gate - 700; s += 2.4) {
    if (shonan.tunnel(s) || bumps(s, 9, 420, 61) < 0.5) continue
    const x = net.place(shonan, s).p[0]
    for (let k = 0; k < 2; k++) {
      const X = x + rr(-1.4, 1.4),
        Z = shore(X) + rr(-12, -2.5)
      four(geo(shonan, s), shonan.from + s, X, Math.max(SEA - 0.2, land.high(X, Z)) + rr(0.2, 1.3), Z, rr(1.05, 1.45))
    }
  }
  // the edge of the water: three strips, one behind the other, on which the foam runs
  for (let x0 = -8400; x0 < -1700; x0 += 180) {
    const g = new Geo()
    meshes.push(g)
    let was = null
    for (let x = x0; x <= x0 + 180; x += 15) {
      const z = shore(x) - 5.5,
        row = [-3, 9, 34].map((o) =>
          g.vert([x, SEA + 0.05 + (o < 0 ? 0.3 : 0), z - o], [0, 1, 0], [x, o], [SURF, shonan.from + 200, 0, 0], [1, 1, 1], 0),
        )
      if (was) for (let j = 0; j < 2; j++) g.i.push(was[j], row[j], row[j + 1], was[j], row[j + 1], was[j + 1])
      was = row
    }
  }
  // the lighthouse on the headland
  {
    const x = -4385,
      z = shore(-4385) + 26,
      y = land.high(x, z) - 0.6,
      g = new Geo(),
      S = shonan.from + 1500,
      n = 14
    meshes.push(g)
    const ring = (r, h) =>
        Array.from({ length: n + 1 }, (_, i) => [x + Math.cos((i / n) * 6.2832) * r, y + h, z + Math.sin((i / n) * 6.2832) * r]),
      band = (r0, h0, r1, h1, mat, col, zz, w) => {
        const a = ring(r0, h0),
          b = ring(r1, h1)
        for (let i = 0; i < n; i++) {
          const q = ((i + 0.5) / n) * 6.2832
          g.quad(a[i], a[i + 1], b[i + 1], b[i], [i, h1 - h0, i + 1, 0], [mat, S, zz, w], col, 0, [Math.cos(q), 0.05, Math.sin(q)])
        }
      }
    band(2.9, 0, 2.1, 14, HOUSE, WHITE, 0.4, 3)
    band(2.1, 14, 2.9, 14.6, HOUSE, WHITE, 0.4, 3)
    band(2.9, 14.6, 2.9, 15.5, HOUSE, WHITE, 0.4, 3)
    band(1.5, 14.8, 1.5, 17, BLINK, [1, 0.96, 0.82], 26000, 0.2)
    band(1.9, 17, 0.2, 18.4, HOUSE, RED, 0.4, 3)
    keep.push([x, z, 8])
  }
  // boats pulled up on the sand, below the village
  for (let k = 0; k < 9; k++) {
    const s = 3080 + k * 74 + rr(-15, 15),
      x = net.place(shonan, s).p[0],
      z = shore(x) + rr(2, 9),
      y = land.high(x, z),
      yaw = Math.PI / 2 + rr(-0.35, 0.35)
    if (y < SEA) continue
    block(geo(shonan, s), shonan.from + s, x, z, yaw, 6.2, 1.9, y - 0.1, y + 0.85, HOUSE, {
      col: pick([
        [0.5, 0.5, 0.47],
        [0.12, 0.2, 0.32],
        [0.45, 0.46, 0.42],
      ]),
      w: 3,
      top: [0.3, 0.27, 0.2],
    })
    block(geo(shonan, s), shonan.from + s, x, z - 1.6, yaw, 1.5, 1.4, y + 0.85, y + 2.0, HOUSE, { col: WHITE, w: 3 })
  }
  // signs: where one is going, and where one has got to
  for (const [r, s, n, w, h] of [
    [hakone, hakone.gate + 95, 'west', 2.6, 1.95],
    [shonan, 40, 'coast', 2.6, 1.3],
    [shonan, shonan.tunnels[0][0] - 46, 'cape', 1.9, 0.95],
    [shonan, shonan.gate - 260, 'east', 2.6, 1.95],
  ]) {
    const q = beside(r, s, -1, 0.7)
    box(r, s, q.d - 0.06, q.d + 0.06, -4, 2.2 + h, 0.12, STEEL)
    board(r, s - 0.1, q.d - w * 0.62, q.d + w * 0.38, 2.2, 2.2 + h, SIGN, uvOf(n), { z: 55, w: 0.9 })
  }
  // where the city begins again the lamps do as well
  for (const [r, a, b] of [
    [hakone, 716, hakone.gate - 12],
    [shonan, shonan.gate + 14, shonan.ground[1]],
  ])
    for (let s = a; s < b; s += 36) {
      const q = beside(r, s, -1, 0.5)
      box(r, s, q.d - 0.07, q.d + 0.07, -0.5, 8.75, 0.14, STEEL)
      box(r, s, q.d, q.d + 1.9, 8.7, 8.78, 0.08, STEEL)
      lamp(r, s, q.d + 1.7, 8.7, 2100, 0.36, false, SOD, 14000)
    }
  // Where the city ends it doesn't end all at once, or its towers would stand in the rice: rows of houses, a shed, now and then a block of flats.
  // (The plain there lies hardly higher than the sea.)
  const low = SEA + 0.7
  for (const [r, from, to] of [
    [hakone, 705, 1210],
    [shonan, 3930, shonan.ground[1]],
  ])
    for (const [a, b, chance] of [
      [4, 8, 0.7],
      [21, 32, 0.8],
      [45, 60, 0.85],
      [76, 96, 0.85],
      [114, 138, 0.8],
    ]) {
      homes(r, from, to, [-1, 1], [a, b], chance, { low })
      if (a < 20) continue
      for (let s = from + rr(5, 50); s < to; s += rr(45, 85))
        for (const side of [-1, 1]) {
          const w = rr(16, 30),
            l = rr(9, 11),
            q = beside(r, s, side, b + 9),
            yaw = Math.atan2(q.f.t[2], q.f.t[0])
          if (rnd() < 0.4 || q.y < low || !west.standing(q.x, q.z, w / 2 + 2)) continue
          block(geo(r, s), r.from + s, q.x, q.z, yaw, w, l, q.y - 0.5, q.y + 2.8 * Math.round(rr(3, 6)), HOUSE, {
            col: pick([
              [0.46, 0.44, 0.4],
              [0.4, 0.36, 0.3],
              [0.36, 0.37, 0.38],
            ]),
            z: rnd(),
            w: 0,
          })
          keep.push([q.x, q.z, w / 2 + 2])
        }
    }
  void MERC
}
