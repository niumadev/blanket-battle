import { mkdirSync } from 'node:fs'
mkdirSync('artifacts', { recursive: true })
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-webgl'] })
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    let callback,
      now = 0
    performance.now = () => now
    window.requestAnimationFrame = (fn) => {
      callback = fn
      return 1
    }
    window.step = (ms = 33) => {
      while (ms > 0) {
        const dt = Math.min(100, ms)
        now += dt
        callback(now)
        ms -= dt
      }
    }
    Math.random = () => 0.32
  })
  const step = (ms) => page.evaluate((n) => window.step(n), ms)
  const state = () => page.locator('body').getAttribute('data-screen')
  const text = (s) => page.locator(s).textContent()
  const click = (s) => page.locator(s).click({ force: true })
  await page.goto(process.env.URL || 'http://localhost:5173', { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await step()
  const swap = async (alt) => {
    await click('#outfit')
    await page.waitForFunction(
      (value) => document.querySelector('#outfit').getAttribute('aria-pressed') === value,
      String(alt),
      { polling: 50, timeout: 5000 },
    )
    await step(640)
    await page.screenshot({ path: 'artifacts/' + (alt ? 'night' : 'day') + '.png' })
  }
  await swap(true)
  await step(7900 + 2150) // Let the clothing reveal finish before the next yawn.
  await page.screenshot({ path: 'artifacts/night-yawn.png' })
  await step(1150)
  await page.screenshot({ path: 'artifacts/night-home.png' })
  await swap(false)
  await click('#info')
  assert.equal(await state(), 'help')
  await click('#resume')
  await step(100)
  assert.equal(await state(), 'match')
  await page.screenshot({ path: 'artifacts/play.png' })
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, x = 0, y = 0) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  await touch('touchStart', 97, 384)
  await touch('touchMove', 28, 385)
  await touch('touchEnd')
  await step(400)
  console.log('touch pull', await text('#p0'), await text('#p1'))
  assert.match(await text('#p1 header span'), /冷/)
  await touch('touchStart', 118, 315)
  await touch('touchMove', 178, 316)
  await touch('touchEnd')
  await step(790)
  assert.match(await text('#wrap'), /春卷/)
  await page.screenshot({ path: 'artifacts/wrap.png' })
  await click('#info')
  const time = await text('#clock')
  await step(500)
  assert.equal(await state(), 'pause')
  assert.equal(await text('#clock'), time)
  await page.screenshot({ path: 'artifacts/pause.png' })
  await click('#exit')
  await swap(true)
  await click('#go')
  for (const [name, ms] of [
    ['strain', 3290],
    ['shock', 380],
    ['glance', 500],
    ['tear', 740],
  ]) {
    await step(ms)
    await page.screenshot({ path: 'artifacts/light-' + name + '.png' })
  }
  assert.match(await text('#p0 header span'), /冷/)
  await step(47000)
  console.log('idle result', await text('#heading'))
  assert.equal(await state(), 'end')
  assert.match(await text('#heading'), /撸妹/)
  await page.screenshot({ path: 'artifacts/loss.png' })
  await click('#resume')
  await step(110)
  assert.equal(await state(), 'match')
  assert.equal(await text('#clock span'), '50')
  await page.mouse.move(99, 392)
  await page.mouse.down()
  await step(3600)
  console.log('defending', await text('#cue'))
  assert.match(await text('#cue'), /松手/)
  await page.screenshot({ path: 'artifacts/counter.png' })
  await page.mouse.up()
  await step(330)
  assert.match(await text('#events'), /弹飞/)
  await page.screenshot({ path: 'artifacts/flying.png' })
  await page.mouse.move(210, 462)
  await page.mouse.down()
  await page.mouse.move(80, 460)
  await page.mouse.up()
  await step(390)
  console.log('mouse pull', await text('#p0'), await text('#p1'))
  assert.match(await text('#p1 header span'), /冷/)
  for (let i = 0; i < 100 && (await state()) === 'match'; i++) {
    if (i % 6 === 0) {
      await page.mouse.move(236, 474)
      await page.mouse.down()
      await page.mouse.move(102, 474)
      await page.mouse.up()
    }
    await step(500)
  }
  console.log('active result', await text('#heading'), await text('#detail'))
  assert.match(await text('#heading'), /噜噜/)
  await click('#resume')
  assert.equal(await state(), 'match')
  await touch('touchStart', 120, 310)
  await step(1750)
  await touch('touchEnd')
  assert.match(await text('#cue'), /贴贴/)
  await step(18000)
  assert.match(await text('#heading'), /贴贴/)
  assert.deepEqual(errors, [])
  console.log('passed')
} finally {
  await browser.close()
}
