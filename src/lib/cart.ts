import { useSyncExternalStore } from 'react'

export type Line = { variant_id: string; quantity: number }
const KEY = 'cart'
const read = (): Line[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { return [] } }
let lines = read()
const subs = new Set<() => void>()
function write(next: Line[]) {
  lines = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage unavailable */ }
  subs.forEach(f => f())
}
export const setQty = (id: string, q: number) => write(q < 1 ? lines.filter(l => l.variant_id !== id) : lines.some(l => l.variant_id === id) ? lines.map(l => l.variant_id === id ? { ...l, quantity: q } : l) : [...lines, { variant_id: id, quantity: q }])
export const addToCart = (id: string, stock: number) => setQty(id, Math.min(stock, (lines.find(l => l.variant_id === id)?.quantity ?? 0) + 1))
export const clearCart = () => write([])
export const useCart = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => lines)
