import { THINGS, NAMES } from './panel.js'
import { t, lang, dir, languages, free, speak, nameOf } from './lang.js'
import { SKIES, SPEEDS } from './weather.js'

// The dashboard is the menu. What the lamp points at is what your hand is on, and it does what it says: a dial turns, a switch
// rocks, the key drives off. It can be reached with a stick, with keys, with a mouse or with a finger, in the garage and whenever
// the tape is held. What is chosen here is kept for the next night.
const KEPT = 'night-tape.set',
  START = {
    cam: 'tape',
    sound: 7,
    music: 0,
    last: 6,
    shake: 2,
    aid: { pad: true, keys: true, touch: true }, // (`help` is what it was called when it did less, and that may still be kept somewhere)
    buzz: true,
    view: 'inside',
    gears: 'auto',
    sky: 'change',
    wipe: 'auto',
  },
  CAMS = ['tape', 'film', 'none'],
  SHAKE = ['none', 'little', 'some', 'lots'],
  CALM = [0.06, 0.45, 1, 1.7]
// where the things lie, seen from above, for whoever goes from one to the next by stick or key
const PLACE = Object.fromEntries(
  NAMES.map((n) => {
    const q = THINGS[n]
    return [n, n === 'key' ? [0.19, 0.075] : n === 'gears' ? [0, 0.35] : n === 'book' ? [-0.26, 0.09] : [q.u, q.v]]
  }),
)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

export class Dash {
  // hooks: what somebody else has to do, or knows: { eject, book, full, start, words, shiver, isFull, noFull, shared, hands, button, inside }
  constructor(D, hooks) {
    this.D = D
    this.hooks = hooks
    this.set = structuredClone(START)
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches // their system asks for less movement
    if (this.still) this.set.shake = 1
    try {
      const kept = JSON.parse(localStorage.getItem(KEPT)) || {}
      for (const k in START)
        if (typeof kept[k] === typeof START[k]) this.set[k] = typeof START[k] === 'object' ? { ...START[k], ...kept[k] } : kept[k]
    } catch {
      /* nothing is kept here: then every night starts the same */
    }
    this.at = 'key'
    this.look = 'wide' // wide: over the dashboard into the night; desk: all of the panel; near: one thing on it

    this.apply()
  }
  // the hand goes back to the key: whatever else you do, that is the way out
  wake() {
    this.at = 'key'
    this.moved = false
    this.look = 'wide'
    this.D.rec.still = this.D.night.state === 'held' && !this.D.night.live ? 1 : 0
    // a car that has been parked begins with the gearbox it is set to
    if (this.D.night.state === 'garage') this.D.sim.drive.auto = this.set.gears === 'auto'
    this.print()
  }
  camera(kind) {
    this.set.cam = kind
    this.D.sim.events.push('notch')
    this.apply()
    this.keep()
  }
  pause() {
    const { night } = this.D
    if (night.state === 'garage') this.hooks.start()
    else night.hold()
  }
  // may somebody's hand be on it?
  get open() {
    const s = this.D.night.state
    return s === 'garage' || s === 'held'
  }
  keep() {
    if (this.guest) return // that was only the tape playing by itself
    try {
      localStorage.setItem(KEPT, JSON.stringify(this.set))
    } catch {
      /* as above */
    }
  }
  get helped() {
    return this.set.aid[this.hooks.hands()]
  }

  // puts everything the way it is set: the dials, and what they stand for
  apply(which) {
    const { set: s, D } = this,
      P = D.panel
    s.shake = clamp(s.shake | 0, 0, 3)
    s.sound = clamp(s.sound | 0, 0, 10)
    s.music = clamp(s.music | 0, 0, 10)
    if (!CAMS.includes(s.cam)) s.cam = 'tape'
    if (!SKIES.includes(s.sky)) s.sky = 'change'
    if (!SPEEDS.includes(s.wipe)) s.wipe = 'auto'
    P.dial('cam', CAMS.indexOf(s.cam) / 2)
    P.dial('sound', s.sound / 10)
    P.dial('music', s.music / 10)
    P.dial('shake', s.shake / 3)
    P.dial('sky', SKIES.indexOf(s.sky) / 2)
    P.dial('wipe', SPEEDS.indexOf(s.wipe) / 3)
    D.sim.weather.glass.mode = s.wipe
    if (!this.dead('sky')) D.sim.weather.turn(s.sky)
    P.rock('help', this.helped)
    P.rock('buzz', s.buzz)
    P.rock('view', s.view === 'behind')
    P.rock('full', this.hooks.isFull())
    if (D.rec.device !== s.cam) {
      D.rec.use(s.cam)
      D.sim.jolt = Math.max(D.sim.jolt, 0.5)
    }
    D.sim.calm = CALM[s.shake]
    if (which === 'gears' || !this.up) D.sim.drive.auto = s.gears === 'auto'
    this.up = true
    this.print()
  }
  // the things that show something: the clock, the radio's window, the lamps in the switches, the tag on the key
  print() {
    const { set: s, D } = this,
      c = D.clock()
    D.panel.show({
      clock: c.getHours() + ':' + String(c.getMinutes()).padStart(2, '0'),
      music: s.music,
      name: this.open && this.at === 'lang' ? nameOf(lang) : '',
      gears: D.sim.drive.auto ? 'auto' : 'hand',
      on: { help: this.helped, buzz: s.buzz, view: s.view === 'behind', full: this.hooks.isFull() },
      button: this.hooks.button('ok'),
      laps: D.sim.laps.board,
    })
    const a = D.sim.drive
    // the lever stands in its gate, and in third, fourth or reverse while you change gear yourself
    const g = a.gear
    D.panel.put(
      'gears',
      a.auto ? [0, 0, 0.12] : [g < 0 ? 0.16 : g % 2 ? -0.13 : 0.13, 0, -0.1 - (g < 3 ? -0.05 : g < 5 ? 0 : 0.06)],
      undefined,
      18,
    )
  }

  // how far a dial has been turned, in degrees
  angle(n) {
    const s = this.set,
      share = {
        cam: CAMS.indexOf(s.cam) / 2,
        sound: s.sound / 10,
        music: s.music / 10,
        shake: s.shake / 3,
        sky: SKIES.indexOf(s.sky) / 2,
        wipe: SPEEDS.indexOf(s.wipe) / 3,
      }[n]
    return share === undefined ? 0 : THINGS[n].turn * (2 * share - 1)
  }

  // ---------------------------------------------------------------- the hand on it
  focus(name, near = true) {
    if (!THINGS[name] || this.dead(name)) return
    if (this.at !== name) this.D.sim.events.push('tick')
    this.at = name
    if (name !== 'key') this.moved = true
    this.look = near ? (name === 'key' ? 'wide' : 'near') : this.look
    this.print()
  }
  // What does nothing here stays dark: the language, if whoever opened the page has chosen it, the full screen, where there is none,
  // and the weather on a night with others, because it is the same for everybody.
  dead(name) {
    if (name === 'lang') return !free
    if (name === 'full') return !!this.hooks.noFull?.()
    return name === 'sky' && !!this.hooks.shared?.()
  }
  // to whatever lies next in that direction
  move(x, y) {
    const [u, v] = PLACE[this.at]
    let best = null
    for (const n of NAMES) {
      if (n === this.at || this.dead(n)) continue
      const du = PLACE[n][0] - u,
        dv = PLACE[n][1] - v,
        along = du * x + dv * y,
        across = Math.abs(du * y) + Math.abs(dv * x)
      if (along < 0.012 || across > along * 2.4) continue
      const far = along + across * 1.7
      if (!best || far < best.far) best = { n, far }
    }
    if (best) this.focus(best.n)
  }
  // One notch on, or back. Pressed instead of turned, a dial begins again after its last mark.
  turn(by, round = false, name = this.at) {
    const s = this.set,
      step = (v, n) => (round ? (v + by + n) % n : clamp(v + by, 0, n - 1)),
      say = (e) => this.D.sim.events.push(e)
    this.busy = 0.3
    if (this.dead(name)) return
    if (name === 'cam') s.cam = CAMS[step(CAMS.indexOf(s.cam), 3)]
    else if (name === 'sound') s.sound = step(s.sound, 11)
    else if (name === 'shake') s.shake = step(s.shake, 4)
    else if (name === 'music') s.music = step(s.music, 11)
    else if (name === 'sky') s.sky = SKIES[step(SKIES.indexOf(s.sky), 3)]
    else if (name === 'wipe') s.wipe = SPEEDS[step(SPEEDS.indexOf(s.wipe), 4)]
    else if (name === 'lang') {
      const L = languages
      speak(L[(L.indexOf(lang) + by + L.length) % L.length])
      this.hooks.words()
    } else return this.press(name)
    say('notch')
    if (s.music) s.last = s.music
    this.apply()
    this.keep()
  }
  press(name = this.at) {
    const s = this.set,
      { night, sim } = this.D
    if (this.dead(name)) return
    this.busy = 0.22
    if (name === 'key') return night.state === 'garage' ? this.hooks.start() : night.hold(false)
    if (name === 'music') s.music = s.music ? 0 : s.last || 6
    else if (['cam', 'sound', 'shake', 'lang', 'sky', 'wipe'].includes(name)) return this.turn(1, true, name)
    else if (name === 'help') s.aid[this.hooks.hands()] = !this.helped
    else if (name === 'buzz') {
      s.buzz = !s.buzz
      if (s.buzz) this.hooks.shiver()
    } else if (name === 'view') {
      s.view = s.view === 'inside' ? 'behind' : 'inside'
    } else if (name === 'full') this.hooks.full()
    else if (name === 'gears') {
      // from where the lever really is: whoever has changed gear by hand has already moved it
      sim.drive.auto = !sim.drive.auto
      s.gears = sim.drive.auto ? 'auto' : 'hand'
    } else if (name === 'eject') {
      this.D.panel.press('eject')
      this.D.panel.put('eject', [0, 0, 0])
      return this.hooks.eject()
    } else if (name === 'book') return this.hooks.book()
    sim.events.push('click')
    this.apply(name)
    this.keep()
  }
  // Which of them lies in a direction the camera looks in? ray: to the right, up, and ahead.
  pick([x, y, z]) {
    const o = this.D.sim.op,
      // the same turns the camera makes: roll, pitch, yaw
      c = Math.cos(o.ar),
      s = Math.sin(o.ar),
      a = [x * c - y * s, x * s + y * c, -z],
      cp = Math.cos(o.ap),
      sp = Math.sin(o.ap),
      b = [a[0], a[1] * cp - a[2] * sp, a[1] * sp + a[2] * cp],
      cy = Math.cos(-o.ay),
      sy = Math.sin(-o.ay),
      d = [b[0] * cy + b[2] * sy, b[1], -b[0] * sy + b[2] * cy],
      l = Math.hypot(...d)
    let best = null
    for (const n of NAMES) {
      const q = THINGS[n],
        // the tag on the key is what one aims at
        p = n === 'key' ? [q.p[0], q.p[1] - 0.025, q.p[2] + 0.03] : q.p,
        v = [p[0] - o.x, p[1] - o.y, p[2] - o.z],
        run = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l
      if (run < 0.05) continue
      const miss = Math.sqrt(Math.max(0, v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - run * run)) / (q.r * (n === 'key' ? 1.25 : 1.1))
      if (miss < 1 && (!best || miss < best.miss)) best = { n, miss }
    }
    // is that at least the dashboard, or already the road?
    return { thing: best?.n ?? null, low: d[1] / l < -0.27 }
  }

  // ---------------------------------------------------------------- every field
  step(dt) {
    const { sim, panel, night } = this.D,
      on = this.open,
      W = panel.want
    // Your hand. It stays on the wheel until there is something to do with it.
    this.busy = Math.max(0, (this.busy || 0) - dt)
    const out = this.moved && on && !this.paper,
      key = night.state === 'start' && night.t < 1.75
    if (out || key) {
      const n = key ? 'key' : this.at,
        q = THINGS[n]
      sim.reach = {
        at: q.hold,
        from: q.from,
        twist: key
          ? -1.15 * Math.min(1, Math.max(0, night.t - 0.12) * 3) * (night.t > 1.32 ? 0.45 : 1)
          : q.turn
            ? this.angle(n) * 0.0065
            : 0,
        near: key || this.busy ? 1 : 0,
      }
    } else sim.reach = null
    // the lights: everything a little, and what your hand is on a lot. While you drive they are only there.
    const base = night.state === 'garage' ? 6 : on ? 5 : 1.4 * Math.max(0.25, sim.lit),
      beat = 1 + 0.12 * Math.sin(sim.hand * 4)
    W.fill(base)
    if (on) W[NAMES.indexOf(this.at) + 1] = (this.at === 'key' || this.at === 'book' ? 10 : 48) * beat
    for (const n of ['lang', 'full', 'sky']) if (this.dead(n)) W[NAMES.indexOf(n) + 1] = 0.5
    W[NAMES.indexOf('book') + 1] = this.at === 'book' && on ? 9 : 0.4
    if (this.at !== 'key' || !on) W[NAMES.indexOf('key') + 1] = 2.5
    // the lamp in the roof goes out by itself, as they do
    sim.dome +=
      ((night.state === 'garage' ? 1 : night.state === 'held' ? 0.45 : 0.7 * (sim.yard.lamp || 0)) - sim.dome) *
      Math.min(1, dt * (on ? 5 : 1.6))
    // who films: while something on the dashboard matters it is always somebody inside, and in a job that is about looking
    const outside = (night.state === 'drive' || night.state === 'wind') && !this.paper && !this.hooks.inside?.(),
      who = outside ? this.set.view : 'inside'
    if (who !== sim.view) {
      sim.film(who, night.state !== 'drive' && night.state !== 'wind')
      sim.jolt = 0.7
      this.D.rec.fresh = true
    }
    // a piece of paper right in front of the lens: everything behind it goes soft
    sim.lens = this.paper ? 0.011 : 0.003
    if (this.paper) {
      sim.gaze = { at: [0.02, 0.99, -0.7], zoom: 66, foc: 0.32 }
      return
    }
    // leaning back far enough to have the night and the dashboard in one picture
    const wide = { at: [0.075, 0.83, -0.55], zoom: 82, lean: [0, 0.03, 0.23] },
      desk = { at: [0.045, 0.72, -0.37], zoom: 60, lean: [0.02, -0.06, 0.06] }
    if (!on) {
      if (sim.gaze && night.state !== 'start') sim.gaze = null
      // while the engine starts the camera still looks at the key, and then up
      if (night.state === 'start' && night.t > 1.2) sim.gaze = null
    } else if (this.look === 'near') {
      const q = THINGS[this.at]
      sim.gaze = {
        at: q.p.map((v, i) => v * 0.72 + desk.at[i] * 0.28),
        zoom: q.zoom * 1.28,
        lean: q.lean,
      }
    } else sim.gaze = this.look === 'desk' ? desk : wide
    if ((this.tick = (this.tick || 0) + 1) % 20 === 0) this.print()
  }

  // what the deck writes about it: the name of the thing, and where it stands
  words() {
    const s = this.set,
      n = this.at,
      touch = this.hooks.hands() === 'touch',
      num = (v) => new Intl.NumberFormat(lang).format(v),
      two = (v) => (dir === 'rtl' ? '▶ ' + v + ' ◀' : '◀ ' + v + ' ▶')
    if (n === 'key')
      return [{ text: this.D.night.state === 'garage' ? t(touch ? 'key.start.touch' : 'key.start') : t(touch ? 'key.go.touch' : 'key.go') }]
    const value = {
      cam: () => t('set.cam.' + s.cam),
      sound: () => (s.sound ? num(s.sound) : t('set.off')),
      music: () => (s.music ? num(s.music) : t('set.off')),
      shake: () => t('set.shake.' + SHAKE[s.shake]),
      lang: () => nameOf(lang),
      help: () => t(this.helped ? 'set.on' : 'set.off'),
      buzz: () => t(s.buzz ? 'set.on' : 'set.off'),
      view: () => t('set.view.' + s.view),
      full: () => t(this.hooks.isFull() ? 'set.on' : 'set.off'),
      gears: () => t('set.gears.' + (this.D.sim.drive.auto ? 'auto' : 'hand')),
      sky: () => t('set.sky.' + s.sky),
      wipe: () => (s.wipe === 'off' ? t('set.off') : t('set.wipe.' + s.wipe)),
    }[n]
    return value ? [{ text: t('set.' + n) }, { text: two(value()) }] : [{ text: t('set.' + n) }]
  }
}
