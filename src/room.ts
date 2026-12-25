import * as T from 'three'
import { add, ball, batch, box, cylinder, flat, glow, group, line, shadow, texture, type V } from './shapes'

const oak = '#b76540',
  light = '#f3a45e',
  trim = '#8a4439',
  cream = '#fff0cf'
export function room(scene: T.Scene) {
  const r = group(scene)
  const wall = '#454477'
  box(r, wall, 0, 3, -5.22, 45, 11, 0.28, 0)
  for (let i = -18; i <= 18; i++) box(r, '#514d83', i * 0.96, 3, -5.06, 0.052, 10, 0.06, 0)
  for (const y of [0.3, 1.92]) box(r, '#70629a', 0, y, -5, 40, 0.2, 0.17, 0.04)
  for (let i = 0; i < 20; i++) {
    const z = -4.61 + i * 0.88
    for (let j = -3; j <= 3; j++)
      box(
        r,
        ['#694068', '#583763', '#71446a', '#613965'][(i * 5 + j + 3) % 4],
        j * 7 + (i % 3) * 2 - 2,
        -0.16,
        z,
        6.99,
        0.3,
        0.875,
        0.035,
      )
  }
  for (const [a, b, c, y] of [
    [8, 6, '#40395f', 0],
    [7.88, 5.88, '#8276a8', 0.035],
    [7.72, 5.72, '#655b92', 0.055],
    [7.35, 5.35, '#9686b6', 0.07],
    [7.28, 5.28, '#736599', 0.082],
  ] as const)
    ball(r, c, 0, y, 1.3, a, 0.035, b)
  shadow(r, 0, 0.123, 0.15, 12, 12, 0.84)
  const win = group(r, 4.35, 3.4, -4.89)
  box(win, '#84669a', 0, 0, 0, 5.7, 4.5, 0.3, 0.15)
  box(win, flat('#19285c'), 0, 0, 0.16, 5.32, 4.09, 0.08, 0)
  const star = flat('#fff5bb')
  for (let i = 0; i < 38; i++) {
    const x = Math.sin(i * 3.7) * 2.51,
      y = Math.cos(i * 9.97) * 1.95
    ball(win, star, x, y, 0.22, 0.018 + (i % 4) * 0.009)
  }
  ball(win, flat('#ffecab'), 0.94, 0.38, 0.24, 0.56, 0.56, 0.018)
  ball(win, flat('#19285c'), 1.14, 0.55, 0.26, 0.49, 0.49, 0.02)
  glow(win, 1, 0.44, 0.3, 2.4, '#ffdfab', 0.23)
  for (const x of [-0.04, -2.68, 2.68]) box(win, '#7972aa', x, 0, 0.27, 0.16, 4.24, 0.2, 0.04)
  box(win, '#7972aa', 0, -0.73, 0.27, 5.5, 0.16, 0.19, 0.04)
  box(win, '#9e82ad', 0, -2.05, 0.4, 5.98, 0.23, 0.67)
  for (const d of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = d * (2.25 + 0.22 * i)
      const curtain = ball(win, i % 2 ? '#464891' : '#615ca6', x, 0.72, 0.55 + i * 0.032, 0.36, 2.54, 0.29)
      curtain.rotation.z = d * 0.23
      ball(win, '#575699', d * (2.48 + i * 0.17), -1.69, 0.61, 0.31, 0.94, 0.33).rotation.z = -d * 0.13
    }
    ball(win, '#f6b24f', 2.78 * d, -1, 0.65, 0.57, 0.2, 0.37)
  }
  // Framed miniature landscape and a garland of warm fairy lights.
  const frame = group(r, -5.18, 3.35, -4.74)
  frame.rotation.z = 0.07
  box(frame, oak, 0, 0, 0, 2.42, 2.14, 0.17)
  box(frame, cream, 0, 0, 0.08, 2.18, 1.92, 0.11)
  box(frame, '#dd99a0', 0, 0, 0.15, 1.87, 1.64, 0.06)
  ball(frame, '#ffda72', 0.41, 0.24, 0.21, 0.33, 0.33, 0.05)
  ball(frame, '#8c7299', -0.29, -0.42, 0.23, 0.65, 0.4, 0.06)
  ball(frame, '#695c8c', 0.32, -0.56, 0.25, 0.62, 0.26, 0.06)
  const cord: V[] = []
  for (let i = -18; i <= 18; i++) {
    const x = i * 0.69,
      y = 4.45 - 0.93 * Math.cos((x + 1) * 0.85)
    cord.push([x, x > 2 && x < 7 ? 5.98 : y, -4.3])
    if (x > 2 && x < 7) continue
    ball(r, flat(i % 2 ? '#ffce62' : '#fff4a5'), x, y - 0.12, -4.27, 0.09, 0.133, 0.09)
    glow(r, x, y - 0.13, -4.21, 0.65, '#ffac43', 0.53)
  }
  line(r, '#35274c', 0.026, cord)
  for (const s of [-1, 1]) {
    const table = group(r, s * 4.96, 0, -2.55)
    shadow(table, 0, 0.13, 0, 4.45, 4)
    box(table, '#884744', 0, 0.96, 0, 2.15, 1.65, 2.04, 0.16)
    box(table, '#bb694a', 0, 1.31, 1.02, 1.93, 0.67, 0.09)
    box(table, '#ae5943', 0, 0.61, 1.02, 1.93, 0.6, 0.09)
    for (const y of [0.62, 1.32]) ball(table, light, 0, y, 1.17, 0.16, 0.14, 0.12)
    box(table, '#da8351', 0, 1.86, 0, 2.43, 0.31, 2.25, 0.13)
    box(table, '#e79457', 0, 1.994, 0, 2.32, 0.09, 2.14, 0.045)
    if (s === -1) {
      shadow(table, 0, 2.05, -0.19, 1.72, 1.5)
      cylinder(table, '#fbac49', 0, 2.16, -0.21, 0.41, 0.56, 0.23)
      ball(table, '#fc9647', 0, 2.43, -0.21, 0.38, 0.4, 0.38)
      cylinder(table, light, 0, 2.71, -0.21, 0.09, 0.09, 0.52)
      const shade = new T.MeshBasicMaterial({
        map: texture(32, 128, (c) => {
          const g = c.createLinearGradient(0, 0, 0, 128)
          g.addColorStop(0, '#ffb343')
          g.addColorStop(0.65, '#ffe890')
          g.addColorStop(1, '#fff2b5')
          c.fillStyle = g
          c.fillRect(0, 0, 32, 128)
        }),
      })
      cylinder(table, shade, 0, 3.25, -0.21, 0.52, 0.83, 1.05)
      cylinder(table, flat('#fff3b4'), 0, 3.78, -0.21, 0.54, 0.54, 0.067)
      cylinder(table, flat('#ffca57'), 0, 2.75, -0.21, 0.84, 0.84, 0.071)
      line(table, oak, 0.015, [
        [0.53, 3, -0.21],
        [0.53, 2.29, -0.21],
      ])
      ball(table, '#ffe26f', 0.53, 2.27, -0.21, 0.065)
      glow(table, 0, 3.32, 0.27, 4.7, '#ff933d', 0.36)
      add(table, new T.PointLight('#ff9138', 9, 8, 1.35), 0, 3.23, 0.56)
      glow(table, 0, 3.18, 0, 2.95, '#ffbf54', 0.3)
    } else {
      for (let i = 0; i < 2; i++) {
        const b = group(table, 0.49, 2.14 + i * 0.23, -0.37)
        b.rotation.y = 0.15 + i * 0.22
        box(b, i ? '#80bdab' : '#b45860', 0, 0, 0, 1.07, 0.21, 1.18, 0.05)
        box(b, cream, 0, 0, 0.016, 1.03, 0.12, 1.19, 0.016)
      }
      const clock = group(table, -0.38, 2.71, 0.37)
      clock.rotation.x = -0.53
      clock.rotation.y = -0.18
      ball(clock, '#ee6850', 0, 0, 0, 0.66, 0.66, 0.32)
      ball(clock, cream, 0, 0, 0.14, 0.574, 0.574, 0.23)
      for (let i = 0; i < 12; i++)
        ball(
          clock,
          trim,
          0.451 * Math.sin((i * Math.PI) / 6),
          0.451 * Math.cos((i * Math.PI) / 6),
          0.292,
          0.03,
        )
      line(clock, trim, 0.038, [
        [-0.25, 0.12, 0.38],
        [0, 0, 0.4],
        [0.16, 0.31, 0.38],
      ])
      ball(clock, '#d85245', 0, 0, 0.4, 0.068)
      for (const d of [-1, 1]) {
        ball(clock, '#e7534b', d * 0.48, 0.52, 0, 0.33, 0.2, 0.26).rotation.z = -d * 0.68
        ball(clock, trim, d * 0.37, -0.51, 0, 0.1, 0.21, 0.13).rotation.z = d * 0.53
      }
    }
    const plant = group(r, s * 7.83, 0, -3.26)
    shadow(plant, 0, 0.04, 0, 3.4, 3.1)
    cylinder(plant, '#b56b61', 0, 0.68, 0, 0.8, 0.63, 1.27)
    cylinder(plant, '#ffac7b', 0, 1.32, 0, 0.89, 0.89, 0.21)
    cylinder(plant, '#6e433e', 0, 1.43, 0, 0.78, 0.78, 0.03)
    for (let i = 0; i < 11; i++) {
      const leaf = group(plant, 0, 1.18, 0)
      leaf.rotation.y = i * 2.4
      leaf.rotation.z = 0.22 + i * 0.111
      ball(leaf, ['#559983', '#357475', '#7fac85'][i % 3], 0, 1.2, 0, 0.45, 1.39, 0.27)
    }
  }
  for (const x of [4.35, 5.48]) {
    const shoe = group(r, x, 0.16, 2.43 + (x - 5) * 0.37)
    shoe.rotation.y = -0.51
    shadow(shoe, 0, 0, 0, 1.6, 2.6)
    ball(shoe, '#db795c', 0, 0.1, 0, 0.5, 0.14, 1.02)
    ball(shoe, '#ffc28d', 0, 0.18, 0, 0.46, 0.13, 0.94)
    ball(shoe, '#ff8863', 0, 0.35, -0.34, 0.51, 0.36, 0.63)
    for (const side of [-1, 1]) ball(shoe, cream, 0.15 * side, 0.66, -0.36, 0.11, 0.12, 0.23)
  }
  batch(r)
}
export function bed(scene: T.Object3D) {
  const b = group(scene)
  for (const s of [-1, 1])
    for (const d of [-1, 1]) {
      box(b, trim, s * 3.25, 0.38, d * 3.49, 0.52, 0.8, 0.52, 0.12)
      box(b, oak, s * 3.39, d < 0 ? 1.76 : 0.72, d * 3.78, 0.51, d < 0 ? 3.28 : 1.18, 0.57, 0.18)
      ball(b, light, s * 3.39, d < 0 ? 3.37 : 1.29, d * 3.78, 0.29, 0.23, 0.29)
    }
  box(b, trim, 0, 0.6, 0, 7.32, 0.62, 7.79, 0.26)
  box(b, oak, 0, 0.74, 0, 7.38, 0.35, 7.86, 0.16)
  box(b, oak, 0, 1.84, -3.86, 6.86, 2.51, 0.46, 0.21)
  for (let i = -4; i <= 4; i++) box(b, '#ce7849', i * 0.696, 2.08, -3.673, 0.683, 1.95, 0.16, 0.079)
  box(b, '#ee9856', 0, 3.09, -3.84, 6.82, 0.37, 0.56, 0.17)
  box(b, '#ffc077', 0, 3.11, -3.55, 6.4, 0.065, 0.035, 0.017)
  box(b, '#ffdfb6', 0, 1.075, 0, 7.14, 0.71, 7.65, 0.35)
  box(b, '#fff2da', 0, 1.24, 0, 7.08, 0.53, 7.55, 0.26)
  for (const s of [-1, 1]) {
    const pillow = group(b, s * 1.58, 1.68, -2.01)
    pillow.rotation.y = -s * 0.075
    pillow.rotation.x = 0.13
    shadow(pillow, 0, -0.15, 0, 4.56, 4.48)
    box(pillow, '#ffcd95', 0, 0.12, 0, 3.18, 0.7, 2.82, 0.34)
    box(pillow, cream, 0, 0.18, 0, 3.14, 0.76, 2.8, 0.37)
    ball(pillow, '#fff0d4', 0, 0.4, 0, 1.46, 0.27, 1.27)
    shadow(pillow, 0, 0.676, 0.29, 3.62, 3.38, 0.43)
    shadow(b, s * 1.49, 1.51, 0.7, 3.96, 6.9, 0.54)
  }
  batch(b)
  return b
}
