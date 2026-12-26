import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

export type Field = [string, 'text' | 'area' | 'number' | 'bool' | 'list' | 'json' | 'date' | 'file' | `ref:${string}` | string[]]
export type Config = { table: string; fields: Field[]; pk?: string[]; add?: boolean; edit?: boolean; remove?: boolean }
type Row = Record<string, any>

export async function upload(file: File) {
  if (file.size > 25 * 1024 * 1024) throw new Error('Files must be 25 MB or smaller')
  const path = `${crypto.randomUUID()}.${file.name.split('.').pop()!.toLowerCase()}`
  const { error } = await supabase.storage.from('media').upload(path, file, { contentType: path.endsWith('.glb') ? 'model/gltf-binary' : file.type })
  if (error) throw error
  return supabase.storage.from('media').getPublicUrl(path).data.publicUrl
}

export default function Table({ table, fields, pk: key = ['id'], add = true, edit = true, remove = true }: Config) {
  const [row, setRow] = useState<Row | null>(null)
  const [msg, setMsg] = useState(''), [search, setSearch] = useState(''), [busy, setBusy] = useState(false)
  const rows = useQuery({ queryKey: ['admin', table], queryFn: async () => (await supabase.from(table).select('*').limit(1000).throwOnError()).data as Row[] })
  const refs = useQuery({
    queryKey: ['refs', table],
    queryFn: async () => Object.fromEntries(await Promise.all(fields.filter(f => String(f[1]).startsWith('ref:')).map(async ([k, t]) => {
      const source = String(t).slice(4)
      const data = (await supabase.from(source).select('*').throwOnError()).data as Row[]
      return [k, data.map(r => [r.id, r.name ?? r.full_name ?? r.email ?? r.id])]
    }))) as Record<string, [string, string][]>,
  })
  const show = (k: string, v: any) => refs.data?.[k]?.find(o => o[0] === v)?.[1] ?? (typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''))
  const match = (r: Row) => Object.fromEntries(key.map(k => [k, r[k]]))
  const isNew = !!row && !row._saved

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMsg('')
    const d = new FormData(e.currentTarget)
    try {
      const values: Row = {}
      for (const [k, t] of fields) {
        if (t === 'bool') { values[k] = d.has(k); continue }
        let v: any = String(d.get(k) ?? '').trim()
        if (t === 'file') { const f = d.get(k + '_file') as File; if (f?.size) v = await upload(f) }
        if (t === 'list') v = v ? v.split(',').map((x: string) => x.trim()).filter(Boolean) : []
        else if (v === '') v = isNew ? undefined : null
        else if (t === 'number') v = Number(v)
        else if (t === 'json') v = JSON.parse(v)
        else if (t === 'date') v = new Date(v).toISOString()
        values[k] = v
      }
      await (isNew ? supabase.from(table).insert(values) : supabase.from(table).update(values).match(match(row!))).throwOnError()
      setRow(null); setMsg('Saved.'); rows.refetch()
    } catch (x: any) { setMsg(x.message ?? 'Not saved.') }
    setBusy(false)
  }
  async function del(r: Row) {
    if (!confirm('Delete this record? This cannot be undone.')) return
    const { error } = await supabase.from(table).delete().match(match(r))
    setMsg(error?.message ?? 'Deleted.'); rows.refetch()
  }

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm text-[#786F68]">{rows.data?.length ?? 0} records</p></div><div className="flex gap-3"><input aria-label="Search" placeholder="Search records" className="w-full rounded-xl border border-[#DED8D1] bg-white px-4 py-2.5 text-sm outline-none focus:border-[#8A6B38] sm:w-64" value={search} onChange={e => setSearch(e.target.value)} />{add && <button className="shrink-0 rounded-xl bg-[#29231F] px-4 py-2.5 text-sm text-white hover:bg-[#8A6B38]" onClick={() => setRow({})}>+ Add new</button>}</div></div>
      {msg && <p role="status" className="mb-4 rounded-lg border border-[#E7E1DA] bg-white px-4 py-3 text-sm">{msg || rows.error?.message}</p>}
      {row && <><button className="fixed inset-0 z-40 bg-black/30" aria-label="Close editor" onClick={()=>setRow(null)}/><form key={key.map(k => row[k]).join()} onSubmit={save} className="fixed inset-y-0 right-0 z-50 w-full max-w-xl overflow-y-auto bg-[#FDFCFB] p-6 shadow-2xl">
        <div className="mb-6 flex items-center justify-between border-b border-[#E7E1DA] pb-4"><div><p className="text-xs uppercase tracking-[0.16em] text-[#9A8F85]">{table}</p><h2 className="mt-1 text-2xl">{isNew ? 'Create record' : 'Edit record'}</h2></div><button type="button" className="grid h-9 w-9 place-items-center rounded-lg border border-[#E2DDD6]" onClick={()=>setRow(null)} aria-label="Close editor">×</button></div>
        <div className="space-y-5">
        {fields.map(([k, t]) => {
          const v = row[k], label = k.replace(/_/g, ' ')
          return <label key={k} className="block capitalize">{label}
            {Array.isArray(t) || t.startsWith('ref:') ? <select name={k} className="mt-2 w-full rounded-xl border border-[#DED8D1] bg-white px-3 py-3 text-sm outline-none" defaultValue={v ?? ''}><option value="">Choose</option>{(Array.isArray(t) ? t.map(x => [x, x]) : refs.data?.[k] ?? []).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
              : t === 'bool' ? <input name={k} type="checkbox" className="ml-3" defaultChecked={!!v} />
              : t === 'area' || t === 'json' ? <textarea name={k} rows={4} className="mt-2 w-full rounded-xl border border-[#DED8D1] bg-white px-3 py-3 text-sm outline-none" defaultValue={t === 'json' && v ? JSON.stringify(v, null, 2) : v ?? ''} />
              : t === 'file' ? <><input name={k} className="mt-2 w-full rounded-xl border border-[#DED8D1] bg-white px-3 py-3 text-sm outline-none" defaultValue={v ?? ''} placeholder="URL, or choose a file" /><input name={k + '_file'} type="file" className="mt-2 text-sm" accept="image/jpeg,image/png,image/webp,video/mp4,.glb" /></>
              : <input name={k} className="mt-2 w-full rounded-xl border border-[#DED8D1] bg-white px-3 py-3 text-sm outline-none" type={t === 'number' ? 'number' : t === 'date' ? 'date' : 'text'} step="any" defaultValue={t === 'date' ? v?.slice(0, 10) : Array.isArray(v) ? v.join(', ') : v ?? ''} />}
          </label>
        })}
        </div>
        <div className="mt-8 flex gap-3 border-t border-[#E7E1DA] pt-5"><button className="rounded-xl bg-[#29231F] px-5 py-3 text-sm text-white hover:bg-[#8A6B38] disabled:opacity-50" disabled={busy}>{busy?'Saving…':'Save changes'}</button><button type="button" className="rounded-xl border border-[#DED8D1] px-5 py-3 text-sm" onClick={() => setRow(null)}>Cancel</button></div>
      </form></>}
      <div className="overflow-hidden rounded-2xl border border-[#E8E3DD] bg-white"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-[#E8E3DD] bg-[#FAF8F5]"><tr>{fields.slice(0, 5).map(([k]) => <th key={k} className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#897F75]">{k.replace(/_/g, ' ')}</th>)}</tr></thead><tbody>
        {rows.data?.filter(r => fields.map(([k]) => show(k, r[k])).join(' ').toLowerCase().includes(search.toLowerCase())).map(r =>
          <tr key={key.map(k => r[k]).join()} className="border-b border-[#F0ECE7] last:border-0 hover:bg-[#FCFBF9]">
            {fields.slice(0, 5).map(([k]) => <td key={k} className="max-w-48 px-4 py-4 text-[#4E4842]">{typeof r[k] === 'boolean' ? <span className={`rounded-full px-2 py-1 text-xs ${r[k]?'bg-[#EDF5EF] text-[#55705B]':'bg-[#F3F1EE] text-[#81796F]'}`}>{r[k]?'Yes':'No'}</span> : <span className="block truncate">{show(k, r[k])}</span>}</td>)}
            <td className="px-4 py-4 whitespace-nowrap">{edit && <button className="mr-3 text-sm font-medium text-[#78613F] hover:text-[#29231F]" onClick={() => setRow({ ...r, _saved: true })}>Edit</button>}{remove && <button className="text-sm text-red-600 hover:text-red-800" onClick={() => del(r)}>Delete</button>}</td>
          </tr>)}
      </tbody></table></div></div>
    </div>
  )
}
