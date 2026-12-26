# GLOW FOREVER

## Production commerce backend

The backend is implemented with Supabase PostgreSQL, RLS, database functions, and atomic inventory updates.

### Required migrations

Run migrations in numeric order in the Supabase SQL Editor or by your migration runner:

`001_init.sql` through `013_dashboard_metrics.sql`.

`008_ecommerce_hardening.sql` adds the secure quote/checkout functions, reservations, shipment, refund, support, payment-event, audit, and status-history structures.

`009_order_number_and_status.sql` provides GLOW FOREVER order numbers and status integrity.

`010_secure_checkout_fix.sql` fixes idempotent checkout parameter handling.

`012_order_status_parameter_fix.sql` provides the RPC used for safe order status transitions and stock restoration.

`013_dashboard_metrics.sql` provides role-protected database metrics.

### Environment variables

Frontend variables:

```text
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
VITE_PAYMENT_METHODS=cod
```

Supabase Edge Function secrets:

```text
SITE_URL=https://YOUR-DOMAIN
PAYMENTS_ENV=test
ESEWA_PRODUCT_CODE=
ESEWA_SECRET_KEY=
KHALTI_SECRET_KEY=
CRON_SECRET=
```

The eSewa and Khalti integrations require live or sandbox merchant credentials. Card payment is not enabled until a hosted/tokenized provider and its secrets are configured. No payment secret belongs in a `VITE_` variable or in GitHub.

### Commerce tests

Set database credentials and run:

```text
SUPABASE_DB_HOST=db.YOUR-PROJECT.supabase.co SUPABASE_DB_PASSWORD=YOUR-DB-PASSWORD npm run test:commerce
```

The test suite uses a temporary product and variant fixture and rolls all changes back. It verifies server quote totals, insufficient inventory rejection, atomic stock deduction, idempotent checkout, and cancellation restoration.

## Phase 1 setup
1. Create a project at supabase.com.
2. In the SQL Editor, run `supabase/migrations/001_init.sql` once.
3. In Authentication, enable email confirmation.
4. Sign up your own user (Authentication > Users > Add user), then run:

```sql
insert into user_roles
select id, 'super_admin' from auth.users where email = 'you@example.com';
```

Never put the service-role key in frontend code or in any `VITE_` variable.

## Phases
1. **Database, row-level security, checkout function, storage** (this delivery, not yet run or tested)
2. App scaffold, design system, routing, authentication, `.env.example`
3. Home page, 3D hero with image fallback, content pages
4. Shop, filters, search, product pages, reviews, wishlist, comparison
5. Cart, checkout, customer dashboard, order tracking
6. eSewa, Khalti and card Edge Functions with server-side verification, release of stock held by unpaid orders, refunds
7. Admin: dashboard, products and uploads, categories, inventory, orders, invoices
8. Admin: customers, coupons, reviews, content, settings, roles, audit logs
9. Emails, admin notifications, rate limiting
10. SEO, performance, tests, deployment guide (Vercel or Netlify, GitHub, domain)

## Run the app (Phase 2)
1. Copy `.env.example` to `.env.local` and add your Supabase project URL and anon (publishable) key.
2. In Supabase, Authentication > URL Configuration: set the site URL to `http://localhost:5173` and allow `http://localhost:5173/**`.
3. `npm install`, then `npm run dev`. Staff sign in at `/admin/login`.

## Content (until the admin editor exists)
Edit in the Supabase table editor or SQL. `homepage_sections` keys: `announcement`, `hero`, `story`, `ingredients`, `gallery`, and one per page (`about`, `contact`, `faq`, `shipping`, `returns`, `privacy`, `terms`). Fields: `title`, `body`, `text`, `image_url`, `model_url` (.glb), `items` (`name`, `body`, `image_url`, `link`).

```sql
insert into homepage_sections (key, content) values ('announcement', '{"text":"Demo announcement"}');
```

## Online payments (Phase 6)
1. Run `004_payments.sql`.
2. Set secrets in Supabase (Edge Functions > Secrets): `SITE_URL` (no trailing slash), `PAYMENTS_ENV` (`test` or `live`), `ESEWA_PRODUCT_CODE`, `ESEWA_SECRET_KEY`, `KHALTI_SECRET_KEY`, `CRON_SECRET` (a long random string). For testing, use the sandbox credentials from the eSewa developer portal and a test merchant account from test-admin.khalti.com.
3. `npx supabase functions deploy pay --no-verify-jwt` (the function checks the user itself).
4. In `.env.local`: `VITE_PAYMENT_METHODS=cod,esewa,khalti`.
5. Release stock from abandoned payments: enable the `pg_cron` and `pg_net` extensions, then run (with your values):

```sql
select cron.schedule('expire-payments', '*/15 * * * *', $$
  select net.http_post(
    url := 'https://YOUR-PROJECT.supabase.co/functions/v1/pay',
    headers := '{"Content-Type":"application/json","x-cron-secret":"YOUR_CRON_SECRET"}'::jsonb,
    body := '{"action":"expire"}'::jsonb)
$$);
```

Refunds are made in the eSewa or Khalti merchant dashboard.

## Admin (Phases 7 and 8)
Run `005_admin.sql`, then sign in at `/admin/login`. Add a product, then its variant (price and stock), then its images.

## Deploy
1. Push this folder to a GitHub repository (`.env.local` is ignored).
2. Import it in Vercel or Netlify. Build command `npm run build`, output folder `dist`.
3. Add the `VITE_` variables from `.env.example` in the host's settings.
4. Add the live address to Supabase Authentication > URL Configuration and to the `SITE_URL` secret.
5. Add your domain in the host's Domains settings and follow its DNS steps; HTTPS is issued automatically.
6. On the live site, test sign-up, one order per payment method, and admin access with a non-staff account.

## Emails, limits and SEO
1. Run `006_limits.sql`.
2. Create a Resend account and verify your sending domain. Set secrets `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_EMAIL`, `WEBHOOK_SECRET`, `SITE_URL`.
3. `npx supabase functions deploy email --no-verify-jwt`
4. Database > Webhooks: add one for `profiles` (Insert) and one for `orders` (Insert, Update), each calling the `email` function with header `x-webhook-secret`.
5. For the sitemap, set `SITE_URL` in your host's environment variables too.
