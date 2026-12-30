import * as THREE from 'three/webgpu'
import { Geo } from './world.js'
import { lerp, range, box } from './shapes.js'
import { chart, worn } from './chart.js'
import { pages } from './manual.js'
import { card, sides, shell } from './card.js'
import { sheet as order } from './order.js'
import { Cassette } from './cassette.js'
import { NAMES, TRAY } from './panel.js'

// The papers in the car: a road map, the book that came with it, and the card that belongs to the tape. The first two stand side by side
// on the dashboard until somebody takes one. The map unfolds, the book opens, and both are held up under the lamp in the roof, where the
// one with the camera can read them too. The card comes with the tape when that is taken out (cassette.js). What is printed on them is
// drawn when it is needed (chart.js, manual.js, card.js). In town somebody hands in an order sheet on a clipboard (order.js). The places on the map and the corners of the pages can be touched: dash.js
// moves the driver's finger from one to the next.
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
// for a wide window the lower edge, so the covers have the corner that neither of them needs. The cassette has some of what is left.
const SHEET = [1536, 1536],
  COVER = { map: [1040, 1088, 224, 448], book: [1268, 1088, 266, 344] },
  LABEL = { wide: [8, 1092, 672, 442], tall: [1040, 4, 492, 324] },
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
    card: {
      wide: { size: [0.15, 0.10625], folds: [2, 1], px: [1536, 1088] },
      tall: { size: [0.08, 0.113], folds: [1, 1], px: [860, 1214] },
    },
    order: {
      wide: { size: [0.3, 0.2125], folds: [1, 1], px: [1536, 1088] },
      tall: { size: [0.17, 0.24], folds: [1, 1], px: [860, 1214] },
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
    order: {
      wide: { at: [-0.05, 0.94, -0.17], eye: [-0.03, 1.15, 0.08] },
      tall: { at: [-0.08, 0.94, -0.17], eye: [-0.07, 1.15, 0.1] },
    },
    // (it is a small thing, so it is held close to the lens)
    card: {
      wide: { at: [-0.066, 1.024, -0.143], eye: [-0.055, 1.125, 0.075] },
      tall: { at: [-0.05, 1.065, -0.158], eye: [-0.05, 1.125, -0.02] },
    },
  },
  BASE = [-0.03, 1.125, -0.06], // where the camera is when it doesn't lean (sim.js)
  CELLS = 5, // in how many strips each panel of the paper bends
  PANELS = 13, // as many as the map has, and a leaf that is being turned
  OPENS = 0.62, // how long that takes, in seconds, and folding it up again
  SHUTS = 0.36,
  TURNS = 0.42,
  FLIPS = 0.34, // turning a card over, or taking another one
  LONG = 0.095 // the cassette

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
    this.tape = new Cassette()
    this.over = 0 // a card that is being turned over, or changed for another one: from 1 to 0, and half way there it is printed again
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
    } else if (what === 'book') this.spots = pages(g, px, { tall, ...o })
    else if (what === 'order') this.spots = order(g, px, { tall, ...o })
    else {
      this.spots = card(g, px, o.words, { tall, ...o })
      const [x, y, w, h] = tall ? LABEL.tall : LABEL.wide
      shell(g, [x, y, w, h], { ...o.label, dir: o.dir })
      this.tape.label([x / SHEET[0], y / SHEET[1], (x + w) / SHEET[0], (y + h) / SHEET[1]], w / LONG)
    }
    g.restore()
    this.sheet.needsUpdate = true
    if (was !== [what, tall].join()) this.lay()
  }

  // how a card is laid out: which moments go on which of its sides. words: what is on it, or null for a blank one
  plan(words, tall, o) {
    return sides(this.canvas.getContext('2d'), FORM.card[tall ? 'tall' : 'wide'].px, words, { tall, ...o })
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
      a = { map: 0.02, book: -0.026, card: -0.018, order: 0.014 }[this.kind],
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
    if (this.kind === 'card') {
      // stiff, with one fold in the middle that never quite lies flat again
      if (n === 1) return [(a - 0.5) * w, (0.5 - b) * h, 0.0022 * Math.sin(a * Math.PI)]
      const t = (a - 0.5) * w,
        turn = t > 0 || col ? lerp(Math.PI * 0.99, 0.1, soft(p)) : 0.1,
        l = Math.abs(t)
      return [Math.sign(col - 0.5) * l * Math.cos(turn), (0.5 - b) * h, l * Math.sin(turn) + 0.0012 * Math.sin((l / w) * 2 * Math.PI)]
    }
    // a board doesn't bend, and the sheet on it hardly
    if (this.kind === 'order') return [(a - 0.5) * w, (0.5 - b) * h, 0.0012 * Math.sin(a * Math.PI) * Math.sin(b * 2.6)]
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
      room = lerp(a < 1 ? 0.7 : /card|order/.test(this.kind) ? 0.69 : 0.74, 0.95, wide), // how much of the height it may have
      // what one sees through that lens in the middle of each edge
      sees = (fov) => [rec.ray(1, 0.5, fov)[0], rec.ray(0.5, 0, fov)[1]],
      q = sub(at, eye)
    let to = at,
      r,
      f,
      fov,
      free,
      held,
      brow // where the upper edge of the paper is in the picture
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
        if (Math.max(hw / (x * lerp(0.975, this.kind === 'card' ? 0.61 : 0.7, wide)), hh / (y * room)) > 1) lo = fov
        else hi = fov
      }
      // it lies off the middle of the picture, so the camera looks past it by as much
      const [x, y] = sees(hi),
        dx = Math.min(0.3, Math.max(0, x * (this.kind === 'card' ? 0.955 : 0.985) - hw)) * wide * this.side,
        dy = Math.max(0, y * (a < 1 ? 0.62 : 0.965) - hh) * (1 - wide)
      to = add(add(at, r, -dx * deep), u, dy * deep)
      free = lerp(1, (x + Math.abs(dx) - hw) / (2 * x), Math.min(1, wide * 2)) // how much of the width there is beside it
      brow = 0.5 - (hh - dy) / (2 * y)
    }
    if (this.kind === 'card') {
      // the hand with the tape is below the words, or beside them if they stand above the card
      const up = cross(r, f),
        above = wide < 0.5,
        share = above ? Math.min(0.3, (1.1 * brow) / a) : Math.min(0.215, free * 0.68),
        u = above ? 0.5 + 0.335 * this.side : this.side > 0 ? free * 0.5 : 1 - free * 0.5,
        [x, y] = rec.ray(u, above ? Math.max(0.1, brow * 0.56) : 0.665, fov),
        deep = clamp(LONG / (share * 2 * sees(fov)[0]), 0.26, 0.56)
      free = above ? 0.69 : free - 0.012 // (it sways a little)
      held = { c: add(add(add(eye, f, deep), r, x * deep), up, y * deep), eye, u: up }
    }
    this.lies = null
    // (whoever films holds the card as well, so the two of them hardly sway against each other)
    this.seen = { key, free, at: to, zoom: fov, lean: sub(eye, BASE), foc: dot(q, f) - 0.004, r, f, held, sway: held ? 0.22 : 1 }
    if (this.p > 0) this.lay() // the window has another shape now
    return this.seen
  }

  // ---------------------------------------------------------------- taking it, and putting it back
  show() {
    this.open = true
    if (this.kind === 'card') this.tape.take()
  }
  hide() {
    this.open = false
    this.tape.back()
  }
  // A card is turned over (with another: changed for the one of another tape). print: draws what comes then, once the old one is out of
  // sight. Whoever is quicker than that sees only the last one of them.
  flip(by, print, another = false) {
    if (this.still || this.p < 0.5) return print()
    this.over = this.over > 0.5 ? this.over : 1 - this.over
    Object.assign(this, { way: by, next: print, another })
    if (another) this.tape.change()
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
    this.p = this.over = 0
    this.tape.drop()
  }
  // says what one hears of the tape
  step(dt) {
    if (!this.kind) return null
    const was = [this.p, this.leaf, this.over].join()
    this.p = clamp(this.p + (this.open ? dt / OPENS : -dt / SHUTS), 0, 1)
    this.leaf = Math.max(0, this.leaf - dt / TURNS)
    this.over = Math.max(0, this.over - dt / FLIPS)
    if (this.still) {
      // (whoever has asked for less movement)
      this.p = this.open ? 1 : 0
      this.leaf = this.over = 0
    }
    if (this.next && this.over <= 0.5) {
      const print = this.next
      this.next = null
      if (this.open && this.kind === 'card') print()
    }
    if (was !== [this.p, this.leaf, this.over].join()) this.lay()
    this.tape.still = this.still
    return this.tape.step(dt, this.kind === 'card' && this.seen?.held)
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
      z0 = mix(T.n, F.z),
      x0 = unit(
        sub(
          mix([1, 0, 0], F.x),
          z0.map((v) => v * dot(z0, mix([1, 0, 0], F.x))),
        ),
      ),
      y = cross(z0, x0),
      // Turned over it goes round once, but with a new print from the moment one sees only its edge. Another one comes from below, where
      // the first one has gone.
      q = 1 - this.over,
      a = this.over && !this.another ? Math.PI * (q < 0.5 ? soft(q * 2) / 2 : soft(q * 2 - 1) / 2 - 0.5) * -this.way : 0,
      x = add(
        x0.map((v) => v * Math.cos(a)),
        z0,
        Math.sin(a),
      ),
      z = cross(x, y),
      c = add(
        add(
          T.p.map((v, i) => lerp(v, F.c[i], e)),
          [0, 0.35, 1],
          0.05 * Math.sin(Math.PI * e),
        ),
        y,
        this.over && this.another ? -1.25 * size[1] * soft(1 - Math.abs(q - 0.5) * 2) : 0,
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
        if (r.quiet || r.apart) continue
        g.beginPath()
        for (let i = 0; i < r.n; i += 20) g.lineTo(w / 2 + 8 + r.px[i] * k, 304 + r.pz[i] * k)
        if (r.ring) g.closePath()
        g.strokeStyle = edge
          ? '#fbfaf4'
          : {
              loop: '#cf5a1c',
              bay: '#1d5fa8',
              towers: '#8a3c9c',
              link: '#23804c',
              street: '#c22a5a',
              hakone: '#7a4a1c',
              shonan: '#1b7f96',
            }[r.name]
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
