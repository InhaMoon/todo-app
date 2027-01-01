import { leans } from '../lib/domino'
import { STAR_MAX } from '../lib/star'
import { IconStar } from './Icons'

/** 작은 도미노의 너비, 높이, 사이 (px) */
const W = 9
const H = 21
const GAP = 7
/** 끝낸 개수별 기울기. 마지막으로 넘어진 것은 서 있는 다음 것에 기대고, 다 끝나면 차례로 포개진다 */
const LEANS = Array.from({ length: STAR_MAX + 1 }, (_, done) => leans(STAR_MAX, done, W, H, GAP))

/** 끝낸 만큼 넘어지는 작은 도미노 세 개 */
function Tiles({ picked, done }: { picked: number; done: number }) {
  return (
    <span aria-hidden className="flex items-end" style={{ gap: GAP, paddingRight: H - 2 }}>
      {Array.from({ length: STAR_MAX }, (_, i) => (
        <span
          key={i}
          className={`origin-bottom-right rounded-[2px] transition-[rotate,background-color] duration-300 ease-in ${
            i < done ? 'bg-accent' : i < picked ? 'bg-accent/45' : 'border border-dashed border-sub/60'
          }`}
          style={{
            width: W,
            height: H,
            rotate: `${LEANS[Math.min(done, STAR_MAX)][i]}deg`,
            transitionDelay: `${i * 60}ms`,
          }}
        />
      ))}
    </span>
  )
}

/** Top 3 묶음. 고른 할 일을 크게 보여 준다 */
export function StarBox({
  picked,
  done,
  all,
  last,
  children,
}: {
  picked: number
  done: number
  /** 더 고를 할 일이 없음 */
  all: boolean
  /** 할 일은 다 끝냈고 별만 남음 */
  last?: boolean
  children: React.ReactNode
}) {
  const left = STAR_MAX - picked
  return (
    <section aria-label="Top 3" className="rounded-2xl border-2 border-accent/45 bg-accent/10 p-2">
      <div className={`flex items-center gap-1.5 px-1 ${picked ? 'mb-2' : ''}`}>
        <IconStar className="h-4 w-4 shrink-0 text-accent" />
        <h3 className="shrink-0 text-sm font-bold">Top 3</h3>
        <span className="min-w-0 flex-1 truncate text-xs text-ink/70">
          {last && !all
            ? '별을 눌러야 출석입니다'
            : picked === 0
              ? '별을 눌러 3개 고르기'
              : done === STAR_MAX || (all && done === picked)
                ? '완료!'
                : left > 0 && !all
                  ? `${left}개 더 고를 수 있음`
                  : `${done}/${picked}`}
        </span>
        <Tiles picked={picked} done={done} />
      </div>
      {children}
    </section>
  )
}

/** 별 단추 */
export function StarButton({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      aria-label={on ? 'Top 3에서 빼기' : 'Top 3로 고르기'}
      title={on ? 'Top 3에서 빼기' : 'Top 3로 고르기'}
      className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-transform before:absolute before:-inset-1.5 before:content-[''] active:scale-75 ${
        on ? 'text-accent' : 'text-sub/60 hover:text-accent'
      }`}
    >
      <IconStar className="h-5 w-5" hollow={!on} />
    </button>
  )
}
