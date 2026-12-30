// Drives for a while with no picture at all, and fails if anything happens that shouldn't: node tools/night.mjs
// The roads have to fit together. The car, driving itself, must not touch anything, and the others must not touch each other.
// Somebody with no idea how to drive must not break anything, and an ordinary player must be able to stay on the road.
import { load, drivers, dice } from './sim.mjs'
const { lib, net, lines, make } = await load(),
  { words, place, verdict } = lib,
  { by_itself, a_player, where } = drivers(net)

const T = 1 / 60
let bad = 0
const tell = (ok, what, more = '') => {
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${what.padEnd(66)} ${more}`)
}

// ---- the roads
{
  let S = 100,
    jump = 0,
    at = ''
  const seen = new Set(),
    rnd = dice(9)
  for (let i = 0, turn = true; i < 90000; i++) {
    const to = net.go(S, 2, turn)
    if (net.road(S) === net.road(to)) {
      const a = net.pos(S, 0, 0),
        b = net.pos(to, 0, 0),
        d = Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - 2)
      if (d > jump) [jump, at] = [d, where(S)]
    }
    seen.add(net.road(to).name)
    S = to
    if (i % 170 === 0) turn = rnd() < 0.5
  }
  tell(
    jump < 0.1 && seen.size === net.roads.length,
    'every road can be reached, and none has a gap',
    `${seen.size} roads, largest step ${jump.toFixed(3)} m at ${at}`,
  )
  let least = 99,
    step = 0
  for (const road of net.roads)
    for (let s = 0; s < road.L; s += 2) {
      const [a, b] = net.walls(road, s)
      least = Math.min(least, b - a)
    }
  for (const { from, at, road } of net.forks)
    for (let s = 0; s <= 38; s += 2) {
      const A = net.place(from, at + s),
        B = net.place(road, s),
        x = -3.44
      step = Math.max(step, Math.abs(A.p[1] + A.r[1] * x - B.p[1] - B.r[1] * (x + 3.44 + (s * s) / 1200)))
    }
  tell(
    least > 4.4 && step < 0.02,
    'there is always room, and no step where a road splits',
    `${least.toFixed(1)} m between the walls, ${(step * 100).toFixed(1)} cm`,
  )
}

// ---- it drives itself
for (const view of ['inside', 'behind']) {
  const S = make(),
    mins = 9
  if (view === 'behind') {
    S.jump(net.roads[1].from + 200, -1.72)
    S.film('behind')
  }
  const { ok, more } = by_itself(S, mins)
  tell(ok, `${mins} minutes by itself, filmed from ${view}: nobody touches anybody`, more)
}

// ---- somebody who can't drive
for (const keys of [false, true]) {
  const S = make(),
    rnd = dice(keys ? 6 : 5)
  let out = 0,
    broken = 0,
    still = 0,
    longest = 0
  for (let i = 0; i < 5 * 3600; i++) {
    if (i % 40 === 0) {
      const steer = (rnd() * 2 - 1) * (rnd() < 0.5 ? 0.4 : 1)
      Object.assign(S.input, {
        keys,
        gas: rnd() < 0.72 ? 1 : 0,
        brake: rnd() < 0.16 ? 1 : 0,
        steer: keys ? Math.round(steer) : steer,
        shift: rnd() < 0.03 ? 1 : 0,
      })
    }
    S.step(T)
    S.events.length = 0
    const { me, drive: D } = S,
      [a, b] = net.room(me.s, 0, me.d)
    if (![me.s, me.d, me.psi, D.u, D.w, D.r, D.rpm, S.op.ay].every(Number.isFinite)) broken++
    out = Math.max(out, a - me.d, me.d - b)
    still = Math.abs(me.v) < 0.7 && S.input.gas ? still + T : Math.abs(me.v) > 2 ? 0 : still
    longest = Math.max(longest, still)
  }
  tell(
    !broken && out <= 0 && longest < 9,
    `random ${keys ? 'keys' : 'stick'} for 5 minutes: never through a wall, never stuck for long`,
    `stood still ${longest.toFixed(1)} s at most`,
  )
}

// ---- an ordinary player
for (const [keys, kmh] of [
  [false, 100],
  [false, 130],
  [true, 100],
]) {
  const { walls, more } = a_player(make(), keys, kmh)
  tell(walls === 0, `an ordinary player with ${keys ? 'keys' : 'a stick'} at ${kmh} km/h stays off the walls`, more)
}

// ---- what is written on the tape makes sense, whatever it is
{
  const S = make(),
    kinds = [
      'pass',
      'steady',
      'bend',
      'tunnel',
      'bridge',
      'beside',
      'let',
      'shift',
      'follow',
      'sight',
      'clean',
      'close',
      'weave',
      'slide',
      'spin',
      'fast',
      'chime',
      'slam',
      'tail',
      'red',
      'nose',
      'wrong',
      'wall',
      'knock',
      'road',
      'all',
      'rain',
      'after',
      'roof',
      'wet',
      'swim',
      'blind',
      'wipe',
      'stop',
      'coffee',
      'neat',
      'patrol',
      'convoy',
      'dawn',
      'spill',
      'lap',
      'best',
      'laps',
      'tyres',
      'taxi',
      'grass',
      'gravel',
      'summit',
      'sea',
      'pins',
      'narrow',
      'scramble',
      'signal',
      'work',
      'rest',
    ],
    // which of them there are, for those that say what it was
    what = {
      sight: ['tower', 'wheel', 'twins', 'flare', 'flare2', 'dog', 'fuji'],
      road: ['bay', 'towers', 'link', 'loop', 'park', 'circuit', 'hakone', 'shonan', 'street'],
      work: ['gas', 'tyres', 'tune', 'body', 'store'],
      rest: ['pass', 'sea'],
    },
    read = []
  for (const kind of kinds)
    for (let k = 0; k < 16; k++) {
      S.tape.last = {}
      S.tape.waiting = null
      S.tape.mark(kind, (k % 5) / 4, {
        n: [1, 1, 2, 3, 4][k % 5],
        who: ['taxi', 'coupe', 'truck', 'saloon'][k % 4],
        kmh: 97,
        time: 78.426,
        rain: k % 3 === 1,
        wet: k % 4 < 2,
        what: what[kind]?.[k % what[kind].length],
      })
      S.tape.write(S.tape.waiting)
      // it goes to the shelf and comes back
      read.push(JSON.parse(JSON.stringify(S.tape.marks.at(-1))))
    }
  const said = read.map(words),
    odd = said.filter((s) => !s || /undefined|NaN|null|[{}]|\[object|^mark\.|\b(\w+) \1\b/.test(s) || !/^[A-Z0-9].*[.]$/.test(s))
  tell(!odd.length && S.tape.card().marks.length === 12, 'every line on the card is a sentence', odd.slice(0, 3).join(' | '))
  const ids = new Set(read.map((m) => 'mark.' + m.id)),
    never = Object.keys(lines.lines).filter((k) => k.startsWith('mark.') && !ids.has(k))
  tell(!never.length, 'and every line there is gets written some night', never.join(' '))
  const at = read
    .map(place)
    .concat(
      net.roads.flatMap((r) =>
        [50, 1000, 1500, 2500, 3000, 4100, 5000].map((s) => place({ at: S.tape.where(r.from + Math.min(s, r.L - 1)) })),
      ),
    )
  tell(
    at.every((s) => s && !s.startsWith('place.')),
    'every place has a name',
  )
  const words_ = ['none', 'cost', 'both', 'wild', 'loud', 'calm', 'quiet', 'plain'].map((word) => verdict({ word }))
  tell(
    words_.every((s) => !s.startsWith('word.')) && verdict(S.tape.card()).length > 5,
    'and the card ends with a word about the night',
    verdict(S.tape.card()),
  )
  // tomorrow the tape is still in the camera
  const kept = JSON.stringify(S.tape.pack()),
    other = make()
  other.tape.unpack(JSON.parse(kept))
  const same = (o) => JSON.stringify({ ...o.tape.card(), more: 0 })
  tell(same(other) === same(S), 'a tape that was put away reads the same the next day')
  other.tape.unpack({ marks: [{ kind: 'nonsense' }, null], sum: 'x', t: NaN })
  tell(other.tape.card().marks.length === 0, 'and one that is broken is an empty one')
}
console.log(bad ? `✗ ${bad} of them went wrong` : '✓ a quiet night')
process.exit(bad ? 1 : 0)
