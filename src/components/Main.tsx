import { useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { computeStreak } from '../lib/dates'
import { useAppData } from '../hooks/useAppData'
import { buildTree, computeStats } from '../lib/tree'
import TodayView from './TodayView'
import PlanView from './PlanView'
import NodeSheet from './NodeSheet'
import BacklogView from './BacklogView'
import CleanupModal from './CleanupModal'
import StreakCard from './StreakCard'

export default function Main({ userId, email }: { userId: string; email: string }) {
  const d = useAppData(userId)
  const [showSettings, setShowSettings] = useState(false)
  const [tab, setTab] = useState<'planner' | 'plan' | 'backlog'>('planner')
  const [sheetId, setSheetId] = useState<string | null>(null)
  const { streak, checkedToday } = computeStreak(d.checkinDates, d.today)

  const tree = useMemo(() => buildTree(d.tasks), [d.tasks])
  const stats = useMemo(() => computeStats(tree), [tree])
  const openNode = (t: { id: string }) => setSheetId(t.id)

  const backlog = useMemo(
    () => d.tasks.filter((t) => t.scale === 'day' && t.status === 'todo' && !t.scheduled_date),
    [d.tasks],
  )
  const overdue = useMemo(
    () => d.tasks.filter((t) => t.scale === 'day' && t.status === 'todo' && t.scheduled_date && t.scheduled_date < d.today),
    [d.tasks, d.today],
  )
  const todayList = useMemo(
    () => d.tasks.filter((t) => t.scale === 'day' && t.scheduled_date === d.today && t.status !== 'dropped'),
    [d.tasks, d.today],
  )
  const todayDone = todayList.filter((t) => t.status === 'done').length

  return (
    <div className="flex h-dvh w-full flex-col bg-paper text-ink">
      <header className="order-[-2] flex items-center gap-3 border-b border-line px-3 py-2">
        <div className="hidden flex-1 md:block" />
        <div className="flex flex-1 items-center justify-between gap-4">
          <span className="text-lg font-bold">Todo</span>
          <StreakCard checkinDates={d.checkinDates} today={d.today} done={todayDone} total={todayList.length} />
        </div>
        <div className="flex justify-end md:flex-1">
          <button onClick={() => setShowSettings(true)} className="shrink-0 rounded-lg px-2 py-1.5 text-sm text-sub hover:bg-card hover:text-ink">
            설정
          </button>
        </div>
      </header>

      {import.meta.env.DEV && (
        <div className="flex flex-wrap items-center gap-2 border-b border-dashed border-line px-3 py-1.5 text-xs text-sub">
          <span>
            DEBUG 날짜: {d.today} ({d.dayOffset >= 0 ? '+' : ''}
            {d.dayOffset}일)
          </span>
          <button onClick={() => d.setDayOffset(d.dayOffset - 1)} className="rounded bg-card border border-line px-2 py-0.5 hover:bg-line">
            ◀ 하루 전
          </button>
          <button onClick={() => d.setDayOffset(d.dayOffset + 1)} className="rounded bg-card border border-line px-2 py-0.5 hover:bg-line">
            하루 후 ▶
          </button>
          <button onClick={() => d.setDayOffset(0)} className="rounded bg-card border border-line px-2 py-0.5 hover:bg-line">
            오늘로
          </button>
        </div>
      )}

      {showSettings && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowSettings(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-2xl bg-card p-5 text-sm shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">설정</h2>
              <button onClick={() => setShowSettings(false)} className="rounded-lg px-2 py-1 text-sub hover:bg-paper">
                닫기
              </button>
            </div>
            <div className="text-sub">{email}</div>
            <label className="flex items-center justify-between gap-2">
              하루 시작 시각
              <select
                value={d.dayStartHour}
                onChange={(e) => d.actions.saveDayStart(Number(e.target.value))}
                className="rounded border border-line bg-paper px-2 py-1.5"
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => void supabase.auth.signOut()} className="text-danger">
              로그아웃
            </button>
          </div>
        </div>
      )}

      {d.error && (
        <div className="flex items-center justify-between bg-warn/10 px-4 py-2 text-sm text-warn">
          <span>{d.error}</span>
          <button onClick={d.clearError}>닫기</button>
        </div>
      )}

      {!d.ready ? (
        <div className="flex flex-1 gap-3 overflow-hidden p-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-full flex-1 animate-pulse rounded-2xl bg-line/60" />
          ))}
        </div>
      ) : tab === 'planner' ? (
        <TodayView
          tasks={d.tasks}
          events={d.events}
          tree={tree}
          stats={stats}
          today={d.today}
          actions={d.actions}
          onOpen={openNode}
        />
      ) : (
        <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
          {tab === 'plan' ? (
            <PlanView tasks={d.tasks} tree={tree} stats={stats} today={d.today} actions={d.actions} onOpen={openNode} />
          ) : (
            <BacklogView tasks={backlog} tree={tree} today={d.today} actions={d.actions} onOpen={openNode} />
          )}
        </div>
      )}

      <nav className="flex border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:order-[-1] md:justify-center md:gap-2 md:border-b md:border-t-0 md:px-3 md:pb-0">
        {(
          [
            ['planner', '플래너'],
            ['plan', '계획'],
            ['backlog', `나중에 ${backlog.length}`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`flex-1 py-3 text-sm font-medium transition-colors md:flex-none md:px-6 md:py-2 ${
              tab === k ? 'text-accent' : 'text-sub hover:text-ink'
            }`}
          >
            {label}
            {tab === k && <span className="mx-auto mt-1 block h-0.5 w-8 rounded bg-accent" />}
          </button>
        ))}
      </nav>

      {sheetId && (
        <NodeSheet
          taskId={sheetId}
          tasks={d.tasks}
          tree={tree}
          stats={stats}
          today={d.today}
          actions={d.actions}
          onOpen={openNode}
          onClose={() => setSheetId(null)}
        />
      )}

      {d.ready && !checkedToday && (
        <CleanupModal key={d.today} initial={overdue} today={d.today} streak={streak} actions={d.actions} />
      )}
    </div>
  )
}
