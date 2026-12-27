import { useEffect, useState } from 'react'
import { nextCard, onCard, type Card } from '../lib/celebrate'
import { IconFlame } from './Icons'

const pick = (list: string[], n: number) => list[n % list.length]

const ATTEND = [
  '오늘도 첫 도미노를 넘겼어요!',
  '시작이 가장 어려운데, 해냈어요.',
  '이 한 칸이 내일을 밀어 줘요.',
  '꾸준함이 이기는 중이에요.',
  '어제의 나보다 한 칸 더 왔어요.',
]
const LINES = {
  top: [
    '오늘 가장 중요한 일을 해냈어요.',
    '이제부터는 다 덤이에요.',
    '제일 무거운 도미노가 넘어갔어요.',
    '핵심은 끝났어요. 마음 놓아도 돼요.',
  ],
  goal: ['멀리 있던 목표가 진짜가 됐어요.', '하루하루가 모여 여기까지 왔어요.', '이건 오래 자랑해도 되는 일이에요.'],
  day: [
    '남김없이 다 넘어뜨렸어요. 푹 쉬어도 돼요.',
    '오늘은 완벽하게 이긴 날이에요.',
    '계획한 걸 다 해내는 사람, 바로 당신이에요.',
    '깔끔해요! 내일의 나도 고마워할 거예요.',
  ],
}

function special(streak: number): string | null {
  if (streak === 1) return '새로운 연속 출석의 첫날이에요!'
  if (streak === 7) return '일주일을 꽉 채웠어요!'
  if (streak === 30) return '한 달 연속이에요. 습관이 됐어요!'
  if (streak === 365) return '1년 연속. 전설이에요!'
  return streak % 50 === 0 ? `${streak}일 연속! 대단해요.` : null
}

/** 도미노 마스코트 */
export function Mino({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 72" className={className} aria-hidden="true">
      <rect x="4" y="2" width="40" height="68" rx="11" fill="var(--color-accent)" />
      <g fill="none" stroke="var(--color-on-accent)" strokeWidth="3" strokeLinecap="round">
        <path d="M12 20q3.5-5 7 0M29 20q3.5-5 7 0" />
        <path d="M18 27q6 7 12 0" />
        <path d="M11 38h26" strokeWidth="2" opacity=".6" />
      </g>
      <g fill="var(--color-on-accent)">
        <circle cx="16" cy="48" r="3.4" />
        <circle cx="32" cy="48" r="3.4" />
        <circle cx="16" cy="60" r="3.4" />
        <circle cx="32" cy="60" r="3.4" />
      </g>
    </svg>
  )
}

/** 출석 인정과 오늘 전부 완료를 크게 축하하는 카드. 뒤의 화면은 그대로 쓸 수 있다 */
export default function Celebration() {
  const [card, setCard] = useState<Card | null>(null)
  useEffect(() => onCard(setCard), [])
  if (!card) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-[45] flex items-center justify-center p-4" role="status">
      <button
        key={card.kind}
        onClick={nextCard}
        className={`pop-in pointer-events-auto flex w-full flex-col items-center gap-2 rounded-3xl bg-card px-6 text-center shadow-2xl ${
          card.kind === 'finale' ? 'max-w-sm border-4 border-accent py-7' : 'max-w-xs border-2 border-accent/40 py-5'
        }`}
      >
        {card.kind === 'attend' ? (
          <>
            <span className="flex items-center text-flame">
              <IconFlame className="flame-in h-20 w-20" />
              <Count to={card.streak} />
            </span>
            <span className="text-lg font-extrabold">{card.streak}일 연속 출석!</span>
            <span className="flex gap-2">
              {card.week.map((d, i) => (
                <span key={i} className="flex flex-col items-center gap-1">
                  <span className={`text-[11px] ${d.today ? 'font-bold text-accent' : 'text-sub'}`}>{d.label}</span>
                  <span
                    className={`h-4 w-4 rounded-full ${d.on ? 'bg-accent' : 'bg-line'} ${d.today ? 'dot-in' : ''}`}
                  />
                </span>
              ))}
            </span>
            <span className="text-sm text-sub">{special(card.streak) ?? pick(ATTEND, card.streak)}</span>
            {card.shield && (
              <span className="rounded-full bg-accent/10 px-3 py-1 text-sm font-bold text-accent">
                보호권 1개 획득!
              </span>
            )}
          </>
        ) : (
          <>
            <Mino className="hop h-32 [@media(max-height:480px)]:h-16" />
            <span className="text-3xl font-extrabold text-accent">{card.title}</span>
            <span className="text-base text-sub">{pick(LINES[card.what], card.count)}</span>
          </>
        )}
      </button>
    </div>
  )
}

/** 어제의 숫자가 오늘의 숫자로 바뀐다 */
function Count({ to }: { to: number }) {
  const [n, setN] = useState(to - 1)
  useEffect(() => {
    const t = setTimeout(() => setN(to), 420)
    return () => clearTimeout(t)
  }, [to])
  return (
    <span key={n} className={`text-6xl font-extrabold leading-none ${n === to ? 'num-in' : 'opacity-50'}`}>
      {n}
    </span>
  )
}
