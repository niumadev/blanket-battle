// Measure application latency including game ticks and browser scheduling.
// Both pages run on this machine. This does not model a particular mobile network.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: ['--disable-webgl', '--no-sandbox'] })
const url = process.env.URL || 'http://localhost:5173/'
async function player(url, direct) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await p.addInitScript((direct) => {
    if (!direct) window.RTCPeerConnection = undefined
    const inputs = new Map()
    window.samples = []
    const socket = direct ? RTCDataChannel : WebSocket
    const send = socket.prototype.send
    const seen = new WeakSet()
    socket.prototype.send = function (data) {
      if (!seen.has(this)) {
        seen.add(this)
        this.addEventListener('message', (e) => {
          const msg = JSON.parse(e.data)
          if (msg.type === 'frame') {
            for (const [seq, start] of inputs)
              if (seq <= msg.ack[1]) {
                samples.push(performance.now() - start)
                inputs.delete(seq)
              }
          }
        })
      }
      const msg = JSON.parse(data)
      if (msg.type === 'input' && msg.action.kind === 'grip') inputs.set(msg.seq, performance.now())
      return send.call(this, data)
    }
  }, direct)
  await p.goto(url, { waitUntil: 'networkidle' })
  return p
}
async function measure(direct) {
  const a = await player(url, direct)
  await a.locator('#online').click()
  await a.locator('#link').waitFor()
  await a.locator('#pick0').click()
  await a.locator('#pick0[aria-pressed=true]').waitFor()
  const b = await player(await a.locator('#link').inputValue(), direct)
  for (const p of [a, b]) await p.locator('#resume').filter({ hasText: '我准备好了' }).click()
  await b.locator('body[data-screen=match]').waitFor({ state: 'attached' })
  await b.locator('#countdown').waitFor({ state: 'hidden' })
  await b.waitForTimeout(600)
  const mode = await b.getAttribute('#latency', 'data-mode')
  assert.equal(mode, direct ? 'direct' : 'server')
  for (let i = 0; i < 20; i++) {
    await b.mouse.click(255, 415)
    await b.waitForTimeout(215)
  }
  await b.waitForFunction(() => samples.length === 20, undefined, { timeout: 5000 })
  const sorted = await b.evaluate(() => samples.sort((a, b) => a - b))
  console.log(mode, 'guest press to acknowledgement (ms)', {
    samples: sorted.length,
    median: Math.round((sorted[9] + sorted[10]) / 2),
    p90: Math.round(sorted[17]),
  })
  await Promise.all([a.close(), b.close()])
}
try {
  await measure(false)
  await measure(true)
} finally {
  await browser.close()
}
