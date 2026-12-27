import { addDays, computeStreak, parseDate } from '../lib/dates'
import { IconFlame } from './Icons'

const INITIALS = 'SMTWTFS'

interface Props {
  checkinDates: string[]
  today: string
  done: number
  total: number
}

export default function StreakCard({ checkinDates, today, done, total }: Props) {
  const { streak, checkedToday } = computeStreak(checkinDates, today)
  const set = new Set(checkinDates)
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - parseDate(today).getDay()))
  const pct = total ? done / total : 0
  const R = 13
  const C = 2 * Math.PI * R

  return (
    <div className="flex items-center gap-2 rounded-2xl border border-line bg-card px-2 md:gap-3 md:px-3 py-1.5">
      <div className={`flex items-center gap-0.5 md:gap-1 ${checkedToday ? 'text-flame' : 'text-sub'}`}>
        <IconFlame className="h-7 w-7 md:h-9 md:w-9" />
        <span className="text-2xl font-extrabold leading-none md:text-3xl">{streak}</span>
        <span className="text-xs font-bold md:text-sm">일</span>
      </div>
      <div className="flex gap-1.5" title="이번 주 출석">
        {week.map((d) => (
          <span key={d} className="flex w-2.5 flex-col items-center gap-0.5">
            <span className={`text-[9px] leading-none ${d === today ? 'font-bold text-accent' : 'text-sub'}`}>
              {INITIALS[parseDate(d).getDay()]}
            </span>
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                set.has(d)
                  ? 'bg-accent'
                  : d === today
                    ? 'border border-accent'
                    : d > today
                      ? 'border border-line'
                      : 'bg-line'
              }`}
            />
          </span>
        ))}
      </div>
      <div className="relative hidden h-8 w-8 md:block" title={`오늘 ${done}/${total}`}>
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
      </div>
    </div>
  )
}
