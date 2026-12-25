import * as T from 'three'
import { room, bed } from './room'
import { Pig } from './pig'
import { Quilt } from './quilt'
import { group, add } from './shapes'
import { clamp, type Match } from './game'

export class World {
  scene = new T.Scene()
  camera = new T.OrthographicCamera(-5, 5, 6, -6, 0.1, 90)
  renderer: T.WebGLRenderer
  actors = group(this.scene)
  pigs = [new Pig(this.actors, 0), new Pig(this.actors, 1)]
  cloth = new Quilt(this.actors)
  mattress = bed(this.actors)
  px = 1
  width = 1
  height = 1
  constructor(canvas: HTMLCanvasElement, baking = false) {
    const renderer = (this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: baking }))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    this.scene.background = new T.Color('#332950')
    room(this.scene)
    this.scene.add(new T.HemisphereLight('#fff2ed', '#f0a5b4', 1.16))
    const key = add(this.scene, new T.DirectionalLight('#ffedd3', 1.75), -4, 9, 5)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.1, far: 26 })
    key.shadow.normalBias = 0.035
    key.shadow.bias = -0.00032
    key.shadow.radius = 3
    add(this.scene, new T.DirectionalLight('#91bbff', 1.61), 3, 4, -5)
    add(this.scene, new T.PointLight('#718eff', 13, 9), 5, 5.58, -3.51)
    this.resize()
  }
  resize() {
    const w = (this.width = innerWidth),
      h = (this.height = innerHeight)
    this.renderer.setPixelRatio(Math.min(2, Math.sqrt(2400000 / (w * h))))
    this.renderer.setSize(w, h, false)
    const span = Math.max(12.85, (6.53 * h) / w),
      half = ((span * w) / h) * 0.5
    this.px = h / span
    this.actors.scale.x = clamp(half / 3.99, 0.855, 1)
    const camera = this.camera
    camera.left = -half
    camera.right = half
    camera.top = span / 2
    camera.bottom = -span / 2
    const center = -0.95
    camera.position.set(0, 19 * 0.755 - center * 0.656, 19 * 0.656 + center * 0.755)
    camera.lookAt(0, -center * 0.656, center * 0.755)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  dress(alt: boolean) {
    this.cloth.hasSkirt = !alt
    for (const pig of this.pigs) pig.dress(alt)
  }
  face(i: number) {
    return this.point(this.pigs[i].head)
  }
  grip(i = 0) {
    return this.point(this.cloth.grips[i])
  }
  point(o: T.Object3D) {
    const p = o.getWorldPosition(new T.Vector3()).project(this.camera)
    return { x: (1 + p.x) * 0.5 * this.width, y: (1 - p.y) * 0.5 * this.height }
  }
  draw(game: Match, t: number, ready: boolean, reveal = 0) {
    this.pigs.forEach((p) => p.update(game, t, ready, reveal))
    this.cloth.update(game, t, reveal)
    const bounce = game.players.reduce(
      (v, p) => v + Math.sin(20 * p.fall) * Math.max(0, 1 - Math.abs(p.fall - 0.28) / 0.28),
      0,
    )
    this.mattress.position.y = 0.026 * Math.sin(game.velocity * 2) - bounce * 0.142
    this.renderer.render(this.scene, this.camera)
  }
}
