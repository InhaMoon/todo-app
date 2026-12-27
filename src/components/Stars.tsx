import { STAR_MAX } from '../lib/star'
import { IconStar } from './Icons'

/** 끝낸 만큼 넘어지는 작은 도미노 세 개 */
function Tiles({ picked, done }: { picked: number; done: number }) {
  return (
    <span aria-hidden className="flex items-end gap-[7px] pr-3">
      {Array.from({ length: STAR_MAX }, (_, i) => (
        <span
          key={i}
          className={`h-5 w-2.5 origin-bottom-right rounded-[3px] transition-all duration-300 ${
            i < done ? 'rotate-[62deg] bg-accent' : i < picked ? 'bg-accent/45' : 'border border-dashed border-sub/60'
          }`}
        />
      ))}
    </span>
  )
}

/** 오늘의 3 묶음. 고른 할 일을 크게 보여 준다 */
export function StarBox({
  title,
  picked,
  done,
  children,
}: {
  title: string
  picked: number
  done: number
  children: React.ReactNode
}) {
  const left = STAR_MAX - picked
  return (
    <section aria-label={title} className="rounded-2xl border-2 border-accent/45 bg-accent/10 p-2">
      <div className={`flex items-center gap-1.5 px-1 ${picked ? 'mb-2' : ''}`}>
        <IconStar className="h-4 w-4 shrink-0 text-accent" />
        <h3 className="shrink-0 text-sm font-bold">{title}</h3>
        <span className="min-w-0 flex-1 truncate text-xs text-sub">
          {picked === 0
            ? '별을 눌러 3개 고르기'
            : picked === STAR_MAX && done === STAR_MAX
              ? '모두 끝!'
              : left > 0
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
      aria-label={on ? '오늘의 3에서 빼기' : '오늘의 3으로 고르기'}
      title={on ? '오늘의 3에서 빼기' : '오늘의 3으로 고르기'}
      className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-transform before:absolute before:-inset-1.5 before:content-[''] active:scale-75 ${
        on ? 'text-accent' : 'text-sub/60 hover:text-accent'
      }`}
    >
      <IconStar className="h-5 w-5" hollow={!on} />
    </button>
  )
}
