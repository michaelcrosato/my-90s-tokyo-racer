import { HAS } from './ways.js'
import { Stop, people, LOT_ROW } from './stop.js'
import { Crowd, busy } from './crowd.js'
import { HALF, WIDE as BROAD } from './turns.js'
import { deal } from './others.js'
import { about } from './glance.js'

// What goes on in the street (street.js built it): the lights change, people cross, taxis come out of the other street, and on the left there are
// five places where one can stop. Somebody comes to the window with a sheet, one puts a cross here and there (book.js, parts.js), the tape is wound
// on, and then it is done.
//
// `at` is metres along the street, `d` metres to the right of the middle of our half of it.
export const CYCLE = 76
const BIG = [28, 3, 2, 14, 3, 26], // seconds: green for the avenue, amber, nothing, green for the other street, amber, and everybody on foot
  SMALL = [50, 3, 2, 16, 3, 2],
  // when the avenue's green begins at each of the four: whoever drives forty-five gets through all of them
  FIRST = [21, 0, 22, 50],
  Q = Math.PI / 2
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  mod = (a, n) => ((a % n) + n) % n,
  ease = (cur, to, rate, dt) => to + (cur - to) * Math.exp(-rate * dt),
  h = (n) => {
    const s = Math.sin(n * 127.1) * 43758.5453
    return s - Math.floor(s)
  }
const WHITE = [0.8, 0.8, 0.77],
  RED = [0.42, 0.018, 0.012],
  SILVER = [0.44, 0.45, 0.47],
  BLUE = [0.022, 0.05, 0.2],
  BLACK = [0.02, 0.02, 0.024],
  YELLOW = [0.6, 0.4, 0.02],
  GREEN = [0.02, 0.085, 0.06],
  // taxis mostly, and whatever else drives about
  DARK = [0.03, 0.032, 0.04],
  DENIM = [0.05, 0.075, 0.14]
// who has left a car at one of the five: where, which way it points, what and which kind of it, what colour
const PARKED = [
  [1177, -12.7, 0, 'van', 1, WHITE],
  [1698, -12.8, -Q, 0, 2, WHITE],
  [1721, -12.6, -Q, 'estate', 2, BLUE],
  [1798, -12.4, Q, 0, 4, YELLOW],
  [1822, -12.8, -Q, 0, 3, BLACK],
  [2031, -12.7, -Q, 0, 3, RED],
  [2055, -12.7, -Q, 'light', 1, WHITE],
  [2143, -12.8, -Q, 'van', 2, GREEN],
  [2168, -12.7, -Q, 0, 2, SILVER],
]
// Whoever works there, and whoever stands about. The one who `serves` comes to your window.
const THERE = [
  {
    serves: 'gas',
    at: 1192,
    d: -13.4,
    face: 96,
    way: 'stand',
    has: ['cap'],
    top: [0.62, 0.24, 0.02],
    legs: [0.05, 0.05, 0.06],
    watch: true,
  },
  { at: 1174.6, d: -14.2, face: 60, way: 'stand', has: ['cap', 'long'], top: [0.62, 0.24, 0.02], legs: [0.05, 0.05, 0.06], watch: true },
  { serves: 'tyres', at: 1709, d: -14.2, face: 88, way: 'arms', has: ['cap'], top: [0.42, 0.04, 0.03], legs: DARK, watch: true },
  { at: 1699.6, d: -11.2, face: -150, way: 'heels', top: [0.42, 0.04, 0.03], legs: DARK },
  {
    serves: 'tune',
    at: 1811,
    d: -14.1,
    face: 84,
    way: 'smoke',
    has: ['smoke'],
    top: [0.05, 0.05, 0.12],
    legs: [0.05, 0.05, 0.12],
    watch: true,
  },
  { at: 1797.4, d: -9.75, face: -92, way: 'engine', has: ['torch', 'crew'], top: [0.05, 0.05, 0.12], legs: [0.05, 0.05, 0.12] },
  { serves: 'body', at: 2043, d: -14.2, face: 90, way: 'stand', top: [0.55, 0.55, 0.52], legs: [0.55, 0.55, 0.52], watch: true },
  { at: 2033.4, d: -11.4, face: 176, way: 'heels', top: [0.55, 0.55, 0.52], legs: DENIM },
  { serves: 'store', at: 2154, d: -14.4, face: 92, way: 'stand', has: ['long'], top: [0.06, 0.16, 0.42], legs: DARK, watch: true },
  // they sit in front of it until somebody asks them to go somewhere else
  { at: 2160.2, d: -14.6, face: 70, way: 'heels', top: [0.5, 0.06, 0.05], legs: DENIM, watch: true },
  { at: 2161.3, d: -14.7, face: 104, way: 'heels', has: ['can'], top: [0.03, 0.03, 0.035], legs: DARK, watch: true },
  { at: 2162.3, d: -14.3, face: 150, way: 'talk', has: ['long'], top: [0.55, 0.42, 0.12], legs: DENIM },
  // by the dog, somebody who films as well
  { at: 1529, d: -10.6, face: 60, way: 'video', has: ['video'], top: [0.12, 0.14, 0.1], legs: DENIM, films: true },
  { at: 1530.4, d: -5.6, face: -120, way: 'stand', has: ['long'], top: [0.5, 0.42, 0.36], legs: [0.3, 0.26, 0.22] },
]

export class City extends Stop {
  constructor(sim) {
    super(sim, sim.net.street)
    this.C = this.road.city
    this.here = this.near = false
    this.crowd = new Crowd()
    // The first of them come out of the other street and go back into it: which way, and how far from its middle.
    this.cars = [
      ...[1, -1, 1, -1, 1, -1, 1, -1].map((way, i) => [way, way * (i % 4 < 2 ? 2.6 : 6.1), i]).map(([way, a, i]) => ({ way, a, i })),
      ...PARKED.map((home) => ({ home })),
    ].map((o, i) =>
      Object.assign(
        o.home
          ? Object.assign(sim.mk(LOT_ROW + i, o.home[3], { col: o.home[5], kind: o.home[4] }), { parked: true, home: o.home })
          : Object.assign(sim.mk(LOT_ROW + i, 1), { way: o.way, a: o.a, across: true }),
        { flake: 0, rim: [0.46, 0.46, 0.48], plate: o.home?.[3] === 0 ? [(i % 2) / 8, 0] : [(i % 3) / 16, 0], again: 0 },
      ),
    )
    this.folk = people(THERE)
    this.fresh()
  }
  fresh() {
    this.rest = this.gaze = this.deal = this.busy = null
    this.sim.sheet = null
    this.leaving = this.off = this.served = false
    this.calm = this.quick = this.lamp = 0
    this.t = 0
    this.eye = this.nth = undefined
    this.green = 0
    const { from } = this
    for (const c of this.cars) {
      Object.assign(c, { v: 0, vd: 0, hurt: 0, brake: 0, up: 0, nod: 0, roll: 0, pitch: 0, lamp: 0, go: 0, off: false })
      if (c.parked) Object.assign(c, { s: from + c.home[0], d: c.home[1], psi: c.home[2] })
      else this.enter(c, 14 + 26 * h(c.row * 3.3))
    }
    this.gather()
    this.crowd.ready = false
  }

  // ---------------------------------------------------------------- where things are
  raised(at, d) {
    // the pavements are a step up, but not where one drives in, and not where a street crosses
    if ((d > -4.2 && d < 13.4) || this.C.lights.some((s) => Math.abs(at - s) < (s === this.C.cross ? this.C.wide : 4))) return 0
    return d < 0 && this.shop(at, 9) ? 0 : 0.15
  }
  // the one of the five that is there, or `more` metres away
  shop(at, more = 0) {
    return this.C.shops.find((q) => at > q.from - more && at < q.to + more) || null
  }
  on(c, more = 0) {
    if (this.sim.net.road(c.s) !== this.road || c.d > -5.4) return false
    return !!this.shop(this.at(c), more < 0 ? 2 : 9)
  }
  // how much light the shops and the signs throw into the street where you are: from 0 to 1
  get glow() {
    const { me, net, dark, awake } = this.sim,
      s = me.s - this.road.from
    if (net.road(me.s) !== this.road) return 0
    const [a, b] = this.road.pair,
      in_ = clamp((s - a + 40) / 120, 0, 1) * clamp((b + 40 - s) / 120, 0, 1)
    return in_ * dark * (0.3 + 0.7 * awake) * (0.62 + 0.38 * Math.exp(-(((s - this.C.cross) / 90) ** 2)))
  }
  get movers() {
    const { me, friend, cars } = this.sim
    return [me, friend, ...cars.filter((o) => o !== me && o !== friend && !o.off && o.dir > 0), ...this.cars.filter((o) => o.parked)]
  }
  // on to the street only if nobody comes down the left lane
  coming(at) {
    return this.sim.cars.some(
      (o) => o !== this.sim.me && !o.off && o.dir > 0 && o.d < 0.4 && this.at(o) - at > -14 - o.v * 3.2 && this.at(o) - at < 8,
    )
  }
  // out on the street, where one stops at a light and goes on
  get street() {
    const { me, net } = this.sim,
      s = me.s - this.road.from
    return net.road(me.s) === this.road && s > this.road.pair[0] && s < this.road.pair[1]
  }

  // the bronze dog in front of the station, and from how far off one can make him out: x, z, metres
  get dog() {
    const p = (this.dogs ||= this.sim.net.pos(this.from + this.C.cross - this.C.wide - 7.6, -7.6, 1))
    return [p[0], p[2], this.street ? 48 : 0]
  }

  // ---------------------------------------------------------------- the lights
  // what one of them shows: which of the six parts of a round it is in, how much of that has gone by, and how many seconds of it are left
  phase(i, t = this.sim.t) {
    const list = this.C.lights[i] === this.C.cross ? BIG : SMALL
    let x = mod(t - FIRST[i], CYCLE)
    for (let k = 0; k < 6; k++) {
      if (x < list[k]) return [k, x / list[k], list[k] - x]
      x -= list[k]
    }
    return [5, 0.99, 0]
  }
  // where a car has to stop before a crossing: metres from its middle
  line(i, dir) {
    return this.C.lights[i] === this.C.cross ? this.C.wide + 7.6 : dir > 0 ? 10.7 : 7
  }
  // may somebody be put on the street here, just now? Not between two lines while it is red
  free(at) {
    return !this.C.lights.some((s, i) => Math.abs(at - s) < this.line(i, 1) + 26 && this.phase(i)[0] > 0)
  }
  // how far it is, for this car's nose, to a line where it has to stop now; 999 if there is none, or it is green, or it is too late to stop
  light(c) {
    if (this.sim.net.road(c.s) !== this.road) return 999
    const at = this.at(c),
      dir = c.dir < 0 ? -1 : 1
    for (let i = 0; i < 4; i++) {
      const far = (this.C.lights[i] - dir * this.line(i, dir) - at) * dir - HALF[c.type]
      if (far < -2 || far > 120) continue
      const [p] = this.phase(i)
      if (p === 0 || (p === 1 && far < (c.v * c.v) / 7) || far < (c.v * c.v) / 20) return 999
      return Math.max(0, far)
    }
    return 999
  }
  // how far it is to somebody on foot who is in this car's way at the big crossing
  afoot(c) {
    const a = this.at(c) - this.C.cross,
      back = c.dir < 0
    if (!this.crowd.ready || Math.abs(a) > 32) return 99
    const far = this.crowd.ahead(a, back ? (c.side ?? 9.2) + c.d : c.d, back ? Math.PI : 0, HALF[c.type], BROAD[c.type], 16)
    return far < 16 ? far : 99
  }
  // As long as somebody is in the way, the driver's foot is on the brake, whatever you do. Nobody wants to know what would happen otherwise.
  minds(I) {
    const { me, drive: D } = this.sim
    if (!this.here || !this.crowd.ready || this.sim.net.road(me.s) !== this.road) return I
    const back = D.u < -0.15 || (D.gear < 0 && D.u < 0.3),
      v = Math.abs(D.u),
      far = this.crowd.ahead(this.at(me) - this.C.cross, me.d, (me.psi || 0) + (back ? Math.PI : 0), 2.2, 0.86, 12 + (v * v) / 9)
    this.held = false
    if (far > 1.3 + v * 0.25 + (v * v) / 13) return I
    this.held = true
    // (standing still, only so hard that the car doesn't think it should go backwards)
    return { ...I, gas: 0, brake: v > 0.6 ? 1 : 0.26 }
  }

  // ---------------------------------------------------------------- whoever comes out of the other street
  enter(c, far) {
    const n = (c.nth = (c.nth || 0) + 1),
      k = h(c.row * 1.9 + n * 5.7)
    // (after midnight nearly all of them are taxis)
    Object.assign(c, deal(this.sim.full > 0.15 ? 'cross' : 'late', [k, h(k * 31), h(k * 77)]), {
      off: false,
      d: c.way > 0 ? -far - 9 : 22 + far,
      psi: c.way * Q,
      s: this.from + this.C.cross + c.a,
      go: 7,
      own: 8 + 4 * h(k * 77),
      hurt: 0,
    })
  }
  crosses(c, dt) {
    if (c.off) {
      if (this.sim.t > c.again) this.enter(c, 105)
      return
    }
    const [p, , left] = this.phase(1),
      line = c.way > 0 ? -12.4 : 21.6,
      far = (line - c.d) * c.way - 2.32
    let v = c.hurt > 0 ? 0 : c.own,
      room = 60
    if (far > -1.5 && !(p === 3 && (left > 1 || far < 2)) && !(p === 4 && far < 2)) room = Math.max(0, far)
    // whoever is in front of it: from its own street, or from ours
    for (const o of this.cars) {
      if (o === c || !o.across || o.off || o.a !== c.a) continue
      const g = (o.d - c.d) * c.way - 4.7
      if (g > -3 && g < room) room = Math.max(0, g)
    }
    const { sim } = this
    for (const o of [sim.me, sim.friend, ...sim.cars]) {
      if (o.off || sim.net.road(o.s) !== this.road) continue
      const a = this.at(o) - this.C.cross,
        d = o.dir < 0 ? (o.side ?? 9.2) + o.d : o.d,
        psi = o.psi || 0,
        // in its way now, or in a moment
        reach = HALF[o.type] * Math.abs(Math.cos(psi)) + BROAD[o.type] * Math.abs(Math.sin(psi)) + BROAD[1] + 0.6,
        soon =
          Math.abs(a - c.a) < reach ||
          (Math.abs(o.v) > 2 && (c.a - a) * (o.dir < 0 ? -1 : 1) > 0 && (c.a - a) * (o.dir < 0 ? -1 : 1) < Math.abs(o.v) * 1.6 + reach),
        g = (d - c.d) * c.way - 2.32 - BROAD[o.type] - 0.4
      if (soon && g > -1 && g < room) room = Math.max(0, g)
    }
    if (this.crowd.ready) room = Math.min(room, Math.max(0, this.crowd.ahead(c.a, c.d, c.psi, 2.32, 0.85, 20) - 0.8))
    v = Math.min(v, Math.sqrt(2 * 2.4 * Math.max(0, room - 0.7)))
    const was = c.go
    c.go += clamp(v - c.go, -7 * dt, 1.9 * dt)
    c.d += c.way * c.go * dt
    c.v = c.go
    c.hurt = Math.max(0, c.hurt - dt)
    c.brake = ease(c.brake, c.go < was - 0.6 * dt || c.go < 0.1 ? 1 : 0, 9, dt)
    if ((c.d - 4.6) * c.way > 108) Object.assign(c, { off: true, again: sim.t + 2 + 9 * h(c.row + sim.t) })
  }
  // the other side of our own street
  oncoming(c, dt) {
    const { sim } = this
    let g = 90,
      gv = 99
    for (const o of sim.cars) {
      if (o === c || o.off || o.dir > 0 || o.lane !== c.lane) continue
      const ds = c.s - o.s - HALF[c.type] - HALF[o.type]
      if (ds > -3 && ds < g) [g, gv] = [Math.max(0.1, ds), o.v]
    }
    let a = Math.min(clamp((c.own * 0.52 - c.v) * 1.1, -4, 1.5), sim.red(c))
    if (g < 70) a = Math.min(a, sim.behind(c, g, gv, 0.9, 1.5))
    c.v = Math.max(0, c.v + clamp(a, -8, 1.5) * dt)
    c.brake = ease(c.brake, a < -1 || c.v < 0.1 ? 1 : 0, 12, dt)
    c.s -= c.v * dt
  }

  // ---------------------------------------------------------------- a stop at one of the five
  // Somebody comes to your window. In your car's own terms: x metres ahead of its middle, y to its right.
  spot_at(x, y) {
    const { me } = this.sim,
      c = Math.cos(me.psi || 0),
      s = Math.sin(me.psi || 0)
    return [this.at(me) + x * c - y * s, me.d + x * s + y * c]
  }
  side(f) {
    const { me } = this.sim,
      c = Math.cos(me.psi || 0),
      s = Math.sin(me.psi || 0),
      a = f.at - this.at(me),
      b = f.d - me.d
    return [a * c + b * s, -a * s + b * c]
  }
  serves(dt) {
    const { sim } = this,
      q = this.deal
    if (!q) {
      const shop = this.shop(this.at(sim.me), 9)
      if (!this.rest || this.rest.start || this.rest.t < 0.6 || this.served || !shop || sim.auto || sim.loner || sim.stock) return
      const f = this.folk.find((o) => o.serves === shop.name),
        [x, y] = this.side(f)
      this.served = true
      sim.visited?.(shop.name)
      this.deal = { shop: shop.name, f, step: 'comes', t: 0 }
      f.bits |= HAS.board
      f.pace = 2.7 // (they run; that is part of the service)
      f.bits &= ~HAS.smoke
      // round the front of the car, if need be
      const way =
        y > 1
          ? []
          : x > -1
            ? [this.spot_at(3.4, Math.min(-0.6, y)), this.spot_at(3.4, 1.5)]
            : [this.spot_at(-3.2, Math.min(-0.6, y)), this.spot_at(-3.2, 1.5)]
      this.walk(f, [...way, this.spot_at(0.12, 1.42)], () => {
        f.do = 'offer'
        if (this.deal) Object.assign(this.deal, { step: 'offers', t: 0 })
      })
      this.back = way.slice().reverse()
      return
    }
    q.t += dt
    const { f } = q,
      [, psi] = [0, sim.me.psi || 0]
    if (q.step !== 'comes' && q.step !== 'goes')
      f.face += Math.atan2(Math.sin(psi - Q - f.face), Math.cos(psi - Q - f.face)) * (1 - Math.exp(-6 * dt))
    if (!this.rest && q.step !== 'goes') return this.thanks(q)
    if (q.step === 'offers' && q.t > 0.7) {
      Object.assign(q, { step: 'sheet', t: 0 })
      f.bits &= ~HAS.board
      f.do = 'stand'
      sim.events.push('paper')
      sim.sheet = q.shop // (dash.js holds it up)
    }
    // on with it: the tape is wound on until everything is done
    if (q.step === 'works') {
      const b = this.busy
      if (b && b.t > (b.long * (q.done + 0.6)) / q.n && q.done < q.n) sim.events.push(q.sounds[q.done++ % q.sounds.length])
      if (b && b.t >= b.long) this.busy = null
      if (!this.busy && this.quick < 0.05) {
        q.then?.()
        this.thanks(q, true)
      }
    }
  }
  // what is on the sheet when it is handed back: { mins: how long it takes, sounds, n: how many of them, then: what is different afterwards }
  order(o) {
    const q = this.deal
    if (!q || q.step !== 'sheet') return
    if (!o) return this.thanks(q)
    Object.assign(q, o, { step: 'works', t: 0, done: 0 })
    this.busy = { t: 0, long: 1.8 + 0.8 * o.n, mins: o.mins }
  }
  thanks(q, done = false) {
    const { f } = q
    this.busy = null
    this.sim.sheet = null
    if (done) this.sim.events.push('bell')
    q.step = 'goes'
    f.bits = (f.home.has || []).reduce((n, x) => n + HAS[x], 0)
    f.do = done ? 'bow' : 'stand'
    f.path = null
    q.t = 0
    q.bows = done ? 2.2 : 0.3
  }
  goes(dt) {
    const q = this.deal
    if (q?.step !== 'goes' || q.t < q.bows) return
    const { f } = q
    this.deal = null
    f.do = f.home.way
    f.pace = 1.5
    this.walk(f, [...this.back, [f.home.at, f.home.d]], () => (f.face = (f.home.face * Math.PI) / 180))
  }

  // ---------------------------------------------------------------- what the one with the camera looks at
  look(dt) {
    const { sim } = this,
      { me } = sim
    this.gaze = null
    const P = (at, d, y, zoom, foc) => ({ p: this.spot(at, d, y), zoom, foc }),
      { deal: q } = this
    if (this.quick > 0.02) return
    if (q && (q.step === 'offers' || (q.step === 'comes' && Math.abs(q.f.at - this.at(me)) < 9))) {
      this.gaze = P(q.f.at, q.f.d + 0.4, 1.2, 56, 1.6)
      return
    }
    // at a red light one looks about
    if (Math.abs(me.v) > 0.6 || !this.street) {
      this.eye = 2.2
      this.nth = -1
      return
    }
    const { cross } = this.C,
      a = cross - this.at(me)
    if (a < 8 || a > 70) return
    const sees = ['screen', 'crowd', 'screens', null, 'dog', 'over', null]
    this.eye -= dt
    if (this.eye < 0) {
      this.nth = about(sim, sees, this.nth + 1)
      this.eye = 4.2 + 3 * h(this.nth * 3.1 + Math.floor(sim.t))
    }
    const name = sees[this.nth],
      there = {
        screen: [cross + 12, -21, 16, 50],
        crowd: [cross - 2, 2, 1.2, 46],
        screens: [cross + 12, 30, 14, 48],
        dog: [cross - 16.6, -7.6, 1.6, 34],
        over: [cross, 12, 1.3, 40],
      }[name]
    if (there) this.gaze = { name, ...P(...there) }
  }

  // ---------------------------------------------------------------- every step of the night
  step(dt) {
    const { sim } = this,
      { net, me, weather: W } = sim,
      c = sim.cam,
      on = net.road(c.s) === this.road,
      s = c.s - this.road.from,
      p = net.pos(c.s, c.d, 0)
    this.mid ||= net.pos(this.from + this.C.cross, 4.6, 0)
    const far = Math.hypot(p[0] - this.mid[0], p[2] - this.mid[2])
    this.here = on ? s > 250 && s < this.road.L - 250 : far < 420 && !sim.lot?.here
    this.near = this.here && this.on(me)
    if (!this.near) {
      this.leaving = this.off = this.served = false
      if (this.rest) this.rest = null
      if (this.deal && this.deal.step !== 'goes') this.thanks(this.deal)
    }
    if (!this.here) {
      this.ear.crowd = this.ear.hum = this.ear.idle = 0
      this.crowd.ready = false
      return
    }
    this.t += dt
    this.wet = W.rain > (this.wet ? 0.06 : 0.14)
    const hour = (sim.clock / 3600) % 24,
      cam = on ? s - this.C.cross : clamp(p[0] - this.mid[0], -500, 500)
    // (it takes a moment to deal them all their places; that is done while they are too far away to be seen)
    if (!this.crowd.ready) this.crowd.fill(hour, (back) => this.walks(back))
    const [, , left] = this.phase(1),
      list = []
    this.green = this.walks(0)
    for (const o of [me, sim.friend, sim.chase, ...sim.cars, ...this.cars]) {
      if (o.off || (o === sim.chase && sim.view === 'inside') || o === undefined) continue
      if (!o.across && !o.parked && net.road(o.s) !== this.road) continue
      const a = this.at(o) - this.C.cross
      if (Math.abs(a - cam) > 170 && Math.abs(a) > 24) continue // (those at the crossing count from however far off)
      const back = o.dir < 0
      list.push([a, back ? (o.side ?? 9.2) + o.d : o.d, back ? Math.PI : o.psi || 0, o.v, HALF[o.type], BROAD[o.type]])
    }
    void left
    this.crowd.step(dt, { hour, share: busy(hour) * (this.wet ? 0.8 : 1), green: this.green, cars: list, cam, wet: this.wet })
    for (const o of this.cars) {
      if (o.across) this.crosses(o, dt)
      if (o.off || (o.parked && Math.abs(this.at(o) - s) > 200)) continue
      if (o.across) {
        sim.ride(o, dt)
        o.lamp = (sim.dark > 0.04 ? 1 : 0) + (o.hurt > 0 && (sim.t * 1.45) % 1 < 0.55 ? 6 : 0)
      }
    }
    const eyes = [p[0], p[1] + 1.1, p[2]]
    for (const f of this.folk) {
      if (Math.abs(f.at - s) > 90 && !f.path && f.level === 0) continue
      this.person(f, dt, eyes, Math.abs(c.v))
    }
    this.serves(dt)
    this.goes(dt)
    // ---- what is worth remembering: everybody walks, and you are the one who stands. Or you didn't.
    const before = this.C.cross - this.line(1, 1) - 2.2 - this.at(me)
    this.waits = this.street && this.green > 0 && before > -1.5 && before < 34 && Math.abs(me.v) < 0.5 ? (this.waits || 0) + dt : 0
    if (this.waits > 6) this.mark('scramble', 0.8)
    for (let i = 0; i < 4; i++) {
      const past = this.at(me) - this.C.lights[i] + this.line(i, 1)
      if (this.street && past > 0 && past < 6 && this.was?.[i] <= 0 && this.phase(i)[0] > 1 && me.v > 4)
        this.mark('signal', clamp(me.v / 25, 0.2, 1))
      ;(this.was ||= [])[i] = past
    }
    // whoever has fallen asleep at the wheel is driven on
    if (this.rest && !this.leaving && !this.busy && !this.quick && sim.idle > 40 && !sim.loner && this.deal?.step !== 'sheet') {
      this.leaving = true
      sim.auto = true
      sim.line = { d: me.d, v: 0, lane: -1.72 }
    }
    this.look(dt)
    this.lamp = ease(this.lamp || 0, this.deal && this.deal.step !== 'comes' && this.deal.step !== 'goes' && sim.dark > 0.2 ? 1 : 0, 4, dt)
    // ---- what there is to hear: people, as many as there are near you
    const open = this.rest && !this.rest.start ? 1 : 0.3
    this.window = ease(this.window || 0, open, 2, dt)
    let near = 0
    for (const w of this.crowd.all) if (!w.off) near += 1 / (1 + ((w.a - cam) ** 2 + (w.d - c.d) ** 2) / 200)
    this.ear.crowd = clamp(near / 40, 0, 1) * (0.35 + 0.65 * this.window)
    this.ear.hum = 0
    this.ear.idle = 0
  }
  // for how many more seconds one may walk over the big crossing, or could `back` seconds ago; 0 if the little man is red
  walks(back) {
    const [p, , left] = this.phase(1, this.sim.t - back)
    return p === 5 ? left : 0
  }

  // ---------------------------------------------------------------- for the shader
  // Where the big crossing's walkers are, into their own table.
  many(T, eye, tall) {
    const { net } = this.sim,
      base = this.from + this.C.cross,
      place = (a, d, y) => {
        const f = net.at(base + a)
        return { p: net.pos(base + a, d, y, f), h: Math.atan2(f.t[0], -f.t[2]), S: base + a }
      }
    return this.crowd.table(T, place, eye, tall, this.wet)
  }
  lights(frame) {
    const L = []
    if (!this.here) return L
    const { sim } = this,
      { me } = sim,
      s = sim.cam.s - this.from
    if (sim.dark > 0.1 && Math.abs(s - this.C.cross) < 130)
      for (const c of this.cars
        .filter((o) => o.across && !o.off && Math.abs(o.d - 4.6) < 34)
        .sort((a, b) => Math.abs(a.d - me.d) - Math.abs(b.d - me.d))
        .slice(0, 3)) {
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
      const f = frame(me)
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
    return L
  }
}
