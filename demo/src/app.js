import { start } from './main.js'
import { Sound } from './audio.js'

const $ = (s) => document.querySelector(s),
  key = {},
  q = new URLSearchParams(location.hash.slice(1)),
  coarse = matchMedia('(pointer: coarse)').matches
const LEVELS = [2, 3, 4, 6, 8, 12, 16] // exposures per picture
let D,
  snd = null,
  music = false,
  sound = false,
  last = 0,
  acc = 0,
  shown = 0,
  since = 0,
  info = false,
  uiAt = 0,
  touch = 0,
  touchAt = -1e9,
  tapAt = 0,
  hands = 'keys', // what you drove with last: with a stick you steer every bend yourself, with keys or a finger you get some help
  buzzAt = 0
let gpu = 0,
  busy = false,
  late = 0,
  seen = 0,
  ceiling = 16,
  retry = 0
const say = (h, t) => {
  const a = document.createElement('h1'),
    b = document.createElement('p')
  a.textContent = h
  b.textContent = t
  $('#msg').replaceChildren(a, b)
  $('#msg').hidden = false
  $('#bar').hidden = $('#load').hidden = true
}
const label = () => {
  for (const b of document.querySelectorAll('[data-dev]')) b.setAttribute('aria-pressed', b.dataset.dev === D.rec.device)
  $('#view').textContent = D.sim.view === 'inside' ? 'Film from the car behind' : 'Film from inside'
  $('#snd').textContent = sound ? 'Sound off' : 'Sound on'
  $('#radio').textContent = music ? 'Radio off' : 'Radio on'
}
const device = (d) => {
  D.rec.use(d)
  D.sim.jolt = Math.max(D.sim.jolt, 0.5)
  acc = seen = late = 0
  label()
}
const view = () => {
  const s = D.sim
  s.film(s.view === 'inside' ? 'behind' : 'inside')
  s.jolt = 0.7
  D.rec.fresh = true
  label()
}
const voice = (on) => {
  if (on && !snd) {
    try {
      snd = new Sound()
    } catch {
      return
    }
  }
  if (snd) snd.c.resume()
  sound = on
  label()
}
const radio = (on = !music) => {
  if (on && !sound) voice(true)
  music = on && !!snd
  if (snd) snd.radio(music)
  label()
}
const wake = () => {
  uiAt = performance.now()
  document.body.classList.remove('quiet')
}
const pads = () => {
  try {
    return [...navigator.getGamepads()].filter((p) => p && p.connected)
  } catch {
    return []
  }
}
const once = (id, down, f) => {
  if (down && !key[id]) f()
  key[id] = down ? 1 : 0
}

// ---------------------------------------------------------------- the tape comes out
let out = false,
  alone = true // was Back pressed without Menu?
const SHELF = 'night-tape.shelf',
  shelf = () => {
    try {
      return JSON.parse(localStorage.getItem(SHELF)) || []
    } catch {
      return [] // no storage here: then nothing is kept, and that is all
    }
  },
  tag = (name, text, cls) => {
    const e = document.createElement(name)
    if (text !== undefined) e.textContent = text
    if (cls) e.className = cls
    return e
  }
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
const clock = (t) => {
  const d = new Date(new Date(1993, 9, 18, 2, 47, 11).getTime() + t * 1000)
  return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0')
}
const write = (c, no) => {
  $('#no').textContent = `No. ${no} · OCT. 18, 1993`
  $('#way').replaceChildren(
    ...(c.way.length ? c.way : [['', 'nothing on it yet']]).map(([jp, en], i) => {
      const s = tag('span', (i ? '→ ' : '') + jp)
      s.append(tag('small', en))
      return s
    }),
  )
  $('#far').textContent = `${c.km.toFixed(1)} km, ${Math.round(c.minutes)} minute${Math.round(c.minutes) === 1 ? '' : 's'}`
  $('#list').replaceChildren(
    ...c.marks.map((m) => {
      const li = tag('li')
      li.append(tag('b', String(m.no).padStart(2, '0')), tag('time', clock(m.clock)), tag('span', m.text))
      return li
    }),
  )
  $('#tally').replaceChildren(
    ...[
      ['quiet', c.quiet],
      ['loud', c.loud],
    ]
      .filter(([, n]) => n > 0)
      .map(([name, n]) => {
        const s = tag('span', name)
        s.append(...tally(n))
        s.setAttribute('aria-label', `${name}: ${n}`)
        return s
      }),
  )
  $('#word').textContent = c.word
}
function eject(on = !out) {
  if (on === out) return
  out = on
  $('#tape').hidden = !out
  $('#bar').inert = $('#stage').inert = out
  if (snd) {
    snd.clunk()
    if (out) setTimeout(() => out && snd.update(D.sim, D.rec.device, false), 420)
  }
  if (!out) {
    last = performance.now()
    acc = 0
    D.rec.fresh = true
    D.sim.jolt = 1
    return
  }
  const past = shelf(),
    mine = D.sim.tape.card()
  write(mine, past.length + 1)
  const pick = (b, c, no) => {
    for (const q of document.querySelectorAll('#shelf button')) q.setAttribute('aria-pressed', q === b)
    write(c, no)
  }
  $('#shelf').replaceChildren(
    ...[...past, mine].slice(-12).map((c, i, a) => {
      const no = past.length + 2 - a.length + i,
        li = tag('li'),
        b = tag('button', `${no}  ${c.way.at(-1)?.[1] ?? 'blank'}`)
      b.setAttribute('aria-pressed', c === mine)
      b.onclick = () => pick(b, c, no)
      li.append(b)
      return li
    }),
  )
  $('#shelf').hidden = !past.length
  for (const k in key) key[k] = 0
  $('#in').focus({ preventScroll: true })
}
function renew() {
  const c = D.sim.tape.card()
  if (c.km > 1)
    try {
      localStorage.setItem(SHELF, JSON.stringify([...shelf(), c].slice(-40)))
    } catch {
      /* as above */
    }
  D.sim.tape.fresh()
  eject(false)
}

function read(now) {
  const s = D.sim,
    I = s.input,
    K = (...a) => a.some((k) => key[k])
  let steer = (K('ArrowRight', 'KeyD') ? 1 : 0) - (K('ArrowLeft', 'KeyA') ? 1 : 0),
    gas = K('ArrowUp', 'KeyW') ? 1 : 0,
    brake = K('ArrowDown', 'KeyS', 'Space') ? 1 : 0,
    look = K('KeyC'),
    head = [0, 0]
  if (steer || gas || brake) hands = 'keys'
  for (const p of pads()) {
    const b = (i) => (p.buttons[i] ? p.buttons[i].value : 0),
      x = p.axes[0] || 0
    if (Math.abs(x) > 0.12 || b(6) > 0.05 || b(7) > 0.05) hands = 'pad'
    if (Math.abs(x) > 0.12) steer = (Math.sign(x) * (Math.abs(x) - 0.12)) / 0.88
    if (b(14) || b(15)) {
      steer = b(15) ? 1 : -1
      hands = 'keys'
    }
    gas = Math.max(gas, b(7), b(0) ? 1 : 0)
    brake = Math.max(brake, b(6), b(1) ? 1 : 0)
    look ||= b(10) > 0
    once('_down', b(4) > 0, () => (I.shift = -1))
    once('_up', b(5) > 0, () => (I.shift = 1))
    once('_auto', b(13) > 0, () => (s.drive.auto = true))
    once('_radio', b(12) > 0, () => radio())
    if (hands === 'pad') buzz(p, now)
    // the right stick turns your head. Browsers put it on axes 2 and 3 of a pad they know; others may have a trigger in between.
    const [rx, ry] = p.mapping === 'standard' || p.axes.length < 5 ? [2, 3] : [3, 4],
      hx = p.axes[rx] || 0,
      hy = p.axes[ry] || 0,
      far = Math.hypot(hx, hy)
    if (far > 0.14) {
      const k = Math.min(1, (far - 0.14) / 0.82) / far
      head = [hx * k, -hy * k]
    }
    once('_view', b(3) > 0, view)
    once('_dev', b(2) > 0, () => device({ tape: 'film', film: 'none', none: 'tape' }[D.rec.device]))
  }
  if (touch) {
    hands = 'keys'
    touchAt = now
    if (touch === 3) brake = 1
    else {
      steer = touch === 1 ? -1 : 1
      gas = 1
    }
  } else if (now - touchAt < 6000) gas = Math.max(gas, 0.8)
  I.steer = steer
  I.gas = gas
  I.brake = brake
  I.keys = hands === 'keys'
  s.head = head
  s.hold = look ? 'speed' : null
}

// what you feel in your hands: the joints of the road, the tyres when they are about to let go, and the wall
function buzz(p, now) {
  const s = D.sim
  if (now - buzzAt < 60 || s.auto || !p.vibrationActuator?.playEffect) return
  const v = Math.abs(s.me.v),
    weak = (s.bump > 0.4 ? 0.16 : 0) + Math.min(0.4, Math.max(0, s.slip - 0.7) * 0.5) * Math.min(1, v / 8),
    strong = Math.min(1, s.shake * 0.7) + (s.rub > 0 && v > 2 ? 0.25 : 0)
  if (weak + strong < 0.04) return
  buzzAt = now
  p.vibrationActuator
    .playEffect('dual-rumble', { duration: 90, weakMagnitude: Math.min(1, weak), strongMagnitude: Math.min(1, strong) })
    .catch(() => {})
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
  let steps = 0
  do {
    read(now)
    D.advance(T)
    acc -= T
    steps++
  } while (acc >= T && steps < 5)
  if (acc > T) acc = 0
  late += ((steps > 1 ? 1 : 0) - late) * 0.04
  const t0 = performance.now()
  D.shoot(T)
  D.show()
  shown++
  if (!busy) {
    busy = true
    D.renderer.backend.device.queue.onSubmittedWorkDone().then(() => {
      gpu += (performance.now() - t0 - gpu) * (gpu ? 0.1 : 1)
      busy = false
    })
  }
  if (snd) snd.update(D.sim, D.rec.device, sound)
  else D.sim.events.length = 0
  pace(T)
}

function loop(now) {
  requestAnimationFrame(loop)
  const el = Math.min(0.25, Math.max(0, (now - last) / 1000))
  last = now
  if (document.hidden) return
  for (const p of pads()) {
    const b = (i) => p.buttons[i]?.value > 0
    // when it comes up again, and only if it went down by itself: Back and Menu together belong to the page the demo may be in
    if (b(8)) alone = (key._out ? alone : true) && !b(9)
    else if (key._out && alone) eject()
    key._out = b(8) ? 1 : 0
    if (out) {
      once('_in', b(0) || b(1), () => eject(false))
      once('_new', b(2) || b(3), renew)
    }
  }
  if (out) return
  picture(now, el)
  if (now - since > 1000) {
    const fps = (shown * 1000) / (now - since)
    shown = 0
    since = now
    if (info)
      $('#info').textContent =
        `${fps.toFixed(fps < 10 ? 1 : 0)} pictures a second · ${D.rec.n} exposure${D.rec.n > 1 ? 's' : ''} each, ${D.rec.W} × ${D.rec.H} · ${gpu.toFixed(1)} ms per picture · ${D.gpu}`
  }
  if (now - uiAt > 5000) document.body.classList.add('quiet')
}

;(async () => {
  if (!navigator.gpu)
    return say(
      'This demo needs WebGPU',
      window.isSecureContext
        ? 'This browser doesn’t have it, or has it switched off. An up-to-date Chrome or Edge on a computer with a graphics card will play it.'
        : 'Browsers only allow WebGPU on secure pages. Open the file itself, or use an https address.',
    )
  try {
    D = window.D = await start($('#c'), { N: +q.get('n') || (coarse ? 6 : 16) })
  } catch (e) {
    console.error(e)
    return e.message === 'no-webgpu'
      ? say(
          'This demo needs WebGPU',
          'The browser has WebGPU but found no graphics card it can use. Check that hardware acceleration is on in its settings.',
        )
      : say('The demo could not start', String(e.message || e))
  }
  const dev = D.renderer.backend.device,
    a = dev.adapterInfo || {}
  D.gpu = [a.vendor, a.architecture, a.description].filter(Boolean).join(' ') || 'unnamed graphics card'
  dev.lost.then((i) => {
    if (i.reason !== 'destroyed') say('The graphics card stopped answering', 'Reload the page to start again.')
  })
  const full = () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen?.().catch(() => {})
  }
  $('#out').onclick = () => eject(true)
  $('#in').onclick = () => eject(false)
  $('#new').onclick = renew
  const does = {
    KeyT: () => eject(),
    KeyR: () => radio(),
    Digit1: () => device('tape'),
    Digit2: () => device('film'),
    Digit3: () => device('none'),
    KeyV: view,
    KeyM: () => voice(!sound),
    KeyE: () => (D.sim.input.shift = 1),
    KeyQ: () => (D.sim.input.shift = -1),
    KeyG: () => (D.sim.drive.auto = true), // the gearbox looks after itself again
    KeyF: full,
    KeyI: () => {
      info = !info
      $('#info').hidden = !info
      $('#info').textContent = 'Measuring…'
    },
  }
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (out) {
      if (e.code === 'KeyT' || e.code === 'Escape') eject(false)
      return
    }
    const drive = /^(Arrow|Space$|Key[WASDQE]$)/.test(e.code)
    if (drive) e.preventDefault()
    if (!e.repeat) {
      does[e.code]?.()
      if (drive && !snd) voice(true)
    }
    key[e.code] = 1
  })
  addEventListener('keyup', (e) => {
    key[e.code] = 0
  })
  addEventListener('blur', () => {
    for (const k in key) key[k] = 0
    touch = 0
  })
  document.addEventListener('visibilitychange', () => {
    if (snd) document.hidden ? snd.c.suspend() : snd.c.resume()
  })
  for (const b of document.querySelectorAll('[data-dev]')) b.onclick = () => device(b.dataset.dev)
  $('#view').onclick = view
  $('#snd').onclick = () => voice(!sound)
  $('#radio').onclick = () => radio()
  $('#full').onclick = full
  for (const b of document.querySelectorAll('button'))
    b.addEventListener('click', (e) => {
      if (e.detail) b.blur()
    })
  for (const n of ['pointermove', 'pointerdown'])
    addEventListener(n, (e) => {
      if (e.pointerType !== 'touch' || e.target.closest('#bar')) wake()
    })
  addEventListener('focusin', wake)
  addEventListener(
    'wheel',
    (e) => {
      D.sim.tele = Math.min(4, Math.max(1, (D.sim.tele || 1) * Math.exp(-Math.sign(e.deltaY) * 0.12)))
    },
    { passive: true },
  )
  const T = (e) => {
    e.preventDefault()
    const n = e.touches.length
    if (e.type === 'touchstart') {
      if (!snd) voice(true)
      if (n === 1) tapAt = performance.now()
    }
    if (e.type === 'touchend' && !n && performance.now() - tapAt < 220) wake()
    touch = n === 0 ? 0 : n > 1 ? 3 : e.touches[0].clientX < innerWidth / 2 ? 1 : 2
  }
  for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) $('#stage').addEventListener(n, T, { passive: false })
  // the first picture takes a moment, because the graphics card has to learn all of this first
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) D.sim.calm = 0.2 // a steadier hand for people who asked their system for less movement
  D.sim.jolt = 1
  D.advance(1 / 60)
  D.shoot(1 / 60)
  D.show()
  label()
  await dev.queue.onSubmittedWorkDone()
  $('#load').hidden = true
  $('#bar').hidden = false
  wake()
  document.body.dataset.ready = '1'
  if (q.has('hold')) return
  since = last = performance.now()
  requestAnimationFrame(loop)
})()
