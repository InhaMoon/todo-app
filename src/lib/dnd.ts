export interface DragInfo {
  id: string
  /** 끌기 시작한 칸의 날짜 */
  date: string | null
  ghost: boolean
  /** 끌기 시작한 가로 위치 */
  x: number
  /** 계획 탭에서 끌기 시작한 항목 */
  plan?: boolean
}

let current: DragInfo | null = null

/** dragover 중에는 dataTransfer 내용을 읽을 수 없어 끌고 있는 항목을 따로 보관한다 */
export const getDrag = () => current
export const setDrag = (d: DragInfo | null) => {
  current = d
}

/** 연속 계획을 오른쪽으로 끌어냈는지. 잡은 자리에서 조금만 움직인 것은 세지 않는다 */
export function pulledRight(drag: DragInfo, x: number, r: DOMRect): boolean {
  return x > Math.min(r.right - 24, Math.max(r.left + r.width / 2, drag.x + 40))
}
