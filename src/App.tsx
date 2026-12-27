import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import { clearCache } from './lib/cache'
import AuthForm from './components/AuthForm'
import Main from './components/Main'

function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      if (e === 'SIGNED_OUT') clearCache()
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return <div className="min-h-screen bg-paper" />
  if (!session) return <AuthForm />
  return <Main userId={session.user.id} email={session.user.email ?? ''} />
}

export default App
