// An hour at the circuit: does the car find its way round by itself, among the others and in the rain? Can somebody with a stick do it, and
// somebody with keys? What happens to those who miss a bend, and to those who stop in the pits? node tools/laps.mjs [part ...]
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { load, dice, stick } from './sim.mjs'
const T = 1 / 60,
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  parts = process.argv.slice(2)
let bad = 0
const tell = (ok, what, more = '') => {
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${what.padEnd(66)} ${more}`)
}
const { net, make, lib } = await load("export { Night, MORNING } from './night.js'; export * from './rounds.js'"),
  r = net.circuit,
  K = r.track,
  LONG = [2.2, 2.32, 3.4],
  WIDE = [0.86, 0.85, 1.08],
  sec = (v) => v.map((t) => t.toFixed(1)).join(', ')
// a night at the circuit, from s metres along it on
const night = (s, { rain = false, alone = false, clock = 0 } = {}) => {
  const S = make()
  S.weather.mode = rain ? 'rain' : 'dry'
  S.jump(r.from + s)
  S.hour = clock - S.t
  S.weather.settle(clock)
  if (alone)
    for (const c of [S.friend, ...S.laps.out]) {
      c.off = true
      c.again = 1e9
    }
  return S
}
// one step of it, and what everybody must never do: drive through each other
const watch = (S) => {
  const q = { laps: [], from: null, was: S.me.s - r.from, off: 0, hits: new Map(), top: 0, slow: 99 }
  q.step = () => {
    S.step(T)
    S.events.length = 0
    const s = S.me.s - r.from
    if (q.was < 96 && s >= 96 && s - q.was < 30) {
      if (q.from !== null) q.laps.push(S.t - q.from)
      q.from = S.t
    }
    q.was = s
    if (Math.abs(S.me.d) > 5.6 && !S.laps.near) q.off += T
    q.top = Math.max(q.top, S.me.v)
    q.slow = Math.min(q.slow, S.me.v)
    if (S.tick % 3) return
    const all = [S.me, S.friend, ...S.laps.out].filter((c) => !c.off)
    for (let i = 0; i < all.length; i++)
      for (let k = i + 1; k < all.length; k++) {
        const [a, b] = [all[i], all[k]],
          [ds, dd] = net.between(a.s, a.d, b.s, b.d, 12),
          // a mirror is nothing, a car inside another one is
          deep = Math.min(LONG[a.type] + LONG[b.type] - Math.abs(ds), WIDE[a.type] + WIDE[b.type] - Math.abs(dd))
        if (deep > 0.15) q.hits.set(`${a.row} and ${b.row}`, `${Math.round(a.s - r.from)} m, ${deep.toFixed(2)} deep`)
      }
  }
  return q
}
const hits = (q) => [...q.hits].map(([k, v]) => `${k} at ${v}`).join('; ')

// somebody who drives: sees everything a fifth of a second late, aims for a point on the line half a second ahead, and has a shaky thumb
const driver = (S, keys, pace, seed = 3) => {
  const rnd = dice(seed),
    seen = []
  let thumb = 0,
    shake = 0,
    key = 0,
    hold = 0
  return (to = null) => {
    const { me, drive: D } = S,
      s = me.s - r.from,
      u = Math.max(7, D.u),
      far = 4 + u * 0.5,
      aim = to ? to(s + far) : K.val(K.side, s + far),
      f = net.at(me.s),
      p = net.pos(me.s, me.d, 0),
      q = net.pos(net.go(me.s, far), aim, 0).map((x, k) => x - p[k]),
      along = q[0] * f.t[0] + q[2] * f.t[2],
      across = q[0] * f.r[0] + q[2] * f.r[2]
    seen.push([Math.atan2(across, along) - me.psi, Math.hypot(along, across)])
    const [a, l] = seen[Math.max(0, seen.length - 11)],
      pull = ((2 * Math.sin(a)) / l) * u * u, // what it takes to get there
      wet = S.laps.pace(me.s)
    if (keys) {
      hold -= T
      if (hold <= 0) {
        // on a key it is all or nothing, so it is tapped: as much of the time as one would hold a stick
        const want = Math.sign(pull) * stick(pull / wet ** 2)
        key = Math.abs(want) > 0.12 ? Math.sign(want) : 0
        if (Math.abs(S.drive.arm - want) < 0.1 || (S.drive.arm - want) * want > 0) key = 0
        hold = 0.07
      }
      S.input.steer = key
    } else {
      shake += (-shake * 3 + (rnd() - 0.5) * 9) * T
      thumb += (Math.sign(pull) * stick(pull / wet ** 2) + shake * 0.05 - thumb) * 14 * T
      S.input.steer = Math.abs(thumb) < 0.03 ? 0 : clamp(thumb, -1, 1)
    }
    const v = Math.min(K.val(K.top, s + u * 0.22) * pace * wet, Math.abs(me.d) > 6.5 ? 12 : 99),
      need = (v - D.u) * 2.2
    S.input.gas = keys ? +(need > 0) : clamp((need + D.held_back) / Math.max(1, D.reach), 0, 1)
    S.input.brake = need < -1.5 ? (keys ? 1 : clamp(-need / 9, 0, 1)) : 0
    Object.assign(S.input, { keys, help: true, along: keys })
  }
}

const TESTS = {
  // ---- nobody at the wheel
  itself: () => {
    for (const [rain, from, to, name] of [
      [false, 80, 92, 'by itself, among the others: lap after lap, and nobody touches anybody'],
      [true, 98, 116, 'the same in the rain'],
    ]) {
      const S = night(1500, { rain }),
        q = watch(S)
      for (let i = 0; i < 9 * 3600; i++) q.step()
      tell(q.laps.length > 3 && q.laps.every((t) => t > from && t < to) && !q.hits.size && q.off < 0.5, name, `${sec(q.laps)} s ${hits(q)}`)
    }
  },
  // ---- somebody at the wheel
  hands: () => {
    for (const [keys, pace, rain, most, name] of [
      [false, 0.86, false, 92, 'with a stick'],
      [true, 0.74, false, 108, 'with keys'],
      [false, 0.8, true, 125, 'with a stick, in the rain'],
    ]) {
      const S = night(1500, { rain, alone: true }),
        q = watch(S),
        go = driver(S, keys, pace)
      for (let i = 0; i < 7 * 3600; i++) {
        go()
        q.step()
      }
      const { laps } = S,
        marks = S.tape.marks.map((m) => m.kind)
      tell(
        q.laps.length > 2 && q.laps.every((t) => t < most) && q.off < 1.5,
        `${name}: round and round`,
        `${sec(q.laps)} s, ${q.off.toFixed(1)} s off the road`,
      )
      if (keys || rain) continue
      tell(
        /^\d'\d\d"\d\d$/.test(laps.board.last) && Math.abs(laps.last - q.laps.at(-1)) < 0.03 && laps.best <= Math.min(...q.laps) + 0.03,
        'the board shows the last lap and the best one',
        `${laps.board.last} and ${laps.board.best}`,
      )
      tell(
        marks.includes('lap') && marks.includes('laps'),
        'and the tape remembers them',
        S.tape.marks.map((m) => lib.words(m)).join(' / '),
      )
    }
  },
  // ---- somebody who misses a bend
  lost: () => {
    for (const [s, name] of [
      [380, 'straight on at the first bend'],
      [1105, 'straight on at the second hairpin'],
      [1790, 'straight on at the last bend'],
    ]) {
      const S = night(s, { alone: true }),
        q = watch(S),
        go = driver(S, false, 0.75)
      let far = 0,
        hard = 0
      const bang = S.bang.bind(S)
      S.bang = (k, what) => {
        hard = Math.max(hard, k)
        bang(k, what)
      }
      // asleep for a moment, then a foot on the brake, and back on to the road
      for (let i = 0; i < 40 * 60; i++) {
        if (i < 170) Object.assign(S.input, { steer: 0.001, gas: 0.2, brake: 0, keys: false, help: true, along: false })
        else go()
        S.idle = 0
        S.auto = false
        q.step()
        far = Math.max(far, Math.abs(S.me.d))
      }
      const [a, b] = K.walls(S.me.s - r.from, S.me.d),
        back = Math.abs(S.me.d) < 5.6 && S.me.v > 8
      tell(
        back && far > 8 && S.me.d > a && S.me.d < b,
        `${name}: into the gravel, and out again`,
        `${far.toFixed(1)} m from the middle, ${hard ? 'against the tyres' : 'stopped before the tyres'}, ${S.tape.marks.map((m) => m.kind).join(' ')}`,
      )
    }
    // the wall of the pits is solid, also where it begins
    let worst = 99,
      stopped = 0
    for (let d = 6.6; d < 10.2; d += 0.4) {
      const S = night(12, { alone: true })
      Object.assign(S.me, { s: r.from + 12, d, psi: 0 })
      S.drive.roll_at(30)
      let least = 99
      for (let i = 0; i < 240; i++) {
        Object.assign(S.input, { steer: 0.001, gas: 0.3, brake: 0, keys: false, help: true, along: false })
        S.idle = 0
        S.auto = false
        S.step(T)
        S.events.length = 0
        const at = K.near(S.me.s - r.from)
        // nobody is ever inside it
        if (at > 41 && at < 318) least = Math.min(least, Math.abs(S.me.d - 8.35))
      }
      worst = Math.min(worst, least)
      if (S.me.v < 12) stopped++
    }
    tell(
      worst > 0.8 && stopped > 2,
      'nobody drives through the wall of the pits',
      `${stopped} times into the tyres at its beginning, and never inside`,
    )
  },
  // ---- the pits
  pits: () => {
    const S = night(1900, { clock: 3300 }),
      q = watch(S),
      go = driver(S, false, 0.75),
      { laps } = S,
      seen = []
    let rest = 0,
      home = false
    for (let i = 0; i < 230 * 60; i++) {
      const at = K.near(S.me.s - r.from)
      if (!home && at > -70 && at < 170) {
        // in on the right, down the lane, and stop
        go((s) => {
          const a = K.near(s)
          return a < -44 ? K.val(K.side, s) : 12.2 - 7 * clamp((6 - a) / 50, 0, 1)
        })
        const v = at < 30 ? 17 : Math.min(11, Math.sqrt(2 * 2.4 * Math.max(0, 168 - at)))
        S.input.gas = S.me.v < v - 0.5 && at < 164 ? 0.35 : 0
        S.input.brake = S.me.v > v + 0.5 || at > 163 ? (S.me.v > 0.4 ? 0.4 : 0.2) : 0
      } else if (!home) go()
      if (laps.rest) {
        rest += T
        Object.assign(S.input, { steer: 0, gas: 0, brake: 0 })
        if (laps.asked.tyres && seen.at(-1) !== laps.asked.tyres) seen.push(laps.asked.tyres)
        if (rest > 26) {
          S.input.gas = 0.4
          home = true
        }
      } else if (home) {
        go((s) => {
          const a = K.near(s)
          return a > 100 && a < 330 ? 11.8 : a >= 330 && a < 392 ? 11.8 - 7.6 * ((a - 330) / 62) : K.val(K.side, s)
        })
        if (at > 100 && at < 335) S.input.gas = S.me.v < 14 ? 0.35 : 0
      }
      S.idle = 0
      S.auto = false
      q.step()
    }
    const marks = S.tape.marks.map((m) => m.kind)
    tell(rest > 25 && home, 'into the pits, and the engine goes off', `after ${rest.toFixed(0)} s it goes on`)
    tell(seen.join() === 'comes,looks,done' && marks.includes('tyres'), 'somebody has a look at the tyres', seen.join(', '))
    tell(q.laps.length >= 1 && !q.hits.size, 'out again, and round', `${sec(q.laps)} s ${hits(q)}`)
    // and in there the night can be wound on as well
    const { Night, MORNING } = lib,
      D = { sim: S, rec: {}, panel: { put() {} }, roll() {} },
      N = new Night(D)
    N.state = 'drive'
    N.from = { S: S.me.s, clock: 3300 }
    S.jump(r.from + 180)
    S.hour = 3300 - S.t
    Object.assign(S.me, { d: 12.2, psi: 0 })
    S.drive.roll_at(0)
    S.auto = false
    let t = 0
    for (; t < 90 && S.t + S.hour < MORNING; t += T) {
      Object.assign(S.input, { steer: laps.rest?.t > 1 ? 1 : 0, gas: 0, brake: 0 })
      S.idle = 0
      N.step(T)
      S.events.length = 0
    }
    tell(
      S.day > 0.9 && laps.rest && t < 40,
      'and there it gets light in seconds as well',
      `${t.toFixed(0)} s for ${((MORNING - 3300) / 3600).toFixed(1)} hours`,
    )
  },
  // ---- the two jobs 52in1 may deal: one lap without the grass, and three in a row
  jobs: () => {
    const { Round, LIST } = lib,
      play = (id, hands) => {
        const S = make(),
          job = new Round(S, id),
          go = hands(S)
        S.weather.mode = 'dry'
        S.loner = true
        for (let i = 0; i < LIST[id].seconds * 60 && !job.over; i++) {
          go()
          S.step(T)
          S.events.length = 0
          job.step(T)
        }
        const t = S.t - job.from
        job.late()
        return { won: job.over.won, score: job.over.score, t }
      }
    for (const id of ['lap', 'laps']) {
      const lazy = [{}, { gas: 1 }, { gas: 0.5 }, { gas: 0.4, steer: 0.3 }, { brake: 1 }].filter(
        (i) => play(id, (S) => () => Object.assign(S.input, { steer: 0, gas: 0, brake: 0, keys: false, help: true, along: false }, i)).won,
      )
      const done = [
        ['stick', false, 0.84],
        ['stick, gently', false, 0.74],
        ['keys', true, 0.74],
      ].map(([name, keys, pace]) => [name, play(id, (S) => driver(S, keys, pace))])
      tell(
        !lazy.length && done.every(([, r]) => r.won),
        `"${LIST[id].goal}": not asleep, but with a stick or keys`,
        done.map(([name, r]) => `${name} ${r.score} in ${r.t.toFixed(0)} s`).join(', '),
      )
    }
  },
  // ---- the others
  others: () => {
    const S = night(1500),
      q = watch(S),
      go = driver(S, false, 0.6)
    // slowly round, and everybody comes past, the taxi as well
    for (let i = 0; i < 8 * 3600; i++) {
      go()
      q.step()
    }
    const marks = S.tape.marks.map((m) => m.kind)
    tell(
      marks.includes('taxi') && !q.hits.size,
      'slowly round: everybody comes past, and nobody touches you',
      `${sec(q.laps)} s ${hits(q)} ${marks.join(' ')}`,
    )
    // asleep in the middle of the track
    const Z = night(1500),
      z = watch(Z)
    for (let i = 0; i < 100 * 60; i++) {
      Object.assign(Z.input, { steer: 0, gas: 0, brake: Z.me.v > 0.4 ? 0.29 : 0.2, keys: false, help: true, along: false })
      Z.idle = 0
      Z.auto = false
      z.step()
    }
    tell(!z.hits.size && Math.abs(Z.me.v) < 1, 'somebody stops in the middle of the straight: they drive round', hits(z))
    // and back to the city: they stay here
    Z.jump(net.loop.from + 560)
    for (let i = 0; i < 600; i++) Z.step(T)
    tell(
      !Z.cars.some((c) => c.run) && Z.friend.run === null && !Z.laps.here,
      'back in the city nobody from the circuit is there',
      `${Z.cars.filter((c) => !c.off).length} cars`,
    )
  },
}

if (parts.length) for (const p of parts) TESTS[p]()
else {
  // side by side, each in a process of its own
  const said = await Promise.all(
    Object.keys(TESTS).map(
      (p) =>
        new Promise((done) => {
          const c = spawn(process.execPath, [fileURLToPath(import.meta.url), p])
          let out = ''
          c.stdout.on('data', (d) => (out += d))
          c.stderr.on('data', (d) => (out += d))
          c.on('close', (code) => done([out, code]))
        }),
    ),
  )
  for (const [out, code] of said) {
    process.stdout.write(out)
    if (code) bad++
  }
  console.log(bad ? `✗ ${bad} of them went wrong` : '✓ an hour at the circuit')
}
process.exit(bad ? 1 : 0)
