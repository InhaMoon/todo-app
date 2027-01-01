import { Component, type ReactNode } from 'react'
import { clearCache } from '../lib/cache'

/** 그리다가 오류가 나면 빈 화면 대신 다시 여는 단추를 보인다 */
export default class Crash extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper p-6 text-ink">
        <p>화면을 여는 중에 문제가 생겼습니다.</p>
        <button
          onClick={() => {
            // 저장된 내용이 원인일 수 있어 지우고 서버에서 새로 받는다
            clearCache()
            location.reload()
          }}
          className="rounded-lg bg-accent px-5 py-2.5 font-semibold text-on-accent"
        >
          다시 열기
        </button>
      </main>
    )
  }
}
