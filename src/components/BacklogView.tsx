import { useState } from 'react'
import { addTask, pullToToday } from '../lib/actions'
import type { Task } from '../lib/types'

interface Props {
  tasks: Task[]
  today: string
  reload: () => Promise<void>
}

export default function BacklogView({ tasks, today, reload }: Props) {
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
    await run(() => addTask(t, null))
  }

  return (
    <section className="mx-auto max-w-xl p-4 space-y-4">
      <h2 className="text-lg font-semibold">백로그 (날짜 미정)</h2>
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="날짜 없이 할 일 추가"
          className="flex-1 rounded bg-card border border-line px-3 py-2 outline-none"
        />
        <button className="rounded bg-accent text-white px-4 font-semibold hover:bg-accent-hover">추가</button>
      </form>
      {error && <p className="text-sm text-warn">{error}</p>}
      <ul className="space-y-2">
        {tasks.map((t) => (
          <li key={t.id} className="flex items-center gap-3 rounded bg-card border border-line px-3 py-2">
            <span className="flex-1">{t.title}</span>
            {t.rollover_count > 0 && (
              <span className="rounded bg-paper px-2 text-xs text-warn">이월 {t.rollover_count}</span>
            )}
            <button
              onClick={() => void run(() => pullToToday(t, today))}
              className="text-sm text-sub hover:text-ink"
            >
              오늘로
            </button>
          </li>
        ))}
        {tasks.length === 0 && <li className="text-sub">백로그가 비어 있습니다.</li>}
      </ul>
    </section>
  )
}
