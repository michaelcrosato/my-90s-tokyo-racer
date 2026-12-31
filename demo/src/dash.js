import { THINGS, NAMES } from './panel.js'
import { t, lang, dir, languages, free, speak, nameOf, button } from './lang.js'
import { SKIES, SPEEDS } from './weather.js'
import { SIGNS, tell } from './tape.js'
import { blocky } from './osd.js'
import { START as FIRST, DAY } from './sky.js'
import { EARLY } from './night.js'
import { Order } from './order.js'
import { find, SLOTS } from './parts.js'
import { STAMPS } from './book.js'

// The dashboard is the menu. What the lamp points at is what your hand is on, and it does what it says: a dial turns, a switch
// rocks, the key drives off. It can be reached with a stick, with keys, with a mouse or with a finger, in the garage and whenever
// the tape is held. What is chosen here is kept for the next night.
//
// The map and the book are things like the others, but once taken they are held open (papers.js), and until they are put back your
// hand is on them: on the map the finger goes from place to place, and in the book the pages turn. The tape is the third of that kind.
// Taken out of its slot it is in the driver's hand, and next to it is its card. There is one way through all of them: the earlier tapes
// lie before tonight's, side by side of their cards, and after it comes a new one. The button that puts it in puts in what is in the hand.
//
// And in town somebody hands a sheet in through the window (city.js). It is held up as soon as it is there, and handed back when it is filled in.
//
// The name it is kept under is none of those that 52in1 takes along to other devices (saves.js): how loud it is and through which camera one looks
// belongs to the device. Two things on it don't, the weather and the hour a night begins at. They stand in the car's booklet as well (book.js), and
// what stands there counts.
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
    clock: -1, // what o'clock it is when a night begins, in seconds since midnight; less than nothing: when the tape's first one began
    steer: 2,
  },
  CAMS = ['tape', 'film', 'none'],
  SHAKE = ['none', 'little', 'some', 'lots'],
  CALM = [0.06, 0.45, 1, 1.7],
  STEER = ['calm', 'easy', 'normal', 'quick', 'sharp'],
  QUICK = [0.6, 0.8, 1, 1.25, 1.6],
  // One turn of the clock is an hour. When the sun comes up or goes down much happens in one, so there it is less.
  TIMES = [
    0, 1, 2, 3, 4, 5, 5.25, 5.5, 5.75, 6, 6.5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 16.5, 16.75, 17, 17.25, 17.5, 18, 19, 20, 21, 22, 23,
  ].map((h) => h * 3600)
// where the things lie, seen from above, for whoever goes from one to the next by stick or key
const PLACE = Object.fromEntries(
  NAMES.map((n) => {
    const q = THINGS[n]
    return [n, { key: [0.19, 0.075], gears: [0, 0.35], book: [-0.3, 0.09], map: [-0.18, 0.09] }[n] || [q.u, q.v]]
  }),
)
// the last two pages of the book, for whoever has them read out
const kept = (b) => [
    t('car.km', { km: Math.round(b.km) }) + '.',
    ...SLOTS.map((s) => `${t('part.' + s)}: ${b.fitted[s].endsWith('.old') ? t('part.original') : find(b.fitted[s]).name}.`),
  ],
  seen = (b) => STAMPS.filter((n) => b.stamps[n] !== undefined).map((n) => t('stamp.' + n) + '.')
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  // where the hand goes while somebody reads, or it would hide half of it
  LAP = { rest: true } // on the driver's leg (arms.js)

export class Dash {
  // hooks: what somebody else has to do, or knows: { tapes, renew, full, start, words, shiver, travel, manual, isFull, noFull, shared,
  // hands, button, inside, book, fit, lost }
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
    Object.assign(this.set, hooks.book?.night)
    this.dry()
    this.at = 'key'
    this.look = 'wide' // wide: over the dashboard into the night; desk: all of the panel; near: one thing on it
    this.sheet = null // map, book or card: what is held open
    this.place = null // where on the map the finger is
    this.leaf = 0 // which page of the book is open, or which side of the card
    this.tapes = [] // the earlier ones, tonight's, and a new one: { no, card }
    this.reel = this.tonight = 0 // which of them is in the hand, and which is tonight's
    this.wait = null // the tape is on its way in, and what it is put in for comes after that: { t, then }
    this.asks = null // the deck has asked something, and this is what happens if the answer is yes
    D.papers.still = this.still

    this.apply()
  }
  // Slow and fast are for tonight. Whoever left the wipers running finds them on automatic when the next night begins, where they rest until it rains on
  // the glass, or they would sweep a dry one in the garage before anybody has turned the key. (Off stays off.) Says whether they had been.
  dry() {
    const left = this.set.wipe !== 'off' && this.set.wipe !== 'auto'
    if (left) this.set.wipe = 'auto'
    return left
  }
  // the hand goes back to the key: whatever else you do, that is the way out
  wake() {
    this.at = 'key'
    this.moved = false
    this.look = 'wide'
    this.soon = 0
    this.wait = this.asks = null
    this.stow(false)
    // (the picture stands still only if the world does: somebody with a sheet in front of them just has their hands full)
    this.D.rec.still = this.D.night.state === 'held' && !this.D.night.live && !this.D.night.easy ? 1 : 0
    // a car that has been parked begins with the gearbox it is set to, and with its wipers at rest
    if (this.D.night.state === 'garage') {
      this.D.sim.drive.auto = this.set.gears === 'auto'
      if (this.dry()) this.apply()
    }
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
    if (this.asks || this.stow() || this.hurry()) return // first whatever one has in one's hands, or has been asked
    if (night.state === 'garage') this.hooks.start()
    else night.hold()
  }
  // Something was kept that can't be read here, and what is about to begin would take its place. So the deck asks. Turning the key (once more) is
  // yes, and with anything else it stays as it is.
  ask(then) {
    this.stow(false)
    this.at = 'key'
    this.look = 'wide'
    this.soon = 0
    this.asks = then
    this.D.sim.events.push('tick')
    this.print()
  }
  // a tap that is on none of the things: a look at the panel, or up into the night
  beside(low) {
    this.asks = null
    this.look = low ? 'desk' : 'wide'
  }
  // Off we go, to wherever the finger has pointed: the hand goes back to the key, and a moment later it turns.
  off() {
    this.stow(false)
    this.at = 'key'
    this.look = 'wide'
    this.soon = this.still ? 0.02 : 0.75
  }
  // when a night begins that nobody has begun yet, in seconds after the tape's first minute
  get begins() {
    return this.set.clock < 0 ? 0 : this.set.clock - FIRST - EARLY
  }
  // may somebody's hand be on it?
  get open() {
    const s = this.D.night.state
    return s === 'garage' || s === 'held'
  }
  keep(what) {
    if (this.guest) return // that was only the tape playing by itself
    const { sky, clock } = this.set
    if (what === 'sky' || what === 'clock') this.hooks.book?.likes({ sky, clock })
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
    s.steer = clamp(s.steer | 0, 0, 4)
    s.clock = Number.isFinite(s.clock) && s.clock < DAY ? s.clock : -1
    if (!CAMS.includes(s.cam)) s.cam = 'tape'
    if (!SKIES.includes(s.sky)) s.sky = 'change'
    if (!SPEEDS.includes(s.wipe)) s.wipe = 'auto'
    P.dial('cam', CAMS.indexOf(s.cam) / 2)
    P.dial('sound', s.sound / 10)
    P.dial('music', s.music / 10)
    P.dial('shake', s.shake / 3)
    P.dial('sky', SKIES.indexOf(s.sky) / 2)
    P.dial('wipe', SPEEDS.indexOf(s.wipe) / 3)
    P.dial('steer', s.steer / 4)
    D.sim.drive.quick = QUICK[s.steer]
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
        steer: s.steer / 4,
      }[n]
    return share === undefined ? 0 : THINGS[n].turn * (2 * share - 1)
  }

  // ---------------------------------------------------------------- the hand on it
  focus(name, near = true) {
    if (this.wait) return
    if (this.sheet === 'order') {
      // (a pointer over one of its lines)
      const row = name === 'hand' ? this.order.last : +/^row(\d+)/.exec(name)?.[1]
      if (!(row >= 0) || row === this.order.row) return
      this.order.row = row
      this.D.sim.events.push('slide')
      return this.read()
    }
    if (this.sheet) {
      if (this.sheet !== 'map' || this.going || name === this.place || !this.places[name]) return
      this.place = name
      this.D.sim.events.push('slide')
      return
    }
    if (!THINGS[name] || this.dead(name)) return
    this.soon = 0
    if (this.at !== name) this.D.sim.events.push('tick')
    this.at = name
    if (name !== 'key') {
      this.moved = true
      this.asks = null
    }
    this.look = near ? (name === 'key' ? 'wide' : 'near') : this.look
    this.print()
  }
  // What does nothing here stays dark: the language, if whoever opened the page has chosen it, the full screen, where there is none,
  // and the weather and the clock on a night with others, because they are the same for everybody.
  dead(name) {
    if (name === 'lang') return !free
    if (name === 'full') return !!this.hooks.noFull?.()
    // a night with others goes where it goes, and its tape belongs to everybody
    return ['sky', 'clock', 'map', 'eject', 'card'].includes(name) && !!this.hooks.shared?.()
  }
  // to whatever lies next in that direction
  move(x, y) {
    if (this.sheet === 'order') {
      if (x) return this.turn(x)
      if (!this.order.move(y)) return
      this.D.sim.events.push('slide')
      return this.read()
    }
    if (this.sheet === 'book') return void (x && this.turn(x))
    if (this.sheet === 'card') return void (x ? this.turn(x) : this.other(this.reel + y))
    const all = this.sheet ? this.places : Object.fromEntries(NAMES.filter((n) => !this.dead(n)).map((n) => [n, PLACE[n]])),
      now = this.sheet ? this.place : this.at,
      [u, v] = all[now] || PLACE[now]
    let best = null
    for (const n in all) {
      if (n === now) continue
      const du = all[n][0] - u,
        dv = all[n][1] - v,
        along = du * x + dv * y,
        across = Math.abs(du * y) + Math.abs(dv * x)
      if (along < 0.012 || across > along * 2.4) continue
      const far = along + across * 1.7
      if (!best || far < best.far) best = { n, far }
    }
    if (best) this.focus(best.n)
  }

  // ---------------------------------------------------------------- the papers
  // where the signs on the open map are, in metres, seen from above like the things on the dashboard
  get places() {
    const { spots, form } = this.D.papers
    return Object.fromEntries(spots.map((s) => [s.name, [s.u * form.size[0], s.v * form.size[1]]]))
  }
  take(what) {
    const { night, sim, papers } = this.D,
      drove = night.state === 'drive'
    if (this.dead(what)) return
    this.soon = 0
    this.wait = this.asks = null
    if (what === 'order' && !sim.sheet) return
    if (drove) night.hold(true, what === 'order')
    if (!this.open) return
    if (what === 'order') this.order = new Order(sim.sheet, this.hooks.book)
    if (what === 'card') {
      const { list, now } = this.hooks.tapes()
      Object.assign(this, { tapes: list, reel: now, tonight: now })
    }
    this.at = what === 'card' ? 'eject' : what === 'order' ? 'key' : what
    this.moved = what !== 'order'
    this.look = 'near'
    this.sheet = what
    this.drove = drove
    this.leaf = 0
    this.read()
    // the finger begins where you are
    this.place = sim.net.road(this.here).name
    if (!papers.spots.some((s) => s.name === this.place)) this.place = papers.spots[0]?.name
    papers.show()
    sim.events.push(what === 'card' || what === 'order' ? 'page' : 'unfold')
  }
  // Puts it back where it was. Says whether there was anything to put back.
  stow(on = this.drove) {
    if (!this.sheet) return false
    const card = this.sheet === 'card'
    this.D.sim.events.push(card || this.sheet === 'order' ? 'page' : 'fold')
    // (handed back as it was)
    if (this.sheet === 'order' && this.order) this.D.sim.city.order(null)
    this.order = null
    this.sheet = null
    this.going = 0
    this.D.papers.hide()
    this.drove = false
    if (on) {
      if (card) this.shut(() => this.D.night.hold(false))
      else this.D.night.hold(false)
    }
    return true
  }
  // The order sheet goes back to whoever stands at the window, and they begin. If something on it can't be had, it stays where it is.
  hand_over() {
    const q = this.order,
      { sim } = this.D
    if (q.empty) return this.stow()
    if (q.missing.length) return sim.events.push('tick')
    const { changes, shop } = q,
      { mins, n, sounds } = q.work
    this.order = null
    sim.city.order({ mins, n, sounds, then: () => this.hooks.fit(changes, shop) })
    this.stow()
  }
  // The hand pushes the tape into its slot. What it is put in for happens when it is in: the night goes on, or a new one begins.
  shut(then) {
    this.stow(false)
    this.wait = { t: this.still ? 0.02 : 0.47, then }
  }
  // whoever can't wait for that doesn't have to
  hurry() {
    if (this.wait) this.wait.t = 0
    return !!this.wait
  }
  // whatever is open is gone: there is another scene on the tape
  clear() {
    this.stow(false)
    this.wait = this.asks = null
    this.D.papers.drop()
  }
  // the finger taps on the place it is at
  tap() {
    this.busy = 0.3
    this.D.sim.events.push('tap')
  }
  // the same button takes it and puts it back
  swap(what) {
    if (this.sheet === what) return this.stow()
    const drove = this.drove
    this.stow(false)
    this.take(what)
    this.drove ||= drove
  }
  // Another tape: the hand goes down with this one and comes up with that one.
  other(to, leaf = 0) {
    if (this.going || !this.tapes[to] || to === this.reel) return
    Object.assign(this, { reel: to, leaf })
    this.look_up()
    this.D.papers.flip(1, () => this.read(), true)
    this.D.sim.events.push('swap')
  }
  // what stands on the card of the tape in the hand, and how many sides that takes
  look_up() {
    const { papers, rec } = this.D,
      { no, card } = this.tapes[this.reel]
    this.said = card ? tell(card, no) : null
    this.plan = papers.plan(this.said, rec.aspect < 1, { lang, dir })
    this.pages = this.plan.sides.length
    this.leaf = clamp(this.leaf, 0, this.pages - 1)
  }
  // a new tape, whichever is in the hand: out with the old one, in with that
  fresh() {
    if (this.sheet !== 'card' || this.going) return
    const last = this.tapes.length - 1,
      far = this.reel !== last
    this.other(last)
    this.going = this.still ? 0.02 : far ? 0.75 : 0.02 // (long enough to see that it is a new one)
  }
  // somebody has taken up something else to play with, and the book is about what they have in their hands
  changed() {
    this.apply()
    if (this.sheet === 'book') this.read()
  }
  // away from whatever it is: out of the map, out of the book, back on to the road
  back() {
    if (this.asks) return void (this.asks = null)
    if (this.stow() || this.hurry()) return
    if (this.D.night.state === 'held') this.D.night.hold(false)
    else this.focus('key')
  }
  // how much of the picture's width there is for words: beside an open paper not all of it
  get free() {
    return this.sheet ? this.D.papers.seen.free : 1
  }
  get here() {
    const { night, sim } = this.D
    return night.state === 'garage' ? night.from.S : sim.me.s
  }
  // has it printed, the way the window and whoever reads it need it
  read() {
    const { papers, rec, sim } = this.D,
      tall = rec.aspect < 1
    papers.side = dir === 'rtl' ? -1 : 1
    if (this.sheet === 'card') {
      this.look_up()
      const { no, card } = this.tapes[this.reel],
        words = this.said
      papers.print('card', tall, rec, {
        words,
        plan: this.plan,
        at: this.leaf,
        less: this.leaf > 0 || this.reel > 0,
        more: this.leaf + 1 < this.pages || this.reel + 1 < this.tapes.length,
        label: { no: card && no, name: words?.roads.at(-1)?.own },
        lang,
        dir,
      })
    } else if (this.sheet === 'order') {
      const time = new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit' })
      papers.print('order', tall, rec, {
        order: this.order,
        t,
        lang,
        dir,
        when: (mins) => time.format(new Date(this.D.clock().getTime() + mins * 60000)),
      })
    } else if (this.sheet === 'map')
      papers.print('map', tall, rec, { here: this.here, name: (n) => t('road.' + n), signs: SIGNS, been: [...new Set(sim.tape.roads)] })
    else {
      const sheets = (this.sheets = this.hooks.manual(tall))
      this.pages = Math.ceil(sheets.length / (tall ? 1 : 2))
      this.leaf = clamp(this.leaf, 0, this.pages - 1)
      papers.print('book', tall, rec, { sheets, at: this.leaf, t, lang, dir })
    }
  }
  // on to the next page, or back to the one before, whichever way one reads
  page(by) {
    this.turn(dir === 'rtl' ? -by : by)
  }
  // One notch on, or back. Pressed instead of turned, a dial begins again after its last mark.
  turn(by, round = false, name = this.at) {
    if (this.wait || (this.asks && name === 'key')) return
    const own = name === this.at // and not a switch somewhere else that has a button of its own
    if (this.sheet === 'order' && own) {
      if (!this.order.turn(dir === 'rtl' ? -by : by)) return
      this.D.sim.events.push('tap')
      return this.read()
    }
    if (this.sheet === 'map' && own) {
      const all = this.D.papers.spots.map((s) => s.name)
      return this.focus(all[(all.indexOf(this.place) + by + all.length) % all.length])
    }
    if (this.sheet === 'card' && own) {
      // the other side of the card, or the tape after this one; back again first to the front of this one, and then to the one before
      const on = (dir === 'rtl' ? -by : by) > 0
      if (this.going) return
      if (on ? this.leaf + 1 >= this.pages : !this.leaf) return this.other(this.reel + (on ? 1 : -1))
      this.leaf += on ? 1 : -1
      this.D.papers.flip(by, () => this.read())
      return this.D.sim.events.push('page')
    }
    if (this.sheet && own) {
      // a page on, or back. The first and the last one have nothing on their other side.
      const to = this.leaf + (dir === 'rtl' ? -by : by)
      if (to < 0 || to >= this.pages) return
      this.leaf = to
      this.D.papers.turn(by)
      this.D.sim.events.push('page')
      return this.read()
    }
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
    else if (name === 'steer') s.steer = step(s.steer, 5)
    else if (name === 'clock') {
      // round and round, as clocks go
      const { night, panel } = this.D,
        now = night.late
      s.clock = by > 0 ? (TIMES.find((q) => q > now + 60) ?? TIMES[0]) : (TIMES.findLast((q) => q < now - 60) ?? TIMES.at(-1))
      night.clock_to(s.clock)
      panel.press('clock')
      panel.put('clock', [0, 0, 0])
    } else if (name === 'lang') {
      const L = languages
      speak(L[(L.indexOf(lang) + by + L.length) % L.length])
      this.hooks.words()
    } else return this.press(name)
    say('notch')
    if (s.music) s.last = s.music
    this.apply()
    this.keep(name)
  }
  press(name) {
    const s = this.set,
      { night, sim } = this.D
    if (!name && this.hurry()) return
    if (this.asks) {
      const yes = this.asks
      this.asks = null
      if (!name || name === 'key') return yes()
    }
    if (this.sheet === 'order' && (!name || /^(hand|row)/.test(name))) {
      if (name) this.focus(name)
      if (this.order.spot === 'hand') return this.hand_over()
      // (a tick is a tick, wherever one taps on it; a choice has a side to it)
      return this.turn(name?.endsWith('less') !== (dir === 'rtl' && /less|more/.test(name || '')) ? -1 : 1)
    }
    if (this.sheet === 'map' && (!name || this.places[name])) {
      // the finger taps on it, and that is where the tape is wound on to
      if (this.going) return
      if (name) this.focus(name)
      this.going = this.still || this.hooks.hands() === 'touch' ? 0.02 : 0.24
      return this.tap()
    }
    if (this.sheet === 'book' && (!name || name === 'less' || name === 'more')) {
      if (name) return this.turn(name === 'more' ? 1 : -1)
      return this.leaf + 1 < this.pages ? this.page(1) : this.stow()
    }
    if (this.sheet === 'card' && (!name || /^(tape|less|more)$/.test(name))) {
      if (this.going) return
      if (name === 'less' || name === 'more') return this.turn(name === 'more' ? 1 : -1)
      // what is in the hand goes in: tonight's tape goes on, and a new one is another night. An earlier one is full.
      if (this.reel === this.tonight) return this.stow()
      return this.tapes[this.reel].card ? this.other(this.tonight) : this.fresh()
    }
    name ||= this.at
    if (this.dead(name)) return
    this.busy = 0.22
    if (name === 'key') return night.state === 'garage' ? this.hooks.start() : night.hold(false)
    if (name === 'music') s.music = s.music ? 0 : s.last || 6
    else if (['cam', 'sound', 'shake', 'lang', 'sky', 'wipe', 'clock', 'steer'].includes(name)) return this.turn(1, true, name)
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
      return this.swap('card')
    } else if (name === 'book' || name === 'map') return this.swap(name)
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
    if (this.sheet) {
      // a sign on the map, or the half of the book with that page: and is it on the paper at all?
      const q = this.D.papers.meets([o.x, o.y, o.z], d),
        beside = !q || Math.abs(q[0] - 0.5) > 0.54 || Math.abs(q[1] - 0.5) > 0.54,
        [w, h] = this.D.papers.form.size
      let hit = null
      if (!beside)
        for (const s of this.D.papers.spots) {
          const miss = Math.hypot(Math.max(0, Math.abs(q[0] - s.u) - s.w / 2) * w, Math.max(0, Math.abs(q[1] - s.v) - s.h / 2) * h)
          if (miss < 0.022 && (!hit || miss < hit.miss)) hit = { n: s.name, miss }
        }
      if (beside && this.sheet === 'card' && this.D.papers.tape.meets([o.x, o.y, o.z], d))
        return { thing: 'tape', low: true, beside: false }
      return { thing: hit?.n ?? null, low: true, beside }
    }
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
    const out = this.moved && on,
      key = night.state === 'start' && night.t < 1.75,
      { papers, rec } = this.D
    // a paper is only open while somebody may use the dashboard, and it is printed again if the window has another shape
    if (this.sheet && !on) this.stow(false)
    if (this.going && (this.going -= dt) <= 0) {
      this.going = 0
      if (this.sheet === 'map') this.hooks.travel(this.place)
      else if (this.sheet === 'card') this.shut(() => this.hooks.renew())
    }
    if (this.wait && (this.wait.t -= dt) <= 0) {
      const { then } = this.wait
      this.wait = null
      then()
    }
    if (this.soon && (this.soon -= dt) <= 0) {
      this.soon = 0
      if (night.state === 'garage') this.hooks.start()
    }
    if (this.sheet && papers.tall !== rec.aspect < 1) this.read()
    // somebody holds a sheet out to you
    if (!sim.sheet) this.offered = null
    else if (this.offered !== sim.sheet && night.state === 'drive' && !this.sheet && !sim.auto) {
      this.offered = sim.sheet
      this.take('order')
    }
    sim.page += ((this.sheet ? 1 : 0) - sim.page) * Math.min(1, dt * 6)
    const to = this.sheet === 'map' && papers.spots.find((s) => s.name === this.place)
    if (to) {
      const F = papers.frame,
        right = clamp((to.u - 0.66) / 0.18, 0, 1), // at the right edge it comes from below, or nobody would see it
        low = clamp((to.v + to.h * 0.5 - 0.88) / 0.05, 0, 1) * (1 - right), // and at the lower one from the right
        tip = papers.spot(to.u + to.w * (0.26 - 0.4 * right + 0.27 * low), to.v + to.h * (0.52 - 0.42 * low), 0.007),
        mid = papers.spot(to.u, to.v),
        k = Math.min(1, dt * 9)
      this.lit = this.lit ? this.lit.map((v, i) => v + (mid[i] - v) * k) : mid
      // a small lamp on it, held by whoever holds the camera, and no steadier
      const w = sim.hand,
        sway = [Math.sin(w * 1.9) + 0.6 * Math.sin(w * 4.7), Math.sin(w * 1.3 + 2) + 0.6 * Math.sin(w * 5.3), 0]
      const p = [-0.2, 1.12, 0.06],
        far = Math.hypot(...p.map((v, i) => v - this.lit[i]))
      sim.torch = { p, to: this.lit.map((v, i) => v + 0.0035 * sway[i]), much: 132 * far * far * papers.p ** 3 }
      // the finger comes from below and from the driver's side, so that it hides as little as possible. Whoever has a finger of their
      // own on the screen doesn't need it.
      sim.reach =
        papers.p > 0.35 && this.hooks.hands() !== 'touch'
          ? {
              at: tip,
              from: [0, 1, 2].map(
                (i) => F.x[i] * (0.55 - 0.42 * right + 0.33 * low) - F.y[i] * (0.72 + 0.14 * right - 0.48 * low) + F.z[i] * 0.44,
              ),
              twist: 0,
              near: this.busy ? 1 : 0.5,
              point: 1,
            }
          : LAP
    } else if (this.sheet) sim.reach = LAP
    else if (out || key) {
      const n = key ? 'key' : this.at,
        q = THINGS[n]
      sim.reach = {
        at: q.hold,
        from: q.from,
        twist: key ? 1.2 * Math.min(1, Math.max(0, night.t - 0.12) * 3) * (night.t > 1.32 ? 0.45 : 1) : q.turn ? this.angle(n) * 0.0065 : 0,
        near: key || this.busy ? 1 : 0,
        // a dial is taken between finger and thumb, a switch is pressed
        point: q.turn === undefined && !q.from ? 1 : 0,
        wide: q.wide,
      }
    } else sim.reach = null

    if (!to) {
      sim.torch = null
      this.lit = null
      const held = this.sheet === 'card' && papers.seen.held
      if (held) {
        // the same small lamp, on the tape in the driver's hand
        const w = sim.hand,
          far = Math.hypot(...held.c.map((v, i) => v - held.eye[i]))
        sim.torch = {
          p: held.eye.map((v, i) => v + [-0.09, 0.03, 0.02][i]),
          to: held.c.map((v, i) => v + 0.004 * [Math.sin(w * 1.9), Math.sin(w * 1.3 + 2), 0][i]),
          much: 74 * far * far * papers.tape.q ** 3,
        }
      }
    }
    // the lights: everything a little, and what your hand is on a lot. While you drive they are only there.
    const base = night.state === 'garage' ? 6 : on ? 5 : 1.4 * Math.max(0.25, sim.lit),
      beat = 1 + 0.12 * Math.sin(sim.hand * 4)
    W.fill(base)
    if (on) W[NAMES.indexOf(this.at) + 1] = (this.at === 'key' ? 10 : 48) * beat
    for (const n of ['lang', 'full', 'sky', 'clock']) if (this.dead(n)) W[NAMES.indexOf(n) + 1] = 0.5
    // (the papers have no lamp behind them)
    for (const n of ['book', 'map']) W[NAMES.indexOf(n) + 1] = this.at === n && on && !this.sheet ? 5 * beat : 0
    if (this.at !== 'key' || !on) W[NAMES.indexOf('key') + 1] = 2.5
    // the lamp in the roof goes out by itself, as they do
    sim.dome +=
      ((this.sheet
        ? to && this.hooks.hands() !== 'touch'
          ? 0.5
          : this.sheet === 'card'
            ? 0.6
            : 1.15
        : night.state === 'garage'
          ? 1
          : night.state === 'held'
            ? 0.45
            : 0.7 * (sim.yard.lamp || 0)) -
        sim.dome) *
      Math.min(1, dt * (on ? 5 : 1.6))
    // who films: while something on the dashboard matters it is always somebody inside, and in a job that is about looking
    const outside = (night.state === 'drive' || night.state === 'wind') && !this.hooks.inside?.(),
      who = outside ? this.set.view : 'inside'
    if (who !== sim.view) {
      sim.film(who, night.state !== 'drive' && night.state !== 'wind')
      sim.jolt = 0.7
      this.D.rec.fresh = true
    }
    // a white card right in front of the lens closes it, and then the hand behind it is sharp as well
    sim.lens = this.sheet === 'card' ? 0.0011 * (papers.seen.foc / 0.236) ** 1.5 : 0.003
    // the bar of a tape that is held still would lie across the last line of whatever one reads
    if (night.state === 'held' && !night.live && !night.easy && !night.goal)
      rec.still += ((this.sheet || this.wait ? 0 : 1) - rec.still) * Math.min(1, dt * 9)
    // Leaning back far enough to have the night and the dashboard in one picture. One that stands upright is narrow: there it has to
    // be from the car's papers to the key, and less of the wheel.
    const thin = clamp((1.05 - rec.aspect) / 0.5, 0, 1),
      wide = { at: [0.075 - 0.13 * thin, 0.83 - 0.02 * thin, -0.55], zoom: 82 + 4 * thin, lean: [-0.05 * thin, 0.03, 0.23] },
      desk = { at: [0.045, 0.72, -0.37], zoom: 60, lean: [0.02, -0.06, 0.06] }
    if (!on) {
      if (sim.gaze && night.state !== 'start') sim.gaze = null
      // while the engine starts the camera still looks at the key, and then up
      if (night.state === 'start' && night.t > 1.2) sim.gaze = null
    } else if (this.sheet) sim.gaze = papers.gaze(rec)
    else if (this.look === 'near') {
      const q = THINGS[this.at]
      sim.gaze = {
        at: q.p.map((v, i) => v * 0.72 + desk.at[i] * 0.28),
        zoom: q.zoom * 1.28,
        lean: q.lean,
      }
    } else sim.gaze = this.look === 'desk' ? desk : wide
    if ((this.tick = (this.tick || 0) + 1) % 20 === 0) this.print()
  }

  // what is printed on the open pages, for whoever has a screen read to them
  get printed() {
    if (this.sheet === 'card' && this.said) {
      const s = this.said,
        list = this.plan.sides[this.leaf].filter(Array.isArray).flat()
      return [
        ...(this.leaf ? [] : [s.date, ...s.roads.map((r) => r.own), s.none, s.far, ...s.tally.map(([name, n]) => `${name}: ${n}`), s.word]),
        ...list.map((m) => [m.no, m.time, m.at, m.text].filter(Boolean).join(', ')),
      ]
        .filter(Boolean)
        .map((q) => (/[.!?。।]$/.test(q) ? q : q + '.'))
        .join(' ')
    }
    if (this.sheet === 'order' && this.order) {
      const q = this.order,
        r = q.rows[q.row],
        id = r?.list[r.at]
      if (!r) return t(q.empty ? 'order.none' : 'order.hand') + '.'
      if (r.job) return `${t('job.' + r.job)}: ${t(r.at ? 'set.on' : 'set.off')}.`
      return `${t('part.' + r.slot)}: ${id.endsWith('.old') ? t('part.original') : find(id).name}. ${r.slot === 'paint' ? '' : t('say.' + id)}`
    }
    if (this.sheet !== 'book') return ''
    const n = Math.ceil(this.sheets.length / this.pages)
    return this.sheets
      .slice(this.leaf * n, (this.leaf + 1) * n)
      .flatMap((p) => [
        p.title + '.',
        ...(p.car ? kept(p.car) : p.stamps ? seen(p.stamps) : []),
        ...(p.rows || []).map(([keys, does]) => `${keys.join(' ')}: ${does}.`),
        ...(p.notes || []),
      ])
      .join(' ')
  }
  // what the deck writes about it: the name of the thing, where it stands, and which button does it
  words() {
    const s = this.set,
      n = this.at,
      touch = this.hooks.hands() === 'touch',
      num = (v) => new Intl.NumberFormat(lang).format(v),
      // (the left one stays on the left, whichever way one reads)
      two = (v) => {
        const [a, b] = touch ? ['◀', '▶'] : [button('less'), button('more')]
        // (what the deck writes in its own letters goes from left to right everywhere)
        return dir === 'rtl' && !blocky(v.toLocaleUpperCase(lang)) ? `${b} ${v} ${a}` : `${a} ${v} ${b}`
      },
      does = (line) => ({ text: touch ? line : button('ok') + ' ' + line })
    if (this.asks) {
      const lost = this.hooks.lost(),
        what = Object.keys(lost).map((name) => t('kept.' + name)),
        why = Object.values(lost).includes('newer') ? 'newer' : 'broken'
      return [
        { text: t('kept.' + why, { what: new Intl.ListFormat(lang).format(what) }) },
        ...['kept.anew', 'kept.leave'].map((id) => ({ text: t(touch ? id + '.touch' : id) })),
      ]
    }
    if (this.sheet === 'map')
      return touch
        ? ['map.touch', 'map.touch.back'].map((id) => ({ text: t(id) }))
        : [{ text: t('road.' + this.place) }, ...['map.go', 'map.pick', 'map.back'].map((id) => ({ text: t(id) }))]
    if (this.sheet === 'order')
      return (
        touch
          ? ['order.touch', 'order.touch.back']
          : ['order.pick', this.order?.spot === 'hand' && !this.order.empty ? 'order.go' : null, 'order.back']
      )
        .filter(Boolean)
        .map((id) => ({ text: t(id) }))
    if (this.sheet === 'card') {
      const { no, card } = this.tapes[this.reel],
        what = this.reel === this.tonight ? 'in' : card ? 'on' : 'new',
        o = { no: String(this.tapes[this.tonight].no) },
        tied = (s) => s.replace(/ (?=\S*\d\S*$)/, '\u00a0') // (a number stays with the word before it)
      return [
        { text: two(t('card.no', { no: String(no) })) },
        touch ? { text: tied(t('card.touch.' + what, o)) } : does(tied(t('card.' + what, o))),
        ...(what === 'in' && !touch ? [{ text: button('fresh') + ' ' + t('card.new') }] : []),
      ]
    }
    if (this.sheet) return [{ text: two(`${num(this.leaf + 1)}/${num(this.pages)}`) }, { text: t(touch ? 'book.touch.back' : 'book.back') }]
    if (n === 'key') {
      const { state, t: since } = this.D.night,
        garage = state === 'garage'
      return [
        { text: garage ? t(touch ? 'key.start.touch' : 'key.start') : t(touch ? 'key.go.touch' : 'key.go') },
        // and the other thing one may want here. In the garage it takes the place of PLAY, once that has gone.
        ...(touch || this.dead('map') || (garage && since < 4) ? [] : [{ text: button('map') + ' ' + t('set.map') }]),
      ]
    }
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
      steer: () => t('set.steer.' + STEER[s.steer]),
      clock: () => new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit' }).format(this.D.clock()),
    }[n]
    return value ? [{ text: t('set.' + n) }, { text: two(value()) }] : [does(t('set.' + n))]
  }
}
