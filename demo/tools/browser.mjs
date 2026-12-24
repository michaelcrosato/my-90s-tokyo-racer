// opens Chrome with WebGPU: on the graphics card if there is one, in software if not
import { chromium } from 'playwright-core'
const software = [
  '--enable-unsafe-webgpu',
  '--enable-features=Vulkan',
  '--use-webgpu-adapter=swiftshader',
  '--use-vulkan=swiftshader',
  '--use-angle=swiftshader',
  '--disable-gpu-watchdog',
]
export const page = (name) => new URL('../.build/' + name, import.meta.url).href
export async function open(url, size = { width: 960, height: 720 }) {
  for (const args of [['--enable-unsafe-webgpu'], software]) {
    // CHROME is the path of a Chrome or Chromium; without it, playwright's own is used (npx playwright-core install chromium)
    const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, headless: true, args })
    const p = await browser.newPage({ viewport: size })
    const errors = new Set()
    p.on('console', (m) => /error|warn/i.test(m.type()) && errors.add(m.text().slice(0, 900)))
    p.on('pageerror', (e) => errors.add('PAGE ' + String(e.stack || e).slice(0, 900)))
    await p.goto(url)
    // a fallback adapter opened without the software flags looks fine and then dies, so it doesn't count
    const card = await p.evaluate(async (real) => {
      const a = await navigator.gpu?.requestAdapter()
      return a && !(real && a.info.isFallbackAdapter) ? [a.info.vendor, a.info.architecture].join(' ') : null
    }, args !== software)
    if (card) return { browser, page: p, errors, card }
    await browser.close()
  }
  throw new Error('no WebGPU, not even in software')
}
