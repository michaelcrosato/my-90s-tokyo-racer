// The coffee somebody gave you at the parking area. It stands on the dashboard for the rest of the night, if you let it: it is a
// quarter of a kilo on smooth plastic, so it leans in the bends, slides in the quick ones, and in a really quick one it is gone.
const SLIDES = 4.4, // the pull at which it begins to slide, and at which it falls over
  FALLS = 6.6,
  AWAY = [0, -3, 0]
export class Can {
  constructor(sim, panel) {
    Object.assign(this, { sim, panel, on: false, x: 0, z: 0, vx: 0, vz: 0, over: 0, side: 1, tick: 0 })
    panel.put('can', [0, 0, 0], AWAY, 1e4)
  }
  step(dt) {
    const { sim: S, panel: P } = this
    if (S.lot.can && !this.on) Object.assign(this, { on: true, x: 0, z: 0, vx: 0, vz: 0, over: 0 })
    if (!S.lot.can && this.on && !this.over) {
      this.on = false
      P.put('can', [0, 0, 0], AWAY, 1e4)
    }
    if (!this.on || this.tick === S.tick) return
    this.tick = S.tick
    // it stays behind when the car turns, brakes or pulls away
    const ax = -(S.pull || 0) + 3 * (S.shake || 0) * Math.sin(S.t * 61),
      az = S.acc || 0,
      hard = Math.hypot(ax, az)
    if (this.over) {
      // on its side, along the dashboard, and down into the dark
      this.over += dt
      this.vx += this.side * 5 * dt
      this.x += this.vx * dt
      const fall = Math.max(0, this.over - 0.45)
      if (this.over > 1.3) {
        S.lot.can = this.over = 0
        return
      }
      P.put(
        'can',
        [0, 0, -this.side * Math.min(1.55, this.over * 6)],
        [this.x, 0.026 * Math.min(1, this.over * 6) - 7 * fall * fall, this.z],
        60,
      )
      return
    }
    if (hard > FALLS) {
      this.over = 1e-3
      this.side = Math.sign(ax) || 1
      S.events.push('spill')
      if (!S.auto) S.tape.mark('spill', Math.min(1, hard / 10))
      return
    }
    const slip = hard > SLIDES ? 1 - SLIDES / hard : 0
    this.vx += (ax * slip * 1.6 - this.vx * 9) * dt
    this.vz += (az * slip * 1.6 - this.vz * 9) * dt
    // the edge of the dashboard, and the windscreen
    this.x = Math.min(0.1, Math.max(-0.2, this.x + this.vx * dt))
    this.z = Math.min(0.06, Math.max(-0.1, this.z + this.vz * dt))
    P.put('can', [az * 0.0035, 0, -ax * 0.0035], [this.x, 0, this.z], 20)
  }
}
