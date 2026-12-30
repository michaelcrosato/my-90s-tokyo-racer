// Lets a road find its way over the mountain (src/hills.js), the way a surveyor with a level would: it follows the slope so that it climbs
// at a steady grade, and turns round in a hairpin when it has got too far to one side. Only after a change to the mountain: it writes
// src/pass.json, and with a file name it also draws a map. node tools/route.mjs [map.png]
import { hills as land, shore, SEA, TAME } from '../src/hills.js'
import fs from 'node:fs'

const STEP = 4,
  hills = (x, z) => land(x, z, TAME)
const grade = (x, z) => [(hills(x + 7, z) - hills(x - 7, z)) / 14, (hills(x, z + 7) - hills(x, z - 7)) / 14]
// from p to goal, climbing (or going down) by `steep`. edges(t): how far it may stray to the left and to the right, on its way from 0 to 1.
const find = (from, goal, steep, up, edges, side, heading) => {
  let p = [...from],
    since = 0
  const L = Math.hypot(goal[0] - from[0], goal[1] - from[1]),
    a = [(goal[0] - from[0]) / L, (goal[1] - from[1]) / L],
    w = [-a[1], a[0]],
    out = [p]
  let hd = heading ?? Math.atan2(a[1], a[0])
  for (let n = 0; n < 2400; n++) {
    const r = [goal[0] - p[0], goal[1] - p[1]],
      far = Math.hypot(...r)
    if (far < 45) break
    const q = [p[0] - from[0], p[1] - from[1]],
      t = (q[0] * a[0] + q[1] * a[1]) / L,
      off = q[0] * w[0] + q[1] * w[1],
      g = grade(...p),
      m = Math.hypot(...g) || 1e-6,
      up_hill = g.map((v) => (up ? v : -v) / m),
      [lo, hi] = edges(t)
    since += STEP
    if (since > 130 && ((side > 0 && off > hi) || (side < 0 && off < lo))) {
      side = -side
      since = 0
    }
    const need = Math.abs(hills(...goal) - hills(...p)) / far,
      share = Math.min(1, steep / m)
    let d
    if (share > 0.96 || (far < 380 && need < steep * 1.2)) d = r.map((v) => v / far)
    else {
      const th = Math.asin(share)
      let c = [-up_hill[1], up_hill[0]]
      if ((c[0] * w[0] + c[1] * w[1]) * side < 0) c = c.map((v) => -v)
      d = c.map((v, i) => v * Math.cos(th) + up_hill[i] * Math.sin(th))
    }
    let e = Math.atan2(d[1], d[0]) - hd
    e = ((((e + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI
    // round a hairpin one turns the way one is going: uphill, or down
    if (since < 90 && Math.abs(e) > 2) e = Math.sign(Math.cos(hd) * up_hill[1] - Math.sin(hd) * up_hill[0]) * Math.abs(e)
    const R = since < 90 ? 15 : 34
    hd += Math.min(STEP / R, Math.max(-STEP / R, e))
    p = [p[0] + STEP * Math.cos(hd), p[1] + STEP * Math.sin(hd)]
    out.push(p)
  }
  return out
}
export const SADDLE = [-4552, 664]
const up = find([-3010, 640], SADDLE, 0.074, true, (t) => [-250 + 90 * t, 210 - 40 * t], 1),
  last = up.at(-1),
  h = Math.atan2(last[1] - up.at(-4)[1], last[0] - up.at(-4)[0]),
  down = find(last, [-6080, -330], 0.072, false, () => [-300, 190], -1, h)
const every = (P, m) => {
  const o = [P[0]]
  for (const p of P) if (Math.hypot(p[0] - o.at(-1)[0], p[1] - o.at(-1)[1]) >= m) o.push(p)
  return o
}
const long = (P) => P.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - P[i][0], p[1] - P[i][1]), 0)
const pass = {}
for (const [name, P] of [
  ['up', up],
  ['down', down],
]) {
  pass[name] = every(P, 9.5).map((p) => p.map(Math.round))
  console.log(
    `${name}: ${Math.round(long(P))} m, from ${hills(...P[0]).toFixed(0)} to ${hills(...P.at(-1)).toFixed(0)} m, ${pass[name].length} points`,
  )
}
fs.writeFileSync(new URL('../src/pass.json', import.meta.url), JSON.stringify(pass) + '\n')

if (process.argv[2]) {
  const { createCanvas } = await import('@napi-rs/canvas')
  const x0 = -7300,
    x1 = -1500,
    z0 = -1500,
    z1 = 2600,
    k = 3.2,
    c = createCanvas((x1 - x0) / k, (z1 - z0) / k),
    g = c.getContext('2d'),
    im = g.createImageData(c.width, c.height)
  for (let j = 0; j < c.height; j++)
    for (let i = 0; i < c.width; i++) {
      const x = x0 + i * k,
        z = z0 + j * k,
        y = land(x, z),
        [a, b] = grade(x, z),
        light = Math.max(0.15, 0.72 - a * 0.5 - b * 0.5) * (Math.abs((y % 50) - 25) > 24 && y > 20 ? 0.75 : 1),
        q = y < SEA ? [40, 80 + (y - SEA) * 6, 120] : y < 9 ? [150, 150, 96] : [70 + y * 0.16, 104 + y * 0.09, 54 + y * 0.14]
      im.data.set([...q.map((v) => Math.min(255, v * (y < SEA ? 1 : light))), 255], (j * c.width + i) * 4)
    }
  g.putImageData(im, 0, 0)
  g.lineWidth = 3
  for (const [P, ink] of [
    [up, '#fff'],
    [down, '#ffe97a'],
  ]) {
    g.strokeStyle = ink
    g.beginPath()
    for (const [x, z] of P) g.lineTo((x - x0) / k, (z - z0) / k)
    g.stroke()
  }
  g.strokeStyle = '#f66'
  g.beginPath()
  for (let x = -6060; x < -2000; x += 20) g.lineTo((x - x0) / k, (shore(x) + 42 - z0) / k)
  g.stroke()
  fs.writeFileSync(process.argv[2], c.toBuffer('image/png'))
}
