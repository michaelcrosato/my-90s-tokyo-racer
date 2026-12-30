// records what the camcorder's microphone hears, faster than real time: node tools/hear.mjs out.wav seconds "{ s: 900, device: 'tape' }"
//   node tools/hear.mjs out.wav 15 "{ garage: 1 }"                      the whole beginning, the key turned after a second
//   node tools/hear.mjs out.wav 15 "{ garage: 1 }" out.rgb.json         the same, with what happened in the film of it (film.mjs)
//   node tools/hear.mjs out.wav 5 "{ plain: true }"                     as in a browser without a thread for sound
import fs from 'node:fs'
import { open, page } from './browser.mjs'
const [out = 'sound.wav', secs = '5', opts = '{}', film] = process.argv.slice(2)
const { browser, page: p, errors } = await open(page('sound.html'))
const events = film ? `, { events: ${fs.readFileSync(film, 'utf8')} }` : '',
  r = await p.evaluate(`window.hear(${secs}, Object.assign({}, ${opts}${events}))`),
  pcm = Buffer.from(r.pcm, 'base64'),
  h = Buffer.alloc(44)
h.write('RIFF', 0)
h.writeUInt32LE(36 + pcm.length, 4)
h.write('WAVEfmt ', 8)
h.writeUInt32LE(16, 16)
h.writeUInt16LE(1, 20)
h.writeUInt16LE(2, 22) // left and right
h.writeUInt32LE(48000, 24)
h.writeUInt32LE(192000, 28)
h.writeUInt16LE(4, 32)
h.writeUInt16LE(16, 34)
h.write('data', 36)
h.writeUInt32LE(pcm.length, 40)
fs.writeFileSync(out, Buffer.concat([h, pcm]))
console.log(r.how, 'peak', r.peak.toFixed(2), '|', r.log.map((e) => e.join(':')).join(' '))
for (const e of errors) console.log('! ' + e)
await browser.close()
