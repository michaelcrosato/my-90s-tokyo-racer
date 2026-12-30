// A hand, made by code: bones first, flesh round them, and one skin over all of it.
//
// The flesh is a field: for every place it says how far it is to the skin, less than nothing inside. Bones are cones with round ends, the
// balls of the hand are eggs, and where two of them meet they melt into each other, which is what makes a web between two fingers and a
// palm out of four sticks. The skin is laid over it once, while loading, and every point of it learns which joints move it and how much.
// Bending is done on the graphics card (`limb` in shade.js), joint by joint and never by averaging, so that a bent finger keeps its girth.
//
// A hand's own space: x across it, towards the thumb of a left hand; y from the wrist to the finger tips; z out of its back. The wrist is
// at 0. Metres. The right hand is the left one in a mirror. The arm goes on behind it, straight along -y.
export const FORE = 0.262, // from the elbow to the wrist
  UPPER = 0.29 // and from the shoulder to the elbow

const RAD = Math.PI / 180,
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  lerp = (a, b, t) => a + (b - a) * t,
  soft = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  }
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  long = (a) => Math.sqrt(dot(a, a)),
  unit = (a) => {
    const l = long(a) || 1
    return [a[0] / l, a[1] / l, a[2] / l]
  }

// ---------------------------------------------------------------- the bones
// Four fingers, from the first to the little one, spread as they are when somebody lays a hand flat on a table: where the knuckle is, how
// far it points aside in degrees, how long its three bones are, and how thick it is at the knuckle, at both joints and at its end.
const finger = (at, aside, bones, thick) => {
  const a = aside * RAD,
    dir = [Math.sin(a), Math.cos(a), 0],
    J = [at]
  for (const l of bones) J.push(add(J.at(-1), dir, l))
  return { J, dir, axis: [Math.cos(a), -Math.sin(a), 0], bones, thick }
}
export const FINGERS = [
  finger([0.0278, 0.0885, 0.0], 9, [0.0435, 0.0255, 0.016], [0.0112, 0.0103, 0.0094, 0.0083]),
  finger([0.0068, 0.0925, 0.0026], 1.5, [0.0485, 0.03, 0.017], [0.0116, 0.0106, 0.0096, 0.0085]),
  finger([-0.014, 0.0875, 0.0012], -6, [0.045, 0.0285, 0.017], [0.0111, 0.0102, 0.0092, 0.0081]),
  finger([-0.0328, 0.0785, -0.003], -14, [0.0355, 0.0205, 0.015], [0.0102, 0.0092, 0.0083, 0.0073]),
]
// The thumb comes out of the side of the hand, next to the wrist, and stands off in front of the palm. It bends the other way than they do.
{
  const at = [0.0235, 0.0165, -0.0095],
    a = unit([0.66, 0.68, -0.33]),
    b = unit([0.52, 0.81, -0.27]),
    c = unit([0.44, 0.87, -0.22]),
    J = [at, add(at, a, 0.045)]
  J.push(add(J[1], b, 0.0335))
  J.push(add(J[2], c, 0.0215))
  // it closes towards the palm, round an axis that lies across it
  const across = unit(cross(b, [0.55, -0.1, 0.83]))
  FINGERS.push({ J, dir: b, dirs: [a, b, c], axis: across, bones: [0.045, 0.0335, 0.0215], thick: [0.0145, 0.0122, 0.0113, 0.0094] })
}

// ---------------------------------------------------------------- the flesh
// A bone: a cone with round ends. An egg: its middle, the way its long side points, which way is up on it, and half its size along the three.
// Both are only numbers here. What they mean says `far` below, and everything else that says how far away it is may be a function.
export const cone = (a, b, ra, rb) => {
    const d = sub(b, a)
    return [0, ...a, ...d, dot(d, d), ra, rb - ra]
  },
  egg = (c, along, up, [rl, rw, rh]) => {
    const v = unit(along),
      u = unit(cross(v, up)),
      n = cross(u, v)
    return [1, ...c, ...v, ...u, ...n, 1 / rl, 1 / rw, 1 / rh]
  }
// how far (x, y, z) is from the thing that begins at i in D
const far = (D, i, x, y, z) => {
  const px = x - D[i + 1],
    py = y - D[i + 2],
    pz = z - D[i + 3]
  if (D[i] === 0) {
    const dx = D[i + 4],
      dy = D[i + 5],
      dz = D[i + 6]
    let t = (px * dx + py * dy + pz * dz) / D[i + 7]
    t = t < 0 ? 0 : t > 1 ? 1 : t
    const qx = px - dx * t,
      qy = py - dy * t,
      qz = pz - dz * t
    return Math.sqrt(qx * qx + qy * qy + qz * qz) - D[i + 8] - D[i + 9] * t
  }
  const l = D[i + 13],
    w = D[i + 14],
    h = D[i + 15],
    a = (px * D[i + 4] + py * D[i + 5] + pz * D[i + 6]) * l,
    b = (px * D[i + 7] + py * D[i + 8] + pz * D[i + 9]) * w,
    c = (px * D[i + 10] + py * D[i + 11] + pz * D[i + 12]) * h,
    k0 = Math.sqrt(a * a + b * b + c * c),
    k1 = Math.sqrt(a * a * l * l + b * b * w * w + c * c * h * h)
  return k1 < 1e-6 ? -1 / Math.max(l, w, h) : (k0 * (k0 - 1)) / k1
}
export const solid = (D) => (x, y, z) => far(D, 0, x, y, z)

const UP = [0, 0, 1]
// where the four bones inside the hand begin, at the wrist
const HEEL = [0, 1, 2, 3].map((i) => [lerp(0.0165, -0.0185, i / 3), 0.006, 0.0015 - 0.0012 * Math.abs(i - 1.2)])
const flesh = () => {
  const palm = []
  // the four bones inside the hand
  FINGERS.slice(0, 4).forEach(({ J: [k], thick }, i) => palm.push([cone(HEEL[i], k, 0.0122, thick[0] * 0.99), 0.011]))
  palm.push(
    // the ball of the thumb, and the other one across from it
    [egg([0.0215, 0.0375, -0.0135], [0.42, 0.86, -0.16], UP, [0.0305, 0.0165, 0.0142]), 0.013],
    [egg([-0.0225, 0.038, -0.0105], [-0.14, 1, 0.02], UP, [0.0345, 0.0142, 0.0132]), 0.013],
    // what a glove spans between the two
    [egg([-0.001, 0.047, -0.0062], [0.05, 1, 0.02], UP, [0.037, 0.0225, 0.0122]), 0.011],
    // the pads below the fingers
    [egg([0.019, 0.0835, -0.0085], [1, -0.05, 0], UP, [0.019, 0.0125, 0.0092]), 0.009],
    [egg([-0.018, 0.079, -0.0085], [1, 0.22, 0], UP, [0.021, 0.0125, 0.0092]), 0.009],
  )
  // The wrist, flat like a wrist, and on from there into the sleeve.
  const wrist = (x, y, z) => {
    const t = clamp(-y / 0.05, 0, 1),
      a = lerp(0.0288, 0.0286, t),
      b = lerp(0.0178, 0.0212, t),
      c = z + lerp(0.0036, 0.0008, t),
      q = Math.sqrt((x / a) ** 2 + (c / b) ** 2) || 1e-9,
      side = (q - 1) * (Math.sqrt(x * x + c * c) / q),
      end = Math.max(y - 0.012, -0.062 - y)
    return end > 0 ? Math.sqrt(Math.max(0, side) ** 2 + end * end) : Math.max(side, end)
  }
  palm.push([wrist, 0.024])
  const digits = FINGERS.map(({ J, thick: r, dir }, i) => {
    const down = i < 4 ? [0, 0, -1] : unit(cross(FINGERS[4].axis, FINGERS[4].dir)),
      at = (a, t, out) => [0, 1, 2].map((k) => lerp(J[a][k], J[a + 1][k], t) + down[k] * out),
      parts = [[cone(J[0], J[1], r[0], r[1]), 0]],
      // soft on the inside, between the creases: so far along that bone, and so long
      pad = (a, t, l) => {
        const q = lerp(r[a], r[a + 1], t)
        parts.push([egg(at(a, t, q * 0.17), sub(J[a + 1], J[a]), down, [l, q * 0.97, q * 0.95]), 0.005])
      },
      // and a knuckle on top
      knob = (a, l, w) => parts.push([egg(add(J[a], down, -r[a] * 0.1), dir, down, [r[a] * l, r[a] * w, r[a] * 0.97]), 0.005])
    parts.push([cone(J[1], J[2], r[1] * 0.985, r[2]), 0.004], [cone(J[2], J[3], r[2] * 0.98, r[3]), 0.004])
    if (i < 4) {
      pad(0, 0.58, 0.017)
      pad(1, 0.5, r[1] * 1.15)
      knob(1, 1.1, 1.0)
      knob(2, 0.95, 0.995)
    } else {
      knob(1, 1.05, 1.03)
      knob(2, 1.0, 1.03)
    }
    // the ball of the last joint, flatter than it is wide
    pad(2, 0.66, r[2] * 1.32)
    return parts
  })
  // the fold of skin between thumb and first finger
  const web = [[cone([0.0335, 0.042, -0.0145], [0.0285, 0.0715, -0.0045], 0.0085, 0.0078), 0]]
  return [[palm, 0], [web, 0.014], [digits[4], 0.012], ...[3, 2, 1, 0].map((i) => [digits[i], 0.0055])]
}
// All of it as one row of numbers, because it is asked a million times while the page loads. heaps: [parts, how it melts into the heaps before
// it], a part being [the thing, how it melts into the parts before it]. Two that melt into each other are rounded off where they are closer
// to each other than that.
const pack = (heaps) => {
  const D = [],
    at = [], // where in D each of them begins, or a function
    melt = [],
    heap = [],
    K = heaps.map(([, k]) => k)
  heaps.forEach(([parts], h) => {
    for (const [f, m] of parts) {
      at.push(typeof f === 'function' ? f : D.length)
      if (typeof f !== 'function') D.push(...f)
      melt.push(m)
      heap.push(h)
    }
  })
  return { D: Float64Array.from(D), at, melt, heap, K }
}
// how far the skin is, asking only those on the list
const ask = ({ D, at, melt, heap, K }, list, x, y, z) => {
  let all = 9,
    d = 9,
    h = -1
  for (let n = 0; n <= list.length; n++) {
    const i = n < list.length ? list[n] : -1
    if (i < 0 || heap[i] !== h) {
      if (h >= 0) {
        const k = K[h],
          q = k - Math.abs(all - d)
        all = q > 0 ? Math.min(all, d) - (q * q) / (4 * k) : all < d ? all : d
      }
      if (i < 0) break
      h = heap[i]
      d = 9
    }
    const a = at[i],
      v = typeof a === 'number' ? far(D, a, x, y, z) : a(x, y, z),
      m = melt[i],
      q = m - Math.abs(d - v)
    d = q > 0 ? Math.min(d, v) - (q * q) / (4 * m) : d < v ? d : v
  }
  return all
}

// ---------------------------------------------------------------- how it bends
// A pose is 21 numbers, in radians. For each of the four fingers: how far its three joints are bent, and how far it goes aside, towards the
// thumb. For the thumb: which way it is turned at its root (an axis, as long as the angle), and how far both joints after that are bent.
export const spin = (q, c, u, a) => {
  if (!a) return q
  const s = Math.sin(a),
    k = Math.cos(a),
    x = q[0] - c[0],
    y = q[1] - c[1],
    z = q[2] - c[2],
    d = (x * u[0] + y * u[1] + z * u[2]) * (1 - k)
  q[0] = c[0] + x * k + (u[1] * z - u[2] * y) * s + u[0] * d
  q[1] = c[1] + y * k + (u[2] * x - u[0] * z) * s + u[1] * d
  q[2] = c[2] + z * k + (u[0] * y - u[1] * x) * s + u[2] * d
  return q
}
// Moves a place along with finger i, so much of the way with each of its joints. The last joint first: each one carries what lies before it.
export const carry = (q, i, w0, w1, w2, pose) => {
  const { J, axis } = FINGERS[i]
  if (i < 4) {
    spin(q, J[2], axis, -pose[i * 4 + 2] * w2)
    spin(q, J[1], axis, -pose[i * 4 + 1] * w1)
    spin(q, J[0], axis, -pose[i * 4] * w0)
    return spin(q, J[0], UP, -pose[i * 4 + 3] * w0)
  }
  spin(q, J[2], axis, pose[20] * w2)
  spin(q, J[1], axis, pose[19] * w1)
  const t = [pose[16], pose[17], pose[18]],
    a = long(t)
  return a ? spin(q, J[0], unit(t), a * w0) : q
}
// Where point i of the skin goes; the same as `limb` in limbs.js, without the wrist. Between two fingers it goes half the way with each of
// them. Between thumb and hand both pull at it, each as far as it can.
export const follow = (m, i, pose) => {
  const p = [m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2]],
    q = carry(p.slice(), m.who[i], m.W[i * 4], m.W[i * 4 + 1], m.W[i * 4 + 2], pose),
    much = m.B[i * 4 + 1]
  if (!much) return q
  const o = carry(p.slice(), m.B[i * 4], m.B[i * 4 + 2], 0, 0, pose),
    own = m.who[i] === 4 || m.B[i * 4] === 4 ? 1 : 1 - much
  return p.map((v, k) => v + (q[k] - v) * own + (o[k] - v) * much)
}

// ---------------------------------------------------------------- the skin over it
// Laid over a field with a net of cubes, `h` wide: one point in every cube the skin goes through, moved on to it, and four neighbours make a
// square. Only the cubes near the skin are looked into. Gives the points, which way the skin looks there, how much it sees (what lies in a
// fold sees less), and the triangles.
export const net = (heaps, LO, HI, h, folds = [0.004, 0.009, 0.018]) => {
  const [nx, ny, nz] = [0, 1, 2].map((k) => Math.ceil((HI[k] - LO[k]) / h / 4) * 4 + 1),
    at = (i, j, k) => (i * ny + j) * nz + k,
    D = new Float32Array(nx * ny * nz).fill(NaN),
    id = new Int32Array(nx * ny * nz).fill(-1),
    F = pack(heaps),
    every = F.at.map((_, i) => i),
    away = new Float64Array(every.length),
    // from the middle of a block to its corners, and as far as two things may be apart and still melt
    reach = h * 4 * Math.sqrt(3) + 0.024 + (h > 0.01 ? 0.08 : 0),
    P = [],
    N = [],
    A = [],
    cells = [],
    I = [],
    C = new Float64Array(8),
    e = h * 0.13
  for (let bi = 0; bi + 4 < nx; bi += 4)
    for (let bj = 0; bj + 4 < ny; bj += 4)
      for (let bk = 0; bk + 4 < nz; bk += 4) {
        // Is the skin anywhere near? And if so, which of the things have something to do with it? Most of a hand is somewhere else.
        const cx = LO[0] + (bi + 2) * h,
          cy = LO[1] + (bj + 2) * h,
          cz = LO[2] + (bk + 2) * h
        let most = 9
        for (const i of every) {
          const a = F.at[i],
            d = typeof a === 'number' ? far(F.D, a, cx, cy, cz) : a(cx, cy, cz)
          away[i] = d
          if (d < most) most = d
        }
        if (most > h * 3.9 + 0.012 || Math.abs(ask(F, every, cx, cy, cz)) > h * 3.9) continue
        const near = every.filter((i) => away[i] < most + reach),
          wide = every.filter((i) => away[i] < most + reach + folds[2])
        for (let i = bi; i <= bi + 4; i++)
          for (let j = bj; j <= bj + 4; j++)
            for (let k = bk; k <= bk + 4; k++) {
              const q = at(i, j, k)
              if (D[q] !== D[q]) D[q] = ask(F, near, LO[0] + i * h, LO[1] + j * h, LO[2] + k * h)
            }
        for (let i = bi; i < bi + 4; i++)
          for (let j = bj; j < bj + 4; j++)
            for (let k = bk; k < bk + 4; k++) {
              let x = 0,
                y = 0,
                z = 0,
                n = 0
              const o0 = at(i, j, k)
              for (let q = 0; q < 8; q++) C[q] = D[o0 + ((q & 1) * ny + ((q >> 1) & 1)) * nz + (q >> 2)]
              for (let q = 0; q < 24; q += 2) {
                const a = EDGES[q],
                  b = EDGES[q + 1],
                  u = C[a],
                  v = C[b]
                if (u < 0 === v < 0) continue
                const t = u / (u - v),
                  w = b - a
                x += (a & 1) + (w === 1 ? t : 0)
                y += ((a >> 1) & 1) + (w === 2 ? t : 0)
                z += (a >> 2) + (w === 4 ? t : 0)
                n++
              }
              if (!n) continue
              id[o0] = P.length / 3
              cells.push(i, j, k)
              // on to the skin, and which way it looks there
              x = LO[0] + (i + x / n) * h
              y = LO[1] + (j + y / n) * h
              z = LO[2] + (k + z / n) * h
              const d = ask(F, near, x, y, z),
                gx = (ask(F, near, x + e, y, z) - d) / e,
                gy = (ask(F, near, x, y + e, z) - d) / e,
                gz = (ask(F, near, x, y, z + e) - d) / e,
                l2 = Math.max(0.2, gx * gx + gy * gy + gz * gz),
                l = Math.sqrt(l2),
                [ox, oy, oz] = [gx / l, gy / l, gz / l]
              x -= (d * gx) / l2
              y -= (d * gy) / l2
              z -= (d * gz) / l2
              P.push(x, y, z)
              N.push(ox, oy, oz)
              let open = 0
              for (let q = 0; q < 3; q++) {
                const r = folds[q],
                  v = ask(F, wide, x + ox * r, y + oy * r, z + oz * r) / r
                open += SHARE[q] * (v < 0 ? 0 : v > 1 ? 1 : v)
              }
              A.push(0.35 + 0.65 * open)
            }
      }
  for (let c = 0; c < cells.length; c += 3) {
    const i = cells[c],
      j = cells[c + 1],
      k = cells[c + 2],
      u = D[at(i, j, k)]
    for (const [a, b, e] of TURNS) {
      // the edge of the net that runs along a from this corner: the four cubes round it
      if (u < 0 === D[at(i + a[0], j + a[1], k + a[2])] < 0) continue
      const q = [
        id[at(i, j, k)],
        id[at(i - b[0], j - b[1], k - b[2])],
        id[at(i - b[0] - e[0], j - b[1] - e[1], k - b[2] - e[2])],
        id[at(i - e[0], j - e[1], k - e[2])],
      ]
      if (q.some((x) => !(x >= 0))) continue
      if (u > 0) q.reverse()
      I.push(q[0], q[1], q[2], q[0], q[2], q[3])
    }
  }
  return { P: Float32Array.from(P), N: Float32Array.from(N), A: Float32Array.from(A), I, count: P.length / 3 }
}
const SHARE = [0.4, 0.35, 0.25]
// the twelve edges of a cube, by its corners: 1 is one step along x, 2 along y, 4 along z
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((a) => [1, 2, 4].filter((b) => !(a & b)).flatMap((b) => [a, a | b])),
  X = [1, 0, 0],
  Y = [0, 1, 0],
  TURNS = [
    [X, Y, UP],
    [Y, UP, X],
    [UP, X, Y],
  ]

// the hand
export function skin(h = 0.0033) {
  const { P, N, A, I, count } = net(flesh(), [-0.066, -0.07, -0.06], [0.098, 0.206, 0.034], h)
  // ---- which joints move it, and how much sky it sees
  const who = new Float32Array(count), // the finger it belongs to
    W = new Float32Array(count * 4), // how far each of its three joints takes it along, and the wrist
    B = new Float32Array(count * 4), // which other one pulls at it, how much, how far that one's first joint takes it, and how dark it is in a fist
    // how far a finger is, near enough
    near = (p) => FINGERS.map(({ J, thick }, i) => apart(p, J[0], J[3]) - thick[i > 3 ? 1 : 0] * 0.95),
    root = (k, p) => {
      // on the back the skin turns with the knuckle, on the inside only from the crease on, which is further out
      const { J, dir } = FINGERS[k],
        s = dot(sub(p, J[0]), dir),
        inside = soft(0.004, -0.01, p[2] - J[0][2])
      return soft(lerp(-0.0075, 0.0035, inside), lerp(0.0105, 0.0245, inside), s)
    }
  for (let i = 0; i < count; i++) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]],
      nz = N[i * 3 + 2],
      thumb = thumbs(p),
      to = near(p),
      [a, b] = [0, 1, 2, 3].sort((a, b) => to[a] - to[b])
    W[i * 4 + 3] = soft(-0.024, 0.016, p[1])
    if (thumb > 0 && to[4] < to[a]) {
      const { J, dirs } = FINGERS[4]
      who[i] = 4
      W[i * 4] = thumb
      const on = soft(0.026, 0.0155, apart(p, J[1], J[3])) // the web doesn't hang on its last two bones
      W[i * 4 + 1] = on * soft(-0.0085, 0.0085, dot(sub(p, J[1]), dirs[1]))
      W[i * 4 + 2] = on * soft(-0.0065, 0.0065, dot(sub(p, J[2]), dirs[2]))
      B.set([0, 1, root(0, p) * (1 - thumb)], i * 4)
    } else {
      const { J, dir, bones: l } = FINGERS[a],
        s = dot(sub(p, J[0]), dir)
      who[i] = a
      W[i * 4] = root(a, p) * (1 - thumb)
      W[i * 4 + 1] = soft(-0.0062, 0.0062, s - l[0])
      W[i * 4 + 2] = soft(-0.0052, 0.0052, s - l[0] - l[1])
      if (thumb > 0) B.set([4, 1, thumb], i * 4)
      else B.set([b, 0.5 * soft(0.0085, 0, to[b] - to[a]) * (1 - soft(0.022, 0.036, s)), root(b, p)], i * 4)
    }
    // and in a fist hardly anything reaches the inside
    B[i * 4 + 3] = A[i] * lerp(1, 0.42, soft(0.15, -0.75, nz) * soft(0.03, 0.07, p[1]))
  }
  return { P, N, I, who, W, B, A, count }
}
// How much a place moves with the first bone of the thumb: that depends on whether it is closer to the thumb's bones or to the hand's. So
// the ball of the thumb goes along by half, and the web stretches between the two.
const apart = (p, a, b) => {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    u = p[0] - a[0],
    v = p[1] - a[1],
    w = p[2] - a[2],
    t = clamp((u * x + v * y + w * z) / (x * x + y * y + z * z), 0, 1)
  return Math.sqrt((u - x * t) ** 2 + (v - y * t) ** 2 + (w - z * t) ** 2)
}
const BALL = [0, 1, 2].map((k) => lerp(FINGERS[4].J[0][k], FINGERS[4].J[1][k], 0.4))
const thumbs = (p) => {
  if (p[1] < -0.01) return 0
  const { J } = FINGERS[4],
    t = Math.min(apart(p, BALL, J[1]), apart(p, J[1], J[3]))
  if (t > 0.06) return 0
  let h = apart(p, FINGERS[0].J[0], FINGERS[0].J[3])
  for (let i = 0; i < 4; i++) h = Math.min(h, apart(p, HEEL[i], FINGERS[i].J[0]))
  return soft(0.25, 0.7, h / (h + t)) * soft(0.06, 0.04, t) * soft(-0.01, 0.014, p[1])
}
