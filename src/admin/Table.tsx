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
  const productVariants = useQuery({
    queryKey: ['admin', 'productVariants', row?.id],
    enabled: table === 'products' && !!row?.id,
    queryFn: async () => (await supabase.from('product_variants').select('*').eq('product_id', row!.id).limit(1).throwOnError()).data?.[0] as Row | undefined,
  })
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
      if (table === 'products' && isNew) {
        if (!values.slug) values.slug = String(values.name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      }
      if (table === 'products') {
        const price = Number(d.get('variant_price') || 0)
        const salePriceRaw = String(d.get('variant_sale_price') || '').trim()
        const salePrice = salePriceRaw ? Number(salePriceRaw) : null
        const stock = Number(d.get('variant_stock') || 0)
        const lowStock = Number(d.get('variant_low_stock') || 5)
        const sku = String(d.get('variant_sku') || '').trim()
        const barcode = String(d.get('variant_barcode') || '').trim()
        const weight = d.get('variant_weight') ? Number(d.get('variant_weight')) : null
        const weightUnit = String(d.get('variant_weight_unit') || 'g')
        let productId = row!.id as string | undefined
        if (isNew) {
          const inserted = await supabase.from(table).insert(values).select('id').single().throwOnError()
          productId = inserted.data?.id
        } else {
          await supabase.from(table).update(values).match(match(row!)).throwOnError()
        }
        if (!productId) throw new Error('Product could not be saved.')
        const variantValues: Row = {
          product_id: productId,
          label: String(d.get('variant_label') || 'Default'),
          sku: sku || `GF-${productId.slice(0, 8).toUpperCase()}`,
          price,
          stock,
          low_stock_at: lowStock,
        }
        if (salePrice !== null) variantValues.sale_price = salePrice
        if (barcode) variantValues.barcode = barcode
        if (weight !== null) variantValues.weight = weight
        variantValues.weight_unit = weightUnit
        const existing = productVariants.data
        if (isNew || !existing) {
          await supabase.from('product_variants').insert(variantValues).throwOnError()
        } else {
          await supabase.from('product_variants').update(variantValues).eq('id', existing.id).throwOnError()
        }
        const imageFile = d.get('product_image_file') as File
        if (imageFile?.size) {
          const imageUrl = await upload(imageFile)
          await supabase.from('product_images').insert({ product_id: productId, kind: 'image', url: imageUrl, position: 0 }).throwOnError()
        }
      } else {
        await (isNew ? supabase.from(table).insert(values) : supabase.from(table).update(values).match(match(row!))).throwOnError()
      }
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
        {table === 'products' && <div className="mb-6 grid gap-4">
          <section className="rounded-2xl border border-[#E7E1DA] bg-white p-5">
            <h3 className="mb-4 text-base font-semibold">Media</h3>
            <label className="flex min-h-32 cursor-pointer items-center justify-center rounded-xl border border-dashed border-[#CFC5B7] bg-[#FAF8F5] text-center">
              <span><strong className="block text-sm">Add product images</strong><span className="mt-1 block text-xs text-[#978D82]">JPEG, PNG or WebP · 25 MB max</span></span>
              <input name="product_image_file" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" />
            </label>
          </section>
          <section className="rounded-2xl border border-[#E7E1DA] bg-white p-5">
            <h3 className="mb-4 text-base font-semibold">Pricing</h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">Price<input name="variant_price" type="number" min="0" step="0.01" className="mt-2 w-full rounded-xl border border-[#DED8D1] px-3 py-3" defaultValue={productVariants.data?.price ?? ''} /></label>
              <label className="text-sm">Compare-at price<input name="variant_sale_price" type="number" min="0" step="0.01" className="mt-2 w-full rounded-xl border border-[#DED8D1] px-3 py-3" defaultValue={productVariants.data?.sale_price ?? ''} /></label>
            </div>
            <p className="mt-3 text-xs text-[#978D82]">Compare-at price is optional. Leave it blank for no sale.</p>
          </section>
          <section className="rounded-2xl border border-[#E7E1DA] bg-white p-5">
            <h3 className="mb-4 text-base font-semibold">Inventory</h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">SKU<input name="variant_sku" className="mt-2 w-full rounded-xl border border-[#DED8D1] px-3 py-3" defaultValue={productVariants.data?.sku ?? ''} placeholder="GF-001" /></label>
              <label className="text-sm">Barcode<input name="variant_barcode" className="mt-2 w-full rounded-xl border border-[#DED8D1] px-3 py-3" defaultValue={productVariants.data?.barcode ?? ''} placeholder="ISBN, UPC or GTIN" /></label>
              <label className="text-sm">Quantity<input name="variant_stock" type="number" min="0" step="1" className="mt-2 w-full rounded-xl border border-[#DED8D1] px-3 py-3" defaultValue={productVariants.data?.stock ?? 0} /></label>
              <label className="text-sm">Low stock alert<input name="variant_low_stock" type="number" min="0" step="1" className="mt-2 w-full rounded-xl border border-[#DED8D1] px-3 py-3" defaultValue={productVariants.data?.low_stock_at ?? 5} /></label>
              <label className="text-sm">Weight<input name="variant_weight" type="number" min="0" step="0.001" className="mt-2 w-full rounded-xl border border-[#DED8D1] px-3 py-3" defaultValue={productVariants.data?.weight ?? ''} /></label>
              <label className="text-sm">Unit<select name="variant_weight_unit" className="mt-2 w-full rounded-xl border border-[#DED8D1] px-3 py-3" defaultValue={productVariants.data?.weight_unit ?? 'g'}><option value="g">grams (g)</option><option value="kg">kilograms (kg)</option><option value="ml">milliliters (ml)</option><option value="l">liters (l)</option><option value="oz">ounces (oz)</option></select></label>
            </div>
            <label className="mt-4 block text-sm">Inventory tracking<select name="inventory_tracking" className="mt-2 w-full rounded-xl border border-[#DED8D1] px-3 py-3"><option value="tracked">Track quantity</option><option value="untracked">Don’t track quantity</option></select></label>
          </section>
          <section className="rounded-2xl border border-[#E7E1DA] bg-white p-5">
            <h3 className="mb-4 text-base font-semibold">Shipping</h3>
            <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="physical_product" defaultChecked /> This is a physical product</label>
          </section>
        </div>}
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
