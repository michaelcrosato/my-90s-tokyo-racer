// npm run build -> night-tape.html (the game) and .build/ (the pages the tools use)
import { build } from 'esbuild'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
// What has to go along with the sound: who recorded what, and the licence of what comes from gecam (src/gecam).
const sounds = JSON.parse(fs.readFileSync('src/sounds/sounds.json', 'utf8')),
  LICENCES = {
    'CC0-1.0': 'in the public domain (CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/)',
    'CC-BY-3.0': 'under Creative Commons Attribution 3.0 (https://creativecommons.org/licenses/by/3.0/)',
  },
  credits = Object.entries(LICENCES)
    .map(([id, words]) => {
      const of = Object.values(sounds).filter((o) => o.licence === id)
      return `Recordings ${words}:\n${of.map((o) => `  ${o.about}: ${o.author}, ${o.source}${o.whole ? '' : ' (cut)'}`).join('\n')}`
    })
    .join('\n'),
  heard = `\n/*!\n${credits}\n*/\n/*!\n${fs.readFileSync('src/gecam/LICENSE.txt', 'utf8').trimEnd()}\n*/`
const js = async (entry) => {
  const r = await build({
    absWorkingDir: process.cwd(), // (it would take the folder that node was started in)
    entryPoints: [entry],
    bundle: true,
    minify: true,
    format: 'iife',
    write: false,
    target: 'chrome121',
    loader: { '.woff2': 'dataurl', '.opus': 'base64' },
    logLevel: 'error',
    legalComments: 'eof', // the licences of what is bundled go along, at the end of the script
  })
  const text = r.outputFiles[0].text
  return (text + (text.includes('gecam') ? heard : '')).replace(/<\/script/g, '<\\/script')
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
// What 52in1's catalogue and its sessions want to know, in the head of the page: its details (hub.json) and the short jobs.
const card = read('src/hub.json'),
  rounds = read('src/rounds.json'),
  text = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'),
  meta = (name, content) => `<meta name="${name}" content="${text(content)}">`,
  icon = 'data:image/svg+xml;base64,' + Buffer.from(fs.readFileSync('src/icon.svg', 'utf8').replace(/\s*\n\s*/g, '')).toString('base64'),
  head = [
    `<title>${text(card.name)} — ${text(card.tagline)}</title>`,
    meta('description', card.description),
    meta('theme-color', card.theme),
    `<link rel="icon" href="${icon}">`,
    ...Object.entries(card.tags).map(([k, v]) => meta(k, v)),
    ...Object.entries(rounds).map(([id, r]) =>
      meta('hub:' + r.kind, [id, r.verb, ...(r.kind === 'moment' ? [r.seconds] : []), r.goal].join(' ')),
    ),
  ].join('\n'),
  // the page's first script, and not a letter of it may be changed
  client = `<script>\n${fs.readFileSync('src/aihub/session.js', 'utf8')}</script>\n`
const wrap = (code) =>
  `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>test</title>${blocks}<body><script>${code}</script></body></html>`
fs.mkdirSync('.build', { recursive: true })
const app = await js('src/app.js')
const page = (more = '') =>
  fs
    .readFileSync('src/page.html', 'utf8')
    .replace('<!--CLIENT-->\n', () => client)
    .replace('<!--HEAD-->', () => head)
    .replace('<!--WORDS-->', () => blocks)
    .replace('/*APP*/', () => more + app)
fs.writeFileSync('night-tape.html', page())
// once more with its eyes shut, for the hub's own tests: those are about rules, not pictures
fs.writeFileSync('.build/night-tape.blind.html', page('BLIND=1;'))
fs.writeFileSync('.build/test.html', wrap(await js('src/test.js')))
fs.writeFileSync('.build/sound.html', wrap(await js('src/soundtest.js')))
console.log('night-tape.html', (fs.statSync('night-tape.html').size / 1024).toFixed(0), 'KB')
