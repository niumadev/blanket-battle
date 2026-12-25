import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
type Parent = T.Object3D
type Paint = string | T.Material
export type V = [number, number, number]
const mats = new Map<string, T.MeshStandardMaterial>()
export function paint(c: Paint) {
  if (typeof c !== 'string') return c
  if (!mats.has(c)) mats.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.87 }))
  return mats.get(c)!
}
export const flat = (color: string) => new T.MeshBasicMaterial({ color })
export function add<P extends T.Object3D>(parent: Parent, o: P, x = 0, y = 0, z = 0) {
  parent.add(o)
  o.position.set(x, y, z)
  return o
}
export const group = (p: Parent, x = 0, y = 0, z = 0) => add(p, new T.Group(), x, y, z)
export function mesh(p: Parent, geometry: T.BufferGeometry, c: Paint, x = 0, y = 0, z = 0) {
  const m = add(p, new T.Mesh(geometry, paint(c)), x, y, z)
  m.castShadow = m.receiveShadow = !(m.material instanceof T.MeshBasicMaterial)
  return m
}
const sphere = new T.SphereGeometry(1, 32, 22),
  small = new T.SphereGeometry(1, 14, 10)
export function ball(p: Parent, c: Paint, x: number, y: number, z: number, a: number, b = a, d = a) {
  const m = mesh(p, Math.max(a, b, d) > 0.43 ? sphere : small, c, x, y, z)
  m.scale.set(a, b, d)
  return m
}
export function box(
  p: Parent,
  c: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0.1,
) {
  return mesh(p, r ? new RoundedBoxGeometry(w, h, d, 3, r) : new T.BoxGeometry(w, h, d), c, x, y, z)
}
export function cylinder(
  p: Parent,
  c: Paint,
  x: number,
  y: number,
  z: number,
  rt: number,
  rb: number,
  h: number,
) {
  return mesh(p, new T.CylinderGeometry(rt, rb, h, 36), c, x, y, z)
}
export function line(p: Parent, c: Paint, r: number, pts: V[], closed = false) {
  const curve = new T.CatmullRomCurve3(
    pts.map((v) => new T.Vector3(...v)),
    closed,
  )
  return mesh(p, new T.TubeGeometry(curve, Math.max(10, pts.length * 2), r, 7, closed), c)
}
export function texture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
const shadowMap = texture(128, 128, (g) => {
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'white')
  grad.addColorStop(0.6, '#ffffff80')
  grad.addColorStop(1, '#ffffff00')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
})
export function shadow(p: Parent, x: number, y: number, z: number, w: number, d: number, opacity = 0.44) {
  const o = mesh(
    p,
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({
      color: '#381836',
      transparent: true,
      map: shadowMap,
      depthWrite: false,
      opacity,
    }),
    x,
    y,
    z,
  )
  o.rotation.x = -Math.PI / 2
  return o
}
export function glow(
  p: Parent,
  x: number,
  y: number,
  z: number,
  size: number,
  color: string,
  opacity: number,
) {
  const o = add(
    p,
    new T.Sprite(
      new T.SpriteMaterial({
        color,
        opacity,
        map: shadowMap,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    ),
    x,
    y,
    z,
  )
  o.scale.setScalar(size)
}
// Batch rigid clay details into a single draw call with vertex colours.
export function batch(root: T.Group) {
  const parts: T.BufferGeometry[] = []
  const objects: T.Mesh[] = []
  root.updateWorldMatrix(true, true)
  const inv = root.matrixWorld.clone().invert()
  root.traverse((o) => {
    if (
      !(o instanceof T.Mesh) ||
      !(o.material instanceof T.MeshStandardMaterial) ||
      o.material.map ||
      o.material.transparent
    )
      return
    const g: T.BufferGeometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    g.applyMatrix4(inv.clone().multiply(o.matrixWorld))
    if (!g.hasAttribute('color')) {
      const colors = new Float32Array(g.getAttribute('position').count * 3)
      for (let i = 0; i < colors.length; i += 3) o.material.color.toArray(colors, i)
      g.setAttribute('color', new T.BufferAttribute(colors, 3))
    }
    parts.push(g)
    objects.push(o)
  })
  if (!parts.length) return
  objects.forEach((o) => o.removeFromParent())
  mesh(root, mergeGeometries(parts), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 }))
}
