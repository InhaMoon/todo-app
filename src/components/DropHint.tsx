/** 끌어 놓을 자리 표시: 줄(순서) 또는 하위/연속 선택 */
export function DropLine({ y, left }: { y: number; left: number }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute right-0 z-20 h-1 rounded-full bg-accent"
      style={{ top: y, left }}
    />
  )
}

export function DropZones({ mode }: { mode: 'nest' | 'link' }) {
  const cell = (on: boolean) =>
    `flex flex-1 items-center justify-center rounded-lg border-2 text-xs font-bold transition-colors ${
      on ? 'border-accent bg-accent text-on-accent' : 'border-dashed border-accent/50 bg-card/90 text-sub'
    }`
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-20 flex gap-1 p-1">
      <span className={cell(mode === 'nest')}>└ 하위로 넣기</span>
      <span className={cell(mode === 'link')}>↓ 이어서 하기</span>
    </div>
  )
}
