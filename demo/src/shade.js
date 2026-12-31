import * as THREE from 'three/webgpu'
import {
  wgsl,
  wgslFn,
  texture,
  sampler,
  uniform,
  attribute,
  varying,
  cameraIndex,
  cameraViewMatrix,
  cameraProjectionMatrix,
  vec3,
  vec4,
  float,
  int,
  instanceIndex,
  screenCoordinate,
} from 'three/tsl'
import { ROWS, GHOSTS, SEEN, SLOT_ROW } from './sim.js'
import { PANE, BLADES } from './weather.js'
import { FOLK_ROW } from './ways.js'
import { LIGHTS } from './panel.js'
import { BEND, LIMB, STUFF, SLOPES, LIMBS } from './limbs.js'
import { uvOf } from './atlas.js'
import { WIDE as SKY_W, HIGH as SKY_H } from './sky.js'
import { SUN_FAR } from './sun.js'
import { Board, vec } from './board.js'

// ---------------------------------------------------------------- light, in real units
// Lamps are in candela, surfaces in candela per square metre. The camera decides later what is "white".
const lib = wgsl(/* wgsl */ `
const PI = 3.14159265;
fn sq(x: f32) -> f32 { return x * x; }                                          // pow(x, 2) is not a number for x < 0 on some graphics cards
fn h11(p0: f32) -> f32 { var p = fract(p0 * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
fn h21(p: vec2f) -> f32 { var q = fract(vec3f(p.x, p.y, p.x) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn ln(x: f32, c: f32, hw: f32, e: f32) -> f32 { return 1.0 - smoothstep(hw - e, hw + e, abs(x - c)); }
// Which way a lamp shines: down, and a tube in a deep housing still more so. A window or a vending machine (deep: -1) shines all round,
// and so does a small tube (-2), but not far, and what falls out of a shop window (-3), as long as the shop is open.
fn falls(y: f32, deep: f32) -> f32 { return select(mix(0.10 + 0.90 * smoothstep(0.03, 0.45, y), 0.05 + 0.95 * smoothstep(0.10, 0.85, y), deep), 1.0, deep < -0.5); }
fn ggx(n: vec3f, v: vec3f, l: vec3f, a: f32, f0: f32) -> f32 {
  let h = normalize(v + l); let nh = clamp(dot(n, h), 0.0, 1.0); let nv = max(dot(n, v), 0.02); let nl = max(dot(n, l), 0.0); let vh = clamp(dot(v, h), 0.0, 1.0);
  let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0; let D = a2 / (PI * d * d); let k = a * 0.5;
  let G = 1.0 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)); let F = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
  return D * G * F * 0.25 * nl;
}
// how much of a lamp gets into the cabin: through the windscreen or a side window, never through the roof
fn cabinVis(p: vec3f, l: vec3f) -> f32 {
  let ly = max(l.y, 0.001); let tr = (1.27 - p.y) / ly; let q = p + l * tr;
  if (abs(l.x) > 0.02) { let ts = (0.70 * sign(l.x) - p.x) / l.x;
    if (ts > 0.0 && ts < tr) { let e = p + l * ts; return smoothstep(0.87, 0.94, e.y) * (1.0 - smoothstep(1.17, 1.25, e.y)) * smoothstep(-0.98, -0.78, e.z) * (1.0 - smoothstep(0.35, 0.5, e.z) * 0.7) * 0.8; } }
  return 1.0 - smoothstep(-0.46, -0.30, q.z) * (1.0 - smoothstep(0.0, 0.3, p.z) * smoothstep(0.85, 1.05, q.z));
}
// the same for the seats of the other cars: through both screens and the side windows
fn seatVis(p: vec3f, l: vec3f) -> f32 {
  let ly = max(l.y, 0.001); let q = p + l * (1.24 - p.y) / ly; let roof = smoothstep(-0.66, -0.40, q.z) * (1.0 - smoothstep(0.80, 1.05, q.z));
  let side = smoothstep(0.55, 0.75, abs(p.x + l.x * (1.0 - p.y) / ly)); return max(1.0 - roof, 0.6 * side) * 0.6;
}
// What a polished surface shows besides the lamps: in a tunnel the walls with their pools of light, outside the glow and the windows of the city.
// r and o are the ray and its start as the road sees them: x to the right, y up, z ahead; s is how far along the road.
// tube is what kind of tunnel it is: x is 2 for orange lamps, y says where the first pair hangs. up is the sky in that direction, wild how far
// out of town this is; and by day house and ground say how bright a wall is out there, and what one drives on.
fn around(r: vec3f, o: vec2f, s: f32, tun: f32, clean: f32, tube: vec2f, up: vec3f, wild: f32, house: vec3f, ground: vec3f) -> vec3f {
  if (tun > 0.5) {
    let ax = max(abs(r.x), 0.001); let ay = max(abs(r.y), 0.001); let tx = (4.68 - o.x * sign(r.x)) / ax; let ty = select(o.y, 4.97 - o.y, r.y > 0.0) / ay; let t = clamp(min(tx, ty), 0.0, 90.0);
    let h = o + r.xy * t; let z = s + r.z * t; let far = tube.x > 1.5; let dz = abs(fract((z - tube.y) / 9.0 + 0.5) - 0.5) * 9.0;
    let d2 = 0.87 + sq(4.62 - h.y) + sq(max(dz - 0.6, 0.0)); var l = 0.020 * (483.0 * inverseSqrt(d2) / d2 + 10.0) * mix(0.35, 1.0, smoothstep(0.1, 1.7, h.y));
    if (tx > ty) { l = select(0.75, 0.28, r.y > 0.0); } return l * select(vec3f(0.93, 1.0, 0.90), vec3f(1.0, 0.66, 0.32), far) * exp(-t * 0.004);
  }
  let country = select(vec3f(0.030, 0.027, 0.022) + ground, vec3f(0.0075, 0.0085, 0.0125) + vec3f(0.040, 0.030, 0.023) * exp(-r.y * 9.0) * smoothstep(0.012, 0.03, r.y) + up, r.y > 0.012);
  if (wild > 0.99) { return country; }
  if (r.y < 0.02) { return mix(vec3f(0.30, 0.27, 0.24) + ground, country, wild); }
  var c = mix(vec3f(0.010, 0.011, 0.016), vec3f(0.115, 0.088, 0.072), exp(-r.y * 5.5)) + up; let g = vec2f(atan2(r.x, r.z) * 46.0, r.y * 74.0); let id = floor(g); let f = fract(g); let tall = 0.10 + 0.42 * h11(floor(g.x / 7.0) + 5.0);
  let lit = max(step(0.90, h21(id + 3.0)), step(0.86, h11(id.y * 1.7 + floor(g.x / 7.0) * 9.1)) * step(0.35, h21(id + 3.0))) * step(0.2, f.x) * step(0.35, f.y) * step(r.y, tall); let glow = smoothstep(0.02, 0.07, r.y) * (1.0 - smoothstep(0.12, 0.42, r.y));
  if (house.y > 0.0) { c = mix(c, house * (0.6 + 0.6 * h11(floor(g.x / 7.0) + 2.0)), smoothstep(tall + 0.02, tall - 0.02, r.y)); }
  return mix(c + mix(vec3f(0.85, 1.0, 0.92), vec3f(1.0, 0.8, 0.5), h21(id + 9.0)) * select(1.1 * glow, lit * 24.0, clean > 0.5), country, wild);
}
// lights along the far shore, by direction: their colour, and how close this direction comes to the nearest. The sky shows the
// lights themselves and the water what it makes of them, so the two always match.
fn shore(az: f32) -> vec4f {
  let q = az * 38.0; let id = floor(q); let f = fract(q) - 0.5; let hue = h11(id * 3.1 + 7.0); let much = pow(h11(id * 1.7 + 3.0), 4.0);
  return vec4f(select(select(vec3f(0.86, 1.0, 0.94), vec3f(1.0, 0.62, 0.26), hue < 0.55), vec3f(1.0, 0.14, 0.08), hue < 0.12) * much, f / 38.0);
}
// The sky that the sun lights, in a direction. It is worked out in sky.js, half of it, from the sun round to the other side; the other half is
// the same in a mirror. grey is what it is under cloud, and how much of it is that.
fn skyAt(d: vec3f, skyT: texture_2d<f32>, skyS: sampler, sun: vec4f, grey: vec4f) -> vec3f {
  let y = clamp(d.y, 0.0, 1.0); let f = max(length(d.xz) * length(sun.xz), 0.0001);
  let u = sqrt(acos(clamp(dot(d.xz, sun.xz) / f, -1.0, 1.0)) / PI); let v = sqrt(asin(y) / (0.5 * PI));
  let c = textureSampleLevel(skyT, skyS, (vec2f(u * ${SKY_W - 1}.0, v * ${SKY_H - 1}.0) + 0.5) / vec2f(${SKY_W}.0, ${SKY_H}.0), 0.0).rgb;
  return mix(c, grey.rgb * (1.0 + 2.0 * y) / 3.0, grey.w);
}
// Whether the sun gets to a place, or something stands in its way. The world as the sun sees it is kept in two pictures (sun.js): one of what is
// close to the camera, and one of everything for some hundred metres round it. Each dot says how far from ${SUN_FAR} metres it is to the first thing.
fn taps(q: vec3f, bias: f32, T: texture_2d<f32>) -> f32 {
  let n = vec2f(textureDimensions(T)); let x = q.xy * n - 0.5; let i = vec2i(floor(x)); let f = fract(x); let z = ${SUN_FAR}.0 - q.z + bias;
  let a = step(textureLoad(T, i, 0).r, z); let b = step(textureLoad(T, i + vec2i(1, 0), 0).r, z); let c = step(textureLoad(T, i + vec2i(0, 1), 0).r, z); let d = step(textureLoad(T, i + vec2i(1, 1), 0).r, z);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
fn sunlit(P: vec3f, N: vec3f, near: mat4x4f, far: mat4x4f, nearT: texture_2d<f32>, farT: texture_2d<f32>, jit: f32) -> f32 {
  let j = vec2f(jit - 0.5, fract(jit * 7.13) - 0.5);
  let a = (near * vec4f(P + N * 0.05, 1.0)).xyz; if (all(abs(a.xy - 0.5) < vec2f(0.485))) { return taps(a + vec3f(j * 0.0009, 0.0), 0.06, nearT); }
  let b = (far * vec4f(P + N * 0.45, 1.0)).xyz; if (all(abs(b.xy - 0.5) < vec2f(0.49))) { return taps(b + vec3f(j * 0.0009, 0.0), 0.5, farT); }
  return 1.0;
}
// Clouds: a thin layer with holes in it, a long way up. What faces the sun is white, and what is thick is grey below. w is how much sky it hides.
fn clouds(d: vec3f, noi: texture_2d<f32>, noiS: sampler, time: f32, sun: vec4f, beam: vec3f, lay: vec3f, much: f32) -> vec4f {
  if (d.y < 0.012) { return vec4f(0.0); }
  let p = d.xz / (d.y + 0.07) * 0.34 + time * vec2f(0.00042, 0.00017); let fine = log2(1.0 + 0.9 / (d.y + 0.03));
  let a = textureSampleLevel(noi, noiS, p * 0.21, 0.0); let b = textureSampleLevel(noi, noiS, p * 0.71 + a.yx * 0.06, max(fine - 2.5, 0.0)); let c = textureSampleLevel(noi, noiS, p * 2.3 + 0.4, max(fine - 1.0, 0.0));
  let k = 0.52 * a.x + 0.30 * b.y + 0.18 * c.z; let edge = 0.74 - 0.36 * much; let w = smoothstep(edge, edge + 0.16, k) * smoothstep(0.012, 0.10, d.y); let thick = smoothstep(edge + 0.05, edge + 0.30, k);
  let to = max(dot(d, sun.xyz), 0.0); let white = beam * (0.30 + 0.55 * pow(to, 6.0) * (1.0 - thick)) / PI + lay * 0.85 / PI;
  return vec4f(mix(white, lay * 0.62 / PI + beam * 0.05 / PI, 0.75 * thick), w * 0.94);
}
// how much of a pixel w wide a line covers that is d away and t to each side
fn cover(d: f32, t: f32, w: f32) -> f32 { return clamp((t + 0.5 * w - d) / w, 0.0, 1.0) * min(1.0, 2.0 * t / w); }
// the lamps of every other car, for the mirrors: white if its nose is towards us, red if not
fn others(P: vec3f, R: vec3f, dynT: texture_2d<f32>, px: f32) -> vec3f {
  var c = vec3f(0.0);
  for (var k = 0; k < ${ROWS + GHOSTS}; k++) {
    let row = ${SEEN} + k; let A = textureLoad(dynT, vec2i(0, row), 0); if (A.y < -400.0) { break; } let F = textureLoad(dynT, vec2i(1, row), 0); let U = textureLoad(dynT, vec2i(4, row), 0).xyz; let S = cross(F.xyz, U); let nose = dot(F.xyz, R) < 0.0; let half = select(select(2.25, 3.2, A.w > 1.5), 5.2, A.w > 2.5);
    for (var q = -1; q < 2; q += 2) {
      let L = A.xyz + F.xyz * select(-half, half, nose) + U * 0.68 + S * 0.58 * f32(q) - P; let run = dot(L, R); if (run < 0.5) { continue; } let miss = sqrt(max(dot(L, L) - run * run, 0.0)); let r = 0.09 + run * px * 1.5;
      c += select(vec3f(1.0, 0.03, 0.012) * (260.0 + 1400.0 * F.w), vec3f(1.0, 0.94, 0.80) * 5000.0, nose) * (1.0 - smoothstep(r * 0.6, r * 1.5, miss)) * min(1.0, sq(0.09 / r) * 2.0) + select(vec3f(0.6, 0.02, 0.01), vec3f(9.0, 8.4, 7.2), nose) * exp(-miss * 3.2);
    }
  }
  return c;
}
// how much of the water outside there is here: all of it under the sky, and under a roof only what the tyres have carried in
fn damp(s: f32, cellT: texture_2d<f32>) -> f32 {
  let f = (s + 200.0) / 10.0; let i = clamp(i32(floor(f)), 0, i32(textureDimensions(cellT).x) - 2); let d = mix(textureLoad(cellT, vec2i(i, 0), 0).w, textureLoad(cellT, vec2i(i + 1, 0), 0).w, fract(f)); return select(exp(d / 17.0), 1.0, d >= 0.0);
}
struct Hit { d: vec3f, e: f32 };
fn kind_f(k: i32) -> f32 { return f32(k); }
`)

// a picture from the sheet of signs, as numbers for the shader: where it begins, and how far it goes
const sheet = (n) => {
  const [u0, v0, u1, v1] = uvOf(n, 0)
  return { u0: u0.toFixed(6), v0: v0.toFixed(6), du: (u1 - u0).toFixed(6), dv: (v1 - v0).toFixed(6) }
}
const SIXTY = sheet('n60'),
  AD = { kaze: sheet('kaze'), moon: sheet('moon') }, // two pictures that are also shown on the big screen
  PLATES = 16 * (uvOf('p3', 0)[1] - uvOf('p0', 0)[1]) // which plate a car has is said in sixteenths: this makes of them one row of plates further down

// Every material is one case of a switch. Things of a kind share a switch, and each kind is compiled with its own only.
const WORLD = /* wgsl */ `
    case 0: { // asphalt, with its paint, joints, wheel tracks and patches
      let x = uv.x; let y = uv.y; let n1 = textureSampleLevel(noi, noiS, vec2f(x, y) * 0.11, lodD); let n2 = textureSampleLevel(noi, noiS, vec2f(x * 0.9, y * 0.13) * 0.09 + 0.37, max(lodD - 2.0, 0.0));
      let lane = abs(abs(x) - 1.72); let track = exp(-sq((lane - 0.78) * 3.2)); let pc = floor(y / 23.0); let patchy = step(0.72, h21(vec2f(pc, floor(x / 3.44 + 5.0))));
      var a = 0.050 + 0.034 * (n1.x - 0.5) * 2.0 + 0.02 * (n2.y - 0.5); a = mix(a, a * 0.62, patchy); a = mix(a, a * 0.80, track);
      rough = clamp(0.60 - 0.16 * track - 0.10 * n2.x + 0.10 * (n1.y - 0.5) - 0.06 * patchy, 0.34, 0.8); alb = vec3f(a, a * 0.985, a * 0.96); ret = 0.0150 * (0.65 + 0.7 * n1.x) * (1.0 - 0.3 * patchy);
      let e = 0.012 + dist * 0.0009; var paint = max(ln(x, -3.42 * tint.x, 0.075, e), ln(x, 3.42, 0.075, e)); paint = max(paint, ln(x, 0.0, 0.075, e) * step(fract(y / 20.0), 0.42));
      let q = floor(y / 360.0); let yy = y - (q * 360.0 + 180.0);
      if (abs(yy) < 3.0 && (tint.x > 0.97 || x > 0.0)) { let lx = abs(x) - 1.72; if (abs(lx) < 1.0) { let sx = select(lx, -lx, x < 0.0); let g = textureSampleLevel(atlas, atlasS, vec2f(${SIXTY.u0} + (sx * 0.5 + 0.5) * ${SIXTY.du}, ${SIXTY.v0} + (0.5 - yy / 6.0) * ${SIXTY.dv}), 0.0).r; paint = max(paint, g); } }
      if ((tint.y < 0.5 && x < -0.1) || (tint.z < 0.5 && x > 3.52)) { let f = fract((y + abs(x + select(0.0, -3.42, tint.z < 0.5)) * 1.4) / 2.4); paint = max(paint, smoothstep(0.0, e * 1.5, f) * (1.0 - smoothstep(0.40, 0.40 + e * 1.5, f))); }
      paint *= 0.50 + 0.5 * smoothstep(0.25, 0.6, n1.z + 0.2 * n2.z);
      alb = mix(alb, vec3f(0.62, 0.61, 0.56), paint); ret = mix(ret, 0.135, paint); rough = mix(rough, 0.5, paint);
      skin = mix(alb, vec3f(0.057, 0.056, 0.0545), 0.55 * (1.0 - paint)); lift = 1.7; let jd = (0.5 - abs(fract(y / 42.0) - 0.5)) * 42.0; let j = 1.0 - smoothstep(0.13, 0.17, jd); alb = mix(alb, vec3f(0.16), j); skin = mix(skin, vec3f(0.09), j); rough = mix(rough, 0.36, j); ret = mix(ret, 0.03, j);
      if (wx.x > 0.002) { // wet: darker, and a mirror where the water fills the grain. First in the tracks, and most of all where it stands.
        let w = wx.x * damp(s, cellT); let n3 = textureSampleLevel(noi, noiS, vec2f(x * 0.062, y * 0.0115) + 0.6, 0.0); let deep = smoothstep(0.66 - 0.26 * wx.y, 0.80 - 0.18 * wx.y, 0.7 * n3.x + 0.3 * n1.z + 0.12 * track);
        let k = clamp(0.30 + 0.30 * track + 0.22 * (n1.x - 0.5) + 0.12 * n2.x + 0.60 * deep * (0.25 + 0.75 * wx.y), 0.0, 1.0) * (1.0 - 0.35 * paint); shine = w * k;
        alb *= 1.0 - 0.50 * w * (1.0 - 0.5 * paint); skin *= 1.0 - 0.45 * w * (1.0 - 0.5 * paint); ret *= 1.0 - 0.80 * w; rough = mix(rough, sqrt(mix(0.20, 0.045, k)), min(1.0, w * 1.3)); f0 = mix(f0, 0.022, w); }
      break; }
    case 2: { // concrete parapet
      let n1 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.35, uv.x * 0.05), lodD * 0.7); let n2 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.02, uv.x * 0.21), 0.0);
      alb = vec3f(0.150, 0.146, 0.135) * (0.45 + 0.75 * n1.x) * (0.7 + 0.5 * n2.y); alb *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.03, abs(fract(uv.y / 5.0) - 0.5) * 5.0)); alb *= mix(0.55, 1.0, smoothstep(0.0, 0.5, uv.x)); rough = 0.75; ret = 0.011; lift = 1.9; if (wx.x > 0.002) { let w = wx.x * damp(s, cellT); alb *= 1.0 - 0.38 * w; rough -= 0.30 * w; ret *= 1.0 - 0.6 * w; } break; }
    case 3: { // sound barrier: ribbed panels between posts
      let r = sin(uv.x * 38.0); let post = 1.0 - smoothstep(0.05, 0.075, (0.5 - abs(fract(uv.y / 4.0) - 0.5)) * 4.0); let n1 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.2, uv.x * 0.1), lodD * 0.6);
      alb = mix(vec3f(0.135, 0.15, 0.14) * (0.7 + 0.35 * r) * (0.55 + 0.7 * n1.x), vec3f(0.05), post); rough = 0.42; ret = 0.010; lift = 1.6; break; }
    case 4: { // tunnel wall: dirty tiles, a cable tray
      let n1 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.11, uv.x * 0.09), lodD * 0.6); let n2 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.9, uv.x * 0.06), lodD * 0.7);
      var a = 0.080 * (0.5 + 0.6 * n1.x) * (0.6 + 0.6 * n2.y); a *= mix(0.45, 1.0, smoothstep(0.1, 1.7, uv.x)); a *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.02 + dist * 0.0006, abs(fract(uv.y / 3.0) - 0.5) * 3.0)); a *= 1.0 - 0.7 * ln(uv.x, 3.55, 0.09, 0.02);
      alb = vec3f(a, a * 0.99, a * 0.93); rough = 0.36; ret = 0.010; break; }
    case 5: { let n1 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.05, uv.x * 0.2), lodD * 0.5); alb = vec3f(0.05) * (0.5 + n1.x); rough = 0.85; ret = 0.004; lift = 2.2; break; }
    case 6: { emi = tint * dat.z * (0.35 + 0.65 * smoothstep(0.0, 0.35, V.y * -1.0 + 0.12)) * max(sun.w, step(0.3, tun)); alb = vec3f(0.02); skin = vec3f(0.42, 0.43, 0.42); break; }
    case 7: { alb = vec3f(0.13); rough = 0.42; ret = 0.02; lift = 1.9; break; }
    case 8: { // buildings: some floors still at work, corridor lamps on the flats
      let seed = number; let st = i32(dat.w + 0.5); let cw = select(2.7, 3.4, st == 1); let ch = select(3.5, 2.9, st == 1); let c = vec2f(floor(uv.x / cw), floor(uv.y / ch)); let f = vec2f(fract(uv.x / cw), fract(uv.y / ch));
      alb = tint * 0.16; rough = 0.7; let r1 = h21(c + seed * 17.3); let rf = h11(c.y * 1.7 + seed * 91.7); let warm = h21(c.yx + seed * 5.1);
      // by day one sees what they are made of: tiles, plaster, concrete, and what thirty years of rain have run down it
      let own = tint * mix(vec3f(0.44, 0.43, 0.41), mix(vec3f(0.40, 0.31, 0.24), vec3f(0.30, 0.33, 0.36), h11(seed * 31.0 + 1.0)), step(0.62, h11(seed * 77.0 + 4.0))) * (0.72 + 0.5 * h11(seed * 13.0));
      if (beam.w > 0.0) { let n1 = textureSampleLevel(noi, noiS, vec2f(uv.x * 0.11 + seed * 7.0, uv.y * 0.012), 0.0); let n2 = textureSampleLevel(noi, noiS, uv * 0.045 + seed, lodD * 0.4); skin = own * (0.80 + 0.32 * n1.x) * (0.86 + 0.28 * n2.y); }
      if (st == 2) { if (N.y > 0.5) { skin = vec3f(0.24, 0.24, 0.23) * (0.75 + 0.5 * r1); } break; }
      if (st == 1) { let bal = smoothstep(0.30, 0.34, f.y); let lamp = step(abs(f.x - 0.5), 0.10) * step(abs(f.y - 0.86), 0.035) * step(0.25, r1); let win = step(0.16, f.x) * step(f.x, 0.62) * step(0.36, f.y) * step(f.y, 0.80) * step(0.80, r1);
        skin *= mix(1.12, 0.36, bal); if (beam.w > 0.0) { // and what hangs out to dry
          let q = f.x * 12.0; let one = h21(vec2f(floor(q) + c.x * 13.0, c.y * 3.0 + seed * 7.0)); let wash = step(0.76, fract(r1 * 9.7)) * step(1.4, q) * step(q, 9.6) * step(0.16, fract(q)) * step(0.22, one) * step(0.66 - 0.30 * fract(one * 7.0), f.y) * step(f.y, 0.70);
          skin = mix(skin, mix(mix(vec3f(0.60, 0.60, 0.57), vec3f(0.30, 0.40, 0.52), step(0.62, one)), mix(vec3f(0.08, 0.10, 0.17), vec3f(0.46, 0.13, 0.10), step(0.93, one)), step(0.84, one)), wash); }
        alb *= mix(1.2, 0.5, bal); emi = vec3f(0.86, 1.0, 0.92) * lamp * 420.0 * sun.w + mix(vec3f(1.0, 0.74, 0.42), vec3f(0.9, 1.0, 0.95), step(0.6, warm)) * win * (4.0 + 16.0 * warm); alb += vec3f(0.02) * step(0.25, r1) * bal; emi += vec3f(0.8, 1.0, 0.9) * 1.6 * bal * step(0.25, r1) * exp(-abs(f.x - 0.5) * 5.0);
      } else { let busy = step(0.80 - 0.45 * eup.w, rf); let on = max(step(0.93 - 0.40 * eup.w, r1), busy * step(0.18, r1)); let w = step(0.07, f.x) * step(f.x, 0.93) * step(0.28, f.y) * step(f.y, 0.80); let tubes = 0.55 + 0.9 * smoothstep(0.60, 0.80, f.y);
        emi = mix(vec3f(0.80, 1.0, 0.90), vec3f(1.0, 0.80, 0.55), step(0.82, warm)) * on * w * tubes * (18.0 + 60.0 * h21(c * 1.31 + seed)); alb *= 1.0 - 0.6 * w; rough = mix(0.7, 0.12, w);
        if (beam.w > 0.0) { let pane = w * (1.0 - 0.8 * ln(fract(f.x * 3.0), 0.5, 0.012, 0.02 + dist * road.w * 0.6)); skin = mix(skin, vec3f(0.030, 0.036, 0.040) + vec3f(0.22, 0.21, 0.19) * step(0.62, fract(r1 * 5.3)) * step(0.5, f.y), pane); coat = 0.09 * pane; blur = 0.012; } } // panes, and a blind here and there
      break; }
    case 9: { let t = textureSampleLevel(atlas, atlasS, uv, clamp(lodD - 1.5, 0.0, 3.0)); alb = t.rgb * 0.5; sheet = dat.z * (0.12 + dot(t.rgb, vec3f(0.33))); emi = t.rgb * dat.w; rough = 0.5; lift = 1.3; break; }
    case 10: { let t = textureSampleLevel(atlas, atlasS, uv, clamp(lodD - 2.0, 0.0, 3.0)); emi = t.rgb * tint * dat.z; alb = vec3f(0.02); skin = t.rgb * tint * 0.48 + 0.035; break; }
    case 11: { alb = tint * 0.3; sheet = dat.z; break; }
    case 12: { emi = tint * dat.z * smoothstep(-0.2, 0.7, sin(time * 2.6 + dat.w * 6.28)) * max(sun.w, 0.12); alb = vec3f(0.02); skin = 0.12 + tint * 0.2; break; }
    case 13: { emi = tint * dat.z * max(sun.w, max(step(0.3, tun), step(dat.z, 60.0))); alb = vec3f(0.02); skin = 0.10 + tint * 0.4; break; }
    // From here on things are lit by lamps of their own, which are not in the table: what those do to them is worked out here.
    case 15: { // the harbour: black water that draws every light on the far shore out into a column
      let d = -V; let down = max(-d.y, 0.0005); let n1 = textureSampleLevel(noi, noiS, uv * 0.017 + time * vec2f(0.0052, 0.0031), lodD * 0.45); let n2 = textureSampleLevel(noi, noiS, uv * vec2f(0.071, 0.057) - time * vec2f(0.0093, 0.0061), lodD * 0.7);
      let l = shore(atan2(d.x, d.z) + (n2.x - 0.5) * min(0.2 * down, 0.03)); let wide = 0.0016 + 0.05 * down;
      let F = 0.02 + 0.98 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0); let wave = 0.25 + 1.5 * smoothstep(0.35, 0.75, 0.5 * n1.x + 0.5 * n2.y);
      emi = vec3f(0.105, 0.082, 0.068) * F * (0.45 + wave * 0.65) + l.rgb * F * wave * exp(-sq(l.w / wide)) * 13.0 * exp(-down * 12.0);
      if (beam.w > 0.0) { // by day it is what the sky is, more of it the flatter one looks, and what is in it: green, and brown close to the shore
        let calm = 1.0 / (1.0 + dist * 0.0035); let w1 = textureSampleLevel(noi, noiS, uv * 0.043 + time * vec2f(0.011, 0.006), lodD * 0.6); let w2 = textureSampleLevel(noi, noiS, uv * 0.19 - time * vec2f(0.016, 0.021), lodD);
        let Nw = normalize(vec3f((n1.x - 0.5) * 0.20 + (w1.y - 0.5) * 0.34 * calm + (w2.x - 0.5) * 0.30 * calm, 1.0, (n1.y - 0.5) * 0.20 + (w1.z - 0.5) * 0.34 * calm + (w2.y - 0.5) * 0.30 * calm)); var Rw = reflect(-V, Nw); Rw = normalize(vec3f(Rw.x, abs(Rw.y) + 0.015, Rw.z));
        let Fw = 0.02 + 0.98 * pow(1.0 - clamp(dot(Nw, V), 0.0, 1.0), 5.0); let past = sunlit(P, vec3f(0.0, 1.0, 0.0), sunNear, sunFar, nearT, farT, pick);
        emi += skyAt(Rw, skyT, skyS, sun, grey) * Fw * 0.92 + (1.0 - Fw) * mix(vec3f(0.006, 0.026, 0.034), vec3f(0.020, 0.052, 0.050), 0.6 * n2.z) * (eup.rgb + beam.rgb * past * max(sun.y, 0.0)) / PI + beam.rgb * past * min(ggx(Nw, V, sun.xyz, 0.11 + 0.10 * (1.0 - calm), 0.02), 6.0); }
      alb = vec3f(0.004); break; }
    case 16: { // the lattice of the red tower. uv: across from -1 to 1, and panels; dat.z is half its width here, dat.w the height
      let w = max(dat.z, 0.3); let px = max(dist * road.w, 0.004); let x = uv.x; let v = fract(uv.y); let k = 2.0 * v - 1.0; let t = 0.20 + w * 0.016;
      var a = 1.0 - (1.0 - cover((1.0 - abs(x)) * w, 0.35 + w * 0.045, px)) * (1.0 - cover(abs(x - k) * w * 0.72, t, px)) * (1.0 - cover(abs(x + k) * w * 0.72, t, px)) * (1.0 - cover(min(v, 1.0 - v) * w * 2.0, t, px));
      if (w > 3.0) { a = 1.0 - (1.0 - a) * (1.0 - 0.7 * cover(abs(abs(x) - 0.5) * w, t * 0.7, px)); } if (w < 3.0) { a = max(a, 0.55); }
      if (pick > a) { discard; return vec4f(0.0); } alb = vec3f(0.02); let h = dat.w; let band = step(0.5, fract(h / 66.0 + 0.1));
      skin = mix(vec3f(0.56, 0.10, 0.025), vec3f(0.60, 0.58, 0.54), band); emi = sun.w * mix(vec3f(1.0, 0.21, 0.025), vec3f(1.0, 0.47, 0.15), band) * (46.0 + 60.0 * exp(-h / 90.0) + 60.0 * exp(-abs(h - 158.0) / 16.0) + 50.0 * exp(-abs(h - 262.0) / 20.0)); break; }
    case 17: { // painted steel under floodlights: tint, how bright, and whether the light comes from the foot of it. uv is in metres
      let n1 = textureSampleLevel(noi, noiS, uv * 0.031, lodD * 0.4); let k = select(0.26 + 1.05 / (1.0 + sq((uv.y - 5.0) / 24.0)), 1.0, dat.w > 0.5);
      emi = tint * dat.z * k * (0.36 + 0.64 * abs(dot(N, normalize(vec3f(0.62, 0.22, 0.75))))) * (0.72 + 0.5 * n1.x) * (1.0 - 0.3 * ln(fract(uv.y / 6.0), 0.5, 0.012, 0.01 + dist * road.w / 6.0) ); alb = vec3f(0.02); skin = tint * 0.55 * (0.72 + 0.4 * n1.x); break; }
    case 18: { // warning: yellow and black, made to be seen in headlights
      let e = 0.01 + dist * road.w; let f = select(fract((uv.y + abs(uv.x) * 0.55) * 1.9), fract(uv.y * 2.3), dat.z > 0.5); let y = smoothstep(0.0, e * 2.0, f) * (1.0 - smoothstep(0.5, 0.5 + e * 2.0, f));
      alb = mix(vec3f(0.02), vec3f(0.62, 0.40, 0.03), y); rough = 0.5; ret = 0.05; sheet = 22.0 * y; break; }
    case 19: { // the works. dat.w: 0 a frame full of pipes, 1 a still, 2 a tank. A lamp on every landing
      let kind = i32(dat.w + 0.5); let cs = select(select(vec2f(3.1, 3.4), vec2f(2.9, 5.2), kind == 1), vec2f(6.0, 4.6), kind == 2); var q = uv / cs; if (kind == 2) { q.y -= q.x * 0.16; } let id = floor(q); let f = (fract(q) - 0.5) * cs; let r1 = h21(id + number * 91.0); let px = dist * road.w;
      let d = length(f - vec2f((r1 - 0.5) * cs.x * 0.5, cs.y * 0.24)); let on = step(select(0.34, 0.46, kind == 2), r1); let col = select(vec3f(1.0, 0.66, 0.30), vec3f(0.86, 1.0, 0.92), fract(r1 * 7.0) > 0.62);
      let pipe = select(0.5 + 0.5 * sin(uv.x * 9.0 + 2.0 * sin(uv.y * 0.9)), 0.75, kind > 0); let deck = 1.0 - 0.55 * ln(f.y, -cs.y * 0.42, 0.10, 0.05 + px);
      emi = col * on * (2300.0 * cover(d, 0.11, max(px, 0.05)) + 9.0 * pipe * deck / (1.0 + d * d * 2.2)) + vec3f(0.42, 0.33, 0.22) * pipe * deck * (0.35 + 0.65 * h11(id.y + number * 31.0)); alb = vec3f(0.03); skin = mix(vec3f(0.42, 0.42, 0.40), vec3f(0.30, 0.22, 0.16), 0.6 * h11(id.y * 3.0 + number * 7.0)) * (0.35 + 0.65 * pipe) * deck; break; }
    case 20: { // boxes from all over the world, stacked, in the light of the masts
      let c = vec2f(floor(uv.x / 12.2), floor(uv.y / 2.6)); let f = vec2f(fract(uv.x / 12.2) * 12.2, fract(uv.y / 2.6) * 2.6); let e = 0.03 + dist * road.w; let r1 = h21(c + number * 13.7); let px = dist * road.w;
      var a = vec3f(0.34, 0.085, 0.045); if (r1 > 0.24) { a = vec3f(0.05, 0.13, 0.24); } if (r1 > 0.42) { a = vec3f(0.34, 0.33, 0.30); } if (r1 > 0.62) { a = vec3f(0.36, 0.17, 0.03); } if (r1 > 0.78) { a = vec3f(0.045, 0.16, 0.10); } if (r1 > 0.90) { a = vec3f(0.10, 0.10, 0.11); }
      let rib = 1.0 - 0.3 * clamp(1.0 - px * 8.0, 0.0, 1.0) * (0.5 + 0.5 * sin(uv.x * 22.0)); let gap = smoothstep(0.02, 0.02 + e, min(f.x, 12.2 - f.x)) * smoothstep(0.02, 0.02 + e, min(f.y, 2.6 - f.y)); let n1 = textureSampleLevel(noi, noiS, uv * 0.03 + number, 0.0);
      emi = a * rib * gap * vec3f(1.0, 0.76, 0.48) * (2.0 + 9.0 * n1.x * n1.x) * (0.45 + 0.55 * abs(N.x) + 0.25 * abs(N.z)); alb = vec3f(0.02); skin = a * rib * gap * (0.9 + 0.7 * n1.x); break; }
    case 21: { let b = step(0.5, fract(uv.y / 26.0)); skin = mix(vec3f(0.60, 0.58, 0.54), vec3f(0.52, 0.07, 0.035), b); emi = mix(vec3f(0.62, 0.58, 0.52), vec3f(0.60, 0.07, 0.035), b) * (0.30 + 1.6 * exp(-uv.y / 26.0)) * (0.4 + 0.6 * abs(N.x)); alb = vec3f(0.02); break; }
    case 22: { // the flare
      let t = time * 1.7 + dat.w; let n1 = textureSampleLevel(noi, noiS, vec2f(uv.x * 0.10 + dat.w, uv.y * 0.16 - t * 0.22), 0.0); let x = uv.x + (n1.x - 0.5) * 1.5 * uv.y + 0.22 * uv.y * sin(t * 1.3); let w = 0.42 * sqrt(uv.y + 0.02) * (1.0 - uv.y) * (1.2 + 0.6 * n1.y) * 1.7; let k = (1.0 - smoothstep(w * 0.3, w + 0.02, abs(x))) * (0.75 + 0.25 * sin(t * 9.0));
      if (pick > k) { discard; return vec4f(0.0); } emi = mix(tint, vec3f(1.0, 0.72, 0.32), k * k * (1.0 - uv.y)) * dat.z * k; alb = vec3f(0.02); break; }
        case 25: { // the floor of the garage: sealed concrete, rubbed black where the tyres go. dat.z: 1 the ramp, with rings pressed into it, 2 the street
      let n1 = textureSampleLevel(noi, noiS, uv * 0.17, lodD); let n2 = textureSampleLevel(noi, noiS, uv * vec2f(0.43, 0.045) + 0.31, lodD * 0.5); let e = 0.004 + dist * road.w; var a = 0.115 * (0.60 + 0.55 * n1.x) * (0.72 + 0.45 * n2.y); rough = 0.27 + 0.26 * n1.y; f0 = 0.05; ret = 0.006;
      a *= 1.0 - 0.5 * exp(-sq((abs(uv.x) - 0.74) * 5.0)) * (0.4 + 0.8 * n2.x);
      if (dat.z < 0.5) { let d = abs(fract(uv.x / 3.1) - 0.5) * 3.1; let wear = 0.35 + 0.65 * smoothstep(0.30, 0.62, n1.z + 0.15 * n2.z); let bay = max(ln(d, 0.0, 0.05, e) * step(2.3, uv.y) * step(uv.y, 8.9), ln(uv.y, 8.9, 0.05, e) * step(d, 0.35)); let arrow = step(abs(uv.x), 0.085 + 0.42 * clamp((15.9 - uv.y) / 1.1, 0.0, 1.0) * step(14.8, uv.y)) * step(12.4, uv.y) * step(uv.y, 15.9);
        a = mix(a, 0.52, max(bay, arrow) * wear); a *= 1.0 - 0.55 * exp(-sq(length((uv - vec2f(round(uv.x / 3.1) * 3.1, 7.2)) * vec2f(1.0, 0.7)) * 1.5)) * n1.w; a *= 0.45 + 0.55 * smoothstep(0.0, 0.7, 7.7 - abs(uv.x)); a *= 0.5 + 0.5 * smoothstep(0.5, 1.6, uv.y); }
      if (dat.z > 0.5 && dat.z < 1.5) { let q = (fract(uv / 0.46) - 0.5) * 0.46; let ring = ln(length(q), 0.15, 0.016, e) * min(1.0, 0.03 / e); a *= 1.0 - 0.55 * ring; rough = 0.62; f0 = 0.03; }
      if (dat.z > 1.5) { a *= 0.45; rough = 0.55; }
      if (wx.x > 0.002) { var w = wx.x * damp(s, cellT); if (dat.z < 0.5) { w *= w * w; } let k = clamp(0.35 + 0.5 * n1.y + 0.4 * (n2.x - 0.5), 0.0, 1.0); shine = w * k; a *= 1.0 - 0.45 * w; rough = mix(rough, sqrt(mix(0.20, 0.05, k)), w); f0 = mix(f0, 0.022, w); ret *= 1.0 - 0.6 * w; }
      alb = vec3f(a, a * 0.985, a * 0.95); lift = 1.7; break; }
    case 29: { // the parking area: asphalt with its bays painted on, and a pavement of slabs. uv: metres to the right and along; dat.z: where it begins; dat.w: 1 the pavement
      let x = uv.x; let y = uv.y - dat.z; let e = 0.004 + dist * road.w; let n1 = textureSampleLevel(noi, noiS, uv * 0.13, lodD); let n2 = textureSampleLevel(noi, noiS, uv * vec2f(0.071, 0.039) + 0.21, lodD * 0.5);
      var a = 0.058 * (0.55 + 0.75 * n1.x) * (0.55 + 0.85 * n2.y); rough = 0.80 - 0.22 * n1.y; f0 = 0.04; ret = 0.012; var paint = 0.0;
      if (dat.w > 0.5) { let q = abs(fract(uv / 0.4) - 0.5) * 0.4; a = 0.135 * (0.6 + 0.7 * n1.x) * (0.75 + 0.4 * h21(floor(uv / 0.4))) * (1.0 - 0.45 * max(ln(q.x, 0.2, 0.006, e), ln(q.y, 0.2, 0.006, e))); }
      else {
        let ly = abs(y - round(y / 2.6) * 2.6); let rows = step(5.6, x) * step(x, 15.85) * step(7.7, y) * step(y, 202.9); let q = y + (x - 24.0) * 0.55; let lq = abs(q - round(q / 5.2) * 5.2); let big = step(24.0, x) * step(x, 38.6) * step(7.7, y) * step(y, 196.0);
        let ay = fract((y + 9.0) / 58.0) * 58.0; let arrow = step(abs(x - 0.2), 0.075 + 0.36 * clamp((4.6 - ay) / 1.5, 0.0, 1.0) * step(3.1, ay)) * step(0.4, ay) * step(ay, 4.6);
        paint = max(max(ln(ly, 0.0, 0.055, e) * rows, ln(x, 10.7, 0.055, e) * step(7.7, y) * step(y, 202.9)), max(max(ln(lq, 0.0, 0.07, e) * big, arrow), ln(x, -4.55, 0.055, e) * step(fract(y / 5.0), 0.5) * step(34.0, y) * step(y, 176.0)));
        paint *= 0.28 + 0.72 * smoothstep(0.30, 0.60, n1.z + 0.18 * n2.z); a = mix(a, 0.50, paint);
        // what cars have left there: oil under every bay, and rubber where they turn
        let c = vec2f(select(13.2, 8.2, x < 10.7) - x, (floor(y / 2.6) + 0.5) * 2.6 - y); a *= 1.0 - 0.6 * rows * exp(-dot(c, c) * 1.4) * smoothstep(0.25, 0.7, h21(floor(vec2f(y / 2.6, x / 5.1)) + 3.0)); a *= 1.0 - 0.22 * exp(-sq((abs(x + 0.2) - 0.8) * 3.0)); }
      if (wx.x > 0.002) { let w = wx.x * damp(s, cellT); let deep = smoothstep(0.66 - 0.26 * wx.y, 0.80 - 0.18 * wx.y, 0.65 * n2.x + 0.35 * n1.z); let k = clamp(0.30 + 0.35 * (n1.y - 0.3) + 0.65 * deep * (0.25 + 0.75 * wx.y), 0.0, 1.0) * (1.0 - 0.35 * paint); shine = w * k; a *= 1.0 - 0.48 * w * (1.0 - 0.5 * paint); rough = mix(rough, sqrt(mix(0.20, 0.045, k)), min(1.0, w * 1.3)); f0 = mix(f0, 0.022, w); ret *= 1.0 - 0.8 * w; }
      alb = vec3f(a, a * 0.985, a * 0.95); skin = mix(alb, vec3f(0.060, 0.059, 0.057) * select(1.0, 2.2, dat.w > 0.5), 0.6 * (1.0 - paint) * (1.0 - 0.6 * wx.x)); lift = 1.6; break; }
    case 26: { // its walls: paint up to the hips, whitewash above, and what has run down them since. dat.z: 1 for a wall across, 2 bare concrete
      let q = select(uv, uv.yx, dat.z > 0.5); let n1 = textureSampleLevel(noi, noiS, vec2f(q.y * 0.31, q.x * 0.27), lodD * 0.7); let n2 = textureSampleLevel(noi, noiS, vec2f(q.y * 0.55, q.x * 0.045) + 0.17, 0.0); let e = 0.004 + dist * road.w;
      let low = 1.0 - smoothstep(1.2 - e, 1.2 + e, q.x); alb = mix(vec3f(0.27, 0.265, 0.24), vec3f(0.085, 0.135, 0.12), low) * (0.62 + 0.42 * n1.x) * (0.55 + 0.65 * n2.y); alb = mix(alb, vec3f(0.34, 0.05, 0.03), ln(q.x, 1.23, 0.03, e) * 0.7);
      alb *= mix(0.42, 1.0, smoothstep(0.0, 0.45, q.x)) * (1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.012 + dist * 0.0004, abs(fract(q.y / 2.7) - 0.5) * 2.7))); rough = 0.55 - 0.2 * low; ret = 0.007;
      if (dat.z > 1.5) { alb = vec3f(0.125, 0.12, 0.11) * (0.5 + 0.7 * n1.x) * (0.7 + 0.45 * n2.x); rough = 0.8; ret = 0.004; }
      break; }
    case 27: { // the shutter: painted steel slats, rusty along the bottom
      let n1 = textureSampleLevel(noi, noiS, uv * vec2f(0.21, 0.35), lodD * 0.5); let n2 = textureSampleLevel(noi, noiS, uv * vec2f(0.9, 0.06), 0.0); let e = 0.004 + dist * road.w; let slot = ln(fract(uv.y / 0.1) - 0.5, -0.5, 0.06, 0.05 + e * 6.0) + ln(fract(uv.y / 0.1) - 0.5, 0.5, 0.06, 0.05 + e * 6.0);
      alb = mix(vec3f(0.215, 0.225, 0.215), vec3f(0.16, 0.075, 0.035), smoothstep(0.55, 0.85, n1.x + 0.5 * exp(-uv.y * 3.0))) * (0.6 + 0.55 * n2.y) * (1.0 - 0.6 * min(slot, 1.0) * min(1.0, 0.02 / e)); rough = 0.42; f0 = 0.09; ret = 0.012; break; }
    case 28: { let k = h11(floor(time * 15.0)); emi = tint * dat.z * select(0.05, 1.0, k > 0.34 && h11(floor(time * 1.3)) > 0.22); alb = vec3f(0.02); break; }
        case 23: { let t = textureSampleLevel(panelT, panelS, uv, clamp(lodD - 3.6, 0.0, 3.0)).rgb; emi = t * t * dat.z; alb = vec3f(0.02); break; }     // its clock, which is the one on your dashboard
    // ---- the circuit
    case 62: { // The track. uv: metres to the right and along; tint.x: where the line is that everybody takes, tint.y: how hard they brake and turn there; dat.z: 1 the pits
      let x = uv.x; let y = uv.y; let n1 = textureSampleLevel(noi, noiS, uv * 0.15, lodD); let n2 = textureSampleLevel(noi, noiS, vec2f(x * 0.31, y * 0.021) + 0.37, max(lodD - 2.0, 0.0)); let n3 = textureSampleLevel(noi, noiS, vec2f(x * 0.93, y * 0.006) + 0.11, 0.0); let e = 0.006 + dist * road.w * 0.8;
      var a = 0.070 + 0.034 * (n1.x - 0.5) + 0.018 * (n2.y - 0.5); var paint = 0.0; var worn = 0.0; rough = 0.68 + 0.12 * (n1.y - 0.5); ret = 0.0135 * (0.6 + 0.8 * n1.x);
      if (dat.z < 0.5) { let off = x - (tint.x - 0.5) * 11.2; worn = clamp((0.62 * exp(-sq(off * 0.55)) + 0.30 * exp(-sq((abs(off) - 0.76) * 2.4))) * (0.35 + 0.85 * tint.y) * (0.6 + 0.8 * n2.x) + 0.45 * tint.y * smoothstep(0.60, 0.80, n3.y) * exp(-sq(off * 0.28)), 0.0, 0.85);
        a *= 1.0 - 0.80 * worn; rough -= 0.24 * worn; ret *= 1.0 - 0.6 * worn;
        let ey = 0.02 + dist * road.w * 5.0; let g = y - 13.0; let row = floor(g / 9.0); let f = g - row * 9.0; let own = select(-2.7, 2.7, fract(row * 0.5) > 0.25); let grid = step(0.0, row) * step(row, 7.5) * max(ln(f, 8.0, 0.075, ey) * step(abs(x - own), 1.25), ln(abs(x - own), 1.25, 0.06, e) * step(6.4, f) * step(f, 8.0));
        paint = max(max(ln(abs(x), 5.32, 0.075, e), ln(y, 96.0, 0.17, ey)), grid) * (0.45 + 0.55 * smoothstep(0.25, 0.55, n1.z + 0.2 * n2.z)) * (1.0 - 0.5 * worn);
      } else { a = 0.088 * (0.6 + 0.7 * n1.x) * (0.65 + 0.6 * n2.y); let slab = abs(fract(y / 6.0) - 0.5) * 6.0; a *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.02 + e, slab)); paint = max(ln(x, 14.6, 0.06, e), ln(x, 9.3, 0.06, e) * step(fract(y / 6.0), 0.5)) * step(34.0, y) * step(y, 330.0) * (0.4 + 0.6 * n1.z);
        let c = vec2f(x - 17.4, (fract((y - 112.0) / 5.6) - 0.5) * 5.6); a *= 1.0 - 0.55 * exp(-dot(c, c) * 0.9) * step(112.0, y) * step(y, 301.0) * n2.z; }
      a = mix(a, 0.56, paint); ret = mix(ret, 0.09, paint);
      if (wx.x > 0.002) { let w = wx.x * damp(s, cellT); let deep = smoothstep(0.70 - 0.24 * wx.y, 0.84 - 0.18 * wx.y, 0.7 * n2.x + 0.3 * n1.z + 0.06 * worn); let k = clamp(0.32 + 0.22 * (n1.x - 0.4) + 0.65 * deep * (0.25 + 0.75 * wx.y), 0.0, 1.0) * (1.0 - 0.35 * paint); shine = w * k; a *= 1.0 - 0.48 * w * (1.0 - 0.5 * paint); rough = mix(rough, sqrt(mix(0.20, 0.045, k)), min(1.0, w * 1.3)); f0 = mix(f0, 0.022, w); ret *= 1.0 - 0.8 * w; }
      alb = vec3f(a, a * 0.985, a * 0.96); lift = 1.4; break; }
    case 63: { // a kerb: red and white, and black where wheels have been. uv.x: how far out on it
      let n1 = textureSampleLevel(noi, noiS, vec2f(uv.x * 0.4, uv.y * 0.11), lodD); let e = 0.01 + dist * road.w * 3.0; let q = abs(fract(uv.y / 2.4) - 0.5) * 2.4; let b = smoothstep(0.6 - e, 0.6 + e, q);
      alb = mix(vec3f(0.40, 0.030, 0.022), vec3f(0.60, 0.59, 0.55), b) * (0.55 + 0.6 * n1.x) * (1.0 - 0.55 * smoothstep(0.35, 0.75, n1.y) * (1.0 - smoothstep(0.3, 1.0, uv.x))); rough = 0.55; ret = 0.05; if (wx.x > 0.002) { let w = wx.x * damp(s, cellT); rough -= 0.3 * w; alb *= 1.0 - 0.25 * w; shine = 0.35 * w; } break; }
    case 64: { // what grows beside it, and gravel where cars end up: tint.x says how much of it. dat.z: 2 and 3 the fields
      let p = P.xz; let n1 = textureSampleLevel(noi, noiS, p * 0.21, lodD); let n2 = textureSampleLevel(noi, noiS, p * 0.017 + 0.3, 0.0); let n3 = textureSampleLevel(noi, noiS, p * 1.9, lodD + 1.0);
      let g = smoothstep(0.42, 0.52, tint.x + 0.16 * (n1.y - 0.5)) * smoothstep(1.6, 2.1, abs(uv.x) - 5.6); let mown = 0.5 + 0.5 * step(0.5, fract(p.x * 0.05 + p.y * 0.03));
      alb = mix(vec3f(0.052, 0.062, 0.021), vec3f(0.115, 0.096, 0.045), smoothstep(0.35, 0.7, n2.x + 0.3 * (n1.x - 0.5))) * (0.45 + 0.75 * n1.x) * (0.75 + 0.5 * n3.x) * (0.88 + 0.12 * mown); rough = 0.95; f0 = 0.02; ret = 0.010;
      if (dat.z > 1.5) { let row = 0.5 + 0.5 * sin((p.x * 0.42 + p.y * 0.91) * 3.4); let lot = floor(p / vec2f(74.0, 47.0)); alb *= mix(1.0, 0.55 + 0.6 * row, clamp(1.5 - dist * 0.012, 0.0, 1.0)) * (0.55 + 0.7 * h21(lot + 9.0)); }
      if (g > 0.0) { let wave = 0.5 + 0.5 * sin(uv.x * 5.0 + 3.0 * n1.x); alb = mix(alb, vec3f(0.150, 0.136, 0.112) * (0.45 + 0.75 * n1.x) * (0.62 + 0.76 * n3.y) * (0.78 + 0.22 * wave), g); ret = mix(ret, 0.018, g); }
      lift = 1.5; if (wx.x > 0.002) { let w = wx.x * damp(s, cellT); alb *= 1.0 - 0.35 * w; rough -= 0.35 * w; f0 = 0.02; } break; }
    case 65: { // Old tyres in stacks. uv.x: how high, uv.y: along them; dat.z: 1 seen from above, dat.w: 1 the other way round
      let q = select(vec2f(uv.y, uv.x), uv, dat.w > 0.5); let c = q.x / 0.62; let id = floor(c); let f = (fract(c) - 0.5) * 2.0; let row = floor(q.y / 0.212); let v = fract(q.y / 0.212) - 0.5; let e = dist * road.w * 5.0; let near = clamp(1.3 - e * 2.0, 0.0, 1.0);
      let kind = i32(fract(id * 0.125) * 8.0); var ink = vec3f(0.024, 0.023, 0.022); if (kind < 4 && row > 0.5 && row < 3.5) { ink = select(vec3f(0.40, 0.030, 0.022), vec3f(0.52, 0.51, 0.48), kind < 2); }
      alb = ink * (1.0 - near * 0.75 * smoothstep(0.30, 0.5, abs(v))) * sqrt(max(0.06, 1.0 - near * f * f)); if (dat.z > 0.5) { let r = length(vec2f(f, (fract(uv.x / 0.62) - 0.5) * 2.0)); alb = ink * 0.8 * smoothstep(0.42, 0.55, r) * (1.0 - smoothstep(0.92, 1.0, r)); } rough = 0.8; ret = 0.006; break; }
    case 66: { // cedars, black against what light there is. uv: metres across and up; number: a number of its own, dat.w: how high
      let px = max(dist * road.w, 0.01); let n1 = textureSampleLevel(noi, noiS, uv * vec2f(0.11, 0.045) + number * 7.0, log2(max(px * 28.0, 1.0))); let n2 = textureSampleLevel(noi, noiS, uv * vec2f(0.021, 0.0) + number * 3.0, 0.0); let cell = uv.x / 4.1 + number + 0.5 * (n2.y - 0.5); let id = floor(cell); let f = abs(fract(cell) - 0.5) * 2.0; let top = dat.w * (0.55 + 0.42 * h11(id * 3.7 + number * 41.0));
      let up = uv.y / top; let half = (1.30 * (1.0 - pow(max(up, 0.0), 1.35)) + 0.75 * (n1.x - 0.5) * (1.1 - up)) * step(up, 1.0); let edge = min(1.0, min(uv.x, 0.0) + 1.0); let k = clamp((half - f) * 4.0 + 0.5 + 1.1 * (n1.y - 0.5), 0.0, 1.0) * edge * (0.86 + 0.14 * step(up, 0.7)); if (pick > k) { discard; return vec4f(0.0); }
      alb = vec3f(0.026, 0.036, 0.018) * (0.45 + 0.9 * n1.z); if (beam.w > 0.0) { // by day one sees the storeys of its branches: light on top, dark below and towards the trunk
          let g = fract(cell) * 2.0 - 1.0; let own0 = h11(id * 5.1 + number * 23.0); let n3 = textureSampleLevel(noi, noiS, uv * vec2f(0.31, 0.16) + number * 11.0, log2(max(px * 80.0, 1.0))); let lay = fract(uv.y * 0.95 + 1.5 * f + 1.9 * n1.x + 0.9 * n3.y + number * 5.0 + own0 * 3.0); let own = h11(id * 2.3 + number * 17.0); skin = mix(vec3f(0.026, 0.040, 0.016), vec3f(0.052, 0.062, 0.024), own) * (0.38 + 0.95 * lay * (0.5 + 0.7 * n3.x)) * (0.62 + 0.55 * f) * (0.70 + 0.45 * up);
          let T = normalize(cross(vec3f(0.0, 1.0, 0.0), Nin)); N = normalize(T * g * 0.9 + vec3f(0.0, 0.40 + 0.35 * (lay - 0.5), 0.0) + normalize(vec3f(V.x, 0.0, V.z)) * 0.55); leaf = 0.35; } else { N = normalize(N + vec3f(n1.x - 0.5, 0.55, n1.y - 0.5)); }
      rough = 0.95; f0 = 0.02; ret = 0.004; lift = 1.9; break; }
    case 67: { // a fence of wire
      let px = max(dist * road.w, 0.002); let a = uv.x * 0.7071 + uv.y * 0.7071; let b = uv.x * 0.7071 - uv.y * 0.7071; let k = max(cover(abs(fract(a / 0.055) - 0.5) * 0.055, 0.0021, px), cover(abs(fract(b / 0.055) - 0.5) * 0.055, 0.0021, px)); if (pick > min(0.5, k)) { discard; return vec4f(0.0); } alb = vec3f(0.16); rough = 0.5; f0 = 0.1; ret = 0.01; break; }
    // ---- out of town
    case 80: { // The ground. dat.z: how much of it is woods, dat.w: how much rice fields. Steep, it is rock; close to the water, sand.
      let p = P.xz; let n1 = textureSampleLevel(noi, noiS, p * 0.13, lodD); let p2 = vec2f(p.x * 0.80 - p.y * 0.60, p.x * 0.60 + p.y * 0.80); let n2 = textureSampleLevel(noi, noiS, p * 0.0047 + 0.3, 0.0); let n3 = textureSampleLevel(noi, noiS, p * 1.1, lodD + 1.0); let n5 = textureSampleLevel(noi, noiS, p2 * 0.0171 + 0.7, max(lodD - 4.5, 0.0)); let n4 = 0.5 * n5 + 0.5 * textureSampleLevel(noi, noiS, p2.yx * 0.0083 + 0.2, max(lodD - 5.5, 0.0)); let fine = clamp(1.6 - dist * 0.012, 0.0, 1.0);
      alb = mix(vec3f(0.056, 0.074, 0.024), vec3f(0.128, 0.110, 0.052), smoothstep(0.32, 0.68, n2.x + 0.35 * (n1.x - 0.5))) * (0.62 + 0.62 * n1.x) * mix(1.0, 0.70 + 0.62 * n3.x, fine);
      let wood = clamp(dat.z, 0.0, 1.0); if (wood > 0.01) { // from close by what lies under the trees, and from far away their tops, a few of them red already
        let turned = smoothstep(0.54, 0.66, n4.y * 0.55 + n2.y * 0.45); let tops = mix(vec3f(0.030, 0.046, 0.017), mix(vec3f(0.075, 0.074, 0.020), vec3f(0.140, 0.050, 0.016), step(0.56, n4.z)), 0.75 * turned) * (0.50 + 0.95 * n1.x * n1.x + 0.35 * n4.x);
        let litter = mix(vec3f(0.066, 0.045, 0.025), vec3f(0.090, 0.050, 0.020), n4.y) * (0.55 + 0.75 * n1.y) * mix(1.0, 0.7 + 0.6 * n3.y, fine); let off = smoothstep(26.0, 90.0, dist); alb = mix(alb, mix(litter, tops, off), smoothstep(0.35, 0.65, wood + 0.3 * (n1.z - 0.5)));
        N = normalize(N + vec3f(n1.x - 0.5, 0.0, n1.y - 0.5) * 1.5 * off * wood); }
      if (dat.w > 0.02) { // fields, each with a low bank of grass round it. In October some of the rice still stands, and the rest is cut
        let q = vec2f(p.x * 0.978 - p.y * 0.208, p.x * 0.208 + p.y * 0.978) / vec2f(27.0, 61.0); let id = floor(q); let f = (fract(q) - 0.5) * vec2f(27.0, 61.0); let edge = min(13.5 - abs(f.x), 30.5 - abs(f.y)); let k = h21(id + 7.0); let row = 0.5 + 0.5 * sin(f.x * 20.9); let near = clamp(1.4 - dist * 0.035, 0.0, 1.0);
        var c = mix(vec3f(0.150, 0.120, 0.066), vec3f(0.110, 0.088, 0.052), row * near) * (0.75 + 0.5 * n1.x); if (k > 0.62) { c = vec3f(0.270, 0.198, 0.056) * (0.70 + 0.5 * n1.y) * mix(1.0, 0.72 + 0.5 * n3.x, near); } if (k > 0.86) { c = vec3f(0.062, 0.086, 0.024) * (0.65 + 0.7 * n1.x) * mix(0.9, 0.55 + 0.8 * row, near); } if (k < 0.12) { c = vec3f(0.074, 0.058, 0.043) * (0.6 + 0.8 * n1.x); }
        let e = 0.1 + dist * road.w * 3.0; let there = smoothstep(1.0, 1.0 + e, edge); alb = mix(alb, mix(alb * 0.95, c * mix(0.62, 1.0, smoothstep(1.0, 1.9, edge)), there), dat.w); }
      let steep = smoothstep(0.52, 0.74, 1.0 - N.y + 0.16 * (n1.y - 0.5)); if (steep > 0.0) { let lay = textureSampleLevel(noi, noiS, vec2f((p.x + p.y) * 0.05, P.y * 0.42), lodD * 0.5); alb = mix(alb, vec3f(0.128, 0.114, 0.095) * (0.45 + 0.9 * lay.x) * (0.75 + 0.5 * n1.x), steep); }
      let sand = (1.0 - smoothstep(-2.4, -0.7, P.y + 1.2 * (n1.x - 0.5))) * smoothstep(-525.0, -565.0, p.y) * step(p.x, -1400.0) * (1.0 - steep); if (sand > 0.0) { let wet = 1.0 - smoothstep(-4.9, -4.1, P.y + 0.5 * (n4.x - 0.5)); alb = mix(alb, vec3f(0.225, 0.186, 0.132) * (0.80 + 0.3 * n1.x) * mix(1.0, 0.85 + 0.3 * n3.x, fine) * (1.0 - 0.55 * wet), sand); rough = mix(0.95, 0.30, sand * wet); }
      rough = max(rough, 0.3); if (sand <= 0.0) { rough = 0.95; } f0 = 0.02; ret = 0.010; lift = 1.35; if (wx.x > 0.002) { let w = wx.x * damp(s, cellT); alb *= 1.0 - 0.32 * w; rough = min(rough, 1.0 - 0.35 * w); } break; }
    case 81: { // Something that grows, by itself. uv: from -1 to 1 across, and from its foot to its top; number: a number of its own; dat.w: 0 a round tree, 1 a pine, 2 a bush, 3 a strip of tall grass
      let kind = i32(dat.w + 0.5); let sd = number * 37.0; let px = max(dist * road.w, 0.004); let lod = clamp(log2(px * 40.0), 0.0, 5.0); var k = 0.0; var c = tint; N = normalize(N * 0.45 + vec3f(0.0, 0.8, 0.0));
      if (kind == 4) { // a hedge that somebody cuts. uv: up, and along
        let n1 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.9, uv.x * 1.1), lod * 0.6); let n2 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.21, 0.3), 0.0); k = step(uv.x + 0.22 * (n1.x - 0.5), 0.62 + 0.22 * n2.y); c = tint * (0.45 + 1.1 * n1.y) * (0.6 + 0.6 * uv.x); leaf = 0.5; }
      else if (kind == 3) { let q = uv.x * 5.2; let id = floor(q); let f = fract(q) - 0.5; let r1 = h11(id * 1.7 + sd); let top = 0.55 + 0.45 * r1; let bend = 0.75 * (r1 - 0.35) * uv.y * uv.y + 0.05 * sin(time * 1.6 + id) * uv.y; let plume = smoothstep(top - 0.30, top - 0.20, uv.y) * smoothstep(top, top - 0.08, uv.y); let n1 = textureSampleLevel(noi, noiS, vec2f(uv.x * 0.9, uv.y * 0.35 + sd), lod);
        k = max(step(abs(f - bend), mix(0.06, 0.24, plume) * (0.4 + 1.1 * n1.x)) * step(uv.y, top) * step(0.25, r1), step(uv.y, 0.50 * (0.5 + 0.9 * n1.y)) * step(0.36, n1.z)); c = mix(vec3f(0.092, 0.092, 0.034), tint, plume * 0.9) * (0.50 + 0.85 * n1.y); leaf = 0.6; }
      else { let n1 = textureSampleLevel(noi, noiS, vec2f(uv.x * 0.29, uv.y * 0.31) + sd, lod * 0.5); let n2 = textureSampleLevel(noi, noiS, vec2f(uv.x * 1.05, uv.y * 1.1) + sd * 1.7, lod); let n3 = textureSampleLevel(noi, noiS, vec2f(uv.x * 0.21, uv.y * 0.6) + sd * 0.3, 0.0);
        if (kind == 1) { // a pine by the sea: a trunk that leans away from the wind, and flat cushions of needles
          let way = 0.75 * (h11(sd) - 0.5); let lean = way * uv.y * uv.y + 0.10 * sin(uv.y * 7.0 + sd); let trunk = step(abs(uv.x - lean), 0.034 * (1.35 - uv.y)) * step(uv.y, 0.88); var most = -1.0; var at2 = vec2f(0.0);
          for (var i = 0; i < 8; i++) { let h1 = h11(f32(i) * 4.7 + sd); let y0 = 0.42 + 0.068 * f32(i); let c2 = vec2f(way * y0 * y0 + (h1 - 0.5) * 1.15 * (1.25 - y0), y0); let d = (uv - c2) / vec2f((0.20 + 0.26 * h11(f32(i) * 9.1 + sd)) * (1.35 - 0.7 * y0), 0.055 + 0.02 * h1); let q = 1.0 - length(d) + 0.75 * (n2.y - 0.5) + 0.35 * (n1.x - 0.5) - 1.6 * smoothstep(0.86, 1.0, abs(uv.x)); if (q > most) { most = q; at2 = d; } }
          let bough = step(0.10, most) * step(0.30, n2.z + 0.8 * most); k = max(trunk, bough); c = mix(vec3f(0.085, 0.055, 0.036), tint * (0.60 + 0.85 * n2.x), bough); let T = normalize(cross(vec3f(0.0, 1.0, 0.0), Nin)); N = normalize(T * clamp(at2.x, -1.0, 1.0) * 0.6 + vec3f(0.0, 0.5 + 0.8 * clamp(at2.y, -1.0, 1.0), 0.0) + normalize(vec3f(V.x, 0.0, V.z)) * 0.5); }
        else { // a crown made of clumps, each of them round, and lit like something round
          let low = select(0.60, 0.44, kind == 2); let tallish = select(0.36, 0.44, kind == 2); var most = -1.0; var at2 = vec2f(0.0); var own = 0.5; let rag = 0.62 * (n2.y - 0.5) + 0.30 * (n1.z - 0.5) - 1.6 * smoothstep(0.86, 1.0, uv.y) - 1.6 * smoothstep(0.84, 1.0, abs(uv.x));
          for (var i = 0; i < 9; i++) { let h1 = h11(f32(i) * 7.13 + sd); let h2 = h11(f32(i) * 3.71 + sd * 1.3); let h3 = h11(f32(i) * 5.37 + sd * 2.1); let c2 = vec2f((h1 - 0.5) * 1.18 * (1.15 - 0.8 * abs(h2 - 0.35)), low + (h2 - 0.42) * tallish * 1.45); let d = (uv - c2) / (vec2f(1.0, 0.62) * (0.27 + 0.20 * h3)); let q = 1.0 - length(d) + rag; if (q > most) { most = q; at2 = d; own = h3; } }
          let crown = step(0.12, most) * step(0.24, n2.z + 0.9 * most); let trunk = step(abs(uv.x + 0.10 * (n3.x - 0.5)), 0.030 * (1.6 - uv.y)) * step(uv.y, 0.62) * select(1.0, 0.0, kind == 2); k = max(crown, trunk);
          c = mix(vec3f(0.060, 0.046, 0.036), tint * (0.55 + 0.75 * n2.x) * (0.72 + 0.5 * own), crown); let T = normalize(cross(vec3f(0.0, 1.0, 0.0), Nin)); let to = normalize(vec3f(V.x, 0.0, V.z)); let round = clamp(at2, vec2f(-1.0), vec2f(1.0)); N = normalize(T * round.x * 0.9 + vec3f(0.0, 0.35 + 0.75 * round.y, 0.0) + to * 0.55); }
        leaf = 0.45; }
      if (k < 0.5) { discard; return vec4f(0.0); } alb = c; rough = 0.95; f0 = 0.02; ret = 0.006; lift = 1.35; break; }
    case 82: { // A country road: patched, worn where the wheels go, a yellow line in the middle, and red and rough before a hairpin. dat.z: 1 where both lanes go the same way
      let x = uv.x; let y = uv.y; let n1 = textureSampleLevel(noi, noiS, vec2f(x, y) * 0.14, lodD); let n2 = textureSampleLevel(noi, noiS, vec2f(x * 0.8, y * 0.11) * 0.11 + 0.37, max(lodD - 2.0, 0.0)); let e = 0.010 + dist * 0.0009; let lane = abs(abs(x) - 1.72); let track = exp(-sq((lane - 0.72) * 3.0)); let pc = floor(y / 17.0); let patchy = step(0.80, h21(vec2f(pc, floor(x / 1.75 + 5.0))));
      var a = 0.062 + 0.030 * (n1.x - 0.5) + 0.018 * (n2.y - 0.5); a = mix(a, a * 0.68, patchy); a = mix(a, a * 0.84, track); a *= 1.0 - 0.45 * smoothstep(0.62, 0.66, n2.z) * (1.0 - smoothstep(0.012, 0.02 + dist * 0.0015, abs(n1.y - 0.5))); // cracks, and what has been painted into them
      var c = vec3f(a, a * 0.985, a * 0.95); c = mix(c, vec3f(0.150, 0.060, 0.040) * (0.65 + 0.7 * n1.x), 0.85 * tint.y * smoothstep(0.35, 0.5, n1.z + 0.3)); rough = clamp(0.66 - 0.12 * track + 0.10 * (n1.y - 0.5) - 0.05 * patchy, 0.4, 0.85); ret = 0.0150 * (0.65 + 0.7 * n1.x) * (1.0 - 0.3 * patchy);
      let worn = 0.45 + 0.55 * smoothstep(0.25, 0.6, n1.z + 0.2 * n2.z); let sides = max(ln(x, -3.36, 0.07, e), ln(x, 3.36, 0.07, e)) * worn; let dash = ln(x, 0.0, 0.07, e) * step(fract(y / 20.0), 0.42) * worn * step(0.5, dat.z); let mid = ln(x, 0.0, 0.075, e) * worn * step(dat.z, 0.5); c = mix(c, vec3f(0.60, 0.59, 0.54), max(sides, dash)); c = mix(c, vec3f(0.56, 0.36, 0.045), mid); let paint = max(max(sides, dash), mid); ret = mix(ret, 0.125, paint); rough = mix(rough, 0.5, paint);
      c *= mix(1.0, 0.72 + 0.5 * n1.y, smoothstep(3.5, 4.2, abs(x))); alb = c; skin = mix(c, vec3f(0.066, 0.065, 0.062), 0.35 * (1.0 - max(paint, tint.y))); lift = 1.6;
      if (wx.x > 0.002) { let w = wx.x * damp(s, cellT); let n3 = textureSampleLevel(noi, noiS, vec2f(x * 0.062, y * 0.0115) + 0.6, 0.0); let deep = smoothstep(0.66 - 0.26 * wx.y, 0.80 - 0.18 * wx.y, 0.7 * n3.x + 0.3 * n1.z + 0.12 * track); let k = clamp(0.28 + 0.28 * track + 0.22 * (n1.x - 0.5) + 0.12 * n2.x + 0.60 * deep * (0.25 + 0.75 * wx.y), 0.0, 1.0) * (1.0 - 0.35 * paint) * (1.0 - 0.5 * tint.y); shine = w * k;
        alb *= 1.0 - 0.50 * w * (1.0 - 0.5 * paint); skin *= 1.0 - 0.45 * w * (1.0 - 0.5 * paint); ret *= 1.0 - 0.80 * w; rough = mix(rough, sqrt(mix(0.20, 0.045, k)), min(1.0, w * 1.3)); f0 = mix(f0, 0.022, w); }
      break; }
    case 83: { // where the sea ends: lines of foam that come in, run up the sand and sink into it. uv: metres along the shore, and out to sea
      let n1 = textureSampleLevel(noi, noiS, vec2f(uv.x * 0.019, time * 0.011), 0.0); let n2 = textureSampleLevel(noi, noiS, vec2f(uv.x, uv.y) * 0.21 + time * vec2f(0.006, 0.02), lodD * 0.7); let out = uv.y + 5.0 * (n1.x - 0.5); let t = out / 13.0 + time * 0.115 + 0.35 * n1.y; let f = fract(t); let far = smoothstep(34.0, 10.0, out) * smoothstep(-4.0, 1.5, out);
      let crest = smoothstep(0.0, 0.10, f) * smoothstep(0.62, 0.16, f); let foam = far * max(crest * smoothstep(0.34, 0.56, n2.x + 0.32 * crest), 0.55 * smoothstep(0.62, 0.70, n2.y) * smoothstep(20.0, 4.0, out)); if (pick > foam) { discard; return vec4f(0.0); } alb = vec3f(0.55, 0.57, 0.56); skin = vec3f(0.74, 0.76, 0.76); rough = 0.9; ret = 0.0; leaf = 0.7; break; }
    case 84: { // Houses in the country. uv: metres. number: a number of its own; dat.w: 0 a wall with its windows, 1 a tiled roof, 2 a shed of corrugated iron, 3 only plaster
      let kind = i32(dat.w + 0.5); let n1 = textureSampleLevel(noi, noiS, uv * 0.17 + number * 9.0, lodD * 0.7); let n2 = textureSampleLevel(noi, noiS, vec2f(uv.x * 0.6, uv.y * 0.07) + number, 0.0); let e = 0.012 + dist * road.w; let near = clamp(1.5 - e * 9.0, 0.0, 1.0);
      if (kind == 1) { let q = uv / vec2f(0.27, 0.30); let f = fract(q) - 0.5; let r1 = h21(floor(q) + number * 7.0); alb = tint * (0.80 + 0.35 * r1 * near) * (0.75 + 0.4 * n1.x) * mix(1.0, 0.62 + 0.5 * cos(f.x * 5.5), near) * (1.0 - 0.45 * near * smoothstep(0.30, 0.5, f.y)); rough = 0.5; f0 = 0.05; ret = 0.004; lift = 1.4; break; }
      if (kind == 2) { alb = tint * (0.70 + 0.35 * sin(uv.x * 42.0) * near) * (0.6 + 0.6 * n1.x) * (0.65 + 0.5 * n2.y); alb = mix(alb, vec3f(0.12, 0.055, 0.03), smoothstep(0.62, 0.78, n1.y)); rough = 0.55; lift = 1.4; break; }
      alb = tint * (0.80 + 0.25 * n1.x) * (0.78 + 0.32 * n2.y) * mix(0.72, 1.0, smoothstep(0.0, 0.9, uv.y)); rough = 0.8; ret = 0.006; lift = 1.4; if (kind == 3) { break; }
      let board = 1.0 - smoothstep(1.02 - e, 1.02 + e, uv.y); alb = mix(alb, vec3f(0.060, 0.040, 0.026) * (0.7 + 0.6 * n2.x) * (1.0 - 0.4 * near * ln(fract(uv.x / 0.24), 0.5, 0.06, 0.05)), board * step(0.4, fract(number * 5.3))); // boards up to the hips
      let c = vec2f(floor(uv.x / 3.1), floor(uv.y / 2.75)); let f = vec2f(fract(uv.x / 3.1) * 3.1, fract(uv.y / 2.75) * 2.75); let r1 = h21(c + number * 31.0); let win = step(0.55, f.x) * step(f.x, 2.45) * step(0.78, f.y) * step(f.y, 2.02) * step(0.24, r1); let bar = max(ln(f.x, 1.5, 0.045, e), max(ln(f.x, 0.55, 0.05, e), ln(f.x, 2.45, 0.05, e)));
      if (win > 0.5) { let on = step(0.90 - 0.62 * eup.w, fract(r1 * 7.7)); let paper = step(0.5, fract(r1 * 13.1)); alb = mix(vec3f(0.02), vec3f(0.30, 0.29, 0.26), paper); skin = mix(vec3f(0.040, 0.046, 0.050), vec3f(0.36, 0.35, 0.31), paper); emi = mix(vec3f(1.0, 0.78, 0.48), vec3f(0.88, 1.0, 0.94), step(0.6, fract(r1 * 3.3))) * on * (10.0 + 26.0 * r1) * mix(1.0, 0.55, paper) * (1.0 - 0.35 * day); rough = 0.2; let m = max(bar, ln(f.y, 0.78, 0.04, e)); alb = mix(alb, vec3f(0.07, 0.05, 0.036), m); skin = mix(skin, vec3f(0.07, 0.05, 0.036), m); emi *= 1.0 - m; }
      break; }
    case 85: { // a slope that is held by a grid of concrete beams, with grass in the squares. uv: metres up and along
      let q = vec2f(uv.y, uv.x + 0.4) / vec2f(2.1, 1.75); let f = abs(fract(q) - 0.5); let e = 0.02 + dist * road.w * 0.6; let beam = max(smoothstep(0.40 - e, 0.40 + e, f.x), smoothstep(0.38 - e, 0.38 + e, f.y)); let n1 = textureSampleLevel(noi, noiS, uv * 0.23, lodD); let n2 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.5, uv.x * 0.05), 0.0);
      alb = mix(vec3f(0.060, 0.072, 0.024) * (0.4 + 0.9 * n1.x), vec3f(0.170, 0.164, 0.150) * (0.5 + 0.6 * n1.y) * (0.7 + 0.5 * n2.x), beam); alb *= mix(0.62, 1.0, smoothstep(0.30, 0.22, f.x) * smoothstep(0.32, 0.22, f.y) + beam); rough = 0.85; ret = 0.008; lift = 1.6; if (wx.x > 0.002) { alb *= 1.0 - 0.35 * wx.x; } break; }
    case 86: { // a rail of pressed steel, once white. uv: over its two waves, and along
      let n1 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.31, uv.x * 0.2), lodD * 0.6); let n2 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.07, 0.3), 0.0); let rust = smoothstep(0.76, 0.92, n1.x * 0.6 + n2.y * 0.55); let hit = smoothstep(0.70, 0.76, n2.z) * smoothstep(0.35, 0.6, n1.y);
      alb = mix(vec3f(0.42, 0.42, 0.40) * (0.70 + 0.35 * n1.z), vec3f(0.115, 0.055, 0.028), rust); alb = mix(alb, vec3f(0.10), 0.6 * hit); rough = 0.5; f0 = 0.05; ret = 0.035; lift = 1.35; break; }
    // ---- in town, on the ground
    case 87: { // The ground floor of a house. uv: metres along and up; number: a number of its own; dat.w: 0 shops, each with a shutter for the night, 1 a lit hall, 2 the office of a petrol station, 3 a workshop with its doors up, 4 a shop that never closes
      let kind = i32(dat.w + 0.5); let e = 0.012 + dist * road.w; let near = clamp(1.6 - e * 12.0, 0.0, 1.0); let n1 = textureSampleLevel(noi, noiS, uv * 0.21 + number * 7.0, lodD * 0.7); rough = 0.6; ret = 0.006; lift = 1.4;
      let wide = select(4.6, select(5.2, select(3.4, 6.4, kind == 3), kind != 1), kind != 0); let c = floor(uv.x / wide); let f = vec2f(fract(uv.x / wide) * wide, uv.y); let r1 = h11(c * 3.7 + number * 91.0); let r2 = fract(r1 * 13.7); let r3 = fract(r1 * 57.3); let post = 1.0 - smoothstep(0.16, 0.16 + e, min(f.x, wide - f.x)); let lid = smoothstep(select(2.75, 4.6, kind == 3) - e, select(2.75, 4.6, kind == 3) + e, f.y);
      alb = tint * 0.36 * (0.75 + 0.4 * n1.x); if (kind == 0 && r1 > 0.30 + 0.75 * eup.w + 0.5 * day) { // shut: ribbed steel, and somebody has written on some of it
          let rib = 0.78 + 0.22 * sin(uv.y * 46.0) * near; alb = mix(vec3f(0.24, 0.25, 0.25), vec3f(0.20, 0.23, 0.27), r2) * rib * (0.62 + 0.55 * n1.y); alb = mix(alb, mix(vec3f(0.30, 0.06, 0.05), vec3f(0.05, 0.12, 0.30), r3), 0.55 * step(0.55, r2) * smoothstep(0.62, 0.68, n1.z) * step(0.5, f.y) * step(f.y, 1.9)); rough = 0.42; f0 = 0.06; }
      else if (kind == 3) { // from outside: lamps, a floor that has seen oil, a car on a lift, tools along the wall
          let q = vec2f(f.x / wide, f.y); let floor_ = step(q.y, 0.9); let h0 = select(0.45, 1.75, r2 > 0.62); let cx = f.x - wide * 0.5; let cy = f.y - h0; let top_ = 0.62 + 0.18 * smoothstep(-2.1, -1.0, cx) - 0.10 * smoothstep(1.2, 2.1, cx) + 0.46 * smoothstep(-1.05, -0.25, cx) * (1.0 - smoothstep(0.75, 1.55, cx)); let wheel_ = 1.0 - smoothstep(0.29, 0.31, min(length(vec2f(cx + 1.3, cy - 0.12)), length(vec2f(cx - 1.25, cy - 0.12)))); let shell = step(abs(cx), 2.05 - 0.10 * smoothstep(0.3, 0.7, cy)) * step(0.16, cy) * step(cy, top_); let car = max(shell, wheel_) * step(0.25, r2); let lift_ = step(abs(abs(cx) - 2.35), 0.09) * step(f.y, 3.6) * step(0.62, r2); let tools = step(0.72, h21(floor(uv * vec2f(4.0, 5.0)))) * step(1.0, f.y) * step(f.y, 2.2) * (1.0 - min(car, 1.0)); let inside = mix(mix(vec3f(0.62, 0.66, 0.62) * (0.62 + 0.38 * smoothstep(0.9, 3.4, f.y)), vec3f(0.24, 0.24, 0.22), floor_), mix(vec3f(0.05, 0.055, 0.07) + 0.42 * vec3f(r3, 0.5 * r1, fract(r1 * 9.0) * 0.6) * (0.55 + 0.45 * smoothstep(0.2, 0.9, cy)), vec3f(0.02), max(wheel_, step(0.78, cy) * step(cy, top_ - 0.07) * step(abs(cx + 0.0), 1.15))), car); let row = exp(-sq((f.y - 4.1) * 3.0));
          emi = (inside * (1.0 - 0.6 * lift_) * (0.75 + 0.5 * n1.x) + vec3f(0.35, 0.1, 0.05) * tools * 0.6) * (13.0 + 40.0 * row) * max(sun.w, 0.35); alb = inside * 0.08; skin = inside * 0.16; }
      else { // glass, and what is behind it: shelves, a counter, people's coats
          let bright = select(select(20.0 + 46.0 * r2, 105.0, kind == 4), 58.0, kind == 1); let s1 = floor(vec2f(uv.x * select(1.7, 3.4, kind == 4), uv.y * select(1.3, 2.6, kind == 4))); let g = h21(s1 + number * 17.0); let goods = mix(vec3f(0.9, 0.86, 0.74), vec3f(0.35 + 0.65 * fract(g * 7.0), 0.35 + 0.65 * fract(g * 13.0), 0.35 + 0.65 * fract(g * 29.0)), 0.55) * (0.35 + 0.75 * g); let shelf = step(f.y, 2.05) * step(0.35, f.y); let back = mix(vec3f(0.95, 1.0, 0.94), vec3f(1.0, 0.80, 0.55), step(0.55, r3) * step(kind_f(kind), 0.5));
          let frame = max(ln(f.x, wide * 0.5, 0.035, e), step(f.y, 0.30)); emi = back * mix(vec3f(0.85), goods, shelf * 0.8) * bright * (1.0 - frame) * (1.0 - 0.55 * day); alb = vec3f(0.03); skin = mix(vec3f(0.05, 0.055, 0.055) + goods * shelf * 0.10, vec3f(0.30, 0.31, 0.30), frame); rough = 0.12; coat = 0.07 * (1.0 - frame); blur = 0.006; }
      let sign = vec3f(0.10 + 0.8 * r2, 0.12 + 0.6 * r3, 0.12 + 0.8 * fract(r1 * 31.0)); let on = step(r1, 0.30 + 0.75 * eup.w); let band = lid * step(f.y, select(3.55, 5.6, kind == 3)); if (kind != 3) { emi = mix(emi, sign * mix(0.4, 60.0, max(on, step(0.5, dat.w))) * (0.8 + 0.4 * n1.x), band); alb = mix(alb, sign * 0.3, band); skin = mix(select(alb, skin, skin.x >= 0.0), sign * 0.42, band); }
      let wall = max(post, step(select(3.55, 5.6, kind == 3), f.y)); emi *= 1.0 - wall; alb = mix(alb, tint * 0.34 * (0.7 + 0.4 * n1.x), wall); skin = mix(select(alb, skin, skin.x >= 0.0), tint * 0.40 * (0.7 + 0.4 * n1.x), wall); coat *= 1.0 - wall; break; }
    case 88: { // paint on the asphalt, trodden by everybody. dat.z: 1 stripes, half a step wide. uv: metres
      let n1 = textureSampleLevel(noi, noiS, P.xz * 0.23, lodD * 0.8); let e = 0.01 + dist * road.w * 1.5; let k = select(1.0, smoothstep(0.0, e * 1.5, fract(uv.x / 0.9)) * (1.0 - smoothstep(0.5, 0.5 + e * 1.5, fract(uv.x / 0.9))), dat.z > 0.5) * (0.62 + 0.38 * smoothstep(0.28, 0.55, n1.x)); if (pick > k) { discard; return vec4f(0.0); }
      alb = vec3f(0.60, 0.59, 0.55) * (0.72 + 0.35 * n1.y); ret = 0.12; rough = 0.55; if (wx.x > 0.002) { shine = 0.5 * wx.x; rough = 0.30; f0 = 0.025; alb *= 0.8; } break; }
    case 89: { // A screen as large as a house. It shows what somebody has paid for, seven seconds of each. uv: from 0 to 1; dat.z: how bright; dat.w: 1 another programme
      let t = time * 0.1428 + dat.w * 2.3; let n = i32(floor(t)) % 5; let q = vec2f(uv.x, uv.y); let go = fract(t); var c = vec3f(0.0); let n1 = textureSampleLevel(noi, noiS, q * vec2f(0.5, 0.3) + vec2f(time * 0.02, 0.0), 0.0);
      if (n == 0) { let s = textureSampleLevel(atlas, atlasS, mix(vec2f(${AD.kaze.u0}, ${AD.kaze.v0}), vec2f(${AD.kaze.u0} + ${AD.kaze.du}, ${AD.kaze.v0} + ${AD.kaze.dv}), clamp((q - 0.5) / (0.55 + 0.35 * go) + 0.5, vec2f(0.0), vec2f(1.0))), 1.0).rgb; c = s * 0.9 + vec3f(0.02, 0.05, 0.12); }
      if (n == 1) { let r0 = length((q - vec2f(0.5, 0.62)) * vec2f(1.6, 1.0)); c = mix(vec3f(0.95, 0.30, 0.06), vec3f(0.12, 0.02, 0.10), smoothstep(0.0, 0.7, q.y)) + vec3f(1.0, 0.85, 0.5) * smoothstep(0.17, 0.15, r0) + vec3f(0.9, 0.5, 0.2) * step(0.62, q.y) * step(0.5, fract(q.y * 26.0 - time * 0.6 + 0.4 * n1.x)) * exp(-sq((q.x - 0.5) * 5.0)); }
      if (n == 2) { let b = floor(q.x * 24.0); let l = 0.15 + 0.75 * abs(sin(b * 1.7 + time * (1.2 + 0.7 * h11(b)))) * (0.4 + 0.6 * h11(b + floor(time * 3.0))); c = select(vec3f(0.02, 0.02, 0.05), mix(vec3f(0.1, 0.9, 0.9), vec3f(1.0, 0.1, 0.6), 1.0 - q.y), 1.0 - q.y < l && fract(q.x * 24.0) > 0.18 && fract(q.y * 18.0) > 0.2); }
      if (n == 3) { let s = textureSampleLevel(atlas, atlasS, vec2f(${AD.moon.u0} + fract(q.x * 0.9 + time * 0.13) * ${AD.moon.du}, ${AD.moon.v0} + clamp((q.y - 0.32) / 0.36, 0.0, 1.0) * ${AD.moon.dv}), 1.0).rgb; c = mix(vec3f(0.05, 0.10, 0.35), vec3f(0.02, 0.02, 0.08), q.y) + s * step(0.32, q.y) * step(q.y, 0.68); }
      if (n == 4) { let w = q + 0.10 * vec2f(sin(q.y * 9.0 + time * 1.3), cos(q.x * 7.0 - time)); c = 0.5 + 0.5 * cos(6.2831853 * (vec3f(w.x + 0.3 * w.y) + vec3f(0.0, 0.33, 0.67) + time * 0.09)); c *= 0.35 + 0.65 * smoothstep(0.35, 0.6, n1.x); }
      let cut = smoothstep(0.0, 0.03, go) * smoothstep(1.0, 0.985, go); let px = dist * road.w * 9.0; let dots_ = mix(1.0, 0.55 + 0.9 * step(0.3, fract(q.x * 180.0)) * step(0.3, fract(q.y * 118.0)), clamp(1.0 - px, 0.0, 1.0)); emi = c * c * cut * dots_ * dat.z * (1.0 + 2.2 * day); alb = vec3f(0.02); break; }
    case 90: { // One lamp of a traffic light. dat.z: ten times which crossing, plus 0 green, 1 amber, 2 red, 3 a man who walks, 4 one who stands; dat.w: whom it is for
      let i = i32(floor(dat.z / 10.0 + 0.01)); let k = i32(dat.z + 0.5) - i * 10; let who = i32(dat.w + 0.5); let at_ = sig[i]; let p = i32(floor(at_)); let on_foot = select(select(p == 0, p == 3, who == 2), p == 5, i == 1); let blink = select(1.0, step(0.5, fract(time * 1.9)), fract(at_) > 0.74); var on = 0.0;
      if (who == 0) { on = select(select(select(0.0, 1.0, p > 1), select(0.0, 1.0, p == 1), k == 1), select(0.0, 1.0, p == 0), k == 0); }
      if (who == 1) { on = select(select(select(0.0, 1.0, p < 3 || p == 5), select(0.0, 1.0, p == 4), k == 1), select(0.0, 1.0, p == 3), k == 0); }
      if (k == 3) { on = select(0.0, blink, on_foot); } if (k == 4) { on = select(1.0, 0.0, on_foot); }
      let r0 = length(uv); let col = select(select(vec3f(1.0, 0.05, 0.025), vec3f(1.0, 0.48, 0.03), k == 1), vec3f(0.05, 1.0, 0.62), k == 0 || k == 3); var shape_ = smoothstep(1.0, 0.92, r0); if (k > 2) { let b = vec2f(abs(uv.x + select(0.0, 0.10 * uv.y, k == 3)), uv.y); shape_ = max(max(smoothstep(0.24, 0.20, length(uv - vec2f(0.0, 0.62))), step(b.x, 0.24) * step(-0.10, uv.y) * step(uv.y, 0.36)), step(abs(b.x - select(0.13, 0.13 + 0.22 * max(-uv.y - 0.1, 0.0), k == 3)), 0.10) * step(-0.86, uv.y) * step(uv.y, -0.05)); shape_ *= step(max(abs(uv.x), abs(uv.y)), 0.95); }
      if (r0 > 1.0 && k < 3) { discard; return vec4f(0.0); } emi = col * shape_ * on * select(2600.0, 900.0, k > 2) * (1.0 + 2.0 * day) * (0.5 + 0.5 * exp(-r0 * r0)); alb = vec3f(0.03) + col * 0.05 * shape_; skin = alb; coat = 0.04; blur = 0.02; break; }
    case 91: { // Trains on the bridge: only the part of the box is there where one is right now. uv: metres along the bridge, and up; dat.z: which way it goes
      let way = select(1.0, -1.0, dat.z > 0.5); let run = fract(time / 83.0 + dat.z * 0.43) * 1500.0 - 420.0; let u = select(uv.x, 280.0 - uv.x, dat.z > 0.5) - run; if (u > 0.0 || u < -200.0 || (eup.w < 0.02 && day < 0.3)) { discard; return vec4f(0.0); }
      let car_ = fract(-u / 20.0) * 20.0; let e = 0.02 + dist * road.w; let win = step(0.9, uv.y) * step(uv.y, 2.0) * step(0.55, fract(car_ / 5.0) * 5.0) * step(fract(car_ / 5.0) * 5.0, 3.5); let door = step(3.7, fract(car_ / 5.0) * 5.0) * step(fract(car_ / 5.0) * 5.0, 4.9); let gap_ = step(19.6, car_); let band = step(2.1, uv.y) * step(uv.y, 2.45) + step(0.35, uv.y) * step(uv.y, 0.75);
      alb = mix(vec3f(0.40, 0.41, 0.42), tint, clamp(band, 0.0, 1.0)) * (1.0 - 0.25 * door) * (1.0 - 0.9 * gap_); skin = alb; rough = 0.3; f0 = 0.3; let folk_ = step(0.42, h21(vec2f(floor(-u / 0.62), 3.0))) * step(uv.y, 1.55); emi = vec3f(0.92, 1.0, 0.90) * max(win, door * step(1.0, uv.y) * step(uv.y, 1.9)) * (1.0 - gap_) * mix(110.0, 34.0, folk_) * (1.0 - 0.7 * day); break; }
    case 92: { // the pavement: slabs, chewing gum, and the yellow ones with bumps that lead whoever can't see
      let n1 = textureSampleLevel(noi, noiS, uv * 0.17, lodD); let n2 = textureSampleLevel(noi, noiS, uv * 0.031 + 0.4, 0.0); let e = 0.004 + dist * road.w; let q = abs(fract(uv / vec2f(0.3, 0.6)) - 0.5) * vec2f(0.3, 0.6); let id = floor(uv / vec2f(0.3, 0.6)); var a = 0.150 * (0.72 + 0.42 * n1.x) * (0.80 + 0.30 * h21(id)) * (0.75 + 0.5 * n2.x); a *= 1.0 - 0.4 * max(ln(q.x, 0.15, 0.004, e), ln(q.y, 0.3, 0.004, e)); a *= 1.0 - 0.45 * smoothstep(0.80, 0.86, textureSampleLevel(noi, noiS, uv * 1.7, lodD + 1.0).x);
      alb = vec3f(a, a * 0.97, a * 0.92); let g = select(uv.x - 14.7, uv.x + 5.75, uv.x < 0.0); let guide = step(abs(g), 0.15); if (guide > 0.5) { let b = length(fract(uv * 16.6) - 0.5); alb = vec3f(0.46, 0.30, 0.03) * (0.6 + 0.5 * n1.y) * mix(1.0, 0.8 + 0.35 * step(b, 0.3), clamp(1.0 - e * 30.0, 0.0, 1.0)); }
      rough = 0.7 - 0.15 * n1.y; ret = 0.008; lift = 1.35; if (wx.x > 0.002) { let w = wx.x * damp(s, cellT); let k = clamp(0.25 + 0.5 * n2.y + 0.3 * (n1.x - 0.5), 0.0, 1.0); shine = w * k; alb *= 1.0 - 0.45 * w; rough = mix(rough, sqrt(mix(0.20, 0.05, k)), w); f0 = mix(f0, 0.022, w); } break; }
    case 93: { // What the city stands on. One only sees it from above, and between two houses: lanes, yards, roofs of sheds, a few trees
      let q = P.xz / 34.0; let id = floor(q); let f = fract(q); let k = h21(id); let lane_ = max(step(f.x, 0.16), step(f.y, 0.13)); let n1 = textureSampleLevel(noi, noiS, P.xz * 0.03, lodD * 0.6); alb = vec3f(0.045); skin = mix(mix(vec3f(0.27, 0.26, 0.25), vec3f(0.20, 0.21, 0.23), k), vec3f(0.075, 0.095, 0.040), step(0.90, k)) * (0.6 + 0.7 * n1.x); skin = mix(skin, vec3f(0.115), lane_); rough = 0.9; ret = 0.004; break; }
    case 24: { // the wheel: spokes and rims of neon, and the colour walks round
      let r = length(uv); let R1 = 50.0; let a = atan2(uv.x, uv.y); let px = max(dist * road.w, 0.02); let ns = 60.0; let sa = (fract(a / 6.2831853 * ns) - 0.5) / ns * 6.2831853 * r * R1; let step1 = floor(time * 0.5);
      let rim = max(cover(abs(r - 0.965) * R1, 0.20, px), max(cover(abs(r - 0.90) * R1, 0.14, px), cover(abs(r - 0.10) * R1, 0.16, px))); let spoke = cover(abs(sa), 0.11, px) * step(0.10, r) * step(r, 0.965); let car = cover(length(vec2f((fract(a / 6.2831853 * 30.0) - 0.5) / 30.0 * 6.2831853 * R1, (r - 0.985) * R1)), 0.9, px) * 0.6; skin = vec3f(0.62, 0.63, 0.62);
      let k = max(max(rim, spoke), car); if (r > 1.0 || pick > k) { discard; return vec4f(0.0); }
      let id = floor(a / 6.2831853 * 12.0 + 6.0); let ring = floor(r * 4.0); let h = fract((id + ring * 2.0 + step1) / 6.0); let c = 0.5 + 0.5 * cos(6.2831853 * (h + vec3f(0.0, 0.33, 0.67)));
      emi = mix(vec3f(0.85, 1.0, 0.95), c * vec3f(1.0, 0.75, 1.0) * 1.3, 0.8) * dat.z * select(1.0, 1.8, rim > spoke); alb = vec3f(0.02); break; }`
// Stars: points on a sheet that lies over the sky, most of them hardly there and a few that one could steer by. They are as small as a dot of the
// picture can be, whatever size that is.
const STARS = wgsl(/* wgsl */ `
fn stars(d: vec3f, px: f32) -> vec3f {
  if (d.y < 0.02) { return vec3f(0.0); } let p = d.xz / (1.0 + d.y) * 52.0; let id = floor(p); let r = h21(id + 17.0); if (r < 0.42) { return vec3f(0.0); }
  let o = vec2f(h21(id * 1.31 + 3.1), h21(id * 2.17 + 9.7)) * 0.7 + 0.15; let q = (fract(p) - o) / 52.0 * (1.0 + d.y); let e = max(px * 0.75, 0.0007); let big = pow(h21(id + 71.3), 9.0);
  return mix(vec3f(0.80, 0.88, 1.0), vec3f(1.0, 0.86, 0.70), h21(id + 5.5)) * (0.10 + 3.4 * big) * exp(-dot(q, q) / (e * e)) * smoothstep(0.02, 0.30, d.y); }
`)
const SKY = /* wgsl */ `
        case 14: { let d = -V; let n1 = textureSampleLevel(noi, noiS, d.xz / max(d.y + 0.25, 0.1) * 0.12 + 0.2, 0.0); let g = exp(-max(d.y, 0.0) * 5.5); var c = mix(vec3f(0.010, 0.011, 0.016), vec3f(0.115, 0.088, 0.072), g) * (0.65 + 0.7 * n1.x); var first = vec3f(0.0);
      if (beam.w > 0.0) { first = skyAt(d, skyT, skyS, sun, grey) * (0.95 + 0.10 * n1.x); let to = dot(d, sun.xyz); if (beam.x > 1.0) { first += beam.rgb * (step(0.99998, to) * 9000.0 + 22.0 * exp((to - 1.0) * 5200.0)); }
        let q = clouds(d, noi, noiS, time, sun, beam.rgb, eup.rgb, eface.w); first = mix(first, q.rgb, q.w * (1.0 - grey.w)); first = mix(first, first * (0.78 + 0.44 * textureSampleLevel(noi, noiS, d.xz / (d.y + 0.12) * 0.09 + time * 0.0002, 0.0).x), grey.w); }
      c += first; c = mix(c, vec3f(0.0075, 0.0085, 0.0125) + vec3f(0.062, 0.045, 0.034) * exp(-max(d.y, 0.0) * 7.0) * pow(0.5 + 0.5 * d.x / max(length(d.xz), 0.001), 3.0) + first, wild);
      let night = (1.0 - day) * (1.0 - grey.w) * (1.0 - 0.8 * clamp(eface.w, 0.0, 1.0)); if (night > 0.02) { c += stars(d, road.w) * night * max(wild, select(0.0, 1.0, land)); }
      if (land) { // an hour north of the city: its glow is only a rim in the south, and what one sees against the sky is a hill with two peaks, woods, and the lamps of a village
        let az = atan2(d.x, -d.z); let south = 0.5 + 0.5 * d.z / max(length(d.xz), 0.001); c = (vec3f(0.0075, 0.0085, 0.0125) + vec3f(0.050, 0.036, 0.026) * exp(-max(d.y, 0.0) * 9.0) * (0.25 + 1.5 * south * south * south)) * (0.65 + 0.7 * n1.x) + first;
        let q = az - 1.60; let slope = max(1.0 - abs(q + 0.004) / 0.30, 0.0); let peak = 0.058 * slope * slope * (1.35 - 0.35 * slope) + 0.0125 * exp(-sq((q + 0.027) / 0.017)) + 0.0150 * exp(-sq((q - 0.022) / 0.013)); let foot = 0.017 * exp(-sq((q + 0.42) / 0.22)) + 0.012 * exp(-sq((q - 0.55) / 0.3)); let n2 = textureSampleLevel(noi, noiS, vec2f(az * 0.9, 0.37), 0.0); let n3 = textureSampleLevel(noi, noiS, vec2f(az * 7.0, 0.61), 0.0);
        let hill = max(peak, foot * (0.75 + 0.5 * n3.x)) + 0.0045 * (n3.y - 0.5) + 0.0012 * n2.z; let trees = 0.010 + 0.014 * n2.x * n2.x + 0.004 * n3.z; let e = road.w;
        c = mix(c, vec3f(0.0060, 0.0062, 0.0075) + first * mix(0.16, 0.50, day), smoothstep(hill + e, hill - e, d.y)); c = mix(c, vec3f(0.0030, 0.0032, 0.0035) + first * mix(0.035, 0.22, day), smoothstep(trees + e, trees - e, d.y));
        let w = az * 90.0; let id = floor(w); let on = step(0.80, h11(id * 3.3 + 2.0)); let p = vec2f((fract(w) - 0.5) / 90.0, d.y - 0.004 - 0.006 * h11(id * 7.1)) / max(road.w * 1.1, 0.0009); c += mix(vec3f(0.9, 1.0, 0.94), vec3f(1.0, 0.72, 0.36), step(0.5, h11(id + 0.5))) * on * 14.0 * sun.w * h11(id * 1.9) * exp(-dot(p, p));
        for (var k = 0; k < 2; k++) { let m = vec2f(q - select(-0.027, 0.022, k == 1), d.y - select(0.0735, 0.0765, k == 1)) / max(road.w * 1.2, 0.0010); c += vec3f(1.0, 0.08, 0.04) * 60.0 * smoothstep(-0.2, 0.7, sin(time * 2.6 + f32(k) * 1.7)) * exp(-dot(m, m)); }
        return vec4f(min(c * eaway.w, vec3f(40000.0)), 1.0); }
      if (d.y < 0.16 && d.y > -0.03) { // mountains in the west, and behind them the one everybody knows, which one only sees on a clear day
        let az = atan2(d.x, -d.z); let q = az + 1.90; let near = clamp((-cam.x - 1200.0) / 5200.0, 0.0, 1.0); let size = 0.034 + 0.062 * near; let w = size * 2.35; let far = abs(q) / w; let n3 = textureSampleLevel(noi, noiS, vec2f(az * 1.7, 0.83), 0.0); let n4 = textureSampleLevel(noi, noiS, vec2f(az * 9.0, 0.21), 0.0);
        let cone = size * max(pow(max(1.0 - far, 0.0), 1.55) * 1.32 - 0.30 * smoothstep(0.86, 1.0, 1.0 - far), 0.0); let top = min(cone, size * 0.985) + 0.0016 * (n4.x - 0.5) * smoothstep(0.7, 0.2, far); let e = road.w; let there = smoothstep(top + e, top - e, d.y) * step(far, 1.0);
        let snow = smoothstep(0.60, 0.72, d.y / size + 0.13 * (n4.y - 0.5)); c = mix(c, first * mix(vec3f(0.62, 0.66, 0.74), vec3f(0.95, 0.96, 1.0), snow) + vec3f(0.004), there * (0.35 + 0.65 * near) * (1.0 - grey.w));
        let west = smoothstep(0.2, 0.9, -d.x / max(length(d.xz), 0.001)); let ridge = west * (0.010 + 0.016 * n3.x + 0.004 * n4.z) * (1.0 - 0.8 * near); c = mix(c, first * vec3f(0.52, 0.58, 0.68) + vec3f(0.005), smoothstep(ridge + e, ridge - e, d.y) * step(0.001, ridge)); }
      if (wild < 0.99 && d.y < 0.085 && d.y > -0.03) { // the city goes on beyond what is built here: roofs against the glow, a few windows, and the lights of the far shore
        let az = atan2(d.x, d.z); let b = floor(az * 74.0); let downtown = 0.25 + 0.75 * smoothstep(0.35, 0.8, textureSampleLevel(noi, noiS, vec2f(az * 0.31, 0.7), 0.0).x); let top = 0.006 + 0.052 * downtown * pow(h11(b * 1.9 + 11.0), 1.6);
        let roof = 1.0 - smoothstep(top - road.w, top + road.w, d.y); let w = vec2f(az * 74.0 * 7.0, d.y * 520.0); let r = h21(floor(w) + 31.0); let on = step(0.86, r) * smoothstep(0.1, 0.3, fract(w.x)) * smoothstep(0.1, 0.3, fract(w.y));
        c = mix(c, vec3f(0.052, 0.044, 0.042) + first * mix(0.42, 0.62, day) + mix(vec3f(0.85, 1.0, 0.92), vec3f(1.0, 0.72, 0.42), fract(r * 13.0)) * on * 2.2 * step(0.0, d.y), roof * 0.8 * (1.0 - wild));
        let l = shore(az); let p = vec2f(l.w, d.y + 0.0035) / max(road.w * 1.1, 0.0011); c += l.rgb * 75.0 * sun.w * (1.0 - wild) * exp(-dot(p, p));
      }
      return vec4f(min(c * eaway.w, vec3f(40000.0)), 1.0); }`
const CABIN = /* wgsl */ `
    case 50: { cabin = true; let n1 = textureSampleLevel(noi, noiS, loc.xz * 9.0, 0.0); alb = vec3f(0.011, 0.011, 0.012); N = normalize(N + (n1.xyz - 0.5) * 0.10); rough = 0.42; f0 = 0.030; lift = 1.9; break; }
    case 58: { cabin = true; let n1 = textureSampleLevel(noi, noiS, loc.xz * 7.0, 0.0); alb = vec3f(0.010); N = normalize(N + (n1.xyz - 0.5) * 0.05); rough = 0.23; f0 = 0.050; lift = 1.8; break; }
    case 55: { cabin = true; alb = vec3f(0.012); rough = 0.17; f0 = 0.055; lift = 1.8; break; }
    case 51: { cabin = true; alb = vec3f(0.011); rough = 0.9; f0 = 0.02; lift = 4.5; break; }
    case 52: { cabin = true; let t = textureSampleLevel(atlas, atlasS, uv, 0.0); let gi = i32(dat.z + 0.5); var val = gauge.x; if (gi == 1) { val = gauge.y; } if (gi >= 2) { val = gauge.z; } if (gi == 4) { val = 0.42 * min(1.0, gauge.z * 6.5); }
      let p = tint.xy; let ang = mix(-2.36, 2.36, clamp(val, 0.0, 1.02)); let dir = vec2f(sin(ang), cos(ang)); let al = dot(p, dir); let ac = abs(p.x * dir.y - p.y * dir.x); let nd = (1.0 - smoothstep(0.016, 0.034, ac)) * step(-0.12, al) * step(al, 0.80); let r = length(p); if (r > 1.0) { discard; } let glow = dat.w * gauge.w;
      emi = t.rgb * glow * (1.0 - 0.25 * r) * step(r, 1.0); emi = mix(emi, vec3f(1.0, 0.16, 0.03) * glow * 1.5, nd); emi *= 1.0 - (1.0 - smoothstep(0.09, 0.11, r)); alb = vec3f(0.012); rough = 0.3; skin = mix(vec3f(0.012) + t.rgb * 0.42 * step(0.11, r), vec3f(0.62, 0.10, 0.02), nd * step(0.11, r)); break; }
    case 53: { cabin = true; let n1 = textureSampleLevel(noi, noiS, vec2f(loc.x + loc.z, loc.y) * 6.0, 0.0); alb = vec3f(0.017); rough = 0.34 + 0.1 * n1.x; f0 = 0.045; lift = 2.6; break; }
    case 54: { cabin = true; alb = tint; rough = 0.55; break; }
    case 61: { cabin = true; alb = tint; rough = 0.8; mark = 3.0; break; }     // whoever drives
    case 56: { cabin = true; alb = vec3f(0.004); rough = 0.05; f0 = 0.6; emi = vec3f(0.03, 0.028, 0.026) + tint * 0.0 + beam.w * eaway.rgb * 0.055; break; }
        case 60: { cabin = true; let t = textureSampleLevel(panelT, panelS, uv, clamp(log2(max(dist * road.w * 3100.0, 1.0)), 0.0, 6.0)).rgb; alb = vec3f(0.011) + t * 0.30; rough = 0.40; f0 = 0.03; emi = t * dat.z * ext.y; break; }`
// loc is where on the car it is: x to the right, y up, z towards the back. shapes.js names these materials.
const SHINY = /* wgsl */ `
    case 59: { cabin = true; alb = tint; rough = 0.35; coat = 0.045; blur = 0.006; break; }`
// The map and the book. tint.x: how finely it is printed, in dots for a millimetre. Its back is only paper.
const PAPER = /* wgsl */ `
    case 57: { cabin = true; let t = textureSampleLevel(panelT, panelS, uv, clamp(log2(max(dist * road.w * tint.x * 1000.0, 1.0)), 0.0, 5.0)).rgb; let n1 = textureSampleLevel(noi, noiS, loc.xy * 7.0 + loc.z * 3.0, 0.0); let n2 = textureSampleLevel(noi, noiS, loc.xy * 31.0, 0.0);
      alb = select(t, vec3f(0.60, 0.57, 0.50), inward) * (0.63 + 0.05 * n1.y + 0.04 * n2.x); N = normalize(N + (n1.xyz - 0.5) * 0.05); rough = 0.62; f0 = 0.02; emi = t * dat.z * ext.y; break; }`
// A finger, a hand or an arm between a lamp and the paper: how much of the lamp gets past it, from P to L. A and B are its ends, w how thick it is there.
const HAND = wgsl(/* wgsl */ `
fn past_it(P: vec3f, L: vec3f, A: vec4f, B: vec4f) -> f32 {
  let u = L - P; let v = B.xyz - A.xyz; let w = P - A.xyz; let a = dot(u, u); let b = dot(u, v); let c = max(dot(v, v), 0.000001); let d = dot(u, w); let e = dot(v, w);
  let s0 = clamp((b * e - c * d) / max(a * c - b * b, 0.000001), 0.0, 1.0); let t = clamp((b * s0 + e) / c, 0.0, 1.0); let s = clamp((b * t - d) / a, 0.0, 1.0);
  let r = mix(A.w, B.w, t); let soft = 0.0025 + 0.16 * s * sqrt(a) * step(0.0, s); return mix(1.0, smoothstep(r - soft, r + soft, length(w + u * s - v * t)), smoothstep(0.0, 0.012, s * sqrt(a) + 0.004));
}
fn handed(P: vec3f, L: vec3f, dynT: texture_2d<f32>) -> f32 {
  let a = textureLoad(dynT, vec2i(0, 120), 0); if (a.w <= 0.0) { return 1.0; } let b = textureLoad(dynT, vec2i(1, 120), 0); let c = textureLoad(dynT, vec2i(2, 120), 0); let d = textureLoad(dynT, vec2i(3, 120), 0);
  return min(min(past_it(P, L, a, b), past_it(P, L, vec4f(b.xyz, 0.040), c)), past_it(P, L, c, d));
}`)
const CARS = /* wgsl */ `
    case 30: { // paint: a broad sheen from the metal in it, lacquer that shows every lamp, and low down a film of dirt off the road
      if (inward) { alb = vec3f(0.010); rough = 0.9; seat = true; break; }
      let fl = clamp(ext.w, 0.0, 1.0); var skin = tint; if (ext.w < -0.5) { skin = mix(vec3f(0.012), vec3f(0.80, 0.80, 0.77), smoothstep(0.700, 0.708, loc.y)); }     // a patrol car is black below and white above
      let n1 = textureSampleLevel(noi, noiS, loc.xz * 0.7 + loc.y * 0.4, 0.0); let n2 = textureSampleLevel(noi, noiS, vec2f(loc.z * 0.9, loc.y * 2.3 + loc.x), 0.0);
      let dirt = (1.0 - smoothstep(0.10, 0.60, loc.y + 0.22 * (n1.x - 0.5))) * (0.55 + 0.6 * n2.y); let top = max(max(skin.r, max(skin.g, skin.b)), 0.02);
      alb = mix(skin * (0.93 + 0.14 * n1.x) * (1.0 - 0.45 * fl), vec3f(0.060, 0.055, 0.048), 0.5 * dirt); rough = 0.46; f0 = 0.02 + 0.42 * top * fl * (1.0 - 0.7 * dirt); sheen = mix(vec3f(1.0), skin / top, fl);
            coat = 0.045 * (1.0 - 0.8 * dirt); blur = 0.006 + 0.03 * dirt; ret = 0.006; if (ext.w > 1.5) { emi = tint * 1.5; } break; }
    case 31: { // glass lets some of the exposures straight through. Averaged, that is transparency, and nothing has to be sorted
      let nv = abs(dot(N, V)); var clear = dat.z * (1.0 - min(1.0, 0.05 + 1.7 * pow(1.0 - nv, 5.0)));
      if (dat.w > 0.5) { let w = max(dist * road.w, 0.0012); clear *= 1.0 - (1.0 - smoothstep(0.002, 0.005, w)) * 0.0012 / w * exp(-sq((fract(uv.y * 14.0) - 0.5) * 0.055 / w)) * step(0.07, uv.x) * step(uv.x, 0.93); } // the heating wires of a rear window
      if (inward) { clear = 0.834; }
      if (pick < clear) { discard; return vec4f(0.0); } // without the return it would still be lit first, for nothing
      alb = vec3f(0.004); rough = 0.4; f0 = 0.0; ret = 0.0; coat = 0.075; blur = 0.003; through = 1.0 / (1.0 - clear); break; }
    case 32: { // a lamp behind ribbed plastic. dat.z: 0 tail and brake, 1 amber, 2 clear, 3 only a reflector. dat.w: its width over its height
      let q = (uv * 2.0 - 1.0) * vec2f(dat.w, 1.0); let edge = min(dat.w - abs(q.x), 1.0 - abs(q.y)); let kind = i32(dat.z + 0.5); let near = clamp(1.6 - dist * road.w * 160.0, 0.0, 1.0);
      let ribs = 1.0 + near * (0.30 * sin(q.x * 42.0) + 0.16 * sin(q.y * 30.0)); let burns = step(0.5, ext.z - 2.0 * floor(ext.z * 0.5)); let hot = exp(-dot(q, q) * 2.2); let face = smoothstep(-0.1, 0.5, dot(N, V)) * smoothstep(0.0, 0.16, edge) * ribs;
      let lid = ribs * (0.35 + 0.65 * smoothstep(0.0, 0.22, edge)); alb = vec3f(0.12, 0.004, 0.003); sheet = 0.5; coat = 0.05; blur = 0.004; rough = 0.3;
      if (kind == 0) { emi = mix(vec3f(1.0, 0.018, 0.009), vec3f(1.0, 0.060, 0.014), hot) * (140.0 + 1500.0 * hot + ext.y * (560.0 + 5800.0 * hot)) * face * burns; }
      if (kind == 1) { let on = select(step(3.5, ext.z), step(1.5, ext.z - 4.0 * step(3.5, ext.z)), loc.x < 0.0); alb = vec3f(0.30, 0.10, 0.01); sheet = 0.12; emi = vec3f(1.0, 0.34, 0.03) * (400.0 + 7000.0 * hot) * face * on; }
      if (kind == 2) { alb = vec3f(0.16); sheet = 0.012; }
      if (kind == 3) { sheet = 0.9; }
      alb *= lid; break; }
    case 33: { emi = vec3f(1.0, 0.05, 0.02) * 1500.0 * ext.y; alb = vec3f(0.03, 0.0, 0.0); break; }
    case 34: { let c = max(dot(N, V), 0.0); emi = tint * step(0.5, ext.z - 2.0 * floor(ext.z * 0.5)) * (900.0 + 90000.0 * pow(c, 260.0) + 9000.0 * pow(c, 30.0)); alb = vec3f(0.3); coat = 0.05; blur = 0.004; break; }
    case 35: { let t = textureSampleLevel(atlas, atlasS, uv, clamp(lodD, 0.0, 3.0)); alb = t.rgb * 0.7; emi = t.rgb * max(2.2 + 24.0 * (loc.y - dat.w), 0.0) * step(0.1, dat.w) * step(0.5, ext.z - 2.0 * floor(ext.z * 0.5)); ret = 0.12; break; } // dat.w: how high it hangs under its own little lamp
    case 36: { alb = vec3f(0.013); rough = 0.5; ret = 0.003; if (dat.w > 0.5) { alb = vec3f(0.005); f0 = 0.0; coat = 0.05; blur = 0.004; } break; }
    case 37: { alb = vec3f(0.05); rough = 0.3; f0 = 0.45; ret = 0.01; coat = 0.55; blur = 0.010; if (dat.w > 0.5) { alb = vec3f(0.0); f0 = 0.0; coat = 0.85; blur = 0.002; N = normalize(N + cr * (uv.x - 0.5) * 0.30 + cu * (0.5 - uv.y) * 0.16); } break; }
    case 38: { emi = tint * dat.z; if (dat.w > 0.5) { emi *= 0.12 + 3.0 * pow(0.5 + 0.5 * cos(time * 6.6 + dat.w), 8.0); } alb = vec3f(0.05); break; }     // (the lamp of a patrol car turns)
    case 39: { // the box of a truck: aluminium in riveted sheets, ribbed along the sides, streaked by the rain
      let wall = step(1.065, abs(loc.x)); let u = mix(loc.x, loc.z, wall); let n1 = textureSampleLevel(noi, noiS, vec2f(u * 0.9, loc.y * 0.07), 0.0); let n2 = textureSampleLevel(noi, noiS, vec2f(u, loc.y) * 0.21, 0.0); let e = 0.004 + dist * road.w; let near = clamp(1.4 - e * 26.0, 0.0, 1.0);
      alb = mix(tint, vec3f(0.42, 0.42, 0.40), 0.6) * (0.52 + 0.30 * n2.x + 0.28 * n1.y) * mix(0.55, 1.0, smoothstep(0.98, 1.5, loc.y + 0.3 * n1.x)); let g = (0.5 - abs(fract(u / 1.194 + 0.5 * wall) - 0.5)) * 1.194;
      alb *= 1.0 - wall * 0.7 * min(1.0, 0.004 / e) * exp(-sq(g / e)); let rv = vec2f(g - 0.03, (fract(loc.y / 0.11) - 0.5) * 0.11); alb *= 1.0 + wall * near * 0.35 * exp(-dot(rv, rv) / 0.00006);
      N = normalize(N + cu * wall * near * 0.22 * sin(loc.y * 78.0)); rough = 0.42; f0 = 0.07; ret = 0.02; coat = 0.02; blur = 0.05; break; }
    case 40: { // the lantern of a taxi, or with dat.z what is printed on a strip of cloth with a lamp of that strength behind it
      let on = step(0.5, ext.z - 2.0 * floor(ext.z * 0.5)); emi = vec3f(1.0, 0.86, 0.55) * 210.0 * on; alb = vec3f(0.3);
      if (dat.z > 0.5) { let t = textureSampleLevel(atlas, atlasS, uv, clamp(lodD, 0.0, 3.0)); alb = t.rgb * 0.6; emi = t.rgb * dat.z * on; rough = 0.5; coat = 0.03; blur = 0.01; } break; }
    case 41: { let r = length(vec2f(loc.y - dat.w, loc.z - dat.z)) / dat.w; alb = vec3f(0.020, 0.019, 0.018) * (1.0 + 0.7 * ln(r, 0.875, 0.006, 0.008) + 0.5 * ln(r, 0.79, 0.004, 0.008)); rough = 0.72; f0 = 0.03; ret = 0.003; wheel = true; break; }
    case 42: { alb = tint * 0.45; rough = 0.36; f0 = 0.30; sheen = tint; ret = 0.006; coat = 0.05; blur = 0.012; wheel = true; break; }
    case 43: { alb = tint * 0.13; rough = 0.42; f0 = 0.30 * tint.r; ret = 0.004; wheel = true; break; }
    case 44: { alb = tint; rough = 0.9; ret = 0.0; seat = true; break; }
    case 45: { alb = vec3f(0.003); rough = 0.95; f0 = 0.0; ret = 0.0; break; }
    case 46: { let t = textureSampleLevel(atlas, atlasS, uv, clamp(lodD, 0.0, 3.0)); if (max(t.r, max(t.g, t.b)) < 0.3) { discard; return vec4f(0.0); } alb = t.rgb * tint; rough = 0.5; ret = 0.006; coat = 0.03; blur = 0.02; break; }`
// Which of the world's materials have holes in them, and the switch once with those and once without. (heap.js says what that is good for.)
const halves = WORLD.split(/\n(?=\s*case \d+:)/),
  open = halves.filter((c) => c.includes('discard'))
export const KINDS = {
  holes: new Set(open.map((c) => +c.match(/case (\d+)/)[1])),
  bare: new Set([12, 14, 15]), // throw no shadow: lamps that blink, the sky, and the water
  own: new Set([8, 19, 20, 66, 81, 84, 87]), // have a number of their own, which dice are thrown with
  lit: new Set([32, 33, 34, 35, 40, 46, 49]), // on cars and people: lamps, plates, print, and what glows in somebody's hand. Nobody leaves anything out of those
  slim: new Set([2, 7, 11, 18, 63, 65, 86, 88]), // concrete, steel posts, reflectors, kerbs, rails: from far away what is thin of them can't be seen
}
const FOLK = /* wgsl */ `
    case 47: { // what people wear. The light finds the folds.
      let n1 = textureSampleLevel(noi, noiS, loc.xy * vec2f(2.3, 1.7) + loc.zz * 1.9, lodD); alb = tint * (0.62 + 0.7 * n1.x); rough = 0.9; f0 = 0.03; ret = 0.003; N = normalize(N + (n1.yzw - 0.5) * 0.55); break; }
    case 48: { alb = tint; rough = 0.8; ret = 0.0; mark = dat.w; break; }                 // a head: the camera puts blocks over it, large ones or small ones
    case 46: { let t = textureSampleLevel(atlas, atlasS, uv, clamp(lodD, 0.0, 3.0)); if (t.r < 0.3) { discard; return vec4f(0.0); } alb = t.rgb * tint; rough = 0.8; ret = 0.004; break; }
    case 49: { // something in their hands that glows; and an umbrella of clear plastic, which some of the exposures see through
      if (dat.z < -1.5) { alb = tint * (0.8 + 0.4 * abs(N.y)); rough = 0.35; f0 = 0.05; break; }
      if (dat.z < 0.0) { let edge = 1.0 - abs(dot(N, V)); if (pick < 0.72 - 0.5 * edge * edge) { discard; return vec4f(0.0); } alb = tint * 0.7; rough = 0.2; f0 = 0.05; } else { emi = tint * dat.z; alb = vec3f(0.05); } break; }`
// a car from another tape: only half of the exposures have seen it
const GHOST = 'if (m >= 30 && m < 50 && ext.w > 1.5 && pick < 0.52) { discard; return vec4f(0.0); }'
// Mesa's software driver, on which the tools draw (stage.mjs), never gets out of a loop with a "continue" in it, unless there was a way out of the shader
// before. So there is one, that nobody ever takes. Graphics cards don't need it, and one for a phone is faster without.
const WHOLE = globalThis.MESA ? 'if (P.y < -9.0e9) { discard; return vec4f(0.0); }' : ''
const surfaceFn = (cases, shade = '', more = [], first = GHOST) =>
  wgslFn(
    /* wgsl */ `
fn surface(P: vec3f, Nin: vec3f, uv: vec2f, dat: vec4f, tint: vec3f, loc: vec3f, ext: vec4f, cam: vec3f,
  lampT: texture_2d<f32>, cellT: texture_2d<f32>, dynT: texture_2d<f32>, atlas: texture_2d<f32>, atlasS: sampler, noi: texture_2d<f32>, noiS: sampler, panelT: texture_2d<f32>, panelS: sampler,
  time: f32, cnt: vec4f, cr: vec3f, cu: vec3f, cf: vec3f, gauge: vec4f, bake: f32, road: vec4f, at: vec2f, eye: vec2f, wx: vec4f, day: f32, wild: f32,
  skyT: texture_2d<f32>, skyS: sampler, sun: vec4f, beam: vec4f, eup: vec4f, eface: vec4f, eaway: vec4f, edown: vec4f, grey: vec4f, sig: vec4f, sunNear: mat4x4f, sunFar: mat4x4f, nearT: texture_2d<f32>, farT: texture_2d<f32>) -> vec4f {
  let toCam = cam - P; let dist = max(length(toCam), 0.001); let V = toCam / dist;
  var N = normalize(Nin); let inward = dot(N, V) < 0.0; if (inward) { N = -N; }
    let land = cam.z < -8000.0; // out in the fields, where the circuit is
  let number = round(dat.z * 1024.0) / 1024.0; // the number a house has of its own. It comes across a wall almost, but not quite, the same, and dice notice that
  let m = i32(dat.x + 0.5); let s = dat.y; let lodD = log2(max(dist * 0.10, 1.0));
  var alb = vec3f(0.1); var rough = 0.6; var f0 = 0.04; var emi = vec3f(0.0); var ret = 0.010; var sheet = 0.0; var ao = 1.0; var amb = bake; var cabin = false; var tun = ext.x;
  // for cars: coat is how much a polished surface mirrors when seen square on, blur how badly; sheen tints the broad highlight; seat and wheel are parts with a roof over them
    // shine: how much of a mirror a wet road is; it goes into the fourth channel, where the camera makes a reflection of it (wet.js)
  var shine = 0.0; var coat = 0.0; var blur = 0.0; var sheen = vec3f(1.0); var seat = false; var wheel = false; var through = 1.0; var mark = 0.0;
  // by day: skin is what a thing is when it is no lamp (less than nothing: the same as alb), lift how much lighter it is than it had to be for the
  // night, and leaf how much of the light comes through it
  var skin = vec3f(-1.0); var lift = 1.0; var leaf = 0.0;
  let pick = eye.x + (fract(f32(i32(at.x) & 3) * 0.7548 + f32(i32(at.y) & 3) * 0.5698 + time * 7.31) - 0.5) * 0.3 * eye.y;     // which share of the exposures this one belongs to
${first}
  switch (m) {
${cases}
    default: { alb = vec3f(0.1); }
  }

  if (wheel) { amb = 1.0 - 0.85 * smoothstep(0.9, 1.75, loc.y / dat.w); }
  let open = select(0.2 + 0.8 * amb, 1.0, amb == 1.0); let nv1 = 1.0 - clamp(dot(N, V), 0.0, 1.0); var mirror = (coat + (1.0 - coat) * min(1.0, nv1 * nv1 * nv1 * nv1 * nv1) * step(0.0001, coat)) * smoothstep(0.05, 0.55, amb);
  // ---- lamps along the road
  if (cabin && coat > 0.0) { let r = reflect(-V, N); coat *= cabinVis(loc, vec3f(dot(r, cr), dot(r, cu), -dot(r, cf))); mirror *= step(0.001, coat); }
  var c = vec3f(0.0); let a = max(rough * rough, 0.012); let nl0 = i32(cnt.w); let nc = i32(textureDimensions(cellT).x); let c0 = clamp(i32(floor((s + select(170.0, 90.0, land)) / 10.0)), 0, nc - 1); // the table begins 200 m before the first road. (The lamps out there reach further.)
  let i0 = i32(textureLoad(cellT, vec2i(c0, 0), 0).x); let R = reflect(-V, N); let spec = select(select(1.0, 0.35, m == 50), 0.0, m == 5 || m == 51);
  var reach = select(125.0, 26.0, m == 8 || m == 3 || m == 5 || m == 51 || m == 44 || m == 41); if (m >= 30 && m < 50) { reach = min(reach, select(70.0, 35.0, dist > 50.0)); }
  // (in broad daylight, with no roof for a while, none of them is on)
  if (sun.w <= 0.0 && textureLoad(cellT, vec2i(clamp(i32(floor((s + 200.0) / 10.0)), 0, nc - 1), 0), 0).w > 165.0) { reach = -1000.0; }
  if (m != 6 && m != 10 && m != 12 && m != 13 && (m < 15 || m == 18 || (m > 24 && m < 30 && m != 28) || m >= 30) && m != 38 && m != 45) {
        for (var k = 0; k < 48; k++) { // (a lamp that burns by day as well has less than nothing for its strength)
      let ix = i0 + k; if (ix >= nl0) { break; } let B = textureLoad(lampT, vec2i(ix, 1), 0); if (B.w - s > reach) { break; }
      let A = textureLoad(lampT, vec2i(ix, 0), 0); var I = abs(A.w); if (A.w > 0.0 && sun.w < 1.0) { I *= smoothstep(0.0, 0.16, sun.w * 1.16 - h11(f32(ix) * 1.37)); if (I <= 0.0) { continue; } }
      let L0 = A.xyz - P; if (dot(N, L0) + abs(dot(N, B.xyz)) <= 0.0) { continue; } // (all of it is behind this surface)
      // (a lamp that far off is only something that gleams: on the plastic in the car, or on a road one looks along)
      if (coat == 0.0 && dot(L0, L0) > 3600.0 && dot(R, L0) < select(0.35, 0.75, cabin) * length(L0)) { continue; }
      let C = textureLoad(lampT, vec2i(ix, 2), 0); if (C.w < -2.5) { I *= 0.22 + 0.78 * eup.w; } let hh = dot(B.xyz, B.xyz);
      let td = clamp(-dot(L0, B.xyz) / hh, -1.0, 1.0); let Ld = L0 + B.xyz * td; let d2 = dot(Ld, Ld) + 0.02; var near = 1.0; if (C.w < -1.5) { near = max(1.0 - d2 / 520.0, 0.0); if (near <= 0.0) { continue; } }     // a small tube among many: beyond 23 metres nobody asks for it
      let ld = Ld * inverseSqrt(d2); var E = near * I * falls(ld.y, C.w) / d2; if (cabin) { E *= cabinVis(loc, vec3f(dot(ld, cr), dot(ld, cu), -dot(ld, cf))); } if (seat) { E *= seatVis(loc, vec3f(dot(ld, cr), dot(ld, cu), -dot(ld, cf))); } E *= open; if (E < 0.00002) { continue; }
      var o = alb * (E * max(dot(N, ld), 0.0) / PI);
      let dR = dot(R, B.xyz); let ts = clamp((dot(R, L0) * dR - dot(L0, B.xyz)) / max(hh - dR * dR, 0.0001), -1.0, 1.0); let Ls = L0 + B.xyz * ts; let sd = length(Ls); let aw = min(a + 0.10 / sd, 1.0);
      o += sheen * (ggx(N, V, Ls / sd, aw, f0) * (a / aw) * (a / aw) * E * spec);
      // lacquer, glass and chrome show the lamp itself, wherever the ray they send on passes it closely enough
      if (coat > 0.0) { let run = dot(Ls, R); if (run > 0.0) { let miss = sqrt(max(dot(Ls, Ls) - run * run, 0.0)); let soft = 0.02 + run * (blur + road.w * 0.7); let lum = I / (0.52 * sqrt(hh)) * falls(ld.y, C.w);
        o += vec3f(mirror * lum * (1.0 - smoothstep(max(0.13 - soft, 0.0), 0.13 + soft, miss)) * min(1.0, 0.13 / soft)); } }
      c += o * C.rgb;
    }
    // ---- headlights. Asphalt and paint send most of it straight back, which is why a dark road shows up at all
    let dim = select(1.0, 0.4, m >= 30 && m < 62); // the flat tail of the car in front would burn out in all of it
    if (!cabin) { for (var k = 0; k < i32(cnt.x); k++) {
      let A = textureLoad(dynT, vec2i(0, 40 + k), 0); let F = textureLoad(dynT, vec2i(1, 40 + k), 0); let G = textureLoad(dynT, vec2i(2, 40 + k), 0); let U = cross(G.xyz, F.xyz);
      for (var q = -1; q < 2; q += 2) { let D = P - (A.xyz + G.xyz * F.w * f32(q)); let d2 = dot(D, D); let l = D * inverseSqrt(d2); let z = dot(l, F.xyz); if (z < 0.05) { continue; }
        let ah = dot(l, G.xyz) / z; let av = dot(l, U) / z; let core = exp(-(ah * ah * 70.0 + (av + 0.016) * (av + 0.016) * 900.0)) * (1.0 - 0.985 * smoothstep(-0.005, 0.012, av)); let wide = exp(-(ah * ah * 5.5 + max(av + 0.02, 0.0) * 26.0 + max(-av - 0.03, 0.0) * 3.2)) * 0.13 + exp(-(ah * ah * 3.0 + av * av * 14.0)) * 0.012;
        let E = A.w * (core + wide) / d2 * dim; let back = pow(max(dot(-l, V), 0.0), 40.0); let nl = max(dot(N, -l), 0.0);
        let hz = select(1.0, 0.55 + 0.45 * smoothstep(1.0, 9.0, sqrt(d2)), m == 0 || m == 82);
        c += (alb * nl / PI + (alb / max(max(alb.r, alb.g), 0.02)) * ret * (0.25 + 0.75 * back) * hz + vec3f(ggx(N, V, -l, max(a, 0.03), f0) * select(spec, 0.10, m == 30 || m == 32 || m == 36 || m == 37))) * E * vec3f(1.0, 0.93, 0.78); emi += (alb / max(max(alb.r, max(alb.g, alb.b)), 0.02)) * sheet * E * pow(max(dot(-l, V), 0.0), 900.0);
        if (coat > 0.0) { let run = dot(-D, R); if (run > 0.0) { let miss = sqrt(max(d2 - run * run, 0.0)); let soft = 0.01 + run * (0.6 * blur + road.w); c += vec3f(1.0, 0.93, 0.78) * min(mirror * E * d2 * 14.0, 3000.0) * (1.0 - smoothstep(0.02, 0.08 + soft, miss)); } } } }
    }
    // ---- tail-lights, oncoming headlights, the dashboard's own glow. (faint: with less than that at a metre nobody notices it, unless there is water to mirror it)
    let faint = select(0.00003, 0.0, shine > 0.0 || a < 0.08);
    for (var k = 0; k < i32(cnt.y); k++) {
      let X = textureLoad(dynT, vec2i(3, 44 + k), 0); if (cabin != (X.w > 0.5)) { continue; } var past = 1.0; if (X.w < -0.5) { if (m == 2 || (m == 0 && dat.z < 0.5)) { continue; } if (m >= 30) { past = smoothstep(0.7, 1.0, loc.y); } }
      let A = textureLoad(dynT, vec2i(0, 44 + k), 0); let L0 = A.xyz - P; let hh = max(dot(X.xyz, X.xyz), 0.0001); let td = clamp(-dot(L0, X.xyz) / hh, -1.0, 1.0); let Ld = L0 + X.xyz * td; let C = textureLoad(dynT, vec2i(2, 44 + k), 0); let d2 = dot(Ld, Ld) + C.w; if (A.w < faint * d2) { continue; } let F = textureLoad(dynT, vec2i(1, 44 + k), 0); if (F.w > 0.0 && dot(L0, F.xyz) > abs(dot(X.xyz, F.xyz))) { continue; } let ld = Ld * inverseSqrt(d2); // (it shines the other way)
      ${shade} let E = past * A.w * pow(max(dot(-ld, F.xyz), 0.0), F.w) / d2; let dR = dot(R, X.xyz); let ts = clamp((dot(R, L0) * dR - dot(L0, X.xyz)) / max(hh - dR * dR, 0.0001), -1.0, 1.0); let Ls = L0 + X.xyz * ts; let ls = normalize(Ls); let Es = past * A.w * pow(max(dot(-ls, F.xyz), 0.0), F.w) / (dot(Ls, Ls) + C.w);
      var shown = ggx(N, V, ls, max(a, 0.03), f0) * Es * spec;
      if (shine > 0.0) { shown = 0.0; for (var q = -1; q < 2; q += 2) { let L1 = L0 + X.xyz * 0.72 * f32(q); let l1 = normalize(L1); shown += 0.5 * mix(ggx(N, V, l1, max(a, 0.03), f0), ggx(N, V, l1, 0.13, f0), 0.55) * past * A.w * pow(max(dot(-l1, F.xyz), 0.0), F.w) / (dot(L1, L1) + C.w); } } // a wet road shows both lamps of a pair, sharply in the water and in a long streak on the stones that stick out of it
      c += C.rgb * (alb * E * max(dot(N, ld), 0.0) / PI + vec3f(shown));
    }
    // ---- what the city sends down, or the tunnel throws around
    let up = 0.5 + 0.5 * N.y; if (cabin || seat) { c += alb * mix(vec3f(0.10, 0.10, 0.12), vec3f(1.2, 1.16, 1.0), tun) * 0.35 * amb; } else { c += alb * mix(mix(vec3f(0.30, 0.25, 0.24), vec3f(0.055, 0.052, 0.058), wild) * (0.35 + 0.65 * up), vec3f(2.9, 2.8, 2.45) * (0.6 + 0.4 * (1.0 - up)), tun) / PI * amb; }
    if (coat > 0.0 && !cabin) { let o = P - road.xyz; var up = vec3f(0.0); if (beam.w > 0.0) { up = skyAt(R, skyT, skyS, sun, grey); }
      c += mirror * around(vec3f(dot(R, cr), dot(R, cu), dot(R, cf)), vec2f(dot(o, cr), dot(o, cu)), s, tun, select(0.0, 1.0, m == 31 || (m == 37 && dat.w > 0.5)), textureLoad(cellT, vec2i(clamp(i32(floor((s + 200.0) / 10.0)), 0, nc - 1), 0), 0).yz, up, wild, beam.w * (eface.rgb + eaway.rgb + beam.rgb * 0.5) * 0.045, edown.rgb / PI); if (m == 37 && dat.w > 0.5) { c += 0.8 * others(P, R, dynT, road.w); } }
    // ---- shadow under the cars
        if (m == 0 || m == 25 || m == 29 || m == 62 || m == 64 || m == 80 || m == 82 || m == 88 || m == 92) { for (var k = 0; k < i32(cnt.z); k++) { let A = textureLoad(dynT, vec2i(0, 108 + k), 0); let D = P - A.xyz; if (dot(D, D) > 49.0) { continue; } let F = textureLoad(dynT, vec2i(1, 108 + k), 0); let z = abs(dot(D, F.xyz)) - A.w; let x = abs(D.x * -F.z + D.z * F.x) - F.w; let q = length(max(vec2f(x, z), vec2f(0.0))) + min(max(x, z), 0.0); ao *= 1.0 - 0.90 * (1.0 - smoothstep(-0.30, 0.55, q)); } c *= ao; }
  }
  // ---- by day: the sky from all sides, and the sun, if nothing stands in its way. At night there is none of it, and it costs nothing.
  if (beam.w > 0.0 && m != 14 && m != 15) {
    let body = select(alb, skin, skin.x >= 0.0) * lift; let flat = dot(N.xz, sun.xz) / max(length(sun.xz), 0.001); var into = 1.0; var gate = 1.0;
    if (tun > 0.02) { // some of it falls into the mouth of a tunnel; and into the garage as much as the shutter lets in
      let k = damp(s, cellT); let home = edown.w >= 0.0; let far = min(1.0, tun * 3.0); into = mix(1.0, k * k * select(1.0, 0.10 * edown.w, home), far); gate = mix(1.0, select(smoothstep(0.30, 0.60, k), smoothstep(0.75, 0.95, k) * step(0.02, edown.w), home), far); }
    var sky = mix(mix(eaway.rgb, eface.rgb, 0.5 + 0.5 * flat), select(edown.rgb, eup.rgb, N.y > 0.0), N.y * N.y); let straight = dot(N, sun.xyz); var nl = mix(max(straight, 0.0), 0.22 + 0.48 * abs(straight), leaf); var gets = 1.0;
    if (cabin) { // through the glass: most of it falls on what lies under the windscreen, and some comes in at the sides
      let n = vec3f(dot(N, cr), dot(N, cu), -dot(N, cf)); gets = cabinVis(loc, vec3f(dot(sun.xyz, cr), dot(sun.xyz, cu), -dot(sun.xyz, cf))) * 0.82;
      sky *= (0.35 + 0.65 * amb) * (0.28 + 0.34 * smoothstep(-0.1, 0.9, n.y) * smoothstep(-0.15, -0.75, loc.z) + 0.10 * abs(n.x) + 0.07 * max(-n.z, 0.0) + 0.05 * max(n.y, 0.0)); }
    else if (seat) { gets = seatVis(loc, vec3f(dot(sun.xyz, cr), dot(sun.xyz, cu), -dot(sun.xyz, cf))); sky *= 0.24 * (0.3 + 0.7 * amb); } else { sky = (sky + beam.rgb * mix(0.045, 0.02, wild)) * open; } // (and what the walls in the sun throw across the street)
    // (what is in the car asks from just outside of it, on the way to the sun: further out one would be above whatever the car stands under)
    var past = 0.0; if (beam.x > 1.0 && gets * gate > 0.01 && (nl > 0.001 || coat > 0.0)) { past = gets * gate * sunlit(P + sun.xyz * select(0.0, select(0.35, min(3.0, 0.8 / max(sun.y, 0.05)), cabin), cabin || (m >= 30 && m < 50)), N, sunNear, sunFar, nearT, farT, pick); }
    c += body * (sky * into * ao + beam.rgb * nl * past) / PI + sheen * beam.rgb * past * min(ggx(N, V, sun.xyz, max(a, 0.02), f0), 8.0) * select(spec, mix(0.30, 1.0, min(1.0, shine * 2.0)), m == 0 || m == 29 || m == 62 || m == 82);
    if (coat > 0.0) { let w = 0.0065 + blur * 1.4 + road.w * 0.6; let off = length(cross(R, sun.xyz)); if (dot(R, sun.xyz) > 0.0) { c += beam.rgb * past * mirror * exp(-sq(off / w)) / (PI * w * w); } if (cabin) { c += mirror * skyAt(R, skyT, skyS, sun, grey) * 0.8 * into; } }
  }
  c = (c + emi) * through;
  // the air: a little haze, and more of it when it rains
  if (!cabin) { let night = mix(0.0011, 0.00032, wild) * (1.0 - day) + 0.0021 * wx.z; var thick = night; var haze = mix(vec3f(0.085, 0.070, 0.062), vec3f(0.017, 0.015, 0.014), wild) * (1.0 + 0.9 * wx.z);
    if (beam.w > 0.0) { let air = skyAt(vec3f(-V.x, 0.045, -V.z), skyT, skyS, sun, grey) * 0.80; let by = 0.00019 + 0.0006 * grey.w; thick += by; haze = (haze * night + air * (by + 0.0021 * wx.z)) / thick; }
    c = mix(mix(haze, vec3f(0.35, 0.34, 0.30), tun), c, exp(-dist * mix(thick, 0.0026, tun))); }
  c = max(c, vec3f(0.0)) * eaway.w; return vec4f(c * min(1.0, 40000.0 / max(max(c.r, max(c.g, c.b)), 1.0)), select(select(1.0 + shine, 0.0, cabin), 3.0 + mark, mark > 0.5));      // the picture is kept in half floats, which end at 65,504
}`,
    [lib, ...more],
  )

// ---------------------------------------------------------------- what stands in the light of the sun
// How far away it is from there, and nothing else. What has holes in it says so here as well: leaves, wire, lattice, and the windows of cars.
const castFn = wgslFn(
  /* wgsl */ `
fn stands(z: f32, uv: vec2f, dat: vec4f, noi: texture_2d<f32>, noiS: sampler) -> vec4f {
  let m = i32(dat.x + 0.5); var hole = false; let number = round(dat.z * 1024.0) / 1024.0;
  if (m == 66) { let n1 = textureSampleLevel(noi, noiS, uv * vec2f(0.11, 0.045) + number * 7.0, 0.0); let cell = uv.x / 4.1 + number; let f = abs(fract(cell) - 0.5) * 2.0; let up = uv.y / (dat.w * (0.55 + 0.42 * h11(floor(cell) * 3.7 + number * 41.0))); hole = f > (1.30 * (1.0 - pow(max(up, 0.0), 1.35)) + 0.75 * (n1.x - 0.5) * (1.1 - up)) * step(up, 1.0); }
  if (m == 81) { let n1 = textureSampleLevel(noi, noiS, uv * vec2f(0.35, 0.4) + dat.z * 37.0, 0.0); let low = select(0.62, 0.45, dat.w > 1.5); hole = dat.w > 2.5 || (length(vec2f(uv.x, (uv.y - low) / 0.45)) + 0.7 * (n1.x - 0.5) > 0.95 && abs(uv.x) > 0.05); }
  if (m == 67 || m == 16 || m == 24) { hole = (i32(floor(uv.x * 20.0)) + i32(floor(uv.y * 20.0))) % 3 != 0; }
  if (m == 31 || m == 22 || m == 12 || m == 14 || m == 15 || m == 83 || m == 88 || m == 91) { hole = true; }
  if (hole) { discard; } return vec4f(${SUN_FAR}.0 + z, 0.0, 0.0, 1.0);
}`,
  [lib],
)

// ---------------------------------------------------------------- placing cars and the cabin at the moment of each exposure
const carPosFn = wgslFn(/* wgsl */ `
fn carPos(p: vec3f, row: i32, tau: f32, dynT: texture_2d<f32>) -> vec3f {
  let A = textureLoad(dynT, vec2i(0, row), 0); let F = textureLoad(dynT, vec2i(1, row), 0).xyz; let W = textureLoad(dynT, vec2i(2, row), 0).xyz; let U = textureLoad(dynT, vec2i(4, row), 0).xyz; let R = cross(F, U);
  return A.xyz + W * tau + R * p.x + U * p.y - F * p.z;
}`)
const carDirFn = wgslFn(/* wgsl */ `
fn carDir(p: vec3f, row: i32, dynT: texture_2d<f32>) -> vec3f { let F = textureLoad(dynT, vec2i(1, row), 0).xyz; let U = textureLoad(dynT, vec2i(4, row), 0).xyz; return cross(F, U) * p.x + U * p.y - F * p.z; }`)
// Moves the parts of a car before the car itself is placed. Wheels turn, also while the shutter is open; the body rocks on its springs.
// The table has for each car: how far its wheels have turned, roll, pitch and heave, and which variant it is.
const partFn = wgslFn(/* wgsl */ `
fn part(p: vec3f, dat: vec4f, row: i32, tau: f32, dynT: texture_2d<f32>) -> vec3f {
  let m = textureLoad(dynT, vec2i(5, row), 0); let which = textureLoad(dynT, vec2i(6, row), 0).w; if ((dat.y > 0.5 && abs(dat.y - which) > 0.5) || (dat.y < -0.5 && which > 4.5)) { return vec3f(0.0, -900.0, 0.0); }
  if (dat.x > 40.5 && dat.x < 43.5) { let a = m.x + length(textureLoad(dynT, vec2i(2, row), 0).xyz) * tau / dat.w; let y = p.y - dat.w; let z = p.z - dat.z; let c = cos(a); let s = sin(a); return vec3f(p.x, dat.w + y * c + z * s, dat.z + z * c - y * s); }
  let y = p.y - 0.35; return vec3f(p.x - m.y * y, p.y + m.y * p.x - m.z * p.z + m.w, p.z + m.z * y);
}`)
const partDirFn = wgslFn(/* wgsl */ `
fn partDir(n: vec3f, dat: vec4f, row: i32, tau: f32, dynT: texture_2d<f32>) -> vec3f {
  let m = textureLoad(dynT, vec2i(5, row), 0);
  if (dat.x > 40.5 && dat.x < 43.5) { let a = m.x + length(textureLoad(dynT, vec2i(2, row), 0).xyz) * tau / dat.w; let c = cos(a); let s = sin(a); return vec3f(n.x, n.y * c + n.z * s, n.z * c - n.y * s); }
  return vec3f(n.x - m.y * n.y, n.y + m.y * n.x - m.z * n.z, n.z + m.z * n.y);
}`)
const rowFn = wgslFn(
  /* wgsl */ `fn rowAt(row: i32, col: i32, dynT: texture_2d<f32>) -> vec4f { return textureLoad(dynT, vec2i(col, row), 0); }`,
)
// which row of the table belongs to whoever is drawn in that slot (sim.js)
const slotFn = wgslFn(
  /* wgsl */ `fn slotAt(k: i32, dynT: texture_2d<f32>) -> i32 { return i32(textureLoad(dynT, vec2i(k & 7, ${SLOT_ROW} + (k >> 3)), 0).x + 0.5); }`,
)
// People: ten joints, bent the way the table says (folk.js has the ways). n: 1 for a direction instead of a place.
const joints = wgsl(/* wgsl */ `
fn swing(p: vec3f, c: vec3f, a: f32) -> vec3f { let q = p - c; let s = sin(a); let k = cos(a); return c + vec3f(q.x, q.y * k - q.z * s, q.z * k + q.y * s); }     // what hangs down goes forward
fn aside(p: vec3f, c: vec3f, a: f32) -> vec3f { let q = p - c; let s = sin(a); let k = cos(a); return c + vec3f(q.x * k - q.y * s, q.y * k + q.x * s, q.z); }     // what hangs down goes to the right
fn round_(p: vec3f, c: vec3f, a: f32) -> vec3f { let q = p - c; let s = sin(a); let k = cos(a); return c + vec3f(q.x * k - q.z * s, q.y, q.z * k + q.x * s); }    // what is ahead goes to the right
`)
const folkFn = wgslFn(
  /* wgsl */ `
fn folk(p0: vec3f, dat: vec4f, row: i32, n: f32, dynT: texture_2d<f32>) -> vec3f {
  let A = textureLoad(dynT, vec2i(0, row), 0); let B = textureLoad(dynT, vec2i(1, row), 0); let H = textureLoad(dynT, vec2i(2, row), 0); if (A.y < -400.0 || (dat.w > 0.5 && ((u32(H.z + 0.5) >> u32(dat.w - 0.5)) & 1u) == 0u)) { return vec3f(0.0, -900.0, 0.0); }
  var p = p0; let k = i32(dat.y + 0.5); let o = 1.0 - n; let left = (k & 1) == 0; let sd = select(1.0, -1.0, left);
  if (k >= 2 && k <= 5) { let arm = textureLoad(dynT, vec2i(select(4, 3, left), row), 0); let S = vec3f(0.202 * sd, 1.41, 0.0) * o; let E = vec3f(0.225 * sd, 1.13, 0.0) * o; if (k >= 4) { p = swing(p, E, arm.z); p = round_(p, E, -arm.w * sd); } p = swing(p, S, arm.x); p = aside(p, S, arm.y * sd); }
  if (k >= 6) { let G = textureLoad(dynT, vec2i(5, row), 0); let a = select(G.zw, G.xy, left); if (k >= 8) { p = swing(p, vec3f(0.0, 0.49, 0.0) * o, -a.y); } p = swing(p, vec3f(0.0, 0.93, 0.0) * o, a.x); }
  if (k == 1) { p = swing(p, vec3f(0.0, 1.52, 0.0) * o, -H.y); p = round_(p, vec3f(0.0), H.x); }
  if (k <= 5) { p = round_(p, vec3f(0.0), B.w); p = swing(p, vec3f(0.0, 0.93, 0.0) * o, -B.x); p = aside(p, vec3f(0.0, 0.93, 0.0) * o, -B.y); }
  p.y -= B.z * o; p *= mix(H.w, 1.0, n); let c = cos(A.w); let s = sin(A.w); return A.xyz * o + vec3f(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
}`,
  [joints],
)
// The many (crowd.js): the same joints, and only one thing to do with them. Their table has four numbers four times for each.
const mobFn = wgslFn(
  /* wgsl */ `
fn mob(p0: vec3f, dat: vec4f, row: i32, n: f32, mobT: texture_2d<f32>) -> vec3f {
  let A = textureLoad(mobT, vec2i(0, row), 0); let B = textureLoad(mobT, vec2i(1, row), 0); let has = i32(B.w + 0.5) % 16; let w = i32(dat.w + 0.5);
  if (w > 0 && ((has >> u32(w - 1)) & 1) == 0) { return vec3f(0.0, -900.0, 0.0); }
  var p = p0; let k = i32(dat.y + 0.5); let o = 1.0 - n; let left = (k & 1) == 0; let sd = select(1.0, -1.0, left); let q = B.x + select(0.0, 3.14159, left); let s = sin(q); let c = cos(q); let m = B.y;
  if (k >= 2 && k <= 5) { let S = vec3f(0.202 * sd, 1.41, 0.0) * o; let E = vec3f(0.225 * sd, 1.13, 0.0) * o; let up = !left && (has & 1) == 1; let bag = left && (has & 4) == 4;
    if (k >= 4) { p = swing(p, E, select(0.28 + 0.16 * m * max(-s, 0.0), 1.9, up) * select(1.0, 0.3, bag)); } p = swing(p, S, select(-0.44 * m * s * select(1.0, 0.35, bag), 0.32, up)); p = aside(p, S, select(0.07, -0.18, up) * sd); }
  if (k >= 6) { if (k >= 8) { p = swing(p, vec3f(0.0, 0.49, 0.0) * o, -(0.08 + m * (0.06 + 0.75 * max(c, 0.0) * select(0.5, 1.0, s < 0.6)))); } p = swing(p, vec3f(0.0, 0.93, 0.0) * o, 0.47 * m * s + 0.02); }
  if (k <= 5) { p = round_(p, vec3f(0.0), 0.09 * m * sin(B.x)); p = swing(p, vec3f(0.0, 0.93, 0.0) * o, -0.05 * m); }
  p.y -= 0.022 * m * abs(sin(B.x)) * o; p *= mix(B.z, 1.0, n); let u = cos(A.w); let v = sin(A.w); return A.xyz * o + vec3f(u * p.x - v * p.z, p.y, v * p.x + u * p.z);
}`,
  [joints],
)
const mobRow = wgslFn(
  /* wgsl */ `fn mobAt(row: i32, col: i32, mobT: texture_2d<f32>) -> vec4f { return textureLoad(mobT, vec2i(col, row), 0); }`,
)
// what colour somebody's umbrella is: clear plastic, black, navy, red
const brolly = wgslFn(
  /* wgsl */ `fn brolly(k: f32) -> vec3f { return select(select(select(vec3f(0.80, 0.86, 0.84), vec3f(0.05, 0.05, 0.055), k > 2.5), vec3f(0.05, 0.08, 0.20), k > 3.5), vec3f(0.42, 0.05, 0.06), k > 4.5); }`,
)
const limbFn = wgslFn(LIMB, [wgsl(BEND)])
// how a corner of the world is packed (heap.js)
const heapP = wgslFn(/* wgsl */ `fn heapP(a: vec4u) -> vec3f { return bitcast<vec3f>(a.xyz); }`),
  heapF = wgslFn(/* wgsl */ `fn heapF(a: vec2u) -> vec2f { return bitcast<vec2f>(a); }`),
  heapD = wgslFn(
    /* wgsl */ `fn heapD(a: vec4u, b: vec4u, e: vec2u) -> vec4f { return vec4f(f32(a.w >> 24u), bitcast<f32>(b.z), bitcast<vec2f>(e)); }`,
  ),
  heapC = wgslFn(
    /* wgsl */ `fn heapC(w: u32) -> vec3f { return vec3f(f32(w & 1023u), f32((w >> 10u) & 1023u), f32((w >> 20u) & 1023u)) / 1023.0; }`,
  ),
  heapZ = wgslFn(/* wgsl */ `fn heapZ(w: u32) -> f32 { let k = w >> 30u; return select(select(0.0, 0.35, k == 1u), 1.0, k == 2u); }`),
  heapN = wgslFn(/* wgsl */ `
fn heapN(w: u32) -> vec3f {
  let e = vec2f(f32(w & 4095u), f32((w >> 12u) & 4095u)) / 2047.0 - 1.0; let z = 1.0 - abs(e.x) - abs(e.y);
  return normalize(vec3f(select(e, (1.0 - abs(e.yx)) * select(vec2f(-1.0), vec2f(1.0), e >= vec2f(0.0)), z < 0.0), z));
}`)
const mulFn = wgslFn(/* wgsl */ `fn mulPos(M: mat4x4f, p: vec4f) -> vec3f { return (M * p).xyz; }`)

// a wiper lies on the glass and turns round its foot. In its own space x runs along it, y across, z off the glass.
const pv = (a) => a.map((x) => x.toFixed(4)).join(', ')
const wipeFn = wgslFn(/* wgsl */ `
fn wipe(p: vec3f, which: f32, up: f32, n: f32) -> vec3f {
  let P = select(vec4f(${pv([...BLADES[0].p, BLADES[0].from, BLADES[0].sweep])}), vec4f(${pv([...BLADES[1].p, BLADES[1].from, BLADES[1].sweep])}), which > 0.5); let a = P.z - P.w * up; let c = cos(a); let s = sin(a);
  let q = vec2f(p.x * c - p.y * s, p.x * s + p.y * c) + P.xy * (1.0 - n); return vec3f(${pv(PANE.o)}) * (1.0 - n) + vec3f(q.x, 0.0, 0.0) + vec3f(${pv(PANE.v)}) * q.y + vec3f(${pv(PANE.n)}) * p.z;
}`)

export const MAXN = 16,
  SPLASH = 6 // so many cars have spray behind them (rain.js)
export function makeShading({ lampTex, cellTex, nLamps, dynTex, mobTex, atlasTex, noiseTex, panelTex, paperTex, limbTex }) {
  // the same for everything in the picture, and sent all at once (board.js)
  const board = new Board({
      time: 0,
      day: 0, // how light it is, from 0 to 1
      wild: 0, // how far out of town the camera is, from 0 to 1
      camS: 0,
      camTun: 0,
      most: 1, // (for the rain)
      cnt: vec(0, 0, 0, nLamps),
      cr: vec(1, 0, 0),
      cu: vec(0, 1, 0),
      cf: vec(0, 0, -1),
      gauge: vec(0, 0, 0, 0),
      wx: vec(0, 0, 0, 0), // the weather: how wet the road is, how much of that is standing water, how hard it rains, and the time of the rain
      // The sun: which way it is, and how much of the street lamps is on. beam: what comes straight from it, in lux, and whether there is anything
      // of all this. Then what the sky sends down on something that lies flat (w: how awake the city is), stands and looks at the sun (w: how many
      // clouds there are), or away from it (w: the measure that everything is written down in, see sun.js); what the ground sends up
      // (w: how far the shutter of the garage is up, or less than nothing if you are somewhere else); and a closed sky, and how much it is that.
      sun: vec(0, -1, 0, 1),
      beam: vec(0, 0, 0, 0),
      eup: vec(0, 0, 0, 0),
      eface: vec(0, 0, 0, 0),
      eaway: vec(0, 0, 0, 1),
      edown: vec(0, 0, 0, -1),
      grey: vec(0, 0, 0, 0),
      sig: vec(0, 0, 0, 0), // the traffic lights of the four crossings: which phase each is in, and how much of that has gone by (city.js)
      road: vec(0, 0, 0, 0.002), // the middle of the road beside the camera, and how much one pixel sees at a metre
      go: vec(0, 0, 0, 0), // how fast the car goes, and which way, and how long each exposure is open (rain.js)
      from: vec(0, 0, 0), // and where the drops are counted from
      sunNear: new THREE.Matrix4(),
      sunFar: new THREE.Matrix4(),
      glow: [0, LIGHTS], // the lights behind the dashboard's panel, one for each thing on it
      splash: [vec(0, 0), SPLASH], // whose wheels throw up water, and how much
      // for every exposure: where the camera is, and what it makes of a direction; when it is, and which share of the glass it sees through; where your car
      // is, and how far up the wipers are
      at: [vec(0, 0, 0), MAXN],
      see: [new THREE.Matrix4(), MAXN],
      tau: [0, MAXN],
      eye: [vec(0.5, 1), MAXN],
      carM: [new THREE.Matrix4(), MAXN],
      wipe: [0, MAXN],
    }),
    { u, n: all } = board // (u is what the rest of the game writes, all is what the shaders read)
  // the sky as a picture, and the two pictures of what the sun sees (sun.js)
  const skyMap = new THREE.DataTexture(new Uint16Array(SKY_W * SKY_H * 4), SKY_W, SKY_H, THREE.RGBAFormat, THREE.HalfFloatType)
  skyMap.minFilter = skyMap.magFilter = THREE.LinearFilter
  skyMap.needsUpdate = true
  const casts = [2048, 2048].map((size) => {
    const t = new THREE.RenderTarget(size, size, { type: THREE.FloatType, format: THREE.RedFormat, depthBuffer: true })
    t.texture.generateMipmaps = false
    t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter
    return t
  })
  const T = {
    skyT: texture(skyMap),
    nearT: texture(casts[0].texture),
    farT: texture(casts[1].texture),
    lampT: texture(lampTex),
    cellT: texture(cellTex),
    dynT: texture(dynTex),
    atlas: texture(atlasTex),
    noi: texture(noiseTex),
    panel: texture(panelTex),
    paper: texture(paperTex),
    limb: texture(limbTex),
  }
  const kinds = {
    world: surfaceFn(halves.filter((c) => !open.includes(c)).join('\n'), '', [], WHOLE),
    holes: surfaceFn(open.join('\n'), '', [], ''),
    sky: surfaceFn(SKY, '', [STARS], WHOLE),
    cars: surfaceFn(CARS),
    folk: surfaceFn(FOLK),
    cabin: surfaceFn(CABIN + SHINY + CARS),
    paper: surfaceFn(PAPER, 'past *= handed(P, A.xyz, dynT);', [HAND], WHOLE),
    limbs: surfaceFn(LIMBS, '', [wgsl(STUFF)], SLOPES + WHOLE),
  }
  const surf = (kind, o) =>
    kinds[kind]({
      P: o.P,
      Nin: o.N,
      uv: o.uv,
      dat: o.dat,
      tint: o.tint,
      loc: o.loc,
      ext: o.ext,
      cam: all.at(cameraIndex),
      lampT: T.lampT,
      cellT: T.cellT,
      dynT: T.dynT,
      atlas: T.atlas,
      atlasS: sampler(T.atlas),
      noi: T.noi,
      noiS: sampler(T.noi),
      // the dashboard's sheet: for the cabin, and for the clock in the big wheel
      panelT: kind === 'paper' ? T.paper : /cabin|world|holes/.test(kind) ? T.panel : T.atlas,
      panelS: sampler(kind === 'paper' ? T.paper : /cabin|world|holes/.test(kind) ? T.panel : T.atlas),
      time: all.time,
      cnt: all.cnt,
      cr: all.cr,
      cu: all.cu,
      cf: all.cf,
      gauge: all.gauge,
      bake: o.bake || float(1),
      road: all.road,
      at: screenCoordinate.xy,
      eye: all.eye(cameraIndex),
      wx: all.wx,
      day: all.day,
      wild: all.wild,
      skyT: T.skyT,
      skyS: sampler(T.skyT),
      sun: all.sun,
      beam: all.beam,
      eup: all.eup,
      eface: all.eface,
      eaway: all.eaway,
      edown: all.edown,
      grey: all.grey,
      sig: all.sig,
      sunNear: all.sunNear,
      sunFar: all.sunFar,
      nearT: T.nearT,
      farT: T.farT,
    })
  // Where a corner is in the picture. Everything here is where it is in the world, so nothing has a matrix of its own, and three.js needn't keep one for it.
  const place = (m, p) => {
      // (the step from the camera first: out in the mountains, 9000 metres from the middle of the map, a number has no room for that and for millimetres)
      m.vertexNode = all.see(cameraIndex).mul(vec4(p.sub(all.at(cameraIndex)), 1))
      m.setupVertex = () => null
    },
    base = () => {
      const m = new THREE.NodeMaterial()
      m.side = THREE.DoubleSide
      m.fog = false
      m.lights = false
      return m
    }
  const aUv = attribute('uv', 'vec2'),
    aDat = attribute('dat', 'vec4'),
    aCol = attribute('col', 'vec3'),
    aN = attribute('normal', 'vec3'),
    aP = attribute('position', 'vec3')
  // things that stay put: one heap of them, tightly packed (heap.js)
  const hA = attribute('a', 'uvec4'),
    hB = attribute('b', 'uvec4'),
    hP = heapP({ a: hA }),
    hUv = heapF({ a: hB.xy }),
    hDat = heapD({ a: hA, b: hB, e: attribute('e', 'uvec2') }),
    pile = (kind) => {
      const m = base(),
        P = varying(hP)
      place(m, hP)
      m.fragmentNode = surf(kind, {
        P,
        N: varying(heapN({ w: hA.w })),
        uv: varying(hUv),
        dat: varying(hDat),
        tint: varying(heapC({ w: hB.w })),
        loc: P,
        ext: vec4(varying(heapZ({ w: hB.w })), 0, 0, 0),
      })
      return m
    },
    world = [pile('world'), pile('holes')]
  // the sky follows the camera
  const sky = base()
  const skyP = aP.add(all.at(cameraIndex))
  place(sky, skyP)
  sky.depthWrite = false
  sky.fragmentNode = surf('sky', {
    P: varying(skyP),
    N: varying(aN),
    uv: varying(aUv),
    dat: vec4(14, 0, 0, 0),
    tint: vec3(1),
    loc: vec3(0),
    ext: vec4(0),
  })
  // cars: one row of the table each. A slot says which: the sim hands the detailed models to the cars that are close.
  const cars = (firstSlot) => {
    const m = base(),
      first = uniform(firstSlot, 'int') // not a constant, so that all of them share one shader
    const get = (row, col) => rowFn({ row, col, dynT: T.dynT }),
      row = slotFn({ k: instanceIndex.toInt().add(first), dynT: T.dynT }),
      tau = all.tau(cameraIndex),
      q = partFn({ p: aP, dat: aDat, row, tau, dynT: T.dynT }),
      p = carPosFn({ p: q, row, tau, dynT: T.dynT }),
      n = partDirFn({ n: aN, dat: aDat, row, tau, dynT: T.dynT })
    place(m, p)
    const is = (k) => aDat.x.sub(k).abs().lessThan(0.5),
      own = get(row, 7)
    m.fragmentNode = surf('cars', {
      P: varying(p),
      N: varying(carDirFn({ p: n, row, dynT: T.dynT })),
      uv: varying(is(35).select(aUv.add(own.yz.mul(vec4(1, PLATES, 0, 0).xy)), aUv)),
      dat: varying(vec4(aDat.x, get(row, 3).w, aDat.z, aDat.w)),
      tint: varying(
        is(30)
          .or(is(39))
          .select(get(row, 3).xyz, is(42).select(get(row, 6).xyz, aCol)),
      ),
      loc: varying(q),
      ext: varying(vec4(get(row, 2).w, get(row, 1).w, get(row, 4).w, own.w)),
      bake: varying(attribute('zone', 'float')),
    })
    return m
  }
  // people, one row of the table each
  const folk = base()
  {
    const row = instanceIndex.toInt().add(FOLK_ROW),
      get = (col) => rowFn({ row, col, dynT: T.dynT }),
      p = folkFn({ p0: aP, dat: aDat, row, n: float(0), dynT: T.dynT }),
      is = (k) => aDat.z.sub(k).abs().lessThan(0.5).and(aDat.x.lessThan(48.5))
    place(folk, p)
    folk.fragmentNode = surf('folk', {
      P: varying(p),
      N: varying(folkFn({ p0: aN, dat: aDat, row, n: float(1), dynT: T.dynT })),
      uv: varying(aUv),
      dat: varying(vec4(aDat.x, get(6).w, aDat.z, get(2).z.div(1024).floor())),
      tint: varying(
        is(0).select(
          get(6).xyz,
          is(1).select(get(7).xyz, is(2).select(vec3(0.36, 0.255, 0.19), is(3).select(vec3(0.014, 0.011, 0.01).mul(get(7).w), aCol))),
        ),
      ),
      loc: varying(aP),
      ext: vec4(0, 0, 0, 1),
      bake: varying(attribute('zone', 'float')),
    })
  }
  // and everybody else in town
  const mob = base(),
    mobT = texture(mobTex)
  {
    const row = instanceIndex.toInt(),
      get = (col) => mobRow({ row, col, mobT }),
      p = mobFn({ p0: aP, dat: aDat, row, n: float(0), mobT }),
      is = (k) => aDat.z.sub(k).abs().lessThan(0.5)
    place(mob, p)
    mob.fragmentNode = surf('folk', {
      P: varying(p),
      N: varying(mobFn({ p0: aN, dat: aDat, row, n: float(1), mobT })),
      uv: varying(aUv),
      dat: varying(
        vec4(
          aDat.x,
          get(2).w,
          is(5).select(get(3).w.div(8).floor().greaterThan(2.5).select(float(-2), float(-1)), float(0)),
          get(1).w.div(16).floor(),
        ),
      ),
      tint: varying(
        is(0).select(
          get(2).xyz,
          is(1).select(
            get(3).xyz,
            is(2).select(
              vec3(0.36, 0.255, 0.19),
              is(3).select(vec3(0.014, 0.011, 0.01).mul(get(3).w.mod(8)), is(5).select(brolly({ k: get(3).w.div(8).floor() }), aCol)),
            ),
          ),
        ),
      ),
      loc: varying(aP),
      ext: vec4(0, 0, 0, 1),
      bake: varying(attribute('zone', 'float')),
    })
  }
  // the cabin of the car the camera rides in, and the papers in it
  const M = all.carM(cameraIndex),
    cp = mulFn({ M, p: vec4(aP, 1) }),
    ours = (kind) => {
      const m = base()
      place(m, cp)
      m.fragmentNode = surf(kind, {
        P: varying(cp),
        N: varying(mulFn({ M, p: vec4(aN, 0) })),
        uv: varying(aUv),
        dat: varying(vec4(aDat.x, all.camS, aDat.z, aDat.w)),
        tint: varying(aCol),
        loc: varying(aP),
        ext: vec4(all.camTun, varying(all.glow(aDat.w.clamp(0, LIGHTS - 1))), 0, 1),
        bake: varying(attribute('zone', 'float')),
      })
      return m
    },
    cabin = ours('cabin'),
    paper = ours('paper')
  // the driver's arms, and the wheel they hold: arms.js says how they lie, limbs.js what that means for every point of them
  const limbs = base(),
    limb = (what) =>
      limbFn({
        p0: aP,
        n0: aN,
        uv: aUv,
        dat: aDat,
        w: attribute('bone', 'vec4'),
        b: attribute('kin', 'vec4'),
        zone: attribute('zone', 'float'),
        what: int(what),
        T: T.limb,
      }),
    lp = limb(0),
    lc = mulFn({ M, p: vec4(lp.xyz, 1) })
  place(limbs, lc)
  limbs.fragmentNode = surf('limbs', {
    P: varying(lc),
    N: varying(mulFn({ M, p: vec4(limb(1).xyz, 0) })),
    uv: varying(aUv),
    dat: varying(vec4(aDat.x, all.camS, aDat.z, aDat.w)),
    tint: varying(aCol),
    loc: varying(lp.xyz),
    ext: vec4(all.camTun, 0, 0, 1),
    bake: varying(lp.w),
  })
  // and the wipers, which go to and fro on the outside of its windscreen
  const wipers = base()
  const wp = mulFn({ M, p: vec4(wipeFn({ p: aP, which: aDat.y, up: all.wipe(cameraIndex), n: float(0) }), 1) })
  place(wipers, wp)
  wipers.fragmentNode = surf('cabin', {
    P: varying(wp),
    N: varying(mulFn({ M, p: vec4(wipeFn({ p: aN, which: aDat.y, up: all.wipe(cameraIndex), n: float(1) }), 0) })),
    uv: varying(aUv),
    dat: varying(vec4(aDat.x, all.camS, 0, 0)),
    tint: varying(aCol),
    loc: varying(wipeFn({ p: aP, which: aDat.y, up: all.wipe(cameraIndex), n: float(0) })),
    ext: vec4(all.camTun, 0, 0, 1),
    bake: float(1),
  })
  // The same things once more, for the sun: where they are, and nothing about what they look like.
  // (seen from where the sun is, and that is another camera)
  const shade = (m, p) => {
      m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p, 1)))
      m.setupVertex = () => null
    },
    castAll = (p) => {
      const m = base()
      shade(m, p)
      m.fragmentNode = vec4(varying(cameraViewMatrix.mul(vec4(p, 1)).z).add(SUN_FAR), 0, 0, 1)
      return m
    },
    cast = (p, dat = aDat, uv = aUv) => {
      const m = base()
      shade(m, p)
      m.fragmentNode = castFn({
        z: varying(cameraViewMatrix.mul(vec4(p, 1)).z),
        uv: varying(uv),
        dat: varying(dat),
        noi: T.noi,
        noiS: sampler(T.noi),
      })
      return m
    }
  const casting = {
    world: [castAll(hP), cast(hP, hDat, hUv)],
    cars: (firstSlot) => {
      const row = slotFn({ k: instanceIndex.toInt().add(uniform(firstSlot, 'int')), dynT: T.dynT }),
        q = partFn({ p: aP, dat: aDat, row, tau: float(0), dynT: T.dynT })
      return cast(carPosFn({ p: q, row, tau: float(0), dynT: T.dynT }))
    },
    folk: cast(folkFn({ p0: aP, dat: aDat, row: instanceIndex.toInt().add(FOLK_ROW), n: float(0), dynT: T.dynT })),
    mob: cast(mobFn({ p0: aP, dat: aDat, row: instanceIndex.toInt(), n: float(0), mobT })),
    // your own car, while the camera sits in it: nobody sees it, but its shadow runs along beside it
    own: cast(mulFn({ M: all.carM(0), p: vec4(aP, 1) })),
  }
  return { u, all, board, T, place, world, sky, cars, folk, mob, cabin, paper, limbs, wipers, skyMap, casts, casting }
}

export function noiseTexture(size = 256) {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    out = new Uint8Array(size * size * 4)
  for (let ch = 0; ch < 4; ch++) {
    const acc = new Float32Array(size * size)
    let amp = 1,
      tot = 0
    for (let g = ch === 3 ? 64 : 4 * (1 + (ch % 2)); g <= 128; g *= 2) {
      const grid = Float32Array.from({ length: g * g }, rnd),
        k = g / size
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const fx = x * k,
            fy = y * k,
            ix = Math.floor(fx),
            iy = Math.floor(fy)
          let u = fx - ix,
            v = fy - iy
          u = u * u * (3 - 2 * u)
          v = v * v * (3 - 2 * v)
          const G = (a, b) => grid[((b + g) % g) * g + ((a + g) % g)]
          acc[y * size + x] +=
            amp * ((G(ix, iy) * (1 - u) + G(ix + 1, iy) * u) * (1 - v) + (G(ix, iy + 1) * (1 - u) + G(ix + 1, iy + 1) * u) * v)
        }
      tot += amp
      amp *= 0.62
    }
    for (let i = 0; i < acc.length; i++) out[i * 4 + ch] = Math.max(0, Math.min(255, ((acc[i] / tot - 0.5) * 1.9 + 0.5) * 255))
  }
  const t = new THREE.DataTexture(out, size, size)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
