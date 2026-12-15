import { useState } from 'react'
import Logo from './Logo.jsx'
import { supabase, setRemember } from './supabase.js'

function Field({ label, ...props }) {
  return (
    <label className="fld">
      <span>{label}</span>
      <input {...props} required />
    </label>
  )
}

export default function Auth() {
  const [mode, setMode] = useState('login')
  const [f, setF] = useState({ username: '', email: '', password: '', confirm: '' })
  const [remember, setRem] = useState(true)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const up = mode === 'signup'
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setMsg('')
    if (!supabase) return setMsg('Add your Supabase keys to .env to continue.')
    if (up && f.password !== f.confirm) return setMsg('Passwords don’t match.')
    setBusy(true)
    setRemember(remember)
    const { error, data } = up
      ? await supabase.auth.signUp({ email: f.email, password: f.password, options: { data: { username: f.username } } })
      : await supabase.auth.signInWithPassword({ email: f.email, password: f.password })
    setBusy(false)
    if (error) setMsg(error.message)
    else if (up && !data.session) setMsg('Check your email to confirm your account.')
  }

  return (
    <main className="auth">
      <header className="top"><Logo size={72} /></header>
      <form className={'sheet ' + mode} onSubmit={submit}>
        <div className={'seg ' + mode} role="group" aria-label="Account">
          <i />
          <button type="button" onClick={() => setMode('login')}>Login</button>
          <button type="button" onClick={() => setMode('signup')}>Sign up</button>
        </div>
        {up && <Field label="Username" value={f.username} onChange={set('username')} autoComplete="username" />}
        <Field label="Email" type="email" value={f.email} onChange={set('email')} autoComplete="email" />
        <Field label="Password" type="password" value={f.password} onChange={set('password')} autoComplete={up ? 'new-password' : 'current-password'} minLength={6} />
        {up && <Field label="Confirm password" type="password" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" />}
        <p className="msg" role="alert">{msg}</p>
        <button className="btn" disabled={busy}>{busy ? 'Please wait…' : up ? 'Sign up' : 'Login'}</button>
      </form>
      <label className="rem">
        <span>Remember me</span>
        <input type="checkbox" role="switch" checked={remember} onChange={(e) => setRem(e.target.checked)} />
      </label>
    </main>
  )
}
