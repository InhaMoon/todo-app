import type { DropPlan } from '../lib/place'

/** 목록 위에 놓일 자리를 그린다 */
export function DropMark({ drop }: { drop: DropPlan | null }) {
  if (!drop) return null
  if (drop.mode === 'line') return <DropLine y={drop.y} left={drop.left} release={drop.release} />
  return (
    <div className="pointer-events-none absolute right-0 z-20" style={{ top: drop.y, left: drop.left, height: drop.h }}>
      <DropZones mode={drop.mode} />
    </div>
  )
}

/** 끌어 놓을 자리 표시: 줄(순서) 또는 하위/연속 선택 */
export function DropLine({ y, left, release }: { y: number; left: number; release?: boolean }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute right-0 z-20 h-1 rounded-full bg-accent"
      style={{ top: y, left }}
    >
      {release && <ReleaseBadge />}
    </div>
  )
}

type ZoneMode = 'nest' | 'link' | 'release' | 'keep'

export function DropZones({ mode }: { mode: ZoneMode }) {
  const cell = (on: boolean) =>
    `flex flex-1 items-center justify-center rounded-lg border-2 text-xs font-bold transition-colors ${
      on ? 'border-accent bg-accent text-on-accent' : 'border-dashed border-accent/50 bg-card/90 text-sub'
    }`
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-20 flex gap-1 p-1">
      {mode === 'keep' ? (
        <span className={cell(true)}>그대로 두기</span>
      ) : (
        <>
          <span className={cell(mode === 'nest')}>└ 하위로 넣기</span>
          <span className={cell(mode !== 'nest')}>{mode === 'release' ? '연속 해제' : '↓ 이어서 하기'}</span>
        </>
      )}
    </div>
  )
}

export function ReleaseBadge() {
  return (
    <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-accent px-3 py-1 text-xs font-bold text-on-accent">
      연속 해제
    </span>
  )
}
