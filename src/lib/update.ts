import { useEffect } from 'react'

const CHECK_MS = 5 * 60_000
const IDLE_MS = 30_000
const ASSET = /\/assets\/index-[\w-]+\.js/

/** 화면을 바꿔도 하던 일이 끊기지 않는 상태인지 */
function idle(lastInput: number) {
  const el = document.activeElement
  const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement
  return !typing && !document.querySelector('.fixed.inset-0') && Date.now() - lastInput > IDLE_MS
}

/** 새 버전이 배포되면 저장이 끝나고 쓰지 않는 때에 새로고침한다 */
export function useAutoUpdate(saving: () => boolean) {
  useEffect(() => {
    if (import.meta.env.DEV) return
    const mine = [...document.scripts].map((s) => ASSET.exec(s.src)?.[0]).find(Boolean)
    if (!mine) return
    let stale = false
    let checkedAt = Date.now()
    let lastInput = Date.now()
    const touch = () => {
      lastInput = Date.now()
    }
    const check = async (returned: boolean) => {
      if (document.visibilityState !== 'visible') return
      if (!stale && Date.now() - checkedAt > (returned ? 60_000 : CHECK_MS)) {
        checkedAt = Date.now()
        try {
          const found = ASSET.exec(await (await fetch('/', { cache: 'no-store' })).text())?.[0]
          stale = found !== undefined && found !== mine
        } catch {
          return
        }
      }
      if (stale && !saving() && idle(returned ? 0 : lastInput)) location.reload()
    }
    const onVisible = () => void check(true)
    const timer = setInterval(() => void check(false), 15_000)
    const inputs = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove'] as const
    for (const k of inputs) window.addEventListener(k, touch, { passive: true })
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      for (const k of inputs) window.removeEventListener(k, touch)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [saving])
}
