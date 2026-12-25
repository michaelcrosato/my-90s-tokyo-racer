// Tries out the short jobs with nobody looking: node tools/rounds.mjs [id ...]
// Nobody may win one asleep, or by holding a single button down. And whoever does what it asks must be able to, with a stick and with
// keys, also when it takes them two seconds to see what it is about.
import { load } from './sim.mjs'
const { lib, net, make } = await load("export * from './rounds.js'"),
  { Round, ROUNDS, LIST } = lib,
  T = 1 / 60,
  L = -1.72,
  R = 1.72,
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LIST).filter((k) => LIST[k].kind === 'moment')
let bad = 0
const tell = (ok, id, what, more = '') => {
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${id.padEnd(9)} ${what.padEnd(56)} ${more}`)
}
// one of them, played by whoever `hands` is
const play = (id, keys, hands) => {
  const S = make(),
    job = new Round(S, id)
  S.loner = !ROUNDS[id].looks
  S.head = [0, 0]
  for (let i = 0; i < LIST[id].seconds * 60 && !job.over; i++) {
    Object.assign(S.input, { steer: 0, gas: 0, brake: 0, shift: 0 }, hands(S, i * T))
    S.input.keys = ROUNDS[id].help ?? keys
    S.step(T)
    S.events.length = 0
    job.step(T)
  }
  job.late()
  return job.over
}

// ---- asleep, or nearly
const LAZY = {
  nothing: {},
  gas: { gas: 1 },
  'half the gas': { gas: 0.5 },
  brake: { brake: 1 },
  'gas and left': { gas: 0.7, steer: -1 },
  'gas and right': { gas: 0.7, steer: 1 },
  'gas and a little left': { gas: 0.4, steer: -0.3 },
}
for (const id of ids) {
  const won = []
  for (const [name, i] of Object.entries(LAZY))
    for (const keys of [false, true]) if (play(id, keys, () => i).won) won.push(name + (keys ? ', with help' : ''))
  tell(!won.length, id, 'nobody wins it asleep', won.join('; '))
}

// ---- somebody who plays. What each job asks of them: a lane to be in, a speed, somewhere to look or to stop.
const gap = (S, c) => net.between(S.me.s, 0, c.s, 0, 400)[0],
  // round the next of these cars, on the side it isn't on
  round = (S, rows, from) => {
    const c = rows.map((k) => S.cars[k]).find((c) => gap(S, c) > -4)
    return c && gap(S, c) < from ? -c.lane : S.me.d > 0 ? R : L
  }
const PLAN = {
  exit: (S) => ({ lane: gap(S, S.cars[17]) < -5 ? L : R, v: 34, leave: true }),
  tower: (S, t) => ({ head: t < 1 ? 0 : -0.75 }),
  thread: (S, t, p) => ({ lane: round(S, [6, 3, 7], 38 + p.early * 14), v: 33 }),
  needle: (S, t, p) => ({ lane: L, v: 27.78 + p.off * 0.3, tight: true }),
  barrels: (S, t, p) => ({ lane: -0.4, stop: 19.3 + p.off * 1.2 - net.past(net.road(S.me.s), 2710, S.me.s - net.road(S.me.s).from) }),
  sideways: () => ({ slide: true }),
  level: (S) => ({ lane: R, v: 27 + clamp(gap(S, S.friend) * 0.32, -7, 9) }),
  stuck: () => ({ lane: R, v: 40 }),
  fast: (S, t, p) => ({ lane: round(S, [4, 6], 40 + p.early * 14), v: 90 }),
}
// Sees the road a fifth of a second late, looks a second ahead, and has a shaky thumb: the player of night.mjs, with a job to do.
const player = (id, seed, keys, wake) => {
  const rnd = dice(seed * 7919 + 13),
    some = () => rnd() + rnd() + rnd() - 1.5
  for (let i = 0; i < 9; i++) rnd()
  const p = { early: some(), off: some() },
    late = Math.round((0.2 + 0.1 * rnd()) * 60),
    seen = []
  let thumb = 0,
    shake = 0,
    key = 0,
    hold = 0,
    braking = false
  wake *= 0.7 + 0.6 * rnd()
  return (S, t) => {
    const { me, drive: D } = S,
      plan = t < wake ? {} : PLAN[id](S, t, p),
      u = Math.max(8, D.u)
    if (ROUNDS[id].looks) {
      S.head = [plan.head || 0, 0]
      return {}
    }
    if (plan.slide) {
      // into the next bend with everything it has, and then a little against it
      const side = Math.sign(net.at(net.go(me.s, 14)).k) || 1
      return { steer: Math.abs(Math.atan2(D.w, Math.max(3, D.u))) > 0.3 ? -side * 0.5 : side * (0.75 + 0.15 * p.off), gas: 1 }
    }
    const lane = plan.lane ?? (me.d > 0 ? R : L),
      leave = !!plan.leave && lane < 0,
      to = net.go(me.s, u, leave),
      [off] = S.bent(me, leave),
      same = net.road(to) === net.road(me.s),
      f = net.at(me.s),
      from = net.pos(me.s, me.d, 0),
      way = net.pos(to, same ? lane + off * 1.6 : R, 0).map((x, k) => x - from[k]),
      dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    seen.push([Math.atan2(dot(way, f.r), dot(way, f.t)) - me.psi, D.r, D.u])
    const [a, turn, v] = seen[Math.max(0, seen.length - late)],
      want = plan.v ?? 28
    let steer,
      gas = clamp((want - v) * (plan.tight ? 0.5 : 0.9) + 0.25, 0, 1),
      brake = clamp((v - want - 3) * 0.18, 0, 1)
    if (keys) {
      hold -= T
      if (hold <= 0) {
        const miss = (a - (net.at(net.go(me.s, u / 2, leave)).k * u) / 2) * u
        key = Math.abs(miss) > 0.7 ? Math.sign(miss) : 0
        hold = 0.09
      }
      steer = key
    } else {
      const pull = 2 * a * u - 0.25 * (turn * u - 2 * a * u),
        share = clamp(Math.abs(pull) / 11, 0, 1) * 0.34
      let s = 0
      while (s < 1 && 0.22 * s + 0.78 * s ** 2.3 < share) s += 0.01
      shake += (-shake * 3 + (rnd() - 0.5) * 9) * T
      thumb += (Math.sign(pull) * s * 0.9 + shake * 0.05 - thumb) * 14 * T
      steer = Math.abs(thumb) < 0.04 ? 0 : clamp(thumb, -1, 1)
    }
    if (plan.stop !== undefined) {
      const need = v ** 2 / (2 * Math.max(0.6, plan.stop))
      braking ||= need > 6.2 + p.early
      gas = braking ? (v < 2 && plan.stop > 2.5 ? 0.4 : 0) : 0.3
      brake = plan.stop < 1.2 ? 1 : braking ? clamp(need / 9.6, 0, 1) : 0
    }
    return keys ? { steer, gas: gas > 0.5 ? 1 : 0, brake: brake > 0.45 ? 1 : 0 } : { steer, gas, brake }
  }
}
const N = 10
for (const id of ids)
  for (const keys of ROUNDS[id].looks ? [false] : [false, true]) {
    const share = [0.5, 1.8].map(
      (wake) => Array.from({ length: N }, (_, i) => play(id, keys, player(id, i + 1, keys, wake)).won).filter(Boolean).length,
    )
    tell(
      share[0] >= N * 0.7 && share[1] >= N * 0.4,
      id,
      `can be done${ROUNDS[id].looks ? '' : keys ? ' with keys' : ' with a stick'}`,
      `${share[0]} of ${N}, and ${share[1]} of ${N} who wake up late`,
    )
  }
console.log(bad ? `✗ ${bad} things to look at` : '✓ every job has to be done, and can be')
process.exit(bad ? 1 : 0)
