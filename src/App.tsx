import { useEffect, useState } from 'react'
import { recovery, savedUser, supabase } from './lib/supabase'
import { clearCache } from './lib/cache'
import { clearDrafts } from './lib/drafts'
import AuthForm from './components/AuthForm'
import Main from './components/Main'
import NewPassword from './components/NewPassword'

interface User {
  id: string
  email?: string
}

function App() {
  const [user, setUser] = useState<User | null | undefined>(() => (recovery ? undefined : (savedUser() ?? undefined)))
  const [renew, setRenew] = useState(recovery === 'ok')

  useEffect(() => {
    // 연결이 나빠 확인하지 못했으면 로그아웃된 것이 아니므로 저장된 로그인을 그대로 쓴다
    const apply = (next: User | null | undefined) =>
      setUser((prev) => {
        const now = next ?? savedUser()
        return prev && now && prev.id === now.id && prev.email === now.email ? prev : now
      })
    supabase.auth.getSession().then(
      ({ data }) => apply(data.session?.user),
      () => apply(null),
    )
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      if (e === 'SIGNED_OUT') {
        clearCache()
        clearDrafts()
        setUser(null)
        return
      }
      if (e === 'PASSWORD_RECOVERY') setRenew(true)
      apply(s?.user)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (user === undefined) return <div className="min-h-screen bg-paper" />
  if (!user) return <AuthForm />
  if (renew) return <NewPassword email={user.email ?? ''} onDone={() => setRenew(false)} />
  return <Main key={user.id} userId={user.id} email={user.email ?? ''} />
}

export default App
