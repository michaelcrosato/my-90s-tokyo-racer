import { own, car, stamps } from './booklet.js'

// What is printed in the book that came with the car: what every button does, on whatever you have in your hands, and a few things
// worth knowing. They are set on pages, as large as they fit; papers.js holds the book up. At the end of it somebody keeps a record of the car
// itself (booklet.js).
const SANS =
    '"Helvetica Neue", Helvetica, "Noto Sans", "Noto Sans SC", "Noto Sans Devanagari", "Noto Sans Bengali", "Noto Sans Arabic", Arial, sans-serif',
  JP = 'JPSigns, "Hiragino Sans", "Noto Sans JP", "Noto Sans CJK JP", "Yu Gothic", sans-serif',
  BLUE = '#1d3f77',
  INK = '#23252c',
  PAPER = '#efeadb'

// All its pages, one after the other. hands: pad, keys or touch; label: what a button is called there; t: the lines; tall: if only one
// of them is open at a time; book: what the last pages are about (book.js).
export function contents(hands, label, t, tall, book) {
  const pad = hands === 'pad',
    rows = [
      ['steer', 'steer'],
      ['gas', 'gas'],
      ['brake', 'brake'],
      ['look', pad ? 'look' : 'mouse'],
      ['down up', 'gears'],
      ['auto', 'auto'],
      ['wipe', 'wipe'],
      ['hold', 'hold'],
      ...(pad ? [] : [['map', 'map']]),
      ['tape', 'tape'],
      ['cam', 'cam'],
      ['view', 'view'],
      ['speed', 'speed'],
      ['radio', 'radio'],
      ...(pad
        ? []
        : [
            ['zoom', 'zoom'],
            ['full', 'full'],
          ]),
    ].map(([a, id]) => [
      // (what a mouse does is said in words, and those are one cap)
      a.split(' ').flatMap((x) => (!pad && /look|zoom/.test(x) ? [label(x)] : label(x).split(' '))),
      t('book.' + id),
    ]),
    half = Math.ceil(rows.length / 2),
    how = t('book.title'),
    more = t('book.more'),
    say = (...ids) => ids.map((id) => t('book.' + id))
  return [
    ...(hands === 'touch'
      ? tall
        ? [{ title: how, phone: 0.42, notes: say('touch.steer', 'touch.look', 'touch.dash') }]
        : [
            { title: how, phone: 1 },
            { title: how, notes: say('touch.steer', 'touch.look', 'touch.dash') },
          ]
      : [
          { title: how, rows: rows.slice(0, half) },
          { title: how, rows: rows.slice(half) },
        ]),
    { title: more, notes: say('self', 'fork', 'maps', 'index') },
    { title: more, notes: say('clock', 'quick', 'rain') },
    { title: more, notes: say('park', 'circuit') },
    { title: more, notes: say('country', 'town') },
    ...(book ? own(book, t) : []),
  ]
}

// a line, cut where its language allows it
const wrap = (g, text, room, lang) => {
  const parts =
      typeof Intl.Segmenter === 'function'
        ? [...new Intl.Segmenter(lang, { granularity: 'word' }).segment(text)].map((s) => s.segment)
        : text.split(/(?<= )/),
    rows = ['']
  for (const s of parts) {
    // (a full stop never begins a line)
    if (rows.at(-1).trim() && /[\p{L}\p{N}]/u.test(s) && g.measureText(rows.at(-1) + s).width > room) rows.push('')
    rows[rows.length - 1] += s
  }
  return rows.map((r) => r.trim())
}

// Sets one page. x, y: its upper left corner; w, h: its size. page: { title, rows: [[buttons, what they do]], notes: [sentences], phone:
// how much of the page a drawing of one takes }
function page(g, x, y, w, h, it, o) {
  const { title, rows, notes, phone } = it,
    { lang, dir } = o
  const rtl = dir === 'rtl',
    line = (s, at, y, size, col, weight = 600, side = 'start') => {
      g.font = `${weight} ${size}px ${SANS}`
      g.direction = dir
      g.textBaseline = 'alphabetic'
      g.textAlign = side
      g.fillStyle = col
      g.fillText(s, at, y)
    }
  let size = 62
  do g.font = `700 ${(size -= 2)}px ${SANS}`
  while (size > 30 && g.measureText(title).width > w)
  line(title, rtl ? x + w : x, y + 58, size, BLUE, 700)
  g.fillStyle = BLUE
  g.fillRect(x, y + 80, w, 7)
  if (it.car) return car(g, x, y, w, h, it.car, o)
  if (it.stamps) return stamps(g, x, y, w, h, it, o, wrap)
  const all = y + h - (y + 112),
    top = y + 112 + (phone && notes ? all * phone : 0),
    room = y + h - top
  if (rows) {
    // every row is as high as the others, so that one finds them at a glance
    const keys = w * 0.36,
      step = Math.min(132, room / rows.length)
    let size = Math.min(46, step * 0.5),
      sets
    for (; ; size -= 2) {
      g.font = `600 ${size}px ${SANS}`
      sets = rows.map(([, text]) => wrap(g, text, w - keys - 26, lang))
      if (size < 22 || sets.every((s) => s.length * size * 1.16 < step - 8)) break
    }
    rows.forEach(([caps], i) => {
      const mid = top + step * (i + 0.5)
      if (i) {
        g.fillStyle = 'rgba(29, 63, 119, .26)'
        g.fillRect(x, top + step * i - 1, w, 2.5)
      }
      // the buttons, drawn as such, next to each other
      let c = Math.min(44, step * 0.42)
      const wide = (s, c) => {
          g.font = `700 ${c}px ${SANS}`
          return Math.max(c * 1.45, g.measureText(s).width + c * 0.7)
        },
        long = (c) => caps.reduce((n, s) => n + wide(s, c) + c * 0.24, -c * 0.24)
      while (c > 18 && long(c) > keys) c--
      let at = rtl ? x + w - keys + (keys - long(c)) / 2 : x + (keys - long(c)) / 2
      // (left is left on a controller, whichever way one reads)
      for (const s of caps) {
        const b = wide(s, c),
          tall = c * 1.5
        g.fillStyle = '#fbfaf4'
        g.strokeStyle = BLUE
        g.lineWidth = 4
        g.beginPath()
        g.roundRect(at, mid - tall / 2, b, tall, c * 0.32)
        g.fill()
        g.stroke()
        g.font = `700 ${c}px ${SANS}`
        g.direction = 'ltr'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillStyle = BLUE
        g.fillText(s, at + b / 2, mid + c * 0.06)
        at += b + c * 0.24
      }
      const set = sets[i],
        edge = rtl ? x + w - keys - 26 : x + keys + 26
      set.forEach((s, k) => line(s, edge, mid + (k - (set.length - 1) / 2) * size * 1.16 + size * 0.35, size, INK))
    })
  }
  if (notes) {
    let size = 48,
      sets
    const pad = 46,
      gap = 34
    for (; ; size -= 1) {
      g.font = `600 ${size}px ${SANS}`
      sets = notes.map((s) => wrap(g, s, w - pad, lang))
      if (size < 20 || sets.reduce((n, s) => n + s.length * size * 1.3 + gap, 0) < room) break
    }
    let at = top + 8
    for (const set of sets) {
      g.fillStyle = BLUE
      g.beginPath()
      g.arc(rtl ? x + w - 12 : x + 12, at + size * 0.62, size * 0.19, 0, 7)
      g.fill()
      set.forEach((s, k) => line(s, rtl ? x + w - pad : x + pad, at + size * (0.95 + 1.3 * k), size, INK))
      at += set.length * size * 1.3 + gap
    }
  }
  if (phone) {
    // a phone between two thumbs: the left half drives, the right half looks around
    const [cx, cy] = [x + w / 2, y + 112 + (all * phone) / 2],
      [a, b] = [w * 0.92, w * 0.46],
      arrow = (px, py, dx, dy, l) => {
        g.beginPath()
        g.moveTo(px - dx * l, py - dy * l)
        g.lineTo(px + dx * l, py + dy * l)
        for (const s of [-1, 1])
          for (const e of [-1, 1]) {
            g.moveTo(px + dx * l * s, py + dy * l * s)
            g.lineTo(px + dx * (l - 22) * s + dy * 18 * e, py + dy * (l - 22) * s + dx * 18 * e)
          }
        g.stroke()
      }
    g.strokeStyle = BLUE
    g.lineWidth = 8
    g.lineCap = g.lineJoin = 'round'
    g.fillStyle = '#fbfaf4'
    g.beginPath()
    g.roundRect(cx - a / 2, cy - b / 2, a, b, 42)
    g.fill()
    g.stroke()
    g.setLineDash([16, 18])
    g.lineWidth = 5
    g.beginPath()
    g.moveTo(cx, cy - b / 2 + 16)
    g.lineTo(cx, cy + b / 2 - 16)
    g.stroke()
    g.setLineDash([])
    for (const s of [-1, 1]) {
      const [px, py] = [cx + s * a * 0.27, cy + b * 0.06]
      g.fillStyle = 'rgba(29, 63, 119, .16)'
      g.beginPath()
      g.arc(px, py, 44, 0, 7)
      g.fill()
      g.lineWidth = 7
      arrow(px, py, 1, 0, 92)
      if (s < 0) arrow(px, py, 0, 1, 80)
      else {
        g.beginPath()
        g.ellipse(px, py - 74, 44, 24, 0, 0, 7)
        g.moveTo(px + 11, py - 74)
        g.arc(px, py - 74, 11, 0, 7)
        g.stroke()
      }
    }
  }
}

// px: how large the open book is printed. o: { tall, sheets: all its pages, at: which one is open (or which two), title, lang, dir }.
// Says where it can be touched to turn the page, as shares of it.
export function pages(g, [W, H], o) {
  const { tall, sheets, at } = o,
    n = tall ? 1 : 2,
    all = Math.ceil(sheets.length / n),
    w = W / n
  g.fillStyle = PAPER
  g.fillRect(0, 0, W, H)
  // a book from right to left begins at the other end
  const order = o.dir === 'rtl' && !tall ? [1, 0] : [0, 1]
  for (let i = 0; i < n; i++) {
    const p = sheets[at * n + i],
      x = order[i] * w * (n - 1)
    // (what stands over both of them is only printed once)
    if (p) page(g, x + 62, 54, w - 124, H - 150, i && p.title === sheets[at * n]?.title ? { ...p, title: '' } : p, o)
    g.font = `700 30px ${SANS}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = BLUE
    g.direction = 'ltr'
    if (p) g.fillText(String(at * n + i + 1), x + w / 2, H - 44)
    // the corner to turn it by
    const next = order[i] === 1 || (tall && at + 1 < all),
      more = o.dir === 'rtl' && !tall ? (next ? at > 0 : at + 1 < all) : next ? at + 1 < all : at > 0
    for (const right of tall ? [false, true] : [order[i] === 1]) {
      if (tall ? (right ? at + 1 >= all : at === 0) : !more) continue
      const [cx, cy, s] = [right ? x + w : x, H, right ? -1 : 1]
      g.fillStyle = 'rgba(80, 66, 40, .22)'
      g.beginPath()
      g.moveTo(cx, cy - 118)
      g.lineTo(cx + s * 118, cy)
      g.lineTo(cx + s * 96, cy - 92)
      g.fill()
      g.fillStyle = '#dcd5c0'
      g.beginPath()
      g.moveTo(cx, cy - 104)
      g.lineTo(cx + s * 104, cy)
      g.lineTo(cx + s * 88, cy - 84)
      g.fill()
      g.fillStyle = '#5b5446'
      g.beginPath()
      g.moveTo(cx, cy - 104)
      g.lineTo(cx + s * 104, cy)
      g.lineTo(cx, cy)
      g.fill()
    }
  }
  // the shade in the middle, where the pages go down
  if (!tall) {
    const f = g.createLinearGradient(W / 2 - 90, 0, W / 2 + 90, 0)
    f.addColorStop(0, 'rgba(70, 58, 40, 0)')
    f.addColorStop(0.5, 'rgba(70, 58, 40, .42)')
    f.addColorStop(1, 'rgba(70, 58, 40, 0)')
    g.fillStyle = f
    g.fillRect(W / 2 - 90, 0, 180, H)
  }
  const spots = [
    { name: 'less', u: 0.25, v: 0.5, w: 0.5, h: 1 },
    { name: 'more', u: 0.75, v: 0.5, w: 0.5, h: 1 },
  ]
  return spots.filter((s) => ((s.name === 'more') !== (o.dir === 'rtl' && !tall) ? at + 1 < all : at > 0))
}
