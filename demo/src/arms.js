import * as THREE from 'three/webgpu'
import { skin, carry, FINGERS, FORE, UPPER, add, sub, dot, cross, unit, long } from './hands.js'
import { RIMS, LEVER as KNOB_HOLD, POSES } from './holds.js'
import { Geo } from './world.js'
import { wheel, HUB, TILT, RIM, SPOKES, STICK } from './wheel.js'
import { WIDE, HIGH, KNIT, FAR } from './limbs.js'
import { driver } from './driver.js'
import { Grips } from './gecam/hands.js'
import { thin, draw } from './thin.js'

// The driver's arms, and the wheel they turn. The hands hold the rim and go round with it, one after the other takes a new hold when it has
// carried them too far, and in a car with a gear lever the left one changes gear. When something on the dashboard is to be used, the left
// one goes there: it is what shows you which dial you have, and it turns it.
//
// Nothing of it is moved here, only said: how far each joint is bent goes into a small table, and the graphics card does the rest (limbs.js).
//
// Everything is thought for a left arm. The right one is a left arm in a mirror that stands in the middle of the driver.
const RAD = Math.PI / 180,
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  lerp = (a, b, t) => a + (b - a) * t,
  ease = (x) => {
    const t = clamp(x, 0, 1)
    return t * t * (3 - 2 * t)
  },
  mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)),
  ct = Math.cos(TILT),
  st = Math.sin(TILT)
const HOME = 28, // where the hands rest, in degrees above a quarter to three
  SHOULDER = [HUB[0] - 0.182, 0.892, 0.17],
  POLES = [
    [-0.42, -1, 0.12], // where an elbow hangs: down, and a little outwards. On the right there is a door
    [-0.24, -1, 0.12],
  ],
  GO = 0.36, // seconds from the wheel to something on the dashboard
  BACK = 0.42,
  SHIFT = 0.26, // the same to the gear lever: that has to be quick
  STAY = 0.3 // and how long it stays there

// ---------------------------------------------------------------- how a hand lies: its wrist, and its three directions
const quat = ([, X, Y, Z]) => {
    const m = [X[0], Y[0], Z[0], X[1], Y[1], Z[1], X[2], Y[2], Z[2]],
      t = m[0] + m[4] + m[8]
    let q
    if (t > 0) {
      const s = 0.5 / Math.sqrt(t + 1)
      q = [(m[7] - m[5]) * s, (m[2] - m[6]) * s, (m[3] - m[1]) * s, 0.25 / s]
    } else if (m[0] > m[4] && m[0] > m[8]) {
      const s = 2 * Math.sqrt(1 + m[0] - m[4] - m[8])
      q = [0.25 * s, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]
    } else if (m[4] > m[8]) {
      const s = 2 * Math.sqrt(1 + m[4] - m[0] - m[8])
      q = [(m[1] + m[3]) / s, 0.25 * s, (m[5] + m[7]) / s, (m[2] - m[6]) / s]
    } else {
      const s = 2 * Math.sqrt(1 + m[8] - m[0] - m[4])
      q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, 0.25 * s, (m[3] - m[1]) / s]
    }
    return q
  },
  axes = ([x, y, z, w]) => [
    [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
    [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
    [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
  ],
  slerp = (a, b, k) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
    const s = d < 0 ? -1 : 1
    d = Math.min(1, d * s)
    const t = Math.acos(d),
      [u, v] = t < 1e-4 ? [1 - k, k] : [Math.sin((1 - k) * t) / Math.sin(t), Math.sin(k * t) / Math.sin(t)],
      q = a.map((x, i) => x * u + b[i] * v * s),
      l = Math.hypot(...q)
    return q.map((x) => x / l)
  },
  // a place of the hand, in the car
  at = ([o, X, Y, Z], p) => [0, 1, 2].map((k) => o[k] + X[k] * p[0] + Y[k] * p[1] + Z[k] * p[2]),
  // the hand that has this place of it there
  laid = (p, [X, Y, Z], c) => [[0, 1, 2].map((k) => p[k] - X[k] * c[0] - Y[k] * c[1] - Z[k] * c[2]), X, Y, Z],
  between = (A, B, k, turn = k) => [mix(A[0], B[0], k), ...axes(slerp(quat(A), quat(B), turn))]

// ---------------------------------------------------------------- the rim
const LEAN = ([x, y, z]) => [x, y * ct + z * st, z * ct - y * st] // from the wheel's space to the car's, for a direction
// The left hand on it, a degrees above nine o'clock, `lift` metres off it: how it lies, and how it is closed. Between two of the places
// that have been worked out (tools/holds.mjs) it is between both.
const onRim = (a, lift = 0) => {
  let i = 0
  while (i < RIMS.length - 2 && a > RIMS[i + 1].at) i++
  const [A, B] = [RIMS[i], RIMS[i + 1]],
    k = clamp((a - A.at) / (B.at - A.at), 0, 1),
    [X, Y, Z] = axes(slerp(A.q, B.q, k)),
    // off it, that is where neither the palm nor the thumb is: outwards and towards the driver
    off = unit(add(Z, [0.45, 0, 0.9])),
    F = laid(add([-RIM, 0, 0], off, lift), [X, Y, Z], mix(A.c, B.c, k)),
    c = Math.cos(a * RAD),
    s = -Math.sin(a * RAD),
    put = ([x, y, z]) => LEAN([x * c - y * s, x * s + y * c, z])
  // How it leaves the rim: the same way. Low down, where it holds the rim like a fork, it can only be pulled out.
  const fork = ease((-a - 4) / 30),
    out = mix(
      off.map((v) => v * 0.035),
      add(
        Y.map((v) => v * -0.1),
        Z,
        0.008,
      ),
      fork,
    )
  return [[add(HUB, put(F[0])), put(F[1]), put(F[2]), put(F[3])], mix(A.pose, B.pose, k), put(out), fork]
}

// ---------------------------------------------------------------- the arm behind a hand
// Shoulder, elbow and wrist. The elbow hangs where it is comfortable, the forearm turns with the hand as the two bones in it do, and what is
// left over the wrist has to bend. An arm that is too short leans forward first, with its shoulder.
const reach = (F, breath = 0, side = 0) => {
  const [o, X, Y, Z] = F,
    most = (UPPER + FORE) * 0.985
  let S = add(SHOULDER, [0, 0.0016, 0.0007], breath),
    to = sub(o, S),
    far = long(to)
  const lean = clamp(far - 0.4, 0, 0.1) * 0.35 + clamp(far - most, 0, 0.12)
  if (lean > 0) {
    S = add(S, to, lean / far)
    to = sub(o, S)
    far = long(to)
  }
  const grow = Math.max(1, far / most),
    a = UPPER * grow,
    b = FORE * grow,
    u = to.map((v) => v / far),
    x = (a * a - b * b + far * far) / (2 * far),
    h = Math.sqrt(Math.max(0, a * a - x * x)),
    hangs = (down) => add(add(S, u, x), unit(add(down, u, -dot(down, u))), h)
  // It hangs, unless there is the tunnel between the seats, or on the other side the armrest of the door: there it has to be lifted.
  const low = side ? 0.66 : 0.63,
    pole = POLES[side]
  let E = hangs(pole)
  for (let n = 0, up = 0; n < 4; n++) {
    const lack = low - (low - 0.5) * ease((E[0] - 0.1) / 0.08) - E[1]
    if (lack <= 0) break
    up += lack * 9
    E = hangs(add(pole, [0, 1, 0], up))
  }
  const along = unit(sub(o, E)),
    up = unit(sub(S, E)),
    crook = unit(add(up, along, -dot(up, along))),
    // the wrist: what turns the hand's own length into the forearm's
    n = cross(Y, along),
    sin = long(n),
    bend = Math.atan2(sin, dot(Y, along)),
    axis = sin > 1e-6 ? n.map((v) => v / sin) : [0, 0, 1],
    wrist = [dot(axis, X), dot(axis, Y), dot(axis, Z)].map((v) => v * bend),
    // across the forearm at the wrist, towards the thumb
    X1 = turned(X, axis, bend),
    Z1 = cross(X1, along)
  return {
    S,
    E,
    along,
    crook,
    wrist,
    bend,
    X1,
    twist: Math.atan2(dot(crook, Z1), dot(crook, X1)),
    bent: Math.acos(clamp(-dot(up, along), -1, 1)),
    grow,
  }
}
const turned = (v, u, a) => {
  const c = Math.cos(a),
    s = Math.sin(a),
    d = dot(u, v) * (1 - c),
    w = cross(u, v)
  return v.map((x, i) => x * c + w[i] * s + u[i] * d)
}
// How uncomfortable a wrist is, 1 where it hurts. It bends far up and down, and hardly to the sides.
const strain = ({ wrist }) => (wrist[0] / (58 * RAD)) ** 2 + (wrist[2] / (24 * RAD)) ** 2

// Where a hand is thick, for whoever has to know what it bumps into: which finger, which of its joints, and how thick it is there. And where
// there is no finger: a place of the hand.
const PROBES = [0, 1, 2, 3]
    .flatMap((i) => [1, 2, 3].map((k) => [i, FINGERS[i].J[k], FINGERS[i].thick[k] + 0.001]))
    .concat(
      [1, 2, 3].map((k) => [4, FINGERS[4].J[k], FINGERS[4].thick[k] + 0.001]),
      [0, 1, 2, 3].map((i) => [-1, FINGERS[i].J[0], 0.0125]),
      [
        [-1, [0.026, 0.045, -0.009], 0.017],
        [-1, [-0.025, 0.04, -0.006], 0.016],
        [-1, [0, 0.004, -0.002], 0.024],
      ],
    ),
  // how far it is from the rim
  clearOf = ([o, X, Y, Z], places, off) => {
    let d = 9
    for (const [p, r] of places) {
      const x = o[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2] + PAST[0] * off - HUB[0],
        y0 = o[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2] + PAST[1] * off - HUB[1],
        z0 = o[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2] + PAST[2] * off - HUB[2],
        y = y0 * ct - z0 * st,
        z = y0 * st + z0 * ct
      d = Math.min(d, Math.hypot(Math.hypot(x, y) - RIM, z) - r - 0.0147)
    }
    return d
  },
  PAST = unit([-0.82, 0.16, 0.55]) // the way round the left side of the wheel
// On its way a hand keeps so far off the rim, whatever else it does.
const past = (F, pose, keep) => {
  if (keep < -0.03) return 0
  const places = PROBES.map(([i, p, r]) => [i < 0 ? p : carry(p.slice(), i, 1, 1, 1, pose), r]),
    // the forearm as well
    arm = reach(F),
    back = [0.05, 0.1, 0.15, 0.2].map((l) => [[1, 2, 3].map((k) => -l * dot(arm.along, F[k])), 0.034 + l * 0.09])
  places.push(...back)
  let off = 0
  for (let n = 0; n < 9; n++) {
    const d = clearOf(F, places, off)
    if (d >= keep - 0.0002) break
    off += (keep - d) * 1.25
  }
  return off
}

// A hand that holds something at p gives way until its wrist is comfortable: it turns round what it holds.
const give = (F, p) => {
  const more = (v, most) => v - clamp(v, -most, most)
  for (let n = 0; n < 3; n++) {
    const { wrist } = reach(F),
      [o, X, Y, Z] = F,
      v = [0, 1, 2].map((k) => X[k] * more(wrist[0], 46 * RAD) + Z[k] * more(wrist[2], 14 * RAD)),
      a = long(v)
    if (a < 0.002) break
    const u = v.map((x) => x / a),
      t = (q) => turned(q, u, a * 0.85)
    F = [add(p, t(sub(o, p))), t(X), t(Y), t(Z)]
  }
  return F
}

// ---------------------------------------------------------------- other things a hand does
// The tips of thumb and first finger, and what lies between them, in each pose.
const tipOf = (pose, i = 0) => {
    const { J, dir, dirs, thick } = FINGERS[i]
    return carry(add(J[3], dirs ? dirs[2] : dir, thick[3] * (i ? 0.4 : 0.6)), i, 1, 1, 1, pose)
  },
  THIN = 0.008, // what lies between them, as thick as this and as thick as that
  THICK = 0.038,
  TIP = tipOf(POSES.point),
  AXIS = [0, -0.302, -0.953], // of the dials: into the dashboard
  KNUCKLE = [0.026, 0.084, 0],
  OPEN = POSES.rest.map((v, i) => (i < 16 && i % 4 < 3 ? v * 0.42 : v * 0.7)),
  // The fingers let go. The thumb stays where it is: it lies along the rim, and would only relax right through it.
  // flat: 1 if they have to be quite straight.
  opened = (pose, k, flat = 0) => pose.map((v, i) => (i < 16 ? lerp(v, OPEN[i] * (i % 4 < 3 ? 1 - flat : 1), k) : v)),
  // the knob, turned with its lever by w (an axis, as long as the angle)
  knobAt = (w) => {
    const a = Math.hypot(...w),
      d = sub(STICK.knob, STICK.foot)
    return add(STICK.foot, a > 1e-6 ? turned(d, unit(w), a) : d)
  }
const onKnob = (() => {
  // turned about the lever to where the wrist is straight
  let best = axes(KNOB_HOLD.q),
    least = 1e9
  for (let y = -50; y <= 60; y += 5) {
    const X = axes(KNOB_HOLD.q).map((v) => turned(v, [0, 1, 0], y * RAD)),
      c = strain(reach(laid(STICK.knob, X, KNOB_HOLD.c))) + (y / 160) ** 2
    if (c < least) [least, best] = [c, X]
  }
  return (w, lift) => laid(knobAt(w), best, add(KNOB_HOLD.c, [0, 0, -lift]))
})()

// the hand on the leg, while the other one has nothing for it to do
const LAP = (() => {
  const y = unit([-0.13, -0.035, -1]),
    z = unit(add([0.16, 1, 0], y, -dot([0.16, 1, 0], y)))
  return [[0.272, 0.668, 0.0], cross(y, z), y, z]
})()

const ROUGH = 0.0058 // how large the cubes are that the hands are made with for the road; close to them they are 3.3 mm
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-5)

export class Arms {
  // What of it is drawn. whole: is the jacket in the picture? dots: how many of them a metre has, at the wheel. few: whether there is only time for few
  // exposures. While driving the thin version does for everybody: it is less than half a dot off.
  show(mesh, whole, dots, few = false) {
    const [body, fine, rest, least] = this.parts,
      close = whole || dots * ROUGH > 4
    draw(mesh, [
      [body, whole ? 1 : 0],
      ...(close && !few
        ? [
            [fine, 1],
            [rest, 1],
          ]
        : [[least, 1]]),
    ])
  }
  constructor() {
    this.table = new Float32Array(WIDE * HIGH * 4)
    this.tex = new THREE.DataTexture(this.table, WIDE, HIGH, THREE.RGBAFormat, THREE.FloatType)
    this.tex.needsUpdate = true
    Object.assign(this, body()) // geo; where in it its four `parts` lie; and a few points of whoever `sits` there
    this.grips = new Grips(
      RIM,
      HOME,
      SPOKES.map((a) => a / RAD),
    )
    // k: how far the left hand is on its way from the wheel to something else; twist, near, point: as `step` gets them, only smoother
    Object.assign(this, {
      k: 0,
      twist: 0,
      near: 0,
      point: 0,
      wide: 0.012,
      late: 0,
      stay: 0,
      off: 0,
      bones: null,
      gear: null,
      went: null,
      turn: 0,
      t: 0,
    })
    this.fidget = { seed: 7, next: 6, side: 0, t: 9 }
    this.step(0, 0)
  }
  // The left hand at a thing. Pressing and pointing it comes from the driver's side, from below, with its back up. A dial or a key it takes
  // on edge, the thumb up, from the other side: so one sees what is between its finger and its thumb, and past the wheel there is no other
  // way anyway. It turns round the axis the dials have.
  atThing(p, twist, off) {
    const ahead = unit(this.way.map((v) => -v)),
      top = mix([0.45, 1, 0.35], [-1, 0.42, 0.1], ease(-this.way[0] / 0.05)),
      [y, z] = [ahead, unit(add(top, ahead, -dot(top, ahead)))].map((v) => turned(v, AXIS, twist))
    // where that is in the hand: between the tips of thumb and first finger, or at the tip of the finger
    const pose = this.taking,
      bite = mix(mix(tipOf(pose), tipOf(pose, 4), 0.5), TIP, this.point)
    return give(laid(add(p, y, -off), [cross(y, z), y, z], bite), p)
  }
  // finger and thumb as far apart as what they take is thick
  get taking() {
    return mix(POSES.pinch, POSES.wide, clamp((this.wide - THIN) / (THICK - THIN), 0, 1))
  }
  // One moment later. wheel: how far it is turned, in radians, against the clock.
  // reach: null, or where the left hand should be: { at, twist: how far it has turned what it holds, near: 1 touching it and 0 just above it,
  // from: which way it comes, point: 1 if it only points there or presses, wide: how thick it is }, or { rest: true } for the leg.
  // tape: instead of that, exactly where its wrist is and which way it lies, with a cassette on it. gear: the one the gearbox is in, or null
  // when it changes by itself. lever: how the gear lever leans now.
  step(dt, wheel, { reach: goal = null, tape = null, gear = null, lever = [0, 0, 0] } = {}) {
    this.t += dt
    // hands and eyes don't see a rim turn faster than this
    this.turn += clamp(wheel - this.turn, -13 * dt, 13 * dt)
    if (!dt) this.turn = wheel
    // ---- does a gear have to be changed?
    if (gear === null) this.gear = this.went = null
    else {
      if (this.went !== null && gear !== this.went) this.stay = STAY
      else if (this.went === null) this.gear = gear
      this.went = gear
    }
    const thing = tape ? 'tape' : goal?.rest ? 'lap' : goal ? 'thing' : null,
      want = thing || (this.stay > 0 ? 'lever' : null)
    // whoever has something else in that hand changes gear without anybody looking
    if (thing) {
      this.stay = 0
      if (gear !== null) this.gear = gear
    }
    if (want && this.what && want !== this.what && this.k > 0.05) Object.assign(this, { was: this.last, late: 1 })
    if (want) this.what = want
    this.k = clamp(this.k + (want ? dt / (this.what === 'lever' ? SHIFT : GO) : -dt / (this.what === 'lever' ? SHIFT * 1.25 : BACK)), 0, 1)
    if (!this.k) this.what = null
    this.late = Math.max(0, this.late - dt / 0.26)
    if (this.what === 'lever' && this.k >= 1) {
      // the lever only moves once there is a hand on it
      if (this.stay < STAY - 0.05) this.gear = gear
      this.stay = Math.max(0, this.stay - dt)
    }
    // ---- what is reached for moves on smoothly
    if (goal && !goal.rest) {
      const { at: p, twist = 0, near = 0, point = 0, wide = 0.012, from = point ? [0.13, -0.055, 0.16] : [-0.055, -0.1, 0.13] } = goal,
        fresh = !this.at || this.k < 0.05,
        go = (v, to, q) => (fresh ? to : v + (to - v) * Math.min(1, dt * q))
      this.way = (fresh ? from : this.way).map((v, i) => go(v, from[i], 9))
      this.at = (fresh ? p : this.at).map((v, i) => go(v, p[i], 9))
      this.twist = go(this.twist, twist, 14)
      this.near = go(this.near, near, 12)
      this.point = go(this.point, point, 11)
      this.wide = go(this.wide, wide, 11)
    }
    if (tape) this.held = tape
    // ---- the hands on the rim
    this.idle(dt)
    this.grips.step(this.turn, dt, [this.k, 0])
    const T = this.table,
      old = T.slice(),
      breath = Math.sin(this.t * 1.55)
    for (const side of [0, 1]) {
      const { a, loose, lift, passing } = this.grips.where(side),
        tap = this.fidget.side === side ? this.fidget : null
      let [F, pose, out, fork] = onRim(a, lift)
      pose = opened(pose, Math.max(loose, passing * 0.92))
      if (tap && !loose) this.taps(pose, tap)
      let k = 0
      if (!side && !this.k) {
        this.off *= Math.max(0, 1 - dt * 30)
        F[0] = add(F[0], PAST, this.off)
      }
      if (!side && this.k > 0) {
        // The fingers open before the hand leaves the rim. It goes towards the driver and round the outside, and closes once it is there.
        k = this.k
        const [to, end] = this.target(lever),
          off = [add(F[0], out, ease((k - 0.06) / (0.24 + 0.2 * fork))), F[1], F[2], F[3]],
          s = ease((k - 0.1 - 0.12 * fork) / (0.9 - 0.12 * fork)),
          bow = 6.75 * s * (1 - s) ** 2 * 0.055
        F = k < 1 ? between(off, to, s, ease((k - 0.2) / 0.7)) : to
        if (k < 1) F[0] = add(F[0], [-0.25, 0.35, 0.9], bow)
        const thumb = ease((k - 0.25) / 0.55),
          rest = ease((k - 0.55) / 0.42)
        pose = opened(pose, ease(k / 0.22), 0.95 * fork).map((v, i) => lerp(v, end[i], i < 16 ? rest : thumb))
        // and it keeps off the rim, without starting
        this.off += (past(F, pose, 0.005 - 0.04 * (1 - ease(k / 0.3)) - 0.04 * ease((k - 0.86) / 0.14)) - this.off) * Math.min(1, dt * 45)
        F[0] = add(F[0], PAST, this.off)
        this.last = [F, pose]
      }
      const arm = reach(F, breath * (side ? 1 : 0.9), side)
      this.write(side, F, pose, arm)
      const holds = (1 - ease(k / 0.2)) * (1 - 0.8 * Math.max(loose, passing))
      T.set([side ? a * RAD : Math.PI - a * RAD, holds, 0, 0], (4 * WIDE + 1 + side) * 4)
      if (side) this.right = { F, arm }
      else {
        this.left = { F, arm }
        // what throws a shadow on the paper: from the tip of the finger to the knuckle, the wrist and the elbow, and how thick it is there
        this.bones =
          k > 0.4 && this.what === 'thing'
            ? [
                [...at(F, tipOf(pose)), 0.0075],
                [...at(F, KNUCKLE), 0.0115],
                [...at(F, [0, -0.02, 0]), 0.034],
                [...arm.E, 0.05],
              ]
            : null
      }
    }
    T[4 * WIDE * 4] = this.turn
    if (!same(old, T)) this.tex.needsUpdate = true
  }
  // where the left hand is on its way to, and how it is closed there
  target(lever) {
    let F, pose
    if (this.what === 'tape') [F, pose] = [this.held, POSES.hold]
    else if (this.what === 'lap') [F, pose] = [LAP, POSES.rest]
    else if (this.what === 'lever') [F, pose] = [onKnob(lever, 0.012 * (1 - ease((this.k - 0.8) / 0.2))), KNOB_HOLD.pose]
    else {
      const knob = long(sub(this.at, STICK.knob)) < 0.03
      F = knob ? onKnob(lever, 0.012 * (1 - this.near)) : this.atThing(this.at, this.twist, 0.012 * (1 - this.near))
      pose = knob ? KNOB_HOLD.pose : mix(this.taking, POSES.point, this.point)
    }
    if (this.late && this.was) {
      const k = ease(this.late)
      F = between(F, this.was[0], k)
      pose = mix(pose, this.was[1], k)
    }
    return [F, pose]
  }
  // Nobody holds on to a wheel without moving at all. Every now and then, on a straight, a finger taps on it or a hand takes a new hold.
  idle(dt) {
    const f = this.fidget,
      calm = Math.abs(this.turn) < 0.2 && Math.abs(this.grips.speed) < 25
    f.t += dt
    if ((f.next -= calm ? dt : 0) > 0) return
    const dice = () => (f.seed = (f.seed * 16807) % 2147483647) / 2147483647
    f.next = 7 + 15 * dice()
    f.side = dice() < 0.5 ? 0 : 1
    if (dice() < 0.5) Object.assign(f, { t: 0, kind: dice() < 0.6 ? 'taps' : 'wave' })
    else if (this.grips.one.every((o) => o.u >= 1) && !this.k) this.grips.move(f.side, HOME + (dice() - 0.5) * 16, this.turn, 0.5)
  }
  taps(pose, { t, kind }) {
    const up = (i, a) => {
      pose[i * 4] -= 0.3 * a
      pose[i * 4 + 1] -= 0.55 * a
      pose[i * 4 + 2] -= 0.25 * a
    }
    if (kind === 'taps' && t < 1.1)
      for (let n = 0; n < 3; n++) up(0, ease((t - n * 0.34) / 0.12) * (1 - ease((t - n * 0.34 - 0.13) / 0.09)))
    if (kind === 'wave' && t < 1.4)
      for (let i = 0; i < 4; i++) up(3 - i, 0.8 * ease((t - i * 0.12) / 0.18) * (1 - ease((t - i * 0.12 - 0.3) / 0.25)))
  }
  write(side, [o, X, Y, Z], pose, arm) {
    const T = this.table,
      put = (c, r, v, w = 0) => T.set([v[0], v[1], v[2], w], ((side * 2 + r) * WIDE + c) * 4)
    put(0, 0, o)
    put(1, 0, X)
    put(2, 0, Y)
    put(3, 0, Z)
    for (let i = 0; i < 4; i++) T.set(pose.slice(i * 4, i * 4 + 4), (side * 2 * WIDE + 4 + i) * 4)
    put(0, 1, pose.slice(16, 19), pose[19])
    put(1, 1, [pose[20], 0, 0])
    put(2, 1, arm.wrist)
    put(3, 1, arm.along, arm.twist)
    put(4, 1, arm.crook, arm.bent)
    // the further it reaches the more of the wrist looks out of the sleeve
    put(5, 1, arm.X1, 0.027 + 0.02 * ease((1.5 - arm.bent) / 1.3))
  }
}

// ---------------------------------------------------------------- all of it as one body
function body() {
  const g = wheel(new Geo()),
    cut = [g.i.length, g.z.length]
  driver(g)
  cut.push(g.i.length, g.z.length)
  // The sleeves: how far along and how far round is all a point of them knows. Finer where the cloth has much to do.
  const rows = [-0.007, -0.003, 0, 0.0012, 0.003]
  for (let q = 0.008; q < KNIT - 0.003; q += 0.006) rows.push(q)
  rows.push(KNIT - 0.0015, KNIT)
  for (
    let e = 0.0015;
    KNIT + e < FAR;
    e += e < 0.008 ? 0.0016 : e < 0.09 ? 0.0036 : e < 0.13 ? 0.006 : e < 0.31 ? 0.0052 : e < 0.46 ? 0.0085 : 0.006
  )
    rows.push(KNIT + e)
  rows.push(FAR)
  const ROUND = 48,
    sleeve = [], // the same with a third of the rows, and a third of the corners in each
    main = rows.map((q, i, l) => i === 0 || i === l.length - 1 || q === KNIT || i % 3 === 0)
  for (const side of [0, 1]) {
    let above = -1
    rows.forEach((q, i) => {
      const from = g.z.length
      for (let j = 0; j <= ROUND; j++) {
        const v = (j / ROUND) * Math.PI * 2,
          k = g.vert([0, 0, 0], [0, 1, 0], [q, v], [q < KNIT ? 103 : 102, 3 + side, 0, 0], [q, v, 0], 1)
        if (i && j) g.i.push(k - ROUND - 2, k - ROUND - 1, k, k - ROUND - 2, k, k - 1)
      }
      if (!main[i]) return
      if (above >= 0)
        for (let j = 0; j < ROUND; j += 3) sleeve.push(above + j, above + j + 3, from + j + 3, above + j, from + j + 3, from + j)
      above = from
    })
  }
  // And the hands, both of them the same one: which it is stands in dat, and the table does the rest. Each of them twice, once with larger cubes for
  // whoever sees them from as far away as while driving: a camcorder doesn't show more than that.
  const m = skin(),
    c = skin(ROUGH),
    n = g.z.length,
    all = n + 2 * (m.count + c.count),
    geo = new THREE.BufferGeometry(),
    each = (f) => {
      for (const side of [0, 1]) {
        f(m, side, n + side * m.count)
        f(c, side, n + 2 * m.count + side * c.count)
      }
    },
    put = (name, size, own, hand) => {
      const a = new Float32Array(all * size)
      if (own) a.set(own)
      each((q, side, from) => a.set(hand(q, side), from * size))
      geo.setAttribute(name, new THREE.BufferAttribute(a, size))
    }
  put('position', 3, g.p, (q) => q.P)
  put('normal', 3, g.n, (q) => q.N)
  put('uv', 2, g.u, () => [])
  put('dat', 4, g.d, (q, side) => {
    const d = new Float32Array(q.count * 4)
    for (let i = 0; i < q.count; i++) d.set([100, 1 + side, q.who[i], 0], i * 4)
    return d
  })
  put('col', 3, g.c, (q) => q.P)
  put('zone', 1, g.z, (q) => q.A)
  put('bone', 4, null, (q) => q.W)
  put('kin', 4, null, (q) => q.B)
  // First whoever the arms belong to, then the fine hands, then the wheel and the sleeves. And at the end the wheel, the sleeves and the rough hands with a
  // third of the triangles (thin.js).
  const fine = [],
    rough = []
  each((q, side, from) => {
    const list = q === m ? fine : rough
    for (const v of q.I) list.push(v + from)
  })
  const A = ['position', 'normal', 'dat'].map((k) => geo.attributes[k].array),
    parts = [
      g.i.slice(cut[0], cut[2]),
      fine,
      [...g.i.slice(0, cut[0]), ...g.i.slice(cut[2])],
      [...thin(...A, g.i, 0.005, { to: cut[0] }), ...sleeve, ...thin(...A, rough, 0.008)],
    ]
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(parts.flat()), 1))
  const some = []
  for (let k = cut[1]; k < cut[3]; k += 97) some.push(g.p.slice(k * 3, k * 3 + 3))
  let at = 0
  return { geo, parts: parts.map((q) => [(at += q.length) - q.length, q.length]), sits: some }
}
