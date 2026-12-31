import { Tape } from './tape.js'
import { t } from './lang.js'
import { lately } from './glance.js'

// What the tape shows when nobody comes. After ten seconds in the garage without a hand on anything, it plays by itself: one scene
// after the other, wound on in between, until somebody touches something. Then you are back in the garage, and nothing has happened:
// your tape, your weather and your dashboard are as you left them.
//
// Every scene is one take, with no cut in it, so that it can also be filmed by itself: attract.clips has their names, and
// attract.play(name) plays one from its beginning and says when it is over (that is how my-game-matrix asks for it).
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  soft = (x) => {
    const k = clamp(x, 0, 1)
    return k * k * (3 - 2 * k)
  },
  // from one value to the next, at the times given: [[when, what], ...]
  over = (P, x) => {
    let i = 0
    while (i < P.length - 2 && x > P[i + 1][0]) i++
    const [a, u] = P[i],
      [b, v] = P[i + 1]
    return u + (v - u) * soft((x - a) / (b - a))
  },
  LEFT = -1.72,
  RIGHT = 1.72,
  HOUR = (h, m) => (h - 2) * 3600 + (m - 47) * 60 - 11 // what the camcorder's clock says, in seconds after the tape's first minute
export const WAIT = 10 // seconds with nobody there
const APART = 0.45 // how long it is wound on between two scenes, on either side of the cut

// The night on the card of the last scene, as a tape keeps it (see pack in tape.js): when, what, and where.
const NIGHT = (() => {
  const marks = [
    [150, 'quiet', 'pass', 'pass.one', 'town', { who: 'taxi' }],
    [390, 'quiet', 'tunnel', 'tunnel.one', 'long'],
    [640, 'quiet', 'sight', 'sight.tower', 'tower'],
    [1500, 'quiet', 'bridge', 'bridge.one', 'bridge'],
    [2320, 'loud', 'slide', 'slide.one', 'quays'],
    [2790, 'quiet', 'coffee', 'coffee.one', 'park'],
    [4550, 'way', 'patrol', 'patrol.one', 'park'],
    [6100, 'loud', 'close', 'close.paper', 'towers', { who: 'truck' }],
    [8200, 'way', 'taxi', 'taxi', 'backs'],
    [9500, 'way', 'dawn', 'dawn', 'bridge'],
  ]
  return {
    t: 5180,
    m: 118400,
    top: 47,
    marks: marks.map(([clock, side, kind, id, at, o], i) => ({
      no: i + 1,
      clock,
      t: clock,
      side,
      kind,
      id,
      at,
      v: 1,
      q: 0.8,
      nth: 0,
      ...o,
    })),
    sum: { quiet: 5.6, loud: 4.2, cost: 0.4, way: 3 },
    roads: ['loop', 'bay', 'park', 'towers', 'circuit'],
  }
})()

// set: where it is and what is going on. step(dt, t): what happens in it. long: how many seconds.
const SCENES = {
  // between the towers in the rain, with all their signs on the road
  neon: {
    long: 10,
    set: (Q) => Q.scene({ road: 'towers', s: 2150, d: RIGHT, sky: 'rain', pace: 23, clock: HOUR(2, 58) }),
  },
  // out of the garage
  garage: {
    long: 6.4,
    set: (Q) => {
      Q.home({ cam: 'tape' })
      Q.D.night.key()
    },
  },
  // side by side over the big bridge
  bridge: {
    long: 11,
    set: (Q) => {
      Q.scene({ road: 'bay', s: 1500, d: LEFT, pace: 27, clock: HOUR(3, 12), friend: [6, RIGHT] })
      const { sim: S } = Q.D
      Object.assign(S.mood, { beside: true, spot: 1.5, until: 1e9, n: 3 })
    },
    step: (Q, dt, x) =>
      (Q.D.sim.head = [
        over(
          [
            [0, 0],
            [3.4, 0],
            [5, 0.62],
            [8, 0.62],
            [9.6, 0],
          ],
          x,
        ),
        0,
      ]),
  },
  // the long tunnel, on film, with the needle where it shouldn't be
  tunnel: {
    long: 9,
    set: (Q) => {
      Q.scene({ road: 'loop', s: 1290, d: RIGHT, pace: 47, v: 38, cam: 'film', clock: HOUR(3, 20), friend: [34, RIGHT] })
      // (where they all play over and over, the needle is only in it if nobody has seen it for five minutes: glance.js)
      const { shown } = Q.kept,
        { watch } = Q.D.sim.op
      Q.needle = !Q.looping || !lately({ shown, watch }, 'speed')
      if (Q.needle) shown.speed = watch + 6
    },
    step: (Q, dt, x) => (Q.D.sim.op.look = Q.needle && x > 3.4 && x < 6.2 ? 'speed' : 'road'),
  },
  // down to the parking area at walking pace
  parking: {
    long: 13,
    set: (Q) => Q.lot({ at: 62, d: LEFT, v: 6, clock: HOUR(3, 31), alone: true }),
    step: (Q, dt, x) => {
      const { lot } = Q.D.sim
      Q.look(x < 2.2 ? null : x < 7.6 ? lot.sight('crew') : x < 11.8 ? lot.sight('machines') : null)
    },
  },
  // somebody has bought two
  coffee: {
    long: 9.5,
    set: (Q) => {
      Q.lot({ at: 114.4, d: -6.45, rest: true, clock: HOUR(3, 34) })
      const { lot } = Q.D.sim,
        f = lot.folk[0]
      Object.assign(f, { at: 120.4, d: -10.6 })
      lot.coffee()
      lot.stood = 4
    },
  },
  // sideways, in second, in the rain
  slide: {
    long: 7.6,
    set: (Q) => {
      Q.scene({ road: 'loop', s: 294.45, d: -0.558, sky: 'rain', v: 21.37, view: 'behind', clock: HOUR(3, 40), alone: true })
      const { sim: S } = Q.D
      S.drive.auto = S.auto = false
      S.drive.gear = 2
      S.loner = true
      Q.was = undefined
    },
    step: (Q, dt, x) => Q.sideways(x),
  },
  // the works at night, filmed from the car behind
  works: {
    long: 10,
    set: (Q) => Q.scene({ road: 'link', s: 860, d: LEFT, pace: 30, view: 'behind', cam: 'film', clock: HOUR(3, 47), friend: [30, RIGHT] }),
  },
  // whatever is on the dashboard does what it says
  dashboard: {
    long: 10,
    set: (Q) => Q.home({ cam: 'tape' }),
    step: (Q, dt, x) => {
      const { dash } = Q.D
      Q.at(x, dt, [
        [0.8, () => dash.focus('cam')],
        [2.2, () => dash.turn(1)],
        [3.7, () => dash.turn(1)],
        [5.0, () => dash.focus('sky')],
        [6.2, () => dash.turn(1)],
        [7.4, () => dash.focus('view')],
        [8.6, () => dash.press('view')],
      ])
    },
  },
  // where to? A finger goes from place to place on the road map
  map: {
    long: 10.4,
    dice: 16,
    set: (Q) => Q.home({ cam: 'tape' }),
    step: (Q, dt, x) => {
      const { dash } = Q.D
      Q.at(x, dt, [
        [0.4, () => dash.focus('map')],
        [1.5, () => dash.press('map')],
        [3.9, () => dash.focus('bay')],
        [5.1, () => dash.focus('park')],
        [6.5, () => dash.focus('link')],
        [7.8, () => dash.focus('circuit')],
        [9.5, () => dash.tap()],
      ])
    },
  },
  // out of the tunnel, and there is the red tower
  tower: {
    long: 9,
    set: (Q) => Q.scene({ road: 'loop', s: 2150, d: LEFT, pace: 25, clock: HOUR(3, 55) }),
    step: (Q, dt, x) => Q.look(x > 2.2 && x < 7.6 ? { p: [-1430, 170, 620], zoom: 48, foc: 60 } : null),
  },
  // everybody go home, please
  patrol: {
    long: 12,
    set: (Q) => {
      Q.lot({ at: 114.4, d: -6.45, rest: true, clock: HOUR(4, 2) })
      const { lot } = Q.D.sim
      lot.can = 1
      lot.close(88)
      lot.closing.said = 1
    },
    step: (Q, dt, x) => Q.at(x, dt, [[0.4, () => Q.D.sim.events.push('speaker')]]),
  },
  // and down the Bayshore, one behind the other
  convoy: {
    long: 11,
    set: (Q) => {
      Q.scene({ road: 'bay', s: 3800, d: LEFT, pace: 26, view: 'behind', clock: HOUR(4, 9), alone: true })
      Q.D.sim.lot.line_up([1, 2, 3, 4, 5])
    },
    // through a long lens, so that they come together
    step: (Q, dt, x) => {
      Q.D.sim.tele = over(
        [
          [0, 2.6],
          [11, 1.5],
        ],
        x,
      )
    },
  },
  // hours at the parking area, in seconds
  hours: {
    long: 11,
    set: (Q) => {
      Q.lot({ at: 114.4, d: -6.45, rest: true, clock: HOUR(4, 24) })
      const { lot } = Q.D.sim
      lot.can = 1
      lot.rest.t = 5
      lot.asked = { coffee: 'yours', friend: true, rev: -99, ship: true, car0: true, car1: true }
      lot.stood = 30
      lot.stays = 0 // everybody goes home in the meantime
    },
    step: (Q, dt, x) => (Q.D.sim.input.steer = x < 10 ? 1 : 0),
  },
  // an hour north of all that: past the pits, and into the first bend
  circuit: {
    long: 12.4,
    dice: 14,
    set: (Q) => Q.track({ s: 2080, share: 0.94, gap: 18, clock: HOUR(4, 41) }),
  },
  // and the long straight, with a hill at the end of it, when it gets light
  sunrise: {
    long: 12,
    dice: 15,
    set: (Q) => Q.track({ s: 1246, share: 0.92, gap: 20, clock: HOUR(5, 16) }),
    step: (Q, dt, x) => Q.look(x > 4.6 && x < 8.4 ? { p: [2900, 150, -11810], zoom: 50, foc: 60 } : null),
  },
  // and home over the bridge, when it gets light
  morning: {
    long: 11,
    set: (Q) => {
      Q.scene({ road: 'bay', s: 1540, d: LEFT, pace: 25, clock: HOUR(5, 31), friend: [28, LEFT] })
      Q.D.sim.lot.can = 1
    },
  },
  // home again. The tape comes out, and on its card one reads what kind of a night it was
  card: {
    long: 11.4,
    dice: 17,
    set: (Q) => {
      Q.home({ cam: 'tape' })
      Q.D.sim.tape.unpack(structuredClone(NIGHT))
    },
    step: (Q, dt, x) => {
      const { dash } = Q.D
      Q.at(x, dt, [
        [0.4, () => dash.focus('eject')],
        [1.5, () => dash.press('eject')],
        [6.2, () => dash.turn(1)],
        [9.9, () => dash.press()],
      ])
    },
  },
}
export const NAMES = Object.keys(SCENES)
// What everybody else on the road does is up to dice, and every scene has its own, so that another one in between changes none of them.
const DICE = NAMES.filter((n) => !SCENES[n].dice)

export class Attract {
  // told: { others(), changed() }: is this a night with others, and it has begun or ended
  constructor(D, told) {
    Object.assign(this, { D, told, on: false, name: null, x: 0, looping: false, done: null, idle: 0, kept: null })
  }
  // how many seconds the scene on the screen takes
  get long() {
    return SCENES[this.name]?.long ?? 0
  }
  // ---------------------------------------------------------------- from outside
  // One scene, whatever is on the screen. The promise is kept when it is over, or when somebody touches something.
  play(name) {
    if (!SCENES[name]) return Promise.reject(new Error(`There is no clip called ${name}. There are: ${NAMES.join(', ')}.`))
    if (this.told.others()) return Promise.reject(new Error('This is a night with others.'))
    this.looping = false
    this.done?.()
    this.begin(name)
    return new Promise((done) => (this.done = done))
  }
  // all of them, over and over
  loop() {
    if (this.on || this.told.others()) return
    this.looping = true
    this.begin(NAMES[0])
  }
  // somebody is there
  stop() {
    if (!this.on) return
    const { sim: S, night, dash, rec } = this.D,
      k = this.kept,
      { done } = this
    Object.assign(this, { on: false, looping: false, name: null, done: null, kept: null })
    S.tape = k.tape
    S.t = Math.max(S.t, k.t)
    Object.assign(S, { pace: 28, loner: false, hold: null, eyes: null, tele: k.tele, head: [0, 0], meter: this.meter })
    Object.assign(S.input, { steer: 0, gas: 0, brake: 0, shift: 0 })
    Object.assign(S.weather, k.weather)
    Object.assign(S.mood, { beside: false, cruise: 0, until: 0, part: false })
    S.lot.can = k.can
    S.op.shown = k.shown
    this.D.book?.dress(S)
    dash.guest = false
    dash.set = k.set
    rec.search = 0
    dash.apply()
    night.park(k.from)
    dash.wake()
    dash.clear()
    S.events.push('play')
    this.told.changed()
    done?.()
  }

  // ---------------------------------------------------------------- from one scene to the next
  begin(name) {
    const { sim: S, night, dash } = this.D

    if (!this.on) {
      // what belongs to whoever sits here is put away, and there is another tape in the camera
      const { mode, seed, late } = S.weather
      this.kept = {
        set: structuredClone(dash.set),
        tape: S.tape,
        t: S.t,
        weather: { mode, seed, late, hold: null, door: 0 },
        can: S.lot.can,
        tele: S.tele,
        shown: S.op.shown,
        from: night.state === 'garage' ? night.from : { S: S.me.s, clock: S.t + S.hour },
      }
      S.tape = new Tape(S)
      this.D.book?.dress(S, true) // (and it is the car as it was when these were filmed)
      this.on = true
      dash.guest = true // nothing is kept of what it does to the dashboard
      this.told.changed()
    }
    this.name = name
    this.x = 0
    this.idle = 0
    dash.clear()
    S.lot.can = 0
    S.op.shown = {} // (what has been in the picture before is nothing to this scene)
    SCENES[name].set(this)
    // the camera is used to the light already
    this.meter ??= S.meter
    S.meter = [this.meter[0], 0.5, 0.5]
    S.jolt = 0
    S.events.length = 0
  }
  // before every step of the night
  step(dt) {
    if (!this.on) return
    const { sim: S, rec } = this.D,
      it = SCENES[this.name]
    this.x += dt
    if (this.x > 0.15) S.meter = this.meter
    if (this.idle) {
      // nobody has asked for another one: back to the garage
      this.idle += dt
      if (this.idle > 4) this.stop()
      return
    }
    it.step?.(this, dt, this.x)
    if (this.looping) {
      const near = Math.min(this.x, it.long - this.x),
        quick = this.D.dash.still ? 0 : 1 - soft(near / APART) // (for some people a cut is better)
      if (this.name !== 'hours' || near < APART) rec.search = quick
      if (this.x >= it.long) this.begin(NAMES[(NAMES.indexOf(this.name) + 1) % NAMES.length])
    } else if (this.x >= it.long) {
      this.idle = dt
      const { done } = this
      this.done = null
      done?.()
    }
  }
  // what the video deck writes on it
  lines(any) {
    const { dash } = this.D,
      // on the map only where the finger is, and on the card nothing: there is nobody to press anything
      own = { dashboard: () => dash.words(), map: () => dash.words().slice(0, 1), card: () => [] }[this.name]?.()
    if (!this.looping) return own || []
    if (this.x > SCENES[this.name].long - APART) return [{ text: '▶▶', size: 1.15 }]
    if (own) return own
    return this.name === NAMES[0] || this.x < 3.4 ? [{ text: 'NIGHT TAPE', size: 1.5 }, { text: '' }, { text: t(any) }] : [{ text: t(any) }]
  }

  // ---------------------------------------------------------------- what the scenes are made with
  // things that happen at a certain moment
  at(x, dt, list) {
    for (const [when, f] of list) if (x >= when && x - dt < when) f()
  }
  look(at) {
    this.D.sim.eyes = at || null
  }
  // the dashboard, set for this scene
  dials({ cam = 'tape', view = 'inside', sky = 'dry' }) {
    const { dash, sim: S } = this.D
    dash.set = { ...structuredClone(this.kept.set), cam, view, sky, wipe: 'auto', shake: 2, gears: 'auto' }
    Object.assign(S, { eyes: null, hold: null, head: [0, 0], tele: 1, gaze: null, loner: false, stuck: 0 })
    Object.assign(S.input, { steer: 0, gas: 0, brake: 0, shift: 0 })
    dash.apply()
  }
  // Somewhere on the road. The same dice every time, so it is the same scene every time.
  scene(o) {
    const { sim: S, net, night, dash } = this.D,
      { weather: W } = S,
      r = [...net.roads, net.circuit].find((q) => q.name === o.road)
    this.dials(o)
    S.t = 2000 + 100 * (SCENES[this.name].dice ?? DICE.indexOf(this.name))
    S.pace = o.pace ?? 28
    Object.assign(S.mood, { spot: 24, beside: false, until: 1e9, cruise: 0, part: false, order: 0 })
    Object.assign(W, { mode: o.sky || 'dry', seed: 11, late: 0, hold: null, door: 0 })
    night.road({ S: r.from + o.s, d: o.d, clock: o.clock })
    S.stops = 0
    S.me.v = o.v ?? Math.min(S.pace, S.me.v)
    S.drive.roll_at(S.me.v)
    S.auto = true
    S.idle = 99
    const { friend } = S
    if (o.friend) {
      const [ahead, d] = o.friend
      Object.assign(friend, { off: false, s: net.go(S.me.s, ahead), d, lane: d, v: S.me.v, over: undefined, vo: 0 })
    } else if (o.alone || o.sky === 'rain') Object.assign(friend, { off: true, again: 1e9 })
    if (o.alone) for (const c of S.cars.slice(2)) if (c.dir > 0) Object.assign(c, { off: true, again: S.t + 30 })
    if (S.view !== dash.set.view) S.film(dash.set.view, false)
    S.drive.auto = true
    Object.assign(S.op, { look: 'road', until: 1e9 }) // nobody looks at anything unless the scene says so
  }
  // round the circuit from s on, using so much of what the car can do, and the other coupe so many metres ahead
  track({ s, share, gap, ...o }) {
    const { sim: S } = this.D,
      { me, friend, laps } = S
    this.scene({ road: 'circuit', s, pace: 99, ...o })
    laps.put(me, s, share)
    laps.put(friend, s + gap, share)
    me.run.pace = laps.mine = share
    Object.assign(laps.mood, { spot: gap, until: 1e9 })
    S.drive.roll_at(me.v)
  }
  // at the parking area
  lot(o) {
    this.scene({ road: 'park', s: this.D.net.park.lot.from + o.at, ...o })
    const { sim: S } = this.D,
      { lot } = S
    lot.stays = 1e9 // nobody comes before their time
    if (!o.rest) return
    S.friend.off = true
    S.friend.again = 1e9
    Object.assign(S.me, { v: 0, psi: 0 })
    S.drive.roll_at(0)
    lot.rest = { t: 3, start: 0, rpm: 0 }
    lot.stop = o.at
    Object.assign(S, { engine: 0, beam: 0, lit: 0.42 })
    for (let i = 0; i < 40; i++) S.step(1 / 60)
  }
  // in the garage
  home(o) {
    const { night, dash } = this.D
    this.dials(o)
    night.park(this.kept.from)
    dash.wake()
  }
  // Second gear, a wet bend, a heavy foot, and nobody's help. A flick of the wheel brings the tail round, and then it is held there with a
  // little lock against it and with the gas. (The numbers are what was left of some 70,000 tries on an empty road.)
  sideways(x) {
    const { sim: S } = this.D,
      { me, drive: D, input: I, net } = S,
      beta = Math.atan2(D.w, Math.max(3, D.u)),
      off = beta + 0.498, // from how far round it should be
      bend = net.at(net.go(me.s, 13)).k * 30
    Object.assign(I, { keys: false, help: false, along: false, shift: 0, brake: 0 })
    if (x < 0.119) Object.assign(I, { steer: clamp(bend - (0.558 + me.d) * 0.2, -1, 1), gas: 0.4 })
    else if (x < 0.796) Object.assign(I, { steer: 0.641, gas: 1 })
    else if (x < 5.095)
      Object.assign(I, {
        steer: clamp(1.22 * off - 0.02 - 0.125 * (me.d - 0.963), -1, 1),
        gas: clamp(0.804 + 1.125 * off + 25.5 * (off - (this.was ?? off)), 0, 1),
      })
    else Object.assign(I, { steer: Math.abs(beta) < 0.12 ? clamp(bend - (1 + me.d) * 0.12 - me.vd * 0.1, -0.6, 0.6) : 0, gas: 0.3 })
    this.was = off
    S.idle = 0
  }
}
