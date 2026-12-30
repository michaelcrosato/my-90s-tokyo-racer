import { ENGINES } from './gecam/engines.js'
import { Plain } from './plain.js'
import { track } from './radio.js'
import { amp, dull, Studio } from './studio.js'

// What there is to hear, and when. Engines, tyres, wind and what walls make of them are computed in a studio on a thread of its own,
// and recorded there the way a camcorder would (studio.js). It also plays the recordings of what nobody can compute (sounds/). The small
// things are made here, out of noise and a few oscillators: switches, paper, the motor that carries a tape, a ship, people who talk, the
// radio. They go into the same microphone, as loud as they would be.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  // The others: what is under the bonnet (gecam/engines.js), how many turns a minute that makes for every metre a second in each gear, and
  // where they change up.
  DRIVES = {
    saloon: ['family4', [430, 240, 160, 118, 96], 3300],
    coupe: ['turbo4', [410, 240, 160, 120, 96], 4300],
    lorry: ['diesel6', [420, 230, 130, 84, 62], 1900],
    // on the circuit nobody spares anything
    track: [
      ['sport4', [430, 285, 215, 170, 140], 7900],
      ['rotary', [430, 285, 215, 170, 140], 7900],
      ['turbo4', [390, 250, 185, 145, 120], 6700],
    ],
  },
  MANY = 5, // so many of the others are heard at the same time
  BY = 0.33 // you sit so far to the right of the middle of your car

// People talking, too far off to follow: a throat for each of them that opens so many times a second, and three resonances that wander
// from one vowel to the next. `busy` is how seldom they stop for breath. It is looped, so nobody ever gets to the point.
// It takes a fifth of a second to make, which is a long time on the road, so it is made a little at a time.
const talk = async (C, secs, throats, busy) => {
  const sr = 24000,
    N = Math.round(secs * sr),
    b = C.createBuffer(1, N, sr),
    d = b.getChannelData(0),
    rnd = Math.random,
    // a, i, u, e, o
    vowels = [
      [750, 1250, 2600],
      [310, 2250, 3000],
      [350, 1300, 2350],
      [490, 1850, 2550],
      [470, 880, 2500],
    ],
    share = [1, 0.55, 0.3],
    wide = [90, 120, 190]
  for (const hz of throats) {
    const y = [0, 0, 0, 0, 0, 0],
      F = [...vowels[0]]
    let to = F,
      phase = 0,
      left = 0, // of this syllable, in samples
      long = 1,
      more = 0, // syllables in this phrase
      of = 1,
      rest = rnd() * sr,
      loud = 0
    for (let i = 0; i < N; i++) {
      if (i % 5000 === 4999) await new Promise((go) => setTimeout(go))
      if (rest > 0) rest--
      else if (left <= 0) {
        if (more <= 0) {
          more = of = 3 + Math.floor(rnd() * 9)
          loud = 0.45 + 0.55 * rnd()
        }
        more--
        long = left = (0.07 + 0.08 * rnd() + (more ? 0 : 0.13)) * sr
        to = vowels[Math.floor(rnd() * 5)]
        if (!more) rest = (0.15 + 2.4 * (1 - busy) * rnd()) * sr + long
      }
      let x = 0
      if (left > 0) {
        left--
        const t = 1 - left / long,
          env = Math.min(1, t * 9, (1 - t) * 5) * loud
        // the voice falls towards the end of what it has to say
        phase += (hz * (1.16 - 0.3 * (1 - more / of) + 0.05 * Math.sin(i * 0.0021))) / sr
        if (phase > 1) {
          phase--
          x = env
        }
        x += (rnd() - 0.5) * env * (t < 0.12 ? 0.35 : 0.02)
      }
      if (i % 24 === 0) for (let k = 0; k < 3; k++) F[k] += (to[k] - F[k]) * 0.05
      for (let k = 0; k < 3; k++) {
        const r = Math.exp((-Math.PI * wide[k]) / sr),
          v = x * share[k] + 2 * r * Math.cos((2 * Math.PI * F[k]) / sr) * y[k * 2] - r * r * y[k * 2 + 1]
        y[k * 2 + 1] = y[k * 2]
        y[k * 2] = v
        d[i] += v
      }
    }
  }
  let p = 0.001
  for (const v of d) p = Math.max(p, Math.abs(v))
  for (let i = 0; i < N; i++) d[i] /= p
  return b
}

export class Sound {
  constructor(ctx) {
    const C = (this.c = ctx || new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 })),
      g = (this.g = (v, to) => {
        const n = C.createGain()
        n.gain.value = v
        if (to) n.connect(to)
        return n
      }),
      f = (this.f = (type, hz, q, to) => {
        const n = C.createBiquadFilter()
        n.type = type
        n.frequency.value = hz
        n.Q.value = q
        if (to) n.connect(to)
        return n
      })
    const len = C.sampleRate * 3,
      nb = (this.nb = C.createBuffer(1, len, C.sampleRate)),
      d = nb.getChannelData(0),
      loop = (to) => this.loop(nb, to)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    this.out = g(0, C.destination)
    // what the microphone heard, on its way from the tape. Wound on, the tape says something else.
    this.heard = g(1, this.out)
    // What is made here, on its way to the microphone: in the car, out there, and the radio, which has a volume of its own. What you do
    // yourself is in the car as well, only a little louder on the road, or nobody would hear it.
    this.near = g(1)
    this.far = g(1)
    this.set = g(1)
    this.hand = g(1, this.near)
    // off the track: a kerb hums under the wheels, and grass brushes past
    this.kerb = g(0, this.near)
    this.ribs = C.createOscillator()
    this.ribs.type = 'sawtooth'
    this.ribs.connect(f('lowpass', 520, 0.8, this.kerb))
    this.ribs.start()
    this.grass = g(0, this.near)
    loop(f('bandpass', 640, 0.5, this.grass))
    // the water the tyres throw into the wheel arches
    this.spray = g(0, this.near)
    this.sprayF = f('bandpass', 3400, 0.45, this.spray)
    loop(this.sprayF)
    // the garage: tubes that hum, and air that somebody has forgotten to switch off
    this.hum = g(0, this.near)
    {
      const lo = f('lowpass', 900, 0.4, this.hum)
      for (const [hz, a] of [
        [100, 0.5],
        [200, 0.32],
        [300, 0.2],
        [500, 0.1],
        [700, 0.05],
      ]) {
        const o = C.createOscillator()
        o.frequency.value = hz * (1 + (Math.random() - 0.5) * 0.002)
        o.connect(g(a, lo))
        o.start()
      }
      loop(g(0.5, f('lowpass', 210, 0.5, this.hum)))
    }
    // a tape wound on with its heads against the drum: what was said and played on it, fourteen times too fast
    this.search = g(0, this.out)
    {
      const am = g(0.5, f('bandpass', 2900, 1.1, this.search)),
        am2 = g(0.5, f('bandpass', 1500, 2.2, this.search))
      for (const [to, hz, much] of [
        [am, 23, 0.5],
        [am, 7.3, 0.3],
        [am2, 31, 0.5],
        [am2, 11.7, 0.35],
      ]) {
        const o = C.createOscillator()
        o.type = hz > 20 ? 'square' : 'sawtooth'
        o.frequency.value = hz
        o.connect(g(much, to.gain))
        o.start()
      }
      loop(am)
      loop(am2)
      const m = C.createOscillator(),
        n = C.createOscillator()
      m.type = 'triangle'
      m.frequency.value = 1180
      n.frequency.value = 19
      n.connect(g(420, m.frequency))
      m.connect(g(0.16, this.search))
      m.start()
      n.start()
    }
    this.beep = 0
    this.next = 0
    this.at = 0 // when this was last looked at
    this.window = 0 // how far it is down
    this.close = [0, 0] // how much of your own noise comes back from the left and the right
    this.turns = 0 // what the engine turns at, also after it has been switched off
    this.storm = 30 // seconds to the next thunder
    this.gulls = 6
    this.washing = 0
    this.warm = 0
    this.wakes = 0
    this.others = new WeakMap()
    this.opened = this.open()
  }
  // The studio, or, where a page may not have a thread for its sound, the plain chain of nodes. That one also takes over if the studio
  // breaks down, or if the machine can't keep up with it.
  async open() {
    const S = new Studio(this.c)
    let node = null
    const fell = () => {
      if (this.plain) return
      for (const n of [this.near, this.far, this.set]) n.disconnect()
      node?.disconnect()
      this.studio = null
      this.plain = new Plain(this)
    }
    try {
      node = await S.open(fell)
      this.near.connect(node, 0, 0)
      this.set.connect(node, 0, 0)
      this.far.connect(node, 0, 1)
      node.connect(this.heard)
      this.studio = S
      // one after the other, and first what will be needed first
      S.all([
        'click',
        'starter',
        'shutter',
        'lever',
        'crash',
        'metal',
        'glass',
        'scrape',
        'squeal',
        'horn',
        'truck horn',
        'wipers',
        'drops',
      ])
    } catch {
      fell()
    }
  }
  loop(buffer, to, rate = 1) {
    const s = this.c.createBufferSource()
    s.buffer = buffer
    s.loop = true
    s.playbackRate.value = rate
    s.connect(to)
    s.start(0, Math.random() * Math.min(3, buffer.duration))
    return s
  }
  // a motor that turns the engine over: six compressions, each a little harder to get past than you would like
  starter() {
    const { c: C, g, f } = this,
      t = C.currentTime,
      e = g(0, this.near),
      q = f('bandpass', 620, 0.9, e),
      am = g(0.5, q),
      o = C.createOscillator(),
      w = C.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(150, t)
    o.frequency.linearRampToValueAtTime(192, t + 0.18)
    w.type = 'triangle'
    w.frequency.setValueAtTime(7, t)
    w.frequency.linearRampToValueAtTime(9.5, t + 0.75)
    w.connect(g(0.5, am.gain))
    w.connect(g(34, o.frequency))
    o.connect(am)
    e.gain.setValueAtTime(0, t)
    e.gain.linearRampToValueAtTime(0.34, t + 0.03)
    e.gain.setValueAtTime(0.34, t + 0.78)
    e.gain.linearRampToValueAtTime(0, t + 0.86)
    for (const x of [o, w]) {
      x.start(t)
      x.stop(t + 0.9)
    }
    for (let i = 0; i < 7; i++) this.hit({ at: 0.05 + i * 0.112, hz: 190, vol: 0.5, len: 0.08, into: this.near })
  }
  // slats that go up one by one, and a motor that has done this ten thousand times
  shutter(len = 2.25) {
    const { c: C, g, f, far: into } = this,
      t = C.currentTime,
      e = g(0, into),
      o = C.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(60, t)
    o.frequency.linearRampToValueAtTime(97, t + 0.3)
    o.connect(f('lowpass', 420, 0.8, e))
    e.gain.setValueAtTime(0, t)
    e.gain.linearRampToValueAtTime(0.11, t + 0.08)
    e.gain.setValueAtTime(0.11, t + len)
    e.gain.linearRampToValueAtTime(0, t + len + 0.12)
    o.start(t)
    o.stop(t + len + 0.2)
    this.hit({ hz: 300, vol: 0.9, len: 0.14, into })
    // (a real one rattles better than this)
    if (!this.shot('shutter', { x: 0.5, y: 1, z: 5, loss: 4, hz: 3800, gain: 2.2 }))
      for (let i = 0; i < 25; i++)
        this.hit({
          at: 0.1 + (i / 25) * len,
          hz: 1500 + 900 * Math.random(),
          type: 'bandpass',
          q: 1.6,
          vol: 0.2 + 0.16 * Math.random(),
          len: 0.05 + 0.04 * Math.random(),
          into,
        })
    this.hit({ at: len, hz: 240, vol: 0.9, len: 0.16, into })
  }
  // One recording from the library, if the studio is there and has it: says whether it could, or else it has to be made here. Where it
  // is, x to the right, y above and z ahead of the microphone, and what it loses on the way to it.
  shot(name, o) {
    return !!this.studio && this.studio.shot(name, { ...o, gain: (o.gain ?? 1) * this.share })
  }
  // A burst of noise through a filter, which most small things are. into: whether it is in your hand, in the car or out there
  hit(o) {
    const { c: C, g, f } = this,
      t = C.currentTime + (o.at || 0),
      s = C.createBufferSource()
    s.buffer = this.nb
    s.playbackRate.value = o.rate || 1
    const e = g(0, o.into || this.hand),
      q = f(o.type || 'lowpass', o.hz, o.q || 0.7, e)
    s.connect(q)
    if (o.to) q.frequency.exponentialRampToValueAtTime(o.to, t + o.len)
    e.gain.setValueAtTime(0.0001, t)
    e.gain.linearRampToValueAtTime(o.vol, t + (o.rise || 0.004))
    e.gain.exponentialRampToValueAtTime(0.0001, t + o.len)
    if (o.flut) {
      const l = C.createOscillator()
      l.type = 'square'
      l.frequency.setValueAtTime(o.flut, t)
      l.frequency.linearRampToValueAtTime(o.flut * 0.6, t + o.len)
      l.connect(g(o.hz * 0.45, q.frequency))
      l.start(t)
      l.stop(t + o.len)
    }
    s.start(t, Math.random() * 2, o.len + 0.05)
  }
  bell(hz, at, into = this.hand, loud = 1) {
    const { c: C, g } = this,
      t = C.currentTime + at
    for (const [m, a, l] of [
      [1, 0.06, 0.55],
      [2.76, 0.02, 0.22],
      [5.4, 0.008, 0.09],
    ]) {
      const o = C.createOscillator(),
        e = g(0, into)
      o.frequency.value = hz * m
      o.connect(e)
      e.gain.setValueAtTime(a * loud, t)
      e.gain.exponentialRampToValueAtTime(0.0001, t + l)
      o.start(t)
      o.stop(t + l)
    }
  }
  // One stroke of the wipers: a motor behind the dashboard, and rubber over glass, up to where it flips over. On dry glass it judders.
  // long: seconds, up: on its way up, loud: 1 in a quiet garage, and more on the road, or nobody would hear the one thing that belongs to
  // a night in the rain.
  wipe(long, up, dry, loud) {
    const { c: C, g, f, near: into } = this,
      t = C.currentTime,
      k = (up ? 0 : 1) + (Math.random() < 0.5 ? 2 : 0),
      flip = this.studio?.clip('wipers')?.flips[k]
    // (the recorded ones are a little quicker than ours, so they are played as slowly as we wipe)
    if (!flip || !this.shot('wipers', { take: k, rate: flip / long, y: 0.1, z: 0.8, gain: 0.62 * loud, small: true })) {
      const m = g(0, f('lowpass', 520, 0.7, into)),
        o = C.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(58, t)
      o.frequency.linearRampToValueAtTime(74, t + long * 0.4)
      o.frequency.linearRampToValueAtTime(56, t + long)
      o.connect(m)
      m.gain.setValueAtTime(0, t)
      m.gain.linearRampToValueAtTime(0.05 * loud, t + long * 0.25)
      m.gain.linearRampToValueAtTime(0, t + long)
      o.start(t)
      o.stop(t + long + 0.02)
      this.hit({ hz: 620, to: 1150, type: 'bandpass', q: 1.1, vol: 0.13 * loud, len: long * 0.95, rise: long * 0.35, into })
      // it comes to the end of its way, and the rubber flips over
      this.hit({ at: long * 0.97, hz: 210, vol: 0.26 * loud, len: 0.08, into })
      this.hit({ at: long * 0.97, hz: 900, type: 'bandpass', vol: 0.08 * loud, len: 0.04, into })
    }
    if (!dry) return
    const e = g(0, f('bandpass', 1250, 3, into)),
      q = C.createOscillator(),
      j = C.createOscillator()
    q.type = 'sawtooth'
    q.frequency.setValueAtTime(610, t)
    q.frequency.linearRampToValueAtTime(760, t + long)
    j.type = 'square'
    j.frequency.setValueAtTime(23, t)
    j.frequency.linearRampToValueAtTime(34, t + long)
    j.connect(g(0.02, e.gain))
    q.connect(e)
    e.gain.setValueAtTime(0, t)
    e.gain.linearRampToValueAtTime(0.022, t + long * 0.4)
    e.gain.linearRampToValueAtTime(0, t + long * 0.9)
    for (const x of [q, j]) {
      x.start(t)
      x.stop(t + long * 0.92)
    }
  }
  // The car radio: small speakers in the doors. The tune is made the first time it is wanted.
  async radio() {
    if (this.wave) return
    const { c: C, g, f } = this,
      door = f('peaking', 1700, 0.8, this.set)
    door.gain.value = 4
    this.doors = g(0, f('highpass', 210, 0.6, f('lowpass', 4300, 0.5, door)))
    this.wave = g(0, door)
    const am = g(0.5, f('bandpass', 2400, 0.4, this.wave)),
      s = C.createBufferSource()
    s.buffer = this.nb
    s.loop = true
    s.connect(am)
    s.start()
    const tune = C.createBufferSource()
    tune.buffer = await track()
    tune.loop = true
    tune.connect(this.doors)
    tune.start()
  }
  // The parking area and wherever else people stand about, made on the way there: who talks, and what comes out of a loudspeaker on a
  // car's roof.
  lot() {
    return (this.making ||= this.people())
  }
  async people() {
    const { c: C, g, f } = this,
      voices = await talk(C, 11, [104, 118, 131, 197, 224, 142], 0.45)
    this.order = await talk(C, 6, [172], 0.97)
    this.crowd = g(0, this.far)
    this.loop(voices, f('lowpass', 1900, 0.5, f('highpass', 220, 0.5, this.crowd)))
  }
  // please leave, everybody: that much one can tell without a word of it
  speaker(loud) {
    const { c: C, g, f } = this,
      t = C.currentTime + 0.25,
      e = g(0, this.far),
      horn = f('peaking', 1500, 1.2, f('highpass', 620, 0.8, f('lowpass', 2900, 0.8, e))),
      s = C.createBufferSource()
    horn.gain.value = 9
    s.buffer = this.order
    s.connect(horn)
    // and once more from the wall of the house, and from the ships
    for (const [late, much] of [
      [0.19, 0.4],
      [0.47, 0.22],
    ]) {
      const w = C.createDelay(1)
      w.delayTime.value = late
      horn.connect(w)
      w.connect(g(much, e))
    }
    e.gain.setValueAtTime(0, t)
    e.gain.linearRampToValueAtTime(0.5 * loud, t + 0.04)
    e.gain.setValueAtTime(0.5 * loud, t + 4.1)
    e.gain.linearRampToValueAtTime(0, t + 4.9)
    s.start(t, Math.random() * 1.4, 4.2)
    this.hit({ hz: 1700, type: 'bandpass', q: 3, vol: 0.25 * loud, len: 0.05, at: 0.1, into: this.far })
    this.hit({ hz: 1700, type: 'bandpass', q: 3, vol: 0.2 * loud, len: 0.05, at: 4.6, into: this.far })
  }
  // a ship, somewhere out there
  ship() {
    const { c: C, g, f } = this,
      t = C.currentTime,
      e = g(0, this.far),
      q = f('lowpass', 420, 0.7, e)
    for (const [hz, a] of [
      [97, 0.6],
      [129.5, 0.5],
      [194, 0.2],
    ]) {
      const o = C.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(hz * 0.985, t)
      o.frequency.linearRampToValueAtTime(hz, t + 0.5)
      o.frequency.linearRampToValueAtTime(hz * 0.97, t + 3.6)
      o.connect(g(a, q))
      o.start(t)
      o.stop(t + 3.8)
    }
    e.gain.setValueAtTime(0, t)
    e.gain.linearRampToValueAtTime(0.05, t + 0.5)
    e.gain.setValueAtTime(0.05, t + 2.6)
    e.gain.linearRampToValueAtTime(0, t + 3.7)
  }
  // two notes that don't quite agree, from another car
  horn(hz, len) {
    const { c: C, g, f } = this,
      t = C.currentTime + 0.12,
      e = g(0, this.far),
      q = f('bandpass', hz * 4, 0.6, e)
    for (const k of [1, 1.26]) {
      const o = C.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(hz * k * 1.02, t)
      o.frequency.linearRampToValueAtTime(hz * k * 0.97, t + len)
      o.connect(q)
      o.start(t)
      o.stop(t + len + 0.1)
    }
    e.gain.setValueAtTime(0, t)
    e.gain.linearRampToValueAtTime(0.075, t + 0.02)
    e.gain.setValueAtTime(0.075, t + len - 0.04)
    e.gain.linearRampToValueAtTime(0, t + len + 0.05)
  }
  // Paper: a lot of small cracks, closest together where it moves most. long: for how many seconds
  rustle(long, loud, n) {
    for (let i = 0; i < n; i++) {
      const t = (i + Math.random()) / n
      this.hit({
        at: long * t,
        hz: 1700 + 5200 * Math.random() ** 1.4,
        type: 'bandpass',
        q: 0.8 + Math.random(),
        vol: loud * (0.06 + 0.2 * Math.random() ** 2) * (0.35 + Math.sin(Math.PI * Math.min(1, t * 1.25))),
        len: 0.012 + 0.05 * Math.random() ** 2,
        rise: 0.002,
      })
    }
  }
  // the little motor that carries a tape in and out: how high it hums, from and to
  carry(at, from, to, len, vol) {
    const { c: C, g, f } = this,
      t = C.currentTime + at,
      e = g(0, this.hand)
    for (const [k, type, much] of [
      [1, 'sawtooth', 1],
      [6.02, 'square', 0.16], // its gears
    ]) {
      const o = C.createOscillator()
      o.type = type
      o.frequency.setValueAtTime(from * k, t)
      o.frequency.linearRampToValueAtTime(to * k, t + len)
      o.connect(g(much, f('lowpass', 1500, 0.9, e)))
      o.start(t)
      o.stop(t + len + 0.06)
    }
    e.gain.setValueAtTime(0, t)
    e.gain.linearRampToValueAtTime(vol, t + 0.03)
    e.gain.setValueAtTime(vol, t + len - 0.03)
    e.gain.linearRampToValueAtTime(0, t + len + 0.03)
  }
  clunk(k = 1) {
    for (const [at, hz, vol] of [
      [0, 900, 0.5],
      [0.09, 260, 0.8],
      [0.31, 1500, 0.3],
    ])
      this.hit({ at: at * k, hz, vol: vol * k, len: 0.07, type: 'bandpass', q: 1.4 })
  }
  // an impact wrench: air that hisses, and a hammer that goes round
  gun(long = 0.9) {
    const { c: C, g, f, far: into } = this,
      t = C.currentTime,
      e = g(0, into),
      am = g(0.5, f('bandpass', 2700, 0.7, e)),
      ring = g(0.5, f('bandpass', 1150, 6, e)),
      blow = C.createOscillator(),
      s = C.createBufferSource()
    s.buffer = this.nb
    s.loop = true
    s.connect(am)
    s.connect(ring)
    blow.type = 'sawtooth'
    blow.frequency.setValueAtTime(31, t)
    blow.frequency.linearRampToValueAtTime(24, t + long)
    blow.connect(g(-0.5, am.gain))
    blow.connect(g(-0.5, ring.gain))
    e.gain.setValueAtTime(0, t)
    e.gain.linearRampToValueAtTime(0.16, t + 0.03)
    e.gain.setValueAtTime(0.16, t + long)
    e.gain.linearRampToValueAtTime(0, t + long + 0.06)
    for (const x of [blow, s]) {
      x.start(t)
      x.stop(t + long + 0.1)
    }
    this.hit({ at: long + 0.04, hz: 5200, to: 2600, type: 'bandpass', q: 0.5, vol: 0.12, len: 0.3, into })
  }
  // the little bird in the lights of a crossing, for whoever can't see them: twice from high to low
  chirp(loud = 0.03) {
    const { c: C, g } = this
    for (const at of [0, 0.16]) {
      const t = C.currentTime + at,
        o = C.createOscillator(),
        e = g(0, this.far)
      o.frequency.setValueAtTime(3150, t)
      o.frequency.exponentialRampToValueAtTime(1950, t + 0.11)
      o.connect(e)
      e.gain.setValueAtTime(0, t)
      e.gain.linearRampToValueAtTime(loud, t + 0.012)
      e.gain.exponentialRampToValueAtTime(0.0001, t + 0.13)
      o.start(t)
      o.stop(t + 0.14)
    }
  }

  // ---------------------------------------------------------------- what is around you
  // Your engine. What is fitted to the car decides what it sounds like: numbers that stand in for those of the spec.
  six({ open, mute, spl, valve, lag } = {}) {
    const name = ['six', open, mute, spl, valve, lag].join()
    if (this.own?.name !== name) {
      const s = ENGINES.turbo6,
        with_ = { ...s, idle: 880, redline: 7900, open: open ?? s.open, mute: mute ?? s.mute, spl: spl ?? s.spl }
      this.own = { name, spec: { ...with_, turbo: { ...s.turbo, valve: valve ?? s.turbo.valve, lag: lag ?? s.turbo.lag } } }
    }
    return this.own
  }
  // What somebody else's engine turns at and how hard it works. Nobody computes that for them: it follows from how fast they go.
  revs(c, sim, dt) {
    const kind = c.run
        ? DRIVES.track[(c.row ?? 0) % 3]
        : DRIVES[c.type === 2 ? 'lorry' : c.type === 1 && c !== sim.friend ? 'saloon' : 'coupe'],
      [name, gears, top] = kind,
      v = Math.abs(c.v)
    let o = this.others.get(c)
    if (!o) {
      this.others.set(c, (o = { v, acc: 0, gear: 0, rpm: 0, load: 0 }))
      while (o.gear < 4 && gears[o.gear] * v > top) o.gear++
      o.rpm = gears[o.gear] * v
    }
    if (dt > 0) o.acc += (clamp((v - o.v) / dt, -12, 12) - o.acc) * Math.min(1, dt * 4)
    o.v = v
    if (o.gear < 4 && gears[o.gear] * v > top) o.gear++
    else if (o.gear && gears[o.gear - 1] * v < top * (c.run ? 0.8 : 0.66)) o.gear--
    const { idle } = ENGINES[name]
    o.rpm += (Math.max(idle, gears[o.gear] * v) - o.rpm) * Math.min(1, dt * 9)
    o.load = clamp((c.run ? 0.3 : 0.16) + o.acc * 0.2 + (v / 48) ** 2, 0, 1)
    return { name, spec: ENGINES[name], speed: o.rpm, load: o.load }
  }
  // Once a picture: who is where, how loud, and what is in between.
  scene(sim, { device, inside, held, v, pace, runs, rpm, gas, hard, wet, slide, dt }) {
    const S = this.studio,
      { me, on, net, weather: W, yard } = sim,
      air = sim.air || {},
      car = inside ? me : sim.chase,
      vol = held ? 0 : this.share,
      ease = (to, was, k) => was + (to - was) * Math.min(1, dt * k)
    S.use(device === 'none' ? 'ears' : device === 'film' ? 'film' : 'tape')
    S.turn = sim.op?.ay || 0
    S.reach = 8 + 11 * (sim.tun || 0)

    // How far the window is down: where people stand about, and wherever there is something to hear out there and nobody is in a hurry. A
    // shut car keeps out eleven decibels of it, and nearly all of its high notes.
    const country = Math.max(air.sea || 0, air.crickets || 0, air.cicadas || 0, air.birds || 0, 0.6 * (air.town || 0), air.crowd || 0),
      open = Math.max(yard.here ? yard.window || 0 : 0, W.rain > 0.05 ? 0 : 0.6 * Math.min(1, country * 2) * clamp((24 - pace) / 12, 0, 1))
    if (!held) this.window = ease(open, this.window, 1.5)
    const shut = 1 - 0.6 * this.window,
      out = { loss: 11 * shut, hz: 700 + 19000 * (1 - shut) },
      own = { loss: 17 * shut, hz: 1500 + 19000 * (1 - shut) },
      // what is all around: what the car lets in of it
      bed = (key, name, gain) => S.loop(key, name, { bed: true, gain: gain * vol * amp(-13 * shut), hz: 20000 * 0.0375 ** shut })

    // ---- your own car: the exhaust is behind you, the engine in front, and sheet metal and felt are in between
    if (runs) this.turns = rpm
    else this.turns *= Math.exp(-dt * 4.5) // switched off, it goes round a few more times
    this.wakes *= Math.exp(-dt * 2.4) // and when it has just been started, it gets more than it needs
    const loud = vol * (runs ? 1 : clamp((this.turns - 140) / 500, 0, 1)),
      side = (y, z, k) => S.way({ x: -BY, y, z, size: 0.6, loss: 12 * k * shut, hz: dull(k * shut), gain: loud }),
      { name, spec } = inside ? this.six(sim.voice) : { name: 'chase', spec: ENGINES.turbo4 }
    S.motor('own', {
      name,
      spec,
      seed: 1, // (always the same car)
      speed: this.turns,
      load: runs ? Math.max(gas, this.wakes) : 0,
      ways: [side(-0.8, -1.95, 0.72), side(-0.35, 1.6, 0.62)],
    })

    // ---- what comes back of its noise: from a wall close by, from whoever drives beside you, from a roof
    const r = net.road(car.s),
      [a, b] = net.walls(r, car.s - r.from, car.d),
      walls = [car.d - a, b - car.d],
      near = walls.map((d) => 0.4 * clamp((6 - d) / 5, 0, 1) + 0.4 * (sim.tun || 0))
    if (!held) walls.forEach((d, i) => S.wall(i ? 1 : -1, Math.max(0.8, d)))

    // ---- everybody else, as they are out there: where they stand, how fast they go away, and whoever is loudest is heard
    const here = sim.frame(car),
      dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2],
      list = []
    if (vol)
      for (const c of sim.cars) {
        if (c === car || c.off) continue
        const F = sim.frame(c),
          to = F.p.map((p, i) => p - here.p[i]),
          x = dot(to, here.r) - BY,
          z = dot(to, here.f),
          far = Math.hypot(x, z)
        if (!(far < 120)) continue
        const pace =
          dot(
            to,
            F.f.map((q, i) => q * c.v - here.f[i] * car.v),
          ) / Math.max(1, far)
        if (Math.abs(z) < 3.6) {
          const gap = Math.abs(x + BY) - (c.type === 2 ? 2.1 : 1.8),
            i = x > 0 ? 1 : 0
          near[i] += (c.type === 2 ? 1 : 0.6) * clamp(1.15 - gap / 3.2, 0, 1) * clamp(Math.abs(c.v * (c.dir ?? 1) - car.v) / 20 + 0.2, 0, 1)
        }
        list.push({
          c,
          x,
          z,
          pace,
          loud: (c.type === 2 ? 6 : c.run ? 12 : 0) - 20 * Math.log10(Math.max(2, far)) + (this.heardOf?.has(c) ? 4 : 0),
        })
      }
    list.sort((p, q) => q.loud - p.loud)
    list.length = Math.min(list.length, S.load > 0.7 ? 2 : MANY)
    this.heardOf = new Set(list.map((o) => o.c))
    for (const { c, x, z, pace } of list) {
      if (c === me) {
        // the one that is filmed: all of it, not just a loop
        const { name, spec } = this.six(sim.voice),
          way = (y, dz) => S.way({ x, y, z: z + dz, size: 1.5, ...out, gain: vol })
        S.motor('me', {
          name,
          spec,
          seed: 1,
          speed: sim.rpm,
          load: sim.drive.shifting > 0 ? 0 : sim.gas || 0,
          ways: [way(-0.8, -2.1), way(-0.4, 1.4)],
        })
      }
      S.motor('car ' + c.row, {
        // (of the one that is filmed only the tyres are missing yet)
        ...(c === me ? { name: 'family4', spec: ENGINES.family4, speed: 0, load: 0 } : this.revs(c, sim, dt)),
        far: true,
        tyre: true,
        air: Math.abs(c.v),
        ways: [S.way({ x, y: -0.6, z, size: 1.8, ...out, room: 0.8, gain: vol * (c === me ? 0.7 : 1) })],
        pace,
      })
    }
    // They are played from a few turns of their engines, and those have to be made first: that is what the way out of the garage is for.
    if ((this.warm += dt) < 11)
      for (const k of ['family4', 'turbo4', 'diesel6', 'sport4', 'rotary'])
        S.motor('warm ' + k, { name: k, spec: ENGINES[k], far: true, tyre: true, speed: 900, ways: [S.way({ gain: 0 })] })
    // somebody at the parking area who can't leave the pedal alone
    if (yard.here && yard.ear.idle > 0.01) {
      const { idle, revs } = yard.ear
      S.motor('yard', {
        name: 'sport4',
        spec: ENGINES.sport4,
        far: true,
        speed: revs,
        load: clamp((revs - 900) / 7000, 0, 0.7),
        ways: [S.way({ x: -4, y: -0.6, z: 5, hz: out.hz, gain: vol * idle })],
      })
    }

    // ---- the road under you, and the air you push aside
    near.forEach((n, i) => (this.close[i] = ease(Math.min(1.3, n), this.close[i], 32)))
    const [left, right] = this.close.map((n) => 0.8 * vol * (1 + 1.2 * n)),
      all = { left, right, hz: 20000, hi: 1, room: 0, late: 0.002 },
      rough = Math.max(0.25, inside ? Math.max(0.8 * on.kerb, 0.75 * on.grass, on.gravel) : 0)
    S.motor('road', { name: 'road', spec: ENGINES.roadInside, speed: pace, load: rough, ways: [all, all] })
    // tyres complain before they let go, howl once they have, and scream when they no longer turn; on water one hears little of it
    const dry = 1 - 0.75 * wet,
      stuck = inside && !held ? clamp((sim.slip - 1.5) / 1.2, 0, 1) * clamp((me.brake || 0) * 2 - 1, 0, 1) : 0,
      under = { y: -1, z: -0.4, size: 1.4, ...own }
    S.loop('squeal', 'squeal', { ...under, gain: 0.75 * slide * dry * vol, rate: 0.86 + 0.22 * clamp(pace / 40, 0, 1) })
    S.loop('skid', 'skid', { ...under, gain: 0.8 * stuck * dry * vol * clamp(pace / 6, 0, 1), rate: 0.9 + 0.2 * clamp(pace / 35, 0, 1) })
    S.loop('gravel', 'gravel', {
      ...under,
      loss: 10 * shut, // (against the sheet metal under your feet)
      hz: 3800,
      gain: inside ? 2 * on.gravel * vol * clamp(pace / 9, 0, 1) : 0,
      rate: 0.85 + 0.3 * clamp(pace / 25, 0, 1),
    })
    S.loop('scrape', 'scrape', {
      loss: 7 * shut, // (that comes through the metal as well, not only through the air)
      hz: 4200,
      x: walls[0] < walls[1] ? -0.9 : 0.9,
      y: -0.4,
      z: 0.6,
      size: 1,
      gain: sim.rub > 0 ? vol * clamp(pace / 22, 0.1, 0.8) : 0,
      rate: 0.9 + 0.2 * clamp(pace / 30, 0, 1),
    })

    // ---- the weather, and what else there is out there
    S.loop('drops', 'drops', { bed: true, gain: 2.3 * hard * (1 + pace * 0.03) * vol, hz: 6500 })
    S.loop('downpour', 'downpour', {
      bed: true,
      gain: hard ** 1.4 * (0.6 + 0.6 * this.window) * (1 + pace * 0.02) * vol,
      hz: 20000 * 0.0375 ** (shut * 0.7),
    })
    if (vol) {
      if (hard > 0.55 && (this.storm -= dt) < 0) {
        this.storm = 45 + 110 * Math.random()
        S.shot('thunder', {
          x: Math.random() - 0.5,
          z: 1,
          size: 1,
          ...out,
          gain: vol * (0.8 + 1.4 * Math.random()),
          rate: 0.85 + 0.2 * Math.random(),
        })
      }
      if ((air.sea || 0) > 0.2 && (air.birds || 0) > 0.05 && (this.gulls -= dt) < 0) {
        this.gulls = 5 + 19 * Math.random()
        S.shot('gull', {
          x: 14 * (Math.random() - 0.5),
          y: 7,
          z: 5 + 8 * Math.random(),
          ...out,
          gain: 2.2 * vol,
          rate: 0.94 + 0.12 * Math.random(),
        })
      }
    }
    // (louder than it is: over an engine nobody would hear a cricket, and one wants to know where one is)
    bed('sea', 'waves', 1.8 * (air.sea || 0))
    bed('crickets', 'crickets', 9 * (air.crickets || 0))
    bed('cicadas', 'cicadas', 2.6 * (air.cicadas || 0))
    bed('birds', 'birds', 8 * (air.birds || 0) * (1 - 0.6 * (air.sea || 0)))
    bed('wind', 'wind', 1.6 * (air.wind || 0))
    const day = clamp((sim.day || 0) * 3, 0, 1)
    bed('town', 'town by night', 3 * (air.town || 0) * (1 - day))
    bed('town by day', 'town by day', air.town * day || 0)
    // somebody washes the car, from the front to the back
    this.washing = Math.max(0, this.washing - (held ? 0 : dt))
    const wash = Math.sin(Math.PI * clamp(this.washing / 4.2, 0, 1)) ** 0.5 || 0
    S.loop('hose', 'hose', {
      x: 1.3 * Math.sin(this.washing * 2.1),
      y: 0.2,
      z: this.washing - 2,
      size: 1,
      loss: 5 * shut,
      hz: 5200,
      gain: 3 * wash * vol,
    })

    // ---- the place. A tunnel answers for two seconds, a garage for one; the open road not at all. And what is somewhere else at once is
    // another place.
    const room = sim.parked && inside,
      tun = clamp(sim.tun || 0, 0, 1),
      was = this.was
    this.was = here.p
    S.send({
      t60: room ? [1.1, 0.9, 0.6] : [0.35 + 1.9 * tun, 0.3 + 1.6 * tun, 0.2 + 0.8 * tun],
      size: room ? 4 : tun > 0.4 ? 7 : 5,
      level: room ? 0.6 : 0.012 + 0.32 * tun,
      cabin: shut,
      cut: !was || Math.hypot(...here.p.map((p, i) => p - was[i])) > 60,
    })
  }

  // How much louder than life your own hands are: a little less where it is quiet, for a switch right beside a camcorder that hears nothing
  // else is as loud as anything on its tape; and more on the road, or nobody would hear them at all.
  hands(pace) {
    return 0.45 + 1.9 * clamp(pace / 25, 0, 1)
  }

  // ---------------------------------------------------------------- what happens
  // Something hits something. hard: from a touch at 0.1 to a wreck at 1.3 (bang() in sim.js), e: 'crash' for another car, 'scrape' for a wall
  struck(sim, e) {
    const { hard = e === 'crash' ? 0.6 : 0.3 } = sim.struck || {},
      S = this.studio,
      into = this.near
    if (!S) {
      this.hit({ hz: 420, vol: 0.5 + hard, len: 0.22, into })
      return this.hit({ hz: 3200, type: 'bandpass', vol: 0.2 + 0.4 * hard, len: e === 'scrape' ? 0.34 : 0.14, into })
    }
    // along a wall it goes on touching: that is what the scraping is for
    if (hard < 0.3 && sim.t - (this.hurt ?? -9) < 0.6) return
    this.hurt = sim.t
    const shut = 1 - 0.6 * this.window,
      { me, net } = sim,
      r = net.road(me.s),
      [a, b] = net.walls(r, me.s - r.from, me.d),
      at = {
        x: (e === 'crash' ? Math.random() < 0.5 : me.d - a < b - me.d) ? -1 : 1,
        y: -0.4,
        z: 0.4 + Math.random(),
        size: 1.2,
        loss: 13 * shut,
      },
      wreck = clamp((hard - 0.45) / 0.75, 0, 1)
    if (hard > 0.5) this.shot('crash', { ...at, gain: 0.3 + 0.7 * wreck, hz: 2600 + 3000 * wreck, rate: 1.05 - 0.15 * wreck })
    this.shot('metal', {
      ...at,
      loss: 6 * shut,
      gain: 0.5 + 1.6 * Math.min(1, hard),
      hz: 3200,
      rate: 0.72 + 0.2 * Math.random(),
      small: hard < 0.3,
    })
    if (hard > 0.95) this.shot('glass', { ...at, loss: 4 * shut, z: 1.6, gain: 0.7, hz: 9000 })
    // and the whole car booms
    this.hit({ hz: 95, vol: 2.4 * Math.min(1.2, hard + 0.15), len: 0.2, into })
    S.bump(0.035 * hard * hard)
  }
  // e: what has happened, a word out of sim.events. Whatever has a recording is played; whatever has none, or can't, is made here.
  happens(e, sim, { inside, pace, blow, hard, wet }) {
    const { near: into, far, studio: S } = this,
      shut = 1 - 0.6 * this.window,
      // outside, a few steps away, through the body of the car
      there = { loss: 11 * shut, hz: 700 + 19000 * (1 - shut), size: 1 },
      hand = { y: -0.25, z: 0.5, size: 0.4, small: true },
      up = this.hands(pace),
      click = (o) => this.shot('click', { ...hand, ...o, gain: (o.gain ?? 1) * up })
    if (e === 'joint') {
      if (S) return S.knock('road', 0.75 + 0.35 * Math.random())
      const d = 2.6 / Math.max(8, pace)
      this.hit({ hz: 150, vol: 0.85, len: 0.09, into })
      this.hit({ hz: 1400, type: 'bandpass', vol: 0.1, len: 0.03, into })
      this.hit({ hz: 140, vol: 0.75, len: 0.1, at: d, into })
      this.hit({ hz: 1250, type: 'bandpass', vol: 0.09, len: 0.03, at: d, into })
    } else if (e === 'up' || e === 'down') {
      if (inside) this.shot('lever', { x: -0.4, y: -0.6, z: 0.2, gain: 0.2 + 0.14 * clamp(pace / 25, 0, 1) })
      // the turbo lets go of what it had, if it had anything (the one in the studio does that by itself)
      if (!S && e === 'up' && inside && blow > 0.35)
        this.hit({ hz: 2600, type: 'bandpass', q: 0.9, vol: 0.1 + 0.2 * blow, len: 0.42, flut: 26, into })
    } else if (e === 'crash' || e === 'scrape') this.struck(sim, e)
    else if (e === 'key') {
      this.hit({ hz: 2400, type: 'bandpass', q: 1.2, vol: 0.3, len: 0.03 })
      this.hit({ at: 0.07, hz: 1300, type: 'bandpass', q: 1, vol: 0.4, len: 0.05 })
      this.bell(2093, 0.12)
    } else if (e === 'starter') {
      if (!this.shot('starter', { x: -0.3, y: -0.4, z: 1.5, loss: 5, hz: 4200, gain: 1.1 })) this.starter()
    } else if (e === 'fire') {
      this.wakes = 0.75
      this.hit({ hz: 260, vol: S ? 0.6 : 1.5, len: 0.5, rise: 0.05, into })
      this.hit({ hz: 900, type: 'bandpass', q: 0.6, vol: S ? 0.12 : 0.5, len: 0.35, rise: 0.03, into })
    } else if (e === 'shutter') this.shutter()
    else if (e === 'sill') {
      S?.knock('road', 1)
      this.hit({ hz: 130, vol: 1.1, len: 0.14, into })
      this.hit({ hz: 700, type: 'bandpass', vol: 0.3, len: 0.07, into })
    } else if (e === 'click' || e === 'switch') {
      if (click({ take: 3, rate: 0.9 })) return click({ take: 4, rate: 1.05, wait: 0.05, gain: 0.7 })
      this.hit({ hz: 1900, type: 'bandpass', q: 1.1, vol: 0.42, len: 0.028 })
      this.hit({ at: 0.03, hz: 900, type: 'bandpass', q: 1.2, vol: 0.3, len: 0.03 })
    } else if (e === 'notch') {
      if (!click({ take: 1, rate: 0.95, gain: 0.8 })) this.hit({ hz: 2700, type: 'bandpass', q: 1.6, vol: 0.36, len: 0.02 })
    } else if (e === 'tick') this.hit({ hz: 3600, type: 'bandpass', q: 2, vol: 0.13, len: 0.014 })
    else if (e === 'unfold') {
      this.rustle(0.66, 1, 26)
      this.hit({ at: 0.36, hz: 210, vol: 0.34, len: 0.13, rise: 0.02 }) // the lower half swings down
    } else if (e === 'fold') {
      this.rustle(0.38, 0.8, 15)
      this.hit({ at: 0.36, hz: 330, vol: 0.32, len: 0.07 })
    } else if (e === 'page') {
      this.hit({ hz: 1900, to: 4600, type: 'bandpass', q: 0.7, vol: 0.17, len: 0.3, rise: 0.12 })
      this.rustle(0.34, 0.5, 6)
      this.hit({ at: 0.36, hz: 260, vol: 0.2, len: 0.08 })
    } else if (e === 'slide') this.hit({ hz: 4300, type: 'bandpass', q: 0.7, vol: 0.04, len: 0.13, rise: 0.035 })
    else if (e === 'tap') {
      this.hit({ hz: 480, type: 'bandpass', q: 1, vol: 0.55, len: 0.035 })
      this.hit({ hz: 3300, type: 'bandpass', vol: 0.12, len: 0.02 })
    } else if (e === 'eject') {
      // the lock lets go, the tape comes out, and stops with a click
      if (!this.shot('tape', { ...hand, take: 0, gain: 0.9 * up })) {
        this.hit({ hz: 520, type: 'bandpass', q: 1.2, vol: 0.62, len: 0.06 })
        this.hit({ at: 0.035, hz: 2300, type: 'bandpass', q: 1.6, vol: 0.2, len: 0.03 })
      }
      this.carry(0.05, 150, 205, 0.24, 0.05)
      if (!this.shot('tape', { ...hand, take: 2, wait: 0.24, gain: 0.8 * up }))
        this.hit({ at: 0.31, hz: 1250, type: 'bandpass', q: 1.8, vol: 0.34, len: 0.04 })
      this.hit({ at: 0.4, hz: 3300, type: 'bandpass', q: 1.2, vol: 0.1, len: 0.03 }) // a hand on plastic
    } else if (e === 'insert') {
      this.carry(0.1, 215, 140, 0.2, 0.05)
      if (!this.shot('tape', { ...hand, take: 1, wait: 0.04, gain: up })) {
        this.hit({ hz: 2100, to: 1300, type: 'bandpass', q: 0.9, vol: 0.2, len: 0.13, rise: 0.05 })
        this.hit({ at: 0.3, hz: 240, vol: 0.62, len: 0.08 })
        this.hit({ at: 0.31, hz: 950, type: 'bandpass', q: 1.3, vol: 0.44, len: 0.06 })
      }
      this.hit({ at: 0.45, hz: 1700, type: 'bandpass', q: 1.6, vol: 0.15, len: 0.03 })
    } else if (e === 'swap') {
      // one is put down, another one taken: two cases knock against each other
      this.rustle(0.14, 0.4, 3)
      this.hit({ at: 0.13, hz: 1500, type: 'bandpass', q: 2.2, vol: 0.55, len: 0.035 })
      this.hit({ at: 0.17, hz: 2700, type: 'bandpass', q: 2.4, vol: 0.34, len: 0.025 })
      this.hit({ at: 0.24, hz: 1900, type: 'bandpass', q: 2.2, vol: 0.28, len: 0.03 })
      this.rustle(0.3, 0.35, 5)
    } else if (e === 'wind' || e === 'play' || e === 'held') this.clunk(e === 'held' ? 0.6 : 0.9)
    else if (e === 'off') {
      // the last two turns of an engine
      if (!S) {
        this.hit({ hz: 150, vol: 0.9, len: 0.1, into })
        this.hit({ at: 0.13, hz: 120, vol: 0.7, len: 0.13, into })
        this.hit({ at: 0.3, hz: 95, vol: 0.4, len: 0.2, into })
      }
      this.hit({ at: 0.02, hz: 1700, type: 'bandpass', q: 1.1, vol: 0.3, len: 0.03 })
      // and the window goes down
      this.hit({ at: 0.95, hz: 420, to: 560, type: 'bandpass', q: 3, vol: 0.2, len: 1.5, rise: 0.12, flut: 61, into })
    } else if (e === 'other') {
      if (this.shot('starter', { ...there, x: -5, y: -0.5, z: 4, gain: 2.5 })) return
      this.hit({ hz: 620, type: 'bandpass', q: 1, vol: 0.12, len: 0.7, rise: 0.05, flut: 9, into: far })
      this.hit({ at: 0.72, hz: 230, vol: 0.4, len: 0.45, rise: 0.04, into: far })
    } else if (e === 'door') {
      if (this.shot('car door', { ...there, x: -4, y: -0.4, z: 4, gain: 1.4, rate: 0.9 + 0.2 * Math.random() })) return
      this.hit({ hz: 160, vol: 0.45, len: 0.12, into: far })
      this.hit({ at: 0.015, hz: 900, type: 'bandpass', vol: 0.12, len: 0.05, into: far })
    } else if (e === 'drop') {
      // a coin, and then a can finds its way down
      const at = { ...there, x: 2, z: 2, loss: 4 * shut, hz: 5200 }
      if (!this.shot('coin', { ...at, gain: 2.5 })) this.hit({ hz: 3900, type: 'bandpass', q: 5, vol: 0.12, len: 0.05, into: far })
      if (this.shot('falls', { ...at, wait: 0.5, gain: 0.45, rate: 0.72 })) return
      for (const [at, hz, vol] of [
        [0.5, 420, 0.3],
        [0.62, 700, 0.2],
        [0.76, 260, 0.42],
        [0.86, 520, 0.14],
      ])
        this.hit({ at, hz, type: 'bandpass', q: 1.2, vol, len: 0.09, into: far })
    } else if (e === 'can') {
      this.hit({ hz: 1900, type: 'bandpass', q: 4, vol: 0.3, len: 0.05 })
      if (!this.shot('can', { ...hand, wait: 1.7, gain: 0.35 * up })) {
        this.hit({ at: 1.7, hz: 2600, type: 'bandpass', q: 2, vol: 0.5, len: 0.035 })
        this.hit({ at: 1.73, hz: 5200, to: 3000, type: 'bandpass', q: 0.6, vol: 0.3, len: 0.24 })
      }
      this.hit({ at: 3.1, hz: 760, type: 'bandpass', q: 2, vol: 0.4, len: 0.06 })
    } else if (e === 'spill') {
      if (this.shot('falls', { x: -0.3, y: -0.7, z: 0.3, gain: 0.4 * up })) return
      for (const [at, hz, vol] of [
        [0, 900, 0.5],
        [0.22, 1400, 0.4],
        [0.55, 700, 0.6],
        [0.68, 1100, 0.3],
      ])
        this.hit({ at, hz, type: 'bandpass', q: 3, vol, len: 0.08 })
    } else if (e === 'speaker') {
      if (this.order) this.speaker(sim.lot.loud ?? 1)
    } else if (e === 'ship') this.ship()
    else if (e === 'horn') {
      if (!this.shot('horn', { ...there, x: -4, z: 14, rate: 0.93 + 0.16 * Math.random() })) this.horn(422, 0.26)
    } else if (e === 'hornT') {
      if (!this.shot('truck horn', { ...there, x: -4, z: 22, rate: 0.93 + 0.1 * Math.random() })) this.horn(262, 0.6)
    } else if (e === 'wipe' || e === 'wipe dry') {
      const { glass } = sim.weather
      this.wipe(
        0.5 / (glass.pace || 0.7),
        glass.turn < 0.5,
        e !== 'wipe',
        S ? 0.9 + 0.5 * clamp(pace / 25, 0, 1) + 0.4 * hard : 1 + 1.1 * Math.min(1, pace / 25) + 3 * hard,
      )
    } else if (e === 'rest') this.hit({ hz: 170, vol: 0.3, len: 0.09, into })
    else if (e.startsWith('pass')) {
      // the air that somebody pushes in front of them (the studio has the rest of them, and most of it)
      const R = e.endsWith('R'),
        T = e.endsWith('T'),
        k = S ? 0.2 + 0.4 * clamp(pace / 20, 0, 1) : 1
      this.hit({
        hz: R ? 1500 : 800,
        to: R ? 420 : 380,
        type: 'bandpass',
        q: 0.8,
        vol: k * (T ? 0.9 : R ? 0.16 : 0.45),
        len: R ? 0.34 : 0.6,
        rise: R ? 0.09 : 0.18,
        into,
      })
      // and what it drags along behind it
      if (wet > 0.1 && !R)
        this.hit({
          at: 0.06,
          hz: 3600,
          to: 1500,
          type: 'bandpass',
          q: 0.4,
          vol: (S ? 1.5 : 1) * (T ? 0.75 : 0.42) * wet,
          len: T ? 1.3 : 0.85,
          rise: 0.2,
          into,
        })
    } else if (e === 'ratchet') {
      for (const wait of [0, 0.4, 0.82])
        if (!this.shot('ratchet', { x: 1.4, y: -0.6, z: 1.6, size: 1, loss: 3 * shut, hz: 7000, gain: 3.2, wait }))
          for (let i = 0; i < 8; i++)
            this.hit({ at: wait + i * 0.034, hz: 4200, type: 'bandpass', q: 2.5, vol: 0.2, len: 0.012, into: far })
    } else if (e === 'gun') this.gun(0.6 + 0.6 * Math.random())
    else if (e === 'wash') {
      this.washing = 4.2
      if (!S) this.hit({ hz: 2400, type: 'bandpass', q: 0.4, vol: 0.22, len: 4.2, rise: 0.7, into: far })
    } else if (e === 'bell') {
      // over the hose in front of the pumps: once with the front wheels, once with the back ones
      this.bell(1865, 0, far, 1.6)
      this.bell(1865, 0.19, far, 1.4)
    } else if (e === 'signal') this.chirp()
    else if (e === 'stamp') {
      this.hit({ hz: 210, vol: 0.7, len: 0.07 })
      this.hit({ hz: 1400, type: 'bandpass', q: 0.8, vol: 0.16, len: 0.03 })
      this.hit({ at: 0.13, hz: 2900, type: 'bandpass', q: 0.8, vol: 0.05, len: 0.05, rise: 0.02 }) // and off the paper again
    } else if (e === 'indicator') {
      // a relay under the dashboard, once on and once off again
      this.tock = !this.tock
      if (!click({ take: this.tock ? 3 : 4, rate: this.tock ? 0.82 : 0.72, x: 0.1, gain: 0.55 }))
        this.hit({ hz: this.tock ? 1500 : 1150, type: 'bandpass', q: 2.2, vol: 0.2, len: 0.022 })
    }
  }

  // ---------------------------------------------------------------- once a picture
  // device: what records it. car: how loud everything is, music: how loud the radio is, 1 as it was mixed. wind: the tape is wound on.
  // held: it stands still, and then there is nothing to hear on it but what you do yourself.
  update(sim, device, { car = 1, music = 0, wind = 0, held = false } = {}) {
    const C = this.c,
      t = C.currentTime
    // Setting up the studio takes a moment, and what happens until then can wait for it.
    if (!this.studio && !this.plain) {
      if (t > 1) sim.events.length = 0
      return
    }
    const set = (p, v, k = 0.05) => p.setTargetAtTime(v, t, k),
      dt = clamp(t - this.at, 0, 0.1),
      inside = sim.view === 'inside',
      me = sim.me,
      v = held ? 0 : inside ? me.v : sim.chase.v,
      pace = Math.abs(v), // also backwards: a power of less than nothing is not a number
      runs = held ? 0 : inside ? (sim.engine > 0.9 ? 1 : 0) : 1,
      rpm = inside ? Math.max(120, sim.rpm) : 2700 + v * 22 + 300 * Math.sin(sim.t * 0.4),
      gas = held || (inside && sim.drive.shifting > 0) ? 0 : inside ? sim.gas || 0 : 0.35,
      blow = held ? 0 : inside ? sim.drive.boost : 0.1,
      // Rain, and nothing of it under a roof. A wet road hisses.
      { weather: W, on, yard } = sim,
      hard = held ? 0 : W.rain * Math.max(W.over, 0.2 * W.door),
      wet = held ? 0 : Math.min(1, W.wet) * W.damp((inside ? me : sim.chase).s),
      slide = held ? 0 : clamp((sim.slip - 0.72) / 0.75, 0, 1) * Math.min(1, Math.abs(me.v) / 9),
      // One microphone hears both, so what counts is how loud they are for each other; the louder one says how loud it all is. Nothing
      // that was turned down is turned up again by the level control.
      top = Math.max(car, music, 0.001),
      share = (this.share = car / top),
      now = { device, inside, held, v, pace, runs, rpm, gas, blow, hard, wet, slide, share, dt }
    this.at = t
    if (music && !this.wave) this.radio()
    // (film is developed a little darker than tape, also what is heard on it)
    set(this.out.gain, (this.studio ? (device === 'film' ? 1.5 : 1) : 0.85) * Math.max(car, music), 0.08)
    set(this.heard.gain, 1 - 0.97 * wind, 0.03)
    for (const n of [this.near, this.far]) set(n.gain, share, 0.04)
    set(this.hand.gain, this.studio ? this.hands(pace) : 1, 0.3)
    set(this.search.gain, device === 'none' ? 0 : 0.48 * wind * share, 0.04)
    set(this.hum.gain, sim.parked && inside ? 0.018 : held ? 0 : 0.016 * yard.ear.hum, 0.3)
    const people = Math.max(yard.here ? yard.ear.crowd : 0, 0.8 * (sim.air?.crowd || 0))
    if (yard.here || people > 0) this.lot()
    if (this.crowd) set(this.crowd.gain, held ? 0 : 0.085 * people, 0.2)
    // under the wheels
    const K = this.studio ? 2 : 1,
      moves = held || !inside ? 0 : pace
    set(this.spray.gain, (this.studio ? 1.5 : 1) * wet * Math.min(0.2, (pace / 34) ** 1.6 * 0.095), 0.06)
    set(this.sprayF.frequency, this.studio ? 1100 + pace * 32 : 2300 + pace * 45, 0.1)
    set(this.kerb.gain, K * on.kerb * Math.min(0.2, moves * 0.011), 0.02)
    set(this.ribs.frequency, Math.max(24, moves / 0.27), 0.02)
    set(this.grass.gain, K * on.grass * Math.min(0.32, moves * 0.016), 0.05)
    if (on.gravel > 0.2 && moves > 2 && Math.random() < 0.3)
      this.hit({ hz: 900 + 2600 * Math.random(), type: 'bandpass', q: 2.4, vol: 0.12 + 0.3 * Math.random(), len: 0.025, into: this.near })
    if (this.wave) {
      // under the ground there is hardly anything to receive
      const gone = inside ? sim.tun : 1,
        flicker = 0.5 + 0.5 * Math.sin(sim.t * 7.3) * Math.sin(sim.t * 2.9)
      const k = music / top
      set(this.doors.gain, k * 0.95 * (1 - gone * (0.74 + 0.2 * flicker)), 0.1)
      set(this.wave.gain, k * (0.004 + 0.05 * gone * (0.6 + 0.4 * flicker)), 0.1)
    }
    for (const e of sim.events) this.happens(e, sim, now)
    sim.events.length = 0
    if (inside && v * 3.6 > 105) {
      if (sim.t > this.next && this.beep < 9) {
        this.bell(1480, 0)
        this.bell(1175, 0.42)
        this.next = sim.t + 1.55
        this.beep++
      }
    } else if (v * 3.6 < 95 && !held) this.beep = 0
    if (this.studio) this.scene(sim, now)
    else this.plain.update(sim, now)
  }
}
