import pg from 'pg'

const password = process.env.SUPABASE_DB_PASSWORD
const host = process.env.SUPABASE_DB_HOST
if (!password || !host) throw new Error('Set SUPABASE_DB_HOST and SUPABASE_DB_PASSWORD before running commerce tests.')

const { Client } = pg
const client = new Client({ host, port: 5432, database: 'postgres', user: 'postgres', password, ssl: { rejectUnauthorized: false } })
await client.connect()

const assert = (condition, message) => { if (!condition) throw new Error(message) }
const uid = '3635a535-e49b-46ec-88d3-29a81c9a2cf4'
const productId = '91000000-0000-4000-8000-000000000001'
const variantId = '92000000-0000-4000-8000-000000000001'
const idempotencyKey = `commerce-test-${Date.now()}`

try {
  await client.query('begin')
  await client.query("select set_config('request.jwt.claim.sub',$1,true)", [uid])
  await client.query("insert into user_roles(user_id,role) values($1,'super_admin') on conflict do nothing", [uid])
  await client.query("insert into products(id,name,slug,status,featured,brand) values($1,'Commerce Test Product','commerce-test-product','published',false,'GLOW FOREVER') on conflict(id) do update set name=excluded.name,status='published'", [productId])
  await client.query("insert into product_variants(id,product_id,label,sku,price,stock,low_stock_at) values($1,$2,'Default','GF-COMMERCE-TEST',1000,1,1) on conflict(id) do update set stock=1,price=1000", [variantId, productId])

  const quote = await client.query("select quote_order($1::jsonb,null) q", [JSON.stringify([{ variant_id: variantId, quantity: 1 }])])
  assert(Number(quote.rows[0].q.total) === 1000, 'Quote did not calculate the server-side price')

  let insufficientRejected = false
  try {
    await client.query('savepoint insufficient_test')
    await client.query("select place_order_secure($1::jsonb,$2::jsonb,$2::jsonb,'cod',null,$3)", [
      JSON.stringify([{ variant_id: variantId, quantity: 2 }]),
      JSON.stringify({ full_name: 'Commerce Test', phone: '9800000000', line1: 'Test', city: 'Kathmandu' }),
      `${idempotencyKey}-insufficient`,
    ])
  } catch (error) {
    insufficientRejected = /insufficient stock|Item unavailable/i.test(error.message)
    await client.query('rollback to savepoint insufficient_test')
  }
  assert(insufficientRejected, 'Insufficient inventory was not rejected')

  const orderOne = await client.query("select place_order_secure($1::jsonb,$2::jsonb,$2::jsonb,'cod',null,$3) id", [
    JSON.stringify([{ variant_id: variantId, quantity: 1 }]),
    JSON.stringify({ full_name: 'Commerce Test', phone: '9800000000', line1: 'Test', city: 'Kathmandu' }),
    idempotencyKey,
  ])
  const orderId = orderOne.rows[0].id
  const stockAfterOrder = await client.query('select stock from product_variants where id=$1', [variantId])
  assert(stockAfterOrder.rows[0].stock === 0, 'Checkout did not atomically deduct stock')

  const duplicate = await client.query("select place_order_secure($1::jsonb,$2::jsonb,$2::jsonb,'cod',null,$3) id", [
    JSON.stringify([{ variant_id: variantId, quantity: 1 }]),
    JSON.stringify({ full_name: 'Commerce Test', phone: '9800000000', line1: 'Test', city: 'Kathmandu' }),
    idempotencyKey,
  ])
  assert(duplicate.rows[0].id === orderId, 'Duplicate checkout did not return the original order')
  const duplicateCount = await client.query('select count(*)::int count from orders where idempotency_key=$1', [idempotencyKey])
  assert(duplicateCount.rows[0].count === 1, 'Duplicate checkout created another order')

  await client.query("select set_order_status($1,$2,$3)", [orderId, 'cancelled', 'Commerce test cancellation'])
  const stockAfterCancel = await client.query('select stock from product_variants where id=$1', [variantId])
  assert(stockAfterCancel.rows[0].stock === 1, 'Cancellation did not restore stock exactly once')

  console.log('PASS: quote, stock rejection, atomic deduction, idempotency, and cancellation restoration')
  await client.query('rollback')
} catch (error) {
  await client.query('rollback').catch(() => {})
  console.error(`FAIL: ${error.message}`)
  process.exitCode = 1
} finally {
  await client.query("delete from order_status_history where order_id in (select id from orders where idempotency_key like 'commerce-test-%')").catch(() => {})
  await client.end()
}
