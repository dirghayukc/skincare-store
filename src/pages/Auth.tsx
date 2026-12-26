import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

type Mode = 'login' | 'admin' | 'register' | 'forgot' | 'reset'
const email = z.string().email('Enter a valid email address')
const password = z.string().min(8, 'Use at least 8 characters')
const schemas = {
  login: z.object({ email, password: z.string().min(1, 'Enter your password') }),
  admin: z.object({ email, password: z.string().min(1, 'Enter your password') }),
  register: z.object({ name: z.string().trim().min(2, 'Enter your name'), email, password }),
  forgot: z.object({ email }),
  reset: z.object({ password }),
}
const titles = { login: 'Sign in', admin: 'Staff sign in', register: 'Create account', forgot: 'Reset your password', reset: 'Choose a new password' }
const actions = { login: 'Sign in', admin: 'Sign in', register: 'Create account', forgot: 'Send reset link', reset: 'Save password' }

export default function AuthPage({ mode }: { mode: Mode }) {
  const nav = useNavigate(), loc = useLocation()
  const [msg, setMsg] = useState('')
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Record<string, string>>({ resolver: zodResolver(schemas[mode]) })
  const submit = handleSubmit(async v => {
    setMsg('')
    const site = window.location.origin
    const { error } =
      mode === 'register' ? await supabase.auth.signUp({ email: v.email, password: v.password, options: { data: { full_name: v.name }, emailRedirectTo: `${site}/account` } })
      : mode === 'forgot' ? await supabase.auth.resetPasswordForEmail(v.email, { redirectTo: `${site}/reset-password` })
      : mode === 'reset' ? await supabase.auth.updateUser({ password: v.password })
      : await supabase.auth.signInWithPassword({ email: v.email, password: v.password })
    if (error) return setMsg(error.message)
    if (mode === 'register') setMsg('Check your email to verify your account.')
    else if (mode === 'forgot') setMsg('If that address has an account, a reset link is on its way.')
    else nav(mode === 'admin' ? '/admin' : loc.state?.from ?? '/account', { replace: true })
  })
  const fields = Object.keys(schemas[mode].shape)
  return (
    <section className="mx-auto max-w-sm px-6 py-20">
      <h1 className="mb-8 text-4xl">{titles[mode]}</h1>
      <form onSubmit={submit} noValidate className="space-y-5" key={mode}>
        {fields.map(f => (
          <label key={f} className="block capitalize">{f}
            <input className="field" type={f === 'name' ? 'text' : f} {...register(f)} />
            {errors[f] && <span role="alert" className="text-sm text-red-700">{errors[f]?.message}</span>}
          </label>
        ))}
        <button className="btn w-full" disabled={isSubmitting}>{actions[mode]}</button>
        <p role="status">{msg}</p>
      </form>
      {mode === 'login' && <p className="flex justify-between"><Link className="link" to="/register">Create account</Link><Link className="link" to="/forgot-password">Forgot password?</Link></p>}
    </section>
  )
}
