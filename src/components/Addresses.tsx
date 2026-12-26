import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import AddressFields, { readAddress, type Address } from './AddressFields'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/Auth'

export default function Addresses() {
  const { user } = useAuth()
  const [msg, setMsg] = useState('')
  const q = useQuery({ queryKey: ['addresses', user!.id], queryFn: async () => (await supabase.from('addresses').select('*').eq('user_id', user!.id).throwOnError()).data as (Address & { id: string })[] })
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const { error } = await supabase.from('addresses').insert(readAddress(new FormData(form)))
    setMsg(error ? 'Address wasn’t saved. Try again.' : 'Address saved.')
    if (!error) { form.reset(); q.refetch() }
  }
  async function remove(id: string) {
    const { error } = await supabase.from('addresses').delete().eq('id', id)
    setMsg(error ? 'Address wasn’t removed.' : 'Address removed.'); q.refetch()
  }
  return (
    <div className="mt-12"><h2 className="mb-4 text-2xl">Addresses</h2>
      {q.data?.map(a => <p key={a.id} className="mb-2">{a.full_name}, {a.line1}, {a.city} <button className="link" onClick={() => remove(a.id)}>Remove</button></p>)}
      <form onSubmit={add} className="space-y-4"><AddressFields /><button className="btn">Add address</button><p role="status">{msg}</p></form>
    </div>
  )
}
