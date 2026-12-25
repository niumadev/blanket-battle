import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('artifacts', { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--no-sandbox'] })
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await p.addInitScript(() => {
    // Force the real WebGL path in software-only CI, then render one frame per state.
    const get = WebGL2RenderingContext.prototype.getExtension
    WebGL2RenderingContext.prototype.getExtension = function (name) {
      return name === 'WEBGL_debug_renderer_info' ? null : get.call(this, name)
    }
    Math.random = () => 0.32
    let now = 0,
      frame
    performance.now = () => now
    window.requestAnimationFrame = (cb) => {
      frame = cb
      return 1
    }
    window.step = (ms) => frame((now += ms))
  })
  await p.goto(process.env.URL || 'http://localhost:5173', { waitUntil: 'networkidle', timeout: 60000 })
  await p.evaluate(() => document.fonts.ready)
  assert.ok(await p.evaluate(() => !!document.querySelector('canvas').getContext('webgl2')))
  for (const [name, button] of [
    ['home', null],
    ['night', '#outfit'],
    ['day', '#outfit'],
    ['play', '#go'],
  ]) {
    if (button) await p.locator(button).tap({ force: true })
    await p.evaluate(() => window.step(545))
    await p.screenshot({ path: 'artifacts/gl-' + name + '.png' })
    if (button === '#outfit')
      assert.equal(await p.locator('#outfit').getAttribute('aria-pressed'), String(name === 'night'))
  }
  assert.equal(await p.locator('body').getAttribute('data-screen'), 'match')
  await p.evaluate(() => {
    window.step(1000)
    window.step(1000)
  })
  for (const [name, ms] of [
    ['strain', 740],
    ['shock', 380],
    ['glance', 510],
    ['tear', 750],
  ]) {
    await p.evaluate((delta) => window.step(delta), ms)
    await p.screenshot({ path: 'artifacts/gl-' + name + '.png' })
  }
  assert.match(await p.locator('#p0 header span').textContent(), /冷/)
  assert.deepEqual(errors, [])
  console.log('mobile WebGL screenshots and swap passed')
} finally {
  await browser.close()
}
