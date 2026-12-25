import { FOLK, FOLK_ROW, WAYS, HAS, drop } from './ways.js'
import { way_out, HALF, WIDE, STEP } from './turns.js'

// Who is at the parking area tonight, and what goes on there. You stay in your car: you pull in, and after a moment the engine is off and
// the window down. Somebody brings a coffee, a friend backs into a bay, engines are looked at, and sooner or later a patrol car rolls
// through and asks everybody to go home, which they then do, down the Bayshore, one behind the other. Whoever would rather stay can have
// the tape wound on, and sees the night go by.
//
// Everything is placed by two numbers: `at`, metres past the beginning of it, and `d`, metres to the right of the middle of the way.
export const LOT_ROW = 64, // where its cars stand in the table
  HEADS = 40 // the blocks over a face: so many of them are as high as the picture (camera.js)
export const HOUSE = [70, 126], // where the rest house stands along the way
  MACHINES = [128, 1.27], // where the first one stands, and how far it is to the next
  SELL = ['cola', 'black', 'tea', 'coffee', 'soup', 'cola', 'black', 'smokes', 'tea'],
  KERB_AT = 114, // the best place to stop: the machines are a little ahead, with people in front of them
  PAVED = 0.16, // how high the pavement is
  FACE = -15, // the front of the house
  ROWS = { first: 8.15, second: 13.25, bay: 2.6, lorries: 31.5 } // the middle of the bays to the right, and how wide one is
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  ease = (cur, to, rate, dt) => to + (cur - to) * Math.exp(-rate * dt),
  sm = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  },
  turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  h = (n) => {
    const s = Math.sin(n * 127.1) * 43758.5453
    return s - Math.floor(s)
  },
  Q = Math.PI / 2,
  bay = (k) => (k + 0.5) * ROWS.bay

// ---------------------------------------------------------------- the cars
const WHITE = [0.8, 0.8, 0.77],
  RED = [0.42, 0.018, 0.012],
  SILVER = [0.44, 0.45, 0.47],
  BLUE = [0.022, 0.05, 0.2],
  BLACK = [0.02, 0.02, 0.024],
  YELLOW = [0.6, 0.4, 0.02],
  GREEN = [0.02, 0.085, 0.06],
  PURPLE = [0.1, 0.02, 0.16]
// Which row and bay, what (0 a coupe, 1 a saloon, 2 a truck) and which kind of it, its paint, and what it does: `lit` has its lamps on,
// `goes` leaves with the others, `comes` isn't there yet when you arrive. In the first row they stand with their noses out.
const PARKED = [
  [1, 25, 1, 1, [0.12, 0.16, 0.42], ''],
  [1, 33, 1, 2, SILVER, ''],
  [1, 36, 0, 2, WHITE, 'goes'],
  [1, 38, 0, 3, RED, ''],
  [1, 41, 0, 2, BLUE, 'goes'],
  [1, 44, 0, 3, BLACK, 'lit goes'],
  [1, 45, 0, 2, SILVER, ''],
  [1, 47, 0, 4, YELLOW, 'goes'], // this is the one they are all bent over
  [1, 53, 0, 3, PURPLE, 'goes'],
  [1, 54, 0, 2, GREEN, ''],
  [1, 56, 1, 2, WHITE, ''],
  [1, 58, 0, 2, RED, 'goes'],
  [1, 61, 0, 2, BLACK, 'comes goes'],
  [1, 43, 0, 2, WHITE, 'comes'],
  [2, 35, 1, 2, WHITE, ''],
  [2, 39, 0, 2, BLACK, ''],
  [2, 42, 1, 2, GREEN, ''],
  [2, 46, 0, 3, WHITE, ''],
  [2, 50, 1, 2, SILVER, ''],
  [2, 55, 0, 2, BLUE, ''],
  // and the big ones, asleep. The second has more lamps on it than a pachinko hall.
  [3, 9.4, 2, 1, WHITE, 'lit'],
  [3, 15.4, 2, 2, RED, 'lit'],
  [3, 21.4, 2, 1, BLUE, ''],
  [3, 29.4, 2, 2, SILVER, 'lit'],
]
// ways to drive here: places every quarter of a metre, as [at, d, which way the nose points]
const TURN = 5.6,
  AISLE = 1.2,
  KERBSIDE = -6.45,
  line = (a, b, psi = 0) => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP))
    return Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, psi])
  },
  // over to the side while it goes on, in one soft movement
  drift = (a, b) => {
    const n = Math.max(1, Math.round((b[0] - a[0]) / STEP))
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n,
        k = b[1] - a[1]
      return [a[0] + (b[0] - a[0]) * t, a[1] + k * t * t * (3 - 2 * t), Math.atan2(k * 6 * t * (1 - t), b[0] - a[0])]
    })
  },
  // out of a bay and round to the right, until the nose points at the exit
  out = (at) => {
    const n = Math.round((TURN * Q) / STEP)
    return [
      ...line([at, ROWS.first], [at, AISLE + TURN], -Q),
      ...Array.from({ length: n }, (_, i) => {
        const a = ((i + 1) / n) * Q
        return [at + TURN * (1 - Math.cos(a)), AISLE + TURN * (1 - Math.sin(a)), a - Q]
      }),
    ]
  }

// ---------------------------------------------------------------- the people
// where, which way they face (0 along the way, 90 to the right), what they do, what they have, jacket, trousers
const DARK = [0.03, 0.032, 0.04],
  DENIM = [0.05, 0.075, 0.14],
  BEIGE = [0.32, 0.26, 0.17],
  end = MACHINES[0] + MACHINES[1] * SELL.length + 1.4
const THERE = [
  // at the machines. The first of them is the one who brings you a coffee.
  { at: 132.5, d: -13.35, face: -90, way: 'stand', top: [0.5, 0.06, 0.05], legs: DENIM, roof: true },
  { at: 135.2, d: -11.9, face: 62, way: 'smoke', has: ['smoke'], top: BLACK, legs: DARK, watch: true, roof: true },
  { at: 136.4, d: -11.4, face: -118, way: 'can', has: ['can'], top: [0.16, 0.18, 0.12], legs: BEIGE, watch: true },
  { at: 129.4, d: -12.4, face: 100, way: 'talk', has: ['long'], top: WHITE, legs: DENIM, watch: true, roof: true },
  { at: 130.4, d: -11.6, face: -64, way: 'arms', top: [0.05, 0.06, 0.2], legs: DARK, roof: true },
  // round the car with the open bonnet
  { at: bay(47) - 1.32, d: 6.35, face: 4, way: 'engine', has: ['torch'], top: [0.36, 0.04, 0.03], legs: DENIM },
  { at: bay(47) + 1.5, d: 6.15, face: -165, way: 'arms', has: ['crew'], top: [0.04, 0.045, 0.16], legs: DARK, watch: true },
  { at: bay(47) + 2.2, d: 7.1, face: -140, way: 'talk', top: BEIGE, legs: DARK },
  // by a wheel, and next to a car of their own
  { at: bay(38) + 1.15, d: 7.0, face: -160, way: 'heels', top: [0.1, 0.1, 0.11], legs: DENIM },
  { at: bay(55) - 0.3, d: 6.2, face: -90, way: 'stand', has: ['long'], top: [0.55, 0.5, 0.42], legs: BLACK, watch: true },
  // on the bench, in the telephone box, and somebody who films as well
  { at: end + 5.4, d: -13.42, face: 80, way: 'sit', top: DARK, legs: BEIGE, watch: true },
  { at: end + 4.6, d: -13.42, face: 96, way: 'sit', has: ['long'], top: [0.35, 0.1, 0.12], legs: DARK },
  { at: 59, d: -12.05, face: -80, way: 'phone', top: [0.2, 0.2, 0.22], legs: DARK, roof: true },
  { at: 122.4, d: -9.5, face: 150, way: 'video', has: ['video'], top: [0.12, 0.14, 0.1], legs: DENIM, films: true },
  // two who came to look at the wheel
  { at: bay(57) + 0.1, d: 6.1, face: 20, way: 'stand', top: [0.06, 0.05, 0.05], legs: DARK },
  { at: bay(57) + 0.7, d: 6.05, face: 16, way: 'stand', has: ['long'], top: [0.5, 0.42, 0.36], legs: [0.3, 0.26, 0.22] },
]
const flat = (w) => [w.lean, w.roll, w.twist, ...w.look, ...w.L, ...w.R, ...w.legs]

export class Lot {
  constructor(sim) {
    this.sim = sim
    const { net } = sim,
      r = (this.road = net.park)
    this.from = r.from + r.lot.from
    this.long = r.lot.to - r.lot.from
    this.mid = net.pos(this.from + 115, 0, 0)
    this.rest = null // your car stands, and its engine is off: { t, start }
    this.quick = 0 // the tape is wound on while you stand here, from 0 to 1
    this.can = 0 // is there a can on your dashboard?
    this.nights = 0
    this.ear = { crowd: 0, hum: 0, idle: 0, revs: 900 } // what there is to hear, and how close it is
    this.cars = [...PARKED, [0, 0, 1, 3, BLACK, 'patrol']].map(([row, k, type, kind, col, does], i) =>
      Object.assign(sim.mk(LOT_ROW + i, type, { col, kind }), {
        parked: true,
        bay: row && row < 3 ? k : null,
        home: row
          ? [
              row === 3 ? k * 5.2 : bay(k),
              row === 3 ? ROWS.lorries : row === 2 ? ROWS.second : ROWS.first,
              row === 3 ? -1.07 : row === 2 ? Q : -Q,
            ]
          : [-30, AISLE, 0],
        lit: does.includes('lit'),
        goes: does.includes('goes'),
        comes: does.includes('comes'),
        patrol: does === 'patrol',
        first: row === 1,
        flake: !row ? -1 : col === WHITE || type === 2 ? 0 : 1, // (-1 says black below and white above)
        rim:
          type === 0
            ? [
                [0.62, 0.6, 0.55],
                [0.5, 0.42, 0.2],
                [0.3, 0.3, 0.32],
              ][i % 3]
            : [0.42, 0.42, 0.44],
        plate: type === 0 ? [(i % 2) / 8, 0] : [(i % 3) / 16, 0],
      }),
    )
    this.patrol = this.cars.at(-1)
    this.folk = THERE.slice(0, FOLK).map((o, i) => ({
      ...o,
      i,
      k: (i * 0.618) % 1,
      size: 0.95 + 0.09 * ((i * 0.37) % 1) - (o.has?.includes('long') ? 0.06 : 0),
      hair: 0.6 + 2.2 * ((i * 0.71) % 1),
    }))
    this.fresh()
  }
  // another evening here: everybody where they were at the start of it
  fresh() {
    const { sim } = this
    this.nights++
    this.t = 0 // since you came, and how long of that you have been standing
    this.stood = 0
    this.closing = null
    this.stays = 100 // so many seconds, and then the patrol car comes
    this.asked = {}
    this.away = 0
    this.convoy = []
    this.rest = this.guest = null
    this.leaving = this.off = false // is your car on its way home by itself, and has it set off?
    this.calm = this.quick = 0
    this.stop = this.left = this.eye = this.nth = undefined
    Object.assign(sim.friend, { psi: undefined, kerb: false })
    for (const c of this.cars) {
      const i = sim.cars.indexOf(c)
      if (i > 0) sim.cars.splice(i, 1)
      const [at, d, psi] = c.home
      Object.assign(c, {
        s: this.from + at,
        d,
        psi,
        v: 0,
        vd: 0,
        go: 0,
        way: null,
        along: 0,
        pause: 0,
        then: null,
        stuck: 0,
        over: undefined,
      })
      Object.assign(c, {
        off: c.comes || c.patrol,
        lamp: c.lit ? 1 : 0,
        brake: 0,
        up: 0,
        nod: 0,
        roll: 0,
        pitch: 0,
        out: false,
        parked: true,
        dir: 1,
        hurt: 0,
        revs: 0,
      })
    }
    this.folk.forEach((f, i) => {
      const o = THERE[i]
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
    })
  }

  // ---------------------------------------------------------------- where things are
  at(c) {
    return c.s - this.from
  }
  // is this car on the wide part, or nearly?
  on(c, more = 0) {
    const at = c.s - this.from
    return at > -26 - more && at < this.long + 26 + more && this.sim.net.road(c.s) === this.road
  }
  // where something is, h above the ground there
  spot(at, d, high = 0) {
    return this.sim.net.pos(this.from + at, d, high + (d < this.road.lot.left - 0.2 ? PAVED : 0))
  }
  heading(at) {
    const t = this.sim.net.at(this.from + at).t
    return Math.atan2(t[0], -t[2])
  }
  // standing at the pavement, with the machines a little ahead?
  get kerbside() {
    const { me } = this.sim,
      at = this.at(me)
    return me.d < -5.2 && Math.abs(me.psi) < 0.35 && at > 56 && at < 180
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
  // Nobody at the wheel: over to the kerb and stop there, and later out again. Says where to steer, how fast, and how far it is to go.
  aim(me) {
    const at = this.at(me)
    if (at < -60 || at > this.long + 20 || this.sim.net.road(me.s) !== this.road) return null
    const v = this.road.slow(me.s - this.road.from)
    if (this.leaving || at > 188) {
      const k = this.left ?? (this.left = at)
      return { d: me.d < -2 ? -6.45 + 4.7 * sm(k + 2, k + 26, at) : -1.72, v }
    }
    this.left = undefined
    // the best place is KERB_AT; whoever is past it stops where they are
    this.stop ??= at < KERB_AT - 12 ? KERB_AT : Math.min(190, at + 14)
    const far = this.stop - at
    return { d: -1.72 - 4.73 * sm(this.stop - 52, this.stop - 14, at), v: Math.min(v, Math.sqrt(2 * 0.9 * Math.max(0, far))), far }
  }

  // Left alone all askew when it is time to go, or stuck, it gets out of there as anybody would. From the lane on it knows the way.
  leads(dt) {
    const { me, drive: D, auto, friend, net } = this.sim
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
        (at) => net.walls(this.road, at + this.road.lot.from),
        [friend, ...this.cars.filter((o) => o.way || o.parked === 'aisle')]
          .filter((o) => !o.off && !o.out && Math.abs(o.v) < 0.3 && this.on(o, 40))
          .map((o) => [this.at(o), o.d, o.psi || 0, HALF[o.type] + 0.2, WIDE[o.type] + 0.2]),
        [-1.9, 2.4],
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
  // before it leaves its bay: does anybody come down the aisle?
  coming(at, c) {
    const { me, friend } = this.sim
    return [me, friend, ...this.cars.filter((o) => o.way || o.parked === 'aisle')].some((o) => {
      if (o === c || o.off || o.d > 5.5 || o.d < -4) return false
      const a = this.at(o) - at
      return a > -16 && a < 9 && (Math.abs(o.v) > 0.4 || a > -3)
    })
  }
  // is there something on the next metres of its way?
  blocked(c, leg) {
    const { me, friend } = this.sim,
      others = [me, friend, ...this.cars.filter((o) => o.way || o.parked === 'aisle')]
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
  // where on the way down one can turn up without standing in somebody else
  ramp() {
    const { me, friend } = this.sim
    let at = -24
    while ([me, friend, ...this.cars.filter((o) => o.way || o.parked === 'aisle')].some((o) => !o.off && Math.abs(this.at(o) - at) < 9))
      at -= 9
    return at
  }
  // in from the ramp and backwards into bay k
  enter(c, k, then) {
    const at = bay(k),
      a = c.off || !this.on(c, 40) ? this.ramp() : this.at(c),
      d = c.off ? AISLE : c.d,
      to = at + TURN
    c.off = false
    this.send(
      c,
      [
        {
          P:
            a < to - 6
              ? [...drift([a, d], [Math.min(to - 2, a + 22), AISLE]), ...line([Math.min(to - 2, a + 22), AISLE], [to, AISLE])]
              : line([a, d], [Math.max(a + 0.5, to), AISLE]),
          top: 4.6,
        },
        { P: out(at).reverse(), back: true, top: 1.5, wait: 0.8 },
      ],
      () => {
        c.lamp = 0
        c.bay = k
        this.sim.events.push('door')
        then?.()
      },
    )
    c.go = Math.min(5, Math.abs(c.v) || 4)
  }
  // No bay left from here on? Then over to the kerb, ahead of you. Says whether there is room for that.
  pull_over(c, then) {
    const { me } = this.sim,
      at = this.at(c),
      mine = this.at(me),
      near = mine > at - 7,
      from = near ? Math.max(at, mine + 2) : at, // past you first, if you stand there
      to = from + Math.max(15, 2.6 * (c.d - KERBSIDE))
    if (to > this.long - 2 || (near && me.d > -4 && me.d < 3)) return false
    c.kerb = true
    this.send(
      c,
      [...(from > at ? [{ P: line([at, c.d], [from, c.d]), top: 4, roll: true }] : []), { P: drift([from, c.d], [to, KERBSIDE]), top: 3 }],
      () => {
        c.lamp = 0
        this.sim.events.push('door')
        then()
      },
    )
    c.go = Math.min(4, Math.abs(c.v))
    return true
  }
  // out of its bay and off, up the ramp and on to the Bayshore. From there it is a car like any other.
  leave(c) {
    const at = this.at(c),
      last = this.long + 24,
      go = { top: 6.4, roll: true, pull: 1.9 },
      first = { out: true, top: 2.4, roll: true, wait: 0.9, pull: 1.9 }
    c.bay = null
    c.parked = c.parked && 'aisle'
    this.send(
      c,
      c.kerb
        ? [
            { ...first, P: drift([at, c.d], [at + 20, -1.72]), top: 4 },
            { ...go, P: line([at + 20, -1.72], [last, -1.72]) },
          ]
        : [
            { ...first, P: out(at) },
            { ...go, P: line([at + TURN, AISLE], [last, AISLE]) },
          ],
      () => this.off_it_goes(c),
    )
    c.kerb = false
    c.pause = 0.9
    this.sim.events.push('other')
  }
  off_it_goes(c) {
    const { sim } = this
    c.psi = undefined
    c.over = undefined
    c.v = 6.4
    c.vo = c.vd = 0
    c.lane = c.d > 0 ? 1.72 : -1.72
    c.dir = 1
    c.revs = 0
    if (c === sim.friend) {
      this.guest = null
      sim.mood.until = sim.t + 20
      return
    }
    c.out = true
    c.own = c.patrol ? 19 : 27
    // who left before you is somewhere ahead, who left after you in your mirrors
    this.convoy = [...this.convoy.filter((o) => o.out), c]
    const ahead = this.sim.net.between(sim.me.s, 0, c.s, 0, 2000)[0] > 0
    const order = ahead ? this.convoy.filter((o) => o.mood?.order > 0).length + 1 : -1 - this.convoy.filter((o) => o.mood?.order < 0).length
    c.mood = c.patrol ? null : this.follow(order)
    sim.cars.push(c)
  }
  // its place in the convoy: one to the left, one to the right, so that everybody sees the road
  follow(order) {
    return { order, side: (order % 2 ? -1 : 1) * (this.sim.me.d > 0 ? 1 : -1), spot: 0, part: false, beside: false }
  }
  // some of them on the road already, ahead of you and behind
  line_up(orders) {
    const { sim } = this,
      { me, net } = sim
    this.cars
      .filter((c) => c.goes)
      .slice(0, orders.length)
      .forEach((c, i) => {
        const mood = this.follow(orders[i])
        Object.assign(c, { s: net.go(me.s, orders[i] * (9 + me.v * 0.62)), d: mood.side * 1.72, off: false, lamp: 1, bay: null })
        this.off_it_goes(c)
        Object.assign(c, { v: me.v, mood })
      })
  }
  // somebody from the convoy has taken another way home
  gone(c) {
    const i = this.sim.cars.indexOf(c)
    if (i > 0) this.sim.cars.splice(i, 1)
    c.out = false
    c.off = true
  }

  // ---------------------------------------------------------------- the friend
  // Stop here, and it does too: backwards into a bay across from you. Says whether it is being driven by this.
  host(dt) {
    const { sim } = this,
      { friend: c, me } = sim
    if (this.guest) {
      if (c.way) {
        this.move(c, dt)
        sim.ride(c, dt)
        c.lamp = 1 + (c.flash && (sim.t * 1.45) % 1 < 0.55 ? 6 : 0)
      }
      // you leave, or everybody does
      else if (this.guest === 'parked' && ((!this.rest && this.at(me) > this.at(c) + (c.kerb ? 8 : -12) && me.v > 2) || !this.on(me, 60))) {
        this.guest = 'going'
        this.leave(c)
      }
      return true
    }
    if (!this.on(c, 30) || c.off || !this.on(me) || Math.abs(me.v) > 0.6) return false
    const k = this.empty(this.at(c) + 5),
      parked = () => (this.guest = 'parked')
    if (k !== null) this.enter(c, k, parked)
    else if (!this.pull_over(c, parked)) return false
    this.guest = 'coming'
    return true
  }
  // the next bay with nobody in it or in front of it, from here on, and not right next to you
  empty(from) {
    const { me } = this.sim,
      taken = new Set(this.cars.filter((c) => c.first && !c.off && !c.out).map((c) => c.bay))
    for (const k of [50, 51, 49, 52, 46, 59, 60, 62, 63]) {
      if (bay(k) < from || taken.has(k)) continue
      if (this.on(me) && me.d > 2 && Math.abs(bay(k) - this.at(me)) < 4.5) continue
      return k
    }
    return null
  }

  // ---------------------------------------------------------------- people
  walk(f, path, then = null) {
    f.path = path
    f.then = then
  }
  person(f, dt, eyes, gone) {
    const { sim } = this,
      { t } = sim,
      wet = this.wet && !f.roof && f.d > -11.6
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
  // The first of them has bought two, and one is for you.
  coffee() {
    const f = this.folk[0],
      { me } = this.sim,
      at = this.at(me) + 0.12,
      { at: a0, d: d0 } = f
    this.asked.coffee = 'comes'
    f.bits |= HAS.can
    this.sim.events.push('drop')
    this.walk(
      f,
      [
        [a0 - 1.5, -11.2],
        [at + 1.6, -8.75],
        [at, me.d - 1.38], // off the kerb and down to the window
      ],
      () => {
        f.do = 'offer'
        f.since = 0
        this.asked.coffee = 'here'
        this.back = [
          [at + 1.6, -8.9],
          [a0 - 1.5, -11.2],
          [a0, d0],
        ]
      },
    )
  }
  hand_over(f, dt) {
    if (f.do !== 'offer') return
    f.since += dt
    f.face += turn(Q - f.face) * (1 - Math.exp(-6 * dt))
    if (f.since > 2.1 && f.bits & HAS.can) {
      f.bits &= ~HAS.can
      this.can = 1
      this.asked.coffee = 'yours'
      this.sim.events.push('can')
      this.mark('coffee', 0.8)
    }
    if (f.since > 3.6 || !this.rest) {
      // (if you didn't wait for it, it goes back again)
      if (this.asked.coffee === 'here') this.asked.coffee = 'late'
      f.do = 'stand'
      this.walk(f, this.back, () => (f.face = -Q * 0.6))
    }
  }

  // ---------------------------------------------------------------- the end of the evening
  close(at = this.ramp()) {
    this.closing = { t: 0, said: 0 }
    const c = this.patrol
    Object.assign(c, { off: false, s: this.from + at, d: AISLE, psi: 0 })
    this.send(
      c,
      [
        // past you, and then it stops, where everybody can see it
        { P: line([at, AISLE], [132, AISLE]), top: 4.4 },
        { P: line([132, AISLE], [this.long + 24, AISLE]), top: 4.4, wait: 12 },
      ],
      () => this.off_it_goes(c),
    )
    c.v = c.go = 4
    c.parked = 'aisle'
  }
  closes(dt) {
    const q = this.closing,
      { sim } = this,
      at = this.at(this.patrol)
    q.t += dt
    // (or from where it stands, if somebody is in its way)
    if (!this.patrol.off && !this.patrol.out && (((at > 46 || q.t > 30) && q.said < 1) || ((at > 128 || q.t > 60) && q.said < 2))) {
      q.said++
      sim.events.push('speaker')
    }
    if (q.said && !q.told) {
      q.told = q.t
      this.mark('patrol', 0.6)
    }
    if (!q.told) return
    // the people: into their cars, or round the corner of the house
    const since = q.t - q.told
    this.folk.forEach((f, i) => {
      if (f.leaves || since < 3 + i * 0.7 || f.do === 'offer') return
      f.leaves = true
      f.bits &= ~(HAS.torch | HAS.can | HAS.smoke)
      f.do = 'stand'
      const vanish = () => (f.off = true)
      if (f.d < 0)
        this.walk(
          f,
          f.at < 100
            ? [
                [f.at, -9.6],
                [f.at - 40, -9.6],
              ]
            : [
                [f.at + 1, -11.0],
                [end + 3.4, -11.0],
                [end + 4.2, -17.5],
                [end - 6, -25.6],
              ],
          vanish,
        )
      else this.walk(f, [[f.at, 10.4]], vanish)
    })
    // and the cars: one after the other, some before you, and the rest once you are on your way
    if (!q.cars && since > 9) q.cars = this.cars.filter((c) => c.goes && !c.off && !c.way).sort((a, b) => b.home[0] - a.home[0])
    if (!q.cars?.length) return
    q.next = (q.next ?? 0) - dt
    const { me } = sim,
      gone = !this.on(me) || this.at(me) > this.long - 30,
      mine = this.at(me) > this.at(q.cars[0]) + 4 && me.v > 1.5
    if (q.next > 0 || (q.n >= 3 && !gone && !mine && since < 48)) return
    // somebody has to get in first
    const c = q.cars.shift()
    this.leave(c)
    q.n = (q.n || 0) + 1
    q.next = 4.2 + 2.5 * h(c.row + this.nights)
  }

  // only what you have seen yourself gets on the tape
  mark(kind, q, o) {
    if (!this.sim.auto) this.sim.tape.mark(kind, q, o)
  }

  // ---------------------------------------------------------------- what the one with the camera looks at
  look(dt) {
    const { sim } = this,
      q = this.rest
    if (!q || q.start || this.quick > 0.02) {
      this.gaze = null
      return
    }
    const f = this.folk[0],
      P = (at, d, y, zoom, foc) => ({ p: this.spot(at, d, y), zoom, foc })
    // somebody at the window comes first, and then whoever has a red lamp on the roof
    if (this.asked.coffee === 'here') return (this.gaze = P(f.at, f.d + 0.42, 1.12, 58, 1.5))
    if (this.asked.coffee === 'comes' && Math.abs(f.at - this.at(sim.me)) < 13) return (this.gaze = P(f.at, f.d, 1.35, 44))
    const c = this.patrol
    if (this.closing && !c.off && !c.out && this.at(c) - this.at(sim.me) < 60 && this.at(c) > this.at(sim.me) + 3)
      return (this.gaze = P(this.at(c), c.d, 1.0, 46))
    if (this.guest === 'coming' && this.at(sim.friend) > this.at(sim.me) - 4)
      return (this.gaze = P(this.at(sim.friend), sim.friend.d, 0.8, 44))
    // otherwise it wanders
    this.eye = (this.eye ?? 5.5) - dt
    if (this.eye < 0) {
      this.nth = (this.nth ?? -1) + 1
      this.eye = 5 + 4 * h(this.nth * 3.1 + this.nights)
    }
    const n = this.nth ?? -1,
      sees = ['machines', 'wheel', 'crew', null, 'film', this.guest === 'parked' ? 'friend' : 'bench', 'lorry', null]
    this.gaze = n < 0 ? null : this.sight(sees[n % sees.length])
  }
  // what there is to see here
  sight(name) {
    const { friend } = this.sim,
      P = (at, d, y, zoom, foc) => ({ p: this.spot(at, d, y), zoom, foc })
    return (
      {
        machines: () => P(133.4, -12.4, 1.35, 36),
        wheel: () => ({ p: [-1985, 56, -2590], zoom: 58, foc: 60 }),
        crew: () => P(bay(47), 7.2, 1.15, 34),
        film: () => P(122.4, -9.5, 1.5, 30),
        friend: () => P(this.at(friend), friend.d, 0.8, 40),
        bench: () => P(end + 5, -13.4, 1.0, 34),
        lorry: () => P(15.4 * 5.2, ROWS.lorries, 2.6, 44),
      }[name]?.() ?? null
    )
  }

  // ---------------------------------------------------------------- every step of the night
  step(dt) {
    const { sim } = this,
      c = sim.cam,
      { me, weather: W } = sim,
      p = sim.net.pos(c.s, c.d, 0),
      far = Math.hypot(p[0] - this.mid[0], p[2] - this.mid[2])
    this.here = far < 430
    // nobody has been here for a while, and nobody saw them leave: the next evening
    this.away = this.here ? 0 : this.away + dt
    if (this.away > 45 && (this.closing || this.t > 30) && !this.convoy.some((o) => o.out) && !this.guest) this.fresh()
    this.near = this.on(me)
    // down the Bayshore, one behind the other
    const with_you = this.convoy.filter((o) => o.out && o.mood && Math.abs(sim.net.between(me.s, me.d, o.s, o.d, 130)[0]) < 110).length
    this.together = with_you > 1 && me.v > 12 && !sim.net.road(me.s).quiet ? (this.together || 0) + dt : 0
    if (this.together > 22) this.mark('convoy', clamp(with_you / 5, 0.3, 1), { n: with_you })
    if (!this.near) {
      this.leaving = this.off = false
      this.stop = this.left = undefined
      if (this.rest) this.rest = null
    }
    if (!this.here) {
      this.ear.crowd = this.ear.hum = this.ear.idle = this.lamp = 0
      return
    }
    this.wet = W.rain > (this.wet ? 0.06 : 0.14)
    if (this.near) this.t += dt
    if (this.rest && !this.rest.start) this.stood += dt
    const eyes = [p[0], p[1] + 1.1, p[2]],
      gone = Math.abs(c.v)
    for (const f of this.folk) {
      if (f.off) continue
      this.hand_over(f, dt)
      this.person(f, dt, eyes, gone)
    }
    for (const o of this.cars)
      if (o.way) {
        this.move(o, dt)
        sim.ride(o, dt)
        o.lamp = 1 + (o.flash && (sim.t * 1.45 + o.row * 0.37) % 1 < 0.55 ? 6 : 0)
      }

    // ---- what happens while you stand here, and when
    const { asked, stood } = this
    if (this.rest && !this.rest.start) {
      if (stood > 3.4 && !asked.coffee && !this.closing && this.can < 1 && this.kerbside && !this.wet) this.coffee()
      if (stood > 6 && !asked.friend && !sim.loner) {
        // its lights come down the ramp
        asked.friend = true
        if (sim.friend.off) sim.friend.again = Math.min(sim.friend.again, sim.t + 5)
      }
      for (const [k, when] of [
        [0, 33],
        [1, 62],
      ])
        if (stood > when && !asked['car' + k] && !this.closing) {
          asked['car' + k] = true
          const o = this.cars.filter((x) => x.comes)[k]
          if (o.off) this.enter(o, k ? 43 : 61)
        }
      // the one under whose bonnet they are looks better than it sounds
      if (stood > 21 && !asked.rev && !this.closing && !this.wet) {
        asked.rev = sim.t
        sim.events.push('rev')
      }
      if (stood > 40 && !asked.ship) {
        asked.ship = true
        sim.events.push('ship')
      }
      if (stood > this.stays && !this.closing) this.close()
      if (stood > 45) this.mark('stop', clamp(stood / 200, 0.3, 1))
    }
    if (this.closing) this.closes(dt)
    // by itself the car leaves when the others do; and somebody who has fallen asleep at the wheel is driven home
    if (this.rest && !this.leaving && this.closing?.n >= 2 && (sim.auto || sim.idle > 40) && !sim.loner && !this.quick) {
      this.leaving = true
      sim.auto = true
      sim.line = { d: me.d, v: 0, lane: -1.72 }
    }
    // tidily between two others, by yourself
    if (this.rest && !asked.neat && !sim.auto && me.d > 6.4 && Math.abs(Math.abs(me.psi) - Q) < 0.14 && this.rest.t > 1) {
      asked.neat = true
      this.mark('neat', me.psi < 0 ? 1 : 0.5)
    }
    this.look(dt)

    // somebody at the window: then the lamp in the roof goes on
    this.lamp = ease(this.lamp || 0, asked.coffee === 'here' ? 1 : 0, asked.coffee === 'here' ? 6 : 2.5, dt)

    // ---- what there is to hear of it
    const at = this.at(c),
      open = this.rest && !this.rest.start ? 1 : 0.3, // the window
      people = this.folk.filter((f) => !f.off && !f.path).length / FOLK,
      by = (a, d, r) => 1 / (1 + ((at - a) ** 2 + (c.d - d) ** 2) / (r * r))
    this.window = ease(this.window || 0, open, 2, dt)
    this.ear.crowd = this.window * people * (by(133, -12, 13) + 0.7 * by(122, 6, 9))
    this.ear.hum = this.window * by(134, -14, 11)
    this.loud = 0.35 + 0.65 * by(this.at(this.patrol), AISLE, 22)
    // whichever engine is nearest
    let idle = 0
    this.ear.revs = 900
    for (const o of [...this.cars, ...(this.guest ? [sim.friend] : [])]) {
      if (o.off || o.out || (!o.way && !(asked.rev && o.kind === 4 && sim.t - asked.rev < 6))) continue
      const loud = by(this.at(o), o.d, 7)
      if (loud > idle) {
        idle = loud
        this.ear.revs = o.way ? o.revs : 900 + 5200 * Math.max(0, Math.sin((sim.t - asked.rev) * 2.1)) ** 3
      }
    }
    this.ear.idle = ease(this.ear.idle, idle * (0.4 + 0.6 * this.window), 4, dt)
  }

  // ---------------------------------------------------------------- into the table, for the shader
  // people, one row each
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
  // lamps that move about here: the headlights of whoever drives, and what turns on the roof of the patrol car
  lights(frame) {
    const L = []
    if (!this.here) return L
    const { sim } = this
    for (const c of this.cars) {
      if (c.off || c.out || !c.way || c.lamp === 0 || L.length > 2) continue
      const f = frame(c)
      L.push([
        [0, 1, 2].map((k) => f.p[k] + f.f[k] * 2.35 + f.u[k] * 0.62),
        8000,
        f.f.map((v, k) => v - f.u[k] * 0.05),
        26,
        [1, 0.94, 0.8],
        0.1,
        f.r.map((v) => v * 0.55),
        0,
      ])
    }
    if (this.lamp > 0.02 && sim.view === 'inside') {
      const f = frame(sim.me)
      L.push([
        [0, 1, 2].map((k) => f.p[k] + f.u[k] * 1.2 + f.f[k] * 0.1 - f.r[k] * 0.2),
        36 * this.lamp,
        f.r.map((v, k) => -v - f.u[k] * 0.15),
        1.2,
        [1, 0.76, 0.46],
        0.02,
        f.r.map((v) => v * 0.05),
        0,
      ])
    }
    const c = this.patrol
    if (!c.off && !this.sim.net.inTunnel(c.s)) {
      const f = frame(c),
        a = sim.t * 6.6
      L.push([
        [0, 1, 2].map((k) => f.p[k] + f.u[k] * 1.62 + f.f[k] * 0.12),
        1500,
        [0, 1, 2].map((k) => f.f[k] * Math.cos(a) + f.r[k] * Math.sin(a) - f.u[k] * 0.06),
        7,
        [1, 0.035, 0.02],
        0.05,
        f.r.map((v) => v * 0.3),
        0,
      ])
    }
    return L
  }
}
