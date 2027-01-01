import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Actions } from '../hooks/useAppData'
import { useDialog } from '../hooks/useDialog'
import { monthDay, weekdayKo } from '../lib/dates'
import { UNDO_MS, useRecentDrops } from '../lib/drops'
import { endSort } from '../lib/sort'
import { descendants, type Tree } from '../lib/tree'
import type { Task } from '../lib/types'
import { IconRepeat } from './Icons'
import { UndoRow } from './UndoDrop'

/** 상위 바로 아래에 그 하위가 오게 늘어놓는다 */
function parentFirst(list: Task[]): Task[] {
  const here = new Set(list.map((t) => t.id))
  const kids = new Map<string, Task[]>()
  for (const t of list) {
    const up = t.parent_id && here.has(t.parent_id) ? t.parent_id : ''
    kids.set(up, [...(kids.get(up) ?? []), t])
  }
  const walk = (id: string): Task[] => (kids.get(id) ?? []).flatMap((t) => [t, ...walk(t.id)])
  return walk('')
}

const REASONS = ['시간 부족', '우선순위 밀림', '하기 싫음', '기타']

/** 이만큼 미룬 할 일에는 작게 나누기를 권한다 */
const TOO_BIG = 3

interface Props {
  /** 아직 정리하지 않은 지난 할 일 */
  items: Task[]
  todayList: Task[]
  tree: Tree
  today: string
  streak: number
  actions: Actions
  /** 하위를 묻지 않고 건너뛴다 */
  onSkip: (list: Task[]) => void
  /** 다 정리한 뒤에도 실행 취소를 보여 주려고 창을 붙잡아 둔다 */
  onHold: (on: boolean) => void
  onUndo: () => void
}

/** 방금 한 정리 */
interface Batch {
  title: string
  note: string
  /** 여러 개를 한꺼번에 정리함. 하나씩 한 것은 마지막 것만 보여 준다 */
  many: boolean
  was: Task[]
}

/** 큰 할 일을 오늘 할 작은 단계들로 나눈다 */
function Splitter({ onSave, onClose }: { onSave: (steps: string[]) => void; onClose: () => void }) {
  const [steps, setSteps] = useState(['', ''])
  const filled = steps.map((s) => s.trim()).filter(Boolean)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (filled.length) onSave(filled)
      }}
      className="space-y-1.5"
    >
      {steps.map((s, i) => (
        <input
          key={i}
          autoFocus={i === 0}
          value={s}
          onChange={(e) => {
            const next = steps.map((x, k) => (k === i ? e.target.value : x))
            setSteps(next.at(-1)?.trim() && next.length < 6 ? [...next, ''] : next)
          }}
          placeholder={i === 0 ? '5분 안에 시작할 수 있는 첫 단계' : `${i + 1}번째 단계`}
          className="w-full rounded-lg border border-line bg-card px-3 py-2 text-sm outline-none focus:border-accent"
        />
      ))}
      <div className="flex gap-2 text-sm">
        <button
          disabled={!filled.length}
          className="flex-1 rounded-lg bg-accent py-2 font-semibold text-on-accent disabled:opacity-40"
        >
          {filled.length ? `${filled.length}단계로 나눠 오늘 하기` : '단계를 적어 주세요'}
        </button>
        <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sub">
          취소
        </button>
      </div>
    </form>
  )
}

const dayLabel = (d: string) => `${monthDay(d)}(${weekdayKo(d)})`

/** 밀린 반복에서 처음에 보여 주는 날 수 */
const RECENT = 14

const plain = 'min-h-10 rounded-lg border border-line bg-card transition-colors hover:bg-line active:scale-[0.98]'

/** 여러 날 밀린 반복 할 일. 한 날만 골라 완료하고 나머지는 건너뛴다 */
function RepeatCard({
  list,
  hasToday,
  onFinish,
}: {
  list: Task[]
  hasToday: boolean
  /** keep = 오늘 할 것, did = 실제로 한 날 */
  onFinish: (keep: Task | null, did: ReadonlySet<string>) => void
}) {
  const [did, setDid] = useState<ReadonlySet<string>>(() => new Set())
  const [all, setAll] = useState(false)
  const last = list[0]
  return (
    <li className="space-y-2 rounded-xl border border-line bg-paper p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm">
          {last.title}
          <IconRepeat className="ml-1.5 inline h-3.5 w-3.5 align-[-2px] text-sub" />
        </span>
        <span className="shrink-0 text-xs text-sub">{list.length}번 밀림</span>
      </div>
      <p className="text-xs text-sub">실제로 한 날이 있으면 누르세요.</p>
      <div className="flex flex-wrap gap-1.5">
        {!all && list.length > RECENT && (
          <button onClick={() => setAll(true)} className="min-h-10 rounded-full px-3 text-xs text-accent">
            이전 {list.length - RECENT}번 보기
          </button>
        )}
        {(all ? list : list.slice(0, RECENT)).toReversed().map((t) => (
          <button
            key={t.id}
            aria-pressed={did.has(t.id)}
            onClick={() =>
              setDid((prev) => {
                const next = new Set(prev)
                if (!next.delete(t.id)) next.add(t.id)
                return next
              })
            }
            className={`min-h-10 rounded-full px-3 text-xs transition-colors ${
              did.has(t.id) ? 'bg-accent text-on-accent' : 'border border-line bg-card'
            }`}
          >
            {dayLabel(t.scheduled_date as string)}
          </button>
        ))}
      </div>
      <div className="flex gap-2 text-sm">
        {!hasToday && !did.has(last.id) && (
          <button
            onClick={() => onFinish(last, did)}
            className="min-h-10 flex-1 rounded-lg bg-accent text-on-accent transition-colors hover:bg-accent-hover active:scale-[0.98]"
          >
            오늘 하기
          </button>
        )}
        <button onClick={() => onFinish(null, did)} className={`flex-1 ${plain}`}>
          {did.size === 0
            ? '모두 건너뛰기'
            : did.size === list.length
              ? '모두 완료'
              : `${did.size}일 완료, 나머지 건너뛰기`}
        </button>
      </div>
    </li>
  )
}

export default function CleanupModal({
  items,
  todayList,
  tree,
  today,
  streak,
  actions,
  onSkip,
  onHold,
  onUndo,
}: Props) {
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const box = useDialog<HTMLDivElement>()
  const [splitting, setSplitting] = useState<string | null>(null)

  /** 반복 할 일이 오늘 칸에도 있으면 이월하지 않고 건너뛴다 */
  const already = (t: Task) => !!t.repeat_id && todayList.some((x) => x.repeat_id === t.repeat_id)
  const toToday = (t: Task) => actions.moveTask(t, today, reasons[t.id] || undefined)

  const { items: recent, moves, undoAll, undoMove } = useRecentDrops()
  const [batch, setBatch] = useState<Batch | null>(null)
  const empty = items.length === 0
  const close = useCallback(() => {
    setBatch(null)
    onHold(false)
  }, [onHold])
  useEffect(() => {
    if (!batch) return
    const id = setTimeout(close, UNDO_MS)
    return () => clearTimeout(id)
  }, [batch, empty, close])
  useEffect(() => {
    if (!empty) return
    // 누른 단추가 사라지면 포커스가 창 밖으로 나가므로 되찾는다
    box.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [empty, close, box])

  /** 정리하면서 되돌릴 수 있게 전 모습을 적어 둔다. 상위와 함께 끝내거나 포기한 하위도 포함한다 */
  const act = (list: Task[], title: string, note: string, run: () => void, many = false) => {
    const was = new Map(list.map((t) => [t.id, t]))
    for (const t of list)
      for (const id of descendants(tree, t.id)) {
        const k = tree.byId.get(id)
        if (k && !was.has(id) && !recent.has(id) && !moves.has(id)) was.set(id, k)
      }
    setBatch({ title, note, many, was: [...was.values()] })
    onHold(true)
    run()
  }
  const undo = () => {
    if (!batch) return
    const ids = batch.was.map((t) => t.id)
    undoAll(ids.filter((id) => recent.has(id)))
    for (const id of ids) if (moves.has(id)) undoMove(id)
    for (const t of batch.was)
      if (t.status === 'todo' && tree.byId.get(t.id)?.status === 'done')
        actions.patchTask(t.id, { status: 'todo', completed_at: null })
    close()
    onUndo()
  }

  /** 밀린 반복은 가장 가까운 날 것 하나만 오늘로 옮기고 나머지는 건너뛴다 */
  const carry = (list: Task[]) => {
    const newest = new Map<string, Task>()
    for (const t of list) {
      const n = t.repeat_id ? newest.get(t.repeat_id) : undefined
      if (t.repeat_id && !already(t) && (!n || (t.scheduled_date ?? '') > (n.scheduled_date ?? '')))
        newest.set(t.repeat_id, t)
    }
    const go = list.filter((t) => !t.repeat_id || newest.get(t.repeat_id) === t)
    sweep(list, go, today, '오늘로 옮김')
  }
  const sweep = (list: Task[], go: Task[], to: string | null, note: string) => {
    const skip = list.filter((t) => !go.includes(t))
    const title = [go.length ? `할 일 ${go.length}개` : '', skip.length ? `반복 ${skip.length}개 건너뜀` : '']
    act(
      list,
      title.filter(Boolean).join(' · '),
      go.length ? note : '',
      () => {
        onSkip(skip)
        for (const t of go) actions.moveTask(t, to, reasons[t.id] || undefined)
      },
      true,
    )
  }
  const finish = (list: Task[], keep: Task | null, did: ReadonlySet<string>) =>
    act(
      list,
      list[0].title,
      keep ? '오늘로 옮김' : did.size ? '정리함' : '건너뜀',
      () => {
        if (keep) actions.moveTask(keep, today)
        for (const t of list)
          if (t !== keep && did.has(t.id))
            actions.patchTask(t.id, { status: 'done', completed_at: new Date().toISOString() })
        onSkip(list.filter((t) => t !== keep && !did.has(t.id)))
      },
      true,
    )

  /** 두 번 넘게 밀린 반복은 한 장으로 묶고, 나머지는 가까운 날부터 날짜별로 나눈다 */
  const { repeats, days } = useMemo(() => {
    const byRepeat = new Map<string, Task[]>()
    const byDay = new Map<string, Task[]>()
    const put = (m: Map<string, Task[]>, k: string, t: Task) => {
      const a = m.get(k)
      if (a) a.push(t)
      else m.set(k, [t])
    }
    const sorted = [...items].sort(
      (a, b) => (b.scheduled_date ?? '').localeCompare(a.scheduled_date ?? '') || a.sort_order - b.sort_order,
    )
    for (const t of sorted) if (t.repeat_id) put(byRepeat, t.repeat_id, t)
    for (const t of sorted)
      if (!t.repeat_id || byRepeat.get(t.repeat_id)?.length === 1) put(byDay, t.scheduled_date as string, t)
    return {
      repeats: [...byRepeat.values()].filter((l) => l.length > 1),
      days: [...byDay].map(([d, l]) => [d, parentFirst(l)] as const),
    }
  }, [items])
  const dates = new Set(items.map((t) => t.scheduled_date)).size

  function split(t: Task, steps: string[]) {
    close()
    toToday(t)
    for (const title of steps)
      actions.addNode({ title, scale: 'day', key: today, parent_id: t.id, sort_order: endSort() })
    setSplitting(null)
  }

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4" onClick={empty ? close : undefined}>
      <div
        ref={box}
        onClick={(e) => e.stopPropagation()}
        tabIndex={-1}
        role="dialog"
        aria-label="지난 할 일 정리"
        className="outline-none max-h-[90dvh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-card p-5 shadow-xl"
      >
        <div>
          <h2 className="text-xl font-bold">지난 할 일 정리</h2>
          {!empty && (
            <p className="text-sm text-sub">
              {dates > 1 ? `${dates}일 동안 밀린 할 일 ${items.length}개입니다. ` : ''}
              {streak > 0 ? `🔥 ${streak}일 연속 중. ` : ''}정리한 뒤 Top 3를 고르고 하나를 완료하면 출석입니다.
            </p>
          )}
        </div>
        {batch && (batch.many || empty) && (
          <div role="status" className="rounded-xl bg-danger/10 px-3 py-2">
            <UndoRow
              key={`${batch.was[0]?.id}${batch.was.length}${empty}`}
              title={batch.title}
              note={batch.note}
              onUndo={undo}
            />
          </div>
        )}
        {empty && (
          <button onClick={close} className={`w-full text-sm ${plain}`}>
            닫기
          </button>
        )}
        {items.length > 1 && (
          <div className="grid grid-cols-2 gap-2 text-sm">
            <button onClick={() => carry(items)} className={plain}>
              모두 오늘로 이월
            </button>
            <button
              onClick={() =>
                sweep(
                  items,
                  items.filter((t) => !t.repeat_id),
                  null,
                  '대기로 옮김',
                )
              }
              className={plain}
            >
              모두 대기로
            </button>
          </div>
        )}
        {repeats.length > 0 && (
          <ul className="space-y-3">
            {repeats.map((l) => (
              <RepeatCard
                key={l[0].repeat_id}
                list={l}
                hasToday={already(l[0])}
                onFinish={(keep, did) => finish(l, keep, did)}
              />
            ))}
          </ul>
        )}
        {days.map(([day, list]) => (
          <section key={day} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold">
                {dayLabel(day)} <span className="font-normal text-sub">{list.length}개</span>
              </h3>
              {dates > 1 && list.length > 1 && (
                <button
                  onClick={() => carry(list)}
                  className="min-h-10 rounded-lg px-2 text-xs text-accent hover:bg-paper"
                >
                  이날 모두 오늘로
                </button>
              )}
            </div>
            <ul className="space-y-3">
              {list.map((t) => (
                <li key={t.id} className="space-y-2 rounded-xl border border-line bg-paper p-3">
                  {t.parent_id && tree.byId.has(t.parent_id) && (
                    <p className="truncate text-xs text-sub">{tree.byId.get(t.parent_id)?.title} 의 하위</p>
                  )}
                  <p className="text-sm">
                    {t.title}
                    {t.repeat_id && <IconRepeat className="ml-1.5 inline h-3.5 w-3.5 align-[-2px] text-sub" />}
                  </p>
                  {splitting === t.id ? (
                    <Splitter onSave={(s) => split(t, s)} onClose={() => setSplitting(null)} />
                  ) : (
                    <>
                      {t.rollover_count >= TOO_BIG && !already(t) && (
                        <div className="flex items-center gap-2 rounded-lg bg-accent/10 px-3 py-2 text-sm">
                          <span className="flex-1">
                            {t.rollover_count}번 미뤘습니다. 작게 나누면 시작하기 쉽습니다.
                          </span>
                          <button
                            onClick={() => setSplitting(t.id)}
                            className="min-h-10 shrink-0 rounded-lg bg-accent px-3 font-semibold text-on-accent"
                          >
                            작게 나누기
                          </button>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2 text-sm">
                        {!already(t) && (
                          <button
                            onClick={() => act([t], t.title, '오늘로 옮김', () => toToday(t))}
                            className="min-h-10 grow basis-[calc(50%-0.25rem)] rounded-lg bg-accent text-on-accent transition-colors hover:bg-accent-hover active:scale-[0.98] sm:basis-0"
                          >
                            오늘로 이월
                          </button>
                        )}
                        <button
                          onClick={() => act([t], t.title, '완료함', () => actions.toggleDone(t))}
                          className="min-h-10 grow basis-[calc(50%-0.25rem)] rounded-lg border border-accent bg-card font-medium text-accent transition-colors hover:bg-accent/10 active:scale-[0.98] sm:basis-0"
                        >
                          완료했음
                        </button>
                        {!already(t) && (
                          <button
                            onClick={() =>
                              act([t], t.title, '대기로 옮김', () =>
                                actions.moveTask(t, null, reasons[t.id] || undefined),
                              )
                            }
                            className={`grow sm:basis-0 ${plain}`}
                          >
                            대기
                          </button>
                        )}
                        <button
                          onClick={() =>
                            act([t], t.title, already(t) ? '건너뜀' : '포기함', () =>
                              actions.dropTask(t, reasons[t.id] || undefined),
                            )
                          }
                          className={`${plain} ${already(t) ? 'grow' : 'ml-4 w-20 text-danger'}`}
                        >
                          {already(t) ? '건너뛰기' : '포기'}
                        </button>
                      </div>
                      {t.rollover_count >= 1 && (
                        <div className="flex flex-wrap gap-1.5 text-xs">
                          {REASONS.map((r) => (
                            <button
                              key={r}
                              onClick={() => setReasons((p) => ({ ...p, [t.id]: p[t.id] === r ? '' : r }))}
                              className={`min-h-10 rounded-full px-3 transition-colors ${
                                reasons[t.id] === r ? 'bg-warn text-on-accent' : 'border border-line bg-card'
                              }`}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!empty && (
          <button onClick={() => void supabase.auth.signOut()} className="min-h-10 text-xs text-sub hover:text-ink">
            로그아웃
          </button>
        )}
      </div>
    </div>
  )
}
