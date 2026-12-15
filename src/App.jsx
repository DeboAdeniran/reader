import { useEffect, useState } from 'react'
import Logo from './Logo.jsx'
import Auth from './Auth.jsx'
import Shell from './Shell.jsx'
import { supabase } from './supabase.js'

export default function App() {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  const [minTime, setMinTime] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setMinTime(true), 2600) // let the loading animation finish
    if (!supabase) { setReady(true); return () => clearTimeout(t) }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => { clearTimeout(t); subscription.unsubscribe() }
  }, [])

  if (!(ready && minTime)) return <div className="loader"><Logo size={128} animate /></div>
  return session ? <Shell session={session} /> : <Auth />
}
