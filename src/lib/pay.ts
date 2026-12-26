import { supabase } from './supabase'

export const methods: string[] = (import.meta.env.VITE_PAYMENT_METHODS ?? 'cod').split(',')
export const methodName: Record<string, string> = { cod: 'Cash on Delivery', esewa: 'eSewa', khalti: 'Khalti' }

export const verifyPayment = (order_id: string) => supabase.functions.invoke('pay', { body: { action: 'verify', order_id } })

export async function startPayment(order_id: string, provider: string) {
  const { data, error } = await supabase.functions.invoke('pay', { body: { action: 'start', order_id, provider } })
  if (error) throw new Error('Payment couldn’t start. Try again from your order.')
  if (!data.fields) return window.location.assign(data.url)
  const form = Object.assign(document.createElement('form'), { method: 'POST', action: data.url })
  Object.entries(data.fields as Record<string, string>).forEach(([name, value]) => form.append(Object.assign(document.createElement('input'), { type: 'hidden', name, value })))
  document.body.append(form)
  form.submit()
}
