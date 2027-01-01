import { useState } from 'react'
import Logo from './Logo'
import { joined } from '../lib/joined'
import { sendReset } from '../lib/password'
import { recovery, supabase } from '../lib/supabase'

const MESSAGES: Record<string, string> = {
  'Invalid login credentials': '이메일이나 비밀번호가 맞지 않습니다.',
  'User already registered': '이미 가입된 이메일입니다. 로그인하세요.',
  'Failed to fetch': '인터넷 연결을 확인하세요.',
}

const TITLE = { signin: '로그인', signup: '회원가입', reset: '비밀번호 재설정' }

const input =
  'w-full rounded border border-line bg-paper px-3 py-2 outline-none focus:border-accent focus:ring-2 focus:ring-accent/40'

/** 줄지어 넘어졌다가 다시 서는 도미노와 앱 소개 한 줄 */
function Intro() {
  return (
    <div className="space-y-3">
      <div aria-hidden className="flex h-16 items-end justify-center gap-3 overflow-hidden">
        {Array.from({ length: 8 }, (_, i) => (
          <span
            key={i}
            className="topple h-11 w-3.5 origin-bottom-right rounded bg-accent"
            style={{ animationDelay: `${i * 0.1}s` }}
          />
        ))}
      </div>
      <p className="text-center text-sm text-balance text-sub">
        하루 할 일을 하나씩 넘어뜨리고, <b className="text-ink">매일 이어 가는</b> 할 일 앱
      </p>
    </div>
  )
}

export default function AuthForm() {
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState(
    recovery === 'expired' ? '링크가 만료됐거나 이미 쓴 링크입니다. 메일을 다시 요청하세요.' : '',
  )
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    if (mode === 'reset') {
      setMsg((await sendReset(email)) ?? '가입된 주소라면 재설정 메일이 갑니다. 메일의 링크를 누르세요.')
    } else if (mode === 'signin') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setMsg(MESSAGES[error.message] ?? error.message)
    } else {
      joined.now = true
      const { data, error } = await supabase.auth.signUp({ email, password })
      if (error || !data.session) joined.now = false
      if (error) setMsg(MESSAGES[error.message] ?? error.message)
      else if (!data.session) setMsg('가입 완료. 이메일 인증이 켜져 있으면 메일의 링크를 확인하세요.')
    }
    setBusy(false)
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-paper text-ink p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl bg-card border border-line p-6">
        <Logo />
        <Intro />
        <h1 className="text-2xl font-bold">{TITLE[mode]}</h1>
        <input
          type="email"
          required
          placeholder="이메일"
          aria-label="이메일"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={input}
        />
        {mode !== 'reset' && (
          <input
            type="password"
            required
            minLength={6}
            placeholder="비밀번호 (6자 이상)"
            aria-label="비밀번호"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={input}
          />
        )}
        {msg && <p role="status" className="text-sm text-warn">{msg}</p>}
        <button
          disabled={busy}
          className="w-full rounded bg-accent text-on-accent py-2 font-semibold hover:bg-accent-hover disabled:opacity-50"
        >
          {mode === 'signin' ? '로그인' : mode === 'signup' ? '가입하기' : '재설정 메일 받기'}
        </button>
        {mode !== 'reset' && (
          <button
            type="button"
            onClick={() => {
              setMsg('')
              setMode(mode === 'signin' ? 'signup' : 'signin')
            }}
            className="w-full text-sm text-sub hover:text-ink"
          >
            {mode === 'signin' ? '계정이 없으면 가입' : '이미 계정이 있으면 로그인'}
          </button>
        )}
        {mode !== 'signup' && (
          <button
            type="button"
            onClick={() => {
              setMsg('')
              setMode(mode === 'reset' ? 'signin' : 'reset')
            }}
            className="w-full text-sm text-sub hover:text-ink"
          >
            {mode === 'reset' ? '로그인으로 돌아가기' : '비밀번호를 잊었습니다'}
          </button>
        )}
      </form>
    </main>
  )
}
