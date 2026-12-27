import { useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Actions } from '../hooks/useAppData'
import { monthDay, weekdayKo } from '../lib/dates'
import { endSort } from '../lib/sort'
import type { Task } from '../lib/types'
import { IconRepeat } from './Icons'

const REASONS = ['시간 부족', '우선순위 밀림', '하기 싫음', '기타']

/** 이만큼 미룬 할 일에는 작게 나누기를 권한다 */
const TOO_BIG = 3

interface Props {
  /** 아직 정리하지 않은 지난 할 일 */
  items: Task[]
  todayList: Task[]
  today: string
  streak: number
  actions: Actions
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

const plain = 'rounded-lg border border-line bg-card py-1.5 transition-colors hover:bg-line active:scale-[0.98]'

export default function CleanupModal({ items, todayList, today, streak, actions }: Props) {
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [splitting, setSplitting] = useState<string | null>(null)

  /** 반복 할 일이 오늘 칸에도 있으면 이월하지 않고 건너뛴다 */
  const already = (t: Task) => !!t.repeat_id && todayList.some((x) => x.repeat_id === t.repeat_id)
  const toToday = (t: Task) => actions.moveTask(t, today, reasons[t.id] || undefined)

  function split(t: Task, steps: string[]) {
    toToday(t)
    for (const title of steps) actions.addNode({ title, scale: 'day', key: today, parent_id: t.id, sort_order: endSort() })
    setSplitting(null)
  }

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90dvh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-card p-5 shadow-xl">
        <div>
          <h2 className="text-xl font-bold">지난 할 일 정리</h2>
          <p className="text-sm text-sub">
            {streak > 0 ? `🔥 ${streak}일 연속 중. ` : ''}정리한 뒤 오늘 할 일을 하나 완료하면 출석입니다.
          </p>
        </div>
        <ul className="space-y-3">
          {items.map((t) => (
            <li key={t.id} className="space-y-2 rounded-xl border border-line bg-paper p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">
                  {t.title}
                  {t.repeat_id && <IconRepeat className="ml-1.5 inline h-3.5 w-3.5 align-[-2px] text-sub" />}
                </span>
                <span className="shrink-0 text-xs text-sub">
                  {t.scheduled_date && `${monthDay(t.scheduled_date)}(${weekdayKo(t.scheduled_date)})`}
                </span>
              </div>
              {splitting === t.id ? (
                <Splitter onSave={(s) => split(t, s)} onClose={() => setSplitting(null)} />
              ) : (
                <>
                  {t.rollover_count >= TOO_BIG && !already(t) && (
                    <div className="flex items-center gap-2 rounded-lg bg-accent/10 px-3 py-2 text-sm">
                      <span className="flex-1">{t.rollover_count}번 미뤘습니다. 작게 나누면 시작하기 쉽습니다.</span>
                      <button
                        onClick={() => setSplitting(t.id)}
                        className="shrink-0 rounded-lg bg-accent px-3 py-1.5 font-semibold text-on-accent"
                      >
                        작게 나누기
                      </button>
                    </div>
                  )}
                  <div className={`grid grid-cols-2 gap-2 text-sm ${already(t) ? '' : 'sm:grid-cols-4'}`}>
                    {!already(t) && (
                      <button
                        onClick={() => toToday(t)}
                        className="rounded-lg bg-accent py-1.5 text-on-accent transition-colors hover:bg-accent-hover active:scale-[0.98]"
                      >
                        오늘로 이월
                      </button>
                    )}
                    <button
                      onClick={() => actions.toggleDone(t)}
                      className="rounded-lg border border-accent bg-card py-1.5 font-medium text-accent transition-colors hover:bg-accent/10 active:scale-[0.98]"
                    >
                      완료했음
                    </button>
                    {!already(t) && (
                      <button
                        onClick={() => actions.moveTask(t, null, reasons[t.id] || undefined)}
                        className={plain}
                      >
                        대기
                      </button>
                    )}
                    <button
                      onClick={() => actions.dropTask(t, reasons[t.id] || undefined)}
                      className={`${plain} ${already(t) ? '' : 'text-danger'}`}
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
                          className={`rounded-full px-2.5 py-1 transition-colors ${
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
        <button
          onClick={() => {
            for (const t of items) if (already(t)) actions.dropTask(t)
            else toToday(t)
          }}
          className="w-full rounded-xl border border-line py-2 text-sm transition-colors hover:bg-paper"
        >
          나머지 모두 오늘로 이월
        </button>
        <button onClick={() => void supabase.auth.signOut()} className="text-xs text-sub hover:text-ink">
          로그아웃
        </button>
      </div>
    </div>
  )
}
