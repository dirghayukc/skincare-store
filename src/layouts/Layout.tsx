import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Menu, ShoppingBag, User, X } from 'lucide-react'
import { useSections, useStore } from '../lib/content'
import { useCart } from '../lib/cart'
import { pages } from '../pages/Content'
import BrandMark from '../components/BrandMark'

export default function Layout() {
  const [open, setOpen] = useState(false)
  const path = useLocation().pathname
  const count = useCart().reduce((s, l) => s + l.quantity, 0)
  useEffect(() => { setOpen(false); window.scrollTo(0, 0) }, [path])
  const store = useStore().data
  const name = store?.store_name === 'GLOW FOREVER' ? 'GLOW FOREVER' : 'GLOW FOREVER'
  const notice = useSections().data?.announcement?.text
  useEffect(() => { document.title = `${name} — Beauty That Never Fades` }, [name])
  return (
    <>
      {notice && <p className="bg-ink px-4 py-2 text-center text-sm text-porcelain">{notice}</p>}
      <header className="sticky top-0 z-10 border-b border-sand bg-porcelain">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <button className="md:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
          <Link to="/" aria-label="GLOW FOREVER home"><BrandMark compact /></Link>
          <div className="flex gap-4 md:order-last"><Link to="/account" aria-label="Account"><User /></Link><Link to="/cart" aria-label={`Shopping bag, ${count} items`} className="flex gap-1"><ShoppingBag />{count || ''}</Link></div>
          <ul className={`${open ? 'flex' : 'hidden'} absolute inset-x-0 top-full flex-col gap-6 bg-porcelain p-6 md:static md:flex md:flex-row md:p-0`}>
            <li><NavLink to="/">Home</NavLink></li>
            {[['shop', 'Shop'], ['best-sellers', 'Best sellers'], ['new-arrivals', 'New arrivals'], ['wishlist', 'Wishlist']].map(([to, t]) => <li key={to}><NavLink to={`/${to}`}>{t}</NavLink></li>)}
            {(['about', 'ingredients', 'contact'] as const).map(p => <li key={p}><NavLink to={`/${p}`}>{pages[p]}</NavLink></li>)}
          </ul>
        </nav>
      </header>
      <main><Outlet /></main>
      <footer className="border-t border-sand px-6 py-12">
        <div className="mx-auto max-w-6xl">
          <BrandMark />
          <p className="mt-3 text-xs uppercase tracking-[0.28em] text-gold">Beauty That Never Fades</p>
        </div>
        <ul className="mx-auto mt-8 flex max-w-6xl flex-wrap gap-6">
          {Object.entries(pages).map(([p, t]) => <li key={p}><Link to={`/${p}`}>{t}</Link></li>)}
          {['instagram', 'facebook', 'tiktok'].map(k => store?.public[k]?.startsWith('https://') && <li key={k}><a className="capitalize" href={store.public[k]} target="_blank" rel="noreferrer">{k}</a></li>)}
        </ul>
      </footer>
    </>
  )
}
