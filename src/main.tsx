import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './context/Auth'
import App from './App'
import BrandLoader from './components/BrandLoader'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={new QueryClient()}><BrandLoader><BrowserRouter><AuthProvider><App /></AuthProvider></BrowserRouter></BrandLoader></QueryClientProvider></StrictMode>,
)
