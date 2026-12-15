import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase.js'
import { Cover } from './Home.jsx'
import { readEpub } from './epub.js'
import Empty from './Empty.jsx'
import { isSaved, saveBook, removeSaved } from './offline.js'

const FILTERS = ['All', 'In progress', 'Finished', 'Unread']
const state = (p) => (p >= 99 ? 'Finished' : p > 0 ? 'In progress' : 'Unread')

function Sheet({ book, isAdmin, onClose, onRemoved, onRead }) {
  const [confirm, setConfirm] = useState(false)
  const [err, setErr] = useState('')
  const p = Math.round(book.percent)
  const [saved, setSaved] = useState(null)
  const [dl, setDl] = useState(false)
  useEffect(() => { if (book.file_path) isSaved(book.file_path).then(setSaved) }, [book.file_path])

  async function toggleSaved() {
    setErr(''); setDl(true)
    try {
      if (saved) await removeSaved(book.file_path); else await saveBook(book.file_path)
      setSaved(!saved)
    } catch (e) { setErr(e.message || 'Couldn’t save this book.') }
    setDl(false)
  }

  async function remove() {
    if (!confirm) return setConfirm(true)
    const files = []
    if (book.file_path) files.push(book.file_path)
    const { error } = await supabase.from('books').delete().eq('id', book.id)
    if (error) return setErr(error.message)
    if (files.length) await supabase.storage.from('books').remove(files)
    if (book.file_path) await removeSaved(book.file_path)
    const cov = book.cover_url?.split('/covers/')[1]
    if (cov) await supabase.storage.from('covers').remove([cov])
    onRemoved()
  }

  return (
    <div className="scrim" onClick={onClose}>
      <section className="sheetb" role="dialog" aria-modal="true" aria-label={book.title} onClick={(e) => e.stopPropagation()}>
        <i className="grab" />
        <div className="bd">
          <div className="bdc"><Cover book={book} /></div>
          <div>
            <h2>{book.title}</h2>
            <p className="mute">{book.author}</p>
            <p className="bds">{state(book.percent)}{p > 0 && p < 99 ? ` · ${p}%` : ''}</p>
          </div>
        </div>
        {p > 0 && <div className="bar" aria-hidden="true"><b style={{ width: p + '%' }} /></div>}
        <button className="btn read" onClick={() => onRead(book)}>{p >= 99 ? 'Read again' : p > 0 ? 'Continue reading' : 'Start reading'}</button>
        {saved !== null && <button className="ghost" onClick={toggleSaved} disabled={dl}>{dl ? 'Working…' : saved ? 'Saved offline · Remove from this device' : 'Save for offline reading'}</button>}
        {isAdmin && <button className="danger" onClick={remove}>{confirm ? 'Tap again to remove this book' : 'Remove book'}</button>}
        {err && <p className="msg">{err}</p>}
      </section>
    </div>
  )
}

export default function Library({ session, isAdmin, mode, onRead }) {
  const [books, setBooks] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('All')
  const [open, setOpen] = useState(null)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const input = useRef(null)
  const uid = session.user.id

  const load = useCallback(async () => {
    const [b, p] = await Promise.all([
      supabase.from('books').select('id,title,author,cover_url,file_path,created_at').order('created_at', { ascending: false }),
      supabase.from('reading_progress').select('book_id,percent,updated_at').eq('user_id', uid)
    ])
    const KEY = 'reader.lib.' + uid
    if (b.error || p.error) {
      try { const c = JSON.parse(localStorage.getItem(KEY)); if (c) return setBooks(c) } catch {}
      return setError((b.error || p.error).message)
    }
    const prog = new Map((p.data ?? []).map((r) => [r.book_id, r]))
    const next = b.data.map((x) => ({ ...x, percent: prog.get(x.id)?.percent ?? 0, touched: prog.get(x.id)?.updated_at ?? '' }))
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch {}
    setBooks(next)
  }, [uid])

  useEffect(() => { load() }, [load])

  async function addBook(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setNote('')
    const id = crypto.randomUUID()
    const paths = { book: `${id}.epub`, cover: null }
    try {
      setBusy('Reading book…')
      const meta = await readEpub(file)
      setBusy('Uploading…')
      let up = await supabase.storage.from('books').upload(paths.book, file, { contentType: 'application/epub+zip' })
      if (up.error) throw up.error
      let cover_url = null
      if (meta.cover) {
        paths.cover = `${id}.${meta.cover.ext}`
        up = await supabase.storage.from('covers').upload(paths.cover, meta.cover.blob, { contentType: meta.cover.blob.type })
        if (up.error) throw up.error
        cover_url = supabase.storage.from('covers').getPublicUrl(paths.cover).data.publicUrl
      }
      const ins = await supabase.from('books').insert({ id, title: meta.title, author: meta.author, cover_url, file_path: paths.book })
      if (ins.error) {
        await supabase.storage.from('books').remove([paths.book])
        if (paths.cover) await supabase.storage.from('covers').remove([paths.cover])
        throw ins.error
      }
      setNote(`Added “${meta.title}”.`)
      await load()
    } catch (err) {
      setNote(err.message || 'Couldn’t add that book.')
    }
    setBusy('')
  }

  const list = useMemo(() => {
    if (!books) return []
    if (mode === 'mine') return books.filter((b) => b.percent > 0)
    const s = q.trim().toLowerCase()
    return books.filter((b) => (filter === 'All' || state(b.percent) === filter) && (!s || (b.title + ' ' + b.author).toLowerCase().includes(s)))
  }, [books, q, filter, mode])

  const grid = (items) => (
    <div className="grid">
      {items.map((b) => (
        <button className="bk" key={b.id} onClick={() => setOpen(b)}>
          <Cover book={b} /><b>{b.title}</b><span>{b.author}</span>
        </button>
      ))}
    </div>
  )

  const mine = mode === 'mine'
  const reading = list.filter((b) => b.percent < 99).sort((a, b) => b.touched.localeCompare(a.touched))
  const done = list.filter((b) => b.percent >= 99)

  return (
    <main className="page">
      <header className="lh">
        <h1 className="stubh">{mine ? 'My books' : 'Library'}</h1>
        {isAdmin && !mine && (
          <>
            <button className="add" onClick={() => input.current.click()} disabled={!!busy}>{busy || 'Add book'}</button>
            <input ref={input} type="file" accept=".epub,application/epub+zip" hidden onChange={addBook} />
          </>
        )}
      </header>
      {note && <p className="msg" role="status">{note}</p>}
      {error && <p className="msg">Couldn’t load books: {error}</p>}

      {!mine && (
        <>
          <label className="search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>
            <input type="search" placeholder="Search title or author" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <div className="chips" role="group" aria-label="Filter">
            {FILTERS.map((f) => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}
          </div>
        </>
      )}

      {!books && !error && <div className="grid">{Array.from({ length: 6 }, (_, i) => <i className="sk" key={i} />)}</div>}

      {books && list.length === 0 && (
        mine
          ? <Empty title="Nothing started yet" text="Open a book from the Library and your progress will show up here." />
          : books.length === 0
            ? (isAdmin
              ? <Empty title="Your library is empty" text="Add an EPUB and it will appear here with its cover, title and author." action="Add book" onAction={() => input.current.click()} />
              : <Empty title="No books yet" text="Books added to the library will show up here." />)
            : <Empty title="No matches" text="Try a different title or author, or change the filter." />
      )}

      {mine ? (
        <>
          {reading.length > 0 && <section><h2 className="h2">In progress</h2>{grid(reading)}</section>}
          {done.length > 0 && <section><h2 className="h2">Finished</h2>{grid(done)}</section>}
        </>
      ) : grid(list)}

      {open && <Sheet book={open} isAdmin={isAdmin} onRead={(b) => { setOpen(null); onRead(b) }} onClose={() => setOpen(null)} onRemoved={() => { setOpen(null); load() }} />}
    </main>
  )
}
