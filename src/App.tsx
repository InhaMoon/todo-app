import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { recovery, supabase } from './lib/supabase'
import { clearCache } from './lib/cache'
import AuthForm from './components/AuthForm'
import Main from './components/Main'
import NewPassword from './components/NewPassword'

function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [renew, setRenew] = useState(recovery === 'ok')

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      if (e === 'SIGNED_OUT') clearCache()
      if (e === 'PASSWORD_RECOVERY') setRenew(true)
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return <div className="min-h-screen bg-paper" />
  if (!session) return <AuthForm />
  if (renew) return <NewPassword email={session.user.email ?? ''} onDone={() => setRenew(false)} />
  return <Main userId={session.user.id} email={session.user.email ?? ''} />
}

export default App
