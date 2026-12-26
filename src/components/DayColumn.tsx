import { memo, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { dateTag, monthDay, parseDate, relativeDetail, relativeShort, weekdayKo } from '../lib/dates'
import { breadcrumb, type Tree } from '../lib/tree'
import type { Task } from '../lib/types'
import { IconArrowRight } from './Icons'
import TaskItem from './TaskItem'

export interface Ghost {
  key: string
  task: Task
  to: string
}

interface Props {
  date: string
  today: string
  tasks: Task[]
  ghosts: Ghost[]
  incoming: Map<string, string>
  tree: Tree
  actions: Actions
  onOpen: (t: Task) => void
  onJump: (date: string) => void
  onDropTask: (taskId: string, date: string) => void
}

function DayColumn({ date, today, tasks, ghosts, incoming, tree, actions, onOpen, onJump, onDropTask }: Props) {
  const [title, setTitle] = useState('')
  const [over, setOver] = useState(false)

  const todo = tasks.filter((t) => t.status === 'todo')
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

  const item = (t: Task) => (
    <TaskItem
      key={t.id}
      task={t}
      today={today}
      actions={actions}
      crumb={breadcrumb(tree, t)}
      origin={incoming.get(t.id)}
      onOpen={onOpen}
    />
  )

  return (
    <section
      data-date={date}
      onDragOver={(e) => {
        e.preventDefault()
        if (!over) setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const id = e.dataTransfer.getData('text/plain')
        if (id) onDropTask(id, date)
      }}
      className={`flex h-full shrink-0 basis-[84%] snap-center md:w-[320px] md:basis-[320px] flex-col rounded-2xl border p-3 transition-colors ${
        isToday ? 'border-accent/60 bg-accent/5' : 'border-line bg-paper'
      } ${over ? 'outline-2 outline-accent' : ''}`}
    >
      <header className="mb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold leading-none tracking-tight">
                {d.getMonth() + 1}월 {d.getDate()}일
              </span>
              <span className={`text-base font-semibold ${[0, 6].includes(d.getDay()) ? 'text-danger' : 'text-sub'}`}>
                {weekdayKo(date)}요일
              </span>
            </div>
            <p className="mt-1 text-xs text-sub">{relativeDetail(date, today)}</p>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
              isToday ? 'bg-accent text-white' : 'border border-line bg-card text-sub'
            }`}
          >
            {relativeShort(date, today)}
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-xs text-sub">
          {total === 0 ? '비어 있음' : `${done.length}/${total} 완료`}
          {isPast && todo.length > 0 && <span className="font-medium text-warn"> · 미완료 {todo.length}</span>}
        </p>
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
          className="mb-2 flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover active:scale-[0.99]"
        >
          남은 {todo.length}개 오늘로 이월 <IconArrowRight className="h-4 w-4" />
        </button>
      )}

      <div data-col-body className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {todo.length > 0 && <ul className="space-y-1.5">{todo.map(item)}</ul>}
        {ghosts.length > 0 && (
          <ul className="space-y-1.5">
            {ghosts.map((g) => (
              <li
                key={g.key}
                data-node={`${g.task.id}@${date}`}
                className="flex items-center gap-2 rounded-xl border border-dashed border-warn/50 bg-warn/5 px-2.5 py-2"
              >
                <span className="min-w-0 flex-1 truncate text-sm text-sub line-through decoration-warn/60">
                  {g.task.title}
                </span>
                <button
                  onClick={() => onJump(g.to)}
                  className="flex shrink-0 items-center gap-1 rounded-full bg-warn px-2.5 py-1 text-xs font-semibold text-white active:scale-95"
                >
                  {dateTag(g.to, today)}로 이월 <IconArrowRight className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {done.length > 0 && <ul className="space-y-1.5 pt-1">{done.map(item)}</ul>}
        {total === 0 && ghosts.length === 0 && dropped.length === 0 && (
          <p className="px-1 pt-6 text-center text-xs text-sub">
            {isPast ? '기록 없음' : `${monthDay(date)}에 할 일을 추가하거나 다른 날에서 끌어다 놓으세요`}
          </p>
        )}
        {dropped.length > 0 && (
          <details className="pt-1">
            <summary className="cursor-pointer select-none text-xs text-sub">포기 {dropped.length}</summary>
            <ul className="mt-1 space-y-0.5">{dropped.map(item)}</ul>
          </details>
        )}
      </div>
    </section>
  )
}

export default memo(DayColumn)
