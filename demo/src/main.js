import * as THREE from 'three/webgpu'
import { makeRoads } from './roads.js'
import { makeAtlas } from './atlas.js'
import { makeWorld } from './world.js'
import { makeShading, noiseTexture } from './shade.js'
import { coupe, sedan, truck } from './cars.js'
import { cabin, steering, HUB, TILT } from './cabin.js'
import { Sim, SLOTS, NOBODY } from './sim.js'
import { Recorder, FAR } from './camera.js'

export async function start(canvas, opt = {}) {
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', forceWebGL: false })
  await renderer.init()
  if (!renderer.backend.isWebGPUBackend) throw new Error('no-webgpu')
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.sortObjects = false
  renderer.setPixelRatio(1)
  const net = makeRoads(),
    world = makeWorld(net),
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
  const close = [],
    far = {}
  for (const [name, model] of Object.entries({ coupe, sedan, truck })) {
    const [first, count] = SLOTS[name],
      fine = model(true)
    for (let slot = first; slot < first + count; slot++) close.push([add(fine, sh.cars(slot), { frustumCulled: false, count: 1 }), slot])
    far[name] = add(model(false), sh.cars(SLOTS[name + 'Far'][0]), { frustumCulled: false, count: 2 })
  }
  const parts = world.chunks.map((g) => add(g, sh.world))
  const skyMesh = add(
    new THREE.SphereGeometry(FAR * 0.95, 24, 16)
      .setAttribute('dat', new THREE.Float32BufferAttribute(new Float32Array(25 * 17 * 4), 4))
      .setAttribute('col', new THREE.Float32BufferAttribute(new Float32Array(25 * 17 * 3), 3)),
    sh.sky,
    { frustumCulled: false },
  )
  const sim = new Sim(net, dyn, sh),
    rec = new Recorder(renderer, scene, sh)
  if (opt.N) rec.use(rec.device, opt.N)
  const start0 = new Date(1993, 9, 18, 2, 47, 11),
    two = (n) => String(n).padStart(2, '0'),
    stamp = () => {
      const d = new Date(start0.getTime() + sim.t * 1000)
      // a moment worth finding again: it flashes a few times, stays a second, and is gone
      const m = sim.tape.flash,
        on = m && (sim.t - m.from > 1.5 || (sim.t - m.from) % 0.5 < 0.32)
      rec.stamp(
        ['AM ' + d.getHours() + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()), 'OCT.18.1993'],
        on ? 'INDEX ' + two(m.no) : '',
      )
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
  // nearest first, so that what is hidden costs nothing, and what the haze has swallowed isn't drawn at all
  const at = new THREE.Vector3(1e9, 0, 0),
    here = new THREE.Vector3()
  const order = () => {
    here.set(...net.at(sim.me.s).p)
    if (here.distanceTo(at) < 25) return
    at.copy(here)
    const far = new Map(
      parts.map((m) => {
        const { center, radius } = m.geometry.boundingSphere,
          d = Math.max(0, here.distanceTo(center) - radius)
        m.visible = d < FAR * 0.65
        return [m, d]
      }),
    )
    scene.children.sort((a, b) => (far.get(a) ?? (a === skyMesh ? 1e9 : -1)) - (far.get(b) ?? (b === skyMesh ? 1e9 : -1)))
  }
  const advance = (dt) => {
      sim.step(dt)
      order()
      turnWheel(-sim.steer * 0.62)
      // the seats are behind you until you turn round far enough
      back.visible = Math.abs(sim.op.ay) + (sim.fov * Math.PI) / 360 > 1.2 || Math.abs(sim.op.ap) > 0.3
      for (const [mesh, slot] of close) mesh.visible = dyn[(slot * 8 + 7) * 4] !== NOBODY
      for (const name in far) far[name].count = sim.plain[name]
      dynTex.needsUpdate = true
      stamp()
    },
    shoot = (dt) => rec.shoot(sim, dt),
    show = () => rec.show(canvas.width, canvas.height)
  return { renderer, scene, net, world, sim, rec, sh, advance, shoot, show, size, stamp }
}
