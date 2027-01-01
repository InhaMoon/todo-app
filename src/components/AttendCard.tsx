import { SHIELD_EVERY, SHIELD_MAX } from '../lib/dates'
import { STAR_MAX } from '../lib/star'
import { IconCheck, IconShield } from './Icons'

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

/** 오늘 출석까지 남은 일과 보호권 */
export default function AttendCard({
  attended,
  shields,
  done,
  total,
  overdue,
  picked,
  decided,
  onClean,
}: {
  attended: boolean
  shields: number
  done: number
  total: number
  overdue: number
  /** 별이 붙은 할 일 수 */
  picked: number
  decided: boolean
  /** 지난 할 일 정리 창 열기 */
  onClean: () => void
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-line bg-card p-4 text-sm">
      <h2 className="text-base font-bold">{attended ? '오늘 출석했습니다' : '오늘 출석하려면'}</h2>
      {!attended && (
        <ul className="space-y-2">
          <Step ok={overdue === 0}>
            지난 할 일 모두 정리
            {overdue > 0 && (
              <button
                onClick={onClean}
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
      <div className="flex items-center gap-3 border-t border-line pt-3">
        <span className="flex shrink-0 gap-1" aria-hidden>
          {Array.from({ length: SHIELD_MAX }, (_, i) => (
            <IconShield key={i} className={`h-7 w-7 ${i < shields ? 'text-accent' : 'text-sub/30'}`} />
          ))}
        </span>
        <p className="text-xs text-sub">
          <b className="text-sm text-ink">
            보호권 {shields}/{SHIELD_MAX}
          </b>
          <br />
          출석 못 한 날 하나를 자동으로 막아 줍니다. 처음에 {SHIELD_MAX}개, {SHIELD_EVERY}일 이어질 때마다 1개 충전.
        </p>
      </div>
    </div>
  )
}
