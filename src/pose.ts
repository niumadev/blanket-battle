import type { Match, Side } from './game'

export function ease(t: number, a: number, b: number) {
  const f = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return f * f * (3 - 2 * f)
}

function pulse(t: number, a: number, b: number, c: number, d: number) {
  return ease(t, a, b) - ease(t, c, d)
}

// Gaze is screen-relative. Positive turn and tilt are relative to the outer edge of the bed.
function neutral() {
  return {
    open: 1,
    anger: 0,
    happy: 0,
    shock: 0,
    sad: 0,
    wet: 0,
    drop: 0,
    teeth: 0,
    gaze: 0,
    down: 0,
    curious: 0,
    gap: 0.032,
    width: 0.135,
    smile: 0.052,
    quiver: 0,
    turn: -0.09,
    pitch: 0,
    tilt: 0.042,
    rise: 0,
    sleep: 0,
    stretch: 0,
    strain: 0,
    shiver: 0,
  }
}
export type Face = ReturnType<typeof neutral>
const channels = Object.keys(neutral()) as (keyof Face)[]
function mix(out: Face, target: Face, k: number) {
  for (const key of channels) out[key] += (target[key] - out[key]) * k
}
function rest(t: number, i: Side) {
  const a = neutral()
  a.open = 0
  a.sleep = 1
  a.turn = 0.275
  a.pitch = -0.09
  a.tilt = -0.054
  const snore = (0.5 + 0.5 * Math.sin(t * 2.31 + i * 2)) ** 3
  a.gap += 0.048 * snore
  a.width -= 0.036 * snore
  a.smile -= 0.036 * snore
  return a
}
function grin(strength = 1) {
  const a = neutral()
  a.happy = strength
  a.gap += 0.166 * strength
  a.width += 0.158 * strength
  a.smile += 0.044 * strength
  a.pitch = -0.04 * strength
  a.turn = -0.061
  return a
}

// Home has a separate clock. Changing clothes or visiting help does not advance a match.
export function home(i: Side, t: number, reveal: number) {
  const beat = t % 7.9
  const a = i ? rest(t, i) : grin(0.85 + 0.12 * Math.sin(3 * t))
  if (i) {
    const yawn = pulse(beat, 2.1, 2.66, 3.07, 3.57)
    a.stretch = pulse(beat, 2.28, 2.89, 3.16, 3.73)
    a.pitch -= 0.16 * yawn
    a.rise = 0.087 * a.stretch
    a.smile -= 0.05 * yawn
    a.gap += 0.212 * yawn
    a.width += 0.04 * yawn
    const peek = pulse(beat, 3.47, 3.72, 4.42, 4.82)
    a.open = peek
    a.sleep = 1 - peek
    a.gaze = -peek
    a.curious = peek
    a.turn -= 0.48 * pulse(beat, 3.62, 3.99, 4.53, 5.09)
    a.pitch += peek * 0.12
  } else {
    a.gaze = 0.94 * pulse(beat, 2.39, 2.56, 4.37, 4.53)
    a.turn -= 0.155 * pulse(beat, 2.58, 2.91, 4.41, 4.93)
    a.open = 1 - pulse(beat % 3.95, 1.33, 1.41, 1.46, 1.59)
    a.gap -= 0.14 * pulse(beat, 2.53, 2.89, 4.51, 4.94)
  }
  mix(a, grin(), reveal)
  return a
}

type Mood = 'idle' | 'warn' | 'pull' | 'lost' | 'won' | 'roll' | 'fall' | 'stun' | 'hug'

// Follow simulation time, including very short pulls between rendered frames.
// An interruption starts at the current pose, without queuing the old reaction.
export class Acting {
  readonly face = neutral()
  mood: Mood = 'idle'
  private age = 0
  private from = neutral()
  private lastCover = 0.85
  private lastSteals = 0
  private tug = 0
  private effort = 0
  private time = 0

  step(game: Match, i: Side, dt: number) {
    this.time += dt
    const p = game.players[i]
    const toward = i ? -1 : 1
    const warning = i === 1 && (game.plan === 'warn' || game.plan === 'push')
    const cold = p.cover < (this.mood === 'lost' ? 0.43 : 0.38)
    const gained = p.cover >= 0.94 && this.lastCover < 0.94
    const winning =
      p.cover > 0.87 && (gained || this.mood === 'pull' || (this.mood === 'won' && this.age < 1.28))
    const hard = p.steals > this.lastSteals
    this.lastCover = p.cover
    this.lastSteals = p.steals
    this.effort = Math.max(hard ? 1 : p.force, this.effort - dt * 3.4)
    // A quick swipe may start and finish between two simulation steps.
    this.tug = (i === 0 || game.plan !== 'yank') && hard ? 0.12 : Math.max(0, this.tug - dt)
    let next: Mood = 'idle'
    if (p.fall) next = 'fall'
    else if (p.stun) next = 'stun'
    else if (game.cuddling) next = 'hug'
    else if (p.roll) next = 'roll'
    else if (warning) next = 'warn'
    else if (p.holding || this.tug > 0) next = 'pull'
    else if (cold) next = 'lost'
    else if (winning) next = 'won'
    if (next !== this.mood) {
      this.from = { ...this.face }
      this.age = 0
      this.mood = next
    }
    this.age += dt
    const t = this.age
    const S = (a: number, b: number) => ease(t, a, b)
    const P = (a: number, b: number, c: number, d: number) => pulse(t, a, b, c, d)
    let a = neutral()
    let blend = 0.14
    switch (next) {
      case 'warn': {
        const push = game.plan === 'push'
        const strong = push || game.mighty
        const duration = push ? 1.1 : strong ? 0.95 : 0.72
        const phase = 1 - game.timer / duration
        const look = ease(phase, 0.11, 0.54)
        const focus = ease(phase, 0.34, 0.78)
        const teeth = strong ? ease(phase, 0.81, 1) : 0
        a.gaze = toward * (1 - 0.68 * ease(phase, 0.73, 0.96))
        a.curious = pulse(phase, 0, 0.2, 0.54, 0.78)
        a.down = push ? 0 : 0.61 * ease(phase, 0.39, 0.57)
        a.anger = strong ? 0.87 * ease(phase, 0.28, 0.66) : 0.16 * focus
        a.open = 1 - (strong ? 0.46 : 0.31) * focus - 0.13 * teeth
        a.smile += strong ? -0.113 * focus : 0.056 * focus
        a.gap += 0.116 * teeth
        a.width += 0.104 * teeth
        a.teeth = teeth
        a.turn = this.from.turn * (1 - look) - 0.26 * look
        a.pitch = 0.118 * focus - 0.116 * teeth
        a.tilt = 0.11 * focus
        a.rise = 0.13 * look
        a.strain = focus
        blend = 0.19
        break
      }
      case 'pull': {
        const power = game.plan === 'grab' && i === 1 ? 0.3 : this.effort
        a.strain = 0.36 + 0.64 * power
        a.open = 0.85 - 0.5 * power
        a.anger = 0.27 + 0.65 * power
        a.teeth = power
        a.gap += 0.113 * power
        a.width += 0.107 * power
        a.smile -= 0.12 * power
        a.gaze = toward * (0.79 - 0.56 * power)
        a.down = 0.58
        a.pitch = 0.071 - 0.103 * power
        a.tilt = 0.1
        a.turn = -0.24 + 0.34 * power
        a.rise = 0.116
        blend = 0.079
        break
      }
      case 'lost': {
        const jolt = 1 - S(0.22, 0.55),
          sad = S(0.4, 1.04)
        const glance = P(0.36, 0.53, 1.46, 1.73)
        const blink = pulse(t % 3.56, 1.44, 1.54, 1.59, 1.76)
        a.shock = jolt
        a.sad = sad
        a.open = (1 - 0.14 * sad) * (1 - blink)
        a.gaze = toward * (0.09 + 0.84 * glance - 0.63 * P(1.6, 1.82, 2.45, 2.73) + 0.63 * S(2.88, 3.1))
        a.down = 0.91 * P(0.01, 0.2, 0.43, 0.58) - 0.26 * glance + 0.72 * P(1.5, 1.77, 2.58, 2.84)
        a.wet = S(0.77, 1.39) * (1 - S(2.18, 2.61))
        a.drop = S(1.38, 2.06)
        a.gap += 0.155 * jolt + 0.055 * P(0.12, 0.38, 0.66, 0.91)
        a.width += -0.035 * jolt + 0.023 * sad
        a.smile = -0.072 * sad
        a.quiver = sad * 0.014 * Math.sin(24 * t)
        a.turn = 0.04 - 0.34 * P(0.53, 0.89, 1.58, 2.07) - 0.2 * S(2.96, 3.29)
        a.pitch = 0.039 + 0.13 * P(0.16, 0.36, 0.59, 0.88) - 0.077 * jolt + 0.112 * P(1.51, 1.98, 2.65, 3.1)
        a.tilt = 0.1 * jolt - 0.087 * sad
        a.rise = 0.065 * jolt + 0.036 - 0.105 * P(1.51, 1.94, 2.5, 3.1)
        a.shiver = 0.32 + 0.68 * sad
        blend = 0.15
        break
      }
      case 'won': {
        const smile = S(0.17, 0.58)
        a = grin(smile)
        a.gaze = toward * 0.85 * P(0.13, 0.26, 0.78, 0.99)
        a.turn = 0.13 - 0.33 * P(0.16, 0.45, 0.77, 1.14)
        a.open = 1 - 0.85 * P(0.32, 0.49, 0.59, 0.72)
        a.pitch -= 0.062 * smile
        a.rise = 0.078 * smile
        mix(a, rest(this.time, i), S(0.85, 1.25))
        blend = 0.22
        break
      }
      case 'fall':
      case 'stun': {
        a.shock = 1 - S(0.45, 1.1)
        a.smile = -0.057 * S(0.3, 0.93)
        a.gap += 0.2 * a.shock
        a.open = 1 - 0.95 * P(0.31, 0.46, 0.63, 0.83)
        a.pitch = -0.112 * a.shock
        a.turn = -0.17
        a.down = 0.83 * S(0.6, 1.22)
        a.sad = 1 - a.shock
        a.shiver = p.stun ? 1 : 0
        blend = 0.09
        break
      }
      case 'roll': {
        a = grin(S(0.35, 0.8))
        a.open = S(0.44, 0.7)
        a.anger = 1 - S(0.25, 0.69)
        a.gap += 0.12 * a.anger
        mix(a, rest(this.time, i), S(0.87, 1.3))
        break
      }
      case 'hug': {
        a = grin()
        mix(a, rest(this.time, i), S(0.28, 0.81))
        a.turn = -0.21
        break
      }
      case 'idle': {
        a.gaze = toward * 0.42
        a.open = 1 - pulse((this.time + i * 0.71) % 3.8, 1.28, 1.36, 1.4, 1.52)
        if (p.quiet) mix(a, rest(this.time, i), ease(p.resting, 0.38, 0.87))
        if (game.hug > 0) {
          const smile = grin()
          smile.open = 0.14
          smile.turn = -0.21
          mix(a, smile, ease(game.hug, i * 0.48, i * 0.48 + 0.32))
        }
        blend = 0.24
      }
    }
    if (t >= blend) Object.assign(this.face, a)
    else {
      Object.assign(this.face, this.from)
      mix(this.face, a, S(0, blend))
    }
  }
}
export function nod(t: number, i: Side, sleep: number) {
  return Math.sin(t * 2.31 + i * 2) * 0.037 + 0.047 * sleep
}
export function snuggle(game: Match) {
  return Math.min(1, game.hug / 1.6) * 0.105
}
