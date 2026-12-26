import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'

export type Section = { title?: string; body?: string; text?: string; image_url?: string; model_url?: string; items?: { name?: string; body?: string; image_url?: string; link?: string }[] }

export const useSections = () => useQuery({
  queryKey: ['sections'],
  queryFn: async () => {
    const { data, error } = await supabase.from('homepage_sections').select('key, content').eq('visible', true)
    if (error) throw error
    return Object.fromEntries(data.map(r => [r.key, r.content as Section])) as Record<string, Section | undefined>
  },
})
export const useStore = () => useQuery({
  queryKey: ['store'],
  queryFn: async () => {
    const { data, error } = await supabase.from('store_settings').select('store_name, currency, public').single()
    if (error) throw error
    return data as { store_name: string; currency: string; public: Record<string, string> }
  },
})
