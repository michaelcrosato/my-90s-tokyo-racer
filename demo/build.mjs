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
// What 52in1's catalogue wants to know, in the head of the page (hub.json). It is a tech demo there for now, and tech demos are not
// dealt to several players: `release` turned to "game" puts in the session client and the tags for that. Everything else is the same page.
const card = read('src/hub.json'),
  rounds = read('src/rounds.json'),
  text = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'),
  meta = (name, content) => `<meta name="${name}" content="${text(content)}">`,
  icon = 'data:image/svg+xml;base64,' + Buffer.from(fs.readFileSync('src/icon.svg', 'utf8').replace(/\s*\n\s*/g, '')).toString('base64'),
  head = (release) =>
    [
      `<title>${text(card.name)} — ${text(card.tagline)}</title>`,
      meta('description', card.description),
      meta('theme-color', card.theme),
      `<link rel="icon" href="${icon}">`,
      ...Object.entries({ ...card.both, ...card[release] }).map(([k, v]) => meta(k, v)),
      ...(release === 'game'
        ? Object.entries(rounds).map(([id, r]) =>
            meta('hub:' + r.kind, [id, r.verb, ...(r.kind === 'moment' ? [r.seconds] : []), r.goal].join(' ')),
          )
        : []),
    ].join('\n'),
  client = (release) => (release === 'game' ? `<script>\n${fs.readFileSync('src/aihub/session.js', 'utf8')}</script>\n` : '')
const wrap = (code) =>
  `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>test</title>${blocks}<body><script>${code}</script></body></html>`
fs.mkdirSync('.build', { recursive: true })
const app = await js('src/app.js')
const page = (release, more = '') =>
  fs
    .readFileSync('src/page.html', 'utf8')
    .replace('<!--CLIENT-->\n', () => client(release))
    .replace('<!--HEAD-->', () => head(release))
    .replace('<!--WORDS-->', () => blocks)
    .replace('/*APP*/', () => more + app)
fs.writeFileSync('night-tape.html', page(card.release))
// the same as a game, for the hub's own tests; and once with its eyes shut, because those tests are about rules, not pictures
fs.writeFileSync('.build/night-tape.game.html', page('game'))
fs.writeFileSync('.build/night-tape.blind.html', page('game', 'BLIND=1;'))
fs.writeFileSync('.build/test.html', wrap(await js('src/test.js')))
fs.writeFileSync('.build/sound.html', wrap(await js('src/soundtest.js')))
console.log('night-tape.html', (fs.statSync('night-tape.html').size / 1024).toFixed(0), 'KB')
