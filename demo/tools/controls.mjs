// Tries every control in the built page, with a stand-in controller, real keys, a mouse and fingers: node tools/controls.mjs
// Nothing is drawn for it, so it needs no graphics card. It also takes the tape out, and looks at the words in three test languages.
import { open } from './browser.mjs'
const FILE = new URL('../night-tape.html', import.meta.url).href,
  giveUp = setTimeout(() => {
    console.log('✗ controls: gave up after three minutes')
    process.exit(2)
  }, 180000)
const { browser, page: p, errors } = await open(FILE + '#hold&n=2', { width: 1200, height: 675 })
let bad = 0,
  good = 0
const ok = (what, right, more = '') => {
  if (right) good++
  else {
    bad++
    console.log('✗ controls: ' + what, more)
  }
}
await p.addInitScript(() => {
  window.felt = []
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
  hidden = (id) => S((id) => document.querySelector(id).hidden, id),
  has = (f) => S(f)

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
ok('the cross gets everywhere', all.length === 15, all.join(' '))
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
await S(() => D.dash.focus('gears'))
await press(0)
ok('✕ on the lever: manual', await has(() => D.dash.set.gears === 'hand' && !D.sim.drive.auto))
await press(0)
await S(() => D.dash.focus('book'))
await press(0)
ok('the book opens', !(await hidden('#book')) && (await has(() => document.querySelectorAll('#rows li').length > 10)))
await press(1, 150)
ok('○: and closes', await hidden('#book'))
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
await press(1)
ok('○: and on', (await state()) === 'drive')
await push(8, 1)
await wait(40)
await push(9, 1)
await wait(150)
await push(8, 0)
await push(9, 0)
await wait(100)
ok('Create and Options together belong to the hub', (await state()) === 'drive' && (await hidden('#tape')))
await S(() => {
  D.sim.tape.mark('slide', 1, { n: 4 })
  D.sim.tape.write(D.sim.tape.waiting)
})
await press(8, 150)
ok(
  'Create: the tape comes out, with something on it',
  !(await hidden('#tape')) &&
    (await has(() => document.querySelectorAll('#list li').length > 0 && document.querySelector('#word').textContent.length > 5)),
)
ok('its buttons say which button', await has(() => document.querySelector('#in kbd').textContent === '✕'))
await press(0, 150)
ok('✕: back in, and on', (await state()) === 'drive' && (await hidden('#tape')))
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
// ---- a mouse. spot() looks for a thing in the picture, as a player would.
const spot = (n) =>
  S((n) => {
    for (let y = 0.02; y < 1; y += 0.02)
      for (let x = 0.02; x < 1; x += 0.0125) {
        const under = (x, y) => D.dash.pick(D.rec.ray(x, y, D.sim.fov)).thing === n
        if (!under(x, y)) continue
        const mid = Array.from({ length: 40 }, (_, k) => x + k * 0.004).filter((x) => under(x, y + 0.012))
        return [(mid.length ? (mid[0] + mid.at(-1)) / 2 : x) * innerWidth, (y + 0.012) * innerHeight]
      }
    return null
  }, n)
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
for (const n of ['key', 'music', 'lang', 'eject', 'cam', 'sound', 'shake', 'help', 'buzz', 'view', 'full', 'book', 'sky', 'wipe'])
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
await p.mouse.click(...(await spot('eject')))
await wait(150)
ok('eject: the card', !(await hidden('#tape')))
await p.click('#new')
await wait(200)
ok('a new tape: the garage again', (await state()) === 'garage')
await p.mouse.click(...(await spot('key')))
await wait(100)
ok('a click on the key: off it goes', (await state()) === 'start')
await p.keyboard.press('Enter')
await until(() => D.night.state === 'drive')
// ---- fingers
const cdp = await p.context().newCDPSession(p),
  touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) })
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
await touch('touchStart', [300, 640])
await wait(30)
await touch('touchEnd')
await wait(700)
ok('a tap on the dashboard: held', (await state()) === 'held' && (await said()).includes('Tap'), await said())
await touch('touchStart', await spot('key'))
await wait(30)
await touch('touchEnd')
await wait(100)
ok('a tap on the key: on', (await state()) === 'drive')
ok('what is set is kept', await has(() => JSON.parse(localStorage.getItem('night-tape.set')).cam === 'tape'))
// ---- another night, with what was set in the last one, on a computer that asks for less movement
await S(() => {
  if (D.sim.drive.auto) D.dash.press('gears')
})
await p.emulateMedia({ reducedMotion: 'reduce' })
await load()
ok('the gearbox is still by hand', await has(() => !D.sim.drive.auto && D.dash.set.gears === 'hand'))
await p.keyboard.press('Enter')
await wait(60)
await p.keyboard.press('Enter')
await wait(60)
ok('no winding on: a cut', (await state()) === 'drive' && (await has(() => D.sim.auto && D.clock().getMinutes() === 47)), await state())
await p.emulateMedia({ reducedMotion: 'no-preference' })
await S(() => localStorage.clear())
// ---- at the parking area: stand still, let the night go by, and drive on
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
  [5000, 'back again: the same tape, and the same night', () => D.night.from.clock > 4900 && D.sim.tape.m > 6000 && D.sim.lot.can === 1],
  [
    9900,
    'back again after a morning: the tape is on the shelf, and it is another night',
    () =>
      D.night.from.clock === 0 &&
      D.sim.day === 0 &&
      !D.sim.tape.m &&
      !D.sim.lot.can &&
      !localStorage.getItem('night-tape.tape') &&
      JSON.parse(localStorage.getItem('night-tape.shelf')).at(-1).km > 6,
  ],
]) {
  await S((clock) => {
    D.night.road({ S: D.net.roads[1].from + 900, clock })
    D.sim.tape.m = 6500
    D.sim.lot.can = 1
  }, clock)
  await wait(100)
  await load()
  ok(what, await has(right), await S(() => `${Math.round(D.night.from.clock)}, ${Math.round(D.sim.tape.m)} m`))
}
await S(() => localStorage.clear())
await load('', '#n=2&road')
// ---- the map in the book: pick a place, and be there
await S(() => {
  D.night.road()
  D.dash.press('book')
})
await wait(80)
await press(15)
await press(15)
ok('the cross goes from sign to sign', await has(() => document.activeElement === document.querySelectorAll('#chart .sign')[1]))
await press(0, 100)
ok(
  '✕ on a sign: the tape is wound on to there',
  (await state()) === 'wind' && (await hidden('#book')) && (await has(() => D.net.road(D.night.from.S).name === 'bay')),
)
// ---- an hour north: the last sign is the circuit's, and in the pits there it goes as at the parking area
await load('', '#n=2&road')
{
  const from = await later()
  await S(() => D.dash.press('book'))
  await wait(80)
  await press(14)
  await press(14)
  ok('to the left of the first sign is the last one, the circuit', await has(() => /紫峰/.test(document.activeElement.textContent)))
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
  ok(`${what} ends it, and nothing else`, on && over && (await state()) === 'garage' && (await hidden('#tape')), await state())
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
      texts = [],
      all = (where) => {
        for (const e of document.querySelectorAll(where))
          if (e.textContent.trim()) texts.push([e.dir || e.closest('[dir]')?.dir, e.textContent.trim()])
      }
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
    all('#way small, #list li > span > small, #word, .do span')
    texts.push(...[...document.querySelectorAll('#list li > span')].map((e) => [e.closest('[dir]').dir, e.firstChild.textContent]))
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
    D.dash.press('book')
    all('#rows li > :last-child, #notes p, #how, #shut span, #map h1, #map .far, .sign small')
    return texts
  })
  const odd = seen.filter(([dir, s]) => !right.test(s) || dir !== (lang === 'ar-XB' ? 'rtl' : 'ltr'))
  ok(`every word comes from the list (${lang})`, seen.length > 20 && !odd.length, JSON.stringify(odd.slice(0, 4)))
}
await load('?lang=pt-PT', '#n=2')
ok('a neighbouring language is good enough', await has(() => document.documentElement.lang === 'pt-BR'))
const loudErrors = [...errors].filter((e) => !/AudioContext/.test(e)) // browsers complain about sound before the first touch
ok('nothing in the console', !loudErrors.length, loudErrors.join(' | '))
clearTimeout(giveUp)
console.log(bad ? `✗ controls: ${bad} of ${good + bad} went wrong` : `✓ controls: all ${good} do what they should`)
await browser.close()
process.exit(bad ? 1 : 0)
