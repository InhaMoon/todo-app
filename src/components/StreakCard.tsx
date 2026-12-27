import { addDays, parseDate, weekStart, type computeStreak } from '../lib/dates'
import { IconFlame, IconShield } from './Icons'

const INITIALS = 'SMTWTFS'

interface Props {
  streak: ReturnType<typeof computeStreak>
  checkinDates: string[]
  today: string
  done: number
  total: number
  /** 통계 열기 */
  onOpen: () => void
}

export default function StreakCard({ streak: s, checkinDates, today, done, total, onOpen }: Props) {
  const set = new Set(checkinDates)
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart(today), i))
  const pct = total ? done / total : 0
  const R = 13
  const C = 2 * Math.PI * R

  return (
    <button
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label={`연속 출석 ${s.streak}일, ${s.checkedToday ? '오늘 출석함' : '오늘 출석 전'}. 눌러서 통계 보기`}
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
  )
}
