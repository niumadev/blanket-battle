import type { Side } from './game'
import { encode, type Packet, type Signal } from './protocol'

// One reliable ordered channel carries game data only. WebSocket carries SDP and ICE.
export class Peer {
  private readonly pc = new RTCPeerConnection({
    iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
  })
  private readonly channel = this.pc.createDataChannel('blanket-battle', {
    negotiated: true,
    id: 0,
    ordered: true,
  })
  private readonly pending: RTCIceCandidateInit[] = []
  private work = Promise.resolve()
  private closed = false
  constructor(
    private seat: Side,
    private signal: (data: Signal) => void,
    opened: () => void,
    receive: (packet: Packet) => void,
    private failed: () => void,
  ) {
    const { pc, channel } = this
    pc.onicecandidate = ({ candidate }) => {
      if (candidate && !this.closed) this.signal({ candidate: candidate.toJSON() })
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') this.fail()
    }
    channel.onopen = () => {
      if (!this.closed) opened()
    }
    channel.onclose = channel.onerror = () => this.fail()
    channel.onmessage = ({ data }) => {
      if (this.closed) return
      if (typeof data !== 'string' || data.length > 16384) return this.fail()
      try {
        receive(JSON.parse(data))
      } catch {
        this.fail()
      }
    }
    if (!seat) this.work = this.describe().catch(() => this.fail())
  }
  private async describe() {
    await this.pc.setLocalDescription()
    if (!this.closed) this.signal({ description: this.pc.localDescription!.toJSON() })
  }
  accept(data: Signal) {
    this.work = this.work
      .then(async () => {
        if (this.closed) return
        if ('description' in data && data.description.type === (this.seat ? 'offer' : 'answer')) {
          await this.pc.setRemoteDescription(data.description)
          if (this.seat) await this.describe()
          for (const candidate of this.pending.splice(0)) await this.pc.addIceCandidate(candidate)
        } else if ('candidate' in data) {
          if (!this.pc.remoteDescription) this.pending.push(data.candidate)
          else await this.pc.addIceCandidate(data.candidate)
        }
      })
      .catch(() => this.fail())
  }
  send(packet: Packet) {
    if (this.closed) return
    if (this.channel.readyState !== 'open' || this.channel.bufferedAmount > 65536) return this.fail()
    try {
      this.channel.send(encode(packet))
    } catch {
      this.fail()
    }
  }
  private fail() {
    if (this.closed) return
    this.close()
    this.failed()
  }
  close() {
    this.closed = true
    this.channel.close()
    this.pc.close()
  }
}
