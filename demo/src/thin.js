// The same thing with fewer triangles, for when it is too far away to tell. Corners that lie closer together than `size` become one of them, as long as they
// are of the same material and look the same way, and a triangle that has nothing left between its corners goes. No corner moves, so nothing is new but the
// list of who is joined to whom: both versions share all the rest.
export const thin = (g, size, own = () => 0) => {
  const ix = g.index.array,
    p = g.attributes.position.array,
    N = g.attributes.normal.array,
    d = g.attributes.dat.array,
    n = p.length / 3,
    to = new Uint32Array(n),
    cells = new Map(),
    f = 1 / size
  for (let i = 0; i < n; i++) {
    const x = Math.floor(p[i * 3] * f) + 2048,
      y = Math.floor(p[i * 3 + 1] * f) + 2048,
      z = Math.floor(p[i * 3 + 2] * f) + 2048,
      // which way it looks: along which axis most of all, and to which side
      a = Math.abs(N[i * 3]),
      b = Math.abs(N[i * 3 + 1]),
      c = Math.abs(N[i * 3 + 2]),
      k = a > b ? (a > c ? 0 : 2) : b > c ? 1 : 2,
      key = ((((x * 4096 + y) * 4096 + z) * 8 + k * 2 + (N[i * 3 + k] < 0 ? 1 : 0)) * 128 + (d[i * 4] & 127)) + own(i) / 64
    const had = cells.get(key)
    if (had === undefined) {
      cells.set(key, i)
      to[i] = i
    } else to[i] = had
  }
  const out = [],
    seen = new Set()
  for (let i = 0; i < ix.length; i += 3) {
    const a = to[ix[i]],
      b = to[ix[i + 1]],
      c = to[ix[i + 2]]
    if (a === b || b === c || a === c) continue
    // (two that have become the same one)
    const lo = Math.min(a, b, c),
      hi = Math.max(a, b, c),
      key = (lo * n + hi) * 2 + ((a === lo ? b < c : b === lo ? c < a : a < b) ? 1 : 0)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(a, b, c)
  }
  return new Uint32Array(out)
}
