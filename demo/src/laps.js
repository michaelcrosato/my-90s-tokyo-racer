import { HAS } from './ways.js'
import { Stop, people, LOT_ROW } from './stop.js'
import { HALF as LONG, WIDE } from './turns.js'
import { HALF, FINISH, PITS, BOXES, box, clock } from './track.js'
import { about } from './glance.js'

// Who is at the circuit tonight, and what goes on there. Somebody has rented it until the sun comes up, and whoever likes may drive. It is
// no race: a few people go round as well as they can, and make room for each other. The other coupe has come along. A clock at the line
// says how long you took for a lap, on a board further down, and nowhere else.
//
// Everything is placed by metres along the track (its first straight is the finishing straight, track.js) and to the right of its middle.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  ease = (cur, to, rate, dt) => to + (cur - to) * Math.exp(-rate * dt),
  h = (n) => {
    const s = Math.sin(n * 127.1) * 43758.5453
    return s - Math.floor(s)
  },
  Q = Math.PI / 2,
  APART = 2.45, // from the middle of one car to the middle of the one beside it, at least
  most = HALF - 0.95 // and how far from the middle of the track a car keeps
const WHITE = [0.8, 0.8, 0.77],
  RED = [0.42, 0.018, 0.012],
  SILVER = [0.44, 0.45, 0.47],
  BLUE = [0.022, 0.05, 0.2],
  BLACK = [0.02, 0.02, 0.024],
  YELLOW = [0.6, 0.4, 0.02],
  TAXI = [0.8, 0.55, 0.06],
  DARK = [0.03, 0.032, 0.04],
  DENIM = [0.05, 0.075, 0.14],
  OVERALL = [0.36, 0.04, 0.03]
// Who drives: a coupe (0) or a saloon (1), which kind of it, its paint, how much of what a car can do its driver gets out of it, and where
// on the lap it is when you come.
const OUT = [
  [0, 3, RED, 0.9, 0.2],
  [0, 4, YELLOW, 0.83, 0.42],
  [1, 2, WHITE, 0.79, 0.63],
  [1, 1, TAXI, 0.86, 0.82], // it has the night off
]
// and what stands in the pits: where, how far to the right, which way its nose points, and its paint
const PARKED = [
  [196, 17.2, -Q, 0, 4, BLUE],
  [236, 17.4, -Q, 'van', 2, SILVER],
  [292, 17.6, 0, 2, 2, WHITE],
  // and what is being worked on, in the open boxes
  [box(11), PITS.deep + 3.3, Q, 0, 3, RED],
  [box(8), PITS.deep + 3.2, Q, 0, 2, WHITE],
  [box(22), PITS.deep + 3.4, -Q, 0, 2, BLACK],
  [box(3), PITS.deep + 3.3, Q, 1, 2, SILVER],
]
const THERE = [
  // the first of them has a look at your tyres
  { at: 178, d: 19.6, face: -95, way: 'arms', has: ['cap'], top: OVERALL, legs: OVERALL, watch: true },
  // at the wall, with a watch in the hand, and next to them somebody who likes what they see
  { at: 151, d: 9.05, face: -78, way: 'can', has: ['cap'], top: OVERALL, legs: OVERALL, watch: true },
  { at: 152.3, d: 9.1, face: -100, way: 'arms', has: ['crew'], top: [0.04, 0.045, 0.16], legs: DARK, watch: true },
  { at: 226, d: 9.05, face: -84, way: 'stand', has: ['long'], top: [0.5, 0.42, 0.36], legs: DENIM, watch: true, cheers: true },
  // round the car with the open bonnet
  { at: 194.7, d: 15.6, face: 4, way: 'engine', has: ['torch'], top: OVERALL, legs: OVERALL },
  { at: 197.7, d: 15.4, face: -168, way: 'talk', top: BLACK, legs: DENIM },
  { at: 234.6, d: 18.1, face: 170, way: 'heels', top: [0.1, 0.1, 0.11], legs: DENIM },
  { at: 212, d: 19.7, face: -70, way: 'smoke', has: ['smoke'], top: DARK, legs: DARK, watch: true },
  // where the pits end, somebody with a stick that glows
  { at: 316, d: 10.2, face: 168, way: 'stand', has: ['baton', 'cap'], top: [0.55, 0.24, 0.02], legs: DARK, waves: true },
  // across the track, on the bank
  { at: 168, d: -13.4, face: 88, way: 'video', has: ['video'], top: [0.12, 0.14, 0.1], legs: DENIM, films: true },
  { at: 171.2, d: -14.2, face: 80, way: 'sit', top: DARK, legs: [0.32, 0.26, 0.17], watch: true },
  { at: 172, d: -14.2, face: 96, way: 'sit', has: ['long'], top: [0.35, 0.1, 0.12], legs: DARK, watch: true },
  { at: 205, d: -13.6, face: 84, way: 'can', has: ['can'], top: [0.2, 0.2, 0.22], legs: DENIM, watch: true },
  // and whoever looks after the bends
  { at: 772, d: 29, face: -90, way: 'arms', has: ['cap'], top: [0.55, 0.24, 0.02], legs: DARK, watch: true },
  { at: 1186, d: -29, face: 90, way: 'stand', has: ['cap'], top: [0.55, 0.24, 0.02], legs: DARK, watch: true },
  { at: 1930, d: -26, face: 90, way: 'stand', has: ['cap'], top: [0.55, 0.24, 0.02], legs: DARK, watch: true },
]

export class Laps extends Stop {
  constructor(sim) {
    super(sim, sim.net.circuit)
    this.T = this.road.track
    this.here = this.near = false
    // on the track they stand in the table where the city's traffic does, which has no business here
    this.out = OUT.map(([type, kind, col, pace, from], i) =>
      Object.assign(sim.mk(2 + i, type, { col, kind }), {
        run: { pace, from, o: 0, vo: 0, push: 0 },
        out: true,
        flake: kind === 1 && type ? 0 : 1,
        rim: type ? [0.42, 0.42, 0.44] : i % 2 ? [0.5, 0.42, 0.2] : [0.62, 0.6, 0.55],
        plate: type ? [0, (2 - kind) / 16] : [(i % 2) / 8, 0],
      }),
    )
    this.cars = PARKED.map(([at, d, psi, type, kind, col], i) =>
      Object.assign(sim.mk(LOT_ROW + i, type, { col, kind }), {
        parked: true,
        home: [at, d, psi],
        flake: col === WHITE || type === 2 ? 0 : 1,
        rim: [0.5, 0.5, 0.52],
        lamp: 0,
        plate: type === 0 ? [(i % 2) / 8, 0] : [(i % 3) / 16, 0],
      }),
    )
    this.folk = people(THERE)

    this.fresh()
  }
  fresh() {
    this.t = this.stood = 0
    this.rest = this.gaze = null
    this.calm = this.quick = 0
    this.eye = this.nth = undefined
    this.asked = {}
    this.lap = null // the one you are on
    this.best = this.last = null
    this.tidy = 0 // so many in a row without the grass
    this.show()
    for (const c of this.cars) {
      const [at, d, psi] = c.home
      Object.assign(c, { s: this.from + at, d, psi, v: 0, vd: 0, off: false, hurt: 0, brake: 0, up: 0, nod: 0, roll: 0, pitch: 0 })
    }
    this.gather()
  }

  // ---------------------------------------------------------------- where things are
  // metres along the track, from a little less than nothing just before the finishing straight
  at(c) {
    return this.T.near(c.s - this.from)
  }
  // is this car in the pits, or nearly?
  on(c, more = 0) {
    if (this.sim.net.road(c.s) !== this.road) return false
    const at = this.at(c)
    return at > PITS.from - more && at < PITS.to + more && c.d > HALF + 2.8
  }
  // what each wheel of your car stands on (track.js)
  under() {
    const { me, drive } = this.sim,
      c = Math.cos(me.psi),
      s = Math.sin(me.psi),
      at = me.s - this.from
    return drive.on.map((t) => this.T.under(at + t.x * c - t.y * s, me.d + t.x * s + t.y * c))
  }
  // how much slower everything goes on a wet track, as a share of the speed
  pace(S) {
    return Math.sqrt(1 - 0.32 * Math.min(1.2, this.sim.weather.slick(S, 20)))
  }

  // ---------------------------------------------------------------- coming and going
  // a car on the line, s metres along the track, as fast as it would be going there
  put(c, s, pace) {
    const { T, sim } = this
    Object.assign(c, { s: this.from + (((s % T.L) + T.L) % T.L), d: T.val(T.side, s), v: T.val(T.top, s) * pace * this.pace(this.from) })
    Object.assign(c, { vd: 0, off: false, dir: 1, hurt: 0, wait: 0, over: undefined, lane: 0, lamp: 1, own: 0, stay: true })
    Object.assign(c.run, { o: 0, vo: 0, push: 0 })
    c.psi = c === sim.me ? Math.atan(T.val(T.over, s)) : undefined
  }
  // Your car is put down at S. If that is here, everybody takes their places, and it says so.
  arrive(S) {
    const { sim, T } = this,
      { net, me, friend, cars } = sim
    this.leave()
    if (net.road(S) !== this.road) return false
    const at = S - this.from
    this.fresh()
    me.run = { pace: 0.84, o: 0, vo: 0, push: 0 }
    friend.run = { pace: 0.84, o: 0, vo: 0, push: 0 }
    this.put(me, at, 0.8)
    this.put(friend, at + 30, 0.8)
    this.mood = { spot: 26, until: 45, n: 0 }
    this.mine = 0.8
    for (const c of this.out) {
      this.put(c, at + c.run.from * T.L, c.run.pace)
      cars.push(c)
    }
    this.lap = { from: null, far: 0, off: 0, auto: true }
    this.was = undefined
    this.here = true
    return true
  }
  // where to set out from to be at S after so many seconds, if the car drives by itself
  before(S, secs) {
    const { T } = this
    let s = S - this.from
    for (let t = 0; t < secs; t += T.DS / (T.val(T.top, s) * 0.84 * this.pace(S))) s -= T.DS
    return this.from + (((s % T.L) + T.L) % T.L)
  }
  leave() {
    const { cars, me, friend } = this.sim
    for (const c of this.out) {
      const i = cars.indexOf(c)
      if (i > 0) cars.splice(i, 1)
      c.off = true
    }
    me.run = friend.run = null
    friend.psi = undefined
    this.here = this.near = false
    this.rest = this.gaze = null
    this.quick = 0
  }

  // ---------------------------------------------------------------- driving round
  // Everybody on the track, you as well, unless you stand in the pits.
  get all() {
    const { me, friend } = this.sim
    return [me, friend, ...this.out].filter((c) => !c.off && c.run && !this.on(c))
  }
  // What the driver of this car makes of what is around it: how fast to go now, and how far off the line, to pass somebody or to let
  // somebody pass. That is for the straights, and only if there is enough left of one. In between everybody stays behind whoever is there.
  plan(c, dt) {
    const { sim, T } = this,
      { net } = sim,
      q = c.run,
      s = c.s - this.from,
      line = T.val(T.side, s),
      room = T.room[Math.floor((((s % T.L) + T.L) % T.L) / T.DS) % T.n]
    q.free = T.val(T.top, s + c.v * 0.12) * q.pace * this.pace(c.s) // as fast as it would go by itself
    const with_line = T.val(T.over, s) * c.v // how fast the line crosses the track here
    let to = q.free * (1 - 0.025 * Math.abs(q.o)),
      aim = line,
      along = with_line, // and how fast what it goes by does
      let_by = false,
      closest = 99,
      haste = 1.5
    const room_to = [-most, most, 0, 0] // how far to each side there is nobody, and how fast whoever is there goes sideways
    for (const o of this.all) {
      if (o === c) continue
      const [ds, dd] = net.between(c.s, c.d, o.s, o.d, 90)
      if (ds === Infinity) continue
      const gap = Math.abs(ds) - LONG[c.type] - LONG[o.type],
        od = c.d + dd
      if (gap < 1.5) {
        // Side by side: nobody comes closer than that. (It takes a moment to stop going sideways, so whoever comes over quickly begins
        // sooner.) The slower one lets the other finish; and whoever isn't past when the bend comes drops back again.
        const side = Math.sign(dd) || 1,
          rush = Math.max(0, ((c.vd || 0) - (o.vd || 0)) * side),
          limit = od - side * (APART + (rush * rush) / 6)
        if (side > 0 && limit < room_to[1]) Object.assign(room_to, { 1: limit, 3: o.vd || 0 })
        if (side < 0 && limit > room_to[0]) Object.assign(room_to, { 0: limit, 2: o.vd || 0 })
        if (Math.abs(dd) < APART - 0.15) haste = 2.4
        if (ds > 0 && (room < 60 || Math.abs(dd) < APART - 0.5)) to = Math.min(to, o.v - 4)
        else if (ds > -3 && o.run.free > q.free + 0.4 && room > 60) to = Math.min(to, q.free * 0.88)
      } else if (ds > 0) {
        const there = T.val(T.side, s + ds) + q.o,
          quick = c.v - o.v
        if (gap > 10 + Math.max(0, quick) * 3 || (Math.abs(there - od) > APART && Math.abs(dd) > APART)) continue
        // behind it, and early enough on the brake if it is much slower
        const safe = Math.sqrt(6.5 * Math.max(0, gap - 3)),
          wait = Math.max(0, o.v + Math.min((gap - 2.2 - 0.15 * c.v) * 0.8, safe)),
          long = (c.v * (gap + 10)) / Math.max(1.5, q.free - o.v * 0.92),
          past = o.v < 5 || (q.free > o.v + 1.5 && room > long + 70)
        // Past it, on whichever side there is more room, but not before there is. Or there is no stopping behind it any more: then beside it.
        if (past || quick > safe + 1.5) {
          const side = od > 0.4 ? -1 : od < -0.4 || c.d > od ? 1 : -1
          aim = clamp(od + side * (APART + 0.35), -most, most)
          along = o.vd || 0
        }
        if (!past) to = Math.min(to, wait)
        else if (Math.abs(dd) < APART - 0.3) to = Math.min(to, Math.max(wait, o.v < 5 ? 3 : 0))
      } else if (gap < 26 && (o === sim.me && !sim.auto ? o.v > c.v + 1 || gap < 9 : o.run.free > c.v + 1)) {
        // somebody behind who would like to go faster
        q.push = Math.min(3, q.push + dt * (gap < 10 ? 1.4 : 0.8))
        if (q.push > 1.1 && room > 110 && gap < closest) {
          let_by = od
          closest = gap
        }
      }
    }
    q.push = Math.max(0, q.push - dt * 0.35)
    q.lets = 0
    if (let_by !== false && aim === line) {
      q.lets = let_by > line + 0.5 ? -1 : let_by < line - 0.5 ? 1 : line > 0 ? -1 : 1
      aim = clamp(let_by + q.lets * (APART + 0.4), -most, most)
      to *= 0.86
    }
    // whatever it wants, not into somebody's door
    const [lo, hi, vlo, vhi] = room_to
    if (lo > hi) {
      aim = (lo + hi) / 2
      to = Math.min(to, Math.max(9, c.v - 3))
    } else if (aim > hi) {
      aim = hi
      along = vhi
    } else if (aim < lo) {
      aim = lo
      along = vlo
    }
    // Off to that side, and back again, in no hurry. (The line itself goes from one side to the other, and whoever is beside it must not end
    // up on the grass.)
    const slow = 0.3 * Math.abs(c.v),
      hard = haste > 2 ? 4 : 2.4
    q.ao = clamp((clamp(aim, -most, most) - line - q.o) * haste * haste + 2 * haste * (along - with_line - q.vo), -hard, hard)
    q.vo = clamp(q.vo + q.ao * dt, -slow, slow)
    q.o = clamp(q.o + q.vo * dt, -most - line, most - line)
    return to
  }
  // one of the others: it goes where its driver wants it to
  drive(c, dt) {
    const { T, sim } = this,
      s = c.s - this.from,
      to = this.plan(c, dt),
      q = c.run,
      v = Math.max(1, c.v),
      a = clamp((to - c.v) * 2.4, -8.4 * this.pace(c.s) ** 2, Math.min(5.4, 165 / v))
    c.v = Math.max(0, c.v + a * dt)
    c.s = sim.net.go(c.s, c.v * dt)
    const line = T.val(T.side, s + c.v * dt)
    // (somebody has pushed it aside)
    if (Math.abs(line + q.o - c.d) > 0.25) q.o = c.d - line
    c.d = line + q.o
    c.vd = T.val(T.over, s) * c.v + q.vo
    c.brake = ease(c.brake, a < -2 ? 1 : 0, 14, dt)
    const pull = T.val(T.k, s) * c.v * c.v
    c.roll = ease(c.roll, clamp(pull * 0.0062, -0.055, 0.055), 5, dt)
    c.pitch = ease(c.pitch, clamp(a * 0.0034, -0.025, 0.02), 5, dt)
    c.hurt = Math.max(0, (c.hurt || 0) - dt)
    // it says so when it moves over for somebody
    c.wait = 0
    c.signal = q.lets
  }
  // The other coupe goes as fast as you do, now in front of you, now behind. There is nothing to win.
  company(dt) {
    const { sim, T } = this,
      { me, friend: c, net } = sim,
      m = this.mood,
      s = me.s - this.from
    if (c.off) return
    // how good you are: it is quick to see that, and slow to forget it, because behind somebody everybody is slow
    if (me.v > 6 && !this.near) {
      const k = clamp(me.v / (T.val(T.top, s) * this.pace(me.s)), 0.5, 1)
      this.mine = ease(this.mine, k, k > this.mine ? 0.3 : 0.03, dt)
    }
    const [gap] = net.between(me.s, me.d, c.s, c.d, T.L / 2)
    const room = T.room[Math.floor((c.s - this.from) / T.DS) % T.n]
    if ((m.until -= dt) < 0 && room > 250) {
      m.n++
      m.spot = m.spot > 0 ? -13 : 22 + 16 * h(m.n * 2.3)
      m.until = 45 + 45 * h(m.n * 4.1)
    }
    // Lost sight of you, or you have gone in? Round it goes, until you are there again.
    const lost = this.near || Math.abs(gap) > 260 || gap === Infinity
    const more = clamp((m.spot - gap) * 0.009, -0.22, 0.16)
    if (lost) c.run.pace = gap > 0 ? 0.72 : 0.9
    // it wants to be behind you: then it lets you by, but on a straight, where you can
    else if (m.spot < 0 && gap > 0) {
      c.run.pace = this.mine * (room > 120 ? 0.82 : 1)
      if (room > 120 && gap < 30) c.run.push = Math.max(c.run.push, 1.4)
    } else c.run.pace = this.mine + more
    c.run.pace = clamp(c.run.pace, 0.5, 0.97)
    this.drive(c, dt)
  }
  // Nobody at the wheel: your car drives round by itself, on the line, a little below what it could do.
  pilot(dt) {
    const { sim, T } = this,
      { me, drive: D } = sim,
      s = me.s - this.from,
      v = Math.max(4, D.u),
      q = (me.run ||= { pace: 0.84, o: 0, vo: 0, push: 0 }),
      in_pits = this.on(me)
    let to, line, over, k
    if (in_pits) {
      // out of the pits, past whoever stands there with a stick, and only then on to the track
      const at = this.at(me)
      to = at > 300 ? 21 : 13
      line = at < 330 ? 11.6 : 11.6 - 5 * clamp((at - 330) / 50, 0, 1)
      over = at < 330 ? 0 : -0.1
      k = 0
      q.o = me.d - T.val(T.side, s)
    } else {
      // where it has got to, if somebody has moved it
      if (Math.abs(T.val(T.side, s) + q.o - me.d) > 2)
        Object.assign(q, { o: me.d - T.val(T.side, s), vo: clamp(me.vd - T.val(T.over, s) * v, -3, 3) })
      me.v = D.u
      to = this.plan(me, dt)
      line = T.val(T.side, s) + q.o
      over = T.val(T.over, s) + q.vo / v
      k = T.val(T.k, s + v * 0.24) + (q.ao || 0) / (v * v)
    }
    // off the road, or pointing somewhere else: slowly, and without a heavy foot
    const lost = Math.abs(me.d) > HALF + 0.6 && !in_pits
    if (lost) to = Math.min(to, Math.max(13, v - 1.2))
    if (Math.abs(me.psi) > 0.5) to = Math.min(to, 8)
    const slope = in_pits ? 0 : ((T.val(T.top, s + 3) ** 2 - T.val(T.top, s) ** 2) / 6) * q.pace ** 2,
      a = clamp((to - D.u) * 2.2 + clamp(slope, -8, 0) * (D.u > to - 2 ? 1 : 0), -8.6 * D.wet, 4.5),
      need = a + D.held_back
    return {
      steer: 0,
      help: true,
      askew: 0,
      bend: k * v * v + clamp((line - me.d) * 3, -4, 4) + (over * v - me.vd) * 3.2,
      gas: clamp(need / Math.max(0.8, D.reach), 0, 1),
      brake: need < -0.3 ? clamp((-need - 0.1) / 9.4, 0, 1) : 0,
      shift: 0,
    }
  }

  // ---------------------------------------------------------------- the clock at the line
  timing(dt) {
    const { sim, T } = this,
      { me, drive: D } = sim,
      s = me.s - this.from,
      was = this.was ?? s,
      q = this.lap
    this.was = s
    let on = s - was
    if (on > T.L / 2) on -= T.L
    if (on < -T.L / 2) on += T.L
    if (Math.abs(on) > 30) return void Object.assign(q, { from: null, far: 0 }) // you were put down somewhere else
    q.far += on
    if (sim.auto) q.auto = true
    // all four wheels off the asphalt: that is off
    const off = !this.near && Math.min(...D.on.map((t) => Math.abs(me.d + t.x * Math.sin(me.psi) + t.y * Math.cos(me.psi)))) > HALF + 0.7
    q.off = off ? q.off + dt : q.off
    if (!(was < FINISH && s >= FINISH && on > 0)) return
    const t = sim.t - ((s - FINISH) / Math.max(0.01, on)) * dt // it wasn't exactly now
    if (q.from !== null && q.far > T.L * 0.94 && !q.auto) this.lapped(t - q.from, q.off < 0.25)
    else if (q.auto) this.tidy = 0
    this.lap = { from: t, far: 0, off: 0, auto: sim.auto || this.near }
  }
  lapped(time, clean) {
    const { best } = this
    this.last = time
    this.tidy = clean ? this.tidy + 1 : 0
    if (clean) {
      if (best === null) this.mark('lap', 0.6, { time })
      else if (time < best - 0.05) this.mark('best', clamp((best - time) / 3, 0.2, 1), { time })
      this.best = Math.min(best ?? time, time)
      if (this.tidy >= 3) this.mark('laps', clamp(this.tidy / 8, 0.3, 1), { n: this.tidy })
    }
    this.show()
  }
  // what stands on the board over the finishing straight: 1'18"42
  show() {
    this.board = { last: clock(this.last), best: clock(this.best) }
  }

  // ---------------------------------------------------------------- every step of the night
  step(dt) {
    const { sim } = this,
      { me, net, weather: W } = sim
    this.here = net.road(sim.cam.s) === this.road
    if (!this.here) return
    const c = sim.cam,
      p = net.pos(c.s, c.d, 0),
      eyes = [p[0], p[1] + 1.1, p[2]]
    this.near = this.on(me)
    this.t += dt
    if (!this.near && this.rest) this.rest = null
    if (this.rest && !this.rest.start) this.stood += dt
    this.timing(dt)
    this.company(dt)
    for (const o of this.out) if (!o.off) this.drive(o, dt)
    for (const o of this.cars) o.v = o.vd = 0
    this.wet = W.rain > (this.wet ? 0.06 : 0.14)
    for (const f of this.folk) if (!f.off && Math.abs(this.T.near(this.from + f.at - c.s)) < 260) this.person(f, dt, eyes, Math.abs(c.v))
    this.remember(dt)
    this.visit(dt)
    this.look(dt)
    // somebody at the wall likes you, and somebody at the end of the pits sees to it that you get out
    const at = this.at(me)
    for (const f of this.folk) {
      if (f.cheers) f.do = !this.near && me.v > 20 && Math.abs(at - f.at) < 30 ? 'cheer' : f.home.way
      if (f.waves) f.do = this.near && me.v > 1 && at > 190 ? 'baton' : f.home.way
    }
    // what there is to hear of it in there: whoever stands round the car with the open bonnet, and the tubes
    const open = this.rest && !this.rest.start ? 1 : 0.3
    this.window = ease(this.window || 0, open, 2, dt)
    this.ear.hum = this.near ? 0.6 * this.window : 0
    this.ear.crowd = this.near ? (0.5 * this.window) / (1 + ((at - 196) / 22) ** 2) : 0
  }
  // what is worth telling afterwards
  remember(dt) {
    const { sim } = this,
      { me, drive: D } = sim
    if (sim.auto || this.near) return void (this.lost = 0)
    const [, , , what] = this.T.under(me.s - this.from, me.d)
    // out there, and back again under one's own steam
    if (what === 'gravel') this.lost = Math.max(2, this.lost || 0)
    else if (what === 'grass') this.lost = Math.max(1, this.lost || 0)
    else if (this.lost && Math.abs(me.d) < HALF && D.u > 5) {
      this.mark(this.lost > 1 ? 'gravel' : 'grass', 0.5)
      this.lost = 0
    }
    // that taxi
    const taxi = this.out[3],
      [ds] = sim.net.between(me.s, me.d, taxi.s, taxi.d, 40)
    if (ds !== Infinity) {
      if (this.taxi < -4.4 && ds > 4.4 && me.v > 8) this.mark('taxi', 0.8)
      if (Math.abs(ds) > 4.4) this.taxi = ds
    } else this.taxi = 0
  }
  // while you stand in the pits
  visit(dt) {
    const { asked, stood, sim } = this,
      { me } = sim,
      f = this.folk[0],
      at = this.at(me),
      free = 14.4 // so far to the right nothing stands in the way, neither your car nor the noses of the others
    if (this.rest && !this.rest.start && !this.quick) {
      if (stood > 3 && !asked.tyres && me.d < free - 1.3 && Math.abs(me.psi) < 0.3 && Math.abs(at - f.home.at) < 45) {
        // somebody has a look at your tyres
        asked.tyres = 'comes'
        f.bits |= HAS.torch
        this.walk(
          f,
          [
            [f.home.at, free],
            [at + 2.3, free],
            [at + 2.3, me.d + 1.9],
          ],
          () => {
            f.do = 'heels'
            f.face = Math.PI + 0.35
            asked.tyres = 'looks'
            asked.since = 0
          },
        )
      }
      if (stood > 45) this.mark('stop', clamp(stood / 200, 0.3, 1))
    }
    if (asked.tyres !== 'looks') return
    asked.since += dt
    if (asked.since < 6 && this.rest) return
    asked.tyres = 'done'
    if (this.rest) this.mark('tyres', 0.7)
    f.do = 'stand'
    f.bits &= ~HAS.torch
    this.walk(
      f,
      [
        [f.at, free],
        [f.home.at, free],
        [f.home.at, f.home.d],
      ],
      () => {
        f.do = f.home.way
        f.face = (f.home.face * Math.PI) / 180
      },
    )
  }
  dry(f) {
    return f.d > 18.8
  }
  // what the one with the camera looks at in the meantime
  look(dt) {
    const { sim, asked } = this,
      f = this.folk[0],
      P = (at, d, y, zoom, foc) => ({ p: this.spot(at, d, y), zoom, foc }),
      at = this.at(sim.me)
    if (!this.rest || this.rest.start || this.quick > 0.02) return (this.gaze = null)
    if (asked.tyres === 'looks') return (this.gaze = P(f.at, f.d, 0.75, 50, 3))
    if (asked.tyres === 'comes') return (this.gaze = P(f.at, f.d, 1.2, 48))
    // whoever comes by on the track, a box, the board, the wall
    const sees = ['box', 'track', null, 'board', 'wall', null]
    this.eye = (this.eye ?? 6) - dt
    if (this.eye < 0) {
      this.nth = about(sim, sees, (this.nth ?? -1) + 1)
      this.eye = 5 + 4 * h(this.nth * 3.1)
    }
    const name = sees[this.nth ?? -1],
      next = BOXES.open.map(box).find((s) => s > at + 4) ?? box(27),
      q = { box: [next, PITS.deep + 2, 1.2, 40], track: [at + 40, -2, 0.8, 46], board: [251, 0, 6.2, 26], wall: [226, 9, 1.4, 34] }[name]
    this.gaze = q ? { name, ...P(...q) } : null
  }
  // nothing moves about here that needs a lamp of its own
  lights() {
    return []
  }
}
