import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

export type Role = 'super_admin' | 'admin' | 'product_manager' | 'order_manager'
const Ctx = createContext<{ user: User | null; roles: Role[]; loading: boolean }>({ user: null, roles: [], loading: true })
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setUser(s?.user ?? null); setReady(true) })
    return () => data.subscription.unsubscribe()
  }, [])
  const q = useQuery({
    queryKey: ['roles', user?.id], enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('user_roles').select('role').eq('user_id', user!.id)
      if (error) throw error
      return data.map(r => r.role as Role)
    },
  })
  return <Ctx.Provider value={{ user, roles: q.data ?? [], loading: !ready || (!!user && q.isLoading) }}>{children}</Ctx.Provider>
}

// Convenience only: row-level security is what actually protects the data.
export function Guard({ staff, children }: { staff?: boolean; children: ReactNode }) {
  const { user, roles, loading } = useAuth()
  const from = useLocation().pathname
  if (loading) return <p className="p-10">Loading…</p>
  if (!user) return <Navigate to={staff ? '/admin/login' : '/login'} state={{ from }} replace />
  if (staff && !roles.length) return <p className="p-10">This account doesn’t have staff access.</p>
  return children
}
