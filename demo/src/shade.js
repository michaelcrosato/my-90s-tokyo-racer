import * as THREE from 'three/webgpu'
import {
  wgsl,
  wgslFn,
  texture,
  sampler,
  uniform,
  uniformArray,
  attribute,
  varying,
  cameraPosition,
  cameraIndex,
  vec3,
  vec4,
  float,
  instanceIndex,
  positionLocal,
} from 'three/tsl'

// ---------------------------------------------------------------- light, in real units
// Lamps are in candela, surfaces in candela per square metre. The camera decides later what is "white".
const lib = wgsl(/* wgsl */ `
const PI = 3.14159265;
fn sq(x: f32) -> f32 { return x * x; }                                          // pow(x, 2) is not a number for x < 0 on some graphics cards
fn h11(p0: f32) -> f32 { var p = fract(p0 * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
fn h21(p: vec2f) -> f32 { var q = fract(vec3f(p.x, p.y, p.x) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn ln(x: f32, c: f32, hw: f32, e: f32) -> f32 { return 1.0 - smoothstep(hw - e, hw + e, abs(x - c)); }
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
  return 1.0 - smoothstep(-0.46, -0.30, q.z);
}
struct Hit { d: vec3f, e: f32 };
`)

const surfaceFn = wgslFn(
  /* wgsl */ `
fn surface(P: vec3f, Nin: vec3f, uv: vec2f, dat: vec4f, tint: vec3f, loc: vec3f, ext: vec4f, cam: vec3f,
  lampT: texture_2d<f32>, cellT: texture_2d<f32>, dynT: texture_2d<f32>, atlas: texture_2d<f32>, atlasS: sampler, noi: texture_2d<f32>, noiS: sampler,
  time: f32, L: f32, cnt: vec4f, cr: vec3f, cu: vec3f, cf: vec3f, gauge: vec4f) -> vec4f {
  let toCam = cam - P; let dist = max(length(toCam), 0.001); let V = toCam / dist;
  var N = normalize(Nin); if (dot(N, V) < 0.0) { N = -N; }
  let m = i32(dat.x + 0.5); let s = dat.y; let lodD = log2(max(dist * 0.10, 1.0));
  var alb = vec3f(0.1); var rough = 0.6; var f0 = 0.04; var emi = vec3f(0.0); var ret = 0.010; var sheet = 0.0; var ao = 1.0; var amb = 1.0; var cabin = false; var tun = ext.x;

  switch (m) {
    case 0: { // asphalt, with its paint, joints, wheel tracks and patches
      let x = uv.x; let y = uv.y; let n1 = textureSampleLevel(noi, noiS, vec2f(x, y) * 0.11, lodD); let n2 = textureSampleLevel(noi, noiS, vec2f(x * 0.9, y * 0.13) * 0.09 + 0.37, max(lodD - 2.0, 0.0));
      let lane = abs(abs(x) - 1.72); let track = exp(-sq((lane - 0.78) * 3.2)); let pc = floor(y / 23.0); let patchy = step(0.72, h21(vec2f(pc, floor(x / 3.44 + 5.0))));
      var a = 0.050 + 0.034 * (n1.x - 0.5) * 2.0 + 0.02 * (n2.y - 0.5); a = mix(a, a * 0.62, patchy); a = mix(a, a * 0.80, track);
      rough = clamp(0.60 - 0.16 * track - 0.10 * n2.x + 0.10 * (n1.y - 0.5) - 0.06 * patchy, 0.34, 0.8); alb = vec3f(a, a * 0.985, a * 0.96); ret = 0.0150 * (0.65 + 0.7 * n1.x) * (1.0 - 0.3 * patchy);
      let e = 0.012 + dist * 0.0009; var paint = max(ln(x, -3.42, 0.075, e), ln(x, 3.42, 0.075, e)); paint = max(paint, ln(x, 0.0, 0.075, e) * step(fract(y / 20.0), 0.42));
      let q = floor(y / 360.0); let yy = y - (q * 360.0 + 180.0);
      if (abs(yy) < 3.0) { let lx = abs(x) - 1.72; if (abs(lx) < 1.0) { let sx = select(lx, -lx, x < 0.0); let g = textureSampleLevel(atlas, atlasS, vec2f(0.50 + (sx * 0.5 + 0.5) * 0.125, 0.75 - (yy / 6.0 + 0.5) * 0.25), 0.0).r; paint = max(paint, g); } }
      paint *= 0.50 + 0.5 * smoothstep(0.25, 0.6, n1.z + 0.2 * n2.z);
      alb = mix(alb, vec3f(0.62, 0.61, 0.56), paint); ret = mix(ret, 0.135, paint); rough = mix(rough, 0.5, paint);
      let jd = (0.5 - abs(fract(y / 42.0) - 0.5)) * 42.0; let j = 1.0 - smoothstep(0.13, 0.17, jd); alb = mix(alb, vec3f(0.16), j); rough = mix(rough, 0.36, j); ret = mix(ret, 0.03, j);
      break; }
    case 2: { // concrete parapet
      let n1 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.35, uv.x * 0.05), lodD * 0.7); let n2 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.02, uv.x * 0.21), 0.0);
      alb = vec3f(0.150, 0.146, 0.135) * (0.45 + 0.75 * n1.x) * (0.7 + 0.5 * n2.y); alb *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.03, abs(fract(uv.y / 5.0) - 0.5) * 5.0)); alb *= mix(0.55, 1.0, smoothstep(0.0, 0.5, uv.x)); rough = 0.75; ret = 0.011; break; }
    case 3: { // sound barrier: ribbed panels between posts
      let r = sin(uv.x * 38.0); let post = 1.0 - smoothstep(0.05, 0.075, (0.5 - abs(fract(uv.y / 4.0) - 0.5)) * 4.0); let n1 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.2, uv.x * 0.1), lodD * 0.6);
      alb = mix(vec3f(0.135, 0.15, 0.14) * (0.7 + 0.35 * r) * (0.55 + 0.7 * n1.x), vec3f(0.05), post); rough = 0.42; ret = 0.010; break; }
    case 4: { // tunnel wall: dirty tiles, a cable tray
      let n1 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.11, uv.x * 0.09), lodD * 0.6); let n2 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.9, uv.x * 0.06), lodD * 0.7);
      var a = 0.080 * (0.5 + 0.6 * n1.x) * (0.6 + 0.6 * n2.y); a *= mix(0.45, 1.0, smoothstep(0.1, 1.7, uv.x)); a *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.02 + dist * 0.0006, abs(fract(uv.y / 3.0) - 0.5) * 3.0)); a *= 1.0 - 0.7 * ln(uv.x, 3.55, 0.09, 0.02);
      alb = vec3f(a, a * 0.99, a * 0.93); rough = 0.36; ret = 0.010; break; }
    case 5: { let n1 = textureSampleLevel(noi, noiS, vec2f(uv.y * 0.05, uv.x * 0.2), lodD * 0.5); alb = vec3f(0.05) * (0.5 + n1.x); rough = 0.85; ret = 0.004; break; }
    case 6: { emi = tint * dat.z * (0.35 + 0.65 * smoothstep(0.0, 0.35, V.y * -1.0 + 0.12)); alb = vec3f(0.02); break; }
    case 7: { alb = vec3f(0.13); rough = 0.42; ret = 0.02; break; }
    case 8: { // buildings: some floors still at work, corridor lamps on the flats
      let seed = dat.z; let st = i32(dat.w + 0.5); let cw = select(2.7, 3.4, st == 1); let ch = select(3.5, 2.9, st == 1); let c = vec2f(floor(uv.x / cw), floor(uv.y / ch)); let f = vec2f(fract(uv.x / cw), fract(uv.y / ch));
      alb = tint * 0.16; rough = 0.7; let r1 = h21(c + seed * 17.3); let rf = h11(c.y * 1.7 + seed * 91.7); let warm = h21(c.yx + seed * 5.1);
      if (st == 2) { break; }
      if (st == 1) { let bal = smoothstep(0.30, 0.34, f.y); let lamp = step(abs(f.x - 0.5), 0.10) * step(abs(f.y - 0.86), 0.035) * step(0.25, r1); let win = step(0.16, f.x) * step(f.x, 0.62) * step(0.36, f.y) * step(f.y, 0.80) * step(0.80, r1);
        alb *= mix(1.2, 0.5, bal); emi = vec3f(0.86, 1.0, 0.92) * lamp * 420.0 + mix(vec3f(1.0, 0.74, 0.42), vec3f(0.9, 1.0, 0.95), step(0.6, warm)) * win * (4.0 + 16.0 * warm); alb += vec3f(0.02) * step(0.25, r1) * bal; emi += vec3f(0.8, 1.0, 0.9) * 1.6 * bal * step(0.25, r1) * exp(-abs(f.x - 0.5) * 5.0);
      } else { let busy = step(0.80, rf); let on = max(step(0.93, r1), busy * step(0.18, r1)); let w = step(0.07, f.x) * step(f.x, 0.93) * step(0.28, f.y) * step(f.y, 0.80); let tubes = 0.55 + 0.9 * smoothstep(0.60, 0.80, f.y);
        emi = mix(vec3f(0.80, 1.0, 0.90), vec3f(1.0, 0.80, 0.55), step(0.82, warm)) * on * w * tubes * (18.0 + 60.0 * h21(c * 1.31 + seed)); alb *= 1.0 - 0.6 * w; rough = mix(0.7, 0.12, w); }
      break; }
    case 9: { let t = textureSampleLevel(atlas, atlasS, uv, clamp(lodD - 1.5, 0.0, 3.0)); alb = t.rgb * 0.5; sheet = dat.z * (0.12 + dot(t.rgb, vec3f(0.33))); emi = t.rgb * dat.w; rough = 0.5; break; }
    case 10: { let t = textureSampleLevel(atlas, atlasS, uv, clamp(lodD - 2.0, 0.0, 3.0)); emi = t.rgb * tint * dat.z; alb = vec3f(0.02); break; }
    case 11: { alb = tint * 0.3; sheet = dat.z; break; }
    case 12: { emi = tint * dat.z * smoothstep(-0.2, 0.7, sin(time * 2.6 + dat.w * 6.28)); alb = vec3f(0.02); break; }
    case 13: { emi = tint * dat.z; alb = vec3f(0.02); break; }
    case 14: { let d = -V; let n1 = textureSampleLevel(noi, noiS, d.xz / max(d.y + 0.25, 0.1) * 0.12 + 0.2, 0.0); let g = exp(-max(d.y, 0.0) * 5.5); return vec4f(mix(vec3f(0.010, 0.011, 0.016), vec3f(0.115, 0.088, 0.072), g) * (0.65 + 0.7 * n1.x), 1.0); }
    // ---- cars
    case 30: { let n1 = textureSampleLevel(noi, noiS, loc.xz * 0.7 + loc.y * 0.4, 0.0); alb = tint * (0.85 + 0.2 * n1.x) * mix(0.55, 1.0, smoothstep(0.2, 0.6, loc.y)); rough = 0.27 + 0.1 * n1.y; f0 = 0.055; ret = 0.008; break; }
    case 31: { alb = vec3f(0.006); rough = 0.09; f0 = 0.05; ret = 0.0; break; }
    case 32: { let g = max(abs(uv.x * 2.0 - 1.0), abs(uv.y * 2.0 - 1.0)); emi = vec3f(1.0, 0.018, 0.009) * (430.0 + 1700.0 * ext.y) * (1.25 - 0.8 * g * g) * smoothstep(-0.1, 0.5, dot(N, V)); alb = vec3f(0.12, 0.004, 0.003); sheet = 0.7; rough = 0.15; break; }
    case 33: { emi = vec3f(1.0, 0.05, 0.02) * 1500.0 * ext.y; alb = vec3f(0.03, 0.0, 0.0); break; }
    case 34: { let c = max(dot(N, V), 0.0); emi = tint * ext.z * (900.0 + 90000.0 * pow(c, 260.0) + 9000.0 * pow(c, 30.0)); alb = vec3f(0.3); break; }
    case 35: { let t = textureSampleLevel(atlas, atlasS, uv, clamp(lodD, 0.0, 3.0)); alb = t.rgb * 0.7; emi = t.rgb * 2.4; ret = 0.12; break; }
    case 36: { alb = vec3f(0.013); rough = 0.5; ret = 0.003; break; }
    case 37: { alb = vec3f(0.24); rough = 0.35; f0 = 0.3; ret = 0.02; break; }
    case 38: { emi = tint * dat.z; alb = vec3f(0.05); break; }
    case 39: { let n1 = textureSampleLevel(noi, noiS, loc.xy * 0.22 + loc.z * 0.1, 0.0); alb = mix(tint, vec3f(0.42, 0.42, 0.40), 0.6) * (0.5 + 0.55 * n1.x); alb *= 1.0 - 0.6 * ln(fract(loc.y * 1.2), 0.5, 0.03, 0.02); rough = 0.45; ret = 0.03; break; }
    case 40: { emi = vec3f(1.0, 0.86, 0.55) * 210.0; alb = vec3f(0.3); break; }
    // ---- inside the car
    case 50: { cabin = true; let n1 = textureSampleLevel(noi, noiS, loc.xz * 9.0, 0.0); alb = vec3f(0.011, 0.011, 0.012); N = normalize(N + (n1.xyz - 0.5) * 0.10); rough = 0.42; f0 = 0.030; break; }
    case 58: { cabin = true; let n1 = textureSampleLevel(noi, noiS, loc.xz * 7.0, 0.0); alb = vec3f(0.010); N = normalize(N + (n1.xyz - 0.5) * 0.05); rough = 0.23; f0 = 0.050; break; }
    case 55: { cabin = true; alb = vec3f(0.012); rough = 0.17; f0 = 0.055; break; }
    case 51: { cabin = true; alb = vec3f(0.011); rough = 0.9; f0 = 0.02; break; }
    case 52: { cabin = true; let t = textureSampleLevel(atlas, atlasS, uv, 0.0); let gi = i32(dat.z + 0.5); var val = gauge.x; if (gi == 1) { val = gauge.y; } if (gi >= 2) { val = gauge.z; } if (gi == 4) { val = 0.42; }
      let p = tint.xy; let ang = mix(-2.36, 2.36, clamp(val, 0.0, 1.02)); let dir = vec2f(sin(ang), cos(ang)); let al = dot(p, dir); let ac = abs(p.x * dir.y - p.y * dir.x); let nd = (1.0 - smoothstep(0.016, 0.034, ac)) * step(-0.12, al) * step(al, 0.80); let r = length(p); if (r > 1.0) { discard; }
      emi = t.rgb * dat.w * (1.0 - 0.25 * r) * step(r, 1.0); emi = mix(emi, vec3f(1.0, 0.16, 0.03) * dat.w * 1.5, nd); emi *= 1.0 - (1.0 - smoothstep(0.09, 0.11, r)); alb = vec3f(0.012); rough = 0.3; break; }
    case 53: { cabin = true; let n1 = textureSampleLevel(noi, noiS, vec2f(loc.x + loc.z, loc.y) * 6.0, 0.0); alb = vec3f(0.017); rough = 0.34 + 0.1 * n1.x; f0 = 0.045; break; }
    case 54: { cabin = true; alb = tint; rough = 0.55; break; }
    case 56: { cabin = true; alb = vec3f(0.004); rough = 0.05; f0 = 0.6; emi = vec3f(0.03, 0.028, 0.026) + tint * 0.0; break; }
    case 57: { cabin = true; let t = textureSampleLevel(atlas, atlasS, uv, 0.0); emi = t.rgb * dat.z; alb = vec3f(0.01); rough = 0.2; break; }
    default: { alb = vec3f(0.1); }
  }

  // ---- lamps along the road
  var c = vec3f(0.0); let a = max(rough * rough, 0.012); let nl0 = i32(cnt.w); let nc = i32(textureDimensions(cellT).x); let c0 = i32(floor((s - 30.0) / 10.0));
  let i0 = i32(textureLoad(cellT, vec2i(((c0 % nc) + nc) % nc, 0), 0).x); let R = reflect(-V, N); let spec = select(select(1.0, 0.35, m == 50), 0.0, m == 5 || m == 51);
  let reach = select(125.0, 26.0, m == 8 || m == 3 || m == 5 || m == 51);
  if (m != 6 && m != 10 && m != 12 && m != 13 && m != 38) {
    for (var k = 0; k < 34; k++) {
      let ix = (i0 + k) % nl0; let B = textureLoad(lampT, vec2i(ix, 1), 0); var ds = B.w - s; if (ds > L * 0.5) { ds -= L; } if (ds < -L * 0.5) { ds += L; } if (ds > reach) { break; }
      let A = textureLoad(lampT, vec2i(ix, 0), 0); let C = textureLoad(lampT, vec2i(ix, 2), 0); let L0 = A.xyz - P; let hh = dot(B.xyz, B.xyz);
      let td = clamp(-dot(L0, B.xyz) / hh, -1.0, 1.0); let Ld = L0 + B.xyz * td; let d2 = dot(Ld, Ld) + 0.02; let ld = Ld * inverseSqrt(d2);
      var E = A.w * mix(0.10 + 0.90 * smoothstep(0.03, 0.45, ld.y), 0.05 + 0.95 * smoothstep(0.10, 0.85, ld.y), C.w) / d2; if (cabin) { E *= cabinVis(loc, vec3f(dot(ld, cr), dot(ld, cu), -dot(ld, cf))); }
      var o = alb * (E * max(dot(N, ld), 0.0) / PI);
      let dR = dot(R, B.xyz); let ts = clamp((dot(R, L0) * dR - dot(L0, B.xyz)) / max(hh - dR * dR, 0.0001), -1.0, 1.0); let Ls = L0 + B.xyz * ts; let sd = length(Ls); let aw = min(a + 0.10 / sd, 1.0);
      o += vec3f(ggx(N, V, Ls / sd, aw, f0) * (a / aw) * (a / aw) * E * spec); c += o * C.rgb;
    }
    // ---- headlights. Asphalt and paint send most of it straight back, which is why a dark road shows up at all
    if (!cabin) { for (var k = 0; k < i32(cnt.x); k++) {
      let A = textureLoad(dynT, vec2i(0, 40 + k), 0); let F = textureLoad(dynT, vec2i(1, 40 + k), 0); let G = textureLoad(dynT, vec2i(2, 40 + k), 0); let U = cross(G.xyz, F.xyz);
      for (var q = -1; q < 2; q += 2) { let D = P - (A.xyz + G.xyz * F.w * f32(q)); let d2 = dot(D, D); let l = D * inverseSqrt(d2); let z = dot(l, F.xyz); if (z < 0.05) { continue; }
        let ah = dot(l, G.xyz) / z; let av = dot(l, U) / z; let core = exp(-(ah * ah * 70.0 + (av + 0.016) * (av + 0.016) * 900.0)) * (1.0 - 0.985 * smoothstep(-0.005, 0.012, av)); let wide = exp(-(ah * ah * 5.5 + max(av + 0.02, 0.0) * 26.0 + max(-av - 0.03, 0.0) * 3.2)) * 0.13 + exp(-(ah * ah * 3.0 + av * av * 14.0)) * 0.012;
        let E = A.w * (core + wide) / d2; let back = pow(max(dot(-l, V), 0.0), 40.0); let nl = max(dot(N, -l), 0.0);
        let hz = select(1.0, 0.55 + 0.45 * smoothstep(1.0, 9.0, sqrt(d2)), m == 0);
        c += (alb * nl / PI + (alb / max(max(alb.r, alb.g), 0.02)) * ret * (0.25 + 0.75 * back) * hz + vec3f(ggx(N, V, -l, max(a, 0.03), f0) * select(spec, 0.05, m == 30 || m == 32))) * E * vec3f(1.0, 0.93, 0.78); emi += (alb / max(max(alb.r, max(alb.g, alb.b)), 0.02)) * sheet * E * pow(max(dot(-l, V), 0.0), 900.0); } }
    }
    // ---- tail-lights, oncoming headlights, the dashboard's own glow
    for (var k = 0; k < i32(cnt.y); k++) {
      let A = textureLoad(dynT, vec2i(0, 44 + k), 0); let F = textureLoad(dynT, vec2i(1, 44 + k), 0); let C = textureLoad(dynT, vec2i(2, 44 + k), 0); let X = textureLoad(dynT, vec2i(3, 44 + k), 0); if (cabin != (X.w > 0.5)) { continue; } var past = 1.0; if (X.w < -0.5) { if (m == 2 || (m == 0 && dat.z < 0.5)) { continue; } if (m >= 30) { past = smoothstep(0.7, 1.0, loc.y); } }
      let L0 = A.xyz - P; let hh = max(dot(X.xyz, X.xyz), 0.0001); let td = clamp(-dot(L0, X.xyz) / hh, -1.0, 1.0); let Ld = L0 + X.xyz * td; let d2 = dot(Ld, Ld) + C.w; let ld = Ld * inverseSqrt(d2);
      let E = past * A.w * pow(max(dot(-ld, F.xyz), 0.0), F.w) / d2; let dR = dot(R, X.xyz); let ts = clamp((dot(R, L0) * dR - dot(L0, X.xyz)) / max(hh - dR * dR, 0.0001), -1.0, 1.0); let Ls = L0 + X.xyz * ts; let ls = normalize(Ls); let Es = past * A.w * pow(max(dot(-ls, F.xyz), 0.0), F.w) / (dot(Ls, Ls) + C.w);
      c += C.rgb * (alb * E * max(dot(N, ld), 0.0) / PI + vec3f(ggx(N, V, ls, max(a, 0.03), f0) * Es * spec));
    }
    // ---- what the city sends down, or the tunnel throws around
    let up = 0.5 + 0.5 * N.y; if (cabin) { c += alb * mix(vec3f(0.10, 0.10, 0.12), vec3f(1.2, 1.16, 1.0), tun) * 0.35; } else { c += alb * mix(vec3f(0.30, 0.25, 0.24) * (0.35 + 0.65 * up), vec3f(2.9, 2.8, 2.45) * (0.6 + 0.4 * (1.0 - up)), tun) / PI * amb; }
    // ---- shadow under the cars
    if (m == 0) { for (var k = 0; k < i32(cnt.z); k++) { let A = textureLoad(dynT, vec2i(0, 54 + k), 0); let F = textureLoad(dynT, vec2i(1, 54 + k), 0); let D = P - A.xyz; let z = abs(dot(D, F.xyz)) - A.w; let x = abs(D.x * -F.z + D.z * F.x) - F.w; let q = length(max(vec2f(x, z), vec2f(0.0))) + min(max(x, z), 0.0); ao *= 1.0 - 0.90 * (1.0 - smoothstep(-0.30, 0.55, q)); } c *= ao; }
  }
  c += emi;
  if (!cabin) { let haze = mix(vec3f(0.085, 0.070, 0.062), vec3f(0.35, 0.34, 0.30), tun); c = mix(haze, c, exp(-dist * mix(0.0011, 0.0026, tun))); }
  c = max(c, vec3f(0.0)); return vec4f(c * min(1.0, 40000.0 / max(max(c.r, max(c.g, c.b)), 1.0)), 1.0);      // the picture is kept in half floats, which end at 65,504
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
const rowFn = wgslFn(/* wgsl */ `fn rowAt(row: i32, col: i32, dynT: texture_2d<f32>) -> vec4f { return textureLoad(dynT, vec2i(col, row), 0); }`)
const mulFn = wgslFn(/* wgsl */ `fn mulPos(M: mat4x4f, p: vec4f) -> vec3f { return (M * p).xyz; }`)

export const MAXN = 16
export function makeShading({ lampTex, cellTex, nLamps, dynTex, atlasTex, noiseTex, L }) {
  const u = {
    time: uniform(0),
    cnt: uniform(new THREE.Vector4(0, 0, 0, nLamps)),
    cr: uniform(new THREE.Vector3(1, 0, 0)),
    cu: uniform(new THREE.Vector3(0, 1, 0)),
    cf: uniform(new THREE.Vector3(0, 0, -1)),
    gauge: uniform(new THREE.Vector4()),
    camS: uniform(0),
    camTun: uniform(0),
    tau: uniformArray(new Array(MAXN).fill(0), 'float'),
    carM: uniformArray(
      Array.from({ length: MAXN }, () => new THREE.Matrix4()),
      'mat4',
    ),
  }
  const T = { lampT: texture(lampTex), cellT: texture(cellTex), dynT: texture(dynTex), atlas: texture(atlasTex), noi: texture(noiseTex) }
  const surf = (o) =>
    surfaceFn({
      P: o.P,
      Nin: o.N,
      uv: o.uv,
      dat: o.dat,
      tint: o.tint,
      loc: o.loc,
      ext: o.ext,
      cam: cameraPosition,
      lampT: T.lampT,
      cellT: T.cellT,
      dynT: T.dynT,
      atlas: T.atlas,
      atlasS: sampler(T.atlas),
      noi: T.noi,
      noiS: sampler(T.noi),
      time: u.time,
      L: float(L),
      cnt: u.cnt,
      cr: u.cr,
      cu: u.cu,
      cf: u.cf,
      gauge: u.gauge,
    })
  const base = () => {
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
  // things that stay put
  const world = base()
  world.positionNode = aP
  world.fragmentNode = surf({
    P: varying(aP),
    N: varying(aN),
    uv: varying(aUv),
    dat: varying(aDat),
    tint: varying(aCol),
    loc: varying(aP),
    ext: varying(vec4(attribute('zone', 'float'), 0, 0, 0)),
  })
  // the sky follows the camera
  const sky = base()
  const skyP = aP.add(cameraPosition)
  sky.positionNode = skyP
  sky.depthWrite = false
  sky.fragmentNode = surf({ P: varying(skyP), N: varying(aN), uv: varying(aUv), dat: vec4(14, 0, 0, 0), tint: vec3(1), loc: vec3(0), ext: vec4(0) })
  // cars: one row of the table each
  const cars = (firstRow) => {
    const m = base()
    const row = instanceIndex.toInt().add(firstRow),
      p = carPosFn({ p: aP, row, tau: u.tau.element(cameraIndex), dynT: T.dynT })
    m.positionNode = p
    const a = rowFn({ row, col: 1, dynT: T.dynT }),
      c = rowFn({ row, col: 3, dynT: T.dynT }),
      w = rowFn({ row, col: 2, dynT: T.dynT }),
      h = rowFn({ row, col: 4, dynT: T.dynT })
    const own = varying(aCol),
      paint = varying(c.xyz),
      isPaint = varying(aDat.x)
    m.fragmentNode = surf({
      P: varying(p),
      N: varying(carDirFn({ p: aN, row, dynT: T.dynT })),
      uv: varying(aUv),
      dat: varying(vec4(aDat.x, c.w, aDat.z, aDat.w)),
      tint: isPaint.lessThan(30.5).or(isPaint.greaterThan(38.5)).select(paint, own),
      loc: varying(aP),
      ext: varying(vec4(w.w, a.w, h.w, 0)),
    })
    return m
  }
  // the cabin of the car the camera rides in
  const cabin = base()
  const M = u.carM.element(cameraIndex),
    cp = mulFn({ M, p: vec4(aP, 1) })
  cabin.positionNode = cp
  cabin.fragmentNode = surf({
    P: varying(cp),
    N: varying(mulFn({ M, p: vec4(aN, 0) })),
    uv: varying(aUv),
    dat: varying(vec4(aDat.x, u.camS, aDat.z, aDat.w)),
    tint: varying(aCol),
    loc: varying(aP),
    ext: vec4(u.camTun, 0, 0, 0),
  })
  return { u, world, sky, cars, cabin }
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
          acc[y * size + x] += amp * ((G(ix, iy) * (1 - u) + G(ix + 1, iy) * u) * (1 - v) + (G(ix, iy + 1) * (1 - u) + G(ix + 1, iy + 1) * u) * v)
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
