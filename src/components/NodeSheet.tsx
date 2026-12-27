import { useLayoutEffect, useRef, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { useDialog } from '../hooks/useDialog'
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
import { isStar, pickStars } from '../lib/star'
import type { Repeat, Task } from '../lib/types'
import AddChild from './AddChild'
import RepeatPicker from './RepeatPicker'
import {
  IconArrowRight,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconFlag,
  IconInbox,
  IconPlus,
  IconStar,
  IconTrash,
  IconX,
} from './Icons'

interface Props {
  taskId: string
  tasks: Task[]
  repeats: Repeat[]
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

/** 아이콘 아래에 이름이 붙은 단추. label 은 자세한 설명 */
function FootBtn({
  name,
  label,
  onClick,
  on,
  danger,
  keepFocus,
  children,
}: {
  name: string
  label: string
  onClick: () => void
  on?: boolean
  danger?: boolean
  /** 누를 때 입력칸의 포커스를 뺏지 않는다. 뺏으면 빈 입력칸이 닫혔다가 다시 열린다 */
  keepFocus?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      onMouseDown={keepFocus ? (e) => e.preventDefault() : undefined}
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`flex min-w-0 max-w-24 flex-1 flex-col items-center gap-1 rounded-lg px-0.5 py-2 transition-all active:scale-95 ${
        on
          ? 'bg-accent text-on-accent'
          : danger
            ? 'bg-paper text-ink/70 hover:bg-danger/10 hover:text-danger'
            : 'bg-paper text-ink/70 hover:bg-accent/10 hover:text-accent'
      }`}
    >
      {children}
      <span className="whitespace-nowrap text-[11px] font-medium leading-none">{name}</span>
    </button>
  )
}

function SheetBody({ task, tasks, repeats, tree, stats, today, actions, onOpen, onClose }: Props & { task: Task }) {
  const [title, setTitle] = useState(task.title)
  const [customStage, setCustomStage] = useState('')
  const [adding, setAdding] = useState(false)
  const [picking, setPicking] = useState(false)

  const box = useDialog<HTMLDivElement>()
  const titleBox = useRef<HTMLTextAreaElement>(null)
  // 긴 이름도 다 보이게 줄 수만큼 늘린다
  useLayoutEffect(() => {
    const el = titleBox.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [title])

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
      // 끝낸 계획 아래로는 넣지 않는다. 지금 이어진 상위는 끝났어도 보여 준다
      const show = SCALE_RANK[t.scale] >= SCALE_RANK[task.scale] && (t.status !== 'done' || t.id === task.parent_id)
      if (show) candidates.push({ t, depth })
      for (const k of tree.children.get(t.id) ?? []) walk(k, show ? depth + 1 : depth)
    }
    roots.forEach((r) => walk(r, 0))
  }

  const stages = Array.from(
    new Set([...DEFAULT_STAGES, ...tasks.map((t) => t.life_stage).filter((x): x is string => !!x)]),
  )

  const repeat = task.repeat_id ? repeats.find((r) => r.id === task.repeat_id) : undefined

  function commitTitle() {
    const t = title.trim()
    if (t && t !== task.title) {
      actions.renameTask(task, t)
      if (repeat) actions.saveRepeat(repeat.id, t, repeat, task)
    } else setTitle(task.title)
  }

  const periodKey =
    task.scale === 'week'
      ? task.target_week
      : task.scale === 'month'
        ? task.target_month
        : task.scale === 'year'
          ? task.target_year
          : null

  const kids = (tree.children.get(task.id) ?? []).filter((k) => k.status !== 'dropped')
  const day = task.scheduled_date
  const next =
    task.scale === 'day'
      ? {
          key: day && day >= today ? addDays(day, 1) : today,
          name: day === today ? '내일로' : day && day > today ? '다음 날' : '오늘로',
          label: day && day >= today ? '다음 날로 옮기기' : '오늘로 옮기기',
        }
      : periodKey
        ? { key: shiftKey(task.scale, periodKey, 1), name: '다음으로', label: '다음 기간으로 옮기기' }
        : null

  const starred = isStar(task)
  const canStar =
    !!day && day >= today && (starred || pickStars(tasks.filter((t) => t.scheduled_date === day)).can(task))

  const run = (fn: () => void) => {
    fn()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-label="자세히"
        onClick={(e) => e.stopPropagation()}
        className="outline-none max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-2xl bg-card p-4 shadow-xl md:rounded-2xl"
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
                {task.scale === 'day'
                  ? '할 일'
                  : task.scale === 'life'
                    ? '인생 목표'
                    : `${SCALE_LABEL[task.scale]}간 계획`}
              </span>
              {s && s.total > 1 && (
                <span>
                  {s.done}/{s.total}
                </span>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="닫기"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-paper"
          >
            <IconX className="h-5 w-5" />
          </button>
        </div>

        <textarea
          ref={titleBox}
          rows={1}
          value={title}
          aria-label="이름"
          onChange={(e) => setTitle(e.target.value.replace(/\n+/g, ' '))}
          onBlur={commitTitle}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            e.currentTarget.blur()
          }}
          className="block max-h-40 w-full resize-none rounded-lg bg-paper px-3 py-2.5 text-lg font-semibold outline-none focus:ring-2 focus:ring-accent/40"
        />

        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-sub">언제</p>
          {task.scale === 'day' && (
            <input
              type="date"
              value={task.scheduled_date ?? ''}
              onChange={(e) => actions.setPeriod(task, e.target.value || null)}
              className={inputCls}
            />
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

        {task.scale === 'day' && task.scheduled_date && (
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-sub">반복</p>
            <RepeatPicker
              rule={repeat ?? null}
              date={task.scheduled_date}
              onPick={(rule) =>
                actions.saveRepeat(repeat?.id ?? crypto.randomUUID(), title.trim() || task.title, rule, task)
              }
              onStop={() => repeat && actions.stopRepeat(repeat.id, task)}
            />
          </div>
        )}

        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-sub">상위 계획</p>
          <div className="flex items-center gap-2 rounded-lg bg-paper px-3 py-2 text-sm">
            <span className="min-w-0 flex-1 truncate">
              {parent ? `${parent.title} (${SCALE_LABEL[parent.scale]})` : '없음'}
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
              {candidates.length === 0 && (
                <li className="px-3 py-3 text-sm text-sub">선택할 수 있는 상위 계획이 없습니다.</li>
              )}
            </ul>
          )}
        </div>

        {(kids.length > 0 || adding) && (
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-sub">하위 계획</p>
            {kids.length > 0 && (
              <ul className="max-h-40 overflow-y-auto rounded-lg bg-paper px-1 py-1">
                {kids.map((k) => (
                  <li key={k.id} className="flex items-center gap-2 px-2">
                    <button
                      onClick={() => actions.toggleDone(k)}
                      aria-label={k.status === 'done' ? `${k.title} 완료 취소` : `${k.title} 완료`}
                      className={`relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 before:absolute before:-inset-2 before:content-[''] ${
                        k.status === 'done' ? 'border-accent bg-accent text-on-accent' : 'border-sub/50'
                      }`}
                    >
                      {k.status === 'done' && <IconCheck className="h-3 w-3" />}
                    </button>
                    <button
                      onClick={() => onOpen(k)}
                      className={`min-w-0 flex-1 truncate py-1.5 text-left text-sm hover:text-accent ${
                        k.status === 'done' ? 'text-sub line-through' : ''
                      }`}
                    >
                      {k.title}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {adding && (
              <AddChild
                parent={task}
                tree={tree}
                today={today}
                actions={actions}
                autoFocus
                onClose={() => setAdding(false)}
              />
            )}
          </div>
        )}

        <div className="flex justify-center gap-1.5 pt-1">
          {task.status === 'dropped' ? (
            <>
              <button
                onClick={() => actions.restoreTask(task)}
                className="flex-1 rounded-lg border border-line py-2.5 text-sm hover:bg-paper"
              >
                되돌리기
              </button>
              <FootBtn name="삭제" label="삭제" danger onClick={() => run(() => actions.deleteTask(task))}>
                <IconTrash className="h-5 w-5" />
              </FootBtn>
            </>
          ) : (
            <>
              {canStar && (
                <FootBtn
                  name="Top 3"
                  label={starred ? 'Top 3에서 빼기' : 'Top 3로 고르기'}
                  on={starred}
                  onClick={() => actions.setStar(task, !starred)}
                >
                  <IconStar className="h-5 w-5" hollow={!starred} />
                </FootBtn>
              )}
              {task.status !== 'done' && (
                <FootBtn
                  name="하위"
                  label="하위 계획 추가"
                  on={adding}
                  keepFocus={adding}
                  onClick={() => setAdding((v) => !v)}
                >
                  <IconPlus className="h-5 w-5" />
                </FootBtn>
              )}
              {next && task.status !== 'done' && (
                <FootBtn
                  name={next.name}
                  label={next.label}
                  onClick={() => run(() => actions.moveTask(task, next.key))}
                >
                  <IconArrowRight className="h-5 w-5" />
                </FootBtn>
              )}
              {task.scale === 'day' && task.scheduled_date && task.status !== 'done' && (
                <FootBtn name="대기" label="대기로 보내기" onClick={() => run(() => actions.moveTask(task, null))}>
                  <IconInbox className="h-5 w-5" />
                </FootBtn>
              )}
              <FootBtn name="포기" label="포기" danger onClick={() => run(() => actions.dropTask(task))}>
                <IconFlag className="h-5 w-5" />
              </FootBtn>
              <FootBtn name="삭제" label="삭제" danger onClick={() => run(() => actions.deleteTask(task))}>
                <IconTrash className="h-5 w-5" />
              </FootBtn>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
