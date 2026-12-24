import * as THREE from 'three/webgpu'
import { makePath } from './path.js'
import { makeAtlas } from './atlas.js'
import { makeWorld } from './world.js'
import { makeShading, noiseTexture } from './shade.js'
import { coupe, sedan, truck } from './cars.js'
import { cabin, steering, HUB, TILT } from './cabin.js'
import { Sim, SLOTS, NOBODY } from './sim.js'
import { Recorder } from './camera.js'

export async function start(canvas, opt = {}) {
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', forceWebGL: false })
  await renderer.init()
  if (!renderer.backend.isWebGPUBackend) throw new Error('no-webgpu')
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.sortObjects = false
  renderer.setPixelRatio(1)
  const path = makePath(),
    world = makeWorld(path),
    atlas = await makeAtlas(),
    dyn = new Float32Array(8 * 64 * 4),
    dynTex = new THREE.DataTexture(dyn, 8, 64, THREE.RGBAFormat, THREE.FloatType)
  dynTex.needsUpdate = true
  const sh = makeShading({
      lampTex: world.lampTex,
      cellTex: world.cellTex,
      nLamps: world.nLamps,
      dynTex,
      atlasTex: atlas,
      noiseTex: noiseTexture(),
      L: path.L,
    }),
    scene = new THREE.Scene(),
    add = (g, m, o = {}) => {
      const q = new THREE.Mesh(g, m)
      q.matrixAutoUpdate = false
      Object.assign(q, o)
      scene.add(q)
      return q
    }
  // the cabin is drawn first, so it hides what lies behind it before that costs anything
  const [cab, rear] = cabin(),
    st = steering(),
    wheelGeo = st,
    wheelBase = { p: st.attributes.position.array.slice(), n: st.attributes.normal.array.slice() }
  add(cab, sh.cabin, { frustumCulled: false })
  const back = add(rear, sh.cabin, { frustumCulled: false })
  add(wheelGeo, sh.cabin, { frustumCulled: false })
  const turnWheel = (a) => {
    const ca = Math.cos(a),
      sa = Math.sin(a),
      ct = Math.cos(TILT),
      stt = Math.sin(TILT),
      P = wheelGeo.attributes.position,
      N = wheelGeo.attributes.normal,
      f = (src, dst, off) => {
        for (let i = 0; i < src.length; i += 3) {
          const x = src[i] * ca - src[i + 1] * sa,
            y = src[i] * sa + src[i + 1] * ca,
            z = src[i + 2]
          dst[i] = x + (off ? HUB[0] : 0)
          dst[i + 1] = y * ct - z * -stt + (off ? HUB[1] : 0)
          dst[i + 2] = -y * stt + z * ct + (off ? HUB[2] : 0)
        }
      }
    f(wheelBase.p, P.array, true)
    f(wheelBase.n, N.array, false)
    P.needsUpdate = N.needsUpdate = true
  }
  // the plain models of a kind are drawn together, the detailed ones each by itself, and only while there is somebody for it
  const close = []
  for (const [geo, [first, count]] of [
    [coupe(), SLOTS.coupe],
    [sedan(true), SLOTS.sedan],
    [truck(true), SLOTS.truck],
  ])
    for (let slot = first; slot < first + count; slot++) close.push([add(geo, sh.cars(slot), { frustumCulled: false, count: 1 }), slot])
  add(sedan(false), sh.cars(SLOTS.sedanFar[0]), { frustumCulled: false, count: SLOTS.sedanFar[1] })
  add(truck(false), sh.cars(SLOTS.truckFar[0]), { frustumCulled: false, count: SLOTS.truckFar[1] })
  const parts = world.chunks.map((g) => add(g, sh.world))
  const skyMesh = add(
    new THREE.SphereGeometry(1200, 24, 16)
      .setAttribute('dat', new THREE.Float32BufferAttribute(new Float32Array(25 * 17 * 4), 4))
      .setAttribute('col', new THREE.Float32BufferAttribute(new Float32Array(25 * 17 * 3), 3)),
    sh.sky,
    { frustumCulled: false },
  )
  const sim = new Sim(path, dyn, sh),
    rec = new Recorder(renderer, scene, sh)
  if (opt.N) rec.use(rec.device, opt.N)
  const start0 = new Date(1993, 9, 18, 2, 47, 11),
    two = (n) => String(n).padStart(2, '0'),
    stamp = () => {
      const d = new Date(start0.getTime() + sim.t * 1000)
      rec.stamp(['AM ' + d.getHours() + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()), 'OCT.18.1993'])
    }
  const size = () => {
    const w = innerWidth,
      h = innerHeight,
      k = Math.min(w / 4, h / 3),
      dpr = Math.min(devicePixelRatio || 1, 2),
      W = Math.max(4, Math.round(k * 4 * dpr)),
      H = Math.max(3, Math.round(k * 3 * dpr)),
      m = Math.min(1, 1440 / H)
    renderer.setSize(Math.round(W * m), Math.round(H * m), false)
    canvas.style.width = k * 4 + 'px'
    canvas.style.height = k * 3 + 'px'
  }
  size()
  addEventListener('resize', size)
  // nearest first, so that what is hidden costs nothing
  let at = -1
  const order = () => {
    const n = parts.length,
      k = Math.floor((sim.me.s / path.L) * n) % n
    if (k === at) return
    at = k
    const far = new Map(
      parts.map((m, i) => {
        const d = Math.abs(i - k)
        return [m, Math.min(d, n - d)]
      }),
    )
    scene.children.sort((a, b) => (far.get(a) ?? (a === skyMesh ? 99 : -1)) - (far.get(b) ?? (b === skyMesh ? 99 : -1)))
  }
  const advance = (dt) => {
      sim.step(dt)
      order()
      turnWheel(-sim.steer * 0.62)
      // the seats are behind you until you turn round far enough
      back.visible = Math.abs(sim.op.ay) + (sim.fov * Math.PI) / 360 > 1.2 || Math.abs(sim.op.ap) > 0.3
      for (const [mesh, slot] of close) {
        const row = dyn[(slot * 8 + 7) * 4]
        mesh.visible = row !== NOBODY && dyn[row * 32 + 1] > -400
      }
      dynTex.needsUpdate = true
      stamp()
    },
    shoot = (dt) => rec.shoot(sim, dt),
    show = () => rec.show(canvas.width, canvas.height)
  return { renderer, scene, path, world, sim, rec, sh, advance, shoot, show, size, stamp }
}
