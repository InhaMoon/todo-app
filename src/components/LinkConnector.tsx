/** 형제 계획 사이의 "이어짐" 화살표. 눌러서 연결/해제 (연결 = 앞의 것이 끝나야 다음 진행) */
export default function LinkConnector({ linked, onToggle }: { linked: boolean; onToggle: () => void }) {
  return (
    <li className="flex justify-center" aria-label={linked ? '연결됨' : '연결 안 됨'}>
      <button
        onClick={onToggle}
        title={linked ? '연결 해제' : '다음 계획과 이어서 진행'}
        className="group flex h-5 w-16 items-center justify-center"
      >
        <svg
          viewBox="0 0 16 20"
          className={`h-5 w-4 transition-colors ${
            linked ? 'text-accent' : 'text-sub/30 group-hover:text-accent/60'
          }`}
        >
          <path
            d="M8 1v13M3.5 10.5L8 15l4.5-4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth={linked ? 2.5 : 1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={linked ? undefined : '1 3.5'}
          />
        </svg>
      </button>
    </li>
  )
}
