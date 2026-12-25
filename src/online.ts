import { clamp, dir, type Match, type Side } from './game'
import { Arena, tickMs } from './arena'
import { Peer } from './peer'
import {
  validFrame,
  sideFor,
  type Action,
  type Command,
  type Frame,
  type Message,
  type Mode,
  type LinkControl,
  type LinkNotice,
  type Input,
  type Packet,
} from './protocol'

type Notice = Exclude<Message, { type: 'pong' }> | { type: 'latency'; mode: Mode | 'connecting'; ms: number }
export class Online {
  seat: Side = 0
  side: Side = 0
  private ws?: WebSocket
  private last = performance.now()
  private timer: number
  private joined = false
  private ping = 0
  private seq = 0
  private pending: Input[] = []
  private target = 0
  private drag?: Extract<Action, { kind: 'drag' }>
  private flushTimer?: number
  private peer?: Peer
  private mode: Mode = 'server'
  private epoch = 0
  private playing = false
  private paused = false
  private failed = false
  private lastPong = 0
  private probe = 0
  private early: Packet[] = []
  private arena?: Arena
  private clock?: number
  private previous = 0

  constructor(
    id: string | null,
    alt: boolean,
    private receive: (msg: Notice) => void,
  ) {
    const url = new URL('/play', location.href)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    if (id !== null) url.searchParams.set('room', id)
    else if (alt) url.searchParams.set('alt', '1')
    if (typeof RTCPeerConnection !== 'undefined') url.searchParams.set('rtc', '1')
    this.timer = window.setInterval(() => {
      const now = performance.now()
      if (now - this.last > 15000) return this.fail('房间连接超时，请检查网络后重试。')
      if (!this.joined) return
      this.send({ type: 'ping', at: now })
      if (this.mode === 'direct' && this.playing && !this.paused && now - this.lastPong > 4000)
        this.fallback()
      if (this.mode !== 'server' && this.playing && !this.paused) this.pulse()
      else this.lastPong = now
    }, 1000)
    try {
      this.ws = new WebSocket(url)
    } catch {
      queueMicrotask(() => this.fail('浏览器无法连接房间，请检查网络。'))
      return
    }
    this.ws.onclose = () =>
      this.fail(this.joined ? '网络连接已断开，请重新建房。' : '连不上房间服务，请检查网络或稍后重试。')
    this.ws.onmessage = (e) => {
      this.last = performance.now()
      this.message(JSON.parse(e.data))
    }
  }
  private message(msg: Message | LinkNotice) {
    switch (msg.type) {
      case 'seat':
        this.joined = true
        this.seat = msg.seat
        this.side = msg.seat
        this.send({ type: 'ping', at: this.last })
        break
      case 'lobby':
        if (msg.hostSide !== null) this.side = sideFor(msg.hostSide, this.seat)
        break
      case 'closed':
        return this.fail(msg.reason)
      case 'pong':
        if (this.mode === 'server' && !this.peer) this.sample(msg.at)
        return
      case 'negotiate':
        this.receive({ type: 'latency', mode: 'connecting', ms: 0 })
        try {
          this.peer = new Peer(
            this.seat,
            (data) => this.send({ type: 'signal', data }),
            () => this.send({ type: 'connected' }),
            (packet) => this.route(packet),
            () => this.fallback(),
          )
        } catch {
          this.fallback()
        }
        return
      case 'signal':
        return this.peer?.accept(msg.data)
      case 'relay':
        if (this.mode === 'relay') this.route(msg.data)
        return
      case 'fallback':
        this.failed = true
        this.stopPeer()
        this.setMode(msg.mode)
        // Retransmit only unacknowledged actions. The host discards duplicate sequence numbers.
        if (this.seat && this.mode === 'relay')
          for (const input of this.pending) this.transmit({ ...input, epoch: this.epoch })
        return
      case 'start':
        this.side = sideFor(msg.hostSide, this.seat)
        if (msg.countdown === 3) {
          this.epoch = msg.epoch
          this.paused = false
          this.playing = false
          this.arena = undefined
          this.clearInput()
          this.target = 0
          if (this.mode !== msg.mode) this.setMode(msg.mode)
        }
        if (!msg.countdown) {
          this.playing = true
          if (msg.mode === 'server') this.stopPeer()
          else if (!this.seat) {
            this.arena = new Arena()
            this.previous = performance.now()
            this.clock = window.setInterval(() => this.advance(), tickMs)
          }
          this.setMode(msg.mode)
        }
        break
      case 'pause':
        this.paused = true
        this.clearInput()
        if (this.arena && this.playing)
          this.send({ type: 'freeze', data: this.arena.freeze(), epoch: this.epoch })
        break
      case 'resume':
        this.paused = false
        this.epoch = msg.epoch
        this.previous = this.lastPong = performance.now()
        break
      case 'freeze':
      case 'finish':
        if (msg.epoch === this.epoch && this.mode !== 'server' && validFrame(msg.data)) this.frame(msg.data)
        return
      case 'frame':
        if (this.mode === 'server') this.frame(msg)
        return
    }
    this.receive(msg)
    if (this.playing && !this.paused && this.mode === 'direct') {
      for (const p of this.early.splice(0)) this.route(p)
    }
  }
  private clearInput() {
    this.pending = []
    this.drag = undefined
    clearTimeout(this.flushTimer)
  }
  private setMode(mode: Mode) {
    this.mode = mode
    this.ping = 0
    this.lastPong = performance.now()
    this.receive({ type: 'latency', mode, ms: 0 })
    if (mode === 'server') this.send({ type: 'ping', at: this.lastPong })
    else if (this.playing) this.pulse()
  }
  private pulse() {
    this.probe = Math.round(performance.now())
    this.transmit({ type: 'ping', at: this.probe, epoch: this.epoch })
  }
  private sample(at: number) {
    const now = performance.now(),
      sample = now - at
    if (!Number.isFinite(sample) || sample < 0 || sample > 10000) return
    this.lastPong = now
    this.ping = this.ping ? 0.7 * this.ping + 0.3 * sample : sample
    this.receive({ type: 'latency', mode: this.mode, ms: Math.max(1, Math.round(this.ping)) })
  }
  private stopPeer() {
    this.peer?.close()
    this.peer = undefined
    this.early = []
  }
  private fallback() {
    if (this.failed) return
    this.failed = true
    this.stopPeer()
    this.send({ type: 'fallback' })
  }
  private transmit(packet: Packet) {
    if (this.mode === 'direct') this.peer?.send(packet)
    else if (this.mode === 'relay') this.send({ type: 'relay', data: packet })
  }
  private route(p: Packet) {
    if (!p || !Number.isSafeInteger(p.epoch)) return
    // A data channel can beat the room's start/resume notice across the network.
    if ((!this.playing && p.epoch === this.epoch) || (this.paused && p.epoch === this.epoch + 1)) {
      if (this.early.length < 48) this.early.push(p)
      return
    }
    if (this.paused || !this.playing || this.epoch !== p.epoch || this.mode === 'server') return
    switch (p.type) {
      case 'ping':
        if (Number.isFinite(p.at)) this.transmit({ type: 'pong', at: p.at, epoch: this.epoch })
        break
      case 'pong':
        if (p.at === this.probe) this.sample(p.at)
        break
      case 'input':
        if (!this.seat) this.arena?.input(sideFor(this.side, 1), p)
        break
      case 'frame':
        if (this.seat && p.result === null && validFrame(p)) this.frame(p)
        break
    }
  }
  private advance() {
    const arena = this.arena
    if (!arena || this.paused || !this.playing) return
    const now = performance.now()
    this.previous = Math.max(this.previous, now - 250)
    while (now - this.previous >= tickMs) {
      this.previous += tickMs
      if (!arena.step()) continue
      const frame = arena.frame()
      if (frame.result !== null) {
        clearInterval(this.clock)
        // The room records the result before either player can vote to play again.
        this.send({ type: 'finish', epoch: this.epoch, data: frame })
        return
      }
      this.transmit({ ...frame, epoch: this.epoch })
      this.frame(frame)
    }
  }
  private frame(f: Frame) {
    if (f.result !== null) {
      this.playing = false
      clearInterval(this.clock)
    }
    this.pending = this.pending.filter((input) => input.seq > f.ack[this.side])
    this.receive(f)
  }
  private command(action: Action) {
    if (!this.playing || this.paused) return
    const input: Input = { type: 'input', seq: ++this.seq, action }
    if (this.arena) this.arena.input(this.side, input)
    else {
      if (this.pending.length >= 240) return this.fail('对局长时间没有响应，请重新建房。')
      this.pending.push(input)
      if (this.mode === 'server') this.send(input)
      else this.transmit({ ...input, epoch: this.epoch })
    }
  }
  private fail(reason: string) {
    this.close()
    this.receive({ type: 'closed', reason })
  }
  close() {
    clearInterval(this.timer)
    clearInterval(this.clock)
    this.stopPeer()
    clearTimeout(this.flushTimer)
    if (this.ws) {
      this.ws.onmessage = this.ws.onclose = null
      this.ws.close()
    }
  }
  send(msg: Command | LinkControl) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg))
  }
  private flush() {
    clearTimeout(this.flushTimer)
    if (!this.drag) return
    this.command(this.drag)
    this.drag = undefined
  }
  input(action: Action) {
    // Coalesce high-frequency pointer events, but never let release overtake drag.
    if (action.kind === 'drag') {
      if (!(action.distance > 0)) return
      if (this.drag) {
        this.drag.distance += action.distance
        this.drag.speed = Math.max(action.speed, this.drag.speed)
      } else {
        this.drag = action
        this.flushTimer = window.setTimeout(() => this.flush(), 16)
      }
      return
    }
    this.flush()
    this.command(action)
  }
  apply(game: Match, f: Frame) {
    const { remaining, velocity, tension, hug, result } = f
    Object.assign(game, { remaining, velocity, tension, hug, result })
    this.target = f.center
    f.players.forEach(({ face, ...state }, i) => {
      const p = game.players[i]
      Object.assign(p, state)
      Object.assign(p.acting.face, face)
    })
    for (const args of f.effects) game.onEvent(...args)
    if (result !== null || this.paused) game.center = f.center
  }
  animate(game: Match, dt: number) {
    if (game.result !== null) return
    // Preview a small pull while awaiting confirmation. Scores and collisions stay authoritative.
    const pull = this.pending.reduce(
      (d, a) => d + (a.action.kind === 'drag' ? a.action.distance : 0),
      this.drag?.distance ?? 0,
    )
    const resistance = game.players[1 - this.side].holding ? 0.18 : 0.55
    const preview = dir(this.side) * Math.min(0.5, pull * resistance)
    const center = clamp(this.target + preview, -1.97, 1.97)
    game.center += (center - game.center) * (1 - Math.exp(-36 * dt))
  }
}
