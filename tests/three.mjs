import { mkdirSync } from 'node:fs'
mkdirSync('artifacts', { recursive: true })
import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--no-sandbox'] })
try {
  const p = await browser.newPage({ viewport: { width: 560, height: 790 } })
  p.on('pageerror', console.error)
  p.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text())
  })
  await p.route('**/models.html', (r) => r.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }))
  await p.goto('http://localhost:5173/models.html')
  await p.evaluate(async () => {
    const { World } = await import('/src/world.ts')
    const { Match } = await import('/src/game.ts')
    const w = new World(document.querySelector('canvas'))

    const game = new Match()
    w.renderer.setPixelRatio(1)
    window.frame = (n) => {
      w.dress(n === -2 || n === 4 || n === 6)
      if (n < 0) {
        const camera = w.camera
        const saved = camera.clone()
        Object.assign(camera, { left: -3.53, right: 3.53, top: 4.08, bottom: -0.075 })
        camera.updateProjectionMatrix()
        w.renderer.setSize(1100, 647)
        w.draw(game, 0, true)
        const data = w.renderer.domElement.toDataURL('image/png').split(',')[1]
        camera.copy(saved)
        w.renderer.setSize(560, 790)
        return data
      }
      if (n >= 7) {
        const m = new Match(() => 0.32)
        const t = [2.64, 3.28, 3.66, 4.18, 4.92, 5.4][n - 7]
        for (let j = 0; j < t * 90; j++) m.step(1 / 90)
        w.draw(m, t, false)
        return w.renderer.domElement.toDataURL('image/png').split(',')[1]
      }
      if (n >= 5) {
        w.draw(new Match(), 0, true, 1)
        return w.renderer.domElement.toDataURL('image/png').split(',')[1]
      }
      if (n === 4) {
        const test = new Match()
        test.center = -1.87
        for (let j = 0; j < 129; j++) test.step(1 / 90, false)
        w.draw(test, 1, false)
        return w.renderer.domElement.toDataURL('image/png').split(',')[1]
      }
      if (n === 1) {
        game.grip(1)
        game.drag(1, 1, 10)
      }
      if (n === 2) {
        game.release(1)
        game.wrap(0)
      }
      if (n === 3) game.push(1)
      for (let i = 0; i < (n === 3 ? 24 : 90); i++) game.step(1 / 90, false)
      w.draw(game, n, n === 0)
      return w.renderer.domElement.toDataURL('image/png').split(',')[1]
    }
  })
  for (const n of [-1, 7, 8, 9, 10, 11, 12, -2, 0, 1, 5, 6, 4, 2, 3]) {
    const data = await p.evaluate((n) => window.frame(n), n)
    await writeFile(
      n === -2
        ? 'artifacts/characters-alt.png'
        : n === -1
          ? 'artifacts/characters.png'
          : 'artifacts/three' + n + '.png',
      Buffer.from(data, 'base64'),
    )
  }
} finally {
  await browser.close()
}
