import { useQuery } from '@tanstack/react-query'
import { useSections, useStore } from '../lib/content'
import { supabase } from '../lib/supabase'

export const pages = { about: 'About us', ingredients: 'Ingredients', contact: 'Contact us', faq: 'FAQ', shipping: 'Shipping policy', returns: 'Return policy', privacy: 'Privacy policy', terms: 'Terms and conditions' }

export default function Content({ page }: { page: keyof typeof pages }) {
  const sections = useSections()
  const info = useStore().data?.public ?? {}
  const faqs = useQuery({ queryKey: ['faqs'], enabled: page === 'faq', queryFn: async () => (await supabase.from('faqs').select('id, question, answer').eq('visible', true).order('position').throwOnError()).data })
  const c = sections.data?.[page]
  const details = ['email', 'phone', 'address'].filter(k => info[k])
  const empty = !c && (page === 'faq' ? !faqs.data?.length : page === 'contact' ? !details.length : true)
  return (
    <article className="mx-auto max-w-2xl px-6 py-20">
      <h1 className="mb-8 text-5xl">{pages[page]}</h1>
      {c?.body && <p className="whitespace-pre-line leading-relaxed">{c.body}</p>}
      {c?.items?.map((i, k) => <section key={k} className="mt-8"><h2 className="text-2xl">{i.name}</h2><p>{i.body}</p></section>)}
      {page === 'faq' && faqs.data?.map(f => <details key={f.id} className="border-b border-sand py-4"><summary className="cursor-pointer">{f.question}</summary><p className="mt-3">{f.answer}</p></details>)}
      {page === 'contact' && details.map(k => <p key={k} className="mt-3">{info[k]}</p>)}
      {empty && !sections.isLoading && !faqs.isLoading && <p>This page is being prepared.</p>}
    </article>
  )
}
