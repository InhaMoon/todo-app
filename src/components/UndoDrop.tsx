import { daysBetween, monthDay, relativeShort } from '../lib/dates'
import { UNDO_MS, useRecentDrops } from '../lib/drops'
import type { Task } from '../lib/types'

export function UndoRow({
  title,
  note,
  strike,
  onUndo,
}: {
  title: string
  note: string
  strike?: boolean
  onUndo: () => void
}) {
  return (
    <div className="relative flex min-h-9 w-full items-center gap-2">
      <span className={`min-w-0 flex-1 truncate text-sm text-danger ${strike ? 'line-through' : ''}`}>{title}</span>
      <span className="shrink-0 text-xs font-semibold text-danger">{note}</span>
      <button
        onClick={onUndo}
        className="shrink-0 rounded-lg bg-danger px-3 py-1.5 text-sm font-semibold text-on-accent hover:opacity-90"
      >
        실행 취소
      </button>
      <span
        aria-hidden
        className="undo-bar absolute -bottom-1.5 left-0 h-0.5 w-full origin-left rounded-full bg-danger"
        style={{ animationDuration: `${UNDO_MS}ms` }}
      />
    </div>
  )
}

/** 포기하거나 삭제한 항목의 자리에 잠시 남는 실행 취소 */
export default function UndoDrop({ task }: { task: Task }) {
  const { undo } = useRecentDrops()
  return <UndoRow title={task.title} note={task.deleted_at ? '삭제함' : '포기함'} strike onUndo={() => undo(task.id)} />
}

/** 다른 날짜로 옮긴 항목이 있던 자리에 잠시 남는 실행 취소 */
export function UndoMove({ task, to, today }: { task: Task; to: string | null; today: string }) {
  const { undoMove } = useRecentDrops()
  const near = to && Math.abs(daysBetween(today, to)) <= 1
  const where = !to ? '대기로' : `${near ? relativeShort(to, today) : monthDay(to)}로`
  return <UndoRow title={task.title} note={`${where} 옮김`} onUndo={() => undoMove(task.id)} />
}
