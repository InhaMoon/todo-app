import { useState } from 'react'
import Logo from './Logo'
import { supabase } from '../lib/supabase'

const MESSAGES: Record<string, string> = {
  'Invalid login credentials': '이메일이나 비밀번호가 맞지 않습니다.',
  'User already registered': '이미 가입된 이메일입니다. 로그인하세요.',
  'Failed to fetch': '인터넷 연결을 확인하세요.',
}

export default function AuthForm() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    if (mode === 'signin') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setMsg(MESSAGES[error.message] ?? error.message)
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password })
      if (error) setMsg(MESSAGES[error.message] ?? error.message)
      else if (!data.session) setMsg('가입 완료. 이메일 인증이 켜져 있으면 메일의 링크를 확인하세요.')
    }
    setBusy(false)
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-paper text-ink p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl bg-card border border-line p-6">
        <Logo />
        <h1 className="text-2xl font-bold">{mode === 'signin' ? '로그인' : '회원가입'}</h1>
        <input
          type="email"
          required
          placeholder="이메일"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded bg-paper px-3 py-2 outline-none"
        />
        <input
          type="password"
          required
          minLength={6}
          placeholder="비밀번호 (6자 이상)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded bg-paper px-3 py-2 outline-none"
        />
        {msg && <p className="text-sm text-warn">{msg}</p>}
        <button
          disabled={busy}
          className="w-full rounded bg-accent text-on-accent py-2 font-semibold hover:bg-accent-hover disabled:opacity-50"
        >
          {mode === 'signin' ? '로그인' : '가입하기'}
        </button>
        <button
          type="button"
          onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
          className="w-full text-sm text-sub hover:text-ink"
        >
          {mode === 'signin' ? '계정이 없으면 가입' : '이미 계정이 있으면 로그인'}
        </button>
      </form>
    </main>
  )
}
