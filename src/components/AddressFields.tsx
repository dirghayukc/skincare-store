export type Address = { full_name: string; phone: string; line1: string; city: string; district?: string | null; postal_code?: string | null }
const fields = [['full_name', 'Full name'], ['phone', 'Phone'], ['line1', 'Street address'], ['city', 'City'], ['district', 'District'], ['postal_code', 'Postal code']] as const

export default function AddressFields({ prefix = '', value }: { prefix?: string; value?: Address }) {
  return <div className="grid gap-x-4 sm:grid-cols-2">{fields.map(([k, label], n) =>
    <input key={k} name={prefix + k} aria-label={label} placeholder={label} className="field" required={n < 4} maxLength={200} defaultValue={value?.[k] ?? ''} />)}</div>
}
export const readAddress = (d: FormData, prefix = '') => Object.fromEntries(fields.map(([k]) => [k, String(d.get(prefix + k) ?? '').trim()])) as Address
