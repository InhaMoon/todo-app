import { UNDO_MS, useRecentDrops } from '../lib/drops'
import type { Task } from '../lib/types'

/** 포기하거나 삭제한 항목의 자리에 잠시 남는 실행 취소 */
export default function UndoDrop({ task }: { task: Task }) {
  const { undo } = useRecentDrops()
  return (
    <div className="relative flex min-h-9 w-full items-center gap-2">
      <span className="min-w-0 flex-1 truncate text-sm text-danger line-through">{task.title}</span>
      <span className="shrink-0 text-xs font-semibold text-danger">{task.deleted_at ? '삭제함' : '포기함'}</span>
      <button
        onClick={() => undo(task.id)}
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
