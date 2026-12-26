import { useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, Resize, Center, useGLTF } from '@react-three/drei'
import { Vector2, type Group } from 'three'
import type { ThreeEvent } from '@react-three/fiber'

const profile = [[0,-1.4],[.72,-1.4],[.8,-1.3],[.8,.75],[.72,.95],[.34,1.12],[.3,1.35],[0,1.35]].map(([x,y]) => new Vector2(x,y))

function Dropper() {
  return (
    <group>
      <mesh><latheGeometry args={[profile, 64]} /><meshPhysicalMaterial color="#b9813f" roughness={0.12} clearcoat={1} transparent opacity={0.88} /></mesh>
      <mesh position={[0,-.25,0]}><cylinderGeometry args={[.808,.808,1.15,64,1,true]} /><meshStandardMaterial color="#f4eee4" roughness={0.8} /></mesh>
      <mesh position={[0,1.5,0]}><cylinderGeometry args={[.42,.42,.36,48]} /><meshStandardMaterial color="#c9a86a" metalness={1} roughness={0.25} /></mesh>
      <mesh position={[0,1.92,0]}><capsuleGeometry args={[.22,.4,12,32]} /><meshStandardMaterial color="#29231f" roughness={0.55} /></mesh>
    </group>
  )
}
const Model = ({ url }: { url: string }) => <primitive object={useGLTF(url).scene} />

function Turn({ url, zoom }: { url?: string; zoom: number }) {
  const ref = useRef<Group>(null)
  const { gl } = useThree()
  const [hovered, setHovered] = useState(false)
  const [dragging, setDragging] = useState(false)
  const target = useRef({ x: 0, y: 0 })
  const last = useRef({ x: 0, y: 0, set: false })
  useFrame(({ camera }) => {
    const g = ref.current!
    camera.zoom = zoom; camera.updateProjectionMatrix()
    g.rotation.x += (target.current.x - g.rotation.x) * 0.22
    g.rotation.y += (target.current.y - g.rotation.y) * 0.22
  })
  const begin = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation()
    last.current = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY, set: true }
    setDragging(true)
    document.body.style.cursor = 'grabbing'
    gl.domElement.setPointerCapture?.(event.pointerId)
  }
  const move = (event: ThreeEvent<PointerEvent>) => {
    if (!dragging || !last.current.set) return
    event.stopPropagation()
    const dx = event.nativeEvent.clientX - last.current.x
    const dy = event.nativeEvent.clientY - last.current.y
    last.current.x = event.nativeEvent.clientX
    last.current.y = event.nativeEvent.clientY
    target.current.y += dx * 0.012
    target.current.x += dy * 0.008
  }
  const end = (event: ThreeEvent<PointerEvent>) => {
    if (!dragging) return
    event.stopPropagation()
    last.current.set = false
    setDragging(false)
    document.body.style.cursor = hovered ? 'grab' : ''
    if (gl.domElement.hasPointerCapture?.(event.pointerId)) gl.domElement.releasePointerCapture(event.pointerId)
  }
  return (
    <group
      ref={ref}
      onPointerEnter={(event) => { event.stopPropagation(); setHovered(true); if (!dragging) document.body.style.cursor = 'grab' }}
      onPointerLeave={() => { if (!dragging) { setHovered(false); document.body.style.cursor = '' } }}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      scale={hovered ? 1.015 : 1}
    >
      <Center>{url ? <Resize height scale={3.4}><Model url={url} /></Resize> : <Dropper />}</Center>
    </group>
  )
}

export default function Bottle({ url, zoom = 1 }: { url?: string; zoom?: number }) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [0, 0.3, 7], fov: 35 }}
      aria-label="Interactive 360-degree 3D GLOW FOREVER bottle"
      gl={{ antialias: true, alpha: true }}
      style={{ touchAction: 'none', cursor: 'grab' }}
      onCreated={({ gl }) => { gl.domElement.setAttribute('data-testid', 'interactive-product-viewer') }}
    >
      <ambientLight intensity={0.6} />
      <directionalLight position={[4, 5, 3]} intensity={1.6} />
      <Turn url={url} zoom={zoom} />
      <ContactShadows position={[0, -2, 0]} opacity={0.35} blur={2.5} scale={8} />
      <Environment resolution={128}>
        <Lightformer position={[-4, 1, 2]} scale={[2, 6, 1]} intensity={2} />
        <Lightformer position={[4, 2, 1]} scale={[1, 5, 1]} intensity={3} />
      </Environment>
    </Canvas>
  )
}
