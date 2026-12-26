import { Fragment, memo, useMemo, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { useRowDrop } from '../hooks/useRowDrop'
import { COLUMN_BOX, buildColumn, type Ghost, type Row } from '../lib/column'
import { monthDay, parseDate, relativeShort, weekdayRel } from '../lib/dates'
import { setDrag } from '../lib/dnd'
import { useRecentDrops } from '../lib/drops'
import { INDENT } from '../lib/place'
import type { Tree } from '../lib/tree'
import type { Task } from '../lib/types'
import { arrowTone } from '../lib/tones'
import AddChild from './AddChild'
import { DropLine, DropZones } from './DropHint'
import { FamilyCard, RowShell } from './Family'
import { IconArrowRight } from './Icons'
import TaskItem from './TaskItem'

interface Props {
  date: string
  today: string
  tasks: Task[]
  ghosts: Ghost[]
  tree: Tree
  actions: Actions
  onOpen: (t: Task) => void
  onJump: (date: string) => void
  /** 할 일별 이월 화살표 색 번호 */
  tones: Map<string, number>
}

function DayColumn({ date, today, tasks, ghosts, tree, actions, onOpen, onJump, tones }: Props) {
  const [title, setTitle] = useState('')
  const [adding, setAdding] = useState<string | null>(null)
  const { items: recent } = useRecentDrops()

  // 지난 날은 완료 항목도 흔적과 함께 자유롭게 정렬, 오늘 이후는 끝난 묶음을 아래로 내림
  const sink = date >= today
  const col = useMemo(() => buildColumn(tasks, ghosts, tree, sink), [tasks, ghosts, tree, sink])
  const { body, drop, handlers } = useRowDrop(col, date, tree, actions)
  const todo = col.blocks.flatMap((b) =>
    b.rows.filter((x) => !x.ghost && x.task.status === 'todo' && !recent.has(x.id)).map((x) => x.task),
  )
  const done = tasks.filter((t) => t.status === 'done')
  const dropped = tasks.filter((t) => t.status === 'dropped')
  const total = todo.length + done.length
  const pct = total ? Math.round((done.length / total) * 100) : 0
  const isToday = date === today
  const isPast = date < today
  const d = parseDate(date)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    actions.addTask(t, date)
    setTitle('')
  }

  const ghostRow = (row: Row, g: Ghost) => (
    <RowShell
      key={row.id}
      row={row}
      data-node={`${row.id}@${date}`}
      data-row-id={row.id}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', row.task.title)
        e.dataTransfer.effectAllowed = 'move'
        setDrag({ id: row.id, date, ghost: true })
      }}
      onDragEnd={() => setDrag(null)}
      className="flex cursor-grab items-center gap-2 bg-warn/5 active:cursor-grabbing"
    >
      <span className="min-w-0 flex-1 truncate text-sm text-sub line-through decoration-warn/60">{row.task.title}</span>
      <button
        onClick={() => onJump(g.to)}
        aria-label="이동한 날짜로 가기"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-on-accent active:scale-95"
        style={{ background: arrowTone(tones.get(row.id) ?? 0) }}
      >
        <IconArrowRight className="h-4 w-4" />
      </button>
    </RowShell>
  )

  return (
    <section
      data-date={date}
      {...handlers}
      className={`${COLUMN_BOX} ${
        isToday ? 'border-accent/60 bg-accent/5' : 'border-line bg-paper'
      } ${drop ? 'outline-2 outline-accent' : ''}`}
    >
      <header className="mb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-2xl font-bold leading-none tracking-tight">
              {d.getMonth() + 1}월 {d.getDate()}일
            </span>
            <span className={`text-sm font-medium ${d.getDay() === 0 ? 'text-danger' : 'text-sub'}`}>
              {weekdayRel(date, today)}
            </span>
          </div>
          <span
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-bold ${
              isToday ? 'bg-accent text-on-accent' : 'border border-line bg-card text-ink'
            }`}
          >
            {relativeShort(date, today)}
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-xs text-sub">{total === 0 ? '비어 있음' : `${done.length}/${total} 완료`}</p>
      </header>

      <form onSubmit={submit} className="mb-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="+ 할 일 추가"
          className="w-full rounded-lg border border-dashed border-line bg-transparent px-3 py-2.5 text-sm outline-none transition-colors focus:border-accent focus:bg-card"
        />
      </form>

      {isPast && todo.length > 0 && (
        <button
          onClick={() => actions.moveMany(todo, today)}
          className="mb-2 flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2.5 text-sm font-semibold text-on-accent transition-colors hover:bg-accent-hover active:scale-[0.99]"
        >
          남은 {todo.length}개 오늘로 이월 <IconArrowRight className="h-4 w-4" />
        </button>
      )}

      <div ref={body} data-col-body className="relative min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {drop && drop.mode === 'line' && <DropLine y={drop.y} left={drop.left} release={drop.release} />}
        {drop && drop.mode !== 'line' && (
          <div className="absolute right-0 z-20" style={{ top: drop.y, left: drop.left, height: drop.h }}>
            <DropZones mode={drop.mode} />
          </div>
        )}
        {col.blocks.length > 0 && (
          <ul className="space-y-1.5">
            {col.blocks.map((b) => (
              <FamilyCard key={b.key} block={b} today={today} onOpen={onOpen}>
                {b.rows.map((row) =>
                  row.ghost ? (
                    ghostRow(row, row.ghost)
                  ) : (
                    <Fragment key={row.id}>
                      <TaskItem
                        row={row}
                        today={today}
                        actions={actions}
                        draggable={!b.sunk}
                        onOpen={onOpen}
                        onAdd={setAdding}
                      />
                      {adding === row.id && (
                        <li className="py-1.5 pr-2.5" style={{ paddingLeft: 10 + (row.depth + 1) * INDENT }}>
                          <AddChild
                            parent={row.task}
                            tree={tree}
                            today={today}
                            actions={actions}
                            autoFocus
                            onClose={() => setAdding(null)}
                          />
                        </li>
                      )}
                    </Fragment>
                  ),
                )}
              </FamilyCard>
            ))}
          </ul>
        )}
        {total === 0 && ghosts.length === 0 && dropped.length === 0 && (
          <p className="px-1 pt-6 text-center text-xs text-sub">
            {isPast ? '기록 없음' : `${monthDay(date)}에 할 일을 추가하거나 다른 날에서 끌어다 놓으세요`}
          </p>
        )}
        {dropped.length > 0 && (
          <details className="pt-1">
            <summary className="cursor-pointer select-none text-xs text-sub">포기 {dropped.length}</summary>
            <ul className="mt-1 space-y-0.5">
              {dropped.map((t) => (
                <li key={t.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-sub">
                  <span className="flex-1 truncate line-through">{t.title}</span>
                  <button
                    onClick={() => actions.restoreTask(t)}
                    className="rounded px-2 py-1 text-xs hover:bg-paper hover:text-ink"
                  >
                    되돌리기
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  )
}

export default memo(DayColumn)
