// One tune for the car radio, the kind that was always on after midnight: electric piano, a round bass, a drum machine. It is
// played by this file and by nobody else. Rendered once, in the background, the first time somebody switches the radio on.
const BEAT = 60 / 84,
  SIX = BEAT / 4, // a sixteenth
  BARS = 32,
  hz = (m) => 440 * 2 ** ((m - 69) / 12)
// eight bars of harmony, twice a bar: the bass note, and what the right hand plays over it
const CHORDS = [
  [41, [57, 60, 64, 67]],
  [41, [57, 60, 64, 67]],
  [40, [56, 59, 62, 67]],
  [40, [56, 59, 62, 65]],
  [45, [55, 60, 64, 71]],
  [45, [55, 60, 64, 69]],
  [43, [53, 58, 62, 69]],
  [36, [52, 58, 62, 69]],
  [41, [52, 57, 60, 67]],
  [41, [55, 57, 60, 64]],
  [40, [55, 59, 62, 66]],
  [45, [55, 61, 64, 70]],
  [38, [53, 57, 60, 64]],
  [43, [53, 57, 59, 64]],
  [40, [57, 59, 62, 64]],
  [40, [56, 59, 62, 65]],
]
// the tune: bar, sixteenth, note, length
const TUNE = [
  [8, 6, 76, 2],
  [8, 8, 79, 3],
  [8, 12, 81, 5],
  [9, 2, 80, 3],
  [9, 6, 76, 7],
  [10, 4, 72, 2],
  [10, 6, 74, 2],
  [10, 8, 76, 7],
  [11, 0, 74, 4],
  [11, 6, 70, 3],
  [11, 10, 69, 6],
  [12, 6, 76, 2],
  [12, 8, 79, 3],
  [12, 12, 84, 5],
  [13, 2, 83, 3],
  [13, 6, 79, 2],
  [13, 8, 81, 6],
  [14, 2, 77, 3],
  [14, 6, 76, 3],
  [14, 10, 74, 2],
  [14, 12, 72, 3],
  [15, 0, 71, 6],
  [15, 8, 68, 7],
  [24, 4, 81, 3],
  [24, 8, 79, 2],
  [24, 10, 76, 6],
  [25, 2, 74, 3],
  [25, 6, 71, 7],
  [26, 0, 72, 3],
  [26, 4, 76, 3],
  [26, 8, 83, 7],
  [27, 2, 81, 4],
  [27, 8, 77, 3],
  [27, 12, 74, 5],
  [28, 4, 76, 2],
  [28, 6, 79, 2],
  [28, 8, 83, 5],
  [28, 14, 84, 2],
  [29, 0, 83, 5],
  [29, 6, 81, 2],
  [29, 8, 79, 5],
  [29, 14, 77, 2],
  [30, 0, 76, 7],
  [30, 8, 74, 2],
  [30, 10, 72, 2],
  [30, 12, 69, 5],
  [31, 2, 71, 11],
]

const RATE = 24000,
  TAIL = 3 // seconds a note may ring on
const tools = (C) => ({
  gain: (v, to) => {
    const n = C.createGain()
    n.gain.value = v
    n.connect(to)
    return n
  },
  filter: (type, f, q, to) => {
    const n = C.createBiquadFilter()
    n.type = type
    n.frequency.value = f
    n.Q.value = q
    n.connect(to)
    return n
  },
})

// Plays the bars from `first` up to `end`, dry. Three channels: what is heard, what goes to the room, and what goes to the echo.
// Two bars at a time, because all the notes of the tune in one piece take the browser ten times as long.
async function bars(first, end, rnd, noise) {
  const C = new OfflineAudioContext(3, Math.round(((end - first) * 4 * BEAT + TAIL) * RATE), RATE),
    { gain, filter } = tools(C),
    // when a sixteenth falls: the off ones a little late, and nobody plays like a clock
    when = (bar, n) => Math.max(0, ((bar - first) * 16 + n + (n % 2 ? 0.14 : 0)) * SIX + (rnd() - 0.5) * 0.006),
    desk = C.createChannelMerger(3)
  desk.connect(C.destination)
  const to = (i) => {
      const g = C.createGain()
      g.connect(desk, 0, i)
      return g
    },
    mix = to(0),
    room = to(1),
    echo = to(2),
    both = (v, wet) => {
      const g = gain(v, mix)
      g.connect(gain(wet, room))
      return g
    }

  // electric piano, the way that one synthesizer everybody had made it: one tone shaking another
  const keys = both(0.27, 0.5),
    piano = (t, m, len, vel) => {
      const f = hz(m),
        o = C.createOscillator(),
        a = gain(0, keys)
      o.frequency.value = f * (1 + (rnd() - 0.5) * 0.0016)
      for (const [r, deep, die] of [
        [1, 1.15 * vel, 0.9],
        [14, 0.16 * vel, 0.16],
      ]) {
        const q = C.createOscillator(),
          g = gain(0, o.frequency)
        q.frequency.value = f * r
        g.gain.setValueAtTime(f * r * deep, t)
        g.gain.exponentialRampToValueAtTime(0.5, t + die * 2.4)
        q.connect(g)
        q.start(t)
        q.stop(t + len + 0.7)
      }
      a.gain.setValueAtTime(0, t)
      a.gain.linearRampToValueAtTime(vel, t + 0.006)
      a.gain.setTargetAtTime(vel * 0.32, t + 0.006, 0.75)
      a.gain.setTargetAtTime(0, t + len, 0.09)
      o.connect(a)
      o.start(t)
      o.stop(t + len + 0.7)
    }
  // strings from a box, far back
  const strings = filter('lowpass', 950, 0.4, both(0.05, 0.9)),
    pad = (t, m, len) => {
      for (const c of [-9, 7]) {
        const o = C.createOscillator(),
          a = gain(0, strings)
        o.type = 'sawtooth'
        o.frequency.value = hz(m)
        o.detune.value = c
        a.gain.setValueAtTime(0, t)
        a.gain.linearRampToValueAtTime(1, t + 0.5)
        a.gain.setTargetAtTime(0, t + len - 0.1, 0.22)
        o.connect(a)
        o.start(t)
        o.stop(t + len + 1.2)
      }
    }
  const low = gain(0.27, mix),
    bass = (t, m, len, vel) => {
      const a = gain(0, low),
        q = filter('lowpass', 520, 2.2, a)
      q.frequency.setValueAtTime(780 * vel + 160, t)
      q.frequency.setTargetAtTime(230, t, 0.13)
      for (const [type, v, k] of [
        ['sawtooth', 0.34, 1],
        ['sine', 0.8, 1],
      ]) {
        const o = C.createOscillator()
        o.type = type
        o.frequency.value = hz(m) * k
        o.connect(gain(v, q))
        o.start(t)
        o.stop(t + len + 0.25)
      }
      a.gain.setValueAtTime(0, t)
      a.gain.linearRampToValueAtTime(vel, t + 0.008)
      a.gain.setTargetAtTime(0, t + len, 0.035)
    }
  // the voice on top
  const lead = both(0.17, 0.9)
  lead.connect(echo)
  const sing = (t, m, len, from) => {
    const o = C.createOscillator(),
      p = C.createOscillator(),
      a = gain(0, lead),
      q = filter('lowpass', 2100, 0.8, a),
      vib = C.createOscillator(),
      deep = C.createGain()
    o.type = 'triangle'
    p.type = 'square'
    vib.frequency.value = 5.2
    deep.gain.setValueAtTime(0, t)
    deep.gain.linearRampToValueAtTime(11, t + 0.5)
    vib.connect(deep)
    for (const [x, v] of [
      [o, 1],
      [p, 0.22],
    ]) {
      x.frequency.setValueAtTime(hz(from ?? m), t)
      x.frequency.setTargetAtTime(hz(m), t, 0.022)
      deep.connect(x.detune)
      x.connect(gain(v, q))
      x.start(t)
      x.stop(t + len + 0.5)
    }
    vib.start(t)
    vib.stop(t + len + 0.5)
    a.gain.setValueAtTime(0, t)
    a.gain.linearRampToValueAtTime(1, t + 0.03)
    a.gain.setTargetAtTime(0.62, t + 0.05, 0.3)
    a.gain.setTargetAtTime(0, t + len, 0.08)
  }
  // drums
  const hit = (t, type, f, q, v, die, to, len = die * 6) => {
    const s = C.createBufferSource(),
      a = gain(0, to)
    s.buffer = noise
    s.connect(filter(type, f, q, a))
    a.gain.setValueAtTime(v, t)
    a.gain.setTargetAtTime(0, t, die)
    s.start(t, rnd() * 1.4, Math.min(0.5, len))
  }
  const kick = (t, v) => {
      const o = C.createOscillator(),
        a = gain(0, mix)
      o.frequency.setValueAtTime(132, t)
      o.frequency.exponentialRampToValueAtTime(47, t + 0.09)
      a.gain.setValueAtTime(0.6 * v, t)
      a.gain.setTargetAtTime(0, t + 0.03, 0.075)
      o.connect(a)
      o.start(t)
      o.stop(t + 0.6)
      hit(t, 'bandpass', 2100, 0.7, 0.5 * v, 0.005, mix)
    },
    drum = both(1.5, 0.45),
    snare = (t, v) => {
      const o = C.createOscillator(),
        a = gain(0, drum)
      o.type = 'triangle'
      o.frequency.setValueAtTime(228, t)
      o.frequency.exponentialRampToValueAtTime(168, t + 0.06)
      a.gain.setValueAtTime(0.32 * v, t)
      a.gain.setTargetAtTime(0, t, 0.045)
      o.connect(a)
      o.start(t)
      o.stop(t + 0.4)
      hit(t, 'bandpass', 1900, 0.6, 0.5 * v, 0.055, drum)
      // the gate: a big room, and then somebody shuts the door
      const s = C.createBufferSource(),
        g = gain(0, mix)
      s.buffer = noise
      s.connect(filter('bandpass', 1150, 0.5, g))
      g.gain.setValueAtTime(0.34 * v, t + 0.012)
      g.gain.linearRampToValueAtTime(0.23 * v, t + 0.17)
      g.gain.linearRampToValueAtTime(0, t + 0.185)
      s.start(t, 0.3, 0.2)
    },
    hat = (t, v, open) => hit(t, 'highpass', 5600, 0.7, 0.42 * v, open ? 0.075 : 0.019, mix),
    rim = (t, v) => hit(t, 'bandpass', 2600, 5, 0.75 * v, 0.011, drum)

  for (let bar = first; bar < end; bar++) {
    const part = Math.floor(bar / 8), // easy, with the tune, easy, with the tune
      full = part % 2 === 1,
      half = (h) => CHORDS[((bar % 8) * 2 + h) % CHORDS.length],
      last = bar % 8 === 7
    // piano: one long, one short, and one that is already in the next bar
    for (const [n, h, len, vel] of [
      [0, 0, 5.2, 0.82],
      [6, 0, 1.6, 0.5],
      [8, 1, bar % 2 ? 6.5 : 4, 0.72],
      ...(bar % 4 === 3 ? [[14, 1, 1.6, 0.46]] : bar % 4 === 1 ? [[13, 1, 1.2, 0.36]] : []),
    ])
      half(h)[1].forEach((m, i) => piano(when(bar, n) + i * 0.009, m, len * SIX, vel * (0.82 + 0.2 * rnd()) * (i === 3 ? 1.1 : 0.9)))
    if (full || part === 2)
      for (const h of [0, 1])
        half(h)[1]
          .slice(1)
          .forEach((m) => pad(when(bar, h * 8), m, 8 * SIX))
    // bass
    for (const [n, h, up, len, vel] of [
      [0, 0, 0, 2.6, 1],
      [3, 0, 0, 1, 0.6],
      [6, 0, bar % 2 ? 7 : 12, 1.5, 0.66],
      [8, 1, 0, 2.6, 0.95],
      [11, 1, 0, 1, 0.55],
      ...(part > 0 ? [[14, 1, 12, 1, 0.6]] : []),
      ...(last ? [[15, 1, 7, 0.8, 0.5]] : []),
    ])
      bass(when(bar, n), half(h)[0] + up, len * SIX, vel)
    // the machine
    for (const n of bar % 2 ? [0, 7, 10] : [0, 10]) kick(when(bar, n), n ? 0.76 : 1)
    for (const n of [4, 12]) full || part === 2 ? snare(when(bar, n), 0.9) : rim(when(bar, n), 0.8)
    if (last && full) for (const n of [13, 14, 15]) snare(when(bar, n), 0.3 + 0.14 * (n - 12))
    for (let n = 0; n < 16; n++)
      if (n % 2 === 0 || rnd() < 0.3) hat(when(bar, n), (n % 4 === 2 ? 1 : 0.55) * (0.7 + 0.5 * rnd()), n === 14 && bar % 2)
  }
  TUNE.forEach(([bar, n, m, len], i) => {
    if (bar < first || bar >= end) return
    const p = TUNE[i - 1]
    sing(when(bar, n), m, len * SIX, p && p[0] * 16 + p[1] + p[3] >= bar * 16 + n - 1 ? p[2] : undefined)
  })
  return C.startRendering()
}

export async function track() {
  let seed = 84
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    long = Math.round(BARS * 4 * BEAT * RATE),
    tail = TAIL * RATE,
    dry = new AudioBuffer({ numberOfChannels: 3, length: long + tail * 2, sampleRate: RATE }),
    noise = new AudioBuffer({ length: RATE * 2, sampleRate: RATE }),
    d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1
  for (let b = 0; b < BARS; b += 2) {
    const part = await bars(b, b + 2, rnd, noise),
      at = Math.round(b * 4 * BEAT * RATE)
    for (let k = 0; k < 3; k++) {
      const from = part.getChannelData(k),
        to = dry.getChannelData(k)
      for (let i = 0; i < from.length; i++) to[at + i] += from[i]
    }
  }
  // then a room, an echo three sixteenths behind, and on to a tired cassette: a little drive, not much treble, a motor that wavers
  const C = new OfflineAudioContext(1, long + tail, RATE),
    { gain, filter } = tools(C),
    out = C.createWaveShaper(),
    wow = C.createDelay(0.05),
    source = C.createBufferSource(),
    split = C.createChannelSplitter(3)
  out.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.5) * 0.82)
  out.connect(filter('lowpass', 6400, 0.5, C.destination))
  wow.delayTime.value = 0.015
  for (const [f, a] of [
    [0.42, 0.0009],
    [5.1, 0.00007],
  ]) {
    const o = C.createOscillator()
    o.frequency.value = f
    o.connect(gain(a, wow.delayTime))
    o.start()
  }
  wow.connect(out)
  const mix = gain(0.62, wow),
    room = C.createConvolver(),
    ir = C.createBuffer(1, RATE * 1.6, RATE),
    e = ir.getChannelData(0),
    echo = C.createDelay(1)
  for (let i = 0; i < e.length; i++) e[i] = (rnd() * 2 - 1) * (1 - i / e.length) ** 3
  room.buffer = ir
  room.connect(gain(0.16, mix))
  echo.delayTime.value = SIX * 3
  echo.connect(gain(0.36, echo))
  echo.connect(gain(0.32, mix))
  source.buffer = dry
  source.connect(split)
  split.connect(mix, 0)
  split.connect(room, 1)
  split.connect(echo, 2)
  source.start()

  const a = (await C.startRendering()).getChannelData(0),
    loop = new AudioBuffer({ length: long, sampleRate: RATE }),
    l = loop.getChannelData(0)
  // what still rings at the end rings on over the beginning, so that it can go round for ever
  l.set(a.subarray(0, long))
  for (let i = 0; i < tail; i++) l[i] += a[long + i]
  return loop
}
