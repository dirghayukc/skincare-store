import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Hero3D from '../components/Hero3D'
import ProductCard from '../components/ProductCard'
import { media, rating, useMoney, useProducts, useWishlist } from '../lib/catalog'
import { addToCart } from '../lib/cart'
import { useStore } from '../lib/content'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/Auth'

export default function ProductPage() {
  const { slug } = useParams(), money = useMoney(), currency = useStore().data?.currency ?? 'NPR', { user } = useAuth(), { ids, toggle } = useWishlist()
  const { data = [], isLoading } = useProducts()
  const p = data.find(x => x.slug === slug)
  const [shot, setShot] = useState(0), [size, setSize] = useState(0), [zoom, setZoom] = useState(1), [msg, setMsg] = useState('')
  useEffect(() => { setShot(0); setSize(0); setZoom(1); setMsg(''); if (p) { document.title = `${p.name} | GLOW FOREVER`; document.querySelector('meta[name=description]')?.setAttribute('content', p.short_description ?? p.name) } }, [p?.id])
  const related = useQuery({ queryKey: ['related', p?.id], enabled: !!p, queryFn: async () => (await supabase.from('related_products').select('related_id').eq('product_id', p!.id).throwOnError()).data!.map(r => r.related_id as string) })
  if (isLoading) return <p className="p-10">Loading…</p>
  if (!p) return <p className="p-10">We couldn’t find that product. <Link className="link" to="/shop">Browse the shop</Link></p>
  const images = media(p, 'image'), model = media(p, 'model')[0], v = p.product_variants[size], r = rating(p)

  async function review(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    const { error } = await supabase.from('reviews').insert({ product_id: p!.id, rating: Number(d.get('rating')), body: d.get('body') })
    setMsg(!error ? 'Thanks. Your review will appear once approved.' : error.code === '23505' ? 'You’ve already reviewed this product.' : 'Your review wasn’t saved. Try again.')
  }

  return (
    <article className="mx-auto max-w-6xl px-6 py-12">
      <script type="application/ld+json">{JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.short_description, image: images.map(i => i.url), offers: v && { '@type': 'Offer', price: v.sale_price ?? v.price, priceCurrency: currency, availability: `https://schema.org/${v.stock ? 'InStock' : 'OutOfStock'}` } }).replace(/</g, '\\u003c')}</script>
      <div className="grid gap-12 md:grid-cols-2">
        <div>
          {model && shot === images.length ? <>
            <Hero3D model={model.url} image={images[0]?.url} zoom={zoom} />
            <label className="block">Zoom<input type="range" min="0.7" max="2.5" step="0.1" value={zoom} onChange={e => setZoom(+e.target.value)} className="w-full" /></label></>
            : images[shot] && <img src={images[shot].url} alt={images[shot].alt ?? p.name} className="aspect-[4/5] w-full object-cover" />}
          <div className="mt-3 flex flex-wrap gap-3">
            {images.map((i, n) => <button key={i.url} onClick={() => setShot(n)} aria-label={`Image ${n + 1}`}><img src={i.url} alt="" className="h-20 w-16 object-cover" /></button>)}
            {model && <button className="link" onClick={() => setShot(images.length)}>View in 3D</button>}
          </div>
          {media(p, 'video').map(m => <video key={m.url} src={m.url} controls preload="metadata" className="mt-4 w-full" />)}
        </div>
        <div>
          <h1 className="text-4xl">{p.name}</h1>
          {!!r.count && <p className="text-gold">★ {r.avg.toFixed(1)} ({r.count} reviews)</p>}
          {v && <p className="my-4 text-2xl">{money(v.sale_price ?? v.price)} {v.sale_price != null && <s className="text-base opacity-60">{money(v.price)}</s>}</p>}
          <p className="mb-4">{p.short_description}</p>
          {p.product_variants.length > 1 && <select aria-label="Size" className="field" value={size} onChange={e => setSize(+e.target.value)}>{p.product_variants.map((x, n) => <option key={x.id} value={n}>{x.label}</option>)}</select>}
          {v && <p className="my-3 text-sm">{v.label}: {v.stock ? 'In stock' : 'Out of stock'}</p>}
          {!!v?.stock && <button className="btn mr-4" onClick={() => { addToCart(v.id, v.stock); setMsg('Added to your bag.') }}>Add to bag</button>}
          <p role="status">{msg}</p>
          <button className="link" onClick={() => toggle(p.id)}>{ids.includes(p.id) ? 'Remove from wishlist' : 'Save to wishlist'}</button>
          {([['Description', p.description], ['Benefits', p.benefits.join('\n')], ['Ingredients', p.ingredients], ['How to use', p.how_to_use], ['Suited to', [...p.skin_types, ...p.concerns].join(', ')]]).map(([t, body]) => body &&
            <details key={t} className="mt-4 border-b border-sand pb-4"><summary className="cursor-pointer">{t}</summary><p className="mt-2 whitespace-pre-line">{body}</p></details>)}
        </div>
      </div>
      <section className="mt-20 max-w-xl"><h2 className="mb-6 text-3xl">Reviews</h2>
        {!r.count && <p>No reviews yet.</p>}
        {r.list.map(x => <div key={x.id} className="mb-6"><p className="text-gold">{'★'.repeat(x.rating)}</p><p>{x.body}</p><p className="text-sm">{x.author_name}{x.verified && ', verified purchase'}</p></div>)}
        {user ? <form onSubmit={review} className="space-y-4">
          <select name="rating" required aria-label="Rating" className="field" defaultValue=""><option value="" disabled>Your rating</option>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} stars</option>)}</select>
          <textarea name="body" required maxLength={2000} aria-label="Your review" placeholder="Your review" className="field" />
          <button className="btn">Submit review</button><p role="status">{msg}</p></form>
          : <Link className="link" to="/login" state={{ from: `/product/${slug}` }}>Sign in to write a review</Link>}
      </section>
      {!!related.data?.length && <section className="mt-20"><h2 className="mb-6 text-3xl">You may also like</h2>
        <ul className="grid grid-cols-2 gap-6 md:grid-cols-4">{data.filter(x => related.data.includes(x.id)).map(x => <li key={x.id}><ProductCard p={x} /></li>)}</ul></section>}
    </article>
  )
}
