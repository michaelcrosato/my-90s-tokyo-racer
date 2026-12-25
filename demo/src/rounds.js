import { LANE, OPEN } from './roads.js'
import LIST from './rounds.json'

// The short jobs a night can be made of. 52in1 deals them (its session protocol calls them challenges), and each begins in the
// middle of things: already rolling, with whoever is needed on the road. A moment takes a few seconds, the others 2½, 5 or 10
// minutes. What they are called and what they ask is in rounds.json, because the page's head has to say it too.
//
// set: puts everybody in their place, the same on every copy. watch: looks once every step and says how far you got;
// `lost` ends it, and so does reaching the target.
const L = -LANE / 2,
  R = LANE / 2,
  KMH = 3.6,
  round = (x, n = 1) => Math.round(x * 10 ** n) / 10 ** n
export { LIST }

// only you on the road, rolling
const alone = (S, name, s, d, v) => {
  const { net, me, friend } = S,
    r = net.roads.find((r) => r.name === name)
  S.jump(r.from + s, d)
  friend.off = true
  friend.again = 1e9
  for (const c of S.cars) if (c !== me && c !== friend) Object.assign(c, { off: true, again: 1e9, once: true, stay: false })
  me.v = v
  S.drive.roll_at(v)
  S.line = { d, v: 0, lane: d }
  S.auto = false
  S.idle = 0
  return r
}
// somebody else: which of the cars (2 to 8 are saloons and 15 to 17 trucks that go your way), how far ahead, in which lane, how fast
const guest = (S, row, ahead, d, v) =>
  Object.assign(S.cars[row], {
    off: false,
    s: S.net.go(S.me.s, ahead),
    d,
    lane: d,
    over: undefined,
    vo: 0,
    vd: 0,
    v,
    own: v,
    stay: true,
    hurt: 0,
    wait: 0,
    ds: undefined,
  })
const touched = (S) => (S.lastBang ?? -1) > S.round.from
// Held against a wall a car goes round every bend by itself. A graze is forgiven, that is not.
const grinding = (S, o) => (o.along = (o.along || 0) + (S.rub > 0 ? o.dt : 0)) > 0.9

export const ROUNDS = {
  exit: {
    set: (S) => {
      alone(S, 'loop', 2710 - 226, R, 30)
      guest(S, 17, 4, L, 26.5)
      guest(S, 5, -24, L, 29)
    },
    watch: (S, o) => {
      const r = S.net.road(S.me.s)
      if (r.name === 'bay') return { score: 1 }
      return { score: 0, lost: grinding(S, o) || S.net.past(r, 2710, S.me.s - r.from) > OPEN + 6 }
    },
  },
  tower: {
    set: (S) => {
      alone(S, 'loop', 2565, L, 20)
      S.auto = true
      S.pace = 20
    },
    // the car looks after itself, all you have to do is look
    looks: true,
    watch: (S, o) => {
      const { me, net } = S,
        f = net.at(me.s),
        p = net.pos(me.s, me.d, 1),
        to = Math.atan2(-1430 - p[0], -(620 - p[2])),
        gaze = Math.atan2(f.t[0], -f.t[2]) + me.psi + S.op.ay,
        off = Math.abs(Math.atan2(Math.sin(to - gaze), Math.cos(to - gaze)))
      o.seen = off < 0.3 ? (o.seen || 0) + o.dt : 0
      return { score: o.seen > 0.35 ? 1 : 0 }
    },
  },
  thread: {
    set: (S) => {
      alone(S, 'bay', 1560, R, 33)
      guest(S, 6, 48, R, 18)
      guest(S, 3, 79, L, 18)
      guest(S, 7, 110, R, 18)
    },
    watch: (S, o) => {
      const gone = [6, 3, 7].filter((k) => S.net.between(S.me.s, 0, S.cars[k].s, 0, 400)[0] < -5).length
      o.best = Math.max(o.best || 0, gone)
      return { score: o.best, lost: touched(S) }
    },
  },
  needle: {
    set: (S) => alone(S, 'bay', 1500, L, 19.4),
    // on the needle, and a hand from somebody else on the wheel
    hold: 'speed',
    along: true,
    watch: (S, o) => {
      const on = Math.abs(S.me.v * KMH - 100) < 4
      o.now = on ? (o.now || 0) + o.dt : 0
      o.best = Math.max(o.best || 0, o.now)
      return { score: Math.min(5, round(o.best)) }
    },
  },
  barrels: {
    set: (S) => alone(S, 'loop', 2710 - 92, -0.55, 30),
    watch: (S, o) => {
      const r = S.net.road(S.me.s),
        nose = S.net.past(r, 2710, S.me.s - r.from) + 2.2,
        still = Math.abs(S.me.v) < 0.25,
        near = nose > 14.4 && nose < 24.8
      o.stood = still && near ? (o.stood || 0) + o.dt : 0
      return { score: o.stood > 0.25 ? 1 : 0, lost: nose > 24.8 || r.name !== 'loop' }
    },
  },
  sideways: {
    set: (S) => {
      alone(S, 'towers', 150, R, 17)
      S.drive.auto = false
      S.drive.gear = 2
    },
    help: false,
    watch: (S, o) => {
      const D = S.drive
      if (Math.abs(Math.atan2(D.w, Math.max(3, Math.abs(D.u)))) > 0.17 && S.me.v > 5) o.all = (o.all || 0) + o.dt
      return { score: Math.min(1.5, round(o.all || 0)) }
    },
  },
  level: {
    set: (S) => {
      alone(S, 'bay', 1420, R, 27)
      Object.assign(S.friend, { off: false, s: S.net.go(S.me.s, 30), d: L, lane: L, v: 27, vd: 0, vo: 0, over: undefined })
      S.mood.cruise = 27
    },
    watch: (S, o) => {
      const [ds, dd] = S.net.between(S.me.s, S.me.d, S.friend.s, S.friend.d, 200)
      if (Math.abs(ds) < 4.6 && Math.abs(dd) > 1.5) o.all = (o.all || 0) + o.dt
      return { score: Math.min(2, round(o.all || 0)) }
    },
  },
  stuck: {
    set: (S) => {
      alone(S, 'loop', 2740, R, 32)
      S.stuck = 37
    },
    watch: (S, o) => {
      o.t = (o.t || 0) + o.dt
      return { score: Math.min(LIST.stuck.seconds, round(o.t)), lost: touched(S), lasts: true }
    },
  },
  fast: {
    set: (S) => {
      alone(S, 'loop', 1235, R, 22)
      guest(S, 4, 34, R, 24)
      guest(S, 6, 150, L, 27)
    },
    watch: (S, o) => {
      o.best = Math.max(o.best || 0, S.me.v * KMH)
      return { score: Math.min(160, Math.floor(o.best)), lost: grinding(S, o) }
    },
  },

  calm: {
    set: (S) => S.jump(S.net.roads[1].from + 960, R),
    watch: (S, o) => {
      o.t = (o.t || 0) + o.dt
      o.slow = S.me.v * KMH < 80 ? (o.slow || 0) + o.dt : 0
      return { score: Math.min(150, Math.floor(o.t)), lost: touched(S) || o.slow > 2, lasts: true }
    },
  },
  bridge: {
    set: (S) => S.jump(S.net.loop.from + 1460, L),
    watch: (S, o) => {
      // how far along the way there and back
      const r = S.net.road(S.me.s),
        s = S.me.s - r.from
      if (r.name === 'bay') {
        o.over = true
        o.best = Math.max(o.best || 0, 1250 + s)
      } else if (r.name === 'loop' && o.over && s > 5200) o.best = 7400
      else if (r.name === 'loop' && !o.over) o.best = Math.max(o.best || 0, Math.min(1250, s - 1460))
      const km = o.best === 7400 ? 7.4 : Math.min(7.3, round((o.best || 0) / 1000))
      return { score: Math.max(0, km) }
    },
  },
  roads: {
    set: (S) => S.jump(S.net.loop.from + 1900, L),
    watch: (S, o) => {
      const r = S.net.road(S.me.s)
      if (!r.quiet) (o.on ||= new Set()).add(r.name)
      if (!o.on) return { score: 0 }
      return { score: o.on.size }
    },
  },
}
// So many laps of the circuit without a wheel on the grass, and nobody else there. It begins in the last bend, at an easy pace.
for (const id of ['lap', 'laps'])
  ROUNDS[id] = {
    set: (S) => {
      const { me, laps, friend } = S
      S.jump(S.net.circuit.from + 2010)
      for (const c of [friend, ...laps.out]) Object.assign(c, { off: true, again: 1e9 })
      laps.put(me, 2010, 0.7)
      S.drive.roll_at(me.v)
      S.auto = false
      S.idle = 0
    },
    watch: (S, o) => {
      o.best = Math.max(o.best || 0, S.laps.tidy)
      return { score: Math.min(LIST[id].target, o.best) }
    },
  }
// and three that are simply a tape to fill, of different lengths
for (const id of ['reel', 'cassette', 'night'])
  ROUNDS[id] = {
    set: (S) => S.jump(S.net.loop.from + 560, R),
    most: true,
    watch: (S) => ({ score: S.tape.marks.length }),
  }

// One of them, being played. step() after every step of the night; `over` once there is something to report.
export class Round {
  constructor(sim, id) {
    this.sim = sim
    this.id = ROUNDS[id] ? id : 'thread'
    this.it = ROUNDS[this.id]
    this.is = LIST[this.id]
    this.score = 0
    this.over = null
    sim.tape.fresh()
    Object.assign(sim, { pace: 28, stuck: 0 })
    sim.mood.cruise = 0
    sim.drive.auto = true
    for (const c of sim.cars) c.once = c.stay = false
    this.it.set(sim)
    sim.round = this
    this.from = sim.t
    this.o = { dt: 0 }
  }
  get left() {
    return this.is.seconds - (this.sim.t - this.from)
  }
  step(dt) {
    if (this.over) return
    const { sim: S, it, is } = this
    this.o.dt = dt
    const q = it.watch(S, this.o)
    this.score = Math.max(this.score, q.score)
    if (q.lost) this.end(false)
    else if (!it.most && this.score >= is.target) this.end(true)
  }
  // the clock has run out
  late() {
    if (this.over) return
    const { it, is } = this,
      lasts = it.watch(this.sim, { ...this.o, dt: 0 }).lasts
    if (lasts) this.score = is.target
    this.end(!!lasts)
  }
  end(won) {
    const { it, is } = this
    // what is counted is the target exactly when it has been reached
    if (won) this.score = is.target
    else if (!it.most) this.score = Math.min(this.score, is.target - (/^(seconds|km)$/.test(is.label) && is.target < 100 ? 0.1 : 1))
    this.over = { score: Math.max(0, round(this.score)), target: is.target, ...(it.most ? {} : { won }) }
  }
}
