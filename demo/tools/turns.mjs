// How the car gets home from the parking area when nobody drives it: node tools/turns.mjs
// From wherever it stands there has to be a way out that touches nothing. And whoever has driven about there without any sense, and then
// lets go of everything, has to be taken home, past everybody else and without running anybody over.
import { load } from './sim.mjs'
const { lib, net, make } = await load(`export { way_out, HALF, WIDE } from './turns.js'`),
  { way_out, HALF, WIDE } = lib,
  { park } = net,
  T = 1 / 60,
  walls = (at) => net.walls(park, at + park.lot.from)
let bad = 0
const tell = (ok, what, more = '') => {
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${what.padEnd(66)} ${more}`)
}

// ---- from everywhere. How far does a car stand in a wall there? (Less than nothing: not at all.)
const deep = ([at, d, psi]) => {
  let most = -9
  for (let i = 0; i <= 8; i++)
    for (const y of [-WIDE[0], WIDE[0]]) {
      const x = HALF[0] * (i / 4 - 1),
        [a, b] = walls(at + x * Math.cos(psi) - y * Math.sin(psi)),
        e = d + x * Math.sin(psi) + y * Math.cos(psi)
      most = Math.max(most, a - e, e - b)
    }
  return most
}
{
  const from = []
  for (let at = -20; at < 232; at += 13)
    for (let a = -180; a < 180; a += 20) {
      const psi = (a * Math.PI) / 180 + 0.01
      for (let d = -6.5; d < 9; d += 1.7) if (deep([at, d, psi]) < 0) from.push([at, d, psi])
      // and right up against the kerb, and against the noses of the others
      for (const go of [-0.05, 0.05]) {
        let d = -1
        while (deep([at, d + go, psi]) < 0) d += go
        if (deep([at, d, psi]) < 0) from.push([at, d, psi])
      }
    }
  let none = '',
    over = 0,
    jumps = 0,
    long = 0
  const t0 = performance.now()
  for (const p of from) {
    const legs = way_out(p, walls, [], [-1.9, 2.4])
    if (!legs) {
      none ||= p.map((v) => v.toFixed(2)).join(', ')
      continue
    }
    let was = p
    for (const { P } of legs)
      for (const q of P) {
        if (Math.hypot(q[0] - was[0], q[1] - was[1]) > 0.28 || Math.abs(q[2] - was[2]) > 0.06) jumps++
        over = Math.max(over, deep(q))
        was = q
      }
    if (legs.length && (Math.abs(Math.sin(was[2])) > 0.12 || Math.cos(was[2]) < 0 || was[1] < -2.1 || was[1] > 2.6)) jumps++
    long = Math.max(
      long,
      legs.reduce((n, { P }) => n + P.length / 4, 0),
    )
  }
  tell(
    from.length > 1500 && !none && !jumps && over < 0.5,
    `there is a way out, from ${from.length} places`,
    none ||
      `at most ${long.toFixed(0)} m, ${over.toFixed(2)} m over a kerb, ${((performance.now() - t0) / from.length).toFixed(1)} ms${jumps ? `, ${jumps} jumps` : ''}`,
  )
}

// ---- without any sense
for (const seed of [31, 37, 54, 56]) {
  let q = seed * 7919 + 13
  const r = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff,
    S = make(),
    L = S.lot,
    wild = 30 + r() * 15,
    under = new Set()
  S.weather.mode = seed % 2 ? 'rain' : 'dry'
  S.stops = 1
  S.t += r() * 500
  S.jump(park.from + park.lot.from + 20 + r() * 150, -6 + r() * 9)
  L.stays = 6
  let next = 0,
    want = null,
    out = 0,
    t = 0
  for (; t < 330 && out < 5; t += T) {
    const I = { steer: 0, gas: 0, brake: 0, keys: false }
    if (t < wild && L.near) {
      if (t > next) {
        want = r() < 0.12 ? null : { steer: r() * 2 - 1, gas: r() < 0.45 ? r() ** 2 : 0, brake: r() < 0.35 ? r() : 0, keys: r() < 0.5 }
        next = t + (want ? 0.3 + r() * 1.7 : 1 + r() * 11)
      }
      if (want) {
        S.idle = 0
        S.auto = false
        Object.assign(I, want)
      }
    }
    Object.assign(S.input, I)
    S.step(T)
    S.events.length = 0
    if (!L.near) out += T
    for (const f of L.folk)
      for (const c of [S.me, S.friend, ...L.cars]) {
        if (f.off || c.off || c.out) continue
        const a = f.at - L.at(c),
          b = f.d - c.d,
          p = c.psi || 0
        if (Math.abs(a * Math.cos(p) + b * Math.sin(p)) < HALF[c.type] && Math.abs(b * Math.cos(p) - a * Math.sin(p)) < WIDE[c.type])
          under.add(f.i)
      }
  }
  tell(
    out >= 5 && !under.size && [S.me.s, S.me.d, S.me.psi].every(Number.isFinite),
    `somebody without any sense is taken home (${seed})`,
    out
      ? `after ${t.toFixed(0)} s${under.size ? ', but over ' + under.size : ''}`
      : `still at ${L.at(S.me).toFixed(0)}, ${S.me.d.toFixed(1)}, ${S.me.psi.toFixed(2)}`,
  )
}
console.log(bad ? `✗ ${bad} of them went wrong` : '✓ everybody is home')
process.exit(bad ? 1 : 0)
