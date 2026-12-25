import { WATER } from './places.js'

// The road map in the car's book, drawn from the roads themselves. The signs on it can be pressed: then the tape is wound on until you
// are there.
export const PLACES = { loop: 560, bay: 1400, link: 1380, towers: 1900, park: 240, circuit: 2100 } // where one arrives, in metres along each road
const INK = { loop: '#c2541a', bay: '#1d5fa8', towers: '#7a3b96', link: '#2b7a4b', park: '#20202a' },
  // where its sign stands on the map, in metres like everything else
  SIGN = { loop: [-60, 40], bay: [-2560, -1150], link: [640, -2400], towers: [2300, 560], park: [-2860, -2300], circuit: [-420, -3600] },
  EDGE = [1150, 760, 1500, 200], // how much there is to see around the roads: left, right, above, below
  // the circuit lies an hour further north. It has a corner of the map to itself, where it is drawn larger: its middle, and how much
  INSET = [1730, -3370, 2],
  NS = 'http://www.w3.org/2000/svg',
  round = (v) => Math.round(v)
const shape = (name, o, to) => {
  const e = document.createElementNS(NS, name)
  for (const [k, v] of Object.entries(o)) e.setAttribute(k, v)
  to.append(e)
  return e
}

// net: the roads. here: where you are, S. sign(road) makes the button for one, or nothing.
export function chart(net, here, sign) {
  const roads = net.roads,
    X = roads.flatMap((r) => [Math.min(...r.px), Math.max(...r.px)]),
    Z = roads.flatMap((r) => [Math.min(...r.pz), Math.max(...r.pz)]),
    [x0, x1, z0, z1] = [Math.min(...X) - EDGE[0], Math.max(...X) + EDGE[1], Math.min(...Z) - EDGE[2], Math.max(...Z) + EDGE[3]],
    box = document.createElement('div'),
    svg = shape('svg', { viewBox: [x0, z0, x1 - x0, z1 - z0].map(round).join(' '), 'aria-hidden': 'true' }, box)
  box.className = 'chart'
  box.style.aspectRatio = `${round(x1 - x0)} / ${round(z1 - z0)}`
  // the harbour
  for (const [a, b, c, d] of WATER) shape('rect', { x: a, y: c, width: b - a, height: d - c, fill: '#c3d3da' }, svg)
  shape('rect', { x: -2196, y: -2450, width: 130, height: 330, fill: '#dcdfd4' }, svg) // the parking area has a piece of land of its own
  // what one steers by
  const wheel = shape('g', { stroke: '#8c8fa0', 'stroke-width': 14, fill: 'none', transform: 'translate(-1985 -2590)' }, svg)
  shape('circle', { r: 86 }, wheel)
  for (let a = 0; a < 6; a++) shape('path', { d: 'M-86 0H86', transform: `rotate(${a * 30})` }, wheel)
  shape(
    'path',
    { d: 'M-1490 700L-1430 420L-1370 700', stroke: '#b3261e', 'stroke-width': 22, fill: 'none', 'stroke-linejoin': 'round' },
    svg,
  )
  // Roads: a pale edge first, all of them, so that they cross each other cleanly. Under the ground they are dashed.
  const line = (r, from, to) => {
    const P = []
    for (let i = Math.max(0, Math.floor(from / 2)); i <= Math.min(r.n - 1, Math.ceil(to / 2)); i += 12)
      P.push(`${round(r.px[i])} ${round(r.pz[i])}`)
    return 'M' + P.join('L') + (r.ring && from <= 0 && to >= r.L ? 'Z' : '')
  }
  for (const r of roads) shape('path', { d: line(r, 0, r.L), stroke: '#f2f3ec', 'stroke-width': r.quiet ? 58 : 96, fill: 'none' }, svg)
  for (const r of roads) {
    const all = { stroke: INK[r.name], 'stroke-width': r.quiet ? 26 : 50, fill: 'none', 'stroke-linejoin': 'round' }
    let at = 0
    for (const [a, b] of [...r.tunnels, [r.L, r.L]]) {
      if (a > at) shape('path', { ...all, d: line(r, at, a) }, svg)
      if (b > a) shape('path', { ...all, d: line(r, a, b), 'stroke-dasharray': '46 34' }, svg)
      at = b
    }
  }
  // out of town, up to the circuit. The two strokes across the road say that there is more of it than is drawn.
  const track = net.circuit,
    mid = [track.px, track.pz].map((a) => (Math.min(...a) + Math.max(...a)) / 2),
    inset = (x, z) => [INSET[0] + (x - mid[0]) * INSET[2], INSET[1] + (z - mid[1]) * INSET[2]],
    way = { stroke: '#8c8fa0', 'stroke-width': 44, fill: 'none', 'stroke-linejoin': 'round' }
  shape('path', { ...way, d: 'M1500 -1080C1850 -1420 1990 -1900 1920 -2290M1880 -2440L1800 -2740' }, svg)
  shape('path', { ...way, 'stroke-width': 16, d: 'M1800 -2240L2040 -2340M1770 -2380L2010 -2480' }, svg)
  shape('rect', { x: 900, y: -3960, width: 1660, height: 1190, rx: 60, fill: '#e9ecdf', stroke: '#b9bfae', 'stroke-width': 14 }, svg)
  {
    const P = []
    for (let i = 0; i < track.n; i += 6) P.push(inset(track.px[i], track.pz[i]).map(round).join(' '))
    const d = 'M' + P.join('L') + 'Z'
    shape('path', { d, stroke: '#fff', 'stroke-width': 84, fill: 'none', 'stroke-linejoin': 'round' }, svg)
    shape('path', { d, stroke: '#4a3a78', 'stroke-width': 46, fill: 'none', 'stroke-linejoin': 'round' }, svg)
  }
  // you
  const r = net.road(here)
  if (roads.includes(r) || r === track) {
    let [x, , z] = net.pos(here, 0, 0)
    if (r === track) [x, z] = inset(x, z)
    shape('circle', { cx: round(x), cy: round(z), r: 78, fill: '#d3231a', stroke: '#fff', 'stroke-width': 30 }, svg)
  }
  for (const { name } of [...roads, track]) {
    const b = sign(name)
    if (!b) continue
    const [x, z] = SIGN[name],
      share = (a, from, to) => ((100 * (a - from)) / (to - from)).toFixed(1) + '%'
    b.style.left = `clamp(52px, ${share(x, x0, x1)}, calc(100% - 52px))` // a phone is narrow, and none of it may hang over the edge
    b.style.top = share(z, z0, z1)
    box.append(b)
  }
  return box
}
