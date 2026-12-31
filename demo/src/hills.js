// The land west of the city: a plain with rice on it, a mountain with a pass, and a coast. How high it is at a place, before anybody has built
// a road there. x is metres to the east and z to the south, as everywhere, so all of this lies at x < -1700.
//
// The dice are whole numbers, because everybody who drives here with others has to get the same mountain.
const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const roll = (i, j, seed) => {
  let q = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1274126177)
  q = Math.imul(q ^ (q >>> 13), 1103515245)
  return ((q ^ (q >>> 16)) >>> 0) / 4294967296
}
// smooth bumps between 0 and 1, about `long` metres across. Each kind lies askew in its own way, or one would see the squares they are made on.
const askew = [] // (the cosine and the sine for each of the dice, because this is asked for a million times while the land is made)
export const bumps = (x, z, long, seed) => {
  const [C, S] = (askew[seed] ||= [Math.cos(seed * 1.9 + 0.5), Math.sin(seed * 1.9 + 0.5)]),
    c = C / long,
    s = S / long,
    X = x * c - z * s,
    Z = x * s + z * c,
    i = Math.floor(X),
    j = Math.floor(Z)
  let f = X - i,
    g = Z - j
  f = f * f * f * (f * (f * 6 - 15) + 10)
  g = g * g * g * (g * (g * 6 - 15) + 10)
  return (
    (roll(i, j, seed) * (1 - f) + roll(i + 1, j, seed) * f) * (1 - g) + (roll(i, j + 1, seed) * (1 - f) + roll(i + 1, j + 1, seed) * f) * g
  )
}
const hump = (x, z, cx, cz, wide, long) => Math.exp(-(((x - cx) / wide) ** 2 + ((z - cz) / long) ** 2))
export const SEA = -5

// where the water ends: the z of the shore
const coast = (x) =>
  -652 +
  34 * Math.sin(x / 390 + 1.1) +
  24 * Math.sin(x / 64 + 0.8 * Math.sin(x / 230)) * sm(-1900, -2300, x) -
  172 * Math.exp(-(((x + 4390) / 215) ** 4)) -
  70 * Math.exp(-(((x + 5560) / 260) ** 2))
// (the land is made row by row, so the same x comes again and again)
const asked = new Float64Array(4096).fill(NaN),
  known = new Float64Array(4096)
export const shore = (x) => {
  const k = Math.floor(x * 4) & 4095
  if (asked[k] !== x) {
    asked[k] = x
    known[k] = coast(x)
  }
  return known[k]
}

// Two mountains with a saddle between them, spurs that run down from both, and gullies between the spurs. rough: how much there is of those.
// Close to the road there is less of it, because that is where it was easy to build one.
export const TAME = 0.42
export const hills = (x, z, rough = 1) => {
  const inland = z - shore(x)
  let m = 600 * hump(x, z, -4760, 1830, 840, 720) + 405 * hump(x, z, -4360, 70, 560, 420) + 205 * hump(x, z, -4500, 900, 1180, 900)
  const k = sm(20, 210, m),
    // a gully is where two spurs meet, so it is sharp at the bottom
    spur = (long, seed) => Math.abs(bumps(x, z, long, seed) * 2 - 1)
  if (k) m += k * rough * (120 * (spur(520, 1) - 0.4) + 46 * (spur(230, 2) - 0.4) + 12 * (bumps(x, z, 84, 3) - 0.5))
  // the headland the coast road goes through, and hills behind the beach
  m += 62 * hump(x, z, -4390, -720, 190, 150) + 34 * hump(x, z, -5560, -560, 260, 120) + 26 * hump(x, z, -3050, -210, 420, 150)
  // the plain: flat, and a little higher the further one is from the sea and the city
  const plain = -3.6 + 7.4 * sm(-1750, -2350, x) + 5 * sm(-2350, -3100, x) + (bumps(x, z, 330, 5) - 0.5) * 3.2 * sm(-1900, -2500, x)
  let y = plain + Math.max(0, m - 5) * sm(-2350, -3000, x)
  // down to the shore, and on under the water: a beach, or rocks where there is a hill
  const beach = SEA - 3.2 + 7.6 * sm(-46, 44, inland)
  y = Math.min(y, beach + 1.35 * Math.max(0, inland - 16))
  return y
}
