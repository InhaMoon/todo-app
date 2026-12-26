import { useState } from 'react'
import { addTask, dropTask, restoreTask, toggleDone } from '../lib/actions'
import type { Task } from '../lib/types'

interface Props {
  tasks: Task[]
  dropped: Task[]
  today: string
  reload: () => Promise<void>
}

export default function TodayView({ tasks, dropped, today, reload }: Props) {
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')

  async function run(fn: () => Promise<void>) {
    try {
      setError('')
      await fn()
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    setTitle('')
    await run(() => addTask(t, today))
  }

  const todo = tasks.filter((t) => t.status === 'todo')
  const done = tasks.filter((t) => t.status === 'done')

  return (
    <section className="mx-auto max-w-xl p-4 space-y-4">
      <h2 className="text-lg font-semibold">오늘 · {today}</h2>
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="할 일 추가"
          className="flex-1 rounded bg-card border border-line px-3 py-2 outline-none"
        />
        <button className="rounded bg-accent text-white px-4 font-semibold hover:bg-accent-hover">추가</button>
      </form>
      {error && <p className="text-sm text-warn">{error}</p>}
      <ul className="space-y-2">
        {todo.map((t) => (
          <TaskRow key={t.id} task={t} today={today} run={run} />
        ))}
        {todo.length === 0 && <li className="text-sub">남은 할 일이 없습니다.</li>}
      </ul>
      {done.length > 0 && (
        <>
          <h3 className="pt-2 text-sm text-sub">완료 {done.length}</h3>
          <ul className="space-y-2">
            {done.map((t) => (
              <TaskRow key={t.id} task={t} today={today} run={run} />
            ))}
          </ul>
        </>
      )}
      {dropped.length > 0 && (
        <>
          <h3 className="pt-2 text-sm text-sub">포기한 항목 {dropped.length}</h3>
          <ul className="space-y-2">
            {dropped.map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded bg-card border border-line px-3 py-2">
                <span className="flex-1 text-sub line-through">{t.title}</span>
                {t.rollover_count > 0 && (
                  <span className="text-xs text-sub">이월 {t.rollover_count}</span>
                )}
                <button
                  onClick={() => void run(() => restoreTask(t, today))}
                  className="text-sm text-sub hover:text-ink"
                >
                  되돌리기
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function TaskRow({
  task,
  today,
  run,
}: {
  task: Task
  today: string
  run: (fn: () => Promise<void>) => Promise<void>
}) {
  const isDone = task.status === 'done'
  return (
    <li className="flex items-center gap-3 rounded bg-card border border-line px-3 py-2">
      <input
        type="checkbox"
        checked={isDone}
        onChange={() => void run(() => toggleDone(task))}
        className="h-5 w-5 accent-accent"
      />
      <span className={`flex-1 ${isDone ? 'text-sub line-through' : ''}`}>{task.title}</span>
      {task.rollover_count > 0 && (
        <span className="rounded bg-paper px-2 text-xs text-warn">이월 {task.rollover_count}</span>
      )}
      {!isDone && (
        <button
          onClick={() => void run(() => dropTask(task, today))}
          className="text-sm text-sub hover:text-danger"
          title="포기"
        >
          포기
        </button>
      )}
    </li>
  )
}
