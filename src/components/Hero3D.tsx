import { Component, lazy, Suspense, useState, type ReactNode } from 'react'

const Bottle = lazy(() => import('./Bottle'))

class Safe extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}
const hasWebGL = () => { try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false } }

export default function Hero3D({ model, image, zoom }: { model?: string; image?: string; zoom?: number }) {
  const [ok] = useState(hasWebGL)
  const still = image
    ? <img src={image} alt="" className="h-full w-full object-cover" />
    : <div aria-hidden className="mx-auto mt-[15%] h-3/5 w-1/3 rounded-t-[3rem] bg-gold/40" />
  return (
    <div className="relative h-[55vh] min-h-96 md:h-[75vh]">
      {ok ? <Safe fallback={still}><Suspense fallback={still}><Bottle url={model} zoom={zoom} /></Suspense></Safe> : still}
      {ok && <p className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full border border-[#C6B27F]/40 bg-[#FBF9F6]/80 px-4 py-2 text-[10px] font-medium uppercase tracking-[0.22em] text-[#806A43] backdrop-blur">360° Rotating Display · Drag to rotate</p>}
    </div>
  )
}
