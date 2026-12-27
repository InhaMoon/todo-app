import { useRef, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { addDays, monthStart, weekStart, weekdayKo, yearStart } from '../lib/dates'
import { releaseLinks } from '../lib/chain'
import { SCALE_RANK, periodLabel, shiftKey, type Tree } from '../lib/tree'
import type { Scale, Task } from '../lib/types'
import { IconX } from './Icons'

export type SendTo = 'day' | 'plan' | 'both'

interface Props {
  task: Task
  to: SendTo
  today: string
  tree: Tree
  actions: Actions
  onClose: () => void
}

const btn =
  'flex flex-col items-center rounded-xl border border-line bg-paper px-1 py-2.5 text-sm font-semibold transition-all hover:border-accent hover:text-accent active:scale-95'

/** 대기 할 일을 일일계획의 날짜나 장기계획의 기간으로 넘기는 창 */
export default function SendSheet({ task, to, today, tree, actions, onClose }: Props) {
  const [date, setDate] = useState('')
  /** 꾹 누르던 손을 뗀 것이 바깥 누르기로 처리되지 않게, 창이 열린 뒤 새로 누른 것만 센다 */
  const pressed = useRef(false)

  const toDay = (d: string) => {
    actions.moveTask(task, d)
    onClose()
  }
  const toPlan = (scale: Scale, key: string) => {
    for (const [id, after] of releaseLinks([...tree.byId.values()], task.id)) actions.patchTask(id, { after_id: after })
    // 더 작은 단위의 계획 아래에는 둘 수 없으므로 그때만 상위에서 떼어 낸다
    const up = task.parent_id ? tree.byId.get(task.parent_id) : undefined
    actions.toPlan(task, scale, key, up && SCALE_RANK[up.scale] >= SCALE_RANK[scale] ? up.id : null)
    onClose()
  }

  const days = ['오늘', '내일', '모레'].map((label, i) => ({ label, key: addDays(today, i) }))
  const plans: { scale: Scale; key: string }[] = [
    { scale: 'week', key: weekStart(today) },
    { scale: 'week', key: shiftKey('week', weekStart(today), 1) },
    { scale: 'month', key: monthStart(today) },
    { scale: 'month', key: shiftKey('month', monthStart(today), 1) },
    { scale: 'year', key: yearStart(today) },
    { scale: 'year', key: shiftKey('year', yearStart(today), 1) },
  ]

  return (
    <div
      className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 md:items-center"
      onPointerDown={() => {
        pressed.current = true
      }}
      onClick={() => pressed.current && onClose()}
    >
      <div
        role="dialog"
        aria-label="넘기기"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-2xl bg-card p-4 pb-6 shadow-xl md:rounded-2xl"
      >
        <div className="flex items-start gap-2">
          <h2 className="min-w-0 flex-1 break-words py-1 text-lg font-bold leading-snug">{task.title}</h2>
          <button
            onClick={onClose}
            aria-label="닫기"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-paper"
          >
            <IconX className="h-5 w-5" />
          </button>
        </div>
        {to !== 'plan' && (
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-accent">일일계획으로</h3>
            <div className="grid grid-cols-3 gap-2">
              {days.map((d) => (
                <button key={d.key} onClick={() => toDay(d.key)} className={btn}>
                  {d.label}
                  <span className="text-xs font-normal text-sub">
                    {periodLabel('day', d.key, today).main}({weekdayKo(d.key)})
                  </span>
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (date) toDay(date)
              }}
              className="flex gap-2"
            >
              <input
                type="date"
                aria-label="다른 날짜"
                value={date}
                min={today}
                onChange={(e) => setDate(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
              />
              <button
                disabled={!date}
                className="shrink-0 rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent disabled:opacity-40"
              >
                이 날로
              </button>
            </form>
          </section>
        )}
        {to !== 'day' && (
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-accent">장기계획으로</h3>
            <div className="grid grid-cols-2 gap-2">
              {plans.map((p) => {
                const l = periodLabel(p.scale, p.key, today)
                return (
                  <button key={p.scale + p.key} onClick={() => toPlan(p.scale, p.key)} className={btn}>
                    {l.rel}
                    <span className="text-xs font-normal text-sub">{l.main}</span>
                  </button>
                )
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
