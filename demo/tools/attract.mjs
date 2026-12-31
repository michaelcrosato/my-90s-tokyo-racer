// The attract mode with no picture: node tools/attract.mjs [name ...]
// Every scene has to come to its end, in one take, with nobody hitting anything, and be the same scene the second time. And whoever
// touches something afterwards finds the garage, the tape and the dashboard as they were.
import { load } from './sim.mjs'
const { lib, net, make } = await load(
    `export { Night } from './night.js'; export { Attract, NAMES } from './attract.js'; export { AGAIN } from './glance.js'`,
  ),
  T = 1 / 60,
  some = process.argv.slice(2)
let bad = 0
const tell = (ok, what, more = '') => {
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${what.padEnd(64)} ${more}`)
}
// as much of the game as the scenes need
const game = () => {
  const S = make(),
    set = { cam: 'film', view: 'inside', sky: 'change', wipe: 'slow', shake: 1, music: 3, sound: 5, gears: 'hand', help: { pad: true } },
    D = {
      sim: S,
      net,
      rec: { search: 0, still: 0, use() {} },
      panel: { put() {}, press() {} },
      roll() {},
      dash: {
        set,
        apply() {
          S.weather.turn(this.set.sky)
        },
        focus() {},
        turn() {},
        press() {},
        words: () => [],
        wake() {},
        clear() {},
        tap() {},
      },
    }
  D.night = new lib.Night(D)
  D.demo = new lib.Attract(D, { others: () => false, close() {}, changed() {} })
  S.weather.mode = 'change'
  S.weather.seed = 4711
  D.night.park({ S: net.roads[1].from + 500, clock: 1234 })
  const bang = S.bang.bind(S)
  D.bangs = []
  S.bang = (k, what) => {
    D.bangs.push(what)
    bang(k, what)
  }
  D.step = () => {
    D.demo.step(T)
    D.night.step(T)
    // (what the dashboard does with the camera)
    const who = D.night.state === 'drive' ? D.dash.set.view : 'inside'
    if (who !== S.view) S.film(who, D.night.state !== 'drive')
    S.events.length = 0
  }
  return D
}
const play = async (D, name) => {
  const { sim: S, demo } = D,
    from = { ...S.weather, tape: S.tape }
  let over = false,
    cut = 0,
    odd = 0,
    n = 0,
    fast = 0,
    dial = false,
    was = null
  D.bangs.length = 0
  const path = []
  demo.play(name).then(() => (over = true))
  while (!over && n < 60 * 30) {
    D.step()
    await null
    n++
    const { me } = S,
      p = net.pos(me.s, me.d, 0)
    // where the car is has to follow from where it was
    if (was && Math.hypot(...p.map((v, k) => v - was[k])) > Math.abs(me.v) * T * 1.6 + 0.12) cut++
    was = p
    if (![me.s, me.d, me.v, S.op.ay, S.op.ap, S.fov].every(Number.isFinite)) odd++
    fast = Math.max(fast, me.v)
    dial ||= S.op.look === 'speed'
    if (n % 30 === 0) path.push(me.s.toFixed(2), me.d.toFixed(2))
  }
  return { over, cut, odd, secs: n * T, fast, dial, path: path.join(' '), bangs: [...D.bangs], from }
}

const names = some.length ? some : lib.NAMES
{
  const D = game(),
    { sim: S, demo, night } = D,
    kept = { set: JSON.stringify(D.dash.set), tape: S.tape, clock: night.from.clock, S: night.from.S, t: S.t }
  let first = null
  for (const name of names) {
    const a = await play(D, name),
      fine = a.over && !a.cut && !a.odd && !a.bangs.length && a.secs > 5 && a.secs < 15
    first ||= a.path
    tell(
      fine,
      name,
      `${a.secs.toFixed(1)} s, ${(a.fast * 3.6).toFixed(0)} km/h ${a.cut ? a.cut + ' cuts' : ''} ${a.bangs.join(' ')}${a.odd ? ' broken' : ''}`,
    )
  }
  if (!some.length) {
    const again = await play(D, names[0])
    tell(again.path === first, 'played again, it is the same scene')
    // two at once: the first one is over, the second one plays
    let one = false
    demo.play('bridge').then(() => (one = true))
    D.step()
    const two = play(D, 'garage')
    await null
    tell(one && (await two).over, 'a scene that is called in the middle of another starts at once')
    // nobody calls another one
    for (let i = 0; i < 60 * 6; i++) D.step()
    tell(!demo.on && night.state === 'garage', 'and when nobody calls another one, you are back in the garage')
    // In one of them the camera turns to the speedometer. Whoever asks for that one gets it like that every time; where they all play over and over it
    // isn't in the picture again for five minutes.
    const asked = [await play(D, 'tunnel'), await play(D, 'tunnel')].every((q) => q.dial)
    for (let i = 0; i < 60 * 5; i++) D.step()
    demo.loop()
    const seen = new Set()
    for (let i = 0; i < 60 * 194; i++) {
      D.step()
      seen.add(demo.name)
    }
    tell(
      demo.on && seen.size === lib.NAMES.length,
      'left alone, it plays them all, one after the other',
      `${seen.size} of ${lib.NAMES.length}`,
    )
    const dial = () => {
      demo.begin('tunnel')
      let there = false
      for (let i = 0; i < 60 * 7; i++) {
        D.step()
        there ||= S.op.look === 'speed'
      }
      return there
    }
    const soon = dial()
    S.op.watch += lib.AGAIN
    tell(asked && !soon && dial(), 'the speedometer is in it when somebody asks, and otherwise every five minutes')
    demo.stop()
    const { weather: W } = S
    tell(
      night.state === 'garage' &&
        S.tape === kept.tape &&
        !S.tape.marks.length &&
        JSON.stringify(D.dash.set) === kept.set &&
        W.seed === 4711 &&
        W.mode === 'change' &&
        !W.late &&
        night.from.clock === kept.clock &&
        night.from.S === kept.S &&
        S.pace === 28 &&
        !S.loner &&
        !S.eyes &&
        !S.lot.can &&
        S.lot.stays === 100 &&
        S.meter[1] < 0.1 &&
        S.t >= kept.t,
      'whoever comes finds everything as it was',
    )
    let no = ''
    await demo.play('nonsense').catch((e) => (no = e.message))
    tell(/no clip/.test(no), 'a scene that there is not says so', no.slice(0, 60))
  }
}
console.log(bad ? `✗ ${bad} of them went wrong` : '✓ a good film')
process.exit(bad ? 1 : 0)
