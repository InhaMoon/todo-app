import { leanOn } from './domino'
import { playAttend, playFinale, playTopple } from './sound'

export type Card =
  | { kind: 'attend'; streak: number; week: { on: boolean; today: boolean; label: string }[]; shield: boolean }
  | { kind: 'finale'; what: 'top' | 'day' | 'goal'; title: string; count: number }

interface Effect {
  start: number
  len: number
  draw: (g: CanvasRenderingContext2D, t: number) => void
}

let canvas: HTMLCanvasElement | null = null
let effects: Effect[] = []
let frame = 0

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const color = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim()

function loop(now: number) {
  const g = canvas?.getContext('2d')
  if (!canvas || !g) return
  g.clearRect(0, 0, canvas.width, canvas.height)
  effects = effects.filter((e) => now < e.start + e.len)
  if (!effects.length) {
    canvas.remove()
    canvas = null
    frame = 0
    return
  }
  const k = devicePixelRatio || 1
  for (const e of effects) {
    if (now < e.start) continue
    g.setTransform(k, 0, 0, k, 0, 0)
    g.globalAlpha = 1
    e.draw(g, (now - e.start) / 1000)
  }
  g.setTransform(1, 0, 0, 1, 0, 0)
  frame = requestAnimationFrame(loop)
}

function show(len: number, draw: Effect['draw'], delay = 0) {
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100dvh;pointer-events:none;z-index:50'
    document.body.append(canvas)
    const k = devicePixelRatio || 1
    canvas.width = canvas.clientWidth * k
    canvas.height = canvas.clientHeight * k
  }
  effects.push({ start: performance.now() + delay * 1000, len: len * 1000, draw })
  if (!frame) frame = requestAnimationFrame(loop)
}

/** 효과 뒤의 화면을 잠깐 흐리게 해서 글자와 겹쳐 보이지 않게 한다 */
function veil(seconds: number) {
  const el = document.createElement('div')
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText =
    'position:fixed;inset:0;pointer-events:none;opacity:0;z-index:44;background:color-mix(in srgb, var(--color-paper) 50%, transparent);backdrop-filter:blur(3px)'
  document.body.append(el)
  const ms = seconds * 1000
  const a = el.animate(
    [
      { opacity: 0 },
      { opacity: 1, offset: Math.min(0.4, 130 / ms) },
      { opacity: 1, offset: Math.max(0.5, 1 - 350 / ms) },
      { opacity: 0 },
    ],
    { duration: ms, easing: 'ease-out' },
  )
  a.onfinish = () => el.remove()
  return el
}

const PIPS = [
  [0, -0.76, 0, -0.25],
  [-0.2, -0.84, 0.2, -0.68],
  [0, -0.76, -0.2, -0.33],
  [-0.2, -0.84, 0.2, -0.16],
]

/** 오른쪽 아래 모서리를 축으로 넘어진 도미노 한 개. x = 왼쪽 아래 모서리 */
function tile(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  a: number,
  fill: string,
  pip: string,
  i: number,
) {
  g.save()
  g.translate(x + w, y)
  g.rotate(a)
  g.beginPath()
  g.roundRect(-w, -h, w, h, w * 0.26)
  g.fillStyle = fill
  g.fill()
  g.fillStyle = pip
  g.fillRect(-w * 0.78, -h * 0.51, w * 0.56, Math.max(0.6, h * 0.022))
  const p = PIPS[i % PIPS.length]
  for (let k = 0; k < p.length; k += 2) {
    g.beginPath()
    g.arc(-w / 2 + p[k] * w, p[k + 1] * h, w * 0.13, 0, 7)
    g.fill()
  }
  g.restore()
}

/** 넘어지는 속도: 천천히 기울다가 빨라지고, 닿으면 살짝 튄다 */
const fall = (t: number, dur: number) => {
  const p = Math.max(0, t / dur)
  if (p < 1) return p * p * p
  const q = p - 1
  return 1 - Math.max(0, 0.05 * Math.sin(q * 9) * Math.exp(-q * 5))
}

/** 줄지어 선 도미노. 앞의 것이 뒤의 것에 닿는 순간 뒤의 것이 넘어지기 시작한다 */
function chain(n: number, x0: number, y: number, w: number, h: number, gap: number, step: number) {
  const paint = [color('accent'), color('on-accent')]
  // 매 프레임 모든 도미노를 다시 계산하지 않게 0.01라디안 단위로 기억해 둔다
  const known = new Map<number, number>()
  const wall = (next: number) => {
    const k = Math.round(next * 100)
    let a = known.get(k)
    if (a === undefined) known.set(k, (a = leanOn(w, h, gap, k / 100)))
    return a
  }
  return (g: CanvasRenderingContext2D, t: number, len: number) => {
    let next = 0
    for (let i = n - 1; i >= 0; i--) {
      const inAt = i * 0.012
      const grow = Math.min(1, Math.max(0, (t - inAt) / 0.12))
      if (grow <= 0) continue
      // 뒤의 것보다 앞서 넘어지지 않고, 언제나 뒤의 것에 기댄 채로 함께 넘어간다
      const own = (Math.PI / 2) * fall(t - 0.16 - i * step, step * 2.4)
      next = i === n - 1 ? own : Math.min(own, wall(next))
      g.globalAlpha = grow * Math.min(1, Math.max(0, (len - t) / 0.3))
      tile(g, x0 + i * (gap + w), y + (1 - grow) * h * 0.3, w, h, next, paint[0], paint[1], i)
    }
  }
}

const hits = (n: number, step: number) => Array.from({ length: n }, (_, i) => 0.16 + i * step + step * 1.7)

interface Bit {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  spin: number
  c: string
}

function burst(x: number, y: number, n: number, power: number, up: number): Bit[] {
  const paint = [color('accent'), color('flame'), color('sat'), color('danger'), '#ffc83d', '#2fbf8f']
  return Array.from({ length: n }, (_, i) => {
    const a = Math.random() * Math.PI * 2
    const v = power * (0.35 + Math.random() * 0.65)
    return {
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - up,
      r: 3 + Math.random() * 4,
      spin: Math.random() * 12 - 6,
      c: paint[i % paint.length],
    }
  })
}

const drawBits = (bits: Bit[], len: number, gravity: number) => (g: CanvasRenderingContext2D, t: number) => {
  g.globalAlpha = Math.min(1, ((len - t) / len) * 2)
  const drag = (1 - Math.exp(-1.6 * t)) / 1.6
  for (const b of bits) {
    g.save()
    g.translate(b.x + b.vx * drag, b.y + b.vy * drag + (gravity * t * t) / 2)
    g.rotate(b.spin * t)
    g.scale(1, Math.cos(b.spin * t * 1.7))
    g.fillStyle = b.c
    g.fillRect(-b.r / 2, -b.r, b.r, b.r * 2)
    g.restore()
  }
}

let touchedAt = -Infinity
window.addEventListener('pointerdown', () => (touchedAt = performance.now()), { capture: true, passive: true })
window.addEventListener('keydown', () => (touchedAt = performance.now()), { capture: true, passive: true })

/** 다른 기기에서 바뀐 것이 아니라 여기서 방금 누른 것인지 */
export const justTouched = () => performance.now() - touchedAt < 5000

/** 할 일 하나의 효과 길이 (초) */
const TASK_S = 1.55
/** 할 일 하나의 효과가 끝나는 시각. 큰 축하는 그 뒤에 시작한다 */
let taskEnd = 0

/** 할 일 하나를 완료했을 때: 화면을 가득 채운 큰 도미노가 넘어진다. n = 오늘 몇 번째 */
export function celebrateTask(n: number, label: string) {
  const w = Math.min(90, innerHeight / 9, Math.max(34, innerWidth / 13))
  const h = w * 3.3
  const gap = w * 0.75
  const count = Math.max(4, Math.floor((innerWidth - h - w) / (w + gap)))
  const step = 0.5 / count
  playTopple(hits(count, step), Math.max(0, n - 1))
  navigator.vibrate?.(12)
  taskEnd = performance.now() + (still() ? 0.4 : TASK_S) * 1000
  // 앞의 효과나 카드가 남아 있으면 치우고 새것을 보여 준다. 기다리던 큰 축하는 이 효과 뒤로 밀린다
  if (shown) {
    if (performance.now() - shownAt < 1200) queue.unshift(shown)
    shown = null
    listen(null)
    backdrop?.remove()
  }
  if (queue.length) wait()
  effects = []
  taskVeil?.remove()
  if (still()) return
  taskVeil = veil(TASK_S)
  const y = innerHeight * 0.5 + h * 0.6
  const x = (innerWidth - count * (w + gap) - h * 0.75) / 2
  const row = chain(count, x, y, w, h, gap, step)
  show(TASK_S, (g, t) => row(g, t, TASK_S))
  const hit = 0.16 + step * count + 0.07
  for (const fx of [0.25, 0.75])
    show(TASK_S - hit, drawBits(burst(innerWidth * fx, y - h * 0.5, 26, 480, 260), TASK_S - hit, 700), hit)
  if (!label) return
  const ink = color('accent')
  const halo = color('card')
  const size = Math.min(88, Math.max(44, innerWidth / 9))
  const len = TASK_S - 0.2
  show(
    len,
    (g, t) => {
      const p = Math.min(1, t / 0.22)
      const grow = 0.6 + 0.4 * (1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2)
      g.globalAlpha = Math.min(p, Math.min(1, (len - t) / 0.3))
      g.translate(innerWidth / 2, y - h - size * 0.7)
      g.scale(grow, grow)
      g.font = `800 ${size}px 'Pretendard Variable', system-ui, sans-serif`
      g.textAlign = 'center'
      g.lineWidth = size * 0.16
      g.lineJoin = 'round'
      g.strokeStyle = halo
      g.strokeText(label, 0, 0)
      g.fillStyle = ink
      g.fillText(label, 0, 0)
    },
    0.2,
  )
}

/** 화면을 가로지르는 도미노와 꽃가루 */
function finale() {
  const w = Math.max(18, Math.min(38, innerWidth / 34))
  const h = w * 3.3
  const gap = w
  const n = Math.floor((innerWidth - h) / (w + gap))
  const step = Math.min(0.055, 1.25 / n)
  playFinale(hits(n, step))
  navigator.vibrate?.([10, 40, 10, 40, 30])
  if (still()) return
  const len = n * step + 2.2
  const y = innerHeight - Math.max(76, innerHeight * 0.12)
  const row = chain(n, (innerWidth - n * (w + gap) - h * 0.6) / 2, y, w, h, gap, step)
  show(len, (g, t) => row(g, t, len))
  const end = 0.16 + n * step + 0.12
  for (const [fx, d] of [
    [0.5, 0],
    [0.2, 0.12],
    [0.8, 0.12],
  ])
    show(2.4, drawBits(burst(innerWidth * fx, innerHeight * 0.42, 60, 620, 330), 2.4, 640), end + d)
}

const CARD_MS = 3400
let queue: Card[] = []
let timer = 0
let shown: Card | null = null
let shownAt = 0
let taskVeil: HTMLElement | null = null
let backdrop: HTMLElement | null = null
let listen: (c: Card | null) => void = () => {}

export function onCard(fn: (c: Card | null) => void) {
  listen = fn
  return () => {
    listen = () => {}
  }
}

/** 지금 카드를 닫고 다음 카드를 보여 준다 */
export function nextCard() {
  clearTimeout(timer)
  shown = queue.shift() ?? null
  shownAt = performance.now()
  listen(shown)
  backdrop?.remove()
  backdrop = shown && !still() ? veil(CARD_MS / 1000) : null
  if (!shown) return
  if (shown.kind === 'attend') {
    playAttend()
    if (!still()) show(1.6, drawBits(burst(innerWidth / 2, innerHeight * 0.4, 46, 430, 240), 1.6, 620), 0.45)
  } else finale()
  timer = window.setTimeout(nextCard, CARD_MS)
}

function wait() {
  clearTimeout(timer)
  timer = window.setTimeout(nextCard, Math.max(0, taskEnd - performance.now()) + 50)
}

/** 큰 축하. 할 일 하나의 효과가 끝난 뒤 차례로 보여 준다 (출석이 먼저) */
export function celebrate(card: Card) {
  queue = [...queue.filter((c) => c.kind !== card.kind), card].sort((a, b) => a.kind.localeCompare(b.kind))
  if (!shown) wait()
}
