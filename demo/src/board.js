import * as THREE from 'three/webgpu'
import { buffer, renderGroup, mat4, int } from 'three/tsl'

// The numbers all shaders share: the time, the sun, the weather, and for every exposure where the camera is. They stand in one block, four to a row, that is
// sent once for a picture. Left to itself, three.js keeps them for each shader apart, and sends every one that has changed by itself: ninety little parcels for
// a picture, and in Safari each of them goes to another process first.
//
// spec: { name: what it is at first } for a single one, and { name: [what each is at first, how many] } for a row of them. In u they are as three.js has
// them (u.name.value, u.name.array[i]), and in n as the shaders see them: n.name, or n.name(i).
export class Board {
  constructor(spec) {
    this.u = {}
    this.n = {}
    this.jobs = []
    let rows = 0,
      loose = 4 // single numbers share a row: how far the last one is full
    const wide = (v) => (v.isMatrix4 ? 4 : 1),
      put = (at, v) => (typeof v === 'number' ? null : v.toArray(this.data, at)),
      node = (v, i) => {
        if (v.isMatrix4) return mat4(...[0, 1, 2, 3].map((k) => this.all.element(typeof i === 'number' ? i + k : i.add(k))))
        const q = this.all.element(i)
        return v.isVector2 ? q.xy : v.isVector3 ? q.xyz : q
      }
    const later = []
    for (const [name, first] of Object.entries(spec)) {
      if (Array.isArray(first)) {
        const [v, count] = first,
          from = rows,
          step = wide(v),
          single = typeof v === 'number',
          array = Array.from({ length: count }, () => (single ? v : v.clone()))
        rows += step * count
        this.u[name] = { array }
        this.jobs.push(() => {
          for (let i = 0; i < count; i++)
            if (single) this.data[(from + i) * 4] = array[i]
            else put((from + i * step) * 4, array[i])
        })
        later.push(() => {
          this.n[name] = (i) => {
            const at = typeof i === 'number' ? from + i * step : int(i).mul(step).add(from)
            return single ? this.all.element(at).x : node(v, at)
          }
        })
        continue
      }
      const u = (this.u[name] = { value: first })
      if (typeof first === 'number') {
        if (loose === 4) {
          loose = 0
          this.shared = rows++
        }
        const at = this.shared * 4 + loose,
          [row, k] = [this.shared, 'xyzw'[loose++]]
        this.jobs.push(() => (this.data[at] = u.value))
        later.push(() => (this.n[name] = this.all.element(row)[k]))
      } else {
        const at = rows
        rows += wide(first)
        this.jobs.push(() => put(at * 4, u.value))
        later.push(() => (this.n[name] = node(first, at)))
      }
    }
    this.data = new Float32Array(rows * 4)
    this.all = buffer(this.data, 'vec4', rows).setGroup(renderGroup)
    for (const f of later) f()
  }
  // before anything is drawn that asks for them
  fill() {
    for (const f of this.jobs) f()
  }
}
export const vec = (...a) => new THREE['Vector' + a.length](...a)
