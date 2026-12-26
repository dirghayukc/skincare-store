import { useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, Resize, Center, useGLTF } from '@react-three/drei'
import { Vector2, type Group } from 'three'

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
  const draggingRef = useRef(false)
  const target = useRef({ x: 0, y: 0 })
  const last = useRef({ x: 0, y: 0, set: false })
  const { camera } = useThree()
  useEffect(() => { camera.zoom = zoom; camera.updateProjectionMatrix() }, [camera, zoom])
  useFrame((_, dt) => {
    if (!ref.current) return
    if (!draggingRef.current) {
      target.current.y += Math.min(dt, 0.05) * 0.26
    }
    ref.current.rotation.y = target.current.y
    ref.current.rotation.x += (target.current.x - ref.current.rotation.x) * 0.22
  })
  useEffect(() => {
    if (ref.current) {
      ref.current.rotation.set(0, 0, 0)
      target.current = { x: 0, y: 0 }
    }
    const canvas = gl.domElement
    const begin = (event: PointerEvent) => {
      last.current = { x: event.clientX, y: event.clientY, set: true }
      draggingRef.current = true
      canvas.style.cursor = 'grabbing'
      canvas.setPointerCapture?.(event.pointerId)
    }
    const move = (event: PointerEvent) => {
      if (!draggingRef.current || !last.current.set) return
      const dx = event.clientX - last.current.x
      const dy = event.clientY - last.current.y
      last.current.x = event.clientX
      last.current.y = event.clientY
      target.current.y += dx * 0.012
      target.current.x += dy * 0.008
      if (ref.current) {
        ref.current.rotation.y = target.current.y
        ref.current.rotation.x = target.current.x
      }
    }
    const end = (event: PointerEvent) => {
      if (!draggingRef.current) return
      draggingRef.current = false
      last.current.set = false
      canvas.style.cursor = 'grab'
      if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
    }
    const enter = () => { if (!draggingRef.current) canvas.style.cursor = 'grab' }
    const leave = () => { if (!draggingRef.current) canvas.style.cursor = '' }
    canvas.style.touchAction = 'none'
    canvas.addEventListener('pointerdown', begin)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', end)
    canvas.addEventListener('pointercancel', end)
    canvas.addEventListener('pointerenter', enter)
    canvas.addEventListener('pointerleave', leave)
    return () => {
      canvas.removeEventListener('pointerdown', begin)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', end)
      canvas.removeEventListener('pointercancel', end)
      canvas.removeEventListener('pointerenter', enter)
      canvas.removeEventListener('pointerleave', leave)
    }
  }, [gl])
  return (
    <group ref={ref}>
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
      <mesh position={[0, -1.78, 0]} receiveShadow>
        <cylinderGeometry args={[1.72, 1.72, 0.055, 96]} />
        <meshStandardMaterial color="#E8DDC8" roughness={0.7} metalness={0.04} />
      </mesh>
      <ContactShadows position={[0, -2, 0]} opacity={0.35} blur={2.5} scale={8} />
      <Environment resolution={128}>
        <Lightformer position={[-4, 1, 2]} scale={[2, 6, 1]} intensity={2} />
        <Lightformer position={[4, 2, 1]} scale={[1, 5, 1]} intensity={3} />
      </Environment>
    </Canvas>
  )
}
