import * as THREE from 'three/webgpu'
import { curve } from './shapes.js'
import { shape, Track } from './track.js'
import { hills, shore, TAME } from './hills.js'
import pass from './pass.json'

// The roads. A place on them is one number, S: every road has a stretch of S to itself, so S says which road and how far
// along it. d is how far to the right of the middle. Everybody drives on the left here, and one way: the roads leave the loop on
// its outer side and come back to it there, and which one you take depends on the lane you are in. Out in the country a road has one lane for
// each way (`narrow` says from where to where), and what comes towards you comes in the right one.
export const DS = 2,
  LANE = 3.44,
  EDGE = 3.42, // the white line at the side of a road with two lanes
  KERB = 0.78, // from that line to the foot of the wall
  OPEN = 38, // where a road splits, both halves are one surface for this long. Then there is a nose between them.
  APART = 1 / 1200, // how they draw apart: metres to the side for every metre along, squared
  // the drums before that nose, on the line between the two: how far along, and where across
  DRUMS = [25, 28.2, 31.4].map((q) => [q, -0.01 - (q * q * APART) / 2])
export const SHUTTER = 21, // in the garage: metres from its back wall to the shutter, and to the middle of your car
  BAY = 6.2
export const LOT_Y = 1.6 // how high the parking area lies, over a sea at -5
const PAD = 400 // between two roads in S, so that the lamps of one never reach the other by mistake
const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const mod = (a, n) => ((a % n) + n) % n

// even steps along a line of points
const even = (P, ring) => {
  const D = [0]
  for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
  const n = Math.round(D.at(-1) / DS)
  let j = 0
  return Array.from({ length: ring ? n : n + 1 }, (_, i) => {
    const s = (i / n) * D.at(-1)
    while (j < P.length - 2 && D[j + 1] < s) j++
    const t = (s - D[j]) / (D[j + 1] - D[j])
    return [P[j][0] + (P[j + 1][0] - P[j][0]) * t, P[j][1] + (P[j + 1][1] - P[j][1]) * t]
  })
}

// Pulls a line straight, a little at a time. free(i): how much a point may move, from 0 to 1. A ring has no ends.
const relax = (P, times, free, ring = false) => {
  const n = P.length,
    w = Float64Array.from(P, (_, i) => (free ? free(i) : 1))
  let x = Float64Array.from(P, (p) => p[0]),
    z = Float64Array.from(P, (p) => p[1]),
    X = x.slice(),
    Z = z.slice()
  for (let it = 0; it < times; it++) {
    for (let i = 0; i < n; i++) {
      if (!w[i]) continue
      const a = i ? i - 1 : n - 1,
        b = i + 1 < n ? i + 1 : 0
      if (ring) {
        X[i] = (x[a] + x[b] + 2 * x[i]) / 4
        Z[i] = (z[a] + z[b] + 2 * z[i]) / 4
      } else {
        X[i] = x[i] + ((x[a] + x[b] - 2 * x[i]) / 4) * w[i]
        Z[i] = z[i] + ((z[a] + z[b] - 2 * z[i]) / 4) * w[i]
      }
    }
    ;[x, X] = [X, x]
    ;[z, Z] = [Z, z]
  }
  return Array.from(x, (v, i) => [v, z[i]])
}

class Road {
  // P: [x, z] every DS metres. high(s): its height. like: at each end, how much it still has the slant of the road it leaves or joins
  constructor(name, P, high, o) {
    Object.assign(this, { name, ring: false, tunnels: [], lanes: 2, both: false, ...o })
    const n = (this.n = P.length),
      ring = this.ring,
      A = () => new Float32Array(n)
    this.L = (ring ? n : n - 1) * DS
    Object.assign(this, { px: A(), py: A(), pz: A(), tx: A(), ty: A(), tz: A(), kap: A(), bank: A() })
    const { px, py, pz, tx, ty, tz, kap, bank } = this,
      near = (i) => (ring ? mod(i, n) : Math.min(n - 1, Math.max(0, i)))
    for (let i = 0; i < n; i++) {
      px[i] = P[i][0]
      pz[i] = P[i][1]
      py[i] = high(i * DS)
    }
    for (let i = 0; i < n; i++) {
      const a = near(i - 1),
        b = near(i + 1),
        d = [px[b] - px[a], py[b] - py[a], pz[b] - pz[a]],
        l = Math.hypot(...d)
      ;[tx[i], ty[i], tz[i]] = d.map((v) => v / l)
    }
    for (let i = 0; i < n; i++) {
      const a = near(i - 2),
        b = near(i + 2)
      let d = Math.atan2(tx[b], -tz[b]) - Math.atan2(tx[a], -tz[a])
      if (d > Math.PI) d -= 2 * Math.PI
      if (d < -Math.PI) d += 2 * Math.PI
      kap[i] = d / (Math.max(1, ring ? 4 : b - a) * DS)
    } // + is a right turn
    for (let it = 0; it < 12; it++) {
      const q = kap.slice()
      for (let i = 0; i < n; i++) kap[i] = (q[near(i - 1)] + 2 * q[i] + q[near(i + 1)]) / 4
    }
    for (let i = 0; i < n; i++) {
      bank[i] = o.flat ? Math.max(-0.035, Math.min(0.035, kap[i] * 1.1)) : Math.max(-0.07, Math.min(0.07, kap[i] * 16))
      const l = o.like?.(i * DS)
      if (l) bank[i] += (l[0] - bank[i]) * l[1]
    }
  }
  tunnel(s) {
    if (this.ring) s = mod(s, this.L)
    return this.tunnels.some(([a, b]) => s >= a && s < b)
  }
  // is there only one lane for each way here?
  two_way(s) {
    return !!this.narrow && s > this.narrow[0] && s < this.narrow[1]
  }
  // cuts it in two at s. What comes after that is a road of its own, and goes on where this one ends.
  split(s, name, o) {
    const i = Math.round(s / DS),
      rest = Object.assign(Object.create(Road.prototype), { name, ring: false, tunnels: [], lanes: 2, both: false, ...o })
    for (const k of ['px', 'py', 'pz', 'tx', 'ty', 'tz', 'kap', 'bank']) {
      rest[k] = this[k].slice(i)
      this[k] = this[k].slice(0, i + 1)
    }
    for (const r of [this, rest]) {
      r.n = r.px.length
      r.L = (r.n - 1) * DS
    }
    return rest
  }
}

export function makeRoads() {
  // ---------------------------------------------------------------- the loop: about 6 km of sweepers and S-bends, twice underground
  const k = [1.0, 1.16, 0.98, 1.08, 0.86, 0.98, 1.2, 1.1, 0.88, 1.0, 1.12, 0.9, 0.94, 1.16, 1.0, 0.9]
  const pts = k.map((m, i) => {
    const a = (i / k.length) * Math.PI * 2
    return new THREE.Vector3(Math.cos(a) * 1010 * m, 0, Math.sin(a) * 760 * m)
  })
  const line = new THREE.CatmullRomCurve3(pts, true, 'centripetal')
  line.arcLengthDivisions = 4000
  const n = Math.round(line.getLength() / DS)
  const P = relax(
    line
      .getSpacedPoints(n)
      .slice(0, n)
      .map((p) => [p.x, p.z]),
    260,
    null,
    true,
  )
  const L = n * DS,
    dips = [
      [1240, 2120],
      [3980, 4520],
    ],
    loop = new Road(
      'loop',
      P,
      (s) => {
        let y = 11 + 1.6 * Math.sin((s / L) * Math.PI * 6)
        for (const [a, b] of dips) y += (-8.5 - y) * sm(a - 330, a - 20, s) * (1 - sm(b + 20, b + 330, s))
        return y
      },
      { ring: true, tunnels: dips, both: true },
    )
  const roads = [loop],
    forks = [],
    joins = [],
    seams = [] // where one road simply goes on as another

  // ---------------------------------------------------------------- the others
  // A road that leaves `from` at `at` and joins `into` at `to`, by way of some places. The left lane of the road it leaves is its
  // own right lane, and in the end that lane becomes the left lane of the road it joins.
  // high: heights at some places along it, or how to work them out from all of its points.
  const branch = (name, from, at, into, to, via, high, o = {}) => {
    const run = o.run ?? 110, // metres straight on before it goes its own way
      shift = (road, s, side) => {
        const f = place(road, s)
        return [f.p[0] + f.r[0] * side, f.p[2] + f.r[2] * side]
      },
      reach = 130,
      out = Array.from({ length: reach / DS + 1 }, (_, i) => shift(from, at + i * DS, -LANE - APART * (i * DS) ** 2)),
      back = Array.from({ length: reach / DS + 1 }, (_, i) => shift(into, to - reach + i * DS, -LANE - APART * (reach - i * DS) ** 2)),
      on = ([a, b], [c, d], far) => [c + ((c - a) / Math.hypot(c - a, d - b)) * far, d + ((d - b) / Math.hypot(c - a, d - b)) * far],
      mid = new THREE.CatmullRomCurve3(
        [out.at(-20), out.at(-1), on(out.at(-6), out.at(-1), run), ...via, on(back[5], back[0], run), back[0], back[19]].map(
          ([x, z]) => new THREE.Vector3(x, 0, z),
        ),
        false,
        'centripetal',
      )
    mid.arcLengthDivisions = 6000
    const M = mid.getSpacedPoints(Math.round(mid.getLength() / DS)).map((p) => [p.x, p.z])
    // from the last metre of the way out to the first of the way in
    const closest = (A, [x, z]) => A.reduce((b, p, i) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(A[b][0] - x, A[b][1] - z) ? i : b), 0)
    let Q = even([...out, ...M.slice(closest(M, out.at(-1)) + 1, closest(M, back[0])), ...back], false)
    const m = Q.length,
      free = (i) => sm(OPEN + 14, reach + 10, Math.min(i, m - 1 - i) * DS)
    // where there are hairpins, only the edges are taken off
    if (o.wild)
      Q = relax(Q, 900, (i) => free(i) * (1 - sm(o.wild[0] - 90, o.wild[0], i * DS) * sm(o.wild[1] - 90, o.wild[1], (m - 1 - i) * DS)))
    Q = even(relax(Q, o.wild ? 26 : 900, free), false)
    const len = (Q.length - 1) * DS,
      h = typeof high === 'function' ? high(Q, len) : curve(high.map(([s, y]) => [s < 0 ? len + s : s, y]))
    const road = new Road(
      name,
      Q,
      (s) => {
        const a = place(from, at + s),
          b = place(into, to - len + s)
        // next to its neighbour it lies in the same slanting plane
        const lie = (f, x) => f.p[1] + f.r[1] * x
        let y = h(s)
        y += (lie(a, -LANE - APART * s * s) - y) * (1 - sm(70, 330, s))
        return y + (lie(b, -LANE - APART * (len - s) ** 2) - y) * (1 - sm(70, 330, len - s))
      },
      {
        ...o,
        like: (s) =>
          s < 200
            ? [place(from, at + s).bank, 1 - sm(OPEN, 170, s)]
            : s > len - 200
              ? [place(into, to - len + s).bank, 1 - sm(OPEN, 170, len - s)]
              : null,
      },
    )
    roads.push(road)
    forks.push({ from, at, road })
    joins.push({ road, into, at: to })
    return road
  }

  // where a road is at s, without S
  function place(road, s, o = {}) {
    if (road.ring) s = mod(s, road.L)
    const f = road.ring ? s / DS : Math.min(road.n - 1.001, Math.max(0, s / DS)), // (a ring goes on from its last point to its first)
      i = Math.floor(f) % road.n,
      j = (i + 1) % road.n,
      w = f - Math.floor(f),
      m = (a) => a[i] + (a[j] - a[i]) * w
    const x = m(road.px),
      y = m(road.py),
      z = m(road.pz)
    let a = m(road.tx),
      b = m(road.ty),
      c = m(road.tz)
    const l = Math.hypot(a, b, c)
    a /= l
    b /= l
    c /= l
    const rl = Math.hypot(a, c),
      rx = -c / rl,
      rz = a / rl,
      bk = m(road.bank),
      cb = Math.cos(bk),
      sb = Math.sin(bk)
    // up = right x forward
    const ux = 0 * c - rz * b,
      uy = rz * a - rx * c,
      uz = rx * b - 0 * a
    o.p = [x, y, z]
    o.t = [a, b, c]
    o.r = [rx * cb - ux * sb, -uy * sb, rz * cb - uz * sb]
    o.u = [ux * cb + rx * sb, uy * cb, uz * cb + rz * sb]
    o.k = m(road.kap)
    o.bank = bk
    return o
  }

  // The bayshore line: under the railway yards, over the big bridge at the harbour mouth, along the quays, and home under the
  // sea. The bridge hangs on cables, so the road is straight there.
  const bay = branch(
    'bay',
    loop,
    2710,
    loop,
    5300,
    [
      [-1160, -180],
      [-1310, -450],
      [-1480, -765],
      [-1627, -1040],
      [-1774, -1315],
      [-1921, -1590],
      [-2040, -1830],
      [-2065, -2075],
      [-1920, -2270],
      [-1640, -2350],
      [-1240, -2340],
      [-840, -2215],
      [-470, -1950],
      [-200, -1640],
      [40, -1390],
      [270, -1130],
    ],
    [
      [0, 11],
      [160, 10],
      [640, -8],
      [900, -8],
      [1230, 9],
      [1530, 28],
      [1910, 38],
      [2290, 28],
      [2660, 11],
      [2950, 8.5],
      [3900, 8],
      [4430, -16],
      [4950, -16],
      [-330, 9],
      [-1, 11],
    ],
    {
      both: true,
      // where the cables are tied down and where the two towers stand
      bridge: [1530, 1640, 2180, 2290],
      tunnels: [
        [600, 940],
        [4330, 5060],
      ],
    },
  )
  // The towers: a narrow viaduct that winds between the tallest buildings in town.
  const towers = branch(
    'towers',
    loop,
    5560,
    loop,
    880,
    [
      [1350, -250],
      [1625, -125],
      [1750, 125],
      [1690, 400],
      [1830, 640],
      [1800, 900],
      [1580, 1040],
      [1370, 880],
      [1140, 640],
    ],
    [
      [0, 11],
      [500, 19],
      [1300, 25],
      [2000, 21],
      [2600, 27],
      [-600, 17],
      [-1, 11],
    ],
  )
  towers.ease = 0.82
  bay.ease = 1.08
  // The link: from the quays straight to the towers, past the gasworks, without going through town.
  branch(
    'link',
    bay,
    3560,
    towers,
    1580,
    [
      [-880, -2440],
      [-300, -2460],
      [250, -2380],
      [700, -2190],
      [1050, -1880],
      [1430, -1500],
      [1690, -1080],
      [1830, -700],
      [1865, -320],
      [1830, 20],
    ],
    [
      [0, 8],
      [500, 14],
      [1300, 9],
      [2300, 12],
      [-500, 22],
      [-1, 25],
    ],
  )

  // The parking area: off to the left at the foot of the bridge, on a piece of land of its own in the harbour, straight at the big
  // wheel, round below it and back. In the middle it is no road but a place, as wide as `lot` says: how far the kerb stands off to
  // the left there, and the first parked car to the right.
  const park = branch(
    'park',
    bay,
    2600,
    bay,
    3330,
    [
      [-2110, -2126],
      [-2139, -2176],
      [-2150, -2226],
      [-2150, -2290],
      [-2150, -2350],
      [-2150, -2410],
      [-2147, -2446],
      [-2126, -2483],
      [-2084, -2505],
      [-2030, -2506],
      [-1970, -2486],
      [-1905, -2440],
      [-1840, -2388],
    ],
    [
      [0, 12],
      [150, 9.6],
      [285, LOT_Y],
      [-430, LOT_Y],
      [-180, 5.5],
      [-1, 8.5],
    ],
    { quiet: true, run: 36 }, // the traffic doesn't come here
  )
  park.lot = { from: 325, to: 532, left: -7.75, right: 5.25, free: [127.4, 137.8], deep: 10.35 } // four bays of the first row are left for you
  // how fast one goes there
  park.slow = (s) => (s < 270 ? 17 : s < park.lot.from - 8 ? 10 : s < park.lot.to + 10 ? 6.2 : s < park.lot.to + 140 ? 11 : 99)

  // Out of town. Off the loop to the west, over the tunnel of the bayshore line and down to the ground; through a toll gate, and from there it is
  // a country road with one lane for each way. It crosses the plain, climbs over the mountain (tools/route.mjs has found the way), and comes
  // down to the sea on the other side. There it has another name, follows the shore back to the east, goes through the headland in a
  // tunnel, and at the end up on to the bayshore line, just before the big bridge.
  const coast = [],
    off = 31 // from the water to the middle of the road
  for (let x = -6010; x < -2150; x += 55) if (x < -4690 || x > -4080) coast.push([x, shore(x) + off])
  const country = branch(
    'hakone',
    loop,
    3300,
    bay,
    1300,
    [
      [-985, -325],
      [-1035, -372],
      [-1110, -392],
      [-1200, -388],
      [-1300, -360],
      [-1420, -312],
      [-1560, -250],
      [-1720, -185],
      [-1900, -95],
      [-2080, 20],
      [-2230, 150],
      [-2370, 225],
      [-2520, 245],
      [-2650, 305],
      [-2755, 420],
      [-2860, 555],
      [-2940, 625],
      ...pass.up,
      ...pass.down,
      [-6105, -332],
      [-6172, -368],
      [-6212, -430],
      [-6213, -503],
      [-6172, -568],
      [-6100, -606],
      ...coast,
      [-2110, -604],
      [-1960, -566],
      [-1800, -520],
      [-1650, -497],
      [-1535, -497],
      [-1457, -530],
      [-1428, -590],
    ],
    (Q, len) => {
      // it lies on the ground, only smoother than that, and nowhere much steeper than a tenth. Along the sea it keeps a little above the water, and
      // climbs a little to the headland.
      const y = relax(
        Q.map(([x, z]) => [
          z < -545 && x < -2050
            ? 6.2 + 1.6 * Math.sin(x / 260) + 8.5 * Math.exp(-(((x + 4390) / 480) ** 2))
            : Math.max(-2.4, hills(x, z, TAME) + 0.35),
          0,
        ]),
        700,
      )
      for (let k = 0; k < 3000; k++)
        for (let i = k % 2; i + 1 < y.length; i += 2) {
          const more = y[i + 1][0] - y[i][0],
            much = Math.abs(more) - 0.112 * DS
          if (much > 0) {
            y[i][0] += (Math.sign(more) * much) / 2
            y[i + 1][0] -= (Math.sign(more) * much) / 2
          }
        }
      const Y = relax(y, 60)
      return (s) => {
        const g = Y[Math.min(Q.length - 1, Math.max(0, Math.round(s / DS)))][0]
        return 9.6 + (g - 9.6) * sm(330, 700, s) + (6 - g) * sm(-430, -130, s - len)
      }
    },
    { run: 40, wild: [2300, 1500] },
  )
  {
    // the gates, the headland and the place where the sea begins, all in metres along it
    const near = (x, z) => {
      let best = 0,
        far = 1e9
      for (let i = 0; i < country.n; i++) {
        const d = Math.hypot(country.px[i] - x, country.pz[i] - z)
        if (d < far) [best, far] = [i, d]
      }
      return best * DS
    }
    const gate = near(-1640, -218),
      end = near(-1800, -520),
      sea = near(-6135, -590),
      hole = [near(-4600, shore(-4390)), near(-4170, shore(-4390))],
      rest = country.split(sea, 'shonan', { tunnels: [hole.map((s) => Math.round(s - sea))] })
    country.narrow = [gate + 30, 1e9]
    country.gate = gate
    // where they lie on the ground, and how much soft ground there is beside them, to the left and to the right, before something ends it
    country.ground = [700, country.L + 1]
    rest.ground = [-1, rest.L - 430]
    const on = (a, b, s) => sm(a, a + 60, s) * (1 - sm(b - 60, b, s))
    country.verge = (s) => {
      const k = 0.35 + 1.9 * Math.max(on(gate + 40, 2420, s), on(9180, country.L + 200, s))
      return [k, k]
    }
    rest.verge = (s) => [
      0.35,
      0.35 + 1.5 * (1 - on(rest.tunnels[0][0] - 130, rest.tunnels[0][1] + 130, s)) * (1 - sm(rest.gate - 60, rest.gate, s)),
    ]
    // and at two places a good deal of it, on the left, for whoever wants to stand there for a while: at the top, and above the beach (bays.js)
    country.bay = [5880, 5944]
    rest.bay = [1000, 1064]
    for (const r of [country, rest]) {
      const usual = r.verge,
        [a, b] = r.bay
      r.verge = (s) => {
        const [left, right] = usual(s)
        return [left + 5.9 * sm(a - 14, a, s) * (1 - sm(b, b + 14, s)), right]
      }
    }
    // (`ease`: how fast others go, as a share of what they do elsewhere; `apart`: nobody ends up there who hasn't chosen to)
    country.ease = 0.6
    rest.ease = 0.72
    country.apart = rest.apart = true
    // where one is on top of it, and where one comes round a bend and there is the sea
    let high = 0
    for (let i = 0; i < country.n; i++) if (country.py[i] > country.py[high]) high = i
    country.top = [high * DS - 160, high * DS + 160]
    country.sea = [country.L - 1250, country.L - 700]
    rest.sea = [260, 900]
    rest.gate = end - sea
    rest.narrow = [-1e9, rest.gate - 30]
    roads.push(rest)
    joins.find((j) => j.road === country).road = rest
    seams.push({ road: country, into: rest })
  }

  // An ordinary street. Off the loop in the east, down, and back under it; then straight through the middle of town as a broad avenue with
  // somebody else's side beside it, over the crossing where everybody crosses at once, past five places that do something for a car or
  // its driver, under the loop again in the west, and down into the tunnel of the bayshore line. There are lights, and one waits for them.
  const street = branch(
    'street',
    loop,
    100,
    bay,
    580,
    [
      [1116, 290],
      [1122, 372],
      [1102, 452],
      [1042, 508],
      [960, 522],
      [860, 506],
      [720, 440],
      [600, 352],
      [480, 272],
      [340, 206],
      [200, 168],
      [60, 152],
      [-80, 150],
      [-220, 152],
      [-360, 160],
      [-500, 177],
      [-640, 202],
      [-760, 230],
      [-870, 256],
      [-960, 272],
      [-1040, 274],
      [-1110, 252],
      [-1152, 200],
      [-1160, 130],
      [-1142, 66],
    ],
    [
      [0, 11],
      [130, 10.4],
      [440, -3.4],
      [-330, -3.4],
      [-130, -3.6],
      [-1, -8],
    ],
    { run: 40, apart: true, ease: 0.5, wild: [260, 300] },
  )
  {
    const near = (x) => {
      let i = Math.round(500 / DS)
      while (i < street.n - 1 && street.px[i] > x) i++
      return i * DS
    }
    // where it has another side to it, where it lies on the ground, and where the lights are: the second of them is the big one
    street.pair = [near(800), near(-800)]
    street.ground = [470, street.L - 170]
    street.city = {
      wide: 9, // half of how wide the street is that crosses at the big crossing
      cross: near(48),
      lights: [near(560), near(48), near(-330), near(-690)],
      // the forecourts on the left: from where to where, and how far back they go
      shops: [
        ['gas', near(420), 46],
        ['tyres', near(-96), 34],
        ['tune', near(-196), 34],
        ['body', near(-430), 34],
        ['store', near(-540), 34],
      ].map(([name, at, long]) => ({ name, from: at, to: at + long, deep: -15.5 })),
    }
    street.verge = () => [0, 0]
  }

  // Where the night begins: a garage under a block of flats, with a shutter at its end and a ramp up to the street. It is a road
  // like the others, only that it leads nowhere: what comes after it is another cut.
  const garage = new Road(
    'garage',
    Array.from({ length: 71 }, (_, i) => [5200, -i * DS]),
    (s) => 4.4 * sm(SHUTTER + 1, 62, s),
    { tunnels: [[-99, SHUTTER]], shut: true },
  )

  // The circuit in the fields, an hour north of here (track.js). No road leads there either.
  const { P: round, from } = shape(),
    circuit = new Road('circuit', even([...round, round[0]], true), () => 0, { ring: true, quiet: true, flat: true })
  circuit.track = new Track(circuit, from)

  // ---------------------------------------------------------------- S
  let S = 0
  for (const r of [...roads, circuit, garage]) {
    r.from = S
    S += Math.ceil((r.L + PAD) / 420) * 420 // the decks are 42 m long, on every road
  }
  const total = S
  const find = (S) => {
    let r = roads[0]
    for (const q of roads) if (S >= q.from - PAD / 2) r = q
    return S >= garage.from - PAD / 2 ? garage : S >= circuit.from - PAD / 2 ? circuit : r
  }
  // (That is asked thousands of times for every picture, so it is looked up. Where one road ends and the next begins, it is worked out.)
  const BLOCK = 50,
    blocks = Array.from({ length: Math.ceil(total / BLOCK) }, (_, i) => {
      const r = find(i * BLOCK)
      return r === find((i + 1) * BLOCK - 1e-6) ? r : null
    }),
    road = (S) => blocks[Math.floor(S / BLOCK)] || find(S)
  const at = (S, o) => {
    const r = road(S)
    return place(r, S - r.from, o)
  }
  const pos = (S, x, y, f = at(S)) => [f.p[0] + f.r[0] * x + f.u[0] * y, f.p[1] + f.r[1] * x + f.u[1] * y, f.p[2] + f.r[2] * x + f.u[2] * y]

  // ---------------------------------------------------------------- how wide it is
  // how far s is past a place on its road, or short of it
  const past = (r, at, s) => (r.ring ? mod(s - at + r.L / 2, r.L) - r.L / 2 : s - at),
    // how much there is of the left lane: 1 all of it, 0 none. It leaves with the road that branches off, and opens again after.
    left = (r, s) => {
      let w = 1
      for (const f of forks) {
        const q = f.from === r ? past(r, f.at, s) : -1
        if (q >= 0) w = Math.min(w, sm(95, 180, q))
        if (f.road === r) w = Math.min(w, sm(30, 130, s))
      }
      for (const j of joins) {
        const q = j.into === r ? past(r, j.at, s) : 1
        if (q < 0) w = Math.min(w, sm(95, 180, -q))
        if (j.road === r) w = Math.min(w, sm(30, 130, r.L - s))
      }
      return w
    },
    // Where a road splits or two come together: which, how far along the common piece, and how far apart the lines are by then.
    throat = (r, s) => {
      for (const [list, main, sign] of [
        [forks, 'from', 1],
        [joins, 'into', -1],
      ])
        for (const f of list) {
          const q = f[main] === r ? past(r, f.at, s) * sign : f.road === r ? (sign > 0 ? s : r.L - s) : -1
          if (q >= 0 && q < OPEN) return { fork: f, main: f[main] === r, q, wide: APART * q * q }
        }
      return null
    }
  // the feet of the walls to the left and the right, as d
  const walls = (r, s, d) => {
    if (r.track) return r.track.walls(s, d)
    const t = throat(r, s),
      // the first metres after the nose, two walls share what room there is between the lines
      squeeze = (list, main) => {
        for (const [l, m, sign] of [
          [forks, 'from', 1],
          [joins, 'into', -1],
        ])
          for (const f of l) {
            const q = (main ? f[m] === r : f.road === r) ? (main ? past(r, f.at, s) * sign : sign > 0 ? s : r.L - s) : -1
            if (q >= OPEN && q < 60) return Math.min(KERB, APART * q * q * 0.42)
          }
        return KERB
      },
      lines = [-EDGE * left(r, s), EDGE]
    if (r.lot) {
      const k = sm(r.lot.from - 26, r.lot.from, s) * (1 - sm(r.lot.to, r.lot.to + 26, s))
      const at = s - r.lot.from,
        [a, b] = r.lot.free
      if (k)
        return [(1 - k) * (lines[0] - KERB) + k * r.lot.left, at > a && at < b ? r.lot.deep : (1 - k) * (lines[1] + KERB) + k * r.lot.right]
    }
    if (r.city) {
      // a forecourt opens like a mouth, and closes again
      const f = r.city.shops.find((q) => s > q.from - 9 && s < q.to + 9)
      if (f) {
        const k = sm(f.from - 9, f.from, s) * (1 - sm(f.to, f.to + 9, s))
        return [(lines[0] - KERB) * (1 - k) + f.deep * k, lines[1] + KERB]
      }
    }
    if (r.ground && s > r.ground[0] && s < r.ground[1]) {
      const [a, b] = r.verge(s)
      return [lines[0] - KERB - a, lines[1] + KERB + b]
    }
    if (!t) return [lines[0] - squeeze(null, true), lines[1] + squeeze(null, false)]
    const other = t.main ? -EDGE * left(t.fork.road, t.fork.from ? t.q : t.fork.road.L - t.q) : EDGE
    return t.main ? [-LANE - t.wide + other - KERB, lines[1] + KERB] : [lines[0] - KERB, LANE + t.wide + EDGE + KERB]
  }

  // The same for a point x metres ahead of S or behind it, d to the right. If a nose lies in between, d says which side of it.
  const room = (S, x, d) => {
    const r = road(S),
      s = S - r.from,
      to = s + x,
      over = (q, off) => walls(...q).map((v) => v + off)
    for (const f of forks) {
      if (f.from === r) {
        const q = past(r, f.at, to)
        if (x > 0 && q > OPEN && q - x <= OPEN && d < -APART * q * q * 0.5) return over([f.road, q], -LANE - APART * q * q)
      }
      if (f.road === r && to < 0) return over([f.from, f.at + to], LANE)
    }
    for (const j of joins) {
      if (j.into === r) {
        const q = -past(r, j.at, to)
        if (x < 0 && q > OPEN && q + x <= OPEN && d < -APART * q * q * 0.5) return over([j.road, j.road.L - q], -LANE - APART * q * q)
      }
      if (j.road === r && to > r.L) return over([j.into, j.at + to - r.L], LANE)
    }
    for (const { road: a, into: b } of seams) {
      if (a === r && to > r.L) return walls(b, to - r.L, d)
      if (b === r && to < 0) return walls(a, a.L + to, d)
    }
    return walls(r, r.ring ? mod(to, r.L) : to, d)
  }

  // ---------------------------------------------------------------- getting about
  // ds metres further along from S. Where a road splits, `turn` says whether to leave it.
  const go = (S, ds, turn = false) => {
    let r = road(S),
      s = S - r.from
    for (let guard = 0; guard < 6; guard++) {
      let to = s + ds,
        cut = null
      if (ds > 0 && turn)
        for (const f of forks) {
          if (f.from !== r) continue
          const q = -past(r, f.at + OPEN, s)
          if (q > 0 && q <= ds && (!cut || q < cut.q)) cut = { q, f }
        }
      if (cut) {
        ds -= cut.q
        r = cut.f.road
        s = OPEN
        turn = false
        continue
      }
      if (r.ring) return r.from + mod(to, r.L)
      if (r.shut) return r.from + Math.min(r.L, Math.max(0, to))
      if (to >= 0 && to <= r.L) return r.from + to
      if (to > r.L) {
        const j = joins.find((j) => j.road === r) || seams.find((j) => j.road === r)
        ds = to - r.L
        r = j.into
        s = j.at || 0
      } else {
        const f = forks.find((f) => f.road === r),
          a = f ? f.from : seams.find((j) => j.into === r).road
        ds = to
        r = a
        s = f ? f.at : a.L
      }
    }
    return r.from + s
  }
  // How far b is ahead of a, and how far to its right, as the road goes. Infinity if they are on different roads, or far away.
  const FAR = [Infinity, 0]
  // (Nearly always somebody asks about two on the same road, or on two that never meet, and with all the cars there are by day that is asked
  // a few thousand times for every picture.)
  const meet = new Map()
  for (const [a, b] of [...forks.map((f) => [f.from, f.road]), ...[...joins, ...seams].map((j) => [j.road, j.into])])
    for (const [p, q] of [
      [a, b],
      [b, a],
    ])
      meet.set(p, (meet.get(p) || new Set()).add(q))
  const between = (Sa, da, Sb, db, far = 900) => {
    const A = road(Sa),
      B = road(Sb),
      a = Sa - A.from,
      b = Sb - B.from
    if (A === B) {
      const ds = past(A, a, b)
      return Math.abs(ds) < far ? [ds, db - da] : FAR
    }
    if (!meet.get(A)?.has(B)) return FAR
    let best = FAR
    const see = (ds, dd) => {
      if (Math.abs(ds) < Math.min(far, Math.abs(best[0]))) best = [ds, dd]
    }
    for (const f of forks) {
      // the road that branches off starts in the left lane of the other
      if (f.from === A && f.road === B) {
        const w = LANE + APART * Math.min(b, 90) ** 2
        see(b - past(A, f.at, a), db - w - da)
      }
      if (f.from === B && f.road === A) {
        const w = LANE + APART * Math.min(a, 90) ** 2
        see(past(B, f.at, b) - a, db + w - da)
      }
    }
    for (const j of joins) {
      if (j.into === A && j.road === B) {
        const w = LANE + APART * Math.min(B.L - b, 90) ** 2
        see(b - B.L - past(A, j.at, a), db - w - da)
      }
      if (j.into === B && j.road === A) {
        const w = LANE + APART * Math.min(A.L - a, 90) ** 2
        see(past(B, j.at, b) - (a - A.L), db + w - da)
      }
    }
    for (const j of seams) {
      if (j.road === A && j.into === B) see(b + A.L - a, db - da)
      if (j.into === A && j.road === B) see(b - B.L - a, db - da)
    }
    return best
  }
  // the next place where the road splits: how far off, and what turns off there. Until you are past the nose it counts as ahead.
  const ahead = (S, far = 1200, quiet = true) => {
    const r = road(S),
      s = S - r.from
    let best = null
    for (const f of forks) {
      if ((f.road.quiet || f.road.apart) && !quiet) continue // not everybody wants to know about those
      const j = joins.find((j) => j.road === r && j.into === f.from),
        q = f.from === r ? -past(r, f.at, s) : j ? r.L - s - past(f.from, f.at, j.at) : -Infinity
      if (q > -OPEN && q < far && (!best || q < best.far)) best = { far: q, fork: f, here: f.from === r } // here: on this very road
    }
    return best
  }
  // metres to the edge of the nearest roof along the road: more than nothing in the open, less under it
  const roof = (S) => {
    const r = road(S),
      s = S - r.from
    let d = 400
    for (const [a, b] of r.tunnels) {
      if (s >= a && s <= b) return -Math.min(s - a, b - s)
      for (const e of [a, b]) d = Math.min(d, r.ring ? Math.abs(mod(s - e + r.L / 2, r.L) - r.L / 2) : Math.abs(s - e))
    }
    return d
  }
  return {
    roads,
    forks,
    joins,
    seams,
    total,
    loop,
    garage,
    park,
    street,
    circuit,
    road,
    at,
    pos,
    place,
    past,
    left,
    throat,
    walls,
    room,
    go,
    between,
    ahead,
    roof,
    inTunnel: (S) => ((r) => r.tunnel(S - r.from))(road(S)),
  }
}
