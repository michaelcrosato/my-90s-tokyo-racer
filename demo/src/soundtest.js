import * as THREE from 'three/webgpu'
import { makeRoads } from './roads.js'
import { Sim, TABLE } from './sim.js'
import { Sound } from './audio.js'
import { Night } from './night.js'
import { Attract } from './attract.js'
import { MACHINES } from './gecam/machines.js'
// no recorder at all, for measuring: 1 is 20 pascal at the microphone, which is 120 dB
const REAL = { ...MACHINES }
const BARE = {
  mic: { noise: -60, pattern: 0.6, shadow: -9, lowCut: 2, highCut: 22000, presence: 0, clip: 180, windSize: 1, windScreen: 60, stereo: 48 },
  agc: { lo: 94, hi: 94, target: -26, attack: 1, hold: 1, release: 1 },
  medium: { ...MACHINES.ears.medium, lo: 2, hi: 22000 },
  motor: MACHINES.ears.motor,
}
// drives for a while with no picture at all and returns what the microphone heard
window.hear = async (secs, o = {}) => {
  const sr = 48000,
    C = new OfflineAudioContext(2, secs * sr, sr),
    v = (n) => ({ value: n }),
    sh = {
      u: {
        cnt: v(new THREE.Vector4()),
        cr: v(new THREE.Vector3()),
        cu: v(new THREE.Vector3()),
        cf: v(new THREE.Vector3()),
        camS: v(0),
        camTun: v(0),
        time: v(0),
        day: v(0),
        road: v(new THREE.Vector4()),
        gauge: v(new THREE.Vector4()),
        wild: v(0),
        ...Object.fromEntries(['sun', 'eup', 'eface', 'sig'].map((k) => [k, v(new THREE.Vector4())])),
      },
    }
  const sim = new Sim(makeRoads(), new Float32Array(8 * TABLE * 4), sh)
  if (o.view) sim.view = o.view
  if (o.s) sim.jump(o.s)
  if (o.v) sim.me.v = o.v
  // o.rain: 'rain', or 'change' with o.seed; o.wipe: how the wipers are set
  if (o.rain) Object.assign(sim.weather, { mode: o.rain, seed: o.seed ?? 1 })
  if (o.wipe) sim.weather.glass.mode = o.wipe
  sim.weather.settle(0)
  if (o.setup) {
    sim.events.length = 0
    o.setup({ sim, rec: {}, advance: (d) => sim.step(d) })
    if (!o.keep) sim.events.length = 0
  }
  // o.bare: the pressure at the microphone instead of what is on the tape
  for (const k in REAL) MACHINES[k] = o.bare ? BARE : REAL[k]
  // o.plain: without the studio, as in a browser that doesn't have it
  if (o.plain) Object.defineProperty(C, 'audioWorklet', { value: null })
  const snd = new Sound(C),
    log = [],
    rec = { search: 0 },
    // o.garage: the whole beginning, with the key turned after so many seconds. o.clip: one of the scenes of attract.js
    none = () => {},
    D = { sim, net: sim.net, rec, panel: { put: none, press: none }, roll: none },
    night = (o.garage || o.clip) && new Night(D)
  D.night = night
  night?.park?.()
  let demo = null
  if (o.clip) {
    rec.use = (device) => (o.device = device)
    // the dashboard does what the scene wants of it, and sounds like it
    const say = (e) => sim.events.push(e)
    let open = null
    D.dash = {
      set: { music: 0 },
      focus: () => say(open ? 'slide' : 'tick'),
      turn: () => say(open ? 'page' : 'notch'),
      press: (n) => {
        const was = open
        open = /map|eject/.test(n) ? n : null
        for (const e of n === 'map' ? ['unfold'] : n === 'eject' ? ['eject', 'page'] : was === 'eject' ? ['page', 'insert'] : ['click'])
          say(e)
      },
      tap: () => say('tap'),
      clear: () => (open = null),
      wake: none,
      words: () => [],
    }
    D.dash.apply = function () {
      rec.use(this.set.cam || 'tape')
      if (this.set.sky) sim.weather.turn(this.set.sky)
      if (this.set.wipe) sim.weather.glass.mode = this.set.wipe
    }
    demo = new Attract(D, { others: () => false, close: none, changed: none })
    demo.play(o.clip)
  }
  if (o.radio) await snd.radio()
  if (demo) await snd.lot()
  await snd.opened
  await snd.studio?.all()
  // o.device, and how loud o.radio is: always the same, or by the time
  const now = (v) => (typeof v === 'function' ? v(C.currentTime) : v),
    // o.events: what happened in a film of the same scene, as tools/film.mjs wrote it down, instead of what happens here
    list = o.events && [...o.events],
    // o.at: things to do later on, as in { at: [[16, (night) => night.hold(true)]] }
    later = [...(o.at || [])]
  const step = o.dt || 1 / 60,
    track = [], // what the car did meanwhile, picture by picture
    took = [] // how long the page's own thread was busy with it, ms
  const tick = () => {
    if (o.drive) Object.assign(sim.input, o.drive(sim.t))
    while (later.length && later[0][0] <= C.currentTime) later.shift()[1](night, sim)
    if (night) {
      if (!demo && night.state === 'garage' && C.currentTime > o.garage) night.key()
      demo?.step(step)
      night.step(step)
      const view = demo && night.state === 'drive' ? D.dash.set.view : 'inside'
      if (view && view !== sim.view) sim.film(view, night.state !== 'drive')
    } else sim.step(step)
    if (list) {
      sim.events.length = 0
      while (list.length && list[0][0] <= C.currentTime) sim.events.push(list.shift()[1])
    }
    for (const e of sim.events) log.push([+C.currentTime.toFixed(2), e])
    track.push([C.currentTime, sim.rpm, sim.gas, sim.me.v, sim.drive.gear, sim.drive.shifting, sim.slip])
    const t0 = performance.now()
    snd.update(sim, now(o.device) || 'tape', {
      car: o.car ?? 1,
      music: Number(now(o.radio) || 0),
      // o.wind: how much the tape is wound on, by the time, for the cuts of a film
      wind: Math.max(Number(now(o.wind) || 0), night?.state === 'wind' ? rec.search : sim.yard.quick * 0.8),
      held: night?.state === 'held',
    })
    took.push(performance.now() - t0)
  }
  tick()
  await snd.studio?.meet()
  for (let t = step; t < secs - 0.02; t += step)
    C.suspend(t).then(async () => {
      tick()
      await snd.studio?.meet() // (it renders faster than it plays, and the numbers of this picture have to be there first)
      C.resume()
    })
  const b = await C.startRendering(),
    sides = [b.getChannelData(0), b.getChannelData(1)],
    i16 = new Int16Array(b.length * 2)
  took.sort((a, b) => a - b)
  let peak = 0
  for (let i = 0; i < b.length; i++)
    for (let k = 0; k < 2; k++) {
      peak = Math.max(peak, Math.abs(sides[k][i]))
      i16[i * 2 + k] = Math.max(-1, Math.min(1, sides[k][i])) * 32767
    }
  let s = ''
  const u8 = new Uint8Array(i16.buffer)
  for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768))
  return {
    peak,
    log,
    pcm: btoa(s),
    rpm: sim.rpm,
    v: sim.me.v,
    track,
    took: { mid: took[took.length >> 1], high: took[Math.floor(took.length * 0.99)] },
    how: snd.studio ? 'studio' : 'plain',
  }
}
// the tune alone, as it leaves the studio
window.tune = async () => {
  const { track } = await import('./radio.js'),
    t = performance.now(),
    b = await track(),
    d = b.getChannelData(0)
  let peak = 0,
    e = 0
  for (const v of d) {
    peak = Math.max(peak, Math.abs(v))
    e += v * v
  }
  const i16 = Int16Array.from(d, (v) => Math.max(-1, Math.min(1, v)) * 32767),
    u8 = new Uint8Array(i16.buffer)
  let s = ''
  for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768))
  return { peak, rms: Math.sqrt(e / d.length), secs: b.duration, took: performance.now() - t, rate: b.sampleRate, pcm: btoa(s) }
}
