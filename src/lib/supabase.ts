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

export const supabase = createClient(url, key)
