import { sign } from './chart.js'
import { pen, penned, writable, stroke } from './pen.js'

// The card in the case of a tape: what was driven, and the moments somebody thought worth marking, written by hand. On its front the
// roads, as stickers, what the night was like and what it all came to; next to that, and on its back, the moments in their order.
// A tape nobody has used yet has an empty one. papers.js holds it up, and the upper side of the cassette, with its label, is
// drawn here as well.
const SANS =
    '"Helvetica Neue", Helvetica, "Noto Sans", "Noto Sans SC", "Noto Sans Devanagari", "Noto Sans Bengali", "Noto Sans Arabic", Arial, sans-serif',
  PAPER = '#f2edde',
  BLUE = '#1b2a80',
  RED = '#b8261c',
  GREY = '#565149',
  STRIPES = ['#c4301f', '#e08a24', '#2a5a9c'],
  EDGE = 54, // how far the words stay away from the edge of a panel
  TOP = 112

// ---------------------------------------------------------------- one line of words, by hand if the hand can
const byHand = (s, o) => o.dir !== 'rtl' && writable(s),
  type = (size, weight = 600) => `${weight} ${size * 1.9}px ${SANS}`,
  long = (g, s, size, o) => {
    if (byHand(s, o)) return penned(s, size)
    g.font = type(size)
    g.direction = o.dir
    return g.measureText(s).width
  },
  // at: where the line begins (with end, where it ends); y: what it stands on
  write = (g, s, at, y, size, o, { ink = BLUE, end = false, thick, dice } = {}) => {
    const rtl = o.dir === 'rtl',
      w = long(g, s, size, o),
      x = rtl === end ? at : at - w
    if (byHand(s, o)) pen(g, s, x, y, size, { ink, thick, dice })
    else {
      g.font = type(size)
      g.direction = o.dir
      g.textAlign = 'left'
      g.textBaseline = 'alphabetic'
      g.fillStyle = ink
      g.fillText(s, x, y)
    }
    return w
  },
  // cut into rows, where its language allows it
  rows = (g, s, size, room, o) => {
    const parts =
        byHand(s, o) || typeof Intl.Segmenter !== 'function'
          ? s.split(/(?<= )/)
          : [...new Intl.Segmenter(o.lang, { granularity: 'word' }).segment(s)].map((q) => q.segment),
      cut = (room) => {
        const out = ['']
        for (const p of parts) {
          // (a full stop never begins a line)
          if (out.at(-1).trim() && /[\p{L}\p{N}]/u.test(p) && long(g, (out.at(-1) + p).trimEnd(), size, o) > room) out.push('')
          out[out.length - 1] += p
        }
        return out.map((r) => r.trim())
      },
      first = cut(room)
    // nobody leaves a single word on a line of its own if there is another way
    if (first.length > 1 && long(g, first.at(-1), size, o) < room * 0.3)
      for (const k of [0.9, 0.8, 0.7]) {
        const next = cut(room * k)
        if (next.length > first.length) break
        if (long(g, next.at(-1), size, o) >= room * 0.3) return next
      }
    return first
  }

// ---------------------------------------------------------------- which moments go where
// How high the moments are at a size, one after the other
const high = (g, m, size, room, o) => size * (3 + rows(g, m.text, size, room, o).length * 2.26)
// The sides of a card, each a list of its panels: two next to each other, or in an upright window one. A panel is 'front', 'empty', or
// a list of moments. size: how large they are written.
export function sides(g, [W, H], w, o) {
  if (!w) return { sides: [o.tall ? ['front'] : ['front', 'empty']], size: 0 }
  const n = o.tall ? 1 : 2,
    room = W / n - 2 * EDGE,
    most = 3, // panels for the moments
    space = H - TOP - 52
  for (let size = o.tall ? 25 : 24; ; size -= 0.5) {
    const lists = [[]]
    let y = 0
    for (const m of w.marks) {
      const h = high(g, m, size, room, o)
      if (y + h > space && lists.at(-1).length) {
        lists.push([])
        y = 0
      }
      lists.at(-1).push(m)
      y += h
    }
    if (lists.length > most && size > 15) continue
    const all = ['front', ...(w.marks.length || !o.tall ? lists : [])],
      out = []
    for (let i = 0; i < all.length; i += n) out.push(all.slice(i, i + n))
    if (out.at(-1).length < n) out.at(-1).push([])
    return { sides: out, size }
  }
}

// ---------------------------------------------------------------- the panels
const stripes = (g, x, y, w, h) => STRIPES.forEach((c, i) => ((g.fillStyle = c), g.fillRect(x, y + (i * h) / 2.7, w, h / 3.7)))
// fives, the way they are counted in Japan: one character of five strokes
const FIVE = ['3,3 17,2.6', '10,3 9.8,17', '10,9.8 16,9.4', '5,9 4.8,17', '1.6,17.2 18.4,16.8'].map((s) =>
  s.split(' ').map((p) => p.split(',').map(Number)),
)
const tally = (g, x, y, size, n, rtl) => {
  g.strokeStyle = BLUE
  g.lineWidth = size * 0.105
  g.lineCap = 'round'
  for (let i = 0; i < Math.min(n, 40); i += 5) {
    const at = x + (rtl ? -1 : 1) * (i / 5) * size * 1.22 - (rtl ? size : 0)
    for (const [k, P] of FIVE.slice(0, n - i).entries())
      stroke(
        g,
        P.map(([a, b]) => [
          at + ((a + 0.5 * Math.sin(i * 3 + k * 5)) * size) / 20,
          y - size + ((b + 0.5 * Math.cos(i * 7 + k)) * size) / 20,
        ]),
      )
  }
}

function front(g, x, w, H, s, o) {
  const rtl = o.dir === 'rtl',
    a = rtl ? x + w : x, // where a line begins, and where it ends
    b = rtl ? x : x + w
  g.direction = 'ltr'
  g.textBaseline = 'alphabetic'
  g.textAlign = rtl ? 'right' : 'left'
  g.fillStyle = '#1e1e25'
  g.font = `700 57px ${SANS}`
  g.fillText('NIGHT TAPE', a, 163)
  g.fillStyle = GREY
  g.font = `600 27px ${SANS}`
  g.fillText('8 mm · 120', a, 203)
  g.fillStyle = STRIPES[0]
  g.fillRect(x, 226, w, 5)
  if (!s) return empty(g, x, w, H, 300)
  let size = 31
  while (size > 18 && long(g, s.no, size, o) > w * 0.34) size--
  const wide = write(g, s.no, b, 160, size, o, { ink: RED, end: true, thick: 1.9 })
  g.strokeStyle = RED
  g.lineWidth = 5
  g.lineCap = 'round'
  stroke(g, [
    [rtl ? b - 4 : b - wide - 4, 174],
    [rtl ? b + wide * 0.5 : b - wide * 0.5, 171],
    [rtl ? b + wide + 5 : b + 5, 175],
  ])
  write(g, s.date, b, 211, 15.5, o, { ink: GREY, end: true })

  // the roads, as stickers, in the order they were driven
  let y = 256
  const gap = 46
  let T = 43,
    put
  // two rows of them, if that can be done
  for (; ; T--) {
    put = []
    let used = 0
    for (const r of s.roads) {
      const [rw, rh] = sign(g, 0, 0, { ...r, T, most: T * 7.2, dry: true })
      if (!put.length || used + gap + rw > w) {
        put.push([])
        used = -gap
      }
      used += gap + rw
      put.at(-1).push({ ...r, rw, rh })
    }
    if (put.length < 3 || T < 36) break
  }
  let k = 0
  for (const [i, list] of put.entries()) {
    let at = a
    const h = Math.max(...list.map((r) => r.rh))
    for (const [j, r] of list.entries()) {
      const mid = at + ((rtl ? -1 : 1) * r.rw) / 2
      g.save()
      g.translate(mid, y + h / 2)
      g.rotate([-0.022, 0.016, -0.009, 0.026, -0.018, 0.011][k++ % 6])
      sign(g, 0, 0, { ...r, T, most: T * 7.2 })
      g.restore()
      at += (rtl ? -1 : 1) * r.rw
      // and an arrow to the next one
      if (j < list.length - 1 || i < put.length - 1)
        if (Math.abs(at + (rtl ? -1 : 1) * 40 - a) < w + 30) pen(g, rtl ? '←' : '→', at + (rtl ? -37 : 13), y + h / 2 + 9, 15, { dice: k })
      at += (rtl ? -1 : 1) * gap
    }
    y += h + 20
  }
  if (s.none) y += 26
  if (s.none) write(g, s.none, a, (y += 40), 23, o)

  // how far, and what it was like
  let f = 23
  while (f > 14 && long(g, s.far, f, o) > w) f--
  write(g, s.far, a, (y += 64), f, o)
  const label = Math.max(0, ...s.tally.map(([name]) => long(g, name, 19, o)))
  y += 20
  for (const [name, n] of s.tally) {
    y += 56
    write(g, name, a, y, 19, o, { ink: GREY })
    tally(g, a + (rtl ? -1 : 1) * (label + 26), y + 2, 41, n, rtl)
  }
  // and the last word
  let big = o.tall ? 32 : 30,
    words
  for (; ; big--) {
    words = rows(g, s.word, big, w, o)
    if (big < 18 || (words.length < 4 && y + 34 + words.length * big * 2.2 < H - 48)) break
  }
  const low = Math.min(H - 74, Math.max(y + 110 + (words.length - 1) * big * 2.2, H - (o.tall ? 190 : 96)))
  g.save()
  g.translate(a, low)
  g.rotate(rtl ? 0.014 : -0.014)
  words.forEach((r, i) => write(g, r, 0, (i - words.length + 1) * big * 2.2, big, o, { thick: 1.85 }))
  const last = long(g, words.at(-1), big, o) * (rtl ? -1 : 1)
  g.strokeStyle = BLUE
  g.lineWidth = big * 0.17
  g.lineCap = 'round'
  stroke(g, [
    [last * 0.02, big * 0.98],
    [last * 0.45, big * 0.82],
    [last * 1.01, big * 1.02],
    [last * 0.86, big * 1.18],
    [last * 0.3, big * 1.14],
  ])
  g.restore()
}
// lines nobody has written on
function empty(g, x, w, H, y = TOP + 74) {
  g.fillStyle = 'rgba(42, 90, 156, .30)'
  for (; y < H - 60; y += 78) g.fillRect(x, y, w, 2.5)
}
function list(g, x, w, H, marks, size, o, on) {
  const rtl = o.dir === 'rtl',
    a = rtl ? x + w : x,
    way = rtl ? -1 : 1
  let y = TOP
  for (const [i, m] of marks.entries()) {
    y += size * 1.68
    // its number, when it was, and where
    let at = a + way * (write(g, m.no, a, y, size * 0.86, o, { ink: RED, thick: 2.1 }) + size * 1.1)
    at += way * (write(g, m.time, at, y, size * 0.74, o, { ink: GREY }) + size * 0.95)
    let small = size * 0.74
    while (small > 9 && long(g, m.at, small, o) > w - Math.abs(at - a)) small -= 0.5
    if (m.at) write(g, m.at, at, y, small, o, { ink: GREY })
    y += size * 0.3
    for (const r of rows(g, m.text, size, w, o)) write(g, r, a, (y += size * 2.26), size, o, { dice: i })
    y += size * 1.02
    if (i < marks.length - 1) {
      g.fillStyle = 'rgba(42, 90, 156, .26)'
      g.fillRect(x, y - size * 0.1, w, 2.5)
    }
  }
  if (!marks.length) empty(g, x, w, H)
  if (on) pen(g, rtl ? '←' : '→', rtl ? x - 14 : x + w - 26, H - 26, 24, { ink: BLUE, thick: 2 })
}
// where a cup of coffee has stood that was too full
const stain = (g, x, y, r) => {
  g.save()
  g.lineCap = 'round'
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2,
      k = 0.5 + 0.5 * Math.sin(a * 2 + 0.6) * Math.sin(a * 3 + 1)
    g.strokeStyle = `rgba(112, 66, 24, ${0.1 + 0.3 * k})`
    g.lineWidth = r * (0.035 + 0.075 * k)
    g.beginPath()
    g.arc(x, y, r * (1 + 0.012 * Math.sin(a * 5)), a, a + 0.12)
    g.stroke()
  }
  g.fillStyle = 'rgba(120, 72, 28, .07)'
  g.beginPath()
  g.arc(x, y, r * 0.98, 0, 7)
  g.fill()
  for (const [a, d, q] of [
    [0.4, 1.3, 0.07],
    [0.62, 1.5, 0.035],
    [3.6, 1.22, 0.045],
  ]) {
    g.fillStyle = 'rgba(112, 66, 24, .3)'
    g.beginPath()
    g.arc(x + Math.cos(a) * r * d, y + Math.sin(a) * r * d, r * q, 0, 7)
    g.fill()
  }
  g.restore()
}

// Prints one side of a card and says where it can be touched to turn it. w: its words, from tell() in tape.js, or null for a blank one;
// o: { tall, at: which side, plan: from sides(), lang, dir, less, more: whether there is anything before it and after it }
export function card(g, [W, H], w, o) {
  const n = o.tall ? 1 : 2,
    wide = W / n,
    { sides: all, size } = o.plan,
    side = all[o.at],
    at = o.tall ? 0.74 : 0.36
  g.fillStyle = PAPER
  g.fillRect(0, 0, W, H)
  stripes(g, 0, 34, W, 44)
  if (w?.spilt && !o.at) stain(g, W * (o.dir === 'rtl' ? 1 - at : at), H * 0.65, 128)
  side.forEach((p, i) => {
    const x = (o.dir === 'rtl' ? n - 1 - i : i) * wide + EDGE,
      room = wide - 2 * EDGE
    if (p === 'front') front(g, x, room, H, w, o)
    else if (p === 'empty') empty(g, x, room, H)
    else list(g, x, room, H, p, size, o, i === n - 1 && o.at + 1 < all.length)
  })
  if (n > 1) {
    // the crease
    const f = g.createLinearGradient(W / 2 - 46, 0, W / 2 + 46, 0)
    f.addColorStop(0, 'rgba(70, 58, 40, 0)')
    f.addColorStop(0.5, 'rgba(70, 58, 40, .26)')
    f.addColorStop(1, 'rgba(70, 58, 40, 0)')
    g.fillStyle = f
    g.fillRect(W / 2 - 46, 0, 92, H)
  }
  return [
    { name: 'less', u: 0.25, v: 0.5, w: 0.5, h: 1 },
    { name: 'more', u: 0.75, v: 0.5, w: 0.5, h: 1 },
  ].filter((s) => ((s.name === 'more') !== (o.dir === 'rtl') ? o.more : o.less))
}

// The upper side of the cassette, all of it: the plastic, the window with the two reels behind it, and the label with the number of the
// tape. box: where on the sheet; no: the number, or nothing on a new one; name: of the road it ended on
export function shell(g, [x, y, w, h], { no, name, dir }) {
  const k = w / 95 // dots for a millimetre
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  g.translate(x, y)
  g.scale(k, k)
  const H = h / k,
    box = (a, b, c, d, r, col) => {
      g.fillStyle = col
      g.beginPath()
      g.roundRect(a, b, c, d, r)
      g.fill()
    }
  g.fillStyle = '#26262b'
  g.fillRect(0, 0, 95, H)
  // the lid over the tape, along the edge that goes in first
  box(0, 0, 95, 10.5, 0, '#2f2f35')
  g.fillStyle = '#0c0c0e'
  g.fillRect(0, 10.5, 95, 0.7)
  // the window: two reels, one of them fuller, and their white hubs
  box(17, 46.2, 61, 13.2, 1.6, '#3a3a41')
  g.save()
  g.beginPath()
  g.roundRect(17.8, 47, 59.4, 11.6, 1.2)
  g.clip()
  g.fillStyle = '#15110f'
  g.fillRect(17, 46, 62, 14)
  for (const [cx, r] of [
    [31, 17],
    [64, 11],
  ]) {
    g.fillStyle = '#2e2019'
    g.beginPath()
    g.arc(cx, 53, r, 0, 7)
    g.fill()
    g.fillStyle = '#d9d7cf'
    g.beginPath()
    g.arc(cx, 53, 6.4, 0, 7)
    g.fill()
    g.fillStyle = '#17171a'
    g.beginPath()
    g.arc(cx, 53, 4.2, 0, 7)
    g.fill()
    g.fillStyle = '#d9d7cf'
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + cx
      g.save()
      g.translate(cx, 53)
      g.rotate(a)
      g.fillRect(2.7, -0.6, 2, 1.2)
      g.restore()
    }
  }
  g.fillStyle = 'rgba(255, 255, 255, .10)'
  g.beginPath()
  g.moveTo(20, 60)
  g.lineTo(30, 46)
  g.lineTo(38, 46)
  g.lineTo(28, 60)
  g.fill()
  g.restore()
  // the label
  box(6, 13.4, 83, 30.6, 1.1, '#f4f1e6')
  STRIPES.forEach((c, i) => ((g.fillStyle = c), g.fillRect(6, 15 + i * 1.75, 83, 1.2)))
  g.fillStyle = '#1e1e25'
  g.font = `700 4.9px ${SANS}`
  g.textBaseline = 'alphabetic'
  g.direction = 'ltr'
  g.textAlign = 'left'
  g.fillText('NIGHT TAPE', 9, 25.4)
  g.textAlign = 'right'
  g.fillStyle = GREY
  g.font = `600 3.6px ${SANS}`
  g.fillText('8 mm · 120', 86, 25.2)
  if (no) {
    // the number, and where it ended
    const big = pen(g, String(no), 10, 41.4, 7.4, { ink: RED, thick: 1.9 })
    if (name) {
      const o = { dir }
      let size = 4.6
      while (size > 2 && long(g, name, size, o) > 73 - big - 6) size -= 0.2
      const wide = long(g, name, size, o)
      if (byHand(name, o)) pen(g, name, 16 + big, 41, size, { ink: BLUE })
      else {
        g.font = type(size)
        g.fillStyle = BLUE
        g.direction = dir
        g.textAlign = 'left'
        g.fillText(name, Math.max(16 + big, 86 - wide), 41)
      }
    }
  } else
    for (const q of [33, 41]) {
      g.fillStyle = 'rgba(42, 90, 156, .4)'
      g.fillRect(9, q, 77, 0.35)
    }
  g.restore()
}
