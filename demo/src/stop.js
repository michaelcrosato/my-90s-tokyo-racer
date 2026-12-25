import { FOLK, FOLK_ROW, WAYS, HAS, drop } from './ways.js'

// Somewhere to stop. There are two of them, the parking area (lot.js) and the pits of the circuit (laps.js), and this is what they have
// in common: your car comes to rest and its engine goes off, and there are people about, who stand and walk and look up when a car
// comes by. Only one of the two can be in sight, so they share the places in the table (sim.js) where cars and people stand.
//
// Everything is placed by two numbers: `at`, metres past the beginning of the place, and `d`, metres to the right of the middle of the way.
export const LOT_ROW = 64, // where its cars stand in the table
  HEADS = 40 // the blocks over a face: so many of them are as high as the picture (camera.js)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  ease = (cur, to, rate, dt) => to + (cur - to) * Math.exp(-rate * dt),
  turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  flat = (w) => [w.lean, w.roll, w.twist, ...w.look, ...w.L, ...w.R, ...w.legs]

// People from a list: where each is (at, d), which way they face in degrees (0 along the way, 90 to the right), the `way` they stand
// (ways.js), what they `has`, and the colours of jacket and trousers. No two are quite the same size.
export const people = (list) =>
  list.slice(0, FOLK).map((o, i) => ({
    ...o,
    i,
    home: o,
    k: (i * 0.618) % 1,
    size: 0.95 + 0.09 * ((i * 0.37) % 1) - (o.has?.includes('long') ? 0.06 : 0),
    hair: 0.6 + 2.2 * ((i * 0.71) % 1),
  }))

export class Stop {
  constructor(sim, road, from = 0) {
    this.sim = sim
    this.road = road
    this.from = road.from + from
    this.rest = null // your car stands, and its engine is off: { t, start }
    this.quick = 0 // the tape is wound on while you stand here, from 0 to 1
    this.ear = { crowd: 0, hum: 0, idle: 0, revs: 900 } // what there is to hear, and how close it is
    this.folk = this.cars = []
  }
  // ---------------------------------------------------------------- where things are
  at(c) {
    return c.s - this.from
  }
  // is this car where one can stop, or `more` metres from it?
  on() {
    return false
  }
  // how much higher the ground is there than the road, and whether one stays dry in the rain
  raised() {
    return 0
  }
  dry(f) {
    return !!f.roof
  }
  // where something is, h above the ground there
  spot(at, d, high = 0) {
    return this.sim.net.pos(this.from + at, d, high + this.raised(at, d))
  }
  heading(at) {
    const t = this.sim.net.at(this.from + at).t
    return Math.atan2(t[0], -t[2])
  }

  // ---------------------------------------------------------------- your own car
  // Stand still for a moment, and the engine goes off. Says whether your car is at rest; then nothing drives it.
  rests(dt, I) {
    const { sim: S } = this,
      { drive: D } = S
    if (!this.rest) {
      const still = this.on(S.me, -20) && Math.abs(D.u) < 0.2 && Math.abs(D.w) < 0.2 && I.gas < 0.05 && !this.leaving
      this.calm = still ? (this.calm || 0) + dt : 0
      if (this.calm < 1.3) return false
      this.calm = 0
      this.rest = { t: 0, start: 0 }
      S.events.push('off')
      S.shake = Math.max(S.shake, 0.12)
      D.roll_at(0)
    }
    const q = this.rest
    q.t += dt
    D.felt = [0, 0]
    D.gas = D.foot = 0
    // Somebody wants to go on. (Whoever has just stopped with a foot on the brake has to take it off first.)
    if (S.auto || (I.gas < 0.05 && I.brake < 0.05)) q.free = true
    if (!q.start && ((q.free && !S.auto && (I.gas > 0.15 || I.brake > 0.4)) || this.leaving)) {
      q.start = 1e-6
      S.events.push('starter')
    }
    const lit = q.start ? 1 : 0.42
    S.lit = ease(S.lit, lit, 5, dt)
    if (!q.start) {
      S.engine = 0
      S.beam = Math.max(0, S.beam - dt * 6)
      q.rpm = 0
      return true
    }
    q.start += dt
    S.engine = 0.25
    q.rpm = 210 + 60 * Math.sin(q.start * 37)
    S.shake = Math.max(S.shake, 0.05)
    if (q.start > 0.82) {
      S.engine = 1
      S.beam = S.lit = 1
      S.shake = 0.18
      S.events.push('fire')
      this.rest = null
      this.window = 0
      D.auto = S.auto || D.auto
      return false
    }
    return true
  }
  // ---------------------------------------------------------------- people
  // everybody back to where they were
  gather() {
    for (const f of this.folk) {
      const o = f.home
      Object.assign(f, {
        at: o.at,
        d: o.d,
        face: (o.face * Math.PI) / 180,
        do: o.way,
        bits: (o.has || []).reduce((n, x) => n + HAS[x], 0),
        path: null,
        then: null,
        off: false,
        leaves: false,
        phase: 0,
        yaw: 0,
        nod: 0,
        seen: 0,
        now: flat(WAYS[o.way](0, f.k)),
      })
    }
  }
  walk(f, path, then = null) {
    f.path = path
    f.then = then
  }
  person(f, dt, eyes, gone) {
    const { sim } = this,
      { t } = sim,
      wet = this.wet && !this.dry(f)
    if (f.path) {
      const [at, d] = f.path[0],
        a = at - f.at,
        b = d - f.d,
        far = Math.hypot(a, b),
        go = Math.min(far, 1.38 * dt)
      f.face += turn(Math.atan2(b, a) - f.face) * (1 - Math.exp(-7 * dt))
      f.at += (a / (far || 1)) * go
      f.d += (b / (far || 1)) * go
      f.phase += (go / 0.74) * Math.PI
      if (far < 0.08) {
        f.path.shift()
        if (!f.path.length) {
          f.path = null
          const then = f.then
          f.then = null
          then?.()
        }
      }
    }
    const q = this.spot(f.at, f.d),
      road = this.heading(f.at),
      to = Math.atan2(eyes[0] - q[0], -(eyes[2] - q[2])),
      away = Math.hypot(eyes[0] - q[0], eyes[2] - q[2]),
      off = turn(to - road - f.face),
      // under an umbrella everybody does the same: stand there and hold it
      way = f.path ? 'walk' : wet && !['sit', 'phone', 'offer'].includes(f.do) ? 'umbrella' : f.do
    // Who isn't busy looks up when a car comes by, and after it.
    f.seen = away < 34 && (gone > 1 || away < 9) && f.watch ? Math.min(1, f.seen + dt * 0.9) : Math.max(0, f.seen - dt * 0.4)
    if (f.films && !f.path) f.face += off * (1 - Math.exp(-1.6 * dt))
    const want = !f.path && (f.seen > 0.25 || f.films || f.do === 'offer') ? clamp(off, -1.25, 1.25) : 0
    f.yaw = ease(f.yaw, want, 4.5, dt)
    f.nod = ease(f.nod, want ? Math.atan2(eyes[1] - q[1] - 1.55, away) * 0.8 : 0, 4, dt)
    const w = flat(way === 'walk' ? WAYS.walk(t, f.k, f.phase) : WAYS[way](t, f.k)),
      k = 1 - Math.exp(-(way === 'walk' ? 16 : 9) * dt)
    for (let i = 0; i < w.length; i++) f.now[i] += (w[i] - f.now[i]) * k
    f.holds = way === 'umbrella' ? (f.bits & ~(HAS.smoke | HAS.can | HAS.baton | HAS.video | HAS.torch)) | HAS.umbrella : f.bits
  }
  // only what you have seen yourself gets on the tape
  mark(kind, q, o) {
    if (!this.sim.auto) this.sim.tape.mark(kind, q, o)
  }

  // into the table, for the shader: people, one row each
  table(put, cam) {
    // how many blocks a head at one metre would be high: from that follows whether it gets large ones, small ones, or is too far off for any
    const metre = (0.27 * HEADS) / (2 * (this.sim.tall || 0.5)),
      level = (f, was) => (f > 1 + (was > 1 ? -0.1 : 0.1) ? 2 : f > (was ? 0.3 : 0.36) ? 1 : 0)
    for (let i = 0; i < FOLK; i++) {
      const f = this.folk[i],
        row = FOLK_ROW + i
      if (!f || !this.here || f.off) {
        put(row, 0, [0, -900, 0, 0])
        continue
      }
      const [lean, roll, twist, lx, ly, ...w] = f.now,
        legs = w.slice(8)
      const p = this.spot(f.at, f.d)
      f.level = level(metre / Math.hypot(p[0] - cam[0], p[1] + 1.4 - cam[1], p[2] - cam[2]), f.level)
      put(row, 0, [...p, this.heading(f.at) + f.face])
      put(row, 1, [lean, roll, drop(legs), twist])
      put(row, 2, [clamp(f.yaw + lx, -1.3, 1.3) - twist * 0.6, f.nod - ly, (f.holds ?? f.bits) + 512 * f.level, f.size])
      put(row, 3, w.slice(0, 4))
      put(row, 4, w.slice(4, 8))
      put(row, 5, legs)
      put(row, 6, [...f.top, this.from + f.at])
      put(row, 7, [...f.legs, f.hair])
    }
  }
}
