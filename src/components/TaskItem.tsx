import { memo } from 'react'
import type { Actions } from '../hooks/useAppData'
import { addDays } from '../lib/dates'
import type { Row } from '../lib/column'
import { useRecentDrops } from '../lib/drops'
import { setDrag } from '../lib/dnd'
import type { Task } from '../lib/types'
import UndoDrop from './UndoDrop'
import { BeforeLabel, RowShell } from './Family'
import { IconArrowRight, IconCheck, IconInbox, IconPlus, IconX } from './Icons'

interface Props {
  row: Row
  today: string
  actions: Actions
  draggable: boolean
  onOpen: (t: Task) => void
  /** 하위 계획 입력칸 열기 */
  onAdd: (id: string) => void
}

function IconBtn({
  title,
  onClick,
  children,
  tone = 'accent',
}: {
  title: string
  onClick: () => void
  children: React.ReactNode
  tone?: 'accent' | 'danger'
}) {
  return (
    <button
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`flex h-9 w-8 items-center md:w-9 justify-center rounded-lg bg-paper text-ink/70 transition-all active:scale-90 ${
        tone === 'danger' ? 'hover:bg-danger/10 hover:text-danger' : 'hover:bg-accent/10 hover:text-accent'
      }`}
    >
      {children}
    </button>
  )
}

function TaskItem({ row, today, actions, draggable, onOpen, onAdd }: Props) {
  const task = row.task
  const dropped = useRecentDrops().items.has(task.id)
  const isDone = task.status === 'done'
  const date = task.scheduled_date
  const forward = date !== null && date >= today
  const target = forward ? addDays(date, 1) : today

  if (dropped)
    return (
      <RowShell row={row} data-row-id={task.id}>
        <UndoDrop task={task} />
      </RowShell>
    )

  return (
    <RowShell
      row={row}
      data-node={date ? `${task.id}@${date}` : undefined}
      data-row-id={task.id}
      draggable={draggable}
      onDragStart={(e) => {
        if (!date) return
        e.dataTransfer.setData('text/plain', task.title)
        e.dataTransfer.effectAllowed = 'move'
        setDrag({ id: task.id, date, ghost: false })
      }}
      onDragEnd={() => setDrag(null)}
      className={draggable ? 'cursor-grab active:cursor-grabbing' : ''}
    >
      <div className="flex items-center gap-2.5">
        <button
          onClick={() => actions.toggleDone(task)}
          aria-label={isDone ? '완료 취소' : '완료'}
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-150 active:scale-90 ${
            isDone ? 'border-accent bg-accent text-on-accent' : 'border-sub/50 hover:border-accent'
          }`}
        >
          {isDone && <IconCheck className="h-3.5 w-3.5" />}
        </button>

        <button onClick={() => onOpen(task)} className="min-w-0 flex-1 text-left">
          <span
            className={`block break-words text-[15px] leading-snug ${
              isDone ? 'text-sub line-through' : row.blocked ? 'text-sub' : ''
            }`}
          >
            {task.title}
          </span>
          {row.before && <BeforeLabel task={row.before} today={today} />}
        </button>

        {!isDone && (
          <div className="flex shrink-0 gap-0.5 md:gap-1">
            <IconBtn title="하위 계획 추가" onClick={() => onAdd(task.id)}>
              <IconPlus className="h-5 w-5" />
            </IconBtn>
            <IconBtn title={forward ? '다음 날로' : '오늘로 이월'} onClick={() => actions.moveTask(task, target)}>
              <IconArrowRight className="h-5 w-5" />
            </IconBtn>
            <IconBtn title="나중에 하기 (날짜 없음)" onClick={() => actions.moveTask(task, null)}>
              <IconInbox className="h-5 w-5" />
            </IconBtn>
            <IconBtn title="포기" tone="danger" onClick={() => actions.dropTask(task)}>
              <IconX className="h-5 w-5" />
            </IconBtn>
          </div>
        )}
      </div>
    </RowShell>
  )
}

/** 행 정보는 매번 새 객체라서 내용으로 비교해, 실제로 바뀐 행만 다시 그린다 */
function sameRow(a: Row, b: Row) {
  return (
    a.task === b.task &&
    a.depth === b.depth &&
    a.last === b.last &&
    a.linked === b.linked &&
    a.blocked === b.blocked &&
    a.before === b.before &&
    a.guides.length === b.guides.length &&
    a.guides.every((g, i) => g === b.guides[i])
  )
}

export default memo(
  TaskItem,
  (a, b) =>
    sameRow(a.row, b.row) &&
    a.today === b.today &&
    a.actions === b.actions &&
    a.draggable === b.draggable &&
    a.onOpen === b.onOpen &&
    a.onAdd === b.onAdd,
)
