import { useEffect, useRef, useState } from 'react'
import ePub from 'epubjs'
import { supabase } from './supabase.js'
import { getBookFile } from './offline.js'

const THEMES = {
  Dark: { bg: '#000000', fg: '#e6e6e6' },
  Sepia: { bg: '#f1e7d3', fg: '#43372a' },
  Light: { bg: '#ffffff', fg: '#111111' }
}
const FONTS = {
  Original: '',
  Serif: 'Georgia, "Times New Roman", serif',
  Sans: '-apple-system, "Segoe UI", Roboto, system-ui, sans-serif'
}
const DEF = { size: 100, theme: 'Dark', font: 'Original' }
const loadPrefs = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem('reader.prefs')) } } catch { return DEF } }
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }
const write = (k, v) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)) } catch {} }
const safe = (q) => Promise.resolve(q).then((x) => x, () => ({ data: null, error: { message: 'offline' } }))
const flat = (items = [], d = 0) => items.flatMap((i) => [{ label: (i.label || '').trim(), href: i.href, d }, ...flat(i.subitems, d + 1)])

// One style tag inside each book page: theme colours + font. Font size goes through epub.js.
const cssFor = (p) => {
  const t = THEMES[p.theme] ?? THEMES.Dark
  const f = FONTS[p.font]
  return `html,body{background:${t.bg} !important;color:${t.fg} !important}
body{line-height:1.65 !important;${f ? `font-family:${f} !important;` : ''}}
p,div,span,li,blockquote,h1,h2,h3,h4,h5,h6{color:${t.fg} !important;${f ? 'font-family:inherit !important;' : ''}}
a{color:inherit !important}`
}
const inject = (c, prefs) => {
  const d = c.document
  if (!d?.head) return
  let s = d.getElementById('rdr-style')
  if (!s) { s = d.createElement('style'); s.id = 'rdr-style'; d.head.appendChild(s) }
  s.textContent = cssFor(prefs)
}
const Icon = ({ d, fill }) => <svg viewBox="0 0 24 24" aria-hidden="true" style={fill ? { fill: 'currentColor' } : null}>{d}</svg>

export default function Reader({ bookId, session, onClose }) {
  const host = useRef(null)
  const r = useRef({ cfi: '', percent: 0, ready: false })
  const [meta, setMeta] = useState(null)
  const [status, setStatus] = useState('loading')
  const [err, setErr] = useState('')
  const [bars, setBars] = useState(true)
  const [panel, setPanel] = useState(null)
  const [tab, setTab] = useState('Contents')
  const [prefs, setPrefs] = useState(loadPrefs)
  const [percent, setPercent] = useState(0)
  const [cfi, setCfi] = useState('')
  const [marks, setMarks] = useState([])
  const [toc, setToc] = useState([])
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState([])
  const [searching, setSearching] = useState(false)
  const [note, setNote] = useState('')
  const uid = session.user.id
  const theme = THEMES[prefs.theme] ?? THEMES.Dark
  r.current.prefs = prefs

  useEffect(() => {
    let dead = false, timer, book
    const posKey = `reader.pos.${bookId}`
    const save = async () => {
      const { cfi: loc, percent: pc } = r.current
      if (!loc) return
      write(posKey, { cfi: loc, percent: pc })
      // Only send percent once we have a real number, so a page turn can never wipe saved progress.
      const row = { user_id: uid, book_id: bookId, location: loc, updated_at: new Date().toISOString() }
      if (r.current.ready || pc > 0) row.percent = pc
      try { await supabase.from('reading_progress').upsert(row, { onConflict: 'user_id,book_id' }) } catch {}
    }
    ;(async () => {
      try {
        const [b, p, m] = await Promise.all([
          safe(supabase.from('books').select('id,title,author,file_path').eq('id', bookId).single()),
          safe(supabase.from('reading_progress').select('percent,location').eq('user_id', uid).eq('book_id', bookId).maybeSingle()),
          safe(supabase.from('bookmarks').select('id,cfi,label,percent').eq('user_id', uid).eq('book_id', bookId).order('percent'))
        ])
        const metaKey = `reader.meta.${bookId}`
        if (b.data) write(metaKey, b.data)
        const info = b.data || read(metaKey)
        if (!info?.file_path) throw new Error(b.error ? 'You’re offline and this book isn’t saved on this device yet.' : 'This book has no file attached.')
        const buf = await getBookFile(info.file_path)
        if (dead) return
        const local = read(posKey)
        r.current.percent = p.data?.percent ?? local?.percent ?? 0
        setMeta(info)
        setMarks(m.data ?? [])
        book = ePub(buf)
        r.current.book = book
        const rend = book.renderTo(host.current, { width: '100%', height: '100%', flow: 'paginated', spread: 'none' })
        r.current.rendition = rend
        rend.hooks.content.register((c) => inject(c, r.current.prefs))
        rend.themes.fontSize(r.current.prefs.size + '%')

        book.loaded.navigation.then((nav) => { if (!dead) setToc(flat(nav.toc)) }).catch(() => {})

        const go = (dx) => (dx < 0 ? rend.next() : rend.prev())
        let sx = 0
        rend.on('click', (e) => {
          const w = host.current.clientWidth
          if (e.clientX < w * 0.3) rend.prev()
          else if (e.clientX > w * 0.7) rend.next()
          else setBars((v) => !v)
        })
        rend.on('touchstart', (e) => { sx = e.changedTouches[0].screenX })
        rend.on('touchend', (e) => { const dx = e.changedTouches[0].screenX - sx; if (Math.abs(dx) > 50) go(dx) })
        rend.on('keyup', (e) => { if (e.key === 'ArrowRight') rend.next(); if (e.key === 'ArrowLeft') rend.prev() })
        rend.on('relocated', (loc) => {
          const c = loc.start.cfi
          if (r.current.ready) r.current.percent = loc.atEnd ? 100 : Math.round(book.locations.percentageFromCfi(c) * 1000) / 10
          r.current.cfi = c
          setCfi(c); setPercent(r.current.percent)
          clearTimeout(timer); timer = setTimeout(save, 800)
        })
        await rend.display(p.data?.location || local?.cfi || undefined)
        if (dead) return
        setStatus('ready')

        // Page locations make the % accurate. They are cached so the wait only happens once per book.
        const lk = `reader.locs.${bookId}`
        book.ready.then(async () => {
          const cached = localStorage.getItem(lk)
          if (cached) book.locations.load(cached)
          else { await book.locations.generate(1200); write(lk, book.locations.save()) }
          if (dead) return
          r.current.ready = true
          if (r.current.cfi) {
            r.current.percent = Math.round(book.locations.percentageFromCfi(r.current.cfi) * 1000) / 10
            setPercent(r.current.percent)
            save()
          }
        }).catch(() => {})
      } catch (e) {
        if (!dead) { setErr(e.message || 'Couldn’t open this book.'); setStatus('error') }
      }
    })()
    const key = (e) => { if (e.key === 'ArrowRight') r.current.rendition?.next(); if (e.key === 'ArrowLeft') r.current.rendition?.prev() }
    document.addEventListener('keyup', key)
    return () => {
      dead = true
      r.current.token = 0
      clearTimeout(timer)
      document.removeEventListener('keyup', key)
      save()
      try { book?.destroy() } catch {}
    }
  }, [bookId, uid])

  useEffect(() => {
    write('reader.prefs', prefs)
    const rend = r.current.rendition
    if (!rend || status !== 'ready') return
    rend.getContents().forEach((c) => inject(c, prefs))
    rend.themes.fontSize(prefs.size + '%')
    const t = setTimeout(() => { try { rend.resize(host.current.clientWidth, host.current.clientHeight) } catch {} }, 80)
    return () => clearTimeout(t)
  }, [prefs, status])

  async function jump(target, highlight) {
    setPanel(null); setNote('')
    const rend = r.current.rendition
    try {
      await rend.display(target)
      if (highlight) {
        rend.annotations.highlight(target, {}, undefined, 'rdr-hit', { fill: '#ff6a1a', 'fill-opacity': '0.45' })
        setTimeout(() => { try { rend.annotations.remove(target, 'highlight') } catch {} }, 4000)
      }
    } catch {}
  }

  async function runSearch(e) {
    e.preventDefault()
    const q = query.trim(), book = r.current.book
    if (!q || !book) return
    const token = (r.current.token = Date.now())
    setSearching(true); setHits([])
    const out = []
    try {
      for (const item of book.spine.spineItems) {
        if (r.current.token !== token || out.length >= 80) break
        try {
          await item.load(book.load.bind(book))
          out.push(...item.find(q))
          setHits(out.slice(0, 80))
        } catch {} finally { try { item.unload() } catch {} }
      }
    } finally { if (r.current.token === token) setSearching(false) }
  }

  const marked = marks.find((m) => m.cfi === cfi)
  async function toggleMark() {
    setNote('')
    if (marked) {
      const { error } = await supabase.from('bookmarks').delete().eq('id', marked.id)
      return error ? setNote(error.message) : setMarks(marks.filter((m) => m !== marked))
    }
    const { data, error } = await supabase.from('bookmarks')
      .insert({ user_id: uid, book_id: bookId, cfi, percent, label: `${Math.round(percent)}% through the book` })
      .select('id,cfi,label,percent').single()
    if (error) return setNote(error.message.includes('bookmarks') ? 'Run the bookmarks SQL in Supabase first.' : error.message)
    setMarks([...marks, data].sort((a, b) => a.percent - b.percent))
  }
  async function dropMark(m) {
    const { error } = await supabase.from('bookmarks').delete().eq('id', m.id)
    if (!error) setMarks(marks.filter((x) => x !== m))
  }
  const size = (d) => setPrefs({ ...prefs, size: Math.min(200, Math.max(80, prefs.size + d)) })
  const close = () => { setPanel(null); setNote('') }

  return (
    <div className={'rd' + (bars ? ' bars' : '')} style={{ '--rbg': theme.bg, '--rfg': theme.fg }}>
      <header className="rdt">
        <button onClick={onClose} aria-label="Back to library"><Icon d={<path d="m14 6-6 6 6 6" />} /></button>
        <div><b>{meta?.title}</b><small>{meta?.author}</small></div>
        <button onClick={() => setPanel('search')} aria-label="Search in book"><Icon d={<><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></>} /></button>
        <button onClick={() => setPanel('toc')} aria-label="Contents and bookmarks"><Icon d={<path d="M5 6h14M5 12h14M5 18h9" />} /></button>
        <button onClick={() => setPanel('text')} aria-label="Text settings"><span className="aa">Aa</span></button>
        <button onClick={toggleMark} aria-label={marked ? 'Remove bookmark' : 'Add bookmark'} aria-pressed={!!marked} disabled={status !== 'ready'}>
          <Icon fill={!!marked} d={<path d="M7 4h10v16l-5-3.5L7 20z" />} />
        </button>
      </header>

      <div className="rdh" ref={host} />
      {status === 'loading' && <p className="rdm">Opening book…</p>}
      {status === 'error' && <div className="rdm"><p>{err}</p><button className="add" onClick={onClose}>Back</button></div>}

      <footer className="rdf"><i style={{ width: percent + '%' }} /><span>{status === 'ready' ? Math.round(percent) + '%' : ''}</span></footer>

      {panel && (
        <div className="scrim" onClick={close}>
          <section className="sheetb" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <i className="grab" />
            {panel === 'text' && (
              <>
                <h2 className="h2">Text</h2>
                <div className="stp">
                  <button onClick={() => size(-10)} disabled={prefs.size <= 80} aria-label="Smaller text">A−</button>
                  <span>{prefs.size}%</span>
                  <button onClick={() => size(10)} disabled={prefs.size >= 200} aria-label="Larger text">A+</button>
                </div>
                <div className="chips" role="group" aria-label="Font">
                  {Object.keys(FONTS).map((f) => <button key={f} aria-pressed={prefs.font === f} onClick={() => setPrefs({ ...prefs, font: f })}>{f}</button>)}
                </div>
                <div className="chips" role="group" aria-label="Theme">
                  {Object.keys(THEMES).map((t) => <button key={t} aria-pressed={prefs.theme === t} onClick={() => setPrefs({ ...prefs, theme: t })}>{t}</button>)}
                </div>
              </>
            )}
            {panel === 'toc' && (
              <>
                <div className="chips" role="group" aria-label="Section">
                  {['Contents', 'Bookmarks'].map((t) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}
                </div>
                {tab === 'Contents' ? (
                  toc.length === 0
                    ? <p className="mute">This book has no table of contents.</p>
                    : <ul className="mk">{toc.map((t, i) => <li key={i}><button style={{ paddingLeft: 8 + t.d * 16 }} onClick={() => jump(t.href)}>{t.label}</button></li>)}</ul>
                ) : (
                  <>
                    {marks.length === 0 && <p className="mute">No bookmarks yet. Tap the bookmark icon on a page to save it.</p>}
                    <ul className="mk">
                      {marks.map((m) => (
                        <li key={m.id}>
                          <button onClick={() => jump(m.cfi)}>{m.label}</button>
                          <button onClick={() => dropMark(m)} aria-label="Delete bookmark">✕</button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </>
            )}
            {panel === 'search' && (
              <>
                <form className="search" onSubmit={runSearch}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>
                  <input type="search" placeholder="Search in this book" value={query} onChange={(e) => setQuery(e.target.value)} enterKeyHint="search" />
                </form>
                {searching && <p className="mute">Searching…</p>}
                {!searching && hits.length === 0 && query.trim() && <p className="mute">Press search to look, or no matches yet.</p>}
                <ul className="mk">
                  {hits.map((h, i) => <li key={i}><button onClick={() => jump(h.cfi, true)}>{h.excerpt.trim()}</button></li>)}
                </ul>
              </>
            )}
            {note && <p className="msg">{note}</p>}
          </section>
        </div>
      )}
      {note && !panel && <p className="msg rdn" role="status">{note}</p>}
    </div>
  )
}
