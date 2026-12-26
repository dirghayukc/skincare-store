import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Addresses from '../components/Addresses'
import { useAuth } from '../context/Auth'

export default function Account() {
  const { user } = useAuth()
  const [msg, setMsg] = useState('')
  const { data, isLoading, error } = useQuery({
    queryKey: ['profile', user!.id],
    queryFn: async () => {
      const r = await supabase.from('profiles').select('full_name, phone').eq('id', user!.id).single()
      if (r.error) throw r.error
      return r.data
    },
  })
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const r = await supabase.from('profiles').update({ full_name: f.get('full_name'), phone: f.get('phone') }).eq('id', user!.id)
    setMsg(r.error?.message ?? 'Profile saved.')
  }
  if (isLoading) return <p className="p-10">Loading…</p>
  if (error) return <p className="p-10">We couldn’t load your profile. Refresh to try again.</p>
  return (
    <section className="mx-auto max-w-md px-6 py-20">
      <h1 className="mb-2 text-4xl">Your account</h1>
      <p className="mb-8">{user!.email}</p>
      <form onSubmit={save} className="space-y-5">
        <label className="block">Full name<input name="full_name" className="field" defaultValue={data?.full_name ?? ''} required maxLength={100} /></label>
        <label className="block">Phone<input name="phone" type="tel" className="field" defaultValue={data?.phone ?? ''} maxLength={20} /></label>
        <button className="btn">Save profile</button>
        <p role="status">{msg}</p>
      </form>
      <Addresses />
      <p className="mt-6 flex gap-6"><Link className="link" to="/orders">My orders</Link><Link className="link" to="/reset-password">Change password</Link><button className="link" onClick={() => supabase.auth.signOut()}>Sign out</button></p>
    </section>
  )
}
