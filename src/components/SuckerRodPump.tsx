import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { SharedState } from './PumpingUnit'
import type { PumpParams } from '../data/specs'
import { palette } from '../data/specs'

type Props = {
  params: PumpParams
  shared: SharedState
}

/**
 * 井下抽油泵剖面
 * 关键：柱塞位置由 shared.plungerY 给出，**抽油杆柱从悬绳器一直延伸到这里**，
 * 所以泵的剖面只是显示，柱塞的运动完全由地面运动学驱动。
 */
export default function SuckerRodPump({ params, shared }: Props) {
  // 整个泵组件位置：沿井口（wellheadX = -3.2）竖直方向
  const PUMP_X = shared.dpr ? -3.2 : -3.2
  const pumpX = -3.2
  const pumpTopY = 0.5
  const pumpBottomY = -5.5
  const pumpZ = 0

  // refs
  const plungerRef = useRef<THREE.Group>(null)
  const tvRef = useRef<THREE.Mesh>(null)   // 游动阀
  const svRef = useRef<THREE.Mesh>(null)   // 固定阀
  const tvSeatRef = useRef<THREE.Mesh>(null)
  const svSeatRef = useRef<THREE.Mesh>(null)
  const oilTopRef = useRef<THREE.Mesh>(null)
  const oilBottomRef = useRef<THREE.Mesh>(null)
  const oilTravelingRef = useRef<THREE.Mesh>(null)  // 游动阀流过的油
  const oilStandingFlowRef = useRef<THREE.Mesh>(null)  // 固定阀流入的油
  const particlesRef = useRef<THREE.Points>(null)
  const valveParticlesUpRef = useRef<THREE.Points>(null)
  const valveParticlesDownRef = useRef<THREE.Points>(null)

  // 油流粒子
  const particleGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const N = 80
    const arr = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      arr[i * 3] = pumpX
      arr[i * 3 + 1] = pumpBottomY + Math.random() * 6
      arr[i * 3 + 2] = pumpZ
    }
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    return g
  }, [])

  const tvParticlesGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const N = 20
    const arr = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      arr[i * 3] = pumpX
      arr[i * 3 + 1] = pumpTopY - 1
      arr[i * 3 + 2] = pumpZ
    }
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    return g
  }, [])

  const svParticlesGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const N = 20
    const arr = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      arr[i * 3] = pumpX
      arr[i * 3 + 1] = pumpBottomY + 1
      arr[i * 3 + 2] = pumpZ
    }
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    return g
  }, [])

  // 柱塞几何参数
  const plungerLen = 1.2

  useFrame((_, delta) => {
    // 柱塞位置（由地面运动学给出）—— 直接使用
    const plungerY = shared.plungerY
    if (plungerRef.current) {
      plungerRef.current.position.y = plungerY
    }

    const isUp = shared.isUpStroke

    // 游动阀（顶阀）：上冲程时关闭（贴在阀座上），下冲程时开启（远离阀座向下）
    if (tvRef.current && tvSeatRef.current) {
      const seatY = pumpTopY - 0.65
      const closedY = seatY + 0.18
      const openY = seatY - 0.4
      const t = isUp ? 0 : 1
      tvRef.current.position.y = THREE.MathUtils.lerp(closedY, openY, t)
      tvRef.current.scale.y = THREE.MathUtils.lerp(1, 1.4, t)
    }

    // 固定阀（底阀）：上冲程时关闭，下冲程时开启
    if (svRef.current && svSeatRef.current) {
      const seatY = pumpBottomY + 0.65
      const closedY = seatY - 0.18
      const openY = seatY + 0.4
      const t = isUp ? 0 : 1
      svRef.current.position.y = THREE.MathUtils.lerp(closedY, openY, t)
      svRef.current.scale.y = THREE.MathUtils.lerp(1, 1.4, t)
    }

    // 油柱动画
    // 1) 柱塞上方油（一直在，被举升到地面）
    if (oilTopRef.current) {
      const topOilTop = pumpTopY - 0.7
      const topOilBottom = plungerY + plungerLen / 2 + 0.05
      const cy = (topOilTop + topOilBottom) / 2
      const h = topOilTop - topOilBottom
      oilTopRef.current.position.y = cy
      oilTopRef.current.scale.y = Math.max(0.05, h) * 1.05
    }
    // 2) 柱塞下方油（仅下冲程期间，吸入的新油）
    if (oilBottomRef.current) {
      const botOilTop = plungerY - plungerLen / 2 - 0.05
      const botOilBottom = pumpBottomY + 0.7
      const cy = (botOilTop + botOilBottom) / 2
      const h = botOilTop - botOilBottom
      const v = isUp ? 0.0 : 1.0
      oilBottomRef.current.position.y = cy
      oilBottomRef.current.scale.y = Math.max(0.05, h) * v
      oilBottomRef.current.visible = v > 0
    }

    // 油流粒子动画
    // 总流：油从泵顶沿油管向上到地面
    if (particlesRef.current) {
      const positions = particlesRef.current.geometry.attributes.position as THREE.BufferAttribute
      const arr = positions.array as Float32Array
      const N = arr.length / 3
      const speed = isUp ? 0.3 : 0.0
      for (let i = 0; i < N; i++) {
        const i3 = i * 3
        arr[i3 + 1] += speed * delta
        if (arr[i3 + 1] > pumpTopY) {
          arr[i3 + 1] = pumpTopY - 1 - Math.random() * 2
        }
        arr[i3] = pumpX + (Math.sin(performance.now() * 0.001 + i) * 0.04)
        arr[i3 + 2] = pumpZ + (Math.cos(performance.now() * 0.001 + i) * 0.04)
      }
      positions.needsUpdate = true
    }

    // 游动阀处粒子（仅下冲程：油从柱塞上方流过游动阀到柱塞下方）
    if (valveParticlesUpRef.current) {
      const positions = valveParticlesUpRef.current.geometry.attributes.position as THREE.BufferAttribute
      const arr = positions.array as Float32Array
      const N = arr.length / 3
      // visible 控制
      ;(valveParticlesUpRef.current as any).__visible = !isUp
      const speed = isUp ? 0 : 0.4
      for (let i = 0; i < N; i++) {
        const i3 = i * 3
        arr[i3 + 1] -= speed * delta
        if (arr[i3 + 1] < plungerY - plungerLen / 2 - 0.5) {
          arr[i3 + 1] = pumpTopY - 0.7
        }
        arr[i3] = pumpX
        arr[i3 + 2] = pumpZ
      }
      positions.needsUpdate = true
    }

    // 固定阀处粒子（仅下冲程：地层油经固定阀被吸入）
    if (valveParticlesDownRef.current) {
      const positions = valveParticlesDownRef.current.geometry.attributes.position as THREE.BufferAttribute
      const arr = positions.array as Float32Array
      const N = arr.length / 3
      ;(valveParticlesDownRef.current as any).__visible = !isUp
      const speed = isUp ? 0 : 0.35
      for (let i = 0; i < N; i++) {
        const i3 = i * 3
        arr[i3 + 1] += speed * delta
        if (arr[i3 + 1] > pumpBottomY + 0.6) {
          arr[i3 + 1] = pumpBottomY - 0.5
        }
        arr[i3] = pumpX
        arr[i3 + 2] = pumpZ
      }
      positions.needsUpdate = true
    }
  })

  return (
    <group>
      {/* 地层示意（背景） */}
      <mesh position={[pumpX, -4, -2.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[8, 10]} />
        <meshStandardMaterial color={palette.formation} roughness={1} />
      </mesh>
      {/* 储油层标记 */}
      <mesh position={[pumpX, -5.2, -4]}>
        <boxGeometry args={[3, 0.1, 0.5]} />
        <meshStandardMaterial color={'#000'} />
      </mesh>
      <Html position={[pumpX + 1.5, -5.2, -3.5]} center>
        <div style={{ color: '#a89c7e', fontSize: 11, padding: 2 }}>储油层</div>
      </Html>

      {/* 标题 */}
      <Html position={[pumpX, 1.0, 0]} center>
        <div style={{
          color: '#ffce3a', fontSize: 13, fontWeight: 600, padding: '2px 8px',
          background: 'rgba(20,30,50,0.7)', borderRadius: 4, whiteSpace: 'nowrap'
        }}>井下抽油泵 · 剖面</div>
      </Html>

      {/* 套管（透明外筒） */}
      <mesh position={[pumpX, (pumpTopY + pumpBottomY) / 2, pumpZ]} castShadow>
        <cylinderGeometry args={[0.35, 0.35, pumpTopY - pumpBottomY, 24, 1, true]} />
        <meshStandardMaterial color={palette.steelDark} metalness={0.7} roughness={0.4}
                              side={THREE.DoubleSide} transparent opacity={0.35} />
      </mesh>
      <mesh position={[pumpX, pumpTopY, pumpZ]} castShadow>
        <cylinderGeometry args={[0.36, 0.36, 0.08, 24]} />
        <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
      </mesh>

      {/* 油管（细管，泵入口） */}
      <mesh position={[pumpX, pumpTopY + 1, pumpZ]} castShadow>
        <cylinderGeometry args={[0.18, 0.18, 2.0, 16]} />
        <meshStandardMaterial color={palette.steel} metalness={0.7} roughness={0.4} />
      </mesh>

      {/* 泵筒（半剖） */}
      <mesh position={[pumpX, (pumpTopY + pumpBottomY) / 2, pumpZ]}>
        <cylinderGeometry args={[0.28, 0.28, pumpTopY - pumpBottomY - 0.4, 24, 1, true]} />
        <meshStandardMaterial color={palette.steel} metalness={0.85} roughness={0.2}
                              side={THREE.DoubleSide} transparent opacity={0.25} />
      </mesh>
      {/* 泵筒内壁刻度线（每 0.5m 一条） */}
      {Array.from({ length: 12 }).map((_, i) => {
        const y = pumpBottomY + 0.5 + i * 0.5
        return (
          <mesh key={`tick-${i}`} position={[pumpX + 0.28, y, pumpZ]} rotation={[0, 0, 0]}>
            <boxGeometry args={[0.04, 0.01, 0.2]} />
            <meshStandardMaterial color={palette.steelDark} />
          </mesh>
        )
      })}

      {/* 总油流粒子（油管内向上） */}
      <points ref={particlesRef} geometry={particleGeo}>
        <pointsMaterial color={palette.oilBright} size={0.13} transparent opacity={0.85} sizeAttenuation />
      </points>

      {/* 游动阀处粒子 */}
      <points ref={valveParticlesUpRef} geometry={tvParticlesGeo}>
        <pointsMaterial color={'#ff7700'} size={0.12} transparent opacity={0.9} sizeAttenuation />
      </points>

      {/* 固定阀处粒子 */}
      <points ref={valveParticlesDownRef} geometry={svParticlesGeo}>
        <pointsMaterial color={'#ffaa44'} size={0.12} transparent opacity={0.9} sizeAttenuation />
      </points>

      {/* 柱塞 */}
      <group ref={plungerRef} position={[pumpX, 0, pumpZ]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.27, 0.27, plungerLen, 24]} />
          <meshStandardMaterial color={palette.steel} metalness={0.85} roughness={0.2} />
        </mesh>
        {/* 上下密封圈 */}
        <mesh position={[0, plungerLen / 2 - 0.05, 0]} castShadow>
          <cylinderGeometry args={[0.285, 0.285, 0.06, 24]} />
          <meshStandardMaterial color={palette.rustDark} />
        </mesh>
        <mesh position={[0, -plungerLen / 2 + 0.05, 0]} castShadow>
          <cylinderGeometry args={[0.285, 0.285, 0.06, 24]} />
          <meshStandardMaterial color={palette.rustDark} />
        </mesh>
        {/* 抽油杆接续（向上延伸到地面） */}
        <mesh position={[0, plungerLen / 2 + 1, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.06, 2.0, 8]} />
          <meshStandardMaterial color={palette.rod} metalness={0.7} roughness={0.4} />
        </mesh>
      </group>

      {/* 游动阀 (顶阀) - 球阀 */}
      <mesh ref={tvRef} position={[pumpX, pumpTopY - 0.5, pumpZ]} castShadow>
        <sphereGeometry args={[0.16, 16, 12]} />
        <meshStandardMaterial color={palette.highlight} metalness={0.6} roughness={0.3}
                              emissive={'#5a3a00'} emissiveIntensity={0.3} />
      </mesh>
      <mesh ref={tvSeatRef} position={[pumpX, pumpTopY - 0.65, pumpZ]} castShadow>
        <cylinderGeometry args={[0.22, 0.22, 0.15, 16]} />
        <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
      </mesh>

      {/* 固定阀 (底阀) - 球阀 */}
      <mesh ref={svRef} position={[pumpX, pumpBottomY + 0.5, pumpZ]} castShadow>
        <sphereGeometry args={[0.16, 16, 12]} />
        <meshStandardMaterial color={palette.highlight} metalness={0.6} roughness={0.3}
                              emissive={'#5a3a00'} emissiveIntensity={0.3} />
      </mesh>
      <mesh ref={svSeatRef} position={[pumpX, pumpBottomY + 0.65, pumpZ]} castShadow>
        <cylinderGeometry args={[0.22, 0.22, 0.15, 16]} />
        <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
      </mesh>

      {/* 油柱（柱塞上方 - 已举升的油） */}
      <mesh ref={oilTopRef} position={[pumpX, 0, pumpZ]}>
        <cylinderGeometry args={[0.22, 0.22, 1, 16]} />
        <meshStandardMaterial color={palette.oilBright} transparent opacity={0.6} />
      </mesh>
      {/* 油柱（柱塞下方 - 下冲程吸入） */}
      <mesh ref={oilBottomRef} position={[pumpX, 0, pumpZ]}>
        <cylinderGeometry args={[0.22, 0.22, 1, 16]} />
        <meshStandardMaterial color={palette.oil} transparent opacity={0.7} />
      </mesh>

      {/* 标签 */}
      <Html position={[pumpX + 0.7, 0, 0]} center>
        <div style={{ color: '#9ec5ff', fontSize: 11, padding: 2 }}>柱塞</div>
      </Html>
      <Html position={[pumpX + 0.7, pumpTopY - 0.5, 0]} center>
        <div style={{ color: '#ffce3a', fontSize: 10, padding: 2 }}>游动阀 (顶阀)</div>
      </Html>
      <Html position={[pumpX + 0.7, pumpBottomY + 0.5, 0]} center>
        <div style={{ color: '#ffce3a', fontSize: 10, padding: 2 }}>固定阀 (底阀)</div>
      </Html>
      <Html position={[pumpX - 0.6, (pumpTopY + pumpBottomY) / 2, 0.6]} center>
        <div style={{ color: '#a0c0e0', fontSize: 11, padding: 2 }}>泵筒</div>
      </Html>
    </group>
  )
}
