import { t, labels } from './lang.js'
import { BOX } from './osd.js'

// Whatever you have in your hands: a controller, a keyboard with a mouse, or a phone. They all do the same things, and the prompts
// follow the one you used last. What they do depends on where you are: `drive`, `dash` (the garage, or the tape held) and `watch` (the car
// is on its way out by itself). The map, the book and the tape belong to the dashboard, whether one has them in one's hands or not.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

// what is printed on the buttons
const PS = {
    ok: '✕',
    back: '○',
    steer: 'L',
    gas: 'R2',
    brake: 'L2',
    look: 'R',
    less: 'L1',
    more: 'R1',
    pick: 'L',
    map: 'L2',
    down: 'L1',
    up: 'R1',
    auto: '▼',
    radio: '▲',
    speed: 'L3',
    cam: '□',
    view: '△',
    hold: 'OPTIONS',
    tape: 'CREATE',
    wipe: 'R3',
    fresh: '△',
    right: 'L ▶',
  },
  XB = {
    ok: 'A',
    back: 'B',
    steer: 'LS',
    gas: 'RT',
    brake: 'LT',
    look: 'RS',
    less: 'LB',
    more: 'RB',
    pick: 'LS',
    map: 'LT',
    down: 'LB',
    up: 'RB',
    auto: '▼',
    radio: '▲',
    speed: 'LS',
    cam: 'X',
    view: 'Y',
    hold: 'MENU',
    tape: 'VIEW',
    wipe: 'RS',
    fresh: 'Y',
    right: 'LS ▶',
  },
  KEYS = {
    ok: 'Enter',
    back: 'Esc',
    steer: ['KeyA', 'KeyD'],
    gas: ['KeyW'],
    brake: ['KeyS'],
    less: ['KeyQ'],
    more: ['KeyE'],
    pick: '◀▲▼▶',
    map: ['KeyN'],
    down: ['KeyQ'],
    up: ['KeyE'],
    auto: ['KeyG'],
    radio: ['KeyR'],
    speed: ['KeyC'],
    cam: '1 2 3',
    view: ['KeyV'],
    hold: 'Esc',
    tape: ['KeyT'],
    full: ['KeyF'],
    wipe: ['KeyX'],
    fresh: ['KeyN'],
    right: ['KeyD'],
  }

export class Hands {
  // on: what the app does with it: { mode, dash, night, sim, tape, skip, full, info, mute, awake, zoom }
  constructor(D, stage, on) {
    Object.assign(this, { D, stage, on })
    this.last = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'
    this.brand = PS
    this.key = {}
    this.was = {} // the buttons that were down a moment ago, for every pad
    this.dead = new Set() // held since before the scene changed: they count again once they have been let go
    this.touch = new Map()
    this.wait = 0
    this.head = [0, 0]
    this.cruise = 0
    this.lifted = -1e9
    this.gone = false
    this.layout = null
    globalThis.navigator?.keyboard
      ?.getLayoutMap?.()
      .then((m) => (this.layout = m))
      .catch(() => {})
    labels((a) => BOX[0] + this.label(a).replace(/ /g, '\u00a0') + BOX[1])
    this.listen()
  }
  use(what) {
    if (this.last === what) return
    this.last = what
    this.on.changed()
  }
  // There is somebody. If the tape was playing by itself, that is all this touch does: it is over, and you are in the garage.
  stir(mode = this.on.mode()) {
    this.on.stir()
    if (mode !== 'demo') return false
    this.clear()
    return true
  }
  // the scene has changed: what is still held down belongs to the one before
  clear() {
    this.key = {}
    for (const p of this.pads()) {
      p.buttons.forEach((b, i) => b.value > 0.05 && this.dead.add(p.index + ':' + i))
      // these two do something when they come up again, and now they shouldn't
      for (const i of [8, 9]) if (p.buttons[i]?.value > 0) Object.assign(this, { ['solo' + i]: false, ['solo' + i + 'on']: true })
    }
    this.touch.clear()
    this.head = [0, 0]
    this.cruise = 0
  }

  // ---------------------------------------------------------------- what a button is called
  label(a) {
    if (this.last === 'pad') return this.brand[a] || a
    if (a === 'look') return t('input.mouse')
    if (a === 'zoom') return t('input.wheel')
    const k = KEYS[a]
    if (!Array.isArray(k)) return k || a
    // a French keyboard says Z where W is
    return k.map((c) => (this.layout?.get(c) || c.replace(/^Key|^Digit/, '')).toUpperCase()).join(' ')
  }
  // the same, drawn on the tag of the key
  button(a) {
    const what = this.last === 'touch' ? 'tap' : this.label(a)
    return {
      id: what,
      draw: (g, r) => {
        g.lineWidth = r * 0.16
        g.lineCap = g.lineJoin = 'round'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        if (what === 'tap') {
          // a finger, and what it touches
          g.strokeStyle = g.fillStyle = '#1d3f77'
          g.beginPath()
          g.arc(0, -r * 0.42, r * 0.5, 0, 7)
          g.stroke()
          g.beginPath()
          g.roundRect(-r * 0.2, -r * 0.5, r * 0.4, r * 1.6, r * 0.2)
          g.fill()
          return
        }
        if (what === '✕') {
          g.strokeStyle = '#2a5fb8'
          g.beginPath()
          for (const s of [-1, 1]) {
            g.moveTo(-r * 0.62 * s, -r * 0.62)
            g.lineTo(r * 0.62 * s, r * 0.62)
          }
          g.stroke()
          return
        }
        if (what === 'A') {
          g.fillStyle = '#1f8a3a'
          g.beginPath()
          g.arc(0, 0, r * 0.95, 0, 7)
          g.fill()
          g.fillStyle = '#fff'
          g.font = `700 ${r * 1.35}px Helvetica, Arial, sans-serif`
          g.fillText('A', 0, r * 0.07)
          return
        }
        // a key with a bent arrow
        g.strokeStyle = g.fillStyle = '#23252c'
        g.strokeRect(-r * 0.95, -r * 0.75, r * 1.9, r * 1.5)
        g.beginPath()
        g.moveTo(r * 0.45, -r * 0.34)
        g.lineTo(r * 0.45, r * 0.14)
        g.lineTo(-r * 0.4, r * 0.14)
        g.moveTo(-r * 0.12, -r * 0.14)
        g.lineTo(-r * 0.42, r * 0.14)
        g.lineTo(-r * 0.12, r * 0.42)
        g.stroke()
      },
    }
  }

  // ---------------------------------------------------------------- keys, mouse, fingers
  listen() {
    const { on } = this
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const mode = on.mode(),
        drive = /^(Arrow|Space$|Enter$|Key[WASDQE]$)/.test(e.code)
      if (this.stir(mode)) return drive && e.preventDefault()
      if (drive) e.preventDefault()
      this.use('keys')
      on.awake(true)
      if (e.repeat && !(mode === 'dash' && /^(Arrow|Key[WASDQE])/.test(e.code))) return
      if (!e.repeat) this.key[e.code] = 1
      this.down(e.code, mode)
    })
    addEventListener('keyup', (e) => {
      this.key[e.code] = 0
    })
    addEventListener('blur', () => {
      this.key = {}
      this.touch.clear()
      this.head = [0, 0]
    })
    const el = this.stage
    this.arrow('default') // it may be lying there already
    el.addEventListener('pointerdown', (e) => this.press(e))
    el.addEventListener('pointermove', (e) => this.drag(e))
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, (e) => this.lift(e, n === 'pointercancel'))
    el.addEventListener('contextmenu', (e) => e.preventDefault())
    // no scrolling, no pinching, no loupe
    for (const n of ['touchstart', 'touchmove']) el.addEventListener(n, (e) => e.preventDefault(), { passive: false })
    el.addEventListener(
      'wheel',
      (e) => {
        if (this.stir()) return
        if (on.mode() === 'dash') {
          const { thing } = this.under(e),
            read = /book|card/.test(on.dash.sheet)
          if (thing && !on.dash.sheet) on.dash.focus(thing, false)
          this.roll = (this.roll || 0) + e.deltaY
          if (Math.abs(this.roll) < 30) return
          if (!read) on.dash.turn(this.roll > 0 ? -1 : 1)
          else if (performance.now() - (this.leafed || 0) > 450) {
            on.dash.page(this.roll > 0 ? 1 : -1) // one at a time, however long the wheel runs on
            this.leafed = performance.now()
          }
          this.roll = 0
        } else on.zoom(Math.exp(-Math.sign(e.deltaY) * 0.12))
      },
      { passive: true },
    )
    addEventListener('gamepaddisconnected', () => {
      // the batteries are flat, or somebody has pulled the plug: nobody has to crash for that
      if (this.last === 'pad') on.night.hold(true)
    })
  }
  down(code, mode) {
    const { on } = this,
      { dash, night } = on,
      s = this.D.sim
    const any = {
      KeyT: () => on.tape(),
      KeyF: () => on.full(),
      KeyI: () => on.info(),
      KeyM: () => on.mute(),
      KeyR: () => dash.press('music'),
      Digit1: () => dash.camera('tape'),
      Digit2: () => dash.camera('film'),
      Digit3: () => dash.camera('none'),
      KeyV: () => dash.press('view'),
      KeyB: () => dash.press('book'),
      KeyN: () => (dash.sheet === 'card' ? dash.fresh() : dash.press('map')),
      KeyX: () => dash.press('wipe'),
    }
    if (mode === 'watch') {
      if (/^(Enter|Space|Escape)$/.test(code)) on.skip()
      else any[code]?.()
      return
    }
    if (mode === 'dash') {
      const go = {
        ArrowLeft: [-1, 0],
        KeyA: [-1, 0],
        ArrowRight: [1, 0],
        KeyD: [1, 0],
        ArrowUp: [0, -1],
        KeyW: [0, -1],
        ArrowDown: [0, 1],
        KeyS: [0, 1],
      }[code]
      if (go) dash.move(...go)
      else if (code === 'Enter' || code === 'Space') dash.press()
      else if (code === 'KeyE' || code === 'Equal' || code === 'NumpadAdd') dash.turn(1)
      else if (code === 'KeyQ' || code === 'Minus' || code === 'NumpadSubtract') dash.turn(-1)
      else if (code === 'Escape' || code === 'KeyP') dash.back()
      else any[code]?.()
      return
    }
    if (code === 'Escape' || code === 'KeyP') night.hold(true)
    else if (code === 'KeyE') s.input.shift = 1
    else if (code === 'KeyQ') s.input.shift = -1
    else if (code === 'KeyG')
      s.drive.auto = true // the gearbox looks after itself again
    else any[code]?.()
  }
  // the arrow is there while the mouse moves, and then it gets out of the picture
  arrow(kind) {
    const s = this.stage.style
    if (s.cursor !== kind) s.cursor = kind
    clearTimeout(this.rests)
    this.rests = setTimeout(() => (s.cursor = 'none'), 1600)
  }
  // what lies under a pointer
  under(e) {
    const b = this.stage.getBoundingClientRect(),
      D = this.D
    return this.on.dash.pick(D.rec.ray((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height, D.sim.fov))
  }
  press(e) {
    const { on } = this,
      mode = on.mode(),
      finger = e.pointerType === 'touch' || e.pointerType === 'pen'
    this.use(finger ? 'touch' : 'keys')
    on.awake(true)
    if (this.stir(mode)) return
    try {
      this.stage.setPointerCapture(e.pointerId)
    } catch {
      /* it has gone again already */
    }
    const p = { id: e.pointerId, finger, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), far: 0, mode }
    if (mode === 'dash') {
      Object.assign(p, this.under(e))
      if (p.thing) on.dash.focus(p.thing, false)
    }
    // the left side of the screen drives, and the right side looks around: a thumb for each. The mouse only looks.
    const box = this.stage.getBoundingClientRect(),
      left = e.clientX - box.left < box.width / 2,
      taken = [...this.touch.values()].some((q) => q.job === 'drive')
    p.job = mode === 'drive' ? (finger && left && !taken && !on.job()?.looks ? 'drive' : 'look') : mode
    this.touch.set(e.pointerId, p)
  }
  drag(e) {
    const p = this.touch.get(e.pointerId),
      { on } = this
    if (!p) {
      // a mouse on its way somewhere, however slowly. (If only the table shakes, it stays where it was, and that is nobody.)
      if (e.pointerType !== 'mouse') return
      const at = [e.clientX, e.clientY]
      this.lay ??= at
      if (Math.hypot(at[0] - this.lay[0], at[1] - this.lay[1]) > 6) {
        this.lay = at
        if (this.stir()) return
      } else if (on.mode() === 'demo') return
      on.awake()
      if (on.mode() !== 'dash') return this.arrow('default')
      const { thing } = this.under(e)
      this.arrow(thing ? 'pointer' : 'default')
      if (thing) {
        this.use('keys')
        on.dash.focus(thing, false)
      }
      return
    }
    p.x = e.clientX
    p.y = e.clientY
    p.far = Math.max(p.far, Math.hypot(p.x - p.x0, p.y - p.y0))
    if (p.job === 'dash' && p.thing) {
      // a dial turns with the finger that drags it
      const n = Math.round((p.x - p.x0 - (p.y - p.y0)) / 22),
        by = n - (p.n || 0)
      if (by && ['cam', 'sound', 'shake', 'music', 'lang', 'sky', 'wipe', 'clock', 'steer'].includes(p.thing))
        on.dash.turn(Math.sign(by), false, p.thing)
      p.n = n
    }
  }
  lift(e, lost) {
    const p = this.touch.get(e.pointerId),
      { on } = this
    if (!p) return
    this.touch.delete(e.pointerId)
    on.awake(true) // for a browser it is only a touch once the finger is up again, and before that there is no sound
    if (p.job === 'drive') this.lifted = performance.now()
    if (p.job === 'look') this.head = [0, 0]
    const tap = !lost && p.far < 12 && performance.now() - p.t < 450
    // a page is turned by the side one takes it on
    if (!lost && p.mode === 'dash' && /book|card/.test(on.dash.sheet) && Math.abs(p.x - p.x0) > 48 && p.mode === on.mode())
      return on.dash.turn(p.x < p.x0 ? 1 : -1)
    if (!tap || p.mode !== on.mode()) return
    if (p.mode === 'watch') return on.skip()
    if (p.mode === 'dash') {
      if (on.dash.sheet) {
        if (p.thing) on.dash.press(p.thing)
        else if (p.beside) on.dash.back()
      } else if (p.thing) {
        on.dash.press(p.thing)
        if (p.finger && p.thing !== 'key') on.dash.look = 'desk'
      } else on.dash.look = p.low && p.finger ? 'desk' : 'wide'
      return
    }
    if (p.mode === 'drive') {
      // the things in the car can be touched while you drive; and a tap on the dashboard holds the tape
      const { thing, low } = this.under(e)
      if (thing && !/key|book|map/.test(thing)) {
        on.dash.at = thing
        on.dash.press(thing)
      } else if (low) on.night.hold(true)
    }
  }

  // ---------------------------------------------------------------- controllers
  pads() {
    try {
      return [...navigator.getGamepads()].filter((p) => p && p.connected)
    } catch {
      return []
    }
  }
  // the buttons, every time a picture is made
  poll(now) {
    const { on } = this
    for (const p of this.pads()) {
      const was = (this.was[p.index] ||= []),
        mode = on.mode(),
        v = (i) => {
          const b = p.buttons[i]
          if (!b) return 0
          const id = p.index + ':' + i
          if (this.dead.has(id)) {
            if (b.value > 0.05) return 0
            this.dead.delete(id)
          }
          return b.value
        },
        hit = {}
      p.buttons.forEach((b, i) => {
        const now = v(i) > 0.3
        hit[i] = now && !was[i]
        was[i] = now
      })
      if (Object.values(hit).some(Boolean) || Math.hypot(p.axes[0] || 0, p.axes[1] || 0) > 0.5) {
        if (this.stir(mode)) return
        if (this.last !== 'pad') this.brand = /xbox|045e|xinput|microsoft/i.test(p.id) ? XB : PS
        this.use('pad')
        on.awake(true)
      }
      // Options and Create when they come up again, and only if each went down by itself: both together belong to the page the game is in
      for (const [i, f] of [
        [8, () => on.tape()],
        [9, () => (mode === 'watch' ? on.skip() : on.dash.pause())],
      ]) {
        const id = 'solo' + i,
          down = (p.buttons[i]?.value || 0) > 0
        if (down) this[id] = (this[id + 'on'] ? this[id] : true) && !(p.buttons[17 - i]?.value > 0)
        else if (this[id + 'on'] && this[id]) f()
        this[id + 'on'] = down
      }

      if (mode === 'watch') {
        if (hit[0] || hit[1] || hit[2] || hit[3]) on.skip()
        continue
      }
      if (hit[2]) on.dash.press('cam')
      if (hit[3]) on.dash.sheet === 'card' ? on.dash.fresh() : on.dash.press('view')
      if (mode === 'dash') {
        // cross, or a stick that is pushed: once, and then again and again if it is held
        const x = (v(15) ? 1 : 0) - (v(14) ? 1 : 0) || (Math.abs(p.axes[0]) > 0.55 ? Math.sign(p.axes[0]) : 0),
          y = (v(13) ? 1 : 0) - (v(12) ? 1 : 0) || (Math.abs(p.axes[1]) > 0.55 ? Math.sign(p.axes[1]) : 0),
          to = x ? [x, 0] : y ? [0, y] : null
        if (!to) this.wait = 0
        else if (now > this.wait) {
          on.dash.move(...to)
          this.wait = now + (this.wait ? 190 : 380)
        }
        if (hit[0]) on.dash.press()
        if (hit[1]) on.dash.back()
        if (hit[4]) on.dash.turn(-1)
        if (hit[5]) on.dash.turn(1)
        if (hit[6]) on.dash.press('map')
      }
    }
  }

  // what your hands ask of the car, for one step of the night
  read(now) {
    const { on, D } = this,
      s = D.sim,
      I = s.input,
      K = (...a) => a.some((k) => this.key[k]),
      driving = on.mode() === 'drive'
    let steer = (K('ArrowRight', 'KeyD') ? 1 : 0) - (K('ArrowLeft', 'KeyA') ? 1 : 0),
      gas = K('ArrowUp', 'KeyW') ? 1 : 0,
      brake = K('ArrowDown', 'KeyS', 'Space') ? 1 : 0,
      cross = false, // steering with the cross is steering with keys
      look = K('KeyC'),
      head = [0, 0]
    for (const p of this.pads()) {
      const b = (i) => (p.buttons[i] && !this.dead.has(p.index + ':' + i) ? p.buttons[i].value : 0),
        x = p.axes[0] || 0,
        was = (this.held ||= {})
      const once = (id, down, f) => {
        if (down && !was[id]) f()
        was[id] = down
      }
      if (driving) {
        if (b(6) > 0.05 || b(7) > 0.05 || Math.abs(x) > 0.2) this.use('pad')
        if (Math.abs(x) > 0.12) steer = (Math.sign(x) * (Math.abs(x) - 0.12)) / 0.88
        if (b(14) || b(15)) {
          steer = b(15) ? 1 : -1
          cross = true
        }
        gas = Math.max(gas, b(7), b(0) ? 1 : 0)
        brake = Math.max(brake, b(6), b(1) ? 1 : 0)
        look ||= b(10) > 0
        once('down', b(4) > 0, () => (I.shift = -1))
        once('up', b(5) > 0, () => (I.shift = 1))
        once('auto', b(13) > 0, () => (s.drive.auto = true))
        once('radio', b(12) > 0, () => on.dash.press('music'))
        once('wipe', b(11) > 0, () => on.dash.press('wipe'))
      }
      // the right stick turns your head. Browsers put it on axes 2 and 3 of a pad they know; others may have a trigger in between.
      const [rx, ry] = p.mapping === 'standard' || p.axes.length < 5 ? [2, 3] : [3, 4],
        hx = p.axes[rx] || 0,
        hy = p.axes[ry] || 0,
        far = Math.hypot(hx, hy)
      if (far > 0.14) {
        const k = Math.min(1, (far - 0.14) / 0.82) / far
        if (this.stir()) return
        head = [hx * k, -hy * k]
        on.awake(true)
      }
    }
    // Thumbs: the left one drives, and the right one looks around. The car keeps the speed you leave it at.
    const size = Math.min(innerWidth, innerHeight),
      reach = clamp(size * 0.2, 52, 120)
    let finger = false
    for (const p of this.touch.values()) {
      if (p.job === 'look' && p.far > 5) head = [clamp((p.x - p.x0) / (size * 0.42), -1, 1), clamp(-(p.y - p.y0) / (size * 0.42), -1, 1)]
      if (p.job !== 'drive' || !driving) continue
      finger = true
      const v = Math.max(0, s.me.v),
        slow = s.yard.near || s.city.street, // at the parking area, in the pits and in town one may go as slowly as one likes, and stop
        // On a road with one lane each way a thumb that just lies there goes no faster than the next bends allow: nobody can hold a hairpin at ninety.
        r = s.net.road(s.me.s),
        most = r.two_way(s.me.s - r.from) && on.dash.helped ? s.cap(s.me.s, 4.4, 90) : 90
      this.cruise ||= clamp(v, slow ? 0 : 24, 45)
      if (slow) this.cruise = Math.min(this.cruise, s.city.street ? 14 : 7)
      // it is where your finger is that counts, not where it began: past the end the middle comes along
      if (Math.abs(p.x - p.x0) > reach) p.x0 = p.x - Math.sign(p.x - p.x0) * reach
      const dx = (p.x - p.x0) / reach,
        dy = (p.y0 - p.y) / reach
      if (Math.abs(dx) > 0.07) steer = Math.sign(dx) * Math.min(1, (Math.abs(dx) - 0.07) / 0.93) ** 1.25
      if (dy > 0.35) {
        gas = clamp((dy - 0.25) / 0.7, 0, 1)
        this.cruise = clamp(v, slow ? 1 : 12, 90)
      } else if (dy < -0.35) {
        brake = clamp((-dy - 0.3) / 0.8, 0, 1)
        this.cruise = clamp(v, slow ? 0 : 8, 90)
      } else if (s.yard.near && v > 9)
        brake = 0.3 // nobody goes through there as fast as on the road
      else if (v > most + 0.8) brake = clamp((v - most) * 0.12, 0, 0.6)
      else if (!(slow && (s.yard.rest || this.cruise < 1)))
        gas = Math.max(gas, clamp((Math.min(this.cruise, most) - v) * 0.4 + 0.18 + v * 0.004, 0, 1))
    }
    if (steer && this.last === 'touch' && !finger) this.use('keys')
    I.steer = steer
    I.gas = gas
    I.brake = brake
    I.keys = this.last === 'keys' || cross
    I.help = on.job()?.help ?? on.dash.helped
    I.along = on.job()?.along ?? (I.help && this.last !== 'pad')
    s.head = head
    s.hold = look ? 'speed' : (on.job()?.hold ?? null)
    s.patience = this.last === 'touch' ? 1.2 : 9
    if (this.last === 'pad' && driving) this.feel(now)
  }

  // ---------------------------------------------------------------- what comes back
  // in your hands: the joints of the road, the tyres when they are about to let go, and the wall
  feel(now) {
    const s = this.D.sim
    if (now - (this.felt || 0) < 60 || s.auto || !this.on.dash.set.buzz) return
    const v = Math.abs(s.me.v),
      weak =
        (s.bump > 0.4 ? 0.16 : 0) +
        0.4 * s.on.kerb +
        0.2 * s.on.grass +
        Math.min(0.4, Math.max(0, s.slip - 0.7) * 0.5) * Math.min(1, v / 8),
      strong = Math.min(1, s.shake * 0.7 + 0.35 * s.on.gravel * Math.min(1, v / 8)) + (s.rub > 0 && v > 2 ? 0.25 : 0)
    if (weak + strong < 0.04) return
    this.felt = now
    this.rumble(weak, strong, 90)
  }
  rumble(weak, strong, ms) {
    if (this.last === 'touch') return navigator.vibrate?.(Math.round(ms * 0.4))
    for (const p of this.pads())
      p.vibrationActuator
        ?.playEffect?.('dual-rumble', { duration: ms, weakMagnitude: Math.min(1, weak), strongMagnitude: Math.min(1, strong) })
        .catch(() => {})
  }
  // A DualSense in the hub: a brake with something behind it, tyres you feel in the pedals, and the lamps of the road on its light bar.
  sense() {
    const ds = globalThis.AIHubSettings?.dualsense
    if (!ds?.connected) return
    const s = this.D.sim,
      driving = this.on.mode() === 'drive' && !s.auto,
      set = (side, e) => {
        const k = JSON.stringify(e)
        if (this['ds' + side] === k) return
        this['ds' + side] = k
        ds.trigger(side, e)
      }
    if (ds.triggers) {
      const d = s.drive,
        lock = driving && d.foot > 0.3 && Math.min(d.on[0].let, d.on[1].let) < 0.9,
        spin = driving && d.gas > 0.3 && Math.max(d.on[2].slip, d.on[3].slip) > 1.25
      set(
        'left',
        !driving
          ? null
          : lock
            ? { kind: 'vibrate', from: 0.2, strength: 0.7, frequency: 22 }
            : { kind: 'resist', from: 0.12, strength: 0.62 },
      )
      set(
        'right',
        !driving
          ? null
          : spin
            ? { kind: 'vibrate', from: 0.15, strength: 0.45, frequency: 34 }
            : { kind: 'resist', from: 0.05, strength: 0.2 },
      )
    }
    if (ds.lightbar) {
      const c = this.on.lamp(),
        q =
          '#' +
          c
            .map((x) => Math.round(clamp(x, 0, 1) * 15) * 17)
            .map((x) => x.toString(16).padStart(2, '0'))
            .join('')
      if (q !== this.bar) ds.light((this.bar = q))
    }
  }
}
