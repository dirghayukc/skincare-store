import { createClient } from 'npm:@supabase/supabase-js@2'

const env = (k: string) => { const v = Deno.env.get(k); if (!v) throw new Error(`Payment is not set up (${k})`); return v }
const live = () => env('PAYMENTS_ENV') === 'live'
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const cors = { 'Access-Control-Allow-Origin': Deno.env.get('SITE_URL') ?? '', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info' }
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

async function khalti(path: string, body: unknown) {
  const r = await fetch(`https://${live() ? 'khalti.com' : 'dev.khalti.com'}/api/v2/epayment/${path}/`, { method: 'POST', headers: { Authorization: `Key ${env('KHALTI_SECRET_KEY')}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return { ok: r.ok, data: await r.json() }
}
async function sign(message: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env('ESEWA_SECRET_KEY')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message)))))
}

async function start(order: any, provider: string) {
  const total = Number(order.total)
  const back = `${env('SITE_URL')}/orders/${order.id}`
  const record = async (ref: string) => { const { error } = await db.from('payments').insert({ order_id: order.id, provider, provider_ref: ref, amount: total, status: 'unpaid' }); if (error) throw error }
  if (provider === 'khalti') {
    const { ok, data } = await khalti('initiate', { return_url: back, website_url: env('SITE_URL'), amount: Math.round(total * 100), purchase_order_id: order.order_number, purchase_order_name: order.order_number })
    if (!ok) throw new Error('Khalti couldn’t start the payment')
    await record(data.pidx)
    return { url: data.payment_url }
  }
  if (provider !== 'esewa') throw new Error('Unsupported payment method')
  const uuid = crypto.randomUUID(), code = env('ESEWA_PRODUCT_CODE')
  const fields = { amount: String(total), tax_amount: '0', total_amount: String(total), transaction_uuid: uuid, product_code: code, product_service_charge: '0', product_delivery_charge: '0', success_url: back, failure_url: back, signed_field_names: 'total_amount,transaction_uuid,product_code', signature: await sign(`total_amount=${total},transaction_uuid=${uuid},product_code=${code}`) }
  await record(uuid)
  return { url: `https://${live() ? 'epay' : 'rc-epay'}.esewa.com.np/api/epay/main/v2/form`, fields }
}

// Asks the provider directly. Returns true only when no attempt can still succeed.
async function check(orderId: string) {
  const { data: attempts, error } = await db.from('payments').select('*').eq('order_id', orderId).eq('status', 'unpaid')
  if (error) throw error
  let dead = true
  for (const p of attempts) {
    let paid = false, data: any
    if (p.provider === 'khalti') {
      data = (await khalti('lookup', { pidx: p.provider_ref })).data
      paid = data.status === 'Completed' && data.total_amount === Math.round(Number(p.amount) * 100)
      if (!['Expired', 'User canceled'].includes(data.status)) dead = false
    } else {
      const query = new URLSearchParams({ product_code: env('ESEWA_PRODUCT_CODE'), total_amount: String(Number(p.amount)), transaction_uuid: p.provider_ref })
      data = await (await fetch(`https://${live() ? 'esewa.com.np' : 'rc.esewa.com.np'}/api/epay/transaction/status/?${query}`)).json()
      paid = data.status === 'COMPLETE' && Number(data.total_amount) === Number(p.amount)
      if (!['NOT_FOUND', 'CANCELED'].includes(data.status)) dead = false
    }
    if (paid) { dead = false; const r = await db.rpc('mark_paid', { payment: p.id, response: data }); if (r.error) throw r.error }
  }
  return dead
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { action, order_id, provider } = await req.json()
    if (action === 'expire') {
      if (req.headers.get('x-cron-secret') !== env('CRON_SECRET')) return reply({ error: 'Not allowed' }, 401)
      const cutoff = new Date(Date.now() - 75 * 60000).toISOString()
      const { data: stale, error } = await db.from('orders').select('id').neq('payment_method', 'cod').eq('payment_status', 'unpaid').eq('status', 'pending').lt('created_at', cutoff).limit(50)
      if (error) throw error
      for (const o of stale) {
        try { if (await check(o.id)) await db.from('orders').update({ status: 'cancelled' }).eq('id', o.id).eq('payment_status', 'unpaid') } catch (e) { console.error(o.id, e) }
      }
      return reply({ checked: stale.length })
    }
    const { data: auth } = await db.auth.getUser(req.headers.get('Authorization')?.replace('Bearer ', ''))
    if (!auth.user) return reply({ error: 'Sign in first' }, 401)
    const { data: order } = await db.from('orders').select('*').eq('id', order_id).eq('user_id', auth.user.id).single()
    if (!order) return reply({ error: 'Order not found' }, 404)
    await check(order.id)
    if (action === 'verify') return reply({ ok: true })
    const { data: fresh } = await db.from('orders').select('status, payment_status').eq('id', order.id).single()
    if (action !== 'start' || fresh?.status !== 'pending' || fresh.payment_status !== 'unpaid' || order.payment_method === 'cod') return reply({ error: 'This order can’t be paid' }, 400)
    return reply(await start(order, provider))
  } catch (e) {
    console.error(e)
    return reply({ error: e instanceof Error ? e.message : 'Payment failed' }, 500)
  }
})
