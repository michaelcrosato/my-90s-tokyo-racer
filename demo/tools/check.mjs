// npm run check: does the built page start, draw a night with lamps in it, and keep the console clean? With every camera,
// and once with the head turned, because the back of the cabin is only drawn then.
// It draws one still picture per camera, so it also passes without a graphics card, only slower. That is how GitHub runs it.
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { open } from './browser.mjs'
// #hold stops the page after its first picture, n is the number of exposures
const { browser, page: p, errors, card } = await open(new URL('../night-tape.html', import.meta.url).href + '#hold&n=2'),
  wrong = []
const settled = () => document.body.dataset.ready === '1' || !document.querySelector('#msg').hidden
await p.waitForFunction(settled, null, { timeout: 120000 }).catch(() => wrong.push('the page never got ready'))
const said = await p.evaluate(() => document.querySelector('#msg').innerText)
if (said) wrong.push('the page says: ' + said.replace(/\s+/g, ' '))
if (!wrong.length) {
  await p.addStyleTag({ content: '#bar, #info { display: none !important }' }) // only the picture counts
  for (const view of ['tape', 'film', 'none', 'back']) {
    const turned = await p.evaluate(async (view) => {
      const D = window.D,
        device = view === 'back' ? 'tape' : view
      if (view === 'back') {
        D.sim.head = [1, 0]
        for (let i = 0; i < 40; i++) D.sim.step(1 / 60)
      }
      D.rec.use(device)
      D.rec.fresh = true
      // a few fields, so that the exposure settles and both halves of the picture are there
      for (let i = 0; i < 4; i++) {
        D.advance(1 / 60)
        D.shoot(1 / 60)
      }
      D.show()
      await D.renderer.backend.device.queue.onSubmittedWorkDone()
      return D.sim.op.turn
    }, view)
    if (view === 'back' && !(turned > 2)) wrong.push('the head does not turn')
    const im = await loadImage(await p.screenshot({ timeout: 120000 })),
      g = createCanvas(im.width, im.height).getContext('2d')
    g.drawImage(im, 0, 0)
    const d = g.getImageData(0, 0, im.width, im.height * 0.72).data // above the date, which is bright whatever happens
    let lit = 0,
      dark = 0
    for (let i = 0; i < d.length; i += 4) {
      const y = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]
      if (y > 150) lit++
      if (y < 60) dark++
    }
    const share = (n) => +((n * 400) / d.length).toFixed(2)
    console.log(view.padEnd(4), '|', share(lit) + '% lit,', share(dark) + '% dark')
    if (share(lit) < 0.1) wrong.push(view + ': no lamps in the picture')
    if (share(dark) < 40) wrong.push(view + ': not a night picture')
  }
}
// the tape comes out, has something written on it, and goes back in
if (!wrong.length) {
  const said = await p.evaluate(() => {
    const D = window.D,
      open = () => !document.querySelector('#tape').hidden
    D.sim.tape.mark('slide', 1, { n: 4 })
    D.sim.tape.write(D.sim.tape.waiting)
    document.querySelector('#out').click()
    const lines = [open(), document.querySelectorAll('#list li').length, document.querySelector('#word').textContent]
    document.querySelector('#in').click()
    return [...lines, open()]
  })
  console.log('card |', said[2])
  if (!said[0] || said[1] !== 1 || !said[2] || said[3]) wrong.push('the card of the tape: ' + JSON.stringify(said))
}
for (const e of errors) wrong.push('console: ' + e)
await browser.close()
console.log(wrong.length ? wrong.map((w) => '✗ ' + w).join('\n') : `✓ night-tape.html starts and draws with every camera (${card})`)
process.exit(wrong.length ? 1 : 0)
