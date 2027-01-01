import { addDays, weekStart, weekdayKo, type computeStreak } from '../lib/dates'
import { IconBlaze, IconShield } from './Icons'

interface Props {
  streak: ReturnType<typeof computeStreak>
  checkinDates: string[]
  today: string
  /** 통계 열기 */
  onOpen: () => void
}

export default function StreakCard({ streak: s, checkinDates, today, onOpen }: Props) {
  const set = new Set(checkinDates)
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart(today), i))
  /** 오늘 출석했으면 카드 전체가 주황색이 된다 */
  const lit = s.checkedToday
  /** 좁은 화면에서는 일수의 자릿수만큼 자리가 남을 때만 이번 주를 보인다 */
  const weekFrom = ['max-[389px]:hidden', 'max-[409px]:hidden', 'max-[429px]:hidden', 'max-[449px]:hidden'][String(s.streak).length - 1]

  return (
    <button
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label={`연속 출석 ${s.streak}일, ${s.checkedToday ? '오늘 출석함' : '오늘 출석 전'}. 눌러서 통계 보기`}
      className={`flex items-center gap-1 rounded-2xl border px-1.5 py-1.5 transition-colors md:gap-3 md:px-3 ${
        lit ? 'border-blaze bg-blaze text-on-blaze' : 'border-line bg-card hover:border-flame'
      }`}
    >
      <span className="flex items-center gap-1 md:gap-1.5">
        <IconBlaze
          className={`h-8 md:h-11 ${lit ? 'text-on-blaze' : 'text-flame'}`}
          core={lit ? 'var(--color-blaze)' : '#ffc83d'}
        />
        <span className="text-2xl font-extrabold leading-none md:text-3xl">{s.streak}</span>
        <span className="flex flex-col items-center gap-0.5 md:flex-row md:gap-3">
          {s.shields > 0 && (
            <span
              className={`flex items-center text-[11px] font-bold leading-none md:order-1 md:text-xs ${lit ? '' : 'text-accent'}`}
            >
              <IconShield className="h-3.5 w-3.5 md:h-4 md:w-4" />
              {s.shields}
            </span>
          )}
          <span className="text-xs font-bold leading-none md:text-sm">일</span>
        </span>
      </span>
      <span className={`flex gap-0.5 md:gap-1.5 ${weekFrom}`} title="이번 주 출석">
        {week.map((d) => (
          <span key={d} className="flex w-3 flex-col items-center gap-0.5">
            <span
              className={`text-[10px] leading-none ${
                d === today ? 'font-extrabold' : lit ? 'opacity-90' : 'text-sub'
              } ${d === today && !lit ? 'text-flame' : ''}`}
            >
              {weekdayKo(d)}
            </span>
            <span
              className={`flex h-2.5 w-2.5 items-center justify-center rounded-full ${
                set.has(d)
                  ? lit
                    ? 'bg-on-blaze'
                    : 'bg-flame'
                  : s.covered.has(d)
                    ? lit
                      ? ''
                      : 'text-accent/60'
                    : d === today
                      ? 'border-2 border-flame'
                      : d > today
                        ? `border ${lit ? 'border-on-blaze/50' : 'border-line'}`
                        : lit
                          ? 'bg-on-blaze/30'
                          : 'bg-line'
              }`}
            >
              {s.covered.has(d) && <IconShield className="h-3 w-3" />}
            </span>
          </span>
        ))}
      </span>
    </button>
  )
}
