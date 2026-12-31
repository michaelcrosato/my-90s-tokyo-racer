import { OPEN } from './roads.js'
import { t as line, has, lang } from './lang.js'
import { clock } from './track.js'

// What is worth remembering about a drive. There is no score to look at while you drive, and nothing to win: whoever holds the
// camera marks the moments, quiet ones and loud ones, and writes them on the card when the tape comes out. Both kinds count.
// The first time something happens is worth more than the tenth, so a tape gets better by being a varied night, not by doing
// one thing over and over. What it does change is the company: see `temper` at the end.
//
// A mark keeps what happened, not a sentence about it: the sentence is made when somebody reads the card, in their language.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  KMH = 3.6,
  HALF = [2.2, 2.32, 3.4],
  WIDE = [0.86, 0.85, 1.08],
  who = (c) => (c.type === 2 ? 'truck' : c.type ? (c.kind === 1 ? 'taxi' : 'saloon') : 'coupe')

// where you are, as you would tell it afterwards: up to which metre of a road it is called what
const WHERE = {
  loop: [
    [880, 'town'],
    [1240, 'down'],
    [2120, 'long'],
    [2900, 'tower'],
    [3980, 'loop'],
    [4520, 'short'],
    [9999, 'town'],
  ],
  bay: [
    [600, 'bay'],
    [940, 'yards'],
    [2660, 'bridge'],
    [3200, 'wheel'],
    [4330, 'quays'],
    [5060, 'harbour'],
    [9999, 'back'],
  ],
  towers: [[9999, 'towers']],
  link: [
    [1000, 'behind'],
    [3300, 'works'],
    [9999, 'roofs'],
  ],
  park: [
    [290, 'ramp'],
    [570, 'park'],
    [9999, 'wheel'],
  ],
  circuit: [
    [400, 'line'],
    [552, 'first'],
    [735, 'esses'],
    [858, 'hairpin'],
    [1124, 'arch'],
    [1260, 'hairpin2'],
    [1797, 'backs'],
    [2110, 'last'],
    [9999, 'line'],
  ],
  hakone: [
    [520, 'west'],
    [1000, 'gate'],
    [2450, 'fields'],
    [5300, 'up'],
    [6150, 'pass'],
    [9150, 'descent'],
    [9999, 'shore'],
    [99999, 'shore'],
  ],
  shonan: [
    [1560, 'shore'],
    [2130, 'cape'],
    [3900, 'village'],
    [9999, 'dunes'],
  ],
  street: [
    [1480, 'avenue'],
    [1640, 'crossing'],
    [9999, 'shops'],
  ],
}
// the names on the signs
export const SIGNS = {
  loop: '都心環状線',
  bay: '湾岸線',
  towers: '新宿線',
  link: '横羽線',
  park: '大黒PA',
  circuit: '紫峰サーキット',
  hakone: '箱根峠',
  shonan: '湘南海岸',
  street: '渋谷',
}
// worth turning your head for: x, z, and from how far you can see it
const SIGHTS = {
  tower: [-1430, 620, 1000],
  wheel: [-1985, -2590, 1300],
  twins: [1430, 330, 900],
  flare: [-166, -2330, 900],
  flare2: [941, -2193, 900],
  dog: [], // (where he sits is in the street: city.js)
  fuji: [], // the one everybody knows, far off in the west, on a clear day
}
// how far to the left of north it stands, seen from the pass (the shader paints it: SKY in shade.js)
const FUJI = -1.9

// Every kind of moment: which side it counts for, what it is worth, how long before it can come again, and which line gets written
// (they are in lines.json, under mark.). q says how good it was, from 0 to 1, and nth how often it has happened before.
const // the first time, the second, and so on; after the last it starts again with the second
  turns =
    (...ids) =>
    (o) =>
      ids[o.nth < ids.length ? o.nth : 1 + ((o.nth - 1) % (ids.length - 1))],
  just = (id) => () => id
const KINDS = {
  // quiet
  pass: ['quiet', 0.7, 45, (o) => (o.n > 1 ? 'pass.many' : o.nth % 2 ? 'pass.again' : 'pass.one')],
  steady: ['quiet', 1, 150, just('steady')],
  bend: ['quiet', 0.8, 60, turns('bend.one', 'bend.two', 'bend.more')],
  tunnel: ['quiet', 0.9, 60, turns('tunnel.one', 'tunnel.more')],
  bridge: ['quiet', 0.9, 60, (o) => (o.rain ? 'bridge.rain' : o.nth ? 'bridge.more' : 'bridge.one')],
  beside: ['quiet', 1.2, 120, turns('beside.one', 'beside.two', 'beside.more')],
  let: ['quiet', 0.9, 40, turns('let.one', 'let.more')],
  shift: ['quiet', 0.7, 90, just('shift')],
  follow: ['quiet', 0.6, 180, just('follow')],
  sight: ['quiet', 0.8, 5, (o) => 'sight.' + o.what],
  wet: ['quiet', 1, 120, just('wet')],
  clean: ['way', 1, 0, just('clean')],
  // the parking area
  stop: ['quiet', 1.1, 600, turns('stop.one', 'stop.more')],
  coffee: ['quiet', 1.1, 60, turns('coffee.one', 'coffee.more')],
  neat: ['quiet', 0.9, 60, turns('neat.one', 'neat.more')],
  patrol: ['way', 0.7, 60, turns('patrol.one', 'patrol.more')],
  convoy: ['quiet', 1.2, 120, just('convoy')],
  dawn: ['way', 1.2, 9999, just('dawn')],
  spill: ['loud', 0.8, 60, just('spill')],
  // the circuit
  lap: ['quiet', 1, 60, just('lap')],
  best: ['loud', 0.9, 30, turns('best.one', 'best.more')],
  laps: ['quiet', 1.2, 60, just('laps')],
  tyres: ['quiet', 0.9, 60, turns('tyres.one', 'tyres.more')],
  taxi: ['way', 1.1, 300, just('taxi')],
  grass: ['cost', 0.35, 40, turns('grass.one', 'grass.more')],
  gravel: ['cost', 0.6, 40, turns('gravel.one', 'gravel.more')],
  // out of town, and in the middle of it
  summit: ['quiet', 1.2, 600, turns('summit.one', 'summit.more')],
  sea: ['quiet', 1.1, 900, turns('sea.one', 'sea.more')],
  pins: ['quiet', 1.1, 60, just('pins')],
  narrow: ['loud', 0.9, 30, turns('narrow.one', 'narrow.more')],
  scramble: ['quiet', 1.2, 200, turns('scramble.one', 'scramble.more')],
  signal: ['loud', 0.5, 120, just('signal')],
  work: ['quiet', 0.9, 20, (o) => 'work.' + o.what],
  rest: ['quiet', 1.1, 600, (o) => 'rest.' + o.what],
  // the weather
  rain: ['way', 0.7, 150, turns('rain.one', 'rain.more')],
  after: ['way', 0.5, 150, turns('after.one', 'after.more')],
  roof: ['way', 0.6, 240, turns('roof.one', 'roof.more')],
  wipe: ['way', 0.8, 900, just('wipe')],
  // loud
  close: ['loud', 0.9, 25, (o) => (o.q > 0.7 ? 'close.paper' : o.nth % 2 ? 'close.more' : 'close.one')],
  weave: ['loud', 0.9, 40, just('weave')],
  slide: ['loud', 1.1, 20, (o) => (o.n > 2 ? 'slide.long' : o.nth % 2 ? 'slide.more' : o.wet ? 'slide.wet' : 'slide.one')],
  spin: ['loud', 1, 30, turns('spin.one', 'spin.more')],
  fast: ['loud', 1.1, 90, just('fast')],
  chime: ['loud', 0.7, 400, just('chime')],
  slam: ['loud', 0.6, 60, just('slam')],
  tail: ['loud', 0.6, 90, just('tail')],
  red: ['loud', 0.5, 120, just('red')],
  nose: ['loud', 1, 30, just('nose')],
  swim: ['loud', 1, 60, turns('swim.one', 'swim.more')],
  blind: ['loud', 0.8, 300, just('blind')],
  wrong: ['loud', 0.6, 200, just('wrong')],
  // what it cost
  wall: ['cost', 0.6, 14, (o) => (o.q > 0.6 ? 'wall.hard' + (1 + (o.nth % 4)) : o.nth % 2 ? 'wall.more' : 'wall.one')],
  knock: ['cost', 0.7, 10, (o) => (o.who === 'coupe' ? 'knock.friend' : o.nth % 2 ? 'knock.more' : 'knock.one')],
  // and where it went
  road: ['way', 0.4, 0, (o) => 'road.' + o.what],
  all: ['way', 1.5, 0, just('all')],
}

// ---------------------------------------------------------------- reading the card
export const words = (m) =>
  m.text ?? line('mark.' + m.id, { who: m.who && line('who.' + m.who), count: m.n ?? 1, kmh: m.kmh, time: m.time && clock(m.time) })
// (on the first day it was written on the card itself)
export const place = (m) => (!m.at ? '' : has('place.' + m.at) ? line('place.' + m.at) : m.at)
// roads used to be kept by the names on their signs
const OLD = Object.fromEntries(Object.entries(SIGNS).map(([k, v]) => [v, k]))
export const way = (c) => c.way.map((r) => (Array.isArray(r) ? OLD[r[0]] : r)).filter((r) => SIGNS[r])
export const verdict = (c) => (/^[a-z]+$/.test(c.word) ? line('word.' + c.word) : c.word)
// What is kept of a moment: when and where it was, and what it takes to write its sentence again. (The oldest ones only have the sentence.)
const brief = ({ no, id, text, at, who, n, kmh, time, clock }) => ({ no, id, text, at, who, n, kmh, time, clock: Math.floor(clock) })
const BEST = 12, // so many of them fit on a card
  round = (x, k) => Math.round(x * 10 ** k) / 10 ** k,
  rounds = (o, k) => Object.fromEntries(Object.entries(o).map(([name, x]) => [name, round(x, k)]))
const hour = (sec) => {
  const d = new Date(new Date(1993, 9, 18, 2, 47, 11).getTime() + sec * 1000)
  return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0')
}
// Everything that stands on a card, in the language of whoever reads it (card.js writes it down). no: the number of the tape
export const tell = (c, no) => ({
  no: line('card.no', { no: String(no) }),
  date: new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(1993, 9, 18)),
  roads: way(c).map((r) => ({ name: r, jp: SIGNS[r], own: line('road.' + r) })),
  far: line('card.km', { km: c.km }) + ' · ' + line('card.minutes', { count: Math.round(c.minutes) }),
  marks: c.marks.map((m) => ({ no: String(m.no).padStart(2, '0'), time: hour(m.clock), at: place(m), text: words(m) })),
  tally: ['quiet', 'loud'].filter((k) => c[k] > 0).map((k) => [line('card.' + k), c[k]]),
  word: verdict(c),
  none: way(c).length ? '' : line('card.empty'),
  spilt: c.marks.some((m) => m.id === 'spill'), // (it is the coffee one sees)
})

export class Tape {
  constructor(sim) {
    this.sim = sim
    this.heat = this.ease = 0
    this.fresh()
  }
  // a new cassette
  fresh() {
    Object.assign(this, {
      t: 0, // seconds and metres you drove yourself
      m: 0,
      top: 0,
      n: 0, // how many moments there were
      marks: [],
      count: {},
      last: {},
      sum: { quiet: 0, loud: 0, cost: 0, way: 0 },
      roads: [],
      flash: null,
      flashed: undefined,
      waiting: null,
      due: 0,
      seen: [],
      from: this.sim.t,
    })
    this.look = { cars: new Map(), unhurt: 0, next: 5000, passes: 0, passAt: -99, weave: [], shifts: 0 }
  }

  // something happened. Only the best of what happens within a second and a half gets its mark, and never two on top of each other.
  mark(kind, q = 0.5, o = {}) {
    const [side, worth, again] = KINDS[kind],
      t = this.t
    if (t - (this.last[kind] ?? -1e9) < again) return
    const n = this.count[kind] || 0,
      v = (worth * (0.55 + 0.9 * clamp(q, 0, 1))) / (1 + 0.55 * n)
    const m = { kind, side, v, q, t, clock: this.sim.t + this.sim.hour, at: this.where(), nth: n, ...o }
    if (this.waiting && this.waiting.v >= m.v) return
    if (!this.waiting) this.due = t + 1.4
    this.waiting = m
  }
  where(S = this.sim.me.s) {
    const r = this.sim.net.road(S),
      s = S - r.from
    return WHERE[r.name]?.find(([to]) => s < to)?.[1]
  }
  write(m) {
    this.last[m.kind] = m.t
    this.count[m.kind] = (this.count[m.kind] || 0) + 1
    this.sum[m.side] += m.v
    m.id = KINDS[m.kind][3](m)
    this.marks.push(m)
    m.no = ++this.n
    this.heard?.(m) // (some of them earn a stamp in the car's booklet: book.js)
    // not every one of them flashes: that would be a score
    if (this.t - (this.flashed ?? -99) > 18 || m.v > 1.15) {
      this.flash = { no: m.no, until: this.sim.t + 3.2, from: this.sim.t }
      this.flashed = this.t
    }
    if (m.side === 'quiet') this.ease = Math.min(1, this.ease + 0.3 * m.v)
    if (m.side === 'loud') this.heat = Math.min(1, this.heat + 0.34 * m.v)
    if (m.side === 'cost') this.ease *= 0.5
  }

  step(dt) {
    const S = this.sim,
      { me, drive: D, net, friend } = S,
      L = this.look
    this.heat *= Math.exp(-dt / 100)
    this.ease *= Math.exp(-dt / 140)
    if (this.flash && S.t > this.flash.until) this.flash = null
    // While it drives itself there is nothing to remember. Whatever was going on is forgotten.
    if (S.auto) {
      L.cars.clear()
      L.calm = L.bend = L.tunnel = L.bridge = L.beside = L.behind = L.near = L.side = L.brake = null
      L.wet = L.swim = L.blind = L.idle = 0
      L.roof = undefined
      S.bumped = S.scraped = null
      return
    }
    const v = me.v,
      s = me.s,
      r = net.road(s),
      at = s - r.from,
      [along, across] = D.felt || [0, 0],
      f = net.at(s)
    this.t += dt
    // Not only the moments: the hours in between count as well, a little, one way or the other.
    const over = clamp((v - 37) / 10, 0, 2.2)
    this.sum.loud += 0.0045 * over * dt
    this.heat = Math.min(1, this.heat + 0.009 * over * dt)
    if (v > 14 && v < 33 && D.foot < 0.1 && Math.abs(across) < 4) this.sum.quiet += 0.0014 * dt
    this.m += Math.max(0, v) * dt
    this.top = Math.max(this.top, v)

    // ---- knocks. Whatever you were in the middle of is off.
    const hurt = (S.bumped && S.bumped.hard > 0.6) || S.scraped > 0.5
    if (S.bumped?.hard > 0.6) this.mark('knock', clamp(S.bumped.hard / 8, 0, 1), { who: who(S.bumped.car) })
    else if (S.scraped > 0.5) this.mark('wall', clamp(S.scraped / 7, 0, 1))
    S.bumped = S.scraped = null
    if (hurt) {
      Object.assign(L, { unhurt: 0, next: 5000, passes: 0, weave: [], slide: null, turned: null, bend: null, tunnel: null })
      L.cars.clear()
    }
    L.unhurt += Math.max(0, v) * dt
    if (L.unhurt > L.next) {
      this.mark('clean', clamp(L.next / 20000, 0.3, 1), { n: Math.round(L.next / 1000) })
      L.next += L.next < 10000 ? 5000 : 10000
    }

    // ---- everybody you pass, and how
    for (const c of S.cars) {
      if (c === me || c.off || c.dir < 0) {
        L.cars.delete(c)
        // where there is one lane for each way, those who come towards you go by within an arm's length
        if (c.dir < 0 && !c.side && !c.off && v + c.v > 17 && !hurt) {
          const [ds, dd] = net.between(s, me.d, c.s, c.d, 12),
            gap = Math.abs(dd) - WIDE[0] - WIDE[c.type]
          if (Math.abs(ds) < 3 && gap < 0.55) this.mark('narrow', clamp(1 - gap / 0.55, 0.2, 1), { who: who(c) })
        }
        continue
      }
      const [ds, dd] = net.between(s, me.d, c.s, c.d, 60)
      if (!Number.isFinite(ds)) {
        L.cars.delete(c)
        continue
      }
      const len = HALF[0] + HALF[c.type],
        q = L.cars.get(c) || (L.cars.set(c, { ds, gap: 9, quick: 0 }), L.cars.get(c)),
        gap = Math.abs(dd) - WIDE[0] - WIDE[c.type]
      if (Math.abs(ds) < len) {
        q.gap = Math.min(q.gap, gap)
        q.quick = Math.max(q.quick, v - c.v)
        q.braked ||= D.foot > 0.25
      }
      if (q.ds > -len - 2 && ds <= -len - 2 && q.gap < 8) {
        // past it
        if (q.gap < 0.75 && q.quick > 6)
          this.mark('close', clamp(1 - (q.gap - 0.1) / 0.65, 0, 1) * clamp(q.quick / 16, 0.4, 1), { who: who(c) })
        else if (q.gap > 1 && c !== friend && v < 37 && q.quick < 14) {
          if (this.t - L.passAt > 40) L.passes = 0
          L.passes++
          L.passAt = this.t
          L.passed = who(c)
        }
        L.weave = L.weave.filter((w) => this.t - w.t < 6.5)
        const side = Math.sign(dd)
        if (!L.weave.length || L.weave.at(-1).side !== side) L.weave.push({ t: this.t, side })
        else L.weave = [{ t: this.t, side }]
        if (L.weave.length > 1 && v - c.v > 7)
          this.mark('weave', clamp((L.weave.length - 1) / 3, 0.3, 1), { n: Math.max(2, L.weave.length) })
        q.gap = 9
        q.quick = 0
      }
      // One that comes over in front of you because you left it room. It thanks you with its hazard lights, as they do.
      if (
        c !== friend &&
        q.lane !== undefined &&
        q.lane !== c.lane &&
        c.lane === me.lane &&
        ds > len &&
        ds < 34 &&
        D.gas < 0.35 &&
        v > 9 &&
        c.v < v + 6
      ) {
        c.thanks = 3
        this.mark('let', D.foot > 0.03 || L.eased > 0.6 ? 0.9 : 0.4, { who: who(c) })
      }
      q.lane = c.lane
      // and one you cut up lets you know
      if (
        ds < -len &&
        ds > -len - 1.2 - c.v * 0.16 &&
        Math.abs(dd) < 1.5 &&
        Math.abs(me.vd) > 0.5 &&
        c !== friend &&
        S.t - (S.hooted || -9) > 7
      ) {
        S.hooted = S.t
        S.events.push(c.type === 2 ? 'hornT' : 'horn')
        c.brake = 1
      }
      q.ds = ds
    }
    L.eased = D.gas < 0.2 ? (L.eased || 0) + dt : 0
    // (none of that means anything on a circuit)
    if (r.track) Object.assign(L, { passes: 0, weave: [] })
    // back to the left, with room to spare: that is how it is done
    if (L.passes && me.d < -1 && this.t - L.passAt > 1.2 && this.t - L.passAt < 14) {
      if (L.passes > 1 || this.t - L.passAt > 5) {
        this.mark('pass', clamp(L.passes / 5, 0.2, 1), { n: L.passes, who: L.passed })
        L.passes = 0
      }
    }

    // ---- holding a speed
    if (!L.calm || Math.abs(v - L.calm.v) > 1.3 || v < 15 || v > 40) L.calm = { v, t: 0, done: 0 }
    L.calm.t += dt
    if (L.calm.t > 60 * (1 + L.calm.done * 2)) {
      L.calm.done++
      this.mark('steady', clamp(L.calm.t / 240, 0.3, 1), { kmh: Math.round(L.calm.v * KMH), n: Math.round(L.calm.t / 60) })
    }

    // ---- a bend taken in one movement: well leaned on, and nothing jerked
    const pull = Math.abs(f.k) * v * v
    L.jerk = (L.jerk || 0) + (Math.abs(across - (L.was ?? across)) / dt - (L.jerk || 0)) * Math.min(1, 6 * dt)
    L.was = across
    if (pull > 2.2 && !L.bend && v > 14) L.bend = { a: 0, most: 0, jerk: 0, foot: 0, side: Math.sign(f.k) }
    if (L.bend) {
      const b = L.bend
      b.a += f.k * v * dt
      b.most = Math.max(b.most, Math.abs(across))
      b.jerk = Math.max(b.jerk, L.jerk)
      b.foot = Math.max(b.foot, D.foot)
      if (pull < 1.6 || Math.sign(f.k) !== b.side) {
        if (Math.abs(b.a) > 0.8 && b.most > 2.4 && b.most < 6.4 && b.jerk < 7.5 && b.foot < 0.12)
          this.mark('bend', clamp((b.most - 2) / 4, 0, 1))
        L.bend = null
      }
    }

    // ---- hairpins, one after the other. A wheel in the grass, and one begins again.
    if (hurt || S.on.grass > 0.3) L.pins = 0
    if (r.narrow && Math.abs(f.k) > 0.042) L.pin = (L.pin || 0) + Math.abs(f.k) * v * dt
    else if (L.pin) {
      if (L.pin > 1.9) {
        L.pins = (L.pins || 0) + 1
        if (L.pins > 2) this.mark('pins', clamp(L.pins / 7, 0.3, 1), { n: L.pins })
      }
      L.pin = 0
    }
    if (r.top && at > r.top[0] && at < r.top[1]) this.mark('summit', 0.7)
    if (r.sea && at > r.sea[0] && at < r.sea[1]) this.mark('sea', 0.7)

    // ---- a whole tunnel, and the bridge
    const tn = r.tunnels.find(([a, b]) => at >= a && at < b)
    if (tn) {
      if (L.tunnel?.tn !== tn) L.tunnel = { tn, whole: at < tn[0] + 30, lo: v, hi: v, foot: 0, d: me.d > 0, one: true }
      const q = L.tunnel
      q.lo = Math.min(q.lo, v)
      q.hi = Math.max(q.hi, v)
      q.foot = Math.max(q.foot, D.foot)
      if (me.d > 0 !== q.d && Math.abs(me.d) > 0.6) q.one = false
    } else if (L.tunnel) {
      const q = L.tunnel
      if (q.whole && q.hi - q.lo < 2.8 && q.foot < 0.1 && q.one && q.lo > 13)
        this.mark('tunnel', clamp(1 - (q.hi - q.lo) / 3, 0.2, 1), { at: q.at })
      L.tunnel = null
    }
    if (L.tunnel) L.tunnel.at = this.where()
    if (r.bridge && at > r.bridge[0] && at < r.bridge[3]) {
      L.bridge ||= { t: 0, hi: 0, whole: at < r.bridge[0] + 40 }
      L.bridge.t += dt
      L.bridge.hi = Math.max(L.bridge.hi, v)
    } else if (L.bridge) {
      if (L.bridge.whole && L.bridge.hi < 27 && L.bridge.t > 24)
        this.mark('bridge', clamp((L.bridge.t - 24) / 25, 0.2, 1), { rain: S.weather.rain > 0.3 })
      L.bridge = null
    }

    // ---- the weather, and what you make of it
    const { weather: W } = S,
      hard = W.rain * W.over // what comes down on the car
    if (W.rain < 0.02) L.dry = true
    if (L.dry && W.rain > 0.14 && hard > 0.1) {
      L.dry = false
      L.rained = 0
      this.mark('rain', W.rain)
    }
    if (L.dry && L.rained > 45 && W.over > 0.5) {
      L.rained = 0
      L.ended = true
      this.mark('after', 0.5)
    }
    if (!L.dry) L.rained = (L.rained || 0) + dt
    if (L.roof === false && tn && W.rain > 0.45) this.mark('roof', W.rain)
    L.roof = !!tn
    // so many minutes on a wet road, and always gently
    if (hurt || D.foot > 0.5 || L.slide || v < 12) L.wet = 0
    else if (W.rain > 0.1) L.wet = (L.wet || 0) + dt
    if (L.wet > 120) {
      this.mark('wet', 0.7, { n: Math.round(L.wet / 60) })
      L.wet = 0
    }
    // the tyres swim
    L.swim = W.slick(s, v) > 1.13 ? (L.swim || 0) + dt : 0
    if (L.swim > 1.2) this.mark('swim', clamp((v - 34) / 18, 0.2, 1), { kmh: Math.floor((v * KMH) / 5) * 5 })
    // and the wipers: off when they are needed, or still going long after
    L.blind = W.glass.mode === 'off' && hard > 0.35 && v > 15 ? (L.blind || 0) + dt : 0
    if (L.blind > 14) this.mark('blind', 0.6)
    L.idle = L.ended && W.rain < 0.02 && (W.glass.mode === 'slow' || W.glass.mode === 'fast') ? (L.idle || 0) + dt : 0
    if (L.idle > 50) this.mark('wipe', 0.7)

    // ---- the other coupe right next to you
    const [fs, fd] = friend.off ? [99, 0] : net.between(s, me.d, friend.s, friend.d, 60)
    L.beside = Math.abs(fs) < 4 && Math.abs(fd) > 1.8 && v > 14 ? (L.beside || 0) + dt : Math.max(0, (L.beside || 0) - dt * 3)
    if (L.beside > 16) {
      this.mark('beside', clamp(v / 45, 0.3, 1))
      L.beside = 0
    }

    // ---- behind somebody: too close, or just right
    const [g, gv, c] = S.gapAhead(me, me.d, 90),
      secs = g / Math.max(1, v)
    L.near = c && secs < 0.34 && v > 15 ? (L.near || 0) + dt : 0
    if (L.near > 6) this.mark('tail', clamp(1 - secs / 0.34, 0.2, 1), { who: who(c) })
    L.behind = c && c.type === 2 && secs > 1 && secs < 3 && Math.abs(gv - v) < 2 ? (L.behind || 0) + dt : 0
    if (L.behind > 35) this.mark('follow', 0.5)

    // ---- sideways
    const beta = Math.atan2(D.w, Math.max(3, Math.abs(D.u)))
    if (Math.abs(beta) > 0.19 && v > 8) {
      L.slide ||= { t: 0, most: 0 }
      L.slide.t += dt
      L.slide.most = Math.max(L.slide.most, Math.abs(beta))
      L.slide.calm = 0
    } else if (L.slide) {
      L.slide.calm += dt
      if (L.slide.calm > 0.7 && Math.abs(me.psi) < 0.3) {
        if (L.slide.t > 0.45 && !L.turned)
          this.mark('slide', clamp(L.slide.t / 4 + (L.slide.most - 0.2) * 0.6, 0.1, 1), { n: Math.round(L.slide.t), wet: D.wet < 0.85 })
        L.slide = null
      }
    }
    if (Math.abs(me.psi) > 2.5) L.turned ||= { t: 0 }
    if (L.turned) {
      L.turned.t += dt
      if (Math.abs(me.psi) < 0.25 && v > 4) {
        if (L.turned.t < 7) this.mark('spin', 0.7)
        L.turned = null
      }
    }
    L.back = v < -3 || (Math.abs(me.psi) > 2 && v < -2) ? (L.back || 0) + dt : 0
    if (L.back > 5) this.mark('wrong', 0.5)

    // ---- something to look at, and you did
    if (Math.hypot(...S.head) > 0.12) {
      const p = net.pos(s, me.d, 1),
        a = Math.atan2(f.t[0], -f.t[2]) + me.psi + S.op.ay
      for (const [name, spot] of Object.entries(SIGHTS)) {
        if (this.seen.includes(name)) continue
        const [x, z, far] =
          name === 'dog'
            ? S.city.dog
            : name === 'fuji'
              ? [
                  p[0] + 3e4 * Math.sin(FUJI),
                  p[2] - 3e4 * Math.cos(FUJI),
                  S.day > 0.35 && p[0] < -2300 && p[2] > -8000 && S.weather.lid < 0.4 ? 4e4 : 0,
                ]
              : spot
        const dx = x - p[0],
          dz = z - p[2],
          off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, -dz) - a), Math.cos(Math.atan2(dx, -dz) - a)))
        if (off < 0.24 && Math.hypot(dx, dz) < far && !tn) {
          if ((L.gaze = (L.gaze || 0) + dt) > 1.1) {
            this.seen.push(name)
            L.gaze = 0
            this.mark('sight', 0.6, { what: name })
          }
        }
      }
    } else L.gaze = 0

    // ---- the needle, the pedals and the gears
    if (v > 60) L.fast = Math.max(L.fast || 0, v)
    else if (L.fast) {
      this.mark('fast', clamp((L.fast - 58) / 18, 0.2, 1), { kmh: Math.floor((L.fast * KMH) / 5) * 5 })
      L.fast = 0
    }
    L.over = v > 29.2 ? (L.over || 0) + dt : v < 26 ? 0 : L.over
    if (L.over > 75) this.mark('chime', 0.4)
    if (along < -7.6 * D.wet && D.foot > 0.6) L.brake ||= { v }
    else if (L.brake) {
      if (L.brake.v - v > 19 && !hurt) this.mark('slam', clamp((L.brake.v - v) / 40, 0.2, 1))
      L.brake = null
    }
    L.red = D.rpm > 7820 ? (L.red || 0) + dt : 0
    if (L.red > 1.6) this.mark('red', 0.5)
    if (!D.auto && D.gear > (L.gear ?? 9) && L.rpm) {
      L.shifts = L.rpm > 5600 && L.rpm < 7750 ? L.shifts + 1 : 0
      if (L.shifts >= 5) {
        this.mark('shift', 0.6)
        L.shifts = 0
      }
    }
    L.gear = D.gear
    L.rpm = D.rpm

    // ---- which way it went
    const t = net.throat(r, at)
    if (t && t.fork.from) {
      // still on the striped part between the two roads, with the nose right in front
      if (t.q > OPEN - 18 && Math.abs(me.d + (t.main ? t.wide / 2 : -3.43 - t.wide / 2)) < 1.05) L.late = this.t
    } else if (L.late && this.t - L.late < 1.5 && !hurt) {
      this.mark('nose', 0.7)
      L.late = 0
    }
    if (this.roads.at(-1) !== r.name) {
      const first = !this.roads.includes(r.name)
      this.roads.push(r.name)
      if (first && this.roads.length > 1) this.mark('road', 0.3, { what: r.name })
      // (a parking area is no road)
      if (first && net.roads.every((q) => q.quiet || this.roads.includes(q.name))) this.whole = true
    }
    if (this.whole && this.t - (this.last.road ?? -99) > 20) {
      this.whole = false
      this.mark('all', 1)
    }

    if (this.waiting && this.t > this.due) {
      this.write(this.waiting)
      this.waiting = null
    }
  }

  // Two hours fit on one. (While the car drives itself, and while hours go by at the parking area, nothing is recorded.)
  get full() {
    return this.t > 7200
  }
  // How you have been driving lately, from -1, all ease, to 1, all nerve. The company you keep and the hand that holds the
  // camera go by this.
  get temper() {
    return clamp(this.heat - this.ease, -1, 1)
  }

  // the best of its moments, in the order they happened
  get best() {
    return [...this.marks]
      .sort((a, b) => b.v - a.v)
      .slice(0, BEST)
      .sort((a, b) => a.t - b.t)
  }
  // the card in the box
  card() {
    const km = this.m / 1000,
      { quiet, loud, cost } = this.sum,
      { best } = this
    return {
      km: round(km, 3),
      minutes: round(this.t / 60, 2),
      top: Math.round(this.top * KMH),
      marks: best.map(brief),
      more: this.n - best.length,
      quiet: Math.round(quiet * 2),
      loud: Math.round(loud * 2),
      way: [...new Set(this.roads)],
      word:
        km < 1
          ? 'none'
          : cost > 3.2
            ? 'cost'
            : quiet > 3 && loud > 3 && quiet < loud * 1.6 && loud < quiet * 1.6
              ? 'both'
              : loud > 5 && loud > quiet * 1.6
                ? 'wild'
                : loud > quiet * 1.3 && loud > 1.5
                  ? 'loud'
                  : quiet > 5 && quiet > loud * 1.6
                    ? 'calm'
                    : quiet > loud * 1.3 && quiet > 1.5
                      ? 'quiet'
                      : 'plain',
    }
  }

  // The tape stays in the camera when the page is closed: everything it takes to go on with it next time. Of its moments that is the best
  // ones, because what isn't among them now never gets on to the card any more, and how many there were.
  pack() {
    const { t, m, top, n, count, last, sum, seen } = this,
      roads = [...new Set(this.roads)] // each of them once, and at the end the one it is on
    if (roads.at(-1) !== this.roads.at(-1)) roads.push(this.roads.at(-1))
    return {
      t: round(t, 1),
      m: round(m, 1),
      top: round(top, 2),
      n,
      marks: this.best.map((q) => ({ ...brief(q), kind: q.kind, t: round(q.t, 1), v: round(q.v, 3) })),
      count,
      last: rounds(last, 1),
      sum: rounds(sum, 3),
      roads,
      seen,
    }
  }
  unpack(o) {
    this.fresh()
    const like = (a, b) => typeof a === typeof b && Array.isArray(a) === Array.isArray(b)
    for (const k of ['t', 'm', 'top', 'n', 'marks', 'count', 'last', 'sum', 'roads', 'seen']) if (o && like(this[k], o[k])) this[k] = o[k]
    for (const k of ['quiet', 'loud', 'cost', 'way']) this.sum[k] = +this.sum[k] || 0
    this.marks = this.marks.filter((q) => q && KINDS[q.kind] && typeof q.id === 'string')
    // (it didn't always say how many there were: then all of them are there)
    this.n = Math.max(this.n, this.marks.length, ...this.marks.map((q) => +q.no || 0))
  }
}
