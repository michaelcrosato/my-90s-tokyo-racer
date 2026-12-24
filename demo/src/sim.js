import * as THREE from 'three/webgpu'
import { mod } from './path.js'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  lerp = (a, b, t) => a + (b - a) * t,
  ease = (cur, to, rate, dt) => to + (cur - to) * Math.exp(-rate * dt)
const h = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}
const noise = (t, s) => {
  const i = Math.floor(t),
    f = t - i,
    u = f * f * (3 - 2 * f)
  return (h(i + s * 31.7) * (1 - u) + h(i + 1 + s * 31.7) * u) * 2 - 1
}
export const COUPES = 2,
  SEDANS = 11,
  TRUCKS = 8,
  ROWS = COUPES + SEDANS + TRUCKS
// Which car a model draws stands in a table of slots: [first slot, how many]. The close ones get the detailed model, the rest a plain one.
export const SLOTS = { coupe: [0, COUPES], sedan: [2, 3], sedanFar: [5, SEDANS], truck: [16, 2], truckFar: [18, TRUCKS], coupeFar: [26, COUPES] }
export const NOBODY = 63 // a row of the table far below the road
const PAINT = [
    [0.78, 0.78, 0.75], // white, white and white again: it was that decade
    [0.05, 0.05, 0.06],
    [0.78, 0.78, 0.75],
    [0.42, 0.43, 0.45],
    [0.08, 0.1, 0.17],
    [0.76, 0.75, 0.7],
    [0.05, 0.11, 0.09],
  ],
  TAXI = [
    [0.8, 0.55, 0.06],
    [0.1, 0.3, 0.16],
    [0.7, 0.12, 0.05],
    [0.12, 0.16, 0.42],
  ]

export class Sim {
  constructor(path, dynData, sh) {
    this.path = path
    this.D = dynData
    this.sh = sh
    this.view = 'inside'
    this.t = 0
    this.auto = true
    this.idle = 99
    this.input = { steer: 0, gas: 0, brake: 0 }
    this.head = [0, 0] // the right stick: how far you turn your head to the right, and up
    this.jolt = 0
    this.shake = 0
    this.events = []
    this.glass = [0, 0]
    this.lens = 0.003
    this.focus = 18
    this.fov = 70
    this.meter = [0.052, 0.045, 0.1]
    this.maxGain = 1 / 25
    const mk = (row, type, o) => ({
      row,
      type,
      s: 0,
      d: 0,
      v: 25,
      vd: 0,
      brake: 0,
      on: 1,
      dir: 1,
      lane: -1.72,
      col: PAINT[row % PAINT.length],
      roll: 0,
      pitch: 0,
      turn: 0,
      up: 0,
      vup: 0,
      nod: 0,
      vnod: 0,
      kind: 1,
      flake: 0,
      rim: [0.4, 0.4, 0.42],
      plate: [0, 0],
      ...o,
    })
    this.me = mk(0, 0, { s: 560, d: 1.72, lane: 1.72, v: 50, col: [0.115, 0.125, 0.15], flake: 1, rim: [0.34, 0.3, 0.24] })
    this.rival = mk(1, 0, { s: 590, d: -1.72, v: 50, col: [0.17, 0.19, 0.23], flake: 1, kind: 2, plate: [0.25, 0] })
    this.chase = { s: 548, d: 1.0, v: 50, vd: 0, dir: 1, type: 0, roll: 0, pitch: 0 }
    this.cars = [this.me, this.rival]
    for (let i = 0; i < SEDANS; i++) {
      const op = i >= 5
      this.cars.push(
        mk(2 + i, 1, {
          dir: op ? -1 : 1,
          s: 560 + (op ? (i - 4) * 124 : 95 + i * 118),
          d: 0,
          lane: i % 2 ? 1.72 : -1.72,
          v: op ? 26 : 22 + (i % 3) * 2,
          ...(i % 3 === 0
            ? { kind: 1, col: TAXI[(i / 3) % 4], plate: [((i / 3) % 2) / 8, 1 / 16] }
            : { kind: 2, col: PAINT[i % PAINT.length], flake: PAINT[i % PAINT.length][0] > 0.7 ? 0 : 1, plate: [(i % 3) / 8, 0] }),
          rim: [0.42, 0.42, 0.44],
        }),
      )
    }
    for (let i = 0; i < TRUCKS; i++) {
      const op = i >= 2
      this.cars.push(
        mk(2 + SEDANS + i, 2, {
          dir: op ? -1 : 1,
          s: 560 + (op ? 62 + (i - 1) * 124 : 215 + i * 260),
          lane: -1.72,
          v: op ? 24 : 21 + i,
          col: PAINT[(i * 3) % 7],
          kind: i % 3 === 1 ? 2 : 1,
          plate: [(i % 3) / 8, 0],
          rim: [0.5, 0.5, 0.48],
        }),
      )
    }
    for (const c of this.cars) if (c !== this.me && c !== this.rival) c.d = c.lane
    this.steer = 0
    this.rpm = 5200
    this.gear = 3
    this.op = { yaw: 0, pitch: 0, roll: 0, zoom: 70, look: 'road', until: 9, x: 0, y: 0, z: 0, foc: 18 }
    this.prev = null
    this.cur = null
    this.step(1 / 60)
    this.step(1 / 60)
  }

  // hand the camera to somebody else
  film(who) {
    const o = this.op
    this.view = who
    o.look = 'road'
    o.until = this.t + 12
    o.zoom = who === 'inside' ? 70 : 52
    o.yaw = o.pitch = o.vy = o.vp = 0
    o.foc = 18
    this.jn = undefined
    this.step(1 / 60)
    this.prev = null
    this.step(1 / 60)
  }
  // put the whole race somewhere else on the road
  jump(s) {
    const L = this.path.L,
      k = s - this.me.s
    for (const c of this.cars) c.s = mod(c.s + k, L)
    this.chase.s = mod(this.chase.s + k, L)
    for (const c of [this.me, this.rival, this.chase]) c.v = Math.min(c.v, this.limit(c.s, 10.5, 70))
    this.tun = this.path.inTunnel(s) ? 1 : 0
    this.step(1 / 60)
    this.step(1 / 60)
  }
  // fastest a car can go here and still make the bends ahead
  limit(s, grip, top) {
    let v = top
    for (let a = 0; a < 190; a += 10) {
      const k = Math.abs(this.path.at(s + a).k)
      if (k > 0.0004) v = Math.min(v, Math.sqrt(grip / k + 2 * 7 * a))
    }
    return v
  }
  // everybody on the road, and when the camera is in the car behind, that one too
  get traffic() {
    return this.view === 'behind' ? [...this.cars, this.chase] : this.cars
  }
  gapAhead(c, lane, range = 120) {
    let g = range,
      v = 99
    for (const o of this.traffic) {
      if (o === c || o.dir !== c.dir) continue
      const ds = mod(o.s - c.s + this.path.L / 2, this.path.L) - this.path.L / 2
      const len = o.type === 2 ? 6 : 4.6
      if (ds > -len && Math.abs(o.d - lane) < 1.7 && ds - len < g) {
        g = ds - len
        v = o.v
      }
    }
    return [g, v]
  }
  clear(c, lane, r) {
    return !this.traffic.some(
      (o) => o !== c && o.dir === c.dir && Math.abs(mod(o.s - c.s + this.path.L / 2, this.path.L) - this.path.L / 2) < r && Math.abs(o.d - lane) < 2,
    )
  }
  // bring a car that has dropped out of sight back in, somewhere up the road with nothing near it
  place(c, from, span) {
    for (let k = 0; k < 14; k++) {
      const s = mod(this.me.s + from + h(this.t * 3.1 + c.row * 7.7 + k * 1.3) * span, this.path.L)
      if (this.cars.some((o) => o !== c && o.dir === c.dir && Math.abs(mod(o.s - s + this.path.L / 2, this.path.L) - this.path.L / 2) < 34 - k))
        continue
      c.s = s
      c.lane = (h(this.t * 1.7 + c.row + k) < 0.6 ? -1.72 : 1.72) * c.dir
      c.d = c.lane
      c.ds = undefined
      return
    }
  }
  race(c, dt, grip, top) {
    const other = -c.lane,
      [g, gv] = this.gapAhead(c, c.lane),
      [g2, gv2] = this.gapAhead(c, other),
      off = Math.abs(c.d - c.lane),
      until = (gap, v) => gap / Math.max(1, c.v - v)
    if (g < c.v * 1.7 && off < 0.9 && until(g2, gv2) > until(g, gv) + 0.6 && this.clear(c, other, 7.5)) c.lane = other
    let v = this.limit(c.s, grip, top)
    const behind = (gap, lead) => {
        v = Math.min(v, Math.sqrt(lead * lead + 15 * Math.max(0, gap - 3.5)))
      },
      side = Math.abs(c.d - c.lane)
    const [a1, v1] = this.gapAhead(c, c.lane)
    behind(a1, v1)
    if (side > 1.6) {
      const [a2, v2] = this.gapAhead(c, -c.lane)
      if (until(a2, v2) < (side - 1.6) / 2.6 + 0.2) behind(a2, v2)
    }
    const a = clamp((v - c.v) * 2.2, -9.5, 6.8 * (1 - c.v / 95))
    c.v = Math.max(5, c.v + a * dt)
    c.brake = ease(c.brake, a < -2.2 ? 1 : 0, 14, dt)
    return a
  }

  // Wheels and springs. Every joint in the road knocks the front axle first and then the rear one, and the body rocks after it.
  ride(c, dt) {
    const w = c.type === 2 ? 2.3 : 1.3,
      hit = (at) => Math.floor((c.s + at) / 42) !== Math.floor((c.s + at - c.v * dt * c.dir) / 42),
      k = Math.min(1.4, c.v / 36),
      soft = c.type === 0 ? 1 : c.type === 1 ? 1.35 : 1.1,
      rough = noise(this.t * 2.3 + c.row * 9, 31) * 0.05 + noise(this.t * 7 + c.row * 5, 32) * 0.05
    c.turn = (c.turn + (c.v * dt) / (c.type === 2 ? 0.42 : 0.31)) % (Math.PI * 2)
    if (hit(w * c.dir)) c.vnod += 0.055 * k * soft
    if (hit(-w * c.dir)) c.vnod -= 0.055 * k * soft
    if (hit(w * c.dir) || hit(-w * c.dir)) c.vup += 0.07 * k * soft
    c.vup += (-c.up * 190 - c.vup * 9 + rough * k * 9 * soft) * dt
    c.up += c.vup * dt
    c.vnod += (-c.nod * 170 - c.vnod * 9 + noise(this.t * 3.1 + c.row * 4, 33) * 0.35 * k * soft) * dt
    c.nod += c.vnod * dt
  }

  step(dt) {
    const { path, me, rival } = this,
      L = path.L
    this.t += dt
    this.prev = this.cur
    const I = this.input
    this.idle = I.steer || I.gas || I.brake ? 0 : this.idle + dt
    if (this.idle === 0) this.auto = false
    if (this.idle > 9) this.auto = true
    // you, or the autopilot when nobody touches anything
    let acc
    if (this.auto) {
      const gp = mod(rival.s - me.s + L / 2, L) - L / 2
      acc = this.race(me, dt, 10.5, clamp(50 + (gp - 10) * 0.9, 34, 70))
      const want = clamp((me.lane - me.d) * 0.85, -3.1, 3.1) * clamp(me.v / 30, 0.4, 1)
      me.vd = ease(me.vd, want, 3.2, dt)
      this.steer = ease(this.steer, clamp(path.at(me.s + 8).k * 60 + (want - me.vd) * 0.1 + me.vd * 0.03, -1, 1), 6, dt)
    } else {
      const st = clamp(I.steer, -1, 1)
      this.steer = ease(this.steer, st, 7, dt)
      acc = I.brake ? -11 * I.brake : I.gas * 7.5 * (1 - me.v / 84) - 0.4 - me.v * me.v * 0.0004
      me.v = clamp(me.v + acc * dt, 0, 80)
      const push = path.at(me.s).k * me.v * me.v
      const slide = Math.sign(push) * Math.max(0, Math.abs(push) - 9.5) * 0.55
      me.vd = ease(me.vd, this.steer * Math.min(7.5, me.v * 0.3) - slide, 3.4, dt)
      me.brake = ease(me.brake, I.brake ? 1 : 0, 14, dt)
      me.lane = me.d > 0 ? 1.72 : -1.72
    }
    me.s = mod(me.s + me.v * dt, L)
    me.d += me.vd * dt
    const wall = 3.36
    if (Math.abs(me.d) > wall) {
      const hit = Math.abs(me.vd)
      me.d = Math.sign(me.d) * wall
      me.vd *= -0.25
      me.v *= 1 - Math.min(0.12, 0.02 + hit * 0.02)
      this.bang(0.25 + hit * 0.12, 'wall')
    }
    // the other cars
    const gap = mod(rival.s - me.s + L / 2, L) - L / 2
    this.gap = gap
    this.race(rival, dt, gap < 12 ? 12.5 : 10.5, clamp(me.v + (19 - gap) * 0.55, 20, 74))
    if (gap < -120 || gap > 260) {
      rival.s = mod(me.s + 90, L)
      rival.v = me.v
    }
    for (const c of this.cars) {
      if (c === me) continue
      if (c !== rival) {
        const ds = mod(c.s - me.s + L / 2, L) - L / 2,
          v0 = 21 + (c.row % 5) * 1.3
        if (c.dir > 0) {
          const [g, gv] = this.gapAhead(c, c.lane, 60),
            fast = c.lane > 0
          let v1 = v0 + (fast ? 4 : 0)
          // keep left, let the fast ones by: cars in the outer lane pull in when they can, and never drive in pairs while someone is waiting behind
          const near = [me, rival].some((f) => {
            const q = mod(c.s - f.s + L / 2, L) - L / 2
            return q > 3 && q < 70 && f.v > c.v - 3
          })
          if (near) {
            if (fast) {
              if (this.clear(c, -1.72, 11) && Math.abs(c.d - c.lane) < 0.3) c.lane = -1.72
              else v1 += 7
            } else if (!this.clear(c, 1.72, 15)) v1 -= 5
          }
          c.v = ease(c.v, g < 24 ? Math.min(v1, gv) : v1, 1.1, dt)
          if (ds < -70 || ds > 900) this.place(c, 360, 420)
        } else if (ds < -60 || ds > 1300) this.place(c, 420, 780)
      }
      const vd = clamp((c.lane - c.d) * (c === rival ? 0.9 : 0.4), -3.2, 3.2)
      c.vd = ease(c.vd, vd, 3, dt)
      c.d += c.vd * dt
      c.s = mod(c.s + c.v * dt * c.dir, L)
      {
        const ds = mod(c.s - me.s + L / 2, L) - L / 2
        if (c.ds !== undefined && Math.abs(ds) < 9 && Math.sign(ds) !== Math.sign(c.ds) && c !== rival)
          this.events.push('pass' + (c.dir < 0 ? 'R' : c.type === 2 ? 'T' : 'L'))
        c.ds = ds
      }
      if (c.dir > 0) {
        const ds = mod(c.s - me.s + L / 2, L) - L / 2,
          len = c.type === 2 ? 5.4 : 4.4
        if (Math.abs(ds) < len && Math.abs(c.d - me.d) < 1.62) {
          const rel = me.v - c.v
          if (Math.abs(ds) > len - 1.2) {
            if (ds > 0) {
              me.v = Math.max(3, c.v - 2)
              c.v += rel * 0.4
              me.s = mod(c.s - len, L)
            } else c.v = Math.max(5, me.v - 2)
          } else {
            const p = Math.sign(me.d - c.d) || 1
            me.d += p * 0.05
            me.vd = p * 1.5
            c.vd = -p
          }
          this.hitLog?.push([+this.t.toFixed(1), c.row, +ds.toFixed(1), +(c.d - me.d).toFixed(2), +rel.toFixed(1), +me.vd.toFixed(1)])
          if (Math.abs(rel) > 3) this.bang(clamp(Math.abs(rel) * 0.05, 0.2, 1), 'car')
        }
      }
    }
    // the car behind, for the second camera
    const ch = this.chase,
      cg = mod(me.s - ch.s + L / 2, L) - L / 2
    ch.v = Math.max(0, me.v + (cg - (9.5 + me.v * 0.045)) * 1.4)
    if (Math.abs(cg) > 80) ch.s = mod(me.s - 12, L)
    // It keeps to the side of whoever is next to it or about to be, and drops back when there is no room.
    let side = clamp(me.d * 0.75, -2.4, 2.4),
      tight = false
    for (const c of this.cars) {
      if (c === me || c.dir < 0) continue
      const ds = mod(c.s - ch.s + L / 2, L) - L / 2,
        len = (c.type === 2 ? 5.9 : 4.6) + 0.8,
        room = c.type === 2 ? 2.3 : 2.05
      if (ds < -len - Math.max(0, c.v - ch.v) * 1.2 || ds > len + Math.max(0, ch.v - c.v) * 1.2) continue
      const free = c.d > 0 ? c.d - room : c.d + room
      if (Math.abs(side - c.d) < room) {
        tight = true
        side = free
      }
      if (ds > 0 && Math.abs(ch.d - c.d) < room - 0.15) ch.v = Math.min(ch.v, Math.sqrt(c.v * c.v + 18 * Math.max(0, ds - len)))
    }
    ch.s = mod(ch.s + ch.v * dt, L)
    const was = ch.d
    ch.d = clamp(ease(ch.d, side, tight ? 4 : 1.3, dt), was - 3.6 * dt, was + 3.6 * dt)
    // engine
    const top = [0, 17, 28, 40, 54, 72],
      g0 = this.gear
    if (this.rpm > 7600 && this.gear < 5) this.gear++
    else if (this.rpm < 4300 && this.gear > 1) this.gear--
    if (g0 !== this.gear) this.events.push(this.gear > g0 ? 'up' : 'down')
    this.rpm = ease(this.rpm, clamp((me.v / top[this.gear]) * 7900, 1000, 8200), 14, dt)
    this.gas = this.auto ? clamp(acc / 3 + 0.35, 0, 1) : I.gas
    this.acc = ease(this.acc || 0, acc, 6, dt)
    for (const [c, sv] of [
      [me, me.v],
      [rival, rival.v],
      [ch, ch.v],
    ]) {
      const k = path.at(c.s).k * sv * sv
      c.roll = ease(c.roll, clamp(k * 0.0035, -0.045, 0.045), 5, dt)
      c.pitch = ease(c.pitch, c === me ? clamp(this.acc * 0.0028, -0.03, 0.02) : 0, 5, dt)
    }
    const cam = this.view === 'inside' ? me : ch
    const jn = Math.floor(cam.s / 42)
    if (jn !== this.jn) {
      this.jn = jn
      this.bump = 1
      this.events.push('joint')
    }
    this.bump = (this.bump || 0) * Math.exp(-dt * 7)
    this.shake *= Math.exp(-dt * 3.2)
    this.jolt *= Math.exp(-dt * 1.6)
    this.tun = ease(this.tun ?? 0, path.inTunnel(cam.s) ? 1 : 0, 9, dt)
    for (const c of this.cars) {
      this.ride(c, dt)
      if (c !== me && c !== rival) c.roll = ease(c.roll, clamp(path.at(c.s).k * c.dir * c.v * c.v * 0.006, -0.05, 0.05), 4, dt)
      // traffic signals when it changes lanes; the two of you don't bother
      const turn = c === me || c === rival || c.dir < 0 || Math.abs(c.lane - c.d) < 0.25 ? 0 : Math.sign(c.lane - c.d)
      c.lamp = 1 + (turn && (this.t * 1.45 + c.row * 0.37) % 1 < 0.55 ? (turn < 0 ? 2 : 4) : 0)
    }
    this.operate(dt, cam)
    this.cur = this.snapshot(cam)
    if (!this.prev) this.prev = this.cur
    this.table(cam)
  }
  bang(k, what) {
    if (this.t - (this.lastBang || -9) > 0.12) {
      this.events.push(what === 'car' ? 'crash' : 'scrape')
      this.lastBang = this.t
    }
    this.shake = Math.min(1.4, this.shake + k)
    this.jolt = Math.min(1, this.jolt + k * 0.8)
  }

  // the person holding the camera: looks where the action is, gets there late, never holds quite still
  operate(dt, cam) {
    const o = this.op,
      t = this.t,
      inside = this.view === 'inside',
      v = inside ? this.me.v : this.chase.v
    const was = o.look
    if (t > o.until) {
      if (o.look === 'road') {
        o.look = (o.n = (o.n || 0) + 1) % 3 === 2 ? 'driver' : 'speed'
        o.until = t + 3.8
      } else {
        o.look = 'road'
        o.until = t + 14 + 12 * h(t)
      }
    }
    // nobody looks away from the road while you are driving, unless you ask for it
    const own = Math.min(1, Math.hypot(...this.head))
    if (!inside || !this.auto || own) o.look = 'road'
    if (this.hold && inside) o.look = this.hold
    if (o.look !== was) {
      o.hunt = 0.9
      if (o.look === 'road') o.until = Math.max(o.until, t + 8)
    }
    const f = this.frame(cam, 0),
      P = (s, d, y) => {
        const w = this.path.pos(s, d, y),
          q = [w[0] - f.p[0], w[1] - f.p[1], w[2] - f.p[2]]
        return [
          q[0] * f.r[0] + q[1] * f.r[1] + q[2] * f.r[2],
          q[0] * f.u[0] + q[1] * f.u[1] + q[2] * f.u[2],
          -(q[0] * f.f[0] + q[1] * f.f[1] + q[2] * f.f[2]),
        ]
      }
    const base = inside ? [-0.03, 1.125, -0.06] : [-0.12, 1.125, -0.06]
    let yaw, pitch, zoom, foc
    const far = P(cam.s + 48, inside ? cam.d * 0.5 : this.me.d, 1.0)
    if (o.look === 'speed') {
      const q = [0.405 - base[0], 0.95 - base[1], -0.545 - base[2]]
      yaw = Math.atan2(q[0], -q[2])
      pitch = Math.atan2(q[1], Math.hypot(q[0], q[2]))
      zoom = 27
      foc = 0.68
    } else if (o.look === 'driver') {
      yaw = 0.8
      pitch = -0.3
      zoom = 56
      foc = 0.62
    } else {
      yaw = Math.atan2(far[0] - base[0], -far[2]) * 0.85
      pitch = 0.012
      zoom = inside ? 70 : 52
      foc = 18
      const other = inside ? this.rival : this.me,
        r = P(other.s, other.d, 0.8),
        ds = -r[2]
      if (ds > 4 && ds < 45) {
        const ry = Math.atan2(r[0] - base[0], ds)
        yaw = lerp(yaw, ry, inside ? 0.45 : 0.8)
        if (!inside) pitch = lerp(pitch, Math.atan2(r[1] - base[1], ds), 0.35)
      }
    }
    // Your head: far enough round to look out of the back. It gets there quickly and comes back by itself, and the neck
    // is behind the eyes, so turning moves them too.
    const [hx, hy] = this.head
    o.turn = ease(o.turn || 0, Math.sign(hx) * Math.abs(hx) ** 1.5 * 2.8, 8, dt)
    o.tip = ease(o.tip || 0, Math.sign(hy) * Math.abs(hy) ** 1.5 * (hy < 0 ? 0.75 : 0.5), 8, dt)
    const away = Math.min(1, Math.abs(o.turn) + Math.abs(o.tip))
    yaw *= 1 - away * 0.8
    const w = 0.55 + v * 0.013,
      A = 0.9 * (this.calm ?? 1) * (1 - 0.35 * away)
    o.vy = (o.vy || 0) + ((yaw - o.yaw) * 26 - (o.vy || 0) * 8.4) * dt
    o.yaw += o.vy * dt
    o.vp = (o.vp || 0) + ((pitch - o.pitch) * 26 - (o.vp || 0) * 8.4) * dt
    o.pitch += o.vp * dt
    o.zoom = ease(o.zoom, zoom / (o.look === 'road' ? this.tele || 1 : 1), 2.6, dt)
    o.hunt = Math.max(0, (o.hunt || 0) - dt)
    o.foc = ease(o.foc, foc * (o.hunt > 0 ? 1 + 0.8 * Math.sin(o.hunt * 14) * o.hunt : 1), 5, dt)
    const k = path_k(this, cam) * v * v,
      S = this.shake * (this.calm ?? 1),
      B = this.bump * (this.calm ?? 1),
      wob = Math.sin(t * 46) * B
    o.ay =
      o.yaw +
      o.turn +
      A * (0.011 * noise(t * 0.45, 1) + 0.008 * noise(t * 1.6, 2) + 0.0032 * noise(t * 6.5, 3) + 0.00055 * w * noise(t * 19, 4)) +
      S * 0.05 * noise(t * 13, 5)
    o.ap =
      o.pitch +
      o.tip +
      A * (0.009 * noise(t * 0.5, 6) + 0.005 * noise(t * 1.9, 7) + 0.0024 * noise(t * 7.5, 8) + 0.0012 * w * noise(t * 24, 9)) +
      S * 0.06 * noise(t * 15, 10) -
      0.01 * wob
    o.ar = clamp(-k * 0.0035, -0.05, 0.05) + A * (0.012 * noise(t * 0.33, 11) + 0.004 * noise(t * 2.1, 12)) + S * 0.06 * noise(t * 11, 13)
    o.x = base[0] + 0.11 * Math.sin(o.turn) + 0.012 * noise(t * 0.7, 14) - clamp(k * 0.0022, -0.03, 0.03) + S * 0.02 * noise(t * 12, 15)
    o.y = base[1] + 0.008 * noise(t * 0.9, 16) - 0.006 * wob + S * 0.015 * noise(t * 16, 17)
    o.z = base[2] + 0.11 * (1 - Math.cos(o.turn)) + 0.01 * noise(t * 0.6, 18) - clamp(this.acc * 0.002, -0.02, 0.02)
    this.fov = o.zoom
    this.focus = Math.max(0.25, o.foc)
    this.glass = [-o.yaw * 0.7, o.pitch * 0.9]
    this.screen = clamp(1.6 - Math.abs(o.yaw + o.turn) * 2.2, 0, 1) // how much of the picture is seen through the windscreen
  }

  frame(c, vis = 1, tilt = 1) {
    const f = this.path.at(c.s),
      d = c.dir ?? 1,
      psi = Math.atan2((c.vd || 0) * d, Math.max(6, c.v)),
      cs = Math.cos(psi),
      sn = Math.sin(psi),
      p = this.path.pos(c.s, c.dir === -1 ? 9.2 + c.d : c.d, 0, f)
    let F = f.t.map((v) => v * d),
      R = f.r.map((v) => v * d)
    F = F.map((v, i) => v * cs + R[i] * sn)
    let U = f.u
    const pt = (c.pitch || 0) * tilt
    F = F.map((v, i) => v + U[i] * pt)
    let l = Math.hypot(...F)
    F = F.map((v) => v / l)
    R = [F[1] * U[2] - F[2] * U[1], F[2] * U[0] - F[0] * U[2], F[0] * U[1] - F[1] * U[0]]
    l = Math.hypot(...R)
    R = R.map((v) => v / l)
    U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]]
    const rl = (c.roll || 0) * vis
    if (rl) {
      const a = Math.cos(rl),
        b = Math.sin(rl),
        R2 = R.map((v, i) => v * a + U[i] * b)
      U = U.map((v, i) => v * a - R[i] * b)
      R = R2
    }
    return { p, f: F, r: R, u: U }
  }
  snapshot(cam) {
    const f = this.frame(cam),
      o = this.op
    const hv = 0.004 * noise(this.t * 9, 21) * Math.min(1, cam.v / 30) - 0.012 * (this.bump || 0) * Math.sin(this.t * 40)
    const m = new THREE.Matrix4()
      .makeBasis(new THREE.Vector3(...f.r), new THREE.Vector3(...f.u), new THREE.Vector3(-f.f[0], -f.f[1], -f.f[2]))
      .setPosition(f.p[0] + f.u[0] * hv, f.p[1] + f.u[1] * hv, f.p[2] + f.u[2] * hv)
    return {
      m,
      q: new THREE.Quaternion().setFromRotationMatrix(m),
      p: new THREE.Vector3().setFromMatrixPosition(m),
      a: [o.ay, o.ap, o.ar, o.x, o.y, o.z],
    }
  }
  // where everything was at one instant while the shutter was open: k = -1 is a frame ago, 0 is now
  pose(k) {
    const a = this.prev,
      b = this.cur,
      w = 1 + k,
      q = a.q.clone().slerp(b.q, w),
      p = a.p.clone().lerp(b.p, w),
      car = new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)),
      A = a.a.map((v, i) => lerp(v, b.a[i], w))
    const cam = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(A[1], -A[0], A[2], 'YXZ')).setPosition(A[3], A[4], A[5])
    return { car, cam: new THREE.Matrix4().multiplyMatrices(car, cam) }
  }

  // everything the light needs to know this frame
  table(cam) {
    const D = this.D,
      put = (r, c, a) => {
        const i = (r * 8 + c) * 4
        for (let k = 0; k < a.length; k++) D[i + k] = a[k]
      },
      L = this.path.L,
      inside = this.view === 'inside',
      cs = cam.s,
      rel = (s) => mod(s - cs + L / 2, L) - L / 2
    const near = []
    for (const c of this.cars) {
      // the wheels stay on the road; how the body leans over them is up to the shader
      const f = this.frame(c, 0, 0),
        hide = c === this.me && inside,
        v = f.f.map((x) => x * c.v)
      put(c.row, 0, hide ? [0, -500, 0, 0] : [...f.p, c.type])
      put(c.row, 1, [...f.f, c.brake])
      put(c.row, 2, [...v, this.path.inTunnel(c.s) ? 1 : 0])
      put(c.row, 3, [...c.col, c.s])
      put(c.row, 4, [...f.u, c.lamp])
      put(c.row, 5, [c.turn, c.roll, c.pitch + c.nod, c.up])
      put(c.row, 6, [...c.rim, c.kind])
      put(c.row, 7, [0, ...c.plate, c.flake])
      if (!hide) near.push({ c, f, ds: rel(c.s) })
    }
    put(NOBODY, 0, [0, -900, 0, 0])
    const slot = (k, row) => (D[(k * 8 + 7) * 4] = row)
    this.plain = {}
    for (const [type, name] of ['coupe', 'sedan', 'truck'].entries()) {
      const all = near.filter((n) => n.c.type === type).sort((a, b) => Math.abs(a.ds - 6) - Math.abs(b.ds - 6)),
        [first, most] = SLOTS[name],
        // on tape a car is 40 pixels wide at 24 m; zooming in brings the details back
        far = (type ? 24 : 36) * Math.max(1, this.tele || 1),
        n = Math.min(most, all.filter(({ ds }) => ds > -far / 2 && ds < far).length)
      for (let i = 0; i < most; i++) slot(first + i, i < n ? all[i].c.row : NOBODY)
      // the plain ones stand at the front of their slots, so that only as many are drawn as there are; at least two, because
      // three.js makes a new shader when it goes from many to one
      const rest = all.slice(n),
        [from, room] = SLOTS[name + 'Far']
      for (let i = 0; i < room; i++) slot(from + i, i < rest.length ? rest[i].c.row : NOBODY)
      this.plain[name] = Math.max(2, rest.length)
    }
    const beams = []
    const cf = this.frame(cam)
    beams.push([cf, inside ? 33000 : 13000, 1.9])
    if (!inside) {
      const f = near.find((n) => n.c === this.me)
      beams.push([f.f, 26000, 2.3])
    }
    const rv = near.find((n) => n.c === this.rival)
    if (rv && rv.ds > 0 && rv.ds < 160) beams.push([rv.f, 26000, 2.3])
    // with nothing in its way his light would reach the road in front of you too, so he only has it while you look back at him
    const back = clamp((Math.abs(this.op.turn || 0) - 0.9) * 1.6, 0, 1)
    if (rv && inside && rv.ds <= 0 && rv.ds > -80 && back) beams.push([rv.f, 26000 * back, 2.3])
    beams.forEach(([f, I, z], i) => {
      const F = f.f.map((v, k) => v - f.u[k] * 0.012)
      put(40 + i, 0, [0, 1, 2].map((k) => f.p[k] + f.f[k] * z + f.u[k] * 0.62).concat(I))
      put(40 + i, 1, [...F, 0.56])
      put(40 + i, 2, [...f.r, 0])
    })
    const lights = [],
      tails = near
        .filter((n) => n.c.dir > 0 && n.ds > -4 && n.ds < 170)
        .sort((a, b) => a.ds - b.ds)
        .slice(0, 5),
      heads = near
        .filter((n) => n.c.dir < 0 && n.ds > -6 && n.ds < 230 && !this.path.inTunnel(n.c.s) && this.tun < 0.5)
        .sort((a, b) => a.ds - b.ds)
        .slice(0, 3)
    for (const n of tails) {
      const f = n.f,
        z = n.c.type === 2 ? -3.75 : -2.35
      lights.push([
        [0, 1, 2].map((k) => f.p[k] + f.f[k] * z + f.u[k] * 0.75),
        9 + 52 * n.c.brake,
        f.f.map((v) => -v),
        1.4,
        [1, 0.05, 0.025],
        0.03,
        f.r.map((v) => v * 0.55),
        0,
      ])
    }
    for (const n of heads) {
      const f = n.f
      lights.push([
        [0, 1, 2].map((k) => f.p[k] + f.f[k] * 2.4 + f.u[k] * 0.65),
        9000,
        f.f.map((v, k) => v - f.u[k] * 0.02),
        34,
        [1, 0.94, 0.8],
        0.1,
        f.r.map((v) => v * 0.55),
        -1,
      ])
    }
    const g = [0, 1, 2].map((k) => cf.p[k] + cf.r[k] * 0.37 + cf.u[k] * 0.95 + cf.f[k] * 0.56)
    lights.push([g, 0.055, cf.f.map((v) => -v), 1.0, [1, 0.78, 0.5], 0.01, cf.r.map((v) => v * 0.09), 1])
    lights.forEach((l, i) => {
      put(44 + i, 0, [...l[0], l[1]])
      put(44 + i, 1, [...l[2], l[3]])
      put(44 + i, 2, [...l[4], l[5]])
      put(44 + i, 3, [...l[6], l[7]])
    })
    const occ = near
      .filter((n) => n.ds > -8 && n.ds < 140)
      .sort((a, b) => a.ds - b.ds)
      .slice(0, 7)
    occ.forEach((n, i) => {
      const f = n.f,
        t2 = n.c.type === 2
      put(54 + i, 0, [...f.p, t2 ? 3.3 : 2.15])
      put(54 + i, 1, [...f.f, t2 ? 1.0 : 0.8])
    })
    const u = this.sh.u
    u.cnt.value.set(beams.length, lights.length, occ.length, u.cnt.value.w)
    u.cr.value.set(...cf.r)
    u.cu.value.set(...cf.u)
    u.cf.value.set(...cf.f)
    u.camS.value = mod(cs, L)
    const r = this.path.at(cs).p
    u.road.value.set(r[0], r[1], r[2], u.road.value.w)
    u.camTun.value = this.tun
    u.time.value = this.t
    const kmh = (inside ? this.me.v : this.chase.v) * 3.6
    u.gauge.value.set(kmh / 320, (inside ? this.rpm : 5600) / 10000, 0.25 + 0.62 * (this.gas || 0) * clamp(this.rpm / 6000, 0, 1), 0)
  }
}
const path_k = (sim, c) => sim.path.at(c.s).k
