import * as THREE from 'three/webgpu'
import { stretches } from './thin.js'

// The world is made of hundreds of pieces (world.js), and some forty of them are in a picture. On the graphics card all of them lie in one heap: one buffer
// with all corners, and one with all triangles. A picture binds that once for every exposure, and then only says from where to where. Before that every piece
// had seven buffers of its own, and most of what the processor had to do for a picture was to bind them, one after the other. A tablet of 2020 has no time for that.
//
// A corner takes ten words of 32 bits instead of sixteen, because each exposure reads all of them again: where it is, the picture on it, and the three numbers
// that go with its material, as they are; which way it looks, in 24 bits; its material, 7; its colour, 30; and in the last two whether it is in a tunnel.
export const WORDS = 10
const ZONES = [0, 0.35, 1] // out in the open, under something, in a tunnel

const M = new THREE.Matrix4()
const pack = (x) => Math.round(Math.min(1, Math.max(0, x)) * 1023),
  // a direction as a place on an octahedron, opened out flat: straight up, straight ahead and so on come out exactly
  flat = (x, y, z) => {
    const l = Math.abs(x) + Math.abs(y) + Math.abs(z)
    if (!l) return 2047 | (4094 << 12) // (a corner of nothing: up)
    let u = x / l,
      v = y / l
    if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)]
    return Math.round((u + 1) * 2047) | (Math.round((v + 1) * 2047) << 12)
  }

// The triangles of a Geo that still matter from far away. A post twelve centimetres wide is a tenth of a dot at 600 metres, and a kilometre of road has hundreds
// of them. slim: the materials such things are made of. What shines is seen from anywhere, and isn't among them.
export const distant = ({ p, d, i }, slim, thin = 0.32) => {
  const out = []
  for (let k = 0; k < i.length; k += 3) {
    const [a, b, c] = [i[k] * 3, i[k + 1] * 3, i[k + 2] * 3]
    if (slim.has(d[i[k] * 4])) {
      const [ux, uy, uz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]],
        [vx, vy, vz] = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]],
        area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx),
        long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz))
      if (area < long * thin) continue
    }
    out.push(i[k], i[k + 1], i[k + 2])
  }
  return out
}

export class Heap {
  // list: [a Geo, what else there is to say about it, and which of its corners make up its triangles, if not all of them do]. holes: the materials one can see through somewhere. They get a shader of their own: a graphics card
  // for a phone finds out what is hidden before it paints anything, but only where nothing can turn out to have a hole in it. bare: those that throw no shadow.
  // own: those that have a number of their own, to throw dice with. The shader rounds it to a 1024th, so it has to be one.
  constructor(list, { holes, bare, own }) {
    let corners = 0,
      n = 0
    const known = new Map()
    for (const [g, , less] of list) {
      if (!known.has(g)) corners += g.z.length
      known.set(g, null)
      n += (less || g.i).length
    }
    const A = new Uint32Array(corners * WORDS),
      F = new Float32Array(A.buffer),
      I = new Uint32Array(n)
    let first = 0
    this.pieces = list.map(([g, more]) => {
      if (known.get(g)) return { ...known.get(g), ...more } // (the same thing once more, with fewer triangles)
      const { p, u, d, c, z, n: N } = g,
        box = new THREE.Box3(),
        low = [Infinity, Infinity, Infinity],
        high = [-Infinity, -Infinity, -Infinity]
      for (let k = 0; k < z.length; k++) {
        const o = (first + k) * WORDS,
          zone = ZONES.indexOf(z[k])
        if (zone < 0 || d[k * 4] > 127) throw new Error('This does not fit into a corner: ' + [z[k], d[k * 4]])
        F[o] = p[k * 3]
        F[o + 1] = p[k * 3 + 1]
        F[o + 2] = p[k * 3 + 2]
        A[o + 3] = flat(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]) | (d[k * 4] << 24)
        F[o + 4] = u[k * 2]
        F[o + 5] = u[k * 2 + 1]
        F[o + 6] = d[k * 4 + 1]
        A[o + 7] = pack(c[k * 3]) | (pack(c[k * 3 + 1]) << 10) | (pack(c[k * 3 + 2]) << 20) | (zone << 30)
        F[o + 8] = own.has(d[k * 4]) ? Math.round(d[k * 4 + 2] * 1024) / 1024 : d[k * 4 + 2]
        F[o + 9] = d[k * 4 + 3]
        for (let e = 0; e < 3; e++) {
          if (F[o + e] < low[e]) low[e] = F[o + e]
          if (F[o + e] > high[e]) high[e] = F[o + e]
        }
      }
      box.min.fromArray(low)
      box.max.fromArray(high)
      const mid = box.getCenter(new THREE.Vector3())
      let far = 0
      for (let o = first * WORDS; o < (first + z.length) * WORDS; o += WORDS)
        far = Math.max(far, (F[o] - mid.x) ** 2 + (F[o + 1] - mid.y) ** 2 + (F[o + 2] - mid.z) ** 2)
      first += z.length
      const piece = {
        box,
        mid,
        round: Math.sqrt(far),
        always: false,
        away: 0,
        first: first - z.length,
        solid: null,
        cast: null,
        open: null,
      }
      known.set(g, piece)
      return { ...piece, ...more }
    })
    // The triangles of all that is solid, piece by piece, and then of all that isn't. So what comes one after the other along a road is often one stretch.
    let a = 0
    const put = (i, test) => {
      const [g, , less] = list[i],
        ix = less || g.i,
        { first } = this.pieces[i],
        from = a
      for (let k = 0; k < ix.length; k += 3) if (test(g.d[ix[k] * 4])) for (let e = 0; e < 3; e++) I[a++] = first + ix[k + e]
      return [from, a - from]
    }
    this.pieces.forEach((q, i) => {
      q.cast = put(i, (m) => !holes.has(m) && !bare.has(m))
      const rest = put(i, (m) => !holes.has(m) && bare.has(m))
      q.solid = [q.cast[0], q.cast[1] + rest[1]]
    })
    this.pieces.forEach((q, i) => (q.open = put(i, (m) => holes.has(m))))
    this.floats = F
    this.data = new THREE.InterleavedBuffer(A, WORDS)
    this.geometry = new THREE.BufferGeometry()
    this.geometry.setAttribute('a', new THREE.InterleavedBufferAttribute(this.data, 4, 0))
    this.geometry.setAttribute('b', new THREE.InterleavedBufferAttribute(this.data, 4, 4))
    this.geometry.setAttribute('e', new THREE.InterleavedBufferAttribute(this.data, 2, 8))
    this.geometry.setIndex(new THREE.BufferAttribute(I, 1))
    this.order = this.pieces
    this.seen = []
    this.ball = new THREE.Sphere()
    this.eyes = Array.from({ length: 16 }, () => new THREE.Frustum())
  }

  // The two things to put into a scene: all that is solid (or, for the sun, all of that which throws a shadow), and all that has holes. They find out
  // themselves what is to be seen, each time somebody looks.
  meshes([solid, open], what = 'solid') {
    const both = [
      [solid, what],
      [open, 'open'],
    ].map(([material, what]) => {
      const m = new THREE.Mesh(this.geometry, material),
        n = this.pieces.length
      m.matrixAutoUpdate = m.frustumCulled = false
      return Object.assign(stretches(m, n), { what, near: new Float64Array(n) })
    })
    both[0].onBeforeRender = (r, scene, camera) => this.look(camera, both)
    return both
  }

  // which pieces there are at all from here: far(piece) says how far away it is, or that nobody sees it (less than nothing)
  sort(far) {
    this.order = this.pieces.filter((q) => (q.away = far(q)) >= 0)
  }

  // And which of them that camera sees, or one of its exposures. What lies side by side in the buffer is one stretch, because each stretch is a call for every
  // exposure. The nearest stretch comes first, so that what is hidden costs little.
  look(camera, both) {
    const { eyes, ball, seen } = this
    let n = 0
    for (const c of camera.cameras || [camera])
      if (c.layers.mask) eyes[n++].setFromProjectionMatrix(M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), c.coordinateSystem)
    seen.length = 0
    for (const q of this.order) {
      ball.set(q.mid, q.round)
      let is = q.always
      for (let i = 0; i < n && !is; i++) is = eyes[i].intersectsSphere(ball) && eyes[i].intersectsBox(q.box)
      if (is) seen.push(q)
    }
    for (const mesh of both) {
      const { _mergedDrawStarts: S, _mergedDrawCounts: N, near } = mesh
      let k = -1
      for (const q of seen) {
        const [from, count] = q[mesh.what]
        if (!count) continue
        if (k >= 0 && S[k] + N[k] === from) {
          N[k] += count
          near[k] = Math.min(near[k], q.away)
        } else {
          S[++k] = from
          N[k] = count
          near[k] = q.away
        }
      }
      mesh._mergedDrawCount = k + 1
      for (let i = 1; i <= k; i++) {
        const [a, b, c] = [S[i], N[i], near[i]]
        let j = i
        for (; j && near[j - 1] > c; j--) [S[j], N[j], near[j]] = [S[j - 1], N[j - 1], near[j - 1]]
        ;[S[j], N[j], near[j]] = [a, b, c]
      }
    }
  }

  // It is on the graphics card now. The other copy can go.
  forget() {
    this.data.array = this.floats = new Uint32Array(0)
    this.geometry.index.array = new Uint32Array(0)
  }
}
