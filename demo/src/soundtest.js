import * as THREE from 'three/webgpu'
import { makeRoads } from './roads.js'
import { Sim } from './sim.js'
import { Sound } from './audio.js'
import { Night } from './night.js'
// drives for a while with no picture at all and returns what the microphone heard
window.hear = async (secs, o = {}) => {
  const sr = 44100,
    C = new OfflineAudioContext(1, secs * sr, sr),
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
        road: v(new THREE.Vector4()),
        gauge: v(new THREE.Vector4()),
      },
    }
  const sim = new Sim(makeRoads(), new Float32Array(8 * 64 * 4), sh)
  if (o.view) sim.view = o.view
  if (o.s) sim.jump(o.s)
  if (o.v) sim.me.v = o.v
  if (o.setup) {
    sim.events.length = 0
    o.setup({ sim, rec: {}, advance: (d) => sim.step(d) })
    if (!o.keep) sim.events.length = 0
  }
  const snd = new Sound(C),
    log = [],
    rec = { search: 0 },
    // o.garage: the whole beginning, with the key turned after so many seconds
    night = o.garage && new Night({ sim, rec, panel: { put() {} }, roll() {} })
  night?.park?.()
  if (o.radio) await snd.radio()
  const step = o.dt || 1 / 60
  const tick = () => {
    if (o.drive) Object.assign(sim.input, o.drive(sim.t))
    if (night) {
      if (night.state === 'garage' && C.currentTime > o.garage) night.key()
      night.step(step)
    } else sim.step(step)
    for (const e of sim.events) log.push([+C.currentTime.toFixed(2), e])
    snd.update(sim, o.device || 'tape', { car: o.car ?? 1, music: o.radio ? 1 : 0, wind: night?.state === 'wind' ? rec.search : 0 })
  }
  tick()
  for (let t = step; t < secs - 0.02; t += step)
    C.suspend(t).then(() => {
      tick()
      C.resume()
    })
  const b = await C.startRendering(),
    d = b.getChannelData(0),
    i16 = new Int16Array(d.length)
  let peak = 0
  for (let i = 0; i < d.length; i++) {
    peak = Math.max(peak, Math.abs(d[i]))
    i16[i] = Math.max(-1, Math.min(1, d[i])) * 32767
  }
  let s = ''
  const u8 = new Uint8Array(i16.buffer)
  for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768))
  return { peak, log, pcm: btoa(s), rpm: sim.rpm, v: sim.me.v }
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
