import { CAR, Drive } from './drive.js'

// What one can do to a car. Every part has a maker, and none of the makers exists: they only remind one of some that did. What is real is what a
// part does. Each number is a share of what the car had before, or something that is added to it, as people measured it on cars like this one at
// the time, and it goes straight into the driving model (drive.js). So nothing here is a promise: what stands on the sheet about the whole car
// (`measure`) comes from driving it.
//
// Nothing costs anything yet, and everything may be had by anybody. `price` and `needs` are there for later: a price in yen, and what somebody
// has to have done first, as stamps in the booklet (book.js). Both are asked for in one place, `may` in book.js.
//
// does: kg is added, lift and drag as well; late and red are turns a minute that are added; the rest are shares.
export const SLOTS = [
  'tyres',
  'wheels',
  'springs',
  'brakes',
  'pipe',
  'turbo',
  'cooler',
  'brain',
  'gears',
  'diff',
  'weight',
  'wing',
  'paint',
]
const part = (id, name, does = {}, more = {}) => ({ id, slot: id.split('.')[0], name, does, price: null, needs: null, ...more }),
  paint = (id, name, col, flake = 1) => part('paint.' + id, name, {}, { col, flake })
export const PARTS = [
  // ---- between the car and the road
  part('tyres.touring', 'KAZE Touring'),
  part('tyres.rs', 'KAZE RS-1', { grip: 1.06, wet: 1.12, best: 0.96 }), // a road tyre for people who don't want to wait
  part('tyres.semi', 'Hyakuri Slick 01', { grip: 1.13, wet: 1.5, best: 0.88 }), // hardly any pattern: glue in the dry, soap in the wet
  part('tyres.rain', 'Amagumo Rain', { grip: 0.975, wet: 0.6, best: 1.05 }),
  part('wheels.old', 'ORIGINAL 16"'),
  part('wheels.five', 'Rin Forged Six', { kg: -14, spin: 0.8, grip: 1.01 }, { rim: [0.3, 0.19, 0.075] }), // forged, bronze, and each of them weighs next to nothing
  part('wheels.mesh', 'Rin Mesh 17', { kg: -5, spin: 0.94, grip: 1.01 }, { rim: [0.5, 0.41, 0.19] }),
  part('wheels.dish', 'Rin Deep Star', { kg: 2, spin: 1.04, grip: 1.01 }, { rim: [0.66, 0.66, 0.68] }),
  part('springs.old', 'ORIGINAL'),
  part('springs.street', 'Ashigaru Street', { sway: 0.72, firm: 1.14, high: -0.02, grip: 1.015 }),
  part('springs.pass', 'Ashigaru Pass', { sway: 0.78, firm: 1.2, high: -0.012, stiff: -0.022, grip: 1.015 }), // turns in more willingly, and lets go at the back first
  part('springs.track', 'Ashigaru Track', { sway: 0.48, firm: 1.36, high: -0.035, grip: 1.03 }),
  part('brakes.old', 'ORIGINAL'),
  part('brakes.pads', 'Tomare Street', { brake: 1.1 }),
  part('brakes.four', 'Tomare Big Four', { brake: 1.28, kg: -3 }),
  // ---- the engine
  part('pipe.old', 'ORIGINAL'),
  part('pipe.sport', 'Raimei Sport', { breath: 1.04, boost: 1.04, lag: 0.94, kg: -4 }, { voice: { mute: 1.35, open: 0.12, spl: 2 } }),
  part('pipe.titan', 'Raimei Titan', { breath: 1.07, boost: 1.08, lag: 0.9, kg: -11 }, { voice: { mute: 2.1, open: 0.17, spl: 4.5 } }),
  part('turbo.old', 'ORIGINAL'),
  part('turbo.six', 'Taifu TF-06', { boost: 1.32, late: 450, lag: 1.2 }, { voice: { lag: 1.2 } }),
  part('turbo.eight', 'Taifu TF-08', { boost: 1.85, late: 1150, lag: 1.8 }, { voice: { lag: 1.8, valve: 'hiss' } }), // nothing, nothing, nothing, and then all of it
  part('cooler.old', 'ORIGINAL'),
  part('cooler.front', 'Hyoga Front', { boost: 1.07, lag: 1.04, kg: 5 }),
  part('brain.old', 'ORIGINAL'),
  part('brain.one', 'Denko Stage 1', { breath: 1.02, boost: 1.12 }),
  part('brain.full', 'Denko Full Computer', { breath: 1.05, boost: 1.2, red: 500, lag: 0.95 }),
  part('gears.old', 'ORIGINAL'),
  part('gears.short', 'Kakumei 4.36', { final: 4.36 / 3.9 }),
  part('gears.six', 'Kakumei Close Six', { ratios: [3.83, 2.36, 1.69, 1.31, 1.0, 0.79], final: 3.55 / 3.9, shift: 0.8, kg: 12 }),
  part('diff.old', 'ORIGINAL'),
  part('diff.half', 'Futago 1.5', { lock: 1.8 }),
  part('diff.two', 'Oni 2-Way', { lock: 3.4 }),
  // ---- the body
  part('weight.old', 'ORIGINAL'),
  part('weight.bonnet', 'Karui Bonnet', { kg: -12, swing: 0.985 }),
  part('weight.bare', 'Karui Bare', { kg: -82, swing: 0.95, high: -0.008 }), // the back seat, the carpets and everything that kept it quiet are out
  part('wing.old', 'ORIGINAL'),
  part('wing.street', 'Hane Street', { lift: [-0.02, -0.12], drag: 0.012 }),
  part('wing.gt', 'Hane GT', { lift: [-0.09, -0.34], drag: 0.045 }),
  paint('grey', 'Gunmetal Night', [0.115, 0.125, 0.15]),
  paint('white', 'Fuji White', [0.8, 0.8, 0.77], 0),
  paint('silver', 'Moon Silver', [0.44, 0.45, 0.47]),
  paint('black', 'Sumi Black', [0.02, 0.02, 0.024]),
  paint('red', 'Torii Red', [0.42, 0.018, 0.012], 0),
  paint('blue', 'Wangan Blue', [0.02, 0.06, 0.32]),
  paint('purple', 'Midnight Plum', [0.075, 0.018, 0.15]),
  paint('green', 'Matsu Green', [0.02, 0.085, 0.06]),
  paint('yellow', 'Kuchinashi Yellow', [0.6, 0.4, 0.02], 0),
]
const BY = Object.fromEntries(PARTS.map((p) => [p.id, p]))
export const find = (id) => BY[id] || null
export const choices = (slot) => PARTS.filter((p) => p.slot === slot)
// how it left the factory
export const STOCK = Object.fromEntries(SLOTS.map((s) => [s, choices(s)[0].id]))
// Some things are done and not screwed on. `what` is what is different afterwards (book.js).
export const JOBS = [
  { id: 'fill', shop: 'gas', mins: 4, sound: 'bell', price: null, needs: null },
  { id: 'wash', shop: 'gas', mins: 11, sound: 'wash', price: null, needs: null },
  { id: 'coffee', shop: 'store', mins: 2, sound: 'drop', price: null, needs: null },
  { id: 'charm', shop: 'store', mins: 1, sound: 'bell', price: null, needs: null },
]
// Who does what, how many minutes that takes for each kind of part, and what one hears of it.
export const SHOPS = {
  gas: [],
  tyres: ['tyres', 'wheels', 'springs', 'brakes'],
  tune: ['pipe', 'turbo', 'cooler', 'brain', 'gears', 'diff'],
  body: ['paint', 'wing', 'weight'],
  store: [],
}
export const WORK = {
  tyres: [35, 'gun'],
  wheels: [30, 'gun'],
  springs: [150, 'ratchet'],
  brakes: [70, 'ratchet'],
  pipe: [60, 'ratchet'],
  turbo: [260, 'ratchet'],
  cooler: [110, 'ratchet'],
  brain: [40, 'signal'],
  gears: [280, 'ratchet'],
  diff: [190, 'gun'],
  weight: [90, 'ratchet'],
  wing: [45, 'ratchet'],
  paint: [620, 'wash'],
}

// The car those parts make, as the driving model wants it.
export function tune(fitted) {
  const on = SLOTS.map((s) => (BY[fitted[s]] || BY[STOCK[s]]).does),
    times = (k, from) => on.reduce((v, d) => v * (d[k] ?? 1), from),
    plus = (k, from) => on.reduce((v, d) => v + (d[k] ?? 0), from),
    mass = plus('kg', CAR.mass),
    grip = times('best', 1)
  return {
    ...CAR,
    mass,
    swing: times('swing', CAR.swing) * (mass / CAR.mass),
    grip: times('grip', CAR.grip),
    best: CAR.best.map((b) => b * grip),
    spin: times('spin', CAR.spin),
    high: plus('high', CAR.high),
    stiff: plus('stiff', CAR.stiff),
    sway: times('sway', CAR.sway),
    firm: times('firm', CAR.firm),
    brake: CAR.brake.map((b) => times('brake', b)),
    wet: times('wet', CAR.wet),
    breath: times('breath', CAR.breath),
    boost: times('boost', CAR.boost),
    late: plus('late', CAR.late),
    lag: times('lag', CAR.lag),
    red: plus('red', CAR.red),
    gears: on.find((d) => d.ratios)?.ratios || CAR.gears,
    final: times('final', CAR.final),
    shift: times('shift', CAR.shift),
    lock: times('lock', CAR.lock),
    drag: plus('drag', CAR.drag),
    lift: CAR.lift.map((l, i) => on.reduce((v, d) => v + (d.lift?.[i] ?? 0), l)),
  }
}

// What a magazine would write about it after a day with it. Nothing is looked up: the car is driven.
const seen = new Map()
export function measure(car) {
  const key = JSON.stringify(car)
  if (seen.has(key)) return seen.get(key)
  const T = 1 / 60,
    FLAT = { bank: 0, slope: 0 },
    d = new Drive(car),
    out = { kg: car.mass, ps: 0, at: 0, nm: 0 }
  // on the rollers
  for (let rpm = 1500; rpm <= car.red; rpm += 100) {
    const nm = d.breathes(rpm) + d.blows(rpm),
      ps = (nm * rpm) / 7023.5
    if (nm > out.nm) out.nm = nm
    if (ps > out.ps) [out.ps, out.at] = [ps, rpm]
  }
  // on the road: flat out to a hundred, with a foot that feels the wheels spin
  d.roll_at(0)
  let t = 0
  for (; t < 20 && d.u < 100 / 3.6; t += T)
    d.step(T, { gas: clamp(2.2 - Math.max(d.on[2].slip, d.on[3].slip), 0.3, 1), brake: 0, steer: 0 }, FLAT)
  out.zero = t
  // and flat out for four hundred metres, as they do it between two traffic lights in the docks
  d.roll_at(0)
  let run = 0
  for (t = 0; t < 30 && run < 400; t += T) {
    d.step(T, { gas: clamp(2.2 - Math.max(d.on[2].slip, d.on[3].slip), 0.3, 1), brake: 0, steer: 0 }, FLAT)
    run += d.u * T
  }
  out.quarter = t
  // and from there to a stop
  d.roll_at(100 / 3.6)
  let far = 0
  for (t = 0; t < 12 && d.u > 0.3; t += T) {
    d.step(T, { gas: 0, brake: 1, steer: 0 }, FLAT)
    far += d.u * T
  }
  out.stop = far
  // round and round, as fast as it will go
  d.roll_at(18)
  let g = 0
  for (t = 0; t < 4.5; t += T) {
    d.step(T, { gas: clamp((18 - d.u) * 0.6 + 0.2, 0, 1), brake: 0, steer: 0.62, help: true }, FLAT)
    if (t > 2.5) g = Math.max(g, (d.r * d.u) / 9.81)
  }
  out.g = g
  // as fast as it goes: where the engine and the air are even
  out.top = 0
  for (const ratio of car.gears)
    for (let rpm = 2500; rpm <= car.red; rpm += 50) {
      const v = (rpm / ((60 / (2 * Math.PI)) * ratio * car.final)) * car.wheel,
        push = ((d.breathes(rpm) + d.blows(rpm)) * ratio * car.final * 0.88) / car.wheel
      if (push > car.drag * v * v + 0.012 * car.mass * 9.81) out.top = Math.max(out.top, v * 3.6)
    }
  seen.set(key, out)
  if (seen.size > 60) seen.delete(seen.keys().next().value)
  return out
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

// What one hears of it (audio.js; the car it comes from is in gecam/engines.js): how much the exhaust holds back, how loud it is, how long the turbo
// takes, and what its valve sounds like.
export const voice = (fitted) => {
  const on = SLOTS.map((s) => (BY[fitted[s]] || BY[STOCK[s]]).voice || {}),
    o = {}
  for (const v of on) {
    if (v.mute) o.mute = 780 * v.mute
    if (v.open) o.open = v.open
    if (v.spl) o.spl = 109 + v.spl
    if (v.lag) o.lag = 0.55 * v.lag
    if (v.valve) o.valve = v.valve
  }
  return o
}
