import { useEffect, useRef, useState } from 'react'
import { SHIELD_EVERY, SHIELD_MAX, addDays, parseDate, weekStart, type computeStreak } from '../lib/dates'
import { STAR_MAX } from '../lib/star'
import { IconCheck, IconFlame, IconShield } from './Icons'

const INITIALS = 'SMTWTFS'

interface Props {
  streak: ReturnType<typeof computeStreak>
  checkinDates: string[]
  today: string
  done: number
  total: number
  overdue: number
  /** 고른 Top 3의 수, 더 고를 것이 없는지 */
  picked: number
  decided: boolean
  /** 지난 할 일 정리 창 열기 */
  onClean: () => void
}

function Step({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex items-center gap-2 ${ok ? 'text-sub' : 'font-semibold'}`}>
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
          ok ? 'border-accent bg-accent text-on-accent' : 'border-sub/50'
        }`}
      >
        {ok && <IconCheck className="h-3 w-3" />}
      </span>
      {children}
    </li>
  )
}

export default function StreakCard({
  streak: s,
  checkinDates,
  today,
  done,
  total,
  overdue,
  picked,
  decided,
  onClean,
}: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', out)
    return () => window.removeEventListener('pointerdown', out)
  }, [open])

  const set = new Set(checkinDates)
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart(today), i))
  const pct = total ? done / total : 0
  const R = 13
  const C = 2 * Math.PI * R

  return (
    <div ref={root} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`연속 출석 ${s.streak}일, ${s.checkedToday ? '오늘 출석함' : '오늘 출석 전'}`}
        className="flex items-center gap-1.5 rounded-2xl border border-line bg-card px-2 py-1.5 hover:border-accent/50 md:gap-3 md:px-3"
      >
        <span className={`flex items-center gap-0.5 md:gap-1 ${s.checkedToday ? 'text-flame' : 'text-sub'}`}>
          <IconFlame className="h-7 w-7 md:h-9 md:w-9" />
          <span className="text-2xl font-extrabold leading-none md:text-3xl">{s.streak}</span>
          <span className="text-xs font-bold md:text-sm">일</span>
        </span>
        {s.shields > 0 && (
          <span className="flex items-center text-xs font-bold text-accent">
            <IconShield className="h-4 w-4" />
            {s.shields}
          </span>
        )}
        <span className="flex gap-0.5 max-[349px]:hidden md:gap-1.5" title="이번 주 출석">
          {week.map((d) => (
            <span key={d} className="flex w-2.5 flex-col items-center gap-0.5">
              <span className={`text-[9px] leading-none ${d === today ? 'font-bold text-accent' : 'text-sub'}`}>
                {INITIALS[parseDate(d).getDay()]}
              </span>
              <span
                className={`flex h-2.5 w-2.5 items-center justify-center rounded-full ${
                  set.has(d)
                    ? 'bg-accent'
                    : s.covered.has(d)
                      ? 'text-accent/60'
                      : d === today
                        ? 'border border-accent'
                        : d > today
                          ? 'border border-line'
                          : 'bg-line'
                }`}
              >
                {s.covered.has(d) && <IconShield className="h-3 w-3" />}
              </span>
            </span>
          ))}
        </span>
        <span className="relative hidden h-8 w-8 md:block" title={`오늘 ${done}/${total}`}>
          <svg viewBox="0 0 32 32" className="h-8 w-8 -rotate-90">
            <circle cx="16" cy="16" r={R} fill="none" strokeWidth="3" className="stroke-line" />
            <circle
              cx="16"
              cy="16"
              r={R}
              fill="none"
              strokeWidth="3"
              strokeLinecap="round"
              className="stroke-accent transition-all duration-300"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - pct)}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold">
            {total ? Math.round(pct * 100) : 0}
          </span>
        </span>
      </button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-1.5 w-72 space-y-3 rounded-2xl border border-line bg-card p-4 text-sm shadow-xl">
          <p className="font-bold">{s.checkedToday ? '오늘 출석했습니다' : '오늘 출석하려면'}</p>
          {!s.checkedToday && (
            <ul className="space-y-2">
              <Step ok={overdue === 0}>
                지난 할 일 모두 정리
                {overdue > 0 && (
                  <button
                    onClick={() => {
                      setOpen(false)
                      onClean()
                    }}
                    className="ml-auto rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-on-accent"
                  >
                    {overdue}개 정리
                  </button>
                )}
              </Step>
              <Step ok={total > 0}>오늘 할 일 하나 적기</Step>
              <Step ok={decided}>
                {total < STAR_MAX
                  ? '오늘 할 일에 모두 별 붙이기'
                  : `별로 Top 3 고르기 (${Math.min(STAR_MAX, picked)}/${STAR_MAX})`}
              </Step>
              <Step ok={done > 0}>오늘 할 일 하나 완료하기</Step>
            </ul>
          )}
          <p className="flex items-start gap-2 border-t border-line pt-3 text-xs text-sub">
            <IconShield className="h-4 w-4 shrink-0 text-accent" />
            <span>
              <b className="text-ink">
                보호권 {s.shields}/{SHIELD_MAX}
              </b>{' '}
              출석 못 한 날 하나를 자동으로 막아 줍니다. {SHIELD_EVERY}일 이어질 때마다 1개.
            </span>
          </p>
        </div>
      )}
    </div>
  )
}
