import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Actions } from '../hooks/useAppData'
import { monthDay, weekdayKo } from '../lib/dates'
import type { Task } from '../lib/types'

const REASONS = ['시간 부족', '우선순위 밀림', '하기 싫음', '기타']

interface Props {
  /** 아직 정리하지 않은 지난 할 일 */
  items: Task[]
  today: string
  streak: number
  actions: Actions
}

export default function CleanupModal({ items, today, streak, actions }: Props) {
  const [acted, setActed] = useState(false)
  const [reasons, setReasons] = useState<Record<string, string>>({})

  const { checkIn } = actions
  // 확인 창에서 취소하면 목록에 남으므로, 실제로 모두 비었을 때 출석으로 인정한다
  const finished = acted && items.length === 0
  useEffect(() => {
    if (finished) checkIn('cleanup')
  }, [finished, checkIn])

  function handle(task: Task, kind: 'rollover' | 'done' | 'backlog' | 'drop') {
    const reason = reasons[task.id] || undefined
    if (kind === 'rollover') actions.moveTask(task, today, reason)
    else if (kind === 'done') actions.toggleDone(task)
    else if (kind === 'backlog') actions.moveTask(task, null, reason)
    else actions.dropTask(task, reason)
    setActed(true)
  }

  function rolloverAll() {
    for (const t of items) actions.moveTask(t, today, reasons[t.id] || undefined)
    setActed(true)
  }

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-card p-5 shadow-xl">
        <div>
          <h2 className="text-xl font-bold">어제 정리</h2>
          <p className="text-sm text-sub">
            {streak > 0 ? `🔥 ${streak}일 연속 중. ` : ''}정리를 마치면 오늘 출석이 인정됩니다.
          </p>
        </div>

        {items.length === 0 ? (
          <button
            onClick={() => actions.checkIn('confirm_empty')}
            className="w-full rounded-xl bg-accent py-3 font-semibold text-on-accent transition-colors hover:bg-accent-hover active:scale-[0.99]"
          >
            어제 완료 확인
          </button>
        ) : (
          <>
            <ul className="space-y-3">
              {items.map((t) => (
                <li key={t.id} className="space-y-2 rounded-xl border border-line bg-paper p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm">{t.title}</span>
                    <span className="shrink-0 text-xs text-sub">
                      {t.scheduled_date && `${monthDay(t.scheduled_date)}(${weekdayKo(t.scheduled_date)})`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                    <button
                      onClick={() => handle(t, 'rollover')}
                      className="rounded-lg bg-accent py-1.5 text-on-accent transition-colors hover:bg-accent-hover active:scale-[0.98]"
                    >
                      오늘로 이월
                    </button>
                    <button
                      onClick={() => handle(t, 'done')}
                      className="rounded-lg border border-accent bg-card py-1.5 font-medium text-accent transition-colors hover:bg-accent/10 active:scale-[0.98]"
                    >
                      완료했음
                    </button>
                    <button
                      onClick={() => handle(t, 'backlog')}
                      className="rounded-lg border border-line bg-card py-1.5 transition-colors hover:bg-line active:scale-[0.98]"
                    >
                      나중에
                    </button>
                    <button
                      onClick={() => handle(t, 'drop')}
                      className="rounded-lg border border-line bg-card py-1.5 text-danger transition-colors hover:bg-line active:scale-[0.98]"
                    >
                      포기
                    </button>
                  </div>
                  {t.rollover_count >= 1 && (
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      {REASONS.map((r) => (
                        <button
                          key={r}
                          onClick={() => setReasons((p) => ({ ...p, [t.id]: p[t.id] === r ? '' : r }))}
                          className={`rounded-full px-2.5 py-1 transition-colors ${
                            reasons[t.id] === r ? 'bg-warn text-on-accent' : 'border border-line bg-card'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <button
              onClick={rolloverAll}
              disabled={items.length === 0}
              className="w-full rounded-xl border border-line py-2 text-sm transition-colors hover:bg-paper disabled:opacity-50"
            >
              나머지 모두 오늘로 이월
            </button>
          </>
        )}
        <button onClick={() => void supabase.auth.signOut()} className="text-xs text-sub hover:text-ink">
          로그아웃
        </button>
      </div>
    </div>
  )
}
