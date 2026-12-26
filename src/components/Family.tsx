import type { ComponentPropsWithoutRef } from 'react'
import { placeLabel } from '../lib/tree'
import type { Block, Row } from '../lib/column'
import type { Task } from '../lib/types'
import { IconTarget } from './Icons'

const INDENT = 22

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

/** 들여쓰기와 └ 연결선을 그리는 행 */
export function RowShell({
  row,
  className = '',
  children,
  ...rest
}: { row: Row; className?: string } & ComponentPropsWithoutRef<'li'>) {
  const line = 'pointer-events-none absolute border-accent/40'
  return (
    <li {...rest} style={{ paddingLeft: 10 + row.depth * INDENT }} className={`relative py-2 pr-2.5 ${className}`}>
      {row.guides.map(
        (on, i) => on && <span key={i} className={`${line} inset-y-0 border-l-2`} style={{ left: 21 + i * INDENT }} />,
      )}
      {row.depth > 0 && (
        <>
          <span
            className={`${line} top-0 h-1/2 w-2.5 rounded-bl-md border-b-2 border-l-2`}
            style={{ left: 21 + (row.depth - 1) * INDENT }}
          />
          {!row.last && (
            <span className={`${line} inset-y-0 border-l-2`} style={{ left: 21 + (row.depth - 1) * INDENT }} />
          )}
        </>
      )}
      {children}
    </li>
  )
}
