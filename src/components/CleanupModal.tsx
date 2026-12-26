import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { backlogTask, checkIn, dropTask, rolloverTask } from '../lib/actions'
import type { Task } from '../lib/types'

const REASONS = ['시간 부족', '우선순위 밀림', '하기 싫음', '기타']

interface Props {
  initial: Task[]
  today: string
  streak: number
  onFinished: () => Promise<void>
}

export default function CleanupModal({ initial, today, streak, onFinished }: Props) {
  const [items, setItems] = useState<Task[]>(initial)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function guarded(fn: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }

  async function finish(kind: 'cleanup' | 'confirm_empty') {
    await checkIn(today, kind)
    await onFinished()
  }

  function handle(task: Task, action: typeof rolloverTask) {
    return guarded(async () => {
      await action(task, today, reasons[task.id])
      const remaining = items.filter((t) => t.id !== task.id)
      setItems(remaining)
      if (remaining.length === 0) await finish('cleanup')
    })
  }

  function rolloverAll() {
    return guarded(async () => {
      await Promise.all(items.map((t) => rolloverTask(t, today, reasons[t.id])))
      setItems([])
      await finish('cleanup')
    })
  }

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-card border border-line p-5 space-y-4">
        <div>
          <h2 className="text-xl font-bold">어제 정리</h2>
          <p className="text-sm text-sub">
            {streak > 0 ? `🔥 ${streak}일 연속 중. ` : ''}정리를 마치면 오늘 출석이 인정됩니다.
          </p>
        </div>

        {initial.length === 0 ? (
          <button
            disabled={busy}
            onClick={() => void guarded(() => finish('confirm_empty'))}
            className="w-full rounded bg-accent text-white py-3 font-semibold hover:bg-accent-hover disabled:opacity-50"
          >
            어제 완료 확인
          </button>
        ) : (
          <>
            <ul className="space-y-3">
              {items.map((t) => (
                <li key={t.id} className="rounded bg-paper p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span>{t.title}</span>
                    <span className="shrink-0 text-xs text-sub">
                      {t.scheduled_date}
                      {t.rollover_count > 0 && ` · 이월 ${t.rollover_count}`}
                    </span>
                  </div>
                  <div className="flex gap-2 text-sm">
                    <button
                      disabled={busy}
                      onClick={() => void handle(t, rolloverTask)}
                      className="flex-1 rounded bg-accent text-white py-1.5 hover:bg-accent-hover disabled:opacity-50"
                    >
                      오늘로 이월
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => void handle(t, backlogTask)}
                      className="flex-1 rounded bg-paper border border-line py-1.5 hover:bg-line disabled:opacity-50"
                    >
                      보류
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => void handle(t, dropTask)}
                      className="flex-1 rounded bg-paper border border-line py-1.5 text-danger hover:bg-line disabled:opacity-50"
                    >
                      포기
                    </button>
                  </div>
                  {t.rollover_count >= 1 && (
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      {REASONS.map((r) => (
                        <button
                          key={r}
                          onClick={() =>
                            setReasons((p) => ({ ...p, [t.id]: p[t.id] === r ? '' : r }))
                          }
                          className={`rounded-full px-2.5 py-1 ${
                            reasons[t.id] === r ? 'bg-warn text-white' : 'bg-paper border border-line'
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
              disabled={busy || items.length === 0}
              onClick={() => void rolloverAll()}
              className="w-full rounded border border-line py-2 hover:bg-paper disabled:opacity-50"
            >
              나머지 모두 오늘로 이월
            </button>
          </>
        )}
        {error && <p className="text-sm text-warn">{error}</p>}
        <button
          onClick={() => void supabase.auth.signOut()}
          className="text-xs text-sub hover:text-ink"
        >
          로그아웃
        </button>
      </div>
    </div>
  )
}
