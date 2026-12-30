// The steering wheel, in its own space: x to the right, y up, z towards the driver, its middle at 0. A rim in black leather, sewn along its
// inner side; three spokes of blackened aluminium with a slot in each; a flange with six bolts, and a horn button in it. Behind it, not
// turning along, the cover of the column with a stalk on each side.
//
// limbs.js turns it and puts it in the car. Every point remembers where on the wheel it is (in the place of a colour), for its leather.
export const HUB = [0.37, 0.835, -0.3],
  TILT = 0.42,
  RIM = 0.178,
  SECTION = [0.0142, 0.0152], // half as thick as the rim is: across the wheel, and along its axis
  SPOKES = [0.12, Math.PI - 0.12, -Math.PI / 2],
  // and the other thing one drives with, in the space of the car: half as wide as the knob of the gear lever is, and where it stands
  KNOB = 0.023,
  STICK = { foot: [0, 0.55, -0.2], knob: [0.004, 0.705, -0.216] }
const LEATHER = 105,
  METAL = 106,
  PLASTIC = 107,
  TURNS = 0,
  STAYS = 5
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  lerp = (a, b, t) => a + (b - a) * t,
  soft = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  },
  unit = (a) => {
    const l = Math.hypot(...a) || 1
    return a.map((v) => v / l)
  }

// g: the heap of triangles it goes into (world.js)
export function wheel(g) {
  const vert = (p, n, mat, part, ao = 1) => g.vert(p, n, [0, 0], [mat, part, 0, 0], p, ao),
    // rows of points with their normals, joined to a skin
    net = (rows, mat, part = TURNS) => {
      const at = rows.map((r) => r.map(([p, n, ao]) => vert(p, n, mat, part, ao)))
      for (let i = 0; i + 1 < at.length; i++)
        for (let j = 0; j + 1 < at[i].length; j++)
          g.i.push(at[i][j], at[i][j + 1], at[i + 1][j + 1], at[i][j], at[i + 1][j + 1], at[i + 1][j])
    }
  // ---- the rim
  const [a, b] = SECTION
  net(
    Array.from({ length: 133 }, (_, i) =>
      Array.from({ length: 21 }, (_, j) => {
        const t = (i / 132) * Math.PI * 2 - Math.PI, // the sheet ends where the seam of its angle does, on the left
          s = (j / 20) * Math.PI * 2 - Math.PI, // and on its inner side
          d = RIM + Math.cos(s) * a,
          n = unit([Math.cos(s) / a, Math.sin(s) / b])
        return [
          [Math.cos(t) * d, Math.sin(t) * d, Math.sin(s) * b],
          [Math.cos(t) * n[0], Math.sin(t) * n[0], n[1]],
        ]
      }),
    ),
    LEATHER,
  )
  // ---- anything round: a line of [how far out, how high], each bit of it lit by itself unless two of them hardly differ
  const spun = (line, mat, part = TURNS, n = 48, c = [0, 0], ao = 1) => {
    const slope = line.slice(1).map((q, i) => unit([q[1] - line[i][1], line[i][0] - q[0]]))
    for (let i = 0; i + 1 < line.length; i++) {
      const near = (k) => (k < 0 || k >= slope.length || slope[k][0] * slope[i][0] + slope[k][1] * slope[i][1] < 0.8 ? slope[i] : slope[k]),
        ends = [near(i - 1), near(i + 1)].map((o) => unit([slope[i][0] + o[0], slope[i][1] + o[1]]))
      net(
        [0, 1].map((e) =>
          Array.from({ length: n + 1 }, (_, j) => {
            const t = (j / n) * Math.PI * 2,
              [r, z] = line[i + e]
            return [
              [c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r, z],
              [Math.cos(t) * -ends[e][0], Math.sin(t) * -ends[e][0], -ends[e][1]],
              ao,
            ]
          }),
        ),
        mat,
        part,
      )
    }
  }
  // ---- the spokes: a flat bar each, pressed in one piece with the flange, that comes forward to the rim
  const far = RIM - a * 0.72,
    high = (r) => -0.036 + 0.0345 * soft(0.05, 0.162, r),
    wide = (r) => lerp(0.0265, 0.0128, soft(0.03, 0.15, r)) + 0.0085 * soft(0.142, far, r) ** 2,
    slot = (r) =>
      r <= 0.068 || r >= 0.142 ? 0 : (0.0066 - 0.0022 * soft(0.068, 0.142, r)) * Math.sqrt(1 - (2 * ((r - 0.068) / 0.074) - 1) ** 6),
    THICK = 0.0032,
    EDGE = 0.0007
  for (const t of SPOKES) {
    const c = Math.cos(t),
      s = Math.sin(t),
      to = (r, x, z) => [c * r - s * x, s * r + c * x, z],
      steps = [
        0.03,
        0.04,
        0.05,
        0.058,
        0.066,
        0.068,
        0.0695,
        0.072,
        0.077,
        0.085,
        0.094,
        0.105,
        0.116,
        0.125,
        0.133,
        0.138,
        0.1405,
        0.142,
        0.144,
        0.15,
        0.156,
        0.162,
        far,
      ],
      rise = (r) => (high(r + 0.001) - high(r - 0.001)) / 0.002
    for (const side of [-1, 1]) {
      const strip = (from, to_, nx, nz) =>
        net(
          steps.map((r) => {
            const m = rise(r)
            return [from, to_].map((f) => {
              const [x, dz] = f(r)
              return [to(r, x * side, high(r) + dz), unit(to(-m * nz, nx * side, nz)), 0.92]
            })
          }),
          METAL,
        )
      strip(
        (r) => [slot(r) + EDGE, 0],
        (r) => [wide(r) - EDGE, 0],
        0,
        1,
      ) // its face
      strip(
        (r) => [wide(r) - EDGE, 0],
        (r) => [wide(r), -EDGE],
        0.7,
        0.7,
      ) // the broken edge, which is what catches the light
      strip(
        (r) => [wide(r), -EDGE],
        (r) => [wide(r), -THICK],
        1,
        0,
      )
      strip(
        (r) => [wide(r), -THICK],
        (r) => [slot(r), -THICK],
        0,
        -1,
      )
      strip(
        (r) => [slot(r) + EDGE, 0],
        (r) => [slot(r), -EDGE],
        -0.7,
        0.7,
      )
      strip(
        (r) => [slot(r), -EDGE],
        (r) => [slot(r), -THICK],
        -1,
        0,
      )
    }
  }
  // ---- the flange, its bolts, and the button
  spun(
    [
      [0.0285, -0.0352],
      [0.0452, -0.0352],
      [0.0462, -0.0362],
      [0.0462, -0.041],
      [0.0452, -0.042],
      [0.03, -0.042],
    ],
    METAL,
  )
  for (let i = 0; i < 6; i++) {
    const t = ((i + 0.5) / 6) * Math.PI * 2,
      at = [Math.cos(t) * 0.0372, Math.sin(t) * 0.0372]
    spun(
      [
        [0.0001, -0.0343],
        [0.0016, -0.0343],
        [0.0017, -0.0326],
        [0.003, -0.0326],
        [0.0035, -0.0331],
        [0.0035, -0.0353],
      ],
      METAL,
      TURNS,
      12,
      at,
    )
  }
  const dome = (k) => [0.0225 * Math.sin((k * Math.PI) / 2), -0.0262 - 0.0032 * (1 - Math.cos((k * Math.PI) / 2))]
  spun(
    [0, 0.12, 0.28, 0.45, 0.62, 0.8, 1]
      .map((k) => (k ? dome(k) : [0.0001, -0.0262]))
      .concat([
        [0.0231, -0.0302],
        [0.0233, -0.0316],
      ]),
    PLASTIC,
    TURNS,
    48,
  )
  spun(
    [
      [0.0233, -0.0316],
      [0.0238, -0.0306],
      [0.0268, -0.0306],
      [0.0282, -0.032],
      [0.0287, -0.0354],
    ],
    PLASTIC,
  )
  // what it is screwed to: a boss in a leather boot
  spun(
    [
      [0.0425, -0.042],
      [0.043, -0.05],
      [0.0405, -0.054],
      [0.0445, -0.058],
      [0.042, -0.0625],
      [0.047, -0.067],
      [0.047, -0.083],
    ],
    PLASTIC,
    TURNS,
    48,
    [0, 0],
    0.7,
  )
  // ---- the cover of the column, which stays where it is: rounded off, a little higher than wide
  const ring = (w, h, y, z, n = 32) =>
      Array.from({ length: n + 1 }, (_, j) => {
        const t = (j / n) * Math.PI * 2,
          c = Math.cos(t),
          s = Math.sin(t),
          p = 0.55
        return [[Math.sign(c) * Math.abs(c) ** p * w, y + Math.sign(s) * Math.abs(s) ** p * h, z], unit([c / w, s / h, 0]), 0.8]
      }),
    cover = [
      [0.02, 0.02, 0, -0.081],
      [0.048, 0.043, -0.004, -0.0812],
      [0.0535, 0.0485, -0.004, -0.086],
      [0.055, 0.051, -0.004, -0.12],
      [0.056, 0.054, -0.004, -0.27],
    ].map((q) => ring(...q))
  for (const [i, k] of [
    [0, 1],
    [1, 0.7],
  ])
    cover[i].forEach((q) => (q[1] = unit([q[1][0] * (1 - k), q[1][1] * (1 - k), k])))
  net(cover.slice(0, 2), PLASTIC, STAYS)
  net(cover.slice(1), PLASTIC, STAYS)
  // a stalk on each side, thicker where the fingers find it
  for (const side of [-1, 1]) {
    const from = [side * 0.05, 0.012, -0.099],
      end = [side * 0.138, 0.034, -0.084],
      d = unit(end.map((v, k) => v - from[k])),
      u = unit([-d[1] * d[0], 1 - d[1] * d[1], -d[1] * d[2]]),
      w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]],
      l = Math.hypot(...end.map((v, k) => v - from[k]))
    net(
      [
        [0, 0.0045, 0],
        [0.55, 0.0042, 0],
        [0.6, 0.0062, -0.3],
        [0.68, 0.0068, 0],
        [0.955, 0.0064, 0.1],
        [0.985, 0.0053, 0.7],
        [1, 0.0001, 1],
      ].map(([t, r, k]) =>
        Array.from({ length: 15 }, (_, j) => {
          const q = (j / 14) * Math.PI * 2,
            o = [0, 1, 2].map((m) => u[m] * Math.cos(q) + w[m] * Math.sin(q) * 0.8)
          return [from.map((v, m) => v + d[m] * l * t + o[m] * r), unit(o.map((v, m) => v * (1 - Math.abs(k)) + d[m] * k)), 0.8]
        }),
      ),
      PLASTIC,
      STAYS,
    )
  }
  return g
}
