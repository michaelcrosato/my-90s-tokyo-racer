// The weather, and what it does to the road and to the glass in front of you.
//
// A shower comes over, the road gets wet and begins to shine, and it stays wet long after the last drop. Under a roof there is none of
// it, only what the tyres carry in. `mode` is where the weather glass on the dashboard stands: dry, rain, or change. With change a
// night has a weather of its own, worked out from one number, so everybody with the same number drives through the same showers.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  soft = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  },
  h = (a, b) => {
    const x = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453
    return x - Math.floor(x)
  }
export const SKIES = ['dry', 'change', 'rain']
const SPELL = 330 // seconds: in each of them one shower begins, or none

export class Weather {
  constructor(net) {
    this.net = net
    this.mode = 'dry'
    this.seed = 1
    this.rain = 0 // how hard it comes down, from 0 to 1
    this.wet = 0 // how wet the road is where there is no roof
    this.pool = 0 // how much of that is standing water
    this.over = 1 // how much sky there is above the car
    this.door = 0 // how far the shutter of the garage is up: then one can hear it
    this.t = 0 // the time of the rain itself: it stands still while the tape is held
    this.quick = 0 // somebody has just turned the glass, and doesn't want to wait
    this.hold = null // what o'clock it is for the weather, if not what the sim says
    this.late = 0 // how far the clock has run ahead of the weather, while hours went by at the parking area
    this.lid = 0 // how much of the sky is closed: it is grey before the first drop falls, and for a while after the last
    this.glass = new Glass()
  }
  // how hard it should be raining by now
  fall(clock) {
    if (this.mode === 'dry') return 0
    const breath = 0.5 + 0.5 * Math.sin(clock * 0.031 + this.seed) * Math.sin(clock * 0.0127 + 2 * this.seed)
    if (this.mode === 'rain') return 0.55 + 0.4 * breath
    let r = 0
    for (let k = Math.floor(clock / SPELL) - 1; k <= Math.floor(clock / SPELL); k++) {
      if (h(this.seed, k) > 0.58) continue
      const from = k * SPELL + SPELL * h(this.seed + 3, k),
        long = 110 + 190 * h(this.seed + 5, k),
        hard = 0.3 + 0.7 * h(this.seed + 7, k) ** 1.4,
        t = clock - from
      r = Math.max(r, hard * soft(0, 24, t) * (1 - soft(long - 40, long, t)) * (0.8 + 0.2 * breath))
    }
    return r
  }
  // is the sky closed by now, or will it be in a moment?
  closed(clock) {
    let r = 0
    for (const t of [-70, 0, 60, 130]) r = Math.max(r, this.fall(clock + t))
    return soft(0, 0.12, r)
  }
  // and how many clouds there are when it isn't: every day has its own
  get puffs() {
    return 0.15 + 0.75 * h(this.seed + 11, 3)
  }
  // The number of a night that is dry when it begins, and a minute or so later the first drops fall. For somebody's first one.
  soon(clock, from = Math.floor(Math.random() * 1e5)) {
    const { mode, seed } = this
    this.mode = 'change'
    for (let i = 0; i < 4000; i++) {
      this.seed = from + i
      const dry = [-60, -30, 0, 20, 40].every((t) => this.fall(clock + t) < 0.02)
      if (dry && this.fall(clock + 115) > 0.55) break
    }
    const found = this.seed
    Object.assign(this, { mode, seed })
    return found
  }
  // the weather as it has been for a while: at the start of a night, or after a cut
  settle(clock) {
    clock -= this.late
    this.rain = this.wet = this.pool = 0
    for (let t = clock - 600; t < clock; t += 4) this.soak(4, this.fall(t))
    this.rain = this.fall(clock)
    this.lid = this.closed(clock)
    this.quick = 0
    this.glass.fill(this.rain * this.over)
  }
  soak(dt, rain) {
    const full = rain > 0.02 ? Math.min(1, 0.42 + rain * 0.95) : 0
    // it gets wet in a quarter of a minute, and takes minutes to dry
    this.wet += (full - this.wet) * (1 - Math.exp(-dt / (full > this.wet ? 13 / (0.35 + rain) : 170)))
    if (!full) this.wet = Math.max(0, this.wet - 0.0008 * dt)
    const deep = soft(0.3, 0.95, rain) * this.wet
    this.pool += (deep - this.pool) * (1 - Math.exp(-dt / (deep > this.pool ? 32 : 75)))
    if (!deep && this.pool < 0.002) this.pool = 0
  }
  // somebody has turned the glass
  turn(mode) {
    if (!SKIES.includes(mode) || mode === this.mode) return
    this.mode = mode
    this.quick = 3.5
  }
  // Every step, `still` while the tape is held: then only the hand on the glass changes anything.
  step(dt, clock, car, still = false) {
    clock = (this.hold ?? clock) - this.late
    const want = this.fall(clock)
    if (!still || this.quick > 0) this.lid += (this.closed(clock) - this.lid) * (1 - Math.exp(-dt / (this.quick > 0 ? 0.8 : 26)))
    if (this.quick > 0) {
      this.quick -= dt
      this.rain += (want - this.rain) * (1 - Math.exp(-dt / 0.7))
      const full = want > 0.02 ? Math.min(1, 0.42 + want * 0.95) : 0
      this.wet += (full - this.wet) * (1 - Math.exp(-dt / 0.9))
      this.pool += (soft(0.3, 0.95, want) * full - this.pool) * (1 - Math.exp(-dt / 1.2))
      if (this.quick <= 0) this.rain = want
    } else if (!still) {
      this.rain += clamp(want - this.rain, -0.2 * dt, 0.2 * dt)
      this.soak(dt, this.rain)
    }
    if (still) return []
    this.t += dt
    this.over += (this.open(car.s) - this.over) * (1 - Math.exp(-dt * 14))
    this.glass.step(dt, this.rain * this.over, Math.abs(car.v))
    return this.glass.said.splice(0) // something to hear
  }
  // is there sky above this place: 1, or a roof: 0
  open(S) {
    return soft(-1.5, 1.5, this.net.roof(S))
  }
  // how much of the water outside there is on the road here. The tyres carry some of it in.
  damp(S) {
    const d = this.net.roof(S)
    return d >= 0 ? 1 : Math.exp(d / 17)
  }
  // what the tyres feel of it: from 0, dry, to 1, wet through, and more when they begin to swim on standing water
  slick(S, v) {
    const k = this.damp(S)
    return k * (this.wet + 0.6 * this.pool * soft(27, 52, Math.abs(v)))
  }
  // how careful everybody is, for the same reason: a share of how they drive when it is dry
  care(S) {
    return 1 - 0.13 * this.wet * this.damp(S)
  }
}

// ---------------------------------------------------------------- the windscreen
// It is taken for flat. u goes to the right and v up along it, in metres from the middle of its lower edge.
export const PANE = { o: [0, 0.86, -1.03], v: [0, 0.5266, 0.8502], n: [0, 0.8502, -0.5266] }
// Two wipers, both lying to the left when they rest, as on every car that is driven from the right. p: what they turn round, from: where
// they lie, sweep: how far they go (in radians), r: from where to where the rubber reaches.
export const BLADES = [
  { p: [0.02, -0.005], from: 3.08, sweep: 1.93, r: [0.13, 0.7] },
  { p: [0.6, 0.012], from: 3.07, sweep: 1.43, r: [0.13, 0.715] },
]
export const SPEEDS = ['off', 'auto', 'slow', 'fast'],
  BINS = 64 // the way of the wipers, cut into pieces: each knows how much had come down when it was last wiped
export class Glass {
  constructor() {
    this.mode = 'auto'
    this.turn = 0 // where they are in going up and coming down again, from 0 to 1; 0 is at rest
    this.up = this.was = 0 // how far up they are, now and a step ago
    this.water = 0 // all that has come down on the glass so far
    this.free = 0 // how much of that is not there any more where no wiper gets
    this.last = new Float32Array(BINS)
    this.rate = 0
    this.flow = 0 // which way the drops run: -1 down, 1 up, because of the wind
    this.said = [] // 'wipe' when they set off or turn round ('wipe dry' if there is nothing to wipe), 'rest' when they lie down
  }
  // how much there is on it now, on average, where they wipe
  get load() {
    let a = 0
    for (const l of this.last) a += this.water - l
    return a / BINS
  }
  get stroke() {
    return this.load > 0.012 ? 'wipe' : 'wipe dry'
  }
  // as if it had been like this for a while
  fill(rain) {
    this.free = this.water - 3 * Math.min(1, rain * 2)
    this.last.fill(this.water - 0.1 * Math.min(1, rain * 3))
    this.turn = this.up = this.was = 0
  }
  step(dt, rain, v) {
    const { last } = this
    this.water += rain * (0.32 + 0.011 * v) * dt
    this.flow += ((v > 16 ? 1 : -1) * Math.min(1, 0.3 + Math.abs(v - 16) / 14) - this.flow) * Math.min(1, dt * 0.7)
    // the wind dries it, once nothing comes after
    const dry = 1 - Math.exp((-dt * (rain > 0.02 ? 0 : 1 + v * 0.09)) / 26)
    this.free += (this.water - this.free) * dry
    this.free = Math.max(this.free, this.water - 6)
    if (dry) for (let i = 0; i < BINS; i++) last[i] += (this.water - last[i]) * dry

    // ---- the wipers. By themselves they look at how much there is to do, which some cars of the time could.
    const { mode } = this,
      busy = this.turn > 0
    if (!busy) {
      const go = mode === 'slow' || mode === 'fast' || (mode === 'auto' && this.load > 0.16)
      if (go) this.said.push(this.stroke)
      this.pace = mode === 'fast' || (mode === 'auto' && rain > 0.72) ? 1.12 : 0.7
      if (!go) {
        this.was = this.up
        return
      }
    }
    const before = this.turn
    this.turn += dt * this.pace
    if (before < 0.5 && this.turn >= 0.5) this.said.push(this.stroke)
    if (this.turn >= 1) {
      // down again: at once from the start if there is enough to do, or a rest
      const go = mode === 'slow' || mode === 'fast' || (mode === 'auto' && this.load > 0.12)
      this.turn = go ? this.turn - 1 || 1e-4 : 0
      this.pace = mode === 'fast' || (mode === 'auto' && rain > 0.72) ? 1.12 : 0.7
      this.said.push(go ? this.stroke : 'rest')
    }
    this.was = this.up
    this.up = 0.5 - 0.5 * Math.cos(this.turn * Math.PI * 2)
    const a = Math.floor(Math.min(this.up, this.was) * (BINS - 1)),
      b = Math.ceil(Math.max(this.up, this.was) * (BINS - 1))
    for (let i = a; i <= b; i++) last[i] = this.water
  }
}
