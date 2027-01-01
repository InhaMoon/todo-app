import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string

if (!url || !key) {
  throw new Error('.env.local에 VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY가 없습니다.')
}

const hash = new URLSearchParams(location.hash.slice(1))

/** 비밀번호 재설정 메일의 링크로 들어왔는지. 주소의 정보는 로그인에 쓰인 뒤 지워지므로 먼저 읽어 둔다 */
export const recovery: 'ok' | 'expired' | null =
  hash.get('type') === 'recovery' ? 'ok' : hash.has('error_code') ? 'expired' : null

const TIMEOUT_MS = 15_000

/**
 * 응답 없는 요청이 화면을 붙잡지 않게 끊는다. 로그인 갱신에 실패하면 라이브러리가 로그인 없이 요청해
 * 빈 목록을 받으므로, 그런 요청은 보내지 않고 연결 실패로 돌려준다
 */
const guarded: typeof fetch = (input, init) => {
  const target = input instanceof Request ? input.url : String(input)
  const auth = new Headers(init?.headers).get('Authorization')
  if (target.includes('/rest/v1/') && (!auth || auth === `Bearer ${key}`))
    return Promise.reject(new TypeError('Failed to fetch'))
  const abort = new AbortController()
  const stop = () => abort.abort(init?.signal?.reason)
  if (init?.signal?.aborted) stop()
  init?.signal?.addEventListener('abort', stop, { once: true })
  const timer = setTimeout(() => abort.abort(new TypeError('Failed to fetch')), TIMEOUT_MS)
  return fetch(input, { ...init, signal: abort.signal }).finally(() => {
    clearTimeout(timer)
    init?.signal?.removeEventListener('abort', stop)
  })
}

const STORAGE_KEY = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`

export const supabase = createClient(url, key, { auth: { storageKey: STORAGE_KEY }, global: { fetch: guarded } })

/** 이 기기에 저장된 로그인. 서버 확인을 기다리지 않고 화면을 먼저 여는 데만 쓴다 */
export function savedUser(): { id: string; email?: string } | null {
  try {
    const user = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')?.user
    return typeof user?.id === 'string' ? user : null
  } catch {
    return null
  }
}

/** 로그아웃. 서버에 닿지 못해도 이 기기에서는 로그아웃한다 */
export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (!error) return
  localStorage.removeItem(STORAGE_KEY)
  location.reload()
}
