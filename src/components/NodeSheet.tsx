import { useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import {
  DEFAULT_STAGES,
  LOWER_SCALE,
  SCALES,
  SCALE_LABEL,
  SCALE_RANK,
  defaultKey,
  descendants,
  periodLabel,
  shiftKey,
  type Stat,
  type Tree,
} from '../lib/tree'
import type { Scale, Task } from '../lib/types'
import { IconCheck, IconChevronLeft, IconChevronRight, IconPlus, IconX } from './Icons'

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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-sub">{label}</p>
      {children}
    </div>
  )
}

const selectCls = 'w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-sm outline-none focus:border-accent'

function SheetBody({ task, tasks, tree, stats, today, actions, onOpen, onClose }: Props & { task: Task }) {
  const [title, setTitle] = useState(task.title)
  const [childTitle, setChildTitle] = useState('')
  const [childScale, setChildScale] = useState<Scale>(LOWER_SCALE[task.scale])
  const [customStage, setCustomStage] = useState('')

  const kids = tree.children.get(task.id) ?? []
  const s = stats.get(task.id)
  const desc = descendants(tree, task.id)

  const parents = tasks
    .filter(
      (t) =>
        t.id !== task.id &&
        t.status !== 'dropped' &&
        SCALE_RANK[t.scale] >= SCALE_RANK[task.scale] &&
        !desc.has(t.id),
    )
    .sort((a, b) => SCALE_RANK[b.scale] - SCALE_RANK[a.scale] || a.title.localeCompare(b.title))

  const leadsToSelf = (start: Task) => {
    let cur: Task | undefined = start
    let guard = 0
    while (cur && guard++ < 20) {
      if (cur.id === task.id) return true
      cur = cur.after_id ? tree.byId.get(cur.after_id) : undefined
    }
    return false
  }
  const siblings = tasks.filter(
    (t) => t.id !== task.id && t.status !== 'dropped' && t.parent_id === task.parent_id && !leadsToSelf(t),
  )

  const stages = Array.from(
    new Set([...DEFAULT_STAGES, ...tasks.map((t) => t.life_stage).filter((x): x is string => !!x)]),
  )

  function commitTitle() {
    const t = title.trim()
    if (t && t !== task.title) actions.renameTask(task, t)
    else setTitle(task.title)
  }

  function addChild(e: React.FormEvent) {
    e.preventDefault()
    const t = childTitle.trim()
    if (!t) return
    actions.addNode({ title: t, scale: childScale, key: defaultKey(childScale, task, today), parent_id: task.id })
    setChildTitle('')
  }

  const key = task.scale === 'day' ? task.scheduled_date : null
  const periodKey =
    task.scale === 'week'
      ? task.target_week
      : task.scale === 'month'
        ? task.target_month
        : task.scale === 'year'
          ? task.target_year
          : null

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88dvh] w-full max-w-[480px] space-y-4 overflow-y-auto rounded-t-2xl bg-card p-4 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent">
            {SCALE_LABEL[task.scale]} 단위
            {s && s.total > 1 ? ` · ${s.done}/${s.total}` : ''}
          </span>
          <button onClick={onClose} aria-label="닫기" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-paper">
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

        <Field label={task.scale === 'day' ? '날짜' : task.scale === 'life' ? '인생 단계' : '기간'}>
          {task.scale === 'day' && (
            <div className="flex gap-2">
              <input
                type="date"
                value={key ?? ''}
                onChange={(e) => actions.setPeriod(task, e.target.value || null)}
                className={selectCls}
              />
              <button onClick={() => actions.setPeriod(task, null)} className="shrink-0 rounded-lg border border-line px-3 text-sm hover:bg-paper">
                백로그
              </button>
            </div>
          )}
          {(task.scale === 'week' || task.scale === 'month' || task.scale === 'year') && periodKey && (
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
                <span className="ml-1.5 text-sub">{periodLabel(task.scale, periodKey, today).rel}</span>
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
                      task.life_stage === st ? 'bg-accent text-white' : 'border border-line hover:bg-paper'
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
                  className={selectCls}
                />
              </form>
            </div>
          )}
        </Field>

        <Field label="상위 계획">
          <select
            value={task.parent_id ?? ''}
            onChange={(e) => actions.setParent(task, e.target.value || null)}
            className={selectCls}
          >
            <option value="">(없음)</option>
            {parents.map((t) => (
              <option key={t.id} value={t.id}>
                [{SCALE_LABEL[t.scale]}] {t.title}
              </option>
            ))}
          </select>
        </Field>

        <Field label="선행 계획 (이게 끝난 뒤에 진행)">
          <select
            value={task.after_id ?? ''}
            onChange={(e) => actions.setAfter(task, e.target.value || null)}
            className={selectCls}
          >
            <option value="">(없음)</option>
            {siblings.map((t) => (
              <option key={t.id} value={t.id}>
                [{SCALE_LABEL[t.scale]}] {t.title}
              </option>
            ))}
          </select>
        </Field>

        <Field label={`하위 계획 ${kids.length}`}>
          <ul className="space-y-1">
            {kids.map((k) => (
              <li key={k.id} className="flex items-center gap-2 rounded-lg bg-paper px-2 py-1.5">
                <button
                  onClick={() => actions.toggleDone(k)}
                  aria-label="완료"
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    k.status === 'done' ? 'border-accent bg-accent text-white' : 'border-sub/50'
                  }`}
                >
                  {k.status === 'done' && <IconCheck className="h-3 w-3" />}
                </button>
                <button onClick={() => onOpen(k)} className={`min-w-0 flex-1 truncate text-left text-sm ${k.status === 'done' ? 'text-sub line-through' : ''}`}>
                  {k.title}
                </button>
                <span className="shrink-0 text-[11px] text-sub">{SCALE_LABEL[k.scale]}</span>
              </li>
            ))}
          </ul>
          <form onSubmit={addChild} className="flex gap-2">
            <select
              value={childScale}
              onChange={(e) => setChildScale(e.target.value as Scale)}
              className="shrink-0 rounded-lg border border-line bg-paper px-2 text-sm"
            >
              {SCALES.filter((x) => SCALE_RANK[x] <= SCALE_RANK[task.scale]).map((x) => (
                <option key={x} value={x}>
                  {SCALE_LABEL[x]}
                </option>
              ))}
            </select>
            <input
              value={childTitle}
              onChange={(e) => setChildTitle(e.target.value)}
              placeholder="+ 하위 계획 추가"
              className={selectCls}
            />
            <button className="flex shrink-0 items-center rounded-lg bg-accent px-3 text-white" aria-label="추가">
              <IconPlus />
            </button>
          </form>
        </Field>

        <div className="flex gap-2 pt-1">
          {task.status === 'dropped' ? (
            <button onClick={() => actions.restoreTask(task)} className="flex-1 rounded-lg border border-line py-2.5 text-sm hover:bg-paper">
              되돌리기
            </button>
          ) : (
            <button
              onClick={() => {
                actions.dropTask(task)
                onClose()
              }}
              className="flex-1 rounded-lg border border-line py-2.5 text-sm text-danger hover:bg-paper"
            >
              포기
            </button>
          )}
          <button onClick={onClose} className="flex-1 rounded-lg bg-accent py-2.5 text-sm font-semibold text-white hover:bg-accent-hover">
            완료
          </button>
        </div>
      </div>
    </div>
  )
}
