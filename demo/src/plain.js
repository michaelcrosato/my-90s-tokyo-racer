// A browser that has no thread of its own for sound, or doesn't let a page use it, still has a car that can be heard: with a loop for an
// engine and noise for the road, out of the nodes every browser has, recorded by one small microphone with a level control that pumps, not
// much bass, not much treble, tape hiss. That is how all of it was made until 2026-12-30. Now it is studio.js, and this is what is left
// when that can't be had.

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

export class Plain {
  // S: whoever has the context, the noise, and what is made with nodes in any case
  constructor(S) {
    const { c: C, g, f, nb } = S,
      loop = (to) => S.loop(nb, to),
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
    const direct = (this.direct = g(0, S.heard)),
      taped = (this.taped = g(1, S.heard)),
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
    const lp = f('lowpass', 6200, 0.6, taped),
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
    const bus = g(1, mic)
    bus.connect(rev)
    for (const from of [S.near, S.far]) from.connect(bus)
    S.set.connect(mic)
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
    // gravel gets everywhere
    this.gravel = g(0, bus)
    loop(f('bandpass', 2200, 0.45, this.gravel))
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
    // rain: single drops, and all of them together
    this.drip = g(0, bus)
    S.loop(taps(C, 46), this.drip)
    this.pour = g(0, bus)
    this.pourF = f('lowpass', 3000, 0.5, this.pour)
    const drum = f('peaking', 340, 0.7, this.pourF) // the sheet over your head
    drum.gain.value = 6
    S.loop(taps(C, 1500), drum)
    // an engine that isn't yours, at the parking area
    this.other = g(0, bus)
    this.otherF = f('lowpass', 700, 0.7, this.other)
    this.others = S.loop(this.fire.buffer, this.otherF)
  }
  // o: what audio.js has found out about this picture. It turns up the sum as well: how loud everything is belongs to the nodes it has.
  update(sim, { device, inside, held, v, pace, runs, rpm, gas, blow, hard, wet, slide, share }) {
    const now = this.fire.context.currentTime,
      set = (p, v, k = 0.05) => p.setTargetAtTime(v, now, k),
      { me, on } = sim,
      { ear } = sim.yard
    set(this.hiss.gain, 0.01 * share)
    set(this.taped.gain, device === 'none' ? 0 : 0.42, 0.05)
    set(this.direct.gain, device === 'none' ? 1 : 0, 0.05)
    set(this.whirr.gain, device === 'film' ? 0.1 * share : 0, 0.05)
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
    // the faster the car, the harder the drops hit the glass
    set(this.drip.gain, 0.62 * Math.min(1, hard * 3) * (1 - 0.45 * hard), 0.05)
    set(this.pour.gain, hard ** 1.4 * (0.34 + pace * 0.0055), 0.05)
    set(this.pourF.frequency, 1100 + 1500 * hard + pace * 32, 0.1)
    // tyres complain before they let go, and howl once they have
    set(this.sq.gain, slide * 0.055 * (1 - 0.86 * wet), 0.06)
    set(this.sqF.frequency, 1120 - 260 * slide, 0.1)
    set(this.grind.gain, sim.rub > 0 && !held ? Math.min(0.3, Math.abs(me.v) * 0.012) : 0, 0.04)
    set(this.gravel.gain, held || !inside ? 0 : on.gravel * Math.min(0.5, pace * 0.035), 0.04)
    set(this.other.gain, held ? 0 : ear.idle * (0.05 + 0.00003 * ear.revs), 0.08)
    set(this.others.playbackRate, Math.max(700, ear.revs) / 3000, 0.05)
    set(this.otherF.frequency, 260 + ear.revs * 0.22, 0.05)
  }
}
