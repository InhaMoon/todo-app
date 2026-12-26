import { Fragment, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { addDays } from '../lib/dates'
import { groupedOrder, parentOf, type Tree } from '../lib/tree'
import type { Task } from '../lib/types'
import { IconArrowRight, IconTarget } from './Icons'

interface Props {
  tasks: Task[]
  tree: Tree
  today: string
  actions: Actions
  onOpen: (t: Task) => void
}

export default function BacklogView({ tasks, tree, today, actions, onOpen }: Props) {
  const [title, setTitle] = useState('')

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    actions.addTask(t, null)
    setTitle('')
  }

  return (
    <section className="w-full flex-1 space-y-4 overflow-y-auto p-4">
      <div>
        <h2 className="text-lg font-semibold">나중에</h2>
        <p className="text-sm text-sub">날짜를 정하지 않은 할 일. "나중에"로 보낸 항목이 여기에 모입니다.</p>
      </div>
      <form onSubmit={submit}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="+ 날짜 없이 추가"
          className="w-full rounded-lg border border-dashed border-line bg-transparent px-3 py-2 text-sm outline-none focus:border-accent focus:bg-card"
        />
      </form>
      <ul className="space-y-1.5">
        {groupedOrder(tasks, tree).map((t, i, arr) => {
          const par = parentOf(t, tree)
          const prevPar = i > 0 ? parentOf(arr[i - 1], tree) : null
          return (
            <Fragment key={t.id}>
              {par && par.id !== prevPar?.id && (
                <li className="flex items-center gap-1.5 px-1 pt-1 text-xs font-semibold text-sub">
                  <IconTarget className="h-3.5 w-3.5 text-accent" />
                  <span className="truncate">{par.title}</span>
                </li>
              )}
              <li
                className={`relative flex items-center gap-2 rounded-xl border border-line bg-card px-3 py-2 ${
                  par
                    ? 'ml-5 before:absolute before:-left-3 before:-top-2 before:bottom-1/2 before:w-3 before:rounded-bl-lg before:border-b-2 before:border-l-2 before:border-accent/30'
                    : ''
                }`}
              >
                <button onClick={() => onOpen(t)} className="min-w-0 flex-1 text-left">
                  <span className="block text-sm">{t.title}</span>
                </button>
                <button
                  onClick={() => actions.moveTask(t, today)}
                  className="flex items-center gap-1 rounded-lg bg-paper px-3 py-2 text-sm text-sub hover:text-accent"
                >
                  오늘 <IconArrowRight className="h-3 w-3" />
                </button>
                <button
                  onClick={() => actions.moveTask(t, addDays(today, 1))}
                  className="flex items-center gap-1 rounded-lg bg-paper px-3 py-2 text-sm text-sub hover:text-accent"
                >
                  내일 <IconArrowRight className="h-3 w-3" />
                </button>
              </li>
            </Fragment>
          )
        })}
        {tasks.length === 0 && <li className="py-6 text-center text-sm text-sub">나중에 할 일이 없습니다.</li>}
      </ul>
    </section>
  )
}
