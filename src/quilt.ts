import * as T from 'three'
import { ball, batch, group, shadow, texture } from './shapes'
import { clamp, dir, sides, type Match } from './game'

function pattern() {
  return texture(1536, 864, (c) => {
    c.fillStyle = '#45bab6'
    c.fillRect(0, 0, 1536, 864)
    c.lineWidth = 4
    const stitch = (x: number, y: number, w: number, h: number, r: number) => {
      c.beginPath()
      c.roundRect(x, y, w, h, r)
      c.stroke()
    }
    for (let j = -1; j < 5; j++)
      for (let i = -1; i < 9; i++) {
        const x = i * 219 + (j % 2 === 0 ? 0 : 110),
          y = j * 203 + 18
        c.save()
        c.translate(x, y)
        c.rotate(Math.sin(i * 12 + j * 7) * 0.4)
        if ((i + 2 * j) % 3 === 0) {
          c.fillStyle = '#fff8d9'
          c.beginPath()
          c.arc(0, 0, 47, 0.69, 5.01)
          c.arc(23, -18, 42, 4.45, 1.21, true)
          c.fill()
        } else {
          c.fillStyle = (i + j) % 3 === 0 ? '#ffce5d' : '#fff2b9'
          c.beginPath()
          for (let k = 0; k < 10; k++) {
            const a = (k * Math.PI) / 5,
              r = k % 2 === 0 ? 42 : 22
            c.lineTo(Math.sin(a) * r, -Math.cos(a) * r)
          }
          c.closePath()
          c.lineWidth = 11
          c.lineJoin = 'round'
          c.strokeStyle = c.fillStyle
          c.stroke()
          c.fill()
        }
        c.restore()
        c.fillStyle = '#c2efe0'
        for (const [a, b, r] of [
          [71, 77, 9],
          [-78, 26, 6],
          [1, 85, 4],
        ]) {
          c.beginPath()
          c.arc(x + a, y + b, r, 0, Math.PI * 2)
          c.fill()
        }
      }
    c.save()
    c.translate(0, 443)
    c.rotate(Math.PI / 4)
    c.strokeStyle = '#16767f43'
    for (let i = -7; i <= 7; i++) for (let j = -6; j <= 6; j++) stitch(i * 296, j * 296, 295, 295, 30)
    c.strokeStyle = '#faffdf73'
    c.lineWidth = 2
    c.setLineDash([11, 10])
    for (let i = -7; i <= 7; i++) for (let j = -6; j <= 6; j++) stitch(i * 296 + 6, j * 296 + 6, 284, 284, 27)
    c.restore()
    c.strokeStyle = '#e8ffe1'
    c.lineWidth = 29
    stitch(4, 4, 1528, 856, 27)
    c.setLineDash([13, 10])
    c.lineWidth = 5
    c.strokeStyle = '#fff3c5'
    stitch(40, 39, 1456, 786, 9)
    c.setLineDash([])
    c.fillStyle = '#267e8d66'
    c.fillRect(0, 0, 1536, 151)
    c.fillStyle = '#8ae1ca'
    c.fillRect(0, 0, 1536, 135)
    c.fillStyle = '#ffefc1'
    c.fillRect(0, 105, 1536, 28)
    c.fillRect(0, 0, 1536, 17)
    c.setLineDash([15, 12])
    c.strokeStyle = '#388e87'
    c.beginPath()
    c.moveTo(0, 78)
    c.lineTo(1536, 78)
    c.stroke()
  })
}
const cols = 72,
  rows = 44
export class Quilt {
  cloth: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>
  grips: T.Group[] = []
  hasSkirt = true
  shade: ReturnType<typeof shadow>
  constructor(parent: T.Group) {
    this.cloth = new T.Mesh(
      new T.PlaneGeometry(1, 1, cols, rows),
      new T.MeshStandardMaterial({
        map: pattern(),
        side: T.DoubleSide,
        roughness: 0.94,
      }),
    )
    this.cloth.castShadow = true
    this.cloth.receiveShadow = true
    this.cloth.frustumCulled = false
    parent.add(this.cloth)
    this.shade = shadow(parent, 0, 1.522, 1.3, 6.55, 4.96, 0.56)
    for (const i of sides) {
      const g = group(parent)
      ball(g, i ? '#40568c' : '#c2662e', 0, 0, 0, 0.351, 0.093, 0.351)
      ball(g, '#fff3cb', 0, 0.052, 0, 0.337, 0.079, 0.337)
      ball(g, i ? '#829ef4' : '#ff9c2f', 0, 0.097, 0, 0.282, 0.087, 0.282)
      ball(g, '#fff6d5', 0, 0.182, 0.053, 0.128, 0.032, 0.089)
      for (let j = -1; j <= 1; j++)
        ball(g, '#fff6d5', j * 0.107, 0.179, -0.109 + Math.abs(j) * 0.056, 0.045, 0.027, 0.057)
      batch(g)
      this.grips.push(g)
    }
  }
  update(game: Match, t: number, reveal = 0) {
    const a = this.cloth.geometry.attributes.position
    const { center, width, tension, players } = game
    const roll = players.some((p) => p.roll)
    this.shade.position.x = center
    this.shade.position.z = 1.3 + reveal * 1.45
    this.shade.scale.y = 1 - reveal * 0.62
    this.shade.scale.x = width / 2.26
    const drift = clamp(game.velocity * 0.053, -0.4, 0.4)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        side = u * 2 - 1
      const edge = Math.abs(side)
      for (let j = 0; j <= rows; j++) {
        const v = j / rows
        const fold = Math.sin(u * 24 + 0.8 * v + t * 0.56) * 0.066 + Math.sin(u * 56 + v * 3) * 0.031
        const x = center + side * (width + 0.31 * v) - drift * (v - 0.37) + 0.039 * Math.sin(v * 11 + u * 4)
        const z =
          0.109 +
          reveal * 2.09 * (1 - v * 0.86) +
          v * 2.696 +
          v * v * 0.42 +
          0.06 * Math.cos(9 * u) +
          0.09 * Math.sin(u * 4 + t * 1.8) * (1 - v)
        let y = 1.59
        for (const k of sides) {
          const dx = (x - dir(k) * 1.43) / 1.25
          if (players[k].fall) continue
          const dz = (z - 0.53) / 2.05
          const mound = Math.sqrt(Math.max(0, 1 - 0.55 * dx * dx - 0.69 * dz * dz))
          y = Math.max(y, 1.81 + mound * (1.39 + 0.043 * Math.sin(t * 2.31 + k * 2)) - 0.21 * v)
        }
        y +=
          0.11 +
          fold * (1 - tension * 0.76) +
          0.04 * Math.cos(z * 8 + u * 6) +
          0.12 * Math.sin(clamp(v / 0.157) * Math.PI)
        y -= 0.17 * edge ** 13 + 0.129 * v ** 18 + 0.09 * (1 - v) ** 30
        for (const k of sides) {
          if (players[k].fall) continue
          const dx = Math.abs(x - dir(k) * 1.43)
          const torso = 1 - (dx / 1.26) ** 2 - ((z - 0.58) / 1.86) ** 2
          const feet = 1 - ((dx - 0.56) / 0.6) ** 2 - ((z - 1.99) / 0.73) ** 2
          if (torso > 0) y = Math.max(y, 2.16 + 1.015 * Math.sqrt(torso) + fold * 0.31)
          // The flared hem sits higher and farther down the bed than the belly.
          if (k === 1 && this.hasSkirt) {
            const hem = 1 - (dx / 1.18) ** 2 - ((z - 1.41) / 1.04) ** 2
            if (hem > 0) y = Math.max(y, 2.16 + 1.19 * Math.sqrt(hem) + fold * 0.39)
          }
          if (feet > 0) y = Math.max(y, 1.98 + 0.68 * Math.sqrt(feet) + fold * 0.31)
        }
        y += 0.18 * tension + Math.sin(u * 31 + v * 5) * 0.074 * tension
        if (roll) y += 0.096 * Math.cos(u * 19) + 0.17
        const over = Math.max(0, Math.abs(x) - 3.4)
        y -= over * 0.85
        const px = x - Math.sign(x) * over * 0.68
        a.setXYZ(j * (cols + 1) + i, px, y, z)
        if ((i === 6 || i === cols - 6) && j === 13) {
          const k = i === 6 ? 0 : 1,
            g = this.grips[k]
          g.position.set(px, y + 0.092, z)
          g.rotation.set(0.32, 0, -dir(k) * 0.18)
          g.scale.setScalar((players[k].holding ? 1.22 : 1) + 0.043 * Math.sin(t * 4))
        }
      }
    }
    a.needsUpdate = true
    this.cloth.geometry.computeVertexNormals()
  }
}
