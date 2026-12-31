import { Land } from './land.js'
import { bumps, shore, SEA, hills, TAME } from './hills.js'
import { roadside } from './roadside.js'

// Out of town, as one sees it: a toll gate, a plain with rice on it, a village, a pass in the mountains, and a coast. The land itself is in
// hills.js and land.js. Close to a road it is made of strips that follow the road, so that its edge fits to the centimetre; further away it is a
// net of squares, which get larger the further away they are.
//
// Things that grow are flat pictures of themselves (shade.js draws them), and there are many rows of them, one behind the other.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  sm = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  }
// materials, see shade.js
const EARTH = 80,
  TREE = 81,
  ROAD = 82,
  FRAME = 85,
  RAIL = 86,
  CEDAR = 66,
  CONCRETE = 2
const OUT = [0, 0.8, 2.2, 4.4, 7.4, 11, 14.6] // how far from the edge of the road the rows of a strip are

export function country({ net, geo, Geo, dice, strip, box, board, lamp, pos, MERC, TUBE, SOD }) {
  const land = new Land(net),
    [hakone, shonan] = land.roads,
    meshes = [],
    far = [], // and what one sees from further away than that: a heap, and from how far to how far it is there
    panorama = [], // and all of it in a few large pieces, for whoever looks over here from the city
    { rnd, rr } = dice(1967),
    keep = [] // places where nothing may grow: x, z, how far round

  // ---------------------------------------------------------------- what grows where
  // from 0, nothing, to 1, so thick that one doesn't see through
  const last = [NaN, NaN, 0], // (whoever asks about a place asks several times)
    tame = (x, z) => {
      if (last[0] !== x || last[1] !== z) {
        last[2] = hills(x, z, TAME)
        last[0] = x
        last[1] = z
      }
      return last[2]
    },
    woods = (x, z) => {
      const y = tame(x, z)
      return (
        Math.max(sm(16, 34, y), y > 1 && x < -2500 ? sm(0.6, 0.7, bumps(x, z, 210, 7)) : 0) * (z < shore(x) + 60 ? sm(8, 20, y) * 0.8 : 1)
      )
    },
    paddies = (x, z) => sm(-1990, -2060, x) * (1 - sm(9, 13, tame(x, z))) * (z > shore(x) + 190 ? 1 : 0) * (1 - woods(x, z)),
    // the colour of the leaves here: green, yellow, or red, in patches, as in October
    leaves = (x, z, r = rnd()) => {
      const k = bumps(x, z, 130, 11) * 0.6 + r * 0.5
      return k > 0.86
        ? [0.3, 0.052, 0.018]
        : k > 0.74
          ? [0.33, 0.125, 0.02]
          : k > 0.64
            ? [0.25, 0.17, 0.025]
            : [0.055 + 0.05 * r, 0.078 + 0.03 * r, 0.022]
    }

  // ---------------------------------------------------------------- roads, and the ground right beside them
  const shape = (r, s, x, z, y) => [EARTH, r.from + s, woods(x, z), paddies(x, z) * (y < 14 ? 1 : 0)]
  // one side of a road, from its edge outwards
  const skirt = (r, a, b, side) => {
    const g = geo(r, (a + b) / 2),
      rows = [],
      k0 = Math.abs(net.place(r, (a + b) / 2).k),
      n = Math.max(2, Math.ceil((b - a) / (k0 > 0.012 ? 2.6 : 5)))
    for (let i = 0; i <= n; i++) {
      const s = a + ((b - a) * i) / n,
        f = net.place(r, s),
        e = land.side(r, s, side),
        room = f.k * side > 0.004 ? 0.97 / Math.abs(f.k) - e.wide : 99, // in a hairpin the strips end where they would meet
        at = (d) => [f.p[0] + f.r[0] * d * side, f.p[2] + f.r[2] * d * side],
        edge = f.p[1] + f.r[1] * e.wide * side - 0.06,
        list = OUT.map((o, j) => {
          const d = e.wide + 0.06 + Math.min(o, Math.max(0.1, room)),
            [x, z] = at(d),
            y = land.high(x, z)
          return [x, j === OUT.length - 1 ? y - 0.35 : y, z]
        })
      rows.push({ s, f, e, edge, list, foot: at(e.wide) })
    }
    // which way each point looks
    const normal = (i, j) => {
      const p = rows[Math.max(0, i - 1)].list[j],
        q = rows[Math.min(n, i + 1)].list[j],
        u = rows[i].list[Math.max(0, j - 1)],
        v = rows[i].list[Math.min(OUT.length - 1, j + 1)],
        A = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
        B = [v[0] - u[0], v[1] - u[1], v[2] - u[2]],
        c = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]],
        l = Math.hypot(...c) || 1
      return c.map((w) => (w / l) * (c[1] < 0 ? -1 : 1))
    }
    let was = null
    rows.forEach(({ s, list }, i) => {
      const now = list.map((p, j) => g.vert(p, normal(i, j), [OUT[j], s], shape(r, s, p[0], p[2], p[1]), [1, 1, 1], 0))
      if (was) for (let j = 0; j + 1 < OUT.length; j++) g.i.push(was[j], was[j + 1], now[j + 1], was[j], now[j + 1], now[j])
      was = now
    })
    // the wall that holds the hill back, or the one towards the sea
    for (let i = 0; i < n; i++) {
      const p = rows[i],
        q = rows[i + 1],
        up = (p.list[0][1] - p.edge + q.list[0][1] - q.edge) / 2
      if (Math.abs(up) < 0.45) continue
      const mat = up > 0 && ((r === hakone && bumps(p.s, side * 40, 190, 21) > 0.55) || up > 3.6) ? FRAME : CONCRETE,
        P = (o, y) => [o.foot[0], y, o.foot[1]],
        dat = [mat, r.from + p.s, 0, 0]
      g.quad(
        P(p, p.edge),
        P(q, q.edge),
        P(q, q.list[0][1]),
        P(p, p.list[0][1]),
        [up > 0 ? 0 : 1, q.s, Math.abs(up) + (up > 0 ? 0 : 1), p.s],
        dat,
        [1, 1, 1],
        0,
        p.f.r.map((v) => (up > 0 ? -v : v) * side),
      )
      // its top is as thick as a hand is long
      const t = (o) => [o.list[0][0], Math.max(o.edge, o.list[0][1]) + 0.02, o.list[0][2]]
      if (up > 0)
        g.quad(
          [p.foot[0], t(p)[1], p.foot[1]],
          [q.foot[0], t(q)[1], q.foot[1]],
          t(q),
          t(p),
          [1, q.s, 1.2, p.s],
          [CONCRETE, r.from + p.s, 0, 0],
          [1, 1, 1],
          0,
          [0, 1, 0],
        )
    }
    return rows
  }
  // what stands on its edge: a rail of steel, or a low wall along the sea
  const guard = (r, a, b, side) => {
    const g = geo(r, (a + b) / 2),
      m = (a + b) / 2,
      e = land.side(r, m, side)
    if (!e.rail) return
    const x = (s) => side * (land.side(r, s, side).wide + 0.02)
    if (r === shonan && side < 0 && bumps(m, 0, 520, 31) > 0.42) {
      // the wall the sea breaks over in September
      strip(
        r,
        a,
        b,
        (s) => x(s) + 0.02,
        0,
        (s) => x(s) - 0.02,
        0.62,
        CONCRETE,
        { g, u0: 0.4, u1: 1 },
      )
      strip(
        r,
        a,
        b,
        (s) => x(s) - 0.02,
        0.62,
        (s) => x(s) - 0.34,
        0.62,
        CONCRETE,
        { g, u0: 1, u1: 1.3 },
      )
      strip(
        r,
        a,
        b,
        (s) => x(s) - 0.34,
        0.62,
        (s) => x(s) - 0.36,
        -0.6,
        CONCRETE,
        { g, u0: 1, u1: 2.2 },
      )
      return
    }
    const out = side * 0.055
    for (const [y0, y1, d0, d1, u0, u1] of [
      [0.42, 0.5, 0, 1, 0, 0.25],
      [0.5, 0.57, 1, 0.25, 0.25, 0.5],
      [0.57, 0.64, 0.25, 1, 0.5, 0.75],
      [0.64, 0.73, 1, 0, 0.75, 1],
    ])
      strip(
        r,
        a,
        b,
        (s) => x(s) - out * d0,
        y0,
        (s) => x(s) - out * d1,
        y1,
        RAIL,
        { g, u0, u1, step: 4 },
      )
    for (let s = Math.ceil(a / 4) * 4; s < b; s += 4) {
      const X = x(s) + out * 1.4
      board(r, s, X - 0.055, X + 0.055, -0.3, 0.76, RAIL, [0.1, 0, 0.1, 1], { g })
      if (s % 20 === 0)
        board(r, s - 0.06, X - 0.05, X + 0.05, 0.79, 0.93, 11, [0, 0, 1, 1], { g, z: 40, col: side < 0 ? [1, 1, 0.94] : [1, 0.55, 0.12] })
    }
  }
  for (const r of land.roads) {
    const n = Math.round(r.L / 24)
    for (let i = 0; i < n; i++) {
      let a = (i * r.L) / n,
        b = a + r.L / n
      if (b <= r.ground[0] || a >= r.ground[1]) continue
      a = Math.max(a, r.ground[0], 0)
      b = Math.min(b, r.ground[1], r.L)
      const m = (a + b) / 2,
        g = geo(r, m),
        k = Math.abs(net.place(r, m).k)
      if (r.tunnel(m)) continue
      const two = r.two_way(m) ? 0 : 1,
        // before a hairpin the road is red, and rough
        red = (s) => Math.max(...[-34, -20, -8, 4, 16].map((q) => sm(0.03, 0.045, Math.abs(net.place(r, clamp(s - q, 0, r.L)).k))))
      const [wl, wr] = [land.side(r, m, -1).wide, land.side(r, m, 1).wide]
      strip(r, a, b, -4.2, 0, 4.2, 0, ROAD, { g, flat: true, step: k > 0.012 ? 2.4 : 6, z: two, col: (s) => [net.left(r, s), red(s), 0] })
      if (r.bay && b > r.bay[0] - 14 && a < r.bay[1] + 14)
        strip(r, a, b, (s) => -land.side(r, s, -1).wide - 0.1, -0.02, -4.2, 0, ROAD, { g, flat: true, step: 3, z: 2, col: [0, 0, 0] }) // (paved)
      else if (wl > 4.45) strip(r, a, b, (s) => -land.side(r, s, -1).wide - 0.1, -0.1, -4.2, 0, EARTH, { g, flat: true, step: 6 })
      if (wr > 4.45) strip(r, a, b, 4.2, 0, (s) => land.side(r, s, 1).wide + 0.1, -0.1, EARTH, { g, flat: true, step: 6 })
      for (const side of [-1, 1]) {
        skirt(r, a, b, side)
        guard(r, a, b, side)
      }
    }
  }

  // ---------------------------------------------------------------- the land further away
  const X = [-8640, -1440],
    Z = [-1200, 3360],
    TILE = 120,
    CHUNK = 480,
    VISTA = 1920, // (and so large are the pieces of the panorama)
    known = new Map(),
    away = (x0, z0) => {
      const k = x0 + ',' + z0
      if (!known.has(k)) known.set(k, land.away(x0 + TILE / 2, z0 + TILE / 2))
      return known.get(k)
    },
    // in how many squares a side of that piece of land is divided
    grain = (x0, z0) => {
      const a = away(x0, z0)
      return a < 125 ? 20 : a < 330 ? 10 : a < 1000 ? 5 : 2
    },
    vista = new Map(),
    // which piece of the panorama a place is on
    view = (x, z) => {
      const k = Math.floor((x - X[0]) / VISTA) + ',' + Math.floor((z - Z[0]) / VISTA)
      if (!vista.has(k)) {
        vista.set(k, new Geo())
        panorama.push(vista.get(k))
      }
      return vista.get(k)
    }
  // How the land lies there: how high it is at each corner, how far the nearest road is, and what grows. The largest squares are wanted three times: up close,
  // for whoever is a long way off, and for the panorama.
  const lies = new Map(),
    NONE = [],
    lie = (x0, z0, n) => {
      const key = n === 2 ? x0 + ',' + z0 : null
      if (lies.has(key)) return lies.get(key)
      const close = n === 20, // (so close that a road may go through it)
        q = TILE / n,
        H = [],
        free = [],
        near = [],
        grows = []
      for (let j = -1; j <= n + 1; j++)
        for (let i = -1; i <= n + 1; i++) {
          const x = x0 + i * q,
            z = z0 + j * q,
            legs = close ? land.legs(x, z, 24) : NONE
          let d = 99
          for (const l of legs) if (!l.r.tunnel(l.s)) d = Math.min(d, l.dist)
          let y = land.high(x, z, legs, legs.length ? 0 : land.away(x, z))
          if (d < 24) y -= 0.5 * (1 - sm(14.5, 20, d))
          H.push(y)
          free.push(d)
          near.push(legs[0])
          if (i >= 0 && j >= 0 && i <= n && j <= n) grows.push(woods(x, z), paddies(x, z))
        }
      // it is lit by the lamps of whatever piece of road is closest
      let best = 1e12,
        S = 0
      for (const r of land.roads)
        for (let k = 0; k < r.n; k += 10) {
          const e = (r.px[k] - x0 - 60) ** 2 + (r.pz[k] - z0 - 60) ** 2
          if (e < best) {
            best = e
            S = r.from + k * 2
          }
        }
      const all = { H, free, near, S, grows }
      if (key) lies.set(key, all)
      return all
    }
  // coarse: the same once more in large squares, for whoever is a long way off. g: where to put it, if it is for the panorama. In between there are two
  // versions with the same corners, but not all of them (less): their squares are 12 metres wide at least, or 24, where there is no road close by.
  const ground = (cx, cz, coarse, g = null) => {
    const all = !!g
    g ||= new Geo()
    if (!all && !coarse) g.less = [[], []]
    for (let x0 = cx; x0 < Math.min(X[1], cx + CHUNK); x0 += TILE)
      for (let z0 = cz; z0 < cz + CHUNK; z0 += TILE) {
        const n = coarse ? 2 : grain(x0, z0),
          q = TILE / n
        // under the sea nobody looks
        if (z0 + TILE < shore(x0 + 60) - 130 && !(Math.abs(x0 + 3500) < 420 && z0 > -1700)) continue
        const { H, free, near, S, grows } = lie(x0, z0, n),
          w = n + 3,
          I = (i, j) => (j + 1) * w + i + 1,
          id = []
        for (let j = 0; j <= n; j++)
          for (let i = 0; i <= n; i++) {
            const x = x0 + i * q,
              z = z0 + j * q,
              nx = H[I(i - 1, j)] - H[I(i + 1, j)],
              nz = H[I(i, j - 1)] - H[I(i, j + 1)],
              l = Math.hypot(nx, 2 * q, nz),
              y = H[I(i, j)],
              leg = near[I(i, j)]
            id.push(
              g.vert(
                [x, y, z],
                [nx / l, (2 * q) / l, nz / l],
                [x, z],
                [EARTH, leg ? leg.r.from + leg.s : S, grows[(j * (n + 1) + i) * 2], grows[(j * (n + 1) + i) * 2 + 1]],
                [1, 1, 1],
                0,
              ),
            )
          }
        // one square, k small ones wide, or the four it is made of if a road comes that close
        const square = (list, i, j, k) => {
          let d = 99
          for (let b = j; b <= j + k; b++) for (let a = i; a <= i + k; a++) d = Math.min(d, free[I(a, b)])
          if (d < 13.4 || (k > 1 && d < 24)) {
            if (k > 1)
              for (const [a, b] of [
                [0, 0],
                [1, 0],
                [0, 1],
                [1, 1],
              ])
                square(list, i + (a * k) / 2, j + (b * k) / 2, k / 2)
            return
          }
          const v = [j * (n + 1) + i, j * (n + 1) + i + k, (j + k) * (n + 1) + i + k, (j + k) * (n + 1) + i].map((q) => id[q])
          list.push(v[0], v[3], v[2], v[0], v[2], v[1])
        }
        const lists = g.less
          ? [
              [g.i, 1],
              [g.less[0], n === 20 ? 2 : 1],
              [g.less[1], n === 20 ? 4 : n === 10 ? 2 : 1],
            ]
          : [[g.i, 1]]
        for (const [list, k] of lists) for (let j = 0; j < n; j += k) for (let i = 0; i < n; i += k) square(list, i, j, k)
        // where squares of two sizes meet, a hem hangs down behind the edge. (The pieces next to this one may be there in the other size.)
        for (const [list, step] of all ? [] : lists) {
          if (n / step === 20) continue
          const fine = g.i
          g.i = list
          for (const [a, b, i, j] of [
            [0, 1, 0, -1],
            [1, 2, 1, 0],
            [2, 3, 0, 1],
            [3, 0, -1, 0],
          ]) {
            const x = x0 + i * TILE,
              z = z0 + j * TILE
            if (x >= cx && x < cx + CHUNK && z >= cz && z < cz + CHUNK && (coarse || grain(x, z) === n)) continue
            for (let k = 0; k < n; k += step) {
              const P = (c, t) => ({ 0: [t, 0], 1: [n, t], 2: [n - t, n], 3: [0, n - t] })[c],
                p = P(a, k),
                o = P(a, k + step),
                V = ([i, j], down) => [x0 + i * q, H[I(i, j)] - down, z0 + j * q]
              g.quad(
                V(p, 0),
                V(o, 0),
                V(o, q * step * 0.22),
                V(p, q * step * 0.22),
                [0, 0, 1, 1],
                [EARTH, S, 0.5, 0],
                [1, 1, 1],
                0,
                [0, 1, 0],
              )
            }
          }
          g.i = fine
        }
      }
    return g
  }
  for (let cx = X[0]; cx < X[1]; cx += CHUNK)
    for (let cz = Z[0]; cz < Z[1]; cz += CHUNK) {
      const near = land.away(cx + CHUNK / 2, cz + CHUNK / 2) < 1300
      const g = ground(cx, cz, false)
      far.push([g, 0, 450], [g, 450, 1000, g.less[0]], [g, 1000, near ? 1500 : 1e9, g.less[1]])
      if (near) far.push([ground(cx, cz, true), 1500, 1e9])
      ground(cx, cz, true, view(cx, cz))
    }

  // (those places by where they are, on squares of 32 metres, for whatever is less than WIDE metres across from its middle)
  const squares = new Map(),
    WIDE = 14
  let sorted = 0
  const kept = (x, z, r) => {
    if (r > WIDE) return keep
    for (; sorted < keep.length; sorted++) {
      const [a, b, c] = keep[sorted],
        r = c + WIDE
      for (let i = Math.floor((a - r) / 32); i <= Math.floor((a + r) / 32); i++)
        for (let j = Math.floor((b - r) / 32); j <= Math.floor((b + r) / 32); j++) {
          const k = i * 4096 + j
          if (!squares.has(k)) squares.set(k, [])
          squares.get(k).push(keep[sorted])
        }
    }
    return squares.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)) || []
  }
  const standing = (x, z, r) => {
    const l = land.legs(x, z, r + 9)
    return (
      l.every((q) => q.dist > land.side(q.r, q.s, q.side).wide + r) && kept(x, z, r).every(([a, b, c]) => Math.hypot(a - x, b - z) > c + r)
    )
  }
  // a tree by itself: two pictures of it that cross. kind: 0 round, 1 a pine, 2 a bush
  const tree = (g, S, x, z, tall, wide, kind, col) => {
    const y = land.high(x, z) - 0.15,
      t = rnd() * Math.PI,
      seed = rnd()
    for (const a of [t, t + Math.PI / 2]) {
      const c = (Math.cos(a) * wide) / 2,
        s = (Math.sin(a) * wide) / 2
      g.quad(
        [x - c, y, z - s],
        [x + c, y, z + s],
        [x + c, y + tall, z + s],
        [x - c, y + tall, z - s],
        [-1, 1, 1, 0],
        [TREE, S, seed, kind],
        col,
        0,
        [-Math.sin(a), 0, Math.cos(a)],
      )
    }
  }
  // ---------------------------------------------------------------- what grows there
  roadside({
    net,
    geo,
    Geo,
    dice,
    strip,
    box,
    board,
    lamp,
    pos,
    MERC,
    TUBE,
    SOD,
    west: { land, hakone, shonan, meshes, keep, tree, standing },
  })
  for (const r of land.roads)
    for (const side of [-1, 1]) {
      // rows of cedars that follow the road, at every distance; close to it only here and there, or one would see nothing else
      for (const [row, off] of [5.4, 9.5, 14.5, 21, 30, 43, 62].entries())
        for (let s = Math.max(4, r.ground[0]); s < r.L - 14; s += 12) {
          const e = Math.min(s + 12, r.L),
            P = (side > 0 ? [e, s] : [s, e]).map((q) => {
              const f = net.place(r, q),
                d = land.side(r, q, side).wide + off
              return [f.p[0] + f.r[0] * d * side, f.p[2] + f.r[2] * d * side, f]
            }),
            m = [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2],
            f = P[0][2]
          if (woods(...m) < 0.45 + 0.3 * rnd()) continue
          if (!standing(...m, 3) || !standing(P[0][0], P[0][1], 2.4) || !standing(P[1][0], P[1][1], 2.4)) continue
          if (Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]) < 5) continue
          const y = [land.high(P[0][0], P[0][1]), land.high(P[1][0], P[1][1])]
          // on the way down one wants to see where one is going: there the first rows have gaps, and long ones
          const below = f.p[1] - y[0],
            sight = bumps(r.from + s, side * 70, 150, 41)
          if (below > 2 && row < 4 && sight > 0.38 && below < 16) continue
          if (row < 1 && bumps(s, side * 30, 70, 43) > 0.45) continue
          const tall = rr(12, 19) * (row < 1 ? 0.7 : 1),
            len = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]),
            u = rnd() * 40,
            seed = rnd(),
            // On the outside of a bend a row gets long, and between its two ends there may be the next bend: it would stand across the road.
            steps = Math.ceil(len / 2.5),
            between = Array.from({ length: steps - 1 }, (_, i) => [0, 1].map((k) => P[0][k] + ((P[1][k] - P[0][k]) * (i + 1)) / steps))
          if (len > 14 && between.some(([x, z]) => !standing(x, z, 2.4))) continue
          geo(r, s).quad(
            [P[0][0], y[0] - 0.4, P[0][1]],
            [P[1][0], y[1] - 0.4, P[1][1]],
            [P[1][0], y[1] + tall, P[1][1]],
            [P[0][0], y[0] + tall, P[0][1]],
            [u, tall, u + len, 0],
            [CEDAR, r.from + s, seed, tall],
            [1, 1, 1],
            0,
            [-f.r[0] * side, 0.2, -f.r[2] * side],
          )
        }
      // and between them trees that lose their leaves, bushes, and grass as high as a man that has gone white by now
      for (let s = Math.max(4, r.ground[0]); s < r.L - 6; s += 7.5) {
        const f = net.place(r, s),
          e = land.side(r, s, side),
          on = (d) => [f.p[0] + f.r[0] * d * side, f.p[2] + f.r[2] * d * side],
          g = geo(r, s),
          S = r.from + s
        if (r.tunnel(s)) continue
        if (rnd() < 0.42) {
          const d = e.wide + rr(3.4, 12),
            [x, z] = on(d),
            w = woods(x, z)
          if (w > 0.4 && standing(x, z, 2.6)) tree(g, S, x, z, rr(6, 11), rr(5, 8.5), 0, leaves(x, z))
          else if (w < 0.3 && z < shore(x) + 110 && z > shore(x) + 12 && standing(x, z, 3) && rnd() < 0.75)
            tree(g, S, x, z, rr(6, 10.5), rr(6, 10), 1, [0.034, 0.052, 0.021])
          else if (w < 0.25 && rnd() < 0.16 && x > -3300 && standing(x, z, 4)) tree(g, S, x, z, rr(5, 9), rr(5, 8), 0, leaves(x, z))
        }
        if (rnd() < 0.5) {
          const [x, z] = on(e.wide + rr(0.7, 3.2))
          if (standing(x, z, 0.5) && e.wall < 0.5 && land.high(x, z) > SEA + 2.5)
            tree(g, S, x, z, rr(0.7, 1.7), rr(1.4, 2.6), 2, leaves(x, z, rnd() * 0.7))
        }
        const tuft = bumps(r.from + s, side * 50, 95, 47)
        if (tuft > 0.6 && e.wall < 0.5 && !(r === shonan && side < 0 && e.drop > 1)) {
          const P = [s, s + 7.6].map((q) => {
              const w = net.place(r, q),
                d = land.side(r, q, side).wide + 0.75
              return [w.p[0] + w.r[0] * d * side, w.p[2] + w.r[2] * d * side]
            }),
            y = P.map(([x, z]) => land.high(x, z) - 0.1),
            t = 1.5 + 0.7 * rnd()
          if (standing(...P[0], 0.2) && standing(...P[1], 0.2))
            g.quad(
              [P[0][0], y[0], P[0][1]],
              [P[1][0], y[1], P[1][1]],
              [P[1][0], y[1] + t, P[1][1]],
              [P[0][0], y[0] + t, P[0][1]],
              [s, 1, s + 7.6, 0],
              [TREE, S, rnd(), 3],
              [0.34, 0.295, 0.215],
              0,
              [-f.r[0] * side, 0.3, -f.r[2] * side],
            )
        }
      }
    }
  // woods that are too far from a road for that: rows of them stand on the ridges, against the sky
  for (let k = 0; k < 2600; k++) {
    const x = rr(-6500, -2700),
      z = rr(-560, 2600),
      a = land.away(x, z)
    if (a < 80 || a > 1500 || woods(x, z) < 0.6) continue
    const t = rnd() * Math.PI,
      len = rr(16, 30),
      c = (Math.cos(t) * len) / 2,
      s = (Math.sin(t) * len) / 2,
      y = [land.high(x - c, z - s), land.high(x + c, z + s)],
      tall = rr(13, 20)
    for (const g of [copse(x, z), view(x, z)])
      g.quad(
        [x - c, y[0] - 1, z - s],
        [x + c, y[1] - 1, z + s],
        [x + c, y[1] + tall, z + s],
        [x - c, y[0] + tall, z - s],
        [0, tall, len, 0],
        [CEDAR, 0, rnd(), tall],
        [1, 1, 1],
        0,
        [-Math.sin(t), 0.3, Math.cos(t)],
      )
  }
  // (kept in heaps of their own, by where they are)
  function copse(x, z) {
    const k = Math.floor(x / 1400) + ',' + Math.floor(z / 1400)
    copse.all ||= new Map()
    if (!copse.all.has(k)) {
      const g = new Geo()
      copse.all.set(k, g)
      far.push([g, 0, 1e9])
    }
    return copse.all.get(k)
  }

  return { meshes, far, panorama }
}
