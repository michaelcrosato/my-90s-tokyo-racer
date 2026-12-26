import { track } from './radio.js'

// Everything you hear is made here, then recorded the way a camcorder would: one small microphone, a level control
// that pumps, not much bass, not much treble, tape hiss.
// a straight six, one explosion at a time: every cylinder a little different, no two strokes quite alike. Two seconds at 3,000 rpm, looped.
const engine = (C) => {
  const sr = C.sampleRate,
    turn = 1 / 50,
    cycles = 50,
    N = Math.round(cycles * 2 * turn * sr),
    b = C.createBuffer(1, N, sr),
    d = b.getChannelData(0),
    amp = [1, 0.82, 0.95, 0.78, 1.06, 0.88],
    late = [0, 0.05, -0.04, 0.07, -0.06, 0.03]
  let r = 1234
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
  for (let c = 0; c < cycles; c++)
    for (let k = 0; k < 6; k++) {
      const t0 = (c + (k + late[k]) / 6) * 2 * turn + (rnd() - 0.5) * 0.00025,
        a = amp[k] * (0.86 + 0.28 * rnd()),
        i0 = Math.round(t0 * sr),
        len = Math.round(0.016 * sr)
      let n = 0
      for (let j = 0; j < len; j++) {
        const t = j / sr,
          up = Math.min(1, t / 0.00035)
        n += (rnd() * 2 - 1 - n) * 0.45
        d[(((i0 + j) % N) + N) % N] +=
          a *
          up *
          (0.62 * Math.exp(-t / 0.0024) * Math.cos(2 * Math.PI * 150 * t) +
            0.34 * Math.exp(-t / 0.0016) * Math.sin(2 * Math.PI * 520 * t) +
            0.2 * Math.exp(-t / 0.0011) * Math.sin(2 * Math.PI * 1350 * t) +
            0.34 * Math.exp(-t / 0.0019) * n)
      }
    }
  let m = 0,
    p = 0
  for (const v of d) m += v / N
  for (let i = 0; i < N; i++) {
    d[i] -= m
    p = Math.max(p, Math.abs(d[i]))
  }
  for (let i = 0; i < N; i++) d[i] *= 0.9 / p
  return b
}

// Rain on a car, three seconds of it, looped: every drop is a tap of its own. The roof is a thin sheet that booms a little, the glass
// ticks. A few of them are heard one by one; so many a second that nobody could count them, and it is a roar.
const taps = (C, each) => {
  const sr = C.sampleRate,
    N = sr * 3,
    b = C.createBuffer(1, N, sr),
    d = b.getChannelData(0)
  let p = 0
  for (let n = 0; n < each * 3; n++) {
    const glass = Math.random() < 0.45,
      hz = glass ? 1700 + 2600 * Math.random() : 230 + 420 * Math.random() ** 1.5,
      gone = glass ? 0.0016 + 0.002 * Math.random() : 0.006 + 0.014 * Math.random(),
      // most are small, and now and then there is a fat one
      a = (0.12 + 0.88 * Math.random() ** 4) * (glass ? 0.42 : 1),
      i0 = Math.floor(Math.random() * N),
      len = Math.ceil(gone * 6 * sr)
    let m = 0
    for (let j = 0; j < len; j++) {
      const t = j / sr
      m += (Math.random() * 2 - 1 - m) * 0.6
      d[(i0 + j) % N] +=
        a * Math.min(1, t / 0.0003) * Math.exp(-t / gone) * (Math.sin(2 * Math.PI * hz * t) + 0.7 * m * Math.exp(-t / 0.0012))
    }
  }
  for (const v of d) p = Math.max(p, Math.abs(v))
  for (let i = 0; i < N; i++) d[i] /= p
  return b
}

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
    const C = (this.c = ctx || new (window.AudioContext || window.webkitAudioContext)()),
      g = (v, to) => {
        const n = C.createGain()
        n.gain.value = v
        if (to) n.connect(to)
        return n
      },
      f = (type, hz, q, to) => {
        const n = C.createBiquadFilter()
        n.type = type
        n.frequency.value = hz
        n.Q.value = q
        if (to) n.connect(to)
        return n
      }
    this.g = g
    this.f = f
    const len = C.sampleRate * 3,
      nb = (this.nb = C.createBuffer(1, len, C.sampleRate)),
      d = nb.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    const loop = (to) => {
        const s = C.createBufferSource()
        s.buffer = nb
        s.loop = true
        s.loopStart = 0
        s.connect(to)
        s.start(0, Math.random() * 2)
        return s
      },
      shape = (k) => {
        const n = C.createWaveShaper(),
          a = new Float32Array(1025)
        for (let i = 0; i <= 1024; i++) {
          const x = (i / 512 - 1) * k
          a[i] = Math.tanh(x)
        }
        n.curve = a
        n.oversample = '2x'
        return n
      }
    // the recording chain
    const out = (this.out = g(0, C.destination)),
      direct = (this.direct = g(0, out)),
      taped = (this.taped = g(1, out)),
      wow = C.createDelay(0.05)
    wow.delayTime.value = 0.012
    for (const [hz, a] of [
      [0.55, 0.00022],
      [6.3, 0.000045],
    ]) {
      const o = C.createOscillator()
      o.frequency.value = hz
      o.connect(g(a, wow.delayTime))
      o.start()
    }
    // what the microphone heard, on its way from the tape. Wound on, the tape says something else.
    this.heard = g(1, taped)
    const lp = f('lowpass', 6200, 0.6, this.heard),
      lp2 = f('lowpass', 7000, 0.6, lp)
    wow.connect(lp2)
    const clip = shape(1.6)
    clip.connect(wow)
    const agc = C.createDynamicsCompressor()
    agc.threshold.value = -34
    agc.knee.value = 8
    agc.ratio.value = 9
    agc.attack.value = 0.004
    agc.release.value = 0.4
    const mk = g(2.1, clip)
    agc.connect(mk)
    const pres = f('peaking', 2300, 0.8, agc)
    pres.gain.value = 5
    const hp = f('highpass', 130, 0.7, pres)
    const mic = (this.mic = g(1))
    mic.connect(hp)
    // with no camera in between: ears get used to a quiet garage as well as to a loud road, only more gently than a camcorder does
    const ears = C.createDynamicsCompressor()
    ears.threshold.value = -45
    ears.knee.value = 20
    ears.ratio.value = 2.5
    ears.attack.value = 0.02
    ears.release.value = 0.7
    mic.connect(ears)
    ears.connect(g(0.72, direct))
    const hs = f('highpass', 2600, 0.5, taped)
    this.hiss = g(0.01, hs)
    loop(this.hiss)
    this.whirr = g(0, taped)
    {
      const bp = f('bandpass', 1500, 1.4, this.whirr),
        am = g(0.5, bp),
        o = C.createOscillator()
      o.type = 'square'
      o.frequency.value = 24
      o.connect(g(0.5, am.gain))
      o.start()
      loop(am)
    }
    const ir = C.createBuffer(2, C.sampleRate * 1.8, C.sampleRate)
    for (let k = 0; k < 2; k++) {
      const a = ir.getChannelData(k)
      for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 2.6)
    }
    const rev = C.createConvolver()
    rev.buffer = ir
    this.wet = g(0, mic)
    rev.connect(this.wet)
    const bus = (this.bus = g(1, mic))
    bus.connect(rev)
    // engine: a straight six, heard through the firewall
    this.eng = g(0.0, bus)
    const body = f('peaking', 118, 1.2, this.eng)
    body.gain.value = 9
    const body2 = f('peaking', 260, 1.4, body)
    body2.gain.value = 5
    this.cut = f('lowpass', 900, 0.8, body2)
    const drv = shape(2.4)
    drv.connect(this.cut)
    this.fire = C.createBufferSource()
    this.fire.buffer = engine(C)
    this.fire.loop = true
    this.fire.connect(g(0.9, drv))
    this.fire.start()
    {
      const wob = f('lowpass', 9, 0.5, g(34, this.fire.detune))
      loop(wob)
    }
    this.intake = g(0.0, drv)
    {
      const bp = f('bandpass', 700, 0.7, this.intake)
      loop(bp)
    }
    this.turbo = C.createOscillator()
    this.turboG = g(0, bus)
    this.turbo.connect(this.turboG)
    this.turbo.start()
    this.wind = g(0, bus)
    this.windF = f('lowpass', 700, 0.4, this.wind)
    loop(this.windF)
    this.road = g(0, bus)
    this.roadF = f('bandpass', 260, 0.6, this.road)
    loop(this.roadF)
    this.sq = g(0, bus)
    {
      const b = (this.sqF = f('bandpass', 1050, 9, this.sq))
      for (const hz of [1012, 1057, 1093]) {
        const o = C.createOscillator()
        o.type = 'sawtooth'
        o.frequency.value = hz
        o.connect(b)
        o.start()
      }
    }
    // metal along concrete
    // off the track: a kerb hums under the wheels, grass brushes past, and gravel gets everywhere
    this.kerb = g(0, bus)
    this.ribs = C.createOscillator()
    this.ribs.type = 'sawtooth'
    this.ribs.connect(f('lowpass', 520, 0.8, this.kerb))
    this.ribs.start()
    this.grass = g(0, bus)
    loop(f('bandpass', 640, 0.5, this.grass))
    this.gravel = g(0, bus)
    loop(f('bandpass', 2200, 0.45, this.gravel))
    this.grind = g(0, bus)
    {
      const am = g(0.6, f('bandpass', 1900, 0.8, this.grind)),
        lo = g(1.1, f('lowpass', 300, 0.7, this.grind)),
        o = C.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = 31
      o.connect(g(0.4, am.gain))
      o.start()
      loop(am)
      loop(lo)
    }
    // rain: single drops, all of them together, and the water the tyres throw into the wheel arches
    const plays = (buffer, to) => {
      const s = C.createBufferSource()
      s.buffer = buffer
      s.loop = true
      s.connect(to)
      s.start(0, Math.random() * 3)
    }
    this.drip = g(0, bus)
    plays(taps(C, 46), this.drip)
    this.pour = g(0, bus)
    this.pourF = f('lowpass', 3000, 0.5, this.pour)
    const drum = f('peaking', 340, 0.7, this.pourF) // the sheet over your head
    drum.gain.value = 6
    plays(taps(C, 1500), drum)
    this.spray = g(0, bus)
    this.sprayF = f('bandpass', 3400, 0.45, this.spray)
    loop(this.sprayF)
    // the garage: tubes that hum, and air that somebody has forgotten to switch off
    this.hum = g(0, bus)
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
    this.search = g(0, taped)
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
  }
  // a motor that turns the engine over: six compressions, each a little harder to get past than you would like
  starter() {
    const { c: C, g, f } = this,
      t = C.currentTime,
      e = g(0, this.bus),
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
    for (let i = 0; i < 7; i++) this.hit({ at: 0.05 + i * 0.112, hz: 190, vol: 0.5, len: 0.08 })
  }
  // slats that go up one by one, and a motor that has done this ten thousand times
  shutter(len = 2.25) {
    const { c: C, g, f } = this,
      t = C.currentTime,
      e = g(0, this.bus),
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
    this.hit({ hz: 300, vol: 0.9, len: 0.14 })
    for (let i = 0; i < 25; i++)
      this.hit({
        at: 0.1 + (i / 25) * len,
        hz: 1500 + 900 * Math.random(),
        type: 'bandpass',
        q: 1.6,
        vol: 0.2 + 0.16 * Math.random(),
        len: 0.05 + 0.04 * Math.random(),
      })
    this.hit({ at: len, hz: 240, vol: 0.9, len: 0.16 })
  }
  hit(o) {
    const { c: C, g, f } = this,
      t = C.currentTime + (o.at || 0),
      s = C.createBufferSource()
    s.buffer = this.nb
    s.playbackRate.value = o.rate || 1
    const e = g(0, this.bus),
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
  bell(hz, at) {
    const { c: C, g } = this,
      t = C.currentTime + at
    for (const [m, a, l] of [
      [1, 0.06, 0.55],
      [2.76, 0.02, 0.22],
      [5.4, 0.008, 0.09],
    ]) {
      const o = C.createOscillator(),
        e = g(0, this.bus)
      o.frequency.value = hz * m
      o.connect(e)
      e.gain.setValueAtTime(a, t)
      e.gain.exponentialRampToValueAtTime(0.0001, t + l)
      o.start(t)
      o.stop(t + l)
    }
  }
  // One stroke of the wipers: a motor behind the dashboard, and rubber over glass. On dry glass it judders.
  // loud: 1 in a quiet garage, and more on the road, or nobody would hear the one thing that belongs to a night in the rain.
  wipe(long, dry, loud) {
    const { c: C, g, f } = this,
      t = C.currentTime,
      m = g(0, f('lowpass', 520, 0.7, this.bus)),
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
    this.hit({ hz: 620, to: 1150, type: 'bandpass', q: 1.1, vol: 0.13 * loud, len: long * 0.95, rise: long * 0.35 })
    // it comes to the end of its way, and the rubber flips over
    this.hit({ at: long * 0.97, hz: 210, vol: 0.26 * loud, len: 0.08 })
    this.hit({ at: long * 0.97, hz: 900, type: 'bandpass', vol: 0.08 * loud, len: 0.04 })
    if (!dry) return
    const e = g(0, f('bandpass', 1250, 3, this.bus)),
      q = C.createOscillator(),
      k = C.createOscillator()
    q.type = 'sawtooth'
    q.frequency.setValueAtTime(610, t)
    q.frequency.linearRampToValueAtTime(760, t + long)
    k.type = 'square'
    k.frequency.setValueAtTime(23, t)
    k.frequency.linearRampToValueAtTime(34, t + long)
    k.connect(g(0.02, e.gain))
    q.connect(e)
    e.gain.setValueAtTime(0, t)
    e.gain.linearRampToValueAtTime(0.022, t + long * 0.4)
    e.gain.linearRampToValueAtTime(0, t + long * 0.9)
    for (const x of [q, k]) {
      x.start(t)
      x.stop(t + long * 0.92)
    }
  }
  // The car radio: small speakers in the doors. The tune is made the first time it is wanted.
  async radio() {
    if (this.wave) return
    const { c: C, g, f } = this,
      door = f('peaking', 1700, 0.8, this.mic)
    door.gain.value = 4
    this.speaker = g(0, f('highpass', 210, 0.6, f('lowpass', 4300, 0.5, door)))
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
    tune.connect(this.speaker)
    tune.start()
  }
  // The parking area, made on the way there: who talks, an engine that isn't yours, and what comes out of a loudspeaker on a car's roof.
  lot() {
    return (this.making ||= this.people())
  }
  async people() {
    const { c: C, g, f } = this,
      play = (buffer, to, rate = 1) => {
        const s = C.createBufferSource()
        s.buffer = buffer
        s.loop = true
        s.playbackRate.value = rate
        s.connect(to)
        s.start(0, Math.random() * 2)
        return s
      },
      voices = await talk(C, 11, [104, 118, 131, 197, 224, 142], 0.45)
    this.order = await talk(C, 6, [172], 0.97)
    this.other = g(0, this.bus)
    this.otherF = f('lowpass', 700, 0.7, this.other)
    this.others = play(this.fire.buffer, this.otherF)
    this.crowd = g(0, this.bus)
    play(voices, f('lowpass', 1900, 0.5, f('highpass', 220, 0.5, this.crowd)))
  }
  // please leave, everybody: that much one can tell without a word of it
  speaker(loud) {
    const { c: C, g, f } = this,
      t = C.currentTime + 0.25,
      e = g(0, this.bus),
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
    this.hit({ hz: 1700, type: 'bandpass', q: 3, vol: 0.5 * loud, len: 0.05, at: 0.1 })
    this.hit({ hz: 1700, type: 'bandpass', q: 3, vol: 0.4 * loud, len: 0.05, at: 4.6 })
  }
  // a ship, somewhere out there
  ship() {
    const { c: C, g, f } = this,
      t = C.currentTime,
      e = g(0, this.bus),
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
      e = g(0, this.bus),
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
  // the tape goes in or comes out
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
      e = g(0, this.bus)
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
  // device: what records it. car: how loud everything is, music: how loud the radio is, 1 as it was mixed. wind: the tape is wound on.
  // held: it stands still, and then there is nothing to hear on it but what you do yourself.
  update(sim, device, { car = 1, music = 0, wind = 0, held = false } = {}) {
    const C = this.c,
      t = C.currentTime,
      set = (p, v, k = 0.05) => p.setTargetAtTime(v, t, k),
      inside = sim.view === 'inside',
      me = sim.me,
      v = held ? 0 : inside ? me.v : sim.chase.v,
      runs = held ? 0 : inside ? sim.engine : 1,
      rpm = inside ? Math.max(120, sim.rpm) : 2700 + v * 22 + 300 * Math.sin(sim.t * 0.4),
      gas = held ? 0 : inside ? sim.gas || 0 : 0.35,
      blow = held ? 0 : inside ? sim.drive.boost : 0.1,
      // one microphone hears both, so what counts is how loud they are for each other; the louder one says how loud it all is
      top = Math.max(car, music, 0.001)
    if (music && !this.wave) this.radio()
    set(this.out.gain, 0.85 * Math.max(car, music), 0.08)
    set(this.heard.gain, 1 - 0.97 * wind, 0.03)
    set(this.bus.gain, car / top, 0.04)
    set(this.hiss.gain, (0.01 * car) / top)
    set(this.search.gain, (1.15 * wind * car) / top, 0.04)
    const { ear } = sim.yard
    set(this.hum.gain, sim.parked && inside ? 0.018 : held ? 0 : 0.016 * ear.hum, 0.3)
    if (sim.yard.here) this.lot()
    if (this.crowd) {
      set(this.crowd.gain, held ? 0 : 0.085 * ear.crowd, 0.2)
      set(this.other.gain, held ? 0 : ear.idle * (0.05 + 0.00003 * ear.revs), 0.08)
      set(this.others.playbackRate, Math.max(700, ear.revs) / 3000, 0.05)
      set(this.otherF.frequency, 260 + ear.revs * 0.22, 0.05)
    }
    set(this.taped.gain, device === 'none' ? 0 : 0.42, 0.05)
    set(this.direct.gain, device === 'none' ? 1 - 0.97 * wind : 0, 0.05)
    set(this.whirr.gain, device === 'film' ? (0.1 * car) / top : 0, 0.05)
    set(this.fire.playbackRate, rpm / 3000, 0.02)
    set(this.eng.gain, runs < 0.9 ? 0 : 0.1 + 0.26 * gas + rpm * 0.000012, 0.05)
    set(this.cut.frequency, 260 + rpm * 0.12 + gas * 1500, 0.05)
    set(this.intake.gain, gas * 0.16, 0.05)
    set(this.turbo.frequency, 3000 + 4200 * blow, 0.12)
    set(this.turboG.gain, blow * blow * (0.3 + 0.7 * gas) * 0.011, 0.15)
    set(this.wind.gain, Math.min(0.34, v * v * 0.00006), 0.1)
    set(this.windF.frequency, 380 + v * 12, 0.1)
    set(this.road.gain, Math.min(0.3, v * 0.0042), 0.1)
    set(this.wet.gain, 0.42 * sim.tun, 0.12)
    // Rain, and nothing of it under a roof. The faster the car, the harder the drops hit the glass. A wet road hisses.
    const { weather: W } = sim,
      hard = held ? 0 : W.rain * Math.max(W.over, 0.2 * W.door),
      road_wet = held ? 0 : Math.min(1, W.wet) * W.damp((inside ? me : sim.chase).s),
      pace = Math.abs(v) // also backwards: a power of less than nothing is not a number
    set(this.drip.gain, 0.62 * Math.min(1, hard * 3) * (1 - 0.45 * hard), 0.05)
    set(this.pour.gain, hard ** 1.4 * (0.34 + pace * 0.0055), 0.05)
    set(this.pourF.frequency, 1100 + 1500 * hard + pace * 32, 0.1)
    set(this.spray.gain, road_wet * Math.min(0.2, (pace / 34) ** 1.6 * 0.095), 0.06)
    set(this.sprayF.frequency, 2300 + pace * 45, 0.1)
    // tyres complain before they let go, and howl once they have; on water there is hardly anything to hear of it
    const slide = held ? 0 : Math.max(0, Math.min(1, (sim.slip - 0.72) / 0.75)) * Math.min(1, Math.abs(me.v) / 9)
    set(this.sq.gain, slide * 0.055 * (1 - 0.86 * road_wet), 0.06)
    set(this.sqF.frequency, 1120 - 260 * slide, 0.1)
    set(this.grind.gain, sim.rub > 0 && !held ? Math.min(0.3, Math.abs(me.v) * 0.012) : 0, 0.04)
    const { on } = sim,
      moves = held || !inside ? 0 : Math.abs(me.v)
    set(this.kerb.gain, on.kerb * Math.min(0.2, moves * 0.011), 0.02)
    set(this.ribs.frequency, Math.max(24, moves / 0.27), 0.02)
    set(this.grass.gain, on.grass * Math.min(0.32, moves * 0.016), 0.05)
    set(this.gravel.gain, on.gravel * Math.min(0.5, moves * 0.035), 0.04)
    if (on.gravel > 0.2 && moves > 2 && Math.random() < 0.3)
      this.hit({ hz: 900 + 2600 * Math.random(), type: 'bandpass', q: 2.4, vol: 0.12 + 0.3 * Math.random(), len: 0.025 })
    if (this.wave) {
      // under the ground there is hardly anything to receive
      const gone = inside ? sim.tun : 1,
        flicker = 0.5 + 0.5 * Math.sin(sim.t * 7.3) * Math.sin(sim.t * 2.9)
      const k = music / top
      set(this.speaker.gain, k * 0.95 * (1 - gone * (0.74 + 0.2 * flicker)), 0.1)
      set(this.wave.gain, k * (0.004 + 0.05 * gone * (0.6 + 0.4 * flicker)), 0.1)
    }
    for (const e of sim.events) {
      if (e === 'joint') {
        const d = 2.6 / Math.max(8, v)
        this.hit({ hz: 150, vol: 0.85, len: 0.09 })
        this.hit({ hz: 1400, type: 'bandpass', vol: 0.1, len: 0.03 })
        this.hit({ hz: 140, vol: 0.75, len: 0.1, at: d })
        this.hit({ hz: 1250, type: 'bandpass', vol: 0.09, len: 0.03, at: d })
      } else if (e === 'up') {
        // the turbo lets go of what it had, if it had anything
        if (inside && blow > 0.35) this.hit({ hz: 2600, type: 'bandpass', q: 0.9, vol: 0.1 + 0.2 * blow, len: 0.42, flut: 26 })
      } else if (e === 'crash' || e === 'scrape') {
        this.hit({ hz: 420, vol: 1.2, len: 0.22 })
        this.hit({ hz: 3200, type: 'bandpass', vol: 0.5, len: e === 'scrape' ? 0.34 : 0.14 })
      } else if (e === 'key') {
        this.hit({ hz: 2400, type: 'bandpass', q: 1.2, vol: 0.4, len: 0.03 })
        this.hit({ at: 0.07, hz: 1300, type: 'bandpass', q: 1, vol: 0.5, len: 0.05 })
        this.bell(2093, 0.12)
      } else if (e === 'starter') this.starter()
      else if (e === 'fire') {
        this.hit({ hz: 260, vol: 1.5, len: 0.5, rise: 0.05 })
        this.hit({ hz: 900, type: 'bandpass', q: 0.6, vol: 0.5, len: 0.35, rise: 0.03 })
      } else if (e === 'shutter') this.shutter()
      else if (e === 'sill') {
        this.hit({ hz: 130, vol: 1.1, len: 0.14 })
        this.hit({ hz: 700, type: 'bandpass', vol: 0.3, len: 0.07 })
      } else if (e === 'click' || e === 'switch') {
        this.hit({ hz: 1900, type: 'bandpass', q: 1.1, vol: 0.42, len: 0.028 })
        this.hit({ at: 0.03, hz: 900, type: 'bandpass', q: 1.2, vol: 0.3, len: 0.03 })
      } else if (e === 'notch') this.hit({ hz: 2700, type: 'bandpass', q: 1.6, vol: 0.36, len: 0.02 })
      else if (e === 'tick') this.hit({ hz: 3600, type: 'bandpass', q: 2, vol: 0.13, len: 0.014 })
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
        this.hit({ hz: 520, type: 'bandpass', q: 1.2, vol: 0.62, len: 0.06 })
        this.hit({ at: 0.035, hz: 2300, type: 'bandpass', q: 1.6, vol: 0.2, len: 0.03 })
        this.carry(0.05, 150, 205, 0.24, 0.05)
        this.hit({ at: 0.31, hz: 1250, type: 'bandpass', q: 1.8, vol: 0.34, len: 0.04 })
        this.hit({ at: 0.4, hz: 3300, type: 'bandpass', q: 1.2, vol: 0.1, len: 0.03 }) // a hand on plastic
      } else if (e === 'insert') {
        this.hit({ hz: 2100, to: 1300, type: 'bandpass', q: 0.9, vol: 0.2, len: 0.13, rise: 0.05 })
        this.carry(0.1, 215, 140, 0.2, 0.05)
        this.hit({ at: 0.3, hz: 240, vol: 0.62, len: 0.08 })
        this.hit({ at: 0.31, hz: 950, type: 'bandpass', q: 1.3, vol: 0.44, len: 0.06 })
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
        this.hit({ hz: 150, vol: 0.9, len: 0.1 })
        this.hit({ at: 0.13, hz: 120, vol: 0.7, len: 0.13 })
        this.hit({ at: 0.3, hz: 95, vol: 0.4, len: 0.2 })
        this.hit({ at: 0.02, hz: 1700, type: 'bandpass', q: 1.1, vol: 0.3, len: 0.03 })
        // and the window goes down
        this.hit({ at: 0.95, hz: 420, to: 560, type: 'bandpass', q: 3, vol: 0.2, len: 1.5, rise: 0.12, flut: 61 })
      } else if (e === 'other') {
        this.hit({ hz: 620, type: 'bandpass', q: 1, vol: 0.12, len: 0.7, rise: 0.05, flut: 9 })
        this.hit({ at: 0.72, hz: 230, vol: 0.4, len: 0.45, rise: 0.04 })
      } else if (e === 'door') {
        this.hit({ hz: 160, vol: 0.45, len: 0.12 })
        this.hit({ at: 0.015, hz: 900, type: 'bandpass', vol: 0.12, len: 0.05 })
      } else if (e === 'drop') {
        // a coin, and then a can finds its way down
        this.hit({ hz: 3900, type: 'bandpass', q: 5, vol: 0.12, len: 0.05 })
        for (const [at, hz, vol] of [
          [0.5, 420, 0.3],
          [0.62, 700, 0.2],
          [0.76, 260, 0.42],
          [0.86, 520, 0.14],
        ])
          this.hit({ at, hz, type: 'bandpass', q: 1.2, vol, len: 0.09 })
      } else if (e === 'can') {
        this.hit({ hz: 1900, type: 'bandpass', q: 4, vol: 0.3, len: 0.05 })
        this.hit({ at: 1.7, hz: 2600, type: 'bandpass', q: 2, vol: 0.5, len: 0.035 })
        this.hit({ at: 1.73, hz: 5200, to: 3000, type: 'bandpass', q: 0.6, vol: 0.3, len: 0.24 })
        this.hit({ at: 3.1, hz: 760, type: 'bandpass', q: 2, vol: 0.4, len: 0.06 })
      } else if (e === 'spill') {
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
      else if (e === 'horn') this.horn(422, 0.26)
      else if (e === 'hornT') this.horn(262, 0.6)
      else if (e === 'wipe' || e === 'wipe dry')
        this.wipe(0.5 / (W.glass.pace || 0.7), e !== 'wipe', 1 + 1.1 * Math.min(1, pace / 25) + 3 * hard)
      else if (e === 'rest') this.hit({ hz: 170, vol: 0.3, len: 0.09 })
      else if (e.startsWith('pass')) {
        const R = e.endsWith('R'),
          T = e.endsWith('T')
        this.hit({
          hz: R ? 1500 : 800,
          to: R ? 420 : 380,
          type: 'bandpass',
          q: 0.8,
          vol: T ? 0.9 : R ? 0.16 : 0.45,
          len: R ? 0.34 : 0.6,
          rise: R ? 0.09 : 0.18,
        })
        // and what it drags along behind it
        if (road_wet > 0.1 && !R)
          this.hit({
            at: 0.06,
            hz: 3600,
            to: 1500,
            type: 'bandpass',
            q: 0.4,
            vol: (T ? 0.75 : 0.42) * road_wet,
            len: T ? 1.3 : 0.85,
            rise: 0.2,
          })
      }
    }
    if (inside && v * 3.6 > 105) {
      if (sim.t > this.next && this.beep < 9) {
        this.bell(1480, 0)
        this.bell(1175, 0.42)
        this.next = sim.t + 1.55
        this.beep++
      }
    } else if (v * 3.6 < 95 && !held) this.beep = 0
    sim.events.length = 0
  }
}
