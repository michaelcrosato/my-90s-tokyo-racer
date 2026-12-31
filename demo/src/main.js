import * as THREE from 'three/webgpu'
import { makeRoads } from './roads.js'
import { makeAtlas } from './atlas.js'
import { makeWorld } from './world.js'
import { Heap, WORDS, distant } from './heap.js'
import { thrifty } from './lab.js'
import { makeShading, noiseTexture, KINDS } from './shade.js'
import { coupe, sedan, truck } from './cars.js'
import { van, estate, light as small, bus } from './vans.js'
import { TINY } from './tiny.js'
import { cabin } from './cabin.js'
import { Arms } from './arms.js'
import { Panel } from './panel.js'
import { Papers } from './papers.js'
import { Sim, SLOTS, NOBODY, TABLE } from './sim.js'
import { person, passer } from './folk.js'
import { CROWD } from './crowd.js'
import { FOLK } from './ways.js'
import { Recorder, FAR } from './camera.js'
import { Night } from './night.js'
import { Rain } from './rain.js'
import { TUBES } from './garage.js'
import { Can, Charm } from './can.js'
import { Sky } from './sky.js'
import { Shadows } from './sun.js'

export async function start(canvas, opt = {}) {
  const renderer = new THREE.WebGPURenderer({
      canvas,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
      forceWebGL: false,
    }),
    ready = renderer.init(), // the graphics card takes a moment to answer, and in the meantime the driver gets a pair of hands
    arms = new Arms()
  await ready
  thrifty()
  if (!renderer.backend.isWebGPUBackend) throw new Error('no-webgpu')
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.sortObjects = false
  renderer.setPixelRatio(1)
  const net = makeRoads(),
    world = makeWorld(net),
    atlas = await makeAtlas(),
    dyn = new Float32Array(8 * TABLE * 4),
    dynTex = new THREE.DataTexture(dyn, 8, TABLE, THREE.RGBAFormat, THREE.FloatType),
    many = new Float32Array(4 * CROWD * 4),
    mobTex = new THREE.DataTexture(many, 4, CROWD, THREE.RGBAFormat, THREE.FloatType)
  dynTex.needsUpdate = mobTex.needsUpdate = true
  const panel = new Panel(),
    papers = new Papers(net),
    sh = makeShading({
      lampTex: world.lampTex,
      cellTex: world.cellTex,
      nLamps: world.nLamps,
      dynTex,
      mobTex,
      atlasTex: atlas,
      noiseTex: noiseTexture(),
      panelTex: panel.sheet,
      paperTex: papers.sheet,
      limbTex: arms.tex,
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
  const [cab, rear] = cabin()
  add(panel.geo, sh.cabin, { frustumCulled: false })
  add(cab, sh.cabin, { frustumCulled: false })
  const back = add(rear, sh.cabin, { frustumCulled: false })
  add(arms.geo, sh.limbs, { frustumCulled: false })
  const turned = new THREE.Matrix4(),
    lean = new THREE.Euler(),
    axes = [0, 1, 2].map(() => new THREE.Vector3())
  const sheet = add(papers.geo, sh.paper, { frustumCulled: false }),
    tape = [add(papers.tape.body, sh.cabin, { frustumCulled: false }), add(papers.tape.face, sh.paper, { frustumCulled: false })],
    closed = Object.entries(papers.cover).map(([name, g]) => [name, add(g, sh.paper, { frustumCulled: false })])
  // the plain models of a kind are drawn together, the detailed ones each by itself, and only while there is somebody for it
  const close = [],
    far = {},
    tiny = {}
  for (const [name, model] of Object.entries({ coupe, sedan, truck, van, estate, light: small, bus })) {
    const [first, count] = SLOTS[name],
      fine = model(true)
    for (let slot = first; slot < first + count; slot++) close.push([add(fine, sh.cars(slot), { frustumCulled: false, count: 1 }), slot])
    far[name] = add(model(false), sh.cars(SLOTS[name + 'Far'][0]), { frustumCulled: false, count: 2 })
    tiny[name] = add(TINY[name](), sh.cars(SLOTS[name + 'Tiny'][0]), { frustumCulled: false, count: 2 })
  }
  const folk = add(person(), sh.folk, { frustumCulled: false, count: FOLK, visible: false }),
    mob = add(passer(), sh.mob, { frustumCulled: false, count: 2, visible: false })
  let learn = 3
  // everything that stands still, in one heap: the pieces, the mountains by how far away they are, and all of those in one for whoever looks over from the city
  const heap = new Heap(
      [
        ...world.chunks.flatMap(([g, of]) => {
          const less = of === 'bottom' ? g.i : distant(g, KINDS.slim)
          return less.length > g.i.length * 0.9
            ? [[g, { of }]]
            : [
                [g, { of, from: 0, to: 600 }],
                [g, { of, from: 600, to: 1e9 }, less],
              ]
        }),
        ...world.hills.map(([g, from, to, less]) => [g, { from, to }, less]),
        ...world.panorama.map((g) => [g, { whole: true }]),
      ],
      KINDS,
    ),
    ground = heap.meshes(sh.world),
    // and the shutter of the garage, which moves
    slats = new Heap([[world.shutter, {}]], KINDS),
    shutter = slats.meshes(sh.world),
    sky = new Sky(),
    shadows = new Shadows(renderer, sh)
  slats.pieces[0].always = true // (whichever way one looks)
  world.chunks = world.hills = world.panorama = world.shutter = null // (nobody needs them any more, and they are large)
  scene.add(...ground, ...shutter)
  shadows.scene.add(...heap.meshes(sh.casting.world, 'cast'))
  slats.meshes(sh.casting.world, 'cast').forEach((m, i) => shadows.twin(m, shutter[i]))
  for (const [m, slot] of close) shadows.add(m.geometry, sh.casting.cars(slot), m)
  for (const name in far) shadows.add(far[name].geometry, sh.casting.cars(SLOTS[name + 'Far'][0]), far[name])
  shadows.add(folk.geometry, sh.casting.folk, folk)
  shadows.add(mob.geometry, sh.casting.mob, mob)
  const own = shadows.add(coupe(false), sh.casting.own)
  own.frustumCulled = false
  // h metres up
  const down = slats.floats.slice()
  const roll = (h) => {
    for (let i = 1; i < down.length; i += WORDS) slats.floats[i] = down[i] + h
    slats.data.needsUpdate = true
  }
  // One tube in the garage is on its last legs. The shader flickers the tube, this the light it gives, and both by the same dice.
  const fr = (x) => x - Math.floor(x),
    h11 = (x) => {
      let p = fr(x * 0.1031)
      p *= p + 33.33
      p *= p + p
      return fr(p)
    }
  const flicker = (t) => {
    const on = h11(Math.floor(t * 15)) > 0.34 && h11(Math.floor(t * 1.3)) > 0.22,
      i = world.dying * 4 + 3,
      A = world.lampTex.image.data,
      I = -(on ? TUBES : TUBES * 0.04) // (less than nothing: it burns by day as well)
    if (A[i] === I) return
    A[i] = I
    world.lampTex.needsUpdate = true
  }
  const skyMesh = add(
    new THREE.SphereGeometry(FAR * 0.95, 24, 16)
      .setAttribute('dat', new THREE.Float32BufferAttribute(new Float32Array(25 * 17 * 4), 4))
      .setAttribute('col', new THREE.Float32BufferAttribute(new Float32Array(25 * 17 * 3), 3)),
    sh.sky,
    { frustumCulled: false },
  )
  const sim = new Sim(net, dyn, sh),
    rec = new Recorder(renderer, scene, sh),
    rain = new Rain(sh, add),
    can = new Can(sim, panel),
    charm = new Charm(sim, panel)
  if (opt.N) rec.N = opt.N
  const midnight = new Date(1993, 9, 18),
    two = (n) => String(n).padStart(2, '0'),
    clock = () => new Date(midnight.getTime() + sim.clock * 1000),
    MONTHS = 'JAN. FEB. MAR. APR. MAY JUN. JUL. AUG. SEP. OCT. NOV. DEC.'.split(' '),
    stamp = () => {
      const d = clock(),
        h = d.getHours()
      // a moment worth finding again: it flashes a few times, stays a second, and is gone
      const m = sim.tape.flash,
        on = m && (sim.t - m.from > 1.5 || (sim.t - m.from) % 0.5 < 0.32)
      // (whoever films a paper has switched it off, or it would be in the way)
      rec.stamp(
        papers.open
          ? []
          : [
              (h < 12 ? 'AM ' : 'PM ') + (h % 12 || 12) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()),
              MONTHS[d.getMonth()] + d.getDate() + '.' + d.getFullYear(),
            ],
        on && !rec.bare ? 'INDEX ' + two(m.no) : '',
      )
    }
  // the picture fills the window. While somebody drags its edge the picture stretches along, and gets its new shape once they let go.
  const size = () => {
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight),
      dpr = Math.min(devicePixelRatio || 1, 2),
      k = Math.min(dpr, Math.sqrt(3.7e6 / (w * h)))
    renderer.setSize(Math.max(4, Math.round(w * k)), Math.max(4, Math.round(h * k)), false)
    rec.safe = opt.safe?.() ?? rec.safe
    rec.shape(w / h)
    sim.shape = rec.aspect
  }
  size()
  let soon
  addEventListener('resize', () => {
    clearTimeout(soon)
    soon = setTimeout(size, 140)
  })
  // nearest first, so that what is hidden costs nothing, and what the haze has swallowed isn't drawn at all. Whatever is drawn is drawn once for every
  // exposure, so it matters how many things there are: from the city at night nobody sees the mountains, and from an expressway not much of a street.
  const at = new THREE.Vector3(1e9, 0, 0),
    here = new THREE.Vector3()
  let sunny = false,
    close_up = 1
  const order = () => {
    const lit = sim.day > 0.01,
      zoom = Math.max(1, sim.tele || 1) // (zooming in brings the details back)
    here.set(...net.at(sim.me.s).p)
    if (here.distanceTo(at) < 25 && lit === sunny && Math.abs(zoom - close_up) < 0.25) return
    at.copy(here)
    sunny = lit
    close_up = zoom
    const out = Math.min(1, 5 * sim.wild(here.toArray())),
      whole = lit && here.x > -1000 && here.z > -8000, // (from the city all of the mountains are one thing)
      reach = {
        town: 2600,
        street: net.road(sim.me.s).city ? 2600 : lit ? 1100 : 600,
        country: 1900 * out + (lit ? 1200 : 300) * (1 - out),
        hills: whole ? 0 : out || lit ? FAR : 600,
        bottom: 1e9,
      }
    heap.sort((q) => {
      const d = Math.max(0, here.distanceTo(q.mid) - q.round),
        looks = d / zoom
      if (q.whole) return whole ? 9e7 : -1
      if (q.to && (looks < q.from || looks >= q.to)) return -1
      if (q.of) return d >= reach[q.of] ? -1 : q.of === 'bottom' ? 1e8 : d
      return d < reach.hills ? d : -1
    })
  }
  // What o'clock it is, seen from outside: where the sun is, what the sky looks like, and how much of it gets to you.
  let door = -1,
    seen = 0
  const light = (dt) => {
    const at = sim.net.road(sim.me.s) === net.garage ? sim.weather.door : -1
    if (sky.turn(sim.clock, sim.weather.lid) || at !== door || learn > 0) shadows.light(sky, (door = at))
    // Eyes get used to the light, quickly when it gets brighter and slowly when it gets darker. In a tunnel there is only what the lamps give.
    // (whoever reads something in the shade of the car looks at that, and not at the sky)
    const out = 0.7 * sky.bright * Math.abs(door) * (1 - 0.8 * sim.page),
      under = Math.min(0, net.roof(sim.me.s)),
      // (and in the middle of town at night it is a good deal lighter than out on the expressway)
      town = 13 * sim.city.glow,
      want = Math.log(1 + (under && door < 0 ? 1.5 + out * Math.exp(under / 8.5) : out + town) / 4.7)
    seen += (want - seen) * (rec.fresh ? 1 : 1 - Math.exp(-dt / (want > seen ? 0.35 : 1.1)))
    rec.u.eyes.value.set(0.075 / Math.exp(seen) / sh.u.eaway.value.w, 5 * (1 - Math.exp(-seen / 3)))
  }
  // one step of the night. `go` is what happens in it: driving, unless somebody says otherwise.
  const advance = (dt, go = (dt) => sim.step(dt)) => {
      go(dt)
      light(dt)
      order()
      const home = sim.net.road(sim.me.s) === net.garage
      for (const m of shutter) m.visible = home
      if (home) flicker(sim.t)
      can.step(dt)
      charm.step(dt)
      panel.step(dt, sh.u.glow.array)
      const said = papers.step(dt)
      if (said) sim.events.push(said)
      // whatever somebody has taken isn't on the dashboard any more. (At the very start the sheet is drawn too small to be seen, so that
      // the graphics card knows it before somebody takes one.)
      sheet.visible = !papers.gone || learn > 0
      for (const m of tape) m.visible = papers.tape.seen
      for (const [name, m] of closed) m.visible = papers.gone || papers.kind !== name
      // the tape is in the driver's hand until it is in its slot again, whatever else goes on
      arms.step(dt, -sim.steer * 0.62, {
        reach: sim.reach,
        tape: papers.tape.seen ? papers.tape.hand : null,
        gear: sim.drive.auto ? null : sim.drive.gear,
        lever: panel.parts.gears.w,
      })
      panel.gear(arms.gear)
      sim.bones = papers.gone ? null : arms.bones
      // the seats are behind you until you turn round far enough
      back.visible = Math.abs(sim.op.ay) + Math.atan(rec.view(sim.fov)[0]) > 1.2 || Math.abs(sim.op.ap) > 0.3
      for (const [mesh, slot] of close) mesh.visible = dyn[(slot * 8 + 7) * 4] !== NOBODY
      // and whoever the arms belong to only if some of them is in the picture
      if (sim.cur) {
        const [ay, ap, ar, x, y, z] = sim.cur.a,
          [tx, ty] = rec.view(sim.fov)
        turned.makeRotationFromEuler(lean.set(ap, -ay, ar, 'YXZ')).extractBasis(...axes)
        const whole = arms.sits.some(([a, b, c]) => {
          const [u, v, w] = axes.map((q) => q.x * (a - x) + q.y * (b - y) + q.z * (c - z))
          return w < 0.15 && Math.abs(u) < 0.2 - 1.15 * tx * w && Math.abs(v) < 0.2 - 1.15 * ty * w
        })
        arms.show(whole, rec.H / (1.2 * ty))
      }
      // (at least two, because three.js makes a new shader when it goes from many to one; the second is then far below the road)
      for (const [meshes, some] of [
        [far, sim.plain],
        [tiny, sim.tiny],
      ])
        for (const name in meshes) {
          meshes[name].visible = some[name] > 0 || learn > 0
          meshes[name].count = Math.max(2, some[name])
        }
      // (people are drawn at the very start as well, far below the road, so that the graphics card knows them before you arrive)
      folk.visible = sim.yard.here || learn > 0
      mob.visible = sim.city.here || learn > 0
      if (sim.city.here) {
        mob.count = Math.max(2, sim.city.many(many, sim.frame(sim.cam).p, sim.tall))
        for (let i = sim.city.crowd.n; i < 2; i++) many[i * 16 + 1] = -900
        mobTex.needsUpdate = true
      }
      learn--
      dynTex.needsUpdate = true
      stamp()
    },
    shoot = (dt, open) => {
      rain.step(sim, open || (rec.device === 'film' ? 1 / 48 : 1 / 60), rec.n)
      const { car, cam } = sim.pose(0)
      sh.u.carM.array[0].copy(car)
      own.visible = sim.view === 'inside'
      shadows.draw(cam.elements.slice(12, 15), [-cam.elements[8], -cam.elements[9], -cam.elements[10]], learn > 0)
      rec.shoot(sim, dt, open)
    },
    show = () => rec.show(canvas.width, canvas.height)
  // what is close to the camera is drawn first, then what is solid, then what has holes in it, and the sky last
  scene.children.sort((a, b) => [a, b].map((m) => (m === skyMesh ? 3 : ground.indexOf(m) + 1)).reduce((x, y) => x - y))
  const D = { renderer, scene, net, world, sim, rec, sh, panel, papers, arms, roll, rain, sky }
  D.night = new Night(D)
  return Object.assign(D, { advance, shoot, show, size, stamp, clock })
}
