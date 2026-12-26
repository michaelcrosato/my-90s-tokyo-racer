import * as THREE from 'three/webgpu'
import { Geo } from './world.js'
import { box, loft, quad, range } from './shapes.js'
import { SLOT } from './panel.js'

// The tape itself: eight millimetres wide, in a cassette a little smaller than those for music. It is in the slot under the radio.
// When somebody takes it out it slides towards you, the driver's left hand takes it from below, with the thumb on its edge, and holds
// it out to whoever films, next to the card that belongs to it. What is on its label is drawn in card.js.
//
// Its own space: x along it, the way its label is read, y up the label, z out of it.
const SIZE = [0.095, 0.0625, 0.015],
  TAKES = 0.72, // how long it takes from the slot to the hand, in seconds, and back again
  BACK = 0.56,
  FREE = 0.32, // up to there it is still on its way out of the slot
  DIPS = 0.36 // one goes down, another one comes up
const unit = (a) => {
    const l = Math.hypot(...a) || 1
    return a.map((v) => v / l)
  },
  add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  soft = (x) => {
    const t = clamp(x, 0, 1)
    return t * t * (3 - 2 * t)
  }

export class Cassette {
  constructor() {
    this.q = 0 // 0 in the slot, 1 in the hand
    this.out = false
    this.dip = 0 // from 1 to 0 while one is changed for another
    this.still = false
    const [w, h, d] = SIZE,
      g = new Geo(),
      plastic = { col: [0.016, 0.016, 0.018] },
      R = 0.0011, // its edges are rounded off
      // once round it, so much further in
      round = (e, z) =>
        range(20, (t, i) => {
          const k = Math.floor((i % 20) / 5),
            a = ((k + ((i % 20) % 5) / 4) * Math.PI) / 2,
            [sx, sy] = [k === 0 || k === 3 ? 1 : -1, k < 2 ? 1 : -1]
          return [sx * (w / 2 - R) + Math.cos(a) * (R - e), sy * (h / 2 - R) + Math.sin(a) * (R - e), z]
        })
    // There is nothing under the upper side. A car drives through a world of kilometres, and out there a graphics card can't tell two
    // surfaces apart that lie closer together than a millimetre.
    loft(g, [round(R * 0.8, -d / 2), round(0, -d / 2 + R), round(0, d / 2 - R), round(R * 0.8, d / 2)], 59, { ...plastic, wrap: true })
    quad(
      g,
      [w / 2 - R, -h / 2 + R, -d / 2],
      [R - w / 2, -h / 2 + R, -d / 2],
      [R - w / 2, h / 2 - R, -d / 2],
      [w / 2 - R, h / 2 - R, -d / 2],
      59,
      plastic,
    )
    loft(g, [round(R * 0.6, d / 2 - 0.0003), round(R * 5, d / 2 - 0.0018)], 59, { ...plastic, wrap: true }) // a lip below its edge, or one would see through the seam
    // where one takes hold of it
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i++)
        box(g, s * (w / 2 - 0.0002), s * (w / 2 + 0.0005), -0.013 + i * 0.0032, -0.0114 + i * 0.0032, -d * 0.36, d * 0.36, 59, plastic)
    this.body = g.build()
    const f = new Geo(),
      [x, y, z] = [w / 2 - R * 0.7, h / 2 - R * 0.7, d / 2]
    f.quad([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], [0, 0, 1, 1], [57, 0, 0, 0], [7, 1, 1], 1)
    this.face = f.build()
    this.parts = [this.body, this.face].map((geo) => ({
      geo,
      p: geo.attributes.position.array.slice(),
      n: geo.attributes.normal.array.slice(),
      uv: geo.attributes.uv.array.slice(),
    }))
    for (const { geo } of this.parts) for (const k of ['position', 'normal', 'uv']) geo.attributes[k].setUsage(THREE.DynamicDrawUsage)
    this.a = new THREE.Quaternion()
    this.b = new THREE.Quaternion()
    this.m = new THREE.Matrix4()
    this.put()
  }
  // where on the sheet the print of its upper side is, and how finely: [left, upper edge, right, lower edge], in shares, and dots for a metre
  label([u0, v0, u1, v1], dots) {
    const { geo, uv } = this.parts[1],
      U = geo.attributes.uv.array
    for (let i = 0; i < uv.length; i += 2) {
      U[i] = u0 + (u1 - u0) * uv[i]
      U[i + 1] = v0 + (v1 - v0) * uv[i + 1]
    }
    geo.attributes.uv.needsUpdate = true
    geo.attributes.col.array.fill(dots / 1000)
    geo.attributes.col.needsUpdate = true
  }
  // is any of it to be seen?
  get seen() {
    return this.q > 0
  }
  take() {
    this.out = true
  }
  back() {
    this.out = false
  }
  // another one, instead of this one
  change() {
    this.dip = this.dip > 0.5 ? this.dip : 1 - this.dip
  }
  drop() {
    this.out = false
    this.q = this.dip = 0
    this.put()
  }
  // held: where it is held up: { c: its middle, eye: who looks at it, u: which way is up in the picture }
  // Says what one hears of it: 'eject' when it comes, 'insert' when it is in again.
  step(dt, held) {
    let said = null
    if (held) this.held = held
    const was = this.q
    if (this.still) {
      this.q = this.out ? 1 : 0
      this.dip = 0
    } else {
      this.q = clamp(this.q + (this.out ? dt / TAKES : -dt / BACK), 0, 1)
      this.dip = Math.max(0, this.dip - dt / DIPS)
    }
    if (!was && this.q) said = 'eject'
    if (was >= FREE && this.q < FREE) said = 'insert'
    if ((this.seen || was) && this.held) this.put()
    return said
  }
  // Its middle and its three directions, now.
  get frame() {
    const out = clamp(this.q / FREE, 0, 1),
      slot = { c: SLOT.at(-0.034 + 0.086 * soft(out)), x: SLOT.x, y: SLOT.y, z: SLOT.z }
    if (this.q <= FREE || !this.held) return slot
    // up, and round to whoever looks at it: not quite straight, because it is a hand that holds it
    const { c, eye, u } = this.held,
      k = soft((this.q - FREE) / (1 - FREE)),
      z = unit(add(unit(sub(eye, c)), [0.1, 0.16, 0])),
      x0 = unit(cross(u, z)),
      y0 = cross(z, x0),
      a = 0.1,
      x = add(
        x0.map((v) => v * Math.cos(a)),
        y0,
        Math.sin(a),
      ),
      y = cross(z, x),
      turn = (F, q) => q.setFromRotationMatrix(this.m.makeBasis(...[F.x, F.y, F.z].map((v) => new THREE.Vector3(...v)))),
      e = this.m.makeRotationFromQuaternion(turn(slot, this.a).slerp(turn({ x, y, z }, this.b), k)).elements,
      p = this.dip > 0 ? Math.sin(Math.PI * this.dip) : 0
    let at = slot.c.map((v, i) => v + (c[i] - v) * k)
    at = add(at, [-0.12, 0.25, 1], 0.07 * Math.sin(Math.PI * k)) // in a curve, round the radio
    at = add(at, u, -0.19 * p * p * (3 - 2 * p))
    return { c: at, x: [e[0], e[1], e[2]], y: [e[4], e[5], e[6]], z: [e[8], e[9], e[10]] }
  }
  // The left hand that goes with it, as arms.js wants to have it: where its wrist is, and across it, along it, and out of its back.
  get hand() {
    const F = this.frame,
      neg = (v) => v.map((q) => -q),
      [x, y, z] = [neg(F.y), neg(F.x), neg(F.z)],
      far = soft((this.q - FREE) / 0.3), // at the slot only the edge that sticks out
      g = [-0.03 + 0.042 * far, 0.1245, -0.0275]
    return [add(add(add(F.c, x, -g[0]), y, -g[1]), z, -g[2]), x, y, z]
  }
  // does a line from the eye meet it?
  meets(eye, d) {
    if (this.q < 1) return false
    const F = this.frame,
      run = dot(sub(F.c, eye), F.z) / dot(d, F.z)
    if (!(run > 0)) return false
    const q = sub(add(eye, d, run), F.c)
    return Math.abs(dot(q, F.x)) < SIZE[0] / 2 + 0.012 && Math.abs(dot(q, F.y)) < SIZE[1] / 2 + 0.014
  }
  put() {
    const { c, x, y, z } = this.frame
    for (const { geo, p, n } of this.parts) {
      const P = geo.attributes.position.array,
        N = geo.attributes.normal.array
      for (let i = 0; i < p.length; i += 3)
        for (let k = 0; k < 3; k++) {
          P[i + k] = c[k] + x[k] * p[i] + y[k] * p[i + 1] + z[k] * p[i + 2]
          N[i + k] = x[k] * n[i] + y[k] * n[i + 1] + z[k] * n[i + 2]
        }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true
    }
  }
}
