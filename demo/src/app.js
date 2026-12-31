import { start } from './main.js'
import { Sound } from './audio.js'
import { Dash } from './dash.js'
import { Hands } from './input.js'
import { t, lang, dir, fillPage } from './lang.js'
import { plain } from './osd.js'
import { joining, Together, Alone } from './together.js'
import { Attract, NAMES, WAIT } from './attract.js'
import { PLACES } from './chart.js'
import { contents } from './manual.js'
import { Book } from './book.js'
import { Saves, FORM } from './saves.js'
import { Pace, LEVELS, FIRST } from './pace.js'

const $ = (s) => document.querySelector(s),
  q = new URLSearchParams(location.hash.slice(1)),
  bare = new URLSearchParams(location.search).has('noui'), // nothing on the picture but what the camcorder has recorded
  coarse = matchMedia('(pointer: coarse)').matches,
  hub = () => globalThis.AIHubSettings // the volumes of 52in1, when the game is played there
// How much of a picture this graphics card has time for (pace.js), and where it has settled last time. That belongs to the device, so it isn't in the saves.
const PACE = 'night-tape.pace'
const pace = new Pace(
  (() => {
    try {
      const kept = JSON.parse(localStorage.getItem(PACE))
      if (Number.isInteger(kept?.level)) return kept.level
    } catch {}
    return FIRST[coarse ? 'coarse' : 'fine']
  })(),
  (l) => D.rec.work(...LEVELS[l]),
)
const spend = (l) => (fixed || l > 4 ? [3.7e6, 2048] : [1.7e6, 1024]), // so many dots of the window, and across a shadow
  fixed = +q.get('n') // (whoever asks for so many exposures gets them, and nothing changes)
const saves = new Saves(), // what was kept, and what will be
  book = new Book(saves.read('car'), (o, by_hand) => saves.write('car', o, by_hand)) // what belongs to the car, and not to a tape
let D,
  dash,
  hands,
  snd = null,
  others = null, // a night with others, or one of the short jobs
  demo = null, // the tape playing by itself
  moved = 0, // when somebody last touched something
  last = 0,
  acc = 0,
  shown = 0,
  since = 0,
  info = q.has('info'), // (or a key: how many pictures there are a second, and of what)
  flying = 0, // pictures the graphics card hasn't finished yet,
  landed = 0, // when it finished the last one,
  bunch = 0, // how often it says so of several at once,
  drawn = 0, // when the one before this was drawn,
  level = null, // the level to go to with the next one,
  kept = null, // and the one that is written down
  asked = -1e9 // when the browser was last asked to let us make a sound
const say = (h, p) => {
  const a = document.createElement('h1'),
    b = document.createElement('p')
  a.textContent = h
  b.textContent = p
  a.dir = b.dir = dir
  $('#msg').replaceChildren(a, b)
  $('#msg').hidden = false
  $('#load').hidden = true
}
// ---------------------------------------------------------------- where you are
const mode = () => {
  if (demo?.on) return 'demo'
  const s = D.night.state
  return others?.over ? 'watch' : s === 'drive' ? 'drive' : s === 'garage' || s === 'held' ? 'dash' : 'watch'
}

// ---------------------------------------------------------------- sound
// Browsers want to be touched before they make a sound, so the first key, button or finger switches it on.
const voice = () => {
  if (snd?.c.state === 'running') return
  asked = performance.now()
  if (!snd) {
    try {
      snd = new Sound()
    } catch {
      return
    }
  }
  if (snd.c.state === 'suspended' && !document.hidden) snd.c.resume().catch(() => {})
}
const loud = () => {
  const s = dash.set
  if (others?.over) return { car: 0, music: 0 }
  return {
    car: (s.sound / 7) ** 1.2 * (hub()?.effects ?? 1),
    music: (s.music / 6) ** 1.4 * (hub()?.music ?? 1),
    wind: D.night.state === 'wind' ? D.rec.search || 0.4 : Math.max(0.8 * D.sim.yard.quick, demo?.on || D.night.goal ? D.rec.search : 0),
    held: D.night.state === 'held' && !D.night.live && !D.night.easy,
  }
}
const mute = () => {
  const s = dash.set
  if (s.sound) dash.quiet = s.sound
  s.sound = s.sound ? 0 : dash.quiet || 7
  dash.apply()
  dash.keep()
}

// The lamps of the road as they pass over your hands, for the light bar of a DualSense: orange, white, and dark in between.
const lamp = () => {
  const { sim, world, net } = D,
    L = world.lampTex.image.data,
    n = world.nLamps,
    s = sim.me.s,
    first = world.cellTex.image.data[Math.max(0, Math.floor((s + 178) / 10)) * 4],
    p = net.pos(s, sim.me.d, 1),
    out = [0.07, 0.035, 0.008].map((v) => v * sim.lit)
  for (let i = first; i < Math.min(n, first + 24) && L[(n + i) * 4 + 3] < s + 22; i++) {
    const k = i * 4,
      e = (L[k + 3] < 0 ? -L[k + 3] : L[k + 3] * sim.dark) / (90 + (L[k] - p[0]) ** 2 + (L[k + 1] - p[1]) ** 2 + (L[k + 2] - p[2]) ** 2)
    for (let c = 0; c < 3; c++) out[c] += (L[(2 * n + i) * 4 + c] * e) / 16
  }
  return out
}

// ---------------------------------------------------------------- the window
const full = () => {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen?.().catch(() => {})
}
// a screen that goes dark because nobody has touched it for a while is no way to end a drive
let lock = null
const awake = async () => {
  if (lock || document.hidden || !navigator.wakeLock) return
  try {
    lock = await navigator.wakeLock.request('screen')
    lock.addEventListener('release', () => (lock = null))
  } catch {
    lock = null
  }
}

// ---------------------------------------------------------------- the tape comes out
let due = [], // what goes on the shelf as soon as somebody plays, and there is room
  out = false // and the one that was in the camera is out of it
// All the tapes there are, as the dashboard hands them out: the last ones from the shelf, tonight's, and a new one.
const shelf = () => [...(saves.read('shelf') || []), ...due],
  // (a card from a newer build stays where it is, but here nobody can read it)
  legible = (c) => Array.isArray(c?.marks) && c.marks.every(Boolean) && Array.isArray(c.way) && !(c.v > FORM)
const tapes = () => {
  const all = shelf().map((c, i) => ({ no: Number.isInteger(c?.no) ? c.no : i + 1, card: c })),
    no = Math.max(0, ...all.map((q) => q.no)) + 1,
    card = D.sim.tape.card(),
    // (one with nothing on it isn't kept, and the next one gets its number)
    list = [...all.filter((q) => legible(q.card)).slice(-11), { no, card }, { no: card.km > 1 ? no + 1 : no, card: null }]
  return { list, now: list.length - 2 }
}
// This tape goes on the shelf. A new one is another night, with another weather.
const shelve = () => {
  const { tape, weather, lot } = D.sim,
    { list, now } = tapes(),
    { no, card } = list[now]
  if (card.km > 1) due.push({ v: FORM, no, ...card })
  out = true
  tape.fresh()
  weather.seed = Math.floor(Math.random() * 1e5)
  lot.can = weather.late = 0
}
// Something begins here, and from then on it is kept. If something was kept that can't be read, the deck asks first whether that may go.
const begin = (then) => {
  if (!saves.begin()) return dash.ask(() => (saves.begin(true), then()))
  then()
}
const renew = () =>
  begin(() => {
    shelve()
    keep()
    D.night.park({ clock: dash.begins })
  })
// The tape stays in the camera. Whoever comes back tomorrow finds it, and the road, where they left them.
// This writes down everything there is to go on with, as it is now: whenever there is something worth remembering, every ten seconds, and when the
// page goes. (As long as nobody plays, and if there is nothing new, nothing happens: saves.js.)
const keep = () => {
  if (others || demo?.on || !D || !saves.playing) return
  const { night, sim, net } = D,
    { tape, me, weather, lot } = sim,
    { sky, clock } = dash.set,
    r = net.road(me.s),
    tenth = (x) => Math.round(x * 10) / 10
  book.night = { sky, clock }
  book.keep()
  // First on to the shelf, and only then out of the camera: whatever happens in between, it is still somewhere.
  if (due.length && !saves.write('shelf', shelf().slice(-40))) return
  due = []
  if (out && saves.write('tape', null)) out = false
  // (what is on it after a few metres nobody would miss)
  if (tape.m < 200 || !(night.driving || night.state === 'held')) return
  saves.write('tape', {
    ...{ v: FORM, no: tapes().list.at(-2).no, tape: tape.pack() },
    ...{ road: r.name, at: tenth(me.s - r.from), S: tenth(me.s), d: tenth(me.d), clock: tenth(sim.t + sim.hour) },
    ...{ seed: weather.seed, can: lot.can, late: tenth(weather.late) },
  })
}
// Where was that? A place is the name of a road and how far along it. It used to be one number along all the roads, and then more roads came: where
// the pass begins now, the circuit was until December 30.
const spot = ({ road, at, S, tape }) => {
  const { net } = D,
    all = [...net.roads, net.circuit],
    moved = !road && S >= 25200 && S < 25200 + net.circuit.L && tape.roads?.at(-1) === 'circuit',
    r = road ? all.find((q) => q.name === road) : moved ? net.circuit : net.road(S),
    s = road ? at : S - (moved ? 25200 : r.from)
  return all.includes(r) && s >= 0 && s < r.L ? r.from + s : null
}
const back = () => {
  const { tape, weather, lot } = D.sim
  let o = saves.read('tape')
  // (it is on the shelf already: the page was gone before it was out of the camera)
  if (o?.no && shelf().some((c) => c?.no === o.no)) [o, out] = [null, true]
  // the same night again; and somebody's first one is a night on which it begins to rain
  weather.seed = Number.isFinite(o?.seed) ? o.seed : weather.soon(o ? o.clock : dash.begins)
  if (!o) return { clock: dash.begins }
  lot.can = o.can ? 1 : 0 // cold by now
  weather.late = Number.isFinite(o.late) ? o.late : 0
  tape.unpack(o.tape)
  // The tape was full. Whoever comes back after that comes back for another one.
  if (tape.full) return (shelve(), { clock: dash.begins })
  const S = spot(o)
  return { clock: o.clock, ...(S === null ? {} : { S }) }
}

// ---------------------------------------------------------------- where to go
// Somebody has tapped on a place on the map. The tape is wound on, and you are there; it takes as much of the night as it would have.
// From the garage the way there is the usual one: the key, the shutter, and only then the rest of it.
const travel = (name) => {
  const { net, night, sim } = D,
    garage = night.state === 'garage',
    r = [...net.roads, net.circuit].find((r) => r.name === name),
    S = r.from + PLACES[name],
    now = garage ? night.from.clock : sim.t + sim.hour,
    // out to the circuit it is the better part of an hour, to the mountains and the sea not quite as long, and back again
    way = (q) => (q === net.circuit ? 55 : /hakone|shonan/.test(q.name) ? 40 : 0),
    was = net.road(garage ? night.from.S : sim.me.s),
    mins = way(r) === way(was) ? (garage ? 0 : 4) : way(r) + way(was),
    clock = now + mins * 60
  night.from = { S, clock }
  if (garage) return dash.off()
  dash.stow(false)
  night.hold(false)
  awake()
  night.wind()
}
// somebody turns the key
const key = () =>
  begin(() => {
    // on a phone every bit of the screen counts
    if (hands.last === 'touch' && window.top === window && !document.fullscreenElement)
      document.documentElement.requestFullscreen?.().catch(() => {})
    awake()
    keep()
    D.night.key()
  })
// ---------------------------------------------------------------- what the video deck writes on the picture
const DEMO = { pad: 'demo.pad', keys: 'demo.keys', touch: 'demo.touch' }
const HINTS = {
  pad: ['steer', 'gas', 'brake', 'look'],
  keys: ['steer', 'gas', 'brake', 'look'],
  touch: ['touch.steer', 'touch.speed', 'touch.look'],
}
const titles = () => {
  const n = D.night,
    tape = D.rec.device === 'tape',
    big = (text) => (tape ? [{ text, size: 1.15 }, { text: '' }] : []),
    hints = () => [...HINTS[hands.last], 'self'].map((h) => ({ text: t('hint.' + h) }))
  let lines = []
  if (bare) lines = []
  else if (demo?.on) lines = demo.lines(DEMO[hands.last])
  else if (others?.words) lines = others.words.map((text, i) => ({ text, size: i ? 1 : 1.15 }))
  else if (dash.sheet) lines = dash.words()
  else if (dash.wait)
    lines = [] // the tape is on its way in
  else if (others) lines = n.state === 'held' ? dash.words() : []
  else if (n.state === 'garage') lines = [...(n.t < 4 ? big(t('deck.play') + ' ▶') : []), ...dash.words()]
  else if (n.state === 'start') lines = n.t > 1.4 ? hints() : []
  else if (n.state === 'wind') lines = [...big('▶▶'), ...hints()]
  else if (n.state === 'held') lines = [...big(n.goal ? (n.goal.way < 0 ? '◀◀' : '▶▶') : t('deck.pause') + ' ❚'), ...dash.words()]
  else if (D.sim.yard.quick > 0.1) lines = big('▶▶')
  else if (D.sim.yard.rest?.t > 2.4 && D.sim.yard.rest.t < 9 && !D.sim.yard.rest.start)
    lines = ['rest.go', 'rest.wind'].map((h) => ({ text: t('hint.' + (hands.last === 'touch' ? 'touch.' : '') + h) }))
  else if (n.t < 2.4) lines = big(t('deck.play') + ' ▶')
  D.rec.say(lines, { lang, dir, free: dash.free })
  // and for those who listen to a screen
  const text = demo?.on
    ? t(DEMO[hands.last])
    : n.driving && !D.sim.yard.rest
      ? ''
      : plain(lines.map((l) => l.text).join(' ')) + ' ' + dash.printed
  if (text !== titles.was) $('#say').textContent = titles.was = text
}

const draw = (dt, open) => {
  if (globalThis.BLIND) return // some tests have no use for a picture
  D.shoot(dt, open)
  D.show()
}

// from the next picture on there are more exposures, or fewer
function change(l) {
  const [n, part] = LEVELS[l]
  D.rec.use(D.rec.device, n, part)
  D.spend(...spend(l))
}

function picture(now, el) {
  const T = D.rec.device === 'film' ? 1 / 24 : 1 / 60
  acc += el
  // (A graphics card that is three pictures behind gets no fourth one: whoever drives would see everything too late. If a browser only looks now and then
  // whether something is finished, and then says so of several at once, it isn't behind.)
  if (acc < T * 0.92 || flying > (bunch > 0.3 ? 12 : 2)) return
  if (level !== null) change(level)
  level = null
  const now0 = performance.now()
  let steps = 0,
    gone = [T, 0]
  do {
    hands.read(now)
    D.advance(T, (dt) => {
      demo.step(dt)
      gone = D.night.step(dt)
      dash.step(dt)
      others?.step(dt)
      // the car has come a little further, if it is yours and you drive it
      const { sim, night } = D
      if (!sim.stock && night.state === 'drive' && !sim.auto && !sim.yard.rest)
        book.roll(Math.max(0, sim.me.v) * dt, sim.gas || 0, sim.weather.rain > 0.1)
    })
    acc -= T
    steps++
  } while (acc >= T && steps < 5)
  if (acc > T) acc = 0
  if (hands.touch.size) moved = performance.now() // a hand that rests on something is somebody as well
  if (
    !demo.on &&
    !others &&
    !dash.sheet &&
    !dash.asks &&
    D.night.state === 'garage' &&
    D.night.t > WAIT &&
    performance.now() - moved > WAIT * 1000
  )
    demo.loop()
  titles()
  draw(...gone)
  others?.drawn?.()
  shown++
  const sent = performance.now()
  flying++
  const done = () => {
    const at = performance.now()
    bunch += ((at - landed < 4 ? 1 : 0) - bunch) * 0.1
    pace.took(null, at - Math.max(sent, landed))
    landed = at
    flying--
  }
  D.renderer.backend.device.queue.onSubmittedWorkDone().then(done, done)
  pace.took(sent - now0, null)
  if (drawn && !fixed) level = pace.step(now / 1000, now - drawn, T * 1000)
  drawn = now
  // (only where somebody has played, as with everything that is kept)
  if (pace.settled !== null && pace.settled !== kept && saves.playing) {
    kept = pace.settled
    try {
      localStorage.setItem(PACE, JSON.stringify({ level: kept }))
    } catch {}
  }
  if (snd?.c.state === 'running') snd.update(D.sim, D.rec.device, loud())
  // Not every button counts as a touch for a browser. What happens before it lets the sound start is kept for a moment and then
  // forgotten, or it would all be heard at once.
  else if (now - asked > 400) D.sim.events.length = 0
  hands.sense()
}

function loop(now) {
  requestAnimationFrame(loop)
  const el = Math.min(0.25, Math.max(0, (now - last) / 1000))
  last = now
  if (document.hidden) return void (drawn = 0)
  hands.poll(now)
  picture(now, el)
  if (now - since > 1000) {
    const fps = (shown * 1000) / (now - since)
    shown = 0
    since = now
    if (info)
      $('#info').textContent =
        `${fps.toFixed(fps < 10 ? 1 : 0)} pictures a second · ${D.rec.n} exposure${D.rec.n > 1 ? 's' : ''} each, ${D.rec.w} × ${D.rec.h} · ${pace.cpu.toFixed(1)} + ${pace.gpu.toFixed(1)} ms per picture · ${D.gpu}`
  }
}

;(async () => {
  fillPage()
  $('#info').hidden = !info
  if (!navigator.gpu) return say(t('msg.webgpu'), t(window.isSecureContext ? 'msg.browser' : 'msg.secure'))
  try {
    D = window.D = await start($('#c'), {
      N: fixed || LEVELS[pace.level][0],
      part: fixed ? 1 : LEVELS[pace.level][1],
      most: spend(pace.level)[0],
      shade: spend(pace.level)[1],
      // how much of the picture a notch or a rounded corner covers
      safe: () => {
        const c = getComputedStyle($('#safe')),
          px = (k) => parseFloat(c[k]) || 0
        return [
          px('paddingTop') / innerHeight,
          px('paddingRight') / innerWidth,
          px('paddingBottom') / innerHeight,
          px('paddingLeft') / innerWidth,
        ]
      },
    })
  } catch (e) {
    console.error(e)
    return e.message === 'no-webgpu' ? say(t('msg.webgpu'), t('msg.card')) : say(t('msg.fail'), String(e.message || e))
  }
  const dev = D.renderer.backend.device,
    a = dev.adapterInfo || {}
  D.gpu = [a.vendor, a.architecture, a.description].filter(Boolean).join(' ') || 'unnamed graphics card'
  dev.lost.then((i) => {
    if (i.reason !== 'destroyed') say(t('msg.lost'), t('msg.reload'))
  })
  dash = D.dash = new Dash(D, {
    hands: () => hands?.last ?? (coarse ? 'touch' : 'keys'),
    button: (a) => hands?.button(a),
    isFull: () => !!document.fullscreenElement,
    noFull: () => !document.fullscreenEnabled,
    shared: () => !!others || !!joining || q.has('play'),
    inside: () => !!(others?.job?.it.looks || others?.job?.it.hold),
    full,
    tapes,
    renew,
    travel,
    manual: (tall) => contents(hands.last, (a) => hands.label(a), t, tall, book),
    book,
    lost: () => saves.lost,
    // they are done with it
    fit: (changes, shop) => {
      book.fit(changes)
      if (changes.jobs.includes('coffee')) D.sim.lot.can = 1
      book.dress(D.sim)
      D.sim.tape.mark('work', 0.8, { what: shop })
    },
    words: fillPage,
    shiver: () => hands.rumble(0.7, 0.5, 160),
    start: key,
  })
  // their system asks for less movement: a cut instead of a tape wound on
  D.night.cut = dash.still
  hands = D.hands = new Hands(D, $('#stage'), {
    mode,
    dash,
    night: D.night,
    awake: (touched) => touched && voice(),
    changed: () => dash.changed(),
    tape: () => mode() !== 'watch' && dash.press('eject'),
    skip: () => D.night.skip(),
    job: () => others?.job?.it,
    stir: () => {
      moved = performance.now()
      demo?.stop()
    },
    zoom: (k) => (D.sim.tele = Math.min(4, Math.max(1, (D.sim.tele || 1) * k))),
    lamp,
    full,
    mute,
    info: () => {
      info = !info
      $('#info').hidden = !info
      $('#info').textContent = '…'
    },
  })
  dash.apply()
  D.book = book
  // whatever is worth remembering is worth keeping, at once
  D.sim.tape.heard = (m) => {
    if (!D.sim.stock && !D.sim.auto && book.moment(m)) D.sim.events.push('stamp')
    keep()
  }
  D.sim.visited = (shop) => {
    if (book.visit(shop, D.sim.t + D.sim.hour)) D.sim.events.push('stamp')
    keep()
  }
  demo = D.demo = new Attract(D, {
    others: () => !!others,
    changed: () => hands.clear(),
  })
  D.rec.bare = bare
  D.night.said = (state) => {
    hands.clear()
    if (demo.on) return // nobody is playing
    if (state === 'drive') {
      awake()
      if (saves.begin()) keep()
      if (!D.played) {
        D.played = true
        dispatchEvent(new Event('52in1:playing'))
      }
    }
    if (state === 'held' || state === 'garage') dash.wake()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keep()
      // nobody is watching the road
      if (D.night.driving && !D.sim.auto && !demo.on) D.night.hold(true)
      snd?.c.suspend()
    } else {
      moved = performance.now()
      snd?.c.resume()
      if (!D.night.driving) return
      awake()
    }
  })
  addEventListener('pagehide', keep)
  document.addEventListener('fullscreenchange', () => dash.apply())
  setInterval(keep, 10000)
  // The first picture takes a moment, because the graphics card has to learn all of this first: the garage, and the road behind it.
  const dealt = joining && (await joining)
  if (dealt) {
    others = D.others = new Together(D, dealt, {
      start: voice,
      end: () => setTimeout(() => snd?.c.suspend(), 400),
    })
  } else if (q.has('play')) others = D.others = new Alone(D, q.get('play'))
  else if (q.has('hold') || q.has('road')) D.night.road()
  else D.night.park(back())
  // (whoever is compared with others drives what they drive)
  book.dress(D.sim, !!others)
  D.advance(1 / 60, (dt) => {
    D.night.step(dt)
    dash.step(dt)
  })
  draw(1 / 60)
  await dev.queue.onSubmittedWorkDone()
  D.lighten()
  $('#load').hidden = true
  document.body.dataset.ready = '1'
  // for whoever films it: one scene at a time
  if (!others) window.attract = { clips: [...NAMES], play: (name) => demo.play(name) }
  if (q.has('hold')) return
  moved = performance.now()
  since = last = performance.now()
  if (dealt) others.ready()
  requestAnimationFrame(loop)
})()
