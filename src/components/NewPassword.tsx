import { useState } from 'react'
import { savePassword } from '../lib/password'
import Logo from './Logo'

/** 재설정 메일의 링크로 들어왔을 때 새 비밀번호를 정하는 화면 */
export default function NewPassword({ email, onDone }: { email: string; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (password !== again) return setMsg('두 비밀번호가 다릅니다.')
    setBusy(true)
    const error = await savePassword(password)
    setBusy(false)
    if (error) setMsg(error)
    else onDone()
  }

  const input = 
    'w-full rounded border border-line bg-paper px-3 py-2 outline-none focus:border-accent focus:ring-2 focus:ring-accent/40'
  return (
    <main className="flex min-h-screen items-center justify-center bg-paper p-4 text-ink">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border border-line bg-card p-6">
        <Logo />
        <h1 className="text-2xl font-bold">새 비밀번호</h1>
        <input
          type="email"
          value={email}
          readOnly
          autoComplete="username"
          className="w-full text-sm text-sub outline-none"
        />
        <input
          type="password"
          required
          minLength={6}
          autoFocus
          autoComplete="new-password"
          placeholder="새 비밀번호 (6자 이상)"
          aria-label="새 비밀번호"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={input}
        />
        <input
          type="password"
          required
          minLength={6}
          autoComplete="new-password"
          placeholder="한 번 더"
          aria-label="새 비밀번호 한 번 더"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          className={input}
        />
        {msg && <p className="text-sm text-warn">{msg}</p>}
        <button
          disabled={busy}
          className="w-full rounded bg-accent py-2 font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-50"
        >
          바꾸기
        </button>
        <button type="button" onClick={onDone} className="w-full text-sm text-sub hover:text-ink">
          바꾸지 않고 들어가기
        </button>
      </form>
    </main>
  )
}
