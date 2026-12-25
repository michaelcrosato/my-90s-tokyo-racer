// The simulation without a picture, for the tests: const { lib, net, lines, make } = await load()
// lib is everything the listed sources export, net the roads, and make() begins another night.
import { build } from 'esbuild'
import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url))
export async function load(more = '') {
  globalThis.self = globalThis
  const r = await build({
    stdin: {
      contents: `export * from './sim.js'; export * from './roads.js'; export { words, place, verdict } from './tape.js'; export * as THREE from 'three/webgpu'; ${more}`,
      resolveDir: root + 'src',
    },
    bundle: true,
    format: 'esm',
    platform: 'browser',
    write: false,
    logLevel: 'error',
  })
  fs.mkdirSync(root + '.build', { recursive: true })
  const file = root + '.build/sim.' + process.pid + '.mjs'
  fs.writeFileSync(file, r.outputFiles[0].text)
  // the lines of the card come out of the page; here they come straight from their file
  const lines = JSON.parse(fs.readFileSync(root + 'src/lines.json', 'utf8'))
  globalThis.document = { getElementById: (id) => ({ textContent: id === 'game-lines' ? JSON.stringify(lines) : '{}' }) }
  const lib = await import(pathToFileURL(file).href)
  fs.unlinkSync(file)
  const { Sim, makeRoads, THREE } = lib,
    net = makeRoads(),
    v = (value) => ({ value })
  const make = () => {
    const uniforms = {
      cnt: v(new THREE.Vector4()),
      road: v(new THREE.Vector4()),
      gauge: v(new THREE.Vector4()),
      camS: v(0),
      camTun: v(0),
      time: v(0),
    }
    for (const k of ['cr', 'cu', 'cf']) uniforms[k] = v(new THREE.Vector3())
    return new Sim(net, new Float32Array(8 * 64 * 4), { u: uniforms })
  }
  return { lib, net, lines, make }
}
