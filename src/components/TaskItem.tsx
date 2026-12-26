import { memo } from 'react'
import type { Actions } from '../hooks/useAppData'
import { addDays } from '../lib/dates'
import type { Task } from '../lib/types'
import { IconArrowRight, IconCheck, IconInbox, IconX } from './Icons'

interface Props {
  task: Task
  today: string
  actions: Actions
  nested?: boolean
  onOpen: (t: Task) => void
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
      className={`flex h-9 w-9 items-center justify-center rounded-lg bg-paper text-ink/70 transition-all active:scale-90 ${
        tone === 'danger' ? 'hover:bg-danger/10 hover:text-danger' : 'hover:bg-accent/10 hover:text-accent'
      }`}
    >
      {children}
    </button>
  )
}

function TaskItem({ task, today, actions, nested, onOpen }: Props) {
  const isDone = task.status === 'done'
  const isDropped = task.status === 'dropped'
  const date = task.scheduled_date
  const forward = date !== null && date >= today
  const target = forward ? addDays(date, 1) : today

  if (isDropped) {
    return (
      <li className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-sub">
        <span className="flex-1 truncate line-through">{task.title}</span>
        <button onClick={() => actions.restoreTask(task)} className="rounded px-2 py-1 text-xs hover:bg-paper hover:text-ink">
          되돌리기
        </button>
      </li>
    )
  }

  return (
    <li
      data-node={date ? `${task.id}@${date}` : undefined}
      data-task-id={isDone ? undefined : task.id}
      draggable={!isDone}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', task.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      className={`relative rounded-xl border border-line bg-card p-2.5 transition-colors hover:border-accent/40 ${
        nested
          ? "ml-5 before:absolute before:-left-3 before:-top-2 before:bottom-1/2 before:w-3 before:rounded-bl-lg before:border-b-2 before:border-l-2 before:border-accent/30"
          : ""
      }`}
    >
      <div className="flex items-start gap-2.5">
        <button
          onClick={() => actions.toggleDone(task)}
          aria-label={isDone ? '완료 취소' : '완료'}
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-150 active:scale-90 ${
            isDone ? 'border-accent bg-accent text-white' : 'border-sub/50 hover:border-accent'
          }`}
        >
          {isDone && <IconCheck className="h-3.5 w-3.5" />}
        </button>

        <button onClick={() => onOpen(task)} className="min-w-0 flex-1 text-left">
          <span className={`block break-words text-[15px] leading-snug ${isDone ? 'text-sub line-through' : ''}`}>
            {task.title}
          </span>
        </button>

        {!isDone && (
          <div className="flex shrink-0 gap-1">
            <IconBtn
              title={forward ? '다음 날로' : '오늘로 이월'}
              onClick={() => actions.moveTask(task, target)}
            >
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
    </li>
  )
}

export default memo(TaskItem)
