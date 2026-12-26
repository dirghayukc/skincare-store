import { lazy, Suspense } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import Layout from './layouts/Layout'
import AuthPage from './pages/Auth'
import Account from './pages/Account'
import Home from './pages/Home'
import Cart from './pages/Cart'
import Orders from './pages/Orders'
import Shop from './pages/Shop'
import ProductPage from './pages/Product'
import Content, { pages } from './pages/Content'
import { Guard } from './context/Auth'

const Admin = lazy(() => import('./admin/Admin'))
const Note = ({ title }: { title: string }) => (
  <section className="mx-auto max-w-6xl px-6 py-24"><h1 className="mb-4 text-5xl">{title}</h1><Link className="link" to="/account">Go to your account</Link></section>
)

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="shop" element={<Shop key="shop" view="shop" />} />
        <Route path="products" element={<Shop key="shop" view="shop" />} />
        <Route path="best-sellers" element={<Shop key="best" view="best" />} />
        <Route path="new-arrivals" element={<Shop key="new" view="new" />} />
        <Route path="category/:slug" element={<Shop key="category" view="category" />} />
        <Route path="wishlist" element={<Shop key="wishlist" view="wishlist" />} />
        <Route path="cart" element={<Cart />} />
        <Route path="checkout" element={<Guard><Cart checkout /></Guard>} />
        <Route path="orders" element={<Guard><Orders /></Guard>} />
        <Route path="orders/:id" element={<Guard><Orders /></Guard>} />
        <Route path="product/:slug" element={<ProductPage />} />
        {(Object.keys(pages) as (keyof typeof pages)[]).map(p => <Route key={p} path={p} element={<Content key={p} page={p} />} />)}
        <Route path="login" element={<AuthPage mode="login" />} />
        <Route path="register" element={<AuthPage mode="register" />} />
        <Route path="forgot-password" element={<AuthPage mode="forgot" />} />
        <Route path="reset-password" element={<Guard><AuthPage mode="reset" /></Guard>} />
        <Route path="account" element={<Guard><Account /></Guard>} />
        <Route path="*" element={<Note title="Page not found" />} />
      </Route>
      <Route path="admin/login" element={<AuthPage mode="admin" />} />
      <Route path="admin/*" element={<Guard staff><Suspense fallback={<p className="p-10">Loading…</p>}><Admin /></Suspense></Guard>} />
    </Routes>
  )
}
