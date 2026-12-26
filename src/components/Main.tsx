import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { computeStreak } from '../lib/dates'
import { useAppData } from '../hooks/useAppData'
import { buildTree, computeStats, descendants } from '../lib/tree'
import { THEMES, applyTheme, loadTheme } from '../lib/theme'
import type { Task } from '../lib/types'
import TodayView from './TodayView'
import PlanView from './PlanView'
import NodeSheet from './NodeSheet'
import BacklogView from './BacklogView'
import CleanupModal from './CleanupModal'
import StreakCard from './StreakCard'

/** 포기 후 실행 취소를 누를 수 있는 시간 */
const UNDO_MS = 10_000

export default function Main({ userId, email }: { userId: string; email: string }) {
  const d = useAppData(userId)
  const [showSettings, setShowSettings] = useState(false)
  const [tab, setTab] = useState<'planner' | 'plan' | 'backlog'>('planner')
  const [sheetId, setSheetId] = useState<string | null>(null)
  const { streak, checkedToday } = computeStreak(d.checkinDates, d.today)

  const tree = useMemo(() => buildTree(d.tasks), [d.tasks])
  const stats = useMemo(() => computeStats(tree), [tree])

  const [theme, setTheme] = useState(loadTheme)
  /** 하위가 남은 채로 완료하려는 상위 계획 */
  const [askDone, setAskDone] = useState<{ task: Task; rest: Task[] } | null>(null)
  const [undo, setUndo] = useState<Task | null>(null)

  const actions = useMemo(
    () => ({
      ...d.actions,
      toggleDone: (t: Task) => {
        const rest =
          t.status === 'done'
            ? []
            : [...descendants(tree, t.id)].flatMap((id) => {
                const c = tree.byId.get(id)
                return c && c.status === 'todo' ? [c] : []
              })
        if (rest.length) setAskDone({ task: t, rest })
        else d.actions.toggleDone(t)
      },
      dropTask: (t: Task, reason?: string) => {
        d.actions.dropTask(t, reason)
        setUndo(t)
      },
    }),
    [d.actions, tree],
  )

  useEffect(() => {
    if (!undo) return
    const id = setTimeout(() => setUndo(null), UNDO_MS)
    return () => clearTimeout(id)
  }, [undo])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return
      // 입력 중이던 내용이 저장되도록 먼저 포커스를 뺀다
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      if (askDone) setAskDone(null)
      else if (sheetId) setSheetId(null)
      else setShowSettings(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [askDone, sheetId])

  const finish = (withKids: boolean) => {
    if (!askDone) return
    if (withKids) askDone.rest.forEach((t) => d.actions.toggleDone(t))
    d.actions.toggleDone(askDone.task)
    setAskDone(null)
  }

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
          <span className="text-3xl font-extrabold leading-none tracking-tight">Todo</span>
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
            <div className="space-y-2">
              <p>테마</p>
              <div className="grid grid-cols-4 gap-2">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      applyTheme(t.id)
                      setTheme(t.id)
                    }}
                    aria-pressed={theme === t.id}
                    className={`rounded-xl border-2 p-1.5 text-xs ${
                      theme === t.id ? 'border-accent font-bold' : 'border-line text-sub hover:text-ink'
                    }`}
                  >
                    <span
                      className="mb-1 flex h-9 items-center justify-center gap-1 rounded-lg border border-line"
                      style={{ background: t.swatch[0] }}
                    >
                      <span className="h-3 w-3 rounded-full" style={{ background: t.swatch[1] }} />
                      <span className="h-3 w-3 rounded-full" style={{ background: t.swatch[2] }} />
                    </span>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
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
          actions={actions}
          onOpen={openNode}
        />
      ) : (
        <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
          {tab === 'plan' ? (
            <PlanView tasks={d.tasks} tree={tree} stats={stats} today={d.today} actions={actions} onOpen={openNode} />
          ) : (
            <BacklogView tasks={backlog} tree={tree} today={d.today} actions={actions} onOpen={openNode} />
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
          actions={actions}
          onOpen={openNode}
          onClose={() => setSheetId(null)}
        />
      )}

      {askDone && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" onClick={() => setAskDone(null)}>
          <div
            role="dialog"
            aria-label="하위 계획 완료 확인"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-3 rounded-2xl bg-card p-5 shadow-xl"
          >
            <p className="font-bold">하위 계획 {askDone.rest.length}개도 완료할까요?</p>
            <p className="truncate text-sm text-sub">{askDone.rest.map((t) => t.title).join(', ')}</p>
            <div className="flex gap-2 text-sm">
              <button
                onClick={() => finish(true)}
                className="flex-1 rounded-lg bg-accent py-2.5 font-semibold text-on-accent hover:bg-accent-hover"
              >
                모두 완료
              </button>
              <button onClick={() => finish(false)} className="flex-1 rounded-lg border border-line py-2.5 hover:bg-paper">
                이것만 완료
              </button>
              <button onClick={() => setAskDone(null)} className="rounded-lg px-3 py-2.5 text-sub hover:bg-paper">
                취소
              </button>
            </div>
          </div>
        </div>
      )}

      {undo && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-xl bg-ink px-4 py-3 text-sm text-paper shadow-xl md:bottom-8"
        >
          <span className="min-w-0 truncate">"{undo.title}" 포기함</span>
          <button
            onClick={() => {
              d.actions.undoDrop(undo)
              setUndo(null)
            }}
            className="shrink-0 rounded-lg px-2 py-1 font-bold underline underline-offset-4"
          >
            실행 취소
          </button>
        </div>
      )}

      {d.ready && !checkedToday && (
        <CleanupModal key={d.today} initial={overdue} today={d.today} streak={streak} actions={actions} />
      )}
    </div>
  )
}
