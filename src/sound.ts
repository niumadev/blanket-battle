import type { Sound } from './game'
let ctx: AudioContext | undefined
export const audio = {
  on: true,
  enable() {
    if (!this.on || !window.AudioContext) return
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  },
  play(sound: Sound) {
    if (!ctx || !this.on) return
    const [start, end, duration] = {
      pop: [460, 870, 0.13],
      warn: [320, 500, 0.23],
      pull: [290, 114, 0.2],
      cold: [810, 130, 0.31],
      roll: [120, 530, 0.41],
      snap: [954, 88, 0.56],
    }[sound]
    const wave = ctx.createOscillator(),
      vol = ctx.createGain(),
      now = ctx.currentTime
    wave.type = sound === 'roll' || sound === 'cold' ? 'triangle' : 'sine'
    wave.frequency.setValueAtTime(start, now)
    wave.frequency.exponentialRampToValueAtTime(end, now + duration)
    vol.gain.setValueAtTime(0.0001, now)
    vol.gain.exponentialRampToValueAtTime(0.13, now + 0.016)
    vol.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    wave.connect(vol).connect(ctx.destination)
    wave.start(now)
    wave.stop(now + duration)
  },
}
