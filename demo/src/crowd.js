import { HEADS } from './stop.js'

// Everybody who is out on foot in town. Most of them want to get across the big crossing: they come along a pavement, wait at the kerb until the
// little man is green, all go at once, in every direction, and are gone round some corner. The others just walk along the street. How many there
// are depends on what o'clock it is, and when it rains they all have umbrellas.
//
// Nobody is ever run over. Whoever stands at the kerb doesn't step out in front of a car that is coming; whoever is on the road walks round one
// that stands there; and your own foot is on the brake as long as somebody is in the way (`ahead`, and city.js).
//
// Places are two numbers, as everywhere: a, metres past the middle of the crossing, and d, metres to the right of the middle of the road.
export const CROWD = 330 // so many at most
const ACROSS = 200, // of them go across the big crossing
  KERB = 0.15,
  LEFT = -4.2, // where the pavements are: from the kerb to the houses, on the left and on the right
  WALK = -9.3,
  RIGHT = 13.4,
  FAR = 18.4,
  WIDE = 9, // half of how wide the street is that crosses
  WINDOW = 300, // of those who walk along the street, there are only the ones within half of that
  PACE = 1.36
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  mod = (a, n) => ((a % n) + n) % n,
  turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  TAU = Math.PI * 2
// how many are about, by the hour: from the last train until the first there is hardly anybody
const BUSY = [
  [0, 0.42],
  [1, 0.24],
  [2, 0.14],
  [3, 0.09],
  [4, 0.08],
  [5, 0.13],
  [6, 0.28],
  [7, 0.66],
  [8, 0.96],
  [9.5, 0.6],
  [12, 0.85],
  [15, 0.72],
  [17.5, 0.96],
  [20.5, 1],
  [22.5, 0.78],
  [24, 0.42],
]
// what a list like that says at this hour
export const by_hour = (list, hour) => {
  const x = mod(hour, 24),
    i = list.findIndex(([h]) => h > x),
    [a, p] = list[i - 1],
    [b, q] = list[i]
  return p + ((q - p) * (x - a)) / (b - a)
}
export const busy = (hour) => by_hour(BUSY, hour)
// what they wear: dark suits in the morning and in the evening, and anything else in between
const SUIT = [
    [0.03, 0.032, 0.042],
    [0.055, 0.058, 0.066],
    [0.045, 0.05, 0.085],
    [0.09, 0.085, 0.075],
  ],
  TOPS = [
    [0.5, 0.49, 0.45],
    [0.32, 0.26, 0.17],
    [0.36, 0.05, 0.05],
    [0.05, 0.075, 0.16],
    [0.09, 0.14, 0.09],
    [0.55, 0.42, 0.12],
    [0.4, 0.4, 0.42],
    [0.3, 0.12, 0.2],
    [0.62, 0.58, 0.5],
  ],
  LEGS = [
    [0.03, 0.032, 0.04],
    [0.05, 0.075, 0.14],
    [0.3, 0.25, 0.17],
    [0.06, 0.06, 0.065],
    [0.1, 0.11, 0.14],
  ]

// The four corners: whether it is before or beyond the crossing, and on which side.
const CORNERS = [
    { k: -1, side: -1, much: 1.6 }, // in front of the station, where one meets
    { k: 1, side: -1, much: 1.1 },
    { k: 1, side: 1, much: 1.2 },
    { k: -1, side: 1, much: 1 },
  ],
  // where a crossing begins at the corner c for whoever wants to get to the corner e
  begins = (c, e) =>
    c.k === e.k
      ? [c.k * (WIDE + 3.2), c.side < 0 ? LEFT - 0.35 : RIGHT + 0.35] // over the avenue
      : c.side === e.side
        ? [c.k * (WIDE + 0.35), c.side < 0 ? -7.4 : 16.6] // over the other street
        : [c.k * (WIDE + 0.9), c.side < 0 ? -5.2 : 14.4] // from corner to corner, right through the middle

export class Crowd {
  // seed: any number; two crowds with the same one do the same
  constructor(seed = 7) {
    this.seed = seed
    this.all = Array.from({ length: CROWD }, (_, i) => ({
      i,
      across: i < ACROSS,
      a: 0,
      d: 0,
      y: 0,
      face: 0,
      phase: i * 1.7,
      go: 0,
      off: true,
      x: 0,
      z: 0,
    }))
    this.n = 0 // how many the last list has
    this.ready = false
  }
  rnd() {
    // (Mulberry's thirty-two bits: the same evening every time, and good enough to deal people with)
    this.seed = (this.seed + 0x6d2b79f5) | 0
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  // what somebody looks like, and how they walk
  dress(w, hour) {
    const r = () => this.rnd(),
      work = Math.exp(-(((hour - 8.3) / 1.6) ** 2)) + 0.7 * Math.exp(-(((hour - 19.2) / 2.2) ** 2)),
      suit = r() < 0.16 + 0.55 * work,
      long = r() < 0.46
    w.top = (suit ? SUIT : TOPS)[Math.floor(r() * (suit ? SUIT : TOPS).length)]
    w.legs = suit && r() < 0.8 ? w.top : LEGS[Math.floor(r() * LEGS.length)]
    w.long = long
    w.size = (long ? 0.92 : 0.985) + 0.09 * (r() - 0.5)
    w.hair = 0.6 + 2.4 * r() * r()
    w.bag = r() < 0.55
    w.v = PACE * (0.84 + 0.36 * r()) * (suit ? 1.06 : 1)
    w.shade = r()
    w.at_ease = r() * TAU
  }
  // somebody new, who wants to get across
  deal(w, hour) {
    const r = () => this.rnd(),
      pick = (not) => {
        const list = CORNERS.filter((c) => c !== not)
        let k = r() * list.reduce((n, c) => n + c.much, 0)
        return list.find((c) => (k -= c.much) < 0) || list[0]
      },
      c = pick(null),
      e = pick(c),
      // far off along one of the two pavements that meet at a corner; from the station they come out of its doors
      arm = (q) =>
        q.k < 0 && q.side < 0 && r() < 0.6
          ? [-WIDE - 15.4, -19 - 6 * r()]
          : r() < 0.55
            ? [q.k * (WIDE + 42 + 22 * r()), q.side < 0 ? WALK + 1 + 3 * r() : FAR - 1 - 3 * r()]
            : [q.k * (WIDE + 0.8 + 2 * r()), q.side < 0 ? WALK - 40 - 20 * r() : FAR + 40 + 20 * r()],
      round = (q) => [q.k * (WIDE + 1.7), q.side < 0 ? WALK + 0.7 : FAR - 0.7]
    this.dress(w, hour)
    const from = arm(c),
      to = arm(e),
      S = begins(c, e),
      E = begins(e, c),
      l = Math.hypot(E[0] - S[0], E[1] - S[1]),
      t = [(E[0] - S[0]) / l, (E[1] - S[1]) / l],
      over = (r() + r() - 1) * (c.side !== e.side && c.k !== e.k ? 2 : 2.1), // how far over they walk on the stripes
      back = 0.2 + 4.4 * r() ** 1.5,
      n = [-t[1], t[0]],
      put = (p, b, o) => [p[0] - t[0] * b + n[0] * o, p[1] - t[1] * b + n[1] * o]
    Object.assign(w, {
      a: from[0],
      d: from[1],
      off: false,
      state: 'come',
      from: c,
      wait: put(S, back, over * 1.1),
      cross: [put(S, 0, over), put(E, 0, over + (r() - 0.5) * 1.4)],
      long_: l,
      late: r() * r() * 3.4, // how long it takes them to see that it is green
      then: [round(e), to],
      todo: [],
      x: 0,
      z: 0,
      go: w.v,
    })
    // (whoever comes from the other street goes round the corner of the house)
    if (Math.abs(from[1] - w.wait[1]) > 25) w.todo.push(round(c))
    w.todo.push(w.wait)
    w.face = Math.atan2(w.todo[0][1] - w.d, w.todo[0][0] - w.a)
    w.y = KERB
  }
  // The evening begins, or begins again: everybody somewhere on their way. walks(back): for how long one could cross, so many seconds ago.
  fill(hour, walks) {
    this.ready = true
    for (const w of this.all) {
      this.dress(w, hour)
      w.off = true
      w.x = w.z = w.y = 0
      if (w.across) w.soon = this.rnd() * 60
      else Object.assign(w, { q: CORNERS[w.i % 4], u: this.rnd() * WINDOW, dir: this.rnd() < 0.5 ? -1 : 1, o: this.rnd() })
    }
    // (they have been at it for a while)
    for (let t = 90; t > 0; t -= 0.5)
      this.step(0.5, { hour, green: walks(t), cars: [], cam: 0, share: busy(hour), wet: false, across: true })
  }
  // o: { hour, share: how many of them there are, green: for how many more seconds one may cross, cars: whoever drives or stands there, as
  // [a, d, psi, how fast, half as long, half as wide], cam: where the camera is, as a, wet: does it rain }
  step(dt, o) {
    const { green, cars, cam, wet, hour } = o,
      share = o.share,
      // does somebody drive towards it who won't be able to stop?
      danger = cars.some(([a, d, psi, v]) => {
        const va = v * Math.cos(psi),
          vd = v * Math.sin(psi),
          far = Math.max(0, Math.abs(a) - WIDE - 6)
        return (
          (Math.abs(va) > 2.5 && a * va < 40 && far / Math.abs(va) < 2.6 && Math.abs(d) < 16) ||
          (Math.abs(vd) > 2.5 && Math.abs(a) < WIDE + 4 && Math.abs(d - 4.6) < 30)
        )
      }),
      most = Math.round(share * ACROSS),
      // whoever is on the road has to look out for the cars at the crossing, and whoever is on a pavement for those that stand or drive on it
      there = cars.filter(([a]) => Math.abs(a) < WIDE + 14),
      beside = cars.filter(([, d, psi]) => d < LEFT + 1 + Math.abs(Math.sin(psi)) || d > RIGHT - 1)
    for (const w of this.all) {
      if (o.across && !w.across) continue
      let to = null,
        fast = w.v * (wet ? 1.12 : 1)
      if (w.across) {
        if (w.off) {
          if (w.i >= most) continue
          w.soon -= dt
          if (w.soon > 0) continue
          this.deal(w, hour)
        }
        if (w.state === 'come') {
          to = w.todo[0]
          if (Math.hypot(to[0] - w.a, to[1] - w.d) < 0.3) {
            w.todo.shift()
            to = w.todo[0]
            if (!to) {
              w.state = 'wait'
              w.t = 0
            }
          }
        }
        if (w.state === 'wait') {
          to = null
          const secs = w.long_ / fast + 1.5
          if (green > 0) w.t += dt
          else w.t = 0
          if (w.t > w.late && green > secs * 0.82 && !danger) w.state = 'over'
        }
        if (w.state === 'over') {
          to = w.cross[0]
          // who is late runs the last bit
          if (green < 5) fast *= 1.45
          if (Math.hypot(to[0] - w.a, to[1] - w.d) < 0.35) {
            w.cross.shift()
            to = w.cross[0]
            if (!to) {
              w.state = 'gone'
              w.todo = w.then
            }
          }
        }
        if (w.state === 'gone') {
          to = w.todo[0]
          if (Math.hypot(to[0] - w.a, to[1] - w.d) < 0.6) {
            w.todo.shift()
            to = w.todo[0]
            if (!to) {
              w.off = true
              w.soon = 6 * this.rnd()
              continue
            }
          }
        }
        if (to) {
          const da = to[0] - w.a,
            dd = to[1] - w.d,
            far = Math.hypot(da, dd) || 1
          w.go += (fast - w.go) * Math.min(1, dt * 4)
          w.a += (da / far) * Math.min(far, w.go * dt)
          w.d += (dd / far) * Math.min(far, w.go * dt)
          w.want = Math.atan2(dd, da)
        } else {
          w.go *= Math.exp(-7 * dt)
          w.want = Math.atan2(w.cross[1][1] - w.d, w.cross[1][0] - w.a) + 0.35 * Math.sin(w.at_ease)
        }
      } else {
        // along the street. The farther from the crossing, the fewer they are.
        const { q } = w,
          c = q.k * cam - WIDE - 2.4
        w.u += w.dir * fast * dt
        const u = c + mod(w.u - c + WINDOW / 2, WINDOW) - WINDOW / 2,
          near = 0.3 + 0.7 * Math.exp(-Math.max(0, u) / 260)
        w.off = u < -58 || (w.i - ACROSS) / (CROWD - ACROSS) > share * near
        if (w.off) {
          w.x = w.z = 0
          continue
        }
        const over = w.o * 2.2,
          d0 = q.side < 0 ? WALK + 0.5 + over : FAR - 0.5 - over
        w.a = q.k * (WIDE + 1.6 + w.o * 1.6 + Math.max(0, u))
        w.d = d0 + q.side * Math.max(0, -u)
        w.want = u > 0 ? (q.k * w.dir > 0 ? 0 : Math.PI) : (q.side * w.dir < 0 ? Math.PI : -Math.PI) / -2
        w.go = fast
      }
      this.aside(w, w.x || w.z ? cars : Math.abs(w.a) < WIDE + 9 && w.across ? there : beside, dt)
      w.face = turn(w.face + turn((w.want ?? w.face) - w.face) * (1 - Math.exp(-7 * dt)))
      w.phase = (w.phase + ((w.go * dt) / 0.74) * Math.PI) % (TAU * 8)
      w.y += (this.high(w.a + w.x, w.d + w.z) - w.y) * Math.min(1, dt * 9)
    }
  }
  // Cars are walked round. x and z: how far somebody has to go out of their way for that.
  aside(w, cars, dt) {
    let x = 0,
      z = 0
    if (!cars.length && !w.x && !w.z) {
      w.last = null
      return
    }
    for (const [a, d, psi, v, half, wide] of cars) {
      const da = w.a - a,
        dd = w.d - d
      if (Math.abs(da) > 9 || Math.abs(dd) > 9) continue
      const c = Math.cos(psi),
        s = Math.sin(psi),
        X = da * c + dd * s, // ahead of it, and to its right
        Y = -da * s + dd * c,
        L = half + 0.55 + clamp(Math.abs(v) * 0.25, 0, 1.5),
        W = wide + 0.5,
        inL = L - Math.abs(X),
        inW = W - Math.abs(Y)
      // begins two metres before it, so that nobody jumps
      if (inL < -2 || inW < -1.2) continue
      const soft = clamp(1 + inL / 2, 0, 1)
      // to whichever side is closer; past its bumper if they are nearly past it anyway
      if (inL > 0 && inL < 0.6 && inL < inW) {
        const p = inL * (Math.sign(X) || 1)
        x += p * c
        z += p * s
      } else if (inW > -0.0) {
        const p = inW * soft * (Math.sign(Y) || (w.i % 2 ? 1 : -1))
        x += -p * s
        z += p * c
      }
    }
    const k = x || z ? 1 - Math.exp(-9 * dt) : 1 - Math.exp(-3 * dt)
    w.x += (x - w.x) * k
    w.z += (z - w.z) * k
    if (Math.abs(w.x) + Math.abs(w.z) < 0.004) w.x = w.z = 0
    // And in the end never inside one. Between two of them, pushed out of one and into the other, they stay where they were a moment ago.
    let free = this.out_of(w, cars) || this.out_of(w, cars) || this.out_of(w, cars, true) || this.out_of(w, cars, true)
    if (!free && w.last) {
      ;[w.a, w.d, w.x, w.z] = w.last
      free = this.out_of(w, cars) || this.out_of(w, cars, true) || this.out_of(w, cars, true)
    }
    if (free) {
      const q = (w.last ||= [])
      q[0] = w.a
      q[1] = w.d
      q[2] = w.x
      q[3] = w.z
    }
  }
  // the shortest way out of every car somebody is in, or (between two bumpers) out at the side. True if they weren't in any.
  out_of(w, cars, side = false) {
    let free = true
    for (const [a, d, psi, , half, wide] of cars) {
      const da = w.a + w.x - a,
        dd = w.d + w.z - d
      if (Math.abs(da) > 6 || Math.abs(dd) > 6) continue
      const c = Math.cos(psi),
        s = Math.sin(psi),
        X = da * c + dd * s,
        Y = -da * s + dd * c,
        inL = half + 0.28 - Math.abs(X),
        inW = wide + 0.28 - Math.abs(Y)
      if (inL <= 1e-6 || inW <= 1e-6) continue
      free = false
      if (inL < inW && !side) {
        const p = inL * (Math.sign(X) || 1)
        w.x += p * c
        w.z += p * s
      } else {
        const p = inW * (Math.sign(Y) || 1)
        w.x += -p * s
        w.z += p * c
      }
    }
    return free
  }
  // how high the ground is there
  high(a, d) {
    return (d > LEFT && d < RIGHT) || Math.abs(a) < WIDE ? 0 : KERB
  }
  // How far it is to the first of them who is in the way of a car at (a, d) that points along psi: from its bumper, in metres.
  ahead(a, d, psi, half = 2.2, wide = 0.86, range = 45) {
    let far = range
    const c = Math.cos(psi),
      s = Math.sin(psi)
    for (const w of this.all) {
      if (w.off) continue
      const da = w.a + w.x - a,
        dd = w.d + w.z - d,
        X = da * c + dd * s - half,
        Y = Math.abs(-da * s + dd * c)
      // whoever walks towards its way counts as well, the farther off the sooner
      if (X < -0.5 || X > far || Y > wide + 0.55 + (w.state === 'over' ? Math.min(1.6, 0.14 * X) : 0)) continue
      far = Math.max(0, X)
    }
    return far
  }
  // Into the table (four times four numbers for each), those who can be seen. at: turns a, d and a height into a place in the world.
  table(T, at, eye, tall, wet) {
    const metre = (0.27 * HEADS) / (2 * (tall || 0.5))
    let n = 0
    for (const w of this.all) {
      if (w.off) continue
      const { p, h, S } = at(w.a + w.x, w.d + w.z, w.y),
        dx = p[0] - eye[0],
        dz = p[2] - eye[2],
        far = Math.hypot(dx, dz, p[1] + 1.4 - eye[1])
      if (far > 210) continue
      // blocks over their heads, as over everybody's: large ones, small ones, or none if they are too far off for any (stop.js)
      const f = metre / far
      w.level = f > 1 + (w.level > 1 ? -0.1 : 0.1) ? 2 : f > (w.level ? 0.3 : 0.36) ? 1 : 0
      const i = n * 16
      T[i] = p[0]
      T[i + 1] = p[1]
      T[i + 2] = p[2]
      T[i + 3] = h + w.face
      T[i + 4] = w.phase
      T[i + 5] = clamp(w.go / 1.3, 0, 1.25)
      T[i + 6] = w.size
      T[i + 7] = (wet && w.shade < 0.93 ? 1 : 0) + (w.long ? 2 : 0) + (w.bag ? 4 : 0) + 16 * w.level
      T[i + 8] = w.top[0]
      T[i + 9] = w.top[1]
      T[i + 10] = w.top[2]
      T[i + 11] = S
      T[i + 12] = w.legs[0]
      T[i + 13] = w.legs[1]
      T[i + 14] = w.legs[2]
      T[i + 15] = w.hair + 8 * Math.floor(w.shade * 5.99)
      n++
    }
    return (this.n = n)
  }
}
