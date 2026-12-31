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
import { Sim, SLOTS, NOBODY, TABLE, slotAt } from './sim.js'
import { person, passer } from './folk.js'
import { CROWD } from './crowd.js'
import { FOLK, FOLK_ROW } from './ways.js'
import { both, stretches, draw } from './thin.js'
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
    sorted = new Float32Array(many.length), // the same people, and in it those one sees come first
    mobTex = new THREE.DataTexture(sorted, 4, CROWD, THREE.RGBAFormat, THREE.FloatType)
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
  const limbs = stretches(add(arms.geo, sh.limbs, { frustumCulled: false }), 3)
  const turned = new THREE.Matrix4(),
    lean = new THREE.Euler(),
    axes = [0, 1, 2].map(() => new THREE.Vector3())
  const sheet = add(papers.geo, sh.paper, { frustumCulled: false }),
    tape = [add(papers.tape.body, sh.cabin, { frustumCulled: false }), add(papers.tape.face, sh.paper, { frustumCulled: false })],
    closed = Object.entries(papers.cover).map(([name, g]) => [name, add(g, sh.paper, { frustumCulled: false })])
  // The plain models of a kind are drawn together, the detailed ones each by itself, and only while there is somebody for it. A detailed one comes in two
  // versions, the thinner one for when it isn't right in front of you (thin.js). It takes a while to build, a seventh of a second on a tablet, so all but the
  // first are only built once the picture is there: one after the other, while the car stands in the garage. Whoever begins somewhere else, as with others,
  // gets all of them before the first picture, or everything would stop for a moment six times on the road.
  const close = [],
    far = {},
    tiny = {},
    build = {}
  for (const [name, model] of Object.entries({ coupe, sedan, van, estate, truck, light: small, bus })) {
    const [first, count] = SLOTS[name]
    far[name] = add(model(false), sh.cars(SLOTS[name + 'Far'][0]), { frustumCulled: false, count: 2 })
    tiny[name] = add(TINY[name](), sh.cars(SLOTS[name + 'Tiny'][0]), { frustumCulled: false, count: 2 })
    build[name] = () => {
      delete build[name]
      const fine = model(true),
        lists = both(fine, 0.05, { lit: KINDS.lit, next: true })
      for (let slot = first; slot < first + count; slot++) {
        const mesh = stretches(add(fine, sh.cars(slot), { frustumCulled: false, count: 1 }), 1)
        // (what is close to the camera is drawn first)
        scene.children.unshift(scene.children.pop())
        close.push([mesh, slot, lists])
        // (nobody can tell from a shadow how well something is made)
        shadows.add(far[name].geometry, sh.casting.cars(slot), mesh)
      }
    }
  }
  const someone = person(),
    persons = both(someone, 0.04, { lit: KINDS.lit }),
    folk = stretches(add(someone, sh.folk, { frustumCulled: false, count: FOLK, visible: false }), 2),
    [walkers, passers] = passer(),
    mob = stretches(add(walkers, sh.mob, { frustumCulled: false, count: 2, visible: false }), 4)
  // The graphics card learns a shader when it is used for the first time, and for a large one that takes it a moment, on a tablet a good part of a second. In
  // the garage most of them aren't needed yet. So the first picture comes without them, and then it gets one lesson after the other while the car stands
  // there: what isn't about is drawn once, far below the road or too small to be seen. Anywhere else all of them come at once, before they are needed.
  const lessons = ['cars', 'papers', 'shade', 'folk', 'mob', 'rain', 'wet'],
    today = new Set() // what is learnt with this picture
  let age = 0 // pictures since the start
  const teach = (home) => {
    if (home && !age) rec.learn = false
    if (!lessons.length || (home && (age < 20 || age % 12))) return
    for (const l of home ? [lessons.shift()] : lessons.splice(0)) today.add(l)
    if (today.has('rain')) rain.learn = 1
    if (today.has('wet')) rec.learn = true
  }
  // everything that stands still, in one heap: the pieces, the mountains by how far away they are, and all of those in one for whoever looks over from the city
  // (Everything in one version comes before anything in the next one, so that neighbours lie side by side.)
  const heap = new Heap(
      [
        ...world.chunks.map(([g, of]) => [g, of === 'bottom' ? { of } : { of, from: 0, to: 600 }]),
        ...world.chunks.filter(([, of]) => of !== 'bottom').map(([g, of]) => [g, { of, from: 600, to: 1e9 }, distant(g, KINDS.slim)]),
        ...world.hills.sort((a, b) => a[1] - b[1]).map(([g, from, to, less]) => [g, { from, to }, less]),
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
  build.coupe()
  for (const name in far) shadows.add(far[name].geometry, sh.casting.cars(SLOTS[name + 'Far'][0]), far[name])
  const shade = [
    stretches(shadows.add(someone, sh.casting.folk, folk, true), 1),
    stretches(shadows.add(walkers, sh.casting.mob, mob, true), 1),
  ]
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
  if (opt.part) rec.part = opt.part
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
  // The window. most: so many dots at the most. (A tape has 480 lines, and what the deck writes 960, so a slow graphics card needn't fill all of a sharp screen.)
  let most = opt.most || 3.7e6
  const size = (dots = most) => {
    most = dots
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight),
      dpr = Math.min(devicePixelRatio || 1, 2),
      k = Math.min(dpr, Math.sqrt(most / (w * h)))
    renderer.setSize(Math.max(4, Math.round(w * k)), Math.max(4, Math.round(h * k)), false)
    rec.safe = opt.safe?.() ?? rec.safe
    rec.shape(w / h)
    sim.shape = rec.aspect
  }
  size()
  let soon
  addEventListener('resize', () => {
    clearTimeout(soon)
    soon = setTimeout(() => size(), 140)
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
    if (sky.turn(sim.clock, sim.weather.lid) || at !== door || !age) shadows.light(sky, (door = at))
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
  // ---- in how much detail whoever is about has to be drawn
  let eye = [0, 0, 0], // where one looks from,
    sharp = 742 // and how many dots something a metre wide has when it is a metre away. (For a graphics card that has time for few exposures it is less.)
  const away = (i) => Math.hypot(dyn[i] - eye[0], dyn[i + 1] - eye[1], dyn[i + 2] - eye[2]),
    spare = new Float32Array(FOLK * 32)
  // People: the nearest first in their table, and nobody who isn't there.
  const line_up = () => {
    const from = FOLK_ROW * 32,
      list = []
    spare.set(dyn.subarray(from, from + spare.length))
    for (let i = 0; i < FOLK; i++) if (spare[i * 32 + 1] > -400) list.push([away(from + i * 32), i])
    list.sort((a, b) => a[0] - b[0])
    list.forEach(([, i], n) => dyn.set(spare.subarray(i * 32, i * 32 + 32), from + n * 32))
    for (let i = list.length; i < FOLK; i++) dyn[from + i * 32 + 1] = -900
    const near = list.filter(([far]) => far < sharp / 80).length,
      least = today.has('folk') ? 1 : 0
    draw(folk, [
      [persons[0], Math.max(least, near)],
      [persons[1], Math.max(least, list.length - near)],
    ])
    draw(shade[0], [[persons[1], Math.max(least, list.length)]])
  }
  // The many: first those one sees well, then those one sees from further away, then whoever isn't in the picture but may still throw a shadow into it (so
  // far the fine one of the shadow maps reaches), and at the end those too far away for a shadow.
  const kind = new Uint8Array(CROWD),
    REACH = 80,
    NOBODY_SEES = [passers[1][0], 3] // (a single triangle each, behind the camera: only so that the ones after them keep their numbers)
  sorted[1] = sorted[17] = -900
  const sift = (m) => {
    const n = sim.city.here ? sim.city.crowd.n : 0,
      [tx, ty] = rec.view(sim.fov).map((t) => t * 1.1 + 0.05), // (the exposures don't all look the same way)
      count = [0, 0, 0, 0, 0]
    for (let i = 0; i < n; i++) {
      const x = many[i * 16] - m[12],
        y = many[i * 16 + 1] + 0.95 - m[13],
        z = many[i * 16 + 2] - m[14],
        w = -(x * m[8] + y * m[9] + z * m[10]),
        seen =
          w > -1.2 && Math.abs(x * m[0] + y * m[1] + z * m[2]) < tx * w + 1.3 && Math.abs(x * m[4] + y * m[5] + z * m[6]) < ty * w + 1.3,
        close = x * x + z * z < REACH * REACH
      count[(kind[i] = seen ? (w < sharp / 46 ? 0 : close ? 1 : 3) : close ? 2 : 4)]++
    }
    const [a, b, c, d] = count,
      to = [0, a, a + b, a + b + c, a + b + c + d]
    for (let i = 0; i < n; i++) sorted.set(many.subarray(i * 16, i * 16 + 16), to[kind[i]]++ * 16)
    if (!n) sorted[1] = sorted[17] = -900
    const least = today.has('mob') ? 1 : 0
    draw(mob, [
      [passers[0], Math.max(least, a)],
      [passers[1], Math.max(least, b)],
      [NOBODY_SEES, c],
      [passers[1], d],
    ])
    draw(shade[1], [[passers[1], Math.max(least, a + b + c)]])
    mobTex.needsUpdate = true
  }
  // one step of the night. `go` is what happens in it: driving, unless somebody says otherwise.
  const advance = (dt, go = (dt) => sim.step(dt)) => {
      go(dt)
      light(dt)
      order()
      const home = sim.net.road(sim.me.s) === net.garage
      for (const m of shutter) m.visible = home
      teach(home)
      if (home) flicker(sim.t)
      can.step(dt)
      charm.step(dt)
      panel.step(dt, sh.u.glow.array)
      const said = papers.step(dt)
      if (said) sim.events.push(said)
      // whatever somebody has taken isn't on the dashboard any more
      sheet.visible = !papers.gone || today.has('papers')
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
      eye = sim.frame(sim.cam).p
      sharp = (rec.w / (2 * rec.view(sim.fov)[0])) * (rec.part < 1 ? 0.8 : 1)
      for (const name in build) {
        const [first, count] = SLOTS[name]
        let near = home ? !lessons.length && age % 30 === 0 : !age
        for (let slot = first; slot < first + count; slot++) if (dyn[slotAt(slot)] !== NOBODY) near = true
        if (!near) continue
        build[name]()
        if (home) break
      }
      for (const [mesh, slot, lists] of close) {
        const row = dyn[slotAt(slot)]
        mesh.visible = row !== NOBODY
        draw(mesh, [[lists[away(row * 32) > sharp / 60 ? 1 : 0], 1]])
      }
      // and whoever the arms belong to only if some of them is in the picture
      if (sim.cur) {
        const [ay, ap, ar, x, y, z] = sim.cur.a,
          [tx, ty] = rec.view(sim.fov)
        turned.makeRotationFromEuler(lean.set(ap, -ay, ar, 'YXZ')).extractBasis(...axes)
        const whole = arms.sits.some(([a, b, c]) => {
          const [u, v, w] = axes.map((q) => q.x * (a - x) + q.y * (b - y) + q.z * (c - z))
          return w < 0.15 && Math.abs(u) < 0.2 - 1.15 * tx * w && Math.abs(v) < 0.2 - 1.15 * ty * w
        })
        arms.show(limbs, whole, rec.H / (1.2 * ty), rec.part < 1)
      }
      // (at least two, because three.js makes a new shader when it goes from many to one; the second is then far below the road)
      for (const [meshes, some] of [
        [far, sim.plain],
        [tiny, sim.tiny],
      ])
        for (const name in meshes) {
          meshes[name].visible = some[name] > 0 || today.has('cars')
          meshes[name].count = Math.max(2, some[name])
        }
      folk.visible = sim.yard.here || today.has('folk')
      if (folk.visible) line_up()
      mob.visible = sim.city.here || today.has('mob')
      if (sim.city.here) sim.city.many(many, eye, sim.tall)
      age++
      dynTex.needsUpdate = true
      stamp()
    },
    shoot = (dt, open) => {
      rain.step(sim, open || (rec.device === 'film' ? 1 / 48 : 1 / 60), rec.n, rec.part < 1)
      const { car, cam } = sim.pose(0)
      if (mob.visible) sift(cam.elements)
      sh.u.carM.array[0].copy(car)
      own.visible = sim.view === 'inside'
      shadows.draw(cam.elements.slice(12, 15), [-cam.elements[8], -cam.elements[9], -cam.elements[10]], today.has('shade'))
      rec.shoot(sim, dt, open)
      today.clear()
    },
    show = () => rec.show(canvas.width, canvas.height)
  // what is close to the camera is drawn first, then what is solid, then what has holes in it, and the sky last
  scene.children.sort((a, b) => [a, b].map((m) => (m === skyMesh ? 3 : ground.indexOf(m) + 1)).reduce((x, y) => x - y))
  // for how much there is time: how many dots of the window are drawn, and how many each shadow has
  const spend = (dots, shade) => {
    shadows.sharp(shade)
    if (dots !== most) size(dots)
  }
  if (opt.shade) shadows.sharp(opt.shade)
  // (once the graphics card has the world, nobody here needs all those numbers any more)
  const lighten = () => heap.forget()
  const D = { renderer, scene, net, world, sim, rec, sh, panel, papers, arms, roll, rain, sky, spend, lighten }
  D.night = new Night(D)
  return Object.assign(D, { advance, shoot, show, size, stamp, clock })
}
