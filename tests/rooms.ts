import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { WebSocket } from 'ws'
import { attachRooms } from '../server/rooms'
import type { Message } from '../src/protocol'

const server = createServer()
attachRooms(server)
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const addr = server.address()
assert(addr && typeof addr === 'object')
const host = '127.0.0.1:' + addr.port
const sockets = new Set<WebSocket>()
function join(query: string) {
  const ws = new WebSocket('ws://' + host + '/play?' + query, { origin: 'http://' + host })
  sockets.add(ws)
  const messages: Message[] = []
  ws.on('message', (raw) => messages.push(JSON.parse(raw.toString())))
  let seq = 0
  return {
    ws,
    send: (type: string, side?: number) => ws.send(JSON.stringify({ type, side })),
    action: (kind: string, extras: object = {}) =>
      ws.send(JSON.stringify({ type: 'input', seq: ++seq, action: { kind, ...extras } })),
    async take<T extends Message['type']>(type: T) {
      const deadline = Date.now() + 6000
      while (Date.now() < deadline) {
        const i = messages.findIndex((m) => m.type === type)
        if (i !== -1) return messages.splice(0, i + 1)[i] as Extract<Message, { type: T }>
        await new Promise((resolve) => setTimeout(resolve, 5))
      }
      throw Error('Timeout waiting for ' + type)
    },
  }
}
try {
  const a = join('alt=1')
  const { id, seat } = await a.take('seat')
  assert.equal(seat, 0)
  a.send('pick', 1)
  assert.equal((await a.take('lobby')).hostSide, 1)
  const b = join('room=' + id)
  assert.deepEqual(await b.take('seat'), { type: 'seat', id, seat: 1, alt: true })
  assert.match((await join('room=' + id).take('closed')).reason, /已满/)
  assert.equal((await b.take('lobby')).hostSide, 1)
  b.send('pick', 1)
  assert.equal((await b.take('lobby')).hostSide, 1)
  b.send('swap', 0)
  assert.equal((await b.take('lobby')).swapBy, 1)
  a.send('swap', 1)
  assert.equal((await b.take('lobby')).hostSide, 0)
  a.send('ready', 1)
  assert.deepEqual((await b.take('lobby')).ready, [false, false])
  a.send('ready', 0)
  assert.deepEqual((await b.take('lobby')).ready, [true, false])
  b.send('ready', 1)
  for (const n of [3, 2, 1, 0]) assert.equal((await b.take('start')).countdown, n)
  a.send('pause')
  await b.take('pause')
  b.send('resume')
  b.action('wrap')
  a.send('resume')
  await b.take('resume')
  assert.equal((await b.take('frame')).players[1].roll, 0)
  b.action('grip')
  await b.take('frame')
  a.action('grip')
  a.action('drag', { distance: 1, speed: 8 })
  let f = await b.take('frame')
  while (f.tension < 0.5 && f.remaining > 48) f = await b.take('frame')
  assert.ok(f.tension >= 0.5)
  b.action('release', { voluntary: true })
  do {
    f = await b.take('frame')
  } while (!f.players[0].fall && f.remaining > 48)
  assert.equal(f.players[0].falls, 1)
  assert.equal(f.players[1].falls, 0)
  assert.ok(f.effects.some(([i, , effect]) => i === 0 && effect === 'snap'))
  a.ws.close()
  assert.match((await b.take('closed')).reason, /离开/)
  assert.match((await join('room=' + id).take('closed')).reason, /失效/)
  console.log('room capacity, ready, pause, guest counter and disconnect passed')
} finally {
  for (const ws of sockets) ws.terminate()
  server.close()
}
