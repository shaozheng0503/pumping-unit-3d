import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { kinematics, spmToOmega, type Geometry, type MechanismParams } from '../kinematics'
import type { PumpParams } from '../data/specs'
import { palette } from '../data/specs'

type Props = {
  params: PumpParams
  phaseRef: { value: number }
  sharedState: SharedState
  onHover: (name: string | null) => void
}

export type SharedState = {
  theta: number
  phi: number
  horseHeadX: number
  horseHeadY: number
  polishedRodX: number
  polishedRodY: number
  bridleAngle: number
  plungerY: number
  polishedRodV: number
  isUpStroke: boolean
  dpr: number
  pumpTopY: number
  pumpBottomY: number
}

const PIVOT_Y = 7.0
const CRANK_CENTER_Y = 2.8
const WELLHEAD_X = -3.2   // 井口在 -X（驴头方向）
const WELLHEAD_Y = 0.0
const HORSE_ARC_R = 0.8
const BRIDLE_LEN = 1.7
const PUMP_TOP_Y = 0.5
const PUMP_BOTTOM_Y = -5.5
const PUMP_X = WELLHEAD_X      // 泵沿井口竖直方向
const PUMP_Z = 0

export const DEFAULT_GEO: Geometry = {
  pivotY: PIVOT_Y,
  crankCenterY: CRANK_CENTER_Y,
  wellheadX: WELLHEAD_X,
  wellheadY: WELLHEAD_Y,
  horseArcRadius: HORSE_ARC_R,
  bridleLength: BRIDLE_LEN,
  pumpTopY: PUMP_TOP_Y,
  pumpBottomY: PUMP_BOTTOM_Y,
  rodStringLength: 60,
  plungerLength: 1.2,
}

export default function PumpingUnit({ params, phaseRef, sharedState, onHover }: Props) {
  // 各个 ref
  const crankRef = useRef<THREE.Group>(null)
  const pitmanRef = useRef<THREE.Group>(null)
  const beamRef = useRef<THREE.Group>(null)
  const horseHeadRef = useRef<THREE.Group>(null)
  const bridleRef = useRef<THREE.Group>(null)
  const polishedRodRef = useRef<THREE.Group>(null)
  const rodStringRef = useRef<THREE.Group>(null)
  const wellheadAssemblyRef = useRef<THREE.Group>(null)
  const beltWheelRef = useRef<THREE.Mesh>(null)
  const motorWheelRef = useRef<THREE.Mesh>(null)

  // 几何/机构参数
  const geo = useMemo<Geometry>(() => ({
    ...DEFAULT_GEO,
    rodStringLength: 60,                          // 抽油杆柱总长
    plungerLength: 1.2,
  }), [])

  // 鼠标移动时给 Camera 一点视差感（可选）
  useFrame((_, delta) => {
    // 1) 累加相位
    if (params.running) {
      const omega = spmToOmega(params.strokesPerMin)
      phaseRef.value += omega * delta
      // 模 2π 防止浮点漂移
      if (phaseRef.value > Math.PI * 2) phaseRef.value -= Math.PI * 2
      if (phaseRef.value < -Math.PI * 2) phaseRef.value += Math.PI * 2
    }

    // 2) 解运动学
    const mech: MechanismParams = {
      crankRadius: params.crankRadius,
      pitmanLength: params.pitmanLength,
      rearArm: params.rearArm,
      horseHeadArm: params.horseHeadArm,
    }
    const k = kinematics(phaseRef.value, sharedState.phi, mech, geo)
    const omega = spmToOmega(params.strokesPerMin)
    const v = k.polishedRodV * omega  // m/s

    // 3) 共享状态写回（供井下组件读）
    sharedState.theta = phaseRef.value
    sharedState.phi = k.beamAngle
    sharedState.horseHeadX = k.horseHeadX
    sharedState.horseHeadY = k.horseHeadY
    sharedState.polishedRodX = k.polishedRodX
    sharedState.polishedRodY = k.polishedRodY
    sharedState.bridleAngle = k.bridleAngle
    sharedState.plungerY = k.plungerY
    sharedState.polishedRodV = v
    sharedState.isUpStroke = v > 0

    // 4) 渲染：曲柄旋转
    if (crankRef.current) {
      crankRef.current.rotation.x = -k.crankAngle
    }

    // 5) 后连杆：连接曲柄销（世界坐标）与游梁尾端（世界坐标）
    //    曲柄中心在 (rearArm, crankCenterY, 0)
    const pinX = mech.rearArm
    const pinY = CRANK_CENTER_Y + mech.crankRadius * Math.cos(k.crankAngle)
    const pinZ = mech.crankRadius * Math.sin(k.crankAngle)
    const pinWorld = new THREE.Vector3(pinX, pinY, pinZ)
    // 游梁尾端
    const tailX = mech.rearArm
    const tailY = PIVOT_Y + mech.rearArm * Math.sin(k.beamAngle)
    const tailZ = 0
    const tailWorld = new THREE.Vector3(tailX, tailY, tailZ)

    if (pitmanRef.current) {
      const mid = pinWorld.clone().add(tailWorld).multiplyScalar(0.5)
      pitmanRef.current.position.copy(mid)
      const dir = tailWorld.clone().sub(pinWorld)
      const len = dir.length()
      const up = new THREE.Vector3(0, 1, 0)
      pitmanRef.current.quaternion.setFromUnitVectors(up, dir.clone().normalize())
      pitmanRef.current.scale.set(1, len / mech.pitmanLength, 1)
    }

    // 6) 游梁整体绕中支点摆动
    if (beamRef.current) {
      beamRef.current.position.set(0, PIVOT_Y, 0)
      // 游梁沿 -X 方向；摆角 φ 绕 +X 轴（右手系，正 φ 让 y 增加）
      beamRef.current.rotation.z = -k.beamAngle   // 注意轴向
    }

    // 7) 驴头（已经包含在 beamRef 局部坐标系里跟着摆动）
    if (horseHeadRef.current) {
      // 在游梁的局部坐标里，驴头在 -X 方向 horseHeadArm 处
      horseHeadRef.current.position.set(-mech.horseHeadArm, 0, 0.3)
    }

    // 8) 悬绳器（光杆夹头 / polished rod clamp）—— 严格在井口竖直方向
    if (polishedRodRef.current) {
      polishedRodRef.current.position.set(k.polishedRodX, k.polishedRodY, 0)
    }

    // 9) 抽油杆柱：从悬绳器沿 -Y 延伸（刚体，长度固定 60m 示意）
    if (rodStringRef.current) {
      rodStringRef.current.position.set(k.polishedRodX, k.polishedRodY - 30, 0)
    }

    // 10) 悬绳：连接驴头切点到光杆夹头
    if (bridleRef.current) {
      // 切点世界坐标
      const tWorldX = k.horseHeadX
      const tWorldY = k.horseHeadY - HORSE_ARC_R
      const tWorldZ = 0
      // 光杆夹头世界坐标
      const pWorldX = k.polishedRodX
      const pWorldY = k.polishedRodY
      const pWorldZ = 0
      // 悬绳中心点 = 两者中点
      const mid = new THREE.Vector3((tWorldX + pWorldX) / 2, (tWorldY + pWorldY) / 2, (tWorldZ + pWorldZ) / 2)
      bridleRef.current.position.copy(mid)
      const dir = new THREE.Vector3(pWorldX - tWorldX, pWorldY - tWorldY, pWorldZ - tWorldZ)
      const len = dir.length()
      // 我们悬绳的"几何"是沿 Y 轴的 cylinder，所以用 X 方向旋转对齐
      // 旋转顺序：先绕 Z 转到 X-Y 平面（设 dir.z=0），再绕 Y 旋转到目标方向
      // 简化：直接用 lookAt 或 setFromUnitVectors(Y, dir.normalize())
      const up = new THREE.Vector3(0, 1, 0)
      bridleRef.current.quaternion.setFromUnitVectors(up, dir.clone().normalize())
      bridleRef.current.scale.set(1, len / BRIDLE_LEN, 1)
    }

    // 11) 皮带轮/电机轮转动（不同速比）
    if (beltWheelRef.current) {
      // 减速箱皮带轮 = 曲柄同速
      beltWheelRef.current.rotation.z = k.crankAngle
    }
    if (motorWheelRef.current) {
      // 电机轮 = 曲柄的 4 倍速（典型减速比）
      motorWheelRef.current.rotation.z = k.crankAngle * 4
    }
  })

  return (
    <group>
      {/* 地面底座（中支点下方） */}
      <mesh position={[0, 0.4, 0]} castShadow receiveShadow
            onPointerOver={(e) => { e.stopPropagation(); onHover('foundation') }} onPointerOut={() => onHover(null)}>
        <boxGeometry args={[3.5, 0.8, 5]} />
        <meshStandardMaterial color={palette.concrete} roughness={0.9} />
      </mesh>
      {/* 后端底座（曲柄/电机） */}
      <mesh position={[mech_rearArmX(), 0.4, 0]} castShadow receiveShadow
            onPointerOver={(e) => { e.stopPropagation(); onHover('foundation') }} onPointerOut={() => onHover(null)}>
        <boxGeometry args={[5, 0.8, 5]} />
        <meshStandardMaterial color={palette.concrete} roughness={0.9} />
      </mesh>
      {/* 井口基座 */}
      <mesh position={[WELLHEAD_X, 0.2, 0]} castShadow receiveShadow
            onPointerOver={(e) => { e.stopPropagation(); onHover('casing') }} onPointerOut={() => onHover(null)}>
        <boxGeometry args={[1.4, 0.4, 1.4]} />
        <meshStandardMaterial color={palette.steelDark} roughness={0.6} metalness={0.5} />
      </mesh>

      <WellheadAssembly position={[WELLHEAD_X, 0, 0]} onHover={onHover} />

      <SamsonPost onHover={onHover} />

      {/* 减速箱 + 电机（后端） */}
      <GearboxAndMotor
        onHover={onHover}
        beltWheelRef={beltWheelRef}
        motorWheelRef={motorWheelRef}
      />

      {/* 曲柄（绕 X 轴旋转） */}
      <group ref={crankRef} position={[mech_rearArmX(), CRANK_CENTER_Y, 0]}>
        <CrankArms crankRadius={params.crankRadius} onHover={onHover} />
      </group>

      {/* 后连杆 */}
      <group ref={pitmanRef}>
        <mesh castShadow
              onPointerOver={(e) => { e.stopPropagation(); onHover('pitman') }} onPointerOut={() => onHover(null)}>
          <boxGeometry args={[0.25, 1, 0.25]} />
          <meshStandardMaterial color={palette.beam} metalness={0.5} roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.45, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.16, 0.16, 16]} />
          <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, -0.45, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.16, 0.16, 16]} />
          <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
        </mesh>
      </group>

      {/* 游梁 */}
      <group ref={beamRef}>
        <Beam onHover={onHover} horseHeadRef={horseHeadRef} />
      </group>

      {/* 悬绳：动态定位 */}
      <group ref={bridleRef}>
        <CableLine />
      </group>

      {/* 悬绳器（光杆夹头 + polished rod 顶部段） */}
      <group ref={polishedRodRef}>
        <mesh position={[-0.32, 0.35, 0]} castShadow>
          <cylinderGeometry args={[0.03, 0.03, 0.9, 8]} />
          <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0.32, 0.35, 0]} castShadow>
          <cylinderGeometry args={[0.03, 0.03, 0.9, 8]} />
          <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0]} castShadow
              onPointerOver={(e) => { e.stopPropagation(); onHover('bridle') }} onPointerOut={() => onHover(null)}>
          <boxGeometry args={[0.95, 0.22, 0.32]} />
          <meshStandardMaterial color={palette.steelDark} metalness={0.7} roughness={0.4} />
        </mesh>
        <mesh position={[0, -0.4, 0]} castShadow>
          <cylinderGeometry args={[0.1, 0.1, 0.7, 16]} />
          <meshStandardMaterial color={palette.steel} metalness={0.85} roughness={0.2} />
        </mesh>
      </group>

      {/* 抽油杆柱：60m 长度，固定在 y 从 polishedRodY 到 polishedRodY-60 */}
      <group ref={rodStringRef}>
        <SuckerRodString onHover={onHover} />
      </group>

      {/* 油管 / 套管：穿过地面到地下泵 */}
      <CasingAndTubing wellheadX={WELLHEAD_X} onHover={onHover} />
    </group>
  )
}

function mech_rearArmX(): number {
  // PumpingUnit 内部使用 default rearArm 即可；如要响应 params.rearArm 也行
  // 这里固定 rearArm=3（和 default 一致）
  return 3.0
}

// === 子组件 ===

function Beam({ onHover, horseHeadRef }: { onHover: (n: string | null) => void; horseHeadRef: React.RefObject<THREE.Group> }) {
  return (
    <group>
      {/* 主梁：box 沿 X 轴，长 9m，居中在 (0,0,0) */}
      <mesh position={[0, 0, 0]} castShadow
            onPointerOver={(e) => { e.stopPropagation(); onHover('beam') }} onPointerOut={() => onHover(null)}>
        <boxGeometry args={[9.0, 0.6, 0.5]} />
        <meshStandardMaterial color={palette.beam} metalness={0.4} roughness={0.5} />
      </mesh>
      {/* 加强筋 */}
      <mesh position={[0, 0.32, 0]} castShadow>
        <boxGeometry args={[8.6, 0.1, 0.55]} />
        <meshStandardMaterial color={palette.beamDark} metalness={0.4} roughness={0.5} />
      </mesh>
      {/* 中央轴承（游梁中支点） */}
      <mesh position={[0, -0.15, 0]} rotation={[0, 0, Math.PI / 2]} castShadow
            onPointerOver={(e) => { e.stopPropagation(); onHover('walkingBeamBearing') }} onPointerOut={() => onHover(null)}>
        <cylinderGeometry args={[0.4, 0.4, 0.6, 24]} />
        <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
      </mesh>
      {/* 4 个骑马螺栓（中央轴承顶部） */}
      {[-0.25, 0.25].map((x) =>
        [-0.35, 0.35].map((z) => (
          <mesh key={`bolt-${x}-${z}`} position={[x, 0.05, z]} castShadow>
            <cylinderGeometry args={[0.06, 0.06, 0.15, 8]} />
            <meshStandardMaterial color={palette.steelDark} metalness={0.85} roughness={0.25} />
          </mesh>
        ))
      )}

      {/* 驴头 */}
      <group ref={horseHeadRef ?? undefined}>
        <HorseHead onHover={onHover} />
      </group>

      {/* 游梁尾端轴承座（后端，连接连杆） */}
      <mesh position={[3.0, 0, 0]} castShadow
            onPointerOver={(e) => { e.stopPropagation(); onHover('beam') }} onPointerOut={() => onHover(null)}>
        <boxGeometry args={[0.5, 0.5, 0.7]} />
        <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  )
}

function HorseHead({ onHover }: { onHover: (n: string | null) => void }) {
  return (
    <group>
      {/* 驴头弧面（半圆环） */}
      <mesh rotation={[0, 0, -Math.PI / 2]} position={[0.2, 0, 0]} castShadow
            onPointerOver={(e) => { e.stopPropagation(); onHover('horseHead') }} onPointerOut={() => onHover(null)}>
        <torusGeometry args={[0.7, 0.14, 16, 32, Math.PI]} />
        <meshStandardMaterial color={palette.rust} metalness={0.5} roughness={0.5} />
      </mesh>
      {/* 驴头中心圆盘 */}
      <mesh position={[0.05, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.5, 0.5, 0.3, 16]} />
        <meshStandardMaterial color={palette.rust} metalness={0.5} roughness={0.5} />
      </mesh>
      {/* 驴头连接件（与游梁的螺栓） */}
      <mesh position={[0.5, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.12, 0.12, 0.4, 12]} />
        <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  )
}

function CableLine() {
  return (
    <mesh castShadow>
      <cylinderGeometry args={[0.025, 0.025, 1, 8]} />
      <meshStandardMaterial color={palette.steelDark} metalness={0.85} roughness={0.3} />
    </mesh>
  )
}

function SuckerRodString({ onHover }: { onHover: (n: string | null) => void }) {
  // 抽油杆柱：从 y=30 到 y=-30，长 60m（用 60 段）
  // 父 group 在 (polishedRodX, polishedRodY - 30, 0)
  return (
    <group>
      {Array.from({ length: 60 }).map((_, i) => (
        <group key={i}>
          <mesh position={[0, 30 - i - 0.5, 0]} castShadow
                onPointerOver={(e) => { e.stopPropagation(); onHover('rodString') }} onPointerOut={() => onHover(null)}>
            <cylinderGeometry args={[0.06, 0.06, 1.0, 8]} />
            <meshStandardMaterial color={palette.rod} metalness={0.7} roughness={0.4} />
          </mesh>
          {/* 接箍（每段之间） */}
          <mesh position={[0, 30 - i, 0]} castShadow>
            <cylinderGeometry args={[0.08, 0.08, 0.12, 12]} />
            <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function CasingAndTubing({ wellheadX, onHover }: { wellheadX: number; onHover: (n: string | null) => void }) {
  // 油管（细）：井口 → 泵顶，长 50m
  // 套管（粗）：地表 → 1000m（仅顶部 50m 可见）
  return (
    <group>
      {/* 油管 */}
      <mesh position={[wellheadX, -25, 0]} castShadow
            onPointerOver={(e) => { e.stopPropagation(); onHover('casing') }} onPointerOut={() => onHover(null)}>
        <cylinderGeometry args={[0.12, 0.12, 50, 16, 1, true]} />
        <meshStandardMaterial color={palette.steel} metalness={0.6} roughness={0.5} side={THREE.DoubleSide} transparent opacity={0.45} />
      </mesh>
      {/* 套管（更粗） */}
      <mesh position={[wellheadX, -25, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.18, 50, 16, 1, true]} />
        <meshStandardMaterial color={palette.steelDark} metalness={0.5} roughness={0.6} side={THREE.DoubleSide} transparent opacity={0.3} />
      </mesh>
    </group>
  )
}

function SamsonPost({ onHover }: { onHover: (n: string | null) => void }) {
  const postColor = palette.steel
  return (
    <group>
      {/* 前腿 */}
      <mesh position={[-0.7, 3.5, 0.7]} rotation={[0, 0, 0.06]} castShadow
            onPointerOver={(e) => { e.stopPropagation(); onHover('samsonPost') }} onPointerOut={() => onHover(null)}>
        <boxGeometry args={[0.35, 7, 0.35]} />
        <meshStandardMaterial color={postColor} metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[-0.7, 3.5, -0.7]} rotation={[0, 0, 0.06]} castShadow>
        <boxGeometry args={[0.35, 7, 0.35]} />
        <meshStandardMaterial color={postColor} metalness={0.5} roughness={0.5} />
      </mesh>
      {/* 顶部横梁 */}
      <mesh position={[-0.7, 6.95, 0]} castShadow>
        <boxGeometry args={[0.5, 0.3, 1.8]} />
        <meshStandardMaterial color={postColor} metalness={0.5} roughness={0.5} />
      </mesh>
      {/* 中央轴承座（与游梁搭接） */}
      <mesh position={[-0.55, 6.85, 0]} castShadow>
        <boxGeometry args={[0.4, 0.25, 1.4]} />
        <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
      </mesh>
      {/* 斜撑（前） */}
      <mesh position={[-2.2, 3.3, 0.7]} rotation={[0, 0, -0.65]} castShadow>
        <boxGeometry args={[0.18, 7.5, 0.18]} />
        <meshStandardMaterial color={postColor} metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[-2.2, 3.3, -0.7]} rotation={[0, 0, -0.65]} castShadow>
        <boxGeometry args={[0.18, 7.5, 0.18]} />
        <meshStandardMaterial color={postColor} metalness={0.5} roughness={0.5} />
      </mesh>
      {/* 斜撑（后） */}
      <mesh position={[1.0, 3.3, 0.7]} rotation={[0, 0, 0.55]} castShadow>
        <boxGeometry args={[0.18, 7.5, 0.18]} />
        <meshStandardMaterial color={postColor} metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[1.0, 3.3, -0.7]} rotation={[0, 0, 0.55]} castShadow>
        <boxGeometry args={[0.18, 7.5, 0.18]} />
        <meshStandardMaterial color={postColor} metalness={0.5} roughness={0.5} />
      </mesh>
    </group>
  )
}

function CrankArms({ crankRadius, onHover }: { crankRadius: number; onHover: (n: string | null) => void }) {
  return (
    <group>
      {/* 曲柄轴（沿 X 轴） */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.18, 0.18, 2.6, 24]} />
        <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
      </mesh>
      {/* 曲柄臂（两片，前后 Z 方向） */}
      <mesh position={[0, 0, 0.7]} castShadow
            onPointerOver={(e) => { e.stopPropagation(); onHover('crank') }} onPointerOut={() => onHover(null)}>
        <boxGeometry args={[0.5, crankRadius * 2 + 0.4, 0.28]} />
        <meshStandardMaterial color={palette.beam} metalness={0.5} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0, -0.7]} castShadow>
        <boxGeometry args={[0.5, crankRadius * 2 + 0.4, 0.28]} />
        <meshStandardMaterial color={palette.beam} metalness={0.5} roughness={0.45} />
      </mesh>
      {/* 配重块（曲柄销对面） */}
      <mesh position={[0, -crankRadius - 0.35, 0]} castShadow>
        <boxGeometry args={[0.6, 0.7, 1.6]} />
        <meshStandardMaterial color={palette.rust} metalness={0.4} roughness={0.7} />
      </mesh>
      {/* 配重螺栓（4 颗） */}
      {[-0.5, 0.5].map((x) =>
        [-0.2, 0.2].map((z) => (
          <mesh key={`cb-${x}-${z}`} position={[x, -crankRadius - 0.35, z]} castShadow>
            <cylinderGeometry args={[0.05, 0.05, 0.75, 8]} />
            <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
          </mesh>
        ))
      )}
      {/* 曲柄销 */}
      <mesh position={[0, crankRadius, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.09, 0.09, 1.6, 16]} />
        <meshStandardMaterial color={palette.steel} metalness={0.85} roughness={0.2} />
      </mesh>
    </group>
  )
}

function GearboxAndMotor({ onHover, beltWheelRef, motorWheelRef }: {
  onHover: (n: string | null) => void,
  beltWheelRef: React.RefObject<THREE.Mesh>,
  motorWheelRef: React.RefObject<THREE.Mesh>,
}) {
  return (
    <group position={[3.0, 0, 0]}>
      {/* 减速箱基座 */}
      <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.4, 0.8, 3.4]} />
        <meshStandardMaterial color={palette.concrete} roughness={0.9} />
      </mesh>
      {/* 减速箱主体 */}
      <group position={[0, 1.6, 0]}
             onPointerOver={(e) => { e.stopPropagation(); onHover('gearBox') }} onPointerOut={() => onHover(null)}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[2.0, 1.4, 2.4]} />
          <meshStandardMaterial color={palette.motor} metalness={0.6} roughness={0.4} />
        </mesh>
        {/* 减速箱散热筋 */}
        {Array.from({ length: 6 }).map((_, i) => (
          <mesh key={i} position={[-0.95 + i * 0.0, 0, 1.22]} castShadow>
            <boxGeometry args={[0.05, 1.3, 0.05]} />
            <meshStandardMaterial color={palette.steelDark} metalness={0.7} roughness={0.4} />
          </mesh>
        ))}
        {/* 皮带轮（与曲柄同轴，外露在 +X 端） */}
        <mesh ref={beltWheelRef} position={[1.3, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.7, 0.7, 0.3, 32]} />
          <meshStandardMaterial color={palette.steel} metalness={0.85} roughness={0.25} />
        </mesh>
        <mesh position={[1.3, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.22, 0.22, 0.34, 16]} />
          <meshStandardMaterial color={palette.steelDark} metalness={0.85} roughness={0.3} />
        </mesh>
        {/* 输入轴（电机侧） */}
        <mesh position={[-1.0, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.12, 0.12, 0.4, 16]} />
          <meshStandardMaterial color={palette.steelDark} metalness={0.85} roughness={0.3} />
        </mesh>
        {/* 窥视孔/油位计 */}
        <mesh position={[0.7, 0.3, 1.22]} castShadow>
          <circleGeometry args={[0.12, 16]} />
          <meshStandardMaterial color={palette.steelDark} metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0.7, -0.2, 1.22]} castShadow>
          <circleGeometry args={[0.12, 16]} />
          <meshStandardMaterial color={palette.steelDark} metalness={0.9} roughness={0.2} />
        </mesh>
        {/* 铭牌 */}
        <mesh position={[-0.4, 0.7, 1.21]} castShadow>
          <boxGeometry args={[0.6, 0.25, 0.02]} />
          <meshStandardMaterial color={'#222'} />
        </mesh>
      </group>

      {/* 电机（左侧 -X 方向） */}
      <group position={[-2.2, 1.4, 0]}
             onPointerOver={(e) => { e.stopPropagation(); onHover('motor') }} onPointerOut={() => onHover(null)}>
        <mesh castShadow>
          <cylinderGeometry args={[0.55, 0.55, 1.4, 24]} />
          <meshStandardMaterial color={palette.rustDark} metalness={0.5} roughness={0.5} />
        </mesh>
        {/* 端盖 */}
        <mesh position={[0, 0.75, 0]} castShadow>
          <cylinderGeometry args={[0.4, 0.55, 0.2, 24]} />
          <meshStandardMaterial color={palette.steelDark} metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, -0.75, 0]} castShadow>
          <cylinderGeometry args={[0.55, 0.4, 0.2, 24]} />
          <meshStandardMaterial color={palette.steelDark} metalness={0.7} roughness={0.3} />
        </mesh>
        {/* 散热片 */}
        {Array.from({ length: 12 }).map((_, i) => {
          const ang = (i / 12) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(ang) * 0.6, 0, Math.sin(ang) * 0.6]} rotation={[ang, 0, 0]} castShadow>
              <boxGeometry args={[0.05, 1.3, 0.08]} />
              <meshStandardMaterial color={palette.rustDark} metalness={0.5} roughness={0.6} />
            </mesh>
          )
        })}
        {/* 电机轴上的轮（与皮带轮用皮带相连） */}
        <mesh ref={motorWheelRef} position={[0.75, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.28, 0.28, 0.18, 16]} />
          <meshStandardMaterial color={palette.steel} metalness={0.85} roughness={0.25} />
        </mesh>
        {/* 电机接线盒 */}
        <mesh position={[0, 0.95, 0]} castShadow>
          <boxGeometry args={[0.4, 0.2, 0.4]} />
          <meshStandardMaterial color={palette.steelDark} metalness={0.7} roughness={0.4} />
        </mesh>
      </group>

      {/* 皮带（两轮之间的扁平环） */}
      <BeltPulleys />
    </group>
  )
}

function BeltPulleys() {
  // 简化：画一条连接两轮的 cylinder
  // 电机轮: (-2.2+0.75, 1.4, 0) = (-1.45, 1.4, 0)  [沿 X 轴]
  // 减速箱轮: (3.0+1.3, 1.6, 0) = (4.3, 1.6, 0)
  return (
    <group>
      <mesh position={[1.43, 1.5, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.32, 0.32, 0.18, 24]} />
        <meshStandardMaterial color={'#222'} transparent opacity={0.6} />
      </mesh>
    </group>
  )
}

function WellheadAssembly({ position, onHover }: { position: [number, number, number]; onHover: (n: string | null) => void }) {
  // 采油树：井口四通 + 阀门 + 法兰 + 压力表
  return (
    <group position={position}
           onPointerOver={(e) => { e.stopPropagation(); onHover('casing') }} onPointerOut={() => onHover(null)}>
      {/* 套管头 */}
      <mesh position={[0, 0.6, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.22, 0.6, 24]} />
        <meshStandardMaterial color={palette.steel} metalness={0.7} roughness={0.3} />
      </mesh>
      {/* 法兰盘（带螺栓） */}
      <mesh position={[0, 0.95, 0]} castShadow>
        <cylinderGeometry args={[0.32, 0.32, 0.12, 24]} />
        <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
      </mesh>
      {Array.from({ length: 8 }).map((_, i) => {
        const ang = (i / 8) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(ang) * 0.27, 0.95, Math.sin(ang) * 0.27]} castShadow>
            <cylinderGeometry args={[0.025, 0.025, 0.18, 6]} />
            <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
          </mesh>
        )
      })}

      {/* 采油树四通 */}
      <mesh position={[0, 1.35, 0]} castShadow>
        <boxGeometry args={[0.5, 0.6, 0.5]} />
        <meshStandardMaterial color={palette.rust} metalness={0.5} roughness={0.5} />
      </mesh>
      {/* 总闸门（顶部） */}
      <mesh position={[0, 1.95, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.12, 0.45, 16]} />
        <meshStandardMaterial color={palette.steel} metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 2.25, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.22, 0.1, 16]} />
        <meshStandardMaterial color={palette.rustDark} metalness={0.5} roughness={0.5} />
      </mesh>
      {/* 手轮 */}
      <mesh position={[0, 2.3, 0]} rotation={[0, 0, 0]} castShadow>
        <torusGeometry args={[0.18, 0.025, 8, 16]} />
        <meshStandardMaterial color={palette.steel} metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 2.3, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 0.4, 8]} />
        <meshStandardMaterial color={palette.steelDark} />
      </mesh>
      {[-0.18, 0.18].map((x) => (
        <mesh key={x} position={[x, 2.3, 0]} castShadow>
          <cylinderGeometry args={[0.02, 0.02, 0.05, 6]} />
          <meshStandardMaterial color={palette.steelDark} />
        </mesh>
      ))}

      {/* 翼阀（侧面 +X 方向） */}
      <mesh position={[0.4, 1.35, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.1, 0.1, 0.5, 16]} />
        <meshStandardMaterial color={palette.steel} metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0.7, 1.35, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.2, 0.1, 16]} />
        <meshStandardMaterial color={palette.rustDark} metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[0.7, 1.5, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.18, 0.08, 16]} />
        <meshStandardMaterial color={palette.steel} metalness={0.7} roughness={0.3} />
      </mesh>

      {/* 压力表（侧面 -X 方向） */}
      <mesh position={[-0.4, 1.55, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 0.2, 16]} />
        <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[-0.55, 1.55, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.13, 0.13, 0.05, 24]} />
        <meshStandardMaterial color={palette.beam} metalness={0.5} roughness={0.5} />
      </mesh>
      {/* 压力表盘（白色刻度盘） */}
      <mesh position={[-0.585, 1.55, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <circleGeometry args={[0.11, 24]} />
        <meshStandardMaterial color={'#fff'} />
      </mesh>
      {/* 指针 */}
      <mesh position={[-0.58, 1.55, 0]} rotation={[0, 0, -0.5]} castShadow>
        <boxGeometry args={[0.008, 0.09, 0.002]} />
        <meshStandardMaterial color={'#000'} />
      </mesh>

      {/* 油管挂（顶部，挂油管） */}
      <mesh position={[0, 2.45, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.14, 0.1, 16]} />
        <meshStandardMaterial color={palette.steelDark} metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  )
}
