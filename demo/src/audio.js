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
    set(this.hum.gain, sim.parked && inside ? 0.018 : 0, 0.3)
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
    // tyres complain before they let go, and howl once they have
    const slide = held ? 0 : Math.max(0, Math.min(1, (sim.slip - 0.72) / 0.75)) * Math.min(1, Math.abs(me.v) / 9)
    set(this.sq.gain, slide * 0.055, 0.06)
    set(this.sqF.frequency, 1120 - 260 * slide, 0.1)
    set(this.grind.gain, sim.rub > 0 && !held ? Math.min(0.3, Math.abs(me.v) * 0.012) : 0, 0.04)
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
      else if (e === 'wind' || e === 'play' || e === 'held') this.clunk(e === 'held' ? 0.6 : 0.9)
      else if (e === 'horn') this.horn(422, 0.26)
      else if (e === 'hornT') this.horn(262, 0.6)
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
