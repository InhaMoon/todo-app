import { memo, useMemo, useRef, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { useRowDrop } from '../hooks/useRowDrop'
import { COLUMN_BOX, buildColumn, type Ghost, type Row } from '../lib/column'
import { monthDay, parseDate, relativeShort, weekdayRel } from '../lib/dates'
import { getDrag, setDrag } from '../lib/dnd'
import { useRecentDrops } from '../lib/drops'
import { loadDraft, saveDraft } from '../lib/drafts'
import { STAR_MAX, isStar, pickStars, starsDone } from '../lib/star'
import type { Tree } from '../lib/tree'
import type { Task } from '../lib/types'
import { arrowTone } from '../lib/tones'
import { DropMark } from './DropHint'
import { FamilyCard, RowShell } from './Family'
import { IconArrowRight, IconChevronDown } from './Icons'
import { StarBox } from './Stars'
import SyncScroll from './SyncScroll'
import TaskItem from './TaskItem'
import UndoDrop, { UndoMove } from './UndoDrop'

interface Props {
  date: string
  today: string
  tasks: Task[]
  ghosts: Ghost[]
  tree: Tree
  actions: Actions
  onOpen: (t: Task) => void
  onJump: (date: string) => void
  onGuide: () => void
  /** 할 일별 이월 화살표 색 번호 */
  tones: Map<string, number>
}

const STEPS = ['위 칸에 할 일을 적고 Enter', '별을 눌러 Top 3 고르기', '하나를 완료하면 오늘 출석']

/** 처음 쓰는 사람에게 보이는 안내 */
function FirstSteps({ onGuide }: { onGuide: () => void }) {
  return (
    <div className="space-y-3 rounded-2xl border border-line bg-card p-4">
      <ol className="space-y-2.5">
        {STEPS.map((t, i) => (
          <li key={t} className="flex items-center gap-2.5 text-sm">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-on-accent">
              {i + 1}
            </span>
            {t}
          </li>
        ))}
      </ol>
      <button onClick={onGuide} className="w-full rounded-lg border border-line py-2.5 text-sm hover:bg-paper">
        사용법 보기
      </button>
    </div>
  )
}

function DayColumn({ date, today, tasks, ghosts, tree, actions, onOpen, onJump, onGuide, tones }: Props) {
  const [title, setTitleState] = useState(() => loadDraft(date))
  const setTitle = (v: string) => {
    setTitleState(v)
    saveDraft(date, v)
  }
  const { items: recent } = useRecentDrops()

  const isToday = date === today
  const isPast = date < today
  const content = useRef<HTMLDivElement>(null)
  /** 3개를 다 고르면 나머지는 접어 둔다 */
  const [unfolded, setUnfolded] = useState(false)
  const [overStar, setOverStar] = useState(false)

  const { col, top, stars } = useMemo(() => {
    const stars = pickStars(isPast ? [] : tasks)
    const lifted = stars.family
    /** Top 3에 있다가 방금 옮겨 간 것은 그 안에 남긴다 */
    const gone = isPast ? [] : ghosts.filter((g) => g.undo && g.task.star_on === date)
    const traces = gone.length ? ghosts.filter((g) => !gone.includes(g)) : ghosts
    return {
      stars,
      top: buildColumn(
        tasks.filter((t) => lifted.has(t.id)),
        gone,
        tree,
      ),
      col: buildColumn(lifted.size ? tasks.filter((t) => !lifted.has(t.id)) : tasks, traces, tree),
    }
  }, [tasks, ghosts, tree, isPast, date])
  const { body, drop, handlers } = useRowDrop(col, date, tree, actions, (p) => {
    // 끝내지 않은 할 일은 지난 날짜로 옮기지 않는다
    return !isPast || tree.byId.get(p.id)?.scheduled_date === date
  })
  const {
    body: topBody,
    drop: topMark,
    handlers: topDrop,
  } = useRowDrop(top, date, tree, actions, (p) => {
    // 3개를 다 고른 뒤에도 고른 것의 하위로는 넣을 수 있다
    const t = tree.byId.get(p.id)
    return !!t && (stars.can(t) || !!p.parent)
  })
  const { list: picks, full } = stars
  const folded = full && !unfolded
  const todo = [...top.blocks, ...col.blocks].flatMap((b) =>
    b.rows.filter((x) => !x.ghost && x.task.status === 'todo' && !recent.has(x.id)).map((x) => x.task),
  )
  const done = tasks.filter((t) => t.status === 'done')
  const dropped = tasks.filter((t) => t.status === 'dropped')
  const total = todo.length + done.length
  const pct = total ? Math.round((done.length / total) * 100) : 0
  const d = parseDate(date)
  /** 아직 아무것도 적지 않은 사람 */
  const first = isToday && tree.byId.size === 0
  const rest = col.blocks.flatMap((b) => b.rows.filter((x) => !x.ghost))
  const showBox = top.blocks.length > 0 || (isToday && total > 0 && (todo.length > 0 || !stars.decided))

  /** Top 3 위에 놓으면 놓은 자리에서 고른 것이 된다. 이미 고른 것은 그 안에서 순서를 바꾼다 */
  const starDrop = {
    onDragOver: (e: React.DragEvent) => {
      const g = getDrag()
      const t = g && !g.ghost && !g.plan ? tree.byId.get(g.id) : undefined
      e.stopPropagation()
      const ok = !!t && t.scale === 'day' && (t.status === 'todo' || t.scheduled_date === date)
      if (ok) {
        if (stars.can(t)) e.preventDefault()
        topDrop.onDragOver(e)
      }
      const add = ok && stars.can(t) && !(t.scheduled_date === date && stars.family.has(t.id))
      if (add !== overStar) setOverStar(add)
    },
    onDragLeave: (e: React.DragEvent) => {
      topDrop.onDragLeave(e)
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOverStar(false)
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const t = tree.byId.get(getDrag()?.id ?? '')
      setOverStar(false)
      const plan = topDrop.onDrop(e)
      if (!t || (!plan && !stars.can(t))) return
      const here = t.scheduled_date === date
      if (!plan && !here) actions.moveTask(t, date)
      // 별을 뗀 하위를 묶음 안에서 옮기기만 했으면 그대로 둔다
      if (!here || !stars.family.has(t.id) || (plan?.parent === null && !isStar(t))) actions.setStar(t, true, date)
    },
  }
  /** Top 3에서 아래 목록으로 끌어 내리면 빠진다 */
  const listDrop = {
    ...handlers,
    onDragEnter: () => {
      if (folded) setUnfolded(true)
    },
    onDrop: (e: React.DragEvent) => {
      const t = tree.byId.get(getDrag()?.id ?? '')
      const out = drop && t && t.scheduled_date === date && stars.family.has(t.id)
      if (out && isStar(t)) actions.setStar(t, false)
      // 상위는 위에 남으므로 떼어 내야 아래로 내려온다
      if (out && t.parent_id && stars.family.has(t.parent_id)) actions.patchTask(t.id, { parent_id: null })
      handlers.onDrop(e)
    },
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    actions.addTask(t, date)
    setTitle('')
    if (full) setUnfolded(true)
  }

  const ghostRow = (row: Row, g: Ghost) => {
    if (g.undo)
      return (
        <RowShell key={row.id} row={row} data-node={`${row.id}@${date}`} data-row-id={row.id} className="bg-danger/10!">
          <UndoMove
            task={row.task}
            to={g.to ? `${relativeShort(g.to, today).replace(/^D.*/, monthDay(g.to))}로` : '대기로'}
          />
        </RowShell>
      )
    return (
      <RowShell
        key={row.id}
        row={row}
        data-node={`${row.id}@${date}`}
        data-row-id={row.id}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', row.task.title)
          e.dataTransfer.effectAllowed = 'move'
          setDrag({ id: row.id, date, ghost: true })
        }}
        onDragEnd={() => setDrag(null)}
        className={`flex cursor-grab items-center gap-2 active:cursor-grabbing ${row.depth % 2 ? '' : 'bg-warn/5'}`}
      >
        <span className="min-w-0 flex-1 truncate text-sm text-sub">{row.task.title}</span>
        <button
          onClick={() => g.to && onJump(g.to)}
          aria-label="이동한 날짜로 가기"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-on-accent active:scale-95"
          style={{ background: arrowTone(tones.get(row.id) ?? 0) }}
        >
          <IconArrowRight className="h-4 w-4" />
        </button>
      </RowShell>
    )
  }

  return (
    <section
      data-date={date}
      {...listDrop}
      className={`${COLUMN_BOX} ${
        isToday ? 'border-accent/60 bg-today' : 'border-line bg-paper'
      } ${drop ? 'outline-2 outline-accent' : ''}`}
    >
      <header className="mb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-2xl font-bold leading-none tracking-tight">
              {d.getMonth() + 1}월 {d.getDate()}일
            </span>
            <span
              className={`text-sm font-medium ${
                d.getDay() === 0 ? 'text-danger' : d.getDay() === 6 ? 'text-sat' : 'text-sub'
              }`}
            >
              {weekdayRel(date, today)}
            </span>
          </div>
          <span
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-bold ${
              isToday ? 'bg-accent/10 text-accent' : 'border border-line bg-card text-ink'
            }`}
          >
            {relativeShort(date, today)}
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-xs text-sub">{total === 0 ? '비어 있음' : `${done.length}/${total} 완료`}</p>
      </header>

      <form onSubmit={submit} className="mb-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="+ 할 일 추가"
          className="w-full rounded-lg border border-dashed border-line bg-transparent px-3 py-2.5 text-sm outline-none transition-colors focus:border-accent focus:bg-card"
        />
      </form>

      {isPast && todo.length > 0 && (
        <button
          onClick={() => actions.moveMany(todo, today)}
          className="mb-2 flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2.5 text-sm font-semibold text-on-accent transition-colors hover:bg-accent-hover active:scale-[0.99]"
        >
          남은 {todo.length}개 오늘로 이월 <IconArrowRight className="h-4 w-4" />
        </button>
      )}

      <SyncScroll contentRef={content}>
        {showBox && (
          <div {...starDrop} className={overStar ? 'rounded-2xl outline-2 outline-accent' : ''}>
            <StarBox
              picked={Math.min(STAR_MAX, picks.length)}
              all={stars.decided}
              last={isToday && todo.length === 0}
              done={starsDone(picks)}
            >
              {top.blocks.length > 0 && (
                <div ref={topBody} className="relative">
                  <DropMark drop={topMark} />
                  <ul className="space-y-1.5">
                    {top.blocks.map((b) => (
                      <FamilyCard key={b.key} block={b} today={today} onOpen={onOpen}>
                        {b.rows.map((row) =>
                          row.ghost ? (
                            ghostRow(row, row.ghost)
                          ) : (
                            <TaskItem
                              key={row.id}
                              row={row}
                              today={today}
                              actions={actions}
                              onOpen={onOpen}
                              big={stars.heads.has(row.id)}
                              star={isStar(row.task) ? 'on' : 'off'}
                            />
                          ),
                        )}
                      </FamilyCard>
                    ))}
                  </ul>
                </div>
              )}
            </StarBox>
          </div>
        )}
        {full && rest.length > 0 && (
          <button
            onClick={() => setUnfolded((v) => !v)}
            aria-expanded={!folded}
            className="flex w-full items-center gap-1.5 rounded-xl px-2 py-2.5 text-sm text-sub hover:bg-card hover:text-ink"
          >
            <IconChevronDown className={`h-4 w-4 transition-transform ${folded ? '-rotate-90' : ''}`} />
            <span className="font-semibold">나머지</span>
            <span className="text-xs">
              {rest.length}개 · {rest.filter((x) => x.task.status === 'done').length}개 완료
            </span>
          </button>
        )}
        <div ref={body} className="relative space-y-1.5">
          <DropMark drop={drop} />
          {!folded && col.blocks.length > 0 && (
            <ul className="space-y-1.5">
              {col.blocks.map((b) => (
                <FamilyCard key={b.key} block={b} today={today} onOpen={onOpen}>
                  {b.rows.map((row) =>
                    row.ghost ? (
                      ghostRow(row, row.ghost)
                    ) : (
                      <TaskItem
                        key={row.id}
                        row={row}
                        today={today}
                        actions={actions}
                        onOpen={onOpen}
                        star={
                          isToday && stars.can(row.task) && (row.task.status === 'todo' || !stars.decided)
                            ? 'off'
                            : undefined
                        }
                      />
                    ),
                  )}
                </FamilyCard>
              ))}
            </ul>
          )}
        </div>
        {first && <FirstSteps onGuide={onGuide} />}
        {!first && total === 0 && ghosts.length === 0 && dropped.length === 0 && (
          <p className="px-1 pt-6 text-center text-xs text-sub">
            {isPast ? '기록 없음' : `${monthDay(date)}에 할 일을 추가하거나 다른 날에서 끌어다 놓으세요`}
          </p>
        )}
        {dropped.length > 0 && (
          <details className="pt-1">
            <summary className="cursor-pointer select-none text-xs text-sub">포기 {dropped.length}</summary>
            <ul className="mt-1 space-y-0.5">
              {dropped.map((t) =>
                recent.has(t.id) ? (
                  <li key={t.id} className="rounded-lg bg-danger/10 px-2 py-1">
                    <UndoDrop task={t} />
                  </li>
                ) : (
                  <li key={t.id} className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-sub">
                    <span className="min-w-0 flex-1 truncate line-through">{t.title}</span>
                    <button
                      onClick={() => actions.restoreTask(t)}
                      className="shrink-0 rounded-lg px-2 py-1.5 text-xs hover:bg-card hover:text-ink"
                    >
                      되돌리기
                    </button>
                    <button
                      onClick={() => actions.deleteTask(t)}
                      className="shrink-0 rounded-lg px-2 py-1.5 text-xs text-danger hover:bg-danger/10"
                    >
                      삭제
                    </button>
                  </li>
                ),
              )}
            </ul>
          </details>
        )}
      </SyncScroll>
    </section>
  )
}

export default memo(DayColumn)
