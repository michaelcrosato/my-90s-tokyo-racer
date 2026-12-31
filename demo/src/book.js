import { SLOTS, STOCK, JOBS, find, tune, voice } from './parts.js'
import { FORM } from './saves.js'

// The booklet that belongs to the car: what is screwed on, how far it has come, what is in its tank, and one stamp for everything the two of you
// have seen. It is the only thing in the game that goes on from one tape to the next, and so it is what there is to work towards.
//
// There is no money yet. Everything has a price of `null` and nobody asks for one: the purse is bottomless, and every part may be had by
// everybody. That is decided in one place: `may` says whether something can be had and what is missing, `pay` takes the money. As soon as a part
// has a price (yen) or `needs` (stamps), and `purse` is a number, the sheets in the garages say so by themselves (order.js), and nothing else
// has to be changed.
const TANK = 70, // litres
  RESERVE = 7 // it never gets emptier than that: nobody stands on the bridge at three in the morning because of a game
export const STAMPS = ['park', 'bridge', 'circuit', 'pass', 'sea', 'crossing', 'rain', 'dawn', 'convoy', 'clean', 'shops', 'roads']
// which moment on the tape (tape.js) earns which of them
const EARNS = {
  stop: 'park',
  bridge: 'bridge',
  lap: 'circuit',
  summit: 'pass',
  sea: 'sea',
  scramble: 'crossing',
  wet: 'rain',
  dawn: 'dawn',
  convoy: 'convoy',
  all: 'roads',
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  round = (x, k) => Math.round(x * 10 ** k) / 10 ** k,
  DUST = [0.2, 0.175, 0.14]

export class Book {
  // kept: what it said the last time, or null. store: where it goes when there is something new in it (saves.js)
  constructor(kept = null, store = () => {}) {
    this.store = store
    this.purse = null // yen, or null for as much as anybody could want
    this.fitted = { ...STOCK }
    this.owned = [] // what has been bought once: it lies in the garage, and going back to it costs nothing
    this.stamps = {} // which, and on what day: { pass: seconds on the camcorder's clock }
    this.km = 0
    this.tank = 46
    this.dirt = 0 // from 0 to 1
    this.charm = false
    this.been = [] // at which of the five
    this.spent = 0
    this.night = null // which weather and which hour its driver likes, as set on the dashboard: { sky, clock }
    this.unpack(kept)
  }
  // ---------------------------------------------------------------- what may be had, and what it costs
  price(id) {
    const o = find(id) || JOBS.find((j) => j.id === id)
    return this.owned.includes(id) || id === this.fitted[o?.slot] ? 0 : (o?.price ?? 0)
  }
  // Can this be had? { ok, short: so much money is missing, needs: these stamps are }
  may(id) {
    const o = find(id) || JOBS.find((j) => j.id === id),
      price = this.price(id),
      short = this.purse === null ? 0 : Math.max(0, price - this.purse),
      needs = (o?.needs || []).filter((n) => !this.stamps[n])
    return { ok: !!o && !short && !needs.length, price, short, needs }
  }
  pay(yen) {
    if (this.purse !== null) this.purse = Math.max(0, this.purse - yen)
    this.spent += yen
  }
  // Screws it on: { parts: { slot: id }, jobs: [id] }. What may not be had stays where it was.
  fit({ parts = {}, jobs = [] }) {
    for (const [slot, id] of Object.entries(parts)) {
      const p = find(id)
      if (p?.slot !== slot || !this.may(id).ok) continue
      this.pay(this.price(id))
      for (const q of [this.fitted[slot], id]) if (q !== STOCK[slot] && !this.owned.includes(q)) this.owned.push(q)
      this.fitted[slot] = id
      // (nobody gives a car back dirty after painting it)
      if (slot === 'paint') this.dirt = 0
    }
    for (const id of jobs) {
      if (!this.may(id).ok) continue
      this.pay(this.price(id))
      if (id === 'fill') this.tank = TANK
      if (id === 'wash') this.dirt = 0
      if (id === 'charm') this.charm = !this.charm
    }
    this.keep()
  }

  // ---------------------------------------------------------------- the road
  // ds metres further. hard: how much of its power that took, from 0 to 1
  roll(ds, hard, wet) {
    const km = ds / 1000
    this.km += km
    this.tank = Math.max(RESERVE, this.tank - km * (0.07 + 0.26 * hard))
    this.dirt = clamp(this.dirt + km * (wet ? 0.02 : 0.007), 0, 1)
  }
  // Something happened that is worth remembering. Says which stamp that was, if it was one.
  moment(m) {
    const name = m.kind === 'clean' && m.n >= 20 ? 'clean' : EARNS[m.kind]
    return name ? this.stamp(name, m.clock) : null
  }
  stamp(name, clock) {
    if (this.stamps[name] !== undefined || !STAMPS.includes(name)) return null
    this.stamps[name] = Math.round(clock || 0)
    this.keep()
    return name
  }
  // it has stood in front of one of the five in town
  visit(shop, clock) {
    if (!this.been.includes(shop)) this.been.push(shop)
    return this.been.length > 4 ? this.stamp('shops', clock) : null
  }

  // ---------------------------------------------------------------- the car
  // how it drives, sounds and looks now. stock: as it left the factory, for whoever wants to be compared with others
  dress(sim, stock = false) {
    const on = stock ? STOCK : this.fitted,
      { me, drive } = sim,
      paint = find(on.paint) || find(STOCK.paint),
      dirt = stock ? 0 : this.dirt * 0.42
    sim.stock = stock
    drive.refit(tune(on))
    sim.voice = voice(on)
    me.col = paint.col.map((c, i) => c + (DUST[i] - c) * dirt)
    me.flake = dirt > 0.2 ? 0 : paint.flake
    me.rim = find(on.wheels)?.rim || [0.62, 0.6, 0.55]
    me.kind = { 'wing.street': 5, 'wing.gt': 6 }[on.wing] || 1 // (cars.js)
    sim.charm = !stock && this.charm
  }

  // ---------------------------------------------------------------- kept for the next night
  // Is there anything in it that somebody would miss? A car that has only been looked at is as good as the next one.
  get worth() {
    const { km, owned, been, stamps, spent, charm } = this
    return km > 0.2 || spent > 0 || charm || owned.length + been.length + Object.keys(stamps).length > 0
  }
  pack() {
    const { purse, fitted, owned, stamps, km, tank, dirt, charm, been, spent, night } = this
    return {
      ...{ v: FORM, purse, fitted, owned, stamps },
      ...{ km: round(km, 3), tank: round(tank, 2), dirt: round(dirt, 4), charm, been, spent },
      ...(night && { night }),
    }
  }
  // (whatever somebody has written into it by hand, or an older game: only what makes sense counts)
  unpack(o) {
    if (!o || typeof o !== 'object') return
    for (const s of SLOTS) if (find(o.fitted?.[s])?.slot === s) this.fitted[s] = o.fitted[s]
    if (Array.isArray(o.owned)) this.owned = [...new Set(o.owned)].filter((id) => find(id))
    for (const n of STAMPS) if (Number.isFinite(o.stamps?.[n])) this.stamps[n] = o.stamps[n]
    if (Array.isArray(o.been)) this.been = o.been.filter((n) => typeof n === 'string').slice(0, 9)
    if (Number.isFinite(o.km)) this.km = Math.max(0, o.km)
    if (Number.isFinite(o.tank)) this.tank = clamp(o.tank, RESERVE, TANK)
    if (Number.isFinite(o.dirt)) this.dirt = clamp(o.dirt, 0, 1)
    if (Number.isFinite(o.spent)) this.spent = Math.max(0, o.spent)
    if (Number.isFinite(o.purse)) this.purse = Math.max(0, o.purse)
    if (typeof o.night?.sky === 'string' && Number.isFinite(o.night.clock)) this.night = { sky: o.night.sky, clock: o.night.clock }
    this.charm = o.charm === true
  }
  keep(by_hand) {
    this.store(this.worth ? this.pack() : null, by_hand)
  }
  // Somebody has turned the weather or the clock, and for that they don't have to drive off first.
  likes(night) {
    this.night = night
    this.keep(true)
  }
}
