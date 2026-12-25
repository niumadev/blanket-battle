import type { Face } from './pose'
import { ease } from './pose'

export function eyeShape(a: Face, s: number) {
  const e = a.open,
    tilt = a.anger * 0.063 - a.sad * 0.041
  const rx = 0.18 + 0.016 * a.shock
  const edge = (u: number) => Math.sqrt(Math.max(0, 1 - u * u))
  const line = (u: number) => -0.036 + 0.05 * u * u + a.happy * (0.093 - 0.104 * u * u) + tilt * u * s
  const center = (u: number) => line(u) * (1 - e) + (tilt * u * s - 0.04 * a.anger) * e
  const top = (u: number) => center(u) + 0.196 * edge(u) * e
  const lower = (u: number) => center(u) - 0.184 * edge(u) * e
  const brow = (u: number, v: number) =>
    0.329 +
    0.033 * (1 - u * u) +
    0.092 * a.shock +
    0.044 * a.sad -
    0.094 * a.anger +
    u * (0.105 * a.anger - 0.092 * a.sad) +
    0.023 * s * a.curious +
    (v - 0.5) * (0.042 + 0.018 * a.anger) * edge(u) * Math.max(ease(e, 0.01, 0.64), a.sad, a.happy)
  return { rx, edge, line, top, lower, brow, pupil: 1 + 0.055 * a.sad - 0.13 * a.shock }
}
export function lipY(a: Face, u: number, v: number) {
  return -0.446 + a.smile * (u * u - 0.37) + a.gap * (0.36 - v) * (1 - u * u) ** 0.62 + a.quiver * u
}
export function iris(g: CanvasRenderingContext2D) {
  const color = g.createLinearGradient(0, -62, 0, 78)
  color.addColorStop(0, '#20171c')
  color.addColorStop(0.65, '#382733')
  color.addColorStop(1, '#96543f')
  for (const [x, y, w, h, c] of [
    [0, 0, 66, 78, color],
    [0, -7, 56, 58, '#19121c'],
    [-20, -27, 13, 13, 'white'],
    [31, 27, 6, 6, '#fff7dd'],
  ] as const) {
    g.fillStyle = c
    g.beginPath()
    g.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
    g.fill()
  }
}
export function mouthArt(g: CanvasRenderingContext2D, style: number) {
  g.fillStyle = '#391921'
  g.fillRect(0, 0, 256, 128)
  if (style === 1) {
    g.fillStyle = '#fff2d7'
    g.beginPath()
    g.roundRect(38, -16, 180, 127, 20)
    g.fill()
    g.fillStyle = '#b9826b'
    g.fillRect(38, 54, 180, 6)
  } else if (style === 2) {
    g.fillStyle = '#fa9582'
    g.beginPath()
    g.ellipse(128, 136, 77, 33, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#ffefd6'
    g.beginPath()
    g.roundRect(79, -12, 98, 48, 11)
    g.fill()
  }
}
export const mouthStyle = (a: Face) => (a.teeth > 0.32 ? 1 : a.happy > 0.07 && a.gap > 0.064 ? 2 : 0)
