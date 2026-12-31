// How much of a picture there is time for. A tape has sixty of them a second, and each is made of several exposures of the whole scene: sixteen on a good
// graphics card, two on a tablet that is six years old, and there they have half as many dots across as well. (That costs little: a tape shows no more than 290
// lines across.) Nobody has to choose. This watches how long pictures take, goes down quickly when they come late, up slowly when there is room, and remembers
// for next time where it has settled.
//
// Two things make that harder than it sounds. A browser says that a picture is finished when it gets round to it, which may be a good while after it was: so
// what counts is whether they come on time, and how much longer one takes on another level. And a phone that saves its battery shows only thirty pictures a
// second, however little there is to do.

// How many exposures, and which share of the dots across each of them has. Compared with a picture made of 64 exposures, eight of half the width are as good
// as four whole ones at night and better than six by day, and as much work as four (NOTES, *What a picture costs*). So the width comes back last.
export const LEVELS = [
  [2, 0.5],
  [3, 0.5],
  [4, 0.5],
  [6, 0.5],
  [8, 0.5],
  [12, 0.5],
  [12, 0.75],
  [16, 0.75],
  [16, 1],
]
export const FIRST = { coarse: 3, fine: 5 } // where to begin, on something one touches and on anything else, the first time

const WATCH = 40 // so many pictures are looked at before anything is changed

export class Pace {
  // level: where to begin. work(level): how many dots of the scene that is.
  constructor(level, work) {
    this.level = Math.min(LEVELS.length - 1, Math.max(0, Math.round(level)))
    this.work = work
    this.each = 0 // milliseconds for a million dots, once two levels have been seen
    this.slow = false // the screen itself has only thirty pictures a second
    this.limit = LEVELS.length // the level that was too much last time,
    this.wait = 30 // for so many seconds nobody tries it again,
    this.until = 0 // which is until then
    this.since = -99
    this.settled = null // the level that has held for a while
    this.age = [0, 0] // pictures, and milliseconds
    this.start()
  }
  start() {
    this.n = this.late = this.time = this.slips = this.all = 0
    this.gaps = []
    this.gpu = this.cpu = 0
  }
  // How long the last picture took: for this program, and then until it was there, or since the one before it was.
  took(cpu, gpu) {
    if (cpu !== null) this.cpu += (cpu - this.cpu) * (this.cpu ? 0.1 : 1)
    if (gpu !== null) this.gpu += (gpu - this.gpu) * (this.gpu ? 0.1 : 1)
  }
  // Another picture has been drawn. now: seconds. gap: milliseconds since the one before. T: how long one picture of this kind of camera should take.
  // Says which level to go to, or nothing.
  step(now, gap, T) {
    const { level, work } = this
    // (the very first ones say nothing: the graphics card is still learning its shaders, and nobody knows yet how this browser reports)
    this.age[0]++
    this.age[1] += gap
    if (this.age[0] < 5 || this.age[1] < 600) {
      this.start()
      return null
    }
    this.n++
    this.time += gap / 1000
    this.gaps.push(gap)
    if (gap > (this.slow ? 2 : 1) * T * 1.5) this.late++
    // (far too slow is far too slow, and one doesn't have to watch that for long)
    if (this.n < (this.gpu > T * 12 ? 2 : this.gpu > T * 3 ? 6 : WATCH)) return null
    const gaps = this.gaps.sort((a, b) => a - b),
      tick = gaps[gaps.length >> 2],
      late = this.late / this.n,
      held = this.time
    this.slips += this.late
    this.all += this.n
    // One picture in fourteen that comes late is no disaster, but if it goes on like that for some seconds, one sees it.
    const limps = this.all >= WATCH * 6 && this.slips > this.all * 0.07
    if (this.all >= WATCH * 6) this.slips = this.all = 0
    this.gaps = []
    this.n = this.late = 0
    this.learn()
    // Every picture is late, but not because of the pictures: then it is the screen.
    if (tick < T * 1.4) this.slow = false
    else if (tick < T * 2.4 && this.gpu < T * 0.95 && this.cpu < T * 0.7) {
      if (!this.slow) {
        this.slow = true
        this.slips = this.all = 0 // (none of them was late, then)
        return null
      }
    }
    const room = this.slow ? T * 2 : T
    if (late > 0.3 || limps) {
      this.time = 0
      if (level === 0) return null
      // As far down as it takes. And what has only just been tried isn't tried again so soon.
      if (now - this.since < 20) this.wait = Math.min(960, this.wait * 2)
      this.limit = level
      this.until = now + this.wait
      let to = level - 1
      const want = work(level) * Math.max(0.1, (room * 0.8) / Math.max(this.gpu, this.cpu, room))
      while (late > 0.3 && to > 0 && work(to) > want) to--
      return this.go(to, now)
    }
    if (late > 0.04) {
      this.time = 0
      return null
    }
    if (held > 20) this.settled = level
    const next = level + 1
    if (held < 4 || next >= LEVELS.length || (next >= this.limit && now < this.until)) return null
    // Is there room for more? If nobody knows yet what more costs, it has to be tried. Otherwise it has to fit in with what the browser says, or, now and
    // then, at least with what there is to do, because of what the browser says some of it may only be waiting. And if there has been plenty of room for half
    // a minute, what one thinks one knows is wrong.
    const all = (this.each * work(next)) / 1e6,
      more = this.gpu + (this.each * (work(next) - work(level))) / 1e6,
      fits = this.each ? more < room * 1.05 || (held > 12 && all < room * 0.8) : this.gpu < room * 1.1
    if (fits || (held > 25 && this.gpu < room * 0.6)) return this.go(next, now)
    return null
  }
  go(to, now) {
    this.last = [this.level, this.gpu]
    this.level = to
    this.since = now
    this.start()
    return to
  }
  // what the dots cost, from this level and the one before
  learn() {
    if (!this.last || !this.gpu) return
    const [was, ms] = this.last,
      d = this.work(this.level) - this.work(was),
      each = Math.max(0, ((this.gpu - ms) / d) * 1e6)
    if (d && ms) this.each = this.each ? this.each * 0.5 + each * 0.5 : each
    this.last = null
  }
}
