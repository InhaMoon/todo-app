import { memo } from 'react'
import type { Actions } from '../hooks/useAppData'
import type { Row } from '../lib/column'
import { useRecentDrops } from '../lib/drops'
import { setDrag } from '../lib/dnd'
import type { Task } from '../lib/types'
import UndoDrop from './UndoDrop'
import { BeforeLabel, Rolled, RowShell } from './Family'
import { StarButton } from './Stars'
import { IconCheck, IconRepeat } from './Icons'

interface Props {
  row: Row
  today: string
  actions: Actions
  onOpen: (t: Task) => void
  /** 별 단추: 고름 / 고를 수 있음. 없으면 보이지 않는다 */
  star?: 'on' | 'off'
  /** Top 3로 고른 항목은 크게 */
  big?: boolean
}

function TaskItem({ row, today, actions, onOpen, star, big }: Props) {
  const task = row.task
  const dropped = useRecentDrops().items.has(task.id)
  const isDone = task.status === 'done'
  const date = task.scheduled_date

  if (dropped)
    return (
      <RowShell row={row} data-row-id={task.id} className="bg-danger/10!">
        <UndoDrop task={task} />
      </RowShell>
    )

  return (
    <RowShell
      row={row}
      data-node={date ? `${task.id}@${date}` : undefined}
      data-row-id={task.id}
      draggable
      onDragStart={(e) => {
        if (!date) return
        e.dataTransfer.setData('text/plain', task.title)
        e.dataTransfer.effectAllowed = 'move'
        setDrag({ id: task.id, date })
      }}
      onDragEnd={() => setDrag(null)}
      className={`cursor-grab active:cursor-grabbing ${isDone ? 'bg-done!' : ''}`}
    >
      <div className="flex items-center gap-2.5">
        <button
          onClick={() => actions.toggleDone(task)}
          aria-label={isDone ? '완료 취소' : '완료'}
          className={`relative flex ${big ? 'h-8 w-8' : 'h-6 w-6'} shrink-0 before:absolute before:-inset-2.5 before:content-[''] items-center justify-center rounded-full border-2 transition-all duration-150 active:scale-90 ${
            isDone ? 'border-accent bg-accent text-on-accent' : 'border-sub/50 hover:border-accent'
          }`}
        >
          {isDone && <IconCheck className={big ? 'h-5 w-5' : 'h-3.5 w-3.5'} />}
        </button>

        <button
          onClick={() => onOpen(task)}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 py-1 text-left"
        >
          <span className="min-w-0 flex-1 basis-28">
            <span
              className={`block break-words leading-snug ${big ? 'text-lg font-bold' : 'text-[15px]'} ${
                isDone ? 'text-ink/70 line-through' : row.blocked ? 'text-sub' : ''
              }`}
            >
              {task.title}
              {task.repeat_id && <IconRepeat className="ml-1.5 inline h-3.5 w-3.5 align-[-2px] text-sub" />}
            </span>
            {row.away && (
              <span className="mt-1 inline-block rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-accent-hover">
                하위 {row.away}
              </span>
            )}
            {row.before && <BeforeLabel task={row.before} today={today} />}
          </span>
          <Rolled task={task} />
        </button>
        {star && <StarButton on={star === 'on'} onClick={() => actions.setStar(task, star === 'off')} />}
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
    a.away === b.away &&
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
    a.onOpen === b.onOpen &&
    a.star === b.star &&
    a.big === b.big,
)
