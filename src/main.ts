import './style.css'
import { Online } from './online'
import type { Lobby } from './protocol'
import { $, button, names, direction, cue, hint, renderChoices } from './ui'
import { home } from './pose'
import { LightWorld } from './light'
import { audio } from './sound'
import { Match, sides, dir, type Sound, type Side } from './game'

const view = $('#view') as HTMLCanvasElement
function accelerated() {
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) return false
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const name = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : ''
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return !/swiftshader|llvmpipe|software|basic render/i.test(name)
}
const world = accelerated() ? new (await import('./world')).World(view) : new LightWorld(view)
let game = new Match(),
  time = 0
for (const el of document.querySelectorAll<HTMLElement>('h1 span')) el.dataset.letter = el.textContent!
type Screen = 'home' | 'match' | 'pause' | 'help' | 'end' | 'room'
let screen: Screen = 'home'
let previous = performance.now()
let online: Online | undefined
let me: Side = 0,
  other: Side = 1
let countdown = 0
function roles() {
  me = online?.side ?? 0
  other = me ? 0 : 1
  view.ariaLabel = '水豚争被子，' + direction(me) + '边是你'
  if (online) document.body.dataset.seat = String(me)
  else delete document.body.dataset.seat
  for (const i of sides) {
    const person = i === me ? '我 · ' + names[i] : online ? names[i] : '撸妹 AI'
    $('#p' + i + ' header').firstChild!.textContent = person + ' '
  }
}
const events = [...document.querySelectorAll<HTMLElement>('#events div')]
const expires = [0, 0]
const stats = sides.map((i) => {
  const panel = $('#p' + i)
  panel.innerHTML =
    `<header>${i ? '撸妹 AI' : '我 · 噜噜'} <span></span></header>` +
    ['moon', 'bolt']
      .map(
        (id) =>
          `<div class="bar" aria-label="${id === 'moon' ? '睡眠' : '体力'}"><svg><use href="#${id}"/></svg><b><i></i></b><span></span></div>`,
      )
      .join('')
  return {
    heat: panel.querySelector('header span')!,
    meters: panel.querySelectorAll('i'),
    value: panel.querySelectorAll('.bar span'),
  }
})
type Gesture = { id: number; kind: 'grab' | 'turn' | 'push'; x: number; y: number; at: number }
let gesture: Gesture | undefined
function cancel(voluntary = false) {
  if (gesture?.kind === 'grab') {
    if (online) online.input({ kind: 'release', voluntary })
    else game.release(0, voluntary)
  }
  if (online && gesture?.kind === 'turn') online.input({ kind: 'pet', active: false })
  game.petting = false
  gesture = undefined
}
function event(i: Side, msg: string, sound: Sound) {
  if (sound === 'snap' || sound === 'cold' || sound === 'roll') {
    const head = world.face(i)
    for (let j = 0; j < 8; j++) {
      const star = document.createElement('div')
      star.innerHTML = '<svg><use href="#star"/></svg>'
      star.className = 'spark'
      star.style.left = head.x + 'px'
      star.style.top = head.y + 'px'
      star.style.color = sound === 'cold' ? '#9eeeff' : j % 2 ? '#fff6c0' : '#ffcc38'
      $('#fx').append(star)
      const dx = Math.cos(0.785 * j) * 1.82 * world.px,
        dy = Math.sin(0.785 * j) * 1.64 * world.px
      const effect = star.animate(
        [
          { transform: 'scale(.3)' },
          { transform: `translate(${dx}px,${dy}px) rotate(150deg)`, offset: 0.55 },
          { transform: `translate(${dx * 1.13}px,${dy + 35}px) scale(0) rotate(230deg)` },
        ],
        { duration: 780, easing: 'ease-out' },
      )
      effect.onfinish = () => star.remove()
    }
  }
  events[i].textContent = msg
  expires[i] = time + (sound === 'warn' ? 0.89 : 1.1)
  audio.play(sound)
}
function setScreen(next: Screen) {
  cancel()
  previous = performance.now()
  screen = next
  $('#characters').hidden = $('#invite').hidden = $('#vote').hidden = true
  button('#resume').disabled = button('#resume').hidden = false
  $('#latency').hidden = !online || next !== 'match'
  $('#countdown').hidden = !countdown || next !== 'match'
  $('#exit').textContent = online ? '退出房间' : '回到首页'
  document.body.dataset.screen = next
  $('#dialog').hidden = next === 'home' || next === 'match'
  $('#info use').setAttribute('href', next === 'home' ? '#help' : '#pause')
  $('#info').setAttribute('aria-label', next === 'home' ? '玩法说明' : '暂停')
}
function reset(home = false) {
  showUntil = 0
  game = new Match()
  game.onEvent = event
  expires.fill(0)
  events.forEach((e) => (e.textContent = ''))
  setScreen(home ? 'home' : 'match')
  if (!home) {
    audio.enable()
    event(me, '我是' + names[me], 'pop')
    expires[me] = time + 2
    updateHud()
  }
}
function instructions() {
  if (screen !== 'home' && screen !== 'match') return
  if (online) {
    online.send({ type: 'pause' })
    return
  }
  const help = screen === 'home'
  setScreen(help ? 'help' : 'pause')
  $('#exit').hidden = help
  $('#heading').textContent = help ? '抢被小课堂' : '暂停一下'
  $('#detail').innerHTML =
    `<p>你是左边的<b>噜噜</b>。盖得越多，睡得越快！先睡满 100 分，或 50 秒结束时领先就赢。</p>
  <p><b>向左拖被子</b>　慢拖偷被，快划猛抢。松手才能睡觉、恢复体力。</p>
  <p><b>按住被子</b>　等撸妹发力，看到“松手”就放开，把它弹下床！</p>
  <p><b>横划自己的脸</b>　卷成春卷。撸妹卷起来时，向右划它就能推下床。</p>
  <p><b>露脚太久</b>　攒满冰脚，点按钮冻醒对手。</p>`
  $('#resume').textContent = help ? '开始抢被子' : '继续抢被子'
}
function finish() {
  setScreen('end')
  const [a, b] = game.players
  const self = game.players[me],
    rival = game.players[other]
  const won = game.result === me,
    same = game.result === 'together',
    tie = game.result === 'tie'
  const title = same
    ? '隐藏结局 · 贴贴入睡'
    : tie
      ? '平手，一起打呼噜'
      : won
        ? '噜噜睡赢了！'
        : game.remaining === 0
          ? '时间到，撸妹赢了！'
          : '撸妹先睡着啦！'
  $('#heading').textContent =
    online && !same && !tie
      ? (won ? '你赢了！' : '好友赢了！') + names[game.result as Side] + '睡得香'
      : title
  const label = same
    ? '被子刚刚好，两只一起睡。'
    : tie
      ? '今晚这床被子，一豚一半。'
      : won
        ? rival.falls
          ? '弹床大师'
          : self.rolls
            ? '春卷之王'
            : '被窝大王'
        : self.falls
          ? '床下探险家'
          : self.rolls
            ? '漏馅的春卷'
            : self.steals >= 4
              ? '加班抢被员'
              : '让被小天使'
  $('#detail').innerHTML = `<b>${same || tie ? '' : '本局称号 · '}${label}</b>
  <table><tr><td></td><td>噜噜</td><td>撸妹</td></tr>
  ${(['sleep', 'steals', 'rolls', 'falls'] as const).map((key, i) => `<tr><td>${['睡眠', '猛抢', '卷被', '掉床'][i]}</td><td>${a[key].toFixed(i ? 0 : 1)}</td><td>${b[key].toFixed(i ? 0 : 1)}</td></tr>`).join('')}</table>
  ${won ? '睡饱了，明晚接着抢！' : same || tie ? '晚安，好梦！' : '小窍门 · 抢到被子就松手睡觉。'}`
  $('#exit').hidden = false
  $('#resume').textContent = '再来一局'
  if (online)
    showChoices(online, {
      type: 'lobby',
      paired: true,
      ready: [false, false],
      hostSide: online.seat === 0 ? me : other,
      swapBy: null,
    })
  audio.play(won || same ? 'pop' : 'cold')
}

let alt = false
let showUntil = 0
function draw() {
  const ready = screen === 'home' || screen === 'help' || screen === 'room'
  const t = showUntil - time
  const amount = ready ? Math.max(0, Math.min(1, t / 0.42, (3.2 - t) / 0.36)) : 0
  if (ready) $('#zz').style.visibility = home(1, time, amount).sleep < 0.65 ? 'hidden' : 'visible'
  world.draw(game, time, ready, amount * amount * (3 - 2 * amount))
}
const outfit = button('#outfit')
outfit.onclick = async () => {
  outfit.disabled = true
  try {
    await world.dress(!alt)
    outfit.lastChild!.textContent = '换装'
    alt = !alt
    outfit.setAttribute('aria-pressed', String(alt))
    showUntil = time + 3.2
  } catch {
    outfit.lastChild!.textContent = '重试换装'
  } finally {
    outfit.disabled = false
  }
}
button('#go').onclick = () => reset()
button('#info').onclick = instructions
button('#exit').onclick = leave
button('#resume').onclick = () => {
  if (screen === 'room' || online) return roomAction()
  if (screen === 'pause') {
    setScreen('match')
    audio.play('pop')
  } else reset()
}
button('#sound').onclick = () => {
  audio.on = !audio.on
  audio.enable()
  audio.play('pop')
  $('#sound use').setAttribute('href', audio.on ? '#volume' : '#muted')
  $('#sound').setAttribute('aria-pressed', String(audio.on))
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'match') instructions()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (screen === 'match') instructions()
    else if (screen === 'pause') button('#resume').click()
    else if (screen === 'room') leave()
    else if (screen === 'help') reset(true)
  }
})
function rollOrPush() {
  if (screen !== 'match' || countdown) return
  if (online) {
    online.input({ kind: game.players[other].roll ? 'push' : 'wrap' })
    cancel()
    return
  }
  if (game.players[1].roll) {
    if (!game.push(0)) event(0, '推开要 20 体力', 'cold')
  } else if (!game.wrap(0)) event(0, game.players[0].cooldown ? '翻身冷却中' : '需要 30 体力', 'cold')
  if (!game.players[0].holding) cancel()
}
button('#wrap').onclick = rollOrPush
button('#kick').onclick = () => {
  if (screen !== 'match' || countdown) return
  if (online) online.input({ kind: 'kick' })
  else game.kick(0)
}

view.addEventListener('pointerdown', (e) => {
  if (screen !== 'match' || countdown || gesture || e.button !== 0 || !game.players[me].free) return
  const x = e.clientX,
    y = e.clientY,
    px = world.px
  const kind = sides.find((i) => {
    const face = world.face(i)
    return Math.hypot((x - face.x) / 1.37, (y - face.y) / 1.22) < px
  })
  const grip = world.grip(me)
  const nearGrip = Math.hypot(grip.x - x, grip.y - y) < px * 0.76
  const bed = Math.abs(x - innerWidth / 2) < px * 3.97 && Math.abs(y - innerHeight * 0.582) < px * 1.94
  let action: Gesture['kind']
  if (kind === me && !nearGrip) action = 'turn'
  else if (kind === other && game.players[other].roll) action = 'push'
  else if ((nearGrip || bed) && (online ? game.players[me].energy >= 5 : game.grip(0))) action = 'grab'
  else return
  if (online) {
    if (action === 'grab') online.input({ kind: 'grip' })
    if (action === 'turn') online.input({ kind: 'pet', active: true })
  } else game.petting = action === 'turn'
  view.setPointerCapture(e.pointerId)
  gesture = { id: e.pointerId, x, y, kind: action, at: e.timeStamp }
})
function move(e: PointerEvent) {
  if (!gesture || gesture.id !== e.pointerId || screen !== 'match') return
  const dx = (dir(me) * (e.clientX - gesture.x)) / world.px
  if (gesture.kind === 'grab') {
    if (!online && !game.players[0].holding) {
      cancel()
      return
    }
    const speed = dx / Math.max(0.008, (e.timeStamp - gesture.at) / 1000)
    if (online) online.input({ kind: 'drag', distance: dx, speed })
    else game.drag(0, dx, speed)
    gesture.x = e.clientX
    gesture.at = e.timeStamp
  } else if (Math.abs(dx) > 0.61 && Math.abs(dx) * world.px > Math.abs(e.clientY - gesture.y) * 0.68) {
    if (
      (gesture.kind === 'turn' && !game.players[other].roll) ||
      (gesture.kind === 'push' && dx < 0 && game.players[other].roll)
    )
      rollOrPush()
    cancel()
  }
}
view.addEventListener('pointermove', move)
view.addEventListener('pointerup', (e) => {
  if (e.pointerId === gesture?.id) {
    move(e)
    cancel(true)
  }
})
view.addEventListener('lostpointercapture', (e) => {
  if (e.pointerId === gesture?.id) cancel()
})
view.addEventListener('contextmenu', (e) => e.preventDefault())
function label(e: Element, text: string) {
  if (e.textContent !== text) e.textContent = text
}
const ring = $('#ring'),
  arrow = $('#arrow')
const snooze = [...document.querySelectorAll<HTMLElement>('.snooze')]
function feedback() {
  const a = game.players[me],
    b = game.players[other],
    grip = world.grip(me)
  ring.hidden = online ? gesture?.kind !== 'grab' || !a.free : !a.holding
  if (!ring.hidden) {
    ring.style.left = grip.x + 'px'
    ring.style.top = grip.y + 'px'
    ring.style.setProperty('--load', game.tension * 360 + 'deg')
  }
  arrow.hidden = !!(
    countdown ||
    a.fall ||
    a.roll ||
    a.stun ||
    game.cuddling ||
    game.canLaunchFrom(me) ||
    b.roll
  )
  if (!arrow.hidden) {
    const right = !a.holding && b.holding ? !me : !!me
    label(arrow, a.holding || b.holding || game.remaining > 47 ? (right ? '»' : '«') : '')
    arrow.style.left = innerWidth * 0.5 + game.center * world.px * 0.71 + 'px'
    arrow.classList.toggle('right', right)
  }
  for (const i of sides) {
    const face = world.face(i)
    snooze[i].hidden =
      game.players[i].acting.face.sleep < 0.85 || game.players[i].resting < 1.1 || !!events[i].textContent
    snooze[i].style.left = face.x + dir(i) * world.px * 1.17 + 'px'
    snooze[i].style.top = face.y - 1.31 * world.px + 'px'
  }
}
function updateHud() {
  const a = game.players[me],
    b = game.players[other]
  label($('#clock span'), String(Math.ceil(game.remaining)))
  $('#clock').classList.toggle('low', game.remaining <= 10)
  for (const i of sides) {
    const s = stats[i],
      p = game.players[i]
    label(s.heat, (p.cover < 0.4 ? '冷 ' : p.cover < 0.8 ? '暖 ' : '热乎 ') + Math.round(p.cover * 100) + '%')
    s.heat.classList.toggle('cold', p.cover < 0.4)
    ;[p.sleep, p.energy].forEach((value, j) => {
      s.meters[j].style.width = value + '%'
      label(s.value[j], String(Math.floor(value)))
    })
    events[i].style.left = innerWidth * 0.5 + (i ? 1 : -1) * 1.57 * world.px + 'px'
    if (time > expires[i]) label(events[i], '')
  }
  const kick = button('#kick'),
    wrap = button('#wrap')
  kick.disabled = !!countdown || a.frost < 1 || !a.free || !!b.fall
  label(kick, a.frost === 1 ? '冰脚反击' : '冰脚 ' + Math.floor(a.frost * 100) + '%')
  wrap.disabled = !!countdown || !a.free || (b.roll ? a.energy < 20 : a.energy < 30 || !!a.cooldown)
  label(
    wrap,
    b.roll
      ? '推下床！'
      : a.roll
        ? '春卷保暖中'
        : a.cooldown
          ? '翻身 ' + Math.ceil(a.cooldown) + 's'
          : '翻身卷被',
  )
  label($('#cue'), cue(game, me))
  label($('#hint'), hint(game, me))
}
window.addEventListener('resize', () => {
  world.resize()
  draw()
})
function tick(now: number) {
  let dt = Math.max(0, Math.min(1, (now - previous) / 1000))
  previous = now
  if (screen === 'match' || screen === 'home') {
    time += dt
    if (screen === 'match') {
      if (online) online.animate(game, dt)
      else {
        while (dt > 0) {
          const part = Math.min(1 / 90, dt)
          game.step(part)
          dt -= part
        }
      }
      updateHud()
    }
    draw()
    if (screen === 'match') feedback()
    if (game.result !== null) finish()
  }
  requestAnimationFrame(tick)
}
let roomAction: () => void = () => {}
let roomDress: Promise<void> = Promise.resolve()
function leave() {
  if (online) {
    online.close()
    online = undefined
    countdown = 0
    roles()
    void world.dress(alt)
  }
  reset(true)
}
function roomDialog(title: string, detail: string, action: string, cb: () => void) {
  setScreen('room')
  draw()
  $('#heading').textContent = title
  $('#detail').textContent = detail
  $('#exit').hidden = false
  $('#resume').hidden = !action
  $('#resume').textContent = action
  roomAction = cb
}
const link = $('#link') as HTMLInputElement
link.onclick = () => link.select()
async function copyLink() {
  try {
    await navigator.clipboard.writeText(link.value)
    $('#copied').textContent = '复制成功，发给好友就能加入'
  } catch {
    link.focus()
    link.select()
    $('#copied').textContent = document.execCommand('copy') ? '链接已复制' : '请长按上方链接复制'
  }
}
function showChoices(room: Online, lobby: Lobby) {
  const action = renderChoices(room, lobby, screen === 'end', readyUp)
  if (action) roomAction = action
}
async function readyUp() {
  const room = online
  if (!room) return
  const side = room.side
  audio.enable()
  button('#resume').disabled = true
  await roomDress
  if (room === online && room.side === side) room.send({ type: 'ready', side })
}
function connect(id: string | null) {
  audio.enable()
  showUntil = 0
  $('#latency').textContent = '联机中'
  roomDialog('正在连接…', id !== null ? '正在加入好友的房间' : '正在准备一张双人床', '', leave)
  $('#exit').textContent = '取消连接'
  const room: Online = new Online(id, alt, (msg) => {
    if (room !== online) return
    switch (msg.type) {
      case 'closed':
        leave()
        roomDialog('房间已关闭', msg.reason, '重新建房', () => connect(null))
        break
      case 'seat': {
        roles()
        roomDress = Promise.resolve(world.dress(msg.alt))
          .then(() => {
            if (room === online) draw()
          })
          .catch(() => {
            if (room !== online) return
            leave()
            roomDialog('换装失败', '请检查网络后重新加入。', '重试', () => connect(id))
          })
        $('#characters').classList.toggle('night', msg.alt)
        if (msg.seat === 0) {
          roomDialog('等好友来抢被子', '复制链接发给一位好友，等对方加入。', '复制邀请链接', copyLink)
          const url = new URL(location.href)
          url.hash = 'room=' + msg.id
          link.value = url.href
          showChoices(room, {
            type: 'lobby',
            paired: false,
            ready: [false, false],
            hostSide: null,
            swapBy: null,
          })
          $('#invite').hidden = false
          $('#copied').textContent = ''
        }
        break
      }
      case 'lobby': {
        if (msg.paired && screen !== 'end' && ($('#invite').hidden === false || $('#characters').hidden)) {
          roomDialog(
            '好友到齐啦！',
            '按住防守，横划自己的脸卷被子。先睡满 100 分或 50 秒时领先就赢！',
            '我准备好了',
            readyUp,
          )
          const notice = document.createElement('small')
          notice.className = 'privacy'
          notice.textContent = '准备后尝试直连，请只和信任的好友玩。对方可能看到你的公网 IP。'
          $('#detail').append(notice)
        }
        showChoices(room, msg)
        break
      }
      case 'start':
        countdown = msg.countdown
        if (countdown === 3) {
          roles()
          reset()
          if (document.hidden) room.send({ type: 'pause' })
        }
        $('#countdown').hidden = !countdown
        $('#countdown').innerHTML = '向' + direction(me) + '抢被　<b>' + countdown + '</b>'
        if (!countdown) event(me, '我是' + names[me], 'pop')
        else audio.play('pop')
        break
      case 'latency':
        $('#latency').dataset.mode = msg.mode
        label(
          $('#latency'),
          { direct: '直连', relay: '转发', server: '服务器', connecting: '尝试直连…' }[msg.mode] +
            (msg.ms ? ' · ' + msg.ms + ' ms' : ''),
        )
        break
      case 'frame':
        room.apply(game, msg)
        if (gesture && !game.players[me].free) cancel()
        if (screen === 'pause' && game.result === null) {
          updateHud()
          draw()
        }
        if (game.result !== null && (screen === 'match' || screen === 'pause')) {
          updateHud()
          draw()
          finish()
        }
        break
      case 'pause': {
        updateHud()
        draw()
        setScreen('pause')
        const mine = msg.seat === room.seat
        $('#heading').textContent = mine ? '暂停一下' : '好友暂停了游戏'
        $('#detail').textContent = mine
          ? '两边都已暂停，点继续一起回到床上。'
          : '请等好友继续，双方的计时已停止。'
        $('#exit').hidden = false
        $('#resume').hidden = !mine
        $('#resume').textContent = '继续抢被子'
        roomAction = () => room.send({ type: 'resume' })
        break
      }
      case 'resume':
        setScreen('match')
        if (document.hidden) room.send({ type: 'pause' })
        break
    }
  })
  online = room
}
button('#online').onclick = () => connect(null)
window.addEventListener('pagehide', () => {
  if (online) leave()
})
const invitation = new URLSearchParams(location.hash.slice(1)).get('room')
if (invitation !== null) {
  history.replaceState(null, '', location.pathname + location.search)
  if (/^[\da-f]{24}$/.test(invitation)) connect(invitation)
  else roomDialog('邀请链接不完整', '请让好友重新发送完整链接。', '自己建房', () => connect(null))
}

tick(previous)
