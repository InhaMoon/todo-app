import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { saveDayStart } from '../lib/actions'
import { computeStreak } from '../lib/dates'
import { useAppData } from '../hooks/useAppData'
import TodayView from './TodayView'
import CleanupModal from './CleanupModal'
import BacklogView from './BacklogView'

export default function Main({ userId, email }: { userId: string; email: string }) {
  const d = useAppData()
  const [showSettings, setShowSettings] = useState(false)
  const [tab, setTab] = useState<'today' | 'backlog'>('today')
  const { streak, checkedToday } = computeStreak(d.checkinDates, d.today)

  async function changeDayStart(h: number) {
    await saveDayStart(userId, h)
    await d.reload()
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="text-lg font-bold">Todo</span>
          <span
            className={`rounded-full px-3 py-1 text-sm ${
              checkedToday ? 'bg-accent/10 text-accent' : 'bg-warn/10 text-warn'
            }`}
          >
            🔥 {streak}일 · {checkedToday ? '오늘 출석 ✓' : '오늘 출석 전'}
          </span>
        </div>
        <button onClick={() => setShowSettings((v) => !v)} className="text-sm text-sub hover:text-ink">
          설정
        </button>
      </header>

      {import.meta.env.DEV && (
        <div className="flex flex-wrap items-center gap-2 border-b border-dashed border-line px-4 py-2 text-xs text-sub">
          <span>DEBUG 날짜: {d.today} ({d.dayOffset >= 0 ? '+' : ''}{d.dayOffset}일)</span>
          <button onClick={() => d.setDayOffset(d.dayOffset - 1)} className="rounded bg-paper px-2 py-1 hover:bg-line">◀ 하루 전</button>
          <button onClick={() => d.setDayOffset(d.dayOffset + 1)} className="rounded bg-paper px-2 py-1 hover:bg-line">하루 후 ▶</button>
          <button onClick={() => d.setDayOffset(0)} className="rounded bg-paper px-2 py-1 hover:bg-line">오늘로</button>
        </div>
      )}

      {showSettings && (
        <div className="mx-auto max-w-xl space-y-3 border-b border-line p-4 text-sm">
          <div className="text-sub">{email}</div>
          <label className="flex items-center gap-2">
            하루 시작 시각
            <select
              value={d.dayStartHour}
              onChange={(e) => void changeDayStart(Number(e.target.value))}
              className="rounded bg-card border border-line px-2 py-1"
            >
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </label>
          <button onClick={() => void supabase.auth.signOut()} className="text-danger hover:text-danger">
            로그아웃
          </button>
        </div>
      )}

      <nav className="mx-auto flex max-w-xl gap-1 px-4 pt-3 text-sm">
        {(['today', 'backlog'] as const).map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-full px-4 py-1.5 ${
              tab === k ? 'bg-accent text-white' : 'text-sub hover:text-ink'
            }`}
          >
            {k === 'today' ? '오늘' : `백로그 ${d.backlog.length}`}
          </button>
        ))}
      </nav>

      {d.error && <p className="p-4 text-warn">{d.error}</p>}
      {d.ready && tab === 'today' && <TodayView tasks={d.todayTasks} dropped={d.droppedTasks} today={d.today} reload={d.reload} />}
      {d.ready && tab === 'backlog' && (
        <BacklogView tasks={d.backlog} today={d.today} reload={d.reload} />
      )}
      {d.ready && !checkedToday && (
        <CleanupModal
          key={d.today}
          initial={d.overdue}
          today={d.today}
          streak={streak}
          onFinished={d.reload}
        />
      )}
    </div>
  )
}
