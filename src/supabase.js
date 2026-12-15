import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
const FLAG = 'reader.remember'

// "Remember me" on = session lives in localStorage; off = it ends with the tab.
export const setRemember = (on) => localStorage.setItem(FLAG, on ? '1' : '0')
const remembered = () => localStorage.getItem(FLAG) !== '0'

const storage = {
  getItem: (k) => sessionStorage.getItem(k) ?? localStorage.getItem(k),
  setItem: (k, v) => (remembered() ? localStorage : sessionStorage).setItem(k, v),
  removeItem: (k) => { localStorage.removeItem(k); sessionStorage.removeItem(k) }
}

export const supabase = url && key ? createClient(url, key, { auth: { storage } }) : null
