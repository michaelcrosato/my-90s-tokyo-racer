import { LIST, ROUNDS, Round } from './rounds.js'
import { t } from './lang.js'

// Nights with others, as 52in1 deals them (its session protocol, https://52in1.com/lib/hub/README.md). There is no menu for it:
// the hub opens the page, says what is played, and the page is on the road straight away.
//   parallel   everybody has a cassette of five minutes, and the one with the most moments on it is the one to watch
//   ghost      the same, and the others are there too, see-through, as if two tapes had been laid on top of each other
//   moments    one of the short jobs in rounds.json
const hub = globalThis.AIHub,
  CASSETTE = 5 * 60,
  RATE = 1000 / 30
// asked at once, before anything is loaded: the hub waits ten seconds for it
export const joining = hub?.active ? hub.connect({ mode: ['parallel', 'ghost', 'moments'], seats: [1, 4] }) : null

export class Together {
  // told: what the page wants to know: { start, end }
  constructor(D, info, told) {
    Object.assign(this, { D, info, over: false, sent: false, on: false, said: 0 })
    const { sim, night } = D
    // the same showers for everybody; and a job has to be the same job every time, so there it is dry
    sim.weather.mode = info.mode === 'moments' ? 'dry' : 'change'
    sim.weather.seed = hub.seed % 99991
    night.road()
    night.live = true
    night.firm = info.mode === 'moments'
    this.job = null
    if (info.mode === 'moments') this.deal(info.moment)
    else {
      sim.tape.fresh()
      if (info.mode === 'ghost') this.meet()
    }
    night.set('wait')
    hub.on('start', told.start)
    hub.on('time-up', () => this.finish(true))
    hub.on('end', () => {
      this.over = true
      clearInterval(this.beat)
      told.end()
    })
  }
  // everything is in its place
  ready() {
    hub.ready()
  }
  deal(id) {
    const { sim } = this.D
    this.job = new Round(sim, id)
    this.looks = this.job.it.looks
    // nobody takes the wheel for you while there is something to win
    sim.loner = !this.looks
  }

  // ---------------------------------------------------------------- the others
  meet() {
    const { sim } = this.D
    this.others = new Map()
    this.info.players
      .filter((p) => p.id !== this.info.me)
      .forEach((p, i) => this.others.set(p.id, { c: sim.ghost(i, p.color), sent: -Infinity }))
    hub.on('message', (m, from, { sent }) => {
      const g = this.others.get(from)
      if (!g || !Array.isArray(m) || !m.every(Number.isFinite) || sent <= g.sent) return
      Object.assign(g, { sent, s: m[0], d: m[1], v: m[2], vd: m[3], psi: m[4], brake: m[5] })
    })
    hub.on('leave', ({ id }) => {
      const g = this.others.get(id)
      if (g) g.c.off = true
      this.others.delete(id)
    })
    // thirty times a second, however many pictures a second this machine makes: where the car is by now, not where it last was drawn
    this.beat = setInterval(() => {
      if (!this.on || this.over) return
      const { me, net } = sim,
        late = Math.min(0.25, (performance.now() - this.stepped) / 1000),
        r = (x, n) => Math.round(x * n) / n
      hub.send(
        [
          r(net.go(me.s, me.v * late, me.d < -0.6), 100),
          r(me.d + me.vd * late, 100),
          r(me.v, 100),
          r(me.vd, 100),
          r(me.psi, 1000),
          r(me.brake, 10),
        ],
        { reliable: false },
      )
    }, RATE)
  }
  // They are shown where they are by now, going by how fast they were. When word comes that this was a little wrong, they drift there.
  move(dt) {
    const { sim } = this.D,
      { net } = sim,
      now = hub.time()
    for (const g of this.others.values()) {
      if (g.s === undefined) continue
      const { c } = g,
        late = Math.min(1.5, Math.max(0, (now - g.sent) / 1000)),
        to = net.go(g.s, g.v * late, g.d < -0.6),
        there = g.d + g.vd * Math.min(0.5, late)
      Object.assign(c, { v: g.v, vd: g.vd, psi: g.psi, brake: g.brake })
      if (!c.off) {
        sim.carry(c, g.v * dt, g.d < -0.6)
        c.d += g.vd * dt
      }
      const [ds, dd] = net.between(c.s, c.d, to, there, 120)
      if (c.off || !Number.isFinite(ds) || Math.abs(ds) > 50) Object.assign(c, { off: false, s: to, d: there })
      else {
        const k = 1 - Math.exp(-6 * dt)
        c.s = net.go(c.s, ds * k, g.d < -0.6)
        c.d += dd * k
      }
    }
  }
  // once for every picture: where everybody is on it
  drawn() {
    if (!this.others) return
    const { sim } = this.D,
      { net, me } = sim
    hub.drawn(this.info.me, ...net.pos(me.s, me.d, 0))
    for (const [id, g] of this.others) if (!g.c.off) hub.drawn(id, ...net.pos(g.c.s, g.c.d, 0))
  }

  // ---------------------------------------------------------------- every step of the night
  step(dt) {
    const { night, sim } = this.D
    this.stepped = performance.now()
    if (this.over) return
    if (!this.on) {
      if (hub.time() < 0) return
      this.on = true
      if (this.job) this.job.from = sim.t
      night.set('drive')
    }
    if (this.others) this.move(dt)
    if (this.job) {
      this.job.step(dt)
      if (this.job.over) this.finish()
      return
    }
    const n = sim.tape.marks.length
    if (hub.time() - this.said > 900) {
      this.said = hub.time()
      hub.progress({ score: n, label: t('play.moments', { count: n }) })
    }
    if (hub.time() > CASSETTE * 1000) this.finish()
  }
  finish(called) {
    if (this.sent || this.over) return
    if (this.job) {
      if (called) this.job.late()
      this.sent = true
      hub.result({ ...this.job.over, time: Math.max(0, Math.round(hub.time())), label: t('label.' + this.job.is.label) })
      return
    }
    this.sent = true
    const c = this.D.sim.tape.card()
    hub.result({ score: this.D.sim.tape.marks.length, stats: { km: c.km.toFixed(1) } })
  }
}

// One of the jobs, with no hub: for trying them out. The address says which, as in #play=thread, or #play=all for one after another.
export class Alone {
  constructor(D, id) {
    this.D = D
    D.night.firm = true
    this.list = LIST[id] ? [id] : Object.keys(LIST).filter((k) => LIST[k].kind === 'moment')
    this.at = -1
    this.next()
  }
  next() {
    const { night, sim } = this.D
    this.at = (this.at + 1) % this.list.length
    sim.weather.mode = 'dry'
    night.road()
    this.job = new Round(sim, this.list[this.at])
    sim.loner = !ROUNDS[this.job.id].looks
    this.looks = this.job.it.looks
    this.wait = 2.6
    night.set('wait')
  }
  step(dt) {
    const { night, sim } = this.D
    if (this.wait > 0) {
      this.wait -= dt
      if (this.wait > 0) return
      if (this.job.over) return this.next()
      this.job.from = sim.t
      night.set('drive')
    }
    this.job.step(dt)
    if (!this.job.over && this.job.left <= 0) this.job.late()
    if (this.job.over) this.wait = 2.6
  }
  // what to do, in the words of rounds.json
  get words() {
    const { is, over, score } = this.job,
      done = over ? `${over.score} / ${is.target}` : `${score} / ${is.target}  ·  ${Math.max(0, Math.ceil(this.job.left))} s`
    if (this.wait > 0 && !over) return [is.verb, '', is.goal]
    return over ? [over.won === false ? '✕' : '●', '', done] : [done]
  }
}
