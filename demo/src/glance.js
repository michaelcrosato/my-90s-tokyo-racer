import { sunAt, towards } from './sky.js'

// Where whoever films looks while the car drives itself. For a few seconds they turn away from the road: to something in the car, out of the side window, to
// somebody they pass, or to what stands on the horizon. Then it is the road again for a good while. What has been in the picture isn't filmed again for five
// minutes (the owner, 2026-12-31: it used to be the speedometer nearly twice a minute), and those are minutes in front of the screen: while the tape is wound on, the
// night goes by much faster.
export const AGAIN = 300,
  ROAD = [30, 20] // seconds of road in between: at least, and at most so many more

const DEG = 180 / Math.PI,
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  // where the camera has to point for something x to the right, y up and z behind it, and how far off that is
  aim = ([x, y, z], zoom) => [Math.atan2(x, -z), Math.atan2(y, Math.hypot(x, z)), zoom, Math.hypot(x, y, z)],
  // so close that something of that size fills a good part of the picture
  close = (size, far, least = 18, most = 48) => clamp(2 * Math.atan(size / far) * DEG, least, most)

// something in the car: its place (x to the right, y up, z to the back, in metres), and how closely one looks at it
const thing = (at, zoom, more = {}) => ({
  long: 3.8,
  aim: (S, { base }) =>
    aim(
      at.map((v, i) => v - base[i]),
      zoom,
    ),
  ...more,
})

// something in the world, seen from the car
const seen = ({ base, f }, p) => {
    const q = p.map((v, i) => v - f.p[i]),
      on = (a) => q[0] * a[0] + q[1] * a[1] + q[2] * a[2]
    return [on(f.r) - base[0], on(f.u) - base[1], -on(f.f) - base[2]]
  },
  // is that in front of the windows, on the left or ahead? On the right somebody sits in the way.
  clear = ([x, , z]) => {
    const a = Math.atan2(x, -z)
    return a > -1.1 && a < 0.55
  },
  // What one sees of the world depends on where one is. from: on which roads, from where to where, nothing stands in front of it (tools/glance.mjs looks).
  there = (S, from) => {
    const r = S.net.road(S.me.s),
      s = S.me.s - r.from
    return from.find(([name, a, b]) => name === r.name && s > a && s < b - S.me.v * 4)
  },
  far = { rare: true, slow: true, long: 5 },
  sight = (p, size, from) => ({
    ...far,
    p,
    from,
    when: (S, at) => there(S, from) && clear(seen(at, p)),
    aim: (S, at) => {
      const q = seen(at, p)
      return aim(q, close(size, Math.hypot(...q)))
    },
  }),
  // and what is too far off to have a place, only a direction
  sky = (way, zoom, from, when) => {
    const at5 = (S, at) =>
      seen(
        at,
        way(S).map((v, i) => at.f.p[i] + v * 5000),
      )
    return {
      ...far,
      way,
      from,
      when: (S, at) => {
        const q = there(S, from)
        return q && S.weather.lid < 0.4 && when(S, q) && clear(at5(S, at))
      },
      aim: (S, at) => aim(at5(S, at), zoom),
    }
  }

// Somebody else on the road, on your side. near: is it one of those, so many metres ahead and so many to the right?
const others = (S, near) => {
    let best = null
    for (const c of S.cars) {
      if (c === S.me || c.off || c.dir < 0) continue
      const [ds, dd] = S.net.between(S.me.s, S.me.d, c.s, c.d, 60)
      if (near(c, ds, dd) && (!best || ds < best.ds)) best = { c, ds }
    }
    return best?.c || null
  },
  car = (near, size) => ({
    ...far,
    long: 4.6,
    when: (S) => others(S, near),
    aim: (S, { base, P }, c) => {
      const [x, y, z] = P(c.s, c.d, 0.8),
        q = [x - base[0], y - base[1], z - base[2]],
        [a, b, zoom, foc] = aim(q, close(size, Math.hypot(...q), 20, 52))
      return [clamp(a, -1.25, 0.5), clamp(b, -0.3, 0.2), zoom, foc]
    },
  })

const open = (S) => !S.net.inTunnel(S.me.s) && !S.net.inTunnel(S.net.go(S.me.s, S.me.v * 5)),
  // is there light enough in the car to see something that doesn't shine by itself?
  bright = (S) => S.day > 0.4 && open(S),
  TOWN = ['loop', 'towers', 'street'],
  // the towers of a big bridge, counted in metres along its road
  towers = (S) => S.net.road(S.me.s).bridge?.slice(1, 3) || [],
  along = (S) => S.me.s - S.net.road(S.me.s).from,
  FUJI = towards([2.1, (-1.9 * 180) / Math.PI]) // where the shader paints it, seen from the pass (SKY in shade.js, and tape.js)

// rare: it isn't always there, so nobody waits when it is. slow: the camera takes its time to get there. when() finds what aim() then follows.
export const GLANCES = {
  speed: thing([0.405, 0.95, -0.545], 27),
  // (dials as well, so not right after the other ones)
  gauges: thing([0.023, 0.99, -0.66], 20, { when: ({ op }) => op.watch - op.shown.speed > 120 }),
  // (and none of these has a dial in it: whoever watches would take it for the speedometer again)
  driver: thing([0.42, 0.72, -0.3], 40, { when: bright }),
  hand: thing([0.64, 0.89, -0.34], 28, { when: bright }),
  key: thing([0.195, 0.765, -0.4], 21, { when: bright }),
  radio: thing([0, 0.815, -0.39], 27, { when: bright }),
  can: thing([-0.255, 0.965, -0.655], 20, { rare: true, when: (S) => S.lot.can }),
  charm: thing([-0.222, 1.165, -0.405], 26, { rare: true, when: (S) => S.charm && open(S) }),
  // (after dark there is only something to see between the houses)
  left: {
    long: 5,
    slow: true,
    when: (S) => open(S) && (S.day > 0.3 || TOWN.includes(S.net.road(S.me.s).name)),
    aim: () => [-1.18, 0, 60, 30],
  },
  friend: car((c, ds, dd) => c.fellow && ds > 7 && ds < 38 && dd < 2.5, 4.2),
  beside: car((c, ds, dd) => !c.fellow && ds > 3 && ds < 20 && dd < -2 && dd > -5.4, 5.2),
  // from as far off as one still sees the top of a tower through the windscreen
  bridge: {
    ...far,
    when: (S) => towers(S).some((t) => t - along(S) > 330 && t - along(S) < 430),
    aim: (S, { base, P }) => {
      const s = along(S),
        t = towers(S).find((t) => t - s > 120) ?? s + 300
      return aim(
        P(S.me.s + t - s, 4.6, 46).map((v, i) => v - base[i]),
        34,
      )
    },
  },
  // low over the harbour in the morning, and over the mountains in the evening. The last two numbers: from how high to how high, in degrees.
  sun: sky(
    (S) => towards(sunAt(S.clock)),
    40,
    [
      ['bay', 3200, 4080, 3.5, 7],
      ['link', 20, 240, 3.5, 7],
      ['link', 1440, 1750, 3.5, 7],
      ['hakone', 480, 790, 5, 6],
      ['hakone', 940, 1500, 8, 10],
      ['hakone', 9180, 9740, 2, 9],
    ],
    (S, [, , , low, high]) => S.high > low && S.high < high,
  ),
  fuji: sky(
    () => FUJI,
    30,
    [['hakone', 9180, 9740]],
    (S) => S.day > 0.35,
  ),
  // (its upper half looks over the houses there. The two towers of the town hall do so nowhere for long enough.)
  tower: sight([-1430, 250, 620], 140, [['loop', 2118, 2320]]),
  wheel: sight([-1985, 52, -2590], 78, [['bay', 2266, 2880]]),
  flare: sight([-166, 66, -2330], 60, [['link', 60, 1000]]),
  flare2: sight([941, 80, -2193], 60, [['link', 1200, 2060]]),
}

// Has that been in the picture in the last five minutes? o.shown says when it last was, by the watch of somebody who sits in front of it.
export const lately = (o, name) => o.watch - o.shown[name] < AGAIN

// What comes next, or nothing if there is nothing that hasn't been filmed lately. dice is a number from 0 to 1, and time says whether it is time for anything,
// or only for what won't be there any more in a moment. The first one is the speedometer.
export const choose = (S, at, dice, time) => {
  const { op } = S,
    ready = (rare) =>
      Object.keys(GLANCES).filter((n) => !GLANCES[n].rare === !rare && !lately(op, n) && (!GLANCES[n].when || GLANCES[n].when(S, at)))
  if (op.shown.speed === undefined) return time ? 'speed' : null
  const rare = ready(true),
    list = rare.length ? rare : time ? ready(false) : []
  return list[Math.floor(dice * list.length)] || null
}

// And whoever stands somewhere and looks about (lot.js, laps.js, bays.js, city.js) goes through a list, over and over. null in it is straight ahead. What has
// been in the picture lately is left out. Gives the number of the next one, from n on.
export const about = (S, list, n) => {
  for (let i = 0; i < list.length; i++) {
    const k = (n + i) % list.length
    if (!list[k] || !lately(S.op, list[k])) return k
  }
  return -1
}
