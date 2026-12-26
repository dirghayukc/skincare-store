import { Link, useLocation, useParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useMoney } from '../lib/catalog'
import { methodName, methods, startPayment, verifyPayment } from '../lib/pay'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/Auth'

type Order = { payment_method: string; id: string; order_number: string; status: string; payment_status: string; total: number; created_at: string; shipping_address: Record<string, string>; order_items: { id: string; name: string; quantity: number; unit_price: number }[] }
const steps = ['pending', 'confirmed', 'processing', 'shipped', 'delivered']

export default function Orders() {
  const { id } = useParams(), { user } = useAuth(), money = useMoney(), placed = useLocation().state?.placed
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['orders', user!.id, id], refetchInterval: id ? 30000 : false,
    queryFn: async () => {
      let q = supabase.from('orders').select('*, order_items(*)').eq('user_id', user!.id).order('created_at', { ascending: false })
      if (id) q = q.eq('id', id)
      return (await q.throwOnError()).data as Order[]
    },
  })
  const [msg, setMsg] = useState('')
  const due = data?.find(x => x.id === id && x.payment_method !== 'cod' && x.payment_status === 'unpaid' && x.status === 'pending')
  useEffect(() => { if (due) verifyPayment(due.id).then(() => refetch()) }, [due?.id])
  if (isLoading) return <p className="p-10">Loading…</p>
  if (error) return <p className="p-10">Orders didn’t load. Refresh to try again.</p>
  const o = id ? data?.[0] : undefined
  return (
    <section className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="mb-8 text-4xl">{placed ? 'Thank you for your order' : o ? `Order ${o.order_number}` : 'My orders'}</h1>
      {!data?.length && <p>{id ? 'We couldn’t find that order.' : 'You haven’t ordered yet.'} <Link className="link" to="/shop">Browse the shop</Link></p>}
      {!id && data?.map(x => <Link key={x.id} to={`/orders/${x.id}`} className="flex justify-between border-b border-sand py-4"><span>{x.order_number}</span><span className="capitalize">{x.status}</span><span>{money(x.total)}</span></Link>)}
      {o && <>
        {placed && <p className="mb-4">Your order number is {o.order_number}.</p>}
        {steps.includes(o.status) ? <ol className="mb-8 flex flex-wrap gap-4">{steps.map((s, n) => <li key={s} aria-current={s === o.status ? 'step' : undefined} className={`border-b-2 pb-1 capitalize ${n <= steps.indexOf(o.status) ? 'border-gold' : 'border-sand opacity-50'}`}>{s}</li>)}</ol> : <p className="mb-8 capitalize">{o.status}</p>}
        {o.order_items.map(i => <p key={i.id} className="flex justify-between"><span>{i.name} × {i.quantity}</span><span>{money(i.unit_price * i.quantity)}</span></p>)}
        <p className="mt-4 text-xl">Total {money(o.total)}</p><p>Payment: {o.payment_status}</p>
        {due && <div className="mt-4 flex flex-wrap gap-4">{methods.filter(m => m !== 'cod').map(m => <button key={m} className="btn" onClick={() => startPayment(due.id, m).catch(e => setMsg(e.message))}>Pay with {methodName[m]}</button>)}<p role="alert">{msg}</p></div>}
        <p className="mt-4">{['full_name', 'line1', 'city', 'phone'].map(k => o.shipping_address[k]).join(', ')}</p>
      </>}
    </section>
  )
}
