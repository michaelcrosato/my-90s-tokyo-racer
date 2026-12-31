// What is kept of the nights for the next one: the car, the tapes on the shelf, and the one in the camera. Their names stand in hub:saves
// (hub.json) as well, and that is why 52in1 has them on every device its player signs in on. It does all of it by itself, as long as the
// game sticks to the rules of https://52in1.com/lib/hub/saves.md, and here is where it does:
//
// - Until somebody plays, nothing is written. Whoever only looks in leaves everything as it was.
// - Each of the three is one value, stored whole, and only if there is something new in it.
// - Each says which form it has: `v`, one more whenever what is in it changes. The older forms are read for good.
// - What can't be read, because it is broken or comes from a newer build, stays as it is until whoever plays agrees that it goes. The deck
//   asks them (`ask` in dash.js).
//
// How the dashboard is set is none of the three. That stays on its device (dash.js), because a phone has no use for a computer's volume.
export const NAMES = { car: 'night-tape.car', shelf: 'night-tape.shelf', tape: 'night-tape.tape' }
// The second form, since December 31, 2026: a tape knows its number and the name of the road it stopped on, and the car which weather and
// which hour its driver likes. The first one had no `v`, and a place in it was one number along all the roads there were (`spot` in app.js).
// What was in the first is still in the second, so that a page somebody has left open since then can read it as well.
export const FORM = 2

const num = Number.isFinite,
  box = (o) => !!o && typeof o === 'object' && !Array.isArray(o),
  form = (o) => box(o) && (o.v === undefined || Number.isInteger(o.v)),
  // what there has to be in each of them, or it is broken. (On the shelf every card has a form of its own.)
  WHOLE = {
    car: (o) => form(o) && box(o.fitted) && num(o.km),
    shelf: (o) => Array.isArray(o),
    tape: (o) => form(o) && num(o.S) && num(o.clock) && box(o.tape) && num(o.tape.t) && num(o.tape.m) && Array.isArray(o.tape.marks),
  }

export class Saves {
  constructor() {
    this.text = {} // each of them as it is stored now
    this.lost = {} // which of them can't be read, and why: `broken` or `newer`
    this.playing = false
    for (const name in NAMES) this.read(name)
  }
  // what is kept under this name, or null
  read(name) {
    let text = null,
      o = null
    try {
      text = localStorage.getItem(NAMES[name])
    } catch {
      /* no storage here: then nothing is kept, and that is all */
    }
    this.text[name] = text
    try {
      o = JSON.parse(text)
    } catch {
      /* then it isn't whole either */
    }
    const why = text === null ? null : o?.v > FORM ? 'newer' : WHOLE[name](o) ? null : 'broken'
    if (!why) delete this.lost[name]
    else this.lost[name] = why
    return why ? null : o
  }
  // Somebody begins something, and from here on it is kept. Says no as long as there is something that can't be read, and they haven't agreed
  // that it goes.
  begin(agreed = false) {
    const lost = Object.keys(this.lost)
    if (lost.length && !agreed) return false
    this.lost = {}
    this.playing = true
    for (const name of lost) this.write(name, null)
    return true
  }
  // Stores it, and says whether it is stored. null: there is nothing in it that anybody would miss, so nothing is there.
  // by_hand: somebody has changed what they had, and for that they don't have to drive off first.
  write(name, o, by_hand = false) {
    const was = this.text[name] ?? null
    if (this.lost[name] || !(this.playing || (by_hand && was !== null))) return false
    const text = o === null ? null : JSON.stringify(o)
    if (text === was) return true
    try {
      if (text === null) localStorage.removeItem(NAMES[name])
      else localStorage.setItem(NAMES[name], text)
    } catch {
      return false // it is full, or there is none: the night goes on without it
    }
    this.text[name] = text
    return true
  }
}
