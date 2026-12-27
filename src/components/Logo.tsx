/** 넘어지는 도미노 세 개 */
export function DominoIcon({ className }: { className?: string }) {
  const tile = (pips: number[][]) => (
    <>
      <rect x="-5" y="-26" width="10" height="26" rx="2.4" fill="var(--color-accent)" />
      <path d="M-3 -13h6" stroke="var(--color-on-accent)" strokeWidth="1" strokeLinecap="round" />
      {pips.map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r="1.35" fill="var(--color-on-accent)" />
      ))}
    </>
  )
  return (
    <svg viewBox="0 0 50 32" className={className} aria-hidden="true">
      <g transform="translate(8 30)">
        {tile([
          [0, -19.5],
          [-2, -8.5],
          [2, -4.5],
        ])}
      </g>
      <g transform="translate(19 30) rotate(16)">
        {tile([
          [-2, -21.5],
          [2, -17.5],
          [0, -6.5],
        ])}
      </g>
      <g transform="translate(30 30) rotate(40)">
        {tile([
          [-2, -21.5],
          [2, -17.5],
          [-2, -8.5],
          [2, -4.5],
        ])}
      </g>
    </svg>
  )
}

export default function Logo() {
  return (
    <span className="ml-1 flex items-center gap-1 md:ml-6 md:gap-2.5" aria-label="ToDomino">
      <span className="flex items-baseline leading-none" aria-hidden>
        <span className="text-[27px] font-extrabold tracking-tight max-[359px]:text-[22px] md:text-[42px]">ToDo</span>
        <span className="text-[15px] font-semibold text-accent max-[359px]:text-xs md:text-[21px]">mino</span>
      </span>
      <DominoIcon className="h-5 shrink-0 max-[389px]:hidden md:h-9" />
    </span>
  )
}
