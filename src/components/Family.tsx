import type { ComponentPropsWithoutRef } from 'react'
import { placeLabel } from '../lib/tree'
import type { Block, Row } from '../lib/column'
import { INDENT } from '../lib/place'
import type { Task } from '../lib/types'
import { IconTarget } from './Icons'

/** 상위-하위가 붙어 있는 카드 하나 */
export function FamilyCard({
  block,
  today,
  onOpen,
  children,
}: {
  block: Block
  today: string
  onOpen: (t: Task) => void
  children: React.ReactNode
}) {
  const onlyGhosts = block.rows.every((r) => r.ghost)
  return (
    <li
      className={`overflow-hidden rounded-xl border ${
        onlyGhosts ? 'border-dashed border-warn/50 bg-card' : 'border-line bg-card'
      }`}
    >
      {block.label && (
        <button
          onClick={() => onOpen(block.label as Task)}
          title="상위 계획 열기"
          className="flex w-full items-center gap-1.5 px-2.5 pt-2 text-left text-xs text-sub hover:text-ink"
        >
          <IconTarget className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="min-w-0 truncate font-semibold">{block.label.title}</span>
          <span className="shrink-0 text-[10px]">{placeLabel(block.label, today)}</span>
        </button>
      )}
      <ul>{children}</ul>
    </li>
  )
}

/** 다른 곳에 있는 앞 계획 표시 */
export function BeforeLabel({ task, today }: { task: Task; today: string }) {
  return (
    <span className="mt-0.5 flex items-center gap-1 text-[11px] text-sub">
      <span aria-hidden className="font-bold text-accent">
        ↓
      </span>
      <span className="min-w-0 truncate">{task.title}</span>
      <span className="shrink-0 text-[10px]">{placeLabel(task, today)} 다음</span>
    </span>
  )
}

/** 들여쓰기와 └ 연결선을 그리는 행 */
export function RowShell({
  row,
  className = '',
  onUnlink,
  children,
  ...rest
}: { row: Row; className?: string; onUnlink?: () => void } & ComponentPropsWithoutRef<'li'>) {
  const gap = row.linked ? 16 : 0
  const line = 'pointer-events-none absolute border-accent/40'
  return (
    <li
      {...rest}
      style={{ paddingLeft: 10 + row.depth * INDENT, paddingTop: 8 + gap }}
      className={`relative pb-2 pr-2.5 ${className}`}
    >
      {row.guides.map(
        (on, i) => on && <span key={i} className={`${line} inset-y-0 border-l-2`} style={{ left: 21 + i * INDENT }} />,
      )}
      {row.depth > 0 && (
        <>
          <span
            className={`${line} top-0 w-2.5 rounded-bl-md border-b-2 border-l-2`}
            style={{ left: 21 + (row.depth - 1) * INDENT, height: `calc(50% + ${gap / 2}px)` }}
          />
          {!row.last && (
            <span className={`${line} inset-y-0 border-l-2`} style={{ left: 21 + (row.depth - 1) * INDENT }} />
          )}
        </>
      )}
      {row.linked && (
        <button
          onClick={onUnlink}
          disabled={!onUnlink}
          title={onUnlink ? '이어서 하기 해제' : undefined}
          aria-label="이어진 계획"
          className="absolute top-0 flex h-5 w-6 items-center justify-center text-accent"
          style={{ left: 10 + row.depth * INDENT }}
        >
          <svg viewBox="0 0 12 20" className="h-5 w-3" aria-hidden="true">
            <path
              d="M6 1v16M2 13l4 4.5L10 13"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}
      {children}
    </li>
  )
}
