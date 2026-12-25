import { start } from './main.js'
import { Sound } from './audio.js'
import { Dash } from './dash.js'
import { Hands } from './input.js'
import { t, lang, dir, fillPage } from './lang.js'
import { plain } from './osd.js'
import { words, place, way, verdict, SIGNS } from './tape.js'
import { joining, Together, Alone } from './together.js'
import { Attract, NAMES, WAIT } from './attract.js'
import { MORNING } from './night.js'
import { chart, PLACES } from './chart.js'

const $ = (s) => document.querySelector(s),
  q = new URLSearchParams(location.hash.slice(1)),
  bare = new URLSearchParams(location.search).has('noui'), // nothing on the picture but what the camcorder has recorded
  coarse = matchMedia('(pointer: coarse)').matches,
  hub = () => globalThis.AIHubSettings // the volumes of 52in1, when the game is played there
const LEVELS = [2, 3, 4, 6, 8, 12, 16] // exposures per picture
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
  info = false,
  paper = null, // what is held in front of the camera: the card of the tape, or the car's book
  gpu = 0,
  busy = false,
  late = 0,
  seen = 0,
  ceiling = 16,
  retry = 0,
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
const tag = (name, text, cls) => {
  const e = document.createElement(name)
  if (text !== undefined) e.textContent = text
  if (cls) e.className = cls
  return e
}

// ---------------------------------------------------------------- where you are
const mode = () => {
  if (demo?.on) return 'demo'
  if (paper) return 'paper'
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
    wind: D.night.state === 'wind' ? D.rec.search || 0.4 : Math.max(0.8 * D.sim.yard.quick, demo?.on ? D.rec.search : 0),
    held: D.night.state === 'held' && !D.night.live,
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
      e = L[k + 3] / (90 + (L[k] - p[0]) ** 2 + (L[k + 1] - p[1]) ** 2 + (L[k + 2] - p[2]) ** 2)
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
const SHELF = 'night-tape.shelf',
  LEFT = 'night-tape.tape',
  read = (k) => {
    try {
      return JSON.parse(localStorage.getItem(k))
    } catch {
      return null // no storage here: then nothing is kept, and that is all
    }
  },
  store = (k, v) => {
    try {
      if (v === null) localStorage.removeItem(k)
      else localStorage.setItem(k, JSON.stringify(v))
    } catch {
      /* as above */
    }
  },
  shelf = () => (Array.isArray(read(SHELF)) ? read(SHELF) : []).filter((c) => c && Array.isArray(c.marks) && Array.isArray(c.way))
// fives, the way they are counted in Japan: one character of five strokes
const tally = (n) => {
  const strokes = ['M3 3H17', 'M10 3V17', 'M10 10H16', 'M5 9V17', 'M2 17H18'],
    svg = []
  for (let i = 0; i < Math.min(n, 40); i += 5) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    s.setAttribute('viewBox', '0 0 20 20')
    for (const d of strokes.slice(0, n - i)) {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      p.setAttribute('d', d)
      s.append(p)
    }
    svg.push(s)
  }
  return svg
}
const time = (sec) => {
  const d = new Date(new Date(1993, 9, 18, 2, 47, 11).getTime() + sec * 1000)
  return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0')
}
const write = (c, no) => {
  $('#no').textContent =
    t('card.no', { no: String(no) }) + ' · ' + new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(1993, 9, 18))
  const roads = way(c)
  $('#way').replaceChildren(
    ...(roads.length
      ? roads.map((r, i) => {
          const s = tag('span', (i ? (dir === 'rtl' ? '← ' : '→ ') : '') + SIGNS[r])
          s.append(tag('small', t('road.' + r)))
          return s
        })
      : [tag('span', t('card.empty'))]),
  )
  const minutes = Math.round(c.minutes)
  $('#far').textContent = t('card.km', { km: c.km }) + ' · ' + t('card.minutes', { count: minutes })
  $('#list').replaceChildren(
    ...c.marks.map((m) => {
      const li = tag('li'),
        what = tag('span', words(m))
      if (m.at) what.append(tag('small', place(m)))
      li.append(tag('b', String(m.no).padStart(2, '0')), tag('time', time(m.clock)), what)
      return li
    }),
  )
  $('#tally').replaceChildren(
    ...['quiet', 'loud']
      .filter((k) => c[k] > 0)
      .map((k) => {
        const s = tag('span', t('card.' + k))
        s.append(...tally(c[k]))
        s.setAttribute('aria-label', `${t('card.' + k)}: ${c[k]}`)
        return s
      }),
  )
  $('#word').textContent = verdict(c)
}
let cards = [],
  open = 0
const pick = (i) => {
  open = Math.min(cards.length - 1, Math.max(0, i))
  document.querySelectorAll('#shelf button').forEach((b, k) => b.setAttribute('aria-pressed', k === open))
  write(cards[open], cards.first + open)
}
function eject() {
  if (others) return // that tape belongs to everybody
  const past = shelf(),
    mine = D.sim.tape.card()
  cards = [...past, mine].slice(-12)
  cards.first = past.length + 2 - cards.length
  $('#shelf').replaceChildren(
    ...cards.map((c, i) => {
      const li = tag('li'),
        r = way(c).at(-1),
        b = tag('button', `${cards.first + i}  ${r ? t('road.' + r) : t('card.blank')}`)
      b.onclick = () => pick(i)
      li.append(b)
      return li
    }),
  )
  $('#shelf').hidden = !past.length
  pick(cards.length - 1)
  hold('tape')
}
// something to read, held in front of the camera. The night waits behind it, out of focus.
function hold(what) {
  if (paper === what) return
  if (!what) {
    $('#' + paper).hidden = true
    paper = null
    dash.paper = false
    hands.clear()
    if (cards.drove) D.night.hold(false)
    cards.drove = false
    return
  }
  cards.drove = D.night.state === 'drive'
  D.night.hold(true)
  if (what === 'tape') D.sim.events.push('play')
  if (what === 'book') manual()
  paper = what
  dash.paper = true
  hands.clear()
  keysOn('#' + what)
  $('#' + what).hidden = false
  $('#' + what).scrollTop = 0
  $('#' + what + ' .first').focus({ preventScroll: true })
}
// This tape goes on the shelf. A new one is another night, with another weather.
const shelve = () => {
  const { tape, weather, lot } = D.sim,
    c = tape.card()
  if (c.km > 1) store(SHELF, [...shelf(), c].slice(-40))
  tape.fresh()
  store(LEFT, null)
  weather.seed = Math.floor(Math.random() * 1e5)
  lot.can = weather.late = 0
}
function renew() {
  shelve()
  cards.drove = false
  hold(null)
  D.night.park()
}
// The tape stays in the camera. Whoever comes back tomorrow finds it, and the road, where they left them.
const leave = () => {
  if (others || demo?.on || !D || (!D.night.driving && D.night.state !== 'held')) return
  if (D.sim.tape.m < 200) return
  store(LEFT, {
    tape: D.sim.tape.pack(),
    S: D.sim.me.s,
    d: D.sim.me.d,
    clock: D.sim.t + D.sim.hour,
    seed: D.sim.weather.seed,
    can: D.sim.lot.can,
    late: D.sim.weather.late,
  })
}
const back = () => {
  const o = read(LEFT),
    { sim, net } = D
  // the same night again; and somebody's first one is a night on which it begins to rain
  sim.weather.seed = Number.isFinite(o?.seed) ? o.seed : sim.weather.soon(Number.isFinite(o?.clock) ? Math.max(0, o.clock) : 0)
  if (!o || !Number.isFinite(o.S) || !Number.isFinite(o.clock)) return {}
  sim.lot.can = o.can ? 1 : 0 // cold by now
  sim.weather.late = Number.isFinite(o.late) ? o.late : 0
  try {
    sim.tape.unpack(o.tape)
  } catch {
    sim.tape.fresh()
    return {}
  }
  // It had got light, and the tape was full. Whoever comes back after that comes back for another night.
  if (o.clock > MORNING) return (shelve(), {})
  const r = net.road(o.S),
    there = [...net.roads, net.circuit].includes(r) && o.S >= r.from && o.S < r.from + r.L
  return { clock: Math.max(0, o.clock), ...(there ? { S: o.S } : {}) }
}

// ---------------------------------------------------------------- the car's book: where to go, and what does what
// The tape is wound on, and you are somewhere else. It takes as much of the night as it would have.
const travel = (name) => {
  const { net, night, sim } = D,
    garage = night.state === 'garage',
    r = [...net.roads, net.circuit].find((r) => r.name === name),
    S = r.from + PLACES[name],
    now = garage ? night.from.clock : sim.t + sim.hour,
    // out to the circuit it is the better part of an hour, and back again; but not so late that the night is over by then
    far = (r === net.circuit) !== (net.road(garage ? night.from.S : sim.me.s) === net.circuit),
    clock = now + (far ? Math.max(240, Math.min(55 * 60, MORNING - 25 * 60 - now)) : garage ? 0 : 240)
  hold(null)
  if (night.state === 'held') night.hold(false)
  night.from = { S, clock }
  awake()
  night.wind(garage ? 1.9 : undefined)
}
const map = () => {
  const { net, sim, night } = D
  $('#map').hidden = !!others
  if (others) return
  $('#chart').replaceChildren(
    chart(net, night.state === 'garage' ? night.from.S : sim.me.s, (name) => {
      const b = tag('button', undefined, 'sign' + ({ park: ' p', circuit: ' c' }[name] || ''))
      b.append(tag('span', SIGNS[name]), tag('small', t('road.' + name)))
      b.onclick = () => travel(name)
      return b
    }),
  )
}
const manual = () => {
  map()
  const touch = hands.last === 'touch',
    pad = hands.last === 'pad',
    rows = touch
      ? []
      : [
          ['steer', 'steer'],
          ['gas', 'gas'],
          ['brake', 'brake'],
          ['look', pad ? 'look' : 'mouse'],
          ['down up', 'gears'],
          ['auto', 'auto'],
          ['speed', 'speed'],
          ['cam', 'cam'],
          ['view', 'view'],
          ['radio', 'radio'],
          ['wipe', 'wipe'],
          ['hold', 'hold'],
          ['tape', 'tape'],
          ...(pad
            ? []
            : [
                ['zoom', 'zoom'],
                ['full', 'full'],
              ]),
        ]
  $('#rows').replaceChildren(
    ...rows.map(([a, id]) => {
      const li = tag('li'),
        k = tag('span')
      for (const x of a.split(' ')) for (const s of [].concat(hands.label(x).split(/ (?=\S(?: |$))/))) k.append(tag('kbd', s), ' ')
      li.append(k, tag('span', t('book.' + id)))
      return li
    }),
  )
  $('#notes').replaceChildren(
    ...[...(touch ? ['touch.steer', 'touch.look', 'touch.dash'] : []), 'self', 'fork', 'park', 'circuit', 'rain', 'index'].map((id) =>
      tag('p', t('book.' + id)),
    ),
  )
}
// the button that does it stands on each button of the page, if there is one in your hands
const keysOn = (where) => {
  for (const b of document.querySelectorAll(where + ' [data-key]')) {
    b.querySelector('kbd')?.remove()
    if (hands.last !== 'touch') b.append(tag('kbd', hands.label(b.dataset.key)))
  }
}
const words_ = () => {
  document.documentElement.dataset.joined = /^(zh|hi|bn|ar)/.test(lang) ? '1' : ''
  for (const e of document.querySelectorAll('.paper')) e.dir = dir
  fillPage()
  $('#card h1').dir = 'ltr'
}
// Keys and buttons while there is something to read. Says whether it was meant for the paper.
const reading = (code) => {
  const on = document.activeElement
  if (paper === 'book') {
    const signs = [...document.querySelectorAll('#chart .sign')],
      i = signs.indexOf(on)
    if (/^Arrow(Left|Right)$/.test(code) && signs.length) {
      signs[i < 0 ? 0 : (i + (code === 'ArrowRight' ? 1 : -1) + signs.length) % signs.length].focus()
      return true
    }
    if (/^(Enter|Space)$/.test(code) && i >= 0) return (on.click(), true)
    if (/^(Escape|Enter|Space|KeyB)$/.test(code)) return (hold(null), true)
    return false
  }
  if (code === 'Escape' || code === 'KeyT') return (hold(null), true)
  if (code === 'KeyN') return (renew(), true)
  if (code === 'ArrowLeft' || code === 'ArrowRight') return (pick(open + (code === 'ArrowRight' ? 1 : -1)), true)
  if (code === 'Enter') {
    if (on?.tagName === 'BUTTON') on.click()
    else hold(null)
    return true
  }
  return false
}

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
  if (paper || bare) lines = []
  else if (demo?.on) lines = demo.lines(DEMO[hands.last])
  else if (others?.words) lines = others.words.map((text, i) => ({ text, size: i ? 1 : 1.15 }))
  else if (others) lines = n.state === 'held' ? dash.words() : []
  else if (n.state === 'garage') lines = [...(n.t < 4 ? big(t('deck.play') + ' ▶') : []), ...dash.words()]
  else if (n.state === 'start') lines = n.t > 1.4 ? hints() : []
  else if (n.state === 'wind') lines = [...big('▶▶'), ...hints()]
  else if (n.state === 'held') lines = [...big(t('deck.pause') + ' ❚'), ...dash.words()]
  else if (D.sim.yard.quick > 0.1) lines = big('▶▶')
  else if (D.sim.yard.rest?.t > 2.4 && D.sim.yard.rest.t < 9 && !D.sim.yard.rest.start)
    lines = ['rest.go', 'rest.wind'].map((h) => ({ text: t('hint.' + (hands.last === 'touch' ? 'touch.' : '') + h) }))
  else if (n.t < 2.4) lines = big(t('deck.play') + ' ▶')
  D.rec.say(lines, { lang, dir })
  // and for those who listen to a screen
  const text = demo?.on ? t(DEMO[hands.last]) : n.driving && !D.sim.yard.rest ? '' : plain(lines.map((l) => l.text).join(' '))
  if (text !== titles.was) $('#say').textContent = titles.was = text
}

const draw = (dt, open) => {
  if (globalThis.BLIND) return // some tests have no use for a picture
  D.shoot(dt, open)
  D.show()
}

// takes as many exposures as this graphics card has time for, and no more
function pace(T) {
  const n = D.rec.N,
    i = LEVELS.indexOf(n),
    room = T * 1000
  if (++seen < (gpu > room * 2.5 ? 8 : 50)) return
  if (late > 0.35 && gpu > room * 0.6 && i > 0) {
    ceiling = n
    retry = performance.now() + 30000
    D.rec.use(D.rec.device, LEVELS[Math.max(0, i - (gpu > room * 1.6 ? 2 : 1))])
    seen = late = 0
  } else if (late < 0.04 && gpu < room * 0.38 && i < LEVELS.length - 1 && (LEVELS[i + 1] < ceiling || performance.now() > retry)) {
    D.rec.use(D.rec.device, LEVELS[i + 1])
    seen = 0
  }
}

function picture(now, el) {
  const T = D.rec.device === 'film' ? 1 / 24 : 1 / 60
  acc += el
  if (acc < T * 0.92) return
  let steps = 0,
    gone = [T, 0]
  do {
    hands.read(now)
    D.advance(T, (dt) => {
      demo.step(dt)
      gone = D.night.step(dt)
      dash.step(dt)
      others?.step(dt)
    })
    acc -= T
    steps++
  } while (acc >= T && steps < 5)
  if (acc > T) acc = 0
  late += ((steps > 1 ? 1 : 0) - late) * 0.04
  if (hands.touch.size) moved = performance.now() // a hand that rests on something is somebody as well
  if (!demo.on && !others && !paper && D.night.state === 'garage' && D.night.t > WAIT && performance.now() - moved > WAIT * 1000)
    demo.loop()
  titles()
  const t0 = performance.now()
  draw(...gone)
  others?.drawn?.()
  shown++
  if (!busy) {
    busy = true
    D.renderer.backend.device.queue.onSubmittedWorkDone().then(() => {
      gpu += (performance.now() - t0 - gpu) * (gpu ? 0.1 : 1)
      busy = false
    })
  }
  if (snd?.c.state === 'running') snd.update(D.sim, D.rec.device, loud())
  // Not every button counts as a touch for a browser. What happens before it lets the sound start is kept for a moment and then
  // forgotten, or it would all be heard at once.
  else if (now - asked > 400) D.sim.events.length = 0
  hands.sense()
  pace(T)
}

function loop(now) {
  requestAnimationFrame(loop)
  const el = Math.min(0.25, Math.max(0, (now - last) / 1000))
  last = now
  if (document.hidden) return
  hands.poll(now)
  picture(now, el)
  if (now - since > 1000) {
    const fps = (shown * 1000) / (now - since)
    shown = 0
    since = now
    if (info)
      $('#info').textContent =
        `${fps.toFixed(fps < 10 ? 1 : 0)} pictures a second · ${D.rec.n} exposure${D.rec.n > 1 ? 's' : ''} each, ${D.rec.W} × ${D.rec.H} · ${gpu.toFixed(1)} ms per picture · ${D.gpu}`
  }
}

;(async () => {
  words_()
  if (!navigator.gpu) return say(t('msg.webgpu'), t(window.isSecureContext ? 'msg.browser' : 'msg.secure'))
  try {
    D = window.D = await start($('#c'), {
      N: +q.get('n') || (coarse ? 6 : 16),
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
    eject,
    book: () => hold('book'),
    words: words_,
    shiver: () => hands.rumble(0.7, 0.5, 160),
    start: () => {
      // on a phone every bit of the screen counts
      if (hands.last === 'touch' && window.top === window && !document.fullscreenElement)
        document.documentElement.requestFullscreen?.().catch(() => {})
      awake()
      D.night.key()
    },
  })
  // their system asks for less movement: a cut instead of a tape wound on
  D.night.cut = dash.still
  hands = D.hands = new Hands(D, $('#stage'), {
    mode,
    dash,
    night: D.night,
    awake: (touched) => touched && voice(),
    changed: () => {
      dash.apply()
      if (paper) keysOn('#' + paper)
      if (paper === 'book') manual()
    },
    tape: () => (paper ? hold(null) : mode() === 'watch' ? null : eject()),
    paper: reading,
    skip: () => D.night.skip(),
    job: () => others?.job?.it,
    stir: () => {
      moved = performance.now()
      demo?.stop()
    },
    scroll: (y) => ($('#' + paper).scrollTop += y),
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
  demo = D.demo = new Attract(D, {
    others: () => !!others,
    close: () => paper && hold(null),
    changed: () => hands.clear(),
  })
  D.rec.bare = bare
  D.night.said = (state) => {
    hands.clear()
    if (demo.on) return // nobody is playing
    if (state === 'drive') {
      awake()
      if (!D.played) {
        D.played = true
        dispatchEvent(new Event('52in1:playing'))
      }
    }
    if (state === 'held' || state === 'garage') dash.wake()
  }
  $('#in').onclick = () => hold(null)
  $('#new').onclick = renew
  $('#shut').onclick = () => hold(null)
  // paper can be swiped away
  for (const e of document.querySelectorAll('.paper')) {
    let from = null
    e.addEventListener('pointerdown', (p) => {
      hands.use(p.pointerType === 'mouse' ? 'keys' : 'touch')
      from = p.pointerType === 'mouse' ? null : [p.clientX, p.clientY, e.scrollTop]
    })
    e.addEventListener('touchend', (p) => {
      if (!from) return
      const f = p.changedTouches[0],
        dx = f.clientX - from[0],
        dy = f.clientY - from[1]
      if ((Math.abs(dx) > 90 && Math.abs(dx) > 2 * Math.abs(dy)) || (dy > 110 && from[2] <= 0 && dy > 2 * Math.abs(dx))) hold(null)
      from = null
    })
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      leave()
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
  addEventListener('pagehide', leave)
  document.addEventListener('fullscreenchange', () => dash.apply())
  setInterval(leave, 10000)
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
  D.advance(1 / 60, (dt) => {
    D.night.step(dt)
    dash.step(dt)
  })
  draw(1 / 60)
  await dev.queue.onSubmittedWorkDone()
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
