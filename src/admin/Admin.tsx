import { useEffect, useState } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { LayoutDashboard, ShoppingCart, Users, Package, Boxes, Image, Tags, Link2, Warehouse, History, Ticket, Star, FileText, Megaphone, Quote, CircleHelp, Settings, Bell, Mail, ShieldCheck, ScrollText, LogOut, Menu, X, Search, ChevronRight, TrendingUp, AlertTriangle } from 'lucide-react'
import BrandMark from '../components/BrandMark'
import Table, { type Config } from './Table'
import { useAuth, type Role } from '../context/Auth'
import { supabase } from '../lib/supabase'
import { useMoney } from '../lib/catalog'

const A: Role[] = ['super_admin', 'admin'], P: Role[] = [...A, 'product_manager'], O: Role[] = [...A, 'order_manager'], S: Role[] = ['super_admin']
const view = { add: false, edit: false, remove: false }
const sections: Record<string, [Role[], Config]> = {
  products: [P, { table: 'products', fields: [['name','text'],['slug','text'],['status',['draft','published','archived']],['featured','bool'],['brand','text'],['vendor','text'],['subtitle','text'],['product_type','text'],['short_description','area'],['description','area'],['ingredients','area'],['how_to_use','area'],['benefits','list'],['skin_types','list'],['concerns','list'],['search_tags','list'],['seo_title','text'],['seo_description','area']] }],
  'variants-and-stock': [P, { table: 'product_variants', fields: [['product_id','ref:products'],['label','text'],['sku','text'],['price','number'],['stock','number'],['sale_price','number'],['low_stock_at','number']] }],
  media: [P, { table: 'product_images', fields: [['product_id','ref:products'],['kind',['image','video','model']],['url','file'],['position','number'],['alt','text']] }],
  categories: [P, { table: 'categories', fields: [['name','text'],['slug','text'],['visible','bool'],['image_url','file'],['description','area']] }],
  'product-categories': [P, { table: 'product_categories', pk: ['product_id','category_id'], edit: false, fields: [['product_id','ref:products'],['category_id','ref:categories']] }],
  'related-products': [P, { table: 'related_products', pk: ['product_id','related_id'], edit: false, fields: [['product_id','ref:products'],['related_id','ref:products']] }],
  'inventory-history': [P, { table: 'inventory_logs', ...view, fields: [['created_at','text'],['variant_id','ref:product_variants'],['change','number'],['reason','text']] }],
  coupons: [A, { table: 'coupons', fields: [['code','text'],['kind',['percent','fixed']],['value','number'],['active','bool'],['expires_at','date'],['min_purchase','number'],['usage_limit','number']] }],
  reviews: [A, { table: 'reviews', add: false, fields: [['product_id','ref:products'],['rating','number'],['status',['pending','approved','rejected']],['body','area'],['verified','bool']] }],
  content: [A, { table: 'homepage_sections', pk: ['key'], fields: [['key','text'],['visible','bool'],['content','json']] }],
  banners: [A, { table: 'banners', fields: [['placement',['home']],['title','text'],['image_url','file'],['link','text'],['active','bool']] }],
  testimonials: [A, { table: 'testimonials', fields: [['author','text'],['body','area'],['rating','number'],['visible','bool']] }],
  faqs: [A, { table: 'faqs', fields: [['question','text'],['answer','area'],['position','number'],['visible','bool']] }],
  settings: [A, { table: 'store_settings', add: false, remove: false, fields: [['store_name','text'],['currency','text'],['shipping_fee','number'],['free_shipping_over','number'],['tax_percent','number'],['public','json']] }],
  notifications: [A, { table: 'notifications', add: false, fields: [['created_at','text'],['kind','text'],['message','text'],['read','bool']] }],
  subscribers: [A, { table: 'newsletter_subscribers', pk: ['email'], add: false, edit: false, fields: [['email','text'],['created_at','text']] }],
  roles: [S, { table: 'user_roles', pk: ['user_id','role'], edit: false, fields: [['user_id','ref:profiles'],['role',['super_admin','admin','product_manager','order_manager']]] }],
  'activity-log': [S, { table: 'admin_audit_logs', ...view, fields: [['created_at','text'],['actor','ref:profiles'],['action','text'],['table_name','text'],['row_data','json']] }],
}
const statuses = ['pending','confirmed','processing','shipped','delivered','cancelled','refunded']
const useOrders = () => useQuery({ queryKey: ['admin', 'orders'], refetchInterval: 60000, queryFn: async () => (await supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(1000).throwOnError()).data as any[] })

function Overview() {
  const money = useMoney(), { data = [], error } = useOrders()
  const metrics = useQuery({
    queryKey: ['admin','dashboard-metrics'],
    refetchInterval: 60000,
    queryFn: async () => (await supabase.rpc('dashboard_metrics').throwOnError()).data as Record<string, number>,
  })
  const counts = useQuery({ queryKey: ['admin', 'counts'], queryFn: async () => {
    const [c, p, v] = await Promise.all([supabase.from('profiles').select('*', { count: 'exact', head: true }), supabase.from('products').select('*', { count: 'exact', head: true }), supabase.from('product_variants').select('sku, stock, low_stock_at')])
    return { customers: c.count, products: p.count, low: v.data?.filter(x => x.stock <= x.low_stock_at) ?? [] }
  } })
  const paid = data.filter(o => o.payment_status === 'paid' && !['cancelled','refunded'].includes(o.status))
  const days = [...Array(14)].map((_, n) => new Date(Date.now() - (13 - n) * 864e5).toDateString()).map(d => ({ d, v: paid.filter(o => new Date(o.created_at).toDateString() === d).reduce((s, o) => s + o.total, 0) }))
  const max = Math.max(1, ...days.map(x => x.v))
  const best: Record<string, number> = {}
  data.filter(o => !['cancelled','refunded'].includes(o.status)).forEach(o => o.order_items.forEach((i: any) => { best[i.name] = (best[i.name] ?? 0) + i.quantity }))
  const recent = data.slice(0, 5)
  const pending = data.filter(o => o.status === 'pending').length
  const cards = [
    { label: 'Paid revenue', value: money(metrics.data?.total_revenue ?? 0), icon: TrendingUp, tone: 'bg-[#EEF7F0] text-[#3F7351]' },
    { label: 'Orders', value: metrics.data?.total_orders ?? data.length, icon: ShoppingCart, tone: 'bg-[#EEF2FF] text-[#526A9B]' },
    { label: 'Pending', value: metrics.data?.pending_orders ?? pending, icon: AlertTriangle, tone: 'bg-[#FFF4E5] text-[#9A7135]' },
    { label: 'Customers', value: metrics.data?.total_customers ?? counts.data?.customers ?? 0, icon: Users, tone: 'bg-[#F5EEFA] text-[#795A91]' },
  ]
  return <div>
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error.message}</p>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ label, value, icon: Icon, tone }) => <section key={label} className="rounded-2xl border border-[#E8E3DD] bg-white p-5 shadow-[0_8px_30px_rgba(41,35,31,0.04)]">
        <div className="flex items-start justify-between"><div><p className="text-sm text-[#786F68]">{label}</p><p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p></div><span className={`grid h-10 w-10 place-items-center rounded-xl ${tone}`}><Icon size={19}/></span></div>
      </section>)}
    </div>
    <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(280px,.8fr)]">
      <section className="rounded-2xl border border-[#E8E3DD] bg-white p-5 shadow-[0_8px_30px_rgba(41,35,31,0.04)]">
        <div className="mb-6 flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A8F85]">Performance</p><h2 className="mt-1 text-xl">Paid sales</h2></div><span className="rounded-full bg-[#F5F1EC] px-3 py-1 text-xs text-[#786F68]">Last 14 days</span></div>
        <div className="flex h-44 items-end gap-2">{days.map(x => <div key={x.d} className="group flex h-full flex-1 items-end" title={`${x.d}: ${money(x.v)}`}><div className="w-full rounded-t-md bg-[#BCA888] transition-colors group-hover:bg-[#8A6B38]" style={{ height: `${Math.max(x.v ? 8 : 2, (x.v / max) * 100)}%` }}/></div>)}</div>
      </section>
      <section className="rounded-2xl border border-[#E8E3DD] bg-white p-5 shadow-[0_8px_30px_rgba(41,35,31,0.04)]">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9A8F85]">Catalog</p><h2 className="mt-1 text-xl">Stock watch</h2>
        <div className="mt-5 space-y-3">{counts.data?.low.length ? counts.data.low.map(v => <div key={v.sku} className="flex items-center justify-between rounded-xl bg-[#FFF8F0] px-3 py-3 text-sm"><span className="font-medium">{v.sku}</span><span className="text-[#A45D3B]">{v.stock} left</span></div>) : <p className="rounded-xl bg-[#F4F7F3] px-3 py-4 text-sm text-[#6E7768]">No low-stock items.</p>}</div>
      </section>
    </div>
    <div className="mt-5 grid gap-5 xl:grid-cols-2">
      <section className="rounded-2xl border border-[#E8E3DD] bg-white p-5 shadow-[0_8px_30px_rgba(41,35,31,0.04)]"><h2 className="text-xl">Recent orders</h2><div className="mt-4 divide-y divide-[#EEEAE5]">{recent.length ? recent.map(o => <NavLink key={o.id} to="/admin/orders" className="flex items-center justify-between py-3 text-sm"><span><strong>{o.order_number}</strong><span className="block text-xs text-[#91877E]">{o.shipping_address.full_name}</span></span><span className="text-right"><strong>{money(o.total)}</strong><span className="block text-xs capitalize text-[#91877E]">{o.status}</span></span></NavLink>) : <p className="py-5 text-sm text-[#91877E]">No recent orders.</p>}</div></section>
      <section className="rounded-2xl border border-[#E8E3DD] bg-white p-5 shadow-[0_8px_30px_rgba(41,35,31,0.04)]"><h2 className="text-xl">Best-selling products</h2><div className="mt-4 space-y-3">{Object.entries(best).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,qty])=><div key={name} className="flex items-center justify-between rounded-xl bg-[#FAF8F5] px-3 py-3 text-sm"><span className="max-w-[75%] truncate font-medium">{name}</span><span className="text-[#786F68]">{qty} sold</span></div>)}</div></section>
    </div>
  </div>
}

function AdminOrders() {
  const money = useMoney(), q = useOrders()
  const [search, setSearch] = useState(''), [status, setStatus] = useState(''), [open, setOpen] = useState(''), [msg, setMsg] = useState('')
  async function change(id: string, next: string) {
    if (['cancelled','refunded'].includes(next) && !confirm(`Mark this order ${next}? Refunds must be made with the payment provider.`)) return
    const { error } = await supabase.rpc('set_order_status', {
      p_order_id: id,
      next_status: next,
      note: `Status changed to ${next}`,
    })
    setMsg(error?.message ?? 'Status updated.'); q.refetch()
  }
  return <div className="rounded-2xl border border-[#E8E3DD] bg-white p-5">
    <div className="mb-5 flex flex-col gap-3 sm:flex-row print:hidden">
      <label className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#A69C93]" size={17}/><input aria-label="Search orders" placeholder="Search order, name or phone" className="w-full rounded-xl border border-[#DED8D1] bg-[#FDFCFB] py-3 pl-10 pr-3 text-sm outline-none focus:border-[#8A6B38]" value={search} onChange={e => setSearch(e.target.value)} /></label>
      <select aria-label="Filter by status" className="rounded-xl border border-[#DED8D1] bg-[#FDFCFB] px-3 py-3 text-sm outline-none" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{statuses.map(s => <option key={s}>{s}</option>)}</select>
    </div>
    <p role="status" className="print:hidden">{msg || q.error?.message}</p>
    <div className="divide-y divide-[#EEEAE5]">{q.data?.filter(o => (!status || o.status === status) && `${o.order_number} ${o.shipping_address.full_name} ${o.shipping_address.phone}`.toLowerCase().includes(search.toLowerCase())).map(o => <div key={o.id} className={`py-4 ${open && open !== o.id ? 'print:hidden' : ''}`}>
      <button className="flex w-full items-center justify-between text-left" onClick={() => setOpen(open === o.id ? '' : o.id)}><span><strong>{o.order_number}</strong><span className="block text-sm text-[#786F68]">{o.shipping_address.full_name}</span></span><span className="flex items-center gap-3"><span className="text-right"><strong>{money(o.total)}</strong><span className="block text-xs capitalize text-[#786F68]">{o.status}</span></span><ChevronRight className={`transition-transform ${open===o.id?'rotate-90':''}`} size={18}/></span></button>
      {open === o.id && <div className="mt-3">
        <p>{new Date(o.created_at).toLocaleString()}</p><p>{['line1','city','district','phone'].map(k => o.shipping_address[k]).filter(Boolean).join(', ')}</p>
        {o.order_items.map((i: any) => <p key={i.id}>{i.name} × {i.quantity}: {money(i.unit_price * i.quantity)}</p>)}
        <p>Subtotal {money(o.subtotal)}, discount {money(o.discount)}, shipping {money(o.shipping)}, tax {money(o.tax)}. Total {money(o.total)}</p>
        <div className="mt-2 flex gap-4 print:hidden"><select aria-label="Order status" className="field max-w-48" value={o.status} onChange={e => change(o.id, e.target.value)}>{statuses.map(s => <option key={s}>{s}</option>)}</select><button className="link" onClick={() => window.print()}>Print invoice</button></div>
      </div>}
    </div>)}</div>
  </div>
}

function Customers({ canSuspend }: { canSuspend: boolean }) {
  const q = useQuery({ queryKey: ['admin', 'customers'], queryFn: async () => (await supabase.from('profiles').select('*').throwOnError()).data! })
  const orders = useOrders(), [search, setSearch] = useState(''), [msg, setMsg] = useState('')
  return <div className="rounded-2xl border border-[#E8E3DD] bg-white p-5"><label className="relative block"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#A69C93]" size={17}/><input aria-label="Search customers" placeholder="Search customers" className="w-full rounded-xl border border-[#DED8D1] bg-[#FDFCFB] py-3 pl-10 pr-3 text-sm outline-none focus:border-[#8A6B38]" value={search} onChange={e => setSearch(e.target.value)} /></label><p role="status" className="mt-3">{msg}</p>
    <div className="mt-4 divide-y divide-[#EEEAE5]">{q.data?.filter(c => `${c.full_name} ${c.email} ${c.phone}`.toLowerCase().includes(search.toLowerCase())).map(c => <details key={c.id} className="py-4">
      <summary className="cursor-pointer"><strong>{c.full_name || 'Unnamed customer'}</strong><span className="ml-2 text-sm text-[#786F68]">{c.email}</span>{c.suspended && <span className="ml-2 rounded-full bg-red-50 px-2 py-1 text-xs text-red-700">Suspended</span>}</summary><p className="mt-3 text-sm text-[#786F68]">{c.phone || 'No phone number'}</p>
      {orders.data?.filter(o => o.user_id === c.id).map(o => <p key={o.id}>{o.order_number}: {o.status}, {o.total}</p>)}
      {canSuspend && <button className="link" onClick={async () => { const { error } = await supabase.rpc('set_suspended', { target: c.id, value: !c.suspended }); setMsg(error?.message ?? 'Account updated.'); q.refetch() }}>{c.suspended ? 'Restore account' : 'Suspend account'}</button>}
    </details>)}</div>
  </div>
}

export default function Admin() {
  const { roles } = useAuth()
  const can = (r: Role[]) => r.some(x => roles.includes(x))
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  useEffect(() => { setMobileOpen(false); window.scrollTo(0,0) }, [location.pathname])
  const iconFor = (key: string) => {
    const map: Record<string, typeof LayoutDashboard> = { overview: LayoutDashboard, orders: ShoppingCart, customers: Users, products: Package, 'variants-and-stock': Boxes, media: Image, categories: Tags, 'product-categories': Link2, 'related-products': Link2, 'inventory-history': History, coupons: Ticket, reviews: Star, content: FileText, banners: Megaphone, testimonials: Quote, faqs: CircleHelp, settings: Settings, notifications: Bell, subscribers: Mail, roles: ShieldCheck, 'activity-log': ScrollText }
    return map[key] ?? LayoutDashboard
  }
  const groups = [
    { label: 'Workspace', items: ['', ...(can(O) ? ['orders','customers'] : [])] },
    { label: 'Commerce', items: ['products','variants-and-stock','media','categories','product-categories','related-products','inventory-history','coupons','orders','customers'].filter(k => k && k !== 'orders' && k !== 'customers') },
    { label: 'Storefront', items: ['reviews','content','banners','testimonials','faqs','settings','notifications','subscribers'] },
    { label: 'Administration', items: ['roles','activity-log'] },
  ]
  const accessible = (key: string) => key === '' || (key === 'orders' || key === 'customers' ? can(O) : can(sections[key]?.[0]))
  const current = location.pathname.replace(/^\/admin\/?/,'').replace(/\/$/,'') || 'overview'
  const title = current === 'overview' ? 'Overview' : current.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase())
  const nav = (mobile = false) => <aside className={`${mobile ? 'fixed inset-y-0 left-0 z-50 w-[280px] shadow-2xl' : 'hidden lg:flex lg:w-[260px]'} flex-col border-r border-[#E7E1DA] bg-[#29231F] text-white print:hidden`}>
    <div className="flex h-[72px] items-center justify-between px-5"><NavLink to="/admin" className="text-white"><BrandMark compact inverted /></NavLink>{mobile && <button className="grid h-9 w-9 place-items-center rounded-lg text-white/70" onClick={()=>setMobileOpen(false)} aria-label="Close menu"><X size={20}/></button>}</div>
    <nav className="flex-1 overflow-y-auto px-3 py-4">{groups.map(group => <div key={group.label} className="mb-5"><p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-white/35">{group.label}</p>{group.items.filter(accessible).map(key => { const Icon=iconFor(key||'overview'); const label=key ? key.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()) : 'Overview'; return <NavLink key={key||'overview'} to={`/admin${key ? '/'+key : ''}`} end className={({isActive})=>`mb-1 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${isActive?'bg-white text-[#29231F] shadow-sm':'text-white/70 hover:bg-white/7 hover:text-white'}`}><Icon size={17}/><span>{label}</span></NavLink>})}</div>)}</nav>
    <div className="border-t border-white/10 p-3"><button className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-white/70 hover:bg-white/7 hover:text-white" onClick={async()=>{await supabase.auth.signOut(); window.location.href='/admin/login'}}><LogOut size={17}/>Sign out</button></div>
  </aside>
  return <div className="min-h-screen bg-[#F5F3EF] lg:flex">
    {nav()}
    {mobileOpen && <><button className="fixed inset-0 z-40 bg-black/40 lg:hidden" aria-label="Close menu" onClick={()=>setMobileOpen(false)}/>{nav(true)}</>}
    <div className="min-w-0 flex-1">
      <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between border-b border-[#E7E1DA] bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8 print:hidden"><div className="flex items-center gap-3"><button className="grid h-10 w-10 place-items-center rounded-lg border border-[#E2DDD6] lg:hidden" onClick={()=>setMobileOpen(true)} aria-label="Open menu"><Menu size={19}/></button><div><p className="text-xs uppercase tracking-[0.18em] text-[#988F86]">GLOW FOREVER</p><h1 className="text-xl">{title}</h1></div></div><NavLink to="/" className="rounded-lg border border-[#E2DDD6] px-3 py-2 text-xs font-medium text-[#786F68] hover:border-[#8A6B38]">View store</NavLink></header>
      <main className="mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8 print:p-0"><Routes>
        <Route index element={<Overview />} />
        {can(O) && <><Route path="orders" element={<AdminOrders />} /><Route path="customers" element={<Customers canSuspend={can(A)} />} /></>}
        {Object.entries(sections).filter(([, [r]]) => can(r)).map(([k, [, c]]) => <Route key={k} path={k} element={<Table key={k} {...c} />} />)}
      </Routes></main>
    </div>
  </div>
}
