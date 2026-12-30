import { SLOTS, STOCK, find, tune, measure } from './parts.js'
import { STAMPS } from './book.js'
import { FIGURES, state } from './order.js'

// The last two pages of the book in the car. They aren't printed, somebody keeps them: what is screwed on and what that comes to, and a page for
// stamps, as people here collect them at railway stations. An empty circle says that there is something one hasn't seen yet.
const SANS =
    '"Helvetica Neue", Helvetica, "Noto Sans", "Noto Sans SC", "Noto Sans Devanagari", "Noto Sans Bengali", "Noto Sans Arabic", Arial, sans-serif',
  JP = 'JPSigns, "Hiragino Sans", "Noto Sans JP", "Noto Sans CJK JP", "Yu Gothic", sans-serif',
  BLUE = '#1d3f77',
  INK = '#23252c',
  PALE = 'rgba(35, 37, 44, .55)'
// what is cut into each of them, and its colour
const CUT = {
  park: ['大黒', '#1d5fa8'],
  bridge: ['大橋', '#1d5fa8'],
  circuit: ['紫峰', '#7a3c9c'],
  pass: ['箱根峠', '#23704c'],
  sea: ['湘南', '#1d6f8c'],
  crossing: ['渋谷', '#c2261d'],
  rain: ['雨', '#44607c'],
  dawn: ['夜明', '#cf5a1c'],
  convoy: ['仲間', '#23704c'],
  clean: ['無傷', '#c2261d'],
  shops: ['五店', '#8a3c1c'],
  roads: ['全線', '#c2261d'],
}
const fit = (g, text, room, size, weight = 600, font = SANS) => {
  do g.font = `${weight} ${size}px ${font}`
  while (g.measureText(text).width > room && (size -= 1) > 11)
  return size
}

// what has to be on them, for contents() in manual.js
export const own = (book, t) => [
  { title: t('book.car'), car: book },
  { title: t('book.stamps'), stamps: book, note: t('book.stamps.note') },
]

export function car(g, x, y, w, h, book, { t, lang, dir }) {
  const rtl = dir === 'rtl',
    flip = (a) => (rtl ? 2 * x + w - a : a),
    num = (v, n = 0) => new Intl.NumberFormat(lang, { minimumFractionDigits: n, maximumFractionDigits: n }).format(v),
    put = (s, px, py, size, col, side = 'start', weight = 600) => {
      g.font = `${weight} ${size}px ${SANS}`
      g.direction = dir
      g.textAlign = side
      g.textBaseline = 'middle'
      g.fillStyle = col
      g.fillText(s, flip(px), py)
    },
    say = [t('car.km', { km: num(book.km, book.km < 100 ? 1 : 0) }), t('car.tank', { count: Math.round(book.tank) }), t(state(book))],
    top = y + 112,
    line = Math.min(46, h * 0.05)
  say.forEach((s, i) => put(s, x, top + line * (i + 0.5), fit(g, s, w, 32), INK))
  // what is on it. What isn't the factory's any more stands there in ink.
  const from = top + line * 3 + 18,
    figures = FIGURES.length,
    each = Math.min(50, (y + h - from - 14) / (SLOTS.length + Math.ceil(figures / 2) + 0.4)),
    size = Math.min(31, each * 0.66)
  SLOTS.forEach((slot, i) => {
    const mid = from + each * (i + 0.5),
      id = book.fitted[slot],
      p = find(id),
      other = id !== STOCK[slot],
      name = !other && !/tyres|paint/.test(slot) ? t('part.original') : p.name,
      label = t('part.' + slot)
    g.fillStyle = 'rgba(29, 63, 119, .2)'
    g.fillRect(x, mid + each / 2 - 1, w, 2)
    put(label, x, mid, fit(g, label, w * 0.42, size), PALE)
    if (slot === 'paint') {
      // (and a dab of it)
      const [r, gg, b] = p.col.map((c) => Math.round(255 * Math.min(1, c) ** 0.4545)),
        s = size * 0.8
      g.font = `700 ${size}px ${SANS}`
      g.fillStyle = `rgb(${r}, ${gg}, ${b})`
      g.fillRect(flip(x + w - g.measureText(name).width - 18) - (rtl ? 0 : s), mid - s / 2, s, s)
    }
    put(name, x + w, mid, fit(g, name, w * 0.54, size, 700), other ? BLUE : INK, 'end', 700)
  })
  // and what that comes to
  const m = measure(tune(book.fitted)),
    y2 = from + each * (SLOTS.length + 0.4),
    cw = (w - 36) / 2
  FIGURES.forEach(([n, of, digits, unit], i) => {
    const px = x + (i % 2) * (cw + 36),
      mid = y2 + each * (Math.floor(i / 2) + 0.5),
      text = `${num(of(m), digits)} ${unit}`,
      label = t('figure.' + n)
    put(text, px + cw, mid, size * 0.94, INK, 'end', 700)
    const room = cw - g.measureText(text).width - 12
    put(label, px, mid, fit(g, label, room, size * 0.86), PALE)
  })
}

export function stamps(g, x, y, w, h, { stamps: book, note }, { t, lang, dir }, wrap) {
  const top = y + 118,
    foot = 128,
    cols = 3,
    rows = Math.ceil(STAMPS.length / cols),
    cw = w / cols,
    ch = (h - 118 - foot) / rows,
    r = Math.min(cw * 0.37, ch * 0.35),
    date = new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit' })
  STAMPS.forEach((n, i) => {
    const k = dir === 'rtl' ? cols - 1 - (i % cols) : i % cols,
      cx = x + cw * (k + 0.5),
      cy = top + ch * (Math.floor(i / cols) + 0.5) - 14,
      at = book.stamps[n],
      [cut, col] = CUT[n],
      name = t('stamp.' + n)
    g.save()
    g.translate(cx, cy)
    if (at === undefined) {
      g.strokeStyle = 'rgba(29, 63, 119, .38)'
      g.lineWidth = 3
      g.setLineDash([7, 9])
      g.beginPath()
      g.arc(0, 0, r, 0, 7)
      g.stroke()
      g.setLineDash([])
    } else {
      // pressed on by hand: never quite straight, and never the same amount of ink
      g.rotate((((i * 37) % 23) - 11) * 0.018)
      g.globalAlpha = 0.8 + 0.18 * (((i * 13) % 7) / 7)
      g.strokeStyle = g.fillStyle = col
      g.lineWidth = r * 0.07
      g.beginPath()
      g.arc(0, 0, r, 0, 7)
      g.stroke()
      g.lineWidth = r * 0.03
      g.beginPath()
      g.arc(0, 0, r * 0.88, 0, 7)
      g.stroke()
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.direction = 'ltr'
      fit(g, cut, r * 1.42, Math.round(r * 0.8), 700, JP)
      g.fillText(cut, 0, -r * 0.1)
      g.fillRect(-r * 0.62, r * 0.36, r * 1.24, r * 0.03)
      const when = date.format(new Date(new Date(1993, 9, 18).getTime() + (at + 10031) * 1000))
      fit(g, when, r * 1.32, Math.round(r * 0.29), 700)
      g.fillText(when, 0, r * 0.56)
      // where the rubber hasn't touched the paper
      g.globalAlpha = 1
      g.fillStyle = '#efeadb'
      for (let q = 0; q < 26; q++) {
        const a = ((q * 2.399 + i) % 6.2832) + 0.2,
          d = r * Math.sqrt(((q * 0.618 + i * 0.37) % 1) * 1.05)
        g.beginPath()
        g.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.012 * (1 + ((q * 7) % 4)), 0, 7)
        g.fill()
      }
    }
    g.restore()
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.direction = dir
    fit(g, name, cw - 14, 27)
    g.fillStyle = at === undefined ? PALE : INK
    g.fillText(name, cx, cy + r + 26)
  })
  let size = 27,
    lines
  for (; ; size--) {
    g.font = `italic 600 ${size}px ${SANS}`
    lines = wrap(g, note, w, lang)
    if (size < 16 || lines.length * size * 1.25 < foot - 16) break
  }
  g.fillStyle = PALE
  g.textAlign = 'start'
  lines.forEach((s, k) => g.fillText(s, dir === 'rtl' ? x + w : x, y + h - foot + 20 + size * (0.6 + 1.25 * k)))
}
