import * as THREE from 'three/webgpu'
import { wgsl, wgslFn, texture, sampler, float, vec2, screenCoordinate } from 'three/tsl'
import { Board, vec } from './board.js'
import { Lab } from './lab.js'
import { MAXN } from './shade.js'
import { block_letters, Deck } from './osd.js'
import { fnLift, fnTall, fnWet, fnGlass } from './wet.js'
import { BINS } from './weather.js'
import { HEADS } from './stop.js'
import { GLANCES } from './glance.js'

export const FAR = 7000 // as far as it sees

// The camera. The 3D scene is drawn up to 16 times per field, each at its own moment while the shutter is open and
// through its own point of the lens. After that comes everything a real camcorder did to the light on its way to tape.
const lib = wgsl(/* wgsl */ `
fn h1(p0: f32) -> f32 { var p = fract(p0 * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
fn h3(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
fn g3(p: vec3f) -> f32 { return (h3(p) + h3(p + 17.7) + h3(p + 39.1) + h3(p + 71.3) - 2.0) * 1.7; }
fn n1(x: f32, s: f32) -> f32 { let i = floor(x); let f = x - i; let u = f * f * (3.0 - 2.0 * f); return mix(h1(i + s * 57.3), h1(i + 1.0 + s * 57.3), u); }
fn sq(x: f32) -> f32 { return x * x; }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.30, 0.59, 0.11)); }
`)

const fnResolve = wgslFn(/* wgsl */ `
fn resolve(p: vec2f, atlas: texture_2d<f32>, sm: sampler, grid: vec4f, size: vec2f, lens: vec4f, shape: vec4f) -> vec4f {
  let q = p / size; let c = (q - 0.5) * vec2f(shape.x, 1.0); let r2 = dot(c, c) * shape.y; let f = (1.0 + lens.x * r2) / (1.0 + lens.x * 0.69444); var col = vec3f(0.0); var wet = 0.0; let n = i32(grid.z); let g = vec2f(grid.x, grid.y); let hp = 0.5 * g / vec2f(textureDimensions(atlas));
  let b = c * f / vec2f(shape.x, 1.0); let uR = clamp(b * (1.0 - lens.y) + 0.5, hp, 1.0 - hp); let uG = clamp(b + 0.5, hp, 1.0 - hp); let uB = clamp(b * (1.0 + lens.y) + 0.5, hp, 1.0 - hp);
  for (var i = 0; i < n; i++) { let o = vec2f(f32(i % i32(grid.x)), f32(i / i32(grid.x))); let S = textureSampleLevel(atlas, sm, (o + uG) / g, 0.0); let G = S.rgb; wet += S.a; if (lens.y > 0.0) { col += vec3f(textureSampleLevel(atlas, sm, (o + uR) / g, 0.0).r, G.g, textureSampleLevel(atlas, sm, (o + uB) / g, 0.0).b); } else { col += G; } }
    return vec4f(col / f32(n) * (1.0 - lens.z * r2 * r2 * 2.2), wet / f32(n));
}`)
const fnDown = wgslFn(/* wgsl */ `
fn down(p: vec2f, src: texture_2d<f32>, sm: sampler, size: vec2f) -> vec4f { let t = 0.25 / size; let u = p / size; return vec4f(min((textureSampleLevel(src, sm, u + vec2f(-t.x, -t.y), 0.0).rgb + textureSampleLevel(src, sm, u + vec2f(t.x, -t.y), 0.0).rgb + textureSampleLevel(src, sm, u + vec2f(-t.x, t.y), 0.0).rgb + textureSampleLevel(src, sm, u + vec2f(t.x, t.y), 0.0).rgb) * 0.25, vec3f(30000.0)), 1.0); }`)
const fnUp = wgslFn(/* wgsl */ `
fn up(p: vec2f, hi: texture_2d<f32>, lo: texture_2d<f32>, sm: sampler, size: vec2f, w: vec2f) -> vec4f { let u = p / size; let t = 2.0 / size; var c = vec3f(0.0);
  for (var y = -1; y < 2; y++) { for (var x = -1; x < 2; x++) { c += textureSampleLevel(lo, sm, u + vec2f(f32(x), f32(y)) * t, 0.0).rgb * f32((2 - abs(x)) * (2 - abs(y))) / 16.0; } }
  return vec4f(textureSampleLevel(hi, sm, u, 0.0).rgb * w.x + c * w.y, 1.0); }`)
// the wiper has scratched the windscreen in arcs, so every lamp throws a streak across them
const fnStreak = wgslFn(
  /* wgsl */ `
fn streak(p: vec2f, src: texture_2d<f32>, sm: sampler, size: vec2f, shift: vec2f, shape: vec4f) -> vec4f { let u = p / size; let pv = vec2f(0.30, 1.55) + shift; let d0 = (0.5 + (u - 0.5) * shape.zw - pv) * vec2f(1.33333, 1.0); let d = normalize(d0); let r = length(d0); var c = vec3f(0.0); var W = 0.0;
  for (var i = -14; i < 15; i++) { let k = f32(i); let w = exp(-abs(k) * 0.20); c += textureSampleLevel(src, sm, u + d / vec2f(1.33333, 1.0) / shape.zw * k * 0.0085, 0.0).rgb * w; W += w; }
  let a = atan2(d0.x, -d0.y); return vec4f(c / W * (0.55 + 0.9 * n1(r * 46.0, 3.0) * n1(a * 9.0 + 4.0, 1.0)), 1.0); }`,
  [lib],
)
const fnSmear = wgslFn(/* wgsl */ `
fn smear(p: vec2f, src: texture_2d<f32>, expT: texture_2d<f32>, size: vec2f) -> vec4f { let ex = textureLoad(expT, vec2i(0, 0), 0).x; var c = vec3f(0.0); let n = i32(size.y); for (var y = 0; y < n; y++) { c += min(max(textureLoad(src, vec2i(i32(p.x), y), 0).rgb * ex - 3.0, vec3f(0.0)), vec3f(2500.0)); } return vec4f(c / size.y, 1.0); }`)
// The light meter. x: what the picture has to be multiplied with, y: how bright it was at that, z: how much warmer than white the light is taken
// to be, as the logarithm of red over blue, and w: for how long it has been watching, in seconds, since the last cut.
//
// After a cut it begins with what an ordinary thing out of doors needs, or by day the first pictures would be white; at night that is more than it has.
//
// The white balance looks at whatever is neither black nor burnt out nor a colour no lamp has, goes most of the way towards what it finds, and takes
// its time about it (so does my-gecam's, whose camcorder this is after). Drive into a tunnel full of sodium lamps, and it is orange, and then less so.
// How far it goes, towards blue and towards orange, and what it takes for white: the light on the expressway at night, as it always was here. A sky
// after sunset is bluer than it can follow, and stays blue.
const WHITE = [-0.25, 0.6, 0.12]
const fnMeter = wgslFn(/* wgsl */ `
fn meter(p: vec2f, src: texture_2d<f32>, prev: texture_2d<f32>, a: vec4f, lim: vec3f, shape: vec4f, wb: vec4f) -> vec4f { let o = textureLoad(prev, vec2i(0, 0), 0); var ex = o.x * lim.z; if (ex <= 0.0 || a.w > 0.5) { ex = min(lim.y, 0.45); } let sz = vec2i(textureDimensions(src)); var t = 0.0; var w = 0.0; var warm = 0.0; var ww = 0.0;
  for (var y = 0; y < sz.y; y++) { for (var x = 0; x < sz.x; x++) { let q = ((vec2f(f32(x), f32(y)) + 0.5) / vec2f(sz) - vec2f(0.5, 0.52)) * shape.zw; if (max(abs(q.x), abs(q.y)) > 0.53) { continue; } let k = exp(-dot(q, q) * 5.0); let c = textureLoad(src, vec2i(x, y), 0).rgb; let l = dot(c, vec3f(0.30, 0.59, 0.11)) * ex; t += min(l, 1.5) * k; w += k;
    let hot = log(max(c.r, 1e-6) / max(c.b, 1e-6)); let odd = abs(log(max(c.g, 1e-6) / sqrt(max(c.r * c.b, 1e-12)))); let use_ = (0.25 + k) * smoothstep(0.004, 0.05, l) * (1.0 - smoothstep(0.5, 0.95, l)) * (1.0 - smoothstep(0.3, 0.7, odd)) * (1.0 - smoothstep(1.5, 2.6, abs(hot))); warm += hot * use_; ww += use_; } }
  let m = max(t / w, 0.0005); let e = log(a.x / m); let sp = select(a.y, a.z, e < 0.0); ex = clamp(ex * exp(clamp(e, -3.0, 3.0) * sp), lim.x, lim.y);
  var z = select(o.z, 0.0, a.w > 0.5); let since = select(o.w, 0.0, a.w > 0.5) + wb.x; if (ww > 0.5) { z = mix(z, clamp((warm / ww - wb.w) * 0.7, wb.y, wb.z), 1.0 - exp(-wb.x * select(0.3, 9.0, since < 0.5))); }
  return vec4f(ex, m, z, since); }`)

const fnSensor = wgslFn(
  /* wgsl */ `
fn sensor(p: vec2f, src: texture_2d<f32>, glareT: texture_2d<f32>, strT: texture_2d<f32>, smT: texture_2d<f32>, expT: texture_2d<f32>, osd: texture_2d<f32>, sm: sampler, size: vec2f, t: f32, k: vec4f, real: f32) -> vec4f {
  let ip = vec2i(p); let u = p / size; let light = textureLoad(expT, vec2i(0, 0), 0); let ex = light.x; let g = textureSampleLevel(glareT, sm, u, 0.0).rgb; let st = textureSampleLevel(strT, sm, u, 0.0).rgb;
  var c = textureLoad(src, ip, 0).rgb * (1.0 - k.x) + g * k.x + st * k.y; c *= ex; c += textureLoad(smT, vec2i(ip.x, 0), 0).rgb * k.z;
  c *= vec3f(1.03 * exp(-0.5 * light.z), 1.0, 0.95 * exp(0.5 * light.z));          // white balance, a little late, and a little off as ever
  let gain = clamp(ex / real * 24.0, 0.15, 1.6); let s = vec3f(p, t);
  c += (sqrt(max(c, vec3f(0.0))) * 0.020 + 0.0068) * gain * k.w * vec3f(g3(s), g3(s + 5.1) * 0.8, g3(s + 11.9) * 1.35);
  c = max(c + 0.0035, vec3f(0.0)); let o = c; c = select(c, 0.72 + 0.30 * (1.0 - exp(-(c - 0.72) / 0.62)), c > vec3f(0.72));    // knee, then the clip
  var v = pow(c, vec3f(0.47)); let Y = lum(v); v = mix(vec3f(Y), v, 0.30 + 0.70 * smoothstep(0.10, 0.62, Y));                      // colour is turned down in the dark to hide its noise
  let q = textureLoad(osd, ip, 0); v = mix(v, vec3f(q.r) * 0.94, q.a); return vec4f(v, 1.0);
}`,
  [lib],
)

// VHS: brightness gets about 3 MHz, colour about a sixth of that, both off a tape that never runs quite true
const fnTape = wgslFn(
  /* wgsl */ `
fn tape(p: vec2f, src: texture_2d<f32>, size: vec2f, t: f32, k: vec4f, cue: vec4f) -> vec4f {
  let y = i32(p.y); let Y0 = p.y; let W = i32(size.x) - 1; let H = size.y;
  var dx = (n1(Y0 * 0.045 + t * 3.1, 2.0) - 0.5) * 2.2 + (n1(Y0 * 0.6 + t * 11.0, 5.0) - 0.5) * 0.9 + (h1(Y0 * 1.37 + t * 77.7) - 0.5) * 0.55; dx *= k.x;
  dx += exp(-Y0 * 0.16) * 7.0 * (n1(t * 0.35, 9.0) - 0.35) * k.x;                                                               // the top of the picture bends
  let hs = Y0 - (H - 3.6 - h1(t * 3.3) * 0.9); if (hs > 0.0 && k.x > 0.0) { dx += 16.0 + hs * 9.0 + (h1(Y0 + t) - 0.5) * 14.0; }     // the heads switch at the bottom
  let tr = k.y; var band = 0.0; if (tr > 0.0) { let c = fract(t * 0.021) * (H + 60.0) - 30.0; band = exp(-sq((Y0 - c) / (9.0 + 14.0 * tr))) * tr; dx += band * (22.0 * (n1(Y0 * 0.35 + t * 5.0, 7.0) - 0.4) + 10.0 * (h1(Y0 * 3.1 + t) - 0.5)); }
  var snow = 0.0; if (cue.x > 0.0) { let q = fract(Y0 / H * 2.3 + cue.y); snow = smoothstep(0.76, 0.81, q) * (1.0 - smoothstep(0.92, 0.98, q)) * cue.x; dx += ((q - 0.5) * 9.0 + (n1(Y0 * 0.5 + t * 9.0, 3.0) - 0.5) * 7.0) * cue.x; }      // wound on with the heads still reading: bars of snow
  if (cue.z > 0.0) { snow = max(snow, exp(-sq((Y0 - H * 0.905) / 5.0)) * cue.z); dx += (h1(t * 17.0) - 0.5) * 0.9 * cue.z; }                                                                                          // held still: one bar, near the bottom
  let x = p.x - 0.5 + dx; let xi = floor(x); let fx = x - xi; var L = 0.0; var wl = 0.0; var S = 0.0; var ws = 0.0; var a: array<f32, 24>;
  for (var i = -9; i < 11; i++) { a[i + 9] = lum(textureLoad(src, vec2i(clamp(i32(xi) + i, 0, W), y), 0).rgb); }
  for (var i = -9; i < 11; i++) { let d = f32(i) - fx; let q = d * 0.40 * 3.14159265; let w = select(sin(q) / q, 1.0, abs(q) < 0.001) * (0.54 + 0.46 * cos(3.14159265 * clamp(d / 9.6, -1.0, 1.0))); L += a[i + 9] * w; wl += w; let w2 = exp(-d * d / 26.0); S += a[i + 9] * w2; ws += w2; }
  L /= wl; S /= ws; var Y = L + (L - S) * k.z;                                                                                   // the recorder sharpens, which rings
  var C = vec2f(0.0); var wc = 0.0; let yc = max(y - 1, 0);
  for (var i = -9; i < 10; i++) { let xx = clamp(i32(x - 4.5) + i * 2, 0, W); let c = (textureLoad(src, vec2i(xx, yc), 0).rgb + textureLoad(src, vec2i(xx, max(yc - 1, 0)), 0).rgb) * 0.5; let l = lum(c); let w = exp(-f32(i * i) / 22.0); C += vec2f((c.b - l) * 0.493, (c.r - l) * 0.877) * w; wc += w; } C /= wc;
  let nx = p.x * 0.42; let fine = (n1(nx, Y0 * 1.7 + t * 13.1) - 0.5) * 0.042 + (n1(p.x * 0.11, Y0 * 2.3 + t * 7.7) - 0.5) * 0.024 + (n1(p.x * 0.012, Y0 * 3.1 + t * 5.3) - 0.5) * 0.016; Y += fine * k.w * (1.15 - 0.55 * clamp(Y, 0.0, 1.0));
  C += vec2f(n1(p.x * 0.035, floor(Y0 * 0.5) * 1.9 + t * 3.7) - 0.5, n1(p.x * 0.035, floor(Y0 * 0.5) * 2.7 + t * 4.9 + 40.0) - 0.5) * 0.036 * k.w;
  C *= 1.02; Y += band * (h3(vec3f(floor(p.x / 5.0), Y0, t)) - 0.42) * 0.9; C *= 1.0 - band;
  let dr = h1(Y0 * 7.13 + t * 31.7); if (dr > 0.9984 - tr * 0.01 && k.x > 0.0) { let x0 = h1(Y0 + t * 9.1) * size.x; let q = p.x - x0; if (q > 0.0) { Y += 0.75 * exp(-q / (14.0 + 60.0 * h1(t + Y0 * 3.0))) * step(0.35, h1(floor(p.x / 3.0) + Y0)); } }
  if (hs > 0.0 && k.x > 0.0) { Y += (h3(vec3f(floor(p.x / 3.0), Y0, t)) - 0.5) * 0.5; C *= 0.3; }
  if (snow > 0.0) { let s = h3(vec3f(floor(p.x / (4.0 + 9.0 * h1(Y0 * 1.7 + t))), Y0, t)); Y = mix(Y, select(0.10, 0.92, s > 0.42), min(1.0, snow * 1.15)); C *= 1.0 - snow; } C *= 1.0 - 0.45 * cue.x;
  return vec4f(Y, C, 1.0);
}`,
  [lib],
)

// two half pictures, taken a sixtieth of a second apart, woven into one
const fnShow = wgslFn(/* wgsl */ `
fn show(p: vec2f, out: vec2f, f0: texture_2d<f32>, f1: texture_2d<f32>, sm: sampler, size: vec2f, deck: texture_2d<f32>) -> vec4f {
  let q = p / out; let fy = q.y * size.y * 2.0 - 0.5; let l0 = floor(fy); var c = vec3f(0.0); var w = 0.0;
  for (var i = -1; i < 3; i++) { let l = clamp(l0 + f32(i), 0.0, size.y * 2.0 - 1.0); let d = l - fy; let k = exp(-d * d * 1.05); let odd = i32(l) & 1; let uv = vec2f(q.x, (floor(l * 0.5) + 0.5) / size.y);
    let s = select(textureSampleLevel(f0, sm, uv, 0.0).rgb, textureSampleLevel(f1, sm, uv, 0.0).rgb, odd == 1); c += s * k; w += k; }
  c /= w; let Y = c.x; let U = c.y; let V = c.z; var o = vec3f(Y + 1.140 * V, Y - 0.395 * U - 0.581 * V, Y + 2.032 * U); o = clamp(o * 0.955 + 0.028, vec3f(0.0), vec3f(1.0)); let v = textureSampleLevel(deck, sm, q, 0.0); return vec4f(mix(o, v.rgb, v.a), 1.0); }`)

// 16 mm black-and-white film, pushed two stops
const fnFilm = wgslFn(
  /* wgsl */ `
fn film(p: vec2f, src: texture_2d<f32>, glareT: texture_2d<f32>, expT: texture_2d<f32>, sm: sampler, size: vec2f, t: f32, k: vec4f) -> vec4f {
  let weave = vec2f((n1(t * 0.31, 1.0) - 0.5) * 2.4, (n1(t * 0.47, 2.0) - 0.5) * 2.0 + (h1(t * 1.7) - 0.5) * 0.8); let u = (p + weave) / size; let ex = textureLoad(expT, vec2i(0, 0), 0).x * 1.25 * (0.95 + 0.10 * h1(t * 3.3));
  let px = 1.0 / size; let c = textureSampleLevel(src, sm, u, 0.0).rgb * 0.40 + (textureSampleLevel(src, sm, u + vec2f(px.x, 0.0), 0.0).rgb + textureSampleLevel(src, sm, u - vec2f(px.x, 0.0), 0.0).rgb + textureSampleLevel(src, sm, u + vec2f(0.0, px.y), 0.0).rgb + textureSampleLevel(src, sm, u - vec2f(0.0, px.y), 0.0).rgb) * 0.15;
  let g = textureSampleLevel(glareT, sm, u, 0.0).rgb; let e = dot(c * (1.0 - k.x) + g * k.x * 1.25, vec3f(0.36, 0.42, 0.22)) * ex + 0.0045;
  let d = log2(e / 0.10) * 0.145 + 0.40; var v = clamp(d, 0.0, 1.0); v = v * v * (3.0 - 2.0 * v); v = mix(d, v, 0.55);              // toe and shoulder
  var gr = 0.0; for (var i = 0; i < 4; i++) { let o = vec2f(f32(i & 1), f32(i >> 1u)); gr += g3(vec3f(floor(p * 0.80 + o), t * 1.3)) * 0.30; } gr += g3(vec3f(floor(p * 0.33), t * 2.1)) * 0.22; gr *= k.w;
  let m = clamp(v, 0.0, 1.0); v += gr * 0.125 * (0.30 + 1.6 * m * (1.0 - m));
  let sx = 0.18 + 0.64 * h1(floor(t / 41.0)); let scr = exp(-sq((p.x / size.x - sx - 0.0012 * sin(t)) * size.x * 0.9)) * step(0.55, h1(floor(t / 41.0) + 3.0)) * (0.35 + 0.65 * n1(p.y * 0.02 + t, 4.0)); v += scr * 0.13;
  for (var i = 0; i < 3; i++) { let s = f32(i) * 7.0 + t * 1.31; if (h1(s) > 0.72) { let c0 = vec2f(h1(s + 1.0), h1(s + 2.0)) * size; let q = p - c0; let a = h1(s + 3.0) * 6.28; let r = vec2f(q.x * cos(a) + q.y * sin(a), q.y * cos(a) - q.x * sin(a)); let bend = r.y - 0.02 * r.x * r.x * (h1(s + 5.0) - 0.5); v -= 0.45 * exp(-sq(bend / 1.1)) * step(abs(r.x), 3.0 + 16.0 * h1(s + 4.0) * step(0.8, h1(s + 6.0))); } }
  let q = (p / size - 0.5) * 2.0; v *= 1.0 - 0.20 * pow(dot(q, q) * 0.5, 1.6); v = clamp(v * 0.93 + 0.035, 0.0, 1.0); return vec4f(vec3f(v * 1.0, v * 0.992, v * 0.975), 1.0);
}`,
  [lib],
)
const fnFilmShow = wgslFn(/* wgsl */ `
fn filmShow(p: vec2f, out: vec2f, f: texture_2d<f32>, sm: sampler, deck: texture_2d<f32>) -> vec4f { let q = p / out; let c = textureSampleLevel(f, sm, q, 0.0).rgb; let m = min(out.x, out.y); let d = (abs(q - 0.5) - 0.5) * out / m + 0.045; let r = length(max(d, vec2f(0.0))) - 0.045; let o = c * (1.0 - smoothstep(0.0005, 0.005, r)); let v = textureSampleLevel(deck, sm, q, 0.0); return vec4f(mix(o, v.rgb, v.a), 1.0); }`)
// Blocks over every head. The scene says where one is in its fourth channel: 4 a small one, 5 one that is close, 6 whoever is in the car
// with you. Wherever a cell of the picture has some of it, the whole cell becomes one colour. So a head behind a car stays behind it, and
// nobody has to be followed.
const fnBlocks = wgslFn(/* wgsl */ `
fn blocks(p: vec2f, src: texture_2d<f32>, size: vec2f, cell: vec2f) -> vec4f {
  let here = textureLoad(src, vec2i(p), 0); var o = floor(p / cell) * cell; var c = vec3f(0.0); var most = 0.0;
  for (var k = 0; k < 16; k++) { let t = textureLoad(src, vec2i(min(o + (vec2f(f32(k & 3), f32(k >> 2u)) + 0.5) * cell * 0.25, size - 1.0)), 0); c += min(t.rgb, vec3f(40.0)); most = max(most, t.a); }
  if (most > 4.55) { return vec4f(c / 16.0, here.a); }
  let small = max(ceil(cell * 0.5), vec2f(1.0)); o = floor(p / small) * small; c = vec3f(0.0); most = 0.0;
  for (var k = 0; k < 9; k++) { let t = textureLoad(src, vec2i(min(o + (vec2f(f32(k % 3), f32(k / 3)) + 0.5) * small / 3.0, size - 1.0)), 0); c += min(t.rgb, vec3f(40.0)); most = max(most, t.a); }
  if (most < 2.6) { return here; } return vec4f(c / 9.0, here.a); }`)
// What the same scene looks like with no camera in between, for eyes that have got used to the light there is. Eyes do that for each part of
// what they see: by day the dashboard, which is a hundred times darker than the road, isn't black. (eyes.y: how much more they make of it.)
const fnPlain = wgslFn(/* wgsl */ `
fn plain(p: vec2f, out: vec2f, f: texture_2d<f32>, sm: sampler, deck: texture_2d<f32>, eyes: vec2f) -> vec4f { let q = p / out; let s = textureSampleLevel(f, sm, q, 0.0); var c = s.rgb * eyes.x; c *= 1.0 + eyes.y * (1.0 - clamp(s.a, 0.0, 1.0)) / (1.0 + 60.0 * max(c.r, max(c.g, c.b))); let a = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); let v = textureSampleLevel(deck, sm, q, 0.0); return vec4f(mix(pow(clamp(a, vec3f(0.0), vec3f(1.0)), vec3f(0.4545)), v.rgb, v.a), 1.0); }`)

const target = (w, h, o = {}) => {
  const t = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o })
  t.texture.generateMipmaps = false
  t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter
  return t
}
const halton = (i, b) => {
  let f = 1,
    r = 0
  while (i > 0) {
    f /= b
    r += f * (i % b)
    i = Math.floor(i / b)
  }
  return r
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const canvasTexture = (w, h) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d') // a canvas nobody has asked for its context can't be copied to the graphics card
  const t = new THREE.CanvasTexture(c)
  t.flipY = false
  t.colorSpace = THREE.NoColorSpace
  t.generateMipmaps = false
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.premultiplyAlpha = false
  return t
}

// The window is the picture, whatever its shape. A tape has 480 lines, and a wider window sees more to both sides. One that is
// held upright gets more lines instead, and more road above and dashboard below, so that the narrow side is not starved.
export class Recorder {
  constructor(renderer, scene, shading) {
    this.r = renderer
    this.scene = scene
    this.sh = shading
    this.t = 0
    this.parity = 0
    this.ei = 0
    this.device = 'tape'
    this.N = MAXN
    this.part = 1 // which share of the dots each exposure has (pace.js)
    this.plain = 4 // exposures with no camera in between: these only smooth the edges
    this.search = this.still = 0 // how much the tape is being wound on, or held
    this.sets = {}
    this.learn = true // a kind of camera goes through all it can do once, before it is needed
    this.safe = [0, 0, 0, 0] // how much of the picture a notch or a rounded corner covers: top, right, bottom, left
    // the numbers all of the steps go by (board.js)
    this.board = new Board({
      t: 0,
      real: 1, // how much one in the picture is in the world (sun.js: the measure goes with the light)
      size: vec(0, 0),
      grid: vec(0, 0, 0, 0),
      lens: vec(0, 0, 0, 0),
      shape: vec(4 / 3, 1, 1, 1), // the aspect, what the corner counts for, and how much more it sees than 4:3 does
      out: vec(0, 0),
      opt: vec(0, 0, 0, 0),
      sig: vec(0, 0, 0, 0),
      cue: vec(0, 0, 0, 0),
      meter: vec(0, 0, 0, 0),
      wb: vec(0, 0, 0, 0),
      lim: vec(0, 0, 0),
      shift: vec(0, 0),
      // for the rain: half of what the lens sees, which way is up from the road, and where the camera is in the car
      cone: vec(1, 1),
      up: vec(0, 1, 0),
      eye: [vec(0, 0, 0), 4],
      water: vec(0, 0, 0, 0),
      drops: vec(0, 0, 0, 0),
      cell: vec(12, 6), // how big the blocks over a face are, in dots
      eyes: vec(0.075, 0), // how much eyes make of the light, with no camera in between
      steps: [vec(1, 1), 6], // how large the smaller and smaller pictures are that the glare is made of
    })
    this.u = this.board.u
    this.lab = new Lab(renderer, this.board)
    // how much had come down when each piece of the windscreen was last wiped
    this.wiped = new THREE.DataTexture(new Float32Array(BINS), BINS, 1, THREE.RedFormat, THREE.FloatType)
    this.wiped.needsUpdate = true
    this.osdT = canvasTexture(720, 240)
    this.deckT = canvasTexture(1280, 960)
    this.deck = new Deck(this.deckT.image)
    // always the same sixteen cameras, some of them asleep: taking fewer exposures then costs no new shaders
    this.cam = new THREE.ArrayCamera(
      Array.from({ length: MAXN }, () => {
        const c = new THREE.PerspectiveCamera(50, 4 / 3, 0.05, FAR)
        c.coordinateSystem = THREE.WebGPUCoordinateSystem
        c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false
        c.viewport = new THREE.Vector4()
        return c
      }),
    )
    this.cam.coordinateSystem = THREE.WebGPUCoordinateSystem
    this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false
    this.cam.near = 0.05
    this.cam.far = FAR
    this.aspect = 4 / 3
  }

  // ---------------------------------------------------------------- the shape of the picture
  // half of what the lens sees to the side, and up and down, as slopes. fov is what it would be across a 4:3 picture.
  view(fov, a = this.aspect) {
    const x = Math.tan((fov * Math.PI) / 360),
      y = x * 0.75
    if (a >= 4 / 3) {
      const k = Math.sqrt(Math.min(1, 1.9 / a)) // past cinema width it takes a little off above and below as well
      return [y * k * a, y * k]
    }
    const k = (a * 0.75) ** (0.35 * smooth(27, 60, fov)) // looking closely at something, all of its width stays in the picture
    return [x * k, (x * k) / a]
  }
  // how many dots that is for each kind of camera
  dots(device, a = this.aspect) {
    const lines = 480 * Math.sqrt(Math.max(1, 4 / 3 / a)),
      k = device === 'none' ? 1.875 : 1,
      H = Math.round((lines * k) / 4) * 4,
      W = Math.min(1920, Math.round(((device === 'none' ? 1 : 1.125) * a * H) / 8) * 8)
    return device === 'tape' ? [W, H / 2] : [W, H]
  }
  // the smaller and smaller pictures the glare is made of: a spot has to stay round
  steps(a = this.aspect) {
    const [, y] = this.view(70, a),
      h = (240 * y) / (Math.tan((70 * Math.PI) / 360) * 0.75)
    return [1, 2, 4, 8, 16, 30].map((k) => [Math.max(4, Math.floor((h * a) / k + 1e-6)), Math.max(4, Math.floor(h / k + 1e-6))])
  }
  // the window has another shape now
  shape(a) {
    a = Math.min(4, Math.max(0.3, a))
    if (a === this.aspect && this.sets[this.device]) return
    this.aspect = a
    for (const d in this.sets) this.fit(d, this.sets[d])
    this.key = ''
    const [w, h] = this.dots('tape')
    this.osdT.image.width = w
    this.osdT.image.height = h
    this.osdT.dispose()
    this.osdT.needsUpdate = true
    const tall = a < 1 ? 1440 : 960
    this.deckT.image.width = Math.min(2560, Math.round(tall * a))
    this.deckT.image.height = tall
    this.deckT.dispose()
    this.deckT.needsUpdate = true
    this.deck.key = ''
    this.fresh = true
    this.use(this.device)
  }
  // gives every step of one kind of camera the size it needs
  fit(d, S) {
    const [W, H] = this.dots(d),
      put = (t, w, h) => t?.setSize(w, h),
      [w, h] = this.cell(d)
    Object.assign(S, { W, H, w, h })
    put(S.atlas, w * S.cols, h * S.rows)
    put(S.R0, W, H)
    const sz = this.steps()
    put(S.B0, W, H)
    put(S.Q0, W, H)
    put(S.Q1, W, H)
    put(S.fine, W, Math.ceil(H / S.by))
    put(S.tall, Math.ceil(W / 4), Math.ceil(H / S.by / 4))
    S.pre.forEach((t, i) => put(t, ...sz[i]))
    if (d === 'none') return
    S.dn.forEach((t, i) => put(t, ...sz[i]))
    S.up.forEach((t, i) => put(t, ...sz[i]))
    put(S.str, ...sz[1])
    put(S.smr, W, 1)
    put(S.sen, W, H)
    S.f?.forEach((t) => put(t, W, H))
    put(S.frame, W, H)
  }

  // One of the steps. live: the textures in it that somebody draws on now and then.
  pass(node, live = []) {
    const m = new THREE.NodeMaterial()
    m.fragmentNode = node
    m.depthTest = m.depthWrite = false
    m.fog = false
    m.lights = false
    return Object.assign(new THREE.QuadMesh(m), { live })
  }
  run(q, t) {
    this.lab.run(q, t)
  }
  // how many exposures with this kind of camera, if there is time for N on a tape. (With no camera in between there are only a few: these just smooth the edges.)
  shots(d, N = this.N, part = this.part) {
    const much = N * part
    return d === 'none' ? Math.min(this.plain, much >= 12 ? 4 : much >= 6 ? 2 : 1) : N
  }
  // How large an exposure is, if it has only `part` of the dots it could have (pace.js). On tape and film it is as high as ever and not as wide: across, neither
  // of them shows more. With no camera in between a picture has six times as many dots, so there it gets smaller both ways, but never less than half.
  cell(d, N = this.N, part = this.part, [W, H] = this.dots(d)) {
    if (d !== 'none') return [Math.round((W * part) / 8) * 8, H]
    const k = part < 1 ? Math.min(1, Math.max(0.5, Math.sqrt((N * part) / 6.25 / this.shots(d, N, part)))) : 1
    return [Math.round((W * k) / 8) * 8, Math.round((H * k) / 4) * 4]
  }
  // so many dots of the scene there are in one picture
  work(N, part) {
    const [w, h] = this.cell(this.device, N, part)
    return this.shots(this.device, N, part) * w * h
  }
  // The exposures lie side by side on one sheet, and it is no larger than they need: a phone carries all of it to its memory and back.
  sheet(n) {
    const cols = [0, 1, 2, 3, 2][n] ?? (n > 6 ? 4 : 3)
    return [cols, Math.ceil(n / cols)]
  }
  // the targets and passes of one kind of camera, made the first time it is picked up
  build(d, N) {
    const [cols, rows] = this.sheet(this.shots(d, N)),
      [W, H] = this.dots(d),
      [w, h] = this.cell(d, N),
      S = { W, H, w, h, cols, rows },
      p = screenCoordinate.xy,
      u = this.board.n,
      tx = (t) => texture(t.texture),
      deck = texture(this.deckT)
    S.atlas = target(w * cols, h * rows, { depthBuffer: true, depthTexture: new THREE.DepthTexture(w * cols, h * rows, THREE.FloatType) })
    const at = tx(S.atlas)
    S.R0 = target(W, H)
    S.qResolve = this.pass(fnResolve({ p, atlas: at, sm: sampler(at), grid: u.grid, size: u.size, lens: u.lens, shape: u.shape }))
    S.B0 = target(W, H)
    S.qBlocks = this.pass(fnBlocks({ p, src: tx(S.B0), size: u.size, cell: u.cell }))
    // two steps more when it is wet: the road as a mirror, and what is on the glass (wet.js)
    {
      const sz = this.steps().slice(0, 5)
      S.by = d === 'tape' ? 6 : d === 'none' ? 18 : 10
      S.Q0 = target(W, H)
      S.Q1 = target(W, H)
      S.fine = target(W, Math.ceil(H / S.by))
      S.tall = target(Math.ceil(W / 4), Math.ceil(H / S.by / 4))
      S.pre = sz.map((s) => target(...s))
      const q0 = tx(S.Q0),
        q1 = tx(S.Q1),
        fine = tx(S.fine),
        m = S.pre.map(tx)
      S.qLift = this.pass(fnLift({ p, src: q0, by: float(S.by) }))
      S.qTall = this.pass(fnTall({ p, src: fine }))
      S.qWet = this.pass(
        fnWet({
          p,
          src: q0,
          fine,
          tall: tx(S.tall),
          sm: sampler(fine),
          size: u.size,
          cone: u.cone,
          lens: u.lens,
          shape: u.shape,
          up: u.up,
        }),
      )
      S.qPre = sz.map((_, i) => {
        const a = i ? tx(S.pre[i - 1]) : q1
        return this.pass(fnDown({ p, src: a, sm: sampler(a), size: u.steps(i) }))
      })
      S.qGlass = this.pass(
        fnGlass({
          p,
          src: q1,
          m1: m[0],
          m2: m[1],
          m3: m[3],
          m4: m[4],
          sm: sampler(m[0]),
          wiped: texture(this.wiped),
          size: u.size,
          cone: u.cone,
          lens: u.lens,
          shape: u.shape,
          O: u.eye(0),
          X: u.eye(1),
          Y: u.eye(2),
          Z: u.eye(3),
          w: u.water,
          k: u.drops,
        }),
        [this.wiped],
      )
    }
    if (d === 'none') {
      const s = tx(S.R0)
      S.qShow = this.pass(fnPlain({ p, out: u.out, f: s, sm: sampler(s), deck, eyes: u.eyes }), [this.deckT])
      return S
    }
    const sz = this.steps()
    S.dn = sz.map((s) => target(...s))
    S.up = sz.slice(0, 5).map((s) => target(...s))
    S.qDown = sz.map((s, i) => {
      const a = tx(i ? S.dn[i - 1] : S.R0)
      return this.pass(fnDown({ p, src: a, sm: sampler(a), size: u.steps(i) }))
    })
    const wt = [0.3, 0.22, 0.17, 0.13, 0.1, 0.08]
    S.qUp = sz.slice(0, 5).map((s, i) => {
      const hi = tx(S.dn[i]),
        lo = tx(i === 4 ? S.dn[5] : S.up[i + 1])
      return this.pass(fnUp({ p, hi, lo, sm: sampler(hi), size: u.steps(i), w: vec2(wt[i], i === 4 ? wt[5] : 1) }))
    })
    S.expA = [target(1, 1), target(1, 1)]
    for (const e of S.expA) e.texture.minFilter = e.texture.magFilter = THREE.NearestFilter
    const m3 = tx(S.dn[3])
    S.qMeter = [0, 1].map((i) =>
      this.pass(fnMeter({ p, src: m3, prev: tx(S.expA[1 - i]), a: u.meter, lim: u.lim, shape: u.shape, wb: u.wb })),
    )
    const src = tx(S.R0),
      gl = tx(S.up[0])
    if (d === 'tape') {
      S.str = target(...sz[1])
      const s1 = tx(S.dn[1])
      S.qStreak = this.pass(fnStreak({ p, src: s1, sm: sampler(s1), size: u.steps(1), shift: u.shift, shape: u.shape }))
      S.smr = target(W, 1)
      S.qSmear = [0, 1].map((i) => this.pass(fnSmear({ p, src, expT: tx(S.expA[i]), size: u.size })))
      S.sen = target(W, H)
      const o = texture(this.osdT)
      S.qSensor = [0, 1].map((i) =>
        this.pass(
          fnSensor({
            p,
            src,
            glareT: gl,
            strT: tx(S.str),
            smT: tx(S.smr),
            expT: tx(S.expA[i]),
            osd: o,
            sm: sampler(gl),
            size: u.size,
            t: u.t,
            k: u.opt,
            real: u.real,
          }),
          [this.osdT],
        ),
      )
      S.f = [target(W, H), target(W, H)]
      S.qTape = this.pass(fnTape({ p, src: tx(S.sen), size: u.size, t: u.t, k: u.sig, cue: u.cue }))
      const a = tx(S.f[0]),
        b = tx(S.f[1])
      S.qShow = this.pass(fnShow({ p, out: u.out, f0: a, f1: b, sm: sampler(a), size: u.size, deck }), [this.deckT])
    } else {
      S.frame = target(W, H)
      S.qFilm = [0, 1].map((i) =>
        this.pass(fnFilm({ p, src, glareT: gl, expT: tx(S.expA[i]), sm: sampler(src), size: u.size, t: u.t, k: u.opt })),
      )
      const s = tx(S.frame)
      S.qShow = this.pass(fnFilmShow({ p, out: u.out, f: s, sm: sampler(s), deck }), [this.deckT])
    }
    return S
  }
  // Takes up this camera, with so many exposures, and `part` of the dots in each of them: all, if nobody says otherwise. Without any number it stays as it is.
  use(device, N, part = N ? 1 : this.part) {
    N ||= this.N
    this.part = part
    if (!this.sets[device]) this.learn = true
    const S = (this.sets[device] ||= this.build(device, N)),
      n = this.shots(device, N, part),
      [cols, rows] = this.sheet(n),
      [w, h] = this.cell(device, N, part),
      // (if it is only the sheet that changes, all but the first step stay as they are)
      same = device === this.device && S.W === this.W && S.H === this.H
    if (device !== this.device) this.fresh = true
    if (w * cols !== S.w * S.cols || h * rows !== S.h * S.rows) S.atlas.setSize(w * cols, h * rows)
    Object.assign(S, { cols, rows, w, h })
    Object.assign(this, S, { device, N, n })
    this.lab.forget(same ? S.qResolve : null)
    this.u.size.value.set(S.W, S.H)
    this.u.grid.value.set(S.cols, S.rows, this.n, 0)
    this.steps().forEach((q, i) => this.u.steps.array[i].set(...q))
    // glass lets a share of the exposures through; this spreads that share evenly over the time the shutter is open
    const order = Array.from({ length: this.n }, (_, i) => i).sort((a, b) => ((a * 0.618034) % 1) - ((b * 0.618034) % 1))
    order.forEach((i, rank) => this.sh.u.eye.array[i].set((rank + 0.5) / this.n, 1 / this.n))
    this.cam.cameras.forEach((c, i) => {
      c.viewport.set((i % cols) * w, Math.floor(i / cols) * h, w, h)
      if (i < this.n) c.layers.set(0)
      else c.layers.disableAll()
    })
  }

  // One field of video, or one frame of film. dt is how much of the night goes by in it, `open` how much of that the shutter sees:
  // a tape that is wound on fast smears a whole street into one picture.
  shoot(sim, dt, open = 0) {
    const { cam, n, w: W, h: H, sh, u } = this, // (the dots of one exposure)
      S = sim,
      shutter = open || (this.device === 'none' ? 0 : this.device === 'film' ? 1 / 48 : 1 / 60),
      [tanX, tanY] = this.view(S.fov),
      near = 0.05,
      far = FAR,
      M = new THREE.Matrix4(),
      q = this.t
    S.tall = tanY // how much of the world fits into the picture: faces need to know (lot.js)
    for (let i = 0; i < n; i++) {
      const c = cam.cameras[i],
        k = (i + 0.5 + (halton((q % 64) + 1, 2) - 0.5) * 0.9) / n,
        tau = -shutter * (1 - k),
        P = S.pose(Math.max(-1, tau / dt))
      sh.u.tau.array[i] = tau
      sh.u.carM.array[i].copy(P.car)
      const a = halton(i + 1, 2) * 6.2832 + q * 2.4,
        r = Math.sqrt((i + 0.5) / n) * (this.device === 'none' ? 0 : S.lens),
        lx = Math.cos(a) * r,
        ly = Math.sin(a) * r,
        jx = halton(i + 1 + (q % 7) * n, 2) - 0.5,
        jy = halton(i + 1 + (q % 7) * n, 3) - 0.5
      M.makeTranslation(lx, ly, 0)
      c.matrixWorld.multiplyMatrices(P.cam, M)
      c.matrixWorldInverse.copy(c.matrixWorld).invert()
      const e = c.projectionMatrix.elements
      e.fill(0)
      e[0] = 1 / tanX
      e[5] = 1 / tanY
      e[8] = (jx * 2) / W - lx / (S.focus * tanX)
      e[9] = ((jy + (this.device === 'tape' ? (this.parity ? -0.25 : 0.25) : 0)) * 2) / H - ly / (S.focus * tanY)
      e[10] = -far / (far - near)
      e[11] = -1
      e[14] = (-far * near) / (far - near)
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
      // what the shaders need of it (shade.js): the place, and what becomes of a step from there
      sh.u.at.array[i].setFromMatrixPosition(c.matrixWorld)
      sh.u.see.array[i].multiplyMatrices(c.projectionMatrix, M.copy(c.matrixWorldInverse).setPosition(0, 0, 0))
    }
    sh.u.road.value.w = (2 * tanX) / W
    const c0 = cam.cameras[0]
    for (let i = n; i < MAXN; i++) {
      const c = cam.cameras[i]
      c.matrixWorld.copy(c0.matrixWorld)
      c.matrixWorldInverse.copy(c0.matrixWorldInverse)
      c.projectionMatrix.copy(c0.projectionMatrix)
      c.projectionMatrixInverse.copy(c0.projectionMatrixInverse)
    }
    cam.matrixWorld.copy(c0.matrixWorld)
    cam.matrixWorldInverse.copy(c0.matrixWorldInverse)
    cam.projectionMatrix.copy(c0.projectionMatrix)
    this.lab.flush()
    sh.board.fill()
    this.r.setRenderTarget(this.atlas)
    this.r.render(this.scene, cam)
    this.t++
    u.t.value = this.t % 4096
    u.lens.value.set(...this.glass(), 0)
    const a = this.aspect,
      half = Math.tan((S.fov * Math.PI) / 360)
    u.shape.value.set(a, 0.69444 / (a * a * 0.25 + 0.25), tanX / half, tanY / (half * 0.75))
    const rainy = this.rain(S, cam.cameras[n >> 1], tanX, tanY),
      // is there somebody in it whose face is nobody's business?
      faces = S.yard.here || this.fresh || Math.abs(S.op.turn || 0) > 0.3 || !!GLANCES[S.op.look],
      last = faces ? this.B0 : this.R0
    if (faces) this.u.cell.value.set(Math.max(2, Math.round(this.W / (HEADS * this.aspect))), Math.max(2, Math.round(this.H / HEADS)))
    // The night on an expressway is darker than any gain makes up for, and so is the picture. When it gets light the picture may get lighter as well, and
    // in the middle of town, where there is ten times as much of it; and a sheet of paper is white. (Film has little contrast up there, so on film
    // it is kept a little darker, or thin writing gets lost.)
    const { device, fresh } = this,
      paper = device === 'film' ? 1.1 : 2.6,
      real = 1 / sh.u.eaway.value.w
    u.meter.value.set(S.meter[0] * (1 + 4 * S.day) * (1 + 2.8 * S.city.glow) * (1 + paper * S.page), S.meter[1], S.meter[2], fresh ? 1 : 0)
    u.wb.value.set(dt, ...(this.balance || WHITE))
    // (by day it has to close a long way. And if the measure is another one than a field ago, that alone changes nothing.)
    if (device !== 'none') {
      u.lim.value.set(real / 60000, S.maxGain * real, real / u.real.value)
      u.real.value = real
    }
    u.shift.value.set(S.glass[0], S.glass[1])
    if (device === 'tape') u.opt.value.set(0.085, 0.02 * S.screen, 0.001, 1)
    else u.opt.value.set(0.1, 0, 0, 1 - 0.45 * S.day) // (by day nobody has to push it)
    u.sig.value.set(1, S.jolt, 0.85, 1)
    u.cue.value.set(this.search, (this.t * 0.0131) % 1, this.still, 0)
    this.fresh = false

    // ---- and now one step after the other
    this.lab.begin()
    this.run(this.qResolve, rainy ? this.Q0 : last)
    if (rainy) {
      this.run(this.qLift, this.fine)
      this.run(this.qTall, this.tall)
      this.run(this.qWet, this.Q1)
      for (let i = 0; i < 5; i++) this.run(this.qPre[i], this.pre[i])
      this.run(this.qGlass, last)
    }
    if (faces) this.run(this.qBlocks, this.R0)
    if (device === 'none') return
    for (let i = 0; i < 6; i++) this.run(this.qDown[i], this.dn[i])
    for (let i = 4; i >= 0; i--) this.run(this.qUp[i], this.up[i])
    const e = 1 - this.ei
    this.run(this.qMeter[e], this.expA[e])
    this.ei = e
    if (device === 'tape') {
      this.run(this.qStreak, this.str)
      this.run(this.qSmear[e], this.smr)
      this.run(this.qSensor[e], this.sen)
      this.run(this.qTape, this.f[this.parity])
      this.parity ^= 1
    } else this.run(this.qFilm[e], this.frame)
  }
  // What the rain needs to know about this picture. Says whether there is anything of it to be seen.
  rain(S, c, tanX, tanY) {
    const { weather } = S,
      { glass } = weather,
      { u } = this
    if (!this.learn && weather.wet < 0.004 && glass.water - glass.free < 0.004) return false
    this.learn = false
    u.cone.value.set(tanX, tanY)
    u.up.value.set(...S.net.at(S.cam.s).u).transformDirection(c.matrixWorldInverse)
    const [ay, ap, ar, x, y, z] = S.cur.a,
      M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(ap, -ay, ar, 'YXZ'))
    u.eye.array[0].set(x, y, z)
    M.extractBasis(u.eye.array[1], u.eye.array[2], u.eye.array[3])
    u.water.value.set(glass.water, glass.free, glass.flow, weather.rain)
    // how far a drop on the glass is smeared, with the lens looking at something else
    const near = 0.62
    u.drops.value.set(this.device === 'none' ? 0 : S.lens * Math.abs(1 - near / S.focus), 0, 0, this.device === 'none' ? 1e4 : 34)
    this.wiped.image.data.set(glass.last)
    this.wiped.needsUpdate = true
    return true
  }
  // how much its glass bends the picture, splits its colours and darkens its corners
  glass() {
    return this.device === 'tape' ? [0.3, 0.0022, 0.42] : this.device === 'film' ? [0.05, 0, 0.3] : [0, 0, 0]
  }
  show(w, h) {
    const { value: out } = this.u.out
    if (out.x !== w || out.y !== h) {
      out.set(w, h)
      this.lab.begin()
    }
    this.run(this.qShow, null)
    this.lab.flush()
  }
  // Which way a point of the window lies, from 0 to 1 across and down, as the camera sees it: right, up, and 1 ahead.
  ray(x, y, fov) {
    const a = this.aspect,
      [tx, ty] = this.view(fov),
      cx = (x - 0.5) * a,
      cy = y - 0.5,
      k = this.glass()[0],
      r2 = ((cx * cx + cy * cy) * 0.69444) / (a * a * 0.25 + 0.25),
      f = (1 + k * r2) / (1 + k * 0.69444)
    return [((cx * f) / a) * 2 * tx, -cy * f * 2 * ty, 1]
  }

  // date and time, burned into the picture by the camera's own blocky letters
  stamp(lines, corner = '') {
    const key = lines.join('|') + '|' + corner
    if (key === this.key) return
    this.key = key
    const c = this.osdT.image,
      g = c.getContext('2d'),
      [top, right, bottom, left] = this.safe,
      { width: W, height: H } = c
    g.clearRect(0, 0, W, H)
    lines.forEach((s, i) => block_letters(g, s, Math.round(72 + left * W), Math.round(H - 52 - bottom * H) + i * 19, 4, 2))
    block_letters(g, corner, Math.round(W - 72 - right * W) - 25 * corner.length, Math.round(26 + top * H), 4, 2)
    this.osdT.needsUpdate = true
  }
  // what the deck that plays the tape has to say
  say(lines, o) {
    if (this.deck.draw(lines, { safe: this.safe, ...o })) this.deckT.needsUpdate = true
  }
}
