// Who is on the road at which hour, with no picture: node tools/hours.mjs
// At night there are as few as there always were. By day the roads fill up, on both sides, with vans, estates, small trucks and buses. Nobody may touch
// anybody, everybody has to be drawn, and what belongs into town stays there.
import { load, drivers } from './sim.mjs'
const { lib, net, make } = await load("export { full, deal, BODIES } from './others.js'"),
  { by_itself, where } = drivers(net, lib),
  { full, deal, BODIES, ROWS, MORE } = lib
let bad = 0
const tell = (ok, what, more = '') => {
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${what.padEnd(72)} ${more}`)
}
// begins at that hour, there
const at = (hour, name, s) => {
  const S = make()
  S.hour += hour * 3600 - S.clock
  S.stops = 0
  S.jump(net.roads.find((r) => r.name === name).from + s)
  return S
}
// how many there are on your side within 300 metres in front of you, and on the other, on average
const count = (S, mins) => {
  const seen = { ahead: 0, coming: 0, n: 0, all: 0, bodies: new Set(), wrong: '', hidden: '' }
  let i = 0
  const { ok, more } = by_itself(S, mins, () => {
    if (i++ % 30) return
    seen.n++
    for (const c of S.cars) {
      if (c === S.me || c === S.friend || c.off) continue
      const r = net.road(c.s),
        [ds] = net.between(S.me.s, 0, c.s, 0, 320)
      seen.all++
      if (ds > 0 && ds < 300) c.dir > 0 ? seen.ahead++ : seen.coming++
      if (!c.more) continue
      seen.bodies.add(c.body + c.kind)
      // no bus on the pass, and nobody in front of you there who can't be passed
      if (r.narrow && r.two_way(c.s - r.from) && (c.body === 'bus' || c.dir > 0)) seen.wrong = `${c.body} at ${where(c.s)}`
    }
    for (const name in BODIES)
      if (Math.max(S.plain[name], S.tiny[name]) > BODIES[name].plain) seen.hidden = `${S.plain[name]} and ${S.tiny[name]} times ${name}`
  })
  return { ...seen, ahead: seen.ahead / seen.n, coming: seen.coming / seen.n, all: seen.all / seen.n, ok, more }
}
const say = (q) => `${q.ahead.toFixed(1)} ahead of you and ${q.coming.toFixed(1)} coming, ${q.all.toFixed(0)} in all`

const night = count(at(3, 'loop', 560), 3)
tell(
  full(2) === 0 && full(5.5) === 0 && night.ok && night.all <= ROWS - 2,
  'three at night: as few as ever',
  `${say(night)} ${night.ok ? '' : night.more}`,
)
const bodies = new Set()
for (const [hour, name, s, mins] of [
  [8.5, 'loop', 560, 4],
  [13, 'bay', 900, 4],
  [17.5, 'towers', 200, 4],
  [21, 'loop', 2600, 3],
]) {
  const q = count(at(hour, name, s), mins)
  for (const b of q.bodies) bodies.add(b)
  tell(
    q.ok && !q.wrong && !q.hidden && q.ahead > night.ahead * (hour < 20 ? 1.6 : 1.2) && q.all > night.all * 1.6,
    `${mins} minutes from ${Math.floor(hour)}:${hour % 1 ? '30' : '00'} on: more of them, and nobody touches anybody`,
    `${say(q)} ${q.ok ? '' : q.more} ${q.wrong} ${q.hidden}`,
  )
}
{
  // out in the country: some more come towards you, and nobody new is in your way
  const q = count(at(13, 'hakone', 1500), 3)
  tell(q.ok && !q.wrong && !q.hidden, 'and on the pass nobody new is in your way', `${say(q)} ${q.ok ? '' : q.more} ${q.wrong}`)
}
{
  // everybody goes home again, but only once they are out of sight: behind you, far ahead, or on the other side of a tunnel's wall
  const S = at(20, 'loop', 560),
    was = new Map()
  let popped = ''
  S.hour += 7 * 3600
  for (let i = 0; i < 60 * 240; i++) {
    S.step(1 / 60)
    S.events.length = 0
    const me = net.pos(S.me.s, 0, 0),
      { t } = net.at(S.me.s)
    for (const c of S.cars) {
      if (c.off && was.get(c) < 160) popped += `${popped && ', '}${c.dir > 0 ? 'your side' : 'coming'} at ${where(c.s)}`
      const p = net.pos(c.s, 0, 0),
        [x, z] = [p[0] - me[0], p[2] - me[2]]
      was.set(c, c.off || net.inTunnel(c.s) || net.inTunnel(S.me.s) || x * t[0] + z * t[2] < 0 ? 1e9 : Math.hypot(x, z))
    }
  }
  const left = S.cars.filter((c) => c.more && !c.off).length
  tell(
    left < 8 && !popped,
    'late at night they have gone home, and nobody vanished before your eyes',
    `${left} of ${MORE} still about ${popped && 'but vanished: ' + popped}`,
  )
}
{
  // whom one meets where
  const met = {}
  for (const w of ['town', 'way', 'hills', 'sea', 'cross', 'late'])
    met[w] = new Set(
      Array.from({ length: 4000 }, (_, i) => deal(w, [(i * 0.618) % 1, (i * 0.414) % 1, (i * 0.732) % 1])).map((c) => c.body + c.kind),
    )
  const all = new Set(Object.values(met).flatMap((s) => [...s])),
    big = [...met.hills, ...met.sea, ...met.cross].filter((b) => /bus/.test(b)),
    want = ['van1', 'van2', 'estate1', 'estate2', 'estate3', 'light1', 'light2', 'light3', 'bus1', 'bus2', 'sedan1', 'sedan2', 'truck1']
  tell(
    want.every((b) => all.has(b)) && !big.length && !met.town.has('bus2') && !met.way.has('bus1'),
    'everybody is out somewhere, and the buses only where they belong',
    `${all.size} kinds, ${bodies.size} met on these drives`,
  )
}
console.log(bad ? `✗ ${bad} of them went wrong` : '✓ the hours')
process.exit(bad ? 1 : 0)
