import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from './supabase'
import { useAuth } from '../context/Auth'
import { useStore } from './content'

export type Product = {
  id: string; name: string; slug: string; brand: string | null; short_description: string | null; description: string | null
  ingredients: string | null; how_to_use: string | null; benefits: string[]; skin_types: string[]; concerns: string[]; created_at: string; featured: boolean
  product_variants: { id: string; label: string; price: number; sale_price: number | null; stock: number }[]
  product_images: { url: string; kind: string; position: number; alt: string | null }[]
  product_categories: { categories: { slug: string; name: string } | null }[]
  reviews: { id: string; rating: number; body: string | null; author_name: string | null; verified: boolean; status: string }[]
}
export const useProducts = () => useQuery({
  queryKey: ['products'],
  queryFn: async () => (await supabase.from('products').select('*, product_variants(*), product_images(*), product_categories(categories(slug, name)), reviews(*)').eq('status', 'published').throwOnError()).data as unknown as Product[],
})
export const cheapest = (p: Product) => [...p.product_variants].sort((a, b) => (a.sale_price ?? a.price) - (b.sale_price ?? b.price))[0]
export const priceOf = (p: Product) => { const v = cheapest(p); return v ? v.sale_price ?? v.price : 0 }
export const media = (p: Product, kind: string) => p.product_images.filter(i => i.kind === kind).sort((a, b) => a.position - b.position)
export const rating = (p: Product) => { const r = p.reviews.filter(x => x.status === 'approved'); return { count: r.length, avg: r.length ? r.reduce((s, x) => s + x.rating, 0) / r.length : 0, list: r } }
export function useMoney() {
  const c = useStore().data?.currency ?? 'NPR'
  return (n: number) => `${c} ${n.toLocaleString()}`
}
export function useWishlist() {
  const { user } = useAuth(), nav = useNavigate(), from = useLocation().pathname, qc = useQueryClient()
  const q = useQuery({
    queryKey: ['wishlist', user?.id], enabled: !!user,
    queryFn: async () => (await supabase.from('wishlist_items').select('product_id').throwOnError()).data!.map(r => r.product_id as string),
  })
  const ids = user ? q.data ?? [] : []
  async function toggle(product_id: string) {
    if (!user) return nav('/login', { state: { from } })
    const w = (await supabase.from('wishlists').upsert({ user_id: user.id }, { onConflict: 'user_id' }).select('id').single().throwOnError()).data!
    const table = supabase.from('wishlist_items')
    if (ids.includes(product_id)) await table.delete().eq('wishlist_id', w.id).eq('product_id', product_id).throwOnError()
    else await table.insert({ wishlist_id: w.id, product_id }).throwOnError()
    qc.invalidateQueries({ queryKey: ['wishlist'] })
  }
  return { ids, toggle }
}
