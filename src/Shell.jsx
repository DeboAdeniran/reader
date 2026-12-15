import { useEffect, useState } from 'react'
import Home from './Home.jsx'
import Library from './Library.jsx'
import Reader from './Reader.jsx'
import { supabase } from './supabase.js'

const tabs = [
  ['home', 'Home', <path d="M4 11.5 12 4l8 7.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />],
  ['library', 'Library', <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></>],
  ['mine', 'My books', <><rect x="4" y="4" width="5" height="16" rx="1" /><rect x="11" y="4" width="5" height="16" rx="1" /><path d="m17.5 6.5 2.5.8-3.4 12.7-2.5-.8" /></>]
]

export default function Shell({ session }) {
  const [tab, setTab] = useState('home')
  const [isAdmin, setAdmin] = useState(false)
  const [reading, setReading] = useState(null)

  useEffect(() => {
    supabase.rpc('is_admin').then(({ data }) => setAdmin(data === true))
  }, [session.user.id])

  if (reading) return <Reader key={reading} bookId={reading} session={session} onClose={() => setReading(null)} />
  const read = (b) => setReading(b.id)
  return (
    <div className="app">
      {tab === 'home'
        ? <Home key="home" session={session} onMore={() => setTab('library')} onRead={read} />
        : <Library key={tab} session={session} isAdmin={isAdmin} mode={tab} onRead={read} />}
      <nav className="nav" aria-label="Main">
        {tabs.map(([id, label, icon]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{icon}</svg>{label}
          </button>
        ))}
      </nav>
    </div>
  )
}
