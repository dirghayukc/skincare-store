import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import ProductCard from '../components/ProductCard'
import { useProducts } from '../lib/catalog'
import Hero3D from '../components/Hero3D'
import { useSections, useStore } from '../lib/content'
import { supabase } from '../lib/supabase'

const wrap = 'mx-auto max-w-6xl px-6 py-20'

export default function Home() {
  const s = useSections().data ?? {}
  const currency = useStore().data?.currency ?? 'NPR'
  const banners = useQuery({ queryKey: ['banners'], queryFn: async () => (await supabase.from('banners').select('*').eq('active', true).eq('placement', 'home').throwOnError()).data })
  const [msg, setMsg] = useState('')
  const cats = useQuery({ queryKey: ['categories'], queryFn: async () => (await supabase.from('categories').select('id, name, slug, description, image_url').eq('visible', true).throwOnError()).data })
  const products = useProducts()
  const featured = products.data?.filter(p => p.featured).slice(0, 8)
  const reviews = useQuery({ queryKey: ['testimonials'], queryFn: async () => (await supabase.from('testimonials').select('id, author, body, rating').eq('visible', true).throwOnError()).data })
  const money = (n: number) => `${currency} ${n.toLocaleString()}`

  async function join(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const { error } = await supabase.from('newsletter_subscribers').insert({ email: String(new FormData(form).get('email')).toLowerCase() })
    if (error && error.code !== '23505') return setMsg('We couldn’t sign you up. Check the address and try again.')
    form.reset(); setMsg('You’re on the list.')
  }

  return (
    <>
      <section className="bg-sand">
        <div className="mx-auto grid max-w-6xl items-center px-6 md:grid-cols-2">
          <div className="pt-12 md:pt-0">
            <p className="mb-5 text-xs font-medium uppercase tracking-[0.34em] text-gold">GLOW FOREVER</p>
            <h1 className="text-5xl leading-tight md:text-7xl">{s.hero?.title ?? 'Beauty That Never Fades.'}</h1>
            <p className="my-8 max-w-md text-lg">{s.hero?.body ?? 'Luxury skincare rituals for radiant, timeless beauty.'}</p>
            <a className="btn inline-block" href="#featured">See featured products</a>
          </div>
          <Hero3D model={s.hero?.model_url} image={s.hero?.image_url} />
        </div>
      </section>

      {!!cats.data?.length && <section className={wrap}><h2 className="mb-10 text-4xl">Collections</h2>
        <ul className="grid gap-6 sm:grid-cols-2 md:grid-cols-3">{cats.data.map(c => <li key={c.id}>
          {c.image_url && <img src={c.image_url} alt="" loading="lazy" className="mb-3 aspect-[4/5] w-full object-cover" />}
          <h3 className="font-display text-2xl"><a className="link" href={`/category/${c.slug}`}>{c.name}</a></h3><p>{c.description}</p></li>)}</ul></section>}

      {banners.data?.map(b => <a key={b.id} href={b.link ?? '#featured'} className="mx-auto block max-w-6xl px-6 pt-10">{b.image_url ? <img src={b.image_url} alt={b.title ?? 'Promotion'} loading="lazy" className="w-full" /> : <p className="bg-sand p-8 text-2xl">{b.title}</p>}</a>)}

      <section id="featured" className={wrap}><h2 className="mb-10 text-4xl">Featured products</h2>
        {products.isLoading ? <p>Loading…</p> : products.error ? <p>Products didn’t load. Refresh to try again.</p> : !featured?.length ? <p>No featured products yet.</p> :
          <ul className="grid grid-cols-2 gap-6 md:grid-cols-4">{featured.map(p => <li key={p.id}><ProductCard p={p} /></li>)}</ul>}
      </section>

      {s.story && <section className={`${wrap} grid gap-10 md:grid-cols-2`}>
        {s.story.image_url && <img src={s.story.image_url} alt="" loading="lazy" />}
        <div><h2 className="mb-6 text-4xl">{s.story.title}</h2><p className="whitespace-pre-line">{s.story.body}</p></div></section>}

      {[s.ingredients, s.gallery].map((sec, n) => sec?.items?.length ? <section key={n} className={wrap}><h2 className="mb-10 text-4xl">{sec.title}</h2>
        <ul className="grid grid-cols-2 gap-6 md:grid-cols-4">{sec.items.map((i, k) => <li key={k}>
          {i.image_url && (i.link ? <a href={i.link}><img src={i.image_url} alt={i.name ?? 'Social post'} loading="lazy" /></a> : <img src={i.image_url} alt={i.name ?? ''} loading="lazy" />)}
          <h3 className="mt-3 font-display text-xl">{i.name}</h3><p>{i.body}</p></li>)}</ul></section> : null)}

      {!!reviews.data?.length && <section className={wrap}><h2 className="mb-10 text-4xl">From our customers</h2>
        <ul className="grid gap-10 md:grid-cols-3">{reviews.data.map(r => <li key={r.id}>
          {r.rating && <p aria-label={`${r.rating} out of 5`} className="text-gold">{'★'.repeat(r.rating)}</p>}
          <blockquote>{r.body}</blockquote><p className="mt-2">{r.author}</p></li>)}</ul></section>}

      <section className="bg-sand"><div className={wrap}><h2 className="mb-6 text-4xl">Join our newsletter</h2>
        <form onSubmit={join} className="flex max-w-md gap-4"><input name="email" type="email" required aria-label="Email address" placeholder="Email address" className="field" /><button className="btn">Subscribe</button></form>
        <p role="status" className="mt-3">{msg}</p></div></section>
    </>
  )
}
