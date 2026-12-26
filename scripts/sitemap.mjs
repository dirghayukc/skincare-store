import { writeFileSync } from 'node:fs'
const { SITE_URL: site, VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = process.env
if (site && url && key) {
  const r = await fetch(`${url}/rest/v1/products?select=slug&status=eq.published`, { headers: { apikey: key } })
  if (!r.ok) throw new Error('Sitemap: could not load products')
  const paths = ['', 'shop', 'about', 'ingredients', 'contact', 'faq', ...(await r.json()).map(p => `product/${p.slug}`)]
  writeFileSync('public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map(p => `<url><loc>${site}/${p}</loc></url>`).join('')}</urlset>`)
  writeFileSync('public/robots.txt', `User-agent: *\nDisallow: /admin\nSitemap: ${site}/sitemap.xml\n`)
}
