import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const app = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
await app.listen()
const url = app.resolvedUrls.local[0]
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const errors = []
async function player(id, kind) {
  const p = await browser.newPage()
  p.setDefaultTimeout(10000)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(url + 'README.md')
  await p.evaluate(
    async ({ id, kind }) => {
      const { Online } = await import('/src/online.ts')
      if (kind === 'unsupported') window.RTCPeerConnection = undefined
      if (kind === 'timeout') RTCPeerConnection.prototype.setLocalDescription = () => new Promise(() => {})
      window.events = []
      window.counts = { wsInput: 0, wsFrame: 0, rtc: 0 }
      const send = WebSocket.prototype.send
      WebSocket.prototype.send = function (data) {
        if (JSON.parse(data).type === 'input') counts.wsInput++
        return send.call(this, data)
      }
      const rtc = RTCDataChannel.prototype.send
      RTCDataChannel.prototype.send = function (data) {
        if (['input', 'frame'].includes(JSON.parse(data).type)) counts.rtc++
        return rtc.call(this, data)
      }
      window.net = new Online(id, false, (msg) => {
        if (msg.type === 'frame') window.current = msg
        else events.push(msg)
        if (msg.type === 'seat') window.roomId = msg.id
      })
      net.ws.addEventListener('message', (e) => {
        if (JSON.parse(e.data).type === 'frame') counts.wsFrame++
      })
      window.pull = () => {
        net.input({ kind: 'grip' })
        net.input({ kind: 'drag', distance: 1.5, speed: 8 })
        net.input({ kind: 'release', voluntary: true })
      }
    },
    { id, kind },
  )
  await p.waitForFunction(() => window.roomId)
  return p
}
async function check(kind) {
  const a = await player(null)
  const b = await player(await a.evaluate(() => roomId), kind)
  const both = (f, arg) => Promise.all([a, b].map((p) => p.waitForFunction(f, arg)))
  const cmd = (p, type) => p.evaluate((type) => net.send({ type, side: net.side }), type)
  const start = async () => {
    await cmd(a, 'ready')
    await cmd(b, 'ready')
    await both(() => net.playing && window.current?.result === null)
  }
  const finish = async () => {
    await a.evaluate(() => {
      net.arena.game.remaining = 0.12
    })
    await both(() => !net.playing && current.result !== null)
    assert.deepEqual(await a.evaluate(() => current), await b.evaluate(() => current))
  }
  await b.evaluate(() => net.send({ type: 'pick', side: 0 }))
  await a.waitForFunction(() => net.side === 1)
  await b.waitForFunction(() => net.side === 0)
  await start()
  const mode = kind === 'direct' ? 'direct' : 'server'
  console.log(kind, 'started', await a.evaluate(() => net.mode), await b.evaluate(() => net.mode))
  await both((m) => net.mode === m && net.ping > 0, mode)
  await b.evaluate(() => pull())
  await both(() => current.players[0].steals === 1 && current.center < -1)
  const paths = await Promise.all([a, b].map((p) => p.evaluate(() => ({ ...counts, ping: net.ping }))))
  console.log(kind, paths)
  if (mode === 'direct') {
    for (const path of paths) assert.ok(path.rtc > 0 && !path.wsFrame && !path.wsInput)
    await cmd(b, 'pause')
    await both(() => net.paused)
    await both(() => events.some((e) => e.type === 'pause'))
    await b.waitForTimeout(250)
    assert.deepEqual(await a.evaluate(() => current), await b.evaluate(() => current))
    await cmd(b, 'resume')
    await both(() => !net.paused)
    await finish()
    await start()
    await both(() => net.mode === 'direct')
    // Drop a release in flight. The relay must replay it once, without resetting the clock.
    await b.evaluate(() => {
      const channel = net.peer.channel
      const send = channel.send.bind(channel)
      channel.send = (data) => {
        if (JSON.parse(data).action?.kind === 'release') channel.close()
        else send(data)
      }
      pull()
    })
    await both(() => net.mode === 'relay' && current.players[0].steals === 1 && !current.players[0].holding)
    await a.evaluate(() => net.input({ kind: 'wrap' }))
    await both(() => current.players[1].roll > 0)
    await finish()
    await start()
    await both(() => net.mode === 'server')
    await b.evaluate(() => pull())
    await both(() => current.players[0].steals === 1)
    console.log('direct rematch, live relay, input recovery and server rematch passed')
  } else assert.ok(paths[1].wsInput > 0 && paths[1].wsFrame > 0)
  await a.evaluate(() => net.close())
  await b.waitForFunction(() => events.some((e) => e.type === 'closed'))
  await Promise.all([a.close(), b.close()])
}
try {
  for (const kind of ['direct', 'unsupported', 'timeout']) await check(kind)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await app.close()
}
