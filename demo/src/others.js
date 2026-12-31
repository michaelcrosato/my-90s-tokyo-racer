import { by_hour } from './crowd.js'

// Who else is on the road: what they drive, how many of them there are at which hour, and whom one meets where.
//
// size: how big it is to everybody else (turns.js). close: how many of them are drawn in detail at once, near: up to how many metres away.
// plain: how many more there can be. wheel: how big, axle: how far from the middle, tail: how far back its lamps are. drive: how it sounds.
export const BODIES = {
  coupe: { size: 0, close: 4, near: 36, plain: 19, wheel: 0.31, axle: 1.3, tail: 2.35, drive: 'coupe' },
  sedan: { size: 1, close: 3, near: 24, plain: 63, wheel: 0.31, axle: 1.3, tail: 2.35, drive: 'saloon' },
  truck: { size: 2, close: 2, near: 24, plain: 21, wheel: 0.42, axle: 2.3, tail: 3.75, drive: 'lorry' },
  van: { size: 1, close: 2, near: 24, plain: 28, wheel: 0.32, axle: 1.25, tail: 2.38, drive: 'saloon' },
  estate: { size: 1, close: 2, near: 24, plain: 28, wheel: 0.3, axle: 1.28, tail: 2.28, drive: 'saloon' },
  light: { size: 1, close: 2, near: 24, plain: 28, wheel: 0.34, axle: 1.37, tail: 2.34, drive: 'lorry' },
  bus: { size: 3, close: 1, near: 32, plain: 6, wheel: 0.47, axle: 2.65, tail: 5.25, drive: 'lorry' },
}
// what something of a size is if nobody says more, and the other way round
const NAMES = ['coupe', 'sedan', 'truck', 'bus']
export const shape = (what) => (typeof what === 'string' ? { type: BODIES[what].size, body: what } : { type: what, body: NAMES[what] })

// How full the roads are, by the hour: 0 is the dead of night, when there are only those who can't sleep or have to work, and 1 is when all of
// them go to work or home. Until half past five it stays as it was before there were hours at all.
const FULL = [
  [0, 0.24],
  [1, 0.1],
  [2, 0],
  [5.5, 0],
  [6.5, 0.5],
  [7.5, 0.95],
  [9, 1],
  [10.5, 0.8],
  [13, 0.74],
  [16, 0.85],
  [17.5, 1],
  [19.5, 0.9],
  [21, 0.6],
  [22.5, 0.4],
  [24, 0.24],
]
export const full = (hour) => by_hour(FULL, hour)

const WHITE = [0.78, 0.78, 0.75],
  CREAM = [0.74, 0.7, 0.58],
  SILVER = [0.42, 0.43, 0.45],
  GREY = [0.2, 0.21, 0.22],
  BLACK = [0.04, 0.04, 0.05],
  NAVY = [0.03, 0.05, 0.16],
  SKY = [0.2, 0.4, 0.56],
  FOREST = [0.03, 0.1, 0.07],
  WINE = [0.24, 0.02, 0.04],
  JADE = [0.12, 0.34, 0.26],
  // the colours of four firms of taxis
  CABS = [
    [0.8, 0.55, 0.06],
    [0.1, 0.3, 0.16],
    [0.7, 0.12, 0.05],
    [0.12, 0.16, 0.42],
  ],
  // [body, kind, its colours, how fast it likes to go in metres a second and how much that varies, is its number plate a green one]
  CAST = {
    cab: ['sedan', 1, CABS, 25, 3, true],
    saloon: ['sedan', 2, [WHITE, WHITE, WHITE, SILVER, SILVER, BLACK, NAVY, FOREST, WINE], 24, 3],
    work: ['van', 1, [WHITE, WHITE, WHITE, CREAM, SKY], 23.5, 2.5],
    family: ['van', 2, [WHITE, SILVER, FOREST, WINE, NAVY], 23.5, 2.5],
    firm: ['estate', 1, [WHITE, WHITE, WHITE, SILVER], 24, 3],
    estate: ['estate', 2, [FOREST, SILVER, WINE, BLACK, WHITE, NAVY], 24, 3.5],
    surf: ['estate', 3, [WHITE, FOREST, NAVY, SILVER], 23.5, 2.5],
    load: ['light', 1, [SKY, WHITE, WHITE, JADE], 22, 2],
    bottles: ['light', 2, [WHITE, SKY], 22, 2],
    parcels: ['light', 3, [WHITE], 22.5, 2.5, true],
    lorry: ['truck', 1, [WHITE, SILVER, SKY, JADE], 21.5, 2, true],
    bus: ['bus', 1, [[0.62, 0.62, 0.58]], 21, 1.5, true],
    coach: ['bus', 2, [WHITE], 23, 1.5, true],
  },
  // and how many of a hundred are what
  WHO = {
    town: { cab: 30, saloon: 18, work: 13, family: 4, firm: 9, estate: 6, load: 3, bottles: 5, parcels: 6, bus: 6 },
    way: { cab: 9, saloon: 28, work: 13, family: 6, firm: 11, estate: 9, load: 5, bottles: 1, parcels: 7, lorry: 7, coach: 4 },
    hills: { saloon: 30, work: 9, family: 16, firm: 8, estate: 18, surf: 2, load: 13, parcels: 4 },
    // out of the side streets only what can turn round there
    cross: { cab: 34, saloon: 24, work: 14, family: 5, firm: 9, estate: 4, load: 3, bottles: 3, parcels: 4 },
    late: { cab: 72, saloon: 22, parcels: 6 },
    sea: { saloon: 22, work: 10, family: 14, firm: 7, estate: 15, surf: 20, load: 9, parcels: 3 },
  },
  MOST = { lorry: 8, bus: 3, coach: 3 } // so many at once

// Somebody new comes round the bend. `where` is one of the lists above, three numbers from 0 to 1 are the dice, and `have` says how many of a body
// there are already.
export const deal = (where, [a, b, c], have = () => 0) => {
  const list = Object.entries(WHO[where]),
    all = list.reduce((n, [, k]) => n + k, 0)
  let x = a * all,
    name = list.find(([, k]) => (x -= k) < 0)?.[0] || 'saloon'
  if (have(CAST[name][0]) >= (MOST[name] ?? 99)) name = 'saloon'
  const [body, kind, colours, own, more, green] = CAST[name],
    col = colours[Math.floor(b * colours.length)]
  return {
    ...shape(body),
    kind,
    col,
    own: own + more * c,
    // (white isn't metallic, and neither is what belongs to a firm)
    flake: col[0] > 0.6 || ['cab', 'load', 'bottles', 'work', 'bus'].includes(name) ? 0 : 1,
    plate: [Math.floor(c * 2.999) / 16, green ? 1 / 16 : 0],
    rim: body === 'light' || (body === 'van' && kind === 1) ? [0.3, 0.3, 0.3] : [0.42, 0.42, 0.44],
  }
}
