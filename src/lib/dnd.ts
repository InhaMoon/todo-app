export interface DragInfo {
  id: string
  /** 끌기 시작한 칸의 날짜 */
  date: string | null
  ghost: boolean
  /** 계획 탭에서 끌기 시작한 항목 */
  plan?: boolean
}

let current: DragInfo | null = null

/** dragover 중에는 dataTransfer 내용을 읽을 수 없어 끌고 있는 항목을 따로 보관한다 */
export const getDrag = () => current
export const setDrag = (d: DragInfo | null) => {
  current = d
}
