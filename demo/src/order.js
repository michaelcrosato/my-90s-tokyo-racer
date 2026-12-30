import { SHOPS, JOBS, WORK, choices, find, tune, measure } from './parts.js'

// The order sheet somebody holds out to you at the window of your car. One line for everything they do there, and on the right what the car
// would be like afterwards. One goes through it with a finger; what is chosen gets a tick in red pencil, and when it is handed back, they begin.
//
// `Order` is what stands on it, and knows nothing about paper. `sheet` prints it.
export class Order {
  constructor(shop, book) {
    this.shop = shop
    this.book = book
    this.rows = [
      ...JOBS.filter((j) => j.shop === shop).map((j) => ({ job: j.id, list: [null, j.id], at: 0, was: 0 })),
      ...SHOPS[shop].map((slot) => {
        const list = choices(slot).map((p) => p.id),
          at = Math.max(0, list.indexOf(book.fitted[slot]))
        return { slot, list, at, was: at }
      }),
    ]
    this.row = 0 // which line the finger is on; after the last one comes the box at the bottom
    this.now = measure(tune(book.fitted))
  }
  get last() {
    return this.rows.length
  }
  // what the finger is on, by the name of its place on the paper
  get spot() {
    return this.row === this.last ? 'hand' : 'row' + this.row
  }
  move(by) {
    const to = Math.min(this.last, Math.max(0, this.row + by))
    if (to === this.row) return false
    this.row = to
    return true
  }
  // the next choice in this line, or the one before
  turn(by, round = true) {
    const r = this.rows[this.row]
    if (!r) return false
    const n = r.list.length,
      to = round ? (r.at + by + n) % n : Math.min(n - 1, Math.max(0, r.at + by))
    if (to === r.at) return false
    r.at = to
    return true
  }
  get changes() {
    const parts = {},
      jobs = []
    for (const r of this.rows) {
      if (r.at === r.was) continue
      if (r.slot) parts[r.slot] = r.list[r.at]
      else jobs.push(r.job)
    }
    return { parts, jobs }
  }
  get empty() {
    return this.rows.every((r) => r.at === r.was)
  }
  // the car as it would be
  get then() {
    return measure(tune({ ...this.book.fitted, ...this.changes.parts }))
  }
  get price() {
    const { parts, jobs } = this.changes
    return [...Object.values(parts), ...jobs].reduce((n, id) => n + this.book.price(id), 0)
  }
  // is there something on it that can't be had?
  get missing() {
    const { parts, jobs } = this.changes
    return [...Object.values(parts), ...jobs].map((id) => ({ id, ...this.book.may(id) })).filter((o) => !o.ok)
  }
  // how long it takes, and what there is to hear meanwhile
  get work() {
    const { parts, jobs } = this.changes,
      all = [...Object.keys(parts).map((s) => WORK[s]), ...jobs.map((id) => JOBS.find((j) => j.id === id)).map((j) => [j.mins, j.sound])]
    return { mins: all.reduce((n, [m]) => n + m, 0), n: Math.max(2, all.length + 1), sounds: all.map(([, s]) => s) }
  }
}

// ---------------------------------------------------------------- on paper
const SANS =
    '"Helvetica Neue", Helvetica, "Noto Sans", "Noto Sans SC", "Noto Sans Devanagari", "Noto Sans Bengali", "Noto Sans Arabic", Arial, sans-serif',
  JP = 'JPSigns, "Hiragino Sans", "Noto Sans JP", "Noto Sans CJK JP", "Yu Gothic", sans-serif',
  INK = '#23252c',
  PALE = 'rgba(35, 37, 44, .55)',
  RED = '#c2261d',
  // on whose paper it is printed: their names, and the colour of their signs
  HEADS = {
    gas: ['黄金石油', 'OGON OIL', '#c8480c'],
    tyres: ['足元タイヤ', 'ASHIMOTO', '#b01f18'],
    tune: ['深夜工房', 'MIDNIGHT WORKS', '#2a2266'],
    body: ['色彩ボディ', 'SHIKISAI BODY', '#0a5560'],
    store: ['月マート', 'TSUKI MART', '#0d3a86'],
  }
// What the car can do, and how each number is written down.
export const FIGURES = [
  ['power', (m) => m.ps, 0, 'PS'],
  ['weight', (m) => m.kg, 0, 'kg'],
  ['hundred', (m) => m.zero, 1, 's'],
  ['quarter', (m) => m.quarter, 1, 's'],
  ['top', (m) => m.top, 0, 'km/h'],
  ['stop', (m) => m.stop, 1, 'm'],
  ['grip', (m) => m.g, 2, 'g'],
]
const fit = (g, text, room, size, weight = 700, font = SANS) => {
  do g.font = `${weight} ${size}px ${font}`
  while (g.measureText(text).width > room && (size -= 1) > 12)
  return size
}
// a line, cut where its language allows it
const wrap = (g, text, room, lang) => {
  const parts =
      typeof Intl.Segmenter === 'function'
        ? [...new Intl.Segmenter(lang, { granularity: 'word' }).segment(text)].map((s) => s.segment)
        : text.split(/(?<= )/),
    rows = ['']
  for (const s of parts) {
    if (rows.at(-1).trim() && /[\p{L}\p{N}]/u.test(s) && g.measureText(rows.at(-1) + s).width > room) rows.push('')
    rows[rows.length - 1] += s
  }
  return rows.map((r) => r.trim())
}
// how it looks from outside, in one line
export const state = (book) => (book.dirt < 0.25 ? 'car.clean' : book.dirt < 0.7 ? 'car.dusty' : 'car.dirty')
// a hand with a red pencil isn't a printing press: every stroke is a little off
const pencil = (g, pts, wide = 7) => {
  g.strokeStyle = RED
  g.lineWidth = wide
  g.lineCap = g.lineJoin = 'round'
  g.beginPath()
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.stroke()
}
const tick = (g, x, y, s) =>
  pencil(
    g,
    [
      [x - s * 0.42, y + s * 0.02],
      [x - s * 0.1, y + s * 0.4],
      [x + s * 0.62, y - s * 0.62],
    ],
    s * 0.2,
  )

// Prints it. o: { order, t: the lines, lang, dir, tall, when: what o'clock it is when they are done }. Says where it can be touched, as shares of it.
export function sheet(g, [W, H], o) {
  const { order: q, t, lang, dir, tall, when } = o,
    rtl = dir === 'rtl',
    spots = [],
    num = (v, n) => new Intl.NumberFormat(lang, { minimumFractionDigits: n, maximumFractionDigits: n }).format(v),
    yen = (v) => '¥' + new Intl.NumberFormat(lang).format(v),
    put = (s, x, y, size, col = INK, side = 'start', weight = 600, font = SANS) => {
      g.font = `${weight} ${size}px ${font}`
      g.direction = dir
      g.textAlign = side
      g.textBaseline = 'middle'
      g.fillStyle = col
      g.fillText(s, x, y)
    },
    spot = (name, x, y, w, h) => spots.push({ name, u: (x + w / 2) / W, v: (y + h / 2) / H, w: w / W, h: h / H }),
    // what stands on the left in English stands on the right in Arabic
    flip = (x, w = 0) => (rtl ? W - x - w : x)
  // the paper, on a board with a clip
  g.fillStyle = '#4a2f17'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#efeadb'
  g.fillRect(14, 14, W - 28, H - 28)
  const [jp, latin, col] = HEADS[q.shop],
    M = tall ? 44 : 54, // the margin
    head = tall ? 128 : 138
  g.fillStyle = col
  g.fillRect(14, 14, W - 28, head)
  put(jp, flip(M), 14 + head * 0.5, tall ? 58 : 68, '#fbfaf4', 'start', 700, JP)
  g.font = `700 ${tall ? 58 : 68}px ${JP}`
  const after = M + g.measureText(jp).width + 26
  put(latin, flip(after), 14 + head * 0.56, fit(g, latin, W * 0.3, tall ? 30 : 38), '#fbfaf4')
  const title = t('order.title')
  put(title, flip(W - M), 14 + head * 0.53, fit(g, title, W - after - M - W * 0.3 - 20, tall ? 36 : 44), '#fbfaf4', 'end')
  // the clip lies over its upper edge
  g.fillStyle = '#8d9094'
  g.fillRect(W / 2 - 120, 0, 240, 26)
  g.fillStyle = '#b9bcbf'
  g.fillRect(W / 2 - 120, 0, 240, 9)

  // ---- one line for each thing they do
  const parts = q.rows.some((r) => r.slot),
    side = parts && !tall ? W * 0.61 : W, // the figures stand beside the lines, or below them
    top = 14 + head + (tall ? 18 : 22),
    foot = tall ? (parts ? H * 0.355 : H * 0.2) : 140,
    step = Math.min(tall ? 118 : 132, (H - foot - top - 14) / q.rows.length),
    wide = side - M - (side === W ? M : 26),
    name = (id, r) =>
      r.job
        ? t('job.' + r.job)
        : id === choices(r.slot)[0].id && r.slot !== 'paint' && r.slot !== 'tyres'
          ? t('part.original')
          : find(id).name
  q.rows.forEach((r, i) => {
    const y = top + step * i,
      mid = y + step / 2,
      on = i === q.row,
      done = r.at !== r.was,
      x0 = M
    if (on) {
      g.fillStyle = 'rgba(194, 160, 60, .30)'
      g.fillRect(flip(x0 - 16, wide + 32), y + 3, wide + 32, step - 6)
    }
    if (i) {
      g.fillStyle = 'rgba(35, 37, 44, .22)'
      g.fillRect(flip(x0, wide), y - 1, wide, 2.5)
    }
    if (r.job) {
      // a box to tick
      const s = Math.min(58, step * 0.5)
      g.strokeStyle = INK
      g.lineWidth = 4
      g.strokeRect(flip(x0 + 6, s), mid - s / 2, s, s)
      if (r.at) tick(g, flip(x0 + 6, s) + s / 2, mid, s)
      const text = name(null, r)
      put(text, flip(x0 + s + 40), mid, fit(g, text, wide - s - 60, Math.min(52, step * 0.44)), INK, 'start', 700)
      spot('row' + i, flip(x0, wide), y, wide, step)
      return
    }
    // what it is, and which of them
    const label = t('part.' + r.slot),
      own = wide * 0.31,
      arrows = Math.min(54, step * 0.5),
      room = wide - own - 2 * arrows - 46,
      text = name(r.list[r.at], r),
      cx = x0 + own + arrows + 14 + room / 2
    put(label, flip(x0), mid, fit(g, label, own - 16, Math.min(36, step * 0.34)), PALE)
    const s = fit(g, text, room, Math.min(46, step * 0.42))
    put(text, flip(cx), mid, s, done ? RED : INK, 'center', 700)
    if (done) {
      g.font = `700 ${s}px ${SANS}`
      tick(g, flip(x0 + own + arrows + 14 + room + 4) + (rtl ? -6 : 6), mid - step * 0.22, Math.min(34, step * 0.32))
    }
    // the arrows to both sides of it: left is left, whichever way one reads
    for (const [n, x, k] of [
      ['less', x0 + own, rtl ? 1 : -1],
      ['more', x0 + own + arrows + 28 + room, rtl ? -1 : 1],
    ]) {
      const ax = flip(x, arrows) + arrows / 2
      g.fillStyle = on ? INK : 'rgba(35, 37, 44, .38)'
      g.beginPath()
      g.moveTo(ax + k * arrows * 0.3, mid)
      g.lineTo(ax - k * arrows * 0.2, mid - arrows * 0.32)
      g.lineTo(ax - k * arrows * 0.2, mid + arrows * 0.32)
      g.fill()
      // (whichever half of the line is nearer to it counts)
      const half = (wide - own) / 2
      spot(`row${i}.${k < 0 ? 'less' : 'more'}`, flip(n === 'less' ? x0 + own : x0 + own + half, half), y, half, step)
    }
    spot('row' + i, flip(x0, own), y, own, step)
  })

  // ---- what the car would be like
  let below = top + step * q.rows.length + 26,
    beside = [M, W - 2 * M]
  if (parts) {
    const { now, then } = q,
      x = tall ? M : side + 26,
      w = tall ? W - 2 * M : W - side - 26 - M,
      y0 = tall ? top + step * q.rows.length + 14 : top,
      // (upright there is only room for four of them, in two columns)
      list = tall ? FIGURES.filter(([n]) => /power|weight|hundred|stop|grip|top/.test(n)) : FIGURES,
      cols = tall ? 2 : 1,
      one = tall ? 62 : 74,
      cw = w / cols - (tall ? 14 : 0)
    list.forEach(([n, of, digits, unit], i) => {
      const cx = x + (i % cols) * (cw + 28),
        y = y0 + one * (Math.floor(i / cols) + 0.5),
        a = num(of(now), digits),
        b = num(of(then), digits),
        size = tall ? 28 : 34
      g.fillStyle = 'rgba(35, 37, 44, .16)'
      g.fillRect(flip(cx, cw), y + one / 2 - 2, cw, 2)
      const label = t('figure.' + n)
      put(label, flip(cx), y, fit(g, label, cw * (tall ? 0.45 : 0.42), size * 0.86), PALE)
      put(unit, flip(cx + cw), y, size * 0.72, PALE, 'end')
      const end = cx + cw - (tall ? 58 : 74)
      g.font = `700 ${size}px ${SANS}`
      const bw = g.measureText(b).width
      if (a === b) put(a, flip(end), y, size, INK, 'end', 700)
      else {
        // the old number is crossed out, and the new one stands next to it
        put(b, flip(end), y, size, RED, 'end', 700)
        put(a, flip(end - bw - 24), y, size * 0.86, PALE, 'end')
        g.font = `600 ${size * 0.86}px ${SANS}`
        const aw = g.measureText(a).width,
          ax = flip(end - bw - 24 - aw, aw)
        pencil(
          g,
          [
            [ax - 5, y + 3],
            [ax + aw + 5, y - 3],
          ],
          3.5,
        )
      }
    })
    below = y0 + one * Math.ceil(list.length / cols) + (tall ? 14 : 26)
    beside = [x, w]
  }
  // and a word about whatever the finger is on
  const r = q.rows[Math.min(q.row, q.last - 1)],
    word = q.row === q.last || r.slot === 'paint' ? '' : t('say.' + (r.job || r.list[r.at])),
    more = q.shop === 'gas' ? [t('car.tank', { count: Math.round(q.book.tank) }), t(state(q.book))] : []
  if (word || more.length) {
    const [x, w] = beside,
      room = (tall || !parts ? H - (tall ? 118 : 132) - 14 : H - foot - 8) - below - (more.length ? 110 : 0)
    let size = tall ? 30 : 36,
      lines
    for (; ; size -= 1) {
      g.font = `italic 600 ${size}px ${SANS}`
      lines = wrap(g, word, w, lang)
      if (size < 17 || lines.length * size * 1.28 < room) break
    }
    const write = (s, y, col) => {
      g.font = `italic 600 ${size}px ${SANS}`
      g.direction = dir
      g.textAlign = 'start'
      g.textBaseline = 'middle'
      g.fillStyle = col
      g.fillText(s, flip(x), y)
    }
    if (word) lines.forEach((s, k) => write(s, below + size * (0.7 + 1.28 * k), '#24407c'))
    more.forEach((s, k) => write(s, H - (tall ? 118 : 132) - 14 - size * 1.4 * (more.length - k - 0.3), PALE))
  }

  // ---- the box at the bottom
  {
    const y = H - 14 - (tall ? 104 : 118),
      h = tall ? 88 : 100,
      on = q.row === q.last,
      w = W - 2 * M,
      miss = q.missing[0],
      line = q.empty ? t('order.none') : t('order.hand'),
      note = miss
        ? t('order.missing', { what: miss.needs.length ? miss.needs.map((n) => t('stamp.' + n)).join(', ') : yen(miss.short) })
        : q.empty
          ? ''
          : t('order.ready', { time: when(q.work.mins) }) + '  ·  ' + (q.price ? yen(q.price) : t('order.free'))
    g.fillStyle = on ? 'rgba(194, 160, 60, .30)' : 'rgba(255, 255, 255, .35)'
    g.fillRect(M, y, w, h)
    g.strokeStyle = miss ? PALE : INK
    g.lineWidth = on ? 6 : 3.5
    g.strokeRect(M, y, w, h)
    const half = note ? w * 0.46 : w - 40
    put(
      line,
      note ? flip(M + 24) : W / 2,
      y + h / 2,
      fit(g, line, half - 24, tall ? 38 : 46),
      miss ? PALE : INK,
      note ? 'start' : 'center',
      700,
    )
    if (note) put(note, flip(W - M - 22), y + h / 2, fit(g, note, w - half - 40, tall ? 27 : 32, 600), PALE, 'end')
    spot('hand', M, y, w, h)
  }
  return spots
}
