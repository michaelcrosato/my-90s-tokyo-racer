import * as THREE from 'three/webgpu'
import { Geo } from './world.js'
import { lerp, range, box } from './shapes.js'
import { chart, worn } from './chart.js'
import { pages } from './manual.js'
import { NAMES, TRAY } from './panel.js'

// The two papers in the car: a road map, and the book that came with it. They stand side by side on the dashboard until somebody
// takes one. The map unfolds, the book opens, and both are held up under the lamp in the roof, where the one with the camera can read
// them too. What is printed on them is drawn when it is needed (chart.js, manual.js). The places on the map and the corners of the
// pages can be touched: dash.js moves the driver's finger from one to the next.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  soft = (x) => {
    const t = clamp(x, 0, 1)
    return t * t * (3 - 2 * t)
  },
  add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = (a) => {
    const l = Math.hypot(...a) || 1
    return a.map((v) => v / l)
  }

// One picture holds whatever is open, and the two covers. A map for an upright window is narrower and leaves the right edge free, one
// for a wide window the lower edge, so the covers have the corner that neither of them needs.
const SHEET = [1536, 1536],
  COVER = { map: [1040, 1088, 224, 448], book: [1268, 1088, 266, 344] },
  BLANK = [1300, 1460, 60, 50],
  // How big each of them is when it lies open, in metres, how it is folded, and how large it is printed.
  FORM = {
    map: {
      wide: { size: [0.6, 0.425], folds: [6, 2], px: [1536, 1088] },
      tall: { size: [0.425, 0.5], folds: [4, 2], px: [1034, 1216] },
    },
    book: {
      wide: { size: [0.3, 0.2125], folds: [2, 1], px: [1536, 1088] },
      tall: { size: [0.16, 0.226], folds: [1, 1], px: [860, 1214] },
    },
  },
  // Where it is held: its middle, and where the camera leans to read it.
  HELD = {
    map: {
      wide: { at: [-0.14, 0.862, -0.262], eye: [-0.08, 1.155, 0.1] },
      tall: { at: [-0.17, 0.895, -0.205], eye: [-0.15, 1.17, 0.19] },
    },
    book: {
      wide: { at: [-0.09, 0.935, -0.17], eye: [-0.06, 1.15, 0.08] },
      tall: { at: [-0.11, 0.935, -0.17], eye: [-0.1, 1.15, 0.1] },
    },
  },
  BASE = [-0.03, 1.125, -0.06], // where the camera is when it doesn't lean (sim.js)
  CELLS = 5, // in how many strips each panel of the paper bends
  PANELS = 13, // as many as the map has, and a leaf that is being turned
  OPENS = 0.62, // how long that takes, in seconds, and folding it up again
  SHUTS = 0.36,
  TURNS = 0.42

export class Papers {
  constructor(net) {
    this.net = net
    this.kind = null // what is open, or on its way back
    this.open = false
    this.p = 0 // how far it is open
    this.leaf = 0 // and how far the page is turned, 1 to 0
    this.side = 1 // on which side of a wide picture it is held: -1 for the left, where one reads from right to left
    this.spots = [] // what can be touched on it
    this.still = false // open at once, without unfolding
    const c = (this.canvas = document.createElement('canvas'))
    ;[c.width, c.height] = SHEET
    const g = c.getContext('2d')
    g.fillStyle = '#efeadb'
    g.fillRect(0, 0, ...SHEET)
    covers(g, net)
    const t = (this.sheet = new THREE.CanvasTexture(c))
    t.flipY = false
    t.colorSpace = THREE.SRGBColorSpace
    t.generateMipmaps = true
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.magFilter = THREE.LinearFilter
    t.anisotropy = 4
    // the sheet: every panel has corners of its own, so that a fold is a fold
    const n = (CELLS + 1) ** 2 * PANELS,
      G = (this.geo = new THREE.BufferGeometry()),
      put = (name, size, fill = 0) =>
        G.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * size).fill(fill), size).setUsage(THREE.DynamicDrawUsage))
    put('position', 3)
    put('normal', 3)
    put('uv', 2)
    put('dat', 4)
    put('col', 3, 1)
    put('zone', 1, 1)
    const I = [],
      w = CELLS + 1
    for (let q = 0; q < PANELS; q++)
      for (let j = 0; j < CELLS; j++)
        for (let i = 0; i < CELLS; i++) {
          const a = q * w * w + j * w + i
          I.push(a, a + w, a + w + 1, a, a + w + 1, a + 1)
        }
    G.setIndex(I)
    for (let i = 0; i < n; i++) G.attributes.dat.array.set([PAPER, 0, 0, 0], i * 4)
    this.cover = { map: cover('map'), book: cover('book') }
  }
  get form() {
    return FORM[this.kind][this.tall ? 'tall' : 'wide']
  }
  get held() {
    return HELD[this.kind][this.tall ? 'tall' : 'wide']
  }

  // ---------------------------------------------------------------- what is printed
  // what: map or book; tall: for an upright window; rec: the camera; o: what the print needs to know
  print(what, tall, rec, o) {
    const g = this.canvas.getContext('2d'),
      was = [this.kind, this.tall].join()
    if (this.kind !== what) this.p = 0 // what is taken next has to be unfolded first
    this.kind = what
    this.tall = tall
    const { px, folds } = this.form
    this.gaze(rec)
    g.save()
    if (what === 'map') {
      this.spots = chart(g, { net: this.net, tall, ...o })
      worn(g, ...px, ...folds)
    } else this.spots = pages(g, px, { tall, ...o })
    g.restore()
    this.sheet.needsUpdate = true
    if (was !== [what, tall].join()) this.lay()
  }

  // ---------------------------------------------------------------- where it is
  // How the open paper lies in the car: its middle, and its own three directions, to the right, up, and out of the page. It faces
  // whoever reads it, with its upper edge a little further away, and it is as level as somebody's hands are.
  get frame() {
    if (this.lies?.kind === this.kind && this.lies.tall === this.tall) return this.lies
    const { at } = this.held,
      { r, f } = this.seen,
      // the upper edge is a little further away
      z = unit(
        add(
          f.map((v) => -v),
          cross(f, r),
          0.07,
        ),
      ),
      x0 = unit(
        sub(
          r,
          z.map((v) => v * dot(z, r)),
        ),
      ),
      y0 = cross(z, x0),
      a = this.kind === 'map' ? 0.02 : -0.026,
      x = add(
        x0.map((v) => v * Math.cos(a)),
        y0,
        Math.sin(a),
      )
    return (this.lies = { kind: this.kind, tall: this.tall, c: at, x, y: cross(z, x), z })
  }
  // A point of it in its own space, x to the right, y up and z out of the page. a and b go from 0 to 1 across and down.
  fold(a, b, p, col, row) {
    const {
        size: [w, h],
        folds: [n, m],
      } = this.form,
      f = a * n - col,
      g = b * m - row
    if (this.kind === 'map') {
      // it opens like an accordion, and the lower half swings down
      const steep = lerp(1.4, 0.135, soft(p * 1.2)),
        x = (a - 0.5) * w * Math.cos(steep),
        t = (b - 0.5) * h,
        z = (w / n) * Math.sin(steep) * ((col % 2 ? 1 - f : f) - 0.5) + 0.0035 * p * Math.sin(Math.PI * f) * Math.sin(Math.PI * g)
      if (row === 0) return [x, -t, z + t * 0.05]
      const down = lerp(Math.PI * 0.97, 0.085, soft((p - 0.25) / 0.75))
      return [x, -t * Math.cos(down) - 0 * z, z * Math.cos(down * 0.5) + t * Math.sin(down) + 0.001]
    }
    if (n === 1) return [(a - 0.5) * w, (0.5 - b) * h, 0.012 * Math.sin(a * Math.PI) * p - 0.01 * (1 - p)]
    // a book: the pages rise out of the middle and lie down towards their edges
    const s = col ? 1 : -1,
      t = col ? f : 1 - f
    return this.page(s, t, (0.5 - b) * h, col ? lerp(Math.PI * 0.98, 0, soft(p)) : 0)
  }
  // t: how far out of the middle it is; turn: how far the page has been turned over
  page(s, t, y, turn, curl = 0) {
    const w = this.form.size[0] / 2,
      x = w * t,
      z =
        0.0075 * Math.sin(Math.min(1, t * 1.1) * Math.PI) ** 0.8 + 0.006 * t * t - 0.005 * Math.exp(-t * 16) + curl * Math.sin(Math.PI * t)
    return [s * (x * Math.cos(turn)) - (turn ? Math.sin(turn) * z * s : 0), y, x * Math.sin(turn) + z * Math.cos(turn)]
  }
  // where a point of the open paper is in the car, lifted off it by so much
  spot(u, v, lift = 0) {
    const {
        folds: [n, m],
      } = this.form,
      F = this.frame,
      [x, y, z] = this.fold(u, v, 1, clamp(Math.floor(u * n), 0, n - 1), clamp(Math.floor(v * m), 0, m - 1))
    return add(add(add(F.c, F.x, x), F.y, y), F.z, z + lift)
  }
  // where a line from the camera meets the open paper: from 0 to 1 across and down, or beyond that beside it
  meets(eye, d) {
    const F = this.frame,
      run = dot(sub(F.c, eye), F.z) / dot(d, F.z)
    if (!(run > 0)) return null
    const q = sub(add(eye, d, run), F.c),
      [w, h] = this.form.size
    return [dot(q, F.x) / w + 0.5, 0.5 - dot(q, F.y) / h]
  }
  // The camera leans over and looks at it, from so close that it fills the picture, whatever shape that has. In a wide one it
  // is off to one side, so that there is room beside it for what the deck has to say, in others that goes above it.
  gaze(rec, a = rec.aspect) {
    const key = [this.kind, this.tall, a.toFixed(3), rec.device, this.side].join()
    if (this.seen?.key === key) return this.seen
    const { at, eye } = this.held,
      [w, h] = this.form.size,
      wide = clamp((a - 1.4) / 0.25, 0, 1),
      room = lerp(a < 1 ? 0.7 : 0.74, 0.95, wide), // how much of the height it may have
      // what one sees through that lens in the middle of each edge
      sees = (fov) => [rec.ray(1, 0.5, fov)[0], rec.ray(0.5, 0, fov)[1]],
      q = sub(at, eye)
    let to = at,
      r,
      f,
      fov,
      free
    for (let i = 0; i < 6; i++) {
      f = unit(sub(to, eye))
      r = unit(cross(f, [0, 1, 0]))
      const u = cross(r, f),
        deep = dot(q, f),
        // half as wide and as high as it looks, as slopes
        [hw, hh] = [(w / 2 / deep) * 1.02, (h / 2 / deep) * 1.02]
      let lo = 20,
        hi = 120
      for (let k = 0; k < 18; k++) {
        fov = (lo + hi) / 2
        const [x, y] = sees(fov)
        if (Math.max(hw / (x * lerp(0.975, 0.7, wide)), hh / (y * room)) > 1) lo = fov
        else hi = fov
      }
      // it lies off the middle of the picture, so the camera looks past it by as much
      const [x, y] = sees(hi),
        dx = Math.min(0.3, Math.max(0, x * 0.985 - hw)) * wide * this.side,
        dy = Math.max(0, y * (a < 1 ? 0.62 : 0.965) - hh) * (1 - wide)
      to = add(add(at, r, -dx * deep), u, dy * deep)
      free = lerp(1, (x + Math.abs(dx) - hw) / (2 * x), Math.min(1, wide * 2)) // how much of the width there is beside it
    }
    this.lies = null
    this.seen = { key, free, at: to, zoom: fov, lean: sub(eye, BASE), foc: dot(q, f) - 0.004, r, f }
    if (this.p > 0) this.lay() // the window has another shape now
    return this.seen
  }

  // ---------------------------------------------------------------- taking it, and putting it back
  show() {
    this.open = true
  }
  hide() {
    this.open = false
  }
  // turns a page: by is 1 for the next one, -1 for the one before
  turn(by) {
    this.leaf = 1
    this.way = by
  }
  // is it back where it belongs?
  get gone() {
    return !this.open && this.p <= 0
  }
  drop() {
    this.open = false
    this.p = 0
  }
  step(dt) {
    if (!this.kind) return
    const was = [this.p, this.leaf].join()
    this.p = clamp(this.p + (this.open ? dt / OPENS : -dt / SHUTS), 0, 1)
    this.leaf = Math.max(0, this.leaf - dt / TURNS)
    if (this.still) {
      // (whoever has asked for less movement)
      this.p = this.open ? 1 : 0
      this.leaf = 0
    }
    if (was !== [this.p, this.leaf].join()) this.lay()
  }
  // puts every corner of the sheet where it is now
  lay() {
    const P = this.geo.attributes.position.array,
      N = this.geo.attributes.normal.array,
      U = this.geo.attributes.uv.array,
      C = this.geo.attributes.col.array,
      {
        folds: [n, m],
        px: [W, H],
        size,
      } = this.form,
      // from its place on the dashboard to where it is held
      e = 1 - (1 - this.p) ** 3,
      F = this.frame,
      T = TRAY[this.kind],
      mix = (a, b) => unit(a.map((v, i) => lerp(v, b[i], e))),
      z = mix(T.n, F.z),
      x = unit(
        sub(
          mix([1, 0, 0], F.x),
          z.map((v) => v * dot(z, mix([1, 0, 0], F.x))),
        ),
      ),
      y = cross(z, x),
      c = add(
        T.p.map((v, i) => lerp(v, F.c[i], e)),
        [0, 0.35, 1],
        0.05 * Math.sin(Math.PI * e),
      ),
      out = (q) => add(add(add(c, x, q[0]), y, q[1]), z, q[2]),
      E = 0.004,
      w = CELLS + 1
    let k = 0
    const panel = (at, uv, dots) => {
      for (let j = 0; j < w; j++)
        for (let i = 0; i < w; i++, k++) {
          const s = i / CELLS,
            t = j / CELLS,
            p = at(s, t),
            a = at(Math.min(1, s + E), t),
            b = at(Math.max(0, s - E), t),
            d = at(s, Math.min(1, t + E)),
            g = at(s, Math.max(0, t - E)),
            nn = unit(cross(sub(g, d), sub(b, a)))
          P.set(out(p), k * 3)
          N.set(
            add(
              add(
                x.map((v) => v * nn[0]),
                y,
                nn[1],
              ),
              z,
              nn[2],
            ),
            k * 3,
          )
          U.set(uv(s, t), k * 2)
          C[k * 3] = dots / 1000
        }
    }
    for (let row = 0; row < m; row++)
      for (let col = 0; col < n; col++)
        panel(
          (s, t) => this.fold((col + s) / n, (row + t) / m, this.p, col, row),
          (s, t) => [(((col + s) / n) * W) / SHEET[0], (((row + t) / m) * H) / SHEET[1]],
          W / size[0],
        )
    // the leaf that is being turned has nothing on it that anybody could read in that time
    if (this.leaf > 0 && this.kind === 'book') {
      const go = soft(1 - this.leaf),
        a = Math.PI * (this.way > 0 ? go : 1 - go),
        one = n === 1,
        [bu, bv] = [(BLANK[0] + BLANK[2] / 2) / SHEET[0], (BLANK[1] + BLANK[3] / 2) / SHEET[1]]
      panel(
        (s, t) =>
          one
            ? [(0.5 - t) * 0 + (s - 0.5) * size[0], (0.5 - t * Math.cos(a)) * size[1], 0.014 + t * size[1] * Math.sin(a)]
            : this.page(1, s, (0.5 - t) * size[1], clamp(a, 0.02, Math.PI - 0.02), 0.03 * Math.sin(a)),
        () => [bu, bv],
        1000,
      )
    }
    P.fill(0, k * 3)
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true
    this.geo.attributes.uv.needsUpdate = this.geo.attributes.col.needsUpdate = true
  }
}

const PAPER = 57, // the material (shade.js)
  light = (name) => NAMES.indexOf(name) + 1

// one of them as it stands on the dashboard: a thin block, with its cover in front
function cover(name) {
  const g = new Geo(),
    { p, n, size } = TRAY[name],
    [w, h, d] = size,
    r = unit(cross([0, 1, 0], n)),
    u = cross(n, r),
    at = (x, y, z) => add(add(add(p, r, x * w), u, y * h), n, z * d),
    uv = ([x, y, a, b]) => [x / SHEET[0], y / SHEET[1], (x + a) / SHEET[0], (y + b) / SHEET[1]],
    dat = [PAPER, 0, 1, light(name)],
    dots = [COVER[name][2] / w / 1000, 1, 1]
  g.quad(at(-0.5, -0.5, 0.5), at(0.5, -0.5, 0.5), at(0.5, 0.5, 0.5), at(-0.5, 0.5, 0.5), uv(COVER[name]), dat, dots, 1)
  // its edges: sheet upon sheet
  const E = [PAPER, 0, 0, 0],
    e = uv(BLANK)
  for (const [a, b, c, q] of [
    [at(0.5, -0.5, 0.5), at(0.5, -0.5, -0.5), at(0.5, 0.5, -0.5), at(0.5, 0.5, 0.5)],
    [at(-0.5, -0.5, -0.5), at(-0.5, -0.5, 0.5), at(-0.5, 0.5, 0.5), at(-0.5, 0.5, -0.5)],
    [at(-0.5, 0.5, 0.5), at(0.5, 0.5, 0.5), at(0.5, 0.5, -0.5), at(-0.5, 0.5, -0.5)],
  ])
    g.quad(a, b, c, q, e, E, [1, 1, 1], 1)
  return g.build()
}

// what is on the two covers
function covers(g, net) {
  const JP = 'JPSigns, "Hiragino Sans", "Noto Sans JP", "Noto Sans CJK JP", sans-serif',
    SANS = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", "Noto Sans", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  // the map: its roads on a green cover
  {
    const [x, y, w, h] = COVER.map
    g.save()
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
    g.translate(x, y)
    g.fillStyle = '#0b6a4d'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#fbfaf4'
    g.font = `700 82px ${JP}`
    g.fillText('東京', w / 2, 58)
    g.font = `700 36px ${JP}`
    g.fillText('高速道路図', w / 2, 122)
    g.fillStyle = '#ece5d2'
    g.fillRect(0, 156, w, 224)
    g.fillStyle = '#a9cad9'
    g.beginPath()
    g.moveTo(0, 156)
    g.lineTo(150, 156)
    g.lineTo(46, 262)
    g.lineTo(0, 290)
    g.fill()
    g.lineJoin = g.lineCap = 'round'
    const k = 0.0505
    for (const edge of [true, false])
      for (const r of net.roads) {
        if (r.quiet) continue
        g.beginPath()
        for (let i = 0; i < r.n; i += 20) g.lineTo(w / 2 + 8 + r.px[i] * k, 304 + r.pz[i] * k)
        if (r.ring) g.closePath()
        g.strokeStyle = edge ? '#fbfaf4' : { loop: '#cf5a1c', bay: '#1d5fa8', towers: '#8a3c9c', link: '#23804c' }[r.name]
        g.lineWidth = edge ? 13 : 8
        g.stroke()
      }
    g.fillStyle = '#d3231a'
    g.fillRect(0, 380, w, 68)
    g.fillStyle = '#fbfaf4'
    g.font = `700 30px ${SANS}`
    g.fillText('MAP  1993', w / 2, 401)
    g.restore()
  }
  // the book that came with the car
  {
    const [x, y, w, h] = COVER.book
    g.save()
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
    g.translate(x, y)
    g.fillStyle = '#e4e7de'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#1d3f77'
    g.fillRect(0, 0, w, 94)
    g.fillStyle = '#f2f4ee'
    g.font = `700 39px ${JP}`
    g.fillText('取扱説明書', w / 2, 49)
    g.fillStyle = '#1d3f77'
    g.font = `700 156px ${SANS}`
    g.fillText('?', w / 2, 220)
    g.fillRect(24, 318, w - 48, 4)
    g.restore()
  }
}
