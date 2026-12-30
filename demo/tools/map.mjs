// Draws the roads from above, from the same numbers the demo builds them from: node tools/map.mjs -> ../docs/map.svg
import { build } from 'esbuild'
import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url))
globalThis.self = globalThis
const r = await build({
  stdin: { contents: "export * from './roads.js'; export * from './hills.js'", resolveDir: root + 'src' },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  write: false,
  logLevel: 'error',
})
fs.mkdirSync(root + '.build', { recursive: true })
const file = root + '.build/map.' + process.pid + '.mjs'
fs.writeFileSync(file, r.outputFiles[0].text)
const { makeRoads, hills, shore } = await import(pathToFileURL(file).href)
fs.unlinkSync(file)
const net = makeRoads(),
  X = (x) => ((x + 2500) / 5).toFixed(1),
  Y = (z) => ((z + 2820) / 5).toFixed(1),
  LOOK = {
    loop: ['#ffd27a', 'Inner Loop', 4300, 26, 34],
    bay: ['#6cc4ff', 'Bayshore', 1560, -18, 8, 'end'],
    towers: ['#ff7ac8', 'Shinjuku', 2150, 22, 8],
    link: ['#8affa0', 'Yokohane', 2700, 20, -6],
    park: ['#cfd3dc', 'Parking area', 430, -16, 8, 'end'],
    hakone: ['#ff9d6c', 'Hakone Pass', 8820, -22, 8, 'end'],
    shonan: ['#7fe3e0', 'Shonan Coast', 2300, 0, 40, 'middle'],
    street: ['#ffffff', 'Shibuya', 1500, 0, 36, 'middle'],
  },
  at = (road, s) => {
    const { p } = net.place(road, s)
    return [X(p[0]), Y(p[2])]
  },
  path = (road, a, b) => {
    let d = ''
    for (let s = a; s <= b; s += 20) d += (d ? 'L' : 'M') + at(road, s).join(' ')
    return d
  },
  text = (x, y, s, o = '') => `<text x="${x}" y="${y}" ${o}>${s}</text>`
let out = ''
// The land in the west: the sea and the beach, and a line for every fifty metres the mountains rise
{
  let d = ''
  for (let x = -6500; x <= -1700; x += 60) d += (d ? 'L' : 'M') + X(x) + ' ' + Y(shore(x))
  out += `<path d="${d}V-200H${X(-6500)}Z" fill="url(#sea)"/><path d="${d}" stroke="url(#shore)" stroke-width="2"/>`
  const N = 70,
    cut = (a, b, h) => (h - a) / (b - a)
  for (let h = 50; h <= 300; h += 50) {
    let lines = ''
    for (let x = -6500; x < -1900; x += N)
      for (let z = -500; z < 1300; z += N) {
        const q = [hills(x, z), hills(x + N, z), hills(x + N, z + N), hills(x, z + N)],
          on = []
        if (q[0] > h !== q[1] > h) on.push([x + N * cut(q[0], q[1], h), z])
        if (q[1] > h !== q[2] > h) on.push([x + N, z + N * cut(q[1], q[2], h)])
        if (q[3] > h !== q[2] > h) on.push([x + N * cut(q[3], q[2], h), z + N])
        if (q[0] > h !== q[3] > h) on.push([x, z + N * cut(q[0], q[3], h)])
        for (let i = 0; i + 1 < on.length; i += 2)
          lines += on
            .slice(i, i + 2)
            .map(([a, b], k) => 'ML'[k] + (+X(a)).toFixed(0) + ' ' + (+Y(b)).toFixed(0))
            .join('')
      }
    out += `<path d="${lines}" stroke="#2b3547" stroke-width="1.6"/>`
  }
}
for (const road of net.roads) {
  const [colour, name, s, dx, dy, anchor] = LOOK[road.name],
    [x, y] = at(road, s)
  out += `<path d="${path(road, 0, road.L)}${road.ring ? 'Z' : ''}" stroke="${colour}" stroke-width="${road.quiet || road.narrow ? 4 : 6}"/>`
  for (const [a, b] of road.tunnels) out += `<path d="${path(road, a, b)}" stroke="#12151d" stroke-width="2.4" stroke-dasharray="7 5"/>`
  // which way it goes
  for (let q = 420; q < road.L; q += 880) {
    const [ax, ay] = at(road, q),
      [bx, by] = at(road, q + 30)
    out += `<path d="M-7 -8L8 0L-7 8Z" transform="translate(${ax} ${ay}) rotate(${((Math.atan2(by - ay, bx - ax) * 180) / Math.PI).toFixed(0)})" fill="${colour}" stroke="#12151d" stroke-width="2.4"/>`
  }
  out += text(+x + dx, +y + dy, name, `fill="${colour}" font-size="26" font-weight="700"${anchor ? ` text-anchor="${anchor}"` : ''}`)
}
const mark = (p, name, dx, dy, anchor) =>
  (out +=
    `<circle cx="${X(p[0])}" cy="${Y(p[2])}" r="4.6" fill="#e9e6df" stroke="none"/>` +
    text(+X(p[0]) + dx, +Y(p[2]) + dy, name, `text-anchor="${anchor}"`))
for (const [x, z, name, dx, dy, anchor] of [
  [-1430, 620, 'red tower', 0, 28, 'middle'],
  [-1985, -2590, 'big wheel', 0, -14, 'middle'],
  [-1847, -1450, 'the bridge', 18, 6, 'start'],
  [-1560, -2160, 'the quays', 0, 30, 'middle'],
  [-440, -1900, 'under the harbour', -16, 22, 'end'],
  [640, -2090, 'the works', -8, 30, 'middle'],
  [1430, 330, 'the twin tower', 0, 32, 'middle'],
])
  mark([x, 0, z], name, dx, dy, anchor)
{
  const by = (name) => net.roads.find((q) => q.name === name),
    st = by('street')
  mark(net.place(st, st.city.cross).p, 'the big crossing', 0, -14, 'middle')
  mark(net.place(by('hakone'), 5912).p, 'the top, 300 m', 0, 34, 'middle')
  mark(net.place(by('hakone'), 1500).p, 'out of town', 12, 30, 'start')
  mark(net.place(by('shonan'), 1032).p, 'above the beach', 0, 34, 'middle')
  out += text(X(-4300), 330, 'the sea', 'font-style="italic" fill="#5d7391" font-size="26" text-anchor="middle"')
}
// The circuit is an hour further north, so it has a corner to itself, and there it is drawn larger than the rest
{
  const r = net.circuit,
    mid = [r.px, r.pz].map((a) => (Math.min(...a) + Math.max(...a)) / 2),
    x = (i) => (864 + ((r.px[i] - mid[0]) * 1.7) / 5).toFixed(1),
    y = (i) => (-44 + ((r.pz[i] - mid[1]) * 1.7) / 5).toFixed(1)
  let d = ''
  for (let i = 0; i < r.n; i += 5) d += (d ? 'L' : 'M') + x(i) + ' ' + y(i)
  out += `<rect x="724" y="-182" width="280" height="262" rx="12" fill="#1a1f2b" stroke="#2c3445"/><path d="${d}Z" stroke="#b49cff" stroke-width="4"/>`
  out += `<path d="M${x(48)} ${+y(48) - 9}V${+y(48) + 9}" stroke="#e9e6df" stroke-width="3"/>`
  out += text(740, -150, 'Shiho Circuit', 'fill="#b49cff" font-size="26" font-weight="700"') + text(740, 66, 'an hour north, drawn larger')
}
fs.writeFileSync(
  root + '../docs/map.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-800 -200 1830 1010" font-family="Helvetica, Arial, sans-serif" font-size="20" role="img" aria-label="All the roads from above: the four expressways, the street through Shibuya and the parking area in the east, the pass and the coast in the west, and the circuit"><defs>${[
    ['sea', '#18243a'],
    ['shore', '#4a5d78'],
  ]
    .map(
      ([id, c]) =>
        `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="-420" x2="150"><stop stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient>`,
    )
    .join(
      '',
    )}</defs><rect x="-800" y="-200" width="1830" height="1010" fill="#12151d"/><g fill="none" stroke-linecap="round" stroke-linejoin="round">${out.replace(/<text /g, '<text stroke="none" ').replace(/<text stroke="none" (?![^>]*fill=)/g, '<text stroke="none" fill="#cfcbc1" ')}</g></svg>\n`,
)
for (const road of [...net.roads, net.circuit]) console.log(road.name.padEnd(7), (road.L / 1000).toFixed(1), 'km')
