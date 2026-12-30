import { hills, shore } from './hills.js'

// The road map in the car: what is printed on it. It is drawn from the roads themselves, like a sheet anybody could buy at a service
// area at the time, and somebody has used it: the folds are worn, and what was driven tonight is marked with a red pencil. The signs
// on it are the places one can go to. papers.js holds the sheet up.
// where one arrives, in metres along each road
export const PLACES = { loop: 560, bay: 1400, link: 1380, towers: 1900, park: 240, circuit: 2100, hakone: 2150, shonan: 760, street: 830 }
const JP = 'JPSigns, "Hiragino Sans", "Noto Sans JP", "Noto Sans CJK JP", "Yu Gothic", sans-serif',
  SANS =
    '"Helvetica Neue", Helvetica, "Noto Sans", "Noto Sans SC", "Noto Sans Devanagari", "Noto Sans Bengali", "Noto Sans Arabic", Arial, sans-serif'
const INK = {
    loop: '#cf5a1c',
    bay: '#1d5fa8',
    towers: '#8a3c9c',
    link: '#23804c',
    park: '#3a3a46',
    circuit: '#4a3a86',
    hakone: '#7a4a1c',
    shonan: '#1b7f96',
    street: '#c22a5a',
  },
  // a sign is green, like those over an expressway, and blue where the road is an ordinary one
  BOARD = { park: '#17509b', circuit: '#3a2470', hakone: '#1f4fa0', shonan: '#1f4fa0', street: '#1f4fa0' }
// Two prints: one for a window that lies, one for a window that stands. x, z: the upper left corner in metres; wide: how many metres
// across; px: its size on the sheet; box: where the circuit has a corner to itself, because it lies an hour further north; west: the same for the
// mountains and the coast, which would need a sheet twice as wide: their corner is on a smaller scale; text: how large the signs are; and where the
// middle of each sign is.
const PRINT = {
  wide: {
    x: -3140,
    z: -2930,
    wide: 5840,
    px: [1536, 1088],
    box: [1290, -2820, 1290, 1150],
    west: { box: [-3118, -520, 1560, 1700], scale: 0.298, mid: [0.5, 0.5], text: 196 },
    text: 262,
    at: {
      loop: [40, -470],
      bay: [-2290, -960],
      link: [470, -1660],
      towers: [2200, 700],
      park: [-2530, -1830],
      circuit: [1935, -1890],
      street: [30, 640],
      hakone: [-2338, 860],
      shonan: [-2338, -230],
    },
    title: [-3112, -2824, 0.76],
    sea: [-2660, -1400, 120, 60],
  },
  tall: {
    x: -2560,
    z: -4390,
    wide: 4760,
    px: [1034, 1216],
    box: [560, -4290, 1540, 1330],
    west: { box: [-2520, -4300, 2990, 1010], scale: 0.36, mid: [0.31, 0.53], text: 200 },
    text: 330,
    at: {
      loop: [-60, -540],
      bay: [-1790, -520],
      link: [430, -1660],
      towers: [1510, 640],
      park: [-1500, -2860],
      circuit: [1330, -3210],
      street: [-60, 800],
      hakone: [-190, -3550],
      shonan: [-190, -4040],
    },
    title: [-2430, 420, 1],
    sea: [-2110, -2280, 150, 60],
  },
}
// the shores of the harbour: the outline of what is water in the world (WATER in places.js)
const SHORE = [
  [-9000, -9000],
  [900, -9000],
  [900, -2760],
  [-2080, -2760],
  [-2080, -2150],
  [-1080, -2150],
  [-1080, -960],
  [-1480, -960],
  [-1480, -680],
  [-9000, -680],
]
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

// One sign, round its middle. name: of the road; jp and own: what is on it, in Japanese and in the language of whoever reads it;
// T: how large; most: how wide its words may get. Says how wide and how high it is, and with dry it only says so.
export function sign(g, cx, cy, { name, jp, own, T, most, dry }) {
  const font = (s, f) => `700 ${s}px ${f}`,
    long = (s, size, f) => {
      g.font = font(size, f)
      return g.measureText(s).width
    },
    a = T * Math.min(1, most / long(jp, T, JP)),
    same = jp === own,
    b = same ? 0 : T * 0.66 * Math.min(1, most / long(own, T * 0.66, SANS)),
    w = Math.max(long(jp, a, JP), same ? 0 : long(own, b, SANS)) + T * 0.56,
    h = a * 1.2 + (same ? 0 : b * 1.24) + T * 0.3
  if (dry) return [w, h]
  g.save()
  g.translate(cx, cy)
  g.fillStyle = 'rgba(60, 50, 40, .28)'
  g.beginPath()
  g.roundRect(-w / 2 + 4, -h / 2 + 6, w, h, 13)
  g.fill()
  g.fillStyle = '#fbfaf4'
  g.beginPath()
  g.roundRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 15)
  g.fill()
  g.fillStyle = BOARD[name] || '#0b6a4d'
  g.beginPath()
  g.roundRect(-w / 2, -h / 2, w, h, 12)
  g.fill()
  g.strokeStyle = '#fbfaf4'
  g.lineWidth = 3
  g.beginPath()
  g.roundRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 8)
  g.stroke()
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const top = -h / 2 + T * 0.15
  g.font = font(a, JP)
  g.fillText(jp, 0, top + a * 0.62)
  if (!same) {
    g.font = font(b, SANS)
    g.fillText(own, 0, top + a * 1.2 + b * 0.6)
  }
  g.restore()
  return [w, h]
}

// g: a canvas; o: { net, tall, here: where you are, S, name: (road) => what it is called, signs, been: the roads of tonight, lang }
// Says where the places are on the sheet, as shares of it: { name, u, v, w, h }.
export function chart(g, o) {
  const { net } = o,
    P = o.tall ? PRINT.tall : PRINT.wide,
    [W, H] = P.px,
    k = W / P.wide,
    X = (x) => (x - P.x) * k,
    Y = (z) => (z - P.z) * k,
    path = (pts, close) => {
      g.beginPath()
      pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))))
      if (close) g.closePath()
    },
    line = (pts, col, width, dash, close) => {
      path(pts, close)
      g.strokeStyle = col
      g.lineWidth = width * k
      g.setLineDash(dash ? dash.map((v) => v * k) : [])
      g.stroke()
      g.setLineDash([])
    },
    write = (s, x, z, size, col, { font = JP, gap = 0, turn = 0, weight = 700, align = 'center' } = {}) => {
      g.save()
      g.translate(X(x), Y(z))
      g.rotate(turn)
      g.font = `${weight} ${size * k}px ${font}`
      g.textAlign = gap ? 'center' : align
      g.textBaseline = 'middle'
      g.fillStyle = col
      const n = [...s].length
      if (gap) [...s].forEach((c, i) => g.fillText(c, (i - (n - 1) / 2) * (size + gap) * k, 0))
      else g.fillText(s, 0, 0)
      g.restore()
    }
  g.save()
  g.beginPath()
  g.rect(0, 0, W, H)
  g.clip()
  g.lineJoin = g.lineCap = 'round'
  g.fillStyle = '#ebe4d0'
  g.fillRect(0, 0, W, H)

  // ---- the city: built-up ground, and more small streets than anybody could name
  const rnd = dice(71),
    right = P.x + P.wide,
    low = P.z + H / k
  g.lineCap = 'butt'
  for (let bx = Math.floor(P.x / 800) * 800; bx < right; bx += 800)
    for (let bz = Math.floor(P.z / 800) * 800; bz < low; bz += 800) {
      const a = (rnd() - 0.5) * 0.9,
        [c, s] = [Math.cos(a), Math.sin(a)],
        at = (u, v) => [bx + 400 + u * c - v * s, bz + 400 + u * s + v * c]
      path([at(-470, -470), at(470, -470), at(470, 470), at(-470, 470)], true)
      g.fillStyle = `rgba(214, 196, 160, ${0.1 + 0.2 * rnd()})`
      g.fill()
      for (let q = -1; q < 2; q += 2)
        for (let e = -460; e < 460; e += 62 + 50 * rnd()) {
          const f = -470 + 300 * rnd() * rnd(),
            t = 470 - 300 * rnd() * rnd()
          line(q > 0 ? [at(e, f), at(e, t)] : [at(f, e), at(t, e)], 'rgba(255, 255, 255, .85)', 13)
        }
    }
  // green: the park below the tower, and others
  for (const [x, z, a, b, t] of [
    [-1330, 800, 210, 150, 0.3],
    [420, -420, 190, 130, -0.3],
    [1230, 640, 170, 210, 0.2],
    [2050, -640, 230, 170, 0.5],
    [-600, -1390, 150, 210, 0.7],
    [900, -2560, 260, 120, 0.1],
    [-2500, 180, 260, 180, 0.4],
    [2380, -140, 190, 250, 0],
  ]) {
    g.beginPath()
    g.ellipse(X(x), Y(z), a * k, b * k, t, 0, 7)
    g.fillStyle = '#c2d3a2'
    g.fill()
  }
  // the bay. Its shores were made by people, so they are straight.
  path(SHORE, true)
  g.fillStyle = '#a9cad9'
  g.fill()
  g.save()
  g.clip()
  for (const w of [420, 260, 120]) line(SHORE, 'rgba(255, 255, 255, .22)', w, null, true)
  g.restore()
  line(SHORE, '#6f9db3', 17, null, true)
  // the parking area has a piece of land of its own
  g.fillStyle = '#e3dcc6'
  g.strokeStyle = '#6f9db3'
  g.lineWidth = 16 * k
  g.beginPath()
  g.rect(X(-2236), Y(-2540), 210 * k, 470 * k)
  g.fill()
  g.stroke()

  // ---- broad roads in yellow, and railways the way they are drawn here: black and white by turns
  const curve = (pts) => {
    const out = []
    for (let i = 0; i + 1 < pts.length; i++)
      for (let t = 0; t < 1; t += 0.08) {
        const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]]
        out.push(
          [0, 1].map(
            (m) =>
              0.5 *
              (2 * b[m] +
                (c[m] - a[m]) * t +
                (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t +
                (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t ** 3),
          ),
        )
      }
    return [...out, pts.at(-1)]
  }
  const broad = [
      [
        [-2000, 1300],
        [-1500, 420],
        [-1180, -300],
        [-700, -1000],
        [-60, -1500],
        [700, -1950],
        [1500, -2300],
      ],
      [
        [-3200, 760],
        [-1700, 900],
        [-300, 300],
        [700, 160],
        [1500, 60],
        [2900, -260],
      ],
      [
        [200, 1300],
        [240, 500],
        [200, -300],
        [700, -1100],
        [1400, -1300],
        [2900, -1240],
      ],
      [
        [-1000, 1300],
        [-560, 420],
        [-420, -400],
        [-60, -1500],
      ],
      [
        [1050, 1300],
        [1290, 500],
        [1420, -340],
        [2160, -1000],
        [2900, -700],
      ],
    ].map(curve),
    rail = [
      [
        [-3200, 330],
        [-1800, 180],
        [-1230, -80],
        [-1130, -760],
        [-500, -1230],
        [300, -1330],
        [1140, -1000],
        [1500, -480],
        [1540, 240],
        [1180, 760],
        [500, 930],
        [-700, 960],
        [-1300, 1300],
      ],
      [
        [300, -1330],
        [700, -1760],
        [560, -2200],
        [-300, -2580],
        [-1000, -2680],
        [-1500, -3300],
      ],
      [
        [1500, -480],
        [2000, -900],
        [2900, -1500],
      ],
    ].map(curve)
  for (const r of broad) line(r, '#c9a24a', 46)
  for (const r of broad) line(r, '#f6dc8a', 32)
  for (const r of rail) {
    line(r, '#4d4a45', 26)
    line(r, '#fbf8ee', 15, [70, 70])
  }
  g.lineCap = 'round'
  // stations
  for (const [i, t] of [
    [0, 0.17],
    [0, 0.33],
    [0, 0.5],
    [0, 0.62],
    [0, 0.8],
    [1, 0.42],
    [1, 0.8],
  ]) {
    const [x, z] = rail[i][Math.floor(t * (rail[i].length - 1))]
    g.fillStyle = '#fbf8ee'
    g.strokeStyle = '#4d4a45'
    g.lineWidth = 9 * k
    g.beginPath()
    g.roundRect(X(x) - 44 * k, Y(z) - 28 * k, 88 * k, 56 * k, 10 * k)
    g.fill()
    g.stroke()
  }

  // ---- the expressways: a pale edge first, all of them, so that they cross each other cleanly. Under the ground they are dashed.
  const roads = net.roads,
    run = (r, from, to, put = (x, z) => [x, z], every = 8) => {
      const pts = []
      for (let i = Math.max(0, Math.floor(from / 2)); i <= Math.min(r.n - 1, Math.ceil(to / 2)); i += every) pts.push(put(r.px[i], r.pz[i]))
      return pts
    },
    // of the roads to the west there is only the end here that is in town
    piece = (r) => (r.name === 'hakone' ? [0, 540] : r.name === 'shonan' ? [r.L - 700, r.L] : [0, r.L]),
    thin = (r) => (r.quiet ? 0.53 : r.apart ? 0.68 : 1)
  for (const r of roads) line(run(r, ...piece(r)), '#fbf9f0', 118 * (r.quiet ? 0.66 : r.apart ? 0.76 : 1), null, r.ring)
  for (const r of roads) line(run(r, ...piece(r)), 'rgba(40, 36, 40, .8)', 82 * (r.quiet ? 0.61 : r.apart ? 0.7 : 1), null, r.ring)
  for (const r of roads) {
    const [first, last] = piece(r)
    let at = first
    for (const [a, b] of [...r.tunnels, [last, last]]) {
      if (b < first) continue
      if (a > at) line(run(r, at, a), INK[r.name], 64 * thin(r), null, r.ring && !r.tunnels.length)
      if (b > a) {
        line(run(r, a, b), '#fbf9f0', 66)
        line(run(r, a, b), INK[r.name], 44, [70, 62])
      }
      at = b
    }
  }
  // where one road leaves another
  for (const j of [...net.forks, ...net.joins]) {
    if (j.road.apart) continue // (those are ordinary roads, and no knot)
    const f = net.place(j.from || j.into, j.at)
    g.beginPath()
    g.arc(X(f.p[0]), Y(f.p[2]), 52 * k, 0, 7)
    g.fillStyle = '#fbf9f0'
    g.fill()
    g.strokeStyle = '#33303a'
    g.lineWidth = 16 * k
    g.stroke()
  }

  // ---- what one steers by
  const [tx, tz] = [-1430, 620]
  line(
    [
      [tx - 66, tz + 120],
      [tx - 16, tz - 60],
      [tx, tz - 170],
      [tx + 16, tz - 60],
      [tx + 66, tz + 120],
    ],
    '#c2261b',
    26,
  )
  line(
    [
      [tx - 44, tz + 44],
      [tx + 44, tz + 44],
    ],
    '#c2261b',
    20,
  )
  line(
    [
      [tx - 28, tz - 34],
      [tx + 28, tz - 34],
    ],
    '#c2261b',
    20,
  )
  g.strokeStyle = '#6a4f9e'
  g.lineWidth = 13 * k
  g.beginPath()
  g.arc(X(-1890), Y(-2620), 92 * k, 0, 7)
  g.stroke()
  for (let a = 0; a < 6; a++) {
    const [c, s] = [Math.cos(a * 0.524) * 92 * k, Math.sin(a * 0.524) * 92 * k]
    g.beginPath()
    g.moveTo(X(-1890) - c, Y(-2620) - s)
    g.lineTo(X(-1890) + c, Y(-2620) + s)
    g.stroke()
  }
  g.fillStyle = '#5b5660'
  for (const e of [-1, 1]) g.fillRect(X(1430 + e * 44 - 34), Y(260), 68 * k, 150 * k)
  for (const [x, z] of [
    [-166, -2230],
    [941, -2093],
  ])
    for (let i = 0; i < 3; i++) g.fillRect(X(x + i * 46), Y(z - 40 - i * 34), 26 * k, (90 + i * 34) * k)

  // ---- names, in the grey such maps have for them
  write('東京湾', P.sea[0], P.sea[1], P.sea[2], '#4f86a0', { gap: P.sea[3], turn: -0.06 })
  for (const [s, x, z] of [
    ['芝公園', -1190, 1010],
    ['品川', -860, -900],
    ['大森', -640, -1720],
    ['羽田', -1130, -1960],
    ['川崎', 180, -2210],
    ['横浜', -1180, -2600],
    ['新橋', -560, 560],
    ['銀座', 400, 400],
    ['神田', 760, -760],
    ['箱崎', -240, -560],
    ['新宿', 1420, 820],
    ['高田馬場', 2160, -420],
  ])
    write(s, x, z, 104, 'rgba(84, 72, 60, .82)', { gap: 26 })

  // ---- the grid, and its letters in the margin
  g.strokeStyle = 'rgba(70, 110, 150, .34)'
  g.lineWidth = 1.6
  const m = 30 // the margin, in dots
  for (let i = 1; i * 1000 * k < W - m; i++) {
    g.beginPath()
    g.moveTo(i * 1000 * k, 0)
    g.lineTo(i * 1000 * k, H)
    g.stroke()
  }
  for (let i = 1; i * 1000 * k < H - m; i++) {
    g.beginPath()
    g.moveTo(0, i * 1000 * k)
    g.lineTo(W, i * 1000 * k)
    g.stroke()
  }
  g.fillStyle = '#f1ecdc'
  g.fillRect(0, 0, W, m)
  g.fillRect(0, H - m, W, m)
  g.fillRect(0, 0, m, H)
  g.fillRect(W - m, 0, m, H)
  g.strokeStyle = '#4d5a68'
  g.lineWidth = 2.5
  g.strokeRect(m, m, W - 2 * m, H - 2 * m)
  g.font = `700 20px ${SANS}`
  g.fillStyle = '#4d5a68'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let i = 0; (i + 0.5) * 1000 * k < W; i++) for (const y of [m / 2, H - m / 2]) g.fillText('ABCDEFG'[i], (i + 0.5) * 1000 * k, y + 1)
  for (let i = 0; (i + 0.5) * 1000 * k < H; i++) for (const x of [m / 2, W - m / 2]) g.fillText(String(i + 1), x, (i + 0.5) * 1000 * k)

  // ---- its title, with a scale and an arrow to the north
  {
    const [x, z, big] = P.title,
      // (what is on it may be smaller than usual, but a kilometre stays a kilometre)
      q = (v) => v * big,
      KM = 400,
      names = big < 1 ? ['0', '1km'] : ['0', '1', '2km']
    g.fillStyle = 'rgba(248, 245, 234, .94)'
    g.strokeStyle = '#1d3f77'
    g.lineWidth = 3
    g.beginPath()
    g.rect(X(x), Y(z), q(1180) * k, q(470) * k)
    g.fill()
    g.stroke()
    write('東京高速道路図', x + q(590), z + q(118), q(146), '#1d3f77')
    const y = z + q(330)
    line(
      [
        [x + q(90), y],
        [x + q(90) + KM * (names.length - 1), y],
      ],
      '#33303a',
      q(18),
    )
    for (const [i, s] of names.entries()) {
      line(
        [
          [x + q(90) + i * KM, y - q(34)],
          [x + q(90) + i * KM, y + q(10)],
        ],
        '#33303a',
        q(14),
      )
      write(s, x + q(90) + i * KM, y - q(84), q(74), '#33303a', { font: SANS })
    }
    path(
      [
        [x + q(1065), z + q(220)],
        [x + q(1115), z + q(400)],
        [x + q(1065), z + q(360)],
        [x + q(1015), z + q(400)],
      ],
      true,
    )
    g.fillStyle = '#33303a'
    g.fill()
  }

  // ---- an hour further north, in a corner of its own
  const track = net.circuit,
    [bx, bz, bw, bh] = P.box,
    lo = [Math.min(...track.px), Math.min(...track.pz)],
    size = [Math.max(...track.px) - lo[0], Math.max(...track.pz) - lo[1]],
    big = Math.min((bw * 0.82) / size[0], (bh * 0.44) / size[1]),
    inset = (x, z) => [bx + bw / 2 + (x - lo[0] - size[0] / 2) * big, bz + bh * 0.3 + (z - lo[1] - size[1] / 2) * big]
  g.fillStyle = '#dfe6c8'
  g.strokeStyle = '#4a3a86'
  g.lineWidth = 4
  g.beginPath()
  g.rect(X(bx), Y(bz), bw * k, bh * k)
  g.fill()
  g.stroke()
  {
    const pts = []
    for (let i = 0; i < track.n; i += 6) pts.push(inset(track.px[i], track.pz[i]))
    line(pts, '#fbf9f0', 100, null, true)
    line(pts, 'rgba(40, 36, 40, .8)', 74, null, true)
    line(pts, INK.circuit, 56, null, true)
  }

  // ---- and to the west, on a smaller scale: a pass in the mountains, and the road along the sea
  const {
      box: [wx, wz, ww, wh],
      scale,
      mid,
      text: small,
    } = P.west,
    out = roads.filter((r) => /hakone|shonan/.test(r.name)),
    there = (x, z) => [wx + ww * mid[0] + (x + 3870) * scale, wz + wh * mid[1] + (z - 90) * scale]
  g.save()
  g.beginPath()
  g.rect(X(wx), Y(wz), ww * k, wh * k)
  g.fillStyle = '#d5dfb4'
  g.fill()
  g.clip()
  {
    // the sea, the hills, and the fields before them
    const coast = []
    for (let x = -9000; x <= 400; x += 120) coast.push(there(x, shore(x)))
    path([...coast, there(400, -9000), there(-9000, -9000)], true)
    g.fillStyle = '#a9cad9'
    g.fill()
    line(coast, '#6f9db3', 14)
    // (as such maps show them: the higher, the darker)
    const at = (x, z) => hills(x, z)
    for (const [level, col] of [
      [60, 'rgba(168, 176, 104, .42)'],
      [130, 'rgba(158, 146, 84, .42)'],
      [210, 'rgba(146, 112, 66, .42)'],
    ])
      for (let x = -7200; x < -1500; x += 100)
        for (let z = -900; z < 2300; z += 100)
          if (at(x + 50, z + 50) > level && z > shore(x)) {
            const [a, b] = there(x, z)
            g.fillStyle = col
            g.beginPath()
            g.arc(X(a), Y(b), 78 * scale * k, 0, 7)
            g.fill()
          }
  }
  for (const [col, wide] of [
    ['#fbf9f0', 74],
    ['rgba(40, 36, 40, .8)', 56],
    [null, 42],
  ])
    for (const r of out) line(run(r, 0, r.L, there, 4), col || INK[r.name], wide)
  for (const r of out)
    for (const [a, b] of r.tunnels) {
      line(run(r, a, b, there, 4), '#fbf9f0', 44)
      line(run(r, a, b, there, 4), INK[r.name], 30, [44, 44])
    }
  g.restore()
  g.strokeStyle = '#23804c'
  g.lineWidth = 4
  g.strokeRect(X(wx), Y(wz), ww * k, wh * k)

  // ---- the signs
  const spots = []
  for (const { name } of [...roads, track]) {
    const [x, z] = P.at[name],
      [cx, cy] = [X(x), Y(z)],
      far = out.some((r) => r.name === name),
      most = (name === 'circuit' ? bw - 90 : far ? small * 6.6 : P.text * (name === 'street' ? 5 : 6.4)) * k, // no wider than that
      T = (far ? small : name === 'street' ? P.text * 0.82 : P.text) * k,
      [w, h] = sign(g, cx, cy, { name, jp: o.signs[name], own: o.name(name), T, most })
    spots.push({ name, u: cx / W, v: cy / H, w: w / W, h: h / H })
  }

  // ---- somebody's red pencil: round where one has been tonight, and a dot for where one is
  const pencil = (cx, cy, rx, ry, seed) => {
    const q = dice(seed + 3)
    q()
    const a = q() * 6,
      f = 0.06 * (q() - 0.5)
    g.strokeStyle = 'rgba(206, 34, 26, .82)'
    g.lineWidth = 6
    g.beginPath()
    for (let i = 0; i <= 44; i++) {
      const t = i / 40,
        r = 1 + 0.035 * Math.sin(t * 5 + a) + 0.06 * (t - 0.5),
        w = a + t * 6.283
      g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(w) * rx * r, cy + Math.sin(w + f) * ry * r)
    }
    g.stroke()
  }
  for (const [i, s] of spots.entries())
    if (o.been?.includes(s.name)) pencil(s.u * W, s.v * H, s.w * W * 0.55 + 9, s.h * H * 0.6 + 9, 17 * i + 5)
  const r = net.road(o.here)
  if (roads.includes(r) || r === track) {
    let [x, , z] = net.pos(o.here, 0, 0)
    if (r === track) [x, z] = inset(x, z)
    const [first, last] = piece(r)
    if (out.includes(r) && (o.here - r.from < first || o.here - r.from > last)) [x, z] = there(x, z)
    g.beginPath()
    g.arc(X(x), Y(z), 26, 0, 7)
    g.fillStyle = '#fff'
    g.fill()
    g.beginPath()
    g.arc(X(x), Y(z), 19, 0, 7)
    g.fillStyle = '#d3231a'
    g.fill()
  }
  g.restore()
  return spots
}

// what folding and unfolding has done to a sheet: the ink has gone along the folds
export function worn(g, W, H, cols, rows) {
  const rnd = dice(909),
    fold = (x0, y0, x1, y1) => {
      const n = 90
      for (let i = 0; i < n; i++) {
        const t = (i + rnd()) / n,
          hard = Math.abs(Math.sin(t * 9 + x0)) * 0.6 + 0.4 * rnd()
        g.fillStyle = `rgba(250, 247, 238, ${0.25 + 0.5 * hard})`
        const x = x0 + (x1 - x0) * t,
          y = y0 + (y1 - y0) * t,
          l = 5 + 14 * rnd(),
          w = 1.2 + 3.4 * hard * rnd()
        if (x0 === x1) g.fillRect(x - w / 2 + rnd() - 0.5, y - l / 2, w, l)
        else g.fillRect(x - l / 2, y - w / 2 + rnd() - 0.5, l, w)
      }
      g.strokeStyle = 'rgba(90, 78, 60, .3)'
      g.lineWidth = 1.4
      g.beginPath()
      g.moveTo(x0 + (x0 === x1 ? 2.2 : 0), y0 + (x0 === x1 ? 0 : 2.2))
      g.lineTo(x1 + (x0 === x1 ? 2.2 : 0), y1 + (x0 === x1 ? 0 : 2.2))
      g.stroke()
    }
  for (let i = 1; i < cols; i++) fold((W * i) / cols, 0, (W * i) / cols, H)
  for (let i = 1; i < rows; i++) fold(0, (H * i) / rows, W, (H * i) / rows)
  // and where they cross there is a small hole by now
  for (let i = 1; i < cols; i++)
    for (let j = 1; j < rows; j++) {
      g.fillStyle = 'rgba(60, 50, 40, .55)'
      g.beginPath()
      g.arc((W * i) / cols, (H * j) / rows, 2.2 + 2 * rnd(), 0, 7)
      g.fill()
    }
}
