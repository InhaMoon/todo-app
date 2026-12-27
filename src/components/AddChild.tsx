import { useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { SCALES, SCALE_RANK, defaultKey, nextChildMeta, type Tree } from '../lib/tree'
import type { Scale, Task } from '../lib/types'

interface Props {
  parent: Task
  tree: Tree
  today: string
  actions: Actions
  autoFocus?: boolean
  onClose?: () => void
}

const CHILD_LABEL: Record<Scale, string> = {
  day: '할 일',
  week: '주간 계획',
  month: '월간 계획',
  year: '연간 목표',
  life: '인생 목표',
}

/** 상위 계획 아래에 하위 계획을 바로 추가하는 한 줄 입력 */
export default function AddChild({ parent, tree, today, actions, autoFocus, onClose }: Props) {
  // 목표 아래에는 같은 기간의 하위 목표가 먼저다. 날짜가 있는 할 일은 목표를 달력 날짜에 놓아 만든다
  const choices = SCALES.filter((s) => (parent.scale === 'day' ? s === 'day' : s !== 'day'))
    .filter((s) => SCALE_RANK[s] <= SCALE_RANK[parent.scale])
    .reverse()
  const [scale, setScale] = useState<Scale>(parent.scale)
  const [title, setTitle] = useState('')

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    actions.addNode({
      title: t,
      scale,
      key: defaultKey(scale, parent, today),
      parent_id: parent.id,
      ...nextChildMeta(tree, parent),
    })
    setTitle('')
  }

  return (
    <form onSubmit={submit} className="space-y-1.5">
      {choices.length > 1 && (
        <div className="flex gap-1">
          {choices.map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => setScale(s)}
              className={`rounded-full px-2.5 py-1 text-xs ${
                scale === s ? 'bg-accent text-on-accent' : 'border border-line bg-card text-sub'
              }`}
            >
              {CHILD_LABEL[s]}
            </button>
          ))}
        </div>
      )}
      <input
        autoFocus={autoFocus}
        onBlur={(e) => {
          if (!title.trim() && !e.currentTarget.form?.contains(e.relatedTarget as Node | null)) onClose?.()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
            e.stopPropagation()
            onClose?.()
          }
        }}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={`+ ${CHILD_LABEL[scale]} 추가 (Enter)`}
        className="w-full rounded-lg border border-dashed border-accent/60 bg-card px-3 py-2 text-sm outline-none focus:border-accent"
      />
    </form>
  )
}
