// Which hand of a driver goes where on the steering wheel.
//
// From gecam (engine/src/vehicles/hands.ts, `DriversHands`), under the Apache License 2.0: see LICENSE in this folder. Changed for Night
// Tape: what is left is only what decides about the hands; where they are in the car, how they are closed and the way to the gear lever are
// in arms.js, and a hand that has to pass a spoke now opens.
//
// The hands hold the rim and turn with it. When it carries one of them too far, that hand loosens, slides back along the rim and closes again
// while the other one holds. One at a time. When the rim runs faster than hands can follow, it runs through them.
const RAD = Math.PI / 180,
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  ease = (x) => {
    const t = clamp(x, 0, 1)
    return t * t * (3 - 2 * t)
  },
  wrap = (a) => a - 360 * Math.round(a / 360)

export class Grips {
  // ring: how far the rim is from the middle, in metres; home: where the hands rest, in degrees above a quarter to three; spokes: where
  // they meet the rim, in degrees from the right, against the clock
  constructor(ring, home, spokes) {
    Object.assign(this, { ring, home, spokes, last: null, speed: 0 })
    this.one = [0, 1].map(() => ({ at: home, u: 1, from: home, to: home, time: 0.4, idle: 0, slip: 0, over: 0 }))
    this.lo = home - 68
    this.hi = Math.max(home + 26, 72) // each hand keeps to its own half, or they would meet at the top
  }
  // how much a spoke is in the way of the fingers there, with the wheel turned by so many degrees: 0 to 1. On the inner side of the rim they
  // reach some twenty degrees to both sides
  spoke(side, a, turn) {
    const at = (side ? a : 180 - a) - turn
    let near = 180
    for (const s of this.spokes) near = Math.min(near, Math.abs(wrap(s - at) - (side ? 1 : -1)))
    return ease((29 - near) / 8)
  }
  // the nearest place without one
  clear(side, a, turn) {
    let best = clamp(a, this.lo, this.hi),
      least = 1e9
    for (let d = -24; d <= 24; d += 3) {
      if (a + d < this.lo || a + d > this.hi) continue
      const c = this.spoke(side, a + d, turn) * 40 + Math.abs(d)
      if (c < least) [least, best] = [c, a + d]
    }
    return best
  }
  // One moment later. turn: how far the wheel is turned, radians against the clock; away: how far each hand is away, doing something else:
  // from 0, on the rim, to 1.
  // Angles are those of the right hand: 0 to the right, 90 at the top. The left hand's are mirrored.
  step(turn, dt, away) {
    const d = (turn - (this.last ?? turn)) / RAD,
      { lo, hi, home: h, one } = this
    this.last = turn
    if (dt > 0) this.speed += (d / dt - this.speed) * Math.min(1, dt * 14)
    const fast = Math.abs(this.speed)
    for (const side of [0, 1]) {
      const o = one[side],
        other = one[1 - side],
        t = side ? d : -d,
        goes = (v) => clamp(v + t, lo - 18, hi + 9)
      if (o.u < 1) {
        // it still goes with the rim until it has let go, and again from when it has taken hold. Until then it looks for a place that will
        // be free, because the wheel hasn't stood still in the meantime
        if (o.u < 0.16) o.from = goes(o.from)
        o.u = Math.min(1, o.u + dt / o.time)
        const left = (1 - o.u) * o.time
        if (o.u > 0.86) o.to = clamp(o.to + t, lo - 18, hi + 9)
        else if (o.u > 0.3) o.to += clamp(this.clear(side, o.to, turn / RAD + this.speed * left) - o.to, -220 * dt, 220 * dt)
        o.slip *= 1 - Math.min(1, dt * 20)
        if (o.u >= 1) o.at = o.to
        continue
      }
      if (away[side] > 0) {
        // while it lets go it still goes with the rim. It comes back to about where it was
        o.at = away[side] < 0.2 ? goes(o.at) : away[side] < 0.98 ? o.at : clamp(o.at, h - 20, h + 24)
        o.slip *= 1 - Math.min(1, dt * 7)
        continue
      }
      const at = o.at + t
      o.at = goes(o.at)
      // (it lets go a moment before a rim that is much too fast has carried it all the way)
      const runs = Math.abs(at - o.at) > 1e-9 || (fast > 420 && (t < 0 ? o.at < lo + 12 : o.at > hi - 12))
      o.slip += ((runs ? 1 : 0) - o.slip) * Math.min(1, dt * 22)
      const calm = Math.abs(turn) < 14 * RAD && fast < 12 && Math.abs(o.at - h) > 14
      o.idle = calm ? o.idle + dt : 0
      const want = fast > 520 ? null : o.at > hi ? h - 44 : o.at < lo ? hi - 12 : o.idle > 0.7 ? h : null
      // one at a time, and nobody takes hold of a wheel that runs faster
      if (want !== null && other.u >= 1 && !(away[1 - side] > 0)) this.move(side, want, turn, o.idle > 0.7 ? 0.45 : 0)
    }
  }
  // sends a hand somewhere else on the rim. time: how long it takes, or 0 for as fast as it can
  move(side, want, turn, time = 0) {
    const o = this.one[side]
    if (!time) time = clamp((Math.abs(want - o.at) * RAD * this.ring) / 1.1, 0.24, 0.42)
    const to = this.clear(side, want, turn / RAD + this.speed * time * 0.8)
    Object.assign(o, { time, u: 0, from: o.at, idle: 0, to, over: 0 })
    // is there a spoke on its way? Then it has to open
    for (let i = 1; i < 8; i++)
      o.over = Math.max(o.over, this.spoke(side, o.at + ((to - o.at) * i) / 8, turn / RAD + (this.speed * time * i) / 8))
  }
  // Where a hand is now: how far round, how loose (0 to 1), and how far off the rim, in metres.
  where(side) {
    const o = this.one[side]
    // a rim that runs through a hand runs through an open one: there are spokes on it
    if (o.u >= 1) return { a: o.at, loose: 0.95 * o.slip, lift: 0.012 * o.slip, passing: 0 }
    const { u } = o,
      a = o.from + (o.to - o.from) * ease((u - 0.12) / 0.76),
      free = ease(u / 0.16) * (1 - ease((u - 0.84) / 0.16)),
      passing = free * o.over
    return {
      a,
      loose: Math.max(0.3 * free, 0.95 * o.slip),
      lift: Math.max((0.004 + 0.012 * o.over) * ease((u - 0.07) / 0.16) * (1 - ease((u - 0.78) / 0.16)), 0.012 * o.slip),
      passing,
    }
  }
}
