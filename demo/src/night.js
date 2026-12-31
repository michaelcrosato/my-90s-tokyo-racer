import { SHUTTER } from './roads.js'
import { STOPS } from './sim.js'
import { DOOR } from './garage.js'
import { DAY } from './sky.js'

// How a night goes: the garage, the key, the shutter, a piece of tape wound on, and then the road. There is no menu before it and
// none in between. What stands still can be put right on the dashboard (dash.js); everything else is driving.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  soft = (x) => {
    const t = clamp(x, 0, 1)
    return t * t * (3 - 2 * t)
  }
export const EARLY = -(15 * 60 + 38) // the clock in the garage, before the tape's first minute on the road
const WOUND = 2.7, // how long the tape is wound on, in seconds, and how many times faster than it was recorded
  FAST = 14,
  HOURS = 420, // and how much further the clock runs on in one of those seconds, while you stand somewhere
  SWEEP = 0.7 // and how long it takes when somebody turns the clock, however far

export class Night {
  constructor(D) {
    this.D = D
    this.state = 'drive' // garage, start, wind, drive, held
    this.t = 0
    this.from = null // where the drive begins, and what the camcorder's clock says then
    this.easy = false
    this.goal = null // what o'clock it is about to be, while the tape is wound on or back to there
    this.live = this.firm = false // a night with others goes on while you look at the dashboard; and in some there is no time to
    this.cut = false // no winding on: straight from the garage to the road
    this.said = () => {} // somebody may want to know
  }
  get driving() {
    return this.state === 'drive'
  }
  set(state) {
    if (this.goal) this.arrive()
    this.state = state
    this.t = 0
    this.said(state)
  }

  // ---------------------------------------------------------------- the garage
  park(from = {}) {
    const { sim, rec, panel, roll } = this.D
    this.from = { S: sim.net.loop.from + 560, clock: 0, ...from }
    sim.park()
    sim.hour = EARLY + this.from.clock - sim.t
    sim.weather.hold = null
    sim.weather.door = 0
    sim.weather.settle(EARLY + this.from.clock)
    sim.jolt = 0.7
    rec.search = rec.still = 0
    rec.fresh = true
    roll(0)
    panel.put('key', [0, 0, 1.05], undefined, 30)
    panel.put('tag', [0, 0, 0.02])
    this.set('garage')
  }
  // somebody turns the key
  key() {
    if (this.state !== 'garage') return
    this.nose = 0
    this.set('start')
  }
  // Enough of that: straight on to the road.
  skip() {
    if (this.state === 'start' || this.state === 'garage') this.wind(1.5)
    else if (this.state === 'wind') this.t = Math.max(this.t, this.long - 0.35)
  }
  start(dt) {
    const { sim: S, panel, roll } = this.D,
      t = this.t,
      at = (x) => t >= x && t - dt < x,
      { me, events } = S
    // the key: contact, then the starter, and back
    if (at(0.02)) {
      panel.put('key', [0, 0, -0.5], undefined, 26)
      panel.put('tag', [0, 0, 0.55], undefined, 7)
      events.push('key')
    }
    if (at(0.5)) {
      panel.put('key', [0, 0, -1.32], undefined, 30)
      events.push('starter')
    }
    if (at(1.32)) {
      panel.put('key', [0, 0, -0.5], undefined, 18)
      panel.put('tag', [0, 0, -0.28], undefined, 6)
      S.engine = 1
      S.shake = 0.2
      events.push('fire')
    }
    if (at(1.9)) panel.put('tag', [0, 0, 0.05], undefined, 4)
    const turning = t > 0.5 && t < 1.32
    if (turning) S.engine = 0.25
    // the lamps come on with the contact, sag while the starter pulls, and settle
    S.lit += ((t < 0.05 ? 0 : turning ? 0.45 + 0.2 * Math.sin(t * 40) : 1) - S.lit) * Math.min(1, dt * 16)
    if (at(1.95)) {
      S.beam = 0.6
      events.push('switch')
    }
    if (S.beam && S.beam < 1) S.beam = Math.min(1, S.beam + dt * 2.5)
    // the shutter
    if (at(2.05)) events.push('shutter')
    const up = clamp((t - 2.15) / 2.2, 0, 1)
    if (up > 0 && up < 1) S.shake = Math.max(S.shake, 0.012)
    S.weather.door = up
    roll((DOOR[1] + 0.06) * (up < 1 ? up * up * (1.6 - 0.6 * up) : 1))
    if (t < 1.36) {
      S.rpm = turning ? 210 + 60 * Math.sin(t * 37) : 0
      S.bump = turning ? 0.12 : 0
      S.still(dt)
      if (turning) S.shake = Math.max(S.shake, 0.05)
      return
    }
    // it wakes with a start and calms down; then, when there is room enough under the shutter, off
    if (t < 2.95) {
      S.rpm = 950 + 1500 * Math.exp(-(t - 1.36) * 2.4) * Math.min(1, (t - 1.32) * 12)
      S.bump = 0
      return S.still(dt)
    }
    S.creep(dt, { steer: 0, wheel: 0, gas: 0.27 + 0.4 * soft((t - 2.95) / 1.1), brake: 0, shift: 0 })
    const s = me.s - S.net.garage.from
    if (s > SHUTTER - 2.3 && !this.nose) {
      this.nose = 1 // over the threshold, front wheels and back
      S.shake += 0.16
      events.push('sill')
    }
    if (s > SHUTTER + 1.4 && this.nose === 1) {
      this.nose = 2
      S.shake += 0.13
      events.push('sill')
    }
    if (s > SHUTTER + 5.5 || t > 10) this.wind()
  }

  // ---------------------------------------------------------------- wound on
  // Whoever plays the tape has seen the way to the expressway often enough.
  wind(long = WOUND) {
    const { sim: S, rec } = this.D
    if (this.cut) {
      this.road(this.from)
      S.auto = true
      S.idle = 99
      S.jolt = 0.8
      S.events.push('play')
      return
    }
    this.nose = 0
    this.long = long
    this.c0 = S.t + S.hour
    // so far back that it gets there in the time it is wound on for
    S.jump(
      S.net.road(this.from.S).track
        ? S.laps.before(this.from.S, long + (FAST - 1) * (long - 0.35))
        : S.net.go(this.from.S, -28 * (S.net.road(this.from.S).ease || 1) * FAST * long * 0.72),
    )
    S.auto = true
    S.idle = 99
    S.jolt = 1
    // the car only turns off to the parking area by itself if that is where you were
    S.stops = S.net.road(this.from.S).quiet ? 1 : 0
    // whatever it did in between: what counts is the weather it had when the drive began
    S.weather.hold = this.from.clock
    S.weather.door = 0
    S.weather.settle(this.from.clock)
    rec.fresh = true
    S.events.length = 0
    S.events.push('wind')
    this.set('wind')
  }
  winding(dt) {
    const { sim: S, rec } = this.D,
      p = this.t / this.long,
      quick = soft(this.t / 0.3) * soft((this.long - this.t) / 0.4),
      n = 1 + Math.round((FAST - 1) * quick),
      { glass } = S.weather,
      up = glass.up
    S.rush = n // (somebody has to know that this isn't how time goes by for whoever watches)
    let first = null
    for (let i = 0; i < n; i++) {
      S.idle = 99
      S.auto = true
      S.step(dt)
      first ||= S.prev
    }
    S.rush = 1
    S.prev = first
    glass.was = up
    S.events = S.events.filter((e) => e === 'wind')
    S.hour = this.c0 + (this.from.clock - this.c0) * soft(p) - S.t
    rec.search = quick
    if (this.t < this.long) return dt * n
    rec.search = 0
    S.hour = this.from.clock - S.t
    S.weather.hold = null
    S.stops = STOPS
    S.jolt = Math.max(S.jolt, 0.8)
    S.events.push('play')
    this.set('drive')
    return dt * n
  }
  // Somebody has put the clock right, or wrong: from then on it is that late, so many seconds after midnight, on the same day. The light goes
  // with it. The weather has a time of its own.
  clock(secs) {
    const { sim: S } = this.D,
      more = secs - (((S.clock % DAY) + DAY) % DAY)
    S.hour += more
    S.weather.late += more
    if (this.state === 'garage') this.from.clock += more
    S.look_up()
    S.relight()
  }
  // The same, turned by hand on the dashboard. The tape is wound on until it is that late, or back, whichever is shorter, and one sees the light go
  // along; it still ends on the day it began on. In the garage there is nothing to see of that, and for some people a cut is better.
  clock_to(secs) {
    const { sim: S } = this.D
    if (this.state !== 'held' || this.live || this.cut) return this.clock(secs)
    if (!this.goal) S.events.push('wind')
    this.goal = { secs, way: ((((secs - S.clock + DAY / 2) % DAY) + DAY) % DAY) - DAY / 2, t: 0, p: 0 }
  }
  // what o'clock it is, or is about to be, in seconds after midnight
  get late() {
    return this.goal?.secs ?? ((this.D.sim.clock % DAY) + DAY) % DAY
  }
  sweep(dt) {
    const { sim: S, rec } = this.D,
      g = this.goal,
      p = soft((g.t += dt) / SWEEP),
      more = (p - g.p) * g.way
    g.p = p
    S.hour += more
    S.weather.late += more
    S.look_up()
    S.relight()
    rec.still = 0
    rec.search = 0.6 * Math.sin(Math.PI * p)
    if (g.t < SWEEP) return
    this.arrive()
    rec.still = this.easy ? 0 : 1
    S.events.push('held')
  }
  arrive() {
    const { secs } = this.goal
    this.goal = null
    this.D.rec.search = 0
    this.clock(secs)
  }
  // You stand at the parking area or in the pits, and push the stick to the right: the night goes by. People come and go, it rains and stops raining,
  // and if you wait long enough, it gets light, and dark again. Says how much time went by in this field, or nothing if it is an ordinary one.
  lapse(dt) {
    const { sim: S, rec } = this.D,
      { yard: lot, weather: W, input: I } = S,
      // (or somebody is working on your car: then it is over sooner than one thinks)
      want = lot.rest && !lot.rest.start && ((lot.rest.t > 0.8 && I.steer > 0.45) || lot.busy) && !this.firm && !this.live
    if (!want && !lot.quick) return 0
    if (want && !lot.quick) S.events.push('wind')
    lot.quick = clamp(lot.quick + (want ? dt / 0.6 : -dt / 0.4), 0, 1)
    const quick = soft(lot.quick),
      n = 1 + Math.round((FAST - 1) * quick),
      up = W.glass.up,
      more = lot.busy ? (dt * 60 * lot.busy.mins) / lot.busy.long : dt * HOURS * quick * quick
    if (lot.busy) lot.busy.t += dt
    S.rush = n
    let first = null
    for (let i = 0; i < n; i++) {
      S.step(dt)
      first ||= S.prev
    }
    S.prev = first
    W.glass.was = up
    S.rush = 1
    S.hour += more
    W.late += more
    // (one hears the tape, and somebody at work, and the bell when they are done)
    if (!lot.busy) S.events = S.events.filter((e) => /^(wind|bell|stamp)$/.test(e))
    rec.search = 0.3 * quick
    if (!lot.quick) S.events.push('play')
    return dt * n
  }
  // straight on to the road, with nothing before it: for a round with others, and for the tools
  road(from = {}) {
    const { sim: S, rec } = this.D
    this.from = { S: S.net.loop.from + 560, clock: 0, ...from }
    S.stops = STOPS
    S.jump(this.from.S, this.from.d)
    S.hour = this.from.clock - S.t
    S.look_up()
    S.relight()
    S.weather.hold = null
    S.weather.settle(this.from.clock)
    rec.search = rec.still = 0
    rec.fresh = true
    this.set('drive')
  }

  // ---------------------------------------------------------------- held
  // easy: only your hands are busy. The car stands, and the world outside goes on.
  hold(on = this.state === 'drive', easy = false) {
    if (on === (this.state === 'held') || (on && (this.state !== 'drive' || this.firm))) return
    const { sim: S, rec } = this.D,
      soft = easy || this.easy
    this.easy = on && easy
    rec.still = on && !this.live && !easy ? 1 : 0
    if (!soft) {
      S.jolt = Math.max(S.jolt, on ? 0.35 : 0.6)
      S.events.push(on ? 'held' : 'play')
    }
    this.set(on ? 'held' : 'drive')
  }

  // One field of the night. Says how much time went by in it, and how much of that the shutter was open for.
  step(dt) {
    const { sim: S } = this.D
    this.t += dt
    if (this.state === 'drive') {
      const gone = this.lapse(dt)
      if (gone) return [gone, gone * 0.92]
      S.step(dt)
    } else if (this.state === 'start') this.start(dt)
    else if (this.state === 'wind') {
      const gone = this.winding(dt)
      return [gone, gone * 0.92]
    } else if (this.state === 'held' && this.live) {
      // with others about, nothing can be held: the car looks after itself while you look for a switch
      S.auto = true
      S.idle = 99
      S.step(dt)
    } else if (this.state === 'held' && this.easy) {
      Object.assign(S.input, { steer: 0, gas: 0, brake: 0, shift: 0 })
      S.auto = false
      S.idle = 0
      S.step(dt)
    } else {
      if (this.goal) this.sweep(dt)
      S.still(dt)
      // whatever the last joint in the road has done to the car dies away, and whoever films no longer has to lean against the bend
      S.bump *= Math.exp(-7 * dt)
      S.pull *= Math.exp(-3 * dt)
      S.acc *= Math.exp(-3 * dt)
    }
    return [dt, 0]
  }
}
