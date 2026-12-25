import { strict as assert } from 'node:assert'
import { Match, rate } from '../src/game'
function run(m: Match, sec: number, ai = false) {
  for (let i = 0; i < sec * 90; i++) m.step(1 / 90, ai)
}
assert.deepEqual([0, 0.2, 0.4, 0.6, 0.8].map(rate), [-1, 0, 1, 2.7, 4.4])
{
  const m = new Match()
  const [a, b] = m.players
  m.grip(0)
  for (let i = 0; i < 20; i++) {
    m.drag(0, 0.05, 1)
    run(m, 0.05)
  }
  assert.ok(a.cover > b.cover && a.steals === 0 && a.sleep === 0)
  m.release(0)
  run(m, 3)
  assert.ok(a.sleep > b.sleep && a.energy === 100)
  m.grip(0)
  m.drag(0, 0.5, 8)
  assert.equal(a.steals, 1)
  run(m, 10)
  assert.ok(!a.holding && a.energy < 50)
}
{
  const m = new Match()
  m.grip(0)
  m.grip(1)
  m.drag(1, 0.6, 7)
  run(m, 0.25)
  assert.ok(m.canLaunch)
  m.release(0)
  assert.equal(m.players[1].falls, 1)
  run(m, 3)
  assert.ok(m.players[1].free)
  assert.ok(m.wrap(0))
  run(m, 1)
  assert.equal(m.players[0].cover, 1)
  assert.ok(m.push(1))
  assert.equal(m.players[0].falls, 1)
}
{
  const m = new Match()
  m.center = 1.8
  m.grip(1)
  run(m, 5.1)
  assert.ok(m.kick(0) && m.players[1].stun)
  m.remaining = 1
  m.players[0].sleep = 77
  run(m, 2)
  assert.equal(m.result, 0)
  const final = m.players[0].sleep
  run(m, 1)
  assert.equal(m.players[0].sleep, final)
  const next = new Match()
  assert.equal(next.result, null)
  assert.equal(next.players[0].sleep, 0)
  assert.equal(next.remaining, 50)
  next.petting = true
  run(next, 2, true)
  next.petting = false
  run(next, 23, true)
  assert.equal(next.result, 'together')
}
// Check both the ordering and the interruption of the first theft.
{
  const m = new Match(() => 0.32)
  const [a, b] = m.players.map((p) => p.acting.face)
  run(m, 2.65, true)
  assert.ok(b.gaze < -0.8 && b.anger < 0.05 && !b.teeth)
  run(m, 0.65, true)
  assert.ok(b.teeth > 0.5 && b.anger > 0.8)
  run(m, 0.36, true)
  assert.ok(a.shock > 0.8 && !a.wet)
  run(m, 0.52, true)
  assert.ok(a.gaze > 0.6 && b.gaze < -0.6 && !a.wet)
  run(m, 0.74, true)
  assert.ok(b.sleep > 0.95 && a.wet > 0.9)
  run(m, 0.48, true)
  assert.ok(a.drop > 0.5)
  m.grip(0)
  m.drag(0, 1.5, 9)
  m.release(0)
  run(m, 0.09, true)
  assert.ok(a.teeth > 0.6 && !a.wet)
  run(m, 0.36, true)
  assert.ok(!a.drop && !a.sad && a.happy > 0)
}
{
  const m = new Match(() => 0.9)
  run(m, 3, true)
  const bot = m.players[1].acting
  assert.equal(bot.mood, 'warn')
  assert.ok(!bot.face.teeth && bot.face.anger < 0.2)
}
const wins = [0, 0, 0]
for (let trial = 1; trial <= 60; trial++) {
  for (let style = 0; style <= 2; style++) {
    let seed = trial
    const m = new Match(() => (seed = (seed * 16807) % 2147483647) / 2147483647)
    const [p, q] = m.players
    for (let n = 0; n <= 4501 && m.result === null; n++) {
      if (style === 1) {
        m.grip(0)
        m.drag(0, 0.03, 3)
      } else if (style === 2 && n % 12 === 0) {
        if (m.canLaunch) m.release(0)
        else if (m.plan === 'warn') m.grip(0)
        else if (q.roll) m.push(0)
        else if (!q.holding) {
          if (p.holding) m.release(0)
          if (p.cover < 0.62 && p.energy > 26) {
            m.grip(0)
            m.drag(0, 0.83, 9)
            m.release(0)
          }
        }
      }
      m.step(1 / 90)
      for (const a of m.players) assert.ok(a.cover >= 0 && a.cover <= 1 && a.energy >= 0 && a.energy <= 100)
    }
    assert.notEqual(m.result, null)
    if (m.result === 0) wins[style]++
  }
}
console.log('60 matches each, wins [idle, constant pulling, timed defence]', wins)
assert.ok(wins[2] > wins[0] && wins[2] > wins[1])
