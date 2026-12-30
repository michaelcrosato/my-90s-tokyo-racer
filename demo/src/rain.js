import * as THREE from 'three/webgpu'
import { wgsl, wgslFn, uniform, uniformArray, attribute, varying, cameraIndex, vec4 } from 'three/tsl'
import { Geo } from './world.js'
import { block, turned } from './shapes.js'
import { BLADES } from './weather.js'
import { ROWS } from './sim.js'

// What falls, what the tyres throw up, and the wipers. The drops are thin streaks in a box that goes along with the camera; each is lit
// by the lamps near it and by headlights, and for each exposure it is as long as it falls while that is open. Spray hangs behind every
// car that is close, as soft patches that take their colour from its tail-lights and from the lamps. All of it only adds light.
const DROPS = 3400,
  CARS = 6, // so many of them have spray behind them
  PUFFS = 9, // patches for each
  BOX = [30, 12, 34]
const lib = wgsl(/* wgsl */ `
fn rh1(p0: f32) -> f32 { var p = fract(p0 * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
// light on a drop at P, seen along V (from the drop to the eye): it throws most of it on, a little to the side
// air is what the sky sends down, and the measure of the picture; on, how much of the street lamps
fn litDrop(P: vec3f, V: vec3f, s: f32, lampT: texture_2d<f32>, cellT: texture_2d<f32>, dynT: texture_2d<f32>, cnt: vec4f, most: i32, air: vec4f, dark: f32) -> vec3f {
  let nc = i32(textureDimensions(cellT).x); let i0 = i32(textureLoad(cellT, vec2i(clamp(i32(floor((s + 172.0) / 10.0)), 0, nc - 1), 0), 0).x); var c = vec3f(0.10, 0.085, 0.078) + air.rgb * 0.055;
  for (var k = 0; k < most; k++) { let ix = i0 + k; if (ix >= i32(cnt.w)) { break; } let B = textureLoad(lampT, vec2i(ix, 1), 0); if (B.w - s > 34.0) { break; } let A = textureLoad(lampT, vec2i(ix, 0), 0); let L = A.xyz - P; let d2 = dot(L, L) + 0.6; let l = L * inverseSqrt(d2); let on = max(dot(-l, V), 0.0);
    c += textureLoad(lampT, vec2i(ix, 2), 0).rgb * (select(A.w * dark, -A.w, A.w < 0.0) / d2 * (0.022 + 0.9 * pow(on, 9.0)) * (0.15 + 0.85 * smoothstep(0.0, 0.4, l.y))); }
  for (var k = 0; k < i32(cnt.x); k++) { let A = textureLoad(dynT, vec2i(0, 40 + k), 0); let F = textureLoad(dynT, vec2i(1, 40 + k), 0); let G = textureLoad(dynT, vec2i(2, 40 + k), 0); let D = P - A.xyz; let d2 = dot(D, D) + 0.3; let l = D * inverseSqrt(d2); let z = dot(l, F.xyz); if (z < 0.1) { continue; }
    let U = cross(G.xyz, F.xyz); let ah = dot(l, G.xyz) / z; let av = dot(l, U) / z; let beam = exp(-(ah * ah * 30.0 + (av + 0.03) * (av + 0.03) * 300.0)) + 0.10 * exp(-(ah * ah * 5.0 + max(av, 0.0) * 22.0 + max(-av, 0.0) * 4.0)); c += vec3f(1.0, 0.93, 0.78) * (2.0 * A.w * beam / d2 * (0.022 + 0.8 * pow(max(dot(l, V), 0.0), 9.0))); }
  return c * air.w;
}
fn roofAt(s: f32, cellT: texture_2d<f32>) -> f32 { let f = (s + 200.0) / 10.0; let i = clamp(i32(floor(f)), 0, i32(textureDimensions(cellT).x) - 2); return mix(textureLoad(cellT, vec2i(i, 0), 0).w, textureLoad(cellT, vec2i(i + 1, 0), 0).w, fract(f)); }
`)
// seed: a place in the box and a number of its own. corner: which corner of the streak. go: the car's speed and how long an exposure is open.
const fallFn = wgslFn(
  /* wgsl */ `
fn fall(seed: vec4f, corner: vec2f, eye: vec3f, cf: vec3f, go: vec4f, t: f32, px: f32) -> vec4f {
  let box = vec3f(${BOX.map((x) => x.toFixed(1)).join(', ')}); let mid = eye + vec3f(cf.x, 0.0, cf.z) * 12.0; let v = vec3f(0.9 + 0.8 * seed.w, -7.4 - 2.4 * seed.w, 0.5);
  let q = (fract(seed.xyz + v * t / box - mid / box) - 0.5) * box; let P0 = mid + q; let rel = (v - go.xyz) * go.w; let P = P0 + rel * corner.y; let V = P0 - eye; let far = max(length(V), 0.1); let side = normalize(cross(rel, V) + vec3f(1e-5));
  let w = max(0.0011, far * px * 0.5); return vec4f(P + side * corner.x * w, 0.0011 / w);
}`,
  [lib],
)
const fallLightFn = wgslFn(
  /* wgsl */ `
fn fallLight(q: vec4f, eye: vec3f, cf: vec3f, road: vec4f, camS: f32, most: f32, lampT: texture_2d<f32>, cellT: texture_2d<f32>, dynT: texture_2d<f32>, cnt: vec4f, air: vec4f, dark: f32) -> vec3f {
  let D = q.xyz - eye; let far = length(D); let s = camS + dot(q.xyz - road.xyz, cf); if (far < 1.7 || q.y < road.y - 0.1 || roofAt(s, cellT) < 0.0) { return vec3f(0.0); }
  return litDrop(q.xyz, -D / far, s, lampT, cellT, dynT, cnt, 9, air, dark) * q.w * smoothstep(1.7, 3.0, far) * (1.0 - smoothstep(13.0, 17.0, far)) * most;
}`,
  [lib],
)
// a patch of spray behind a car: which row of the table it is, and which patch
const puffFn = wgslFn(
  /* wgsl */ `
fn puff(row: vec2f, k: f32, corner: vec2f, eye: vec3f, t: f32, tau: f32, dynT: texture_2d<f32>) -> vec4f {
  let r = i32(row.x + 0.5); if (row.y < 0.01) { return vec4f(0.0, -900.0, 0.0, 0.0); } let A = textureLoad(dynT, vec2i(0, r), 0); let F = textureLoad(dynT, vec2i(1, r), 0).xyz; let W = textureLoad(dynT, vec2i(2, r), 0).xyz; let U = textureLoad(dynT, vec2i(4, r), 0).xyz; let S = cross(F, U); let big = A.w > 1.5;
  let life = fract(t * (1.5 + 0.9 * rh1(k * 7.7)) + rh1(k * 3.3 + row.x)); let back = select(2.0, 3.0, big) + life * (2.0 + 5.0 * rh1(k * 1.9)); let across = (rh1(k * 5.1) - 0.5) * select(1.7, 2.3, big); let size = select(0.30, 0.45, big) + life * select(0.70, 1.05, big);
  let P = A.xyz + W * tau - F * back + S * across * (1.0 + 0.4 * life) + U * (0.18 + size * 0.50 + life * 0.15); let V = normalize(P - eye); let R = normalize(cross(V, U)); let T = cross(R, V);
  return vec4f(P + (R * corner.x + T * corner.y) * size, row.y * (1.0 - life) * smoothstep(0.0, 0.12, life) / (0.4 + size));
}`,
  [lib],
)
const puffLightFn = wgslFn(
  /* wgsl */ `
fn puffLight(q: vec4f, row: vec2f, eye: vec3f, cf: vec3f, road: vec4f, camS: f32, lampT: texture_2d<f32>, cellT: texture_2d<f32>, dynT: texture_2d<f32>, cnt: vec4f, air: vec4f, dark: f32) -> vec3f {
  if (q.w <= 0.0) { return vec3f(0.0); } let A = textureLoad(dynT, vec2i(0, i32(row.x + 0.5)), 0); let F = textureLoad(dynT, vec2i(1, i32(row.x + 0.5)), 0); let D = q.xyz - eye; let far = max(length(D), 0.1); let s = camS + dot(q.xyz - road.xyz, cf); let big = A.w > 1.5; let b = q.xyz - (A.xyz - F.xyz * select(2.3, 3.7, big) + vec3f(0.0, 0.7, 0.0)); let e = cross(F.xyz, vec3f(0.0, 1.0, 0.0)) * select(0.6, 0.95, big); let red = (0.42 + 1.7 * F.w) * (1.0 / (0.25 + dot(b - e, b - e)) + 1.0 / (0.25 + dot(b + e, b + e)));
  return (litDrop(q.xyz, -D / far, s, lampT, cellT, dynT, cnt, 8, air, dark) * 0.62 + vec3f(1.0, 0.035, 0.015) * red * air.w) * q.w * step(0.0, roofAt(s, cellT) + 25.0);
}`,
  [lib],
)
const patchFn = wgslFn(/* wgsl */ `
fn puffShape(c: vec3f, at: vec2f, k: f32) -> vec4f { let r = dot(at, at); if (r > 1.0) { discard; } let e = 1.0 - r; let n = 0.65 + 0.35 * sin(at.x * 4.1 + k * 9.0) * sin(at.y * 3.7 + k * 5.0); return vec4f(c * e * e * n, 0.0); }`)
const addLight = () => {
  const m = new THREE.NodeMaterial()
  m.side = THREE.DoubleSide
  m.fog = m.lights = m.depthWrite = false
  m.transparent = true
  // light on top of light, and the fourth channel stays as it is
  Object.assign(m, {
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  })
  return m
}
const h = (n) => {
  const s = Math.sin(n * 91.7 + 3.1) * 43758.5453
  return s - Math.floor(s)
}
// so many little rectangles, each with numbers of its own
const patches = (n, own) => {
  const g = new THREE.BufferGeometry(),
    pos = new Float32Array(n * 12),
    dat = new Float32Array(n * 16),
    ix = new Uint32Array(n * 6)
  for (let i = 0; i < n; i++) {
    const o = own(i)
    ;[
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ].forEach(([x, y], k) => {
      pos.set([x, y, 0], i * 12 + k * 3)
      dat.set(o, i * 16 + k * 4)
    })
    ix.set(
      [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k),
      i * 6,
    )
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('own', new THREE.BufferAttribute(dat, 4))
  g.setIndex(new THREE.BufferAttribute(ix, 1))
  return g
}

export const wiperShapes = () => {
  const g = new Geo(),
    dark = { col: [0.012, 0.012, 0.013] }
  BLADES.forEach(({ r }, i) => {
    const from = g.d.length,
      mid = (r[0] + r[1]) / 2
    block(g, [mid, 0, 0.007], [(r[1] - r[0]) / 2, 0.0045, 0.007], 0.003, 51, dark) // the rubber, in its rail
    block(g, [mid, 0, 0.018], [(r[1] - r[0]) / 2 - 0.02, 0.006, 0.004], 0.003, 54, dark)
    block(g, [mid * 0.55, -0.012, 0.03], [mid * 0.52, 0.008, 0.005], 0.004, 54, dark) // the arm
    turned(
      g,
      [
        [0.018, 0],
        [0.018, 0.03],
        [0.001, 0.038],
      ],
      [0, -0.012, 0.0],
      54,
      { along: 'z', n: 14, ...dark },
    )
    for (let k = from; k < g.d.length; k += 4) g.d[k + 1] = i
  })
  return g.build()
}

export class Rain {
  constructor(sh, add) {
    const { u, T } = sh,
      own = attribute('own', 'vec4'),
      corner = attribute('position', 'vec3').xy,
      tau = u.tau.element(cameraIndex)
    this.u = u
    this.go = uniform(new THREE.Vector4()) // how fast the car goes, and which way, and how long each exposure is open
    this.most = uniform(1)
    this.eye = uniform(new THREE.Vector3()) // where the camera is. three.js has it too, but shares it only with shaders that ask in the same place.
    this.rows = uniformArray(
      Array.from({ length: CARS }, () => new THREE.Vector2()),
      'vec2',
    )
    const seen = {
      eye: this.eye,
      cf: u.cf,
      road: u.road,
      camS: u.camS,
      lampT: T.lampT,
      cellT: T.cellT,
      dynT: T.dynT,
      cnt: u.cnt,
      air: vec4(u.eup.xyz, u.eaway.w),
      dark: u.sun.w,
    }
    {
      const m = addLight(),
        q = fallFn({ seed: own, corner, eye: this.eye, cf: u.cf, go: this.go, t: u.wx.w.add(tau), px: u.road.w }),
        light = fallLightFn({ q, most: this.most, ...seen })
      m.positionNode = q.xyz
      m.fragmentNode = vec4(varying(light), 0)
      this.fall = add(
        patches(DROPS, (i) => [h(i), h(i + 0.31), h(i + 0.62), h(i + 0.87)]),
        m,
        { frustumCulled: false, visible: false },
      )
    }
    {
      const m = addLight(),
        row = this.rows.element(own.x.toInt()),
        at = corner.mul(vec4(1, 2, 0, 0).xy).sub(vec4(0, 1, 0, 0).xy),
        q = puffFn({ row, k: own.y, corner: at, eye: this.eye, t: u.wx.w, tau, dynT: T.dynT }),
        light = puffLightFn({ q, row, ...seen })
      m.positionNode = q.xyz
      m.fragmentNode = patchFn({ c: varying(light), at: varying(at), k: varying(own.y) })
      this.spray = add(
        patches(CARS * PUFFS, (i) => [Math.floor(i / PUFFS), i % PUFFS, 0, 0]),
        m,
        { frustumCulled: false, visible: false },
      )
    }
    this.wipers = add(wiperShapes(), sh.wipers, { frustumCulled: false })
    this.learn = 2 // drawn once at the start, so that the graphics card knows them before the first drop falls
  }
  // once for every picture. open: how long the shutter is, n: how many exposures share it
  step(sim, open, n) {
    const { weather: w, net } = sim,
      { u } = this,
      c = sim.cam
    u.wx.value.set(w.wet, w.pool, w.rain, w.t % 3600)
    for (let i = 0; i < n; i++) {
      const k = 1 - (i + 0.5) / n // from where they are now back to where they were a step ago
      u.wipe.array[i] = w.glass.up + (w.glass.was - w.glass.up) * k
    }
    const f = net.at(c.s)
    this.eye.value.setFromMatrixPosition(sim.pose(0).cam)
    this.go.value.set(...f.t.map((v) => v * c.v), open / n)
    this.most.value = w.rain > 0.01 ? 2.2 : 0
    this.fall.visible = this.learn > 0 || w.rain > 0.01
    // where there is only time for a few exposures there is also less time for drops
    this.fall.geometry.setDrawRange(0, 6 * Math.round(DROPS * (0.25 + 0.75 * w.rain) * (n > 6 ? 1 : 0.72)))
    // spray: behind whoever is close, in front of the camera
    const near = []
    if (w.wet > 0.05)
      for (const q of [...sim.cars, ...sim.ghosts]) {
        if (q.off || q === c || (sim.view === 'inside' && q === sim.me) || q.dir < 0 || q.v < 7) continue
        const ds = net.between(c.s, c.d, q.s, q.d, 90)[0]
        if (ds > -4 && ds < 75) near.push([ds, q])
      }
    near.sort((a, b) => a[0] - b[0])
    for (let i = 0; i < CARS; i++) {
      const q = near[i]?.[1]
      this.rows.array[i].set(
        q ? q.row : ROWS,
        q ? w.wet * w.damp(q.s) * Math.min(1.3, ((q.v - 6) / 20) ** 2) * (q.type === 2 ? 1.8 : 1) : 0,
      )
    }
    this.spray.visible = this.learn > 0 || near.length > 0
    if (this.learn) this.learn--
  }
}
