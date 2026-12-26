import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import AddressFields, { readAddress, type Address } from '../components/AddressFields'
import { clearCart, setQty, useCart } from '../lib/cart'
import { useMoney, useProducts } from '../lib/catalog'
import { methodName, methods, startPayment } from '../lib/pay'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/Auth'

export default function Cart({ checkout }: { checkout?: boolean }) {
  const cart = useCart(), money = useMoney(), nav = useNavigate(), qc = useQueryClient(), { user } = useAuth()
  const { data = [], isLoading } = useProducts()
  const [code, setCode] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const [same, setSame] = useState(true), [chosen, setChosen] = useState(0)
  const idempotencyKey = useRef(`${crypto.randomUUID()}`)
  const rows = cart.flatMap(l => data.flatMap(p => p.product_variants.filter(v => v.id === l.variant_id).map(v => ({ ...l, p, v }))))
  const items = rows.map(({ variant_id, quantity }) => ({ variant_id, quantity }))
  const subtotal = rows.reduce((s, r) => s + (r.v.sale_price ?? r.v.price) * r.quantity, 0)
  const quote = useQuery({
    queryKey: ['quote', items, code, user?.id], enabled: !!user && !!items.length, retry: false,
    queryFn: async () => (await supabase.rpc('quote_order', { items, coupon: code || null }).throwOnError()).data as { discount: number; shipping: number; tax: number; total: number },
  })
  const saved = useQuery({ queryKey: ['addresses', user?.id], enabled: !!checkout && !!user, queryFn: async () => (await supabase.from('addresses').select('*').order('is_default', { ascending: false }).throwOnError()).data as (Address & { id: string })[] })

  async function place(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMsg('')
    const d = new FormData(e.currentTarget), ship = readAddress(d), method = String(d.get('method'))
    const { data: id, error } = await supabase.rpc('place_order_secure', {
      items,
      ship,
      bill: same ? ship : readAddress(d, 'bill_'),
      method,
      coupon: code || null,
      p_idempotency_key: idempotencyKey.current,
    })
    setBusy(false)
    if (error) return setMsg(error.message)
    if (d.get('save')) await supabase.from('addresses').insert(ship)
    clearCart(); qc.invalidateQueries()
    if (method !== 'cod') { try { return await startPayment(id as string, method) } catch { /* order page offers a retry */ } }
    nav(`/orders/${id}`, { state: { placed: true } })
  }
  if (isLoading) return <p className="p-10">Loading…</p>
  if (!rows.length) return <p className="p-10">Your bag is empty. <Link className="link" to="/shop">Browse the shop</Link></p>
  const q = quote.data
  return (
    <section className="mx-auto grid max-w-6xl gap-12 px-6 py-16 md:grid-cols-[1.5fr_1fr]">
      <div>
        <h1 className="mb-8 text-5xl">{checkout ? 'Checkout' : 'Your bag'}</h1>
        {!checkout ? rows.map(r => <div key={r.variant_id} className="flex items-center justify-between gap-4 border-b border-sand py-4">
          <div><Link to={`/product/${r.p.slug}`}>{r.p.name}</Link><p className="text-sm">{r.v.label}, {money(r.v.sale_price ?? r.v.price)}</p>{r.quantity > r.v.stock && <p className="text-sm text-red-700">Only {r.v.stock} left. Reduce the quantity.</p>}</div>
          <div className="flex items-center gap-3">
            <button aria-label="Decrease quantity" onClick={() => setQty(r.variant_id, r.quantity - 1)}>−</button>{r.quantity}
            <button aria-label="Increase quantity" disabled={r.quantity >= r.v.stock} onClick={() => setQty(r.variant_id, r.quantity + 1)}>+</button>
            <button className="link text-sm" onClick={() => setQty(r.variant_id, 0)}>Remove</button>
          </div></div>)
          : saved.isLoading ? <p>Loading…</p> : <form id="checkout" onSubmit={place} className="space-y-6">
            <p>Contact email: {user?.email}</p>
            <h2 className="text-2xl">Shipping address</h2>
            {!!saved.data?.length && <select aria-label="Saved address" className="field" value={chosen} onChange={e => setChosen(+e.target.value)}>{saved.data.map((a, n) => <option key={a.id} value={n}>{a.line1}, {a.city}</option>)}<option value={-1}>New address</option></select>}
            <AddressFields key={chosen} value={saved.data?.[chosen]} />
            {!saved.data?.[chosen] && <label className="block"><input type="checkbox" name="save" /> Save this address</label>}
            <label className="block"><input type="checkbox" checked={same} onChange={e => setSame(e.target.checked)} /> Billing address is the same</label>
            {!same && <><h2 className="text-2xl">Billing address</h2><AddressFields prefix="bill_" /></>}
            <p>Delivery: standard.</p>
            <fieldset><legend className="text-2xl">Payment</legend>{methods.map((m, n) => <label key={m} className="mr-6"><input type="radio" name="method" value={m} defaultChecked={!n} /> {methodName[m]}</label>)}</fieldset>
          </form>}
      </div>
      <aside className="h-fit bg-sand p-6">
        <h2 className="mb-4 text-2xl">Order summary</h2>
        {checkout && rows.map(r => <p key={r.variant_id}>{r.p.name} ({r.v.label}) × {r.quantity}</p>)}
        <form onSubmit={e => { e.preventDefault(); setCode(String(new FormData(e.currentTarget).get('code')).trim()) }} className="my-4 flex gap-3"><input name="code" aria-label="Coupon code" placeholder="Coupon code" className="field" defaultValue={code} /><button className="link">Apply</button></form>
        {([['Subtotal', subtotal], ['Discount', q && -q.discount], ['Shipping', q?.shipping], ['Tax', q?.tax], ['Total', q?.total]] as const).map(([t, n]) => n != null && <p key={t} className="flex justify-between"><span>{t}</span><span>{money(n)}</span></p>)}
        {!user && <p className="text-sm">Sign in to apply coupons and see shipping.</p>}
        {quote.error && <p role="alert" className="text-red-700">{quote.error.message} {code && <button className="link" onClick={() => setCode('')}>Remove coupon</button>}</p>}
        {checkout ? <button form="checkout" className="btn mt-4 w-full" disabled={busy || !q || !!quote.error}>Place order</button> : <Link to="/checkout" className="btn mt-4 block text-center">Check out</Link>}
        <p role="alert">{msg}</p>
      </aside>
    </section>
  )
}
