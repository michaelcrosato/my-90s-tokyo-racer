// What happens to a picture once it has been taken (camera.js) are some twenty steps, each of them one triangle over all of it: develop it, spread the glare,
// make a tape of it. For three.js each step is a whole scene, with a list of things to draw, a list of orders, and a delivery of its own, and that took
// the processor longer than the city. So three.js does every step once. After that its shader and its textures are known, and it is asked for here: all steps
// in one list, delivered once.

// How far away everything is matters only while a picture is being drawn, and nobody asks afterwards. three.js keeps it all the same, and for a phone that is
// as much to carry as the picture itself.
export const thrifty = () => {
  const P = globalThis.GPUCommandEncoder?.prototype
  if (!P || P.thrifty) return
  const begin = P.beginRenderPass
  P.thrifty = true
  P.beginRenderPass = function (o) {
    if (o.depthStencilAttachment) o.depthStencilAttachment.depthStoreOp = 'discard'
    return begin.call(this, o)
  }
}

export class Lab {
  // board: the numbers the steps go by (board.js). They have to be the same for all the steps of a picture.
  constructor(renderer, board) {
    Object.assign(this, { r: renderer, board, known: new Map(), views: new Map(), copies: new Set(), list: null })
  }
  get dev() {
    return this.r.backend.device
  }
  // The numbers for this picture stand on the board.
  begin() {
    this.flush()
    this.board.fill()
    for (const b of this.copies) this.dev.queue.writeBuffer(b, 0, this.board.data)
  }
  // q: a step, as camera.js has made it. q.live: the textures somebody draws on now and then. to: where to, or nothing for the window
  run(q, to = null) {
    const k = this.known.get(q)
    // (the first time, or the first time that anything goes there)
    if (!k || (to && !this.r.backend.get(to.texture).texture)) return this.learn(q, to)
    for (const [i, t] of q.live.entries()) {
      if (t.version === k.live[i]) continue
      if (!t.isDataTexture) return this.learn(q, to)
      const { data, width: w, height: h } = t.image
      this.dev.queue.writeTexture({ texture: this.r.backend.get(t).texture }, data, { bytesPerRow: data.byteLength / h }, [w, h])
      k.live[i] = t.version
    }
    this.list ||= this.dev.createCommandEncoder()
    const pass = this.list.beginRenderPass({
      colorAttachments: [{ view: this.view(to), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }],
    })
    pass.setPipeline(k.pipeline)
    k.groups.forEach((g, i) => pass.setBindGroup(i, g))
    pass.draw(3)
    pass.end()
  }
  // once with three.js, and a look over its shoulder
  learn(q, to) {
    const { r } = this,
      { backend: b } = r,
      draw = b.draw
    this.flush()
    let seen = null
    b.draw = function (o, info) {
      seen = o
      return draw.call(this, o, info)
    }
    r.setRenderTarget(to)
    q.render(r)
    b.draw = draw
    // (there is nothing to see yet if its shader is still being prepared)
    if (!seen) return
    const sets = seen.getBindings()
    for (const s of sets)
      for (const x of s.bindings)
        if (x.isUniformBuffer) {
          const { buffer } = b.get(x)
          if (x.buffer.byteLength !== this.board.data.byteLength) throw new Error('a step has numbers of its own')
          this.copies.add(buffer)
        }
    this.known.set(q, {
      pipeline: b.get(seen.pipeline).pipeline,
      groups: sets.map((s) => b.get(s).group),
      live: q.live.map((t) => t.version),
    })
  }
  view(to) {
    const { backend: b } = this.r
    if (!to) return b.context.getCurrentTexture().createView()
    const { texture } = b.get(to.texture),
      v = this.views.get(to)
    if (v?.texture === texture) return v.view
    const view = texture.createView()
    this.views.set(to, { texture, view })
    return view
  }
  flush() {
    if (!this.list) return
    this.dev.queue.submit([this.list.finish()])
    this.list = null
  }
  // Something has another size now. Everything has to be looked up again, or only what this one step goes by.
  forget(q = null) {
    this.flush()
    if (q) return void this.known.delete(q)
    this.known.clear()
    this.views.clear()
    this.copies.clear()
  }
}
