import type { PumpParams } from '../data/specs'

type Props = {
  params: PumpParams
  onChange: (p: PumpParams) => void
  showPump: boolean
  onTogglePump: (b: boolean) => void
}

export default function ControlPanel({ params, onChange, showPump, onTogglePump }: Props) {
  const set = (k: keyof PumpParams, v: any) => onChange({ ...params, [k]: v })

  return (
    <div style={{
      position: 'absolute', top: 80, right: 12, width: 240,
      padding: '12px 14px', background: 'rgba(15,30,55,0.92)',
      border: '1px solid #2d4870', borderRadius: 10,
      color: '#e5e7eb', backdropFilter: 'blur(8px)',
      fontSize: 12, lineHeight: 1.6,
    }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: '#ffce3a', marginBottom: 8 }}>⚙ 参数调节</div>

      <Slider label="冲次 SPM" value={params.strokesPerMin} min={2} max={16} step={0.5} unit="次/分"
              onChange={v => set('strokesPerMin', v)} />
      <Slider label="冲程 S" value={params.strokeLength} min={0.5} max={5} step={0.1} unit="m"
              onChange={v => set('strokeLength', v)} />
      <Slider label="曲柄半径 R" value={params.crankRadius} min={0.3} max={1.5} step={0.05} unit="m"
              onChange={v => set('crankRadius', v)} />
      <Slider label="后连杆 L" value={params.pitmanLength} min={2} max={6} step={0.1} unit="m"
              onChange={v => set('pitmanLength', v)} />
      <Slider label="后臂 r" value={params.rearArm} min={1.5} max={4.5} step={0.1} unit="m"
              onChange={v => set('rearArm', v)} />
      <Slider label="前臂 (驴头)" value={params.horseHeadArm} min={1.5} max={4.5} step={0.1} unit="m"
              onChange={v => set('horseHeadArm', v)} />
      <Slider label="泵径 D" value={params.pumpDiameter} min={28} max={70} step={2} unit="mm"
              onChange={v => set('pumpDiameter', v)} />
      <Slider label="泵效 η" value={params.pumpEfficiency} min={0.1} max={1.0} step={0.05} unit=""
              onChange={v => set('pumpEfficiency', v)} format={v => v.toFixed(2)} />

      <div style={{ marginTop: 10, display: 'flex', gap: 6 }}>
        <button
          onClick={() => set('running', !params.running)}
          style={{
            flex: 1, padding: '6px 8px', border: 'none', borderRadius: 6,
            background: params.running ? '#c0392b' : '#27ae60',
            color: '#fff', fontWeight: 600, cursor: 'pointer', fontSize: 12,
          }}
        >
          {params.running ? '⏸ 暂停' : '▶ 启动'}
        </button>
        <button
          onClick={() => onTogglePump(!showPump)}
          style={{
            flex: 1, padding: '6px 8px', border: 'none', borderRadius: 6,
            background: showPump ? '#2c5fa3' : '#555',
            color: '#fff', fontWeight: 600, cursor: 'pointer', fontSize: 12,
          }}
        >
          {showPump ? '🔍 剖面开' : '🔍 剖面关'}
        </button>
      </div>
    </div>
  )
}

function Slider({
  label, value, min, max, step, unit, onChange, format
}: {
  label: string, value: number, min: number, max: number, step: number, unit: string,
  onChange: (v: number) => void, format?: (v: number) => string,
}) {
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
        <span style={{ color: '#9ec5ff' }}>{label}</span>
        <span style={{ color: '#ffce3a', fontVariantNumeric: 'tabular-nums' }}>
          {format ? format(value) : value.toFixed(step < 0.1 ? 2 : 1)} {unit}
        </span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{ width: '100%', accentColor: '#ffce3a' }}
      />
    </div>
  )
}
