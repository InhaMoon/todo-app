import { useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { EVERY_DAY, ruleLabel } from '../lib/repeat'
import type { Repeat } from '../lib/types'
import { IconRepeat } from './Icons'
import RepeatPicker from './RepeatPicker'

function Editor({ r, today, actions, onClose }: { r: Repeat; today: string; actions: Actions; onClose: () => void }) {
  const [title, setTitle] = useState(r.title)
  const rename = () => {
    const t = title.trim()
    if (t && t !== r.title) actions.saveRepeat(r.id, t, r, null)
    else setTitle(r.title)
  }
  return (
    <div className="space-y-2.5 border-t border-line p-3">
      <input
        value={title}
        aria-label="이름"
        onChange={(e) => setTitle(e.target.value)}
        onBlur={rename}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
      />
      <RepeatPicker
        rule={r}
        date={today}
        onPick={(rule) => actions.saveRepeat(r.id, title.trim() || r.title, rule, null)}
      />
      <div className="flex justify-between text-sm">
        <button onClick={() => actions.stopRepeat(r.id, null)} className="rounded-lg px-2 py-1.5 text-danger">
          반복 그만두기
        </button>
        <button onClick={onClose} className="rounded-lg px-2 py-1.5 text-accent">
          닫기
        </button>
      </div>
    </div>
  )
}

/** 반복 규칙 모아 보기 */
export default function RepeatList({
  repeats,
  today,
  actions,
}: {
  repeats: Repeat[]
  today: string
  actions: Actions
}) {
  const [title, setTitle] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div className="space-y-2">
      <h2 className="text-lg font-semibold">반복</h2>
      <ul className="space-y-1.5">
        {repeats.map((r) => (
          <li key={r.id} className="rounded-xl border border-line bg-card">
            <button
              onClick={() => setOpen(open === r.id ? null : r.id)}
              aria-expanded={open === r.id}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
            >
              <IconRepeat className="h-4 w-4 shrink-0 text-accent" />
              <span className="min-w-0 flex-1 break-words text-sm">{r.title}</span>
              <span className="shrink-0 text-xs text-sub">{ruleLabel(r)}</span>
            </button>
            {open === r.id && <Editor r={r} today={today} actions={actions} onClose={() => setOpen(null)} />}
          </li>
        ))}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const t = title.trim()
          if (!t) return
          const id = crypto.randomUUID()
          actions.saveRepeat(id, t, { days: EVERY_DAY, month_day: null }, null)
          setOpen(id)
          setTitle('')
        }}
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="+ 반복할 일 추가 (예: 물 마시기)"
          className="w-full rounded-lg border border-dashed border-line bg-transparent px-3 py-2 text-sm outline-none focus:border-accent focus:bg-card"
        />
      </form>
    </div>
  )
}
