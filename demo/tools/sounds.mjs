// The recordings in src/sounds come from the library of my-gecam. This cuts them out of it again, as src/sounds/sounds.json says:
//   node tools/sounds.mjs path/to/my-gecam
// It needs ffmpeg. Whatever is `whole` is copied as it is.
//   takes: [from, to, fade] in seconds of the original; they are laid end to end with 0.06 s of nothing in between
//   loop:  [from, to, seam] what goes round; its end is laid over its beginning, and 0.1 s of it stands before and after, because a
//          codec doesn't get the very ends right
//   join:  pieces that are first laid one over the next, by as much as the seam is long
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const SR = 48000,
  GAP = 0.06,
  EDGE = 0.1,
  from = process.argv[2],
  to = new URL('../src/sounds/', import.meta.url).pathname,
  list = JSON.parse(fs.readFileSync(to + 'sounds.json', 'utf8')),
  n = (t) => Math.round(t * SR)
if (!from) throw new Error('where is my-gecam? node tools/sounds.mjs path/to/my-gecam')

const read = (file) => {
    const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 })
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
  },
  // the end of a laid over the beginning of b, both equally loud on the way
  over = (a, b, len) => {
    const out = new Float32Array(a.length + b.length - len)
    out.set(a)
    for (let i = 0; i < len; i++) {
      const k = ((i / len) * Math.PI) / 2
      out[a.length - len + i] = a[a.length - len + i] * Math.cos(k) + b[i] * Math.sin(k)
    }
    out.set(b.subarray(len), a.length)
    return out
  },
  ring = (x, seam) => {
    const L = x.length - seam,
      out = x.slice(0, L)
    for (let i = 0; i < seam; i++) {
      const k = ((i / seam) * Math.PI) / 2
      out[i] = x[i] * Math.sin(k) + x[L + i] * Math.cos(k)
    }
    const e = n(EDGE),
      all = new Float32Array(L + 2 * e)
    for (let i = 0; i < all.length; i++) all[i] = out[(((i - e) % L) + L) % L]
    return all
  }

let sum = 0
for (const [name, o] of Object.entries(list)) {
  const src = path.join(from, 'library/sounds', o.of + '.opus'),
    file = to + name.replaceAll(' ', '-') + '.opus'
  if (o.whole) fs.copyFileSync(src, file)
  else {
    let x = read(src)
    if (o.join) x = o.join.map(([a, b]) => x.slice(n(a), n(b))).reduce((a, b) => over(a, b, n(o.loop[2])))
    if (o.loop) x = ring(x.slice(n(o.loop[0]), n(o.loop[1])), n(o.loop[2]))
    else {
      const all = o.takes.map(([a, b, fade = 0.02]) => {
          const t = x.slice(n(a), n(b)),
            up = n(0.002),
            down = n(fade)
          for (let i = 0; i < up; i++) t[i] *= i / up
          for (let i = 0; i < down; i++) t[t.length - 1 - i] *= i / down
          return t
        }),
        out = new Float32Array(all.reduce((s, t) => s + t.length + n(GAP), 0))
      let at = 0
      for (const t of all) {
        out.set(t, at)
        at += t.length + n(GAP)
      }
      x = out
    }
    execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-f',
        'f32le',
        '-ar',
        String(SR),
        '-ac',
        '1',
        '-i',
        '-',
        '-c:a',
        'libopus',
        '-b:a',
        o.kbps + 'k',
        '-vbr',
        'on',
        '-map_metadata',
        '-1',
        '-fflags',
        '+bitexact',
        file,
      ],
      { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength) },
    )
  }
  const { size } = fs.statSync(file)
  sum += size
  console.log(String(size).padStart(7), name)
}
console.log(String(sum).padStart(7), 'all of them')
