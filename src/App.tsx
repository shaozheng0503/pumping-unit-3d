import { Suspense, useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls, Grid, Environment, Html } from '@react-three/drei'
import * as THREE from 'three'
import PumpingUnit, { type SharedState } from './components/PumpingUnit'
import SuckerRodPump from './components/SuckerRodPump'
import Hud from './components/Hud'
import ControlPanel from './components/ControlPanel'
import Legend from './components/Legend'
import { defaultParams } from './data/specs'
import type { PumpParams } from './data/specs'

/** 检测浏览器能否创建 WebGL 上下文（关闭硬件加速 / GPU 被屏蔽时会失败） */
function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    )
  } catch {
    return false
  }
}

/** WebGL 不可用时的降级提示，避免中间一片空白让人误以为项目坏了 */
function WebGLFallback() {
  return (
    <div
      style={{
        position: 'absolute', inset: 0, display: 'flex',
        flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        textAlign: 'center', padding: 24, gap: 12,
      }}
    >
      <div style={{ fontSize: 18, color: '#f59e0b', fontWeight: 600 }}>
        ⚠️ 浏览器无法创建 WebGL，3D 场景无法显示
      </div>
      <div style={{ fontSize: 14, color: '#9fb3c8', lineHeight: 1.8, maxWidth: 520 }}>
        界面（图例 / 参数 / 工况）正常，但 3D 渲染需要 WebGL。请：
        <br />1. 打开 <code style={{ color: '#e5e7eb' }}>chrome://gpu</code> 查看 WebGL 是否被禁用
        <br />2. Chrome 设置 → 系统 → 开启「使用硬件加速模式」后重启浏览器
        <br />3. 或改用 Safari / Edge 打开本页
      </div>
    </div>
  )
}

export default function App() {
  const [params, setParams] = useState<PumpParams>(defaultParams)
  const [hoverName, setHoverName] = useState<string | null>(null)
  const [showPump, setShowPump] = useState(true)
  const [webglOK] = useState(detectWebGL)

  // 共享的运动状态（在每帧由 PumpingUnit 写入）
  const phaseRef = useMemo(() => ({ value: 0 }), [])
  const shared: SharedState = useMemo(() => ({
    theta: 0, phi: 0,
    horseHeadX: 0, horseHeadY: 0,
    polishedRodX: 0, polishedRodY: 0,
    bridleAngle: 0,
    plungerY: 0, polishedRodV: 0,
    isUpStroke: true,
    dpr: 1,
    pumpTopY: 0.5, pumpBottomY: -5.5,
  }), [])

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh' }}>
      {webglOK ? (
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [16, 10, 18], fov: 45 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
        onCreated={({ gl }) => gl.toneMappingExposure = 1.1}
      >
        <Suspense fallback={null}>
        <ambientLight intensity={0.5} />
        <directionalLight
          position={[15, 20, 10]}
          intensity={1.3}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-25}
          shadow-camera-right={25}
          shadow-camera-top={25}
          shadow-camera-bottom={-25}
        />
        <directionalLight position={[-12, 8, -6]} intensity={0.35} color={'#88aaff'} />

        <Environment preset="city" />

        <Grid
          position={[0, -0.01, 0]}
          args={[60, 60]}
          cellSize={1}
          cellThickness={0.6}
          cellColor={'#1f3550'}
          sectionSize={5}
          sectionThickness={1.2}
          sectionColor={'#3a78c2'}
          fadeDistance={45}
          fadeStrength={1.2}
          infiniteGrid
        />
        <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, 0]} receiveShadow>
          <planeGeometry args={[200, 200]} />
          <meshStandardMaterial color={'#0e1a2b'} roughness={1} />
        </mesh>

        <PumpingUnit
          params={params}
          phaseRef={phaseRef}
          sharedState={shared}
          onHover={setHoverName}
        />

        {showPump && <SuckerRodPump params={params} shared={shared} />}

        <Html position={[11, 0.1, 0]} center transform>
          <div style={{ color: '#5b7390', fontSize: 11, padding: 2 }}>↗ 后端 (电机/曲柄)</div>
        </Html>
        <Html position={[-9, 0.1, 0]} center transform>
          <div style={{ color: '#5b7390', fontSize: 11, padding: 2 }}>← 前端 (井口/驴头)</div>
        </Html>

        <OrbitControls
          target={[-1, 3, 0]}
          maxPolarAngle={Math.PI / 2 - 0.05}
          minDistance={8}
          maxDistance={50}
        />
        </Suspense>
      </Canvas>
      ) : (
        <WebGLFallback />
      )}

      <Hud hoverName={hoverName} params={params} shared={shared} />
      <ControlPanel
        params={params}
        onChange={setParams}
        showPump={showPump}
        onTogglePump={setShowPump}
      />
      <Legend />
    </div>
  )
}
