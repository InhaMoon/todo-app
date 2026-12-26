import { useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { addDays } from '../lib/dates'
import {
  DEFAULT_STAGES,
  SCALE_LABEL,
  SCALE_RANK,
  descendants,
  periodBadge,
  periodLabel,
  shiftKey,
  type Stat,
  type Tree,
} from '../lib/tree'
import type { Task } from '../lib/types'
import { Fragment } from 'react'
import AddChild from './AddChild'
import LinkConnector from './LinkConnector'
import { IconArrowRight, IconCheck, IconChevronLeft, IconChevronRight, IconInbox, IconX } from './Icons'

interface Props {
  taskId: string
  tasks: Task[]
  tree: Tree
  stats: Map<string, Stat>
  today: string
  actions: Actions
  onOpen: (t: Task) => void
  onClose: () => void
}

export default function NodeSheet(p: Props) {
  const task = p.tree.byId.get(p.taskId)
  if (!task) return null
  return <SheetBody key={task.id} {...p} task={task} />
}

const inputCls = 'w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-sm outline-none focus:border-accent'

function FootBtn({
  label,
  onClick,
  on,
  danger,
  children,
}: {
  label: string
  onClick: () => void
  on?: boolean
  danger?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`flex h-11 w-11 items-center justify-center rounded-lg transition-all active:scale-90 ${
        on
          ? 'bg-accent text-on-accent'
          : danger
            ? 'bg-paper text-ink/70 hover:bg-danger/10 hover:text-danger'
            : 'bg-paper text-ink/70 hover:bg-accent/10 hover:text-accent'
      }`}
    >
      {children}
    </button>
  )
}

function SheetBody({ task, tasks, tree, stats, today, actions, onOpen, onClose }: Props & { task: Task }) {
  const [title, setTitle] = useState(task.title)
  const [customStage, setCustomStage] = useState('')
  const [picking, setPicking] = useState(false)

  const kids = tree.children.get(task.id) ?? []
  const s = stats.get(task.id)
  const parent = task.parent_id ? tree.byId.get(task.parent_id) : undefined

  const ancestors: Task[] = []
  for (let cur = parent, g = 0; cur && g < 10; cur = cur.parent_id ? tree.byId.get(cur.parent_id) : undefined, g++) {
    ancestors.unshift(cur)
  }

  // 상위 계획 후보를 트리 모양(들여쓰기)으로 나열
  const desc = descendants(tree, task.id)
  const candidates: { t: Task; depth: number }[] = []
  if (picking) {
    const seen = new Set<string>()
    const roots = tasks
      .filter((t) => t.status !== 'dropped' && (!t.parent_id || !tree.byId.has(t.parent_id)))
      .sort((a, b) => SCALE_RANK[b.scale] - SCALE_RANK[a.scale])
    const walk = (t: Task, depth: number) => {
      if (seen.has(t.id) || t.id === task.id || desc.has(t.id)) return
      seen.add(t.id)
      if (SCALE_RANK[t.scale] >= SCALE_RANK[task.scale]) candidates.push({ t, depth })
      for (const k of tree.children.get(t.id) ?? []) walk(k, depth + 1)
    }
    roots.forEach((r) => walk(r, 0))
  }

  const stages = Array.from(
    new Set([...DEFAULT_STAGES, ...tasks.map((t) => t.life_stage).filter((x): x is string => !!x)]),
  )

  function commitTitle() {
    const t = title.trim()
    if (t && t !== task.title) actions.renameTask(task, t)
    else setTitle(task.title)
  }

  const periodKey =
    task.scale === 'week'
      ? task.target_week
      : task.scale === 'month'
        ? task.target_month
        : task.scale === 'year'
          ? task.target_year
          : null

  const day = task.scheduled_date
  const next =
    task.scale === 'day'
      ? { key: day && day >= today ? addDays(day, 1) : today, label: day && day >= today ? '다음 날로' : '오늘로 이월' }
      : periodKey
        ? { key: shiftKey(task.scale, periodKey, 1), label: '다음 기간으로 이월' }
        : null

  const run = (fn: () => void) => {
    fn()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-2xl bg-card p-4 shadow-xl md:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-0.5">
            {ancestors.map((a, i) => (
              <button
                key={a.id}
                onClick={() => onOpen(a)}
                style={{ marginLeft: i * 14 }}
                className="flex max-w-full items-center gap-1.5 rounded-lg px-1.5 py-0.5 text-xs text-sub hover:bg-paper hover:text-ink"
              >
                {i > 0 && <span className="text-sub/50">└</span>}
                <span className="truncate">{a.title}</span>
              </button>
            ))}
            <div
              style={{ marginLeft: ancestors.length * 14 }}
              className="flex items-center gap-2 px-1.5 text-xs text-sub"
            >
              {ancestors.length > 0 && <span className="text-sub/50">└</span>}
              <span className="rounded-full bg-accent/10 px-2 py-1 font-semibold text-accent">
                {SCALE_LABEL[task.scale]} 단위
              </span>
              {s && s.total > 1 && (
                <span>
                  {s.done}/{s.total}
                </span>
              )}
            </div>
          </div>
          <button onClick={onClose} aria-label="닫기" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-paper">
            <IconX className="h-5 w-5" />
          </button>
        </div>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commitTitle}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="w-full rounded-lg bg-paper px-3 py-2.5 text-lg font-semibold outline-none focus:ring-2 focus:ring-accent/40"
        />

        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-sub">언제</p>
          {task.scale === 'day' && (
            <div className="flex gap-2">
              <input
                type="date"
                value={task.scheduled_date ?? ''}
                onChange={(e) => actions.setPeriod(task, e.target.value || null)}
                className={inputCls}
              />
              <button
                onClick={() => actions.setPeriod(task, null)}
                className="shrink-0 rounded-lg border border-line px-3 text-sm hover:bg-paper"
              >
                나중에
              </button>
            </div>
          )}
          {periodKey && (task.scale === 'week' || task.scale === 'month' || task.scale === 'year') && (
            <div className="flex items-center justify-between rounded-lg bg-paper px-2 py-1.5">
              <button
                aria-label="이전 기간"
                onClick={() => actions.setPeriod(task, shiftKey(task.scale, periodKey, -1))}
                className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-card"
              >
                <IconChevronLeft />
              </button>
              <span className="text-center text-sm">
                <b>{periodLabel(task.scale, periodKey, today).main}</b>
                <span className="ml-1.5 text-sub">{periodBadge(task, today)}</span>
              </span>
              <button
                aria-label="다음 기간"
                onClick={() => actions.setPeriod(task, shiftKey(task.scale, periodKey, 1))}
                className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-card"
              >
                <IconChevronRight />
              </button>
            </div>
          )}
          {task.scale === 'life' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {stages.map((st) => (
                  <button
                    key={st}
                    onClick={() => actions.setPeriod(task, st)}
                    className={`rounded-full px-3 py-1.5 text-sm ${
                      task.life_stage === st ? 'bg-accent text-on-accent' : 'border border-line hover:bg-paper'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const v = customStage.trim()
                  if (v) actions.setPeriod(task, v)
                  setCustomStage('')
                }}
              >
                <input
                  value={customStage}
                  onChange={(e) => setCustomStage(e.target.value)}
                  placeholder="새 단계 이름 (예: 40대)"
                  className={inputCls}
                />
              </form>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-sub">세부 계획 {kids.length > 0 && kids.length}</p>
          </div>
          {kids.length > 0 && (
            <ul>
              {kids.map((k, i) => {
                const prev = i > 0 ? kids[i - 1] : null
                const linked = prev !== null && k.after_id === prev.id
                return (
                  <Fragment key={k.id}>
                    {prev && <LinkConnector linked={linked} onToggle={() => actions.setAfter(k, linked ? null : prev.id)} />}
                    <li className="flex items-center gap-1.5 rounded-lg bg-paper px-2 py-1.5">
                      <button
                        onClick={() => actions.toggleDone(k)}
                        aria-label="완료"
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                          k.status === 'done' ? 'border-accent bg-accent text-on-accent' : 'border-sub/50'
                        }`}
                      >
                        {k.status === 'done' && <IconCheck className="h-3 w-3" />}
                      </button>
                      <button
                        onClick={() => onOpen(k)}
                        className={`min-w-0 flex-1 truncate text-left text-sm ${k.status === 'done' ? 'text-sub line-through' : ''}`}
                      >
                        {k.title}
                      </button>
                      <span className="shrink-0 text-[11px] text-sub">{periodBadge(k, today)}</span>
                      {kids.length >= 2 && (
                        <span className="flex shrink-0">
                          <button
                            onClick={() => actions.moveKid(kids, i, -1)}
                            disabled={i === 0}
                            aria-label="위로"
                            className="h-7 w-6 text-sub disabled:opacity-25"
                          >
                            ▲
                          </button>
                          <button
                            onClick={() => actions.moveKid(kids, i, 1)}
                            disabled={i === kids.length - 1}
                            aria-label="아래로"
                            className="h-7 w-6 text-sub disabled:opacity-25"
                          >
                            ▼
                          </button>
                        </span>
                      )}
                    </li>
                  </Fragment>
                )
              })}
            </ul>
          )}
          <AddChild parent={task} tree={tree} today={today} actions={actions} />
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-sub">상위 계획</p>
          <div className="flex items-center gap-2 rounded-lg bg-paper px-3 py-2 text-sm">
            <span className="min-w-0 flex-1 truncate">
              {parent ? `${parent.title} (${SCALE_LABEL[parent.scale]})` : '없음 (최상위)'}
            </span>
            <button onClick={() => setPicking((v) => !v)} className="shrink-0 text-xs text-accent">
              {picking ? '닫기' : '바꾸기'}
            </button>
            {parent && (
              <button
                onClick={() => {
                  actions.setParent(task, null)
                  setPicking(false)
                }}
                className="shrink-0 text-xs text-sub"
              >
                해제
              </button>
            )}
          </div>
          {picking && (
            <ul className="max-h-48 overflow-y-auto rounded-lg border border-line">
              {candidates.map(({ t, depth }) => (
                <li key={t.id}>
                  <button
                    onClick={() => {
                      actions.setParent(task, t.id)
                      setPicking(false)
                    }}
                    style={{ paddingLeft: 12 + depth * 16 }}
                    className={`flex w-full items-center gap-2 py-2 pr-3 text-left text-sm hover:bg-paper ${
                      t.id === task.parent_id ? 'font-semibold text-accent' : ''
                    }`}
                  >
                    {depth > 0 && <span className="text-sub">└</span>}
                    <span className="min-w-0 flex-1 truncate">{t.title}</span>
                    <span className="shrink-0 text-[11px] text-sub">{SCALE_LABEL[t.scale]}</span>
                  </button>
                </li>
              ))}
              {candidates.length === 0 && <li className="px-3 py-3 text-sm text-sub">선택할 수 있는 상위 계획이 없습니다.</li>}
            </ul>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          {task.status === 'dropped' ? (
            <button onClick={() => actions.restoreTask(task)} className="flex-1 rounded-lg border border-line py-2.5 text-sm hover:bg-paper">
              되돌리기
            </button>
          ) : (
            <>
              <FootBtn
                label={task.status === 'done' ? '완료 취소' : '완료'}
                on={task.status === 'done'}
                onClick={() => run(() => actions.toggleDone(task))}
              >
                <IconCheck className="h-5 w-5" />
              </FootBtn>
              {next && task.status !== 'done' && (
                <FootBtn label={next.label} onClick={() => run(() => actions.moveTask(task, next.key))}>
                  <IconArrowRight className="h-5 w-5" />
                </FootBtn>
              )}
              {task.scale === 'day' && task.scheduled_date && task.status !== 'done' && (
                <FootBtn label="보류" onClick={() => run(() => actions.moveTask(task, null))}>
                  <IconInbox className="h-5 w-5" />
                </FootBtn>
              )}
              <FootBtn label="포기" danger onClick={() => run(() => actions.dropTask(task))}>
                <IconX className="h-5 w-5" />
              </FootBtn>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
