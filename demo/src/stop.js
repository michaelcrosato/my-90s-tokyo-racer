import { FOLK, FOLK_ROW, WAYS, HAS, drop } from './ways.js'
import { way_out, HALF, WIDE, STEP } from './turns.js'

// Somewhere to stop. There are three of them, the parking area (lot.js), the pits of the circuit (laps.js) and the forecourts in town
// (city.js), and this is what they have in common: your car comes to rest and its engine goes off, and there are people about, who stand and
// walk and look up when a car comes by. Only one of them can be in sight, so they share the places in the table (sim.js) where cars and people
// stand.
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
    this.busy = null // somebody works on your car: { t, long: seconds it is wound on for, mins: how long that is out there }
    this.ear = { crowd: 0, hum: 0, idle: 0, revs: 900 } // what there is to hear, and how close it is
    this.folk = this.cars = []
    this.lanes = [-2.1, 2.1] // where the road is on which one leaves
  }
  // ---------------------------------------------------------------- where things are
  at(c) {
    return c.s - this.from
  }
  // everybody here who drives, or could
  get movers() {
    return [this.sim.me, this.sim.friend, ...this.cars]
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
    if (!q.start && !this.busy && ((q.free && !S.auto && (I.gas > 0.15 || I.brake > 0.4)) || this.leaving)) {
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
  // Left alone all askew when it is time to go, or stuck, it gets out of there as anybody would. From the lane on it knows the way.
  leads(dt) {
    const { me, drive: D, auto, net } = this.sim
    if (me.way && (!auto || me.idle > 8)) {
      // somebody has woken up; or there is no getting through, and it has to think again
      me.way = null
      D.u = me.v
      return false
    }
    if (!me.way) {
      this.halt = auto && this.near && !this.rest && Math.abs(D.u) < 0.3 ? (this.halt || 0) + dt : 0
      const first = this.leaving && auto && !this.off
      if (first) this.off = true
      if (!(first && (Math.abs(me.psi) > 0.12 || me.d > 2.8)) && this.halt < 3) return false
      this.halt = 0
      const legs = way_out(
        [this.at(me), me.d, me.psi],
        (at) => net.walls(this.road, at + this.from - this.road.from),
        this.movers
          .filter((o) => o !== me && !o.off && !o.out && Math.abs(o.v) < 0.3 && this.on(o, 40))
          .map((o) => [this.at(o), o.d, o.psi || 0, HALF[o.type] + 0.2, WIDE[o.type] + 0.2]),
        this.lanes,
      )
      if (!legs?.length) return false
      this.send(
        me,
        legs.map((o, i) => ({ ...o, top: o.back ? 1.6 : 2.6, wait: 0.5, out: !i && me.d > 2.8 })), // out of a bay only if nobody comes
        () => {
          this.sim.line = { d: me.d, v: 0, lane: -1.72 }
          me.lane = -1.72
          me.psi = turn(me.psi)
        },
      )
      me.go = me.idle = 0
    }
    const leg = me.way[0],
      i = Math.min(leg.P.length - 2, Math.floor(me.along / STEP)),
      wheel = D.wheel
    this.move(me, dt)
    me.idle = me.go < 0.05 && me.pause <= 0 ? me.idle + dt : 0
    D.roll_at(Math.abs(me.v))
    // and the steering wheel turns with it
    D.wheel = ease(wheel, ((leg.P[i + 1][2] - leg.P[i][2]) / STEP) * (leg.back ? -2.5 : 2.5), 5, dt)
    return true
  }

  // ---------------------------------------------------------------- cars that move
  // legs: [{ P, back, top, roll }]: a way, whether it goes backwards, how fast at most, and whether it rolls on into the next one
  send(c, legs, then = null) {
    Object.assign(c, { way: legs, along: 0, then, off: false, stuck: 0, pause: 0, lamp: 1, revs: 900 })
  }
  // before it leaves its bay: does anybody come?
  coming() {
    return false
  }
  // is there something on the next metres of its way?
  blocked(c, leg) {
    const others = this.movers
    for (let far = 2.4; far < 7.5; far += 1.2) {
      const p = leg.P[Math.round((c.along + far) / STEP)]
      if (!p) return false
      for (const o of others) {
        if (o === c || o.off || !this.on(o, 30)) continue
        const a = p[0] - this.at(o),
          b = p[1] - o.d,
          psi = o.psi || 0,
          along = a * Math.cos(psi) + b * Math.sin(psi),
          across = -a * Math.sin(psi) + b * Math.cos(psi)
        if (Math.abs(along) < 3.3 && Math.abs(across) < 1.95) return true
      }
    }
    return false
  }
  move(c, dt) {
    const { sim } = this
    if (c.pause > 0) {
      c.pause -= dt
      c.v = c.go = 0
      return
    }
    const leg = c.way[0],
      left = (leg.P.length - 1) * STEP - c.along,
      stop = this.blocked(c, leg) || (leg.out && c.along < 0.6 && this.coming(this.at(c), c))
    let to = leg.roll ? leg.top : Math.min(leg.top, Math.sqrt(2 * 1.1 * Math.max(0, left)) + 0.12)
    if (stop) to = 0
    // whoever stands in the way hears about it
    c.stuck = stop && c.go < 0.2 ? c.stuck + dt : 0
    if (c.stuck > 5) {
      c.stuck = -9
      sim.events.push('horn')
    }
    const was = c.go
    c.go += clamp(to - c.go, -4.5 * dt, (leg.pull || 1.5) * dt)
    c.along += c.go * dt
    const i = Math.min(leg.P.length - 1.001, c.along / STEP),
      a = leg.P[Math.floor(i)],
      b = leg.P[Math.ceil(i)],
      w = i - Math.floor(i)
    c.s = this.from + a[0] + (b[0] - a[0]) * w
    c.d = a[1] + (b[1] - a[1]) * w
    c.psi = a[2] + (b[2] - a[2]) * w
    c.v = leg.back ? -c.go : c.go
    c.brake = ease(c.brake, c.go < was - 0.4 * dt || (c.go < 0.1 && !c.pause) ? 1 : 0, 9, dt)
    c.revs = ease(c.revs || 0, 900 + 420 * c.go, 5, dt)
    // backing in with all its indicators going: that is how it is done
    c.flash = leg.back
    if (left > 0.04 && c.along < (leg.P.length - 1) * STEP) return
    c.way.shift()
    c.along = 0
    c.pause = c.way[0]?.wait || 0
    if (c.way.length) return
    c.way = null
    c.go = c.v = 0
    c.flash = false
    c.brake = 0
    c.then?.()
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
        pace: 0,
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
        go = Math.min(far, (f.pace || 1.38) * dt)
      f.face += turn(Math.atan2(b, a) - f.face) * (1 - Math.exp(-7 * dt))
      f.at += (a / (far || 1)) * go
      f.d += (b / (far || 1)) * go
      f.phase += (go / (0.74 + 0.16 * Math.max(0, (f.pace || 1.38) - 1.38))) * Math.PI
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
      put(row, 2, [clamp(f.yaw + lx, -1.3, 1.3) - twist * 0.6, f.nod - ly, (f.holds ?? f.bits) + 1024 * f.level, f.size])
      put(row, 3, w.slice(0, 4))
      put(row, 4, w.slice(4, 8))
      put(row, 5, legs)
      put(row, 6, [...f.top, this.from + f.at])
      put(row, 7, [...f.legs, f.hair])
    }
  }
}
