// A circuit an hour north of the city, in the fields: two straights, and a knot of bends between them. Every tuning shop around Tokyo
// had a place like this one, where a car showed what it was worth. This is its shape, the line a good driver takes, and what lies
// beside it. What it looks like is in circuit.js, and who is there in laps.js.
export const HALF = 5.6, // half as wide as the asphalt
  EDGE = 1.1, // how wide a kerb is
  FINISH = 96, // the line where a lap ends
  // the pits, to the right of the finishing straight: from where to where one can drive in there, how deep they are, and the wall between
  // them and the track, which begins with a stack of tyres, for those who can't decide
  PITS = { from: -44, to: 392, deep: 20.4 },
  WALL = { from: 34, to: 322, at: 8.35, thick: 0.15, nose: 5, wide: 1.1 },
  BOXES = { from: 112, to: 302, wide: 5.6, open: [3, 8, 11, 14, 15, 21, 22, 27] }, // a row of them, and which ones aren't shut tonight
  box = (k) => BOXES.from + (k + 0.5) * BOXES.wide, // where the middle of one is
  SOUTH = [300, -11600] // where the finishing straight begins: far enough away that nothing of the city is in sight
// Its bends: metres straight on before, how tight, how far round (to the right is more than nothing), and how long it takes to wind on
// the lock and off again. What is left open is what it takes for the end to meet the beginning.
const CORNERS = [
  ['first', 400, 44, 137, 26],
  ['esses', null, 57, -42, 22],
  ['esses2', 15, 54, 52, 22],
  ['hairpin', 33, 18.8, -170, 17],
  ['arch', 50, 29, 123, 22],
  ['eighty', 19, 80, -69, 28],
  ['hairpin2', 38, 22.8, 171.5, 20],
  ['last', null, 115, 84, 44],
  ['last2', 0, 100, null, 44],
]
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  sm = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  }

// along the bends, with these three for what was left open: two straights in metres, and an angle in degrees
const walk = (open) => {
  let x = 0,
    z = 0,
    way = -Math.PI / 2, // it sets off to the west
    n = 0
  const P = [[0, 0]],
    from = {},
    go = (len, k0, k1) => {
      const m = Math.max(1, Math.round(len / 0.5)),
        d = len / m
      for (let i = 0; i < m; i++) {
        const k = k0 + ((k1 - k0) * (i + 0.5)) / m
        way += (k * d) / 2
        x += Math.sin(way) * d
        z -= Math.cos(way) * d
        way += (k * d) / 2
        P.push([x, z])
      }
    }
  for (const [name, straight, R, round, ease] of CORNERS) {
    const a = ((round ?? open[2]) * Math.PI) / 180,
      k = Math.sign(a) / R
    go(straight ?? open[n++], 0, 0)
    from[name] = P.length / 2
    go(ease, 0, k)
    go(Math.abs(a) * R - ease, k, k)
    go(ease, k, 0)
  }
  return { P, from, miss: [x, z, (way - 1.5 * Math.PI) * 100] }
}
export function shape() {
  // three numbers, three things that have to come out: where it ends, and pointing which way
  let v = [20.6, 585.6, 73.5]
  for (let it = 0; it < 12; it++) {
    const e = walk(v).miss,
      M = [0, 1, 2].map((r) => [0, 0, 0, -e[r]])
    for (let i = 0; i < 3; i++) {
      const q = v.slice()
      q[i] += 0.5
      walk(q).miss.forEach((y, r) => (M[r][i] = (y - e[r]) / 0.5))
    }
    for (let c = 0; c < 3; c++) {
      let p = c
      for (let r = c; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
      ;[M[c], M[p]] = [M[p], M[c]]
      for (let r = 0; r < 3; r++) {
        if (r === c) continue
        const k = M[r][c] / M[c][c]
        for (let q = c; q < 4; q++) M[r][q] -= k * M[c][q]
      }
    }
    v = v.map((x, i) => x + M[i][3] / M[i][i])
  }
  const { P, from } = walk(v)
  return { P: P.map(([x, z]) => [x + SOUTH[0], z + SOUTH[1]]), from }
}

// What a road needs to know to be a circuit. r: the road, from: where its bends begin.
export class Track {
  constructor(r, from) {
    const n = r.n,
      DS = r.L / n,
      at = (a, i) => a[((i % n) + n) % n],
      A = () => new Float32Array(n)
    Object.assign(this, { r, n, DS, from, L: r.L })
    // ---- the line a good driver takes: as wide as it can be, and as straight as it can be. Coarse steps first, then finer ones.
    const w = (this.side = A()),
      rx = Array.from({ length: n }, (_, i) => -r.tz[i]),
      rz = Array.from({ length: n }, (_, i) => r.tx[i]),
      most = HALF - 1.35
    for (const k of [16, 8, 4, 2, 1]) {
      const m = Math.floor(n / k),
        id = (j) => (((j % m) + m) % m) * k,
        q = (j) => {
          const i = id(j)
          return [r.px[i] + rx[i] * w[i], r.pz[i] + rz[i] * w[i]]
        }
      for (let it = 0; it < (k === 1 ? 60 : 260); it++)
        for (let j = 0; j < m; j++) {
          const [a, b, c, d, e] = [q(j - 2), q(j - 1), q(j), q(j + 1), q(j + 2)],
            i = id(j),
            g = [0, 1].map((x) => a[x] - 4 * b[x] + 6 * c[x] - 4 * d[x] + e[x])
          w[i] = clamp(w[i] - (1.5 * (g[0] * rx[i] + g[1] * rz[i])) / 6, -most, most)
        }
      if (k > 1)
        for (let i = 0; i < n; i++) {
          const j = Math.floor(i / k),
            t = (i % k) / k
          if (i % k) w[i] = w[id(j)] * (1 - t) + w[id(j + 1)] * t
        }
    }
    for (let it = 0; it < 6; it++) {
      const s = w.slice()
      for (let i = 0; i < n; i++) w[i] = (at(s, i - 1) + 2 * s[i] + at(s, i + 1)) / 4
    }
    // how tight that line is, and which way it runs across the road
    const X = Array.from({ length: n }, (_, i) => r.px[i] + rx[i] * w[i]),
      Z = Array.from({ length: n }, (_, i) => r.pz[i] + rz[i] * w[i]),
      turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
      way = (i, k) => Math.atan2(at(X, i + k) - at(X, i - k), -(at(Z, i + k) - at(Z, i - k)))
    this.k = A()
    this.over = A()
    for (let i = 0; i < n; i++) {
      this.k[i] = turn(way(i + 2, 2) - way(i - 2, 2)) / Math.hypot(at(X, i + 2) - at(X, i - 2), at(Z, i + 2) - at(Z, i - 2))
      this.over[i] = (at(w, i + 2) - at(w, i - 2)) / (4 * DS)
    }
    // ---- how fast a car can go there with all the grip it has: as fast as the bend allows, late on the brake, early on the gas
    const top = (this.top = A().map((_, i) => Math.min(66, Math.sqrt(9.1 / Math.max(0.0004, Math.abs(this.k[i]))))))
    for (let round = 0; round < 2; round++) {
      for (let i = n - 1; i >= 0; i--) {
        const v = at(top, i + 1),
          used = Math.min(1, (v * v * Math.abs(at(this.k, i + 1))) / 9.1)
        top[i] = Math.min(top[i], Math.sqrt(v * v + 2 * 8.2 * Math.sqrt(Math.max(0.04, 1 - used * used)) * DS))
      }
      for (let i = 0; i < n; i++) {
        const v = at(top, i - 1),
          used = Math.min(1, (v * v * Math.abs(at(this.k, i - 1))) / 9.1),
          pull = Math.min(5.6, 172 / Math.max(8, v)) * Math.sqrt(Math.max(0.02, 1 - used * used)) - 0.0003 * v * v
        top[i] = Math.min(top[i], Math.sqrt(Math.max(9, v * v + 2 * pull * DS)))
      }
    }
    // how much straight road there is left at every place, for those who want to pass somebody
    this.room = A()
    for (let i = 2 * n - 1, m = 0; i >= 0; i--) {
      m = Math.abs(this.k[i % n]) > 0.006 ? 0 : Math.min(900, m + DS)
      this.room[i % n] = m
    }
    // ---- What lies beside it. How far off the rails are: far on the outside of a bend, close on the straights, and never nearer to
    // another piece of the track than to this one.
    const bend = A()
    for (let i = 0; i < n; i++) for (let k = -22; k <= 8; k++) bend[i] += at(r.kap, i + k) / 31
    const others = Array.from({ length: n }, (_, i) => {
        // (what is further away than that is in nobody's way)
        const list = []
        for (let j = 0; j < n; j += 2) {
          const x = r.px[j] - r.px[i],
            z = r.pz[j] - r.pz[i]
          if (x * x + z * z < 4900 && Math.abs(((i - j + 1.5 * n) % n) - n / 2) > 24) list.push(j)
        }
        return list
      }),
      free = (i, side) => {
        for (let q = HALF + 4; q < 34; q += 0.5) {
          const x = r.px[i] + rx[i] * q * side,
            z = r.pz[i] + rz[i] * q * side
          if (others[i].some((j) => Math.hypot(r.px[j] - x, r.pz[j] - z) < q + 1.4)) return q - 0.5
        }
        return 34
      }
    this.rail = [-1, 1].map((side) => {
      const want = A()
      for (let i = 0; i < n; i++) {
        const s = i * DS,
          out = clamp((-side * bend[i]) / 0.013, 0, 1), // on the outside of a bend, and how much of a bend it is
          home = sm(FINISH - 130, FINISH - 62, s) * (1 - sm(WALL.to, WALL.to + 44, s)) // the finishing straight has people on both sides
        want[i] = HALF + 6 + 14 * out ** 0.7
        want[i] += (HALF + (side > 0 ? 2.6 : 3.4) - want[i]) * home
        want[i] = Math.min(want[i], free(i, side))
      }
      const low = want.map((_, i) => Math.min(...Array.from({ length: 11 }, (_, k) => at(want, i + k - 5))))
      let q = low
      for (let it = 0; it < 14; it++) q = q.map((v, i) => (at(q, i - 1) + 2 * v + at(q, i + 1)) / 4)
      return q.map((v) => side * v)
    })
    // kerbs where the line touches the edge, and gravel where one ends up without it
    this.kerb = [-1, 1].map((side) => {
      let q = A().map((_, i) => (side * w[i] > HALF - 1.9 && Math.abs(at(bend, i + 11)) + Math.abs(bend[i]) > 0.002 ? 1 : 0))
      q = q.map((_, i) => Math.max(...Array.from({ length: 9 }, (_, k) => at(q, i + k - 4))))
      return q
    })
    this.gravel = [-1, 1].map((side) => {
      let q = A().map(
        (_, i) => clamp((-side * bend[i] - 0.0045) / 0.006, 0, 1) * (Math.abs(this.rail[side < 0 ? 0 : 1][i]) > HALF + 9 ? 1 : 0),
      )
      for (let it = 0; it < 6; it++) q = q.map((v, i) => (at(q, i - 1) + 2 * v + at(q, i + 1)) / 4)
      return q
    })
  }
  // any of these at a place along it
  val(a, s) {
    const f = (((s % this.L) + this.L) % this.L) / this.DS,
      i = Math.floor(f) % this.n,
      j = (i + 1) % this.n
    return a[i] + (a[j] - a[i]) * (f - Math.floor(f))
  }
  // metres along it, counted from the finishing straight: a little less than nothing just before that begins
  near(s) {
    return ((((s + this.L / 2) % this.L) + this.L) % this.L) - this.L / 2
  }
  // how much of the pits there is beside it here, from 0 to 1
  open(s) {
    const q = this.near(s)
    return sm(PITS.from, PITS.from + 50, q) * (1 - sm(WALL.to + 8, PITS.to, q))
  }
  // From where to where one can drive there. Along the pits there is a wall in between, and d says on which side of it you are.
  walls(s, d = 0) {
    const q = this.near(s),
      left = this.val(this.rail[0], s),
      right = this.val(this.rail[1], s),
      far = right + (PITS.deep - right) * this.open(s)
    if (q < WALL.from || q > WALL.to) return [left, far]
    const half = q < WALL.from + WALL.nose ? WALL.wide : WALL.thick
    return d < WALL.at ? [left, WALL.at - half] : [WALL.at + half, far]
  }
  // how far a point has got into the tyres where that wall begins, coming from the front
  block(s, d) {
    const q = this.near(s) - WALL.from,
      side = WALL.wide - Math.abs(d - WALL.at)
    return q > 0 && q < WALL.nose && side > 0 && q < side + 0.3 ? q : 0
  }
  // What is under a wheel there: [how much it holds, how much it holds back, how rough it is, and its name]
  under(s, d) {
    const over = Math.abs(d) - HALF
    if (over <= 0) return ROAD
    const side = d < 0 ? 0 : 1
    if (over < EDGE && this.val(this.kerb[side], s) > 0.5) return KERB
    if (side && this.open(s) > 0.02 && d < this.walls(s, d)[1] + 1) return PAVED
    return over > 1.8 && this.val(this.gravel[side], s) > 0.35 ? GRAVEL : GRASS
  }
}
export const ROAD = [1, 0, 0, 'road'],
  KERB = [0.92, 0, 0.5, 'kerb'],
  PAVED = [0.9, 0.004, 0.06, 'paved'],
  GRASS = [0.52, 0.07, 0.4, 'grass'],
  GRAVEL = [0.6, 0.2, 0.9, 'gravel']
// how long a lap took, as it is written there: 1'18"42
export const clock = (t) => {
  if (!Number.isFinite(t) || t === null) return ''
  const c = Math.floor(t * 100 + 1e-6)
  return `${Math.floor(c / 6000)}'${String(Math.floor(c / 100) % 60).padStart(2, '0')}"${String(c % 100).padStart(2, '0')}`
}
