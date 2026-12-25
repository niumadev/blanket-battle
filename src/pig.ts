import * as T from 'three'
import { ball, batch, group, line, mesh, texture, type V } from './shapes'
import { dir, type Side, type Match, clamp } from './game'
import { home, nod, snuggle } from './pose'
import { faceSurface, makeFeatures } from './face'

const pigment = (hex: string) => new T.Color(hex)
type Painter = (color: T.Color, x: number, y: number, z: number) => void
// Round the silhouette, then sculpt and paint in the same local coordinates.
// Seam vertices at the back of the sphere use matching positions.
function sculpt(
  parent: T.Group,
  color: string,
  pos: V,
  size: V,
  exponent = 1,
  shape?: (v: T.Vector3) => void,
  shade?: Painter,
) {
  const detail = size[0] > 1 ? 124 : 32
  const geometry = new T.SphereGeometry(1, detail, detail * 0.75)
  const points = geometry.attributes.position
  const p = new T.Vector3(),
    base = pigment(color),
    tint = new T.Color()
  const rgb = new T.BufferAttribute(new Float32Array(points.count * 3), 3)
  const round = (v: number) => Math.sign(v) * Math.abs(v) ** exponent
  for (let k = 0; k < points.count; k++) {
    p.fromBufferAttribute(points, k)
    p.set(round(p.x), round(p.y), round(p.z))
    shape?.(p)
    tint.copy(base)
    shade?.(tint, p.x, p.y, p.z)
    rgb.setXYZ(k, tint.r, tint.g, tint.b)
    points.setXYZ(k, p.x * size[0], p.y * size[1], p.z * size[2])
  }
  geometry.setAttribute('color', rgb)
  geometry.computeVertexNormals()
  return mesh(parent, geometry, color, ...pos)
}
function softBatch(root: T.Group, doubleSided = false) {
  batch(root)
  const whole = root.children.at(-1) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  if (doubleSided) whole.material.side = T.DoubleSide
  // Warm grazing light and a very fine nap on the toys.
  whole.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
      // Soft bounce from the bedside lamp and blue rim from the window.
      float up = clamp(normal.y * .77 + .45, 0., 1.);
      float cool = smoothstep(.24, 1., dot(normal, normalize(vec3(.76,.61,-.1))));
      outgoingLight *= mix(vec3(.65,.57,.66), vec3(.97,.99,1.06), up);
      outgoingLight += cool*vec3(.061,.085,.156);
      float shine = max(dot(normal, normalize(vec3(-.22,.69,.69))), 0.);
      outgoingLight += .092 * pow(shine, 13.) * vec3(1.,.93,.78);
      outgoingLight += .04 * pow(max(dot(normal, normalize(vec3(.5,.51,.69))),0.), 19.);
      float fleck = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711,0.00584))));
      outgoingLight *= .979 + fleck * .042;
      outgoingLight += rim * (.14 * diffuseColor.rgb + vec3(.158, .116, .136));
      #include <opaque_fragment>
    `,
    )
  }
}
function stroke(p: T.Group, c: string, r: number, points: V[]) {
  line(p, c, r, points)
  for (const v of [points[0], points[points.length - 1]]) ball(p, c, ...v, r)
}
const honey = '#ffdf7b',
  orange = '#ffa33e'
function tangerine(parent: T.Group) {
  const f = group(parent, 0, 1.426, 0.038)
  const red = pigment('#da500d')
  sculpt(
    f,
    '#ff9719',
    [0, 0, 0],
    [0.328, 0.282, 0.313],
    0.882,
    (p) => {
      const r = 1 + 0.009 * Math.cos(9 * Math.atan2(p.z, p.x))
      p.x *= r
      p.z *= r
      p.y *= 1 - 0.091 * p.y ** 12
    },
    (c, _x, y) => c.lerp(red, clamp(0.25 - y * 0.61)),
  )
  stroke(f, '#527322', 0.026, [
    [0, 0.255, 0],
    [-0.016, 0.347, 0.004],
  ])
  return f
}
function ribbon(parent: T.Group) {
  const bow = group(parent, -0.663, 1.084, 0.447)
  bow.rotation.z = 0.605
  const dark = pigment('#c769a1')
  for (const s of [-1, 1]) {
    const loop = group(bow, s * 0.292, 0.024, 0)
    loop.rotation.z = s * 0.048
    sculpt(
      loop,
      '#ffb7df',
      [0, 0, 0],
      [0.327, 0.267, 0.17],
      0.809,
      (p) => {
        p.y *= 0.737 + 0.355 * p.x * s
        p.z *= 1 - 0.49 * Math.exp(-p.y * p.y * 20) * (1 - 0.76 * p.x * s)
      },
      (c, x, _y, z) => c.lerp(dark, clamp(0.13 - s * x * 0.68 - z * 0.22)),
    )
  }
  sculpt(bow, '#ffb1d4', [0, 0, 0.071], [0.12, 0.155, 0.128], 0.72)
}
function sprout(parent: T.Group) {
  for (const s of [-1, 1]) {
    const leaf = group(parent, 0.153 * s, 1.401, 0.022)
    leaf.rotation.z = -s * 0.735
    const shade = pigment('#548b30')
    sculpt(
      leaf,
      '#b1cf55',
      [0, 0, 0],
      [0.144, 0.265, 0.113],
      0.926,
      (p) => {
        p.x *= 1 + 0.26 * p.y
        p.z += p.x * p.x * 0.22
      },
      (c, x, y) => c.lerp(shade, clamp(0.31 - y * 0.42 + Math.abs(x) * 0.19)),
    )
  }
}

// Two smoothly joined volumes describe the skull and broad lower face.
// Sample the same surface for the lips, eyelids and brow ridges.
function makeFace(head: T.Group) {
  const face = group(head)
  const { field } = faceSurface()
  const apricot = pigment(orange),
    shade = pigment('#c06c36')
  sculpt(
    face,
    honey,
    [0, 0, 0],
    [1.31, 1.255, 1.25],
    1,
    (p) => {
      // Solve on rays from inside both volumes, so the profile has no seams.
      let lo = 0.32,
        hi = 1.7
      for (let j = 0; j < 16; j++) {
        const r = (lo + hi) * 0.5
        if (field(1.31 * p.x * r, 1.255 * p.y * r - 0.14, 1.25 * p.z * r + 0.19).d < 0) lo = r
        else hi = r
      }
      p.multiplyScalar(lo)
      p.y -= 0.14 / 1.255
      p.z += 0.19 / 1.25
    },
    (c, x, y, z) => {
      const { blend } = field(x * 1.31, y * 1.255, z * 1.25)
      const front = clamp((z + 0.06) * 1.6)
      c.lerp(apricot, clamp((blend - 0.187) * 1.49) * front)
      const orbit = ((Math.abs(x) - 0.41) / 0.169) ** 2 + ((y - 0.309) / 0.142) ** 2
      c.lerp(
        shade,
        front * 0.64 * Math.exp(-orbit) +
          0.15 * clamp(-y - 0.1) +
          0.51 * Math.exp(-(x * x * 19 + (y - 0.959) ** 2 * 110 + z * z * 18)),
      )
    },
  )
  softBatch(face)
}
function makeEars(parent: T.Group) {
  for (const s of [-1, 1]) {
    const ear = group(parent, s * 0.929, 0.804, 0.019)
    ear.rotation.set(-0.22, s * 0.41, -s * 0.771)
    const inner = pigment('#ec934e')
    sculpt(
      ear,
      honey,
      [0, 0, 0],
      [0.169, 0.229, 0.128],
      0.998,
      (p) => {
        p.x *= 1 - 0.22 * p.y
        if (p.z > 0) p.z -= 0.767 * p.z ** 4
      },
      (c, x, y, z) => {
        const r = x * x + y * y
        if (z > 0) c.lerp(inner, clamp((0.817 - r) * 2.2))
      },
    )
  }
}

function bonnet(parent: T.Group) {
  const ivory = '#fff8e2',
    shade = pigment('#c1a5b4')
  // Knit crown runs into a gathered hem. Raise the front to clear the brows.
  const points: V[] = []
  const geo = new T.PlaneGeometry(1, 1, 208, 44)
  const pos = geo.attributes.position
  const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
  for (let n = 0; n <= 208; n++) {
    const theta = (-n * Math.PI) / 104,
      fold = Math.cos(13 * theta)
    const x = Math.cos(theta),
      z = Math.sin(theta)
    const brim = 1.688 - 0.801 * z
    for (let j = 0; j <= 44; j++) {
      const t = j / 44,
        hem = clamp((t - 0.727) / 0.273)
      const lat = (brim - 0.213) * Math.min(1, t / 0.727) + hem * (0.213 + 0.053 * fold)
      const puff = 0.074 * Math.sin(Math.PI * t) - 0.033 * Math.exp(-((t - 0.738) ** 2) / 0.0018)
      const flare = hem * (0.081 + 0.047 * fold - 0.085 * x * x)
      const X = x * (1.342 + puff + flare) * Math.sin(lat)
      const Z = z * (1.229 + puff + flare) * Math.sin(lat)
      const Y = (1.391 + puff) * Math.cos(lat)
      const k = j * 209 + n
      pos.setXYZ(k, X, Y, Z)
      const tint = pigment(ivory).lerp(
        shade,
        (1 - fold) * 0.099 * hem + 0.4 * Math.exp(-((t - 0.74) ** 2) / 0.00069),
      )
      colors.setXYZ(k, tint.r, tint.g, tint.b)
      if (j === 44) points.push([X, Y, Z])
    }
  }
  geo.setAttribute('color', colors)
  geo.computeVertexNormals()
  mesh(parent, geo, ivory)
  line(parent, ivory, 0.046, points.slice(0, -1), true)
  for (const s of [-1, 1]) ball(parent, honey, 0.771 * s, 1.141, 0.103, 0.254, 0.28, 0.223)
}
function makeOutfit(head: T.Group, i: Side, alt: boolean) {
  const g = group(head)
  if (alt && i) bonnet(g)
  else {
    makeEars(g)
    if (alt) sprout(g)
    else {
      tangerine(g)
      if (i) ribbon(g)
    }
  }
  softBatch(g, alt && i === 1)
  return g
}
function skirt(parent: T.Group, blue: string, ivory: string) {
  const geo = new T.PlaneGeometry(1, 1, 128, 14)
  const edge: V[] = []
  for (let n = 0; n <= 128; n++) {
    const angle = (n * Math.PI) / 64
    for (let j = 0; j <= 14; j++) {
      const t = j / 14,
        wave = Math.cos(16 * angle) * t * t
      const r = 0.804 + 0.164 * t + 0.026 * wave
      const pos: V = [
        r * Math.cos(angle),
        0.02 + r * 0.938 * Math.sin(angle),
        0.429 + (0.824 + 0.326 * Math.sin(angle)) * t + 0.024 * wave,
      ]
      geo.attributes.position.setXYZ(j * 129 + n, ...pos)
      if (j === 14 && n < 128) edge.push(pos)
    }
  }
  geo.computeVertexNormals()
  mesh(parent, geo, blue)
  line(parent, ivory, 0.062, edge, true)
  const collar: V[] = []
  for (let n = 0; n <= 56; n++) {
    const x = (n / 56) * 1.24 - 0.62
    collar.push([x, 0.729 - 0.65 * x * x, 0.167 - 0.5 * x * x + 0.019 * Math.sin(42 * x)])
  }
  line(parent, ivory, 0.061, collar)
}

function pajamas(parent: T.Group, i: Side, alt: boolean) {
  const blue = '#8cc7f6',
    mint = '#8bd5b5',
    ivory = '#fff2d4'
  const belly = pigment('#ffecc5')
  const torso = sculpt(
    parent,
    alt && !i ? mint : !alt && i ? blue : honey,
    [0, 0.012, 0.449],
    [0.816, 0.741, 1.18],
    0.925,
    (p) => {
      p.x *= 1 + 0.173 * p.z
    },
    (c, _x, y) => {
      if (i === Number(alt)) c.lerp(belly, clamp((y - 0.45) * 1.46) * 0.72)
    },
  )
  if (!alt && !i) {
    // Watermelon shorts follow the round belly down to the leg openings.
    const print = texture(768, 768, (g) => {
      g.fillStyle = '#fff6db'
      g.fillRect(0, 0, 768, 768)
      const grad = g.createLinearGradient(0, 0, 0, 768)
      grad.addColorStop(0, '#ffda86')
      grad.addColorStop(0.5, '#ffedbe')
      g.fillStyle = grad
      g.fillRect(0, 0, 768, 768)
      g.fillStyle = '#85b741'
      g.fillRect(0, 500, 768, 268)
      for (let n = 0; n < 9; n++) {
        g.beginPath()
        for (let j = 0; j <= 42; j++) {
          g.lineTo(n * 99 + 11 * Math.sin(j * 2.1 + n) + 4 * Math.cos(j * 0.48), 500 + j * 9)
        }
        g.lineWidth = 39
        g.strokeStyle = '#227048'
        g.stroke()
      }
      g.fillStyle = '#578e3c'
      g.fillRect(0, 497, 768, 13)
      g.fillStyle = '#b9d960'
      g.fillRect(0, 494, 768, 6)
    })
    const { position, uv } = torso.geometry.attributes
    for (let n = 0; n < uv.count; n++)
      uv.setXY(n, 0.5 + 0.53 * position.getX(n), 0.5 - (0.5 * position.getZ(n)) / 1.18)
    torso.material = new T.MeshStandardMaterial({ map: print, roughness: 1 })
  } else if (!alt) {
    skirt(parent, blue, ivory)
    ball(parent, ivory, 0, 0.75, 0.31, 0.059)
    ball(parent, ivory, 0, 0.792, 0.568, 0.053)
  } else if (!i) {
    const hood = pigment('#569e8a')
    sculpt(parent, mint, [0, 0.285, -0.185], [1.005, 0.612, 0.543], 0.866, undefined, (c, _x, y, z) =>
      c.lerp(hood, clamp(y * 0.5 - z) * 0.6),
    )
    for (const s of [-1, 1]) {
      stroke(parent, '#a5dec1', 0.133, [
        [s * 0.716, 0.677, -0.11],
        [s * 0.513, 0.776, 0.031],
        [s * 0.294, 0.814, 0.206],
        [s * 0.098, 0.743, 0.403],
      ])
      stroke(parent, ivory, 0.019, [
        [s * 0.245, 0.875, 0.247],
        [s * 0.225, 0.785, 0.473],
        [s * 0.249, 0.748, 0.684],
      ])
      ball(parent, ivory, s * 0.249, 0.748, 0.684, 0.037)
    }
    stroke(parent, '#70b69b', 0.019, [
      [0, 0.753, 0.391],
      [0, 0.724, 0.756],
      [0, 0.635, 1.086],
      [0, 0.504, 1.362],
    ])
  } else {
    ball(parent, honey, 0.765, -0.114, 1.245, 0.178, 0.166, 0.227).rotation.y = 0.62
  }
  if (i || alt) softBatch(parent, i === 1 && !alt)
}
function limb(parent: T.Group, i: Side, alt: boolean) {
  const arm = group(parent)
  sculpt(arm, honey, [0, 0, -0.031], [0.207, 0.202, 0.384], 0.914, (p) => {
    p.x *= 1 - 0.08 * p.z
  })
  for (let j = -1; j <= 1; j++)
    ball(arm, honey, j * 0.085, 0.008, 0.26 - 0.019 * Math.abs(j), 0.076, 0.115, 0.129)
  if (!i && alt) {
    sculpt(arm, '#8cd2b2', [0, 0, -0.179], [0.257, 0.253, 0.315], 0.856)
    for (let j = 0; j < 2; j++)
      ball(arm, '#a4dcc3', 0, 0, 0.022 + j * 0.063, 0.254 - j * 0.017, 0.25 - j * 0.017, 0.092)
  }
  if (i && !alt) {
    sculpt(arm, '#8fc9fb', [0, 0, -0.214], [0.26, 0.259, 0.229], 0.9)
    const pts: V[] = []
    for (let k = 0; k < 60; k++) {
      const a = (k * Math.PI) / 30,
        r = 0.233 + 0.015 * Math.cos(10 * a)
      pts.push([r * Math.cos(a), r * Math.sin(a), -0.066 + 0.017 * Math.cos(10 * a)])
    }
    line(arm, '#fff2dd', 0.03, pts, true)
  }
  softBatch(arm)
  return arm
}

export class Pig {
  root: T.Group
  head: T.Group
  body: T.Group
  features: ReturnType<typeof makeFeatures>
  hands: T.Group[] = []
  feet: T.Group[] = []
  outfits: T.Group[] = []
  constructor(
    parent: T.Group,
    readonly i: Side,
  ) {
    const root = (this.root = group(parent))
    this.body = group(root)
    const head = (this.head = group(root, 0, 0.667, -1.532))
    makeFace(head)
    this.features = makeFeatures(head, i)
    for (const s of [-1, 1]) {
      const foot = group(root, s * 0.423, -0.039, 1.547)
      sculpt(foot, honey, [0, 0, 0], [0.299, 0.295, 0.39], 0.872)
      const sole = pigment('#b77947')
      sculpt(foot, '#da9954', [0, 0.149, 0.249], [0.233, 0.174, 0.149], 0.996, undefined, (c, _x, y) =>
        c.lerp(sole, clamp(-y) * 0.7),
      ).rotation.x = 0.472
      softBatch(foot)
      this.feet.push(foot)
      this.hands.push(group(root))
    }
    for (const alt of [false, true]) {
      const adornment = makeOutfit(head, i, alt)
      const clothes = group(this.body)
      pajamas(clothes, i, alt)
      this.outfits.push(adornment)
      this.hands.forEach((h) => limb(h, i, alt))
    }
    this.dress(false)
  }
  dress(alt: boolean) {
    const idx = Number(alt)
    for (let j = 0; j < 2; j++) {
      this.outfits[j].visible = this.body.children[j].visible = j === idx
      for (const h of this.hands) h.children[j].visible = j === idx
    }
    this.root.scale.setScalar(alt ? (this.i ? 0.845 : 1.015) : 1)
  }
  update(game: Match, t: number, ready: boolean, reveal = 0) {
    const { i, root, head, body } = this,
      p = game.players[i],
      s = dir(i)
    const face = ready ? home(i, t, reveal) : p.acting.face
    const cold = p.cover < 0.39 || !!p.stun
    const breathe = nod(t, i, face.sleep)
    const shake = face.shiver * Math.sin(t * 36) * 0.021
    const roll = clamp((4.6 - p.roll) / 0.69)
    const fly = clamp((2.8 - p.fall) / 0.68),
      back = clamp(p.fall / 1.04)
    const out = fly * back
    const lift = Math.sin(fly * Math.PI) * 1.35 + Math.sin(back * Math.PI) * 0.72
    root.position.set(
      s * (1.43 + out * 3.34 + (p.holding ? 0.14 * p.force : 0) - snuggle(game)) + shake,
      2.16 + lift - out * 1.57,
      0,
    )
    root.rotation.z = s * (Math.sin(roll * Math.PI) * 1.36 + Math.PI * 2 * roll - fly * 6.283 - out * 0.71)
    body.scale.y = 1 + breathe
    const squeeze = 1 - (root.parent?.scale.x || 1)
    head.scale.y = 1 - squeeze * 0.46
    head.scale.x = 1 + squeeze * 0.5
    head.position.x = s * squeeze * 0.33
    head.position.y = 0.735 + breathe + face.rise
    head.rotation.set(
      -0.825 + face.pitch + breathe * 0.46,
      s * face.turn,
      s * face.tilt + shake + breathe * 0.51,
    )
    this.features.draw(face)
    for (const top of this.outfits) top.rotation.z = breathe * 0.38 + shake * 0.31 - p.force * s * 0.06
    this.hands.forEach((h, k) => {
      const d = k ? 1 : -1
      const x = d * (cold ? 0.477 : 0.812 - reveal * 0.16)
      const covered = Math.abs(root.position.x + x - game.center) < game.width + 0.1 && !cold
      h.position.set(
        x - s * 0.162 * face.strain + d * 0.24 * face.stretch,
        covered
          ? (1.212 / root.scale.y + breathe + 0.32 * face.stretch) * (1 - reveal) + 0.534 * reveal
          : 0.724,
        0.371 + 0.136 * face.strain + d * s * (0.038 + 0.023 * face.sleep) - 0.32 * face.stretch,
      )
      h.rotation.set(
        covered ? 0.12 - reveal * 0.45 - face.stretch * 0.81 : -0.36,
        -d * (cold ? 1.23 : 0.46 + reveal * 0.16),
        d * 0.2,
      )
      h.visible = !p.roll || roll < 0.5
      this.feet[k].rotation.x = cold ? Math.sin(t * 22 + k) * 0.53 : breathe * 1.6
    })
  }
}
