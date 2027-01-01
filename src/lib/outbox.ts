import { RetryError, runStep, type Step, type TaskPatch } from './actions'
import type { Repeat, Task } from './types'

/** 서버에 보낼 변경 하나. 화면을 닫아도 남도록 그대로 저장할 수 있는 값만 담는다 */
export interface Op {
  id: string
  /** 같은 key 의 변경은 순서대로 보낸다 (할 일은 그 id) */
  key: string
  steps: Step[]
  /** 끝난 단계 수 */
  done: number
  /** 먼저 끝나야 하는 변경 */
  deps: string[]
  /** 먼저 보낸 변경이 거절되면 이것도 보내지 않는다 */
  strict?: boolean
  at: number
}

interface Hooks {
  /** 닫힌 화면이 남긴 변경을 이어받음 */
  adopted: (ops: Op[]) => void
  refused: (op: Op) => void
  /** 서버에 닿지 못하는 중인지 */
  offline: (on: boolean) => void
}

const ROOT = 'outbox:'
const STUCK_MS = 60_000
const WAIT_MS = [1000, 2000, 5000, 10_000, 30_000]

function read(name: string): Op[] {
  try {
    const list = JSON.parse(localStorage.getItem(name) ?? '[]') as Op[]
    return Array.isArray(list) ? list.filter((o) => o?.id && o.key && Array.isArray(o.steps) && Array.isArray(o.deps)) : []
  } catch {
    return []
  }
}

function names(prefix: string) {
  try {
    return Object.keys(localStorage).filter((k) => k.startsWith(prefix))
  } catch {
    return []
  }
}

const drop = (name: string) => {
  try {
    localStorage.removeItem(name)
  } catch {
    /* ignore */
  }
}

const isTaskChange = (s: Step) =>
  s.do === 'insert' || (s.do === 'update' && ('status' in s.patch || 'star_on' in s.patch || 'scheduled_date' in s.patch))

let active: Outbox | null = null
const setActive = (box: Outbox | null) => {
  active = box
}

/**
 * 아직 서버에 저장되지 않은 변경들. 탭마다 따로 기기에 적어 두고, 탭이 살아 있는 동안 잠금을 쥔다.
 * 잠금이 풀린 것은 닫힌 탭이 남긴 것이므로 살아 있는 탭이 이어받아 보낸다
 */
export class Outbox {
  private prefix: string
  private name: string
  private ops: Op[] = []
  private running = new Map<string, Promise<boolean>>()
  private sleepers = new Set<() => void>()
  private watched = new Set<string>()
  private life: AbortController | null = null
  private hooks: Hooks | null = null
  /** 항목별로 마지막 저장이 끝난 시각 */
  readonly savedAt = new Map<string, number>()
  /** 기기에 적어 두는 데 성공했는지 */
  safe = true

  constructor(userId: string) {
    this.prefix = `${ROOT}${userId}:`
    this.name = this.prefix + crypto.randomUUID()
  }

  /** 닫힌 탭이 남긴 것을 이어받으면 끝난다 */
  async start(hooks: Hooks) {
    const life = new AbortController()
    this.life = life
    this.hooks = hooks
    setActive(this)
    const { signal } = life
    navigator.locks
      ?.request(this.name, { signal }, () => new Promise<void>((free) => signal.addEventListener('abort', () => free())))
      .catch(() => {})
    window.addEventListener('online', () => this.wake(), { signal })
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && this.wake(), { signal })
    window.addEventListener(
      'storage',
      (e) => {
        if (navigator.locks && e.newValue && e.key?.startsWith(this.prefix)) void this.take(e.key, true)
      },
      { signal },
    )
    this.running.clear()
    this.watched = new Set()
    for (const op of this.ops) this.run(op)
    const left = names(this.prefix).filter((n) => n !== this.name)
    await Promise.race([
      Promise.all(left.map((n) => this.take(n, false))),
      new Promise((go) => setTimeout(go, 1000)),
    ])
  }

  /** 더 보내지 않는다. 기기에 적어 둔 것은 남는다 */
  stop() {
    this.life?.abort()
    this.life = null
    this.wake()
    if (active === this) setActive(null)
  }

  private async take(name: string, wait: boolean) {
    const life = this.life
    if (!life || name === this.name || this.watched.has(name)) return
    const adopt = () => {
      if (this.life !== life) return
      const ops = read(name)
      if (ops.length) {
        this.ops.push(...ops)
        this.persist()
        // 오래된 변경이 화면에 먼저 보인 뒤 전송을 시작한다
        this.hooks?.adopted(ops)
        for (const op of ops) this.run(op)
      }
      if (this.safe) drop(name)
    }
    if (!navigator.locks) return adopt()
    const { watched } = this
    watched.add(name)
    const { signal } = life
    try {
      const got = await navigator.locks.request(name, wait ? { signal } : { ifAvailable: true }, (lock) => {
        if (lock) adopt()
        return !!lock
      })
      watched.delete(name)
      // 다른 탭이 쓰는 중이면 그 탭이 닫힐 때 이어받는다
      if (!got) void this.take(name, true)
    } catch {
      watched.delete(name)
    }
  }

  private persist() {
    try {
      if (this.ops.length) localStorage.setItem(this.name, JSON.stringify(this.ops))
      else localStorage.removeItem(this.name)
      this.safe = true
    } catch {
      this.safe = false
    }
  }

  push(key: string, steps: Step[], strict = false) {
    const keys = new Set([key])
    for (const s of steps) {
      const ref = s.do === 'insert' ? s.row : s.do === 'update' ? s.patch : null
      if (ref?.parent_id) keys.add(ref.parent_id)
      if (ref?.after_id) keys.add(ref.after_id)
      if (s.do === 'repeat' && s.task) keys.add(s.task)
    }
    const deps = this.ops.filter((o) => keys.has(o.key) || (strict && o.steps.some(isTaskChange))).map((o) => o.id)
    const op: Op = { id: crypto.randomUUID(), key, steps, done: 0, deps, at: Date.now(), ...(strict ? { strict } : {}) }
    this.ops.push(op)
    this.persist()
    return this.life ? this.run(op) : Promise.resolve(false)
  }

  /** 아직 저장되지 않은 변경 */
  waiting = (key?: string) => (key === undefined ? [...this.ops] : this.ops.filter((o) => o.key === key))

  /** 새로고침하면 잃거나 곧 끝날 저장이 있는지 */
  busy = () => this.ops.some((o) => !this.safe || Date.now() - o.at < STUCK_MS)

  /** 다른 탭의 것까지 합친 저장 안 된 변경 수 */
  count = () =>
    this.ops.length + names(this.prefix).reduce((n, k) => n + (k === this.name ? 0 : read(k).length), 0)

  /** 바로 다시 보내 보고, 남은 수를 돌려준다 */
  async flush(ms: number) {
    const end = Date.now() + ms
    this.wake()
    while (this.count() > 0 && Date.now() < end) await new Promise((go) => setTimeout(go, 100))
    return this.count()
  }

  private wake() {
    for (const go of [...this.sleepers]) go()
  }

  private sleep(ms: number) {
    return new Promise<void>((done) => {
      const go = () => {
        clearTimeout(timer)
        this.sleepers.delete(go)
        done()
      }
      const timer = setTimeout(go, ms)
      this.sleepers.add(go)
    })
  }

  private run(op: Op) {
    const life = this.life
    const live = () => this.life === life
    const before = op.deps.map((id) => this.running.get(id) ?? true)
    const work = async () => {
      let ok = (await Promise.all(before)).every(Boolean) || !op.strict
      while (ok && op.done < op.steps.length) {
        for (let tries = 0; ; tries++) {
          // 로그아웃했거나 계정이 바뀌었으면 보내지 않는다
          if (!live()) return false
          try {
            await runStep(op.steps[op.done])
            if (live()) this.hooks?.offline(false)
            break
          } catch (e) {
            if (!(e instanceof RetryError)) {
              console.warn('저장 거절', e)
              ok = false
              break
            }
            if (live() && (e.unreachable || tries > 0)) this.hooks?.offline(true)
            await this.sleep(WAIT_MS[Math.min(tries, WAIT_MS.length - 1)])
          }
        }
        if (ok) op.done++
      }
      if (!live()) return false
      this.ops = this.ops.filter((o) => o !== op)
      this.running.delete(op.id)
      this.persist()
      if (ok) this.savedAt.set(op.key, Date.now())
      else {
        this.savedAt.delete(op.key)
        this.hooks?.refused(op)
      }
      return ok
    }
    const p = work()
    this.running.set(op.id, p)
    return p
  }
}


/** 로그아웃 전에 남은 변경을 보내 보고, 그래도 남은 수를 돌려준다 */
export const flushOutbox = (ms: number) => active?.flush(ms) ?? Promise.resolve(0)

/** 로그아웃하면 저장하지 못한 변경도 기기에 남기지 않는다 */
export function clearOutbox() {
  active?.stop()
  names(ROOT).forEach(drop)
}

/** 저장 중인 추가를 화면의 할 일로 */
export function rowToTask(row: Partial<Task> & { id: string; title: string }, userId: string, at: number): Task {
  const ts = new Date(at).toISOString()
  return {
    project_id: null,
    status: 'todo',
    scale: 'day',
    scheduled_date: null,
    target_week: null,
    target_month: null,
    target_year: null,
    life_stage: null,
    parent_id: null,
    after_id: null,
    sort_order: 0,
    rollover_count: 0,
    completed_at: null,
    created_at: ts,
    updated_at: ts,
    deleted_at: null,
    repeat_id: null,
    star_on: null,
    ...row,
    user_id: userId,
  }
}

/** 저장 안 된 변경을 한 할 일에 덧입힌다. 없애는 중이면 undefined */
export function overlay(task: Task | undefined, ops: Op[], userId: string): Task | undefined {
  let t = task
  for (const op of ops)
    for (const s of op.steps) {
      if (s.do === 'insert') t ??= rowToTask(s.row, userId, op.at)
      else if (s.do === 'update' && t) t = { ...t, ...(s.patch as TaskPatch) }
      else if (s.do === 'delete') t = undefined
    }
  return t
}

export function overlayRepeats(list: Repeat[], ops: Op[]): Repeat[] {
  let out = list
  for (const op of ops)
    for (const s of op.steps) {
      if (s.do === 'repeat') {
        const next = { id: s.id, title: s.title, ...s.rule }
        out = out.some((r) => r.id === s.id) ? out.map((r) => (r.id === s.id ? next : r)) : [...out, next]
      } else if (s.do === 'stop') out = out.filter((r) => r.id !== s.id)
    }
  return out
}
