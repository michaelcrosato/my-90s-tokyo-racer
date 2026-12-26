import * as THREE from 'three/webgpu'
import { Geo } from './world.js'
import { range, loft, lerp } from './shapes.js'

// The driver's arms. Both hands lie on the wheel and go round with it. When something on the dashboard is to be used, the left one
// goes there: it is what shows you which dial you have, and it turns it. A hand is made once, in four poses, and each corner knows
// all of them: holding a rim, taking something between finger and thumb, pointing at a place on the map, and holding a cassette out.
//
// A hand's own space: x across it, towards the thumb of a left hand; y from the wrist to the finger tips; z out of its back.
const unit = (a) => {
    const l = Math.hypot(...a) || 1
    return a.map((v) => v / l)
  },
  add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  rad = Math.PI / 180
const GLOVE = [0.034, 0.024, 0.017],
  SLEEVE = [0.024, 0.026, 0.035],
  LEATHER = 54

// rings round a line, each across the way it runs. r: how thick, at each point; flat: how much thinner it is across z
const along = (P, r, n, flat = 1) => {
  let up = [0, 0, 1]
  return P.map((p, i) => {
    const t = unit(sub(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)])),
      a = unit(cross(up, t)),
      b = cross(t, a)
    up = b
    return range(n, (k) => {
      const q = k * Math.PI * 2
      return [0, 1, 2].map((m) => p[m] + a[m] * Math.cos(q) * r[i] + b[m] * Math.sin(q) * r[i] * flat)
    })
  })
}
// four fingers: where each begins, how long its three bones are, how thick it is
const FINGERS = [
    [0.0305, 0.088, [0.043, 0.027, 0.022], 0.0102],
    [0.0105, 0.093, [0.047, 0.031, 0.023], 0.0106],
    [-0.0105, 0.09, [0.044, 0.029, 0.022], 0.0102],
    [-0.0298, 0.083, [0.034, 0.021, 0.019], 0.0092],
  ],
  // how far each joint is bent, in degrees, and how the thumb lies: its direction at the root, and how it bends on
  POSES = {
    grip: {
      bend: [
        [62, 74, 48],
        [64, 76, 50],
        [66, 77, 50],
        [68, 76, 50],
      ],
      splay: [3, 0, -2, -4],
      thumb: [
        [0.8, 0.5, -0.33],
        [0.93, 0.36, -0.1],
      ],
    },
    pinch: {
      bend: [
        [30, 38, 22],
        [44, 48, 28],
        [54, 56, 34],
        [62, 60, 38],
      ],
      splay: [-4, -1, 2, 4],
      thumb: [
        [0.3, 0.84, -0.46],
        [0.06, 0.93, -0.36],
      ],
    },
    point: {
      bend: [
        [10, 14, 8],
        [74, 88, 50],
        [80, 90, 50],
        [84, 88, 50],
      ],
      splay: [1, 0, -2, -4],
      thumb: [
        [0.62, 0.6, -0.5],
        [-0.42, 0.72, -0.55],
      ],
    },
    // flat on its fingers, the thumb over its edge
    hold: {
      bend: [
        [5, 8, 7],
        [4, 8, 7],
        [5, 9, 8],
        [7, 12, 9],
      ],
      splay: [3, 1, -1, -4],
      thumb: [
        [0.3, 0.72, -0.63],
        [-0.12, 0.98, -0.02],
      ],
    },
  }
const hand = (pose) => {
  const g = new Geo(),
    o = { col: GLOVE, wrap: true },
    tips = {}
  // the back and the ball of the hand
  const S = [
    // y, half as wide, half as thick, and how far its middle lies to the side
    [-0.05, 0.0305, 0.0265, 0],
    [-0.044, 0.0325, 0.0285, 0],
    [-0.012, 0.0318, 0.0262, 0],
    [0.0, 0.0292, 0.0212, 0.0],
    [0.02, 0.0345, 0.0202, 0.003],
    [0.045, 0.0405, 0.0188, 0.003],
    [0.07, 0.042, 0.0165, 0.001],
    [0.088, 0.041, 0.0135, 0],
    [0.098, 0.037, 0.009, 0],
    [0.101, 0.02, 0.003, 0],
  ]
  loft(
    g,
    S.map(([y, w, h, x]) =>
      range(16, (k) => {
        const q = k * Math.PI * 2,
          c = Math.cos(q),
          s = Math.sin(q)
        return [x + Math.sign(c) * Math.abs(c) ** 0.8 * w, y - 0.006 * c * c * (y > 0.08 ? 1 : 0), Math.sign(s) * Math.abs(s) ** 0.8 * h]
      }),
    ),
    LEATHER,
    o,
  )
  const digit = (P, r) => {
    // rounded off at its tip
    const n = P.length,
      end = P[n - 1],
      d = unit(sub(end, P[n - 2])),
      line = [...P, add(end, d, r[n - 1] * 0.6), add(end, d, r[n - 1] * 0.92), add(end, d, r[n - 1])],
      thick = [...r, r[n - 1] * 0.8, r[n - 1] * 0.42, r[n - 1] * 0.03]
    loft(g, along(line, thick, 9), LEATHER, o)
    return add(end, d, r[n - 1])
  }
  FINGERS.forEach(([x, y, bones, r], i) => {
    let p = [x, y - 0.012, -0.002],
      a = 0
    const P = [p],
      R = [r * 0.98],
      s = pose.splay[i] * rad
    bones.forEach((l, k) => {
      const from = a
      a += pose.bend[i][k] * rad
      const len = l + (k ? 0 : 0.012)
      // each joint is a short curve, not a corner
      for (let q = 1; q <= 4; q++) {
        const b = lerp(from, a, Math.min(1, q / 2.2)),
          d = [Math.sin(s) * Math.cos(b), Math.cos(s) * Math.cos(b), -Math.sin(b)]
        p = add(p, d, len / 4)
        P.push(p)
        R.push(r * (1 - 0.055 * (k + q / 4)) * (q === 4 && k < 2 ? 1.05 : 1))
      }
    })
    tips[i] = digit(P, R)
  })
  {
    let p = [0.019, 0.016, -0.007]
    const P = [p],
      R = [0.0155],
      [a, b] = pose.thumb.map(unit)
    for (let q = 1; q <= 10; q++) {
      const w = Math.min(1, Math.max(0, (q - 3) / 5)),
        d = unit(a.map((v, m) => lerp(v, b[m], w)))
      p = add(p, d, 0.0088)
      P.push(p)
      R.push(lerp(0.0148, 0.0102, q / 10) * (q === 6 ? 1.05 : 1))
    }
    tips.thumb = digit(P, R)
  }
  return { g, tips }
}
const GRIP = hand(POSES.grip),
  PINCH = hand(POSES.pinch),
  POINT = hand(POSES.point),
  HOLD = hand(POSES.hold),
  // between the tips of the thumb and the first finger
  BITE = PINCH.tips[0].map((v, i) => (v + PINCH.tips.thumb[i]) / 2)

const RINGS = 18,
  ROUND = 12
export class Arms {
  // hub, tilt: where the wheel is and how it leans; rim: its radius
  constructor(hub, tilt, rim) {
    Object.assign(this, { hub, tilt, rim, k: 0, twist: 0, near: 0, finger: 0, flat: 0, bones: null })
    const g = new Geo()
    this.from = []
    for (const s of [-1, 1]) {
      this.from.push(g.z.length)
      const { p, n, u, d, c, i, z } = GRIP.g,
        base = g.z.length
      g.p.push(...p)
      g.n.push(...n)
      g.u.push(...u)
      g.d.push(...d)
      g.c.push(...c)
      g.z.push(...z.map(() => 0.85))
      g.i.push(...i.map((v) => v + base))
      // the sleeve: its shape is worked out every time it moves
      loft(
        g,
        range(RINGS - 1, () => range(ROUND, (t) => [t, s, 0])),
        LEATHER,
        { col: SLEEVE, wrap: true },
      )
      for (let q = g.z.length - RINGS * (ROUND + 1); q < g.z.length; q++) g.z[q] = 0.85
    }
    this.n = GRIP.g.z.length
    this.geo = g.build()
    this.at = null // where the left hand last went
    this.q = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()]
    this.m = new THREE.Matrix4()
  }
  // a hand on the rim: its wrist and its three axes, with the wheel turned by a
  onRim(s, a) {
    const q = Math.PI / 2 - s * 1.12 + a,
      ct = Math.cos(this.tilt),
      st = Math.sin(this.tilt),
      // the wheel's own plane, leaned back
      w = ([x, y, z]) => [x, y * ct + z * st, -y * st + z * ct],
      out = w([Math.cos(q), Math.sin(q), 0]),
      ahead = w([0, 0, -1]),
      // the back of the hand looks outwards and a little at the driver
      z = unit(add(out, ahead, -0.35)),
      y = unit(
        sub(
          ahead,
          z.map((v) => v * dot(ahead, z)),
        ),
      ),
      x = cross(y, z),
      c = add(this.hub, out, this.rim)
    return [add(add(c, y, -0.082), z, 0.029), x, y, z]
  }
  // The left hand at a thing, finger and thumb on it. It comes from the driver's side and from below, or it would hide what it holds.
  atThing(p, twist, off) {
    const y = unit(this.way.map((v) => -v)),
      top = [0.45, 1, 0.35],
      up = unit(
        sub(
          top,
          y.map((v) => v * dot(top, y)),
        ),
      ),
      side = cross(y, up),
      z = up.map((v, i) => v * Math.cos(twist) + side[i] * Math.sin(twist)),
      x = cross(y, z),
      tip = BITE.map((v, i) => lerp(v, POINT.tips[0][i], this.finger)),
      o = [0, 1, 2].map((i) => p[i] - y[i] * off - x[i] * tip[0] - y[i] * tip[1] - z[i] * tip[2])
    return [o, x, y, z]
  }
  // goal: null, or where the left hand should be; twist: how far it has turned what it holds; near: 1 touching, 0 just above it;
  // point: 1 if it only points there; frame: instead of all that, exactly where its wrist is and which way it lies, with a cassette on it
  step(dt, wheel, goal, twist = 0, near = 0, from = [0.13, -0.055, 0.16], point = 0, frame = null) {
    const go = goal || frame ? 1 : 0
    this.way = (this.way || from).map((v, i) => v + (from[i] - v) * Math.min(1, dt * 9))
    this.k += (go - this.k) * Math.min(1, dt * 7)
    if (Math.abs(go - this.k) < 0.002) this.k = go
    if (goal) this.at = this.at && this.k > 0.05 ? this.at.map((v, i) => v + (goal[i] - v) * Math.min(1, dt * 9)) : goal.slice()
    this.twist += (twist - this.twist) * Math.min(1, dt * 14)
    this.near += (near - this.near) * Math.min(1, dt * 12)
    if (goal) this.finger += (point - this.finger) * Math.min(1, dt * 11)
    if (go) this.flat += ((frame ? 1 : 0) - this.flat) * Math.min(1, dt * 11)
    // from something it holds to something it touches, or the other way, it takes a moment
    if (go && !!frame !== !!this.held && this.k > 0.05) Object.assign(this, { was: this.last, late: 1 })
    this.held = frame || (go ? null : this.held)
    this.late = Math.max(0, (this.late || 0) - dt / 0.26)
    const key = [
      this.k,
      wheel,
      this.twist,
      this.near,
      this.finger,
      this.flat,
      this.late,
      ...this.way,
      ...(this.at || []),
      ...(this.held?.flat() || []),
    ]
      .map((v) => v.toFixed(4))
      .join()
    if (key === this.key) return
    this.key = key
    for (const [i, s] of [-1, 1].entries()) {
      let F = this.onRim(s, wheel),
        k = 0
      if (i === 0 && this.k > 0 && (this.at || this.held)) {
        k = this.k * this.k * (3 - 2 * this.k)
        let T = this.held || this.atThing(this.at, this.twist, 0.012 * (1 - this.near))
        if (this.late && this.was) T = this.between(T, this.was, this.late * this.late * (3 - 2 * this.late), 0)
        this.last = T
        F = this.between(F, T, k, Math.sin(Math.PI * k) * 0.05)
      }
      this.put(i, s, F, k)
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true
  }
  // from one place of a hand to another, k of the way
  between(A, B, k, lift) {
    const turn = ([, x, y, z], q) => q.setFromRotationMatrix(this.m.makeBasis(...[x, y, z].map((v) => new THREE.Vector3(...v)))),
      [a, b, c] = this.q
    turn(A, a)
    turn(B, b)
    c.slerpQuaternions(a, b, k)
    const e = this.m.makeRotationFromQuaternion(c).elements
    return [A[0].map((v, m) => lerp(v, B[0][m], k) + [0, 0.35, 1][m] * lift), [e[0], e[1], e[2]], [e[4], e[5], e[6]], [e[8], e[9], e[10]]]
  }
  put(i, s, [o, x, y, z], k) {
    const P = this.geo.attributes.position.array,
      N = this.geo.attributes.normal.array,
      A = GRIP.g,
      B = PINCH.g,
      C = POINT.g,
      H = HOLD.g,
      f = this.finger,
      l = this.flat,
      // what it is on its way to
      to2 = (q, v) => {
        const a = B[q][v] + (C[q][v] - B[q][v]) * f
        return a + (H[q][v] - a) * l
      },
      m = -s // the right hand is the left one in a mirror
    let w = this.from[i] * 3
    for (let v = 0; v < this.n * 3; v += 3, w += 3) {
      const a = (A.p[v] + (to2('p', v) - A.p[v]) * k) * m,
        b = A.p[v + 1] + (to2('p', v + 1) - A.p[v + 1]) * k,
        c = A.p[v + 2] + (to2('p', v + 2) - A.p[v + 2]) * k,
        d = (A.n[v] + (to2('n', v) - A.n[v]) * k) * m,
        e = A.n[v + 1] + (to2('n', v + 1) - A.n[v + 1]) * k,
        h = A.n[v + 2] + (to2('n', v + 2) - A.n[v + 2]) * k
      for (let q = 0; q < 3; q++) {
        P[w + q] = o[q] + x[q] * a + y[q] * b + z[q] * c
        N[w + q] = x[q] * d + y[q] * e + z[q] * h
      }
    }
    // shoulder, elbow, wrist: the elbow hangs down and outwards
    const S = [0.37 + s * 0.182, 0.892, 0.17],
      W = add(o, y, -0.03),
      l1 = 0.285,
      l2 = 0.255,
      to = sub(W, S),
      far = Math.hypot(...to),
      u = unit(to),
      long = Math.max(1, (far / (l1 + l2)) * 1.002),
      a1 = ((l1 * long) ** 2 - (l2 * long) ** 2 + far * far) / (2 * far),
      h = Math.sqrt(Math.max(0, (l1 * long) ** 2 - a1 * a1)),
      pole = [s * 0.62, -1, 0.25],
      side = unit(
        sub(
          pole,
          u.map((v) => v * dot(pole, u)),
        ),
      ),
      E = add(add(S, u, a1), side, h),
      line = range(RINGS - 1, (t) => {
        // one curve through the elbow
        const q = t * 2,
          a = q < 1 ? [S, E, q] : [E, W, q - 1],
          p = a[0].map((v, c) => lerp(v, a[1][c], a[2])),
          round = Math.exp(-(((t - 0.5) / 0.13) ** 2)) * 0.32
        return p.map((v, c) => lerp(v, (S[c] + W[c]) / 2 + (E[c] - (S[c] + W[c]) / 2) * 0.82, round))
      }),
      R = range(RINGS - 1, (t, j) => {
        const fold = 1 + 0.045 * Math.sin(t * 46 + s) * Math.exp(-(((t - 0.52) / 0.2) ** 2)) + 0.02 * Math.sin(t * 90)
        return (t < 0.5 ? lerp(0.066, 0.052, t * 2) : lerp(0.052, 0.0335, (t - 0.5) * 2)) * fold * (j === RINGS - 1 ? 0.95 : 1)
      }),
      rings = along(line, R, ROUND)
    // what throws a shadow on the paper: from the tip of the finger to the knuckle, the wrist and the elbow, and how thick it is there
    if (i === 0) {
      const at = (q) => [0, 1, 2].map((c) => o[c] + x[c] * q[0] + y[c] * q[1] + z[c] * q[2])
      this.bones =
        k > 0.4 && l < 0.5
          ? [
              [...at(POINT.tips[0]), 0.0075],
              [...at([0.026, 0.082, 0]), 0.0115],
              [...at([0, -0.02, 0]), 0.034],
              [...E, 0.05],
            ]
          : null
    }
    w = (this.from[i] + this.n) * 3
    rings.forEach((ring, j) =>
      ring.forEach((p) => {
        for (let q = 0; q < 3; q++) {
          P[w + q] = p[q]
          N[w + q] = (p[q] - line[j][q]) / R[j]
        }
        w += 3
      }),
    )
  }
}
