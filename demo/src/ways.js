// How people stand, sit and walk: numbers for the ten joints of the body in folk.js, worked out anew all the time, so that nobody ever
// stands quite still.
export const FOLK = 16, // so many at once
  FOLK_ROW = 92 // where they stand in the table
// what somebody may have on them, each a bit of one number
export const HAS = { smoke: 1, can: 2, umbrella: 4, video: 8, baton: 16, long: 32, cap: 64, crew: 128, torch: 256, board: 512 }
export const UP = 2.05 // how far the whole arm is bent when it holds an umbrella

// arms: how far forward, how far out, how much the elbow is bent, and how far the hand is turned in. legs: each thigh forward, each knee
// bent. lean, roll and twist are of everything above the hips.
const pose = (o) => ({
  lean: 0,
  roll: 0,
  twist: 0,
  look: [0, 0],
  L: [0.04, 0.06, 0.12, 0],
  R: [0.04, 0.06, 0.12, 0],
  legs: [0.02, 0.04, -0.02, 0.04],
  ...o,
})
const wave = (t, k, p = 0) => Math.sin(t * k + p),
  soft = (x) => {
    const t = Math.min(1, Math.max(0, x))
    return t * t * (3 - 2 * t)
  },
  mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
// t: the time of the night; k: a number of one's own, so that no two do the same at once
export const WAYS = {
  // weight on one leg, then on the other, hands in the pockets
  stand: (t, k) => {
    const s = soft(0.5 + 1.4 * wave(t, 0.21, k * 6)) - 0.5
    return pose({
      roll: s * 0.05,
      lean: 0.02 + 0.015 * wave(t, 0.7, k),
      twist: 0.08 * wave(t, 0.17, k * 9),
      L: [-0.2, 0.2, 0.58, 0.75],
      R: [-0.2, 0.2, 0.58, 0.75],
      legs: [0.05 + s * 0.1, 0.06 + Math.max(0, s) * 0.3, 0.05 - s * 0.1, 0.06 + Math.max(0, -s) * 0.3],
    })
  },
  // every now and then the hand goes to the mouth, and stays a moment
  smoke: (t, k) => {
    const q = (t * 0.105 + k) % 1,
      up = soft((q - 0.62) * 14) * (1 - soft((q - 0.84) * 14)),
      b = WAYS.stand(t, k)
    return { ...b, look: [0, -0.12 * up], R: mix([0.18, 0.1, 1.15, 0.25], [0.62, 0.16, 2.42, 0.52], up) }
  },
  can: (t, k) => {
    const q = (t * 0.083 + k) % 1,
      up = soft((q - 0.7) * 12) * (1 - soft((q - 0.86) * 12)),
      b = WAYS.stand(t, k)
    return { ...b, look: [0, -0.28 * up], R: mix([0.2, 0.08, 1.5, 0.35], [0.95, 0.2, 2.2, 0.5], up) }
  },
  // arms crossed, saying nothing about it
  arms: (t, k) => ({ ...WAYS.stand(t, k), L: [0.42, 0.1, 1.62, 1.12], R: [0.36, 0.1, 1.62, 1.18] }),
  // talks with both hands
  talk: (t, k) => {
    const a = 0.5 + 0.5 * wave(t, 2.3, k * 5) * wave(t, 0.61, k),
      b = 0.5 + 0.5 * wave(t, 1.9, k * 8 + 1) * wave(t, 0.47, k + 2)
    return { ...WAYS.stand(t, k), L: [0.25 + 0.45 * a, 0.18, 1.1 + 0.5 * b, 0.1], R: [0.3 + 0.5 * b, 0.2, 1.0 + 0.6 * a, 0.1] }
  },
  // bent over an engine, one hand on the edge
  engine: (t, k) =>
    pose({
      lean: 0.72 + 0.03 * wave(t, 0.4, k),
      twist: 0.12 * wave(t, 0.23, k),
      look: [0.1 * wave(t, 0.5, k), 0.12],
      L: [1.15, 0.22, 0.42, 0.1],
      R: [1.2 + 0.1 * wave(t, 1.7, k), 0.16, 0.55 + 0.1 * wave(t, 2.2, k), 0.2],
      legs: [0.02, 0.05, -0.16, 0.05],
    }),
  // down on their heels beside a wheel
  heels: (t, k) =>
    pose({
      lean: 0.42 + 0.02 * wave(t, 0.3, k),
      look: [0.12 * wave(t, 0.37, k), 0.05],
      L: [0.9, 0.16, 0.9, 0.3],
      R: [1.0 + 0.05 * wave(t, 0.9, k), 0.16, 0.75, 0.3],
      legs: [1.95, 2.45, 1.72, 2.3],
    }),
  // on a bench, or on a low wall
  sit: (t, k) =>
    pose({
      lean: 0.2 + 0.03 * wave(t, 0.19, k),
      look: [0.2 * wave(t, 0.23, k), 0.06],
      L: [0.62, 0.12, 0.7, 0.3],
      R: [0.62, 0.12, 0.7, 0.3],
      legs: [1.45, 1.5, 1.38, 1.42],
    }),
  phone: (t, k) => ({
    ...WAYS.stand(t, k),
    look: [0.1, 0.16],
    L: [0.55, 0.36, 2.5, 0.15],
    R: [0.25, 0.1, 1.2 + 0.1 * wave(t, 0.8, k), 0.4],
  }),
  video: (t, k) => ({ ...WAYS.stand(t, k), look: [0, 0.02], R: [1.28, 0.24, 1.72, 0.12], L: [0.95, 0.12, 1.75, 0.55] }),
  umbrella: (t, k) => ({ ...WAYS.stand(t, k), R: [0.2, 0.06, UP - 0.2, 0.0] }),
  // down to a car's window, with something for whoever sits there
  offer: (t, k) =>
    pose({
      lean: 1.0 + 0.03 * wave(t, 0.6, k),
      look: [0.06 * wave(t, 0.8, k), 0.55],
      L: [1.3, 0.14, 0.3, 0.2],
      R: [2.5 + 0.05 * wave(t, 1.1, k), 0.0, 0.1, 0.06],
      legs: [0.7, 1.3, 0.45, 1.15],
    }),
  // somebody they like the look of goes by: a fist in the air, and down again
  cheer: (t, k) => {
    const a = Math.max(0, wave(t, 5.2, k * 7))
    return { ...WAYS.stand(t, k), R: [2.5 + 0.3 * a, 0.18, 0.5 + 0.3 * a, 0], L: [0.5, 0.2, 1.4, 0.4] }
  },
  // thank you very much, and drive carefully
  bow: (t, k) => ({ ...WAYS.stand(t, k), lean: 0.62, look: [0, 0.25], L: [0.5, 0.02, 0.1, 0.05], R: [0.5, 0.02, 0.1, 0.05] }),
  // waves the traffic through with a stick that glows
  baton: (t, k) => ({ ...WAYS.stand(t, k), R: [1.15 + 0.62 * wave(t, 3.1, k), 0.32, 0.32, -0.1] }),
  walk: (t, k, step = t * 5.6) => {
    const s = Math.sin(step),
      c = Math.cos(step)
    return pose({
      lean: 0.05,
      twist: 0.09 * s,
      L: [-0.42 * s, 0.07, 0.28 + 0.16 * Math.max(0, -s), 0],
      R: [0.42 * s, 0.07, 0.28 + 0.16 * Math.max(0, s), 0],
      legs: [0.46 * s, 0.12 + 0.75 * Math.max(0, c) * (s < 0.6 ? 1 : 0.5), -0.46 * s, 0.12 + 0.75 * Math.max(0, -c) * (s > -0.6 ? 1 : 0.5)],
    })
  },
}
// how much lower the hips are than in somebody who stands straight, so that the feet are on the ground
export const drop = ([a, b, c, d]) => {
  const foot = (hip, knee) => 0.44 * Math.cos(hip) + 0.42 * Math.cos(hip - knee) + 0.06
  return 0.92 - Math.max(foot(a, b), foot(c, d))
}
