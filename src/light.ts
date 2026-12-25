import { clamp, dir, sides, type Match } from './game'
import { home, nod, snuggle } from './pose'
import { paintFace } from './face2d'

const headIndex = 0,
  bodyIndex = 1,
  armsIndex = 2
const coldIndex = armsIndex + 1
const showIndex = coldIndex + 1
const quiltIndex = showIndex + 1
const roomIndex = quiltIndex + 1
const pad = 0.45 // Keep shadow edges inside the cached image.
// Software rasterizers are too slow for live shadows. Use transparent passes
// of the original clay models, with the same bed coordinates and simulation.
export class LightWorld {
  px = 1
  private scale = 1
  private x = 0
  private y = 0
  private gripX = [0, 0]
  private ctx: CanvasRenderingContext2D
  // Bake soft shadows once per sprite, off the input and networking hot path.
  private layers = new Map<HTMLImageElement, HTMLCanvasElement[]>()
  private density = 1
  private art: HTMLImageElement[]
  private outfits: HTMLImageElement[][]
  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
    const load = (name: string) => {
      const img = new Image()
      img.src = import.meta.env.BASE_URL + 'art/' + name + '.webp'
      return img
    }
    const shared = ['blanket', 'room'].map(load)
    const layers = ['head', 'body', 'arms', 'cold', 'show']
    this.outfits = ['', 'night-'].map((prefix) => [...layers.map((name) => load(prefix + name)), ...shared])
    this.art = this.outfits[0]
    this.resize()
  }
  async dress(alt: boolean) {
    const next = this.outfits[Number(alt)]
    await Promise.all(next.map((image) => image.decode()))
    if (this.art !== next) this.layers.clear()
    this.art = next
  }
  resize() {
    const w = innerWidth,
      h = innerHeight
    const dpr = Math.min(2, devicePixelRatio, Math.sqrt(2400000 / (w * h)))
    this.canvas.width = w * dpr
    this.canvas.height = h * dpr
    this.x = w / 2
    this.y = h / 2
    this.px = Math.min(h / 12.85, w / 6.53)
    this.scale = clamp(w / this.px / 7.98, 0.855, 1)
    this.layers.clear()
    this.density = Math.min(144, Math.ceil(dpr * this.px * 1.1))
    this.ctx.setTransform(dpr * this.px * this.scale, 0, 0, dpr * this.px, (w * dpr) / 2, (h * dpr) / 2)
  }
  face(i: number) {
    return { x: this.x + (i ? 1 : -1) * 1.43 * this.px * this.scale, y: this.y - 2.09 * this.px }
  }
  grip(i = 0) {
    return { x: this.x + this.gripX[i] * this.px * this.scale, y: this.y - 0.48 * this.px }
  }
  private layer(index: number, side = 0) {
    const img = this.art[index]
    const cache = this.layers.get(img) ?? []
    if (cache[side]) return cache[side]
    const quilt = index === quiltIndex
    const width = quilt ? 6.4 : 3.2
    const sourceWidth = quilt ? img.width : img.width / 2
    const sprite = document.createElement('canvas')
    sprite.width = Math.ceil((width + 2 * pad) * this.density)
    sprite.height = Math.ceil((7 + 2 * pad) * this.density)
    const ctx = sprite.getContext('2d')!
    ctx.scale(sprite.width / (width + 2 * pad), sprite.height / (7 + 2 * pad))
    if (quilt || index === bodyIndex || index === headIndex) {
      ctx.shadowColor = quilt ? '#4c234545' : '#43213770'
      ctx.shadowBlur = this.density * (quilt ? 0.16 : 0.22)
      ctx.shadowOffsetY = this.density * (quilt ? 0.11 : 0.14)
      ctx.shadowOffsetX = this.density * (quilt ? 0 : 0.066)
    }
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, side * sourceWidth, 0, sourceWidth, img.height, pad, pad, width, 7)
    cache[side] = sprite
    this.layers.set(img, cache)
    return sprite
  }
  draw(game: Match, t: number, ready: boolean, reveal = 0) {
    if (!this.art.every((a) => a.complete && a.naturalWidth)) return
    const c = this.ctx
    c.save()
    c.fillStyle = '#302647'
    c.fillRect(-25, -15, 50, 30)
    const bounce = game.players.reduce(
      (v, p) => v + Math.sin(20 * p.fall) * Math.max(0, 1 - Math.abs(p.fall - 0.28) / 0.28),
      0,
    )
    c.translate(0, bounce * 0.076)
    c.drawImage(this.art[roomIndex], -17, -8, 34, 16)
    const roll = game.players.some((p) => p.roll)
    const poses = sides.map((i) => {
      const p = game.players[i],
        s = dir(i)
      const cold = p.cover < 0.39 || p.stun
      const face = ready ? home(i, t, reveal) : p.acting.face
      const breathe = nod(t, i, face.sleep)
      const shake = face.shiver * Math.sin(36 * t) * 0.021
      const scale = this.art === this.outfits[1] ? (i ? 0.845 : 1.015) : 1
      const flip = clamp((4.6 - p.roll) / 0.72)
      const fly = clamp((2.8 - p.fall) / 0.68),
        back = clamp(p.fall / 1.05)
      const away = fly * back
      const x = s * (away * 3.5 + p.force * 0.17 - snuggle(game)) + shake
      const y = away * 1.4 - Math.sin(fly * Math.PI) * 1.72 - Math.sin(back * Math.PI) * 0.76
      const turn = s * (away * 0.72 + fly * 2 * Math.PI + Math.sin(flip * Math.PI) * 0.36)

      return (arms: boolean) => {
        c.save()
        c.translate(s * (1.43 + (1 - this.scale) * 0.33) + x, y)
        c.rotate(turn + breathe * 0.33)
        c.scale(
          1 + (1 - this.scale) * 0.5 - 0.24 * Math.sin(flip * Math.PI),
          0.78 + 0.22 * this.scale + breathe * 0.29,
        )
        const layer = (index: number) =>
          c.drawImage(
            this.layer(index, i),
            (i === 0 ? -1.77 : -1.43) - pad,
            -4.5 - pad,
            3.2 + 2 * pad,
            7 + 2 * pad,
          )
        if (arms) {
          c.translate(-s * 0.162 * face.strain, 0.076 * face.strain - 0.41 * face.stretch)
          layer(cold ? coldIndex : reveal > 0.45 ? showIndex : armsIndex)
        } else {
          layer(bodyIndex)
          // Project the original head pivot with the same bed camera as World.
          const pivot = -0.467 - 1.639 * scale
          const yaw = s * face.turn,
            pitch = face.pitch + 0.03 + breathe * 0.46
          c.translate(yaw * 0.2 * scale, pivot - 0.66 * scale * (face.rise + breathe))
          c.rotate(-s * face.tilt - shake)
          c.translate(0, -pivot)
          layer(headIndex)
          c.translate(0, pivot)
          c.scale(scale, scale)
          paintFace(c, i, face, yaw, pitch)
        }
        c.restore()
      }
    })
    for (const draw of poses) draw(false)
    c.save()
    const center = game.center * 0.91
    for (const i of sides) this.gripX[i] = center + dir(i) * game.width * 0.858
    c.translate(center, 0.035 * Math.sin(t * 2.3) + 1.67 * reveal)
    c.scale(1, 1 - 0.52 * reveal)
    c.transform(
      game.width / 2.25,
      game.tension * 0.033,
      clamp(-game.velocity * 0.021, -0.21, 0.21),
      1 + game.tension * 0.031,
      0,
      0,
    )
    if (roll) {
      c.rotate(0.054 * Math.sin(t * 4))
      c.scale(0.89, 1.06)
    }
    c.drawImage(this.layer(quiltIndex), -3.2 - pad, -4.5 - pad, 6.4 + 2 * pad, 7 + 2 * pad)
    c.restore()
    for (const i of sides) if (!game.players[i].roll) poses[i](true)
    c.restore()
  }
}
