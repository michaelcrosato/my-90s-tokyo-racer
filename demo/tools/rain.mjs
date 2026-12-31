// Rainy nights with no picture at all: node tools/rain.mjs
// The same number has to give everybody the same showers, the wipers have to know when they are needed, a wet road has to be as
// slippery as one was in 1993 and no worse, and nobody may hit anybody because of it.
import { load, drivers } from './sim.mjs'
const { lib, net, make } = await load("export * from './weather.js'; export { Drive } from './drive.js'"),
  { Weather, Glass, Drive } = lib,
  { by_itself, a_player } = drivers(net, lib)

const T = 1 / 60,
  OPEN = net.roads[1].from + 1500, // on the bridge
  DEEP = net.loop.from + 1700 // in the long tunnel
let bad = 0
const tell = (ok, what, more = '') => {
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${what.padEnd(74)} ${more}`)
}
const range = (what, value, unit, lo, hi) =>
  tell(value >= lo && value <= hi, what, `${value.toFixed(value < 10 ? 2 : 0)} ${unit} (${lo} to ${hi})`)
const night = (mode, seed = 7) => Object.assign(new Weather(net), { mode, seed })

// ---- the weather
{
  const a = night('change', 4711),
    b = night('change', 4711)
  let off = 0
  a.settle(0)
  for (let t = 0; t < 900; t += T) a.step(T, t, { s: OPEN, v: 25 })
  // somebody else, who sits in a tunnel with the wipers off and whose machine makes fewer pictures
  b.glass.mode = 'off'
  b.settle(0)
  for (let t = 0; t < 900; t += T * 3) b.step(T * 3, t, { s: DEEP, v: 0 })
  off = Math.max(Math.abs(a.rain - b.rain), Math.abs(a.wet - b.wet))
  const c = night('change', 4711)
  c.settle(900)
  off = Math.max(off, Math.abs(c.rain - a.rain), Math.abs(c.wet - a.wet), Math.abs(c.pool - a.pool))
  tell(off < 0.03, 'one number, one weather: whoever looks, however, and from when on', `${off.toFixed(3)} apart`)

  let rainy = 0,
    all = 0,
    soon = 0
  for (let seed = 0; seed < 300; seed++) {
    const w = night('change', seed * 331)
    let seen = false
    for (let t = 0; t < 1200; t += 15) {
      const r = w.fall(t)
      all++
      if (r > 0.1) rainy++
      if (r > 0.1 && t < 480) seen = true
    }
    if (seen) soon++
  }
  range('of a changing night it rains', (rainy / all) * 100, '%', 15, 45)
  range('... and within eight minutes on so many nights', (soon / 300) * 100, '%', 65, 95)
  let late = 0
  for (const clock of [0, 40, 777, 3000, 9000])
    for (let i = 0; i < 40; i++) {
      const w = night('change', 1)
      w.seed = w.soon(clock)
      const first = [...Array(150).keys()].find((t) => w.fall(clock + t) > 0.05) ?? 999
      if (w.fall(clock) > 0.02 || first > 115 || first < 20) late++
    }
  tell(!late, "somebody's first night begins dry, and soon the first drops fall", late || '')
}
{
  const w = night('dry'),
    here = { s: OPEN, v: 0 }
  w.settle(0)
  for (let i = 0; i < 600; i++) w.step(T, 5, here, true)
  const before = w.rain + w.wet
  w.turn('rain')
  for (let i = 0; i < 4 / T; i++) w.step(T, 5, here, true)
  const wet = w.wet > 0.8 && w.rain > 0.5
  w.turn('dry')
  for (let i = 0; i < 4 / T; i++) w.step(T, 5, here, true)
  tell(before === 0 && wet && w.rain < 0.02 && w.wet < 0.05, 'the glass on the dashboard works at once, also while the tape is held')
  w.mode = 'rain'
  w.settle(0)
  tell(
    w.open(OPEN) === 1 && w.damp(OPEN) === 1 && w.open(DEEP) === 0 && w.slick(DEEP, 40) < 0.02 && w.care(DEEP) > 0.99,
    'and in a tunnel it is dry',
  )
}

// ---- the wipers
{
  const minute = (mode, rain, v = 25) => {
    const g = new Glass()
    g.mode = mode
    let n = 0,
      most = 0
    for (let t = 0; t < 70; t += T) {
      g.step(T, rain, v)
      if (t > 10) {
        n += g.said.filter((x) => x.startsWith('wipe')).length / 2
        most = Math.max(most, g.load)
      }
      g.said.length = 0
    }
    return { n, most, g }
  }
  tell(minute('auto', 0).n === 0 && minute('off', 0.9).n === 0, 'the wipers rest when it is dry, and when they are off')
  const few = minute('auto', 0.12),
    many = minute('auto', 0.95),
    slow = minute('slow', 0),
    fast = minute('fast', 0)
  range('in a drizzle they go by themselves', few.n, 'times a minute', 8, 30)
  range('... and in a downpour', many.n, 'times a minute', 55, 75)
  tell(few.most < 0.3 && many.most < 0.3, '... so there is never much on the glass', `${few.most.toFixed(2)}, ${many.most.toFixed(2)}`)
  range('slow', slow.n, 'times a minute', 38, 48)
  range('fast', fast.n, 'times a minute', 60, 72)
  const g = fast.g
  g.mode = 'off'
  for (let i = 0; i < 2 / T; i++) g.step(T, 0, 25)
  tell(g.up === 0 && g.turn === 0, 'switched off, they lie down first')
}

// ---- a car of the time on a wet road
{
  const road = (wet) => ({ bank: 0, slope: 0, wet }),
    stop = (wet) => {
      const d = new Drive()
      let far = 0
      d.roll_at(100 / 3.6)
      while (d.u > 0.3) {
        d.step(T, { gas: 0, brake: 1, steer: 0 }, road(wet))
        far += d.u * T
      }
      return far
    },
    pull = (wet, keys) => {
      const d = new Drive()
      let most = 0
      d.roll_at(25)
      for (let i = 0; i < 1500; i++) {
        d.step(T, { gas: 0.35, brake: 0, steer: keys ? 1 : Math.min(1, i / 1100), keys }, road(wet))
        most = Math.max(most, Math.abs(d.ay) / 9.81)
      }
      return [most, Math.abs(Math.atan2(d.w, Math.max(3, d.u))) * 57.3]
    }
  range('from 100 km/h to a stop on a wet road', stop(1), 'm', 52, 64)
  range('... and where it stands in puddles', stop(1.4), 'm', 62, 82)
  range('most it can pull round a wet bend', pull(1)[0], 'g', 0.58, 0.74)
  const [g, sideways] = pull(1, true)
  tell(
    g > 0.4 && sideways < 6,
    'with keys, held all the way over, it goes round and stays straight',
    `${g.toFixed(2)} g, ${sideways.toFixed(1)}°`,
  )
  const w = night('rain')
  w.settle(0)
  tell(w.slick(OPEN, 25) <= 1.001 && w.slick(OPEN, 50) > 1.2, 'at 90 km/h the tyres reach the road, at 180 they begin to swim')
}

// ---- it drives itself through it
for (const [view, mode, mins] of [
  ['inside', 'rain', 8],
  ['behind', 'change', 8],
]) {
  const S = make()
  S.weather.mode = mode
  S.weather.seed = S.weather.soon(0, 1)
  S.jump(net.roads[1].from + 200, -1.72)
  if (view === 'behind') S.film('behind')
  S.weather.settle(0)
  let wet = 0
  const { ok, more } = by_itself(S, mins, () => {
    if (S.weather.slick(S.me.s, S.me.v) > 0.5) wet += T
  })
  tell(
    ok && wet > 60,
    `${mins} minutes by itself, ${mode === 'rain' ? 'all in the rain' : 'in and out of showers'}: nobody touches anybody`,
    `${Math.round(wet / 60)} on a wet road. ${more}`,
  )
}

// ---- and so can an ordinary player, who sees that the road is wet
for (const [keys, kmh] of [
  [false, 100],
  [true, 100],
]) {
  const S = make()
  S.weather.mode = 'rain'
  S.weather.settle(0)
  const { walls, more } = a_player(S, keys, kmh, 4)
  tell(walls === 0, `an ordinary player with ${keys ? 'keys' : 'a stick'} at ${kmh} km/h stays off the walls in the rain`, more)
}

// ---- what the tape makes of it
{
  const drive = (setup, secs, each = () => {}) => {
    const S = make()
    S.weather.mode = 'dry'
    S.weather.settle(0)
    setup(S)
    // nobody else is about
    S.friend.off = true
    S.friend.again = 1e9
    for (const c of S.cars) if (c !== S.me && c !== S.friend) Object.assign(c, { off: true, again: 1e9, once: true, stay: false })
    S.auto = false
    for (let i = 0; i < secs * 60; i++) {
      S.idle = 0
      each(S, i / 60)
      // straight on, by looking where the lane goes
      const m = S.me,
        u = Math.max(8, S.drive.u),
        f = net.at(m.s),
        p = net.pos(m.s, m.d, 0),
        q = net.pos(net.go(m.s, u, false), 1.72, 0).map((x, k) => x - p[k]),
        a = Math.atan2(q[0] * f.r[0] + q[1] * f.r[1] + q[2] * f.r[2], q[0] * f.t[0] + q[1] * f.t[1] + q[2] * f.t[2]) - m.psi
      S.input.steer = Math.max(-1, Math.min(1, a * 5 - S.drive.r * 1.2))
      Object.assign(S.input, { keys: true, help: true, along: true })
      S.input.gas = m.v < (S.pace_ ?? 25) ? 0.7 : 0
      S.step(T)
      S.events.length = 0
    }
    return new Set(S.tape.marks.map((m) => m.kind))
  }
  const at = (road, s) => (S) => S.jump(net.roads[road].from + s, 1.72),
    has = (set, ...kinds) => kinds.filter((k) => !set.has(k))
  let miss = has(
    drive(at(1, 1000), 200, (S, t) => {
      if (Math.abs(t - 10) < T) S.weather.turn('rain')
      if (Math.abs(t - 70) < T) S.weather.turn('dry')
      if (t > 70) S.weather.glass.mode = 'slow'
    }),
    'rain',
    'after',
    'wipe',
  )
  tell(!miss.length, 'the tape notices when it begins to rain, when it stops, and that the wipers still go', miss.join(' '))
  const rainy = (S) => {
    S.weather.mode = 'rain'
    S.weather.settle(0)
  }
  miss = has(
    drive((S) => (at(0, 500)(S), rainy(S)), 175),
    'roof',
    'wet',
  )
  tell(!miss.length, '... a tunnel in the rain, and two gentle minutes of it', miss.join(' '))
  miss = has(
    drive((S) => (at(1, 1000)(S), rainy(S), (S.weather.glass.mode = 'off')), 40),
    'blind',
  )
  tell(!miss.length, '... that the wipers are off', miss.join(' '))
  miss = has(
    drive((S) => (at(1, 700)(S), rainy(S), (S.pace_ = 52)), 45),
    'swim',
  )
  tell(!miss.length, '... and that the car swims', miss.join(' '))
}
console.log(bad ? `✗ ${bad} of them went wrong` : '✓ a wet night')
process.exit(bad ? 1 : 0)
