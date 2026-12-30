import { FINGERS, FORE, UPPER } from './hands.js'
import { HUB, TILT, RIM, SECTION } from './wheel.js'

// What the graphics card has to know about the driver's arms and the steering wheel: where every point of them is, and what they are made
// of. Their shapes never change in memory. A small table (arms.js writes it) says how far each joint is bent, how the arms lie and how far
// the wheel is turned, and everything follows from that, in the vertex shader. So a driver at work costs no more than one at rest.
//
// The table is 8 wide. Two rows for each arm: 0 where the wrist is, 1 to 3 the hand's three directions, 4 to 7 the four fingers; then the
// thumb (two places), how the wrist is bent and how far the forearm is turned, which way the forearm runs, which way the crook of the elbow
// looks, how far it is bent, and how far the sleeve has slipped. The right arm is a left one in a mirror until the very end. The last row is
// the wheel's.
export const WIDE = 8,
  HIGH = 5
const f = (x) => (Math.abs(x) < 1e-6 ? '0.0' : x.toFixed(6)),
  v3 = (a) => `vec3f(${a.map(f).join(', ')})`,
  list = (name, type, a) => `const ${name} = array<${type}, ${a.length}>(${a.join(', ')});`
export const KNIT = 0.05, // how long the cuff is
  FAR = 0.62 // and the sleeve, from the edge of the cuff to over the shoulder

const thumb = FINGERS[4],
  pad = [
    thumb.axis[1] * thumb.dir[2] - thumb.axis[2] * thumb.dir[1],
    thumb.axis[2] * thumb.dir[0] - thumb.axis[0] * thumb.dir[2],
    thumb.axis[0] * thumb.dir[1] - thumb.axis[1] * thumb.dir[0],
  ]
// ---------------------------------------------------------------- where it is
export const BEND = /* wgsl */ `
const FORE = ${f(FORE)}; const UPPER = ${f(UPPER)}; const KNIT = ${f(KNIT)}; const MIDDLE = ${f(HUB[0])};
${list(
  'FJ',
  'vec3f',
  FINGERS.flatMap(({ J }) => J.slice(0, 3).map(v3)),
)}
${list(
  'FA',
  'vec3f',
  FINGERS.map(({ axis }) => v3(axis)),
)}
fn row(T: texture_2d<f32>, c: i32, r: i32) -> vec4f { return textureLoad(T, vec2i(c, r), 0); }
fn spin(p: vec3f, c: vec3f, u: vec3f, a: f32) -> vec3f { let q = p - c; let s = sin(a); let k = cos(a); return c + q * k + cross(u, q) * s + u * (dot(u, q) * (1.0 - k)); }
// along with a finger: so much of the way with each of its joints, the last one first. o is 0 for a direction
fn carry(p0: vec3f, i: i32, w: vec3f, o: f32, r: i32, T: texture_2d<f32>) -> vec3f {
  var p = p0; let u = FA[i]; let c0 = FJ[i * 3] * o; let c1 = FJ[i * 3 + 1] * o; let c2 = FJ[i * 3 + 2] * o;
  if (i < 4) { let a = row(T, 4 + i, r); p = spin(p, c2, u, -a.z * w.z); p = spin(p, c1, u, -a.y * w.y); p = spin(p, c0, u, -a.x * w.x); return spin(p, c0, vec3f(0.0, 0.0, 1.0), -a.w * w.x); }
  let a = row(T, 0, r + 1); p = spin(p, c2, u, row(T, 1, r + 1).x * w.z); p = spin(p, c1, u, a.w * w.y); let l = length(a.xyz); if (l < 0.0001) { return p; } return spin(p, c0, a.xyz / l, l * w.x);
}
fn hand(p0: vec3f, n: vec4f, w: vec4f, b: vec4f, o: f32, r: i32, T: texture_2d<f32>) -> vec3f {
  let i = i32(n.z + 0.5); var p = carry(p0, i, w.xyz, o, r, T);
  if (b.y > 0.0) { let k = i32(b.x + 0.5); let q = carry(p0, k, vec3f(b.z, 0.0, 0.0), o, r, T); let own = select(1.0 - b.y, 1.0, i == 4 || k == 4); p = p0 + (p - p0) * own + (q - p0) * b.y; if (o < 0.5) { p = normalize(p); } }
  let v = row(T, 2, r + 1).xyz; let l = length(v); if (l > 0.0001 && w.w < 1.0) { p = spin(p, vec3f(0.0), v / l, l * (1.0 - w.w)); }
  return row(T, 0, r).xyz * o + row(T, 1, r).xyz * p.x + row(T, 2, r).xyz * p.y + row(T, 3, r).xyz * p.z;
}
fn dice(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
fn lumps(p: vec3f) -> f32 {
  let i = floor(p); let g = fract(p); let u = g * g * (3.0 - 2.0 * g);
  return mix(mix(mix(dice(i), dice(i + vec3f(1.0, 0.0, 0.0)), u.x), mix(dice(i + vec3f(0.0, 1.0, 0.0)), dice(i + vec3f(1.0, 1.0, 0.0)), u.x), u.y),
    mix(mix(dice(i + vec3f(0.0, 0.0, 1.0)), dice(i + vec3f(1.0, 0.0, 1.0)), u.x), mix(dice(i + vec3f(0.0, 1.0, 1.0)), dice(i + vec3f(1.0, 1.0, 1.0)), u.x), u.y), u.z);
}
// Cloth between two folds: round on top, and narrow where two of them meet. From 0 in there to 1.
fn fold(x: f32) -> f32 { let s = sin(x * 3.14159265); return sqrt(s * s + 0.055) * 0.974; }
// How far the cloth stands off, in metres. s: how far from the wrist it is, e: how far from the cuff along the cloth, v: how far round,
// from the side of the thumb. The crook of the elbow is at v = 0.
fn cloth(s: f32, e: f32, v0: f32, bent: f32, turned: f32, seed: f32) -> f32 {
  let v = v0 - 6.2831853 * round(v0 / 6.2831853); let ring = vec3f(cos(v), sin(v), 0.0);
  let n = lumps(ring * 1.7 + vec3f(3.0, 5.0, s * 17.0 + seed * 9.0)) - 0.5; let n2 = lumps(ring * 3.1 + vec3f(9.0, 2.0, s * 41.0 + seed * 5.0)) - 0.5;
  // gathered where it is sewn to the cuff, and pushed up into rolls above it
  var h = 0.0021 * (cos(v * 15.0 + 4.0 * n) * 0.6 + cos(v * 9.0 + 2.0 + 5.0 * n2) * 0.5) * exp(-e / 0.021) * smoothstep(0.0, 0.004, e);
  h += 0.0075 * (fold((e + 0.012 * sin(v + seed * 2.0) + 0.016 * n) / 0.033) - 0.62) * exp(-sq2((e - 0.042) / 0.038)) * (0.75 + 0.5 * sin(v * 1.0 + seed));
  // where the arm bends the cloth is too long on the inside: folds run out from the crook, and end before they get round it
  let d = s - FORE; let c = abs(v) * 0.052; let run = length(vec2f(d, c)); let way = atan2(d, c + 0.012); let deep = smoothstep(0.15, 1.35, bent);
  let near = smoothstep(0.016, 0.052, run) * (1.0 - smoothstep(0.080, 0.17, run));
  h += 0.0115 * deep * near * (fold(way * 1.62 + 0.5 + 0.5 * n + 0.13 * sin(v + seed)) - 0.55) * (1.0 - 0.55 * smoothstep(0.06, 0.13, c));
  // drawn tight over the elbow itself
  h -= 0.004 * deep * exp(-sq2(d / 0.05)) * smoothstep(0.09, 0.15, c);
  // and turned like a screw when the hand turns
  h += 0.0030 * clamp(abs(turned), 0.15, 1.4) * (fold((v * 0.9 * sign(turned + 0.001) + s * 13.0 + n) / 1.0) - 0.6) * smoothstep(0.03, 0.08, e) * (1.0 - smoothstep(0.13, 0.2, e));
  // the upper arm hangs in it loosely
  h += 0.0060 * (fold((s * 1.0 + 0.05 * sin(v + 0.7 + seed) + 0.03 * n) / 0.085) - 0.6) * smoothstep(0.04, 0.12, d) * (0.6 + 0.4 * deep);
  return h + 0.0052 * n + 0.0024 * n2;
}
fn sq2(x: f32) -> f32 { return x * x; }
// a place on the sleeve: q metres along it from the edge of the cuff, v round it. In w: how far the cloth stands off there
fn sleeve(q: f32, v: f32, r: i32, T: texture_2d<f32>) -> vec4f {
  let O = row(T, 0, r).xyz; let F = row(T, 3, r + 1); let C = row(T, 4, r + 1); let X = row(T, 5, r + 1); let Z = cross(X.xyz, F.xyz); let seed = f32(r);
  let e = max(q - KNIT, 0.0); var s = X.w + q; var a = vec2f(0.0315, 0.0246); var h = 0.0;
  if (q < 0.0) { a += vec2f(q * 0.55); s = X.w - q * 0.6; }
  if (e > 0.0) {
    // it falls back over its cuff before it goes up the arm
    let t = e / 0.0075; let puff = 0.75 + 0.35 * sin(v * 2.0 + seed) + 0.2 * sin(v * 3.0 + 1.0); s -= 0.0095 * t * exp(1.0 - t) * puff;
    let full = mix(mix(0.0470, 0.0530, smoothstep(0.02, 0.13, e)), 0.0660, smoothstep(FORE - 0.03, FORE + UPPER - 0.06, s)); a = mix(a + vec2f(0.0005), vec2f(full), smoothstep(0.0, 0.024, e));
    h = cloth(s, e, v, C.w, F.w, seed); let top = max(s - (FORE + UPPER - 0.015), 0.0) / 0.078; let round_ = sqrt(max(1.0 - top * top, 0.0)); a *= round_; h *= smoothstep(0.1, 0.7, round_);
  }
  // round the forearm, which turns along with the hand; at the elbow no more
  let g = v + F.w * smoothstep(0.03, FORE - 0.02, s); let dir = X.xyz * cos(g) + Z * sin(g);
  var p = O - F.xyz * s + X.xyz * (cos(g) * (a.x + h)) + Z * (sin(g) * (a.y + h));
  // the cuff sits round a wrist that isn't round
  p -= Z * (0.0018 * (1.0 - smoothstep(0.0, 0.03, e)));
  let E = O - F.xyz * FORE; let H = cross(-F.xyz, C.xyz); p = spin(p, E, H, C.w * smoothstep(FORE - 0.056, FORE + 0.056, s));
  // what is loose hangs down
  p.y -= 0.0060 * smoothstep(0.012, 0.06, e) * (1.0 - smoothstep(0.30, 0.42, s)) * (1.0 - 0.6 * exp(-sq2((s - FORE) / 0.05)));
  return vec4f(p, h);
}`
export const LIMB = /* wgsl */ `
fn limb(p0: vec3f, n0: vec3f, uv: vec2f, dat: vec4f, w: vec4f, b: vec4f, zone: f32, what: i32, T: texture_2d<f32>) -> vec3f {
  let part = i32(dat.y + 0.5); let o = select(1.0, 0.0, what == 1); let W = row(T, 0, 4);
  if (part == 6) { if (what == 2) { return vec3f(zone, 0.0, 0.0); } return select(p0, n0, what == 1); }     // the driver, who sits
  if (part == 0 || part == 5) {
    // the wheel, and what stands still behind it
    var p = select(p0, n0, what == 1); let c = select(cos(W.x), 1.0, part == 5); let s = select(sin(W.x), 0.0, part == 5); p = vec3f(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
    if (what == 2) {
      // in the shade of the hands on it
      var ao = zone; if (part == 0 && length(p.xy) > ${f(RIM - 0.03)}) { let at = atan2(p.y, p.x); for (var k = 0; k < 2; k++) { let H = row(T, 1 + k, 4); let d = abs(at - H.x - 6.2831853 * round((at - H.x) / 6.2831853)) * ${f(RIM)}; ao *= 1.0 - 0.72 * H.y * (1.0 - smoothstep(0.036, 0.066, d)); } }
      return vec3f(ao, 0.0, 0.0);
    }
    return vec3f(p.x, p.y * ${f(Math.cos(TILT))} + p.z * ${f(Math.sin(TILT))}, p.z * ${f(Math.cos(TILT))} - p.y * ${f(Math.sin(TILT))}) + ${v3(HUB)} * o;
  }
  let right = part == 2 || part == 4; let r = select(0, 2, right); var p = vec3f(0.0);
  if (part < 3) {
    if (what == 2) { var shut = 0.0; let i = i32(dat.z + 0.5); if (i < 4) { let a = row(T, 4 + i, r); shut = a.x + a.y; } else { shut = row(T, 4, r).x + row(T, 4, r).y; } return vec3f(mix(zone, b.w, smoothstep(0.7, 1.9, shut)), shut, 0.0); }
    p = hand(select(p0, n0, what == 1), dat, w, b, o, r, T);
  } else {
    let q = sleeve(uv.x, uv.y, r, T); if (what == 2) { let e = uv.x - KNIT; return vec3f(zone * clamp(0.80 + q.w * 62.0, 0.30, 1.0) * mix(0.45, 1.0, smoothstep(0.0, 0.012, abs(e))) * (1.0 - 0.45 * smoothstep(FORE + 0.17, FORE + 0.27, uv.x)), q.w, 0.0); }
    p = q.xyz; if (what == 1) { let d = 0.0016; let A = sleeve(uv.x + d, uv.y, r, T).xyz - q.xyz; let B = sleeve(uv.x, uv.y + 0.035, r, T).xyz - q.xyz; p = cross(B, A); p = p / max(length(p), 0.0000001); }
  }
  if (right) { p.x = select(2.0 * MIDDLE - p.x, -p.x, what == 1); }
  return p;
}`

// ---------------------------------------------------------------- what it is made of
// The pattern of the glove is drawn in the space of the open hand, so it goes along wherever the hand goes. Everything on it is a height,
// in metres: the light finds the seams by itself (see \`lifted\`).
export const STUFF = /* wgsl */ `
const KNIT = ${f(KNIT)};
${list(
  'FK',
  'vec3f',
  FINGERS.slice(0, 4).map(({ J }) => v3(J[0])),
)}
${list(
  'FD',
  'vec2f',
  FINGERS.slice(0, 4).map(({ dir }) => `vec2f(${f(dir[0])}, ${f(dir[1])})`),
)}
${list(
  'FL',
  'vec3f',
  FINGERS.slice(0, 4).map(({ bones, thick }) => v3([bones[0], bones[0] + bones[1], thick[0]])),
)}
// noise in three dimensions, from 0 to 1: a flat picture of a grain would be drawn out into streaks on the sides of a finger
fn speck(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
fn grain(p: vec3f) -> f32 {
  let i = floor(p); let g = fract(p); let u = g * g * (3.0 - 2.0 * g);
  return mix(mix(mix(speck(i), speck(i + vec3f(1.0, 0.0, 0.0)), u.x), mix(speck(i + vec3f(0.0, 1.0, 0.0)), speck(i + vec3f(1.0, 1.0, 0.0)), u.x), u.y),
    mix(mix(speck(i + vec3f(0.0, 0.0, 1.0)), speck(i + vec3f(1.0, 0.0, 1.0)), u.x), mix(speck(i + vec3f(0.0, 1.0, 1.0)), speck(i + vec3f(1.0, 1.0, 1.0)), u.x), u.y), u.z);
}
struct Stuff { h: f32, kind: f32, thread: f32, shade: f32, worn: f32 };
fn bump(x: f32, w: f32) -> f32 { return exp(-(x * x) / (w * w)); }
// a row of stitches along x, d away from it: how much of a thread is there
fn sewn(x: f32, d: f32, long: f32, thin: f32, px: f32) -> f32 { let t = abs(fract(x / long) - 0.5) * long; return (1.0 - smoothstep(long * 0.32 - px, long * 0.32 + px, t)) * (1.0 - smoothstep(thin - px * 0.6, thin + px * 0.6 + 0.00005, abs(d))); }
fn glove(q: vec3f, px: f32, noi: texture_2d<f32>, noiS: sampler) -> Stuff {
  var o = Stuff(0.0, 0.0, 0.0, 1.0, 0.0); let back = smoothstep(-0.004, 0.003, q.z);
  // which finger this is: s along it from the knuckle, a across it, towards the thumb, z out of its back
  var s = 0.0; var a = 9.0; var z = 0.0; var L = FL[0];
  for (var i = 0; i < 4; i++) { let d = q - FK[i]; let t = dot(d.xy, FD[i]); let c = d.x * FD[i].y - d.y * FD[i].x; if (abs(c) < abs(a)) { a = c; s = t; z = d.z; L = FL[i]; } }
  let T0 = ${v3(thumb.J[1])}; let tu = ${v3(thumb.dir)}; let ta = ${v3(thumb.axis)}; let tn = ${v3(pad)}; let td = q - T0; let ts = dot(td, tu); let tl = td - tu * ts; let thumb = length(tl) < 0.0185 && ts > -0.024;
  // leather: a fine grain, and soft unevenness over what is under it
  let g2 = textureSampleLevel(noi, noiS, vec2f(q.x - q.z * 0.9, q.y + q.z * 0.4) * 5.3 + 0.31, 1.0); let q0 = q + vec3f(0.31, 0.27, 0.23); let fine = 1.0 - smoothstep(0.00025, 0.0009, px); let g1 = grain(q0 * 210.0);
  var skin_ = 0.0; if (fine > 0.0) { skin_ = fine * (0.00015 * (grain(q0 * 1150.0) - 0.5) + 0.00007 * (grain(q0 * 2600.0) - 0.5)); }
  o.h = skin_ + 0.00030 * (g1 - 0.5) + 0.0008 * (g2.y - 0.5); o.worn = 0.65 * g2.x + 0.35 * g1;
  // the thumb is a piece of its own, set in with a seam round its root
  { let j = dot(q - ${v3([0.0435, 0.0372, -0.0195])}, ${v3([0.66, 0.68, -0.33])}); if (abs(j) < 0.005 && length(tl) < 0.034 && q.y < 0.075) { o.h += 0.0006 * bump(j, 0.0008) - 0.0004 * bump(j - 0.0013, 0.0005); let x = atan2(dot(tl, ta), dot(tl, tn)) * 0.019; o.thread = max(o.thread, sewn(x, j + 0.0014, 0.0027, 0.00025, px)); o.shade *= 1.0 - 0.3 * bump(j - 0.0013, 0.0005); } }
  if (thumb) {
    // seams down both of its sides, and wrinkles where it bends
    let c = dot(tl, ta); let n = dot(tl, tn); if (ts > -0.012) { let e = n + 0.0015; o.h += 0.00075 * bump(e, 0.00075); o.thread = max(o.thread, sewn(ts + abs(c) * 0.4, e + 0.0014, 0.0027, 0.00026, px)); o.shade *= 1.0 - 0.35 * bump(e + 0.0009, 0.0005); }
    for (var k = 0; k < 2; k++) { let j = ts - f32(k) * 0.0335; o.h += 0.00042 * bump(j, 0.0068) * (abs(sin(j * 1050.0 + 5.0 * g1 + 2.0 * g2.y)) - 0.5) * smoothstep(0.004, -0.004, n); }
  } else if (q.y > 0.068) {
    let r = L.z; let side = smoothstep(0.35, 0.75, abs(a) / r);
    // seams down both sides of a finger, and round its end
    if (s > 0.012) { let e = z - 0.0016; o.h += 0.00075 * bump(e, 0.00075) * max(side, smoothstep(L.y + 0.012, L.y + 0.02, s)); o.thread = max(o.thread, side * sewn(s, e - 0.0014, 0.0027, 0.00026, px)); o.shade *= 1.0 - 0.35 * side * bump(e - 0.0009, 0.0005); }
    // wrinkles over both joints, deeper on the inside
    for (var k = 0; k < 2; k++) { let j = s - select(L.x, L.y, k == 1); let deep = select(0.0008, 0.0004, z > 0.0); o.h += deep * bump(j, 0.0072) * (abs(sin(j * 900.0 + 6.0 * g1 + 3.0 * g2.y + a * 60.0)) - 0.55); }
    // rows of holes over the first bone, for the air
    if (z > 0.2 * r && s > 0.0155 && s < 0.0385) { let x = vec2f(a / 0.0037, (s - 0.0155) / 0.0039); let b = floor(x.y); let m = vec2f(fract(x.x + 0.5 * (b % 2.0) + 0.5) - 0.5, fract(x.y) - 0.5) * vec2f(0.0037, 0.0039); if (abs(a) < 0.0066) { let e = 1.0 - smoothstep(0.00062 - px * 0.5, 0.00078 + px * 0.5, length(m)); o.h -= 0.0008 * e; o.shade *= 1.0 - 0.88 * e; } }
    // the four openings over the knuckles
    if (z > 0.0) { let e = (length(vec2f((s - 0.0004) / 0.0093, a / 0.0069)) - 1.0) * 0.0079; opening(&o, e, atan2(a, s) * 0.0082, px); }
  } else {
    // three seams on the back of the hand, from between the knuckles towards the wrist
    if (back > 0.5) { for (var i = 0; i < 3; i++) { let A = 0.5 * (FK[i].xy + FK[i + 1].xy) - vec2f(0.0, 0.0115); let B = vec2f(A.x * 0.74 - 0.0010, 0.0455 - 0.0030 * abs(f32(i) - 1.0)); let v = B - A; let w = q.xy - A; let t = clamp(dot(w, v) / dot(v, v), 0.0, 1.0); let e = length(w - v * t); o.h += 0.00075 * bump(e, 0.0009); let l = length(v); let c = (w.x * v.y - w.y * v.x) / l; o.thread = max(o.thread, sewn(t * l, c, 0.0027, 0.00030, px) * step(0.001, t) * step(t, 0.999)); o.shade *= 1.0 - 0.22 * bump(e - 0.0016, 0.0005); } }
  }
  if (back > 0.5 && q.y < 0.06) {
    // the opening on the back of the hand, open down to the wrist, and the strap that closes it
    let c = q.xy - vec2f(-0.0015, 0.0275); let e0 = (length(c / vec2f(0.0118, 0.0128)) - 1.0) * 0.0122; let e1 = max(max(abs(c.x) - 0.0026, c.y), -0.0050 - q.y); let e = min(e0, e1); opening(&o, e, atan2(c.x, c.y) * 0.0122, px);
    let b = vec2f(q.x - 0.0125 + 0.0062, abs(q.y + 0.0035) - 0.0022); let d = select(length(max(b, vec2f(0.0))) - 0.0062, b.y - 0.0062, b.x < 0.0); let on = 1.0 - smoothstep(-0.0005 - px * 0.5, 0.0003 + px * 0.5, d);
    if (on > 0.0) { o.kind *= 1.0 - on; o.h = mix(o.h, 0.0017 + skin_ + 0.0002 * (g1 - 0.5) - 0.0005 * smoothstep(-0.0012, 0.0, d), on); o.thread = mix(o.thread, sewn(select(q.x, q.y, b.x > b.y), d + 0.0017, 0.0027, 0.00025, px), on); o.shade = mix(o.shade, 1.0, on);
      let k = length(q.xy - vec2f(0.0075, -0.0035)); let stud = 1.0 - smoothstep(0.0046 - px * 0.5, 0.0049 + px * 0.5, k); if (stud > 0.0) { o.kind = mix(o.kind, 2.0, stud); o.h += stud * (0.0014 * sqrt(max(1.0 - sq(k / 0.0050), 0.0)) - 0.0004 * bump(k - 0.0030, 0.0004)); o.thread *= 1.0 - stud; } o.shade *= 1.0 - 0.4 * bump(k - 0.0053, 0.0006); }
    o.shade *= 1.0 - 0.5 * (1.0 - on) * exp(-max(d, 0.0) / 0.0009);
  }
  // it ends below the wrist, with a hem; then there is skin
  let e = q.y + 0.0215; if (e < 0.0075) { let bare = 1.0 - smoothstep(-0.0002 - px * 0.5, 0.0002 + px * 0.5, e); o.h += 0.0006 * bump(e - 0.0018, 0.0016) * (1.0 - bare) - 0.0012 * bare; o.kind = max(o.kind, bare); o.thread = max(o.thread * (1.0 - bare), sewn(atan2(q.z + 0.002, q.x) * 0.0262, e - 0.0032, 0.0027, 0.00025, px)); o.shade *= 1.0 - 0.55 * bare * exp(e / 0.0016); }
  if (o.kind > 0.5 && o.kind < 1.5) { o.h = -0.0012 + 0.00020 * (g1 - 0.5) + 0.5 * skin_; if (q.y > 0.068) { o.h += 0.00016 * (abs(sin(s * 1150.0 + 7.0 * g1 + 5.0 * g2.y + a * a * 9000.0)) - 0.5) * smoothstep(0.009, 0.002, abs(s)); } }
  return o;
}
// The edge of an opening: a hem, sewn down, and skin inside. e: how far outside its edge, x: how far round
fn opening(o: ptr<function, Stuff>, e: f32, x: f32, px: f32) {
  if (e > 0.004) { return; } let bare = 1.0 - smoothstep(-0.0002 - px * 0.5, 0.0002 + px * 0.5, e);
  (*o).h += (0.0008 * bump(e - 0.0011, 0.0011) - 0.0001) * (1.0 - bare); (*o).thread = max((*o).thread * (1.0 - bare) * step(0.0024, e), sewn(x, e - 0.0021, 0.0026, 0.00025, px));
  (*o).kind = max((*o).kind, bare); (*o).shade *= mix(1.0 - 0.3 * bump(e - 0.0029, 0.0005), 1.0 - 0.75 * exp(e / 0.0017), bare);
}
// cloth: q.x along the sleeve, q.y round it. Woven, creased a little everywhere, and sewn along the cuff and down the inside
fn sleeved(q: vec3f, px: f32, noi: texture_2d<f32>, noiS: sampler) -> Stuff {
  var o = Stuff(0.0, 0.0, 0.0, 1.0, 0.0); let c = vec2f(q.x, q.y * 0.052); let n1 = textureSampleLevel(noi, noiS, c * vec2f(5.1, 4.3), 0.0); let n2 = textureSampleLevel(noi, noiS, c.yx * vec2f(13.0, 11.0) + 0.4, clamp(log2(max(px * 3300.0, 1.0)), 0.0, 5.0));
  o.h = 0.0011 * (n1.y - 0.5) + 0.0006 * (n1.x - 0.5) + 0.00022 * (n2.y - 0.5); let fine = 1.0 - smoothstep(0.0001, 0.0003, px); o.h += 0.00003 * fine * sin((c.x + c.y) * 9000.0); o.worn = n1.z;
  let e = q.x - KNIT; o.h += 0.0005 * bump(e - 0.0045, 0.0012) - 0.0006 * bump(e - 0.0066, 0.0005); o.thread = sewn(c.y, e - 0.0066, 0.0030, 0.00022, px);
  let v = abs(q.y - 3.9 - 6.2831853 * round((q.y - 3.9) / 6.2831853)) * 0.052; if (e > 0.0) { o.h -= 0.0006 * bump(v, 0.0006); o.h += 0.0004 * bump(v - 0.0022, 0.0014); o.shade *= 1.0 - 0.4 * bump(v, 0.0007); }
  // the front, with its zip under a narrow placket
  if (q.z > 0.5 && abs(c.y) < 0.03) { let z = abs(c.y); o.h += 0.0016 * (1.0 - smoothstep(0.0125, 0.0150, z)) * smoothstep(0.0040, 0.0052, z); o.thread = max(o.thread, sewn(c.x, z - 0.0108, 0.0030, 0.00022, px)); o.shade *= 1.0 - 0.45 * bump(z - 0.0152, 0.0008);
    if (z < 0.0036) { let t = abs(fract(c.x / 0.0026 + select(0.0, 0.5, c.y > 0.0)) - 0.5); o.h += 0.0009 * (1.0 - smoothstep(0.12, 0.30, t)) * (1.0 - smoothstep(0.0022, 0.0034, z)); o.kind = 1.0 - smoothstep(0.0030, 0.0036, z); } }
  return o;
}
// the trousers: denim, with its ribs, a little lighter where it is worn
fn woven(q: vec3f, px: f32, noi: texture_2d<f32>, noiS: sampler) -> Stuff {
  var o = Stuff(0.0, 0.0, 0.0, 1.0, 0.0); let n1 = textureSampleLevel(noi, noiS, q.xy * 5.0, 0.0); let n2 = textureSampleLevel(noi, noiS, q.xy * vec2f(17.0, 26.0) + 0.3, clamp(log2(max(px * 6600.0, 1.0)), 0.0, 5.0)); let fine = 1.0 - smoothstep(0.0002, 0.0007, px);
  o.h = 0.0009 * (n1.y - 0.5) + 0.00035 * (n2.y - 0.5) + 0.00006 * fine * sin((q.x + q.y * 0.6) * 4600.0); o.worn = 0.6 * n1.x + 0.4 * n2.w; return o;
}
fn knitted(q: vec3f, px: f32) -> Stuff {
  var o = Stuff(0.0, 0.0, 0.0, 1.0, 0.0); let k = q.y * 46.0; let r = 0.5 + 0.5 * cos(k); o.h = 0.0011 * sqrt(r + 0.02); let fine = 1.0 - smoothstep(0.0002, 0.0007, px); let v = abs(fract(q.y * 46.0 / 6.2831853) - 0.5); o.h += 0.00018 * fine * r * sin((q.x + v * 0.0022) * 3700.0); o.shade = mix(0.42, 1.0, r); return o;
}
// The rim: black leather, sewn together along its inner side with a cross-stitch. q is a place on the wheel as it is made.
fn rimmed(q: vec3f, px: f32, noi: texture_2d<f32>, noiS: sampler) -> Stuff {
  var o = Stuff(0.0, 0.0, 0.0, 1.0, 0.0); let l = length(q.xy); let t = atan2(q.y, q.x); let b = atan2(q.z / ${f(SECTION[1])}, (l - ${f(RIM)}) / ${f(SECTION[0])}); let x = t * ${f(RIM)}; let c = (3.14159265 - abs(b)) * ${f((SECTION[0] + SECTION[1]) / 2)} * sign(b);
  let g1 = textureSampleLevel(noi, noiS, vec2f(x, b * 0.0147) * 15.6, clamp(log2(max(px * 4000.0, 1.0)), 0.0, 5.0)); let g2 = textureSampleLevel(noi, noiS, vec2f(x, b * 0.0147) * 4.0, 0.0);
  let g3 = textureSampleLevel(noi, noiS, vec2f(x, b * 0.0147) * 37.0 + 0.2, clamp(log2(max(px * 9500.0, 1.0)), 0.0, 6.0)); o.h = 0.00010 * (g3.w - 0.5) + 0.00006 * (g1.w - 0.5) + 0.00016 * (g1.y - 0.5) + 0.0004 * (g2.y - 0.5); o.worn = g2.x;
  let w = 0.0031; o.h -= 0.0007 * bump(c, 0.0005); o.h += 0.0004 * bump(abs(c) - 0.0014, 0.0012); o.shade *= 1.0 - 0.6 * bump(c, 0.0006);
  let u = fract(x / 0.0050); let one = c - w * (2.0 * u - 1.0); let two = c + w * (2.0 * u - 1.0); let e = min(abs(one), abs(two)) * 0.62; if (abs(c) < w + 0.0004) { let on = 1.0 - smoothstep(0.00035 - px * 0.4, 0.00050 + px * 0.6, e); o.thread = on; o.h += 0.0005 * on; o.shade = mix(o.shade * (1.0 - 0.5 * bump(e - 0.0006, 0.0003)), 1.0, on); }
  return o;
}
// How much of what comes in through the glass gets to a surface that looks that way: from above and ahead, mostly. Without it everything that
// lies in no lamp's light would be flat.
fn sees(n: vec3f) -> f32 { return 0.68 + 0.32 * dot(n, vec3f(-0.10, 0.80, -0.59)); }
// what a height does to the light: which way the surface looks where it has slopes of its own (after M. Mikkelsen)
fn lifted(N: vec3f, X: vec3f, Y: vec3f, dx: f32, dy: f32) -> vec3f { let A = cross(Y, N); let B = cross(N, X); let d = dot(X, A); let g = sign(d) * (dx * A + dy * B); return normalize(abs(d) * N - g + N * 0.0000000001); }
`
// Before the switch, because slopes may only be asked for where every pixel goes the same way. X and Y: how the place moves from one pixel
// to the next, in the car; qx and qy: the same on the glove, the sleeve or the wheel as it was made.
export const SLOPES = /* wgsl */ `
  let X = dpdx(loc); let Y = dpdy(loc); let qx = dpdx(tint); let qy = dpdy(tint); let px = clamp(sqrt(max(dot(qx, qx), dot(qy, qy))), 0.00002, 0.004); let own = normalize(vec3f(dot(N, cr), dot(N, cu), -dot(N, cf))); var up_ = own;`
const back = 'N = cr * up_.x + cu * up_.y - cf * up_.z;'
export const LIMBS = /* wgsl */ `
    case 80: { cabin = true; let g = glove(tint, px, noi, noiS); let a = glove(tint + qx, px, noi, noiS); let b = glove(tint + qy, px, noi, noiS); let much = 1.0 - smoothstep(0.0009, 0.0030, px); up_ = lifted(own, X, Y, (a.h - g.h) * much, (b.h - g.h) * much); ${back}
      alb = vec3f(0.086, 0.045, 0.0255) * (0.74 + 0.52 * g.worn); rough = 0.47 + 0.18 * (g.worn - 0.5); f0 = 0.042; alb = mix(alb, vec3f(0.20, 0.125, 0.070), g.thread * 0.8); rough = mix(rough, 0.8, g.thread);
      let bare = clamp(1.0 - abs(g.kind - 1.0), 0.0, 1.0); let stud = clamp(g.kind - 1.0, 0.0, 1.0); alb = mix(alb, vec3f(0.235, 0.128, 0.086) * (0.86 + 0.28 * g.worn), bare); rough = mix(rough, 0.55, bare); alb = mix(alb, vec3f(0.16, 0.145, 0.115), stud); f0 = mix(f0, 0.5, stud); rough = mix(rough, 0.26, stud); alb *= g.shade; amb = bake * mix(1.0, g.shade, 0.6) * sees(up_); break; }
    case 82: { cabin = true; let g = sleeved(tint, px, noi, noiS); let a = sleeved(tint + qx, px, noi, noiS); let b = sleeved(tint + qy, px, noi, noiS); let much = 1.0 - smoothstep(0.0015, 0.0045, px); up_ = lifted(own, X, Y, (a.h - g.h) * much, (b.h - g.h) * much); ${back}
      alb = vec3f(0.021, 0.024, 0.034) * (0.85 + 0.3 * g.worn) * g.shade; alb = mix(alb, vec3f(0.05, 0.053, 0.065), g.thread * 0.7); rough = 0.46; f0 = 0.042; alb = mix(alb, vec3f(0.10, 0.095, 0.085), g.kind); f0 = mix(f0, 0.45, g.kind); rough = mix(rough, 0.30, g.kind); amb = bake * sees(up_); break; }
    case 84: { cabin = true; let g = woven(tint, px, noi, noiS); let a = woven(tint + qx, px, noi, noiS); let b = woven(tint + qy, px, noi, noiS); let much = 1.0 - smoothstep(0.0012, 0.0040, px); up_ = lifted(own, X, Y, (a.h - g.h) * much, (b.h - g.h) * much); ${back}
      alb = vec3f(0.021, 0.024, 0.034) * (0.78 + 0.44 * g.worn) * g.shade; rough = 0.90; f0 = 0.022; amb = bake * sees(up_); break; }
    case 83: { cabin = true; let g = knitted(tint, px); let a = knitted(tint + qx, px); let b = knitted(tint + qy, px); let much = 1.0 - smoothstep(0.0012, 0.0035, px); up_ = lifted(own, X, Y, (a.h - g.h) * much, (b.h - g.h) * much); ${back}
      alb = vec3f(0.019, 0.021, 0.029) * g.shade; rough = 0.92; f0 = 0.02; amb = bake * mix(0.6, 1.0, g.shade) * sees(up_); break; }
    case 85: { cabin = true; let g = rimmed(tint, px, noi, noiS); let a = rimmed(tint + qx, px, noi, noiS); let b = rimmed(tint + qy, px, noi, noiS); let much = 1.0 - smoothstep(0.0009, 0.0030, px); up_ = lifted(own, X, Y, (a.h - g.h) * much, (b.h - g.h) * much); ${back}
      alb = vec3f(0.017, 0.0165, 0.016) * (0.8 + 0.4 * g.worn); rough = 0.42 + 0.16 * (g.worn - 0.5); f0 = 0.045; alb = mix(alb, vec3f(0.085, 0.082, 0.078), g.thread); rough = mix(rough, 0.75, g.thread); alb *= g.shade; amb = bake * sees(up_); break; }
    case 86: { cabin = true; let n1 = textureSampleLevel(noi, noiS, tint.xy * vec2f(9.0, 9.0), 0.0); alb = vec3f(0.018, 0.018, 0.019); rough = 0.36 + 0.10 * (n1.w - 0.5); f0 = 0.16; amb = bake * sees(own); break; }
    case 87: { cabin = true; let n1 = textureSampleLevel(noi, noiS, tint.xy * 14.0, 0.0); alb = vec3f(0.013); up_ = normalize(own + (n1.xyz - 0.5) * 0.05); ${back} rough = 0.40; f0 = 0.045; amb = bake * sees(up_); break; }`
