// Machines that don't exist, to see whether the picture finds the right number of exposures on each of them (src/pace.js): it has to be on time, use what
// there is, settle, and not go up and down all evening. node tools/pace.mjs
import { Pace, LEVELS, FIRST } from '../src/pace.js'

const DOTS = 172800,
  work = (l) => LEVELS[l][0] * LEVELS[l][1] * DOTS,
  T = 1000 / 60
// base: milliseconds of a picture that has no scene in it; each: of one full exposure; cpu; lag: how late the browser says so; hz: of the screen
const play = ({ base = 2, each, cpu = 3, lag = 2, poll = 0, hz = 60, from = FIRST.coarse, minutes = 5, scene = () => 1, noise = 0.08 }) => {
  const p = new Pace(from, work),
    log = [],
    tick = 1000 / hz
  let t = 0,
    seed = 1,
    late = 0,
    pictures = 0,
    free = 0, // when the graphics card is done with what it has,
    said = 0 // and when the browser says so
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  let last = 0
  while (t < minutes * 60000) {
    const [n, part] = LEVELS[p.level],
      k = scene(t / 1000) * (1 + noise * (dice() - 0.5)),
      need = base + each * n * part * k,
      done = Math.max(t + cpu, free) + need
    // (what the browser says, and when)
    const told = poll ? Math.ceil(done / poll) * poll : done + lag
    p.took(cpu, told - Math.max(t + cpu, said))
    said = told
    free = done
    // the next picture comes with the next tick of the screen for which this program has time and the card isn't more than two pictures behind
    const next = Math.ceil((Math.max(t + cpu, done - 2 * Math.max(T, need), t + T * 0.92) - 0.01) / tick) * tick,
      gap = next - t
    if (t > 60000) {
      pictures++
      if (gap > T * 1.5) late++
    }
    t = next
    const to = p.step(t / 1000, last ? gap : T, T)
    last = 1
    if (to !== null) log.push([(t / 1000).toFixed(1), to])
  }
  return { level: p.level, settled: p.settled, changes: log.length, after: log.filter(([s]) => s > 60).length, late: late / pictures, log }
}
const best = ({ base = 2, each, room = T }) => LEVELS.findLastIndex(([n, k]) => base + each * n * k < room)

const MACHINES = {
  'a tablet of 2020': { each: 4 },
  'the same, and its browser says so late': { each: 4, lag: 7 },
  'the same, and its browser only looks every 100 ms': { each: 4, poll: 100 },
  'the same, saving its battery': { each: 4, hz: 30, room: 2 * T },
  'a phone of 2020': { each: 2.6, base: 3, cpu: 5 },
  'a slow phone': { each: 7, base: 4, cpu: 7 },
  'one that is too slow for anything': { each: 14, base: 9, cpu: 9, any: true },
  'a new tablet': { each: 0.7, lag: 5 },
  'a new phone with a quick screen': { each: 0.8, hz: 120, lag: 4 },
  'a laptop without a graphics card': { each: 2.4, from: FIRST.fine },
  'a good graphics card': { each: 0.25, base: 0.5, from: FIRST.fine },
  'an old laptop': { each: 9, base: 6, from: FIRST.fine },
}
let bad = 0
const say = (ok, what, more) => {
  console.log((ok ? '✓ ' : '✗ ') + what.padEnd(62), more)
  if (!ok) bad++
}
for (const [name, m] of Object.entries(MACHINES)) {
  const r = play(m),
    top = best(m)
  const ok = m.any ? r.level === 0 && r.changes < 6 : r.level <= top && r.level >= top - 1 && r.after <= 6 && (m.hz === 30 || r.late < 0.05)
  say(ok, name, `level ${r.level} of ${top}, ${r.changes} changes, ${r.after} after the first minute, ${(r.late * 100).toFixed(1)}% late`)
  if (!ok || process.argv[2] === 'log') console.log('   ', r.log.map(([t, l]) => `${t}s→${l}`).join(' '))
}
// and one that comes by the busiest place in town now and then
{
  const r = play({ each: 3, minutes: 12, scene: (t) => (t % 240 > 180 ? 1.9 : 1) })
  say(
    r.late < 0.06 && r.changes < 40,
    'a tablet that comes by the big crossing every four minutes',
    `${r.changes} changes in 12 minutes, ${(r.late * 100).toFixed(1)}% late`,
  )
}
process.exit(bad ? 1 : 0)
