// Bake the same 3D scene for browsers without accelerated WebGL.
import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--no-sandbox'] })
try {
  const p = await browser.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await p.route('**/bake.html', (r) => r.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }))
  await p.goto('http://localhost:5173/bake.html')
  await p.evaluate(async () => {
    const { World } = await import('/src/world.ts')
    const { Match } = await import('/src/game.ts')
    const w = new World(document.querySelector('canvas'), true)
    const game = new Match()
    const { renderer, scene, camera, actors, mattress, pigs, cloth } = w
    actors.scale.x = 1
    w.draw(game, 0, true)
    renderer.setPixelRatio(1)
    window.bake = (asset) => {
      const name = asset.replace(/^night-/, '')
      const arms = name === 'arms' || name === 'cold' || name === 'show'
      w.dress(asset.startsWith('night-'))
      for (const [i, pig] of pigs.entries()) {
        game.players[i].cover = name === 'cold' ? 0 : 0.85
        pig.update(game, 0, true, name === 'show' ? 1 : 0)
      }
      const bg = name === 'room'
      const height = bg ? 16 : 7,
        width = bg ? 34 : 6.4,
        scale = bg ? 86 : 144
      renderer.setSize(width * scale, height * scale)
      Object.assign(camera, { left: -width / 2, right: width / 2, top: bg ? 8 : 4.5, bottom: bg ? -8 : -2.5 })
      camera.updateProjectionMatrix()
      scene.children.find((o) => o.isGroup && o !== actors).visible = bg
      if (!bg) scene.background = null
      mattress.visible = bg
      cloth.cloth.visible = name === 'blanket'
      cloth.shade.visible = false
      for (const grip of cloth.grips) grip.visible = name === 'blanket'
      for (const pig of pigs) {
        pig.root.visible = !bg && name !== 'blanket'
        pig.head.visible = name === 'head'
        pig.features.root.visible = false
        pig.body.visible = name === 'body'
        pig.feet.forEach((f) => (f.visible = name === 'body'))
        pig.hands.forEach((h) => (h.visible = arms))
        pig.head.rotation.set(-0.825, 0, 0)
        pig.head.position.y = 0.735
      }
      renderer.render(scene, camera)
      return renderer.domElement.toDataURL('image/webp', 0.95).split(',')[1]
    }
  })
  const layers = ['head', 'body', 'arms', 'cold', 'show']
  const assets = ['room', 'blanket', ...layers, ...layers.map((n) => 'night-' + n)]
  for (const name of assets) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue
    const data = await p.evaluate((n) => window.bake(n), name)
    if (errors.length) throw new Error(errors.join('\n'))
    await writeFile('public/art/' + name + '.webp', Buffer.from(data, 'base64'))
    console.log(name, data.length)
  }
} finally {
  await browser.close()
}
