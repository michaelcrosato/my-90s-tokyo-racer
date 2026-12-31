import * as THREE from 'three/webgpu'
import { WIDE, HIGH } from './sky.js'

// What the sun sees. Whatever stands in its light is drawn once more from there, into two pictures that only say how far away the first
// thing is: one of what is close to the camera, fine enough for the shadow of a mirror, and one of the hundred metres beyond. The shader
// asks them whether a place is in the sun (sunlit in shade.js). At night nobody draws them.
export const SUN_FAR = 4000 // from the plane where the sun is taken to stand, to where its light ends
const VIEWS = [
    { size: 2048, wide: 88, ahead: 26 },
    { size: 2048, wide: 720, ahead: 210 },
  ],
  V = (a) => new THREE.Vector3(...a)

export class Shadows {
  constructor(renderer, sh) {
    this.r = renderer
    this.u = sh.u
    this.board = sh.board
    this.scene = new THREE.Scene()
    this.twins = [] // what casts one, and the thing it goes by
    this.n = 0
    this.views = VIEWS.map((o, i) => {
      const t = sh.casts[i],
        c = new THREE.OrthographicCamera(-o.wide / 2, o.wide / 2, o.wide / 2, -o.wide / 2, 0, SUN_FAR)
      c.coordinateSystem = THREE.WebGPUCoordinateSystem
      c.updateProjectionMatrix() // (it was made for the other one)
      c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false
      return { ...o, t, c, at: null }
    })
    // the sky, as a picture (sky.js works it out)
    this.sky = sh.skyMap
  }
  // How many dots across both pictures have. A slow graphics card gets a quarter of them: it has to carry each of them to its memory, sixty times a second.
  sharp(size) {
    for (const v of this.views) {
      if (v.size === size) continue
      v.size = size
      v.t.setSize(size, size)
      v.at = null // (it is empty now)
    }
  }
  // Something that stands in the light. `like`: the thing in the picture it belongs to, and is drawn or not drawn with. near: it is too small for the wide
  // picture, where a dot is a third of a metre.
  add(geometry, material, like = null, near = false) {
    const m = Object.assign(new THREE.Mesh(geometry, material), { near })
    m.matrixAutoUpdate = false
    if (like) {
      m.frustumCulled = like.frustumCulled
      m.count = like.count
      return this.twin(m, like)
    }
    this.scene.add(m)
    return m
  }
  twin(m, like) {
    this.twins.push([m, like])
    this.scene.add(m)
    return m
  }
  // A new hour: the sky's picture, and all the light there is. The picture is kept in numbers that end at 65,504, and a white wall at noon has
  // half of that already. So by day everything is written down in a larger measure, which goes by how bright an ordinary thing is out there.
  // door: how far the shutter is up, if you are behind it.
  light(S, door = -1) {
    const { u } = this,
      A = this.sky.image.data,
      on = S.made > -14 && door !== 0 ? 1 : 0
    if (this.shown !== S.version) {
      this.shown = S.version
      for (let i = 0; i < WIDE * HIGH * 4; i++) A[i] = THREE.DataUtils.toHalfFloat(Math.min(60000, S.map[i]))
      this.sky.needsUpdate = true
    }
    u.sun.value.set(...S.sun, u.sun.value.w)
    u.beam.value.set(...S.beam, on)
    u.eup.value.set(...S.up, u.eup.value.w)
    u.eface.value.set(...S.facing, u.eface.value.w)
    u.eaway.value.set(...S.away, 1 / (1 + (S.bright * Math.abs(door)) / 3))
    u.edown.value.set(...S.down, door)
    u.grey.value.set(...S.grey, S.thick)
  }
  // Draws both pictures round a place, `f` being the way the camera looks. The wide one only now and then: what it shows hardly moves.
  draw(p, f, learn = false) {
    const { u, r, scene } = this,
      sun = V(u.sun.value.toArray().slice(0, 3))
    if (!learn && (u.beam.value.w === 0 || u.beam.value.x < 1 || sun.y < -0.01)) return
    const z = sun.y > 0.02 ? sun : V([sun.x, 0.02, sun.z]).normalize(),
      x = new THREE.Vector3(0, 1, 0).cross(z).normalize(),
      y = z.clone().cross(x)
    for (const [i, v] of this.views.entries()) {
      const texel = v.wide / v.size,
        want = V(p).addScaledVector(V(f), v.ahead),
        // it moves by whole dots, or every edge would crawl
        cx = Math.floor(want.dot(x) / texel) * texel,
        cy = Math.floor(want.dot(y) / texel) * texel,
        c = x.clone().multiplyScalar(cx).addScaledVector(y, cy).addScaledVector(z, want.dot(z))
      if (i && v.at && !learn && v.at.distanceTo(c) < 18 && v.z.dot(z) > 0.999998 && this.n % 12) continue
      v.at = c
      v.z = z.clone()
      const e = c.clone().addScaledVector(z, SUN_FAR / 2)
      v.c.matrixWorld.makeBasis(x, y, z).setPosition(e)
      v.c.matrixWorldInverse.copy(v.c.matrixWorld).invert()
      v.c.matrix.copy(v.c.matrixWorld)
      for (const [m, like] of this.twins) {
        m.visible = like.visible && !(i && m.near)
        m.count = like.count
      }
      // from a place in the world to a place in the picture, and how far that is from the sun
      const k = 1 / v.wide
      ;[u.sunNear, u.sunFar][i].value.set(
        x.x * k, x.y * k, x.z * k, 0.5 - c.dot(x) * k,
        -y.x * k, -y.y * k, -y.z * k, 0.5 + c.dot(y) * k,
        -z.x, -z.y, -z.z, SUN_FAR / 2 + c.dot(z),
        0, 0, 0, 1,
      ) // prettier-ignore
      this.board.fill()
      r.setRenderTarget(v.t)
      r.render(scene, v.c)
    }
    this.n++
    r.setRenderTarget(null)
  }
}
