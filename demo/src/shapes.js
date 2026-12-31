// What the vehicles are made with. Car space: x right, y up, z towards the back. Everything is measured in metres.

// the materials of shade.js that belong to vehicles
export const M = {
  PAINT: 30,
  GLASS: 31,
  LENS: 32,
  STOP: 33,
  HEAD: 34,
  PLATE: 35,
  BLACK: 36,
  CHROME: 37,
  MARK: 38,
  BOX: 39,
  LANTERN: 40,
  TYRE: 41, // these three turn round their own axle: z and w hold where it is
  RIM: 42,
  DISC: 43,
  CLOTH: 44,
  WELL: 45,
  PRINT: 46,
}

export const lerp = (a, b, t) => a + (b - a) * t
export const range = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n, i))
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => {
  const l = Math.hypot(...a) || 1
  return a.map((v) => v / l)
}

// a smooth line through points that never swings past them
export const curve = (P) => {
  const n = P.length,
    d = P.slice(1).map((p, i) => (p[1] - P[i][1]) / (p[0] - P[i][0])),
    m = P.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])))
  return (x) => {
    if (x <= P[0][0]) return P[0][1]
    if (x >= P[n - 1][0]) return P[n - 1][1]
    let i = 0
    while (x > P[i + 1][0]) i++
    const h = P[i + 1][0] - P[i][0],
      t = (x - P[i][0]) / h,
      u = 1 - t
    return P[i][1] * (1 + 2 * t) * u * u + m[i] * h * t * u * u + P[i + 1][1] * t * t * (3 - 2 * t) - m[i + 1] * h * t * t * u
  }
}

// A skin over rows of points, lit as one smooth surface. `mat` may be a function of the cell: different materials then meet
// without a seam in the shading, and null leaves a hole. o.wrap: each row ends where it began. o.only: which variant has it.
// o.normal: the exact normal of a point, where the mesh is too stretched to tell.
export const loft = (g, rings, mat, o = {}) => {
  const m = rings[0].length,
    n = rings.length,
    N = rings.map((r) => r.map(() => [0, 0, 0])),
    F = []
  for (let i = 0; i + 1 < n; i++)
    for (let j = 0; j + 1 < m; j++) {
      const a = rings[i][j],
        b = rings[i][j + 1],
        c = rings[i + 1][j + 1],
        d = rings[i + 1][j],
        k = cross([c[0] - a[0], c[1] - a[1], c[2] - a[2]], [d[0] - b[0], d[1] - b[1], d[2] - b[2]])
      for (const [p, q] of [
        [i, j],
        [i, j + 1],
        [i + 1, j + 1],
        [i + 1, j],
      ])
        for (let t = 0; t < 3; t++) N[p][q][t] += k[t]
      F.push([i, j])
    }
  if (o.wrap)
    for (let i = 0; i < n; i++) {
      const a = N[i][0],
        b = N[i][m - 1]
      for (let t = 0; t < 3; t++) a[t] = b[t] = a[t] + b[t]
    }
  const made = new Map(),
    vert = (i, j, k) => {
      const key = (i * m + j) * 64 + k
      if (!made.has(key))
        made.set(
          key,
          g.vert(
            rings[i][j],
            o.face || o.normal?.(i, j) || unit(N[i][j]),
            o.uv ? o.uv(i, j) : [j / (m - 1), i / (n - 1)],
            [k, o.only || 0, o.z || 0, o.w || 0],
            o.col || [1, 1, 1],
            1,
          ),
        )
      return made.get(key)
    }
  for (const [i, j] of F) {
    const k = typeof mat === 'function' ? mat(i, j) : mat
    if (k === null) continue
    const a = vert(i, j, k),
      b = vert(i, j + 1, k),
      c = vert(i + 1, j + 1, k),
      d = vert(i + 1, j, k)
    g.i.push(a, b, c, a, c, d)
  }
}

const flat = (g, a, b, c, d, mat, o) =>
  g.quad(a, b, c, d, o.uv || [0, 0, 1, 1], [mat, o.only || 0, o.z || 0, o.w || 0], o.col || [1, 1, 1], 1, o.face || null)
export const quad = (g, a, b, c, d, mat, o = {}) => flat(g, a, b, c, d, mat, o)
export const box = (g, x0, x1, y0, y1, z0, z1, mat, o = {}) => {
  if (x0 > x1) [x0, x1] = [x1, x0]
  flat(g, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], mat, o)
  flat(g, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], mat, o)
  flat(g, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], mat, o)
  flat(g, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], mat, o)
  flat(g, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], mat, o)
  flat(g, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], mat, o)
}
// a box with its edges rounded off: c is its middle, h half its size, r the rounding. o.lean moves the top backwards.
export const block = (g, c, h, r, mat, o = {}) => {
  const e = o.e || 3,
    lay = (hx, hy, rr, z) => {
      const P = []
      for (let q = 0; q < 4; q++)
        for (let k = 0; k <= e; k++) {
          const a = ((q + k / e) * Math.PI) / 2,
            sx = q === 0 || q === 3 ? 1 : -1,
            sy = q < 2 ? 1 : -1,
            x = sx * (hx - rr) + rr * Math.cos(a),
            y = sy * (hy - rr) + rr * Math.sin(a)
          P.push([c[0] + x, c[1] + y, c[2] + z + (o.lean || 0) * (y / h[1])])
        }
      P.push(P[0])
      return P
    },
    R = [lay(1e-4, 1e-4, 0, h[2]), lay((h[0] - r) * 0.98, (h[1] - r) * 0.98, r * 0.02, h[2])]
  for (const s of [1, -1])
    for (let k = 0; k <= e; k++) {
      const a = ((s > 0 ? k : e - k) / e) * (Math.PI / 2),
        i = r * (1 - Math.sin(a))
      R.push(lay(h[0] - i, h[1] - i, Math.max(1e-4, r - i), s * (h[2] - r + r * Math.cos(a))))
    }
  R.push(lay((h[0] - r) * 0.98, (h[1] - r) * 0.98, r * 0.02, -h[2]), lay(1e-4, 1e-4, 0, -h[2]))
  loft(g, R.reverse(), mat, { ...o, wrap: true })
}
export const ball = (g, c, r, mat, o = {}) => {
  const n = o.n || 8
  loft(
    g,
    range(n, (t) => {
      const a = (1 - t) * Math.PI
      return range(n * 2, (u) => {
        const b = -u * Math.PI * 2
        return [c[0] + r[0] * Math.sin(a) * Math.cos(b), c[1] + r[1] * Math.cos(a), c[2] + r[2] * Math.sin(a) * Math.sin(b)]
      })
    }),
    mat,
    { ...o, wrap: true },
  )
}
export const tube = (g, a, b, ra, rb, mat, o = {}) => {
  const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]),
    h = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
    u = unit(cross(d, h)),
    v = cross(d, u),
    ring = (c, r) =>
      range(o.n || 10, (t) => {
        const q = t * Math.PI * 2
        return add(add(c, u, Math.cos(q) * r), v, Math.sin(q) * r)
      })
  loft(g, [ring(a, ra), ring(b, rb)], mat, { ...o, wrap: true })
}
// a bead that follows a line
export const pipe = (g, pts, r, mat, o = {}) => {
  loft(
    g,
    pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)],
        t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]),
        u = unit(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
        v = cross(t, u)
      return range(6, (k) => {
        const q = k * Math.PI * 2
        return add(add(p, u, Math.cos(q) * r), v, Math.sin(q) * r)
      })
    }),
    mat,
    { ...o, wrap: true },
  )
}
// something turned on a lathe: prof is [radius, how far along the axis]. The axis runs through c along x, or along y or z.
export const turned = (g, prof, c, mat, o = {}) => {
  const s = o.s || 1,
    n = o.n || 32
  loft(
    g,
    prof.map(([r, a]) =>
      range(n, (t) => {
        const q = t * Math.PI * 2 * (o.along === 'z' ? 1 : -s),
          u = Math.cos(q) * r,
          v = Math.sin(q) * r
        return o.along === 'z'
          ? [c[0] + u, c[1] + v, c[2] + a]
          : o.along === 'y'
            ? [c[0] + u, c[1] + a, c[2] + v]
            : [c[0] + s * a, c[1] + v, c[2] + u]
      }),
    ),
    mat,
    { ...o, wrap: true },
  )
}

// What a straight line from outside meets first. This is how lines, lamps and handles are laid on a curved skin.
// side(±1) takes (z, y), back and nose take (x, y), top takes (x, z); all of them answer with a point and its normal.
export const touch = (g) => {
  const I = g.i.slice(),
    P = g.p.slice(),
    N = g.n.slice(),
    K = 48
  const look = (ax, sign, iu, iv) => {
    let u0 = 1e9,
      u1 = -1e9,
      v0 = 1e9,
      v1 = -1e9
    for (let i = 0; i < P.length; i += 3) {
      u0 = Math.min(u0, P[i + iu])
      u1 = Math.max(u1, P[i + iu])
      v0 = Math.min(v0, P[i + iv])
      v1 = Math.max(v1, P[i + iv])
    }
    const cell = (x, a, b) => Math.min(K - 1, Math.max(0, Math.floor(((x - a) / (b - a)) * K))),
      bins = Array.from({ length: K * K }, () => [])
    for (let t = 0; t < I.length; t += 3) {
      const q = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3],
        U = q.map((k) => P[k + iu]),
        V = q.map((k) => P[k + iv])
      for (let i = cell(Math.min(...U), u0, u1); i <= cell(Math.max(...U), u0, u1); i++)
        for (let j = cell(Math.min(...V), v0, v1); j <= cell(Math.max(...V), v0, v1); j++) bins[i * K + j].push(q)
    }
    return (u, v) => {
      let best = null,
        far = -1e9
      if (u >= u0 && u <= u1 && v >= v0 && v <= v1)
        for (const [a, b, c] of bins[cell(u, u0, u1) * K + cell(v, v0, v1)]) {
          const x0 = P[a + iu],
            y0 = P[a + iv],
            x1 = P[b + iu] - x0,
            y1 = P[b + iv] - y0,
            x2 = P[c + iu] - x0,
            y2 = P[c + iv] - y0,
            det = x1 * y2 - x2 * y1
          if (Math.abs(det) < 1e-12) continue
          const s = ((u - x0) * y2 - x2 * (v - y0)) / det,
            t = (x1 * (v - y0) - (u - x0) * y1) / det
          if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue
          const w = 1 - s - t,
            d = sign * (P[a + ax] * w + P[b + ax] * s + P[c + ax] * t)
          if (d > far) {
            far = d
            best = [a, b, c, w, s, t]
          }
        }
      if (!best) return null
      const [a, b, c, w, s, t] = best,
        mix = (A) => [0, 1, 2].map((k) => A[a + k] * w + A[b + k] * s + A[c + k] * t),
        n = unit(mix(N))
      return { p: mix(P), n: n[ax] * sign < 0 ? n.map((k) => -k) : n }
    }
  }
  // each view is only prepared once somebody looks from there
  const views = {},
    from =
      (name, ...how) =>
      (u, v) =>
        (views[name] ||= look(...how))(u, v)
  return {
    side: (s) => from('side' + s, 0, s, 2, 1),
    back: from('back', 2, 1, 0, 1),
    nose: from('nose', 2, -1, 0, 1),
    top: from('top', 1, 1, 0, 2),
  }
}

// a line drawn on a skin: the gap round a door, a rubber strip, a stripe of paint. It stops where the skin does.
export const line = (g, on, pts, o = {}) => {
  const w = (o.width || 0.005) / 2,
    lift = o.lift ?? 0.0016,
    step = o.step || 0.03,
    P = []
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]],
      n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = i ? 1 : 0; k <= n; k++) P.push(on(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)))
  }
  let run = []
  const lay = () => {
    if (run.length > 1) {
      const R = run.map((h, i) => {
        const a = run[Math.max(0, i - 1)].p,
          b = run[Math.min(run.length - 1, i + 1)].p,
          s = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], h.n)),
          q = o.high ? [-1, -0.7, 0.7, 1] : [-1, 1]
        return q.map((k) => add(add(h.p, s, k * w), h.n, Math.abs(k) === 1 && o.high ? 0 : lift + (o.high || 0)))
      })
      loft(g, R, o.mat ?? M.WELL, o)
    }
    run = []
  }
  for (const h of P) h ? run.push(h) : lay()
  lay()
}
// A piece laid on a skin: a lamp, a plate, a handle. u, v is its middle and hu, hv half its size, as seen by `on`.
// round: 0 has square corners, 1 is an ellipse. rim: how deep its edge goes down. flip mirrors what is printed on it.
export const patch = (g, on, u, v, hu, hv, o = {}) => {
  const nu = o.nu || 6,
    nv = o.nv || 4,
    k = o.round || 0,
    lift = o.lift ?? 0.003,
    [u0, v0, u1, v1] = o.uv || [0, 1, 1, 0],
    at = (a, b, up) => {
      const x = a * Math.sqrt(1 - (k * b * b) / 2),
        y = b * Math.sqrt(1 - (k * a * a) / 2),
        h = on(u + x * hu + (o.skew || 0) * y * hv, v + y * hv)
      if (!h) throw new Error(`no skin at ${u + x * hu}, ${v + y * hv}`)
      return add(h.p, h.n, up)
    },
    turn = Math.sign(o.turn || 1)
  const R = range(nv, (j) => range(nu, (i) => at((i * 2 - 1) * turn, j * 2 - 1, lift)))
  loft(g, R, o.mat ?? M.BLACK, {
    ...o,
    uv: (j, i) => {
      const s = (o.flip ? nu - i : i) / nu
      return [lerp(u0, u1, s), lerp(v1, v0, j / nv)]
    },
  })
  if (!o.rim) return
  const edge = (up) => [
    ...range(nu, (i) => at((i * 2 - 1) * turn, -1, up)),
    ...range(nv, (j) => at(turn, j * 2 - 1, up)).slice(1),
    ...range(nu, (i) => at((1 - i * 2) * turn, 1, up)).slice(1),
    ...range(nv, (j) => at(-turn, 1 - j * 2, up)).slice(1),
  ]
  loft(g, [edge(lift - o.rim), edge(lift)], o.rimMat ?? M.BLACK, { only: o.only, wrap: true })
}
// a bar that follows a line of { p, n }: sec is its outline as [how far out, how high]
export const sweep = (g, path, sec, mat, o = {}) =>
  loft(
    g,
    sec.map(([a, b]) => path.map(({ p, n }) => [p[0] + n[0] * a, p[1] + b, p[2] + n[2] * a])),
    mat,
    o,
  )

// takes over the triangles of another shape that keep(x, y, z) wants
export const borrow = (g, from, keep, o = {}) => {
  const id = new Map(),
    ok = range(
      from.z.length - 1,
      (_, i) => keep(from.p[i * 3], from.p[i * 3 + 1], from.p[i * 3 + 2]) && (!o.mat || from.d[i * 4] === o.mat),
    ),
    vert = (i) => {
      if (!id.has(i)) {
        const at = (k, n) => from[k].slice(i * n, i * n + n)
        id.set(i, g.vert(at('p', 3), at('n', 3), at('u', 2), at('d', 4), o.col || at('c', 3), 1))
      }
      return id.get(i)
    }
  for (let t = 0; t < from.i.length; t += 3) {
    const q = from.i.slice(t, t + 3)
    if (q.every((i) => ok[i])) g.i.push(...q.map(vert))
  }
}

// How much of the night each point can see. It goes into the vertices: wheel arches, corners and the underside stay dark, as
// they do on a real car, and it costs nothing while driving. The parts are filled into cubes, and each point looks out through them.
export const settle = (g, o = {}) => {
  const c = o.cell || 0.055,
    P = g.p,
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9]
  for (let i = 0; i < P.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const v = P[i + k]
      if (v < lo[k]) lo[k] = v
      if (v > hi[k]) hi[k] = v
    }
  const S = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / c) + 3),
    [sx, sy, sz] = S,
    [lx, ly, lz] = lo,
    full = new Uint8Array(sx * sy * sz)
  for (let t = 0; t < g.i.length; t += 3) {
    const a = g.i[t] * 3,
      b = g.i[t + 1] * 3,
      d = g.i[t + 2] * 3
    if (g.d[g.i[t] * 4] === M.GLASS || g.d[g.i[t] * 4 + 1]) continue
    const A0 = P[a],
      A1 = P[a + 1],
      A2 = P[a + 2],
      e0 = P[b] - A0,
      e1 = P[b + 1] - A1,
      e2 = P[b + 2] - A2,
      f0 = P[d] - A0,
      f1 = P[d + 1] - A1,
      f2 = P[d + 2] - A2,
      n = Math.min(60, Math.ceil(Math.max(Math.hypot(e0, e1, e2), Math.hypot(f0, f1, f2)) / (c * 0.7)))
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const u = i / n || 0,
          v = j / n || 0,
          x = Math.floor((A0 + e0 * u + f0 * v - lx) / c) + 1,
          y = Math.floor((A1 + e1 * u + f1 * v - ly) / c) + 1,
          z = Math.floor((A2 + e2 * u + f2 * v - lz) / c) + 1
        if (x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz) full[(x * sy + y) * sz + z] = 1
      }
  }
  const n = 30,
    dirs = new Float64Array(
      Array.from({ length: n }, (_, i) => {
        const y = 1 - (2 * i + 1) / n,
          r = Math.sqrt(1 - y * y),
          a = i * 2.39996
        return [Math.cos(a) * r, y, Math.sin(a) * r]
      }).flat(),
    ),
    steps = Math.round((o.reach || 0.75) / c),
    [nx, ny, nz] = S
  for (let i = o.from || 0; i < g.z.length; i++) {
    let best = 0
    // some sheets are seen from their back, so the side that sees more counts
    for (let s = 1; s >= (o.thin ? -1 : 1); s -= 2) {
      const ax = g.n[i * 3] * s,
        ay = g.n[i * 3 + 1] * s,
        az = g.n[i * 3 + 2] * s,
        // in cubes, a little way off the skin
        x0 = (P[i * 3] - lo[0]) / c + 1 + ax * 1.1,
        y0 = (P[i * 3 + 1] - lo[1]) / c + 1 + ay * 1.1,
        z0 = (P[i * 3 + 2] - lo[2]) / c + 1 + az * 1.1,
        ground = 1 - lo[1] / c
      let open = 0,
        all = 0
      for (let q = 0; q < n * 3; q += 3) {
        const dx = dirs[q],
          dy = dirs[q + 1],
          dz = dirs[q + 2],
          w = dx * ax + dy * ay + dz * az
        if (w < 0.08) continue
        all += w
        let free = 1
        for (let k = 1; k <= steps; k++) {
          const y = y0 + dy * k
          if (y < ground) {
            free = 0.3
            break
          }
          const a = Math.floor(x0 + dx * k),
            b = Math.floor(y),
            d = Math.floor(z0 + dz * k)
          if (a < 0 || b < 0 || d < 0 || a >= nx || b >= ny || d >= nz) {
            // out of the boxes that hold it: nothing more to meet, but the road
            if (dy < 0 && y0 + dy * steps < ground) free = 0.3
            break
          }
          if (full[(a * ny + b) * nz + d]) {
            free = (k / steps) * 0.35
            break
          }
        }
        open += w * free
      }
      best = Math.max(best, open / all)
    }
    g.z[i] = best
  }
  // the cubes are coarse, so neighbours share
  for (let k = 0; k < 2; k++) {
    const sum = g.z.slice(),
      num = g.z.map(() => 1)
    for (let t = 0; t < g.i.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = g.i[t + e],
          b = g.i[t + ((e + 1) % 3)]
        sum[a] += g.z[b]
        sum[b] += g.z[a]
        num[a]++
        num[b]++
      }
    g.z = sum.map((v, i) => (i < (o.from || 0) ? 1 : v / num[i]))
  }
  return g
}
