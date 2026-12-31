// Tries every control in the built page, with a stand-in controller, real keys, a mouse and fingers: node tools/controls.mjs
// Nothing is drawn for it, so it needs no graphics card. It also takes the tape out, and looks at the words in three test languages.
// It has parts, and runs them side by side, each in a browser of its own, but no more at once than this machine has cores for: on one that is
// too busy a tap takes so long that it is none. The name of one runs only that: hands, town, words, places, papers, tapes, older, kept or lost.
// SAY=1 tells every step as it goes.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { open } from './browser.mjs'
const PARTS = ['hands', 'town', 'words', 'places', 'papers', 'tapes', 'older', 'kept', 'lost'], // (the long ones first)
  part = process.argv[2]
if (!PARTS.includes(part)) {
  const run = (name) =>
      new Promise((done) => {
        const c = spawn(process.execPath, [fileURLToPath(import.meta.url), name])
        let said = ''
        for (const out of [c.stdout, c.stderr]) out.on('data', (d) => (said += d))
        c.on('close', (code) => done({ name, code, said: said.trim().split('\n') }))
      }),
    queue = [...PARTS],
    all = [],
    // (one core is for the pictures that check.mjs draws meanwhile)
    next = async () => {
      while (queue.length) all.push(await run(queue.shift()))
    }
  await Promise.all(Array.from({ length: Math.max(2, availableParallelism() - 1) }, next))
  let good = 0
  for (const { name, code, said } of all) {
    const [, n] = said.at(-1).match(/^✓ controls, \w+: (\d+)$/) || []
    good += +n || 0
    if (code || !n || process.env.SAY) console.log(said.map((s) => `${name} ${s}`).join('\n'))
  }
  const bad = all.some((a) => a.code)
  console.log(bad ? '✗ controls: not all of them do what they should' : `✓ controls: all ${good} do what they should`)
  process.exit(bad ? 1 : 0)
}
const FILE = new URL('../night-tape.html', import.meta.url).href,
  EMPTY = new URL('../src/page.html', import.meta.url).href,
  giveUp = setTimeout(() => {
    console.log('✗ controls: gave up after three minutes')
    process.exit(2)
  }, 180000)
// (a page with nothing on it tells whether there is WebGPU as well as the whole game does)
const { browser, page: p, errors } = await open(EMPTY, { width: 1200, height: 675 })
let bad = 0,
  good = 0
const t0 = Date.now()
const ok = (what, right, more = '') => {
  if (process.env.SAY) console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(6), right ? '✓' : '✗', what)
  if (right) good++
  else {
    bad++
    console.log('✗ controls: ' + what, more)
  }
}
await p.addInitScript(() => {
  window.felt = []
  let since = 0
  addEventListener('pointerdown', () => (since = performance.now()), true)
  addEventListener('pointerup', () => (window.stayed = performance.now() - since), true)
  window.pad = {
    connected: true,
    mapping: 'standard',
    id: 'DualSense Wireless Controller (Vendor: 054c)',
    index: 0,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })),
    vibrationActuator: { playEffect: async (kind, o) => window.felt.push(o) },
  }
  navigator.getGamepads = () => [window.pad]
  window.BLIND = true
  // a browser that keeps the sound off for as long as there is only a controller. What is made in the meantime would all be heard at once.
  window.deaf = true
  window.early = 0
  const B = BaseAudioContext.prototype,
    state = Object.getOwnPropertyDescriptor(B, 'state').get,
    make = B.createBufferSource,
    off = (c) => window.deaf && c instanceof AudioContext
  Object.defineProperty(B, 'state', {
    get() {
      return off(this) ? 'suspended' : state.call(this)
    },
  })
  B.createBufferSource = function () {
    if (off(this)) window.early++
    return make.call(this)
  }
})
const load = async (query = '', hash = '#n=2') => {
  await p.goto('about:blank')
  await p.goto(FILE + query + hash)
  await p.waitForFunction(() => document.body.dataset.ready === '1' || !document.querySelector('#msg').hidden, null, { timeout: 90000 })
}
const S = (f, a) => p.evaluate(f, a),
  // a while, and at least three pictures, or a slow machine misses a short press
  wait = async (ms) => {
    await p.waitForTimeout(ms)
    await S(
      () =>
        new Promise((done) => {
          let n = 3
          const f = () => (n-- ? requestAnimationFrame(f) : done())
          f()
        }),
    )
  },
  until = (f, ms = 20000) =>
    p.waitForFunction(f, null, { timeout: ms }).then(
      () => true,
      () => false,
    ),
  push = (i, v) => S(([i, v]) => (pad.buttons[i].value = v), [i, v]),
  stick = (...axes) => S((a) => (pad.axes = a), axes),
  press = async (i, ms = 60) => {
    await push(i, 1)
    await wait(ms)
    await push(i, 0)
    await wait(30)
  },
  at = () => S(() => D.dash.at),
  state = () => S(() => D.night.state),
  said = () => S(() => document.querySelector('#say').textContent),
  has = (f) => S(f)

// Where a thing is in the picture, as a player would look for it: the middle of what one sees of it. (At its edge a tap goes beside it if the camera still
// moves the least bit.)
const spot = (n) =>
  S((n) => {
    const under = (x, y) => Math.min(x, y, 1 - x, 1 - y) > 0 && D.dash.pick(D.rec.ray(x, y, D.sim.fov)).thing === n,
      // how far it goes on from there without a gap, in steps of that size
      far = (x, y, dx, dy) => {
        let k = 0
        while (k < 200 && under(x + (k + 1) * dx, y + (k + 1) * dy)) k++
        return k
      }
    for (let y = 0.02; y < 1; y += 0.02)
      for (let x = 0.02; x < 1; x += 0.0125) {
        if (!under(x, y)) continue
        x += (0.004 * (far(x, y, 0.004, 0) - far(x, y, -0.004, 0))) / 2
        y += (0.004 * (far(x, y, 0, 0.004) - far(x, y, 0, -0.004))) / 2
        x += (0.004 * (far(x, y, 0.004, 0) - far(x, y, -0.004, 0))) / 2
        return [x * innerWidth, y * innerHeight]
      }
    return null
  }, n)
// the same, once the camera has got there and stands still: on a slow machine that takes a while. (Whoever looks for something is somebody, and the
// tape doesn't begin to play by itself.)
const found = async (n) => {
  let was = null
  for (let i = 0; i < 60; i++) {
    await S(() => D.hands.on.stir())
    const q = await spot(n)
    if (q && was && Math.hypot(q[0] - was[0], q[1] - was[1]) < 4) return q
    was = q
    await wait(100)
  }
  return was
}
const taken = () => S(() => D.dash.sheet),
  leaf = () => S(() => D.dash.leaf)
const cdp = await p.context().newCDPSession(p),
  touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) }),
  // A finger that stays for almost half a second doesn't tap (input.js), and on a machine that is busy this one sometimes does. Then it tries again.
  tap = async (at) => {
    for (let i = 0; at && i < 8; i++) {
      await touch('touchStart', at)
      await p.waitForTimeout(30)
      await touch('touchEnd')
      await wait(50)
      if (await S(() => window.stayed < 449)) return
    }
  }
// into the parking area, and stand still
const pull_in = async () => {
  await S(() => {
    const { sim, net, night } = D
    night.road({ S: net.park.from + net.park.lot.from + 112, d: -6.4 })
    sim.auto = false
    sim.idle = 0
    sim.me.v = 0
    sim.drive.roll_at(0)
  })
  return until(() => D.sim.lot.rest?.t > 1 && D.sim.engine === 0, 15000)
}
const later = () => S(() => D.sim.t + D.sim.hour)
// What is in the storage before the page opens, and what is there once it is closed. (An empty page of the same address can see it.)
const KEYS = ['car', 'shelf', 'tape'].map((n) => 'night-tape.' + n),
  put = async (kept) => {
    await p.goto(EMPTY)
    await S((kept) => {
      localStorage.clear()
      for (const k in kept) localStorage.setItem(k, kept[k])
    }, kept)
  },
  left = async () => {
    await p.goto(EMPTY)
    return S(() => ({ ...localStorage }))
  },
  // what a page hears when it is taken away, from 52in1 or from a browser. (Here it stays, so that one can go on with it.)
  closing = () =>
    S(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
      dispatchEvent(new Event('pagehide'))
      delete document.hidden
      return { ...localStorage }
    }),
  only = (kept) => Object.fromEntries(KEYS.filter((k) => k in kept).map((k) => [k, kept[k]])),
  same = (a, b) => JSON.stringify(only(a)) === JSON.stringify(only(b)),
  // the key, and no waiting for the shutter
  off = async () => {
    await press(0)
    for (let i = 0; i < 40 && (await state()) !== 'drive'; i++) await press(0, 30)
    return (await state()) === 'drive'
  },
  // somebody has the wheel, and something happens that is worth remembering
  moment = (kind = 'summit') =>
    S((kind) => {
      Object.assign(D.sim, { auto: false, idle: 0 })
      D.sim.tape.last = {}
      D.sim.tape.mark(kind, 0.7)
      D.sim.tape.write(D.sim.tape.waiting)
      D.sim.tape.waiting = null
    }, kind)

const parts = {
  async hands() {
    await load()
    await wait(100)
    ok('it opens in the garage with the engine off', (await state()) === 'garage' && (await has(() => D.sim.engine === 0 && D.sim.parked)))
    ok('and says what to do', (await said()).includes('Turn the key'), await said())
    // ---- a controller on the dashboard
    const all = await S(() => {
      const all = ['key']
      for (const n of all)
        for (const way of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          D.dash.at = n
          D.dash.move(...way)
          if (!all.includes(D.dash.at)) all.push(D.dash.at)
        }
      D.dash.focus('key')
      return all
    })
    ok('the cross gets everywhere', all.length === 18, all.join(' '))
    await press(13)
    ok('cross down: the hand leaves the key', (await at()) !== 'key')
    await S(() => D.dash.focus('cam'))
    await press(5)
    ok('R1 turns the dial', await has(() => D.dash.set.cam === 'film' && D.rec.device === 'film'))
    await press(4)
    ok('L1 turns it back', await has(() => D.dash.set.cam === 'tape'))
    await S(() => D.dash.focus('sky'))
    await press(5)
    await wait(60)
    ok(
      'the weather glass: rain',
      (await has(() => D.dash.set.sky === 'rain' && D.sim.weather.mode === 'rain')) && /Weather.*Rain/s.test(await said()),
      await said(),
    )
    await S(() => D.dash.focus('steer'))
    await press(5)
    ok(
      'the steering: quicker',
      (await has(() => D.dash.set.steer === 3 && D.sim.drive.quick === 1.25)) && /Steering.*Quick/s.test(await said()),
      await said(),
    )
    await press(4)
    ok('and as it was', await has(() => D.sim.drive.quick === 1))
    await S(() => D.dash.focus('gears'))
    await press(0)
    ok('✕ on the lever: manual', await has(() => D.dash.set.gears === 'hand' && !D.sim.drive.auto))
    await press(0)
    await press(1)
    ok('○: back to the key', (await at()) === 'key')
    await S(() => (window.early = 0))
    // ---- out
    await press(0)
    ok('✕: the engine starts', (await state()) === 'start')
    ok('and runs', await until(() => D.sim.engine === 1))
    await press(0)
    ok('✕ again: the tape is wound on', (await state()) === 'wind')
    ok('and then the road', await until(() => D.night.state === 'drive'))
    ok(
      'it rains, and the wipers know it',
      await until(() => D.sim.weather.rain > 0.4 && D.sim.weather.wet > 0.6 && D.sim.weather.glass.up > 0.2),
    )
    ok('the clock has moved on', await has(() => D.clock().getHours() === 2 && D.clock().getMinutes() === 47))
    ok('the hub hears that it has begun', await has(() => D.played === true))
    // ---- driving with it
    ok('it drives itself at first', await has(() => D.sim.auto))
    await push(7, 0.8)
    await wait(400)
    ok(
      'R2: you drive, with a good hand on the wheel, but where to is up to you',
      await has(() => !D.sim.auto && !D.sim.input.keys && D.sim.input.help && !D.sim.input.along && D.sim.gas > 0.2),
    )
    await stick(0.6, 0, 0, 0)
    await wait(400)
    ok('left stick: it turns', await has(() => D.sim.drive.r > 0.02))
    await stick(0, 0, 0, 0)
    const gear = await S(() => D.sim.drive.gear)
    await press(4)
    await wait(250)
    ok('L1: a gear down, by hand from now on', await S((g) => D.sim.drive.gear === g - 1 && !D.sim.drive.auto, gear))
    await press(5)
    await wait(250)
    ok('R1: and up', await S((g) => D.sim.drive.gear === g, gear))
    await press(13)
    ok('cross down: automatic', await has(() => D.sim.drive.auto))
    await stick(0, 0, 1, 0)
    await wait(500)
    ok('right stick: the head turns', await has(() => D.sim.op.turn > 1))
    await stick(0, 0, 0, 0)
    await S(() => {
      D.sim.shake = 1
      felt.length = 0
    })
    await wait(200)
    ok('a knock is felt in the hands', await has(() => felt.length > 0 && felt[0].strongMagnitude > 0.3))
    await press(12)
    ok('cross up: the radio', await has(() => D.dash.set.music > 0))
    await press(12)
    await press(11)
    ok('R3: the wipers, slow', await has(() => D.dash.set.wipe === 'slow' && D.sim.weather.glass.mode === 'slow'))
    await press(11)
    await press(11)
    ok('R3: fast, and off', await has(() => D.dash.set.wipe === 'off'))
    await press(11)
    await press(3)
    await wait(100)
    ok('△: filmed from behind', await has(() => D.sim.view === 'behind'))
    await press(3)
    await push(7, 0)
    await press(9)
    ok(
      'Options: held, and nothing moves',
      (await state()) === 'held' &&
        (await S(async () => {
          const s = D.sim.me.s
          await new Promise((r) => setTimeout(r, 250))
          return D.sim.me.s === s && D.sim.me.v > 5
        })),
    )
    // ---- the clock is a thing one can turn, and it gets light outside
    await S(() => D.dash.focus('clock'))
    await wait(80)
    ok('the clock says what time it is', /Time of day.*2:\d\d/s.test(await said()), await said())
    for (let i = 0; i < 3; i++) await press(5)
    ok('R1, three times: the tape is wound on', await has(() => D.rec.search > 0 && D.rec.still === 0))
    ok(
      'until it is five in the morning',
      await until(() => D.clock().getHours() === 5 && D.rec.search === 0 && D.rec.still === 1),
      await S(() => D.clock().toTimeString()),
    )
    for (let i = 0; i < 9; i++) await press(5)
    ok(
      'and some more: broad daylight',
      await until(() => D.clock().getHours() > 7 && D.sim.day > 0.6 && D.sim.dark < 0.1, 5000),
      await S(() => D.clock().toTimeString() + ' ' + D.sim.day),
    )
    await press(4)
    ok('L1: an hour back', await until(() => D.clock().getHours() === 9 && D.clock().getMinutes() === 0 && !D.night.goal))
    await press(1)
    ok('○: and on', (await state()) === 'drive')
    await push(8, 1)
    await wait(40)
    await push(9, 1)
    await wait(150)
    await push(8, 0)
    await push(9, 0)
    await wait(100)
    ok('Create and Options together belong to the hub', (await state()) === 'drive' && (await taken()) === null)
    ok('nothing piles up while the browser keeps the sound off', await has(() => window.early === 0), await S(() => window.early))
    await S(() => (window.deaf = false))
    // ---- keys
    await p.keyboard.down('w')
    await wait(400)
    ok('W: with keys the car goes along with the bends', await has(() => D.sim.input.keys && D.sim.input.along && D.sim.gas > 0.4))
    await p.keyboard.up('w')
    // backwards, on a wet road and with the sound on: that is where a minus gets into everything. (With nobody behind who might be in the way.)
    await S(() => {
      for (const c of D.sim.cars) if (c !== D.sim.me) Object.assign(c, { off: true, again: D.sim.t + 12 })
      D.sim.drive.roll_at(0.3)
    })
    await p.keyboard.down('s')
    ok('S, once it stands: it backs up', await until(() => D.sim.me.v < -1.2, 8000))
    await p.keyboard.up('s')
    await S(() => D.sim.drive.roll_at(24))
    ok('and nobody minds', ![...errors].some((e) => !/AudioContext/.test(e)), [...errors].join(' ').slice(0, 200))
    await p.keyboard.press('x')
    await wait(40)
    ok('X: the wipers', await has(() => D.dash.set.wipe === 'slow'))
    await S(() => ((D.dash.set.wipe = 'auto'), (D.dash.set.sky = 'dry'), D.dash.apply()))
    await p.keyboard.press('q')
    await wait(250)
    ok('Q: a gear by hand', await has(() => !D.sim.drive.auto))
    await p.keyboard.press('g')
    await wait(40)
    ok('G: automatic', await has(() => D.sim.drive.auto))
    await p.keyboard.press('q')
    await wait(250)
    await S(() => D.dash.press('gears'))
    ok('the lever goes to automatic from there as well', await has(() => D.sim.drive.auto && D.dash.set.gears === 'auto'))
    await p.keyboard.press('Escape')
    await wait(40)
    ok('Esc: held', (await state()) === 'held' && (await said()).includes('Enter'), await said())
    await p.keyboard.press('ArrowLeft')
    await wait(40)
    ok('arrows move the hand', (await at()) !== 'key')
    await p.keyboard.press('Escape')
    await wait(40)
    ok('Esc: on', (await state()) === 'drive')
    // ---- a mouse
    await p.mouse.move(600, 300)
    await p.mouse.down()
    await p.mouse.move(800, 300, { steps: 4 })
    await wait(400)
    ok('dragging turns the head', await has(() => D.sim.op.turn > 0.5))
    await p.mouse.up()
    await wait(1700)
    ok('the arrow gets out of the picture', await has(() => document.querySelector('#stage').style.cursor === 'none'))
    await p.mouse.click(300, 640)
    await wait(900)
    ok('a click on the dashboard: held', (await state()) === 'held')
    const missing = []
    for (const n of [
      'key',
      'music',
      'lang',
      'eject',
      'cam',
      'sound',
      'shake',
      'help',
      'buzz',
      'view',
      'full',
      'book',
      'map',
      'sky',
      'wipe',
    ])
      if (!(await spot(n))) missing.push(n)
    ok('everything is within the picture', !missing.length, missing.join(' '))
    let q = await spot('wipe')
    await p.mouse.click(...q)
    await wait(60)
    ok('a click on the wipers: slow', (await at()) === 'wipe' && (await has(() => D.dash.set.wipe === 'slow')))
    await p.mouse.wheel(0, 120)
    await wait(60)
    ok('and back again', await has(() => D.dash.set.wipe === 'auto'))
    q = await spot('music')
    await p.mouse.move(...q)
    await wait(60)
    ok('the pointer moves the hand', (await at()) === 'music')
    // also when it creeps there, a dot at a time
    q = await spot('cam')
    await p.mouse.move(q[0], q[1] - 120, { steps: 40 })
    await p.mouse.move(...q, { steps: 80 })
    await wait(60)
    ok('and when it moves slowly', (await at()) === 'cam', await at())
    q = await spot('music')
    await p.mouse.move(...q)
    await wait(60)
    await p.mouse.click(...q)
    await wait(60)
    const loud = await S(() => D.dash.set.music)
    ok('a click: the radio plays', loud > 0)
    await p.mouse.wheel(0, 120)
    await wait(60)
    ok('the wheel turns it down', (await S(() => D.dash.set.music)) === loud - 1)
    await S(() => {
      D.dash.set.music = 0
      D.dash.apply()
    })
    await p.mouse.click(...(await found('eject')))
    await wait(150)
    ok('eject: the card of the tape', (await taken()) === 'card')
    await p.keyboard.press('n')
    ok('a new tape: the garage again', (await until(() => D.night.state === 'garage')) && (await taken()) === null)
    await until(() => !D.papers.tape.seen)
    await wait(1400)
    await p.mouse.click(...(await found('key')))
    await wait(100)
    ok('a click on the key: off it goes', (await state()) === 'start')
    await p.keyboard.press('Enter')
    await until(() => D.night.state === 'drive')
    // ---- fingers
    await touch('touchStart', [400, 300])
    await wait(150)
    ok(
      'the left thumb: you drive, along with the bends',
      await has(() => !D.sim.auto && D.sim.input.along && !D.sim.input.keys && D.sim.input.gas > 0),
    )
    await touch('touchMove', [470, 300])
    await wait(300)
    ok('to the right: it steers right', await has(() => D.sim.input.steer > 0.3))
    await touch('touchMove', [400, 420])
    await wait(150)
    ok('down: it brakes', await has(() => D.sim.input.brake > 0.5))
    await touch('touchMove', [400, 300])
    await touch('touchStart', [400, 300], [800, 300, 1])
    await touch('touchMove', [400, 300], [950, 300, 1])
    await wait(350)
    ok('the right thumb looks around meanwhile', await has(() => D.sim.op.turn > 0.4 && !D.sim.auto))
    await touch('touchEnd')
    await wait(1700)
    await touch('touchStart', [1000, 300])
    await touch('touchMove', [840, 300])
    await wait(500)
    ok('and by itself as well: the car drives on', await has(() => D.sim.op.turn < -0.4 && D.sim.auto && D.sim.input.steer === 0))
    await touch('touchStart', [840, 300], [300, 300, 1])
    await touch('touchMove', [840, 300], [370, 300, 1])
    await wait(300)
    ok(
      'then the left one joins in: it steers, and you still look',
      await has(() => D.sim.op.turn < -0.4 && !D.sim.auto && D.sim.input.steer > 0.3),
    )
    await touch('touchEnd')
    await wait(1700)
    ok('let go: it drives itself', await has(() => D.sim.auto))
    await tap([300, 640])
    await wait(700)
    ok('a tap on the dashboard: held', (await state()) === 'held' && (await said()).includes('Tap'), await said())
    await tap(await found('key'))
    await wait(100)
    ok('a tap on the key: on', (await state()) === 'drive')
    ok('what is set is kept', await has(() => JSON.parse(localStorage.getItem('night-tape.set')).cam === 'tape'))
    // ---- another night, with what was set in the last one, on a computer that asks for less movement
    await S(() => {
      if (D.sim.drive.auto) D.dash.press('gears')
      while (D.dash.set.wipe !== 'fast') D.dash.press('wipe')
    })
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await load()
    ok('the gearbox is still by hand', await has(() => !D.sim.drive.auto && D.dash.set.gears === 'hand'))
    // in the garage, with the dial there: do the wipers lie still for a second?
    const still = (dial) =>
      S(async (dial) => {
        const { glass } = D.sim.weather
        let up = 0
        for (let i = 0; i < 40; i++) {
          up = Math.max(up, glass.up)
          await new Promise((done) => setTimeout(done, 25))
        }
        return D.night.state === 'garage' && D.dash.set.wipe === dial && glass.mode === dial && up === 0
      }, dial)
    ok(
      'but nobody leaves the wipers running: they were on fast, and now they lie still in the garage',
      (await has(() => JSON.parse(localStorage.getItem('night-tape.set')).wipe === 'fast')) && (await still('auto')),
    )
    await S(() => D.dash.press('wipe'))
    ok('switched on by hand they go there as well', await until(() => D.dash.set.wipe === 'slow' && D.sim.weather.glass.up > 0.2))
    await S(() => {
      D.dash.press('wipe')
      D.dash.press('wipe')
      D.night.park(D.night.from)
    })
    ok('and off stays off', await still('off'))
    await S(() => D.dash.press('wipe'))
    await p.keyboard.press('Enter')
    await wait(60)
    await p.keyboard.press('Enter')
    await wait(60)
    ok('no winding on: a cut', (await state()) === 'drive' && (await has(() => D.sim.auto)), await state())
    ok(
      'and it begins at the hour the clock was left at',
      await has(() => D.clock().getHours() === 9 && D.sim.day > 0.9),
      await S(() => D.clock().toTimeString()),
    )
    await S(() => {
      D.dash.press('wipe')
      D.night.park(D.night.from)
    })
    ok('on slow all the way home: the next time the wipers lie still in the garage', await still('auto'))
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    await S(() => localStorage.clear())
  },
  async places() {
    // ---- at the parking area: stand still, let the night go by, and drive on
    await load('', '#n=2&road')
    for (const [what, right, on, off] of [
      [
        'the stick',
        () => stick(1, 0, 0, 0),
        () => push(7, 0.7),
        async () => {
          await stick(0, 0, 0, 0)
          await push(7, 0)
        },
      ],
      [
        'D',
        () => p.keyboard.down('d'),
        () => p.keyboard.down('w'),
        async () => {
          await p.keyboard.up('d')
          await p.keyboard.up('w')
        },
      ],
      [
        'a finger',
        async () => {
          await touch('touchStart', [400, 300])
          await touch('touchMove', [520, 300])
        },
        async () => {
          await touch('touchStart', [400, 400])
          await touch('touchMove', [400, 250])
        },
        () => touch('touchEnd'),
      ],
    ]) {
      await S(() => D.sim.input && (D.hands.key = {}))
      ok(`${what}: whoever stands there gets the engine off`, await pull_in())
      const from = await later()
      await right()
      ok(`${what} to the right: the night goes by`, await until(() => D.sim.lot.quick > 0.9, 8000))
      await wait(900)
      await off()
      ok(`${what}, let go: it is much later`, (await until(() => D.sim.lot.quick === 0, 8000)) && (await later()) > from + 200)
      await on()
      ok(`${what}: and off it goes`, await until(() => !D.sim.lot.rest && D.sim.engine === 1 && D.sim.me.v > 1, 9000))
      await off()
    }
    // ---- whoever comes back finds the tape and the road where they left them; and after a morning, another night
    for (const [clock, what, right] of [
      [
        5000,
        'back again: the same tape, and the same night',
        () => D.night.from.clock > 4900 && D.sim.tape.m > 6000 && D.sim.lot.can === 1,
      ],
      [
        9900,
        'back again with a full tape: it is on the shelf, and it is another night',
        () =>
          D.night.from.clock === 0 && D.sim.day < 0.05 && !D.sim.tape.m && !D.sim.lot.can && D.dash.hooks.tapes().list.at(-3).card.km > 6,
      ],
    ]) {
      await S((clock) => {
        D.night.road({ S: D.net.roads[1].from + 900, clock })
        D.sim.tape.m = 6500
        D.sim.tape.t = clock > 9000 ? 7300 : 700 // (two hours fit on one)
        D.sim.lot.can = 1
      }, clock)
      await wait(100)
      await load()
      ok(what, await has(right), await S(() => `${Math.round(D.night.from.clock)}, ${Math.round(D.sim.tape.m)} m`))
    }
    await S(() => localStorage.clear())
  },
  async papers() {
    await load()
    await wait(100)
    await press(13)
    // ---- the car's book: it lies open in front of you, and L1 and R1 turn its pages
    await S(() => D.dash.focus('book'))
    await wait(60)
    ok('each thing says which button does it', /✕ How to drive/.test(await said()), await said())
    await press(0)
    ok('the book opens', (await taken()) === 'book' && (await until(() => D.papers.p === 1)))
    ok(
      'it says what every button does, and how one works it',
      /R2: Go\. .*OPTIONS: Pause/s.test(await said()) && /L1 1\/4 R1.*○ Back/s.test(await said()),
      await said(),
    )
    await press(5)
    ok('R1: the next page', (await leaf()) === 1 && /Worth knowing/.test(await said()), await said())
    for (let i = 0; i < 3; i++) await press(5)
    ok(
      'there it ends, with what belongs to this car',
      (await leaf()) === 3 && /This car.*Turbo: Original.*What we have seen/s.test(await said()),
      await said(),
    )
    await press(4)
    ok('L1: back a page', (await leaf()) === 2)
    await stick(0.9, 0, 0, 0)
    await wait(80)
    await stick(0, 0, 0, 0)
    ok('the stick turns pages as well', (await leaf()) === 3)
    await wait(420)
    await press(1, 150)
    ok('○: and it is put back', (await taken()) === null && (await state()) === 'garage')
    // ---- the road map: the finger goes from place to place, and ✕ goes there
    await S(() => D.dash.focus('map'))
    await press(0)
    ok('the map unfolds', (await taken()) === 'map' && (await until(() => D.papers.p === 1)))
    ok(
      'the finger begins where you are, and it says what to press',
      /^Inner Loop ✕ Go there L Choose ○ Back/.test(await said()),
      await said(),
    )
    const reach = await S(() => {
      const names = D.papers.spots.map((s) => s.name),
        from = {}
      for (const start of names) {
        const got = [start]
        for (const n of got)
          for (const way of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            D.dash.place = n
            D.dash.move(...way)
            if (!got.includes(D.dash.place)) got.push(D.dash.place)
          }
        from[start] = got.length
      }
      D.dash.place = 'loop'
      return [names.length, from]
    })
    ok(
      'from every place the cross gets to all others',
      reach[0] === 9 && Object.values(reach[1]).every((n) => n === 9),
      JSON.stringify(reach),
    )
    await stick(0, -0.9, 0, 0)
    await wait(80)
    await stick(0, 0, 0, 0)
    ok('the stick moves the finger', (await S(() => D.dash.place)) !== 'loop')
    await wait(600)
    ok(
      'and it really points there',
      await S(() => {
        const s = D.papers.spots.find((s) => s.name === D.dash.place),
          tip = D.sim.bones?.[0],
          at = D.papers.spot(s.u, s.v + s.h * 0.52)
        // (somewhere along the lower edge of its sign)
        return !!tip && Math.hypot(...at.map((v, i) => v - tip[i])) < s.w * 0.18 + 0.03
      }),
    )
    await press(1, 100)
    ok('○: folded up again', (await taken()) === null && (await state()) === 'garage')
    await press(1)
    ok('later the deck says how one gets there', (await until(() => D.night.t > 4.2)) && /L2 Road map/.test(await said()), await said())
    await press(6)
    ok('L2: the map at once', (await taken()) === 'map')
    await press(6)
    ok('L2 again: folded up', (await taken()) === null && (await state()) === 'garage')
    await press(6)
    await S(() => (D.dash.place = 'circuit'))
    await press(0)
    ok('the hand goes back to the key', (await until(() => !D.dash.sheet)) && (await at()) === 'key' && (await state()) === 'garage')
    ok(
      'from the garage one drives there: the key turns first',
      (await until(() => D.night.state === 'start')) && (await has(() => D.net.road(D.night.from.S).name === 'circuit' && !D.dash.sheet)),
      await state(),
    )
    // ---- and with a mouse, on the road
    await load('', '#n=2&road')
    await p.keyboard.press('Escape')
    await wait(1500)
    await p.mouse.click(...(await found('map')))
    ok('a click on the map: it unfolds', (await until(() => D.papers.p === 1)) && (await taken()) === 'map')
    await wait(1500)
    await p.mouse.move(...(await found('link')))
    await wait(80)
    ok('the finger follows the arrow', (await S(() => D.dash.place)) === 'link')
    await p.mouse.wheel(0, 120)
    await wait(80)
    ok('the wheel goes on to the next', (await S(() => D.dash.place)) !== 'link')
    await p.mouse.click(40, 600)
    await wait(80)
    ok('a click beside it: folded up, and the tape is still held', (await taken()) === null && (await state()) === 'held')
    await wait(1400)
    await p.mouse.click(...(await found('book')))
    await wait(1700)
    await p.mouse.click(...(await found('more')))
    await wait(80)
    ok('a click on the right page turns it', (await leaf()) === 1)
    await p.mouse.wheel(0, -120)
    await wait(80)
    ok('and the wheel turns it back', (await leaf()) === 0)
    await p.keyboard.press('Escape')
    await wait(1400)
    ok('Esc puts it back', (await taken()) === null && (await state()) === 'held')
    await load('', '#n=2&road')
    // ---- the map with keys, out on the road: pick a place, and be there
    await S(() => D.night.road())
    await wait(80)
    await p.keyboard.press('n')
    await wait(80)
    ok('N: the tape is held and the map unfolds', (await taken()) === 'map' && (await state()) === 'held')
    ok('its words are for keys now', /Enter Go there/.test(await said()), await said())
    await p.keyboard.press('Escape')
    await wait(80)
    ok('Esc: folded up, and you drive on', (await taken()) === null && (await state()) === 'drive')
    await p.keyboard.press('b')
    await wait(80)
    ok('B: the book, and it is about keys', (await taken()) === 'book' && /W: Go\./.test(await said()), await said())
    await p.keyboard.press('n')
    await wait(80)
    ok('N: and the map instead', (await taken()) === 'map')
    await p.keyboard.press('ArrowLeft')
    await wait(80)
    ok('to the left of the loop lies the coast', (await S(() => D.dash.place)) === 'shonan')
    await p.keyboard.press('Enter')
    ok(
      'Enter: the tape is wound on to there',
      (await until(() => D.night.state === 'wind')) && (await has(() => !D.dash.sheet && D.net.road(D.night.from.S).name === 'shonan')),
    )
    // ---- an hour north, with a controller; and in the pits there it goes as at the parking area
    await load('', '#n=2&road')
    {
      const from = await later()
      await press(9)
      await S(() => D.dash.focus('map'))
      await press(0)
      await S(() => D.dash.focus('circuit'))
      await press(0, 100)
      ok(
        'to the circuit the tape is wound on for the better part of an hour',
        (await until(() => D.night.state === 'drive' && D.sim.laps.here, 60000)) && (await later()) > from + 3000,
        await has(() => D.clock().toTimeString().slice(0, 5)),
      )
      await S(() => {
        const { sim, net } = D
        sim.jump(net.circuit.from + 172)
        Object.assign(sim.me, { d: 12.2, psi: 0 })
        sim.drive.roll_at(0)
        sim.auto = false
        sim.idle = 0
      })
      ok('in the pits the engine goes off as well', await until(() => D.sim.laps.rest?.t > 1 && D.sim.engine === 0, 15000))
      await p.keyboard.down('d')
      ok('and the night can be wound on', await until(() => D.sim.laps.quick > 0.9, 8000))
      await p.keyboard.up('d')
      await until(() => D.sim.laps.quick === 0, 8000)
      await p.keyboard.down('w')
      ok('W: out again', await until(() => !D.sim.laps.rest && D.sim.me.v > 2, 15000))
      await p.keyboard.up('w')
    }
    // ---- on a phone held upright
    await p.setViewportSize({ width: 390, height: 844 })
    await load()
    await wait(400)
    const first = {}
    for (const n of ['key', 'music', 'book', 'map']) first[n] = await spot(n)
    ok('upright, the first picture has all one needs', Object.values(first).every(Boolean), JSON.stringify(first))
    await tap(await found('map'))
    ok('a tap on the map: it unfolds', (await until(() => D.papers.p === 1)) && (await taken()) === 'map')
    await wait(1800)
    ok('and it says what to do with a finger', /^Tap a sign to go there Tap beside/.test(await said()), await said())
    const small = await S(() => {
      const wide = {}
      for (let y = 0.02; y < 1; y += 0.01)
        for (let x = 0; x < 1; x += 0.01) {
          const n = D.dash.pick(D.rec.ray(x, y, D.sim.fov)).thing
          if (!n) continue
          const w = (wide[n] ||= [1, 0, 1, 0])
          Object.assign(w, [Math.min(w[0], x), Math.max(w[1], x), Math.min(w[2], y), Math.max(w[3], y)])
        }
      return Object.entries(wide)
        .map(([n, [a, b, c, d]]) => [n, Math.round((b - a) * innerWidth), Math.round((d - c) * innerHeight)])
        .concat([[Object.keys(wide).length, 99, 99]])
    })
    ok('every sign is large enough for one', small.at(-1)[0] === 9 && small.every(([, w, h]) => w > 60 && h > 40), JSON.stringify(small))
    await tap([195, 60])
    ok('a tap beside the map folds it up', (await taken()) === null && (await state()) === 'garage')
    await wait(1200)
    await tap(await found('map'))
    await wait(1800)
    await tap(await found('circuit'))
    ok(
      'a tap on a sign: there one goes',
      (await until(() => D.night.state === 'start')) && (await has(() => D.net.road(D.night.from.S).name === 'circuit')),
      await state(),
    )
    await load()
    await wait(400)
    await tap(await found('book'))
    await wait(1800)
    ok('the book is about thumbs', (await taken()) === 'book' && /left side of the screen/.test(await said()), await said())
    await touch('touchStart', [300, 460])
    for (const x of [260, 200, 140]) await touch('touchMove', [x, 460])
    await touch('touchEnd')
    await wait(80)
    ok('a page is turned with a swipe', (await leaf()) === 1)
    await tap([195, 800])
    ok('a tap beside it puts it back', (await taken()) === null)
    await p.setViewportSize({ width: 1200, height: 675 })
  },
  async tapes() {
    // ---- two tapes on the shelf, from before they were numbered, and a third one in the camera, with a lot on it
    const old = (word, n) => ({
        ...{ km: 12.4, minutes: 8, top: 120, quiet: 6, loud: 2, way: ['loop', 'bay'], word },
        marks: Array.from({ length: n }, (_, i) => ({ no: i + 1, clock: 60 * i, t: 60 * i, id: 'tunnel.one', kind: 'tunnel', at: 'long' })),
      }),
      fresh = async (hash = '#n=2&road', shelf = [old('quiet', 3), old('wild', 2)]) => {
        await load('', '#n=2')
        await S((a) => {
          localStorage.setItem('night-tape.shelf', JSON.stringify(a))
          localStorage.removeItem('night-tape.tape')
        }, shelf)
        await load('', hash)
        await S(() => {
          const T = D.sim.tape,
            ids = [
              'pass.many',
              'bend.one',
              'bridge.one',
              'beside.one',
              'shift',
              'coffee.one',
              'patrol.one',
              'convoy',
              'red',
              'rain.one',
              'taxi',
              'dawn',
            ],
            marks = ids.map((id, i) => ({
              id,
              kind: id.split('.')[0],
              side: 'quiet',
              at: 'park',
              v: 1,
              no: i + 1,
              t: 60 * i,
              clock: 60 * i,
              n: 3,
            }))
          T.unpack({ ...T.pack(), t: 900, m: 21000, marks, sum: { quiet: 4, loud: 3, cost: 0, way: 1 }, roads: ['loop', 'bay', 'park'] })
        })
      },
      reel = () => S(() => [D.dash.tapes[D.dash.reel]?.no, D.dash.leaf].join('/')),
      out = () => until(() => D.dash.sheet === 'card' && D.papers.p === 1 && D.papers.tape.q === 1),
      back = () => until(() => D.dash.sheet === null && !D.papers.tape.seen)
    await fresh()
    await wait(80)
    await press(8)
    ok('Create: the tape is held, and comes out', (await taken()) === 'card' && (await state()) === 'held')
    ok('it is in the hand, and its card is open', await out())
    ok('the deck says which button does what', /^L1 No\. 3 R1 ✕ Put it back △ Start a new tape/.test(await said()), await said())
    ok(
      'its card can be read to you',
      /Inner Loop\. Bayshore\. Parking area\. 21 km .*01, 2:47, At the parking area, Passed 3 cars/.test(await said()),
      await said(),
    )
    await wait(700)
    const [x, y] = (await found('tape')) || []
    ok('hand and tape are beside the card', x < 1200 * 0.32 && y > 675 * 0.4, x + ', ' + y)
    await press(5)
    ok(
      'R1: the other side',
      (await reel()) === '3/1' && /No\. 3 .*, It got light\./.test(await said()),
      (await reel()) + ' ' + (await said()),
    )
    await press(5)
    await wait(400)
    ok(
      'R1 again: a new one, with nothing on it',
      (await reel()) === '4/0' && /^L1 No\. 4 R1 ✕ Start a new tape/.test(await said()),
      await said(),
    )
    await press(5)
    ok('there it ends', (await reel()) === '4/0')
    await stick(-0.9, 0, 0, 0)
    await wait(80)
    await stick(0, 0, 0, 0)
    ok('the stick goes back as well', (await reel()) === '3/0')
    await press(4)
    ok(
      'L1: an earlier one',
      (await reel()) === '2/0' && /✕ Back to No\.\s3.*Nobody else gets to see this one/.test(await said()),
      await said(),
    )
    await press(12)
    ok('cross up: and the one before', (await reel()) === '1/0')
    await press(4)
    ok('that was the first', (await reel()) === '1/0')
    await wait(400)
    await press(0)
    ok("✕: back to tonight's", (await reel()) === '3/0' && (await taken()) === 'card')
    await press(5)
    await press(2)
    ok(
      '□ is another camera, and the card stays as it is',
      (await has(() => D.dash.set.cam === 'film')) && (await reel()) === '3/1',
      await reel(),
    )
    await press(2)
    await press(2)
    await wait(400)
    await press(0)
    ok('✕: back in it goes', (await taken()) === null && (await state()) === 'held')
    ok('and when it is in, you drive on', (await until(() => D.night.state === 'drive', 3000)) && (await back()))
    for (const [what, i] of [
      ['○', 1],
      ['Create', 8],
      ['Options', 9],
    ]) {
      await press(8)
      await out()
      await press(i)
      ok(`${what} does that as well`, (await taken()) === null && (await until(() => D.night.state === 'drive', 3000)) && (await back()))
    }
    await press(8)
    await out()
    await press(0)
    await press(0)
    ok('✕ twice, for whoever is in a hurry: on at once', (await state()) === 'drive' && (await taken()) === null)
    await back()
    await press(8)
    await out()
    await press(6)
    ok(
      'L2: the map instead, and the tape goes in',
      (await taken()) === 'map' && (await until(() => !D.papers.tape.seen && D.papers.p === 1)),
    )
    await press(1)
    ok('and on', (await state()) === 'drive')
    // ---- a new one
    await press(8)
    await out()
    await press(3)
    ok('△: the new one, wherever one is', (await reel()) === '4/0' && (await state()) === 'held')
    ok('it goes in, and there is the garage', (await until(() => D.night.state === 'garage')) && (await back()))
    ok(
      'the old one is on the shelf, with its number',
      await has(() => {
        const s = JSON.parse(localStorage.getItem('night-tape.shelf'))
        return (
          s.length === 3 &&
          s[2].no === 3 &&
          s[2].marks.length === 12 &&
          !D.sim.tape.marks.length &&
          !localStorage.getItem('night-tape.tape')
        )
      }),
    )
    await press(8)
    ok('the next one is empty, and says so', (await out()) && /No\. 4 .*Nothing on it yet/.test(await said()), await said())
    await press(0)
    ok('✕ in the garage: back in, and still there', (await state()) === 'garage' && (await back()))
    await p.setViewportSize({ width: 600, height: 900 })
    await press(8)
    ok('in an upright window it is printed for that', (await out()) && (await has(() => D.papers.tall && D.dash.pages > 0)))
    await p.setViewportSize({ width: 1200, height: 675 })
    ok('and printed again if the window changes', await until(() => !D.papers.tall))
    // ---- with keys and a mouse
    await fresh()
    await p.keyboard.press('t')
    ok('T: the tape', (await out()) && /^Q No\. 3 E Enter Put it back N Start a new tape/.test(await said()), await said())
    await p.keyboard.press('ArrowRight')
    await wait(60)
    ok('an arrow turns the card over', (await reel()) === '3/1')
    await p.keyboard.press('Escape')
    ok('Esc: back in, and on', (await until(() => D.night.state === 'drive')) && (await back()))
    await p.keyboard.press('Escape')
    await wait(1500)
    await p.mouse.click(...(await found('eject')))
    await out()
    await wait(1200)
    await p.mouse.click(...(await found('more')))
    await wait(500)
    ok('a click on its right half turns the card', (await reel()) === '3/1')
    await p.mouse.wheel(0, -120)
    await wait(500)
    ok('and the wheel turns it back', (await reel()) === '3/0')
    await p.mouse.move(...(await found('tape')))
    await wait(60)
    ok('over the tape the arrow is a hand', await has(() => document.querySelector('#stage').style.cursor === 'pointer'))
    await p.mouse.click(...(await found('tape')))
    ok('a click on the tape: back in, and still held', (await back()) && (await state()) === 'held')
    // ---- on a phone held upright
    await p.setViewportSize({ width: 390, height: 844 })
    await fresh('#n=2')
    const swipe = async (from, to) => {
      await touch('touchStart', [from, 560])
      for (let i = 1; i < 5; i++) await touch('touchMove', [from + ((to - from) * i) / 4, 560])
      await touch('touchEnd')
      await wait(500)
    }
    await wait(400)
    await tap(await found('eject'))
    ok('a tap on the button: the tape', await out())
    await found('tape')
    await wait(1500)
    ok('and what to do with a finger', /^◀ No\. 3 ▶ Tap the tape to put it back in/.test(await said()), await said())
    const large = await S(() => {
      const b = [1, 0, 1, 0]
      for (let y = 0; y < 1; y += 0.01)
        for (let x = 0; x < 1; x += 0.01)
          if (D.dash.pick(D.rec.ray(x, y, D.sim.fov)).thing === 'tape')
            Object.assign(b, [Math.min(b[0], x), Math.max(b[1], x), Math.min(b[2], y), Math.max(b[3], y)])
      return [Math.round((b[1] - b[0]) * innerWidth), Math.round((b[3] - b[2]) * innerHeight)]
    })
    ok('the tape is large enough for one', large[0] > 90 && large[1] > 60, large.join(' x '))
    await swipe(300, 120)
    ok('a swipe turns the card', (await reel()) === '3/1')
    await swipe(120, 300)
    await swipe(120, 300)
    ok(
      'and another way leads to the tape before',
      (await reel()) === '2/0' && /Tap the tape to go back to No\.\s3/.test(await said()),
      await said(),
    )
    await tap(await found('tape'))
    await wait(500)
    ok("a tap on it: tonight's again", (await reel()) === '3/0')
    await tap([30, 800])
    ok('a tap beside it all: back in', (await back()) && (await state()) === 'garage')
    // ---- for people who have asked their system for less movement
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await fresh('#n=2')
    await S(() => D.dash.press('eject'))
    await wait(60)
    ok('with less movement it is simply there', await has(() => D.papers.p === 1 && D.papers.tape.q === 1))
    await S(() => D.dash.fresh())
    ok('and a new one as well', await until(() => D.dash.sheet === null && D.papers.tape.q === 0 && !D.sim.tape.marks.length, 3000))
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    await p.setViewportSize({ width: 1200, height: 675 })
  },
  // ---- in town: somebody comes to the window with a sheet, and it is filled in with a controller, with keys, with a mouse, and with a finger
  async town() {
    const stop = (name) =>
        S((name) => {
          const { sim, net, night } = D,
            q = net.street.city.shops.find((x) => x.name === name)
          night.road({ S: net.street.from + (q.from + q.to) / 2, d: -8 })
          Object.assign(sim.me, { d: -8, v: 0, psi: 0 })
          sim.drive.roll_at(0)
          sim.auto = false
          sim.idle = 0
        }, name),
      there = () => until(() => D.dash.sheet === 'order' && D.papers.p === 1, 40000),
      row = () => S(() => D.dash.order?.row),
      fitted = (slot) => S((slot) => D.book.fitted[slot], slot),
      done = () => until(() => !D.sim.city.busy && !D.sim.city.quick && D.sim.city.deal?.step !== 'works', 30000)
    await load('', '#n=2&road')
    // ---- a controller
    await stop('tyres')
    await push(7, 0.01)
    ok('somebody comes, and the sheet is held up', await there())
    ok('it says what to do with it', /Choose.*Not today.*Tyres: KAZE Touring/s.test(await said()), await said())
    ok('the engine is off, and the world goes on', await has(() => D.sim.engine === 0 && D.rec.still === 0 && D.night.easy))
    await press(5)
    ok('R1: another one', await has(() => D.dash.order.changes.parts.tyres === 'tyres.rs'))
    await press(13)
    ok('cross down: the next line', (await row()) === 1)
    await press(14)
    ok('cross to the left: the last of them', await has(() => D.dash.order.changes.parts.wheels === 'wheels.dish'))
    await press(15)
    for (let i = 0; i < 6; i++) await press(13)
    ok('down to the box', (await row()) === 4 && /Hand it over/.test(await said()), await said())
    const from = await later()
    await press(0)
    ok('✕: handed over, and they begin', (await taken()) === null && (await until(() => !!D.sim.city.busy, 3000)))
    ok('and it is done', (await done()) && (await fitted('tyres')) === 'tyres.rs' && (await fitted('wheels')) === 'wheels.old')
    ok('the clock has moved on', (await later()) > from + 25 * 60)
    ok('it drives on them', await has(() => D.sim.drive.car.grip > 1.0 && localStorage.getItem('night-tape.car').includes('tyres.rs')))
    await push(7, 0.7)
    ok('R2: and off', await until(() => !D.sim.city.rest && D.sim.engine === 1 && D.sim.me.v > 1, 12000))
    await push(7, 0)
    // ---- keys
    await stop('gas')
    await p.keyboard.press('c')
    ok('the petrol station has a sheet as well', await there())
    await p.keyboard.press('Enter')
    ok('Enter: ticked', await has(() => D.dash.order.changes.jobs.join() === 'fill'))
    await p.keyboard.press('Enter')
    ok('and again: not', await has(() => D.dash.order.empty))
    await p.keyboard.press('Escape')
    ok(
      'Esc: handed back as it was',
      (await taken()) === null && (await state()) === 'drive' && (await until(() => D.sim.city.deal?.step !== 'sheet', 3000)),
    )
    // ---- a mouse
    await stop('body')
    await p.mouse.move(600, 300)
    ok('at the body shop', await there())
    await wait(1800)
    const more = await found('row0.more')
    await p.mouse.click(...more)
    ok('a click beside a line: the next colour', await has(() => D.dash.order.changes.parts.paint === 'paint.white'))
    await p.mouse.click(...(await found('hand')))
    ok(
      'a click on the box: painted',
      (await until(() => !!D.sim.city.busy, 3000)) && (await done()) && (await fitted('paint')) === 'paint.white',
    )
    ok('and one can see it', await has(() => D.sim.me.col[0] > 0.6))
    // ---- and a finger, on a phone held upright
    await p.setViewportSize({ width: 390, height: 844 })
    await load('', '#n=2&road')
    ok('tomorrow it still has them on', (await fitted('tyres')) === 'tyres.rs' && (await has(() => D.sim.drive.car.grip > 1.0)))
    await stop('store')
    await tap([200, 200])
    await stop('store')
    ok('upright: a sheet for a finger', await there())
    await wait(1800)
    ok('with other words on it', /Tap what you would like/.test(await said()), await said())
    await tap(await found('row0'))
    ok('a tap: ticked', await has(() => D.dash.order.changes.jobs.join() === 'coffee'))
    await tap(await found('hand'))
    ok('a tap on the box: there is a can on the dashboard', (await done()) && (await until(() => D.sim.lot.can === 1, 12000)))
    // ---- and up in the mountains a thumb that just lies there takes a hairpin as well
    await S(() => {
      const { sim, net, night } = D
      night.road({ S: net.roads.find((r) => r.name === 'hakone').from + 3390 })
      for (const c of sim.cars) if (c !== sim.me) Object.assign(c, { off: true, again: sim.t + 90 })
      window.hit = 0
      const bang = sim.bang.bind(sim)
      sim.bang = (k, what) => (window.hit++, bang(k, what))
    })
    await touch('touchStart', [90, 560])
    const round = await until(() => D.sim.me.s - D.net.road(D.sim.me.s).from > 3540, 40000)
    ok(
      'a thumb that just lies there gets round a hairpin',
      round && (await has(() => !window.hit && !D.sim.auto)),
      await S(() => [window.hit, D.sim.me.v]),
    )
    await touch('touchEnd')
    await p.setViewportSize({ width: 1200, height: 675 })
  },
  async kept() {
    // ---- the first night: what is only looked at is not kept, and what is played is
    await put({})
    await load()
    await wait(100)
    await S(() => D.dash.press('book'))
    ok('nothing is kept of somebody who only looks', same(await closing(), {}))
    await press(1)
    await press(1)
    ok('off', await off())
    ok('and nothing yet of somebody who has only just left', same(await S(() => ({ ...localStorage })), {}))
    await S(() => {
      const { dash, night, sim, net, book } = D
      dash.press('cam')
      dash.turn(-3, false, 'sound')
      dash.turn(-1, false, 'sky')
      night.road({ S: net.roads.find((r) => r.name === 'hakone').from + 3000, clock: 36000 })
      sim.tape.m = 6400
      sim.tape.t = 420
      book.km = 6.4
    })
    await moment()
    const now = await S(() => ({ ...localStorage })),
      tape = JSON.parse(now['night-tape.tape'])
    ok(
      'what is worth remembering is kept at once',
      tape.tape.n === 1 &&
        tape.tape.marks[0].id === 'summit.one' &&
        tape.road === 'hakone' &&
        'pass' in JSON.parse(now['night-tape.car']).stamps,
      now['night-tape.tape'],
    )
    await S(() => D.book.fit({ parts: { tyres: 'tyres.rs' }, jobs: [] }))
    ok('and so is what was put on the car', await has(() => JSON.parse(localStorage['night-tape.car']).fitted.tyres === 'tyres.rs'))
    const at = await S(() => [D.sim.me.s, D.sim.t + D.sim.hour]),
      first = await left()
    // ---- the page was closed without a word. The next day
    const goes_on = (a) => {
      const { sim, night, dash, book } = D
      return (
        Math.abs(night.from.S - a[0]) < 30 &&
        Math.abs(night.from.clock - a[1]) < 5 &&
        sim.tape.n === 1 &&
        Math.abs(sim.tape.m - 6400) < 60 &&
        book.fitted.tyres === 'tyres.rs' &&
        sim.drive.car.grip > 1 &&
        dash.set.sky === 'dry' &&
        sim.weather.mode === 'dry'
      )
    }
    await load()
    ok('the next day it goes on from there', await S(goes_on, at), await S(() => JSON.stringify([D.night.from, D.sim.tape.m, D.dash.set])))
    ok('with the dashboard as it was', await has(() => D.dash.set.cam === 'film' && D.dash.set.sound === 4))
    await wait(300)
    await closing()
    ok('whoever only looks in leaves it as it was', same(await left(), first))
    // ---- another device: it has what hub:saves names, and nothing else
    await put(only(first))
    await load()
    ok('on another device it goes on from the same place', await S(goes_on, at), await S(() => JSON.stringify([D.night.from, D.dash.set])))
    ok('and the dashboard is the one of that device', await has(() => D.dash.set.cam === 'tape' && D.dash.set.sound === 7))
    await S(() => D.dash.turn(1, false, 'sky'))
    ok(
      'the weather is chosen for all of them, even before one drives off',
      await has(() => D.dash.set.sky === 'change' && JSON.parse(localStorage['night-tape.car']).night.sky === 'change'),
    )
    ok('and off', await off())
    const next = JSON.parse((await S(() => ({ ...localStorage })))['night-tape.tape'])
    ok('with the same tape', next.no === 1 && next.tape.n === 1 && next.road === 'hakone', JSON.stringify(next))
    // ---- a new one: the old one goes on the shelf, and out of the camera only after that
    await press(8)
    await until(() => D.dash.sheet === 'card' && D.papers.p === 1)
    await press(3)
    ok(
      'a new tape: the old one is on the shelf',
      await until(() => !localStorage['night-tape.tape'] && JSON.parse(localStorage['night-tape.shelf'])[0].no === 1, 4000),
    )
    await put({ ...only(first), 'night-tape.shelf': (await left())['night-tape.shelf'] })
    await load()
    ok(
      'if the page was gone in between, it is not there twice',
      await has(
        () =>
          !D.sim.tape.m &&
          D.dash.hooks
            .tapes()
            .list.map((q) => q.no)
            .join() === '1,2,2',
      ),
      await S(() =>
        D.dash.hooks
          .tapes()
          .list.map((q) => q.no)
          .join(),
      ),
    )
    // ---- a tape that is full is over
    await put({ ...first, 'night-tape.tape': first['night-tape.tape'].replace(/"t":\d+/, '"t":7300') })
    await load()
    ok(
      'nobody goes on with a tape that is full',
      await has(
        () =>
          !D.sim.tape.m &&
          D.night.from.clock === 0 &&
          D.dash.hooks
            .tapes()
            .list.map((q) => q.no)
            .join() === '1,2,2',
      ),
    )
    const before = await closing()
    ok(
      'and that is not written down yet',
      JSON.parse(before['night-tape.tape']).tape.t >= 7300 && !before['night-tape.shelf'],
      JSON.stringify(only(before)).slice(0, 700),
    )
    await off()
    const after = await left()
    ok('until somebody plays', !after['night-tape.tape'] && JSON.parse(after['night-tape.shelf']).length === 1)
    await put({})
  },
  async lost() {
    // ---- nothing of what is there can be read
    const x = Object.fromEntries(KEYS.map((k) => [k, 'x']))
    await put(x)
    await load()
    await wait(100)
    ok('it opens all the same', (await state()) === 'garage' && /Turn the key/.test(await said()), await said())
    await press(0)
    ok(
      'the key: first there is a question',
      (await state()) === 'garage' &&
        /can't be read any more: your car, .*, the earlier tapes, and the tape in the camera ✕ Start that part over ○ Leave/.test(
          await said(),
        ),
      await said(),
    )
    await press(5)
    await press(9)
    ok('R1 and Options are no answer', (await state()) === 'garage' && /Start that part over/.test(await said()), await said())
    await press(1)
    ok('○: it stays as it is', /Turn the key/.test(await said()), await said())
    await p.keyboard.press('Enter')
    await wait(60)
    ok('Enter: the same question', /Enter Start that part over Esc Leave/.test(await said()), await said())
    await p.keyboard.press('ArrowDown')
    await S(() => D.dash.focus('key'))
    await wait(60)
    ok('somewhere else with the hand: no', /Turn the key/.test(await said()), await said())
    await tap(await found('key'))
    ok('a finger on the key: the question', /Tap the key to start that part over/.test(await said()), await said())
    await tap([200, 60])
    ok('beside it: no', /Tap the key to drive off/.test(await said()), await said())
    ok('and all of it is still there', same(await closing(), x))
    await tap(await found('key'))
    await tap(await found('key'))
    ok('on the key twice: yes', (await state()) === 'start', await state())
    ok('then it goes', same(await S(() => ({ ...localStorage })), {}))
    ok('and off', await off())
    await S(() => {
      D.sim.tape.m = 900
      D.book.km = 0.9
    })
    await moment('sea')
    const good = await left()
    ok(
      'what is kept from then on is good again',
      [KEYS[0], KEYS[2]].every((k) => JSON.parse(good[k]).v),
      JSON.stringify(only(good)),
    )
    // ---- one of them is from a newer build
    const newer = { [KEYS[0]]: good[KEYS[0]], [KEYS[2]]: JSON.stringify({ v: 99, reel: [1, 2, 3] }) }
    await put(newer)
    await load()
    await press(0)
    ok(
      'something from a newer build: the question says so',
      /comes from a newer version of the game: the tape in the camera\. Loading the page again/.test(await said()),
      await said(),
    )
    ok('and the rest is there', await has(() => D.book.km > 0.8 && 'sea' in D.book.stamps))
    await S(() => D.dash.press('map'))
    await until(() => D.papers.p === 1)
    await S(() => D.dash.press('bay'))
    ok('it is asked on the way to a place as well', await until(() => D.dash.sheet === null && D.dash.asks !== null, 4000))
    ok('and stays', same(await left(), newer))
    // ---- a storage with no room in it
    await put({})
    await load()
    await S(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('Full', 'QuotaExceededError')
      }
    })
    ok('no room for it: off', await off())
    await S(() => {
      D.sim.tape.m = 6400
      D.book.km = 6.4
      D.dash.turn(1, true, 'cam')
    })
    await moment()
    await wait(200)
    ok('and nobody notices', (await state()) === 'drive' && (await has(() => D.sim.tape.n === 1 && !D.dash.asks)))
    await put({})
  },
  async older() {
    // ---- what earlier builds have kept, written by themselves (tools/saves.mjs)
    const dir = new URL('saves/', import.meta.url)
    for (const file of fs.readdirSync(dir).sort()) {
      const { left: where, kept } = JSON.parse(fs.readFileSync(new URL(file, dir), 'utf8')),
        had = kept[KEYS[2]] && JSON.parse(kept[KEYS[2]]),
        car = kept[KEYS[0]] && JSON.parse(kept[KEYS[0]]),
        tapes = JSON.parse(kept[KEYS[1]] || '[]').length
      await put(kept)
      await load()
      const there = () =>
          S(() => {
            const r = D.net.road(D.night.from.S)
            return {
              ...{ road: r.name, at: D.night.from.S - r.from, clock: D.night.from.clock, m: D.sim.tape.m, n: D.sim.tape.n },
              ...{ tapes: D.dash.hooks.tapes().list.length, tyres: D.book.fitted.tyres, stamps: Object.keys(D.book.stamps).length },
            }
          }),
        // (whoever doesn't wait for the tape to be wound on begins some hundred metres before that)
        right = (q, far) =>
          q.tapes === tapes + 2 &&
          (had
            ? q.road === where[0] && Math.abs(q.at - where[1]) < far && Math.abs(q.clock - had.clock) < 9 && Math.abs(q.m - had.tape.m) < 60
            : !q.m) &&
          (!had || q.n >= had.tape.marks.length) &&
          (!car || (q.tyres === car.fitted.tyres && q.stamps >= Object.keys(car.stamps).length)),
        a = await there()
      ok(`${file}: it goes on from there`, right(a, 1), JSON.stringify(a))
      const as_it_was = same(await closing(), kept),
        drove = await off(),
        now = await left()
      await load()
      const b = await there()
      ok(
        `${file}: and once more, now that this build has kept it`,
        as_it_was && drove && right(b, 500) && [KEYS[0], KEYS[2]].every((k) => !kept[k] || JSON.parse(now[k]).v > 1),
        JSON.stringify([as_it_was, drove, b]),
      )
    }
    await put({})
  },
  async words() {
    // ---- nobody there: the tape plays by itself, until somebody is
    await load()
    ok('ten seconds with nobody there: it plays by itself', await until(() => D.demo.on, 25000))
    ok('and says how to begin', /Press any/.test(await said()), await said())
    for (const [what, f] of [
      ['a key', () => p.keyboard.press('Enter')],
      ['a button', () => press(0)],
      ['Options', () => press(9)],
      ['Create', () => press(8)],
      ['a stick', () => stick(0, 0.9, 0, 0)],
      ['the right stick', () => stick(0, 0, 0.8, 0)],
      ['the mouse', () => p.mouse.move(500 + Math.random() * 200, 300, { steps: 3 })],
      ['a click', () => p.mouse.click(640, 340)],
      ['the wheel', () => p.mouse.wheel(0, 120)],
      [
        'a finger',
        async () => {
          await touch('touchStart', [400, 300])
          await touch('touchEnd')
        },
      ],
    ]) {
      await S(() => D.demo.loop())
      await wait(120)
      const on = await has(() => D.demo.on && D.night.state === 'drive')
      await f()
      const over = await until(() => !D.demo.on, 4000)
      await wait(120)
      ok(`${what} ends it, and nothing else`, on && over && (await state()) === 'garage' && (await taken()) === null, await state())
      await stick(0, 0, 0, 0)
      await wait(60)
    }
    ok(
      'it leaves nothing behind',
      await has(() => !D.sim.tape.marks.length && !localStorage.getItem('night-tape.tape') && D.dash.set.cam === 'tape'),
    )
    ok(
      'a film crew gets one scene at a time',
      await S(async () => {
        const { clips, play } = window.attract,
          one = play(clips[2])
        await new Promise((done) => setTimeout(done, 200))
        const on = D.demo.name === clips[2],
          two = play(clips[1])
        await one // the first one is over when the second one begins
        dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }))
        await two
        return on && clips.length > 9 && !D.demo.on
      }),
    )
    // ---- the words, in languages that only exist to find mistakes
    for (const [lang, right] of [
      ['en-XA', /^\[.*\]$/su],
      ['zh-XC', /\p{Script=Han}/u],
      ['ar-XB', /\p{Script=Arabic}/u],
    ]) {
      await load('?lang=' + lang, '#n=2&road')
      const seen = await S(() => {
        const T = D.sim.tape,
          texts = []
        for (const [k, o] of [
          ['pass', { n: 1, who: 'taxi' }],
          ['slide', { n: 4 }],
          ['knock', { who: 'truck' }],
        ]) {
          T.last = {}
          T.waiting = null
          T.mark(k, 0.5, o)
          T.write(T.waiting)
        }
        dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT' }))
        const c = D.dash.said,
          way = D.papers.side < 0 ? 'rtl' : 'ltr' // on which side of the picture a paper is held
        for (const s of [
          c.no,
          c.far,
          c.word,
          c.none,
          ...c.roads.map((r) => r.own),
          ...c.marks.flatMap((m) => [m.at, m.text]),
          ...c.tally.map((q) => q[0]),
        ])
          if (s) texts.push([way, s])
        // (without the buttons that stand before the words)
        texts.push(...D.dash.words().map((l) => [way, l.text.replace(/\u0001[^\u0002]*\u0002/g, '').trim()]))
        dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
        D.dash.press('book')
        for (const q of D.dash.sheets) texts.push(...[q.title, ...(q.rows || []).map((r) => r[1]), ...(q.notes || [])].map((s) => [way, s]))
        D.dash.press('map')
        texts.push(...D.dash.words().map((l) => [way, l.text]))
        return texts
      })
      const odd = seen.filter(([dir, s]) => !right.test(s) || dir !== (lang === 'ar-XB' ? 'rtl' : 'ltr'))
      ok(`every word comes from the list (${lang})`, seen.length > 20 && !odd.length, JSON.stringify(odd.slice(0, 4)))
    }
    await load('?lang=pt-PT', '#n=2')
    ok('a neighbouring language is good enough', await has(() => document.documentElement.lang === 'pt-BR'))
  },
}
await parts[part]()
const loudErrors = [...errors].filter((e) => !/AudioContext/.test(e)) // browsers complain about sound before the first touch
ok('nothing in the console', !loudErrors.length, loudErrors.join(' | '))
clearTimeout(giveUp)
console.log(bad ? `✗ controls, ${part}: ${bad} of ${good + bad} went wrong` : `✓ controls, ${part}: ${good}`)
await browser.close()
process.exit(bad ? 1 : 0)
