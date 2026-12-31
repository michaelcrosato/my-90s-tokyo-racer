import * as THREE from 'three/webgpu'

// The same thing with fewer triangles, for when it is too far away to tell. Corners that lie closer together than `size` become one of them, as long as they
// belong to the same part and look the same way, and a triangle that has nothing left between its corners goes. No corner moves, and none is new: the answer
// is only another list of who is joined to whom, so both versions share all the rest.
//
// p, n, d, i: places, directions, the four numbers that say what a corner is made of and belongs to, and the triangles. from, to: only this stretch of them.
// lit: the materials that shine. One sees a tail-light from much further away than its size says, so it stays as it is, and with `next` so does whatever is
// within seven centimetres of it.
export const thin = (p, n, d, i, size, { from = 0, to = i.length, lit = null, next = false } = {}) => {
  const joined = new Map(), // where a corner has gone: the first one that was there
    first = new Map(),
    parts = new Map(),
    f = 1 / size
  let last = null,
    part = 0
  const lamps = new Set(),
    N = 1 / 0.07,
    box = (v, a, b, c) =>
      ((Math.floor(p[v * 3] * N) + a + 512) * 1024 + Math.floor(p[v * 3 + 1] * N) + b + 512) * 1024 + Math.floor(p[v * 3 + 2] * N) + c + 512
  if (lit)
    for (let v = 0; v < p.length / 3; v++)
      if (next && lit.has(d[v * 4]))
        for (let k = 0; k < 27; k++) lamps.add(box(v, (k % 3) - 1, (Math.floor(k / 3) % 3) - 1, Math.floor(k / 9) - 1))
  const go = (v) => {
    const had = joined.get(v)
    if (had !== undefined) return had
    if (lit && (lit.has(d[v * 4]) || lamps.has(box(v, 0, 0, 0)))) return (joined.set(v, v), v)
    const a = v * 4
    if (last === null || d[a] !== d[last] || d[a + 1] !== d[last + 1] || d[a + 2] !== d[last + 2] || d[a + 3] !== d[last + 3]) {
      const k = d[a] + ',' + d[a + 1] + ',' + d[a + 2] + ',' + d[a + 3]
      if (!parts.has(k)) parts.set(k, parts.size)
      part = parts.get(k)
      last = a
    }
    const x = v * 3,
      [u, w, q] = [Math.abs(n[x]), Math.abs(n[x + 1]), Math.abs(n[x + 2])],
      axis = u > w ? (u > q ? 0 : 2) : w > q ? 1 : 2,
      key =
        (((Math.floor(p[x] * f) + 2048) * 4096 + Math.floor(p[x + 1] * f) + 2048) * 4096 + Math.floor(p[x + 2] * f) + 2048) * 65536 +
        part * 8 +
        axis * 2 +
        (n[x + axis] < 0 ? 1 : 0)
    let one = first.get(key)
    if (one === undefined) first.set(key, (one = v))
    joined.set(v, one)
    return one
  }
  const out = []
  for (let k = from; k < to; k += 3) {
    const a = go(i[k]),
      b = go(i[k + 1]),
      c = go(i[k + 2])
    if (a !== b && b !== c && a !== c) out.push(a, b, c)
  }
  return out
}

// A thing and its thinner version in one buffer. Says where each of them lies: from which place in the list, and how long it is.
export const both = (g, size, how) => {
  const ix = g.index.array,
    { position: p, normal: n, dat: d } = g.attributes,
    less = thin(p.array, n.array, d.array, ix, size, how),
    all = new Uint32Array(ix.length + less.length)
  all.set(ix)
  all.set(less, ix.length)
  g.setIndex(new THREE.BufferAttribute(all, 1))
  return [
    [0, ix.length],
    [ix.length, less.length],
  ]
}
// A mesh that is drawn as several stretches of its list, each of them so many times. three.js has that for its "batched meshes", and this is all it asks of one.
export const stretches = (mesh, most) =>
  Object.assign(mesh, {
    isBatchedMesh: true,
    _colorsTexture: null,
    _multiDrawBytesPerElement: 1,
    _mergedDrawStarts: new Uint32Array(most),
    _mergedDrawCounts: new Uint32Array(most),
    _mergedDrawInstanceCounts: new Uint32Array(most).fill(1),
    _mergedDrawCount: 0,
  })
// list: [a stretch, how many times], one after the other. The first of the next one has the number after the last of this one.
export const draw = (mesh, list) => {
  let n = 0
  for (const [[from, long], times] of list) {
    if (!times) continue
    mesh._mergedDrawStarts[n] = from
    mesh._mergedDrawCounts[n] = long
    mesh._mergedDrawInstanceCounts[n++] = times
  }
  mesh._mergedDrawCount = n
}
