import { Match, type Side, type Sound } from './game'

// A seat identifies the connection (0 hosts WebRTC). A side identifies the character.
export function sideFor(host: Side, seat: Side): Side {
  return seat === 0 ? host : host === 0 ? 1 : 0
}
export type Lobby = {
  type: 'lobby'
  paired: boolean
  ready: boolean[]
  hostSide: Side | null
  swapBy: Side | null
}
// Distances are positive towards the sender's edge.
export type Action =
  | { kind: 'grip' | 'wrap' | 'push' | 'kick' }
  | { kind: 'pet'; active: boolean }
  | { kind: 'release'; voluntary: boolean }
  | { kind: 'drag'; distance: number; speed: number }
export type Command =
  | { type: 'input'; action: Action; seq: number }
  | { type: 'pick' | 'ready' | 'swap'; side: Side }
  | { type: 'keep' | 'unready' | 'pause' | 'resume' }
  | { type: 'ping'; at: number }
export type Effect = [Side, string, Sound]
export function snapshot(game: Match, effects: Effect[], ack: number[]) {
  const { remaining, center, velocity, tension, hug, result } = game
  return {
    type: 'frame' as const,
    remaining,
    center,
    velocity,
    tension,
    hug,
    result,
    effects,
    ack,
    players: game.players.map(({ acting, ...state }) => ({ ...state, face: acting.face })),
  }
}
export type Frame = ReturnType<typeof snapshot>
export type Message =
  | Frame
  | { type: 'seat'; id: string; seat: Side; alt: boolean }
  | Lobby
  | { type: 'start'; hostSide: Side; countdown: number; mode: Mode; epoch: number }
  | { type: 'pause'; seat: Side }
  | { type: 'resume'; epoch: number }
  | { type: 'closed'; reason: string }
  | { type: 'pong'; at: number }

export type Mode = 'server' | 'direct' | 'relay'
export type Signal = { description: RTCSessionDescriptionInit } | { candidate: RTCIceCandidateInit }
export type Input = Extract<Command, { type: 'input' }>
export type Packet = { epoch: number } & (Input | Frame | { type: 'ping' | 'pong'; at: number })
export type LinkControl =
  | { type: 'signal'; data: Signal }
  | { type: 'fallback' | 'connected' }
  | { type: 'relay'; data: Packet }
  | { type: 'finish' | 'freeze'; data: Frame; epoch: number }
export type LinkNotice =
  | { type: 'negotiate' }
  | { type: 'signal'; data: Signal }
  | { type: 'fallback'; mode: Mode }
  | { type: 'relay'; data: Packet }
  | { type: 'finish' | 'freeze'; data: Frame; epoch: number }

export function encode(data: unknown) {
  return JSON.stringify(data, (_, n) =>
    typeof n === 'number' && !Number.isInteger(n) ? Math.round(n * 10000) / 10000 : n,
  )
}

// A remote host supplies these values. Only accept the fields in the wire schema
// before copying them onto render objects or indexing the result table.
const sample = snapshot(new Match(), [], [0, 0]).players[0]
const playerKeys = Object.keys(sample) as (keyof typeof sample)[]
const faceKeys = Object.keys(sample.face) as (keyof typeof sample.face)[]
function bounded(n: unknown, limit = 10000) {
  return typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= limit
}
export function validFrame(f: Frame) {
  return (
    f?.type === 'frame' &&
    [0, 1, null, 'tie', 'together'].includes(f.result) &&
    [f.remaining, f.center, f.velocity, f.tension, f.hug].every((n) => bounded(n)) &&
    Array.isArray(f.ack) &&
    f.ack.length === 2 &&
    f.ack.every(Number.isSafeInteger) &&
    Array.isArray(f.players) &&
    f.players.length === 2 &&
    f.players.every(
      (p) =>
        p &&
        Object.keys(p).length === playerKeys.length &&
        playerKeys.every((k) =>
          k === 'face'
            ? p.face &&
              Object.keys(p.face).length === faceKeys.length &&
              faceKeys.every((key) => bounded(p.face[key], 5))
            : k === 'holding'
              ? typeof p.holding === 'boolean'
              : bounded(p[k]),
        ),
    ) &&
    Array.isArray(f.effects) &&
    f.effects.length <= 32 &&
    f.effects.every(
      (e) =>
        Array.isArray(e) &&
        (e[0] === 0 || e[0] === 1) &&
        typeof e[1] === 'string' &&
        e[1].length <= 64 &&
        ['pull', 'snap', 'roll', 'cold', 'warn', 'pop'].includes(e[2]),
    )
  )
}
