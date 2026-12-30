import { createEngineCore } from './gecam/engine-core.js'
import { MACHINES } from './gecam/machines.js'
import { createRecorderCore } from './gecam/recorder-core.js'
import { createStudioCore, LAYOUT } from './gecam/studio-core.js'
import SOUNDS from './sounds/sounds.json'

// The studio stands on the browser's own thread for sound (gecam/studio-core.js): it computes the engines, puts every sound at its place
// round the microphone, adds what walls and tunnels throw back, and hands the sum to the recorder with its level control and its tape.
// This is the desk in front of it. With every picture it says who is where and how loud. Loudness is in pascal, as it is out there:
// 1 Pa is 94 dB, your engine with the foot down comes to 90 dB inside, a switch on the dashboard to 60. That is what a level control
// needs to know to do what it does.
const { HEAD, ECHO, SOUND, ENGINE } = LAYOUT,
  AIR = 343, // metres a second
  RATE = 32000, // what a recording is kept at
  RAD = Math.PI / 180,
  clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const amp = (db) => 10 ** (db / 20)
// how dull something gets on its way through the body of a car: the note above which there is hardly anything left of it
export const dull = (shut) => 20000 * 0.021 ** shut
// and on its way through the air
const haze = (r) => clamp(40000 / Math.sqrt(r), 400, 20000)

// What runs over there, as a text: a page that is a single file has nothing else to load it from. All three are functions that need
// nothing from outside. It also looks at the clock: which part of the time there is does it need?
const source = () => `const __name = (f) => f
const engine = (${createEngineCore})
const recorder = (${createRecorderCore})
const studio = (${createStudioCore})
registerProcessor('night-tape', class extends AudioWorkletProcessor {
  constructor() {
    super()
    const s = (this.s = studio(sampleRate, recorder, engine))
    this.n = this.ms = 0
    this.port.onmessage = ({ data }) => {
      for (const m of data) m.sync ? this.port.postMessage(m) : s.mail(m)
    }
  }
  process(i, [o]) {
    const t = Date.now()
    this.s.process(o[0], o[1], i[0], i[1])
    this.ms += Date.now() - t
    if (++this.n === 1500) {
      this.port.postMessage({ load: (this.ms * sampleRate) / (this.n * 128000) })
      this.n = this.ms = 0
    }
    return true
  }
})`

// where the pieces of a recording lie in its file (tools/sounds.mjs has put them there)
const places = ({ whole, loop, takes }) => {
  if (loop) return { loop: whole ? loop : [0.1, 0.1 + loop[1] - loop[0] - loop[2]] }
  let at = 0
  return {
    takes: takes.map(([a, b]) => {
      if (whole) return [a, b]
      at += b - a + 0.06
      return [at - (b - a + 0.06), at - 0.06]
    }),
  }
}

export class Studio {
  constructor(C) {
    Object.assign(this, { c: C, mails: [], along: [], ids: 0, n: 0, clips: {}, loops: {}, motors: {}, last: {}, load: 0, device: '' })
    this.mic = MACHINES.tape.mic
    this.turn = 0
    this.reach = 8
    this.rows = [[], [], []] // echoes, sounds and engines of this picture
  }
  // First as a data: address, which also works from a file and in a page that is locked in. Where that is forbidden, as a blob.
  // fell: what to do if it falls over later on.
  async open(fell) {
    const C = this.c,
      code = source()
    try {
      await C.audioWorklet.addModule('data:text/javascript;charset=utf-8,' + encodeURIComponent(code))
    } catch {
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
      try {
        await C.audioWorklet.addModule(url)
      } finally {
        URL.revokeObjectURL(url)
      }
    }
    // two ways in for what the page makes itself: in the car, and out there
    const node = (this.node = new AudioWorkletNode(C, 'night-tape', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2] }))
    node.port.onmessage = ({ data }) => {
      if (data.sync) return this.met?.()
      // every four seconds: how much of the time there is it needs. A machine that can't keep up stutters, and then less is more.
      this.load = data.load
      this.late = data.load > 0.92 ? (this.late || 0) + 1 : 0
      if (this.late > 2) fell()
    }
    node.onprocessorerror = fell
    return node
  }
  // A sound that is rendered faster than it plays: here one waits until everything has arrived over there.
  meet() {
    return new Promise((met) => {
      this.met = met
      this.node.port.postMessage([{ sync: 1 }])
    })
  }

  // ---------------------------------------------------------------- recordings
  // The first time one is asked for it isn't there yet. One after the other they are unpacked, so that nothing ever waits for them.
  clip(name) {
    const c = this.clips[name]
    if (c) return c.buf ? c : null
    const o = (this.clips[name] = { ...SOUNDS[name], ...places(SOUNDS[name]) })
    this.ready = (this.ready || Promise.resolve()).then(() => this.unpack(name, o)).catch(() => {})
    return null
  }
  all(first = []) {
    for (const name of [...first, ...Object.keys(SOUNDS)]) this.clip(name)
    return this.ready
  }
  async unpack(name, o) {
    const { default: text } = await import(`./sounds/${name.replaceAll(' ', '-')}.opus`),
      bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0)),
      d = (await new OfflineAudioContext(1, 1, RATE).decodeAudioData(bytes.buffer)).getChannelData(0),
      x = new Int16Array(d.length + 8) // four zeros before it and four after it, for whoever reads between two samples
    for (let i = 0; i < d.length; i++) x[i + 4] = clamp(d[i], -1, 1) * 32767
    this.mails.push({ buf: (o.buf = ++this.ids), x, rate: RATE })
    this.along.push(x.buffer)
  }

  // ---------------------------------------------------------------- where things are
  // x to the right of the microphone, y above it, z ahead of the car, in metres: how much of it each of its two capsules gets, and how
  // much treble is left of what comes from behind. The microphone sits on the camera and looks where it looks (`turn`).
  hears(x, y, z, gain) {
    const { pattern: p, stereo, shadow } = this.mic,
      r = Math.hypot(x, y, z) || 1e-3,
      cos = Math.cos(this.turn),
      sin = Math.sin(this.turn),
      front = (z * cos + x * sin) / r,
      c = front * Math.cos(stereo * RAD),
      s = ((x * cos - z * sin) / r) * Math.sin(stereo * RAD)
    return [gain * Math.abs(p + (1 - p) * (c - s)), gain * Math.abs(p + (1 - p) * (c + s)), amp((shadow * (1 - front)) / 2)]
  }
  // the numbers of one way from a sound to the microphone. loss: dB on the way, hz: the note above which it gets lost, room: how much of
  // it the place gets to throw back. Whatever is farther away than the place reaches (`reach`, metres) gives it less and less.
  way({ x = 0, y = 0, z = 1, size = 0.5, loss = 0, hz = 20000, gain = 1, room = 1 }) {
    const r = Math.max(size, Math.hypot(x, y, z)),
      g = gain * amp(-loss),
      [left, right, hi] = this.hears(x, y, z, g / r)
    return { left, right, hz: Math.min(hz, haze(r)), hi, room: g * room * Math.min(1, this.reach / r), late: r / AIR }
  }

  // ---------------------------------------------------------------- what plays
  // One recording, once. Says whether it could: then nobody has to make it up. take: which one, or any but the last.
  shot(name, o = {}) {
    const c = this.clip(name)
    if (!c) return false
    let k = o.take ?? Math.floor(Math.random() * c.takes.length)
    if (o.take === undefined && k === this.last[name] && c.takes.length > 1) k = (k + 1) % c.takes.length
    this.last[name] = k
    const id = ++this.ids,
      [from, to] = c.takes[k % c.takes.length],
      w = this.way({ ...o, gain: c.pa * (o.gain ?? 1) })
    this.mails.push({ start: { id, buf: c.buf, from: from * RATE, to: to * RATE, wait: o.wait || 0, small: o.small } })
    this.rows[1].push([id, w.left, w.right, w.hz, w.hi, o.rate ?? 1, w.room, 0])
    return true
  }
  // One that goes round for as long as somebody asks for it. Without a place (`bed`) it is all around, and each side reads somewhere
  // else in it, which nobody can hear the end of.
  loop(key, name, o) {
    let v = this.loops[key]
    if (!v) {
      if (!(o.gain > 3e-4)) return
      const c = this.clip(name)
      if (!c) return
      const [a, b] = c.loop
      v = this.loops[key] = { id: ++this.ids, c, quiet: 0 }
      this.mails.push({
        start: {
          id: v.id,
          buf: c.buf,
          from: (a + (b - a) * 0.9 * Math.random()) * RATE,
          to: b * RATE,
          loop: [a * RATE, b * RATE],
          fade: o.bed ? 0.6 : 0.05,
          wander: o.bed && b - a > 4 ? [4, 9] : undefined,
          small: o.small,
        },
      })
    }
    v.seen = this.n
    v.quiet = o.gain > 3e-4 ? 0 : v.quiet + 1
    const gain = v.c.pa * o.gain,
      w = o.bed ? { left: gain, right: gain, hz: o.hz ?? 20000, hi: 1, room: 0 } : this.way({ ...o, gain })
    this.rows[1].push([v.id, w.left, w.right, w.hz, w.hi, o.rate ?? 1, w.room, 0])
  }
  // An engine, for as long as somebody asks for it. spec: gecam/engines.js; name: what is in it, for a new one is needed if that changes
  // ('tyres' is taken: the studio keeps the tyres of the others under it); seed: two of the same kind don't quite sound alike.
  // ways: from the exhaust and from the engine itself. far: played from a few short turns of the same engine, which costs next to
  // nothing; it has one way only, and `pace`, how fast it goes away.
  motor(key, { name, spec, seed, far = false, tyre = false, speed, load = 0, air = 0, ways, pace = 0 }) {
    let m = this.motors[key]
    if (m && m.name !== name) {
      this.mails.push({ stop: m.id, fade: 0.15 })
      m = null
    }
    if (!m) {
      m = this.motors[key] = { id: ++this.ids, name }
      this.mails.push({ engine: { id: m.id, key: name, spec, seed: seed ?? (m.id % 89) + 1, far, tyre } })
    }
    m.seen = this.n
    const port = ({ left, right, hz, hi, room, late }) => [left, right, hz, hi, room, late]
    this.rows[2].push([m.id, speed, load, air, ...port(ways[0]), ...port(ways[1] || ways[0]), pace / AIR])
  }
  // the front wheels are on a joint
  knock(key, hard) {
    const m = this.motors[key]
    if (m) this.mails.push({ knock: m.id, hard })
  }
  // somebody knocks against the camera
  bump(hard) {
    if (this.device !== 'ears') this.mails.push({ bump: hard })
  }
  // a wall that answers: how far away, and on which side
  wall(side, d) {
    const far = 2 * d
    if (!(far > 1.5 && far < 160)) return
    const [left, right] = this.hears(side, 0, 0, 0.7 / far)
    this.rows[0].push([far / AIR, left, right, clamp(26000 / Math.sqrt(far), 700, 12000)])
  }
  // what records it: tape, film or ears
  use(device) {
    if (device === this.device) return
    this.device = device
    this.mic = MACHINES[device].mic
    this.mails.push({ machine: device, spec: MACHINES[device] })
  }

  // Off it goes. t60: for how long low, middle and high notes linger in this place, size: how far they fly from wall to wall, level: how
  // loud that is. cabin: 1 in a shut car, whose sheet metal hums along. cut: the world is another one from here on.
  send({ t60 = [0.3, 0.3, 0.2], size = 5, level = 0.02, cabin = 1, cut = false }) {
    for (const [key, v] of Object.entries(this.loops))
      if (v.seen !== this.n || v.quiet > 90) {
        this.mails.push({ stop: v.id, fade: 0.3 })
        delete this.loops[key]
      }
    for (const [key, m] of Object.entries(this.motors))
      if (m.seen !== this.n) {
        this.mails.push({ stop: m.id, fade: 0.25 })
        delete this.motors[key]
      }
    this.n++
    const [e, s, m] = this.rows,
      f = new Float32Array(HEAD + e.length * ECHO + s.length * SOUND + m.length * ENGINE)
    f.set([e.length, s.length, m.length, cut ? 1 : 0, 0, 0, 1, 0, 0.12, ...t60, size, level, cabin, 1, 1, 0, 0, 0])
    let at = HEAD
    for (const rows of this.rows)
      for (const row of rows) {
        f.set(row, at)
        at += row.length
      }
    // one number that is none would go round in there for as long as the page lives
    for (let i = 0; i < f.length; i++) if (!Number.isFinite(f[i])) f[i] = 0
    this.mails.push({ step: f })
    this.along.push(f.buffer)
    this.node.port.postMessage(this.mails, this.along)
    this.rows = [[], [], []]
    this.mails = []
    this.along = []
  }
}
