// What does a picture ask of the graphics card? node tools/cost.mjs [exposures] [part of a place's name]
// Counts at the WebGPU calls themselves, at some twenty places: how many triangles each exposure has, how many calls a picture takes, and how much is sent
// over. Nothing is drawn, so it takes a few seconds and says the same on every machine. In Safari each of these calls is a message to another process, and
// on a tablet every triangle is carried to the memory and back. So there are limits, and whatever goes beyond them has to have a reason. (How long a picture
// takes says bench.mjs.)
import { open } from './stage.mjs'
const [N = '6', only = ''] = process.argv.slice(2),
  LIMITS = { tris: 320, shade: 140, calls: 1100, sent: 200 } // thousands of triangles an exposure, and in the shadows; calls for six exposures; kilobytes
const C = { draws: 0, sets: 0, passes: 0, sent: 0, tris: 0, shade: 0 }
const count = (proto, name, f) => {
  const was = proto[name]
  proto[name] = function (...a) {
    f(...a)
    return was.apply(this, a)
  }
}
let sun = false // are these the shadows?
const { GPURenderPassEncoder: P, GPUCommandEncoder: E, GPUQueue: Q } = globalThis
const hit = (n, times = 1) => {
  C.draws++
  C[sun ? 'shade' : 'tris'] += ((n / 3) * times) / 1000
}
const D = await open(+N),
  { sim, net, night, renderer, scene } = D,
  T = 1 / 60
count(P.prototype, 'draw', hit)
count(P.prototype, 'drawIndexed', hit)
for (const name of ['setPipeline', 'setBindGroup', 'setVertexBuffer', 'setIndexBuffer', 'setViewport'])
  count(P.prototype, name, () => C.sets++)
count(E.prototype, 'beginRenderPass', () => C.passes++)
count(Q.prototype, 'writeBuffer', (b, at, data, from, size) => (C.sent += ((size ?? data.length) * (data.BYTES_PER_ELEMENT || 1)) / 1024))
count(Q.prototype, 'writeTexture', (to, data) => (C.sent += data.byteLength / 1024))
Q.prototype.submit = () => {}
const render = renderer.render.bind(renderer)
renderer.render = (s, c) => {
  sun = s !== scene
  render(s, c)
  sun = false
}

const PLACES = {
  'the garage': null,
  'the loop at night': ['loop', 560],
  'the long tunnel': ['loop', 1400],
  'the loop in the rush hour': ['loop', 3000, 8.5],
  'Shinjuku in the rain': ['towers', 2360, 3, true],
  'the big bridge': ['bay', 1700],
  'the parking area': ['park', 375],
  'the circuit, along the pits': ['circuit', 150],
  'Shibuya, the crossing in the evening': ['street', 1514, 20],
  'Shibuya at noon': ['street', 1514, 12],
  'the pass at noon': ['hakone', 5200, 12],
  'the coast at noon': ['shonan', 900, 12],
}
let bad = 0
// Whoever begins on the road, as with others, has every model from the first picture on. Building one takes a tablet a seventh of a second.
{
  night.road({ S: net.loop.from + 900, clock: 5.5 * 3600 })
  D.advance(T, (dt) => night.step(dt))
  const had = scene.children.length
  for (let i = 0; i < 600; i++) {
    D.advance(T, (dt) => night.step(dt))
    sim.events.length = 0
  }
  const more = scene.children.length - had
  if (more) bad++
  console.log((more ? '✗ ' : '✓ ') + 'on the road nothing is built any more'.padEnd(38), more ? `${more} things came later` : '')
}
for (const [name, at] of Object.entries(PLACES)) {
  if (!name.includes(only)) continue
  const [r, s, h, rain] = at || []
  sim.weather.mode = rain ? 'rain' : 'dry'
  if (at) night.road({ S: [...net.roads, net.circuit].find((q) => q.name === r).from + s, clock: h ? h * 3600 - 10031 : 0 })
  else night.park()
  sim.weather.settle(0)
  const n = 24
  for (let i = 0; i < 40 + n; i++) {
    if (i === 40) for (const k in C) C[k] = 0
    D.advance(T, (dt) => night.step(dt))
    sim.events.length = 0
    D.shoot(T)
    D.show()
  }
  for (const k in C) C[k] /= n
  const calls = C.draws + C.sets + C.passes * 2,
    tris = C.tris / D.rec.n,
    ok = tris < LIMITS.tris && C.shade < LIMITS.shade && calls < LIMITS.calls && C.sent < LIMITS.sent
  if (!ok) bad++
  console.log(
    (ok ? '✓ ' : '✗ ') + name.padEnd(38),
    `${tris.toFixed(0).padStart(4)}k triangles an exposure, ${C.shade.toFixed(0).padStart(4)}k for the shadows, ${calls.toFixed(0).padStart(4)} calls, ${C.sent.toFixed(0).padStart(4)} KB sent`,
  )
}
process.exit(bad ? 1 : 0)
