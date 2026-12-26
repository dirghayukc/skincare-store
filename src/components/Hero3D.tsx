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
    <div className="h-[55vh] min-h-96 md:h-[75vh]">
      {ok ? <Safe fallback={still}><Suspense fallback={still}><Bottle url={model} zoom={zoom} /></Suspense></Safe> : still}
    </div>
  )
}
