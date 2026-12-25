// Puts your car through a road test, with no picture: node tools/handling.mjs
// The ranges are what magazines of the time measured with rear-driven coupes of about 300 horsepower. Fails if one is missed.
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
const r = await build({
  entryPoints: [fileURLToPath(new URL('../src/drive.js', import.meta.url))],
  bundle: true,
  format: 'esm',
  write: false,
})
const { Drive, CAR, FEEL } = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'))

const T = 1 / 60,
  FLAT = { bank: 0, slope: 0 },
  kmh = 3.6
let bad = 0
const tell = (what, value, unit, lo, hi) => {
  const ok = value >= lo && value <= hi
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${what.padEnd(58)} ${value.toFixed(value < 10 ? 2 : 0).padStart(6)} ${unit.padEnd(6)} (${lo} to ${hi})`)
}
// drives until stop() says so, or gives up
const go = (d, I, stop, most = 60) => {
  let t = 0
  while (t < most && !stop(t)) {
    d.step(T, typeof I === 'function' ? I(t) : I, FLAT)
    t += T
  }
  return t
}
const input = (o) => ({ gas: 0, brake: 0, steer: 0, ...o })
// a driver who feels the wheels spin, and one who knows how far to lean on the wheel for so much pull
const foot = (d) => Math.max(0.3, Math.min(1, 2.2 - Math.max(d.on[2].slip, d.on[3].slip)))
const lean = (ay) => Math.sign(ay) * Math.min(1, Math.abs(ay) / (CAR.grip * 9.81 * 0.92) / FEEL.turn[0]) ** (1 / FEEL.turn[1])

{
  const d = new Drive()
  let far = 0
  const at = {}
  go(
    d,
    () => input({ gas: foot(d) }),
    () => {
      far += d.u * T
      for (const v of [100, 200]) if (!at[v] && d.u * kmh > v) at[v] = at.t
      if (!at.q && far > 402) [at.q, at.qv] = [at.t, d.u * kmh]
      at.t = (at.t || 0) + T
      return at[200] && at.q
    },
  )
  tell('0 to 100 km/h, flat out', at[100], 's', 4.9, 6.6)
  tell('0 to 200 km/h', at[200], 's', 16, 25)
  tell('the first 402 metres', at.q, 's', 13, 15)
  go(d, input({ gas: 1 }), () => false, 90)
  tell('as fast as it goes', d.u * kmh, 'km/h', 245, 285)
}
for (const [v, lo, hi] of [
  [100, 37, 46],
  [160, 95, 122],
]) {
  const d = new Drive()
  d.roll_at(v / kmh)
  let far = 0
  go(d, input({ brake: 1 }), () => {
    far += d.u * T
    return d.u < 0.3
  })
  tell(`from ${v} km/h to a stop`, far, 'm', lo, hi)
}
// round and round on a bend that gets no tighter, a little faster all the time
{
  const d = new Drive()
  let most = 0,
    turned = [],
    e = 0
  d.roll_at(8)
  go(
    d,
    (t) => {
      const want = 60 // metres
      const ay = d.felt?.[1] ?? 0
      most = Math.max(most, ay)
      const k = d.r / Math.max(4, d.u)
      e += (1 / want - k) * T
      if (ay > 1 && ay < 9.5) turned.push([ay, d.wheel - (CAR.nose + CAR.tail) / want])
      return {
        gas: Math.max(0, Math.min(1, (8 + t * 0.6 - d.u) * 0.6)),
        brake: 0,
        steer: 0,
        wheel: (CAR.nose + CAR.tail) / want + (1 / want - k) * 3 + e * 9,
      }
    },
    () => false,
    30,
  )
  tell('most it can pull round a bend', most / 9.81, 'g', 0.84, 1.0)
  const near = (a) => {
    const l = turned.filter(([y]) => Math.abs(y - a) < 0.3)
    return l.reduce((s, x) => s + x[1], 0) / l.length
  }
  tell('more lock for every g, at an easy pace (it runs wide first)', ((near(4) - near(2)) / 2) * 9.81 * 57.3, 'deg', 0.3, 4.5)
}
// a quick turn of the wheel at speed: it must answer soon, and settle
{
  const d = new Drive()
  d.roll_at(110 / kmh)
  let peak = 0,
    first = 0,
    last = 0
  go(
    d,
    () => ({ gas: 0.25, brake: 0, steer: 0.45 }),
    (t) => {
      if (d.r > peak) peak = d.r
      if (!first && t > 0.05 && d.r > 0.05) first = t
      last = d.r
      return t > 3
    },
  )
  tell('110 km/h, a turn of the wheel: it answers after', first, 's', 0.05, 0.35)
  tell('... and swings past where it settles by', (peak / last - 1) * 100, '%', 0, 35)
}
// one lane to the left and back at 130, as a tidy driver would: it stays tidy
{
  const d = new Drive()
  d.roll_at(130 / kmh)
  let y = 0,
    head = 0,
    wide = 0,
    was = 0,
    sideways = 0
  go(
    d,
    (t) => {
      head += d.r * T
      y += (d.u * Math.sin(head) + d.w * Math.cos(head)) * T
      const to = t < 2.5 ? 3.44 * Math.min(1, t / 1.6) : 3.44 * Math.max(0, 1 - (t - 2.5) / 1.6)
      wide = Math.max(wide, Math.abs(y - to))
      sideways = Math.max(sideways, Math.abs(Math.atan2(d.w, d.u)))
      const go = d.u * Math.sin(head) + d.w * Math.cos(head),
        rate = (to - was) / T
      was = to
      return { gas: 0.3, brake: 0, steer: lean((to - y) * 1.6 + (rate - go) * 2.4), help: true }
    },
    () => false,
    6,
  )
  tell('130 km/h, one lane over and back: furthest off the line', wide, 'm', 0, 1.4)
  tell('... and never more sideways than', sideways * 57.3, 'deg', 0, 4)
}
// the things that make a rear-driven car what it is
const bend = (then, v = 100) => {
  const d = new Drive()
  d.roll_at(v / kmh)
  let base = 0,
    most = 0,
    slid = 0
  go(
    d,
    (t) => (t < 2.5 ? { gas: 0.42, brake: 0, steer: 0.62 } : then(t - 2.5, d)),
    (t) => {
      if (Math.abs(t - 2.4) < T) base = d.r / d.u
      if (t > 2.5 && t < 4.2) {
        most = Math.max(most, d.r / Math.max(5, d.u) / base)
        slid = Math.max(slid, -Math.atan2(d.w, Math.max(3, d.u)) * 57.3)
      }
      return t > 4.5
    },
  )
  return { most, slid, d }
}
{
  const held = bend(() => ({ gas: 0.42, brake: 0, steer: 0.62 })),
    lift = bend(() => ({ gas: 0, brake: 0, steer: 0.62 }))
  tell('in a bend, off the gas: it turns in tighter by', (lift.most / held.most - 1) * 100, '%', 4, 60)
  const second = bend((t, d) => ((d.auto = false), d.gear > 2 && d.shift(2), { gas: 1, brake: 0, steer: 0.75 }), 52)
  tell('second gear and all the gas in a bend: the tail steps out', second.slid, 'deg', 8, 90)
  const caught = bend(
    (t, d) => ((d.auto = false), d.gear > 2 && d.shift(2), t < 0.55 ? { gas: 1, brake: 0, steer: 0.7 } : { gas: 0.15, brake: 0, steer: 0 }),
    52,
  )
  tell('... hands and foot off in time, and it comes back', Math.abs(Math.atan2(caught.d.w, caught.d.u)) * 57.3, 'deg', 0, 6)
}
// ---- the same car with help, as it comes out of the box: a good driver's hands on the wheel and a careful foot
const askew = (d) => Math.abs(Math.atan2(d.w, Math.max(3, d.u))) * 57.3
{
  // half the stick is half of what it can do, whatever the speed
  const pull = [50, 90, 130, 170].map((v) => {
    const d = new Drive()
    let sum = 0
    d.roll_at(v / kmh)
    go(
      d,
      () => ({ gas: Math.max(0, Math.min(1, (v / kmh - d.u) * 0.6 + 0.12 + v * 0.0012)), brake: 0, steer: 0.4, help: true }),
      (t) => ((sum += t > 3 ? (d.r * d.u) / 60 : 0), t >= 4),
    )
    return sum / 9.81
  })
  tell('with help: a stick held at 40%, at 50 to 170 km/h', Math.min(...pull), 'g', 0.45, 0.7)
  tell('... and that is the same at every speed, but for', (Math.max(...pull) / Math.min(...pull) - 1) * 100, '%', 0, 20)
}
for (const [v, most] of [
  [90, 10],
  [130, 20],
  [170, 30],
]) {
  const d = new Drive()
  let turned = 0,
    back = 0
  d.roll_at(v / kmh)
  go(
    d,
    (t) => ({ gas: 0.3, brake: 0, steer: t < 2 ? 0.45 : 0, help: true }),
    (t) => {
      if (t < 2) turned = d.r
      else back = Math.min(back, d.r)
      return t > 4
    },
  )
  tell(`... let go of it at ${v} km/h: it swings back by`, (-back / turned) * 100, '%', 0, most)
}
for (const [what, v, wet, f, lo, hi] of [
  ['second gear and all the gas in a bend: the tail steps out', 72, 0, (t) => ({ gas: t > 1 ? 1 : 0.25, brake: 0, steer: 1 }), 7, 25],
  ['... in the rain', 60, 1, (t) => ({ gas: t > 1 ? 1 : 0.2, brake: 0, steer: 0.8 }), 2, 25],
  ['off the gas in a quick bend, all the way over', 126, 0, (t) => ({ gas: t > 1.2 ? 0 : 0.5, brake: 0, steer: 1 }), 2, 12],
  ['all the brake in a bend', 108, 0, (t) => ({ gas: t > 1 ? 0 : 0.4, brake: t > 1 ? 1 : 0, steer: 0.6 }), 2, 14],
  ['left, right and hands off, in the rain', 100, 1, (t) => ({ gas: 0.3, brake: 0, steer: t < 0.6 ? -1 : t < 1.4 ? 1 : 0 }), 1, 15],
]) {
  const d = new Drive()
  let most = 0
  d.roll_at(v / kmh)
  for (let t = 0; t < 5; t += T) {
    d.step(T, { ...f(t), help: true }, { ...FLAT, wet })
    if (d.u > 6) most = Math.max(most, askew(d))
  }
  tell('with help: ' + what, most, 'deg', lo, hi)
}
{
  const d = new Drive()
  go(d, input({ gas: 1, keys: true }), () => d.u > 27.8)
  tell('with a key for a gas pedal it still goes straight', Math.abs(d.w) + Math.abs(d.r), '', 0, 0.01)
  go(d, input({ brake: 1 }), () => d.gear < 0 && d.u < -2, 12)
  tell('stopped, and still on the brake: it backs up', -d.u * kmh, 'km/h', 3, 30)
}
{
  // nothing may ever run away: a minute of nonsense on every control
  const d = new Drive()
  let s = 7
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  let I = input({}),
    worst = 0
  d.roll_at(40)
  go(
    d,
    (t) => {
      if (Math.floor(t * 4) !== Math.floor((t - T) * 4))
        I = { gas: rnd() > 0.4 ? rnd() : 0, brake: rnd() > 0.7 ? 1 : 0, steer: rnd() * 2 - 1, shift: rnd() > 0.9 ? 1 : 0 }
      worst = Math.max(worst, Math.abs(d.felt?.[0] ?? 0), Math.abs(d.felt?.[1] ?? 0), Number.isFinite(d.u + d.w + d.r + d.rpm) ? 0 : 1e9)
      return I
    },
    () => false,
    60,
  )
  tell('a minute of nonsense: hardest it was ever pulled', worst / 9.81, 'g', 0.2, 1.35)
}
console.log(bad ? `✗ ${bad} of them missed` : '✓ it drives like the real thing')
process.exit(bad ? 1 : 0)
