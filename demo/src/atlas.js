import * as THREE from 'three/webgpu'
import jp from './jp.woff2'

// Every sign, plate, neon and gauge face, drawn once into one picture of 2048 by 2816. Rects are in its pixels, y down.
const WIDE = 2048,
  HIGH = 2816
export const R = {
  signA: [0, 0, 512, 256],
  signB: [512, 0, 512, 256],
  exit: [0, 256, 256, 256],
  led: [256, 256, 256, 128],
  led2: [256, 384, 256, 128],
  plateA: [512, 256, 256, 128],
  plateB: [768, 256, 256, 128],
  load: [512, 384, 256, 128],
  firm: [768, 384, 256, 64],
  door: [768, 448, 256, 64],
  // small plates, in two rows of three: white ones for private cars, green ones for taxis and trucks
  p0: [512, 896, 128, 64],
  p3: [512, 960, 128, 64],
  taxi: [896, 896, 104, 52],
  team: [896, 948, 104, 52],
  n60: [512, 512, 128, 256],
  v0: [640, 512, 64, 256],
  v1: [704, 512, 64, 256],
  v2: [768, 512, 64, 256],
  v3: [832, 512, 64, 256],
  v4: [896, 512, 64, 256],
  v5: [960, 512, 64, 256],
  h0: [0, 512, 256, 64],
  h1: [0, 576, 256, 64],
  h2: [0, 640, 256, 64],
  h3: [0, 704, 256, 64],
  h4: [256, 512, 256, 128],
  h5: [256, 640, 256, 128],
  speed: [0, 768, 256, 256],
  tacho: [256, 768, 256, 256],
  g2: [512, 768, 128, 128],
  g3: [640, 768, 128, 128],
  g4: [768, 768, 128, 128],
  radio: [896, 768, 128, 64],
  white: [1000, 1000, 16, 16],
  // the right half: which way to go where the road splits, and the signs of the tall part of town
  toBay: [1024, 0, 512, 256],
  toCity: [1536, 0, 512, 256],
  toTowers: [1024, 256, 512, 256],
  merge: [1536, 256, 256, 256],
  narrow: [1792, 256, 256, 256],
  v6: [1024, 512, 64, 256],
  v7: [1088, 512, 64, 256],
  v8: [1152, 512, 64, 256],
  v9: [1216, 512, 64, 256],
  v10: [1280, 512, 64, 256],
  v11: [1344, 512, 64, 256],
  r0: [1408, 512, 256, 128],
  r1: [1664, 512, 256, 128],
  r2: [1408, 640, 256, 128],
  r3: [1664, 640, 256, 128],
  m800: [1920, 512, 128, 32],
  m400: [1920, 544, 128, 32],
  r4: [1024, 768, 256, 128],
  r5: [1280, 768, 256, 128],
  wind: [1536, 768, 256, 128],
  // the garage
  wayOut: [1024, 896, 256, 50],
  height: [1024, 948, 512, 32],
  run: [1920, 576, 128, 64],
  b11: [1920, 640, 64, 64],
  b12: [1984, 640, 64, 64],
  b13: [1920, 704, 64, 64],
  coffee: [1792, 768, 128, 240],
  // the parking area
  toPark: [0, 1024, 512, 256],
  onBay: [512, 1024, 512, 256],
  cola: [1024, 1024, 128, 240],
  tea: [1152, 1024, 128, 240],
  black: [1280, 1024, 128, 240],
  smokes: [1408, 1024, 128, 240],
  soup: [1536, 1024, 128, 240],
  toilets: [1664, 1024, 128, 128],
  phone: [1792, 1024, 128, 64],
  bins: [1792, 1088, 128, 64],
  name: [1664, 1152, 384, 112],
  noodles: [1920, 1024, 128, 128],
  inside: [0, 1280, 1024, 160],
  plan: [1024, 1280, 256, 160],
  curtain: [1280, 1280, 384, 80],
  shop: [1280, 1360, 256, 80],
  menu: [1536, 1360, 128, 80],
  moon: [1664, 1280, 384, 96],
  police: [1664, 1376, 256, 48],
  crew: [1920, 1376, 128, 64],
  stay: [0, 1440, 1024, 72],
  bay1: [1024, 1440, 256, 72],
  // the circuit
  ring: [0, 1536, 1024, 96],
  shiho: [1024, 1536, 1024, 128],
  boxA: [0, 1632, 320, 160],
  boxB: [320, 1632, 320, 160],
  kaze: [640, 1632, 256, 128],
  d0: [896, 1664, 64, 64],
  d1: [960, 1664, 64, 64],
  d2: [1024, 1664, 64, 64],
  d3: [1088, 1664, 64, 64],
  ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['no' + i, [1152 + i * 48, 1664, 48, 40]])),
  oil: [1536, 1664, 256, 128],
  pit: [1792, 1664, 256, 128],
  // out of town
  toHakone: [0, 1792, 512, 256],
  toShibuya: [512, 1792, 512, 256],
  west: [1024, 1792, 344, 256],
  east: [1368, 1792, 344, 256],
  coast: [1712, 1792, 256, 128],
  cape: [1712, 1920, 256, 128],
  pass: [0, 2048, 256, 128],
  toll: [256, 2048, 512, 52],
  hairR: [768, 2048, 128, 128],
  hairL: [896, 2048, 128, 128],
  chevR: [1024, 2048, 96, 96],
  chevL: [1120, 2048, 96, 96],
  // in town: the names of five places that do something for a car, and of what stands round the crossing
  at_gas: [0, 2176, 512, 56],
  at_tyres: [512, 2176, 512, 56],
  at_tune: [1024, 2176, 512, 56],
  at_body: [1536, 2176, 512, 56],
  at_store: [0, 2232, 512, 56],
  station: [512, 2232, 512, 133],
  height2: [1024, 2232, 512, 74],
  pole_gas: [0, 2368, 256, 256],
  pole_tyres: [256, 2368, 256, 256],
  pole_tune: [512, 2368, 256, 256],
  pole_body: [768, 2368, 256, 256],
  pole_store: [1024, 2368, 256, 256],
  ten: [1280, 2368, 64, 256],
  flag: [1344, 2368, 96, 256],
  pump: [1440, 2368, 128, 128],
  // what is written on others
  works: [1568, 2368, 256, 64],
  wine: [1568, 2432, 256, 64],
  route: [1824, 2368, 224, 64],
  resort: [1824, 2432, 224, 64],
}
export const uvOf = (n, pad = 1.5) => {
  const [x, y, w, h] = R[n]
  return [(x + pad) / WIDE, (y + pad) / HIGH, (x + w - pad) / WIDE, (y + h - pad) / HIGH]
}

export async function makeAtlas() {
  const J = 'JPSigns, "Hiragino Sans", "Noto Sans CJK JP", "Noto Sans JP", "Yu Gothic", sans-serif',
    E = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif'
  try {
    const f = new FontFace('JPSigns', `url(${jp})`, { weight: '700' })
    await f.load()
    document.fonts.add(f)
  } catch {
    /* the system's own font will do */
  }
  const c = document.createElement('canvas')
  c.width = WIDE
  c.height = HIGH
  const g = c.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, WIDE, HIGH)
  const at = (n, f) => {
    const [x, y, w, h] = R[n]
    g.save()
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
    g.translate(x, y)
    f(w, h)
    g.restore()
  }
  const txt = (s, x, y, px, col, font = J, al = 'center', sx = 1) => {
    g.save()
    g.translate(x, y)
    g.scale(sx, 1)
    g.fillStyle = col
    g.font = `700 ${px}px ${font}`
    g.textAlign = al
    g.textBaseline = 'middle'
    g.fillText(s, 0, 0)
    g.restore()
  }
  const board = (w, h, bg = '#0b5a37') => {
    g.fillStyle = '#e9efe8'
    g.fillRect(0, 0, w, h)
    g.fillStyle = bg
    g.beginPath()
    g.roundRect(6, 6, w - 12, h - 12, 18)
    g.fill()
  }
  const arrow = (x, y, s, rot) => {
    g.save()
    g.translate(x, y)
    g.rotate(rot)
    g.fillStyle = '#f4f7f2'
    g.beginPath()
    g.moveTo(0, -s)
    g.lineTo(s * 0.62, -s * 0.2)
    g.lineTo(s * 0.22, -s * 0.2)
    g.lineTo(s * 0.22, s)
    g.lineTo(-s * 0.22, s)
    g.lineTo(-s * 0.22, -s * 0.2)
    g.lineTo(-s * 0.62, -s * 0.2)
    g.fill()
    g.restore()
  }
  at('signA', (w, h) => {
    board(w, h)
    txt('銀座', 190, 92, 112, '#f4f7f2')
    txt('Ginza', 190, 190, 54, '#f4f7f2', E)
    arrow(420, 130, 78, 0)
  })
  at('signB', (w, h) => {
    board(w, h)
    txt('湾岸線', 210, 86, 104, '#f4f7f2')
    txt('羽田 Haneda', 206, 188, 50, '#f4f7f2')
    arrow(434, 128, 74, 0.7)
  })
  at('exit', (w, h) => {
    board(w, h)
    txt('出口', w / 2, 82, 100, '#f4f7f2')
    txt('芝公園', w / 2, 176, 56, '#f4f7f2')
  })
  const goes = (n, name, latin, px, left) =>
    at(n, (w, h) => {
      board(w, h)
      const x = left ? 302 : 212
      txt(name, x, 92, px, '#f4f7f2')
      txt(latin, x, 188, 50, '#f4f7f2', E)
      if (left) arrow(82, 126, 74, -0.72)
      else arrow(452, 130, 78, 0)
    })
  goes('toBay', '湾岸線', 'Bayshore', 112, true)
  goes('toTowers', '新宿', 'Shinjuku', 118, true)
  goes('toCity', '都心環状', 'Inner Loop', 92, false)
  for (const [n, s] of [
    ['m800', '800 m'],
    ['m400', '400 m'],
  ])
    at(n, (w, h) => {
      g.fillStyle = '#e9efe8'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#0b5a37'
      g.fillRect(2, 2, w - 4, h - 4)
      txt(s, w / 2, h / 2 + 1, 23, '#f4f7f2', E)
    })
  // the yellow diamonds: a road that comes in from the left, and a left lane that stops
  const warn = (n, f) =>
    at(n, (w, h) => {
      for (const [r, col] of [
        [126, '#14110a'],
        [119, '#e8b21c'],
        [112, '#14110a'],
        [106, '#e8b21c'],
      ]) {
        g.fillStyle = col
        g.beginPath()
        g.moveTo(w / 2, h / 2 - r)
        g.lineTo(w / 2 + r, h / 2)
        g.lineTo(w / 2, h / 2 + r)
        g.lineTo(w / 2 - r, h / 2)
        g.fill()
      }
      g.strokeStyle = g.fillStyle = '#14110a'
      g.lineWidth = 17
      f()
    })
  const line = (...p) => {
    g.beginPath()
    p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.stroke()
  }
  warn('merge', () => {
    line([142, 196], [142, 92])
    line([84, 178], [84, 158], [138, 112])
    g.beginPath()
    g.moveTo(142, 52)
    g.lineTo(168, 98)
    g.lineTo(116, 98)
    g.fill()
  })
  warn('narrow', () => {
    line([164, 196], [164, 62])
    line([92, 190], [92, 142], [122, 104], [122, 66])
    g.lineWidth = 7
    line([143, 188], [143, 166])
    line([143, 148], [143, 126])
  })
  const dots = (w, h) => {
    g.fillStyle = 'rgba(0,0,0,.72)'
    for (let i = 0; i < w; i += 4) g.fillRect(i, 0, 1.4, h)
    for (let i = 0; i < h; i += 4) g.fillRect(0, i, w, 1.4)
  }
  at('led', (w, h) => {
    txt('速度落せ', w / 2, h / 2 + 2, 60, '#ff9a2a')
    dots(w, h)
  })
  at('led2', (w, h) => {
    txt('渋滞なし', w / 2, h / 2 + 2, 60, '#ffb03a')
    dots(w, h)
  })
  at('wind', (w, h) => {
    txt('横風注意', w / 2, h / 2 + 2, 60, '#ff9a2a')
    dots(w, h)
  })
  const plate = (a, b, green) => (w, h) => {
    const k = h / 128,
      [ink, ground] = green ? ['#e7ece6', '#164a30'] : ['#164a30', '#e7ece6']
    g.fillStyle = ground
    g.fillRect(0, 0, w, h)
    g.strokeStyle = ink
    g.globalAlpha = 0.35
    g.lineWidth = 3 * k
    g.strokeRect(4 * k, 4 * k, w - 8 * k, h - 8 * k)
    g.globalAlpha = 1
    g.fillStyle = green ? '#8a9a90' : '#8b918a'
    for (const x of [0.2, 0.8]) g.fillRect(w * x - 5 * k, 12 * k, 10 * k, 10 * k)
    txt(a, w / 2, 31 * k, 34 * k, ink)
    txt(b, w / 2, 85 * k, 66 * k, ink)
  }
  at('plateA', plate('品川 33', 'さ 27-41'))
  at('plateB', plate('横浜 33', 'な 58-90'))
  ;[
    ['練馬 52', 'せ 14-07'],
    ['横浜 56', 'さ 38-62'],
    ['足立 53', 'な 90-21'],
    ['品川 55', 'え 26-83', true],
    ['足立 55', 'か 11-70', true],
    ['練馬 11', 'あ 47-05', true],
  ].forEach((p, i) => {
    const [x, y, w, h] = [R.p0[0] + (i % 3) * 128, R.p0[1] + Math.floor(i / 3) * 64, 128, 64]
    g.save()
    g.translate(x, y)
    plate(...p)(w, h)
    g.restore()
  })
  // lettering for the sides of things: only the letters are drawn, black is where there is nothing
  at('firm', (w, h) => txt('湾岸急便', w / 2, h / 2 + 2, 58, '#fff'))
  at('door', (w, h) => txt('丸青運送', w / 2, h / 2 + 2, 52, '#fff'))
  at('works', (w, h) => txt('大橋電工', w / 2, h / 2 + 2, 54, '#fff'))
  at('wine', (w, h) => txt('田中酒店', w / 2, h / 2 + 2, 54, '#fff'))
  // where a bus goes: a strip of cloth with a lamp behind it
  for (const [n, a, b, ground] of [
    ['route', '渋90', '渋谷駅', '#e9e6da'],
    ['resort', '急行', '箱根', '#dfe8ee'],
  ])
    at(n, (w, h) => {
      g.fillStyle = ground
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#1b3f8c'
      g.fillRect(0, 0, 74, h)
      txt(a, 37, h / 2 + 2, 30, '#fff')
      txt(b, 74 + (w - 74) / 2, h / 2 + 2, 42, '#14161c')
    })
  at('taxi', (w, h) => txt('個人', w / 2, h / 2 + 2, 42, '#fff'))
  at('team', (w, h) => txt('東京湾岸', w / 2, h / 2 + 1, 25, '#fff'))
  at('load', (w, h) => {
    g.fillStyle = '#8a8d88'
    g.fillRect(0, 0, w, h)
    txt('最大積載量', w / 2, 40, 40, '#1c2a5a')
    txt('2,000 kg', w / 2, 92, 46, '#1c2a5a', E)
  })
  at('n60', (w, h) => {
    txt('6', w * 0.29, h / 2, 96, '#fff', E, 'center', 1)
    txt('0', w * 0.74, h / 2, 96, '#fff', E, 'center', 1)
    const im = g.getImageData(R.n60[0], R.n60[1] + 64, w, 128)
    const t = document.createElement('canvas')
    t.width = w
    t.height = 128
    t.getContext('2d').putImageData(im, 0, 0)
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    g.drawImage(t, 0, 18, w, 92, 0, 4, w, h - 8)
  })
  const V = [
    ['カラオケ', '#ff5aa0'],
    ['ホテル', '#ff4038'],
    ['サウナ', '#ffb23c'],
    ['ビデオ', '#58c8ff'],
    ['ボウリング', '#7dff9a'],
    ['喫茶', '#fff0c8'],
    ['居酒屋', '#ff5030'],
    ['パチンコ', '#ff4fd0'],
    ['ラーメン', '#ffd24a'],
    ['ビリヤード', '#52ffb4'],
    ['スナック', '#b48cff'],
    ['ディスコ', '#4fb4ff'],
  ]
  V.forEach(([s, col], i) =>
    at('v' + i, (w, h) => {
      g.strokeStyle = col
      g.lineWidth = 3
      g.strokeRect(4, 4, w - 8, h - 8)
      const n = s.length,
        px = Math.min(46, (h - 24) / n)
      ;[...s].forEach((ch, k) => {
        if (ch === 'ー') {
          g.save()
          g.translate(w / 2, 14 + px * (k + 0.5))
          g.rotate(Math.PI / 2)
          txt(ch, 0, 0, px, col)
          g.restore()
        } else txt(ch, w / 2, 14 + px * (k + 0.5), px, col)
      })
    }),
  )
  const H = [
    ['酒', '#ffd070'],
    ['薬', '#8affa8'],
    ['麻雀', '#ff6a50'],
    ['焼肉', '#ff8040'],
  ]
  H.forEach(([s, col], i) =>
    at('h' + i, (w, h) => {
      g.fillStyle = col
      g.globalAlpha = 0.16
      g.fillRect(0, 0, w, h)
      g.globalAlpha = 1
      txt([...s].join('  '), w / 2, h / 2 + 2, 52, col)
    }),
  )
  at('h4', (w, h) => {
    g.fillStyle = '#d8e4ff'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#c3202a'
    g.beginPath()
    g.arc(64, 64, 44, 0, 7)
    g.fill()
    txt('寿司', 176, 66, 64, '#1a2250')
  })
  at('h5', (w, h) => {
    g.fillStyle = '#fbe9b0'
    g.fillRect(0, 0, w, h)
    txt('東京', w / 2, 44, 58, '#7a1420')
    g.fillStyle = '#7a1420'
    g.fillRect(20, 84, w - 40, 6)
    txt('BOWL & SAUNA', w / 2, 108, 24, '#7a1420', E)
  })
  // the big ones up on the roofs: who had money in 1993
  ;[
    ['ビール', '#ffffff', '#c8161d', 78],
    ['カメラ', '#ffe23a', '#0c3fb0', 74],
    ['電器', '#ffffff', '#0a7a3c', 88],
    ['銀行', '#d6ecff', '#0a2a66', 88],
    ['証券', '#ffd9a0', '#5a0f14', 88],
    ['時計', '#ff5a3a', '#0a0a0c', 88],
  ].forEach(([s, ink, ground, px], i) =>
    at('r' + i, (w, h) => {
      g.fillStyle = ground
      g.fillRect(0, 0, w, h)
      g.strokeStyle = ink
      g.lineWidth = 4
      g.strokeRect(7, 7, w - 14, h - 14)
      txt(s, w / 2, h / 2 + 3, px, ink)
    }),
  )
  // the garage: the way out, how high you may be, the way out when it burns, whose bay is whose, and the machine in the corner
  at('wayOut', (w, h) => {
    g.fillStyle = '#0b6a3c'
    g.fillRect(0, 0, w, h)
    txt('出口', 92, h / 2 + 1, 38, '#f4f7f2')
    arrow(196, h / 2, 19, 0)
  })
  at('height', (w, h) => {
    g.fillStyle = '#e8b21c'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#14110a'
    for (const a of [-16, 372])
      for (let i = 0; i < 5; i++) {
        g.beginPath()
        g.moveTo(a + i * 34, h)
        g.lineTo(a + i * 34 + 17, h)
        g.lineTo(a + i * 34 + 33, 0)
        g.lineTo(a + i * 34 + 16, 0)
        g.fill()
      }
    g.fillStyle = '#e8b21c'
    g.fillRect(140, 0, 232, h)
    txt('高さ制限 2.1 m', w / 2, h / 2 + 2, 27, '#14110a')
  })
  at('run', (w, h) => {
    g.fillStyle = '#0a9a52'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#e9fff0'
    g.fillRect(72, 8, 40, 48)
    g.strokeStyle = '#0a9a52'
    g.lineCap = g.lineJoin = 'round'
    g.lineWidth = 7
    line([84, 24], [74, 40], [84, 46], [80, 57])
    line([74, 40], [62, 47], [52, 44])
    g.lineWidth = 5
    line([82, 25], [70, 23], [62, 31])
    line([84, 26], [92, 34], [101, 30])
    g.fillStyle = '#0a9a52'
    g.beginPath()
    g.arc(89, 16, 6, 0, 7)
    g.fill()
    txt('◀', 28, h / 2, 34, '#e9fff0', E)
  })
  for (const n of [11, 12, 13])
    at('b' + n, (w, h) => {
      g.fillStyle = '#dfe3dc'
      g.fillRect(0, 0, w, h)
      txt(String(n), w / 2, h / 2 + 2, 42, '#1c2a5a', E)
    })
  at('coffee', (w, h) => {
    g.fillStyle = '#0e2a78'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#dff0ff'
    g.fillRect(7, 26, w - 14, 122)
    const cans = ['#8a1c14', '#c89a34', '#2c1a10', '#1d6b3c', '#d8d8d8', '#1c3f9a', '#b8501c']
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 8; i++) {
        const x = 12 + i * 13.4,
          y = 34 + r * 39
        g.fillStyle = cans[(i * 3 + r * 5) % 7]
        g.beginPath()
        g.roundRect(x, y, 9.5, 23, 2.5)
        g.fill()
        g.fillStyle = 'rgba(255,255,255,.55)'
        g.fillRect(x + 1.5, y + 5, 2, 14)
        g.fillStyle = (i + r) % 5 ? '#d02a1a' : '#2a62d0'
        g.fillRect(x, y + 27, 9.5, 4)
      }
    txt('つめたい', 40, 13, 17, '#ffffff')
    g.fillStyle = '#9fb4d8'
    g.fillRect(92, 158, 26, 40)
    g.fillStyle = '#ff5a2a'
    g.fillRect(97, 163, 16, 6)
    g.fillStyle = '#071233'
    g.fillRect(12, 200, 66, 26)
    txt('珈琲', 44, 174, 30, '#ffd9a0')
  })
  const face = (n, lab, steps, major, sub, red, tint) =>
    at(n, (w) => {
      const q = w / 2
      g.translate(q, q)
      const a = (t) => -2.36 + 4.72 * t
      for (let i = 0; i <= steps * sub; i++) {
        const t = i / (steps * sub),
          A = a(t),
          big = i % sub === 0,
          r0 = q * (big ? 0.8 : 0.87),
          r1 = q * 0.95
        g.strokeStyle = red !== null && t >= red ? '#ff3a20' : tint
        g.lineWidth = big ? w * 0.016 : w * 0.007
        g.beginPath()
        g.moveTo(Math.sin(A) * r0, -Math.cos(A) * r0)
        g.lineTo(Math.sin(A) * r1, -Math.cos(A) * r1)
        g.stroke()
        if (big && w > 200)
          txt(
            String((i / sub) * major),
            Math.sin(A) * q * 0.64,
            -Math.cos(A) * q * 0.64,
            w * 0.088,
            red !== null && t >= red ? '#ff5a3a' : tint,
            E,
          )
      }
      txt(lab, 0, q * 0.48, w * (w > 200 ? 0.07 : 0.15), tint, E)
    })
  face('speed', 'km/h', 8, 40, 4, null, '#ffd9a0')
  face('tacho', 'x1000 r/min', 10, 1, 5, 0.8, '#ffd9a0')
  face('g2', 'BOOST', 6, 1, 2, 0.84, '#ffc070')
  face('g3', 'OIL', 6, 1, 2, null, '#ffc070')
  face('g4', 'WATER', 6, 1, 2, 0.84, '#ffc070')
  at('radio', (w, h) => {
    g.fillStyle = '#04100c'
    g.fillRect(0, 0, w, h)
    txt('FM 80.2', w / 2, h / 2, 28, '#7dffd0', E)
  })
  at('white', (w, h) => {
    g.fillStyle = '#fff'
    g.fillRect(0, 0, w, h)
  })
  // ---------------------------------------------------------------- the parking area
  at('toPark', (w, h) => {
    board(w, h)
    g.fillStyle = '#1c4fb0'
    g.beginPath()
    g.roundRect(150, 40, 104, 104, 14)
    g.fill()
    txt('P', 202, 95, 96, '#f4f7f2', E)
    txt('大黒', 372, 92, 104, '#f4f7f2')
    txt('Daikoku', 312, 196, 50, '#f4f7f2', E)
    arrow(76, 126, 70, -0.72)
  })
  goes('onBay', '湾岸線', 'Bayshore', 112, false)
  // ---------------------------------------------------------------- out of town: green signs on the expressway, blue ones on the road
  goes('toHakone', '箱根', 'Hakone  Shonan', 118, true)
  goes('toShibuya', '渋谷', 'Shibuya', 118, true)
  const blue = (n, rows, way) =>
    at(n, (w, h) => {
      board(w, h, '#1c4fb0')
      const x = way === undefined ? w / 2 : w * 0.6
      rows.forEach(([jp, latin], i) => {
        const y = (h * (i + 0.5)) / rows.length,
          k = h / rows.length / 128
        // (a long name has to fit as well)
        const long = (s, px, wide) => Math.min(px, wide / s.length)
        txt(jp, x, y - 15 * k, long(jp, 60 * k, w * 0.86), '#f4f7f2')
        txt(latin, x, y + 34 * k, long(latin, 27 * k, w * 1.62), '#f4f7f2', E)
      })
      if (way !== undefined) arrow(w * 0.17, h / 2, h * 0.3, way)
    })
  blue(
    'west',
    [
      ['箱根峠', 'Hakone Pass'],
      ['湘南', 'Shonan'],
    ],
    0,
  )
  blue(
    'east',
    [
      ['東京', 'Tokyo'],
      ['湾岸線', 'Bayshore'],
    ],
    0,
  )
  blue('coast', [['湘南海岸', 'Shonan Coast']])
  blue('cape', [['岬トンネル', 'Cape Tunnel  430 m']])
  at('pass', (w, h) => {
    // cut into a plank, and painted white
    g.fillStyle = '#4a2f1c'
    g.fillRect(0, 0, w, h)
    g.fillStyle = 'rgba(20,10,4,.35)'
    for (let y = 6; y < h; y += 11) g.fillRect(0, y, w, 2)
    txt('箱根峠', w / 2, 44, 58, '#efe9da')
    txt('標高 290 m', w / 2, 98, 30, '#efe9da')
  })
  at('toll', (w, h) => {
    g.fillStyle = '#0b5a37'
    g.fillRect(0, 0, w, h)
    txt('料 金 所', w / 2 - 84, h / 2 + 2, 40, '#f4f7f2')
    txt('TOLL GATE', w / 2 + 104, h / 2 + 2, 28, '#f4f7f2', E)
  })
  // ---------------------------------------------------------------- in town
  const NAME = {
    gas: ['黄金石油', 'OGON OIL', '#f08a10', '#fff', '#d8480c'],
    tyres: ['足元タイヤ', 'ASHIMOTO', '#c3201a', '#fff', '#ffd23a'],
    tune: ['深夜工房', 'MIDNIGHT WORKS', '#1b1746', '#f4f0ff', '#8a7bff'],
    body: ['色彩ボディ', 'SHIKISAI BODY', '#0a5560', '#fff', '#5fe0d0'],
    store: ['月マート', 'TSUKI MART  24H', '#0d3a86', '#fff', '#ffd84a'],
  }
  for (const [k, [jp, latin, ground, ink, more]] of Object.entries(NAME)) {
    at('at_' + k, (w, h) => {
      g.fillStyle = ground
      g.fillRect(0, 0, w, h)
      g.fillStyle = more
      g.fillRect(0, h - 7, w, 7)
      txt(jp, w * 0.29, h / 2 - 1, 42, ink)
      txt(latin, w * 0.73, h / 2 - 1, 29, ink, E, 'center', 0.95)
    })
    at('pole_' + k, (w, h) => {
      g.fillStyle = ground
      g.fillRect(0, 0, w, h)
      g.strokeStyle = more
      g.lineWidth = 9
      g.strokeRect(9, 9, w - 18, h - 18)
      const n = [...jp].length
      txt(jp, w / 2, 84, Math.min(66, 224 / n), ink)
      txt(latin.split('  ')[0], w / 2, 140, Math.min(34, 340 / latin.split('  ')[0].length), more, E)
      g.save()
      g.translate(w / 2, 200)
      g.strokeStyle = g.fillStyle = ink
      g.lineWidth = 8
      g.lineCap = g.lineJoin = 'round'
      ;({
        gas: () => {
          g.beginPath()
          g.moveTo(0, -30)
          g.quadraticCurveTo(30, 6, 0, 28)
          g.quadraticCurveTo(-30, 6, 0, -30)
          g.fill()
        },
        tyres: () => {
          for (const q of [28, 13]) {
            g.beginPath()
            g.arc(0, 0, q, 0, 7)
            g.stroke()
          }
        },
        tune: () => {
          g.beginPath()
          g.arc(0, 6, 30, Math.PI * 0.9, Math.PI * 2.1)
          g.moveTo(0, 6)
          g.lineTo(18, -14)
          g.stroke()
        },
        body: () => {
          g.fillRect(-26, -26, 38, 22)
          g.beginPath()
          g.moveTo(14, -15)
          g.lineTo(28, -15)
          g.lineTo(28, 4)
          g.lineTo(-6, 4)
          g.lineTo(-6, 28)
          g.stroke()
        },
        store: () => {
          g.beginPath()
          g.arc(0, 0, 28, -1.05, 1.05, true)
          g.quadraticCurveTo(-8, 0, 14, -24)
          g.fill()
        },
      })[k]()
      g.restore()
    })
  }
  at('station', (w, h) => {
    g.fillStyle = '#f4f6f2'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#0a7a3a'
    g.fillRect(0, h - 24, w, 24)
    txt('渋谷駅', w * 0.32, 52, 82, '#1a1c1e')
    txt('Shibuya Station', w * 0.74, 56, 30, '#1a1c1e', E)
  })
  at('height2', (w, h) => {
    g.fillStyle = '#e8b21c'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#14110a'
    for (let x = -h; x < w; x += 44) {
      g.beginPath()
      g.moveTo(x, h)
      g.lineTo(x + 18, h)
      g.lineTo(x + 18 + 12, h - 14)
      g.lineTo(x + 12, h - 14)
      g.fill()
    }
    txt('高さ制限 5.5 m', w / 2, h / 2 - 6, 46, '#14110a')
  })
  at('ten', (w, h) => {
    g.fillStyle = '#c21c2a'
    g.fillRect(0, 0, w, h)
    ;['十', '丸', '九'].forEach((s, i) => txt(s, w / 2, 48 + i * 78, 56, '#fff'))
  })
  at('flag', (w, h) => {
    g.fillStyle = '#d8231a'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#ffd23a'
    g.fillRect(0, 0, w, 30)
    ;['無', '料', '点', '検'].forEach((s, i) => txt(s, w / 2, 62 + i * 52, 46, '#fff'))
  })
  at('pump', (w, h) => {
    g.fillStyle = '#eef0ea'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#0c1410'
    g.fillRect(10, 12, w - 20, 40)
    txt('32.6', w / 2, 33, 34, '#ff7a2a', E)
    for (const [i, [s, ink]] of [
      ['レギュラー', '#c3201a'],
      ['ハイオク', '#c89a10'],
      ['軽油', '#1a7a3a'],
    ].entries()) {
      g.fillStyle = ink
      g.fillRect(10, 60 + i * 21, w - 20, 18)
      txt(s, w / 2, 70 + i * 21, 15, '#fff')
    }
  })
  for (const [n, s] of [
    ['hairR', 1],
    ['hairL', -1],
  ])
    at(n, (w, h) => {
      g.scale(0.5, 0.5)
      w *= 2
      h *= 2
      for (const [r, col] of [
        [126, '#14110a'],
        [119, '#e8b21c'],
        [112, '#14110a'],
        [106, '#e8b21c'],
      ]) {
        g.fillStyle = col
        g.beginPath()
        g.moveTo(w / 2, h / 2 - r)
        g.lineTo(w / 2 + r, h / 2)
        g.lineTo(w / 2, h / 2 + r)
        g.lineTo(w / 2 - r, h / 2)
        g.fill()
      }
      g.strokeStyle = g.fillStyle = '#14110a'
      g.lineWidth = 17
      g.beginPath()
      g.moveTo(w / 2 - 30 * s, 190)
      g.lineTo(w / 2 - 30 * s, 112)
      g.arc(w / 2, 112, 30, s > 0 ? Math.PI : 0, s > 0 ? 0 : Math.PI, s < 0)
      g.lineTo(w / 2 + 30 * s, 138)
      g.stroke()
      g.beginPath()
      g.moveTo(w / 2 + 30 * s, 178)
      g.lineTo(w / 2 + 30 * s - 25, 134)
      g.lineTo(w / 2 + 30 * s + 25, 134)
      g.fill()
    })
  for (const [n, s] of [
    ['chevR', 1],
    ['chevL', -1],
  ])
    at(n, (w, h) => {
      g.fillStyle = '#f0b81e'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#14110a'
      g.beginPath()
      for (const [i, [x, y]] of [
        [-22, 10],
        [4, 10],
        [30, 48],
        [4, 86],
        [-22, 86],
        [4, 48],
      ].entries())
        g[i ? 'lineTo' : 'moveTo'](w / 2 + x * s - 4 * s, y)
      g.fill()
    })
  // machines that sell something to people who can't sleep. Two rows of cans, warm ones below since October, and what they cost
  const machine = (n, body, name, ink, cans, kind) =>
    at(n, (w, h) => {
      g.fillStyle = body
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#f2f6f4'
      g.fillRect(8, 34, w - 16, 118)
      txt(name, w / 2, 18, 22, ink, /^[A-Z]/.test(name) ? E : J)
      if (kind === 'packs')
        for (let r = 0; r < 4; r++)
          for (let k = 0; k < 7; k++) {
            g.fillStyle = cans[(r * 3 + k) % cans.length]
            g.fillRect(13 + k * 15, 40 + r * 28, 12, 19)
            g.fillStyle = '#fff'
            g.fillRect(13 + k * 15, 46 + r * 28, 12, 5)
          }
      else
        for (let r = 0; r < 3; r++) {
          for (let k = 0; k < 7; k++) {
            g.fillStyle = cans[(r * 2 + k) % cans.length]
            g.fillRect(13 + k * 15, 42 + r * 36, 11, 21)
            g.fillStyle = 'rgba(255,255,255,.55)'
            g.fillRect(15 + k * 15, 42 + r * 36, 2.5, 21)
          }
          g.fillStyle = r === 2 ? '#d8302a' : '#2a66c8'
          g.fillRect(11, 65 + r * 36, w - 22, 6)
        }
      g.fillStyle = 'rgba(0,0,0,.55)'
      g.fillRect(14, 196, 72, 26)
      g.fillStyle = '#c8ccc8'
      g.fillRect(96, 160, 20, 30)
      txt('110円', 48, 172, 20, ink)
    })
  machine('cola', '#c81a1e', 'COLA', '#fff', ['#d02024', '#f2f2f2', '#2a8a3c', '#e87a1c', '#d02024'])
  machine('tea', '#1f6a3a', 'お茶', '#f0f6d8', ['#2d7a34', '#8aa83a', '#d8c060', '#2d7a34', '#5a3a1c'])
  machine('black', '#14161c', 'COFFEE', '#e8c46a', ['#1a1a1c', '#7a3a18', '#c89a4a', '#24304a'])
  machine('smokes', '#e6e2d6', 'たばこ', '#1c2a5a', ['#c02028', '#1d3f77', '#e8e4d8', '#c8a040', '#2a7a4a'], 'packs')
  machine('soup', '#e0a81c', 'ラーメン', '#7a1420', ['#d8302a', '#f2e8d0', '#e87a1c', '#f2e8d0'])
  at('toilets', (w, h) => {
    g.fillStyle = '#eef2ee'
    g.fillRect(0, 0, w, h)
    const one = (x, col, skirt) => {
      g.fillStyle = col
      g.beginPath()
      g.arc(x, 30, 10, 0, 7)
      g.fill()
      g.beginPath()
      if (skirt) {
        g.moveTo(x - 8, 44)
        g.lineTo(x + 8, 44)
        g.lineTo(x + 19, 80)
        g.lineTo(x - 19, 80)
      } else {
        g.moveTo(x - 17, 44)
        g.lineTo(x + 17, 44)
        g.lineTo(x + 8, 80)
        g.lineTo(x - 8, 80)
      }
      g.fill()
      g.fillRect(x - 7, 78, 5, 22)
      g.fillRect(x + 2, 78, 5, 22)
    }
    one(36, '#1d4f9a', false)
    one(92, '#c4242c', true)
    txt('お手洗', w / 2, 114, 17, '#20242a')
  })
  at('phone', (w, h) => {
    g.fillStyle = '#e9f2ea'
    g.fillRect(0, 0, w, h)
    txt('電話', 78, h / 2 + 2, 36, '#1f7a48')
    g.fillStyle = '#1f7a48'
    g.fillRect(12, 18, 26, 9)
    g.fillRect(16, 28, 18, 20)
  })
  at('bins', (w, h) => {
    g.fillStyle = '#7c8480'
    g.fillRect(0, 0, w, h)
    for (const [x, s, col] of [
      [4, 'かん', '#2a66c8'],
      [46, 'びん', '#1f7a48'],
      [88, 'ごみ', '#8a5a20'],
    ]) {
      g.fillStyle = col
      g.fillRect(x, 4, 36, h - 8)
      g.fillStyle = '#060708'
      g.beginPath()
      g.arc(x + 18, 20, 9, 0, 7)
      g.fill()
      txt(s, x + 18, 46, 15, '#fff')
    }
  })
  at('name', (w, h) => {
    g.fillStyle = '#0a1420'
    g.fillRect(0, 0, w, h)
    txt('大黒', 100, 58, 84, '#f6fbff')
    txt('PARKING', 282, 38, 38, '#f6fbff', E)
    txt('AREA', 238, 80, 38, '#f6fbff', E)
  })
  at('noodles', (w, h) => {
    g.fillStyle = '#c8261c'
    g.fillRect(0, 0, w, h)
    txt('うどん', w / 2, 40, 38, '#fff6dc')
    txt('そば', w / 2, 90, 44, '#fff6dc')
  })
  // what one sees through the windows of the rest house: a shop, tables, and light that does nobody any good
  at('inside', (w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h)
    s.addColorStop(0, '#dfe9dc')
    s.addColorStop(0.62, '#b9c6b6')
    s.addColorStop(1, '#6f7a70')
    g.fillStyle = s
    g.fillRect(0, 0, w, h)
    for (let x = 20; x < w; x += 128) {
      g.fillStyle = '#ffffff'
      g.fillRect(x, 6, 84, 5)
    }
    let k = 5
    const r = () => (k = (k * 16807) % 2147483647) / 2147483647
    for (let x = 14; x < 470; x += 76)
      for (let y = 46; y < 128; y += 22) {
        g.fillStyle = '#8c958c'
        g.fillRect(x, y + 16, 66, 3)
        for (let i = 0; i < 9; i++) {
          g.fillStyle = `hsl(${Math.floor(r() * 360)} ${30 + 40 * r()}% ${28 + 34 * r()}%)`
          g.fillRect(x + 2 + i * 7.2, y + 16 - 8 - 7 * r(), 5.6, 15)
        }
      }
    // the till, a clock, posters
    g.fillStyle = '#5a4a38'
    g.fillRect(486, 92, 128, 54)
    g.fillStyle = '#20262c'
    g.fillRect(520, 74, 30, 20)
    g.fillStyle = '#f8faf4'
    g.beginPath()
    g.arc(560, 40, 15, 0, 7)
    g.fill()
    g.strokeStyle = '#20242a'
    g.lineWidth = 2
    line([560, 40], [567, 36])
    line([560, 40], [556, 29])
    for (const [x, c1] of [
      [650, '#3a6ab0'],
      [702, '#c86a3a'],
      [930, '#4a8a5a'],
    ]) {
      g.fillStyle = c1
      g.fillRect(x, 36, 40, 52)
      g.fillStyle = 'rgba(255,255,255,.6)'
      g.fillRect(x + 5, 66, 30, 4)
      g.fillRect(x + 5, 74, 22, 4)
    }
    // tables with nobody at them
    for (const x of [640, 740, 840, 940]) {
      g.fillStyle = '#7a5a3a'
      g.fillRect(x, 112, 66, 6)
      g.fillRect(x + 30, 118, 5, 30)
      g.fillStyle = '#9a3a2c'
      g.fillRect(x - 16, 118, 14, 6)
      g.fillRect(x + 68, 118, 14, 6)
      g.fillStyle = '#d83a2a'
      g.fillRect(x + 10, 103, 5, 9)
    }
    g.fillStyle = '#39424a'
    for (let x = 0; x < w; x += 102.4) g.fillRect(x - 2, 0, 4, h)
    g.fillRect(0, 0, w, 3)
  })
  // where you are, for those who have stopped to find out
  at('plan', (w, h) => {
    g.fillStyle = '#e7eee6'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#9fc3da'
    g.fillRect(0, 26, 112, h)
    g.strokeStyle = '#1f7a48'
    g.lineWidth = 6
    g.beginPath()
    g.ellipse(180, 78, 46, 34, 0, 0, 7)
    g.stroke()
    g.strokeStyle = '#1c4fb0'
    line([142, 60], [96, 84], [70, 132], [150, 142], [210, 112])
    g.strokeStyle = '#d88a1c'
    line([222, 66], [246, 90], [214, 104])
    g.fillStyle = '#d8241c'
    g.beginPath()
    g.arc(70, 128, 7, 0, 7)
    g.fill()
    txt('案内図', 46, 13, 19, '#20242a')
    txt('現在地', 42, 108, 15, '#d8241c')
  })
  at('curtain', (w, h) => {
    g.fillStyle = '#16264e'
    g.fillRect(0, 0, w, h)
    ;[...'うどんそば'].forEach((c1, i) => txt(c1, 38 + i * 77, h / 2 + 3, 50, '#f2ecd8'))
    g.fillStyle = '#05070c'
    for (let i = 1; i < 5; i++) g.fillRect(i * 77 - 1, 14, 3, h)
  })
  at('shop', (w, h) => {
    g.fillStyle = '#e8f4ec'
    g.fillRect(0, 0, w, h)
    txt('売店', 80, h / 2 + 3, 58, '#c4242c')
    txt('24h', 198, h / 2 + 3, 44, '#1c4fb0', E)
  })
  at('menu', (w, h) => {
    g.fillStyle = '#f4ead0'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 4; i++) {
      g.fillStyle = '#7a1420'
      g.fillRect(8, 10 + i * 17, 60 + ((i * 23) % 30), 6)
      g.fillRect(100, 10 + i * 17, 20, 6)
    }
  })
  // on the forehead of a lorry whose driver loves it
  at('moon', (w, h) => {
    const s = g.createLinearGradient(0, 0, w, 0)
    s.addColorStop(0, '#5a0a50')
    s.addColorStop(0.5, '#0a1a6a')
    s.addColorStop(1, '#5a0a50')
    g.fillStyle = s
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#ffe9a0'
    g.beginPath()
    g.arc(338, 48, 30, 0, 7)
    g.fill()
    txt('湾岸の月', 150, h / 2 + 3, 66, '#fff4c8')
  })
  at('police', (w, h) => txt('神奈川県警', w / 2, h / 2 + 2, 40, '#fff'))
  at('crew', (w, h) => {
    // the back of a team's jacket
    g.fillStyle = '#fff'
    txt('湾岸', w / 2, 24, 38, '#fff')
    txt('NIGHT RUN', w / 2, 52, 17, '#fff', E)
  })
  at('stay', (w, h) => {
    g.fillStyle = '#f2e23a'
    g.fillRect(0, 0, w, h)
    txt('長時間の駐車はご遠慮ください', w / 2, h / 2 + 3, 56, '#c41c1c')
  })
  at('bay1', (w, h) => {
    // the letters for the ground in front of the lorries
    txt('大型', w / 2, h / 2 + 3, 64, '#fff')
  })
  // the circuit: its name, under the hill that gave it one
  at('shiho', (w, h) => {
    const s = g.createLinearGradient(0, 0, w, 0)
    s.addColorStop(0, '#3a1a72')
    s.addColorStop(0.55, '#2a1458')
    s.addColorStop(1, '#1a0f40')
    g.fillStyle = s
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#c9b4ff'
    g.beginPath()
    g.moveTo(26, 104)
    for (const [x, y] of [
      [74, 34],
      [90, 54],
      [108, 26],
      [166, 104],
    ])
      g.lineTo(x, y)
    g.fill()
    txt('紫峰サーキット', 418, h / 2 + 4, 70, '#ffffff')
    txt('SHIHO CIRCUIT', 844, h / 2 + 3, 40, '#d9ccff', E)
  })
  at('ring', (w, h) => {
    g.fillStyle = '#0c0c0d'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#1b1b1d'
    for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 8, 14)
    for (let i = 0; i < 3; i++) {
      txt('KAZE TYRES', 150 + i * 341, h / 2 + 6, 46, '#f4f4ee', E)
      txt('風', 312 + i * 341, h / 2 + 6, 52, '#37d07a')
    }
  })
  at('kaze', (w, h) => {
    g.fillStyle = '#f4f4ee'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#0a8a48'
    g.fillRect(0, 84, w, 44)
    txt('KAZE', 94, 44, 62, '#111', E)
    txt('風', 212, 44, 64, '#0a8a48')
    txt('タイヤ', w / 2, 107, 34, '#fff')
  })
  at('oil', (w, h) => {
    g.fillStyle = '#d8281c'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#ffd21c'
    g.fillRect(0, 98, w, 12)
    txt('オイル', w / 2, 52, 74, '#fff')
  })
  at('pit', (w, h) => {
    g.fillStyle = '#f2e23a'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#111'
    g.fillRect(6, 6, w - 12, 5)
    g.fillRect(6, h - 11, w - 12, 5)
    txt('ピット', 96, h / 2 + 3, 56, '#111')
    txt('徐行', 212, h / 2 + 3, 34, '#c41c1c')
  })
  // so many metres to the bend
  ;['200', '150', '100', '50'].forEach((s, i) =>
    at('d' + i, (w, h) => {
      g.fillStyle = '#f6f6f0'
      g.fillRect(0, 0, w, h)
      txt(s, w / 2, h / 2 + 2, s.length > 2 ? 34 : 44, '#0c0c0e', E)
    }),
  )
  for (let i = 0; i < 8; i++)
    at('no' + i, (w, h) => {
      g.fillStyle = '#f0f2ee'
      g.fillRect(0, 0, w, h)
      txt(String(i * 2 + 1), w / 2, h / 2 + 2, 30, '#23307a', E)
    })
  // the back of two of the boxes: tyres on a rack, a bench with things on it, tools on the wall
  for (const [name, seed] of [
    ['boxA', 7],
    ['boxB', 23],
  ])
    at(name, (w, h) => {
      const s = g.createLinearGradient(0, 0, 0, h)
      s.addColorStop(0, '#e8efe6')
      s.addColorStop(0.7, '#aab4a8')
      s.addColorStop(1, '#59605a')
      g.fillStyle = s
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#ffffff'
      for (const x of [26, 126, 226]) g.fillRect(x, 5, 70, 5)
      let k = seed
      const r = () => (k = (k * 16807) % 2147483647) / 2147483647
      // tyres on a rack
      for (let i = 0; i < 6; i++)
        for (const y of [44, 74, 122]) {
          g.fillStyle = '#17181a'
          g.beginPath()
          g.roundRect(12 + i * 18, y - 14, 15, 27, 5)
          g.fill()
          g.fillStyle = '#2b2d30'
          g.fillRect(17 + i * 18, y - 13, 2, 25)
          g.fillRect(21 + i * 18, y - 13, 2, 25)
        }
      g.fillStyle = '#6a7068'
      g.fillRect(8, 58, 112, 3)
      g.fillRect(8, 88, 112, 3)
      g.fillRect(8, 136, 112, 3)
      // tools, each on its nail, and what lies on the bench
      g.fillStyle = '#c9cfc4'
      g.fillRect(134, 20, 118, 40)
      for (let i = 0; i < 17; i++) {
        g.fillStyle = r() > 0.75 ? '#a8241c' : '#5b625c'
        g.fillRect(140 + i * 6.6, 25, 2.4, 10 + 20 * r())
      }
      g.fillStyle = '#6f7a70'
      g.fillRect(126, 92, 188, 6)
      g.fillStyle = '#454d47'
      g.fillRect(130, 98, 180, 58)
      for (let i = 0; i < 16; i++) {
        g.fillStyle = `hsl(${Math.floor(r() * 360)} ${15 + 40 * r()}% ${22 + 34 * r()}%)`
        const a = 5 + 14 * r()
        g.fillRect(132 + i * 11, 92 - a, 5 + 5 * r(), a)
      }
      g.fillStyle = '#d8c23a'
      g.fillRect(268, 26, 34, 44)
      g.fillStyle = '#20242a'
      g.fillRect(273, 32, 24, 18)
    })
  const t = new THREE.CanvasTexture(c)
  t.flipY = false
  t.colorSpace = THREE.SRGBColorSpace
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 1
  return t
}
