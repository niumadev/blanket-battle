import type { Side } from './game'
import type { Face } from './pose'
import { eyeShape, iris, lipY, mouthArt, mouthStyle } from './features'

const mouths = [0, 1, 2].map((style) => {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  mouthArt(c.getContext('2d')!, style)
  return c
})

// The same lid curves and iris artwork as WebGL, projected onto a neutral head.
// Local units are model units with positive Y pointing up.
export function paintFace(c: CanvasRenderingContext2D, i: Side, a: Face, yaw: number, pitch: number) {
  const ink = '#401f21'
  function path(w: number, top: (u: number) => number, lower?: (u: number) => number) {
    c.beginPath()
    for (let n = 0; n <= 24; n++) {
      const u = n / 12 - 1
      c.lineTo(u * w, top(u))
    }
    if (lower) {
      for (let n = 24; n >= 0; n--) {
        const u = n / 12 - 1
        c.lineTo(u * w, lower(u))
      }
      c.closePath()
    }
  }
  c.save()
  c.scale(1, -1)
  c.lineCap = 'round'
  for (const s of [-1, 1]) {
    c.save()
    const { rx, top, lower, brow, pupil } = eyeShape(a, s)
    const x = (i ? 0.531 : 0.554) * s
    c.translate(x * Math.cos(yaw) + 0.75 * yaw, 0.418 - pitch * (0.9 - yaw * x))
    c.scale(0.93 - 0.29 * yaw * s, 0.94)
    if (a.open > 0.03) {
      c.save()
      path(rx, top, lower)
      c.clip()
      const shade = c.createLinearGradient(0, 0.2, 0, -0.2)
      shade.addColorStop(0, '#aa97a0')
      shade.addColorStop(0.55, '#fff9ee')
      shade.addColorStop(1, '#f9dacb')
      c.fillStyle = shade
      c.fillRect(-0.25, -0.27, 0.5, 0.54)
      c.translate((rx * (32 * a.gaze - 5 * s)) / 96, -a.down / 15)
      c.scale((rx * pupil) / 96, -pupil / 480)
      iris(c)
      c.restore()
    }
    c.strokeStyle = ink
    c.lineWidth = 0.032 - 0.018 * a.open + 0.018 * a.anger
    path(rx, top)
    c.stroke()
    if (i && a.open > 0.2) {
      c.lineWidth = 0.018
      for (let j = 0; j < 2; j++) {
        const u = s * (0.61 + j * 0.18)
        c.beginPath()
        c.moveTo(u * rx, top(u))
        c.lineTo(u * rx + s * (0.052 + 0.027 * j), top(u) + (0.076 - 0.032 * j) * a.open)
        c.stroke()
      }
    }
    c.fillStyle = '#af6831'
    path(
      0.158,
      (u) => brow(u * s, 0),
      (u) => brow(u * s, 1),
    )
    c.fill()
    if (a.wet > 0.001) {
      const slide = s === 1 ? a.drop ** 1.8 : a.drop
      c.translate(s * (0.096 + 0.047 * slide) + yaw * slide * 0.37, -0.155 - (s === 1 ? 0.15 : 0.24) * slide)
      const size = a.wet * (s === 1 ? 0.88 : 1)
      c.scale(size, size)
      c.fillStyle = '#74c5e6'
      c.beginPath()
      c.ellipse(0, 0, 0.087, 0.057, 0, 0, Math.PI * 2)
      c.ellipse(s * 0.022, -0.055, 0.061, 0.077, 0, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#fff'
      c.beginPath()
      c.arc(-0.024, 0.006, 0.024, 0, Math.PI * 2)
      c.fill()
    }
    c.restore()
  }
  c.translate(1.43 * yaw, -1.54 * pitch)
  c.scale(Math.cos(yaw), 1)
  path(
    a.width,
    (u) => lipY(a, u, 0),
    (u) => lipY(a, u, 1),
  )
  c.clip()
  c.translate(-a.width, -0.446 - 0.37 * a.smile + 0.36 * a.gap)
  c.scale(1, -1)
  c.fillStyle = '#391921'
  c.fillRect(-0.1, -0.2, 1, 0.8)
  c.drawImage(mouths[mouthStyle(a)], 0, 0, a.width * 2, a.gap)
  c.restore()
}
