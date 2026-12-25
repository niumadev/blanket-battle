import { sides, type Match, type Side } from './game'
import type { Online } from './online'
import type { Lobby } from './protocol'

export const $ = (s: string) => document.querySelector<HTMLElement>(s)!
export const button = (s: string) => $(s) as HTMLButtonElement

export const names = ['噜噜', '撸妹']
export const direction = (side: Side) => (side ? '右' : '左')

export function cue(game: Match, me: Side) {
  const other = me ? 0 : 1
  const player = game.players[me]
  if (game.cuddling) return '贴贴入睡…'
  if (game.hug > 0.49) return '别松手，摸摸头…'
  if (game.canLaunchFrom(me)) return '现在松手！'
  if (game.players[other].roll && player.free) return `向${direction(other)}划${names[other]}，推下床！`
  if (player.stun) return '缓一缓…'
  if (player.fall) return '正在爬回床…'
  return ''
}

export function hint(game: Match, me: Side) {
  const other = me ? 0 : 1
  const player = game.players[me]
  const rival = game.players[other]
  if (game.canLaunchFrom(me)) return `放开被子，弹飞${names[other]}！`
  if (game.cuddling) return '不争不抢，一起做个好梦'
  if (player.fall) return '掉床扣 6 分，马上回来'
  if (player.stun) return '休息一下，恢复体力'
  if (game.plan === 'push') return `${names[other]}要推你了！`
  if (player.roll) return '卷被子很暖，但小心被推下床'
  if (player.holding) {
    if (rival.holding) return `等${names[other]}发力，再松手！`
    return `向${direction(me)}拖动抢被 · 松手才能睡觉`
  }
  if (game.plan === 'warn' || rival.force > 0.15) return '按住被子抵抗，等提示再松手'
  if (player.frost >= 1) return `点冰脚反击，冻醒${names[other]}`
  if (player.cover < 0.6) return `露脚啦！向${direction(me)}快划被子猛抢`
  if (game.remaining > 43) return `向${direction(me)}拖被角，松手睡觉 · 先睡满 100 获胜`
  return player.quiet ? '正在睡觉… 盖得越多，睡得越快' : '安静一会儿就能入睡'
}

// While waiting for a friend, keep the room's invitation button active.
export function renderChoices(room: Online, lobby: Lobby, again: boolean, readyUp: () => void) {
  const { paired, ready, swapBy, hostSide } = lobby
  const chosen = hostSide !== null
  const { side, seat } = room
  const mine = ready[seat]
  const friendReady = ready[1 - seat]
  const asking = swapBy === seat
  const considering = swapBy !== null && !asking
  $('#characters').hidden = false
  for (const i of sides) {
    const card = button('#pick' + i)
    const own = chosen && i === side
    card.setAttribute('aria-pressed', String(own))
    card.disabled = own || swapBy !== null
    card.querySelector('span')!.textContent = own
      ? '✓ 我'
      : !chosen || !paired
        ? '选我'
        : swapBy !== null
          ? '好友'
          : '申请互换'
    card.onclick = () => room.send(chosen && paired ? { type: 'swap', side } : { type: 'pick', side: i })
  }
  $('#choiceHint').textContent = asking
    ? '已申请互换，等好友答复…'
    : considering
      ? '好友想和你互换角色，同意吗？'
      : !chosen
        ? '点头像选角色，另一只留给好友。'
        : `${again ? '下一局' : ''}你是${direction(side)}边的${names[side]}，向${direction(side)}拖被子。`
  const keep = button('#keep')
  keep.hidden = swapBy === null
  keep.textContent = asking ? '取消申请' : '保留原角色'
  keep.onclick = () => room.send({ type: 'keep' })
  if (!paired) return
  const action = button('#resume')
  action.hidden = asking
  action.disabled = !chosen
  action.textContent = considering
    ? '同意互换'
    : mine
      ? again
        ? '取消再战'
        : '取消准备'
      : again
        ? '再来一局'
        : chosen
          ? '我准备好了'
          : '请先选角色'
  $('#vote').hidden = false
  $('#vote').textContent = mine
    ? '等待好友' + (again ? '同意再战…' : '准备…')
    : friendReady
      ? again
        ? '好友想再来一局！'
        : '好友已准备好！'
      : ''
  return () => {
    if (considering) room.send({ type: 'swap', side })
    else if (mine) room.send({ type: 'unready' })
    else void readyUp()
  }
}
