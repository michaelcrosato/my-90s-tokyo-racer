// The two machines that write on the picture. The camcorder burns its date into the recording, so that goes on to the tape with
// everything else. The video deck that plays the tape puts its own words on top, clean and sharp: PLAY, PAUSE, and what a dial
// says. Both use the same blocky letters, five dots wide and seven high.
const F = {
  A: '0e11111f111111',
  B: '1e11111e11111e',
  C: '0e11101010110e',
  D: '1c12111111121c',
  E: '1f10101e10101f',
  F: '1f10101e101010',
  G: '0e11101711110f',
  H: '1111111f111111',
  I: '0e04040404040e',
  J: '0702020202120c',
  K: '11121418141211',
  L: '1010101010101f',
  M: '111b1515111111',
  N: '11191513111111',
  O: '0e11111111110e',
  P: '1e11111e101010',
  Q: '0e11111115120d',
  R: '1e11111e141211',
  S: '0f10100e01011e',
  T: '1f040404040404',
  U: '1111111111110e',
  V: '11111111110a04',
  W: '1111111515150a',
  X: '11110a040a1111',
  Y: '11110a04040404',
  Z: '1f01020408101f',
  0: '0e11131519110e',
  1: '040c040404040e',
  2: '0e11010204081f',
  3: '1f02040201110e',
  4: '02060a121f0202',
  5: '1f101e0101110e',
  6: '0608101e11110e',
  7: '1f010204080808',
  8: '0e11110e11110e',
  9: '0e11110f01020c',
  Б: '1f10101e11111e',
  Г: '1f101010101010',
  Д: '060a0a0a0a1f11',
  Ж: '15150e040e1515',
  З: '0e11010601110e',
  И: '11111315191111',
  Л: '07090909090911',
  П: '1f111111111111',
  У: '1111110f01110e',
  Ф: '040e1515150e04',
  Ц: '121212121f0101',
  Ч: '1111110f010101',
  Ш: '1515151515151f',
  Щ: '15151515151f01',
  Ъ: '18080e0909090e',
  Ы: '1111191515151a',
  Ь: '1010101e11111e',
  Э: '0e11010701110e',
  Ю: '1215151d151512',
  Я: '0f11110f050911',
  '.': '000000000c0c',
  ',': '000000000c0408',
  ':': '00040400040400',
  ';': '000c0c000c0408',
  '!': '04040404040004',
  '?': '0e110102040004',
  '¿': '0400040810110e',
  '¡': '04000404040404',
  "'": '0404080000',
  '’': '0404080000',
  '"': '0a0a0a0000',
  '-': '0000001f0000',
  '–': '0000001f0000',
  '—': '0000001f0000',
  '+': '0004041f0404',
  '=': '00001f001f00',
  '/': '01010204081010',
  '%': '18190204081303',
  '&': '0c12140815120d',
  '(': '02040808080402',
  ')': '08040202020408',
  '·': '00000004',
  '«': '000509120905',
  '»': '001209050912',
  '◀': '01070f1f0f0701',
  '▶': '10181e1f1e1810',
  '▲': '0004040e0e1f1f',
  '▼': '001f1f0e0e0404',
  '❚': '1b1b1b1b1b1b1b',
  '●': '000e1f1f1f0e00',
  '✕': '11110a040a1111',
  '○': '0e11111111110e',
  '□': '1f11111111111f',
  '△': '04040a0a11111f',
  ' ': '00',
}
// letters that look the same in both alphabets
for (const [a, b] of ['АA', 'ВB', 'ЕE', 'КK', 'МM', 'НH', 'ОO', 'РP', 'СC', 'ТT', 'ХX']) F[a] = F[b]
// what goes above or below a letter, in rows counted up from its top; the cedilla hangs under it
const MARKS = {
  '\u0300': [
    [3, '08'],
    [2, '04'],
  ],
  '\u0301': [
    [3, '02'],
    [2, '04'],
  ],
  '\u0302': [
    [3, '04'],
    [2, '0a'],
  ],
  '\u0303': [
    [3, '0d'],
    [2, '12'],
  ],
  '\u0308': [[2, '0a']],
  '\u0306': [
    [3, '0a'],
    [2, '04'],
  ],
  '\u030a': [
    [3, '04'],
    [2, '0a'],
  ],
  '\u0327': [
    [-7, '04'],
    [-8, '08'],
  ],
}
// what is on a button is set in a box: it comes between these two marks
export const BOX = ['\u0001', '\u0002'],
  plain = (s) => s.replace(/[\u0001\u0002]/g, '')
const cut = (s) => [
  ...plain(s)
    .replace(/\u00a0/g, ' ')
    .normalize('NFD'),
]
// can these letters write all of it?
export const blocky = (s) => cut(s).every((c) => F[c] || MARKS[c])

// how wide it is, in dots
export const dots = (s) => cut(s).filter((c) => !MARKS[c]).length * 6.25 - 1.25

// Writes blocky letters. x and y are the top left corner, w and h the size of one dot. Drawn twice: dark and a little fatter, then white.
export function block_letters(g, s, x0, y0, w, h, ink = '#fff', edge = 'rgba(6,6,6,0.92)') {
  const letters = cut(s)
  for (const under of [true, false]) {
    if (under && !edge) continue
    g.fillStyle = under ? edge : ink
    const row = (bits, x, r) => {
      const v = parseInt(bits, 16)
      for (let k = 0; k < 5; k++)
        if (v & (16 >> k))
          g.fillRect(x + k * w - (under ? w / 2 : 0), y0 + r * h - (under ? h / 2 : 0), w + (under ? w : 0), h + (under ? h : 0))
    }
    let x = x0 - 6.25 * w
    for (const c of letters) {
      if (MARKS[c]) {
        for (const [up, bits] of MARKS[c]) row(bits, x, -up)
        continue
      }
      x += 6.25 * w
      const b = F[c] || '00'
      for (let r = 0; r * 2 < b.length; r++) row(b.slice(r * 2, r * 2 + 2), x, r)
    }
  }
}

const SANS =
  '"Helvetica Neue", Helvetica, "Noto Sans", "Noto Sans SC", "Noto Sans Devanagari", "Noto Sans Bengali", "Noto Sans Arabic", Arial, sans-serif'

// The deck's own words. Lines in the upper left corner, big ones first. Each is { text, size, dim }: a line the blocky letters
// can't write is handed to the device's own font, all of it, so that joined letters stay joined.
export class Deck {
  constructor(canvas) {
    this.c = canvas
    this.key = ''
  }
  // safe: how much of the picture a phone's edge or notch covers; free: how much of its width is there to write on
  draw(lines, { lang = 'en', dir = 'ltr', safe = [0, 0, 0, 0], free = 1 } = {}) {
    const { width: W, height: H } = this.c,
      key = JSON.stringify([lines, lang, dir, safe, free, W, H])
    if (key === this.key) return false
    this.key = key
    const g = this.c.getContext('2d')
    g.clearRect(0, 0, W, H)
    const u = Math.min(H / 480, W / 520), // one line of the picture
      edge = 30 * u,
      ends = [edge + safe[3] * W, W - edge - safe[1] * W],
      left = free < 1 && dir === 'rtl' ? W * (1 - free) + edge * 0.4 : ends[0],
      right = free < 1 && dir !== 'rtl' ? W * free - edge * 0.4 : ends[1]
    let y = 34 * u + safe[0] * H
    for (const { text, size = 1, dim } of lines) {
      if (!text) {
        y += 10 * u
        continue
      }
      const up = text.toLocaleUpperCase(lang)
      if (blocky(up)) {
        // whole words on each row, and whole dots, or there would be seams between them
        const w = Math.max(1, Math.round(2.9 * u * size))
        const room = (right - left) / w
        const rows = ['']
        for (const word of up.split(' ')) {
          const next = rows.at(-1) ? rows.at(-1) + ' ' + word : word
          if (dots(next) > room && rows.at(-1)) rows.push(word)
          else rows[rows.length - 1] = next
        }
        const h = Math.max(1, Math.round(3.1 * u * size)),
          ink = dim ? 'rgba(255,255,255,0.72)' : '#fff'
        for (const r of rows) {
          const parts = r.split(/(\u0001[^\u0002]*\u0002)/).filter(Boolean),
            wide = parts.reduce((n, p) => n + dots(p) * w + (p[0] === BOX[0] ? 4.25 : 1.25) * w, -1.25 * w)
          let x = Math.round(dir === 'rtl' ? right - wide : left)
          y = Math.round(y)
          for (const part of parts) {
            const long = dots(part) * w
            if (part[0] === BOX[0]) {
              // black on white, like the menus of the time
              g.fillStyle = 'rgba(6,6,6,0.92)'
              g.fillRect(x - w * 0.5, y - h * 2.5, long + w * 4, h * 12)
              g.fillStyle = ink
              g.fillRect(x, y - h * 2, long + w * 3, h * 11)
              block_letters(g, part, x + Math.round(w * 1.5), y, w, h, '#0a0a0a', null)
              x += long + w * 4.25
            } else {
              block_letters(g, part, x, y, w, h, ink)
              x += long + w * 1.25
            }
          }
          y += 31 * u * size
        }
      } else {
        const px = 25 * u * size,
          [, key, rest, tail] = text.match(/^(?:\u0001([^\u0002]*)\u0002\s*)?(.*?)(?:\s*\u0001([^\u0002]*)\u0002)?$/s) || [],
          words = plain(rest ?? text),
          rtl = dir === 'rtl',
          font = `700 ${px}px ${SANS}`,
          w = Math.max(1, Math.round(2.9 * u * size)),
          h = Math.max(1, Math.round(3.1 * u * size)),
          wide = (label) => (blocky(label) ? dots(label) * w : g.measureText(label).width) + w * 3,
          // a button in its box, the way it stands before or after the words
          cap = (label, x, y) => {
            const long = wide(label)
            g.fillStyle = 'rgba(6,6,6,0.92)'
            g.fillRect(x - w * 0.5, y - h * 2.5, long + w, h * 12)
            g.fillStyle = '#fff'
            g.fillRect(x, y - h * 2, long, h * 11)
            if (blocky(label)) return block_letters(g, label, x + Math.round(w * 1.5), Math.round(y), w, h, '#0a0a0a', null)
            g.fillStyle = '#0a0a0a'
            g.fillText(label, rtl ? x + long - w * 1.5 : x + w * 1.5, y + px * 0.88)
          }
        g.font = font
        g.textBaseline = 'alphabetic'
        g.direction = dir
        g.textAlign = rtl ? 'right' : 'left'
        g.lineJoin = 'round'
        // the button the line begins with, in its box; the words go on after it, on whichever side that is
        const first = key?.toLocaleUpperCase(lang),
          last = tail?.toLocaleUpperCase(lang),
          start = first ? wide(first) + px * 0.4 : 0
        if (first) cap(first, Math.round(rtl ? right - wide(first) : left), y)
        const seg =
          typeof Intl.Segmenter === 'function'
            ? [...new Intl.Segmenter(lang, { granularity: 'word' }).segment(words)].map((s) => s.segment)
            : words.split(/(?<= )/)
        const rows = ['']
        for (const s of seg) {
          if (
            g.measureText(rows.at(-1) + s).width > right - left - (rows.length > 1 ? 0 : start) &&
            rows.at(-1).trim() &&
            /[\p{L}\p{N}]/u.test(s)
          )
            rows.push('')
          rows[rows.length - 1] += s
        }
        for (const [i, r] of rows.entries()) {
          const x = dir === 'rtl' ? right - (i ? 0 : start) : left + (i ? 0 : start)
          g.strokeStyle = 'rgba(6,6,6,0.92)'
          g.lineWidth = 5 * u * size
          g.strokeText(r.trim(), x, y + px * 0.92)
          g.fillStyle = dim ? 'rgba(255,255,255,0.78)' : '#fff'
          g.fillText(r.trim(), x, y + px * 0.92)
          if (last && i === rows.length - 1) {
            const on = g.measureText(r.trim()).width + px * 0.4
            cap(last, Math.round(rtl ? x - on - wide(last) : x + on), y)
          }
          y += px * 1.42
        }
      }
      y += 5 * u
    }
    return true
  }
}
