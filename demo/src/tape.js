import { OPEN } from './roads.js'

// What is worth remembering about a drive. There is no score to look at while you drive, and nothing to win: whoever holds the
// camera marks the moments, quiet ones and loud ones, and writes them on the card when the tape comes out. Both kinds count.
// The first time something happens is worth more than the tenth, so a tape gets better by being a varied night, not by doing
// one thing over and over. What it does change is the company: see `temper` at the end.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  KMH = 3.6,
  HALF = [2.2, 2.32, 3.4],
  WIDE = [0.86, 0.85, 1.08],
  NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'],
  TENS = { 15: 'fifteen', 20: 'twenty', 30: 'thirty', 40: 'forty', 50: 'fifty' },
  say = (n) => NUMBER[n] || TENS[n] || String(n),
  who = (c) => (c.type === 2 ? 'a truck' : c.type ? (c.kind === 1 ? 'a taxi' : 'a saloon') : 'the other coupe')

// where you are, as you would tell it afterwards
const WHERE = {
  loop: [
    [880, 'in town'],
    [1240, 'on the way down to the tunnel'],
    [2120, 'in the long tunnel'],
    [2900, 'below the red tower'],
    [3980, 'on the loop'],
    [4520, 'in the short tunnel'],
    [9999, 'in town'],
  ],
  bay: [
    [600, 'on the way to the bay'],
    [940, 'under the railway yards'],
    [2660, 'on the bridge'],
    [3200, 'by the big wheel'],
    [4330, 'along the quays'],
    [5060, 'under the harbour'],
    [9999, 'coming back into town'],
  ],
  towers: [[9999, 'between the towers']],
  link: [
    [1000, 'behind the quays'],
    [3300, 'past the works'],
    [9999, 'over the rooftops'],
  ],
}
export const NAMES = {
  loop: ['都心環状線', 'Inner Loop'],
  bay: ['湾岸線', 'Bayshore'],
  towers: ['新宿線', 'Shinjuku'],
  link: ['横羽線', 'Yokohane'],
}
// worth turning your head for: x, z, from how far you can see it, and what is said about it
const SIGHTS = {
  tower: [-1430, 620, 1000, 'Look, the red tower. Nobody ever looks at it.'],
  wheel: [-1985, -2590, 1300, 'The big wheel was still lit, with nobody on it.'],
  twins: [1430, 330, 900, 'Two towers in one. Half the lights were still on. Go home, people.'],
  flare: [-166, -2330, 900, 'The flame at the works. You could feel it through the glass. I swear.'],
  flare2: [941, -2193, 900, 'The other flame. Somebody pays for that.'],
}

// Every kind of moment: which side it counts for, what it is worth, how long before it can come again, and what gets written.
// q says how good it was, from 0 to 1, and nth how often it has happened before.
const cap = (s) => s[0].toUpperCase() + s.slice(1),
  // the first time, the second, and so on; after the last it starts again with the second
  turns =
    (...lines) =>
    (o) =>
      lines[o.nth < lines.length ? o.nth : 1 + ((o.nth - 1) % (lines.length - 1))](o)
const KINDS = {
  // quiet
  pass: [
    'quiet',
    0.7,
    45,
    (o) =>
      o.n > 1
        ? `Past ${say(o.n)} of them ${o.at}, and back to the left every time.`
        : o.nth % 2
          ? `Past ${o.who} ${o.at}. Signal, over, past, back.`
          : `Past ${o.who} ${o.at} and back to the left. Like in the book.`,
  ],
  steady: [
    'quiet',
    1,
    150,
    (o) => `${o.kmh} km/h ${o.at}, for ${o.n > 1 ? say(o.n) + ' minutes' : 'a whole minute'}. The needle never moved.`,
  ],
  bend: [
    'quiet',
    0.8,
    60,
    turns(
      (o) => `A whole bend ${o.at}, in one movement.`,
      (o) => `Another bend like that ${o.at}. Like water round a stone.`,
      (o) => `Leaned on it ${o.at}, just enough, all the way round.`,
    ),
  ],
  tunnel: ['quiet', 0.9, 60, (o) => `${cap(o.at.replace(/^in /, ''))}${o.nth ? ' again' : ', from one end to the other'}, on one breath.`],
  bridge: [
    'quiet',
    0.9,
    60,
    turns(
      () => 'Slowly over the bridge. Good. Look at that.',
      () => 'Over the bridge again, no hurry. The water was dead flat.',
    ),
  ],
  beside: [
    'quiet',
    1.2,
    120,
    turns(
      (o) => `Side by side with the other coupe, ${o.at}. Nobody said a word.`,
      (o) => `Next to each other again ${o.at}. You could have passed a cigarette across.`,
      (o) => `Two cars, one speed, ${o.at}.`,
    ),
  ],
  let: [
    'quiet',
    0.9,
    40,
    turns(
      (o) => `Made room for ${o.who} ${o.at}. It said thank you.`,
      (o) => `Let ${o.who} go first ${o.at}. Two blinks. You’re welcome.`,
    ),
  ],
  shift: ['quiet', 0.7, 90, () => 'Changed up right where the engine sings, five times running.'],
  follow: ['quiet', 0.6, 180, (o) => `Behind a truck for a while, ${o.at}. Nothing wrong with that.`],
  sight: ['quiet', 0.8, 5, (o) => o.words],
  clean: ['way', 1, 0, (o) => `${o.n} kilometres and not a scratch on it.`],
  // loud
  close: [
    'loud',
    0.9,
    25,
    (o) =>
      o.q > 0.7
        ? `Past ${o.who} ${o.at} with a sheet of paper to spare.`
        : o.nth % 2
          ? `Past ${o.who} ${o.at}. I pulled my elbow in.`
          : `Past ${o.who} ${o.at} with a hand to spare.`,
  ],
  weave: ['loud', 0.9, 40, (o) => `Left, right, left, ${o.at}. ${cap(say(Math.max(2, o.n)))} cars.`],
  slide: [
    'loud',
    1.1,
    20,
    (o) =>
      o.n > 2
        ? `Sideways for ${say(o.n)} seconds ${o.at}. Somebody laughed. It may have been me.`
        : o.nth % 2
          ? `The back came round ${o.at}, had a look, and went home again.`
          : `Sideways ${o.at}. And back again.`,
  ],
  spin: [
    'loud',
    1,
    30,
    turns(
      (o) => `Right round ${o.at}, and didn’t touch a thing.`,
      (o) => `Right round again ${o.at}. I have seen everything twice now.`,
    ),
  ],
  fast: ['loud', 1.1, 90, (o) => `${o.kmh} on the needle ${o.at}. We stopped talking.`],
  chime: ['loud', 0.7, 400, () => 'The warning bell gave up before you did.'],
  slam: ['loud', 0.6, 60, () => 'Everything loose in the car is in the front now.'],
  tail: ['loud', 0.6, 90, (o) => `Close enough to ${o.who} to read the small print.`],
  red: ['loud', 0.5, 120, () => 'There is another gear, you know.'],
  nose: ['loud', 1, 30, (o) => `${cap(o.at)}: changed your mind with no road left to change it on.`],
  wrong: ['loud', 0.6, 200, () => 'The wrong way. We don’t talk about it.'],
  // what it cost
  wall: [
    'cost',
    0.6,
    14,
    (o) =>
      o.q > 0.6
        ? ['It had it coming.', 'It started it.', 'It is still there. We checked.', 'You two should talk.'][o.nth % 4].replace(
            /^/,
            `Hit the wall ${o.at}. `,
          )
        : o.nth % 2
          ? `A bit more paint for the wall ${o.at}.`
          : `Left some paint ${o.at}.`,
  ],
  knock: [
    'cost',
    0.7,
    10,
    (o) =>
      `That was ${o.who}, ${o.at}. ${o.who === 'the other coupe' ? 'We will hear about that.' : o.nth % 2 ? 'I waved.' : 'Sorry, whoever you are.'}`,
  ],
  // and where it went
  road: [
    'way',
    0.4,
    0,
    (o) =>
      ({
        bay: 'Off onto the bayshore line.',
        towers: 'Into the tall part of town.',
        link: 'The back way, past the works.',
        loop: 'Back on the loop.',
      })[o.road],
  ],
  all: ['way', 1.5, 0, () => 'Every road there is, in one night.'],
}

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
    const m = { kind, side, v, q, t, clock: this.sim.t, at: this.where(), nth: n, ...o }
    if (this.waiting && this.waiting.v >= m.v) return
    if (!this.waiting) this.due = t + 1.4
    this.waiting = m
  }
  where(S = this.sim.me.s) {
    const r = this.sim.net.road(S),
      s = S - r.from
    return WHERE[r.name].find(([to]) => s < to)[1]
  }
  write(m) {
    this.last[m.kind] = m.t
    this.count[m.kind] = (this.count[m.kind] || 0) + 1
    this.sum[m.side] += m.v
    m.text = KINDS[m.kind][3](m)
    this.marks.push(m)
    m.no = this.marks.length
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
      this.mark('clean', clamp(L.next / 20000, 0.3, 1), { n: say(Math.round(L.next / 1000)).replace(/^./, (c) => c.toUpperCase()) })
      L.next += L.next < 10000 ? 5000 : 10000
    }

    // ---- everybody you pass, and how
    for (const c of S.cars) {
      if (c === me || c.off || c.dir < 0) {
        L.cars.delete(c)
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
        if (L.weave.length > 1 && v - c.v > 7) this.mark('weave', clamp((L.weave.length - 1) / 3, 0.3, 1), { n: L.weave.length })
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
      if (L.bridge.whole && L.bridge.hi < 27 && L.bridge.t > 24) this.mark('bridge', clamp((L.bridge.t - 24) / 25, 0.2, 1))
      L.bridge = null
    }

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
          this.mark('slide', clamp(L.slide.t / 4 + (L.slide.most - 0.2) * 0.6, 0.1, 1), { n: Math.round(L.slide.t) })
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
      for (const [name, [x, z, far, words]] of Object.entries(SIGHTS)) {
        if (this.seen.includes(name)) continue
        const dx = x - p[0],
          dz = z - p[2],
          off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, -dz) - a), Math.cos(Math.atan2(dx, -dz) - a)))
        if (off < 0.24 && Math.hypot(dx, dz) < far && !tn) {
          if ((L.gaze = (L.gaze || 0) + dt) > 1.1) {
            this.seen.push(name)
            L.gaze = 0
            this.mark('sight', 0.6, { words })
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
    if (along < -7.6 && D.foot > 0.6) L.brake ||= { v }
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
      if (first && this.roads.length > 1) this.mark('road', 0.3, { road: r.name })
      if (first && new Set(this.roads).size === net.roads.length) this.whole = true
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

  // How you have been driving lately, from -1, all ease, to 1, all nerve. The company you keep and the hand that holds the
  // camera go by this.
  get temper() {
    return clamp(this.heat - this.ease, -1, 1)
  }

  // the card in the box. The best dozen moments, in the order they happened.
  card() {
    const km = this.m / 1000,
      { quiet, loud, cost } = this.sum,
      best = [...this.marks].sort((a, b) => b.v - a.v).slice(0, 12)
    return {
      km,
      minutes: this.t / 60,
      top: this.top * KMH,
      marks: best.sort((a, b) => a.t - b.t),
      more: this.marks.length - best.length,
      quiet: Math.round(quiet * 2),
      loud: Math.round(loud * 2),
      way: [...new Set(this.roads)].map((r) => NAMES[r]),
      word:
        km < 1
          ? 'Hardly worth the tape.'
          : cost > 3.2
            ? 'The door still opens. Mostly.'
            : quiet > 3 && loud > 3 && quiet < loud * 1.6 && loud < quiet * 1.6
              ? 'Half ambulance, half getaway. The best one yet.'
              : loud > 5 && loud > quiet * 1.6
                ? 'Nobody else gets to see this one.'
                : loud > quiet * 1.3 && loud > 1.5
                  ? 'A bit loud. Keeping it.'
                  : quiet > 5 && quiet > loud * 1.6
                    ? 'I could have slept on the back seat. I nearly did.'
                    : quiet > loud * 1.3 && quiet > 1.5
                      ? 'An easy one. The kind you play again.'
                      : 'Just driving. That was the idea.',
    }
  }
}
