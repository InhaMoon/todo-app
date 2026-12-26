/** 앞 계획에서 이어진다는 표시. 해제는 묶음 밖으로 끌어서 한다 */
export default function LinkArrow({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg
      style={style}
      viewBox="0 0 10 12"
      role="img"
      aria-label="이어진 계획"
      className={`h-3 w-2.5 text-accent ${className}`}
    >
      <path
        d="M5 1v9M2 7l3 3.2L8 7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
