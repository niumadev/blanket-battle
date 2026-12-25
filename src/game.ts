import { Acting } from './pose'
export type Side = 0 | 1
export const sides = [0, 1] as const
export const dir = (i: Side) => (i ? 1 : -1)
export const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n))
export const duration = 50
export type Outcome = Side | 'together' | 'tie'
export type Sound = 'pull' | 'snap' | 'roll' | 'cold' | 'warn' | 'pop'
export const rate = (coverage: number) =>
  coverage < 0.2 ? -1 : coverage < 0.4 ? 0 : coverage < 0.6 ? 1 : coverage < 0.8 ? 2.7 : 4.4

export class Sleeper {
  readonly acting = new Acting()
  sleep = 0
  energy = 100
  cover = 0.85
  holding = false
  force = 0
  wake = 0
  stun = 0
  roll = 0
  cooldown = 0
  fall = 0
  frost = 0
  steals = 0
  falls = 0
  rolls = 0
  resting = 0
  get free() {
    return !(this.fall || this.stun || this.roll)
  }
  get quiet() {
    return !(this.holding || this.wake || this.fall || this.stun)
  }
}

type Plan = 'rest' | 'warn' | 'grab' | 'yank' | 'guard' | 'push'
export class Match {
  players = [new Sleeper(), new Sleeper()]
  remaining = duration
  result: Outcome | null = null
  center = 0
  velocity = 0
  tension = 0
  plan: Plan = 'rest'
  timer = 2.4
  private strong = false
  get mighty() {
    return this.strong
  }
  hug = 0
  petting = false
  get cuddling() {
    return this.hug >= 1.6
  }
  private react = 0
  private nextImpulse = [0, 0]
  onEvent: (i: Side, label: string, sound: Sound) => void = () => {}
  constructor(private random = Math.random) {}
  get width() {
    return 2.25 + 0.29 * this.tension - 0.83 * Number(this.players.some((p) => p.roll))
  }
  get taut() {
    return this.tension > 0.5 && this.players.every((p) => p.holding)
  }
  get canLaunch() {
    return this.canLaunchFrom(0)
  }
  canLaunchFrom(i: Side) {
    return this.taut && this.players[1 - i].force > 0.1
  }
  private planFor(plan: Plan, time: number) {
    this.plan = plan
    this.timer = time
  }
  grip(i: Side) {
    const p = this.players[i]
    if (!p.free || p.energy < 5 || this.result !== null) return false
    p.holding = true
    p.wake = Math.max(p.wake, 0.25)
    return true
  }
  // Distance is measured in bed units, positive towards the player's own edge.
  drag(i: Side, distance: number, speed: number) {
    const p = this.players[i]
    if (!p.holding || distance <= 0) return
    const hard = speed > 5 && this.nextImpulse[i] <= 0 && p.energy > 18
    const other = this.players[1 - i]
    p.force = clamp(p.force + distance * 3.2, 0.26, 1)
    p.wake = 0.58
    const resist = other.roll ? 0.05 : other.holding ? 0.24 : 1
    this.velocity += dir(i) * Math.min(distance, 1.6) * 6.8 * resist
    if (hard) {
      p.steals++
      this.nextImpulse[i] = 0.65
      p.energy -= 13
      this.velocity += dir(i) * 8 * resist
      this.onEvent(i, '猛抢！', 'pull')
    }
  }
  release(i: Side, voluntary = true) {
    const p = this.players[i],
      j = i ? 0 : 1
    if (!p.holding) return
    const launch = voluntary && this.canLaunchFrom(i)
    p.holding = false
    p.force = 0
    if (launch) this.throwOff(j)
    else if (!this.players[j].holding) this.tension = 0
  }
  private throwOff(i: Side) {
    const p = this.players[i]
    this.release(i, false)
    p.roll = 0
    p.fall = 2.8
    p.falls++
    p.sleep = Math.max(0, p.sleep - 6)
    this.velocity = -dir(i) * 6
    this.tension = 0
    if (i) this.planFor('rest', 3.9)
    this.onEvent(i, '弹飞啦！ −6', 'snap')
  }
  wrap(i: Side) {
    const p = this.players[i],
      other = this.players[1 - i]
    if (!p.free || p.cooldown || p.energy < 30 || other.roll || this.result !== null) return false
    this.release(i, false)
    p.energy -= 30
    p.wake = 0.72
    p.roll = 4.6
    p.rolls++
    p.cooldown = 10
    this.velocity = dir(i) * 3
    this.onEvent(i, '水豚春卷！', 'roll')
    return true
  }
  push(i: Side) {
    const p = this.players[i],
      j = i ? 0 : 1
    if (!p.free || p.energy < 20 || !this.players[j].roll || this.result !== null) return false
    this.release(i, false)
    p.energy -= 20
    p.wake = 0.85
    this.throwOff(j)
    return true
  }
  kick(i: Side) {
    const p = this.players[i],
      j = i ? 0 : 1,
      other = this.players[j]
    if (p.frost < 1 || !p.free || other.fall || this.result !== null) return false
    this.release(j, false)
    other.roll = 0
    other.stun = 1.8
    p.frost = 0
    p.wake = 0.35
    this.velocity = dir(i) * 8
    this.onEvent(j, '冰脚突袭！', 'cold')
    return true
  }
  private ai(dt: number) {
    const [you, bot] = this.players
    this.timer -= dt
    if (!bot.free) {
      if (this.plan !== 'rest') this.planFor('rest', 0.8)
      return
    }
    const rng = this.random
    this.react = you.holding && you.force > 0.1 ? this.react + dt : 0
    if (this.plan === 'rest' && this.react > 0.37 && bot.energy > 35 && bot.cover < 0.72 && this.timer < 2) {
      this.grip(1)
      this.planFor('guard', 0.6 + rng() * 0.6)
      this.onEvent(1, '压住！', 'pop')
    }
    if (this.plan === 'yank' || this.plan === 'grab') {
      bot.force = this.plan === 'yank' ? 1 : 0.67
      if (this.timer <= 0 || bot.energy < 10 || (!you.holding && bot.cover > 0.97 && this.center > 0.8)) {
        this.release(1)
        this.planFor('rest', 1.9 + rng() * 2.6)
      }
      return
    }
    if (this.plan === 'rest' && you.energy < 16 && bot.energy > 54 && this.timer > 0.3) this.timer = 0.3
    if (this.timer > 0) return
    if (this.plan === 'guard') {
      this.release(1)
      this.planFor('rest', 1.15)
      return
    }
    if (this.plan === 'push') {
      this.push(1)
      this.planFor('rest', 1.7)
      return
    }
    if (this.plan === 'warn') {
      if (you.roll) {
        this.planFor('rest', 0.65)
        return
      }
      if (this.grip(1)) {
        this.planFor(this.strong ? 'yank' : 'grab', 1.2 + rng() * 0.45)
        this.drag(1, this.strong ? 0.52 : 0.12, this.strong ? 7 : 1)
      } else this.planFor('rest', 2)
      return
    }
    if (bot.energy < 29) {
      this.timer = 1.8
      return
    }
    if (bot.frost === 1 && rng() < 0.74 && this.kick(1)) {
      this.timer = 1
      return
    }
    if (you.roll) {
      if (rng() < 0.53 && you.roll > 1.2) {
        this.planFor('push', 1.1)
        this.onEvent(1, '要推了…', 'warn')
      } else this.timer = 3.7
      return
    }
    if (bot.cover > 0.92 && you.cover < 0.48 && rng() > 0.11) {
      this.timer = 1.6
      return
    }
    if (this.remaining < 44 && rng() < 0.25 && this.wrap(1)) {
      this.timer = 1.4
      return
    }
    this.strong = bot.cover < 0.45 || rng() < 0.48
    this.planFor('warn', this.strong ? 0.95 : 0.72)
    this.onEvent(1, this.strong ? '准备猛抢…' : '悄悄拉…', 'warn')
  }
  step(dt: number, ai = true) {
    if (this.result !== null) return
    this.remaining = Math.max(0, this.remaining - dt)
    for (const i of sides) this.nextImpulse[i] -= dt
    // A long, still touch invites a truce while both are already tucked in.
    const together = this.players.every((p) => p.free && p.quiet && p.cover >= 0.8)
    if (!together || (!this.petting && !this.cuddling)) this.hug = 0
    else if (!this.cuddling) {
      this.hug += dt
      if (this.cuddling) {
        this.planFor('rest', 2.4)
        this.onEvent(0, '贴贴！', 'pop')
      }
    }
    if (ai && !this.cuddling) this.ai(dt)
    const [a, b] = this.players
    const both = a.holding && b.holding
    const tension = both && a.force + b.force > 0.16 ? 1 : 0
    this.tension += (tension - this.tension) * dt * (tension ? 3.3 : 5)
    let force = (b.force - a.force) * (both ? 4 : 16)
    if (a.roll || b.roll) force += ((a.roll ? -1.43 : 1.43) - this.center) * 69
    else if (!a.holding && !b.holding) force -= this.center * 1.12
    const drag = both ? 11 : 6.8
    this.velocity += (force - this.velocity * drag) * dt
    this.center += this.velocity * dt
    if (Math.abs(this.center) > 1.97) {
      this.center = Math.sign(this.center) * 1.97
      this.velocity *= -0.38
    }
    for (const i of sides) {
      const p = this.players[i]
      for (const key of ['wake', 'stun', 'cooldown', 'fall', 'roll'] as const)
        p[key] = Math.max(0, p[key] - dt)
      if (p.holding) {
        p.energy = Math.max(0, p.energy - dt * (10 + 16 * p.force + 9 * this.tension))
        p.force = Math.max(0, p.force - dt * 2.65)
        if (!p.energy) {
          this.release(i, false)
          p.stun = 1.45
          this.onEvent(i, '没力气了…', 'cold')
        }
      } else p.energy = Math.min(100, p.energy + dt * (p.roll ? 2 : 13))
      // Intersection of the body's horizontal span and the draped quilt.
      const x = dir(i) * 1.43
      p.cover = p.fall
        ? 0
        : clamp(
            (Math.min(x + 1.12, this.center + this.width) - Math.max(x - 1.12, this.center - this.width)) /
              2.24,
          )
      if (p.cover < 0.32 && !p.fall) p.frost = Math.min(1, p.frost + dt / 5)
      if (p.quiet) {
        p.sleep = clamp(p.sleep + dt * (this.cuddling ? 6 : rate(p.cover)), 0, 100)
        p.resting += dt
      } else p.resting = 0
    }
    for (const i of sides) this.players[i].acting.step(this, i, dt)
    if (this.cuddling) {
      const mean = (a.sleep + b.sleep) * 0.5
      a.sleep = b.sleep = mean
    }
    if (this.cuddling && a.sleep >= 100) this.result = 'together'
    else if (this.remaining === 0 || Math.max(a.sleep, b.sleep) >= 100)
      this.result = Math.abs(a.sleep - b.sleep) < 0.01 ? 'tie' : a.sleep > b.sleep ? 0 : 1
  }
}
