// npm test: everything that needs no picture, side by side. node tools/test.mjs [night words ...] runs some of it.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const all = [
    'words',
    'card',
    'order',
    'saves',
    'clear',
    'hours',
    'handling',
    'hands',
    'night',
    'town',
    'parking',
    'turns',
    'rain',
    'attract',
    'glance',
    'rounds',
    'laps',
    'pace',
  ],
  some = process.argv.slice(2)
const run = (name) =>
  new Promise((done) => {
    const c = spawn(process.execPath, [fileURLToPath(new URL(name + '.mjs', import.meta.url))])
    let said = ''
    c.stdout.on('data', (d) => (said += d))
    c.stderr.on('data', (d) => (said += d))
    c.on('close', (code) => done({ name, code, said }))
  })
let failed = []
for (const { name, code, said } of await Promise.all((some.length ? some : all).map(run))) {
  console.log(`\n── ${name}\n${said.trim()}`)
  if (code) failed.push(name)
}
console.log(failed.length ? `\n✗ ${failed.join(', ')}` : '\n✓ all of it')
process.exit(failed.length ? 1 : 0)
