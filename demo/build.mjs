// npm run build -> night-tape.html (the game) and .build/ (the pages the tools use)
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
// the words, in the two blocks lang.js reads: the English lines, and every translation that is there
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8')),
  safe = (o) => JSON.stringify(o).replace(/</g, '\\u003c'),
  translations = Object.fromEntries(
    (fs.existsSync('src/translations') ? fs.readdirSync('src/translations') : [])
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => [f.slice(0, -5), read('src/translations/' + f)]),
  ),
  blocks = `<script type="application/json" id="game-lines">${safe(read('src/lines.json'))}</script>\n<script type="application/json" id="game-translations">${safe(translations)}</script>`
const wrap = (code) =>
  `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>test</title>${blocks}<body><script>${code}</script></body></html>`
fs.mkdirSync('.build', { recursive: true })
const app = await js('src/app.js')
fs.writeFileSync(
  'night-tape.html',
  fs
    .readFileSync('src/page.html', 'utf8')
    .replace('<!--WORDS-->', () => blocks)
    .replace('/*APP*/', () => app),
)
fs.writeFileSync('.build/test.html', wrap(await js('src/test.js')))
fs.writeFileSync('.build/sound.html', wrap(await js('src/soundtest.js')))
console.log('night-tape.html', (fs.statSync('night-tape.html').size / 1024).toFixed(0), 'KB')
