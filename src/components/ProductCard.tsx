import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { addToCart } from '../lib/cart'
import { cheapest, media, rating, useMoney, useWishlist, type Product } from '../lib/catalog'

export default function ProductCard({ p, onView }: { p: Product; onView?: () => void }) {
  const money = useMoney(), { ids, toggle } = useWishlist()
  const v = cheapest(p), img = media(p, 'image')[0], r = rating(p), saved = ids.includes(p.id)
  return (
    <div className="relative">
      <Link to={`/product/${p.slug}`}>
        <div className="mb-3 aspect-[4/5] overflow-hidden bg-sand">{img && <img src={img.url} alt={img.alt ?? p.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 hover:scale-105" />}</div>
        <h3>{p.name}</h3>
      </Link>
      <button onClick={() => toggle(p.id)} aria-label={`Wishlist ${p.name}`} aria-pressed={saved} className="absolute right-3 top-3 bg-porcelain p-2"><Heart size={18} fill={saved ? 'currentColor' : 'none'} /></button>
      {!!r.count && <p className="text-sm text-gold">★ {r.avg.toFixed(1)} ({r.count})</p>}
      {v && <p>{money(v.sale_price ?? v.price)} {v.sale_price != null && <s className="opacity-60">{money(v.price)}</s>}</p>}
      {p.product_variants.every(x => !x.stock) && <p className="text-sm">Out of stock</p>}
      {p.product_variants.some(x => x.stock) && <button className="link mr-4 text-sm" onClick={() => { const x = p.product_variants.find(y => y.stock)!; addToCart(x.id, x.stock) }}>Quick add</button>}
      {onView && <button className="link text-sm" onClick={onView}>Quick view</button>}
    </div>
  )
}
