// Photographs one car from any side, outside the browser, to judge its shape and its paint. See stage.mjs for what it needs.
//   node tools/car.mjs out.png coupe 35            35 degrees off its tail; 90 is its right side, 180 its nose
//   node tools/car.mjs out.png taxi 14 4 tape      from 4 m off its middle, on tape (or film; without it, no camera)
// The cars: coupe (the friend who is out tonight as well), taxi, saloon, truck, and lorry, the one with the coloured lamps. And what comes by day, with a
// number for which of its kinds: van1 and van2, estate1 to 3, light1 to 3, bus1 and bus2.
import { open, done, save } from './stage.mjs'
const [out = 'car.png', which = 'coupe', angle = '35', far = '', device = 'none'] = process.argv.slice(2),
  [, body, kind] = /^(van|estate|light|bus)([1-3])$/.exec(which) || [],
  row = { coupe: 1, taxi: 2, saloon: 3, truck: 15, lorry: 16 }[body ? 'saloon' : which],
  D = await open(8),
  S = D.sim,
  big = row > 14 || body === 'bus',
  dist = +far || (big ? 9 : 5.4),
  Matrix = D.scene.matrixWorld.constructor,
  Vector = D.scene.position.constructor
if (row === undefined) throw new Error('no such car: ' + which)
S.jump(300)
const car = S.cars.find((c) => c.row === row)
if (body) Object.assign(car, { body, kind: +kind, type: body === 'bus' ? 3 : 1, col: [0.78, 0.78, 0.75], flake: 0 })
const place = (c, gap) =>
  Object.assign(c, { s: D.net.go(S.me.s, gap), d: -1.72, lane: -1.72, over: -1.72, vd: 0, vo: 0, v: S.me.v, off: false })
// walk round it instead of sitting in a car
S.pose = () => {
  const f = S.frame(car),
    a = (angle * Math.PI) / 180,
    at = (h, back, side) => new Vector(...[0, 1, 2].map((k) => f.p[k] + f.u[k] * h - f.f[k] * back + f.r[k] * side)),
    eye = at(big ? 2 : 1.35, Math.cos(a) * dist, Math.sin(a) * dist)
  return {
    car: new Matrix().makeTranslation(0, -400, 0),
    cam: new Matrix().lookAt(eye, at(big ? 1.5 : 0.7, 0, 0), new Vector(...f.u)).setPosition(eye),
  }
}
D.rec.use(device)
D.rec.fresh = true
const meter = S.meter
S.meter = [meter[0], 0.5, 0.5]
for (let i = 0; i < 6; i++) {
  S.cars.forEach((c, k) => c !== S.me && place(c, c === car ? 9 : 1500 + k * 40))
  D.advance(1 / 60)
  S.fov = 52
  S.focus = dist
  D.shoot(1 / 60)
}
S.meter = meter
D.show()
await done()
await save(out)
process.exit(0)
