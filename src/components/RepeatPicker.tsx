import { useState } from 'react'
import { KINDS, WEEKDAYS, kindOf, ruleFor, type RuleKind } from '../lib/repeat'
import type { Rule } from '../lib/types'

const chip = (on: boolean) =>
  `rounded-full px-3 py-1.5 text-sm ${on ? 'bg-accent font-semibold text-on-accent' : 'border border-line bg-card hover:bg-paper'}`

/** 반복 주기 고르기. onStop을 주면 '안 함'도 고를 수 있다 */
export default function RepeatPicker({
  rule,
  date,
  onPick,
  onStop,
}: {
  rule: Rule | null
  date: string
  onPick: (r: Rule) => void
  onStop?: () => void
}) {
  /** 매주를 고른 뒤 요일이 우연히 매일·평일과 같아져도 요일 단추를 계속 보여 준다 */
  const [weekly, setWeekly] = useState(false)
  const kind: RuleKind | null = rule && (weekly && rule.days ? 'week' : kindOf(rule))

  const toggle = (i: number) => {
    const days = rule?.days ?? []
    const next = days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort((a, b) => a - b)
    if (next.length) onPick({ days: next, month_day: null })
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {onStop && (
          <button type="button" onClick={() => rule && onStop()} aria-pressed={!rule} className={chip(!rule)}>
            안 함
          </button>
        )}
        {KINDS.map((k) => (
          <button
            type="button"
            key={k.id}
            aria-pressed={kind === k.id}
            onClick={() => {
              if (kind === k.id) return
              setWeekly(k.id === 'week')
              onPick(ruleFor(k.id, date))
            }}
            className={chip(kind === k.id)}
          >
            {k.label}
          </button>
        ))}
      </div>
      {kind === 'week' && (
        <div className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((w, i) => {
            const on = !!rule?.days?.includes(i)
            return (
              <button
                type="button"
                key={w}
                aria-pressed={on}
                onClick={() => {
                  setWeekly(true)
                  toggle(i)
                }}
                className={`h-9 rounded-lg text-sm ${
                  on ? 'bg-accent font-semibold text-on-accent' : 'border border-line bg-card text-sub'
                }`}
              >
                {w}
              </button>
            )
          })}
        </div>
      )}
      {kind === 'month' && (
        <label className="flex items-center gap-2 text-sm">
          매월
          <select
            value={rule?.month_day ?? 1}
            onChange={(e) => onPick({ days: null, month_day: Number(e.target.value) })}
            className="rounded-lg border border-line bg-card px-2 py-1.5"
          >
            {Array.from({ length: 31 }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}일
              </option>
            ))}
          </select>
          {(rule?.month_day ?? 0) > 28 && <span className="text-xs text-sub">없는 달에는 말일</span>}
        </label>
      )}
    </div>
  )
}
