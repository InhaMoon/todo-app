import { useEffect, useRef } from 'react'
import { useDialog } from '../hooks/useDialog'
import { addDays, parseDate, weekStart, weekdayKo } from '../lib/dates'
import { weekSummary, type Rec } from '../lib/record'
import { IconCheck, IconChevronLeft, IconChevronRight } from './Icons'

/** 한 주에 해낸 일. 일요일에 처음 열 때 한 번 뜨고, 통계에서 지난 주들을 넘겨 본다 */
export default function WeekCard({
  recs,
  checkinDates,
  week,
  today,
  onWeek,
  onClose,
}: {
  recs: Rec[]
  checkinDates: string[]
  week: string
  today: string
  /** 있으면 다른 주로 넘길 수 있다 */
  onWeek?: (week: string) => void
  onClose: () => void
}) {
  const box = useDialog<HTMLDivElement>()
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  }, [onClose])
  useEffect(() => {
    // 통계 위에 떠 있을 때 Esc 는 이 카드만 닫는다
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      close.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const s = weekSummary(recs, checkinDates, week)
  const last = addDays(weekStart(today), -7)
  const [a, b] = [parseDate(week), parseDate(addDays(week, 6))]
  const best = Math.max(...s.days)
  const lines = [
    best > 0 && `가장 많이 끝낸 날: ${weekdayKo(addDays(week, s.days.indexOf(best)))}요일 ${best}개`,
    s.goals.done > 0 &&
      `주간 목표 ${s.goals.done}개 ${s.goals.total > 1 && s.goals.done === s.goals.total ? '모두 ' : ''}완료`,
    s.prev > 0 && s.done > s.prev && `그 전주보다 ${s.done - s.prev}개 더 끝냄`,
  ].filter((x): x is string => !!x)
  const page = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-paper disabled:invisible'

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-label="한 주 요약"
        onClick={(e) => e.stopPropagation()}
        className="pop-in max-h-full w-full max-w-sm overflow-y-auto rounded-3xl bg-card p-5 shadow-xl outline-none"
      >
        <div className="flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-sub">
              {a.getMonth() + 1}월 {a.getDate()}일 ~ {b.getMonth() === a.getMonth() ? '' : `${b.getMonth() + 1}월 `}
              {b.getDate()}일
            </p>
            <h2 className="text-xl font-extrabold">
              {week === last ? '지난주에' : '이 주에'} {s.done}개를 넘어뜨렸어요
            </h2>
          </div>
          {onWeek && (
            <>
              <button onClick={() => onWeek(addDays(week, -7))} aria-label="앞 주" className={page}>
                <IconChevronLeft />
              </button>
              <button
                onClick={() => onWeek(addDays(week, 7))}
                disabled={week >= last}
                aria-label="다음 주"
                className={page}
              >
                <IconChevronRight />
              </button>
            </>
          )}
        </div>
        <div className="mt-4 flex gap-2.5">
          <div className="flex-1 rounded-2xl bg-blaze p-3 text-on-blaze">
            <p className="text-3xl font-extrabold leading-none">{s.attended}일</p>
            <p className="mt-1 text-xs font-semibold">출석</p>
          </div>
          <div className="flex-1 rounded-2xl bg-accent/10 p-3">
            <p className="text-3xl font-extrabold leading-none">{s.top}번</p>
            <p className="mt-1 text-xs font-semibold">Top 3 완료</p>
          </div>
        </div>
        <div className="mt-5 flex h-28 items-end gap-2.5 border-b border-line">
          {s.days.map((n, i) => (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end">
              <span className="text-xs font-bold">{n}</span>
              <span
                className="mt-0.5 w-full shrink-0 rounded-t-[4px] bg-accent"
                style={{ height: `${best ? (n / best) * 80 : 0}%` }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-2.5 text-center text-xs text-sub">
          {s.days.map((_, i) => (
            <span key={i} className="flex-1">
              {weekdayKo(addDays(week, i))}
            </span>
          ))}
        </div>
        <ul className="mt-3 space-y-2 text-sm">
          {lines.map((t) => (
            <li key={t} className="flex items-center gap-2">
              <IconCheck className="h-4 w-4 shrink-0 text-accent" />
              {t}
            </li>
          ))}
        </ul>
        <button
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-accent py-3 font-bold text-on-accent hover:bg-accent-hover"
        >
          {onWeek ? '닫기' : '이번 주 시작하기'}
        </button>
      </div>
    </div>
  )
}
