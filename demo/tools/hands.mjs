// Do the driver's hands hold what they hold? node tools/hands.mjs
// In numbers, with the same skin that is drawn: how far every finger is from the rim, whether a hand ever goes through it, how far the wrists
// have to bend, whether an elbow gets into the door, the seat or the body, and whether anything ever jumps.
import { load, dice } from './sim.mjs'
const t0 = performance.now(),
  { lib } = await load(`export { Arms } from './arms.js'; export * as H from './hands.js';
    export { HUB, TILT, RIM, SECTION, SPOKES } from './wheel.js'; export { THINGS } from './panel.js'; export { WIDE } from './limbs.js'`),
  { Arms, H, HUB, TILT, RIM, SECTION, SPOKES, THINGS, WIDE } = lib,
  { add, sub, long } = H,
  RAD = Math.PI / 180,
  T = 1 / 60
let bad = 0
const tell = (ok, what, more = '') => {
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${what.padEnd(66)} ${more}`)
}
const t1 = performance.now(),
  arms = new Arms(),
  born = performance.now() - t1,
  m = H.skin(),
  // the points of each finger's three bones, of the thumb's, and all of them, not too many
  bone = Array.from({ length: 5 }, () => [[], [], []]),
  some = []
for (let i = 0; i < m.count; i++) {
  if (m.P[i * 3 + 1] < 0.004) continue
  const k = m.W[i * 4 + 2] > 0.5 ? 2 : m.W[i * 4 + 1] > 0.5 ? 1 : 0
  if (m.W[i * 4] > 0.5) bone[m.who[i]][k].push(i)
  if (i % 3 === 0) some.push(i)
}
const pose = (side) => {
    const t = arms.table,
      r = side * 2 * WIDE * 4,
      p = Array.from(t.slice(r + 16, r + 32)),
      q = r + WIDE * 4
    return [...p, t[q], t[q + 1], t[q + 2], t[q + 3], t[q + 4]]
  },
  put = ([o, X, Y, Z], q) => [0, 1, 2].map((k) => o[k] + X[k] * q[0] + Y[k] * q[1] + Z[k] * q[2]),
  // from the car to the wheel's own space. (Both hands are left ones there, see arms.js: the wheel is the same in a mirror, but for its spokes.)
  ct = Math.cos(TILT),
  st = Math.sin(TILT),
  wheel = (p) => {
    const [x, y, z] = sub(p, HUB)
    return [x, y * ct - z * st, y * st + z * ct]
  },
  // how far a place is from the rim. Near enough to a round tube.
  rim = (p) => {
    const [x, y, z] = wheel(p),
      a = Math.hypot(x, y) - RIM,
      l = Math.hypot(a, z) || 1e-9
    return l - Math.hypot((a / l) * SECTION[0], (z / l) * SECTION[1])
  },
  far = (F, P, list, of = rim) => {
    let d = 9
    for (const i of list) d = Math.min(d, of(put(F, H.follow(m, i, P))))
    return d * 1000
  }

// ---- holding the rim, all the way round
{
  let off = 0,
    deep = 0,
    where = '',
    flex = 0,
    aside = 0
  for (let a = arms.grips.lo - 18; a <= arms.grips.hi + 9; a += 5) {
    for (const o of arms.grips.one) Object.assign(o, { at: a, u: 1, slip: 0, idle: 0 })
    arms.grips.last = arms.turn = 0
    arms.fidget.next = 9
    arms.step(1e-6, 0)
    const { F, arm } = arms.left,
      P = pose(0)
    for (let f = 0; f < 4; f++) {
      const d = far(F, P, bone[f][2])
      if (Math.abs(d) > Math.abs(off)) [off, where] = [d, `finger ${f + 1} at ${a}°`]
    }
    deep = Math.min(deep, far(F, P, some))
    flex = Math.max(flex, Math.abs(arm.wrist[0]) / RAD)
    aside = Math.max(aside, Math.abs(arm.wrist[2]) / RAD)
  }
  tell(Math.abs(off) < 2, 'every finger tip lies on the rim, wherever the hand is on it', `${off.toFixed(1)} mm at most (${where})`)
  tell(deep > -2.5, 'and nothing of the hand is in it', `${(-deep).toFixed(1)} mm at the deepest: leather gives way by one`)
  tell(
    flex < 62 && aside < 28,
    'no wrist bends further than a wrist can',
    `${flex.toFixed(0)}° up or down, ${aside.toFixed(0)}° to the side`,
  )
}

// ---- what an arm must not touch: door and armrest, the tunnel between the seats, the bolsters of the seat, and the body it belongs to
const box = (p, c, h, r = 0) => {
    const q = p.map((v, k) => Math.abs(v - c[k]) - h[k] + r)
    return long(q.map((v) => Math.max(0, v))) + Math.min(0, Math.max(...q)) - r
  },
  inside = (p, side) => {
    // the right arm is a left one in a mirror: put it back where it is
    const q = side ? [2 * HUB[0] - p[0], p[1], p[2]] : p,
      d = {
        door: 0.735 - q[0],
        armrest: box(q, [0.7, 0.602, -0.16], [0.045, 0.022, 0.27], 0.018),
        tunnel: box(q, [0, 0.4, -0.05], [0.085, 0.16, 0.6], 0.04),
        seat: Math.min(...[-1, 1].map((e) => box(q, [0.375 + e * 0.215, 0.44, 0.03], [0.045, 0.07, 0.24], 0.04))),
      }
    return Object.entries(d).reduce((a, b) => (b[1] < a[1] ? b : a))
  }
let near = ['', 9]
const limbs = (side) => {
  const { arm, F } = side ? arms.right : arms.left
  // from the cuff over the elbow to half way up, as thick as the sleeve is there
  for (let k = 0; k <= 12; k++) {
    const t = k / 12,
      p = t < 0.62 ? add(F[0], sub(arm.E, F[0]), t / 0.62) : add(arm.E, sub(arm.S, arm.E), (t - 0.62) * 1.3),
      r = 0.034 + 0.018 * Math.min(1, t / 0.4),
      [what, d] = inside(p, side)
    if (d - r < near[1])
      near = [
        `${what}, ${side ? 'right' : 'left'} arm, ${(!side && arms.what) || 'rim'}`,
        d - r,
        arm.E,
        [k, side ? arms.grips.one[1] : arms.grips.one[0], F[0]],
      ]
  }
}

// ---- a wild drive: corners, hairpins, gears, dials, switches, the map and the tape, one after the other
{
  const rnd = dice(11),
    S = arms.table,
    names = Object.keys(THINGS),
    was = [null, null]
  let turn = 0,
    want = 0,
    rate = 1,
    gear = 2,
    reach = null,
    quick = 0,
    twist = 0,
    who = '',
    through = 0,
    when = '',
    flex = 0,
    aside = 0,
    regrips = 0,
    spokes = 0,
    bad_wrist = '',
    n = 0
  const tips = (side) => {
    const { F } = side ? arms.right : arms.left,
      P = pose(side)
    return [0, 2, 4].map((i) => put(F, H.carry(H.FINGERS[i].J[3].slice(), i, 1, 1, 1, P)))
  }
  for (let i = 0; i < 60 * 150; i++) {
    if (i % 45 === 0) {
      want = rnd() < 0.3 ? 0 : (rnd() - 0.5) * (rnd() < 0.35 ? 11 : 2.4)
      rate = 1 + rnd() * 11
    }
    turn += Math.max(-rate * T, Math.min(rate * T, want - turn))
    if (rnd() < 0.008) gear = 1 + ((gear + (rnd() < 0.5 ? 1 : 3)) % 4)
    if (i % 100 === 0) {
      const q = THINGS[names[Math.floor(rnd() * names.length)]]
      reach =
        rnd() < 0.55 ? null : { at: q.hold, from: q.from, twist: rnd() - 0.5, near: 1, point: q.turn === undefined && !q.from ? 1 : 0 }
    }
    const u0 = arms.grips.one.map((o) => o.u)
    arms.step(T, turn, { reach, gear, lever: [0.1 * Math.sin(i / 9), 0, 0] })
    arms.grips.one.forEach((o, k) => (regrips += o.u < 1 && u0[k] >= 1))
    for (const side of [0, 1]) {
      const now = tips(side),
        { arm, F } = side ? arms.right : arms.left
      // a jump is what neither the picture before nor the one after would let one expect
      if (was[side]?.[0])
        now.forEach((p, k) => {
          const [a, b] = was[side].map((w) => w[k]),
            v = long(b.map((x, c) => x - (a[c] + p[c]) / 2)) * 1000
          if (v > quick)
            [quick, who] = [
              v,
              `${side ? 'right' : 'left'} hand, ${arms.what && !side ? arms.what : 'on the rim'}, at ${(i * T).toFixed(1)} s`,
            ]
        })
      was[side] = [was[side]?.[1], now]
      limbs(side)
      const f = Math.abs(arm.wrist[0]) / RAD,
        a = Math.abs(arm.wrist[2]) / RAD
      if (f > flex || a > aside)
        bad_wrist = `${side ? 'right' : 'left'}, ${side ? '' : arms.what || 'rim'} k ${arms.k.toFixed(2)} at ${(i * T).toFixed(1)} s`
      flex = Math.max(flex, f)
      aside = Math.max(aside, a)
      twist = Math.max(twist, Math.abs(arm.twist) / RAD)
      // does anything of the hand go through the rim, or its fingers through a spoke, on their way?
      const busy = side ? arms.grips.one[1].u < 1 : arms.grips.one[0].u < 1 || (arms.k > 0 && arms.k < 1)
      if (busy && n++ % 3 === 0) {
        const P = pose(side),
          d = far(
            F,
            P,
            some.filter((_, k) => k % 3 === 0),
          )
        if (d < through)
          [through, when] = [
            d,
            `${side ? 'right' : 'left'}, ${arms.what && !side ? arms.what + ' k ' + arms.k.toFixed(2) : 'u ' + arms.grips.one[side].u.toFixed(2)} at ${(i * T).toFixed(1)} s`,
          ]
        for (let f = 0; f < 4; f++)
          for (const j of [1, 2]) {
            const [x, y, z] = wheel(put(F, H.carry(H.FINGERS[f].J[j].slice(), f, 1, 1, 1, P))),
              t = Math.atan2(y, side ? -x : x),
              r = Math.hypot(x, y)
            // (the spokes come forward to the rim, see wheel.js)
            const q = Math.min(1, Math.max(0, (r - 0.05) / 0.112))
            if (r < RIM - 0.02 && Math.abs(z + 0.0376 - 0.0345 * q * q * (3 - 2 * q)) < 0.0095)
              for (const s of SPOKES) {
                const e = t - s - arms.turn
                if (Math.abs(e - 2 * Math.PI * Math.round(e / 2 / Math.PI)) * r < 0.012) {
                  spokes++
                  if (process.env.SAY)
                    console.log(
                      side,
                      'finger',
                      f,
                      'joint',
                      j,
                      'r',
                      r.toFixed(3),
                      'z',
                      z.toFixed(3),
                      JSON.stringify(arms.grips.one[side], (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)),
                      'speed',
                      arms.grips.speed.toFixed(0),
                      side ? '' : arms.k.toFixed(2),
                    )
                }
              }
          }
      }
    }
    if (!S.every(Number.isFinite)) {
      tell(false, 'every number is one', `at ${(i * T).toFixed(1)} s`)
      break
    }
  }
  tell(quick < 40, 'nothing ever jumps', `${quick.toFixed(0)} mm off its way in one picture at most (${who})`)
  tell(through > -4, 'no hand goes through the rim on its way', `${(-through).toFixed(1)} mm (${when})`)
  tell(spokes < 20, 'and no finger through a spoke', `${spokes} pictures, in ${regrips} new holds`)
  tell(flex < 60 && aside < 40, 'the wrists stay wrists, whatever they do', `${flex.toFixed(0)}° and ${aside.toFixed(0)}° (${bad_wrist})`)
  tell(twist < 125, 'and the forearms forearms', `turned by ${twist.toFixed(0)}° at most`)
  // (the sleeve is loose by more than a centimetre, and an elbow may lie on an armrest)
  tell(near[1] > -0.018, 'no elbow in the door, the seat or the tunnel', `${(near[1] * 1000).toFixed(0)} mm of air at least (${near[0]})`)
  if (process.env.SAY) console.log('elbow', near[2], near[3])
  tell(regrips > 40, 'the hands follow the wheel one after the other', `${regrips} times in ${Math.round(150)} s`)
}
// (how long it takes says little while other tests run beside this one, so nothing depends on it)
{
  const n = 4000,
    t = performance.now()
  for (let i = 0; i < n; i++) arms.step(T, Math.sin(i / 50) * 3, { gear: 1 + (Math.floor(i / 200) % 4) })
  const each = (performance.now() - t) / n
  console.log(
    `· made in ${born.toFixed(0)} ms while loading, moved in ${each.toFixed(3)} ms a picture, tested in ${((performance.now() - t0) / 1000).toFixed(1)} s`,
  )
}
process.exit(bad ? 1 : 0)
