import { useEffect, useState, type ReactNode } from 'react'

export default function BrandLoader({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 2200)
    return () => window.clearTimeout(timer)
  }, [])

  if (!ready) return (
    <div className="gf-loader" role="status" aria-label="Loading GLOW FOREVER">
      <div className="gf-loader-halo" />
      <div className="gf-droplet-wrap">
        <div className="gf-droplet">
          <span className="gf-droplet-shine" />
        </div>
        <div className="gf-ripple gf-ripple-one" />
        <div className="gf-ripple gf-ripple-two" />
      </div>
      <div className="gf-loader-brand">
        <p className="gf-loader-name">GLOW FOREVER</p>
        <p className="gf-loader-tagline">BEAUTY THAT NEVER FADES</p>
      </div>
    </div>
  )
  return <>{children}</>
}
