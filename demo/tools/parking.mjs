// A visit to the parking area with no picture: node tools/parking.mjs
// The car pulls in by itself, stands there for a while, and goes home with the others; somebody else parks between two cars and backs
// out again; and somebody waits until it gets light. Nobody may touch anybody, and nobody may get stuck.
import { load, drivers } from './sim.mjs'
const { lib, net, make } = await load(`export { Night } from './night.js'; export { PLACES } from './chart.js'`),
  { where } = drivers(net),
  T = 1 / 60,
  HALF = [2.2, 2.32, 3.4],
  WIDE = [0.86, 0.85, 1.08]
let bad = 0
const tell = (ok, what, more = '') => {
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${what.padEnd(78)} ${more}`)
}
// somewhere on the way in: s metres after the road turns off
const arrive = (s, d = -1.72, o = {}) => {
  const S = make()
  S.weather.mode = o.rain ? 'rain' : 'dry'
  S.stops = 1
  S.jump((o.road || net.park).from + s, d)
  S.t += o.t || 0
  S.heard = []
  const bang = S.bang.bind(S)
  S.bang = (k, what) => {
    S.heard.push(`${what} at ${where(S.me.s)}`)
    bang(k, what)
  }
  return S
}
// do two cars stand in each other? With corners, because here they stand across the way as well.
const corners = (c) =>
  [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ].map(([a, b]) => {
    const p = c.psi || 0,
      x = a * (HALF[c.type] - 0.12),
      y = b * (WIDE[c.type] - 0.12)
    return [c.s + x * Math.cos(p) - y * Math.sin(p), c.d + x * Math.sin(p) + y * Math.cos(p)]
  })
const inside = (a, b) => {
  const A = corners(a),
    B = corners(b)
  for (const P of [A, B])
    for (let i = 0; i < 4; i++) {
      const [x0, y0] = P[i],
        [x1, y1] = P[(i + 1) % 4],
        n = [y1 - y0, x0 - x1],
        on = (Q) => Q.map(([x, y]) => (x - x0) * n[0] + (y - y0) * n[1]),
        [p, q] = [on(A), on(B)]
      if (Math.max(...p) < Math.min(...q) || Math.max(...q) < Math.min(...p)) return false
    }
  return true
}
const crowd = (S) =>
  [S.me, S.friend, ...S.lot.cars, ...S.cars.slice(2)].filter((c, i, all) => !c.off && c.dir > 0 && all.indexOf(c) === i && S.lot.on(c, 60))
const run = (S, secs, each = () => {}) => {
  const seen = { over: '', most: 0, broken: 0, traffic: '', horns: 0 }
  for (let i = 0; i < secs * 60; i++) {
    if (each(S, i * T, seen) === false) break
    S.step(T)
    seen.horns += S.events.filter((e) => e === 'horn').length
    S.events.length = 0
    if (![S.me.s, S.me.d, S.me.psi, S.op.ay, S.op.ap, ...S.lot.folk.flatMap((f) => [f.at, f.d, f.face, ...f.now])].every(Number.isFinite))
      seen.broken++
    for (const c of S.cars)
      if (c !== S.me && c !== S.friend && !c.parked && !c.off && net.road(c.s) === net.park) seen.traffic = `${c.row} at ${where(c.s)}`
    if (i % 6) continue
    const all = crowd(S)
    all.forEach((a, k) => {
      for (const b of all.slice(k + 1))
        if ((a.way || b.way || a === S.me || b === S.me) && Math.abs(a.s - b.s) < 9 && inside(a, b))
          seen.over = `${a.row} in ${b.row} at ${where(a.s)}, ${S.t.toFixed(0)} s`
    })
    // nobody walks where cars drive, and no car goes where somebody stands
    for (const f of S.lot.folk) {
      if (f.off) continue
      if (f.d > -7.6 && f.d < 5.3) seen.over ||= `somebody on the way at ${f.at.toFixed(0)}, ${f.d.toFixed(1)}`
      for (const c of all) {
        const a = f.at - S.lot.at(c),
          b = f.d - c.d,
          p = c.psi || 0
        if (
          Math.abs(a * Math.cos(p) + b * Math.sin(p)) < HALF[c.type] + 0.1 &&
          Math.abs(b * Math.cos(p) - a * Math.sin(p)) < WIDE[c.type] + 0.1
        )
          seen.over ||= `${c === S.me ? 'you' : c === S.friend ? 'the friend' : c.row} in somebody at ${f.at.toFixed(0)}, ${f.d.toFixed(1)}`
      }
    }
  }
  return seen
}

// ---- by itself, there and back
for (const [name, o] of [
  ['on a dry night', { t: 0 }],
  ['with the camera in the car behind', { t: 300, behind: true }],
  ['in the rain', { t: 900, rain: true }],
]) {
  const S = arrive(2300, -1.72, { ...o, road: net.roads[1] }),
    log = []
  if (o.behind) S.film('behind')
  let stood = 0,
    convoy = 0
  const seen = run(S, 330, () => {
    const L = S.lot
    if (L.rest) stood += T
    convoy = Math.max(convoy, L.convoy.filter((c) => c.out).length)
    for (const [k, on] of Object.entries({
      stood: !!L.rest,
      coffee: L.asked.coffee === 'yours',
      closed: !!L.closing?.told,
      left: stood > 5 && !L.near,
    }))
      if (on && !log.includes(k)) log.push(k)
    return !(log.includes('left') && net.road(S.me.s) !== net.park && S.me.s - net.roads[1].from > 3700)
  })
  const wants = o.rain ? ['stood', 'closed', 'left'] : ['stood', 'coffee', 'closed', 'left']
  tell(
    wants.every((k) => log.includes(k)) && !seen.over && !seen.broken && !seen.traffic && !S.heard.length,
    `pulls in, stands there, and goes home with the others, ${name}`,
    `${stood.toFixed(0)} s, ${convoy} in the convoy ${wants.filter((k) => !log.includes(k)).join(' ')} ${seen.over} ${seen.traffic} ${S.heard[0] || ''}${seen.broken ? ' broken' : ''}`,
  )
  // and once you are far enough away, the next evening begins there
  if (o.t) continue
  let n = 0
  while (S.lot.nights < 3 && n++ < 60 * 300) {
    S.step(T)
    S.events.length = 0
  }
  tell(
    S.cars.length === 24 &&
      S.lot.cars.filter((c) => !c.off).length > 18 &&
      S.lot.folk.every((f) => !f.off && !f.leaves && !f.path) &&
      S.lot.stays === 100,
    'later that night everybody is there again',
    `after ${Math.round(n / 60)} s, ${S.cars.length} cars on the road`,
  )
}

// ---- wherever you stop, your friend finds a place that is nobody else's, and so does whoever comes later
for (const [name, at, d, psi] of [
  ['at the kerb, by the machines', 126, -6.45, 0],
  ['at the kerb, further on', 165, -6.45, 0],
  ['just before the way out', 180, -6.45, 0],
  ['in one of the free bays', 131.3, 8, Math.PI / 2],
]) {
  const S = arrive(net.park.lot.from + at, d),
    L = S.lot,
    c = S.friend
  Object.assign(S.me, { psi, v: 0 })
  S.drive.roll_at(0)
  Object.assign(c, { s: net.go(S.me.s, 11), d: -1.72, lane: -1.72, v: 0, off: false, over: undefined, vo: 0 })
  const seen = run(S, 66, () => {
      S.idle = 0
      S.auto = false
      Object.assign(S.input, { steer: 0, gas: 0, brake: L.rest ? 0 : 0.3 })
      if (L.rest) L.stood = Math.max(L.stood, 27) // the next one is on its way already
    }),
    first = L.cars.find((o) => o.comes)
  tell(
    (L.guest === 'parked' || at === 180) && first.bay === 61 && !first.way && !seen.over && !seen.horns && !seen.broken,
    `you stop ${name}: everybody finds a place`,
    `the friend at ${L.at(c).toFixed(0)}, ${c.d.toFixed(1)} ${seen.over} ${seen.horns ? seen.horns + ' horns' : ''}`,
  )
}

// ---- somebody who parks: nose first into one of the free bays, and out again backwards. With a stick, and with keys.
for (const keys of [false, true]) {
  const S = arrive(net.park.lot.from + 100, -3.4),
    L = S.lot,
    D = S.drive
  S.friend.off = true
  S.friend.again = 1e9
  S.me.v = 4
  D.roll_at(4)
  let mode = 'in',
    since = 0
  let tap = 0,
    down = 0
  const seen = run(S, 100, (S, t) => {
    const { me } = S,
      I = S.input,
      at = L.at(me),
      go = (v) => {
        I.gas = Math.max(0, Math.min(0.5, (v - D.u) * 0.4 + 0.05))
        I.brake = D.u > v + 0.4 ? 0.3 : 0
      }
    S.idle = 0
    I.steer = I.gas = I.brake = 0
    if (mode === 'in') {
      // round to the right, so that the nose points into the bay at 132.6
      const want = at < 125.2 ? 0 : Math.PI / 2
      I.steer = Math.max(-1, Math.min(1, (want - me.psi) * 2.4))
      if (me.d < 7.2) go(2.6)
      else {
        I.brake = 0.4
        if (Math.abs(D.u) < 0.3) {
          mode = 'stand'
          since = t
        }
      }
    } else if (mode === 'stand') {
      if (L.rest?.t > 4) {
        mode = 'out'
        since = t
      }
    } else if (mode === 'out') {
      // the engine starts when you ask it to go back
      if (me.d > 1.4) {
        I.brake = t - since < 0.4 ? 0 : 0.7
        I.steer = me.d < 5.5 ? Math.max(-1, Math.min(1, me.psi * 2)) : 0
      } else mode = 'off'
    } else {
      I.steer = Math.max(-1, Math.min(1, -me.psi * 1.6 + (-1.72 - me.d) * 0.25))
      go(5)
      if (!L.near) return false
    }
    // keys are down or up, and nobody changes them more than ten times a second
    if (keys) {
      Object.assign(I, { keys: true, help: true, along: true })
      if (t > tap) {
        tap = t + 0.1
        down = Math.abs(I.steer) > 0.22 ? Math.sign(I.steer) : 0
      }
      I.steer = down
      I.gas = I.gas > 0.03 ? 1 : 0
      I.brake = I.brake > 0.2 ? 1 : 0
    }
  })
  tell(
    mode === 'off' && !L.near && !seen.over && !seen.broken && S.heard.length < 2 && !!L.asked.neat,
    `somebody parks between two others with ${keys ? 'keys' : 'a stick'}, and backs out again`,
    `${mode} at ${where(S.me.s)}, d ${S.me.d.toFixed(1)}, ${seen.over} ${S.heard.join(', ')}`,
  )
}

// ---- and somebody who turns into one, lets go of everything, and falls asleep there. In the end the car comes home by itself.
for (const nose of ['first', 'last']) {
  const S = arrive(net.park.lot.from + 116, -3.2),
    L = S.lot
  S.friend.off = true
  S.friend.again = 1e9
  S.me.v = 3
  S.drive.roll_at(3)
  L.stays = 6
  if (nose === 'last') {
    // it stands there with its nose out already
    Object.assign(S.me, { s: L.from + 132.6, d: 8.1, psi: -Math.PI / 2, v: 0 })
    S.drive.roll_at(0)
  }
  let parked = false,
    asleep = false
  const seen = run(S, 200, () => {
    const { me } = S
    if (!asleep) {
      S.idle = 0
      S.auto = false
      const turning = L.at(me) > 125 && nose === 'first'
      Object.assign(S.input, { steer: turning ? 1 : 0, gas: S.drive.u < 2.6 && nose === 'first' ? 0.12 : 0, brake: 0 })
      asleep = nose === 'last' || me.psi > 1.2
    } else Object.assign(S.input, { steer: 0, gas: 0, brake: 0 })
    if (L.rest && me.d > 3.6) parked = true
    return !(parked && !L.near)
  })
  tell(
    parked && !L.near && S.auto && !seen.over && !seen.broken && S.heard.length < 2,
    `asleep in a bay, nose ${nose}: after everybody has gone, it goes home by itself`,
    `${where(S.me.s)}, d ${S.me.d.toFixed(1)}, ${seen.over} ${S.heard.join(', ')}`,
  )
}

// ---- somebody who drives off just before the coffee comes
{
  const S = arrive(net.park.lot.from + 62),
    L = S.lot
  let gone = 0
  const seen = run(S, 80, () => {
    if (L.asked.coffee === 'here' && !gone) gone = S.t
    if (gone) {
      S.idle = 0
      S.auto = false
      Object.assign(S.input, { steer: 0, gas: 0.3, brake: 0 })
    }
    return !(gone && S.t > gone + 14)
  })
  const f = L.folk[0]
  tell(
    gone > 0 && !L.can && L.lamp < 0.01 && f.do !== 'offer' && Math.abs(f.d + 13.35) < 4 && !seen.over,
    'off before the coffee is there: it goes back, and the lamp goes out',
    `d ${f.d.toFixed(1)}, lamp ${L.lamp.toFixed(2)} ${seen.over}`,
  )
}

// ---- the road map: whichever place it is, the tape is wound on until you are there, from the garage by way of the shutter
{
  const { PLACES } = lib,
    wrong = []
  for (const [name, at] of Object.entries(PLACES))
    for (const from of ['garage', 'drive']) {
      const S = make(),
        night = new lib.Night({ sim: S, rec: {}, panel: { put() {} }, roll() {} }),
        road = [...net.roads, net.circuit].find((r) => r.name === name)
      if (from === 'garage') night.park()
      else night.road()
      night.from = { S: road.from + at, clock: 500 }
      if (from === 'garage') night.key()
      else night.wind()
      for (let i = 0; i < 60 * 20 && night.state !== 'drive'; i++) {
        night.step(T)
        S.events.length = 0
      }
      const short = net.between(S.me.s, 0, road.from + at, 0, 2000)[0]
      if (night.state !== 'drive' || Math.abs(short) > 330)
        wrong.push(`${name} from ${from}: ${where(S.me.s)}, ${Math.round(short)} m short`)
    }
  tell(!wrong.length, 'the map: wound on to every place on it', wrong.join(' | '))
}

// ---- and somebody who stays until the morning
{
  const S = arrive(net.park.lot.from + 60, -1.72),
    events = [],
    D = { sim: S, rec: {}, panel: { put() {} }, roll() {} },
    night = new lib.Night(D)
  night.state = 'drive'
  let real = 0,
    broken = 0
  const step = (steer, gas = 0) => {
    S.idle = 0
    Object.assign(S.input, { steer, gas, brake: 0 })
    night.step(T)
    events.push(...S.events.splice(0))
    if (![S.me.s, S.me.d, S.hour].every(Number.isFinite)) broken++
    real += T
  }
  // by itself to the kerb, and then the stick to the right
  while (!S.lot.rest && real < 60) {
    night.step(T)
    S.events.length = 0
    real += T
  }
  const from = real
  while (S.day < 0.98 && real - from < 90) step(1)
  const long = real - from,
    clock = S.t + S.hour
  for (let i = 0; i < 90; i++) step(0)
  const calm = S.lot.quick === 0 && !!S.lot.rest
  for (let i = 0; i < 240; i++) step(0, 0.4)
  tell(
    !broken && S.day > 0.95 && long < 40 && calm && S.me.v > 2 && events.includes('wind') && events.includes('play'),
    'waits until it gets light, and drives home in the morning',
    `${long.toFixed(0)} s for ${(clock / 3600).toFixed(1)} hours, day ${S.day.toFixed(2)}, ${S.me.v.toFixed(1)} m/s`,
  )
}
console.log(bad ? `✗ ${bad} of them went wrong` : '✓ everybody got home')
process.exit(bad ? 1 : 0)
