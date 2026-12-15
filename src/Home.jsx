import { useEffect, useState } from 'react'
import { supabase } from './supabase.js'
import Empty from './Empty.jsx'

const hue = (s) => Math.abs([...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % 360
const initials = (n) => n.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

export function Cover({ book }) {
  return book.cover_url
    ? <img className="cover" src={book.cover_url} alt="" loading="lazy" />
    : <div className="cover" style={{ background: `hsl(${hue(book.title)} 8% 22%)` }}>{book.title}</div>
}

function Ring({ percent }) {
  const p = Math.round(percent)
  return (
    <div className="ring" aria-label={`${p}% read`}>
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="19" fill="none" stroke="var(--track)" strokeWidth="3" />
        <circle cx="22" cy="22" r="19" fill="none" stroke="var(--pearl)" strokeWidth="3" strokeLinecap="round"
          pathLength="100" strokeDasharray={`${p} 100`} transform="rotate(-90 22 22)" />
      </svg>
      <span>{p}%</span>
    </div>
  )
}

function Head({ title, sub, onMore }) {
  return (
    <div className="sh">
      <div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>
      <button onClick={onMore} aria-label={`Open library from ${title}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </button>
    </div>
  )
}

export default function Home({ session, onMore, onRead }) {
  const [state, setState] = useState({ status: 'loading' })
  const [menu, setMenu] = useState(false)
  const user = session.user
  const name = user.user_metadata?.username || user.email?.split('@')[0] || 'reader'

  useEffect(() => {
    let live = true
    ;(async () => {
      const [b, p] = await Promise.all([
        supabase.from('books').select('id,title,author,cover_url').order('created_at', { ascending: false }).limit(24),
        supabase.from('reading_progress').select('percent,books(id,title,author,cover_url)')
          .eq('user_id', user.id).order('updated_at', { ascending: false }).limit(1)
      ])
      if (!live) return
      const err = b.error || p.error
      const KEY = 'reader.home.' + user.id
      if (err) {
        try { const c = JSON.parse(localStorage.getItem(KEY)); if (c) return setState({ ...c, status: 'ready' }) } catch {}
        return setState({ status: 'error', msg: err.message })
      }
      const cur = p.data?.[0]
      const book = Array.isArray(cur?.books) ? cur.books[0] : cur?.books
      const next = { books: b.data, current: book ? { book, percent: cur.percent } : null }
      try { localStorage.setItem(KEY, JSON.stringify(next)) } catch {}
      setState({ status: 'ready', ...next })
    })()
    return () => { live = false }
  }, [user.id])

  const books = state.books ?? []
  const authors = [...new Set(books.map((x) => x.author))]

  return (
    <main className="page">
      <header className="hd">
        <button className="av" onClick={() => setMenu(!menu)} aria-label="Account menu" aria-expanded={menu}>{initials(name)}</button>
        <h1>Hi, {name}!</h1>
        {menu && <div className="menu"><button onClick={() => supabase.auth.signOut()}>Log out</button></div>}
      </header>

      {state.status === 'error' && (
        <p className="msg">Couldn’t load your books: {state.msg}. Run supabase/schema.sql in the Supabase SQL editor.</p>
      )}

      {state.current && (
        <article className="cont" role="button" tabIndex={0} onClick={() => onRead(state.current.book)} onKeyDown={(e) => e.key === 'Enter' && onRead(state.current.book)}>
          <Cover book={state.current.book} />
          <div>
            <small>Continue reading</small>
            <strong>{state.current.book.title}</strong>
            <small>{state.current.book.author}</small>
          </div>
          <Ring percent={state.current.percent} />
        </article>
      )}

      {state.status === 'ready' && books.length === 0 && (
        <Empty title="Your shelf is empty" text="Books added in the Library will show up here." action="Go to Library" onAction={onMore} />
      )}

      {books.length > 0 && (
        <section>
          <Head title="Discover" sub="Newest in your library" onMore={onMore} />
          <div className="row">
            {books.map((b) => (
              <button className="bk" key={b.id} onClick={() => onRead(b)}><Cover book={b} /><b>{b.title}</b><span>{b.author}</span></button>
            ))}
          </div>
        </section>
      )}

      {authors.length > 0 && (
        <section>
          <Head title="Authors" onMore={onMore} />
          <div className="row">
            {authors.map((a) => <div className="au" key={a}><i>{initials(a)}</i>{a}</div>)}
          </div>
        </section>
      )}
    </main>
  )
}
