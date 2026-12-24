// photographs the demo in Chrome: node tools/shot.mjs out.png "js run in the page" [exposures]
// D is the demo (D.sim, D.rec, D.advance, D.shoot, D.show); frame(n) runs n fields and shows the last one
import { open, page } from './browser.mjs'
const [out = 'shot.png', js = 'D.sim.jump(1500); D.rec.fresh = true; return await frame(4)', N = '8'] = process.argv.slice(2)
const { browser, page: p, errors, card } = await open(page('test.html'))
await p.evaluate((n) => window.go({ N: n }), +N)
const t = Date.now(),
  r = await p.evaluate(`(async () => { const D = window.D; ${js} })()`)
await p.screenshot({ path: out, timeout: 120000 })
console.log(card, '|', JSON.stringify(r), '|', Date.now() - t, 'ms')
for (const e of errors) console.log('! ' + e)
await browser.close()
