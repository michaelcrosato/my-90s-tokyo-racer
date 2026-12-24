// records what the camcorder's microphone hears, faster than real time: node tools/hear.mjs out.wav seconds "{ s: 900, device: 'tape' }"
import fs from 'node:fs'
import { open, page } from './browser.mjs'
const [out = 'sound.wav', secs = '5', opts = '{}'] = process.argv.slice(2)
const { browser, page: p, errors } = await open(page('sound.html'))
const r = await p.evaluate(`window.hear(${secs}, ${opts})`),
  pcm = Buffer.from(r.pcm, 'base64'),
  h = Buffer.alloc(44)
h.write('RIFF', 0)
h.writeUInt32LE(36 + pcm.length, 4)
h.write('WAVEfmt ', 8)
h.writeUInt32LE(16, 16)
h.writeUInt16LE(1, 20)
h.writeUInt16LE(1, 22)
h.writeUInt32LE(44100, 24)
h.writeUInt32LE(88200, 28)
h.writeUInt16LE(2, 32)
h.writeUInt16LE(16, 34)
h.write('data', 36)
h.writeUInt32LE(pcm.length, 40)
fs.writeFileSync(out, Buffer.concat([h, pcm]))
console.log('peak', r.peak.toFixed(2), '|', r.log.map((e) => e.join(':')).join(' '))
for (const e of errors) console.log('! ' + e)
await browser.close()
