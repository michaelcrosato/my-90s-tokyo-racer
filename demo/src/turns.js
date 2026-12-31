// How a car gets out of wherever somebody has left it: forwards, backwards and round, as one does at a parking area. It looks for the
// shortest way that touches nothing, and it does so by trying: a metre straight on, to the left or to the right, ahead or back, and
// from wherever that gets it once more, the most promising place first.

// how big a coupe, a saloon, a truck and a bus are: half the length, and half the width
export const HALF = [2.2, 2.32, 3.4, 5.25],
  WIDE = [0.86, 0.85, 1.08, 1.2],
  STEP = 0.25 // a way is a list of places this far apart
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  TRIES = 20000,
  // The rear wheels go where they point, and everything else turns around them. So on its way a car is where the middle of its rear axle
  // is: this far behind its own middle, and on circles no smaller than this one.
  AXLE = 1.25,
  ROUND = 4.8,
  AIR = 0.1, // on every side; but a bumper may be over the kerb for a moment, or nobody would ever get away from one
  OVER = 0.2,
  // all round the car, because the corner of a wall may be between two of its own
  RIM = Array.from({ length: 10 }, (_, i) => AXLE - HALF[0] - AIR + (i * 2 * (HALF[0] + AIR)) / 9).flatMap((x, i) => [
    [x, -WIDE[0] - AIR],
    [x, WIDE[0] + AIR],
    ...(i % 9 ? [] : [[x, 0]]),
  ])

// a place on the way: how far along, how far to the right, and which way the nose points
const on = ([at, d, psi], k, far) => {
  const p = psi + k * far
  return k
    ? [at + (Math.sin(p) - Math.sin(psi)) / k, d - (Math.cos(p) - Math.cos(psi)) / k, p]
    : [at + Math.cos(psi) * far, d + Math.sin(psi) * far, psi]
}

// from: [at, d, psi]. walls(at): how far it is free there, as [left, right]. cars: whoever stands about, as [at, d, psi, half as long,
// half as wide]. lanes: between which two d it should end up, pointing along the road. Says how to drive, as [{ back, P }], or null.
export function way_out([at0, d0, psi0], walls, cars, lanes) {
  const from = [at0 - AXLE * Math.cos(psi0), d0 - AXLE * Math.sin(psi0), psi0],
    middle = ([at, d, psi]) => [at + AXLE * Math.cos(psi), d + AXLE * Math.sin(psi), psi],
    // the walls, once and for all
    NEAR = 40,
    W = Array.from({ length: NEAR * 8 + 1 }, (_, i) => walls(from[0] - NEAR + i / 4)),
    // how deep it would stand in something
    deep = ([at, d, psi]) => {
      const c = Math.cos(psi),
        s = Math.sin(psi)
      let most = 0
      for (const [x, y] of RIM) {
        const a = at + x * c - y * s,
          b = d + x * s + y * c,
          w = W[Math.round((a - from[0] + NEAR) * 4)]
        if (!w) return 9
        most = Math.max(most, w[0] - b, b - w[1])
        for (const [oa, od, op, l, h] of cars) {
          const u = a - oa,
            v = b - od,
            co = Math.cos(op),
            si = Math.sin(op)
          most = Math.max(most, Math.min(l - Math.abs(u * co + v * si), h - Math.abs(v * co - u * si)))
        }
      }
      return most
    },
    // if it touches something already, it may do so until it is away from there
    may = Math.max(deep(from), OVER) + 0.02,
    left = ([, d, psi]) => Math.max(ROUND * Math.max(0, Math.abs(turn(psi)) - 0.11), lanes[0] - d, d - lanes[1], 0),
    key = (q) => `${Math.round(q.p[0] * 2)},${Math.round(q.p[1] * 2)},${q.n},${q.back}`,
    // the most promising one comes out first
    heap = [],
    put = (q) => {
      let i = heap.push(q) - 1
      while (i) {
        const up = (i - 1) >> 1
        if (heap[up].f <= q.f) break
        heap[i] = heap[up]
        i = up
      }
      heap[i] = q
    },
    take = () => {
      const top = heap[0],
        q = heap.pop()
      if (!heap.length) return top
      let i = 0
      for (;;) {
        let k = 2 * i + 1
        if (k >= heap.length) break
        if (k + 1 < heap.length && heap[k + 1].f < heap[k].f) k++
        if (heap[k].f >= q.f) break
        heap[i] = heap[k]
        i = k
      }
      heap[i] = q
      return top
    },
    seen = new Map()
  put({ p: from, n: 0, back: null, k: 0, g: 0, f: left(from), was: null })
  for (let i = 0; i < TRIES && heap.length; i++) {
    const q = take()
    if (left(q.p) <= 0) {
      const legs = []
      for (let o = q; o.was; o = o.was) {
        if (!legs.length || legs[0].back !== o.back) legs.unshift({ back: o.back, P: [] })
        for (let s = 1; s > 0; s -= STEP) legs[0].P.unshift(on(o.was.p, o.k, o.back ? -s : s))
        legs[0].start = o.was.p
      }
      return legs.map(({ back, P, start }) => ({ back, P: [start, ...P].map(middle) }))
    }
    for (const back of [false, true])
      for (const k of [0, -1 / ROUND, 1 / ROUND]) {
        const go = back ? -1 : 1,
          p = on(q.p, k, go),
          o = {
            p,
            n: q.n + (k ? Math.sign(k) * go : 0),
            back,
            k,
            g: q.g + (back ? 1.15 : 1) + (q.back !== null && back !== q.back ? 2.5 : 0) + (k !== q.k ? 0.1 : 0),
            was: q,
          },
          id = key(o)
        if (seen.get(id) <= o.g || deep(p) > may || deep(on(q.p, k, go / 2)) > may) continue
        seen.set(id, o.g)
        o.f = o.g + left(p)
        put(o)
      }
  }
  return null
}
