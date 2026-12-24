import * as THREE from 'three/webgpu'

// The expressway: a closed loop of about 6 km with sweepers, S-bends and two dips into tunnels.
export const DS = 2
const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const mod = (a, n) => ((a % n) + n) % n

export function makePath() {
  const k = [1.0, 1.16, 0.98, 1.08, 0.86, 0.98, 1.2, 1.1, 0.88, 1.0, 1.12, 0.9, 0.94, 1.16, 1.0, 0.9]
  const pts = k.map((m, i) => {
    const a = (i / k.length) * Math.PI * 2
    return new THREE.Vector3(Math.cos(a) * 1010 * m, 0, Math.sin(a) * 760 * m)
  })
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal')
  curve.arcLengthDivisions = 4000
  const len0 = curve.getLength(),
    n = Math.round(len0 / DS)
  let P = curve.getSpacedPoints(n).slice(0, n)
  for (let it = 0; it < 260; it++) {
    const Q = P.map((p, i) => {
      const a = P[(i + n - 1) % n],
        b = P[(i + 1) % n]
      return new THREE.Vector3((a.x + b.x + 2 * p.x) / 4, 0, (a.z + b.z + 2 * p.z) / 4)
    })
    P = Q
  }
  const L = n * DS
  const tunnels = [
    [1240, 2120],
    [3980, 4520],
  ]
  const inTunnel = (s) => {
    s = mod(s, L)
    return tunnels.some(([a, b]) => s >= a && s < b)
  }
  const height = (s) => {
    let y = 11 + 1.6 * Math.sin((s / L) * Math.PI * 6)
    for (const [a, b] of tunnels) y += (-8.5 - y) * sm(a - 330, a - 20, s) * (1 - sm(b + 20, b + 330, s))
    return y
  }
  const px = new Float32Array(n),
    py = new Float32Array(n),
    pz = new Float32Array(n),
    tx = new Float32Array(n),
    ty = new Float32Array(n),
    tz = new Float32Array(n),
    kap = new Float32Array(n),
    bank = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    px[i] = P[i].x
    pz[i] = P[i].z
    py[i] = height(i * DS)
  }
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n,
      b = (i + 1) % n,
      dx = px[b] - px[a],
      dy = py[b] - py[a],
      dz = pz[b] - pz[a],
      l = Math.hypot(dx, dy, dz)
    tx[i] = dx / l
    ty[i] = dy / l
    tz[i] = dz / l
  }
  for (let i = 0; i < n; i++) {
    const a = (i + n - 2) % n,
      b = (i + 2) % n
    const h0 = Math.atan2(tx[a], -tz[a]),
      h1 = Math.atan2(tx[b], -tz[b])
    let d = h1 - h0
    if (d > Math.PI) d -= 2 * Math.PI
    if (d < -Math.PI) d += 2 * Math.PI
    kap[i] = d / (4 * DS)
  } // + is a right turn
  for (let it = 0; it < 12; it++) {
    const q = kap.slice()
    for (let i = 0; i < n; i++) kap[i] = (q[(i + n - 1) % n] + 2 * q[i] + q[(i + 1) % n]) / 4
  }
  for (let i = 0; i < n; i++) bank[i] = Math.max(-0.07, Math.min(0.07, kap[i] * 16))
  const at = (s, out = {}) => {
    s = mod(s, L)
    const f = s / DS,
      i = Math.floor(f) % n,
      j = (i + 1) % n,
      w = f - Math.floor(f),
      m = (a) => a[i] + (a[j] - a[i]) * w
    const x = m(px),
      y = m(py),
      z = m(pz)
    let a = m(tx),
      b = m(ty),
      c = m(tz)
    const l = Math.hypot(a, b, c)
    a /= l
    b /= l
    c /= l
    const rl = Math.hypot(a, c),
      rx = -c / rl,
      rz = a / rl,
      bk = m(bank),
      cb = Math.cos(bk),
      sb = Math.sin(bk)
    // up = right x forward
    const ux = 0 * c - rz * b,
      uy = rz * a - rx * c,
      uz = rx * b - 0 * a
    out.p = [x, y, z]
    out.t = [a, b, c]
    out.r = [rx * cb - ux * sb, -uy * sb, rz * cb - uz * sb]
    out.u = [ux * cb + rx * sb, uy * cb, uz * cb + rz * sb]
    out.k = m(kap)
    return out
  }
  const pos = (s, x, y, f = at(s)) => [f.p[0] + f.r[0] * x + f.u[0] * y, f.p[1] + f.r[1] * x + f.u[1] * y, f.p[2] + f.r[2] * x + f.u[2] * y]
  return { L, n, at, pos, px, py, pz, kap, tunnels, inTunnel }
}
