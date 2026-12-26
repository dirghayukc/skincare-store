import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import ProductCard from '../components/ProductCard'
import { media, priceOf, rating, useMoney, useProducts, useWishlist, type Product } from '../lib/catalog'
import { supabase } from '../lib/supabase'

export type View = 'shop' | 'best' | 'new' | 'category' | 'wishlist'

export default function Shop({ view }: { view: View }) {
  const { slug } = useParams(), money = useMoney()
  const { data = [], isLoading, error } = useProducts()
  const { ids } = useWishlist()
  const sales = useQuery({ queryKey: ['sales'], queryFn: async () => Object.fromEntries(((await supabase.rpc('product_sales').throwOnError()).data as { product_id: string; sold: number }[]).map(r => [r.product_id, r.sold])) })
  const sold = (p: Product) => sales.data?.[p.id] ?? 0
  const [f, setF] = useState({ q: '', category: '', skin: '', concern: '', max: '', sort: '' })
  const [compare, setCompare] = useState<string[]>([])
  const [quick, setQuick] = useState<Product | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (quick) dialog.current?.showModal() }, [quick])
  const cats = new Map(data.flatMap(p => p.product_categories.flatMap(c => c.categories ? [[c.categories.slug, c.categories.name] as const] : [])))
  const category = view === 'category' ? slug : f.category
  const sort = f.sort || (view === 'best' ? 'popular' : 'new')
  const list = data.filter(p =>
    (view !== 'wishlist' || ids.includes(p.id)) && (view !== 'best' || sold(p) > 0) &&
    (!category || p.product_categories.some(c => c.categories?.slug === category)) &&
    `${p.name} ${p.brand ?? ''} ${p.short_description ?? ''}`.toLowerCase().includes(f.q.toLowerCase()) &&
    (!f.skin || p.skin_types.includes(f.skin)) && (!f.concern || p.concerns.includes(f.concern)) && (!f.max || priceOf(p) <= +f.max)
  ).sort((a, b) => sort === 'low' ? priceOf(a) - priceOf(b) : sort === 'high' ? priceOf(b) - priceOf(a) : sort === 'popular' ? sold(b) - sold(a) : b.created_at.localeCompare(a.created_at))
  const title = view === 'best' ? 'Best sellers' : view === 'new' ? 'New arrivals' : view === 'wishlist' ? 'Your wishlist' : view === 'category' ? cats.get(slug!) ?? 'Category' : 'Shop'
  const select = (key: keyof typeof f, label: string, options: [string, string][]) =>
    <select aria-label={label} className="field" value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })}><option value="">{label}</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
  const unique = (k: 'skin_types' | 'concerns') => [...new Set(data.flatMap(p => p[k]))].map(x => [x, x] as [string, string])
  const compared = data.filter(p => compare.includes(p.id))

  return (
    <section className="mx-auto max-w-6xl px-6 py-16">
      <h1 className="mb-8 text-5xl">{title}</h1>
      <div className="mb-10 grid grid-cols-2 gap-4 md:grid-cols-6">
        <input aria-label="Search" placeholder="Search" className="field" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} />
        {view !== 'category' && select('category', 'All categories', [...cats])}
        {select('skin', 'Skin type', unique('skin_types'))}
        {select('concern', 'Concern', unique('concerns'))}
        <input aria-label="Maximum price" placeholder="Max price" type="number" min="0" className="field" value={f.max} onChange={e => setF({ ...f, max: e.target.value })} />
        {select('sort', 'Sort by', [['new', 'Newest'], ['popular', 'Popularity'], ['low', 'Price: low to high'], ['high', 'Price: high to low']])}
      </div>
      {isLoading ? <p>Loading…</p> : error ? <p>Products didn’t load. Refresh to try again.</p> : !list.length ? <p>No products to show. <Link className="link" to="/shop">Browse the shop</Link></p> :
        <ul className="grid grid-cols-2 gap-6 md:grid-cols-4">{list.map(p => <li key={p.id}>
          <ProductCard p={p} onView={() => setQuick(p)} />
          <label className="text-sm"><input type="checkbox" checked={compare.includes(p.id)} disabled={compare.length >= 3 && !compare.includes(p.id)} onChange={e => setCompare(e.target.checked ? [...compare, p.id] : compare.filter(x => x !== p.id))} /> Compare</label>
        </li>)}</ul>}
      {compared.length > 1 && <div className="mt-16 overflow-x-auto"><h2 className="mb-4 text-3xl">Comparison</h2>
        <table className="w-full text-left"><tbody>{([['Product', p => p.name], ['Price', p => money(priceOf(p))], ['Rating', p => rating(p).count ? rating(p).avg.toFixed(1) : 'No reviews'], ['Skin type', p => p.skin_types.join(', ')], ['Concerns', p => p.concerns.join(', ')], ['Sizes', p => p.product_variants.map(v => v.label).join(', ')]] as [string, (p: Product) => string][]).map(([label, get]) =>
          <tr key={label} className="border-b border-sand"><th className="py-3 pr-4">{label}</th>{compared.map(p => <td key={p.id} className="pr-4">{get(p)}</td>)}</tr>)}</tbody></table></div>}
      {quick && <dialog ref={dialog} onClose={() => setQuick(null)} className="m-auto w-[min(28rem,92vw)] bg-porcelain p-6 backdrop:bg-ink/50">
        {media(quick, 'image')[0] && <img src={media(quick, 'image')[0].url} alt={quick.name} className="mb-4 max-h-80 w-full object-cover" />}
        <h2 className="text-3xl">{quick.name}</h2><p className="my-3">{quick.short_description}</p><p className="mb-4">{money(priceOf(quick))}</p>
        <div className="flex gap-6"><Link className="link" to={`/product/${quick.slug}`}>View product</Link><button className="link" onClick={() => dialog.current?.close()}>Close</button></div>
      </dialog>}
    </section>
  )
}
