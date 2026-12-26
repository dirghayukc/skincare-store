import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, Resize, Center, useGLTF } from '@react-three/drei'
import { BufferAttribute, BufferGeometry, CanvasTexture, SRGBColorSpace, Vector2, type Group } from 'three'

const profile = [[0,-1.4],[.72,-1.4],[.8,-1.3],[.8,.75],[.72,.95],[.34,1.12],[.3,1.35],[0,1.35]].map(([x,y]) => new Vector2(x,y))

function createCurvedLabelGeometry(radius = 0.817, height = 1.15, centerY = -0.25, span = Math.PI * 1.18) {
  const segments = 96
  const geometry = new BufferGeometry()
  const vertices: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let i = 0; i <= segments; i++) {
    const u = i / segments
    const theta = -span / 2 + u * span
    const x = Math.sin(theta) * radius
    const z = Math.cos(theta) * radius
    vertices.push(x, centerY - height / 2, z)
    vertices.push(x, centerY + height / 2, z)
    uvs.push(u, 0, u, 1)
  }
  for (let i = 0; i < segments; i++) {
    const a = i * 2
    indices.push(a, a + 1, a + 2)
    indices.push(a + 1, a + 3, a + 2)
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function Dropper() {
  const labelGeometry = useMemo(() => createCurvedLabelGeometry(), [])
  const labelTexture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 512
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fffdf7'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.textAlign = 'center'
    context.fillStyle = '#29231F'
    context.font = '700 84px Georgia'
    context.fillText('GLOW FOREVER', 512, 205)
    context.fillStyle = '#9A7A44'
    context.font = '500 34px Arial'
    context.fillText('BEAUTY THAT NEVER FADES', 512, 280)
    context.strokeStyle = '#C9A86A'
    context.lineWidth = 5
    context.beginPath()
    context.moveTo(270, 330)
    context.lineTo(754, 330)
    context.stroke()
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 8
    return texture
  }, [])
  useEffect(() => () => {
    labelTexture.dispose()
    labelGeometry.dispose()
  }, [labelTexture, labelGeometry])
  return (
    <group>
      <group name="AmberGlassBody"><mesh castShadow receiveShadow><latheGeometry args={[profile, 96]} /><meshPhysicalMaterial color="#a66f34" roughness={0.09} metalness={0.04} clearcoat={1} clearcoatRoughness={0.08} transmission={0.12} thickness={1.4} ior={1.45} transparent opacity={0.94} /></mesh></group>
      <group name="BottleLabel">
        <mesh geometry={labelGeometry} castShadow receiveShadow renderOrder={2}><meshPhysicalMaterial map={labelTexture} color="#fffdf7" roughness={0.52} clearcoat={0.08} side={2} polygonOffset polygonOffsetFactor={-4} /></mesh>
      </group>
      <group name="MetallicGoldCollar"><mesh position={[0,1.5,0]} castShadow><cylinderGeometry args={[.43,.43,.36,96]} /><meshPhysicalMaterial color="#c4a15f" roughness={0.16} metalness={1} clearcoat={0.8} /></mesh></group>
      <group name="BlackRubberDropper"><mesh position={[0,1.92,0]} castShadow><capsuleGeometry args={[.22,.42,16,64]} /><meshPhysicalMaterial color="#171514" roughness={0.44} clearcoat={0.18} /></mesh></group>
    </group>
  )
}
const Model = ({ url }: { url: string }) => <primitive object={useGLTF(url).scene} />

function Turn({ url, zoom }: { url?: string; zoom: number }) {
  const ref = useRef<Group>(null)
  const { gl } = useThree()
  const draggingRef = useRef(false)
  const rotationY = useRef(0)
  const last = useRef({ x: 0, y: 0, set: false })
  const { camera } = useThree()
  useEffect(() => { camera.zoom = zoom; camera.updateProjectionMatrix() }, [camera, zoom])
  useFrame((_, dt) => {
    if (!ref.current) return
    if (!draggingRef.current) {
      rotationY.current += Math.min(dt, 0.05) * 0.52
    }
    ref.current.rotation.set(0, rotationY.current, 0)
  })
  useEffect(() => {
    if (ref.current) {
      ref.current.rotation.set(0, 0, 0)
      rotationY.current = 0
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
      last.current.x = event.clientX
      last.current.y = event.clientY
      rotationY.current += dx * 0.012
      if (ref.current) {
        ref.current.rotation.set(0, rotationY.current, 0)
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
    <group ref={ref} name="BottleRoot">
      <Center>{url ? <Resize height scale={3.4}><Model url={url} /></Resize> : <Dropper />}</Center>
    </group>
  )
}

export default function Bottle({ url, zoom = 1 }: { url?: string; zoom?: number }) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      shadows
      camera={{ position: [0, 0.3, 7], fov: 35 }}
      aria-label="Interactive 360-degree 3D GLOW FOREVER bottle"
      gl={{ antialias: true, alpha: true }}
      style={{ touchAction: 'none', cursor: 'grab' }}
      onCreated={({ gl }) => { gl.domElement.setAttribute('data-testid', 'interactive-product-viewer') }}
    >
      <ambientLight intensity={0.72} />
      <directionalLight position={[4, 6, 5]} intensity={2.2} castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} />
      <directionalLight position={[-5, 3, 4]} intensity={0.85} />
      <Turn url={url} zoom={zoom} />
      <mesh position={[0, -1.78, 0]} receiveShadow>
        <cylinderGeometry args={[1.72, 1.72, 0.055, 96]} />
        <meshPhysicalMaterial color="#E8DDC8" roughness={0.54} clearcoat={0.2} />
      </mesh>
      <ContactShadows position={[0, -2, 0]} opacity={0.35} blur={2.5} scale={8} />
      <Environment resolution={128}>
        <Lightformer position={[-4, 1, 2]} scale={[2, 6, 1]} intensity={2} />
        <Lightformer position={[4, 2, 1]} scale={[1, 5, 1]} intensity={3} />
      </Environment>
    </Canvas>
  )
}
