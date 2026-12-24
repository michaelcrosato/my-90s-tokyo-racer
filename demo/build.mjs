// npm run build -> night-tape.html (the demo) and .build/ (the pages the tools use)
import { build } from 'esbuild'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const js = async (entry) => {
  const r = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    format: 'iife',
    write: false,
    target: 'chrome121',
    loader: { '.woff2': 'dataurl' },
    logLevel: 'error',
    legalComments: 'eof', // the licences of what is bundled go along, at the end of the script
  })
  return r.outputFiles[0].text.replace(/<\/script/g, '<\\/script')
}
const wrap = (code) => `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>test</title><body><script>${code}</script></body></html>`
fs.mkdirSync('.build', { recursive: true })
const app = await js('src/app.js')
fs.writeFileSync(
  'night-tape.html',
  fs.readFileSync('src/page.html', 'utf8').replace('/*APP*/', () => app),
)
fs.writeFileSync('.build/test.html', wrap(await js('src/test.js')))
fs.writeFileSync('.build/sound.html', wrap(await js('src/soundtest.js')))
console.log('night-tape.html', (fs.statSync('night-tape.html').size / 1024).toFixed(0), 'KB')
