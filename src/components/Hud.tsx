import { useEffect, useState } from 'react'
import type { SharedState } from './PumpingUnit'
import type { PumpParams } from '../data/specs'
import { partCatalog } from '../data/specs'

type Props = {
  hoverName: string | null
  params: PumpParams
  shared: SharedState
}

export default function Hud({ hoverName, params, shared }: Props) {
  const [, setTick] = useState(0)
  useEffect(() => {
    const raf = requestAnimationFrame(function loop() {
      setTick(t => (t + 1) % 1000000)
      requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(raf)
  }, [])

  const meta = hoverName ? partCatalog[hoverName] : null

  // 理论日产量
  const A = Math.PI * Math.pow(params.pumpDiameter / 2000, 2)
  const Q = 1440 * params.strokesPerMin * params.strokeLength * A * params.pumpEfficiency

  return (
    <>
      {/* 顶部标题 */}
      <div style={{
        position: 'absolute', top: 12, left: 12, padding: '10px 16px',
        background: 'linear-gradient(135deg, rgba(15,30,55,0.92), rgba(20,40,70,0.88))',
        border: '1px solid #2d4870', borderRadius: 10, color: '#e5e7eb',
        backdropFilter: 'blur(8px)', boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
        maxWidth: 380,
      }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: '#ffce3a', marginBottom: 4 }}>
          🛢 游梁式抽油机 3D 教学演示
        </div>
        <div style={{ fontSize: 12, color: '#9ec5ff', lineHeight: 1.5 }}>
          采油工程 · 地面举升工艺 · Conventional Pumping Unit
        </div>
      </div>

      {/* 悬停提示 */}
      {meta && (
        <div style={{
          position: 'absolute', top: 12, right: 12, padding: '10px 14px',
          background: 'rgba(15,30,55,0.95)', border: '1px solid #ffce3a',
          borderRadius: 8, color: '#fff', maxWidth: 280, backdropFilter: 'blur(8px)',
        }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#ffce3a' }}>{meta.zh}</div>
          <div style={{ fontSize: 11, color: '#9ec5ff', marginTop: 2 }}>{meta.en}</div>
          <div style={{ fontSize: 12, color: '#cfd6df', marginTop: 6, lineHeight: 1.5 }}>{meta.desc}</div>
        </div>
      )}

      {/* 实时状态 */}
      <div style={{
        position: 'absolute', bottom: 12, left: 12, padding: '12px 16px',
        background: 'rgba(15,30,55,0.92)', border: '1px solid #2d4870',
        borderRadius: 10, color: '#e5e7eb', backdropFilter: 'blur(8px)',
        fontSize: 12, lineHeight: 1.7, minWidth: 230,
      }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#ffce3a', marginBottom: 6 }}>📊 实时工况</div>
        <Stat label="冲次 (SPM)" value={`${params.strokesPerMin.toFixed(1)} 次/分`} />
        <Stat label="冲程 (S)" value={`${params.strokeLength.toFixed(2)} m`} />
        <Stat label="悬绳速度" value={`${Math.abs(shared.polishedRodV).toFixed(2)} m/s`} highlight={shared.isUpStroke ? '#ffce3a' : '#9ec5ff'} />
        <Stat label="当前状态" value={shared.isUpStroke ? '⬆ 上冲程 (排油)' : '⬇ 下冲程 (吸油)'} />
        <Stat label="游梁摆角" value={`${(Math.abs(shared.phi) * 180 / Math.PI).toFixed(2)}°`} />
        <Stat label="悬绳器 y" value={`${shared.polishedRodY.toFixed(2)} m`} />
        <Stat label="柱塞 y" value={`${shared.plungerY.toFixed(2)} m`} />
        <Stat label="理论日产 Q" value={`${Q.toFixed(2)} m³/d`} highlight="#7adf7a" />
        <Stat label="泵径 D" value={`${params.pumpDiameter} mm`} />
        <Stat label="下泵深度" value={`${params.pumpDepth} m`} />
        <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid #2d4870', fontSize: 11, color: '#9ec5ff' }}>
          Q = 1440 · SPM · S · A · η<br />
          &nbsp;&nbsp;= 1440 × {params.strokesPerMin} × {params.strokeLength} × {A.toFixed(4)} × {params.pumpEfficiency}
        </div>
      </div>

      {/* 提示 */}
      <div style={{
        position: 'absolute', bottom: 12, right: 12, padding: '6px 10px',
        background: 'rgba(15,30,55,0.7)', border: '1px solid #2d4870',
        borderRadius: 6, color: '#9ec5ff', fontSize: 11, lineHeight: 1.6,
      }}>
        🖱 拖动旋转 · 滚轮缩放 · 悬停查看部件
      </div>
    </>
  )
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
      <span style={{ color: '#9ec5ff' }}>{label}</span>
      <span style={{ color: highlight || '#e5e7eb', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
    </div>
  )
}
