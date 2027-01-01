let show: ((text: string) => void) | null = null
let queue: { what: string; title: string }[] = []
let timer = 0
let flip = false

export const onSay = (fn: typeof show) => {
  show = fn
}

/** 화면 낭독기에 결과를 알린다. 한꺼번에 여러 개를 바꾸면 한 문장으로 묶는다 */
export function say(title: string, what: string) {
  queue.push({ title, what })
  clearTimeout(timer)
  timer = window.setTimeout(() => {
    const groups = new Map<string, string[]>()
    for (const q of queue) groups.set(q.what, [...(groups.get(q.what) ?? []), q.title])
    queue = []
    flip = !flip
    const text = [...groups].map(([w, l]) => `${l[0]}${l.length > 1 ? ` 외 ${l.length - 1}개` : ''} ${w}`).join(', ')
    // 같은 문장이 이어져도 다시 읽도록 끝을 바꾼다
    show?.(text + (flip ? '\u00a0' : ''))
  }, 50)
}
