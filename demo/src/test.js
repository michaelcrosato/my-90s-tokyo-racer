import { start } from './main.js'
window.go = async (o) => {
  const c = document.createElement('canvas')
  document.body.style.margin = 0
  document.body.append(c)
  window.D = await start(c, o)
  return { verts: D.world.verts, lamps: D.world.nLamps }
}
window.frame = async (warm, dt = 1 / 60) => {
  const D = window.D
  for (let i = 0; i < warm; i++) {
    D.advance(dt)
    D.shoot(dt)
  }
  D.show()
  await D.renderer.backend.device.queue.onSubmittedWorkDone()
  return { s: D.sim.me.s, v: D.sim.me.v * 3.6, gap: D.sim.gap }
}

window.quick = async (w = 640, h = 480) => {
  const D = window.D
  D.rec.plain = [w, h, 1]
  delete D.rec.sets.none
  D.rec.use('none')
  return window.frame(1)
}
