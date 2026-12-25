import * as T from 'three'
import { ball, flat, group, texture, type V } from './shapes'
import { clamp, type Side } from './game'
import { ease, type Face } from './pose'
import { eyeShape, iris, lipY, mouthArt, mouthStyle } from './features'
export function faceSurface() {
  const field = (x: number, y: number, z: number) => {
    const skull = Math.hypot(x / (1.282 - 0.111 * y), y / 1.242, z / 1.116) - 1
    const snout = (Math.hypot(x / 1.176, (y + 0.406) / 0.813, (z - 0.688) / 1.029) - 1) * 0.84
    const blend = clamp(0.5 + (0.5 * (skull - snout)) / 0.135)
    return { d: skull + (snout - skull) * blend - 0.135 * blend * (1 - blend), blend }
  }
  const height = (x: number, y: number) => {
    let a = 0.1,
      b = 2
    for (let j = 0; j < 16; j++) {
      const z = (a + b) * 0.5
      if (field(x, y, z).d < 0) a = z
      else b = z
    }
    return a
  }
  return { field, height }
}

// The eye crease needs the blended surface. Cache a symmetric grid for the moving lids.
// Brows and lips lie on a single ellipsoid and can use its analytic height directly.
const surface = faceSurface()
const heights = new Float32Array(91 * 61)
for (let x = 0; x <= 90; x++)
  for (let y = 0; y <= 60; y++) heights[x * 61 + y] = surface.height(x / 100, y / 100)
function height(x: number, y: number) {
  if (y < 0) return 0.688 + 1.029 * Math.sqrt(1 - (x / 1.176) ** 2 - ((y + 0.406) / 0.813) ** 2)
  if (y >= 0.6) return 1.116 * Math.sqrt(Math.max(0, 1 - (x / (1.282 - 0.111 * y)) ** 2 - (y / 1.242) ** 2))
  const X = Math.min(Math.abs(x) * 100, 89.999),
    Y = y * 100
  const k = Math.floor(X) * 61 + Math.floor(Y)
  const a = X % 1,
    b = Y % 1
  return (
    (1 - a) * ((1 - b) * heights[k] + b * heights[k + 1]) +
    a * ((1 - b) * heights[k + 61] + b * heights[k + 62])
  )
}
const irisMap = texture(384, 384, (g) => {
  const w = g.createLinearGradient(0, 96, 0, 288)
  w.addColorStop(0, '#aa97a0')
  w.addColorStop(0.55, '#fff9ee')
  w.addColorStop(1, '#f9dacb')
  g.fillStyle = w
  g.fillRect(0, 0, 384, 384)
  g.translate(192, 192)
  iris(g)
})
const ink = flat('#401f21')
const cream = flat('#fffce3')
const hair = flat('#af6831')
const tears = new T.MeshStandardMaterial({
  color: '#85dfff',
  roughness: 0.16,
  transparent: true,
  opacity: 0.83,
})
// Each ribbon follows the sampled surface. No facial mesh switches between expressions.
function patch(parent: T.Group, mat: T.Material, cols = 24, rows = 6) {
  const geo = new T.PlaneGeometry(1, 1, cols, rows)
  const m = new T.Mesh(geo, mat)
  parent.add(m)
  m.frustumCulled = false
  mat.side = T.DoubleSide
  return (at: (u: number, v: number) => V, shown = true) => {
    m.visible = shown
    if (!shown) return
    for (let x = 0; x <= cols; x++)
      for (let y = 0; y <= rows; y++) {
        const [a, b, z] = at((2 * x) / cols - 1, y / rows)
        geo.attributes.position.setXYZ(y * (cols + 1) + x, a, b, z)
      }
    geo.attributes.position.needsUpdate = true
  }
}
function eye(parent: T.Group, i: Side, s: number) {
  const cx = s * (i ? 0.531 : 0.554),
    cy = 0.418
  const holder = group(parent, cx, cy, height(cx, cy) - 0.044)
  holder.rotation.set(-0.244, s * 0.37, 0)
  const white = patch(holder, new T.MeshBasicMaterial({ map: irisMap }), 24, 10)
  const geo = (holder.children[0] as T.Mesh).geometry
  const lid = patch(parent, ink, 22, 1)
  const brow = patch(parent, hair, 20, 1)
  const lashes = [patch(parent, ink, 6, 1), patch(parent, ink, 6, 1)]
  const tear = group(parent)
  ball(tear, tears, 0, 0, 0, 0.092, 0.052, 0.048)
  ball(tear, tears, s * 0.02, -0.055, 0.012, 0.059, 0.08, 0.046)
  ball(tear, cream, -0.03, 0.007, 0.045, 0.022)
  return (a: Face) => {
    const e = a.open
    const { rx, edge, line, top, lower, brow: browY, pupil } = eyeShape(a, s)
    const point = (u: number, y: number): V => [
      rx * u,
      y,
      0.109 * Math.sqrt(Math.max(0, 1 - u * u - (y / 0.2) ** 2)) + 0.006,
    ]
    const place = (u: number, y: number) =>
      new T.Vector3(...point(u, y)).applyEuler(holder.rotation).add(holder.position)

    white((u, v) => point(u, top(u) * (1 - v) + lower(u) * v), e > 0.03)
    // Keep iris round as the lids close by sampling a smaller part of the texture.

    if (e > 0.03)
      for (let i = 0; i < geo.attributes.uv.count; i++)
        geo.attributes.uv.setXY(
          i,
          0.5 + ((96 * geo.attributes.position.getX(i)) / rx - a.gaze * 32 + s * 5) / (384 * pupil),
          0.5 + (480 * geo.attributes.position.getY(i) + a.down * 32) / (384 * pupil),
        )
    geo.attributes.uv.needsUpdate = true
    const lidPoint = (u: number) => {
      const p = place(u, top(u))
      const w = ease(e, 0, 0.6)
      const x = T.MathUtils.lerp(cx + 0.168 * u, p.x, w)
      const y = T.MathUtils.lerp(cy + line(u), p.y, w)
      return [x, y, Math.max(height(x, y) + 0.019, p.z + 0.009)]
    }
    lid((u, v) => {
      const [x, y, z] = lidPoint(0.962 * u)
      return [x, y + (v - 0.5) * (0.031 - 0.017 * e + 0.017 * a.anger) * (0.66 + 0.34 * edge(u)), z]
    })
    for (let j = 0; j < 2; j++)
      lashes[j](
        (u, v) => {
          const [x, y, z] = lidPoint(s * (0.61 + j * 0.18))
          const l = (1 + u) * 0.5
          const xx = x + s * l * (0.052 + 0.027 * j),
            yy = y + l * (0.076 - 0.032 * j) * e + (v - 0.5) * 0.024
          return [xx, yy, Math.max(z - 0.013 * l, height(xx, yy) + 0.018)]
        },
        i === 1 && e > 0.2,
      )
    brow(
      (u, v) => {
        const x = cx + s * u * 0.158
        const y = cy + browY(u, v)
        return [x, y, height(x, y) + 0.018]
      },
      e > 0.01 || a.happy > 0.01 || a.sad > 0.01,
    )
    const slide = s === 1 ? a.drop ** 1.8 : a.drop
    const x = cx + s * (0.096 + 0.047 * slide),
      y = cy - 0.12 - (s === 1 ? 0.15 : 0.24) * slide
    tear.visible = a.wet > 0.001
    tear.position.set(x, y, height(x, y) + 0.055)
    tear.scale.setScalar(a.wet * (s === 1 ? 0.88 : 1))
  }
}
const mouths = [0, 1, 2].map(
  (style) =>
    new T.MeshBasicMaterial({ map: texture(256, 128, (g) => mouthArt(g, style)), side: T.DoubleSide }),
)
function mouth(parent: T.Group) {
  const patchRoot = group(parent)
  const lips = patch(patchRoot, mouths[0], 32, 5)
  const mesh = patchRoot.children[0] as T.Mesh
  return (a: Face) => {
    mesh.material = mouths[mouthStyle(a)]
    lips((u, v) => {
      const x = u * a.width,
        y = lipY(a, u, v)
      return [x, y, height(x, y) + 0.019]
    })
  }
}
export function makeFeatures(head: T.Group, i: Side) {
  const root = group(head)
  const features = [eye(root, i, -1), eye(root, i, 1), mouth(root)]
  return {
    root,
    draw(a: Face) {
      for (const f of features) f(a)
    },
  }
}
