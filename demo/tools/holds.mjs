// How the driver holds things: works it out and writes it down in src/holds.js.  node tools/holds.mjs
//
// A thing is a distance: from any place to its surface, less than nothing inside. The palm is laid on it, then every finger closes, joint
// by joint, until its skin touches, and the thumb settles along it. That takes a few seconds, so it is done here and not while loading.
// Run it again after a change to the hand (src/hands.js) or to the rim (src/cabin.js).
import fs from 'node:fs'
import { skin, FINGERS, follow, carry, add, sub, dot, cross, unit, long } from '../src/hands.js'

const RAD = Math.PI / 180,
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  m = skin(),
  MOST = [88, 108, 70].map((v) => v * RAD) // as far as a finger bends
// the skin of each finger, of the thumb and of the palm; only what looks at the thing
const part = Array.from({ length: 6 }, () => [])
for (let i = 0; i < m.count; i++) {
  const w0 = m.W[i * 4]
  if (m.P[i * 3 + 1] < 0.005) continue
  if (m.who[i] === 4) part[w0 > 0.6 ? 4 : 5].push(i)
  else part[w0 > 0.5 ? m.who[i] : 5].push(i)
}
const joint = (i) => (m.W[i * 4 + 2] > 0.5 ? 2 : m.W[i * 4 + 1] > 0.5 ? 1 : 0)

// ---------------------------------------------------------------- things
const ellipse = (x, y, a, b) => {
  const px = Math.abs(x),
    py = Math.abs(y)
  let tx = 0.7071,
    ty = 0.7071
  for (let i = 0; i < 3; i++) {
    const ex = ((a * a - b * b) * tx ** 3) / a,
      ey = ((b * b - a * a) * ty ** 3) / b,
      qx = px - ex,
      qy = py - ey,
      k = Math.hypot(a * tx - ex, b * ty - ey) / (Math.hypot(qx, qy) || 1e-9)
    tx = clamp((qx * k + ex) / a, 0, 1)
    ty = clamp((qy * k + ey) / b, 0, 1)
    const l = Math.hypot(tx, ty) || 1
    tx /= l
    ty /= l
  }
  const d = Math.hypot(px - a * tx, py - b * ty)
  return (px / a) ** 2 + (py / b) ** 2 < 1 ? -d : d
}
// a rim round z: how wide it is, and its section
export const ring = (R, a, b) => (x, y, z) => ellipse(Math.hypot(x, y) - R, z, a, b)
// a knob on a stick that goes down
export const knob = (r, stick) => (x, y, z) =>
  Math.min(Math.hypot(x, y, z) - r, y > 0 ? Math.hypot(x, y, z) - stick : Math.hypot(x, z) - stick)

// ---------------------------------------------------------------- the solver
export class Hold {
  constructor(thing) {
    Object.assign(this, { thing, pose: new Float64Array(21), at: null })
  }
  far([x, y, z]) {
    const [o, X, Y, Z] = this.at
    return this.thing(...[0, 1, 2].map((k) => o[k] + X[k] * x + Y[k] * y + Z[k] * z))
  }
  // how close the skin of a finger is, for each of its three bones
  least(f, skip = 1) {
    const d = [9, 9, 9]
    for (let n = 0; n < part[f].length; n += skip) {
      const i = part[f][n],
        k = joint(i),
        q = this.far(follow(m, i, this.pose))
      if (q < d[k]) d[k] = q
    }
    return d
  }
  // The palm on a bar. at: a place in the middle of it; up: along it, to where the thumb goes; out: from the bar to the back of the hand;
  // tilt: how far the fingers point up along it; along: how far from the wrist it crosses the palm
  place(at, up, out, tilt, along = 0.078, across = 0, press = 0.0009) {
    const z = unit(out),
      x0 = unit(
        sub(
          up,
          z.map((v) => v * dot(up, z)),
        ),
      ),
      y0 = cross(z, x0),
      c = Math.cos(tilt),
      s = Math.sin(tilt),
      x = add(
        x0.map((v) => v * c),
        y0,
        -s,
      ),
      y = add(
        y0.map((v) => v * c),
        x0,
        s,
      ),
      put = (h) => (this.at = [add(add(add(at, x, -across), y, -along), z, h), x, y, z]),
      palm = (h) => {
        put(h)
        let d = 9
        for (const i of part[5]) d = Math.min(d, this.far([m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2]]))
        for (let f = 0; f < 4; f++)
          for (const i of part[f]) if (m.W[i * 4] < 0.75) d = Math.min(d, this.far([m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2]]))
        return d
      }
    let lo = 0.004,
      hi = 0.09
    for (let i = 0; i < 16; i++) {
      const q = (lo + hi) / 2
      if (palm(q) > -press) hi = q
      else lo = q
    }
    put(hi)
    return this
  }
  // All joints of a finger bend together, as they do by themselves. Where a part of it touches, that part stays and the rest goes on.
  fingers({ press = 0.0007, ratio = [0.72, 1.1, 0.62], from = [4, 10, 5], splay = [0, 0, 0, 0], most = MOST, snug = true } = {}) {
    for (let f = 0; f < 4; f++) {
      const a = from.map((v) => v * RAD),
        set = (b) => b.forEach((v, k) => (this.pose[f * 4 + k] = v))
      let first = 0
      this.pose[f * 4 + 3] = splay[f] * RAD
      const go = (t) => {
          const b = a.map((v, k) => (k < first ? v : Math.min(most[k], v + t * ratio[k])))
          set(b)
          return b
        },
        touched = (t) => {
          go(t)
          return this.least(f).findIndex((d) => d < -press)
        }
      for (let guard = 0; first < 3 && guard < 200; guard++) {
        const step = 4 * RAD,
          hit = touched(step)
        if (hit < 0) {
          const b = go(step)
          if (b.every((v, k) => v <= a[k] + 1e-6)) break
          b.forEach((v, k) => (a[k] = v))
          continue
        }
        let lo = 0,
          hi = step,
          who = hit
        for (let i = 0; i < 7; i++) {
          const q = (lo + hi) / 2,
            h = touched(q)
          if (h < 0) lo = q
          else [hi, who] = [q, h]
        }
        go(lo).forEach((v, k) => (a[k] = v))
        first = Math.max(first, who) + 1
      }
      set(a)
      if (snug) this.settle(f, a, press)
    }
    return this
  }
  // Closed like that, a finger often touches with its tip alone. This lets it lie against the thing with all of its bones, as far as it can.
  settle(f, a, press) {
    const most = MOST,
      cost = (b) => {
        b.forEach((v, k) => (this.pose[f * 4 + k] = v))
        const d = this.least(f, 2).map((v) => v * 1000 + press * 1000)
        let c = 0
        d.forEach((v, k) => (c += v < 0 ? 6 * v * v : [0.5, 0.8, 1][k] * v * v))
        // the last joint goes along with the one before it, and nothing bends the wrong way
        c += 14 * (b[2] - 0.62 * b[1]) ** 2 + 2.5 * (b[1] - 1.35 * b[0]) ** 2
        b.forEach((v, k) => (c += 900 * (Math.max(0, 0.05 - v) + Math.max(0, v - most[k])) ** 2))
        return c
      }
    let c = cost(a)
    for (let step = 0.16; step > 0.003; step *= 0.6)
      for (let round = 0; round < 8; round++) {
        let moved = false
        for (const way of [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
          [1, -1, 0],
          [0, 1, -1],
          [1, -1, 1],
        ])
          for (const s of [step, -step]) {
            const b = a.map((v, k) => v + way[k] * s),
              n = cost(b)
            if (n < c - 1e-6) {
              c = n
              b.forEach((v, k) => (a[k] = v))
              moved = true
              break
            }
          }
        if (!moved) break
      }
    cost(a)
  }
  // The thumb: its ball on the thing, pointing `along`, on the side that looks to `side`.
  thumb(along, side, { wa = 60, ws = 45, we = 9, tip = true } = {}) {
    const [, X, Y, Z] = this.at,
      local = (v) => [dot(v, X), dot(v, Y), dot(v, Z)],
      dir = unit(local(along)),
      face = unit(local(side)),
      { J, dirs } = FINGERS[4],
      put = (p) => p.forEach((v, k) => (this.pose[16 + k] = v))
    const cost = (p, skip) => {
      put(p)
      let deep = 0,
        d1 = 9,
        d2 = 9
      for (let n = 0; n < part[4].length; n += skip) {
        const i = part[4][n],
          d = this.far(follow(m, i, this.pose)),
          k = joint(i)
        if (d < 0) deep += (d * 1000) ** 2 * skip
        if (k === 2) d2 = Math.min(d2, d)
        else if (k === 1) d1 = Math.min(d1, d)
      }
      const A = this.bone(1),
        B = this.bone(2),
        t = unit(sub(B, A)),
        mid = A.map((v, k) => (v + B[k]) / 2),
        h = 0.002,
        f0 = this.far(mid),
        g = unit([0, 1, 2].map((k) => this.far(mid.map((v, q) => v + (q === k ? h : 0))) - f0)),
        over = (v, a, b) => Math.max(0, a - v) + Math.max(0, v - b),
        l = Math.hypot(p[0], p[1], p[2])
      return (
        deep * 0.5 +
        (tip ? 0.8 * (d2 * 1000 + 0.3) ** 2 : 0) +
        0.12 * Math.max(0, d1 * 1000 - 1) ** 2 +
        wa * (1 - dot(t, dir)) +
        ws * (1 - dot(g, face)) +
        we * (l * l + 0.6 * (p[3] - 0.15) ** 2 + 0.6 * (p[4] - 0.2) ** 2) +
        400 * (over(p[3], -0.12, 0.95) + over(p[4], -0.25, 1.2) + Math.max(0, l - 0.95))
      )
    }
    const settle = (p, c, from, to, skip) => {
      for (let step = from; step > to; step *= 0.6)
        for (let round = 0; round < 6; round++) {
          let moved = false
          for (let k = 0; k < 5; k++)
            for (const s of [step, -step]) {
              p[k] += s
              const n = cost(p, skip)
              if (n < c - 1e-6) {
                c = n
                moved = true
                break
              }
              p[k] -= s
            }
          if (!moved) break
        }
      return c
    }
    let best = null,
      least = 1e18
    for (const p of [
      [0, 0, 0, 0.1, 0.1],
      [0.5, 0, 0, 0.1, 0.1],
      [0, 0.45, 0.2, 0.1, 0.1],
      [0, -0.45, -0.2, 0.1, 0.1],
      [-0.4, 0, 0.3, 0.1, 0.1],
    ]) {
      const c = settle(p, cost(p, 4), 0.24, 0.006, 4)
      if (c < least) [least, best] = [c, p.slice()]
    }
    settle(best, cost(best, 1), 0.05, 0.002, 1)
    put(best)
    this.cost = cost(best, 1)
    return this
  }
  // where the last bone of the thumb begins (1) and ends (2)
  bone(which) {
    const { J, dirs } = FINGERS[4],
      q = which === 1 ? J[2] : add(J[3], dirs[2], 0.004)
    return carry(q.slice(), 4, 1, 1, 1, this.pose)
  }
  measure() {
    const tips = [0, 1, 2, 3, 4].map((f) => this.least(f).map((d) => d * 1000))
    let palm = 9
    for (const i of part[5]) palm = Math.min(palm, this.far(follow(m, i, this.pose)))
    return { palm: palm * 1000, tips }
  }
}
// ---------------------------------------------------------------- what is held
// How a hand lies on the rim depends on where it is, because the arm comes from below and the wheel leans back: for each place, in degrees
// above a quarter to three, how far the back of the hand is turned from outwards towards the driver, and how much the fingers point along
// the rim. These keep the wrist as straight as it gets, without the fingers losing their hold. A hand is always between two of them: it
// rolls on round the rim while the wheel carries it.
export const WAYS = [
  [-62, -40, 2],
  [-42, -37, 14],
  [-22, -31, 28],
  [-2, -18, 39],
  [18, 5, 43],
  [38, 30, 43],
  [58, 48, 41],
  [82, 57, 31],
]
// the left hand on the rim at nine o'clock, in the space of the wheel: x to the right, y up, z towards the driver
export const onRim = (R, a, b, [, roll, tilt]) => {
  const c = Math.cos(roll * RAD),
    s = Math.sin(roll * RAD)
  return new Hold(ring(R, a, b))
    .place([-R, 0, 0], [0, 1, 0], [-c, 0, s], tilt * RAD)
    .fingers({ splay: [-5, 0, 4.5, 9.5] })
    .thumb([0, 1, 0], [0.45, 0, 0.9])
}
// the left hand on the knob of the gear lever, from above and a little behind, in the space of the car
export const onKnob = (r, stick = 0.006) =>
  new Hold(knob(r, stick))
    .place([0, 0, 0], [0.8, 0.0, -0.6], [-0.12, 0.93, 0.34], 0, 0.066, -0.002)
    .fingers({ splay: [-1, 0, 2, 5], most: [70, 80, 50].map((v) => v * RAD) })
    .thumb([0.25, -0.5, -0.82], [0.95, 0.1, 0.1], { wa: 14, ws: 26 })
// ---- and what only needs a look of its own: bends in degrees, how far aside, and the thumb
const posture = (bend, splay, thumb) => {
  const p = new Float64Array(21)
  bend.forEach((b, f) => b.forEach((v, k) => (p[f * 4 + k] = v * RAD)))
  splay.forEach((v, f) => (p[f * 4 + 3] = v * RAD))
  thumb.forEach((v, k) => (p[16 + k] = v))
  return p
}
// The tips of thumb and first finger at both sides of something, so far apart: the thumb goes to where the finger is.
const pinch = (bend, splay, wide) => {
  const h = new Hold(() => 1)
  h.at = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]
  h.pose = posture(bend, splay, [0, 0, 0, 0.1, 0.1])
  const { J, dir, thick } = FINGERS[0],
    // the ball of the first finger, and which way it looks
    ball = (z) => carry(add(add(J[3], dir, -0.004), [0, 0, z]), 0, 1, 1, 1, h.pose),
    f0 = ball(-thick[3]),
    look = unit(sub(f0, ball(0))),
    want = add(f0, look, wide),
    T = FINGERS[4],
    down = unit(cross(T.axis, T.dir)),
    thumb = (z) => carry(add(add(T.J[3], T.dirs[2], -0.005), down, z), 4, 1, 1, 1, h.pose),
    cost = (p) => {
      p.forEach((v, k) => (h.pose[16 + k] = v))
      const q = thumb(T.thick[3]),
        out = unit(sub(q, thumb(0)))
      return (
        (long(sub(q, want)) * 1000) ** 2 +
        14 * (1 + dot(out, look)) +
        0.8 * (p[0] ** 2 + p[1] ** 2 + p[2] ** 2) +
        4 * ((p[3] - 0.35) ** 2 + (p[4] - 0.3) ** 2) +
        400 * (Math.max(0, -0.1 - p[3]) + Math.max(0, p[3] - 0.95) + Math.max(0, -0.2 - p[4]) + Math.max(0, p[4] - 1.2))
      )
    }
  let best = null,
    least = 1e9
  for (const p of [
    [0, 0, 0, 0.3, 0.3],
    [0.4, 0.3, 0, 0.3, 0.3],
    [0, 0.6, 0.3, 0.3, 0.3],
    [-0.4, 0.6, 0, 0.3, 0.3],
  ]) {
    let c = cost(p)
    for (let step = 0.3; step > 0.001; step *= 0.65)
      for (let round = 0; round < 12; round++) {
        let moved = false
        for (let k = 0; k < 5; k++)
          for (const s of [step, -step]) {
            p[k] += s
            const n = cost(p)
            if (n < c - 1e-7) {
              c = n
              moved = true
              break
            }
            p[k] -= s
          }
        if (!moved) break
      }
    if (c < least) [least, best] = [c, p.slice()]
  }
  cost(best)
  const q = thumb(T.thick[3])
  return { pose: h.pose, bite: f0.map((v, k) => (v + q[k]) / 2), apart: long(sub(f0, q)), cost: least }
}
export const OTHERS = {
  // finger and thumb at something thin, the others half closed behind them; and the same at a big dial
  pinch: () =>
    pinch(
      [
        [47, 40, 14],
        [57, 52, 26],
        [64, 62, 30],
        [68, 64, 34],
      ],
      [-2, 0, 3, 7],
      0.008,
    ),
  wide: () =>
    pinch(
      [
        [36, 33, 10],
        [52, 50, 26],
        [61, 60, 30],
        [66, 63, 34],
      ],
      [-1, 0, 3, 7],
      0.038,
    ),
  // the first finger alone: to press a switch, and to point at a place on the map
  point: () => ({
    pose: posture(
      [
        [14, 20, 10],
        [66, 84, 44],
        [76, 88, 48],
        [82, 84, 46],
      ],
      [0, 0, 3.5, 8],
      [0.05, 0.95, 0.25, 0.5, 0.55],
    ),
  }),
  // flat on its fingers, the thumb over its edge: the cassette, where cassette.js has it in the hand
  hold: () => {
    const h = new Hold((x, y, z) => {
      const q = [Math.abs(x - 0.012) - 0.0302, Math.abs(y - 0.1245) - 0.0465, Math.abs(z + 0.0275) - 0.0065]
      return long(q.map((v) => Math.max(0, v))) + Math.min(0, Math.max(...q)) - 0.001
    })
    h.at = [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ]
    h.fingers({ from: [0, 1, 1], ratio: [0.6, 1, 0.7], splay: [-2, 0, 2.5, 6], most: [30, 30, 20].map((v) => v * RAD), press: 0.0004 })
    h.thumb([-0.25, 1, 0], [0, 0, -1], { wa: 20, ws: 60, we: 3 })
    return { pose: h.pose, tell: h.measure().tips }
  },
  // doing nothing
  rest: () => ({
    pose: posture(
      [
        [22, 30, 14],
        [27, 34, 16],
        [31, 37, 18],
        [34, 38, 20],
      ],
      [-3, 0, 2.5, 6],
      [0.02, 0.32, 0.08, 0.2, 0.28],
    ),
  }),
}
export { m as mesh, part }

if (process.argv[1] && process.argv[1].endsWith('holds.mjs')) {
  const { SECTION, RIM, KNOB } = await import('../src/wheel.js'),
    n = (v, d = 4) => +v.toFixed(d) || 0,
    list = (a, d) => '[' + [...a].map((v) => n(v, d)).join(', ') + ']',
    // how a hand lies: a quarter turn and the rest of it as one number of four parts
    turn = ([, X, Y, Z]) => {
      const t = X[0] + Y[1] + Z[2],
        q = [0, 0, 0, 0]
      if (t > 0) {
        const s = 0.5 / Math.sqrt(t + 1)
        q.splice(0, 4, (Y[2] - Z[1]) * s, (Z[0] - X[2]) * s, (X[1] - Y[0]) * s, 0.25 / s)
      } else if (X[0] > Y[1] && X[0] > Z[2]) {
        const s = 2 * Math.sqrt(1 + X[0] - Y[1] - Z[2])
        q.splice(0, 4, 0.25 * s, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s)
      } else if (Y[1] > Z[2]) {
        const s = 2 * Math.sqrt(1 + Y[1] - X[0] - Z[2])
        q.splice(0, 4, (Y[0] + X[1]) / s, 0.25 * s, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s)
      } else {
        const s = 2 * Math.sqrt(1 + Z[2] - X[0] - Y[1])
        q.splice(0, 4, (Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, 0.25 * s, (X[1] - Y[0]) / s)
      }
      return q
    },
    // the middle of the thing, as the hand sees it
    seen = ([o, X, Y, Z], c) => [X, Y, Z].map((v) => dot(sub(c, o), v)),
    lines = []
  let worst = 0
  for (const way of WAYS) {
    const h = onRim(RIM, ...SECTION, way),
      { tips, palm } = h.measure()
    console.log(
      `rim ${way.join(' / ')}: palm ${palm.toFixed(1)} mm, fingers`,
      tips.map((t) => t.map((v) => v.toFixed(1)).join(' ')).join(' | '),
    )
    for (const t of tips.slice(0, 4)) worst = Math.max(worst, Math.abs(t[2]))
    lines.push(`  { at: ${way[0]}, c: ${list(seen(h.at, [-RIM, 0, 0]))}, q: ${list(turn(h.at))}, pose: ${list(h.pose, 3)} },`)
  }
  const k = onKnob(KNOB)
  console.log(
    'knob:',
    k
      .measure()
      .tips.map((t) => t.map((v) => v.toFixed(1)).join(' '))
      .join(' | '),
  )
  const others = Object.entries(OTHERS).map(([name, f]) => {
    const o = f()
    if (o.tell) console.log(name, o.tell.map((t) => t.map((v) => v.toFixed(1)).join(' ')).join(' | '))
    if (o.cost !== undefined) console.log(name, 'apart', (o.apart * 1000).toFixed(1), 'mm, cost', o.cost.toFixed(2), 'at', list(o.bite))
    return `  ${name}: ${list(o.pose, 3)},`
  })
  fs.writeFileSync(
    new URL('../src/holds.js', import.meta.url),
    `// How the driver's left hand holds things. Written by tools/holds.mjs: run that again instead of changing a number here.
//
// pose: what \`carry\` in hands.js wants to have. c: the middle of what it holds, as the hand sees it. q: how the hand lies.

// The rim, at different places: at, in degrees above a quarter to three. All of them as if they were at nine o'clock, in the space of the
// wheel (x to the right, y up, z towards the driver).
// prettier-ignore
export const RIMS = [
${lines.join('\n')}
]
// on the knob of the gear lever, in the space of the car
// prettier-ignore
export const LEVER = { c: ${list(seen(k.at, [0, 0, 0]))}, q: ${list(turn(k.at))}, pose: ${list(k.pose, 3)} }
// without anything to lie on
// prettier-ignore
export const POSES = {
${others.join('\n')}
}
`,
  )
  console.log('written; the tips are off by', worst.toFixed(2), 'mm at most')
}
