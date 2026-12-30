import { curve } from './shapes.js'

// How your car drives. 1,360 kilos stand on four patches of rubber, and everything you ask of the car has to go through them.
// Each tyre has only so much grip, and it shares it: what goes into braking or pushing is gone for turning. The weight moves
// about while you drive, on to the outer wheels in a bend, forwards when you brake, and takes the grip along with it.
// x is ahead, y to the right, and turning to the right counts as positive. Metres, seconds, kilos, newtons, radians.
export const CAR = {
  mass: 1360,
  swing: 2150, // how hard it is to turn round its own middle
  nose: 1.24, // from the middle of the weight to the front axle, and to the rear one
  tail: 1.38,
  track: 1.47,
  high: 0.49, // how high the weight sits
  wheel: 0.315,
  spin: 1.3, // of one wheel
  grip: 1.06, // on dry asphalt, under a quarter of the car
  slide: 1.4, // how much of it is left once a tyre lets go: 1 all, 2 none
  best: [0.1, 0.135], // the slip a tyre pulls hardest at: along (a share of its speed), and across (radians)
  stiff: 0.57, // the front's share of the body's stiffness in roll: more makes the front let go first
  gears: [3.32, 1.9, 1.31, 1.0, 0.76],
  back: 3.4,
  final: 3.9,
  flywheel: 0.22,
  drag: 0.39,
  lift: [0.05, -0.05], // the air takes a little weight off the front, and the wing puts some on the rear
  brake: [2750, 1560], // per axle, all the way down
  // What a garage can change besides (parts.js), and what it is as long as nobody has.
  sway: 0.0062, // how far the body leans, for every m/s2 to the side, and how quickly
  firm: 10.4,
  wet: 0.32, // how much of the grip a wet road takes away
  breath: 1, // what the engine gives by itself and with the turbo, as a share of the curves below
  boost: 1,
  late: 0, // by how many turns a minute the turbo wakes up later, and how much more slowly it does
  lag: 1,
  red: 7900, // where the engine is held back
  shift: 0.24, // how long a change of gear takes
  lock: 1, // how much the rear wheels are tied to each other
}
// How it feels, as a driver would put it.
export const FEEL = {
  turn: [1.72, 1.12], // how much of the stick's way it takes to have all that the tyres can do, and how gently it begins
  // How much the wheels are turned against a tail that comes round, for every radian, and against turning too fast, for every radian a
  // second: with help, and without.
  help: [0.6, 0.17],
  alone: [0.8, 0.03],
  over: 1.2, // without help more can be asked for than there is
  tap: [3.2, 2.2], // how fast a key gets to all of it, by the second, and how much slower at speed, where a tap is a nudge
  // On the expressway a key gets there sooner, because there is only a lane to move in, and there are walls: so what is limited is how fast one
  // can cross the road, in metres a second, and how far askew one can get at all. Slowly one may wag about as much as one likes.
  dart: [7.5, 3.4],
  cross: [7.6, 0.62],
  // And a key is all or nothing. At a hundred and fifty nobody means all of it, so from a certain speed on it asks for less: how much less, from
  // where on, and over how many metres a second that comes in.
  calm: [0.5, 24, 16],
  slip: [2.8, 0.03, 11], // with help: how much the rear wheels may spin, from how far askew on it gets less, and how much less
  press: [0.3, 1], // and how much of the brakes is kept back in a bend, in front and behind
}
const G = 9.81,
  RPM = 60 / (2 * Math.PI),
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  // a straight six of the time, at full throttle: what it gives by itself, and what the turbo adds once it is awake
  pull = curve([
    [600, 90],
    [2000, 172],
    [3500, 204],
    [5000, 214],
    [6500, 190],
    [7600, 152],
    [8300, 80],
  ]),
  boost = curve([
    [1500, 0],
    [2600, 45],
    [3800, 142],
    [5400, 166],
    [6800, 134],
    [7900, 80],
  ]),
  // how a tyre answers to slip: up to its best at 1, and then less and less
  B = Math.tan(Math.PI / (2 * CAR.slide)),
  bite = (s) => Math.sin(CAR.slide * Math.atan(B * s)),
  // and the other way round: how much slip it takes for a share of all it can do
  slip_for = (f) => Math.tan(Math.asin(clamp(f, -0.95, 0.95)) / CAR.slide) / B

export class Drive {
  constructor(car = CAR) {
    this.car = car // what it is made of
    const L = CAR.nose + CAR.tail
    this.u = 0 // speed ahead, and to the right
    this.w = 0
    this.r = 0 // how fast it turns
    this.wheel = 0 // the angle of the front wheels
    this.roll = this.rollv = 0 // the body on its springs: to the left in a right-hand bend, nose up when it pulls away
    this.pitch = this.pitchv = 0
    this.ax = this.ay = 0
    this.gear = 1
    this.rpm = 900
    this.boost = 0
    this.auto = true
    this.shifting = 0
    this.held = 0
    this.gas = this.foot = this.arm = 0
    this.wet = 1
    this.hold = 1 // how much grip there is under the wheels, all four together, where they aren't on asphalt
    this.quick = 1 // how quick the steering is set to be: less than 1 is calmer, more is sharper
    this.best = CAR.best
    this.on = [0, 1, 2, 3].map((i) => ({
      x: i < 2 ? CAR.nose : -CAR.tail,
      y: (i % 2 ? 0.5 : -0.5) * CAR.track,
      still: ((i < 2 ? CAR.tail : CAR.nose) / L) * car.mass * G * 0.5,
      load: 0,
      spin: 0,
      lean: 0, // the slip angle the rubber has got round to
      let: 1, // how much of the brake the ABS lets through
      slip: 0,
      push: 0,
    }))
    this.events = []
  }
  // it has been to a garage
  refit(car) {
    this.car = car
    const L = car.nose + car.tail
    this.best = car.best
    for (const [i, t] of this.on.entries()) t.still = ((i < 2 ? car.tail : car.nose) / L) * car.mass * G * 0.5
    this.gear = Math.min(this.gear, car.gears.length)
  }
  // rolling along at a steady speed
  roll_at(v) {
    Object.assign(this, { u: v, w: 0, r: 0, ax: 0, ay: 0, roll: 0, rollv: 0, pitch: 0, pitchv: 0, shifting: 0, wheel: 0 })
    Object.assign(this, { boost: 0, held: 0, gas: 0, foot: 0, arm: 0, ask: 0 }) // (whatever it did before is forgotten)
    for (const t of this.on) Object.assign(t, { spin: v / CAR.wheel, lean: 0, let: 1 })
    this.gear = 1
    while (this.gear < this.car.gears.length && this.turns() > 3400) this.gear++
    this.rpm = Math.max(900, this.turns())
  }
  ratio(gear = this.gear) {
    const { back, gears, final } = this.car
    return gear < 0 ? -back * final : gears[gear - 1] * final
  }
  // how hard it could pull now with the gas all the way down, and how hard air, tyres and the hill hold it back
  get reach() {
    return ((this.breathes(this.rpm) + this.boost * this.blows(this.rpm)) * this.ratio() * 0.88) / CAR.wheel / this.car.mass
  }
  get held_back() {
    return (this.car.drag * this.u * this.u) / this.car.mass + 0.12 + G * Math.sin(this.slope || 0)
  }
  // what the engine gives by itself at so many turns a minute, and what the turbo can add, in newton metres
  breathes(rpm) {
    return pull(rpm) * this.car.breath
  }
  blows(rpm) {
    const { late, boost: more } = this.car
    return boost(rpm - late) * more
  }
  // what the engine turns at if the clutch is shut
  turns(gear = this.gear) {
    return ((this.on[2].spin + this.on[3].spin) / 2) * this.ratio(gear) * RPM
  }
  shift(to) {
    if (to === this.gear || to < -1 || to > this.car.gears.length || to === 0 || this.shifting > 0) return false
    if (to > 0 && this.turns(to) > this.car.red + 400) return false // it would take the engine apart
    this.events.push(to > this.gear ? 'up' : 'down')
    this.went = to - this.gear
    this.gear = to
    this.shifting = to < 0 || this.u < 2 ? 0.12 : this.car.shift
    this.held = 0
    return true
  }

  // I: gas and brake from 0 to 1, steer from -1 to 1 or `wheel`, an angle, shift +1 or -1, keys if there is no in-between,
  // and then `bend`, how hard the road pulls to the side here, and `askew`, how far the car points away from it.
  // road: bank and slope in radians, wet from 0 to 1, and more once there is so much of it that the tyres swim; and `under`, what each
  // wheel stands on, if that isn't a road everywhere (track.js): how much it holds, and how much it holds back
  step(dt, I, road) {
    const n = Math.max(1, Math.round(dt * 480)),
      h = dt / n
    // your foot and hands take a moment. A key is either down or up, so the foot on it is a careful one.
    const soft = I.keys ? 5 : 16
    this.gas += clamp(I.gas - this.gas, -14 * dt, soft * dt)
    this.foot += clamp(I.brake - this.foot, -14 * dt, (I.keys ? 4.5 : 14) * dt)
    const s = clamp(I.steer, -1, 1)
    if (I.keys) {
      // at speed a tap is a nudge
      const fast = clamp((this.u - 8) / 17, 0, 1),
        [most, less] = I.bend === undefined ? FEEL.tap : FEEL.dart
      this.arm += clamp(s - this.arm, -dt, dt) * (s * this.arm < 0 || !s ? Math.max(6, most) : most - less * fast) * this.quick
    } else this.arm += (s - this.arm) * (1 - Math.exp(-11 * this.quick * dt))
    if (I.shift) {
      this.auto = false
      this.ask = I.shift
    }
    // asked for in the middle of another change, it comes right after
    if (this.ask && this.shifting <= 0) {
      this.shift(this.gear + this.ask === 0 ? this.gear + 2 * this.ask : this.gear + this.ask)
      this.ask = 0
    }
    this.slope = road.slope
    // How much of their grip a wet road leaves the tyres. At an easy pace they answer almost as they do when it is dry; they only
    // get to their best sooner, and past it sooner. That is what makes it treacherous.
    this.wet = 1 - this.car.wet * (road.wet || 0)
    this.best = this.wet === 1 ? this.car.best : this.car.best.map((b) => b * this.wet ** 0.7)
    this.hold = road.under ? road.under.reduce((n, [hold]) => n + hold / 4, 0) : 1
    this.box(dt, I)
    for (const t of this.on) t.slip = t.push = 0
    let ax = 0,
      ay = 0
    for (let k = 0; k < n; k++) {
      this.hands(h, I)
      this.turn(h, road, I)
      ax += this.ax / n
      ay += this.ay / n
    }
    this.felt = [ax, ay]
  }

  // The steering wheel. You don't set an angle with it, you say how hard you want to be pulled to the side: so far on the stick is so
  // much of what the tyres can do, at every speed and on every road. The front wheels are then turned as far as that takes. If the car
  // does something else, because its tail comes round or it swings past, they are turned a little less or the other way. That is what
  // the hands of a good driver do by themselves, and `help` says how good a driver it is.
  hands(h, I) {
    const u = Math.max(4, Math.abs(this.u)),
      { nose, tail } = this.car,
      L = nose + tail,
      s = this.arm,
      a = Math.abs(s),
      most = this.car.grip * this.wet * this.hold * G * (0.92 - 0.12 * (1 - this.wet)), // what the tyres can do all together, and a little in hand
      slow = clamp(1 - Math.abs(this.u) / 14, 0, 1) // at a walking pace the wheels simply go where you turn them
    let ask = Math.sign(s) * Math.min(I.help ? 1 : FEEL.over, FEEL.turn[0] * Math.sqrt(this.quick) * a ** FEEL.turn[1]) * most
    if (I.wheel !== undefined) {
      this.wheel += clamp(clamp(I.wheel, -0.6, 0.6) - this.wheel, -1.5 * h, 1.5 * h)
      return
    }
    if (I.bend !== undefined) {
      // Steering with keys all the way round a long bend is a chore, so on the expressway the car goes along with the road by itself. What you
      // do with the wheel comes on top of that, and it is the same hand as on the circuit: all the tyres can do, and at once. A key can only
      // say more, never enough: so once the car is far enough askew it asks for no more, and as soon as it is up the car straightens out.
      // It is the same tyres that do it: too fast is still too fast.
      const askew = I.askew || 0,
        far = Math.min(FEEL.cross[1], FEEL.cross[0] / u) * Math.min(1.25, this.quick),
        room = clamp((1 - (askew * Math.sign(s)) / far) / 0.4, 0, 1),
        back = clamp(this.u * askew * 3, -7.5, 7.5) * this.wet * clamp(1 - a * 2.5, 0, 1)
      // (a key is all or nothing, and at a hundred and fifty all of it is more than anybody means)
      if (I.keys) ask *= 1 - FEEL.calm[0] * clamp((u - FEEL.calm[1]) / FEEL.calm[2], 0, 1)
      ask = clamp(I.bend + ask * room - back, -most, most)
    }
    // how it goes round when all is well: how fast it turns, how far it points into the bend, and how much the wheels are turned
    const share = ask / most,
      round = ask / u,
      nose_in = (tail * ask) / (u * u) - 0.6 * this.best[1] * slip_for(share * 0.94),
      lock = (L * ask) / (u * u) + Math.sign(ask) * 0.034 * Math.abs(share) ** 6,
      going = Math.atan2(this.w, u),
      [behind, swing] = I.help ? FEEL.help : FEEL.alone,
      // let go of the wheel, and it turns to where the car is going by itself, as on every car: that is what catches most slides
      loose = I.help ? 1 : 1 + 0.35 * (1 - a) ** 2,
      catch_it = clamp(behind * loose * (going - nose_in) - swing * (this.r - round), -0.5, 0.5),
      want = lock * (1 - slow) + (s * 0.6 - (I.askew || 0) * 0.8 * (1 - a)) * slow + catch_it * clamp((this.u - 3) / 5, 0, 1)
    this.wheel += clamp(clamp(want, -0.6, 0.6) - this.wheel, -1.8 * h, 1.8 * h)
  }

  // gears: by itself until you shift for the first time
  box(dt, I) {
    this.held += dt
    this.shifting = Math.max(0, this.shifting - dt)
    if (this.gear > 0 && this.u < 0.6 && I.brake > 0.3 && I.gas < 0.1) {
      if ((this.stood = (this.stood || 0) + dt) > 0.5) this.shift(-1)
      return
    }
    this.stood = 0
    if (this.gear < 0) {
      if (I.gas > 0.1 && this.u > -1.5) this.shift(1)
      return
    }
    if (this.gear > 1 && Math.abs(this.u) < 2) this.shift(1) // nobody pulls away in third
    if (!this.auto || this.shifting > 0 || this.held < 0.45) return
    const at = this.turns(),
      g = this.gas,
      spinning = Math.max(this.on[2].slip, this.on[3].slip) > 1.6
    const { red, gears } = this.car,
      up = 2700 + (red - 3300) * g ** 1.3,
      // it doesn't change its mind: after going down it stays there for a while, unless the revs climb, and the other way round
      // unless you put your foot down or brake
      sure = this.held > (this.went < 0 ? 2.8 : 0.45) || at > 5600,
      wants = this.held > (this.went > 0 ? 1.8 : 0.45) || g > 0.85 || this.foot > 0.2
    if (sure && this.gear < gears.length && at > up && !(spinning && at < red - 500)) this.shift(this.gear + 1)
    else if (wants && this.gear > 1 && at < (this.foot > 0.2 ? 2500 : 1350 + 1950 * g ** 1.5) && this.turns(this.gear - 1) < up - 700)
      this.shift(this.gear - 1)
  }

  turn(h, road, I) {
    const { mass, high, track, nose, tail, wheel: R, sway, firm: wr, stiff, lift, drag, red, lock } = this.car,
      L = nose + tail,
      on = this.on,
      v2 = this.u * this.u
    // where the weight is. A third of it moves at once, through the links; the rest has to wait for the body to lean.
    const nod = (this.ax > 0 ? 0.003 : 0.004) * (0.4 + 0.6 * (sway / CAR.sway)),
      wp = 9.2 * (wr / CAR.firm),
      side = 0.34 * this.ay + (0.66 * (this.roll + (0.84 / wr) * this.rollv)) / sway,
      along = 0.3 * this.ax + (0.7 * (this.pitch + (0.8 / wp) * this.pitchv)) / nod,
      over = (mass * high * side) / track,
      fore = (mass * high * along) / L / 2
    on.forEach((t, i) => {
      const front = i < 2,
        out = i % 2 ? -1 : 1 // in a right-hand bend the left wheels carry more
      t.load = Math.max(0, t.still + out * over * (front ? stiff : 1 - stiff) + (front ? -fore : fore) - 0.5 * lift[front ? 0 : 1] * v2)
    })
    // the engine
    const shut = this.shifting <= 0,
      ratio = this.ratio(),
      // pulling away, the clutch slips until the wheels have caught up with the engine
      free = 850 + (Math.abs(this.gear) === 1 ? 2700 * this.gas : 0),
      rpm = shut ? Math.max(free, Math.abs(this.turns())) : this.rpm + (Math.abs(this.turns()) - this.rpm) * Math.min(1, 14 * h),
      want = this.gas * clamp((rpm - 1700) / 2300, 0, 1)
    this.rpm = rpm
    this.boost += (want - this.boost) * Math.min(1, h * (want > this.boost ? (1.4 + rpm / 1500) / this.car.lag : 5))
    const cut = rpm > red ? 0 : 1,
      torque = shut
        ? this.gas * cut * (this.breathes(rpm) + this.boost * this.blows(rpm)) -
          (1 - this.gas * cut) * (14 + rpm * 0.0072) * clamp((rpm - 700) / 600, 0, 1)
        : 0
    let drive = (torque * ratio * 0.88) / 2
    // With help the foot eases off by itself before the wheels are gone: a key at once, because it is all or nothing, and the rest
    // later, so that a heavy foot still brings the tail out, but not round.
    // The engine doesn't hold the rear wheels back either when they have nothing to spare.
    if (I.help) {
      const [most, from, less] = FEEL.slip,
        askew = Math.abs(Math.atan2(this.w, Math.max(4, this.u))),
        spare = drive < 0 ? 1.25 : I.keys ? 1.2 : 1 + (most - 1) * this.wet ** 2 - less * Math.max(0, askew - from)
      drive *= clamp((spare - Math.max(on[2].slip, on[3].slip)) * 2.6, 0, 1)
    }
    // and the same for the brake: in a bend it leaves the tyres what they need for turning
    const press = FEEL.press.map(
      (k) => this.foot * (I.help ? Math.sqrt(Math.max(0.05, 1 - (I.keys ? 1 : k) * (this.ay / (8.6 * this.wet)) ** 2)) : 1),
    )
    // a limited slip: the wheel that spins faster hands some of it to the other
    const share = clamp((on[2].spin - on[3].spin) * 90 * lock, -700 * lock, 700 * lock)

    let X = -drag * this.u * Math.abs(this.u) - 0.012 * mass * G * Math.tanh(this.u * 2) - mass * G * Math.sin(road.slope),
      Y = mass * G * Math.sin(road.bank),
      N = 0
    const c = Math.cos(this.wheel),
      s = Math.sin(this.wheel),
      { wet, best } = this
    on.forEach((t, i) => {
      const front = i < 2,
        vx = this.u - this.r * t.y,
        vy = this.w + this.r * t.x,
        go = front ? vx * c + vy * s : vx,
        cross = front ? vy * c - vx * s : vy,
        pace = Math.max(3.5, Math.abs(go))
      // rubber has to bend before it pulls, so its slip angle comes along a little behind
      t.lean += (-cross / pace - t.lean) * (1 - Math.exp((-h * Math.max(4, Math.abs(go))) / 0.34))
      const sx = (t.spin * R - go) / pace / best[0],
        sy = t.lean / best[1],
        both = Math.hypot(sx, sy),
        // a tyre under twice the weight has less than twice the grip
        on_it = road.under?.[i],
        mu = this.car.grip * wet * (on_it ? on_it[0] : 1) * (1 - 0.13 * (t.load / 3335 - 1)),
        hold = both > 1e-6 ? (mu * t.load * bite(both)) / both : mu * t.load * CAR.slide * B,
        fx = hold * sx,
        fy = hold * sy
      t.slip = Math.max(t.slip, both)
      // grass drags on a wheel, and gravel piles up in front of it: the faster, the more
      const drag = on_it ? on_it[1] * t.load * (0.35 + 0.65 * Math.min(1, Math.abs(go) / 14)) * Math.tanh(go * 2) : 0
      t.push = fy
      const bx = front ? (fx - drag) * c - fy * s : fx - drag,
        by = front ? (fx - drag) * s + fy * c : fy
      X += bx
      Y += by
      N += t.x * by - t.y * bx
      // the wheel itself: turned by the engine, held by the brake, carried along by the road. The road's part is worked out
      // ahead of time, or a wheel this light would shiver.
      const heavy = this.car.spin + (front || !shut ? 0 : (CAR.flywheel * ratio * ratio) / 2),
        stiff = (hold * R * R) / (pace * best[0]),
        by_road = -fx * R + (front ? 0 : drive + (i === 2 ? -share : share)),
        k = 1 / (heavy + h * stiff)
      let spin = t.spin + h * by_road * k
      t.let = clamp(t.let + (sx < -1.45 && Math.abs(go) > 3 ? -14 : 7) * h, 0.12, 1)
      const grab =
        h *
        k *
        press[front ? 0 : 1] *
        t.let *
        (this.car.brake[front ? 0 : 1] / 2) *
        (this.gear < 0 && !front ? 0.0 : 1) *
        (this.gear < 0 ? 0 : 1)
      spin = Math.abs(spin) <= grab ? 0 : spin - Math.sign(spin) * grab
      t.spin = spin
    })
    if (this.gear < 0) X += -mass * 2.4 * this.foot * clamp((this.u + 6) / 3, 0, 1) - mass * 5 * this.gas * Math.tanh(this.u)
    this.ax = X / mass
    this.ay = Y / mass
    this.u += (this.ax + this.r * this.w) * h
    this.w += (this.ay - this.r * this.u) * h
    this.r += (N / this.car.swing) * h
    // the body on its springs
    this.rollv += (wr * wr * (sway * this.ay - this.roll) - 0.84 * wr * this.rollv) * h
    this.roll += this.rollv * h
    this.pitchv += (wp * wp * (nod * this.ax - this.pitch) - 0.8 * wp * this.pitchv) * h
    this.pitch += this.pitchv * h
  }
}
