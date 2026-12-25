import { wgsl, wgslFn } from 'three/tsl'
import { PANE, BLADES, BINS } from './weather.js'

// What rain does to a picture, after the scene has been drawn and before the camera makes anything of it.
//
// The road. Wet asphalt is a mirror full of little slopes. Seen as low as from a car they throw the light up and down much more than to
// the sides, so every light above the horizon is drawn out into a column towards you. The camera is so close to the ground that what
// stands above the horizon is, turned over, what lies below it: so the reflection is made from the picture itself. How much of a
// mirror the road is, the scene says in its fourth channel (shade.js): 0 is the car you sit in, 1 the world, and more than 1 is wet.
// Lamps and the lights of cars are too bright and too close for that: they are worked out one by one where the road is lit.
//
// The glass. A drop is far too close to be sharp when the lens looks at the road. It takes a part of the light away from where it would
// have gone and puts light from somewhere else in its place, as a soft disc.
const v3 = (a) => `vec3f(${a.map((x) => x.toFixed(4)).join(', ')})`
const lib = wgsl(/* wgsl */ `
fn wh1(p0: f32) -> f32 { var p = fract(p0 * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
fn wh2(p: vec2f) -> f32 { var q = fract(vec3f(p.x, p.y, p.x) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// the lens bends the picture: from a place on it to the way the camera looks there, and back
fn wayOf(q: vec2f, lens: vec4f, shape: vec4f, cone: vec2f) -> vec3f {
  let c = (q - 0.5) * vec2f(shape.x, 1.0); let f = (1.0 + lens.x * dot(c, c) * shape.y) / (1.0 + lens.x * 0.69444); let b = c * f / vec2f(shape.x, 1.0) * 2.0; return vec3f(b.x * cone.x, -b.y * cone.y, -1.0);
}
fn placeOf(d: vec3f, lens: vec4f, shape: vec4f, cone: vec2f) -> vec2f {
  let b = vec2f(d.x / cone.x * shape.x, -d.y / cone.y) * 0.5 / max(-d.z, 0.02); var c = b; for (var i = 0; i < 3; i++) { c = b * (1.0 + lens.x * 0.69444) / (1.0 + lens.x * dot(c, c) * shape.y); } return c / vec2f(shape.x, 1.0) + 0.5;
}

fn open1(x: f32, a: f32) -> f32 { return 2.0 * x / (x + sqrt(a * a + (1.0 - a * a) * x * x)); }      // how many of the slopes are not hidden behind others
`)

// What stands above the road, a few lines of the picture to one: nothing of the cabin, nothing of the road, and what is too bright cut off
export const fnLift = wgslFn(/* wgsl */ `
fn lift(p: vec2f, src: texture_2d<f32>, by: f32) -> vec4f {
  let n = i32(by); let y0 = i32(p.y) * n; let h = i32(textureDimensions(src).y); var c = vec4f(0.0);
  for (var i = 0; i < n; i++) { let t = textureLoad(src, vec2i(i32(p.x), min(y0 + i, h - 1)), 0); let k = clamp(t.a, 0.0, 1.0) * (1.0 - smoothstep(1.02, 1.12, t.a)); c += vec4f(t.rgb * min(1.0, 260.0 / max(max(t.r, max(t.g, t.b)), 1.0)), 1.0) * k; }
  return c / f32(n); }`)
export const fnTall = wgslFn(/* wgsl */ `
fn tall(p: vec2f, src: texture_2d<f32>) -> vec4f {
  let o = vec2i(p) * 4; let m = vec2i(textureDimensions(src)) - 1; var c = vec4f(0.0); for (var i = 0; i < 24; i++) { c += textureLoad(src, clamp(o + vec2i(i % 6 - 1, i / 6), vec2i(0), m), 0) * select(1.0, 0.5, i % 6 == 0 || i % 6 == 5); } return c / 20.0; }`)

export const fnWet = wgslFn(
  /* wgsl */ `
fn wetRoad(p: vec2f, src: texture_2d<f32>, fine: texture_2d<f32>, tall: texture_2d<f32>, sm: sampler, size: vec2f, cone: vec2f, lens: vec4f, shape: vec4f, up: vec3f) -> vec4f {
  let c = textureLoad(src, vec2i(p), 0); let shine = c.a - 1.0; if (shine < 0.012 || shine > 1.15) { return c; }     // (more than that is a head: camera.js)
  let d = normalize(wayOf(p / size, lens, shape, cone)); let sn = -dot(d, up); if (sn < 0.0015) { return c; }
  let th = asin(min(sn, 1.0)); let ahead = normalize(d + up * sn); let side = normalize(cross(ahead, up)); let s = clamp(shine, 0.0, 1.0);
    let a = mix(0.20, 0.045, s); let gone = open1(sn, a); let start = fract(52.9829 * fract(dot(floor(p), vec2f(0.06711, 0.00584))));     // every pixel begins somewhere else, or the samples show as contour lines
  
  
   var sum = vec3f(0.0); var got = 0.0; var all = 0.0;
  for (var k = 0; k < 16; k++) {
    let t = ((f32(k) + start) / 16.0 * 2.0 - 1.0) * 2.0; let e = th + 2.0 * a * t; if (e < 0.004) { continue; }
    let half = 0.5 * (th + e); let u = sin(half); let w = exp(-t * t) * 0.141 * (0.02 + 0.98 * pow(1.0 - u, 5.0)) * u / sn * gone * open1(sin(e), a);
        let v = ahead * cos(e) + up * sin(e); let rough = max(smoothstep(0.04, 0.085, a), smoothstep(1.0, 3.5, a * u * size.x / cone.x));
    for (var q = 0; q < 2; q++) {
      // how far to the side: spread so that a thin neon tube becomes one soft column and not two
      let x = fract(f32(k * 2 + q) * 0.618 + 0.31) * 2.0 - 1.0; let o = placeOf(v + side * (2.0 * a * u * x * (0.55 + 0.75 * x * x)), lens, shape, cone); let in_ = smoothstep(-0.35, 0.0, o.y) * smoothstep(-0.10, 0.02, o.x) * smoothstep(-0.10, 0.02, 1.0 - o.x); let at = vec2f(clamp(o.x, 0.002, 0.998), clamp(o.y, 0.012, 0.99));
            let l = mix(textureSampleLevel(fine, sm, at, 0.0), textureSampleLevel(tall, sm, at, 0.0), rough); sum += l.rgb * w * in_; got += l.a * w; all += w;
    }
  }
  return vec4f(c.rgb + sum * 0.5 * all / max(got, 0.3 * all + 1e-5) * smoothstep(0.012, 0.25, shine), c.a); }`,
  [lib],
)

// One size of drop. W is all the water that has come down, and A how much of it since the glass was last wiped here: a drop is there if it
// came down after that. b is how far the lens smears it. Says where in the drop this is (from -1 to 1), and how much of the light it takes.
const drops = wgsl(
  /* wgsl */ `
fn layer(p0: vec2f, turn: vec2f, cell: vec2f, rate: f32, W: f32, A: f32, b: f32, r0: f32, seed: f32, run: f32) -> vec3f {
  let p = vec2f(p0.x * turn.x - p0.y * turn.y, p0.x * turn.y + p0.y * turn.x); let q = p / cell; let i0 = floor(q - 0.5); var off = vec2f(0.0); var sum = 0.0; var free = 1.0;
  for (var j = 0; j < 4; j++) {
    let id = i0 + vec2f(f32(j & 1), f32(j >> 1u)); let h1 = wh2(id * 1.7 + seed); let life = rate * (0.6 + 0.8 * h1); let t = W * life + h1 * 7.0; let gen = floor(t); let age = fract(t) / life; if (age > A) { continue; }
    let r1 = wh2(id * 3.1 + gen * 0.37 + seed * 2.0); let r2 = wh2(id.yx * 2.3 + gen * 0.71 + seed); let r3 = wh2(id * 5.3 - gen * 0.53 + seed);
        if (wh2(id * 4.3 + gen * 0.91 - seed) > 0.72) { continue; }
    let c = (id + 0.5 + (vec2f(r1, r2) - 0.5) * 0.9) * cell + vec2f(0.0, run * (fract(t) - 0.4) * cell.y * step(0.45, r3));
    let r = r0 * (0.45 + 1.1 * r3 * r3) * (1.0 - smoothstep(0.80, 1.0, fract(t))); let R = r + b; let v = (p - c) * vec2f(1.0, 1.0 - 0.25 * abs(run)); let far = length(v);
    let k = min(1.0, r * r / (b * b + 1e-9)) * (1.0 - smoothstep(max(r - b, R * 0.45), R, far)); off += v / R * k; sum += k; free *= 1.0 - k;
  }
    off /= max(sum, 1e-4); return vec3f(off.x * turn.x + off.y * turn.y, off.y * turn.x - off.x * turn.y, 1.0 - free);
}`,
  [lib],
)
const [B0, B1] = BLADES
export const fnGlass = wgslFn(
  /* wgsl */ `
fn onGlass(p: vec2f, src: texture_2d<f32>, m1: texture_2d<f32>, m2: texture_2d<f32>, m3: texture_2d<f32>, m4: texture_2d<f32>, sm: sampler, wiped: texture_2d<f32>, size: vec2f, cone: vec2f, lens: vec4f, shape: vec4f, O: vec3f, X: vec3f, Y: vec3f, Z: vec3f, w: vec4f, k: vec4f) -> vec4f {
  let uv = p / size; let c = textureLoad(src, vec2i(p), 0); let out = clamp(c.a, 0.0, 1.0); if (out < 0.01 || c.a > 5.5) { return c; }
  let e = wayOf(uv, lens, shape, cone); let d = X * e.x + Y * e.y + Z * e.z; let W = w.x; var q = vec2f(0.0); var A = 0.0; var run = w.z; var film = 0.0; var here = 1.0;
  // through which of the windows? The one in front first, then those in the doors and the one behind
  let n0 = ${v3(PANE.n)}; let dn = dot(d, n0); var hit = false;
  if (dn > 0.0001) { let g = O + d * dot(${v3(PANE.o)} - O, n0) / dn - ${v3(PANE.o)}; let v = dot(g, ${v3(PANE.v)});
    if (v > -0.05 && v < 0.86 && abs(g.x) < 0.80 - 0.197 * v) { hit = true; q = vec2f(g.x, v); A = W - w.y; here = smoothstep(0.015, 0.06, v) * smoothstep(0.86, 0.82, v);     // black paint hides the edges
      for (var i = 0; i < 2; i++) { let P = select(vec4f(${[...B1.p, B1.from, B1.sweep].map((x) => x.toFixed(4))}), vec4f(${[...B0.p, B0.from, B0.sweep].map((x) => x.toFixed(4))}), i == 0); let r = select(vec2f(${B1.r.map((x) => x.toFixed(3))}), vec2f(${B0.r.map((x) => x.toFixed(3))}), i == 0);
        let f = q - P.xy; let far = length(f); let t = (P.z - atan2(f.y, f.x)) / P.w; if (t < 0.0 || t > 1.0 || far < r.x || far > r.y) { continue; }
        let at = t * ${(BINS - 1).toFixed(1)}; let i0 = i32(at); let a = W - mix(textureLoad(wiped, vec2i(i0, 0), 0).x, textureLoad(wiped, vec2i(min(i0 + 1, ${BINS - 1}), 0), 0).x, fract(at));
        if (a < A) { A = a; let line = wh1(floor(far * 310.0) + 40.0 * f32(i) + 7.0); film = exp(-a * 16.0) * (0.15 + 0.85 * line * line) * smoothstep(0.0, 0.05, W - w.y); } } } }
  if (!hit) { let s = sign(d.x); let n1 = vec3f(0.931 * s, 0.365, 0.0); let g = O + d * dot(vec3f(0.755 * s, 0.88, 0.0) - O, n1) / max(dot(d, n1), 0.0001); if (d.z < 0.0 && g.z < -1.05) { return c; }     // under the windscreen there is no glass
    q = vec2f(-g.z, g.y * 1.07) + vec2f(3.0 * s, 5.0); A = (W - w.y) * 0.75; run = -0.2; }
  if (!hit && d.z > 0.0 && abs(d.x) < d.z * 0.62) { q = vec2f(d.x, d.y) / d.z * 1.3 + vec2f(9.0, 9.0); run = -0.4; }
  A = max(A, 0.0); if (A < 0.0005 && film < 0.01) { return c; }
  // a sheet of water first: a thin one behind the blades, in the rings they leave, and a thicker one where they never come
  let sheet = here * min(0.75, 0.5 * film + 0.55 * smoothstep(0.25, 2.2, A)); var o = mix(c.rgb, mix(textureSampleLevel(m1, sm, uv, 0.0).rgb, textureSampleLevel(m2, sm, uv, 0.0).rgb, 0.5), sheet);
  let b = k.x; let soft = smoothstep(0.0002, 0.0022, b); let far = 0.30 + 0.12 * soft;
  for (var i = 0; i < 3; i++) {
    var L = vec3f(0.0);
    if (i == 0) { L = layer(q, vec2f(0.829, 0.559), vec2f(0.0100, 0.0100), 4.4, W, A, b, 0.0019, 11.0, 0.0); }
    if (i == 1) { L = layer(q, vec2f(0.955, -0.296), vec2f(0.0170, 0.0180), 2.1, W, A, b, 0.0033, 23.0, run * 0.3); }
    if (i == 2) { L = layer(q, vec2f(1.0, 0.0), vec2f(0.0360, 0.0500), 0.75, W, A, b, 0.0058, 37.0, run); }
    if (L.z < 0.004) { continue; }
    let at = clamp(uv - vec2f(L.x, -L.y) * vec2f(far / shape.x * 1.3, far), vec2f(0.01), vec2f(0.99)); let s0 = textureSampleLevel(m2, sm, at, 0.0).rgb; let s1 = mix(textureSampleLevel(m3, sm, at, 0.0).rgb, textureSampleLevel(m4, sm, at, 0.0).rgb, 0.6);
    var s = mix(s0 * (1.05 - 0.75 * pow(clamp(length(L.xy), 0.0, 1.0), 5.0)), s1, soft); s *= min(1.0, k.w / max(max(s.r, max(s.g, s.b)), 0.01));
    o = mix(o, s * 0.95, here * L.z * mix(0.94, 0.86, soft)); }
  return vec4f(mix(c.rgb, o, out), c.a); }`,
  [lib, drops],
)
