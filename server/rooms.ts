import { randomBytes } from 'node:crypto'
import type { Server } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'
import { Arena, tickMs } from '../src/arena'
import type { Side } from '../src/game'
import {
  encode,
  sideFor,
  type Command,
  type Message,
  type LinkControl,
  type LinkNotice,
  type Mode,
} from '../src/protocol'

function send(ws: WebSocket, msg: Message | LinkNotice | string) {
  if (ws.bufferedAmount > 256 * 1024) return ws.terminate()
  if (ws.readyState === WebSocket.OPEN) ws.send(typeof msg === 'string' ? msg : encode(msg))
}

class Room {
  readonly id = randomBytes(12).toString('hex')
  readonly peers: WebSocket[] = []
  readonly ready = [false, false]
  private hostSide: Side | null = null
  private swapBy: Side | null = null
  private connected = [false, false]
  private signals = [0, 0]
  private mode: Mode = 'server'
  private epoch = 0
  private engine?: Arena
  private phase: 'lobby' | 'countdown' | 'playing' | 'end' = 'lobby'
  private paused: Side | null = null
  private awaitingFreeze = false
  private resumeRequested = false
  private countdown = 0
  private last = 0
  activity = Date.now()
  constructor(
    readonly alt: boolean,
    public rtc: boolean,
  ) {}

  broadcast(msg: Message | LinkNotice) {
    const data = encode(msg)
    for (const peer of this.peers) send(peer, data)
  }
  lobby() {
    this.broadcast({
      type: 'lobby',
      paired: this.peers.length === 2,
      ready: this.ready,
      hostSide: this.hostSide,
      swapBy: this.swapBy,
    })
  }
  private start() {
    this.broadcast({
      type: 'start',
      hostSide: this.hostSide!,
      countdown: this.countdown,
      epoch: this.epoch,
      mode: this.mode,
    })
  }
  private resume() {
    this.paused = null
    this.resumeRequested = false
    this.last = performance.now()
    this.broadcast({ type: 'resume', epoch: ++this.epoch })
  }
  control(i: Side, msg: Command | LinkControl) {
    const choosing = this.phase === 'lobby' || this.phase === 'end'
    if (choosing && msg.type === 'pick') {
      if (msg.side !== 0 && msg.side !== 1) return
      // Simultaneous picks cannot overwrite an existing assignment.
      if (this.hostSide === null || this.peers.length === 1) {
        this.hostSide = sideFor(msg.side, i)
        this.activity = Date.now()
      }
      return this.lobby()
    }
    if (this.peers.length !== 2) return
    if (choosing && this.hostSide !== null) {
      if (msg.type === 'swap' && msg.side === sideFor(this.hostSide, i)) {
        if (this.swapBy === null) this.swapBy = i
        else if (this.swapBy !== i) {
          this.hostSide = this.hostSide === 0 ? 1 : 0
          this.swapBy = null
        }
        this.ready.fill(false)
        this.activity = Date.now()
        return this.lobby()
      }
      if (msg.type === 'keep' && this.swapBy !== null) {
        this.swapBy = null
        return this.lobby()
      }
      if (msg.type === 'unready') {
        this.ready[i] = false
        return this.lobby()
      }
    }
    const other = this.peers[1 - i]
    switch (msg.type) {
      case 'signal':
        if (this.rtc && ++this.signals[i] <= 64) send(other, { type: 'signal', data: msg.data })
        return
      case 'connected':
        if (this.rtc && this.phase === 'countdown') this.connected[i] = true
        return
      case 'fallback':
        if (!this.rtc) return
        this.rtc = false
        if (this.mode === 'direct') this.mode = 'relay'
        this.broadcast({ type: 'fallback', mode: this.mode })
        return
      case 'relay': {
        const packet = msg.data
        if (this.mode !== 'relay' || packet?.epoch !== this.epoch) return
        if (
          packet.type === 'ping' ||
          packet.type === 'pong' ||
          (this.phase === 'playing' && this.paused === null && packet.type === (i ? 'input' : 'frame'))
        )
          send(other, { type: 'relay', data: packet })
        return
      }
      case 'freeze':
      case 'finish': {
        if (
          i !== 0 ||
          this.epoch !== msg.epoch ||
          this.mode === 'server' ||
          this.phase !== 'playing' ||
          msg.data?.type !== 'frame'
        )
          return
        if (msg.type === 'finish') {
          if (msg.data.result === null) return
          this.phase = 'end'
          this.paused = null
          this.activity = Date.now()
        } else if (this.paused === null || msg.data.result !== null) return
        this.awaitingFreeze = false
        this.broadcast({ type: msg.type, epoch: this.epoch, data: msg.data })
        if (msg.type === 'freeze' && this.resumeRequested) this.resume()
        return
      }
    }
    if (msg.type === 'ready' && choosing) {
      if (this.hostSide === null || this.swapBy !== null || msg.side !== sideFor(this.hostSide, i))
        return this.lobby()
      if (this.ready[i]) return
      this.activity = Date.now()
      this.ready[i] = true
      if (!this.ready.every(Boolean)) return this.lobby()
      this.ready.fill(false)
      this.epoch++
      this.resumeRequested = false
      this.engine = undefined
      this.phase = 'countdown'
      this.countdown = 3
      this.last = performance.now()
      if (!this.rtc) this.mode = 'server'
      this.start()
      if (this.rtc && this.mode === 'server') this.broadcast({ type: 'negotiate' })
      return
    }
    if (this.phase === 'lobby' || this.phase === 'end') return
    if (this.paused !== null) {
      if (msg.type === 'resume' && this.paused === i) {
        // A fast resume must not overtake the host's pause snapshot or terminal score.
        if (this.awaitingFreeze) this.resumeRequested = true
        else this.resume()
      }
      return
    }
    if (msg.type === 'pause') {
      this.paused = i
      this.awaitingFreeze = this.phase === 'playing' && this.mode !== 'server'
      if (this.engine) this.broadcast(this.engine.freeze())
      this.broadcast({ type: 'pause', seat: i })
    } else if (this.phase === 'playing' && msg.type === 'input')
      this.engine?.input(sideFor(this.hostSide!, i), msg)
  }
  advance(now: number) {
    if (this.paused !== null || this.phase === 'lobby' || this.phase === 'end') return
    if (this.phase === 'playing' && !this.engine) return
    this.activity = Date.now()
    if (this.phase === 'countdown') {
      // Preserve the existing wall-clock countdown, even on a busy event loop.
      return this.count(now)
    }
    this.last = Math.max(this.last, now - 250)
    while (now - this.last >= tickMs && this.engine) {
      this.last += tickMs
      if (this.engine.step()) this.broadcast(this.engine.frame())
      if (this.engine.game.result !== null) {
        this.phase = 'end'
        break
      }
    }
  }
  private count(now: number) {
    if (now - this.last < 1000) return
    this.last += 1000
    this.countdown--
    if (this.countdown === 0) {
      this.phase = 'playing'
      // Only one authority per round. A broken peer link changes transport, never the clock.
      if (this.rtc && this.connected.every(Boolean)) this.mode = 'direct'
      else {
        this.rtc = false
        this.mode = 'server'
        this.engine = new Arena()
      }
    }
    this.start()
  }
}
export function attachRooms(server: Server) {
  const rooms = new Map<string, Room>()
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16384 })
  const waitingPong = new Set<WebSocket>()
  function close(room: Room, reason: string) {
    if (!rooms.delete(room.id)) return
    room.broadcast({ type: 'closed', reason })
    for (const peer of room.peers) peer.close()
  }
  server.on('upgrade', (req, socket, head) => {
    if (req.url?.split('?')[0] !== '/play') return
    const host = req.headers.host
    if (!host || !['http://' + host, 'https://' + host].includes(req.headers.origin ?? ''))
      return socket.destroy()
    const params = new URLSearchParams(req.url.split('?')[1])
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.on('error', () => ws.terminate())
      function reject(reason: string) {
        send(ws, { type: 'closed', reason })
        ws.close()
      }
      if (wss.clients.size > 128) return reject('服务器忙，请稍后再试。')
      const id = params.get('room')
      const seat = id === null ? 0 : 1
      const room =
        id === null ? new Room(params.get('alt') === '1', params.get('rtc') === '1') : rooms.get(id)
      if (!room) return reject('邀请已失效，请好友重新建房。')
      if (room.peers.length >= 2) return reject('房间已满，只能两只水豚一起睡。')
      if (params.get('rtc') !== '1') room.rtc = false
      rooms.set(room.id, room)
      room.peers.push(ws)
      room.activity = Date.now()
      send(ws, { type: 'seat', id: room.id, seat, alt: room.alt })
      if (seat === 1) room.lobby()
      ws.on('pong', () => waitingPong.delete(ws))
      ws.on('close', () => {
        waitingPong.delete(ws)
        close(room, '好友离开了房间，本次邀请已失效。')
      })
      let credits = 150,
        last = performance.now()
      ws.on('message', (raw, binary) => {
        const now = performance.now()
        credits = Math.min(150, credits + (now - last) * 0.12) - 1
        last = now
        if (binary || credits < 0) return ws.close(1008)
        if (!rooms.has(room.id)) return
        let msg: Command | LinkControl
        try {
          msg = JSON.parse(raw.toString())
        } catch {
          return
        }
        if (!msg || typeof msg.type !== 'string') return
        if (msg.type === 'ping' && Number.isFinite(msg.at)) return send(ws, { type: 'pong', at: msg.at })
        room.advance(now)
        room.control(seat, msg)
      })
    })
  })
  const sim = setInterval(() => {
    const now = performance.now()
    for (const room of rooms.values()) room.advance(now)
  }, 1000 / 90)
  const heartbeat = setInterval(() => {
    for (const room of rooms.values()) {
      if (Date.now() - room.activity > 15 * 60 * 1000) {
        close(room, '房间闲置超过 15 分钟，请重新建房。')
        continue
      }
      for (const ws of room.peers) {
        if (waitingPong.has(ws)) ws.terminate()
        else if (ws.readyState === WebSocket.OPEN) {
          waitingPong.add(ws)
          ws.ping()
        }
      }
    }
  }, 10000)
  sim.unref()
  heartbeat.unref()
  server.once('close', () => {
    clearInterval(sim)
    clearInterval(heartbeat)
    for (const ws of wss.clients) ws.terminate()
    wss.close()
  })
}
