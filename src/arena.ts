import { Match, sides, type Side } from './game'
import { snapshot, type Input, type Effect } from './protocol'

export const tickMs = 1000 / 90

// A single simulation runs on either the server or the host for the entire round.
export class Arena {
  readonly game = new Match()
  private readonly effects: Effect[] = []
  private readonly budget = [2, 2]
  private readonly pet = [false, false]
  private readonly ack = [0, 0]
  private ticks = 0
  constructor() {
    this.game.onEvent = (...event) => this.effects.push(event)
  }
  frame() {
    return snapshot(this.game, this.effects.splice(0), this.ack)
  }
  freeze() {
    for (const i of sides) this.game.release(i, false)
    this.pet.fill(false)
    this.game.petting = false
    return this.frame()
  }
  step() {
    for (const i of sides) this.budget[i] = Math.min(2, this.budget[i] + 12 / 90)
    this.game.petting = this.pet.every(Boolean)
    this.game.step(1 / 90, false)
    return ++this.ticks % 3 === 0 || this.game.result !== null
  }
  input(i: Side, msg: Input) {
    const g = this.game
    if (g.result !== null || !msg.action || !Number.isSafeInteger(msg.seq) || msg.seq <= this.ack[i]) return
    this.ack[i] = msg.seq
    const a = msg.action
    switch (a.kind) {
      case 'grip':
        g.grip(i)
        break
      case 'release':
        g.release(i, a.voluntary === true)
        break
      case 'wrap':
        g.wrap(i)
        break
      case 'kick':
        g.kick(i)
        break
      case 'push':
        g.push(i)
        break
      case 'pet':
        this.pet[i] = a.active === true
        break
      case 'drag': {
        if (
          !g.players[i].holding ||
          !Number.isFinite(a.distance) ||
          !Number.isFinite(a.speed) ||
          a.distance <= 0
        )
          return
        const distance = Math.min(a.distance, this.budget[i])
        this.budget[i] -= distance
        g.drag(i, distance, Math.min(a.speed, 30))
      }
    }
  }
}
