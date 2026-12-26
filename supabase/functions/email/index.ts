// Called by Supabase Database Webhooks on profiles (insert) and orders (insert, update)
import { createClient } from 'npm:@supabase/supabase-js@2'
const env = (k: string) => Deno.env.get(k) ?? ''
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)

async function send(to: string, subject: string, text: string) {
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: env('EMAIL_FROM'), to, subject, html: `<p>${esc(text)}</p>` }) })
  if (!r.ok) throw new Error(await r.text())
}

Deno.serve(async req => {
  if (!env('WEBHOOK_SECRET') || req.headers.get('x-webhook-secret') !== env('WEBHOOK_SECRET')) return new Response('Not allowed', { status: 401 })
  const { type, table, record, old_record: old } = await req.json()
  if (table === 'profiles') {
    if (record.email) await send(record.email, 'Welcome', 'Thank you for creating an account.')
    return new Response('ok')
  }
  const { data: o, error } = await db.from('orders').select('*, profiles(email)').eq('id', record.id).single()
  if (error) return new Response(error.message, { status: 500 })
  const events: string[] = []
  if (type === 'INSERT') events.push('received')
  if (old && old.payment_status !== record.payment_status && record.payment_status === 'paid') events.push('paid')
  if (old && old.status !== record.status && ['shipped', 'delivered', 'cancelled'].includes(record.status)) events.push(record.status)
  for (const e of events) await send(o.profiles.email, `Order ${o.order_number} ${e}`, `Your order ${o.order_number} (total ${o.total}) is ${e === 'paid' ? 'paid. Thank you' : e}. View it at ${env('SITE_URL')}/orders/${o.id}`)
  if (type === 'INSERT' && env('ADMIN_EMAIL')) await send(env('ADMIN_EMAIL'), `New order ${o.order_number}`, `Total ${o.total}`)
  return new Response('ok')
})
