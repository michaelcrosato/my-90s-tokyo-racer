// What o'clock it is, and what that does to the light. The sun stands where it stood over Tokyo on that day, and the sky is worked out from
// it: air, haze and ozone scatter sunlight, and what comes out is real luminance, in cd/m2, as everything else here is. So the camera's
// exposure behaves out of doors as it does under a lamp, and a dusk has the colours it has because the light had a long way to come.
//
// The way it is worked out, the numbers of the air and the place of the sun come from my-gecam (engine/src/light, Apache License 2.0,
// gecam/LICENSE.txt), where a graphics card does it for every dot. Here it is done now and then, for a small map of half the sky, because
// the other half is the same in a mirror.
const TAU = Math.PI * 2,
  RAD = Math.PI / 180,
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  sm = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  }
export const DAY = 86400,
  START = 2 * 3600 + 47 * 60 + 11 // the tape's first minute on the road, in seconds since midnight
const LAT = 35.68 * RAD,
  LON = 139.77,
  // days from noon of the first of January 2000 back to midnight, Greenwich, before the 18th of October 1993; Tokyo is nine hours ahead
  THEN = Date.UTC(1993, 9, 18) / 86400000 - 10957.5 - 9 / 24

// where the sun is, so many seconds after midnight in Tokyo: how high, and which way (clockwise from north), in degrees
export const sunAt = (secs) => {
  const n = THEN + secs / DAY,
    g = (357.528 + 0.9856003 * n) * RAD,
    along = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD,
    e = 23.439 * RAD,
    ra = Math.atan2(Math.sin(along) * Math.cos(e), Math.cos(along)),
    dec = Math.asin(Math.sin(e) * Math.sin(along)),
    h = ((18.697374558 + 24.06570982441908 * n) * 15 + LON) * RAD - ra,
    high = Math.asin(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(h)),
    way = Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(LAT) - Math.sin(LAT) * Math.cos(h))
  return [high / RAD, ((way / RAD + 540) % 360) - 180]
}
// and as a direction in the world: x to the east, y up, z to the south
export const towards = ([high, way]) => {
  const e = high * RAD,
    a = way * RAD
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]
}

// ---------------------------------------------------------------- the air
const R0 = 6360,
  R1 = 6460,
  HAZE = 2.6, // Tokyo in October: not clean, not thick
  SUN = [128000, 123520, 119040] // what arrives above all of it, in lux
// what a kilometre of air takes away at a height, and what of that it sends on: clear air, and haze
const air = (h, out) => {
  const r = Math.exp(-h / 8),
    m = Math.exp(-h / 1.2) * HAZE,
    o = Math.max(0, 1 - Math.abs(h - 25) / 15)
  out[0] = 6.82e-3 * r
  out[1] = 13.8e-3 * r
  out[2] = 31.72e-3 * r
  out[3] = 3.996e-3 * m
  const a = out[3] + 0.44e-3 * m
  out[4] = out[0] + a + 2.807e-3 * o
  out[5] = out[1] + a + 1.716e-3 * o
  out[6] = out[2] + a
}
// how far it is from a point at height r from the middle of the earth to a sphere, going up by mu; less than nothing if never
const meets = (r, mu, R) => {
  const b = r * mu,
    k = b * b - (r * r - R * R)
  if (k < 0) return -1
  const s = Math.sqrt(k)
  return -b - s >= 0 ? -b - s : -b + s
}
// Two tables that only have to be made once: how much sunlight gets down to a height, and how much light goes about there that has been
// scattered more than once. Both by how high one is, and how high the sun.
class Table {
  constructor(w, h, f) {
    Object.assign(this, { w, h, v: new Float32Array(w * h * 3) })
    const c = [0, 0, 0]
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        f((x / (w - 1)) * 2 - 1, (y / (h - 1)) * (R1 - R0), c)
        this.v.set(c, (y * w + x) * 3)
      }
  }
  at(mu, high, out) {
    const { w, h, v } = this,
      x = clamp((mu + 1) / 2, 0, 1) * (w - 1),
      y = clamp(high / (R1 - R0), 0, 1) * (h - 1),
      i = Math.min(w - 2, Math.floor(x)),
      j = Math.min(h - 2, Math.floor(y)),
      a = x - i,
      b = y - j,
      k = (j * w + i) * 3,
      l = k + w * 3
    for (let c = 0; c < 3; c++) out[c] = (v[k + c] * (1 - a) + v[k + 3 + c] * a) * (1 - b) + (v[l + c] * (1 - a) + v[l + 3 + c] * a) * b
  }
}
let through, again
const tables = () => {
  if (through) return
  const q = new Float64Array(7),
    lit = [0, 0, 0]
  through = new Table(160, 40, (mu, h, out) => {
    const r = R0 + 0.01 + h * 0.9998
    if (meets(r, mu, R0) > 0) return out.fill(0)
    const t = meets(r, mu, R1),
      o = [0, 0, 0]
    for (let i = 0; i < 32; i++) {
      const d = (t * (i + 0.5)) / 32
      air(Math.sqrt(r * r + d * d + 2 * r * d * mu) - R0, q)
      for (let c = 0; c < 3; c++) o[c] += (q[4 + c] * t) / 32
    }
    for (let c = 0; c < 3; c++) out[c] = Math.exp(-o[c])
  })
  again = new Table(24, 12, (mu, h, out) => {
    const r = R0 + 0.01 + h * 0.9998,
      s = Math.sqrt(Math.max(0, 1 - mu * mu)),
      L = [0, 0, 0],
      F = [0, 0, 0],
      N = 32
    for (let k = 0; k < N; k++) {
      const y = 1 - (2 * k + 1) / N,
        a = 2.39996323 * k,
        x = Math.sqrt(1 - y * y) * Math.cos(a),
        g = meets(r, y, R0),
        t = g > 0 ? g : meets(r, y, R1),
        T = [1, 1, 1]
      for (let i = 0; i < 12; i++) {
        const d = (t * (i + 0.5)) / 12,
          py = r + y * d,
          px = x * d,
          l = Math.sqrt(r * r + d * d + 2 * r * d * y)
        air(l - R0, q)
        through.at((py * mu + px * s) / l, l - R0, lit)
        for (let c = 0; c < 3; c++) {
          const e = Math.exp((-q[4 + c] * t) / 12),
            sc = q[c] + q[3],
            w = ((T[c] - T[c] * e) / Math.max(q[4 + c], 1e-9)) * sc
          L[c] += (w * lit[c]) / (2 * TAU)
          F[c] += w
          T[c] *= e
        }
      }
      if (g > 0) {
        const py = r + y * g,
          px = x * g,
          m = (py * mu + px * s) / Math.hypot(py, px)
        through.at(m, 0, lit)
        for (let c = 0; c < 3; c++) L[c] += (T[c] * lit[c] * Math.max(m, 0) * 0.15) / Math.PI
      }
    }
    for (let c = 0; c < 3; c++) out[c] = L[c] / N / (1 - F[c] / N)
  })
}

// ---------------------------------------------------------------- the map
// Half of the sky: from the sun round to the side away from it, and from the horizon up. There are more columns close to the sun, and more
// rows close to the horizon, because that is where it changes quickly.
export const WIDE = 32,
  HIGH = 40
const row = (j) => (clamp(j, 0, HIGH - 1) / (HIGH - 1)) ** 2 * (Math.PI / 2),
  column = (i) => (clamp(i, 0, WIDE - 1) / (WIDE - 1)) ** 2 * Math.PI
export class Sky {
  constructor() {
    this.map = new Float32Array(WIDE * HIGH * 4)
    this.sun = [0, -1, 0] // which way it is
    this.high = -90 // and how high, in degrees
    // what arrives, in lux: straight from the sun on something that faces it; from the sky on something that lies flat, that stands and
    // looks towards the sun or away from it; and from the ground, on something that looks down
    this.beam = [0, 0, 0]
    this.up = [0, 0, 0]
    this.facing = [0, 0, 0]
    this.away = [0, 0, 0]
    this.down = [0, 0, 0]
    this.made = -99 // how high the sun stood when all this was worked out
    this.cover = 0 // how much of the sky is cloud, from 0 to 1
    this.grey = [0, 0, 0] // what a closed sky looks like, and how much it is that
    this.thick = 0
    this.version = 0
  }
  // By this o'clock. Says whether anything is different now.
  turn(secs, cover = 0) {
    const at = sunAt(secs)
    this.sun = towards(at)
    this.high = at[0]
    const near = at[0] > 12 ? 0.3 : 0.05 // when it is low, the light changes quickly
    if (Math.abs(at[0] - this.made) < near && Math.abs(cover - this.cover) < 0.01) return false
    this.cover = cover
    if (at[0] < -14 && this.made < -14 && this.made > -99) {
      this.made = at[0]
      return false // there is nothing of it in the night
    }
    this.made = at[0]
    this.version++
    this.work()
    return true
  }
  work() {
    const { map, beam, up, facing, away, down, sun, cover } = this,
      s = Math.sqrt(Math.max(0, 1 - sun[1] ** 2)),
      lit = [0, 0, 0],
      more = [0, 0, 0],
      q = new Float64Array(7)
    for (const v of [beam, up, facing, away, down]) v.fill(0)
    map.fill(0)
    if (this.high < -14) return
    tables()
    const r = R0 + 0.05
    through.at(sun[1], 0.05, lit)
    // the sun is a disc: some of it is still there when its middle has gone down
    const disc = sm(-0.35, 0.4, this.high)
    for (let c = 0; c < 3; c++) beam[c] = SUN[c] * lit[c] * disc
    for (let j = 0; j < HIGH; j++) {
      const el = row(j),
        y = Math.sin(Math.max(el, 0.0008)),
        flat = Math.cos(el),
        t = meets(r, y, R1),
        band = Math.sin(row(j + 0.5)) - Math.sin(row(j - 0.5)) // how much of the sphere this row stands for
      for (let i = 0; i < WIDE; i++) {
        const x = flat * Math.cos(column(i)), // towards the sun
          c0 = x * s + y * sun[1],
          pr = 0.0596831 * (1 + c0 * c0),
          pm = (0.1193662 * 0.36 * (1 + c0 * c0)) / (2.64 * Math.max(1.64 - 1.6 * c0, 1e-4) ** 1.5),
          T = [1, 1, 1],
          L = [0, 0, 0]
        let last = 0
        for (let k = 0; k < 22; k++) {
          const e = ((k + 1) / 22) ** 2 * t,
            dt = e - last,
            d = last + dt / 2
          last = e
          const py = r + y * d,
            l = Math.sqrt(r * r + d * d + 2 * r * d * y),
            mu = (py * sun[1] + x * d * s) / l
          air(l - R0, q)
          through.at(mu, l - R0, lit)
          again.at(mu, l - R0, more)
          for (let c = 0; c < 3; c++) {
            const g = Math.exp(-q[4 + c] * dt)
            L[c] += ((T[c] - T[c] * g) / Math.max(q[4 + c], 1e-9)) * (lit[c] * (q[c] * pr + q[3] * pm) + more[c] * (q[c] + q[3]))
            T[c] *= g
          }
        }
        const o = (j * WIDE + i) * 4,
          w = band * 2 * (column(i + 0.5) - column(i - 0.5)) // each column stands for both sides
        for (let c = 0; c < 3; c++) {
          const v = Math.min(60000, L[c] * SUN[c])
          map[o + c] = v
          up[c] += v * y * w
          facing[c] += v * Math.max(0, x) * w
          away[c] += v * Math.max(0, -x) * w
        }
      }
    }
    // Cloud takes the sun away and makes the sky one grey lamp, which gives a third of what sun and sky gave together.
    const high = Math.max(0, sun[1]),
      thick = sm(0.35, 1, cover),
      mean = (up[0] + up[1] + up[2] + (beam[0] + beam[1] + beam[2]) * high) / 3
    for (let c = 0; c < 3; c++) {
      const all = up[c] + beam[c] * high,
        grey = 0.34 * (0.25 * all + 0.75 * mean)
      beam[c] *= (1 - thick) ** 2
      up[c] += (grey - up[c]) * thick
      facing[c] += (grey * 0.42 - facing[c]) * thick
      away[c] += (grey * 0.4 - away[c]) * thick
      down[c] = (up[c] + beam[c] * high) * 0.14 // what the ground sends up again
      // half of what somebody standing there sees is ground
      facing[c] += down[c] * 0.5
      away[c] += down[c] * 0.5
    }
    this.grey = [0, 1, 2].map((c) => (up[c] / Math.PI) * 1.29) // a closed sky is three times as bright overhead as at its rim
    this.thick = thick
  }
  // how bright it is out there, in cd/m2: half of what one sees is ordinary things, lying or standing, and the rest is sky. That is what eyes
  // get used to.
  get bright() {
    const { up, facing, away, beam, sun } = this,
      flat = up[1] + beam[1] * Math.max(0, sun[1]),
      stands = (facing[1] + away[1] + beam[1] * Math.hypot(sun[0], sun[2])) / 2
    return ((flat + stands) * 0.11 + (facing[1] + away[1]) * 0.3) / Math.PI
  }
}

// how much of the street lamps is on: they have cells that look at the sky, and not all of them make up their minds at once
export const lamps = (high, cover = 0) => 1 - sm(-1.4, 3.4 + 5 * cover, high)
// is it light: 0 at night, 1 by day, and in between it goes by how much one sees rather than by the sun
export const light = (high) => sm(-7.5, 1.5, high)
