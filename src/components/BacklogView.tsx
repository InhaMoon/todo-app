import { Fragment, useMemo, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { useRowDrop } from '../hooks/useRowDrop'
import { setDrag } from '../lib/dnd'
import { useRecentDrops } from '../lib/drops'
import { INDENT } from '../lib/place'
import AddChild from './AddChild'
import UndoDrop from './UndoDrop'
import { DropLine, DropZones } from './DropHint'
import { addDays } from '../lib/dates'
import { buildColumn } from '../lib/column'
import type { Tree } from '../lib/tree'
import type { Repeat, Task } from '../lib/types'
import { BeforeLabel, FamilyCard, RowShell } from './Family'
import { IconArrowRight, IconPlus } from './Icons'
import RepeatList from './RepeatList'

interface Props {
  tasks: Task[]
  repeats: Repeat[]
  tree: Tree
  today: string
  actions: Actions
  onOpen: (t: Task) => void
}

export default function BacklogView({ tasks, repeats, tree, today, actions, onOpen }: Props) {
  const [title, setTitle] = useState('')
  const [adding, setAdding] = useState<string | null>(null)
  const { items: recent } = useRecentDrops()
  const col = useMemo(() => buildColumn(tasks, [], tree), [tasks, tree])
  const { body, drop, handlers } = useRowDrop(col, null, tree, actions)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    actions.addTask(t, null)
    setTitle('')
  }

  return (
    <section className="w-full flex-1 space-y-4 overflow-y-auto px-[max(1rem,calc(50%-17rem))] py-4">
      <div>
        <h2 className="text-lg font-semibold">대기</h2>
        <p className="text-sm text-sub">날짜를 정하지 않은 할 일이 쉬어 가는 곳입니다. 급하지 않아도 괜찮습니다.</p>
      </div>
      <form onSubmit={submit}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="+ 날짜 없이 추가"
          className="w-full rounded-lg border border-dashed border-line bg-transparent px-3 py-2 text-sm outline-none focus:border-accent focus:bg-card"
        />
      </form>
      <div ref={body} {...handlers} className="relative min-h-24">
        {drop && drop.mode === 'line' && <DropLine y={drop.y} left={drop.left} release={drop.release} />}
        {drop && drop.mode !== 'line' && (
          <div className="pointer-events-none absolute right-0 z-20" style={{ top: drop.y, left: drop.left, height: drop.h }}>
            <DropZones mode={drop.mode} own={drop.own} />
          </div>
        )}
        <ul className="space-y-1.5">
          {col.blocks.map((b) => (
            <FamilyCard key={b.key} block={b} today={today} onOpen={onOpen}>
              {b.rows.map((row) =>
                recent.has(row.id) ? (
                  <RowShell key={row.id} row={row} data-row-id={row.id} className="bg-danger/10!">
                    <UndoDrop task={row.task} />
                  </RowShell>
                ) : (
                  <Fragment key={row.id}>
                    <RowShell
                      key={row.id}
                      row={row}
                      data-row-id={row.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', row.task.title)
                        e.dataTransfer.effectAllowed = 'move'
                        setDrag({ id: row.id, date: null, ghost: false, x: e.clientX })
                      }}
                      onDragEnd={() => setDrag(null)}
                      className="flex cursor-grab items-center gap-2 active:cursor-grabbing"
                    >
                      <button onClick={() => onOpen(row.task)} className="min-w-0 flex-1 text-left">
                        <span className={`block text-sm ${row.blocked ? 'text-sub' : ''}`}>{row.task.title}</span>
                        {row.before && <BeforeLabel task={row.before} today={today} />}
                      </button>
                      <button
                        onClick={() => setAdding(row.id)}
                        title="하위 계획 추가"
                        aria-label="하위 계획 추가"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-paper text-ink/70 hover:text-accent"
                      >
                        <IconPlus className="h-5 w-5" />
                      </button>
                      <button
                        onClick={() => actions.moveTask(row.task, today)}
                        className="flex items-center gap-1 rounded-lg bg-paper px-3 py-2 text-sm text-sub hover:text-accent"
                      >
                        오늘 <IconArrowRight className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => actions.moveTask(row.task, addDays(today, 1))}
                        className="flex items-center gap-1 rounded-lg bg-paper px-3 py-2 text-sm text-sub hover:text-accent"
                      >
                        내일 <IconArrowRight className="h-3 w-3" />
                      </button>
                    </RowShell>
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
          {tasks.length === 0 && <li className="py-6 text-center text-sm text-sub">대기 중인 할 일이 없습니다.</li>}
        </ul>
      </div>
      <RepeatList repeats={repeats} today={today} actions={actions} />
    </section>
  )
}
