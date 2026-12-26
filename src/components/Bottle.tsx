import { useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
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

function Turn({ url, still, zoom }: { url?: string; still: boolean; zoom: number }) {
  const ref = useRef<Group>(null)
  const spin = useRef(0)
  useFrame(({ pointer, camera }, dt) => {
    if (!still) spin.current += dt * 0.25
    const g = ref.current!
    camera.zoom = zoom; camera.updateProjectionMatrix()
    g.rotation.y = spin.current + pointer.x * 0.7 + window.scrollY * 0.004
    g.rotation.x = -pointer.y * 0.15
  })
  return <group ref={ref}><Center>{url ? <Resize height scale={3.4}><Model url={url} /></Resize> : <Dropper />}</Center></group>
}

export default function Bottle({ url, zoom = 1 }: { url?: string; zoom?: number }) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return (
    <Canvas dpr={[1, 1.75]} camera={{ position: [0, 0.3, 7], fov: 35 }} aria-label="3D product bottle">
      <ambientLight intensity={0.6} />
      <directionalLight position={[4, 5, 3]} intensity={1.6} />
      <Turn url={url} still={still} zoom={zoom} />
      <ContactShadows position={[0, -2, 0]} opacity={0.35} blur={2.5} scale={8} />
      <Environment resolution={128}>
        <Lightformer position={[-4, 1, 2]} scale={[2, 6, 1]} intensity={2} />
        <Lightformer position={[4, 2, 1]} scale={[1, 5, 1]} intensity={3} />
      </Environment>
    </Canvas>
  )
}
