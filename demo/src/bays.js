import { Stop, people, LOT_ROW } from './stop.js'
import { about } from './glance.js'

// Two places out in the country where the road is a few metres wider: at the top of the pass, and above the beach. There is nothing to do there.
// One pulls in on the left, the engine goes off, the window comes down, and one hears what there is to hear. Whoever likes can have the tape wound on
// until it gets light over the sea.
//
// `at` is metres from where the place begins, `d` metres to the right of the middle of the road.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  ease = (cur, to, rate, dt) => to + (cur - to) * Math.exp(-rate * dt),
  h = (n) => {
    const s = Math.sin(n * 127.1) * 43758.5453
    return s - Math.floor(s)
  }
const DARK = [0.03, 0.032, 0.04],
  DENIM = [0.05, 0.075, 0.14]
// Who else is there, their cars (where, which way it points, what and which kind of it, its paint), and what one would look at: how far ahead, how far
// to the right, how high up, and how close.
const WHO = {
  shonan: {
    folk: [
      { at: 45.2, d: -9.55, face: -84, way: 'stand', top: [0.5, 0.42, 0.36], legs: DENIM, watch: true },
      { at: 46.1, d: -9.6, face: -96, way: 'stand', has: ['long'], top: [0.35, 0.1, 0.12], legs: DARK },
      { at: 8.6, d: -7.2, face: -178, way: 'can', has: ['can'], top: [0.12, 0.14, 0.1], legs: DARK, watch: true },
    ],
    cars: [[52, -7.6, 0, 'estate', 3, [0.8, 0.8, 0.77]]], // they have come for the waves
    sights: [[90, -160, 6, 58], [260, -50, 14, 50], [30, -240, 2, 44], null],
  },
  hakone: {
    folk: [
      { at: 53.4, d: -6.1, face: 86, way: 'smoke', has: ['smoke'], top: DARK, legs: DARK, watch: true },
      { at: 54.6, d: -5.9, face: 98, way: 'arms', has: ['crew'], top: [0.04, 0.045, 0.16], legs: DENIM, watch: true },
      { at: 40.5, d: -6.0, face: 60, way: 'video', has: ['video'], top: [0.32, 0.26, 0.17], legs: DENIM, films: true },
    ],
    cars: [
      [51, -8.0, 0, 0, 3, [0.42, 0.018, 0.012]],
      [57.5, -8.0, 0, 0, 2, [0.8, 0.8, 0.77]],
    ],
    sights: [[160, 90, 2, 56], null, [60, 160, -20, 50], [400, 40, 60, 52]],
  },
}

export class Bay extends Stop {
  constructor(sim, road) {
    super(sim, road, road.bay[0])
    this.what = road.name
    this.long = road.bay[1] - road.bay[0]
    this.lanes = [-2.1, -1.3]
    this.here = this.near = false
    const { folk, cars, sights } = WHO[road.name]
    this.sights = sights
    this.cars = cars.map(([at, d, psi, type, kind, col], i) =>
      Object.assign(sim.mk(LOT_ROW + i, type, { col, kind }), {
        parked: true,
        home: [at, d, psi],
        flake: 0,
        rim: [0.46, 0.46, 0.48],
        plate: [0, 0],
      }),
    )
    this.folk = people(folk)
    this.fresh()
  }
  fresh() {
    this.rest = this.gaze = null
    this.leaving = this.off = false
    this.calm = this.quick = this.stood = 0
    this.eye = 4
    this.nth = -1
    for (const c of this.cars) {
      const [at, d, psi] = c.home
      Object.assign(c, { s: this.from + at, d, psi, v: 0, vd: 0, hurt: 0, brake: 0, up: 0, nod: 0, roll: 0, pitch: 0, lamp: 0, off: false })
    }
    this.gather()
  }
  on(c, more = 0) {
    const at = this.at(c)
    return this.sim.net.road(c.s) === this.road && c.d < -5.5 && at > (more < 0 ? -4 : -14) && at < this.long + (more < 0 ? 4 : 14)
  }
  get movers() {
    const { me, friend, cars } = this.sim
    return [me, friend, ...cars.filter((o) => o !== me && o !== friend && !o.off && o.dir > 0), ...this.cars]
  }
  coming(at) {
    return this.sim.cars.some(
      (o) => o !== this.sim.me && !o.off && o.dir > 0 && o.d < 0.4 && this.at(o) - at > -16 - o.v * 3.5 && this.at(o) - at < 8,
    )
  }

  step(dt) {
    const { sim } = this,
      { net, me, weather: W } = sim,
      c = sim.cam,
      p = net.pos(c.s, c.d, 0)
    this.mid ||= net.pos(this.from + this.long / 2, 0, 0)
    this.here = Math.hypot(p[0] - this.mid[0], p[2] - this.mid[2]) < 330
    this.near = this.here && this.on(me)
    if (!this.near) {
      this.leaving = this.off = false
      this.stood = 0
      if (this.rest) this.rest = null
    }
    if (!this.here) return
    this.wet = W.rain > (this.wet ? 0.06 : 0.14)
    const eyes = [p[0], p[1] + 1.1, p[2]]
    for (const f of this.folk) this.person(f, dt, eyes, Math.abs(c.v))
    if (this.rest && !this.rest.start) this.stood += dt
    if (this.stood > 16) this.mark('rest', clamp(this.stood / 120, 0.4, 1), { what: this.what === 'hakone' ? 'pass' : 'sea' })
    // Nobody is in a hurry here. Only after minutes somebody takes it that whoever sits at the wheel has fallen asleep.
    if (this.rest && !this.leaving && !this.quick && sim.idle > 240 && !sim.loner) {
      this.leaving = true
      sim.auto = true
      sim.line = { d: me.d, v: 0, lane: -1.72 }
    }
    // what the one with the camera looks at: not at the car
    this.gaze = null
    if (this.rest && !this.rest.start && this.quick < 0.02) {
      const names = this.sights.map((q, i) => q && this.what + i)
      this.eye -= dt
      if (this.eye < 0) {
        this.nth = about(sim, names, this.nth + 1)
        this.eye = 7 + 5 * h(this.nth * 3.1)
      }
      const q = this.sights[this.nth]
      if (q) {
        const f = net.at(me.s)
        this.gaze = {
          name: names[this.nth],
          p: [0, 1, 2].map((i) => f.p[i] + f.t[i] * q[0] + f.r[i] * q[1] + (i === 1 ? q[2] : 0)),
          zoom: q[3],
        }
      }
    }
    this.window = ease(this.window || 0, this.rest && !this.rest.start ? 1 : 0.3, 2, dt)
  }
  lights() {
    return []
  }
}
