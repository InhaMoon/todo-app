import { leanOn } from './domino'
import { playAttend, playFinale, playTopple } from './sound'

export type Card =
  | { kind: 'attend'; streak: number; week: { on: boolean; today: boolean; label: string }[]; shield: boolean }
  | { kind: 'finale'; title: string; count: number }

interface Effect {
  /** 할 일 하나의 효과. 이어서 완료하면 새것으로 바뀐다 */
  small: boolean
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

function show(len: number, draw: Effect['draw'], delay = 0, small = false) {
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100dvh;pointer-events:none;z-index:50'
    document.body.append(canvas)
    const k = devicePixelRatio || 1
    canvas.width = canvas.clientWidth * k
    canvas.height = canvas.clientHeight * k
  }
  effects.push({ start: performance.now() + delay * 1000, len: len * 1000, draw, small })
  if (!frame) frame = requestAnimationFrame(loop)
}

/** 효과 뒤의 화면을 잠깐 흐리게 해서 글자와 겹쳐 보이지 않게 한다. 가장자리는 서서히 맑아진다 */
function veil(box: { x: number; y: number; w: number; h: number } | null, seconds: number) {
  const el = document.createElement('div')
  el.setAttribute('aria-hidden', 'true')
  const edge = 'transparent, #000 28px, #000 calc(100% - 28px), transparent'
  const fade = `linear-gradient(to right, ${edge}), linear-gradient(to bottom, ${edge})`
  el.style.cssText = `position:fixed;pointer-events:none;opacity:0;${
    box
      ? `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px;z-index:49;mask:${fade};mask-composite:intersect;`
      : 'inset:0;z-index:44;'
  }background:color-mix(in srgb, var(--color-paper) ${box ? 62 : 45}%, transparent);backdrop-filter:blur(${box ? 5 : 3}px)`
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

/** 마지막으로 누른 자리 */
let last = { x: 0, y: 0 }
let touchedAt = -Infinity
window.addEventListener(
  'pointerdown',
  (e) => {
    last = { x: e.clientX, y: e.clientY }
    touchedAt = performance.now()
  },
  { capture: true, passive: true },
)
window.addEventListener('keydown', () => (touchedAt = performance.now()), { capture: true, passive: true })

/** 다른 기기에서 바뀐 것이 아니라 여기서 방금 누른 것인지 */
export const justTouched = () => performance.now() - touchedAt < 5000

/** 할 일 하나를 완료했을 때: 누른 자리에서 도미노가 넘어진다. n = 오늘 몇 번째 */
export function celebrateTask(n: number, label: string) {
  const count = 6
  const step = 0.052
  playTopple(hits(count, step), Math.max(0, n - 1))
  navigator.vibrate?.(12)
  if (still()) return
  const w = 8
  const h = 27
  const gap = 8
  const span = count * (w + gap) + h
  const x = Math.min(Math.max(8, last.x + 14), innerWidth - span - 8)
  const y = Math.max(h + 30, last.y + h / 2)
  const len = 1.25
  const left = Math.max(-28, x - 34)
  // 앞의 효과가 남아 있으면 겹치지 않게 치운다
  effects = effects.filter((e) => !e.small)
  smallVeil?.remove()
  smallVeil = veil(
    { x: left, y: y - h - 62, w: Math.min(innerWidth + 28, x + span + 34) - left, h: h + 104 },
    len + 0.25,
  )
  const row = chain(count, x, y, w, h, gap, step)
  show(len, (g, t) => row(g, t, len), 0, true)
  const hit = 0.16 + count * step + 0.07
  const cx = x + span - 10
  show(0.8, drawBits(burst(cx, y - 6, 16, 190, 90), 0.8, 520), hit, true)
  if (!label) return
  const ink = color('accent')
  const halo = color('card')
  show(
    1.1,
    (g, t) => {
      const p = Math.min(1, t / 0.18)
      g.globalAlpha = Math.min(1, (1.1 - t) / 0.35)
      g.font = `800 ${Math.round(12 + 6 * p)}px 'Pretendard Variable', system-ui, sans-serif`
      g.textAlign = 'right'
      g.lineWidth = 5
      g.lineJoin = 'round'
      g.strokeStyle = halo
      const ty = y - h - 6 - 14 * (1 - (1 - p) ** 3) - t * 6
      g.strokeText(label, x + span - 8, ty)
      g.fillStyle = ink
      g.fillText(label, x + span - 8, ty)
    },
    hit,
    true,
  )
}

/** 화면을 가로지르는 도미노와 꽃가루 */
function finale() {
  const w = Math.max(12, Math.min(20, innerWidth / 46))
  const h = w * 3.3
  const gap = w * 1.15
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
let smallVeil: HTMLElement | null = null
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
  listen(shown)
  backdrop?.remove()
  backdrop = shown && !still() ? veil(null, CARD_MS / 1000) : null
  if (!shown) return
  if (shown.kind === 'attend') {
    playAttend()
    if (!still()) show(1.6, drawBits(burst(innerWidth / 2, innerHeight * 0.4, 46, 430, 240), 1.6, 620), 0.45)
  } else finale()
  timer = window.setTimeout(nextCard, CARD_MS)
}

/** 큰 축하. 할 일 하나의 효과가 끝난 뒤 차례로 보여 준다 (출석이 먼저) */
export function celebrate(card: Card) {
  queue = [...queue.filter((c) => c.kind !== card.kind), card].sort((a, b) => a.kind.localeCompare(b.kind))
  if (shown) return
  clearTimeout(timer)
  timer = window.setTimeout(nextCard, 850)
}
