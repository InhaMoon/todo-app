import { supabase } from './supabase'

const MESSAGES: Record<string, string> = {
  email_address_not_authorized: '아직 이 주소로는 메일을 보낼 수 없습니다. 앱을 만든 사람에게 알려 주세요.',
  over_email_send_rate_limit: '메일을 너무 자주 요청했습니다. 1시간 뒤에 다시 시도하세요.',
  over_request_rate_limit: '너무 자주 요청했습니다. 잠시 뒤에 다시 시도하세요.',
  same_password: '지금 쓰는 비밀번호와 다른 것을 입력하세요.',
  weak_password: '더 길거나 복잡한 비밀번호를 입력하세요.',
  session_not_found: '링크가 만료됐습니다. 메일을 다시 요청하세요.',
}

const explain = (e: { code?: string; message: string }) =>
  MESSAGES[e.code ?? ''] ?? (e.message === 'Failed to fetch' ? '인터넷 연결을 확인하세요.' : e.message)

/** 재설정 메일을 보낸다. 실패하면 이유를 돌려준다 */
export async function sendReset(email: string): Promise<string | null> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/` })
  return error ? explain(error) : null
}

export async function savePassword(password: string): Promise<string | null> {
  const { error } = await supabase.auth.updateUser({ password })
  return error ? explain(error) : null
}
