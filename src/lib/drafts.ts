/** 날짜별로 입력 중인 "할 일 추가" 내용. 칸이 화면에서 멀어져 사라졌다 돌아와도 남는다 */
const drafts = new Map<string, string>()

export const loadDraft = (date: string) => drafts.get(date) ?? ''

export function saveDraft(date: string, title: string) {
  if (title) drafts.set(date, title)
  else drafts.delete(date)
}

/** 다음에 로그인한 사람에게 보이지 않게 비운다 */
export const clearDrafts = () => drafts.clear()
