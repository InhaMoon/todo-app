import { Fragment, useMemo, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { useHold } from '../hooks/useHold'
import { useRowDrop } from '../hooks/useRowDrop'
import { getDrag, setDrag } from '../lib/dnd'
import { useRecentDrops } from '../lib/drops'
import { INDENT } from '../lib/place'
import AddChild from './AddChild'
import UndoDrop from './UndoDrop'
import { DropLine, DropZones } from './DropHint'
import { buildColumn } from '../lib/column'
import type { Tree } from '../lib/tree'
import type { Repeat, Task } from '../lib/types'
import { BeforeLabel, FamilyCard, RowShell } from './Family'
import { IconPlus } from './Icons'
import SendSheet, { type SendTo } from './SendSheet'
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

  /** 넘길 곳을 고르는 중인 할 일 */
  const [send, setSend] = useState<{ id: string; to: SendTo } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [zone, setZone] = useState<SendTo | null>(null)
  const hold = useHold((id) => setSend({ id, to: 'both' }))
  const sending = send ? tree.byId.get(send.id) : undefined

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
        <p className="text-sm text-sub">
          날짜를 정하지 않은 할 일이 쉬어 가는 곳입니다. 꾹 누르면 일일계획이나 장기계획으로 넘깁니다.
        </p>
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
          <div
            className="pointer-events-none absolute right-0 z-20"
            style={{ top: drop.y, left: drop.left, height: drop.h }}
          >
            <DropZones mode={drop.mode} own={drop.own} />
          </div>
        )}
        <ul className="space-y-1.5">
          {col.blocks.map((b) => (
            <FamilyCard key={b.key} block={b} today={today} onOpen={onOpen}>
              {b.rows.map((row) => {
                const { holdStart, holdEnd, ...press } = hold(row.id)
                return recent.has(row.id) ? (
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
                      {...press}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', row.task.title)
                        e.dataTransfer.effectAllowed = 'move'
                        setDrag({ id: row.id, date: null, ghost: false, x: e.clientX })
                        holdStart()
                        // 끌기가 시작되는 순간에 화면을 바꾸면 끌기가 취소된다
                        setTimeout(() => getDrag() && setDragging(true), 0)
                      }}
                      onDragEnd={() => {
                        setDrag(null)
                        setDragging(false)
                        setZone(null)
                        holdEnd()
                      }}
                      className="flex cursor-grab items-center gap-2 select-none active:cursor-grabbing"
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
                )
              })}
            </FamilyCard>
          ))}
          {tasks.length === 0 && <li className="py-6 text-center text-sm text-sub">대기 중인 할 일이 없습니다.</li>}
        </ul>
      </div>
      {dragging && (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto grid max-w-xl grid-cols-2 gap-2 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {(['day', 'plan'] as const).map((k) => (
            <div
              key={k}
              onDragOver={(e) => {
                e.preventDefault()
                if (zone !== k) setZone(k)
              }}
              onDragLeave={() => setZone(null)}
              onDrop={(e) => {
                e.preventDefault()
                const g = getDrag()
                setDrag(null)
                if (g) setSend({ id: g.id, to: k })
              }}
              className={`pop-in flex h-20 items-center justify-center rounded-2xl border-2 border-dashed border-accent text-base font-bold shadow-lg transition-colors ${
                zone === k ? 'bg-accent text-on-accent' : 'bg-card text-accent'
              }`}
            >
              {k === 'day' ? '일일계획으로' : '장기계획으로'}
            </div>
          ))}
        </div>
      )}
      {send && sending && (
        <SendSheet
          key={send.id}
          task={sending}
          to={send.to}
          today={today}
          tree={tree}
          actions={actions}
          onClose={() => setSend(null)}
        />
      )}
      <RepeatList repeats={repeats} today={today} actions={actions} />
    </section>
  )
}
