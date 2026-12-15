import { supabase } from './supabase.js'

// Downloaded EPUBs live in the browser's Cache Storage so books open with no network.
const CACHE = 'reader-books'
const key = (path) => new Request(location.origin + '/__books/' + path)
const open = async () => (typeof caches === 'undefined' ? null : caches.open(CACHE).catch(() => null))

export async function isSaved(path) {
  const c = await open()
  return !!(c && (await c.match(key(path))))
}

export async function getBookFile(path) {
  const c = await open()
  const hit = c && (await c.match(key(path)))
  if (hit) return hit.arrayBuffer()
  const { data, error } = await supabase.storage.from('books').download(path)
  if (error) throw error
  if (c) { try { await c.put(key(path), new Response(data)) } catch {} }
  return data.arrayBuffer()
}

export const saveBook = (path) => getBookFile(path).then(() => {})

export async function removeSaved(path) {
  const c = await open()
  if (c) await c.delete(key(path))
}
