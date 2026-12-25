// Draws the roads from above, from the same numbers the demo builds them from: node tools/map.mjs -> ../docs/map.svg
import { build } from 'esbuild'
import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url))
globalThis.self = globalThis
const r = await build({
  entryPoints: [root + 'src/roads.js'],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  write: false,
  logLevel: 'error',
})
fs.mkdirSync(root + '.build', { recursive: true })
const file = root + '.build/map.' + process.pid + '.mjs'
fs.writeFileSync(file, r.outputFiles[0].text)
const { makeRoads } = await import(pathToFileURL(file).href)
fs.unlinkSync(file)
const net = makeRoads(),
  X = (x) => ((x + 2500) / 5).toFixed(1),
  Y = (z) => ((z + 2820) / 5).toFixed(1),
  LOOK = {
    loop: ['#ffd27a', 'Inner Loop', 3300, 20, 6],
    bay: ['#6cc4ff', 'Bayshore', 1560, -14, 4, 'end'],
    towers: ['#ff7ac8', 'Shinjuku', 2150, 18, 4],
    link: ['#8affa0', 'Yokohane', 2700, 16, -6],
    park: ['#cfd3dc', 'Parking area', 430, -12, 5, 'end'],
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
for (const road of net.roads) {
  const [colour, name, s, dx, dy, anchor] = LOOK[road.name],
    [x, y] = at(road, s)
  out += `<path d="${path(road, 0, road.L)}${road.ring ? 'Z' : ''}" stroke="${colour}" stroke-width="${road.quiet ? 3 : 5}"/>`
  for (const [a, b] of road.tunnels) out += `<path d="${path(road, a, b)}" stroke="#12151d" stroke-width="2.4" stroke-dasharray="7 5"/>`
  // which way it goes
  for (let q = 420; q < road.L; q += 880) {
    const [ax, ay] = at(road, q),
      [bx, by] = at(road, q + 30)
    out += `<path d="M-7 -8L8 0L-7 8Z" transform="translate(${ax} ${ay}) rotate(${((Math.atan2(by - ay, bx - ax) * 180) / Math.PI).toFixed(0)})" fill="${colour}" stroke="#12151d" stroke-width="2.4"/>`
  }
  out += text(+x + dx, +y + dy, name, `fill="${colour}" font-size="19" font-weight="700"${anchor ? ` text-anchor="${anchor}"` : ''}`)
}
for (const [x, z, name, dx, dy, anchor] of [
  [-1430, 620, 'red tower', 0, 22, 'middle'],
  [-1985, -2590, 'big wheel', 0, -12, 'middle'],
  [-1847, -1450, 'the bridge', -16, 5, 'end'],
  [-1560, -2160, 'the quays', 0, 24, 'middle'],
  [-440, -1900, 'under the harbour', 40, -8, 'start'],
  [640, -2090, 'the works', -8, 26, 'middle'],
  [1430, 330, 'two towers in one', -14, 24, 'middle'],
])
  out +=
    `<circle cx="${X(x)}" cy="${Y(z)}" r="3.6" fill="#e9e6df" stroke="none"/>` +
    text(+X(x) + dx, +Y(z) + dy, name, `text-anchor="${anchor}"`)
// The circuit is an hour further north, so it has a corner to itself, and there it is drawn larger than the rest
{
  const r = net.circuit,
    mid = [r.px, r.pz].map((a) => (Math.min(...a) + Math.max(...a)) / 2),
    x = (i) => (808 + ((r.px[i] - mid[0]) * 1.7) / 5).toFixed(1),
    y = (i) => (-44 + ((r.pz[i] - mid[1]) * 1.7) / 5).toFixed(1)
  let d = ''
  for (let i = 0; i < r.n; i += 5) d += (d ? 'L' : 'M') + x(i) + ' ' + y(i)
  out += `<rect x="668" y="-182" width="280" height="262" rx="12" fill="#1a1f2b" stroke="#2c3445"/><path d="${d}Z" stroke="#b49cff" stroke-width="4"/>`
  out += `<path d="M${x(48)} ${+y(48) - 9}V${+y(48) + 9}" stroke="#e9e6df" stroke-width="3"/>`
  out += text(684, -154, 'Shiho Circuit', 'fill="#b49cff" font-size="19" font-weight="700"') + text(684, 66, 'an hour north, drawn larger')
}
fs.writeFileSync(
  root + '../docs/map.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-70 -200 1040 1000" font-family="Helvetica, Arial, sans-serif" font-size="14" role="img" aria-label="The four roads, the parking area and the circuit from above"><rect x="-70" y="-200" width="1040" height="1000" fill="#12151d"/><g fill="none" stroke-linecap="round" stroke-linejoin="round">${out.replace(/<text /g, '<text stroke="none" ').replace(/<text stroke="none" (?![^>]*fill=)/g, '<text stroke="none" fill="#cfcbc1" ')}</g></svg>\n`,
)
for (const road of [...net.roads, net.circuit]) console.log(road.name.padEnd(7), (road.L / 1000).toFixed(1), 'km')
