import { UNDO_MS, useRecentDrops } from '../lib/drops'
import type { Task } from '../lib/types'

/** 포기한 항목의 자리에 잠시 남는 실행 취소 */
export default function UndoDrop({ task }: { task: Task }) {
  const { undo } = useRecentDrops()
  return (
    <div className="relative flex min-h-9 w-full items-center gap-2">
      <span className="min-w-0 flex-1 truncate text-sm text-sub line-through">{task.title}</span>
      <span className="shrink-0 text-xs text-sub">포기함</span>
      <button
        onClick={() => undo(task.id)}
        className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover"
      >
        실행 취소
      </button>
      <span
        aria-hidden
        className="undo-bar absolute -bottom-1.5 left-0 h-0.5 w-full origin-left rounded-full bg-accent"
        style={{ animationDuration: `${UNDO_MS}ms` }}
      />
    </div>
  )
}
