import * as THREE from 'three/webgpu'
import { mod, LANE, OPEN, APART, DRUMS, BAY } from './roads.js'
import { Drive } from './drive.js'
import { Tape } from './tape.js'
import { Weather } from './weather.js'
import { LOT_ROW } from './stop.js'
import { Lot } from './lot.js'
import { Laps } from './laps.js'
import { City } from './city.js'
import { Bay } from './bays.js'
import { shore } from './hills.js'
import { HALF, WIDE } from './turns.js'
import { BODIES, shape, deal, full } from './others.js'
import { GLANCES, ROAD, choose } from './glance.js'
import { START, sunAt, lamps, light } from './sky.js'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  lerp = (a, b, t) => a + (b - a) * t,
  ease = (cur, to, rate, dt) => to + (cur - to) * Math.exp(-rate * dt)
const h = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}
const noise = (t, s) => {
  const i = Math.floor(t),
    f = t - i,
    u = f * f * (3 - 2 * f)
  return (h(i + s * 31.7) * (1 - u) + h(i + 1 + s * 31.7) * u) * 2 - 1
}
export const STOPS = 0.6 // how likely it is that the car, left to itself, pulls in at the parking area
export const COUPES = 2,
  SEDANS = 13,
  TRUCKS = 9,
  GHOSTS = 3, // friends on other machines, see-through
  ROWS = COUPES + SEDANS + TRUCKS,
  OURS = 17, // when the roads are full so many more on your side
  MORE = OURS + 22 // and so many on both
// Which car a model draws stands in a table of slots: [first slot, how many]. The close ones get the detailed model, the rest a plain one, and beyond FAR
// metres one of two boxes and four lamps.
export const SLOTS = {},
  FAR = 120
let slots = 0
for (const [name, { close }] of Object.entries(BODIES)) slots = (SLOTS[name] = [slots, close])[0] + close
for (const more of ['Far', 'Tiny'])
  for (const [name, { plain }] of Object.entries(BODIES)) slots = (SLOTS[name + more] = [slots, plain])[0] + plain
// The table: eight numbers of four for each row. First the cars that are always on the road, and the friends, from 40 the headlights, from 44 all
// the other lights that move, from 64 the cars at the parking area, from 92 the people there, from 108 the shadows under cars, in 120 the driver's
// left hand, for the shadow it throws on the map, from 128 the cars that come by day, and from 176 once more whoever shines and is near, for
// whatever mirrors them. The slots come last, a number each, eight to a row. (They used to stand in the eighth column of everybody's rows, and two of the
// people at the parking area had the number of a car for the colour of their trousers.)
export const NOBODY = 63, // a row of the table far below the road
  DAY_ROW = 128,
  SEEN = 176,
  SLOT_ROW = SEEN + ROWS + GHOSTS,
  TABLE = SLOT_ROW + Math.ceil(slots / 8),
  slotAt = (k) => (SLOT_ROW * 8 + k) * 4 // where in the table that is
const PAINT = [
    [0.78, 0.78, 0.75], // white, white and white again: it was that decade
    [0.05, 0.05, 0.06],
    [0.78, 0.78, 0.75],
    [0.42, 0.43, 0.45],
    [0.08, 0.1, 0.17],
    [0.76, 0.75, 0.7],
    [0.05, 0.11, 0.09],
  ],
  TAXI = [
    [0.8, 0.55, 0.06],
    [0.1, 0.3, 0.16],
    [0.7, 0.12, 0.05],
    [0.12, 0.16, 0.42],
  ]

const van = { ...shape('van'), kind: 1, col: PAINT[0], flake: 0 },
  LATE = {
    2: { ...van, ...shape('light'), kind: 3, plate: [1 / 16, 1 / 16] },
    5: van,
    7: { ...van, ...shape('light'), kind: 3, plate: [0, 1 / 16] },
    10: { ...van, ...shape('estate') },
  }
const L = -LANE / 2, // the middle of the left lane, and of the right one
  R = LANE / 2,
  MASS = [1300, 1350, 5200, 11000] // of a coupe, a saloon, a truck, a bus

export class Sim {
  constructor(net, dynData, sh) {
    this.net = net
    this.D = dynData
    this.sh = sh
    this.view = 'inside'
    this.t = 0
    this.hand = 0 // the time of whoever holds the camera: it goes on while the night stands still
    this.rush = 1 // how many times faster than that the night goes by, while the tape is wound on
    this.hour = 0 // what the camcorder's clock says beyond that, in seconds
    this.engine = this.lit = this.beam = 1 // is it running, is the dashboard lit, are the headlights on
    this.on = { kerb: 0, grass: 0, gravel: 0 } // what is under your wheels besides the road: how many of the four, as a share
    this.dome = 0 // the little lamp in the roof
    this.day = 0 // how light it is, from 0 to 1
    this.high = -40 // how high the sun stands, in degrees
    this.dark = 1 // how much of the street lamps is on
    this.awake = 0 // and how much of the city is up
    this.full = 0 // how full the roads are
    this.sweep = 0 // the needles go all the way up once when you turn the key
    this.gaze = null // something in the cabin to look at: { at, zoom, lean }
    this.page = 0 // how much of the picture is paper: the camera lets in more light for it
    this.torch = null // a small lamp held at it: { p, to, much }
    this.bones = null // and the hand in front of it (arms.js)
    this.eyes = null // and something out there: { p, zoom, foc }
    this.auto = true
    this.idle = 99
    // what your hands and feet do. keys: they are all or nothing; help: the car is a good driver's (drive.js); along: it goes along with
    // the lane by itself
    this.input = { steer: 0, gas: 0, brake: 0, shift: 0, keys: false, help: true, along: false }
    this.head = [0, 0] // the right stick: how far you turn your head to the right, and up
    this.jolt = 0
    this.shake = 0
    this.thud = [] // when it last hit each of the drums before an exit
    this.events = []
    this.glass = [0, 0]
    this.lens = 0.003
    this.focus = 18
    this.fov = 70
    this.shape = 4 / 3 // how wide the picture is for its height
    this.meter = [0.052, 0.045, 0.1]
    this.maxGain = 1 / 25
    this.drive = new Drive()
    this.weather = new Weather(net)
    this.lot = this.laps = this.city = null // the parking area, the circuit, and the street in town
    this.sheet = null // somebody holds a sheet out to you: which of the five it is from (city.js)
    this.tape = new Tape(this)
    this.pace = 28 // how fast the car likes to go when it drives itself, and how often it turns off to the parking area
    this.stops = STOPS
    const mk = (row, what, o) => ({
      row,
      ...shape(what),
      s: 0,
      d: 0,
      v: 25,
      vd: 0,
      brake: 0,
      on: 1,
      dir: 1,
      lane: L,
      col: PAINT[row % PAINT.length],
      roll: 0,
      pitch: 0,
      turn: 0,
      up: 0,
      vup: 0,
      nod: 0,
      vnod: 0,
      kind: 1,
      flake: 0,
      rim: [0.4, 0.4, 0.42],
      plate: [0, 0],
      wait: 0,
      hurt: 0,
      ...o,
    })
    const s0 = net.loop.from + 560
    this.me = mk(0, 0, { s: s0, d: R, lane: R, v: 31, psi: 0, col: [0.115, 0.125, 0.15], flake: 1, rim: [0.34, 0.3, 0.24] })
    // the other coupe: somebody who is out tonight as well, and likes your company
    this.friend = mk(1, 0, { s: s0 + 26, d: L, v: 31, col: [0.17, 0.19, 0.23], flake: 1, kind: 2, plate: [0.125, 0], fellow: true })
    this.mood = { spot: 24, beside: false, until: 14, n: 0 }
    this.chase = { s: s0 - 12, d: 1.0, v: 31, vd: 0, dir: 1, type: 0, roll: 0, pitch: 0 }
    this.cars = [this.me, this.friend]
    for (let i = 0; i < SEDANS; i++) {
      const op = i >= 7 // these come the other way
      this.cars.push(
        mk(2 + i, 1, {
          dir: op ? -1 : 1,
          s: s0 + (op ? (i - 6) * 124 : 95 + i * 96),
          lane: i % 2 ? R : L,
          own: op ? 26 : 23.5 + (i % 3) * 1.8, // the speed it likes
          ...(i % 3 === 0
            ? { kind: 1, col: TAXI[(i / 3) % 4], plate: [((i / 3) % 2) / 16, 1 / 16] }
            : { kind: 2, col: PAINT[i % PAINT.length], flake: PAINT[i % PAINT.length][0] > 0.7 ? 0 : 1, plate: [(i % 3) / 16, 0] }),
          rim: [0.42, 0.42, 0.44],
          // some of those who work at night do it in a van
          ...LATE[i],
        }),
      )
    }
    for (let i = 0; i < TRUCKS; i++) {
      const op = i >= 3
      this.cars.push(
        mk(2 + SEDANS + i, 2, {
          dir: op ? -1 : 1,
          s: s0 + (op ? 62 + (i - 2) * 124 : 240 + i * 230),
          own: op ? 24 : 21.5 + i,
          col: PAINT[(i * 3) % 7],
          kind: i % 3 === 1 ? 2 : 1,
          plate: [(i % 3) / 16, 0],
          rim: [0.5, 0.5, 0.48],
        }),
      )
    }
    // whoever comes when the roads fill up: the first of them early in the morning, the last in the rush. Who that is gets decided when they come.
    for (let i = 0; i < MORE; i++)
      this.cars.push(
        mk(DAY_ROW + i, 1, {
          ...(i < OURS ? { dir: 1, more: (i + 0.5) / OURS } : { dir: -1, more: (i - OURS + 0.5) / (MORE - OURS) }),
          own: 25,
          off: true,
          again: 0,
        }),
      )
    for (const c of this.cars)
      if (c !== this.me && c !== this.friend) {
        c.d = c.lane
        c.v = c.own
        if (c.dir < 0) c.side = 9.2 // (on the other carriageway)
      }
    this.ghosts = []
    this.mk = mk
    this.lot = new Lot(this)
    this.laps = new Laps(this)
    this.city = new City(this)
    this.bays = net.roads.filter((r) => r.bay).map((r) => new Bay(this, r))
    this.drive.roll_at(31)
    this.line = { d: R, v: 0, lane: R }
    // (watch: the time of somebody who sits in front of it, which goes on as ever while the tape is wound on. By that one: until when the camera looks at
    // what it looks at, from when on it is high time for something else, and when each thing was last in the picture)
    this.op = {
      yaw: 0,
      pitch: 0,
      roll: 0,
      zoom: 70,
      look: 'road',
      until: 9,
      x: 0,
      y: 0,
      z: 0,
      foc: 18,
      watch: 0,
      shown: {},
      who: null,
      late: 0,
    }
    this.prev = null
    this.cur = null
    this.step(1 / 60)
    this.step(1 / 60)
  }

  // what o'clock it is, in seconds since midnight
  get clock() {
    return START + this.t + this.hour
  }
  // How light it is by now, and what follows from that: when the street lamps are on, and how many people are up.
  look_up() {
    this.high = sunAt(this.clock)[0]
    this.day = light(this.high)
    this.dark = lamps(this.high, this.weather.lid)
    const h = (this.clock / 3600) % 24
    // from the first trains to the last ones; most of all in the evening
    this.awake =
      h < 5
        ? 0.3 * clamp(1 - h / 1.6, 0, 1)
        : h < 9
          ? 0.55 * clamp((h - 5) / 3, 0, 1)
          : h < 17
            ? 0.55 + 0.25 * ((h - 9) / 8)
            : h < 22
              ? clamp(0.8 + (h - 17) / 6, 0, 1)
              : 1 - 0.35 * (h - 22)
  }
  // What there is to hear out there besides cars, each from 0 to 1 (audio.js): the sea, crickets from dusk to dawn, birds as soon as it is light, wind
  // up on the pass, and a town that is awake.
  listen() {
    const { net, me, day, weather: W } = this,
      c = this.cam,
      p = net.pos(c.s, c.d, 0),
      w = net.inTunnel(c.s) ? 0 : this.wild(p),
      dry = 1 - clamp(W.rain * 3, 0, 1),
      r = net.road(me.s),
      out = w * (p[2] > -8000 ? 1 : 0.6),
      sea = p[2] > -8000 ? w * Math.exp(-Math.max(0, p[2] - shore(p[0])) / 85) : 0,
      [a, b] = r.pair || [1, 0],
      s = me.s - r.from,
      town = r.city && s > a - 60 && s < b + 60 ? 0.35 + 0.65 * Math.max(this.awake, 0.8 * day) : 0
    Object.assign((this.air ||= {}), {
      sea,
      crickets: out * (1 - day) ** 2 * dry * (1 - 0.6 * sea),
      cicadas: 0, // (it is October)
      birds: out * day * dry * 0.8,
      wind: out * clamp(0.12 + p[1] / 330, 0, 0.9),
      town,
      crowd: 0,
    })
  }
  // The light has changed all at once, because somebody has put the clock right: everybody switches their lamps on or off.
  relight() {
    this.city.crowd.ready = false // (and as many people are out as there are at that hour)
    for (const c of this.cars)
      if (!c.off && c.on !== undefined && c.lamp) {
        c.on = this.lit_up(c) ? 1 : 0
        c.lamp = c.on + (c.lamp - (c.lamp % 2))
      }
  }
  // The headlights and the lamps behind the dials come on by themselves, as they do in a car that somebody has thought about.
  own_lamps(dt) {
    const on = this.lit_up(this.me) ? 1 : 0
    this.beam = ease(this.beam, on, on ? 5 : 1.5, dt)
    if (Math.abs(this.beam - on) < 0.01) this.beam = on
    this.lit = ease(this.lit, on ? 1 : 0.55, 2, dt)
  }
  // Has somebody got their lamps on? When it is dark, when it pours, and in a tunnel; and some are earlier than others.
  lit_up(c) {
    const k = h(c.row * 5.1 + 0.3)
    return this.dark > 0.08 + 0.8 * k || this.weather.rain > 0.25 + 0.5 * k || this.net.inTunnel(c.s)
  }
  // the place to stop that is anywhere near: the pits of the circuit, the street in town, somewhere out in the country, or else the parking area
  get yard() {
    return this.laps.here ? this.laps : this.city.here ? this.city : this.bays.find((b) => b.here) || this.lot
  }
  // somebody else's car, from another machine. Nobody can touch it, and nobody drives it here. The colour is what their seat has.
  ghost(i, colour) {
    const col = [1, 3, 5].map((k) => (parseInt(colour.slice(k, k + 2), 16) / 255) ** 2.2 * 0.8),
      c = this.mk(ROWS + i, 0, { off: true, col, flake: 2, kind: 2, lamp: 1 }) // flake: 2 says see-through (shade.js)
    this.ghosts.push(c)
    return c
  }
  // hand the camera to somebody else
  film(who, still = this.parked) {
    const o = this.op
    this.view = who
    o.look = 'road'
    o.until = o.watch + 12
    o.zoom = who === 'inside' ? 70 : 52
    o.yaw = o.pitch = o.vy = o.vp = 0
    o.foc = 18
    this.jn = undefined
    // (the night may be standing still while that happens)
    const go = () => (still ? this.still(1 / 60) : this.step(1 / 60))
    go()
    this.prev = null
    go()
  }
  // put everybody somewhere else: S, and in which lane you are
  jump(S, d = this.me.d > 0 ? R : L) {
    const { net, me, friend } = this,
      v = Math.min(this.pace * (net.road(S).ease || 1), this.cap(S, 3.4, 40))
    this.full = full(this.clock / 3600)
    this.lot.fresh()
    this.city.fresh()
    for (const b of this.bays) b.fresh()
    this.parked = false
    this.engine = this.lit = this.beam = 1
    this.sweep = 0
    this.gaze = null
    const alone = net.road(S).two_way(S - net.road(S).from)
    if (alone) d = L
    Object.assign(me, { s: S, d, lane: d, v, vd: 0, psi: 0, way: null })
    this.drive.roll_at(v)
    this.line = { d, v: 0, lane: d }
    const other = alone ? L : -d
    Object.assign(friend, { s: net.go(S, 26), d: other, lane: other, v, vd: 0, off: false, over: undefined, vo: 0 })
    Object.assign(this.chase, { s: net.go(S, -12), d: d * 0.6, v, vd: 0 })
    // far enough apart that nobody has to brake for the start of it
    let i = 0,
      k = 0
    for (const c of this.cars) if (c !== me && c !== friend && !c.more) this.place(c, c.dir > 0 ? 90 + 88 * i++ : 120 + 70 * k++, 60)
    // and the others in between
    i = k = 0
    for (const c of this.cars)
      if (c.more) {
        if (c.dir < 0) this.place(c, 80 + 52 * k++, 50)
        else if (i++ % 4 < 3) this.place(c, 40 + 32 * i, 30)
        else this.place(c, -60 - 10 * i, -30)
      }
    // (on the circuit everybody has a place of their own)
    if (this.laps.arrive(S)) this.drive.roll_at(me.v)
    this.tun = net.inTunnel(S) ? 1 : 0
    this.weather.over = this.weather.open(S)
    this.step(1 / 60)
    this.step(1 / 60)
  }

  // ---------------------------------------------------------------- what drivers look at
  // fastest a car can go here and still make the bends ahead, with so much pull to the side
  cap(S, pull, top, leave = false) {
    let v = top
    for (let a = 0; a < 190; a += 10) {
      const to = this.net.go(S, a, leave),
        k = Math.abs(this.net.at(to).k),
        r = this.net.road(to)
      if (k > 0.0004) v = Math.min(v, Math.sqrt(pull / k + 2 * 3.5 * a))
      if (r.slow) v = Math.min(v, Math.sqrt(r.slow(to - r.from) ** 2 + 2 * 1.7 * a))
    }
    return v
  }
  // everybody who is on the road just now, and when the camera is in the car behind, that one too
  get traffic() {
    const at = this.tick + (this.view === 'behind' ? 0.5 : 0)
    if (this.listed !== at) {
      this.listed = at
      this.list = this.cars.filter((c) => !c.off)
      if (this.view === 'behind') this.list.push(this.chase)
    }
    return this.list
  }
  // how far it is to the next car in a lane or right in front of it, and how fast that one goes. Whoever is on their way into the lane is in it.
  gapAhead(c, lane, range = 120) {
    let g = range,
      v = 99,
      who = null
    for (const o of this.traffic) {
      if (o === c || o.dir !== c.dir || o.off) continue
      const [ds, dd] = this.net.between(c.s, c.d, o.s, o.d, range + 12),
        len = HALF[c.type] + HALF[o.type],
        at = c.d + dd - lane
      if (
        ds > 0 &&
        ds - len < g &&
        (Math.abs(at) < 1.75 || Math.abs(dd) < WIDE[c.type] + WIDE[o.type] + 0.1 || Math.abs(at + o.lane - (o.over ?? o.d)) < 1)
      ) {
        g = ds - len
        v = o.v
        who = o
      }
    }
    return [g, v, who]
  }
  // What a driver does about the car in front: g metres to it, v its speed. Most people keep `secs` of road between, look
  // at how fast they are closing in, and brake long before it would be needed.
  behind(c, g, v, secs, keen) {
    const want = 3.5 + Math.max(0, c.v * secs + (c.v * (c.v - v)) / (2 * Math.sqrt(keen * 4)))
    return keen * (1 - (want / Math.max(0.5, g)) ** 2)
  }
  // nobody in that lane, from r metres behind to r ahead, and nobody coming up too fast
  clear(c, lane, r) {
    return !this.traffic.some((o) => {
      if (o === c || o.dir !== c.dir || o.off) return false
      const [ds, dd] = this.net.between(c.s, c.d, o.s, o.d, 90),
        long = HALF[c.type] + HALF[o.type],
        // (a bus needs more; and who is let in by somebody who has stopped for them needs less)
        k = c.begs && o.v < 4 ? long + 1.6 : Math.max(r + Math.max(0, long - 6.8), long + 0.9)
      return Math.abs(c.d + dd - lane) < 2 && ds > -k - Math.max(0, o.v - c.v) * 1.6 && ds < k + Math.max(0, c.v - o.v) * 1.2
    })
  }
  // Where the road splits, the left lane already leads away: how far over it is here, and how much further for every metre.
  bent(c, leave) {
    const r = this.net.road(c.s),
      t = leave && this.net.throat(r, c.s - r.from)
    return t && t.main && t.fork.from ? [-t.wide, -2 * APART * t.q] : [0, 0]
  }
  // moves a car towards its lane. `over` is where it is between the lanes, so a lane that bends off takes it along.
  slide(c, leave, dt, quick, most) {
    const [off, more] = this.bent(c, leave)
    c.over ??= c.d - off
    most = Math.min(most, 0.35 * Math.abs(c.v)) // a car that stands doesn't go sideways
    c.vo = ease(c.vo || 0, clamp((c.lane - c.over) * quick, -most, most), 3, dt)
    c.over += c.vo * dt
    c.d = c.over + off
    c.vd = c.vo + more * c.v
  }
  // Nearly standing, and the left lane is at its end: whoever comes along in the right one lets them in, one from the left, one from the right, as everybody
  // does it there. How hard c has to brake for that, if it is the first one who can do it gently.
  stuck_in(c, left) {
    return c.d < -0.6 && Math.abs(c.v) < 8 && left < 50
  }
  lets_in(c) {
    let a = 9
    if (c.lane > 0)
      for (const o of this.traffic) {
        if (!o.begs || o.off || o === c || o.lane > 0) continue
        const [ds] = this.net.between(c.s, c.d, o.s, o.d, 150),
          room = ds - HALF[c.type] - HALF[o.type] - 4
        if (room > (c.v * c.v) / 5 && room < 140) a = Math.min(a, (Math.sqrt(3.6 * room) - c.v) * 1.5)
      }
    return a
  }
  // how much is left of the left lane: metres until it stops, for good or for those who stay on this road
  runs(c, leave) {
    if (c.look === undefined || c.leaves !== leave || (this.tick + c.row) % 8 === 0) {
      c.leaves = leave
      c.look = 999
      const here = this.net.road(c.s)
      for (let a = 0; a <= 240; a += 15) {
        const S = this.net.go(c.s, a, leave),
          r = this.net.road(S)
        if (r !== here || (leave && this.net.throat(r, S - r.from)?.fork.from === r)) break // it turns off with you
        if (this.net.left(r, S - r.from) < 0.94) {
          c.look = a
          break
        }
      }
    }
    return c.look
  }
  // along the road, and over to the next where it splits or ends. Says how much the new road points away from the old.
  carry(c, ds, leave) {
    const { net } = this,
      a = net.road(c.s)
    c.s = net.go(c.s, ds, leave)
    const b = net.road(c.s)
    // (or one road simply goes on as another)
    if (a === b || net.seams.some((q) => q.road === a && q.into === b)) return 0
    // the road that turns off starts in the other's left lane, and where one joins, its right lane becomes the other's left
    const off = net.forks.some((f) => f.from === a && f.road === b)
    c.d += off ? LANE + APART * OPEN * OPEN : -LANE
    if (c.over !== undefined) c.over += off ? LANE : -LANE
    c.lane += off ? LANE : -LANE
    return off ? 2 * APART * OPEN : 0
  }

  // bring a car that has dropped out of sight back in, somewhere up the road with nothing near it
  place(c, from, span, eager = h(this.t * 2.3 + c.row * 5.3 + 23.1)) {
    const { net, me } = this
    c.off = false
    c.hurt = c.wait = 0
    this.listed = null
    // (whoever only comes when the roads are full stays at home until then)
    for (let k = 0; k < (c.more > this.full ? 0 : 14); k++) {
      const r1 = h(this.t * 3.1 + c.row * 7.7 + k * 1.3),
        r2 = h(this.t * 1.7 + c.row + k),
        S = net.go(me.s, from + r1 * span, r2 < 0.5),
        r = net.road(S)
      if (r.quiet || (c.dir < 0 && !this.twoWay(S))) continue
      const alone = r.narrow && r.two_way(S - r.from),
        // (there is less going on out there, and nobody can pass anybody)
        gap = alone ? 78 - 3 * k : c.more ? 27 - 0.6 * k : 34 - k,
        whole = (more) => net.left(r, Math.min(r.L, S - r.from + more)) > 0.99, // is there a left lane, and does it go on?
        lane = ((alone || r2 < 0.62) && whole(0) && (!c.more || whole(180)) ? L : R) * c.dir
      if (alone && (c.more ? c.dir > 0 || c.row % 3 : c.dir > 0 ? c.row % 2 : c.row % 3 === 0)) break
      if (r.city && ((c.more && c.dir > 0 && c.row % 2) || !this.city.free(S - r.from))) continue // (in town half of them are enough)
      const near = (o) => {
        if (o === c || o.off || o.dir !== c.dir) return false
        const ds = net.between(S, 0, o.s, 0, 90)[0]
        // (when the roads are full one may begin beside somebody; but never right behind somebody slow)
        if (c.more && !alone && o.lane !== lane && Math.abs(o.d - lane) > 2.4) return Math.abs(ds) < 11 + HALF[o.type]
        return Math.abs(ds) < gap || (ds * c.dir > 0 && Math.abs(ds) < gap + 2.6 * (c.own * (r.ease || 1) - o.v))
      }
      if (this.cars.some(near)) continue
      if (c.more) {
        const where = r.city ? 'town' : !r.narrow ? 'way' : r.name === 'shonan' ? 'sea' : 'hills',
          at = this.t * 2.3 + c.row * 5.3
        Object.assign(
          c,
          deal(where, [h(at), h(at + 11.7), eager], (body) => this.cars.filter((o) => o !== c && !o.off && o.body === body).length),
        )
      }
      c.s = S
      c.lane = lane
      c.side = c.dir < 0 && !alone ? 9.2 : 0
      c.d = c.lane
      c.v = Math.min(c.own * (r.ease || 1), alone ? this.cap(S, 2.6, 40) : 40)
      c.vd = 0
      c.ds = c.over = undefined
      c.vo = 0
      c.fork = null
      return
    }
    c.off = true
    c.again = this.t + 2 + 3 * h(c.row + this.t)
  }
  // Where somebody joins you who only comes when the roads are full. If they all began far ahead you would never see them, because they go about as fast
  // as you do. So whoever is slower begins closer, as soon as a bend hides it, and whoever is faster comes up from behind and overtakes.
  join(c) {
    const { net, me } = this,
      eager = h(this.t * 1.9 + c.row * 2.7),
      r = net.road(me.s)
    if (!r.city && !r.narrow && (23.5 + 3 * eager) * this.weather.care(me.s) > me.v + 1.2) return this.place(c, -140, -110, eager)
    const [a, m, b] = [0, 130, 260].map((far) => net.pos(net.go(me.s, far, me.d < 0), 0, 0)),
      l = Math.hypot(b[0] - a[0], b[2] - a[2]),
      bend = Math.abs((b[0] - a[0]) * (m[2] - a[2]) - (b[2] - a[2]) * (m[0] - a[0])) / Math.max(1, l)
    this.place(c, bend > 7 ? 230 : 400, 230, eager)
  }
  // How far it is to where a road has only one lane for each way: 0 if it is one already, and 999 if there is none for a long way.
  strait(c) {
    const { net } = this,
      r = net.road(c.s),
      s = c.s - r.from
    if (!r.narrow || s >= r.narrow[1]) return 999
    return Math.max(0, r.narrow[0] - s)
  }
  // is there an other side here, with traffic coming towards you?
  twoWay(S) {
    const r = this.net.road(S)
    if (r.narrow) return S - r.from > r.narrow[0] + 24 && S - r.from < r.narrow[1] - 24
    if (r.pair) return S - r.from > r.pair[0] + 30 && S - r.from < r.pair[1] - 30
    if (!r.both) return false
    if (r.ring) return true
    // (they come out of the dark of the other tube, and go back into it)
    const s = S - r.from
    return s > r.tunnels[0][1] - 75 && s < r.tunnels.at(-1)[0] + 75
  }

  // ---------------------------------------------------------------- the others
  drivers(dt) {
    const { net, me, friend } = this,
      at = net.pos(me.s, me.d, 0),
      dir = net.at(me.s).t
    // (the circuit has its own)
    for (const c of this.laps.here ? [] : [...this.cars]) {
      if (c === me || c === friend) continue
      // they were at the parking area with you, and go the same way for a while
      if (c.out && c.mood) {
        if (!this.mate(c, c.mood, dt)) this.lot.gone(c)
        continue
      }
      if (c.off) {
        if (this.t > c.again) c.more && c.dir > 0 ? this.join(c) : this.place(c, 420, c.dir > 0 ? 420 : 780)
        continue
      }
      const p = net.pos(c.s, c.d, 0),
        far = Math.hypot(p[0] - at[0], p[2] - at[2]),
        front = (p[0] - at[0]) * dir[0] + (p[2] - at[2]) * dir[2]
      if (
        far > (c.more && c.dir > 0 ? 820 : 1350) ||
        (far > (c.more ? 265 : 95) && front < -70) ||
        (far > 380 && net.between(me.s, me.d, c.s, c.d, 1300)[0] === Infinity)
      ) {
        if (c.out) this.lot.gone(c)
        else if (c.once) Object.assign(c, { off: true, again: 1e9 })
        else if (c.more && c.dir > 0) this.join(c)
        else this.place(c, c.dir > 0 ? 380 : 460, c.dir > 0 ? 420 : 780)
        continue
      }
      if (c.dir < 0) {
        // the other side just comes by; and where it is right beside you, it looks where it is going
        const r = net.road(c.s)
        if (r.narrow) this.towards(c, r, dt)
        else if (r.city) this.city.oncoming(c, dt)
        else {
          // (behind somebody slower it goes as fast as they do)
          if ((this.tick + c.row) % 6 === 0) {
            c.pace = c.own
            for (const o of this.traffic) {
              if (o === c || o.off || o.dir > 0 || o.lane !== c.lane || Math.abs(o.s - c.s) > 60) continue
              const g = c.s - o.s - HALF[c.type] - HALF[o.type]
              if (g > -4 && g < 34) c.pace = Math.min(c.pace, o.v + clamp((g - 14) * 0.25, -4, 6))
            }
          }
          c.v = ease(c.v, c.pace ?? c.own, 1.5, dt)
          c.s = r.ring ? r.from + mod(c.s - r.from - c.v * dt, r.L) : c.s - c.v * dt
        }
        if (!this.twoWay(c.s)) c.off = true
        continue
      }
      this.going(c, dt)
    }
    for (const c of this.cars) {
      if (c === me || c.off) continue
      const ds = net.between(me.s, me.d, c.s, c.d, 40)[0]
      if (c.ds !== undefined && Math.abs(ds) < 9 && Math.sign(ds) !== Math.sign(c.ds))
        this.events.push('pass' + (c.dir < 0 ? 'R' : c.type > 1 ? 'T' : 'L'))
      c.ds = Number.isFinite(ds) ? ds : undefined
    }
  }
  // One that comes towards you on a road with one lane for each way. It is as solid as any other, and it has seen you.
  towards(c, r, dt) {
    const { net, me } = this,
      care = this.weather.care(c.s)
    if ((this.tick + c.row) % 8 === 0 || !c.most) {
      // how fast the bends that are ahead of it let it go
      c.most = c.own * r.ease * care
      for (let a = 0; a < 130; a += 10) {
        const k = Math.abs(net.at(net.go(c.s, -a)).k)
        if (k > 0.0004) c.most = Math.min(c.most, Math.sqrt((2.6 * care) / k + 5 * a))
      }
    }
    let v = c.hurt > 0 ? 0 : c.most
    // at the toll gate it stops, and somebody looks for change
    const gate = c.s - r.from - r.narrow[0]
    if (gate < 400) v = Math.min(v, Math.sqrt(3 * Math.max(0, gate - 34)))
    let g = 99,
      gv = 99
    for (const o of this.cars) {
      if (o === c || o.off || o.dir > 0) continue
      const [ds] = net.between(c.s, 0, o.s, 0, 60)
      if (ds < 0 && -ds - HALF[c.type] - HALF[o.type] < g) [g, gv] = [-ds - HALF[c.type] - HALF[o.type], o.v]
    }
    const [ds, dd] = net.between(c.s, c.d, me.s, me.d, 130)
    if (ds < 0 && Math.abs(dd) < 1.9 && -ds - 4.5 < g) {
      ;[g, gv] = [-ds - 4.5, -Math.max(0, me.v)]
      if (g < 70 && me.v > 4 && this.t - (this.hooted || -9) > 5) {
        this.hooted = this.t
        this.events.push(c.type > 1 ? 'hornT' : 'horn')
      }
    }
    const a = clamp(Math.min((v - c.v) * 1.1, g < 95 ? this.behind(c, g, gv, 0.9 / care ** 3, 2) : 9), -8, 1.4)
    c.v = Math.max(0, c.v + a * dt)
    c.brake = ease(c.brake, a < -1.1 ? 1 : 0, 12, dt)
    c.hurt = Math.max(0, c.hurt - dt)
    // it makes some room if you are too close to its side of the road
    const over = ds < 0 && ds > -60 && me.d > 0.2 ? 0.55 : 0
    c.d = ease(c.d, c.lane + over, 1.4, dt)
    c.s = net.go(c.s, -c.v * dt)
  }
  // how hard a red light makes somebody brake
  red(c) {
    if (!this.net.road(c.s).city) return 9
    const far = this.city.light(c),
      who = this.city.afoot(c) // (and nobody drives into somebody who is still on their way over)
    if (who < 16) return (Math.sqrt(9 * Math.max(0, who - 1.2)) - c.v) * 4
    if (far > 110) return 9
    // gently, and it stands a metre before the line
    const ok = Math.sqrt(3.2 * Math.max(0, far - 1))
    return (ok - c.v) * 2 - (c.v > 0.85 * ok ? 1.6 : 0)
  }
  // one car on our side: it keeps left, passes what is slower, signals before it moves, and knows where it is going
  going(c, dt) {
    const { net } = this,
      n = net.ahead(c.s, 700, false) // nobody but you and your company turns off to the parking area
    if (!n) c.fork = null
    else if (c.fork !== n.fork) {
      c.fork = n.fork
      c.leave = h(c.row * 3.7 + this.t) < 0.42
    } else if (n.here && n.far < 90) c.leave = c.lane < 0 // too late to change your mind: the lane you are in decides
    const leave = !!c.fork && c.leave,
      r = net.road(c.s),
      care = this.weather.care(c.s),
      own = c.own * care * (r.ease || 1) * (c.hurt > 0 ? 0.55 : 1),
      [g, gv] = this.gapAhead(c, c.lane, 70),
      alone = this.strait(c)
    const left = this.runs(c, leave)
    c.begs = this.stuck_in(c, left)
    let want = L
    if (left < 200 || (n && n.far < 480 + (c.row % 24) * 9 && !(leave && n.here))) want = R
    else if (c.lane < 0 ? g < 32 && gv < own - 1.5 : this.gapAhead(c, L, 45)[1] < own - 1.5) want = R
    if (c.hurt > 0) want = left < 200 ? R : L
    if (c.stay) want = c.lane
    if (alone < 260) want = L
    if (want === c.lane) c.wait = 0
    else {
      c.wait += dt
      if (c.wait > 1.2 && this.clear(c, want, 11)) {
        c.lane = want
        c.wait = 0
      }
    }
    if ((this.tick + c.row) % 10 === 0) c.most = this.cap(c.s, 2.6 * care * care, 40, leave)
    let v = Math.min(own, c.most || own)
    // no way over, and the lane runs out: slower, until there is a gap
    if (c.lane < 0 && left < 200) v = Math.min(v, Math.sqrt(5 * Math.max(0, left - 14)))
    if (c.lane > 0 && alone < 200) v = Math.min(v, Math.sqrt(5 * Math.max(0, alone - 14)))
    const a = clamp(
      Math.min((v - c.v) * 1.1, g < 70 ? this.behind(c, g, gv, 0.9 / care ** 3, 1.5) : 9, this.red(c), this.lets_in(c)),
      -8,
      1.5,
    )
    c.v = Math.max(0, c.v + a * dt)
    c.brake = ease(c.brake, a < -1.1 || (r.city && c.v < 0.1) ? 1 : 0, 12, dt)
    c.hurt = Math.max(0, c.hurt - dt)
    this.slide(c, leave, dt, Math.abs(c.lane - (c.over ?? c.d)) > 1 ? 0.45 : 0.9, 1.6)
    this.carry(c, c.v * dt, leave && c.d < -0.6)
  }

  // The other coupe. Sometimes it leads, sometimes it sits in your mirror or draws level for a while. Now and then it takes
  // another way home, and turns up again later. It goes as fast as you do: there is nothing to win.
  company(dt) {
    const { net, me, friend: c, mood } = this
    if (this.laps.here || this.lot.host(dt)) return
    if (c.off) {
      if (this.t > c.again && !net.inTunnel(me.s)) {
        // its lights in your mirror
        const S = net.go(me.s, -150)
        const D = net.road(S).two_way(S - net.road(S).from) ? L : R
        if (net.between(S, 0, me.s, 0, 300)[0] < 200 && this.clear({ ...c, s: S, d: D, off: false }, D, 12)) {
          Object.assign(c, { s: S, d: D, lane: D, v: me.v + 7, vd: 0, off: false, over: undefined, vo: 0 })
          Object.assign(mood, { spot: -14, beside: false, until: this.t + 25 })
        } else c.again = this.t + 4
      }
      return
    }
    if (this.t > mood.until) {
      // An easy night, and it settles down next to you. A wild one, and it is off in front, seeing whether you will come.
      const k = clamp(
        h(++mood.n * 5.3 + 0.7) + (this.tape.temper < -0.15 ? 0.14 : this.tape.temper > 0.25 ? 0.3 : 0) * (h(mood.n * 2.9) < 0.7 ? 1 : 0),
        0,
        0.99,
      )
      Object.assign(mood, {
        beside: k > 0.36 && k < 0.6,
        spot: k < 0.36 ? 24 : k < 0.6 ? 1.5 : k < 0.85 ? -15 : 48,
        until: this.t + 22 + 26 * h(mood.n * 3.1),
      })
      mood.part = h(mood.n * 9.7) < 0.22
    }
    if (this.mate(c, mood, dt)) return
    c.off = true
    c.again = this.t + 25 + 40 * h(this.t)
    mood.part = false
  }
  // One that keeps you company, `mood` says how. False once it has lost you, or has gone another way.
  mate(c, mood, dt) {
    const { net, me } = this,
      [gap] = net.between(me.s, me.d, c.s, c.d, 1200),
      // it watches which way you will go, and mostly goes the same
      n = net.ahead(c.s, 420),
      mine = net.ahead(me.s, 500)
    let leave = false
    if (n && mood.order && mood.fork !== n.fork) {
      // from one parting of the ways to the next there are fewer of you
      mood.fork = n.fork
      mood.part = (mood.forks = (mood.forks || 0) + 1) > 2 || (mood.forks > 1 && h(c.row * 1.7 + this.t) < 0.6)
    }
    if (n) {
      leave = net.road(me.s) === n.fork.road || (mine?.fork === n.fork ? me.d < 0 : false)
      if (mood.part) leave = !leave
    }
    const lost = gap === Infinity || Math.abs(gap) > 900,
      p = net.pos(c.s, c.d, 0),
      q = net.pos(me.s, me.d, 0)
    if ((lost && Math.hypot(p[0] - q[0], p[2] - q[2]) > 420) || (gap < -260 && gap > -Infinity)) return false
    if (n?.here && n.far < 80) leave = c.lane < 0
    const left = this.runs(c, leave)
    c.begs = this.stuck_in(c, left)
    // nobody sits beside you where you may want to change lanes
    const alone = Math.min(this.strait(c), this.strait(me)),
      beside = mood.beside && !(mine && mine.far < 700) && this.runs(me, me.d < 0) > 239 && alone > 900,
      film = this.view === 'behind' // then there is a car with a camera where it would sit behind you
    let spot = mood.beside && !beside ? -15 : mood.spot
    if (film && spot < 0) spot = 30
    const slow = this.lot.on(c, 40) // there it waits for you
    if (mood.order) spot = mood.order * (9 + me.v * 0.62)
    // on the way down to the parking area it is one behind the other, and whoever is in front goes first
    else if (net.road(c.s).quiet && gap > 4) spot = slow ? 11 : Math.max(spot, 24)
    // whoever leads leaves the other some road, and doesn't slow down just because somebody behind is careful
    if (spot > 8) spot = Math.max(spot, 6 + me.v * 0.85)
    let want = mood.side ? mood.side * R : beside || (film && gap < 8) ? (me.d < 0 ? R : L) : me.lane
    if (slow && !mood.order)
      want = L // the others want to get past
    else if (left < 200) want = R
    else if (n && n.far < 330) want = leave && n.here ? L : R
    if (alone < 300) want = L
    const [g, gv] = this.gapAhead(c, c.lane, 90)
    if (g < c.v * 0.9 && gv < me.v - 2 && !(n && n.far < 330) && alone > 400) want = -c.lane
    if (want !== c.lane && Math.abs(c.d - c.lane) < 0.4 && !(want < 0 && left < 200) && this.clear(c, want, 6.5)) c.lane = want
    const care = this.weather.care(c.s)
    if (this.tick % 6 === 1) c.most = this.cap(c.s, (alone ? 6.2 : 4.4) * care ** 3, 66, leave)
    let v = lost ? me.v : me.v + clamp((spot - gap) * 0.24, -9, 9)
    // (in a convoy the first ones don't wait for the last, or in the end they would all be standing)
    v = Math.min(clamp(v, mood.order > 0 ? 21 : slow ? 0 : spot > 8 && gap < spot + 6 ? 24 : 12, 66), c.most || 40)
    if (slow && !mood.order && Math.abs(c.d - L) > 0.3) v = Math.max(v, 2) // and it doesn't stop between two lanes
    if (mood.cruise) {
      v = mood.cruise
      c.lane = want = c.d < 0 ? L : R
    }
    if (c.lane < 0 && left < 200) v = Math.min(v, Math.sqrt(8 * Math.max(0, left - 14)))
    if (c.lane > 0 && alone < 200) v = Math.min(v, Math.sqrt(8 * Math.max(0, alone - 14)))
    const a = clamp(
      Math.min((v - c.v) * 1.5, g < 80 ? this.behind(c, g, gv, 0.28 / care ** 3, 4) : 9, this.red(c)),
      -9,
      4.6 * (1 - c.v / 90),
    )
    c.v = Math.max(0, c.v + a * dt)
    c.brake = ease(c.brake, a < -1.6 ? 1 : 0, 14, dt)
    this.slide(c, leave, dt, 0.8, 2.3)
    this.carry(c, c.v * dt, leave && c.d < -0.6)
    return true
  }

  // the car behind, for the second camera. It is a car like any other: it keeps clear of whoever is next to it.
  follow(dt) {
    const { net, me, chase: ch } = this
    let [cg] = net.between(ch.s, ch.d, me.s, me.d, 200)
    if (cg === Infinity || Math.abs(cg) > 80) {
      Object.assign(ch, { s: net.go(me.s, -12), d: me.d * 0.75, v: me.v })
      cg = 12
    }
    ch.v = Math.max(0, me.v + (cg - (9.5 + me.v * 0.045)) * 1.4)
    let side = this.laps.here ? me.d * 0.85 : clamp(me.d * 0.75, -2.4, 2.4),
      tight = false
    for (const c of this.cars) {
      if (c === me || c.dir < 0 || c.off) continue
      const [ds, dd] = net.between(ch.s, ch.d, c.s, c.d, 60),
        len = 2.3 + HALF[c.type] + 0.8,
        room = [2.05, 2.05, 2.3, 2.42][c.type],
        x = ch.d + dd
      if (ds < -len - Math.max(0, c.v - ch.v) * 1.2 || ds > len + Math.max(0, ch.v - c.v) * 1.2) continue
      if (Math.abs(side - x) < room) {
        tight = true
        side = x > 0 ? x - room : x + room
      }
      if (ds > 0 && Math.abs(dd) < room - 0.15) ch.v = Math.min(ch.v, Math.sqrt(c.v * c.v + 18 * Math.max(0, ds - len)))
    }
    const r = net.road(ch.s),
      [a, b] = net.walls(r, ch.s - r.from, ch.d),
      was = ch.d
    ch.d = clamp(ease(ch.d, clamp(side, a + 1.1, b - 1.1), tight ? 4 : 1.3, dt), was - 3.6 * dt, was + 3.6 * dt)
    this.carry(
      ch,
      ch.v * dt,
      net.forks.some((f) => f.from === r && f.road === net.road(me.s)),
    )
  }

  // ---------------------------------------------------------------- your car
  // the road under it moves along, and it may touch what is beside it
  roll_on(dt) {
    const { net, me, drive: D } = this,
      n = 4,
      h = dt / n
    let along = 0
    for (let k = 0; k < n; k++) {
      const c = Math.cos(me.psi),
        s = Math.sin(me.psi),
        bend = net.at(me.s).k,
        ds = ((D.u * c - D.w * s) * h) / (1 - bend * me.d)
      me.d += (D.u * s + D.w * c) * h
      me.psi += D.r * h - bend * ds
      along += ds
      if (ds >= 0) {
        const was = net.road(me.s),
          d = me.d
        me.psi += this.carry(me, ds, me.d < -0.6)
        if (net.road(me.s) !== was && Math.abs(me.d - d) > 1) {
          this.line.d += me.d > d ? LANE : -LANE
          this.line.lane += me.d > d ? LANE : -LANE
          this.keep += me.d > d ? LANE : -LANE
        }
      } else me.s = net.go(me.s, ds)
      this.walls(h)
      this.drums(h)
    }
    me.psi = mod(me.psi + Math.PI, 2 * Math.PI) - Math.PI
    me.vd = D.u * Math.sin(me.psi) + D.w * Math.cos(me.psi)
    me.v = along / dt
    me.lane = me.d > 0 ? R : L
  }
  // speed as the road sees it: along it and across, and back again
  get flow() {
    const { me, drive: D } = this,
      c = Math.cos(me.psi),
      s = Math.sin(me.psi)
    return [D.u * c - D.w * s, D.u * s + D.w * c]
  }
  set flow([a, b]) {
    const { me, drive: D } = this,
      c = Math.cos(me.psi),
      s = Math.sin(me.psi)
    D.u = a * c + b * s
    D.w = -a * s + b * c
  }
  // a knock at a place on the car: x ahead and y to the right as the road goes, a push along and across it
  knock(x, y, a, b) {
    const D = this.drive,
      f = this.flow
    this.flow = [f[0] + a / D.car.mass, f[1] + b / D.car.mass]
    D.r += (x * b - y * a) / D.car.swing
  }
  walls(h) {
    const { net, me, drive: D } = this,
      { track } = net.road(me.s),
      c = Math.cos(me.psi),
      s = Math.sin(me.psi)
    for (const [x, y] of [
      [2.15, 0.84],
      [2.15, -0.84],
      [-2.1, 0.84],
      [-2.1, -0.84],
    ]) {
      const X = x * c - y * s,
        Y = x * s + y * c,
        at = me.d + Y,
        deep = track ? track.block(me.s - net.circuit.from + X, at) : 0
      if (deep) {
        // head-on into a pile of tyres
        const va = this.flow[0] - D.r * Y
        me.s = net.go(me.s, -deep)
        if (va <= 0) continue
        this.knock(X, Y, (-1.15 * va) / (1 / D.car.mass + (Y * Y) / D.car.swing), 0)
        this.bang(clamp(0.2 + va * 0.05, 0, 1.3), 'wall')
        this.scraped = Math.max(this.scraped || 0, va)
        continue
      }
      const [a, b] = net.room(me.s, X, at),
        over = at < a ? at - a : at > b ? at - b : 0
      if (!over) continue
      const f = this.flow,
        va = f[0] - D.r * Y,
        vb = f[1] + D.r * X,
        nose = Math.abs(over) > 0.45 // the end of a wall, met head on
      if (nose && va > 3) {
        const hard = clamp(Math.abs(over) / 0.9, 0.3, 1)
        this.knock(X, Y, -D.car.mass * va * 0.55 * hard, -Math.sign(over) * D.car.mass * 1.4)
        this.bang(0.5 + va * 0.03 * hard, 'wall')
      }
      me.d -= clamp(over, -4 * h, 4 * h)
      if (vb * over <= 0) continue
      const push = (-1.22 * vb) / (1 / D.car.mass + (X * X) / D.car.swing),
        rub = clamp(-va * D.car.mass * 0.3, -Math.abs(push) * 0.32, Math.abs(push) * 0.32)
      this.knock(X, Y, rub, push)
      if (Math.abs(vb) > 0.12) {
        this.bang(clamp(0.12 + Math.abs(vb) * 0.14, 0, 1.2), 'wall')
        this.scraped = Math.max(this.scraped || 0, Math.abs(vb))
      }
      this.rub = 0.12
    }
  }
  // The drums where an exit parts stand on the road itself. Each of them takes some of your speed, and you slide off to one side of it.
  drums(h) {
    const { net, me, drive: D } = this,
      r = net.road(me.s),
      c = Math.cos(me.psi),
      s = Math.sin(me.psi)
    for (const f of net.forks) {
      const q = f.from === r ? net.past(r, f.at, me.s - r.from) : 0
      if (q < DRUMS[0][0] - 3 || q > DRUMS[2][0] + 3) continue
      for (const [i, [at, d]] of DRUMS.entries()) {
        const x = at - q,
          y = d - me.d,
          // as the car sees it: so far ahead, and so far to the right
          a = x * c + y * s,
          b = y * c - x * s
        if (Math.hypot(a - clamp(a, -2.1, 2.15), b - clamp(b, -0.84, 0.84)) > 0.27) continue
        // away from it to that side of the car, whichever way the car stands on the road
        const off = b > 0 ? -1 : 1,
          va = Math.max(0, this.flow[0])
        me.d += off * c * 2.5 * h
        me.s = net.go(me.s, -off * s * 2.5 * h)
        if (this.t - (this.thud[i] ?? -9) < 1) continue
        this.thud[i] = this.t
        this.knock(x, 0, (-0.14 * va - 0.3 * off * s) * D.car.mass, 0.3 * off * c * D.car.mass)
        this.bang(clamp(0.2 + va * 0.012, 0, 0.8), 'wall')
      }
    }
  }
  // other cars are as solid as you are
  touch(dt) {
    const { net, me, drive: D, yard } = this
    const more =
      yard === this.city
        ? yard.here
          ? yard.cars
          : []
        : yard.near
          ? yard.cars.filter((o) => o.way || yard === this.laps || yard.sights)
          : []
    for (const c of [...this.cars, ...more]) {
      if (c === me || (c.dir < 0 && c.side) || c.off) continue
      const [ds, dd] = net.between(me.s, me.d, c.s, c.d, 14),
        way = c.dir < 0 ? -1 : 1
      if (ds === Infinity) continue
      const co = Math.abs(Math.cos(me.psi)),
        si = Math.abs(Math.sin(me.psi)),
        hx = 2.2 * co + 0.86 * si,
        hy = 2.2 * si + 0.86 * co,
        // it may stand across the way
        cc = Math.abs(Math.cos(c.psi || 0)),
        cs = Math.abs(Math.sin(c.psi || 0)),
        la = HALF[c.type] * cc + WIDE[c.type] * cs,
        wb = HALF[c.type] * cs + WIDE[c.type] * cc,
        ox = hx + la - Math.abs(ds),
        oy = hy + wb - Math.abs(dd)
      if (ox <= 0 || oy <= 0) continue
      const m = MASS[c.type],
        X = clamp((Math.max(-hx, ds - la) + Math.min(hx, ds + la)) / 2, -2.2, 2.2),
        Y = clamp((Math.max(-hy, dd - wb) + Math.min(hy, dd + wb)) / 2, -1, 1),
        f = this.flow,
        // (one that comes out of the other street goes across, not along)
        [ca, cd] = c.across ? [0, c.v * c.way] : [c.v * way, c.vd],
        rel = [f[0] - D.r * Y - ca, f[1] + D.r * X - cd]
      if (ox < oy * 1.6) {
        // nose to tail
        const to = Math.sign(ds) || 1
        me.s = net.go(me.s, -to * Math.min(ox, 5 * dt) * 0.7)
        if (rel[0] * to > 0) {
          const j = (1.15 * rel[0]) / (1 / D.car.mass + 1 / m + (Y * Y) / D.car.swing)
          this.knock(X, Y, -j, 0)
          if (c.across) c.go = c.v = 0
          else c.v = Math.max(0, c.v + (way * j) / m)
          this.hit(c, Math.abs(rel[0]), ds > 0 === way > 0 ? 'rear' : 'front')
        }
      } else {
        const to = Math.sign(dd) || 1
        me.d -= to * Math.min(oy, 3 * dt) * 0.6
        c.d += to * Math.min(oy, 3 * dt) * 0.4
        if (rel[1] * to > 0) {
          const j = (1.2 * rel[1]) / (1 / D.car.mass + 1 / m + (X * X) / D.car.swing),
            rub = clamp(rel[0] * 200, -Math.abs(j) * 0.3, Math.abs(j) * 0.3)
          this.knock(X, Y, -rub, -j)
          if (c.across) c.go = c.v = Math.max(0, c.v + (c.way * j) / m)
          else {
            c.vd += (j / m) * 0.8
            c.v = Math.max(0, c.v + (way * rub) / m)
          }
          this.hit(c, Math.abs(rel[1]) * 1.5, 'side')
        }
      }
    }
  }
  hit(c, hard, how) {
    if (hard < 0.35) return
    this.bang(clamp(0.1 + hard * 0.07, 0, 1.3), 'car')
    this.bumped = { car: c, hard, how, t: this.t }
    c.brake = 1
    if (hard < 1.2) return
    c.hurt = Math.max(c.hurt, 5 + hard)
    if (c === this.friend)
      this.mood.part = true // it has seen enough for tonight
    else this.events.push(c.type > 1 ? 'hornT' : 'horn')
  }

  // Nobody at the wheel: a calm driver who keeps left, passes what is slower, and picks a way at every split.
  pilot(dt) {
    if (this.net.road(this.me.s).track) return this.laps.pilot(dt)
    const { net, me, drive: D, line: q } = this,
      v = Math.max(5, D.u),
      n = net.ahead(me.s, 900)
    if (!n) this.way = null
    else if (this.way?.fork !== n.fork)
      this.way = {
        fork: n.fork,
        // (it doesn't leave town without being told to)
        leave: n.fork.road.apart
          ? false
          : n.fork.road.quiet
            ? this.stops > h(this.t * 1.31 + n.fork.at)
            : h(this.t * 1.31 + n.fork.at) < 0.55,
      }
    else if (n.here && n.far < 90) this.way.leave = q.lane < 0 // no gap in time: then it is the other road tonight
    const leave = !!this.way?.leave && !!n
    let want = L
    const [gl, vl] = this.gapAhead(me, L, 110),
      [gr, vr] = this.gapAhead(me, R, 110)
    const left = this.runs(me, leave),
      alone = this.strait(me),
      pace = this.pace * (net.road(me.s).ease || 1)
    if (alone < 280) want = L
    else if (left < 240) want = R
    else if (n && n.far < 560) want = leave && n.here ? L : R
    else if (gl < v * 2.4 && vl < pace - 2) want = R
    if (q.lane !== want) {
      const g = want < 0 ? gl : gr
      if ((g > v * 0.8 || (want < 0 ? vl : vr) > v) && this.clear(me, want, 9)) q.lane = want
    }
    me.lane = q.lane
    // the line it drives moves from lane to lane in about four seconds
    const lot = this.lot.aim(me) // at the parking area it knows where to stop
    q.v += (((lot ? lot.d : q.lane) - q.d) * 1.45 - 2.4 * q.v) * dt
    q.v = clamp(q.v, -0.3 * Math.max(0, D.u), 0.3 * Math.max(0, D.u)) // at a walking pace it takes longer
    q.d += q.v * dt
    // on a wet road everybody takes it a little easier, and leaves more room
    const care = this.weather.care(me.s)
    if (this.tick % 5 === 0) q.most = this.cap(me.s, 3.5 * care * care, pace + 3, leave)
    const [g, gv] = this.gapAhead(me, q.lane, 110),
      [off, more] = this.bent(me, leave),
      ahead = net.at(net.go(me.s, v * 0.3, leave)).k - (off ? 2 * APART : 0),
      bend = ahead + ((q.d + off - me.d) * 1.7 + (q.v + more * v - me.vd) * 2.5) / (v * v),
      L0 = D.car.nose + D.car.tail
    let to = Math.min(pace * care + 1.6 * noise(this.t * 0.05, 40), q.most ?? 99)
    if (q.lane < 0 && left < 240) to = Math.min(to, Math.sqrt(6 * Math.max(0, left - 16)))
    if (q.lane > 0 && alone < 240) to = Math.min(to, Math.sqrt(6 * Math.max(0, alone - 16)))
    if (lot) to = Math.min(to, lot.v)
    const a = clamp(
        Math.min((to - D.u) * (lot ? 1.5 : 0.55), g < 90 ? this.behind(me, g, gv, 0.8 / care ** 3, 1.5) : 9, this.red(me)),
        -7 * D.wet,
        lot ? 1 : 1.3,
      ),
      need = a + D.held_back
    // the last metre, and then only a foot on the brake: any harder, and the car would think that it should go backwards
    if (!lot && D.u < 0.4 && need < 0.1) return { steer: 0, wheel: 0, gas: 0, brake: 0.26, shift: 0 } // it waits at a light, or behind somebody who does
    if (lot && (lot.far < 0.35 || (D.u < 0.3 && lot.far < 2)))
      return { steer: 0, wheel: 0, gas: 0, brake: D.u > 0.5 ? 0.34 : 0.26, shift: 0 }
    return {
      steer: 0,
      wheel: clamp(bend * (L0 + 0.0008 * v * v) + (bend * v - D.r) * 0.12, -0.5, 0.5),
      gas: clamp(need / Math.max(0.8, D.reach), 0, 1),
      brake: need < -0.45 ? clamp((-need - 0.2) / 9.4, 0, 1) : 0,
      shift: 0,
    }
  }
  // with your hands off, would it be in the wall soon?
  wayward() {
    const { net, me } = this,
      r = net.road(me.s),
      [a, b] = net.walls(r, me.s - r.from, me.d),
      later = me.d + me.vd * 1.3 - 0.5 * net.at(me.s).k * me.v * me.v * 1.7
    if (this.yard.near && Math.abs(me.v) < 3) return false // nobody parks by accident
    return later < a + 0.95 || later > b - 0.95 || Math.abs(me.psi) > 0.5
  }

  // Wheels and springs. Every joint in the road knocks the front axle first and then the rear one, and the body rocks after it.
  ride(c, dt) {
    const { axle: w, wheel } = BODIES[c.body],
      hit = (at) => !c.run && Math.floor((c.s + at) / 42) !== Math.floor((c.s + at - c.v * dt * c.dir) / 42),
      k = Math.min(1.4, c.v / 36),
      soft = [1, 1.35, 1.1, 0.8][c.type],
      rough = noise(this.t * 2.3 + c.row * 9, 31) * 0.05 + noise(this.t * 7 + c.row * 5, 32) * 0.05
    c.turn = (c.turn + (c.v * dt) / wheel) % (Math.PI * 2)
    if (hit(w * c.dir)) c.vnod += 0.055 * k * soft
    if (hit(-w * c.dir)) c.vnod -= 0.055 * k * soft
    if (hit(w * c.dir) || hit(-w * c.dir)) c.vup += 0.07 * k * soft
    c.vup += (-c.up * 190 - c.vup * 9 + rough * (k * 9 * soft + (c === this.me ? 90 * (this.rough || 0) : 0))) * dt
    c.up += c.vup * dt
    c.vnod += (-c.nod * 170 - c.vnod * 9 + noise(this.t * 3.1 + c.row * 4, 33) * 0.35 * k * soft) * dt
    c.nod += c.vnod * dt
  }

  step(dt) {
    const { net, me, drive: D, yard } = this
    this.t += dt
    this.tick = (this.tick || 0) + 1
    this.full = full(this.clock / 3600)
    this.prev = this.cur
    const I = this.input
    this.idle = I.steer || I.gas || I.brake || I.shift ? 0 : this.idle + dt
    if (this.idle === 0) this.auto = false
    // Let go of everything, and it drives itself again: soon if it is heading for the wall, and after a while in any case. In the middle of
    // turning into a bay it only stops, and that is it: parked.
    let stop = false
    if (
      !this.auto &&
      !this.loner &&
      !yard.rest &&
      !(yard.on(me, -20) && Math.abs(me.v) < 0.5) && // there the engine goes off instead
      (this.idle > (this.patience ?? 9) || (this.idle > 0.7 && this.wayward()))
    ) {
      if (yard.on(me, -20) && (Math.abs(me.psi) > 0.45 || me.d > 2.8 || yard === this.city)) stop = true
      else {
        this.auto = true
        D.auto = true
        this.line = { d: me.d, v: me.vd, lane: me.d > 0 ? R : L }
        this.way = null
      }
    }
    this.events.push(...this.weather.step(dt, this.t + this.hour, this.cam))
    const f = net.at(me.s),
      road = { bank: f.bank, slope: Math.asin(clamp(f.t[1], -1, 1)) * Math.cos(me.psi), wet: this.weather.slick(me.s, me.v) },
      track = net.road(me.s).track
    if (track) road.under = this.laps.under()
    else if (net.road(me.s).ground) road.under = this.verge()
    let rough = 0
    for (const what in this.on) {
      const n = road.under ? road.under.filter((u) => u[3] === what).length / 4 : 0
      this.on[what] = ease(this.on[what], n, 16, dt)
    }
    if (road.under) for (const u of road.under) rough += u[2] / 4
    this.rough = rough * clamp(Math.abs(me.v) / 22, 0, 1)
    this.shake = Math.max(this.shake, 0.42 * this.rough)
    // Slow and pointing at a wall, or the wrong way after a spin: the gas swings the car round. Nobody wants to do a three-point
    // turn on an expressway.
    const askew = Math.abs(me.psi),
      crooked =
        !yard.near && // there is room enough there to do it properly
        (askew > 0.3 ? Math.abs(D.u) < 6 : askew > 0.05 && this.rub > 0 && Math.abs(D.u) < 2) &&
        Math.abs(D.w) < 3 &&
        (this.auto || I.gas > 0.2)
    this.swing = ease(this.swing || 0, crooked ? 1 : 0, 6, dt)
    if (crooked) {
      const turn = -Math.sign(me.psi) * Math.min(Math.abs(me.psi) * 2.2, 1.5) * this.swing
      D.r = ease(D.r, turn, 12, dt)
      me.psi += (turn - D.r) * dt
      D.w *= 1 - 3 * dt
      this.line = { d: me.d, v: 0, lane: me.d > 0 ? R : L }
    }
    // (at the parking area and on the circuit there is no lane to be kept in: the wheels go where you turn them)
    I.bend = I.askew = undefined
    if (I.along && !yard.near && !track) {
      // which way the lane goes that you are in, a moment from now, because tyres need that long. Where the road splits, the
      // left lane is the one that turns off.
      const left = me.d < -0.6,
        [off, more] = this.bent(me, left),
        next = net.at(net.go(me.s, Math.max(0, D.u) * 0.24, left)).k - (off ? 2 * APART : 0)
      // it stays where you put it: once the key is up and it has stopped crossing the road, that is its line
      if (I.steer || this.keep === undefined || this.stuck || Math.abs(me.vd - more * D.u) > 0.7) this.keep = me.d - off
      // (with the gas stuck it runs a little wide, and somebody has to hold it in)
      // On a road that winds one drives it oneself: there they only take a part of it.
      const part = net.road(me.s).narrow ? 0.62 : 1
      I.bend =
        next * D.u * Math.abs(D.u) * (this.stuck ? 0.9 : 1) * part -
        9.81 * Math.sin(f.bank) +
        clamp((this.keep + off - me.d) * 1.6, -2.2, 2.2) * part
      I.askew = me.psi - more
    } else this.keep = undefined
    if (this.stuck) {
      I.gas = clamp((this.stuck - D.u) * 0.5 + 0.35, 0, 1)
      I.brake = 0
    }
    const hands = this.city.minds(this.auto ? this.pilot(dt) : stop ? { steer: 0, gas: 0, brake: 0.3, shift: 0 } : I),
      rests = yard.rests(dt, hands),
      led = !rests && !track && yard.leads(dt)
    if (!rests && !led) D.step(dt, hands, road)
    I.shift = 0
    this.rub = Math.max(0, (this.rub || 0) - dt)
    if (!led) this.roll_on(dt)
    this.tidy()
    this.company(dt)
    this.drivers(dt)
    this.lot.step(dt)
    this.laps.step(dt)
    this.city.step(dt)
    for (const b of this.bays) b.step(dt)
    this.touch(dt)
    if (this.tick % 8 === 1) {
      const r = net.road(me.s),
        s = me.s - r.from
      me.begs = this.stuck_in(me, !r.track && net.left(r, Math.min(r.L, s + 45)) < 0.94 ? 0 : 999)
      this.look_up()
      this.listen()
    }
    // the sun comes up, and you were there
    if (this.high > -5 && this.high < 3 && !this.auto && (this.clock / 3600) % 24 < 9) this.tape.mark('dawn', 0.8)
    if (!this.yard.rest) this.own_lamps(dt)
    this.tape.step(dt)
    if (!this.friend.off) this.gap = net.between(me.s, me.d, this.friend.s, this.friend.d, 1200)[0]
    this.follow(dt)

    this.feel(dt)
    for (const c of this.cars) {
      if (c.off) continue
      this.ride(c, dt)
      if (c !== me && c !== this.friend && !c.run)
        c.roll = ease(c.roll, clamp(net.at(c.s).k * c.dir * c.v * c.v * 0.006, -0.05, 0.05), 4, dt)
      // it signals before it moves over, and both sides at once when it has been hit
      const over = c.lane - c.d,
        turn = c.run
          ? c.signal || 0
          : c === me || c === this.friend || c.dir < 0
            ? 0
            : c.wait > 0
              ? -Math.sign(c.lane)
              : Math.abs(over) > 0.45
                ? Math.sign(over)
                : 0,
        flash = (this.t * 1.45 + c.row * 0.37) % 1 < 0.55
      if ((this.tick + c.row) % 16 === 0 || c.on === undefined) c.on = this.lit_up(c) ? 1 : 0
      c.lamp = c.on + (flash ? (c.hurt > 0 || c.thanks > 0 ? 6 : turn ? (turn < 0 ? 2 : 4) : 0) : 0)
      if (c.thanks > 0) c.thanks -= dt
    }
    if (this.yard.rest && !this.yard.rest.start) me.lamp = 0
    for (const c of this.ghosts) if (!c.off) this.ride(c, dt)
    this.film_it(dt)
  }
  get cam() {
    return this.view === 'inside' ? this.me : this.chase
  }
  film_it(dt) {
    this.hand += dt
    this.operate(dt, this.cam)
    this.cur = this.snapshot(this.cam)
    if (!this.prev) this.prev = this.cur
    this.table(this.cam)
  }

  // ---------------------------------------------------------------- when nothing drives
  // In the garage: engine off, dashboard dark, and the neighbours asleep next to you.
  park() {
    const { net, me, friend, chase, drive: D } = this,
      g = net.garage.from + BAY
    this.view = 'inside'
    this.parked = true
    this.auto = false
    this.lot.fresh()
    this.city.fresh()
    this.city.here = false
    this.laps.leave()
    this.engine = this.lit = this.beam = this.sweep = 0
    Object.assign(me, { s: g, d: 0, lane: 0, v: 0, vd: 0, psi: 0, brake: 0, lamp: 0, way: null })
    Object.assign(chase, { s: g, d: 0, v: 0, vd: 0 })
    Object.assign(this, { rub: 0, slip: 0, gas: 0, steer: 0, rpm: 0, shake: 0, bump: 0, acc: 0, pull: 0 })
    D.roll_at(0)
    D.auto = true
    friend.off = true
    for (const c of this.cars)
      if (c !== me)
        Object.assign(c, {
          off: true,
          again: 1e9,
          v: 0,
          vd: 0,
          brake: 0,
          lamp: 0,
          wait: 0,
          hurt: 0,
          thanks: 0,
          roll: 0,
          pitch: 0,
          up: 0,
          nod: 0,
        })
    for (const [row, d, back] of [
      [3, -3.12, 0.3],
      [4, 6.25, 0.1],
      [6, -6.2, -0.2],
    ])
      Object.assign(this.cars[row], { off: false, s: g + back, d, lane: d, dir: 1 })
    this.tun = 1
    this.weather.over = 0
    this.weather.glass.fill(0)
    this.jn = undefined
    this.prev = null
    this.still(1 / 60)
    this.prev = null
    this.still(1 / 60)
  }
  // The world waits, and only the camera moves: in the garage, or while the tape is held.
  still(dt) {
    this.prev = this.cur
    if (this.parked) this.t += dt
    else if (!this.yard.rest) this.own_lamps(dt)
    this.look_up()
    this.events.push(...this.weather.step(dt, this.t + this.hour, this.cam, !this.parked))
    this.shake *= Math.exp(-dt * 3.2)
    this.jolt *= Math.exp(-dt * 1.6)
    this.film_it(dt)
  }
  // out of the bay and up the ramp: only your car, and no steering
  creep(dt, I) {
    const { net, me, drive: D } = this
    this.prev = this.cur
    this.t += dt
    this.events.push(...this.weather.step(dt, this.t + this.hour, me))
    D.step(dt, I, { bank: 0, slope: Math.asin(net.at(me.s).t[1]), wet: this.weather.slick(me.s, me.v) })
    me.s = net.go(me.s, D.u * dt)
    me.v = D.u
    this.feel(dt)
    this.ride(me, dt)
    this.film_it(dt)
  }

  // what the rest of the demo wants to know about your car
  feel(dt) {
    const { net, me, drive: D } = this
    for (const e of D.events) this.events.push(e)
    D.events.length = 0
    this.rpm = D.rpm
    this.gear = D.gear
    this.gas = D.gas
    if (this.yard.rest) this.rpm = this.yard.rest.rpm || 0
    this.steer = D.wheel * 15
    this.slip = Math.max(...D.on.map((t) => t.slip))
    const [ax, ay] = D.felt
    this.acc = ease(this.acc || 0, ax, 9, dt)
    this.pull = ease(this.pull || 0, ay, 9, dt)
    me.brake = ease(me.brake, D.foot > 0.06 && D.gear > 0 ? 1 : 0, 16, dt)
    me.roll = D.roll
    me.pitch = D.pitch
    const cam = this.cam,
      own = net.road(cam.s),
      smooth = own.track || (own.ground && cam.s - own.from > own.ground[0] && cam.s - own.from < own.ground[1]) // no joints in it
    for (const c of [this.friend, this.chase]) {
      if (c.run) continue
      const k = net.at(c.s).k * c.v * c.v
      c.roll = ease(c.roll, clamp(k * 0.0045, -0.05, 0.05), 5, dt)
      c.pitch = ease(c.pitch, 0, 5, dt)
    }
    const jn = Math.floor(cam.s / 42)
    if (jn !== this.jn) {
      this.jn = jn
      this.bump = cam.v > 4 && !smooth ? 1 : 0
      if (this.bump) this.events.push('joint')
    }
    this.bump = (this.bump || 0) * Math.exp(-dt * 7)
    this.shake *= Math.exp(-dt * 3.2)
    this.jolt *= Math.exp(-dt * 1.6)
    this.tun = ease(this.tun ?? 0, net.inTunnel(cam.s) ? 1 : 0, 9, dt)
  }
  // out in the country there is grass beside the road
  verge() {
    const { net, me, drive } = this,
      c = Math.cos(me.psi),
      s = Math.sin(me.psi),
      r = net.road(me.s),
      at = me.s - r.from
    if (at < r.ground[0] || at > r.ground[1] || r.tunnel(at)) return undefined
    const paved = r.bay && at > r.bay[0] - 12 && at < r.bay[1] + 12
    return drive.on.map((t) => {
      const d = me.d + t.x * s + t.y * c
      return d > 4.1 || (d < -4.1 && !paved) ? [0.62, 0.05, 0.75, 'grass'] : [1, 0, 0, null]
    })
  }
  // numbers that must never run away, whatever happens
  tidy() {
    const D = this.drive
    if (![D.u, D.w, D.r, this.me.d, this.me.psi, this.me.s].every(Number.isFinite)) {
      D.roll_at(10)
      Object.assign(this.me, { d: L, psi: 0, s: Number.isFinite(this.me.s) ? this.me.s : this.net.loop.from })
    }
  }
  bang(k, what) {
    if (this.t - (this.lastBang || -9) > 0.12) {
      this.struck = { hard: k, what } // (what it sounds like depends on it)
      this.events.push(what === 'car' ? 'crash' : 'scrape')
      this.lastBang = this.t
    }
    this.shake = Math.min(1.4, this.shake + k)
    this.jolt = Math.min(1, this.jolt + k * 0.8)
  }

  // the person holding the camera: looks where the action is, gets there late, never holds quite still
  operate(dt, cam) {
    const o = this.op,
      t = this.hand,
      inside = this.view === 'inside',
      v = inside ? this.me.v : this.chase.v
    const was = o.look,
      own = Math.min(1, Math.hypot(...this.head)),
      place = inside && !own && !this.hold && (this.eyes || (!(o.mine > t) && this.yard.gaze)),
      f = this.frame(cam, 0),
      P = (s, d, y) => {
        const w = this.net.pos(s, d, y),
          q = [w[0] - f.p[0], w[1] - f.p[1], w[2] - f.p[2]]
        return [
          q[0] * f.r[0] + q[1] * f.r[1] + q[2] * f.r[2],
          q[0] * f.u[0] + q[1] * f.u[1] + q[2] * f.u[2],
          -(q[0] * f.f[0] + q[1] * f.f[1] + q[2] * f.f[2]),
        ]
      },
      base = inside ? [-0.03, 1.125, -0.06] : [-0.12, 1.125, -0.06]
    // Now and then the camera turns to something else for a moment (glance.js), but nobody looks away from the road while you are driving, unless you ask,
    // nor in one of the short jobs. And once the car drives itself again it takes a while before somebody has eyes for anything else.
    const now = (o.watch += dt / this.rush),
      busy =
        !inside || !this.auto || own || this.hold || this.gaze || place || this.parked || this.rush > 1 || (this.round && !this.round.over)
    if (busy) {
      o.until = Math.max(o.until, now + 12)
      if (this.rush > 1 && GLANCES[o.look]) o.look = 'road'
    } else if (now > o.until) {
      const next = o.look === 'road' ? choose(this, { base, f, P }, h(now * 1.7), now > o.late) : 'road'
      o.until = now + (GLANCES[next]?.long ?? 0.4)
      if (next) {
        o.look = next
        o.who = GLANCES[next]?.when?.(this, { base, f, P })
      }
    }
    if (!inside || !this.auto || own) o.look = 'road'
    if (this.hold && inside) o.look = this.hold
    if (own) o.mine = t + 5 // whoever turns the head themselves is left alone for a while
    if (this.gaze) o.look = 'thing'
    else if (place) o.look = 'place'
    else if (o.look === 'thing' || o.look === 'place') o.look = 'road'
    const glance = GLANCES[o.look],
      name = glance ? o.look : o.look === 'place' && place.name
    if (name) o.shown[name] = now
    if (o.look !== was) {
      o.hunt = 0.9
      if (GLANCES[was]) {
        o.until = now + ROAD[0]
        o.late = o.until + ROAD[1] * h(now)
      } else if (o.look === 'road') o.until = Math.max(o.until, now + 12)
    }
    let yaw, pitch, zoom, foc
    // up the road, along the way you are going
    const leave = inside ? (this.auto ? !!this.way?.leave : cam.d < -0.3) : this.net.road(this.me.s) !== this.net.road(cam.s),
      S = this.net.go(cam.s, this.laps.here || this.net.road(cam.s).narrow ? clamp(12 + v * 1.1, 14, 48) : 48, leave), // (in a hairpin one looks round it)
      other_road = this.net.road(S) !== this.net.road(cam.s),
      far = P(S, other_road ? (leave ? 1.2 : -1.2) : inside ? cam.d * 0.5 : this.me.d, 1.0)
    if (o.look === 'thing') {
      const q = this.gaze.at.map((v, i) => v - base[i] - (this.gaze.lean?.[i] || 0))
      yaw = Math.atan2(q[0], -q[2])
      pitch = Math.atan2(q[1], Math.hypot(q[0], q[2]))
      zoom = this.gaze.zoom
      foc = this.gaze.foc || Math.hypot(...q)
    } else if (o.look === 'place') {
      const w = place.p,
        q = [w[0] - f.p[0], w[1] - f.p[1], w[2] - f.p[2]],
        x = q[0] * f.r[0] + q[1] * f.r[1] + q[2] * f.r[2] - base[0],
        y = q[0] * f.u[0] + q[1] * f.u[1] + q[2] * f.u[2] - base[1],
        z = q[0] * f.f[0] + q[1] * f.f[1] + q[2] * f.f[2] + base[2]
      yaw = Math.atan2(x, z)
      pitch = Math.atan2(y, Math.hypot(x, z)) * 0.9
      zoom = place.zoom
      foc = place.foc || Math.hypot(x, y, z)
    } else if (glance) [yaw, pitch, zoom, foc] = glance.aim(this, { base, f, P }, o.who)
    else {
      yaw = Math.atan2(far[0] - base[0], -far[2]) * 0.85
      pitch = 0.012
      zoom = inside ? 70 : 52
      foc = 18
      const other = inside ? this.friend : this.me,
        r = other.off ? [0, 0, 0] : P(other.s, other.d, 0.8),
        ds = -r[2]
      if (ds > 4 && ds < 45) {
        const ry = Math.atan2(r[0] - base[0], ds)
        yaw = lerp(yaw, ry, inside ? 0.45 : 0.8)
        if (!inside) pitch = lerp(pitch, Math.atan2(r[1] - base[1], ds), 0.35)
      }
      // a picture that stands upright has room for the dashboard, and no use for so much roof
      pitch -= 0.28 * clamp((1.05 - this.shape) / 0.5, 0, 1)
    }
    // Your head: far enough round to look out of the back. It gets there quickly and comes back by itself, and the neck
    // is behind the eyes, so turning moves them too.
    const [hx, hy] = this.head
    o.turn = ease(o.turn || 0, Math.sign(hx) * Math.abs(hx) ** 1.5 * 2.8, 8, dt)
    o.tip = ease(o.tip || 0, Math.sign(hy) * Math.abs(hy) ** 1.5 * (hy < 0 ? 0.75 : 0.5), 8, dt)
    const away = Math.min(1, Math.abs(o.turn) + Math.abs(o.tip))
    yaw *= 1 - away * 0.8
    const w = 0.55 + v * 0.013,
      // the hand that holds the camera gets nervous when you do
      temper = this.auto ? 0 : this.tape.temper,
      // (while the night goes by, the camera stands on the dashboard)
      A =
        0.9 *
        (this.calm ?? 1) *
        (1 - 0.94 * this.yard.quick) *
        (1 - 0.55 * this.page) *
        (1 - 0.35 * away) *
        (temper > 0 ? 1 + 0.4 * temper : 1 + 0.25 * temper)
    // while the car stands there is no hurry
    o.easy = o.look === 'place' || glance?.slow ? 1 : Math.max(0, (o.easy || 0) - dt * 0.6)
    const [pull, damp] = o.easy > 0 && !own ? [6.5, 5.1] : [26, 8.4]
    o.vy = (o.vy || 0) + ((yaw - o.yaw) * pull - (o.vy || 0) * damp) * dt
    o.yaw += o.vy * dt
    o.vp = (o.vp || 0) + ((pitch - o.pitch) * pull - (o.vp || 0) * damp) * dt
    o.pitch += o.vp * dt
    o.zoom = ease(o.zoom, zoom / (o.look === 'road' ? this.tele || 1 : 1), 2.6, dt)
    o.hunt = Math.max(0, (o.hunt || 0) - dt)
    o.foc = ease(o.foc, foc * (o.hunt > 0 ? 1 + 0.8 * Math.sin(o.hunt * 14) * o.hunt : 1), 5, dt)
    // whoever sits there leans against what the car does
    const k = inside ? this.pull : this.net.at(cam.s).k * v * v,
      S1 = this.shake * (this.calm ?? 1),
      B = this.bump * (this.calm ?? 1),
      wob = Math.sin(t * 46) * B
    o.ay =
      o.yaw +
      o.turn +
      A * (0.011 * noise(t * 0.45, 1) + 0.008 * noise(t * 1.6, 2) + 0.0032 * noise(t * 6.5, 3) + 0.00055 * w * noise(t * 19, 4)) +
      S1 * 0.05 * noise(t * 13, 5)
    o.ap =
      o.pitch +
      o.tip +
      A * (0.009 * noise(t * 0.5, 6) + 0.005 * noise(t * 1.9, 7) + 0.0024 * noise(t * 7.5, 8) + 0.0012 * w * noise(t * 24, 9)) +
      S1 * 0.06 * noise(t * 15, 10) -
      0.01 * wob
    o.ar = clamp(-k * 0.0035, -0.05, 0.05) + A * (0.012 * noise(t * 0.33, 11) + 0.004 * noise(t * 2.1, 12)) + S1 * 0.06 * noise(t * 11, 13)
    // leaning over to see something better
    o.lean = (o.lean || [0, 0, 0]).map((v, i) => ease(v, this.gaze?.lean?.[i] || 0, 4, dt))
    const sway = (o.sway = ease(o.sway ?? 1, this.gaze?.sway ?? 1, 5, dt))
    o.x =
      o.lean[0] +
      base[0] +
      0.11 * Math.sin(o.turn) +
      0.012 * sway * noise(t * 0.7, 14) -
      clamp(k * 0.0022, -0.03, 0.03) +
      S1 * 0.02 * noise(t * 12, 15)
    o.y = o.lean[1] + base[1] + 0.008 * sway * noise(t * 0.9, 16) - 0.006 * wob + S1 * 0.015 * noise(t * 16, 17)
    o.z = o.lean[2] + base[2] + 0.11 * (1 - Math.cos(o.turn)) + 0.01 * sway * noise(t * 0.6, 18) - clamp(this.acc * 0.0045, -0.045, 0.045)
    this.fov = o.zoom
    this.focus = Math.max(0.12, o.foc)
    this.glass = [-o.yaw * 0.7, o.pitch * 0.9]
    this.screen = clamp(1.6 - Math.abs(o.yaw + o.turn) * 2.2, 0, 1) // how much of the picture is seen through the windscreen
  }

  // How far out of town that is: 0 in the city, 1 in the country, where the sky at night is dark and one sees further.
  wild([x, , z]) {
    return z < -8000 ? 1 : clamp((-x - 1700) / 1900, 0, 1)
  }

  frame(c, vis = 1, tilt = 1) {
    const f = this.net.at(c.s),
      d = c.dir ?? 1,
      psi = c.psi ?? Math.atan2((c.vd || 0) * d, Math.max(6, c.v)),
      cs = Math.cos(psi),
      sn = Math.sin(psi),
      p = this.net.pos(c.s, c.dir === -1 ? (c.side ?? 9.2) + c.d : c.d, 0, f)
    let F = f.t.map((v) => v * d),
      R = f.r.map((v) => v * d)
    F = F.map((v, i) => v * cs + R[i] * sn)
    let U = f.u
    const pt = (c.pitch || 0) * tilt
    F = F.map((v, i) => v + U[i] * pt)
    let l = Math.hypot(...F)
    F = F.map((v) => v / l)
    R = [F[1] * U[2] - F[2] * U[1], F[2] * U[0] - F[0] * U[2], F[0] * U[1] - F[1] * U[0]]
    l = Math.hypot(...R)
    R = R.map((v) => v / l)
    U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]]
    const rl = (c.roll || 0) * vis
    if (rl) {
      const a = Math.cos(rl),
        b = Math.sin(rl),
        R2 = R.map((v, i) => v * a + U[i] * b)
      U = U.map((v, i) => v * a - R[i] * b)
      R = R2
    }
    return { p, f: F, r: R, u: U }
  }
  snapshot(cam) {
    const f = this.frame(cam),
      o = this.op
    const hv = 0.004 * noise(this.t * 9, 21) * Math.min(1, cam.v / 30) - 0.012 * (this.bump || 0) * Math.sin(this.t * 40)
    const m = new THREE.Matrix4()
      .makeBasis(new THREE.Vector3(...f.r), new THREE.Vector3(...f.u), new THREE.Vector3(-f.f[0], -f.f[1], -f.f[2]))
      .setPosition(f.p[0] + f.u[0] * hv, f.p[1] + f.u[1] * hv, f.p[2] + f.u[2] * hv)
    return {
      m,
      q: new THREE.Quaternion().setFromRotationMatrix(m),
      p: new THREE.Vector3().setFromMatrixPosition(m),
      a: [o.ay, o.ap, o.ar, o.x, o.y, o.z],
    }
  }
  // where everything was at one instant while the shutter was open: k = -1 is a frame ago, 0 is now
  pose(k) {
    const a = this.prev,
      b = this.cur,
      w = 1 + k,
      q = a.q.clone().slerp(b.q, w),
      p = a.p.clone().lerp(b.p, w),
      car = new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)),
      A = a.a.map((v, i) => lerp(v, b.a[i], w))
    const cam = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(A[1], -A[0], A[2], 'YXZ')).setPosition(A[3], A[4], A[5])
    return { car, cam: new THREE.Matrix4().multiplyMatrices(car, cam) }
  }

  // everything the light needs to know this frame
  table(cam) {
    const D = this.D,
      put = (r, c, a) => {
        const i = (r * 8 + c) * 4
        for (let k = 0; k < a.length; k++) D[i + k] = a[k]
      },
      inside = this.view === 'inside',
      cs = cam.s,
      eye = this.frame(cam),
      // how far ahead of the camera something is
      rel = (f) => (f.p[0] - eye.p[0]) * eye.f[0] + (f.p[1] - eye.p[1]) * eye.f[1] + (f.p[2] - eye.p[2]) * eye.f[2]
    const near = []
    for (let i = 0; i < GHOSTS; i++) if (!this.ghosts[i]) put(ROWS + i, 0, [0, -500, 0, 0])
    for (const c of [...this.cars, ...this.ghosts, ...(this.yard.here ? this.yard.cars.filter((o) => !o.out) : [])]) {
      if (c.off) {
        put(c.row, 0, [0, -500, 0, 0])
        continue
      }
      // the wheels stay on the road; how the body leans over them is up to the shader
      const f = this.frame(c, 0, 0),
        hide = c === this.me && inside,
        v = f.f.map((x) => x * c.v)
      put(c.row, 0, hide ? [0, -500, 0, 0] : [...f.p, c.type])
      put(c.row, 1, [...f.f, c.brake])
      put(c.row, 2, [...v, this.net.inTunnel(c.s) ? 1 : 0])
      put(c.row, 3, [...c.col, c.s])
      put(c.row, 4, [...f.u, c.lamp])
      put(c.row, 5, [c.turn, c.roll, c.pitch + c.nod, c.up])
      put(c.row, 6, [...c.rim, c.kind])
      put(c.row, 7, [0, ...c.plate, c.flake])
      if (!hide) near.push({ c, f, ds: rel(f) })
    }
    put(NOBODY, 0, [0, -900, 0, 0])
    this.yard.table(put, eye.p)
    const slot = (k, row) => (D[slotAt(k)] = row),
      // whoever is behind the camera, wherever that looks, doesn't have to be drawn
      [sin, cos] = [Math.sin(this.op.ay || 0), Math.cos(this.op.ay || 0)],
      look = eye.f.map((v, i) => v * cos + eye.r[i] * sin)
    for (const n of near) {
      const q = n.f.p.map((v, i) => v - eye.p[i])
      n.far = Math.hypot(...q)
      n.seen = n.far < 16 || q[0] * look[0] + q[1] * look[1] + q[2] * look[2] > 0.2 * n.far
    }
    this.plain = {}
    this.tiny = {}
    for (const [name, { near: close }] of Object.entries(BODIES)) {
      const all = near.filter((n) => n.seen && n.c.body === name).sort((a, b) => Math.abs(a.ds - 6) - Math.abs(b.ds - 6)),
        [first, most] = SLOTS[name],
        // on tape a car is 40 pixels wide at 24 m; zooming in brings the details back
        far = close * Math.max(1, this.tele || 1),
        n = Math.min(most, all.filter(({ ds }) => ds > -far / 2 && ds < far).length)
      for (let i = 0; i < most; i++) slot(first + i, i < n ? all[i].c.row : NOBODY)
      // the others stand at the front of their slots, so that only as many are drawn as there are
      const rest = all.slice(n),
        limit = FAR * Math.max(1, this.tele || 1)
      for (const [more, some, list] of [
        ['Far', this.plain, rest.filter((n) => n.far < limit)],
        ['Tiny', this.tiny, rest.filter((n) => n.far >= limit)],
      ]) {
        const [from, room] = SLOTS[name + more]
        for (let i = 0; i < Math.min(room, Math.max(2, list.length)); i++) slot(from + i, i < list.length ? list[i].c.row : NOBODY)
        some[name] = list.length
      }
    }
    // whoever has a lamp on, the nearest first
    const shine = near.filter((n) => n.c.lamp % 2 || n.c.brake > 0.1).sort((a, b) => Math.abs(a.ds) - Math.abs(b.ds))
    for (let i = 0; i < ROWS + GHOSTS; i++) {
      const n = shine[i]
      put(SEEN + i, 0, n ? [...n.f.p, n.c.type] : [0, -900, 0, 0])
      if (!n) continue
      put(SEEN + i, 1, [...n.f.f, n.c.brake])
      put(SEEN + i, 4, [...n.f.u, n.c.lamp])
    }
    const beams = []
    const cf = eye
    if (!inside || this.beam) beams.push([cf, inside ? 33000 * this.beam : 13000, 1.9])
    if (!inside) {
      const f = near.find((n) => n.c === this.me)
      if (this.beam) beams.push([f.f, 26000 * this.beam, 2.3])
    }
    const rv = near.find((n) => n.c === this.friend)
    if (rv && rv.ds > 0 && rv.ds < 160 && rv.c.lamp % 2) beams.push([rv.f, 26000, 2.3])
    // with nothing in its way its light would reach the road in front of you too, so it only has it while you look back at it
    const back = clamp((Math.abs(this.op.turn || 0) - 0.9) * 1.6, 0, 1)
    if (rv && inside && rv.ds <= 0 && rv.ds > -80 && back && rv.c.lamp % 2) beams.push([rv.f, 26000 * back, 2.3])
    beams.forEach(([f, I, z], i) => {
      const F = f.f.map((v, k) => v - f.u[k] * 0.012)
      put(40 + i, 0, [0, 1, 2].map((k) => f.p[k] + f.f[k] * z + f.u[k] * 0.62).concat(I))
      put(40 + i, 1, [...F, 0.56])
      put(40 + i, 2, [...f.r, 0])
    })
    const lights = [],
      tails = near
        .filter(
          (n) =>
            n.c.dir > 0 &&
            (n.c.lamp % 2 || n.c.brake > 0.1) &&
            (n.c.row < ROWS || n.c.more || n.c.out || n.c.way) &&
            n.ds > -4 &&
            n.ds < 170,
        )
        .sort((a, b) => a.ds - b.ds)
        .slice(0, 5),
      heads = near
        .filter((n) => n.c.dir < 0 && n.c.lamp % 2 && n.ds > -6 && n.ds < 230 && !this.net.inTunnel(n.c.s) && this.tun < 0.5)
        .sort((a, b) => a.ds - b.ds)
        .slice(0, 3)
    for (const n of tails) {
      const f = n.f,
        z = -BODIES[n.c.body].tail
      lights.push([
        [0, 1, 2].map((k) => f.p[k] + f.f[k] * z + f.u[k] * 0.75),
        9 * (n.c.lamp % 2) + 52 * n.c.brake,
        f.f.map((v) => -v),
        1.4,
        [1, 0.05, 0.025],
        0.03,
        f.r.map((v) => v * 0.55),
        0,
      ])
    }
    for (const n of heads) {
      const f = n.f
      lights.push([
        [0, 1, 2].map((k) => f.p[k] + f.f[k] * 2.4 + f.u[k] * 0.65),
        9000,
        f.f.map((v, k) => v - f.u[k] * 0.02),
        34,
        [1, 0.94, 0.8],
        0.1,
        f.r.map((v) => v * 0.55),
        n.c.side ? -1 : 0, // (behind the median they don't reach your road)
      ])
    }
    const g = [0, 1, 2].map((k) => cf.p[k] + cf.r[k] * 0.37 + cf.u[k] * 0.95 + cf.f[k] * 0.56)
    lights.push([g, 0.055 * (inside ? this.lit : 1), cf.f.map((v) => -v), 1.0, [1, 0.78, 0.5], 0.01, cf.r.map((v) => v * 0.09), 1])
    // the lamp in the roof: on while nobody drives, so that you find the key
    if (this.dome > 0.01 && inside)
      lights.push([
        [0, 1, 2].map((k) => cf.p[k] + cf.u[k] * 1.255 + cf.f[k] * 0.12),
        16 * this.dome,
        cf.u.map((v) => -v),
        0.7,
        [1, 0.74 + 0.07 * this.page, 0.44 + 0.13 * this.page], // (to a camera that looks at white paper the light soon seems white)
        0.004,
        cf.r.map((v) => v * 0.05),
        1,
      ])
    const there = (q) => [0, 1, 2].map((k) => cf.p[k] + cf.r[k] * q[0] + cf.u[k] * q[1] - cf.f[k] * q[2])
    if (this.torch && inside) {
      const { p, to, much } = this.torch,
        d = [0, 1, 2].map((k) => to[k] - p[k]),
        l = Math.hypot(...d),
        w = [0, 1, 2].map((k) => (cf.r[k] * d[0] + cf.u[k] * d[1] - cf.f[k] * d[2]) / l)
      lights.push([there(p), much, w, 90, [1, 0.93, 0.8], 0.0004, cf.r.map((v) => v * 0.004), 1])
    }
    for (let i = 0; i < 4; i++) put(120, i, this.bones && inside ? [...there(this.bones[i]), this.bones[i][3]] : [0, 0, 0, 0])
    lights.push(...this.yard.lights((c) => this.frame(c, 0, 0)))
    lights.forEach((l, i) => {
      put(44 + i, 0, [...l[0], l[1]])
      put(44 + i, 1, [...l[2], l[3]])
      put(44 + i, 2, [...l[4], l[5]])
      put(44 + i, 3, [...l[6], l[7]])
    })
    const occ = near
      .filter((n) => n.ds > -8 && n.ds < (n.c.parked ? 45 : 140) && (n.c.row < ROWS || n.c.row >= LOT_ROW))
      .sort((a, b) => a.ds - b.ds)
      .slice(0, 12)
    occ.forEach((n, i) => {
      const { f } = n
      put(108 + i, 0, [...f.p, [2.15, 2.15, 3.3, 5.1][n.c.type]])
      put(108 + i, 1, [...f.f, [0.8, 0.8, 1.0, 1.12][n.c.type]])
    })
    const u = this.sh.u
    u.cnt.value.set(beams.length, lights.length, occ.length, u.cnt.value.w)
    u.cr.value.set(...cf.r)
    u.cu.value.set(...cf.u)
    u.cf.value.set(...cf.f)
    u.camS.value = cs
    const r = this.net.at(cs).p
    u.road.value.set(r[0], r[1], r[2], u.road.value.w)
    u.camTun.value = this.tun
    u.time.value = this.t
    u.day.value = this.day
    u.sun.value.w = this.dark
    u.eup.value.w = this.awake
    // which light is on at each of the four crossings
    const sig = [0, 1, 2, 3].map((i) => {
      const [p, q] = this.city.phase(i)
      return p + Math.min(0.99, q)
    })
    u.sig.value.set(...sig)
    u.eface.value.w = this.weather.puffs
    u.wild.value = this.wild(r)
    const kmh = (inside ? this.me.v : this.chase.v) * 3.6
    u.gauge.value.set(
      Math.max(Math.abs(kmh) / 320, inside ? this.sweep : 0),
      Math.max((inside ? this.rpm : 3400) / 10000, inside ? this.sweep : 0),
      inside ? (0.16 + 0.62 * this.drive.boost) * this.engine + this.sweep * 0.8 : 0.3,
      inside ? this.lit : 1,
    )
  }
}
